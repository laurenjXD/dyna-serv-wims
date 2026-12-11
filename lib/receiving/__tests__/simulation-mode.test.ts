import { describe, expect, it } from "vitest";
import { receivingSimulationMode } from "../simulation-mode";

const env = (v: Record<string, string>) => v as unknown as NodeJS.ProcessEnv;

describe("receivingSimulationMode", () => {
  it("is ignored when NODE_ENV=production", () => {
    expect(receivingSimulationMode(env({ RECEIVING_SIMULATION_MODE: "true", NODE_ENV: "production" }))).toBe(false);
  });
  it("is ignored when VERCEL_ENV=production", () => {
    expect(
      receivingSimulationMode(env({ RECEIVING_SIMULATION_MODE: "true", NODE_ENV: "development", VERCEL_ENV: "production" })),
    ).toBe(false);
  });
  it("is honoured outside production", () => {
    expect(receivingSimulationMode(env({ RECEIVING_SIMULATION_MODE: "true", NODE_ENV: "test" }))).toBe(true);
    expect(receivingSimulationMode(env({ RECEIVING_SIMULATION_MODE: "true", VERCEL_ENV: "preview" }))).toBe(true);
  });
  it("is off unless exactly 'true'", () => {
    expect(receivingSimulationMode(env({ NODE_ENV: "test" }))).toBe(false);
    expect(receivingSimulationMode(env({ RECEIVING_SIMULATION_MODE: "1", NODE_ENV: "test" }))).toBe(false);
  });
});
