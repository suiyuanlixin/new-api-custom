// Package rawdata records the HTTP exchange at the upstream transport boundary.
// It never changes the bytes sent upstream or returned to the relay.
package rawdata

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/rawdata_setting"
	"github.com/google/uuid"
	"github.com/tidwall/gjson"
)

type Metadata struct {
	RequestID     string `json:"request_id"`
	UserID        int    `json:"user_id"`
	Group         string `json:"group"`
	Model         string `json:"model"`
	UpstreamModel string `json:"upstream_model"`
	ChannelID     int    `json:"channel_id"`
	Attempt       int    `json:"attempt"`
}

type Transport struct {
	Base      http.RoundTripper
	Metadata  Metadata
	Secrets   []string
	Config    rawdata_setting.Config
	Directory string
}

type bodyCapture struct {
	mu       sync.Mutex
	data     bytes.Buffer
	limit    int64
	count    int64
	complete bool
	omitted  string
	frozen   bool
}

func (b *bodyCapture) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.frozen {
		return len(p), nil
	}
	b.count += int64(len(p))
	if b.omitted == "" {
		if b.count > b.limit {
			b.data = bytes.Buffer{}
			b.omitted = "body_size_limit"
		} else {
			_, _ = b.data.Write(p)
		}
	}
	return len(p), nil
}

type captureReader struct {
	io.ReadCloser
	capture *bodyCapture
	length  int64
	closed  func()
	once    sync.Once
}

func (r *captureReader) Read(p []byte) (int, error) {
	n, err := r.ReadCloser.Read(p)
	_, _ = r.capture.Write(p[:n])
	r.capture.mu.Lock()
	if !r.capture.frozen && (err == io.EOF || (err == nil && r.length >= 0 && r.capture.count == r.length)) {
		r.capture.complete = true
	}
	r.capture.mu.Unlock()
	return n, err
}

func (r *captureReader) Close() error {
	err := r.ReadCloser.Close()
	r.capture.mu.Lock()
	r.capture.frozen = true
	r.capture.mu.Unlock()
	r.once.Do(r.closed)
	return err
}

type record struct {
	transport      *Transport
	request        *http.Request
	response       *http.Response
	requestBody    *bodyCapture
	responseBody   *bodyCapture
	started        time.Time
	failed         bool
	mu             sync.Mutex
	requestClosed  bool
	responseClosed bool
	written        bool
}

// Both request and response bodies can be active after RoundTrip returns
// (early HTTP/2 responses). Finish only once both sides have closed.
func (r *record) closeSide(request bool) {
	r.mu.Lock()
	if request {
		r.requestClosed = true
	} else {
		r.responseClosed = true
	}
	ready := r.requestClosed && r.responseClosed && !r.written
	if ready {
		r.written = true
	}
	r.mu.Unlock()
	if ready {
		if err := r.save(); err != nil {
			// Never print an error containing upstream bodies, URLs or credentials.
			common.SysError(common.LogText("Rawdata log could not be saved"))
		}
	}
}

func (t *Transport) RoundTrip(req *http.Request) (*http.Response, error) {
	base := t.Base
	if base == nil {
		base = http.DefaultTransport
	}
	if !t.Config.Matches(t.Metadata.UserID, t.Metadata.Group, t.Metadata.Model) {
		return base.RoundTrip(req)
	}
	limit := int64(t.Config.MaxBodyMB) << 20
	r := &record{transport: t, request: req, started: time.Now().UTC(), requestBody: &bodyCapture{limit: limit}, responseBody: &bodyCapture{limit: limit}}
	clone := req.Clone(req.Context())
	if req.Body == nil || req.Body == http.NoBody {
		r.requestBody.complete = true
		r.requestClosed = true
	} else if req.GetBody != nil {
		// Snapshot replayable bodies without moving the transport's cursor or
		// interfering with net/http's transparent retries.
		body, err := req.GetBody()
		if err == nil {
			_, err = io.Copy(r.requestBody, io.LimitReader(body, limit+1))
			r.requestBody.complete = err == nil && r.requestBody.omitted == ""
			_ = body.Close()
		} else {
			r.requestBody.omitted = "request_body_unavailable"
		}
		r.requestClosed = true
	} else {
		clone.Body = &captureReader{ReadCloser: req.Body, capture: r.requestBody, length: req.ContentLength, closed: func() { r.closeSide(true) }}
	}
	resp, err := base.RoundTrip(clone)
	r.response = resp
	if err != nil || resp == nil {
		r.failed = true
		r.closeSide(false)
		return resp, err
	}
	if resp.Body == nil || resp.Body == http.NoBody {
		r.responseBody.complete = true
		r.closeSide(false)
	} else {
		resp.Body = &captureReader{ReadCloser: resp.Body, capture: r.responseBody, length: resp.ContentLength, closed: func() { r.closeSide(false) }}
	}
	return resp, err
}

type exchangeBody struct {
	Body     json.RawMessage `json:"-"`
	Encoding string          `json:"body_encoding"`
	Bytes    int64           `json:"bytes"`
	Complete bool            `json:"complete"`
	Omitted  string          `json:"omitted,omitempty"`
	Headers  http.Header     `json:"headers"`
}

