# Per-Account Permissions Design

**状态：v6，实现中。**

## 实现进度

| Phase | 内容 | 状态 | 测试 |
|---|---|---|---|
| 1 | 权限模型基础 (permissions.mjs) | ✅ 完成 | 12 新, 76 总 全过 |
| 2 | Emergency Stop + connector_status | ✅ 当前闭环 | `npm run validate` 129 tests 全过；含 memory-isolated Emergency Stop 测试和写失败审计回归 |
| 3 | 结构化输出集成到 actions.mjs | 基本完成 | 剩 warning 输出形态统一 |
| 4 | CONFIRMATION_REQUIRED + pendingActionId | ✅ 完成 | create/confirm/expire/single-use |
| 5 | Provider scope check | 当前目标完成 | 配置态 preflight；实授 token scope 验证 deferred |
| 6 | Admin CLI: show/evaluate/set/unset | 部分完成 | local/secure 写入主体有了；错误处理和 secure-store 测试待补 |
| 7 | promote-to-secure-store | 部分完成 | 命令主体有了；错误处理和测试待补 |
| 8 | MCP tools (label/folder、邮件状态整理、草稿、send/delete/trash/reply/forward 等) | 代码面闭环；live validation 待补 | MCP/core/provider/CLI 主体和 confirmation CLI 已有；剩 live validation 和 provider 语义实测 |

## 核心模型

权限强度只有一条规则：

```
deny > confirm > allow > unset
```

权限模型只处理 connector 明确定义的 action。Emergency Stop 是唯一的独立总闸
语义：它可以阻断所有 mailbox command，但不参与 `allow/confirm/deny` 计算。

`send/delete/trash/reply/forward` 是 connector action，必须进入 per-account permissions，被 `deny/confirm/allow/unset`、dry-run、confirmation、audit、provider scope 和 provider capability check 一起管住。旧的 `writeAllowlist` 字段属于待清理残留，不是当前有效权限模型。

只有 `raw.request` 不属于 per-account permissions。它是裸 provider API 逃逸口：
不暴露为 MCP tool、CLI command 或 provider passthrough，也不能通过 global 或
account permissions 放开。

**Global 是默认模板，不是父皇。** 账号可以选择继承，也可以选择不继承。不继承时
global 的 allow/confirm/deny 全部不参与该账号的权限计算。

## 数据结构

```json
// 全局（runtime source 是 secure store，local inline 仅用于 bootstrap/promote）
{
  "policy": {
    "permissionsRef": {
      "type": "macos-keychain",
      "service": "email-connector.permissions.global",
      "account": "global"
    }
  }
}

// 逻辑 schema（无论存在本地还是 Keychain，内容结构一致）
{
  "allowedActions": ["message.search", "message.get"],
  "confirmationRequired": ["draft.delete"],
  "deniedActions": ["message.archive"]
}

// 每账号
{
  "accounts": [{
    "accountId": "gmail_dev",
    "permissions": {
      "inheritGlobal": true,
      "allowedActions": ["label.create"],
      "confirmationRequired": [],
      "deniedActions": []
    }
  }]
}
```

## 解析规则

### 1. 账号 `permissions` 字段缺失

- 如果账号有 `permissionsRef` → 正常（从 secure store 读，inline permissions 缺失是预期）
- 如果账号既无 `permissionsRef` 也无 inline `permissions` → **CONFIG_ERROR**

### 2. `permissions` 存在但为空 `{}`

→ **合法配置**。等价于 `inheritGlobal=false`, 三个数组全空。所有 action 默认 deny。

### 3. `inheritGlobal: true`，global 不存在或为空

→ 合法。继承空权限。执行任何 action 返回 PERMISSION_DENIED，
message 说明"继承的全局权限为空"。

### 4. `inheritGlobal: true` 时子字段缺失

`allowedActions` / `confirmationRequired` / `deniedActions` 缺失均按空数组处理。

### 5. global permissions 缺字段

逻辑 schema 缺字段 → 合法，会补空数组。

**First Run（secure-store record 不存在）**→ 当前实现不自动写入 secure store；运行时使用空模板并标记为 `secureStore-missing`。需要显式通过权限管理命令或 promote/repair 流程创建持久记录。

**已存在但缺字段** → 补空数组，输出 GLOBAL_PERMISSIONS_REPAIRED warning。

**已存在但 JSON 完全损坏 / 不可读** → CONFIG_ERROR，不静默吞。

### 6. 合并规则

```
if inheritGlobal:
    effective = merge(global, local)   // deny > confirm > allow > unset
else:
    effective = local only             // global 完全旁观

if effective == unset:
    deny
```

