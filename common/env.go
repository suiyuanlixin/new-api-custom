package common

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"os"
	"strconv"
	"strings"
)

func GetEnvOrDefault(env string, defaultValue int) int {
	if env == "" || os.Getenv(env) == "" {
		return defaultValue
	}
	num, err := strconv.Atoi(os.Getenv(env))
	if err != nil {
		SysError(LogText("failed to parse %s: %s, using default value: %d", env, err.Error(), defaultValue))
		return defaultValue
	}
	return num
}

func GetEnvOrDefaultString(env string, defaultValue string) string {
	if env == "" || os.Getenv(env) == "" {
		return defaultValue
	}
	return os.Getenv(env)
}

func GetEnvOrDefaultBool(env string, defaultValue bool) bool {
	if env == "" || os.Getenv(env) == "" {
		return defaultValue
	}
	b, err := strconv.ParseBool(os.Getenv(env))
	if err != nil {
		SysError(LogText("failed to parse %s: %s, using default value: %t", env, err.Error(), defaultValue))
		return defaultValue
	}
	return b
}

// LoadTeamKeyEncryptionKey reads a dedicated AES-256 key or reproduces the original
// v1 derivation exactly. Never use the random per-process session default here.
func LoadTeamKeyEncryptionKey() ([]byte, error) {
	if path := os.Getenv("TEAM_KEY_SECRET_FILE"); path != "" {
		data, err := os.ReadFile(path)
		if err != nil {
			return nil, errors.New(LogText("Cannot read TEAM_KEY_SECRET_FILE; restore the original team key file."))
		}
		text := strings.TrimSuffix(strings.TrimSuffix(string(data), "\n"), "\r")
		key, err := hex.DecodeString(text)
		if err != nil || len(key) != 32 {
			return nil, errors.New(LogText("TEAM_KEY_SECRET_FILE must contain 32 bytes encoded as 64 hexadecimal digits."))
		}
		return key, nil
	}
	secret := GetEnvOrDefaultString("CRYPTO_SECRET", os.Getenv("SESSION_SECRET"))
	if len(strings.TrimSpace(secret)) < 32 {
		return nil, errors.New(LogText("Team workspaces require TEAM_KEY_SECRET_FILE or a persistent CRYPTO_SECRET or SESSION_SECRET of at least 32 bytes."))
	}
	// Trimming here would make credentials from an existing installation unreadable.
	key := sha256.Sum256([]byte("team-key:v1:" + secret))
	return key[:], nil
}
