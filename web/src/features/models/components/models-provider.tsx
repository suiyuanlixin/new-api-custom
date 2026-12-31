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
/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState } from 'react'

import type { ModelWorkspace, ModelPanel } from '../lib/workspace'
import type {
  Model,
  ModelTabCategory,
  Vendor,
  SyncLocale,
  SyncSource,
} from '../types'

// ============================================================================
// Types
// ============================================================================

type Target = Model | Vendor | string | number
type WorkspaceNavigation = {
  search: ModelWorkspace
  openPage: (page: ModelWorkspace) => void
  closePage: (options?: { ignoreBlocker?: boolean }) => void
}

type ModelsContextType = {
  open: ModelPanel | null
  setOpen: (open: ModelPanel | null, target?: Target) => void
  closeApproved: () => void
  routed: boolean
  record?: ModelWorkspace['record']
  currentRow: Model | null
  currentVendor: Vendor | null
  selectedVendor: string | null
  setSelectedVendor: (vendor: string | null) => void
  syncWizardOptions: { locale: SyncLocale; source: SyncSource }
  setSyncWizardOptions: React.Dispatch<
    React.SetStateAction<{ locale: SyncLocale; source: SyncSource }>
  >
  tabCategory: ModelTabCategory
  setTabCategory: (category: ModelTabCategory) => void
}

// ============================================================================
// Context
// ============================================================================

const ModelsContext = createContext<ModelsContextType | undefined>(undefined)

// ============================================================================
// Provider
// ============================================================================

export function ModelsProvider({
  children,
  navigation,
}: {
  children: React.ReactNode
  navigation?: WorkspaceNavigation
}) {
  const [local, setLocal] = useState<ModelWorkspace>({})
  const [target, setTarget] = useState<Model | Vendor | null>(null)
  const [selectedVendor, setSelectedVendor] = useState<string | null>(null)
  const { panel: open = null, record } = navigation?.search ?? local
  const currentRow =
    target &&
    'model_name' in target &&
    (target.id || `name:${target.model_name}`) === record
      ? target
      : null
  const currentVendor =
    target && 'name' in target && target.id === record ? target : null
  const setOpen = (panel: ModelPanel | null, next?: Target) => {
    if (!panel) {
      if (navigation) navigation.closePage()
      else setLocal({})
      return
    }
    const item = typeof next === 'object' ? next : null
    setTarget(item)
    const record =
      typeof next === 'object'
        ? next.id ||
          ('model_name' in next ? `name:${next.model_name}` : undefined)
        : next
    const page = { panel, record }
    if (navigation) navigation.openPage(page)
    else setLocal(page)
  }
  const [syncWizardOptions, setSyncWizardOptions] = useState<{
    locale: SyncLocale
    source: SyncSource
  }>({
    locale: 'zh',
    source: 'official',
  })
  const [tabCategory, setTabCategory] = useState<ModelTabCategory>('metadata')

  return (
    <ModelsContext.Provider
      value={{
        open,
        setOpen,
        currentRow,
        closeApproved: () =>
          navigation
            ? navigation.closePage({ ignoreBlocker: true })
            : setLocal({}),
        record,
        routed: Boolean(navigation),
        currentVendor,
        selectedVendor,
        setSelectedVendor,
        syncWizardOptions,
        setSyncWizardOptions,
        tabCategory,
        setTabCategory,
      }}
    >
      {children}
    </ModelsContext.Provider>
  )
}

// ============================================================================
// Hook
// ============================================================================

export function useModels() {
  const context = useContext(ModelsContext)
  if (!context) {
    throw new Error('useModels must be used within ModelsProvider')
  }
  return context
}
