#!/usr/bin/env python3
from __future__ import annotations
import ftplib, gzip, io, json, os, ssl, time
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

def env_value(name: str) -> str:
    found=[]
    for raw in os.environ.get("ENV_FILE","").splitlines():
        line=raw.strip()
        if line.startswith("export "): line=line[7:].strip()
        if line.startswith(name+"="):
            found.append(line.split("=",1)[1].strip().strip("'\""))
    if len(found)!=1: raise RuntimeError("Expected one "+name+" in ENV_FILE")
    return found[0]

wp=urlsplit(env_value("WC_URL"))
if not (wp.scheme=="https" and wp.hostname and wp.port in (None,443) and wp.path in ("","/")):
    raise RuntimeError("Invalid WC_URL")
host=wp.hostname
frontend=urlsplit(env_value("WC_URL_CLIENT"))
if not (frontend.scheme=="https" and frontend.hostname and frontend.port in (None,443)):
    raise RuntimeError("Invalid WC_URL_CLIENT")
frontend_host=frontend.hostname.lower()\nEXPECTED_INDEX_VERSION="2026-12-07-2"
raw=os.environ["FTP_SERVER"].strip()
if "://" not in raw: raw="ftp://"+raw
ftp_url=urlsplit(raw)
if not ftp_url.hostname or ftp_url.scheme not in ("ftp","ftps"): raise RuntimeError("Invalid FTP_SERVER")

ftp=ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=30)
ftp.connect(ftp_url.hostname,ftp_url.port or 21)
ftp.auth(); ftp.login(os.environ["FTP_USERNAME"],os.environ["FTP_PASSWORD"]); ftp.prot_p()

root=f"/domains/{host}/public_html"
private=f"/domains/{host}/.aqua-rag-index"

def exists(path: str) -> bool:
    parent,name=path.rsplit("/",1)
    ftp.cwd(parent); ftp.voidcmd("TYPE I")
    try:
        ftp.size(name); return True
    except ftplib.error_perm as e:
        if str(e).startswith("550"): return False
        raise

def read(path: str) -> bytes:
    parent,name=path.rsplit("/",1); ftp.cwd(parent)
    out=io.BytesIO(); ftp.retrbinary("RETR "+name,out.write); return out.getvalue()

try:
    # Deployment provenance: both new RAG runtime files must exist in WordPress.
    for rel in [
        "wp-content/mu-plugins/esc-agent/src/Core/RagIndex.php",
        "wp-content/mu-plugins/esc-zz-agent-rag.php",
    ]:
        if not exists(root+"/"+rel): raise RuntimeError("Missing deployed RAG file: "+rel)
    print("AQUA_RAG_DEPLOY_FILES=PASS")

    # Index must never be published below public_html.
    try:
        ftp.cwd(root+"/.aqua-rag-index")
        raise RuntimeError("RAG private directory leaked into public_html")
    except ftplib.error_perm:
        pass
    print("AQUA_RAG_PRIVATE_LOCATION=PASS")

    deadline=time.monotonic()+420
    ready=None
    last_report=0.0
    while time.monotonic()<deadline:
        # Trigger normal WP-Cron processing; no chat/user/order rows are created.
        try:
            req=Request(f"https://{host}/wp-cron.php?doing_wp_cron={time.time():.6f}",
                        headers={"User-Agent":"Aqua-Agent-RAG-QA/1.0","Cache-Control":"no-cache"})
            with urlopen(req,timeout=25) as res:
                res.read(128)
        except Exception:
            pass
        if exists(private+"/ready.json"):
            try:
                candidate=json.loads(read(private+"/ready.json").decode("utf-8"))
                if (candidate.get("index_version")==EXPECTED_INDEX_VERSION
                    and int(candidate.get("documents",0))>0
                    and int((candidate.get("locales") or {}).get("vi",0))>0):
                    ready=candidate
                    break
            except Exception:
                pass
        now=time.monotonic()
        if now-last_report>=28:
            last_report=now
            state={}
            if exists(private+"/build.json"):
                try: state=json.loads(read(private+"/build.json").decode("utf-8"))
                except Exception: state={"state":"unreadable"}
            print("AQUA_RAG_BUILD_PROGRESS="+json.dumps(state,separators=(",",":")))
        time.sleep(7)

    if not ready:
        raise RuntimeError("RAG background index did not become ready within QA deadline")
    print("AQUA_RAG_READY=PASS version=%s documents=%d vi_chunks=%d" % (
        str(ready.get("index_version","")), int(ready.get("documents",0)), int((ready.get("locales") or {}).get("vi",0))))

    compressed=read(private+"/search-vi.json.gz")
    if len(compressed)>25*1024*1024: raise RuntimeError("RAG index exceeds safety limit")
    index=json.loads(gzip.decompress(compressed).decode("utf-8"))
    chunks=index.get("chunks") or {}
    if not chunks: raise RuntimeError("Published Vietnamese RAG index is empty")
    bad=[]
    wrong_locale=[]
    for chunk in chunks.values():
        url=str(chunk.get("url",""))
        parsed=urlsplit(url)
        if parsed.scheme!="https" or parsed.hostname!=frontend_host:
            bad.append(url)
            if len(bad)>=5: break
        if str(chunk.get("lang",""))!="vi":
            wrong_locale.append(str(chunk.get("lang","")))
            if len(wrong_locale)>=5: break
    if bad: raise RuntimeError("RAG citations use wrong frontend origin")
    if wrong_locale: raise RuntimeError("Vietnamese index contains cross-locale chunks")
    print("AQUA_RAG_CITATION_ORIGIN=PASS chunks=%d" % len(chunks))
    print("AQUA_RAG_LOCALE_CLOSURE=PASS locale=vi")
finally:
    try: ftp.quit()
    except Exception: ftp.close()
