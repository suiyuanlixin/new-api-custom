package controller

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"slices"
	"sync/atomic"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/console_setting"
	"github.com/QuantumNous/new-api/setting/ratio_setting"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func fetchUptimeKumaFixture(t *testing.T, statusBody, heartbeatBody string) UptimeGroupResult {
	t.Helper()
	var requests atomic.Int32
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requests.Add(1)
		w.Header().Set("Content-Type", "application/json")
		var body string
		switch r.URL.Path {
		case "/api/status-page/public":
			body = statusBody
		case "/api/status-page/heartbeat/public":
			body = heartbeatBody
		default:
			http.NotFound(w, r)
			return
		}
		_, err := io.WriteString(w, body)
		assert.NoError(t, err)
	}))
	t.Cleanup(upstream.Close)
	result := fetchGroupData(context.Background(), upstream.Client(), map[string]any{
		"url": upstream.URL, "slug": "public", "categoryName": "Production",
	})
	assert.Equal(t, int32(2), requests.Load(), "history must use the existing two public API responses")
	return result
}

func TestUptimeKumaHeartbeatChronology(t *testing.T) {
	statusBody := `{"publicGroupList":[{"id":10,"name":"Core","monitorList":[{"id":1,"name":"Primary"}]}]}`
	ascending := []map[string]any{
		{"status": 0, "time": "2026-10-13T00:00:00Z"},
		{"status": 2, "time": "2026-10-13T08:01:00+08:00"},
		{"status": 1, "time": "2026-10-13 00:02:00.125"},
	}
	for _, order := range []string{"ascending", "descending"} {
		t.Run(order, func(t *testing.T) {
			heartbeats := slices.Clone(ascending)
			if order == "descending" {
				slices.Reverse(heartbeats)
			}
			body, err := common.Marshal(map[string]any{
				"heartbeatList": map[string]any{"1": heartbeats},
				"uptimeList":    map[string]float64{"1_24": 0.9876},
			})
			require.NoError(t, err)
			result := fetchUptimeKumaFixture(t, statusBody, string(body))
			require.Len(t, result.Monitors, 1)
			monitor := result.Monitors[0]
			assert.Equal(t, "Production", result.CategoryName)
			assert.Equal(t, 1, monitor.ID)
			assert.Equal(t, "Primary", monitor.Name)
			assert.Equal(t, "Core", monitor.Group)
			assert.Equal(t, 0.9876, monitor.Uptime)
			assert.True(t, monitor.UptimeAvailable)
			assert.Equal(t, 1, monitor.Status, "current status must come from the newest timestamp")
			assert.Equal(t, []UptimeHeartbeat{
				{Status: 0, Time: "2026-10-13T00:00:00Z"},
				{Status: 2, Time: "2026-10-13T00:01:00Z"},
				{Status: 1, Time: "2026-10-13T00:02:00.125Z"},
			}, monitor.Heartbeats)
		})
	}
}

