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
  AudioLines,
  Braces,
  Check,
  CodeXml,
  Image,
  MessageSquareText,
  Send,
  Sparkles,
} from 'lucide-react'
import {
  motion,
  useMotionValue,
  useTransform,
  type MotionValue,
} from 'motion/react'
import { useId } from 'react'

// All five poses share the same 720 × 660 coordinate system. Drawing the
// moving pieces in local coordinates keeps their edges aligned in reverse.
const stops = [0, 1, 2, 3, 4]
const deck =
  'M-193 -17 L-34 -108 Q0 -127 34 -108 L193 -17 Q223 0 193 17 L34 108 Q0 127 -34 108 L-193 17 Q-223 0 -193 -17Z'
const edge =
  'M-208 0 Q-208 8 -193 17 L-34 108 Q0 127 34 108 L193 17 Q208 8 208 0 V29 Q208 37 193 46 L34 137 Q0 156 -34 137 L-193 46 Q-208 37 -208 29Z'
const bevel =
  'M-208 0 Q-208 8 -193 17 L-34 108 Q0 127 34 108 L193 17 Q208 8 208 0'
const sparkle =
  'M-10 -89 C-15 -41 -41 -15 -89 -10 Q-105 0 -89 10 C-41 15 -15 41 -10 89 Q0 105 10 89 C15 41 41 15 89 10 Q105 0 89 -10 C41 -15 15 -41 10 -89 Q0 -105 -10 -89Z'

function GlassPlate({
  prefix,
  material,
}: {
  prefix: string
  material: string
}) {
  return (
    <>
      <defs>
        <linearGradient id={`${material}wall`}>
          <stop stopColor='var(--rim)' />
          <stop offset='.04' stopColor='var(--wall)' />
          <stop offset='.31' stopColor='var(--lit)' />
          <stop offset='.45' stopColor='var(--wall)' />
          <stop offset='.49' stopColor='var(--lit)' />
          <stop offset='.505' stopColor='#fff' stopOpacity='.95' />
          <stop offset='.54' stopColor='var(--wall)' />
          <stop offset='.73' stopColor='var(--depth)' />
          <stop offset='.94' stopColor='var(--wall)' />
          <stop offset='1' stopColor='var(--rim)' />
        </linearGradient>
        <linearGradient id={`${material}face`} x1='.23' y1='0' x2='.74' y2='1'>
          <stop stopColor='var(--rim)' />
          <stop offset='.26' stopColor='var(--lit)' />
          <stop offset='.6' stopColor='var(--face)' />
          <stop offset='1' stopColor='var(--lit)' />
        </linearGradient>
      </defs>
      <g>
        <path d={edge} fill={`url(#${material}wall)`} />
        <path
          d={bevel}
          transform='translate(0 28)'
          fill='none'
          stroke='var(--depth)'
          opacity='.46'
          strokeWidth='1.5'
        />
        <path
          d={bevel}
          transform='translate(0 24)'
          fill='none'
          stroke='var(--rim)'
          opacity='.55'
          strokeWidth='2'
        />
        <path
          d={deck}
          fill={`url(#${material}face)`}
          stroke='var(--rim)'
          strokeWidth='3'
        />
        <path
          d={deck}
          transform='scale(.94)'
          fill='none'
          stroke='var(--rim)'
          opacity='.85'
          strokeWidth='1.5'
        />
        <path d={deck} fill={`url(#${prefix}sheen)`} opacity='.67' />
        <path
          d={bevel}
          transform='translate(0 4)'
          fill='none'
          stroke='var(--rim)'
          opacity='.75'
          strokeWidth='2'
        />
      </g>
    </>
  )
}

