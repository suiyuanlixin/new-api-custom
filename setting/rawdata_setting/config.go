package rawdata_setting

import (
	"slices"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/config"
)

const OptionKey = "rawdata_setting.config"

type Config struct {
	Enabled         bool     `json:"enabled"`
	Groups          []string `json:"groups"`
	Models          []string `json:"models"`
	ExcludedUserIDs []int    `json:"excluded_user_ids"`
	MaxBodyMB       int      `json:"max_body_mb"`
	StorageFormat   string   `json:"storage_format"`
	MaxFileMB       int      `json:"max_file_mb"`
}

const DefaultConfig = `{"enabled":false,"groups":[],"models":[],"excluded_user_ids":[],"max_body_mb":64,"storage_format":"jsonl","max_file_mb":100}`

func init() {
	config.GlobalConfig.Register("rawdata_setting", &struct {
		Config string `json:"config"`
	}{Config: DefaultConfig})
}

func Parse(value string) (Config, error) {
	// Existing configurations retain one JSON per call until explicitly changed.
	result := Config{StorageFormat: "json", MaxFileMB: 100}
	if len(value) > 256*1024 || common.UnmarshalJsonStr(value, &result) != nil || result.MaxBodyMB < 1 || result.MaxBodyMB > 1024 {
		return Config{}, common.NewMessage("Invalid Rawdata settings")
	}
	if (result.StorageFormat != "json" && result.StorageFormat != "jsonl") || result.MaxFileMB < 1 || result.MaxFileMB > 1024 {
		return Config{}, common.NewMessage("Invalid Rawdata settings")
	}
	if result.Enabled && (len(result.Groups) == 0 || len(result.Models) == 0) {
		return Config{}, common.NewMessage("Select at least one group and one model for Rawdata logging")
	}
	for _, values := range [][]string{result.Groups, result.Models} {
		if len(values) > 4096 {
			return Config{}, common.NewMessage("Invalid Rawdata settings")
		}
		for _, value := range values {
			if strings.TrimSpace(value) != value || value == "" || len(value) > 256 {
				return Config{}, common.NewMessage("Invalid Rawdata settings")
			}
		}
	}
	for _, id := range result.ExcludedUserIDs {
		if id <= 0 {
			return Config{}, common.NewMessage("Invalid Rawdata settings")
		}
	}
	return result, nil
}

// Read through the option map's lock: the registered config is mutated by
// the settings loader and must not be read concurrently without that lock.
func Get() Config {
	common.OptionMapRWMutex.RLock()
	value := common.OptionMap[OptionKey]
	common.OptionMapRWMutex.RUnlock()
	if value == "" {
		return Config{}
	}
	result, _ := Parse(value) // Invalid persisted configuration fails closed.
	return result
}

func (c Config) Matches(userID int, group, model string) bool {
	return c.Enabled && userID > 0 &&
		!slices.Contains(c.ExcludedUserIDs, userID) &&
		slices.Contains(c.Groups, group) && slices.Contains(c.Models, model)
}
