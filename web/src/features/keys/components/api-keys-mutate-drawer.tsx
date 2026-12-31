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
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, KeyRound, Settings2, WalletCards } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm, useWatch, type SubmitErrorHandler } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { DateTimePicker } from '@/components/datetime-picker'
import {
  SideDrawerSection,
  SideDrawerSectionHeader,
  sideDrawerContentClassName,
  sideDrawerFooterClassName,
  sideDrawerFormClassName,
  sideDrawerHeaderClassName,
  sideDrawerSwitchItemClassName,
} from '@/components/drawer-layout'
import { ErrorState } from '@/components/error-state'
import { MultiSelect } from '@/components/multi-select'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { RelatedPolicyLink } from '@/features/system-settings/request-policies/related-policy-link'
import { useTeamData, type Member } from '@/features/teams/api'
import { teamKeyAction, type TeamKeyFormData } from '@/features/teams/keys'
import { useTeamWorkspace } from '@/features/teams/workspace'
import { useStatus } from '@/hooks/use-status'
import { getUserModels, getUserGroups } from '@/lib/api'
import { AUTO_GROUP, DEFAULT_GROUP } from '@/lib/constants'
import { getCurrencyDisplay, getCurrencyLabel } from '@/lib/currency'
import { handleServerError } from '@/lib/handle-server-error'
import { parseHeaderNavModulesFromStatus } from '@/lib/nav-modules'
import {
  requireServerSuccess,
  translateServerText,
} from '@/lib/server-error-message'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

import {
  createApiKey,
  updateApiKey,
  getApiKey,
  getTokenAutoGroups,
  getTokenGroupStatus,
} from '../api'
import { ERROR_MESSAGES, SUCCESS_MESSAGES } from '../constants'
import {
  getApiKeyFormSchema,
  type ApiKeyFormValues,
  getApiKeyFormDefaultValues,
  transformFormDataToPayload,
  transformApiKeyToFormDefaults,
} from '../lib'
import {
  ApiKeyGroupCombobox,
  type ApiKeyGroupOption,
} from './api-key-group-combobox'
import { useApiKeys } from './api-keys-provider'
import { AutoGroupOrderEditor } from './auto-group-order-editor'

type ApiKeyMutateDrawerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  keyId?: number
}

