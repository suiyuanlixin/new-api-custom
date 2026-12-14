package controller

import (
	"bytes"
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/shopspring/decimal"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/stripe/stripe-go/v81"
	"github.com/stripe/stripe-go/v81/webhook"
	waffoconfig "github.com/waffo-com/waffo-go/config"
	"github.com/waffo-com/waffo-go/core"
	"gorm.io/gorm"
)

func TestTopUpQuotaValidation(t *testing.T) {
	oldQuotaPerUnit := common.QuotaPerUnit
	oldDisplayType := operation_setting.GetGeneralSetting().QuotaDisplayType
	common.QuotaPerUnit = 500000
	t.Cleanup(func() {
		common.QuotaPerUnit = oldQuotaPerUnit
		operation_setting.GetGeneralSetting().QuotaDisplayType = oldDisplayType
	})

	testCases := []struct {
		name        string
		displayType string
		amount      int64
		wantQuota   int
		wantErr     bool
	}{
		{
			name:        "currency amount below limit",
			displayType: operation_setting.QuotaDisplayTypeUSD,
			amount:      4294,
			wantQuota:   2_147_000_000,
		},
		{
			name:        "currency amount above limit",
			displayType: operation_setting.QuotaDisplayTypeUSD,
			amount:      4295,
			wantQuota:   2_147_500_000,
		},
		{
			name:        "token amount preserves settlement truncation",
			displayType: operation_setting.QuotaDisplayTypeTokens,
			amount:      2_147_500_000,
			wantQuota:   2_147_500_000,
		},
		{
			name:        "token amount above legacy int32 range",
			displayType: operation_setting.QuotaDisplayTypeTokens,
			amount:      4_294_500_000,
			wantQuota:   4_294_500_000,
		},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			operation_setting.GetGeneralSetting().QuotaDisplayType = tc.displayType
			quota, err := getTopUpQuota(tc.amount)
			if tc.wantErr {
				require.Error(t, err)
				return
			}
			require.NoError(t, err)
			assert.Equal(t, tc.wantQuota, quota)
		})
	}
}

func TestValidateTopUpQuotaReturnsMaximumAmount(t *testing.T) {
	oldQuotaPerUnit := common.QuotaPerUnit
	oldDisplayType := operation_setting.GetGeneralSetting().QuotaDisplayType
	common.QuotaPerUnit = 500000
	operation_setting.GetGeneralSetting().QuotaDisplayType = operation_setting.QuotaDisplayTypeUSD
	t.Cleanup(func() {
		common.QuotaPerUnit = oldQuotaPerUnit
		operation_setting.GetGeneralSetting().QuotaDisplayType = oldDisplayType
	})

	maxAmount := decimal.NewFromInt(common.MaxWalletQuota).
		Div(decimal.NewFromFloat(common.QuotaPerUnit)).
		Floor().IntPart()

	_, err := validateTopUpQuota(maxAmount)
	require.NoError(t, err)
	_, err = validateTopUpQuota(maxAmount + 1)
	require.EqualError(t, err, fmt.Sprintf("Top-up amount cannot exceed %d", maxAmount))
}

func TestRequestAmountRejectsTopUpThatCannotBeSettled(t *testing.T) {
	oldQuotaPerUnit := common.QuotaPerUnit
	oldDisplayType := operation_setting.GetGeneralSetting().QuotaDisplayType
	common.QuotaPerUnit = 500000
	operation_setting.GetGeneralSetting().QuotaDisplayType = operation_setting.QuotaDisplayTypeUSD
	t.Cleanup(func() {
		common.QuotaPerUnit = oldQuotaPerUnit
		operation_setting.GetGeneralSetting().QuotaDisplayType = oldDisplayType
	})

	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	ctx, _ := gin.CreateTestContext(recorder)
	maxAmount := decimal.NewFromInt(common.MaxWalletQuota).
		Div(decimal.NewFromFloat(common.QuotaPerUnit)).
		Floor().IntPart()
	ctx.Request = httptest.NewRequest(
		http.MethodPost,
		"/api/user/amount",
		strings.NewReader(fmt.Sprintf(`{"amount":%d}`, maxAmount+1)),
	)
	ctx.Request.Header.Set("Content-Type", "application/json")

	RequestAmount(ctx)

	assert.Equal(t, http.StatusOK, recorder.Code)
	assert.JSONEq(t, fmt.Sprintf(`{"message":"error","data":"Top-up amount cannot exceed %d","message_key":"Top-up amount cannot exceed {{max}}","message_params":{"max":%d}}`, maxAmount, maxAmount), recorder.Body.String())
}

