// Run: node frontend/src/queue.test.ts
import assert from 'node:assert'
import { createQueue } from './queue.ts'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const log: string[] = []
const job = (name: string, ms: number, fail = false) => async () => { log.push('start ' + name); await wait(ms); log.push('end ' + name); if (fail) throw new Error(name); return name }

const inOrder = createQueue()
// A slow "add" then a quick "delete" of the same book: the delete must wait for the add.
const add = inOrder('Books:1', job('add', 50))
const del = inOrder('Books:1', job('delete', 1))
// Another row is not held up.
const other = inOrder('Books:2', job('other', 1))
await Promise.all([add, del, other])
assert.deepStrictEqual(log, ['start add', 'start other', 'end other', 'end add', 'start delete', 'end delete'])
console.log('ok  same row waits, other rows run side by side')

log.length = 0
const failed = inOrder('x', job('bad', 5, true))
const after = inOrder('x', job('good', 1))
await assert.rejects(failed)
assert.strictEqual(await after, 'good')
console.log('ok  a failed request does not block the next one')

console.log('\n2 checks passed')
