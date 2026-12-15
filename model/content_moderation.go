package model

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const (
	ContentModerationEnabledOption      = "content_moderation.enabled"
	ContentModerationBanThresholdOption = "content_moderation.ban_threshold"
	maxModerationEvidenceBytes          = 4 << 10
)

var ErrModerationViolationInvalid = errors.New("invalid content moderation violation")

type ContentModerationSettings struct {
	Enabled      bool `json:"enabled"`
	BanThreshold int  `json:"ban_threshold"`
}

type ModerationViolation struct {
	ID              int64    `json:"id" gorm:"primaryKey;autoIncrement"`
	RequestID       string   `json:"request_id" gorm:"type:varchar(64);not null;uniqueIndex"`
	UserID          int      `json:"user_id" gorm:"index:idx_moderation_user_id,priority:1"`
	Username        string   `json:"username" gorm:"type:varchar(64)"`
	Group           string   `json:"group" gorm:"type:varchar(64);index"`
	Model           string   `json:"model" gorm:"type:varchar(128)"`
	Categories      string   `json:"-" gorm:"type:text"`
	CategoryList    []string `json:"categories" gorm:"-"`
	Content         string   `json:"content" gorm:"type:text"`
	ContentRetained bool     `json:"content_retained"`
	TeamID          int      `json:"team_id" gorm:"index"`
	TeamKeyID       int      `json:"team_key_id"`
	TeamMemberID    int      `json:"team_member_id"`
	ViolationCount  int      `json:"violation_count"`
	Banned          bool     `json:"banned" gorm:"index"`
	BanThreshold    int      `json:"ban_threshold"`
	CreatedAt       int64    `json:"created_at" gorm:"type:bigint;index:idx_moderation_user_id,priority:2;index"`
}

type ContentModerationViolationInput struct {
	RequestID    string
	UserID       int
	Username     string
	Group        string
	Model        string
	Categories   []string
	Content      string
	TeamID       int
	TeamKeyID    int
	TeamMemberID int
}

type ContentModerationViolationPage struct {
	Items    []ModerationViolation `json:"items"`
	Total    int64                 `json:"total"`
	Page     int                   `json:"page"`
	PageSize int                   `json:"page_size"`
}

func GetContentModerationSettings() ContentModerationSettings {
	common.OptionMapRWMutex.RLock()
	defer common.OptionMapRWMutex.RUnlock()
	enabled, exists := common.OptionMap[ContentModerationEnabledOption]
	settings := ContentModerationSettings{Enabled: exists && enabled == "true"}
	if threshold, err := strconv.Atoi(common.OptionMap[ContentModerationBanThresholdOption]); err == nil && threshold > 0 {
		settings.BanThreshold = threshold
	}
	return settings
}

func UpdateContentModerationSettings(settings ContentModerationSettings) error {
	if settings.BanThreshold < 0 || settings.BanThreshold > 100000 {
		return ErrModerationViolationInvalid
	}
	return UpdateOptionsBulk(map[string]string{
		ContentModerationEnabledOption:      strconv.FormatBool(settings.Enabled),
		ContentModerationBanThresholdOption: strconv.Itoa(settings.BanThreshold),
	})
}

type ContentModerationViolationResult struct {
	ViolationCount  int
	Banned          bool
	Duplicate       bool
	ContentRetained bool
	BanThreshold    int
}

