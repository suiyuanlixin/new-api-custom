package logger

import (
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestQuotaDisplayCurrency(t *testing.T) {
	settings := operation_setting.GetGeneralSetting()
	previous := *settings
	unit, rate := common.QuotaPerUnit, operation_setting.USDExchangeRate
	t.Cleanup(func() {
		*settings = previous
		common.QuotaPerUnit = unit
		operation_setting.USDExchangeRate = rate
		common.SetLogLanguage("")
	})
	common.QuotaPerUnit, operation_setting.USDExchangeRate = 500000, 7
	settings.CustomCurrencySymbol, settings.CustomCurrencyExchangeRate = "€", 2
	for _, tc := range []struct{ mode, amount, en, zh string }{
		{"USD", "1.000000 pts", "1.000000 pts", "1.000000 积分"},
		{"CNY", "¥7.000000", "¥7.000000 quota", "¥7.000000 额度"},
		{"CUSTOM", "€2.000000", "€2.000000 quota", "€2.000000 额度"},
	} {
		settings.QuotaDisplayType = tc.mode
		assert.Equal(t, tc.amount, FormatQuota(500000))
		common.SetLogLanguage("en")
		assert.Equal(t, tc.en, LogQuota(500000))
		common.SetLogLanguage("zh-CN")
		assert.Equal(t, tc.zh, LogQuota(500000))
	}
	settings.QuotaDisplayType = "USD"
	require.NoError(t, i18n.Init())
	assert.Equal(t, "0.000002 积分", FormatQuotaForLanguage(1, "zh-CN"))
	assert.Equal(t, "0.000002 積分", FormatQuotaForLanguage(1, "zh-TW"))
	assert.Equal(t, "0.000002 pts", FormatQuotaForLanguage(1, "en"))
	settings.QuotaDisplayType = "TOKENS"
	assert.Equal(t, "500000", FormatQuota(500000))
}
