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
function getCurrentOrigin(): string {
  if (typeof window === 'undefined') return ''
  return window.location.origin
}

export function normalizeEndpoint(sourceUrl?: string): string {
  const fallback = `${getCurrentOrigin()}/v1/chat/completions`
  const trimmed = sourceUrl?.trim()
  if (!trimmed) return fallback

  const withoutTrailingSlash = trimmed.replace(/\/+$/, '')
  if (withoutTrailingSlash.endsWith('/v1/chat/completions')) {
    return withoutTrailingSlash
  }
  if (withoutTrailingSlash.endsWith('/v1')) {
    return `${withoutTrailingSlash}/chat/completions`
  }
  return `${withoutTrailingSlash}/v1/chat/completions`
}

export function buildCurlCommand(args: {
  endpoint: string
  model: string
}): string {
  // Keep the two dynamic arguments literal in a POSIX shell.
  const endpoint = args.endpoint.replaceAll("'", "'\\''")
  const data = JSON.stringify({
    model: args.model,
    messages: [{ role: 'user', content: 'Say hello in one sentence.' }],
  }).replaceAll("'", "'\\''")
  return [
    `curl '${endpoint}' \\`,
    '  -H "Content-Type: application/json" \\',
    '  -H "Authorization: Bearer $API_KEY" \\',
    `  -d '${data}'`,
  ].join('\n')
}
