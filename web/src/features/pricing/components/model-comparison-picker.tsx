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
import { ChevronsUpDown, Plus } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { ModelSelector } from '@/components/model-group-selector'
import { Button } from '@/components/ui/button'
import {
  ApiKeyGroupCombobox,
  type ApiKeyGroupOption,
} from '@/features/keys/components/api-key-group-combobox'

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
  groups: ApiKeyGroupOption[]
  selectedGroup: string
  options: ModelPriceCellOptions
  onModelChange: (name: string | undefined) => void
  onGroupChange: (group: string) => void
}) {
  const { t } = useTranslation()
  const groupOptions = props.groups.map((group) => ({
    ...group,
    section:
      props.model && !props.model.enable_groups.includes(group.value) ? 1 : 0,
  }))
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
      <ApiKeyGroupCombobox
        popupClassName='rounded-lg [&_[data-slot=command]]:rounded-lg!'
        id={`${props.id}-group`}
        aria-label={t('{{model}} group', { model: props.label })}
        options={[
          { value: FILTER_ALL, label: t('All Groups') },
          ...groupOptions,
        ]}
        value={props.selectedGroup}
        onValueChange={props.onGroupChange}
      />
      <ModelSelector
        id={props.id}
        aria-label={props.label}
        searchOnMobile
        models={modelOptions}
        selectedModel={props.model?.model_name ?? ''}
        onModelChange={props.onModelChange}
        collisionAvoidance={{
          side: 'flip',
          align: 'shift',
          fallbackAxisSide: 'none',
        }}
        popupClassName='w-[var(--anchor-width)] max-w-(--available-width) overflow-hidden rounded-business sm:w-[var(--anchor-width)] [&_[data-slot=command]]:min-h-0 [&_[data-slot=command-input-wrapper]]:shrink-0'
        disabled={models.length === 0}
        aria-invalid={props.unavailable || undefined}
        aria-describedby={props.unavailable ? `${props.id}-error` : undefined}
        trigger={
          <Button
            render={<div />}
            nativeButton={false}
            role='combobox'
            variant='outline'
            className='bg-muted hover:bg-secondary data-popup-open:bg-accent rounded-tile relative block h-auto w-full overflow-hidden p-0 text-start whitespace-normal shadow-none transition-colors active:translate-y-0'
          >
            {props.model ? (
              <ModelCard
                model={props.model}
                compact
                {...props.options}
                selectedGroup={props.selectedGroup}
                headerAction={
                  <ChevronsUpDown
                    aria-hidden
                    className='text-muted-foreground mt-1 size-4 shrink-0'
                  />
                }
              />
            ) : (
              <div
                id={`${props.id}-error`}
                className='flex flex-col items-center justify-center gap-3 px-5 py-7 text-center'
              >
                <Plus aria-hidden className='text-muted-foreground size-6' />
                <span className='font-medium'>{t('Choose a model')}</span>
                <span className='text-muted-foreground text-xs'>
                  {props.unavailable
                    ? t(
                        'This model is no longer available. Choose another model.'
                      )
                    : t(
                        'Choose a group or search for a model to start comparing.'
                      )}
                </span>
              </div>
            )}
          </Button>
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
  )
}
