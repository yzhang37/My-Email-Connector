export function buildPermissionWarnings(accountPermissions) {
  if (accountPermissions?._source !== "localFile") {
    return [];
  }
  return [insecureLocalPermissionStoreWarning()];
}

export function buildAccountWarnings(account) {
  return buildPermissionWarnings(account?.permissions);
}

function insecureLocalPermissionStoreWarning() {
  return {
    code: "INSECURE_LOCAL_PERMISSION_STORE",
    severity: "high",
    message: "Permissions are loaded from a local config file. This is not a secure permission boundary because an Agent with file access may modify it. Use permissions promote-to-secure-store to migrate.",
  };
}
