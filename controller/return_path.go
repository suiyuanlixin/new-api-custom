package controller

import (
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/setting/system_setting"

	"github.com/gin-gonic/gin"
)

func paymentReturnPath(suffix string) string {
	base := strings.TrimRight(system_setting.ServerAddress, "/")
	return base + suffix
}

func walletReturnPath(c *gin.Context, personalPath string) string {
	if team := c.GetInt("team_id"); team > 0 {
		return paymentReturnPath("/teams/" + strconv.Itoa(team) + "/wallet")
	}
	return paymentReturnPath(personalPath)
}
