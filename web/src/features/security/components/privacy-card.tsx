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
import { useMutation } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { TitledCard } from '@/components/ui/titled-card'
import { updateUserSettings } from '@/features/profile/api'
import { parseUserSettings } from '@/features/profile/lib/format'
import type { UserProfile } from '@/features/profile/types'
import { handleServerError } from '@/lib/handle-server-error'
import { createServerError } from '@/lib/server-error-message'

type PrivacyCardProps = {
  profile: UserProfile
  onUpdate: () => void
}

export function PrivacyCard(props: PrivacyCardProps) {
  const { t } = useTranslation()
  const savedRecordIpLog = Boolean(
    parseUserSettings(props.profile.setting).record_ip_log
  )
  const [recordIpLog, setRecordIpLog] = useState(savedRecordIpLog)
  const remoteCollection =
    parseUserSettings(props.profile.setting).allow_data_collection !== false
  const [savedCollection, setSavedCollection] = useState(remoteCollection)
  const [allowed, setAllowed] = useState(remoteCollection)
  useEffect(() => {
    setAllowed(remoteCollection)
    setSavedCollection(remoteCollection)
  }, [remoteCollection, props.profile.id])
  useEffect(() => {
    setRecordIpLog(savedRecordIpLog)
  }, [savedRecordIpLog, props.profile.id])

  const save = useMutation({
    mutationFn: async () => {
      const response = await updateUserSettings({
        record_ip_log: recordIpLog,
        allow_data_collection:
          allowed !== savedCollection ? allowed : undefined,
      })
      if (!response.success) {
        throw createServerError(response, t('Failed to update settings'))
      }
    },
    onSuccess: () => {
      setSavedCollection(allowed)
      toast.success(t('Settings updated successfully'))
      props.onUpdate()
    },
    onError: (error) =>
      handleServerError(error, t('Failed to update settings')),
  })

  return (
    <TitledCard title={t('Privacy')} disableHoverEffect>
      <div className='bg-muted rounded-tile flex items-center justify-between gap-4 p-3'>
        <div className='space-y-1'>
          <Label htmlFor='security-record-ip'>{t('Record IP Address')}</Label>
          <p className='text-muted-foreground text-sm'>
            {t('Log IP address for usage and error logs')}
          </p>
        </div>
        <Switch
          id='security-record-ip'
          checked={recordIpLog}
          onCheckedChange={setRecordIpLog}
          disabled={save.isPending}
        />
      </div>
      <div className='bg-muted rounded-tile mt-3 flex items-center justify-between gap-4 p-3'>
        <div className='space-y-1'>
          <Label htmlFor='security-data-collection'>
            {t('Allow conversation data collection')}
          </Label>
          <p
            id='security-data-collection-description'
            className='text-muted-foreground text-sm'
          >
            {t(
              'Enabled by default. Allow this site to save your conversation requests and responses when collection is configured. Turn off to stop future collection; previously saved records are not deleted.'
            )}
          </p>
        </div>
        <Switch
          id='security-data-collection'
          aria-describedby='security-data-collection-description'
          checked={allowed}
          onCheckedChange={setAllowed}
          disabled={save.isPending}
        />
      </div>
      <div className='mt-4 flex justify-end'>
        <Button
          type='button'
          onClick={() => save.mutate()}
          disabled={save.isPending}
        >
          {save.isPending && <Loader2 className='size-4 animate-spin' />}
          {save.isPending ? t('Saving...') : t('Save Settings')}
        </Button>
      </div>
    </TitledCard>
  )
}
