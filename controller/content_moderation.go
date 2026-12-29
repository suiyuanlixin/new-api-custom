package controller

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func ContentModerationSettings(c *gin.Context) {
	if !requireContentModerationSession(c) {
		return
	}
	switch c.Request.Method {
	case http.MethodGet:
		common.ApiSuccess(c, model.GetContentModerationSettings())
	case http.MethodPut:
		var settings model.ContentModerationSettings
		if err := common.DecodeJson(c.Request.Body, &settings); err != nil {
			common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid parameters"))
			return
		}
		if err := model.UpdateContentModerationSettings(settings); err != nil {
			common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid content moderation settings"))
			return
		}
		common.ApiSuccess(c, settings)
	default:
		c.AbortWithStatus(http.StatusMethodNotAllowed)
	}
}

func ListContentModerationViolations(c *gin.Context) {
	if !requireContentModerationSession(c) {
		return
	}
	page, pageErr := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, sizeErr := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	userID, userErr := strconv.Atoi(c.DefaultQuery("user_id", "0"))
	group := strings.TrimSpace(c.Query("group"))
	var banned *bool
	if value, exists := c.GetQuery("banned"); exists {
		parsed, err := strconv.ParseBool(value)
		if err != nil {
			common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid parameters"))
			return
		}
		banned = &parsed
	}
	if pageErr != nil || sizeErr != nil || userErr != nil || page < 1 || page > 10000000 || pageSize < 1 || pageSize > 100 || len(group) > 64 {
		common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid parameters"))
		return
	}
	result, err := model.ListContentModerationViolations(c.Request.Context(), page, pageSize, userID, group, banned)
	if err != nil {
		common.ApiErrorStatus(c, http.StatusInternalServerError, common.NewMessage("Failed to load content moderation violations"))
		return
	}
	common.ApiSuccess(c, result)
}

func GetContentModerationViolation(c *gin.Context) {
	if !requireContentModerationSession(c) {
		return
	}
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid content moderation violation"))
		return
	}
	violation, err := model.GetContentModerationViolation(id)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			common.ApiErrorStatus(c, http.StatusNotFound, common.NewMessage("Content moderation violation not found"))
		} else {
			common.ApiErrorStatus(c, http.StatusInternalServerError, common.NewMessage("Failed to load content moderation violation"))
		}
		return
	}
	common.ApiSuccess(c, violation)
}

func requireContentModerationSession(c *gin.Context) bool {
	c.Header("Cache-Control", "no-store")
	if c.GetInt("role") < common.RoleRootUser {
		common.ApiErrorStatus(c, http.StatusForbidden, common.NewMessage("Insufficient permissions"))
		return false
	}
	if _, ok := middleware.GetSessionAuthIdentity(c); !ok {
		c.JSON(http.StatusForbidden, gin.H{
			"success": false,
			"code":    "AUTH_SESSION_REQUIRED",
			"message": "a dashboard login session is required",
		})
		return false
	}
	return true
}
