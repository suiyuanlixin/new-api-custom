package rawdata

import (
	"bytes"
	"context"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/rawdata_setting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/tidwall/gjson"
)

func TestRawdataJSONLRotationAndSnapshots(t *testing.T) {
	store := FileStore{Directory: t.TempDir()}
	started := time.Date(2026, 11, 18, 12, 0, 0, 0, time.UTC)
	raw := []byte(" {\n \"Request\":{\"n\":9007199254740993,\"zero\":0,\"flag\":false,\"dup\":1,\"dup\":2}, \"Response\":\"data: [DONE]\\n\\n\"\n } ")
	line := []byte(`{"Request":{"n":9007199254740993,"zero":0,"flag":false,"dup":1,"dup":2},"Response":"data: [DONE]\n\n"}` + "\n")
	limit := int64(len(line) * 2)
	require.NoError(t, store.AppendRecord(started, raw, limit))
	page, err := store.List(t.Context(), "", 0, 20)
	require.NoError(t, err)
	require.Len(t, page.Items, 1)
	first := page.Items[0].ID
	snapshot, err := store.Open(first)
	require.NoError(t, err)
	require.NoError(t, store.AppendRecord(started, raw, limit))
	data, err := io.ReadAll(snapshot)
	require.NoError(t, err)
	require.NoError(t, snapshot.Close())
	assert.Equal(t, line, data, "a download excludes later appends")
	data, err = os.ReadFile(filepath.Join(store.Directory, first))
	require.NoError(t, err)
	assert.Equal(t, bytes.Repeat(line, 2), data)
	require.NoError(t, store.AppendRecord(started.Add(time.Second), raw, limit))
	page, err = store.List(t.Context(), "", 0, 20)
	require.NoError(t, err)
	require.Len(t, page.Items, 2)
	assert.Equal(t, int64(len(line)), page.Items[0].Size)
	assert.Equal(t, limit, page.Items[1].Size)
	// A record larger than the target stays intact in a separate segment.
	require.NoError(t, store.AppendRecord(started.Add(2*time.Second), raw, 1))
	page, err = store.List(t.Context(), "", 0, 20)
	require.NoError(t, err)
	require.Len(t, page.Items, 3)
	assert.Equal(t, int64(len(line)), page.Items[0].Size)
	result, err := store.Delete([]string{page.Items[0].ID})
	require.NoError(t, err)
	require.Len(t, result.Deleted, 1)
	require.NoError(t, store.AppendRecord(started.Add(3*time.Second), raw, 1))
	page, err = store.List(t.Context(), "", 0, 20)
	require.NoError(t, err)
	require.Len(t, page.Items, 3, "deleting an active segment must not lose future calls")
	require.NoError(t, store.AppendRecord(started.AddDate(0, 0, 1), raw, limit))
	page, err = store.List(t.Context(), "2026-11-19", 0, 20)
	require.NoError(t, err)
	require.Len(t, page.Items, 1)
}

func TestRawdataJSONLConcurrentCallsAndRestart(t *testing.T) {
	store := FileStore{Directory: t.TempDir()}
	started := time.Now().UTC()
	bodies := []string{`{"id":1}`, `{"id":2}`, `{"id":3}`, `{"id":4}`}
	var group sync.WaitGroup
	errors := make(chan error, len(bodies))
	for _, body := range bodies {
		group.Go(func() { errors <- store.AppendRecord(started, []byte(body), 4096) })
	}
	group.Wait()
	close(errors)
	for err := range errors {
		require.NoError(t, err)
	}
	page, err := store.List(t.Context(), "", 0, 20)
	require.NoError(t, err)
	require.Len(t, page.Items, 1)
	data, err := os.ReadFile(filepath.Join(store.Directory, page.Items[0].ID))
	require.NoError(t, err)
	assert.ElementsMatch(t, bodies, strings.Split(strings.TrimSpace(string(data)), "\n"))
	// Simulate empty process-local state after restart: old files are never
	// reopened for append, including interrupted files.
	directory, err := filepath.Abs(store.Directory)
	require.NoError(t, err)
	jsonlSegments.Lock()
	delete(jsonlSegments.active, directory)
	jsonlSegments.Unlock()
	require.NoError(t, store.AppendRecord(started.Add(time.Second), []byte(`{"id":5}`), 4096))
	page, err = store.List(t.Context(), "", 0, 20)
	require.NoError(t, err)
	assert.Len(t, page.Items, 2)
}

