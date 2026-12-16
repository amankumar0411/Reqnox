import React, { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { reqnoxClient } from '../shared/api/reqnoxClient';
import { useExtension } from '../shared/state/ExtensionContext';
import { formatRelativeTime } from '../shared/utils/urlRouting';

interface AuthSyncScreenProps {
  onBackToRunner?: () => void;
}

function getPasswordStrength(pw: string): { score: 0 | 1 | 2 | 3; label: string } {
  if (!pw) return { score: 0, label: 'EMPTY' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { score: 1, label: 'WEAK' };
  if (score === 2) return { score: 2, label: 'FAIR' };
  return { score: 3, label: 'HIGH' };
}

export const AuthSyncScreen: React.FC<AuthSyncScreenProps> = ({ onBackToRunner }) => {
  const {
    apiBaseUrl,
    setApiBaseUrl,
    dashboardUrl,
    setDashboardUrl,
    user,
    isAuthenticated,
    lastSyncedAt,
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
    syncing,
    syncError,
    login,
    register,
    logout,
    logoutAll,
    syncAll,
    setActiveTab,
  } = useExtension();

  const [mode, setMode] = useState<'signin' | 'register' | 'forgot'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [hasRequestedReset, setHasRequestedReset] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [endpointOpen, setEndpointOpen] = useState(false);
  const [endpointDraft, setEndpointDraft] = useState(apiBaseUrl);
  const [dashboardDraft, setDashboardDraft] = useState(dashboardUrl);

  useEffect(() => {
    setEndpointDraft(apiBaseUrl);
  }, [apiBaseUrl]);

  useEffect(() => {
    setDashboardDraft(dashboardUrl);
  }, [dashboardUrl]);

  const handleBack = () => {
    if (onBackToRunner) {
      onBackToRunner();
    } else {
      void setActiveTab('runner');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setSubmitting(true);
    try {
      await setApiBaseUrl(endpointDraft);
      if (mode === 'signin') {
        await login(email, password);
        setPassword('');
        handleBack();
      } else if (mode === 'register') {
        await register(fullName, email, password);
        setPassword('');
        handleBack();
      } else if (!hasRequestedReset) {
        await reqnoxClient.forgotPassword(email.trim());
        setHasRequestedReset(true);
        setAuthNotice('If an account exists, a reset token was issued. Enter it below.');
      } else {
        await reqnoxClient.resetPassword(resetToken.trim(), newPassword);
        setAuthNotice('Password reset complete. Sign in with your new credentials.');
        setMode('signin');
        setPassword('');
        setResetToken('');
        setNewPassword('');
        setHasRequestedReset(false);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const applyEndpoint = async (url: string) => {
    setEndpointDraft(url);
    await setApiBaseUrl(url);
  };

  const strength = getPasswordStrength(password);

  return (
    <div className="w-full max-w-[420px] min-h-screen mx-auto bg-surface border-x border-outline flex flex-col justify-between p-4 overflow-x-hidden">
      {/* 1. Top Compact Brand Header */}
      <header className="flex items-center justify-between gap-2 pb-2">
        <button
          type="button"
          onClick={handleBack}
          className="font-display text-headline-md font-bold tracking-tight text-on-surface flex items-center"
        >
          <span>REQNO</span>
          <span className="text-crimson-scarlet">X</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest hover:bg-surface-container-low border border-outline-pill px-2.5 py-1 font-label text-label-sm text-on-surface transition-colors"
          >
            <Icon name="arrow_back" className="w-3.5 h-3.5" />
            <span>Runner</span>
          </button>
          <span className="inline-flex items-center rounded-full bg-surface-container-lowest border border-outline-pill px-2.5 py-1 font-mono text-eyebrow-mono text-muted-taupe tabular-nums">
            CHROME MV3 · v2.4.1
          </span>
        </div>
      </header>

      {/* Main Center Stack */}
      <main className="flex-1 flex flex-col justify-center gap-3 py-2">
        {/* 2. Editorial Hero Strip + Glowing Conduit Graphic */}
        <section aria-label="Workspace Sync Hero" className="flex flex-col gap-2">
          <div className="inline-flex items-center self-start gap-1.5 rounded-full bg-surface-container-lowest border border-outline-pill px-2.5 py-1">
            <span className="w-1.5 h-1.5 rounded-full bg-crimson-scarlet" aria-hidden="true" />
            <span className="font-mono text-eyebrow-mono uppercase text-on-surface tabular-nums">
              00 · EXTENSION WORKSPACE SYNC
            </span>
          </div>

          <h1 className="font-display text-display-sm font-bold text-on-surface">
            Debug locally. Monitor in the <span className="text-crimson-scarlet">cloud.</span>
          </h1>

          {/* Glowing Conduit Graphic Box */}
          <div
            className="bg-surface-container-low border border-outline rounded-md px-3 py-2 flex items-center justify-between gap-2"
            aria-hidden="true"
          >
            <span className="font-mono text-eyebrow-mono text-muted-taupe">LOCALHOST</span>
            <svg width="160" height="20" viewBox="0 0 160 20" fill="none" className="flex-1 conduit-glow">
              <path
                d="M0 10 H62 L72 4 H88 L98 10 H160"
                stroke="#F4A96C"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="80" cy="4" r="2.5" fill="#F4A96C" />
            </svg>
            <span className="font-mono text-eyebrow-mono text-on-surface">CLOUD SYNC</span>
          </div>
        </section>

        {/* 3. White Auth / Sync Card */}
        {!isAuthenticated ? (
          <section
            aria-label="Authentication"
            className="bg-surface-container-lowest border border-outline border-t-2 border-t-apricot-conduit rounded-lg p-4 flex flex-col gap-3"
          >
            {/* Segmented Pill Tabs */}
            <div
              className="bg-surface-container-low border border-outline rounded-full p-1 grid grid-cols-2 gap-1"
              role="tablist"
              aria-label="Authentication mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => {
                  setAuthError(null);
                  setAuthNotice(null);
                  setMode('signin');
                }}
                className={`rounded-full py-1.5 font-label text-label-sm transition-colors duration-state-change ${
                  mode === 'signin'
                    ? 'bg-primary text-on-primary'
                    : 'text-muted-taupe hover:text-on-surface'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => {
                  setAuthError(null);
                  setAuthNotice(null);
                  setMode('register');
                }}
                className={`rounded-full py-1.5 font-label text-label-sm transition-colors duration-state-change ${
                  mode === 'register'
                    ? 'bg-primary text-on-primary'
                    : 'text-muted-taupe hover:text-on-surface'
                }`}
              >
                Create Account
              </button>
            </div>

            {authError && (
              <div
                role="alert"
                className="px-3 py-2 rounded-sm bg-crimson-tint border border-crimson-scarlet/35 text-on-crimson-tint font-body text-body-sm"
              >
                {authError}
              </div>
            )}

            {authNotice && (
              <div
                role="status"
                className="px-3 py-2 rounded-sm bg-status-up-bg border border-status-up/35 text-on-status-up-bg font-body text-body-sm"
              >
                {authNotice}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-2.5">
              {mode === 'register' && (
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface">Full Name</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alessio Moretti"
                    autoComplete="name"
                    className="w-full rounded-sm bg-surface-container-low border border-outline px-3 py-2 text-body-sm text-on-surface placeholder:text-muted-taupe focus:outline-none focus:border-apricot-conduit focus:ring-1 focus:ring-apricot-conduit"
                  />
                </label>
              )}

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Work Email</span>
                <input
                  type="email"
                  required
                  maxLength={255}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="engineer@company.io"
                  autoComplete="email"
                  className="w-full rounded-sm bg-surface-container-low border border-outline px-3 py-2 font-mono text-mono-sm text-on-surface placeholder:text-muted-taupe focus:outline-none focus:border-apricot-conduit focus:ring-1 focus:ring-apricot-conduit"
                />
              </label>

              {mode !== 'forgot' ? (
                <>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface">Password</span>
                    <div className="relative flex items-center">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={mode === 'register' ? 8 : 1}
                        maxLength={128}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'register' ? 'Minimum 8 characters' : '••••••••••••'}
                        autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                        className="w-full rounded-sm bg-surface-container-low border border-outline pl-3 pr-9 py-2 font-mono text-mono-sm text-on-surface placeholder:text-muted-taupe focus:outline-none focus:border-apricot-conduit focus:ring-1 focus:ring-apricot-conduit"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 text-muted-taupe hover:text-on-surface"
                      >
                        <Icon name={showPassword ? 'visibility_off' : 'visibility'} className="w-4 h-4" />
                      </button>
                    </div>
                  </label>

                  {mode === 'register' && (
                    <div className="flex flex-col gap-1">
                      <div className="grid grid-cols-3 gap-1.5">
                        <span
                          className={`h-1 rounded-full ${
                            strength.score >= 1 ? 'bg-crimson-scarlet' : 'bg-outline'
                          }`}
                        />
                        <span
                          className={`h-1 rounded-full ${
                            strength.score >= 2 ? 'bg-status-degraded' : 'bg-outline'
                          }`}
                        />
                        <span
                          className={`h-1 rounded-full ${
                            strength.score >= 3 ? 'bg-status-up' : 'bg-outline'
                          }`}
                        />
                      </div>
                      <span className="font-mono text-eyebrow-mono text-muted-taupe tabular-nums">
                        STRENGTH: {strength.label} · {password.length} CHARS
                      </span>
                    </div>
                  )}
                </>
              ) : (
                hasRequestedReset && (
                  <>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface">Reset Token</span>
                      <input
                        type="text"
                        required
                        value={resetToken}
                        onChange={(e) => setResetToken(e.target.value)}
                        placeholder="Paste token"
                        className="w-full rounded-sm bg-surface-container-low border border-outline px-3 py-2 font-mono text-mono-sm text-on-surface"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface">New Password</span>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="w-full rounded-sm bg-surface-container-low border border-outline px-3 py-2 font-mono text-mono-sm text-on-surface"
                      />
                    </label>
                  </>
                )
              )}

              {/* Security Badge Pill */}
              <div className="bg-surface-container-low border border-outline rounded-md px-2.5 py-2 flex items-center gap-2">
                <Icon name="verified_user" className="w-4 h-4 text-status-up shrink-0" />
                <span className="font-mono text-mono-sm text-on-surface leading-tight">
                  Stateless JWT + Rotating Refresh Token (EXTENSION)
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-primary hover:bg-crimson-scarlet text-on-primary py-2.5 px-4 font-label text-label-md transition-colors duration-state-change disabled:opacity-60"
              >
                <span>
                  {submitting
                    ? 'Connecting...'
                    : mode === 'signin'
                      ? 'Sign In & Sync Workspaces →'
                      : mode === 'register'
                        ? 'Create Account & Sync →'
                        : hasRequestedReset
                          ? 'Complete Password Reset →'
                          : 'Send Reset Token →'}
                </span>
              </button>
            </form>

            {/* Secondary Link + Server URL Accordion */}
            <div className="flex flex-col gap-2 pt-2 border-t border-outline">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setAuthNotice(null);
                    setMode((m) => (m === 'forgot' ? 'signin' : 'forgot'));
                  }}
                  className="font-label text-label-sm text-muted-taupe hover:text-on-surface underline underline-offset-2"
                >
                  {mode === 'forgot' ? 'Back to Sign In' : 'Forgot password?'}
                </button>
                <button
                  type="button"
                  onClick={() => setEndpointOpen((v) => !v)}
                  aria-expanded={endpointOpen}
                  className="inline-flex items-center gap-1 font-mono text-eyebrow-mono text-muted-taupe hover:text-on-surface"
                >
                  <span className="truncate max-w-[160px]">
                    Backend: {endpointDraft.replace(/^https?:\/\//, '')}
                  </span>
                  <Icon name={endpointOpen ? 'expand_less' : 'expand_more'} className="w-3.5 h-3.5" />
                </button>
              </div>

              {endpointOpen && (
                <div className="bg-surface-container-low border border-outline rounded-sm p-2.5 flex flex-col gap-2">
                  <span className="font-mono text-eyebrow-mono uppercase text-muted-taupe">
                    Custom Self-Hosted Endpoint
                  </span>
                  <input
                    type="url"
                    value={endpointDraft}
                    onChange={(e) => setEndpointDraft(e.target.value)}
                    onBlur={() => void setApiBaseUrl(endpointDraft)}
                    placeholder="http://localhost:8080"
                    className="w-full rounded-sm bg-surface-container-lowest border border-outline px-2.5 py-1.5 font-mono text-mono-sm text-on-surface focus:outline-none focus:border-apricot-conduit"
                  />
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => void applyEndpoint('http://localhost:8080')}
                      className="px-2 py-1 rounded-full bg-surface-container-lowest border border-outline-pill font-mono text-eyebrow-mono text-on-surface hover:border-apricot-conduit"
                    >
                      localhost:8080
                    </button>
                    <button
                      type="button"
                      onClick={() => void applyEndpoint('https://api.reqnox.io')}
                      className="px-2 py-1 rounded-full bg-surface-container-lowest border border-outline-pill font-mono text-eyebrow-mono text-muted-taupe hover:text-on-surface"
                    >
                      api.reqnox.io
                    </button>
                  </div>
                  <label className="flex flex-col gap-1 pt-1 border-t border-outline">
                    <span className="font-mono text-eyebrow-mono uppercase text-muted-taupe">
                      Web Dashboard URL
                    </span>
                    <input
                      type="url"
                      value={dashboardDraft}
                      onChange={(e) => setDashboardDraft(e.target.value)}
                      onBlur={() => void setDashboardUrl(dashboardDraft)}
                      className="w-full rounded-sm bg-surface-container-lowest border border-outline px-2.5 py-1 font-mono text-mono-sm text-on-surface"
                    />
                  </label>
                </div>
              )}
            </div>
          </section>
        ) : (
          <section
            aria-label="Workspace Sync Status"
            className="bg-surface-container-lowest border border-outline border-t-2 border-t-apricot-conduit rounded-lg p-4 flex flex-col gap-3"
          >
            <header className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-status-up" aria-hidden="true" />
                <h2 className="font-title text-title-sm text-on-surface">Connected &amp; Synced</h2>
              </div>
              <span className="font-mono text-eyebrow-mono text-status-up tabular-nums">
                {syncing ? 'SYNCING...' : `SYNCED ${formatRelativeTime(lastSyncedAt).toUpperCase()}`}
              </span>
            </header>

            {syncError && (
              <div className="px-3 py-2 rounded-sm bg-crimson-tint border border-crimson-scarlet/35 text-on-crimson-tint font-body text-body-sm">
                {syncError}
              </div>
            )}

            <div className="bg-surface-container-low border border-outline rounded-md p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-muted-taupe">Account</span>
                <span className="font-mono text-mono-sm text-on-surface truncate">{user?.email}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="sync-ws" className="font-label text-label-sm text-muted-taupe">
                  Workspace
                </label>
                <select
                  id="sync-ws"
                  value={activeWorkspace?.id ?? ''}
                  onChange={(e) => void setActiveWorkspaceId(e.target.value)}
                  className="rounded-full bg-surface-container-lowest border border-outline-pill px-2.5 py-1 font-mono text-mono-sm text-on-surface max-w-[190px]"
                >
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={syncing}
                onClick={() => void syncAll()}
                className="inline-flex items-center gap-1 rounded-full bg-surface-container-low border border-outline-pill px-3 py-1.5 font-label text-label-sm text-on-surface hover:border-primary"
              >
                <Icon name="sync" className="w-3.5 h-3.5" />
                <span>{syncing ? 'Syncing...' : 'Sync Now'}</span>
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void logoutAll()}
                  className="rounded-full border border-outline-pill px-2.5 py-1.5 font-label text-label-sm text-muted-taupe hover:text-crimson-scarlet"
                >
                  Revoke All
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-1 rounded-full bg-crimson-scarlet text-on-crimson-scarlet px-3 py-1.5 font-label text-label-sm hover:opacity-90"
                >
                  <Icon name="logout" className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleBack}
              className="w-full rounded-full bg-primary hover:bg-primary-hover text-on-primary py-2 font-label text-label-md transition-colors"
            >
              Return to Quick Request Runner →
            </button>
          </section>
        )}
      </main>

      {/* 4. Bottom Footer */}
      <footer className="pt-2 text-center">
        <p className="font-mono text-eyebrow-mono uppercase text-muted-taupe tracking-wider">
          SSRF-HARDENED CLOUD + LOCALHOST BROWSER FETCH
        </p>
      </footer>
    </div>
  );
};
