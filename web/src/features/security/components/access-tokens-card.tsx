/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { useSearch } from '@tanstack/react-router'
import { KeyRound, Plus } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { Dialog } from '@/components/dialog'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { SecureVerificationDialog } from '@/features/auth/secure-verification'
import { AuditLogViewer } from '@/features/usage-logs/audit/components/audit-log-viewer'
import { useEditorPage, useSearchPage } from '@/hooks/use-editor-page'
import { toIntlLocale } from '@/i18n/languages'
import { useAuthStore } from '@/stores/auth-store'

import type { AccessTokenItem as AccessToken } from '../api'
import { useAccessTokens } from '../hooks/use-access-tokens'
import { AccessTokenItem } from './access-token-item'
import { AccessTokenCreateDialog } from './dialogs/access-token-create-dialog'
import { AccessTokenDialog } from './dialogs/access-token-dialog'
import { AccessTokenEditDialog } from './dialogs/access-token-edit-dialog'

export function AccessTokensCard() {
  const userId = useAuthStore((state) => state.auth.user?.id)
  return <AccountTokens key={userId} />
}

function AccountTokens() {
  const { t, i18n } = useTranslation()
  const { editor, openEditor, closeEditor } = useEditorPage()
  const records = useSearch({
    strict: false,
    select: (search) => search.records,
  })
  const { openPage, closePage } = useSearchPage('records', 'editor')
  const access = useAccessTokens(editor)
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const timeFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    [locale]
  )
  const formatTime = (seconds: number) =>
    timeFormat.format(new Date(seconds * 1000))
  const [revokeTarget, setRevokeTarget] = useState<
    AccessToken | 'legacy' | null
  >(null)
  const catalog = access.catalog.isSuccess ? access.catalog.data : undefined
  const list = access.list.isSuccess ? access.list.data : undefined
  const editTarget = list?.items.find((token) => token.id === editor)
  // Resolve the ref only from this account's list. A missing token must not
  // silently expose an unfiltered record view.
  const recordRef =
    records === 'legacy'
      ? list?.legacy?.token_ref
      : list?.items.find((token) => token.id === records)?.token_ref
  const showRecords = editor === undefined && records !== undefined
  const recordsReady = showRecords && (records === 'all' || !!recordRef)
  const targetMissing =
    !!list &&
    ((typeof editor === 'number' && !editTarget) ||
      (showRecords && records !== 'all' && !recordRef))
  const resourceLabels = useMemo(
    () =>
      new Map(
        catalog?.groups.flatMap((group) =>
          group.resources.map(
            (resource) => [resource.resource, resource.label_key] as const
          )
        ) ?? []
      ),
    [catalog]
  )
  const atLimit = !!list && !!catalog && list.items.length >= catalog.max_tokens
  const limitMessage =
    atLimit && catalog
      ? t('You can create up to {{count}} access tokens', {
          count: catalog.max_tokens,
        })
      : ''
  const loadFailed =
    (access.list.isError &&
      (editor !== undefined || (showRecords && records !== 'all'))) ||
    (access.catalog.isError && editor !== undefined)
  let pageError = ''
  if (targetMissing) pageError = t('access token not found')
  else if (loadFailed) pageError = t('Failed to load access tokens')
  else if (editor === 'new') pageError = limitMessage
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  const confirmRevoke = async () => {
    const target = revokeTarget
    if (access.pending || !target) return
    setRevokeTarget(null)
    if (target === 'legacy') await access.revokeLegacy()
    else await access.revoke(target.id)
  }

  let content: ReactNode
  if (access.list.isPending) {
    content = <LoadingState size='sm' className='min-h-24' />
  } else if (access.list.isError || !list) {
    content = (
      <ErrorState
        className='min-h-40'
        title={t('Failed to load access tokens')}
        onRetry={() => void access.list.refetch()}
        retrying={access.list.isFetching}
      />
    )
  } else {
    const legacy = list.legacy
    content = (
      <div className='space-y-3'>
        {legacy && (
          <div className='bg-muted rounded-tile space-y-2 p-4'>
            <div className='flex flex-wrap items-center gap-2'>
              <Badge variant='outline'>{t('Legacy token')}</Badge>
              <code className='text-muted-foreground text-xs'>
                …{legacy.token_hint}
              </code>
            </div>
            <p className='text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs'>
              {legacy.created_at ? (
                <span>
                  {t('Created {{time}}', {
                    time: formatTime(legacy.created_at),
                  })}
                </span>
              ) : null}
              <span>
                {legacy.last_used_at
                  ? t('Last used {{time}}', {
                      time: formatTime(legacy.last_used_at),
                    })
                  : t('Never used')}
              </span>
            </p>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <p className='text-sm'>
                {t(
                  'The legacy token stops working on {{date}}. Create a new token to replace it.',
                  { date: formatTime(legacy.retire_at) }
                )}
              </p>
              <div className='flex flex-wrap gap-2'>
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => openPage({ records: 'legacy' })}
                >
                  {t('Access records')}
                </Button>
                <Button
                  size='sm'
                  variant='destructive'
                  disabled={access.pending}
                  onClick={() => setRevokeTarget('legacy')}
                >
                  {t('Revoke')}
                </Button>
              </div>
            </div>
          </div>
        )}
        {list.items.length === 0 ? (
          <EmptyState
            icon={KeyRound}
            className='min-h-40'
            title={t('No access tokens')}
          />
        ) : (
          <div className='flex flex-col gap-3'>
            {list.items.map((token) => (
              <div key={token.id} className='bg-muted rounded-tile px-4'>
                <AccessTokenItem
                  token={token}
                  resourceLabels={resourceLabels}
                  formatTime={formatTime}
                  now={now}
                  disabled={access.pending}
                  canEdit={!!catalog}
                  onEdit={(target) => openEditor(target.id)}
                  onShowRecords={(target) => openPage({ records: target.id })}
                  onRevoke={setRevokeTarget}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      <Card data-card-hover='false'>
        <CardHeader>
          <CardTitle>{t('Access tokens')}</CardTitle>
          <CardDescription>
            {t(
              'Use access tokens to call the dashboard API from scripts. Each token only has the permissions you select.'
            )}
          </CardDescription>
          <CardAction className='flex flex-wrap justify-end gap-2'>
            <Button
              size='sm'
              variant='outline'
              onClick={() => openPage({ records: 'all' })}
            >
              {t('Access records')}
            </Button>
            <Button
              size='sm'
              disabled={!list || !catalog || atLimit || access.pending}
              onClick={() => openEditor('new')}
            >
              <Plus data-icon='inline-start' />
              {t('Create access token')}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className='space-y-2'>
          {limitMessage && (
            <p className='text-muted-foreground text-xs'>{limitMessage}</p>
          )}
          {content}
        </CardContent>
      </Card>
      {pageError && !access.createdToken && !access.pending && (
        <Dialog
          page
          open
          title={t('Access tokens')}
          onOpenChange={(next) => {
            if (next) return
            if (showRecords) closePage()
            else closeEditor()
          }}
        >
          <ErrorState
            title={pageError}
            onRetry={
              loadFailed
                ? () => {
                    if (access.list.isError) void access.list.refetch()
                    if (access.catalog.isError && editor !== undefined) {
                      void access.catalog.refetch()
                    }
                  }
                : undefined
            }
          />
        </Dialog>
      )}
      {editor === 'new' && list && catalog && !atLimit && (
        <AccessTokenCreateDialog
          open
          hidden={access.showVerification || !!access.createdToken}
          catalog={catalog}
          pending={access.pending}
          onOpenChange={(next) => !next && closeEditor()}
          onCreate={access.create}
        />
      )}
      {catalog && editTarget && (
        <AccessTokenEditDialog
          key={editTarget.id}
          token={editTarget}
          hidden={access.showVerification}
          catalog={catalog}
          pending={access.updatePending}
          onClose={() => closeEditor()}
          onSave={(input) => access.update(editTarget.id, input)}
        />
      )}
      {access.createdToken && (
        <AccessTokenDialog
          token={access.createdToken}
          onClose={access.clearCreatedToken}
        />
      )}
      <SecureVerificationDialog {...access.verificationDialogProps} />
      <ConfirmDialog
        open={revokeTarget !== null}
        onOpenChange={(open) => {
          if (!open && !access.pending) setRevokeTarget(null)
        }}
        title={t('Revoke')}
        desc={t(
          'Revoke this access token? Scripts using it stop working immediately.'
        )}
        confirmText={t('Revoke')}
        destructive
        isLoading={access.pending}
        handleConfirm={() => void confirmRevoke()}
      />
      <Sheet
        open={recordsReady}
        onOpenChange={(open) => {
          if (!open) closePage()
        }}
      >
        <SheetContent page>
          <SheetHeader>
            <SheetTitle>{t('Access records')}</SheetTitle>
            <SheetDescription>
              {t(
                'Audit records start after this feature was enabled. Earlier records remain in Common Logs.'
              )}
            </SheetDescription>
          </SheetHeader>
          <div className='min-h-0 min-w-0 flex-1'>
            {recordsReady && (
              <AuditLogViewer
                key={records}
                scope='self'
                accessOnly
                currentTokenRef={recordRef}
                defaultTokenScope={recordRef ? 'current' : undefined}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
