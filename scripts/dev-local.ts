/**
 * One command to run Tandau locally without Docker or a Postgres install:
 *   npm run dev:local            -> next dev, data kept in .pglite/
 *   tsx scripts/dev-local.ts start --memory -> next start (after build), fresh in-memory DB (e2e tests)
 *   LOCAL_SEED_SQL=path/to/file.sql        -> also run this SQL file before Next starts (screenshots, e2e states)
 * Starts PGlite, applies migrations, loads demo data on first run, then starts Next pointed at it.
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import postgres from 'postgres'
import { startLocalDb } from './local-db'
import { migrate, seedDemo } from './migrate'

async function main() {
  const mode = process.argv.includes('start') ? 'start' : 'dev'
  const memory = process.argv.includes('--memory')
  const firstRun = memory || !existsSync('.pglite')
  const local = await startLocalDb(
    Number(process.env.LOCAL_DB_PORT ?? 54329),
    memory ? undefined : './.pglite',
    memory ? Number(process.env.LOCAL_DB_MAX_CONNECTIONS ?? 1) : 1,
  )
  const sql = postgres(local.url, { max: 1, prepare: false, onnotice: () => {} })
  await migrate(sql, (line) => console.log(`[db] ${line}`))
  if (firstRun) {
    await seedDemo(sql)
    console.log('[db] demo data loaded (is_demo = true)')
  }
  if (process.env.LOCAL_SEED_SQL) {
    await sql.unsafe(readFileSync(process.env.LOCAL_SEED_SQL, 'utf8'))
    console.log(`[db] ran ${process.env.LOCAL_SEED_SQL}`)
  }
  await sql.end()

  // Run the Next CLI directly (not through npx) so stopping this script stops the server too.
  const next = spawn(process.execPath, ['node_modules/next/dist/bin/next', mode, '-p', process.env.PORT ?? '3000'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: local.url,
      DB_POOL_MAX: '1',
      SESSION_SECRET: process.env.SESSION_SECRET ?? 'local-dev-session-secret-not-for-production',
      IP_HASH_SALT: process.env.IP_HASH_SALT ?? 'local-dev-salt',
      PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL ?? `http://localhost:${process.env.PORT ?? '3000'}`,
    },
  })
  const shutdown = async () => {
    next.kill('SIGTERM')
    await local.stop()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  next.on('exit', async (code) => {
    await local.stop()
    process.exit(code ?? 1)
  })
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