func TestRawdataJSONLDownloadExcludesIncompleteTail(t *testing.T) {
	store := FileStore{Directory: t.TempDir()}
	id := "2026-11-18/rawdata-120000.000000000-11111111-1111-4111-8111-111111111111.jsonl"
	require.NoError(t, os.Mkdir(filepath.Dir(filepath.Join(store.Directory, id)), 0700))
	line := []byte(`{"Request":{"api_key":"[REDACTED]","n":9007199254740993}}` + "\n")
	stored := append(append([]byte{}, line...), []byte(`{"partial":`)...)
	require.NoError(t, os.WriteFile(filepath.Join(store.Directory, id), stored, 0600))
	file, err := store.Open(id)
	require.NoError(t, err)
	data, err := io.ReadAll(file)
	require.NoError(t, err)
	require.NoError(t, file.Close())
	assert.Equal(t, line, data)
	data, err = os.ReadFile(filepath.Join(store.Directory, id))
	require.NoError(t, err)
	assert.Equal(t, stored, data, "downloading must not modify the recording")
}

func TestRawdataJSONLTransportRedactionAndConfig(t *testing.T) {
	legacy, err := rawdata_setting.Parse(`{"max_body_mb":64}`)
	require.NoError(t, err)
	assert.Equal(t, "json", legacy.StorageFormat)
	assert.Equal(t, 100, legacy.MaxFileMB)
	for _, value := range []string{`{"max_body_mb":64,"storage_format":"zip"}`, `{"max_body_mb":64,"max_file_mb":0}`, `{"max_body_mb":64,"max_file_mb":1025}`} {
		_, err := rawdata_setting.Parse(value)
		assert.Error(t, err)
	}
	transport := recordingTransport(t)
	transport.Config.StorageFormat = "jsonl"
	transport.Config.MaxFileMB = 1
	transport.Base = testTransport(func(req *http.Request) (*http.Response, error) {
		return &http.Response{StatusCode: 200, Header: http.Header{}, Body: io.NopCloser(strings.NewReader("data: {\"api_key\":\"stream-secret\"}\n\n")), ContentLength: -1}, nil
	})
	for range 2 {
		req, err := http.NewRequest(http.MethodPost, "https://example.test", strings.NewReader(`{"api_key":"request-secret","n":9007199254740993}`))
		require.NoError(t, err)
		resp, err := transport.RoundTrip(req)
		require.NoError(t, err)
		_, err = io.Copy(io.Discard, resp.Body)
		require.NoError(t, err)
		require.NoError(t, resp.Body.Close())
	}
	store := FileStore{Directory: transport.Directory}
	page, err := store.List(t.Context(), "", 0, 20)
	require.NoError(t, err)
	require.Len(t, page.Items, 1)
	file, err := store.Open(page.Items[0].ID)
	require.NoError(t, err)
	defer file.Close()
	data, err := io.ReadAll(file)
	require.NoError(t, err)
	lines := bytes.Split(bytes.TrimSpace(data), []byte("\n"))
	require.Len(t, lines, 2)
	for _, line := range lines {
		assert.True(t, gjson.ValidBytes(line))
		assert.NotContains(t, string(line), "request-secret")
		assert.NotContains(t, string(line), "stream-secret")
		assert.Equal(t, "9007199254740993", gjson.GetBytes(line, "Request.n").Raw)
		assert.Equal(t, "data: {\"api_key\":\"[REDACTED]\"}\n\n", gjson.GetBytes(line, "Response").Str)
	}
}

