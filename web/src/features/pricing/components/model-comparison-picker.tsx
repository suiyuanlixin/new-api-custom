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
import { Cpu, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ModelSelector } from '@/components/model-group-selector'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { getLobeIcon } from '@/lib/lobe-icon'

import type { PricingModel } from '../types'
import { ModelBillingModeBadge } from './model-billing-mode-badge'

export function ModelComparisonPicker(props: {
  id: string
  label: string
  model?: PricingModel
  unavailable: boolean
  options: {
    value: string
    label: string
    category?: string
    description?: string
  }[]
  onChange: (name: string) => void
}) {
  const { t } = useTranslation()
  const icon = props.model?.icon || props.model?.vendor_icon

  return (
    <Card className='min-w-0 gap-4 shadow-none'>
      <CardHeader className='gap-2'>
        <Label htmlFor={props.id} className='text-muted-foreground text-xs'>
          {props.label}
        </Label>
        <ModelSelector
          id={props.id}
          showLabel
          aria-label={props.label}
          models={props.options}
          selectedModel={props.model?.model_name ?? ''}
          onModelChange={props.onChange}
          className='h-10 w-full justify-between px-3 text-sm sm:w-full'
          disabled={props.options.length === 0}
          aria-invalid={props.unavailable || undefined}
          aria-describedby={props.unavailable ? `${props.id}-error` : undefined}
        />
      </CardHeader>
      <CardContent className='flex min-h-32 min-w-0 gap-3'>
        <div
          className='bg-muted/50 flex size-11 shrink-0 items-center justify-center rounded-xl'
          aria-hidden
        >
          {icon ? (
            getLobeIcon(icon, 28)
          ) : (
            <Cpu className='text-muted-foreground size-5' />
          )}
        </div>
        <div className='min-w-0 space-y-2'>
          {props.model ? (
            <>
              <h2 className='font-mono text-base font-semibold break-all'>
                {props.model.model_name}
              </h2>
              <div className='flex flex-wrap items-center gap-2'>
                {props.model.vendor_name && (
                  <span className='text-muted-foreground text-xs'>
                    {props.model.vendor_name}
                  </span>
                )}
                <ModelBillingModeBadge model={props.model} />
              </div>
              <p className='text-muted-foreground line-clamp-2 text-sm break-words'>
                {props.model.description || t('No description available.')}
              </p>
            </>
          ) : (
            <div className='space-y-2'>
              <span className='flex items-center gap-2 text-sm font-medium'>
                <Plus aria-hidden className='size-4' />
                {t('Choose a model')}
              </span>
              <p
                id={`${props.id}-error`}
                className='text-muted-foreground text-sm'
              >
                {props.unavailable
                  ? t(
                      'This model is no longer available. Choose another model.'
                    )
                  : t('Select a model above to compare its pricing.')}
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
