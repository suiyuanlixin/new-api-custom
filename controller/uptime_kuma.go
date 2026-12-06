package controller

import (
	"context"
	"errors"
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
	Probes       []BoundProbe        `json:"probes,omitempty"`
	CategoryName string              `json:"categoryName"`
	PageTitle    string              `json:"pageTitle,omitempty"`
	Groups       []UptimePublicGroup `json:"groups"`
	Monitors     []Monitor           `json:"monitors"`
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
func normalizeUptimeHeartbeats(heartbeats []kumaHeartbeat) []UptimeHeartbeat {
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
		if timestamp.IsZero() {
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

			monitor.Heartbeats = normalizeUptimeHeartbeats(heartbeatData.HeartbeatList[monitorID])
			if len(monitor.Heartbeats) > 0 {
				monitor.Status = monitor.Heartbeats[len(monitor.Heartbeats)-1].Status
			}

			publicGroup.Monitors = append(publicGroup.Monitors, monitor)
			result.Monitors = append(result.Monitors, monitor)
		}
		result.Groups = append(result.Groups, publicGroup)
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

func currentProbeStatus(m Monitor, now time.Time) int {
	if len(m.Heartbeats) == 0 {
		return -1
	}
	latest, err := time.Parse(time.RFC3339Nano, m.Heartbeats[len(m.Heartbeats)-1].Time)
	if err != nil || latest.After(now.Add(time.Minute)) || now.Sub(latest) > 15*time.Minute {
		return -1
	}
	return m.Status
}

// Resolve only explicit IDs within this source. An old or absent sample is unknown, not down.
func boundProbeStates(source map[string]any, page UptimeGroupResult, now time.Time) []BoundProbe {
	bindings, err := console_setting.UptimeProbeBindings(source)
	if err != nil {
		return nil
	}
	states := make(map[int]int, len(page.Monitors))
	for _, m := range page.Monitors {
		states[m.ID] = currentProbeStatus(m, now)
	}
	result := make([]BoundProbe, 0, len(bindings))
	for _, b := range bindings {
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
		page.Probes = boundProbeStates(sources[i], *page, now)
		page.Monitors = slices.Clone(page.Monitors)
		page.Groups = slices.Clone(page.Groups)
		for j := range page.Monitors {
			m := &page.Monitors[j]
			m.Status = currentProbeStatus(*m, now)
		}
		for j := range page.Groups {
			g := &page.Groups[j]
			g.Monitors = slices.Clone(g.Monitors)
			for k := range g.Monitors {
				m := &g.Monitors[k]
				m.Status = currentProbeStatus(*m, now)
			}
		}
	}
	common.ApiSuccess(c, results)
}

func GetTokenGroupProbeStatus(c *gin.Context) {
	userGroup := c.GetString("team_group")
	var err error
	if userGroup == "" {
		userGroup, err = getTokenRequestUserGroup(c)
	}
	if err != nil {
		common.ApiError(c, err)
		return
	}
	allowed := service.GetUserUsableGroups(userGroup)
	sources := visibleKumaSources(c.GetInt("id") > 0)
	pages := readKumaPages(c.Request.Context(), sources)
	now := time.Now()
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
