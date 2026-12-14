import { NextResponse, type NextRequest } from 'next/server'
import { handle, HttpError } from '@/server/http'
import { cronAuthorized, sendWeeklySummaries } from '@/server/weekly-summary'

/** Weekly Telegram summary for organizations. Called by Vercel Cron (vercel.json), secret in env. */
export const GET = handle(async (request: NextRequest) => {
  if (!cronAuthorized(request.headers.get('authorization'))) throw new HttpError(401, 'unauthorized')
  if (!process.env.TELEGRAM_BOT_TOKEN) return NextResponse.json({ sent: 0, skipped: 0, failed: 0, bot: 'not_configured' })
  return NextResponse.json(await sendWeeklySummaries())
})
