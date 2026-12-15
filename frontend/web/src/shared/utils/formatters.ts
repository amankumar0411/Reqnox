import type { HttpMethod, IncidentSeverity, IncidentStatus, MonitorStatus } from '../types/api';

export function initialsForName(name?: string | null): string {
  if (!name) return 'RX';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function formatDurationSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0s';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatUtcTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 19) + 'Z';
}

export function formatShortTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().slice(11, 19) + ' UTC';
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return 'Never';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.round((Date.now() - ts) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 60) return diffSec >= 0 ? `${abs}s ago` : `in ${abs}s`;
  const mins = Math.round(abs / 60);
  if (mins < 60) return diffSec >= 0 ? `${mins}m ago` : `in ${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return diffSec >= 0 ? `${hrs}h ago` : `in ${hrs}h`;
  const days = Math.round(hrs / 24);
  return diffSec >= 0 ? `${days}d ago` : `in ${days}d`;
}

export function methodBadgeStyle(method: HttpMethod | string): string {
  switch (method.toUpperCase()) {
    case 'GET':
      return 'bg-status-up-tint text-status-up border-status-up/25';
    case 'POST':
      return 'bg-apricot-tint text-on-apricot-conduit border-apricot-conduit/50';
    case 'PUT':
    case 'PATCH':
      return 'bg-status-degraded-tint text-status-degraded border-status-degraded/25';
    case 'DELETE':
      return 'bg-crimson-tint text-crimson-scarlet border-crimson-scarlet/25';
    default:
      return 'bg-surface-container-low text-muted-taupe border-outline';
  }
}

export function monitorStatusBadge(status: MonitorStatus): {
  label: string;
  pillClass: string;
  dotClass: string;
} {
  switch (status) {
    case 'UP':
      return {
        label: 'UP',
        pillClass: 'bg-status-up-tint text-status-up',
        dotClass: 'bg-status-up',
      };
    case 'DEGRADED':
      return {
        label: 'DEGRADED',
        pillClass: 'bg-status-degraded-tint text-status-degraded',
        dotClass: 'bg-status-degraded',
      };
    case 'DOWN':
      return {
        label: 'DOWN',
        pillClass: 'bg-status-down-tint text-status-down',
        dotClass: 'bg-status-down',
      };
    case 'PAUSED':
      return {
        label: 'PAUSED',
        pillClass: 'bg-status-paused-tint text-status-paused',
        dotClass: 'bg-status-paused',
      };
    default:
      return {
        label: 'UNKNOWN',
        pillClass: 'bg-surface-container-low text-muted-taupe',
        dotClass: 'bg-muted-taupe',
      };
  }
}

export function incidentStatusBadge(status: IncidentStatus): string {
  switch (status) {
    case 'OPEN':
      return 'bg-crimson-tint text-crimson-scarlet border-crimson-scarlet/30';
    case 'ACKNOWLEDGED':
      return 'bg-status-degraded-tint text-status-degraded border-status-degraded/30';
    case 'RESOLVED':
      return 'bg-status-up-tint text-status-up border-status-up/30';
  }
}

export function severityBadge(severity: IncidentSeverity): string {
  switch (severity) {
    case 'CRITICAL':
    case 'HIGH':
      return 'bg-crimson-scarlet text-on-crimson-scarlet';
    case 'MEDIUM':
      return 'bg-status-degraded-tint text-status-degraded';
    case 'LOW':
      return 'bg-surface-container-low text-muted-taupe';
  }
}

export function httpStatusBadgeClass(statusCode: number | null): string {
  if (!statusCode) return 'bg-crimson-tint text-crimson-scarlet';
  if (statusCode >= 200 && statusCode < 300) return 'bg-status-up-tint text-status-up';
  if (statusCode >= 300 && statusCode < 400) return 'bg-blue-50 text-status-redirect';
  if (statusCode >= 400 && statusCode < 500) return 'bg-status-degraded-tint text-status-degraded';
  return 'bg-crimson-tint text-crimson-scarlet';
}

export function splitInterpolatedTokens(value: string): { text: string; isVar: boolean }[] {
  if (!value) return [];
  const regex = /(\{\{[a-zA-Z0-9_.-]+\}\})/g;
  const parts = value.split(regex);
  return parts
    .filter((p) => p.length > 0)
    .map((p) => ({
      text: p,
      isVar: p.startsWith('{{') && p.endsWith('}}'),
    }));
}
