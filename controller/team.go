package controller

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/ratio_setting"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func TeamBrowserSession(c *gin.Context) {
	if !common.TeamWorkspacesEnabled {
		c.AbortWithStatus(http.StatusNotFound)
		return
	}
	if _, ok := middleware.GetSessionAuthIdentity(c); !ok {
		c.AbortWithStatus(http.StatusForbidden)
		return
	}
	if c.Request.Method != "GET" && c.GetHeader("Sec-Fetch-Site") == "cross-site" {
		c.AbortWithStatus(http.StatusForbidden)
		return
	}
	c.Next()
}
func teamReply(c *gin.Context, data any, err error) {
	switch {
	case err == nil:
		common.ApiSuccess(c, data)
	case errors.Is(err, model.ErrTeamAccess), errors.Is(err, gorm.ErrRecordNotFound):
		common.ApiErrorStatus(c, 403, common.NewMessage("Team access denied"))
	case errors.Is(err, model.ErrTeamInput):
		common.ApiErrorStatus(c, 400, common.NewMessage("Invalid team operation"))
	case errors.Is(err, model.ErrTeamFunds):
		common.ApiErrorStatus(c, 409, common.NewMessage("Insufficient available balance or budget"))
	case errors.Is(err, model.ErrTeamMemberChanged), errors.Is(err, model.ErrTeamKeyReissue), errors.Is(err, model.ErrTeamDissolutionChanged), errors.Is(err, model.ErrTeamDissolutionPendingPayments),
		errors.Is(err, model.ErrTeamDissolutionPendingUsage), errors.Is(err, model.ErrWalletQuotaLimitExceeded):
		common.ApiErrorStatus(c, http.StatusConflict, err)
	default:
		common.SysError(common.LogText("team workspace operation failed (%T)", err))
		common.ApiErrorStatus(c, 500, common.NewMessage("Please try again later."))
	}
}
func TeamIndex(c *gin.Context) {
	rows, err := model.ListTeams(c.GetInt("id"))
	if err != nil {
		teamReply(c, nil, err)
		return
	}
	inv, err := model.PendingTeamInvites(c.GetInt("id"))
	teamReply(c, gin.H{"teams": rows, "invites": inv}, err)
}
func CreateTeam(c *gin.Context) {
	var s model.TeamSettings
	if c.ShouldBindJSON(&s) != nil {
		teamReply(c, nil, model.ErrTeamInput)
		return
	}
	t, err := model.CreateTeam(c.GetInt("id"), s, common.GetEnvOrDefaultString("TZ", "UTC"))
	teamReply(c, t, err)
}
func ApplyTeam(c *gin.Context) {
	var input struct {
		Token string `json:"token"`
	}
	if c.ShouldBindJSON(&input) != nil {
		teamReply(c, nil, model.ErrTeamInput)
		return
	}
	teamReply(c, nil, model.ApplyTeamLink(c.GetInt("id"), input.Token))
}
func ResolveTeamInvite(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("teamId"))
	request, _ := strconv.Atoi(c.Param("requestId"))
	var input struct {
		Accept *bool `json:"accept"`
	}
	if c.ShouldBindJSON(&input) != nil || input.Accept == nil {
		teamReply(c, nil, model.ErrTeamInput)
		return
	}
	teamReply(c, nil, model.ResolveTeamRequest(id, c.GetInt("id"), request, *input.Accept))
}
func GetTeamPanel(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("teamId"))
	actor := c.GetInt("id")
	panel := c.Param("panel")
	var data any
	err := model.TeamMutation(id, actor, nil, func(tx *gorm.DB, t *model.Team, m model.TeamMember) error {
		switch panel {
		case "overview":
			zone, err := time.LoadLocation(t.Timezone)
			if err != nil {
				return err
			}
			now := time.Now().In(zone)
			day, month := now.Format("2006-01-02"), now.Format("2006-01")
			var periods []model.TeamPeriod
			if err := tx.Where("team_id = ? AND period IN ?", id, []string{day, month}).Find(&periods).Error; err != nil {
				return err
			}
			spent := map[string]int{}
			for _, p := range periods {
				spent[p.Period] = p.Spent
			}
			var totals struct {
				Used  int64
				Calls int64
			}
			if err := tx.Model(&model.TeamUsage{}).Select("COALESCE(SUM(charge),0) AS used, COUNT(*) AS calls").Where("team_id = ? AND state = ?", id, "settled").Scan(&totals).Error; err != nil {
				return err
			}
			var myQuota *int
			if m.Role != model.TeamOwner {
				myQuota = &m.AvailableQuota
			}
			data = gin.H{"membership_generation": m.Generation, "my_available_quota": myQuota, "can_manage_members": m.CanManageMembers(), "can_read_all_logs": m.CanReadAllLogs(), "used_quota": totals.Used, "request_count": totals.Calls, "team": t, "role": m.Role, "groups": service.GetUserUsableGroups(t.PricingGroup), "auto_groups": service.GetUserAutoGroup(t.PricingGroup), "day_spent": spent[day], "month_spent": spent[month], "relay_enabled": common.TeamRelayEnabled}
			return nil
		case "members":
			if !m.CanManageMembers() {
				return model.ErrTeamAccess
			}
			members := []model.TeamMember{}
			if err := tx.Model(&model.TeamMember{}).Select("team_members.*, users.username AS username").Joins("JOIN users ON users.id = team_members.user_id").Where("team_id = ?", id).Order("team_members.user_id").Find(&members).Error; err != nil {
				return err
			}
			requests := []model.TeamRequest{}
			if m.Role != model.TeamMemberRole {
				if err := tx.Model(&model.TeamRequest{}).Select("team_requests.*, users.username AS username").Joins("JOIN users ON users.id = team_requests.user_id").Where("team_id = ? AND expires_at > ?", id, time.Now().Unix()).Order("team_requests.id DESC").Limit(200).Find(&requests).Error; err != nil {
					return err
				}
			}
			data = gin.H{"members": members, "requests": requests}
			return nil
		case "keys", "playground":
			if panel == "playground" && !teamModuleEnabled("chat", "playground") {
				return model.ErrTeamAccess
			}
			rows := []model.TeamKey{}
			q := t.VisibleKeys(tx, m)
			data = &rows
			return q.Omit("sealed", "digest", "masked").Order("team_keys.id DESC").Limit(200).Find(&rows).Error
		case "wallet":
			rows, err := m.WalletEntries(tx)
			data = rows
			return err
		case "logs", "tasks":
			rows := []model.TeamUsage{}
			q := tx.Where("team_id = ?", id)
			if panel == "tasks" {
				q = q.Where("task_id <> ?", "")
			}
			if !m.CanReadAllLogs() {
				q = q.Where("member_id = ?", actor)
			}
			data = &rows
			return q.Order("id DESC").Limit(200).Find(&rows).Error
		case "analytics":
			var totals []struct {
				ModelName        string `json:"model_name"`
				Calls            int64  `json:"calls"`
				PromptTokens     *int64 `json:"prompt_tokens"`
				CompletionTokens *int64 `json:"completion_tokens"`
				Charge           int64  `json:"charge"`
			}
			data = &totals
			return tx.Model(&model.TeamUsage{}).Select("model_name, COUNT(*) AS calls, SUM(charge) AS charge, SUM(prompt_tokens) AS prompt_tokens, SUM(completion_tokens) AS completion_tokens").Where("team_id = ? AND state = ?", id, "settled").Group("model_name").Order("model_name").Scan(&totals).Error
		case "audit":
			if !teamModuleEnabled("console", "audit") {
				return model.ErrTeamAccess
			}
			rows := []model.TeamEvent{}
			q := tx.Where("team_id = ?", id)
			if !m.CanReadAllLogs() {
				q = q.Where("actor_id = ?", actor)
			}
			data = &rows
			return q.Order("id DESC").Limit(200).Find(&rows).Error
		default:
			return model.ErrTeamInput
		}
	})
	teamReply(c, data, err)
}
func SaveTeamSettings(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("teamId"))
	var s model.TeamSettings
	if c.ShouldBindJSON(&s) != nil {
		teamReply(c, nil, model.ErrTeamInput)
		return
	}
	err := model.TeamMutation(id, c.GetInt("id"), []string{model.TeamOwner}, func(tx *gorm.DB, t *model.Team, m model.TeamMember) error { return s.Save(tx, t, m.UserID) })
	teamReply(c, nil, err)
}
func ManageTeamInvitation(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("teamId"))
	actor := c.GetInt("id")
	var input struct {
		Action   string `json:"action"`
		Username string `json:"username"`
	}
	if c.ShouldBindJSON(&input) != nil {
		teamReply(c, nil, model.ErrTeamInput)
		return
	}
	var data any
	err := model.TeamMutation(id, actor, []string{model.TeamOwner, model.TeamAdmin}, func(tx *gorm.DB, t *model.Team, m model.TeamMember) error {
		if !m.CanManageMembers() {
			return model.ErrTeamAccess
		}
		switch input.Action {
		case "invite":
			if len(strings.TrimSpace(input.Username)) == 0 || len(input.Username) > 100 {
				return model.ErrTeamInput
			}
			return t.Invite(tx, actor, input.Username)
		case "link":
			raw, err := t.EnsureInviteLink(tx, actor)
			data = gin.H{"token": raw}
			return err
		case "revoke":
			if err := tx.Model(t).Updates(map[string]any{"link_hash": "", "link_expiry": 0}).Error; err != nil {
				return err
			}
			return tx.Create(&model.TeamEvent{TeamID: id, ActorID: actor, Action: "link_revoked"}).Error
		default:
			return model.ErrTeamInput
		}
	})
	teamReply(c, data, err)
}
func ManageTeamMember(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("teamId"))
	target, _ := strconv.Atoi(c.Param("memberId"))
	var input struct {
		Role       string                `json:"role"`
		Action     string                `json:"action"`
		Edit       *model.TeamMemberEdit `json:"edit"`
		Generation string                `json:"generation"`
	}
	if c.ShouldBindJSON(&input) != nil || target <= 0 || input.Role != "" && input.Action != "" {
		teamReply(c, nil, model.ErrTeamInput)
		return
	}
	op := service.TeamOperationContext{TeamID: id, TargetID: target, Action: input.Action, Edit: input.Edit, Generation: input.Generation}
	if input.Role != "" {
		switch input.Role {
		case model.TeamAdmin:
			op.Action = "promote"
		case model.TeamMemberRole:
			op.Action = "demote"
		case "remove":
			op.Action = "remove"
		default:
			teamReply(c, nil, model.ErrTeamInput)
			return
		}
	} else if input.Action != "edit_member" && input.Action != "enable" && input.Action != "disable" {
		teamReply(c, nil, model.ErrTeamInput)
		return
	}
	validTarget := input.Edit == nil && input.Generation != "" && len(input.Generation) <= 32
	if op.Action == "edit_member" {
		validTarget = input.Edit != nil && input.Edit.Valid() && input.Generation == ""
	}
	if !validTarget {
		teamReply(c, nil, model.ErrTeamInput)
		return
	}
	identity, ok := middleware.GetSessionAuthIdentity(c)
	if !ok {
		teamReply(c, nil, model.ErrTeamAccess)
		return
	}
	// Leaving your own team and editing display metadata do not grant privileges.
	needsProof := op.Action != "remove" || target != identity.UserID
	if input.Edit != nil {
		needsProof = input.Edit.AvailableQuota != nil || input.Edit.AdminRestrictions != nil
	}
	if needsProof && !teamProof(c, op) {
		return
	}
	err := model.TeamMutation(id, identity.UserID, nil, func(tx *gorm.DB, t *model.Team, m model.TeamMember) error {
		if err := model.ValidateAuthSessionWithTx(tx, identity); err != nil {
			return model.ErrTeamAccess
		}
		if input.Edit != nil {
			return t.EditMember(tx, m, target, *input.Edit)
		}
		if err := t.CheckMemberGeneration(tx, m, target, input.Generation); err != nil {
			return err
		}
		if input.Role != "" {
			return t.UpdateMember(tx, m, target, input.Role)
		}
		return t.UpdateMember(tx, m, target, input.Action)
	})
	teamReply(c, nil, err)
}
func TeamKeys(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("teamId"))
	var input struct {
		Action          string   `json:"action"`
		Name            string   `json:"name"`
		Kind            string   `json:"kind"`
		Holder          int      `json:"holder_id"`
		AllowedUserIDs  *[]int   `json:"allowed_user_ids"`
		ExpiredTime     int64    `json:"expired_time"`
		UnlimitedQuota  *bool    `json:"unlimited_quota"`
		RemainQuota     int      `json:"remain_quota"`
		Model           string   `json:"model"`
		Models          string   `json:"model_limits"`
		AllowIPs        string   `json:"allow_ips"`
		AutoGroups      []string `json:"auto_groups"`
		CrossGroupRetry bool     `json:"cross_group_retry"`
		Group           string   `json:"group"`
		IDs             []int    `json:"ids"`
	}
	if c.ShouldBindJSON(&input) != nil || len(input.IDs) > 100 {
		teamReply(c, nil, model.ErrTeamInput)
		return
	}
	var data any
	err := model.TeamMutation(id, c.GetInt("id"), nil, func(tx *gorm.DB, t *model.Team, m model.TeamMember) error {
		if input.Action == "playground" {
			if !common.TeamRelayEnabled || !teamModuleEnabled("chat", "playground") {
				return model.ErrTeamAccess
			}
			if !service.GroupInUserUsableGroups(t.PricingGroup, input.Group) {
				return model.ErrTeamInput
			}
			q := t.VisibleKeys(tx, m).Select("team_keys.id, team_keys.models").Where("team_keys.kind = ? AND team_keys.routing_group = ? AND team_keys.enabled = ? AND (team_keys.expires_at <= 0 OR team_keys.expires_at > ?) AND (team_keys.quota_limit IS NULL OR team_keys.quota_limit > team_keys.spent + team_keys.reserved)", model.TeamRestrictedKey, input.Group, true, time.Now().Unix())
			var keys []model.TeamKey
			if err := q.Order("team_keys.id DESC").Find(&keys).Error; err != nil {
				return err
			}
			for _, k := range keys {
				if k.Models != "" && !(&model.Token{ModelLimits: k.Models}).GetModelLimitsMap()[input.Model] {
					continue
				}
				raw, err := t.ReadKey(tx, m, k.ID)
				data = gin.H{"key": raw}
				return err
			}
			return model.ErrTeamAccess
		}
		if input.Action != "read" && !t.CanManageKeys(m) {
			return model.ErrTeamAccess
		}
		if input.Action == "create" || input.Action == "update" {
			if input.Group == "" {
				input.Group = t.PricingGroup
			}
			if !service.GroupInUserUsableGroups(t.PricingGroup, input.Group) {
				return model.ErrTeamInput
			}
			policy := model.TeamKeyPolicy{ExpiresAt: input.ExpiredTime, AllowIPs: input.AllowIPs, Models: input.Models}
			if input.Group == common.AutoGroup {
				if !setting.AutoGroupEnabled || len(input.AutoGroups) > setting.GetMaxTokenAutoGroups() {
					return model.ErrTeamInput
				}
				seen := make(map[string]bool)
				for _, g := range input.AutoGroups {
					if seen[g] || !service.IsUserSelectableGroup(t.PricingGroup, g) {
						return model.ErrTeamInput
					}
					seen[g] = true
				}
				policy.CrossGroupRetry = input.CrossGroupRetry
				policy.AutoGroups = input.AutoGroups
			}
			if input.UnlimitedQuota != nil && !*input.UnlimitedQuota {
				if common.ValidateWalletQuota(input.RemainQuota) != nil {
					return model.ErrTeamInput
				}
				policy.QuotaLimit = &input.RemainQuota
			}
			if input.Action == "create" {
				if input.Kind != "" && input.Kind != model.TeamRestrictedKey || input.Holder != 0 {
					return model.ErrTeamInput
				}
				var users []int
				if input.AllowedUserIDs != nil {
					users = *input.AllowedUserIDs
				}
				return t.CreateKey(tx, m, input.Name, input.Group, policy, users)
			}
			if len(input.IDs) != 1 || strings.TrimSpace(input.Name) == "" || utf8.RuneCountInString(input.Name) > 80 {
				return model.ErrTeamInput
			}
			var k model.TeamKey
			if err := tx.First(&k, "id = ? AND team_id = ?", input.IDs[0], id).Error; err != nil {
				return err
			}
			return t.EditKey(tx, m, &k, strings.TrimSpace(input.Name), input.Group, policy, input.AllowedUserIDs)
		}
		if len(input.IDs) == 0 {
			return model.ErrTeamInput
		}
		keys := make(map[int]string)
		for _, keyID := range input.IDs {
			if input.Action == "read" {
				raw, err := t.ReadKey(tx, m, keyID)
				if err != nil {
					return err
				}
				keys[keyID] = raw
				continue
			}
			var k model.TeamKey
			if err := tx.Where("id = ? AND team_id = ?", keyID, id).First(&k).Error; err != nil {
				return err
			}
			switch input.Action {
			case "disable", "enable":
				if input.Action == "enable" && k.Kind != model.TeamRestrictedKey {
					return model.ErrTeamKeyReissue
				}
				if err := tx.Model(&k).Update("enabled", input.Action == "enable").Error; err != nil {
					return err
				}
			case "delete":
				if k.Reserved > 0 {
					return model.ErrTeamFunds
				}
				if err := tx.Where("team_id = ? AND key_id = ?", id, k.ID).Delete(&model.TeamKeyGrant{}).Error; err != nil {
					return err
				}
				if err := tx.Delete(&k).Error; err != nil {
					return err
				}
			default:
				return model.ErrTeamInput
			}
			if err := tx.Create(&model.TeamEvent{TeamID: id, ActorID: m.UserID, TargetID: keyID, Action: "key_" + input.Action}).Error; err != nil {
				return err
			}
		}
		if input.Action == "read" {
			data = keys
		}
		return nil
	})
	teamReply(c, data, err)
}
func teamProof(c *gin.Context, op service.TeamOperationContext) bool {
	raw, err := common.Marshal(op)
	if err != nil {
		teamReply(c, nil, err)
		return false
	}
	return middleware.RequireSecurityProof(c, service.VerificationOperation{Scope: service.VerificationScopeTeamOperation, Context: raw}) != nil
}
func TeamOwnerAction(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("teamId"))
	actor := c.GetInt("id")
	var op service.TeamOperationContext
	if c.ShouldBindJSON(&op) != nil {
		teamReply(c, nil, model.ErrTeamInput)
		return
	}
	op.TeamID = id
	if !teamProof(c, op) {
		return
	}
	identity, ok := middleware.GetSessionAuthIdentity(c)
	if !ok {
		teamReply(c, nil, model.ErrTeamAccess)
		return
	}
	if op.Action == "deposit" || op.Action == "withdraw" {
		teamReply(c, nil, model.TransferTeamFunds(id, identity, op.Amount, op.Action, op.Reference))
		return
	}
	if op.Action == "dissolve" {
		if op.ConfirmedBalance == nil {
			teamReply(c, nil, model.ErrTeamInput)
			return
		}
		teamReply(c, nil, model.DissolveTeam(id, identity, op.ConfirmedName, *op.ConfirmedBalance))
		return
	}
	err := model.TeamMutation(id, actor, nil, func(tx *gorm.DB, t *model.Team, m model.TeamMember) error {
		if err := model.ValidateAuthSessionWithTx(tx, identity); err != nil {
			return model.ErrTeamAccess
		}
		if op.TargetID != 0 {
			if err := t.CheckMemberGeneration(tx, m, op.TargetID, op.Generation); err != nil {
				return err
			}
		}
		switch op.Action {
		case "restrict_members", "grant_members", "restrict_logs", "grant_logs":
			return t.SetAdminPermission(tx, m, op.TargetID, op.Action)
		}
		return t.ChangeOwnership(tx, m, op.Action, op.TargetID)
	})
	teamReply(c, nil, err)
}
func TeamRedemption(c *gin.Context) {
	if !requirePaymentCompliance(c) {
		return
	}
	id, _ := strconv.Atoi(c.Param("teamId"))
	var input struct {
		Code string `json:"code"`
	}
	if c.ShouldBindJSON(&input) != nil {
		teamReply(c, nil, model.ErrTeamInput)
		return
	}
	err := model.TeamMutation(id, c.GetInt("id"), []string{model.TeamOwner}, func(tx *gorm.DB, t *model.Team, m model.TeamMember) error {
		return t.RedeemCode(tx, m.UserID, input.Code)
	})
	teamReply(c, nil, err)
}

