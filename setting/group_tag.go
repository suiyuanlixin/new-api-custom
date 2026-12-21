package setting

import (
	"maps"
	"strings"
	"sync"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
)

// Tags are optional short labels an administrator puts next to a group name.
var groupTags = map[string]string{}
var groupTagsMutex sync.RWMutex

const maxGroupTagLength = 24

// ParseGroupTags validates the complete replacement before publishing it, so a
// rejected save leaves the previous tags in place.
func ParseGroupTags(jsonStr string) (map[string]string, error) {
	var parsed map[string]string
	if err := common.UnmarshalJsonStr(jsonStr, &parsed); err != nil || parsed == nil {
		return nil, common.NewMessage("Group tags must be a JSON object keyed by group name")
	}
	tags := make(map[string]string, len(parsed))
	for group, tag := range parsed {
		if strings.TrimSpace(group) == "" || group != strings.TrimSpace(group) || group == common.AutoGroup {
			return nil, common.NewMessage("Group tags require group names without surrounding spaces")
		}
		if utf8.RuneCountInString(tag) > maxGroupTagLength {
			return nil, common.NewMessage("Group tags must be at most {{max}} characters", map[string]any{"max": maxGroupTagLength})
		}
		if tag == "" {
			continue
		}
		tags[group] = tag
	}
	return tags, nil
}

func GetGroupTagsCopy() map[string]string {
	groupTagsMutex.RLock()
	defer groupTagsMutex.RUnlock()

	copyGroupTags := make(map[string]string)
	maps.Copy(copyGroupTags, groupTags)
	return copyGroupTags
}

func GroupTags2JSONString() string {
	groupTagsMutex.RLock()
	defer groupTagsMutex.RUnlock()

	jsonBytes, err := common.Marshal(groupTags)
	if err != nil {
		common.SysLog(common.LogText("error marshalling group tags: %s", err.Error()))
	}
	return string(jsonBytes)
}

func UpdateGroupTagsByJSONString(jsonStr string) error {
	tags, err := ParseGroupTags(jsonStr)
	if err != nil {
		return err
	}

	groupTagsMutex.Lock()
	defer groupTagsMutex.Unlock()

	groupTags = tags
	return nil
}
