/**
 * Super Admin AI Analytics Engine
 * Aggregates live database metrics across Gate Passes, Approvals, Weighbridge,
 * RGP/Scrap, and Master Data, then queries the LLM for deep analytics and recommendations.
 */

import { one, query } from '../backend/src/db.js'
import { generateLLMCompletion } from './llmClient.js'

/**
 * Gather raw KPI numbers across all GPMS tables.
 * Returns logistics volumes, financial valuations, and operational records.
 */
export async function collectSuperAdminMetrics() {
  const [
    gatePassMetrics,
    passTypeBreakdown,
    approvalMetrics,
    departmentDelays,
    weighbridgeMetrics,
    rgpMetrics,
    scrapMetrics,
    masterMetrics,
    contractorExpiry,
  ] = await Promise.all([
    // 1. Gate Passes total, value, package count, freight
    one(`
      SELECT
        COUNT(*)::int AS total_passes,
        COALESCE(SUM(total_value), 0)::float AS total_material_value,
        COALESCE(SUM(no_of_packages), 0)::int AS total_packages,
        COALESCE(SUM(freight_amount), 0)::float AS total_freight,
        COUNT(*) FILTER (WHERE gate_status = 'AwaitingGate')::int AS awaiting_gate,
        COUNT(*) FILTER (WHERE gate_status = 'Exited')::int AS exited_count,
        COUNT(*) FILTER (WHERE gate_status = 'Entered')::int AS entered_count
      FROM gate_passes
      WHERE deleted_at IS NULL
    `),

    // 1b. Breakdown by type
    query(`
      SELECT gate_pass_type, COUNT(*)::int AS count, COALESCE(SUM(total_value), 0)::float AS value
      FROM gate_passes
      WHERE deleted_at IS NULL
      GROUP BY gate_pass_type
      ORDER BY count DESC
    `),

    // 2. Approvals latency and pipeline
    one(`
      SELECT
        COUNT(*) FILTER (WHERE status = 'Pending')::int AS pending_decisions,
        COUNT(*) FILTER (WHERE status = 'Approved')::int AS approved_count,
        COUNT(*) FILTER (WHERE status = 'Rejected')::int AS rejected_count,
        COALESCE(SUM(total_value) FILTER (WHERE status = 'Pending'), 0)::float AS pending_value_exposure,
        COALESCE(AVG(EXTRACT(EPOCH FROM (decided_at - created_at)) / 3600) FILTER (WHERE decided_at IS NOT NULL), 0)::float AS avg_approval_hours
      FROM gate_passes
      WHERE deleted_at IS NULL
    `),

    // 2b. Slowest approving departments
    query(`
      SELECT
        COALESCE(department, 'General') AS department,
        COUNT(*)::int AS pending_count,
        COALESCE(AVG(EXTRACT(EPOCH FROM (decided_at - created_at)) / 3600), 0)::float AS avg_delay_hours
      FROM gate_passes
      WHERE deleted_at IS NULL
      GROUP BY department
      ORDER BY pending_count DESC, avg_delay_hours DESC
      LIMIT 3
    `),

    // 3. Weighbridge metrics
    one(`
      SELECT
        COUNT(*)::int AS total_slips,
        COALESCE(SUM(net_weight), 0)::float AS total_net_tonnage,
        COALESCE(SUM(gross_weight), 0)::float AS total_gross_tonnage,
        COALESCE(AVG(EXTRACT(EPOCH FROM (out_time - in_time)) / 60) FILTER (WHERE out_time IS NOT NULL), 0)::float AS avg_dwell_minutes,
        COUNT(*) FILTER (WHERE status = 'Pending')::int AS pending_weighments
      FROM weighbridge_entries
    `),

    // 4. RGP Overdue & capital at risk
    one(`
      SELECT
        COUNT(*)::int AS total_rgp,
        COUNT(*) FILTER (WHERE gp.gate_status = 'Exited' AND COALESCE(r.revised_return_date, r.expected_return_date) < CURRENT_DATE)::int AS overdue_count,
        COALESCE(SUM(gp.total_value) FILTER (WHERE gp.gate_status = 'Exited' AND COALESCE(r.revised_return_date, r.expected_return_date) < CURRENT_DATE), 0)::float AS overdue_value_exposure
      FROM gate_passes gp
      JOIN rgp_details r ON r.gate_pass_id = gp.id
      WHERE gp.deleted_at IS NULL
    `),

    // 4b. Scrap realization value
    one(`
      SELECT
        COUNT(*)::int AS scrap_passes,
        COALESCE(SUM(total_value), 0)::float AS total_scrap_value
      FROM gate_passes
      WHERE deleted_at IS NULL AND gate_pass_type = 'SCRAP'
    `),

    // 5. Master Data counts
    one(`
      SELECT
        (SELECT COUNT(*)::int FROM vendors WHERE is_active = true) AS total_vendors,
        (SELECT COUNT(*)::int FROM materials WHERE is_active = true) AS total_materials,
        (SELECT COUNT(*)::int FROM contractors WHERE is_active = true) AS total_contractors,
        (SELECT COUNT(*)::int FROM sub_contractors WHERE is_active = true) AS total_subcontractors,
        (SELECT COUNT(*)::int FROM users WHERE is_active = true) AS total_users
    `),

    // 5b. Contractors expiring within 30 days
    one(`
      SELECT COUNT(*)::int AS expiring_count
      FROM contractors
      WHERE is_active = true AND valid_to IS NOT NULL AND valid_to <= CURRENT_DATE + INTERVAL '30 days'
    `),
  ])

  return {
    gatePasses: {
      totalPasses: gatePassMetrics.total_passes,
      totalMaterialValue: gatePassMetrics.total_material_value,
      totalPackages: gatePassMetrics.total_packages,
      totalFreight: gatePassMetrics.total_freight,
      awaitingGate: gatePassMetrics.awaiting_gate,
      exitedCount: gatePassMetrics.exited_count,
      enteredCount: gatePassMetrics.entered_count,
      topMovementType: passTypeBreakdown.rows[0]?.gate_pass_type || 'INWARD',
      byType: passTypeBreakdown.rows,
    },
    approvals: {
      pendingDecisions: approvalMetrics.pending_decisions,
      approvedCount: approvalMetrics.approved_count,
      rejectedCount: approvalMetrics.rejected_count,
      pendingValueExposure: approvalMetrics.pending_value_exposure,
      avgApprovalHours: Number(approvalMetrics.avg_approval_hours.toFixed(1)),
      bottlenecks: departmentDelays.rows,
    },
    weighbridge: {
      totalSlips: weighbridgeMetrics.total_slips,
      totalNetTonnage: weighbridgeMetrics.total_net_tonnage,
      totalGrossTonnage: weighbridgeMetrics.total_gross_tonnage,
      avgDwellMinutes: Number(weighbridgeMetrics.avg_dwell_minutes.toFixed(0)),
      pendingWeighments: weighbridgeMetrics.pending_weighments,
      discrepanciesCount: 0,
    },
    rgpAndScrap: {
      totalRgp: rgpMetrics.total_rgp,
      overdueCount: rgpMetrics.overdue_count,
      overdueValueExposure: rgpMetrics.overdue_value_exposure,
      scrapPasses: scrapMetrics.scrap_passes,
      totalScrapValue: scrapMetrics.total_scrap_value,
    },
    masterData: {
      totalVendors: masterMetrics.total_vendors,
      totalMaterials: masterMetrics.total_materials,
      totalContractors: masterMetrics.total_contractors,
      totalSubcontractors: masterMetrics.total_subcontractors,
      totalUsers: masterMetrics.total_users,
      expiringContractors: contractorExpiry.expiring_count,
    },
  }
}

