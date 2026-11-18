package rawdata

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"io/fs"
	"os"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/google/uuid"
)

// Model names live in a small index so listing large recordings never reads
// conversation bodies. Only already-redacted names are passed by the recorder.
func recordingModel(root *os.Root, key string) (string, error) {
	dir, err := root.Lstat(".models")
	if err != nil {
		return "", err
	}
	if !dir.IsDir() {
		return "", ErrInvalidFile
	}
	name := ".models/" + key + ".json"
	info, err := root.Lstat(name)
	if err != nil {
		return "", err
	}
	if !info.Mode().IsRegular() || info.Size() > 4096 {
		return "", ErrInvalidFile
	}
	file, err := root.Open(name)
	if err != nil {
		return "", err
	}
	defer file.Close()
	opened, err := file.Stat()
	if err != nil || !os.SameFile(info, opened) {
		return "", ErrInvalidFile
	}
	data, err := io.ReadAll(io.LimitReader(file, 4097))
	if err != nil {
		return "", err
	}
	var model string
	if len(data) > 4096 || common.Unmarshal(data, &model) != nil || model == "" || len(model) > 256 {
		return "", ErrInvalidFile
	}
	hash := sha256.Sum256([]byte(model))
	if hex.EncodeToString(hash[:]) != key {
		return "", ErrInvalidFile
	}
	return model, nil
}

func (s FileStore) openRecordingDirectory(started time.Time, model string) (*os.Root, string, string, error) {
	if model == "" || len(model) > 256 {
		return nil, "", "", ErrInvalidFile
	}
	if err := os.MkdirAll(s.Directory, 0700); err != nil {
		return nil, "", "", err
	}
	root, err := os.OpenRoot(s.Directory)
	if err != nil {
		return nil, "", "", err
	}
	ready := false
	defer func() {
		if !ready {
			_ = root.Close()
		}
	}()
	day := started.UTC().Format(time.DateOnly)
	for _, dir := range []string{day, ".models"} {
		if err := root.MkdirAll(dir, 0700); err != nil {
			return nil, "", "", err
		}
		info, err := root.Lstat(dir)
		if err != nil {
			return nil, "", "", err
		}
		if !info.IsDir() {
			return nil, "", "", ErrInvalidFile
		}
	}
	hash := sha256.Sum256([]byte(model))
	key := hex.EncodeToString(hash[:])
	_, err = recordingModel(root, key)
	if errors.Is(err, fs.ErrNotExist) {
		data, marshalErr := common.Marshal(model)
		if marshalErr != nil {
			return nil, "", "", marshalErr
		}
		// Publish atomically: another process must never observe a half-written name.
		temp := ".models/.pending-" + uuid.NewString()
		defer root.Remove(temp)
		file, createErr := root.OpenFile(temp, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
		if createErr != nil {
			return nil, "", "", createErr
		}
		n, writeErr := file.Write(data)
		if writeErr == nil && n != len(data) {
			writeErr = io.ErrShortWrite
		}
		if writeErr == nil {
			writeErr = file.Sync()
		}
		closeErr := file.Close()
		if writeErr != nil {
			return nil, "", "", writeErr
		}
		if closeErr != nil {
			return nil, "", "", closeErr
		}
		err = root.Rename(temp, ".models/"+key+".json")
		if err != nil {
			// A concurrent gateway may have published the same name first.
			if _, readErr := recordingModel(root, key); readErr == nil {
				err = nil
			}
		}
	}
	if err != nil {
		return nil, "", "", err
	}
	ready = true
	return root, day, key, nil
}

// WriteRecord atomically publishes a sanitized single-call JSON recording.
func (s FileStore) WriteRecord(started time.Time, model string, data []byte) (string, error) {
	jsonlSegments.Lock()
	defer jsonlSegments.Unlock()
	root, day, key, err := s.openRecordingDirectory(started, model)
	if err != nil {
		return "", err
	}
	defer root.Close()
	name := "rawdata-" + started.UTC().Format("150405.000000000") + "-" + key + "-" + uuid.NewString() + ".json"
	id := day + "/" + name
	temp := day + "/.rawdata-" + uuid.NewString()
	defer root.Remove(temp)
	file, err := root.OpenFile(temp, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return "", err
	}
	n, err := file.Write(data)
	if err == nil && n != len(data) {
		err = io.ErrShortWrite
	}
	if err == nil {
		err = file.Sync()
	}
	closeErr := file.Close()
	if err != nil {
		return "", err
	}
	if closeErr != nil {
		return "", closeErr
	}
	if err := root.Rename(temp, id); err != nil {
		return "", err
	}
	return id, nil
}
