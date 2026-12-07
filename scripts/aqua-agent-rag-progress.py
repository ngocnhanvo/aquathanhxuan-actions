#!/usr/bin/env python3
from __future__ import annotations
import ftplib, io, json, os, ssl
from urllib.parse import urlsplit

def env_value(name):
    vals=[]
    for raw in os.environ.get("ENV_FILE","").splitlines():
        line=raw.strip()
        if line.startswith("export "): line=line[7:].strip()
        if line.startswith(name+"="): vals.append(line.split("=",1)[1].strip().strip("'\""))
    if len(vals)!=1: raise RuntimeError("Expected one "+name)
    return vals[0]

wp=urlsplit(env_value("WC_URL"))
host=wp.hostname
raw=os.environ["FTP_SERVER"].strip()
if "://" not in raw: raw="ftp://"+raw
u=urlsplit(raw)
ftp=ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=25)
ftp.connect(u.hostname,u.port or 21); ftp.auth(); ftp.login(os.environ["FTP_USERNAME"],os.environ["FTP_PASSWORD"]); ftp.prot_p()
base=f"/domains/{host}/.aqua-rag-index"

def exists(name):
    ftp.cwd(base); ftp.voidcmd("TYPE I")
    try: ftp.size(name); return True
    except ftplib.error_perm as e:
        if str(e).startswith("550"): return False
        raise

def read(name):
    ftp.cwd(base); out=io.BytesIO(); ftp.retrbinary("RETR "+name,out.write); return out.getvalue()

try:
    names=ftp.nlst(base)
    print("AQUA_RAG_PRIVATE_FILES="+json.dumps([str(x).split("/")[-1] for x in names],ensure_ascii=False))
    for name in ("build.json","ready.json"):
        if exists(name):
            print("AQUA_RAG_"+name.replace(".","_").upper()+"="+read(name).decode("utf-8"))
        else:
            print("AQUA_RAG_"+name.replace(".","_").upper()+"=MISSING")
finally:
    try: ftp.quit()
    except Exception: ftp.close()
