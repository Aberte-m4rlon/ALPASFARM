import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function localApiPlugin() {
  return {
    name: 'local-api-handler',
    configureServer(server: any) {
      const localEnv = loadEnv(server.config.mode, process.cwd(), '');
      for (const name of [
        'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY',
        'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY',
        'ML_BACKEND_URL', 'ML_API_SECRET', 'ML_MAX_IMAGE_BYTES',
        'ALLOWED_FRONTEND_ORIGINS',
      ]) {
        if (!process.env[name] && localEnv[name]) process.env[name] = localEnv[name];
      }
      server.middlewares.use(async (req: any, res: any, next: any) => {
        const isGateDetector = req.url?.split('?')[0] === '/api/gate/detect';
        if (
          req.url &&
          (isGateDetector ||
            req.url.startsWith('/api/auth/sms') ||
            req.url.startsWith('/api/public-animal'))
        ) {
          try {
            let modulePath = '/api/auth/sms.ts';
            if (isGateDetector) {
              modulePath = '/api/gate/detect.ts';
            } else if (req.url.startsWith('/api/auth/sms')) {
              modulePath = '/api/auth/sms.ts';
            }
            if (req.url.startsWith('/api/public-animal')) {
              modulePath = '/api/public-animal.ts';
            }
            const { default: handler } = await server.ssrLoadModule(modulePath);
            const queryString = req.url?.split('?')[1] ?? '';
            req.query = Object.fromEntries(new URLSearchParams(queryString).entries());
            const vercelRes = {
              statusCode: 200,
              status(code: number) {
                res.statusCode = code;
                this.statusCode = code;
                return this;
              },
              setHeader(name: string, value: string) {
                res.setHeader(name, value);
                return this;
              },
              json(obj: any) {
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(obj));
                return this;
              },
              end() {
                res.end();
                return this;
              },
            };
            if (isGateDetector) {
              req.body = undefined;
              await handler(req, vercelRes);
              return;
            }

            let body = '';
            req.on('data', (chunk: any) => { body += chunk.toString(); });
            req.on('end', async () => {
              try {
                req.body = body ? JSON.parse(body) : {};
              } catch {
                req.body = {};
              }
              await handler(req, vercelRes);
            });
            return;
          } catch (err: any) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err?.message || 'Local API Error' }));
            return;
          }
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localApiPlugin()],
  optimizeDeps: {
    exclude: ['@electric-sql/pglite'],
  },
  build: {
    chunkSizeWarningLimit: 4000,
  },
});
