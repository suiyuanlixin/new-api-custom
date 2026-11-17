package service

import (
	"net/http"

	"github.com/QuantumNous/new-api/pkg/rawdata"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/setting/rawdata_setting"
)

// RawdataHTTPClient wraps a copy; shared clients/transports are never mutated.
// Capture starts only after the adaptor has built and signed its upstream request.
func RawdataHTTPClient(client *http.Client, info *relaycommon.RelayInfo) *http.Client {
	if info == nil || info.IsChannelTest {
		return client
	}
	config := rawdata_setting.Get()
	if !config.Matches(info.UserId, info.UsingGroup, info.OriginModelName) {
		return client
	}
	clone := *client
	clone.Transport = &rawdata.Transport{
		Base:      client.Transport,
		Metadata:  rawdata.Metadata{RequestID: info.RequestId, UserID: info.UserId, Group: info.UsingGroup, Model: info.OriginModelName, UpstreamModel: info.UpstreamModelName, ChannelID: info.ChannelId, Attempt: info.RetryIndex},
		Secrets:   []string{info.ApiKey, info.TokenKey},
		Config:    config,
		Directory: rawdata.Directory(),
	}
	return &clone
}
