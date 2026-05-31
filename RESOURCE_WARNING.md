# 资源警告清单

本文件记录 2026-05-31 全仓库静态审计发现的兼容残留、过时设计、未使用代码、输出契约漂移、文档漂移和高风险未闭环项。

未勾选的条目保持未完成状态，直到代码、测试和文档一起修复并有明确验证证据。

审计范围：当前工作树的源码、测试、配置示例、README、docs、skills、PLAN、TODO 清单和实验记录。

审计限制：本次记录基于静态检查和引用关系检查，没有执行 live Gmail、Microsoft Graph、OAuth、Keychain 或真实邮箱操作。不要把本文件当作 live-provider 验证结果。

重要边界：`raw.request` 不是应删除的兼容残留。它是安全兜底，表示裸 provider API 逃逸口必须永久禁止。

## 16 类问题总览

- [x] `alias` 兼容层残留已清理到当前契约边界：当前代码和当前态文档只认 `accountId` 与 `accountSelectorRules`；剩余命中是“legacy alias removed / 不参与 selector”的回归或说明。
- [x] `accountNames` 未来字段不再作为当前契约字段维护；当前源码、测试和当前态长文档没有把它写成有效配置字段，剩余命中只在历史实验记录中。
- [x] 旧的 `writeAllowlist` / 全局 `requiresConfirmation` 曾暴露在 policy、MCP schema 和 tool 描述里；当前源码里的 public policy、MCP schema 和 tool description 已使用 per-account permissions 语义，剩余命中是历史记录或 TODO 说明。
- [x] 普通写命令里的 `--confirm` / `input.confirm` / `confirmed` 直通曾是旧路径；当前普通 send/reply/forward/trash/delete 不再传 confirm，`actionWrapper` 也不再接收无效 `confirmed` 参数，`--confirm` 只保留给 `draft-delete` 和 permissions 子命令语义。
- [ ] warning 形态和 warning builder 仍需统一：当前源码已没有 `_warnings` 字段，但 `warnings` 字段未被 MCP search/get/message schema 稳定声明，`INSECURE_LOCAL_PERMISSION_STORE` 逻辑仍在 core 和 action wrapper 中重复。
- [x] 明确死 export：`safeResult`、`isPendingActionValid` 曾经存在；当前源码已无这些符号，剩余命中只在本资源清单中。
- [x] `getMessageMeta` provider surface 曾没有真实外部调用；当前 Gmail/Graph provider 已无该方法，mock 中仅剩内部 state helper。
- [x] CLI 里 `emergency-stop` 和 `status` 分支曾重复；当前只保留 parseArgs 前的一段处理分支。
- [ ] permissions resolver 里 `warnings` 空数组和 `inferSource()` 注释已经过时，实际 `_source` 没被用来推断。
- [x] `New Plan.md` 曾是明确废弃的方案文件；当前仓库根目录已无该文件。
- [ ] MCP output schema 跟实际输出不一致：search/get/message 可能返回 warning，但 schema 没声明；public policy schema 漏字段的问题已经关闭。
- [x] `email_accounts_list` 的 provider capabilities 曾像 read-only：Gmail/Graph 只报 `search/get/live-read`。当前公开字段已改为 `providerSupportedActions`，并覆盖 send/trash/delete/reply/replyAll/forward。
- [x] 长文档/skill 曾说 read-only、旧 selector 规则、无 write path；当前已同步为 policy-gated named connector actions。
- [x] TODO 文件本身曾有过时条目，例如 `REPOSITORY_DRIFT_TODO.md` 的部分已修项未关闭；当前已按本轮源码/文档复核同步关闭。
- [ ] pending confirmation 仍有设计漂移：短 pending id、plan hash、`cc/bcc` 暴露边界、confirm-time raw payload hash 和最终 provider 执行阶段 selector/accountId 混用风险已关闭；confirm-time permission/config audit 和 provider capability audit 仍未闭合。
- [ ] provider 高风险项仍有未闭环：Gmail reply/replyAll/forward 语义仍需官方/真实 provider 验证，Graph reply/replyAll/forward 的 `ccRecipients` 参数处理仍未修复，live Gmail/Microsoft Graph 写操作仍未跑过。

## 最高优先级

- [ ] 统一 warning 输出契约。
  - 位置：`src/actions.mjs`、`src/core.mjs`、`src/mcp-server.mjs`、`src/permissions.mjs`、`test/run-tests.mjs`、`PLAN.md`、`Per-Account Permissions Plan.md`。
  - 问题：search/get 和写路径都可能返回 `warnings`，但字段位置和 schema 覆盖还没有统一；历史 `_warnings` 字段已从源码中消失。
  - 影响：调用方必须猜字段名；MCP schema 也不能准确描述实际输出；安全提示例如 `INSECURE_LOCAL_PERMISSION_STORE` 可能被调用方漏读。
  - 修复：定义统一公开字段，建议全部使用顶层 `warnings`；抽出共享 warning builder/response helper；同步测试和 MCP output schema。
  - 验证：覆盖 search、get message、label/draft read、write dry-run、write success、本地权限 warning。

- [x] 删除旧 `writeAllowlist` / 全局 `requiresConfirmation` 策略残留。
  - 位置：`src/policy.mjs`、`src/core.mjs`、`src/mcp-server.mjs`、历史实验记录。
  - 问题：旧问题是 public policy、默认 policy、MCP 描述和历史记录仍会让维护者看到旧字段；当前运行时 public surface 已清掉旧字段，退役的完成日志已删除，历史实验记录不代表当前契约。
  - 影响：调用方和维护者会以为 write allowlist 仍参与权限决策；权限模型被双轨化，容易修错位置。
  - 修复：运行时 public output、schema、tool description 已只保留 per-account permissions 语义；历史记录中保留旧字段时按历史上下文阅读。
  - 验证：源码搜索显示 `writeAllowlist` / `requiresConfirmation` 不再出现在 public policy、MCP schema 或 tool description 中。

