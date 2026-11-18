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
import { useQueries } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from '@/components/ui/item'
import { Label } from '@/components/ui/label'
import { getUser } from '@/features/users/api'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import {
  getServerErrorMessage,
  requireServerSuccess,
} from '@/lib/server-error-message'

type Props = {
  id?: string
  selected: number[]
  onChange: (ids: number[]) => void
  disabled?: boolean
  'aria-describedby'?: string
  'aria-invalid'?: boolean
}

export function RawdataUserSelector(props: Props) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const generatedId = useId()
  const searchId = props.id ?? generatedId
  const [search, setSearch] = useState('')
  const [lookupId, setLookupId] = useState<number | null>(null)
  const inputId = Number(search.trim())
  const validId =
    /^\d+$/.test(search.trim()) && Number.isSafeInteger(inputId) && inputId > 0
  const invalidInput = search.trim() !== '' && !validId
  const userIds = [
    ...new Set([...props.selected, ...(lookupId === null ? [] : [lookupId])]),
  ]
  const users = useQueries({
    queries: userIds.map((id) => ({
      queryKey: ['rawdata-user', id],
      queryFn: async () => {
        const response = requireServerSuccess(await getUser(id))
        if (!response.data || response.data.id !== id) {
          throw new Error('User does not exist')
        }
        return response.data
      },
      staleTime: 60_000,
      retry: false,
      meta: { errorToast: false },
    })),
  })
  const usersById = new Map(userIds.map((id, index) => [id, users[index]]))
  const lookup = lookupId === null ? undefined : usersById.get(lookupId)
  const foundUser = lookup?.isSuccess ? lookup.data : undefined
  const alreadyExcluded =
    foundUser !== undefined && props.selected.includes(foundUser.id)
  const searchUser = () => {
    if (props.disabled || !validId || lookup?.isFetching) return
    if (lookupId === inputId) {
      void lookup?.refetch()
    } else {
      setLookupId(inputId)
    }
  }
  return (
    <div className='min-w-0 space-y-3'>
      <div className='space-y-2'>
        <Label htmlFor={searchId} className='text-muted-foreground text-xs'>
          {t('Search by user ID')}
        </Label>
        <div className='flex min-w-0 items-center gap-2'>
          <InputGroup className='bg-background max-w-sm'>
            <InputGroupAddon>
              <InputGroupText>#</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput
              id={searchId}
              aria-label={t('Search by user ID')}
              aria-describedby={[
                props['aria-describedby'],
                `${searchId}-help`,
                invalidInput ? `${searchId}-error` : undefined,
              ]
                .filter(Boolean)
                .join(' ')}
              aria-invalid={invalidInput || props['aria-invalid']}
              inputMode='numeric'
              autoComplete='off'
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setLookupId(null)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  if (!event.nativeEvent.isComposing) searchUser()
                }
              }}
              disabled={props.disabled}
              placeholder={t('Enter user ID')}
            />
          </InputGroup>
          <Button
            type='button'
            variant='outline'
            disabled={props.disabled || !validId || lookup?.isFetching}
            onClick={searchUser}
          >
            {lookup?.isFetching ? t('Searching...') : t('Search')}
          </Button>
        </div>
        <p id={`${searchId}-help`} className='text-muted-foreground text-xs'>
          {t(
            'Look up an exact user ID, check the name, then add the user to exclusions.'
          )}
        </p>
        {invalidInput && (
          <p
            id={`${searchId}-error`}
            role='alert'
            className='text-destructive text-xs'
          >
            {t('Enter a valid user ID')}
          </p>
        )}
      </div>
      <div aria-live='polite' aria-busy={lookup?.isFetching}>
        {lookup?.isError && (
          <p role='alert' className='text-destructive text-sm'>
            {t(getServerErrorMessage(lookup.error, 'Failed to load users'))}
          </p>
        )}
        {foundUser && (
          <Item variant='outline' size='sm' className='bg-background'>
            <ItemContent className='min-w-0'>
              <ItemTitle className='max-w-full flex-wrap break-all'>
                {foundUser.display_name || foundUser.username}
                <Badge variant='secondary'>#{foundUser.id}</Badge>
              </ItemTitle>
              {foundUser.display_name && (
                <ItemDescription className='break-all'>
                  {foundUser.username}
                </ItemDescription>
              )}
            </ItemContent>
            <ItemActions>
              <Button
                type='button'
                size='sm'
                disabled={
                  props.disabled || lookup?.isFetching || alreadyExcluded
                }
                onClick={() => {
                  if (!props.selected.includes(foundUser.id)) {
                    props.onChange([...props.selected, foundUser.id])
                  }
                }}
              >
                {alreadyExcluded
                  ? t('Already excluded')
                  : t('Add to exclusions')}
              </Button>
            </ItemActions>
          </Item>
        )}
      </div>
      <div className='space-y-2'>
        <p className='text-muted-foreground text-xs'>
          {t('Excluded users')} ({formatNumber(props.selected.length, locale)})
        </p>
        {props.selected.length === 0 ? (
          <EmptyState
            title={t('No excluded users')}
            bordered
            className='min-h-24 py-3'
          />
        ) : (
          <ItemGroup
            aria-label={t('Excluded users')}
            className='max-h-64 overflow-y-auto overscroll-contain'
          >
            {props.selected.map((id) => {
              const result = usersById.get(id)
              const user = result?.data
              let detail = user?.username
              if (result?.isPending) detail = t('Loading...')
              if (result?.isError) detail = t('User details unavailable')
              return (
                <Item
                  key={id}
                  role='listitem'
                  variant='outline'
                  size='xs'
                  className='bg-background'
                >
                  <Badge variant='secondary'>#{id}</Badge>
                  <ItemContent className='min-w-0'>
                    {user && (
                      <ItemTitle className='max-w-full break-all'>
                        {user.display_name || user.username}
                      </ItemTitle>
                    )}
                    {detail &&
                      detail !== (user?.display_name || user?.username) && (
                        <ItemDescription className='break-all'>
                          {detail}
                        </ItemDescription>
                      )}
                  </ItemContent>
                  <ItemActions>
                    <Button
                      type='button'
                      size='sm'
                      variant='ghost'
                      aria-label={t('Remove user #{{id}}', { id })}
                      disabled={props.disabled}
                      onClick={() =>
                        props.onChange(
                          props.selected.filter((value) => value !== id)
                        )
                      }
                    >
                      {t('Remove')}
                    </Button>
                  </ItemActions>
                </Item>
              )
            })}
          </ItemGroup>
        )}
      </div>
    </div>
  )
}
