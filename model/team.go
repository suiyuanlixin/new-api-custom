package model

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"

	"gorm.io/gorm"
)

const (
	TeamOwner         = "owner"
	TeamAdmin         = "admin"
	TeamMemberRole    = "member"
	TeamNameMaxLength = 80
)

var ErrTeamAccess = errors.New("Team access denied")
var ErrTeamInput = errors.New("Invalid team operation")
var ErrTeamFunds = errors.New("Insufficient available balance or budget")
var ErrTeamMemberChanged = common.NewMessage("This member changed. Refresh to see the current details.")
var ErrTeamDissolutionChanged = common.NewMessage("The team name or balance changed. Review the details and try again.")
var ErrTeamDissolutionPendingPayments = common.NewMessage("Resolve pending payments before dissolving the team.")
var ErrTeamDissolutionPendingUsage = common.NewMessage("Wait for in-progress requests to finish before dissolving the team.")
var ErrTeamKeyReissue = common.NewMessage("Edit this team API key to issue new credentials.")

// A team is a payer, never a login identity or an alias for the owner's user ID.
type Team struct {
	ID            int    `json:"id"`
	Name          string `json:"name" gorm:"size:80;not null"`
	Description   string `json:"description" gorm:"size:512"`
	OwnerID       int    `json:"owner_id" gorm:"index;not null"`
	PricingGroup  string `json:"pricing_group" gorm:"size:64;not null"`
	Timezone      string `json:"timezone" gorm:"size:80;not null"`
	DailyLimit    *int   `json:"daily_limit" gorm:"type:bigint"`
	MonthlyLimit  *int   `json:"monthly_limit" gorm:"type:bigint"`
	Balance       int    `json:"balance" gorm:"type:bigint;not null"`
	Reserved      int    `json:"reserved" gorm:"type:bigint;not null"`
	DissolvedAt   int64  `json:"-"`
	LinkHash      string `json:"-" gorm:"size:64;index"`
	LinkExpiry    int64  `json:"link_expiry"`
	NextOwnerID   int    `json:"next_owner_id"`
	TransferUntil int64  `json:"transfer_until"`
	CreatedAt     int64  `json:"created_at"`
}
type TeamMember struct {
	Nickname       string `json:"nickname" gorm:"size:80"`
	Remark         string `json:"remark" gorm:"size:512"`
	Disabled       bool   `json:"disabled" gorm:"not null;default:false"`
	AvailableQuota int    `json:"available_quota" gorm:"type:bigint;not null;default:0"`
	HeldQuota      int    `json:"-" gorm:"type:bigint;not null;default:0"`
	// A removed and rejoined user is a different recipient of holds and edits.
	Generation        string `json:"generation" gorm:"size:32;not null;default:legacy"`
	Revision          int64  `json:"revision" gorm:"not null;default:0"`
	AdminRestrictions int    `json:"admin_restrictions" gorm:"not null;default:0"`
	TeamID            int    `json:"team_id" gorm:"primaryKey;autoIncrement:false"`
	UserID            int    `json:"user_id" gorm:"primaryKey;autoIncrement:false;index"`
	Role              string `json:"role" gorm:"size:12;not null"`
	Username          string `json:"username" gorm:"->;-:migration"`
}

func (m *TeamMember) BeforeCreate(_ *gorm.DB) error {
	m.Generation = common.GetUUID()
	return nil
}

// Existing administrators keep the permissions of their role until the owner narrows them.
const (
	TeamRestrictMembers = 1 << iota
	TeamRestrictLogs
)