- [x] 删除普通写命令的无效 `confirm` 直通参数。
  - 位置：`src/actions.mjs`、`src/core.mjs`、`src/cli.mjs`。
  - 问题：旧问题是 `actionWrapper` 接收 `confirmed = false` 但不使用，且普通写命令传 `confirm` 会让人误以为可绕过 pending confirmation。
  - 影响：用户和程序员会误以为 `--confirm` 可以直接确认普通写动作；真实确认机制是 pending action。
  - 修复：普通写命令已不再传 `confirm`；保留并区分 `permissions --confirm` 和 `draft-delete --confirm`；高风险确认只走 `email_pending_action_confirm` / `confirm --id`。
  - 验证：源码搜索显示普通 send/reply/reply-all/forward/trash/delete-permanent 路径不再传 `confirm`。

- [x] 清理 legacy `alias` 兼容层。
  - 位置：`test/run-tests.mjs`、历史记录，以及任何仍出现 legacy alias 语义的文档。
  - 问题：旧状态是运行时代码已改为只读取 `accountId`，但测试/历史记录里仍有 legacy alias 语义，容易误导后续清理。
  - 影响：实验期无调用方时继续保留会扩大配置契约；`accountId` 与 selector 规则的边界被旧概念污染。
  - 修复：当前配置只接受 `accountId` 和显式 `accountSelectorRules`；Gmail setup 回归测试验证不再写 `alias`；README、architecture、skill、中文规则只把 legacy alias 写作非 selector / 非身份字段。
  - 验证：`rg` 当前态源码、测试、README、docs、skill 和配置样例未发现仍把 `alias` 当作有效身份或 selector 字段的用法；命中仅是 legacy removed/current-boundary 说明。

- [x] 清理 `accountNames` 未来字段残留。
  - 位置：`test/run-tests.mjs`、历史记录，以及任何仍出现 `accountNames` 语义的文档。
  - 问题：旧状态是仓库仍维护“`accountNames` 被忽略”的测试或历史描述。
  - 影响：没有实际语义的字段会诱导调用方配置它，也让 selector 规则设计显得不稳定。
  - 修复：当前源码、测试、README、skill、architecture 和配置样例不再把 `accountNames` 写成当前字段。
  - 验证：当前态文档和源码搜索无 `accountNames` 命中；历史实验记录仍保留历史事实。

## 代码死角和未使用代码

- [x] 删除明确未使用 export：`safeResult`。
  - 位置：`src/core.mjs`。
  - 问题：旧问题是静态引用计数为 0。
  - 影响：误导维护者以为存在统一 safe result 包装层。
  - 修复：当前源码已无 `safeResult` 符号。
  - 验证：全仓库搜索只剩本清单记录。

- [x] 删除明确未使用 export：`isPendingActionValid`。
  - 位置：`src/pending-actions.mjs`。
  - 问题：旧问题是静态引用计数为 0。
  - 影响：暴露了未被产品表面使用的 pending action 检查 API。
  - 修复：当前源码已无 `isPendingActionValid` 符号；如果未来需要状态查询，重新设计正式 command/schema。
  - 验证：全仓库搜索只剩本清单记录。

- [ ] 收回只在模块内部使用的 export。
  - 位置：`src/config.mjs` 的 `resolveAccount`，`src/gmail-setup.mjs` 的 `exchangeCodeForTokens`，`src/audit.mjs` 的 `createAuditor`，`src/sequence-matcher.mjs` 的 `createKmpSequenceMatcher`，`src/permissions.mjs` 的 `explainConfirmationRequired`。
  - 问题：这些函数目前没有外部调用，或者只在模块内部/测试设计中间接存在。
  - 影响：公共模块边界过宽，后续会把内部实现误当作稳定 API。
  - 修复：除非测试或注入机制确实需要公开，否则改为非 export；对应测试改走真正公共接口。
  - 验证：导出列表最小化；测试仍覆盖实际行为。

- [x] 删除或正式使用 provider `getMessageMeta`。
  - 位置：`src/providers/mock.mjs`、`src/providers/gmail.mjs`、`src/providers/microsoft-graph.mjs`。
  - 问题：旧问题是 provider 都实现了 `getMessageMeta`，但 core 路径没有调用；当前 Gmail/Graph provider 已无该方法，mock 中只剩内部 state helper。
  - 影响：provider surface 变大，容易让人以为存在独立 meta-read 能力。
  - 修复：外部 provider surface 已收窄；未新增正式 command。
  - 验证：搜索显示 `getMessageMeta` 只在 mock state 内部使用。

- [x] 删除 CLI 不可达重复分支。
  - 位置：`src/cli.mjs`。
  - 问题：旧问题是 `emergency-stop` 和 `status` 在 `parseArgs` 前后各处理一次；后半段不可达。
  - 影响：后续改一个分支可能漏另一个，制造行为分裂。
  - 修复：当前只保留 parseArgs 前的一段清晰分支。
  - 验证：源码搜索显示后半段只剩注释提醒，没有第二个执行分支。

- [ ] 清理 `permissions.mjs` 中未使用 warning/source 推断管线。
  - 位置：`src/permissions.mjs`。
  - 问题：`resolveEffectivePermissions()` 返回 `warnings` 但当前不填充；`inferSource()` 注释说“现在都是 inline/local”，但系统已经有 secure-store/local-file 来源。
  - 影响：权限来源解释不可信，warning 责任分散。
  - 修复：要么删除 unused warnings，要么让它成为唯一权限 warning 来源；`inferSource()` 应读取 `_source` 或删除。
  - 验证：permissions evaluate/show 输出来源准确。

