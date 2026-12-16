import { useEffect, type Dispatch, type SetStateAction } from 'react';
import type { FeedbackState } from '../../components/ToastBanner';
import { ApiClientError } from '../api/httpClient';

export function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiClientError ? err.message : fallback;
}

export async function runWithFeedback(
  setFeedback: Dispatch<SetStateAction<FeedbackState | null>>,
  fallbackMessage: string,
  action: () => Promise<FeedbackState | void>,
): Promise<boolean> {
  try {
    const result = await action();
    if (result) setFeedback(result);
    return true;
  } catch (err) {
    setFeedback({ tone: 'error', message: getErrorMessage(err, fallbackMessage) });
    return false;
  }
}

export function useEscapeKey(active: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, onClose]);
}

export function updateAtIndex<T>(items: T[], idx: number, patch: Partial<T>): T[] {
  return items.map((item, i) => (i === idx ? { ...item, ...patch } : item));
}
