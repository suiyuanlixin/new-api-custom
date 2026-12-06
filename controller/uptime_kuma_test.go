package controller

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"slices"
	"sync/atomic"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/console_setting"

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
	sources := publishedKumaSources()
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
