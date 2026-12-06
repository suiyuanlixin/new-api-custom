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
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { handleServerError } from '@/lib/handle-server-error'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

import { useTeamData, type TeamOverview, type TeamKey } from './api'

export function TeamPlayground({ info }: { info: TeamOverview }) {
  const { t } = useTranslation()
  const uid = useAuthStore((s) => s.auth.user?.id)
  const root = `/${info.team.id}`
  const keys = useTeamData<TeamKey[]>(`${root}/view/keys`, info.relay_enabled)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  if (!info.relay_enabled) {
    return (
      <EmptyState
        title={t('Team relay is disabled')}
        description={t(
          'No requests will be sent or charged to your personal wallet.'
        )}
      />
    )
  }
  async function send(form: HTMLFormElement) {
    const f = new FormData(form)
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setReply('')
    try {
      const key = String(f.get('key'))
      const secrets = requireServerSuccess(
        (
          await api.post(
            `/api/teams${root}/keys`,
            { action: 'read', ids: [Number(key)] },
            { signal: controller.signal }
          )
        ).data
      ).data
      const response = await fetch('/v1/chat/completions', {
        method: 'POST',
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${secrets[key]}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: f.get('model'),
          messages: [{ role: 'user', content: f.get('prompt') }],
          stream: false,
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result.error?.message || t('Request failed'))
      }
      setReply(String(result.choices?.[0]?.message?.content ?? ''))
    } catch (e) {
      if (!controller.signal.aborted) handleServerError(e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card>
      <CardContent className='grid max-w-3xl gap-4'>
        <form
          className='grid gap-4'
          onSubmit={(e) => {
            e.preventDefault()
            void send(e.currentTarget)
          }}
        >
          <label>
            {t('API Key')}
            <NativeSelect name='key' required>
              <NativeSelectOption value=''>
                {t('Select API key')}
              </NativeSelectOption>
              {keys.data
                ?.filter((k) => k.enabled && k.holder_id === uid)
                .map((k) => (
                  <NativeSelectOption key={k.id} value={k.id}>
                    {k.name}
                  </NativeSelectOption>
                ))}
            </NativeSelect>
          </label>
          <label>
            {t('Model')}
            <Input name='model' required />
          </label>
          <label>
            {t('Message')}
            <Textarea name='prompt' required />
          </label>
          <Button disabled={busy} type='submit'>
            {t('Send')}
          </Button>
        </form>
        {reply && (
          <pre className='break-words whitespace-pre-wrap'>{reply}</pre>
        )}
      </CardContent>
    </Card>
  )
}
