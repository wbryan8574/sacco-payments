import { createNeonAuth } from "@neon/auth/next/server";

const buildOnlySecret = "build-only-placeholder-not-valid-for-runtime";
const cookieSecret = process.env.NEON_AUTH_COOKIE_SECRET ??
  (process.env.NEXT_PHASE === "phase-production-build" ? buildOnlySecret : undefined);

if (!cookieSecret) {
  throw new Error("NEON_AUTH_COOKIE_SECRET is missing. Copy the existing value from the Sukari SACCO Accounting Vercel project.");
}

export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL!,
  cookies: { secret: cookieSecret },
});
