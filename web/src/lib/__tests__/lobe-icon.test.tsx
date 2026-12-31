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
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'

import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { getCatalogIcon, getLobeIcon, getLobeIconNames } from '../lobe-icon'

vi.mock('@lobehub/icons/es/Mistral/components/Color.js', () => {
  throw new Error('Icon chunk unavailable')
})

describe('Lobe icons', () => {
  it.each([
    '/build/web/node_modules/@lobehub/icons/es/',
    'D:\\a\\new-api\\web\\node_modules\\@lobehub\\icons\\es\\',
  ])('includes icon variants when bundling from %s', (root) => {
    // Vitest loads imports without applying Rspack's webpackInclude filter.
    const source = readFileSync(
      resolve(import.meta.dirname, '../lobe-icon.tsx'),
      'utf8'
    )
    const comment = source.match(/\/\*\s*(webpackInclude:[\s\S]*?)\*\//)
    expect(comment).not.toBeNull()
    const { webpackInclude } = runInNewContext(
      `({${comment?.[1]}})`,
      {},
      {
        timeout: 1000,
      }
    ) as { webpackInclude: RegExp }
    const separator = root.includes('\\') ? '\\' : '/'
    const files = [
      'OpenAI/components/Mono.js',
      'Claude/components/Color.js',
      'Gemini/components/Color.js',
      'Gemma/components/Simple.js',
      'LobeHub/components/Morden.js',
      'OpenAI/index.js',
      'OpenAI/components/Mono.d.ts',
      'OpenAI/components/Unknown.js',
    ]
    const included = files.filter((file) =>
      webpackInclude.test(root + file.replaceAll('/', separator))
    )
    expect(included).toEqual(files.slice(0, 5))
  })

  it('loads a named variant with its configured size and accessibility props', async () => {
    render(
      getLobeIcon('Claude.Color.size={32}.role="img".aria-label="Claude icon"')
    )
    expect(screen.getByText('C')).toHaveStyle({ width: '32px', height: '32px' })
    const icon = await screen.findByRole('img', { name: 'Claude icon' })
    expect(icon.tagName.toLowerCase()).toBe('svg')
    expect(icon).toHaveAttribute('width', '32')
    expect(icon).toHaveAttribute('height', '32')
  })

  it.each([
    ['Claude', '#D97757'],
    ['DeepSeek', '#4D6BFE'],
    ['Qwen', '#615ced'],
  ])('uses the catalog hue for %s', async (name, hue) => {
    render(getLobeIcon(`${name}.role="img".aria-label="vendor"`, 24))
    const icon = await screen.findByRole('img', { name: 'vendor' })
    expect(icon.style.getPropertyValue('--provider-color')).toBe(hue)
    expect(icon).not.toHaveClass('text-primary')
    expect(icon).not.toHaveAttribute('data-color-icon')
  })

  it.each([
    'OpenAI',
    'OpenAI.Color',
    'ChatGPT',
    'Grok.Color',
    'XAI',
    'Ollama',
    'Anthropic',
    'Moonshot',
  ])(
    'uses muted theme ink for %s even when a color variant is missing',
    async (name) => {
      render(getLobeIcon(`${name}.role="img".aria-label="neutral mark"`, 24))
      const icon = await screen.findByRole('img', { name: 'neutral mark' })
      expect(icon).toHaveClass('text-[color:var(--provider-ink)]')
      expect(icon.style.getPropertyValue('--provider-color')).toBe('')
      expect(icon).not.toHaveAttribute('data-color-icon')
    }
  )

  it('lets the homepage supply its own palette without changing the vendor icon', async () => {
    render(
      <>
        {getLobeIcon('OpenAI.role="img".aria-label="hero"', 64, 'inherit')}
        {getLobeIcon('OpenAI.role="img".aria-label="vendor"', 18)}
      </>
    )
    const hero = await screen.findByRole('img', { name: 'hero' })
    expect(hero).toHaveClass('text-inherit')
    expect(hero).not.toHaveAttribute('data-mono-icon')
    expect(await screen.findByRole('img', { name: 'vendor' })).toHaveClass(
      'text-[color:var(--provider-ink)]'
    )
  })

  it('uses the actual multicolor artwork when the catalog swatch is white', async () => {
    render(getCatalogIcon('Google.role="img".aria-label="Google"', 14))
    const icon = await screen.findByRole('img', { name: 'Google' })
    expect(icon).toHaveAttribute('width', '14')
    expect(icon).toHaveAttribute('data-color-icon', 'Google')
    const hues = Array.from(icon.querySelectorAll('path'), (path) =>
      path.style.getPropertyValue('--provider-color')
    )
    expect(new Set(hues).size).toBe(4)
    expect(hues).not.toContain('')
  })

  it('adjusts gradient stops without replacing the gradient or its transparency', async () => {
    render(getCatalogIcon('Gemini.Color.role="img".aria-label="Gemini"'))
    const icon = await screen.findByRole('img', { name: 'Gemini' })
    expect(icon.querySelector('path[fill^="url("]')).not.toBeNull()
    expect(icon.querySelector('stop[stop-opacity]')).not.toBeNull()
    for (const stop of icon.querySelectorAll<SVGStopElement>(
      'stop[stop-color]'
    )) {
      expect(stop.style.getPropertyValue('--provider-color')).toBe(
        stop.getAttribute('stop-color')
      )
    }
  })

  it('distinguishes the neutral lettering and color accent of a mixed logo', async () => {
    render(getCatalogIcon('Kimi.role="img".aria-label="Kimi"'))
    const icon = await screen.findByRole('img', { name: 'Kimi' })
    expect(icon.querySelector('[fill="#fff"]')).toHaveStyle({
      fill: 'var(--provider-ink)',
    })
    expect(icon.querySelector('[fill="#1783FF"]')).toHaveAttribute(
      'data-provider-hue'
    )
  })

  it('tones inherited paint on the outer svg and preserves path opacity', async () => {
    render(getCatalogIcon('Automatic.role="img".aria-label="Automatic"'))
    const icon = await screen.findByRole('img', { name: 'Automatic' })
    expect(icon.style.getPropertyValue('--provider-color')).toBe(
      icon.getAttribute('fill')
    )
    expect(icon.querySelector('path[opacity]')).not.toBeNull()
  })

  it('softens implicit black gradient stops without overriding their opacity', async () => {
    render(getCatalogIcon('Azure.role="img".aria-label="Azure"'))
    const icon = await screen.findByRole('img', { name: 'Azure' })
    const shade = icon.querySelector<SVGStopElement>(
      'stop[stop-opacity]:not([stop-color])'
    )
    expect(shade?.style.stopColor).toContain('var(--provider-ink)')
    expect(shade).toHaveAttribute('stop-opacity')
  })

  it.each(['SGLang', 'Sub2API', 'Wan'])(
    'lets illustrations supply their own color for the local %s mark',
    (name) => {
      const { container } = render(getLobeIcon(name, 48, 'inherit'))
      expect(container.firstChild).not.toHaveAttribute('data-mono-icon')
      expect(container.firstChild).not.toHaveAttribute('data-provider-hue')
    }
  )

  it('uses neutral ink and the card surface for black and white artwork with a colorful catalog swatch', async () => {
    render(getCatalogIcon('LlmApi.role="img".aria-label="mono"'))
    const icon = await screen.findByRole('img', { name: 'mono' })
    expect(icon.querySelector('[fill="#000"]')).toHaveStyle({
      fill: 'var(--provider-ink)',
    })
    expect(icon.querySelector('[fill="#fff"]')).toHaveStyle({
      fill: 'var(--card)',
    })
  })

  it('keeps white cutouts and masks distinct from the ink of transparent logos', async () => {
    render(
      <>
        {getCatalogIcon('AiHubMix.role="img".aria-label="cutout"')}
        {getCatalogIcon('Antigravity.role="img".aria-label="mask"')}
      </>
    )
    const cutout = await screen.findByRole('img', { name: 'cutout' })
    expect(cutout.querySelector('[fill="#fff"]')).not.toHaveStyle({
      fill: 'var(--provider-ink)',
    })
    const mask = await screen.findByRole('img', { name: 'mask' })
    expect(mask.querySelector('mask [fill="#fff"]')).not.toHaveAttribute(
      'style'
    )
  })

  it('preserves an explicit mono choice and leaves the icon picker variants distinct', async () => {
    render(
      <>
        {getCatalogIcon('Google.Mono.role="img".aria-label="custom"')}
        {getLobeIcon('Google.role="img".aria-label="picker"')}
      </>
    )
    for (const name of ['custom', 'picker']) {
      expect(await screen.findByRole('img', { name })).toHaveAttribute(
        'data-mono-icon',
        'Google'
      )
    }
  })

  it('keeps explicitly colored vendor icons independent from the theme color', async () => {
    render(
      getLobeIcon('Claude.Color.role="img".aria-label="Claude color icon"', 24)
    )

    const icon = await screen.findByRole('img', { name: 'Claude color icon' })
    expect(icon.style.getPropertyValue('--provider-color')).toBe('')
    expect(icon).not.toHaveAttribute('data-mono-icon')
    expect(icon).toHaveAttribute('data-color-icon', 'Claude')
  })

  it.each(['Claude', 'LobeHub', 'CogVideo', 'CogView', 'OpenAI.Color'])(
    'protects the resolved monochrome %s icon from conflicting paint options',
    async (name) => {
      render(
        getLobeIcon(
          `${name}.fill="black".className="text-black shrink-0".role="img".aria-label="vendor"`,
          24
        )
      )
      const icon = await screen.findByRole('img', { name: 'vendor' })
      expect(icon).toHaveClass('shrink-0')
      expect(icon).not.toHaveAttribute('color', 'black')
      expect(icon).not.toHaveClass('text-black')
      expect(icon).not.toHaveAttribute('fill', 'black')
      expect(icon).toHaveAttribute('data-mono-icon', name.split('.')[0])
    }
  )

  it('updates the displayed icon when the name changes', async () => {
    const { rerender } = render(
      getLobeIcon('OpenAI.role="img".aria-label="OpenAI icon"', 24)
    )
    expect(
      await screen.findByRole('img', { name: 'OpenAI icon' })
    ).toHaveAttribute('width', '24')
    rerender(
      getLobeIcon('Gemini.Color.role="img".aria-label="Gemini icon"', 28)
    )
    expect(
      await screen.findByRole('img', { name: 'Gemini icon' })
    ).toHaveAttribute('width', '28')
    expect(
      screen.queryByRole('img', { name: 'OpenAI icon' })
    ).not.toBeInTheDocument()
  })

  it('falls back to the base icon when the requested variant is unavailable', async () => {
    render(getLobeIcon('OpenAI.Unknown.role="img".aria-label="OpenAI icon"'))
    expect(
      await screen.findByRole('img', { name: 'OpenAI icon' })
    ).toBeVisible()
  })

  it.each(['Gemma.Simple', 'LobeHub.Morden'])(
    'loads the %s variant that is not listed in the standard catalog flags',
    async (name) => {
      render(getLobeIcon(`${name}.role="img".aria-label="Special icon"`, 24))
      expect(
        await screen.findByRole('img', { name: 'Special icon' })
      ).toHaveAttribute('height', '24')
    }
  )

  it('keeps a sized placeholder when a chunk fails and accepts later size changes', async () => {
    const { rerender } = render(getLobeIcon('Mistral.Color', 18))
    await act(async () => {
      await vi.dynamicImportSettled()
    })
    expect(screen.getByText('M')).toHaveStyle({ width: '18px', height: '18px' })
    rerender(getLobeIcon('Mistral.Color', 36))
    expect(screen.getByText('M')).toHaveStyle({ width: '36px', height: '36px' })
  })

  it.each(['SGLang', 'Sub2API', 'Wan'])(
    'keeps the custom %s brand hue separate from its original artwork',
    (name) => {
      const { container, rerender } = render(getLobeIcon(name, 24))
      expect(container.firstChild).toHaveAttribute('data-mono-icon', name)
      expect(container.firstChild).toHaveAttribute(
        'style',
        expect.stringContaining('--provider-color')
      )
      rerender(getLobeIcon(`${name}.Color`, 24))
      expect(container.firstChild).not.toHaveAttribute('data-mono-icon')
      expect(container.firstChild).toHaveAttribute('data-color-icon', name)
      expect(container.firstChild).toHaveAttribute('width', '24')
      expect(getLobeIconNames()).toContain(`${name}.Color`)
    }
  )

  it('keeps placeholders for missing names and preserves custom icons', () => {
    const { rerender } = render(getLobeIcon('NotAnInstalledIcon', 30))
    expect(screen.getByText('N')).toHaveStyle({ width: '30px', height: '30px' })
    rerender(getLobeIcon('  '))
    expect(screen.getByText('?')).toBeVisible()
    rerender(getLobeIcon('SGLang.Color', 24))
    expect(screen.getByRole('presentation', { hidden: true })).toHaveAttribute(
      'width',
      '24'
    )
    expect(getLobeIconNames()).toEqual(
      expect.arrayContaining([
        'OpenAI',
        'Claude.Color',
        'SGLang',
        'Sub2API',
        'Wan',
      ])
    )
  })
})