func TestRequestAmountRejectsTopUpThatWouldOverflowWallet(t *testing.T) {
	oldQuotaPerUnit := common.QuotaPerUnit
	oldDisplayType := operation_setting.GetGeneralSetting().QuotaDisplayType
	oldDB := model.DB
	common.QuotaPerUnit = 500000
	operation_setting.GetGeneralSetting().QuotaDisplayType = operation_setting.QuotaDisplayTypeUSD

	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.AutoMigrate(&model.User{}))
	model.DB = db
	t.Cleanup(func() {
		common.QuotaPerUnit = oldQuotaPerUnit
		operation_setting.GetGeneralSetting().QuotaDisplayType = oldDisplayType
		model.DB = oldDB
		sqlDB, dbErr := db.DB()
		if dbErr == nil {
			require.NoError(t, sqlDB.Close())
		}
	})

	require.NoError(t, model.DB.Create(&model.User{
		Id:       42,
		Username: "topup_capacity_user",
		Quota:    common.MaxWalletQuota - 100_000,
		Status:   common.UserStatusEnabled,
	}).Error)

	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	ctx, _ := gin.CreateTestContext(recorder)
	ctx.Set("id", 42)
	ctx.Request = httptest.NewRequest(
		http.MethodPost,
		"/api/user/amount",
		strings.NewReader(`{"amount":1}`),
	)
	ctx.Request.Header.Set("Content-Type", "application/json")

	RequestAmount(ctx)

	assert.Equal(t, http.StatusOK, recorder.Code)
	assert.JSONEq(t, `{"message":"error","data":"Top-up quota limit exceeded","message_key":"Top-up quota limit exceeded"}`, recorder.Body.String())
}

func TestValidateCreditedQuotaRejectsOverflow(t *testing.T) {
	_, err := validateCreditedQuota(decimal.NewFromInt(int64(common.MaxWalletQuota / 2)))
	require.NoError(t, err)
	_, err = validateCreditedQuota(decimal.Zero)
	require.EqualError(t, err, "Top-up quota must be greater than 0")
	_, err = validateCreditedQuota(decimal.NewFromInt(common.MaxWalletQuota + 1))
	require.EqualError(
		t,
		err,
		"Top-up quota exceeds the range the system can represent",
	)
}

func TestStripeCreditedQuotaIncludesGroupRatio(t *testing.T) {
	oldQuotaPerUnit := common.QuotaPerUnit
	oldTopupGroupRatio := common.TopupGroupRatio2JSONString()
	common.QuotaPerUnit = 500000
	require.NoError(t, common.UpdateTopupGroupRatioByJSONString(`{"vip":2}`))
	t.Cleanup(func() {
		common.QuotaPerUnit = oldQuotaPerUnit
		require.NoError(t, common.UpdateTopupGroupRatioByJSONString(oldTopupGroupRatio))
	})

	_, err := validateCreditedQuota(getStripeCreditedQuota(2147, "vip"))
	require.NoError(t, err)
	_, err = validateCreditedQuota(getStripeCreditedQuota(2148, "vip"))
	require.NoError(t, err)
	_, err = validateCreditedQuota(getStripeCreditedQuota(int64(common.MaxWalletQuota), "vip"))
	require.Error(t, err)

	require.NoError(t, common.UpdateTopupGroupRatioByJSONString(`{"free":0}`))
	assert.True(t, decimal.NewFromInt(500000).Equal(getStripeCreditedQuota(1, "free")))
}