## 输出和 schema 漂移

- [ ] 修正 MCP search/get output schema。
  - 位置：`src/mcp-server.mjs`、`src/core.mjs`、`src/actions.mjs`。
  - 问题：search/get/message 实际可能返回 `warnings`，但 schema 没声明；旧 `_warnings` 形态已经不在源码中。
  - 影响：MCP 客户端无法按 schema 消费 warning。
  - 修复：先统一 warning 字段，再同步 search/get/read/write output schema。
  - 验证：MCP tools/list schema 与实际 structuredContent 一致。

- [x] 修正 public policy schema。
  - 位置：`src/core.mjs`、`src/mcp-server.mjs`。
  - 问题：旧问题是 `publicPolicy()` 返回 `reviewLabel`、`deletionCandidateLabel`，而 MCP policy schema 没声明这些字段且 `additionalProperties: false`。
  - 影响：schema 与实际输出冲突。
  - 修复：`policySchema()` 当前已声明 `reviewLabel` 和 `deletionCandidateLabel`。
  - 验证：源码核对 `publicPolicy()` 与 `policySchema()` 字段一致。

- [x] 修正 `email_accounts_list` provider capability 元数据。
  - 位置：`src/config.mjs`、`src/providers/*`、`src/core.mjs`。
  - 问题：旧问题是 Gmail 和 Microsoft Graph 只报告 `search`、`get`、`live-read`，但 core/provider 已有 send/trash/reply/replyAll/forward/delete 等方法。
  - 影响：调用方会误判账号是 read-only，或把 provider 支持能力和账号权限允许能力混在一起。
  - 修复：公开字段已改成 `providerSupportedActions`，并覆盖具名 connector actions；是否新增 `accountPolicyAllowedActions` 仍是单独 public API 决策。
  - 验证：`src/config.mjs` 与 `src/mcp-server.mjs` schema 均使用 `providerSupportedActions`。

## pending confirmation 和高风险动作

- [x] 强化 `pendingActionId` 生成。
  - 位置：`src/pending-actions.mjs`。
  - 问题：旧问题是 ID 为 sha256 后截断 8 字符，约 32-bit bearer token。
  - 影响：确认 ID 强度不足。
  - 修复：当前 ID 为 64 位 hex 字符串，测试覆盖旧 8 字符格式已消失。
  - 验证：`pending action ID is 64 hex chars (SHA-256)` 回归测试。

- [x] pending confirmation plan 返回安全 hash。
  - 位置：`src/pending-actions.mjs`、`src/actions.mjs`、`src/core.mjs`。
  - 问题：旧问题是 plan 只返回 action、accountId、targetIds，没有暴露安全 hash。
  - 影响：用户无法在确认前核对关键内容绑定。
  - 修复：plan 当前返回 `toHash`、`ccHash`、`bccHash`、`subjectHash`、`bodyHash`，不返回明文 subject/body/recipient。
  - 验证：`pending plan includes hashes (toHash, ccHash, bccHash, subjectHash, bodyHash), not raw content` 回归测试。

- [x] 移走 pending safe metadata 中的 `cc` / `bcc` 明文。
  - 位置：`src/actions.mjs`、`src/pending-actions.mjs`、`src/core.mjs`。
  - 问题：旧问题是只把 `to`、`subject`、`body`、`id` 移入 execution payload，`cc`/`bcc` 可能留在 safe bound content。
  - 影响：安全边界不一致，bcc 尤其不应作为 safe metadata 暴露。
  - 修复：`cc`/`bcc` 当前也只保存在 private execution payload，并返回 hash。
  - 验证：pending plan/safeDetails 回归测试覆盖 raw cc/bcc 不外露。

- [x] confirm 执行时重新校验 raw execution payload 与 hash。
  - 位置：`src/core.mjs`、`src/pending-actions.mjs`。
  - 问题：旧问题是主要校验 boundContent hash，没有完整重新校验 raw execution payload 字段。
  - 影响：两层 pending 设计没有完全闭合。
  - 修复：`verifyPendingActionIntegrity()` 当前重新校验 safe `boundContent._contentHash`，也逐字段重新 hash `executionPayload` 的 `to` / `cc` / `bcc` / `subject` / `body` 并同 `_toHash` / `_ccHash` / `_bccHash` / `_subjectHash` / `_bodyHash` 比对；`confirmAndExecute()` 在 provider 执行前调用它。
  - 验证：`pending execution payload integrity rejects raw field hash mismatches` 和 `confirmAndExecute rejects raw execution payload tampering before provider execution` 覆盖 raw payload tamper。

- [ ] confirm-time gate failure audit 不完整。
  - 位置：`src/core.mjs`。
  - 问题：旧问题是 confirm 阶段的 permission/config/provider-scope 等失败路径不都写 audit。
  - 影响：高风险动作的失败证据不完整。
  - 修复：当前 scope、secure-store-broken config-ref、pending not-found、dry-run、execution failure、Emergency Stop 等路径已有 audit 覆盖；confirm-time `PERMISSION_DENIED`、missing-permissions `CONFIG_ERROR` 和 provider capability pre-run failure 仍未覆盖。
  - 验证：`confirm-time scope failure audits under original action` 和部分 config-ref/tamper 回归已覆盖，但仍需新增 permission denied、missing permissions 和 absent-provider-method audit 回归。

