# First Run Issues

All items are intentionally unchecked until the code, tests, and documentation
evidence are closed together.

- [ ] Global permissions first-run must check `writeSecureStore()` failure in `src/policy.mjs` instead of marking the in-memory policy as `secureStore` after an unverified write.
- [ ] Global permissions first-run must read back and verify the empty template after writing `email-connector.permissions.global/global`.
- [ ] Config normalization must avoid surprising secure-store writes during read-like commands and tests, or the side effect must be isolated, explicit, and documented.
- [ ] Emergency Stop first-run must either create the missing `enabled=false` secure-store record as documented or update the documented target behavior to match the current `first-run` status-only behavior.
- [ ] Account `permissionsRef` admin commands must not silently initialize missing secure-store records in `set`, `unset`, or `reset`; missing records should fail closed unless the command is explicitly a repair/bootstrap operation.
- [x] Existing global permission records with missing fields must either be repaired in secure store with a warning such as `GLOBAL_PERMISSIONS_REPAIRED`, or the documented repair-warning behavior must be changed.
- [ ] Full validation must be first-run isolated so tests do not read, create, overwrite, or clear the operator's real global permissions Keychain record. Emergency Stop tests are now memory-isolated; global permissions paths still need isolation.
- [x] Secure-store permissions writes must avoid delete-before-add replacement semantics that can remove the previous permissions record if the follow-up add fails.
- [x] Secure-store permissions writes must return enough safe failure detail for callers to distinguish write denial, timeout, missing `security`, invalid input, and verification failure without exposing secret values.
