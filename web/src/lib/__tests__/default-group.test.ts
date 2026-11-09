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
import { describe, expect, it } from 'vitest'

import {
  CHANNEL_FORM_DEFAULT_VALUES,
  transformChannelToFormDefaults,
  transformFormDataToCreatePayload,
} from '@/features/channels/lib/channel-form'
import { parseGroupsList } from '@/features/channels/lib/channel-utils'
import { channelSchema } from '@/features/channels/types'
import { getApiKeyFormDefaultValues } from '@/features/keys/lib/api-key-form'
import { DEFAULT_CONFIG } from '@/features/playground/constants'
import { getGroupFallback } from '@/features/playground/lib/options/playground-option-utils'
import {
  USER_FORM_DEFAULT_VALUES,
  transformUserToFormDefaults,
} from '@/features/users/lib/user-form'
import type { User } from '@/features/users/types'
import { AUTO_GROUP } from '@/lib/constants'

describe('default group behavior', () => {
  const channelData = {
    id: 1,
    name: 'test',
    type: 1,
    key: '',
    status: 1,
    created_time: 0,
    test_time: 0,
    response_time: 0,
    balance_updated_time: 0,
  }

  it('submits Default for a new channel and fills absent channel groups', () => {
    const payload = transformFormDataToCreatePayload({
      ...CHANNEL_FORM_DEFAULT_VALUES,
      name: 'test',
      key: 'test-key',
      models: 'test-model',
    })
    expect(payload.channel.group).toBe('Default')
    const channel = channelSchema.parse(channelData)
    expect(channel.group).toBe('Default')
    expect(
      transformChannelToFormDefaults({ ...channel, group: '' }).group
    ).toEqual(['Default'])
  })

  it.each(['default', 'Default', 'vip', 'vip,default'])(
    'preserves explicitly saved channel group %s',
    (group) => {
      const channel = channelSchema.parse({ ...channelData, group })
      const form = transformChannelToFormDefaults(channel)
      expect(form.group).toEqual(group.split(','))
      expect(transformFormDataToCreatePayload(form).channel.group).toBe(group)
    }
  )

  it('puts Default first without merging lowercase and uppercase groups', () => {
    const groups = parseGroupsList('vip,default,Default,AAA')
    expect(groups[0]).toBe('Default')
    expect(groups).toHaveLength(4)
    expect(groups).toContain('default')
  })

  it('uses Default for new users and preserves saved user groups', () => {
    expect(USER_FORM_DEFAULT_VALUES.group).toBe('Default')
    const user: User = {
      id: 1,
      username: 'test',
      display_name: '',
      quota: 0,
      used_quota: 0,
      request_count: 0,
      role: 1,
      status: 1,
      group: '',
    }
    expect(transformUserToFormDefaults(user).group).toBe('Default')
    expect(
      transformUserToFormDefaults({ ...user, group: 'default' }).group
    ).toBe('default')
  })

  it('prefers Default in the playground and preserves a valid selected group', () => {
    const groups = ['vip', 'default', 'Default'].map((value) => ({
      label: value,
      value,
      ratio: 1,
    }))
    expect(DEFAULT_CONFIG.group).toBe('Default')
    expect(getGroupFallback(groups, '')).toBe('Default')
    expect(getGroupFallback(groups, 'removed')).toBe('Default')
    expect(getGroupFallback(groups, 'default')).toBeNull()
    expect(getGroupFallback(groups, 'vip')).toBeNull()
    expect(getGroupFallback(groups.slice(0, 1), 'removed')).toBe('vip')
    expect(getGroupFallback([], 'removed')).toBeNull()
  })

  it('keeps API keys inheriting the user group unless Auto is enabled', () => {
    expect(getApiKeyFormDefaultValues(false).group).toBe('')
    expect(getApiKeyFormDefaultValues(true).group).toBe(AUTO_GROUP)
  })
})