- [x] 删除或明确禁止 `replyAllMessage || replyMessage` fallback。
  - 位置：`src/core.mjs`。
  - 问题：旧问题是 reply-all provider 方法不存在时可能退化成 reply。
  - 影响：语义从“回复全部”悄悄变成“回复”，高风险动作不能静默降级。
  - 修复：当前 replyAll 必须要求 provider 明确支持 `replyAllMessage`；不支持就失败。
  - 验证：`replyAll has no silent fallback to reply` 回归测试。

- [x] 关闭 Gmail permanent-delete scope preflight 作为外部事实阻塞项。
  - 位置：`PLAN.md`、`HIGH_RISK_ACTION_TODO.md`、`src/scope-check.mjs`、`test/run-tests.mjs`。
  - 问题：旧 TODO 把 Gmail `message.deletePermanent` 的本地 configured-scope 映射写成“必须查官方文档才能修”，但 `PLAN.md` 已经接受三层诊断模型：connector permission errors、configured provider-scope preflight、actual provider failures；不做 live granted-scope verification 或 provider 401/403 normalization。
  - 影响：后续 Coder 会把一个已被产品决策重定向的问题重新扫成“外部事实 blocker”。
  - 修复：清单已改为不再把 Gmail scope 官方事实当作本地代码修复阻塞；真实 Gmail 授权失败以 provider 返回的安全化 `GMAIL_*` / OAuth 错误为准。
  - 验证：静态核对 `PLAN.md` 中 2026-05-30 决策和风险说明；如果保留 configured-scope 静态映射，只需要普通回归测试防止本地表和文档漂移，不需要把 live Gmail scope 事实当作本地闭环前置条件。

- [ ] 重新核对 Gmail reply / replyAll / forward 语义。
  - 位置：`src/providers/gmail.mjs`。
  - 问题：当前通过 `messages.send` 加 threadId/headers 构造回复，forward 接受 messageId 但不读取原信内容。
  - 影响：live provider 语义可能与用户预期不一致。
  - 修复：按 Gmail 官方 API 行为确认；必要时调整实现或文档命名。
  - 验证：需要真实 OAuth-backed Gmail live validation 才能关闭。

- [ ] 修正 Graph reply/replyAll/forward 参数处理。
  - 位置：`src/providers/microsoft-graph.mjs`。
  - 问题：core/CLI 接收 `cc`，Graph reply/replyAll/forward 当前 TODO 指出没有完整传 `ccRecipients`。
  - 影响：用户传入 cc 可能被忽略。
  - 修复：按 Microsoft Graph API 要求传参，或者在 connector 层拒绝不支持参数。
  - 验证：provider-specific 单测或 live Graph validation。

- [x] 处理 bulk high-risk audit targetIds 截断。
  - 位置：`src/audit.mjs`、`src/core.mjs`。
  - 问题：旧问题是 audit 只保留前 50 个 targetIds，没有 truncation metadata。
  - 影响：批量 trash/deletePermanent 的审计记录可能隐式丢失目标。
  - 修复：`audit.mjs` 当前添加 `targetIdsTruncated` metadata（originalCount / storedCount）。
  - 验证：`audit truncation includes metadata for >50 target IDs` 回归测试。

## secure store 和 first-run 行为

- [x] 修正 permissions secure-store delete-before-add 写入语义。
  - 位置：`src/secure-store.mjs`、`src/permissions-cli.mjs`。
  - 问题：旧问题是 permissions secure-store 写入先 `delete-generic-password`，再 `add-generic-password -U`。
  - 影响：如果 add 失败，旧权限记录可能已经被删。
  - 修复：当前 `writeSecureStore()` 使用 `security add-generic-password -U`，不先删除旧记录。
  - 验证：源码核对 `src/secure-store.mjs` 写入命令；未运行真实 Keychain 写入。

- [x] 检查 account `permissionsRef` admin 命令是否不应自动初始化缺失记录。
  - 位置：`src/permissions-cli.mjs`。
  - 问题：旧问题是 `readOrInitKeychainPermissions()` 对 NOT_FOUND 返回 null，让 set/unset/reset 初始化默认权限。
  - 影响：缺失 secure-store 记录可能被普通管理命令静默重建。
  - 修复：当前 `readOrInitKeychainPermissions()` 对 `NOT_FOUND` 返回 `CONFIG_ERROR`；只有 repair 路径直接写默认记录。
  - 验证：源码核对 `src/permissions-cli.mjs`；未运行真实 Keychain。

- [x] 保持 global permissions repair 写入验证测试。
  - 位置：`src/policy.mjs`、`PLAN.md`、`test/run-tests.mjs`。
  - 问题：旧问题是已有 global permissions 记录缺字段时，repair 写回结果和 warning 准确性仍需闭环。
  - 影响：TODO 与代码状态不一致会误导修复。
  - 修复：`mergePolicy()` 当前检查 `writeSecureStore()` 结果，写成功和失败会输出不同的结构化 warning，不会把未持久化 repair 报成成功。
  - 验证：源码核对 `src/policy.mjs`，旧 first-run 清单内容已过渡到 `PLAN.md`；未运行真实 Keychain。

- [x] 明确 Emergency Stop first-run 行为。
  - 位置：`src/emergency-stop.mjs`、`PLAN.md`、`Per-Account Permissions Plan.md`。
  - 问题：旧清单把 missing first run 写成 status-only，但当前 macOS 路径会尝试写入 disabled 记录，写失败返回 `_status: "first-run-write-failed"` 并 fail closed；测试环境使用内存状态。
  - 影响：旧 TODO 与当前行为不一致。
  - 修复：旧 first-run 清单内容和 per-account 计划已按当前行为更新；损坏记录仍不自动修复。
  - 验证：最近全量验证为 `npm run validate` 132 tests，覆盖 Emergency Stop first-run 写失败和内存隔离。

