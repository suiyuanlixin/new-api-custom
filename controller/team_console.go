package controller

import (
	"crypto/sha256"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// An omitted module inherits the site default (enabled), but an explicitly disabled
// section takes precedence. A malformed non-empty configuration fails closed.
func teamModuleEnabled(section, module string) bool {
	common.OptionMapRWMutex.RLock()
	raw := common.OptionMap["SidebarModulesAdmin"]
	common.OptionMapRWMutex.RUnlock()
	if strings.TrimSpace(raw) == "" {
		return true
	}
	var config map[string]map[string]bool
	if common.UnmarshalJsonStr(raw, &config) != nil {
		return false
	}
	for _, key := range []string{"enabled", module} {
		if enabled, present := config[section][key]; present && !enabled {
			return false
		}
	}
	return true
}

// Each read starts from current membership and team-owned records in the primary DB.
// Site roles and the personal log database are deliberately not used here.
func TeamConsoleData(c *gin.Context) {
	teamConsoleData(c, c.Param("resource"))
}

func SearchTeamConsoleKeys(c *gin.Context) { teamConsoleData(c, "keys") }

func teamConsoleData(c *gin.Context, resource string) {
	id, _ := strconv.Atoi(c.Param("teamId"))
	actor := c.GetInt("id")
	page := common.GetPageQuery(c)
	if page.Page < 1 || page.Page > 10000000 || page.PageSize < 1 {
		teamReply(c, nil, model.ErrTeamInput)
		return
	}
	var data any
	err := model.TeamMutation(id, actor, nil, func(tx *gorm.DB, t *model.Team, m model.TeamMember) error {
		var err error
		switch resource {
		case "keys":
			data = page
			return teamConsoleKeys(c, tx, t, m, page)
		case "audit":
			data = page
			return teamConsoleAudit(c, tx, m, page)
		case "chart", "flow", "users", "logs", "stats", "tasks":
			q := teamDateRange(c, tx.Table("team_usages AS u").Where("u.team_id = ?", m.TeamID), "u.created_at")
			if resource == "chart" || resource == "flow" || resource == "users" {
				data, err = teamConsoleChart(c, q, resource, m.CanReadAllLogs())
			} else {
				if !m.CanReadAllLogs() || c.Query("scope") == "self" {
					q = q.Where("u.member_id = ?", m.UserID)
				}
				data, err = teamConsoleLogs(c, q, resource, page)
			}
			return err
		default:
			return model.ErrTeamInput
		}
	})
	teamReply(c, data, err)
}
func teamConsoleKeys(c *gin.Context, tx *gorm.DB, t *model.Team, m model.TeamMember, page *common.PageInfo) error {
	id := m.TeamID
	owner := t.CanManageKeys(m)
	q := t.VisibleKeys(tx, m)
	secretTable := "team_keys"
	if !owner {
		secretTable = "team_key_grants"
	}
	var filter struct {
		Keyword string `json:"keyword"`
		Token   string `json:"token"`
	}
	if c.Request.Method == "POST" && c.ShouldBindJSON(&filter) != nil {
		return model.ErrTeamInput
	}
	if name := filter.Keyword; name != "" {
		q = q.Where("team_keys.name LIKE ?", "%"+name+"%")
	}
	if token := strings.TrimPrefix(strings.TrimSpace(filter.Token), "sk-"); token != "" {
		// Only four characters at each end of a mask are public. Never pass a full
		// or partially typed bearer to SQL, including the ORM's diagnostic logger.
		switch {
		case len(token) <= 4 && strings.Trim(token, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_") == "":
			q = q.Where(secretTable+".masked LIKE ? ESCAPE '!'", "%"+strings.ReplaceAll(token, "_", "!_")+"%")
		case len(token) == 18 && token[4:14] == "**********":
			q = q.Where(secretTable+".masked = ?", token)
		default:
			q = q.Where(secretTable+".digest = ?", fmt.Sprintf("%x", sha256.Sum256([]byte(token))))
		}
	}
	var rows []model.TeamKey
	if err := teamPage(q.Omit("sealed", "digest").Order("team_keys.id DESC"), page, &rows); err != nil {
		return err
	}
	type consoleKey struct {
		model.TeamKey
		AccessedTime   int64 `json:"accessed_time"`
		CanRead        bool  `json:"can_read"`
		CanManage      bool  `json:"can_manage"`
		NeedsReissue   bool  `json:"needs_reissue"`
		AllowedUserIDs []int `json:"allowed_user_ids,omitempty"`
	}
	ids := make([]int, 0, len(rows))
	for _, k := range rows {
		ids = append(ids, k.ID)
	}
	last := make(map[int]int64, len(rows))
	allowed := make(map[int][]int, len(rows))
	masks := make(map[int]string, len(rows))
	if len(ids) > 0 {
		var grants []model.TeamKeyGrant
		gq := tx.Select("key_id", "user_id", "masked").Where("team_id = ? AND key_id IN ?", id, ids)
		if !owner {
			gq = gq.Where("user_id = ?", m.UserID)
		}
		if err := gq.Order("user_id").Find(&grants).Error; err != nil {
			return err
		}
		for _, grant := range grants {
			if owner {
				allowed[grant.KeyID] = append(allowed[grant.KeyID], grant.UserID)
			} else {
				masks[grant.KeyID] = grant.Masked
			}
		}
		var times []struct {
			KeyID    int
			LastUsed int64
		}
		if err := tx.Model(&model.TeamUsage{}).Select("key_id, MAX(created_at) AS last_used").Where("team_id = ? AND key_id IN ?", id, ids).Group("key_id").Scan(&times).Error; err != nil {
			return err
		}
		for _, row := range times {
			last[row.KeyID] = row.LastUsed
		}
	}
	items := make([]consoleKey, 0, len(rows))
	for _, k := range rows {
		if !owner {
			k.Masked = masks[k.ID]
		}
		needsReissue := k.Kind != model.TeamRestrictedKey
		items = append(items, consoleKey{TeamKey: k, AccessedTime: last[k.ID], CanRead: !needsReissue, CanManage: owner, NeedsReissue: needsReissue, AllowedUserIDs: allowed[k.ID]})
	}
	page.Items = items
	return nil
}
func teamConsoleAudit(c *gin.Context, tx *gorm.DB, m model.TeamMember, page *common.PageInfo) error {
	id, actor := m.TeamID, m.UserID
	own := !m.CanReadAllLogs() || c.Query("scope") == "self"
	if !teamModuleEnabled("console", "audit") {
		return model.ErrTeamAccess
	}
	q := tx.Table("team_events AS e").Joins("LEFT JOIN users ON users.id = e.actor_id").Where("e.team_id = ?", id)
	if own {
		q = q.Where("e.actor_id = ?", actor)
	}
	q = teamDateRange(c, q, "e.created_at")
	if name := c.Query("username"); name != "" {
		q = q.Where("users.username = ?", name)
	}
	if cat := c.Query("category"); cat != "" && cat != "team" || c.Query("success") == "false" || c.Query("token_ref") != "" || c.Query("request_id") != "" {
		q = q.Where("1=0")
	}
	var rows []struct {
		model.TeamEvent
		Username string
	}
	if err := teamPage(q.Select("e.*, users.username AS username").Order("e.id DESC"), page, &rows); err != nil {
		return err
	}
	items := make([]gin.H, 0, len(rows))
	for _, r := range rows {
		items = append(items, gin.H{"event_id": strconv.Itoa(r.ID), "user_id": r.ActorID, "username": r.Username, "created_at": r.CreatedAt, "action": r.Action, "category": "team", "success": true, "other": gin.H{"target_id": r.TargetID}})
	}
	page.Items = items
	return nil
}
func teamConsoleChart(c *gin.Context, q *gorm.DB, resource string, manager bool) (any, error) {
	if resource == "users" && !manager {
		return nil, model.ErrTeamAccess
	}
	q = q.Where("u.state = ?", "settled")
	const bucket = "u.created_at - (u.created_at % 3600)"
	fields := "u.model_name, " + bucket + " AS created_at"
	groups := "u.model_name, " + bucket
	if resource == "users" || resource == "flow" && manager || manager && c.Query("username") != "" {
		q = q.Joins("LEFT JOIN users ON users.id = u.member_id")
		if name := c.Query("username"); name != "" {
			q = q.Where("users.username = ?", name)
		}
		fields += ", u.member_id AS user_id, users.username"
		groups += ", u.member_id, users.username"
	}
	if resource == "flow" {
		q = q.Joins("LEFT JOIN team_keys AS k ON k.id = u.key_id AND k.team_id = u.team_id")
		fields += ", k.routing_group AS use_group"
		groups += ", k.routing_group"
		if manager {
			fields += ", u.key_id AS token_id, k.name AS token_name"
			groups += ", u.key_id, k.name"
		}
	}
	var rows []struct {
		model.QuotaData
		TokenName string `json:"token_name,omitempty"`
	}
	err := q.Select(fields + ", COUNT(*) AS count, SUM(u.charge) AS quota, SUM(COALESCE(u.prompt_tokens,0)+COALESCE(u.completion_tokens,0)) AS token_used").Group(groups).Order("created_at").Scan(&rows).Error
	return rows, err
}
func teamConsoleLogs(c *gin.Context, q *gorm.DB, resource string, page *common.PageInfo) (any, error) {
	q = q.Joins("LEFT JOIN users ON users.id = u.member_id").Joins("LEFT JOIN team_keys AS k ON k.id = u.key_id AND k.team_id = u.team_id")
	for key, col := range map[string]string{"username": "users.username", "model_name": "u.model_name", "token_name": "k.name", "group": "k.routing_group", "request_id": "u.request_id", "task_id": "u.task_id"} {
		if v := c.Query(key); v != "" {
			q = q.Where(col+" = ?", v)
		}
	}
	if resource == "tasks" {
		q = q.Joins("JOIN tasks AS j ON j.task_id = u.task_id AND j.user_id = -u.key_id").Where("u.task_id <> ''")
		var rows []struct {
			ID         int    `json:"id"`
			UserID     int    `json:"user_id"`
			Username   string `json:"username"`
			TaskID     string `json:"task_id"`
			Platform   string `json:"platform"`
			Action     string `json:"action"`
			Status     string `json:"status"`
			Progress   string `json:"progress"`
			Quota      int    `json:"quota"`
			SubmitTime int64  `json:"submit_time"`
			StartTime  int64  `json:"start_time"`
			FinishTime int64  `json:"finish_time"`
		}
		if err := teamPage(q.Select("u.id, u.member_id AS user_id, users.username, u.task_id, j.platform, j.action, j.status, j.progress, u.charge AS quota, j.submit_time, j.start_time, j.finish_time").Order("u.id DESC"), page, &rows); err != nil {
			return nil, err
		}
		return page, nil
	}
	if c.Query("channel") != "" && c.Query("channel") != "0" || c.Query("upstream_request_id") != "" {
		q = q.Where("1=0")
	}
	const kind = "CASE u.state WHEN 'settled' THEN 2 WHEN 'refunded' THEN 6 ELSE 4 END"
	if typ := c.Query("type"); typ != "" && typ != "0" {
		n, err := strconv.Atoi(typ)
		if err != nil {
			return nil, model.ErrTeamInput
		}
		q = q.Where(kind+" = ?", n)
	}
	if resource == "stats" {
		var stats model.Stat

		since := time.Now().Add(-time.Minute).Unix()
		err := q.Where("u.state = ?", "settled").Select("COALESCE(SUM(u.charge),0) AS quota, COUNT(CASE WHEN u.created_at >= ? THEN 1 END) AS rpm, COALESCE(SUM(CASE WHEN u.created_at >= ? THEN COALESCE(u.prompt_tokens,0)+COALESCE(u.completion_tokens,0) ELSE 0 END),0) AS tpm", since, since).Scan(&stats).Error
		return stats, err
	}
	var rows []struct {
		model.Log
		RoutingGroup string `json:"-"`
	}
	if err := teamPage(q.Select("u.id, u.member_id AS user_id, users.username, u.model_name, u.created_at, u.request_id, u.charge AS quota, u.prompt_tokens, u.completion_tokens, u.key_id AS token_id, k.name AS token_name, k.routing_group, u.state AS content, "+kind+" AS type").Order("u.id DESC"), page, &rows); err != nil {
		return nil, err
	}
	for i := range rows {
		rows[i].Group = rows[i].RoutingGroup
	}
	return page, nil
}

func teamPage(q *gorm.DB, page *common.PageInfo, items any) error {
	var total int64
	if err := q.Session(&gorm.Session{}).Select("count(*)").Count(&total).Error; err != nil {
		return err
	}
	page.Total = int(total)
	page.Items = items
	return q.Limit(page.PageSize).Offset(page.GetStartIdx()).Find(items).Error
}
func teamDateRange(c *gin.Context, q *gorm.DB, column string) *gorm.DB {
	if start, _ := strconv.ParseInt(c.Query("start_timestamp"), 10, 64); start > 0 {
		q = q.Where(column+" >= ?", start)
	}
	if end, _ := strconv.ParseInt(c.Query("end_timestamp"), 10, 64); end > 0 {
		q = q.Where(column+" <= ?", end)
	}
	return q
}
