import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { pool } from "@/lib/db";
import { getActiveProfile, canCapture, canManageMembers, canManageTreasury } from "@/lib/access";

export const dynamic = "force-dynamic";

const methodMap: Record<string, string> = {
  "FOSA Cash Counter": "cash",
  "M-Pesa Paybill": "mobile_money",
  "Bank EFT / RTGS": "bank_transfer",
  "Check-Off Deduction": "other",
  "Cheque": "cheque",
};
const receiptCategories = new Set(["member_deposit", "arrears_contribution", "loan_repayment", "other_contribution"]);
const payoutCategories = new Set(["net_payable_payout", "member_refund", "other_payout"]);

async function audit(client: import("pg").PoolClient, actor: string, action: string, entity: string, id: string, details: object) {
  await client.query(
    "INSERT INTO public.audit_log (actor_user_id, action, entity_type, entity_id, details) VALUES ($1::uuid,$2,$3,$4::uuid,$5::jsonb)",
    [actor, action, entity, id, JSON.stringify(details)]
  );
}

export async function GET() {
  const profile = await getActiveProfile();
  if (!profile) return NextResponse.json({ error: "Unauthenticated or awaiting administrator approval" }, { status: 401 });

  const boardViewer = profile.role === "board_viewer";
  const [memberCount, memberRows, accountRows, receiptRows, paymentRows, treasuryRows, retentionRows, tellerRows, financeSummaryRows] = await Promise.all([
    pool.query("SELECT count(*)::int AS count FROM public.members"),
    profile.role === "board_viewer"
      ? Promise.resolve({ rows: [] })
      : pool.query("SELECT id, member_number, full_name, phone, status, created_at FROM public.members ORDER BY full_name LIMIT 500"),
    profile.role === "board_viewer"
      ? Promise.resolve({ rows: [] })
      : pool.query("SELECT a.id, a.member_id, m.full_name AS member_name, a.account_number, a.account_type, a.opening_balance::float8 AS opening_balance, a.status FROM public.member_accounts a JOIN public.members m ON m.id=a.member_id ORDER BY a.account_number"),
    boardViewer ? Promise.resolve({ rows: [] }) : pool.query("SELECT id, receipt_number, member_id, payer_name, amount::float8 AS amount, payment_method, external_reference, purpose, transaction_category, status, received_at FROM public.receipts ORDER BY received_at DESC LIMIT 50"),
    boardViewer ? Promise.resolve({ rows: [] }) : pool.query("SELECT id, payment_number, member_id, payee_name, amount::float8 AS amount, payment_method, external_reference, purpose, transaction_category, status, created_at FROM public.payments ORDER BY created_at DESC LIMIT 50"),
    boardViewer ? Promise.resolve({ rows: [] }) : pool.query("SELECT id, movement_type, amount::float8 AS amount, teller_user_id, reference, notes, created_at FROM public.treasury_movements ORDER BY created_at DESC LIMIT 50"),
    pool.query("SELECT setting_value, status FROM public.sacco_settings WHERE setting_key = 'member_retention' LIMIT 1"),
    ["administrator","accountant"].includes(profile.role) ? pool.query("SELECT u.id, p.full_name FROM neon_auth.\"user\" u JOIN public.user_profiles p ON p.auth_user_id=u.id WHERE p.role='teller' AND p.is_active=true ORDER BY p.full_name") : Promise.resolve({ rows: [] }),
    pool.query("SELECT (SELECT count(*)::int FROM public.receipts WHERE status='draft') AS draft_receipts, (SELECT count(*)::int FROM public.payments WHERE status='draft') AS draft_payouts, (SELECT COALESCE(SUM(amount),0)::float8 FROM public.treasury_movements WHERE movement_type='income') AS treasury_income, (SELECT COALESCE(SUM(CASE WHEN movement_type='float_issue' THEN amount WHEN movement_type='float_return' THEN -amount ELSE 0 END),0)::float8 FROM public.treasury_movements) AS teller_floats, (SELECT COALESCE(SUM(CASE WHEN movement_type='income' OR movement_type='float_return' THEN amount WHEN movement_type='float_issue' THEN -amount ELSE 0 END),0)::float8 FROM public.treasury_movements) AS unallocated_treasury"),
  ]);

  const receipts = receiptRows.rows;
  const payments = paymentRows.rows;
  const treasury = treasuryRows.rows;
  const totals = financeSummaryRows.rows[0];
  const retention = retentionRows.rows[0] ?? null;

  return NextResponse.json({
    members: memberRows.rows,
    accounts: accountRows.rows,
    receipts,
    payments,
    treasury,
    tellers: tellerRows.rows,
    retention: retention ? { amount: Number(retention.setting_value?.amount ?? 4400), status: retention.status } : { amount: 4400, status: "pending_confirmation" },
    summary: {
      memberCount: memberCount.rows[0].count,
      draftReceipts: totals.draft_receipts,
      approvedReceipts: receipts.filter((x) => x.status === "approved").length,
      draftPayouts: totals.draft_payouts,
      treasuryIncome: totals.treasury_income,
      tellerFloats: totals.teller_floats,
      unallocatedTreasury: totals.unallocated_treasury,
    },
    permissions: {
      canCapture: canCapture.has(profile.role),
      canManageMembers: canManageMembers.has(profile.role),
      canManageTreasury: canManageTreasury.has(profile.role),
      canApprove: ["administrator","accountant"].includes(profile.role),
      canManageUsers: profile.role === "administrator",
      canViewAudit: ["administrator", "accountant", "auditor"].includes(profile.role),
    },
  });
}

