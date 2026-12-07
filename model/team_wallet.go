package model

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"net/netip"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/operation_setting"

	"gorm.io/gorm"
)

// Team credentials are intentionally not rows in tokens: an unsupported relay path must
// never interpret one as a personal key. A separate index can authenticate without decrypting.
type TeamKeyPolicy struct {
	ExpiresAt       int64    `json:"expired_time"`
	QuotaLimit      *int     `json:"quota_limit" gorm:"type:bigint"`
	AllowIPs        string   `json:"allow_ips" gorm:"type:text"`
	Models          string   `json:"model_limits" gorm:"type:text"`
	AutoGroups      []string `json:"auto_groups" gorm:"serializer:json;type:text"`
	CrossGroupRetry bool     `json:"cross_group_retry"`
}

func (p TeamKeyPolicy) validate() error {
	if p.QuotaLimit != nil && (*p.QuotaLimit < 0 || common.ValidateWalletQuota(*p.QuotaLimit) != nil) || p.ExpiresAt < -1 || len(p.Models) > 8192 || len(p.AllowIPs) > 4096 {
		return ErrTeamInput
	}
	for _, ip := range strings.Fields(p.AllowIPs) {
		if _, err := netip.ParseAddr(ip); err != nil {
			if _, err := netip.ParsePrefix(ip); err != nil {
				return ErrTeamInput
			}
		}
	}
	return nil
}

// TeamRestrictedKey distinguishes individually authorized credentials from legacy
// keys. Legacy keys stay visible to the owner but must be reissued before use.
const TeamRestrictedKey = "restricted"

type TeamKeySecret struct {
	Masked string `json:"masked" gorm:"size:32"`
	Digest string `json:"-" gorm:"uniqueIndex;size:64;not null"`
	Sealed string `json:"-" gorm:"type:text"`
}

type TeamKey struct {
	TeamKeyPolicy `gorm:"embedded"`
	TeamKeySecret `gorm:"embedded"`
	Spent         int    `json:"used_quota" gorm:"type:bigint;not null;default:0"`
	Reserved      int    `json:"reserved" gorm:"type:bigint;not null;default:0"`
	ID            int    `json:"id"`
	TeamID        int    `json:"team_id" gorm:"index;not null"`
	HolderID      int    `json:"holder_id" gorm:"index;not null"`
	CreatorID     int    `json:"creator_id"`
	Kind          string `json:"kind" gorm:"size:12"`
	Name          string `json:"name" gorm:"size:80"`
	RoutingGroup  string `json:"routing_group" gorm:"size:64"`
	Enabled       bool   `json:"enabled"`
	CreatedAt     int64  `json:"created_at"`
}

// Each selected member gets a distinct bearer for the same TeamKey policy and
// budget. Removing this row invalidates only that member's copied credential.
type TeamKeyGrant struct {
	TeamKeySecret `gorm:"embedded"`
	TeamID        int `gorm:"not null;index:idx_team_key_grants_member"`
	KeyID         int `gorm:"primaryKey;autoIncrement:false"`
	UserID        int `gorm:"primaryKey;autoIncrement:false;index:idx_team_key_grants_member"`
}

func teamKeyCipher() (cipher.AEAD, error) {
	block, err := aes.NewCipher(common.TeamKeyEncryptionKey)
	if err != nil {
		return nil, err
	}
	return cipher.NewGCMWithRandomNonce(block)
}

func newTeamKeySecret(scope string) (TeamKeySecret, error) {
	raw, err := common.GenerateKey()
	if err != nil {
		return TeamKeySecret{}, err
	}
	aead, err := teamKeyCipher()
	if err != nil {
		return TeamKeySecret{}, err
	}
	raw = "tm_" + raw
	digest := fmt.Sprintf("%x", sha256.Sum256([]byte(raw)))
	sealed := aead.Seal(nil, nil, []byte(raw), []byte(scope+":"+digest))
	return TeamKeySecret{Masked: MaskTokenKey(raw), Digest: digest, Sealed: base64.RawStdEncoding.EncodeToString(sealed)}, nil
}

func (s TeamKeySecret) reveal(scope string) (string, error) {
	data, err := base64.RawStdEncoding.DecodeString(s.Sealed)
	if err != nil {
		return "", err
	}
	aead, err := teamKeyCipher()
	if err != nil {
		return "", err
	}
	raw, err := aead.Open(nil, nil, data, []byte(scope+":"+s.Digest))
	if err != nil {
		return "", err
	}
	return "sk-" + string(raw), nil
}

