#!/usr/bin/env python3
"""Read-only API root latency and full-body integrity checks (no credentials)."""
import hashlib
import json
import pathlib
import statistics
import subprocess
import tempfile

BASE="https://admin.aquathanhxuan.io.vn/wp-json/"
OUTPUT=pathlib.Path("artifacts/aqua-rest-index")
OUTPUT.mkdir(parents=True,exist_ok=True)
cases=[
    ("anonymous",BASE,[]),
    ("anonymous",BASE,[]),
    ("anonymous",BASE,[]),
    ("anonymous",BASE,[]),
    ("anonymous",BASE,[]),
    ("query-bypass",BASE+"?context=view",[]),
    ("cookie-bypass",BASE,["Cookie: aqua_perf_probe=1"]),
]
records=[]
with tempfile.TemporaryDirectory() as temp:
    for i,(label,url,extra) in enumerate(cases):
        dest=pathlib.Path(temp)/("body-%d.json"%i)
        headers=pathlib.Path(temp)/("headers-%d.txt"%i)
        cmd=["curl","--silent","--show-error","--fail","--location","--compressed",
             "--max-time","25","--output",str(dest),"--dump-header",str(headers),
             "--write-out","%{http_code} %{time_starttransfer} %{time_total} %{size_download}",url]
        for h in extra:cmd.extend(["--header",h])
        p=subprocess.run(cmd,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,timeout=30)
        if p.returncode:raise RuntimeError("Read-only REST probe failed: "+str(p.returncode)+" "+p.stderr[:150])
        status,ttfb,total,transport=p.stdout.strip().split()
        obj=json.loads(dest.read_bytes())
        if not isinstance(obj,dict) or not isinstance(obj.get("routes"),dict) or not isinstance(obj.get("namespaces"),(list,dict)):
            print("AQUA_REST_INDEX_DIAG="+json.dumps({
                "type":type(obj).__name__,
                "top_keys":sorted(obj.keys())[:20] if isinstance(obj,dict) else [],
                "route_count":len(obj.get("routes",{})) if isinstance(obj,dict) and isinstance(obj.get("routes"),dict) else None,
                "namespace_count":len(obj.get("namespaces",[])) if isinstance(obj,dict) and isinstance(obj.get("namespaces"),list) else None,
                "status":status,"size":dest.stat().st_size,
                "content_type":next((x.strip() for x in headers.read_text("utf-8",errors="replace").splitlines() if x.lower().startswith("content-type:")),"")
            },sort_keys=True))
            raise RuntimeError("REST index response malformed")
        hdr=headers.read_text("utf-8",errors="replace").lower()
        cache_status=next((s.split(":",1)[1].strip() for s in hdr.splitlines() if s.startswith("x-aqua-rest-index-cache:")),None)
        diagnostic=next((s.split(":",1)[1].strip() for s in hdr.splitlines() if s.startswith("x-aqua-rest-index-diagnostic:")),None)
        normalized=hashlib.sha256(json.dumps(obj,ensure_ascii=False,sort_keys=True,separators=(",",":")).encode()).hexdigest()
        record={"case":label,"status":int(status),"ttfb_ms":round(float(ttfb)*1000),
            "total_ms":round(float(total)*1000),"wire_bytes":int(transport),
            "body_bytes":dest.stat().st_size,"cache":cache_status,"diagnostic":diagnostic,
            "route_count":len(obj["routes"]),"namespace_count":len(obj["namespaces"]),
            "payload_sha256":normalized}
        records.append(record)
        print("AQUA_REST_INDEX_PROBE="+json.dumps(record,sort_keys=True))
for label in ("anonymous","query-bypass","cookie-bypass"):
    current=[x for x in records if x["case"]==label]
    print("AQUA_REST_INDEX_SUMMARY="+json.dumps({
        "case":label,"median_ttfb_ms":statistics.median(x["ttfb_ms"] for x in current),
        "median_total_ms":statistics.median(x["total_ms"] for x in current),
        "stable_payload":len({x["payload_sha256"] for x in current})==1,
        "stable_routes":len({x["route_count"] for x in current})==1,
    },sort_keys=True))
if len({x["payload_sha256"] for x in records if x["case"]=="anonymous"})!=1:
    raise RuntimeError("REST index payload unstable even among anonymous requests")
(OUTPUT/"report.json").write_text(json.dumps(records,indent=2))
