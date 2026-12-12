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
import { useNavigate } from '@tanstack/react-router'
import { FileText, Search } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { searchDialogLayout } from '@/components/search-dialog-layout'
import {
  SearchField,
  searchFieldControlClassName,
} from '@/components/search-field'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { cn } from '@/lib/utils'

import type { DocumentationPage } from '../lib/content'

export function DocsSearch(props: {
  pages: DocumentationPage[]
  compact?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const onOpenChange = props.onOpenChange
  const handleOpenChange = useCallback(
    (value: boolean) => {
      setOpen(value)
      if (!value) setQuery('')
      onOpenChange?.(value)
    },
    [onOpenChange]
  )
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        !event.defaultPrevented &&
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault()
        handleOpenChange(true)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [handleOpenChange])

  const terms = query
    .normalize('NFKD')
    .replaceAll(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  const entries = props.pages.flatMap((page) => [
    {
      page: page.id,
      pageTitle: page.title,
      title: page.title,
      hash: '',
      text: [page.intro, page.note].join(' '),
    },
    ...page.sections.map((section) => ({
      page: page.id,
      pageTitle: page.title,
      title: section.statusCode
        ? [section.statusCode, section.title].join(' · ')
        : section.title,
      hash: section.id,
      text: [
        ...section.paragraphs,
        ...section.steps,
        ...(section.cards?.map((card) => `${card.title} ${card.description}`) ||
          []),
        section.keywords || '',
      ].join(' '),
    })),
  ])
  const results = entries
    .filter((entry) => {
      if (!terms.length) return !entry.hash
      const text = `${entry.pageTitle} ${entry.title} ${entry.text}`
        .normalize('NFKD')
        .replaceAll(/\p{M}/gu, '')
        .toLowerCase()
      return terms.every((term) => text.includes(term))
    })
    .slice(0, 16)

  const dialog = (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      title={t('Search documentation')}
      description={t(
        'Search titles, steps, API endpoints, and answers in the current language.'
      )}
      trigger={
        <Button
          variant='ghost'
          size={props.compact ? 'icon-lg' : undefined}
          className={cn(
            !props.compact && searchFieldControlClassName,
            !props.compact &&
              'text-muted-foreground/50 justify-start hover:text-muted-foreground/50 aria-expanded:bg-background dark:aria-expanded:bg-background'
          )}
          aria-label={t('Search documentation')}
        >
          {props.compact ? (
            <Search className='size-4' aria-hidden='true' />
          ) : (
            <span className='truncate'>{t('Search')}</span>
          )}
        </Button>
      }
      {...searchDialogLayout}
    >
      <Command shouldFilter={false} layout='search-dialog'>
        <CommandInput
          value={query}
          onValueChange={setQuery}
          placeholder={t('Search documentation')}
          aria-label={t('Search documentation')}
        />
        <CommandList className='max-h-[min(55svh,26rem)]'>
          <CommandEmpty>{t('No results found.')}</CommandEmpty>
          <CommandGroup>
            {results.map((result) => (
              <CommandItem
                key={`${result.page}/${result.hash}`}
                value={`${result.page}/${result.hash}`}
                className='items-start gap-3 py-3'
                onSelect={() => {
                  handleOpenChange(false)
                  void navigate({
                    to: '/docs',
                    search: { page: result.page },
                    hash: result.hash,
                  })
                }}
              >
                <FileText
                  className='text-muted-foreground mt-0.5 size-4 shrink-0'
                  aria-hidden='true'
                />
                <span className='min-w-0'>
                  {result.hash && (
                    <span className='text-muted-foreground mb-1 block text-xs'>
                      {result.pageTitle}
                    </span>
                  )}
                  <span className='block font-medium wrap-anywhere'>
                    {result.title}
                  </span>
                  <span className='text-muted-foreground mt-1 line-clamp-2 text-xs leading-5 wrap-anywhere'>
                    {result.text}
                  </span>
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </Dialog>
  )
  return props.compact ? dialog : <SearchField>{dialog}</SearchField>
}
