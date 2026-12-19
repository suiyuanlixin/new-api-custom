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
import { useTranslation } from 'react-i18next'

import { GroupBadge } from '@/components/group-badge'
import { SectionPageLayout } from '@/components/layout'
import {
  CardStaggerContainer,
  CardStaggerItem,
} from '@/components/page-transition'
import { StatusBadge } from '@/components/status-badge'
import { Separator } from '@/components/ui/separator'
import { useStatus } from '@/hooks/use-status'
import { getRoleLabel } from '@/lib/roles'

import { CheckinCalendarCard } from './components/checkin-calendar-card'
import { LanguagePreferencesCard } from './components/language-preferences-card'
import { ProfileHeader } from './components/profile-header'
import { ProfileSettingsCard } from './components/profile-settings-card'
import { useProfile } from './hooks'
import { getDisplayName } from './lib'

export function Profile() {
  const { t } = useTranslation()
  const { profile, loading, refreshProfile } = useProfile()
  const { status } = useStatus()
  const group = profile?.group?.trim()

  const checkinEnabled = status?.checkin_enabled === true
  const turnstileEnabled = !!(
    status?.turnstile_check && status?.turnstile_site_key
  )
  const turnstileSiteKey = status?.turnstile_site_key || ''
  // Older cached status payloads lack these fields; the site default is on.
  const quotaRemindEnabled = status?.quota_remind_enabled !== false
  const quotaRemindThreshold = status?.quota_remind_threshold ?? 0

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>
        {profile ? getDisplayName(profile) : t('Profile')}
      </SectionPageLayout.Title>
      {profile && (
        <SectionPageLayout.Actions>
          <div
            role='group'
            aria-label={t('Profile')}
            className='text-muted-foreground flex min-w-0 items-center gap-2 text-sm sm:gap-3'
          >
            <span className='text-foreground shrink-0 font-medium'>
              {getRoleLabel(profile.role)}
            </span>
            {group && (
              <>
                <Separator
                  orientation='vertical'
                  className='bg-rule h-3.5 data-vertical:self-center'
                />
                <GroupBadge
                  type='text'
                  group={group}
                  label={`${t('Group')} ${group}`}
                  className='text-muted-foreground font-normal'
                />
              </>
            )}
            <Separator
              orientation='vertical'
              className='bg-rule h-3.5 data-vertical:self-center'
            />
            <StatusBadge
              type='text'
              label={`${t('User ID')} ${profile.id}`}
              copyText={String(profile.id)}
              className='hover:text-foreground h-7 shrink-0 flex-row-reverse gap-1.5 text-sm font-normal hover:bg-transparent'
            />
          </div>
        </SectionPageLayout.Actions>
      )}
      <SectionPageLayout.Content>
        <CardStaggerContainer className='flex w-full min-w-0 flex-col gap-4'>
          <CardStaggerItem>
            <ProfileHeader profile={profile} loading={loading} />
          </CardStaggerItem>

          <CardStaggerItem>
            <div className='grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(360px,0.46fr)] xl:items-start'>
              <div className='space-y-4'>
                <ProfileSettingsCard
                  profile={profile}
                  loading={loading}
                  onProfileUpdate={refreshProfile}
                  quotaRemindEnabled={quotaRemindEnabled}
                  quotaRemindThreshold={quotaRemindThreshold}
                />
              </div>

              <div className='space-y-4 xl:sticky xl:top-(--page-top)'>
                {checkinEnabled && (
                  <CheckinCalendarCard
                    checkinEnabled={checkinEnabled}
                    turnstileEnabled={turnstileEnabled}
                    turnstileSiteKey={turnstileSiteKey}
                  />
                )}
                <LanguagePreferencesCard
                  profile={profile}
                  onProfileUpdate={refreshProfile}
                />
              </div>
            </div>
          </CardStaggerItem>
        </CardStaggerContainer>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
