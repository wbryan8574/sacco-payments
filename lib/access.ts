import { auth } from "@/lib/auth/server";
import { pool } from "@/lib/db";

export type SaccoRole = "administrator" | "accountant" | "teller" | "credit_officer" | "auditor" | "board_viewer";
export type ActiveProfile = { id: string; email: string; fullName: string; role: SaccoRole };

export async function getActiveProfile(): Promise<ActiveProfile | null> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return null;
  const result = await pool.query(
    "SELECT full_name, role, is_active FROM public.user_profiles WHERE auth_user_id = $1::uuid LIMIT 1",
    [session.user.id]
  );
  const row = result.rows[0];
  if (!row || !row.is_active) return null;
  return {
    id: session.user.id,
    email: session.user.email,
    fullName: String(row.full_name),
    role: row.role as SaccoRole,
  };
}

export const canView = new Set<SaccoRole>(["administrator", "accountant", "teller", "credit_officer", "auditor", "board_viewer"]);
export const canCapture = new Set<SaccoRole>(["administrator", "accountant", "teller", "credit_officer"]);
export const canManageMembers = new Set<SaccoRole>(["administrator", "accountant"]);
export const canManageTreasury = new Set<SaccoRole>(["administrator", "accountant"]);
