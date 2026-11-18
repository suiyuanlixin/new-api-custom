package controller

import (
	"errors"
	"io/fs"
	"mime"
	"net/http"
	"path"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/rawdata"
	"github.com/gin-gonic/gin"
)

func ListRawdataUsers(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	page, pageErr := strconv.Atoi(c.DefaultQuery("p", "1"))
	size, sizeErr := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	keyword := c.Query("keyword")
	if pageErr != nil || sizeErr != nil || page < 1 || page > 10000000 || size < 1 || size > 100 || len(keyword) > 256 {
		common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid parameters"))
		return
	}
	sortBy := c.DefaultQuery("sort_by", "id")
	if sortBy != "id" && sortBy != "username" && sortBy != "allow_data_collection" {
		sortBy = "id"
	}
	items, total, err := model.ListRawdataUsers(c.Request.Context(), keyword, (page-1)*size, size, sortBy, c.Query("sort_order"))
	if err != nil {
		common.ApiErrorStatus(c, http.StatusInternalServerError, common.NewMessage("Failed to load user collection status"))
		return
	}
	common.ApiSuccess(c, common.PageInfo{Page: page, PageSize: size, Total: int(total), Items: items})
}

func ListRawdataFiles(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	page, pageErr := strconv.Atoi(c.DefaultQuery("p", "1"))
	size, sizeErr := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if pageErr != nil || sizeErr != nil || page < 1 || page > 10000000 || size < 1 || size > 100 {
		common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid Rawdata file selection"))
		return
	}
	store := rawdata.FileStore{Directory: rawdata.Directory()}
	result, err := store.List(c.Request.Context(), c.Query("date"), c.Query("model"), (page-1)*size, size)
	if err != nil {
		if errors.Is(err, rawdata.ErrInvalidFile) {
			common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid Rawdata file selection"))
		} else {
			common.ApiErrorStatus(c, http.StatusInternalServerError, common.NewMessage("Failed to list Rawdata files"))
		}
		return
	}
	common.ApiSuccess(c, result)
}

func DownloadRawdataFile(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	c.Header("X-Content-Type-Options", "nosniff")
	store := rawdata.FileStore{Directory: rawdata.Directory()}
	id := c.Query("id")
	file, err := store.Open(id)
	if err != nil {
		switch {
		case errors.Is(err, rawdata.ErrInvalidFile):
			common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid Rawdata file selection"))
		case errors.Is(err, fs.ErrNotExist):
			common.ApiErrorStatus(c, http.StatusNotFound, common.NewMessage("Rawdata file no longer exists"))
		default:
			common.ApiErrorStatus(c, http.StatusInternalServerError, common.NewMessage("Failed to download Rawdata file"))
		}
		return
	}
	defer file.Close()
	c.Header("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": path.Base(id)}))
	contentType := "application/json"
	if strings.HasSuffix(id, ".jsonl") {
		contentType = "application/x-ndjson"
	}
	c.Header("Content-Type", contentType)
	// Serve the existing sanitized bytes, with streaming and range support.
	// A zero modification time prevents conditional responses retaining a copy.
	http.ServeContent(c.Writer, c.Request, path.Base(id), time.Time{}, file)
}

func DeleteRawdataFiles(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	var request struct {
		IDs []string `json:"ids"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 32*1024)
	if common.DecodeJson(c.Request.Body, &request) != nil {
		common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid Rawdata file selection"))
		return
	}
	store := rawdata.FileStore{Directory: rawdata.Directory()}
	result, err := store.Delete(request.IDs)
	if err != nil {
		if errors.Is(err, rawdata.ErrInvalidFile) {
			common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid Rawdata file selection"))
		} else {
			common.ApiErrorStatus(c, http.StatusInternalServerError, common.NewMessage("Failed to delete Rawdata files"))
		}
		return
	}
	common.ApiSuccess(c, result)
}
