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
import { Button } from '@/components/ui/button'
import type { UptimeGroupResult } from '@/features/dashboard/types'
import { toIntlLocale } from '@/i18n/languages'
import { compareCatalogNames } from '@/lib/catalog-sorting'
import { formatNumber } from '@/lib/format'

import { getUptimeMonitorGroups } from '../grouping'
import { MonitorGroupCard } from './monitor-card'

export function MonitorGroups(props: {
  groups: UptimeGroupResult[]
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
        title={t('No matching monitors')}
        description={t('Try a different name, group, or status.')}
        action={
          <Button variant='outline' size='sm' onClick={props.onReset}>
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
    <div className='space-y-6'>
      {filteredCategories.map((category) => (
        <section
          key={category.categoryKey}
          aria-label={category.categoryName || t('Ungrouped')}
          className='space-y-3'
        >
          <div className='flex flex-wrap items-baseline gap-x-3 gap-y-1'>
            <h3 className='text-sm font-semibold wrap-anywhere'>
              {category.categoryName || t('Ungrouped')}
            </h3>
            <span className='text-muted-foreground text-xs'>
              {t('{{count}} groups · {{monitors}} monitors', {
                count: category.groups.length,
                monitors: formatNumber(
                  category.groups.reduce(
                    (sum, group) => sum + group.monitors.length,
                    0
                  ),
                  locale
                ),
              })}
            </span>
          </div>
          {category.groups.length === 0 ? (
            <p
              className='text-muted-foreground bg-card rounded-2xl border p-5 text-sm'
              role='status'
            >
              {t(
                'No monitoring data returned for this category. It may be empty or temporarily unavailable.'
              )}
            </p>
          ) : (
            <ul className='grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'>
              {category.groups.map((group) => {
                const selectionKey = JSON.stringify([
                  category.categoryKey,
                  group.id ?? group.name,
                ])
                return (
                  <li key={group.id ?? group.name} className='min-w-0'>
                    <MonitorGroupCard
                      group={group}
                      selectedModel={selectedModels[selectionKey] ?? null}
                      onModelChange={(value) => {
                        setSelectedModels((current) => ({
                          ...current,
                          [selectionKey]: value,
                        }))
                      }}
                    />
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ))}
      <p className='text-muted-foreground text-xs' aria-live='polite'>
        {t('Showing {{visible}} of {{total}} monitors', {
          visible: formatNumber(visible, locale),
          total: formatNumber(total, locale),
        })}
      </p>
    </div>
  )
}
