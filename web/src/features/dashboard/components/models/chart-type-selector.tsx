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
import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

interface ChartTypeSelectorProps<T extends string> {
  label: string
  options: readonly { value: T; labelKey: string }[]
  icons?: Record<T, LucideIcon>
  value: T
  onChange: (value: T) => void
}

export function ChartTypeSelector<T extends string>(
  props: ChartTypeSelectorProps<T>
) {
  const { t } = useTranslation()
  return (
    <ToggleGroup
      aria-label={props.label}
      value={[props.value]}
      onValueChange={([value]) => {
        const choice = props.options.find((option) => option.value === value)
        if (choice) props.onChange(choice.value)
      }}
      spacing={1}
      className='bg-muted rounded-control max-w-full overflow-x-auto p-1'
    >
      {props.options.map((item) => {
        const Icon: LucideIcon | undefined = props.icons?.[item.value]
        return (
          <ToggleGroupItem
            key={item.value}
            value={item.value}
            className='text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground h-7 rounded-md text-xs aria-pressed:shadow-xs'
          >
            {Icon && <Icon aria-hidden='true' className='size-3.5' />}
            {t(item.labelKey)}
          </ToggleGroupItem>
        )
      })}
    </ToggleGroup>
  )
}
