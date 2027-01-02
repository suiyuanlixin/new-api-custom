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
import { useContext, useLayoutEffect, useRef } from 'react'

import { getLobeIcon } from '@/lib/lobe-icon'

import { examples, insightSamples, SharedStage, type Sample } from './demo'

type EmblemProps = { sample: Sample; icon?: LucideIcon }

function Emblem({
  sample,
  icon: Icon,
  position,
  routeIcon: RouteIcon,
  metricIcon: MetricIcon,
}: EmblemProps & {
  position?: MotionValue<number>
  routeIcon?: LucideIcon
  metricIcon?: LucideIcon
}) {
  const still = useMotionValue(0)
  const progress = position ?? still
  const rotate = useTransform(progress, [0, 1, 2, 3, 4], [-12, 18, -24, 10, 45])
  const emphasis = useTransform(progress, [0, 1, 2], [1, 1.045, 1])
  // Both glyphs share the silhouette during a handoff, including in reverse.
  const brand = useTransform(progress, [1.36, 1.6, 3.32, 3.6], [1, 0, 0, 1])
  const route = useTransform(progress, [1.36, 1.6, 2.36, 2.6], [0, 1, 1, 0])
  const metric = useTransform(progress, [2.36, 2.6, 3.32, 3.6], [0, 1, 1, 0])
  return (
    <motion.span
      className='home-emblem'
      data-motif={sample.motif}
      aria-hidden
      style={{ scale: RouteIcon ? 1 : emphasis }}
    >
      <motion.svg
        style={{ rotate }}
        viewBox='-100 -100 200 200'
        fill='currentColor'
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
        style={{ opacity: RouteIcon ? brand : 1 }}
      >
        {Icon ? <Icon /> : getLobeIcon(sample.name, 64, 'inherit')}
      </motion.span>
      {RouteIcon && (
        <motion.span className='home-brand' style={{ opacity: route }}>
          <RouteIcon />
        </motion.span>
      )}
      {MetricIcon && (
        <motion.span className='home-brand' style={{ opacity: metric }}>
          <MetricIcon />
        </motion.span>
      )}
    </motion.span>
  )
}

export function Spot({ sample, icon }: EmblemProps) {
  const shared = useContext(SharedStage)
  return (
    <span
      aria-hidden
      className='home-spot'
      data-spot={sample.motif}
      data-anchor={shared}
    >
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
      <i className='home-star home-star-mint' />
      <i className='home-seed' />
      <i className='home-seed home-seed-mint' />
    </div>
  )
}

type StageProps = {
  position: MotionValue<number>
  readingOffset: MotionValue<number>
  model: Sample
  vertical: boolean
}
type Frame = { x: number; y: number; size: number }
type Anchors = {
  marks: Record<Sample['motif'], Frame[]>
  width: number
  height: number
  vertical: boolean
}

