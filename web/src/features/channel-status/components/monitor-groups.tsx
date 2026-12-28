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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { PageFooterPortal } from '@/components/layout'
import { Button } from '@/components/ui/button'
import type { UptimeGroupResult } from '@/features/dashboard/types'
import type { PricingModel, PricingVendor } from '@/features/pricing/types'
import { toIntlLocale } from '@/i18n/languages'
import { compareCatalogNames } from '@/lib/catalog-sorting'
import { formatNumber } from '@/lib/format'

import { getUptimeMonitorGroups } from '../grouping'
import { MonitorGroupCard } from './monitor-card'

export function MonitorGroups(props: {
  groups: UptimeGroupResult[]
  catalogModels?: Pick<PricingModel, 'model_name' | 'icon' | 'vendor_icon'>[]
  vendors?: PricingVendor[]
  search: string
  status: string
  onReset: () => void
}) {
  const { t, i18n } = useTranslation()
  const [selectedModels, setSelectedModels] = useState<
    Record<string, string | null>
  >({})
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const search = props.search.trim().toLocaleLowerCase(locale)
  const categoryOccurrences = new Map<string, number>()
  const categories = props.groups.map((category) => {
    const occurrence = categoryOccurrences.get(category.categoryName) ?? 0
    categoryOccurrences.set(category.categoryName, occurrence + 1)
    const groups = getUptimeMonitorGroups(category)
    return {
      ...category,
      categoryKey: JSON.stringify([category.categoryName, occurrence]),
      hasGroups: groups.length > 0,
      groups,
    }
  })
  const filteredCategories = categories
    .map((category) => {
      const categoryMatches = category.categoryName
        .toLocaleLowerCase(locale)
        .includes(search)
      const groups = category.groups
        .map((group) => {
          const groupMatches =
            categoryMatches ||
            group.name.toLocaleLowerCase(locale).includes(search)
          const monitors = group.monitors.filter((monitor) => {
            const nameMatches =
              groupMatches ||
              monitor.name.toLocaleLowerCase(locale).includes(search)
            const knownStatus = [0, 1, 2, 3].includes(monitor.status)
            const statusMatches =
              props.status === 'all' ||
              (props.status === 'unknown' && !knownStatus) ||
              String(monitor.status) === props.status
            return nameMatches && statusMatches
          })
          if (
            !monitors.length &&
            (group.monitors.length > 0 ||
              !groupMatches ||
              props.status !== 'all')
          ) {
            return null
          }
          return { ...group, monitors }
        })
        .filter((group) => group !== null)
      return { ...category, groups }
    })
    .filter(
      (category) =>
        category.groups.length > 0 ||
        (!category.hasGroups &&
          props.status === 'all' &&
          category.categoryName.toLocaleLowerCase(locale).includes(search))
    )
    .sort((left, right) =>
      compareCatalogNames(left.categoryName, right.categoryName)
    )

  if (filteredCategories.length === 0) {
    return (
      <EmptyState
        className='bg-card rounded-panel shadow-panel'
        title={t('No matching monitors')}
        description={t('Try a different name, group, or status.')}
        action={
          <Button variant='secondary' size='sm' onClick={props.onReset}>
            {t('Reset filters')}
          </Button>
        }
      />
    )
  }

  const visible = filteredCategories.reduce(
    (sum, category) =>
      sum +
      category.groups.reduce(
        (groupSum, group) => groupSum + group.monitors.length,
        0
      ),
    0
  )
  const total = categories.reduce(
    (sum, category) =>
      sum +
      category.groups.reduce(
        (groupSum, group) => groupSum + group.monitors.length,
        0
      ),
    0
  )

  return (
    <div className='flex flex-col gap-3 md:gap-4'>
      <ul className='grid grid-cols-1 items-start gap-3 md:gap-4 @min-[40rem]/content:grid-cols-2 @min-[59rem]/content:grid-cols-3'>
        {filteredCategories
          .flatMap((category) =>
            category.groups.map((group) => ({
              group,
              categoryName: category.categoryName,
              selectionKey: JSON.stringify([
                category.categoryKey,
                group.id ?? group.name,
              ]),
            }))
          )
          .sort((left, right) =>
            compareCatalogNames(left.group.name, right.group.name)
          )
          .map(({ group, categoryName, selectionKey }) => (
            <li key={selectionKey} className='min-w-0'>
              <MonitorGroupCard
                group={group}
                categoryName={categoryName}
                catalogModels={props.catalogModels}
                vendors={props.vendors}
                selectedModel={selectedModels[selectionKey] ?? null}
                onModelChange={(value) => {
                  setSelectedModels((current) => ({
                    ...current,
                    [selectionKey]: value,
                  }))
                }}
              />
            </li>
          ))}
      </ul>
      {filteredCategories
        .filter((category) => !category.hasGroups)
        .map((category) => (
          <section
            key={category.categoryKey}
            aria-label={category.categoryName || t('Ungrouped')}
          >
            <p
              className='text-muted-foreground bg-card rounded-panel shadow-panel p-4 text-sm'
              role='status'
            >
              <span className='mb-1 block font-medium wrap-anywhere'>
                {category.categoryName || t('Ungrouped')}
              </span>
              {t(
                'No monitoring data returned for this category. It may be empty or temporarily unavailable.'
              )}
            </p>
          </section>
        ))}
      <PageFooterPortal>
        <p
          className='text-muted-foreground text-xs tabular-nums'
          aria-live='polite'
        >
          {t('Showing {{visible}} of {{total}} monitors', {
            visible: formatNumber(visible, locale),
            total: formatNumber(total, locale),
          })}
        </p>
      </PageFooterPortal>
    </div>
  )
}
