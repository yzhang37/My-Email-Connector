// ═══════════════════════════════════════════════════════════════════════════
// Action consistency check — verifies that all modules agree on actions.
// Helps catch drift between ACTIONS, scope maps, provider manifest, etc.
// ═══════════════════════════════════════════════════════════════════════════

import { ACTIONS } from "./action-registry.mjs";
import { SCOPE_MAPS } from "./action-registry.mjs";

/**
 * Verify that every registered action has a scope mapping for gmail.
 * Returns { ok, missing } — missing is a list of actions without scope maps.
 */
export function checkActionScopeCoverage() {
  const gmailMap = SCOPE_MAPS.gmail;
  const graphMap = SCOPE_MAPS["microsoft-graph"];
  const missing = { gmail: [], "microsoft-graph": [] };

  const allActions = Object.values(ACTIONS).concat(["message.search", "message.get"]);

  for (const action of allActions) {
    if (!(action in gmailMap)) missing.gmail.push(action);
    if (!(action in graphMap)) missing["microsoft-graph"].push(action);
  }

  return {
    ok: missing.gmail.length === 0 && missing["microsoft-graph"].length === 0,
    missing,
  };
}

/**
 * Verify that ACTION_META entries match ACTIONS constants.
 * Returns { ok, extra, missing }.
 */
export function checkActionMetaConsistency(meta) {
  const actionSet = new Set(Object.values(ACTIONS));
  const metaKeys = new Set(Object.keys(meta));
  const extra = [...metaKeys].filter((k) => !actionSet.has(k));
  const missing = [...actionSet].filter((k) => !metaKeys.has(k));

  return {
    ok: extra.length === 0 && missing.length === 0,
    extra,
    missing,
  };
}
