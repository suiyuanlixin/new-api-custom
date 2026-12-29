package service

import (
	"errors"
	"net/http"
	"regexp"
	"strings"
	"sync/atomic"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/billingexpr"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/relaykit/types"

	"github.com/gin-gonic/gin"
)

// Only the literal, single-price form is independent of upstream usage and request facts.
// All other expressions are valid, but their estimate is NOT a maximum charge.
// Task expressions return dollars directly. A decimal literal (optionally labeled with tier) never varies with metered facts.
var literalTaskPrice = regexp.MustCompile(`^\s*(v1:\s*)?([0-9]+(\.[0-9]+)?|tier\(\s*"[^"\\]*"\s*,\s*[0-9]+(\.[0-9]+)?\s*\))\s*$`)
var fixedEmbeddingPrice = regexp.MustCompile(`^\s*(v1:\s*)?tier\(\s*"[^"\\]*"\s*,\s*fixed\(\s*[0-9]+(\.[0-9]+)?\s*\)\s*\)\s*$`)

type teamBilling struct {
	team     int
	request  string
	ceiling  int
	finished atomic.Bool
}

func reserveTeamBilling(c *gin.Context, info *relaycommon.RelayInfo) *types.NewAPIError {
	// Host quota math saturates every single charge at MaxQuota. Do not turn a token estimate,
	// client max_tokens, Auto candidate or the available balance into a supposed upper bound.
	ceiling := common.MaxQuota
	if snap := info.TieredBillingSnapshot; snap != nil && info.TokenGroup != common.AutoGroup {
		fixedEmbedding := c.Request.URL.Path == "/v1/embeddings" && !strings.HasSuffix(info.GetBillingModelName(), "search-preview") && fixedEmbeddingPrice.MatchString(snap.ExprString)
		if fixedEmbedding || snap.TaskUsageBilling && literalTaskPrice.MatchString(snap.ExprString) {
			r, err := billingexpr.ComputeTieredQuota(snap, billingexpr.TokenParams{})
			if err != nil || r.Clamp != nil {
				return types.NewErrorWithStatusCode(errors.New(i18n.T(c, i18n.MsgTeamInvalidPrice)), types.ErrorCodeModelPriceError, http.StatusBadRequest, types.ErrOptionWithSkipRetry())
			}
			ceiling = r.ActualQuotaAfterGroup
		}
	}
	// A retry can switch the task tariff or group. Never send a more expensive attempt under the old hold.
	if existing := info.Billing; existing != nil {
		if err := existing.ReserveBeforeSubmit(ceiling); err != nil {
			return types.NewErrorWithStatusCode(errors.New(i18n.T(c, i18n.MsgTeamInsufficientBudget, map[string]any{"Maximum": logger.FormatQuota(ceiling)})), types.ErrorCodeInsufficientUserQuota, http.StatusForbidden, types.ErrOptionWithSkipRetry())
		}
		return nil
	}
	if err := model.ReserveTeamCall(info.TeamID, info.TeamKeyID, common.GetContextKeyString(c, constant.ContextKeyTeamKeyDigest), info.RequestId, info.GetBillingModelName(), ceiling, time.Now()); err != nil {
		var allowance *model.TeamAllowanceError
		if errors.As(err, &allowance) {
			return types.NewErrorWithStatusCode(errors.New(i18n.T(c, i18n.MsgTeamInsufficientMemberAllowance, map[string]any{"Available": logger.FormatQuota(allowance.Available), "Maximum": logger.FormatQuota(allowance.Required)})), types.ErrorCodeInsufficientUserQuota, http.StatusForbidden, types.ErrOptionWithSkipRetry())
		}
		if errors.Is(err, model.ErrTeamFunds) {
			return types.NewErrorWithStatusCode(errors.New(i18n.T(c, i18n.MsgTeamInsufficientBudget, map[string]any{"Maximum": logger.FormatQuota(ceiling)})), types.ErrorCodeInsufficientUserQuota, http.StatusForbidden, types.ErrOptionWithSkipRetry())
		}
		return types.NewErrorWithStatusCode(errors.New(i18n.T(c, i18n.MsgTeamReserveFailed)), types.ErrorCodeUpdateDataError, http.StatusForbidden, types.ErrOptionWithSkipRetry())
	}
	info.Billing = &teamBilling{team: info.TeamID, request: info.RequestId, ceiling: ceiling}
	// The escrow is not a price. In particular, a failed tiered evaluation must not bill the escrow.
	info.FinalPreConsumedQuota = info.PriceData.QuotaToPreConsume
	c.Set("team_request", info.RequestId)
	info.BillingSource = "team"
	return nil
}
func (b *teamBilling) Settle(actual int) error {
	err := model.SettleTeamCall(b.team, b.request, actual, false)
	if err == nil {
		b.finished.Store(true)
	}
	return err
}
func (b *teamBilling) Refund(c *gin.Context) {
	if b.finished.Load() {
		return
	}
	if err := model.SettleTeamCall(b.team, b.request, 0, true); err != nil {
		logger.LogError(c, common.LogText("team reservation refund failed: %s", err))
		return
	}
	b.finished.Store(true)
}
func (b *teamBilling) NeedsRefund() bool        { return !b.finished.Load() }
func (b *teamBilling) GetPreConsumedQuota() int { return b.ceiling }
func (b *teamBilling) Reserve(n int) error {
	if n < 0 || n > b.ceiling {
		return model.ErrTeamFunds
	}
	return nil
}
func (b *teamBilling) ReserveBeforeSubmit(n int) error { return b.Reserve(n) }
