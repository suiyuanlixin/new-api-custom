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
import { Add01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Check, ChevronsUpDown } from 'lucide-react'
import { Fragment, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useMediaQuery } from '@/hooks'
import { AUTO_GROUP } from '@/lib/constants'
import { cn } from '@/lib/utils'

import {
  ApiKeyGroupHistory,
  type ApiKeyGroupHistoryState,
} from './api-key-group-history'
import { AutoGroupFlowFiller } from './auto-group-flow-filler'
import {
  AUTO_GROUP_FRAME_CLASS_NAME,
  AutoGroupFlowBorder,
  GroupRatioBadge,
} from './auto-group-visuals'

export type ApiKeyGroupOption = {
  value: string
  label: string
  desc?: string
  ratio?: number | string
  /** Optional short label an administrator attached to the group. */
  tag?: string
  section?: number
}

/** The administrator's label for a group, as the same ink block everywhere it is shown. */
export function GroupTagBadge(props: { tag?: string }) {
  const tag = props.tag?.trim()
  if (!tag) return null

  return (
    <Badge
      className='h-4 max-w-32 min-w-0 shrink px-1.5 text-[11px]'
      title={tag}
    >
      <span className='truncate'>{tag}</span>
    </Badge>
  )
}

function GroupCardText({
  label,
  option,
  card,
  trigger = false,
}: {
  label: string
  option?: ApiKeyGroupOption
  card: boolean
  trigger?: boolean
}) {
  const desc = card ? option?.desc?.trim() : option?.desc
  return (
    <span className='flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5'>
      <span className='truncate font-medium'>{label}</span>
      <GroupTagBadge tag={option?.tag} />
      {desc && (!card || (desc !== label && desc !== option?.value)) && (
        <span
          className={cn(
            'text-muted-foreground block w-full min-w-0 truncate text-xs',
            trigger && !card && 'text-[11px] sm:text-xs'
          )}
        >
          {desc}
        </span>
      )}
    </span>
  )
}

/**
 * The probe row runs under the label and the trailing column, so the strip's
 * right edge lines up with the ratio figure above it.
 */
function GroupCardRow(props: {
  label: string
  option?: ApiKeyGroupOption
  card: boolean
  trigger?: boolean
  history?: React.ReactNode
  trailing?: React.ReactNode
}) {
  return (
    <span className='grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 sm:gap-x-3'>
      <GroupCardText
        label={props.label}
        option={props.option}
        card={props.card}
        trigger={props.trigger}
      />
      {props.trailing && (
        <span className='flex shrink-0 items-center gap-2 self-center sm:gap-3'>
          {props.trailing}
        </span>
      )}
      {props.history && (
        <span className='col-span-full block w-full min-w-0'>
          {props.history}
        </span>
      )}
    </span>
  )
}

type ApiKeyGroupComboboxProps = {
  options: ApiKeyGroupOption[]
  groupCards?: boolean
  hideChevronWhenSelected?: boolean
  groupStatus?: ApiKeyGroupHistoryState
  value?: string
  onValueChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  /** Short single-line trigger for "add" pickers. */
  size?: 'default' | 'compact'
  'aria-label'?: string
  'aria-describedby'?: string
  id?: string
  popupClassName?: string
}

