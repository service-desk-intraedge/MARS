import { Router } from 'express'
import ExcelJS from 'exceljs'
import { config } from '../config.js'
import { one, query, tx } from '../db.js'
import { clearPermissionCache, requirePermission } from '../lib/auth.js'
import { audit, notifyAdmins, sendEmails } from '../lib/events.js'
import { badRequest, conflict, forbidden, notFound, parse } from '../lib/http.js'
import { idParam, optText, z } from '../lib/validators.js'
import { createResetLink } from './auth.js'

export const usersRouter = Router()
export const rolesRouter = Router()
export const auditRouter = Router()
export const workflowsRouter = Router()

// ───────── users ─────────
const USER_SELECT = `
  SELECT u.id, u.name, u.email, u.department, u.phone, u.vendor_id, u.is_active, u.self_registered, u.last_login_at, u.created_at, u.gate_permissions,
         r.code AS role, r.name AS role_name, v.name AS vendor_name
    FROM users u JOIN roles r ON r.id = u.role_id LEFT JOIN vendors v ON v.id = u.vendor_id`

const toUser = (r) => ({
  id: r.id, name: r.name, email: r.email, department: r.department, phone: r.phone, role: r.role, roleName: r.role_name,
  vendorId: r.vendor_id, vendorName: r.vendor_name, isActive: r.is_active, selfRegistered: r.self_registered, lastLoginAt: r.last_login_at, createdAt: r.created_at, gatePermissions: r.gate_permissions || [],
})

const userSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(100),
    email: z.email().trim(),
    role: z.enum(['requester', 'vendor', 'approver', 'security', 'store', 'admin']),
    department: optText(100),
    phone: z.string().trim().regex(/^\d{10}$/, 'Enter a 10-digit mobile number').optional().nullable().or(z.literal('').transform(() => null)),
    vendorId: z.coerce.number().int().positive().optional().nullable(),
    gatePermissions: z.array(z.string()).optional(),
  })
  .refine((d) => d.role !== 'vendor' || d.vendorId, { path: ['vendorId'], message: 'Registered persons must be linked to a vendor' })

usersRouter.use(requirePermission('users'))

usersRouter.get('/', async (_req, res) => {
  res.json({ data: (await query(`${USER_SELECT} ORDER BY u.is_active, u.name`)).rows.map(toUser) })
})

