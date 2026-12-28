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
import { ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

import type { DocumentationSection } from '../lib/content'

export function ErrorReference(props: { sections: DocumentationSection[] }) {
  const { t } = useTranslation()
  return (
    <div className='space-y-5'>
      <div className='rounded-tile bg-muted overflow-x-auto'>
        <Table
          withContainer={false}
          aria-label={t('Error explanations')}
          className='min-w-[42rem] table-fixed [&_td]:px-4 [&_td]:py-4 [&_th]:h-auto [&_th]:px-4 [&_th]:py-3 [&_th]:whitespace-normal'
        >
          <colgroup>
            <col className='w-[12%]' />
            <col className='w-[30%]' />
            <col className='w-[58%]' />
          </colgroup>
          <TableHeader className='bg-secondary'>
            <TableRow>
              <TableHead>{t('Status code')}</TableHead>
              <TableHead>{t('Meaning')}</TableHead>
              <TableHead>{t('Recommended action')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {props.sections.map((section) => (
              <TableRow
                key={section.id}
                id={section.id}
                className='scroll-mt-28'
              >
                <TableCell className='text-foreground align-top font-mono'>
                  {section.statusCode}
                </TableCell>
                <TableCell className='text-foreground align-top whitespace-normal'>
                  {section.title}
                </TableCell>
                <TableCell className='align-top leading-7 whitespace-normal'>
                  {section.paragraphs.map((text) => (
                    <p key={text}>{text}</p>
                  ))}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className='text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-2 text-xs'>
        <span>{t('References')}</span>
        <Button
          variant='link'
          className='h-auto p-0 text-xs'
          render={
            <a
              href='https://developers.openai.com/api/docs/guides/error-codes'
              target='_blank'
              rel='noopener noreferrer'
            />
          }
        >
          OpenAI
          <ArrowUpRight className='size-3' aria-hidden='true' />
        </Button>
        <Button
          variant='link'
          className='h-auto p-0 text-xs'
          render={
            <a
              href='https://platform.claude.com/docs/en/api/errors'
              target='_blank'
              rel='noopener noreferrer'
            />
          }
        >
          Claude
          <ArrowUpRight className='size-3' aria-hidden='true' />
        </Button>
        <Button
          variant='link'
          className='h-auto p-0 text-xs'
          render={
            <a
              href='https://openrouter.ai/docs/api/reference/errors-and-debugging'
              target='_blank'
              rel='noopener noreferrer'
            />
          }
        >
          OpenRouter
          <ArrowUpRight className='size-3' aria-hidden='true' />
        </Button>
      </div>
    </div>
  )
}