func (m TeamMember) CanManageMembers() bool {
	return !m.Disabled && (m.Role == TeamOwner || m.Role == TeamAdmin && m.AdminRestrictions&TeamRestrictMembers == 0)
}
func (m TeamMember) CanReadAllLogs() bool {
	return !m.Disabled && (m.Role == TeamOwner || m.Role == TeamAdmin && m.AdminRestrictions&TeamRestrictLogs == 0)
}
func (t *Team) SetAdminPermission(tx *gorm.DB, owner TeamMember, target int, action string) error {
	if owner.TeamID != t.ID || owner.Role != TeamOwner || owner.Disabled {
		return ErrTeamAccess
	}
	m, err := t.membership(tx, target)
	if err != nil {
		return err
	}
	if m.Role != TeamAdmin {
		return ErrTeamAccess
	}
	switch action {
	case "grant_members":
		m.AdminRestrictions &^= TeamRestrictMembers
	case "restrict_members":
		m.AdminRestrictions |= TeamRestrictMembers
		if err := tx.Where("team_id = ? AND inviter_id = ? AND kind = ?", t.ID, target, "invite").Delete(&TeamRequest{}).Error; err != nil {
			return err
		}
	case "grant_logs":
		m.AdminRestrictions &^= TeamRestrictLogs
	case "restrict_logs":
		m.AdminRestrictions |= TeamRestrictLogs
	default:
		return ErrTeamInput
	}
	if err := tx.Model(&m).Updates(map[string]any{"admin_restrictions": m.AdminRestrictions, "revision": m.Revision + 1}).Error; err != nil {
		return err
	}
	return t.event(tx, owner.UserID, target, action)
}

type TeamRequest struct {
	ID        int    `json:"id"`
	TeamID    int    `json:"team_id" gorm:"uniqueIndex:ux_team_request,priority:1"`
	UserID    int    `json:"user_id" gorm:"uniqueIndex:ux_team_request,priority:2;index"`
	Kind      string `json:"kind" gorm:"size:12"`
	InviterID int    `json:"inviter_id"`
	ExpiresAt int64  `json:"expires_at"`
	TeamName  string `json:"team_name" gorm:"->;-:migration"`
	Username  string `json:"username" gorm:"->;-:migration"`
}
type TeamEvent struct {
	ID        int    `json:"id"`
	TeamID    int    `json:"team_id" gorm:"index"`
	ActorID   int    `json:"actor_id"`
	TargetID  int    `json:"target_id"`
	Action    string `json:"action" gorm:"size:32"`
	CreatedAt int64  `json:"created_at"`
}
type TeamCard struct {
	Team
	Role string `json:"role"`
}
type TeamSettings struct {
	Name         string `json:"name"`
	Description  string `json:"description"`
	DailyLimit   *int   `json:"daily_limit"`
	MonthlyLimit *int   `json:"monthly_limit"`
}

func (s *TeamSettings) validate() error {
	s.Name = strings.TrimSpace(s.Name)
	s.Description = strings.TrimSpace(s.Description)
	if s.Name == "" || utf8.RuneCountInString(s.Name) > TeamNameMaxLength || utf8.RuneCountInString(s.Description) > 512 {
		return ErrTeamInput
	}
	for _, n := range []*int{s.DailyLimit, s.MonthlyLimit} {
		if n != nil && (*n < 0 || *n > common.MaxWalletQuota) {
			return ErrTeamInput
		}
	}
	return nil
}
func (t *Team) event(tx *gorm.DB, actor, target int, action string) error {
	return tx.Create(&TeamEvent{TeamID: t.ID, ActorID: actor, TargetID: target, Action: action}).Error
}
func (t *Team) member(tx *gorm.DB, user int) (TeamMember, error) {
	m, err := t.membership(tx, user)
	if err == nil && m.Disabled {
		return m, ErrTeamAccess
	}
	return m, err
}

// Management must still be able to find a disabled target to re-enable it.
func (t *Team) membership(tx *gorm.DB, user int) (TeamMember, error) {
	var m TeamMember
	err := tx.First(&m, "team_id = ? AND user_id = ?", t.ID, user).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return m, ErrTeamAccess
	}
	return m, err
}