usersRouter.post('/', async (req, res) => {
  const d = parse(userSchema, req.body)
  const result = await tx(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO users (name, email, role_id, department, phone, vendor_id, gate_permissions) SELECT $1, $2, id, $3, $4, $5, $7 FROM roles WHERE code = $6 RETURNING id`,
      [d.name, d.email, d.department, d.phone, d.role === 'vendor' ? d.vendorId : null, d.role, d.gatePermissions || []],
    )
    // New users set their own password through an emailed invite link.
    const link = await createResetLink(db, rows[0].id)
    await audit(db, { actor: req.user, action: 'USER_CREATE', entityType: 'user', entityRef: d.email, details: { role: d.role }, ip: req.ip })
    return { id: rows[0].id, link }
  })
  sendEmails([{ to: d.email, subject: 'Your GPMS account', text: `An account has been created for you. Set your password here (valid 1 hour):\n${result.link}` }])
  res.status(201).json({ ...toUser(await one(`${USER_SELECT} WHERE u.id = $1`, [result.id])), ...(config.isProd ? {} : { devInviteLink: result.link }) })
})

usersRouter.put('/:id', async (req, res) => {
  const id = idParam(req.params.id)
  console.log("PUT /users/:id", req.body)
  const d = parse(userSchema, req.body)
  console.log("Parsed:", d)
  if (id === req.user.id && d.role !== req.user.role) throw badRequest('You cannot change your own role')
  await tx(async (db) => {
    const before = (await db.query(`SELECT r.code AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1`, [id])).rows[0]
    if (!before) throw notFound('User not found')
    await db.query(
      `UPDATE users SET name = $1, email = $2, role_id = (SELECT id FROM roles WHERE code = $3), department = $4, phone = $5, vendor_id = $6, gate_permissions = $7, updated_at = now() WHERE id = $8`,
      [d.name, d.email, d.role, d.department, d.phone, d.role === 'vendor' ? d.vendorId : null, d.gatePermissions || [], id],
    )
    if (before.role !== d.role) await audit(db, { actor: req.user, action: 'USER_ROLE_CHANGE', entityType: 'user', entityRef: d.email, details: { from: before.role, to: d.role }, ip: req.ip })
  })
  res.json(toUser(await one(`${USER_SELECT} WHERE u.id = $1`, [id])))
})

usersRouter.patch('/:id/active', async (req, res) => {
  const id = idParam(req.params.id)
  const { isActive } = parse(z.object({ isActive: z.boolean() }), req.body)
  if (id === req.user.id) throw badRequest('You cannot deactivate your own account')
  await tx(async (db) => {
    const u = (await db.query('UPDATE users SET is_active = $1, updated_at = now() WHERE id = $2 RETURNING email', [isActive, id])).rows[0]
    if (!u) throw notFound('User not found')
    await audit(db, { actor: req.user, action: isActive ? 'USER_ACTIVATE' : 'USER_DEACTIVATE', entityType: 'user', entityRef: u.email, ip: req.ip })
  })
  res.json({ id, isActive })
})

// ───────── roles & permissions ─────────
rolesRouter.get('/', async (req, res) => {
  if (!req.user.permissions.has('roles')) throw forbidden()
  const [roles, screens, perms] = await Promise.all([
    query(`SELECT r.id, r.code, r.name, r.description, (SELECT count(*)::int FROM users u WHERE u.role_id = r.id) AS user_count FROM roles r ORDER BY r.id`),
    query('SELECT code, name, group_name FROM screens ORDER BY sort_order'),
    query('SELECT r.code AS role, p.screen_code FROM role_permissions p JOIN roles r ON r.id = p.role_id'),
  ])
  const matrix = {}
  for (const p of perms.rows) (matrix[p.role] ||= []).push(p.screen_code)
  res.json({
    roles: roles.rows.map((r) => ({ code: r.code, name: r.name, description: r.description, userCount: r.user_count })),
    screens: screens.rows.map((s) => ({ code: s.code, name: s.name, group: s.group_name })),
    permissions: matrix,
  })
})

rolesRouter.put('/:code/permissions', async (req, res) => {
  if (!req.user.permissions.has('roles')) throw forbidden()
  const { screens } = parse(z.object({ screens: z.array(z.string()).max(100) }), req.body)
  const code = req.params.code
  // Guard against locking everyone out of administration.
  if (code === 'admin' && !(screens.includes('users') && screens.includes('roles'))) throw badRequest('Super Admin must keep User and Role management')
  await tx(async (db) => {
    const role = (await db.query('SELECT id FROM roles WHERE code = $1', [code])).rows[0]
    if (!role) throw notFound('Role not found')
    const before = (await db.query('SELECT screen_code FROM role_permissions WHERE role_id = $1 ORDER BY 1', [role.id])).rows.map((r) => r.screen_code)
    await db.query('DELETE FROM role_permissions WHERE role_id = $1', [role.id])
    const inserted = await db.query(`INSERT INTO role_permissions (role_id, screen_code) SELECT $1, code FROM screens WHERE code = ANY($2::text[]) RETURNING screen_code`, [role.id, screens])
    if (inserted.rowCount !== new Set(screens).size) throw conflict('One or more screens are unknown')
    await audit(db, { actor: req.user, action: 'PERMISSIONS_CHANGE', entityType: 'role', entityRef: code, details: { before, after: [...screens].sort() }, ip: req.ip })
  })
  clearPermissionCache()
  res.json({ role: code, screens })
})

// ───────── audit log ─────────
auditRouter.get('/', requirePermission('audit'), async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 200, 2000)
  const {
    type,
    passType,
    q,
    from,
    to,
    module: modFilter,
    department: deptFilter,
    statusTo,
    user: userFilter,
    role: roleFilter,
    action: actionFilter,
    overdue,
    format,
  } = req.query

  // Ensure all direct creations (gate passes, store movements, weighbridge entries) exist in audit_log
  await query(`
    INSERT INTO audit_log (actor_id, actor_name, action, entity_type, entity_ref, reason, ip_address, created_at)
    SELECT gp.requester_id, u.name, 'DIRECT_CREATE',
           CASE WHEN gp.gate_pass_type = 'STORE' THEN 'store_movement' ELSE 'gate_pass' END,
           gp.pass_no,
           COALESCE(gp.decision_remarks, CASE WHEN gp.gate_pass_type = 'STORE' THEN 'Direct store movement' ELSE 'Direct gate pass entry' END),
           '::1',
           gp.created_at
      FROM gate_passes gp
      JOIN users u ON u.id = gp.requester_id
     WHERE gp.is_direct_entry = true
       AND NOT EXISTS (
         SELECT 1 FROM audit_log a WHERE a.entity_ref = gp.pass_no AND a.action = 'DIRECT_CREATE'
       )
  `)

  await query(`
    INSERT INTO audit_log (actor_id, actor_name, action, entity_type, entity_ref, reason, ip_address, created_at)
    SELECT w.recorded_by, u.name, 'DIRECT_CREATE',
           'weighment',
           w.slip_no,
           'Direct weighment entry',
           '::1',
           w.created_at
      FROM weighbridge_entries w
      JOIN users u ON u.id = w.recorded_by
     WHERE (w.decided_by = w.recorded_by OR w.status = 'Approved')
       AND NOT EXISTS (
         SELECT 1 FROM audit_log a WHERE a.entity_ref = w.slip_no AND a.action = 'DIRECT_CREATE'
       )
  `)

  // 1. If Login History tab is requested
  if (type === 'logins') {
    const conditions = [`a.action IN ('USER_LOGIN', 'USER_LOGOUT')`]
    const values = []

    if (q) {
      values.push(`%${q}%`)
      conditions.push(`(a.actor_name ILIKE $${values.length} OR a.entity_ref ILIKE $${values.length} OR u.email ILIKE $${values.length} OR u.department ILIKE $${values.length})`)
    }
    if (from) {
      values.push(from)
      conditions.push(`a.created_at >= $${values.length}`)
    }
    if (to) {
      values.push(to)
      conditions.push(`a.created_at <= $${values.length}`)
    }
    if (userFilter && userFilter !== 'All Users') {
      values.push(userFilter)
      conditions.push(`a.actor_name = $${values.length}`)
    }
    if (deptFilter && deptFilter !== 'All Departments') {
      values.push(deptFilter)
      conditions.push(`u.department = $${values.length}`)
    }
    if (roleFilter && roleFilter !== 'All Roles') {
      values.push(roleFilter)
      conditions.push(`r.name = $${values.length}`)
    }
    if (actionFilter && actionFilter !== 'All Actions') {
      values.push(actionFilter)
      conditions.push(`a.action = $${values.length}`)
    }

    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''
    values.push(limit)

    const { rows } = await query(
      `SELECT a.id, a.actor_id, a.actor_name, a.action, a.entity_ref, a.reason, a.details, a.ip_address, a.created_at,
              u.email, u.department, u.is_active, r.name AS role_name
         FROM audit_log a
         LEFT JOIN users u ON u.id = a.actor_id
         LEFT JOIN roles r ON r.id = u.role_id
        ${where}
        ORDER BY a.created_at DESC, a.id DESC LIMIT $${values.length}`,
      values,
    )

    // Dynamic metadata for filter dropdowns in Login History
    const { rows: rolesList } = await query(`SELECT DISTINCT name FROM roles ORDER BY name`)
    const { rows: deptsList } = await query(`SELECT DISTINCT department FROM users WHERE department IS NOT NULL AND department <> '' ORDER BY department`)

    // Calculate real-time session state: a session is active if action is LOGIN and created within the last 8 hours
    const now = Date.now()
    const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000

    return res.json({
      data: rows.map((r) => {
        const eventTime = new Date(r.created_at).getTime()
        const isRecent = (now - eventTime) < EIGHT_HOURS_MS
        
        let sessionStatus = 'EXPIRED'
        if (r.action === 'USER_LOGOUT') {
          sessionStatus = 'LOGGED_OUT'
        } else if (r.is_active === false) {
          sessionStatus = 'ACCOUNT_INACTIVE'
        } else if (isRecent) {
          sessionStatus = 'ACTIVE'
        } else {
          sessionStatus = 'EXPIRED'
        }

        return {
          id: r.id,
          actor: r.actor_name,
          role: r.role_name || 'System User',
          email: r.email || r.entity_ref,
          department: r.department || '—',
          action: r.action,
          sessionStatus,
          entityType: 'user',
          entityRef: r.entity_ref,
          reason: r.reason,
          details: r.details,
          ip: r.ip_address === '::1' ? '127.0.0.1 (Local)' : (r.ip_address || '—'),
          at: r.created_at,
        }
      }),
      meta: {
        total: rows.length,
        roles: rolesList.map((x) => x.name),
        departments: deptsList.map((x) => x.department),
        actions: ['USER_LOGIN', 'USER_LOGOUT'],
      },
    })
  }

  // 2. Comprehensive Status Change History & Minute-by-Minute Audit Log
  const sql = `
    WITH combined_events AS (
      -- Timeline events (Status changes across Gate Passes, Store Movements, Visitors, Weighbridge)
      SELECT
        'tl_' || t.id::text AS id,
        t.id AS raw_id,
        t.created_at,
        t.actor_name AS changed_by,
        COALESCE(u.role_name, 'System User') AS changed_by_role,
        COALESCE(gp.pass_no, v.pass_no, w.slip_no, 'REC-' || t.entity_id::text) AS ticket_no,
        COALESCE(
          gp.purpose,
          v.purpose,
          CASE WHEN w.slip_no IS NOT NULL THEN 'Vehicle: ' || COALESCE(w.vehicle_no, '—') END,
          'Movement / Record Change'
        ) AS title,
        CASE
          WHEN t.entity_type = 'gate_pass' AND gp.gate_pass_type = 'STORE' THEN 'Store Movement'
          WHEN t.entity_type = 'gate_pass' THEN 'Gate Pass'
          WHEN t.entity_type = 'visitor' THEN 'Visitor'
          WHEN t.entity_type = 'weighment' THEN 'Weighbridge'
          ELSE t.entity_type
        END AS module,
        COALESCE(
          gp.gate_pass_type,
          CASE
            WHEN t.entity_type = 'visitor' THEN 'VISITOR'
            WHEN t.entity_type = 'weighment' THEN 'WEIGHBRIDGE'
            ELSE 'SYSTEM'
          END
        ) AS pass_type,
        COALESCE(gp.department, 'Main Plant') AS department,
        COALESCE(vn.name, v.coming_from, w.party_name, 'Mars International India') AS company_code,
        COALESCE(gp.vehicle_no, w.vehicle_no) AS vehicle_no,
        COALESCE(rd.revised_return_date, rd.expected_return_date) AS expected_return_date,
        COALESCE(
          gp.gate_pass_type = 'RGP'
          AND gp.gate_status = 'Exited'
          AND gp.deleted_at IS NULL
          AND COALESCE(rd.revised_return_date, rd.expected_return_date) < current_date,
          false
        ) AS is_overdue,
        CASE
          WHEN t.event = 'Submitted' THEN 'DRAFT'
          WHEN t.event = 'DirectEntry' THEN 'DRAFT'
          WHEN t.event = 'Approved' THEN 'PENDING'
          WHEN t.event = 'Rejected' THEN 'PENDING'
          WHEN t.event = 'Resubmitted' THEN 'REJECTED'
          WHEN t.event = 'Renewed' THEN 'APPROVED'
          WHEN t.event = 'GateExited' AND gp.gate_pass_type = 'RGP' THEN 'GATE EXITED'
          WHEN t.event = 'GateExited' THEN 'APPROVED'
          WHEN t.event = 'GatePartialReturn' THEN 'GATE EXITED'
          WHEN t.event = 'GateReturned' THEN 'GATE EXITED'
          WHEN t.event = 'CheckedIn' THEN 'APPROVED'
          WHEN t.event = 'CheckedOut' THEN 'CHECKED IN'
          WHEN t.event = 'Weighed' THEN 'IN WEIGHMENT'
          ELSE 'ACTIVE'
        END AS from_status,
        CASE
          WHEN t.event = 'Submitted' THEN 'PENDING'
          WHEN t.event = 'DirectEntry' THEN 'DIRECT CREATE'
          WHEN t.event = 'Approved' THEN 'APPROVED'
          WHEN t.event = 'Rejected' THEN 'REJECTED'
          WHEN t.event = 'Resubmitted' THEN 'PENDING'
          WHEN t.event = 'Renewed' THEN 'DATE REVISED'
          WHEN t.event = 'GateExited' AND gp.gate_pass_type = 'RGP' THEN
            CASE WHEN gp.gate_status = 'Returned' THEN 'GATE EXITED' ELSE 'NOT RETURNED' END
          WHEN t.event = 'GateExited' THEN 'GATE EXITED'
          WHEN t.event = 'GatePartialReturn' THEN
            CASE WHEN gp.gate_status = 'Returned' THEN 'RETURNED' ELSE 'NOT RETURNED' END
          WHEN t.event = 'GateReturned' THEN 'RETURNED'
          WHEN t.event = 'CheckedIn' THEN 'CHECKED IN'
          WHEN t.event = 'CheckedOut' THEN 'CHECKED OUT'
          WHEN t.event = 'Weighed' THEN 'WEIGHED'
          ELSE UPPER(t.event)
        END AS to_status,
        t.event AS action,
        COALESCE(t.remarks, 'Status updated') AS reason
      FROM approval_timeline t
      LEFT JOIN gate_passes gp ON t.entity_type = 'gate_pass' AND t.entity_id = gp.id
      LEFT JOIN rgp_details rd ON rd.gate_pass_id = gp.id
      LEFT JOIN visitor_gate_passes v ON t.entity_type = 'visitor' AND t.entity_id = v.id
      LEFT JOIN weighbridge_entries w ON t.entity_type = 'weighment' AND t.entity_id = w.id
      LEFT JOIN vendors vn ON vn.id = gp.vendor_id
      LEFT JOIN (SELECT u1.id, u1.name, r1.name AS role_name FROM users u1 JOIN roles r1 ON r1.id = u1.role_id) u ON u.id = t.actor_id

      UNION ALL

      -- Audit Log events (Elevated operations: Direct Creations, Deletions, User Admin & Role Security changes)
      SELECT
        'al_' || a.id::text AS id,
        a.id AS raw_id,
        a.created_at,
        a.actor_name AS changed_by,
        'Super Admin' AS changed_by_role,
        a.entity_ref AS ticket_no,
        COALESCE(a.reason, CASE WHEN a.details IS NOT NULL THEN a.details::text ELSE 'Administrative Action' END) AS title,
        CASE
          WHEN a.entity_type = 'store_movement' THEN 'Store Movement'
          WHEN a.entity_type = 'gate_pass' THEN 'Gate Pass'
          WHEN a.entity_type = 'weighment' THEN 'Weighbridge'
          WHEN a.entity_type = 'user' THEN 'User Admin'
          WHEN a.entity_type = 'role' THEN 'Roles & Security'
          ELSE 'Admin'
        END AS module,
        COALESCE(
          gp_al.gate_pass_type,
          CASE
            WHEN a.entity_type = 'weighment' THEN 'WEIGHBRIDGE'
            WHEN a.entity_type = 'user' OR a.entity_type = 'role' THEN 'ADMIN'
            ELSE 'SYSTEM'
          END
        ) AS pass_type,
        'Main Plant' AS department,
        'Mars International India' AS company_code,
        NULL::text AS vehicle_no,
        NULL::date AS expected_return_date,
        false AS is_overdue,
        CASE
          WHEN a.action = 'DIRECT_CREATE' THEN 'DRAFT'
          WHEN a.action = 'DELETE' THEN 'ACTIVE'
          WHEN a.action = 'USER_ROLE_CHANGE' THEN 'ROLE: ' || COALESCE(a.details->>'from', 'PREV')
          WHEN a.action = 'USER_ACTIVATE' THEN 'INACTIVE'
          WHEN a.action = 'USER_DEACTIVATE' THEN 'ACTIVE'
          WHEN a.action = 'USER_CREATE' THEN 'NEW'
          WHEN a.action = 'PERMISSIONS_CHANGE' THEN 'CONFIG'
          ELSE 'SYSTEM'
        END AS from_status,
        CASE
          WHEN a.action = 'DIRECT_CREATE' THEN 'DIRECT CREATE'
          WHEN a.action = 'DELETE' THEN 'DELETED'
          WHEN a.action = 'USER_ROLE_CHANGE' THEN 'ROLE: ' || COALESCE(a.details->>'to', 'NEW')
          WHEN a.action = 'USER_ACTIVATE' THEN 'ACTIVATED'
          WHEN a.action = 'USER_DEACTIVATE' THEN 'DEACTIVATED'
          WHEN a.action = 'USER_CREATE' THEN 'USER CREATED'
          WHEN a.action = 'PERMISSIONS_CHANGE' THEN 'PERMISSIONS UPDATED'
          ELSE a.action
        END AS to_status,
        a.action AS action,
        COALESCE(a.reason, CASE WHEN a.details IS NOT NULL THEN a.details::text ELSE 'Elevated operation logged' END) AS reason
      FROM audit_log a
      LEFT JOIN gate_passes gp_al ON a.entity_ref = gp_al.pass_no
      WHERE a.action NOT IN ('USER_LOGIN', 'USER_LOGOUT')
    )
    SELECT * FROM combined_events
  `

  const filters = []
  const params = []

  if (q) {
    params.push(`%${q}%`)
    const p = `$${params.length}`
    filters.push(`(ticket_no ILIKE ${p} OR title ILIKE ${p} OR changed_by ILIKE ${p} OR company_code ILIKE ${p} OR reason ILIKE ${p} OR COALESCE(vehicle_no, '') ILIKE ${p})`)
  }
  if (modFilter && modFilter !== 'All Businesses' && modFilter !== 'All Modules') {
    params.push(modFilter)
    filters.push(`module = $${params.length}`)
  }
  if (passType && passType !== 'All Types') {
    params.push(passType)
    filters.push(`pass_type = $${params.length}`)
  }
  if (deptFilter && deptFilter !== 'All Plants' && deptFilter !== 'All Departments') {
    params.push(deptFilter)
    filters.push(`department = $${params.length}`)
  }
  if (statusTo && statusTo !== 'All Statuses (Moved To)') {
    if (statusTo === 'OVERDUE') {
      filters.push(`is_overdue = true AND action IN ('GateExited', 'GatePartialReturn')`)
    } else if (statusTo === 'GATE EXITED') {
      filters.push(`(to_status = 'GATE EXITED' OR from_status = 'GATE EXITED')`)
    } else {
      params.push(statusTo)
      filters.push(`to_status = $${params.length}`)
    }
  }
  if (overdue === 'true') {
    filters.push(`is_overdue = true AND action IN ('GateExited', 'GatePartialReturn')`)
  }
  if (userFilter && userFilter !== 'All Users (Changed By)' && userFilter !== 'All Agents') {
    params.push(userFilter)
    filters.push(`changed_by = $${params.length}`)
  }
  if (from) {
    params.push(new Date(from))
    filters.push(`created_at >= $${params.length}`)
  }
  if (to) {
    const toDate = new Date(to)
    if (to.length <= 10) toDate.setHours(23, 59, 59, 999)
    params.push(toDate)
    filters.push(`created_at <= $${params.length}`)
  }

  const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : ''
  const fullQuery = `
    SELECT * FROM (${sql}) sub
    ${whereClause}
    ORDER BY created_at DESC, raw_id DESC
    ${format === 'xlsx' ? '' : `LIMIT ${limit}`}
  `

  const { rows } = await query(fullQuery, params)

  // Handle Excel Export
  if (format === 'xlsx') {
    const wb = new ExcelJS.Workbook()
    wb.creator = 'MARS GPMS'
    const ws = wb.addWorksheet('Status Change History')

    ws.columns = [
      { header: 'Ticket / Pass No', key: 'ticket_no', width: 20 },
      { header: 'Type', key: 'pass_type', width: 16 },
      { header: 'Title / Subject', key: 'title', width: 30 },
      { header: 'Business / Company', key: 'company_code', width: 28 },
      { header: 'Department / Plant', key: 'department', width: 22 },
      { header: 'Module', key: 'module', width: 18 },
      { header: 'From Status', key: 'from_status', width: 18 },
      { header: 'To Status (Transition)', key: 'to_status', width: 22 },
      { header: 'Changed By', key: 'changed_by', width: 24 },
      { header: 'Role', key: 'changed_by_role', width: 18 },
      { header: 'Changed At', key: 'created_at', width: 24 },
      { header: 'Reason / Remarks', key: 'reason', width: 35 },
    ]

    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }

    rows.forEach((r) => {
      ws.addRow({
        ticket_no: r.ticket_no,
        pass_type: r.pass_type,
        title: r.title,
        company_code: r.company_code,
        department: r.department,
        module: r.module,
        from_status: r.from_status,
        to_status: r.to_status,
        changed_by: r.changed_by,
        changed_by_role: r.changed_by_role,
        created_at: new Date(r.created_at).toLocaleString(),
        reason: r.reason,
      })
    })

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename="Status_Change_History_${new Date().toISOString().slice(0, 10)}.xlsx"`)
    return wb.xlsx.write(res).then(() => res.end())
  }

  // Also query dropdown options dynamically so the frontend dropdowns are always accurate
  const { rows: usersList } = await query(`SELECT DISTINCT name FROM users ORDER BY name`)
  const { rows: deptList } = await query(`SELECT DISTINCT department FROM gate_passes WHERE department IS NOT NULL ORDER BY department`)

  res.json({
    data: rows.map((r) => ({
      id: r.id,
      ticket: r.ticket_no,
      passType: r.pass_type,
      title: r.title,
      companyCode: r.company_code,
      department: r.department,
      vehicleNo: r.vehicle_no || null,
      expectedReturnDate: r.expected_return_date || null,
      isOverdue: Boolean(r.is_overdue),
      module: r.module,
      transition: {
        from: r.from_status,
        to: r.to_status,
      },
      changedBy: r.changed_by,
      changedByRole: r.changed_by_role,
      changedAt: r.created_at,
      reason: r.reason,
      actor: r.changed_by,
      action: r.action,
      entityType: r.module,
      entityRef: r.ticket_no,
      at: r.created_at,
    })),
    meta: {
      total: rows.length,
      users: usersList.map((u) => u.name),
      departments: deptList.map((d) => d.department),
      modules: ['Gate Pass', 'Store Movement', 'Weighbridge', 'Visitor', 'User Admin', 'Roles & Security'],
      types: ['NRGP', 'RGP', 'SCRAP', 'INWARD', 'STORE', 'VISITOR', 'WEIGHBRIDGE', 'ADMIN'],
      statuses: [
        'PENDING',
        'APPROVED',
        'REJECTED',
        'CHECKED IN',
        'CHECKED OUT',
        'GATE EXITED',
        'NOT RETURNED',
        'RETURNED',
        'OVERDUE',
        'DIRECT CREATE',
        'DATE REVISED',
        'WEIGHED',
        'DELETED',
        'ACTIVATED',
        'DEACTIVATED',
      ],
    },
  })
})

