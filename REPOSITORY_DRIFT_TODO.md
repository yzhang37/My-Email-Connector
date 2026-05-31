# 仓库漂移待办

未勾选的条目需要在修复并拿到相应验证证据后再关闭。已经勾选的条目表示后续代码或文档修改以及验证已经关闭了对应问题。

## 当前条目

- [x] Gmail setup 曾经会创建没有 `accountSelectorRules` 的账号，但运行时账号解析只接受配置好的 selector 规则；生成的 smoke test 还会把 Gmail 地址当作 `--account` 使用。
- [x] README Quick Start 和 demo 配置曾经过时：文档命令使用 `demo@example.com`，但 `config/demo.accounts.json` 只配置了 `demo` / `demo mail` selector，并且缺少邮箱命令必需的账号权限。
- [ ] Pending confirmation 执行路径仍在最终 provider 执行阶段调用 `providerFor(entry.accountId)`，而 `providerFor()` 仍走 selector 规则匹配；虽然确认前已经按 `accountId` 做了直接账号查找，但 provider cache 获取阶段仍可能把 `accountId` 当 selector 使用。
- [x] `email_accounts_list` 的 provider capability 元数据曾经过时：Gmail 和 Microsoft Graph 只报告 `search`、`get`、`live-read`，但 provider/core surface 已经暴露具名写动作。当前 `listPublicAccounts()` 已返回 `providerSupportedActions`，覆盖 send/trash/delete/reply/replyAll/forward 等 connector actions。
- [x] MCP policy 输出 schema 曾经和实际结果漂移：`publicPolicy()` 返回 `reviewLabel` 和 `deletionCandidateLabel`，但 MCP policy schema 设置了 `additionalProperties: false` 且没有声明这些字段。当前 `policySchema()` 已声明这两个字段。
- [ ] Warning 输出契约仍需统一：当前源码里已经没有 `_warnings` 字段，但 search/get 可能返回 `warnings`，MCP search/get/message output schema 仍未声明该字段，且 `INSECURE_LOCAL_PERMISSION_STORE` warning builder 仍分散在 core/action wrapper。
- [x] 遗留的 `writeAllowlist` / `requiresConfirmation` public surface 曾与当前 per-account 模型冲突。当前源码中的 public policy、MCP schema 和 tool description 已改为 `allowedActions` / `confirmationRequired` / `deniedActions` 语义；剩余命中只在历史记录、计划说明或本 TODO/资源警告中作为旧问题记录存在。
- [x] Pending action 的绑定/输出曾没有完全符合双层设计。当前 plan 已返回 `toHash`、`ccHash`、`bccHash`、`subjectHash`、`bodyHash`，`cc` / `bcc` 已从 safe bound content 移到 private execution payload，confirm 时也会重新校验 raw execution payload 与 hash。
- [x] Secure-store 写入语义曾有风险：已有记录的 global permission repair 可能在不检查结果的情况下写入，账号权限 admin 路径也缺少写失败边界。当前 `writeSecureStore()` 使用 `add-generic-password -U`，global repair 会根据写入结果输出准确 warning，账号权限 admin/promote 路径会在写入失败时返回或抛出 `MIGRATION_FAILED`。
- [ ] Provider 参数处理不一致：Graph 的 `reply`、`replyAll`、`forward` 接收 `cc`，但没有发送 `ccRecipients`；Gmail 的 `forwardMessage` 接收 `messageId`，但没有使用它。
- [ ] Public account / status 输出仍只区分 provider-supported actions；如果调用方需要“当前账号策略允许的动作”，是否新增 `accountPolicyAllowedActions` 仍是 public API 产品决策。
- [x] 高风险 action 状态曾经在计划文档中漂移：代码已暴露 `reply`、`reply-all`、`forward`、`confirm`，后续文档也已改成当前 named connector action surface。
- [x] 长期文档曾经过时：`docs/architecture.md` 描述过旧 selector 行为并声称没有写路径；本地 skill 和 `SECURITY.md` 也曾把 connector 描述成 read-only。当前长文档已改为 policy-gated named connector actions。
- [x] OAuth onboarding 文档曾经过时：`docs/oauth-onboarding.md` 现在已经描述 Gmail setup wizard，Microsoft Graph 仍保持手动流程。
- [ ] 测试 helper 会给缺少 permissions 的账号自动注入权限，从而掩盖真实配置失败；demo/setup 风格的缺权限问题可能因此被测试隐藏。
- [x] Emergency Stop 依赖注入曾经不一致：`createConnector()` 支持注入 emergency-stop 依赖，但 `actionWrapper` 直接 import 默认 emergency-stop 模块。当前 action wrapper 已能接收核心层注入的 Emergency Stop gate。

## Provider Capability 元数据细节

- [x] `listPublicAccounts()` 不再从旧 `providerCapabilities()` 返回公开 `capabilities` 元数据；当前字段名是 `providerSupportedActions`。
- [x] 旧输出曾把 mock 账号报告为 `search`、`get`、`offline-test`；当前 mock 返回与 connector action registry 对齐的 provider-supported action 列表。
- [x] 旧输出曾把 Gmail 和 Microsoft Graph 账号只报告为 `search`、`get`、`live-read`；当前 Gmail/Graph 返回完整 provider-supported connector action 列表。
- [x] Gmail 和 Microsoft Graph provider 已暴露写能力 connector 方法，例如 `sendMessage`、`trashMessage`、`replyMessage`、`replyAllMessage`、`forwardMessage`。
- [x] 旧风险是调用方用账号列表判断账号支持能力时，会被误导为 Gmail/Microsoft Graph 只读；当前 `providerSupportedActions` 已避免这个 read-only 误报。
- [x] 公开 capability 元数据已改为反映 provider 支持的 connector actions。
- [x] 当前字段名和文档保持了 provider 支持能力与账号策略授权的区分：provider 可以支持 `send`，但具体账号仍可能因为 permissions、scope preflight、confirmation、dry-run 或 provider failure 拒绝执行。

## 验证备注

- [x] 修复后重跑静态语法检查。
- [x] 对每个已修复 drift 条目重跑对应的 targeted unit/regression tests。
- [x] 只有在理解并接受 Keychain 副作用时，才运行 `npm run validate`。
- [ ] 不要声称 live Gmail 或 Microsoft Graph 写操作已闭环，除非真实 OAuth-backed provider 调用确实已经跑过。
- [x] 2026-05-31 本轮状态复核使用静态源码、文档和测试引用检查；没有运行新的 live Gmail、Microsoft Graph 或 Keychain 验证。
