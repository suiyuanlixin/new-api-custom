package setting

import (
	"fmt"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/ratio_setting"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDefaultGroupSettings(t *testing.T) {
	assert.Equal(t, "Default", common.DefaultGroup)
	assert.Equal(t, []string{"Default"}, GetAutoGroups())
	assert.Equal(t, "Default group", GetUserUsableGroupsCopy()["Default"])
	assert.NotContains(t, GetUserUsableGroupsCopy(), "default")
	assert.Equal(t, float64(1), ratio_setting.GetGroupRatioCopy()["Default"])
	assert.NotContains(t, ratio_setting.GetGroupRatioCopy(), "default")
	var topupRatios map[string]float64
	require.NoError(t, common.UnmarshalJsonStr(common.TopupGroupRatio2JSONString(), &topupRatios))
	assert.Equal(t, float64(1), topupRatios["Default"])
	assert.NotContains(t, topupRatios, "default")
}

func TestUpdateGroupTagsKeepsOnlyNonEmptyTags(t *testing.T) {
	original := GroupTags2JSONString()
	t.Cleanup(func() {
		require.NoError(t, UpdateGroupTagsByJSONString(original))
	})

	require.NoError(t, UpdateGroupTagsByJSONString(`{"vip":"Fast","svip":"Ultra Fast","default":""}`))
	assert.Equal(t, map[string]string{"vip": "Fast", "svip": "Ultra Fast"}, GetGroupTagsCopy())
	assert.JSONEq(t, `{"vip":"Fast","svip":"Ultra Fast"}`, GroupTags2JSONString())

	require.NoError(t, UpdateGroupTagsByJSONString(fmt.Sprintf(`{"vip":%q}`, strings.Repeat("快", 24))))
	assert.Equal(t, strings.Repeat("快", 24), GetGroupTagsCopy()["vip"])
}

func TestUpdateGroupTagsRejectsInvalidValuesWithoutChangingState(t *testing.T) {
	original := GroupTags2JSONString()
	t.Cleanup(func() {
		require.NoError(t, UpdateGroupTagsByJSONString(original))
	})
	require.NoError(t, UpdateGroupTagsByJSONString(`{"vip":"Fast"}`))

	for _, value := range []string{
		``,
		`[]`,
		`null`,
		`"Fast"`,
		`{"vip":1}`,
		`{"":"Fast"}`,
		`{" vip":"Fast"}`,
		fmt.Sprintf(`{%q:"Fast"}`, common.AutoGroup),
		fmt.Sprintf(`{"vip":%q}`, strings.Repeat("快", 25)),
	} {
		t.Run(value, func(t *testing.T) {
			assert.Error(t, UpdateGroupTagsByJSONString(value))
			assert.Equal(t, map[string]string{"vip": "Fast"}, GetGroupTagsCopy())
		})
	}
}

func TestUpdateMaxTokenAutoGroupsAcceptsAnyPositiveInteger(t *testing.T) {
	original := GetMaxTokenAutoGroups()
	t.Cleanup(func() {
		require.NoError(t, UpdateMaxTokenAutoGroups(fmt.Sprintf("%d", original)))
	})

	require.NoError(t, UpdateMaxTokenAutoGroups("123456"))
	assert.Equal(t, 123456, GetMaxTokenAutoGroups())
}

func TestUpdateMaxTokenAutoGroupsRejectsInvalidValuesWithoutChangingState(t *testing.T) {
	original := GetMaxTokenAutoGroups()
	for _, value := range []string{"", "0", "-1", "1.5", "not-a-number"} {
		t.Run(value, func(t *testing.T) {
			assert.Error(t, UpdateMaxTokenAutoGroups(value))
			assert.Equal(t, original, GetMaxTokenAutoGroups())
		})
	}
}
