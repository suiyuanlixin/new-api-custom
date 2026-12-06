package router

import (
	"github.com/QuantumNous/new-api/controller"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/gin-gonic/gin"
)

func registerTeamRoutes(api *gin.RouterGroup) {
	t := api.Group("/teams", middleware.DisableCache(), middleware.UserAuth(), controller.TeamBrowserSession)
	t.GET("", controller.TeamIndex)
	t.POST("", middleware.UserCriticalRateLimit("team-create"), controller.CreateTeam)
	t.POST("/join", middleware.UserCriticalRateLimit("team-invite"), controller.ApplyTeam)
	one := t.Group("/:teamId")
	one.GET("/models", controller.TeamScope(false), controller.GetUserModels)
	one.GET("/groups", controller.TeamScope(false), controller.GetUserGroups)
	one.GET("/auto-groups", controller.TeamScope(false), controller.GetTokenAutoGroups)
	one.GET("/group-status", controller.TeamScope(false), middleware.HeaderNavModuleAuth("channelStatus"), controller.GetTokenGroupProbeStatus)
	t.GET("/pricing", middleware.RootAuth(), controller.TeamPricingIndex)
	one.PATCH("/pricing", middleware.RootAuth(), controller.ChangeTeamPricing)
	t.GET("/transfers", controller.PersonalTeamTransfers)
	one.GET("/view/:panel", controller.GetTeamPanel)
	one.GET("/console/:resource", controller.TeamConsoleData)
	one.POST("/console/keys/search", controller.SearchTeamConsoleKeys)
	one.PATCH("/settings", controller.SaveTeamSettings)
	one.POST("/invitations", middleware.UserCriticalRateLimit("team-invite"), controller.ManageTeamInvitation)
	one.POST("/requests/:requestId", middleware.UserCriticalRateLimit("team-invite"), controller.ResolveTeamInvite)
	one.PATCH("/members/:memberId", controller.ManageTeamMember)
	one.POST("/keys", middleware.UserCriticalRateLimit("team-keys"), controller.TeamKeys)
	one.POST("/owner-actions", middleware.UserCriticalRateLimit("team-owner"), controller.TeamOwnerAction)
	one.POST("/redeem", middleware.UserCriticalRateLimit("team-redeem"), controller.TeamRedemption)
	tickets := one.Group("/tickets", controller.TeamScope(false))
	viewer := controller.TicketAPI{}
	tickets.GET("", viewer.List)
	tickets.POST("", controller.CreateSupportTicket)
	tickets.GET("/:id", viewer.Detail)
	tickets.POST("/:id/replies", viewer.Reply)
	tickets.POST("/:id/close", viewer.Close)
	tickets.GET("/:id/attachments/:attachment", viewer.Screenshot)
	pay := one.Group("/billing", controller.TeamScope(true), middleware.UserCriticalRateLimit("team-payment"))
	pay.GET("/history", controller.GetUserTopUps)
	pay.GET("/info", controller.GetTopUpInfo)
	pay.POST("/pay", controller.RequestEpay)
	pay.POST("/amount", controller.RequestAmount)
	pay.POST("/stripe/pay", controller.RequestStripePay)
	pay.POST("/stripe/amount", controller.RequestStripeAmount)
	pay.POST("/creem/pay", controller.RequestCreemPay)
	pay.POST("/waffo/pay", controller.RequestWaffoPay)
	pay.POST("/waffo/amount", controller.RequestWaffoAmount)
	pay.POST("/waffo-pancake/pay", controller.RequestWaffoPancakePay)
	pay.POST("/waffo-pancake/amount", controller.RequestWaffoPancakeAmount)
}
