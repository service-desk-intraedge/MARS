import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import supertest from 'supertest'

test('Railway first login and restart preserve the administrator and permissions', async (t) => {
  const port = 20000 + Math.floor(Math.random() * 20000)
  const db = await PGlite.create()

  const socket = new PGLiteSocketServer({ db, port, host: '127.0.0.1' })
  await socket.start()

  Object.assign(process.env, {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:' + port + '/postgres',
    DB_POOL_MAX: '1',
    JWT_SECRET: randomBytes(32).toString('hex'),
    RAILWAY_PUBLIC_DOMAIN: 'uat.example.org',
    APP_URL: '',
    CORS_ORIGIN: '',
  })
  const { pool, tx } = await import('../src/db.js')
  t.after(async () => {
    await pool.end()
    await socket.stop()
    await db.close()
  })
  const { migrate } = await import('../src/migrate.js')
  const { initializeAdmin } = await import('../src/bootstrap.js')
  const { createApp } = await import('../src/app.js')
  const init = (env) => tx((client) => initializeAdmin(client, env))
  await migrate()
  await assert.rejects(init({}), /ADMIN_EMAIL/)
  const email = 'owner@example.org'
  const password = randomBytes(20).toString('hex') + 'a1'
  await init({ ADMIN_EMAIL: email, ADMIN_PASSWORD: password })
  await pool.query("DELETE FROM role_permissions WHERE role_id=(SELECT id FROM roles WHERE code='vendor')")
  await migrate()
  await init({})
  await init({ ADMIN_EMAIL: 'other@example.org', ADMIN_PASSWORD: password })
  assert.equal((await pool.query('SELECT id FROM users')).rowCount, 1)
  assert.equal((await pool.query("SELECT 1 FROM role_permissions WHERE role_id=(SELECT id FROM roles WHERE code='vendor')")).rowCount, 0)
  const api = supertest(createApp())
  await api.get('/api/health').set('Origin', 'https://uat.example.org')
    .expect('Access-Control-Allow-Origin', 'https://uat.example.org').expect(200)
  await api.get('/api/reset-admin-pwd').expect(404)
  const login = await api.post('/api/v1/auth/login').send({ email, password }).expect(200)
  assert.equal(login.body.user.role, 'admin')
  if (process.env.FRONTEND_DIST) {
    await api.get('/').expect('Content-Type', /html/).expect('Cache-Control', /no-cache/).expect(200)
    await api.get('/index.html').expect('Cache-Control', /no-cache/).expect(200)
    await api.get('/assets/missing-build.js').expect(404)
    await api.get('/passes/NRGP/new').expect('Content-Type', /html/).expect('Cache-Control', /no-cache/).expect(200)
  }
})
