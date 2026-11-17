package rawdata

import (
	"bytes"
	"encoding/base64"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/tidwall/gjson"
)

const masked = "[REDACTED]"

var credentialName = strings.NewReplacer("-", "", "_", "", " ", "")
var textCredential = regexp.MustCompile(`(?i)((?:api[_-]?key|access[_-]?token|refresh[_-]?token|authorization|client[_-]?secret|password|signature)["']?\s*[=:]\s*["']?)([^\s&"'<>]+)`)
var multipartCredential = regexp.MustCompile(`(?is)(Content-Disposition:[^\r\n]*\bname="([^"]+)"[^\r\n]*\r?\n(?:[^\r\n]+\r?\n)*\r?\n)(.*?)(\r?\n--[^\r\n]+)`)
var jsonStringMember = regexp.MustCompile(`("(?:[^"\\]|\\.)*")(\s*:\s*)("(?:[^"\\]|\\.)*")`)
var bearerCredential = regexp.MustCompile(`(?i)\b(Bearer|Basic)\s+[a-zA-Z0-9._~+/=-]+`)
var urlCredential = regexp.MustCompile(`(?i)([?&](?:key|token|secret|api[_-]?key|access[_-]?token|signature)=)([^\s&#"'<>]+)`)
var keyCredential = regexp.MustCompile(`\b(?:sk-[a-zA-Z0-9_-]{8,}|AIza[a-zA-Z0-9_-]{20,})`)

func sensitive(name string) bool {
	name = credentialName.Replace(strings.ToLower(name))
	return name == "key" || name == "token" || name == "secret" || name == "password" ||
		name == "cookie" || name == "setcookie" || name == "credential" || name == "credentials" ||
		strings.Contains(name, "apikey") || strings.Contains(name, "authorization") ||
		strings.HasSuffix(name, "accesstoken") || strings.HasSuffix(name, "refreshtoken") ||
		strings.HasSuffix(name, "idtoken") || strings.HasSuffix(name, "securitytoken") ||
		strings.HasSuffix(name, "secret") || strings.HasSuffix(name, "secretkey") ||
		strings.HasSuffix(name, "accesskeyid") || strings.HasSuffix(name, "privatekey") ||
		strings.HasSuffix(name, "signature")
}

type redactor struct{ secrets []string }

func (r *redactor) add(value string) {
	if value == "" || value == masked {
		return
	}
	r.secrets = append(r.secrets, value)
	if scheme, token, ok := strings.Cut(value, " "); ok && (strings.EqualFold(scheme, "bearer") || strings.EqualFold(scheme, "basic")) {
		r.secrets = append(r.secrets, token)
	}
}

// Discover credential values before redacting either body, including duplicate
// JSON keys. gjson offsets let us replace only secret values, leaving numeric
// precision, unknown fields, ordering and whitespace untouched.
func (r *redactor) discover(value gjson.Result) {
	if !value.IsObject() && !value.IsArray() {
		return
	}
	value.ForEach(func(key, child gjson.Result) bool {
		if value.IsObject() && sensitive(key.Str) {
			r.collectSecret(child)
		} else {
			r.discover(child)
		}
		return true
	})
}

func (r *redactor) collectSecret(value gjson.Result) {
	if value.Type == gjson.String {
		r.add(value.Str)
		return
	}
	if value.IsObject() {
		// A field named api_key can also be a tool's JSON Schema. Keep its
		// structure and inspect credential members instead of treating every
		// schema description and type name as a secret.
		r.discover(value)
	} else if value.IsArray() {
		value.ForEach(func(_, child gjson.Result) bool { r.collectSecret(child); return true })
	}
}

// A stream may stop halfway through a JSON object, or use several data lines.
// Still recognize escaped credential names in complete string members.
func (r *redactor) discoverText(data []byte) {
	for _, match := range jsonStringMember.FindAllSubmatch(data, -1) {
		var name, value string
		if common.Unmarshal(match[1], &name) == nil && sensitive(name) && common.Unmarshal(match[3], &value) == nil {
			r.add(value)
		}
	}
	for _, match := range multipartCredential.FindAllSubmatch(data, -1) {
		if sensitive(string(match[2])) {
			r.add(string(match[3]))
		}
	}
}

func (r *redactor) prepare() {
	var variants []string
	for _, secret := range r.secrets {
		variants = append(variants, secret, url.QueryEscape(secret), url.PathEscape(secret), base64.StdEncoding.EncodeToString([]byte(secret)))
		encoded, _ := common.Marshal(secret)
		if len(encoded) > 2 {
			variants = append(variants, string(encoded[1:len(encoded)-1]))
		}
	}
	slices.SortFunc(variants, func(a, b string) int {
		if order := len(b) - len(a); order != 0 {
			return order
		}
		return strings.Compare(a, b)
	})
	r.secrets = slices.Compact(variants)
}

