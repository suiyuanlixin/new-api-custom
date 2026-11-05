package ratio_setting

import (
	"errors"
	"math"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/config"
	"github.com/QuantumNous/new-api/types"
)

var defaultGroupRatio = map[string]float64{
	common.DefaultGroup: 1,
	"vip":               1,
	"svip":              1,
}

var groupRatioMap = types.NewRWMap[string, float64]()

var defaultGroupGroupRatio = map[string]map[string]float64{
	"vip": {
		"edit_this": 0.9,
	},
}

var groupGroupRatioMap = types.NewRWMap[string, map[string]float64]()

var userGroupRatioMap = types.NewRWMap[string, map[string]float64]()

const UserGroupRatioOption = "UserGroupRatio"

// ParseUserGroupRatios validates the complete replacement before publishing it.
// User IDs remain stable when an account is renamed; zero is a valid free ratio.
func ParseUserGroupRatios(value string) (map[string]map[string]float64, error) {
	var rules map[string]map[string]*float64
	if err := common.UnmarshalJsonStr(value, &rules); err != nil || rules == nil {
		return nil, common.NewMessage("User ratios must be a JSON object keyed by user ID")
	}
	parsed := make(map[string]map[string]float64, len(rules))
	for id, groups := range rules {
		userID, err := strconv.Atoi(id)
		if err != nil || userID <= 0 || strconv.Itoa(userID) != id || int64(userID) > 9007199254740991 || groups == nil {
			return nil, common.NewMessage("User ratio rules require positive integer user IDs and group objects")
		}
		parsed[id] = make(map[string]float64, len(groups))
		for group, ratio := range groups {
			if strings.TrimSpace(group) == "" || group != strings.TrimSpace(group) || group == common.AutoGroup || ratio == nil || *ratio < 0 || math.IsNaN(*ratio) || math.IsInf(*ratio, 0) {
				return nil, common.NewMessage("User ratios require billing group names and finite non-negative ratios")
			}
			parsed[id][group] = *ratio
		}
	}
	return parsed, nil
}

func UserGroupRatio2JSONString() string {
	return userGroupRatioMap.MarshalJSONString()
}

func UpdateUserGroupRatioByJSONString(value string) error {
	rules, err := ParseUserGroupRatios(value)
	if err != nil {
		return err
	}
	// Unmarshal only validated JSON into the synchronized map in one replacement.
	encoded, err := common.Marshal(rules)
	if err != nil {
		return err
	}
	return userGroupRatioMap.UnmarshalJSON(encoded)
}

// ResolveGroupRatio returns the one effective ratio, never a product of rules.
func ResolveGroupRatio(userID int, userGroup, usingGroup string) (float64, bool) {
	if userID > 0 {
		if groups, ok := userGroupRatioMap.Get(strconv.Itoa(userID)); ok {
			if ratio, ok := groups[usingGroup]; ok {
				return ratio, true
			}
		}
	}
	if ratio, ok := GetGroupGroupRatio(userGroup, usingGroup); ok {
		return ratio, true
	}
	return GetGroupRatio(usingGroup), false
}

var defaultGroupSpecialUsableGroup = map[string]map[string]string{}

type GroupRatioSetting struct {
	GroupRatio              *types.RWMap[string, float64]            `json:"group_ratio"`
	GroupGroupRatio         *types.RWMap[string, map[string]float64] `json:"group_group_ratio"`
	GroupSpecialUsableGroup *types.RWMap[string, map[string]string]  `json:"group_special_usable_group"`
}

var groupRatioSetting GroupRatioSetting

func init() {
	groupSpecialUsableGroup := types.NewRWMap[string, map[string]string]()
	groupSpecialUsableGroup.AddAll(defaultGroupSpecialUsableGroup)

	groupRatioMap.AddAll(defaultGroupRatio)
	groupGroupRatioMap.AddAll(defaultGroupGroupRatio)

	groupRatioSetting = GroupRatioSetting{
		GroupSpecialUsableGroup: groupSpecialUsableGroup,
		GroupRatio:              groupRatioMap,
		GroupGroupRatio:         groupGroupRatioMap,
	}

	config.GlobalConfig.Register("group_ratio_setting", &groupRatioSetting)
}

func GetGroupRatioSetting() *GroupRatioSetting {
	if groupRatioSetting.GroupSpecialUsableGroup == nil {
		groupRatioSetting.GroupSpecialUsableGroup = types.NewRWMap[string, map[string]string]()
		groupRatioSetting.GroupSpecialUsableGroup.AddAll(defaultGroupSpecialUsableGroup)
	}
	return &groupRatioSetting
}

func GetGroupRatioCopy() map[string]float64 {
	return groupRatioMap.ReadAll()
}

func ContainsGroupRatio(name string) bool {
	_, ok := groupRatioMap.Get(name)
	return ok
}

func GroupRatio2JSONString() string {
	return groupRatioMap.MarshalJSONString()
}

func UpdateGroupRatioByJSONString(jsonStr string) error {
	return types.LoadFromJsonString(groupRatioMap, jsonStr)
}

func GetGroupRatio(name string) float64 {
	ratio, ok := groupRatioMap.Get(name)
	if !ok {
		common.SysLog(common.LogText("group ratio not found: %s", name))
		return 1
	}
	return ratio
}

func GetGroupGroupRatio(userGroup, usingGroup string) (float64, bool) {
	gp, ok := groupGroupRatioMap.Get(userGroup)
	if !ok {
		return -1, false
	}
	ratio, ok := gp[usingGroup]
	if !ok {
		return -1, false
	}
	return ratio, true
}

func GroupGroupRatio2JSONString() string {
	return groupGroupRatioMap.MarshalJSONString()
}

func UpdateGroupGroupRatioByJSONString(jsonStr string) error {
	return types.LoadFromJsonString(groupGroupRatioMap, jsonStr)
}

func CheckGroupRatio(jsonStr string) error {
	checkGroupRatio := make(map[string]float64)
	err := common.Unmarshal([]byte(jsonStr), &checkGroupRatio)
	if err != nil {
		return err
	}
	for name, ratio := range checkGroupRatio {
		if ratio < 0 {
			return errors.New("group ratio must be not less than 0: " + name)
		}
	}
	return nil
}
