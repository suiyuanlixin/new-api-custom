package router

import (
	"embed"
	"html"
	"net/http"
	"net/url"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/controller"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/gin-contrib/gzip"
	"github.com/gin-gonic/gin"
)

// WebAssets holds the embedded dashboard frontend assets.
type WebAssets struct {
	BuildFS   embed.FS
	IndexPage []byte
}

func SetWebRouter(router *gin.Engine, assets WebAssets, pluginDispatcher gin.HandlerFunc) {
	frontendFS := common.EmbedFolder(assets.BuildFS, "web/dist")
	compress := gzip.Gzip(gzip.DefaultCompression)
	indexHTML := string(assets.IndexPage)

	router.NoRoute(
		pluginDispatcher,
		middleware.RouteTag("web"),
		func(c *gin.Context) {
			// ServeFrontendFiles sends build files already compressed.
			if !frontendFS.Exists("/", c.Request.URL.Path) {
				compress(c)
			}
		},
		middleware.AccessTokenAudit(),
		middleware.GlobalWebRateLimit(frontendFS),
		middleware.Cache(),
		func(c *gin.Context) {
			if c.Request.URL.Path != "/favicon.ico" {
				return
			}
			c.Header("Cache-Control", "no-cache")
			_, logo := siteBrandURLs(c.Request)
			if logo != nil && !(strings.EqualFold(logo.Host, c.Request.Host) && logo.Path == "/favicon.ico") {
				c.Redirect(http.StatusTemporaryRedirect, logo.String())
				c.Abort()
			}
		},
		middleware.ServeFrontendFiles(frontendFS),
		func(c *gin.Context) {
			if strings.HasPrefix(c.Request.RequestURI, "/v1") || strings.HasPrefix(c.Request.RequestURI, "/api") || strings.HasPrefix(c.Request.RequestURI, "/assets") {
				controller.RelayNotFound(c)
				return
			}
			if !setPasswordResetPageHeaders(c) {
				c.Header("Cache-Control", "no-cache")
			}
			preview, logo := siteBrandURLs(c.Request)
			page := indexHTML
			if logo != nil {
				icon := `href="` + html.EscapeString(preview) + `"`
				page = strings.ReplaceAll(page, `href="/apple-touch-icon.png"`, icon)
			}
			page = strings.ReplaceAll(page, `content="/site-preview.png"`, `content="`+html.EscapeString(preview)+`"`)
			c.Data(http.StatusOK, "text/html; charset=utf-8", []byte(page))
		},
	)
}

func setPasswordResetPageHeaders(c *gin.Context) bool {
	switch c.Request.URL.Path {
	case "/reset", "/user/reset":
		c.Header("Cache-Control", "private, no-store")
		c.Header("Referrer-Policy", "no-referrer")
		return true
	default:
		return false
	}
}

// Preview readers need a public image URL before the frontend loads its settings.
func siteBrandURLs(r *http.Request) (preview string, logo *url.URL) {
	scheme := "http"
	proto, _, _ := strings.Cut(r.Header.Get("X-Forwarded-Proto"), ",")
	if r.TLS != nil || strings.EqualFold(strings.TrimSpace(proto), "https") {
		scheme = "https"
	}
	base := &url.URL{Scheme: scheme, Host: r.Host, Path: "/site-preview.png"}
	common.OptionMapRWMutex.RLock()
	configured := strings.TrimSpace(common.Logo)
	common.OptionMapRWMutex.RUnlock()
	if configured != "" {
		image, err := base.Parse(configured)
		if err == nil && (image.Scheme == "https" || image.Scheme == "http") && image.Host != "" && image.User == nil {
			return image.String(), image
		}
	}
	return base.String(), nil
}
