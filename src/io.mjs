// ═══════════════════════════════════════════════════════════════════════════
// Pure I/O helpers — read/write JSON files (no config semantics, no secrets)
// ═══════════════════════════════════════════════════════════════════════════

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Expand ~/ paths to absolute.
 */
export function expandHome(input) {
  if (!input || input === "~") {
    return os.homedir();
  }
  if (input.startsWith("~/")) {
    return path.join(os.homedir(), input.slice(2));
  }
  return input;
}

/**
 * Resolve a config path—applies expandHome and path.resolve.
 */
export function resolveConfigPath(configPath) {
  return path.resolve(expandHome(configPath));
}

/**
 * Read and parse a JSON file. Throws on I/O or parse errors.
 */
export function readJsonFile(filePath) {
  const resolved = path.resolve(filePath);
  try {
    return JSON.parse(fs.readFileSync(resolved, "utf8"));
  } catch (error) {
    throw Object.assign(
      new Error(`Unable to read JSON file: ${resolved}`),
      { code: "FILE_READ_FAILED", cause: error, path: resolved },
    );
  }
}

/**
 * Write a JSON file with consistent formatting.
 */
export function writeJsonFile(filePath, data) {
  const resolved = path.resolve(filePath);
  const dir = path.dirname(resolved);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(resolved, JSON.stringify(data, null, 2) + "\n", "utf8");
}

/**
 * Default config file path from env or ~/.email-connector/accounts.json.
 */
export function defaultConfigPath() {
  return process.env.EMAIL_CONNECTOR_CONFIG || "~/.email-connector/accounts.json";
}
