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
import { FileWarning } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { RichContent } from '@/components/rich-content'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { isHttpUrl, isLikelyHtml } from '@/lib/content-format'
import { getServerErrorMessage } from '@/lib/server-error-message'

import type { LegalDocumentResponse } from './types'

type LegalDocumentProps = {
  queryKey: string
  fetchDocument: () => Promise<LegalDocumentResponse>
  emptyMessage: string
}

export function LegalDocument(props: LegalDocumentProps) {
  const { t } = useTranslation()
  const { data, isLoading, error, isError, refetch, isFetching } = useQuery({
    queryKey: [props.queryKey],
    queryFn: props.fetchDocument,
    staleTime: 10 * 60 * 1000,
  })

  if (isLoading) {
    return (
      <div
        role='status'
        aria-label={t('Loading...')}
        className='flex flex-col gap-4'
      >
        <Skeleton className='h-4 w-full' />
        <Skeleton className='h-4 w-[90%]' />
        <Skeleton className='h-4 w-[80%]' />
      </div>
    )
  }
  if (isError || data?.success === false) {
    return (
      <ErrorState
        retrying={isFetching}
        title={t('Failed to load')}
        description={isError ? getServerErrorMessage(error) : data?.message}
        onRetry={() => void refetch()}
      />
    )
  }
  const content = data?.data?.trim() ?? ''
  if (!content) {
    return (
      <EmptyState
        icon={FileWarning}
        title={props.emptyMessage}
        className='bg-muted rounded-tile min-h-40'
      />
    )
  }
  if (isHttpUrl(content)) {
    return (
      <div className='bg-muted rounded-tile flex flex-wrap items-center justify-between gap-4 p-4'>
        <p className='text-muted-foreground text-sm'>
          {t(
            'The administrator configured an external link for this document.'
          )}
        </p>
        <Button
          role='link'
          render={
            <a href={content} target='_blank' rel='noopener noreferrer' />
          }
        >
          {t('View document')}
        </Button>
      </div>
    )
  }
  if (isLikelyHtml(content)) {
    return (
      <RichContent
        mode='html'
        htmlVariant='isolated'
        className='min-w-0 overflow-x-auto'
        content={content}
      />
    )
  }
  return (
    <RichContent
      mode='markdown'
      content={content}
      className='prose-neutral dark:prose-invert max-w-none'
    />
  )
}