- [x] 让 full validation first-run 隔离。
  - 位置：`test/run-tests.mjs`、`PLAN.md`。
  - 问题：旧问题是验证套件可能触达真实 macOS Keychain global permissions/Emergency Stop 记录。
  - 影响：本地测试不够隔离，有副作用风险。
  - 修复：当前 `EMAIL_CONNECTOR_TEST` 下 global permissions 默认使用 memory，测试 helper 也显式设置 memory permissionsRef；Emergency Stop 测试使用内存状态或注入 fake。
  - 验证：旧 first-run 清单内容已过渡到 `PLAN.md`；最近全量验证为 `npm run validate` 132 tests。

## 文档、清单和项目状态漂移

- [x] 同步 README、SECURITY、skill、architecture 中的 read-only 旧说法。
  - 位置：`README.md`、`SECURITY.md`、`skills/email-connector/SKILL.md`、`docs/architecture.md`。
  - 问题：部分长文档或 skill 曾使用旧只读边界、旧写路径边界或旧 selector 说法。
  - 影响：调用方和后续 agent 会按错误边界操作。
  - 修复：统一描述为 policy-gated named connector actions；raw provider request 仍禁止。
  - 验证：全仓库搜索 `read-only`、`no mailbox write path`、`accountNames`、`alias`，只留下历史记录或明确说明。

- [x] 同步 OAuth onboarding 文档。
  - 位置：`docs/oauth-onboarding.md`、`docs/gmail-setup.md`、`README.md`。
  - 问题：部分文档曾表达旧 OAuth onboarding 状态或只读 setup 语义不清。
  - 影响：操作者可能不知道 Gmail setup wizard 已存在，或误以为 write scope 已完成 live 验证。
  - 修复：Gmail setup wizard 已存在；Microsoft Graph 仍手动；Gmail setup 默认 readonly，写动作需扩大 scope。
  - 验证：文档和 `src/gmail-setup.mjs` 输出一致。

- [x] 清理或归档 `New Plan.md`。
  - 位置：`New Plan.md`。
  - 问题：旧状态是该文件明确写着已废弃但仍在仓库根目录。
  - 影响：新维护者可能把废弃计划当成待做计划。
  - 修复：当前仓库根目录已无 `New Plan.md`，历史上下文保留在 `EXPERIMENTS.md`。
  - 验证：`ls -1` 未显示 `New Plan.md`。

- [x] 更新 `REPOSITORY_DRIFT_TODO.md` 中已经被当前代码修掉的旧项。
  - 位置：`REPOSITORY_DRIFT_TODO.md`。
  - 问题：清单曾说 Gmail setup 没有 `accountSelectorRules`、demo config 缺 permissions 等，但当前代码/配置已经修过。
  - 影响：修复人员会重复处理已关闭问题。
  - 修复：已关闭项已勾选，未闭环项继续保留。
  - 验证：清单每条都能在当前工作树复现。

- [x] 将已完成的 first-run 旧项过渡到 `PLAN.md`。
  - 位置：`PLAN.md`、`src/policy.mjs`。
  - 问题：global permissions first-run 自动写入说法与当前 `secureStore-missing` bootstrap 路径不一致。
  - 影响：TODO 与代码状态冲突。
  - 修复：旧 `FIRST_RUN_ISSUES.md` 内容已合并到 `PLAN.md` 的已完成状态，旧清单随后退役删除。
  - 验证：first-run 相关闭环由 `PLAN.md`、`EXPERIMENTS.md` 和 129-test validation 记录承接。

- [ ] 更新 `HIGH_RISK_ACTION_TODO.md` 与当前实现状态。
  - 位置：`HIGH_RISK_ACTION_TODO.md`、`src/core.mjs`、`src/providers/*`。
  - 问题：旧问题是该清单需要跟随代码修复实时关闭，避免变成第二份过时计划。
  - 影响：高风险动作修复范围不清。
  - 修复：当前 `HIGH_RISK_ACTION_TODO.md` 已关闭 raw execution payload hash；confirm-time permission/missing-permissions audit、provider capability audit 和 absent-provider-method test 等未闭环项仍保持打开。
  - 验证：本轮静态核对 `HIGH_RISK_ACTION_TODO.md` 与 `PLAN.md`、`REPOSITORY_DRIFT_TODO.md`、`src/core.mjs`、`src/pending-actions.mjs` 和测试引用。

- [x] 整理 `PLAN.md` 中历史和当前行为的边界，并退役旧完成日志。
  - 位置：`PLAN.md`、历史完成日志。
  - 问题：旧完成日志曾包含旧 `accountNames`、`writeAllowlist` 等描述；`PLAN.md` 当前行为曾仍有旧 allowlist/compat 语义。
  - 影响：当前目标与历史完成记录容易混读。
  - 修复：PLAN 已按当前目标收口；旧完成日志的产品完成内容已并入 PLAN，文件已删除。
  - 验证：读 PLAN 不会得到旧权限模型。

## 测试和验证债

- [x] 删除维护旧兼容行为的测试。
  - 位置：`test/run-tests.mjs`。
  - 问题：旧状态是测试仍覆盖 legacy alias、accountNames ignored、alias conflict 等行为。
  - 影响：测试会阻止删除无用兼容层。
  - 修复：当前测试改为新契约：只接受 `accountId` 和 `accountSelectorRules`；剩余 legacy alias 命中是 Gmail setup 不写 alias 的回归说明。
  - 验证：`rg` 当前测试文件未发现 `accountNames`，`alias` 只在 `parsed.accounts[0].alias === undefined` 和 “legacy alias removed” 回归中出现。

