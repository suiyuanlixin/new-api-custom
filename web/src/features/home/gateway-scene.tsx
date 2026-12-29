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
import {
  ChartNoAxesColumn,
  CircleCheck,
  CodeXml,
  Timer,
  type LucideIcon,
} from 'lucide-react'
import {
  motion,
  useMotionValue,
  useTransform,
  type MotionValue,
} from 'motion/react'
import { useContext, useEffect, type RefObject } from 'react'

import { getLobeIcon } from '@/lib/lobe-icon'

import {
  examples,
  SharedStage,
  routes,
  trendPath,
  type Sample,
  type Journey,
} from './demo'

// The same three flat silhouettes travel between the chapter layouts.
function Emblem({
  sample,
  progress,
  icon: Icon,
  routeIcon: RouteIcon,
  statIcon: StatIcon,
}: {
  sample: Sample
  progress?: MotionValue<number>
  icon?: LucideIcon
  routeIcon?: LucideIcon
  statIcon?: LucideIcon
}) {
  const still = useMotionValue(0)
  const rotate = useTransform(
    progress ?? still,
    [0, 1, 2, 3, 4],
    [-12, 18, -24, 10, 45]
  )
  const brand = useTransform(
    progress ?? still,
    [1.28, 1.39, 3.45, 3.56],
    [1, 0, 0, 1]
  )
  const routing = useTransform(
    progress ?? still,
    [1.4, 1.52, 2.22, 2.34],
    [0, 1, 1, 0]
  )
  const metrics = useTransform(
    progress ?? still,
    [2.35, 2.47, 3.33, 3.44],
    [0, 1, 1, 0]
  )
  return (
    <span className='home-emblem' data-motif={sample.motif} aria-hidden>
      <motion.svg
        viewBox='-100 -100 200 200'
        fill='currentColor'
        style={{ rotate }}
        className='home-silhouette'
      >
        {sample.motif === 'bloom' &&
          Array.from({ length: 6 }, (_, i) => (
            <rect
              key={i}
              x='-29'
              y='-99'
              width='58'
              height='198'
              rx='29'
              transform={`rotate(${i * 30})`}
            />
          ))}
        {sample.motif === 'pebble' && (
          <path d='M-87 -50 Q-69 -95 -20 -94 L42 -84 Q87 -76 94 -32 Q102 19 69 63 Q43 96 -15 96 Q-70 95 -89 44 Q-105 0 -87 -50Z' />
        )}
        {sample.motif === 'spark' && (
          <path d='M-14 -88 Q0 -109 14 -88 Q36 -55 70 -54 Q98 -53 91 -26 Q80 8 95 36 Q105 62 77 67 Q44 68 20 91 Q0 110 -20 91 Q-44 68 -77 67 Q-105 62 -95 36 Q-80 8 -91 -26 Q-98 -53 -70 -54 Q-36 -55 -14 -88Z' />
        )}
      </motion.svg>
      <motion.span
        className='home-brand'
        style={RouteIcon ? { opacity: brand } : undefined}
      >
        {Icon ? <Icon /> : getLobeIcon(sample.name, 64)}
      </motion.span>
      {RouteIcon && (
        <motion.span className='home-brand' style={{ opacity: routing }}>
          <RouteIcon />
        </motion.span>
      )}
      {StatIcon && (
        <motion.span className='home-brand' style={{ opacity: metrics }}>
          <StatIcon />
        </motion.span>
      )}
    </span>
  )
}

export function Spot({ sample, icon }: { sample: Sample; icon?: LucideIcon }) {
  const shared = useContext(SharedStage)
  return (
    <span aria-hidden className='home-spot' data-spot={sample.motif}>
      {!shared && <Emblem sample={sample} icon={icon} />}
    </span>
  )
}