function Traveler({
  sample,
  anchors,
  position,
  readingOffset,
  model,
}: Pick<StageProps, 'position' | 'readingOffset' | 'model'> & {
  sample: Sample
  anchors: MotionValue<Anchors | null>
}) {
  const selected = model === sample
  const firstStandby = insightSamples(model)[1] === sample
  const order = examples.indexOf(sample)
  const mobileBend = [0, 0.99, -0.99][order]
  const crossing = model !== examples[1]
  const routeIcon = firstStandby ? CodeXml : CircleCheck
  const metricIcon = firstStandby ? Timer : ChartNoAxesColumn
  const transform = useTransform(() => {
    const scene = anchors.get()
    const poses = scene?.marks[sample.motif]
    const t = position.get()
    const offset = readingOffset.get()
    const index = Math.floor(t)
    const from = poses?.[index]
    if (!scene || !from) return 'scale(0)'
    const to = poses?.[index + 1] ?? from
    const { width, height, vertical } = scene
    const progress = t - index
    if (index === 0) {
      // Bend a single path toward each card. Both axes must keep moving
      // toward the destination, even when the marks change order on mobile.
      const travel = vertical
        ? progress + progress ** 3 * (1 - progress)
        : progress
      const bend = travel * (1 - travel)
      const across = travel + bend * (vertical ? mobileBend : 0.86)
      const along = travel + bend * (vertical ? 0.48 : 0.1)
      const startX = from.x + from.size / 2
      const startY = from.y + from.size / 2 - offset
      const x = startX + (to.x + to.size / 2 - startX) * across
      const y = startY + (to.y + to.size / 2 - startY) * along
      const size = from.size + (to.size - from.size) * travel
      return `translate3d(${x - size / 2}px,${y - size / 2}px,0) scale(${size / 200})`
    }
    let phase = progress
    if (index === 3) {
      // Give the closing arc time to settle before the code is revealed.
      phase = Math.min(1, Math.max(0, (progress - 0.04) / 0.86))
    } else if (vertical) {
      // Ease into and out of the narrow mobile nodes before their text appears.
      const distance = index === 1 ? 1 - progress : progress
      const eased = distance ** 2 * (2 - distance)
      phase = index === 1 ? 1 - eased : eased
    }
    if (index === 3 && vertical) {
      // Keep the original diagonal formation. Fan out before changing
      // vertical order, then reverse that motion into the compact row.
      const departing = phase < 0.5
      const anchor = departing ? from : to
      const travel = Math.min(phase, 1 - phase) * 2
      const across = Math.sin((Math.min(1, travel * 1.5) * Math.PI) / 2) ** 2
      const along = Math.sin((Math.max(0, travel - 0.2) * Math.PI) / 1.6) ** 2
      const startX = anchor.x + anchor.size / 2
      const startY = anchor.y + anchor.size / 2 - (departing ? offset : 0)
      const x = startX + (width * (0.21 + order * 0.29) - startX) * across
      const y = startY + (height * (0.36 + order * 0.16) - startY) * along
      const size =
        anchor.size +
        (Math.min(width * 0.21, height * 0.19) - anchor.size) * along
      return `translate3d(${x - size / 2}px,${y - size / 2}px,0) scale(${size / 200})`
    }
    const bow = Math.sin(Math.PI * phase)
    const startY = from.y - offset
    // Separate the marks before the gateway and application trade places.
    const along = index === 2 ? phase * phase : phase
    let x = from.x + (to.x - from.x) * (vertical ? phase : along)
    let y = startY + (to.y - startY) * (vertical ? along : phase)
    // Give small metric icons a little more presence between their slots.
    const size = from.size + (to.size - from.size) * phase
    let lift =
      Math.max(0, Math.min(width * 0.15, height * 0.12) - size) * bow ** 2
    if (index === 3) {
      // Gather the marks at the original midpoints. On the way out of
      // the dashboard, separate by metric first, then by brand.
      const spread = bow ** 2
      const midX = width * (0.35 + order * 0.15)
      const midY = height * 0.46
      const midSize = Math.min(width * 0.095, height * 0.23)
      const entry = Number(!selected) * (firstStandby ? -0.15 : 0.15)
      const exit = order === 1 ? -0.08 : 0.05
      const blend = Math.max(0, Math.min(1, (phase - 0.35) / 0.3))
      const arc = entry + (exit - entry) * blend
      x += (midX - x - size / 2) * spread
      y +=
        (midY - y - size / 2) * spread +
        Math.sin(2 * Math.PI * phase) * bow * arc * height
      lift = (midSize - size) * spread ** 2
    } else if (vertical) {
      // Split the two crossing marks horizontally when the list reorders.
      const reach = Math.min(width * 0.35, 185)
      if (index === 1) {
        const lane = firstStandby ? 0 : 0.36
        x += reach * (selected ? 0.9 : lane) * bow * (crossing ? 1 : 0.22)
      } else if (index === 2) {
        x += (selected ? 0.48 : -0.12) * reach * bow
        y += (selected ? 0.018 : -0.018) * height * bow
      }
    } else {
      const reach = Math.min(Math.max(height * 0.12, 66), width * 0.145)
      if (index === 1) {
        y += (selected ? -1 : 0.68) * reach * bow * (crossing ? 1 : 0.42)
      } else if (index === 2) {
        y += (selected ? -0.7 : 0.75) * reach * bow
      }
    }
    return `translate3d(${x - lift / 2}px,${y - lift / 2}px,0) scale(${(size + lift) / 200})`
  })
  return (
    <motion.div style={{ transform }} className='home-traveler'>
      <Emblem
        sample={sample}
        position={position}
        routeIcon={selected ? undefined : routeIcon}
        metricIcon={selected ? undefined : metricIcon}
      />
    </motion.div>
  )
}

export function GatewayScene(props: StageProps) {
  const anchors = useMotionValue<Anchors | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const { model, vertical } = props
  useLayoutEffect(() => {
    const canvas = stage.current
    const root = canvas?.parentElement
    if (!root || !canvas) return
    const measure = () => {
      const marks: Anchors['marks'] = { bloom: [], pebble: [], spark: [] }
      const { width, height } = canvas.getBoundingClientRect()
      for (const panel of root.querySelectorAll('.home-inner')) {
        const origin = panel.getBoundingClientRect()
        // A resize can catch the metrics panel scaled down on its way out.
        // Store its full-size coordinates for the reverse journey.
        const scale = width && origin.width ? width / origin.width : 1
        for (const slot of panel.querySelectorAll<HTMLElement>(
          '[data-anchor=true]'
        )) {
          const rect = slot.getBoundingClientRect()
          const motif = slot.dataset.spot as Sample['motif']
          marks[motif].push({
            x: (rect.left - origin.left) * scale,
            y: (rect.top - origin.top) * scale,
            size: rect.width * scale,
          })
        }
      }
      anchors.set({ marks, width, height, vertical })
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const element of root.querySelectorAll(
      '.home-inner, .home-inner > div, .home-node, .home-spot, .home-gallery-title, .home-trend-header'
    )) {
      observer.observe(element)
    }
    return () => observer.disconnect()
  }, [anchors, model, vertical])

  return (
    <div ref={stage} className='home-stage' aria-hidden>
      {examples.map((sample) => (
        <Traveler
          key={sample.id}
          sample={sample}
          anchors={anchors}
          model={model}
          position={props.position}
          readingOffset={props.readingOffset}
        />
      ))}
    </div>
  )
}
