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

import { useState } from 'react'

function parseEntries<T extends { id: number }>(data: string): T[] {
  try {
    const entries = JSON.parse(data || '[]')
    if (!Array.isArray(entries)) return []
    return entries.map((entry, index) => ({
      ...entry,
      id: entry.id || index + 1,
    }))
  } catch {
    return []
  }
}

// Keep edits in the parent while an individual entry is shown full-screen.
export function useContentDraft<T extends { id: number }>(
  data: string,
  enabled: boolean
) {
  const [source, setSource] = useState(data)
  const [entries, setEntries] = useState(() => parseEntries<T>(data))
  const [hasChanges, setHasChanges] = useState(false)
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [originalEnabled, setOriginalEnabled] = useState(enabled)
  const [isEnabled, setIsEnabled] = useState(enabled)
  if (originalEnabled !== enabled) {
    setOriginalEnabled(enabled)
    setIsEnabled(enabled)
  }
  if (source !== data && !hasChanges) {
    setSource(data)
    setEntries(parseEntries<T>(data))
    setSelectedIds([])
  }
  return {
    entries,
    setEntries,
    isEnabled,
    setIsEnabled,
    hasChanges,
    setHasChanges,
    selectedIds,
    setSelectedIds,
  }
}