// Lock the team before checking membership, even for writes to subordinate rows.
func TeamMutation(id, actor int, roles []string, fn func(*gorm.DB, *Team, TeamMember) error) error {
	return DB.Transaction(func(tx *gorm.DB) error {
		var team Team
		if err := lockForUpdate(tx).Where("id = ? AND dissolved_at = 0", id).First(&team).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrTeamAccess
			}
			return err
		}
		m, err := team.member(tx, actor)
		if err != nil {
			return err
		}
		if len(roles) > 0 && !slices.Contains(roles, m.Role) {
			return ErrTeamAccess
		}
		return fn(tx, &team, m)
	})
}
func CreateTeam(actor int, s TeamSettings, timezone string) (*Team, error) {
	if err := s.validate(); err != nil {
		return nil, err
	}
	if _, err := time.LoadLocation(timezone); err != nil {
		return nil, ErrTeamInput
	}
	team := Team{Name: s.Name, Description: s.Description, OwnerID: actor, PricingGroup: common.DefaultGroup, Timezone: timezone, DailyLimit: s.DailyLimit, MonthlyLimit: s.MonthlyLimit}
	err := DB.Transaction(func(tx *gorm.DB) error {
		var user User
		if err := lockForUpdate(tx).Select("id").First(&user, "id = ? AND status = ?", actor, common.UserStatusEnabled).Error; err != nil {
			return err
		}
		if err := tx.Create(&team).Error; err != nil {
			return err
		}
		if err := tx.Create(&TeamMember{TeamID: team.ID, UserID: actor, Role: TeamOwner}).Error; err != nil {
			return err
		}
		return team.event(tx, actor, actor, "created")
	})
	return &team, err
}
func ListTeams(user int) ([]TeamCard, error) {
	rows := []TeamCard{}
	err := DB.Table("teams").Select("teams.*, team_members.role").Joins("JOIN team_members ON team_members.team_id = teams.id").Where("team_members.user_id = ? AND team_members.disabled = ? AND teams.dissolved_at = 0", user, false).Order("teams.id").Scan(&rows).Error
	return rows, err
}
func PendingTeamInvites(user int) ([]TeamRequest, error) {
	rows := []TeamRequest{}
	err := DB.Table("team_requests").Select("team_requests.*, teams.name AS team_name").Joins("JOIN teams ON teams.id = team_requests.team_id").Where("team_requests.user_id = ? AND team_requests.kind = ? AND team_requests.expires_at > ? AND teams.dissolved_at = 0", user, "invite", time.Now().Unix()).Scan(&rows).Error
	return rows, err
}
func (t *Team) MembershipRequest(tx *gorm.DB, user, inviter int, kind string) error {
	if current, err := t.membership(tx, user); err == nil {
		if current.Disabled && kind == "apply" {
			return ErrTeamAccess
		}
		return nil
	} else if !errors.Is(err, ErrTeamAccess) {
		return err
	}
	var old TeamRequest
	err := tx.Where("team_id = ? AND user_id = ?", t.ID, user).First(&old).Error
	if err == nil {
		if old.ExpiresAt > time.Now().Unix() {
			return nil
		}
		if err := tx.Delete(&old).Error; err != nil {
			return err
		}
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	if err := tx.Create(&TeamRequest{TeamID: t.ID, UserID: user, Kind: kind, InviterID: inviter, ExpiresAt: time.Now().Add(7 * 24 * time.Hour).Unix()}).Error; err != nil {
		return err
	}
	return t.event(tx, inviter, user, kind)
}
func (t *Team) Invite(tx *gorm.DB, actor int, username string) error {
	var u User
	err := tx.Select("id").Where("username = ? AND status = ?", username, common.UserStatusEnabled).First(&u).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	return t.MembershipRequest(tx, u.Id, actor, "invite")
}

// The random database digest is the revocation handle. A signed alias lets managers
// copy the active invitation without storing a bearer secret or invalidating legacy links.
func signedTeamInvite(digest string) (string, error) {
	if len(common.TeamKeyEncryptionKey) != 32 {
		return "", errors.New("team invitation key unavailable")
	}
	key := common.HmacSha256Raw([]byte("new-api/team-invite/v2"), common.TeamKeyEncryptionKey)
	return "v2." + digest + "." + common.GenerateHMACWithKey(key, digest), nil
}

// Called inside TeamMutation with the team row locked and member management authorized.
func (t *Team) EnsureInviteLink(tx *gorm.DB, actor int) (string, error) {
	now := time.Now()
	if t.LinkHash != "" && t.LinkExpiry > now.Unix() {
		return signedTeamInvite(t.LinkHash)
	}
	var nonce [32]byte
	if _, err := rand.Read(nonce[:]); err != nil {
		return "", err
	}
	digest := hex.EncodeToString(nonce[:])
	secret, err := signedTeamInvite(digest)
	if err != nil {
		return "", err
	}
	if err := tx.Model(t).Updates(map[string]any{"link_hash": digest, "link_expiry": now.Add(7 * 24 * time.Hour).Unix()}).Error; err != nil {
		return "", err
	}
	return secret, t.event(tx, actor, 0, "link_created")
}
func ApplyTeamLink(actor int, secret string) error {
	var digest string
	switch {
	case len(secret) == 43: // Previously issued random base64url tokens remain valid until expiry/revocation.
		sum := sha256.Sum256([]byte(secret))
		digest = hex.EncodeToString(sum[:])
	case len(secret) == len("v2.")+64+1+64 && strings.HasPrefix(secret, "v2."):
		var ok bool
		digest, _, ok = strings.Cut(secret[len("v2."):], ".")
		if !ok || len(digest) != 64 {
			return ErrTeamAccess
		}
		expected, err := signedTeamInvite(digest)
		if err != nil || !hmac.Equal([]byte(secret), []byte(expected)) {
			return ErrTeamAccess
		}
	default:
		return ErrTeamAccess
	}
	return DB.Transaction(func(tx *gorm.DB) error {
		var team Team
		err := lockForUpdate(tx).Where("link_hash = ? AND link_expiry > ? AND dissolved_at = 0", digest, time.Now().Unix()).First(&team).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrTeamAccess
		}
		if err != nil {
			return err
		}
		return team.MembershipRequest(tx, actor, actor, "apply")
	})
}
func ResolveTeamRequest(teamID, actor, requestID int, accept bool) error {
	return DB.Transaction(func(tx *gorm.DB) error {
		var team Team
		err := lockForUpdate(tx).First(&team, "id = ? AND dissolved_at = 0", teamID).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrTeamAccess
		}
		if err != nil {
			return err
		}
		var req TeamRequest
		err = tx.First(&req, "id = ? AND team_id = ? AND expires_at > ?", requestID, teamID, time.Now().Unix()).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrTeamAccess
		}
		if err != nil {
			return err
		}
		if req.Kind == "invite" {
			if req.UserID != actor {
				return ErrTeamAccess
			}
		} else {
			m, err := team.member(tx, actor)
			if err != nil {
				return err
			}
			if !m.CanManageMembers() {
				return ErrTeamAccess
			}
		}
		if accept {
			if err := tx.Create(&TeamMember{TeamID: teamID, UserID: req.UserID, Role: TeamMemberRole}).Error; err != nil {
				return err
			}
		}
		if err := tx.Delete(&req).Error; err != nil {
			return err
		}
		action := "declined"
		if accept {
			action = "accepted"
		}
		return team.event(tx, actor, req.UserID, action)
	})
}

