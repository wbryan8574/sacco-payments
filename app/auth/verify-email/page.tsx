"use client";
import { FormEvent, Suspense, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";

function VerifyEmailForm(){
 const params=useSearchParams();const router=useRouter();const email=params.get("email")||"";const [otp,setOtp]=useState("");const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");try{const client=authClient as unknown as {emailOtp:{verifyEmail:(x:{email:string,otp:string})=>Promise<{error?:{message?:string}|null}>}};const r=await client.emailOtp.verifyEmail({email,otp:otp.trim()});if(r.error)throw new Error(r.error.message||"Verification failed");router.replace("/auth/sign-in");}catch(x){setError(x instanceof Error?x.message:"Verification failed");}finally{setBusy(false);}}
 async function resend(){setError("");try{const client=authClient as unknown as {emailOtp:{sendVerificationOtp:(x:{email:string,type:"email-verification"})=>Promise<{error?:{message?:string}|null}>}};const r=await client.emailOtp.sendVerificationOtp({email,type:"email-verification"});if(r.error)throw new Error(r.error.message||"Could not send code");setError("A new verification code has been sent.");}catch(x){setError(x instanceof Error?x.message:"Could not send code");}}
 return <main className="authShell"><section className="authCard"><div className="brandMark">sukari<span>.</span></div><div className="eyebrow">EMAIL VERIFICATION</div><h1>Verify your email</h1><p>Enter the one-time code sent to <b>{email||"your email address"}</b>.</p><form onSubmit={submit}><label>Verification code</label><input inputMode="numeric" autoComplete="one-time-code" required value={otp} onChange={e=>setOtp(e.target.value)}/>{error&&<div className="error">{error}</div>}<button className="primary wide" disabled={busy}>{busy?"Verifying…":"Verify email"}</button></form><button className="textButton" onClick={resend}>Resend code</button></section></main>;
}
export default function VerifyEmailPage(){
 return <Suspense fallback={<main className="loading"><p>Loading email verification…</p></main>}><VerifyEmailForm/></Suspense>;
}
