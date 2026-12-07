# Checkpoint — Three legal Pages + Visual Builder production (2026-12-07)

Project: aquathanhxuan.com  
Frontend: https://aquathanhxuan.io.vn  
WordPress: https://admin.aquathanhxuan.io.vn  
Astro: ngocnhanvo/aquathanhxuan-astro@master `2218e9795f15a3aaf7ba99ba463f190b5920b84f`  
PHP: ngocnhanvo/aquathanhxuan-php@master `e9caba0e32a41ff4c550c82a342675a052ba8925`  
Actions: ngocnhanvo/aquathanhxuan-actions@main  
Code mode: auto-build  
Source gateway: bypass

## Objective
Create the three legal-information Pages requested by the owner and make their content compatible with ESC Visual Builder, including native ESC Table source binding, page chrome labels, production rendering, and reversible Save/readback QA.

## WordPress Pages / native ESC Tables
| Page | Page ID | ACF key | Native ESC Table | Items | Public route |
|---|---:|---|---|---:|---|
| Chính sách bảo mật | 83992 | privacy | support_privacy | 27 | /privacy |
| Thỏa thuận sử dụng | 83997 | terms | support_terms | 27 | /terms |
| Chính sách bảo vệ dữ liệu cá nhân | 84000 | protectpolicy | support_protectpolicy | 28 | /protectpolicy |

CMS writer run: https://github.com/ngocnhanvo/aquathanhxuan-actions/actions/runs/47860786013 — SUCCESS.  
Writer readback: 3 Pages published, 3 ESC Tables present, no temporary record, cleanup_remaining=0.

## Frontend / Builder support
- Astro commit `be05daf46026d3e120b3c01c8a8f1a651e6acab3`: adds the three Support_* TablePress render adapters and SupportPage key→table mappings.
- PHP commit `e9caba0e32a41ff4c550c82a342675a052ba8925`: keeps the sanitized editable-rules snapshot so late text-editor modules do not miss the one-time capability event.
- Astro commit `2218e9795f15a3aaf7ba99ba463f190b5920b84f`: queues and replays the first activation that occurs during Builder boot instead of silently dropping it.
- Visual Builder source contract run: https://github.com/ngocnhanvo/aquathanhxuan-actions/actions/runs/47870630296 — SUCCESS.

## Production build / deploy
- PHP production release: https://github.com/ngocnhanvo/aquathanhxuan-actions/actions/runs/47867513505 — SUCCESS; exact PHP source `e9caba0e32a41ff4c550c82a342675a052ba8925`, SHA256-verified install, no Astro build.
- Production build wrapper: https://github.com/ngocnhanvo/aquathanhxuan-actions/actions/runs/47870895635 — SUCCESS.
- Production deploy: https://github.com/ngocnhanvo/aquathanhxuan-actions/actions/runs/47871081379 — SUCCESS.
- Exact deployed Astro source verified by final legal QA: `2218e9795f15a3aaf7ba99ba463f190b5920b84f`.

## Final independent production QA
Run: https://github.com/ngocnhanvo/aquathanhxuan-actions/actions/runs/47871380541 — SUCCESS.  
Artifact: `aqua-legal-pages-production-qa` (artifact ID `16082803639`).

Verified for all three Pages:
- HTTP/public rendering on desktop and mobile.
- No horizontal overflow / pageerror in the legal QA suite.
- Correct native ESC Table source and physical row/field selection.
- Row 0 title source selected as `0:title`.
- Detached shell label selected as the correct physical description cell:
  - privacy: `26:description`
  - terms: `26:description`
  - protectpolicy: `27:description`
- Controlled Visual Builder Save → WordPress/TablePress REST readback → Builder reload → restore passed.
- `changed=3`, `restored=3`, `temporary_created=0`, `cleanup_remaining=0`.

## Final status
DONE — all three legal Pages exist in WordPress, render in production, and the promised Visual Builder editability path has been verified end-to-end without leaving QA data behind.
