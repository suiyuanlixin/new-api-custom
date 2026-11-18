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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { getEnabledModels, getGroups } from '@/features/channels/api'
import { requireServerSuccess } from '@/lib/server-error-message'

import {
  SettingsControlGroup,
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
  const storageFormat = form.watch('storage_format')
  const storageFormats = [
    { value: 'jsonl', label: t('JSONL · merge by file size') },
    { value: 'json', label: t('JSON · one file per call') },
  ]
  const submit = (event?: FormEvent<HTMLFormElement>) => {
    // The mutation reports failures; keep the form dirty for retry.
    void handleSubmit(event).catch(() => {})
  }
  return (
    <SettingsSection title={t('Rawdata logs')}>
      <p className='text-muted-foreground text-sm'>
        {t(
          'Save upstream requests and responses as individual JSON files or size-rotated JSONL files. Streaming responses retain their SSE text. API keys are always redacted.'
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
          <SettingsControlGroup className='space-y-4 p-4'>
            <div className='space-y-1'>
              <h4 className='text-sm font-medium'>{t('Recording scope')}</h4>
              <p className='text-muted-foreground text-xs'>
                {t(
                  'Both group and model must match. Model names match exactly before channel mapping; empty selections record nothing.'
                )}
              </p>
            </div>
            <SettingsFormGrid className='items-start'>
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
          </SettingsControlGroup>
          <SettingsControlGroup className='p-4'>
            <FormField
              control={form.control}
              name='excluded_user_ids'
              render={({ field }) => (
                <FormItem data-settings-form-span='full'>
                  <FormLabel>{t('Excluded users')}</FormLabel>
                  <FormDescription>
                    {t(
                      'Excluded users are never recorded, even when their group and model match.'
                    )}
                  </FormDescription>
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
          </SettingsControlGroup>
          <SettingsControlGroup className='space-y-4 p-4'>
            <h4 className='text-sm font-medium'>{t('File storage')}</h4>
            <SettingsFormGrid className='items-start'>
              <FormField
                control={form.control}
                name='storage_format'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('Storage format')}</FormLabel>
                    <Select
                      items={storageFormats}
                      value={field.value}
                      onValueChange={(value) =>
                        value !== null && field.onChange(value)
                      }
                      disabled={isSubmitting}
                    >
                      <FormControl>
                        <SelectTrigger className='w-full'>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent alignItemWithTrigger={false}>
                        <SelectGroup>
                          {storageFormats.map((format) => (
                            <SelectItem key={format.value} value={format.value}>
                              {format.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      {t(
                        'JSONL stores one call per line, preserving fields and numeric precision. JSON keeps the original body formatting. Applies to new calls; existing files remain available.'
                      )}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {storageFormat === 'jsonl' && (
                <FormField
                  control={form.control}
                  name='max_file_mb'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('JSONL file size (MiB)')}</FormLabel>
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
                          'Start a new file before the next call exceeds this size. A larger single call stays intact. New days and server restarts start new files; partially filled files can be downloaded anytime.'
                        )}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </SettingsFormGrid>
          </SettingsControlGroup>
          <FormField
            control={form.control}
            name='max_body_mb'
            render={({ field }) => (
              <FormItem data-settings-form-span='full'>
                <FormLabel>{t('Maximum body size (MiB)')}</FormLabel>
                <FormControl>
                  <Input
                    type='number'
                    min={1}
                    max={1024}
                    step={1}
                    className='max-w-48'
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
        </SettingsForm>
      </Form>
      <Separator />
      <RawdataFiles />
    </SettingsSection>
  )
}
