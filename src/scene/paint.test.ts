import { expect, it } from 'vitest'
import { Color } from 'three'
import { paint } from './paint.ts'

it('reads a colour once, and as three does', () => {
  for (const text of ['#ff4a2a', '#fff', 'rgb(20, 30, 40)', 'hsl(200, 50%, 40%)']) {
    expect(paint(text).equals(new Color(text))).toBe(true)
    expect(paint(text)).toBe(paint(text))
  }
})
