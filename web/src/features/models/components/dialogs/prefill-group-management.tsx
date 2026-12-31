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
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { useSearchPage } from '@/hooks/use-editor-page'
import { requireServerSuccess } from '@/lib/server-error-message'

import { getPrefillGroups } from '../../api'
import { prefillGroupsQueryKeys } from '../../lib'
import { PrefillGroupFormDrawer } from '../drawers/prefill-group-form-drawer'
import { useModels } from '../models-provider'
import { PrefillGroupManagementDialog } from './prefill-group-management-dialog'

export function PrefillGroupManagement() {
  const { t } = useTranslation()
  const { record, setOpen } = useModels()
  const { openPage, closePage } = useSearchPage('record')
  const editing = typeof record === 'number'
  const query = useQuery({
    queryKey: prefillGroupsQueryKeys.list(),
    queryFn: async () => requireServerSuccess(await getPrefillGroups()),
    enabled: editing,
    staleTime: 5000,
  })
  const currentGroup = editing
    ? query.data?.data?.find((item) => item.id === record)
    : null

  if (editing && !currentGroup) {
    return (
      <Dialog
        page
        open
        title={t('Edit Prefill Group')}
        onOpenChange={(v) => !v && closePage()}
      >
        {query.isPending ? (
          <LoadingState />
        ) : (
          <ErrorState
            title={t('Failed to load')}
            onRetry={() => void query.refetch()}
          />
        )}
      </Dialog>
    )
  }
  if (record != null) {
    return (
      <PrefillGroupFormDrawer
        key={record}
        open
        onClose={() => closePage()}
        onSaved={() => closePage({ ignoreBlocker: true })}
        currentGroup={currentGroup ?? null}
      />
    )
  }
  return (
    <PrefillGroupManagementDialog
      open
      onOpenChange={(v) => !v && setOpen(null)}
      onCreateGroup={() => openPage({ record: 'new' })}
      onEditGroup={(group) => openPage({ record: group.id })}
    />
  )
}
