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
import { createContext, useContext, useEffect, useState } from 'react'

const FontRevisionContext = createContext(0)

/** Canvas keeps its own text metrics. Notify all mounted charts when webfonts replace fallbacks. */
export function FontProvider({ children }: { children: React.ReactNode }) {
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const faces = document.fonts
    if (!faces) return
    const onLoad = () => setRevision((previous) => previous + 1)
    faces.addEventListener('loadingdone', onLoad)
    return () => faces.removeEventListener('loadingdone', onLoad)
  }, [])

  return <FontRevisionContext value={revision}>{children}</FontRevisionContext>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useFontRevision = () => useContext(FontRevisionContext)
