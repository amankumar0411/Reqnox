# Reqnox Architecture

Reqnox is implemented as a **feature-based modular monolith** in Java 21 + Spring Boot 4.2.0, serving both the React web dashboard and the Manifest V3 Chrome extension from a single cohesive backend.

## High-Level System Diagram

```mermaid
flowchart LR
    Ext["Chrome Extension (MV3)"] -->|HTTPS + Bearer JWT| API["Reqnox Spring Boot API"]
    Web["React Dashboard"] -->|HTTPS + Bearer JWT + HttpOnly Refresh Cookie| API

    subgraph Core["Modular Monolith (com.reqnox)"]
        Auth["auth / user / security"]
        CoreDomains["workspace / collection / request / environment"]
        Exec["execution (SSRF Guard + Pinned Transport)"]
        Monitor["monitor / scheduler / incident"]
        Analytics["analytics"]
        Alerts["alert / notification (Outbox)"]
    end

    API --> Core
    Exec -->|Validated Public IP + TLS| Targets["External Target APIs"]
    Core --> MySQL[("MySQL 8 (Flyway)")]
    Alerts -->|SMTP| Mail["Mail Server"]
    Alerts -->|SSRF-Validated POST| Webhooks["Discord / Webhooks"]
```

## Module Dependency Rules

- **Strict Unidirectional Boundaries**:
  - `common`, `exception`, `util` sit at the base with zero business module dependencies.
  - `security` and `user` depend only on base layers (`auth` depends on `user`, `settings`, `workspace`, `security`).
  - `execution` depends on `environment`, `request`, `settings`, `security`, `workspace`, `user`.
  - `monitor` and `incident` emit domain `MonitoringAlertEvent`s via Spring `ApplicationEventPublisher`; `notification` consumes them transactionally via `@EventListener` to populate `notification_outbox` without circular dependencies.
- **No Premature Distributed Complexity**: No Redis, Kafka, or microservice split is introduced; concurrency, rate limiting, and atomic scheduler leases operate cleanly within the JVM and MySQL 8.
