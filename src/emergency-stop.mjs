import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ConnectorError } from "./errors.mjs";
import { expandHome } from "./io.mjs";

// ═══════════════════════════════════════════════════════════════════════════
// Emergency Stop — connector-level kill switch
//
// Primary storage: macOS Keychain (secure, Agent cannot modify).
// Three states:
//   1. Missing (first run) → auto-create enabled=false
//   2. Present & valid → respect enabled value
//   3. Corrupt / unreadable → fail closed (treat as emergency stop active)
// ═══════════════════════════════════════════════════════════════════════════

const KEYCHAIN_SERVICE = "email-connector.emergency-stop";
const KEYCHAIN_ACCOUNT = "emergency-stop";

// Dev-only local file fallback (for non-macOS or explicit debug mode).
const DEV_FILE = path.resolve(expandHome("~/.email-connector/emergency-stop.json"));

function isMacOS() {
  return os.platform() === "darwin";
}

function defaultState() {
  return { enabled: false, reason: null, enabledAt: null, enabledBy: null };
}

// ── Keychain I/O ───────────────────────────────────────────────────────────

function readFromKeychain() {
  const result = spawnSync(
    "security",
    ["find-generic-password", "-s", KEYCHAIN_SERVICE, "-a", KEYCHAIN_ACCOUNT, "-w"],
    { encoding: "utf8", timeout: 5000 },
  );

  if (result.status !== 0) {
    const stderr = (result.stderr || "").trim();
    // "not found" → missing record
    if (stderr.includes("could not be found") || stderr.includes("The specified item could not be found")) {
      return { found: false };
    }
    // Any other error → corrupt / unreadable
    return { found: true, error: stderr.slice(0, 200) };
  }

  const raw = (result.stdout || "").trimEnd();
  if (!raw) {
    return { found: true, error: "empty value" };
  }

  try {
    const parsed = JSON.parse(raw);
    return { found: true, data: parsed };
  } catch {
    return { found: true, error: "invalid JSON", raw: raw.slice(0, 100) };
  }
}

function writeToKeychain(data) {
  const json = JSON.stringify(data);
  const result = spawnSync(
    "security",
    [
      "add-generic-password",
      "-s", KEYCHAIN_SERVICE,
      "-a", KEYCHAIN_ACCOUNT,
      "-w", json,
      "-U", // update if exists
    ],
    { encoding: "utf8", timeout: 5000 },
  );

  return result.status === 0;
}

// ── State accessors ────────────────────────────────────────────────────────

// In-memory state for tests (avoids Keychain during validation).
let _testMemoryState = null;

function readState() {
  if (process.env.EMAIL_CONNECTOR_TEST) {
    if (!_testMemoryState) _testMemoryState = { ...defaultState() };
    return { ..._testMemoryState, _source: "test", _status: "ok" };
  }

  if (!isMacOS()) {
    // Non-macOS: use local file.
    return readDevFile();
  }

  const result = readFromKeychain();

  // Missing → first run, auto-create enabled=false.
  if (!result.found) {
    const empty = defaultState();
    let wrote = false;
    if (!process.env.EMAIL_CONNECTOR_TEST) {
      wrote = writeToKeychain(empty);
    }
    if (process.env.EMAIL_CONNECTOR_TEST || wrote) {
      return { ...empty, _source: "keychain", _status: "first-run" };
    }
    // Write failed: fail closed until an admin can inspect.
    return {
      enabled: true,
      reason: "Emergency Stop first-run write to Keychain failed. Treating as emergency stop active until a local administrator diagnoses the Keychain write failure.",
      enabledAt: new Date().toISOString(),
      enabledBy: "system",
      _source: "keychain",
      _status: "first-run-write-failed",
    };
  }

  // Corrupt → treat as fail-closed.
  if (result.error) {
    return {
      enabled: true,
      reason: `Emergency Stop record is corrupted: ${result.error}`,
      enabledAt: new Date().toISOString(),
      enabledBy: "system",
      _source: "keychain",
      _status: "corrupt",
    };
  }

  // Valid.
  return {
    enabled: result.data.enabled === true,
    reason: typeof result.data.reason === "string" ? result.data.reason : null,
    enabledAt: typeof result.data.enabledAt === "string" ? result.data.enabledAt : null,
    enabledBy: typeof result.data.enabledBy === "string" ? result.data.enabledBy : null,
    _source: "keychain",
    _status: "ok",
  };
}

function writeState(next) {
  try {
    if (process.env.EMAIL_CONNECTOR_TEST) {
      _testMemoryState = { ...next };
      return true;
    }
    if (!isMacOS()) {
      writeDevFile(next);
      return true;
    }
    return writeToKeychain({
      enabled: next.enabled,
      reason: next.reason || null,
      enabledAt: next.enabledAt || null,
      enabledBy: next.enabledBy || null,
    });
  } catch {
    return false;
  }
}