合并示例：

| global | account | inheritGlobal | effective |
|---|---|---|---|
| deny archive | allow archive | true | **deny** |
| deny archive | allow archive | false | **allow** ← 账号不继承，global deny 不参与 |
| allow archive | deny archive | true | **deny** |
| confirm archive | allow archive | true | **confirm** |
| allow archive | unset | true | **allow** |
| allow archive | unset | false | **deny** ← global allow 不继承 |
| unset | allow archive | true/false | **allow** |

### 7. `raw.request` 不是权限规则

**`raw.request` 不暴露为 connector command。** 不放在 global deny 里，也不放在
account permissions 里。

`message.send`、`message.delete`、`message.trash`、`message.reply`、
`message.replyAll`、`message.forward` 是 connector action，不是 raw provider
request。它们应该被权限配置管理，而不是被排除在 per-account permissions 之外。

如果调用路径误传 `raw.request`，runtime 应该直接拒绝。这是防御性兜底，不引入
新的权限模型术语，也不影响其他 connector action 进入权限模型。

## 权限存储

### 三条独立 secure-store record

```
email-connector.permissions.global        ← global permissions
email-connector.emergency-stop            ← Emergency Stop 状态
email-connector.permissions.account.<id>  ← 每账号 permissions
```

### permissionsRef 优先于 inline

```
permissionsRef 存在 → 只读 secure store，忽略 inline permissions
permissionsRef 存在但读取失败 / 记录缺失 / JSON 损坏 → CONFIG_ERROR，绝不 fallback 到 inline

permissionsRef 缺失 → 读 local file → 每次 command 输出 INSECURE_LOCAL_PERMISSION_STORE warning

判断依据是 effective permission chain 是否使用了 localFile，而非只看当前账号：
- 账号 local + global secure → warning（账号权限来自 local file）
- 账号 secure + global secure → 不 warning
```

Global permissions 和 Emergency Stop 强制存 secure store。
账号权限可临时使用 local file（vibe coding），但每次 command 必须 warning。

Emergency Stop 的损坏记录**不参与启动自动修复**；缺失记录按下节 First Run 流程创建 disabled 记录，写入失败时 fail closed。

## 执行流程

```
command
→ emergencyStop check
→ account resolver
→ permission resolver (deny > confirm > allow > unset)
→ provider scope / capability check
→ connector executor
```

权限 allow 只是 connector policy 允许，还要过 provider 层。失败返回：

```json
{
  "ok": false,
  "errorCode": "PROVIDER_SCOPE_MISSING",
  "accountId": "gmail_dev",
  "action": "label.create",
  "message": "This account allows label.create, but the OAuth token does not include the required provider scope."
}
```

## Emergency Stop（单向保险丝）

Emergency Stop 是独立 secure-store record，不混在 global permissions 里。
`permissions evaluate` 忽略它。

### 优先级

```
emergencyStop > permission deny > permission confirm > permission allow > unset → deny
```

开启后**所有 mailbox command** 直接返回 CONNECTOR_EMERGENCY_STOP，不过 account resolver。
明确允许绕过的 MCP tool：`email_connector_status`、`email_emergency_stop_enable`、诊断端点 `email_audit_list`。`email_audit_list` 在 Emergency Stop 开启后仍可读取审计记录，这是已接受的诊断绕过设计；当前完成态见 `PLAN.md`。

**`email_connector_status` 在 Emergency Stop 损坏时也必须能运行。**
它不修、不关 Emergency Stop，只报告状态（含 invalid/unreadable），
免得用户所有邮箱命令都挂掉却不知道为什么。

### 三态规则

**First Run（record 不存在）**

→ 自动创建 `enabled=false`。正常启动，不断电。

**正常断电（enabled=true）**

→ 所有 mailbox command 返回 CONNECTOR_EMERGENCY_STOP。

**损坏状态（record 存在但格式损坏 / 不可读）**

→ **fail closed**。所有 mailbox command 阻断。不自动修复成 false。
→ 提示管理员手动修复：

```
macOS: 打开 Keychain Access，找到 email-connector.emergency-stop，删除或修复。
Windows: 打开凭据管理器，找到 Email Connector emergency stop 凭据，删除或修复。
```

管理员删除该 record 后，下一次启动按 First Run 处理，重新创建 `enabled=false`。

### 单向保险丝

