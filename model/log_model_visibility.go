package model

import (
	"cmp"
	"encoding/json"
	"slices"
	"strings"

	"github.com/QuantumNous/new-api/common"
)

type logModelRedactor struct {
	requested string
	names     []string
}

func newLogModelRedactor(requested string, private ...string) logModelRedactor {
	r := logModelRedactor{requested: requested}
	for _, name := range private {
		if name != "" && name != requested && !slices.Contains(r.names, name) {
			r.names = append(r.names, name)
		}
	}
	if len(r.names) != 0 && requested != "" {
		r.names = append(r.names, requested)
	}
	// Prefer a complete dated variant over its public prefix (and vice versa).
	slices.SortFunc(r.names, func(a, b string) int { return cmp.Compare(len(b), len(a)) })
	return r
}

// RedactLogModelText replaces complete private model identifiers in a task error.
func RedactLogModelText(text, requested string, private ...string) string {
	return newLogModelRedactor(requested, private...).text(text)
}

func (r logModelRedactor) text(text string) string {
	if len(r.names) == 0 {
		return text
	}
	var out strings.Builder
	last := 0
	for i := 0; i < len(text); {
		if i > 0 && modelWordByte(text[i-1]) {
			i++
			continue
		}
		start := i
		for _, name := range r.names {
			end := i + len(name)
			if end > len(text) || (end < len(text) && modelWordByte(text[end])) || !strings.EqualFold(text[i:end], name) {
				continue
			}
			if text[i:end] != r.requested {
				out.WriteString(text[last:i])
				out.WriteString(r.requested)
				last = end
			}
			i = end
			break
		}
		if i == start {
			i++
		}
	}
	if last == 0 {
		return text
	}
	out.WriteString(text[last:])
	return out.String()
}

func modelWordByte(b byte) bool {
	return b >= 'a' && b <= 'z' || b >= 'A' && b <= 'Z' || b >= '0' && b <= '9' || b == '_'
}

// Only free-text fields can repeat private model names. A nil subtree means
// text (including lists and localized/parameter values). Never rewrite status
// enums, translation keys, identifiers, prices, or other structured metadata.
type logTextFields map[string]logTextFields

var modelDiagnosticText = logTextFields{
	"reason": nil, "po": nil,
	logOtherContentPartsKey: {"params": nil},
	"stream_status":         {"end_error": nil, "errors": nil},
	"request_plugins":       {"changes": {"value": nil}, "notice": nil},
	logOtherAdminInfoKey: {
		"reject_reason":          nil,
		"request_plugins":        {"error": nil, "value": nil},
		"conversion_diagnostics": {"message": nil},
		"channel_affinity":       {"key_hint": nil, "model": nil},
	},
}

func (r logModelRedactor) redactJSON(raw json.RawMessage, fields logTextFields) (json.RawMessage, bool) {
	if len(raw) == 0 {
		return raw, false
	}
	var value any
	switch raw[0] {
	case '"':
		if fields != nil {
			return raw, false
		}
		var text string
		if common.Unmarshal(raw, &text) != nil {
			return raw, false
		}
		redacted := r.text(text)
		if redacted == text {
			return raw, false
		}
		value = redacted
	case '{':
		var obj map[string]json.RawMessage
		if common.Unmarshal(raw, &obj) != nil {
			return raw, false
		}
		changed := false
		for key, field := range obj {
			if child, ok := fields[key]; ok || fields == nil {
				if next, replaced := r.redactJSON(field, child); replaced {
					obj[key] = next
					changed = true
				}
			}
		}
		if !changed {
			return raw, false
		}
		value = obj
	case '[':
		var items []json.RawMessage
		if common.Unmarshal(raw, &items) != nil {
			return raw, false
		}
		changed := false
		for i, item := range items {
			if next, replaced := r.redactJSON(item, fields); replaced {
				items[i] = next
				changed = true
			}
		}
		if !changed {
			return raw, false
		}
		value = items
	default:
		return raw, false
	}
	out, err := common.Marshal(value)
	if err != nil {
		return json.RawMessage("null"), true
	}
	return out, true
}

// Parameter override audits predate scoped metadata. Some contain the only
// record of a private model ("set model = …"), even on requests with no response.
// Hide model operations independently of whether any model names were observed.
func removeLogModelOverrides(values map[string]json.RawMessage) (names []string, changed bool) {
	raw := values["po"]
	if raw == nil {
		return nil, false
	}
	var lines []string
	if common.Unmarshal(raw, &lines) != nil {
		delete(values, "po")
		return nil, true
	}
	visible := lines[:0]
	for _, line := range lines {
		mode, args, _ := strings.Cut(line, " ")
		path, rest, _ := strings.Cut(args, " ")
		fromModel := isLogModelPath(path)
		toModel := false
		if mode == "copy" || mode == "move" || mode == "sync_fields" {
			to, _ := strings.CutPrefix(rest, "-> ")
			toModel = isLogModelPath(to)
		}
		if !fromModel && !toModel {
			visible = append(visible, line)
			continue
		}
		if name, ok := strings.CutPrefix(rest, "= "); mode == "set" && ok && name != "" {
			names = append(names, name)
		}
	}
	if len(visible) == len(lines) {
		return nil, false
	}
	if len(visible) == 0 {
		delete(values, "po")
	} else {
		values["po"], _ = common.Marshal(visible)
	}
	return names, true
}

func isLogModelPath(path string) bool {
	field, _, _ := strings.Cut(strings.TrimPrefix(path, "/"), ".")
	switch field {
	case "model", "original_model", "upstream_model", "upstream_model_name", "response_model":
		return true
	}
	return false
}

type logModelDiagnostics struct {
	Mapped   string `json:"channel_mapped_model"`
	Upstream string `json:"upstream_model_name"`
	Billing  string `json:"billing_model"`
	Response struct {
		Requested string `json:"requested_model"`
		Upstream  string `json:"upstream_model"`
		Returned  string `json:"returned_model"`
	} `json:"response_model"`
}

// Model metadata has appeared at the top level and in admin_info on older rows.
func readLogModelFields(fields map[string]json.RawMessage) (d logModelDiagnostics) {
	for _, field := range []struct {
		key string
		dst any
	}{
		{"response_model", &d.Response}, {"upstream_model_name", &d.Upstream}, {"billing_model", &d.Billing}, {"channel_mapped_model", &d.Mapped},
	} {
		if raw := fields[field.key]; raw != nil {
			_ = common.Unmarshal(raw, field.dst)
		}
	}
	return d
}

// Extract old administrator-scoped aliases before hiding them. Root retains any
// diagnostics not superseded by a newer scoped or historical top-level value.
func extractAdminLogModels(values map[string]json.RawMessage, visibility logOtherVisibility) (d logModelDiagnostics, changed bool) {
	var fields map[string]json.RawMessage
	if raw := values[logOtherAdminInfoKey]; raw == nil || common.Unmarshal(raw, &fields) != nil {
		return
	}
	d = readLogModelFields(fields)
	for _, key := range rootOnlyLogModelKeys {
		if field, ok := fields[key]; ok {
			if visibility == logOtherVisibilityRoot && values[key] == nil {
				values[key] = field
			}
			delete(fields, key)
			changed = true
		}
	}
	if changed && visibility != logOtherVisibilityUser {
		if len(fields) == 0 {
			delete(values, logOtherAdminInfoKey)
		} else {
			values[logOtherAdminInfoKey], _ = common.Marshal(fields)
		}
	}
	return
}