export function ApiKeysMutateDrawer(props: ApiKeyMutateDrawerProps) {
  const { triggerRefresh } = useApiKeys()
  const info = useTeamWorkspace()
  if (!props.open || (info && info.role !== 'owner')) return null
  const team = info
    ? {
        id: info.team.id,
        save: (fields: TeamKeyFormData) =>
          teamKeyAction(
            info.team.id,
            props.keyId !== undefined ? 'update' : 'create',
            props.keyId !== undefined ? [props.keyId] : [],
            fields
          ),
      }
    : undefined
  return (
    <WorkspaceKeyDrawer
      key={props.keyId ?? 'new'}
      {...props}
      team={team}
      triggerRefresh={triggerRefresh}
    />
  )
}
export function WorkspaceKeyDrawer({
  open,
  onOpenChange,
  keyId,
  triggerRefresh,
  team,
}: ApiKeyMutateDrawerProps & {
  triggerRefresh: () => void
  team?: {
    id: number
    save: (data: TeamKeyFormData) => Promise<{ success: boolean }>
  }
}) {
  const teamId = team?.id
  const { t } = useTranslation()
  const isUpdate = keyId !== undefined
  const { status, loading: statusLoading } = useStatus()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const initialized = useRef(false)
  const defaultUseAutoGroup = status?.default_use_auto_group === true
  const teamMembers = useTeamData<{ members: Member[] }>(
    `/${teamId}/view/members`,
    !!teamId && open
  )
  const memberOptions = useMemo(
    () =>
      (teamMembers.data?.members ?? [])
        .filter((member) => member.role !== 'owner')
        .map((member) => ({
          label: member.username,
          value: String(member.user_id),
        })),
    [teamMembers.data]
  )

  const userId = useAuthStore((state) => state.auth.user?.id)
  const showProbes =
    !!status &&
    parseHeaderNavModulesFromStatus(status as Record<string, unknown>)
      .channelStatus.enabled
  const groupStatus = useQuery({
    queryKey: ['token-group-status', userId, teamId ?? 'personal', 'groups'],
    queryFn: async () =>
      requireServerSuccess(await getTokenGroupStatus(teamId)).data,
    enabled: open && showProbes,
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: false,
    meta: { errorToast: false, errorRedirect: false },
  })
  // Fetch models
  const { data: modelsData } = useQuery({
    queryKey: ['user-models', userId, teamId ?? 'personal'],
    queryFn: async () => requireServerSuccess(await getUserModels(teamId)),
    enabled: open,
    staleTime: 0,
  })

  // Fetch groups
  const { data: groupsData, isFetchedAfterMount: groupsFetched } = useQuery({
    queryKey: ['user-groups', userId, teamId ?? 'personal'],
    queryFn: async () => requireServerSuccess(await getUserGroups(teamId)),
    enabled: open,
    staleTime: 0,
  })

  const {
    data: currentRow,
    isError: apiKeyError,
    refetch: reloadKey,
  } = useQuery({
    queryKey: ['api-key', userId, teamId ?? 'personal', keyId],
    queryFn: async () => {
      if (keyId === undefined) throw new Error(ERROR_MESSAGES.LOAD_FAILED)
      const record = requireServerSuccess(await getApiKey(keyId, teamId)).data
      if (!record || record.id !== keyId) {
        throw new Error(ERROR_MESSAGES.LOAD_FAILED)
      }
      return record
    },
    enabled: open && isUpdate,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    meta: { errorToast: false },
  })

  const { data: autoGroupsData, isFetchedAfterMount: autoGroupsFetched } =
    useQuery({
      queryKey: ['token-auto-groups', userId, teamId ?? 'personal'],
      queryFn: async () =>
        requireServerSuccess(await getTokenAutoGroups(teamId)),
      enabled: open,
      staleTime: 0,
    })

  const models = modelsData?.data || []
  const groups = useMemo<ApiKeyGroupOption[]>(
    () =>
      Object.entries(groupsData?.data || {}).map(([key, info]) => {
        let description = key
        if (key === AUTO_GROUP) description = info.desc ?? ''
        else if (info.desc) description = translateServerText(t, info.desc)
        return {
          value: key,
          label: key === AUTO_GROUP ? 'Auto' : key,
          desc: description,
          ratio: info.ratio,
          tag: info.tag,
        }
      }),
    [groupsData, t]
  )
  const backendHasAuto = groups.some((g) => g.value === AUTO_GROUP)
  const availableAutoGroupNames = useMemo(
    () =>
      groups.filter((group) => group.value !== AUTO_GROUP).map((g) => g.value),
    [groups]
  )
  const globalAutoGroups = useMemo(() => {
    const available = new Set(availableAutoGroupNames)
    return (autoGroupsData?.data?.groups || []).filter((group) =>
      available.has(group)
    )
  }, [autoGroupsData, availableAutoGroupNames])
  const globalAutoGroupOptions = useMemo(() => {
    const groupsByValue = new Map(groups.map((group) => [group.value, group]))
    return globalAutoGroups.flatMap((group) => {
      const option = groupsByValue.get(group)
      return option ? [option] : []
    })
  }, [globalAutoGroups, groups])
  const maxAutoGroups =
    Number.isInteger(autoGroupsData?.data?.max_count) &&
    Number(autoGroupsData?.data?.max_count) > 0
      ? Number(autoGroupsData?.data?.max_count)
      : 5
  const schema = useMemo(
    () => getApiKeyFormSchema(t, maxAutoGroups),
    [t, maxAutoGroups]
  )

  const form = useForm<ApiKeyFormValues>({
    resolver: zodResolver(schema),
    defaultValues: getApiKeyFormDefaultValues(defaultUseAutoGroup),
  })

  const isFormInitialized =
    open &&
    groupsFetched &&
    autoGroupsFetched &&
    (isUpdate ? currentRow?.id === keyId : !statusLoading)

  // The route keys this form by its record. Background updates must never
  // reset the draft while the user is editing it.
  useEffect(() => {
    if (!isFormInitialized || initialized.current) return
    initialized.current = true
    if (currentRow) {
      form.reset(
        transformApiKeyToFormDefaults(
          currentRow,
          availableAutoGroupNames,
          maxAutoGroups
        )
      )
    } else {
      form.reset(
        getApiKeyFormDefaultValues(defaultUseAutoGroup && backendHasAuto)
      )
    }
  }, [
    isFormInitialized,
    currentRow,
    form,
    defaultUseAutoGroup,
    backendHasAuto,
    availableAutoGroupNames,
    maxAutoGroups,
  ])
  const needsReissue = team && currentRow?.needs_reissue
  let accessPlaceholder = t('Owner only')
  if (teamMembers.isError) accessPlaceholder = t('Unavailable')
  else if (teamMembers.isPending) accessPlaceholder = t('Loading...')
  const canSubmit =
    isFormInitialized &&
    (!isUpdate || (!apiKeyError && currentRow?.id === keyId)) &&
    (!teamId || teamMembers.isSuccess)
  const [selectedGroup, autoGroupsMode, unlimitedQuota] = useWatch({
    control: form.control,
    name: ['group', 'auto_groups_mode', 'unlimited_quota'],
  })

  // Correct group after groups load: if the form value is not in available groups, fall back
  useEffect(() => {
    if (groups.length === 0) return
    const currentGroup = selectedGroup
    if (currentGroup && !groups.some((g) => g.value === currentGroup)) {
      const fallback =
        groups.find((g) => g.value === DEFAULT_GROUP)?.value ??
        groups[0]?.value ??
        ''
      form.setValue('group', fallback)
      if (currentGroup === AUTO_GROUP) {
        form.setValue('auto_groups', [])
        form.setValue('auto_groups_mode', 'inherit')
        form.setValue('cross_group_retry', false)
      }
    }
  }, [groups, form, selectedGroup])

  const onSubmit = async (data: ApiKeyFormValues) => {
    if (!canSubmit || isSubmitting) return
    setIsSubmitting(true)
    try {
      const basePayload = transformFormDataToPayload(data)
      // Updating a name or quota must not restore stale access from a previous listing.
      const saveAccess =
        !isUpdate ||
        currentRow?.needs_reissue ||
        form.getFieldState('allowed_user_ids').isDirty
      const allowed_user_ids =
        team && saveAccess ? data.allowed_user_ids : undefined

      if (isUpdate) {
        const result = team
          ? await team.save({ ...basePayload, allowed_user_ids })
          : await updateApiKey({
              ...basePayload,
              id: keyId,
            })
        if (result.success) {
          toast.success(t(SUCCESS_MESSAGES.API_KEY_UPDATED))
          onOpenChange(false)
          triggerRefresh()
        } else {
          handleServerError(result, t(ERROR_MESSAGES.UPDATE_FAILED))
        }
      } else {
        // Create mode - handle batch creation
        const count = data.tokenCount || 1
        let successCount = 0

        for (let i = 0; i < count; i++) {
          const payload = {
            ...basePayload,
            name:
              i === 0 && data.name
                ? data.name
                : `${data.name || 'default'}-${crypto.randomUUID().slice(0, 6)}`,
          }
          const result = team
            ? await team.save({ ...payload, allowed_user_ids })
            : await createApiKey(payload)
          if (result.success) {
            successCount++
          } else {
            handleServerError(result, t(ERROR_MESSAGES.CREATE_FAILED))
            break
          }
        }

        if (successCount > 0) {
          toast.success(
            t('Successfully created {{count}} API Key(s)', {
              count: successCount,
            })
          )
          onOpenChange(false)
          triggerRefresh()
        }
      }
    } catch (error) {
      handleServerError(error, t(ERROR_MESSAGES.UNEXPECTED))
    } finally {
      setIsSubmitting(false)
    }
  }

  const onInvalid: SubmitErrorHandler<ApiKeyFormValues> = () => {
    toast.error(t('Please fix the highlighted fields before saving'))
  }

  const handleSetExpiry = (months: number, days: number, hours: number) => {
    if (months === 0 && days === 0 && hours === 0) {
      form.setValue('expired_time', null)
      return
    }

    const now = new Date()
    now.setMonth(now.getMonth() + months)
    now.setDate(now.getDate() + days)
    now.setHours(now.getHours() + hours)

    form.setValue('expired_time', now)
  }

  const { meta: currencyMeta } = getCurrencyDisplay()
  const currencyLabel = getCurrencyLabel(t)
  const tokensOnly = currencyMeta.kind === 'tokens'
  const quotaLabel = t('Quota ({{currency}})', { currency: currencyLabel })
  const quotaPlaceholder = tokensOnly
    ? t('Enter quota in tokens')
    : t('Enter quota in {{currency}}', { currency: currencyLabel })
  let drawerTitle = isUpdate ? t('Update API Key') : t('Create API Key')
  let submitLabel = t('Save changes')
  if (needsReissue) {
    drawerTitle = t('Reissue API key')
    submitLabel = drawerTitle
  }
  if (isSubmitting) submitLabel = t('Saving...')

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent page className={sideDrawerContentClassName()}>
        <SheetHeader className={sideDrawerHeaderClassName()}>
          <SheetTitle>{drawerTitle}</SheetTitle>
          <SheetDescription>
            {isUpdate
              ? t('Update the API key by providing necessary info.')
              : t('Add a new API key by providing necessary info.')}
          </SheetDescription>
        </SheetHeader>
        {apiKeyError && (
          <ErrorState
            title={t(ERROR_MESSAGES.LOAD_FAILED)}
            onRetry={() => void reloadKey()}
          />
        )}
        <Form {...form}>
          <form
            id='api-key-form'
            hidden={apiKeyError}
            onSubmit={form.handleSubmit(onSubmit, onInvalid)}
            aria-busy={!isFormInitialized}
            inert={!isFormInitialized || isSubmitting ? true : undefined}
            className={sideDrawerFormClassName(
              'grid auto-rows-min content-start items-start gap-4 bg-transparent! p-0! lg:grid-cols-2 lg:grid-rows-[auto_1fr]'
            )}
          >
            <SideDrawerSection className='bg-card rounded-panel p-4 sm:p-6 lg:row-span-2'>
              <SideDrawerSectionHeader
                title={t('Basic Information')}
                description={t('Set API key basic information')}
                icon={<KeyRound className='size-4' />}
                iconTone='info'
              />
              <FormField
                control={form.control}
                name='name'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('Name')}</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder={t('Enter a name')} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {team && (
                <FormField
                  control={form.control}
                  name='allowed_user_ids'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Who can use this key')}</FormLabel>
                      <FormControl>
                        <MultiSelect
                          options={memberOptions}
                          aria-label={t('Who can use this key')}
                          disabled={!teamMembers.isSuccess}
                          selected={field.value.map(String)}
                          onChange={(values) =>
                            field.onChange(values.map(Number))
                          }
                          placeholder={accessPlaceholder}
                          emptyText={
                            memberOptions.length
                              ? undefined
                              : t('No other team members')
                          }
                          maxVisibleChips={4}
                        />
                      </FormControl>
                      <FormDescription>
                        {t(
                          'The owner always has access. Each selected member gets a separate credential.'
                        )}
                        {needsReissue && (
                          <span className='text-warning block'>
                            {t(
                              'Saving reissues this key. Old copies will not work.'
                            )}
                          </span>
                        )}
                      </FormDescription>
                      {teamMembers.isError && (
                        <div className='flex flex-wrap items-center gap-2'>
                          <p role='alert' className='text-destructive text-sm'>
                            {t('Could not load team members.')}
                          </p>
                          <Button
                            type='button'
                            variant='outline'
                            size='sm'
                            disabled={teamMembers.isFetching}
                            onClick={() => void teamMembers.refetch()}
                          >
                            {t('Retry')}
                          </Button>
                        </div>
                      )}
                    </FormItem>
                  )}
                />
              )}

              <FormField
                control={form.control}
                name='group'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('Group')}</FormLabel>
                    <FormControl>
                      <ApiKeyGroupCombobox
                        options={groups}
                        groupCards
                        hideChevronWhenSelected={!isUpdate}
                        groupStatus={showProbes ? groupStatus : undefined}
                        value={field.value}
                        onValueChange={(group) => {
                          field.onChange(group)
                          if (group === AUTO_GROUP) {
                            form.setValue('cross_group_retry', true, {
                              shouldDirty: true,
                            })
                            return
                          }
                          form.setValue('cross_group_retry', false, {
                            shouldDirty: true,
                          })
                        }}
                        placeholder={t('Select a group')}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {selectedGroup === AUTO_GROUP && (
                <FormField
                  control={form.control}
                  name='auto_groups'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Auto group order')}</FormLabel>
                      <FormDescription>
                        {t(
                          'Choose and order the groups this API key will try.'
                        )}
                      </FormDescription>
                      <FormControl>
                        <AutoGroupOrderEditor
                          value={field.value}
                          mode={autoGroupsMode}
                          options={groups}
                          globalOptions={globalAutoGroupOptions}
                          maxCount={maxAutoGroups}
                          onChange={(value) => {
                            form.setValue('auto_groups_mode', value.mode, {
                              shouldDirty: true,
                              shouldValidate: false,
                            })
                            form.setValue('auto_groups', value.groups, {
                              shouldDirty: true,
                              shouldValidate: true,
                            })
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {selectedGroup === AUTO_GROUP && (
                <FormField
                  control={form.control}
                  name='cross_group_retry'
                  render={({ field }) => (
                    <FormItem className={sideDrawerSwitchItemClassName()}>
                      <div className='flex flex-col gap-0.5'>
                        <FormLabel className='text-sm'>
                          {t('Cross-group retry')}
                        </FormLabel>
                        <FormDescription className='line-clamp-2 text-xs sm:line-clamp-none'>
                          {t(
                            'When enabled, if channels in the current group fail, it will try channels in the next group in order.'
                          )}
                          <RelatedPolicyLink section='routing' />
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch
                          checked={!!field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              )}

              <FormField
                control={form.control}
                name='expired_time'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('Expiration Time')}</FormLabel>
                    <div className='grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center'>
                      <FormControl>
                        <DateTimePicker
                          value={field.value ?? undefined}
                          onChange={(date) => field.onChange(date ?? null)}
                          placeholder={t('Never expires')}
                          className='min-w-0 [&_input[type=time]]:w-24 sm:[&_input[type=time]]:w-32'
                        />
                      </FormControl>
                      <div className='grid grid-cols-4 gap-2 sm:flex'>
                        <Button
                          type='button'
                          variant='outline'
                          size='sm'
                          className='px-2 text-xs sm:px-3 sm:text-sm'
                          onClick={() => handleSetExpiry(0, 0, 0)}
                        >
                          {t('Never')}
                        </Button>
                        <Button
                          type='button'
                          variant='outline'
                          size='sm'
                          className='px-2 text-xs sm:px-3 sm:text-sm'
                          onClick={() => handleSetExpiry(1, 0, 0)}
                        >
                          {t('1 Month')}
                        </Button>
                        <Button
                          type='button'
                          variant='outline'
                          size='sm'
                          className='px-2 text-xs sm:px-3 sm:text-sm'
                          onClick={() => handleSetExpiry(0, 1, 0)}
                        >
                          {t('1 Day')}
                        </Button>
                        <Button
                          type='button'
                          variant='outline'
                          size='sm'
                          className='px-2 text-xs sm:px-3 sm:text-sm'
                          onClick={() => handleSetExpiry(0, 0, 1)}
                        >
                          {t('1 Hour')}
                        </Button>
                      </div>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {!isUpdate && (
                <FormField
                  control={form.control}
                  name='tokenCount'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Quantity')}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type='number'
                          min='1'
                          placeholder={t('Number of keys to create')}
                          onChange={(e) =>
                            field.onChange(
                              Number.parseInt(e.target.value, 10) || 1
                            )
                          }
                        />
                      </FormControl>
                      <FormDescription>
                        {t(
                          'Create multiple API keys at once (random suffix will be added to names)'
                        )}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </SideDrawerSection>

            <SideDrawerSection className='bg-card rounded-panel p-4 sm:p-6'>
              <SideDrawerSectionHeader
                title={t('Quota Settings')}
                description={t('Set quota amount and limits')}
                icon={<WalletCards className='size-4' />}
                iconTone='success'
              />
              {!unlimitedQuota && (
                <FormField
                  control={form.control}
                  name='remain_quota_dollars'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{quotaLabel}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type='number'
                          step={tokensOnly ? 1 : 0.01}
                          placeholder={quotaPlaceholder}
                          onChange={(e) =>
                            field.onChange(
                              Number.parseFloat(e.target.value) || 0
                            )
                          }
                        />
                      </FormControl>
                      <FormDescription>
                        {tokensOnly
                          ? t('Enter the quota amount in tokens')
                          : t('Enter the quota amount in {{currency}}', {
                              currency: currencyLabel,
                            })}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              <FormField
                control={form.control}
                name='unlimited_quota'
                render={({ field }) => (
                  <FormItem className={sideDrawerSwitchItemClassName()}>
                    <div className='flex flex-col gap-0.5'>
                      <FormLabel className='text-sm'>
                        {t('Unlimited Quota')}
                      </FormLabel>
                      <FormDescription className='text-xs'>
                        {t('Enable unlimited quota for this API key')}
                      </FormDescription>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
            </SideDrawerSection>

            <Collapsible
              className='bg-card rounded-panel min-w-0 p-4 sm:p-6'
              open={advancedOpen}
              onOpenChange={setAdvancedOpen}
            >
              <SideDrawerSection>
                <CollapsibleTrigger
                  render={
                    <button
                      type='button'
                      className='hover:bg-muted/40 flex w-full items-center gap-3 rounded-md py-1.5 text-left transition-colors'
                    />
                  }
                >
                  <SideDrawerSectionHeader
                    className='flex-1'
                    title={t('Advanced Settings')}
                    description={t('Set API key access restrictions')}
                    icon={<Settings2 className='size-4' />}
                  />
                  <ChevronDown
                    className={cn(
                      'text-muted-foreground size-4 shrink-0 transition-transform',
                      advancedOpen && 'rotate-180'
                    )}
                  />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className='flex flex-col gap-4 pt-2'>
                    <FormField
                      control={form.control}
                      name='model_limits'
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t('Model Limits')}</FormLabel>
                          <FormControl>
                            <MultiSelect
                              options={models.map((m) => ({
                                label: m,
                                value: m,
                              }))}
                              selected={field.value}
                              onChange={field.onChange}
                              placeholder={t(
                                'Select models (empty for allow all)'
                              )}
                            />
                          </FormControl>
                          <FormDescription>
                            {t('Limit which models can be used with this key')}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name='allow_ips'
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>
                            {t('IP Whitelist (supports CIDR)')}
                          </FormLabel>
                          <FormControl>
                            <Textarea
                              {...field}
                              className='min-h-20 resize-none'
                              placeholder={t(
                                'One IP per line (empty for no restriction)'
                              )}
                              rows={3}
                            />
                          </FormControl>
                          <FormDescription>
                            {t(
                              'Do not over-trust this feature. IP may be spoofed. Please use with nginx, CDN and other gateways.'
                            )}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {!team && (
                      <FormField
                        control={form.control}
                        name='allow_user_quota_query'
                        render={({ field }) => (
                          <FormItem className={sideDrawerSwitchItemClassName()}>
                            <div className='flex flex-col gap-0.5'>
                              <FormLabel className='text-sm'>
                                {t('Allow querying user quota')}
                              </FormLabel>
                              <FormDescription className='text-xs'>
                                {t(
                                  "When enabled, this API key can be used to check your account's remaining and used quota."
                                )}
                              </FormDescription>
                            </div>
                            <FormControl>
                              <Switch
                                checked={field.value}
                                onCheckedChange={field.onChange}
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    )}
                  </div>
                </CollapsibleContent>
              </SideDrawerSection>
            </Collapsible>
          </form>
        </Form>
        <SheetFooter className={sideDrawerFooterClassName()}>
          <SheetClose
            render={<Button variant='outline' className='w-full sm:w-auto' />}
          >
            {t('Close')}
          </SheetClose>
          <Button
            type='button'
            onClick={form.handleSubmit(onSubmit, onInvalid)}
            disabled={!canSubmit || isSubmitting}
            className='w-full sm:w-auto'
          >
            {submitLabel}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