- [ ] 修复 test helper 自动注入 permissions 掩盖真实配置错误的问题。
  - 位置：`test/run-tests.mjs`。
  - 问题：测试 helper 会给缺 permissions 的账号自动补权限。
  - 影响：demo/setup 类缺权限问题可能被测试遮住。
  - 修复：默认不自动补，或只在明确 opt-in 的测试 fixture 中补。
  - 验证：缺 permissions 的配置应触发 CONFIG_ERROR。

- [ ] 补全 schema/output drift regression。
  - 位置：`test/run-tests.mjs`、`src/mcp-server.mjs`。
  - 问题：当前测试更偏行为，schema 与 structuredContent 一致性缺回归。
  - 影响：以后还会出现 schema 与实际输出分裂。
  - 修复：增加 MCP tools/list schema 与实际结果字段一致性测试。
  - 验证：warning、policy、account capabilities、message output 都覆盖。

- [ ] live Gmail / Microsoft Graph validation 不能用 mock 替代。
  - 位置：`PLAN.md`、`HIGH_RISK_ACTION_TODO.md`。
  - 问题：send/trash/delete/reply/replyAll/forward 仍缺真实 provider 验证。
  - 影响：provider adapter 可能只在 mock 下通过。
  - 修复：准备真实 OAuth、测试邮箱、可回滚验证计划，再执行 live validation。
  - 验证：分别记录 Gmail 和 Graph 的真实调用结果、scope、失败码和副作用。

## 架构/设计模式缺陷补充

- [ ] 配置解析、权限解析和 secure-store I/O 混在同一条 normalization 路径里。
  - 位置：`src/config.mjs`、`src/policy.mjs`、`src/permissions-cli.mjs`、`src/emergency-stop.mjs`、`test/run-tests.mjs`。
  - 问题：`loadConfig()` / `normalizeConfig()` 会调用 `mergePolicy()`，而 `mergePolicy()` 会读 secure store，部分 repair 路径还会写 secure store；账号 `permissionsRef` 也在 `normalizeAccount()` 里直接读取 secure store。
  - 影响：看起来像“纯解析”的代码实际有外部 I/O 和潜在写副作用；测试只能靠全局 `EMAIL_CONNECTOR_TEST` 绕开；CLI 的 `readRawConfig()` 为了拿 raw JSON 也会触发 `loadConfig()` 的副作用。
  - 修复：拆成三层：纯 JSON parse/schema validation、纯 normalize/compile、runtime resolve policy/permissions。secure-store 读写只能发生在明确的 runtime resolve 或 admin command 中。
  - 验证：单测调用 `normalizeConfig()` 不应触达 Keychain；admin CLI 写路径必须显式验证 secure-store 结果。

- [ ] 动作定义没有单一来源，新增 action 要改很多地方。
  - 位置：`src/policy.mjs`、`src/scope-check.mjs`、`src/core.mjs`、`src/mcp-server.mjs`、`src/cli.mjs`、`src/providers/*`、`test/run-tests.mjs`。
  - 问题：同一个 action 同时散落在 `ACTIONS`、`isReadAction()`、scope map、core method、pending `executeAction()` switch、MCP route、MCP descriptor/schema、CLI dispatch/help、provider 方法和测试里。
  - 影响：任何新增/改名/删除 action 都容易漏改一层，导致权限、scope、MCP、CLI、provider 或 pending confirm 行为分裂。
  - 修复：建立中心 action registry，至少包含 action id、读写/破坏性分类、provider method、scope requirement、MCP tool name、CLI command、输入输出 schema、是否支持 pending confirm。
  - 验证：MCP tools、CLI commands、scope map、provider capability 和 pending executor 都从同一 registry 派生或被一致性测试覆盖。

- [ ] 读路径和写路径 gate 管线分裂。
  - 位置：`src/core.mjs`、`src/actions.mjs`、`src/policy.mjs`。
  - 问题：label/draft/read-like actions 走 `actionWrapper().read()`；多数写动作走 `actionWrapper().run()`；`search()` / `getMessage()` 在 `core.mjs` 手写 purpose、scope、permission、audit、warning；`confirmAndExecute()` 又手写一套确认期 gate。
  - 影响：同一类 gate 在多处复制，warning 形态、audit 结果、scope 错误、permission 错误很容易不一致。
  - 修复：抽一个统一 action pipeline：resolve account、purpose、Emergency Stop、permissions、scope、dry-run/pending、provider call、audit、warnings、response envelope 都在同一层处理。
  - 验证：search/get/listLabels/write/confirm 的 gate failure 结果和 audit 形态一致。

- [x] 修正 pending confirmation 最终执行阶段的 account selector / account identity 混用。
  - 位置：`src/core.mjs`、`src/config.mjs`、`src/actions.mjs`。
  - 问题：`providerFor(accountSelector)` 接收 selector；pending confirm 先按 `entry.accountId` 直接查 account，又调用 `providerFor(entry.accountId)`，但设计上 `accountId` 不是 selector rule。
  - 影响：只要 accountId 没有被列入 `accountSelectorRules`，确认执行可能走到错误路径或依赖额外 fallback；身份字段和用户输入字段的边界不牢。
  - 修复：`providerFor()` 继续只接收外部 selector 并委托 `getAccount()`；新增 `providerForAccount(account)` 给内部流程使用；`confirmAndExecute()` 最终执行阶段用已解析的 account object 创建 provider，不再调用 `providerFor(entry.accountId)`；confirm 阶段只按 enabled exact accountId 找 pending account。
  - 验证：`pending confirm resolves provider by internal accountId, not selector text` 覆盖 accountId 不在 selector rules 时 pending confirm 仍能执行；既有 `accountId does not participate in selector matching` 覆盖外部选择仍不能用 accountId。

