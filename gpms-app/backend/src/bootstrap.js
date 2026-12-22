import { createUser, seedReference } from './seed.js'
import { passwordSchema, z } from './lib/validators.js'

// Run only on an empty installation. Never reset a password or reapply role permissions.
export async function initializeAdmin(db, env) {
  await db.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE')
  if ((await db.query('SELECT 1 FROM users LIMIT 1')).rows.length) return
  const email = env.ADMIN_EMAIL?.trim()
  const password = env.ADMIN_PASSWORD
  if (!z.email().safeParse(email).success || !passwordSchema.min(16).safeParse(password).success ||
      Buffer.byteLength(password) > 72) {
    throw new Error('First setup requires ADMIN_EMAIL and ADMIN_PASSWORD (16+ characters, letter and digit, max 72 bytes)')
  }
  await seedReference(db)
  await createUser(db, { name: 'Super Admin', email, password, role: 'admin', department: 'IT' })
}
