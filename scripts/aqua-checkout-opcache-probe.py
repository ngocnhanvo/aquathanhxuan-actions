#!/usr/bin/env python3
"""One-shot HTTPS PHP-FPM OPcache probe via private FTPS; always remove files."""
import ftplib
import hashlib
import io
import json
import os
import re
import secrets
import ssl
from urllib.parse import urlsplit
from urllib.request import HTTPSHandler, HTTPRedirectHandler, Request, build_opener

raw_server = os.environ.get("FTP_SERVER", "").strip()
if "://" not in raw_server:
    raw_server = "ftp://" + raw_server
ftp_url = urlsplit(raw_server)
if (ftp_url.scheme not in ("ftp", "ftps") or not ftp_url.hostname
        or ftp_url.port not in (None, 21) or ftp_url.username or ftp_url.password
        or ftp_url.path.strip("/") or ftp_url.query or ftp_url.fragment):
    raise SystemExit("FTPS configuration invalid")
if not os.environ.get("FTP_USERNAME") or not os.environ.get("FTP_PASSWORD"):
    raise SystemExit("FTPS credentials not configured")
matches = re.findall(r"(?m)^\s*(?:export\s+)?WC_URL\s*=\s*(.+?)\s*$", os.environ.get("ENV_FILE", ""))
if len(matches) != 1:
    raise SystemExit("Missing unique WordPress WC_URL")
origin = urlsplit(matches[0].strip().strip("\"'").rstrip("/"))
if (origin.scheme != "https" or origin.hostname != "admin.aquathanhxuan.io.vn"
        or origin.port not in (None, 443) or origin.path not in ("", "/")
        or origin.query or origin.fragment or origin.username or origin.password):
    raise SystemExit("Unexpected target: refusing to probe outside Aqua WordPress")
root = "/domains/" + origin.hostname + "/public_html"
nonce = secrets.token_hex(18)
auth = secrets.token_hex(32)
name = "aqua-opcache-check-" + nonce + ".php"
temp_name = ".aqua-opcache-check-" + nonce + ".upload"
php = """<?php
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');
header('X-Robots-Tag: noindex');
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST'
    || !hash_equals('AUTH_TOKEN', $_SERVER['HTTP_X_AQUA_DIAG'] ?? '')) {
    http_response_code(404);
    exit;
}
$loaded = extension_loaded('Zend OPcache')
    || in_array('Zend OPcache', get_loaded_extensions(true), true);
$ini = ini_get('opcache.enable');
$result = array(
    'php_sapi' => PHP_SAPI,
    'php_version_major_minor' => PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION,
    'zend_opcache_loaded' => $loaded,
    'opcache_enable_ini' => $ini === '1' || $ini === 'On',
    'opcache_memory_mb' => (int) ini_get('opcache.memory_consumption'),
    'opcache_max_accelerated_files' => (int) ini_get('opcache.max_accelerated_files'),
    'opcache_interned_strings_buffer_mb' => (int) ini_get('opcache.interned_strings_buffer'),
    'opcache_max_wasted_percentage' => (int) ini_get('opcache.max_wasted_percentage'),
    'php_memory_limit' => ini_get('memory_limit'),
    'opcache_validate_timestamps' => ini_get('opcache.validate_timestamps'),
    'opcache_revalidate_freq_seconds' => ini_get('opcache.revalidate_freq'),
    'status_api_available' => function_exists('opcache_get_status')
);
if (function_exists('opcache_get_status')) {
    try {
        $status = @opcache_get_status(false);
        $result['opcache_enabled_runtime'] = is_array($status)
            ? (bool)($status['opcache_enabled'] ?? false) : null;
        if (is_array($status)) {
            $stats = $status['opcache_statistics'] ?? array();
            $result['hit_rate_percent'] = round((float)($stats['opcache_hit_rate'] ?? 0), 2);
            $result['cache_hits'] = (int)($stats['hits'] ?? 0);
            $result['cache_misses'] = (int)($stats['misses'] ?? 0);
            $result['cached_scripts'] = (int)($stats['num_cached_scripts'] ?? 0);
            $result['cached_keys'] = (int)($stats['num_cached_keys'] ?? 0);
            $result['max_cached_keys'] = (int)($stats['max_cached_keys'] ?? 0);
            $result['oom_restarts'] = (int)($stats['oom_restarts'] ?? 0);
            $result['hash_restarts'] = (int)($stats['hash_restarts'] ?? 0);
            $result['manual_restarts'] = (int)($stats['manual_restarts'] ?? 0);
            $result['cache_start_time'] = (int)($stats['start_time'] ?? 0);
            $result['cache_full'] = (bool)($status['cache_full'] ?? false);
            $memory = $status['memory_usage'] ?? array();
            $result['used_memory_mb'] = round((float)($memory['used_memory'] ?? 0) / 1048576, 1);
            $result['free_memory_mb'] = round((float)($memory['free_memory'] ?? 0) / 1048576, 1);
            $result['wasted_memory_mb'] = round((float)($memory['wasted_memory'] ?? 0) / 1048576, 1);
            $result['current_wasted_percentage'] = round((float)($memory['current_wasted_percentage'] ?? 0), 2);
        }
    } catch (Throwable $e) {
        $result['opcache_enabled_runtime'] = null;
        $result['status_api_error_class'] = get_class($e);
    }
}
echo json_encode($result, JSON_UNESCAPED_SLASHES);
""".replace("AUTH_TOKEN", auth)
blob = php.encode("utf-8")
if len(blob) > 4096:
    raise SystemExit("Probe exceeds expected size")

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