// CheckMemberGeneration runs under the TeamMutation lock. An operation confirmed
// for a former membership must never apply to a rejoin, even for the same user.
func (t *Team) CheckMemberGeneration(tx *gorm.DB, actor TeamMember, target int, generation string) error {
	if generation == "" || len(generation) > 32 {
		return ErrTeamInput
	}
	if actor.TeamID != t.ID || actor.Disabled || actor.UserID != target && !actor.CanManageMembers() {
		return ErrTeamAccess
	}
	m := actor
	if target != actor.UserID {
		var err error
		m, err = t.membership(tx, target)
		if err != nil {
			return err
		}
	}
	if m.Generation != generation {
		return ErrTeamMemberChanged
	}
	return nil
}

func (actor TeamMember) canEditMember(m TeamMember) bool {
	return actor.TeamID == m.TeamID && actor.CanManageMembers() && (actor.Role == TeamOwner || m.Role == TeamMemberRole && actor.UserID != m.UserID)
}

type TeamMemberEdit struct {
	Generation        string `json:"generation"`
	Revision          int64  `json:"revision"`
	Nickname          string `json:"nickname"`
	Remark            string `json:"remark"`
	AvailableQuota    *int   `json:"available_quota,omitempty"`
	AdminRestrictions *int   `json:"admin_restrictions,omitempty"`
}

