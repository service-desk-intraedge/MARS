# MARS GPMS — Super Admin AI Analytics Hub: Terminology & Guide

This document explains every section, metric, financial valuation, and AI diagnostic visible on the **Super Admin AI Analytics Hub** dashboard in MARS GPMS (Gate Pass Management System).

---

## 1. Top Executive Banner: Strategic Briefing

### 1.1 **Super Admin AI Strategic Briefing**
* **What it is:** An executive-level natural language summary synthesized by the AI (or heuristic backup) across all five operational domains.
* **Why it matters:** Instead of manually reviewing dozens of registers and database tables, the Super Admin receives an instant high-level overview of overall plant material movement, financial exposure, tonnage, and approval SLA compliance.

### 1.2 **Ops Health Score (e.g., `92/100`)**
* **What it is:** An operational composite score (from 0 to 100) reflecting plant gate efficiency, safety compliance, and risk containment.
* **How it is evaluated:** Deductions are applied for overdue RGP items (risk of asset loss), stalled approval pipelines (SLA delays), pending gate backlogs, or expiring safety agreements.
* **Score ranges:**
  * **90–100 (Optimal / Green):** Smooth operations, minimal overdue items, healthy approval turnaround.
  * **75–89 (Attention / Amber):** Moderate bottlenecks in one or two departments or some overdue returns.
  * **Below 75 (Critical / Red):** Significant overdue capital exposure or major gate/approval delays.

### 1.3 **"Re-Synthesize" Button**
* Triggers an immediate re-query of all latest database records and re-evaluates them through the AI/LLM engine without needing to reload the entire web page.

---

## 2. KPI Card 1: Gate Passes & Movement 📦

Focuses on overall physical movement of materials through plant security gates and financial transit values.

| Term / Metric | Meaning | Technical Source |
|---|---|---|
| **Total Volume (e.g., `12 passes`)** | Total number of non-deleted gate passes created across all types (`NRGP`, `RGP`, `SCRAP`, `INWARD`, `STORE`). | `COUNT(*) FROM gate_passes WHERE deleted_at IS NULL` |
| **Packages Dispatched (e.g., `34 units`)** | Aggregate number of boxes, cartons, drums, or packages declared across active passes. | `SUM(no_of_packages) FROM gate_passes` |
| **Material Value in Transit (e.g., `₹4,67,070`)** | Total monetary value of all materials and equipment authorized to move in or out of the plant. | `SUM(total_value) FROM gate_passes` |
| **Freight Spend (e.g., `₹29,290`)** | Total logistical transportation / freight charges associated with passes (paid or to be paid to transporters). | `SUM(freight_amount) FROM gate_passes` |
| **Active vehicles at gate (e.g., `1`)** | Vehicles or passes currently waiting at the security checkpoint with status `AwaitingGate`. | `COUNT(*) WHERE gate_status = 'AwaitingGate'` |
| **Risk Badge (e.g., `Low Risk`)** | Assesses gate congestion or unauthorized movements. Becomes **Medium/High** if vehicle queues exceed threshold or seal discrepancies occur. | AI Risk Engine |
| **AI Diagnostic & Action** | Identifies the dominant material movement type and provides security directives (e.g., seal verification, dispatch scheduling). | AI / Heuristic analysis |

---

## 3. KPI Card 2: Approvals & SLA Pipeline ⏱️

Tracks managerial decision efficiency and locked working capital waiting for sign-off.

| Term / Metric | Meaning | Technical Source |
|---|---|---|
| **Pending Decisions (e.g., `3 items`)** | Gate passes submitted by users that are currently awaiting approver sign-off. | `COUNT(*) WHERE status = 'Pending'` |
| **Avg SLA Latency (e.g., `67.2 hrs`)** | The average time elapsed between when a pass was submitted and when an approver decided (Approved or Rejected). | `AVG(decided_at - created_at)` in hours |
| **Capital Stuck in Approval Pipeline (e.g., `₹11,400`)** | **Working Capital Exposure:** The cumulative monetary value of all materials currently held in `Pending` status. Materials cannot physically leave or enter until authorized. | `SUM(total_value) WHERE status = 'Pending'` |
| **Risk Badge (e.g., `Low Risk` / `Medium Risk`)** | Flags whether pending approval volumes or latency violate plant Service Level Agreements (SLAs). | Evaluated against SLA targets (e.g., >24–48h delays) |
| **AI Diagnostic & Action** | Highlights departments causing bottlenecks (e.g., Maintenance, Stores) and suggests sending notification alerts to sluggish approvers. | AI / Heuristic analysis |

---

## 4. KPI Card 3: Weighbridge & Tonnage ⚖️

Monitors gross bulk cargo, raw materials, scrap tonnage, and truck scale dwell times.

