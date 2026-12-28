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

import { getGatewayFeatures } from '../constants'

interface GatewayCardProps {
  logo: string
  systemName: string
}

/**
 * Central gateway card with features grid
 */
export function GatewayCard({ logo, systemName }: GatewayCardProps) {
  const { t } = useTranslation()
  const features = getGatewayFeatures(t)

  return (
    <div className='bg-card rounded-hero shadow-panel min-w-0 p-5 sm:p-8'>
      {/* Gateway Header */}
      <div className='mb-8 flex items-center justify-center gap-3'>
        <img
          src={logo}
          alt={systemName}
          className='rounded-control size-12 shrink-0 object-cover'
        />
        <h3 className='text-foreground text-2xl font-bold wrap-anywhere'>
          {systemName}
        </h3>
      </div>

      {/* Features Grid */}
      <div className='grid grid-cols-2 gap-3'>
        {features.map((feature) => (
          <div
            key={feature}
            className='bg-muted rounded-tile flex min-w-0 items-center justify-center px-4 py-3.5 text-center text-sm font-medium wrap-anywhere'
          >
            {feature}
          </div>
        ))}
      </div>
    </div>
  )
}
