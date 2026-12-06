package controller

import (
	"context"
	"errors"
	"maps"
	"math"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/console_setting"
	"github.com/QuantumNous/new-api/setting/ratio_setting"

	"github.com/gin-gonic/gin"
	"golang.org/x/sync/errgroup"
	"golang.org/x/sync/singleflight"
)

const (
	requestTimeout   = 30 * time.Second
	httpTimeout      = 10 * time.Second
	uptimeKeySuffix  = "_24"
	apiStatusPath    = "/api/status-page/"
	apiHeartbeatPath = "/api/status-page/heartbeat/"
	maxHeartbeats    = 60
	kumaClockSkew    = time.Minute
)

type Monitor struct {
	ID              int               `json:"id"`
	Name            string            `json:"name"`
	Uptime          float64           `json:"uptime"`
	UptimeAvailable bool              `json:"uptimeAvailable"`
	Status          int               `json:"status"`
	Group           string            `json:"group,omitempty"`
	Heartbeats      []UptimeHeartbeat `json:"heartbeats"`
}

type UptimeHeartbeat struct {
	Status int      `json:"status"`
	Time   string   `json:"time"`
	Ping   *float64 `json:"ping,omitempty"`
}

type kumaHeartbeat struct {
	Status *int     `json:"status"`
	Time   string   `json:"time"`
	Ping   *float64 `json:"ping"`
}

type BoundProbe struct {
	console_setting.ProbeBinding
	Status int `json:"status"`
}
type UptimeGroupResult struct {
	// Internal to the cached source. The public board exposes model probes only.
	groupMonitors map[int]Monitor
	listed        bool
	Probes        []BoundProbe        `json:"probes,omitempty"`
	CategoryName  string              `json:"categoryName"`
	PageTitle     string              `json:"pageTitle,omitempty"`
	Groups        []UptimePublicGroup `json:"groups"`
	Monitors      []Monitor           `json:"monitors"`
}

type UptimePublicGroup struct {
	ID       int       `json:"id"`
	Name     string    `json:"name"`
	Monitors []Monitor `json:"monitors"`
}

func getAndDecode(ctx context.Context, client *http.Client, url string, dest any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}

	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return errors.New("non-200 status")
	}

	return common.DecodeJson(resp.Body, dest)
}

// Public Kuma heartbeats are normally oldest first. Normalize timestamps before
// selecting the newest samples so reversed upstream lists cannot report an old
// outage as the current state. Unusable timestamps cannot establish recency.
func normalizeUptimeHeartbeats(heartbeats []kumaHeartbeat, latestAllowed time.Time) []UptimeHeartbeat {
	type timedHeartbeat struct {
		heartbeat UptimeHeartbeat
		timestamp time.Time
	}
	ordered := make([]timedHeartbeat, 0, len(heartbeats))
	for _, heartbeat := range heartbeats {
		var timestamp time.Time
		for _, layout := range [...]string{time.RFC3339Nano, "2006-01-02 15:04:05.999999999", "2006-01-02T15:04:05.999999999"} {
			parsed, err := time.Parse(layout, heartbeat.Time)
			if err == nil {
				timestamp = parsed
				break
			}
		}
		if timestamp.IsZero() || timestamp.After(latestAllowed) {
			continue
		}

		status := -1
		if heartbeat.Status != nil {
			status = *heartbeat.Status
		}
		ping := heartbeat.Ping
		if ping != nil && (math.IsNaN(*ping) || math.IsInf(*ping, 0) || *ping < 0) {
			ping = nil
		}
		ordered = append(ordered, timedHeartbeat{
			heartbeat: UptimeHeartbeat{
				Status: status,
				Time:   timestamp.UTC().Format(time.RFC3339Nano),
				Ping:   ping,
			},
			timestamp: timestamp,
		})
	}
	slices.SortStableFunc(ordered, func(a, b timedHeartbeat) int {
		return a.timestamp.Compare(b.timestamp)
	})
	ordered = ordered[max(0, len(ordered)-maxHeartbeats):]
	result := make([]UptimeHeartbeat, len(ordered))
	for i := range ordered {
		result[i] = ordered[i].heartbeat
	}
	return result
}