/**
 * Execute Super Admin Analytics with LLM evaluation.
 */
export async function getSuperAdminAIAnalytics() {
  const metrics = await collectSuperAdminMetrics()

  const systemPrompt = `You are an elite Industrial Logistics, Supply Chain & Security Auditor analyzing plant Gate Pass Management System (GPMS) data for the Super Admin.
Review the provided JSON metrics covering:
1. Gate Passes (Volume & Material Value)
2. Approvals & Decision Latency
3. Weighbridge & Heavy Material Tonnage
4. RGP Overdue Risk & Scrap Recovery Value
5. Master Data Quality & Contractor Compliance

Return a strictly valid JSON object matching this schema:
{
  "executiveSummary": "A crisp, high-impact 2-sentence executive summary for the Super Admin with key numbers and financial highlight.",
  "healthScore": 88, // integer 0 to 100
  "categories": {
    "gatePasses": {
      "summary": "1 sentence logistics volume and value assessment",
      "riskLevel": "Low" | "Medium" | "High",
      "anomaly": "Any specific outlier or bottleneck noticed",
      "recommendation": "Concrete tactical action for security & dispatch"
    },
    "approvals": {
      "summary": "1 sentence on SLA compliance and locked pending capital",
      "riskLevel": "Low" | "Medium" | "High",
      "anomaly": "Department or approver delays",
      "recommendation": "Action to improve turnaround time"
    },
    "weighbridge": {
      "summary": "1 sentence on tonnage and traffic flow",
      "riskLevel": "Low" | "Medium" | "High",
      "anomaly": "Discrepancy or scale drift notice",
      "recommendation": "Operational recommendation for weighbridge ops"
    },
    "rgpAndScrap": {
      "summary": "1 sentence on overdue returnable equipment and scrap revenue",
      "riskLevel": "Low" | "Medium" | "High",
      "anomaly": "Overdue return risk description",
      "recommendation": "Action to recover overdue materials"
    },
    "masterData": {
      "summary": "1 sentence on vendor, material, and contractor governance",
      "riskLevel": "Low" | "Medium" | "High",
      "anomaly": "Expiring agreements or master hygiene issues",
      "recommendation": "Data cleanup or compliance renewal step"
    }
  }
}`

  const userPrompt = JSON.stringify(metrics)

  const aiInsights = await generateLLMCompletion({
    systemPrompt,
    userPrompt,
    jsonMode: true,
  })

  // Ensure table exists & fetch previous snapshot for historical comparison
  await ensureSnapshotTable()
  const previous = await getLatestPreviousSnapshot()

  // Persist current snapshot
  const saved = await saveSnapshot({
    healthScore: aiInsights?.healthScore || 90,
    executiveSummary: aiInsights?.executiveSummary || '',
    metrics,
    aiInsights,
  })

  return {
    timestamp: new Date().toISOString(),
    currentId: saved?.id || null,
    metrics,
    ai: aiInsights,
    previous: previous || null,
  }
}

