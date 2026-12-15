package model

import (
	"fmt"
	"os"
	"strconv"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/schema"
)

func setupContentModerationTest(t *testing.T, threshold int) {
	t.Helper()
	previousDB := DB
	previousRedisEnabled := common.RedisEnabled
	previousMainType := common.MainDatabaseType()
	common.OptionMapRWMutex.Lock()
	previousOptions := common.OptionMap
	common.OptionMap = map[string]string{
		ContentModerationEnabledOption:      "true",
		ContentModerationBanThresholdOption: strconv.Itoa(threshold),
	}
	common.OptionMapRWMutex.Unlock()
	t.Cleanup(func() {
		DB = previousDB
		common.RedisEnabled = previousRedisEnabled
		common.SetMainDatabaseType(previousMainType)
		common.OptionMapRWMutex.Lock()
		common.OptionMap = previousOptions
		common.OptionMapRWMutex.Unlock()
	})
	common.RedisEnabled = false
	common.SetMainDatabaseType(common.DatabaseTypeSQLite)
	var err error
	DB, err = gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := DB.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	t.Cleanup(func() { assert.NoError(t, sqlDB.Close()) })
	require.NoError(t, DB.AutoMigrate(&User{}, &UserSession{}, &Option{}, &ModerationViolation{}, &SystemTask{}, &SystemTaskLock{}))
}

func TestContentModerationDatabaseMatrix(t *testing.T) {
	for _, dialect := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(dialect, func(t *testing.T) {
			var driver gorm.Dialector
			switch dialect {
			case "sqlite":
				driver = sqlite.Open(":memory:")
			case "mysql":
				dsn := os.Getenv("TEST_MYSQL_DSN")
				if dsn == "" {
					t.Skip("TEST_MYSQL_DSN is not configured")
				}
				driver = mysql.Open(dsn)
			case "postgres":
				dsn := os.Getenv("TEST_POSTGRES_DSN")
				if dsn == "" {
					t.Skip("TEST_POSTGRES_DSN is not configured")
				}
				driver = postgres.Open(dsn)
			}
			previousDB := DB
			previousRedisEnabled := common.RedisEnabled
			previousMainType := common.MainDatabaseType()
			common.OptionMapRWMutex.Lock()
			previousOptions := common.OptionMap
			common.OptionMap = map[string]string{ContentModerationEnabledOption: "true", ContentModerationBanThresholdOption: "2"}
			common.OptionMapRWMutex.Unlock()
			common.RedisEnabled = false
			common.SetMainDatabaseType(common.DatabaseType(dialect))
			prefix := fmt.Sprintf("moderation_%d_", time.Now().UnixNano())
			var err error
			DB, err = gorm.Open(driver, &gorm.Config{NamingStrategy: schema.NamingStrategy{TablePrefix: prefix}})
			require.NoError(t, err)
			sqlDB, err := DB.DB()
			require.NoError(t, err)
			sqlDB.SetMaxOpenConns(1)
			t.Cleanup(func() {
				assert.NoError(t, DB.Migrator().DropTable(&ModerationViolation{}, &SystemTaskLock{}, &SystemTask{}, &UserSession{}, &Option{}, &User{}))
				assert.NoError(t, sqlDB.Close())
				DB = previousDB
				common.RedisEnabled = previousRedisEnabled
				common.SetMainDatabaseType(previousMainType)
				common.OptionMapRWMutex.Lock()
				common.OptionMap = previousOptions
				common.OptionMapRWMutex.Unlock()
			})
			for range 2 {
				require.NoError(t, DB.AutoMigrate(&User{}, &Option{}, &UserSession{}, &SystemTask{}, &SystemTaskLock{}, &ModerationViolation{}))
			}
			user := User{Id: 1801, Username: "database-moderation", Role: common.RoleCommonUser, Status: common.UserStatusEnabled, AuthVersion: 1}
			require.NoError(t, DB.Create(&user).Error)
			_, err = RecordContentModerationViolation(t.Context(), ContentModerationViolationInput{RequestID: "database-matrix-request-1", UserID: user.Id, Categories: []string{"violence"}})
			require.NoError(t, err)
			result, err := RecordContentModerationViolation(t.Context(), ContentModerationViolationInput{RequestID: "database-matrix-request-2", UserID: user.Id, Categories: []string{"violence"}})
			require.NoError(t, err)
			assert.True(t, result.Banned)
			var retained int64
			require.NoError(t, DB.Model(&ModerationViolation{}).Count(&retained).Error)
			assert.EqualValues(t, 2, retained)
		})
	}
}

