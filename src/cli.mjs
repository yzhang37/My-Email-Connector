import { createConnector } from "./core.mjs";
import { toSafeError } from "./errors.mjs";
import { runGmailSetup } from "./gmail-setup.mjs";
import { startMcpServer } from "./mcp-server.mjs";
import { loadConfig } from "./config.mjs";
import { buildCliDispatchMap, printHelp as printHelpText } from "./cli-dispatch.mjs";
import {
  permissionsShow,
  permissionsEvaluate,
  permissionsSet,
  permissionsUnset,
  permissionsReset,
  permissionsRepair,
  promoteToSecureStore,
} from "./permissions-cli.mjs";

export async function runCli(argv) {
  const [command, ...rest] = argv;

  if (!command || command === "help" || command === "--help" || command === "-h") {
    process.stdout.write(printHelpText());
    return;
  }

  if (command === "gmail" && rest[0] === "setup") {
    const setupOptions = parseArgs(rest.slice(1));
    await runGmailSetup(setupOptions);
    return;
  }

  // Permissions admin CLI — handle before parseArgs rejects positional args
  if (command === "permissions") {
    await handlePermissions(rest);
    return;
  }

  // Emergency Stop — handle before parseArgs rejects positional args
  if (command === "emergency-stop") {
    const sub = rest[0];
    const reasonIdx = rest.indexOf("--reason");
    const reason = reasonIdx >= 0 ? rest[reasonIdx + 1] : undefined;
    const configIdx = rest.indexOf("--config");
    const configPath = configIdx >= 0 ? rest[configIdx + 1] : undefined;
    const conn = createConnector({ configPath });
    if (sub === "enable") {
      printJson(conn.enableEmergencyStop({ reason, enabledBy: "cli" }));
    } else if (sub === "disable") {
      printJson(conn.disableEmergencyStop());
    } else {
      printJson(conn.connectorStatus());
    }
    return;
  }

  if (command === "status") {
    const configIdx = rest.indexOf("--config");
    const configPath = configIdx >= 0 ? rest[configIdx + 1] : undefined;
    const conn = createConnector({ configPath });
    printJson(conn.connectorStatus());
    return;
  }

  const options = parseArgs(rest);

  if (command === "mcp") {
    await startMcpServer({ configPath: options.config });
    return;
  }

  const connector = createConnector({ configPath: options.config });
  const dispatch = buildCliDispatchMap();

  try {
    const entry = dispatch[command];
    if (entry) {
      if (entry.sync) {
        printJson(connector[entry.method]());
      } else if (entry.build) {
        const input = entry.build(options);
        if (typeof input === "string") {
          // confirmAndExecute takes a plain string arg
          printJson(await connector[entry.method](input));
        } else {
          printJson(await connector[entry.method](input));
        }
      } else {
        printJson(await connector[entry.method]());
      }
      return;
    }
  } catch (error) {
    printJson({ ok: false, error: toSafeError(error) });
    process.exitCode = 1;
    return;
  }

  throw new Error(`Unknown command: ${command}`);
}

function parseArgs(argv) {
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

function printJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function extractFlag(argv, flag) {
  const idx = argv.indexOf(flag);
  return idx >= 0 && idx + 1 < argv.length ? argv[idx + 1] : undefined;
}

async function handlePermissions(argv) {
  const sub = argv[0];
  const configPath = extractFlag(argv, "--config");
  const accountId = extractFlag(argv, "--accountId");
  const address = extractFlag(argv, "--address");
  const action = extractFlag(argv, "--action");
  const allow = extractFlag(argv, "--allow");
  const confirm = extractFlag(argv, "--confirm");
  const deny = extractFlag(argv, "--deny");
  const all = argv.includes("--all");
  const global = argv.includes("--global");

  const targetId = accountId || address;

  try {
    switch (sub) {
      case "show": {
        const config = loadConfig(configPath);
        printJson(permissionsShow(config, { accountId: targetId, global }));
        break;
      }
      case "evaluate": {
        const config = loadConfig(configPath);
        printJson(permissionsEvaluate(config, { accountId: targetId, action, all }));
        break;
      }
      case "set":
        printJson(permissionsSet(configPath, { accountId: targetId, allow, confirm, deny }));
        break;
      case "unset":
        printJson(permissionsUnset(configPath, { accountId: targetId, allow, confirm, deny }));
        break;
      case "reset":
        printJson(permissionsReset(configPath, { accountId: targetId }));
        break;
      case "repair":
        printJson(permissionsRepair(configPath, { accountId: targetId }));
        break;
      case "promote-to-secure-store":
        printJson(promoteToSecureStore(configPath));
        break;
      default:
        printJson({ error: `Unknown permissions subcommand: ${sub}. Use show, evaluate, set, unset, reset, repair, or promote-to-secure-store.` });
    }
  } catch (error) {
    console.error(`email-connector: ${error.message}`);
    process.exitCode = 1;
  }
}