/** Ensure the historical snapshot table exists in PostgreSQL */
export async function ensureSnapshotTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS ai_analytics_snapshots (
      id bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
      created_at timestamptz NOT NULL DEFAULT now(),
      health_score integer NOT NULL,
      executive_summary text NOT NULL,
      metrics jsonb NOT NULL,
      ai_insights jsonb NOT NULL
    )
  `)
}

/** Save a new AI analytics run */
export async function saveSnapshot({ healthScore, executiveSummary, metrics, aiInsights }) {
  const row = await one(
    `INSERT INTO ai_analytics_snapshots (health_score, executive_summary, metrics, ai_insights)
     VALUES ($1, $2, $3, $4)
     RETURNING id, created_at`,
    [healthScore, executiveSummary, JSON.stringify(metrics), JSON.stringify(aiInsights)]
  )
  return row
}

/** Get the most recent previous snapshot (excluding the one just created) */
export async function getLatestPreviousSnapshot() {
  const row = await one(`
    SELECT id, created_at, health_score, executive_summary, metrics, ai_insights
    FROM ai_analytics_snapshots
    ORDER BY created_at DESC
    LIMIT 1
  `)
  return row
}

/** Get list of historical snapshots for timeline comparison */
export async function getSnapshotHistory(limit = 10) {
  await ensureSnapshotTable()
  const { rows } = await query(
    `SELECT id, created_at, health_score, executive_summary, metrics, ai_insights
     FROM ai_analytics_snapshots
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit]
  )
  return rows
}