func TestUptimeKumaPreservesPublicGroupHierarchy(t *testing.T) {
	statusBody := `{"config":{"title":"Kuma public page title"},"publicGroupList":[
		{"id":12,"name":"Same group name","monitorList":[{"id":2,"name":"Second"},{"id":1,"name":"First"}]},
		{"id":99,"name":"Empty group","monitorList":[]},
		{"id":10,"name":"Same group name","monitorList":[{"id":3,"name":"Third"}]}
	]}`
	heartbeatBody := `{"heartbeatList":{
		"1":[{"status":1,"time":"2026-10-13 00:00:00","ping":14}],
		"2":[{"status":0,"time":"2026-10-13 00:00:00"}],
		"3":[{"status":3,"time":"2026-10-13 00:00:00"}]
	},"uptimeList":{"1_24":1,"2_24":0.75,"3_24":0.9}}`
	result := fetchUptimeKumaFixture(t, statusBody, heartbeatBody)
	require.Len(t, result.Monitors, 3)
	assert.Equal(t, "Production", result.CategoryName, "the New API display category must not be replaced by Kuma's page title")
	assert.Equal(t, []int{2, 1, 3}, []int{result.Monitors[0].ID, result.Monitors[1].ID, result.Monitors[2].ID})
	assert.Equal(t, "Same group name", result.Monitors[0].Group)

	body, err := common.Marshal(result)
	require.NoError(t, err)
	var response struct {
		PageTitle string `json:"pageTitle"`
		Groups    []struct {
			ID       int       `json:"id"`
			Name     string    `json:"name"`
			Monitors []Monitor `json:"monitors"`
		} `json:"groups"`
	}
	require.NoError(t, common.Unmarshal(body, &response))
	assert.Equal(t, "Kuma public page title", response.PageTitle)
	require.Len(t, response.Groups, 3, "same-named and empty groups must remain separate")
	assert.Equal(t, 12, response.Groups[0].ID)
	assert.Equal(t, "Same group name", response.Groups[0].Name)
	assert.Equal(t, result.Monitors[:2], response.Groups[0].Monitors)
	assert.Equal(t, 99, response.Groups[1].ID)
	assert.Equal(t, "Empty group", response.Groups[1].Name)
	assert.Equal(t, []Monitor{}, response.Groups[1].Monitors, "empty monitor lists must serialize as []")
	assert.Equal(t, 10, response.Groups[2].ID)
	assert.Equal(t, "Same group name", response.Groups[2].Name)
	assert.Equal(t, result.Monitors[2:], response.Groups[2].Monitors)
}

func TestUptimeKumaEmptyStatusPageKeepsTitleAndArrays(t *testing.T) {
	result := fetchUptimeKumaFixture(t, `{"config":{"title":"Empty Kuma page"},"publicGroupList":[]}`, `{"heartbeatList":{},"uptimeList":{}}`)
	body, err := common.Marshal(result)
	require.NoError(t, err)
	assert.JSONEq(t, `{"categoryName":"Production","pageTitle":"Empty Kuma page","groups":[],"monitors":[]}`, string(body))
}

func TestUptimeKumaMissingMeasurementsAndPublicFields(t *testing.T) {
	statusBody := `{"publicGroupList":[{"name":"Core","monitorList":[
		{"id":1,"name":"Reported zero"},
		{"id":2,"name":"No measurements"},
		{"id":3,"name":"Invalid timestamp"},
		{"id":4,"name":"Missing status"},
		{"id":5,"name":"Missing timestamp"},
		{"id":6,"name":"Unknown status"}
	]}]}`
	heartbeatBody := `{"heartbeatList":{
		"1":[{"status":0,"time":"2026-10-13 00:00:00","ping":0,"msg":"private diagnostic","response":"private response"}],
		"3":[{"status":1,"time":"not-a-timestamp","ping":7}],
		"4":[{"time":"2026-10-13 00:00:00","ping":null}],
		"5":[{"status":1}],
		"6":[{"status":9,"time":"2026-10-13 00:00:00","ping":-1}],
		"999":[{"status":1,"time":"2026-10-13 00:00:00","ping":10}]
	},"uptimeList":{"1_24":0,"3_24":null,"4_24":2,"5_24":0.75,"6_24":1,"999_24":1}}`
	result := fetchUptimeKumaFixture(t, statusBody, heartbeatBody)
	require.Len(t, result.Monitors, 6, "heartbeat data must not reveal monitors absent from the public status page")
	assert.Equal(t, 0, result.Monitors[0].Status)
	assert.Zero(t, result.Monitors[0].Uptime)
	assert.True(t, result.Monitors[0].UptimeAvailable)
	require.Len(t, result.Monitors[0].Heartbeats, 1)
	require.NotNil(t, result.Monitors[0].Heartbeats[0].Ping)
	assert.Zero(t, *result.Monitors[0].Heartbeats[0].Ping)
	for _, index := range []int{1, 2, 4} {
		assert.Equal(t, -1, result.Monitors[index].Status)
		assert.Empty(t, result.Monitors[index].Heartbeats)
	}
	for _, index := range []int{1, 2, 3} {
		assert.False(t, result.Monitors[index].UptimeAvailable)
	}
	assert.True(t, result.Monitors[4].UptimeAvailable)
	assert.Equal(t, -1, result.Monitors[3].Status)
	require.Len(t, result.Monitors[3].Heartbeats, 1)
	assert.Nil(t, result.Monitors[3].Heartbeats[0].Ping)
	assert.Equal(t, 9, result.Monitors[5].Status)
	require.Len(t, result.Monitors[5].Heartbeats, 1)
	assert.Nil(t, result.Monitors[5].Heartbeats[0].Ping)

	body, err := common.Marshal(result)
	require.NoError(t, err)
	var response struct {
		Monitors []struct {
			Uptime          float64          `json:"uptime"`
			UptimeAvailable bool             `json:"uptimeAvailable"`
			Heartbeats      []map[string]any `json:"heartbeats"`
		} `json:"monitors"`
	}
	require.NoError(t, common.Unmarshal(body, &response))
	require.Len(t, response.Monitors, 6)
	reported := response.Monitors[0]
	assert.Zero(t, reported.Uptime)
	assert.True(t, reported.UptimeAvailable)
	require.Len(t, reported.Heartbeats, 1)
	assert.Equal(t, map[string]any{
		"status": float64(0), "time": "2026-10-13T00:00:00Z", "ping": float64(0),
	}, reported.Heartbeats[0], "only public status, normalized time, and optional ping may be serialized")
	assert.Equal(t, []map[string]any{}, response.Monitors[1].Heartbeats)
	require.Len(t, response.Monitors[3].Heartbeats, 1)
	assert.NotContains(t, response.Monitors[3].Heartbeats[0], "ping")
	assert.NotContains(t, string(body), "private diagnostic")
	assert.NotContains(t, string(body), "private response")
	assert.NotContains(t, string(body), "999")
}

