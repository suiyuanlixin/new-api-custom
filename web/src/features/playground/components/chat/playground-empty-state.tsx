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
  BarChartIcon,
  CodeSquareIcon,
  GraduationCapIcon,
  MessageSquarePlusIcon,
  NotepadTextIcon,
} from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

type PlaygroundEmptyStateProps = {
  onSelectPrompt: (prompt: string) => void
}

const starterPrompts = [
  { icon: BarChartIcon, text: 'Analyze data' },
  { icon: NotepadTextIcon, text: 'Summarize text' },
  { icon: CodeSquareIcon, text: 'Code' },
  { icon: GraduationCapIcon, text: 'Get advice' },
]

export function PlaygroundEmptyState({
  onSelectPrompt,
}: PlaygroundEmptyStateProps) {
  const { t } = useTranslation()
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className='flex min-h-0 flex-1 flex-col items-center overflow-y-auto overscroll-contain px-4 py-3 md:px-5 md:py-6 [@media(max-height:32rem)]:overscroll-auto [@media(max-height:32rem)]:py-2'
    >
      <div className='my-auto grid w-full max-w-2xl gap-5 text-center [@media(max-height:32rem)]:gap-2 [@media(max-height:44rem)]:gap-3'>
        <div className='bg-tone-blue text-primary rounded-tile mx-auto flex size-11 items-center justify-center [@media(max-height:44rem)]:hidden'>
          <MessageSquarePlusIcon className='size-5' aria-hidden='true' />
        </div>

        <div className='grid gap-2 [@media(max-height:32rem)]:gap-1'>
          <h2
            id={headingId}
            className='text-xl font-semibold tracking-tight text-balance md:text-2xl [@media(max-height:32rem)]:text-base'
          >
            {t('Start a playground chat')}
          </h2>
          <p className='text-muted-foreground mx-auto max-w-lg text-sm leading-6 text-balance'>
            {t(
              'Test a model with a starter prompt, or write your own request below.'
            )}
          </p>
        </div>

        <div className='grid gap-2 sm:grid-cols-2 [@media(max-height:44rem)]:grid-cols-2'>
          {starterPrompts.map(({ icon: Icon, text }) => {
            const prompt = t(text)

            return (
              <Button
                className='bg-muted rounded-tile hover:bg-accent h-auto min-h-11 justify-start gap-2 px-3 py-2.5 text-left whitespace-normal'
                key={text}
                onClick={() => onSelectPrompt(prompt)}
                variant='outline'
              >
                <Icon className='text-primary size-4' />
                <span>{prompt}</span>
              </Button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
