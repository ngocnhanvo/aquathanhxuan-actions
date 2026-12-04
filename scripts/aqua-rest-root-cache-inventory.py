#!/usr/bin/env python3
"""Read-only FTPS cache-dir inventory. Never prints credentials or file contents."""
import ftplib,os,ssl
from urllib.parse import urlsplit
raw=os.environ.get("FTP_SERVER","")
if "://" not in raw:raw="ftp://"+raw
u=urlsplit(raw)
assert u.scheme in ("ftp","ftps") and u.hostname and u.port in (None,21)
assert not u.username and not u.password and not u.path.strip("/") and not u.query
assert os.getenv("FTP_USERNAME") and os.getenv("FTP_PASSWORD")
env=os.getenv("ENV_FILE","")
values=[s.split("=",1)[1].strip().strip("'\"") for s in env.splitlines() if s.strip().startswith("WC_URL=")]
assert len(values)==1
site=urlsplit(values[0])
assert site.scheme=="https" and site.hostname=="admin.aquathanhxuan.io.vn" and site.path in ("","/")
root=f"/domains/{site.hostname}/public_html"
ftp=ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=20)
try:
    ftp.connect(u.hostname,u.port or 21);ftp.auth();ftp.login(os.environ["FTP_USERNAME"],os.environ["FTP_PASSWORD"]);ftp.prot_p()
    ftp.cwd(root);assert ftp.pwd().rstrip("/")==root
    target="wp-content/mu-plugins/aqua-rest-root-index-cache.php"
    print("AQUA_REST_CACHE_MU_FILE_EXISTS="+str(bool(ftp.size(target))))
    cache=root+"/wp-content/cache/aqua-rest-root"
    try:
        ftp.cwd(cache)
        files=ftp.nlst()
        print("AQUA_REST_CACHE_DIRECTORY=EXISTS")
        print("AQUA_REST_CACHE_FILE_COUNT="+str(len(files)))
        for f in files[:8]:
            try:
                sz=ftp.size(f)
            except Exception:sz=-1
            print("AQUA_REST_CACHE_FILE_SIZE_BYTES="+str(sz))
    except ftplib.error_perm as e:
        if not str(e).startswith("550"):raise
        print("AQUA_REST_CACHE_DIRECTORY=MISSING_OR_INACCESSIBLE")
finally:
    try:ftp.quit()
    except Exception:ftp.close()
