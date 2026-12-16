import React from 'react';

interface AlertBannerProps {
  kind?: 'ok' | 'err';
  text: string;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({ kind = 'err', text }) => (
  <div
    role="alert"
    className={`px-3 py-2 rounded-sm border font-body text-body-sm ${
      kind === 'ok'
        ? 'bg-status-up-bg border-status-up/35 text-on-status-up-bg'
        : 'bg-crimson-tint border-crimson-scarlet/35 text-on-crimson-tint'
    }`}
  >
    {text}
  </div>
);
