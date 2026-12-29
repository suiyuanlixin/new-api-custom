package service

import (
	"cmp"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/operation_setting"
)

// ModelSquareOrder describes the recommendations visible to a catalog viewer.
// Only the usage list is ranked. Neither list exposes usage figures.
type ModelSquareOrder struct {
	MostUsed []string `json:"most_used"`
	Pinned   []string `json:"pinned"`
}

type modelUsageCacheItem struct {
	expiresAt time.Time
	totals    []model.ModelUsageTotal
}

var (
	modelUsageCacheMu sync.Mutex
	modelUsageCache   = map[int]modelUsageCacheItem{}
)

// GetModelUsageTotals returns each model's usage over the last days, cached
// like the rankings. Without dashboard data there is no usage.
func GetModelUsageTotals(days int) ([]model.ModelUsageTotal, error) {
	if !common.DataExportEnabled {
		return nil, nil
	}
	now := time.Now()
	modelUsageCacheMu.Lock()
	item, ok := modelUsageCache[days]
	modelUsageCacheMu.Unlock()
	if ok && now.Before(item.expiresAt) {
		return item.totals, nil
	}

	totals, err := model.GetModelUsageTotals(now.AddDate(0, 0, -days).Unix(), now.Unix())
	if err != nil {
		return nil, err
	}
	modelUsageCacheMu.Lock()
	modelUsageCache[days] = modelUsageCacheItem{expiresAt: now.Add(rankingCacheTTL), totals: totals}
	modelUsageCacheMu.Unlock()
	return totals, nil
}

// BuildModelSquareOrder ranks only models that the viewer can see.
func BuildModelSquareOrder(pricing []model.Pricing) ModelSquareOrder {
	order := ModelSquareOrder{MostUsed: []string{}, Pinned: []string{}}
	if len(pricing) == 0 {
		return order
	}
	listed := make(map[string]struct{}, len(pricing))
	for _, item := range pricing {
		listed[item.ModelName] = struct{}{}
	}
	common.OptionMapRWMutex.RLock()
	setting := *operation_setting.GetModelSquareSetting()
	setting.SortModels = slices.Clone(setting.SortModels)
	common.OptionMapRWMutex.RUnlock()

	pinned := make(map[string]struct{}, len(setting.SortModels))
	for _, name := range setting.SortModels {
		if _, ok := listed[name]; ok {
			pinned[name] = struct{}{}
		}
	}
	for name := range pinned {
		order.Pinned = append(order.Pinned, name)
	}
	slices.Sort(order.Pinned)

	if setting.SortDays != 1 && setting.SortDays != 7 && setting.SortDays != 30 {
		setting.SortDays = operation_setting.ModelSquareDefaultDays
	}
	if setting.SortLimit < 1 || setting.SortLimit > operation_setting.ModelSquareMaxLimit {
		setting.SortLimit = operation_setting.ModelSquareDefaultLimit
	}
	totals, err := GetModelUsageTotals(setting.SortDays)
	if err != nil {
		common.SysError(common.LogText("failed to load model usage for the model square: %s", err.Error()))
		return order
	}

	type modelUsage struct {
		name  string
		value int64
	}
	ranked := make([]modelUsage, 0, min(len(listed), len(totals)))
	for _, total := range totals {
		if _, ok := listed[total.ModelName]; !ok {
			continue
		}
		value := total.Tokens
		if setting.SortMetric == operation_setting.ModelSquareMetricRequests {
			value = total.Requests
		}
		if value > 0 {
			ranked = append(ranked, modelUsage{name: total.ModelName, value: value})
		}
	}
	slices.SortFunc(ranked, func(a, b modelUsage) int {
		return cmp.Or(cmp.Compare(b.value, a.value), strings.Compare(a.name, b.name))
	})
	for _, item := range ranked[:min(len(ranked), setting.SortLimit)] {
		order.MostUsed = append(order.MostUsed, item.name)
	}
	return order
}
