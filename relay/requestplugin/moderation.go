package requestplugin

import (
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/pkg/jsplugin"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/relaykit/types"
	"github.com/QuantumNous/new-api/service"
	"github.com/tidwall/gjson"

	"github.com/gin-gonic/gin"
)

const maxModerationEvidenceBytes = 4 * 1024

func recordContentModeration(c *gin.Context, call Call, body []byte, outcome Outcome) *types.NewAPIError {
	rejected := outcome.Rejected
	if rejected == nil || rejected.Code != "moderation.flagged" || rejected.plugin == nil ||
		rejected.plugin.Meta.Key != "content-moderation" ||
		!jsplugin.DefaultRegistry.IsFactoryPlugin("content-moderation", rejected.plugin) {
		return nil
	}
	if !service.ContentModerationEnabled() {
		return nil
	}

	categories := make([]string, 0, len(rejected.findings))
	for _, finding := range rejected.findings {
		if finding.Category != "" && !slices.Contains(categories, finding.Category) {
			categories = append(categories, finding.Category)
		}
	}
	if len(categories) == 0 {
		categories = append(categories, "flagged")
	}
	group := call.Group
	if group == "" {
		group = common.GetContextKeyString(c, constant.ContextKeyUsingGroup)
	}

	requestID := call.RequestID
	if requestID == "" {
		requestID = c.GetString(common.RequestIdKey)
	}
	if requestID == "" {
		requestID = common.NewRequestId()
		c.Set(common.RequestIdKey, requestID)
	}
	userID := c.GetInt("id")
	teamKeyID := 0
	teamMemberID := 0
	if userID < 0 {
		teamKeyID = -userID
		teamMemberID = c.GetInt("team_member_id")
	}
	_, err := service.RecordContentModerationViolation(c.Request.Context(), service.ContentModerationViolationInput{
		RequestID:    requestID,
		UserID:       userID,
		TeamMemberID: teamMemberID,
		Username:     c.GetString("username"),
		Group:        group,
		Model:        call.Model,
		Categories:   categories,
		Content:      moderationEvidence(body, call.Format, rejected.findings, rejected.config),
		TeamID:       c.GetInt("team_id"),
		TeamKeyID:    teamKeyID,
	})
	if err != nil {
		return types.NewError(err, types.ErrorCodeRequestPluginFailed, types.ErrOptionWithSkipRetry())
	}
	return nil
}

func lateModerationIngress(c *gin.Context, info *relaycommon.RelayInfo, plan *Plan, call Call) *types.NewAPIError {
	plugin := plan.plugins["content-moderation"]
	if plugin == nil || !jsplugin.DefaultRegistry.IsFactoryPlugin("content-moderation", plugin) {
		return nil
	}
	body := plan.clientBody
	if body == nil {
		body = readStageBody(c).body
	}
	if body == nil {
		return nil
	}
	call.Stage = StageIngress
	call.Late = true
	call.Format = plan.clientFormat
	call.Path = plan.clientPath
	call.Body = body
	call.pluginFilter = "content-moderation"
	outcome := plan.Run(c.Request.Context(), call)
	for _, instance := range plan.scope(StageIngress, call.Group, call.Model, call.channelType(), call.Bound) {
		if instance.Plugin == "content-moderation" {
			plan.ingressRan[instance.ID] = true
		}
	}
	info.RequestPluginSteps = append(info.RequestPluginSteps, auditSteps(outcome)...)
	info.RequestPluginRecord = append(info.RequestPluginRecord, outcome.Record...)
	if err := recordContentModeration(c, call, outcome.Body, outcome); err != nil {
		return err
	}
	return settle(c, outcome)
}