export async function POST(req: NextRequest) {
  const profile = await getActiveProfile();
  if (!profile) return NextResponse.json({ error: "Unauthenticated or awaiting administrator approval" }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  const action = String(body.action ?? "");
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    if (action === "add_member") {
      if (!canManageMembers.has(profile.role)) throw Object.assign(new Error("Only an administrator or accountant can register members."), { status: 403 });
      const memberNo = String(body.memberNumber ?? "").trim().toUpperCase();
      const name = String(body.fullName ?? "").trim();
      const phone = String(body.phone ?? "").trim();
      if (!memberNo || !name) throw Object.assign(new Error("Member number and full name are required."), { status: 400 });
      const id = randomUUID();
      await client.query(
        "INSERT INTO public.members (id, member_number, full_name, phone, status, created_by) VALUES ($1::uuid,$2,$3,$4,'active',$5::uuid)",
        [id, memberNo, name, phone || null, profile.id]
      );
      await audit(client, profile.id, "member.created", "member", id, { member_number: memberNo, full_name: name });
      await client.query("COMMIT");
      return NextResponse.json({ ok: true, id });
    }

    if (action === "create_receipt" || action === "create_payout") {
      if (!canCapture.has(profile.role)) throw Object.assign(new Error("Your role cannot capture transactions."), { status: 403 });
      const isReceipt = action === "create_receipt";
      const memberId = String(body.memberId ?? "");
      const amount = Math.round(Number(body.amount) * 100) / 100;
      const channel = String(body.channel ?? "");
      const method = methodMap[channel];
      const category = String(body.category ?? "");
      const notes = String(body.notes ?? "").trim();
      if (!memberId || !Number.isFinite(amount) || amount <= 0 || !method) throw Object.assign(new Error("Select a member, valid amount and payment channel."), { status: 400 });
      if (isReceipt && !receiptCategories.has(category)) throw Object.assign(new Error("Invalid receipt category."), { status: 400 });
      if (!isReceipt && !payoutCategories.has(category)) throw Object.assign(new Error("Invalid payout category."), { status: 400 });
      if (!isReceipt && profile.role === "credit_officer") throw Object.assign(new Error("Credit officers may capture loan repayments, not payout requests."), { status: 403 });
      if (isReceipt && profile.role === "credit_officer" && category !== "loan_repayment") throw Object.assign(new Error("Credit officers may only capture loan repayments."), { status: 403 });

      const memberResult = await client.query("SELECT id, member_number, full_name FROM public.members WHERE id = $1::uuid AND status = 'active' FOR UPDATE", [memberId]);
      const member = memberResult.rows[0];
      if (!member) throw Object.assign(new Error("Active member not found."), { status: 404 });

      const refInput = String(body.reference ?? "").trim().toUpperCase();
      const reference = refInput || (method === "cash" ? "CASH-" + randomUUID().toUpperCase() : "");
      if (!reference) throw Object.assign(new Error("A payment reference is required for non-cash channels."), { status: 400 });
      await client.query(
        "INSERT INTO public.payment_reference_registry (external_reference, record_type, record_id, created_by) VALUES ($1,$2,$3::uuid,$4::uuid)",
        [reference, isReceipt ? "receipt" : "payment", randomUUID(), profile.id]
      );
      const recordIdResult = await client.query("SELECT record_id FROM public.payment_reference_registry WHERE external_reference = $1", [reference]);
      const id = recordIdResult.rows[0].record_id as string;
      let number: string;

      if (isReceipt) {
        const seq = await client.query("SELECT nextval('public.sacco_receipt_number_seq')::bigint AS n");
        number = "SS-RCT-" + new Date().getFullYear() + "-" + String(seq.rows[0].n).padStart(6, "0");
        await client.query(
          "INSERT INTO public.receipts (id, receipt_number, member_id, payer_name, amount, payment_method, external_reference, purpose, status, created_by, transaction_category, teller_user_id, notes) VALUES ($1::uuid,$2,$3::uuid,$4,$5,$6,$7,$8,'draft',$9::uuid,$10,$11::uuid,$12)",
          [id, number, member.id, member.full_name, amount, method, reference, category, profile.id, category, profile.role === "teller" ? profile.id : null, notes]
        );
        await audit(client, profile.id, "receipt.captured", "receipt", id, { receipt_number: number, member_number: member.member_number, amount, category, method, reference, status: "draft" });
      } else {
        const seq = await client.query("SELECT nextval('public.sacco_payment_number_seq')::bigint AS n");
        number = "SS-PAY-" + new Date().getFullYear() + "-" + String(seq.rows[0].n).padStart(6, "0");
        await client.query(
          "INSERT INTO public.payments (id, payment_number, payee_name, member_id, amount, payment_method, external_reference, purpose, status, created_by, transaction_category, teller_user_id, notes) VALUES ($1::uuid,$2,$3,$4::uuid,$5,$6,$7,$8,'draft',$9::uuid,$10,$11::uuid,$12)",
          [id, number, member.full_name, member.id, amount, method, reference, category, profile.id, category, profile.role === "teller" ? profile.id : null, notes]
        );
        await audit(client, profile.id, "payout.requested", "payment", id, { payment_number: number, member_number: member.member_number, amount, category, method, reference, status: "draft" });
      }
      await client.query("COMMIT");
      return NextResponse.json({ ok: true, id, number, reference, status: "draft" });
    }

    if (action === "approve_transaction") {
      if (!["administrator","accountant"].includes(profile.role)) throw Object.assign(new Error("Only an administrator or accountant can approve transactions."), { status: 403 });
      const recordType = String(body.recordType ?? "");
      const recordId = String(body.recordId ?? "");
      if (!["receipt","payment"].includes(recordType) || !recordId) throw Object.assign(new Error("Select a valid draft transaction."), { status: 400 });
      const table = recordType === "receipt" ? "receipts" : "payments";
      const label = recordType === "receipt" ? "receipt" : "payout";
      const updated = await client.query(
        `UPDATE public.${table} SET status='approved', approved_by=$1::uuid, approved_at=now() WHERE id=$2::uuid AND status='draft' RETURNING amount::float8 AS amount, external_reference`,
        [profile.id, recordId]
      );
      if (!updated.rows.length) throw Object.assign(new Error("Draft not found, or it has already been reviewed."), { status: 409 });
      await audit(client, profile.id, label + ".approved", recordType, recordId, { amount: updated.rows[0].amount, reference: updated.rows[0].external_reference, status: "approved" });
      await client.query("COMMIT");
      return NextResponse.json({ ok: true, status: "approved", message: "Approved. Accounting posting is still locked until ledger mappings are configured." });
    }

    if (action === "treasury_income" || action === "float_issue" || action === "float_return") {
      if (!canManageTreasury.has(profile.role)) throw Object.assign(new Error("Only an administrator or accountant can manage treasury and teller floats."), { status: 403 });
      await client.query("SELECT pg_advisory_xact_lock(94821, 1)");
      const amount = Math.round(Number(body.amount) * 100) / 100;
      const reference = String(body.reference ?? "").trim().toUpperCase();
      const notes = String(body.notes ?? "").trim();
      if (!Number.isFinite(amount) || amount <= 0 || !reference) throw Object.assign(new Error("A positive amount and unique reference are required."), { status: 400 });
      const tellerId = body.tellerUserId ? String(body.tellerUserId) : null;

      if (action === "float_issue") {
        if (!tellerId) throw Object.assign(new Error("Select a teller for a float allocation."), { status: 400 });
        const available = await client.query(
          "SELECT COALESCE(SUM(CASE WHEN movement_type='income' OR movement_type='float_return' THEN amount WHEN movement_type='float_issue' THEN -amount ELSE 0 END),0)::numeric AS balance FROM public.treasury_movements"
        );
        if (amount > Number(available.rows[0].balance)) throw Object.assign(new Error("Float allocation exceeds the available treasury balance."), { status: 400 });
      }
      if (action === "float_return") {
        if (!tellerId) throw Object.assign(new Error("Select the teller returning float."), { status: 400 });
        const outstanding = await client.query(
          "SELECT COALESCE(SUM(CASE WHEN movement_type='float_issue' THEN amount WHEN movement_type='float_return' THEN -amount ELSE 0 END),0)::numeric AS balance FROM public.treasury_movements WHERE teller_user_id=$1::uuid",
          [tellerId]
        );
        if (amount > Number(outstanding.rows[0].balance)) throw Object.assign(new Error("Return exceeds the teller's recorded outstanding float."), { status: 400 });
      }
      const type = action === "treasury_income" ? "income" : action;
      const id = randomUUID();
      await client.query(
        "INSERT INTO public.treasury_movements (id,movement_type,amount,teller_user_id,reference,notes,created_by) VALUES ($1::uuid,$2,$3,$4::uuid,$5,$6,$7::uuid)",
        [id, type, amount, tellerId, reference, notes, profile.id]
      );
      await audit(client, profile.id, "treasury." + type, "treasury_movement", id, { amount, reference, teller_user_id: tellerId });
      await client.query("COMMIT");
      return NextResponse.json({ ok: true, id });
    }

    throw Object.assign(new Error("Unknown action."), { status: 400 });
  } catch (error: unknown) {
    await client.query("ROLLBACK").catch(() => undefined);
    const err = error as Error & { status?: number; code?: string };
    if (err.code === "23505") return NextResponse.json({ error: "That reference or member number has already been used." }, { status: 409 });
    return NextResponse.json({ error: err.message || "Database operation failed." }, { status: err.status ?? 500 });
  } finally {
    client.release();
  }
}
