import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const write = vi.fn();
vi.mock("postgres", () => ({ default: vi.fn(() => write) }));

import postgres from "postgres";
import { mapHealthResponse } from "@/lib/ai/tools/health-snapshot-mapper";
import { POST } from "./route";

describe("system-health-snapshot route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", vi.fn());
    vi.stubEnv("SYSTEM_HEALTH_SNAPSHOT_SHARED_SECRET", "test-secret");
    vi.stubEnv("HEALTH_SNAPSHOT_DATABASE_URL", "postgres://collector:test@localhost/wims");
    vi.stubEnv("WIMS_ENVIRONMENT", "staging");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://wims.example.test");
    write.mockResolvedValue([]);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("maps only the fixed healthy fields", () => {
    expect(mapHealthResponse(200, { status: "ok", database: "reachable", schema: "ready", message: "private" }, 31)).toEqual([
      { serviceKey: "wims_app", status: "ok", findingCode: "ready", latencyMs: 31 },
      { serviceKey: "database", status: "ok", findingCode: "ready", latencyMs: 31 },
    ]);
  });

  it("maps a missing runtime URL to an app configuration finding", () => {
    expect(mapHealthResponse(503, { status: "not_ready", database: "missing_runtime_url", details: "secret text" }, 40)).toEqual([
      { serviceKey: "wims_app", status: "degraded", findingCode: "configuration_missing", latencyMs: 40 },
    ]);
  });

  it("maps schema-incomplete database health to a fixed finding", () => {
    expect(mapHealthResponse(503, { status: "not_ready", database: "schema_incomplete", details: "secret text" }, 40)).toEqual([
      { serviceKey: "database", status: "degraded", findingCode: "schema_incomplete", latencyMs: 40 },
    ]);
  });

  it("maps unreachable database health to a fixed unavailable finding", () => {
    expect(mapHealthResponse(503, { status: "not_ready", database: "unreachable", error: "private" }, 40)).toEqual([
      { serviceKey: "database", status: "unavailable", findingCode: "dependency_unreachable", latencyMs: 40 },
    ]);
  });

  it("maps non-JSON bodies to a fixed redacted app failure", () => {
    expect(mapHealthResponse(503, null, 100)).toEqual([
      { serviceKey: "wims_app", status: "unavailable", findingCode: "check_failed", latencyMs: 100 },
    ]);
  });

  it("rejects missing or incorrect shared-secret authentication", async () => {
    const response = await POST(new Request("https://wims.example.test/api/internal/system-health-snapshot", { method: "POST" }));
    expect(response.status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
    expect(postgres).not.toHaveBeenCalled();
  });

  it("checks only the fixed HTTPS health endpoint and writes fixed fields", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "ok", database: "reachable", schema: "ready" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    })));
    const response = await POST(new Request("https://wims.example.test/api/internal/system-health-snapshot", {
      method: "POST",
      headers: { "x-system-health-snapshot-secret": "test-secret" },
      body: JSON.stringify({ environment: "production", status: "unavailable" }),
    }));
    expect(response.status).toBe(200);
    expect(fetch).toHaveBeenCalledWith(new URL("/api/health", "https://wims.example.test"), expect.objectContaining({ method: "GET", redirect: "error" }));
    expect(postgres).toHaveBeenCalledWith("postgres://collector:test@localhost/wims", expect.any(Object));
    expect(write).toHaveBeenCalledTimes(2);
    const writes = vi.mocked(write).mock.calls.map(([strings, ...values]) => ({ strings: Array.from(strings as TemplateStringsArray).join("?"), values }));
    expect(writes[0]?.strings).toContain("health_internal.record_system_health_snapshot");
    expect(writes[0]?.values).toEqual(["wims_app", "staging", "ok", "ready", expect.any(Number)]);
    expect(JSON.stringify(writes)).not.toContain("private");
  });

  it("fails closed for an invalid environment", async () => {
    vi.stubEnv("WIMS_ENVIRONMENT", "production;select");
    const response = await POST(new Request("https://wims.example.test/api/internal/system-health-snapshot", {
      method: "POST",
      headers: { "x-system-health-snapshot-secret": "test-secret" },
    }));
    expect(response.status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });
});