func moderationEvidence(body []byte, format string, findings []jsplugin.TransformFinding, configJSON []byte) string {
	var builder strings.Builder
	paths := make([]string, 0, len(findings))
	for _, finding := range findings {
		if finding.Path == "" || strings.HasPrefix(finding.Path, "@") {
			continue
		}
		if !slices.Contains(paths, finding.Path) {
			paths = append(paths, finding.Path)
		}
	}
	for _, path := range paths {
		value := gjson.ParseBytes(body)
		for part := range strings.SplitSeq(strings.TrimPrefix(path, "/"), "/") {
			part = strings.ReplaceAll(strings.ReplaceAll(part, "~1", "/"), "~0", "~")
			value = value.Get(gjson.Escape(part))
		}
		appendModerationText(&builder, value)
		if builder.Len() >= maxModerationEvidenceBytes {
			return truncateUTF8(builder.String(), maxModerationEvidenceBytes)
		}
	}
	localRules := gjson.GetBytes(configJSON, "mode").String() == "local"
	if builder.Len() == 0 && localRules && (format == "task" || format == "mj_proxy") {
		request := gjson.ParseBytes(body)
		for _, path := range []string{"prompt", "lyrics", "gpt_description_prompt", "input.prompt"} {
			appendModerationText(&builder, request.Get(path))
			if builder.Len() >= maxModerationEvidenceBytes {
				return truncateUTF8(builder.String(), maxModerationEvidenceBytes)
			}
		}
		request.Get("input.messages").ForEach(func(_, message gjson.Result) bool {
			if message.Get("role").String() == "user" {
				appendModerationText(&builder, message.Get("content"))
			}
			return builder.Len() < maxModerationEvidenceBytes
		})
		request.Get("instances").ForEach(func(_, instance gjson.Result) bool {
			appendModerationText(&builder, instance.Get("prompt"))
			return builder.Len() < maxModerationEvidenceBytes
		})
		appendModerationText(&builder, request.Get("content"))
	}
	if builder.Len() == 0 {
		request := gjson.ParseBytes(body)
		switch format {
		case "openai", "openai_image":
			appendModerationText(&builder, request.Get("prompt"))
		case "embedding":
			appendModerationText(&builder, request.Get("input"))
		}
	}
	content := truncateUTF8(builder.String(), maxModerationEvidenceBytes)
	if !localRules || content == "" {
		return content
	}
	var config map[string]string
	if err := common.Unmarshal(configJSON, &config); err != nil {
		return ""
	}
	var matches strings.Builder
	for _, finding := range findings {
		if finding.Category == "" {
			continue
		}
		field := "local_" + strings.NewReplacer("/", "_", "-", "_", ".", "_").Replace(finding.Category)
		for line := range strings.SplitSeq(config[field], "\n") {
			keyword := strings.TrimSpace(line)
			if keyword == "" || !strings.Contains(strings.ToLower(content), strings.ToLower(keyword)) {
				continue
			}
			if matches.Len() > 0 {
				matches.WriteByte('\n')
			}
			matches.WriteString(keyword)
			if matches.Len() >= maxModerationEvidenceBytes {
				return truncateUTF8(matches.String(), maxModerationEvidenceBytes)
			}
		}
	}
	return truncateUTF8(matches.String(), maxModerationEvidenceBytes)
}

func appendModerationText(builder *strings.Builder, value gjson.Result) {
	if builder.Len() >= maxModerationEvidenceBytes || !value.Exists() {
		return
	}
	if value.Type == gjson.String {
		if builder.Len() > 0 {
			builder.WriteByte('\n')
		}
		remaining := maxModerationEvidenceBytes - builder.Len()
		builder.WriteString(truncateUTF8(value.String(), remaining))
		return
	}
	if value.IsArray() {
		value.ForEach(func(_, item gjson.Result) bool {
			appendModerationText(builder, item)
			return builder.Len() < maxModerationEvidenceBytes
		})
		return
	}
	if !value.IsObject() {
		return
	}
	for _, key := range []string{"content", "text", "parts", "prompt", "lyrics", "gpt_description_prompt"} {
		appendModerationText(builder, value.Get(key))
		if builder.Len() >= maxModerationEvidenceBytes {
			return
		}
	}
	if source := value.Get("source"); source.Get("type").String() == "text" {
		appendModerationText(builder, source.Get("data"))
	}
}

func truncateUTF8(value string, limit int) string {
	if limit <= 0 || len(value) <= limit {
		return value
	}
	value = value[:limit]
	for !utf8.ValidString(value) {
		value = value[:len(value)-1]
	}
	return value
}