func (k *TeamKey) ownerScope() string { return fmt.Sprintf("%d:%d", k.TeamID, k.HolderID) }
func (g *TeamKeyGrant) scope() string {
	return fmt.Sprintf("grant:%d:%d:%d", g.TeamID, g.KeyID, g.UserID)
}

func (t *Team) CanManageKeys(m TeamMember) bool {
	return !m.Disabled && m.TeamID == t.ID && m.Role == TeamOwner && m.UserID == t.OwnerID
}

func (t *Team) VisibleKeys(tx *gorm.DB, m TeamMember) *gorm.DB {
	q := tx.Model(&TeamKey{}).Where("team_keys.team_id = ?", t.ID)
	if m.Disabled || m.TeamID != t.ID {
		return q.Where("1 = 0")
	}
	if !t.CanManageKeys(m) {
		q = q.Joins("JOIN team_key_grants ON team_key_grants.key_id = team_keys.id AND team_key_grants.team_id = team_keys.team_id AND team_key_grants.user_id = ?", m.UserID).
			Where("team_keys.kind = ?", TeamRestrictedKey)
	}
	return q
}

func (t *Team) CreateKey(tx *gorm.DB, m TeamMember, name, group string, policy TeamKeyPolicy, userIDs []int) error {
	if !t.CanManageKeys(m) {
		return ErrTeamAccess
	}
	if err := policy.validate(); err != nil {
		return err
	}
	name = strings.TrimSpace(name)
	if name == "" || utf8.RuneCountInString(name) > 80 {
		return ErrTeamInput
	}
	var count int64
	if err := tx.Model(&TeamKey{}).Where("team_id = ?", t.ID).Count(&count).Error; err != nil {
		return err
	}
	if count >= int64(operation_setting.GetMaxUserTokens()) {
		return ErrTeamInput
	}
	k := TeamKey{TeamKeyPolicy: policy, TeamID: t.ID, CreatorID: m.UserID, HolderID: m.UserID, Kind: TeamRestrictedKey, Name: name, RoutingGroup: group, Enabled: true}
	secret, err := newTeamKeySecret(k.ownerScope())
	if err != nil {
		return err
	}
	k.TeamKeySecret = secret
	if err := tx.Create(&k).Error; err != nil {
		return err
	}
	if err := t.replaceKeyGrants(tx, &k, userIDs); err != nil {
		return err
	}
	return t.event(tx, m.UserID, k.ID, "key_created")
}

// replaceKeyGrants preserves the credentials of members whose access did not change.
func (t *Team) replaceKeyGrants(tx *gorm.DB, k *TeamKey, userIDs []int) error {
	if len(userIDs) > 1000 {
		return ErrTeamInput
	}
	wanted := make(map[int]bool, len(userIDs))
	for _, id := range userIDs {
		if id <= 0 || id == t.OwnerID || wanted[id] {
			return ErrTeamInput
		}
		wanted[id] = true
	}
	if len(userIDs) > 0 {
		var n int64
		if err := tx.Model(&TeamMember{}).Joins("JOIN users ON users.id = team_members.user_id").
			Where("team_members.team_id = ? AND team_members.user_id IN ? AND users.deleted_at IS NULL", t.ID, userIDs).Count(&n).Error; err != nil {
			return err
		}
		if n != int64(len(userIDs)) {
			return ErrTeamInput
		}
	}
	var current []int
	if err := tx.Model(&TeamKeyGrant{}).Where("team_id = ? AND key_id = ?", t.ID, k.ID).Pluck("user_id", &current).Error; err != nil {
		return err
	}
	var removed []int
	for _, id := range current {
		if !wanted[id] {
			removed = append(removed, id)
		}
		delete(wanted, id)
	}
	if len(removed) > 0 {
		if err := tx.Where("team_id = ? AND key_id = ? AND user_id IN ?", t.ID, k.ID, removed).Delete(&TeamKeyGrant{}).Error; err != nil {
			return err
		}
	}
	if len(wanted) == 0 {
		return nil
	}
	added := make([]TeamKeyGrant, 0, len(wanted))
	for _, id := range userIDs {
		if !wanted[id] {
			continue
		}
		grant := TeamKeyGrant{TeamID: t.ID, KeyID: k.ID, UserID: id}
		secret, err := newTeamKeySecret(grant.scope())
		if err != nil {
			return err
		}
		grant.TeamKeySecret = secret
		added = append(added, grant)
	}
	return tx.CreateInBatches(&added, 100).Error
}

