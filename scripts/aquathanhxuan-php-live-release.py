#!/usr/bin/env python3
"""Install AQUATHANHXUAN's signed PHP release file allowlist via verified FTPS.

One-shot release: input is checked-out aquathanhxuan-php/master, target is the validated
AQUATHANHXUAN WordPress docroot. STOR temporary + verified readback; old files are renamed
to rollback backups before atomic activation. Never touch Astro/frontend root.
"""
from __future__ import annotations
import ftplib
import hashlib
import io
import json
import os
from pathlib import Path
import re
import secrets
import ssl
from urllib.parse import urlsplit

SOURCE = Path("source-php")
FILES = (
    "wp-content/mu-plugins/aqua-ai-key-vault.php",
    "wp-content/mu-plugins/aqua-ai-llm-manager.php",
    "wp-content/mu-plugins/aqua-ai-admin-runtime.php",
    "wp-content/mu-plugins/esc-ai-connector.php",
    "wp-content/mu-plugins/esc-ai-admin-agent.php",
    "wp-content/mu-plugins/aqua-ai-menu-compat.php",
    "wp-content/mu-plugins/esc-agent-admin-history.php",
    "wp-content/mu-plugins/esc-agent/src/Core/LlmProviderConfig.php",
    "wp-content/mu-plugins/esc-agent/src/Core/OpenAICompatibleProviderClient.php",
    "aquathanhxuan-image-delta.php",
    "wp-content/plugins/github-trigger/aqua-build-queue.php",
    "wp-content/plugins/github-trigger/aqua-live-products.php",
    "wp-content/plugins/github-trigger/aqua-live-scope.php",
    "wp-content/plugins/github-trigger/aqua-live-publish.php",
    "wp-content/plugins/github-trigger/aqua-live-read-model.php",
    "wp-content/plugins/github-trigger/aqua-live-setting.php",
    "wp-content/plugins/github-trigger/aqua-live-spool.php",
    "wp-content/plugins/github-trigger/aqua-live-fence.php",
    "wp-content/plugins/github-trigger/aqua-live-worker.php",
    "wp-content/plugins/github-trigger/aqua-live-admin-status.php",
    "wp-content/plugins/github-trigger/aqua-live-admin-status.js",
    "aquathanhxuan-unzip.php",
    "aquathanhxuan-unzip-v2.ready",
    "wp-content/mu-plugins/esc-github-trigger-config.php",
    "wp-content/mu-plugins/esc-multilingual-admin.php",
    "wp-content/mu-plugins/esc-visual-builder-page-shortcut.php",
    "wp-content/mu-plugins/esc-seo-files.php",
    "wp-content/mu-plugins/esc-aqua-cart-promotion.php",
    "wp-content/mu-plugins/disable-plugins-for-api.php",
    "wp-content/mu-plugins/esc-product-preview-snapshot.php",
    "wp-content/mu-plugins/aqua-rest-root-index-cache.php",
    # Storefront agent prompts and product/company/contact skills (same signed FTPS rollback).
    "wp-content/mu-plugins/esc-agent/src/Core/AquaAgentSettings.php",
    "wp-content/mu-plugins/esc-agent/src/Core/ConversationAudit.php",
    "wp-content/mu-plugins/esc-agent/src/Core/Planner.php",
    "wp-content/mu-plugins/esc-agent/src/Core/KnowledgeAwarePlanner.php",
    "wp-content/mu-plugins/esc-agent/src/Core/Agent.php",
    "wp-content/mu-plugins/esc-agent/src/Core/TelemetryPlanner.php",
    "wp-content/mu-plugins/esc-agent/src/Core/Context.php",
    "wp-content/mu-plugins/aqua-agent-public-settings.php",
    "wp-content/mu-plugins/aqua-agent-conversations.php",
    "wp-content/mu-plugins/esc-agent.php",
    "wp-content/mu-plugins/esc-agent/src/Core/ConversationMemory.php",
    "wp-content/mu-plugins/esc-agent/src/Core/RagIndex.php",
    "wp-content/mu-plugins/esc-zz-agent-rag.php",
    "wp-content/mu-plugins/esc-agent/src/Core/AgentSynthesisPrompt.php",
    "wp-content/mu-plugins/esc-agent/src/Skills/CompanySkill.php",
    "wp-content/mu-plugins/esc-agent/src/Skills/ProductSkill.php",
    "wp-content/mu-plugins/esc-agent/src/Skills/ProductDetailSkill.php",
    "wp-content/mu-plugins/esc-agent/src/Skills/PromotionSkill.php",
    "wp-content/mu-plugins/esc-agent/src/Skills/ProductMaterialSkill.php",    "wp-content/mu-plugins/esc-agent/src/Skills/PaymentSkill.php",
    "wp-content/mu-plugins/esc-agent/src/Skills/ContactSkill.php",
    "wp-content/themes/vibe-code-theme/inc/cart/cart_endpoint.php",
    "wp-content/themes/vibe-code-theme/inc/checkout/checkout_endpoint.php",
    "wp-content/themes/vibe-code-theme/inc/checkout/index.php",
    "wp-content/themes/vibe-code-theme/inc/user/login.php",
    "wp-content/themes/vibe-code-theme/inc/user/lostpass.php",
    "wp-content/plugins/github-trigger/vcs-hook.php",
    "wp-content/plugins/github-trigger/vcs-build-trigger.php",
    "wp-content/plugins/github-trigger/products/endpoint.php",
    "wp-content/plugins/github-trigger/product-categories/endpoint.php",
    "wp-content/plugins/github-trigger/pages/endpoint.php",
    "wp-content/plugins/github-trigger/redirects/endpoint.php",
    "wp-content/plugins/github-trigger/vcs-build-trigger.js",
    "wp-content/themes/vibe-code-theme/inc/products/product_endpoint.php",
    "wp-content/plugins/esc-visual-builder/includes/section-visibility.php",
    "wp-content/themes/vibe-code-theme/inc/tablepress/endpoint.php",
    "wp-content/plugins/esc-visual-builder/esc-visual-builder.php",
    "wp-content/plugins/esc-visual-builder/includes/site-config.php",
    "wp-content/plugins/esc-visual-builder/includes/change-index.php",
    "wp-content/plugins/esc-visual-builder/includes/text-editor.php",
    "wp-content/plugins/esc-visual-builder/includes/text-editor-ui.php",
    "wp-content/plugins/esc-visual-builder/includes/image-editor-ui.php",
    "wp-content/plugins/esc-visual-builder/includes/shared-menu-ui.php",
    "wp-content/plugins/esc-visual-builder/includes/shared-footer.php",
    "wp-content/plugins/esc-visual-builder/includes/shared-footer-ui.php",
    "wp-content/plugins/esc-visual-builder/includes/item-manager.php",
    "wp-content/plugins/esc-visual-builder/includes/item-section-ui.php",
    "wp-content/mu-plugins/aqua-live-admin-loader.php",
)
# An explicit, exact request may narrow the verified signed release scope.
# It cannot grant access to any path outside this static allowlist.
scope = os.environ.get("AQUA_RELEASE_FILES", "").strip()
if scope:
    requested = json.loads(scope)
    if (not isinstance(requested, list) or not requested or len(requested) > len(FILES)
            or any(not isinstance(name, str) or name not in FILES for name in requested)
            or len(requested) != len(set(requested))):
        raise RuntimeError("Invalid explicit Aqua PHP file scope")
    DEPLOY_FILES = tuple(name for name in FILES if name in requested)
