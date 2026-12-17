import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { pool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const { data: session } = await auth.getSession();
  if (!session?.user) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const result = await pool.query(
    "SELECT full_name, role, is_active FROM public.user_profiles WHERE auth_user_id = $1::uuid LIMIT 1",
    [session.user.id]
  );
  const row = result.rows[0];
  if (!row || !row.is_active) {
    return NextResponse.json({
      status: "pending_approval",
      full_name: session.user.name,
      email: session.user.email,
      role: null,
    });
  }
  return NextResponse.json({
    status: "active",
    full_name: row.full_name,
    email: session.user.email,
    role: row.role,
  });
}
