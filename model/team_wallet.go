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

// TeamSharedKey is explicitly shareable. Pre-existing holder-bound keys keep their original disclosure policy.
const TeamSharedKey = "shared"

type TeamKey struct {
	TeamKeyPolicy `gorm:"embedded"`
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
	Masked        string `json:"masked" gorm:"size:32"`
	Digest        string `json:"-" gorm:"uniqueIndex;size:64;not null"`
	Sealed        string `json:"-" gorm:"type:text"`
	CreatedAt     int64  `json:"created_at"`
}

func (k *TeamKey) cipher() (cipher.AEAD, []byte, error) {
	block, err := aes.NewCipher(common.TeamKeyEncryptionKey)
	if err != nil {
		return nil, nil, err
	}
	aead, err := cipher.NewGCMWithRandomNonce(block)
	return aead, []byte(fmt.Sprintf("%d:%d:%s", k.TeamID, k.HolderID, k.Digest)), err
}
func (t *Team) CreateKey(tx *gorm.DB, m TeamMember, name, kind, group string, holder int, policy TeamKeyPolicy) error {
	if err := policy.validate(); err != nil {
		return err
	}
	name = strings.TrimSpace(name)
	if name == "" || utf8.RuneCountInString(name) > 80 || (kind != "member" && kind != "project" && kind != TeamSharedKey) {
		return ErrTeamInput
	}
	if holder == 0 {
		holder = m.UserID
	}
	if m.Role == TeamMemberRole && (!t.MemberKeys || kind == "project" || holder != m.UserID) {
		return ErrTeamAccess
	}
	if kind != "member" && holder != m.UserID {
		return ErrTeamInput
	}
	if _, err := t.member(tx, holder); err != nil {
		return err
	}
	var count int64
	if err := tx.Model(&TeamKey{}).Where("team_id = ?", t.ID).Count(&count).Error; err != nil {
		return err
	}
	if count >= int64(operation_setting.GetMaxUserTokens()) {
		return ErrTeamInput
	}
	raw, err := common.GenerateKey()
	if err != nil {
		return err
	}
	raw = "tm_" + raw
	k := TeamKey{TeamKeyPolicy: policy, TeamID: t.ID, CreatorID: m.UserID, HolderID: holder, Kind: kind, Name: name, RoutingGroup: group, Enabled: true, Masked: MaskTokenKey(raw), Digest: fmt.Sprintf("%x", sha256.Sum256([]byte(raw)))}
	aead, aad, err := k.cipher()
	if err != nil {
		return err
	}
	k.Sealed = base64.RawStdEncoding.EncodeToString(aead.Seal(nil, nil, []byte(raw), aad))
	if err := tx.Create(&k).Error; err != nil {
		return err
	}
	return t.event(tx, m.UserID, k.ID, "key_created")
}

// Being the holder permits use, not expansion of the policy set by a manager.
// Ordinary members may manage only their own self-issued keys while issuance is enabled.
func (t *Team) CanManageKey(m TeamMember, k *TeamKey) bool {
	if m.TeamID != t.ID || k.TeamID != t.ID {
		return false
	}
	switch m.Role {
	case TeamOwner, TeamAdmin:
		return true
	case TeamMemberRole:
		return t.MemberKeys && (k.Kind == "member" || k.Kind == TeamSharedKey) && k.CreatorID == m.UserID && k.HolderID == m.UserID
	}
	return false
}

