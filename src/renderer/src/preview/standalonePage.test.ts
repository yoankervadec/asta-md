import { describe, expect, it } from 'vitest'
import { standalonePage, stylesText, type CssRuleLike } from './standalonePage'

const rule = (cssText: string): CssRuleLike => ({ cssText })
const darkMedia: CssRuleLike = {
  cssText: '@media (prefers-color-scheme: dark) { :root { --x: black; } }',
  conditionText: '(prefers-color-scheme: dark)',
  cssRules: [rule(':root { --x: black; }')]
}
const layer: CssRuleLike = {
  cssText: '@layer app { :root { --x: white; } @media (prefers-color-scheme: dark) { ... } }',
  cssRules: [rule(':root { --x: white; }'), darkMedia]
}

describe('stylesText', () => {
  it('keeps every rule as the browser writes it, for a page in both schemes', () => {
    expect(stylesText([[layer], [rule('p { margin: 0; }')]], { colorScheme: 'auto' })).toBe(
      `${layer.cssText}\n\np { margin: 0; }`
    )
  })

  it('leaves dark rules out, even inside a layer, for a light page', () => {
    expect(stylesText([[layer, darkMedia]], { colorScheme: 'light' })).toBe(
      '@layer app {\n:root { --x: white; }\n}'
    )
  })

  it('keeps a style rule its declarations when a dark rule nested in it goes', () => {
    const nested: CssRuleLike = {
      cssText: '.a { color: red; @media (prefers-color-scheme: dark) { color: pink; } }',
      style: { cssText: 'color: red;' },
      cssRules: [darkMedia]
    }
    expect(stylesText([[nested]], { colorScheme: 'light' })).toBe('.a {\ncolor: red;\n\n}')
  })

  it('keeps other media rules', () => {
    const print: CssRuleLike = {
      cssText: '@media print { p { color: black; } }',
      conditionText: 'print',
      cssRules: [rule('p { color: black; }')]
    }
    expect(stylesText([[print]], { colorScheme: 'light' })).toBe(print.cssText)
  })
})

describe('standalonePage', () => {
  it('puts the document where the stylesheets expect it, with no scripts allowed', () => {
    const page = standalonePage({
      title: 'Notes <1>',
      environment: 'lecture',
      css: 'p { margin: 0; }',
      body: '<p>Hi</p>',
      options: { colorScheme: 'light' }
    })
    expect(page).toContain('<html class="preview-export" data-environment="lecture">')
    expect(page).toContain('<title>Notes &lt;1&gt;</title>')
    expect(page).toContain('content="light"')
    expect(page).toContain("script-src 'none'")
    expect(page).toMatch(/<article class="preview-content">\s*<p>Hi<\/p>\s*<\/article>/)
  })
})
