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
import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MultiSelect } from '@/components/multi-select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { searchUsers } from '@/features/users/api'
import { useDebounce } from '@/hooks/use-debounce'
import { requireServerSuccess } from '@/lib/server-error-message'

type Props = {
  id?: string
  selected: number[]
  onChange: (ids: number[]) => void
  disabled?: boolean
  'aria-describedby'?: string
  'aria-invalid'?: boolean
}

export function RawdataUserSelector(props: Props) {
  const { t } = useTranslation()
  const searchId = useId()
  const [search, setSearch] = useState('')
  const keyword = useDebounce(search, 300)
  const users = useQuery({
    queryKey: ['rawdata-users', keyword],
    queryFn: async () =>
      requireServerSuccess(await searchUsers({ keyword, page_size: 50 })),
    enabled: !props.disabled,
  })
  const options = (users.data?.data?.items ?? []).map((user) => ({
    value: String(user.id),
    label: `${user.username} (#${user.id})`,
  }))
  for (const id of props.selected) {
    if (!options.some((option) => option.value === String(id))) {
      options.push({ value: String(id), label: `#${id}` })
    }
  }
  return (
    <div className='flex min-w-0 flex-col gap-2'>
      <Label htmlFor={searchId}>{t('Search users to exclude')}</Label>
      <Input
        id={searchId}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        disabled={props.disabled}
        placeholder={t('Search by username or user ID')}
      />
      <MultiSelect
        id={props.id}
        aria-describedby={props['aria-describedby']}
        aria-invalid={props['aria-invalid']}
        options={options}
        selected={props.selected.map(String)}
        onChange={(values) => props.onChange(values.map(Number))}
        disabled={props.disabled}
        placeholder={t('Excluded users')}
        maxVisibleChips={8}
        emptyText={users.isPending ? t('Loading...') : t('No matching items')}
      />
      {users.isError && (
        <p role='alert' className='text-destructive text-sm'>
          {t('Failed to load users')}
        </p>
      )}
      <p className='text-muted-foreground text-xs'>
        {t(
          'Excluded users are never recorded, even when their group and model match.'
        )}
      </p>
    </div>
  )
}
