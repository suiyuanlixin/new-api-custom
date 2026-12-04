package service

import (
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func TestBuildModelSquareOrder(t *testing.T) {
	database, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := database.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	require.NoError(t, database.AutoMigrate(&model.QuotaData{}))
	previousDB := model.DB
	previousOrder := *operation_setting.GetModelSquareSetting()
	previousDataExport := common.DataExportEnabled
	model.DB = database
	t.Cleanup(func() {
		model.DB = previousDB
		*operation_setting.GetModelSquareSetting() = previousOrder
		common.DataExportEnabled = previousDataExport
		modelUsageCache = map[int]modelUsageCacheItem{}
		_ = sqlDB.Close()
	})

	hourAgo := time.Now().Add(-time.Hour).Unix()
	require.NoError(t, database.Create(&[]model.QuotaData{
		{ModelName: "gamma", CreatedAt: hourAgo, Count: 5, TokenUsed: 900},
		// Ties with gamma: byte order puts upper case first.
		{ModelName: "Kappa", CreatedAt: hourAgo, Count: 5, TokenUsed: 900},
		{ModelName: "beta", CreatedAt: hourAgo, Count: 9, TokenUsed: 100},
		{ModelName: "beta", CreatedAt: hourAgo - 3600, Count: 1, TokenUsed: 50},
		// Per-call models can have requests without tokens.
		{ModelName: "delta", CreatedAt: hourAgo, Count: 7},
		{ModelName: "alpha", CreatedAt: hourAgo - 10*24*3600, Count: 99, TokenUsed: 9999},
		{ModelName: "retired", CreatedAt: hourAgo, Count: 50, TokenUsed: 5000},
	}).Error)
	pricing := []model.Pricing{{ModelName: "alpha"}, {ModelName: "beta"}, {ModelName: "delta"}, {ModelName: "gamma"}, {ModelName: "Kappa"}, {ModelName: "zeta"}}

	for _, tc := range []struct {
		name       string
		setting    operation_setting.ModelSquareSetting
		dataExport bool
		want       ModelSquareOrder
	}{
		{
			name:       "defaults to the top three by tokens in the last week",
			dataExport: true,
			want:       ModelSquareOrder{MostUsed: []string{"Kappa", "gamma", "beta"}, Pinned: []string{}},
		},
		{
			name:       "limit applies after excluding hidden models and permits overlap with pins",
			setting:    operation_setting.ModelSquareSetting{SortMetric: "tokens", SortDays: 7, SortLimit: 2, SortModels: []string{"zeta", "retired", "gamma", "zeta"}},
			dataExport: true,
			want:       ModelSquareOrder{MostUsed: []string{"Kappa", "gamma"}, Pinned: []string{"gamma", "zeta"}},
		},
		{
			name:       "requests include per-call models with zero tokens",
			setting:    operation_setting.ModelSquareSetting{SortMetric: "requests", SortDays: 1, SortLimit: 3},
			dataExport: true,
			want:       ModelSquareOrder{MostUsed: []string{"beta", "delta", "Kappa"}, Pinned: []string{}},
		},
		{
			name:       "caps legacy settings at three without limiting pins",
			setting:    operation_setting.ModelSquareSetting{SortMetric: "requests", SortDays: 1, SortLimit: 100, SortModels: []string{"alpha", "beta", "delta", "zeta"}},
			dataExport: true,
			want:       ModelSquareOrder{MostUsed: []string{"beta", "delta", "Kappa"}, Pinned: []string{"alpha", "beta", "delta", "zeta"}},
		},
		{
			name:       "longer period includes older usage",
			setting:    operation_setting.ModelSquareSetting{SortMetric: "tokens", SortDays: 30, SortLimit: 1},
			dataExport: true,
			want:       ModelSquareOrder{MostUsed: []string{"alpha"}, Pinned: []string{}},
		},
		{
			name:    "pins remain available when data export is disabled",
			setting: operation_setting.ModelSquareSetting{SortDays: 7, SortModels: []string{"gamma"}},
			want:    ModelSquareOrder{MostUsed: []string{}, Pinned: []string{"gamma"}},
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			*operation_setting.GetModelSquareSetting() = tc.setting
			common.DataExportEnabled = tc.dataExport
			modelUsageCache = map[int]modelUsageCacheItem{}
			assert.Equal(t, tc.want, BuildModelSquareOrder(pricing))
		})
	}

	// Even a failed usage lookup leaves pins intact and exposes no totals.
	common.DataExportEnabled = true
	require.NoError(t, database.Migrator().DropTable(&model.QuotaData{}))
	encoded, err := common.Marshal(BuildModelSquareOrder(pricing))
	require.NoError(t, err)
	assert.JSONEq(t, `{"most_used":[],"pinned":["gamma"]}`, string(encoded))
}