- **MCP 可以开启**：`email_emergency_stop_enable(reason)` — 开启是降级，阻断访问
- **MCP 不能关闭**：没有 `email_emergency_stop_disable` / `toggle` / `set(false)`
- **关闭只能走**：本地 admin CLI `email-connector emergency-stop disable`
- `email_connector_status` 可读状态（含 `enabledAt`、`enabledBy`、`reason`）

### 开启后的返回

```json
{
  "ok": false,
  "errorCode": "CONNECTOR_EMERGENCY_STOP",
  "effectiveDecision": "DENY",
  "decisionSources": ["globalEmergencyStop"],
  "message": "Email Connector Emergency Stop is enabled. All mailbox commands are blocked. A local plugin administrator must manually disable Emergency Stop before mailbox access can resume."
}
```

开启操作幂等，重复调用不报错。

## NTFS 类比

```
global permissions   = 父文件夹的继承 ACE
inheritGlobal: true  = 子文件夹继承父级权限
inheritGlobal: false = 子文件夹关闭继承
```

关闭继承时，像 NTFS 一样给用户两个选择：

1. **Copy** — 把当前 global 权限一次性 snapshot 到本地
2. **Remove** — 清空继承，只用本地权限

## 新建账号默认值

```json
{
  "permissions": {
    "inheritGlobal": true,
    "allowedActions": [],
    "confirmationRequired": [],
    "deniedActions": []
  }
}
```

新账号默认继承全局，作为安全基线。用户可以手动改成 `inheritGlobal: false`。

## 配置界面要求

注册或修改权限时，界面必须：

1. **显示全局权限**（allow / confirm / deny），让用户知道继承了什么
2. **关闭继承时询问**：copy 当前 global 为一次性 snapshot，还是 remove
3. **显示最终 effective permissions**，确认后写入，下一次 connector command 立即生效

## 结构化输出

权限检查不返回简单 true/false。三种结果分别处理：

### PERMISSION_DENIED

| 字段 | 说明 |
|---|---|
| `ok` | false |
| `errorCode` | PERMISSION_DENIED |
| `accountId` | 哪个账号 |
| `action` | 哪个动作 |
| `effectiveDecision` | DENY |
| `decisionSources` | `["global", "account"]` — 可能多个来源 |
| `matchedPermissionRules` | `[{scope, level, action}, ...]` |
| `inheritedGlobal` | true/false（仅相关时） |
| `message` | 人类可读原因 |

```
# 账号显式 deny
decisionSources: ["account"]
message: "This account explicitly denies message.archive."

# global 和 account 都 deny（双来源）
decisionSources: ["global", "account"]
message: "Both global and account permissions deny message.archive."

# 继承 global 但 global 没配
decisionSources: ["defaultUnset"]
message: "This account inherits global permissions, but message.archive is not configured. Unset actions are denied by default."
```

### CONFIRMATION_REQUIRED

确认不是拒绝。需要返回 plan 和 pendingActionId，等二次确认。

**pendingActionId 必须绑定不可篡改的操作内容，但绑定层和执行层要分开。**

`boundContent` 是可展示、可审计的确认绑定层。它只能包含安全元数据和 hash：

- `accountId`
- `action`
- `targetIds`
- `recipientHash` / `toHash` / `ccHash` / `bccHash`
- `subjectHash`
- `bodyHash`
- `createdAt`
- `expiresAt`
- `purpose`

`boundContent` 可以返回给 MCP/CLI、放进 `plan`、写入 audit，或用于确认时的
不可篡改校验。它不能包含 draft subject/body/recipient 原文，也不能包含任何仅为
provider 执行所需的敏感原始参数。

`executionPayload` 是私有执行层。它保存 provider 真正执行动作所需的原文参数，
例如 `to`、`cc`、`bcc`、`subject`、`body`。它必须满足：

- 只存在当前进程内存中；
- 不返回给 MCP/CLI；
- 不进入 `plan`、`safeDetails`、audit、日志、fixture、配置文件；
- 不写入 pending-action 持久化存储；
- TTL 到期删除；
- confirm 成功、confirm 失败、取消、过期、进程退出后删除；
- single-use，一次确认流程结束后不能再次使用。

Hash 只做完整性绑定，不做保密。`bodyHash` 可以证明“确认时绑定的是同一份
body”，但不能还原 body。因此如果 confirm API 只接收 `pendingActionId`，connector
必须短暂保存 `executionPayload`，否则无法调用 `provider.createDraft({ to,
subject, body })`。如果不想保存原文，confirm API 就必须重新提交完整原文，并和
`boundContent` 里的 hash 比对后再执行。

如果以后 pending action 要持久化到文件、数据库或 secure store，必须二选一：

