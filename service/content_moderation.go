package service

import (
	"context"

	"github.com/QuantumNous/new-api/model"
)

type ContentModerationViolationInput = model.ContentModerationViolationInput
type ContentModerationViolationResult = model.ContentModerationViolationResult

func ContentModerationEnabled() bool {
	return model.GetContentModerationSettings().Enabled
}

func RecordContentModerationViolation(ctx context.Context, input ContentModerationViolationInput) (ContentModerationViolationResult, error) {
	return model.RecordContentModerationViolation(ctx, input)
}