func (t *Team) EditKey(tx *gorm.DB, m TeamMember, k *TeamKey, name, group string, policy TeamKeyPolicy) error {
	if !t.CanManageKey(m, k) {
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
	k.TeamKeyPolicy = policy
	k.Name = name
	k.RoutingGroup = group
	if err := tx.Select("Name", "RoutingGroup", "ExpiresAt", "QuotaLimit", "AllowIPs", "Models", "AutoGroups", "CrossGroupRetry").Updates(k).Error; err != nil {
		return err
	}
	return t.event(tx, m.UserID, k.ID, "key_updated")
}
func (t *Team) ReadKey(tx *gorm.DB, m TeamMember, id int) (string, error) {
	var k TeamKey
	if m.TeamID != t.ID {
		return "", ErrTeamAccess
	}
	q := tx.Where("team_id = ? AND id = ?", t.ID, id)
	if m.Role == TeamMemberRole {
		q = q.Where("kind = ? OR (kind = ? AND holder_id = ?)", TeamSharedKey, "member", m.UserID)
	} else {
		q = q.Where("kind = ? OR holder_id = ?", TeamSharedKey, m.UserID)
	}
	if err := q.First(&k).Error; err != nil {
		return "", err
	}
	data, err := base64.RawStdEncoding.DecodeString(k.Sealed)
	if err != nil {
		return "", err
	}
	aead, aad, err := k.cipher()
	if err != nil {
		return "", err
	}
	raw, err := aead.Open(nil, nil, data, aad)
	if err != nil {
		return "", err
	}
	if err = t.event(tx, m.UserID, id, "key_read"); err != nil {
		return "", err
	}
	return "sk-" + string(raw), nil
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
type TeamPeriod struct {
	TeamID   int    `gorm:"primaryKey;autoIncrement:false"`
	Period   string `gorm:"primaryKey;size:10"`
	Spent    int    `gorm:"type:bigint;not null"`
	Reserved int    `gorm:"type:bigint;not null"`
}

// transferToTeam is called under the team lock; the caller compensates a live-cache reservation if the database transaction rolls back.
func (t *Team) transfer(tx *gorm.DB, m TeamMember, amount int, direction, reference string, cacheDelta *int) error {
	if m.TeamID != t.ID || m.Role != TeamOwner || m.UserID != t.OwnerID {
		return ErrTeamAccess
	}
	if amount <= 0 || common.ValidateWalletQuota(amount) != nil || (direction != "deposit" && direction != "withdraw") || reference == "" || len(reference) > 64 {
		return ErrTeamInput
	}
	ref := "transfer:" + reference
	var e TeamEntry
	err := tx.Where("team_id = ? AND reference = ?", t.ID, ref).First(&e).Error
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
	return tx.Create(&TeamEntry{TeamID: t.ID, Reference: ref, ActorID: m.UserID, Kind: direction, Amount: delta}).Error
}
func TransferTeamFunds(id int, identity AuthSessionIdentity, amount int, direction, reference string) error {
	var delta int
	err := TeamMutation(id, identity.UserID, []string{TeamOwner}, func(tx *gorm.DB, t *Team, m TeamMember) error {
		if err := ValidateAuthSessionWithTx(tx, identity); err != nil {
			return ErrTeamAccess
		}
		return t.transfer(tx, m, amount, direction, reference, &delta)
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

// ReserveTeamCall is internal: the caller must derive the ceiling from an enforceable
// provider contract. Never accept a client estimate or a nullable maximum as a bound.
func ReserveTeamCall(id, keyID int, request, modelName string, maximum int, now time.Time) error {
	if maximum < 0 || maximum > common.MaxQuota || len(request) == 0 || len(request) > 64 {
		return ErrTeamInput
	}
	return DB.Transaction(func(tx *gorm.DB) error {
		var t Team
		if err := lockForUpdate(tx).First(&t, "id = ? AND dissolved_at = 0", id).Error; err != nil {
			return err
		}
		var k TeamKey
		if err := tx.Where("id = ? AND team_id = ? AND enabled = ?", keyID, id, true).First(&k).Error; err != nil {
			return ErrTeamAccess
		}
		member := 0
		if k.ExpiresAt > 0 && k.ExpiresAt <= now.Unix() {
			return ErrTeamAccess
		}
		if k.Kind == "member" {
			if _, err := t.member(tx, k.HolderID); err != nil {
				return err
			}
			var n int64
			if err := tx.Model(&User{}).Where("id = ? AND status = ?", k.HolderID, common.UserStatusEnabled).Count(&n).Error; err != nil {
				return err
			}
			if n != 1 {
				return ErrTeamAccess
			}
			member = k.HolderID
		}
		var old TeamUsage
		err := tx.Where("team_id = ? AND request_id = ?", id, request).First(&old).Error
		if err == nil {
			if old.KeyID == keyID && old.ModelName == modelName && old.Ceiling == maximum && old.State == "reserved" {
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
		return tx.Create(&TeamUsage{TeamID: id, RequestID: request, KeyID: keyID, MemberID: member, ModelName: modelName, Day: day, Month: month, Ceiling: maximum, State: "reserved"}).Error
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
	if err := tx.Model(&u).Updates(map[string]any{"state": state, "charge": actual}).Error; err != nil {
		return err
	}
	return tx.Create(&TeamEntry{TeamID: id, Kind: state, Amount: -actual, Reference: "usage:" + request, ActorID: u.MemberID}).Error
}

// AuthenticateTeamKey never decrypts credentials. Project keys belong to the team even after their original holder leaves.
func AuthenticateTeamKey(raw string) (TeamKey, Team, error) {
	var k TeamKey
	var t Team
	if len(raw) != 51 || !strings.HasPrefix(raw, "tm_") {
		return k, t, ErrTeamAccess
	}
	err := DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Omit("sealed").Where("digest = ? AND enabled = ?", fmt.Sprintf("%x", sha256.Sum256([]byte(raw))), true).First(&k).Error; err != nil {
			return err
		}
		if err := tx.First(&t, "id = ? AND dissolved_at = 0", k.TeamID).Error; err != nil {
			return err
		}
		if k.ExpiresAt > 0 && k.ExpiresAt <= time.Now().Unix() {
			return ErrTeamAccess
		}
		if k.Kind == "project" || k.Kind == TeamSharedKey {
			return nil
		}
		if k.Kind != "member" {
			return ErrTeamAccess
		}
		var n int64
		if err := tx.Model(&TeamMember{}).Joins("JOIN users ON users.id = team_members.user_id").Where("team_id = ? AND user_id = ? AND users.status = ? AND users.deleted_at IS NULL", k.TeamID, k.HolderID, common.UserStatusEnabled).Count(&n).Error; err != nil {
			return err
		}
		if n != 1 {
			return ErrTeamAccess
		}
		return nil
	})
	return k, t, err
}
