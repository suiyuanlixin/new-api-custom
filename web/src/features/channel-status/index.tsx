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
import { ListFilter, RotateCw, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ChannelStatusIcon } from '@/assets/custom/icon-channel-status'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { SectionPageLayout } from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { IconBadge } from '@/components/ui/icon-badge'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { StatCard } from '@/features/dashboard/components/ui/stat-card'
import { useUptimeStatus } from '@/features/dashboard/hooks/use-uptime-status'
import { usePricingData } from '@/features/pricing/hooks/use-pricing-data'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

import { MonitorGroups } from './components/monitor-groups'
import { getUptimeMonitorGroups } from './grouping'
import { getMonitorStatus } from './status'

export function ChannelStatus() {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const signedIn = useAuthStore((state) => !!state.auth.user)
  const query = useUptimeStatus(true)
  const catalog = usePricingData(true, { errorRedirect: false })
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const groups = query.data ?? []
  const monitors = groups.flatMap((category) =>
    getUptimeMonitorGroups(category).flatMap((group) => group.monitors)
  )
  const affected = new Map<string, string[]>()
  for (const source of groups) {
    for (const probe of source.probes ?? []) {
      if (probe.status !== 0) continue
      const models = affected.get(probe.routingGroup) ?? []
      models.push(probe.model)
      affected.set(probe.routingGroup, models)
    }
  }
  const up = monitors.filter((monitor) => monitor.status === 1).length
  const down = monitors.filter((monitor) => monitor.status === 0).length
  const availableStatuses = new Set(
    monitors.map((monitor) =>
      [0, 1, 2, 3].includes(monitor.status) ? String(monitor.status) : 'unknown'
    )
  )
  // Reset during rendering so the trigger and results never use a removed option.
  const activeStatus = availableStatuses.has(status) ? status : 'all'
  if (status !== activeStatus) setStatus(activeStatus)
  const options = [
    { value: 'all', label: t('All statuses') },
    { value: '1', label: t('Operational') },
    { value: '0', label: t('Down') },
    { value: '2', label: t('Pending') },
    { value: '3', label: t('Maintenance') },
    { value: 'unknown', label: t('Unknown') },
  ].filter(
    (option) => option.value === 'all' || availableStatuses.has(option.value)
  )
  const summary = [
    {
      title: t('Total monitors'),
      value: monitors.length,
      description: t('Across {{count}} categories', { count: groups.length }),
      icon: ChannelStatusIcon,
      iconTone: 'primary' as const,
    },
    {
      title: t('Operational'),
      value: up,
      description: t('Latest reported status'),
      icon: getMonitorStatus(1).icon,
      iconTone: 'success' as const,
    },
    {
      title: t('Down'),
      value: down,
      description: t('Latest reported status'),
      icon: getMonitorStatus(0).icon,
      iconTone: 'destructive' as const,
    },
    {
      title: t('Other statuses'),
      value: monitors.length - up - down,
      description: t('Pending, maintenance, or unknown'),
      icon: ListFilter,
      iconTone: 'neutral' as const,
    },
  ]

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>
        <span className='flex items-center gap-2'>
          <IconBadge tone='primary' size='title'>
            <ChannelStatusIcon />
          </IconBadge>
          {t('Channel status')}
        </span>
      </SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <Button
          variant='outline'
          size='sm'
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          <RotateCw
            className={cn('size-4', query.isFetching && 'animate-spin')}
            aria-hidden='true'
          />
          {t('Refresh')}
        </Button>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        <div className='space-y-4'>
          <div className='editorial-section text-muted-foreground flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs'>
            <p>
              {t('Service availability and 24-hour uptime from Uptime Kuma')}
            </p>
            <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
              <span>{t('Refreshes every 60 seconds')}</span>
              {query.data != null && query.dataUpdatedAt > 0 && (
                <span>
                  {t('Data fetched at {{time}}', {
                    time: new Date(query.dataUpdatedAt).toLocaleTimeString(
                      locale
                    ),
                  })}
                </span>
              )}
            </div>
          </div>

          {query.isPending && (
            <LoadingState message={t('Loading channel status...')} />
          )}
          {(query.data === null ||
            (query.isError && query.data === undefined)) && (
            <ErrorState
              title={t('Unable to load channel status')}
              description={t('Please try again in a moment.')}
              onRetry={() => void query.refetch()}
            />
          )}
          {query.data != null && (
            <>
              {query.isError && (
                <Alert variant='destructive'>
                  <AlertDescription>
                    {t(
                      'Refresh failed. Showing the last successfully fetched data.'
                    )}
                  </AlertDescription>
                </Alert>
              )}
              {groups.length === 0 ? (
                <EmptyState
                  icon={ChannelStatusIcon}
                  title={t('No monitoring groups to display')}
                  description={
                    signedIn
                      ? undefined
                      : t(
                          'Sign in to check for monitoring groups available to your account.'
                        )
                  }
                />
              ) : (
                <>
                  <div className='grid grid-cols-2 gap-3 xl:grid-cols-4'>
                    {summary.map((item) => (
                      <Card key={item.title} size='sm'>
                        <CardContent>
                          <StatCard
                            {...item}
                            value={formatNumber(item.value, locale)}
                            compactMobile
                            showVisualization={false}
                          />
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                  {affected.size > 0 && (
                    <Alert variant='destructive'>
                      <AlertDescription>
                        <strong>{t('Affected groups')}</strong>
                        <ul>
                          {Array.from(affected, ([group, models]) => (
                            <li key={group}>
                              {group}: {models.join(', ')}
                            </li>
                          ))}
                        </ul>
                      </AlertDescription>
                    </Alert>
                  )}
                  <div className='flex flex-wrap items-center gap-2'>
                    <InputGroup className='w-full sm:max-w-sm'>
                      <InputGroupAddon>
                        <Search aria-hidden='true' />
                      </InputGroupAddon>
                      <InputGroupInput
                        aria-label={t('Search monitors or groups')}
                        placeholder={t('Search monitors or groups')}
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                      />
                    </InputGroup>
                    <Select
                      value={activeStatus}
                      onValueChange={(value) => setStatus(value ?? 'all')}
                      items={options}
                    >
                      <SelectTrigger
                        aria-label={t('Filter by status')}
                        className='min-w-36'
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent align='start' alignItemWithTrigger={false}>
                        <SelectGroup>
                          {options.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    {(search || activeStatus !== 'all') && (
                      <Button
                        variant='outline'
                        onClick={() => {
                          setSearch('')
                          setStatus('all')
                        }}
                      >
                        {t('Reset filters')}
                      </Button>
                    )}
                  </div>
                  <MonitorGroups
                    groups={groups}
                    catalogModels={catalog.models}
                    vendors={catalog.vendors}
                    search={search}
                    status={activeStatus}
                    onReset={() => {
                      setSearch('')
                      setStatus('all')
                    }}
                  />
                </>
              )}
            </>
          )}
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
