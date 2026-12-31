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
import { Plus, MoreHorizontal, List, AlertCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useCanEditModelPricing } from '@/features/model-pricing/api'
import { useMediaQuery } from '@/hooks'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

import type { ModelPanel } from '../lib/workspace'
import { useModels } from './models-provider'

export function ModelsPrimaryButtons() {
  const { t } = useTranslation()
  const { setOpen } = useModels()
  const canPrice = useCanEditModelPricing()
  const isMobile = useMediaQuery('(max-width: 640px)')
  // The order is a site setting, which only the root user can save.
  const isRoot = useAuthStore(
    (state) => state.auth.user?.role === ROLE.SUPER_ADMIN
  )

  const tools: { panel: ModelPanel; label: string }[] = [
    { panel: 'sync-wizard', label: t('Sync metadata') },
  ]
  if (canPrice) tools.push({ panel: 'price-sync', label: t('Sync pricing') })
  if (isRoot) {
    tools.push({
      panel: 'model-square-order',
      label: t('Recommendation settings'),
    })
  }

  return (
    <div className='flex flex-wrap items-center gap-2'>
      {!isMobile &&
        tools.map((tool) => (
          <Button
            key={tool.panel}
            variant='outline'
            onClick={() => setOpen(tool.panel)}
          >
            {tool.label}
          </Button>
        ))}
      {/* Create Model */}
      <Button
        onClick={() => setOpen('create-model')}
        className='max-sm:min-h-11'
      >
        <Plus className='h-4 w-4' />
        {t('Add Model')}
      </Button>

      {/* More Actions */}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant='outline'
              size='icon-lg'
              className='max-sm:size-11'
              aria-label={t('Open menu')}
            />
          }
        >
          <MoreHorizontal className='h-4 w-4' />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-56'>
          {isMobile && (
            <>
              {tools.map((tool) => (
                <DropdownMenuItem
                  key={tool.panel}
                  onClick={() => setOpen(tool.panel)}
                >
                  {tool.label}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem onClick={() => setOpen('missing-models')}>
            {t('Missing Models')}
            <DropdownMenuShortcut>
              <AlertCircle className='h-4 w-4' />
            </DropdownMenuShortcut>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem onClick={() => setOpen('prefill-groups')}>
            {t('Prefill Groups')}
            <DropdownMenuShortcut>
              <List className='h-4 w-4' />
            </DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
