/**
 * «Тамыр», emotional side: a small decision tree. Every question has three answers, and the answer
 * picks the next question, so each student walks their own path. The texts live in i18n under
 * `tamyr.questions`, `tamyr.reflect` and `tamyr.sides`, keyed by the node id. No verdict anywhere.
 */
export const FEELING_NODES = {
  close: ['closeWho', 'self', 'self'],
  closeWho: ['self', 'self', 'self'],
  self: ['new', 'selfStart', 'selfStart'],
  selfStart: ['new', 'new', 'new'],
  new: ['adult', 'newHelp', 'newHelp'],
  newHelp: ['adult', 'adult', 'adult'],
  adult: [null, 'adultWho', 'adultWho'],
  adultWho: [null, null, null],
} as const satisfies Record<string, readonly [FeelingNodeRef, FeelingNodeRef, FeelingNodeRef]>

type FeelingNodeRef = string | null
export type FeelingNode = keyof typeof FEELING_NODES
export const FEELING_START: FeelingNode = 'close'

export type FeelingStep = { node: FeelingNode; answer: number | null }

/**
 * Walks the tree along the given answers. Returns the answered steps plus the next open question
 * (answer null), or no open question when the path has reached a leaf. Invalid answers stop the walk.
 */
export function walkFeelings(answers: readonly number[]): { steps: FeelingStep[]; done: boolean } {
  const steps: FeelingStep[] = []
  let node: FeelingNode | null = FEELING_START
  for (const a of answers) {
    if (node === null) break
    if (!Number.isInteger(a) || a < 0 || a > 2) break
    steps.push({ node, answer: a })
    node = FEELING_NODES[node][a] as FeelingNode | null
  }
  if (node !== null) steps.push({ node, answer: null })
  return { steps, done: node === null }
}

/** Changing the answer at `index` keeps the path above it and drops everything grown below it. */
export function answerAt(answers: readonly number[], index: number, answer: number): number[] {
  return [...answers.slice(0, index), answer]
}
