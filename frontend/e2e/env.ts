import os from "node:os";
import path from "node:path";

export const E2E_PORT = Number(process.env.PITH_E2E_PORT ?? 8003);
export const E2E_HOME = process.env.PITH_E2E_HOME ?? path.join(os.tmpdir(), "pith-e2e-home");
