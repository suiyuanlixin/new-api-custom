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
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import dayjs from '@/lib/dayjs'
import { getServerErrorMessage } from '@/lib/server-error-message'

import {
  getContentModerationViolation,
  type ContentModerationViolationDetail,
} from '../api'
import { categoryLabel } from '../lib/category-label'

type ViolationDetailsDialogProps = {
  id: number | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ViolationDetailsDialog(props: ViolationDetailsDialogProps) {
  const { t } = useTranslation()
  const detailQuery = useQuery({
    queryKey: ['content-moderation-violation', props.id],
    queryFn: () => {
      if (props.id === null) throw new Error('Violation id is required')
      return getContentModerationViolation(props.id)
    },
    enabled: props.open && props.id !== null,
    retry: false,
  })

  let detailContent = null
  if (detailQuery.isPending) {
    detailContent = <LoadingState />
  } else if (detailQuery.isError) {
    detailContent = (
      <ErrorState
        description={getServerErrorMessage(detailQuery.error)}
        onRetry={() => void detailQuery.refetch()}
      />
    )
  } else if (detailQuery.data) {
    detailContent = <ViolationDetail detail={detailQuery.data} />
  }

  return (
    <Dialog
      page
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={t('Violation details')}
      description={t('Review the matched content and moderation decision.')}
      contentClassName='sm:max-w-2xl'
      bodyClassName='flex flex-col gap-4'
    >
      {detailContent}
    </Dialog>
  )
}

function ViolationDetail(props: { detail: ContentModerationViolationDetail }) {
  const { t } = useTranslation()
  return (
    <div className='flex flex-col gap-4'>
      <dl className='grid grid-cols-1 gap-3 text-sm sm:grid-cols-2'>
        <DetailField
          label={t('User')}
          value={`${props.detail.username} (#${props.detail.team_id > 0 ? props.detail.team_member_id : props.detail.user_id})`}
        />
        {props.detail.team_id > 0 ? (
          <DetailField label={t('Team')} value={`#${props.detail.team_id}`} />
        ) : null}
        <DetailField label={t('Group')} value={props.detail.group} />
        <DetailField label={t('Model')} value={props.detail.model} />
        <DetailField
          label={t('Time')}
          value={dayjs
            .unix(props.detail.created_at)
            .format('YYYY-MM-DD HH:mm:ss')}
        />
        <DetailField
          label={t('Categories')}
          value={props.detail.categories
            .map((category) => t(categoryLabel(category)))
            .join(', ')}
        />
        <DetailField
          label={t('Ban status')}
          value={props.detail.banned ? t('Banned') : t('Not banned')}
        />
        <DetailField
          label={t('Violation count')}
          value={props.detail.violation_count}
        />
        {props.detail.banned && props.detail.ban_threshold > 0 ? (
          <DetailField
            label={t('Ban after violations')}
            value={props.detail.ban_threshold}
          />
        ) : null}
      </dl>
      {props.detail.content_retained ? (
        <section className='flex flex-col gap-2'>
          <h3 className='font-medium'>{t('Matched content')}</h3>
          <pre className='bg-muted/30 rounded-tile max-h-96 overflow-auto p-3 text-sm break-words whitespace-pre-wrap'>
            {props.detail.content}
          </pre>
        </section>
      ) : (
        <p
          className='text-muted-foreground bg-muted rounded-tile p-3 text-sm'
          role='status'
        >
          {t('No text evidence is available for this violation.')}
        </p>
      )}
    </div>
  )
}

function DetailField(props: { label: string; value: ReactNode }) {
  return (
    <div className='min-w-0'>
      <dt className='text-muted-foreground text-xs'>{props.label}</dt>
      <dd className='break-words'>{props.value}</dd>
    </div>
  )
}