func TestRawdataFileManagement(t *testing.T) {
	store := FileStore{Directory: filepath.Join(t.TempDir(), "rawdata")}
	page, err := store.List(t.Context(), "", 0, 20)
	require.NoError(t, err)
	assert.Empty(t, page.Items)
	ids := []string{
		"2026-11-16/rawdata-230000.000000001-11111111-1111-4111-8111-111111111111.json",
		"2026-11-17/rawdata-080000.000000001-22222222-2222-4222-8222-222222222222.json",
		"2026-11-17/rawdata-080001.000000001-33333333-3333-4333-8333-333333333333.json",
	}
	body := []byte("{\n\"Request\": {\"extra\":9007199254740993}, \"Response\": \"data: [DONE]\\n\\n\"\n}\n")
	for _, id := range ids {
		name := filepath.Join(store.Directory, id)
		require.NoError(t, os.MkdirAll(filepath.Dir(name), 0700))
		require.NoError(t, os.WriteFile(name, body, 0600))
	}
	for _, name := range []string{".rawdata-pending", "notes.json"} {
		require.NoError(t, os.WriteFile(filepath.Join(store.Directory, "2026-11-17", name), []byte("private"), 0600))
	}
	page, err = store.List(t.Context(), "", 1, 1)
	require.NoError(t, err)
	require.Len(t, page.Items, 1)
	assert.Equal(t, ids[1], page.Items[0].ID)
	assert.Equal(t, 3, page.Total)
	assert.Equal(t, int64(3*len(body)), page.TotalSize)
	page, err = store.List(t.Context(), "2026-11-17", 0, 20)
	require.NoError(t, err)
	require.Len(t, page.Items, 2)
	assert.Equal(t, ids[2], page.Items[0].ID)
	assert.Equal(t, "2026-11-17T08:00:01.000000001Z", page.Items[0].CreatedAt.Format("2006-01-02T15:04:05.000000000Z"))
	file, err := store.Open(ids[0])
	require.NoError(t, err)
	got, err := io.ReadAll(file)
	require.NoError(t, err)
	require.NoError(t, file.Close())
	assert.Equal(t, body, got, "download must preserve every saved byte")
	for _, id := range []string{"../private.json", "2026-11-17/../../private.json", strings.ReplaceAll(ids[0], "/", `\`), "/" + ids[0], ids[0] + ":stream", "2026-11-17/notes.json"} {
		_, err := store.Open(id)
		assert.ErrorIs(t, err, ErrInvalidFile)
		_, err = store.Delete([]string{ids[0], id})
		assert.ErrorIs(t, err, ErrInvalidFile)
		assert.FileExists(t, filepath.Join(store.Directory, ids[0]), "invalid batches must delete nothing")
	}
	_, err = store.List(t.Context(), "2026-02-30", 0, 20)
	assert.ErrorIs(t, err, ErrInvalidFile)
	_, err = store.List(t.Context(), "", -1, 20)
	assert.ErrorIs(t, err, ErrInvalidFile)
	cancelled, cancel := context.WithCancel(t.Context())
	cancel()
	_, err = store.List(cancelled, "", 0, 20)
	assert.ErrorIs(t, err, context.Canceled)
	result, err := store.Delete([]string{ids[0], ids[1], ids[0]})
	require.NoError(t, err)
	assert.Equal(t, ids[:2], result.Deleted)
	result, err = store.Delete([]string{ids[0], ids[2]})
	require.NoError(t, err)
	assert.Equal(t, []string{ids[0]}, result.Missing)
	assert.Equal(t, []string{ids[2]}, result.Deleted)
	_, err = store.Open(ids[0])
	assert.ErrorIs(t, err, fs.ErrNotExist)
	assert.FileExists(t, filepath.Join(store.Directory, "2026-11-17/notes.json"))
	assert.FileExists(t, filepath.Join(store.Directory, "2026-11-17/.rawdata-pending"))
}

func TestRawdataFileManagementRejectsLinksAndReportsPartialDeletion(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("symlink creation requires a Windows privilege; exercised on Linux")
	}
	store := FileStore{Directory: t.TempDir()}
	outside := t.TempDir()
	name := "rawdata-080000.000000001-11111111-1111-4111-8111-111111111111.json"
	require.NoError(t, os.WriteFile(filepath.Join(outside, name), []byte("outside-secret"), 0600))
	require.NoError(t, os.Symlink(outside, filepath.Join(store.Directory, "2026-11-16")))
	require.NoError(t, os.Mkdir(filepath.Join(store.Directory, "2026-11-17"), 0700))
	require.NoError(t, os.Symlink(filepath.Join(outside, name), filepath.Join(store.Directory, "2026-11-17", name)))
	good := "2026-11-18/" + name
	require.NoError(t, os.Mkdir(filepath.Join(store.Directory, "2026-11-18"), 0700))
	require.NoError(t, os.WriteFile(filepath.Join(store.Directory, good), []byte("{}"), 0600))
	page, err := store.List(t.Context(), "", 0, 20)
	require.NoError(t, err)
	require.Len(t, page.Items, 1)
	assert.Equal(t, good, page.Items[0].ID)
	bad := []string{"2026-11-16/" + name, "2026-11-17/" + name}
	for _, id := range bad {
		_, err := store.Open(id)
		assert.ErrorIs(t, err, ErrInvalidFile)
	}
	result, err := store.Delete(append(bad, good))
	require.NoError(t, err)
	assert.Equal(t, bad, result.Failed)
	assert.Equal(t, []string{good}, result.Deleted)
	assert.FileExists(t, filepath.Join(outside, name))
}

func logFiles(t *testing.T, dir string) []string {
	t.Helper()
	files, err := filepath.Glob(filepath.Join(dir, "*", "*.json"))
	require.NoError(t, err)
	return files
}

func readRecord(t *testing.T, dir string) []byte {
	t.Helper()
	files := logFiles(t, dir)
	require.Len(t, files, 1)
	data, err := os.ReadFile(files[0])
	require.NoError(t, err)
	require.True(t, gjson.ValidBytes(data), string(data))
	return data
}

func recordingTransport(t *testing.T) *Transport {
	t.Helper()
	return &Transport{Base: http.DefaultTransport, Directory: t.TempDir(), Metadata: Metadata{UserID: 12, Group: "vip", Model: "alias", UpstreamModel: "vendor", RequestID: "request-1"}, Config: rawdata_setting.Config{Enabled: true, Groups: []string{"vip"}, Models: []string{"alias"}, MaxBodyMB: 1}}
}

func TestRawdataSettingsAndExclusions(t *testing.T) {
	config, err := rawdata_setting.Parse(`{"enabled":true,"groups":["vip"],"models":["alias"],"excluded_user_ids":[13],"max_body_mb":64}`)
	require.NoError(t, err)
	for _, tc := range []struct {
		name         string
		user         int
		group, model string
		match        bool
	}{
		{"match", 12, "vip", "alias", true}, {"excluded", 13, "vip", "alias", false}, {"other group", 12, "default", "alias", false}, {"mapped model", 12, "vip", "vendor", false}, {"case", 12, "vip", "Alias", false}, {"no user", 0, "vip", "alias", false},
	} {
		t.Run(tc.name, func(t *testing.T) { assert.Equal(t, tc.match, config.Matches(tc.user, tc.group, tc.model)) })
	}
	for _, raw := range []string{`null`, `{}`, `{"enabled":true,"groups":[],"models":["alias"],"max_body_mb":64}`, `{"max_body_mb":0}`, `{"max_body_mb":1025}`, `{"max_body_mb":1,"excluded_user_ids":[0]}`, `{"max_body_mb":1,"groups":[" "]}`} {
		_, err := rawdata_setting.Parse(raw)
		assert.Error(t, err, raw)
	}
}

func TestRawdataPreservesBodiesAndRedactsCredentials(t *testing.T) {
	requestBody := " {\n \"model\":\"vendor\", \"extra\": {\"n\":9007199254740993,\"zero\":0,\"flag\":false,\"nil\":null},\"api_key\":\"body-secret\",\"Api-Key\":\"duplicate-secret\",\"api_key\":\"other-secret\",\"nested\":[{\"x-api-key\":\"nested-secret\"}],\"text\":\"hello\"\n} "
	responseBody := `{ "choices":[], "usage":{"tokens":123}, "vendor_field":[1,2], "echo":"upstream-secret body-secret client-secret", "access_token":"response-secret", "keep":"unchanged" }`
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, err := io.ReadAll(r.Body)
		require.NoError(t, err)
		assert.Equal(t, requestBody, string(body))
		assert.Equal(t, "Bearer upstream-secret", r.Header.Get("Authorization"))
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Set-Cookie", "session=response-cookie")
		w.WriteHeader(http.StatusBadRequest)
		_, _ = io.WriteString(w, responseBody)
	}))
	defer server.Close()
	transport := recordingTransport(t)
	transport.Secrets = []string{"upstream-secret", "client-secret"}
	client := &http.Client{Transport: transport}
	req, err := http.NewRequest(http.MethodPost, server.URL+"/chat?key=query-secret&keep=a%20b", strings.NewReader(requestBody))
	require.NoError(t, err)
	req.Header.Set("Authorization", "Bearer upstream-secret")
	req.Header.Set("X-Custom-Key", "upstream-secret")
	req.Header.Set("Content-Type", "application/json")
	resp, err := client.Do(req)
	require.NoError(t, err)
	data, err := io.ReadAll(resp.Body)
	require.NoError(t, err)
	require.NoError(t, resp.Body.Close())
	require.NoError(t, resp.Body.Close())
	assert.Equal(t, responseBody, string(data))
	log := readRecord(t, transport.Directory)
	store := FileStore{Directory: transport.Directory}
	page, err := store.List(t.Context(), "", 0, 20)
	require.NoError(t, err)
	require.Len(t, page.Items, 1, "new recordings must appear in file management")
	file, err := store.Open(page.Items[0].ID)
	require.NoError(t, err)
	download, err := io.ReadAll(file)
	require.NoError(t, err)
	require.NoError(t, file.Close())
	assert.Equal(t, log, download)
	for _, secret := range []string{"upstream-secret", "client-secret", "body-secret", "other-secret", "duplicate-secret", "nested-secret", "response-secret", "query-secret", "response-cookie"} {
		assert.NotContains(t, string(log), secret)
	}
	assert.Contains(t, string(log), `"n":9007199254740993`)
	assert.Equal(t, "hello", gjson.GetBytes(log, "Request.text").Str)
	assert.Equal(t, "[REDACTED]", gjson.GetBytes(log, "Request.nested.0.x-api-key").Str)
	assert.Contains(t, string(log), " {\n \"model\":\"vendor\"")
	assert.Equal(t, int64(400), gjson.GetBytes(log, "status").Int())
	assert.True(t, gjson.GetBytes(log, "response_meta.complete").Bool())
	assert.Contains(t, gjson.GetBytes(log, "url").Str, "keep=a%20b")
}

func TestRawdataStreamPreservesEventsAndDoesNotBufferDelivery(t *testing.T) {
	first := ": heartbeat\n\nevent: message\ndata: {\"delta\":\"first\",\"api_key\":\"stream-secret\"}\n\n"
	last := "data: {\"delta\":\"second\",\"unknown\":false}\n\ndata: [DONE]\n\n"
	release := make(chan struct{})
	var once sync.Once
	unblock := func() { once.Do(func() { close(release) }) }
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		_, _ = io.WriteString(w, first)
		w.(http.Flusher).Flush()
		<-release
		_, _ = io.WriteString(w, last)
	}))
	defer server.Close()
	defer unblock()
	transport := recordingTransport(t)
	resp, err := (&http.Client{Transport: transport}).Get(server.URL)
	require.NoError(t, err)
	buffer := make([]byte, len(first))
	_, err = io.ReadFull(resp.Body, buffer)
	require.NoError(t, err)
	assert.Equal(t, first, string(buffer))
	assert.Empty(t, logFiles(t, transport.Directory))
	unblock()
	remaining, err := io.ReadAll(resp.Body)
	require.NoError(t, err)
	assert.Equal(t, last, string(remaining))
	require.NoError(t, resp.Body.Close())
	log := readRecord(t, transport.Directory)
	assert.Equal(t, strings.ReplaceAll(first, "stream-secret", masked)+last, gjson.GetBytes(log, "Response").Str)
	assert.Equal(t, "text", gjson.GetBytes(log, "response_meta.body_encoding").Str)
	assert.True(t, gjson.GetBytes(log, "response_meta.complete").Bool())
}

type testTransport func(*http.Request) (*http.Response, error)

func (fn testTransport) RoundTrip(req *http.Request) (*http.Response, error) { return fn(req) }

func TestRawdataOmissionAndInterruptedResponse(t *testing.T) {
	for _, tc := range []struct {
		name, body, encoding, omitted string
		partial                       bool
	}{
		{"oversize", strings.Repeat("x", (1<<20)+1), "", "body_size_limit", false},
		{"compressed", "gzip-content", "gzip", "encoded_body", false},
		{"interrupted", "data: first\n\ndata: second\n\n", "", "", true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			transport := recordingTransport(t)
			transport.Base = testTransport(func(req *http.Request) (*http.Response, error) {
				return &http.Response{StatusCode: 200, Header: http.Header{"Content-Encoding": []string{tc.encoding}}, Body: io.NopCloser(strings.NewReader(tc.body)), ContentLength: -1}, nil
			})
			req, err := http.NewRequest(http.MethodGet, "https://example.test", nil)
			require.NoError(t, err)
			resp, err := transport.RoundTrip(req)
			require.NoError(t, err)
			if tc.partial {
				_, err = resp.Body.Read(make([]byte, 5))
			} else {
				_, err = io.Copy(io.Discard, resp.Body)
			}
			require.NoError(t, err)
			require.NoError(t, resp.Body.Close())
			log := readRecord(t, transport.Directory)
			assert.False(t, gjson.GetBytes(log, "response_meta.complete").Bool())
			assert.Equal(t, tc.omitted, gjson.GetBytes(log, "response_meta.omitted").Str)
			if tc.omitted != "" {
				assert.Equal(t, "null", gjson.GetBytes(log, "Response").Raw)
			}
		})
	}
}

func TestRawdataFilterBypassAndTransportFailure(t *testing.T) {
	for _, excluded := range []bool{true, false} {
		transport := recordingTransport(t)
		if excluded {
			transport.Config.ExcludedUserIDs = []int{12}
		}
		transport.Base = testTransport(func(req *http.Request) (*http.Response, error) { return nil, errors.New("secret error details") })
		req, err := http.NewRequest(http.MethodPost, "https://example.test", strings.NewReader(`{"input":"hello"}`))
		require.NoError(t, err)
		_, err = transport.RoundTrip(req)
		require.Error(t, err)
		if excluded {
			assert.Empty(t, logFiles(t, transport.Directory))
			continue
		}
		log := readRecord(t, transport.Directory)
		assert.True(t, gjson.GetBytes(log, "transport_error").Bool())
		assert.Equal(t, "hello", gjson.GetBytes(log, "Request.input").Str)
		assert.NotContains(t, string(log), "secret error details")
	}
}

func TestRawdataRedactsEscapedJSONAndFormCredentials(t *testing.T) {
	for _, tc := range []struct{ body, secret string }{
		{`{"api\u005fkey":"nested-secret","text":"hello"}`, "nested-secret"},
		{`{"outer":{"Authorization":{"token":"structured-secret"}},"extra":false}`, "structured-secret"},
		{`{"text":"known-\u0073ecret"}`, "known-secret"},
		{`{"known-secret":"value"}`, "known-secret"},
		{`{"url":"https://example.test?key=url-secret&keep=yes"}`, "url-secret"},
		{`{"api_key":"partial-secret"`, "partial-secret"},
		{`data: {"api\u005fkey":"escaped-partial-secret"`, "escaped-partial-secret"},
		{"api_key=form-secret&message=hello", "form-secret"},
		{"--boundary\r\nContent-Disposition: form-data; name=\"api_key\"\r\n\r\nmultipart-secret\r\n--boundary--\r\n", "multipart-secret"},
	} {
		t.Run(tc.secret, func(t *testing.T) {
			r := &redactor{}
			r.add("known-secret")
			r.prepare()
			clean := r.body([]byte(tc.body))
			assert.NotContains(t, string(clean), tc.secret)
			if gjson.Valid(tc.body) {
				assert.True(t, gjson.ValidBytes(clean), string(clean))
			}
		})
	}
}

func TestRawdataWaitsForRequestCloseAndKeepsNonReplayableBody(t *testing.T) {
	transport := recordingTransport(t)
	var outbound io.ReadCloser
	transport.Base = testTransport(func(req *http.Request) (*http.Response, error) {
		outbound = req.Body
		return &http.Response{StatusCode: 200, Header: http.Header{}, Body: io.NopCloser(strings.NewReader(`{}`)), ContentLength: 2}, nil
	})
	req, err := http.NewRequest(http.MethodPost, "https://example.test", io.NopCloser(bytes.NewBufferString(`{"extra":true}`)))
	require.NoError(t, err)
	resp, err := transport.RoundTrip(req)
	require.NoError(t, err)
	_, err = io.Copy(io.Discard, resp.Body)
	require.NoError(t, err)
	require.NoError(t, resp.Body.Close())
	assert.Empty(t, logFiles(t, transport.Directory))
	data, err := io.ReadAll(outbound)
	require.NoError(t, err)
	require.NoError(t, outbound.Close())
	assert.Equal(t, `{"extra":true}`, string(data))
	log := readRecord(t, transport.Directory)
	assert.True(t, gjson.GetBytes(log, "request_meta.complete").Bool())
	var decoded map[string]any
	require.NoError(t, common.Unmarshal(log, &decoded))
}

func TestRawdataFormSecretsAreAlsoRemovedFromResponseEchoes(t *testing.T) {
	transport := recordingTransport(t)
	transport.Base = testTransport(func(req *http.Request) (*http.Response, error) {
		return &http.Response{StatusCode: 200, Header: http.Header{}, Body: io.NopCloser(strings.NewReader(`{"echo":"form-secret","api_key":["array-secret"],"other_echo":"array-secret"}`)), ContentLength: -1}, nil
	})
	req, err := http.NewRequest(http.MethodPost, "https://example.test", strings.NewReader("api%5fkey=form-secret&prompt=hello%20world"))
	require.NoError(t, err)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := transport.RoundTrip(req)
	require.NoError(t, err)
	_, err = io.Copy(io.Discard, resp.Body)
	require.NoError(t, err)
	require.NoError(t, resp.Body.Close())
	data := readRecord(t, transport.Directory)
	assert.NotContains(t, string(data), "form-secret")
	assert.NotContains(t, string(data), "array-secret")
	assert.Contains(t, gjson.GetBytes(data, "Request").Str, "prompt=hello%20world")
}

func TestRawdataWriteFailureDoesNotFailUpstreamResponse(t *testing.T) {
	transport := recordingTransport(t)
	transport.Directory = filepath.Join(transport.Directory, "not-a-directory")
	require.NoError(t, os.WriteFile(transport.Directory, []byte("fixture"), 0600))
	transport.Base = testTransport(func(req *http.Request) (*http.Response, error) {
		return &http.Response{StatusCode: 200, Header: http.Header{}, Body: io.NopCloser(strings.NewReader(`{"answer":"ok"}`)), ContentLength: -1}, nil
	})
	req, err := http.NewRequest(http.MethodGet, "https://example.test", nil)
	require.NoError(t, err)
	resp, err := transport.RoundTrip(req)
	require.NoError(t, err)
	data, err := io.ReadAll(resp.Body)
	require.NoError(t, err)
	require.NoError(t, resp.Body.Close())
	assert.Equal(t, `{"answer":"ok"}`, string(data))
}

func TestRawdataKeepsToolSchemasAndNonCredentialScalars(t *testing.T) {
	body := ` { "tools":[{"parameters":{"type":"object","properties":{"api_key":{"type":"string","description":"API credential"}}}}], "usage":{"token":123}, "flag":false } `
	r := &redactor{}
	r.discover(gjson.Parse(body))
	r.prepare()
	assert.Equal(t, body, string(r.body([]byte(body))))
}
