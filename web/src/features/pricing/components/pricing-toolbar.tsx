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
import { ArrowUpDown, Filter } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTableViewModeToggle } from '@/components/data-table'
import {
  sideDrawerContentClassName,
  sideDrawerFooterClassName,
} from '@/components/drawer-layout'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetFooter,
  SheetTrigger,
} from '@/components/ui/sheet'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useMediaQuery } from '@/hooks/use-media-query'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import {
  PRICING_SORT_MODES,
  PRICING_TOGGLE_CLASS_NAME,
  type PricingSortMode,
  type ViewMode,
} from '../constants'
import type { PricingModel, PricingVendor, TokenUnit } from '../types'
import { PricingSidebar } from './pricing-sidebar'

export interface PricingToolbarProps {
  filteredCount: number
  totalCount?: number
  sortBy: PricingSortMode
  onSortChange: (value: PricingSortMode) => void
  tokenUnit: TokenUnit
  onTokenUnitChange: (value: TokenUnit) => void
  viewMode: ViewMode
  onViewModeChange: (value: ViewMode) => void
  quotaTypeFilter: string
  endpointTypeFilter: string
  vendorFilter: string
  groupFilter: string
  tagFilter: string
  onQuotaTypeChange: (value: string) => void
  onEndpointTypeChange: (value: string) => void
  onVendorChange: (value: string) => void
  onGroupChange: (value: string) => void
  onTagChange: (value: string) => void
  vendors: PricingVendor[]
  groups: string[]
  groupRatios?: Record<string, number>
  tags: string[]
  models: PricingModel[]
  hasActiveFilters: boolean
  activeFilterCount: number
  onClearFilters: () => void
}

export function PricingToolbar(props: PricingToolbarProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const desktopFilters = useMediaQuery('(min-width: 80rem)')
  const narrowToolbar = useMediaQuery('(width < 40rem)')
  if (desktopFilters && mobileFiltersOpen) setMobileFiltersOpen(false)
  const sortLabels = {
    recommended: t('Pinned recommendations'),
    name: t('Sort by name'),
  }
  const viewToggle = (
    <DataTableViewModeToggle
      className='shrink-0'
      value={props.viewMode}
      onChange={props.onViewModeChange}
    />
  )

  return (
    <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
      <div className='rounded-panel bg-card shadow-panel p-3 md:p-4'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div className='flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full max-sm:flex-nowrap'>
            <SheetTrigger
              render={
                <Button
                  type='button'
                  variant='outline'
                  className='gap-1.5 max-sm:min-h-11 xl:hidden'
                />
              }
            >
              <Filter aria-hidden className='size-4' />
              {t('Filter')}{' '}
              {props.activeFilterCount > 0 && (
                <Badge className='ml-0.5 size-5 justify-center p-0 text-xs'>
                  {props.activeFilterCount}
                </Badge>
              )}
            </SheetTrigger>

            <div className='text-muted-foreground flex min-w-0 flex-wrap items-baseline gap-x-1 text-sm wrap-anywhere tabular-nums max-sm:flex-1'>
              <span className='text-foreground font-semibold tabular-nums'>
                {formatNumber(props.filteredCount, locale)}
              </span>
              <span>
                {props.filteredCount === 1 ? t('model') : t('models')}
              </span>
              {props.totalCount != null &&
                props.filteredCount !== props.totalCount && (
                  <span className='text-muted-foreground text-xs'>
                    / {formatNumber(props.totalCount, locale)}
                  </span>
                )}
            </div>
            {narrowToolbar && viewToggle}
          </div>

          <div className='flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full max-sm:flex-nowrap'>
            <ToggleGroup
              value={[props.tokenUnit]}
              onValueChange={(values) => {
                if (values[0] === 'M' || values[0] === 'K') {
                  props.onTokenUnitChange(values[0])
                }
              }}
              spacing={1}
              size='sm'
              className={PRICING_TOGGLE_CLASS_NAME}
              aria-label={t('Token unit')}
            >
              <ToggleGroupItem value='M'>/1M</ToggleGroupItem>
              <ToggleGroupItem value='K'>/1K</ToggleGroupItem>
            </ToggleGroup>

            <DropdownMenu modal={false}>
              <DropdownMenuTrigger
                render={
                  <Button
                    type='button'
                    variant='outline'
                    aria-label={`${t('Sort')}: ${sortLabels[props.sortBy]}`}
                    className='min-w-0 shrink text-xs max-sm:h-12 max-sm:grow'
                  />
                }
              >
                <ArrowUpDown aria-hidden='true' className='size-3.5' />
                <span className='truncate'>{sortLabels[props.sortBy]}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align='end'
                className='w-max max-w-(--available-width) min-w-(--anchor-width)'
              >
                <DropdownMenuRadioGroup
                  value={props.sortBy}
                  onValueChange={(value) => {
                    const sort = PRICING_SORT_MODES.find(
                      (mode) => mode === value
                    )
                    if (sort) props.onSortChange(sort)
                  }}
                >
                  {PRICING_SORT_MODES.map((mode) => (
                    <DropdownMenuRadioItem key={mode} value={mode} closeOnClick>
                      {sortLabels[mode]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            {!narrowToolbar && viewToggle}
          </div>
        </div>
      </div>
      <SheetContent
        side='left'
        className={sideDrawerContentClassName('sm:max-w-md')}
      >
        <PricingSidebar
          inDrawer
          quotaTypeFilter={props.quotaTypeFilter}
          endpointTypeFilter={props.endpointTypeFilter}
          vendorFilter={props.vendorFilter}
          groupFilter={props.groupFilter}
          tagFilter={props.tagFilter}
          onQuotaTypeChange={props.onQuotaTypeChange}
          onEndpointTypeChange={props.onEndpointTypeChange}
          onVendorChange={props.onVendorChange}
          onGroupChange={props.onGroupChange}
          onTagChange={props.onTagChange}
          vendors={props.vendors}
          groups={props.groups}
          groupRatios={props.groupRatios}
          tags={props.tags}
          models={props.models}
          hasActiveFilters={props.hasActiveFilters}
          onClearFilters={props.onClearFilters}
        />
        <SheetFooter
          className={sideDrawerFooterClassName(
            'grid-cols-1 pb-[max(0.75rem,env(safe-area-inset-bottom))]'
          )}
        >
          <SheetClose render={<Button className='min-h-12 w-full' />}>
            {t('View models')}{' '}
            <span aria-live='polite' className='tabular-nums'>
              {formatNumber(props.filteredCount, locale)}
            </span>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