export function Confetti() {
  return (
    <div className='home-confetti' aria-hidden>
      <svg className='home-fan' viewBox='0 0 200 200'>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <rect
            key={i}
            x='85'
            y='2'
            width='30'
            height='196'
            rx='15'
            fill='currentColor'
            transform={`rotate(${22.5 * i} 100 100)`}
          />
        ))}
        <circle cx='100' cy='100' r='28' fill='var(--paper)' />
      </svg>
      <svg className='home-rainbow' viewBox='0 0 200 200' fill='none'>
        {[92, 71, 50, 29].map((r) => (
          <path
            key={r}
            d={`M${100 - r} 100 a${r} ${r} 0 0 1 ${2 * r} 0 v85`}
            stroke='currentColor'
            strokeWidth='13'
            strokeLinecap='round'
          />
        ))}
      </svg>
      <svg className='home-petals' viewBox='0 0 200 200'>
        <path
          d='M0 0H96V96Q0 96 0 0ZM104 96V0Q200 0 200 96ZM0 104Q96 104 96 200H0ZM104 200V104H200Q200 200 104 200Z'
          fill='currentColor'
        />
      </svg>
      <svg className='home-wave' viewBox='0 0 180 50' fill='none'>
        <path
          d='M8 34Q22 2 36 25T64 25T92 25T120 25T148 25T172 19'
          stroke='currentColor'
          strokeWidth='12'
          strokeLinecap='round'
        />
      </svg>
      <i className='home-star' />
      <i className='home-star' />
      <i className='home-seed' />
      <i className='home-seed' />
    </div>
  )
}

type StageProps = Journey & {
  track: RefObject<HTMLDivElement | null>
  progress: MotionValue<number>
}
type Frame = { x: number; y: number; width: number; height: number }
type Scene = {
  marks: Record<Sample['motif'], Frame[]>
  route: Frame
  chart: Frame
  tiles: Frame[]
  terminal: Frame
  width: number
  height: number
}

function frameOf(slot: Element): Frame {
  const rect = slot.getBoundingClientRect()
  const canvas = slot.closest('.home-inner')?.getBoundingClientRect() ?? rect
  return {
    x: rect.left - canvas.left,
    y: rect.top - canvas.top,
    width: rect.width,
    height: rect.height,
  }
}

function Traveler({
  sample,
  progress,
  model,
  scene,
}: Pick<StageProps, 'progress' | 'model'> & {
  sample: Sample
  scene: MotionValue<Scene | null>
}) {
  const index = examples.indexOf(sample)
  const first = examples.find((item) => item !== model) === sample
  const routeIcon = first ? CodeXml : CircleCheck
  const statIcon = first ? Timer : ChartNoAxesColumn
  const transform = useTransform(() => {
    const layout = scene.get()
    const t = Math.max(0, Math.min(4, progress.get()))
    if (!layout) return 'scale(0)'
    const poses = layout.marks[sample.motif]
    const from = Math.min(Math.floor(t), 3)
    const a = poses[from]
    const b = poses[from + 1]
    if (!a || !b) return 'scale(0)'
    const fraction = Math.min(1, Math.max(0, (t - from - 0.23) / 0.54))
    const spread = Math.sin(Math.PI * fraction) ** 2
    // Give the marks their own lanes when two chapters trade positions.
    const lane =
      layout.width * (from === 3 ? 0.35 + index * 0.15 : 0.23 + index * 0.27)
    // Separate crossing paths when the selected model changes columns.
    const arc = index === 1 ? -0.13 : 0.08
    const elevation = from === 0 || from === 3 ? 0.46 : 0.45 + arc
    const lift = Math.sin(2 * Math.PI * fraction) * spread * layout.height * arc
    const betweenX =
      a.x + a.width / 2 + (b.x + b.width / 2 - a.x - a.width / 2) * fraction
    const betweenY =
      a.y + a.height / 2 + (b.y + b.height / 2 - a.y - a.height / 2) * fraction
    const size =
      (a.width + (b.width - a.width) * fraction) * (1 - spread) +
      Math.min(
        layout.height * 0.23,
        layout.width * (from === 3 ? 0.095 : 0.14)
      ) *
        spread
    const x = betweenX * (1 - spread) + lane * spread
    const y =
      betweenY * (1 - spread) + layout.height * elevation * spread + lift
    return `translate(${x - size / 2}px,${y - size / 2}px) scale(${size / 200})`
  })
  return (
    <motion.div style={{ transform }} className='home-traveler'>
      <Emblem
        sample={sample}
        progress={progress}
        routeIcon={model === sample ? undefined : routeIcon}
        statIcon={model === sample ? undefined : statIcon}
      />
    </motion.div>
  )
}

