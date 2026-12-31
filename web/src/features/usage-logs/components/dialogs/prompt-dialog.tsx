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

import { CopyButton } from '@/components/copy-button'
import { Dialog } from '@/components/dialog'

import { DetailSection } from './log-detail-layout'

interface PromptDialogProps {
  prompt: string
  promptEn?: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function PromptDialog({
  prompt,
  promptEn,
  open,
  onOpenChange,
}: PromptDialogProps) {
  const { t } = useTranslation()
  const versions = [{ label: t('Prompt'), value: prompt }]
  if (promptEn) versions.push({ label: t('Prompt (EN)'), value: promptEn })
  return (
    <Dialog
      page
      open={open}
      onOpenChange={onOpenChange}
      title={t('Prompt Details')}
      description={t('View the complete prompt and its English translation')}
      bodyClassName='grid min-w-0 gap-4 md:grid-cols-2 [&>:only-child]:col-span-full'
    >
      {versions.map(({ label, value }) => (
        <DetailSection key={label} label={label}>
          <div className='flex items-start gap-2'>
            <p className='min-w-0 flex-1 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap'>
              {value || '-'}
            </p>
            <CopyButton value={value} />
          </div>
        </DetailSection>
      ))}
    </Dialog>
  )
}