function Materials({ prefix }: { prefix: string }) {
  return (
    <defs>
      <linearGradient id={`${prefix}sheen`} x1='0' y1='.6' x2='1' y2='.35'>
        <stop stopColor='white' stopOpacity='0' />
        <stop offset='.19' stopColor='white' stopOpacity='.34' />
        <stop offset='.44' stopColor='white' stopOpacity='0' />
        <stop offset='.66' stopColor='white' stopOpacity='0' />
        <stop offset='.81' stopColor='white' stopOpacity='.37' />
        <stop offset='.83' stopColor='white' stopOpacity='.1' />
        <stop offset='1' stopColor='white' stopOpacity='0' />
      </linearGradient>
      <linearGradient id={`${prefix}beam`} x1='.15' y1='0' x2='.85' y2='1'>
        <stop stopColor='#a8d8ff' />
        <stop offset='.36' stopColor='#528cdf' />
        <stop offset='.68' stopColor='#4769c4' />
        <stop offset='1' stopColor='#aa9cea' />
      </linearGradient>
      <linearGradient id={`${prefix}aurora`} x1='.04' y1='1' x2='1' y2='.08'>
        <stop stopColor='#7c9df7' stopOpacity='0' />
        <stop offset='.3' stopColor='#81aef4' />
        <stop offset='.7' stopColor='#a493e2' />
        <stop offset='1' stopColor='#beccff' stopOpacity='0' />
      </linearGradient>
      <radialGradient id={`${prefix}floor`}>
        <stop stopColor='var(--floor)' stopOpacity='.5' />
        <stop offset='1' stopColor='var(--floor)' stopOpacity='0' />
      </radialGradient>
      <radialGradient id={`${prefix}pearl`} cx='.26' cy='.18' r='.84'>
        <stop stopColor='white' />
        <stop offset='.32' stopColor='#cde7ff' />
        <stop offset='.78' stopColor='#7caaed' />
        <stop offset='1' stopColor='#b4c5f2' />
      </radialGradient>
      <linearGradient id={`${prefix}shine`} x1='0' x2='.7' y2='1'>
        <stop stopColor='var(--rim)' />
        <stop offset='.46' stopColor='var(--chip)' />
        <stop offset='1' stopColor='var(--lit)' />
      </linearGradient>
      <pattern
        id={`${prefix}matrix`}
        width='13'
        height='13'
        patternUnits='userSpaceOnUse'
      >
        <circle cx='6.5' cy='6.5' r='1.4' fill='var(--depth)' opacity='.35' />
      </pattern>
    </defs>
  )
}

const layers = [
  {
    color: 'iris',
    x: [0, 183, 159, 0, 0],
    y: [99, -106, -37, 126, 68],
    size: [0.97, 0.54, 0.58, 1, 0.94],
    Icon: MessageSquareText,
    ModelIcon: AudioLines,
  },
  {
    color: 'blue',
    x: [0, 0, -159, 0, 0],
    y: [1, 0, -37, 108, -1],
    size: [1, 0.54, 0.58, 1, 1],
    Icon: Braces,
    ModelIcon: MessageSquareText,
  },
  {
    color: 'ice',
    x: [0, -183, 0, 0, 0],
    y: [-104, 106, 69, 89, -70],
    size: [1, 0.54, 0.63, 1, 1],
    Icon: CodeXml,
    ModelIcon: Image,
  },
] as const

type PartProps = { prefix: string; progress: MotionValue<number> }

function Plate({ prefix, progress, index }: PartProps & { index: number }) {
  const layer = layers[index]
  const x = useTransform(progress, stops, [...layer.x])
  const y = useTransform(progress, stops, [...layer.y])
  const scale = useTransform(progress, stops, [...layer.size])
  const flowOpacity = useTransform(
    progress,
    [0, 0.55, 0.9, 1.15, 1.52],
    [0, 0, 1, 1, 0]
  )
  const shadowOpacity = useTransform(
    progress,
    stops,
    [0.78, 0.4, 0.35, 0.28, 0.72]
  )
  const markOpacity = useTransform(
    progress,
    [0, 0.48, 0.71, 3.3, 3.72, 4],
    [1, 0.7, 0, 0, 0.6, 1]
  )
  const markAngle = useTransform(progress, [0, 1, 3, 4], [0, 48, -40, 0])
  const success = useTransform(progress, [3.5, 3.9], [0, 1])
  const initial = useTransform(progress, [0.18, 0.65], [1, 0])
  const ModelIcon = layer.ModelIcon
  const modelOpacity = useTransform(
    progress,
    [1.4, 1.85, 2.14, 2.7],
    [0, 1, 1, 0]
  )
  return (
    <motion.g
      style={{ x, y, scale, transformOrigin: '0px 0px' }}
      className={`gateway-plate gateway-${layer.color}`}
    >
      <motion.ellipse
        rx='251'
        ry='131'
        cy='65'
        fill={`url(#${prefix}floor)`}
        style={{ opacity: shadowOpacity }}
      />
      <GlassPlate prefix={prefix} material={prefix + layer.color} />
      <path
        transform='scale(.86)'
        d={deck}
        fill={`url(#${prefix}matrix)`}
        opacity='.44'
      />
      <g transform='matrix(.9 -.51 0 1 110 72)'>
        {[0, 1, 2].map((i) => (
          <rect
            key={i}
            x={i * 15}
            y='0'
            rx='3'
            width='8'
            height='6'
            fill='var(--rim)'
          />
        ))}
      </g>
      {index === 2 && (
        <motion.g style={{ opacity: markOpacity }}>
          <g transform='scale(1 .58)'>
            <motion.g
              style={{
                rotate: markAngle,
                transformOrigin: '0px 0px',
                opacity: initial,
              }}
            >
              <path
                d={sparkle}
                transform='translate(0 9)'
                fill='var(--depth)'
                opacity='.56'
              />
              <path d={sparkle} fill='#3654a1' />
              <path
                d={sparkle}
                transform='translate(0 -6)'
                fill={`url(#${prefix}beam)`}
                stroke='#c4dfff'
                strokeWidth='1.7'
              />
              <path
                d={sparkle}
                transform='translate(79 -79) scale(.3)'
                fill={`url(#${prefix}beam)`}
              />
            </motion.g>
            <motion.g style={{ opacity: success }}>
              <Check
                x={-100}
                y={-100}
                width={200}
                height={200}
                strokeWidth={3}
                stroke={`url(#${prefix}beam)`}
              />
            </motion.g>
          </g>
        </motion.g>
      )}
      <motion.g style={{ opacity: flowOpacity }}>
        <layer.Icon
          transform='matrix(1 .04 0 .72 -57 -52)'
          width={114}
          height={114}
          color='var(--symbol)'
          strokeWidth={1.8}
        />
      </motion.g>
      <motion.g style={{ opacity: modelOpacity }}>
        <g
          className='gateway-model'
          data-capability={layer.color}
          transform='translate(0 -88)'
        >
          <rect
            x='-82'
            y='-74'
            width='164'
            height='166'
            rx='48'
            fill='var(--depth)'
            opacity='.7'
          />
          <rect
            x='-82'
            y='-82'
            width='164'
            height='166'
            rx='48'
            fill={`var(--badge-fill, url(#${prefix}shine))`}
            stroke='var(--rim)'
            strokeWidth='4'
          />
          <ModelIcon
            x={-44}
            y={-44}
            width={88}
            height={88}
            color='var(--badge-ink,var(--glyph))'
            strokeWidth={1.7}
          />
        </g>
      </motion.g>
    </motion.g>
  )
}

