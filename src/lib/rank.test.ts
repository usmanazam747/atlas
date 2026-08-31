import assert from 'node:assert/strict'
import { rankBetween, rankForInsert, rankForMove } from './rank.ts'

// Ordering is what actually matters, so every case asserts the resulting rank
// sorts where the card was dropped.
assert.equal(rankBetween(null, null), 1000, 'empty list')
assert.equal(rankBetween(1000, 2000), 1500, 'midpoint')
assert.equal(rankBetween(1000, null), 2000, 'append')
assert.equal(rankBetween(null, 1000), 0, 'prepend')
assert.ok(rankBetween(null, -5000) < -5000, 'prepend stays below a negative head')

// Within one list: [a,b,c] with a moved to the end must land after c.
const ranks = [1000, 2000, 3000]
const toEnd = rankForMove(ranks, 0, 2)
assert.ok(toEnd > 3000, `move-to-end should exceed 3000, got ${toEnd}`)

// Moving the last item to the front must land below the head.
const toFront = rankForMove(ranks, 2, 0)
assert.ok(toFront < 1000, `move-to-front should be under 1000, got ${toFront}`)

// Moving b into the middle keeps it between its new neighbours.
const middle = rankForMove(ranks, 0, 1)
assert.ok(middle > 2000 && middle < 3000, `expected between 2000 and 3000, got ${middle}`)

// Cross-list insert at index 1 sits between the two existing cards.
const inserted = rankForInsert([1000, 2000], 1)
assert.ok(inserted > 1000 && inserted < 2000, `expected between, got ${inserted}`)

// Repeated halving of the same gap keeps strict ordering rather than collapsing.
let lo = 1000
const hi = 2000
for (let i = 0; i < 40; i++) {
  const mid = rankBetween(lo, hi)
  assert.ok(mid > lo && mid < hi, `halving collapsed at iteration ${i}`)
  lo = mid
}

console.log('rank: all assertions passed')
