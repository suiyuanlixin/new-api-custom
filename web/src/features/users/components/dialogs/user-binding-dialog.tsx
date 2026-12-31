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
import { useQuery } from '@tanstack/react-query'
import {
  Mail,
  Globe,
  MessageCircle,
  Send,
  Link2,
  Unlink,
  Loader2,
  Eye,
  EyeOff,
} from 'lucide-react'
import { useEffect, useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { IconGithub, IconDiscord } from '@/assets/brand-icons'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Dialog } from '@/components/dialog'
import { ErrorState } from '@/components/error-state'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { handleServerError } from '@/lib/handle-server-error'
import { indexCustomOAuthBindings } from '@/lib/oauth'
import { AuthOperationError } from '@/lib/secure-verification'
import { requireServerSuccess } from '@/lib/server-error-message'
import { statusQueryOptions } from '@/lib/status-query'
import { useAuthStore } from '@/stores/auth-store'

import {
  getUser,
  getUserOAuthBindings,
  adminClearUserBinding,
  adminUnbindCustomOAuth,
} from '../../api'
import { isUserDeleted } from '../../constants'
import { useUsers } from '../users-provider'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  userId: number | null
  onUnbindSuccess?: () => void
}

interface BindingItem {
  key: string
  label: string
  icon: React.ReactNode
  value: string
  type: 'builtin' | 'custom'
  providerId?: number
  isBound: boolean
  isEnabled: boolean
}

interface StatusInfo {
  github_oauth?: boolean
  discord_oauth?: boolean
  oidc_enabled?: boolean
  wechat_login?: boolean
  telegram_oauth?: boolean
  linuxdo_oauth?: boolean
  custom_oauth_providers?: Array<{
    id: number
    name: string
    icon?: string
  }>
}

const BUILTIN_BINDINGS: ReadonlyArray<{
  key: string
  field: string
  label: string
  icon: React.ReactNode
  statusKey: keyof StatusInfo | null
}> = [
  {
    key: 'email',
    field: 'email',
    label: 'Email',
    icon: <Mail className='h-4 w-4' />,
    statusKey: null,
  },
  {
    key: 'github',
    field: 'github_id',
    label: 'GitHub',
    icon: <IconGithub className='h-4 w-4' />,
    statusKey: 'github_oauth',
  },
  {
    key: 'discord',
    field: 'discord_id',
    label: 'Discord',
    icon: <IconDiscord className='h-4 w-4' />,
    statusKey: 'discord_oauth',
  },
  {
    key: 'wechat',
    field: 'wechat_id',
    label: 'WeChat',
    icon: <MessageCircle className='h-4 w-4' />,
    statusKey: 'wechat_login',
  },
  {
    key: 'oidc',
    field: 'oidc_id',
    label: 'OIDC',
    icon: <Globe className='h-4 w-4' />,
    statusKey: 'oidc_enabled',
  },
  {
    key: 'telegram',
    field: 'telegram_id',
    label: 'Telegram',
    icon: <Send className='h-4 w-4' />,
    statusKey: 'telegram_oauth',
  },
  {
    key: 'linuxdo',
    field: 'linux_do_id',
    label: 'LinuxDO',
    icon: <Globe className='h-4 w-4' />,
    statusKey: 'linuxdo_oauth',
  },
]

function CustomProviderIcon(props: { iconUrl?: string }) {
  if (!props.iconUrl) return <Link2 className='h-4 w-4' />
  return (
    <img
      src={props.iconUrl}
      alt=''
      className='h-4 w-4 rounded-sm object-contain'
      onError={(e) => {
        e.currentTarget.style.display = 'none'
      }}
    />
  )
}

export function UserBindingDialog(props: Props) {
  if (!props.open || !props.userId) return null
  return <AccountBindings key={props.userId} {...props} userId={props.userId} />
}