else:
    DEPLOY_FILES = FILES
raw = os.environ.get("FTP_SERVER", "").strip()
if "://" not in raw:
    raw = "ftp://" + raw
u = urlsplit(raw)
assert u.hostname and u.scheme in ("ftp", "ftps") and u.port in (None,21)
assert not u.username and not u.password and not u.path.strip("/")
assert os.environ.get("FTP_USERNAME") and os.environ.get("FTP_PASSWORD")
env = os.environ.get("ENV_FILE", "")
vals = {}
for line in env.splitlines():
    line = line.strip()
    if line.startswith("export "):
        line=line[7:].strip()
    if line.startswith("WC_URL="):
        vals["WC_URL"]=line.split("=",1)[1].strip().strip("'\"")
base=urlsplit(vals.get("WC_URL",""))
assert base.scheme=="https" and base.hostname and base.port in (None,443) and base.path in ("","/")
assert not base.query and not base.fragment and not base.username and not base.password
root=f"/domains/{base.hostname}/public_html"
for name in FILES:
    assert (SOURCE/name).is_file() and (SOURCE/name).stat().st_size>0, name
assert (SOURCE/"aquathanhxuan-unzip-v2.ready").read_text().strip()=="AQUATHANHXUAN_ASTRO_UNZIP_PROTOCOL=2"
trigger_php = (SOURCE / "wp-content/plugins/github-trigger/vcs-build-trigger.php").read_text()
assert "VCS_GH_REPO" in trigger_php
assert "nghiencuukhoahoc-actions" not in trigger_php