func (k *TeamKey) rotateOwnerSecret(tx *gorm.DB, owner int) error {
	k.HolderID = owner
	k.Kind = TeamRestrictedKey
	secret, err := newTeamKeySecret(k.ownerScope())
	if err != nil {
		return err
	}
	k.TeamKeySecret = secret
	return tx.Select("HolderID", "Kind", "Digest", "Sealed", "Masked").Updates(k).Error
}

func (t *Team) EditKey(tx *gorm.DB, m TeamMember, k *TeamKey, name, group string, policy TeamKeyPolicy, userIDs *[]int) error {
	if k.TeamID != t.ID || !t.CanManageKeys(m) {
		return ErrTeamAccess
	}
	if policy.QuotaLimit != nil {
		if *policy.QuotaLimit < k.Reserved || *policy.QuotaLimit > common.MaxWalletQuota-k.Spent {
			return ErrTeamFunds
		}
		total := *policy.QuotaLimit + k.Spent
		policy.QuotaLimit = &total
	}
	if err := policy.validate(); err != nil {
		return err
	}
	action := "key_updated"
	if k.Kind != TeamRestrictedKey {
		if userIDs == nil {
			return ErrTeamKeyReissue
		}
		if err := k.rotateOwnerSecret(tx, m.UserID); err != nil {
			return err
		}
		action = "key_reissued"
	}
	if userIDs != nil {
		if err := t.replaceKeyGrants(tx, k, *userIDs); err != nil {
			return err
		}
	}
	k.TeamKeyPolicy = policy
	k.Name = name
	k.RoutingGroup = group
	if err := tx.Select("Name", "RoutingGroup", "ExpiresAt", "QuotaLimit", "AllowIPs", "Models", "AutoGroups", "CrossGroupRetry").Updates(k).Error; err != nil {
		return err
	}
	return t.event(tx, m.UserID, k.ID, action)
}

func (t *Team) ReadKey(tx *gorm.DB, m TeamMember, id int) (string, error) {
	if m.TeamID != t.ID {
		return "", ErrTeamAccess
	}
	var k TeamKey
	if err := t.VisibleKeys(tx, m).Where("team_keys.id = ?", id).First(&k).Error; err != nil {
		return "", err
	}
	if k.Kind != TeamRestrictedKey {
		return "", ErrTeamKeyReissue
	}
	var raw string
	var err error
	if t.CanManageKeys(m) {
		if k.HolderID != m.UserID {
			return "", ErrTeamAccess
		}
		raw, err = k.TeamKeySecret.reveal(k.ownerScope())
	} else {
		var grant TeamKeyGrant
		if err := tx.First(&grant, "team_id = ? AND key_id = ? AND user_id = ?", t.ID, k.ID, m.UserID).Error; err != nil {
			return "", err
		}
		raw, err = grant.TeamKeySecret.reveal(grant.scope())
	}
	if err != nil {
		return "", err
	}
	if err := t.event(tx, m.UserID, id, "key_read"); err != nil {
		return "", err
	}
	return raw, nil
}

type TeamEntry struct {
	ID        int    `json:"id"`
	TeamID    int    `json:"team_id" gorm:"uniqueIndex:ux_team_entry,priority:1;index"`
	Reference string `json:"-" gorm:"uniqueIndex:ux_team_entry,priority:2;size:100"`
	ActorID   int    `json:"actor_id"`
	Kind      string `json:"kind" gorm:"size:20"`
	Amount    int    `json:"amount" gorm:"type:bigint"`
	CreatedAt int64  `json:"created_at"`
}

// WalletEntries returns team-wide history only for managers. Members can see
// the shared balance in the overview, but not another person's transactions.
func (m TeamMember) WalletEntries(tx *gorm.DB) ([]TeamEntry, error) {
	entries := []TeamEntry{}
	q := tx.Where("team_id = ?", m.TeamID)
	switch m.Role {
	case TeamMemberRole:
		q = q.Where("actor_id = ?", m.UserID)
	case TeamOwner, TeamAdmin:
	default:
		return nil, ErrTeamAccess
	}
	err := q.Order("id DESC").Limit(200).Find(&entries).Error
	return entries, err
}

