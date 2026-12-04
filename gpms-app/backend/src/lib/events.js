import nodemailer from 'nodemailer'
import { config } from '../config.js'

const transporter = config.smtp ? nodemailer.createTransport(config.smtp) : null
let testTransportHook = null

export function setEmailTransportForTest(fn) {
  testTransportHook = fn || null
}

const esc = (v) =>
  String(v ?? '—')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

const fmtInr = (n) => `INR ${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

function wrapEmailHtml({ title, badge, message, rows = [], tableHtml = '', ctaUrl, ctaLabel = 'Open in GPMS' }) {
  const rowsHtml = rows
    .filter(([, val]) => val !== undefined && val !== null && val !== '')
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:12px;width:36%;font-weight:600;">${esc(k)}</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;">${esc(v)}</td></tr>`,
    )
    .join('')

  return `
  <div style="font-family:Segoe UI,Arial,sans-serif;background:#f8fafc;padding:24px;color:#0f172a;">
    <div style="max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#0f172a;color:#ffffff;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <div style="font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#94a3b8;">MARS Gate Pass Management System</div>
          <div style="font-size:17px;font-weight:700;margin-top:2px;">${esc(title)}</div>
        </div>
        ${badge ? `<span style="background:#4f46e5;color:#ffffff;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;">${esc(badge)}</span>` : ''}
      </div>
      <div style="padding:20px;">
        <p style="margin:0 0 16px 0;font-size:14px;line-height:1.5;color:#1e293b;">${esc(message)}</p>
        ${rowsHtml ? `<table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:16px;">${rowsHtml}</table>` : ''}
        ${tableHtml}
        ${ctaUrl ? `<div style="margin-top:20px;"><a href="${esc(ctaUrl)}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:13px;font-weight:600;">${esc(ctaLabel)}</a></div>` : ''}
      </div>
      <div style="background:#f1f5f9;padding:12px 20px;font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;">
        This is an automated notification from MARS GPMS. Please do not reply directly to this email.
      </div>
    </div>
  </div>`
}

/** Append an approval-timeline event. Pass a transaction client when inside tx(). */
export function addTimeline(db, { entityType, entityId, event, actor, remarks }) {
  return db.query(
    `INSERT INTO approval_timeline (entity_type, entity_id, event, actor_id, actor_name, remarks) VALUES ($1, $2, $3, $4, $5, $6)`,
    [entityType, entityId, event, actor?.id ?? null, actor?.name ?? 'Visitor', remarks || null],
  )
}

export function audit(db, { actor, action, entityType, entityRef, reason, details, ip }) {
  return db.query(
    `INSERT INTO audit_log (actor_id, actor_name, action, entity_type, entity_ref, reason, details, ip_address) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [actor.id, actor.name, action, entityType, entityRef, reason || null, details ? JSON.stringify(details) : null, ip || null],
  )
}

export const adminIds = async (db) =>
  (await db.query(`SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'admin' AND u.is_active`)).rows.map((r) => r.id)

export const approverIds = async (db) =>
  (await db.query(`SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code <> 'vendor' AND u.is_active AND u.is_pass_approver = true`)).rows.map((r) => r.id)

export const securityIds = async (db) =>
  (await db.query(`SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'security' AND u.is_active`)).rows.map((r) => r.id)

/** In-app notification for each user id; email is sent after commit via sendEmails(). Super Admins receive all change emails. */
export async function notify(db, userIds, message, link, options = {}) {
  const { includeAdmins = true, subject, html, text } = options
  const ids = [...new Set((userIds || []).filter(Boolean))]
  if (ids.length) {
    await db.query(
      `INSERT INTO notifications (user_id, message, link) SELECT unnest($1::bigint[]), $2, $3`,
      [ids, message, link || null],
    )
  }
  const emailIds = includeAdmins ? [...new Set([...ids, ...(await adminIds(db))])] : ids
  if (!emailIds.length) return []
  const { rows } = await db.query(`SELECT email FROM users WHERE id = ANY($1::bigint[]) AND is_active`, [emailIds])
  const url = `${config.appUrl}/#${link || '/'}`
  return rows.map((r) => ({
    to: r.email,
    subject: subject || `GPMS: ${message}`,
    text: text || `${message}\n\n${url}`,
    ...(html ? { html } : {}),
  }))
}

