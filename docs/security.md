# Security Architecture

## 1. Outbound HTTP Execution & SSRF Protection

Because Reqnox executes user-supplied URLs and webhooks from the server, `SsrfProtectionService` and `JdkPinnedHttpTransport` enforce defense-in-depth:

- **Protocol Allowlist**: Only `http` and `https` schemes are permitted (`file://`, `ftp://`, `gopher://`, etc. are blocked).
- **Credential Rejection**: Embedded URL userinfo (`https://user:pass@host`) is rejected.
- **Blocked Networks & Hostnames**:
  - `localhost`, `*.localhost`, `*.internal`, `metadata.google.internal`, `metadata.goog`, `instance-data`.
  - IPv4 `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10` (CGNAT), `127.0.0.0/8` (loopback), `169.254.0.0/16` (link-local & cloud metadata `169.254.169.254`), `172.16.0.0/12`, `192.0.0.0/24`, `192.0.2.0/24`, `192.168.0.0/16`, `198.18.0.0/15`, `224.0.0.0/4`, `240.0.0.0/4`.
  - IPv6 `::`, `::1`, `fc00::/7` (ULA), `fe80::/10` (link-local), and IPv4-mapped `::ffff:0:0/96`.
- **DNS Rebinding Prevention**: `SsrfProtectionService` resolves all DNS records prior to connecting, rejects the request if *any* returned IP is restricted, and `JdkPinnedHttpTransport` connects its socket directly to the validated `InetAddress` while preserving the original hostname for TLS SNI and certificate verification.
- **Redirect Safety**: Automatic redirects are disabled (`setInstanceFollowRedirects(false)`). Every redirect hop up to `maxRedirects` is revalidated via `SsrfProtectionService`. `Authorization`, `Proxy-Authorization`, `Cookie`, and auth-injected headers are stripped whenever a redirect crosses origins.
- **TLS Verification**: Standard JDK X.509 certificate and hostname verification is never disabled.

## 2. Encryption & Credential Handling

- **Passwords**: Hashed with `BCryptPasswordEncoder`.
- **Refresh & Reset Tokens**: 256-bit cryptographically random tokens hashed via SHA-256 before persistence.
- **Environment Secrets, Request Auth Config, Alert Targets**: Encrypted at rest with **AES-256-GCM** (`CryptoService`) using a random 12-byte IV per encryption and an externally injected `ENCRYPTION_KEY`.
- **Secret Redaction**: `SecretRedactor` masks `Authorization`, `Cookie`, `Set-Cookie`, `X-API-Key`, and JSON credential fields before debug logging or optional response-body storage.

## 3. Rate Limiting & Resource Isolation

- `AuthRateLimitFilter` enforces per-IP sliding-window limits on `/api/v1/auth/**` (returning `429 Too Many Requests` + `Retry-After`).
- `HttpExecutionService` enforces per-user execution rate limits and bounded per-user concurrent execution slots (`Semaphore`).
- Every domain query filters strictly by `owner_id` (and workspace ownership), returning `404` on unauthorized resource IDs.
