import React, { useState } from 'react';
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

  const handleEmailLogin = async (event: React.FormEvent) => {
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
        <div className="grid w-full gap-10 lg:grid-cols-12 items-stretch">
          {/* Left Institutional Identity Column */}
          <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl bg-[#0B4217] p-8 sm:p-10 text-white">
            <div>
              <div className="flex items-center gap-4">
                <div className="h-20 w-20 rounded-full bg-white p-1.5 shrink-0">
                  <img
                    src={SCHOOL_LOGO_URL}
                    alt={SCHOOL_NAME}
                    className="h-full w-full rounded-full object-contain"
                  />
                </div>
                <div>
                  <p className="text-xs font-medium text-[#A8E6B5]">
                    Private Institutional Portal · Nigeria
                  </p>
                  <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-white">
                    {SCHOOL_NAME}
                  </h1>
                  <p className="mt-1 text-xs font-semibold tracking-widest text-[#19B332]">
                    {SCHOOL_MOTTO}
                  </p>
                </div>
              </div>

              <h2 className="mt-8 text-xl sm:text-2xl font-semibold text-white text-balance leading-snug">
                School Management Information System
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/80 max-w-xl">
                Unified private workspace for the School Owner, Administrators, Teachers, Bursary,
                Examinations, Admissions, HR, and Operational Departments across Nursery, Primary,
                and Secondary sections.
              </p>

              <div className="mt-8 grid gap-4 sm:grid-cols-2 border-t border-white/15 pt-6">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Building2 className="w-4 h-4 text-[#19B332]" />
                    <span>10 Authorised Departments</span>
                  </div>
                  <p className="text-xs text-white/70">
                    Granular Super Admin permissions, audit trails, and class-scoped teacher access.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Globe className="w-4 h-4 text-[#19B332]" />
                    <span>Public Website & SMS Sync</span>
                  </div>
                  <p className="text-xs text-white/70">
                    Parents access results and fees on the school website and receive verified SMS alerts.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 border-t border-white/15 pt-4 text-xs text-white/70">
              Restricted Staff Access Only — Parents must sign in through the official public school website.
            </div>
          </div>

          {/* Right Authentication Panel */}
          <div className="lg:col-span-5 flex flex-col justify-center rounded-2xl border border-[#D8E6DC] bg-white p-8 sm:p-10">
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
                      does not have an active staff or Super Admin profile. Parents and students do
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
                {error && (
                  <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{error}</span>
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
                    <input type="password" required autoComplete="current-password" value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#D8E6DC] px-3 py-3 text-sm" />
                  </label>
                  <button type="submit" disabled={signingIn}
                    className="w-full flex items-center justify-center gap-3 rounded-xl bg-[#0B4217] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#118A27] disabled:opacity-60 transition-colors cursor-pointer">
                    <ShieldCheck className="w-4 h-4" />
                    <span>{signingIn ? 'Signing in…' : 'Sign In with Email'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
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
