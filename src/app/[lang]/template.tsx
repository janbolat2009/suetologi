import { ViewTransition, type ReactNode } from 'react'

/**
 * A template remounts on every navigation to another section, so this ViewTransition enters and exits:
 * the old page fades out, the new one rises in (styles: `.page-in` / `.page-out` in globals.css).
 * Progressive enhancement: browsers without the View Transitions API just swap the page as before;
 * reduced motion and Lite turn the animation off.
 */
export default function Template({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      <div>{children}</div>
    </ViewTransition>
  )
}