ftp=ftplib.FTP_TLS(context=ssl.create_default_context(), timeout=25)
id=secrets.token_hex(8)
processed=[]
def in_dir(directory):
    ftp.cwd(directory)
    actual=ftp.pwd().rstrip("/")
    if actual!=directory.rstrip("/"):
        raise RuntimeError("Remote folder mismatch (abort without write)")
def exists(name):
    ftp.voidcmd("TYPE I")
    try:
        ftp.size(name)
        return True
    except ftplib.error_perm as e:
        if str(e).startswith("550"):
            return False
        raise
def remote_hash(name):
    target=io.BytesIO()
    ftp.retrbinary("RETR "+name,target.write)
    return hashlib.sha256(target.getvalue()).hexdigest()
def delete_if_exists(name):
    if exists(name):
        ftp.delete(name)

try:
    ftp.connect(u.hostname,u.port or 21)
    ftp.auth()
    ftp.login(os.environ["FTP_USERNAME"], os.environ["FTP_PASSWORD"])
    ftp.prot_p()
    in_dir(root)
    for required in ("wp-load.php","wp-admin","wp-content"):
        # wp-load.php must be readable, WordPress dirs navigable.
        if required.endswith(".php"):
            assert exists(required), "AQUATHANHXUAN WordPress root not recognized"
        else:
            in_dir(root+"/"+required)
            in_dir(root)
    print("AQUATHANHXUAN_PHP_RELEASE tls=PASS identity=PASS wp_docroot=PASS")

    for rel in DEPLOY_FILES:
        directory=root+"/"+str(Path(rel).parent).replace("\\","/")
        if directory.endswith("/."):directory=root
        in_dir(directory)
        name=Path(rel).name
        b=(SOURCE/rel).read_bytes()
        digest=hashlib.sha256(b).hexdigest()
        if exists(name) and remote_hash(name)==digest:
            print("AQUATHANHXUAN_PHP_RELEASE unchanged="+rel)
            continue
        tmp=f".aquathanhxuan-release-{id}-{name}.tmp"
        bak=f".aquathanhxuan-release-{id}-{name}.backup"
        assert not exists(tmp) and not exists(bak), "Unexpected release tmp/backup collision"
        entry={"dir":directory,"name":name,"tmp":tmp,"bak":bak,"was_there":False,"activated":False}
        processed.append(entry)
        ftp.storbinary("STOR "+tmp,io.BytesIO(b))
        assert remote_hash(tmp)==digest, "FTP temporary readback differs"
        entry["was_there"]=exists(name)
        if entry["was_there"]:
            ftp.rename(name,bak)
        ftp.rename(tmp,name)
        entry["activated"]=True
        assert remote_hash(name)==digest, "FTP activation hash mismatch"
        print("AQUATHANHXUAN_PHP_RELEASE installed="+rel+" sha256_verified=PASS")
    # Only after ALL activated and verified, remove rollback backups.
    for ent in processed:
        in_dir(ent["dir"])
        if ent["was_there"]:
            ftp.delete(ent["bak"])
    print("AQUATHANHXUAN_PHP_RELEASE completed=PASS files_checked="+str(len(DEPLOY_FILES)))
    print("AQUATHANHXUAN_PHP_RELEASE no_astro_build=PASS")
except BaseException as err:
    print("AQUATHANHXUAN_PHP_RELEASE FAILED; restoring previous PHP files where possible")
    rollback_ok=True
    for ent in reversed(processed):
        try:
            in_dir(ent["dir"])
            if ent["was_there"] and exists(ent["bak"]):
                delete_if_exists(ent["name"])
                ftp.rename(ent["bak"],ent["name"])
            elif ent["activated"]:
                delete_if_exists(ent["name"])
            delete_if_exists(ent["tmp"])
        except Exception:
            rollback_ok=False
    print("AQUATHANHXUAN_PHP_RELEASE rollback="+("PASS" if rollback_ok else "PARTIAL_MANUAL_REVIEW_REQUIRED"))
    print("AQUATHANHXUAN_PHP_RELEASE error_class="+type(err).__name__)
    raise SystemExit(1)
finally:
    try:ftp.quit()
    except Exception:ftp.close()

