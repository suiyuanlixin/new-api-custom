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
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Braces,
  ChartNoAxesCombined,
  Images,
  Layers,
  MessageSquareText,
  Route,
  ScanLine,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { formatBaseBillingAmount } from '@/lib/currency'

import { GatewayEntry, type Destinations } from './gateway-entry'
import type { Chapter } from './use-chapters'

// Illustrative token prices only. No model, vendor or live tariff is implied.
const examples = [
  { labelKey: 'Text', icon: MessageSquareText, price: '0.50' },
  { labelKey: 'Image', icon: Images, price: '1.50' },
  { labelKey: 'Audio', icon: AudioLines, price: '2.00' },
] as const

function PricePreview() {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<
    (typeof examples)[number]['labelKey']
  >(examples[0].labelKey)
  const example =
    examples.find((item) => item.labelKey === selected) ?? examples[0]
  return (
    <div className='home-inset home-example'>
      <ToggleGroup
        aria-label={t('Model selection')}
        value={[selected]}
        onValueChange={(values) => {
          const item = examples.find((item) => item.labelKey === values[0])
          if (item) setSelected(item.labelKey)
        }}
        className='w-full flex-wrap gap-1'
      >
        {examples.map(({ labelKey, icon: Icon }) => (
          <ToggleGroupItem
            value={labelKey}
            data-model={labelKey}
            key={labelKey}
            className='rounded-control min-h-11 flex-1 px-3'
          >
            <Icon aria-hidden />
            {t(labelKey)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div
        className='flex flex-wrap items-baseline gap-x-2 gap-y-1 px-2 py-2'
        aria-live='polite'
        aria-atomic='true'
      >
        <span className='text-muted-foreground text-sm'>
          {t('Price example')}
        </span>
        <strong className='text-2xl font-semibold tabular-nums'>
          {formatBaseBillingAmount(example.price)}
        </strong>
        <span className='text-muted-foreground text-sm'>
          {t('per 1M input tokens')}
        </span>
      </div>
    </div>
  )
}

const details = {
  intro: {
    labelKey: 'AI gateway',
    icon: Layers,
    description: 'Send text, images and audio through a single API endpoint.',
  },
  flow: {
    labelKey: 'Request flow',
    icon: Route,
    title: 'Follow a request',
    description:
      'Your app sends a request. The gateway chooses a channel and returns the model’s response.',
  },
  models: {
    labelKey: 'Model selection',
    icon: ScanLine,
    title: 'Pick a model for the task',
    description:
      'Compare capabilities and prices before choosing a model for your app.',
  },
  insights: {
    labelKey: 'Observability',
    icon: ChartNoAxesCombined,
    title: 'See how requests perform',
    description:
      'Check channel availability and follow usage trends in your dashboard.',
  },
  connect: {
    labelKey: 'Connect',
    icon: Braces,
    title: 'Ready to connect?',
    description:
      'Copy the base URL and create an API key in the console to send your first request.',
  },
} as const

type ChapterProps = {
  id: Chapter
  systemName: string
  endpoint: string
  destinations: Destinations
}

export function ChapterContent({
  id,
  systemName,
  endpoint,
  destinations,
}: ChapterProps) {
  const { t } = useTranslation()
  const info = details[id]
  return (
    <div className='home-copy'>
      <div className='home-kicker'>
        <info.icon aria-hidden size={17} />
        {t(info.labelKey)}
      </div>
      {id === 'intro' ? (
        <>
          <h1 id='intro-heading' className='home-wordmark'>
            {systemName}
          </h1>
          <p className='home-tagline'>{t('One API for every model')}</p>
        </>
      ) : (
        <h2 id={`${id}-heading`} className='home-heading'>
          {t(details[id].title)}
        </h2>
      )}
      <p className='home-description'>{t(info.description)}</p>
      {(id === 'intro' || id === 'connect') && (
        <GatewayEntry
          endpoint={endpoint}
          destinations={destinations}
          intro={id === 'intro'}
        />
      )}
      {id === 'flow' && (
        <ol className='home-steps'>
          {['Your application', 'Gateway', 'Model response'].map(
            (key, index) => (
              <li key={key}>
                <span className='home-step-index' aria-hidden>
                  {['01', '02', '03'][index]}
                </span>
                {t(key)}
              </li>
            )
          )}
        </ol>
      )}
      {id === 'models' && (
        <>
          <PricePreview />
          {destinations.pricing && (
            <div className='home-actions'>
              <Button role='link' render={<Link to='/pricing' />}>
                {t('Model Square')} <ArrowUpRight aria-hidden />
              </Button>
            </div>
          )}
        </>
      )}
      {id === 'insights' && (
        <>
          <div className='home-example-hint text-muted-foreground flex items-center gap-2 text-sm'>
            <ChartNoAxesCombined aria-hidden className='size-4' />
            {t('Illustrative data')}
          </div>
          <div className='home-actions'>
            {destinations.status && (
              <Button role='link' render={<Link to='/channel-status' />}>
                {t('Channel status')} <ArrowUpRight aria-hidden />
              </Button>
            )}
            {destinations.console && (
              <Button
                role='link'
                variant='outline'
                render={<Link to='/dashboard' />}
              >
                {t('Go to console')} <ArrowRight aria-hidden />
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
