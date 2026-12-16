import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { PageHeader } from '../components/PageHeader';
import { PillSelector } from '../components/PillSelector';
import { ToastBanner, type FeedbackState } from '../components/ToastBanner';
import { executionApi, monitorApi } from '../shared/api/api';
import { useAuth } from '../shared/context/AuthContext';
import type {
  AssertionResult,
  ExecutionHistoryItem,
  ExecutionType,
  Monitor,
} from '../shared/types/api';
import { getErrorMessage, runWithFeedback } from '../shared/utils/feedback';
import {
  downloadBlob,
  formatBytes,
  formatUtcTime,
  httpStatusBadgeClass,
  methodBadgeStyle,
  safeJsonParse,
} from '../shared/utils/formatters';

const EXEC_TYPES: (ExecutionType | 'ALL')[] = ['ALL', 'MANUAL', 'SCHEDULED', 'RETRY'];

export function ExecutionsPage() {
  const { activeWorkspaceId } = useAuth();
  const navigate = useNavigate();

  const [execType, setExecType] = useState<ExecutionType | 'ALL'>('ALL');
  const [statusCodeFilter, setStatusCodeFilter] = useState('');
  const [monitorId, setMonitorId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);

  const [items, setItems] = useState<ExecutionHistoryItem[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<ExecutionHistoryItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const parsedStatus = statusCodeFilter.trim() ? Number(statusCodeFilter.trim()) : undefined;
      const res = await executionApi.list({
        workspaceId: activeWorkspaceId,
        monitorId: monitorId || undefined,
        executionType: execType === 'ALL' ? undefined : execType,
        statusCode: Number.isFinite(parsedStatus) ? parsedStatus : undefined,
        search: search.trim() || undefined,
        page,
        size: 20,
      });
      setItems(res.items);
      setTotalPages(Math.max(1, res.totalPages));
      setTotalElements(res.totalElements);
    } catch (err) {
      setFeedback({ tone: 'error', message: getErrorMessage(err, 'Unable to fetch execution ledger') });
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, monitorId, execType, statusCodeFilter, search, page]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    monitorApi
      .list({ workspaceId: activeWorkspaceId, page: 0, size: 50 })
      .then((res) => setMonitors(res.items))
      .catch(() => null);
  }, [activeWorkspaceId]);

  const handleInspect = (id: string) =>
    runWithFeedback(setFeedback, 'Could not load execution detail', async () => {
      setSelectedDetail(await executionApi.get(id));
    });

  const handleExportCsv = () =>
    runWithFeedback(setFeedback, 'CSV export failed', async () => {
      const parsedStatus = statusCodeFilter.trim() ? Number(statusCodeFilter.trim()) : undefined;
      const csv = await executionApi.exportCsv({
        workspaceId: activeWorkspaceId,
        monitorId: monitorId || undefined,
        executionType: execType === 'ALL' ? undefined : execType,
        statusCode: Number.isFinite(parsedStatus) ? parsedStatus : undefined,
        search: search.trim() || undefined,
      });
      downloadBlob(csv, `reqnox-executions-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
      return { tone: 'success', message: 'Execution history CSV exported.' };
    });

  const handleClearHistory = () => {
    if (!window.confirm('Clear all execution history for the active workspace?')) return;
    void runWithFeedback(setFeedback, 'Failed to clear history', async () => {
      const res = await executionApi.clearAll(activeWorkspaceId);
      setSelectedDetail(null);
      await loadHistory();
      return { tone: 'info', message: `Cleared ${res.deletedCount} execution record(s).` };
    });
  };

  const parsedHeaders = safeJsonParse<Record<string, string>>(selectedDetail?.responseHeadersJson, {});
  const parsedAssertions = safeJsonParse<AssertionResult[]>(selectedDetail?.assertionsResultJson, []);

  return (
    <div className="flex flex-col gap-gutter-lg max-w-[1480px] mx-auto">
      <PageHeader
        eyebrow="07 / EXECUTION LEDGER"
        title="Execution Ledger & Audit Trail"
        subtitle={`${totalElements.toLocaleString()} recorded probe and studio runs with secret header redaction.`}
        actions={
          <>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-gutter-xs rounded-full bg-surface-container-lowest border border-outline-pill px-gutter-md py-gutter-xs font-label text-label-lg hover:border-primary"
            >
              <Icon name="download" size={15} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handleClearHistory}
              className="inline-flex items-center gap-gutter-xs rounded-full bg-crimson-tint text-crimson-scarlet border border-crimson-scarlet/30 px-gutter-md py-gutter-xs font-label text-label-lg hover:bg-crimson-scarlet hover:text-on-crimson-scarlet transition-colors"
            >
              <Icon name="delete" size={15} />
              <span>Clear History</span>
            </button>
          </>
        }
      />

      {feedback && <ToastBanner feedback={feedback} onDismiss={() => setFeedback(null)} />}

      {/* Filter Strip */}
      <section className="rounded-md bg-surface-container-lowest border border-outline p-gutter-md flex flex-wrap items-center gap-gutter-sm">
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
          placeholder="Search URL or request name..."
          className="flex-1 min-w-[200px] rounded-full bg-surface-container-low border border-outline-pill px-gutter-md py-gutter-xs text-body-md focus:border-primary focus:ring-0"
        />

        <PillSelector
          options={EXEC_TYPES}
          value={execType}
          onChange={(t) => {
            setExecType(t);
            setPage(0);
          }}
        />

        <input
          type="number"
          value={statusCodeFilter}
          onChange={(e) => {
            setStatusCodeFilter(e.target.value);
            setPage(0);
          }}
          placeholder="Status (e.g. 200)"
          className="w-32 rounded-full bg-surface-container-low border border-outline-pill px-gutter-md py-gutter-xs font-mono text-mono-sm"
        />

        <select
          aria-label="Filter by monitor"
          value={monitorId}
          onChange={(e) => {
            setMonitorId(e.target.value);
            setPage(0);
          }}
          className="rounded-full bg-surface-container-low border border-outline-pill px-gutter-md py-gutter-xs font-mono text-mono-sm"
        >
          <option value="">All Monitors</option>
          {monitors.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </section>

      {/* Audit Ledger Table */}
      <section className="rounded-md bg-surface-container-lowest border border-outline overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-low border-b border-outline">
              <tr className="font-label text-label-sm uppercase text-muted-taupe">
                <th className="p-gutter-md">UTC Time</th>
                <th className="p-gutter-md">Type</th>
                <th className="p-gutter-md">Target URL</th>
                <th className="p-gutter-md">Status</th>
                <th className="p-gutter-md">Latency</th>
                <th className="p-gutter-md">Size</th>
                <th className="p-gutter-md">Asserts</th>
                <th className="p-gutter-md text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-gutter-xl text-center font-mono text-mono-sm text-muted-taupe">
                    Loading execution records...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-gutter-xl text-center font-body text-body-md text-muted-taupe">
                    No execution history matches your filters.
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-container-low/60">
                    <td className="p-gutter-md font-mono text-mono-sm text-muted-taupe whitespace-nowrap">
                      {formatUtcTime(row.executedAt)}
                    </td>
                    <td className="p-gutter-md font-mono text-mono-sm">{row.executionType}</td>
                    <td className="p-gutter-md max-w-md">
                      <div className="flex items-center gap-gutter-xs">
                        <span className={`rounded-sm border px-1.5 py-0.5 font-mono text-[10px] ${methodBadgeStyle(row.method)}`}>
                          {row.method}
                        </span>
                        <span className="font-mono text-mono-sm text-on-surface truncate">{row.targetUrl}</span>
                      </div>
                    </td>
                    <td className="p-gutter-md">
                      <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${httpStatusBadgeClass(row.statusCode)}`}>
                        {row.statusCode ?? row.errorCategory ?? 'ERR'}
                      </span>
                    </td>
                    <td className="p-gutter-md font-mono text-mono-sm tabular-nums">{row.responseTimeMs} ms</td>
                    <td className="p-gutter-md font-mono text-mono-sm text-muted-taupe tabular-nums">
                      {formatBytes(row.responseSizeBytes)}
                    </td>
                    <td className="p-gutter-md font-mono text-mono-sm tabular-nums">
                      {row.assertionsPassed}/{row.assertionsPassed + row.assertionsFailed}
                    </td>
                    <td className="p-gutter-md text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-gutter-xs">
                        <button
                          type="button"
                          onClick={() => handleInspect(row.id)}
                          className="rounded-full border border-outline-pill px-gutter-sm py-0.5 font-label text-label-sm hover:bg-primary hover:text-on-primary"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/studio?replayMethod=${row.method}&replayUrl=${encodeURIComponent(row.targetUrl)}`,
                            )
                          }
                          className="rounded-full border border-outline-pill px-gutter-sm py-0.5 font-label text-label-sm hover:border-primary"
                        >
                          Replay
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await executionApi.delete(row.id);
                            loadHistory();
                          }}
                          aria-label="Delete execution record"
                          className="p-1 text-muted-taupe hover:text-crimson-scarlet"
                        >
                          <Icon name="delete" size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="border-t border-outline px-gutter-md py-gutter-sm flex items-center justify-between bg-surface-container-low">
          <span className="font-mono text-mono-sm text-muted-taupe">
            Page {page + 1} of {totalPages}
          </span>
          <div className="flex items-center gap-gutter-xs">
            <button
              type="button"
              disabled={page <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="rounded-full border border-outline-pill bg-surface-container-lowest px-gutter-md py-0.5 font-label text-label-sm disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-full border border-outline-pill bg-surface-container-lowest px-gutter-md py-0.5 font-label text-label-sm disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Slide-over Execution Detail Drawer */}
      {selectedDetail && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/35 backdrop-blur-xs flex justify-end"
          onClick={() => setSelectedDetail(null)}
        >
          <div
            className="w-full max-w-xl bg-surface-container-lowest h-full overflow-y-auto p-gutter-lg border-l border-outline shadow-2xl flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-outline pb-gutter-sm">
              <div>
                <span className="font-mono text-mono-sm text-crimson-scarlet uppercase">EXECUTION DETAIL</span>
                <h2 className="font-headline text-headline-md">
                  {selectedDetail.method} · {selectedDetail.statusCode ?? selectedDetail.errorCategory ?? 'ERROR'}
                </h2>
              </div>
              <button type="button" onClick={() => setSelectedDetail(null)}>
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="rounded-sm bg-surface-container-low p-gutter-sm font-mono text-mono-sm break-all">
              {selectedDetail.targetUrl}
            </div>

            {selectedDetail.errorMessage && (
              <div className="rounded-sm bg-crimson-tint border border-crimson-scarlet/30 p-gutter-sm font-mono text-mono-sm text-on-crimson-tint">
                {selectedDetail.errorCategory}: {selectedDetail.errorMessage}
              </div>
            )}

            <div>
              <span className="font-label text-label-sm uppercase text-muted-taupe">Redacted Response Headers</span>
              <div className="mt-1 rounded-sm border border-outline p-gutter-sm max-h-40 overflow-y-auto font-mono text-mono-sm">
                {Object.keys(parsedHeaders).length === 0 ? (
                  <span className="text-muted-taupe">No headers stored</span>
                ) : (
                  Object.entries(parsedHeaders).map(([k, v]) => (
                    <div key={k} className="grid grid-cols-12 gap-2 border-b border-outline/50 py-0.5">
                      <span className="col-span-4 text-muted-taupe truncate">{k}</span>
                      <span className="col-span-8 text-on-surface break-all">{v}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div>
              <span className="font-label text-label-sm uppercase text-muted-taupe">Captured Response Body</span>
              <pre className="mt-1 rounded-md bg-surface-terminal text-on-surface-terminal p-gutter-md max-h-60 overflow-auto terminal-scrollbar font-mono text-mono-sm whitespace-pre-wrap break-all">
                {selectedDetail.responseBody || '(No body captured)'}
              </pre>
            </div>

            {parsedAssertions.length > 0 && (
              <div>
                <span className="font-label text-label-sm uppercase text-muted-taupe">Assertions</span>
                <div className="mt-1 flex flex-col gap-1">
                  {parsedAssertions.map((a, idx) => (
                    <div key={idx} className="rounded-sm border border-outline p-gutter-sm font-mono text-mono-sm">
                      <strong>{a.passed ? 'PASS' : 'FAIL'}</strong> · {a.assertionType} ({a.expectedValue ?? '—'} vs{' '}
                      {a.actualValue ?? '—'})
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
