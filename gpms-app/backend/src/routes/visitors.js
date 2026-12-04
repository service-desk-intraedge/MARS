import { randomBytes } from 'node:crypto'
import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { config } from '../config.js'
import { nextDocumentNo, one, query, tx } from '../db.js'
import { authenticate } from '../lib/auth.js'
import { addTimeline, notifyVisitor, securityIds, sendEmails } from '../lib/events.js'
import { conflict, forbidden, notFound, parse } from '../lib/http.js'
import { idParam, optText, z } from '../lib/validators.js'

const SELECT = `
  SELECT v.*, h.skin_disease, h.eye_disease, h.respiratory_disease, h.allergies, h.typhoid_history, h.details AS health_details,
         h.gmp_acknowledged, h.signature_name, h.has_health_flag, d.name AS decided_by_name
    FROM visitor_gate_passes v
    JOIN visitor_health_declarations h ON h.visitor_gate_pass_id = v.id
    LEFT JOIN users d ON d.id = v.decided_by`

const toVisitor = (r) => ({
  id: r.id,
  passNo: r.pass_no,
  photo: r.photo || null,
  name: r.visitor_name,
  contactNo: r.contact_no,
  comingFrom: r.coming_from,
  hostName: r.host_name,
  hostUserId: r.host_user_id || null,
  hostEmail: r.host_email || null,
  visitorEmail: r.visitor_email || null,
  quizPassed: Boolean(r.quiz_passed),
  purpose: r.purpose,
  visitType: r.visit_type || (r.purpose?.includes('Factory Visit') ? 'Factory Visit' : 'General Visit'),
  shoeSize: r.shoe_size || null,
  ppeRequirements: r.ppe_requirements || null,
  safetyChecklist: r.safety_checklist || null,
  laptopDetails: r.laptop_details,
  status: r.status,
  decidedBy: r.decided_by_name,
  decidedAt: r.decided_at,
  decisionRemarks: r.decision_remarks,
  inTime: r.in_time,
  outTime: r.out_time,
  createdAt: r.created_at,
  health: {
    skinDisease: r.skin_disease,
    eyeDisease: r.eye_disease,
    respiratoryDisease: r.respiratory_disease,
    allergies: r.allergies,
    typhoidHistory: r.typhoid_history,
    details: r.health_details,
    hasFlag: r.has_health_flag,
  },
})

// ───────── public (no login): visitor scans the QR at the gate ─────────
export const publicRouter = Router()
const limiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: config.env === 'test' ? 1000 : 30, standardHeaders: 'draft-8', legacyHeaders: false })

const applySchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(100),
    contactNo: z.string().trim().regex(/^\d{10}$/, 'Enter a 10-digit mobile number'),
    visitorEmail: z.email().trim().optional().nullable().or(z.literal('').transform(() => null)),
    comingFrom: z.string().trim().min(1, 'Company is required').max(150),
    hostUserId: z.coerce.number().int().positive().optional().nullable(),
    hostName: z.string().trim().min(1, 'Whom to meet is required').max(100),
    purpose: optText(300),
    visitType: z.enum(['General Visit', 'Factory Visit']).optional().default('General Visit'),
    shoeSize: z.string().optional().nullable(),
    ppeRequirements: z.any().optional().nullable(),
    safetyChecklist: z.any().optional().nullable(),
    laptopDetails: optText(150),
    photo: z.string().optional().nullable(),
    quizPassed: z.boolean().optional().default(true),
    health: z.object({
      skinDisease: z.boolean(),
      eyeDisease: z.boolean(),
      respiratoryDisease: z.boolean(),
      allergies: z.boolean(),
      typhoidHistory: z.boolean(),
      details: optText(500),
    }),
    gmpAcknowledged: z.literal(true, { message: 'You must accept the GMP guidelines' }),
    signatureName: z.string().trim().min(1, 'Signature is required').max(100),
  })
  .refine((d) => !Object.entries(d.health).some(([k, v]) => k !== 'details' && v) || d.health.details, {
    path: ['health', 'details'],
    message: 'Please give brief details',
  })
  .refine((d) => d.signatureName.trim().toLowerCase() === d.name.trim().toLowerCase(), {
    path: ['signatureName'],
    message: 'Signature must match your name exactly',
  })

