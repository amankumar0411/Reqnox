# Deployment & Operations Guide

## 1. Docker & Local Stack

Build and start the MySQL 8.4 + `reqnox-api` stack:

```bash
cp .env.example .env
# Edit .env with strong DB_PASSWORD, MYSQL_ROOT_PASSWORD, JWT_SECRET, and ENCRYPTION_KEY
docker compose up -d --build
```

Verify health:
```bash
curl http://localhost:8080/actuator/health
```

## 2. Linux VM Deployment (Ubuntu / Azure for Students B1s/B2s)

1. **Provision VM & Firewall**:
   - Open inbound ports `22` (SSH), `80` (HTTP redirect), and `443` (HTTPS) only.
   - **Never expose port `3306` publicly** (`docker-compose.yml` binds MySQL strictly to `127.0.0.1:3306`).
2. **Egress / Outbound Network Restrictions (SSRF Defense-in-Depth)**:
   - Even with application-level `SsrfProtectionService`, block VM egress to cloud metadata and private networks via `ufw` / `iptables`:
     ```bash
     sudo iptables -I OUTPUT -d 169.254.169.254 -j REJECT
     sudo iptables -I DOCKER-USER -d 169.254.0.0/16 -j DROP
     sudo iptables -I DOCKER-USER -d 10.0.0.0/8 -j DROP
     sudo iptables -I DOCKER-USER -d 172.16.0.0/12 -j DROP
     ```
     *(Keep bridge subnet rules narrow if MySQL runs on the Docker bridge network).*
3. **HTTPS Reverse Proxy (Nginx + Certbot)**:
   ```nginx
   server {
       listen 443 ssl http2;
       server_name api.reqnox.io;

       ssl_certificate /etc/letsencrypt/live/api.reqnox.io/fullchain.pem;
       ssl_certificate_key /etc/letsencrypt/live/api.reqnox.io/privkey.pem;

       client_max_body_size 10m;

       location / {
           proxy_pass http://127.0.0.1:8080;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
   }
   ```
4. **Production Profile Settings**:
   - Set `SPRING_PROFILES_ACTIVE=prod`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=Strict`, `SWAGGER_ENABLED=false`.

## 3. MySQL Backups & Restore

**Automated daily backup (`mysqldump`):**
```bash
docker exec reqnox-mysql mysqldump -u"$DB_USERNAME" -p"$DB_PASSWORD" --single-transaction --routines --triggers reqnox | gzip > /backups/reqnox_$(date +%F).sql.gz
```

**Restore from backup:**
```bash
gunzip -c /backups/reqnox_2026-12-13.sql.gz | docker exec -i reqnox-mysql mysql -u"$DB_USERNAME" -p"$DB_PASSWORD" reqnox
```
