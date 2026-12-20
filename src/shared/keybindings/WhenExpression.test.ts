import { describe, expect, it } from 'vitest'
import { WhenExpression } from './WhenExpression'

const context =
  (values: Record<string, unknown>) =>
  (key: string): unknown =>
    values[key]

describe('WhenExpression', () => {
  const ctx = context({ a: true, b: false, lang: 'markdown', size: 2 })
  const check = (source: string): boolean => WhenExpression.parse(source).evaluate(ctx)

  it('evaluates keys by truthiness', () => {
    expect(check('a')).toBe(true)
    expect(check('b')).toBe(false)
    expect(check('missing')).toBe(false)
  })

  it('supports !, && and ||, with && binding tighter', () => {
    expect(check('!b')).toBe(true)
    expect(check('a && !b')).toBe(true)
    expect(check('b || a && b')).toBe(false)
    expect(check('(b || a) && !b')).toBe(true)
  })

  it('compares with == and !=', () => {
    expect(check('lang == markdown')).toBe(true)
    expect(check("lang == 'markdown'")).toBe(true)
    expect(check('lang != markdown')).toBe(false)
    expect(check('size == 2')).toBe(true)
  })

  it('rejects malformed expressions', () => {
    expect(() => WhenExpression.parse('a &&')).toThrow(/Invalid when clause/)
    expect(() => WhenExpression.parse('(a')).toThrow(/missing "\)"/)
    expect(() => WhenExpression.parse('a b')).toThrow(/unexpected "b"/)
  })
})
