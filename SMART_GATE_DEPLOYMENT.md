# Smart Gate deployment notes

## Project mapping

AlpasFarm is a React 18, TypeScript, and Vite single-page app hosted on Vercel. It uses Supabase Auth and PostgreSQL. The existing `animals` records use `id`, `user_id`, `tag_id`, `name`, `species`, `photo_url`, and `archived`. Animal sales archive the sold animal, so archived animals are excluded from a new gate session. Existing QR cards encode `{ type: "alpasfarm_animal", animalId, farmId }`; the scanner also accepts the existing public animal URL and raw tag formats.

The Smart Gate is available at `/livestock-monitoring` to the existing farm roles. It adds two additive Supabase migrations and does not alter or replace the animal table, authentication flow, or stored animal records.

## Gate flow and identity boundary

- The camera scans the existing QR format and verifies the animal against the signed-in farm and the session's expected herd through an authenticated Supabase RPC.
- The camera sends a resized JPEG frame about once per second to the same-origin `/api/gate/detect` route. That route checks the Supabase access token, then forwards the image to FastAPI using the server-only `ML_API_SECRET`. Neither the key nor the weights enter the browser bundle.
- FastAPI loads the configured private YOLO weights only if their metadata contains exactly `goat` and `sheep`. There is no ONNX, MobileNet, random-weight, or simulated fallback in the gate flow.
- YOLO reports species and bounding boxes. Short-lived tracker IDs follow animals within the camera view. A configurable line and entry direction determine entry or exit from the observed crossing; the caretaker sets that direction before monitoring starts.
- Anonymous camera crossings and fresh live tracks are stored separately from animal identity. Temporary track IDs are never animal foreign keys. Live track rows are refreshed periodically, are shown only while their heartbeat is recent, and are cleared when monitoring ends or the camera stops.
- The QR scan identifies the individual animal. A saved animal movement requires one visible track, matching species, a verified farm QR, an observed line crossing for that same track, and caretaker confirmation. A QR scan alone does not add a crossing or an animal.
- Identified movement writes use an authenticated RPC, a short-lived one-use QR verification, farm/session/species checks, and a 20-second same-animal/same-direction duplicate window. Entry and exit totals update only after persistence succeeds. A later verified entry resolves an earlier unaccounted alert for that same animal.
- Sessions snapshot the active herd and use a selected reconciliation window. The database summary computes confirmed identities, current inside animals, and unaccounted IDs from the full event history; the page's recent-event list is only a display list.
- Finishing reconciliation creates “Needs verification” alerts for active expected animals not currently verified inside. Sold, deceased, transferred, and archived animals are excluded. This is not a permanent lost-animal status. Caretakers can acknowledge or resolve alerts, and a later verified entry resolves active unaccounted alerts automatically.
- Dashboard, reports, animal profiles, and the AI Farm Assistant read the same farm-scoped saved sessions, crossings, verified movements, and alerts. The dashboard's live count uses recent database heartbeats; it does not infer an animal identity from a temporary track.
- Sound is muted by default. A user can unmute it or test it after interacting with the page. One short tone plays for a new active alert; visual alerts remain available while muted.

## Existing model artifact

The original weight file was found in the adjacent main checkout on this machine:

`C:\Users\asiva\Downloads\capstone-master\capstone-master\ml-server\models\best.pt`

Its checkpoint metadata identifies `yolo11n.yaml`, the classes `goat` and `sheep`, and the `AlpasFarm_GoatSheep_V1` training run. An exact SHA-256-matched copy is now at `ml-server/models/best.pt` in this checkout; `.pt` files are ignored by Git, so the weights remain a local private artifact. Keep this exact file private; do not retrain it or commit it. The FastAPI service uses this path by default, or `YOLO_SPECIES_MODEL_PATH` can point to a secure mounted path. The service fails closed if the file is absent or reports different classes.

Real inference was verified locally through the FastAPI detection endpoint using the original weights and the checked-in goat/sheep side-view images. The health endpoint returned `ready` with exactly `goat` and `sheep`; the goat image returned one goat at 0.837852 confidence, and the sheep image returned one sheep at 0.939009 confidence. The same endpoint returned 401 without its API key and 422 for corrupt image bytes. These are real model outputs on project sample images, not detector stubs; field-camera accuracy still needs to be checked on the farm camera.

## Supabase migrations

The initial Smart Gate schema and first hardening migration were applied in the Supabase SQL Editor on 2026-10-03 and verified against the existing AlpasFarm project:

1. `supabase/migrations/20261002153000_create_smart_gate_monitoring.sql`
2. `supabase/migrations/20261003000001_harden_smart_gate_summary.sql`

They create the gate devices, sessions, events, one-use QR verifications, and alerts; enable owner-scoped RLS; and expose authenticated RPCs for writes, reconciliation, and session summaries. The five initial gate tables and authenticated session RPCs were verified after application. The newest migration below is a required deployment step and has not been verified against the production database from this workspace:

3. `supabase/migrations/20261003000002_camera_gate_tracking_history.sql`

