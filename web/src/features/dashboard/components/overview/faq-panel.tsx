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
import { HelpCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { IconBadge } from '@/components/ui/icon-badge'
import { Markdown } from '@/components/ui/markdown'
import { useFAQ } from '@/features/dashboard/hooks/use-status-data'
import type { FAQItem } from '@/features/dashboard/types'

import { PanelWrapper } from '../ui/panel-wrapper'

export function FAQPanel() {
  const { t } = useTranslation()
  const { items: list, loading } = useFAQ()

  return (
    <PanelWrapper
      title={
        <span className='flex items-center gap-2'>
          <IconBadge tone='chart-4' size='sm'>
            <HelpCircle />
          </IconBadge>
          {t('FAQ')}
        </span>
      }
      contentLabel={t('FAQ')}
      description={t('Answers for common access and billing questions')}
      loading={loading}
      empty={!list.length}
      emptyMessage={t('No FAQ entries available')}
      className='h-full'
      height={loading || !list.length ? 'h-32' : 'h-auto'}
      contentClassName='px-1.5 pb-1.5 md:px-2 md:pb-2'
    >
      <Accordion className='w-full min-w-0 gap-2 p-1'>
        {list.map((item: FAQItem, idx: number) => {
          const key = item.id ?? `faq-${idx}`
          const value = `item-${key}`
          return (
            <AccordionItem
              key={key}
              value={value}
              className='bg-muted rounded-tile data-open:bg-tone-violet min-w-0 px-0'
            >
              <AccordionTrigger className='rounded-tile min-w-0 px-3 py-3 text-start wrap-anywhere hover:no-underline sm:px-4'>
                <Markdown className='text-sm leading-relaxed font-semibold'>
                  {item.question}
                </Markdown>
              </AccordionTrigger>
              <AccordionContent className='px-3 pb-3 sm:px-4'>
                <Markdown className='text-muted-foreground text-sm'>
                  {item.answer}
                </Markdown>
              </AccordionContent>
            </AccordionItem>
          )
        })}
      </Accordion>
    </PanelWrapper>
  )
}
