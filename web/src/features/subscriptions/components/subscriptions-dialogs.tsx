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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'

import type { PlanRecord } from '../types'
import { ResetSubscriptionsDialog } from './dialogs/reset-subscriptions-dialog'
import { ToggleStatusDialog } from './dialogs/toggle-status-dialog'
import { SubscriptionsMutateDrawer } from './subscriptions-mutate-drawer'
import { useSubscriptions } from './subscriptions-provider'

function PlanEditor({ plan, close }: { plan?: PlanRecord; close: () => void }) {
  // Background refreshes must not reset a draft that is already open.
  const [initial] = useState(plan)
  return (
    <SubscriptionsMutateDrawer
      open
      currentRow={initial}
      onOpenChange={(next) => !next && close()}
    />
  )
}

export function SubscriptionsDialogs() {
  const { t } = useTranslation()
  const {
    plans,
    checkingCompliance,
    complianceConfirmed,
    navigation: { editor, closeEditor },
  } = useSubscriptions()
  const plan =
    typeof editor === 'number'
      ? plans.data?.find((item) => item.plan.id === editor)
      : undefined
  const pending = checkingCompliance || (editor !== 'new' && plans.isPending)
  const allowed = complianceConfirmed && (editor === 'new' || plan)
  let problem = plans.isError ? t('Failed to load') : t('Not found')
  if (!complianceConfirmed) {
    problem = t(
      'Subscription plan creation and changes are locked until the administrator confirms compliance terms in Payment Gateway settings.'
    )
  }

  return (
    <>
      {editor !== undefined &&
        (allowed ? (
          <PlanEditor key={editor} plan={plan} close={closeEditor} />
        ) : (
          <Dialog
            page
            open
            title={t('Subscription Management')}
            onOpenChange={(next) => !next && closeEditor()}
          >
            {pending ? (
              <LoadingState />
            ) : (
              <ErrorState
                title={problem}
                onRetry={plans.isError ? () => void plans.refetch() : undefined}
              />
            )}
          </Dialog>
        ))}
      <ToggleStatusDialog />
      <ResetSubscriptionsDialog />
    </>
  )
}
