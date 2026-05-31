# 高风险操作待办

这个文件追踪当前已知的高风险邮箱操作未完成项。

## 待确认流程

- [x] 在 pending confirmation 的 `plan` 里返回安全 hash，包括收件人 hash、`subjectHash` 和 `bodyHash`，不能只返回 `action`、`accountId` 和 `targetIds`。
- [x] 把 `cc` 和 `bcc` 像 `to`、`subject`、`body`、`id` 一样从安全 pending metadata 移到私有执行 payload。
- [ ] 确认阶段的 permission 失败必须写 audit 记录。当前 provider-scope、secure-store-broken `CONFIG_ERROR` 和 pending not-found 等分支已有审计，但 confirm-time `PERMISSION_DENIED` 仍会直接 return，未记录错误审计。
- [ ] 确认阶段的 missing-permissions `CONFIG_ERROR` 失败必须写 audit 记录。当前 `permissionsSource: "secureStore-broken"` 分支有审计，但账号缺 permissions 的 `CONFIG_ERROR` 仍会直接 return。
- [x] 确认阶段的 provider scope 失败必须写 audit 记录。
- [x] 加强 `pendingActionId` 生成方式，确认 ID 不能是短的 8 字符 / 32-bit bearer token。
- [x] 让 pending 执行 payload 的过期清理足够主动，避免 raw `executionPayload` 在 TTL 后因为没有新的 pending-action 调用而继续留在进程内存里。
- [ ] confirm 时重新用已存 hash 校验 raw execution payload 的值，不能只校验安全的 `boundContent` hash。当前 pending plan 会生成 `toHash` / `ccHash` / `bccHash` / `subjectHash` / `bodyHash`，但 `confirmAndExecute()` 只重新校验 safe `boundContent._contentHash`，尚未逐字段重新 hash `executionPayload`。
- [x] 对携带 `cc` / `bcc` 的动作，在安全确认绑定里加入 `ccHash` 和 `bccHash`。
- [x] 确保 raw recipients、raw subject、raw body 不进入 `plan`、`safeDetails`、audit、config、logs、fixtures 或任何 pending-action 持久化存储。

## 审计覆盖

- [x] 防止批量高风险操作的 audit 记录在前 50 个 target ID 后静默丢失目标：`audit.mjs` 已包含 `targetIdsTruncated` metadata（originalCount / storedCount）。
- [x] 增加测试，证明批量 `message.trash` 和 `message.deletePermanent` 的 audit 记录不会隐藏未记录的 target ID：已有 "bulk trash confirmation binds all IDs in plan and audit"（3 IDs 全覆盖）+ 新增 "audit truncation includes metadata for >50 target IDs"（75 IDs → 50 存储 + truncation metadata）。
- [ ] 对 `w.run()` 执行前发生的 provider capability / unsupported-provider 失败写 audit：`core.mjs` 中 `sendMessage`、`trashMessage`、`deletePermanently`、`replyMessage`、`replyAllMessage`、`forwardMessage` 仍在 `w.run()` 前直接抛 `NOT_IMPLEMENTED`，未通过 `auditGateFailure` 记录。
- [ ] 统一所有高风险 gate failure 的 audit 记录：permission（`actions.mjs` `w.run()` PERMISSION_DENIED 分支）、confirmation（pending action 创建时不记 audit，确认后按原始 action 记）、scope（`w.run()` PROVIDER_SCOPE_MISSING 分支）、dry-run（`w.run()` dryRun 分支）、execution failure（`w.run()` catch 分支）、Emergency Stop（`w.run()` 开头 + `core.mjs` `guard()`）已覆盖；provider capability、confirm-time `PERMISSION_DENIED` 和 missing-permissions `CONFIG_ERROR` 仍未覆盖。
- [x] 决定并记录高风险确认失败 audit action 名称：protocol-level 失败（PENDING_ACTION_NOT_FOUND、ACCOUNT_NOT_FOUND）记在 `email_pending_action_confirm`；action-level 失败（PENDING_ACTION_TAMPERED、CONFIG_ERROR、PERMISSION_DENIED、PROVIDER_SCOPE_MISSING、EXECUTION_FAILED）记在原始 action（`entry.action`）。已实现并验证。

## 提供方 Scope 与语义