function AccountBindings(props: Props & { userId: number }) {
  const { t } = useTranslation()
  const { requestVerification, verificationActive, cancelVerification } =
    useUsers()
  const viewerId = useAuthStore((s) => s.auth.user?.id)
  useEffect(() => cancelVerification, [cancelVerification])
  const [showBoundOnly, setShowBoundOnly] = useState(true)
  const [unbindTarget, setUnbindTarget] = useState<BindingItem | null>(null)
  const [unbinding, setUnbinding] = useState(false)
  const { data: statusInfo, isLoading: statusLoading } =
    useQuery(statusQueryOptions)
  const {
    data,
    isLoading: loading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['user-bindings', viewerId, props.userId],
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const [account, bindings] = await Promise.all([
        getUser(props.userId),
        getUserOAuthBindings(props.userId),
      ])
      const user = requireServerSuccess(account).data
      if (!user || user.id !== props.userId || isUserDeleted(user)) {
        throw new Error('Failed to load')
      }
      return { user, oauthBindings: requireServerSuccess(bindings).data ?? [] }
    },
    meta: { errorToast: false },
  })
  const user = data?.user
  const oauthBindings = data?.oauthBindings

  const allBindings = useMemo<BindingItem[]>(() => {
    const items: BindingItem[] = []
    const status = statusInfo as StatusInfo | undefined

    for (const field of BUILTIN_BINDINGS) {
      const value = user
        ? String((user as Record<string, unknown>)[field.field] || '')
        : ''
      const isBound = !!value
      const isEnabled =
        field.statusKey == null ? true : Boolean(status?.[field.statusKey])

      items.push({
        key: field.key,
        label: field.label,
        icon: field.icon,
        value: isBound ? value : '',
        type: 'builtin',
        isBound,
        isEnabled,
      })
    }

    const oauthBindingMap = indexCustomOAuthBindings(oauthBindings ?? [])

    const customProviders = status?.custom_oauth_providers || []
    const seenProviderIds = new Set<number>()

    for (const provider of customProviders) {
      seenProviderIds.add(provider.id)
      const binding = oauthBindingMap.get(provider.id)
      items.push({
        key: `oauth_${provider.id}`,
        label: provider.name || String(provider.id),
        icon: <CustomProviderIcon iconUrl={provider.icon} />,
        value: binding?.provider_user_id || '',
        type: 'custom',
        providerId: provider.id,
        isBound: !!binding,
        isEnabled: true,
      })
    }

    for (const binding of oauthBindings ?? []) {
      if (!seenProviderIds.has(binding.provider_id)) {
        items.push({
          key: `oauth_${binding.provider_id}`,
          label: binding.provider_name || String(binding.provider_id),
          icon: <Link2 className='h-4 w-4' />,
          value: binding.provider_user_id || '-',
          type: 'custom',
          providerId: binding.provider_id,
          isBound: true,
          isEnabled: false,
        })
      }
    }

    return items
  }, [user, oauthBindings, statusInfo])

  const displayedBindings = showBoundOnly
    ? allBindings.filter((b) => b.isBound)
    : allBindings

  const boundCount = allBindings.filter((b) => b.isBound).length

  const handleUnbind = async () => {
    if (!unbindTarget || !props.userId) return
    setUnbinding(true)
    try {
      const userId = props.userId
      const verification = {
        scope: 'admin.user.binding.clear',
        title: t('Verify to unbind account'),
        description: t(
          'Confirm your identity before unbinding {{provider}} from this user.',
          { provider: unbindTarget.label }
        ),
      } as const
      let res
      if (unbindTarget.type === 'builtin') {
        const proof = await requestVerification({
          ...verification,
          context: { user_id: userId, binding_type: unbindTarget.key },
        })
        if (!proof) return
        res = await adminClearUserBinding(
          userId,
          unbindTarget.key,
          proof.proof_token
        )
      } else if (unbindTarget.providerId) {
        const proof = await requestVerification({
          ...verification,
          context: { user_id: userId, provider_id: unbindTarget.providerId },
        })
        if (!proof) return
        res = await adminUnbindCustomOAuth(
          userId,
          unbindTarget.providerId,
          proof.proof_token
        )
      }
      if (res?.success) {
        toast.success(
          t('Unbound {{provider}}', { provider: unbindTarget.label })
        )
        await refetch()
        props.onUnbindSuccess?.()
      } else {
        handleServerError(res, t('Unbind failed'))
      }
    } catch (error) {
      handleServerError(AuthOperationError.from(error), t('Unbind failed'))
    } finally {
      setUnbinding(false)
      setUnbindTarget(null)
    }
  }

  return (
    <>
      <Dialog
        page
        open={props.open}
        onOpenChange={props.onOpenChange}
        title={
          <>
            <Link2 className='h-5 w-5' />
            {t('Account Binding Management')}
          </>
        }
        description={t('Manage account bindings for this user')}
        titleClassName='flex items-center gap-2'
        descriptionClassName='sr-only'
        contentHeight='auto'
        bodyClassName='space-y-4'
      >
        {isError && (
          <ErrorState
            title={t('Failed to load')}
            onRetry={() => void refetch()}
          />
        )}
        {!isError && (loading || statusLoading) && (
          <div className='flex items-center justify-center py-8'>
            <Loader2 className='text-muted-foreground h-6 w-6 animate-spin' />
          </div>
        )}
        {!isError && !loading && !statusLoading && (
          <div className='space-y-3'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              {user && (
                <p className='text-muted-foreground text-sm break-all'>
                  {user.username} (ID: {user.id})
                </p>
              )}
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant='ghost'
                        size='sm'
                        className='h-7 gap-1.5 px-2 text-xs'
                        onClick={() => setShowBoundOnly((value) => !value)}
                      />
                    }
                  >
                    {showBoundOnly ? (
                      <Eye className='h-3.5 w-3.5' />
                    ) : (
                      <EyeOff className='h-3.5 w-3.5' />
                    )}
                    {showBoundOnly ? t('Show All') : t('Bound Only')}
                  </TooltipTrigger>
                  <TooltipContent>
                    {showBoundOnly
                      ? t('Show all providers including unbound')
                      : t('Show only bound providers')}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>

            {displayedBindings.length === 0 ? (
              <p className='text-muted-foreground py-4 text-center text-sm'>
                {showBoundOnly
                  ? t('This user has no bindings')
                  : t('No providers available')}
              </p>
            ) : (
              <div className='scroll-cards grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3'>
                {displayedBindings.map((binding) => (
                  <div
                    key={binding.key}
                    data-card-title={binding.label}
                    className={`bg-muted rounded-tile flex min-w-0 items-center justify-between gap-2 px-4 py-3 ${
                      !binding.isBound ? 'opacity-50' : ''
                    }`}
                  >
                    <div className='flex min-w-0 items-center gap-2.5'>
                      <div className='text-muted-foreground shrink-0'>
                        {binding.icon}
                      </div>
                      <div className='min-w-0'>
                        <div className='flex flex-wrap items-center gap-1.5'>
                          <span className='text-sm font-medium break-all'>
                            {binding.label}
                          </span>
                          {!binding.isEnabled && (
                            <StatusBadge
                              variant='neutral'
                              label={t('Disabled')}
                              copyable={false}
                              size='sm'
                            />
                          )}
                        </div>
                        <p className='text-muted-foreground text-xs break-all'>
                          {binding.isBound ? binding.value : t('Not bound')}
                        </p>
                      </div>
                    </div>
                    {binding.isBound && (
                      <Button
                        variant='ghost'
                        size='sm'
                        aria-label={`${t('Unbind')} ${binding.label}`}
                        className='text-destructive hover:text-destructive size-9 shrink-0 p-0'
                        onClick={() => setUnbindTarget(binding)}
                      >
                        <Unlink className='h-3.5 w-3.5' />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <p className='text-muted-foreground text-xs'>
              {t('Bound')}: {boundCount} / {allBindings.length}
            </p>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={!!unbindTarget && !verificationActive}
        onOpenChange={(open) => !open && setUnbindTarget(null)}
        title={t('Confirm Unbind')}
        desc={t(
          'Are you sure you want to unbind {{provider}} for this user? The user will no longer be able to log in via this method.',
          {
            provider: unbindTarget?.label || '',
          }
        )}
        confirmText={t('Confirm Unbind')}
        destructive
        handleConfirm={handleUnbind}
        isLoading={unbinding}
      />
    </>
  )
}
