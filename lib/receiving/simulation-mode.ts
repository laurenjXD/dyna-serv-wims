/**
 * Test/UAT-only switch that skips the warehouse floor-network restriction.
 * It must never take effect in production: the flag is ignored whenever
 * NODE_ENV or VERCEL_ENV is "production".
 */
export function receivingSimulationMode(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV === "production" || env.VERCEL_ENV === "production") return false;
  return env.RECEIVING_SIMULATION_MODE === "true";
}
