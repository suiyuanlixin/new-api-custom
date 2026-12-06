package controller

import (
	"bytes"
	"fmt"
	"log"
	"net/http/httptest"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func TestTeamConsoleIsolation(t *testing.T) {
	prevRelay := common.TeamRelayEnabled
	common.TeamRelayEnabled = true
	t.Cleanup(func() { common.TeamRelayEnabled = prevRelay })
	prevDB, prevDialect, prevKey := model.DB, common.MainDatabaseType(), common.TeamKeyEncryptionKey
	common.TeamKeyEncryptionKey = []byte("team-test-key-32-bytes-only-0000")
	common.OptionMapRWMutex.Lock()
	prevOptions := common.OptionMap
	common.OptionMap = map[string]string{}
	common.OptionMapRWMutex.Unlock()
	t.Cleanup(func() {
		model.DB = prevDB
		common.SetMainDatabaseType(prevDialect)
		common.TeamKeyEncryptionKey = prevKey
		common.OptionMapRWMutex.Lock()
		common.OptionMap = prevOptions
		common.OptionMapRWMutex.Unlock()
	})
	for _, engine := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(engine, func(t *testing.T) {
			dsn := os.Getenv("TEAM_TEST_" + engine)
			if engine != "sqlite" && dsn == "" {
				t.Skip("requires disposable local database")
			}
			db, _ := newAuditTestDatabase(t, engine, dsn)
			model.DB = db
			common.SetMainDatabaseType(common.DatabaseType(engine))
			require.NoError(t, db.AutoMigrate(&model.User{}, &model.Team{}, &model.TeamMember{}, &model.TeamKey{}, &model.TeamEvent{}, &model.TeamUsage{}, &model.TeamRequest{}, &model.TeamPeriod{}, &model.Task{}))
			owner := model.User{Username: "team-owner", AffCode: "owner", Status: common.UserStatusEnabled}
			member := model.User{Username: "team-member", AffCode: "member", Status: common.UserStatusEnabled, Role: common.RoleRootUser}
			admin := model.User{Username: "team-admin", AffCode: "admin", Status: common.UserStatusEnabled}
			for _, u := range []*model.User{&owner, &member, &admin} {
				require.NoError(t, db.Create(u).Error)
			}
			team, err := model.CreateTeam(owner.Id, model.TeamSettings{Name: "A", MemberKeys: true}, "UTC")
			require.NoError(t, err)
			other, err := model.CreateTeam(owner.Id, model.TeamSettings{Name: "B"}, "UTC")
			require.NoError(t, err)
			for _, m := range []model.TeamMember{{TeamID: team.ID, UserID: member.Id, Role: model.TeamMemberRole}, {TeamID: team.ID, UserID: admin.Id, Role: model.TeamAdmin}} {
				require.NoError(t, db.Create(&m).Error)
			}
			exec := func(actor int, f func(*gorm.DB, *model.Team, model.TeamMember) error) error {
				return model.TeamMutation(team.ID, actor, nil, f)
			}
			call := func(actor, teamID int, resource, body string, status int) string {
				t.Helper()
				w := httptest.NewRecorder()
				c, _ := gin.CreateTestContext(w)
				method := "GET"
				if body != "" {
					method = "POST"
				}
				c.Request = httptest.NewRequest(method, "/"+resource, strings.NewReader(body))
				c.Request.Header.Set("Content-Type", "application/json")
				c.Set("id", actor)
				c.Set("role", common.RoleRootUser)
				name, _, _ := strings.Cut(resource, "?")
				c.Params = gin.Params{{Key: "teamId", Value: strconv.Itoa(teamID)}, {Key: "resource", Value: name}, {Key: "panel", Value: strings.TrimPrefix(name, "view/")}}
				switch {
				case name == "invitations":
					ManageTeamInvitation(c)
				case name == "action":
					TeamKeys(c)
				case strings.HasPrefix(name, "view/"):
					GetTeamPanel(c)
				default:
					TeamConsoleData(c)
				}
				require.Equal(t, status, w.Code, "%s response status", resource)
				return w.Body.String()
			}
			create := `{"action":"create","name":"shared"}`
			call(member.Id, team.ID, "action", create, 200)
			call(owner.Id, team.ID, "action", `{"action":"create","name":"private","kind":"member"}`, 400)
			var key model.TeamKey
			require.NoError(t, db.First(&key, "team_id = ? AND name = ?", team.ID, "shared").Error)
			require.Equal(t, model.TeamSharedKey, key.Kind)
			read := fmt.Sprintf(`{"action":"read","ids":[%d]}`, key.ID)
			revealed := call(owner.Id, team.ID, "action", read, 200)
			playground := fmt.Sprintf(`{"action":"playground","group":%q,"model":"model-a"}`, common.DefaultGroup)
			assert.Contains(t, call(member.Id, team.ID, "action", playground, 200), "sk-tm_")
			var result struct{ Data map[int]string }
			require.NoError(t, common.UnmarshalJsonStr(revealed, &result))
			secret := result.Data[key.ID]
			require.True(t, strings.HasPrefix(secret, "sk-tm_"), "expected a team credential")
			assert.True(t, revealed == call(admin.Id, team.ID, "action", read, 200), "shared credential mismatch")
			// Inspect diagnostics in memory only. A failed assertion must never print a credential.
			var diagnostics bytes.Buffer
			model.DB = db.Session(&gorm.Session{Logger: logger.New(log.New(&diagnostics, "", 0), logger.Config{LogLevel: logger.Info})})
			for _, term := range []string{secret, key.Masked, key.Masked[len(key.Masked)-4:]} {
				matches := call(member.Id, team.ID, "keys", fmt.Sprintf(`{"token":%q}`, term), 200)
				assert.Contains(t, matches, `"total":1`)
			}
			part := strings.TrimPrefix(secret, "sk-")[:12]
			misses := call(member.Id, team.ID, "keys", fmt.Sprintf(`{"token":%q}`, part), 200)
			assert.Contains(t, misses, `"total":0`)
			model.DB = db
			assert.False(t, strings.Contains(diagnostics.String(), part), "credential material reached the SQL log")
			call(member.Id, other.ID, "action", read, 403)
			call(owner.Id, other.ID, "action", read, 403)
			require.NoError(t, exec(owner.Id, func(tx *gorm.DB, team *model.Team, m model.TeamMember) error {
				return team.CreateKey(tx, m, "historical", "member", "default", 0, model.TeamKeyPolicy{})
			}))
			var old model.TeamKey
			require.NoError(t, db.First(&old, "name = ?", "historical").Error)
			call(member.Id, team.ID, "action", fmt.Sprintf(`{"action":"read","ids":[%d]}`, old.ID), 403)
			list := call(member.Id, team.ID, "keys", "", 200)
			assert.Contains(t, list, "shared")
			assert.NotContains(t, list, "historical")
			assert.NotContains(t, list, "sk-tm_")
			assert.NotContains(t, list, key.Sealed)
			stamp := time.Now().Unix()
			for _, r := range []model.TeamUsage{{TeamID: team.ID, MemberID: 0, KeyID: key.ID, RequestID: "shared-call", Charge: 11, ModelName: "model-a", State: "settled", CreatedAt: stamp}, {TeamID: team.ID, MemberID: member.Id, RequestID: "member-call", Charge: 3, ModelName: "model-a", State: "settled", CreatedAt: stamp}, {TeamID: other.ID, MemberID: member.Id, RequestID: "other-call", Charge: 999, ModelName: "other-model", State: "settled", CreatedAt: stamp}} {
				require.NoError(t, db.Create(&r).Error)
			}
			for _, actor := range []int{owner.Id, admin.Id} {
				logs := call(actor, team.ID, "logs", "", 200)
				assert.Contains(t, logs, "shared-call")
				assert.Contains(t, logs, "member-call")
				assert.NotContains(t, logs, "other-call")
			}
			mine := call(member.Id, team.ID, "logs?scope=all", "", 200)
			assert.Contains(t, mine, "member-call")
			assert.NotContains(t, mine, "shared-call")
			assert.NotContains(t, call(admin.Id, team.ID, "logs?scope=self", "", 200), "member-call")
			assert.Contains(t, call(owner.Id, team.ID, "logs?request_id=shared-call&page_size=1", "", 200), `"total":1`)
			for _, r := range []string{"chart", "flow", "users"} {
				s := call(owner.Id, team.ID, r, "", 200)
				assert.Contains(t, s, "model-a")
				assert.NotContains(t, s, "other-model")
			}
			assert.Contains(t, call(owner.Id, team.ID, "stats", "", 200), `"quota":14`)
			assert.Contains(t, call(member.Id, team.ID, "stats", "", 200), `"quota":3`)
			call(owner.Id, team.ID, "tasks", "", 200)
			call(owner.Id, team.ID, "audit", "", 200)
			link := `{"action":"link"}`
			revoke := `{"action":"revoke"}`
			call(member.Id, team.ID, "invitations", link, 403)
			call(admin.Id, other.ID, "invitations", link, 403)
			var invitation struct{ Data struct{ Token string } }
			require.NoError(t, common.UnmarshalJsonStr(call(admin.Id, team.ID, "invitations", link, 200), &invitation))
			require.NotEmpty(t, invitation.Data.Token)
			call(member.Id, team.ID, "view/members", "", 403)
			call(member.Id, team.ID, "users", "", 403)
			call(member.Id, other.ID, "logs", "", 403)
			require.NoError(t, exec(owner.Id, func(tx *gorm.DB, team *model.Team, m model.TeamMember) error {
				if e := team.SetAdminPermission(tx, m, admin.Id, "restrict_members"); e != nil {
					return e
				}
				return team.SetAdminPermission(tx, m, admin.Id, "restrict_logs")
			}))
			call(admin.Id, team.ID, "view/members", "", 403)
			call(admin.Id, team.ID, "invitations", link, 403)
			call(admin.Id, team.ID, "invitations", revoke, 403)
			call(owner.Id, team.ID, "invitations", revoke, 200)
			// A fresh link must not reactivate the revoked one.
			call(owner.Id, team.ID, "invitations", link, 200)
			assert.ErrorIs(t, model.ApplyTeamLink(admin.Id, invitation.Data.Token), model.ErrTeamAccess)
			assert.NotContains(t, call(admin.Id, team.ID, "logs?scope=all", "", 200), "shared-call")
			call(admin.Id, team.ID, "users", "", 403)
			common.OptionMapRWMutex.Lock()
			common.OptionMap["SidebarModulesAdmin"] = `{"chat":{"enabled":false},"console":{"audit":false}}`
			common.OptionMapRWMutex.Unlock()
			call(owner.Id, team.ID, "audit", "", 403)
			call(owner.Id, team.ID, "view/audit", "", 403)
			call(owner.Id, team.ID, "view/playground", "", 403)
			call(owner.Id, team.ID, "action", playground, 403)
			call(owner.Id, team.ID, "action", read, 200)
			common.OptionMapRWMutex.Lock()
			delete(common.OptionMap, "SidebarModulesAdmin")
			common.OptionMapRWMutex.Unlock()
			require.NoError(t, exec(owner.Id, func(tx *gorm.DB, team *model.Team, m model.TeamMember) error {
				return team.UpdateMember(tx, m, member.Id, "remove")
			}))
			call(member.Id, team.ID, "action", read, 403)
			call(owner.Id, team.ID, "action", read, 200)
		})
	}
}
