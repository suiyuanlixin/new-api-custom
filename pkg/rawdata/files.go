package rawdata

import (
	"context"
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
)

var ErrInvalidFile = errors.New("invalid rawdata file")
var rawdataFilename = regexp.MustCompile(`^rawdata-[0-9]{6}\.[0-9]{9}-[0-9a-f]{64}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jsonl?$`)
var legacyRawdataFilename = regexp.MustCompile(`^rawdata-[0-9]{6}\.[0-9]{9}(?:-[0-9a-f]{16})?-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jsonl?$`)
var legacyRawdataTemporary = regexp.MustCompile(`^\.rawdata-[0-9]+$`)

func Directory() string {
	logDirectory := *common.LogDir
	if logDirectory == "" {
		logDirectory = "./logs"
	}
	return filepath.Join(logDirectory, "rawdata")
}

type FileInfo struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Model     string    `json:"model"`
	Size      int64     `json:"size"`
	CreatedAt time.Time `json:"created_at"`
}

type FilePage struct {
	Items     []FileInfo `json:"items"`
	Models    []string   `json:"models"`
	Total     int        `json:"total"`
	TotalSize int64      `json:"total_size"`
}

type DeleteResult struct {
	Deleted []string `json:"deleted"`
	Missing []string `json:"missing"`
	Failed  []string `json:"failed"`
}

// FileStore manages only completed recorder files. os.Root keeps all operations
// inside the configured directory even if a path is replaced during a request.
type FileStore struct{ Directory string }

func fileTimestamp(id string) (time.Time, error) {
	day, name, ok := strings.Cut(id, "/")
	if !ok || !rawdataFilename.MatchString(name) {
		return time.Time{}, ErrInvalidFile
	}
	stamp, err := time.Parse("2006-01-02/150405.000000000", day+"/"+name[8:24])
	if err != nil || stamp.Format("2006-01-02") != day {
		return time.Time{}, ErrInvalidFile
	}
	return stamp, nil
}

func (s FileStore) List(ctx context.Context, day, model string, offset, limit int) (FilePage, error) {
	page := FilePage{Items: []FileInfo{}, Models: []string{}}
	if offset < 0 || limit < 1 || limit > 100 || len(model) > 256 {
		return page, ErrInvalidFile
	}
	if day != "" {
		date, err := time.Parse(time.DateOnly, day)
		if err != nil || date.Format(time.DateOnly) != day {
			return page, ErrInvalidFile
		}
	}
	root, err := os.OpenRoot(s.Directory)
	if errors.Is(err, fs.ErrNotExist) {
		return page, nil
	}
	if err != nil {
		return page, err
	}
	defer root.Close()
	days, err := fs.ReadDir(root.FS(), ".")
	if err != nil {
		return page, err
	}
	var files []FileInfo
	modelNames := make(map[string]string)
	available := make(map[string]bool)
	for _, dir := range days {
		if !dir.IsDir() || (day != "" && dir.Name() != day) {
			continue
		}
		if date, err := time.Parse(time.DateOnly, dir.Name()); err != nil || date.Format(time.DateOnly) != dir.Name() {
			continue
		}
		entries, err := fs.ReadDir(root.FS(), dir.Name())
		if errors.Is(err, fs.ErrNotExist) {
			continue
		}
		if err != nil {
			return page, err
		}
		for _, entry := range entries {
			if err := ctx.Err(); err != nil {
				return page, err
			}
			id := dir.Name() + "/" + entry.Name()
			stamp, err := fileTimestamp(id)
			if err != nil || !entry.Type().IsRegular() {
				continue
			}
			info, err := entry.Info()
			if errors.Is(err, fs.ErrNotExist) {
				continue
			}
			if err != nil {
				return page, err
			}
			if !info.Mode().IsRegular() {
				continue
			}
			key := entry.Name()[25:89]
			name, exists := modelNames[key]
			if !exists {
				name, err = recordingModel(root, key)
				if errors.Is(err, fs.ErrNotExist) {
					continue
				}
				if err != nil {
					return page, err
				}
				modelNames[key] = name
			}
			available[name] = true
			if model != "" && model != name {
				continue
			}
			files = append(files, FileInfo{ID: id, Name: entry.Name(), Model: name, Size: info.Size(), CreatedAt: stamp})
			page.TotalSize += info.Size()
		}
	}
	for name := range available {
		page.Models = append(page.Models, name)
	}
	slices.Sort(page.Models)
	slices.SortFunc(files, func(a, b FileInfo) int { return strings.Compare(b.ID, a.ID) })
	page.Total = len(files)
	start := min(offset, len(files))
	end := start + min(limit, len(files)-start)
	page.Items = append(page.Items, files[start:end]...)
	return page, nil
}

