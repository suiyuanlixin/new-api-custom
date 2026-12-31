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
import { requireServerSuccess } from '@/lib/server-error-message'

import { getModel, getVendor, searchModels } from '../api'
import { modelsQueryKeys, vendorsQueryKeys } from '../lib'
import { DescriptionDialog } from './dialogs/description-dialog'
import { MissingModelsDialog } from './dialogs/missing-models-dialog'
import { ModelSquareOrderDialog } from './dialogs/model-square-order-dialog'
import { PrefillGroupManagement } from './dialogs/prefill-group-management'
import { PriceSyncDialog } from './dialogs/price-sync-dialog'
import { SyncWizardDialog } from './dialogs/sync-wizard-dialog'
import { VendorMutateDialog } from './dialogs/vendor-mutate-dialog'
import { ModelMutateDrawer } from './drawers/model-mutate-drawer'
import { useModels } from './models-provider'

export function ModelsDialogs() {
  const { t } = useTranslation()
  const {
    open,
    setOpen,
    closeApproved,
    currentRow,
    currentVendor,
    record,
    routed,
  } = useModels()
  const modelPage =
    open === 'price-model' || open === 'update-model' || open === 'description'
  const vendorPage = open === 'update-vendor'
  const numericId = typeof record === 'number' ? record : undefined
  const name =
    typeof record === 'string' && record.startsWith('name:')
      ? record.slice(5)
      : undefined

  // A direct link has no table row. Resolve its exact target before exposing
  // any editor so a stale or missing ID cannot become an accidental create.
  const model = useQuery({
    queryKey: numericId
      ? modelsQueryKeys.detail(numericId)
      : ['models', 'by-name', name],
    enabled: modelPage && !currentRow,
    queryFn: async ({ signal }) => {
      if (numericId) {
        const { data } = requireServerSuccess(await getModel(numericId))
        if (data?.id === numericId) return data
      } else if (name) {
        // Search is substring-based. A channel-only name may follow many
        // metadata records, including non-exact match rules for that name.
        for (let page = 1; !signal.aborted; page++) {
          const { data } = requireServerSuccess(
            await searchModels({
              keyword: name,
              include_channel_models: true,
              p: page,
              page_size: 100,
            })
          )
          if (!data?.items.length) break
          const match = data.items.find(
            (item) => item.model_name === name && item.name_rule === 0
          )
          if (match) return match
          if (page * (data.page_size || 100) >= data.total) break
        }
      }
      throw new Error(t('Failed to load model'))
    },
  })
  const vendor = useQuery({
    queryKey: vendorsQueryKeys.detail(numericId ?? 0),
    enabled: vendorPage && !currentVendor,
    queryFn: async () => {
      if (!numericId) throw new Error(t('Select a saved vendor.'))
      const { data } = requireServerSuccess(await getVendor(numericId))
      if (data?.id !== numericId) throw new Error(t('Failed to load vendor'))
      return data
    },
  })
  const row = modelPage ? (currentRow ?? model.data) : null
  const selectedVendor = vendorPage ? (currentVendor ?? vendor.data) : null
  if ((vendorPage && !selectedVendor) || (modelPage && !row)) {
    const query = vendorPage ? vendor : model
    return (
      <Dialog
        page
        open
        onOpenChange={(v) => !v && setOpen(null)}
        title={vendorPage ? t('Vendor management') : t('Model management')}
      >
        {query.isError ? (
          <ErrorState
            description={query.error.message}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <LoadingState />
        )}
      </Dialog>
    )
  }

  return (
    <>
      <PriceSyncDialog
        open={open === 'price-sync'}
        onOpenChange={(value) => !value && setOpen(null)}
      />
      {/* Model Create/Update Drawer */}
      <ModelMutateDrawer
        routed={routed}
        initialName={open === 'create-model' ? name : undefined}
        open={
          open === 'create-model' ||
          open === 'update-model' ||
          open === 'price-model'
        }
        initialSection={open === 'price-model' ? 'pricing' : 'metadata'}
        onOpenChange={(v) => !v && closeApproved()}
        currentRow={row}
      />

      {/* Vendor Create/Update Dialog */}
      <VendorMutateDialog
        routed={routed}
        key={`${open}-${selectedVendor?.id ?? 'new'}`}
        open={open === 'create-vendor' || open === 'update-vendor'}
        onOpenChange={(v) => !v && closeApproved()}
        currentVendor={selectedVendor}
      />

      {/* Missing Models Dialog */}
      <MissingModelsDialog
        open={open === 'missing-models'}
        onOpenChange={(v) => !v && setOpen(null)}
      />

      {/* Sync Wizard Dialog */}
      <SyncWizardDialog
        open={open === 'sync-wizard'}
        onOpenChange={(v) => !v && setOpen(null)}
      />

      <ModelSquareOrderDialog
        open={open === 'model-square-order'}
        onOpenChange={(v) => !v && setOpen(null)}
      />

      {/* Prefill Groups Management */}
      {open === 'prefill-groups' && <PrefillGroupManagement />}

      {/* Description Dialog */}
      <DescriptionDialog
        open={open === 'description'}
        onOpenChange={(v) => !v && setOpen(null)}
        modelName={row?.model_name || ''}
        description={row?.description || ''}
      />
    </>
  )
}
