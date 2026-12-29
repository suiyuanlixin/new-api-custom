package system_setting

import "strings"

// ServerAddressBase omits trailing separators for integrations that append a path.
// The ServerAddress option itself retains the exact text entered by the admin.
func ServerAddressBase(configured string) string {
	if base := strings.TrimRight(configured, "/"); base != "" {
		return base
	}
	// A malformed nonempty address must not enable request-derived defaults.
	return configured
}

var ServerAddress = "http://localhost:3000"
var TaskPublicAddress = ""
var WorkerUrl = ""
var WorkerValidKey = ""
var WorkerAllowHttpImageRequestEnabled = false

func EnableWorker() bool {
	return WorkerUrl != ""
}