func fetchGroupData(ctx context.Context, client *http.Client, groupConfig map[string]any) UptimeGroupResult {
	url, _ := groupConfig["url"].(string)
	slug, _ := groupConfig["slug"].(string)
	categoryName, _ := groupConfig["categoryName"].(string)

	result := UptimeGroupResult{
		CategoryName: categoryName,
		Groups:       []UptimePublicGroup{},
		Monitors:     []Monitor{},
	}

	if url == "" || slug == "" {
		return result
	}

	baseURL := strings.TrimSuffix(url, "/")

	var statusData struct {
		Config struct {
			Title string `json:"title"`
		} `json:"config"`
		PublicGroupList []struct {
			ID          int    `json:"id"`
			Name        string `json:"name"`
			MonitorList []struct {
				Type string `json:"type"`
				ID   int    `json:"id"`
				Name string `json:"name"`
			} `json:"monitorList"`
		} `json:"publicGroupList"`
	}

	var heartbeatData struct {
		HeartbeatList map[string][]kumaHeartbeat `json:"heartbeatList"`
		UptimeList    map[string]*float64        `json:"uptimeList"`
	}

	g, gCtx := errgroup.WithContext(ctx)
	g.Go(func() error {
		return getAndDecode(gCtx, client, baseURL+apiStatusPath+slug, &statusData)
	})
	g.Go(func() error {
		return getAndDecode(gCtx, client, baseURL+apiHeartbeatPath+slug, &heartbeatData)
	})

	if g.Wait() != nil {
		return result
	}

	latestAllowed := time.Now().Add(kumaClockSkew)
	routingGroups := ratio_setting.GetGroupRatioCopy()
	result.listed = statusData.PublicGroupList != nil
	result.PageTitle = statusData.Config.Title
	for _, pg := range statusData.PublicGroupList {
		publicGroup := UptimePublicGroup{
			ID:       pg.ID,
			Name:     pg.Name,
			Monitors: make([]Monitor, 0, len(pg.MonitorList)),
		}

		for _, m := range pg.MonitorList {
			monitor := Monitor{
				ID:     m.ID,
				Name:   m.Name,
				Group:  pg.Name,
				Status: -1,
			}

			monitorID := strconv.Itoa(m.ID)

			if uptime := heartbeatData.UptimeList[monitorID+uptimeKeySuffix]; uptime != nil && !math.IsNaN(*uptime) && !math.IsInf(*uptime, 0) && *uptime >= 0 && *uptime <= 1 {
				monitor.Uptime = *uptime
				monitor.UptimeAvailable = true
			}

			monitor.Heartbeats = normalizeUptimeHeartbeats(heartbeatData.HeartbeatList[monitorID], latestAllowed)
			if len(monitor.Heartbeats) > 0 {
				monitor.Status = monitor.Heartbeats[len(monitor.Heartbeats)-1].Status
			}

			// A Kuma status-page section is not a health check. Keep the published
			// parent monitor's own ID/heartbeat, even on pages without type metadata.
			name := strings.TrimSpace(m.Name)
			_, routingName := routingGroups[name]
			if m.Type == "group" || (name != "" && (name == strings.TrimSpace(pg.Name) || routingName)) {
				if result.groupMonitors == nil {
					result.groupMonitors = make(map[int]Monitor)
				}
				result.groupMonitors[m.ID] = monitor
				continue
			}
			publicGroup.Monitors = append(publicGroup.Monitors, monitor)
			result.Monitors = append(result.Monitors, monitor)
		}
		if len(publicGroup.Monitors) > 0 || len(pg.MonitorList) == 0 {
			result.Groups = append(result.Groups, publicGroup)
		}
	}

	return result
}

// Share upstream reads between the public page and key drawers. Only current configured
// sources are requested. Authorization and publication are checked before every cache read.
var kumaCache = struct {
	sync.Mutex
	pages map[string]struct {
		result UptimeGroupResult
		until  time.Time
	}
	flight singleflight.Group
}{pages: make(map[string]struct {
	result UptimeGroupResult
	until  time.Time
})}

func readKumaPages(ctx context.Context, groups []map[string]any) []UptimeGroupResult {
	results := make([]UptimeGroupResult, len(groups))
	var wait sync.WaitGroup
	for i, group := range groups {
		wait.Go(func() {
			category, _ := group["categoryName"].(string)
			url, _ := group["url"].(string)
			slug, _ := group["slug"].(string)
			key := url + "\x00" + slug + "\x00" + category
			ch := kumaCache.flight.DoChan(key, func() (any, error) {
				now := time.Now()
				kumaCache.Lock()
				cached, ok := kumaCache.pages[key]
				if ok && now.Before(cached.until) {
					kumaCache.Unlock()
					return cached.result, nil
				}
				for k, v := range kumaCache.pages {
					if !now.Before(v.until) {
						delete(kumaCache.pages, k)
					}
				}
				kumaCache.Unlock()
				fetchCtx, cancel := context.WithTimeout(context.Background(), requestTimeout)
				defer cancel()
				result := fetchGroupData(fetchCtx, &http.Client{Timeout: httpTimeout}, group)
				kumaCache.Lock()
				kumaCache.pages[key] = struct {
					result UptimeGroupResult
					until  time.Time
				}{result, time.Now().Add(time.Minute)}
				kumaCache.Unlock()
				return result, nil
			})
			select {
			case <-ctx.Done():
				return
			case value := <-ch:
				results[i] = value.Val.(UptimeGroupResult)
			}
		})
	}
	wait.Wait()
	return results
}