const chips = [
  { x: -251, y: -151, angle: -11, Icon: CodeXml, tone: 'ice' },
  { x: 246, y: -59, angle: 12, Icon: AudioLines, tone: 'iris' },
  { x: 221, y: 183, angle: 9, Icon: Image, tone: 'ice' },
  { x: -236, y: 133, angle: -9, Icon: MessageSquareText, tone: 'iris' },
]

function Satellites({ prefix, progress }: PartProps) {
  const scale = useTransform(progress, stops, [1, 0.77, 1.07, 0.95, 1.08])
  const rotate = useTransform(progress, stops, [0, 24, 60, 101, 130])
  const orbitOpacity = useTransform(progress, stops, [1, 0.46, 0.86, 0.4, 1])
  const opacity = useTransform(progress, [0, 0.68, 3.24, 3.8], [1, 0, 0, 1])
  const turn = useTransform(progress, stops, [0, 43, 90, 41, 0])
  const sweep = useTransform(progress, stops, [0.12, 0.48, 0.96, 0.6, 0.3])
  return (
    <>
      <motion.g
        style={{
          rotate,
          scale,
          opacity: orbitOpacity,
          transformOrigin: '0px 0px',
        }}
      >
        <g transform='rotate(-24)' fill='none' stroke={`url(#${prefix}aurora)`}>
          <ellipse rx='331' ry='200' strokeWidth='1.4' opacity='.54' />
          <ellipse
            rx='344'
            ry='216'
            strokeWidth='1.8'
            strokeDasharray='1 9'
            strokeLinecap='round'
            opacity='.83'
          />
          <motion.path
            d='M-331 0 A331 200 0 1 1 331 0'
            style={{ pathLength: sweep }}
            strokeWidth='3'
            strokeLinecap='round'
          />
          <circle
            cx='-311'
            cy='68'
            r='12'
            fill={`url(#${prefix}pearl)`}
            stroke='none'
          />
          <circle
            cx='131'
            cy='-184'
            r='8'
            fill={`url(#${prefix}pearl)`}
            stroke='none'
          />
          <circle cx='9' cy='200' r='6' fill='var(--rim)' strokeWidth='2' />
        </g>
      </motion.g>
      <motion.g style={{ opacity, rotate: turn, transformOrigin: '0px 0px' }}>
        {chips.map(({ x, y, angle, Icon, tone }) => (
          <g
            key={x}
            transform={`translate(${x} ${y}) rotate(${angle})`}
            className={`gateway-${tone}`}
          >
            <ellipse
              cy='35'
              rx='62'
              ry='33'
              fill={`url(#${prefix}floor)`}
              opacity='.46'
            />
            <rect
              x='-39'
              y='-33'
              width='78'
              height='78'
              rx='23'
              fill={`url(#${prefix}${tone}wall)`}
            />
            <rect
              x='-39'
              y='-39'
              width='78'
              height='78'
              rx='23'
              fill={`url(#${prefix}shine)`}
              stroke='var(--rim)'
              strokeWidth='2.5'
            />
            <Icon
              x={-18}
              y={-18}
              width={36}
              height={36}
              color='var(--glyph)'
              strokeWidth={1.9}
            />
          </g>
        ))}
      </motion.g>
    </>
  )
}