func TestUptimeKumaKeepsNewestSixtyHeartbeats(t *testing.T) {
	statusBody := `{"publicGroupList":[{"name":"Core","monitorList":[{"id":1,"name":"Primary"}]}]}`
	start := time.Date(2026, time.October, 13, 0, 0, 0, 0, time.UTC)
	heartbeats := make([]map[string]any, 65)
	for i := range heartbeats {
		heartbeats[i] = map[string]any{
			"status": 0, "time": start.Add(time.Duration(i) * time.Minute).Format(time.RFC3339),
		}
	}
	heartbeats[64]["status"] = 1
	slices.Reverse(heartbeats)
	body, err := common.Marshal(map[string]any{
		"heartbeatList": map[string]any{"1": heartbeats},
		"uptimeList":    map[string]float64{"1_24": 0.8},
	})
	require.NoError(t, err)
	result := fetchUptimeKumaFixture(t, statusBody, string(body))
	require.Len(t, result.Monitors, 1)
	monitor := result.Monitors[0]
	require.Len(t, monitor.Heartbeats, 60)
	assert.Equal(t, "2026-10-13T00:05:00Z", monitor.Heartbeats[0].Time)
	assert.Equal(t, "2026-10-13T01:04:00Z", monitor.Heartbeats[59].Time)
	assert.Equal(t, 1, monitor.Status)
}

func TestUptimeKumaUpstreamFailuresReturnEmptyGroup(t *testing.T) {
	for _, testCase := range []struct {
		name       string
		failedPath string
		status     int
		body       string
	}{
		{name: "status unavailable", failedPath: "/api/status-page/public", status: http.StatusBadGateway, body: "unavailable"},
		{name: "heartbeats unavailable", failedPath: "/api/status-page/heartbeat/public", status: http.StatusBadGateway, body: "unavailable"},
		{name: "malformed heartbeats", failedPath: "/api/status-page/heartbeat/public", status: http.StatusOK, body: "{"},
	} {
		t.Run(testCase.name, func(t *testing.T) {
			upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.URL.Path == testCase.failedPath {
					w.WriteHeader(testCase.status)
					_, err := io.WriteString(w, testCase.body)
					assert.NoError(t, err)
					return
				}
				_, err := io.WriteString(w, `{"publicGroupList":[{"name":"Core","monitorList":[{"id":1,"name":"Primary"}]}],"heartbeatList":{},"uptimeList":{}}`)
				assert.NoError(t, err)
			}))
			t.Cleanup(upstream.Close)
			result := fetchGroupData(context.Background(), upstream.Client(), map[string]any{
				"url": upstream.URL, "slug": "public", "categoryName": "Unavailable group",
			})
			assert.Equal(t, "Unavailable group", result.CategoryName)
			assert.Empty(t, result.Monitors)
			body, err := common.Marshal(result)
			require.NoError(t, err)
			assert.JSONEq(t, `{"categoryName":"Unavailable group","groups":[],"monitors":[]}`, string(body))
		})
	}
}