publicRouter.get('/hosts', async (_req, res) => {
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, u.department, r.name AS role_name
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE u.is_active = true AND r.code <> 'vendor'
      ORDER BY COALESCE(u.department, 'General'), u.name`,
  )
  res.json({
    data: rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      department: r.department || 'General',
      role: r.role_name,
    })),
  })
})

publicRouter.post('/visitors', limiter, async (req, res) => {
  const d = parse(applySchema, req.body)
  const accessToken = randomBytes(24).toString('base64url')
  let mails = []
  const passNo = await tx(async (db) => {
    const no = await nextDocumentNo(db, 'VIS')
    const host = d.hostUserId
      ? (await db.query('SELECT id, name, email FROM users WHERE id = $1 AND is_active LIMIT 1', [d.hostUserId])).rows[0]
      : (await db.query('SELECT id, name, email FROM users WHERE lower(name) = lower($1) AND is_active LIMIT 1', [d.hostName])).rows[0]
    const resolvedHostName = host?.name || d.hostName
    const resolvedHostEmail = host?.email || null
    const { rows } = await db.query(
      `INSERT INTO visitor_gate_passes (pass_no, access_token, visitor_name, contact_no, visitor_email, coming_from, host_user_id, host_name, host_email, purpose, laptop_details, photo, visit_type, shoe_size, ppe_requirements, safety_checklist, quiz_passed)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING id`,
      [
        no,
        accessToken,
        d.name,
        d.contactNo,
        d.visitorEmail || null,
        d.comingFrom,
        host?.id || null,
        resolvedHostName,
        resolvedHostEmail,
        d.purpose,
        d.laptopDetails,
        d.photo || null,
        d.visitType || 'General Visit',
        d.shoeSize || null,
        d.ppeRequirements ? JSON.stringify(d.ppeRequirements) : null,
        d.safetyChecklist ? JSON.stringify(d.safetyChecklist) : null,
        Boolean(d.quizPassed),
      ],
    )
    const id = rows[0].id
    const h = d.health
    await db.query(
      `INSERT INTO visitor_health_declarations (visitor_gate_pass_id, skin_disease, eye_disease, respiratory_disease, allergies, typhoid_history, details, gmp_acknowledged, signature_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id, h.skinDisease, h.eyeDisease, h.respiratoryDisease, h.allergies, h.typhoidHistory, h.details, true, d.signatureName],
    )
    await addTimeline(db, { entityType: 'visitor', entityId: id, event: 'Submitted', actor: { id: null, name: d.name } })
    const flagged = h.skinDisease || h.eyeDisease || h.respiratoryDisease || h.allergies || h.typhoidHistory
    const secIds = await securityIds(db)
    mails = await notifyVisitor(db, {
      visitorId: id,
      userIds: [host?.id, ...secIds],
      message: flagged
        ? `Visitor ${d.name} (${d.comingFrom}) declared a health condition — review needed (Host: ${resolvedHostName})`
        : `Visitor ${d.name} (${d.comingFrom}) requested entry to meet ${resolvedHostName}`,
      link: '/approvals?tab=visitors',
      extraEmails: d.visitorEmail ? [d.visitorEmail] : [],
    })
    return no
  })
  sendEmails(mails)
  res.status(201).json({ passNo, accessToken, status: 'Pending' })
})

