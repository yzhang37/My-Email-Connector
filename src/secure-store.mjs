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
 *
 * @returns {{ ok: true } | { ok: false, error: string, reason: string }}
 */
export function writeSecureStore(service, account, data) {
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

  if (result.status !== 0) {
    let error = "WRITE_FAILED";
    const stderr = (result.stderr || "").trim();
    if (result.error) {
      if (result.error.code === "ETIMEDOUT" || result.signal === "SIGTERM") {
        error = "TIMEOUT";
      } else if (result.error.code === "ENOENT") {
        error = "SECURITY_MISSING";
      }
    } else if (stderr) {
      if (stderr.includes("write permissions") || stderr.includes("not allowed")) {
        error = "ACCESS_DENIED";
      } else if (stderr.includes("invalid") || stderr.includes("Unknown")) {
        error = "INVALID_INPUT";
      }
    }
    return { ok: false, error, reason: stderr.slice(0, 200) || "security add-generic-password failed" };
  }

  return { ok: true };
}
