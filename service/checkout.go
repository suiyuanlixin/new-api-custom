package service

import (
	"errors"
	"fmt"
	"net/http"
)

// ErrCheckoutRejected means the checkout was never created. Transport errors,
// conflicts and unreadable responses do not establish this: a paid webhook may follow.
var ErrCheckoutRejected = errors.New("checkout not created")

func CheckoutHTTPError(status int, err error) error {
	switch status {
	case http.StatusBadRequest, http.StatusUnauthorized, http.StatusForbidden, http.StatusNotFound, http.StatusUnprocessableEntity:
		return fmt.Errorf("%w: %w", ErrCheckoutRejected, err)
	default:
		return err
	}
}