publicRouter.get('/lookup', limiter, async (req, res) => {
  const contactNo = String(req.query.contactNo || '').trim()
  if (!/^\d{10}$/.test(contactNo)) return res.json({ found: false })
  // Check visitor_gate_passes first
  let r = await one(
    `SELECT visitor_name, coming_from, photo
       FROM visitor_gate_passes
      WHERE contact_no = $1 AND photo IS NOT NULL AND photo <> ''
      ORDER BY id DESC LIMIT 1`,
    [contactNo],
  )
  if (!r) {
    // Also check visitors_registers table if captured at gate
    const reg = await one(
      `SELECT name AS visitor_name, coming_from, photo
         FROM visitors_registers
        WHERE contact_number = $1 AND photo IS NOT NULL AND photo <> ''
        ORDER BY id DESC LIMIT 1`,
      [contactNo],
    )
    if (reg) r = reg
  }
  if (!r) return res.json({ found: false })
  res.json({ found: true, name: r.visitor_name, comingFrom: r.coming_from, photo: r.photo })
})

publicRouter.get('/visitors/:token', async (req, res) => {
  const r = await one(
    `SELECT v.pass_no, v.visitor_name, v.host_name, v.status, v.in_time, v.out_time, v.decision_remarks, d.name AS decided_by_name
       FROM visitor_gate_passes v
       LEFT JOIN users d ON d.id = v.decided_by
      WHERE v.access_token = $1`,
    [req.params.token],
  )
  if (!r) throw notFound('Visitor pass not found')
  res.json({
    passNo: r.pass_no,
    name: r.visitor_name,
    hostName: r.host_name,
    status: r.status,
    decidedBy: r.decided_by_name || null,
    decisionRemarks: r.decision_remarks || null,
    inTime: r.in_time,
    outTime: r.out_time,
  })
})

// ───────── staff & hosts ─────────
export const router = Router()
router.use(authenticate)

router.get('/', async (req, res) => {
  const p = req.user.permissions
  const canSeeAllVisitors = req.user.role === 'admin' || p.has('visitors') || p.has('reports')
  const mineOnly = req.query.mine === 'true' || !canSeeAllVisitors
  const q = parse(
    z.object({
      status: z.enum(['Pending', 'Approved', 'Rejected']).optional(),
      inside: z.enum(['true']).optional(),
      mine: z.enum(['true', 'false']).optional(),
      from: z.iso.date().optional(),
      to: z.iso.date().optional(),
      q: optText(100),
      limit: z.coerce.number().int().min(1).max(500).default(200),
    }),
    req.query,
  )
  const where = []
  const params = []
  const add = (sql, v) => (params.push(v), where.push(sql.replace('?', `$${params.length}`)))
  if (mineOnly) add('v.host_user_id = ?', req.user.id)
  if (q.status) add('v.status = ?', q.status)
  if (q.inside) where.push('v.in_time IS NOT NULL AND v.out_time IS NULL')
  if (q.from) add('v.created_at >= ?::date', q.from)
  if (q.to) add(`v.created_at < (?::date + interval '1 day')`, q.to)
  if (q.q) {
    const term = `%${q.q}%`
    params.push(term)
    const p1 = `$${params.length}`
    where.push(`(v.pass_no ILIKE ${p1} OR v.visitor_name ILIKE ${p1} OR v.contact_no ILIKE ${p1} OR v.coming_from ILIKE ${p1} OR v.host_name ILIKE ${p1})`)
  }
  const { rows } = await query(`${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY v.created_at DESC LIMIT ${q.limit}`, params)

  // System-wide counts for security/admin, or host-scoped counts for individual hosts
  const statsWhere = mineOnly ? `WHERE host_user_id = $1` : ''
  const statsRes = await query(
    `SELECT 
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE in_time IS NOT NULL AND out_time IS NULL)::int AS inside,
      COUNT(*) FILTER (WHERE status = 'Pending')::int AS pending,
      COUNT(*) FILTER (WHERE status = 'Approved')::int AS approved,
      COUNT(*) FILTER (WHERE status = 'Rejected')::int AS rejected,
      COUNT(*) FILTER (WHERE visit_type = 'Factory Visit' OR purpose ILIKE '%Factory Visit%')::int AS factory
    FROM visitor_gate_passes ${statsWhere}`,
    mineOnly ? [req.user.id] : [],
  )
  const counts = statsRes.rows[0] || { total: 0, inside: 0, pending: 0, approved: 0, rejected: 0, factory: 0 }

  res.json({ data: rows.map(toVisitor), counts })
})

