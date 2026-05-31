// ═══════════════════════════════════════════════════════════════════════════
// Runtime action pipeline — unified flow for all connector actions.
//
// A pipeline encapsulates the standard gate sequence:
//   1. Emergency Stop check
//   2. Permission check (deny → fail, confirm → pending)
//   3. Provider scope check
//   4. Dry-run gate
//   5. Provider execution / composite execution
//   6. Audit
//
// This module is a thin coordinator. The heavy lifting stays in actionWrapper
// (actions.mjs) and the individual core methods.
// ═══════════════════════════════════════════════════════════════════════════

import { ConnectorError } from "./errors.mjs";
import { ACTIONS } from "./action-registry.mjs";

/**
 * Pipeline context passed through all gates.
 * @typedef {Object} PipelineContext
 * @property {string} action
 * @property {string} accountId
 * @property {string} accountAddress
 * @property {string} purpose
 * @property {string[]} targetIds
 * @property {boolean} dryRun
 * @property {object} audit - audit record accumulator
 */

/**
 * Run a composite action with per-step tracking.
 * Each step is a { step, method, fn } tuple executed in order.
 * If any step fails, subsequent steps are skipped, and partial results
 * include the error.
 *
 * @param {Array<{step: string, method: string, fn: () => Promise<any>}>} steps
 * @returns {{ ok: boolean, partialResults: Array<{step: string, ok: boolean, error?: object}> }}
 */
export async function runCompositeSteps(steps) {
  const partialResults = [];
  let overallOk = true;

  for (const stepDef of steps) {
    try {
      const result = await stepDef.fn();
      partialResults.push({ step: stepDef.step, ok: true, result });
    } catch (error) {
      const safe = error instanceof ConnectorError
        ? { code: error.code, message: error.message }
        : { code: "STEP_FAILED", message: error.message };
      partialResults.push({ step: stepDef.step, ok: false, error: safe });
      overallOk = false;
      break; // Stop on first failure
    }
  }

  return { ok: overallOk, partialResults };
}

/**
 * Build composite action step definitions from action metadata.
 */
export function buildCompositeSteps(action, provider, options) {
  if (action === ACTIONS.MESSAGE_MOVE_TO_REVIEW || action === ACTIONS.MESSAGE_MOVE_TO_DELETION) {
    const labelName = action === ACTIONS.MESSAGE_MOVE_TO_REVIEW
      ? (options.reviewLabel || "Review")
      : (options.deletionCandidateLabel || "Deletion Candidate");

    return [
      {
        step: "ensureLabel",
        method: "createLabel",
        fn: async () => provider.createLabel({ name: labelName }),
      },
      {
        step: "applyLabel",
        method: "moveMessage",
        fn: async (labelId) => provider.moveMessage({ id: options.messageId, labelId }),
      },
      {
        step: "archive",
        method: "removeFromInbox",
        fn: async () => provider.removeFromInbox({ id: options.messageId }),
      },
    ];
  }

  return [];
}