- [ ] audit 和 pending action 是模块级全局状态，不属于 connector 实例。
  - 位置：`src/audit.mjs`、`src/pending-actions.mjs`、`src/core.mjs`、`test/run-tests.mjs`。
  - 问题：audit trail 是模块级 `trail`，pending actions 是模块级 `Map`；`createConnector()` 多实例共享同一 audit/pending store。
  - 影响：测试和多个 MCP client/connector 实例之间可能互相污染；pending action 的生命周期不跟 connector 实例绑定；后续要做持久化/多用户隔离会很难。
  - 修复：把 audit store 和 pending-action store 作为 `createConnector()` 依赖注入或 server-level state；默认实现可以仍是内存，但边界要显式。
  - 验证：两个 connector 实例的 audit/pending action 默认互不污染，或文档明确共享并有隔离字段。

- [ ] MCP 每次 tool call 重新创建 connector，但 audit/pending 却是全局共享。
  - 位置：`src/mcp-server.mjs`、`src/core.mjs`、`src/audit.mjs`、`src/pending-actions.mjs`。
  - 问题：`tools/call` 中 `connectorFactory()` 默认每次 `createConnector({ configPath })`；provider cache 是 connector 实例内的 `Map`，每次调用都会失效；audit/pending 又跨实例共享。
  - 影响：生命周期模型不清：配置、provider cache、audit、pending action 到底是 per-call、per-server 还是 global 混在一起。
  - 修复：明确 server lifecycle。常见做法是 server 持有 connector runtime/state，配置 reload 走显式 command；或 per-call runtime 但 audit/pending/store 也明确传入。
  - 验证：连续 MCP 调用的 provider cache、pending confirm、audit 行为符合文档定义。

- [ ] provider 能力是隐式 duck typing，缺少 provider contract。
  - 位置：`src/providers/index.mjs`、`src/providers/gmail.mjs`、`src/providers/microsoft-graph.mjs`、`src/providers/mock.mjs`、`src/config.mjs`。
  - 问题：core 通过 `if (!provider.sendMessage)` 判断能力；`providerSupportedActions()` 仍是手写静态字符串，和 provider 实际方法没有绑定。
  - 影响：provider 表面不稳定，能力输出容易过时；provider 方法签名也没有统一校验。
  - 修复：为 provider 定义显式 manifest/contract，例如 `capabilities`, `methods`, `requiredScopes`, `supports(action)`；core 和 account listing 都从该 contract 读取。
  - 验证：provider 方法存在性和公开 capabilities 有一致性测试。

- [ ] MCP schema、CLI 参数和 core input 没有共享输入模型。
  - 位置：`src/mcp-server.mjs`、`src/cli.mjs`、`src/core.mjs`。
  - 问题：MCP inputSchema 手写，CLI parse/required 参数手写，core 方法直接读取 input 字段；三者没有共享 validator。
  - 影响：MCP 要求字段、CLI help、core 实际需要字段可能互相漂移；错误信息也不统一。
  - 修复：为每个 action 定义共享 input spec/validator，并由 MCP schema、CLI parser/help、core adapter 复用。
  - 验证：每个 action 的 MCP required 字段、CLI help 和 core validation 一致。

- [ ] 输出 envelope 和错误 envelope 没有统一模式。
  - 位置：`src/core.mjs`、`src/actions.mjs`、`src/mcp-server.mjs`、`src/cli.mjs`、`src/errors.mjs`。
  - 问题：有的路径 throw `ConnectorError`，有的返回 `{ ok:false, errorCode }`；CLI 包一层 `{ ok:false,error }`，MCP JSON-RPC 又包一层 error；dry-run、pending confirm、search/read/write 的成功结果形态也不统一。
  - 影响：调用方需要按工具路径写特判；warning 输出不统一只是这个问题的一个表现。
  - 修复：定义统一 connector result envelope：成功、失败、warning、auditId、dryRun、pendingAction 都有固定位置；MCP/CLI 只做薄适配。
  - 验证：同一错误在 CLI 和 MCP 下字段位置可预测；write/read/search 都有一致 warning 字段。

- [ ] 公共输出夹带内部字段和下划线字段。
  - 位置：`src/core.mjs`、`src/actions.mjs`、`src/policy.mjs`。
  - 问题：历史 `_globalRepairWarning` / `_warnings` 形态已从当前 public output 消失，但 policy 内部 `_permissionsSource` 和公共 `globalRepairWarning` / diagnostics 输出边界仍需要明确。
  - 影响：下划线字段既像内部字段又作为公共契约出现，调用方不知道是否可以依赖。
  - 修复：内部状态字段和公共输出字段分开；公共警告统一放到 `warnings`，内部来源状态只在 diagnostics/status 中显式输出。
  - 验证：public schema 不含临时 `_xxx` 字段，除非明确作为正式契约。

- [ ] 测试通过全局环境变量改变产品代码路径。
  - 位置：`test/run-tests.mjs`、`src/policy.mjs`、`src/emergency-stop.mjs`。
  - 问题：测试文件开头设置 `process.env.EMAIL_CONNECTOR_TEST = "1"`，产品代码内部直接判断该环境变量来跳过写入或返回 test 状态。
  - 影响：测试隔离依赖全局进程状态；并行测试、子进程测试或局部测试容易漏掉真实路径；产品代码也被测试开关污染。
  - 修复：用依赖注入替代全局 env，例如 secure-store adapter、emergency-stop storage、policy resolver options。
  - 验证：去掉 `EMAIL_CONNECTOR_TEST` 后，单元测试仍可通过注入 fake storage 完成隔离。

