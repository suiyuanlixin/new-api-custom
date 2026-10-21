package helper

import (
	"fmt"
	"io"
	"strings"

	relaycommon "github.com/QuantumNous/new-api/relay/common"

	"github.com/gin-gonic/gin"
	"github.com/tidwall/gjson"
)

// writeTrackedStreamEvent records output only after a successful write and
// flush. The untracked helpers retain their existing behavior for other adaptors.
func writeTrackedStreamEvent(c *gin.Context, event, data string, statuses []*relaycommon.StreamStatus) (err error) {
	defer func() {
		if err != nil {
			for _, status := range statuses {
				status.RecordError(err.Error())
			}
		}
	}()
	if c == nil || c.Writer == nil {
		return fmt.Errorf("context or writer is nil")
	}
	if requestContextDone(c) {
		return fmt.Errorf("request context done: %w", c.Request.Context().Err())
	}
	frame := "data: " + strings.ReplaceAll(data, "\r", "\\r") + "\n\n"
	if event != "" {
		frame = "event: " + event + "\n" + frame
	}
	c.Writer.Header().Set("Content-Type", "text/event-stream")
	written, err := io.WriteString(c.Writer, frame)
	if err != nil {
		return err
	}
	if written != len(frame) {
		return io.ErrShortWrite
	}
	if err := FlushWriter(c); err != nil {
		return err
	}
	hasOutput := streamEventHasOutput(data)
	for _, status := range statuses {
		status.RecordOutputDelivery(hasOutput)
	}
	return nil
}

func streamEventHasOutput(data string) bool {
	if data == "" || data == "[DONE]" {
		return false
	}
	root := gjson.Parse(data)
	if choices := root.Get("choices"); choices.Exists() {
		for _, choice := range choices.Array() {
			if choice.Get("text").String() != "" {
				return true
			}
			hasOutput := false
			choice.Get("delta").ForEach(func(key, value gjson.Result) bool {
				if key.String() != "role" && value.Type != gjson.Null && value.Raw != "[]" && value.Raw != "{}" && value.String() != "" {
					hasOutput = true
					return false
				}
				return true
			})
			if hasOutput {
				return true
			}
		}
		return false
	}
	event := root.Get("type").String()
	if strings.HasPrefix(event, "response.") {
		for _, key := range []string{"delta", "text", "arguments", "partial_image_b64", "part.text"} {
			if root.Get(key).String() != "" {
				return true
			}
		}
		if item := root.Get("item"); item.Exists() && responsesItemHasOutput(item) {
			return true
		}
		for _, item := range root.Get("response.output").Array() {
			if responsesItemHasOutput(item) {
				return true
			}
		}
		return false
	}
	switch event {
	case "content_block_delta":
		return root.Get("delta.text").String() != "" || root.Get("delta.thinking").String() != "" || root.Get("delta.partial_json").String() != ""
	case "content_block_start":
		block := root.Get("content_block")
		return block.Get("type").String() == "tool_use" || block.Get("text").String() != "" || block.Get("thinking").String() != ""
	case "message_start", "message_delta", "message_stop", "content_block_stop", "ping", "error":
		return false
	}
	if candidates := root.Get("candidates"); candidates.Exists() {
		for _, candidate := range candidates.Array() {
			for _, part := range candidate.Get("content.parts").Array() {
				if part.Get("text").String() != "" || part.Get("functionCall").Exists() || part.Get("inlineData.data").String() != "" {
					return true
				}
			}
		}
		return false
	}
	if root.Get("usage").Exists() || root.Get("usageMetadata").Exists() || root.Get("error").Exists() {
		return false
	}
	// Unknown forwarded extensions are conservatively treated as output.
	return true
}

func responsesItemHasOutput(item gjson.Result) bool {
	switch item.Get("type").String() {
	case "message":
		for _, part := range item.Get("content").Array() {
			if part.Get("text").String() != "" || part.Get("refusal").String() != "" {
				return true
			}
		}
		return false
	case "reasoning":
		return item.Get("encrypted_content").String() != "" || len(item.Get("summary").Array()) > 0
	case "image_generation_call":
		return item.Get("result").String() != ""
	}
	return item.Get("type").String() != ""
}
