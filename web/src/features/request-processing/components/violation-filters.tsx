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

import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export type ViolationFilters = {
  user_id: string
  group: string
  banned: string
}

type ViolationFiltersProps = {
  groups: string[]
  groupsLoading: boolean
  filters: ViolationFilters
  onChange: (filters: ViolationFilters) => void
  onApply: () => void
  isFetching: boolean
}

export function ViolationFiltersBar(props: ViolationFiltersProps) {
  const { t } = useTranslation()
  const bannedItems = [
    { value: 'all', label: t('All') },
    { value: 'true', label: t('Banned') },
    { value: 'false', label: t('Not banned') },
  ]

  return (
    <div className='flex flex-wrap items-end gap-2'>
      <Field className='w-48'>
        <FieldLabel htmlFor='violation-user-filter'>{t('User ID')}</FieldLabel>
        <Input
          id='violation-user-filter'
          inputMode='numeric'
          value={props.filters.user_id}
          onChange={(event) =>
            props.onChange({ ...props.filters, user_id: event.target.value })
          }
        />
      </Field>
      <Field className='w-48'>
        <FieldLabel htmlFor='violation-group-filter'>{t('Group')}</FieldLabel>
        <Select
          items={[
            { value: 'all', label: t('All groups') },
            ...props.groups.map((group) => ({ value: group, label: group })),
          ]}
          value={props.filters.group || 'all'}
          onValueChange={(group) =>
            props.onChange({
              ...props.filters,
              group: group === 'all' || group === null ? '' : group,
            })
          }
        >
          <SelectTrigger
            id='violation-group-filter'
            aria-label={t('Group')}
            disabled={props.groupsLoading}
          >
            <SelectValue placeholder={t('All groups')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>{t('All groups')}</SelectItem>
            {props.groups.map((group) => (
              <SelectItem key={group} value={group}>
                {group}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field className='w-40'>
        <FieldLabel htmlFor='violation-ban-filter'>
          {t('Ban status')}
        </FieldLabel>
        <Select
          items={bannedItems}
          value={props.filters.banned || 'all'}
          onValueChange={(banned) =>
            props.onChange({
              ...props.filters,
              banned: banned === 'all' || banned === null ? '' : banned,
            })
          }
        >
          <SelectTrigger id='violation-ban-filter' aria-label={t('Ban status')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {bannedItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Button onClick={props.onApply} disabled={props.isFetching}>
        {t('Apply filters')}
      </Button>
    </div>
  )
}
