import { ConnectorError } from "./errors.mjs";

// ── Permission strength ────────────────────────────────────────────────────
// Higher number = higher priority.
const STRENGTH = Object.freeze({
  DENY: 3,
  CONFIRM: 2,
  ALLOW: 1,
  UNSET: 0,
});

function strengthLabel(level) {
  switch (level) {
    case STRENGTH.DENY: return "DENY";
    case STRENGTH.CONFIRM: return "CONFIRM";
    case STRENGTH.ALLOW: return "ALLOW";
    case STRENGTH.UNSET: return "UNSET";
    default: return "UNSET";
  }
}

// ── Normalize ──────────────────────────────────────────────────────────────

export function normalizePermissions(raw) {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const inheritGlobal = raw.inheritGlobal === true;
  const allowedActions = normalizeActionList(raw.allowedActions);
  const confirmationRequired = normalizeActionList(raw.confirmationRequired);
  const deniedActions = normalizeActionList(raw.deniedActions);

  return Object.freeze({
    inheritGlobal,
    allowedActions,
    confirmationRequired,
    deniedActions,
  });
}

export function normalizeGlobalPermissions(raw) {
  if (!raw || typeof raw !== "object") {
    return Object.freeze({
      allowedActions: [],
      confirmationRequired: [],
      deniedActions: [],
    });
  }

  return Object.freeze({
    allowedActions: normalizeActionList(raw.allowedActions),
    confirmationRequired: normalizeActionList(raw.confirmationRequired),
    deniedActions: normalizeActionList(raw.deniedActions),
  });
}

function normalizeActionList(value) {
  if (!Array.isArray(value)) {
    return Object.freeze([]);
  }
  return Object.freeze(
    value
      .map((item) => String(item || "").trim())
      .filter(Boolean),
  );
}

// ── Resolve effective permissions ──────────────────────────────────────────

/**
 * Compute effective permissions for an account.
 *
 * @param {object} globalPerms - normalized global permissions
 * @param {object} accountPerms - normalized account permissions (or null if missing)
 * @returns {{ effective: object, sources: object, warnings: string[] }}
 */
export function resolveEffectivePermissions(globalPerms, accountPerms) {
  const warnings = [];

  // If account permissions are missing entirely → CONFIG_ERROR.
  if (!accountPerms) {
    return {
      effective: null,
      sources: { global: inferSource(globalPerms), account: null, effective: null },
      error: "MISSING_PERMISSIONS",
      warnings,
    };
  }

  const globalSource = inferSource(globalPerms);
  const accountSource = inferSource(accountPerms);

  const inherited = accountPerms.inheritGlobal === true;

  let effectiveAllow = [...accountPerms.allowedActions];
  let effectiveConfirm = [...accountPerms.confirmationRequired];
  let effectiveDeny = [...accountPerms.deniedActions];

  if (inherited) {
    effectiveAllow = [...globalPerms.allowedActions, ...effectiveAllow];
    effectiveConfirm = [...globalPerms.confirmationRequired, ...effectiveConfirm];
    effectiveDeny = [...globalPerms.deniedActions, ...effectiveDeny];
  }

  // Deduplicate
  const allowSet = new Set(effectiveAllow);
  const confirmSet = new Set(effectiveConfirm);
  const denySet = new Set(effectiveDeny);

  const effective = Object.freeze({
    allowedActions: Object.freeze([...allowSet]),
    confirmationRequired: Object.freeze([...confirmSet]),
    deniedActions: Object.freeze([...denySet]),
  });

  return {
    effective,
    sources: {
      global: globalSource,
      account: accountSource,
      effective: inferEffectiveSource(globalSource, accountSource, inherited),
    },
    inheritedGlobal: inherited,
    warnings,
  };
}

// ── Check single action ────────────────────────────────────────────────────

/**
 * Check whether an action is allowed for an account.
 *
 * @returns {{ decision: string, decisionSources: string[], matchedRules: object[] }}
 */