// Body data is encoded separately from the envelope so JSON bodies are not
// compacted or decoded into float64, which would alter large numbers.
func (b *bodyCapture) encode(redact *redactor, headers http.Header) exchangeBody {
	b.mu.Lock()
	defer b.mu.Unlock()
	result := exchangeBody{Bytes: b.count, Complete: b.complete && b.omitted == "", Omitted: b.omitted, Headers: redact.headers(headers), Body: json.RawMessage("null"), Encoding: "json"}
	if encoding := headers.Get("Content-Encoding"); encoding != "" && !strings.EqualFold(encoding, "identity") {
		result.Omitted = "encoded_body"
		result.Complete = false
	}
	if result.Omitted != "" {
		return result
	}
	clean := redact.body(b.data.Bytes())
	if strings.HasPrefix(headers.Get("Content-Type"), "application/x-www-form-urlencoded") {
		clean = redact.form(b.data.Bytes())
	}
	if gjson.ValidBytes(clean) {
		result.Body = clean
		return result
	}
	result.Encoding = "text"
	if !utf8.Valid(clean) {
		result.Encoding = "base64"
		clean = []byte(base64.StdEncoding.EncodeToString(clean))
	}
	result.Body, _ = common.Marshal(string(clean))
	return result
}

func (r *record) save() error {
	redact := &redactor{}
	for _, secret := range r.transport.Secrets {
		redact.add(secret)
		if gjson.Valid(secret) {
			redact.discover(gjson.Parse(secret))
		}
		// Several providers store compound credentials (key|secret|region).
		for part := range strings.SplitSeq(secret, "|") {
			redact.add(part)
		}
	}
	responseHeaders := http.Header{}
	status := 0
	if r.response != nil {
		responseHeaders = r.response.Header
		status = r.response.StatusCode
	}
	for _, headers := range []http.Header{r.request.Header, responseHeaders} {
		for key, values := range headers {
			if sensitive(key) {
				for _, value := range values {
					redact.add(value)
				}
			}
		}
	}
	for key, values := range r.request.URL.Query() {
		if sensitive(key) {
			for _, value := range values {
				redact.add(value)
			}
		}
	}
	if user := r.request.URL.User; user != nil {
		redact.add(user.Username())
		password, _ := user.Password()
		redact.add(password)
	}
	for i, body := range []*bodyCapture{r.requestBody, r.responseBody} {
		data := body.data.Bytes()
		headers := r.request.Header
		if i == 1 {
			headers = responseHeaders
		}
		if strings.HasPrefix(headers.Get("Content-Type"), "application/x-www-form-urlencoded") {
			values, _ := url.ParseQuery(string(data))
			for key, entries := range values {
				if sensitive(key) {
					for _, value := range entries {
						redact.add(value)
					}
				}
			}
		}
		if gjson.ValidBytes(data) {
			redact.discover(gjson.ParseBytes(data))
			continue
		}
		redact.discoverText(data)
		for line := range bytes.SplitSeq(data, []byte("\n")) {
			line = bytes.TrimPrefix(line, []byte("data:"))
			if gjson.ValidBytes(line) {
				redact.discover(gjson.ParseBytes(line))
			}
		}
	}
	redact.prepare()
	request := r.requestBody.encode(redact, r.request.Header)
	response := r.responseBody.encode(redact, responseHeaders)
	meta := r.transport.Metadata
	meta.RequestID = redact.text(meta.RequestID)
	meta.Group = redact.text(meta.Group)
	meta.Model = redact.text(meta.Model)
	meta.UpstreamModel = redact.text(meta.UpstreamModel)
	envelope := struct {
		Metadata
		Started        time.Time       `json:"started_at"`
		Finished       time.Time       `json:"finished_at"`
		Method         string          `json:"method"`
		URL            string          `json:"url"`
		Status         int             `json:"status"`
		TransportError bool            `json:"transport_error"`
		Request        json.RawMessage `json:"Request"`
		Response       json.RawMessage `json:"Response"`
		RequestMeta    exchangeBody    `json:"request_meta"`
		ResponseMeta   exchangeBody    `json:"response_meta"`
	}{
		Metadata: meta, Started: r.started, Finished: time.Now().UTC(), Method: r.request.Method,
		URL: redact.url(r.request.URL), Status: status, TransportError: r.failed,
		Request: json.RawMessage("null"), Response: json.RawMessage("null"),
		RequestMeta: request, ResponseMeta: response,
	}
	// Marshal metadata with null placeholders, then insert the sanitized raw
	// bodies verbatim. No unredacted data is ever written to disk.
	encoded, err := common.Marshal(envelope)
	if err != nil {
		return err
	}
	var output bytes.Buffer
	previous := 0
	for _, entry := range []struct {
		path string
		data []byte
	}{{"Request", request.Body}, {"Response", response.Body}} {
		position := gjson.GetBytes(encoded, entry.path).Index
		output.Write(encoded[previous:position])
		output.Write(entry.data)
		previous = position + 4
	}
	output.Write(encoded[previous:])
	output.WriteByte('\n')
	if r.transport.Config.StorageFormat == "jsonl" {
		store := FileStore{Directory: r.transport.Directory}
		return store.AppendRecord(r.started, output.Bytes(), int64(r.transport.Config.MaxFileMB)<<20)
	}
	dir := filepath.Join(r.transport.Directory, r.started.Format("2006-01-02"))
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	file, err := os.CreateTemp(dir, ".rawdata-*")
	if err != nil {
		return err
	}
	name := file.Name()
	defer os.Remove(name)
	_, writeErr := file.Write(output.Bytes())
	closeErr := file.Close()
	if writeErr != nil {
		return writeErr
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(name, filepath.Join(dir, "rawdata-"+r.started.Format("150405.000000000")+"-"+uuid.NewString()+".json"))
}
