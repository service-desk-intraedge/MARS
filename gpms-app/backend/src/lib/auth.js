import jwt from 'jsonwebtoken'
import { config } from '../config.js'
import { one, query } from '../db.js'
import { forbidden, unauthorized } from './http.js'

export const signToken = (userId, remember = false) =>
  jwt.sign({ sub: String(userId) }, config.jwtSecret, { expiresIn: remember ? config.jwtRememberExpiresIn : config.jwtExpiresIn })

// Permissions change rarely; cache per role for a short time to avoid a query per request.
const permCache = new Map()
const PERM_TTL_MS = 30_000

export async function permissionsForRole(roleId) {
  const hit = permCache.get(roleId)
  if (hit && hit.at > Date.now() - PERM_TTL_MS) return hit.perms
  const { rows } = await query('SELECT screen_code FROM role_permissions WHERE role_id = $1', [roleId])
  const perms = new Set(rows.map((r) => r.screen_code))
  permCache.set(roleId, { perms, at: Date.now() })
  return perms
}

export const clearPermissionCache = () => permCache.clear()

export async function effectivePermissionsForUser(user) {
  if (user.role === 'admin') {
    const { rows } = await query('SELECT code FROM screens')
    return new Set(rows.map((s) => s.code))
  }
  if (user.use_custom_permissions) {
    const { rows } = await query('SELECT screen_code FROM user_permissions WHERE user_id = $1', [user.id])
    const perms = new Set(rows.map((r) => r.screen_code))
    if (user.is_pass_approver && user.role !== 'vendor') perms.add('approvals')
    return perms
  }
  const base = await permissionsForRole(user.role_id)
  const perms = new Set(base)
  if (user.is_pass_approver && user.role !== 'vendor') perms.add('approvals')
  return perms
}

/** Loads req.user from the Bearer token. Rejects inactive accounts even if the token is still valid. */
export async function authenticate(req, _res, next) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) return next(unauthorized())
  let payload
  try {
    payload = jwt.verify(token, config.jwtSecret)
  } catch {
    return next(unauthorized('Session expired, please sign in again'))
  }
  const user = await one(
    `SELECT u.id, u.name, u.email, u.department, u.phone, u.vendor_id, u.is_active, u.is_pass_approver, u.use_custom_permissions, r.id AS role_id, r.code AS role, r.name AS role_name
       FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1`,
    [payload.sub],
  )
  if (!user || !user.is_active) return next(unauthorized('Account is inactive'))
  user.isPassApprover = user.role === 'admin' || Boolean(user.is_pass_approver)
  user.permissions = await effectivePermissionsForUser(user)
  if (user.role === 'admin') {
    user.permissions.has = () => true
  }
  req.user = user
  next()
}

/** Require at least one of the given screen permissions. */
export const requirePermission =
  (...screens) =>
  (req, _res, next) =>
    req.user?.role === 'admin' || screens.some((s) => req.user?.permissions?.has(s)) ? next() : next(forbidden())

/** Roles/permissions that may see every gate pass plant-wide; everyone else only sees their own. */
export const PLANT_WIDE_ROLES = new Set(['approver', 'security', 'store', 'admin'])
export const seesAll = (user) =>
  PLANT_WIDE_ROLES.has(user.role) ||
  (user.role !== 'vendor' &&
    (Boolean(user.isPassApprover) ||
      user.permissions?.has('approvals') ||
      user.permissions?.has('gate') ||
      user.permissions?.has('reports') ||
      user.permissions?.has('direct') ||
      user.permissions?.has('analytics')))
