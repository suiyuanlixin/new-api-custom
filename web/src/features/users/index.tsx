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
import { getRouteApi } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { UserSubscriptionsDialog } from '@/features/subscriptions/components/dialogs/user-subscriptions-dialog'
import { TeamPricing } from '@/features/teams/pricing'
import { useEditorPage, useSearchPage } from '@/hooks/use-editor-page'
import { useAuthStore } from '@/stores/auth-store'

import { UserBindingDialog } from './components/dialogs/user-binding-dialog'
import { ManagedUserPage } from './components/managed-user-page'
import { UsersDeleteDialog } from './components/users-delete-dialog'
import { UsersMutateDrawer } from './components/users-mutate-drawer'
import { UsersPrimaryButtons } from './components/users-primary-buttons'
import { UsersProvider, useUsers } from './components/users-provider'
import { UsersTable } from './components/users-table'

const route = getRouteApi('/_authenticated/users/')

function UserManagementPage() {
  const { t } = useTranslation()
  const { panel, userId } = route.useSearch()
  const { closePage } = useSearchPage('panel', 'userId', 'editor')
  const { triggerRefresh } = useUsers()
  if (!panel || !userId) return null
  const onOpenChange = (open: boolean) => {
    if (!open) closePage()
  }
  if (panel === 'bindings') {
    return (
      <UserBindingDialog
        open
        userId={userId}
        onOpenChange={onOpenChange}
        onUnbindSuccess={triggerRefresh}
      />
    )
  }
  return (
    <ManagedUserPage
      userId={userId}
      title={t('Manage Subscriptions')}
      onOpenChange={onOpenChange}
    >
      {(user) => (
        <UserSubscriptionsDialog
          open
          user={{ id: user.id, username: user.username }}
          onOpenChange={onOpenChange}
          onSuccess={triggerRefresh}
        />
      )}
    </ManagedUserPage>
  )
}

export function Users() {
  const { t } = useTranslation()
  const { editor, openEditor, closeEditor } = useEditorPage()
  const { openPage } = useSearchPage('panel', 'userId', 'editor')
  const viewerId = useAuthStore((s) => s.auth.user?.id)

  return (
    <UsersProvider
      key={viewerId}
      openEditor={openEditor}
      openManagement={(panel, userId) => openPage({ panel, userId })}
    >
      <SectionPageLayout>
        <SectionPageLayout.Title>{t('Users')}</SectionPageLayout.Title>
        <SectionPageLayout.Actions>
          <TeamPricing />
          <UsersPrimaryButtons />
        </SectionPageLayout.Actions>
        <SectionPageLayout.Content>
          <UsersTable />
        </SectionPageLayout.Content>
      </SectionPageLayout>

      {editor !== undefined ? (
        <UsersMutateDrawer
          key={editor}
          open
          userId={editor === 'new' ? undefined : editor}
          onOpenChange={(next) => !next && closeEditor()}
        />
      ) : (
        <UserManagementPage />
      )}
      <UsersDeleteDialog />
    </UsersProvider>
  )
}
