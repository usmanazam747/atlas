/**
 * Fractional ranking for board and backlog ordering.
 *
 * Dropping a card writes one row (the midpoint between its new neighbours)
 * instead of renumbering the column. The DB column is `numeric`, which is
 * arbitrary-precision, so repeated halving does not exhaust the type.
 */

export const RANK_STEP = 1000

/** Rank for a card dropped between `before` and `after` (null = end of list). */
export function rankBetween(before: number | null, after: number | null): number {
  if (before === null && after === null) return RANK_STEP
  if (before === null) return after! - RANK_STEP
  if (after === null) return before + RANK_STEP
  return (before + after) / 2
}

/**
 * Rank for moving `items` element at `fromIndex` to `toIndex` within the same
 * ordered list. Returns the rank the moved item should take.
 */
export function rankForMove(ranks: number[], fromIndex: number, toIndex: number): number {
  const without = ranks.filter((_, i) => i !== fromIndex)
  const before = toIndex > 0 ? (without[toIndex - 1] ?? null) : null
  const after = toIndex < without.length ? (without[toIndex] ?? null) : null
  return rankBetween(before, after)
}

/** Rank for inserting into a different list at `toIndex`. */
export function rankForInsert(ranks: number[], toIndex: number): number {
  const before = toIndex > 0 ? (ranks[toIndex - 1] ?? null) : null
  const after = toIndex < ranks.length ? (ranks[toIndex] ?? null) : null
  return rankBetween(before, after)
}
