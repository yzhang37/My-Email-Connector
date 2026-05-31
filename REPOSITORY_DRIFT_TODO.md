# 仓库漂移待办

本文件只保留当前仍未完成或仍需产品决策的仓库漂移项。已经完成的 drift closure 已迁入 `PLAN.md` 的 Completed State，不再在这里保留已勾选清单。

## 当前未完成项

- [ ] Pending confirmation 最终执行阶段仍调用 `providerFor(entry.accountId)`，而 `providerFor()` 走 selector 规则匹配；`accountId` 按当前契约不是 selector rule，内部执行路径应改为按 account object / accountId 获取 provider。
- [ ] Pending confirmation 还没有在 confirm-time 重新把 raw `executionPayload` 的 `to` / `cc` / `bcc` / `subject` / `body` 与已存 hash 比对；当前已在 plan 暴露安全 hash，但确认执行前的 raw payload 完整性校验仍未闭合。
- [ ] Confirm-time `PERMISSION_DENIED` 和 missing-permissions `CONFIG_ERROR` 返回路径仍需要写 audit；当前 scope/config-ref 等部分路径已有 audit，但不是所有确认期 gate failure 都闭合。
- [ ] Provider capability / unsupported-provider 失败如果发生在 `w.run()` 之前，仍需要统一 audit；当前内置 provider 普遍实现方法，但 absent-method 分支本身还缺稳定覆盖。
- [ ] Warning 输出契约仍需统一：运行时已经使用 `warnings`，但 MCP search/get/message output schema 未稳定声明该字段，`INSECURE_LOCAL_PERMISSION_STORE` warning builder 仍分散在 core/action wrapper。
- [ ] Provider 参数处理不一致：Microsoft Graph 的 `reply`、`replyAll`、`forward` 接收 `cc`，但没有发送 `ccRecipients`；Gmail 的 `forwardMessage` 接收 `messageId`，但没有读取或引用原信内容。
- [ ] Gmail reply / reply-all / forward 语义仍需官方文档或 live provider 验证；不能仅靠 mock 或源码假设 `messages.send` + `threadId` 的实际收件人/线程行为。
- [ ] Public account / status 输出仍只区分 provider-supported actions；如果调用方需要“当前账号策略允许的动作”，是否新增 `accountPolicyAllowedActions` 仍是 public API 产品决策。
- [ ] 测试 helper 会给缺少 permissions 的账号自动注入权限，从而掩盖真实配置失败；demo/setup 风格的缺权限问题可能因此被测试隐藏。
- [ ] Live Gmail / Microsoft Graph 写操作仍未闭环；不要声称 send/trash/permanent-delete/reply/replyAll/forward 的真实 provider 行为已验证，除非真实 OAuth-backed provider 调用实际跑过。

## 验证备注

- [x] 2026-05-31 最近一次 `npm run validate` 通过 129 个离线测试。
- [ ] Live Gmail 或 Microsoft Graph 写验证仍未运行。
