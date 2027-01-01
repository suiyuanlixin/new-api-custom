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
import { useQueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import {
  Plus,
  MoreHorizontal,
  Settings2,
  Trash2,
  Tags,
  TestTube,
  DollarSign,
  ListChecks,
  RefreshCw,
  ArrowUpFromLine,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { NodeSyncIndicator } from '@/features/system-info/components/node-sync-indicator'
import { useMediaQuery } from '@/hooks'
import {
  ADMIN_PERMISSION_ACTIONS,
  ADMIN_PERMISSION_RESOURCES,
  hasPermission,
} from '@/lib/admin-permissions'
import { useAuthStore } from '@/stores/auth-store'

import {
  handleDeleteAllDisabled,
  handleFixAbilities,
  handleTestAllChannels,
  handleUpdateAllBalances,
} from '../lib'
import type { ChannelSortBy } from '../types'
import {
  ChannelModeButton,
  ChannelSortControl,
} from './channel-priority-controls'
import { useChannels } from './channels-provider'

const route = getRouteApi('/_authenticated/channels/')

export function ChannelsPrimaryButtons() {
  const { t } = useTranslation()
  const navigate = route.useNavigate()
  const isMobile = useMediaQuery('(max-width: 640px)')
  const {
    openEditor,
    enableTagMode,
    setEnableTagMode,
    sorting,
    setSorting,
    batchMode,
    setBatchMode,
    setPriorityActionContainer,
    upstream,
  } = useChannels()
  const queryClient = useQueryClient()
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [showConsistencyDialog, setShowConsistencyDialog] = useState(false)
  const [isRepairingConsistency, setIsRepairingConsistency] = useState(false)
  const currentUser = useAuthStore((s) => s.auth.user)
  const canEditSensitive = hasPermission(
    currentUser,
    ADMIN_PERMISSION_RESOURCES.CHANNEL,
    ADMIN_PERMISSION_ACTIONS.SENSITIVE_WRITE
  )

  const handleTagModeToggle = (checked: boolean) => {
    localStorage.setItem('enable-tag-mode', String(checked))
    setEnableTagMode(checked)
  }

  return (
    <>
      <div className='flex min-w-0 flex-wrap items-center justify-end gap-2'>
        <NodeSyncIndicator topics={['channels']} />
        {!isMobile && (
          <>
            <div
              data-slot='channel-modes'
              className='inline-flex shrink-0 items-center gap-2'
            >
              <div
                ref={setPriorityActionContainer}
                className='flex items-center empty:hidden'
              />
              <ChannelModeButton
                icon={ListChecks}
                label={t('Batch Operations')}
                active={batchMode}
                onClick={() => setBatchMode(!batchMode)}
              />
              <ChannelModeButton
                icon={Tags}
                label={t('Tag Mode')}
                active={enableTagMode}
                onClick={() => handleTagModeToggle(!enableTagMode)}
              />
            </div>
            <ChannelSortControl
              field={(sorting[0]?.id ?? 'priority') as ChannelSortBy}
              desc={sorting[0]?.desc ?? true}
              onChange={(field, desc) => {
                setSorting([{ id: field, desc }])
                void navigate({
                  search: (previous) => ({ ...previous, page: 1 }),
                  replace: true,
                })
              }}
            />
          </>
        )}

        <div
          data-slot='channel-actions'
          className='inline-flex shrink-0 items-center gap-2'
        >
          {/* Create Channel */}
          <Tooltip>
            <TooltipTrigger render={<span className='inline-flex' />}>
              <Button
                onClick={() => {
                  if (!canEditSensitive) return
                  openEditor()
                }}
                data-channel-create=''
                className='max-[360px]:size-11 max-[360px]:px-0'
                disabled={!canEditSensitive}
              >
                <Plus className='h-4 w-4' />
                <span className='hidden @4xl/content:inline'>
                  {t('Create Channel')}
                </span>
                <span className='max-[360px]:sr-only @4xl/content:hidden'>
                  {t('Create')}
                </span>
              </Button>
            </TooltipTrigger>
            {!canEditSensitive && (
              <TooltipContent>
                {t('No permission to perform this action')}
              </TooltipContent>
            )}
          </Tooltip>

          {/* More Actions */}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant='outline'
                  size='icon-lg'
                  className='max-md:size-11'
                />
              }
              aria-label={t('More actions')}
            >
              <MoreHorizontal className='size-4' aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-56'>
              {isMobile && (
                <>
                  <DropdownMenuCheckboxItem
                    checked={batchMode}
                    onCheckedChange={setBatchMode}
                  >
                    <ListChecks className='size-4' />
                    {t('Batch Operations')}
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuCheckboxItem
                    checked={enableTagMode}
                    onCheckedChange={handleTagModeToggle}
                  >
                    <Tags className='size-4' />
                    {t('Tag Mode')}
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuSeparator />
                </>
              )}

              <DropdownMenuItem
                onClick={() => {
                  handleTestAllChannels(queryClient)
                }}
              >
                {t('Test All Channels')}
                <DropdownMenuShortcut>
                  <TestTube className='h-4 w-4' />
                </DropdownMenuShortcut>
              </DropdownMenuItem>

              <DropdownMenuItem
                onClick={() => {
                  handleUpdateAllBalances(queryClient)
                }}
              >
                {t('Update All Balances')}
                <DropdownMenuShortcut>
                  <DollarSign className='h-4 w-4' />
                </DropdownMenuShortcut>
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                onClick={() => upstream.detectAllUpdates()}
                disabled={upstream.detectAllLoading}
              >
                {t('Detect All Upstream Updates')}
                <DropdownMenuShortcut>
                  <RefreshCw className='h-4 w-4' />
                </DropdownMenuShortcut>
              </DropdownMenuItem>

              <DropdownMenuItem
                onClick={() => upstream.applyAllUpdates()}
                disabled={upstream.applyAllLoading}
              >
                {t('Apply All Upstream Updates')}
                <DropdownMenuShortcut>
                  <ArrowUpFromLine className='h-4 w-4' />
                </DropdownMenuShortcut>
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                onSelect={(e) => {
                  e.preventDefault()
                  setShowConsistencyDialog(true)
                }}
              >
                {t('Repair Channel Consistency')}
                <DropdownMenuShortcut>
                  <Settings2 className='h-4 w-4' />
                </DropdownMenuShortcut>
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                onSelect={(e) => {
                  e.preventDefault()
                  if (!canEditSensitive) return
                  setShowDeleteDialog(true)
                }}
                disabled={!canEditSensitive}
                className='text-destructive focus:text-destructive'
              >
                {t('Delete All Disabled')}
                <DropdownMenuShortcut>
                  <Trash2 className='h-4 w-4' />
                </DropdownMenuShortcut>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <ConfirmDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        title={t('Delete All Disabled Channels?')}
        desc={t(
          'This will permanently delete all manually and automatically disabled channels. This action cannot be undone.'
        )}
        destructive
        handleConfirm={() => {
          if (!canEditSensitive) return
          handleDeleteAllDisabled(queryClient, (_count) => {
            // eslint-disable-next-line no-console
            console.log(`Deleted ${_count} channels`)
          })
          setShowDeleteDialog(false)
        }}
      />

      <ConfirmDialog
        open={showConsistencyDialog}
        onOpenChange={setShowConsistencyDialog}
        title={t('Repair channel consistency?')}
        desc={t(
          'This will rebuild the channel routing index from every channel configuration, including supported models, groups, priorities, and weights. Routing may be briefly incomplete while the rebuild is running. Continue?'
        )}
        confirmText={t('Repair')}
        isLoading={isRepairingConsistency}
        handleConfirm={async () => {
          setIsRepairingConsistency(true)
          try {
            await handleFixAbilities(queryClient, (_result) => {
              // eslint-disable-next-line no-console
              console.log('Repair channel consistency result:', _result)
            })
            setShowConsistencyDialog(false)
          } finally {
            setIsRepairingConsistency(false)
          }
        }}
      />
    </>
  )
}