// Definite rejection permits dissolution. Losing the checkout response must instead
// preserve the order and let a signed payment notification credit exactly one team.
func TestTeamCheckoutOutcomes(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	previousDB, stripeSecret, display, minTopUp := model.DB, setting.StripeApiSecret, operation_setting.GetGeneralSetting().QuotaDisplayType, setting.StripeMinTopUp
	model.DB, setting.StripeApiSecret, operation_setting.GetGeneralSetting().QuotaDisplayType, setting.StripeMinTopUp = db, "", operation_setting.QuotaDisplayTypeUSD, 1
	t.Cleanup(func() {
		model.DB, setting.StripeApiSecret, operation_setting.GetGeneralSetting().QuotaDisplayType, setting.StripeMinTopUp = previousDB, stripeSecret, display, minTopUp
		require.NoError(t, sqlDB.Close())
	})
	require.NoError(t, db.AutoMigrate(&model.User{}, &model.UserSession{}, &model.Team{}, &model.TeamMember{}, &model.TeamUsage{}, &model.TeamKey{}, &model.TeamKeyGrant{}, &model.TeamRequest{}, &model.TeamEntry{}, &model.TeamEvent{}, &model.TopUp{}, &model.SubscriptionOrder{}))
	owner := model.User{Username: "failed-checkout", Status: common.UserStatusEnabled, Quota: 37, Group: common.DefaultGroup}
	require.NoError(t, db.Create(&owner).Error)
	session := model.UserSession{SID: "checkout-owner", UserID: owner.Id, UserAuthVersion: owner.AuthVersion, Version: 1, Status: model.UserSessionStatusActive, ExpiresAt: time.Now().Add(time.Hour).Unix()}
	require.NoError(t, db.Create(&session).Error)
	identity := model.AuthSessionIdentity{UserID: owner.Id, SessionID: session.SID, UserAuthVersion: owner.AuthVersion, SessionVersion: session.Version}
	team, err := model.CreateTeam(owner.Id, model.TeamSettings{Name: "Checkout"}, "UTC")
	require.NoError(t, err)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest(http.MethodPost, "/api/teams/1/billing/stripe/pay", nil)
	c.Set("id", owner.Id)
	c.Set("team_id", team.ID)
	c.Set("team_group", common.DefaultGroup)
	stripeAdaptor.RequestPay(c, &StripePayRequest{Amount: 1, PaymentMethod: model.PaymentMethodStripe})
	require.Contains(t, w.Body.String(), "Failed to start payment")
	var order model.TopUp
	require.NoError(t, db.Where("team_id = ? AND user_id = ?", team.ID, owner.Id).Take(&order).Error)
	assert.Equal(t, common.TopUpStatusFailed, order.Status)
	require.NoError(t, model.DissolveTeam(team.ID, identity, team.Name, 0))
	var balance int
	require.NoError(t, db.Model(&owner).Select("quota").Scan(&balance).Error)
	assert.Equal(t, 37, balance)

	confirmPaymentComplianceForTest(t)
	oldHook, oldPrice := setting.StripeWebhookSecret, setting.StripePriceId
	setting.StripeApiSecret, setting.StripeWebhookSecret, setting.StripePriceId = "sk_loopback", "local-test-webhook", "price_fixture"
	oldBackend := stripe.GetBackend(stripe.APIBackend)
	t.Cleanup(func() {
		setting.StripeWebhookSecret, setting.StripePriceId = oldHook, oldPrice
		stripe.SetBackend(stripe.APIBackend, oldBackend)
	})
	notify := func(sessionID, nonce, clientRef string) int {
		return sendStripeCheckoutEvent(t, stripe.EventTypeCheckoutSessionCompleted, gin.H{
			"id": sessionID, "metadata": gin.H{"new_api_topup": nonce}, "client_reference_id": clientRef,
			"status": "complete", "payment_status": "paid",
		})
	}
	for _, scenario := range []string{"normal", "callback before disconnect", "callback after disconnect"} {
		t.Run(scenario, func(t *testing.T) {
			team, err := model.CreateTeam(owner.Id, model.TeamSettings{Name: "Team checkout"}, "UTC")
			require.NoError(t, err)
			sessionID := fmt.Sprintf("cs_fixture_%d", team.ID)
			created := make(chan string, 1)
			upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				nonce := r.FormValue("metadata[new_api_topup]")
				assert.NotEmpty(t, nonce)
				assert.Empty(t, r.FormValue("client_reference_id"))
				assert.Equal(t, "always", r.FormValue("customer_creation"))
				assert.True(t, strings.HasSuffix(r.FormValue("success_url"), fmt.Sprintf("/teams/%d/wallet", team.ID)))
				created <- nonce
				if scenario == "normal" {
					_, _ = fmt.Fprintf(w, `{"id":%q,"url":"https://checkout.example.test"}`, sessionID)
					return
				}
				if scenario == "callback before disconnect" {
					assert.Equal(t, http.StatusOK, notify(sessionID, nonce, ""))
				}
				panic(http.ErrAbortHandler) // Accepted request, no response bytes.
			}))
			t.Cleanup(upstream.Close)
			stripe.SetBackend(stripe.APIBackend, stripe.GetBackendWithConfig(stripe.APIBackend, &stripe.BackendConfig{URL: stripe.String(upstream.URL), MaxNetworkRetries: stripe.Int64(0)}))
			w := httptest.NewRecorder()
			c, _ := gin.CreateTestContext(w)
			c.Request = httptest.NewRequest(http.MethodPost, "/billing/stripe/pay", nil)
			c.Set("id", owner.Id)
			c.Set("team_id", team.ID)
			c.Set("team_group", common.DefaultGroup)
			stripeAdaptor.RequestPay(c, &StripePayRequest{Amount: 1, PaymentMethod: model.PaymentMethodStripe})
			require.Len(t, created, 1)
			nonce := <-created
			if scenario == "normal" {
				require.Contains(t, w.Body.String(), "https://checkout.example.test")
			} else {
				require.Contains(t, w.Body.String(), "Failed to start payment")
			}
			var order model.TopUp
			require.NoError(t, db.Where("team_id = ?", team.ID).Take(&order).Error)
			assert.NotContains(t, order.TradeNo, nonce)
			if scenario != "callback before disconnect" {
				assert.Equal(t, http.StatusBadRequest, notify("", "", order.TradeNo))
				assert.Equal(t, http.StatusServiceUnavailable, notify("unrelated_session", "", order.TradeNo))
				require.NoError(t, db.First(&order, order.Id).Error)
				require.Equal(t, common.TopUpStatusPending, order.Status)
				require.ErrorIs(t, model.DissolveTeam(team.ID, identity, team.Name, 0), model.ErrTeamDissolutionPendingPayments)
				require.NoError(t, db.Model(team).Update("balance", common.MaxWalletQuota).Error)
				require.Equal(t, http.StatusServiceUnavailable, notify(sessionID, nonce, ""), "a failed credit must not acknowledge a paid webhook")
				require.NoError(t, db.Model(team).Update("balance", 0).Error)
			}
			require.Equal(t, http.StatusOK, notify(sessionID, nonce, ""))
			require.Equal(t, http.StatusOK, notify(sessionID, nonce, ""))
			require.Equal(t, http.StatusOK, sendStripeCheckoutEvent(t, stripe.EventTypeCheckoutSessionAsyncPaymentFailed, gin.H{
				"id": sessionID, "metadata": gin.H{"new_api_topup": nonce},
			}))
			require.NoError(t, db.First(&order, order.Id).Error)
			assert.Equal(t, common.TopUpStatusSuccess, order.Status)
			assert.Equal(t, stripeTradeNo(sessionID), order.TradeNo)
			var entries []model.TeamEntry
			require.NoError(t, db.Where("team_id = ?", team.ID).Find(&entries).Error)
			require.Len(t, entries, 1)
			require.NoError(t, db.First(team, team.ID).Error)
			assert.Positive(t, team.Balance)
			assert.Equal(t, entries[0].Amount, team.Balance)
			require.NoError(t, db.Model(&owner).Select("quota").Scan(&balance).Error)
			assert.Equal(t, 37, balance)
		})
	}
	t.Run("a lost personal checkout response credits only the personal wallet once", func(t *testing.T) {
		previousLog, previousRedis := model.LOG_DB, common.RedisEnabled
		model.LOG_DB, common.RedisEnabled = db, false
		t.Cleanup(func() { model.LOG_DB, common.RedisEnabled = previousLog, previousRedis })
		require.NoError(t, db.AutoMigrate(&model.Log{}))
		created := make(chan string, 1)
		upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			nonce := r.FormValue("metadata[new_api_topup]")
			assert.NotEmpty(t, nonce)
			assert.NotEmpty(t, r.Header.Get("Idempotency-Key"))
			assert.Empty(t, r.FormValue("client_reference_id"))
			created <- nonce
			panic(http.ErrAbortHandler)
		}))
		t.Cleanup(upstream.Close)
		stripe.SetBackend(stripe.APIBackend, stripe.GetBackendWithConfig(stripe.APIBackend, &stripe.BackendConfig{URL: stripe.String(upstream.URL), MaxNetworkRetries: stripe.Int64(0)}))
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest(http.MethodPost, "/billing/stripe/pay", nil)
		c.Set("id", owner.Id)
		stripeAdaptor.RequestPay(c, &StripePayRequest{Amount: 1, PaymentMethod: model.PaymentMethodStripe})
		require.Contains(t, w.Body.String(), "Failed to start payment")
		require.Len(t, created, 1)
		nonce := <-created
		var personal model.TopUp
		require.NoError(t, db.Where("team_id = 0 AND user_id = ?", owner.Id).Take(&personal).Error)
		require.Equal(t, common.TopUpStatusPending, personal.Status)
		for range 2 {
			require.Equal(t, http.StatusOK, notify("cs_personal", nonce, order.TradeNo))
		}
		require.NoError(t, db.First(&personal, personal.Id).Error)
		assert.Equal(t, common.TopUpStatusSuccess, personal.Status)
		require.NoError(t, db.Model(&owner).Select("quota").Scan(&balance).Error)
		assert.Equal(t, 37+int(common.QuotaPerUnit), balance)
		require.NoError(t, db.First(&order, order.Id).Error)
		assert.Equal(t, common.TopUpStatusFailed, order.Status)
	})
	t.Run("Waffo non-terminal notifications do not close the order", func(t *testing.T) {
		team, err := model.CreateTeam(owner.Id, model.TeamSettings{Name: "Waffo"}, "UTC")
		require.NoError(t, err)
		order := model.TopUp{TeamID: team.ID, UserId: owner.Id, TradeNo: "waffo-test", Amount: 1, PaymentProvider: model.PaymentProviderWaffo, Status: common.TopUpStatusPending}
		require.NoError(t, order.Insert())
		wh := core.NewWebhookHandler(&waffoconfig.WaffoConfig{})
		for _, status := range []string{core.OrderStatusAuthorizationRequired, core.OrderStatusPayInProgress, core.OrderStatusPaySuccess, core.OrderStatusOrderClose} {
			c, _ := gin.CreateTestContext(httptest.NewRecorder())
			c.Request = httptest.NewRequest(http.MethodPost, "/waffo/webhook", nil)
			handleWaffoPayment(c, wh, &core.PaymentNotificationResult{MerchantOrderID: order.TradeNo, OrderStatus: status})
		}
		require.NoError(t, db.First(&order, order.Id).Error)
		assert.Equal(t, common.TopUpStatusSuccess, order.Status)
		require.NoError(t, db.First(team, team.ID).Error)
		assert.Equal(t, int(common.QuotaPerUnit), team.Balance)
	})
}

