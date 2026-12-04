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
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Dialog } from '@/components/dialog'
import { MultiSelect } from '@/components/multi-select'
import { Button } from '@/components/ui/button'
import {
  Field,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  getOptionValue,
  useSystemOptions,
} from '@/features/system-settings/hooks/use-system-options'
import { toIntlLocale } from '@/i18n/languages'
import { compareCatalogNames } from '@/lib/catalog-sorting'
import { formatCompactNumber, formatNumber } from '@/lib/format'
import { handleServerError } from '@/lib/handle-server-error'
import { getLobeIcon } from '@/lib/lobe-icon'
import { requireServerSuccess } from '@/lib/server-error-message'

import { getModelSquareUsage, updateModelSquareOrder } from '../../api'
import { modelsQueryKeys } from '../../lib'

const METRIC_KEY = 'model_square_setting.sort_metric'
const DAYS_KEY = 'model_square_setting.sort_days'
const LIMIT_KEY = 'model_square_setting.sort_limit'
const MODELS_KEY = 'model_square_setting.sort_models'

const DEFAULTS = {
  [METRIC_KEY]: 'tokens',
  [DAYS_KEY]: 7,
  [LIMIT_KEY]: 3,
  [MODELS_KEY]: [] as unknown[],
}
const MAX_RANKED_MODELS = 100
const PREVIEW_LIMIT = 10

type RecommendationSettings = {
  metric: 'requests' | 'tokens'
  days: number
  limit: string
  pins: string[]
}

function isUsageLimit(value: number) {
  return Number.isInteger(value) && value >= 1 && value <= MAX_RANKED_MODELS
}

function normalizePinnedModels(names: unknown[]): string[] {
  return [
    ...new Set(
      names.filter(
        (name): name is string => typeof name === 'string' && name.trim() !== ''
      )
    ),
  ].sort()
}

type ModelSquareOrderDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ModelSquareOrderDialog(props: ModelSquareOrderDialogProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const formId = useId()
  const queryClient = useQueryClient()
  const optionsQuery = useSystemOptions(props.open)
  const [draft, setDraft] = useState<Partial<RecommendationSettings>>({})

  const saved = useMemo<RecommendationSettings>(() => {
    const options = getOptionValue(optionsQuery.data?.data, DEFAULTS)
    const days = options[DAYS_KEY]
    return {
      days: days === 1 || days === 30 ? days : DEFAULTS[DAYS_KEY],
      metric: options[METRIC_KEY] === 'requests' ? 'requests' : 'tokens',
      limit: String(
        isUsageLimit(options[LIMIT_KEY])
          ? options[LIMIT_KEY]
          : DEFAULTS[LIMIT_KEY]
      ),
      pins: normalizePinnedModels(options[MODELS_KEY]),
    }
  }, [optionsQuery.data])
  const { days, metric, limit: limitInput, pins } = { ...saved, ...draft }
  const limit = Number(limitInput)
  const validLimit = /^\d+$/.test(limitInput) && isUsageLimit(limit)

  const usageQuery = useQuery({
    queryKey: modelsQueryKeys.squareUsage(days),
    queryFn: async () => requireServerSuccess(await getModelSquareUsage(days)),
    enabled: props.open && optionsQuery.isSuccess,
    // The roster is independent of the period. Old totals must not be previewed.
    placeholderData: keepPreviousData,
  })
  const pinOptions = useMemo(
    () =>
      (usageQuery.data?.data ?? [])
        .map((model) => ({
          value: model.model_name,
          label: model.model_name,
          hint: model.vendor_name,
          icon: getLobeIcon(
            model.icon || model.vendor_icon || model.model_name,
            16
          ),
        }))
        .sort((a, b) => compareCatalogNames(a.label, b.label)),
    [usageQuery.data]
  )
  const ranked = useMemo(() => {
    if (!usageQuery.isSuccess || usageQuery.isPlaceholderData) return []
    return (usageQuery.data?.data ?? [])
      .map((model) => ({ name: model.model_name, usage: model[metric] }))
      .filter((model) => model.usage > 0)
      .sort(
        (a, b) =>
          b.usage - a.usage || Number(a.name > b.name) - Number(a.name < b.name)
      )
  }, [
    metric,
    usageQuery.data,
    usageQuery.isSuccess,
    usageQuery.isPlaceholderData,
  ])

  const handleOpenChange = (open: boolean) => {
    if (!open) setDraft({})
    props.onOpenChange(open)
  }
  const saveOrder = useMutation({
    mutationFn: async (changes: Record<string, string>) =>
      requireServerSuccess(await updateModelSquareOrder(changes)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pricing'] })
      void queryClient.invalidateQueries({ queryKey: ['system-options'] })
      toast.success(t('Setting updated successfully'))
      handleOpenChange(false)
    },
    onError: (error) => handleServerError(error, t('Failed to update setting')),
  })

  const changes: Record<string, string> = {}
  if (days !== saved.days) changes[DAYS_KEY] = String(days)
  if (metric !== saved.metric) changes[METRIC_KEY] = metric
  if (validLimit && limit !== Number(saved.limit)) {
    changes[LIMIT_KEY] = String(limit)
  }
  if (
    pins.length !== saved.pins.length ||
    pins.some((name, index) => name !== saved.pins[index])
  ) {
    changes[MODELS_KEY] = JSON.stringify(pins)
  }
  const disabled = !optionsQuery.isSuccess || saveOrder.isPending
  const canSave = !disabled && validLimit && Object.keys(changes).length > 0
  const preview = ranked.slice(
    0,
    validLimit ? Math.min(limit, PREVIEW_LIMIT) : 0
  )
  const previewRemainder = Math.min(limit, ranked.length) - preview.length
  const previewPending = usageQuery.isPending || usageQuery.isPlaceholderData

  const periods = [
    { value: '1', label: t('Last 1 day') },
    { value: '7', label: t('Last 7 days') },
    { value: '30', label: t('Last 30 days') },
  ]
  const metrics = [
    { value: 'requests', label: t('Requests') },
    { value: 'tokens', label: t('Tokens') },
  ]

  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!saveOrder.isPending) handleOpenChange(open)
      }}
      title={t('Recommendation settings')}
      description={t(
        'The model square shows usage leaders first, then pinned recommendations.'
      )}
      contentClassName='sm:max-w-xl'
      footer={
        <>
          <Button
            variant='outline'
            disabled={saveOrder.isPending}
            onClick={() => handleOpenChange(false)}
          >
            {t('Cancel')}
          </Button>
          <Button type='submit' form={formId} disabled={!canSave}>
            {t('Save')}
          </Button>
        </>
      }
    >
      {optionsQuery.isError && (
        <div className='flex items-center gap-2' role='alert'>
          <p className='text-muted-foreground text-sm'>{t('Loading failed')}</p>
          <Button
            variant='outline'
            size='sm'
            onClick={() => void optionsQuery.refetch()}
          >
            {t('Retry')}
          </Button>
        </div>
      )}
      {optionsQuery.isPending && (
        <p role='status' className='text-muted-foreground text-sm'>
          {t('Loading settings...')}
        </p>
      )}
      {optionsQuery.isSuccess && (
        <form
          id={formId}
          className='flex min-w-0 flex-col gap-5'
          onSubmit={(event) => {
            event.preventDefault()
            if (canSave) saveOrder.mutate(changes)
          }}
        >
          <FieldSet disabled={disabled}>
            <FieldLegend>{t('Most used')}</FieldLegend>
            <div className='grid grid-cols-1 items-start gap-3 sm:grid-cols-3'>
              <Field>
                <FieldLabel id={`${formId}-period`}>{t('Period')}</FieldLabel>
                <Select
                  items={periods}
                  value={String(days)}
                  disabled={disabled}
                  onValueChange={(value) => {
                    if (value === '1' || value === '7' || value === '30') {
                      setDraft((current) => ({
                        ...current,
                        days: Number(value),
                      }))
                    }
                  }}
                >
                  <SelectTrigger
                    className='min-w-0'
                    aria-labelledby={`${formId}-period`}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectGroup>
                      {periods.map((period) => (
                        <SelectItem key={period.value} value={period.value}>
                          {period.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field data-invalid={!validLimit || undefined}>
                <FieldLabel htmlFor={`${formId}-limit`}>
                  {t('Number of models')}
                </FieldLabel>
                <Input
                  id={`${formId}-limit`}
                  type='number'
                  min={1}
                  max={MAX_RANKED_MODELS}
                  step={1}
                  className='min-w-0 tabular-nums'
                  value={limitInput}
                  aria-invalid={!validLimit}
                  aria-describedby={
                    !validLimit ? `${formId}-limit-error` : undefined
                  }
                  onChange={(event) => {
                    const nextLimit = event.currentTarget.value
                    setDraft((current) => ({ ...current, limit: nextLimit }))
                  }}
                />
                {!validLimit && (
                  <FieldError id={`${formId}-limit-error`}>
                    {t('Enter a whole number from 1 to 100.')}
                  </FieldError>
                )}
              </Field>
              <Field>
                <FieldLabel id={`${formId}-metric`}>{t('Rank by')}</FieldLabel>
                <Select
                  items={metrics}
                  value={metric}
                  disabled={disabled}
                  onValueChange={(value) => {
                    if (value === 'requests' || value === 'tokens') {
                      setDraft((current) => ({ ...current, metric: value }))
                    }
                  }}
                >
                  <SelectTrigger
                    className='min-w-0'
                    aria-labelledby={`${formId}-metric`}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectGroup>
                      {metrics.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </FieldSet>
          <FieldSet disabled={disabled}>
            <FieldLegend>{t('Pinned recommendations')}</FieldLegend>
            <MultiSelect
              aria-label={t('Pinned recommendations')}
              placeholder={t('Search models to pin')}
              options={pinOptions}
              selected={pins}
              onChange={(names) =>
                setDraft((current) => ({
                  ...current,
                  pins: normalizePinnedModels(names),
                }))
              }
              disabled={disabled}
              maxVisibleChips={5}
            />
          </FieldSet>
          <div className='bg-muted/35 flex min-w-0 flex-col gap-2 rounded-md px-3 py-2.5'>
            <div className='text-sm font-medium'>
              {t('Site-wide usage preview')}
            </div>
            <p className='text-muted-foreground text-xs'>
              {t('Visitors only see ranks for models they can access.')}
            </p>
            {usageQuery.isError && (
              <div className='flex items-center gap-2' role='alert'>
                <p className='text-muted-foreground text-sm'>
                  {t('Loading failed')}
                </p>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => void usageQuery.refetch()}
                >
                  {t('Retry')}
                </Button>
              </div>
            )}
            {previewPending && (
              <p role='status' className='text-muted-foreground text-sm'>
                {t('Loading...')}
              </p>
            )}
            {usageQuery.isSuccess && !previewPending && ranked.length === 0 && (
              <p className='text-muted-foreground text-sm'>
                {t('No usage data for this period and metric.')}
              </p>
            )}
            {preview.length > 0 && (
              <>
                <ol
                  aria-label={t('Site-wide usage preview')}
                  className='divide-rule max-h-52 divide-y overflow-y-auto'
                >
                  {preview.map((model, index) => (
                    <li
                      key={model.name}
                      className='flex items-center gap-2 py-1.5 text-sm'
                    >
                      <span className='text-muted-foreground w-6 shrink-0 text-center tabular-nums'>
                        {formatNumber(index + 1, locale)}
                      </span>
                      <span
                        className='min-w-0 flex-1 truncate font-medium'
                        title={model.name}
                      >
                        {model.name}
                      </span>
                      <span className='shrink-0 tabular-nums'>
                        {formatCompactNumber(model.usage, locale)}
                      </span>
                    </li>
                  ))}
                </ol>
                {previewRemainder > 0 && (
                  <p className='text-muted-foreground text-xs'>
                    {t('And {{count}} more models', {
                      count: previewRemainder,
                    })}
                  </p>
                )}
              </>
            )}
          </div>
        </form>
      )}
    </Dialog>
  )
}
