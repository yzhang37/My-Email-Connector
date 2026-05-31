// ═══════════════════════════════════════════════════════════════════════════
// CLI argument parser — extracts --key value pairs from argv.
// Pure function, no side effects. Extracted from cli.mjs.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Parse --key value command-line arguments into a flat object.
 * Boolean flags (--all, --open, --confirm) are set to true.
 */
export function parseArgs(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--all") { parsed.all = true; continue; }
    if (arg === "--open") { parsed.open = true; continue; }
    if (arg === "--confirm") { parsed.confirm = true; continue; }
    if (!arg.startsWith("--")) {
      throw new Error(`Unexpected positional argument: ${arg}`);
    }
    const key = arg.slice(2).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    const value = argv[index + 1];
    if (value == null || value.startsWith("--")) {
      throw new Error(`Missing value for ${arg}`);
    }
    parsed[key] = value;
    index += 1;
  }
  return parsed;
}

/**
 * Extract a named flag and its value from argv.
 */
export function extractFlag(argv, flag) {
  const idx = argv.indexOf(flag);
  return idx >= 0 && idx + 1 < argv.length ? argv[idx + 1] : undefined;
}