func TestRecordContentModerationViolationBansOnceAndDeduplicates(t *testing.T) {
	setupContentModerationTest(t, 2)
	user := User{Id: 17, Username: "moderated-user", Role: common.RoleCommonUser, Status: common.UserStatusEnabled, AuthVersion: 1}
	require.NoError(t, DB.Create(&user).Error)
	session := UserSession{SID: "moderation-session", UserID: user.Id, UserAuthVersion: user.AuthVersion, Version: 1, Status: UserSessionStatusActive, LoginMethod: "password", ExpiresAt: time.Now().Add(time.Hour).Unix()}
	require.NoError(t, DB.Create(&session).Error)

	input := ContentModerationViolationInput{
		RequestID:  "moderation-request-1",
		UserID:     17,
		Username:   user.Username,
		Group:      "default",
		Model:      "gpt-4o-mini",
		Categories: []string{"violence"},
		Content:    "unsafe text",
	}
	first, err := RecordContentModerationViolation(t.Context(), input)
	require.NoError(t, err)
	assert.Equal(t, 1, first.ViolationCount)
	assert.False(t, first.Banned)
	assert.True(t, first.ContentRetained)

	duplicate, err := RecordContentModerationViolation(t.Context(), input)
	require.NoError(t, err)
	assert.True(t, duplicate.Duplicate)
	assert.Equal(t, 1, duplicate.ViolationCount)

	input.RequestID = "moderation-request-2"
	second, err := RecordContentModerationViolation(t.Context(), input)
	require.NoError(t, err)
	assert.True(t, second.Banned)
	assert.Equal(t, 2, second.ViolationCount)

	var stored User
	require.NoError(t, DB.First(&stored, user.Id).Error)
	assert.Equal(t, common.UserStatusDisabled, stored.Status)
	assert.Equal(t, int64(2), stored.AuthVersion)
	require.NoError(t, DB.First(&session, "sid = ?", session.SID).Error)
	assert.Equal(t, UserSessionStatusRevoked, session.Status)
	banAuthVersion := stored.AuthVersion
	stored.Status = common.UserStatusEnabled
	require.NoError(t, DB.Transaction(func(tx *gorm.DB) error { return stored.UpdateWithTx(tx, false) }))
	currentSession := UserSession{SID: "moderation-session-after-reenable", UserID: user.Id, UserAuthVersion: stored.AuthVersion, Version: 1, Status: UserSessionStatusActive, LoginMethod: "password", ExpiresAt: time.Now().Add(time.Hour).Unix()}
	require.NoError(t, DB.Create(&currentSession).Error)
	_, err = RevokeUserSessionsBeforeAuthVersion(user.Id, banAuthVersion, "content_moderation_ban")
	require.NoError(t, err)
	require.NoError(t, DB.First(&currentSession, "sid = ?", currentSession.SID).Error)
	assert.Equal(t, UserSessionStatusActive, currentSession.Status)

	input.RequestID = "moderation-request-3"
	third, err := RecordContentModerationViolation(t.Context(), input)
	require.NoError(t, err)
	assert.Equal(t, 1, third.ViolationCount, "re-enabling the user starts a new count")
	assert.False(t, third.Banned)

	page, err := ListContentModerationViolations(t.Context(), 1, 20, user.Id, "", nil)
	require.NoError(t, err)
	require.Len(t, page.Items, 3)
	assert.False(t, page.Items[0].Banned)
	assert.True(t, page.Items[1].Banned)
	assert.Equal(t, 2, page.Items[1].BanThreshold)
	assert.Equal(t, []string{"violence"}, page.Items[2].CategoryList)
	detail, err := GetContentModerationViolation(page.Items[2].ID)
	require.NoError(t, err)
	assert.Equal(t, "unsafe text", detail.Content)
}

