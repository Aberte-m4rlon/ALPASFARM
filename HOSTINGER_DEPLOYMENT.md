# ALPASFARM on Hostinger VPS

This deployment serves the Vite frontend, the existing `/api/*` handlers, and the private goat/sheep FastAPI detector from one Hostinger VPS. Docker Compose runs four private services: Caddy handles HTTPS, Nginx serves the app and forwards API requests, Node runs the existing API handlers, and FastAPI loads the private YOLO weights. Supabase remains the app's auth/database provider.

Use a Hostinger VPS with Docker support. Shared hosting does not provide the Docker daemon and persistent Python inference process needed by this setup. Hostinger's Docker VPS template includes Docker and Docker Compose; see [Hostinger's Docker VPS guide](https://www.hostinger.com/support/8306612-how-to-use-the-docker-vps-template-at-hostinger/).

## Before starting

- Point a domain or subdomain you control to the VPS IPv4 address with a DNS `A` record.
- Allow inbound TCP ports 80 and 443 in Hostinger's firewall. Caddy obtains and renews the HTTPS certificate automatically after DNS resolves to this VPS.
- In Supabase Auth URL configuration, set the new HTTPS domain as the Site URL and add it to the allowed redirect URLs so sign-in and OAuth return to Hostinger.
- Keep the original `best.pt` weights private. They are intentionally excluded from Git and Docker build context.
- Create a fresh random secret for `ML_API_SECRET`; use the same value for the Node API and the ML service through Compose.

## Configure and launch

1. Copy `deploy/hostinger/env.example` to `.env.hostinger` on the VPS. Set `ALPAS_DOMAIN`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`. Set `ML_API_SECRET` to a new long random value. Add optional server-side provider keys only if those app features are needed.
2. Make this prepared working tree available on the VPS. The current changes are local and uncommitted, so Hostinger's Git integration cannot get them from the public `main` branch yet; publish the reviewed source or upload the current project files first. Do not upload `.env.local`, `.env.hostinger`, `best.pt`, or `.venv`. Then create `ml-server/models/` and upload the original `best.pt` privately to `ml-server/models/best.pt`; do not commit it or place it in the frontend's `public` directory.
3. From the repository root, build and start the services:

   ```sh
   docker compose --env-file .env.hostinger -f compose.hostinger.yml up -d --build
   ```

4. Check that all containers are running and that the detector reports the loaded goat/sheep model:

   ```sh
   docker compose --env-file .env.hostinger -f compose.hostinger.yml ps
   docker compose --env-file .env.hostinger -f compose.hostinger.yml logs --tail=100 api ml-server caddy
   curl -i "https://your-domain.example/api/gate/detect" -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN"
   ```

   The last check must be made with an active signed-in user's access token; without one, HTTP 401 is the expected result. The authenticated health response should then show `model_loaded: true` and classes `goat` and `sheep`.

## Runtime and secrets

The frontend receives only the Supabase URL and public anon key at build time. The Node API and ML services stay on a private Compose network; ports 3000 and 8000 are not published to the internet. The `/api/gate/detect` handler verifies the caller's Supabase session before forwarding a frame with the server-only shared secret. The FastAPI endpoint also enforces the secret and validates the private model's exact goat/sheep classes.

The environment template includes optional keys used by existing routes: Groq for AI chat, Semaphore or Twilio for SMS, and Resend or SendGrid for email. Leave them empty if those integrations are not configured. `SUPABASE_SERVICE_ROLE_KEY` is optional for routes that explicitly need service-role access; never put it in a `VITE_*` variable.

To update the app after a code change, pull the desired commit on the VPS and rerun the Compose build command. To update model weights, securely replace the mounted `best.pt` and restart `ml-server`:

```sh
docker compose --env-file .env.hostinger -f compose.hostinger.yml restart ml-server
```

The detector's readiness check remains unhealthy until the model is successfully loaded. This does not establish field-camera accuracy; validate the deployed camera with real animals and lighting before relying on scans for movements.
