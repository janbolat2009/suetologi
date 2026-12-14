'use client'

import { createContext, useContext, type ReactNode } from 'react'

export type ErrorCopy = { title: string; lead: string; retry: string }

const Ctx = createContext<ErrorCopy | null>(null)

/**
 * The error screen is a client component and cannot load the dictionary itself; the layout hands it
 * just these three strings in the page's language, so no whole dictionary goes to the browser.
 */
export function ErrorCopyProvider({ value, children }: { value: ErrorCopy; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useErrorCopy(): ErrorCopy | null {
  return useContext(Ctx)
}
