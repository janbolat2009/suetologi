'use client'

import { Button } from '@/components/ui/Button'

/** Opens the phone's or computer's print dialog (save as PDF works there too). */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button type="button" variant="secondary" onClick={() => window.print()} data-testid="passport-print">
      {label}
    </Button>
  )
}
