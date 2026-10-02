# Smart Gate deployment notes

## Repository inspection

The live application is React 18, TypeScript, and Vite, hosted as a Vercel SPA. It uses Supabase Auth and the existing browser Supabase client. Animal records are read from `animals`; the app's QR payload binds `animalId` to `farmId` (`animals.id` and `animals.user_id`). Active animal filtering in the app excludes archived, sold, deceased, and transferred animals.

This checkout did not contain a tracked `supabase/migrations` directory. The Smart Gate migration is additive and creates only `gate_devices`, `gate_sessions`, `gate_events`, `gate_qr_verifications`, and `gate_alerts`, plus owner-checked RPCs. It does not rename or remove existing records.

## What is connected

- The authenticated route is `/livestock-monitoring`, linked as **Smart Gate**.
- The camera reads the existing AlpasFarm QR JSON and current animal URL/tag formats. Supabase checks ownership, active session, expected herd membership, and the registered animal before issuing a short-lived, one-use scan token.
- The currently shipped species model is `public/models/goat_sheep_yolov8n.onnx` (YOLOv8n). It detects goat/sheep classes only. It does not identify an individual animal.
- A confirmed event requires one stable detector result, matching QR animal species, an operator-selected Entry/Exit direction, and a successful server RPC.
- RPCs serialize writes per session and suppress same-animal/same-direction duplicates for 20 seconds.
- Reconciliation snapshots active expected animal IDs and creates “Needs verification” alerts for identities not verified during the session. Caretakers can acknowledge or resolve alerts.
- Sound is opt-in, browser-interaction gated, and plays one short tone per new active alert.
- The separate FastAPI species endpoint fails closed if private weights are absent. It does not pretend the missing YOLO11 `best.pt` is available and is not used by the web page today.

## Apply the database change

Before using the page, apply:

`supabase/migrations/20261002153000_create_smart_gate_monitoring.sql`

Use the Supabase SQL Editor for the same project used by AlpasFarm, or link the Supabase CLI to that project and run the migration. Check that the five tables and RPCs appear, then sign in to AlpasFarm and open Smart Gate. The tables have RLS policies scoped to `auth.uid()`; movement writes and alert changes go through authenticated RPCs.

## Vercel frontend variables

The web app needs the existing public Supabase configuration:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

These are public frontend values; never use a service-role key in Vercel's `VITE_*` variables. The existing app currently has public fallback values in `src/lib/supabase.ts`; configure the values for the intended Supabase project in Vercel Production, Preview, and Development.

For Vercel serverless API routes, set the server-only `ALLOWED_FRONTEND_ORIGINS` value to a comma-separated list of exact production and preview app origins if they differ from the built-in production/local defaults. The API responses no longer allow wildcard browser origins.

The gate's current browser ONNX detector uses the already-deployed model asset, so it needs no Groq, Gemini, or other AI API key. Do not enter private ML secrets as Vercel frontend variables.

## Optional private Python detector service

The repo does not contain the supplied Colab file:

`/content/AlpasFarm_Results/AlpasFarm_GoatSheep_V1/weights/best.pt`

Restore the original artifact into secure backend storage mounted at `ml-server/models/best.pt`, or set `YOLO_SPECIES_MODEL_PATH` on the Python host. Do not commit it. The host also needs a newly generated `SPECIES_API_KEY`, exact `ALLOWED_ORIGINS`, and Python dependencies from `ml-server/requirements.txt`. The expected values are listed with empty secret fields in `ml-server/.env.example`.

The FastAPI endpoint is `POST /api/v1/detect`; its status is `GET /api/v1/detect/health`. Its model must report exactly `goat` and `sheep`. Until the original weights are restored and the service is hosted, this optional Python endpoint correctly reports unavailable. The Vercel app continues to use the repository's existing YOLOv8n ONNX model.

## Verification boundary

The browser build and local tests still need to be run after dependency installation. No Supabase migration has been applied from this workspace, and no authenticated camera-to-database session has been exercised here. Real YOLO11 inference cannot be verified until the private `best.pt` artifact is restored.
