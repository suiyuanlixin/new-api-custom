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
import { Tick02Icon, UnfoldMoreIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import * as React from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

import {
  popupSurface,
  popupList,
  popupItem,
  popupChoice,
  popupOffset,
} from './popup-styles'

export type ComboboxInputOption = {
  value: string
  label: string
  icon?: React.ReactNode
  disabled?: boolean
  description?: string
}

interface ComboboxInputProps {
  options: readonly ComboboxInputOption[]
  value?: string
  onValueChange: (value: string) => void
  placeholder?: string
  emptyText?: string
  className?: string
  popupClassName?: string
  id?: string
  allowCustomValue?: boolean
  openOnFocus?: boolean
  disabled?: boolean
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>
  'aria-label'?: string
  'aria-labelledby'?: string
  'aria-invalid'?: React.AriaAttributes['aria-invalid']
}

export function ComboboxInput({
  options,
  value = '',
  onValueChange,
  placeholder = 'Select or type...',
  emptyText = 'No option found.',
  className,
  popupClassName,
  id,
  allowCustomValue = false,
  openOnFocus = true,
  disabled = false,
  onKeyDown,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-invalid': ariaInvalid,
}: ComboboxInputProps) {
  const { t } = useTranslation()
  const listId = React.useId()
  const [open, setOpen] = React.useState(false)
  const [searchValue, setSearchValue] = React.useState('')
  const [searchChanged, setSearchChanged] = React.useState(false)
  const [highlightedIndex, setHighlightedIndex] = React.useState(-1)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const inputRef = React.useRef<HTMLInputElement>(null)
  const listRef = React.useRef<HTMLUListElement>(null)
  const dropdownRef = React.useRef<HTMLDivElement>(null)
  // The dropdown is portaled so scrolling ancestors cannot clip it. It goes
  // into the enclosing dialog when there is one, which keeps a modal parent
  // from treating option clicks as outside presses.
  const [dropdown, setDropdown] = React.useState<{
    container: HTMLElement
    top: number
    left: number
    width: number
    maxHeight: number
    side: 'top' | 'bottom'
  } | null>(null)
  const pointerFocusRef = React.useRef(false)
  const selectedOption = React.useMemo(
    () => options.find((option) => option.value === value),
    [options, value]
  )
  const displayValue = open ? searchValue : (selectedOption?.label ?? value)

  const filteredOptions = React.useMemo(() => {
    if (!searchChanged || !searchValue.trim()) return options
    const search = searchValue.toLowerCase().trim()
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(search) ||
        option.value.toLowerCase().includes(search)
    )
  }, [options, searchValue, searchChanged])

  // Reset highlight when filtered options change
  React.useEffect(() => {
    setHighlightedIndex(-1)
  }, [filteredOptions])

  // Handle click outside to close
  React.useEffect(() => {
    if (!open) return

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        !dropdownRef.current?.contains(target)
      ) {
        setOpen(false)
        setSearchValue('')
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  // A free-entry field must keep its editable value while the list follows
  // the input, including in a scrolled dialog or above a mobile keyboard.
  React.useLayoutEffect(() => {
    if (!open || disabled) {
      setDropdown(null)
      return
    }
    const input = inputRef.current
    if (!input) return
    const container =
      input.closest<HTMLElement>('[role="dialog"]') ?? document.body
    const viewport = window.visualViewport
    const measure = () => {
      const rect = input.getBoundingClientRect()
      const dialog =
        container === document.body
          ? undefined
          : container.getBoundingClientRect()
      const viewportTop = viewport?.offsetTop ?? 0
      const viewportLeft = viewport?.offsetLeft ?? 0
      const edgeTop = Math.max(viewportTop, dialog?.top ?? 0) + 8
      const edgeBottom =
        Math.min(
          viewportTop + (viewport?.height ?? window.innerHeight),
          dialog?.bottom ?? Infinity
        ) - 8
      const edgeLeft = Math.max(viewportLeft, dialog?.left ?? 0) + 8
      const edgeRight =
        Math.min(
          viewportLeft + (viewport?.width ?? window.innerWidth),
          dialog?.right ?? Infinity
        ) - 8
      const below = edgeBottom - rect.bottom - popupOffset
      const above = rect.top - edgeTop - popupOffset
      const flip = below < 200 && above > below
      const width = Math.min(rect.width, Math.max(0, edgeRight - edgeLeft))
      const left = Math.max(edgeLeft, Math.min(rect.left, edgeRight - width))
      const top = flip ? rect.top - popupOffset : rect.bottom + popupOffset
      // A transformed panel establishes the containing block for fixed children.
      const style = dialog && getComputedStyle(container)
      const local =
        style &&
        [style.transform, style.translate, style.scale].some(
          (v) => v && v !== 'none'
        )
      setDropdown({
        container,
        width,
        maxHeight: Math.max(0, Math.min(200, flip ? above : below)),
        side: flip ? 'top' : 'bottom',
        left:
          local && dialog ? left - dialog.left + container.scrollLeft : left,
        top: local && dialog ? top - dialog.top + container.scrollTop : top,
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(input)
    window.addEventListener('scroll', measure, true)
    window.addEventListener('resize', measure)
    viewport?.addEventListener('scroll', measure)
    viewport?.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', measure, true)
      window.removeEventListener('resize', measure)
      viewport?.removeEventListener('scroll', measure)
      viewport?.removeEventListener('resize', measure)
    }
  }, [open, disabled])

  const handleSelect = (selectedValue: string) => {
    onValueChange(selectedValue)
    setOpen(false)
    setSearchValue('')
    inputRef.current?.focus()
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      setSearchValue(allowCustomValue ? value : '')
      setSearchChanged(false)
      setOpen(true)
      return
    }

    if (!open) return

    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault()
        const forward = e.key === 'ArrowDown'
        const count = filteredOptions.length
        let index = highlightedIndex
        if (index < 0 && !forward) index = 0
        for (let i = 0; i < count; i++) {
          index = (index + (forward ? 1 : -1) + count) % count
          if (!filteredOptions[index].disabled) {
            setHighlightedIndex(index)
            return
          }
        }
        break
      }
      case 'Enter':
        if (
          highlightedIndex >= 0 &&
          filteredOptions[highlightedIndex] &&
          !filteredOptions[highlightedIndex].disabled
        ) {
          e.preventDefault()
          handleSelect(filteredOptions[highlightedIndex].value)
        } else if (allowCustomValue && searchValue.trim()) {
          e.preventDefault()
          handleSelect(searchValue.trim())
        } else {
          if (!onKeyDown) e.preventDefault()
          // No highlighted option, just close the dropdown and keep current value
          setOpen(false)
          setSearchValue('')
        }
        break
      case 'Escape':
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
        setSearchValue('')
        break
    }
  }

  // Scroll highlighted item into view
  React.useEffect(() => {
    if (highlightedIndex < 0 || !listRef.current) return
    const item = listRef.current.children[highlightedIndex] as HTMLElement
    item?.scrollIntoView({ block: 'nearest' })
  }, [highlightedIndex])

  const showDropdown =
    open &&
    !disabled &&
    (filteredOptions.length > 0 || (allowCustomValue && searchValue.trim()))

  return (
    <div ref={containerRef} className='relative'>
      <Input
        ref={inputRef}
        id={id}
        type='text'
        role='combobox'
        disabled={disabled}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-invalid={ariaInvalid}
        aria-expanded={!!showDropdown}
        aria-controls={
          showDropdown && filteredOptions.length > 0 ? listId : undefined
        }
        aria-activedescendant={
          showDropdown && highlightedIndex >= 0
            ? `${listId}-${highlightedIndex}`
            : undefined
        }
        aria-haspopup='listbox'
        aria-autocomplete='list'
        autoComplete='off'
        placeholder={placeholder}
        value={displayValue}
        onChange={(e) => {
          const nextValue = e.target.value
          setSearchValue(nextValue)
          setSearchChanged(true)
          if (allowCustomValue) {
            onValueChange(nextValue)
          }
          if (!open) setOpen(true)
        }}
        onPointerDown={() => {
          pointerFocusRef.current = true
          if (document.activeElement === inputRef.current && !open) {
            setSearchValue(allowCustomValue ? value : '')
            setSearchChanged(false)
            setOpen(true)
          }
        }}
        onFocus={() => {
          setSearchValue(allowCustomValue ? value : '')
          setSearchChanged(false)
          if (openOnFocus || pointerFocusRef.current) {
            setOpen(true)
          }
          pointerFocusRef.current = false
        }}
        onBlur={() => {
          setOpen(false)
          setSearchValue('')
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          handleKeyDown(event)
          if (!event.defaultPrevented) onKeyDown?.(event)
        }}
        className={cn('pr-9', className)}
      />
      <HugeiconsIcon
        icon={UnfoldMoreIcon}
        strokeWidth={2}
        aria-hidden
        className='text-muted-foreground pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2'
      />

      {showDropdown &&
        dropdown &&
        createPortal(
          <div
            ref={dropdownRef}
            data-side={dropdown.side}
            style={{
              position: 'fixed',
              top: dropdown.top,
              left: dropdown.left,
              width: dropdown.width,
              maxHeight: dropdown.maxHeight,
            }}
            className={cn(
              popupSurface,
              'z-100 overflow-y-auto overscroll-contain data-[side=top]:-translate-y-full',
              popupClassName
            )}
          >
            {filteredOptions.length > 0 ? (
              <ul
                ref={listRef}
                id={listId}
                role='listbox'
                className={cn(popupList, 'p-1')}
              >
                {filteredOptions.map((option, index) => (
                  <li
                    key={option.value}
                    id={`${listId}-${index}`}
                    role='option'
                    aria-selected={value === option.value}
                    aria-disabled={option.disabled || undefined}
                    data-disabled={option.disabled || undefined}
                    data-highlighted={index === highlightedIndex || undefined}
                    className={cn(
                      popupItem,
                      popupChoice,
                      'aria-selected:font-medium'
                    )}
                    onMouseEnter={() => {
                      if (!option.disabled) setHighlightedIndex(index)
                    }}
                    onMouseDown={(e) => {
                      e.preventDefault() // Prevent blur
                      if (!option.disabled) handleSelect(option.value)
                    }}
                  >
                    {option.icon && <span aria-hidden>{option.icon}</span>}
                    <span className='min-w-0 wrap-anywhere'>
                      {option.label}
                    </span>
                    {value === option.value && (
                      <HugeiconsIcon
                        icon={Tick02Icon}
                        className='absolute right-2 size-4'
                        strokeWidth={2}
                        aria-hidden
                      />
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <div className='px-2 py-6 text-center text-sm wrap-anywhere'>
                {t(emptyText)}
                {allowCustomValue && searchValue.trim() && (
                  <div className='text-muted-foreground mt-1 text-xs'>
                    {t('Press Enter to use "{{value}}"', {
                      value: searchValue.trim(),
                    })}
                  </div>
                )}
              </div>
            )}
          </div>,
          dropdown.container
        )}
    </div>
  )
}
