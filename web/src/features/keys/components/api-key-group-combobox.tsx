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
import { Check, ChevronsUpDown } from 'lucide-react'
import { Fragment, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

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
  section?: number
}

function GroupCardText({
  label,
  option,
  card,
  trigger = false,
  history,
}: {
  label: string
  option?: ApiKeyGroupOption
  card: boolean
  trigger?: boolean
  history?: React.ReactNode
}) {
  const desc = card ? option?.desc?.trim() : option?.desc
  return (
    <span className='min-w-0 flex-1'>
      <span className='block truncate font-medium'>{label}</span>
      {desc && (!card || (desc !== label && desc !== option?.value)) && (
        <span
          className={cn(
            'text-muted-foreground block truncate text-xs',
            trigger && !card && 'text-[11px] sm:text-xs'
          )}
        >
          {desc}
        </span>
      )}
      {history && (
        <span className='mt-1.5 block w-full max-w-36 sm:max-w-48'>
          {history}
        </span>
      )}
    </span>
  )
}

type ApiKeyGroupComboboxProps = {
  options: ApiKeyGroupOption[]
  groupCards?: boolean
  groupStatus?: ApiKeyGroupHistoryState
  value?: string
  onValueChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  'aria-label'?: string
  'aria-describedby'?: string
  id?: string
  popupClassName?: string
}

export function ApiKeyGroupCombobox({
  options,
  groupCards = false,
  groupStatus,
  value,
  onValueChange,
  placeholder,
  disabled,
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
  const isAutoSelected = selectedOption?.value === AUTO_GROUP
  const selectedHistoryId = `${historyId}-selected`
  const selectedHistory =
    groupStatus && selectedOption && !isAutoSelected ? (
      <ApiKeyGroupHistory
        group={selectedOption.value}
        descriptionId={selectedHistoryId}
        status={groupStatus}
      />
    ) : null
  const triggerDescription = [
    ariaDescribedBy,
    selectedHistory && selectedHistoryId,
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
            variant='outline'
            role='combobox'
            id={id}
            aria-label={ariaLabel}
            aria-describedby={triggerDescription || undefined}
            aria-expanded={open}
            data-auto-group-effect={isAutoSelected ? 'trigger' : undefined}
            disabled={disabled}
            className={cn(
              'border-input bg-card hover:bg-surface-hover hover:text-foreground active:bg-background data-popup-open:border-ring data-popup-open:bg-background data-popup-open:ring-ring relative h-auto min-h-14 w-full justify-between gap-2 px-3 py-2 text-start shadow-none transition-[background-color,border-color,box-shadow] duration-150 data-popup-open:ring-1 sm:min-h-20 sm:gap-3 sm:px-4 sm:py-3',
              groupCards &&
                'min-h-12 items-start gap-3 sm:min-h-14 sm:px-3 sm:py-2.5',
              isAutoSelected && AUTO_GROUP_FRAME_CLASS_NAME,
              isAutoSelected && 'hover:border-ring'
            )}
          />
        }
      >
        {isAutoSelected && (
          <AutoGroupFlowBorder shouldReduceMotion={shouldReduceMotion} />
        )}
        <span
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2 sm:gap-3',
            groupCards && 'items-start gap-3'
          )}
        >
          {groupCards && selectedOption && (
            <Check aria-hidden='true' className='mt-0.5 size-4 shrink-0' />
          )}
          <GroupCardText
            label={
              isAutoSelected
                ? t('Auto', { context: 'routing' })
                : selectedOption?.label || placeholder || t('Select a group')
            }
            trigger
            option={selectedOption}
            card={groupCards}
            history={selectedHistory}
          />
          <span className='shrink-0'>
            <GroupRatioBadge
              ratio={selectedOption?.ratio}
              isAuto={isAutoSelected}
              shouldReduceMotion={shouldReduceMotion}
            />
          </span>
          <ChevronsUpDown
            aria-hidden='true'
            className='size-4 shrink-0 opacity-50'
          />
        </span>
      </PopoverTrigger>
      <PopoverContent
        className={cn(
          'data-closed:zoom-out-100 data-open:zoom-in-100 data-[side=bottom]:slide-in-from-top-0 data-[side=left]:slide-in-from-right-0 data-[side=right]:slide-in-from-left-0 data-[side=top]:slide-in-from-bottom-0 w-[var(--anchor-width)] overflow-hidden p-0 shadow-lg data-closed:duration-75 data-open:duration-100',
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
          <CommandList className='max-h-[360px]'>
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
                        'items-start gap-3 px-3 py-3 transition-colors',
                        groupCards && '[&>svg:last-child]:hidden'
                      )}
                    >
                      <span className='flex min-w-0 flex-1 items-start gap-3'>
                        <Check
                          aria-hidden='true'
                          className={cn(
                            'mt-0.5 size-4',
                            value === option.value ? 'opacity-100' : 'opacity-0'
                          )}
                        />
                        <GroupCardText
                          label={
                            isAutoOption
                              ? t('Auto', { context: 'routing' })
                              : option.label
                          }
                          option={option}
                          card={groupCards}
                          history={
                            groupStatus &&
                            optionHistoryId && (
                              <ApiKeyGroupHistory
                                group={option.value}
                                descriptionId={optionHistoryId}
                                status={groupStatus}
                              />
                            )
                          }
                        />
                        <GroupRatioBadge ratio={option.ratio} />
                      </span>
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
