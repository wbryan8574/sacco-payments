"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";

export default function SignUpPage(){
 const router=useRouter();const [name,setName]=useState("");const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{const r=await authClient.signUp.email({name:name.trim(),email:email.trim(),password});if(r.error)throw new Error(r.error.message||"Account creation failed");router.push("/auth/verify-email?email="+encodeURIComponent(email.trim()));}catch(x){setError(x instanceof Error?x.message:"Account creation failed");}finally{setBusy(false);}}
 return <main className="authShell"><section className="authCard"><div className="brandMark">sukari<span>.</span></div><div className="eyebrow">STAFF REGISTRATION</div><h1>Create account</h1><p>Verify your work email. An administrator must assign your role before financial records become available.</p><form onSubmit={submit}><label>Full name</label><input required value={name} onChange={e=>setName(e.target.value)}/><label>Work email</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/><label>Password (minimum 12 characters)</label><input type="password" minLength={12} required value={password} onChange={e=>setPassword(e.target.value)}/>{error&&<div className="error">{error}</div>}<button className="primary wide" disabled={busy}>{busy?"Creating account…":"Create account"}</button></form><div className="authFoot">Already registered? <Link href="/auth/sign-in">Sign in</Link></div></section></main>;
}