// RemoveLegacyFiles removes only recorder-owned files from the old format.
// New model-indexed filenames cannot match these patterns. No links are followed.
func (s FileStore) RemoveLegacyFiles() (int, error) {
	jsonlSegments.Lock()
	defer jsonlSegments.Unlock()
	root, err := os.OpenRoot(s.Directory)
	if errors.Is(err, fs.ErrNotExist) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	defer root.Close()
	days, err := fs.ReadDir(root.FS(), ".")
	if err != nil {
		return 0, err
	}
	removed := 0
	for _, dir := range days {
		if !dir.IsDir() {
			continue
		}
		date, err := time.Parse(time.DateOnly, dir.Name())
		if err != nil || date.Format(time.DateOnly) != dir.Name() {
			continue
		}
		entries, err := fs.ReadDir(root.FS(), dir.Name())
		if errors.Is(err, fs.ErrNotExist) {
			continue
		}
		if err != nil {
			return removed, err
		}
		for _, entry := range entries {
			if !entry.Type().IsRegular() || (!legacyRawdataFilename.MatchString(entry.Name()) && !legacyRawdataTemporary.MatchString(entry.Name())) {
				continue
			}
			id := dir.Name() + "/" + entry.Name()
			info, err := root.Lstat(id)
			if errors.Is(err, fs.ErrNotExist) {
				continue
			}
			if err != nil {
				return removed, err
			}
			if !info.Mode().IsRegular() {
				continue
			}
			if err := root.Remove(id); errors.Is(err, fs.ErrNotExist) {
				continue
			} else if err != nil {
				return removed, err
			}
			removed++
		}
		// Remove only empty directories; active dates and unrelated files remain.
		_ = root.Remove(dir.Name())
	}
	return removed, nil
}

// Validate the date directory and file as well as the identifier. Symlinks and
// special files are never presented as downloadable or removable recordings.
func recordingInfo(root *os.Root, id string) (fs.FileInfo, error) {
	if _, err := fileTimestamp(id); err != nil {
		return nil, err
	}
	day, _, _ := strings.Cut(id, "/")
	dir, err := root.Lstat(day)
	if err != nil {
		return nil, err
	}
	if !dir.IsDir() {
		return nil, ErrInvalidFile
	}
	info, err := root.Lstat(id)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() {
		return nil, ErrInvalidFile
	}
	return info, nil
}

// FileSnapshot never grows while being downloaded, even if the recorder is
// appending to the same JSONL file. Its length ends at a complete record.
type FileSnapshot struct {
	*io.SectionReader
	file *os.File
}

func (s *FileSnapshot) Close() error { return s.file.Close() }

func (s FileStore) Open(id string) (*FileSnapshot, error) {
	jsonlSegments.Lock()
	defer jsonlSegments.Unlock()
	if _, err := fileTimestamp(id); err != nil {
		return nil, err
	}
	root, err := os.OpenRoot(s.Directory)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	info, err := recordingInfo(root, id)
	if err != nil {
		return nil, err
	}
	file, err := root.Open(id)
	if err != nil {
		return nil, err
	}
	opened, err := file.Stat()
	if err != nil || !opened.Mode().IsRegular() || !os.SameFile(info, opened) {
		_ = file.Close()
		return nil, ErrInvalidFile
	}
	size := opened.Size()
	if strings.HasSuffix(id, ".jsonl") {
		size, err = completeJSONLSize(file, size)
		if err != nil {
			_ = file.Close()
			return nil, err
		}
	}
	return &FileSnapshot{SectionReader: io.NewSectionReader(file, 0, size), file: file}, nil
}

func (s FileStore) Delete(ids []string) (DeleteResult, error) {
	jsonlSegments.Lock()
	defer jsonlSegments.Unlock()
	result := DeleteResult{Deleted: []string{}, Missing: []string{}, Failed: []string{}}
	if len(ids) == 0 || len(ids) > 100 {
		return result, ErrInvalidFile
	}
	// Validate the entire batch before removing anything.
	for _, id := range ids {
		if _, err := fileTimestamp(id); err != nil {
			return result, err
		}
	}
	root, err := os.OpenRoot(s.Directory)
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return result, err
	}
	if root != nil {
		defer root.Close()
	}
	seen := make(map[string]bool, len(ids))
	for _, id := range ids {
		if seen[id] {
			continue
		}
		seen[id] = true
		if root == nil {
			result.Missing = append(result.Missing, id)
			continue
		}
		_, err := recordingInfo(root, id)
		if err == nil {
			err = root.Remove(id)
		}
		switch {
		case err == nil:
			result.Deleted = append(result.Deleted, id)
		case errors.Is(err, fs.ErrNotExist):
			result.Missing = append(result.Missing, id)
		default:
			result.Failed = append(result.Failed, id)
		}
	}
	return result, nil
}
