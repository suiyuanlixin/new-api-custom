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
import { Moon, Sun } from 'lucide-react'
import { useRef } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useTheme } from '@/context/theme-provider'

export function ThemeSwitch() {
  const { t } = useTranslation()
  const { theme, resolvedTheme, setTheme } = useTheme()
  const trigger = useRef<HTMLButtonElement>(null)
  const changeTheme = (value: typeof theme) => {
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    const dark = value === 'dark' || (value === 'system' && systemDark)
    if (
      !trigger.current ||
      dark === (resolvedTheme === 'dark') ||
      !document.startViewTransition ||
      document.documentElement.hasAttribute('data-theme-reveal') ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setTheme(value)
      return
    }

    // Scope the reveal to a deliberate theme switch, never a system theme change.
    const { left, top, width, height } = trigger.current.getBoundingClientRect()
    const root = document.documentElement
    root.style.setProperty(
      '--theme-origin',
      `${left + width / 2}px ${top + height / 2}px`
    )
    root.dataset.themeReveal = ''
    const transition = document.startViewTransition(() => {
      flushSync(() => setTheme(value))
    })
    // The browser can skip an animation on interruption. The theme change still applies.
    const cleanUp = () => {
      delete root.dataset.themeReveal
      root.style.removeProperty('--theme-origin')
    }
    void transition.finished.then(cleanUp, cleanUp)
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          <Button
            ref={trigger}
            variant='ghost'
            size='icon-lg'
            className='relative'
          />
        }
      >
        <Sun
          aria-hidden
          className='size-4.5 scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90'
        />
        <Moon
          aria-hidden
          className='absolute size-4.5 scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0'
        />
        <span className='sr-only'>{t('Toggle theme')}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' sideOffset={8} className='w-40'>
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value) => {
            if (value === 'light' || value === 'dark' || value === 'system') {
              changeTheme(value)
            }
          }}
        >
          <DropdownMenuRadioItem value='light' closeOnClick>
            {t('Light')}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value='dark' closeOnClick>
            {t('Dark')}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value='system' closeOnClick>
            {t('System')}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
