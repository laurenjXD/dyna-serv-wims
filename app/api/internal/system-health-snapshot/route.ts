import { timingSafeEqual } from "node:crypto";
import postgres, { type Sql } from "postgres";
import { mapHealthResponse } from "@/lib/ai/tools/health-snapshot-mapper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADER = "x-system-health-snapshot-secret";
const ENVIRONMENTS = new Set(["development", "preview", "staging", "production"]);
const HEALTH_PATH = "/api/health";

function equalSecret(expected: string | undefined, provided: string | null): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

let healthDb: Sql | undefined;
function getHealthDb(): Sql | null {
  const url = process.env.HEALTH_SNAPSHOT_DATABASE_URL;
  if (!url) return null;
  if (!healthDb) healthDb = postgres(url, { max: 1, idle_timeout: 5, connect_timeout: 5 });
  return healthDb;
}

export async function POST(request: Request): Promise<Response> {
  if (!equalSecret(process.env.SYSTEM_HEALTH_SNAPSHOT_SHARED_SECRET, request.headers.get(HEADER))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const environment = process.env.WIMS_ENVIRONMENT;
  if (!environment || !ENVIRONMENTS.has(environment)) return Response.json({ recorded: false, reason: "environment_unavailable" }, { status: 503 });

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? process.env.NEXT_PUBLIC_APP_URL;
  if (!baseUrl) return Response.json({ recorded: false, reason: "health_url_unavailable" }, { status: 503 });
  let target: URL;
  try {
    target = new URL(HEALTH_PATH, baseUrl);
  } catch {
    return Response.json({ recorded: false, reason: "health_url_unavailable" }, { status: 503 });
  }
  if (target.protocol !== "https:" || target.pathname !== HEALTH_PATH || target.search || target.hash) {
    return Response.json({ recorded: false, reason: "health_url_invalid" }, { status: 503 });
  }

  let response: Response;
  const startedAt = Date.now();
  try {
    response = await fetch(target, { method: "GET", redirect: "error", signal: AbortSignal.timeout(5_000), headers: { accept: "application/json" } });
  } catch {
    return Response.json({ recorded: false, reason: "health_check_unavailable" }, { status: 503 });
  }
  let body: unknown = null;
  try { body = await response.json(); } catch { /* Body is discarded; never log it. */ }
  const snapshots = mapHealthResponse(response.status, body, Date.now() - startedAt);
  const client = getHealthDb();
  if (!client) return Response.json({ recorded: false, reason: "collector_unavailable" }, { status: 503 });
  try {
    for (const snapshot of snapshots) {
      await client`select health_internal.record_system_health_snapshot(
        ${snapshot.serviceKey}, ${environment}, ${snapshot.status}, ${snapshot.findingCode}, ${snapshot.latencyMs}
      )`;
    }
    return Response.json({ recorded: true, count: snapshots.length });
  } catch {
    console.error("[system-health-snapshot] collector write failed");
    return Response.json({ recorded: false, reason: "collector_write_failed" }, { status: 503 });
  }
}
