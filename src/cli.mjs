import { createConnector } from "./core.mjs";
import { toSafeError } from "./errors.mjs";
import { runGmailSetup } from "./gmail-setup.mjs";
import { startMcpServer } from "./mcp-server.mjs";

export async function runCli(argv) {
  const [command, ...rest] = argv;

  if (!command || command === "help" || command === "--help" || command === "-h") {
    printHelp();
    return;
  }

  if (command === "gmail" && rest[0] === "setup") {
    const setupOptions = parseArgs(rest.slice(1));
    await runGmailSetup(setupOptions);
    return;
  }

  const options = parseArgs(rest);

  if (command === "mcp") {
    await startMcpServer({ configPath: options.config });
    return;
  }

  const connector = createConnector({ configPath: options.config });

  try {
    if (command === "accounts") {
      printJson(connector.listAccounts());
      return;
    }

    if (command === "health") {
      printJson(connector.health());
      return;
    }

    if (command === "search") {
      printJson(await connector.search({
        account: options.account,
        all: options.all === true,
        query: options.query || "",
        maxResults: options.maxResults ? Number(options.maxResults) : undefined,
        purpose: options.purpose
      }));
      return;
    }

    if (command === "get") {
      printJson(await connector.getMessage({
        account: options.account,
        id: options.id,
        purpose: options.purpose
      }));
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
    if (arg === "--all") {
      parsed.all = true;
      continue;
    }
    if (arg === "--open") {
      parsed.open = true;
      continue;
    }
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

function printHelp() {
  process.stdout.write(`email-connector

Usage:
  email-connector mcp
  email-connector accounts [--config path]
  email-connector health [--config path]
  email-connector search --account mailbox --query text --purpose text [--max-results n] [--config path]
  email-connector search --all --query text --purpose text [--max-results n] [--config path]
  email-connector get --account mailbox --id message-id --purpose text [--config path]
  email-connector gmail setup [--alias alias] [--address you@gmail.com] [--oauth-client name|new] [--client-id id] [--client-secret yes|no] [--open] [--port n] [--config path]

Defaults:
  config path: EMAIL_CONNECTOR_CONFIG or ~/.email-connector/accounts.json
  account selector: alias, email address, display name, or configured accountNames entry
  live secret store: macOS Keychain refs in config
`);
}