func (r *redactor) text(value string) string {
	value = jsonStringMember.ReplaceAllStringFunc(value, func(member string) string {
		parts := jsonStringMember.FindStringSubmatch(member)
		var name string
		if common.UnmarshalJsonStr(parts[1], &name) == nil && sensitive(name) {
			return parts[1] + parts[2] + `"` + masked + `"`
		}
		return member
	})
	for _, secret := range r.secrets {
		value = strings.ReplaceAll(value, secret, masked)
	}
	value = bearerCredential.ReplaceAllString(value, masked)
	value = keyCredential.ReplaceAllString(value, masked)
	value = urlCredential.ReplaceAllString(value, "${1}"+masked)
	return textCredential.ReplaceAllString(value, "${1}"+masked)
}

func (r *redactor) form(data []byte) []byte {
	parts := strings.Split(string(data), "&")
	for i, part := range parts {
		name, _, _ := strings.Cut(part, "=")
		decoded, _ := url.QueryUnescape(name)
		if sensitive(decoded) {
			parts[i] = name + "=" + url.QueryEscape(masked)
		} else {
			parts[i] = r.text(part)
		}
	}
	return []byte(strings.Join(parts, "&"))
}

func (r *redactor) json(value gjson.Result) string {
	if value.Type == gjson.String {
		clean := r.text(value.Str)
		if clean == value.Str {
			return value.Raw
		}
		encoded, _ := common.Marshal(clean)
		return string(encoded)
	}
	if !value.IsObject() && !value.IsArray() {
		return value.Raw
	}
	var out strings.Builder
	previous := 0
	value.ForEach(func(key, child gjson.Result) bool {
		start := child.Index - value.Index
		if value.IsObject() {
			keyStart := key.Index - value.Index
			out.WriteString(value.Raw[previous:keyStart])
			out.WriteString(r.json(key))
			out.WriteString(value.Raw[keyStart+len(key.Raw) : start])
		} else {
			out.WriteString(value.Raw[previous:start])
		}
		if value.IsObject() && sensitive(key.Str) && child.Type == gjson.String {
			out.WriteString(`"` + masked + `"`)
		} else {
			out.WriteString(r.json(child))
		}
		previous = start + len(child.Raw)
		return true
	})
	out.WriteString(value.Raw[previous:])
	return out.String()
}

func (r *redactor) body(data []byte) []byte {
	if gjson.ValidBytes(data) {
		value := gjson.ParseBytes(data)
		// Root-level leading/trailing whitespace is part of the upstream body.
		start := bytes.Index(data, []byte(value.Raw))
		return []byte(string(data[:start]) + r.json(value) + string(data[start+len(value.Raw):]))
	}
	// SSE remains SSE, including comments, event names, whitespace and [DONE].
	data = multipartCredential.ReplaceAllFunc(data, func(part []byte) []byte {
		fields := multipartCredential.FindSubmatch(part)
		if !sensitive(string(fields[2])) {
			return part
		}
		return []byte(string(fields[1]) + masked + string(fields[4]))
	})
	lines := bytes.SplitAfter(data, []byte("\n"))
	for i, line := range lines {
		prefix := 0
		if bytes.HasPrefix(line, []byte("data:")) {
			prefix = 5
		}
		payload := line[prefix:]
		if gjson.ValidBytes(payload) {
			value := gjson.ParseBytes(payload)
			start := bytes.Index(payload, []byte(value.Raw))
			lines[i] = []byte(string(line[:prefix+start]) + r.json(value) + string(payload[start+len(value.Raw):]))
		} else {
			lines[i] = []byte(r.text(string(line)))
		}
	}
	return bytes.Join(lines, nil)
}

func (r *redactor) headers(headers http.Header) http.Header {
	result := headers.Clone()
	for key, values := range result {
		if sensitive(key) {
			result[key] = []string{masked}
			continue
		}
		for i, value := range values {
			values[i] = r.text(value)
		}
	}
	return result
}

func (r *redactor) url(target *url.URL) string {
	clone := *target
	clone.User = nil
	clone.Fragment = ""
	// Retain parameter order and escapes rather than re-encoding the query.
	parts := strings.Split(clone.RawQuery, "&")
	for i, part := range parts {
		key, _, _ := strings.Cut(part, "=")
		decoded, _ := url.QueryUnescape(key)
		if sensitive(decoded) {
			parts[i] = key + "=" + url.QueryEscape(masked)
		} else {
			parts[i] = r.text(part)
		}
	}
	clone.RawQuery = strings.Join(parts, "&")
	return r.text(clone.String())
}