func sendStripeCheckoutEvent(t *testing.T, event stripe.EventType, object gin.H) int {
	t.Helper()
	payload, err := common.Marshal(gin.H{"type": event, "data": gin.H{"object": object}})
	if !assert.NoError(t, err) {
		return 0
	}
	signed := webhook.GenerateTestSignedPayload(&webhook.UnsignedPayload{Payload: payload, Secret: setting.StripeWebhookSecret})
	w := httptest.NewRecorder()
	hooks := gin.New()
	hooks.POST("/api/stripe/webhook", StripeWebhook)
	req := httptest.NewRequest(http.MethodPost, "/api/stripe/webhook", bytes.NewReader(payload))
	req.Header.Set("Stripe-Signature", signed.Header)
	hooks.ServeHTTP(w, req)
	return w.Code
}

func TestStripeSubscriptionCheckoutWithoutCustomer(t *testing.T) {
	backend, key := stripe.GetBackend(stripe.APIBackend), setting.StripeApiSecret
	setting.StripeApiSecret = "sk_loopback"
	t.Cleanup(func() {
		setting.StripeApiSecret = key
		stripe.SetBackend(stripe.APIBackend, backend)
	})
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "subscription", r.FormValue("mode"))
		assert.Equal(t, "subscriber@example.test", r.FormValue("customer_email"))
		assert.False(t, r.Form.Has("customer_creation"))
		_, _ = w.Write([]byte(`{"id":"cs_subscription","url":"https://checkout.example.test"}`))
	}))
	t.Cleanup(upstream.Close)
	stripe.SetBackend(stripe.APIBackend, stripe.GetBackendWithConfig(stripe.APIBackend, &stripe.BackendConfig{URL: stripe.String(upstream.URL)}))
	_, err := createStripeCheckoutSession(&stripe.CheckoutSessionParams{Mode: stripe.String("subscription")}, "", "subscriber@example.test")
	require.NoError(t, err)
}

