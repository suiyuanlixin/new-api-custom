package router

import (
	"net/http"

	"github.com/QuantumNous/new-api/controller"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/service/authz"
	"github.com/gin-gonic/gin"
)

func registerTicketRoutes(api *gin.RouterGroup) {
	tickets := api.Group("/tickets", middleware.DisableCache())
	personal := tickets.Group("/self", middleware.UserAuth())
	self := controller.TicketAPI{}
	personal.GET("", self.List)
	personal.POST("", controller.CreateSupportTicket)
	personal.GET("/:id", self.Detail)
	personal.POST("/:id/replies", self.Reply)
	personal.POST("/:id/close", self.Close)
	personal.GET("/:id/attachments/:attachment", self.Screenshot)
	admin := tickets.Group("/admin", middleware.AdminAuth())
	staff := controller.TicketAPI{Staff: true}
	handlePermissionRoute(admin, http.MethodDelete, "/:id", authz.TicketManage, staff.Delete)
	handlePermissionRoute(admin, http.MethodPost, "/batch/delete", authz.TicketManage, staff.Delete)
	handlePermissionRoute(admin, http.MethodGet, "", authz.TicketManage, staff.List)
	handlePermissionRoute(admin, http.MethodGet, "/:id", authz.TicketManage, staff.Detail)
	handlePermissionRoute(admin, http.MethodPost, "/:id/replies", authz.TicketManage, staff.Reply)
	handlePermissionRoute(admin, http.MethodPost, "/:id/close", authz.TicketManage, staff.Close)
	handlePermissionRoute(admin, http.MethodGet, "/:id/attachments/:attachment", authz.TicketManage, staff.Screenshot)
}
