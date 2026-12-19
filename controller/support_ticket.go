package controller

import (
	"bytes"
	"errors"
	"image"
	"image/jpeg"
	"image/png"
	"io"
	"net/http"
	"path"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

const (
	ticketImageBytes = 3 << 20
	ticketImageCount = 3
	ticketMaxPixels  = 12_000_000
	ticketBodyChars  = 5000
	ticketTitleChars = 120
)

var (
	errTicketScreenshot = common.NewMessage("Use a valid PNG or JPEG screenshot (up to 3 MiB and 12 megapixels).")
	errTicketForm       = common.NewMessage("Enter a valid ticket message (up to 5000 characters).")
	errTicketTitle      = common.NewMessage("Enter a title of up to 120 characters and describe the issue.")
	errTicketImageCount = common.NewMessage("Attach up to 3 screenshots per message.")
)

// TicketAPI describes a server-mounted view. The client cannot request staff identity.
type TicketAPI struct{ Staff bool }

func (h TicketAPI) viewer(c *gin.Context) model.TicketViewer {
	return model.TicketViewer{UserID: c.GetInt("id"), Staff: h.Staff, TeamID: c.GetInt("team_id")}
}

func ticketError(c *gin.Context, err error) {
	var validation *common.Message
	var oversized *http.MaxBytesError
	switch {
	case errors.Is(err, gorm.ErrRecordNotFound):
		common.ApiErrorStatus(c, http.StatusNotFound, common.NewMessage("Ticket or screenshot not found."))
	case errors.Is(err, model.ErrTicketClosed):
		common.ApiErrorStatus(c, http.StatusConflict, common.NewMessage("This ticket is closed."))
	case errors.As(err, &oversized):
		common.ApiErrorStatus(c, http.StatusRequestEntityTooLarge, errTicketScreenshot)
	case errors.As(err, &validation):
		common.ApiErrorStatus(c, http.StatusBadRequest, validation)
	default:
		common.ApiErrorStatus(c, http.StatusInternalServerError, common.NewMessage("Unable to access the ticket. Please try again."))
	}
}

func ticketID(c *gin.Context, key string) int {
	id, err := strconv.Atoi(c.Param(key))
	if err != nil || id < 1 {
		ticketError(c, gorm.ErrRecordNotFound)
		return 0
	}
	return id
}

func (h TicketAPI) List(c *gin.Context) {
	page := common.GetPageQuery(c)
	status := c.Query("status")
	search := strings.TrimSpace(c.Query("search"))
	validStatus := status == "" || status == model.TicketClosed || status == model.TicketAwaitingStaff || status == model.TicketAwaitingUser
	if !validStatus || page.Page < 1 || page.PageSize < 1 || page.Page > 1_000_000 ||
		!utf8.ValidString(search) || strings.IndexByte(search, 0) >= 0 || utf8.RuneCountInString(search) > ticketTitleChars {
		common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid search parameters"))
		return
	}
	if err := h.viewer(c).List(status, search, page); err != nil {
		ticketError(c, err)
		return
	}
	common.ApiSuccess(c, page)
}

func (h TicketAPI) Detail(c *gin.Context) {
	id := ticketID(c, "id")
	if id == 0 {
		return
	}
	before := 0
	if raw, present := c.GetQuery("before"); present {
		var err error
		before, err = strconv.Atoi(raw)
		if err != nil || before <= 0 {
			common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid search parameters"))
			return
		}
	}
	thread, err := h.viewer(c).Thread(id, before)
	if err != nil {
		ticketError(c, err)
		return
	}
	common.ApiSuccess(c, thread)
}

func (h TicketAPI) Screenshot(c *gin.Context) {
	id := ticketID(c, "id")
	if id == 0 {
		return
	}
	aid := ticketID(c, "attachment")
	if aid == 0 {
		return
	}
	image, err := h.viewer(c).Attachment(id, aid)
	if err != nil {
		ticketError(c, err)
		return
	}
	c.Header("X-Content-Type-Options", "nosniff")
	c.Header("Content-Security-Policy", "default-src 'none'; sandbox")
	c.Data(http.StatusOK, image.MimeType, image.Data)
}

// Bounded both before decoding and during encoding: valid compressed input can expand considerably.
type ticketImageBuffer struct{ bytes.Buffer }

func (b *ticketImageBuffer) Write(p []byte) (int, error) {
	if len(p) > ticketImageBytes-b.Len() {
		return 0, errTicketScreenshot
	}
	return b.Buffer.Write(p)
}

func ticketScreenshot(name string, raw []byte) (model.SupportTicketAttachment, error) {
	var result model.SupportTicketAttachment
	if len(raw) == 0 || len(raw) > ticketImageBytes {
		return result, errTicketScreenshot
	}
	ext := strings.ToLower(path.Ext(name))
	mime := http.DetectContentType(raw)
	if !(mime == "image/png" && ext == ".png" || mime == "image/jpeg" && (ext == ".jpg" || ext == ".jpeg")) {
		return result, errTicketScreenshot
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(raw))
	if err != nil || (format != "png" && format != "jpeg") || cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > ticketMaxPixels/cfg.Height {
		return result, errTicketScreenshot
	}
	img, _, err := image.Decode(bytes.NewReader(raw))
	if err != nil {
		return result, errTicketScreenshot
	}
	var output ticketImageBuffer
	if format == "png" {
		err = png.Encode(&output, img)
	} else {
		err = jpeg.Encode(&output, img, &jpeg.Options{Quality: 90})
	}
	if err != nil {
		return result, errTicketScreenshot
	}
	result.Data, result.MimeType = output.Bytes(), "image/"+format
	return result, nil
}

func readTicketMessage(c *gin.Context, creating bool) (string, *model.SupportTicketMessage, error) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, ticketImageCount*ticketImageBytes+64*1024)
	reader, err := c.Request.MultipartReader()
	if err != nil {
		return "", nil, errTicketForm
	}
	var title string
	m := &model.SupportTicketMessage{}
	seen := map[string]bool{}
	for {
		part, err := reader.NextPart()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			var tooBig *http.MaxBytesError
			if errors.As(err, &tooBig) {
				return "", nil, tooBig
			}
			return "", nil, errTicketForm
		}
		field := part.FormName()
		switch field {
		case "title", "body":
			if seen[field] || part.FileName() != "" || (field == "title" && !creating) {
				return "", nil, errTicketForm
			}
			seen[field] = true
			limit := ticketBodyChars
			if field == "title" {
				limit = ticketTitleChars
			}
			raw, err := io.ReadAll(io.LimitReader(part, int64(limit*utf8.UTFMax+1)))
			if err != nil {
				return "", nil, errTicketForm
			}
			text := strings.TrimSpace(string(raw))
			if len(raw) > limit*utf8.UTFMax || !utf8.Valid(raw) || bytes.IndexByte(raw, 0) >= 0 || utf8.RuneCountInString(text) > limit {
				if field == "title" {
					return "", nil, errTicketTitle
				}
				return "", nil, errTicketForm
			}
			if field == "title" {
				title = text
			} else {
				m.Body = text
			}
		case "images":
			if len(m.Attachments) >= ticketImageCount {
				return "", nil, errTicketImageCount
			}
			raw, err := io.ReadAll(io.LimitReader(part, ticketImageBytes+1))
			if err != nil {
				return "", nil, errTicketScreenshot
			}
			a, err := ticketScreenshot(part.FileName(), raw)
			if err != nil {
				return "", nil, err
			}
			m.Attachments = append(m.Attachments, a)
		default:
			return "", nil, errTicketForm
		}
	}
	if creating && (title == "" || m.Body == "") {
		return "", nil, errTicketTitle
	}
	if m.Body == "" && len(m.Attachments) == 0 {
		return "", nil, errTicketForm
	}
	return title, m, nil
}