router.post('/:id/decision', async (req, res) => {
  const id = idParam(req.params.id)
  const { decision, remarks } = parse(
    z.object({ decision: z.enum(['Approved', 'Rejected']), remarks: optText(500) }).refine((d) => d.decision === 'Approved' || d.remarks, { path: ['remarks'], message: 'Remarks are required to reject' }),
    req.body,
  )
  let mails = []
  await tx(async (db) => {
    const v = (await db.query('SELECT pass_no, visitor_name, visitor_email, host_user_id, host_name, status FROM visitor_gate_passes WHERE id = $1 FOR UPDATE', [id])).rows[0]
    if (!v) throw notFound('Visitor pass not found')
    const isHost = v.host_user_id && Number(v.host_user_id) === Number(req.user.id)
    const isAllowed = req.user.role === 'admin' || req.user.permissions.has('visitors') || isHost
    if (!isAllowed) throw forbidden('Only the selected host or Security can approve/reject this visitor request')
    if (v.status !== 'Pending') throw conflict(`Visitor request is already ${v.status.toLowerCase()}`)
    await db.query('UPDATE visitor_gate_passes SET status = $1, decided_by = $2, decided_at = now(), decision_remarks = $3 WHERE id = $4', [decision, req.user.id, remarks, id])
    await addTimeline(db, { entityType: 'visitor', entityId: id, event: decision, actor: req.user, remarks })

    // Notify host, security & Super Admin of the decision outcome (plus visitor email)
    const secIds = await securityIds(db)
    const notifyUsers = [v.host_user_id, ...secIds].filter((uid) => uid && Number(uid) !== Number(req.user.id))
    mails = await notifyVisitor(db, {
      visitorId: id,
      userIds: notifyUsers,
      message: `Visitor pass ${v.pass_no} (${v.visitor_name}) was ${decision.toLowerCase()} by ${req.user.name}`,
      link: '/visitors',
      extraEmails: v.visitor_email ? [v.visitor_email] : [],
    })
  })
  sendEmails(mails)
  res.json(toVisitor(await one(`${SELECT} WHERE v.id = $1`, [id])))
})

router.post('/:id/:move', async (req, res) => {
  if (!req.user.permissions.has('visitors')) throw forbidden()
  const id = idParam(req.params.id)
  const move = req.params.move
  if (!['check-in', 'check-out'].includes(move)) throw notFound()
  const mails = await tx(async (db) => {
    const v = (await db.query('SELECT pass_no, visitor_name, visitor_email, host_user_id, status, in_time, out_time FROM visitor_gate_passes WHERE id = $1 FOR UPDATE', [id])).rows[0]
    if (!v) throw notFound('Visitor pass not found')
    if (v.status !== 'Approved') throw conflict('Visitor is not approved for entry')
    if (move === 'check-in') {
      if (v.in_time) throw conflict('Visitor is already checked in')
      await db.query('UPDATE visitor_gate_passes SET in_time = now(), checked_in_by = $1 WHERE id = $2', [req.user.id, id])
    } else {
      if (!v.in_time || v.out_time) throw conflict('Visitor is not inside the plant')
      await db.query('UPDATE visitor_gate_passes SET out_time = now() WHERE id = $1', [id])
    }
    await addTimeline(db, { entityType: 'visitor', entityId: id, event: move === 'check-in' ? 'CheckedIn' : 'CheckedOut', actor: req.user })
    const secIds = await securityIds(db)
    return notifyVisitor(db, {
      visitorId: id,
      userIds: [v.host_user_id, ...secIds].filter(Boolean),
      message: `Visitor ${v.visitor_name} (${v.pass_no}) ${move === 'check-in' ? 'checked in' : 'checked out'} by ${req.user.name}`,
      link: '/visitors',
      extraEmails: v.visitor_email ? [v.visitor_email] : [],
    })
  })
  sendEmails(mails)
  res.json(toVisitor(await one(`${SELECT} WHERE v.id = $1`, [id])))
})
