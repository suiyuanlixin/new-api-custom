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
import { useEffect, useRef } from 'react'
import type { DefaultValues, FieldValues, UseFormReturn } from 'react-hook-form'

function isSettingsGroup(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

// The server may normalize a field or return newer values from other editors.
// Only reapply changes made since submission. Keep lists atomic because their
// positions no longer identify the same entries after an insertion or removal.
function mergeSettingsDraft(
  submitted: Record<string, unknown>,
  current: Record<string, unknown>,
  saved: Record<string, unknown>
): Record<string, unknown> {
  const merged = { ...saved }
  for (const key of new Set([
    ...Object.keys(submitted),
    ...Object.keys(current),
  ])) {
    const before = submitted[key]
    const draft = current[key]
    const baseline = saved[key]
    if (JSON.stringify(before) === JSON.stringify(draft)) continue
    if (!Object.hasOwn(current, key)) {
      delete merged[key]
    } else if (
      isSettingsGroup(before) &&
      isSettingsGroup(draft) &&
      isSettingsGroup(baseline)
    ) {
      merged[key] = mergeSettingsDraft(before, draft, baseline)
    } else {
      merged[key] = draft
    }
  }
  return merged
}

export function resetAfterSettingsSave<T extends FieldValues>(
  form: Pick<UseFormReturn<T>, 'getValues' | 'reset'>,
  submitted: string,
  saved: T
) {
  const current = form.getValues()
  form.reset(saved)
  if (JSON.stringify(current) !== submitted) {
    const draft = mergeSettingsDraft(JSON.parse(submitted), current, saved)
    form.reset(draft as T, { keepDefaultValues: true })
  }
}

/**
 * Reset a react-hook-form instance whenever the provided default values change.
 * Guards against naively resetting on every render by tracking the last
 * serialized snapshot of the defaults.
 */
export function useResetForm<TFieldValues extends FieldValues>(
  form: UseFormReturn<TFieldValues>,
  values: DefaultValues<TFieldValues> | undefined,
  options?: { keepDirtyValues?: boolean }
) {
  const lastSerializedDefaults = useRef<string | null>(null)
  const keepDirtyValues =
    options?.keepDirtyValues &&
    Object.keys(form.formState.dirtyFields).length > 0

  useEffect(() => {
    if (!values) return

    const serializedDefaults = JSON.stringify(values)
    if (serializedDefaults === lastSerializedDefaults.current) {
      return
    }

    form.reset(values, { keepDirtyValues })
    lastSerializedDefaults.current = serializedDefaults
  }, [values, form, keepDirtyValues])
}
