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
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useMemo, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { MultiSelect } from '@/components/multi-select'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { getEnabledModels, getGroups } from '@/features/channels/api'
import { requireServerSuccess } from '@/lib/server-error-message'

import {
  SettingsForm,
  SettingsFormGrid,
  SettingsSwitchContent,
  SettingsSwitchItem,
} from '../components/settings-form-layout'
import { SettingsPageFormActions } from '../components/settings-page-context'
import { SettingsSection } from '../components/settings-section'
import { useSettingsForm } from '../hooks/use-settings-form'
import { useUpdateOption } from '../hooks/use-update-option'
import { safeNumberFieldProps } from '../utils/numeric-field'
import { RawdataFiles } from './rawdata-files'
import {
  parseRawdataSettings,
  rawdataDefaults,
  rawdataSchema,
} from './rawdata-settings'
import { RawdataUserSelector } from './rawdata-user-selector'

export function RawdataSettingsSection(props: { value: string }) {
  const { t } = useTranslation()
  const updateOption = useUpdateOption()
  const saved = useMemo(() => parseRawdataSettings(props.value), [props.value])
  const { form, handleSubmit, handleReset, isDirty, isSubmitting } =
    useSettingsForm({
      resolver: zodResolver(rawdataSchema),
      defaultValues: saved ?? rawdataDefaults,
      onSubmit: async (values) => {
        await updateOption.mutateAsync({
          key: 'rawdata_setting.config',
          value: JSON.stringify(values),
        })
      },
    })
  const groups = useQuery({
    queryKey: ['rawdata-groups'],
    queryFn: async () => requireServerSuccess(await getGroups()),
  })
  const models = useQuery({
    queryKey: ['rawdata-models'],
    queryFn: async () => requireServerSuccess(await getEnabledModels()),
  })
  const submit = (event?: FormEvent<HTMLFormElement>) => {
    // The mutation reports failures; keep the form dirty for retry.
    void handleSubmit(event).catch(() => {})
  }
  return (
    <SettingsSection title={t('Rawdata logs')}>
      <p className='text-muted-foreground text-sm'>
        {t(
          'Save one JSON file per upstream HTTP call, including the original request and response. Streaming responses retain their SSE text. API keys are always redacted.'
        )}
      </p>
      <p className='text-muted-foreground text-sm'>
        {t(
          'Files are stored in the rawdata subdirectory of the server log directory, grouped by date. Default: ./logs/rawdata. Files remain until removed by the server operator.'
        )}
      </p>
      {!saved && (
        <p role='alert' className='text-destructive text-sm'>
          {t('Invalid Rawdata settings')}
        </p>
      )}
      <Form {...form}>
        <SettingsForm onSubmit={submit}>
          <SettingsPageFormActions
            onSave={submit}
            onReset={handleReset}
            isSaving={isSubmitting}
            isSaveDisabled={!isDirty}
            isResetDisabled={!isDirty}
          />
          <FormField
            control={form.control}
            name='enabled'
            render={({ field }) => (
              <SettingsSwitchItem>
                <SettingsSwitchContent>
                  <FormLabel>{t('Enable Rawdata logging')}</FormLabel>
                </SettingsSwitchContent>
                <FormControl>
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={isSubmitting}
                  />
                </FormControl>
              </SettingsSwitchItem>
            )}
          />
          <SettingsFormGrid>
            <FormField
              control={form.control}
              name='groups'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Recorded groups')}</FormLabel>
                  <FormControl>
                    <MultiSelect
                      aria-label={t('Recorded groups')}
                      options={(groups.data?.data ?? []).map((value) => ({
                        label: value,
                        value,
                      }))}
                      selected={field.value}
                      onChange={field.onChange}
                      disabled={isSubmitting}
                      allowCreate
                      placeholder={t('Select groups')}
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Match the actual routing group used by this call, including automatic group selection.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='models'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Recorded models')}</FormLabel>
                  <FormControl>
                    <MultiSelect
                      aria-label={t('Recorded models')}
                      options={(models.data?.data ?? []).map((value) => ({
                        label: value,
                        value,
                      }))}
                      selected={field.value}
                      onChange={field.onChange}
                      disabled={isSubmitting}
                      allowCreate
                      placeholder={t('Select models')}
                      maxVisibleChips={10}
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Both group and model must match. Model names match exactly before channel mapping; empty selections record nothing.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='excluded_user_ids'
              render={({ field }) => (
                <FormItem data-settings-form-span='full'>
                  <FormLabel>{t('Excluded users')}</FormLabel>
                  <FormControl>
                    <RawdataUserSelector
                      selected={field.value}
                      onChange={field.onChange}
                      disabled={isSubmitting}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='max_body_mb'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Maximum body size (MiB)')}</FormLabel>
                  <FormControl>
                    <Input
                      type='number'
                      min={1}
                      max={1024}
                      step={1}
                      {...safeNumberFieldProps(field)}
                      disabled={isSubmitting}
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Applied separately to request and response. Oversized bodies are omitted and marked; interrupted streams are marked incomplete. Unsupported compressed bodies are omitted to prevent credential leaks.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </SettingsFormGrid>
          {(groups.isError || models.isError) && (
            <p role='alert' className='text-destructive text-sm'>
              {t(
                'Failed to load groups or models. You can enter exact names manually.'
              )}
            </p>
          )}
        </SettingsForm>
      </Form>
      <Separator />
      <RawdataFiles />
    </SettingsSection>
  )
}
