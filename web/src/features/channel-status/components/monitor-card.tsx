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
import { Activity, Clock3, Zap } from 'lucide-react'
import { memo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Actions } from '@/components/ai-elements/actions'
import { CatalogCardHeader } from '@/components/catalog-card-header'
import { textColorMap } from '@/components/status-badge'
import { Card, CardContent } from '@/components/ui/card'
import { IconBadge } from '@/components/ui/icon-badge'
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
import { getSuccessRateLevel } from '@/features/performance-metrics/lib/format'
import type { PricingModel, PricingVendor } from '@/features/pricing/types'
import { toIntlLocale } from '@/i18n/languages'
import { compareCatalogNames } from '@/lib/catalog-sorting'
import { formatNumber } from '@/lib/format'
import { getLobeIcon } from '@/lib/lobe-icon'
import { cn } from '@/lib/utils'

import { getMonitorStatus } from '../status'
import { HeartbeatHistory } from './heartbeat-history'

const uptimeTone = {
  excellent: 'bg-tone-green',
  good: 'bg-tone-green',
  warning: 'bg-tone-orange',
  critical: 'bg-tone-red',
  unknown: 'bg-muted',
}

const metricRowClassName =
  'rounded-tile col-start-1 grid min-h-10 min-w-0 content-center gap-x-1 gap-y-0.5 p-2 wrap-anywhere @min-[19rem]:grid-cols-[minmax(0,1fr)_auto] @min-[19rem]:items-center @min-[21rem]:gap-x-2 @min-[21rem]:px-3'
const metricValueClassName =
  'font-mono tabular-nums text-sm font-semibold @min-[19rem]:text-end'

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
      <dl className='grid grid-cols-[minmax(0,3fr)_minmax(min-content,2fr)] grid-rows-2 gap-2 text-xs'>
        <div className={cn(metricRowClassName, 'bg-tone-blue')}>
          <dt className='text-muted-foreground flex items-center gap-1'>
            <Zap className='size-3 shrink-0' aria-hidden='true' />
            <span>{t('Probe response time')}</span>
          </dt>
          <dd className={metricValueClassName}>
            {hasPing ? (
              <>
                {formatNumber(latest.ping, locale)}{' '}
                <span className='text-muted-foreground text-xs font-normal'>
                  ms
                </span>
              </>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div className={cn(metricRowClassName, 'bg-muted')}>
          <dt className='text-muted-foreground flex items-center gap-1'>
            <Clock3 className='size-3 shrink-0' aria-hidden='true' />
            <span>{t('Last checked')}</span>
          </dt>
          <dd className={metricValueClassName}>
            {hasTime ? (
              <time dateTime={latest.time}>
                {new Date(latest.time).toLocaleTimeString(locale, {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  hourCycle: 'h23',
                })}
              </time>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div
          className={cn(
            'rounded-tile col-start-2 row-span-2 row-start-1 grid grid-rows-subgrid items-center justify-items-start px-2 text-start @min-[16rem]:min-w-28 @min-[19rem]:px-3 @min-[24rem]:px-4',
            uptimeTone[
              hasUptime ? getSuccessRateLevel(monitor.uptime * 100) : 'unknown'
            ]
          )}
        >
          <dt className='text-muted-foreground flex items-center gap-1 leading-snug text-balance wrap-anywhere'>
            <Activity className='size-3 shrink-0' aria-hidden='true' />
            <span>{t('24h uptime')}</span>
          </dt>
          <dd className='self-start font-mono text-base leading-none font-semibold whitespace-nowrap tabular-nums @min-[16rem]:text-xl @min-[22rem]:text-2xl'>
            {hasUptime ? percent.format(monitor.uptime) : '—'}
          </dd>
        </div>
      </dl>
      <HeartbeatHistory name={monitor.name} heartbeats={monitor.heartbeats} />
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
      className='min-w-0 gap-3'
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
            <h5
              aria-label={selected.label}
              className='max-w-full min-w-0 wrap-anywhere'
            >
              <Select
                value={selected.value}
                onValueChange={props.onModelChange ?? setLocalSelectedModel}
                items={models}
              >
                <SelectTrigger
                  aria-label={t('Select Model')}
                  className='w-full min-w-0'
                >
                  <SelectValue className='min-w-0'>
                    <span className='truncate' title={selected.label}>
                      {selected.label}
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  align='end'
                  alignItemWithTrigger={false}
                  className='w-max max-w-(--available-width) min-w-(--anchor-width)'
                >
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
            <span
              role='img'
              aria-label={t(status.labelKey)}
              title={t(status.labelKey)}
            >
              <IconBadge
                className={`bg-current/10 ${textColorMap[status.variant]}`}
              >
                <status.icon />
              </IconBadge>
            </span>
          </Actions>
        )}
      </CatalogCardHeader>
      <CardContent className='@container flex flex-col gap-3'>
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