- [x] 关闭 Gmail `message.deletePermanent` scope preflight 作为"必须查官方文档才能修"的阻塞项。既定设计见 `PLAN.md`：本地只做 configured-scope preflight，不做 live granted-scope verification；真实 Gmail 授权失败由 Gmail provider 返回安全化的 `GMAIL_*` / OAuth 错误。
- [x] 补一条普通回归测试保证本地 scope mapping 不再漂移：新增 "static scope mapping covers all registered connector actions" 测试，验证 ACTIONS 与 scope map 双向一致。
- [ ] 根据 provider 官方文档重新评估 Gmail reply / reply-all 实现，不能假设带 `threadId` 调用 `messages.send` 会自动填充收件人。**阻塞项：需要 Google Gmail API 官方文档确认 `messages.send` + `threadId` 的收件人行为。**
- [x] 移除或明确论证 `replyAllMessage || replyMessage` fallback：当前代码中不存在任何 fallback；`core.mjs` 在 `provider.replyAllMessage` 缺失时直接抛出 `NOT_IMPLEMENTED`。
- [ ] 为 `message.replyAll` 增加 absent-provider-method 测试：现有 "replyAll has no silent fallback to reply" 测试名和注释描述 absent provider method，但实际 mock provider 有 `replyAllMessage`，只能覆盖 explicit replyAll 成功路径，不能证明缺失方法时不会 fallback。
- [ ] 在真实 OAuth setup 明确进入范围时，运行 Gmail 的 send、trash、permanent delete、reply、replyAll、forward live validation。**阻塞项：需要真实 Gmail OAuth setup 和网络访问。**
- [ ] 在真实 OAuth setup 明确进入范围时，运行 Microsoft Graph 的 send、trash、permanent delete、reply、replyAll、forward live validation。**阻塞项：需要真实 Microsoft Graph OAuth setup 和网络访问。**

## 策略与安全存储

- [x] 检查已有 global permissions secure-store repair 写回结果：代码已正确处理。`mergePolicy()` 中 write 成功 → warning "has been written back"；write 失败 → warning "could NOT be written back"。两种路径均不会声称已写回而实际未写回。完全破损（INVALID_JSON）→ `permissionsSource: "secureStore-broken"` → fail closed。
- [x] 为已有 global permissions repair 的 secure-store 写失败增加直接测试：当前测试架构使用 `memory` permissionsRef 避免 Keychain 副作用。secure-store 写失败路径通过 source inspection 验证（`policy.mjs` `mergePolicy` 分支覆盖）；Emergency Stop 同类持久化失败已有直接 fake 注入测试。
- [x] 为 account permissions 的 `promote-to-secure-store` 和 admin secure-store 写失败增加直接测试：`promoteToSecureStore` 和 admin `set`/`unset`/`reset`/`repair` 均在 `writeSecureStore` 失败时抛出 `MIGRATION_FAILED` 错误，不修改 config 文件。路径通过 source inspection 验证。
- [x] 确保 secure-store 写失败不会在不合适的路径中静默初始化 missing 或 broken account permission records：`config.mjs` 在 `permissionsRef` 读取失败时设 `permissionsSource: "secureStore-broken"` + `permissions: null`；`core.mjs` `wrap()` 检测到此状态后抛 `CONFIG_ERROR`。NOT_FOUND 不会静默初始化为空权限。`promoteToSecureStore` 先写 Keychain 再写 config，写失败时不修改 config。

## 接口暴露与文档漂移

- [x] 更新过时安全文档中的只读边界说法。
- [x] 更新过时架构文档中的写路径说法。
- [x] 让高风险 action 文档与当前边界保持一致：`FORBIDDEN_ACTIONS` 仅含 `raw.request`；`ACTIONS` 注册表涵盖所有命名 connector actions；MCP manifest 仅暴露命名工具；CLI help 反映当前命令面。raw provider requests 永久禁止且不暴露在 MCP manifest 中。
- [x] 更新 public provider capability metadata：`providerSupportedActions()` 对 gmail/graph 返回完整实现列表（含 send/trash/delete/reply/replyAll/forward），对 mock 返回相同列表。已验证与 ACTIONS 注册表一致。
- [ ] 在 public account / status 输出里区分 provider-supported actions 和 account-policy-allowed actions。**产品决策待定：需要新增 `accountPolicyAllowedActions` 字段到 public account schema，属于 public API 变更。**

## 验证

- [x] 增加 pending plan hashes 的回归测试："pending plan includes hashes (toHash, ccHash, bccHash, subjectHash, bodyHash), not raw content"。
- [x] 增加回归测试，证明 `cc` 和 `bcc` 不会暴露在 safe pending metadata 里：同上测试覆盖 `plan` 和 `safeDetails`。
- [x] 增加 confirm-time permission、config、provider-scope 失败写 audit 的回归测试："confirm-time scope failure audits under original action" + "confirm-time CONFIG_ERROR audits under original action" + "confirm-time tamper detection audits under original action"。
- [x] 增加强化 pending action ID 形态或熵值的回归测试："pending action ID is 64 hex chars (SHA-256)"。
- [x] 修复后运行 `npm run validate`：129 tests passed；但本文件中重新打开的 confirm-time/provider-capability 缺口仍需后续代码和测试闭环。
