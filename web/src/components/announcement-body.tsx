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
import { RichContent } from '@/components/rich-content'

export function AnnouncementBody({
  content,
  extra,
}: {
  content?: string
  extra?: string
}) {
  return (
    <>
      <RichContent
        breaks
        content={content ?? ''}
        className='text-[13px] leading-6 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0'
      />
      {extra ? (
        <div className='border-rule text-muted-foreground mt-2 border-s-2 ps-3 text-xs leading-5'>
          <RichContent
            breaks
            content={extra}
            className='[&_p:first-child]:mt-0 [&_p:last-child]:mb-0'
          />
        </div>
      ) : null}
    </>
  )
}
