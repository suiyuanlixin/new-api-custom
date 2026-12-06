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

import { StatusBadge } from '@/components/status-badge'

import { getMonitorStatus } from './status'

// No hint while loading or disabled; a missing monitor is distinct from a monitor
// that exists but has no current heartbeat.
export type GroupProbeValue = number | 'unmonitored'

export function GroupProbeStatus({
  value,
  id,
}: {
  value?: GroupProbeValue
  id?: string
}) {
  const { t } = useTranslation()
  if (value === undefined) return null
  const status = value === 'unmonitored' ? undefined : getMonitorStatus(value)
  return (
    <StatusBadge
      id={id}
      type='text'
      className='text-xs'
      copyable={false}
      label={status ? t(status.labelKey) : t('Not monitored')}
      variant={status?.variant ?? 'neutral'}
    />
  )
}