// The editor and the step-up challenge must agree on the exact fields. A missing
// revision is not revision zero, and a null allowance is not a request to set it to zero.
func (e *TeamMemberEdit) UnmarshalJSON(data []byte) error {
	var fields map[string]common.RawMessage
	if err := common.Unmarshal(data, &fields); err != nil {
		return err
	}
	for _, key := range []string{"generation", "revision", "nickname", "remark"} {
		if fields[key] == nil {
			return ErrTeamInput
		}
	}
	for key, value := range fields {
		switch key {
		case "generation", "nickname", "remark":
			if common.GetJsonType(value) != "string" {
				return ErrTeamInput
			}
		case "revision", "available_quota", "admin_restrictions":
			if common.GetJsonType(value) != "number" {
				return ErrTeamInput
			}
		default:
			return ErrTeamInput
		}
	}
	type wire TeamMemberEdit
	return common.Unmarshal(data, (*wire)(e))
}

func (e TeamMemberEdit) Valid() bool {
	return e.Generation != "" && len(e.Generation) <= 32 && e.Revision >= 0 && utf8.RuneCountInString(e.Nickname) <= 80 && utf8.RuneCountInString(e.Remark) <= 512 &&
		(e.AvailableQuota == nil || *e.AvailableQuota >= 0 && common.ValidateWalletQuota(*e.AvailableQuota) == nil) &&
		(e.AdminRestrictions == nil || *e.AdminRestrictions&^(TeamRestrictMembers|TeamRestrictLogs) == 0)
}

func (t *Team) EditMember(tx *gorm.DB, actor TeamMember, target int, edit TeamMemberEdit) error {
	m, err := t.membership(tx, target)
	if err != nil {
		return err
	}
	if !actor.canEditMember(m) || edit.AvailableQuota != nil && m.Role == TeamOwner || edit.AdminRestrictions != nil && (actor.Role != TeamOwner || m.Role != TeamAdmin) {
		return ErrTeamAccess
	}
	if !edit.Valid() {
		return ErrTeamInput
	}
	if edit.Generation != m.Generation || edit.Revision != m.Revision {
		return ErrTeamMemberChanged
	}
	changes := map[string]any{"nickname": strings.TrimSpace(edit.Nickname), "remark": strings.TrimSpace(edit.Remark), "revision": m.Revision + 1}
	if edit.AvailableQuota != nil {
		// Outstanding reservations can still be fully refunded.
		if *edit.AvailableQuota > common.MaxWalletQuota-m.HeldQuota {
			return ErrWalletQuotaLimitExceeded
		}
		changes["available_quota"] = *edit.AvailableQuota
	}
	if edit.AdminRestrictions != nil {
		changes["admin_restrictions"] = *edit.AdminRestrictions
		if *edit.AdminRestrictions&TeamRestrictMembers != 0 {
			if err := tx.Where("team_id = ? AND inviter_id = ? AND kind = ?", t.ID, target, "invite").Delete(&TeamRequest{}).Error; err != nil {
				return err
			}
		}
	}
	if err := tx.Model(&m).Updates(changes).Error; err != nil {
		return err
	}
	return t.event(tx, actor.UserID, target, "member_edited")
}