/** Notify recipients + all active Super Admins with full gate pass details (header, items, RGP trips). */
export async function notifyGatePass(db, { passId, userIds = [], message, link, eventTitle, extraNotes }) {
  const passRes = await db.query(
    `SELECT gp.*, u.name AS requester_name, v.name AS vendor_name, ab.name AS approved_by_name,
            rd.expected_return_date, rd.revised_return_date, sm.from_location, sm.to_location, sm.movement_type
       FROM gate_passes gp
       JOIN users u ON u.id = gp.requester_id
       LEFT JOIN vendors v ON v.id = gp.vendor_id
       LEFT JOIN users ab ON ab.id = gp.approved_by
       LEFT JOIN rgp_details rd ON rd.gate_pass_id = gp.id
       LEFT JOIN store_movement_details sm ON sm.gate_pass_id = gp.id
      WHERE gp.id = $1`,
    [passId],
  )
  const p = passRes.rows[0]
  if (!p) return notify(db, userIds, message, link)

  const items = (
    await db.query(
      `SELECT line_no, description, uom_code, quantity, approx_value, remarks FROM gate_pass_items WHERE gate_pass_id = $1 ORDER BY line_no`,
      [passId],
    )
  ).rows

  const rgpReturns =
    p.gate_pass_type === 'RGP'
      ? (
          await db.query(
            `SELECT trip_no, returned_qty, cumulative_qty, balance_qty, variance_status, vehicle_no, driver_name
               FROM rgp_return_entries WHERE gate_pass_id = $1 ORDER BY trip_no ASC`,
            [passId],
          )
        ).rows
      : []

  const partyOrRoute = p.gate_pass_type === 'STORE' ? `${p.from_location || ''} -> ${p.to_location || ''}` : p.vendor_name || '—'
  const url = `${config.appUrl}/#${link || `/pass/${passId}`}`

  const rows = [
    ['Gate Pass No.', p.pass_no],
    ['Type', p.gate_pass_type],
    ['Approval Status', p.status],
    ['Gate Status', p.gate_status],
    ['Requester', p.requester_name],
    ['Department', p.department || '—'],
    [p.gate_pass_type === 'STORE' ? 'Route' : 'Party / Vendor', partyOrRoute],
    ['Purpose', p.purpose || '—'],
    ['Vehicle No.', p.vehicle_no || '—'],
    ['Driver / Carrier', p.driver_name || '—'],
    ['Invoice / PO No.', p.invoice_no || p.po_number || '—'],
    ['Seal No.', p.seal_no || '—'],
    ['Total Value', fmtInr(p.total_value)],
    p.expected_return_date ? ['Expected Return', String(p.revised_return_date || p.expected_return_date).slice(0, 10)] : null,
    p.approved_by_name ? ['Approved / Decided By', p.approved_by_name] : null,
    p.decision_remarks ? ['Decision Remarks', p.decision_remarks] : null,
    extraNotes ? ['Notes', extraNotes] : null,
  ].filter(Boolean)

  const itemsHtml = items.length
    ? `<div style="font-size:12px;font-weight:700;text-transform:uppercase;color:#475569;margin:12px 0 6px;">Material Particulars (${items.length})</div>
       <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;font-size:12px;">
         <thead><tr style="background:#f8fafc;color:#475569;text-align:left;">
           <th style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">#</th>
           <th style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">Item Description</th>
           <th style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">Qty</th>
           <th style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">UOM</th>
           <th style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">Value</th>
         </tr></thead>
         <tbody>${items
           .map(
             (i) =>
               `<tr><td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">${i.line_no}</td><td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">${esc(i.description)}</td><td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;text-align:right;">${esc(i.quantity)}</td><td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">${esc(i.uom_code)}</td><td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;text-align:right;">${fmtInr(i.approx_value)}</td></tr>`,
           )
           .join('')}</tbody>
       </table>`
    : ''

  const tripsHtml = rgpReturns.length
    ? `<div style="font-size:12px;font-weight:700;text-transform:uppercase;color:#475569;margin:14px 0 6px;">RGP Return Trips</div>
       <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;font-size:12px;">
         <thead><tr style="background:#f8fafc;color:#475569;text-align:left;">
           <th style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">Trip</th>
           <th style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">Received</th>
           <th style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">Balance</th>
           <th style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">Vehicle / Driver</th>
           <th style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">Variance</th>
         </tr></thead>
         <tbody>${rgpReturns
           .map(
             (r) =>
               `<tr><td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">Trip #${r.trip_no}</td><td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;text-align:right;">${esc(r.returned_qty)}</td><td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;text-align:right;">${esc(r.balance_qty)}</td><td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">${esc([r.vehicle_no, r.driver_name].filter(Boolean).join(' / ') || '—')}</td><td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;">${esc(r.variance_status)}</td></tr>`,
           )
           .join('')}</tbody>
       </table>`
    : ''

  const html = wrapEmailHtml({
    title: eventTitle || `${p.pass_no} — Gate Pass Update`,
    badge: p.status,
    message,
    rows,
    tableHtml: itemsHtml + tripsHtml,
    ctaUrl: url,
    ctaLabel: 'View Gate Pass Details',
  })

  const textLines = [
    message,
    '',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    '',
    items.length ? 'Items:' : '',
    ...items.map((i) => `  - #${i.line_no} ${i.description}: ${i.quantity} ${i.uom_code} (${fmtInr(i.approx_value)})`),
    '',
    `View in GPMS: ${url}`,
  ].filter((x) => x !== undefined)

  return notify(db, userIds, message, link || `/pass/${passId}`, {
    includeAdmins: true,
    subject: `GPMS [${p.pass_no}]: ${message}`,
    html,
    text: textLines.join('\n'),
  })
}

