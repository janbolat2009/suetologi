import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'

export type LocalDb = { url: string; stop: () => Promise<void> }

/**
 * Starts Postgres (PGlite, runs inside Node, no install needed) and exposes it
 * on a local TCP port so the app connects exactly like it does to Supabase.
 * dataDir = undefined keeps everything in memory (tests).
 */
export async function startLocalDb(port: number, dataDir?: string, maxConnections = 1): Promise<LocalDb> {
  const db = await PGlite.create(dataDir)
  const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1', maxConnections })
  await server.start()
  return {
    url: `postgres://postgres:postgres@127.0.0.1:${port}/postgres`,
    stop: async () => {
      await server.stop()
      await db.close()
    },
  }
}
