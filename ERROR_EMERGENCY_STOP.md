# Emergency Stop 剩余问题清单

本文件记录 2026-05-31 对全仓库 Emergency Stop 相关路径做只读检查后确认的剩余问题。所有条目在代码、测试、文档和验证证据一起闭环前都保持未完成。

## 当前已排除的问题

- [x] `email_emergency_stop_enable` 不再在写入安全存储之前预先记录成功审计。
- [x] 启用写入失败时会返回 `ok: false`，核心层会记录错误审计，而不是成功审计。
- [x] CLI 传入的 `enabledBy: "cli"` 已经能进入核心层、Emergency Stop 状态和审计行为人字段。
- [x] MCP 只暴露 `email_emergency_stop_enable` 和 `email_connector_status`，没有暴露 `email_emergency_stop_disable`。
- [x] Emergency Stop 的 Keychain 写入不再先删除旧记录再写入，当前使用 `add-generic-password -U`。
- [x] 动作包装器已能接收核心层注入的 Emergency Stop 门禁，测试不再直接依赖默认全局控制器。
- [x] Emergency Stop 在所有核心方法中已成为第一优先级：`guard()` 在所有 `requirePurpose()` 和 `providerFor()` 之前执行。
- [x] Emergency Stop 门禁失败已由核心层 `guard()` 和动作包装器两层记录审计（`CONNECTOR_EMERGENCY_STOP` 错误审计）。
- [x] 首次运行写入失败已能检测并 fail-closed（`_status: "first-run-write-failed"`），不再在未验证写入时返回已关闭。
- [x] 非 macOS 本地文件后备路径已区分"文件不存在"和"文件存在但损坏"：损坏文件返回 enabled=true、status=corrupt（fail-closed）。
- [x] CLI 重复的 Emergency Stop 解析分支已在 `d130189` 中删除，当前只有一段 parseArgs 之前的处理逻辑。
- [x] `readState()` 和 `writeState()` 在测试模式下使用进程内内存状态（`_testMemoryState`），不再总是返回默认值。旧测试从内存状态读写后已能正常运作。

## 剩余问题

### 3. `email_audit_list` 是否应绕过 Emergency Stop 尚未收口

- [ ] 需要产品决策：`email_audit_list` 在 Emergency Stop 开启后是否允许继续读取。

当前文档只明确 `email_connector_status` 和 `email_emergency_stop_enable` 是绕过 Emergency Stop 的 MCP 工具；但 `listAudit()` 没有调用 `guard()`，MCP 的 `email_audit_list` 也直接调用 `connector.listAudit()`。因此审计列表事实上可以在 Emergency Stop 开启时继续读取。

相关位置：

- `src/core.mjs`: `listAudit()` 直接返回 `sharedAuditor().list()`。
- `src/mcp-server.mjs`: `email_audit_list` 直接路由到 `connector.listAudit()`。
- `Per-Account Permissions Plan.md`: 只列出 `email_connector_status` 和 `email_emergency_stop_enable` 是允许绕过的 MCP 工具。

建议修复方向：

- 如果审计列表是诊断端点，应把它加入明确的 Emergency Stop 绕过文档和测试。
- 如果审计列表是邮箱命令或敏感可观测面，应增加 Emergency Stop 门禁。
- 无论选择哪种，都应更新 MCP 描述、计划文档和测试。

## 验证

- `npm run validate` 通过，116 个测试全部通过。
- 所有 10 个 Emergency Stop 测试通过，包括内存隔离测试和 MCP 端到端测试。
- `guard()` 在标签、文件夹、消息整理、草稿、发送、删除等全部路径中都在 `requirePurpose()` 之前执行。
- `guard()` 和 `actionWrapper` 两层都在 Emergency Stop 拒绝时记录错误审计（action、account、purpose、targetIds、outcome: error、CONNECTOR_EMERGENCY_STOP）。
