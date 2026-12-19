package model

import (
	"errors"
	"slices"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"gorm.io/gorm"
)

const (
	TicketAwaitingStaff   = "awaiting_staff"
	TicketAwaitingUser    = "awaiting_user"
	TicketClosed          = "closed"
	TicketMessagePageSize = 40
)

var ErrTicketClosed = errors.New("ticket is closed")

type SupportTicket struct {
	TeamID       int    `json:"team_id,omitempty" gorm:"index;default:0"`
	ID           int    `json:"id"`
	UserID       int    `json:"user_id" gorm:"not null;index:idx_ticket_owner_updated,priority:1"`
	Username     string `json:"username" gorm:"size:128;not null"`
	Title        string `json:"title" gorm:"size:120;not null"`
	Status       string `json:"status" gorm:"size:20;not null;index:idx_ticket_status_updated,priority:1"`
	MessageCount int    `json:"message_count" gorm:"not null"`
	CreatedAt    int64  `json:"created_at"`
	UpdatedAt    int64  `json:"updated_at" gorm:"index:idx_ticket_owner_updated,priority:2;index:idx_ticket_status_updated,priority:2;index"`
}

type SupportTicketMessage struct {
	ID          int                       `json:"id"`
	TicketID    int                       `json:"-" gorm:"not null;index"`
	SenderID    int                       `json:"-" gorm:"not null"`
	Staff       bool                      `json:"staff" gorm:"not null"`
	Body        string                    `json:"body" gorm:"type:text;not null"`
	CreatedAt   int64                     `json:"created_at"`
	Attachments []SupportTicketAttachment `json:"attachments" gorm:"-"`
}

type SupportTicketAttachment struct {
	ID        int    `json:"id"`
	MessageID int    `json:"-" gorm:"not null;index"`
	MimeType  string `json:"mime_type" gorm:"size:16;not null"`
	Data      []byte `json:"-" gorm:"not null"`
}

type TicketThread struct {
	Ticket     SupportTicket          `json:"ticket"`
	Messages   []SupportTicketMessage `json:"messages"`
	NextBefore int                    `json:"next_before,omitempty"`
}

// Staff is set by the permission-guarded management route, never by the client.
// An administrator in the personal view has exactly the same scope as any user.
type TicketViewer struct {
	TeamID int
	UserID int
	Staff  bool
}

func (v TicketViewer) tickets(db *gorm.DB) *gorm.DB {
	q := db.Model(&SupportTicket{})
	if v.Staff {
		return q
	}
	if v.TeamID == 0 {
		return q.Where("team_id = 0 AND user_id = ?", v.UserID)
	}
	return q.Where("team_id = ? AND EXISTS (SELECT 1 FROM team_members m JOIN teams t ON t.id = m.team_id WHERE m.team_id = ? AND t.dissolved_at = 0 AND m.user_id = ? AND m.disabled = ? AND (m.role IN ? OR support_tickets.user_id = ?))", v.TeamID, v.TeamID, v.UserID, false, []string{TeamOwner, TeamAdmin}, v.UserID)
}

func (v TicketViewer) List(status, search string, page *common.PageInfo) error {
	q := v.tickets(DB)
	if status != "" {
		q = q.Where("status = ?", status)
	}
	if search != "" {
		term := "%" + strings.NewReplacer("!", "!!", "%", "!%", "_", "!_").Replace(strings.ToLower(search)) + "%"
		if id, err := strconv.Atoi(strings.TrimPrefix(search, "#")); err == nil && id > 0 {
			q = q.Where("(id = ? OR LOWER(title) LIKE ? ESCAPE '!')", id, term)
		} else {
			q = q.Where("LOWER(title) LIKE ? ESCAPE '!'", term)
		}
	}
	var total int64
	if err := q.Count(&total).Error; err != nil {
		return err
	}
	var items []SupportTicket
	if err := q.Order("updated_at DESC, id DESC").Offset(page.GetStartIdx()).Limit(page.PageSize).Find(&items).Error; err != nil {
		return err
	}
	page.SetTotal(int(total))
	page.SetItems(items)
	return nil
}

func (v TicketViewer) Thread(id, before int) (*TicketThread, error) {
	var thread TicketThread
	if err := v.tickets(DB).First(&thread.Ticket, id).Error; err != nil {
		return nil, err
	}
	q := DB.Where("ticket_id = ?", id)
	if before > 0 {
		q = q.Where("id < ?", before)
	}
	if err := q.Order("id DESC").Limit(TicketMessagePageSize + 1).Find(&thread.Messages).Error; err != nil {
		return nil, err
	}
	if len(thread.Messages) > TicketMessagePageSize {
		thread.Messages = thread.Messages[:TicketMessagePageSize]
		thread.NextBefore = thread.Messages[TicketMessagePageSize-1].ID
	}
	slices.Reverse(thread.Messages)
	ids := make([]int, 0, len(thread.Messages))
	positions := make(map[int]int, len(thread.Messages))
	for i, m := range thread.Messages {
		ids = append(ids, m.ID)
		positions[m.ID] = i
		thread.Messages[i].Attachments = []SupportTicketAttachment{}
	}
	if len(ids) == 0 {
		return &thread, nil
	}
	var attachments []SupportTicketAttachment
	if err := DB.Select("id", "message_id", "mime_type").Where("message_id IN ?", ids).Order("id").Find(&attachments).Error; err != nil {
		return nil, err
	}
	for _, a := range attachments {
		m := &thread.Messages[positions[a.MessageID]]
		m.Attachments = append(m.Attachments, a)
	}
	return &thread, nil
}

