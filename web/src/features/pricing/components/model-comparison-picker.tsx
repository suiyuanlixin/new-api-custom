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
import { X } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ModelSelector } from '@/components/model-group-selector'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Label } from '@/components/ui/label'

import { FILTER_ALL } from '../constants'
import type { PricingModel } from '../types'
import { ModelCard } from './model-card'
import type { ModelPriceCellOptions } from './model-price-cell'

export function ModelComparisonPicker(props: {
  id: string
  label: string
  model?: PricingModel
  unavailable: boolean
  models: PricingModel[]
  groups: string[]
  selectedGroup: string
  options: ModelPriceCellOptions
  onModelChange: (name: string | undefined) => void
  onGroupChange: (group: string) => void
}) {
  const { t } = useTranslation()
  const groupOptions = props.groups
    .filter(
      (group) => !props.model || props.model.enable_groups.includes(group)
    )
    .map((group) => ({ value: group, label: group }))
  const models = useMemo(
    () =>
      props.models.filter(
        (model) =>
          props.selectedGroup === FILTER_ALL ||
          model.enable_groups.includes(props.selectedGroup)
      ),
    [props.models, props.selectedGroup]
  )
  const modelMap = useMemo(
    () => new Map(models.map((model) => [model.model_name, model])),
    [models]
  )
  const modelOptions = useMemo(
    () =>
      models.map((model) => ({
        value: model.model_name,
        label: model.model_name,
        category: model.vendor_name,
        description: model.description,
      })),
    [models]
  )

  return (
    <div className='min-w-0 space-y-3'>
      <div className='flex items-center justify-between gap-3'>
        <h2 className='text-muted-foreground text-sm font-medium'>
          {props.label}
        </h2>
        <Button
          variant='ghost'
          size='icon-sm'
          aria-label={t('Clear selection')}
          disabled={!props.model && !props.unavailable}
          onClick={() => props.onModelChange(undefined)}
        >
          <X aria-hidden className='size-3.5' />
        </Button>
      </div>
      <div className='grid min-w-0 gap-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]'>
        <div className='min-w-0 space-y-2'>
          <Label htmlFor={`${props.id}-group`} className='text-xs'>
            {t('Group')}
          </Label>
          <Combobox
            id={`${props.id}-group`}
            aria-label={t('{{model}} group', { model: props.label })}
            options={[
              { value: FILTER_ALL, label: t('All Groups') },
              ...groupOptions,
            ]}
            value={props.selectedGroup}
            onValueChange={(value) => {
              if (value) props.onGroupChange(value)
            }}
            className='w-full'
          />
        </div>
        <div className='min-w-0 space-y-2'>
          <Label htmlFor={props.id} className='text-xs'>
            {t('Model')}
          </Label>
          <ModelSelector
            id={props.id}
            showLabel
            searchOnMobile
            aria-label={props.label}
            models={modelOptions}
            selectedModel={props.model?.model_name ?? ''}
            onModelChange={props.onModelChange}
            className='w-full justify-between px-3 sm:w-full'
            popupClassName='w-[min(90vw,440px)] max-w-[440px] sm:w-[440px]'
            disabled={models.length === 0}
            aria-invalid={props.unavailable || undefined}
            aria-describedby={
              props.unavailable ? `${props.id}-error` : undefined
            }
            renderOption={(option) => {
              const model = modelMap.get(option.value)
              return model ? (
                <ModelCard
                  model={model}
                  compact
                  {...props.options}
                  selectedGroup={props.selectedGroup}
                />
              ) : null
            }}
          />
        </div>
      </div>
      {props.model ? (
        <ModelCard
          model={props.model}
          compact
          {...props.options}
          selectedGroup={props.selectedGroup}
        />
      ) : (
        <div
          id={`${props.id}-error`}
          className='bg-muted/10 rounded-xl border border-dashed'
        >
          <EmptyState
            className='min-h-48 py-5'
            title={t('Choose a model')}
            description={
              props.unavailable
                ? t('This model is no longer available. Choose another model.')
                : t('Choose a group or search for a model to start comparing.')
            }
          />
        </div>
      )}
    </div>
  )
}