// ───────── role-based approval workflows ─────────
workflowsRouter.use(requirePermission('workflows'))

workflowsRouter.get('/', async (_req, res) => {
  const [rolesRes, screensRes, rolePermsRes, userPermsRes, usersRes] = await Promise.all([
    query(`SELECT id, code, name, description FROM roles ORDER BY id`),
    query(`SELECT code, name, group_name FROM screens ORDER BY group_name, name`),
    query(`SELECT role_id, screen_code FROM role_permissions`),
    query(`SELECT user_id, screen_code FROM user_permissions`),
    query(
      `SELECT u.id, u.name, u.email, u.department, u.phone, u.is_pass_approver, u.use_custom_permissions, r.id AS role_id, r.code AS role, r.name AS role_name
         FROM users u
         JOIN roles r ON r.id = u.role_id
        WHERE u.is_active = true
        ORDER BY u.name`,
    ),
  ])

  const allScreenCodes = screensRes.rows.map((s) => s.code)
  const rolePermsMap = new Map()
  for (const rp of rolePermsRes.rows) {
    if (!rolePermsMap.has(rp.role_id)) rolePermsMap.set(rp.role_id, [])
    rolePermsMap.get(rp.role_id).push(rp.screen_code)
  }
  const userPermsMap = new Map()
  for (const up of userPermsRes.rows) {
    if (!userPermsMap.has(up.user_id)) userPermsMap.set(up.user_id, [])
    userPermsMap.get(up.user_id).push(up.screen_code)
  }

  const users = usersRes.rows.map((u) => {
    const isPassApprover = u.role === 'admin' || Boolean(u.is_pass_approver)
    let modules
    if (u.role === 'admin') {
      modules = [...allScreenCodes]
    } else if (u.use_custom_permissions) {
      const set = new Set(userPermsMap.get(u.id) || [])
      if (isPassApprover && u.role !== 'vendor') set.add('approvals')
      modules = [...set]
    } else {
      const set = new Set(rolePermsMap.get(u.role_id) || [])
      if (isPassApprover && u.role !== 'vendor') set.add('approvals')
      modules = [...set]
    }
    return {
      id: Number(u.id),
      name: u.name,
      email: u.email,
      department: u.department,
      phone: u.phone,
      role: u.role,
      roleName: u.role_name,
      isPassApprover,
      useCustomPermissions: Boolean(u.use_custom_permissions),
      modules: modules.sort(),
    }
  })

  const roles = rolesRes.rows.map((r) => ({
    id: Number(r.id),
    code: r.code,
    name: r.name,
    description: r.description || '',
    users: users.filter((u) => u.role === r.code),
  }))

  res.json({
    screens: screensRes.rows.map((s) => ({ code: s.code, name: s.name, group: s.group_name })),
    employees: users,
    roles,
    users,
  })
})

