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
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { TitledCard } from '@/components/ui/titled-card'
import { updateUserSettings } from '@/features/profile/api'
import { parseUserSettings } from '@/features/profile/lib/format'
import type { UserProfile } from '@/features/profile/types'
import { handleServerError } from '@/lib/handle-server-error'
import { requireServerSuccess } from '@/lib/server-error-message'

export function DataCollectionSetting(props: {
  profile: UserProfile | null
  onUpdate: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const saved =
    parseUserSettings(props.profile?.setting)?.allow_data_collection !== false
  const [allowed, setAllowed] = useState(saved)
  useEffect(() => setAllowed(saved), [saved, props.profile?.id])
  const update = useMutation({
    mutationFn: async (value: boolean) =>
      requireServerSuccess(
        await updateUserSettings({ allow_data_collection: value })
      ),
    onSuccess: (_result, value) => {
      setAllowed(value)
      toast.success(t('Settings updated successfully'))
      props.onUpdate()
    },
    onError: (error) =>
      handleServerError(error, t('Failed to update settings')),
  })

  return (
    <TitledCard
      title={t('Allow conversation data collection')}
      description={
        <span id={`${id}-description`}>
          {t(
            'Enabled by default. Allow this site to save your conversation requests and responses when collection is configured. Turn off to stop future collection; previously saved records are not deleted.'
          )}
        </span>
      }
      disableHoverEffect
    >
      <div className='flex items-center justify-between gap-4'>
        <Label htmlFor={id}>{t('Allow conversation data collection')}</Label>
        <Switch
          id={id}
          aria-describedby={`${id}-description`}
          checked={update.isPending ? update.variables : allowed}
          onCheckedChange={(value) => update.mutate(value)}
          disabled={!props.profile || update.isPending}
        />
      </div>
    </TitledCard>
  )
}