It adds gate line configuration, camera crossing history, short-lived live-track rows, movement observations, animal last-seen timestamps, farm-owner read policies, and secured write RPCs. Apply it before deploying this version of the frontend; older production builds will not have the required tables and functions.

## Environment variables

| Where | Variable | Purpose |
|---|---|---|
| Vercel frontend | `VITE_SUPABASE_URL` | Existing Supabase project URL |
| Vercel frontend | `VITE_SUPABASE_ANON_KEY` | Existing public Supabase anon key |
| Vercel server only | `ML_BACKEND_URL` | Base URL of the private FastAPI host |
| Vercel server only | `ML_API_SECRET` | Shared server-to-server secret; must equal `SPECIES_API_KEY` on FastAPI |
| Vercel server only | `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Supabase values used to verify access tokens; `VITE_*` values are accepted as fallbacks |
| Vercel server only | `SUPABASE_SERVICE_ROLE_KEY` | Optional existing server credential; keep it server-only and never use a `VITE_` prefix |
| Vercel server only | `GROQ_API_KEY` | Required by the existing `/api/ai/chat` route; the current production deployment logs show it is missing |
| Vercel server only | `ALLOWED_FRONTEND_ORIGINS` | Comma-separated exact browser origins |
| Vercel server only | `ML_MAX_IMAGE_BYTES` | Optional upload cap; defaults to 10 MiB |
| Python host | `SPECIES_API_KEY` | The same private value configured as `ML_API_SECRET` on Vercel |
| Python host | `YOLO_SPECIES_MODEL_PATH` | Private mounted path to the original `best.pt` |
| Python host | `YOLO_MODEL_VERSION` | Optional display label |
| Python host | `ALLOWED_ORIGINS` | Comma-separated exact frontend origins; no wildcard |
| Python host | `MAX_IMAGE_BYTES`, `MAX_IMAGE_PIXELS` | Optional upload and image-dimension limits |
| Python host | `YOLO_CONFIDENCE_THRESHOLD` | Optional confidence threshold; defaults to 0.25 |

Never put `ML_API_SECRET`, `SPECIES_API_KEY`, or `SUPABASE_SERVICE_ROLE_KEY` in a `VITE_*` variable. The browser calls only the authenticated Vercel proxy.

## Local run

For the FastAPI service, use Python 3.10 or later and install `ml-server/requirements.txt`. Configure a unique local `SPECIES_API_KEY`, set `YOLO_SPECIES_MODEL_PATH` to the existing file above, and run the service from `ml-server`:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

For the Vite development server, put local-only values in the ignored `.env.local`: the existing Supabase URL and anon key, `ML_BACKEND_URL=http://127.0.0.1:8000`, the matching `ML_API_SECRET`, and `ALLOWED_FRONTEND_ORIGINS=http://localhost:5173`. The development API handler reads the private values server-side. Restart Vite after changing them.

## Deploy

1. For the full Hostinger VPS deployment (frontend, existing API routes, and private ML backend), follow [HOSTINGER_DEPLOYMENT.md](HOSTINGER_DEPLOYMENT.md). Keep `best.pt` private and supply the same `ML_API_SECRET` through the Hostinger Compose environment.
2. Apply and verify all three Smart Gate migrations on the target Supabase project. The third migration is required by this workspace and is not yet confirmed in production.
3. Set the Vercel frontend variables and the private detector-host variables below. The model backend must be deployed to an HTTPS host that contains the private weights; the repository ignores the model file, so a Git deployment alone does not include it.
4. Sign in with a farm account, start a short session, verify a registered QR, confirm a test movement, and finish reconciliation after the selected window.

The `alpasfarm` Vercel project is connected to the `Aberte-m4rlon/ALPASFARM` GitHub repository and deploys `main`. The last recorded production deployment is from commit `0c59176` and does not include this workspace's changes. The production AI route was reported without `GROQ_API_KEY`; recheck it in Vercel before deployment. Production Smart Gate use also requires the third Supabase migration and an HTTPS-hosted model backend with the private weights.

## Current external access status

The ignored `.env.local` is for development only and points the server-side detector proxy at a loopback service. Production must use an HTTPS `ML_BACKEND_URL`; the Smart Gate API rejects loopback detector URLs in production. This workspace has not deployed code or changed Vercel environment settings. Keep `ML_API_SECRET`, `SPECIES_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `GROQ_API_KEY` server-only; never copy them into a `VITE_*` setting. The live application URL was not fetched from this session, so deployment metadata and runtime logs are the available production evidence.

## Verification

The current gate-domain suite contains 15 focused identity, tracking, crossing, movement-observation, debounce, and five-animal return/re-scan tests. The Python unit suite passed 15 tests, with one legacy API-key test skipped because its optional `API_KEY` was not configured; Python syntax compilation passed. The current goat and sheep sample images previously produced their matching classes using the original private `best.pt`. TypeScript checks passed and a production Vite bundle was generated. Supabase authorization, the new live-track/crossing RPCs, and the end-to-end camera workflow still require the newest migration applied to an accessible test project; they were not exercised against a database from this workspace.
