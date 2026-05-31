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
- [x] `email_audit_list` 已明确列为诊断绕过端点（加入 `bypassTools`：`["email_connector_status", "email_emergency_stop_enable", "email_audit_list"]`），Emergency Stop 开启后仍可读取审计记录。有 `email_audit_list bypasses emergency stop` 回归测试覆盖。

## 全部闭环

`ERROR_EMERGENCY_STOP.md` 中原列 6 个问题已全部修复：

| # | 问题 | 修复 |
|---|------|------|
| 1 | Emergency Stop 优先级 | 所有核心方法 `guard()` 在 `requirePurpose()` / `providerFor()` 之前 |
| 2 | ES 拒绝审计 | `guard()` + `actionWrapper` 两层记录 `CONNECTOR_EMERGENCY_STOP` 审计 |
| 3 | `email_audit_list` 绕过 | 产品决策：诊断端点，加入 `bypassTools`，有回归测试 |
| 4 | 首次运行写入验证 | `writeToKeychain()` 返回值检查，失败 fail-closed |
| 5 | 非 macOS 后备路径 | `readDevFile()` 区分缺失/损坏，损坏 fail-closed |
| 6 | CLI 重复分支 | 已在 `d130189` 中删除 |

## 验证

- `npm run validate` 通过，117 个测试全部通过。
- 所有 11 个 Emergency Stop 测试通过（含新增的 `email_audit_list bypasses emergency stop`）。
- Emergency Stop 开启时：`email_audit_list`、`email_connector_status`、`email_emergency_stop_enable` 可正常访问；其余邮箱命令均被 `CONNECTOR_EMERGENCY_STOP` 拦截。
- `guard()` 在标签、文件夹、消息整理、草稿、发送、删除等全部路径中都在 `requirePurpose()` 之前执行。
- `guard()` 和 `actionWrapper` 两层都在 Emergency Stop 拒绝时记录错误审计。
