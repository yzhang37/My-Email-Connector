import { spawnSync } from "node:child_process";

// ═══════════════════════════════════════════════════════════════════════════
// Secure store — macOS Keychain read for permissionsRef
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Read a JSON value from macOS Keychain.
 *
 * @param {string} service - Keychain service name
 * @param {string} account - Keychain account name
 * @returns {{ ok: true, data: object } | { ok: false, error: string, reason: string }}
 */
export function readSecureStore(service, account) {
  const result = spawnSync(
    "security",
    ["find-generic-password", "-s", service, "-a", account, "-w"],
    { encoding: "utf8", timeout: 5000 },
  );

  if (result.status !== 0) {
    const stderr = (result.stderr || "").trim();
    if (stderr.includes("could not be found") || stderr.includes("The specified item could not be found")) {
      return { ok: false, error: "NOT_FOUND", reason: "Secure store record not found." };
    }
    return { ok: false, error: "READ_FAILED", reason: stderr.slice(0, 200) };
  }

  const raw = (result.stdout || "").trimEnd();
  if (!raw) {
    return { ok: false, error: "EMPTY", reason: "Secure store record is empty." };
  }

  try {
    const parsed = JSON.parse(raw);
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, error: "INVALID_JSON", reason: "Secure store record contains invalid JSON." };
  }
}

/**
 * Write a JSON value to macOS Keychain.
 */
export function writeSecureStore(service, account, data) {
  // Delete existing item first.
  spawnSync(
    "security",
    ["delete-generic-password", "-s", service, "-a", account],
    { timeout: 5000 },
  );

  const json = JSON.stringify(data);
  const result = spawnSync(
    "security",
    [
      "add-generic-password",
      "-s", service,
      "-a", account,
      "-w", json,
      "-U",
    ],
    { encoding: "utf8", timeout: 5000 },
  );

  return result.status === 0;
}
