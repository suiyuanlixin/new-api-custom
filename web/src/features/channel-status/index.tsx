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
  CircleCheck,
  CircleHelp,
  CircleX,
  RotateCw,
  Search,
} from 'lucide-react'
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

import { MonitorGroups } from './components/monitor-groups'
import { getUptimeMonitorGroups } from './grouping'

export function ChannelStatus() {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const query = useUptimeStatus(true)
  const catalog = usePricingData(true, { errorRedirect: false })
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const groups = query.data ?? []
  const monitors = groups.flatMap((category) =>
    getUptimeMonitorGroups(category).flatMap((group) => group.monitors)
  )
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
      tile: 'bg-tone-blue',
    },
    {
      title: t('Operational'),
      value: up,
      description: t('Latest reported status'),
      icon: CircleCheck,
      iconTone: 'success' as const,
      tile: 'bg-tone-green',
    },
    {
      title: t('Down'),
      value: down,
      description: t('Latest reported status'),
      icon: CircleX,
      iconTone: 'destructive' as const,
      tile: 'bg-tone-red',
    },
    {
      title: t('Other statuses'),
      value: monitors.length - up - down,
      description: t('Pending, maintenance, or unknown'),
      icon: CircleHelp,
      iconTone: 'warning' as const,
      tile: 'bg-tone-orange',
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
      <SectionPageLayout.Description>
        <div className='text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs'>
          <p>{t('Service availability and 24-hour uptime from Uptime Kuma')}</p>
          <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
            <span>{t('Refreshes every 60 seconds')}</span>
            {query.dataUpdatedAt > 0 && (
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
      </SectionPageLayout.Description>
      <SectionPageLayout.Content>
        <div className='flex flex-col gap-3 md:gap-4'>
          {query.isPending && (
            <LoadingState
              className='bg-card rounded-panel shadow-panel'
              message={t('Loading channel status...')}
            />
          )}
          {query.isError && query.data === undefined && (
            <ErrorState
              className='bg-card rounded-panel shadow-panel'
              title={t('Unable to load channel status')}
              description={t('Please try again in a moment.')}
              onRetry={() => void query.refetch()}
            />
          )}
          {query.data !== undefined && (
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
                  className='bg-card rounded-panel shadow-panel'
                  icon={ChannelStatusIcon}
                  title={t('No uptime monitoring configured')}
                  description={t(
                    'Add Uptime Kuma groups in System Settings to display channel status here.'
                  )}
                />
              ) : (
                <>
                  <div className='bg-card rounded-panel shadow-panel grid grid-cols-2 gap-2 p-2.5 md:gap-3 md:p-3 @min-[59rem]/content:grid-cols-4'>
                    {summary.map(({ tile, ...item }) => (
                      <Card
                        key={item.title}
                        className={cn(
                          'rounded-tile min-w-0 shadow-none max-md:py-3',
                          tile
                        )}
                      >
                        <CardContent className='h-full max-md:px-3'>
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
                  <div className='bg-card rounded-panel shadow-panel flex flex-wrap items-center gap-2 p-3 md:p-4'>
                    <InputGroup className='w-full sm:max-w-sm sm:min-w-36 sm:flex-1'>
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
                        className='min-w-36 max-sm:flex-1'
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
                        variant='secondary'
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
