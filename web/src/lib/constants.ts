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
import defaultLogoUrl from '../../site-brand/or-logo.svg?url'

/**
 * Application-wide constants
 */

// System Configuration Defaults
export const DEFAULT_GROUP = 'Default' as const
export const DEFAULT_SYSTEM_NAME = 'New API'
export const FOOTER_YEAR_PATTERN = /^[1-9][0-9]{3}$/

// Separate the built-in option from administrator-created auto/Auto groups.
export const AUTO_GROUP = '@Auto'
export const DEFAULT_LOGO = defaultLogoUrl

// LocalStorage Keys
export const STORAGE_KEYS = {
  SYSTEM_NAME: 'system_name',
  LOGO: 'logo',
  FOOTER_HTML: 'footer_html',
} as const
