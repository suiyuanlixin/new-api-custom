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
import { Monitor, Sun, MoonStar } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useTheme } from '@/context/theme-provider'

export function ThemeQuickSwitcher() {
  const { t } = useTranslation()
  const { theme, setTheme } = useTheme()

  return (
    <div className='px-2 pt-1.5 pb-1'>
      <div className='flex w-full items-center justify-between gap-3'>
        <span
          id='theme-switcher-label'
          className='text-muted-foreground text-sm select-none'
        >
          {t('Theme')}
        </span>
        <div
          role='radiogroup'
          aria-labelledby='theme-switcher-label'
          className='border-rule inline-flex items-center gap-1 border-b'
        >
          <Button
            shape='flush'
            variant='choice'
            size='icon-sm'
            role='radio'
            aria-label={t('System')}
            aria-checked={theme === 'system'}
            onClick={() => setTheme('system')}
          >
            <Monitor className='size-4' />
          </Button>
          <Button
            shape='flush'
            variant='choice'
            size='icon-sm'
            role='radio'
            aria-label={t('Light')}
            aria-checked={theme === 'light'}
            onClick={() => setTheme('light')}
          >
            <Sun className='size-4' />
          </Button>
          <Button
            shape='flush'
            variant='choice'
            size='icon-sm'
            role='radio'
            aria-label={t('Dark')}
            aria-checked={theme === 'dark'}
            onClick={() => setTheme('dark')}
          >
            <MoonStar className='size-4' />
          </Button>
        </div>
      </div>
    </div>
  )
}
