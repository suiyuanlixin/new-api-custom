package router

import (
	"bytes"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/service/authz"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

type ticketTestFile struct {
	name string
	data []byte
}
type ticketForm struct {
	title, body string
	files       []ticketTestFile
}

func ticketHTTP(t *testing.T, engine http.Handler, method, path, token string, input *ticketForm, want int) *httptest.ResponseRecorder {
	t.Helper()
	var payload bytes.Buffer
	req := httptest.NewRequest(method, "/api/tickets/"+path, nil)
	if input != nil {
		w := multipart.NewWriter(&payload)
		if input.title != "" {
			require.NoError(t, w.WriteField("title", input.title))
		}
		require.NoError(t, w.WriteField("body", input.body))
		for _, f := range input.files {
			p, err := w.CreateFormFile("images", f.name)
			require.NoError(t, err)
			_, err = p.Write(f.data)
			require.NoError(t, err)
		}
		require.NoError(t, w.Close())
		req = httptest.NewRequest(method, "/api/tickets/"+path, &payload)
		req.Header.Set("Content-Type", w.FormDataContentType())
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	r := httptest.NewRecorder()
	engine.ServeHTTP(r, req)
	require.Equal(t, want, r.Code, "%s %s: %.200s", method, path, r.Body.Bytes())
	return r
}
func ticketResponse[T any](t *testing.T, r *httptest.ResponseRecorder) T {
	t.Helper()
	var v struct {
		Success bool `json:"success"`
		Data    T    `json:"data"`
	}
	require.NoError(t, common.Unmarshal(r.Body.Bytes(), &v))
	require.True(t, v.Success)
	return v.Data
}

// Optional matrix targets must be newly created, empty, local disposable databases.
// The fixture does not delete any supplied database or its tables.
func TestSupportTickets(t *testing.T) {
	dbtype := common.DatabaseTypeSQLite
	var dialect gorm.Dialector = sqlite.Open(filepath.Join(t.TempDir(), "support.db") + "?_pragma=busy_timeout(10000)&_pragma=journal_mode(WAL)")
	if dsn := os.Getenv("TEST_TICKET_ISOLATED_DSN"); dsn != "" {
		require.Contains(t, dsn, "127.0.0.1:")
		require.Contains(t, dsn, "/ticket_it_workflow")
		if strings.HasPrefix(dsn, "postgres://") {
			dialect = postgres.Open(dsn)
			dbtype = common.DatabaseTypePostgreSQL
		} else {
			dialect = mysql.Open(dsn)
			dbtype = common.DatabaseTypeMySQL
		}
	}
	db, err := gorm.Open(dialect, &gorm.Config{})
	require.NoError(t, err)
	pool, err := db.DB()
	require.NoError(t, err)
	t.Cleanup(func() { assert.NoError(t, pool.Close()) })
	tables, err := db.Migrator().GetTables()
	require.NoError(t, err)
	require.Empty(t, tables, "refusing to use a non-empty database")
	oldDB, oldLog := model.DB, model.LOG_DB
	oldMain, oldLogType := common.MainDatabaseType(), common.LogDatabaseType()
	oldMaster, oldRedis := common.IsMasterNode, common.RedisEnabled
	model.DB, model.LOG_DB = db, db
	common.SetDatabaseTypes(dbtype, dbtype)
	common.IsMasterNode = true
	common.RedisEnabled = false
	t.Cleanup(func() {
		model.DB, model.LOG_DB = oldDB, oldLog
		common.SetDatabaseTypes(oldMain, oldLogType)
		common.IsMasterNode, common.RedisEnabled = oldMaster, oldRedis
	})
	require.NoError(t, db.AutoMigrate(&model.User{}, &model.UserSession{}, &model.UserAccessToken{}, &model.CasbinRule{}, &model.AuthzRole{}, &model.AuditLog{}, &model.SupportTicket{}, &model.SupportTicketMessage{}, &model.SupportTicketAttachment{}))
	require.NoError(t, authz.Init(db))
	versionSQL := "SELECT version()"
	if dbtype == common.DatabaseTypeSQLite {
		versionSQL = "SELECT sqlite_version()"
	}
	var version string
	require.NoError(t, db.Raw(versionSQL).Scan(&version).Error)
	t.Log(dbtype, version)
	accounts := map[string]string{}
	ids := map[string]int{}
	for _, actor := range []struct {
		name string
		role int
	}{{"owner", 1}, {"other", 1}, {"staff", 10}, {"root", 100}} {
		u := model.User{Username: actor.name, AffCode: actor.name, Status: common.UserStatusEnabled, Role: actor.role, Group: common.DefaultGroup, AuthVersion: 1}
		require.NoError(t, db.Create(&u).Error)
		session, err := service.CreateLoginSession(u.Id, "password", "127.0.0.1", "ticket-test")
		require.NoError(t, err)
		accounts[actor.name] = session.AccessToken
		ids[actor.name] = u.Id
	}
	engine := gin.New()
	SetApiRouter(engine)
	call := func(actor, method, path string, input *ticketForm, status int) *httptest.ResponseRecorder {
		t.Helper()
		return ticketHTTP(t, engine, method, path, accounts[actor], input, status)
	}
	little := image.NewRGBA(image.Rect(0, 0, 3, 2))
	little.Set(1, 1, color.White)
	var p, j bytes.Buffer
	require.NoError(t, png.Encode(&p, little))
	require.NoError(t, jpeg.Encode(&j, little, nil))
	const marker = "private-metadata-marker"
	shot := ticketTestFile{"report.png", append(bytes.Clone(p.Bytes()), marker...)}
	jpg := ticketTestFile{"report.jpg", j.Bytes()}
	call("", "GET", "self", nil, 401)
	ticket := ticketResponse[model.SupportTicket](t, call("owner", "POST", "self", &ticketForm{"Payment % issue", "first\nline", []ticketTestFile{shot}}, 200))
	mine := fmt.Sprintf("self/%d", ticket.ID)
	work := fmt.Sprintf("admin/%d", ticket.ID)
	// Multiple open tickets at zero balance are intentional.
	second := ticketResponse[model.SupportTicket](t, call("owner", "POST", "self", &ticketForm{title: "Another issue", body: "details"}, 200))
	other := ticketResponse[model.SupportTicket](t, call("other", "POST", "self", &ticketForm{title: "Unrelated", body: "private"}, 200))
	page := ticketResponse[struct {
		Total int
		Items []model.SupportTicket
	}](t, call("owner", "GET", "self", nil, 200))
	assert.Equal(t, 2, page.Total)
	require.Len(t, page.Items, 2)
	assert.Equal(t, second.ID, page.Items[0].ID)
	thread := ticketResponse[model.TicketThread](t, call("owner", "GET", mine, nil, 200))
	require.Len(t, thread.Messages, 1)
	require.Len(t, thread.Messages[0].Attachments, 1)
	assert.Equal(t, "first\nline", thread.Messages[0].Body)
	assert.Equal(t, model.TicketAwaitingStaff, thread.Ticket.Status)
	attachment := fmt.Sprintf("/attachments/%d", thread.Messages[0].Attachments[0].ID)
	img := call("owner", "GET", mine+attachment, nil, 200)
	assert.Equal(t, "image/png", img.Header().Get("Content-Type"))
	assert.Contains(t, img.Header().Get("Cache-Control"), "no-store")
	assert.NotContains(t, img.Body.String(), marker)
	_, err = png.Decode(img.Body)
	require.NoError(t, err)
	for _, path := range []string{mine, mine + attachment} {
		call("other", "GET", path, nil, 404)
		call("staff", "GET", path, nil, 404)
	}
	call("other", "GET", fmt.Sprintf("self/%d", other.ID)+attachment, nil, 404)
	call("owner", "GET", fmt.Sprintf("self/%d", second.ID)+attachment, nil, 404)
	// A missing/closed ticket is rejected before upload validation or image decoding.
	call("other", "POST", mine+"/replies", nil, 404)
	call("other", "POST", mine+"/replies", &ticketForm{body: "hidden"}, 404)
	call("other", "POST", mine+"/close", nil, 404)
	for _, actor := range []string{"owner", "staff"} {
		call(actor, "GET", "admin", nil, 403)
		call(actor, "GET", work+attachment, nil, 403)
		call(actor, "POST", work+"/replies", &ticketForm{body: "no"}, 403)
	}
	call("root", "GET", work+attachment, nil, 200)
	// A case-insensitive database collation must not turn an unknown action into a grant.
	otherAction := model.CasbinRule{Ptype: "p", V0: authz.UserSubject(ids["staff"]), V1: authz.ResourceTicket, V2: "MANAGE", V3: authz.EffectAllow}
	require.NoError(t, db.Create(&otherAction).Error)
	call("staff", "GET", work+attachment, nil, 403)
	require.NoError(t, db.Delete(&otherAction).Error)
	// A token scope cannot substitute for an account grant or a dashboard session.
	for _, scope := range []string{"ticket:manage", "profile:read"} {
		suffix, err := common.GenerateRandomCharsKey(43)
		require.NoError(t, err)
		raw := model.AccessTokenPrefix + suffix
		token := model.UserAccessToken{Name: scope, TokenHash: model.AccessTokenFingerprint(raw), TokenHint: model.AccessTokenHint(raw)}
		require.NoError(t, token.SetScopes([]string{scope}))
		require.NoError(t, model.CreateUserAccessToken(ids["staff"], &token, service.AccessTokenMaxPerUser))
		accounts[scope] = raw
	}
	call("ticket:manage", "GET", "self", nil, 403)
	call("ticket:manage", "GET", work+attachment, nil, 403)
	require.NoError(t, authz.SetUserPermissions(ids["staff"], authz.PermissionsMap{authz.ResourceTicket: {authz.ActionManage: true}}))
	call("profile:read", "GET", work+attachment, nil, 403)
	call("ticket:manage", "GET", work+attachment, nil, 200)
	for _, search := range []string{"%00", "%ff"} {
		call("staff", "GET", "admin?search="+search, nil, 400)
	}
	result := ticketResponse[struct{ Total int }](t, call("staff", "GET", "admin?search=%25&status=awaiting_staff", nil, 200))
	assert.Equal(t, 1, result.Total)
	result = ticketResponse[struct{ Total int }](t, call("staff", "GET", fmt.Sprintf("admin?search=%%23%d", ticket.ID), nil, 200))
	assert.Equal(t, 1, result.Total)
	call("staff", "POST", work+"/replies", &ticketForm{body: "support reply", files: []ticketTestFile{jpg}}, 200)
	thread = ticketResponse[model.TicketThread](t, call("owner", "GET", mine, nil, 200))
	require.Len(t, thread.Messages, 2)
	assert.True(t, thread.Messages[1].Staff)
	assert.Equal(t, model.TicketAwaitingUser, thread.Ticket.Status)
	require.Len(t, thread.Messages[1].Attachments, 1)
	call("owner", "POST", mine+"/replies", &ticketForm{files: []ticketTestFile{shot}}, 200)
	thread = ticketResponse[model.TicketThread](t, call("owner", "GET", mine, nil, 200))
	assert.Equal(t, model.TicketAwaitingStaff, thread.Ticket.Status)
	assert.Equal(t, 3, thread.Ticket.MessageCount)
	for _, input := range []ticketForm{{body: "   "}, {body: strings.Repeat("界", 5001)}, {files: []ticketTestFile{{"report.jpg", p.Bytes()}}}, {files: []ticketTestFile{{"report.png", []byte("not a PNG")}}}, {files: []ticketTestFile{{"report.png", bytes.Repeat([]byte{0}, (3<<20)+1)}}}, {files: []ticketTestFile{shot, shot, shot, shot}}} {
		call("owner", "POST", mine+"/replies", &input, 400)
	}
	// A small valid PNG can still be over the decoded pixel limit.
	var largePicture bytes.Buffer
	require.NoError(t, png.Encode(&largePicture, image.NewGray(image.Rect(0, 0, 4096, 3072))))
	call("owner", "POST", mine+"/replies", &ticketForm{files: []ticketTestFile{{"large.png", largePicture.Bytes()}}}, 400)
	call("owner", "POST", "self", &ticketForm{title: "  ", body: "details"}, 400)
	call("owner", "POST", "self", &ticketForm{title: "Needs a description", files: []ticketTestFile{shot}}, 400)
	// Commit a revocation without refreshing this node's enforcer (another node made the edit).
	require.NoError(t, db.Transaction(func(tx *gorm.DB) error {
		return authz.SetUserPermissionsInTx(tx, ids["staff"], authz.PermissionsMap{authz.ResourceTicket: {authz.ActionManage: false}})
	}))
	call("staff", "GET", work, nil, 403)
	call("ticket:manage", "GET", work+attachment, nil, 403)
	call("staff", "GET", work+attachment, nil, 403)
	call("staff", "POST", work+"/close", nil, 403)
	call("root", "POST", work+"/close", nil, 200)
	call("owner", "POST", mine+"/close", nil, 200)
	call("owner", "POST", mine+"/replies", nil, 409)
	call("owner", "POST", mine+"/replies", &ticketForm{body: "late"}, 409)
	call("root", "POST", work+"/replies", &ticketForm{body: "late"}, 409)
	thread = ticketResponse[model.TicketThread](t, call("owner", "GET", mine, nil, 200))
	assert.Equal(t, model.TicketClosed, thread.Ticket.Status)
	assert.Equal(t, 3, thread.Ticket.MessageCount)
	require.Len(t, thread.Messages, 3)
	call("owner", "GET", mine+attachment, nil, 200)
	var balance model.User
	require.NoError(t, db.First(&balance, ids["owner"]).Error)
	assert.Zero(t, balance.Quota)
	assert.Zero(t, balance.UsedQuota)
	// Concurrent requests serialize on one ticket. Either valid ordering must leave it closed.
	v := model.TicketViewer{UserID: ids["owner"]}
	start := make(chan struct{})
	var wg sync.WaitGroup
	var replyErr, closeErr error
	wg.Go(func() { <-start; replyErr = v.Reply(second.ID, &model.SupportTicketMessage{Body: "racing reply"}) })
	wg.Go(func() { <-start; closeErr = v.Close(second.ID) })
	close(start)
	wg.Wait()
	require.NoError(t, closeErr)
	require.True(t, replyErr == nil || errors.Is(replyErr, model.ErrTicketClosed), "%v", replyErr)
	final, err := v.Thread(second.ID, 0)
	require.NoError(t, err)
	assert.Equal(t, model.TicketClosed, final.Ticket.Status)
	assert.Equal(t, len(final.Messages), final.Ticket.MessageCount)
	require.ErrorIs(t, v.Reply(second.ID, &model.SupportTicketMessage{Body: "too late"}), model.ErrTicketClosed)
}
