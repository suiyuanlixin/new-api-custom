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
import { ArrowUpRight } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useStatus } from '@/hooks/use-status'

import type { DocumentationPage } from '../lib/content'
import { ErrorReference } from './error-reference'
import { RequestExampleSkeleton } from './loading-skeleton'
import { ManagementEndpoints } from './management-endpoints'
import { DocSection } from './section'
import { SectionExtras } from './section-extras'

const RequestExample = lazy(() => import('./request-example'))

export function DocsArticle(props: {
  page: DocumentationPage
  serverUrl: string
  hash: string
}) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const externalDocsUrl =
    (typeof status?.docs_link === 'string' && status.docs_link) ||
    'https://docs.newapi.pro'

  return (
    <div data-page-motion='article' className='space-y-6 md:space-y-8'>
      <p className='text-muted-foreground text-base leading-8'>
        {props.page.intro}
      </p>
      {props.page.note && (
        <Alert className='rounded-tile bg-tone-blue border-0 p-4'>
          <AlertDescription>{props.page.note}</AlertDescription>
        </Alert>
      )}
      {props.page.id === 'errors' && (
        <ErrorReference sections={props.page.sections} />
      )}
      {props.page.id === 'faq' && (
        <Accordion
          className='flex flex-col gap-2'
          key={props.hash}
          defaultValue={[props.hash || props.page.sections[0].id]}
        >
          {props.page.sections.map((section) => (
            <AccordionItem
              key={section.id}
              id={section.id}
              value={section.id}
              aria-labelledby={`${section.id}-title`}
              className='bg-muted rounded-tile scroll-mt-28 px-4 not-last:border-b-0'
            >
              <AccordionTrigger
                id={`${section.id}-title`}
                className='gap-4 py-4 text-base hover:no-underline'
              >
                {section.title}
              </AccordionTrigger>
              <AccordionContent className='text-muted-foreground space-y-4 pr-6 pb-5 leading-7'>
                {section.paragraphs.map((text) => (
                  <p key={text}>{text}</p>
                ))}
                <SectionExtras
                  section={section}
                  pageId={props.page.id}
                  serverUrl={props.serverUrl}
                />
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}
      {props.page.id !== 'errors' &&
        props.page.id !== 'faq' &&
        props.page.sections.map((section) => (
          <DocSection key={section.id} id={section.id} title={section.title}>
            {section.paragraphs.map((text) => (
              <p key={text}>{text}</p>
            ))}
            {section.steps.length > 0 && (
              <ol>
                {section.steps.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ol>
            )}
            {section.cards && (
              <div className='grid min-w-0 gap-3 sm:grid-cols-2 md:gap-4'>
                {section.cards.map((card) => (
                  <Card
                    key={card.to}
                    className='bg-muted rounded-tile min-w-0 gap-3 shadow-none'
                  >
                    <CardHeader>
                      <CardTitle className='text-base'>
                        <Link
                          to={card.to}
                          className='flex items-center justify-between gap-3'
                        >
                          {card.title}
                          <ArrowUpRight
                            className='text-muted-foreground size-4 shrink-0'
                            aria-hidden='true'
                          />
                        </Link>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className='text-muted-foreground text-sm leading-7'>
                      {card.description}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
            {section.extra === 'endpoints' && <ManagementEndpoints />}
            {section.extra === 'example' && (
              <Suspense fallback={<RequestExampleSkeleton />}>
                <RequestExample serverUrl={props.serverUrl} />
              </Suspense>
            )}
            <SectionExtras
              section={section}
              pageId={props.page.id}
              serverUrl={props.serverUrl}
            />
          </DocSection>
        ))}
      {props.page.id === 'features' && (
        <Button
          variant='link'
          render={
            <a
              href={externalDocsUrl}
              target='_blank'
              rel='noopener noreferrer'
            />
          }
        >
          {t('More documentation')}
          <ArrowUpRight aria-hidden='true' />
        </Button>
      )}
    </div>
  )
}
