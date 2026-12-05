#!/usr/bin/env python3
"""NO-DEPLOY FTPS throughput benchmark for Aqua Thanh Xuan.

Uploads only randomized temporary files under the validated frontend FTP target,
compares one TLS connection with four concurrent TLS connections, then deletes
and verifies every remote benchmark file. Never renames to the production ZIP.
"""
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import ftplib
import hashlib
import os
import re
import ssl
import time
import uuid

SIZE = 2_158_234
BLOCK = 256 * 1024
TARGET_RE = re.compile(r"^/domains/[A-Za-z0-9.-]+/public_html/$")


def settings():
    host = os.environ["FTP_SERVER"].strip()
    user = os.environ["FTP_USERNAME"]
    password = os.environ["FTP_PASSWORD"]
    target = os.environ["ASTRO_FTP_TARGET"].strip()
    if not host or not user or not password or not TARGET_RE.fullmatch(target) or ".." in target:
        raise ValueError("Invalid FTPS benchmark settings")
    return host, user, password, target


def connect(host, user, password, target):
    ctx = ssl.create_default_context()
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    ftp = ftplib.FTP_TLS(context=ctx, timeout=30)
    ftp.connect(host, 21, timeout=30)
    ftp.auth()
    ftp.login(user, password)
    ftp.prot_p()
    ftp.cwd(target)
    return ftp


def payload():
    seed = hashlib.sha256(b"aquathanhxuan-ftps-parallel-benchmark-v1").digest()
    return (seed * ((SIZE // len(seed)) + 1))[:SIZE]


def upload_one(host, user, password, target, name, data):
    started = time.monotonic()
    ftp = connect(host, user, password, target)
    connected = time.monotonic()
    try:
        ftp.storbinary("STOR " + name, BytesIO(data), BLOCK)
        transferred = time.monotonic()
        remote = ftp.size(name)
        if remote != len(data):
            raise RuntimeError("Remote benchmark size mismatch")
        verified = time.monotonic()
        return {
            "name": name,
            "connect_ms": round((connected - started) * 1000),
            "transfer_ms": round((transferred - connected) * 1000),
            "verify_ms": round((verified - transferred) * 1000),
        }
    finally:
        try:
            ftp.close()
        except Exception:
            pass


def cleanup(host, user, password, target, names):
    ftp = connect(host, user, password, target)
    try:
        for name in names:
            try:
                ftp.delete(name)
            except ftplib.error_perm as exc:
                if not str(exc).startswith("550"):
                    raise
        for name in names:
            try:
                size = ftp.size(name)
            except ftplib.error_perm as exc:
                if str(exc).startswith("550"):
                    size = None
                else:
                    raise
            if size is not None:
                raise RuntimeError("Benchmark residue remains: " + name)
    finally:
        try:
            ftp.quit()
        except Exception:
            try:
                ftp.close()
            except Exception:
                pass


def main():
    host, user, password, target = settings()
    data = payload()
    token = uuid.uuid4().hex
    single_name = f".aquathanhxuan-ftps-bench-{token}-single.bin"
    chunk_names = [f".aquathanhxuan-ftps-bench-{token}-part-{i}.bin" for i in range(4)]
    all_names = [single_name] + chunk_names
    try:
        single_started = time.monotonic()
        single = upload_one(host, user, password, target, single_name, data)
        single_wall = round((time.monotonic() - single_started) * 1000)

        base = len(data) // 4
        chunks = [
            data[i * base:(i + 1) * base] if i < 3 else data[i * base:]
            for i in range(4)
        ]
        parallel_started = time.monotonic()
        with ThreadPoolExecutor(max_workers=4) as pool:
            futures = [
                pool.submit(upload_one, host, user, password, target, chunk_names[i], chunks[i])
                for i in range(4)
            ]
            parallel = [future.result() for future in futures]
        parallel_wall = round((time.monotonic() - parallel_started) * 1000)

        ratio = round(single_wall / parallel_wall, 3) if parallel_wall else 0
        print(f"AQUA_FTPS_BENCH_SINGLE bytes={len(data)} wall_ms={single_wall} "
              f"connect_ms={single['connect_ms']} transfer_ms={single['transfer_ms']} verify_ms={single['verify_ms']}")
        print(f"AQUA_FTPS_BENCH_PARALLEL4 bytes={len(data)} wall_ms={parallel_wall} ratio={ratio}")
        for i, row in enumerate(parallel):
            print(f"AQUA_FTPS_BENCH_PART index={i} bytes={len(chunks[i])} "
                  f"connect_ms={row['connect_ms']} transfer_ms={row['transfer_ms']} verify_ms={row['verify_ms']}")
        print("AQUA_FTPS_BENCH_DECISION=" + (
            "PROMISING" if parallel_wall <= single_wall * 0.75 else "NOT_WORTH_PRODUCTION_COMPLEXITY"
        ))
    finally:
        cleanup(host, user, password, target, all_names)
        print("AQUA_FTPS_BENCH_CLEANUP=PASS residue=0")


if __name__ == "__main__":
    main()
