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
it('makes pauses of dashes, and leaves numbers alone', () => {
  expect(aloud()('Memory — two control-plane nodes, -5 to 1-2.', true)).toEqual(['Memory, two control plane nodes, -5 to 1-2.'])
})
it('goes on after code, wherever its fences stand', () => {
  expect(aloud()('Run this:\n```kubectl get pods```\nThen wait. It is safe.', true)).toEqual(['Run this:', 'Then wait.', 'It is safe.'])
  expect(aloud()('Run this: ```sh\nrm x\n```\nThen wait. It is safe.', true)).toEqual(['Run this:', 'Then wait.', 'It is safe.'])
})
it('cuts what is too long for one breath', () => {
  expect(aloud(10)('one two three four', true)).toEqual(['one two', 'three four'])
  expect(aloud(5)('abcdefgh', true)).toEqual(['abcde', 'fgh'])
})
