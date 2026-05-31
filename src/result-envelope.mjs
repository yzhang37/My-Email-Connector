// ═══════════════════════════════════════════════════════════════════════════
// Standard result envelope — unified return shape for all connector operations.
//
// Every operation returns { ok, auditId, result, warnings, error, dryRun }
// where the fields present depend on the outcome.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Build a success result envelope.
 */
export function successEnvelope(result, { auditId, warnings } = {}) {
  const envelope = { ok: true };
  if (result !== undefined) envelope.result = result;
  if (auditId != null) envelope.auditId = auditId;
  if (warnings && warnings.length) envelope.warnings = warnings;
  return envelope;
}

/**
 * Build a dry-run result envelope.
 */
export function dryRunEnvelope(result, { auditId, warnings } = {}) {
  const envelope = { ok: true, dryRun: true };
  if (result !== undefined) envelope.result = result;
  if (auditId != null) envelope.auditId = auditId;
  if (warnings && warnings.length) envelope.warnings = warnings;
  return envelope;
}

/**
 * Build an error result envelope.
 */
export function errorEnvelope(errorCode, message, { action, warnings } = {}) {
  const envelope = { ok: false, errorCode, error: { code: errorCode, message } };
  if (action) envelope.action = action;
  if (warnings && warnings.length) envelope.warnings = warnings;
  return envelope;
}

/**
 * Build a composite/partial result envelope.
 * @param {object} overall - { ok, dryRun?, auditId? }
 * @param {Array} steps - [{ step, ok, error?, result?, auditId? }]
 */
export function compositeEnvelope(overall, steps, { warnings } = {}) {
  const envelope = { ok: overall.ok };
  if (overall.dryRun) envelope.dryRun = true;
  if (overall.auditId != null) envelope.auditId = overall.auditId;
  envelope.partialResults = steps;
  if (warnings && warnings.length) envelope.warnings = warnings;
  return envelope;
}
