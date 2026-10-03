import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const routeFiles = new Map([
  ['/api/ai/chat', 'ai/chat.mjs'],
  ['/api/auth/sms', 'auth/sms.mjs'],
  ['/api/gate/detect', 'gate/detect.mjs'],
  ['/api/ml/health-screening', 'ml/health-screening.mjs'],
  ['/api/notifications/dispatch', 'notifications/dispatch.mjs'],
  ['/api/notifications/test', 'notifications/test.mjs'],
  ['/api/public-animal', 'public-animal.mjs'],
]);
const MAX_JSON_BODY_BYTES = 20 * 1024 * 1024;

function sendJson(res, status, payload) {
  if (res.writableEnded) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function parseJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_JSON_BODY_BYTES) {
      const error = new Error('Request body exceeds the server limit.');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('Request body must be valid JSON.');
    error.statusCode = 400;
    throw error;
  }
}

function makeVercelResponse(res) {
  const adapter = {
    get statusCode() { return res.statusCode; },
    set statusCode(code) { res.statusCode = code; },
    get headersSent() { return res.headersSent; },
    status(code) {
      res.statusCode = code;
      return adapter;
    },
    setHeader(name, value) {
      res.setHeader(name, value);
      return adapter;
    },
    json(value) {
      sendJson(res, res.statusCode || 200, value);
      return adapter;
    },
    write(chunk) { return res.write(chunk); },
    end(chunk) {
      if (!res.writableEnded) res.end(chunk);
      return adapter;
    },
  };
  return adapter;
}

const server = createServer(async (req, res) => {
  const requestUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (requestUrl.pathname === '/healthz') {
    sendJson(res, 200, { ok: true });
    return;
  }

  const routeFile = routeFiles.get(requestUrl.pathname);
  if (!routeFile) {
    sendJson(res, 404, { error: 'API route not found.' });
    return;
  }

  try {
    req.query = Object.fromEntries(requestUrl.searchParams.entries());
    if (requestUrl.pathname !== '/api/gate/detect') req.body = await parseJsonBody(req);
    const moduleUrl = pathToFileURL(join(root, 'hostinger-api', routeFile)).href;
    const { default: handler } = await import(moduleUrl);
    if (typeof handler !== 'function') throw new Error('API handler is unavailable.');
    await handler(req, makeVercelResponse(res));
    if (!res.writableEnded && !res.headersSent) sendJson(res, 204, {});
  } catch (error) {
    if (res.headersSent) {
      res.destroy(error instanceof Error ? error : undefined);
      return;
    }
    const status = Number(error?.statusCode) || 500;
    sendJson(res, status, {
      error: status === 500 ? 'The API request could not be completed.' : error.message,
    });
  }
});

const port = Number(process.env.PORT || 3000);
server.listen(port, '0.0.0.0', () => {
  console.log(`AlpasFarm API server listening on ${port}.`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