func TestPublishedProbeBindings(t *testing.T) {
	config := console_setting.GetConsoleSetting()
	previous := config.UptimeKumaGroups
	t.Cleanup(func() { config.UptimeKumaGroups = previous })
	config.UptimeKumaGroups = `[{"categoryName":"private"},{"public":false},{"public":true,"bindings":[{"monitorId":3,"routingGroup":"east","model":"same"},{"monitorId":4,"routingGroup":"west","model":"same"},{"monitorId":5,"routingGroup":"west","model":"old"},{"monitorId":99,"routingGroup":"east","model":"missing"}]}]`
	sources := visibleKumaSources(false)
	require.Len(t, sources, 1)
	now := time.Date(2026, 12, 5, 7, 0, 0, 0, time.UTC)
	monitor := func(id, status int, delta time.Duration) Monitor {
		return Monitor{ID: id, Name: "same", Status: status, Heartbeats: []UptimeHeartbeat{{Time: now.Add(delta).Format(time.RFC3339Nano)}}}
	}
	page := UptimeGroupResult{Monitors: []Monitor{monitor(3, 0, 0), monitor(4, 1, -time.Minute), monitor(5, 1, -time.Hour), monitor(6, 0, 0)}}
	got := boundProbeStates(sources[0], page, now)
	require.Len(t, got, 4)
	assert.Equal(t, "east", got[0].RoutingGroup)
	assert.Equal(t, 0, got[0].Status)
	assert.Equal(t, "west", got[1].RoutingGroup)
	assert.Equal(t, 1, got[1].Status)
	assert.Equal(t, -1, got[2].Status)
	assert.Equal(t, -1, got[3].Status)
}

// The status board reports what Kuma last observed, not whether it is fresh enough
// to guide selection of a routing group when creating an API key.
func TestUptimeKumaLastReportAndBoundProbeFreshness(t *testing.T) {
	const lastCheck = "2020-01-01T12:00:00Z"
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/status-page/slow":
			_, _ = io.WriteString(w, `{"publicGroupList":[{"name":"Pool","monitorList":[{"id":1,"name":"Hourly up"},{"id":2,"name":"Hourly down"},{"id":3,"name":"No report"}]}]}`)
		case "/api/status-page/heartbeat/slow":
			_, _ = fmt.Fprintf(w, `{"heartbeatList":{"1":[{"status":1,"time":%[1]q}],"2":[{"status":0,"time":%[1]q},{"status":1,"time":"9999-01-01T12:00:00Z"}],"3":[{"status":1,"time":"invalid"}]},"uptimeList":{"3_24":1}}`, lastCheck)
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(upstream.Close)
	config := console_setting.GetConsoleSetting()
	previous := config.UptimeKumaGroups
	t.Cleanup(func() { config.UptimeKumaGroups = previous })
	config.UptimeKumaGroups = fmt.Sprintf(`[{"categoryName":"OpenAI","public":true,"url":%q,"slug":"slow","bindings":[{"monitorId":1,"routingGroup":"default","model":"hourly"}]}]`, upstream.URL)
	router := gin.New()
	router.GET("/api/uptime/status", GetUptimeKumaStatus)
	w := httptest.NewRecorder()
	router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/uptime/status", nil))
	require.Equal(t, http.StatusOK, w.Code)
	var response struct{ Data []UptimeGroupResult }
	require.NoError(t, common.Unmarshal(w.Body.Bytes(), &response))
	require.Len(t, response.Data, 1)
	page := response.Data[0]
	require.Len(t, page.Groups, 1)
	for _, monitors := range [][]Monitor{page.Monitors, page.Groups[0].Monitors} {
		require.Len(t, monitors, 3)
		assert.Equal(t, 1, monitors[0].Status)
		assert.Equal(t, 0, monitors[1].Status)
		assert.Equal(t, -1, monitors[2].Status, "a 24h uptime figure is not a heartbeat")
		require.Len(t, monitors[0].Heartbeats, 1)
		assert.Equal(t, lastCheck, monitors[0].Heartbeats[0].Time)
	}
	require.Len(t, page.Probes, 1)
	assert.Equal(t, -1, page.Probes[0].Status)
}

