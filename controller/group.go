package controller

import (
	"net/http"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/ratio_setting"

	"github.com/gin-gonic/gin"
)

func GetGroups(c *gin.Context) {
	groupNames := make([]string, 0)
	for groupName := range ratio_setting.GetGroupRatioCopy() {
		if groupName == common.AutoGroup {
			continue
		}
		groupNames = append(groupNames, groupName)
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data":    groupNames,
	})
}

func GetUserGroups(c *gin.Context) {
	usableGroups := make(map[string]map[string]any)
	userGroup := ""
	// /api/user/groups is public, so anonymous requests have no user id and use the public groups
	userID := c.GetInt("id")
	if group := c.GetString("team_group"); group != "" {
		userID = 0
		userGroup = group
	} else if userID > 0 {
		userGroup, _ = model.GetUserGroup(userID, false)
	}
	userUsableGroups := service.GetUserUsableGroups(userGroup)
	groupTags := setting.GetGroupTagsCopy()
	for groupName := range ratio_setting.GetGroupRatioCopy() {
		if groupName == common.AutoGroup {
			continue
		}
		// UserUsableGroups contains the groups that the user can use
		if desc, ok := userUsableGroups[groupName]; ok {
			usableGroups[groupName] = map[string]any{
				"ratio": service.GetUserGroupRatio(userID, userGroup, groupName),
				"desc":  desc,
				"tag":   groupTags[groupName],
			}
		}
	}
	if setting.AutoGroupEnabled {
		usableGroups[common.AutoGroup] = map[string]any{
			"ratio": "Auto",
			"desc":  setting.AutoGroupDescription,
		}
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data":    usableGroups,
	})
}