func topUpPayerGroup(c *gin.Context, user int) (string, error) {
	if group := c.GetString("team_group"); group != "" {
		return group, nil
	}
	return model.GetUserGroup(user, true)
}
func validatePayerCapacity(c *gin.Context, user, quota int) error {
	if id := c.GetInt("team_id"); id != 0 {
		var t model.Team
		if err := model.DB.Select("balance").First(&t, "id = ? AND dissolved_at = 0", id).Error; err != nil {
			return err
		}
		if quota <= 0 || quota > common.MaxWalletQuota-t.Balance {
			return model.ErrWalletQuotaLimitExceeded
		}
		return nil
	}
	return model.ValidateTopUpQuotaCapacity(user, quota)
}
func TeamScope(ownerOnly bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, _ := strconv.Atoi(c.Param("teamId"))
		var roles []string
		if ownerOnly {
			if c.Request.Method != "GET" && !requirePaymentCompliance(c) {
				c.Abort()
				return
			}
			roles = []string{model.TeamOwner}
		}
		err := model.TeamMutation(id, c.GetInt("id"), roles, func(_ *gorm.DB, t *model.Team, _ model.TeamMember) error {
			c.Set("team_id", t.ID)
			c.Set("team_group", t.PricingGroup)
			return nil
		})
		if err != nil {
			teamReply(c, nil, err)
			c.Abort()
			return
		}
		c.Next()
	}
}