func TestUptimeKumaNamedRoutingGroupMonitors(t *testing.T) {
	config := console_setting.GetConsoleSetting()
	oldSources, oldUsable, oldRatios := config.UptimeKumaGroups, setting.UserUsableGroups2JSONString(), ratio_setting.GroupRatio2JSONString()
	t.Cleanup(func() {
		config.UptimeKumaGroups = oldSources
		require.NoError(t, setting.UpdateUserUsableGroupsByJSONString(oldUsable))
		require.NoError(t, ratio_setting.UpdateGroupRatioByJSONString(oldRatios))
	})
	require.NoError(t, setting.UpdateUserUsableGroupsByJSONString(`{"ChatGPT Azure":"","NoParent":"","Separate":""}`))
	require.NoError(t, ratio_setting.UpdateGroupRatioByJSONString(`{"Nvidia":1,"TeamOnly":1,"Separate":1,"ChatGPT Azure":1,"NoParent":1}`))
	now := time.Now().UTC().Truncate(time.Second)
	newest, old, oldest := now.Format(time.RFC3339), now.Add(-time.Hour).Format(time.RFC3339), now.Add(-2*time.Hour).Format(time.RFC3339)
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/status-page/public":
			_, _ = io.WriteString(w, `{"publicGroupList":[
				{"name":"Nvidia","monitorList":[{"id":10,"name":" Nvidia "},{"id":11,"name":"Nvidia-model","type":"http"}]},
				{"name":"NoParent","monitorList":[{"id":12,"name":"model-b"}]},
				{"name":"Aggregates","monitorList":[{"id":13,"name":"ChatGPT Azure","type":"group"},{"id":14,"name":"TeamOnly","type":"group"},{"id":15,"name":"Separate"},{"id":16,"name":"Native group with no routing key","type":"group"}]}
			]}`)
		case "/api/status-page/heartbeat/public":
			_, _ = fmt.Fprintf(w, `{"heartbeatList":{"10":[{"status":0,"time":%[1]q}],"11":[{"status":1,"time":%[1]q}],"12":[{"status":1,"time":%[1]q}],"13":[{"status":1,"time":%[2]q},{"status":0,"time":%[3]q,"ping":27}],"14":[{"status":3,"time":%[1]q}],"15":[]}}`, newest, old, oldest)
		case "/api/status-page/older":
			_, _ = io.WriteString(w, `{"publicGroupList":[{"name":"Nvidia","monitorList":[{"id":11,"name":"Nvidia"},{"id":13,"name":"ChatGPT Azure","type":"group"}]}]}`)
		case "/api/status-page/heartbeat/older":
			_, _ = fmt.Fprintf(w, `{"heartbeatList":{"11":[{"status":1,"time":%q}],"13":[{"status":3,"time":%q}]}}`, now.Add(-time.Minute).Format(time.RFC3339), oldest)
		case "/api/status-page/offline", "/api/status-page/heartbeat/offline":
			http.Error(w, "offline", http.StatusServiceUnavailable)
		default:
			t.Errorf("unexpected request to hidden source: %s", r.URL.Path)
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(upstream.Close)
	config.UptimeKumaGroups = fmt.Sprintf(`[
		{"categoryName":"Older","url":%[1]q,"slug":"older","public":true},
		{"categoryName":"Board","url":%[1]q,"slug":"public","public":true,"bindings":[{"monitorId":14,"routingGroup":"TeamOnly","model":"not-a-model"},{"monitorId":11,"routingGroup":"Nvidia","model":"model-a"}]},
		{"categoryName":"Private","url":%[1]q,"slug":"hidden","public":false}
	]`, upstream.URL)
	r := gin.New()
	r.Use(func(c *gin.Context) { c.Set("id", 1); c.Set("group", "Nvidia") })
	r.GET("/board", GetUptimeKumaStatus)
	r.GET("/personal", GetTokenGroupProbeStatus)
	r.GET("/team", func(c *gin.Context) { c.Set("team_group", "TeamOnly") }, GetTokenGroupProbeStatus)
	get := func(path string) string {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
		require.Equal(t, http.StatusOK, w.Code)
		return w.Body.String()
	}
	// The unbound Nvidia parent is down even though its bound child is up. A section title alone is not a monitor.
	// Both pages have old Azure checks. Keep the newest parent's whole series even though its summary is unknown.
	shared := fmt.Sprintf(`"ChatGPT Azure":[{"status":0,"time":%q,"ping":27},{"status":1,"time":%q}],"Separate":[]`, oldest, old)
	personal := fmt.Sprintf(`{"success":true,"message":"","data":{"groups":{"Nvidia":0,"ChatGPT Azure":-1,"Separate":-1},"histories":{"Nvidia":[{"status":0,"time":%q}],%s},"complete":true}}`, newest, shared)
	assert.JSONEq(t, personal, get("/personal?view=groups"))
	team := fmt.Sprintf(`{"success":true,"message":"","data":{"groups":{"TeamOnly":3,"ChatGPT Azure":-1,"Separate":-1},"histories":{"TeamOnly":[{"status":3,"time":%q}],%s},"complete":true}}`, newest, shared)
	assert.JSONEq(t, team, get("/team?view=groups"))
	var board struct{ Data []UptimeGroupResult }
	require.NoError(t, common.UnmarshalJsonStr(get("/board"), &board))
	require.Len(t, board.Data, 2)
	p := board.Data[1]
	require.Len(t, p.Monitors, 2)
	require.Len(t, p.Groups, 2)
	assert.Equal(t, "Nvidia-model", p.Monitors[0].Name)
	assert.Equal(t, "model-b", p.Monitors[1].Name)
	assert.Equal(t, p.Monitors[:1], p.Groups[0].Monitors)
	assert.Equal(t, p.Monitors[1:], p.Groups[1].Monitors)
	require.Len(t, p.Probes, 1)
	assert.Equal(t, "model-a", p.Probes[0].Model)
	assert.Empty(t, board.Data[0].Monitors)
	assert.Empty(t, board.Data[0].Groups)
	assert.JSONEq(t, personal, get("/personal?view=groups"), "reading the public board must not remove group probes from the shared cache")
	config.UptimeKumaGroups = fmt.Sprintf(`[{"categoryName":"Offline","url":%q,"slug":"offline","public":true}]`, upstream.URL)
	assert.JSONEq(t, `{"success":true,"message":"","data":{"groups":{},"histories":{},"complete":false}}`, get("/personal?view=groups"))
}