func RecordContentModerationViolation(ctx context.Context, input ContentModerationViolationInput) (ContentModerationViolationResult, error) {
	if strings.TrimSpace(input.RequestID) == "" || len(input.RequestID) > 64 || input.UserID == 0 || input.UserID < 0 && input.TeamID <= 0 {
		return ContentModerationViolationResult{}, ErrModerationViolationInvalid
	}
	settings := GetContentModerationSettings()
	if !settings.Enabled {
		return ContentModerationViolationResult{}, nil
	}
	categories, err := common.Marshal(input.Categories)
	if err != nil {
		return ContentModerationViolationResult{}, err
	}
	content := truncateUTF8(input.Content, maxModerationEvidenceBytes)
	violation := ModerationViolation{
		RequestID:    input.RequestID,
		UserID:       input.UserID,
		Username:     truncateRunes(input.Username, 64),
		Group:        truncateRunes(input.Group, 64),
		Model:        truncateRunes(input.Model, 128),
		Categories:   string(categories),
		TeamID:       input.TeamID,
		TeamKeyID:    input.TeamKeyID,
		TeamMemberID: input.TeamMemberID,
		CreatedAt:    common.GetTimestamp(),
	}
	result := ContentModerationViolationResult{}
	var bannedAuthVersion int64
	err = DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var user User
		if input.TeamID == 0 {
			if err := lockForUpdate(tx).Select("id", "username", "role", "status", "setting").First(&user, input.UserID).Error; err != nil {
				return err
			}
		}
		insert := tx.Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "request_id"}}, DoNothing: true}).Create(&violation)
		if insert.Error != nil {
			return insert.Error
		}
		if insert.RowsAffected == 0 {
			result.Duplicate = true
			var existing ModerationViolation
			if err := tx.Select("violation_count", "banned", "content_retained").Where("request_id = ?", input.RequestID).First(&existing).Error; err != nil {
				return err
			}
			result.ViolationCount = existing.ViolationCount
			result.Banned = existing.Banned
			result.ContentRetained = existing.ContentRetained
			return nil
		}
		collectionUserID := input.UserID
		if input.TeamID > 0 {
			collectionUserID = input.TeamMemberID
		}
		allowed := false
		if collectionUserID > 0 {
			var collectionUser User
			if err := tx.Select("setting", "username").First(&collectionUser, collectionUserID).Error; err != nil {
				return err
			}
			allowed, _ = userDataCollectionAllowed(collectionUser.Setting)
			if input.TeamID > 0 && collectionUser.Username != "" {
				violation.Username = truncateRunes(collectionUser.Username, 64)
				if err := tx.Model(&ModerationViolation{}).Where("id = ?", violation.ID).Update("username", violation.Username).Error; err != nil {
					return err
				}
			}
		}
		if allowed {
			violation.Content = content
			violation.ContentRetained = content != ""
			if err := tx.Model(&ModerationViolation{}).Where("id = ?", violation.ID).Updates(map[string]any{
				"content":          violation.Content,
				"content_retained": violation.ContentRetained,
			}).Error; err != nil {
				return err
			}
			result.ContentRetained = violation.ContentRetained
		}
		if input.TeamID > 0 || user.Role == common.RoleRootUser {
			return nil
		}
		var lastBan int64
		if err := tx.Model(&ModerationViolation{}).Where("user_id = ? AND team_id = 0 AND banned = ?", input.UserID, true).Select("COALESCE(MAX(id), 0)").Scan(&lastBan).Error; err != nil {
			return err
		}
		var count int64
		if err := tx.Model(&ModerationViolation{}).Where("user_id = ? AND team_id = 0 AND id > ?", input.UserID, lastBan).Count(&count).Error; err != nil {
			return err
		}
		result.ViolationCount = int(count)
		result.BanThreshold = settings.BanThreshold
		if settings.BanThreshold == 0 || result.ViolationCount < settings.BanThreshold || user.Status != common.UserStatusEnabled {
			return tx.Model(&ModerationViolation{}).Where("id = ?", violation.ID).Update("violation_count", result.ViolationCount).Error
		}
		user.Status = common.UserStatusDisabled
		if err := user.UpdateWithTx(tx, false); err != nil {
			return err
		}
		bannedAuthVersion = user.AuthVersion
		violation.Banned = true
		violation.ViolationCount = result.ViolationCount
		violation.BanThreshold = settings.BanThreshold
		if err := tx.Model(&ModerationViolation{}).Where("id = ?", violation.ID).Updates(map[string]any{
			"banned":          true,
			"violation_count": result.ViolationCount,
			"ban_threshold":   settings.BanThreshold,
		}).Error; err != nil {
			return err
		}
		result.Banned = true
		result.BanThreshold = settings.BanThreshold
		return nil
	})
	if err != nil || result.Duplicate || !result.Banned || input.TeamID > 0 {
		return result, err
	}
	if err = PublishUserAuthCache(input.UserID); err != nil {
		return result, err
	}
	if err = InvalidateUserTokensCache(input.UserID); err != nil {
		return result, err
	}
	_, err = RevokeUserSessionsBeforeAuthVersion(input.UserID, bannedAuthVersion, "content_moderation_ban")
	return result, err
}

func ListContentModerationViolations(ctx context.Context, page, pageSize int, userID int, group string, banned *bool) (ContentModerationViolationPage, error) {
	query := DB.WithContext(ctx).Model(&ModerationViolation{})
	if userID != 0 {
		query = query.Where("((team_id = 0 AND user_id = ?) OR (team_id > 0 AND team_member_id = ?))", userID, userID)
	}
	if group != "" {
		query = query.Where(clause.Eq{Column: clause.Column{Name: "group"}, Value: group})
	}
	if banned != nil {
		query = query.Where("banned = ?", *banned)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return ContentModerationViolationPage{}, err
	}
	var items []ModerationViolation
	if err := query.Select("id", "request_id", "user_id", "username", "group", "model", "categories", "content_retained", "team_id", "team_key_id", "team_member_id", "violation_count", "banned", "ban_threshold", "created_at").Order("id DESC").Offset((page - 1) * pageSize).Limit(pageSize).Find(&items).Error; err != nil {
		return ContentModerationViolationPage{}, err
	}
	if items == nil {
		items = []ModerationViolation{}
	}
	for index := range items {
		if err := common.UnmarshalJsonStr(items[index].Categories, &items[index].CategoryList); err != nil {
			return ContentModerationViolationPage{}, err
		}
	}
	return ContentModerationViolationPage{Items: items, Total: total, Page: page, PageSize: pageSize}, nil
}

func GetContentModerationViolation(id int64) (*ModerationViolation, error) {
	var violation ModerationViolation
	if err := DB.Select("id", "request_id", "user_id", "username", "group", "model", "categories", "content", "content_retained", "team_id", "team_key_id", "team_member_id", "violation_count", "banned", "ban_threshold", "created_at").First(&violation, id).Error; err != nil {
		return nil, err
	}
	if err := common.UnmarshalJsonStr(violation.Categories, &violation.CategoryList); err != nil {
		return nil, err
	}
	return &violation, nil
}

func truncateUTF8(value string, limit int) string {
	if len(value) <= limit {
		return value
	}
	value = value[:limit]
	for !utf8.ValidString(value) {
		value = value[:len(value)-1]
	}
	return value
}

func truncateRunes(value string, limit int) string {
	runes := []rune(value)
	if len(runes) > limit {
		return string(runes[:limit])
	}
	return value
}
