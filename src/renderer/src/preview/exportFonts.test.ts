import { describe, expect, it } from 'vitest'
import { embedFonts, fontsToEmbed, type FontFaceSource } from './exportFonts'

const base = 'file:///app/renderer/assets/preview.css'
const main: FontFaceSource = {
  family: 'KaTeX_Main',
  src: 'url("KaTeX_Main-Regular.woff2") format("woff2"), url("KaTeX_Main-Regular.woff") format("woff")',
  base
}
const ams: FontFaceSource = { family: '"KaTeX_AMS"', src: 'url(KaTeX_AMS.ttf)', base }

describe('fontsToEmbed', () => {
  it('embeds the WOFF2 source of each face of a family the page used', () => {
    expect(fontsToEmbed([main, ams], new Set(['KaTeX_Main']))).toEqual([
      {
        token: 'url("KaTeX_Main-Regular.woff2")',
        url: 'file:///app/renderer/assets/KaTeX_Main-Regular.woff2'
      }
    ])
  })

  it('takes the first source when none is WOFF2, and reads quoted family names', () => {
    expect(fontsToEmbed([ams], new Set(['KaTeX_AMS']))).toEqual([
      { token: 'url(KaTeX_AMS.ttf)', url: 'file:///app/renderer/assets/KaTeX_AMS.ttf' }
    ])
  })

  it('leaves fonts already embedded alone', () => {
    const inline = { family: 'X', src: 'url("data:font/woff2;base64,AA")', base }
    expect(fontsToEmbed([inline], new Set(['X']))).toEqual([])
  })
})

describe('embedFonts', () => {
  it('replaces every use of a font URL with its data', () => {
    const css = '@font-face { src: url("a.woff2") format("woff2"); }\n.x { b: url("a.woff2"); }'
    expect(embedFonts(css, new Map([['url("a.woff2")', 'data:font/woff2;base64,AA']]))).toBe(
      '@font-face { src: url("data:font/woff2;base64,AA") format("woff2"); }\n' +
        '.x { b: url("data:font/woff2;base64,AA"); }'
    )
  })
})
