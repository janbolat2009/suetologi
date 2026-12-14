import { notFound } from 'next/navigation'

/** Any address under /kk or /ru that no page matches: show [lang]/not-found.tsx in that language. */
export default function Missing(): never {
  notFound()
}
