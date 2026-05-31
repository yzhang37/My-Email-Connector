import { createConnector } from "./core.mjs";
import { toSafeError } from "./errors.mjs";
import { runGmailSetup } from "./gmail-setup.mjs";
import { startMcpServer } from "./mcp-server.mjs";
import { loadConfig } from "./config.mjs";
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
    printHelp();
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

  // Emergency Stop — handle subcommands before parseArgs rejects positional args
  if (command === "emergency-stop") {
    const sub = rest[0];
    const reasonIdx = rest.indexOf("--reason");
    const reason = reasonIdx >= 0 ? rest[reasonIdx + 1] : undefined;
    const configIdx = rest.indexOf("--config");
    const configPath = configIdx >= 0 ? rest[configIdx + 1] : undefined;
    const connector = createConnector({ configPath });
    if (sub === "enable") {
      printJson(connector.enableEmergencyStop({ reason, enabledBy: "cli" }));
    } else if (sub === "disable") {
      printJson(connector.disableEmergencyStop());
    } else {
      printJson(connector.connectorStatus());
    }
    return;
  }

  if (command === "status") {
    const connector = createConnector({ configPath: options.config });
    printJson(connector.connectorStatus());
    return;
  }

  const connector = createConnector({ configPath: options.config });

  try {
    // Existing commands
    if (command === "accounts") { printJson(connector.listAccounts()); return; }
    if (command === "health") { printJson(connector.health()); return; }

    if (command === "search") {
      printJson(await connector.search({
        account: options.account,
        all: options.all === true,
        query: options.query || "",
        maxResults: options.maxResults ? Number(options.maxResults) : undefined,
        purpose: options.purpose,
      }));
      return;
    }

    if (command === "get") {
      printJson(await connector.getMessage({
        account: options.account,
        id: options.id,
        purpose: options.purpose,
      }));
      return;
    }

    // Label / folder commands
    if (command === "labels") {
      printJson(await connector.listLabels({ account: options.account, purpose: options.purpose }));
      return;
    }

    if (command === "label-create") {
      printJson(await connector.createLabel({ account: options.account, name: options.name, purpose: options.purpose, confirm: options.confirm }));
      return;
    }

    if (command === "move") {
      printJson(await connector.moveMessage({
        account: options.account,
        messageId: options.messageId || options.id,
        labelId: options.labelId || options.label,
        purpose: options.purpose,
        confirm: options.confirm,
      }));
      return;
    }

    if (command === "remove-inbox") {
      printJson(await connector.removeFromInbox({
        account: options.account,
        messageId: options.messageId || options.id,
        purpose: options.purpose,
        confirm: options.confirm,
      }));
      return;
    }

    // Organization commands
    if (command === "mark-read") {
      printJson(await connector.markRead({ account: options.account, messageId: options.messageId || options.id, purpose: options.purpose, confirm: options.confirm }));
      return;
    }
    if (command === "mark-unread") {
      printJson(await connector.markUnread({ account: options.account, messageId: options.messageId || options.id, purpose: options.purpose, confirm: options.confirm }));
      return;
    }
    if (command === "star") {
      printJson(await connector.star({ account: options.account, messageId: options.messageId || options.id, purpose: options.purpose, confirm: options.confirm }));
      return;
    }
    if (command === "unstar") {
      printJson(await connector.unstar({ account: options.account, messageId: options.messageId || options.id, purpose: options.purpose, confirm: options.confirm }));
      return;
    }
    if (command === "archive") {
      printJson(await connector.archive({ account: options.account, messageId: options.messageId || options.id, purpose: options.purpose, confirm: options.confirm }));
      return;
    }
    if (command === "move-to-review") {
      printJson(await connector.moveToReview({ account: options.account, messageId: options.messageId || options.id, purpose: options.purpose, confirm: options.confirm }));
      return;
    }
    if (command === "move-to-deletion") {
      printJson(await connector.moveToDeletionCandidate({ account: options.account, messageId: options.messageId || options.id, purpose: options.purpose, confirm: options.confirm }));
      return;
    }

    // Draft commands
    if (command === "draft-create") {
      printJson(await connector.createDraft({
        account: options.account,
        to: options.to ? options.to.split(",").map((s) => s.trim()) : [],
        subject: options.subject || "",
        body: options.body || "",
        purpose: options.purpose,
        confirm: options.confirm,
      }));
      return;
    }
    if (command === "draft-list") {
      printJson(await connector.listDrafts({
        account: options.account,
        maxResults: options.maxResults ? Number(options.maxResults) : undefined,
        purpose: options.purpose,
      }));
      return;
    }
    if (command === "draft-get") {
      printJson(await connector.getDraft({ account: options.account, id: options.id, purpose: options.purpose }));
      return;
    }
    if (command === "draft-replace") {
      printJson(await connector.replaceDraft({
        account: options.account,
        id: options.id,
        to: options.to ? options.to.split(",").map((s) => s.trim()) : undefined,
        subject: options.subject,
        body: options.body,
        purpose: options.purpose,
        confirm: options.confirm,
      }));
      return;
    }
    if (command === "draft-delete") {
      printJson(await connector.deleteDraft({
        account: options.account,
        id: options.id,
        confirm: options.confirm === true || options.confirm === "true",
        purpose: options.purpose,
      }));
      return;
    }

    // Audit
    if (command === "audit") {
      printJson(connector.listAudit());
      return;
    }

    // Send / trash / delete
    if (command === "send") {
      printJson(await connector.sendMessage({ account: options.account, to: options.to ? options.to.split(",") : [], subject: options.subject || "", body: options.body || "", purpose: options.purpose }));
      return;
    }
    if (command === "reply") {
      printJson(await connector.replyMessage({ account: options.account, messageId: options.messageId, threadId: options.threadId, to: options.to ? options.to.split(",") : [], cc: options.cc ? options.cc.split(",") : [], subject: options.subject || "", body: options.body || "", purpose: options.purpose }));
      return;
    }
    if (command === "reply-all") {
      printJson(await connector.replyAllMessage({ account: options.account, messageId: options.messageId, threadId: options.threadId, to: options.to ? options.to.split(",") : [], cc: options.cc ? options.cc.split(",") : [], subject: options.subject || "", body: options.body || "", purpose: options.purpose }));
      return;
    }
    if (command === "forward") {
      printJson(await connector.forwardMessage({ account: options.account, messageId: options.messageId, to: options.to ? options.to.split(",") : [], cc: options.cc ? options.cc.split(",") : [], subject: options.subject || "", body: options.body || "", purpose: options.purpose }));
      return;
    }
    if (command === "trash") {
      printJson(await connector.trashMessage({ account: options.account, messageIds: options.messageIds ? options.messageIds.split(",") : [], purpose: options.purpose }));
      return;
    }
    if (command === "delete-permanent") {
      printJson(await connector.deletePermanently({ account: options.account, messageIds: options.messageIds ? options.messageIds.split(",") : [], purpose: options.purpose }));
      return;
    }

    // Pending action confirmation
    if (command === "confirm") {
      printJson(await connector.confirmAndExecute(options.id));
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
  const config = loadConfig(configPath);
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
      case "show":
        printJson(permissionsShow(config, { accountId: targetId, global }));
        break;
      case "evaluate":
        printJson(permissionsEvaluate(config, { accountId: targetId, action, all }));
        break;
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

function printHelp() {
  process.stdout.write(`email-connector

Usage:
  email-connector mcp
  email-connector accounts [--config path]
  email-connector health [--config path]
  email-connector search --account mailbox --query text --purpose text [--max-results n] [--config path]
  email-connector search --all --query text --purpose text [--max-results n] [--config path]
  email-connector get --account mailbox --id message-id --purpose text [--config path]
  email-connector gmail setup [--account-id id] [--address you@gmail.com] ...

Labels / folders:
  email-connector labels --account mailbox --purpose text [--config path]
  email-connector label-create --account mailbox --name label-name --purpose text [--config path] [--confirm]
  email-connector move --account mailbox --message-id id --label-id id --purpose text [--config path]
  email-connector remove-inbox --account mailbox --message-id id --purpose text [--config path] [--confirm]

Organization:
  email-connector mark-read --account mailbox --message-id id --purpose text [--config path] [--confirm]
  email-connector mark-unread --account mailbox --message-id id --purpose text [--config path] [--confirm]
  email-connector star --account mailbox --message-id id --purpose text [--config path] [--confirm]
  email-connector unstar --account mailbox --message-id id --purpose text [--config path] [--confirm]
  email-connector archive --account mailbox --message-id id --purpose text [--config path] [--confirm]
  email-connector move-to-review --account mailbox --message-id id --purpose text [--config path] [--confirm]
  email-connector move-to-deletion --account mailbox --message-id id --purpose text [--config path] [--confirm]

Drafts:
  email-connector draft-create --account mailbox --to emails --subject text --body text --purpose text [--config path] [--confirm]
  email-connector draft-list --account mailbox --purpose text [--max-results n] [--config path]
  email-connector draft-get --account mailbox --id draft-id --purpose text [--config path]
  email-connector draft-replace --account mailbox --id draft-id [--to emails] [--subject text] [--body text] --purpose text [--config path] [--confirm]
  email-connector draft-delete --account mailbox --id draft-id --confirm --purpose text [--config path]

Audit:
  email-connector audit [--config path]

Send / Trash / Delete:
  email-connector send --account mailbox --to emails --subject text --body text --purpose text [--config path]
  email-connector reply --account mailbox --message-id id --to emails --body text --purpose text [--config path]
  email-connector reply-all --account mailbox --message-id id --body text --purpose text [--config path]
  email-connector forward --account mailbox --message-id id --to emails --body text --purpose text [--config path]
  email-connector trash --account mailbox --message-ids ids --purpose text [--config path]
  email-connector delete-permanent --account mailbox --message-ids ids --purpose text [--config path]

Emergency Stop (admin CLI):
  email-connector emergency-stop enable [--reason text] [--config path]
  email-connector emergency-stop disable [--config path]
  email-connector status [--config path]

Pending confirmation:
  email-connector confirm --id pendingActionId [--config path]

Defaults:
  config path: EMAIL_CONNECTOR_CONFIG or ~/.email-connector/accounts.json
  account selector: string listed in accountSelectorRules, or sentence containing one configured account rule
  live secret store: macOS Keychain refs in config
`);
}