type TeamUsage struct {
	// Empty on legacy or owner reservations, which never debited a member.
	MemberGeneration string `json:"-" gorm:"size:32"`
	PromptTokens     *int   `json:"prompt_tokens" gorm:"type:bigint"`
	CompletionTokens *int   `json:"completion_tokens" gorm:"type:bigint"`
	TaskID           string `json:"task_id,omitempty" gorm:"size:100"`
	ID               int    `json:"id"`
	TeamID           int    `json:"team_id" gorm:"uniqueIndex:ux_team_usage,priority:1;index"`
	RequestID        string `json:"request_id" gorm:"uniqueIndex:ux_team_usage,priority:2;size:64"`
	KeyID            int    `json:"key_id"`
	MemberID         int    `json:"member_id" gorm:"index"`
	ModelName        string `json:"model_name" gorm:"size:255"`
	Day              string `json:"-" gorm:"size:10"`
	Month            string `json:"-" gorm:"size:7"`
	Ceiling          int    `json:"reserved" gorm:"type:bigint"`
	Charge           int    `json:"charge" gorm:"type:bigint"`
	State            string `json:"state" gorm:"size:10"`
	CreatedAt        int64  `json:"created_at"`
}

func TeamTaskBelongsToMember(teamID, keyID, userID int, taskID string) (bool, error) {
	var count int64
	err := DB.Model(&TeamUsage{}).Where("team_id = ? AND key_id = ? AND member_id = ? AND task_id = ?", teamID, keyID, userID, taskID).Count(&count).Error
	return count > 0, err
}

type TeamPeriod struct {
	TeamID   int    `gorm:"primaryKey;autoIncrement:false"`
	Period   string `gorm:"primaryKey;size:10"`
	Spent    int    `gorm:"type:bigint;not null"`
	Reserved int    `gorm:"type:bigint;not null"`
}

