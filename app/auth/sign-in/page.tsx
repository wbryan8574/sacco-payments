"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth/client";

export default function SignInPage() {
  const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [busy,setBusy]=useState(false); const [error,setError]=useState("");
  async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{const r=await authClient.signIn.email({email:email.trim(),password});if(r.error)throw new Error(r.error.message||"Sign in failed");window.location.href="/";}catch(x){setError(x instanceof Error?x.message:"Sign in failed");}finally{setBusy(false);}}
  return <main className="authShell"><section className="authCard"><div className="brandMark">sukari<span>.</span></div><div className="eyebrow">SACCO PAYMENTS OFFICE</div><h1>Sign in</h1><p>Use your verified Sukari SACCO staff account. Access is controlled by your assigned role.</p><form onSubmit={submit}><label>Email address</label><input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/><label>Password</label><input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/>{error&&<div className="error">{error}</div>}<button className="primary wide" disabled={busy}>{busy?"Signing in…":"Sign in securely"}</button></form><div className="authFoot">New staff member? <Link href="/auth/sign-up">Create account</Link></div></section></main>;
}