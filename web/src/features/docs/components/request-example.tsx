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
import { CodeBlockFrame } from '@/components/ai-elements/code-block'
import { CopyButton } from '@/components/copy-button'

export default function RequestExample(props: { serverUrl: string }) {
  const code = [
    `curl '${props.serverUrl}/api/user/self' \\`,
    '  --header "Authorization: Bearer $OMNIROUTER_ACCESS_TOKEN"',
  ].join('\n')
  return (
    <CodeBlockFrame
      role='group'
      aria-label='Bash'
      showToolbar
      title='Bash'
      endActions={<CopyButton value={code} size='sm' />}
      bodyClassName='p-4'
    >
      <pre className='m-0 font-mono text-[13px] leading-6'>
        <code className='font-mono'>{code}</code>
      </pre>
    </CodeBlockFrame>
  )
}
