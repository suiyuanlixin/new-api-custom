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

import { getMonitorStatus } from './status'

export function GroupProbes({
  groups,
  data,
  loading,
}: {
  groups: string[]
  data?: Record<string, Record<string, number>>
  loading: boolean
}) {
  const { t } = useTranslation()
  if (!groups.length) return null
  return (
    <details className='text-muted-foreground text-sm'>
      <summary className='cursor-pointer'>{t('Model status by group')}</summary>
      {loading && <p>{t('Loading...')}</p>}
      {!loading && !data && <p>{t('Unknown')}</p>}
      {!loading &&
        data &&
        groups.map((group) => {
          const models = Object.entries(data[group] ?? {})
          return (
            <div key={group} className='mt-2'>
              <strong>{group}</strong>
              {models.length ? (
                <ul>
                  {models.map(([model, state]) => (
                    <li key={model}>
                      {model} · {t(getMonitorStatus(state).labelKey)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{t('Not monitored')}</p>
              )}
            </div>
          )
        })}
    </details>
  )
}
