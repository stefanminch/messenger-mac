// Anonymous usage counter for Messenger for Mac.
// POST /v1/event {event, install_hash, app_version, os_version} -> 204.
// No secrets: the per-IP limiter hashes IPs with a random salt that is
// generated per UTC day and stored in D1; every request deletes earlier
// days' salts and counters.

const EVENTS: Record<string, true> = { app_started: true, app_active: true, install_registered: true };
const INSTALL_HASH = /^[0-9a-f]{64}$/;
const OS_VERSION = /^\d{1,2}(\.\d{1,3}){0,2}$/;
const MAX_BODY_BYTES = 512;

type EventBody = {
  event: string;
  install_hash: string;
  app_version: string;
  os_version: string;
};

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function parseBody(text: string, allowedVersions: Set<string>, userAgent: string): EventBody | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { event, install_hash, app_version, os_version } = data as Record<string, unknown>;
  if (
    typeof event !== "string" || !Object.hasOwn(EVENTS, event) ||
    typeof install_hash !== "string" || !INSTALL_HASH.test(install_hash) ||
    typeof app_version !== "string" || !allowedVersions.has(app_version) ||
    typeof os_version !== "string" || !OS_VERSION.test(os_version) ||
    userAgent !== `MessengerApp/${app_version}`
  ) {
    return null;
  }
  return { event, install_hash, app_version, os_version };
}

async function dailySalt(db: D1Database, day: string): Promise<string> {
  const [, , , select] = await db.batch<{ salt: string }>([
    db.prepare("DELETE FROM ip_daily WHERE day < ?").bind(day),
    db.prepare("DELETE FROM daily_salt WHERE day < ?").bind(day),
    db.prepare("INSERT INTO daily_salt (day, salt) VALUES (?, ?) ON CONFLICT (day) DO NOTHING").bind(day, crypto.randomUUID()),
    db.prepare("SELECT salt FROM daily_salt WHERE day = ?").bind(day),
  ]);
  const salt = select.results[0]?.salt;
  if (!salt) throw new Error("daily salt missing after insert");
  return salt;
}

async function handleEvent(request: Request, env: Env): Promise<Response> {
  const length = Number(request.headers.get("Content-Length"));
  if (!length) return new Response("Length required", { status: 411 });
  if (length > MAX_BODY_BYTES) return new Response("Payload too large", { status: 413 });

  const allowedVersions = new Set(env.ALLOWED_VERSIONS.split(",").map((v) => v.trim()));
  const body = parseBody(await request.text(), allowedVersions, request.headers.get("User-Agent") ?? "");
  if (!body) return new Response("Invalid event", { status: 400 });

  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip) return new Response("Missing client IP", { status: 400 });

  const day = new Date().toISOString().slice(0, 10);
  const ipHash = await sha256Hex((await dailySalt(env.DB, day)) + ip);
  const counter = await env.DB
    .prepare(
      "INSERT INTO ip_daily (day, ip_hash, hits) VALUES (?, ?, 1) " +
        "ON CONFLICT (day, ip_hash) DO UPDATE SET hits = hits + 1 RETURNING hits",
    )
    .bind(day, ipHash)
    .first<{ hits: number }>();
  if (!counter) throw new Error("ip_daily upsert returned no row");
  if (counter.hits > Number(env.DAILY_IP_LIMIT)) {
    return new Response("Daily limit reached", { status: 429 });
  }

  await env.DB
    .prepare("INSERT INTO events (day, event, install_hash, app_version, os_version) VALUES (?, ?, ?, ?, ?)")
    .bind(day, body.event, body.install_hash, body.app_version, body.os_version)
    .run();
  return new Response(null, { status: 204 });
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname !== "/v1/event") return new Response("Not found", { status: 404 });
    if (request.method !== "POST") {
      return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
    }
    try {
      return await handleEvent(request, env);
    } catch (err) {
      console.error(JSON.stringify({ msg: "event failed", error: String(err) }));
      return new Response("Internal error", { status: 500 });
    }
  },
} satisfies ExportedHandler<Env>;
