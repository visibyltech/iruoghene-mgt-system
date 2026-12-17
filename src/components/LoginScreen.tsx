import React, { useState } from 'react';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { ShieldCheck, Lock, ArrowRight, AlertCircle, Building2, Globe } from 'lucide-react';
import { SCHOOL_LOGO_URL, SCHOOL_MOTTO, SCHOOL_NAME } from '../types/smis';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  onSignIn: (email: string, password: string) => Promise<void>;
  error: string | null;
  accessDeniedEmail: string | null;
  onSignOut: () => Promise<void>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onSignIn,
  error,
  accessDeniedEmail,
  onSignOut,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [email, setEmail] = useState('iruoghenedemonstrationschool@gmail.com');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [teacherSignup, setTeacherSignup] = useState(false);
  const [teacherName, setTeacherName] = useState('');
  const [teacherPhone, setTeacherPhone] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleTeacherSignup = async (event: React.FormEvent) => {\n    event.preventDefault(); setSigningIn(true); setLocalError(null);\n    try { const credential = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password); await setDoc(doc(db, 'staff_requests', credential.user.uid), { uid: credential.user.uid, email: credential.user.email?.toLowerCase() || email.trim().toLowerCase(), fullName: teacherName.trim(), phone: teacherPhone.trim(), requestedRole: 'teacher', status: 'pending', createdAt: serverTimestamp() }); }\n    catch (err) { setLocalError(err instanceof Error ? err.message : 'Teacher registration could not be submitted.'); } finally { setSigningIn(false); }\n  };\n\n  const handleEmailLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setSigningIn(true);
    try {
      await onSignIn(email, password);
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6FAF7] flex flex-col justify-between">
      <header className="w-full border-b border-[#D8E6DC] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={SCHOOL_LOGO_URL}
              alt={SCHOOL_NAME}
              className="h-10 w-10 rounded-full object-contain border border-[#D8E6DC] shrink-0"
            />
            <span className="font-semibold text-[#0B4217] truncate">
              {SCHOOL_NAME}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton variant="header" />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-6 py-12">
        <div className="grid w-full gap-10 lg:grid-cols-9 items-stretch">
          {/* Compact School Identity Panel */}
          <div className="lg:col-span-4 flex flex-col justify-center rounded-2xl bg-[#0B4217] p-5 sm:p-6 text-white">
            <div className="flex items-center gap-3">
              <div className="h-14 w-14 rounded-full bg-white p-1 shrink-0">
                <img src={SCHOOL_LOGO_URL} alt={SCHOOL_NAME} className="h-full w-full rounded-full object-contain" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-medium text-[#A8E6B5]">Private Institutional Portal</p>
                <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-white leading-tight">{SCHOOL_NAME}</h1>
                <p className="mt-1 text-[10px] font-semibold tracking-widest text-[#19B332]">{SCHOOL_MOTTO}</p>
              </div>
            </div>
            <h2 className="mt-5 text-lg sm:text-xl font-semibold text-white leading-snug">School Management Information System</h2>
            <p className="mt-2 text-xs leading-relaxed text-white/75">Secure staff portal for school administration, teachers, finance, admissions, and academic operations.</p>
          </div>

          {/* Right Authentication Panel */}
          <div className="lg:col-span-5 flex flex-col justify-center rounded-2xl border border-[#D8E6DC] bg-white p-5 sm:p-7">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#118A27]">
              <Lock className="w-4 h-4" />
              <span>Authorised Staff Sign-In</span>
            </div>

            <h2 className="mt-2 text-2xl font-semibold text-[#0D2112]">
              Access Management Console
            </h2>
            <p className="mt-2 text-sm text-[#4E6554] leading-relaxed">
              Sign in with your authorised institutional email and password to open
              your assigned portal.
            </p>

            {accessDeniedEmail ? (
              <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Account Not Authorised for Staff Portal</p>
                    <p className="mt-1 text-xs leading-relaxed text-amber-900">
                      The signed-in account (<span className="font-mono">{accessDeniedEmail}</span>)
                      does not yet have an approved staff profile. If you registered as a teacher, your request is awaiting Super Admin approval and class assignment. Parents and students do
                      not log into this management system — please use the public school website.
                    </p>
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="mt-3 rounded-lg bg-[#0B4217] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {(localError || error) && (
                  <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{localError || error}</span>
                  </div>
                )}

                <form onSubmit={handleEmailLogin} className="mt-6 space-y-3">
                  <label className="block text-sm font-medium text-[#0D2112]">
                    Email address
                    <input type="email" required autoComplete="username" value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#D8E6DC] px-3 py-3 text-sm" />
                  </label>
                  <label className="block text-sm font-medium text-[#0D2112]">
                    Password
                    <input type={showPassword ? "text" : "password"} required autoComplete="current-password" value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#D8E6DC] px-3 py-3 text-sm" />
                    <button type="button" onClick={() => setShowPassword((v) => !v)} className="mt-2 text-xs font-semibold text-[#118A27] underline">{showPassword ? "Hide password" : "Show password"}</button>
                  </label>
                  <button type="submit" disabled={signingIn}
                    className="w-full flex items-center justify-center gap-3 rounded-xl bg-[#0B4217] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#118A27] disabled:opacity-60 transition-colors cursor-pointer">
                    <ShieldCheck className="w-4 h-4" />
                    <span>{signingIn ? 'Signing in…' : 'Sign In with Email'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
                <button type="button" onClick={() => { setTeacherSignup(v => !v); setLocalError(null); }} className="mt-4 w-full rounded-xl border border-[#D8E6DC] px-4 py-3 text-sm font-semibold text-[#0B5728] hover:bg-[#F6FAF7]">{teacherSignup ? 'Back to staff sign-in' : 'Teacher? Create an account and request approval'}</button>
                {teacherSignup && <form onSubmit={handleTeacherSignup} className="mt-4 space-y-3 rounded-xl bg-[#F6FAF7] p-4">
                  <p className="text-xs leading-relaxed text-[#4E6554]">Create your teacher profile. Your account remains locked until the Super Admin reviews your request, assigns classes and permissions.</p>
                  <label className="block text-xs font-semibold">Full name<input required value={teacherName} onChange={e=>setTeacherName(e.target.value)} placeholder="Your full name" className="mt-1 w-full rounded-xl border border-[#D8E6DC] bg-white px-3 py-2.5 text-sm"/></label>
                  <label className="block text-xs font-semibold">Phone number<input required value={teacherPhone} onChange={e=>setTeacherPhone(e.target.value)} placeholder="080…" className="mt-1 w-full rounded-xl border border-[#D8E6DF] bg-white px-3 py-2.5 text-sm"/></label>
                  <p className="text-[11px] text-[#64816C]">Use the email and password entered above to create your secure login.</p>
                  <button type="submit" disabled={signingIn} className="w-full rounded-xl bg-[#0B5728] px-4 py-3 text-sm font-bold text-white disabled:opacity-60">{signingIn ? 'Submitting request…' : 'Create Teacher Account'}</button>
                </form>}
              </>
            )}

            <div className="mt-8 border-t border-[#D8E6DC] pt-5 space-y-2 text-xs text-[#4E6554]">
              <p className="font-medium text-[#0D2112]">Security & Role Verification</p>
              <p>
                Every action is bound to your staff identity, department permissions, and the
                institutional audit trail.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#D8E6DC] bg-white py-4 px-6 text-center text-xs text-[#4E6554]">
        © {new Date().getFullYear()} {SCHOOL_NAME}, Nigeria · {SCHOOL_MOTTO} · Built for scalable Nigerian school operations by Visibyl Technologies
      </footer>
    </div>
  );
};
