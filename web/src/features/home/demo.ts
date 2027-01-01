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
import { createContext } from 'react'

// Reduced motion keeps every emblem in its own panel.
export const SharedStage = createContext(false)

// Local illustrations only. These are neither service metrics nor a model catalog.
export const examples = [
  {
    id: 'gpt-6.3-astra',
    name: 'OpenAI',
    motif: 'bloom',
    time: 328,
    tokens: 1280,
    trend: [4, 6, 4, 7, 5, 8, 7, 11, 8, 10, 13, 12],
  },
  {
    id: 'claude-fable-5.2',
    name: 'Claude',
    motif: 'pebble',
    time: 415,
    tokens: 1632,
    trend: [4, 3, 6, 8, 6, 5, 9, 8, 11, 10, 9, 13],
  },
  {
    id: 'gemini-4-carbon',
    name: 'Gemini',
    motif: 'spark',
    time: 274,
    tokens: 896,
    trend: [3, 5, 4, 8, 9, 5, 7, 9, 12, 9, 11, 10],
  },
] as const

export type Sample = (typeof examples)[number]

// Pair the selected model with the trend and the other tones with the metrics.
export function insightSamples(model: Sample) {
  const [latency, usage] = examples.filter((sample) => sample !== model)
  return [model, latency, usage] as const
}

export type Journey = {
  model: Sample
  failover: boolean
}

// Each branch links the gateway and response through one channel.
export const routes = [
  'M0 120 C185 120 115 28 320 28 S730 28 760 28 C885 28 820 120 1000 120',
  'M0 120 C185 120 115 120 320 120 S730 120 760 120 C885 120 820 120 1000 120',
  'M0 120 C185 120 115 212 320 212 S730 212 760 212 C885 212 820 120 1000 120',
]

// Each curve joins the vertical spine to the center of its channel.
export const verticalRoutes = [37, 120, 203].map(
  (y) =>
    `M0 0 C0 ${y - 8} 0 ${y} 420 ${y} S720 ${y} 840 ${y} C900 ${y} 950 ${y} 1000 ${y}`
)