func (t *Team) UpdateMember(tx *gorm.DB, actor TeamMember, target int, role string) error {
	m, err := t.membership(tx, target)
	if err != nil {
		return err
	}
	if actor.TeamID != t.ID || actor.Disabled || m.Role == TeamOwner {
		return ErrTeamAccess
	}
	switch role {
	case "disable", "enable":
		if !actor.canEditMember(m) {
			return ErrTeamAccess
		}
		if err := tx.Model(&m).Updates(map[string]any{"disabled": role == "disable", "revision": m.Revision + 1}).Error; err != nil {
			return err
		}
	case "remove":
		if actor.UserID != target && !actor.canEditMember(m) {
			return ErrTeamAccess
		}
		if err := tx.Delete(&m).Error; err != nil {
			return err
		}
		if err := tx.Where("team_id = ? AND user_id = ?", t.ID, target).Delete(&TeamKeyGrant{}).Error; err != nil {
			return err
		}
	default:
		if actor.Role != TeamOwner || (role != TeamAdmin && role != TeamMemberRole) {
			return ErrTeamAccess
		}
		// A duplicate promotion must not restore permissions the owner restricted.
		if m.Role == role {
			return nil
		}
		if err := tx.Model(&m).Updates(map[string]any{"role": role, "admin_restrictions": 0, "revision": m.Revision + 1}).Error; err != nil {
			return err
		}
	}
	if (role == "disable" || role == "remove") && t.NextOwnerID == target {
		if err := tx.Model(t).Updates(map[string]any{"next_owner_id": 0, "transfer_until": 0}).Error; err != nil {
			return err
		}
	}
	if role == "remove" || role == "disable" || role == TeamMemberRole {
		if err := tx.Where("team_id = ? AND inviter_id = ? AND kind = ?", t.ID, target, "invite").Delete(&TeamRequest{}).Error; err != nil {
			return err
		}
	}
	return t.event(tx, actor.UserID, target, role)
}

func protectTeamOwnerOnDelete(tx *gorm.DB, user int) error {
	// Older databases and isolated user-only fixtures may not have the additive team tables yet.
	if !tx.Migrator().HasTable(&Team{}) {
		return nil
	}
	var count int64
	if err := tx.Model(&Team{}).Where("owner_id = ? AND dissolved_at = 0", user).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return common.NewMessage("Transfer or dissolve your teams before deleting your account.")
	}
	return nil
}
func (s TeamSettings) Save(tx *gorm.DB, t *Team, actor int) error {
	if err := s.validate(); err != nil {
		return err
	}
	zone, err := time.LoadLocation(t.Timezone)
	if err != nil {
		return err
	}
	now := time.Now().In(zone)
	for i, p := range []string{now.Format("2006-01-02"), now.Format("2006-01")} {
		limit := s.DailyLimit
		if i == 1 {
			limit = s.MonthlyLimit
		}
		if limit == nil {
			continue
		}
		var row TeamPeriod
		err := tx.Where("team_id = ? AND period = ?", t.ID, p).First(&row).Error
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		if row.Spent+row.Reserved > *limit {
			return ErrTeamFunds
		}
	}
	if err := tx.Model(t).Updates(map[string]any{"name": s.Name, "description": s.Description, "daily_limit": s.DailyLimit, "monthly_limit": s.MonthlyLimit}).Error; err != nil {
		return err
	}
	return t.event(tx, actor, 0, "settings")
}
func (t *Team) ChangeOwnership(tx *gorm.DB, actor TeamMember, action string, target int) error {
	now := time.Now()
	if action == "accept" {
		if t.NextOwnerID != actor.UserID || target != actor.UserID || t.TransferUntil <= now.Unix() {
			return ErrTeamAccess
		}
		if err := tx.Model(&TeamMember{}).Where("team_id = ? AND user_id = ?", t.ID, t.OwnerID).Updates(map[string]any{"role": TeamAdmin, "revision": gorm.Expr("revision + 1")}).Error; err != nil {
			return err
		}
		if err := tx.Model(&actor).Updates(map[string]any{"role": TeamOwner, "revision": actor.Revision + 1}).Error; err != nil {
			return err
		}
		// The former owner's copies must stop working, independently of any
		// other member's access to the same keys.
		var keys []TeamKey
		if err := tx.Select("id", "team_id").Where("team_id = ? AND kind = ?", t.ID, TeamRestrictedKey).Find(&keys).Error; err != nil {
			return err
		}
		for i := range keys {
			if err := keys[i].rotateOwnerSecret(tx, actor.UserID); err != nil {
				return err
			}
		}
		if err := tx.Where("team_id = ? AND user_id = ?", t.ID, actor.UserID).Delete(&TeamKeyGrant{}).Error; err != nil {
			return err
		}
		if err := tx.Model(t).Updates(map[string]any{"owner_id": actor.UserID, "next_owner_id": 0, "transfer_until": 0}).Error; err != nil {
			return err
		}
	} else {
		if actor.Role != TeamOwner {
			return ErrTeamAccess
		}
		switch action {
		case "transfer":
			if target == actor.UserID {
				return ErrTeamInput
			}
			if _, err := t.member(tx, target); err != nil {
				return err
			}
			if err := tx.Model(t).Updates(map[string]any{"next_owner_id": target, "transfer_until": now.Add(24 * time.Hour).Unix()}).Error; err != nil {
				return err
			}
		case "cancel":
			if err := tx.Model(t).Updates(map[string]any{"next_owner_id": 0, "transfer_until": 0}).Error; err != nil {
				return err
			}
		default:
			return ErrTeamInput
		}
	}
	return t.event(tx, actor.UserID, target, action)
}

