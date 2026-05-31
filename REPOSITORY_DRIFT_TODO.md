# 仓库漂移待办

本文件只保留当前仍未完成或仍需产品决策的仓库漂移项。已经完成的 drift closure 已迁入 `PLAN.md` 的 Completed State，不再在这里保留已勾选清单。

## 当前未完成项

- [ ] Confirm-time `PERMISSION_DENIED` 和 missing-permissions `CONFIG_ERROR` 返回路径仍需要写 audit；当前 scope/config-ref 等部分路径已有 audit，但不是所有确认期 gate failure 都闭合。
- [ ] Provider capability / unsupported-provider 失败如果发生在 `w.run()` 之前，仍需要统一 audit；当前内置 provider 普遍实现方法，但 absent-method 分支本身还缺稳定覆盖。
- [ ] Provider 参数处理不一致：Microsoft Graph 的 `reply`、`replyAll`、`forward` 接收 `cc`，但没有发送 `ccRecipients`；Gmail 的 `forwardMessage` 接收 `messageId`，但没有读取或引用原信内容。
- [ ] Gmail reply / reply-all / forward 语义仍需官方文档或 live provider 验证；不能仅靠 mock 或源码假设 `messages.send` + `threadId` 的实际收件人/线程行为。
- [ ] Public account / status 输出仍只区分 provider-supported actions；如果调用方需要“当前账号策略允许的动作”，是否新增 `accountPolicyAllowedActions` 仍是 public API 产品决策。
- [x] 测试 helper 会给缺少 permissions 的账号自动注入权限；已修复。`test/run-tests.mjs` 的通用 `connectorWithAccounts()` 现在不再自动补 permissions，需要默认读权限的测试必须显式使用 `connectorWithDefaultReadPermissions()`；新增 `connectorWithAccounts preserves missing permissions in tests` 单测确认测试环境不会偷工减料，缺 permissions 的测试账号会保留 `permissions: null` 并按真实运行时返回 `CONFIG_ERROR`。
- [ ] Live Gmail / Microsoft Graph 写操作仍未闭环；不要声称 send/trash/permanent-delete/reply/replyAll/forward 的真实 provider 行为已验证，除非真实 OAuth-backed provider 调用实际跑过。

## 验证备注

- [x] 2026-05-31 最近一次 `npm run validate` 通过 143 个离线测试。
- [ ] Live Gmail 或 Microsoft Graph 写验证仍未运行。
