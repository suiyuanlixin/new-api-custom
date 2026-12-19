package authz

import (
	"context"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
)

const (
	ResourceTicket = "ticket"
	ActionManage   = "manage"
)

var TicketManage = Permission{Resource: ResourceTicket, Action: ActionManage}

func init() {
	RegisterResource(ResourceDefinition{
		Resource: ResourceTicket,
		LabelKey: "Support tickets",
		Actions: []ActionDefinition{{
			Action:         ActionManage,
			LabelKey:       "Manage tickets",
			DescriptionKey: "View, reply to, close, and delete all users' support tickets.",
		}},
	})
}

// CanManageTicketsNow reads the committed role and opt-in grant rather than a node's
// periodically refreshed snapshot: private conversations must stop being accessible
// on the very next request, even when another node handled the revocation.
func CanManageTicketsNow(ctx context.Context, id int) (bool, error) {
	db := model.DB.WithContext(ctx)
	var account model.User
	if err := db.Select("role", "status").Where("id = ?", id).Find(&account).Error; err != nil {
		return false, err
	}
	if account.Status != common.UserStatusEnabled {
		return false, nil
	}
	if account.Role == common.RoleRootUser {
		return true, nil
	}
	if account.Role != common.RoleAdminUser {
		return false, nil
	}
	subject := UserSubject(id)
	var rules []model.CasbinRule
	if err := db.Where("ptype = ? AND v0 = ? AND v1 = ? AND v2 = ?", "p", subject, ResourceTicket, ActionManage).Find(&rules).Error; err != nil {
		return false, err
	}
	// This permission has no admin baseline. As in the adapter, legacy scoped rules
	// are not global grants; a deny or unrecognized rule cannot grant access.
	allowed := false
	for _, rule := range rules {
		// SQL collations can match case or accent variants that Casbin treats as different keys.
		if rule.Ptype != "p" || rule.V0 != subject || rule.V1 != ResourceTicket || rule.V2 != ActionManage {
			continue
		}
		if (rule.V3 != "" && rule.V3 != EffectAllow) || (rule.V4 != "" && rule.V4 != "all") || rule.V5 != "" {
			return false, nil
		}
		allowed = true
	}
	return allowed, nil
}
