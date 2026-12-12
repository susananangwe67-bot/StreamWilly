import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { StreamWillySettings, UserAccountPublic } from '../types/streamwilly';
import {
  formatSignupErrorMessage,
  isSupabaseFallbackBypassableError,
  loginLocalFallbackAccount,
  registerLocalFallbackAccount,
  savePersistedUserSession,
  validateSignupInput,
} from '../utils/authFlow';
import {
  signInWithSupabaseAuth,
  signUpWithSupabaseAuth,
  upsertProfileToSupabase,
} from '../utils/supabaseClient';

export type AuthModeView = 'signup' | 'login' | 'verify' | 'forgot' | 'reset';

const WHY_JOIN_BENEFITS = [
  {
    title: 'Continue Watching Everywhere',
    desc: 'Pick up right where you left off across all devices.',
  },
  {
    title: 'Your My List',
    desc: 'Save movies and series to watch later anytime.',
  },
  {
    title: 'Recommendations Made For You',
    desc: 'Get smart movie & series picks based on what you watch.',
  },
  {
    title: 'Download History Never Gets Lost',
    desc: 'Keep a synced record of everything you downloaded.',
  },
  {
    title: 'Never Miss New Episode',
    desc: 'Follow series and get instant notifications when new episodes drop.',
  },
  {
    title: 'Your Settings Follow You',
    desc: 'Your subtitles, skip seconds, and download rules sync automatically.',
  },
  {
    title: 'Comment & Rate',
    desc: 'Rate titles 1–5 stars and join viewer discussions.',
  },
  {
    title: 'Safe & In Your Control',
    desc: 'Verified email account you can permanently delete anytime.',
  },
  {
    title: 'Family Ready (Coming Soon)',
    desc: 'Age ratings and dedicated kids profiles arriving soon.',
  },
];

interface AuthPagesProps {
  mode: AuthModeView;
  initialEmail?: string;
  onNavigateMode: (mode: AuthModeView, email?: string) => void;
  onNavigateTerms: () => void;
  onNavigatePrivacy: () => void;
  onBackHome: () => void;
  onAuthSuccess: (payload: {
    user: UserAccountPublic;
    token: string;
    settings?: StreamWillySettings | null;
  }) => void;
  onToast: (msg: string) => void;
}