func CreateSupportTicket(c *gin.Context) {
	title, first, err := readTicketMessage(c, true)
	if err != nil {
		ticketError(c, err)
		return
	}
	viewer := model.TicketViewer{UserID: c.GetInt("id"), TeamID: c.GetInt("team_id")}
	ticket, err := viewer.Create(c.GetString("username"), title, first)
	if err != nil {
		ticketError(c, err)
		return
	}
	common.ApiSuccess(c, ticket)
}

func (h TicketAPI) Reply(c *gin.Context) {
	id := ticketID(c, "id")
	if id == 0 {
		return
	}
	viewer := h.viewer(c)
	if err := viewer.RequireOpenTicket(id); err != nil {
		ticketError(c, err)
		return
	}
	_, m, err := readTicketMessage(c, false)
	if err != nil {
		ticketError(c, err)
		return
	}
	if err = viewer.Reply(id, m); err != nil {
		ticketError(c, err)
		return
	}
	common.ApiSuccess(c, nil)
}

func (h TicketAPI) Close(c *gin.Context) {
	id := ticketID(c, "id")
	if id == 0 {
		return
	}
	if err := h.viewer(c).Close(id); err != nil {
		ticketError(c, err)
		return
	}
	common.ApiSuccess(c, nil)
}

// Delete is mounted only on routes protected by the live ticket:manage grant.
func (h TicketAPI) Delete(c *gin.Context) {
	var ids []int
	if c.Param("id") != "" {
		id := ticketID(c, "id")
		if id == 0 {
			return
		}
		ids = []int{id}
	} else {
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 4096)
		raw, err := io.ReadAll(c.Request.Body)
		var input struct {
			IDs []int `json:"ids"`
		}
		if err != nil || common.Unmarshal(raw, &input) != nil || len(input.IDs) == 0 || len(input.IDs) > 100 {
			common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Select between 1 and 100 tickets to delete."))
			return
		}
		ids = input.IDs
	}
	count, err := h.viewer(c).Delete(ids)
	if err != nil {
		ticketError(c, err)
		return
	}
	recordManageAudit(c, "ticket.delete", map[string]any{"ids": ids, "count": count})
	common.ApiSuccess(c, count)
}
