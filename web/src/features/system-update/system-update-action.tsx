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
import { ArrowUp01Icon, RefreshIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

import { SystemUpdateDialog } from './system-update-dialog'
import { useSystemUpdate } from './use-system-update'

export function SystemUpdateAction() {
  const isAdmin = useAuthStore(
    (state) => (state.auth.user?.role ?? 0) >= ROLE.ADMIN
  )
  if (!isAdmin) return null
  return <AdminSystemUpdateAction />
}

function AdminSystemUpdateAction() {
  const { t } = useTranslation()
  const update = useSystemUpdate()
  const [open, setOpen] = useState(false)
  const label = update.shouldNotify
    ? t('Update available')
    : t('Check for updates')
  let description = label
  if (update.shouldNotify) {
    description = t('New version available: {{version}}', {
      version: update.release?.tag_name,
    })
  } else if (update.snapshot?.error) {
    description = t('Failed to check for updates')
  }

  return (
    <SystemUpdateDialog
      open={open}
      onOpenChange={setOpen}
      update={update}
      trigger={
        <Button
          type='button'
          variant={update.shouldNotify ? 'outline' : 'ghost'}
          aria-label={description}
          title={description}
          aria-busy={update.checking}
          className={
            update.shouldNotify
              ? 'border-primary/40 bg-primary/10 text-primary'
              : undefined
          }
        >
          {update.checking ? (
            <Spinner data-icon='inline-start' aria-hidden='true' />
          ) : (
            <HugeiconsIcon
              icon={update.shouldNotify ? ArrowUp01Icon : RefreshIcon}
              data-icon='inline-start'
              aria-hidden='true'
            />
          )}
          <span>{label}</span>
          <span className='sr-only' role='status' aria-live='polite'>
            {update.shouldNotify ? description : ''}
          </span>
        </Button>
      }
    />
  )
}
