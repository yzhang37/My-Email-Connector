# 资源警告清单

本文件只保留当前仍未完成的资源、架构和验证债。已完成的兼容残留、过时设计、输出契约漂移、TODO 退役和高风险 action 修复状态已经迁入 `PLAN.md` 的 Completed State，历史过程保留在 `EXPERIMENTS.md`。

审计边界：本文件基于本仓库源码、测试和文档的静态/离线观察。它不是 live Gmail、Microsoft Graph、OAuth、Keychain 或真实邮箱操作的验证记录。

重要边界：`raw.request` 不是待清理兼容残留。它表示裸 provider API 逃逸口必须永久禁止。

## 当前打开项

- [ ] `permissions.mjs` 仍返回空 `warnings` 数组，但 warning 生成已经集中到 `src/warnings.mjs`。需要决定删除这个未使用字段，或让 permissions resolver 成为唯一权限 warning 来源；当前 `inferSource()` 已读取 `_source`，不再是旧的 source 推断问题。
- [ ] Microsoft Graph `reply` / `replyAll` / `forward` 接收 connector-level `cc`，但 provider request 仍需要 `ccRecipients` 处理或显式拒绝不支持的参数。
- [ ] live Gmail / Microsoft Graph 写操作仍未验证。send、trash、permanent delete、reply、replyAll、forward 需要真实 OAuth、测试邮箱、可回滚验证计划和副作用审批。
- [ ] MCP schema / structuredContent 一致性仍需要更系统的回归覆盖。warning schema 已覆盖，但 account/status/message 等输出最好继续补一致性测试，避免 schema 与实际返回再次漂移。
- [ ] 只在模块内部使用的 export 仍可收窄，例如 `src/config.mjs` 的 `resolveAccount`、`src/gmail-setup.mjs` 的 `exchangeCodeForTokens`、`src/audit.mjs` 的 `createAuditor`、`src/sequence-matcher.mjs` 的 `createKmpSequenceMatcher`、`src/permissions.mjs` 的 `explainConfirmationRequired`。除非测试或注入机制确实需要公开，否则应改为非 export。

## 架构债

- [ ] 配置解析、权限解析和 secure-store I/O 仍混在 runtime normalization 路径里。目标是拆成纯 JSON parse/schema validation、纯 normalize/compile、runtime resolve policy/permissions 三层；secure-store 读写只发生在明确的 runtime resolve 或 admin command 中。
- [ ] 动作定义没有单一来源。`ACTIONS`、scope map、core method、pending executor、MCP route/schema、CLI dispatch/help、provider 方法和测试仍分散维护；需要中心 action registry 或一致性测试。
- [ ] 读路径、写路径和 confirm 路径的 gate pipeline 仍分裂。目标是统一 resolve account、purpose、Emergency Stop、permissions、scope、dry-run/pending、provider call、audit、warnings、response envelope。
- [ ] audit 和 pending action 是模块级全局状态，不属于 connector 实例。需要决定它们是 per-connector、per-server 还是显式共享，并用依赖注入或文档契约固定生命周期。
- [ ] MCP 默认每次 tool call 新建 connector，但 audit/pending 全局共享、provider cache 是 connector 实例内状态。需要明确 MCP server runtime 生命周期和 provider cache 边界。
- [ ] provider 能力仍靠 duck typing 和手写 `providerSupportedActions()`。需要 provider manifest/contract，让公开 capability、provider 方法、scope requirement 和 core capability checks 保持一致。
- [ ] MCP schema、CLI 参数和 core input 没有共享输入模型。需要 action input spec/validator 供 MCP schema、CLI parser/help 和 core adapter 复用。
- [ ] 成功/错误 result envelope 不统一。部分路径 throw `ConnectorError`，部分返回 `{ ok:false, errorCode }`，CLI 和 MCP 又各自包一层；需要统一 warning、auditId、dryRun、pendingAction、error 字段位置。
- [ ] 公共输出和内部字段边界仍需收口。历史 `_warnings` 已消失，但 `_permissionsSource`、`globalRepairWarning`、diagnostics 输出边界应明确，公共 schema 不应泄漏临时 `_xxx` 字段。
- [ ] 测试仍通过 `EMAIL_CONNECTOR_TEST` 全局环境变量改变产品代码路径。长期目标是用 secure-store adapter、emergency-stop storage、policy resolver options 等注入替代全局测试开关。
- [ ] provider cache 层级与 provider 创建成本/副作用不清。search/get/write 应统一 provider 获取入口，并明确 cache 是 per-call、per-server 还是禁用。
- [ ] audit 写失败策略不统一。当前部分路径吞掉 audit 失败，未来如果 audit 后端变成文件/数据库，需要明确高风险动作在 audit 失败时 fail-open、fail-closed 或返回显式 warning。
- [ ] 组合动作没有 plan/事务/补偿边界。`moveToReview`、`moveToDeletionCandidate`、bulk trash/delete 中间失败时需要 partial result 和 per-step/per-target audit。
- [ ] 同步 I/O 和 `spawnSync` 位于请求路径。config、mock fixture、Keychain、Gmail setup 等同步 I/O 可能阻塞 MCP stdio server；需要启动期/管理期 I/O 与请求期 I/O 边界。
- [ ] `src/core.mjs`、`src/mcp-server.mjs`、`src/cli.mjs` 和 `test/run-tests.mjs` 已经偏大。应按 action registry、runtime pipeline、surface adapters、schemas、pending executor、audit adapter 等边界拆分。

## 验证要求

- 代码修复后运行相关 targeted tests，并在完成前运行 `npm run validate`。
- 不要声称 live provider 已关闭，除非真实 OAuth-backed Gmail / Microsoft Graph 调用实际执行过。
- 修复完成后同步 `PLAN.md`、`EXPERIMENTS.md` 和相关用户文档；不要再创建独立 TODO 清单作为第二真相源。