function ConnectingLine({
  progress,
  scene,
  failover,
}: {
  progress: MotionValue<number>
  scene: MotionValue<Scene | null>
  failover: boolean
}) {
  const opacity = useTransform(progress, [2.12, 2.42, 2.58, 2.88], [0, 1, 1, 0])
  const d = useTransform(
    progress,
    [2.12, 2.88],
    [routes[failover ? 1 : 0], trendPath(failover)]
  )
  const transform = useTransform(() => {
    const layout = scene.get()
    const t = Math.max(0, Math.min(1, (progress.get() - 2.12) / 0.76))
    if (!layout) return 'scale(0)'
    const { route, chart } = layout
    const stretch = Math.sin(Math.PI * t) ** 2
    const blend = (k: keyof Frame, mid: number) =>
      (route[k] * (1 - t) + chart[k] * t) * (1 - stretch) + mid * stretch
    return `translate(${blend('x', layout.width * 0.1)}px,${blend('y', layout.height * 0.34)}px) scale(${blend('width', layout.width * 0.8) / 1000},${blend('height', layout.height * 0.32) / 240})`
  })
  return (
    <motion.svg
      className='home-ribbon'
      width='1000'
      height='240'
      style={{ opacity, transform }}
    >
      <motion.path
        d={d}
        fill='none'
        stroke='currentColor'
        strokeWidth={4}
        vectorEffect='non-scaling-stroke'
        strokeLinecap='round'
      />
    </motion.svg>
  )
}

// The dashboard surfaces converge on the measured code block, even when
// long translated text or a custom endpoint changes its height.
function MergingTile({
  scene,
  progress,
  index,
}: {
  scene: MotionValue<Scene | null>
  progress: MotionValue<number>
  index: number
}) {
  const opacity = useTransform(
    progress,
    [3.22, 3.41, 3.58, 3.76],
    [0, 0.88, 0.88, 0]
  )
  const transform = useTransform(() => {
    const layout = scene.get()
    const t = Math.min(1, Math.max(0, (progress.get() - 3.25) / 0.43))
    const start = layout?.tiles[index]
    if (!layout || !start) return 'scale(0)'
    const end = layout.terminal
    const mix = (key: keyof Frame) => start[key] + (end[key] - start[key]) * t
    return `translate(${mix('x')}px,${mix('y')}px) scale(${mix('width') / 480},${mix('height') / 240})`
  })
  return (
    <motion.div className='home-merging-tile' style={{ opacity, transform }} />
  )
}

export function GatewayScene({ model, progress, track, failover }: StageProps) {
  const scene = useMotionValue<Scene | null>(null)
  useEffect(() => {
    const root = track.current
    const canvas = root?.querySelector('.home-stage')
    const route = root?.querySelector('.home-branches>svg')
    const chart = root?.querySelector('.home-plot svg')
    const terminal = root?.querySelector('.home-terminal')
    if (!root || !canvas || !route || !chart || !terminal) return
    const tiles = [
      ...root.querySelectorAll('.home-trend,.home-metrics>div,.home-health'),
    ]
    const measure = () => {
      const { width, height } = canvas.getBoundingClientRect()
      const marks: Scene['marks'] = { bloom: [], pebble: [], spark: [] }
      for (const node of root.querySelectorAll<HTMLElement>('[data-spot]')) {
        const motif = node.dataset.spot as Sample['motif']
        marks[motif].push(frameOf(node))
      }
      scene.set({
        width,
        height,
        marks,
        route: frameOf(route),
        chart: frameOf(chart),
        terminal: frameOf(terminal),
        tiles: tiles.map(frameOf),
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const element of root.querySelectorAll(
      '.home-inner,.home-spot,.home-gallery>button,.home-inner>div,.home-plot,.home-terminal'
    )) {
      observer.observe(element)
    }
    return () => observer.disconnect()
  }, [scene, track, model])

  return (
    <div className='home-stage' aria-hidden>
      <div className='home-merge'>
        {[0, 1, 2, 3].map((index) => (
          <MergingTile
            scene={scene}
            progress={progress}
            index={index}
            key={index}
          />
        ))}
      </div>
      <ConnectingLine scene={scene} failover={failover} progress={progress} />
      {examples.map((sample) => (
        <Traveler
          key={sample.id}
          scene={scene}
          sample={sample}
          model={model}
          progress={progress}
        />
      ))}
    </div>
  )
}
