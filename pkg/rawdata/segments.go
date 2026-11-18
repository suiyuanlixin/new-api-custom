package rawdata

import (
	"bytes"
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/google/uuid"
)

type jsonlSegment struct {
	id    string
	day   string
	limit int64
}

// Each process starts a unique segment, so multiple gateway processes never
// append to the same file. No open file handles survive a write.
var jsonlSegments = struct {
	sync.Mutex
	active map[string]jsonlSegment
}{active: make(map[string]jsonlSegment)}

// AppendRecord writes one sanitized exchange per line. Rotate before the next
// record would exceed the target; a single oversized record is kept intact.
func (s FileStore) AppendRecord(started time.Time, data []byte, limit int64) error {
	if limit < 1 {
		return ErrInvalidFile
	}
	line, err := common.CompactJson(data)
	if err != nil {
		return err
	}
	line = append(line, '\n')
	directory, err := filepath.Abs(s.Directory)
	if err != nil {
		return err
	}
	jsonlSegments.Lock()
	defer jsonlSegments.Unlock()
	if err := os.MkdirAll(directory, 0700); err != nil {
		return err
	}
	root, err := os.OpenRoot(directory)
	if err != nil {
		return err
	}
	defer root.Close()
	started = started.UTC()
	day := started.Format(time.DateOnly)
	if err := root.MkdirAll(day, 0700); err != nil {
		return err
	}
	dirInfo, err := root.Lstat(day)
	if err != nil {
		return err
	}
	if !dirInfo.IsDir() {
		return ErrInvalidFile
	}
	segment := jsonlSegments.active[directory]
	var file *os.File
	var size int64
	if segment.day == day && segment.limit == limit {
		info, err := recordingInfo(root, segment.id)
		if err != nil && !errors.Is(err, fs.ErrNotExist) {
			return err
		}
		if err == nil && info.Size()+int64(len(line)) <= limit {
			file, err = root.OpenFile(segment.id, os.O_RDWR|os.O_APPEND, 0600)
			if err != nil {
				return err
			}
			opened, err := file.Stat()
			if err != nil || !opened.Mode().IsRegular() || !os.SameFile(info, opened) {
				_ = file.Close()
				return ErrInvalidFile
			}
			size = opened.Size()
		}
	}
	if file == nil {
		segment = jsonlSegment{day: day, limit: limit, id: day + "/rawdata-" + started.Format("150405.000000000") + "-" + uuid.NewString() + ".jsonl"}
		file, err = root.OpenFile(segment.id, os.O_RDWR|os.O_CREATE|os.O_EXCL, 0600)
		if err != nil {
			return err
		}
	}
	defer file.Close()
	n, err := file.Write(line)
	if err == nil && n != len(line) {
		err = io.ErrShortWrite
	}
	if err == nil {
		err = file.Sync()
	}
	if err != nil {
		// Roll back partial appends and abandon the segment. Snapshot downloads
		// also exclude an incomplete final line left by a process crash.
		_ = file.Truncate(size)
		_ = file.Sync()
		delete(jsonlSegments.active, directory)
		return err
	}
	if err := file.Close(); err != nil {
		delete(jsonlSegments.active, directory)
		return err
	}
	jsonlSegments.active[directory] = segment
	return nil
}

// Newlines occur only between compacted JSONL records. Scan backward in bounded
// blocks to hide a crash-interrupted tail without changing the stored file.
func completeJSONLSize(file *os.File, size int64) (int64, error) {
	buffer := make([]byte, 32*1024)
	for size > 0 {
		length := min(size, int64(len(buffer)))
		start := size - length
		n, err := file.ReadAt(buffer[:length], start)
		if err != nil && err != io.EOF {
			return 0, err
		}
		if index := bytes.LastIndexByte(buffer[:n], '\n'); index >= 0 {
			return start + int64(index) + 1, nil
		}
		size = start
	}
	return 0, nil
}
