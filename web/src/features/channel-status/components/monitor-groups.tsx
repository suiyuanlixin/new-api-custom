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

  const visible = filtered.reduce(
    (count, section) =>
      section.cards.reduce(
        (sum, card) => sum + card.group.monitors.length,
        count
      ),
    0
  )
  if (!filtered.length) {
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

  return (
    <div className='flex flex-col gap-3 md:gap-4'>
      {filtered.map(({ name, icon, cards, emptySources }) => (
        <section
          key={name}
          aria-label={name || t('Ungrouped')}
          className='bg-card rounded-panel shadow-panel flex min-w-0 flex-col gap-2.5 p-2.5 md:gap-3 md:p-3'
        >
          <h2 className='px-1.5 pt-1.5 text-lg font-semibold tracking-tight wrap-anywhere sm:text-xl md:px-2 md:pt-2'>
            {name || t('Ungrouped')}
          </h2>
          {cards.length > 0 && (
            <ul className='grid grid-cols-1 gap-2.5 md:gap-3 @min-[40rem]/content:grid-cols-2 @min-[59rem]/content:grid-cols-3 @min-[75rem]/content:grid-cols-4'>
              {cards.map(({ key, groupKey, group, source }) => (
                <li key={key} className='min-w-0'>
                  <MonitorGroupCard
                    group={group}
                    categoryName={name}
                    sourceLabel={
                      source.trim().toLowerCase() !== name.toLowerCase()
                        ? source
                        : undefined
                    }
                    catalog={catalog}
                    vendorIcon={icon}
                    selectedModel={
                      selectedModels[key] ?? selectedModels[groupKey] ?? null
                    }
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
              className='text-muted-foreground bg-muted rounded-tile p-4 text-sm'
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
