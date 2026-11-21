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
import { toc } from '@lobehub/icons/es/toc'
import { Clock3, Zap } from 'lucide-react'
import { memo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { StatusBadge } from '@/components/status-badge'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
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
import { toIntlLocale } from '@/i18n/languages'
import { compareCatalogNames } from '@/lib/catalog-sorting'
import { formatNumber } from '@/lib/format'
import { getLobeIcon } from '@/lib/lobe-icon'
import { resolveModelProvider } from '@/lib/model-provider'

import { getMonitorStatus } from '../status'
import { HeartbeatHistory } from './heartbeat-history'

const MonitorDetails = memo(function MonitorDetails(props: {
  monitor: UptimeMonitor
  children: ReactNode
}) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const monitor = props.monitor
  const status = getMonitorStatus(monitor.status)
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
    <section aria-label={monitor.name} className='flex flex-col gap-4'>
      <div className='flex min-w-0 items-center gap-3'>
        <div className='min-w-0 flex-1'>
          <h5
            aria-label={monitor.name}
            className='text-sm font-medium wrap-anywhere'
          >
            {props.children}
          </h5>
        </div>
        <StatusBadge
          label={t(status.labelKey)}
          variant={status.variant}
          showDot
          copyable={false}
          className='bg-muted/60 shrink-0 rounded-full px-2 py-0.5'
        />
      </div>
      <dl className='grid grid-cols-2 gap-2'>
        <div className='bg-muted/30 min-w-0 space-y-2 rounded-lg border px-3 py-2.5'>
          <dt className='text-muted-foreground flex items-center gap-1.5 text-[11px]'>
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
        <div className='bg-muted/30 min-w-0 space-y-2 rounded-lg border px-3 py-2.5'>
          <dt className='text-muted-foreground flex items-center gap-1.5 text-[11px]'>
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
      </dl>
      <div className='mt-auto flex items-center justify-between gap-3 border-t pt-3'>
        <span className='text-muted-foreground text-xs'>{t('24h uptime')}</span>
        <span className='font-mono text-2xl font-semibold tracking-tight tabular-nums'>
          {hasUptime ? percent.format(monitor.uptime) : '—'}
        </span>
      </div>
      <div className='border-t pt-3'>
        <HeartbeatHistory name={monitor.name} heartbeats={monitor.heartbeats} />
      </div>
    </section>
  )
})

export const MonitorGroupCard = memo(function MonitorGroupCard(props: {
  group: UptimeMonitorGroup
  categoryName?: string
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

  const provider =
    resolveModelProvider(selected?.monitor.name ?? '') ??
    resolveModelProvider(props.group.name) ??
    resolveModelProvider(props.categoryName ?? '')
  const categoryIcon = toc.find(
    (icon) => icon.id.toLowerCase() === props.categoryName?.trim().toLowerCase()
  )
  let iconKey = provider?.icon
  if (!iconKey && categoryIcon) {
    iconKey = categoryIcon.id + (categoryIcon.param.hasColor ? '.Color' : '')
  }
  const initial =
    (props.categoryName || props.group.name).trim().charAt(0).toUpperCase() ||
    '?'

  return (
    <Card className='rounded-2xl border shadow-xs ring-0'>
      <CardHeader className='flex min-w-0 items-center gap-3 border-b'>
        <IconBadge
          tone='neutral'
          size='lg'
          className='bg-muted/50 rounded-lg [&_img]:size-7! [&_svg]:size-7!'
        >
          {iconKey ? (
            getLobeIcon(iconKey, 28)
          ) : (
            <span className='text-base font-semibold'>{initial}</span>
          )}
        </IconBadge>
        <div className='min-w-0 flex-1'>
          <h4 className='text-sm font-semibold wrap-anywhere'>
            {props.group.name || t('Ungrouped')}
          </h4>
          <p className='text-muted-foreground mt-1 text-xs'>
            {t('{{count}} monitors', { count: props.group.monitors.length })}
          </p>
        </div>
      </CardHeader>
      <CardContent className='flex flex-col gap-4'>
        {!selected ? (
          <p role='status' className='text-muted-foreground py-3 text-sm'>
            {t('No monitors in this group')}
          </p>
        ) : (
          <MonitorDetails monitor={selected.monitor}>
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
              <SelectContent align='start' alignItemWithTrigger={false}>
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
          </MonitorDetails>
        )}
      </CardContent>
    </Card>
  )
})
