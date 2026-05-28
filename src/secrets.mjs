import { spawn } from "node:child_process";
import { ConnectorError } from "./errors.mjs";

export class SecretResolver {
  async resolve(ref) {
    if (!ref || typeof ref !== "object") {
      throw new ConnectorError("Secret reference must be an object.", { code: "INVALID_SECRET_REF" });
    }

    if (ref.type === "macos-keychain") {
      return findMacosKeychainPassword(ref);
    }

    if (ref.type === "env") {
      if (process.env.EMAIL_CONNECTOR_ALLOW_ENV_SECRETS !== "1") {
        throw new ConnectorError("Environment secret refs are disabled; use macOS Keychain or set EMAIL_CONNECTOR_ALLOW_ENV_SECRETS=1 for local development.", {
          code: "ENV_SECRETS_DISABLED"
        });
      }
      const value = process.env[ref.name];
      if (!value) {
        throw new ConnectorError("Environment secret ref is missing.", {
          code: "SECRET_NOT_FOUND",
          safeDetails: { name: ref.name }
        });
      }
      return value;
    }

    throw new ConnectorError("Unsupported secret reference type.", {
      code: "UNSUPPORTED_SECRET_REF",
      safeDetails: { type: ref.type }
    });
  }
}

function findMacosKeychainPassword(ref) {
  const service = String(ref.service || "");
  const account = String(ref.account || "");
  if (!service || !account) {
    throw new ConnectorError("macOS Keychain refs require service and account.", {
      code: "INVALID_SECRET_REF"
    });
  }

  return new Promise((resolve, reject) => {
    const child = spawn("security", ["find-generic-password", "-s", service, "-a", account, "-w"], {
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      reject(new ConnectorError("Unable to query macOS Keychain.", {
        code: "KEYCHAIN_QUERY_FAILED",
        cause: error
      }));
    });
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new ConnectorError("macOS Keychain secret was not found or access was denied.", {
          code: "SECRET_NOT_FOUND",
          safeDetails: { service, account, exitCode: code, stderr: stderr.trim().slice(0, 200) }
        }));
        return;
      }

      resolve(stdout.trimEnd());
    });
  });
}

export function publicSecretRef(ref) {
  if (!ref || typeof ref !== "object") {
    return { configured: false };
  }
  if (ref.type === "macos-keychain") {
    return {
      configured: true,
      type: ref.type,
      service: ref.service,
      account: ref.account
    };
  }
  if (ref.type === "env") {
    return {
      configured: true,
      type: ref.type,
      name: ref.name,
      enabled: process.env.EMAIL_CONNECTOR_ALLOW_ENV_SECRETS === "1"
    };
  }
  return { configured: true, type: ref.type || "unknown" };
}
