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
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import type { MonitorBoard } from '../grouping'
import { monitorStatusFilter } from '../status'
import { MonitorGroupCard } from './monitor-card'

export function MonitorGroups(props: {
  board: MonitorBoard
  search: string
  status: string
  onReset: () => void
}) {
  const { t, i18n } = useTranslation()
  const [selectedModels, setSelectedModels] = useState<
    Record<string, string | null>
  >({})
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const { sections, catalog, total } = props.board
  const search = props.search.trim().toLocaleLowerCase(locale)
  const matches = (name: string) =>
    name.toLocaleLowerCase(locale).includes(search)
  let visible = 0
  const filtered = sections.flatMap(({ name, cards, icon, emptySources }) => {
    const vendorMatches = matches(name)
    const matchingCards = cards.flatMap((card) => {
      const groupMatches =
        vendorMatches || matches(card.source) || matches(card.group.name)
      if (!card.group.monitors.length) {
        return groupMatches && props.status === 'all' ? [card] : []
      }
      const monitors = card.group.monitors.filter((monitor) => {
        const statusMatches =
          props.status === 'all' ||
          props.status === monitorStatusFilter(monitor.status)
        return statusMatches && (groupMatches || matches(monitor.name))
      })
      visible += monitors.length
      if (monitors.length === card.group.monitors.length) return [card]
      return monitors.length
        ? [{ ...card, group: { ...card.group, monitors } }]
        : []
    })
    const missing =
      props.status === 'all'
        ? emptySources.filter((source) => vendorMatches || matches(source))
        : []
    return matchingCards.length || missing.length
      ? [{ name, icon, cards: matchingCards, emptySources: missing }]
      : []
  })

  if (!filtered.length) {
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

  return (
    <div className='space-y-6'>
      {filtered.map(({ name, icon, cards, emptySources }) => (
        <section
          key={name}
          aria-label={name || t('Ungrouped')}
          className='min-w-0 space-y-3'
        >
          <h2 className='border-rule border-b pb-2 text-xl font-semibold wrap-anywhere'>
            {name || t('Ungrouped')}
          </h2>
          {cards.length > 0 && (
            <ul className='grid grid-cols-1 items-start gap-3 sm:gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'>
              {cards.map(({ key, group, source }) => (
                <li key={key} className='min-w-0'>
                  <MonitorGroupCard
                    group={group}
                    categoryName={name}
                    sourceLabel={source !== name ? source : undefined}
                    catalog={catalog}
                    vendorIcon={icon}
                    selectedModel={selectedModels[key] ?? null}
                    onModelChange={(value) =>
                      setSelectedModels((current) => ({
                        ...current,
                        [key]: value,
                      }))
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          {emptySources.map((source) => (
            <p
              key={source}
              className='text-muted-foreground editorial-section py-5 text-sm'
              role='status'
            >
              {cards.length > 0 && (
                <span className='mb-1 block font-medium wrap-anywhere'>
                  {source || t('Ungrouped')}
                </span>
              )}
              {t(
                'No monitoring data returned for this category. It may be empty or temporarily unavailable.'
              )}
            </p>
          ))}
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