func TestStripeOrderStatusDatabaseMatrix(t *testing.T) {
	confirmPaymentComplianceForTest(t)
	key, hook, price := setting.StripeApiSecret, setting.StripeWebhookSecret, setting.StripePriceId
	setting.StripeApiSecret, setting.StripeWebhookSecret, setting.StripePriceId = "sk_loopback", "local-test-webhook", "price_fixture"
	t.Cleanup(func() { setting.StripeApiSecret, setting.StripeWebhookSecret, setting.StripePriceId = key, hook, price })
	for _, dialect := range []struct{ kind, env string }{{"sqlite", ""}, {"mysql", "TEST_MYSQL_DSN"}, {"postgres", "TEST_POSTGRES_DSN"}} {
		t.Run(dialect.kind, func(t *testing.T) {
			dsn := os.Getenv(dialect.env)
			if dialect.env != "" && dsn == "" {
				t.Skipf("%s is not configured", dialect.env)
			}
			db, _ := newAuditTestDatabase(t, dialect.kind, dsn)
			previousDB, previousType := model.DB, common.MainDatabaseType()
			model.DB = db
			common.SetMainDatabaseType(common.DatabaseType(dialect.kind))
			t.Cleanup(func() {
				model.DB = previousDB
				common.SetMainDatabaseType(previousType)
			})
			query := "SELECT version()"
			if dialect.kind == "sqlite" {
				query = "SELECT sqlite_version()"
			}
			var version string
			require.NoError(t, db.Raw(query).Scan(&version).Error)
			t.Logf("database version: %s", version)
			require.NoError(t, db.AutoMigrate(&model.TopUp{}, &model.SubscriptionOrder{}))

			// A temporary lookup or save error must request redelivery, not close the order.
			var failTopUpRead, failSubscriptionRead, failWrite bool
			require.NoError(t, db.Callback().Query().Before("gorm:query").Register("test:read", func(tx *gorm.DB) {
				_, topUp := tx.Statement.Model.(*model.TopUp)
				_, subscription := tx.Statement.Model.(*model.SubscriptionOrder)
				if (failTopUpRead && topUp) || (failSubscriptionRead && subscription) {
					tx.AddError(context.DeadlineExceeded)
				}
			}))
			require.NoError(t, db.Callback().Update().Before("gorm:update").Register("test:write", func(tx *gorm.DB) {
				if failWrite {
					tx.AddError(context.DeadlineExceeded)
				}
			}))
			for _, tc := range []struct {
				event        stripe.EventType
				status, want string
			}{
				{stripe.EventTypeCheckoutSessionAsyncPaymentFailed, "complete", common.TopUpStatusFailed},
				{stripe.EventTypeCheckoutSessionExpired, "expired", common.TopUpStatusExpired},
			} {
				id := "cs_topup_" + tc.want
				topup := model.TopUp{
					TradeNo: stripeTradeNo(id), Status: common.TopUpStatusPending,
					PaymentProvider: model.PaymentProviderStripe, PaymentMethod: model.PaymentMethodStripe,
				}
				require.NoError(t, db.Create(&topup).Error)
				object := gin.H{"id": id, "status": tc.status}
				failTopUpRead = true
				assert.Equal(t, http.StatusServiceUnavailable, sendStripeCheckoutEvent(t, tc.event, object))
				failTopUpRead, failWrite = false, true
				assert.Equal(t, http.StatusServiceUnavailable, sendStripeCheckoutEvent(t, tc.event, object))
				failWrite = false
				require.NoError(t, db.First(&topup, topup.Id).Error)
				assert.Equal(t, common.TopUpStatusPending, topup.Status)
				for range 2 {
					assert.Equal(t, http.StatusOK, sendStripeCheckoutEvent(t, tc.event, object))
				}
				require.NoError(t, db.First(&topup, topup.Id).Error)
				assert.Equal(t, tc.want, topup.Status)

				id = "cs_subscription_" + tc.want
				sub := model.SubscriptionOrder{
					TradeNo: stripeTradeNo(id), Status: common.TopUpStatusPending,
					PaymentProvider: model.PaymentProviderStripe, PaymentMethod: model.PaymentMethodStripe,
				}
				require.NoError(t, sub.Insert())
				object["id"] = id
				failSubscriptionRead = true
				assert.Equal(t, http.StatusServiceUnavailable, sendStripeCheckoutEvent(t, tc.event, object))
				failSubscriptionRead, failWrite = false, true
				assert.Equal(t, http.StatusServiceUnavailable, sendStripeCheckoutEvent(t, tc.event, object))
				failWrite = false
				for range 2 {
					assert.Equal(t, http.StatusOK, sendStripeCheckoutEvent(t, tc.event, object))
				}
				require.NoError(t, db.First(&sub, sub.Id).Error)
				assert.Equal(t, tc.want, sub.Status)
				assert.Positive(t, sub.CompleteTime)
			}
		})
	}
}