| Term / Metric | Meaning | Technical Source |
|---|---|---|
| **Total Net Weight (e.g., `10000.00 MT`)** | Total payload material weight entering/leaving the plant, calculated as Gross Weight minus Tare (empty truck) Weight. (MT = Metric Tonnes). | `SUM(gross_weight - tare_weight)` from `weighbridge_entries` |
| **Gross Weight In (e.g., `15000.00 MT`)** | Total combined weight of loaded trucks including the vehicle, chassis, fuel, and cargo. | `SUM(gross_weight) FROM weighbridge_entries` |
| **Slips Processed (e.g., `1`)** | Total number of computerized weighbridge weighment slips logged. | `COUNT(*) FROM weighbridge_entries` |
| **Avg Dwell Time (e.g., `0 min`)** | The average turnaround duration a truck spends on the weighbridge scale (from `in_time` to `out_time`). | `AVG(out_time - in_time)` in minutes |
| **Risk Badge (e.g., `Low Risk`)** | Monitors scale discrepancy flags or gross/tare weight anomalies. | AI scale verification |
| **AI Diagnostic & Action** | Provides tonnage summaries and suggests scale calibration schedules to prevent weight drift. | AI / Heuristic analysis |

---

## 5. KPI Card 4: RGP Overdue & Scrap Value 🔄

Directly measures balance-sheet asset protection and revenue recovery.

| Term / Metric | Meaning | Technical Source |
|---|---|---|
| **Active RGP Items (e.g., `7`)** | Total Returnable Gate Passes (`RGP`) issued for tools, machinery, calibration gauges, or vendor samples that are expected to return to the plant. | `COUNT(*) WHERE gate_pass_type = 'RGP'` |
| **Overdue Returns (e.g., `2 items`)** | Number of RGP passes where the vehicle has exited the gate (`gate_status = 'Exited'`), but the item has **passed its expected return date** and has not returned. | `gp.gate_status = 'Exited' AND expected_return_date < CURRENT_DATE` |
| **Overdue Capital at Risk (e.g., `₹26,020`)** | **Asset Protection Metric:** The exact financial value of plant assets/tools currently held outside by external parties past their agreed return deadline. Risk of asset loss or unrecorded write-offs. | `SUM(gp.total_value)` for overdue RGP passes |
| **Scrap Sales Realized (e.g., `₹0`)** | Commercial revenue generated from selling scrap material outward (`SCRAP` pass type). | `SUM(total_value) WHERE gate_pass_type = 'SCRAP'` |
| **Risk Badge (e.g., `High Risk`)** | Turns **High Risk (Red)** whenever there are overdue RGP passes, alerting the Super Admin to intervene. | Overdue threshold count |
| **AI Diagnostic & Action** | Flags vendors holding equipment past return deadlines and recommends issuing vendor recovery notices or legal reminders. | AI / Heuristic analysis |

---

## 6. KPI Card 5: Master Data Quality & Compliance 🗃️

Tracks vendor governance, contractor legal safety validity, and catalog hygiene.

| Term / Metric | Meaning | Technical Source |
|---|---|---|
| **Active Vendors (e.g., `6`)** | Approved, active supplier, transporter, and logistics vendor profiles in the master registry. | `COUNT(*) FROM vendors WHERE is_active = true` |
| **Material Catalog (e.g., `8`)** | Active inventory SKUs, items, raw materials, spares, and scrap master definitions. | `COUNT(*) FROM materials WHERE is_active = true` |
| **Contractors / Subs (e.g., `2 / 1`)** | Number of primary labor/service contractors registered vs. secondary sub-contractors on plant premises. | `contractors` and `sub_contractors` tables |
| **Contractors Expiring <30d (e.g., `0`)** | **Statutory Compliance Metric:** Number of contractor safety agreements, labor licenses, or gate ID proofs reaching their expiration date (`valid_to`) within the next 30 days. | `COUNT(*) WHERE valid_to <= CURRENT_DATE + 30 days` |
| **Risk Badge (e.g., `Low Risk`)** | Turns **Medium/High** if contracts are close to expiring or master records are missing mandatory HSN/tax codes. | Compliance audit |
| **AI Diagnostic & Action** | Proactively suggests contract renewals before workers are stopped at the security gate due to expired validity. | AI / Heuristic analysis |

---

## 7. Pass Types Quick Reference (Sidebar & Metrics)

* **NRGP (Non-Returnable Gate Pass):** Materials, finished goods, or scrap leaving the plant permanently.
* **RGP (Returnable Gate Pass):** Capital assets, repair parts, or tools sent out with an obligation to return.
* **Scrap Outward:** Outward movement of production scrap, waste, or decommissioned machinery sold to recyclers.
* **Inward:** Raw materials, parts, or vendor consumables arriving at the gate.
* **Store Movement:** Internal logistics transfers between warehouse departments or plant units.
