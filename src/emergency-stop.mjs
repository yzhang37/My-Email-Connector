import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ConnectorError } from "./errors.mjs";
import { expandHome } from "./config.mjs";

// ═══════════════════════════════════════════════════════════════════════════
// Emergency Stop — connector-level kill switch
// ═══════════════════════════════════════════════════════════════════════════

const STATE_FILE = path.resolve(expandHome("~/.email-connector/emergency-stop.json"));

function defaultState() {
  return {
    enabled: false,
    reason: null,
    enabledAt: null,
    enabledBy: null,
  };
}

function readState() {
  try {
    const raw = fs.readFileSync(STATE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return {
      enabled: parsed.enabled === true,
      reason: typeof parsed.reason === "string" ? parsed.reason : null,
      enabledAt: typeof parsed.enabledAt === "string" ? parsed.enabledAt : null,
      enabledBy: typeof parsed.enabledBy === "string" ? parsed.enabledBy : null,
    };
  } catch {
    return defaultState();
  }
}

function writeState(state) {
  const dir = path.dirname(STATE_FILE);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), "utf8");
}

/**
 * Check if Emergency Stop is active. Throws if so.
 * Only email_connector_status and email_emergency_stop_enable bypass this.
 */
export function assertNotEmergencyStopped(callingTool) {
  const bypassTools = ["email_connector_status", "email_emergency_stop_enable", "email_pending_action_confirm"];
  if (bypassTools.includes(callingTool)) {
    return;
  }

  const state = readState();
  if (!state.enabled) {
    return;
  }

  throw new ConnectorError(
    "Email Connector Emergency Stop is enabled. All mailbox commands are blocked. A local plugin administrator must manually disable Emergency Stop before mailbox access can resume.",
    {
      code: "CONNECTOR_EMERGENCY_STOP",
      safeDetails: {
        effectiveDecision: "DENY",
        decisionSources: ["globalEmergencyStop"],
        emergencyStopReason: state.reason,
      },
    },
  );
}

/**
 * Enable Emergency Stop. Idempotent.
 */
export function enableEmergencyStop({ reason, enabledBy = "mcp" } = {}) {
  const current = readState();
  const wasAlready = current.enabled;

  const next = {
    enabled: true,
    reason: reason || "Manually enabled via " + enabledBy,
    enabledAt: wasAlready ? current.enabledAt : new Date().toISOString(),
    enabledBy: wasAlready ? current.enabledBy : enabledBy,
  };

  writeState(next);

  return {
    ok: true,
    emergencyStop: true,
    wasAlreadyEnabled: wasAlready,
    message: wasAlready
      ? "Emergency Stop was already enabled. All mailbox commands remain blocked until a local plugin administrator manually disables it."
      : "Emergency Stop has been enabled. All mailbox commands are now blocked until a local plugin administrator manually disables it.",
  };
}

/**
 * Disable Emergency Stop. Only callable from admin CLI (not MCP).
 */
export function disableEmergencyStop() {
  const current = readState();
  const wasEnabled = current.enabled;

  writeState(defaultState());

  return {
    ok: true,
    emergencyStop: false,
    wasPreviouslyEnabled: wasEnabled,
    message: wasEnabled
      ? "Emergency Stop has been disabled. Mailbox commands are now available."
      : "Emergency Stop was not enabled.",
  };
}

/**
 * Return current Emergency Stop status.
 */
export function emergencyStopStatus() {
  return Object.freeze(readState());
}
