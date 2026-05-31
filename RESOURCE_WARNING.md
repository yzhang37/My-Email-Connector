# 资源警告清单

本文件只保留当前仍未完成、且不应该被 `PLAN.md` 的 Completed State 当作已关闭事项重复追修的资源、架构和验证债。已过时、已合并、已延后的历史项已经迁入 `PLAN.md`；如果本文件和 `PLAN.md` 冲突，以 `PLAN.md` 为准并先修本文件。

审计边界：本文件基于本仓库源码、测试和文档的静态/离线观察。它不是 live Gmail、Microsoft Graph、OAuth、Keychain 或真实邮箱操作的验证记录。

重要边界：`raw.request` 不是待清理兼容残留。它表示裸 provider API 逃逸口必须永久禁止。

## 当前打开项

- [ ] audit persistence 的位置、保留策略、格式、append-only 保证和写失败策略仍未决定。当前 audit trail 是 in-memory；如果未来换成文件或数据库，需要先定 fail-open / fail-closed / warning 策略。

## 已延后/说明项

- [x] 已延后：provider live edge cases 已由 `PLAN.md` Current Work / Validation caveat 承接。Gmail labels 与 Microsoft Graph folders 的真实边界需要 live provider 环境验证，不应在本文件重复算作当前施工任务。
- [x] 已延后：draft deletion 的 boolean `--confirm` 不是当前安全阻塞项，也不是此前明确接受的必修功能；如果以后要统一破坏性 CLI 的 challenge-response UX，再作为产品 UX 决策处理。
- [x] 已延后：redaction 覆盖明显 token、secret、API key 和验证码模式，但不承诺完美检测。这是现有 best-effort 安全边界说明，不是当前接受的独立修复任务；未来处理更多真实邮件正文时再按需求扩展。

## 架构债

- [ ] Runtime/config 边界仍偏粗：配置解析、权限解析、secure-store I/O、同步 I/O、`spawnSync` 和 `EMAIL_CONNECTOR_TEST` 测试开关仍混在产品路径里。目标是拆成纯 parse/normalize、runtime resolve、admin command、测试注入四层，避免“看似解析”实际读写外部状态。
- [ ] Action 和 provider contract 仍没有单一来源。`ACTIONS`、scope map、core method、pending executor、MCP route/schema、CLI dispatch/help、provider 方法、`providerSupportedActions()` 和测试仍分散维护；长期应建立 action registry / provider manifest，或至少补一致性测试。
- [ ] Runtime pipeline 和 result envelope 仍不够统一。读、写、confirm 路径仍分别处理 account、purpose、Emergency Stop、permissions、scope、dry-run/pending、provider call、audit、warnings 和错误返回；长期应收敛成统一 pipeline，并明确成功/错误/warning/auditId/dryRun/pendingAction 字段位置。
- [ ] Connector/server 生命周期仍不清：audit 和 pending action 是模块级全局状态，MCP 默认每次 tool call 新建 connector，provider cache 却是 connector 实例内状态。需要决定这些状态是 per-connector、per-server 还是显式共享。
- [ ] 组合动作缺少 partial result / per-step audit 边界。`moveToReview`、`moveToDeletionCandidate`、bulk trash/delete 中间失败时，调用方仍难以知道哪些 step 或 target 已经执行。
- [ ] 协调器文件仍偏大。`src/core.mjs`、`src/mcp-server.mjs`、`src/cli.mjs` 和 `test/run-tests.mjs` 后续应随着 action registry、runtime pipeline、surface adapters、schemas、pending executor、audit adapter 等边界自然拆分。

## 验证要求

- 代码修复后运行相关 targeted tests，并在完成前运行 `npm run validate`。
- 不要声称 live provider 已关闭，除非真实 OAuth-backed Gmail / Microsoft Graph 调用实际执行过。
- 修复完成后同步 `PLAN.md`、`EXPERIMENTS.md` 和相关用户文档；不要再创建独立 TODO 清单作为第二真相源。