export const AuthPages: React.FC<AuthPagesProps> = ({
  mode,
  initialEmail = '',
  onNavigateMode,
  onNavigateTerms,
  onNavigatePrivacy,
  onBackHome,
  onAuthSuccess,
  onToast,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resetCodeInput, setResetCodeInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(60);

  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
    setError(null);
  }, [mode, initialEmail]);

  useEffect(() => {
    if (mode !== 'verify') return;
    setResendCooldown(60);
    const interval = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [mode]);

  // Go to Supabase Dashboard > Authentication > Providers > Email > Turn OFF "Confirm email"
  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validated = validateSignupInput({ name, email, password });
    if (!validated.ok) {
      setError(validated.error);
      return;
    }

    setBusy(true);
    const { name: cleanName, email: cleanEmail, password: rawPassword } = validated;
    const homeRedirect =
      typeof window !== 'undefined' ? `${window.location.origin}/` : '/';

    try {
      // 1. Try primary Express backend signup first (fast, immune to Supabase email rate limits)
      let backendHandled = false;
      try {
        const resp = await fetch('/api/auth/signup', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: cleanName,
            email: cleanEmail,
            password: rawPassword,
          }),
        });
        const contentType = resp.headers.get('content-type') || '';
        const data = contentType.includes('application/json')
          ? await resp.json().catch(() => null)
          : null;

        if (data && typeof data === 'object') {
          backendHandled = true;
          if (!resp.ok || !data.user) {
            setError(
              formatSignupErrorMessage(
                data.error || 'Could not create account. Please try again.'
              )
            );
            return;
          }

          // Best-effort sync to Supabase Auth & profiles in the background
          void signUpWithSupabaseAuth({
            name: cleanName,
            email: cleanEmail,
            password: rawPassword,
            emailRedirectTo: homeRedirect,
          }).catch(() => {});
          void upsertProfileToSupabase({
            id: data.user.id,
            email: data.user.email,
            name: data.user.name,
            created_at: data.user.createdAt || new Date().toISOString(),
          }).catch(() => {});

          savePersistedUserSession({
            user: data.user,
            token: data.token,
            settings: data.settings || null,
          });
          onAuthSuccess({
            user: data.user,
            token: data.token,
            settings: data.settings || null,
          });
          onToast(`Welcome to StreamWilly, ${data.user.name}!`);
          return;
        }
      } catch {
        // Backend unreachable or static hosting (e.g., Vercel) -> fall through to Supabase + local fallback
      }

      if (!backendHandled) {
        const sbSignup = await signUpWithSupabaseAuth({
          name: cleanName,
          email: cleanEmail,
          password: rawPassword,
          emailRedirectTo: homeRedirect,
        });

        if (sbSignup.ok && sbSignup.userId) {
          const createdAt = sbSignup.createdAt || new Date().toISOString();
          await upsertProfileToSupabase({
            id: sbSignup.userId,
            email: cleanEmail,
            name: cleanName,
            created_at: createdAt,
          }).catch(() => {});
          const sbUser: UserAccountPublic = {
            id: sbSignup.userId,
            name: cleanName,
            email: cleanEmail,
            isVerified: true,
            createdAt,
          };
          const token = `sb-session-${sbSignup.userId}`;
          savePersistedUserSession({ user: sbUser, token, settings: null });
          onAuthSuccess({ user: sbUser, token, settings: null });
          onToast(`Welcome to StreamWilly, ${sbUser.name}!`);
          return;
        }

        // If account already exists on Supabase Auth with matching password, log user in seamlessly
        if (sbSignup.alreadyExists) {
          const sbLogin = await signInWithSupabaseAuth({
            email: cleanEmail,
            password: rawPassword,
          });
          if (sbLogin.ok && sbLogin.userId) {
            const existingUser: UserAccountPublic = {
              id: sbLogin.userId,
              name: sbLogin.name || cleanName,
              email: cleanEmail,
              isVerified: true,
              createdAt: sbLogin.createdAt || new Date().toISOString(),
            };
            const token = `sb-session-${sbLogin.userId}`;
            savePersistedUserSession({ user: existingUser, token, settings: null });
            onAuthSuccess({ user: existingUser, token, settings: null });
            onToast(`Welcome back, ${existingUser.name}!`);
            return;
          }
          setError('An account with this email already exists. Please log in.');
          return;
        }

        // If Supabase Auth failed due to email rate limits / confirm-email / SMTP blocks, register via Supabase profiles + local fallback
        if (isSupabaseFallbackBypassableError(sbSignup.error, sbSignup.errorCode)) {
          const localRes = registerLocalFallbackAccount({
            name: cleanName,
            email: cleanEmail,
            password: rawPassword,
          });
          if (!localRes.ok) {
            setError(localRes.error);
            return;
          }
          await upsertProfileToSupabase({
            id: localRes.user.id,
            email: localRes.user.email,
            name: localRes.user.name,
            created_at: localRes.user.createdAt,
          }).catch(() => {});
          savePersistedUserSession({
            user: localRes.user,
            token: localRes.token,
            settings: null,
          });
          onAuthSuccess({
            user: localRes.user,
            token: localRes.token,
            settings: null,
          });
          onToast(`Welcome to StreamWilly, ${localRes.user.name}!`);
          return;
        }

        setError(formatSignupErrorMessage(sbSignup.error));
      }
    } catch (err) {
      setError(
        formatSignupErrorMessage(
          err instanceof Error ? err.message : undefined
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const cleanEmail = email.trim().toLowerCase();
    try {
      let backendHandled = false;
      try {
        const resp = await fetch('/api/auth/login', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password }),
        });
        const contentType = resp.headers.get('content-type') || '';
        const data = contentType.includes('application/json')
          ? await resp.json().catch(() => null)
          : null;
        if (data && typeof data === 'object') {
          backendHandled = true;
          if (!resp.ok || !data.user) {
            setError(data.error || 'Invalid email or password.');
            return;
          }
          savePersistedUserSession({
            user: data.user,
            token: data.token,
            settings: data.settings || null,
          });
          onAuthSuccess({
            user: data.user,
            token: data.token,
            settings: data.settings || null,
          });
          onToast(`Welcome back, ${data.user.name}!`);
          return;
        }
      } catch {
        // Fall back to Supabase Auth / local account store when backend is unavailable
      }

      if (!backendHandled) {
        const sbLogin = await signInWithSupabaseAuth({
          email: cleanEmail,
          password,
        });
        if (sbLogin.ok && sbLogin.userId) {
          const sbUser: UserAccountPublic = {
            id: sbLogin.userId,
            name: sbLogin.name || cleanEmail.split('@')[0] || 'Viewer',
            email: sbLogin.email || cleanEmail,
            isVerified: true,
            createdAt: sbLogin.createdAt || new Date().toISOString(),
          };
          const token = `sb-session-${sbLogin.userId}`;
          savePersistedUserSession({ user: sbUser, token, settings: null });
          onAuthSuccess({ user: sbUser, token, settings: null });
          onToast(`Welcome back, ${sbUser.name}!`);
          return;
        }

        const localRes = loginLocalFallbackAccount({
          email: cleanEmail,
          password,
        });
        if (localRes.ok) {
          savePersistedUserSession({
            user: localRes.user,
            token: localRes.token,
            settings: null,
          });
          onAuthSuccess({
            user: localRes.user,
            token: localRes.token,
            settings: null,
          });
          onToast(`Welcome back, ${localRes.user.name}!`);
          return;
        }

        setError(sbLogin.error || 'Invalid email or password.');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otpDigits.join('');
    if (code.length !== 6) {
      setError('Enter the 6-digit verification code.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const resp = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), code }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Invalid or expired code.');
        return;
      }
      onAuthSuccess({
        user: data.user,
        token: data.token,
        settings: data.settings || null,
      });
      onToast('Email verified! Welcome to StreamWilly.');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0 || !email.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const resp = await fetch('/api/auth/resend-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not resend code.');
        return;
      }
      setResendCooldown(60);
      onToast(data.message || 'New verification code sent.');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const resp = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Failed to send reset code.');
        return;
      }
      onToast('Reset code sent to your email.');
      onNavigateMode('reset', email.trim());
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const resp = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          code: resetCodeInput.trim(),
          newPassword,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not reset password.');
        return;
      }
      onToast('Password updated! You can now log in.');
      onNavigateMode('login', email.trim());
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '');
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = [...otpDigits];
      for (let i = 0; i < 6; i += 1) {
        next[i] = chars[i] || '';
      }
      setOtpDigits(next);
      const focusIdx = Math.min(5, chars.length);
      otpRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (clean && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#0A0A0A] text-white px-4 py-6 pb-20">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded bg-[#E50914] flex items-center justify-center font-display font-extrabold text-sm text-white">
              S
            </span>
            <span className="font-display font-extrabold text-lg tracking-tight">
              StreamWilly
            </span>
          </div>
        </div>

        <div
          className={`grid gap-6 ${
            mode === 'signup' ? 'lg:grid-cols-2 items-start' : 'max-w-md mx-auto'
          }`}
        >
          {/* Main Form Card */}
          <div className="rounded-2xl bg-[#141414] border border-white/10 p-6 space-y-5 shadow-2xl">
            {mode === 'signup' && (
              <form onSubmit={handleSignup} className="space-y-4">
                <div>
                  <h1 className="font-display text-2xl font-extrabold">
                    Create Free Account
                  </h1>
                  <p className="text-xs text-neutral-400 mt-1">
                    Join StreamWilly free to unlock sync, My List & episode alerts.
                  </p>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-[#E50914]/15 border border-[#E50914]/40 text-xs text-red-200">
                    {error}
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-neutral-300">Full Name</span>
                  <div className="relative">
                    <User className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-neutral-300">Email</span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-neutral-300">Password</span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full min-h-[46px] pl-10 pr-11 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white focus:outline-none focus:border-[#E50914]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((p) => !p)}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-neutral-400 hover:text-white"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  data-testid="signup-submit-btn"
                  className="w-full min-h-[48px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white font-bold text-sm transition-colors"
                >
                  {busy ? 'Creating Account...' : 'Create Free Account'}
                </button>

                <p className="text-xs text-neutral-400 text-center">
                  By signing up you agree to{' '}
                  <button
                    type="button"
                    onClick={onNavigateTerms}
                    className="text-white underline hover:text-[#E50914]"
                  >
                    Terms
                  </button>{' '}
                  &amp;{' '}
                  <button
                    type="button"
                    onClick={onNavigatePrivacy}
                    className="text-white underline hover:text-[#E50914]"
                  >
                    Privacy
                  </button>
                </p>

                <div className="pt-2 border-t border-white/10 text-center text-xs text-neutral-300">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => onNavigateMode('login', email)}
                    className="text-[#E50914] font-bold hover:underline"
                  >
                    Login
                  </button>
                </div>
              </form>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <h1 className="font-display text-2xl font-extrabold">Sign In</h1>
                  <p className="text-xs text-neutral-400 mt-1">
                    Access your My List, Continue Watching, and synced settings.
                  </p>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-[#E50914]/15 border border-[#E50914]/40 text-xs text-red-200">
                    {error}
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-neutral-300">Email</span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                </label>

                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-neutral-300">Password</span>
                    <button
                      type="button"
                      onClick={() => onNavigateMode('forgot', email)}
                      className="text-xs text-[#E50914] hover:underline font-semibold"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full min-h-[46px] pl-10 pr-11 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white focus:outline-none focus:border-[#E50914]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((p) => !p)}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-neutral-400 hover:text-white"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  data-testid="login-submit-btn"
                  className="w-full min-h-[48px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white font-bold text-sm transition-colors"
                >
                  {busy ? 'Signing In...' : 'Login'}
                </button>

                <div className="pt-4 border-t border-white/10 space-y-3 text-center">
                  <p className="text-xs text-neutral-300">
                    New? Create free account to unlock Continue Watching, My List &amp; more.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateMode('signup', email)}
                    className="w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold"
                  >
                    Create Free Account
                  </button>
                </div>
              </form>
            )}

            {mode === 'verify' && (
              <form onSubmit={handleVerifySubmit} className="space-y-4">
                <div className="space-y-1">
                  <div className="w-11 h-11 rounded-xl bg-[#E50914]/15 text-[#E50914] flex items-center justify-center mb-2">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <h1 className="font-display text-2xl font-extrabold">Verify Your Email</h1>
                  <p className="text-xs text-neutral-400">
                    Enter the 6-digit code sent to{' '}
                    <span className="text-white font-semibold">{email || 'your email'}</span>.
                    Expires in 10 mins.
                  </p>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-[#E50914]/15 border border-[#E50914]/40 text-xs text-red-200">
                    {error}
                  </div>
                )}

                {!initialEmail && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-neutral-300">Email</span>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                    />
                  </label>
                )}

                <div className="flex items-center justify-between gap-2">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      aria-label={`Verification digit ${idx + 1}`}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      className="w-11 h-13 sm:w-12 sm:h-14 text-center text-lg font-extrabold rounded-xl bg-[#0A0A0A] border border-white/20 text-white focus:outline-none focus:border-[#E50914]"
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  data-testid="verify-submit-btn"
                  className="w-full min-h-[48px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white font-bold text-sm"
                >
                  {busy ? 'Verifying...' : 'Verify Account'}
                </button>

                <div className="flex items-center justify-between text-xs text-neutral-400 pt-1">
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || busy}
                    onClick={handleResendCode}
                    className="font-semibold text-white hover:text-[#E50914] disabled:text-neutral-500 min-h-[36px]"
                  >
                    {resendCooldown > 0
                      ? `Resend code in ${resendCooldown}s`
                      : 'Resend Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateMode('login', email)}
                    className="hover:text-white min-h-[36px]"
                  >
                    Back to Login
                  </button>
                </div>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <div className="w-11 h-11 rounded-xl bg-[#E50914]/15 text-[#E50914] flex items-center justify-center mb-2">
                    <KeyRound className="w-6 h-6" />
                  </div>
                  <h1 className="font-display text-2xl font-extrabold">Forgot Password</h1>
                  <p className="text-xs text-neutral-400 mt-1">
                    Enter your account email and we will send a 6-digit reset code.
                  </p>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-[#E50914]/15 border border-[#E50914]/40 text-xs text-red-200">
                    {error}
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-neutral-300">Email</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white focus:outline-none focus:border-[#E50914]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white font-bold text-sm"
                >
                  {busy ? 'Sending Code...' : 'Send Reset Code'}
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateMode('login', email)}
                  className="w-full min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold"
                >
                  Back to Login
                </button>
              </form>
            )}

            {mode === 'reset' && (
              <form onSubmit={handleResetSubmit} className="space-y-4">
                <div>
                  <h1 className="font-display text-2xl font-extrabold">Reset Password</h1>
                  <p className="text-xs text-neutral-400 mt-1">
                    Enter the 6-digit code sent to your email and choose a new password.
                  </p>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-[#E50914]/15 border border-[#E50914]/40 text-xs text-red-200">
                    {error}
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-neutral-300">Email</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-neutral-300">6-Digit Code</span>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    inputMode="numeric"
                    value={resetCodeInput}
                    onChange={(e) => setResetCodeInput(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white tracking-widest"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-neutral-300">New Password</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                  />
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white font-bold text-sm"
                >
                  {busy ? 'Updating...' : 'Reset Password'}
                </button>
              </form>
            )}
          </div>

          {/* Why Join StreamWilly? Card on Sign Up */}
          {mode === 'signup' && (
            <section
              data-testid="why-join-card"
              className="rounded-2xl bg-[#141414] border border-white/10 p-6 space-y-4"
            >
              <div>
                <h2 className="font-display text-xl font-extrabold text-white">
                  Why Join StreamWilly?
                </h2>
                <p className="text-xs text-neutral-400 mt-1">
                  Free forever — no credit card required. Watch or download free anytime.
                </p>
              </div>
              <ul className="space-y-3">
                {WHY_JOIN_BENEFITS.map((item) => (
                  <li key={item.title} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#E50914] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-white leading-snug">
                        {item.title}
                      </p>
                      <p className="text-xs text-neutral-400 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
