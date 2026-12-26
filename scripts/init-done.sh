#!/usr/bin/env bash
# Idempotent initialization for the `done` deployment host (one@143.198.142.18).
#
# Usage (as root on the host, e.g. via the DigitalOcean Recovery Console):
#   sudo bash /tmp/init-done.sh
#   DOMAIN=icon.thousandone.io CERTBOT_EMAIL=you@example.com sudo -E bash /tmp/init-done.sh
#
# What it does:
#   - installs nginx (static), rsync, curl and certbot (nginx/webroot plugin)
#   - creates /srv/iconsome/{releases,shared} owned by the app user
#   - manages /srv/iconsome/current as a symlink and seeds a placeholder index.html
#   - writes an nginx site serving /srv/iconsome/current, with HTTP->HTTPS redirect
#     and ACME webroot under /srv/iconsome/shared once a certificate exists
#   - requests a Let's Encrypt certificate for $DOMAIN via webroot when missing
#   - installs a certbot deploy hook that reloads nginx after renewal
#   - grants a limited passwordless sudo rule to reload nginx from deployments
#   - opens 80/443 in ufw when ufw is active
#
# Re-running is safe: existing releases, the current symlink target and existing
# certificates are preserved; nginx config and hooks are updated in place.

set -euo pipefail

APP_USER="${APP_USER:-one}"
APP_ROOT="${APP_ROOT:-/srv/iconsome}"
WEB_ROOT="${APP_ROOT}/current"
DOMAIN="${DOMAIN:-icon.thousandone.io}"
CERTBOT_EMAIL="${CERTBOT_EMAIL:-}"

if [ "$(id -u)" -ne 0 ]; then
  echo "error: this script must run as root (use sudo bash $0)" >&2
  exit 1
fi

if ! id -u "$APP_USER" >/dev/null 2>&1; then
  echo "error: user '$APP_USER' does not exist" >&2
  exit 1
fi
APP_GROUP="$(id -gn "$APP_USER")"

echo "==> Installing base packages (nginx, rsync, curl, certbot)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends nginx rsync curl ca-certificates certbot python3-certbot-nginx

echo "==> Creating ${APP_ROOT} layout"
mkdir -p "${APP_ROOT}/releases" "${APP_ROOT}/shared"
mkdir -p "${APP_ROOT}/shared/.well-known/acme-challenge"
chmod 755 "${APP_ROOT}/shared/.well-known" "${APP_ROOT}/shared/.well-known/acme-challenge"
chown -R "${APP_USER}:${APP_GROUP}" "${APP_ROOT}"
chmod 755 "${APP_ROOT}" "${APP_ROOT}/releases" "${APP_ROOT}/shared"

PLACEHOLDER="${APP_ROOT}/shared/index.html"
if [ ! -f "$PLACEHOLDER" ]; then
  cat >"$PLACEHOLDER" <<'HTML'
<!doctype html>
<html lang="zh-CN">
  <head><meta charset="utf-8"><title>iconsome</title></head>
  <body><h1>iconsome</h1><p>Deployment host is ready. Waiting for the first deploy workflow run.</p></body>
</html>
HTML
  chown "${APP_USER}:${APP_GROUP}" "$PLACEHOLDER"
  chmod 644 "$PLACEHOLDER"
fi

if [ ! -e "${WEB_ROOT}" ] && [ ! -L "${WEB_ROOT}" ]; then
  ln -sfn "${APP_ROOT}/shared" "${WEB_ROOT}"
fi
chown -h "${APP_USER}:${APP_GROUP}" "${WEB_ROOT}" 2>/dev/null || true

CERT_DIR="/etc/letsencrypt/live/${DOMAIN}"
NGINX_SITE="/etc/nginx/sites-available/iconsome"

write_nginx_config() {
  local tmp_site
  tmp_site="$(mktemp)"
  if [ -f "${CERT_DIR}/fullchain.pem" ] && [ -f "${CERT_DIR}/privkey.pem" ]; then
    cat >"$tmp_site" <<NGINX
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name ${DOMAIN} _;

    location /.well-known/acme-challenge/ {
        root ${APP_ROOT}/shared;
    }

    location / {
        return 301 https://${DOMAIN}\$request_uri;
    }
}