ftp = None
staged = False
activated = False
cleanup_error = None

def connect():
    client = ftplib.FTP_TLS(context=ssl.create_default_context(), timeout=25)
    client.connect(ftp_url.hostname, ftp_url.port or 21)
    client.auth()
    client.login(os.environ["FTP_USERNAME"], os.environ["FTP_PASSWORD"])
    client.prot_p()
    client.cwd(root)
    if client.pwd().rstrip("/") != root:
        raise RuntimeError("FTPS remote path differs")
    return client

def exists(client, filename):
    client.voidcmd("TYPE I")
    try:
        client.size(filename)
        return True
    except ftplib.error_perm as error:
        if str(error).startswith("550"):
            return False
        raise

try:
    ftp = connect()
    if not exists(ftp, "wp-load.php"):
        raise RuntimeError("Not a WordPress document root")
    for directory in ("wp-admin", "wp-content"):
        ftp.cwd(directory)
        ftp.cwd(root)
    if exists(ftp, name) or exists(ftp, temp_name):
        raise RuntimeError("Unexpected diagnostic file collision")
    ftp.storbinary("STOR " + temp_name, io.BytesIO(blob))
    staged = True
    received = io.BytesIO()
    ftp.retrbinary("RETR " + temp_name, received.write)
    if hashlib.sha256(received.getvalue()).digest() != hashlib.sha256(blob).digest():
        raise RuntimeError("FTPS probe integrity failure")
    ftp.rename(temp_name, name)
    staged = False
    activated = True

    client = build_opener(HTTPSHandler(context=ssl.create_default_context()), NoRedirect)
    url = origin.geturl().rstrip("/") + "/" + name
    request = Request(url, data=b"", method="POST", headers={
        "X-Aqua-Diag": auth,
        "Accept": "application/json",
        "Cache-Control": "no-cache",
        "User-Agent": "Aqua-Checkout-OPcache-ReadOnly-Check"
    })
    with client.open(request, timeout=22) as response:
        if response.status != 200:
            raise RuntimeError("OPcache probe returned unexpected status")
        data = response.read(4096)
        result = json.loads(data)
    if not isinstance(result, dict) or "zend_opcache_loaded" not in result:
        raise RuntimeError("Invalid OPcache probe result")
    print("AQUA_OPCACHE_RESULT=" + json.dumps(result, sort_keys=True, ensure_ascii=False))
except Exception as error:
    print("AQUA_OPCACHE_PROBE_ERROR=" + type(error).__name__ + ": " + str(error).splitlines()[0][:250])
    raise
finally:
    if staged or activated:
        try:
            if ftp is None:
                ftp = connect()
            try:
                ftp.voidcmd("NOOP")
            except Exception:
                try:
                    ftp.close()
                except Exception:
                    pass
                ftp = connect()
            ftp.cwd(root)
            for filename in (name, temp_name):
                if exists(ftp, filename):
                    ftp.delete(filename)
                if exists(ftp, filename):
                    raise RuntimeError("Diagnostic residue remains on hosting")
            print("AQUA_OPCACHE_PROBE_CLEANUP=PASS residue=0")
        except Exception as cleanup:
            cleanup_error = cleanup
            print("AQUA_OPCACHE_PROBE_CLEANUP=FAILED " + type(cleanup).__name__)
    if ftp is not None:
        try:
            ftp.quit()
        except Exception:
            ftp.close()
    if cleanup_error is not None:
        raise SystemExit("OPcache diagnostic cleanup failed; manual review required")
