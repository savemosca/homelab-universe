import { expect, it } from 'vitest'
import { aloud } from './aloud.ts'

it('gives each sentence as soon as it is whole', () => {
  const say = aloud()
  expect(say('Gatus is **down')).toEqual([])
  expect(say('**. It runs on `node-1.')).toEqual(['Gatus is down.'])
  expect(say('example.lan` at 192.0.2.1')).toEqual([])
  expect(say('', true)).toEqual(['It runs on node-1.example.lan at 192.0.2.1'])
  expect(say('', true)).toEqual([])
})
it('leaves out marks and code, and keeps the numbers of a list', () => {
  expect(aloud()('## Steps\n\n1. Stop it.\n2. Wait!\n- **Then** look\n```sh\nrm -rf x. y\n```\nDone', true)).toEqual(['Steps', '1. Stop it.', '2. Wait!', 'Then look', 'Done'])
})
it('cuts what is too long for one breath', () => {
  expect(aloud(10)('one two three four', true)).toEqual(['one two', 'three four'])
  expect(aloud(5)('abcdefgh', true)).toEqual(['abcde', 'fgh'])
})
