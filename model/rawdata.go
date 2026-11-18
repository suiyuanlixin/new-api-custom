package model

import (
	"encoding/json"
	"errors"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/rawdata_setting"
	"gorm.io/gorm"
)

// MigrateRawdataConfig removes the retired exclusion list from persisted data.
// It is safe to run on every settings reload, including repeated upgrades.
func MigrateRawdataConfig() error {
	return DB.Transaction(func(tx *gorm.DB) error {
		var option Option
		err := lockForUpdate(tx).Where(&Option{Key: rawdata_setting.OptionKey}).Take(&option).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil
		}
		if err != nil {
			return err
		}
		var fields map[string]json.RawMessage
		if err := common.UnmarshalJsonStr(option.Value, &fields); err != nil {
			// Invalid Rawdata configuration already fails closed. It must not
			// prevent unrelated application settings from loading.
			return nil
		}
		if _, exists := fields["excluded_user_ids"]; !exists {
			return nil
		}
		delete(fields, "excluded_user_ids")
		encoded, err := common.Marshal(fields)
		if err != nil {
			return err
		}
		return tx.Model(&option).Update("value", string(encoded)).Error
	})
}
