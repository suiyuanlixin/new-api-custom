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
import { createFileRoute, notFound } from '@tanstack/react-router'

import { ChannelEditorPage } from '@/features/channels/components/channel-editor-page'

export const Route = createFileRoute(
  '/_authenticated/channels/$channelId/edit'
)({
  beforeLoad: ({ params }) => {
    if (
      !/^[1-9]\d*$/.test(params.channelId) ||
      !Number.isSafeInteger(Number(params.channelId))
    ) {
      throw notFound()
    }
  },
  component: EditChannel,
})

function EditChannel() {
  const { channelId } = Route.useParams()
  return <ChannelEditorPage channelId={Number(channelId)} />
}