func visibleKumaSources(signedIn bool) []map[string]any {
	return slices.DeleteFunc(console_setting.GetUptimeKumaGroups(), func(group map[string]any) bool {
		visibility, set := group["public"]
		if !set {
			// Older console sources have no publication flag. Keep their signed-in
			// audience without publishing them to visitors after an upgrade.
			return group == nil || !signedIn
		}
		published, _ := visibility.(bool)
		return !published
	})
}

func currentProbeStatus(m Monitor, now time.Time) (int, time.Time) {
	if len(m.Heartbeats) == 0 {
		return -1, time.Time{}
	}
	latest, err := time.Parse(time.RFC3339Nano, m.Heartbeats[len(m.Heartbeats)-1].Time)
	if err != nil || latest.After(now.Add(kumaClockSkew)) {
		return -1, time.Time{}
	}
	if now.Sub(latest) > 15*time.Minute {
		return -1, latest
	}
	return m.Status, latest
}

// Resolve only explicit IDs within this source. An old or absent sample is unknown, not down.
func boundProbeStates(source map[string]any, page UptimeGroupResult, now time.Time) []BoundProbe {
	bindings, err := console_setting.UptimeProbeBindings(source)
	if err != nil || len(bindings) == 0 {
		return nil
	}
	states := make(map[int]int, len(page.Monitors))
	for _, m := range page.Monitors {
		states[m.ID], _ = currentProbeStatus(m, now)
	}
	result := make([]BoundProbe, 0, len(bindings))
	for _, b := range bindings {
		if _, parent := page.groupMonitors[b.MonitorID]; parent {
			continue
		}
		status, ok := states[b.MonitorID]
		if !ok {
			status = -1
		}
		result = append(result, BoundProbe{b, status})
	}
	return result
}

func GetUptimeKumaStatus(c *gin.Context) {
	sources := visibleKumaSources(c.GetInt("id") > 0)
	results := readKumaPages(c.Request.Context(), sources)
	now := time.Now()
	for i := range results {
		page := &results[i]
		// The board shows the last reported check, even for infrequent monitors.
		// Freshness applies to the binding summary, not the history.
		page.Probes = boundProbeStates(sources[i], *page, now)
	}
	common.ApiSuccess(c, results)
}

type routingGroupReport struct {
	Groups    map[string]int               `json:"groups"` // Legacy freshness-based summary.
	Histories map[string][]UptimeHeartbeat `json:"histories"`
	Complete  bool                         `json:"complete"`
}

// Routing group names are case-sensitive identifiers, not translated descriptions.
func routingGroupHealth(pages []UptimeGroupResult, allowed map[string]string, now time.Time) routingGroupReport {
	report := routingGroupReport{
		Groups:    make(map[string]int),
		Histories: make(map[string][]UptimeHeartbeat),
		Complete:  true,
	}
	latest := make(map[string]time.Time)
	configured := ratio_setting.GetGroupRatioCopy()
	for _, page := range pages {
		report.Complete = report.Complete && page.listed
		// On equal timestamps, retain one real series in configured page order,
		// then monitor ID order. Never splice heartbeats from different probes.
		for _, id := range slices.Sorted(maps.Keys(page.groupMonitors)) {
			monitor := page.groupMonitors[id]
			name := strings.TrimSpace(monitor.Name)
			if _, ok := allowed[name]; !ok || name == common.AutoGroup {
				continue
			}
			if _, ok := configured[name]; !ok {
				continue
			}
			status, at := currentProbeStatus(monitor, now)
			// An infrequent monitor still has history even if its summary is stale.
			previous, exists := latest[name]
			if !exists || at.After(previous) {
				latest[name] = at
				report.Histories[name] = monitor.Heartbeats
				report.Groups[name] = status
			} else if at.Equal(previous) && report.Groups[name] != status {
				report.Groups[name] = -1
			}
		}
	}
	return report
}

func GetTokenGroupProbeStatus(c *gin.Context) {
	userGroup, err := getTokenRequestUserGroup(c)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	allowed := service.GetUserUsableGroups(userGroup)
	sources := visibleKumaSources(c.GetInt("id") > 0)
	pages := readKumaPages(c.Request.Context(), sources)
	now := time.Now()
	if c.Query("view") == "groups" {
		common.ApiSuccess(c, routingGroupHealth(pages, allowed, now))
		return
	}
	// Preserve the existing model-binding response for callers of the original view.
	result := make(map[string]map[string]int)
	for i, src := range sources {
		for _, b := range boundProbeStates(src, pages[i], now) {
			if _, ok := allowed[b.RoutingGroup]; !ok {
				continue
			}
			if result[b.RoutingGroup] == nil {
				result[b.RoutingGroup] = make(map[string]int)
			}
			result[b.RoutingGroup][b.Model] = b.Status
		}
	}
	common.ApiSuccess(c, result)
}
