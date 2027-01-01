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
import { ArrowReloadHorizontalIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Reorder } from 'motion/react'
import { useMemo, type ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { AutoGroupOrderItem } from '@/components/auto-group-order-item'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty'
import { toIntlLocale } from '@/i18n/languages'
import { AUTO_GROUP } from '@/lib/constants'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import {
  ApiKeyGroupCombobox,
  GroupTagBadge,
  type ApiKeyGroupOption,
} from './api-key-group-combobox'
import { GroupRatioBadge } from './auto-group-visuals'

type AutoGroupOrderEditorProps = Omit<ComponentProps<'div'>, 'onChange'> & {
  value: string[]
  mode: 'inherit' | 'custom'
  options: ApiKeyGroupOption[]
  globalOptions: ApiKeyGroupOption[]
  maxCount: number
  onChange: (value: { groups: string[]; mode: 'inherit' | 'custom' }) => void
  'data-slot'?: string
  'data-form-root'?: string
}

export function AutoGroupOrderEditor(props: AutoGroupOrderEditorProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const maxCount =
    Number.isInteger(props.maxCount) && props.maxCount > 0 ? props.maxCount : 5
  const isInheriting = props.mode === 'inherit'
  const displayedGroups = useMemo(
    () =>
      isInheriting
        ? props.globalOptions.map((option) => option.value)
        : props.value,
    [isInheriting, props.globalOptions, props.value]
  )
  const atLimit = displayedGroups.length >= maxCount
  const candidates = useMemo(
    () =>
      props.options.filter(
        (option) =>
          option.value !== AUTO_GROUP && !displayedGroups.includes(option.value)
      ),
    [props.options, displayedGroups]
  )
  const optionsByValue = useMemo(
    () => new Map(props.options.map((option) => [option.value, option])),
    [props.options]
  )

  const handleAdd = (group: string) => {
    if (atLimit || displayedGroups.includes(group)) return
    props.onChange({
      groups: [...displayedGroups, group],
      mode: 'custom',
    })
  }

  const handleRemove = (group: string) => {
    props.onChange({
      groups: displayedGroups.filter((item) => item !== group),
      mode: 'custom',
    })
  }

  const handleMove = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= displayedGroups.length) return
    const next = [...displayedGroups]
    ;[next[index], next[targetIndex]] = [next[targetIndex], next[index]]
    props.onChange({ groups: next, mode: 'custom' })
  }

  return (
    <div
      id={props.id}
      data-slot={props['data-slot']}
      data-form-root={props['data-form-root']}
      role='group'
      tabIndex={-1}
      aria-label={props['aria-label'] || t('Auto group order')}
      aria-describedby={props['aria-describedby']}
      aria-invalid={props['aria-invalid']}
      className={cn(
        'bg-muted rounded-tile @container/order flex min-w-0 flex-col gap-2 p-2',
        props.className
      )}
    >
      <div className='flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 ps-2'>
        <p
          className='text-muted-foreground flex-1 basis-36 text-xs leading-5 font-medium wrap-anywhere'
          aria-live='polite'
        >
          {isInheriting
            ? t('Using the complete global Auto order ({{count}} groups)', {
                count: props.globalOptions.length,
              })
            : t('{{count}} / {{max}} groups selected', {
                count: props.value.length,
                max: maxCount,
              })}
        </p>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          className='text-primary hover:bg-accent ms-auto h-auto min-h-8 max-w-full rounded-full py-1 whitespace-normal'
          disabled={isInheriting}
          onClick={() => {
            props.onChange({ groups: [], mode: 'inherit' })
          }}
        >
          <HugeiconsIcon
            icon={ArrowReloadHorizontalIcon}
            data-icon='inline-start'
            aria-hidden
          />
          {t('Restore global Auto')}
        </Button>
      </div>

      {displayedGroups.length > 0 && (
        <Reorder.Group
          as='ol'
          axis='y'
          aria-label={t('Auto group order')}
          values={displayedGroups}
          onReorder={(groups) => props.onChange({ groups, mode: 'custom' })}
          className='flex min-w-0 flex-col gap-1'
        >
          {displayedGroups.map((group, index) => (
            <AutoGroupOrderItem
              key={group}
              variant='row'
              group={group}
              index={index}
              count={displayedGroups.length}
              leading={
                <span
                  className={cn(
                    'inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
                    index === 0
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-tone-blue text-primary'
                  )}
                >
                  {formatNumber(index + 1, locale)}
                </span>
              }
              onMove={handleMove}
              onRemove={handleRemove}
            >
              <span className='flex min-w-0 flex-auto items-center gap-1'>
                <GroupTagBadge tag={optionsByValue.get(group)?.tag} />
                <span className='ms-auto'>
                  <GroupRatioBadge ratio={optionsByValue.get(group)?.ratio} />
                </span>
              </span>
            </AutoGroupOrderItem>
          ))}
        </Reorder.Group>
      )}

      {isInheriting && props.globalOptions.length === 0 && (
        <Empty className='rounded-control bg-card min-h-20 px-4 py-3'>
          <EmptyHeader>
            <EmptyTitle>{t('Inherit global Auto order')}</EmptyTitle>
            <EmptyDescription>
              {t('No available groups in the global Auto order.')}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {!isInheriting && props.value.length === 0 && (
        <Empty className='rounded-control bg-card min-h-20 px-4 py-3'>
          <EmptyHeader>
            <EmptyTitle>{t('Auto group order')}</EmptyTitle>
            <EmptyDescription>
              {t(
                'No valid custom Auto groups remain. Add a group or restore global Auto.'
              )}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      <ApiKeyGroupCombobox
        size='compact'
        options={candidates}
        value={undefined}
        onValueChange={handleAdd}
        placeholder={
          atLimit
            ? t('Maximum {{max}} groups selected', { max: maxCount })
            : t('Add Auto group')
        }
        disabled={atLimit || candidates.length === 0}
      />
    </div>
  )
}