workflowsRouter.put('/modules', async (req, res) => {
  const { updates } = parse(
    z.object({
      updates: z
        .array(
          z.object({
            userId: z.coerce.number().int().positive(),
            modules: z.array(z.string().trim().min(1)).max(100),
          }),
        )
        .min(1)
        .max(200),
    }),
    req.body,
  )

  const validScreens = new Set((await query('SELECT code FROM screens')).rows.map((s) => s.code))
  for (const upd of updates) {
    for (const m of upd.modules) {
      if (!validScreens.has(m)) throw badRequest(`Unknown module: ${m}`)
    }
  }

  const mails = await tx(async (db) => {
    const changedUsers = []
    for (const upd of updates) {
      const target = (
        await db.query(
          `SELECT u.id, u.name, r.code AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1`,
          [upd.userId],
        )
      ).rows[0]
      if (!target || target.role === 'admin') continue
      const uniqueMods = [...new Set(upd.modules)]
      const canApprove = target.role !== 'vendor' && uniqueMods.includes('approvals')
      await db.query(
        `UPDATE users SET use_custom_permissions = true, is_pass_approver = $1, updated_at = now() WHERE id = $2`,
        [canApprove, target.id],
      )
      await db.query(`DELETE FROM user_permissions WHERE user_id = $1`, [target.id])
      if (uniqueMods.length > 0) {
        await db.query(
          `INSERT INTO user_permissions (user_id, screen_code) SELECT $1, unnest($2::text[])`,
          [target.id, uniqueMods],
        )
      }
      changedUsers.push({ id: target.id, name: target.name, modules: uniqueMods })
    }

    await audit(db, {
      actor: req.user,
      action: 'WORKFLOW_UPDATE',
      entityType: 'workflow',
      entityRef: 'employee-module-access',
      details: { updatedCount: changedUsers.length, users: changedUsers.map((u) => ({ id: u.id, name: u.name, modules: u.modules })) },
      ip: req.ip,
    })

    return notifyAdmins(db, {
      subject: 'Employee Module Access Updated',
      message: `${req.user.name} updated module permissions for ${changedUsers.length} employee(s).`,
      details: {
        'Updated By': req.user.name,
        Employees: changedUsers.map((u) => `${u.name} (${u.modules.length} modules)`).join(', ') || 'None',
      },
      link: '/workflows',
    })
  })

  sendEmails(mails)
  res.json({ ok: true, updated: updates.length })
})

