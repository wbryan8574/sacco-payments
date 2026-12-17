import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getActiveProfile } from "@/lib/access";

export const dynamic = "force-dynamic";
const roles = ["administrator","accountant","teller","credit_officer","auditor","board_viewer"];

export async function GET() {
  const profile = await getActiveProfile();
  if (!profile) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (profile.role !== "administrator") return NextResponse.json({ error: "Administrator access required" }, { status: 403 });
  const result = await pool.query(
    `SELECT u.id, u.name, u.email, u.email_verified, p.role, p.is_active
     FROM neon_auth."user" u
     LEFT JOIN public.user_profiles p ON p.auth_user_id = u.id
     ORDER BY u.created_at DESC LIMIT 100`
  );
  return NextResponse.json({ users: result.rows });
}

export async function POST(req: NextRequest) {
  const profile = await getActiveProfile();
  if (!profile) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (profile.role !== "administrator") return NextResponse.json({ error: "Administrator access required" }, { status: 403 });
  const body = await req.json().catch(() => null);
  const userId = String(body?.userId ?? "");
  const role = String(body?.role ?? "");
  const active = body?.isActive !== false;
  if (!userId || !roles.includes(role)) return NextResponse.json({ error: "Select a valid user and role." }, { status: 400 });
  if (userId === profile.id && (!active || role !== "administrator")) return NextResponse.json({ error: "You cannot disable or demote your own administrator account." }, { status: 400 });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const user = await client.query('SELECT id, name, email_verified FROM neon_auth."user" WHERE id=$1::uuid', [userId]);
    if (!user.rows.length) throw new Error("Authentication user not found.");
    if (!user.rows[0].email_verified) throw new Error("The staff member must verify their email before role assignment.");
    const current = await client.query("SELECT role, is_active FROM public.user_profiles WHERE auth_user_id=$1::uuid", [userId]);
    if (current.rows[0]?.role === "administrator" && (role !== "administrator" || !active)) {
      const otherAdmins = await client.query("SELECT count(*)::int AS count FROM public.user_profiles WHERE role='administrator' AND is_active=true AND auth_user_id<>$1::uuid", [userId]);
      if (Number(otherAdmins.rows[0].count) === 0) throw new Error("The SACCO must retain at least one active administrator.");
    }
    await client.query(
      `INSERT INTO public.user_profiles (auth_user_id, full_name, role, is_active)
       VALUES ($1::uuid,$2,$3,$4)
       ON CONFLICT (auth_user_id) DO UPDATE SET full_name=EXCLUDED.full_name, role=EXCLUDED.role, is_active=EXCLUDED.is_active, updated_at=now()`,
      [userId, user.rows[0].name || "Staff user", role, active]
    );
    await client.query(
      "INSERT INTO public.audit_log (actor_user_id,action,entity_type,entity_id,details) VALUES ($1::uuid,'user.role_changed','user_profile',$2::uuid,$3::jsonb)",
      [profile.id, userId, JSON.stringify({ role, is_active: active })]
    );
    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Role update failed." }, { status: 400 });
  } finally {
    client.release();
  }
}
