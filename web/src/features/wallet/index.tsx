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
import { useState, useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { PersonalTeamTransfers } from '@/features/teams/personal-transfers'
import { getSelf } from '@/lib/api'
import { useControllableState } from '@/lib/use-controllable-state'
import { useAuthStore } from '@/stores/auth-store'

import { BillingHistoryDialog } from './components/dialogs/billing-history-dialog'
import { SubscriptionPlansCard } from './components/subscription-plans-card'
import { WalletStatsCard } from './components/wallet-stats-card'
import { RechargePanel } from './recharge-panel'
import type { UserWalletData } from './types'

interface WalletProps {
  showHistory?: boolean
  onHistoryChange?: (open: boolean) => void
}

export function Wallet(props: WalletProps) {
  const { t } = useTranslation()
  const userId = useAuthStore((s) => s.auth.user?.id)
  const {
    data: user = null,
    isFetching: userLoading,
    refetch: fetchUser,
  } = useQuery({
    queryKey: ['wallet', 'self', userId],
    queryFn: async () => {
      const response = await getSelf()
      return response.success && response.data
        ? (response.data as UserWalletData)
        : null
    },
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const [billingDialogOpen, setBillingDialogOpen] = useControllableState({
    prop: props.showHistory,
    defaultProp: false,
    onChange: props.onHistoryChange,
  })
  const [showSubscriptionPanel, setShowSubscriptionPanel] = useState(false)

  const handleSubscriptionAvailabilityChange = useCallback(
    (available: boolean) => {
      setShowSubscriptionPanel(available)
    },
    []
  )

  return (
    <>
      <SectionPageLayout>
        <SectionPageLayout.Title>{t('Wallet')}</SectionPageLayout.Title>
        <SectionPageLayout.Content>
          <div className='flex w-full min-w-0 flex-col gap-4'>
            <WalletStatsCard user={user} loading={userLoading} />

            <div
              className={
                showSubscriptionPanel
                  ? 'grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(360px,0.95fr)] xl:items-start'
                  : 'grid gap-4'
              }
            >
              <RechargePanel
                onRefresh={fetchUser}
                onOpenBilling={() => setBillingDialogOpen(true)}
              >
                {(topupInfo) => (
                  <SubscriptionPlansCard
                    topupInfo={topupInfo}
                    onAvailabilityChange={handleSubscriptionAvailabilityChange}
                    userQuota={user?.quota}
                    onPurchaseSuccess={async () => {
                      await fetchUser()
                    }}
                  />
                )}
              </RechargePanel>
            </div>

            <PersonalTeamTransfers />
          </div>
        </SectionPageLayout.Content>
      </SectionPageLayout>

      <BillingHistoryDialog
        open={billingDialogOpen}
        onOpenChange={setBillingDialogOpen}
      />
    </>
  )
}