- [x] `readRawConfig()` 为管理命令读取 raw JSON 时同时加载完整 runtime config。
  - 位置：`src/permissions-cli.mjs`。
  - 问题：旧问题是 `readRawConfig()` 返回 `{ config: loadConfig(configPath), raw, resolvedPath }`，但多数调用只用 `raw`；这会触发 secure-store 读取、repair warning、policy normalization 等 runtime 副作用。
  - 影响：一个本应只编辑 JSON 的 admin 命令会隐式触发 runtime config resolution；错误来源不清。
  - 修复：当前 `readRawConfig()` 只读取 raw JSON 并返回 `{ raw, resolvedPath }`，不再调用 `loadConfig()`。
  - 验证：源码核对 `src/permissions-cli.mjs`。

- [ ] provider cache 层级与 provider 创建成本/副作用不清。
  - 位置：`src/core.mjs`、`src/providers/*`。
  - 问题：`providerCache` 在 connector 实例内，但 MCP 默认每次调用新建 connector；search 路径没有用 `providerFor()` cache，而是每个 account 直接 `createProvider()`。
  - 影响：cache 语义不稳定，provider 构造和 secret resolver 使用路径不一致。
  - 修复：统一 provider 获取入口；决定 provider cache 是 per-call、per-server 还是禁用，并把 search/get/write 全部走同一入口。
  - 验证：搜索、多账号搜索、get/write 都使用相同 provider lifecycle。

- [ ] audit 失败策略不一致。
  - 位置：`src/core.mjs`、`src/actions.mjs`、`src/audit.mjs`。
  - 问题：`auditGateFailure()` 会吞掉 audit 写失败；其他地方直接 `sharedAuditor().record()`，如果未来 audit 后端变成文件/数据库，失败行为会不一致。
  - 影响：安全审计无法保证 fail-open 还是 fail-closed；不同路径可能一个吞错一个抛错。
  - 修复：定义统一 audit failure policy。高风险动作建议至少在执行前后明确 fail-closed 或输出显式 audit warning。
  - 验证：模拟 audit store 写失败，覆盖 read/write/high-risk/confirm 路径。

- [ ] 组合动作没有 plan/事务/补偿边界。
  - 位置：`src/core.mjs`。
  - 问题：`moveToReview`、`moveToDeletionCandidate` 会 create label、move message、remove inbox；bulk trash/delete 会循环逐条 provider 调用；中间失败时没有 partial result、补偿或明确 audit 标记。
  - 影响：一次 action 可能产生部分状态变更，但调用方只看到失败或简单成功；审计不能清楚表达哪些目标已成功。
  - 修复：为多步骤动作定义 execution plan 和 per-target/per-step result；失败时返回 partial outcome 并记录 audit。
  - 验证：模拟第二步失败，确认审计和结果包含已执行/未执行步骤。

- [ ] 同步 I/O 和 `spawnSync` 位于请求路径。
  - 位置：`src/config.mjs`、`src/secure-store.mjs`、`src/emergency-stop.mjs`、`src/providers/mock.mjs`、`src/gmail-setup.mjs`。
  - 问题：config 读取、mock fixture 读取、Keychain 读取/写入使用同步 I/O；MCP stdio server 单线程处理时会被阻塞。
  - 影响：Keychain 卡顿、fixture 大文件或配置读写可能阻塞所有 MCP 请求。
  - 修复：把启动期/管理期 I/O 与请求期 I/O 分开；请求期使用 async I/O 或明确缓存；Keychain 操作设置统一 timeout 和诊断。
  - 验证：模拟 Keychain timeout 时 MCP server 不丢响应，并返回可诊断错误。

- [ ] `src/core.mjs` 和 `src/mcp-server.mjs` 已经变成过大的协调器。
  - 位置：`src/core.mjs`、`src/mcp-server.mjs`、`src/cli.mjs`、`test/run-tests.mjs`。
  - 问题：`core.mjs` 约 880 行，混合 account resolution、policy gate、provider dispatch、audit、pending confirm、public schema helper；`mcp-server.mjs` 约 745 行，混合 JSON-RPC、route、descriptor、schema。
  - 影响：修改一个行为需要读巨大文件，局部风险难判断；测试也被迫走大集成文件。
  - 修复：按边界拆分：action registry、runtime pipeline、surface adapters、schemas、pending executor、audit adapter。
  - 验证：拆分后每个模块有清楚职责和针对性测试。

## 建议修复顺序

- [x] 第一批：legacy `alias`、`accountNames`、`writeAllowlist`、无效普通写 `confirm`、死 export、CLI 不可达分支已关闭；剩余相关命中只作为历史记录或当前边界说明阅读。
- [ ] 第二批：统一 warning envelope 和 MCP search/get/message schema；public policy schema 和 provider capabilities 已关闭。
- [ ] 第三批：关闭 pending confirmation 的 confirm-time permission/config audit、provider capability audit，并继续处理 Gmail/Graph provider 语义；pending plan hash 展示、raw execution payload confirm-time hash、account identity/selector 边界、cc/bcc 不外露、replyAll fallback 禁止、bulk audit 截断 metadata 已关闭。
- [ ] 第四批：继续处理架构层 config/secure-store I/O 分离和 TODO 清单自洽；secure-store 写入语义与 first-run 隔离旧项已关闭。
- [ ] 第五批：live Gmail / Microsoft Graph 验证。
- [ ] 架构批次：建立 action registry + 统一 action pipeline，再让 MCP/CLI/provider/scope/schema 从 registry 派生。

## 验证要求

- [ ] 每批代码修复后运行 targeted tests。
- [ ] 能安全触达 Keychain 时运行 `npm run validate`，并记录是否读写测试专用或真实 Keychain 记录。
- [ ] 不要声称 live provider 已关闭，除非真实 OAuth-backed Gmail/Microsoft Graph 调用实际执行过。
- [ ] 修复完成后同步 `PLAN.md`、`EXPERIMENTS.md`、相关 TODO 清单和用户文档。