export function checkActionPermission(action, globalPerms, accountPerms) {
  const resolved = resolveEffectivePermissions(globalPerms, accountPerms);

  if (resolved.error) {
    return {
      decision: "ERROR",
      errorCode: "CONFIG_ERROR",
      errorMessage: "This account is missing the permissions field.",
      decisionSources: [],
      matchedRules: [],
    };
  }

  const { effective, inheritedGlobal } = resolved;
  const matchedRules = [];
  const inherited = inheritedGlobal === true;

  // Check deny (highest priority)
  if (inherited && globalPerms.deniedActions.includes(action)) {
    matchedRules.push({ scope: "global", level: "deny", action });
  }
  if (accountPerms && accountPerms.deniedActions.includes(action)) {
    matchedRules.push({ scope: "account", level: "deny", action });
  }
  if (effective.deniedActions.includes(action)) {
    const sources = [];
    if (inherited && globalPerms.deniedActions.includes(action)) sources.push("global");
    if (accountPerms && accountPerms.deniedActions.includes(action)) sources.push("account");
    return {
      decision: "DENY",
      decisionSources: sources.length ? sources : ["global"],
      matchedRules,
      ...resolved,
    };
  }

  // Check confirm
  if (inherited && globalPerms.confirmationRequired.includes(action)) {
    matchedRules.push({ scope: "global", level: "confirm", action });
  }
  if (accountPerms && accountPerms.confirmationRequired.includes(action)) {
    matchedRules.push({ scope: "account", level: "confirm", action });
  }
  if (effective.confirmationRequired.includes(action)) {
    const sources = [];
    if (inherited && globalPerms.confirmationRequired.includes(action)) sources.push("global");
    if (accountPerms && accountPerms.confirmationRequired.includes(action)) sources.push("account");
    return {
      decision: "CONFIRM",
      decisionSources: sources,
      matchedRules,
      ...resolved,
    };
  }

  // Check allow
  if (inherited && globalPerms.allowedActions.includes(action)) {
    matchedRules.push({ scope: "global", level: "allow", action });
  }
  if (accountPerms && accountPerms.allowedActions.includes(action)) {
    matchedRules.push({ scope: "account", level: "allow", action });
  }
  if (effective.allowedActions.includes(action)) {
    const sources = [];
    if (inherited && globalPerms.allowedActions.includes(action)) sources.push("global");
    if (accountPerms && accountPerms.allowedActions.includes(action)) sources.push("account");
    return {
      decision: "ALLOW",
      decisionSources: sources,
      matchedRules,
      ...resolved,
    };
  }

  // Unset → deny
  return {
    decision: "DENY",
    decisionSources: ["defaultUnset"],
    matchedRules,
    ...resolved,
  };
}

// ── Structured error messages ──────────────────────────────────────────────

export function explainPermissionDenial(action, accountId, result) {
  const sources = result.decisionSources || [];
  const inherited = result.inheritedGlobal;

  let message;
  if (sources.includes("account") && sources.includes("global")) {
    message = `Both global and account permissions deny ${action}.`;
  } else if (sources.includes("account")) {
    message = `This account explicitly denies ${action}.`;
  } else if (sources.includes("global") && inherited) {
    message = `This account inherits global permissions, and global explicitly denies ${action}.`;
  } else if (sources.includes("defaultUnset")) {
    if (inherited) {
      message = `This account inherits global permissions, but ${action} is not allowed by global or account permissions. Unset actions are denied by default.`;
    } else {
      message = `This account does not allow ${action}. Unset actions are denied by default.`;
    }
  } else {
    message = `This account does not allow ${action}.`;
  }

  return {
    ok: false,
    errorCode: "PERMISSION_DENIED",
    accountId,
    action,
    effectiveDecision: "DENY",
    decisionSources: sources,
    matchedPermissionRules: result.matchedRules || [],
    inheritedGlobal: inherited || false,
    message,
  };
}

export function explainConfirmationRequired(action, accountId, pendingActionId, plan, result) {
  return {
    ok: false,
    errorCode: "CONFIRMATION_REQUIRED",
    accountId,
    action,
    effectiveDecision: "CONFIRM",
    decisionSources: result.decisionSources || [],
    pendingActionId,
    plan,
    message: `Action ${action} requires confirmation before execution.`,
  };
}

// ── Helpers ────────────────────────────────────────────────────────────────

function inferSource(perms) {
  // Permissions with _source field come from secure store or local file.
  // For now, all permissions are inline/local.
  return "localFile";
}

function inferEffectiveSource(globalSource, accountSource, inherited) {
  if (inherited && globalSource !== accountSource) {
    return "mixed";
  }
  return accountSource;
}
