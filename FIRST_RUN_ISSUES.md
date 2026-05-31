# First Run Issues

Current status: not fully closed. Checked items have direct source evidence;
unchecked items still need code, tests, or documentation closure.

- [x] Global permissions first-run must check `writeSecureStore()` failure in `src/policy.mjs` instead of marking the in-memory policy as `secureStore` after an unverified write.
- [ ] Global permissions first-run target behavior must be reconciled: either auto-create the empty `email-connector.permissions.global/global` template with checked write + read-back verification, or document the current `secureStore-missing` no-write behavior.
- [ ] Config normalization must avoid surprising secure-store writes during read-like commands and tests, or the side effect must be isolated, explicit, and documented.
- [ ] Emergency Stop first-run must check the `enabled=false` secure-store write result before returning disabled first-run status.
- [x] Account `permissionsRef` admin commands must not silently initialize missing secure-store records in `set`, `unset`, or `reset`; missing records should fail closed unless the command is explicitly a repair/bootstrap operation.
- [ ] Existing global permission records with missing fields must either be repaired in secure store with a checked write and a warning such as `GLOBAL_PERMISSIONS_REPAIRED`, or the documented repair-warning behavior must be changed.
- [ ] Full validation must be first-run isolated so tests do not read, create, overwrite, or clear the operator's real global permissions Keychain record. Emergency Stop tests are now memory-isolated; global permissions paths still need isolation.
- [x] Secure-store permissions writes must avoid delete-before-add replacement semantics that can remove the previous permissions record if the follow-up add fails.
- [ ] Secure-store permission admin callers must preserve enough safe `writeSecureStore()` failure detail for users to distinguish write denial, timeout, missing `security`, invalid input, and verification failure without exposing secret values.
