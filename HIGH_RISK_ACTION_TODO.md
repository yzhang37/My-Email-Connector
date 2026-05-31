# 高风险操作待办

这个文件只保留当前仍未完成、证据不足或仍需产品决策的高风险邮箱操作项。已经真正完成的高风险 action 子项已迁入 `PLAN.md` 的 Completed State，不再在这里保留 `[x]` 清单。

## 待确认流程

- [x] 确认阶段的 `PERMISSION_DENIED` 必须写 audit 记录。confirm-time 权限重检失败现在会按原始 action 写入 error audit，并由 `confirm-time PERMISSION_DENIED audits under original action` 回归测试覆盖。
- [x] 确认阶段的 missing-permissions `CONFIG_ERROR` 必须写 audit 记录。账号缺 permissions 的确认期 `CONFIG_ERROR` 现在会按原始 action 写入 error audit，并由 `confirm-time missing permissions CONFIG_ERROR audits under original action` 回归测试覆盖。

## 审计覆盖

- [x] 对 `w.run()` 执行前发生的 provider capability / unsupported-provider 失败写 audit：`sendMessage`、`trashMessage`、`deletePermanently`、`replyMessage`、`replyAllMessage`、`forwardMessage` 在缺少 provider 方法时会先写入 `NOT_IMPLEMENTED` error audit，再抛错；`provider capability failures before w.run are audited` 覆盖六个高风险入口。
- [x] 统一所有高风险 gate failure 的 audit 记录：permission（`actions.mjs` `w.run()` `PERMISSION_DENIED` 分支）、pending not-found、raw payload tamper、secure-store-broken config-ref、provider scope、dry-run、execution failure、Emergency Stop、provider capability、confirm-time `PERMISSION_DENIED` 和 missing-permissions `CONFIG_ERROR` 都已有 audit 覆盖。
- [x] 决定并测试所有确认失败 audit action 名称的最终契约：protocol-level 失败继续记在 `email_pending_action_confirm`；action-level 失败记在原始 action；`confirm failure audit action naming contract` 专门覆盖 pending not-found、raw payload tamper、confirm-time `PERMISSION_DENIED` 和 missing-permissions `CONFIG_ERROR` 的 action 命名。

## Provider Scope 与语义

- [x] 根据 provider 官方文档重新评估 Gmail reply / reply-all / forward 实现：Google 官方文档确认 `messages.send` 只发送 MIME `To` / `Cc` / `Bcc` header 中的收件人，`threadId` 只负责归入会话且还要求 RFC `References` / `In-Reply-To` 和 `Subject` 匹配。Gmail reply / reply-all 现在会先读取源邮件 metadata 并自行构造收件人、threading headers 和 subject；Gmail forward 在完整 forwarded MIME reconstruction 实现前 fail closed，并不再作为 Gmail `providerSupportedActions` 暴露。`gmail reply uses source metadata for threading and recipients`、`gmail reply-all derives recipients instead of relying on Gmail auto-population`、`gmail forward is not advertised until full forwarded MIME reconstruction exists` 覆盖该契约。
- [x] 为 `message.replyAll` 增加 absent-provider-method 测试：`replyAll absent provider method does not fall back to replyMessage` 构造只有 `replyMessage`、没有 `replyAllMessage` 的 provider，确认 core 返回 `NOT_IMPLEMENTED`、写入 audit，且不会调用 `replyMessage` fallback。
- [ ] 在真实 OAuth setup 明确进入范围时，运行 Gmail 的 send、trash、permanent delete、reply、replyAll、forward live validation。阻塞项：需要真实 Gmail OAuth setup 和网络访问。
- [ ] 在真实 OAuth setup 明确进入范围时，运行 Microsoft Graph 的 send、trash、permanent delete、reply、replyAll、forward live validation。阻塞项：需要真实 Microsoft Graph OAuth setup 和网络访问。

## 策略与安全存储

- [x] 如果要把 secure-store 写失败从“源码核对已闭合”提升为“测试闭合”，需要为 global permissions repair 的 secure-store 写失败增加直接 fake 注入测试。`global permissions repair warning records secure-store write failure` 通过 fake `readSecureStore` / `writeSecureStore` 注入覆盖写回失败：记录 `writtenToSecureStore: false`，保留 in-memory repair，并且 warning 不泄露 raw secure-store failure details。
- [x] 如果要把 account permissions secure-store 写失败从“源码核对已闭合”提升为“测试闭合”，需要为 `promote-to-secure-store` 和 admin `set` / `unset` / `reset` / `repair` 的 `writeSecureStore` 失败路径增加直接 fake 注入测试。`account permissions admin secure-store write failures throw without config edits` 覆盖 admin `set` / `unset` / `reset` / `repair`；`promote-to-secure-store account write failure leaves config unmodified` 覆盖 account migration。两组测试均使用 fake `writeSecureStore` 注入，确认失败为 `MIGRATION_FAILED`，并且 config 不进入半写入状态。

## 接口暴露与产品决策

- [ ] 在 public account / status 输出里区分 provider-supported actions 和 account-policy-allowed actions。产品决策待定：需要新增 `accountPolicyAllowedActions` 字段到 public account schema，属于 public API 变更。

## 验证

- [ ] 补完上述代码或测试缺口后重新运行 `npm run validate`，并只把真实完成项迁入 `PLAN.md`。
