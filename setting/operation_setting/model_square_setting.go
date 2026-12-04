package operation_setting

import (
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/config"
)

const (
	ModelSquareOptionPrefix = "model_square_setting."

	ModelSquareDefaultDays  = 7
	ModelSquareMaxLimit     = 3
	ModelSquareDefaultLimit = ModelSquareMaxLimit

	ModelSquareMetricRequests = "requests"
	ModelSquareMetricTokens   = "tokens"
)

// ModelSquareSetting holds the usage ranking and pinned recommendations.
type ModelSquareSetting struct {
	SortMetric string   `json:"sort_metric"` // usage metric: requests or tokens
	SortDays   int      `json:"sort_days"`   // usage period in days: 1, 7 or 30
	SortLimit  int      `json:"sort_limit"`  // maximum number of ranked models
	SortModels []string `json:"sort_models"` // pinned model names, in no particular order
}

var modelSquareSetting = ModelSquareSetting{
	SortMetric: ModelSquareMetricTokens,
	SortDays:   ModelSquareDefaultDays,
	SortLimit:  ModelSquareDefaultLimit,
	SortModels: []string{},
}

func init() {
	config.GlobalConfig.Register("model_square_setting", &modelSquareSetting)
}

func GetModelSquareSetting() *ModelSquareSetting {
	return &modelSquareSetting
}

// ValidateModelSquareOption rejects model square order values the square cannot use.
func ValidateModelSquareOption(key, value string) error {
	setting, ok := strings.CutPrefix(key, ModelSquareOptionPrefix)
	if !ok {
		return nil
	}
	valid := false
	switch setting {
	case "sort_metric":
		valid = value == ModelSquareMetricRequests || value == ModelSquareMetricTokens
	case "sort_days":
		valid = value == "1" || value == "7" || value == "30"
	case "sort_limit":
		limit, err := strconv.Atoi(value)
		valid = err == nil && limit >= 1 && limit <= ModelSquareMaxLimit
	case "sort_models":
		var names []string
		valid = common.UnmarshalJsonStr(value, &names) == nil && names != nil
		for _, name := range names {
			if strings.TrimSpace(name) == "" {
				valid = false
				break
			}
		}
	}
	if !valid {
		return common.NewMessage("Invalid model square order setting")
	}
	return nil
}
