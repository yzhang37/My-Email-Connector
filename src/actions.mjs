import { ConnectorError, toSafeError } from "./errors.mjs";
import { assertNotEmergencyStopped } from "./emergency-stop.mjs";
import { sharedAuditor } from "./audit.mjs";
import {
  assertWriteAllowed,
  requiresConfirmation,
  isDryRun,
  isReadAction,
} from "./policy.mjs";

// Wrap every connector write action with policy gate + audit + dry-run.
// Read actions also pass through for audit but skip allowlist/confirmation.
export function actionWrapper({ action, accountAddress, purpose, policy, accountPermissions }) {
  const auditor = sharedAuditor();

  return {
    async run(idsOrNull, fn) {
      const targetIds = normalizeIds(idsOrNull);

      // Emergency stop gate
      assertNotEmergencyStopped(action);

      // Policy gate
      assertWriteAllowed(action, policy, accountPermissions);

      // Confirmation gate (only for writes)
      if (requiresConfirmation(action, policy) && !policy._skipConfirmation) {
        throw new ConnectorError(
          `Action "${action}" requires explicit confirmation. Pass confirm=true.`,
          { code: "CONFIRMATION_REQUIRED", safeDetails: { action } },
        );
      }

      // Dry-run: audit and return, no real execution
      if (isDryRun(policy) && !isReadAction(action)) {
        const record = auditor.record({
          action,
          account: accountAddress,
          purpose,
          targetIds,
          dryRun: true,
          confirmed: true,
          outcome: "dry-run-skipped",
        });
        return {
          ok: true,
          dryRun: true,
          auditId: trailIndex(),
          result: { dryRun: true, action, targetIds },
        };
      }

      // Execute
      try {
        const result = await fn();
        auditor.record({
          action,
          account: accountAddress,
          purpose,
          targetIds,
          dryRun: false,
          confirmed: true,
          outcome: "success",
        });
        return { ok: true, result };
      } catch (error) {
        const safe = toSafeError(error);
        auditor.record({
          action,
          account: accountAddress,
          purpose,
          targetIds,
          dryRun: false,
          confirmed: true,
          outcome: "error",
          error: safe,
        });
        throw error;
      }
    },

    // For read-like actions that still need audit
    async read(idsOrNull, fn) {
      const targetIds = normalizeIds(idsOrNull);

      try {
        const result = await fn();
        auditor.record({
          action,
          account: accountAddress,
          purpose,
          targetIds,
          dryRun: false,
          confirmed: true,
          outcome: "success",
        });
        return result;
      } catch (error) {
        const safe = toSafeError(error);
        auditor.record({
          action,
          account: accountAddress,
          purpose,
          targetIds,
          dryRun: false,
          confirmed: true,
          outcome: "error",
          error: safe,
        });
        throw error;
      }
    },
  };
}

function normalizeIds(ids) {
  if (ids == null) {
    return [];
  }
  if (Array.isArray(ids)) {
    return ids.map(String);
  }
  return [String(ids)];
}

function trailIndex() {
  return sharedAuditor().list().length - 1;
}
