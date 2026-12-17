import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getActiveProfile } from "@/lib/access";

export const dynamic = "force-dynamic";

export async function GET() {
  const profile = await getActiveProfile();
  if (!profile) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!["administrator","accountant","auditor"].includes(profile.role)) return NextResponse.json({ error: "Audit access required" }, { status: 403 });
  const result = await pool.query(
    `SELECT a.id, a.action, a.entity_type, a.entity_id, a.details, a.occurred_at, p.full_name AS actor_name
     FROM public.audit_log a
     LEFT JOIN public.user_profiles p ON p.auth_user_id = a.actor_user_id
     ORDER BY a.occurred_at DESC LIMIT 200`
  );
  return NextResponse.json({ events: result.rows });
}
