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
  ArrowUpRight,
  ChartNoAxesColumn,
  Check,
  ChevronRight,
  CircleCheck,
  CircleX,
  CodeXml,
  Shuffle,
  Timer,
  Zap,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import {
  examples,
  insightSamples,
  routes,
  trendPath,
  verticalRoutes,
  type Journey,
  type Sample,
} from './demo'
import type { Destinations } from './gateway-entry'
import { Spot } from './gateway-scene'

type GalleryProps = {
  model: Sample
  onSelect: (value: Sample) => void
  showPricing: boolean
  vertical: boolean
}

export function ModelGallery({
  model,
  onSelect,
  showPricing,
  vertical,
}: GalleryProps) {
  const { t } = useTranslation()
  return (
    <div className='home-models'>
      <div className='home-gallery-title'>
        <div>
          <h2 id='models-heading'>{t('Choose a model')}</h2>
          <p>{t('Switch models without changing your code.')}</p>
        </div>
        {showPricing && (
          <Button
            variant='secondary'
            role='link'
            render={<Link to='/pricing' />}
          >
            {t('Model Square')} <ArrowUpRight aria-hidden />
          </Button>
        )}
      </div>
      <ToggleGroup
        className='home-gallery'
        aria-label={t('Model selection')}
        orientation={vertical ? 'vertical' : 'horizontal'}
        value={[model.id]}
        onValueChange={(values) => {
          const next = examples.find((item) => item.id === values[0])
          if (next) onSelect(next)
        }}
      >
        {examples.map((sample) => (
          <ToggleGroupItem
            key={sample.id}
            value={sample.id}
            aria-label={sample.id}
            data-model={sample.id}
            data-tone={sample.motif}
          >
            <Spot sample={sample} />
            <span className='home-model-name'>{sample.name}</span>
            <code>{sample.id}</code>
            {sample === model && (
              <span className='home-selected'>
                <Check aria-hidden />
              </span>
            )}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className='home-model-foot'>
        <span>{t('Sample models')}</span>
        <span aria-live='polite'>
          {t('Selected model')} <code>{model.id}</code>
        </span>
      </div>
    </div>
  )
}

export function RequestFlow({
  model,
  failover,
  onSwitch,
  active,
  vertical,
}: Journey & {
  active: boolean
  vertical: boolean
  onSwitch: (value: boolean) => void
}) {
  const { t } = useTranslation()
  const standby = examples.filter((item) => item !== model)
  const current = failover ? 1 : 0
  const paths = vertical ? verticalRoutes : routes
  return (
    <div className='home-flow'>
      <h2 id='flow-heading'>{t('One request, multiple routes')}</h2>
      <div className='home-pipeline'>
        <div className='home-node home-app'>
          <Spot sample={standby[0]} icon={CodeXml} />
          <strong>{t('Your application')}</strong>
        </div>
        <div className='home-node home-gateway'>
          <Spot sample={model} />
          <strong>{t('Gateway')}</strong>
          <span className='home-match'>{t('Match group')}</span>
        </div>
        <div className='home-branches'>
          <svg
            viewBox='0 0 1000 240'
            preserveAspectRatio='none'
            fill='none'
            aria-hidden
          >
            {paths.map((d, index) => (
              <path
                key={d}
                d={d}
                className={index === current ? 'is-active' : undefined}
                vectorEffect='non-scaling-stroke'
              />
            ))}
            {active && (
              <path
                key={current}
                className='home-packet'
                pathLength='100'
                vectorEffect='non-scaling-stroke'
                d={paths[current]}
              />
            )}
          </svg>
          <div className='home-channels'>
            {[
              t('Primary channel'),
              t('Backup channel'),
              t('Standby channel'),
            ].map((label, index) => (
              <div
                key={label}
                data-live={index === current}
                data-failed={index === 0 && failover}
              >
                {index === 0 && failover ? (
                  <CircleX aria-hidden />
                ) : (
                  <span aria-hidden />
                )}
                {label}
              </div>
            ))}
          </div>
        </div>
        <div className='home-node home-result'>
          <Spot sample={standby[1]} icon={CircleCheck} />
          <strong>{t('Model response')}</strong>
          <code>{model.id}</code>
        </div>
      </div>
      <ToggleGroup
        className='home-switch'
        aria-label={t('Request flow')}
        value={[failover ? 'backup' : 'primary']}
        onValueChange={(values) => {
          if (values.length) onSwitch(values[0] === 'backup')
        }}
      >
        <ToggleGroupItem value='primary'>
          <Zap aria-hidden />
          {t('Normal request')}
        </ToggleGroupItem>
        <ToggleGroupItem value='backup'>
          <Shuffle aria-hidden />
          {t('Simulate failover')}
        </ToggleGroupItem>
      </ToggleGroup>
      <p className='home-request-state' aria-live='polite'>
        <span>{t('Demo')}</span>
        {failover ? t('Retried on the backup channel') : t('Request completed')}
      </p>
    </div>
  )
}

export function Insights({
  model,
  failover,
  destinations,
}: Journey & { destinations: Destinations }) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const [, latency, usage] = insightSamples(model)
  const times = model.trend.map((n, i) => ({
    sequence: i + 1,
    value: n + (failover && i === 11 ? 3 : 0),
  }))
  return (
    <div className='home-insights'>
      <div className='home-trend' data-tone={model.motif}>
        <div className='home-trend-header'>
          <div>
            <h3>{t('Request trend')}</h3>
            <span>{t('Last 12 requests')}</span>
          </div>
          <span className='home-source'>
            <Spot sample={model} />
            <code>{model.id}</code>
          </span>
        </div>
        <div className='home-plot' aria-hidden>
          {times.map(({ sequence, value }) => (
            <i key={sequence} style={{ height: `${value * 5}%` }} />
          ))}
          <svg viewBox='0 0 1000 240' preserveAspectRatio='none' fill='none'>
            <path
              stroke='currentColor'
              strokeWidth='4'
              strokeLinecap='round'
              vectorEffect='non-scaling-stroke'
              d={trendPath(failover)}
            />
          </svg>
        </div>
      </div>
      <dl className='home-metrics'>
        <div data-tone={latency.motif}>
          <dt>
            {t('Response time')}
            <Spot sample={latency} icon={Timer} />
          </dt>
          <dd>
            {formatNumber(model.time + (failover ? 189 : 0), locale)}{' '}
            <small>ms</small>
          </dd>
        </div>
        <div data-tone={usage.motif}>
          <dt>
            {t('Token usage')}
            <Spot sample={usage} icon={ChartNoAxesColumn} />
          </dt>
          <dd>{formatNumber(model.tokens, locale)}</dd>
        </div>
      </dl>
      <div className='home-health'>
        <div className='home-health-title'>
          {destinations.status ? (
            <Button
              role='link'
              variant='ghost'
              render={<Link to='/channel-status' />}
            >
              {t('Channel status')}
              <ArrowUpRight aria-hidden />
            </Button>
          ) : (
            <span>{t('Channels')}</span>
          )}
          <span>{failover ? t('Backup channel') : t('Primary channel')}</span>
        </div>
        <div className='home-pulses' aria-hidden>
          {Array.from({ length: 28 }, (_, i) => (
            <i key={i} data-error={failover && i === 26} />
          ))}
        </div>
      </div>
      <div className='home-insight-title'>
        <h2 id='insights-heading'>{t('Track every call')}</h2>
        <div>
          <span>{t('Illustrative data')}</span>
          {destinations.console && (
            <Button
              variant='secondary'
              role='link'
              render={<Link to='/dashboard' />}
            >
              {t('Go to console')}
              <ChevronRight aria-hidden />
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