export function ApiKeyGroupCombobox({
  options,
  groupCards = false,
  hideChevronWhenSelected = false,
  groupStatus,
  value,
  onValueChange,
  placeholder,
  disabled,
  size = 'default',
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  id,
  popupClassName,
}: ApiKeyGroupComboboxProps) {
  const { t } = useTranslation()
  const historyId = useId()
  const [open, setOpen] = useState(false)
  const [searchValue, setSearchValue] = useState('')
  const shouldReduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const selectedOption = options.find((option) => option.value === value)
  const isAddPicker = size === 'compact' && !selectedOption
  const pickerLabel = placeholder || t('Select a group')
  const isAutoSelected = selectedOption?.value === AUTO_GROUP
  const selectedHistoryId = `${historyId}-selected`
  // Auto has no monitor: its slot shows the decorative filler and adds no description id.
  let selectedHistory: React.ReactNode = null
  if (groupStatus && selectedOption) {
    selectedHistory = isAutoSelected ? (
      <AutoGroupFlowFiller />
    ) : (
      <ApiKeyGroupHistory
        group={selectedOption.value}
        descriptionId={selectedHistoryId}
        status={groupStatus}
      />
    )
  }
  const triggerDescription = [
    ariaDescribedBy,
    !isAutoSelected && selectedHistory && selectedHistoryId,
  ]
    .filter(Boolean)
    .join(' ')

  const filteredOptions = useMemo(() => {
    const search = searchValue.trim().toLowerCase()
    const ordered = [...options].sort(
      (left, right) =>
        (left.section ?? 0) - (right.section ?? 0) ||
        Number(right.value === AUTO_GROUP) - Number(left.value === AUTO_GROUP)
    )
    if (!search) return ordered

    return ordered.filter((option) => {
      const ratioText = String(option.ratio ?? '').toLowerCase()
      return (
        option.value.toLowerCase().includes(search) ||
        option.label.toLowerCase().includes(search) ||
        option.desc?.toLowerCase().includes(search) ||
        option.tag?.toLowerCase().includes(search) ||
        ratioText.includes(search)
      )
    })
  }, [options, searchValue])

  const handleSelect = (selectedValue: string) => {
    onValueChange(selectedValue)
    setOpen(false)
    setSearchValue('')
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type='button'
            variant={isAddPicker ? 'ghost' : 'outline'}
            role='combobox'
            id={id}
            aria-label={ariaLabel ?? (isAddPicker ? pickerLabel : undefined)}
            aria-describedby={triggerDescription || undefined}
            aria-expanded={open}
            data-auto-group-effect={isAutoSelected ? 'trigger' : undefined}
            disabled={disabled}
            className={cn(
              'bg-field hover:bg-secondary after:hidden data-popup-open:ring-ring relative h-auto min-h-14 w-full justify-between gap-2 px-3 py-2 text-start data-popup-open:ring-1 sm:min-h-20 sm:gap-3 sm:px-4 sm:py-3',
              groupCards && 'min-h-12 gap-3 sm:min-h-14 sm:px-3 sm:py-2.5',
              isAddPicker &&
                'bg-accent text-accent-foreground hover:bg-chip disabled:bg-transparent disabled:text-muted-foreground min-h-10 justify-center rounded-full px-3 py-2 disabled:opacity-100 sm:min-h-10 sm:py-2',
              isAutoSelected && AUTO_GROUP_FRAME_CLASS_NAME,
              isAutoSelected && 'hover:border-ring'
            )}
          />
        }
      >
        {isAutoSelected && (
          <AutoGroupFlowBorder shouldReduceMotion={shouldReduceMotion} />
        )}
        {isAddPicker ? (
          <>
            {!disabled && (
              <HugeiconsIcon
                icon={Add01Icon}
                data-icon='inline-start'
                aria-hidden
              />
            )}
            <span className='whitespace-normal'>{pickerLabel}</span>
          </>
        ) : (
          <span className='flex min-w-0 flex-1 items-center gap-2 sm:gap-3'>
            {groupCards && selectedOption && (
              <Check
                aria-hidden='true'
                className='size-4 shrink-0 self-center'
              />
            )}
            <GroupCardRow
              label={
                isAutoSelected
                  ? t('Auto', { context: 'routing' })
                  : selectedOption?.label || pickerLabel
              }
              trigger
              option={selectedOption}
              card={groupCards}
              history={selectedHistory}
              trailing={
                <GroupRatioBadge
                  ratio={selectedOption?.ratio}
                  isAuto={isAutoSelected}
                />
              }
            />
            {(!hideChevronWhenSelected || !selectedOption) && (
              <ChevronsUpDown
                aria-hidden='true'
                className='size-4 shrink-0 opacity-50'
              />
            )}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        className={cn(
          'w-[var(--anchor-width)] overflow-hidden p-0',
          popupClassName
        )}
        onWheel={(event) => event.stopPropagation()}
        onTouchMove={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={t('Search...')}
            value={searchValue}
            onValueChange={setSearchValue}
          />
          <CommandList className='max-h-[420px]'>
            <CommandEmpty>{t('No group found.')}</CommandEmpty>
            <CommandGroup>
              {filteredOptions.map((option, index) => {
                const isAutoOption = option.value === AUTO_GROUP
                const optionHistoryId =
                  groupStatus && !isAutoOption
                    ? `${historyId}-option-${index}`
                    : undefined

                return (
                  <Fragment key={option.value}>
                    {index > 0 &&
                      (option.section ?? 0) !==
                        (filteredOptions[index - 1].section ?? 0) && (
                        <CommandSeparator
                          role='separator'
                          className='mx-0 my-1'
                        />
                      )}
                    <CommandItem
                      value={option.value}
                      aria-label={option.label}
                      aria-describedby={optionHistoryId}
                      onSelect={() => handleSelect(option.value)}
                      className={cn(
                        'items-center gap-3 transition-colors',
                        groupCards
                          ? 'px-3 py-2.5 [&>svg:last-child]:hidden'
                          : 'px-3 py-3'
                      )}
                    >
                      <Check
                        aria-hidden='true'
                        className={cn(
                          'size-4 shrink-0 self-center',
                          value === option.value ? 'opacity-100' : 'opacity-0'
                        )}
                      />
                      <GroupCardRow
                        label={
                          isAutoOption
                            ? t('Auto', { context: 'routing' })
                            : option.label
                        }
                        option={option}
                        card={groupCards}
                        history={
                          groupStatus &&
                          (isAutoOption ? (
                            <AutoGroupFlowFiller />
                          ) : (
                            optionHistoryId && (
                              <ApiKeyGroupHistory
                                group={option.value}
                                descriptionId={optionHistoryId}
                                status={groupStatus}
                              />
                            )
                          ))
                        }
                        trailing={<GroupRatioBadge ratio={option.ratio} />}
                      />
                    </CommandItem>
                  </Fragment>
                )
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
