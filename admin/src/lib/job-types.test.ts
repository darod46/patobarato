import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { JOB_TYPES } from './jobs'

// The latest migration that (re)creates admin_jobs_type_check decides which job types the database accepts.
function allowedTypes(): string[] {
  const dir = join(__dirname, '..', '..', '..', 'supabase', 'migrations')
  let latest = ''
  for (const file of readdirSync(dir).sort()) {
    const sql = readFileSync(join(dir, file), 'utf8')
    const match =
      sql.match(/add constraint admin_jobs_type_check check \(type in \(([^)]*)\)\)/) ??
      sql.match(/create table admin_jobs \([\s\S]*?type text not null check \(type in \(([^)]*)\)\)/)
    if (match) latest = match[1]
  }
  return [...latest.matchAll(/'([a-z_]+)'/g)].map((m) => m[1])
}

describe('admin job types', () => {
  it('every job the admin queues is allowed by the database', () => {
    const allowed = allowedTypes()
    expect(allowed.length).toBeGreaterThan(0)
    for (const type of JOB_TYPES) expect(allowed).toContain(type)
  })
})