func TeamPricingIndex(c *gin.Context) {
	var teams []model.Team
	err := model.DB.Select("id", "name", "pricing_group").Where("dissolved_at = 0").Order("id").Find(&teams).Error
	teamReply(c, gin.H{"teams": teams, "groups": ratio_setting.GetGroupRatioCopy()}, err)
}
func ChangeTeamPricing(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("teamId"))
	var s struct{ Group string }
	if c.ShouldBindJSON(&s) != nil || !ratio_setting.ContainsGroupRatio(s.Group) || s.Group == common.AutoGroup {
		teamReply(c, nil, model.ErrTeamInput)
		return
	}
	if !teamProof(c, service.TeamOperationContext{TeamID: id, Action: "pricing", Group: s.Group}) {
		return
	}
	err := model.DB.Transaction(func(tx *gorm.DB) error {
		r := tx.Model(&model.Team{}).Where("id = ? AND dissolved_at = 0", id).Update("pricing_group", s.Group)
		if r.Error != nil {
			return r.Error
		}
		if r.RowsAffected != 1 {
			return model.ErrTeamInput
		}
		return tx.Create(&model.TeamEvent{TeamID: id, ActorID: c.GetInt("id"), Action: "pricing"}).Error
	})
	teamReply(c, nil, err)
}
func PersonalTeamTransfers(c *gin.Context) {
	rows := []model.TeamEntry{}
	err := model.DB.Where("actor_id = ? AND kind IN ?", c.GetInt("id"), []string{"deposit", "withdraw"}).Order("id DESC").Limit(200).Find(&rows).Error
	teamReply(c, rows, err)
}