- `executionPayload` 不持久化，confirm 时重新提交原文并校验 hash；
- 或者新增单独的 encrypted-at-rest 设计：使用 Keychain/KMS 类 secure store 保护
  wrapping key 或 data key，用 authenticated metadata 绑定 `accountId`、`action`、
  `pendingActionId`、hash、`expiresAt` 等上下文。

**single-use**：确认后立即失效，不能重复使用。
**过期即失效**：超过 expiresAt 的 pendingActionId 作废。

**确认时必须重新跑完整 gate：**

```
confirm pending action
→ emergencyStop check
→ account still valid
→ permission resolver again
→ provider scope/capability check again
→ pendingActionId boundContent hash/metadata match
→ load private executionPayload
→ execute
→ destroy executionPayload and pending action
```

**确认命令：** `email_pending_action_confirm(pendingActionId)`。
确认失败（权限变更、Emergency Stop 开启等）不得自动重新生成 pendingActionId。
```

| 字段 | 说明 |
|---|---|
| `ok` | false |
| `errorCode` | CONFIRMATION_REQUIRED |
| `accountId` | 哪个账号 |
| `action` | 哪个动作 |
| `effectiveDecision` | CONFIRM |
| `decisionSources` | `["account"]` / `["global"]` |
| `pendingActionId` | 待确认的操作 ID（绑定操作内容） |
| `plan` | { action, accountId, targetIds, hashes, ... }，只含安全元数据和 hash，不含 raw body/subject/recipient |
| `message` | 人类可读原因 |

## 剩余已知缺口

不要把下面这些都包装成"低风险 caveat"。它们的级别不同：

1. Warning 输出不统一。
   当前运行时使用 `warnings`，旧 `_warnings` 形态已经从源码中消失；剩余缺口是 MCP search/get/message output schema 尚未稳定声明该字段，`INSECURE_LOCAL_PERMISSION_STORE` warning builder 仍分散在 core/action wrapper 中。这不影响 allow/deny 决策，但影响 MCP/CLI 调用方稳定解析，应统一成一个公开字段和共享 builder。

2. 高风险 action 代码面主体已经完成，但 confirm-time raw payload hash、部分 confirm-time gate failure audit、provider capability audit 和 live provider validation 还没全闭环。
   当前 MCP/core/provider/CLI 主体已经有 `email_send`、`email_trash`、
   `email_delete_permanent`、`email_reply`、`email_reply_all`、`email_forward`；
   CLI 有 `confirm --id pendingActionId`；MCP 没有 `raw.request`。剩余缺口以 `PLAN.md` 的 Current Work 为准：confirm 最终执行仍有 accountId/provider lookup 风险、raw execution payload 还未重新逐字段 hash 校验、部分确认失败和 provider capability 失败 audit 仍需补齐、live Gmail/Microsoft Graph 写操作还没跑，provider-specific 语义仍需实测。

3. Audit 覆盖范围已经扩到诊断端点，但还不是生产级审计系统。
   `listAccounts`、`health`、`connectorStatus` 当前会写 audit。剩余问题不是这几个
   端点缺 audit，而是 audit 仍是内存日志，且所有前置 gate / 配置错误是否都必须审计
   还需要继续收口。

### 已收口：Emergency Stop

当前代码在 secure-store 写入之后才记录 enable/disable audit；写失败记录
error outcome，不再预先写 success。CLI 传入的 `enabledBy: "cli"` 会进入
Emergency Stop 状态和 audit actor。Keychain 写入使用 `add-generic-password -U`，
不再先删除旧记录再写，避免写失败时抹掉旧保险丝状态。`npm run validate` 已恢复
通过，当前 129 tests 全绿；Emergency Stop 测试走 memory-isolated controller，
Keychain `-U` 语义由本机 `security add-generic-password -h` 帮助输出 grounding。

### Scope check 当前边界

Provider scope check 当前只做 **configured-scope preflight**，也就是读取账号配置
里的 `oauth.scope` 判断配置上是否明显缺少所需 scope。它不尝试证明 live access
token 当前实际授予了哪些 scope。

这是当前接受的边界，不作为当前未闭环项追修。原因是现有三层诊断已经足够自用：

1. connector 本地权限拒绝：`PERMISSION_DENIED` / `CONFIRMATION_REQUIRED` /
   `ACTION_FORBIDDEN` / `CONFIG_ERROR`
2. 配置态 provider scope 明显不足：`PROVIDER_SCOPE_MISSING`
3. provider 真调用失败：`GMAIL_*` / `GRAPH_*` / `OAUTH_REFRESH_FAILED`

Live granted-scope verification 和 provider 401/403 错误归一化是 deferred idea，
不是当前实现目标。文档和状态报告不能把 configured-scope preflight 写成
"actual granted-scope verification"。

### CONFIG_ERROR

| 字段 | 说明 |
|---|---|
| `ok` | false |
| `errorCode` | CONFIG_ERROR |
| `accountId` | 哪个账号 |
| `message` | "This account is missing the permissions field." |

## 权限管理命令

### MCP（Agent 可调用）

```
email_emergency_stop_enable(reason)    ← 单向开启
email_pending_action_confirm(id)        ← 确认待执行动作
email_connector_status                 ← 只读状态
```

### 本地 admin CLI（Agent 不可调用）

```
email-connector permissions show --accountId <id>
email-connector permissions show --global
email-connector permissions evaluate --accountId <id> [--action message.archive]
email-connector permissions evaluate --all
email-connector permissions set --accountId <id> --allow ... --confirm ... --deny ...    ← 加入列表
email-connector permissions unset --accountId <id> --allow ... --confirm ... --deny ...  ← 从列表移除
email-connector permissions reset --accountId <id>
email-connector permissions repair --accountId <id>
email-connector permissions promote-to-secure-store [--all]
email-connector emergency-stop disable
```

**Admin CLI 用 `--accountId` 或 `--address` 直接定位账号，** 绕过 runtime disabled 状态。

**Admin CLI 写命令**（set / reset / repair / promote-to-secure-store / emergency-stop disable）
**依赖平台 secure store 的 user-presence / access-control 机制。**
具体触发行为（是否弹密码/Touch ID）需在实现阶段按平台验证。
show / evaluate / status 只读，不一定需要确认。

`set` 把 action 加到对应列表，`unset` 移除，都不动未传的列表。
同一个 action 可以同时在三组里，最终由 `deny > confirm > allow > unset` 决定。
没有 `replace` 命令——整体替换用 `unset` + `set` 组合即可。

### `permissions show` vs `permissions evaluate`

```
show      = 原始权限记录 + 来源（localFile / macos-keychain / ...）
evaluate  = global + account + inheritGlobal 合并后的 effective permissions
            忽略 Emergency Stop（那是总闸，不代表没权限）
