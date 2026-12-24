// Throwaway local backend for the live draft-map workbench.
// Stateless evaluate endpoint over local MiniLM embeddings and 49 shallow heads;
// the browser owns the trigger lifecycle.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createWorkbenchBackend } from "./workbench-backend.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const HTML_PATH = join(HERE, "logic-demo.html");
export const DEFAULT_PORT = 4317;
export const DEFAULT_HOST = "127.0.0.1";
const MAX_BODY_BYTES = 200_000;
const MAX_DRAFT_CHARS = 100_000;

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error("request body too large");
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  if (!chunks.length) {
    const error = new Error("request body is required");
    error.status = 400;
    throw error;
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("request body must be valid JSON");
    error.status = 400;
    throw error;
  }
}

export function createWorkbenchServer({
  backend, engine, modelPath, policy, port = DEFAULT_PORT, host = DEFAULT_HOST, info: infoOverride,
} = {}) {
  const activeBackend = backend ?? (engine
    ? {
        info: {
          ok: true,
          backend: "injected-engine",
          contract: "injected-engine",
          lifecycle: "client-owned",
          ...(infoOverride ?? {}),
        },
        analyzeDraft: (text) => engine.analyzeDraft(text),
        dispose: () => engine.dispose?.(),
      }
    : createWorkbenchBackend({ modelPath, policy }));
  const health = { ...activeBackend.info };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    try {
      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/logic-demo.html")) {
        const html = readFileSync(HTML_PATH);
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Length": html.length,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        });
        res.end(html);
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/health") {
        sendJson(res, 200, health);
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/evaluate") {
        let body;
        try {
          body = await readJsonBody(req);
        } catch (error) {
          sendJson(res, error.status ?? 400, { error: "bad_request", message: error.message });
          return;
        }
        const text = body?.text;
        if (typeof text !== "string" || !text.trim()) {
          sendJson(res, 400, { error: "bad_request", message: "text must be a non-empty string" });
          return;
        }
        if (text.length > MAX_DRAFT_CHARS) {
          sendJson(res, 413, { error: "bad_request", message: `draft text exceeds ${MAX_DRAFT_CHARS} characters` });
          return;
        }
        try {
          const map = await activeBackend.analyzeDraft(text);
          sendJson(res, 200, map);
        } catch (error) {
          sendJson(res, 502, { error: "evaluation_failed", message: String(error?.message ?? "evaluation failed") });
        }
        return;
      }
      if (url.pathname === "/" || url.pathname === "/logic-demo.html" || url.pathname === "/api/health" || url.pathname === "/api/evaluate") {
        sendJson(res, 405, { error: "method_not_allowed" });
        return;
      }
      sendJson(res, 404, { error: "not_found" });
    } catch (error) {
      if (!res.headersSent) sendJson(res, 500, { error: "server_error", message: String(error?.message ?? "server error") });
      else res.end();
    }
  });

  return {
    server,
    backend: activeBackend,
    engine: activeBackend.engine ?? engine ?? null,
    health,
    listen() {
      return new Promise((resolveListen, rejectListen) => {
        server.once("error", rejectListen);
        server.listen(port, host, () => {
          server.off("error", rejectListen);
          resolveListen({ port: server.address().port, host });
        });
      });
    },
    close() {
      return new Promise((resolveClose) => {
        const done = async () => {
          try {
            await activeBackend.dispose?.();
          } finally {
            resolveClose();
          }
        };
        if (!server.listening) {
          done();
          return;
        }
        server.close(() => { done(); });
      });
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`invalid PORT ${process.env.PORT}`);
  let app;
  try {
    app = createWorkbenchServer({ port });
  } catch (error) {
    console.error(`Workbench failed to start: ${error.message}`);
    process.exit(1);
  }
  const address = await app.listen();
  console.log(`Draft-map workbench listening on http://${address.host}:${address.port}`);
  console.log(`Backend: local MiniLM embedding + 49 shallow heads; contract: ${app.health.contract}; lifecycle: ${app.health.lifecycle}`);
  const shutdown = async () => {
    await app.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
