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

For commercial licensing, please contact [REDACTED]
*/
import { useTranslation } from 'react-i18next'

/**
 * Decorative stand-in for the probe row on the @Auto option. Auto has no single
 * monitor: it routes across groups, so this shows a flow track instead of
 * status bars. It carries no status colours, no title and no accessible
 * description, and is one slab rather than cells, so it cannot be mistaken
 * for observed checks.
 */
export function AutoGroupFlowFiller() {
  const { t } = useTranslation()

  return (
    <span
      aria-hidden='true'
      data-auto-group-filler='true'
      className='flex h-4 w-full min-w-0 items-center justify-between gap-3 text-xs leading-4'
    >
      <span className='text-muted-foreground flex min-w-0 items-center gap-1.5 truncate'>
        <span className='bg-primary size-1.5 shrink-0 rounded-full' />
        <span className='truncate'>{t('Routes across groups')}</span>
      </span>
      <span className='auto-group-flow-track rounded-row relative h-2.5 w-20 shrink-0 overflow-hidden'>
        <span className='auto-group-flow-track-sheen bg-primary/60 rounded-row absolute inset-y-0 left-0 w-1/3' />
      </span>
    </span>
  )
}