func TestTeamViolationIsRecordedWithoutDisablingMember(t *testing.T) {
	setupContentModerationTest(t, 1)
	user := User{Id: 29, Username: "team-member", Role: common.RoleCommonUser, Status: common.UserStatusEnabled, AuthVersion: 1}
	require.NoError(t, DB.Create(&user).Error)

	result, err := RecordContentModerationViolation(t.Context(), ContentModerationViolationInput{
		RequestID:    "team-moderation-request",
		UserID:       -41,
		Username:     user.Username,
		Group:        "default",
		Model:        "gpt-4o-mini",
		Categories:   []string{"hate"},
		Content:      "team request",
		TeamID:       5,
		TeamKeyID:    41,
		TeamMemberID: user.Id,
	})
	require.NoError(t, err)
	assert.False(t, result.Banned)
	assert.Equal(t, 0, result.ViolationCount)
	assert.True(t, result.ContentRetained)

	var stored User
	require.NoError(t, DB.First(&stored, user.Id).Error)
	assert.Equal(t, common.UserStatusEnabled, stored.Status)
	var violation ModerationViolation
	require.NoError(t, DB.Where("request_id = ?", "team-moderation-request").First(&violation).Error)
	assert.Equal(t, -41, violation.UserID)
	assert.Equal(t, user.Id, violation.TeamMemberID)

	page, err := ListContentModerationViolations(t.Context(), 1, 20, user.Id, "", nil)
	require.NoError(t, err)
	require.Len(t, page.Items, 1)
	assert.Equal(t, user.Id, page.Items[0].TeamMemberID)

	page, err = ListContentModerationViolations(t.Context(), 1, 20, -41, "", nil)
	require.NoError(t, err)
	assert.Empty(t, page.Items, "team key ids are not user ids")
}

func TestModerationEvidenceRespectsUserPreferenceAndSettings(t *testing.T) {
	setupContentModerationTest(t, 0)
	user := User{Id: 35, Username: "private-user", Role: common.RoleCommonUser, Status: common.UserStatusEnabled, AuthVersion: 1, Setting: `{"allow_data_collection":false}`}
	require.NoError(t, DB.Create(&user).Error)
	result, err := RecordContentModerationViolation(t.Context(), ContentModerationViolationInput{
		RequestID:  "private-moderation-request",
		UserID:     user.Id,
		Categories: []string{"sexual"},
		Content:    "private evidence",
	})
	require.NoError(t, err)
	assert.False(t, result.ContentRetained)

	violation, err := GetContentModerationViolation(1)
	require.NoError(t, err)
	assert.Empty(t, violation.Content)
	assert.False(t, violation.ContentRetained)

	require.NoError(t, UpdateContentModerationSettings(ContentModerationSettings{Enabled: false, BanThreshold: 3}))
	assert.False(t, GetContentModerationSettings().Enabled)
	assert.Equal(t, 3, GetContentModerationSettings().BanThreshold)
	ignored, err := RecordContentModerationViolation(t.Context(), ContentModerationViolationInput{RequestID: "disabled-moderation-request", UserID: user.Id})
	require.NoError(t, err)
	assert.False(t, ignored.Duplicate)
	assert.Zero(t, ignored.ViolationCount)
}

func TestContentModerationTrackingDefaultsDisabled(t *testing.T) {
	setupContentModerationTest(t, 0)
	common.OptionMapRWMutex.Lock()
	delete(common.OptionMap, ContentModerationEnabledOption)
	delete(common.OptionMap, ContentModerationBanThresholdOption)
	common.OptionMapRWMutex.Unlock()

	settings := GetContentModerationSettings()
	assert.False(t, settings.Enabled)
	assert.Zero(t, settings.BanThreshold)
}
