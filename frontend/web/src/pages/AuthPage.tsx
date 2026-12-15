import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { ToastBanner, type FeedbackState } from '../components/ToastBanner';
import { authApi } from '../shared/api/api';
import { ApiClientError } from '../shared/api/httpClient';
import { useAuth } from '../shared/context/AuthContext';

type AuthMode = 'signin' | 'register' | 'reset';

function passwordStrength(pw: string): { score: 0 | 1 | 2 | 3; label: string } {
  if (!pw) return { score: 0, label: 'EMPTY' };
  let points = 0;
  if (pw.length >= 8) points += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) points += 1;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) points += 1;
  if (points <= 1) return { score: 1, label: 'WEAK' };
  if (points === 2) return { score: 2, label: 'FAIR' };
  return { score: 3, label: 'STRONG' };
}

export function AuthPage() {
  const { isAuthenticated, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const initialMode: AuthMode = useMemo(() => {
    if (location.pathname === '/register') return 'register';
    if (location.pathname === '/forgot-password' || location.pathname === '/reset-password') return 'reset';
    return 'signin';
  }, [location.pathname]);

  const [mode, setMode] = useState<AuthMode>(initialMode);
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState(() => searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [hasRequestedReset, setHasRequestedReset] = useState(() => Boolean(searchParams.get('token')));

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const fromPath = (location.state as { from?: string } | null)?.from || '/';

  useEffect(() => {
    if (isAuthenticated) {
      navigate(fromPath, { replace: true });
    }
  }, [isAuthenticated, navigate, fromPath]);

  const strength = passwordStrength(mode === 'reset' ? newPassword : password);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await login(email.trim(), password);
        navigate(fromPath, { replace: true });
      } else if (mode === 'register') {
        await register(fullName.trim(), email.trim(), password);
        navigate(fromPath, { replace: true });
      } else if (!hasRequestedReset) {
        await authApi.forgotPassword(resetEmail.trim());
        setHasRequestedReset(true);
        setFeedback({
          tone: 'success',
          message: 'If an account matches that address, a reset token has been dispatched. Enter it below.',
        });
      } else {
        await authApi.resetPassword(resetToken.trim(), newPassword);
        setFeedback({
          tone: 'success',
          message: 'Password updated. You can now sign in with your new credentials.',
        });
        setMode('signin');
        setEmail(resetEmail);
        setPassword('');
      }
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Authentication request failed';
      setFeedback({ tone: 'error', message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col justify-between p-gutter-md lg:p-page-margin">
      {/* Top Bar */}
      <header className="max-w-7xl w-full mx-auto flex items-center justify-between h-14 border-b border-outline pb-gutter-md">
        <div className="flex items-center gap-gutter-md">
          <span className="font-headline text-headline-md tracking-tight uppercase">
            REQNO<span className="text-crimson-scarlet">X</span>
          </span>
          <span className="hidden sm:inline font-label text-label-sm uppercase text-muted-taupe">
            OBSERVABILITY &amp; API STUDIO
          </span>
        </div>
        <span className="rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs font-mono text-mono-sm text-muted-taupe">
          SPRING BOOT · JWT + COOKIE AUTH
        </span>
      </header>

      {/* Main 55% / 45% Split Hero */}
      <main className="max-w-7xl w-full mx-auto my-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
        {/* Left 55% Editorial Showcase */}
        <section className="lg:col-span-7 flex flex-col gap-gutter-lg pr-0 lg:pr-gutter-xl">
          <div className="inline-flex items-center gap-gutter-sm self-start rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs">
            <span className="w-2 h-2 rounded-full bg-crimson-scarlet" />
            <span className="font-label text-label-sm uppercase text-on-surface">
              00 · PRECISION TELEMETRY PLATFORM
            </span>
          </div>

          <h1 className="font-display text-display-xl-mobile lg:text-display-xl text-on-surface tracking-tight">
            API telemetry you don&apos;t just check.{' '}
            <span className="text-crimson-scarlet">You step inside.</span>
          </h1>

          <p className="font-body text-body-lg text-muted-taupe max-w-xl">
            Unified Postman-grade request execution, AES-256-GCM secret vaults, and atomic database-scheduled probes
            with live incident triage.
          </p>

          {/* Animated Glowing Conduit Circuit SVG */}
          <div className="relative rounded-md border border-outline bg-surface-container-low p-gutter-lg overflow-hidden">
            <svg className="w-full h-36 conduit-glow" viewBox="0 0 600 130" fill="none" aria-hidden="true">
              <path
                d="M 20 30 L 180 30 Q 200 30 200 50 L 200 80 Q 200 100 220 100 L 420 100 Q 440 100 440 80 L 440 50 Q 440 30 460 30 L 580 30"
                stroke="#F4A96C"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle cx="20" cy="30" r="6" fill="#D11F3A" />
              <circle cx="200" cy="65" r="4" fill="#F4A96C" />
              <circle cx="440" cy="65" r="4" fill="#F4A96C" />
              <circle cx="580" cy="30" r="6" fill="#10B981" />
            </svg>
            <div className="mt-gutter-sm flex flex-wrap gap-gutter-sm">
              <span className="rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs font-mono text-mono-sm text-on-surface">
                SSRF DNS-Pinned Guard
              </span>
              <span className="rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs font-mono text-mono-sm text-on-surface">
                AES-256-GCM Secrets
              </span>
              <span className="rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs font-mono text-mono-sm text-on-surface">
                P50 · P95 · P99 Percentiles
              </span>
            </div>
          </div>
        </section>

        {/* Right 45% White Gate Card */}
        <section className="lg:col-span-5">
          <div className="rounded-lg bg-surface-container-lowest border border-outline p-gutter-lg lg:p-gutter-xl shadow-sm conduit-top-trace flex flex-col gap-gutter-lg">
            {/* Segmented Mode Tabs */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-3 p-gutter-xs rounded-full bg-surface-container-low border border-outline gap-gutter-xs"
            >
              {(
                [
                  { id: 'signin', label: 'Sign In', to: '/login' },
                  { id: 'register', label: 'Create Account', to: '/register' },
                  { id: 'reset', label: 'Reset Password', to: '/forgot-password' },
                ] as const
              ).map((tab) => {
                const active = mode === tab.id;
                return (
                  <Link
                    key={tab.id}
                    to={tab.to}
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setMode(tab.id);
                      setFeedback(null);
                    }}
                    className={`text-center rounded-full py-gutter-sm px-gutter-xs font-label text-label-sm transition-colors duration-pill-invert ${
                      active
                        ? 'bg-primary text-on-primary'
                        : 'text-muted-taupe hover:text-on-surface'
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </div>

            {feedback && <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />}

            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
              {mode === 'register' && (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-lg text-on-surface">Full Name</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alessandro Ferretti"
                    autoComplete="name"
                    className="rounded-sm bg-surface-container-low border border-outline px-gutter-md py-gutter-sm text-body-md text-on-surface focus:border-primary focus:ring-0"
                  />
                </label>
              )}

              {mode !== 'reset' ? (
                <>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-lg text-on-surface">Email Address</span>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="engineer@company.io"
                      autoComplete="email"
                      className="rounded-sm bg-surface-container-low border border-outline px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface focus:border-primary focus:ring-0"
                    />
                  </label>

                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-lg text-on-surface">Password</span>
                    <div className="relative flex items-center">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={mode === 'register' ? 8 : 1}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                        autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                        className="w-full rounded-sm bg-surface-container-low border border-outline pl-gutter-md pr-10 py-gutter-sm font-mono text-mono-md text-on-surface focus:border-primary focus:ring-0"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 text-muted-taupe hover:text-on-surface"
                      >
                        <Icon name={showPassword ? 'visibility_off' : 'visibility'} size={17} />
                      </button>
                    </div>
                  </label>

                  {mode === 'register' && (
                    <div className="flex flex-col gap-gutter-xs">
                      <div className="flex items-center justify-between font-mono text-mono-sm">
                        <span className="text-muted-taupe">PASSWORD STRENGTH</span>
                        <span
                          className={
                            strength.score === 3
                              ? 'text-status-up'
                              : strength.score === 2
                                ? 'text-status-degraded'
                                : 'text-crimson-scarlet'
                          }
                        >
                          {strength.label}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-gutter-xs">
                        {[1, 2, 3].map((step) => (
                          <div
                            key={step}
                            className={`h-1.5 rounded-full transition-colors ${
                              strength.score >= step
                                ? strength.score === 3
                                  ? 'bg-status-up'
                                  : strength.score === 2
                                    ? 'bg-status-degraded'
                                    : 'bg-crimson-scarlet'
                                : 'bg-outline'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-lg text-on-surface">Account Email</span>
                    <input
                      type="email"
                      required={!hasRequestedReset}
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="engineer@company.io"
                      className="rounded-sm bg-surface-container-low border border-outline px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface focus:border-primary focus:ring-0"
                    />
                  </label>

                  {hasRequestedReset && (
                    <>
                      <label className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-lg text-on-surface">Reset Token</span>
                        <input
                          type="text"
                          required
                          value={resetToken}
                          onChange={(e) => setResetToken(e.target.value)}
                          placeholder="Paste token from reset email"
                          className="rounded-sm bg-surface-container-low border border-outline px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface focus:border-primary focus:ring-0"
                        />
                      </label>
                      <label className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-lg text-on-surface">New Password</span>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Minimum 8 characters"
                          className="rounded-sm bg-surface-container-low border border-outline px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface focus:border-primary focus:ring-0"
                        />
                      </label>
                    </>
                  )}
                </>
              )}

              <div className="flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-sm bg-surface-container-low border border-outline text-muted-taupe">
                <Icon name="shield" size={15} className="text-status-up" />
                <span className="font-mono text-mono-sm">HttpOnly Refresh Cookie + X-XSRF-TOKEN Protected</span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-gutter-xs rounded-full bg-primary text-on-primary py-gutter-sm px-gutter-lg font-label text-label-lg hover:bg-crimson-scarlet transition-colors duration-pill-invert disabled:opacity-60 flex items-center justify-center gap-gutter-sm"
              >
                <span>
                  {submitting
                    ? 'Authenticating...'
                    : mode === 'signin'
                      ? 'Enter Observatory'
                      : mode === 'register'
                        ? 'Create Account & Personal Workspace'
                        : hasRequestedReset
                          ? 'Complete Password Reset'
                          : 'Send Password Reset Link'}
                </span>
                <Icon name="arrow_forward" size={16} />
              </button>

              {mode === 'reset' && !hasRequestedReset && (
                <button
                  type="button"
                  onClick={() => setHasRequestedReset(true)}
                  className="font-mono text-mono-sm text-muted-taupe hover:text-on-surface underline self-start"
                >
                  Already have a reset token?
                </button>
              )}
            </form>
          </div>
        </section>
      </main>

      <footer className="max-w-7xl w-full mx-auto border-t border-outline pt-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <span className="font-mono text-mono-sm text-muted-taupe">REQNOX TELEMETRY · PORT 8080 BACKEND LINK</span>
        <span className="font-mono text-mono-sm text-muted-taupe">CLIENT_TYPE = WEB</span>
      </footer>
    </div>
  );
}
