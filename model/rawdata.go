package model

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/relaykit/dto"
	"github.com/QuantumNous/new-api/setting/rawdata_setting"
	"gorm.io/gorm"
)

type RawdataUser struct {
	ID                  int    `json:"id"`
	Username            string `json:"username"`
	DisplayName         string `json:"display_name"`
	Group               string `json:"group"`
	AllowDataCollection bool   `json:"allow_data_collection"`
}

func userDataCollectionAllowed(value string) (bool, error) {
	var setting dto.UserSetting
	if value != "" {
		if err := common.UnmarshalJsonStr(value, &setting); err != nil {
			return false, err
		}
	}
	return setting.AllowDataCollection == nil || *setting.AllowDataCollection, nil
}

// ListRawdataUsers exposes only identity and collection permission, never the
// notification credentials or other private fields in a user's settings.
func ListRawdataUsers(ctx context.Context, keyword string, offset, limit int) ([]RawdataUser, int64, error) {
	query := DB.WithContext(ctx).Model(&User{})
	if keyword = strings.TrimSpace(keyword); keyword != "" {
		pattern := "%" + strings.NewReplacer("!", "!!", "%", "!%", "_", "!_").Replace(keyword) + "%"
		condition := "username LIKE ? ESCAPE '!' OR display_name LIKE ? ESCAPE '!'"
		args := []any{pattern, pattern}
		if id, err := strconv.Atoi(keyword); err == nil {
			condition += " OR id = ?"
			args = append(args, id)
		}
		query = query.Where("("+condition+")", args...)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var users []User
	if err := query.Select("id", "username", "display_name", "group", "setting").Order("id DESC").Offset(offset).Limit(limit).Find(&users).Error; err != nil {
		return nil, 0, err
	}
	items := make([]RawdataUser, 0, len(users))
	for _, user := range users {
		// Unreadable settings disable collection, matching the relay check.
		allowed, _ := userDataCollectionAllowed(user.Setting)
		items = append(items, RawdataUser{
			ID: user.Id, Username: user.Username, DisplayName: user.DisplayName,
			Group: user.Group, AllowDataCollection: allowed,
		})
	}
	return items, total, nil
}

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
