import i18next from 'i18next'
import { z } from 'zod'

import { api } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'

export type PolicyConfig = {
  options: Record<string, string>
}
export type PolicyDecision = { action: string; reason: string; source: string }
export type PolicyEvent = {
  attempt: number
  channel_id?: number
  group?: string
  rule?: string
  status?: number
  error_code?: string
  error_source?: string
  elapsed_ms: number
  decision: PolicyDecision
  health?: string
}
type Response<T> = { success: boolean; message?: string; data: T }
// The server returns a string map, including RetryTimes even at zero. Leave
// optional fields and number conversion to the routing form.
const policyConfigSchema = z.object({
  options: z.object({ RetryTimes: z.string() }).catchall(z.string()),
})

function parsePolicyConfig(response: Response<PolicyConfig>): PolicyConfig {
  const parsed = policyConfigSchema.safeParse(
    requireServerSuccess(response).data
  )
  if (!parsed.success) throw new Error(i18next.t('Invalid response'))
  return parsed.data
}

export async function getPolicyConfig() {
  const response = await api.get<Response<PolicyConfig>>(
    '/api/option/request_policy'
  )
  return parsePolicyConfig(response.data)
}
export async function savePolicyConfig(options: Record<string, string>) {
  const response = await api.patch<Response<PolicyConfig>>(
    '/api/option/request_policy',
    { options }
  )
  return parsePolicyConfig(response.data)
}