// transfer uses a namespaced ledger reference under the team lock. The caller
// synchronizes a committed credit or compensates a rolled-back cache debit.
func (t *Team) transfer(tx *gorm.DB, m TeamMember, amount int, direction, reference string, cacheDelta *int) error {
	if m.TeamID != t.ID || m.Role != TeamOwner || m.UserID != t.OwnerID {
		return ErrTeamAccess
	}
	if amount <= 0 || common.ValidateWalletQuota(amount) != nil || (direction != "deposit" && direction != "withdraw") {
		return ErrTeamInput
	}
	var e TeamEntry
	err := tx.Where("team_id = ? AND reference = ?", t.ID, reference).First(&e).Error
	delta := amount
	if direction == "withdraw" {
		delta = -amount
	}
	if err == nil {
		if e.Amount == delta && e.ActorID == m.UserID {
			return nil
		}
		return ErrTeamInput
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	if delta < 0 && t.Balance-t.Reserved < amount || delta > 0 && t.Balance > common.MaxWalletQuota-amount {
		return ErrTeamFunds
	}
	if delta > 0 && common.BatchUpdateEnabled && !common.RedisEnabled {
		return ErrTeamFunds
	}
	if delta > 0 && common.RedisEnabled {
		result, err := cacheTryReserveUserQuota(m.UserID, int64(amount))
		if err == nil && result == cacheQuotaMiss {
			// A cold cache may not include unflushed debits; do not rehydrate from a stale DB balance in batch mode.
			if common.BatchUpdateEnabled {
				return ErrTeamFunds
			}
			var user User
			if err := tx.First(&user, m.UserID).Error; err != nil {
				return err
			}
			if err := populateUserCache(user); err != nil {
				return err
			}
			result, err = cacheTryReserveUserQuota(m.UserID, int64(amount))
		}
		if err != nil {
			return err
		}
		if result != cacheQuotaOK {
			return ErrTeamFunds
		}
		*cacheDelta = -amount
	}
	q := tx.Model(&User{}).Where("id = ? AND status = ?", m.UserID, common.UserStatusEnabled)
	if delta > 0 {
		q = q.Where("quota >= ?", amount)
	} else {
		q = q.Where("quota <= ?", common.MaxWalletQuota-amount)
	}
	res := q.UpdateColumn("quota", gorm.Expr("quota - ?", delta))
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected != 1 {
		return ErrTeamFunds
	}
	if err = tx.Model(t).UpdateColumn("balance", gorm.Expr("balance + ?", delta)).Error; err != nil {
		return err
	}
	if delta < 0 {
		*cacheDelta = amount
	}
	return tx.Create(&TeamEntry{TeamID: t.ID, Reference: reference, ActorID: m.UserID, Kind: direction, Amount: delta}).Error
}
func TransferTeamFunds(id int, identity AuthSessionIdentity, amount int, direction, reference string) error {
	var delta int
	err := TeamMutation(id, identity.UserID, []string{TeamOwner}, func(tx *gorm.DB, t *Team, m TeamMember) error {
		if err := ValidateAuthSessionWithTx(tx, identity); err != nil {
			return ErrTeamAccess
		}
		if reference == "" || len(reference) > 64 {
			return ErrTeamInput
		}
		return t.transfer(tx, m, amount, direction, "transfer:"+reference, &delta)
	})
	if err != nil && delta < 0 {
		syncCreditUserQuotaCache(identity.UserID, -delta, "team transfer rollback")
	} else if err == nil && delta > 0 {
		syncCreditUserQuotaCache(identity.UserID, delta, "team withdrawal")
	}
	return err
}
func (t *Team) RedeemCode(tx *gorm.DB, actor int, code string) error {
	if t.OwnerID != actor {
		return ErrTeamAccess
	}
	if code == "" || len(code) > 128 {
		return ErrTeamInput
	}
	var r Redemption
	if err := lockForUpdate(tx).Where(commonKeyCol+" = ?", code).First(&r).Error; err != nil {
		return ErrTeamInput
	}
	now := time.Now().Unix()
	if r.Quota <= 0 || r.Quota > common.MaxWalletQuota-t.Balance || r.Status != common.RedemptionCodeStatusEnabled || r.ExpiredTime != 0 && r.ExpiredTime < now {
		return ErrTeamInput
	}
	res := tx.Model(&r).Where("status = ?", common.RedemptionCodeStatusEnabled).Updates(map[string]any{"status": common.RedemptionCodeStatusUsed, "redeemed_time": now, "used_user_id": actor})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected != 1 {
		return ErrTeamInput
	}
	if err := tx.Model(t).UpdateColumn("balance", gorm.Expr("balance + ?", r.Quota)).Error; err != nil {
		return err
	}
	return tx.Create(&TeamEntry{TeamID: t.ID, ActorID: actor, Kind: "redemption", Reference: fmt.Sprintf("redeem:%d", r.Id), Amount: r.Quota}).Error
}

type TeamAllowanceError struct{ Available, Required int }

func (e *TeamAllowanceError) Error() string {
	return fmt.Sprintf("insufficient member allowance: available %d, required %d", e.Available, e.Required)
}

// ReserveTeamCall is internal: the caller must derive the ceiling from an enforceable
// provider contract. Never accept a client estimate or a nullable maximum as a bound.
func ReserveTeamCall(id, keyID int, digest, request, modelName string, maximum int, now time.Time) error {
	if maximum < 0 || maximum > common.MaxQuota || len(request) == 0 || len(request) > 64 {
		return ErrTeamInput
	}
	return DB.Transaction(func(tx *gorm.DB) error {
		var t Team
		if err := lockForUpdate(tx).First(&t, "id = ? AND dissolved_at = 0", id).Error; err != nil {
			return err
		}
		// Recheck the exact bearer under the team lock. Revocation or owner
		// transfer between token authentication and reservation cannot start a call.
		k, member, err := teamKeyByDigest(tx, digest)
		if err != nil {
			return err
		}
		if k.ID != keyID || k.TeamID != id {
			return ErrTeamAccess
		}
		bearer, err := t.authorizeKeyBearer(tx, &k, member, digest, now)
		if err != nil {
			return err
		}
		generation := ""
		if member != t.OwnerID {
			generation = bearer.Generation
		}
		var old TeamUsage
		err = tx.Where("team_id = ? AND request_id = ?", id, request).First(&old).Error
		if err == nil {
			if old.KeyID == keyID && old.MemberID == member && old.MemberGeneration == generation && old.ModelName == modelName && old.Ceiling == maximum && old.State == "reserved" {
				return nil
			}
			return ErrTeamInput
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		zone, err := time.LoadLocation(t.Timezone)
		if err != nil {
			return err
		}
		date := now.In(zone)
		day, month := date.Format("2006-01-02"), date.Format("2006-01")
		if generation != "" && maximum > 0 {
			if maximum > bearer.AvailableQuota {
				return &TeamAllowanceError{Available: bearer.AvailableQuota, Required: maximum}
			}
			if err := tx.Model(&bearer).Updates(map[string]any{"available_quota": bearer.AvailableQuota - maximum, "held_quota": bearer.HeldQuota + maximum, "revision": bearer.Revision + 1}).Error; err != nil {
				return err
			}
		}
		if maximum > t.Balance-t.Reserved || maximum > common.MaxWalletQuota-k.Spent-k.Reserved || k.QuotaLimit != nil && maximum > *k.QuotaLimit-k.Spent-k.Reserved {
			return ErrTeamFunds
		}
		for i, period := range []string{day, month} {
			p := TeamPeriod{TeamID: id, Period: period}
			if err := tx.Where("team_id = ? AND period = ?", id, period).FirstOrCreate(&p).Error; err != nil {
				return err
			}
			limit := t.DailyLimit
			if i == 1 {
				limit = t.MonthlyLimit
			}
			if limit != nil && maximum > *limit-p.Spent-p.Reserved || maximum > common.MaxWalletQuota-p.Spent-p.Reserved {
				return ErrTeamFunds
			}
			if err := tx.Model(&p).UpdateColumn("reserved", gorm.Expr("reserved + ?", maximum)).Error; err != nil {
				return err
			}
		}
		if err := tx.Model(&t).UpdateColumn("reserved", gorm.Expr("reserved + ?", maximum)).Error; err != nil {
			return err
		}
		if err := tx.Model(&k).UpdateColumn("reserved", gorm.Expr("reserved + ?", maximum)).Error; err != nil {
			return err
		}
		return tx.Create(&TeamUsage{TeamID: id, RequestID: request, KeyID: keyID, MemberID: member, MemberGeneration: generation, ModelName: modelName, Day: day, Month: month, Ceiling: maximum, State: "reserved"}).Error
	})
}
func SettleTeamCall(id int, request string, reported int, refund bool) error {
	return DB.Transaction(func(tx *gorm.DB) error { return settleTeamCall(tx, id, request, reported, refund) })
}
func settleTeamCall(tx *gorm.DB, id int, request string, reported int, refund bool) error {
	if reported < 0 || refund && reported != 0 {
		return ErrTeamInput
	}

	var t Team
	if err := lockForUpdate(tx).First(&t, "id = ?", id).Error; err != nil {
		return err
	}
	var u TeamUsage
	if err := tx.Where("team_id = ? AND request_id = ?", id, request).First(&u).Error; err != nil {
		return err
	}
	actual := min(reported, u.Ceiling)
	state := "settled"
	if refund {
		state = "refunded"
	}
	if u.State != "reserved" {
		if u.State == state && u.Charge == actual {
			return nil
		}
		return ErrTeamInput
	}
	if reported > u.Ceiling {
		common.SysError(common.LogText("team %d request %s exceeded its reserved upper bound", id, request))
	}
	if t.Reserved < u.Ceiling || t.Balance < actual {
		return ErrTeamFunds
	}
	if err := tx.Model(&t).Updates(map[string]any{"balance": gorm.Expr("balance - ?", actual), "reserved": gorm.Expr("reserved - ?", u.Ceiling)}).Error; err != nil {
		return err
	}
	for _, period := range []string{u.Day, u.Month} {
		r := tx.Model(&TeamPeriod{}).Where("team_id = ? AND period = ? AND reserved >= ?", id, period, u.Ceiling).Updates(map[string]any{"spent": gorm.Expr("spent + ?", actual), "reserved": gorm.Expr("reserved - ?", u.Ceiling)})
		if r.Error != nil {
			return r.Error
		}
		if u.Ceiling > 0 && r.RowsAffected != 1 {
			return ErrTeamFunds
		}
	}
	if u.Ceiling > 0 {
		r := tx.Model(&TeamKey{}).Where("team_id = ? AND id = ? AND reserved >= ?", id, u.KeyID, u.Ceiling).Updates(map[string]any{"spent": gorm.Expr("spent + ?", actual), "reserved": gorm.Expr("reserved - ?", u.Ceiling)})
		if r.Error != nil {
			return r.Error
		}
		if r.RowsAffected != 1 {
			return ErrTeamFunds
		}
	}
	if u.MemberGeneration != "" && u.Ceiling > 0 {
		// A disabled member keeps their allowance. A removed membership does not;
		// never refund an old hold to a new membership of the same user.
		var member TeamMember
		err := tx.First(&member, "team_id = ? AND user_id = ? AND generation = ?", id, u.MemberID, u.MemberGeneration).Error
		switch {
		case errors.Is(err, gorm.ErrRecordNotFound):
		case err != nil:
			return err
		default:
			release := u.Ceiling - actual
			if member.HeldQuota < u.Ceiling || member.AvailableQuota > common.MaxWalletQuota-release {
				return ErrTeamFunds
			}
			if err := tx.Model(&member).Updates(map[string]any{"held_quota": member.HeldQuota - u.Ceiling, "available_quota": member.AvailableQuota + release, "revision": member.Revision + 1}).Error; err != nil {
				return err
			}
		}
	}
	if err := tx.Model(&u).Updates(map[string]any{"state": state, "charge": actual}).Error; err != nil {
		return err
	}
	return tx.Create(&TeamEntry{TeamID: id, Kind: state, Amount: -actual, Reference: "usage:" + request, ActorID: u.MemberID}).Error
}

// teamKeyByDigest resolves the owner bearer or a member bearer to the same
// logical TeamKey. It never opens or loads encrypted plaintext on the relay path.
func teamKeyByDigest(tx *gorm.DB, digest string) (TeamKey, int, error) {
	var k TeamKey
	if len(digest) != 64 {
		return k, 0, ErrTeamAccess
	}
	err := tx.Omit("sealed").First(&k, "digest = ? AND kind = ? AND enabled = ?", digest, TeamRestrictedKey, true).Error
	if err == nil {
		return k, k.HolderID, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return k, 0, err
	}
	var grant TeamKeyGrant
	if err := tx.Select("team_id", "key_id", "user_id").First(&grant, "digest = ?", digest).Error; err != nil {
		return k, 0, err
	}
	err = tx.Omit("sealed").First(&k, "id = ? AND team_id = ? AND kind = ? AND enabled = ?", grant.KeyID, grant.TeamID, TeamRestrictedKey, true).Error
	return k, grant.UserID, err
}

func (t *Team) authorizeKeyBearer(tx *gorm.DB, k *TeamKey, user int, digest string, now time.Time) (TeamMember, error) {
	var member TeamMember
	// An ownership change cannot turn an old bearer into one for the new owner.
	if (k.Digest == digest) != (user == t.OwnerID) || k.ExpiresAt > 0 && k.ExpiresAt <= now.Unix() {
		return member, ErrTeamAccess
	}
	err := tx.Select("team_members.*").Joins("JOIN users ON users.id = team_members.user_id").
		Where("team_members.team_id = ? AND team_members.user_id = ? AND team_members.disabled = ? AND users.status = ? AND users.deleted_at IS NULL", t.ID, user, false, common.UserStatusEnabled).First(&member).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return member, ErrTeamAccess
	}
	return member, err
}

type TeamKeyCredential struct {
	Digest string
	UserID int
}

// AuthenticateTeamKey checks the bearer and active team membership without decrypting it.
func AuthenticateTeamKey(raw string) (TeamKey, Team, TeamKeyCredential, error) {
	var k TeamKey
	var t Team
	if len(raw) != 51 || !strings.HasPrefix(raw, "tm_") {
		return k, t, TeamKeyCredential{}, ErrTeamAccess
	}
	credential := TeamKeyCredential{Digest: fmt.Sprintf("%x", sha256.Sum256([]byte(raw)))}
	err := DB.Transaction(func(tx *gorm.DB) error {
		var err error
		k, credential.UserID, err = teamKeyByDigest(tx, credential.Digest)
		if err != nil {
			return err
		}
		if err := tx.First(&t, "id = ? AND dissolved_at = 0", k.TeamID).Error; err != nil {
			return err
		}
		_, err = t.authorizeKeyBearer(tx, &k, credential.UserID, credential.Digest, time.Now())
		return err
	})
	return k, t, credential, err
}
