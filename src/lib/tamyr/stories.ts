/**
 * Real stories of people who stayed in Temirtau or left to study or work, for the «Тамыр» page.
 *
 * Empty on purpose: stories come only from the team's own interviews, with the author's consent,
 * written down by a person (never generated, never copied from other sites). Until then the page
 * says so. To add one, append an object below in both languages' wording as it was told.
 */
export type StoryTone = 'positive' | 'neutral' | 'negative'

export type Story = {
  /** Stable id, used for «В избранное» on the phone. */
  id: string
  lang: 'kk' | 'ru'
  /** Where the person went or stayed, as they named it. */
  place: string
  kind: 'stay' | 'move' | 'study'
  tone: StoryTone
  text: string
  /** Interview date, YYYY-MM-DD. */
  told: string
  /** The author agreed to publish this story anonymously. Stories without consent must not be added. */
  consent: true
}

export const STORIES: readonly Story[] = []
