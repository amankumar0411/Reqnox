export interface FeedbackState {
  tone: 'success' | 'error' | 'info';
  message: string;
}

export function ToastBanner({
  feedback,
  onDismiss,
}: {
  feedback: FeedbackState | null;
  onDismiss?: () => void;
}) {
  if (!feedback) return null;

  const style =
    feedback.tone === 'error'
      ? 'border-crimson-scarlet bg-crimson-tint text-on-crimson-tint'
      : feedback.tone === 'success'
        ? 'border-status-up/40 bg-status-up-tint text-on-surface'
        : 'border-apricot-conduit bg-apricot-tint text-on-surface';

  return (
    <div
      role="status"
      className={`rounded-md border px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-md text-body-md ${style}`}
    >
      <span>{feedback.message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="font-mono text-mono-sm underline hover:opacity-80 shrink-0"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}
