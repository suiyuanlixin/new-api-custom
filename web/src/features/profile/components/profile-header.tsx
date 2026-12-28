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

import { AccountStats } from '@/components/account-stats'
import { Card, CardContent } from '@/components/ui/card'
import { formatCompactNumber } from '@/lib/format'

import type { UserProfile } from '../types'

// ============================================================================
// Profile Header Component
// ============================================================================

interface ProfileHeaderProps {
  profile: UserProfile | null
  loading: boolean
}

export function ProfileHeader({ profile, loading }: ProfileHeaderProps) {
  if (!loading && !profile) return null
  return (
    <Card data-card-hover='false' className='gap-0 py-0'>
      {profile?.email && (
        <CardContent className='text-muted-foreground truncate px-4 pt-4 text-sm md:px-5'>
          {profile.email}
        </CardContent>
      )}
      <AccountStats
        user={profile}
        requests={formatCompactNumber(profile?.request_count)}
        loading={loading}
      />
    </Card>
  )
}