function Signals({ prefix, progress }: PartProps) {
  const flow = useTransform(progress, [0.36, 0.9, 1.17, 1.6], [0, 1, 1, 0])
  const chart = useTransform(progress, [2.36, 2.91, 3.17, 3.68], [0, 1, 1, 0])
  const reveal = useTransform(progress, [2.46, 2.98], [0, 1])
  const marker = useTransform(progress, [2.96, 3], [0, 1])
  const grow = useTransform(
    progress,
    [2.36, 3, 3.25, 3.71],
    [0.08, 1, 0.95, 0.08]
  )
  const flightX = useTransform(progress, [0.45, 1.55], [-218, 211])
  const flightY = useTransform(progress, [0.45, 1.55], [21, -229])
  return (
    <>
      <motion.g style={{ opacity: flow }}>
        <path
          d='M-232 29 L213 -230'
          stroke='var(--rim)'
          strokeWidth='6'
          strokeLinecap='round'
        />
        <path
          d='M-232 29 L213 -230'
          stroke={`url(#${prefix}aurora)`}
          strokeWidth='4'
          strokeDasharray='6 12'
          strokeLinecap='round'
        />
        {[-1, 0, 1].map((i) => (
          <g key={i} transform={`translate(${183 * i} ${-107 * i - 106})`}>
            <path
              d='M0 0 V45'
              stroke='var(--glyph)'
              strokeOpacity='.5'
              strokeDasharray='4 5'
              strokeWidth='2'
            />
            <circle
              r='10'
              fill='var(--glyph)'
              stroke='var(--rim)'
              strokeWidth='4'
            />
          </g>
        ))}
        <motion.g style={{ x: flightX, y: flightY }}>
          <circle r='33' fill='var(--glyph)' />
          <Send x={-16} y={-16} width={32} height={32} color='var(--card)' />
        </motion.g>
      </motion.g>
      <motion.g style={{ opacity: chart }}>
        <motion.g style={{ scaleY: grow, transformOrigin: '0px 95px' }}>
          {[67, 107, 91, 135, 190, 157, 221, 249, 216, 270].map((h, i) => (
            <g
              key={h}
              transform={`translate(${i * 32 - 144} ${91 - Math.abs(5 - i) * 2})`}
            >
              <rect
                x='-12'
                y={-h}
                width='24'
                height={h}
                rx='12'
                fill={`url(#${prefix}beam)`}
                opacity={0.59 + i * 0.04}
              />
              <rect
                x='-8'
                y={-h + 7}
                width='4'
                height={h - 14}
                rx='2'
                fill='white'
                opacity='.38'
              />
            </g>
          ))}
        </motion.g>
        <motion.path
          d='M-213 3 Q-150 -98 -98 -79 T-14 -134 T59 -195 T136 -217 Q164 -229 192 -260'
          style={{ pathLength: reveal }}
          fill='none'
          stroke='var(--glyph)'
          strokeWidth='6'
          strokeLinecap='round'
        />
        <motion.circle
          style={{ opacity: marker }}
          cx='192'
          cy='-260'
          r='14'
          fill='var(--glyph)'
          stroke='var(--rim)'
          strokeWidth='6'
        />
      </motion.g>
    </>
  )
}

export function GatewayScene(
  props:
    | { progress: MotionValue<number>; frame?: never }
    | { frame: number; progress?: never }
) {
  const prefix = useId().replaceAll(':', '')
  const frame = useMotionValue(props.frame ?? 0)
  const progress = props.progress ?? frame
  return (
    <div className='home-visual' aria-hidden='true'>
      <svg
        viewBox='0 0 720 660'
        fill='none'
        focusable='false'
        className='gateway-ice'
      >
        <Materials prefix={prefix} />
        <g transform='translate(360 330)'>
          <ellipse
            cy='204'
            rx='285'
            ry='106'
            fill={`url(#${prefix}floor)`}
            opacity='.65'
          />
          <Satellites prefix={prefix} progress={progress} />
          {layers.map((layer, index) => (
            <Plate
              key={layer.color}
              index={index}
              prefix={prefix}
              progress={progress}
            />
          ))}
          <Signals prefix={prefix} progress={progress} />
          <Sparkles
            color='var(--glyph)'
            x={-175}
            y={-239}
            width={30}
            height={30}
            strokeWidth={1.25}
          />
        </g>
      </svg>
    </div>
  )
}
