import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Imported first by missions.test.ts so WHILO_DATA_DIR lands before config.ts evaluates it.
// bun test has no vi.stubEnv/vi.resetModules, so the file's tests share this one data dir.
process.env.WHILO_DATA_DIR = mkdtempSync(join(tmpdir(), "whilo-missions-"));
