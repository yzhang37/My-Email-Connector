#!/usr/bin/env node
import { toSafeError } from "../src/errors.mjs";
import { runCli } from "../src/cli.mjs";

runCli(process.argv.slice(2)).catch((error) => {
  const safe = toSafeError(error);
  console.error(`email-connector: ${safe.message}`);
  if (safe.code !== "UNEXPECTED_ERROR" || Object.keys(safe.details || {}).length > 0) {
    console.error(JSON.stringify({
      code: safe.code,
      details: safe.details || {}
    }, null, 2));
  }
  process.exitCode = 1;
});