server {
    listen 443 ssl default_server;
    listen [::]:443 ssl default_server;
    http2 on;
    server_name ${DOMAIN};

    ssl_certificate ${CERT_DIR}/fullchain.pem;
    ssl_certificate_key ${CERT_DIR}/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers off;

    root ${WEB_ROOT};
    index index.html;

    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_min_length 256;
    gzip_static on;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml application/xml;

    location / {
        try_files \$uri \$uri/ =404;
    }

    location = /healthz {
        access_log off;
        default_type text/plain;
        return 200 "ok\n";
    }

    location ~ ^/(?:draw/|compose/)?assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files \$uri =404;
    }

    location /icons/ {
        expires 7d;
        add_header Cache-Control "public, max-age=604800";
        try_files \$uri =404;
    }
}
NGINX
  else
    cat >"$tmp_site" <<NGINX
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name ${DOMAIN} _;

    root ${WEB_ROOT};
    index index.html;

    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_min_length 256;
    gzip_static on;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml application/xml;

    location /.well-known/acme-challenge/ {
        root ${APP_ROOT}/shared;
    }

    location / {
        try_files \$uri \$uri/ =404;
    }

    location = /healthz {
        access_log off;
        default_type text/plain;
        return 200 "ok\n";
    }

    location ~ ^/(?:draw/|compose/)?assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files \$uri =404;
    }

    location /icons/ {
        expires 7d;
        add_header Cache-Control "public, max-age=604800";
        try_files \$uri =404;
    }
}
NGINX
  fi

  if [ ! -f "$NGINX_SITE" ] || ! cmp -s "$tmp_site" "$NGINX_SITE"; then
    install -m 644 "$tmp_site" "$NGINX_SITE"
  fi
  rm -f "$tmp_site"
}

reload_nginx() {
  nginx -t
  systemctl enable nginx >/dev/null 2>&1 || true
  if systemctl is-active --quiet nginx; then
    systemctl reload nginx
  else
    systemctl start nginx
  fi
}

echo "==> Configuring nginx site for ${DOMAIN}"
write_nginx_config
ln -sfn ../sites-available/iconsome /etc/nginx/sites-enabled/iconsome
rm -f /etc/nginx/sites-enabled/default
reload_nginx

if [ ! -f "${CERT_DIR}/fullchain.pem" ] || [ ! -f "${CERT_DIR}/privkey.pem" ]; then
  echo "==> Requesting Let's Encrypt certificate for ${DOMAIN}"
  certbot_args=(certonly --webroot -w "${APP_ROOT}/shared" -d "${DOMAIN}" --non-interactive --agree-tos --no-eff-email)
  if [ -n "$CERTBOT_EMAIL" ]; then
    certbot_args+=(-m "$CERTBOT_EMAIL")
  else
    certbot_args+=(--register-unsafely-without-email)
  fi
  certbot "${certbot_args[@]}"
  write_nginx_config
  reload_nginx
fi

echo "==> Installing certbot renewal deploy hook"
HOOK_DIR="/etc/letsencrypt/renewal-hooks/deploy"
HOOK_FILE="${HOOK_DIR}/iconsome-reload-nginx.sh"
mkdir -p "$HOOK_DIR"
TMP_HOOK="$(mktemp)"
cat >"$TMP_HOOK" <<'HOOK'
#!/bin/sh
set -e
/usr/sbin/nginx -t
/usr/bin/systemctl reload nginx
HOOK
if [ ! -f "$HOOK_FILE" ] || ! cmp -s "$TMP_HOOK" "$HOOK_FILE"; then
  install -m 755 "$TMP_HOOK" "$HOOK_FILE"
fi
rm -f "$TMP_HOOK"

echo "==> Configuring limited sudoers for deploy reload"
SUDOERS_FILE="/etc/sudoers.d/iconsome-deploy"
TMP_SUDOERS="$(mktemp)"
cat >"$TMP_SUDOERS" <<SUDOERS
# Managed by iconsome scripts/init-done.sh
${APP_USER} ALL=(root) NOPASSWD: /usr/bin/systemctl reload nginx, /usr/sbin/nginx -t
SUDOERS
if [ ! -f "$SUDOERS_FILE" ] || ! cmp -s "$TMP_SUDOERS" "$SUDOERS_FILE"; then
  install -m 440 -o root -g root "$TMP_SUDOERS" "$SUDOERS_FILE"
fi
rm -f "$TMP_SUDOERS"
visudo -cf "$SUDOERS_FILE" >/dev/null

echo "==> Configuring firewall (ufw, only when active)"
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | head -n 1 | grep -q "Status: active"; then
  ufw allow 80/tcp
  ufw allow 443/tcp
else
  echo "ufw is not active; skipped firewall rules"
fi

echo "==> Verifying"
chown -R "${APP_USER}:${APP_GROUP}" "${APP_ROOT}"
systemctl is-active --quiet nginx
if [ -f "${CERT_DIR}/fullchain.pem" ]; then
  curl -fsS --max-time 15 --resolve "${DOMAIN}:443:127.0.0.1" "https://${DOMAIN}/healthz" | grep -qx ok
  curl -fsSI --max-time 15 --resolve "${DOMAIN}:443:127.0.0.1" "https://${DOMAIN}/" | head -n 1
fi
curl -sI --max-time 15 -H "Host: ${DOMAIN}" http://127.0.0.1/ | head -n 1

echo "done: ${WEB_ROOT} -> $(readlink -f "${WEB_ROOT}")"
echo "nginx is active; https://${DOMAIN}/ and /healthz should return 200."