// ── Dev file fallback (non-macOS) ──────────────────────────────────────────

function readDevFile() {
  let exists = false;
  try {
    fs.accessSync(DEV_FILE, fs.constants.R_OK);
    exists = true;
  } catch {
    exists = false;
  }

  if (!exists) {
    return { ...defaultState(), _source: "localFile", _status: "first-run" };
  }

  try {
    const raw = fs.readFileSync(DEV_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return {
      enabled: parsed.enabled === true,
      reason: typeof parsed.reason === "string" ? parsed.reason : null,
      enabledAt: typeof parsed.enabledAt === "string" ? parsed.enabledAt : null,
      enabledBy: typeof parsed.enabledBy === "string" ? parsed.enabledBy : null,
      _source: "localFile",
      _status: "ok",
    };
  } catch {
    // File exists but is unreadable or corrupted → fail closed.
    return {
      enabled: true,
      reason: "Emergency Stop local file exists but is unreadable or corrupted.",
      enabledAt: new Date().toISOString(),
      enabledBy: "system",
      _source: "localFile",
      _status: "corrupt",
    };
  }
}

function writeDevFile(data) {
  const dir = path.dirname(DEV_FILE);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(DEV_FILE, JSON.stringify(data, null, 2), "utf8");
}

// ── Public API ─────────────────────────────────────────────────────────────

export function createEmergencyStopController(storage = {}) {
  const read = storage.readState || readState;
  const write = storage.writeState || writeState;

  return Object.freeze({
    assertNotEmergencyStopped(callingTool) {
      const bypassTools = ["email_connector_status", "email_emergency_stop_enable", "email_audit_list"];
      if (bypassTools.includes(callingTool)) {
        return;
      }

      const state = read();
      if (!state.enabled) {
        return;
      }

      const message = state._status === "corrupt"
        ? "Email Connector Emergency Stop record is corrupted or unreadable. All mailbox commands are blocked until a local administrator repairs the record in Keychain Access."
        : "Email Connector Emergency Stop is enabled. All mailbox commands are blocked. A local plugin administrator must manually disable Emergency Stop before mailbox access can resume.";

      throw new ConnectorError(message, {
        code: "CONNECTOR_EMERGENCY_STOP",
        safeDetails: {
          effectiveDecision: "DENY",
          decisionSources: ["globalEmergencyStop"],
          emergencyStopReason: state.reason,
          emergencyStopStatus: state._status,
        },
      });
    },

    enableEmergencyStop({ reason, enabledBy = "mcp" } = {}) {
      const current = read();
      const wasAlready = current.enabled;

      const next = {
        enabled: true,
        reason: reason || "Manually enabled via " + enabledBy,
        enabledAt: wasAlready ? current.enabledAt : new Date().toISOString(),
        enabledBy: wasAlready ? current.enabledBy : enabledBy,
      };

      if (!write(next)) {
        return { ok: false, emergencyStop: current.enabled, errorCode: "EMERGENCY_STOP_PERSIST_FAILED", message: "Failed to persist Emergency Stop state to secure store." };
      }

      return {
        ok: true,
        emergencyStop: true,
        wasAlreadyEnabled: wasAlready,
        message: wasAlready
          ? "Emergency Stop was already enabled. All mailbox commands remain blocked until a local plugin administrator manually disables it."
          : "Emergency Stop has been enabled. All mailbox commands are now blocked until a local plugin administrator manually disables it.",
      };
    },

    disableEmergencyStop() {
      const current = read();
      const wasEnabled = current.enabled;

      if (!write(defaultState())) {
        return { ok: false, emergencyStop: wasEnabled, errorCode: "EMERGENCY_STOP_PERSIST_FAILED", message: "Failed to persist Emergency Stop state to secure store." };
      }

      return {
        ok: true,
        emergencyStop: false,
        wasPreviouslyEnabled: wasEnabled,
        message: wasEnabled
          ? "Emergency Stop has been disabled. Mailbox commands are now available."
          : "Emergency Stop was not enabled.",
      };
    },

    emergencyStopStatus() {
      const state = read();
      return Object.freeze({
        enabled: state.enabled,
        reason: state.reason,
        enabledAt: state.enabledAt,
        enabledBy: state.enabledBy,
        source: state._source || "unknown",
        status: state._status || "ok",
      });
    },
  });
}

const defaultController = createEmergencyStopController();

// Module-level exports for backwards compat — uses default controller
// backed by Keychain (macOS) or local file (non-macOS / EMAIL_CONNECTOR_TEST).

export function assertNotEmergencyStopped(callingTool) {
  return defaultController.assertNotEmergencyStopped(callingTool);
}

export function enableEmergencyStop(input) {
  return defaultController.enableEmergencyStop(input);
}

export function disableEmergencyStop() {
  return defaultController.disableEmergencyStop();
}

export function emergencyStopStatus() {
  return defaultController.emergencyStopStatus();
}
