package controller

import (
	"context"
	"errors"
	"math"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/console_setting"

	"github.com/gin-gonic/gin"
	"golang.org/x/sync/errgroup"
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

type UptimeGroupResult struct {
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

func GetUptimeKumaStatus(c *gin.Context) {
	groups := console_setting.GetUptimeKumaGroups()
	if len(groups) == 0 {
		c.JSON(http.StatusOK, gin.H{"success": true, "message": "", "data": []UptimeGroupResult{}})
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), requestTimeout)
	defer cancel()

	client := &http.Client{Timeout: httpTimeout}
	results := make([]UptimeGroupResult, len(groups))

	g, gCtx := errgroup.WithContext(ctx)
	for i, group := range groups {
		g.Go(func() error {
			results[i] = fetchGroupData(gCtx, client, group)
			return nil
		})
	}

	g.Wait()
	c.JSON(http.StatusOK, gin.H{"success": true, "message": "", "data": results})
}
