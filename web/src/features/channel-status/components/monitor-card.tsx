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
  Activity,
  Check,
  CircleHelp,
  Clock3,
  Timer,
  Wrench,
  X,
  Zap,
} from 'lucide-react'
import { memo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Actions } from '@/components/ai-elements/actions'
import { CatalogCardHeader } from '@/components/catalog-card-header'
import { textColorMap } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type {
  UptimeMonitor,
  UptimeMonitorGroup,
} from '@/features/dashboard/types'
import type { PricingModel, PricingVendor } from '@/features/pricing/types'
import { toIntlLocale } from '@/i18n/languages'
import { compareCatalogNames } from '@/lib/catalog-sorting'
import { formatNumber } from '@/lib/format'
import { getLobeIcon } from '@/lib/lobe-icon'

import { getMonitorStatus } from '../status'
import { HeartbeatHistory } from './heartbeat-history'

const statusIcons: Partial<Record<number, typeof Check>> = {
  0: X,
  1: Check,
  2: Timer,
  3: Wrench,
}

const MonitorDetails = memo(function MonitorDetails(props: {
  monitor: UptimeMonitor
}) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const monitor = props.monitor
  const latest = monitor.heartbeats?.at(-1)
  const hasPing =
    typeof latest?.ping === 'number' &&
    Number.isFinite(latest.ping) &&
    latest.ping >= 0
  const hasTime = latest && Number.isFinite(Date.parse(latest.time))
  const hasUptime =
    monitor.uptimeAvailable !== false &&
    typeof monitor.uptime === 'number' &&
    Number.isFinite(monitor.uptime) &&
    monitor.uptime >= 0 &&
    monitor.uptime <= 1
  const percent = new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

  return (
    <>
      <dl className='grid grid-cols-[repeat(auto-fit,minmax(88px,1fr))] gap-x-3 gap-y-1 py-1 text-xs'>
        <div className='row-span-2 grid min-w-0 grid-rows-subgrid'>
          <dt className='text-muted-foreground flex items-center gap-1'>
            <Zap className='size-3 shrink-0' aria-hidden='true' />
            <span>{t('Probe response time')}</span>
          </dt>
          <dd className='font-mono text-sm font-semibold tabular-nums'>
            {hasPing ? (
              <>
                {formatNumber(latest.ping, locale)}{' '}
                <span className='text-muted-foreground text-xs font-normal'>
                  {t('ms')}
                </span>
              </>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div className='row-span-2 grid min-w-0 grid-rows-subgrid'>
          <dt className='text-muted-foreground flex items-center gap-1'>
            <Clock3 className='size-3 shrink-0' aria-hidden='true' />
            <span>{t('Last checked')}</span>
          </dt>
          <dd className='font-mono text-sm font-semibold tabular-nums'>
            {hasTime ? (
              <time dateTime={latest.time}>
                {new Date(latest.time).toLocaleTimeString(locale)}
              </time>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div className='row-span-2 grid min-w-0 grid-rows-subgrid'>
          <dt className='text-muted-foreground flex items-center gap-1'>
            <Activity className='size-3 shrink-0' aria-hidden='true' />
            {t('24h uptime')}
          </dt>
          <dd className='font-mono text-base leading-5 font-semibold tabular-nums'>
            {hasUptime ? percent.format(monitor.uptime) : '—'}
          </dd>
        </div>
      </dl>
      <div className='mt-auto border-t pt-3'>
        <HeartbeatHistory name={monitor.name} heartbeats={monitor.heartbeats} />
      </div>
    </>
  )
})

export const MonitorGroupCard = memo(function MonitorGroupCard(props: {
  group: UptimeMonitorGroup
  categoryName?: string
  catalogModels?: Pick<PricingModel, 'model_name' | 'icon' | 'vendor_icon'>[]
  vendors?: PricingVendor[]
  selectedModel?: string | null
  onModelChange?: (value: string | null) => void
}) {
  const { t } = useTranslation()
  const [localSelectedModel, setLocalSelectedModel] = useState<string | null>(
    null
  )
  const selectedModel =
    props.selectedModel === undefined ? localSelectedModel : props.selectedModel
  const models = props.group.monitors.map((monitor) => ({
    value:
      monitor.id === undefined
        ? JSON.stringify(['name', monitor.name])
        : String(monitor.id),
    label: monitor.name,
    monitor,
  }))
  // Default to the first configured monitor, independently of option sorting.
  const selected =
    models.find((model) => model.value === selectedModel) ?? models[0]
  models.sort((left, right) => compareCatalogNames(left.label, right.label))
  const status = selected && getMonitorStatus(selected.monitor.status)
  const StateIcon = selected
    ? (statusIcons[selected.monitor.status] ?? CircleHelp)
    : CircleHelp

  const catalogModel = props.catalogModels?.find(
    (model) => model.model_name === selected?.monitor.name
  )
  const vendor =
    props.vendors?.find((item) => item.name === props.categoryName) ??
    props.vendors?.find((item) => item.name === props.group.name)
  // Preserve the exact configured variant and props used by the model catalog.
  const iconKey =
    catalogModel?.icon || catalogModel?.vendor_icon || vendor?.icon
  const initial =
    (props.categoryName || props.group.name).trim().charAt(0).toUpperCase() ||
    '?'

  return (
    <Card
      role={selected ? 'region' : undefined}
      aria-label={selected?.label}
      className='hover:ring-foreground/20 h-full min-w-0 gap-3 transition-colors'
    >
      <CatalogCardHeader
        heading='h4'
        title={props.group.name || t('Ungrouped')}
        subtitle={t('{{count}} monitors', {
          count: props.group.monitors.length,
        })}
        icon={iconKey ? getLobeIcon(iconKey, 28) : null}
        initial={initial}
      >
        {selected && status && (
          <Actions className='max-w-1/2 min-w-0 gap-2'>
            <h5 aria-label={selected.label} className='min-w-0 wrap-anywhere'>
              <Select
                value={selected.value}
                onValueChange={props.onModelChange ?? setLocalSelectedModel}
                items={models}
              >
                <SelectTrigger
                  aria-label={t('Select Model')}
                  className='w-full min-w-0 text-xs'
                >
                  <SelectValue className='min-w-0'>
                    <span className='truncate' title={selected.label}>
                      {selected.label}
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent align='end' alignItemWithTrigger={false}>
                  <SelectGroup>
                    {models.map((model) => (
                      <SelectItem
                        key={model.value}
                        value={model.value}
                        className='[&_[data-slot=select-item-text]]:min-w-0 [&_[data-slot=select-item-text]]:shrink'
                      >
                        <span className='wrap-anywhere whitespace-normal'>
                          {model.label}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </h5>
            <Popover key={selected.value}>
              <PopoverTrigger
                title={t(status.labelKey)}
                render={
                  <Button
                    variant='outline'
                    size='icon'
                    className='size-8 p-1'
                  />
                }
              >
                <StateIcon
                  aria-hidden
                  className={`size-4 ${textColorMap[status.variant]}`}
                />
                <span className='sr-only'>{t(status.labelKey)}</span>
              </PopoverTrigger>
              <PopoverContent align='end' className='w-fit max-w-64'>
                <PopoverTitle className='wrap-anywhere'>
                  {selected.label}
                </PopoverTitle>
                <span className={textColorMap[status.variant]}>
                  {t(status.labelKey)}
                </span>
              </PopoverContent>
            </Popover>
          </Actions>
        )}
      </CatalogCardHeader>
      <CardContent className='flex flex-1 flex-col gap-3'>
        {selected ? (
          <MonitorDetails monitor={selected.monitor} />
        ) : (
          <p role='status' className='text-muted-foreground py-3 text-sm'>
            {t('No monitors in this group')}
          </p>
        )}
      </CardContent>
    </Card>
  )
})
