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
import { CircleCheck, CircleHelp, CircleX, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ChannelStatusIcon } from '@/assets/custom/icon-channel-status'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { SectionPageLayout } from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
import { buildMonitorBoard } from './grouping'

export function ChannelStatus() {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const signedIn = useAuthStore((s) => !!s.auth.user)
  const query = useUptimeStatus(true)
  const catalog = usePricingData(true, { errorRedirect: false })
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const groups = query.data ?? []
  const board = useMemo(
    () => buildMonitorBoard(query.data ?? [], catalog.models, catalog.vendors),
    [query.data, catalog.models, catalog.vendors]
  )
  const up = board.statusCounts.get('1') ?? 0
  const down = board.statusCounts.get('0') ?? 0
  // Reset during rendering so the trigger and results never use a removed option.
  const activeStatus = board.statusCounts.has(status) ? status : 'all'
  if (status !== activeStatus) setStatus(activeStatus)
  const options = [
    { value: 'all', label: t('All statuses') },
    { value: '1', label: t('Operational') },
    { value: '0', label: t('Down') },
    { value: '2', label: t('Pending') },
    { value: '3', label: t('Maintenance') },
    { value: 'unknown', label: t('Unknown') },
  ].filter(
    (option) => option.value === 'all' || board.statusCounts.has(option.value)
  )
  const summary = [
    {
      title: t('Total monitors'),
      value: board.total,
      description: t('Across {{count}} categories', {
        count: board.sections.length,
      }),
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
      value: board.total - up - down,
      description: t('Pending, maintenance, or unknown'),
      icon: CircleHelp,
      iconTone: 'warning' as const,
      tile: 'bg-tone-orange',
    },
  ]

  return (
    <SectionPageLayout headerVariant='hero'>
      <SectionPageLayout.Title>{t('Channel status')}</SectionPageLayout.Title>
      <SectionPageLayout.Description>
        {t('Service availability and 24-hour uptime from Uptime Kuma')}
      </SectionPageLayout.Description>
      <SectionPageLayout.Actions>
        <div className='bg-muted rounded-tile flex min-w-0 flex-wrap items-center justify-between gap-3 p-2 ps-3 lg:max-w-[52%] lg:shrink-0'>
          <div className='text-muted-foreground min-w-0 space-y-0.5 text-xs leading-5 wrap-anywhere'>
            <p>{t('Refreshes every 60 seconds')}</p>
            {query.dataUpdatedAt > 0 && (
              <p className='tabular-nums'>
                {t('Data fetched at {{time}}', {
                  time: new Date(query.dataUpdatedAt).toLocaleTimeString(
                    locale
                  ),
                })}
              </p>
            )}
          </div>
          <Button
            variant='outline'
            className='bg-card rounded-inset max-sm:min-h-11'
            aria-label={t('Refresh')}
            aria-busy={query.isFetching}
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            {query.isFetching ? t('Refreshing...') : t('Refresh')}
          </Button>
        </div>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        <div className='flex flex-col gap-3 md:gap-4'>
          {query.isPending && (
            <LoadingState
              className='bg-card rounded-panel shadow-panel'
              message={t('Loading channel status...')}
            />
          )}
          {(query.data === null ||
            (query.isError && query.data === undefined)) && (
            <ErrorState
              className='bg-card rounded-panel shadow-panel'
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
                  className='bg-card rounded-panel shadow-panel'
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
                    <InputGroup className='w-full max-sm:min-h-11 sm:max-w-sm sm:min-w-36 sm:flex-1'>
                      <InputGroupAddon>
                        <Search aria-hidden='true' />
                      </InputGroupAddon>
                      <InputGroupInput
                        aria-label={t('Search vendors, groups, or monitors')}
                        placeholder={t('Search vendors, groups, or monitors')}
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
                        className='min-w-36 max-sm:min-h-11 max-sm:flex-1'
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
                        className='max-sm:min-h-11'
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
                    board={board}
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
