package model

import (
	"context"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

// TEAM_TEST_* is opt-in: these databases must be disposable; no production tables are dropped.
func TestTeamWorkspaceAccounting(t *testing.T) {
	previousKey := common.TeamKeyEncryptionKey
	t.Cleanup(func() { common.TeamKeyEncryptionKey = previousKey })
	common.TeamKeyEncryptionKey = []byte("team-test-key-32-bytes-only-0000")
	for _, engine := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(engine, func(t *testing.T) {
			dsn := os.Getenv("TEAM_TEST_" + engine)
			if engine != "sqlite" && dsn == "" {
				t.Skip("dedicated test database not configured")
			}
			oldDB, oldPath, oldType := DB, common.SQLitePath, common.MainDatabaseType()
			t.Cleanup(func() { DB = oldDB; common.SQLitePath = oldPath; common.SetMainDatabaseType(oldType); initCol() })
			if engine == "sqlite" {
				dsn = "local"
				common.SQLitePath = filepath.Join(t.TempDir(), "team.db") + "?_pragma=busy_timeout(30000)&_txlock=immediate"
			}
			t.Setenv("TEAM_WORKSPACE_TEST_DSN", dsn)
			db, dbType, err := chooseDB("TEAM_WORKSPACE_TEST_DSN", false)
			require.NoError(t, err)
			DB = db
			common.SetMainDatabaseType(dbType)
			initCol()
			sqlDB, err := db.DB()
			require.NoError(t, err)
			t.Cleanup(func() { _ = sqlDB.Close() })
			for range 2 {
				require.NoError(t, db.AutoMigrate(&User{}, &Team{}, &TeamMember{}, &TeamRequest{}, &TeamEvent{}, &TeamUsage{}, &TeamPeriod{}, &TeamKey{}, &TeamKeyGrant{}, &TeamEntry{}, &TopUp{}, &Redemption{}, &Task{}, &UserSession{}))
			}
			var version string
			versionSQL := "SELECT version()"
			if engine == "sqlite" {
				versionSQL = "SELECT sqlite_version()"
			}
			require.NoError(t, db.Raw(versionSQL).Scan(&version).Error)
			t.Log("database version:", version)
			prefix := fmt.Sprintf("tw%x", time.Now().UnixNano())
			owner := User{Username: prefix + "o", Status: common.UserStatusEnabled, Quota: 1000}
			holder := User{Username: prefix + "h", Status: common.UserStatusEnabled, Quota: 23}
			other := User{Username: prefix + "x", Status: common.UserStatusEnabled}
			for _, u := range []*User{&owner, &holder, &other} {
				u.AffCode = u.Username
				require.NoError(t, db.Create(u).Error)
			}
			day, month := 100, 150
			team, err := CreateTeam(owner.Id, TeamSettings{Name: "accounting", DailyLimit: &day, MonthlyLimit: &month}, "America/Los_Angeles")
			require.NoError(t, err)
			require.Zero(t, team.Balance)
			id := team.ID
			as := func(actor int, f func(*gorm.DB, *Team, TeamMember) error) error {
				return TeamMutation(id, actor, nil, f)
			}
			// Simulate an active invitation from the previous release (only its digest was stored).
			legacy := strings.Repeat("A", 43)
			expires := time.Now().Add(2 * time.Hour).Unix()
			require.NoError(t, db.Model(team).Updates(map[string]any{"link_hash": hex.EncodeToString(common.Sha256Raw([]byte(legacy))), "link_expiry": expires}).Error)
			var link string
			require.NoError(t, as(owner.Id, func(tx *gorm.DB, t *Team, m TeamMember) error {
				if err := t.Invite(tx, m.UserID, holder.Username); err != nil {
					return err
				}
				var err error
				link, err = t.EnsureInviteLink(tx, m.UserID)
				return err
			}))
			invites, err := PendingTeamInvites(holder.Id)
			require.NoError(t, err)
			require.Len(t, invites, 1)
			req := invites[0].ID
			assert.ErrorIs(t, ResolveTeamRequest(id, owner.Id, req, true), ErrTeamAccess)
			require.NoError(t, ResolveTeamRequest(id, holder.Id, req, true))
			assert.ErrorIs(t, ResolveTeamRequest(id, holder.Id, req, true), ErrTeamAccess)
			require.NoError(t, as(owner.Id, func(tx *gorm.DB, team *Team, m TeamMember) error {
				copy, err := team.EnsureInviteLink(tx, m.UserID)
				assert.True(t, link == copy, "copy must reuse the active link")
				assert.Equal(t, expires, team.LinkExpiry, "copy must not extend the invitation")
				return err
			}))
			assert.ErrorIs(t, ApplyTeamLink(other.Id, link[:len(link)-1]+"!"), ErrTeamAccess)
			require.NoError(t, ApplyTeamLink(other.Id, legacy))
			var oldRequest TeamRequest
			require.NoError(t, db.First(&oldRequest, "team_id=? AND user_id=?", id, other.Id).Error)
			require.NoError(t, ResolveTeamRequest(id, owner.Id, oldRequest.ID, false))
			require.NoError(t, ApplyTeamLink(other.Id, link))
			var join TeamRequest
			require.NoError(t, db.First(&join, "team_id=? AND user_id=?", id, other.Id).Error)
			assert.ErrorIs(t, ResolveTeamRequest(id, other.Id, join.ID, true), ErrTeamAccess)
			require.NoError(t, ResolveTeamRequest(id, owner.Id, join.ID, false))
			assert.ErrorIs(t, as(other.Id, func(*gorm.DB, *Team, TeamMember) error { return nil }), ErrTeamAccess)
			deposit := func(tx *gorm.DB, t *Team, m TeamMember) error {
				return t.transfer(tx, m, 240, "deposit", "transfer:unique-operation-1", new(int))
			}
			assert.ErrorIs(t, as(holder.Id, deposit), ErrTeamAccess)
			require.NoError(t, as(owner.Id, deposit))
			require.NoError(t, as(owner.Id, deposit))
			var balance int
			require.NoError(t, db.Model(&User{}).Select("quota").Where("id=?", owner.Id).Scan(&balance).Error)
			assert.Equal(t, 760, balance)
			require.NoError(t, as(owner.Id, func(tx *gorm.DB, t *Team, m TeamMember) error { return t.UpdateMember(tx, m, holder.Id, TeamAdmin) }))
			assert.ErrorIs(t, as(holder.Id, func(tx *gorm.DB, t *Team, m TeamMember) error {
				return t.CreateKey(tx, m, "denied", "default", TeamKeyPolicy{}, nil)
			}), ErrTeamAccess)
			assert.ErrorIs(t, as(holder.Id, deposit), ErrTeamAccess)
			require.NoError(t, as(owner.Id, func(tx *gorm.DB, t *Team, m TeamMember) error {
				if err := t.CreateKey(tx, m, "member", "default", TeamKeyPolicy{}, []int{holder.Id}); err != nil {
					return err
				}
				return t.CreateKey(tx, m, "project", "default", TeamKeyPolicy{}, nil)
			}))
			var personal, project TeamKey
			require.NoError(t, db.First(&personal, "team_id = ? AND name = ?", id, "member").Error)
			require.NoError(t, db.First(&project, "team_id = ? AND name = ?", id, "project").Error)
			var grant TeamKeyGrant
			require.NoError(t, db.First(&grant, "key_id = ? AND user_id = ?", personal.ID, holder.Id).Error)
			var secret string
			require.NoError(t, as(holder.Id, func(tx *gorm.DB, t *Team, m TeamMember) error {
				var err error
				secret, err = t.ReadKey(tx, m, personal.ID)
				return err
			}))
			require.NoError(t, db.Model(&personal).Update("expires_at", time.Now().Add(-time.Hour).Unix()).Error)
			_, _, _, err = AuthenticateTeamKey(strings.TrimPrefix(secret, "sk-"))
			assert.ErrorIs(t, err, ErrTeamAccess)
			require.NoError(t, db.Model(&personal).Update("expires_at", 0).Error)
			require.NoError(t, db.Model(team).Update("link_expiry", time.Now().Add(-time.Hour).Unix()).Error)
			assert.ErrorIs(t, ApplyTeamLink(other.Id, link), ErrTeamAccess)
			require.NoError(t, as(owner.Id, func(tx *gorm.DB, t *Team, m TeamMember) error { _, err := t.EnsureInviteLink(tx, m.UserID); return err }))
			assert.ErrorIs(t, ApplyTeamLink(other.Id, link), ErrTeamAccess)
			assert.ErrorIs(t, ApplyTeamLink(other.Id, legacy), ErrTeamAccess)
			var renewed string
			require.NoError(t, as(owner.Id, func(tx *gorm.DB, team *Team, m TeamMember) error {
				var err error
				renewed, err = team.EnsureInviteLink(tx, m.UserID)
				return err
			}))
			require.True(t, link != renewed, "renewed invitation must differ from the expired link")
			require.NoError(t, ApplyTeamLink(other.Id, renewed))
			var renewedRequest TeamRequest
			require.NoError(t, db.First(&renewedRequest, "team_id=? AND user_id=?", id, other.Id).Error)
			require.NoError(t, ResolveTeamRequest(id, owner.Id, renewedRequest.ID, false))
			when := time.Date(2026, 12, 1, 7, 55, 0, 0, time.UTC)
			var initialMember TeamMember
			require.NoError(t, db.First(&initialMember, "team_id=? AND user_id=?", id, holder.Id).Error)
			var insufficient *TeamAllowanceError
			require.ErrorAs(t, ReserveTeamCall(id, personal.ID, grant.Digest, "first", "m", 60, when), &insufficient)
			assert.Equal(t, &TeamAllowanceError{Available: 0, Required: 60}, insufficient)
			edit := TeamMemberEdit{Generation: initialMember.Generation, Revision: initialMember.Revision, AvailableQuota: new(100), Nickname: "Runner", Remark: "staff only"}
			require.NoError(t, as(owner.Id, func(tx *gorm.DB, tm *Team, m TeamMember) error { return tm.EditMember(tx, m, holder.Id, edit) }))
			require.NoError(t, ReserveTeamCall(id, personal.ID, grant.Digest, "first", "m", 60, when))
			require.NoError(t, SettleTeamCall(id, "first", 45, false))
			require.NoError(t, SettleTeamCall(id, "first", 45, false))
			require.NoError(t, db.First(&initialMember, "team_id=? AND user_id=?", id, holder.Id).Error)
			assert.Equal(t, 55, initialMember.AvailableQuota)
			assert.Zero(t, initialMember.HeldQuota)
			require.ErrorIs(t, as(owner.Id, func(tx *gorm.DB, tm *Team, m TeamMember) error { return tm.EditMember(tx, m, holder.Id, edit) }), ErrTeamMemberChanged)
			var entries []TeamEntry
			readWallet := func(tx *gorm.DB, _ *Team, m TeamMember) error {
				var err error
				entries, err = m.WalletEntries(tx)
				return err
			}
			require.NoError(t, as(holder.Id, readWallet))
			require.Len(t, entries, 2, "team administrators see the deposit and the member's usage")
			require.NoError(t, as(holder.Id, func(tx *gorm.DB, team *Team, m TeamMember) error { return team.Invite(tx, m.UserID, other.Username) }))
			outstanding, err := PendingTeamInvites(other.Id)
			require.NoError(t, err)
			require.Len(t, outstanding, 1)
			require.NoError(t, as(owner.Id, func(tx *gorm.DB, team *Team, m TeamMember) error {
				return team.UpdateMember(tx, m, holder.Id, TeamMemberRole)
			}))
			require.NoError(t, as(holder.Id, readWallet))
			require.Len(t, entries, 1, "demotion immediately hides the owner's personal transfer")
			assert.Equal(t, holder.Id, entries[0].ActorID)
			assert.Equal(t, -45, entries[0].Amount)
			require.ErrorIs(t, ResolveTeamRequest(id, other.Id, outstanding[0].ID, true), ErrTeamAccess)
			t.Run("holder cannot expand an assigned key policy", func(t *testing.T) {
				require.ErrorIs(t, as(holder.Id, func(tx *gorm.DB, team *Team, m TeamMember) error {
					return team.EditKey(tx, m, &personal, "replace", "default", TeamKeyPolicy{}, nil)
				}), ErrTeamAccess)
				require.ErrorIs(t, as(holder.Id, func(tx *gorm.DB, team *Team, m TeamMember) error {
					_, err := team.ReadKey(tx, m, project.ID)
					return err
				}), gorm.ErrRecordNotFound)
			})
			barrier := make(chan struct{})
			results := make(chan error, 2)
			var wg sync.WaitGroup
			for _, r := range []string{"parallel-1", "parallel-2"} {
				wg.Go(func() { <-barrier; results <- ReserveTeamCall(id, project.ID, project.Digest, r, "m", 50, when) })
			}
			close(barrier)
			wg.Wait()
			close(results)
			ok, denied := 0, 0
			for err := range results {
				if err == nil {
					ok++
				} else if errors.Is(err, ErrTeamFunds) {
					denied++
				} else {
					require.NoError(t, err)
				}
			}
			assert.Equal(t, 1, ok)
			assert.Equal(t, 1, denied)
			require.NoError(t, ReserveTeamCall(id, project.ID, project.Digest, "next", "m", 100, when.Add(time.Hour)))
			var pending TeamUsage
			require.NoError(t, db.Where("team_id=? AND day=? AND state=?", id, "2026-11-30", "reserved").First(&pending).Error)
			require.NoError(t, SettleTeamCall(id, pending.RequestID, 0, true))
			require.NoError(t, SettleTeamCall(id, pending.RequestID, 0, true))
			require.NoError(t, SettleTeamCall(id, "next", 70, false))
			var period TeamPeriod
			require.NoError(t, db.First(&period, "team_id=? AND period=?", id, "2026-11").Error)
			assert.Equal(t, 45, period.Spent)
			assert.Zero(t, period.Reserved)
			require.NoError(t, as(owner.Id, func(tx *gorm.DB, t *Team, m TeamMember) error { return t.UpdateMember(tx, m, holder.Id, "remove") }))
			assert.Error(t, ReserveTeamCall(id, personal.ID, grant.Digest, "after", "m", 1, when))
			require.NoError(t, ReserveTeamCall(id, project.ID, project.Digest, "survives", "m", 1, when))
			require.NoError(t, SettleTeamCall(id, "survives", 0, true))
			order := TopUp{UserId: owner.Id, TeamID: id, TradeNo: prefix, Amount: 1, Money: 1, Status: common.TopUpStatusPending, PaymentMethod: PaymentMethodStripe, PaymentProvider: PaymentProviderStripe}
			require.NoError(t, order.Insert())
			tradeNo := prefix + "checkout"
			require.NoError(t, BindStripeTopUpCheckout(prefix, tradeNo))
			require.NoError(t, ManualCompleteTopUp(tradeNo, "127.0.0.1"))
			require.NoError(t, BindStripeTopUpCheckout(prefix, tradeNo))
			require.ErrorIs(t, BindStripeTopUpCheckout(prefix, tradeNo+"other"), gorm.ErrRecordNotFound)
			require.NoError(t, ManualCompleteTopUp(tradeNo, "127.0.0.1"))
			var credits int64
			require.NoError(t, db.Model(&TeamEntry{}).Where("team_id=? AND kind=?", id, "topup").Count(&credits).Error)
			assert.EqualValues(t, 1, credits)
			require.NoError(t, db.Model(&User{}).Select("quota").Where("id=?", owner.Id).Scan(&balance).Error)
			assert.Equal(t, 760, balance)
			require.NoError(t, db.Model(&User{}).Select("quota").Where("id=?", holder.Id).Scan(&balance).Error)
			assert.Equal(t, 23, balance)
			t.Run("payment destination", func(t *testing.T) {
				order := TopUp{UserId: owner.Id, TeamID: id, TradeNo: prefix + "pay", Amount: 2, Money: 2, CreateTime: time.Now().Unix(), Status: common.TopUpStatusPending, PaymentProvider: PaymentProviderEpay, PaymentMethod: "epay"}
				require.NoError(t, order.Insert())
				var before Team
				require.NoError(t, db.First(&before, id).Error)
				repeat, err := RechargeEpay(order.TradeNo, "epay", "127.0.0.1")
				require.NoError(t, err)
				assert.False(t, repeat)
				// A checkout failure arriving after the signed callback cannot reopen or undo the order.
				require.ErrorIs(t, UpdatePendingTopUpStatus(order.TradeNo, PaymentProviderEpay, common.TopUpStatusFailed), ErrTopUpStatusInvalid)
				repeat, err = RechargeEpay(order.TradeNo, "epay", "127.0.0.1")
				require.NoError(t, err)
				assert.True(t, repeat)
				var after Team
				require.NoError(t, db.First(&after, id).Error)
				assert.Equal(t, before.Balance+2*int(common.QuotaPerUnit), after.Balance)
				require.NoError(t, db.Model(&User{}).Where("id=?", owner.Id).Select("quota").Scan(&balance).Error)
				assert.Equal(t, 760, balance)
				personal := TopUp{UserId: owner.Id, TradeNo: prefix + "own", CreateTime: time.Now().Unix(), Amount: 1, Money: 1, Status: common.TopUpStatusSuccess}
				require.NoError(t, personal.Insert())
				rows, count, err := GetUserTopUps(owner.Id, &common.PageInfo{Page: 1, PageSize: 10})
				require.NoError(t, err)
				require.EqualValues(t, 1, count)
				require.Len(t, rows, 1)
				assert.Equal(t, personal.TradeNo, rows[0].TradeNo)
				page := &common.PageInfo{Page: 1, PageSize: 10}
				rows, count, err = GetTeamTopUps(id, owner.Id, "", page)
				require.NoError(t, err)
				assert.EqualValues(t, 2, count)
				require.Len(t, rows, 2)
				for _, row := range rows {
					assert.Equal(t, id, row.TeamID)
				}
				rows, count, err = GetTeamTopUps(id, owner.Id, order.TradeNo, page)
				require.NoError(t, err)
				assert.EqualValues(t, 1, count)
				require.Len(t, rows, 1)
				assert.Equal(t, order.TradeNo, rows[0].TradeNo)
				_, _, err = GetTeamTopUps(id, other.Id, "", page)
				assert.ErrorIs(t, err, ErrTeamAccess)
			})
			t.Run("paid order survives checkout owner deletion", func(t *testing.T) {
				fresh, err := CreateTeam(other.Id, TeamSettings{Name: "handover"}, "UTC")
				require.NoError(t, err)
				order := TopUp{TeamID: fresh.ID, UserId: other.Id, TradeNo: prefix + "creem", Amount: 9, Status: common.TopUpStatusPending, PaymentProvider: PaymentProviderCreem}
				require.NoError(t, order.Insert())
				require.NoError(t, db.Create(&TeamMember{TeamID: fresh.ID, UserID: owner.Id, Role: TeamAdmin}).Error)
				require.NoError(t, TeamMutation(fresh.ID, other.Id, nil, func(tx *gorm.DB, t *Team, m TeamMember) error { return t.ChangeOwnership(tx, m, "transfer", owner.Id) }))
				require.NoError(t, TeamMutation(fresh.ID, owner.Id, nil, func(tx *gorm.DB, t *Team, m TeamMember) error { return t.ChangeOwnership(tx, m, "accept", owner.Id) }))
				require.NoError(t, db.Delete(&other).Error)
				for range 2 {
					require.NoError(t, RechargeCreem(order.TradeNo, "buyer@example.invalid", "", ""))
				}
				require.NoError(t, db.First(fresh, fresh.ID).Error)
				assert.Equal(t, 9, fresh.Balance)
				var n int64
				require.NoError(t, db.Model(&TeamEntry{}).Where("team_id = ? AND kind = ?", fresh.ID, "topup").Count(&n).Error)
				assert.EqualValues(t, 1, n)
			})
			t.Run("editing access and transferring ownership invalidate only affected bearers", func(t *testing.T) {
				nextOwner := User{Username: prefix + "n", AffCode: prefix + "n", Status: common.UserStatusEnabled}
				require.NoError(t, db.Create(&nextOwner).Error)
				require.NoError(t, db.Create(&TeamMember{TeamID: id, UserID: holder.Id, Role: TeamMemberRole}).Error)
				require.NoError(t, db.Create(&TeamMember{TeamID: id, UserID: nextOwner.Id, Role: TeamMemberRole}).Error)
				require.NoError(t, as(owner.Id, func(tx *gorm.DB, team *Team, m TeamMember) error {
					return team.CreateKey(tx, m, "transferable", "default", TeamKeyPolicy{}, []int{holder.Id, nextOwner.Id})
				}))
				var key TeamKey
				require.NoError(t, db.First(&key, "team_id = ? AND name = ?", id, "transferable").Error)
				read := func(actor int) string {
					t.Helper()
					var raw string
					require.NoError(t, as(actor, func(tx *gorm.DB, team *Team, m TeamMember) error {
						var err error
						raw, err = team.ReadKey(tx, m, key.ID)
						return err
					}))
					return strings.TrimPrefix(raw, "sk-")
				}
				oldOwner, oldHolder := read(owner.Id), read(holder.Id)
				_, _, credential, err := AuthenticateTeamKey(oldHolder)
				require.NoError(t, err)
				require.Equal(t, holder.Id, credential.UserID)
				edit := func(users []int) {
					t.Helper()
					require.NoError(t, as(owner.Id, func(tx *gorm.DB, team *Team, m TeamMember) error {
						return team.EditKey(tx, m, &key, key.Name, key.RoutingGroup, key.TeamKeyPolicy, &users)
					}))
				}
				edit([]int{nextOwner.Id})
				assert.Error(t, ReserveTeamCall(id, key.ID, credential.Digest, "revoked", "m", 1, when))
				edit([]int{holder.Id, nextOwner.Id})
				_, _, _, err = AuthenticateTeamKey(oldHolder)
				assert.Error(t, err, "granting access again must not revive an old bearer")
				kept := read(holder.Id)
				// The new owner's old member hold must settle against its original allowance,
				// and the old owner's hold must not become a member charge after transfer.
				_, _, heir, err := AuthenticateTeamKey(read(nextOwner.Id))
				require.NoError(t, err)
				require.NoError(t, db.Model(&TeamMember{}).Where("team_id=? AND user_id=?", id, nextOwner.Id).Update("available_quota", 20).Error)
				require.NoError(t, ReserveTeamCall(id, key.ID, heir.Digest, "heir-hold", "m", 10, when.Add(72*time.Hour)))
				require.NoError(t, ReserveTeamCall(id, key.ID, key.Digest, "owner-hold", "m", 10, when.Add(72*time.Hour)))
				require.NoError(t, as(owner.Id, func(tx *gorm.DB, team *Team, m TeamMember) error {
					return team.ChangeOwnership(tx, m, "transfer", nextOwner.Id)
				}))
				require.NoError(t, as(nextOwner.Id, func(tx *gorm.DB, team *Team, m TeamMember) error {
					return team.ChangeOwnership(tx, m, "accept", nextOwner.Id)
				}))
				require.NoError(t, SettleTeamCall(id, "heir-hold", 0, true))
				require.NoError(t, SettleTeamCall(id, "owner-hold", 0, true))
				var restored int
				require.NoError(t, db.Model(&TeamMember{}).Where("team_id=? AND user_id=?", id, nextOwner.Id).Select("available_quota").Scan(&restored).Error)
				assert.Equal(t, 20, restored)
				require.NoError(t, db.Model(&TeamMember{}).Where("team_id=? AND user_id=?", id, owner.Id).Select("available_quota").Scan(&restored).Error)
				assert.Zero(t, restored)
				_, _, _, err = AuthenticateTeamKey(oldOwner)
				assert.Error(t, err, "the former owner's copies must stop working")
				assert.True(t, read(holder.Id) == kept, "another authorized member's credential must survive")
				_, _, current, err := AuthenticateTeamKey(read(nextOwner.Id))
				require.NoError(t, err)
				assert.Equal(t, nextOwner.Id, current.UserID)
				require.NoError(t, as(nextOwner.Id, func(tx *gorm.DB, team *Team, m TeamMember) error {
					return team.ChangeOwnership(tx, m, "transfer", owner.Id)
				}))
				require.NoError(t, as(owner.Id, func(tx *gorm.DB, team *Team, m TeamMember) error {
					return team.ChangeOwnership(tx, m, "accept", owner.Id)
				}))
			})
			t.Run("member allowance and credential lifetime", func(t *testing.T) {
				tm, err := CreateTeam(owner.Id, TeamSettings{Name: "workgroup"}, "UTC")
				require.NoError(t, err)
				require.NoError(t, db.Model(tm).Update("balance", 1000).Error)
				join := func(user int, role string) {
					t.Helper()
					require.NoError(t, db.Create(&TeamMember{TeamID: tm.ID, UserID: user, Role: role}).Error)
				}
				join(holder.Id, TeamMemberRole)
				join(other.Id, TeamAdmin)
				member := func(uid int) TeamMember {
					t.Helper()
					var m TeamMember
					require.NoError(t, db.First(&m, "team_id=? AND user_id=?", tm.ID, uid).Error)
					return m
				}
				manage := func(actor, target int, role string) error {
					return TeamMutation(tm.ID, actor, nil, func(tx *gorm.DB, team *Team, m TeamMember) error { return team.UpdateMember(tx, m, target, role) })
				}
				edit := func(actor, target int, input TeamMemberEdit) error {
					return TeamMutation(tm.ID, actor, nil, func(tx *gorm.DB, team *Team, m TeamMember) error { return team.EditMember(tx, m, target, input) })
				}
				initial := member(holder.Id)
				allocate := TeamMemberEdit{Generation: initial.Generation, Revision: initial.Revision, AvailableQuota: new(100), Nickname: "Runner", Remark: "Internal"}
				require.ErrorIs(t, edit(holder.Id, holder.Id, allocate), ErrTeamAccess)
				require.ErrorIs(t, edit(other.Id, owner.Id, allocate), ErrTeamAccess)
				require.ErrorIs(t, edit(other.Id, other.Id, allocate), ErrTeamAccess)
				require.ErrorIs(t, manage(other.Id, holder.Id, TeamAdmin), ErrTeamAccess)
				require.ErrorIs(t, manage(other.Id, owner.Id, "disable"), ErrTeamAccess)
				require.ErrorIs(t, manage(owner.Id, owner.Id, "disable"), ErrTeamAccess)
				require.NoError(t, TeamMutation(tm.ID, owner.Id, nil, func(tx *gorm.DB, team *Team, m TeamMember) error {
					return team.SetAdminPermission(tx, m, other.Id, "restrict_members")
				}))
				// A second promotion cannot re-grant rights already restricted by the owner.
				require.NoError(t, manage(owner.Id, other.Id, TeamAdmin))
				require.ErrorIs(t, edit(other.Id, holder.Id, allocate), ErrTeamAccess)
				require.NoError(t, TeamMutation(tm.ID, owner.Id, nil, func(tx *gorm.DB, team *Team, m TeamMember) error {
					return team.SetAdminPermission(tx, m, other.Id, "grant_members")
				}))
				require.NoError(t, edit(other.Id, holder.Id, allocate))
				keys := [2]TeamKey{}
				creds := [2]TeamKeyCredential{}
				raws := [2]string{}
				for i, name := range []string{"a", "b"} {
					require.NoError(t, TeamMutation(tm.ID, owner.Id, nil, func(tx *gorm.DB, team *Team, m TeamMember) error {
						return team.CreateKey(tx, m, name, "default", TeamKeyPolicy{}, []int{holder.Id})
					}))
					require.NoError(t, db.First(&keys[i], "team_id=? AND name=?", tm.ID, name).Error)
					require.NoError(t, TeamMutation(tm.ID, holder.Id, nil, func(tx *gorm.DB, team *Team, m TeamMember) error {
						raw, err := team.ReadKey(tx, m, keys[i].ID)
						raws[i] = strings.TrimPrefix(raw, "sk-")
						return err
					}))
					_, _, creds[i], err = AuthenticateTeamKey(raws[i])
					require.NoError(t, err)
				}
				beforeHold := member(holder.Id)
				allocate.Revision = beforeHold.Revision
				// Two distinct credentials compete for one allowance, not the team balance.
				var results [2]error
				var wg sync.WaitGroup
				start := make(chan struct{})
				for i := range keys {
					wg.Go(func() {
						<-start
						results[i] = ReserveTeamCall(tm.ID, keys[i].ID, creds[i].Digest, keys[i].Name, "m", 60, when)
					})
				}
				close(start)
				wg.Wait()
				winner := 0
				if results[0] != nil {
					winner = 1
				}
				require.NoError(t, results[winner])
				var insufficient *TeamAllowanceError
				require.ErrorAs(t, results[1-winner], &insufficient)
				assert.Equal(t, 40, insufficient.Available)
				winning := keys[winner]
				require.NoError(t, ReserveTeamCall(tm.ID, winning.ID, creds[winner].Digest, winning.Name, "m", 60, when))
				assert.Equal(t, 40, member(holder.Id).AvailableQuota)
				require.ErrorIs(t, edit(other.Id, holder.Id, allocate), ErrTeamMemberChanged)
				overflow := allocate
				overflow.Revision = member(holder.Id).Revision
				overflow.AvailableQuota = new(common.MaxWalletQuota)
				require.ErrorIs(t, edit(other.Id, holder.Id, overflow), ErrWalletQuotaLimitExceeded)
				require.NoError(t, db.AutoMigrate(&SupportTicket{}))
				ticket := SupportTicket{TeamID: tm.ID, UserID: holder.Id, Username: holder.Username, Title: "Member ticket", Status: TicketAwaitingStaff}
				require.NoError(t, db.Create(&ticket).Error)
				viewer := TicketViewer{TeamID: tm.ID, UserID: holder.Id}
				require.NoError(t, viewer.RequireOpenTicket(ticket.ID))
				var joinLink string
				require.NoError(t, TeamMutation(tm.ID, owner.Id, nil, func(tx *gorm.DB, team *Team, m TeamMember) error {
					var err error
					joinLink, err = team.EnsureInviteLink(tx, m.UserID)
					return err
				}))
				require.NoError(t, manage(other.Id, holder.Id, "disable"))
				require.ErrorIs(t, viewer.RequireOpenTicket(ticket.ID), gorm.ErrRecordNotFound)
				require.ErrorIs(t, ApplyTeamLink(holder.Id, joinLink), ErrTeamAccess)
				require.ErrorIs(t, TeamMutation(tm.ID, owner.Id, nil, func(tx *gorm.DB, team *Team, m TeamMember) error {
					return team.ChangeOwnership(tx, m, "transfer", holder.Id)
				}), ErrTeamAccess)
				_, _, _, err = AuthenticateTeamKey(raws[0])
				require.ErrorIs(t, err, ErrTeamAccess)
				require.ErrorIs(t, ReserveTeamCall(tm.ID, keys[0].ID, creds[0].Digest, "disabled", "m", 1, when), ErrTeamAccess)
				cards, err := ListTeams(holder.Id)
				require.NoError(t, err)
				for _, card := range cards {
					assert.NotEqual(t, tm.ID, card.ID)
				}
				require.ErrorIs(t, TeamMutation(tm.ID, holder.Id, nil, func(*gorm.DB, *Team, TeamMember) error { return nil }), ErrTeamAccess)
				require.NoError(t, SettleTeamCall(tm.ID, winning.Name, 30, false))
				require.NoError(t, SettleTeamCall(tm.ID, winning.Name, 30, false))
				assert.Equal(t, 70, member(holder.Id).AvailableQuota)
				require.NoError(t, manage(other.Id, holder.Id, "enable"))
				_, _, _, err = AuthenticateTeamKey(raws[0])
				require.NoError(t, err)
				require.NoError(t, ReserveTeamCall(tm.ID, keys[0].ID, creds[0].Digest, "before-removal", "m", 50, when))
				require.NoError(t, manage(other.Id, holder.Id, "remove"))
				join(holder.Id, TeamMemberRole)
				require.ErrorIs(t, edit(other.Id, holder.Id, allocate), ErrTeamMemberChanged)
				_, _, _, err = AuthenticateTeamKey(raws[0])
				require.Error(t, err)
				require.NoError(t, SettleTeamCall(tm.ID, "before-removal", 0, true))
				require.NoError(t, SettleTeamCall(tm.ID, "before-removal", 0, true))
				fresh := member(holder.Id)
				assert.Zero(t, fresh.AvailableQuota)
				assert.Zero(t, fresh.HeldQuota)
				assert.Empty(t, fresh.Remark)
				assert.NotEqual(t, initial.Generation, fresh.Generation)
				require.NoError(t, db.First(tm, tm.ID).Error)
				assert.Equal(t, 970, tm.Balance)
				assert.Zero(t, tm.Reserved)
			})
			t.Run("atomic task settlement", func(t *testing.T) {
				instant := when.Add(3 * 24 * time.Hour)
				limit := 13
				require.NoError(t, db.First(&project, project.ID).Error)
				require.NoError(t, db.Model(&project).Update("quota_limit", project.Spent+limit).Error)
				assert.ErrorIs(t, ReserveTeamCall(id, project.ID, project.Digest, "over-key", "m", limit+1, instant), ErrTeamFunds)
				require.NoError(t, ReserveTeamCall(id, project.ID, project.Digest, "async", "m", limit, instant))
				row := Task{TaskID: prefix + "async", UserId: -personal.ID, Status: TaskStatusSubmitted, Quota: 8, PrivateData: TaskPrivateData{TeamID: id, TeamRequest: "async"}}
				require.ErrorIs(t, row.InsertWithContext(context.Background()), ErrTeamInput)
				row.UserId = -project.ID
				require.NoError(t, row.InsertWithContext(context.Background()))
				row.Status = TaskStatusSuccess
				row.PrivateData.TeamRequest = "missing"
				won, err := row.UpdateWithStatus(TaskStatusSubmitted)
				require.Error(t, err)
				assert.False(t, won)
				var persisted Task
				require.NoError(t, db.First(&persisted, row.ID).Error)
				assert.Equal(t, TaskStatus(TaskStatusSubmitted), persisted.Status)
				persisted.Status = TaskStatusSuccess
				won, err = persisted.UpdateWithStatus(TaskStatusSubmitted)
				require.NoError(t, err)
				require.True(t, won)
				won, err = persisted.UpdateWithStatus(TaskStatusSubmitted)
				require.NoError(t, err)
				assert.False(t, won)
				var usage TeamUsage
				require.NoError(t, db.First(&usage, "team_id=? AND request_id=?", id, "async").Error)
				assert.Equal(t, 8, usage.Charge)
				assert.Equal(t, "settled", usage.State)
			})
			t.Run("live personal balance", func(t *testing.T) {
				useUserCacheMiniRedis(t)
				batch := common.BatchUpdateEnabled
				common.BatchUpdateEnabled = true
				t.Cleanup(func() { common.BatchUpdateEnabled = batch })
				var u User
				require.NoError(t, db.First(&u, owner.Id).Error)
				require.NoError(t, populateUserCache(u))
				session := UserSession{SID: prefix, UserID: u.Id, Status: UserSessionStatusActive, UserAuthVersion: u.AuthVersion, Version: 1, RefreshHash: prefix, ExpiresAt: time.Now().Add(time.Hour).Unix()}
				require.NoError(t, db.Create(&session).Error)
				identity := AuthSessionIdentity{SessionID: session.SID, UserID: u.Id, UserAuthVersion: u.AuthVersion, SessionVersion: 1}
				reserved, err := TryReserveUserQuota(u.Id, 700)
				require.NoError(t, err)
				require.True(t, reserved)
				assert.ErrorIs(t, TransferTeamFunds(id, identity, 61, "deposit", "live-denied"), ErrTeamFunds)
				require.NoError(t, TransferTeamFunds(id, identity, 40, "deposit", "live-deposit"))
				require.NoError(t, TransferTeamFunds(id, identity, 40, "deposit", "live-deposit"))
				batchUpdate()
				live, err := getUserQuotaCache(u.Id)
				require.NoError(t, err)
				assert.Equal(t, 20, live)
				require.NoError(t, db.Model(&u).Select("quota").Scan(&balance).Error)
				assert.Equal(t, 20, balance)
				require.NoError(t, db.Model(&u).UpdateColumn("quota", 5).Error)
				assert.ErrorIs(t, TransferTeamFunds(id, identity, 10, "deposit", "db-declined"), ErrTeamFunds)
				live, err = getUserQuotaCache(u.Id)
				require.NoError(t, err)
				assert.Equal(t, 20, live, "the rolled back DB debit restores the cache reservation")
				require.NoError(t, db.Model(&u).UpdateColumn("quota", 20).Error)
				require.NoError(t, TransferTeamFunds(id, identity, 7, "withdraw", "live-withdraw"))
				live, err = getUserQuotaCache(u.Id)
				require.NoError(t, err)
				assert.Equal(t, 27, live)
				require.NoError(t, db.Model(&u).Select("quota").Scan(&balance).Error)
				assert.Equal(t, live, balance)

				closing, err := CreateTeam(u.Id, TeamSettings{Name: "close with live cache"}, "UTC")
				require.NoError(t, err)
				require.NoError(t, TransferTeamFunds(closing.ID, identity, 4, "deposit", "dissolution-funds"))
				require.NoError(t, DissolveTeam(closing.ID, identity, closing.Name, 4))
				assert.ErrorIs(t, DissolveTeam(closing.ID, identity, closing.Name, 4), ErrTeamAccess)
				live, err = getUserQuotaCache(u.Id)
				require.NoError(t, err)
				assert.Equal(t, 27, live, "the committed credit is usable without waiting for cache expiry")
				require.NoError(t, db.Model(&u).Select("quota").Scan(&balance).Error)
				assert.Equal(t, live, balance)
			})
		})
	}
}
