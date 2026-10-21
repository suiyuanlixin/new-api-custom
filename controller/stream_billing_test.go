package controller

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/billingexpr"
	"github.com/QuantumNous/new-api/relay/channel/openai"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	relayconstant "github.com/QuantumNous/new-api/relay/constant"
	"github.com/QuantumNous/new-api/relaykit/dto"
	"github.com/QuantumNous/new-api/relaykit/types"
	"github.com/QuantumNous/new-api/service"
	hosttypes "github.com/QuantumNous/new-api/types"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

type billingStreamBody struct {
	io.Reader
	ctx    context.Context
	closed chan struct{}
	once   sync.Once
	wait   bool
}

func (b *billingStreamBody) Read(p []byte) (int, error) {
	n, err := b.Reader.Read(p)
	if !b.wait || err != io.EOF {
		return n, err
	}
	select {
	case <-b.ctx.Done():
		return n, b.ctx.Err()
	case <-b.closed:
		return n, io.EOF
	}
}

func (b *billingStreamBody) Close() error {
	b.once.Do(func() { close(b.closed) })
	return nil
}

type billingStreamWriter struct {
	*httptest.ResponseRecorder
	cancel context.CancelFunc
	needle string
	fail   bool
}

func (w *billingStreamWriter) Write(p []byte) (int, error) {
	if w.fail {
		w.cancel()
		return 0, io.ErrClosedPipe
	}
	return w.ResponseRecorder.Write(p)
}

func (w *billingStreamWriter) WriteString(s string) (int, error) {
	return w.Write([]byte(s))
}

func (w *billingStreamWriter) Flush() {
	w.ResponseRecorder.Flush()
	if w.needle != "" && strings.Contains(w.Body.String(), w.needle) {
		w.cancel()
	}
}

func TestStreamBillingDatabaseMatrix(t *testing.T) {
	require.NoError(t, i18n.Init())
	previousQuotaPerUnit := common.QuotaPerUnit
	common.QuotaPerUnit = 500000
	t.Cleanup(func() { common.QuotaPerUnit = previousQuotaPerUnit })
	oldTimeout, oldLogs, oldBatch := constant.StreamingTimeout, common.LogConsumeEnabled, common.BatchUpdateEnabled
	constant.StreamingTimeout, common.LogConsumeEnabled, common.BatchUpdateEnabled = 10, true, false
	t.Cleanup(func() {
		constant.StreamingTimeout, common.LogConsumeEnabled, common.BatchUpdateEnabled = oldTimeout, oldLogs, oldBatch
	})
	for _, dialect := range []struct{ name, env string }{
		{"sqlite", ""}, {"mysql", "TEST_STREAM_MYSQL_DSN"}, {"postgres", "TEST_STREAM_POSTGRES_DSN"},
	} {
		t.Run(dialect.name, func(t *testing.T) {
			dsn := os.Getenv(dialect.env)
			if dialect.env != "" && dsn == "" {
				t.Skip(dialect.env + " is not configured")
			}
			db := modelManagementDB(t, dialect.name, dsn)
			logDB, _ := newAuditTestDatabase(t, dialect.name, dsn)
			logConnection, err := logDB.DB()
			require.NoError(t, err)
			t.Cleanup(func() { require.NoError(t, logConnection.Close()) })
			require.NoError(t, logDB.AutoMigrate(&model.Log{}))
			require.NoError(t, db.AutoMigrate(&model.Token{}))
			sequence := 0
			previousLog := model.LOG_DB
			model.LOG_DB = logDB
			t.Cleanup(func() { model.LOG_DB = previousLog })
			for _, pricing := range []string{"ratio", "per_request", "tiered_token", "tiered_request"} {
				t.Run(pricing, func(t *testing.T) {
					for _, adapter := range []streamBillingAdapter{
						{"chat", false, types.RelayFormatOpenAI, openai.OaiStreamHandler},
						{"responses", true, types.RelayFormatOpenAIResponses, openai.OaiResponsesStreamHandler},
						{"responses_to_chat", true, types.RelayFormatOpenAI, openai.OaiResponsesToChatStreamHandler},
						{"chat_to_responses", false, types.RelayFormatOpenAIResponses, openai.OaiChatToResponsesStreamHandler},
					} {
						t.Run(adapter.name, func(t *testing.T) {
							for _, scenario := range []string{"before_first_event", "metadata_only", "failed_client_write", "late_client_write_failure", "partial_text", "partial_reasoning", "partial_tool", "reported_usage_no_output", "successful_empty"} {
								if scenario == "reported_usage_no_output" && strings.Contains(adapter.name, "_to_") {
									continue
								}
								t.Run(scenario, func(t *testing.T) {
									sequence++
									runStreamBillingCase(t, db, logDB, pricing, adapter, scenario, sequence)
								})
							}
						})
					}
				})
			}
		})
	}
}