// DissolveTeam closes the workspace and returns its confirmed balance to the
// current owner in one transaction, under the same lock as payments and usage.
func DissolveTeam(id int, identity AuthSessionIdentity, confirmedName string, confirmedBalance int) error {
	if confirmedName == "" || confirmedBalance < 0 || common.ValidateWalletQuota(confirmedBalance) != nil {
		return ErrTeamInput
	}
	var credit int
	err := TeamMutation(id, identity.UserID, []string{TeamOwner}, func(tx *gorm.DB, t *Team, m TeamMember) error {
		if t.OwnerID != m.UserID || ValidateAuthSessionWithTx(tx, identity) != nil {
			return ErrTeamAccess
		}
		if t.Name != confirmedName || t.Balance != confirmedBalance {
			return ErrTeamDissolutionChanged
		}
		var pending int64
		if err := tx.Model(&TopUp{}).Where("team_id = ? AND status = ?", id, common.TopUpStatusPending).Count(&pending).Error; err != nil {
			return err
		}
		if pending != 0 {
			return ErrTeamDissolutionPendingPayments
		}
		if t.Reserved != 0 {
			return ErrTeamDissolutionPendingUsage
		}
		if err := tx.Model(&TeamUsage{}).Where("team_id = ? AND state = ?", id, "reserved").Count(&pending).Error; err != nil {
			return err
		}
		if pending != 0 {
			return ErrTeamDissolutionPendingUsage
		}
		if confirmedBalance > 0 {
			// This ledger reference cannot collide with a manual transfer reference.
			if err := t.transfer(tx, m, confirmedBalance, "withdraw", "dissolve", &credit); err != nil {
				if errors.Is(err, ErrTeamFunds) {
					return ErrWalletQuotaLimitExceeded
				}
				return err
			}
			if credit != confirmedBalance {
				// A prior dissolution credit cannot belong to an active team.
				return ErrTeamInput
			}
		}
		if err := tx.Where("team_id = ?", id).Delete(&TeamRequest{}).Error; err != nil {
			return err
		}
		if err := tx.Where("team_id = ?", id).Delete(&TeamKeyGrant{}).Error; err != nil {
			return err
		}
		if err := tx.Model(&TeamKey{}).Where("team_id = ?", id).Update("enabled", false).Error; err != nil {
			return err
		}
		if err := tx.Model(t).Updates(map[string]any{"dissolved_at": time.Now().Unix(), "link_hash": "", "link_expiry": 0, "next_owner_id": 0, "transfer_until": 0}).Error; err != nil {
			return err
		}
		return t.event(tx, m.UserID, 0, "dissolve")
	})
	if err == nil {
		syncCreditUserQuotaCache(identity.UserID, credit, "team dissolution")
	}
	return err
}
