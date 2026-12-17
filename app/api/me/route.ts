import { NextResponse } from "next/server";
import { getActiveProfile } from "@/lib/access";

export const dynamic = "force-dynamic";

export async function GET() {
  const profile = await getActiveProfile();
  if (!profile) return NextResponse.json({ error: "Unauthenticated or awaiting administrator approval" }, { status: 401 });
  return NextResponse.json({ status: "active", full_name: profile.fullName, email: profile.email, role: profile.role });
}
