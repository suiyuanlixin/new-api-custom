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
import { useMutation } from '@tanstack/react-query'
import { ImagePlus, Send, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { FormNavigationGuard } from '@/features/system-settings/components/form-navigation-guard'

const fields = z.object({ title: z.string().trim(), body: z.string().trim() })
const fileHelp = 'PNG or JPEG · up to 3 screenshots · 3 MiB each'
export function TicketComposer<TResult>(props: {
  creating?: boolean
  submit: (data: FormData) => Promise<TResult>
  onSubmitted?: (result: TResult) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const picker = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<{ key: number; file: File }[]>([])
  const fileKey = useRef(0)
  const [fileError, setFileError] = useState('')
  const form = useForm({
    resolver: zodResolver(fields),
    defaultValues: { title: '', body: '' },
  })
  const send = useMutation({
    mutationFn: props.submit,
    onSuccess: () => {
      form.reset()
      setFiles([])
      setFileError('')
    },
  })
  const submitLabel = props.creating ? t('Create ticket') : t('Send reply')
  const pendingLabel = props.creating ? t('Creating...') : t('Sending...')
  function addFiles(incoming: File[]) {
    if (!incoming.length) return
    if (files.length + incoming.length > 3) {
      setFileError('Attach up to 3 screenshots per message.')
      return
    }
    if (
      incoming.some(
        (file) =>
          !['image/png', 'image/jpeg'].includes(file.type) ||
          file.size > 3 * 1024 * 1024 ||
          !file.size
      )
    ) {
      setFileError(
        'Use a valid PNG or JPEG screenshot (up to 3 MiB and 12 megapixels).'
      )
      return
    }
    setFileError('')
    setFiles([
      ...files,
      ...incoming.map((file) => ({ file, key: ++fileKey.current })),
    ])
    form.clearErrors('body')
  }
  return (
    <form
      className={
        props.creating
          ? 'space-y-4'
          : 'bg-card rounded-panel shadow-panel space-y-4 p-4 md:p-5'
      }
      aria-label={props.creating ? t('Create ticket') : t('Reply to ticket')}
      onSubmit={form.handleSubmit((values) => {
        if (send.isPending) return
        if (
          props.creating &&
          (!values.title || [...values.title].length > 120)
        ) {
          form.setError(
            'title',
            {
              message:
                'Enter a title of up to 120 characters and describe the issue.',
            },
            { shouldFocus: true }
          )
          return
        }
        if (
          (!values.body && (props.creating || !files.length)) ||
          [...values.body].length > 5000
        ) {
          form.setError(
            'body',
            {
              message: 'Enter a valid ticket message (up to 5000 characters).',
            },
            { shouldFocus: true }
          )
          return
        }
        const data = new FormData()
        if (props.creating) data.set('title', values.title)
        data.set('body', values.body)
        files.forEach(({ file }) =>
          data.append(
            'images',
            file,
            file.type === 'image/png' ? 'screenshot.png' : 'screenshot.jpg'
          )
        )
        // Per-call callbacks stop when the submitting composer unmounts.
        send.mutate(data, { onSuccess: props.onSubmitted })
      })}
    >
      <FormNavigationGuard when={form.formState.isDirty || files.length > 0} />
      <fieldset
        disabled={send.isPending}
        aria-busy={send.isPending}
        className='min-w-0 space-y-4'
      >
        {props.creating && (
          <div className='space-y-2'>
            <Label htmlFor={`${id}-title`}>{t('Title')}</Label>
            <Input
              id={`${id}-title`}
              autoFocus
              aria-required
              aria-invalid={!!form.formState.errors.title}
              aria-describedby={
                form.formState.errors.title ? `${id}-title-err` : undefined
              }
              {...form.register('title')}
            />
            {form.formState.errors.title?.message && (
              <p
                id={`${id}-title-err`}
                role='alert'
                className='text-destructive text-sm'
              >
                {t(form.formState.errors.title.message)}
              </p>
            )}
          </div>
        )}
        <div className='space-y-2'>
          <Label htmlFor={`${id}-body`}>
            {props.creating ? t('Problem description') : t('Reply to ticket')}
          </Label>
          <Textarea
            id={`${id}-body`}
            rows={props.creating ? 5 : 3}
            aria-required={props.creating}
            aria-invalid={!!form.formState.errors.body}
            aria-describedby={
              form.formState.errors.body ? `${id}-body-err` : undefined
            }
            placeholder={
              props.creating
                ? t('Describe what happened…')
                : t('Write a reply…')
            }
            {...form.register('body')}
            onPaste={(e) => {
              const images = [...e.clipboardData.files]
              if (images.length) {
                e.preventDefault()
                addFiles(images)
              }
            }}
          />
          {form.formState.errors.body?.message && (
            <p
              id={`${id}-body-err`}
              role='alert'
              className='text-destructive text-sm'
            >
              {t(form.formState.errors.body.message)}
            </p>
          )}
        </div>
        {files.length > 0 && (
          <ul className='flex flex-wrap gap-2'>
            {files.map(({ file, key }, i) => (
              <li
                key={key}
                className='bg-muted rounded-control flex max-w-full items-center gap-2 px-2'
              >
                <span className='truncate text-xs'>{file.name}</span>
                <Button
                  type='button'
                  size='icon-sm'
                  variant='ghost'
                  aria-label={t('Remove screenshot {{number}}', {
                    number: i + 1,
                  })}
                  onClick={() => {
                    setFiles(files.filter((item) => item.key !== key))
                    setFileError('')
                  }}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div>
            <input
              aria-label={t('Add screenshots')}
              ref={picker}
              type='file'
              accept='image/png,image/jpeg'
              multiple
              className='hidden'
              onChange={(e) => {
                addFiles([...(e.currentTarget.files ?? [])])
                e.currentTarget.value = ''
              }}
            />
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => picker.current?.click()}
            >
              <ImagePlus />
              {t('Add screenshots')}
            </Button>
          </div>
          <Button type='submit' disabled={send.isPending}>
            {send.isPending ? <Spinner aria-hidden /> : <Send aria-hidden />}
            {send.isPending ? pendingLabel : submitLabel}
          </Button>
        </div>
        <p className='text-muted-foreground text-xs'>{t(fileHelp)}</p>
        {fileError && (
          <p role='alert' className='text-destructive text-sm'>
            {t(fileError)}
          </p>
        )}
      </fieldset>
    </form>
  )
}