func TestUptimeKumaSourceVisibility(t *testing.T) {
	_, identity := setupSecurityEnrollmentTest(t)
	token, _, err := service.IssueAccessToken(identity)
	require.NoError(t, err)
	config := console_setting.GetConsoleSetting()
	previousGroups, previousEnabled := config.UptimeKumaGroups, config.UptimeKumaEnabled
	previousUsable := setting.UserUsableGroups2JSONString()
	common.OptionMapRWMutex.Lock()
	previousOptions := common.OptionMap
	common.OptionMap = map[string]string{"HeaderNavModules": `{"channelStatus":{"enabled":true,"requireAuth":false}}`}
	common.OptionMapRWMutex.Unlock()
	t.Cleanup(func() {
		config.UptimeKumaGroups, config.UptimeKumaEnabled = previousGroups, previousEnabled
		require.NoError(t, setting.UpdateUserUsableGroupsByJSONString(previousUsable))
		common.OptionMapRWMutex.Lock()
		common.OptionMap = previousOptions
		common.OptionMapRWMutex.Unlock()
	})
	config.UptimeKumaEnabled = true
	require.NoError(t, setting.UpdateUserUsableGroupsByJSONString("{}"))

	now := time.Now().UTC().Format(time.RFC3339Nano)
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/status-page/legacy", "/api/status-page/public":
			_, _ = io.WriteString(w, `{"publicGroupList":[{"name":"Core","monitorList":[{"id":1,"name":"Gateway"}]}]}`)
		case "/api/status-page/heartbeat/legacy", "/api/status-page/heartbeat/public":
			_, _ = fmt.Fprintf(w, `{"heartbeatList":{"1":[{"status":1,"time":%q}]}}`, now)
		default:
			t.Errorf("unexpected request for a hidden source: %s", r.URL.Path)
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(upstream.Close)
	config.UptimeKumaGroups = fmt.Sprintf(`[
		{"categoryName":"Legacy","url":%[1]q,"slug":"legacy","bindings":[{"monitorId":1,"routingGroup":"default","model":"legacy"},{"monitorId":1,"routingGroup":"unavailable","model":"excluded"}]},
		{"categoryName":"Hidden","url":%[1]q,"slug":"hidden","public":false,"bindings":[{"monitorId":1,"routingGroup":"default","model":"hidden"}]},
		{"categoryName":"Invalid","url":%[1]q,"slug":"invalid","public":null},
		{"categoryName":"Published","url":%[1]q,"slug":"public","public":true,"bindings":[{"monitorId":1,"routingGroup":"default","model":"public"}]}
	]`, upstream.URL)
	const statusPath = "/api/uptime/status"
	const keysPath = "/api/token/group-status"
	router := gin.New()
	gate := middleware.HeaderNavModuleAuth("channelStatus")
	router.GET(statusPath, gate, GetUptimeKumaStatus)
	router.GET(keysPath, middleware.UserAuth(), gate, GetTokenGroupProbeStatus)
	get := func(path, credential string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodGet, path, nil)
		if credential != "" {
			r.Header.Set("Authorization", "Bearer "+credential)
		}
		w := httptest.NewRecorder()
		router.ServeHTTP(w, r)
		return w
	}
	for _, tc := range []struct {
		credential string
		categories []string
	}{
		{token, []string{"Legacy", "Published"}},
		{"", []string{"Published"}}, // same warmed cache, no private data
	} {
		w := get(statusPath, tc.credential)
		require.Equal(t, http.StatusOK, w.Code)
		var response struct {
			Success bool
			Data    []UptimeGroupResult
		}
		require.NoError(t, common.Unmarshal(w.Body.Bytes(), &response))
		require.True(t, response.Success)
		require.Len(t, response.Data, len(tc.categories))
		for i, page := range response.Data {
			assert.Equal(t, tc.categories[i], page.CategoryName)
			require.Len(t, page.Monitors, 1)
			assert.Equal(t, "Gateway", page.Monitors[0].Name)
		}
	}
	keys := get(keysPath, token)
	require.Equal(t, http.StatusOK, keys.Code)
	assert.JSONEq(t, `{"success":true,"message":"","data":{"default":{"legacy":1,"public":1}}}`, keys.Body.String())

	common.OptionMapRWMutex.Lock()
	common.OptionMap["HeaderNavModules"] = `{"channelStatus":{"enabled":true,"requireAuth":true}}`
	common.OptionMapRWMutex.Unlock()
	assert.Equal(t, http.StatusUnauthorized, get(statusPath, "").Code)
	assert.Equal(t, http.StatusOK, get(statusPath, token).Code)
	for _, raw := range []string{`{"channelStatus":false}`, `{}`, "invalid"} {
		common.OptionMapRWMutex.Lock()
		common.OptionMap["HeaderNavModules"] = raw
		common.OptionMapRWMutex.Unlock()
		assert.Equal(t, http.StatusForbidden, get(statusPath, token).Code)
	}
	common.OptionMapRWMutex.Lock()
	common.OptionMap["HeaderNavModules"] = `{"channelStatus":{"enabled":true,"requireAuth":false}}`
	common.OptionMapRWMutex.Unlock()
	// Withdrawing a published source takes effect before its cached page expires.
	config.UptimeKumaGroups = fmt.Sprintf(`[{"categoryName":"Published","url":%q,"slug":"public","public":false}]`, upstream.URL)
	assert.JSONEq(t, `{"success":true,"message":"","data":[]}`, get(statusPath, token).Body.String())
	assert.JSONEq(t, `{"success":true,"message":"","data":[]}`, get(statusPath, "").Body.String())
	config.UptimeKumaEnabled = false
	assert.Equal(t, http.StatusForbidden, get(statusPath, token).Code)
}
