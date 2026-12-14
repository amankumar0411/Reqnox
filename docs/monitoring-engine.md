# Automated Monitoring Engine

Reqnox executes background API health checks independently of any browser or Chrome extension using a persistent MySQL-backed scheduler.

## Monitoring Workflow Diagram

```mermaid
flowchart TD
    Tick["MonitorSchedulerService (@Scheduled)"] --> Query["Find due monitors: enabled=true AND next_run_at <= now AND unlocked"]
    Query --> Claim["Atomic DB Lease: UPDATE monitors SET locked_until = now+120s"]
    Claim -->|Rows updated == 0| Skip["Another worker claimed it; skip"]
    Claim -->|Rows updated == 1| Pool["Dispatch to bounded monitoringWorkerExecutor"]
    Pool --> Exec["HttpExecutionService (SSRF Guard + Env Substitution)"]
    Exec -->|Pass| CheckSlow{"Response time > maxResponseTimeMs?"}
    CheckSlow -->|Yes| Degraded["Status = DEGRADED (+ SLOW_RESPONSE alert)"]
    CheckSlow -->|No| Recovery{"Was DOWN?"}
    Recovery -->|Yes & consecutiveSuccesses >= recoveryThreshold| Up["Status = UP + Resolve Incident + MONITOR_RECOVERED"]
    Recovery -->|No| Up2["Status = UP"]
    Exec -->|Fail| Retry["Bounded Exponential Backoff Retries (ExecutionType=RETRY)"]
    Retry -->|Still failing| Threshold{"consecutiveFailures >= failureThreshold?"}
    Threshold -->|Yes| Down["Status = DOWN + Open/Increment Incident + MONITOR_DOWN"]
    Threshold -->|No| DegFail["Status = DEGRADED"]
    Up --> Release["Clear locked_until, advance next_run_at = now + intervalSeconds"]
    Up2 --> Release
    Degraded --> Release
    Down --> Release
    DegFail --> Release
```

## Key Guarantees

- **Restart Resilience**: All schedules (`next_run_at`, `interval_seconds`, counters) are stored in MySQL. Any checks due while the backend was offline are immediately picked up on startup.
- **No Duplicate Execution**: `claimDueMonitor` executes an atomic SQL `UPDATE` checking `locked_until IS NULL OR locked_until < now`. Expired leases automatically recover crashed workers.
- **Incident Deduplication**: `IncidentService` checks for an existing `OPEN` or `ACKNOWLEDGED` incident per monitor before opening a new one, preventing duplicate incident storms.
