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

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

export function ManagementEndpoints() {
  const { t } = useTranslation()
  const endpoints = [
    ['GET', '/api/user/self', 'profile:read', t('Account profile')],
    ['GET', '/api/user/models', 'profile:read', t('Available models')],
    ['GET', '/api/token/', 'api_key:read', t('List API keys')],
    ['POST', '/api/token/', 'api_key:write', t('Create an API key')],
    ['PUT', '/api/token/', 'api_key:write', t('Update an API key')],
    ['DELETE', '/api/token/:id', 'api_key:write', t('Delete an API key')],
    ['GET', '/api/log/self', 'usage:read', t('Usage Logs')],
    ['GET', '/api/log/self/stat', 'usage:read', t('Usage statistics')],
  ]
  return (
    <div className='rounded-tile bg-muted overflow-x-auto'>
      <Table
        withContainer={false}
        className='min-w-[42rem] table-fixed [&_td]:px-5 [&_td]:py-3 [&_th]:h-12 [&_th]:px-5 [&_th]:whitespace-normal'
      >
        <colgroup>
          <col className='w-[16%]' />
          <col className='w-[34%]' />
          <col className='w-[26%]' />
          <col className='w-[24%]' />
        </colgroup>
        <TableHeader className='bg-secondary'>
          <TableRow>
            <TableHead>{t('Method')}</TableHead>
            <TableHead>{t('Endpoint')}</TableHead>
            <TableHead>{t('Required permission')}</TableHead>
            <TableHead>{t('Description')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {endpoints.map(([method, path, scope, description]) => (
            <TableRow key={`${method} ${path}`}>
              <TableCell className='font-mono'>{method}</TableCell>
              <TableCell className='font-mono'>{path}</TableCell>
              <TableCell className='font-mono'>{scope}</TableCell>
              <TableCell className='whitespace-normal'>{description}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