workflowsRouter.post('/users/:id/reset', async (req, res) => {
  const userId = idParam(req.params.id)
  await tx(async (db) => {
    const target = (
      await db.query(
        `SELECT u.id, u.name, r.code AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1`,
        [userId],
      )
    ).rows[0]
    if (!target) throw notFound('User not found')
    await db.query(
      `UPDATE users SET use_custom_permissions = false, is_pass_approver = $1, updated_at = now() WHERE id = $2`,
      [target.role === 'approver' || target.role === 'admin', target.id],
    )
    await db.query(`DELETE FROM user_permissions WHERE user_id = $1`, [target.id])
    await audit(db, {
      actor: req.user,
      action: 'WORKFLOW_UPDATE',
      entityType: 'workflow',
      entityRef: `reset-user-${target.id}`,
      details: { userName: target.name, resetToRole: target.role },
      ip: req.ip,
    })
  })
  res.json({ ok: true })
})

workflowsRouter.put('/approvers', async (req, res) => {
  const { approverIds } = parse(
    z.object({
      approverIds: z.array(z.coerce.number().int().positive()).max(200),
    }),
    req.body,
  )
  const uniqueIds = [...new Set(approverIds)]
  const mails = await tx(async (db) => {
    await db.query(
      `UPDATE users SET is_pass_approver = false
        WHERE role_id IN (SELECT id FROM roles WHERE code NOT IN ('vendor', 'admin'))`,
    )
    await db.query(
      `UPDATE users SET is_pass_approver = true
        WHERE role_id IN (SELECT id FROM roles WHERE code = 'admin')`,
    )
    if (uniqueIds.length > 0) {
      await db.query(
        `UPDATE users SET is_pass_approver = true
          WHERE id = ANY($1::bigint[])
            AND role_id IN (SELECT id FROM roles WHERE code NOT IN ('vendor', 'admin'))`,
        [uniqueIds],
      )
    }
    await audit(db, {
      actor: req.user,
      action: 'WORKFLOW_UPDATE',
      entityType: 'workflow',
      entityRef: 'approver-permissions',
      details: { approverIds: uniqueIds },
      ip: req.ip,
    })
    return notifyAdmins(db, {
      subject: 'Approval Workflow Updated',
      message: `${req.user.name} updated gate pass approver permissions.`,
      details: { 'Updated By': req.user.name, 'Enabled Approver IDs': uniqueIds.join(', ') || 'None (Super Admin default only)' },
      link: '/workflows',
    })
  })
  sendEmails(mails)
  res.json({ approverIds: uniqueIds })
})