func (v TicketViewer) Attachment(ticketID, attachmentID int) (*SupportTicketAttachment, error) {
	tickets := v.tickets(DB).Select("id").Where("id = ?", ticketID)
	messages := DB.Model(&SupportTicketMessage{}).Select("id").Where("ticket_id IN (?)", tickets)
	var a SupportTicketAttachment
	err := DB.Where("message_id IN (?)", messages).First(&a, attachmentID).Error
	return &a, err
}

func (m *SupportTicketMessage) insert(tx *gorm.DB) error {
	if err := tx.Create(m).Error; err != nil {
		return err
	}
	// Write separately: on MySQL, three valid screenshots in one INSERT can exceed max_allowed_packet.
	for i := range m.Attachments {
		m.Attachments[i].MessageID = m.ID
		if err := tx.Create(&m.Attachments[i]).Error; err != nil {
			return err
		}
	}
	return nil
}

func CreateSupportTicket(userID int, username, title string, first *SupportTicketMessage) (*SupportTicket, error) {
	return (TicketViewer{UserID: userID}).Create(username, title, first)
}
func (v TicketViewer) Create(username, title string, first *SupportTicketMessage) (*SupportTicket, error) {
	userID := v.UserID
	ticket := SupportTicket{TeamID: v.TeamID, UserID: userID, Username: username, Title: title, Status: TicketAwaitingStaff, MessageCount: 1}
	err := DB.Transaction(func(tx *gorm.DB) error {
		if v.TeamID != 0 {
			var t Team
			if err := lockForUpdate(tx).First(&t, "id = ? AND dissolved_at = 0", v.TeamID).Error; err != nil {
				return err
			}
			if _, err := t.member(tx, userID); err != nil {
				return err
			}
		}
		if err := tx.Create(&ticket).Error; err != nil {
			return err
		}
		first.TicketID, first.SenderID, first.Staff = ticket.ID, userID, false
		return first.insert(tx)
	})
	return &ticket, err
}

// RequireOpenTicket checks the caller's scope before decoding a reply's screenshots.
// Reply still checks atomically when writing, in case the ticket closed during the upload.
func (v TicketViewer) RequireOpenTicket(id int) error {
	var ticket SupportTicket
	if err := v.tickets(DB).Select("status").First(&ticket, id).Error; err != nil {
		return err
	}
	if ticket.Status == TicketClosed {
		return ErrTicketClosed
	}
	return nil
}

// Update before inserting, so replies and closure serialize on the same row on all three engines.
func (v TicketViewer) Reply(id int, m *SupportTicketMessage) error {
	status := TicketAwaitingStaff
	if v.Staff {
		status = TicketAwaitingUser
	}
	return DB.Transaction(func(tx *gorm.DB) error {
		res := v.tickets(tx).Where("id = ? AND status <> ?", id, TicketClosed).Updates(map[string]any{"status": status, "message_count": gorm.Expr("message_count + 1")})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			if err := v.tickets(tx).Select("id").First(&SupportTicket{}, id).Error; err != nil {
				return err
			}
			return ErrTicketClosed
		}
		m.TicketID, m.SenderID, m.Staff = id, v.UserID, v.Staff
		return m.insert(tx)
	})
}

func (v TicketViewer) Close(id int) error {
	res := v.tickets(DB).Where("id = ? AND status <> ?", id, TicketClosed).Update("status", TicketClosed)
	if res.Error != nil || res.RowsAffected != 0 {
		return res.Error
	}
	// Idempotent for an already closed ticket, indistinguishable from missing for a non-owner.
	return v.tickets(DB).Select("id").First(&SupportTicket{}, id).Error
}

// Delete removes the conversation and private screenshots together. Deleting the
// parent first serializes with Reply on SQLite as well as MySQL and PostgreSQL.
func (v TicketViewer) Delete(ids []int) (int64, error) {
	if !v.Staff {
		return 0, gorm.ErrRecordNotFound
	}
	ids = slices.Clone(ids)
	slices.Sort(ids)
	ids = slices.Compact(ids)
	if len(ids) == 0 || len(ids) > 100 || ids[0] < 1 {
		return 0, common.NewMessage("Select between 1 and 100 tickets to delete.")
	}
	var count int64
	err := DB.Transaction(func(tx *gorm.DB) error {
		result := tx.Where("id IN ?", ids).Delete(&SupportTicket{})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != int64(len(ids)) {
			return gorm.ErrRecordNotFound
		}
		messages := tx.Model(&SupportTicketMessage{}).Select("id").Where("ticket_id IN ?", ids)
		if err := tx.Where("message_id IN (?)", messages).Delete(&SupportTicketAttachment{}).Error; err != nil {
			return err
		}
		if err := tx.Where("ticket_id IN ?", ids).Delete(&SupportTicketMessage{}).Error; err != nil {
			return err
		}
		count = result.RowsAffected
		return nil
	})
	if err != nil {
		return 0, err
	}
	return count, nil
}
