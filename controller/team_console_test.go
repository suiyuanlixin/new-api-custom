package controller

import (
	"bytes"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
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
			require.NoError(t, db.AutoMigrate(&model.User{}, &model.Team{}, &model.TeamMember{}, &model.TeamKey{}, &model.TeamKeyGrant{}, &model.TeamEvent{}, &model.TeamUsage{}, &model.TeamRequest{}, &model.TeamPeriod{}, &model.Task{}))
			owner := model.User{Username: "team-owner", AffCode: "owner", Status: common.UserStatusEnabled}
			member := model.User{Username: "team-member", AffCode: "member", Status: common.UserStatusEnabled, Role: common.RoleRootUser}
			admin := model.User{Username: "team-admin", AffCode: "admin", Status: common.UserStatusEnabled}
			for _, u := range []*model.User{&owner, &member, &admin} {
				require.NoError(t, db.Create(u).Error)
			}
			team, err := model.CreateTeam(owner.Id, model.TeamSettings{Name: "A"}, "UTC")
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
				case name == "settings":
					SaveTeamSettings(c)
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
			require.NoError(t, db.Model(&model.TeamMember{}).Where("team_id = ? AND user_id = ?", team.ID, member.Id).Updates(map[string]any{"available_quota": 31, "remark": "private-note"}).Error)
			mineOverview := call(member.Id, team.ID, "view/overview", "", 200)
			assert.Contains(t, mineOverview, `"my_available_quota":31`)
			assert.NotContains(t, mineOverview, "private-note")
			assert.Contains(t, call(admin.Id, team.ID, "view/overview", "", 200), `"my_available_quota":0`)
			assert.Contains(t, call(owner.Id, team.ID, "view/overview", "", 200), `"my_available_quota":null`)
			assert.Contains(t, call(owner.Id, team.ID, "view/members", "", 200), "private-note")
			call(member.Id, team.ID, "view/members", "", 403)
			// Old settings payloads cannot switch on member issuance again.
			call(owner.Id, team.ID, "settings", `{"name":"A","member_keys":true}`, 200)
			create := `{"action":"create","name":"restricted"}`
			for _, actor := range []int{member.Id, admin.Id} {
				call(actor, team.ID, "action", create, 403)
			}
			call(owner.Id, team.ID, "action", `{"action":"create","name":"private","kind":"member"}`, 400)
			call(owner.Id, team.ID, "action", fmt.Sprintf(`{"action":"create","name":"admin-only","allowed_user_ids":[%d]}`, admin.Id), 200)
			var private model.TeamKey
			require.NoError(t, db.First(&private, "team_id = ? AND name = ?", team.ID, "admin-only").Error)
			call(owner.Id, other.ID, "action", fmt.Sprintf(`{"action":"create","name":"cross-team","allowed_user_ids":[%d]}`, member.Id), 400)
			call(owner.Id, team.ID, "action", fmt.Sprintf(`{"action":"create","name":"duplicate","allowed_user_ids":[%d,%d]}`, member.Id, member.Id), 400)
			call(owner.Id, team.ID, "action", fmt.Sprintf(`{"action":"create","name":"restricted","allowed_user_ids":[%d,%d]}`, member.Id, admin.Id), 200)
			var key model.TeamKey
			require.NoError(t, db.First(&key, "team_id = ? AND name = ?", team.ID, "restricted").Error)
			read := fmt.Sprintf(`{"action":"read","ids":[%d]}`, key.ID)
			readSecret := func(actor int) string {
				var result struct{ Data map[int]string }
				require.NoError(t, common.UnmarshalJsonStr(call(actor, team.ID, "action", read, 200), &result))
				secret := result.Data[key.ID]
				require.True(t, strings.HasPrefix(secret, "sk-tm_"), "expected a team credential")
				return secret
			}
			ownerSecret, secret, adminSecret := readSecret(owner.Id), readSecret(member.Id), readSecret(admin.Id)
			require.True(t, secret != ownerSecret && secret != adminSecret && ownerSecret != adminSecret, "each member needs a distinct bearer")
			playground := fmt.Sprintf(`{"action":"playground","group":%q,"model":"model-a"}`, common.DefaultGroup)
			var play struct{ Data struct{ Key string } }
			require.NoError(t, common.UnmarshalJsonStr(call(member.Id, team.ID, "action", playground, 200), &play))
			assert.True(t, play.Data.Key == secret, "playground must use the authorized member's credential")
			update := fmt.Sprintf(`{"action":"update","name":"restricted","ids":[%d],"allowed_user_ids":[%d]}`, key.ID, admin.Id)
			for _, actor := range []int{member.Id, admin.Id} {
				call(actor, team.ID, "action", update, 403)
				for _, action := range []string{"enable", "disable", "delete"} {
					call(actor, team.ID, "action", fmt.Sprintf(`{"action":%q,"ids":[%d]}`, action, key.ID), 403)
				}
			}
			mixed := call(member.Id, team.ID, "action", fmt.Sprintf(`{"action":"read","ids":[%d,%d]}`, key.ID, private.ID), 403)
			assert.False(t, strings.Contains(mixed, "sk-tm_"), "a mixed request must not disclose any credentials")
			// Inspect diagnostics in memory only. A failed assertion must never print a credential.
			var diagnostics bytes.Buffer
			model.DB = db.Session(&gorm.Session{Logger: logger.New(log.New(&diagnostics, "", 0), logger.Config{LogLevel: logger.Info})})
			var grant model.TeamKeyGrant
			require.NoError(t, db.First(&grant, "key_id = ? AND user_id = ?", key.ID, member.Id).Error)
			for _, term := range []string{secret, grant.Masked} {
				matches := call(member.Id, team.ID, "keys", fmt.Sprintf(`{"token":%q}`, term), 200)
				assert.Contains(t, matches, `"total":1`)
			}
			part := strings.TrimPrefix(secret, "sk-")[:12]
			for _, miss := range []string{part, ownerSecret, adminSecret} {
				assert.Contains(t, call(member.Id, team.ID, "keys", fmt.Sprintf(`{"token":%q}`, miss), 200), `"total":0`)
			}
			model.DB = db
			assert.False(t, strings.Contains(diagnostics.String(), part), "credential material reached the SQL log")
			call(member.Id, other.ID, "action", read, 403)
			call(owner.Id, other.ID, "action", read, 403)
			list := call(member.Id, team.ID, "keys", "", 200)
			assert.Contains(t, list, "restricted")
			assert.NotContains(t, list, private.Name)
			assert.NotContains(t, list, "allowed_user_ids")
			assert.NotContains(t, list, "sk-tm_")
			assert.NotContains(t, list, key.Sealed)
			call(owner.Id, team.ID, "action", update, 200)
			call(member.Id, team.ID, "action", read, 403)
			call(member.Id, team.ID, "action", playground, 403)
			assert.Contains(t, call(member.Id, team.ID, "keys", `{"keyword":"restricted"}`, 200), `"total":0`)
			assert.NotContains(t, call(member.Id, team.ID, "view/keys", "", 200), "restricted")
			assert.True(t, readSecret(admin.Id) == adminSecret, "retained grants keep the same credential")
			assert.True(t, readSecret(owner.Id) == ownerSecret, "editing grants does not rotate the owner's key")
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

func TestTeamMemberVerification(t *testing.T) {
	owner, identity := setupSecurityEnrollmentTest(t)
	db := model.DB
	require.NoError(t, db.AutoMigrate(&model.Team{}, &model.TeamMember{}, &model.TeamEvent{}, &model.TeamRequest{}, &model.TeamKeyGrant{}))
	team, err := model.CreateTeam(owner.Id, model.TeamSettings{Name: "review"}, "UTC")
	require.NoError(t, err)
	target := model.TeamMember{TeamID: team.ID, UserID: owner.Id + 1, Role: model.TeamMemberRole, AvailableQuota: 15}
	require.NoError(t, db.Create(&target).Error)
	edit := model.TeamMemberEdit{Generation: target.Generation, Revision: target.Revision, Nickname: "Runner", Remark: "internal only", AvailableQuota: new(0)}
	op := service.TeamOperationContext{TeamID: team.ID, TargetID: target.UserID, Action: "edit_member", Edit: &edit}
	request := func(input any, proof string, teamID int, status int) string {
		t.Helper()
		data, err := common.Marshal(input)
		require.NoError(t, err)
		response := securityEnrollmentRequest(http.MethodPatch, "/", string(data), proof, identity, func(c *gin.Context) {
			c.Params = gin.Params{{Key: "teamId", Value: strconv.Itoa(teamID)}, {Key: "memberId", Value: strconv.Itoa(target.UserID)}}
			ManageTeamMember(c)
		})
		require.Equal(t, status, response.Code, response.Body.String())
		return response.Body.String()
	}
	proofFor := func(op service.TeamOperationContext) string {
		t.Helper()
		raw, err := common.Marshal(op)
		require.NoError(t, err)
		return issueSecurityEnrollmentProof(t, identity, service.VerificationOperation{Scope: service.VerificationScopeTeamOperation, Context: raw}, service.VerificationMethodPassword)
	}
	body := gin.H{"action": "edit_member", "edit": edit}
	assert.Contains(t, request(body, "", team.ID, 403), "SECURITY_PROOF_REQUIRED")
	proof := proofFor(op)
	changed := edit
	changed.AvailableQuota = new(50)
	assert.Contains(t, request(gin.H{"action": "edit_member", "edit": changed}, proof, team.ID, 403), "SECURITY_PROOF_CONTEXT_MISMATCH")
	assert.Contains(t, request(body, proof, team.ID+1, 403), "SECURITY_PROOF_CONTEXT_MISMATCH")
	assert.Contains(t, request(gin.H{"action": "disable", "generation": target.Generation}, proof, team.ID, 403), "SECURITY_PROOF_CONTEXT_MISMATCH")
	assert.Contains(t, request(body, proof, team.ID, 200), `"success":true`)
	assert.Contains(t, request(body, proof, team.ID, 403), "SECURITY_PROOF_CONSUMED")
	assert.Contains(t, request(body, proofFor(op), team.ID, 409), model.ErrTeamMemberChanged.Key)
	for _, invalid := range []any{gin.H{"generation": target.Generation, "nickname": "x", "remark": "x"}, gin.H{"generation": target.Generation, "revision": 0, "nickname": "x", "remark": "", "available_quota": nil}, gin.H{"generation": target.Generation, "revision": 0, "nickname": "x", "remark": "", "role": "owner"}} {
		request(gin.H{"action": "edit_member", "edit": invalid}, "", team.ID, 400)
	}
	for _, action := range []gin.H{{"action": "disable"}, {"action": "enable"}, {"role": "remove"}} {
		request(action, "", team.ID, 400)
		action["generation"] = target.Generation
		assert.Contains(t, request(action, "", team.ID, 403), "SECURITY_PROOF_REQUIRED")
	}
	require.NoError(t, db.First(&target, "team_id=? AND user_id=?", team.ID, target.UserID).Error)
	assert.Zero(t, target.AvailableQuota)
	assert.Equal(t, "Runner", target.Nickname)
	assert.False(t, target.Disabled)

	remove := service.TeamOperationContext{TeamID: team.ID, TargetID: target.UserID, Action: "remove", Generation: target.Generation}
	oldProof := proofFor(remove)
	require.NoError(t, db.Delete(&target).Error)
	rejoined := model.TeamMember{TeamID: team.ID, UserID: target.UserID, Role: model.TeamMemberRole}
	require.NoError(t, db.Create(&rejoined).Error)
	require.NotEqual(t, target.Generation, rejoined.Generation)
	assert.Contains(t, request(gin.H{"role": "remove", "generation": rejoined.Generation}, oldProof, team.ID, 403), "SECURITY_PROOF_CONTEXT_MISMATCH")
	assert.Contains(t, request(gin.H{"role": "remove", "generation": target.Generation}, oldProof, team.ID, 409), model.ErrTeamMemberChanged.Key)
	require.NoError(t, db.First(&rejoined).Error)
	remove.Generation = rejoined.Generation
	assert.Contains(t, request(gin.H{"role": "remove", "generation": rejoined.Generation}, proofFor(remove), team.ID, 200), `"success":true`)
}

func TestTeamDissolution(t *testing.T) {
	for _, engine := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(engine, func(t *testing.T) {
			dsn := os.Getenv("TEAM_TEST_" + engine)
			if engine != "sqlite" && dsn == "" {
				t.Skip("requires disposable local database")
			}
			t.Setenv("TEST_SECURITY_DIALECT", engine)
			t.Setenv("TEST_"+strings.ToUpper(engine)+"_DSN", dsn)
			owner, identity := setupSecurityEnrollmentTest(t)
			db := model.DB
			previous := common.TeamWorkspacesEnabled
			common.TeamWorkspacesEnabled = true
			t.Cleanup(func() { common.TeamWorkspacesEnabled = previous })
			require.NoError(t, db.AutoMigrate(&model.Team{}, &model.TeamMember{}, &model.TeamRequest{}, &model.TeamEvent{}, &model.TeamKey{}, &model.TeamKeyGrant{}, &model.TeamUsage{}, &model.TeamEntry{}, &model.TopUp{}))
			access, _, err := service.IssueAccessToken(identity)
			require.NoError(t, err)
			adminPassword, err := common.Password2Hash("admin-password")
			require.NoError(t, err)
			admin := model.User{Username: "admin", AffCode: "admin", Password: adminPassword, Role: common.RoleRootUser, Status: common.UserStatusEnabled}
			require.NoError(t, db.Create(&admin).Error)
			adminSession, err := service.CreateLoginSession(admin.Id, "password", "127.0.0.1", "dissolution-test")
			require.NoError(t, err)
			require.NoError(t, db.Model(owner).UpdateColumn("quota", 37).Error)
			team, err := model.CreateTeam(owner.Id, model.TeamSettings{Name: "Studio"}, "UTC")
			require.NoError(t, err)
			require.NoError(t, db.Create(&model.TeamMember{TeamID: team.ID, UserID: admin.Id, Role: model.TeamAdmin}).Error)
			amount := 73
			require.NoError(t, db.Model(team).Updates(map[string]any{"balance": amount, "link_hash": "old-invite", "link_expiry": time.Now().Add(time.Hour).Unix(), "next_owner_id": admin.Id, "transfer_until": time.Now().Add(time.Hour).Unix()}).Error)
			invite := model.TeamRequest{TeamID: team.ID, UserID: owner.Id + admin.Id + 1, Kind: "invite"}
			require.NoError(t, db.Create(&invite).Error)
			key := model.TeamKey{TeamID: team.ID, HolderID: owner.Id, Enabled: true, TeamKeySecret: model.TeamKeySecret{Digest: "fixture-key"}}
			require.NoError(t, db.Create(&key).Error)

			router := gin.New()
			router.POST("/api/verify", middleware.UserAuth(), UniversalVerify)
			router.POST("/api/teams/:teamId/owner-actions", middleware.UserAuth(), TeamBrowserSession, TeamOwnerAction)
			router.GET("/api/teams/transfers", middleware.UserAuth(), TeamBrowserSession, PersonalTeamTransfers)
			request := func(t *testing.T, method, path string, body any, accessToken, proof string, status int) string {
				t.Helper()
				payload, err := common.Marshal(body)
				require.NoError(t, err)
				req := httptest.NewRequest(method, path, bytes.NewReader(payload))
				req.Header.Set("Content-Type", "application/json")
				req.Header.Set("Authorization", "Bearer "+accessToken)
				req.Header.Set("X-Security-Proof", proof)
				w := httptest.NewRecorder()
				router.ServeHTTP(w, req)
				require.Equal(t, status, w.Code, w.Body.String())
				return w.Body.String()
			}
			path := fmt.Sprintf("/api/teams/%d/owner-actions", team.ID)
			op := service.TeamOperationContext{TeamID: team.ID, Action: "dissolve", ConfirmedName: team.Name, ConfirmedBalance: &amount}
			verify := func(t *testing.T, op service.TeamOperationContext, token, password string) string {
				t.Helper()
				body := request(t, http.MethodPost, "/api/verify", gin.H{"scope": service.VerificationScopeTeamOperation, "context": op, "method": "password", "password": password}, token, "", http.StatusOK)
				var reply struct{ Data service.SecurityProof }
				require.NoError(t, common.UnmarshalJsonStr(body, &reply))
				require.NotEmpty(t, reply.Data.ProofToken, body)
				return reply.Data.ProofToken
			}
			proofFor := func(t *testing.T, op service.TeamOperationContext) string {
				t.Helper()
				return verify(t, op, access, "enrollment-password")
			}
			assertActive := func(t *testing.T, quota int) {
				t.Helper()
				var current model.Team
				require.NoError(t, db.First(&current, team.ID).Error)
				assert.Zero(t, current.DissolvedAt)
				assert.Equal(t, amount, current.Balance)
				assert.Equal(t, team.LinkHash, current.LinkHash)
				require.NoError(t, db.First(&key, key.ID).Error)
				assert.True(t, key.Enabled)
				require.NoError(t, db.First(&model.TeamRequest{}, invite.ID).Error)
				personal, err := model.GetUserQuota(owner.Id, true)
				require.NoError(t, err)
				assert.Equal(t, quota, personal)
				assert.Contains(t, request(t, http.MethodGet, "/api/teams/transfers", nil, access, "", http.StatusOK), `"data":[]`)
			}

			t.Run("verification required and bound to action details", func(t *testing.T) {
				assert.Contains(t, request(t, http.MethodPost, path, op, access, "", http.StatusForbidden), "SECURITY_PROOF_REQUIRED")
				for _, invalid := range []service.TeamOperationContext{
					{TeamID: team.ID, Action: "dissolve", ConfirmedName: team.Name},
					{TeamID: team.ID, Action: "dissolve", ConfirmedName: team.Name, ConfirmedBalance: new(-1)},
				} {
					body := request(t, http.MethodPost, "/api/verify", gin.H{"scope": service.VerificationScopeTeamOperation, "context": invalid, "method": "password", "password": "enrollment-password"}, access, "", http.StatusBadRequest)
					assert.Contains(t, body, "SECURITY_CONTEXT_INVALID")
				}
				wrong := request(t, http.MethodPost, "/api/verify", gin.H{"scope": service.VerificationScopeTeamOperation, "context": op, "method": "password", "password": "wrong-password"}, access, "", http.StatusOK)
				assert.Contains(t, wrong, "SECURITY_VERIFICATION_FAILED")
				proof := proofFor(t, op)
				for _, changed := range []service.TeamOperationContext{
					{TeamID: team.ID, Action: "dissolve", ConfirmedName: "studio", ConfirmedBalance: &amount},
					{TeamID: team.ID, Action: "dissolve", ConfirmedName: team.Name, ConfirmedBalance: new(0)},
				} {
					assert.Contains(t, request(t, http.MethodPost, path, changed, access, proof, http.StatusForbidden), "SECURITY_PROOF_CONTEXT_MISMATCH")
				}
				assert.Contains(t, request(t, http.MethodPost, path, op, adminSession.AccessToken, proof, http.StatusForbidden), "SECURITY_PROOF_INVALID")
				require.NoError(t, db.Model(&model.AuthFlow{}).Where("purpose = ? AND session_id = ? AND consumed_at IS NULL", model.AuthFlowPurposeSecurityProof, identity.SessionID).Update("expires_at", time.Now().Add(-time.Minute)).Error)
				assert.Contains(t, request(t, http.MethodPost, path, op, access, proof, http.StatusForbidden), "SECURITY_PROOF_EXPIRED")
				// Even an independently verified site root who is a team admin cannot dissolve it.
				proof = verify(t, op, adminSession.AccessToken, "admin-password")
				assert.Contains(t, request(t, http.MethodPost, path, op, adminSession.AccessToken, proof, http.StatusForbidden), model.ErrTeamAccess.Error())
				assertActive(t, 37)
			})
			t.Run("stale confirmation", func(t *testing.T) {
				stale := op
				stale.ConfirmedBalance = new(74)
				proof := proofFor(t, stale)
				assert.Contains(t, request(t, http.MethodPost, path, stale, access, proof, http.StatusConflict), model.ErrTeamDissolutionChanged.Key)
				assert.Contains(t, request(t, http.MethodPost, path, stale, access, proof, http.StatusForbidden), "SECURITY_PROOF_CONSUMED")
				assertActive(t, 37)
			})
			t.Run("pending settlement", func(t *testing.T) {
				order := model.TopUp{TeamID: team.ID, UserId: owner.Id, TradeNo: "pending-payment", Status: common.TopUpStatusPending}
				require.NoError(t, order.Insert())
				assert.Contains(t, request(t, http.MethodPost, path, op, access, proofFor(t, op), http.StatusConflict), model.ErrTeamDissolutionPendingPayments.Key)
				require.NoError(t, db.Model(&order).Update("status", common.TopUpStatusFailed).Error)
				usage := model.TeamUsage{TeamID: team.ID, RequestID: "pending-request", State: "reserved"}
				require.NoError(t, db.Create(&usage).Error)
				assert.Contains(t, request(t, http.MethodPost, path, op, access, proofFor(t, op), http.StatusConflict), model.ErrTeamDissolutionPendingUsage.Key)
				require.NoError(t, db.Model(&usage).Update("state", "settled").Error)
				assertActive(t, 37)
			})
			t.Run("personal wallet ceiling", func(t *testing.T) {
				require.NoError(t, db.Model(owner).UpdateColumn("quota", common.MaxWalletQuota-amount+1).Error)
				assert.Contains(t, request(t, http.MethodPost, path, op, access, proofFor(t, op), http.StatusConflict), model.ErrWalletQuotaLimitExceeded.Error())
				assertActive(t, common.MaxWalletQuota-amount+1)
				require.NoError(t, db.Model(owner).UpdateColumn("quota", 37).Error)
			})
			t.Run("rolls back credit if closing the team fails", func(t *testing.T) {
				const callback = "test:reject_team_event"
				require.NoError(t, db.Callback().Create().Before("gorm:create").Register(callback, func(tx *gorm.DB) {
					if tx.Statement.Table == "team_events" {
						_ = tx.AddError(errors.New("failed to write audit event"))
					}
				}))
				t.Cleanup(func() { assert.NoError(t, db.Callback().Create().Remove(callback)) })
				request(t, http.MethodPost, path, op, access, proofFor(t, op), http.StatusInternalServerError)
				assertActive(t, 37)
			})
			t.Run("returns balance and closes access once", func(t *testing.T) {
				proof := proofFor(t, op)
				request(t, http.MethodPost, path, op, access, proof, http.StatusOK)
				assert.Contains(t, request(t, http.MethodPost, path, op, access, proof, http.StatusForbidden), "SECURITY_PROOF_CONSUMED")
				request(t, http.MethodPost, path, op, access, proofFor(t, op), http.StatusForbidden)
				var closed model.Team
				require.NoError(t, db.First(&closed, team.ID).Error)
				assert.NotZero(t, closed.DissolvedAt)
				assert.Zero(t, closed.Balance)
				assert.Empty(t, closed.LinkHash)
				assert.Zero(t, closed.NextOwnerID)
				require.NoError(t, db.First(&key, key.ID).Error)
				assert.False(t, key.Enabled)
				assert.ErrorIs(t, db.First(&model.TeamRequest{}, invite.ID).Error, gorm.ErrRecordNotFound)
				personal, err := model.GetUserQuota(owner.Id, true)
				require.NoError(t, err)
				assert.Equal(t, 37+amount, personal)
				history := request(t, http.MethodGet, "/api/teams/transfers", nil, access, "", http.StatusOK)
				var transfers struct{ Data []model.TeamEntry }
				require.NoError(t, common.UnmarshalJsonStr(history, &transfers))
				require.Len(t, transfers.Data, 1)
				assert.Equal(t, team.ID, transfers.Data[0].TeamID)
				assert.Equal(t, -amount, transfers.Data[0].Amount)
				assert.Equal(t, "withdraw", transfers.Data[0].Kind)
				assert.Contains(t, request(t, http.MethodGet, "/api/teams/transfers", nil, adminSession.AccessToken, "", http.StatusOK), `"data":[]`)
			})
			t.Run("empty wallet does not create a transfer", func(t *testing.T) {
				empty, err := model.CreateTeam(owner.Id, model.TeamSettings{Name: "Empty"}, "UTC")
				require.NoError(t, err)
				op := service.TeamOperationContext{TeamID: empty.ID, Action: "dissolve", ConfirmedName: empty.Name, ConfirmedBalance: new(0)}
				request(t, http.MethodPost, fmt.Sprintf("/api/teams/%d/owner-actions", empty.ID), op, access, proofFor(t, op), http.StatusOK)
				require.NoError(t, db.First(empty, empty.ID).Error)
				assert.NotZero(t, empty.DissolvedAt)
				var entries int64
				require.NoError(t, db.Model(&model.TeamEntry{}).Where("team_id = ?", empty.ID).Count(&entries).Error)
				assert.Zero(t, entries)
			})
		})
	}
}