```

### `repair`

写入最小合法默认权限（等同于新账号默认值），不恢复旧自定义权限：
`inheritGlobal: true`，三个数组全空。

### `promote-to-secure-store`

将 global 和各账号的 inline permissions 迁移到 macOS Keychain / Windows Credential
Manager，生成唯一 service 名（如 `email-connector.permissions.account.<accountId>`），
并在配置里写入 `permissionsRef` 替换 inline `permissions`。

迁移顺序：先写 secure store → 读回校验 → 最后替换 config 里的 inline permissions。
任一步失败不删除 inline 原配置，返回 MIGRATION_FAILED。
防止半迁移状态（config 有 permissionsRef 但 secure store 无记录 → 全挂）。

### 本地文件权限警告

允许 vibe coding 使用本地文件权限，不强制特殊启动参数。但每次调用输出：

```json
{
  "warnings": [{
    "code": "INSECURE_LOCAL_PERMISSION_STORE",
    "severity": "high",
    "message": "Permissions are loaded from a local config file. This is not a secure permission boundary because an Agent with file access may modify it. Use permissions promote-to-secure-store to migrate."
  }]
}
```

## 不做

- 不把 `raw.request` 建模成 permissions 里可配置的规则
- global deny 不强制压倒关闭继承的账号
- 不暴露 permissions write 为 MCP tool
- 不做隐式继承；只有显式写入 `inheritGlobal: true` 才继承 global
- MCP 不可关闭 Emergency Stop（只有开启是单向安全降级）
- 不暴露 `raw.request` 命令
- permissionsRef 失败不 fallback 到 inline
- Emergency Stop 损坏不自动修复

### 动作命名规范

所有 action 使用 canonical ID 格式：`域.动词`，如 `label.create`、`draft.delete`。
CLI 可接受短别名（如 `archive`），但内部必须规范化。

## 未闭环

1. Live validation：Gmail/Microsoft Graph 的 send/trash/delete/reply/reply-all/forward
   写操作还没用真实 OAuth 环境验证。
2. Confirm-time 和 provider capability 审计/绑定缺口：按 `PLAN.md` Current Work 补齐 raw execution payload hash 校验、confirm-time permission/config audit、provider capability audit 和最终 provider lookup。
3. Warning 输出统一：以顶层 `warnings` 为公开字段，同步 MCP schema 并抽出共享 warning builder。