type streamBillingAdapter struct {
	name      string
	responses bool
	format    types.RelayFormat
	handle    func(*gin.Context, *relaycommon.RelayInfo, *http.Response) (*dto.Usage, *types.NewAPIError)
}

func runStreamBillingCase(t *testing.T, db, logDB *gorm.DB, pricing string, adapter streamBillingAdapter, scenario string, sequence int) {
	t.Helper()
	const initial = 2_000_000
	user := model.User{Username: fmt.Sprintf("stream_billing_%d", sequence), AffCode: fmt.Sprintf("sb%06d", sequence), Quota: initial, Status: common.UserStatusEnabled, Group: "Default"}
	require.NoError(t, db.Create(&user).Error)
	token := model.Token{UserId: user.Id, Key: fmt.Sprintf("stream-token-%d", user.Id), Name: "stream-billing", RemainQuota: initial, Status: common.TokenStatusEnabled}
	require.NoError(t, db.Create(&token).Error)
	channel := model.Channel{Name: "stream-billing", Key: "unused", Status: common.ChannelStatusEnabled}
	require.NoError(t, db.Create(&channel).Error)
	requestCtx, cancel := context.WithCancel(context.Background())
	defer cancel()
	writer := &billingStreamWriter{ResponseRecorder: httptest.NewRecorder(), cancel: cancel}
	ctx, _ := gin.CreateTestContext(writer)
	ctx.Request = httptest.NewRequest(http.MethodPost, "/v1/chat/completions", nil).WithContext(requestCtx)
	ctx.Set(common.RequestIdKey, fmt.Sprintf("stream-test-%d", user.Id))
	info := &relaycommon.RelayInfo{
		UserId: user.Id, TokenId: token.Id, TokenKey: token.Key, OriginModelName: "gpt-4o",
		ChannelMeta: &relaycommon.ChannelMeta{ChannelId: channel.Id, UpstreamModelName: "gpt-4o"},
		UsingGroup:  "Default", UserGroup: "Default", UserSetting: dto.UserSetting{BillingPreference: "wallet_only"},
		ForcePreConsume: true, StartTime: time.Now(), IsStream: true, DisablePing: true,
		RelayFormat: adapter.format, RelayMode: relayconstant.RelayModeChatCompletions,
		PriceData: hosttypes.PriceData{ModelRatio: 1, CompletionRatio: 2, ModelPrice: 0.01, GroupRatioInfo: hosttypes.GroupRatioInfo{GroupRatio: 1}},
	}
	info.SetEstimatePromptTokens(1000)
	reservation := 1000
	if pricing == "per_request" || pricing == "tiered_request" {
		reservation = 5000
	}
	if pricing == "per_request" {
		info.PriceData.UsePrice = true
	}
	if strings.HasPrefix(pricing, "tiered_") {
		expression := `tier("tokens", p * 2 + c * 4)`
		if pricing == "tiered_request" {
			expression = `tier("request", fixed(0.01))`
		}
		info.TieredBillingSnapshot = &billingexpr.BillingSnapshot{BillingMode: "tiered_expr", ExprString: expression, ExprHash: billingexpr.ExprHashString(expression), QuotaPerUnit: common.QuotaPerUnit, GroupRatio: 1, EstimatedQuotaAfterGroup: reservation}
	}
	require.Nil(t, service.PreConsumeBilling(ctx, reservation, info))
	var held model.User
	require.NoError(t, db.First(&held, user.Id).Error)
	require.Equal(t, initial-reservation, held.Quota)
	meta := `{"choices":[{"delta":{"role":"assistant"}}]}`
	text := `{"choices":[{"delta":{"content":"hello"}}]}`
	terminal := `{"choices":[{"delta":{},"finish_reason":"stop"}]}`
	if adapter.responses {
		meta = `{"type":"response.created","response":{"id":"resp_test","model":"gpt-4o","status":"in_progress"}}`
		text = `{"type":"response.output_text.delta","delta":"hello"}`
		terminal = `{"type":"response.completed","response":{"status":"completed"}}`
	}
	chunks := []string{meta, meta}
	writer.needle = "assistant"
	if adapter.responses {
		writer.needle = "response.created"
		if adapter.name == "responses_to_chat" {
			writer.needle = "assistant"
		}
	}
	if adapter.name == "chat_to_responses" {
		writer.needle = "response.created"
	}
	waived := !strings.HasPrefix(scenario, "partial_") && scenario != "successful_empty"
	switch scenario {
	case "before_first_event":
		chunks = nil
		cancel()
	case "failed_client_write":
		chunks = []string{text, meta}
		writer.fail = true
	case "late_client_write_failure":
		chunks = []string{meta, terminal, "[DONE]"}
		writer.fail = true
	case "partial_text":
		chunks = []string{meta, text, meta}
		writer.needle = "hello"
	case "partial_reasoning":
		reasoning := `{"choices":[{"delta":{"reasoning_content":"think"}}]}`
		if adapter.responses {
			reasoning = `{"type":"response.reasoning_summary_text.delta","delta":"think"}`
		}
		chunks = []string{meta, reasoning, meta}
		writer.needle = "think"
	case "partial_tool":
		tool := `{"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","type":"function","function":{"name":"lookup","arguments":"{}"}}]}}]}`
		if adapter.responses {
			tool = `{"type":"response.output_item.added","output_index":0,"item":{"type":"function_call","id":"fc_1","call_id":"call_1","name":"lookup","arguments":"{}"}}`
		}
		chunks = []string{meta, tool, meta}
		writer.needle = "lookup"
	case "reported_usage_no_output":
		reported := `{"choices":[],"usage":{"prompt_tokens":1000,"completion_tokens":0,"total_tokens":1000,"prompt_tokens_details":{"cached_tokens":900}}}`
		if adapter.responses {
			reported = `{"type":"response.failed","response":{"status":"failed","usage":{"input_tokens":1000,"output_tokens":0,"total_tokens":1000,"input_tokens_details":{"cached_tokens":900}}}}`
		}
		chunks = []string{meta, reported, meta}
		writer.needle = "usage"
	case "successful_empty":
		chunks = []string{meta, terminal, "[DONE]"}
		writer.needle = ""
	}
	var wire strings.Builder
	for _, chunk := range chunks {
		fmt.Fprintf(&wire, "data: %s\n\n", chunk)
	}
	body := &billingStreamBody{Reader: strings.NewReader(wire.String()), ctx: requestCtx, closed: make(chan struct{}), wait: scenario != "successful_empty"}
	response := &http.Response{StatusCode: http.StatusOK, Body: body, Header: http.Header{"Content-Type": {"text/event-stream"}}}
	usage, apiErr := adapter.handle(ctx, info, response)
	require.Nil(t, apiErr)
	require.NotNil(t, usage)
	if scenario == "metadata_only" {
		assert.Zero(t, usage.CompletionTokens, "metadata must not become a phantom output token")
	}
	if scenario == "reported_usage_no_output" {
		assert.Equal(t, 900, usage.PromptTokensDetails.CachedTokens)
	}
	service.PostTextConsumeQuota(ctx, info, usage, nil)
	var log model.Log
	require.NoError(t, logDB.Where("user_id = ?", user.Id).Take(&log).Error)
	var other map[string]any
	require.NoError(t, common.UnmarshalJsonStr(log.Other, &other))
	if waived {
		assert.Zero(t, log.Quota)
		assert.Equal(t, "stream_without_output", other["billing_waived"])
		assert.Contains(t, log.Content, "nothing was charged")
	} else {
		assert.Positive(t, log.Quota, writer.Body.String())
		assert.NotContains(t, other, "billing_waived")
		if pricing == "per_request" || pricing == "tiered_request" {
			assert.Equal(t, 5000, log.Quota)
		}
	}
	require.NoError(t, info.Billing.Settle(log.Quota), "settlement must remain idempotent")
	require.False(t, info.Billing.NeedsRefund())
	require.NoError(t, db.First(&user, user.Id).Error)
	require.NoError(t, db.First(&token, token.Id).Error)
	require.NoError(t, db.First(&channel, channel.Id).Error)
	assert.Equal(t, initial-log.Quota, user.Quota)
	assert.Equal(t, initial-log.Quota, token.RemainQuota)
	assert.Equal(t, log.Quota, user.UsedQuota)
	assert.Equal(t, log.Quota, token.UsedQuota)
	assert.Equal(t, int64(log.Quota), channel.UsedQuota)
	if waived {
		assert.Zero(t, user.RequestCount)
	}
	if scenario != "successful_empty" {
		assert.ErrorIs(t, requestCtx.Err(), context.Canceled)
	}
}