/** Notify only the requested recipients (Host, Security) + Visitor email with full visitor pass details. */
export async function notifyVisitor(db, { visitorId, userIds = [], message, link = '/visitors', extraEmails = [] }) {
  const v = (
    await db.query(
      `SELECT pass_no, visitor_name, visitor_email, contact_no, coming_from, host_name, purpose, visit_type, status, decision_remarks
         FROM visitor_gate_passes WHERE id = $1`,
      [visitorId],
    )
  ).rows[0]
  if (!v) return notify(db, userIds, message, link)

  const url = `${config.appUrl}/#${link}`
  const rows = [
    ['Visitor Pass No.', v.pass_no],
    ['Visitor Name', v.visitor_name],
    ['Company / From', v.coming_from],
    ['Contact No.', v.contact_no],
    ['Whom to Meet (Host)', v.host_name],
    ['Visit Type', v.visit_type || 'General Visit'],
    ['Purpose', v.purpose],
    ['Status', v.status],
    v.decision_remarks ? ['Remarks', v.decision_remarks] : null,
  ].filter(Boolean)

  const html = wrapEmailHtml({
    title: `Visitor Pass ${v.pass_no}`,
    badge: v.status,
    message,
    rows,
    ctaUrl: url,
    ctaLabel: 'Open Visitor Register',
  })
  const text = [message, '', ...rows.map(([k, val]) => `${k}: ${val}`), '', `View in GPMS: ${url}`].join('\n')

  const mails = await notify(db, userIds, message, link, {
    includeAdmins: false,
    subject: `GPMS Visitor [${v.pass_no}]: ${message}`,
    html,
    text,
  })
  for (const em of extraEmails.filter(Boolean)) {
    if (!mails.some((m) => m.to === em)) {
      mails.push({ to: em, subject: `GPMS Visitor [${v.pass_no}]: ${message}`, html, text })
    }
  }
  return mails
}

/** Notify all active Super Admins of any system/admin change (roles, workflows, users, weighbridge, etc.). */
export async function notifyAdmins(db, { subject, message, details = {}, link = '/' }) {
  const ids = await adminIds(db)
  if (!ids.length) return []
  const { rows } = await db.query(`SELECT email FROM users WHERE id = ANY($1::bigint[]) AND is_active`, [ids])
  const url = `${config.appUrl}/#${link}`
  const detailRows = Object.entries(details).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v ?? '—')])
  const html = wrapEmailHtml({
    title: subject,
    badge: 'Admin Alert',
    message,
    rows: detailRows,
    ctaUrl: url,
  })
  const text = [message, '', ...detailRows.map(([k, v]) => `${k}: ${v}`), '', `Open GPMS: ${url}`].join('\n')
  return rows.map((r) => ({ to: r.email, subject: `GPMS: ${subject}`, html, text }))
}

export async function workflowForDepartment(db, department) {
  if (!department) return null
  const { rows } = await db.query(`SELECT department, approver_ids, approval_mode FROM department_workflows WHERE lower(department) = lower($1)`, [department])
  return rows[0] || null
}

export async function departmentApproverIds(db, department) {
  const wf = await workflowForDepartment(db, department)
  if (wf && Array.isArray(wf.approver_ids) && wf.approver_ids.length > 0) {
    const { rows } = await db.query(`SELECT id FROM users WHERE id = ANY($1::bigint[]) AND is_active`, [wf.approver_ids])
    if (rows.length > 0) return rows.map((r) => r.id)
  }
  return approverIds(db)
}

/** Fire-and-forget email delivery. Without SMTP configured, emails are logged in development. */
export function sendEmails(mails) {
  for (const m of mails.flat()) {
    if (!m || !m.to) continue
    const payload = { from: config.smtp?.from || 'GPMS <no-reply@mars.local>', ...m }
    if (testTransportHook) {
      Promise.resolve(testTransportHook(payload)).catch(() => {})
    } else if (transporter) {
      transporter.sendMail(payload).catch((e) => console.error('Email failed:', e.message))
    } else if (config.env === 'development') {
      console.log(`[email] to=${payload.to} subject="${payload.subject}"`)
    }
  }
}
