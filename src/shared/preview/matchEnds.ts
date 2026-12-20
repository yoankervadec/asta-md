/**
 * How much two lists share at their start and at their end, compared by key:
 * what an update of the preview can keep. The rest, in between, is replaced.
 * The two ends never overlap, in either list.
 */
export function matchEnds(
  before: readonly string[],
  after: readonly string[]
): { readonly prefix: number; readonly suffix: number } {
  const shortest = Math.min(before.length, after.length)
  let prefix = 0
  while (prefix < shortest && before[prefix] === after[prefix]) prefix++
  let suffix = 0
  while (
    suffix < shortest - prefix &&
    before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  ) {
    suffix++
  }
  return { prefix, suffix }
}
