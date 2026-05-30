# Per-Account Permissions Design

**状态：v5，实现中。**

## 实现进度

| Phase | 内容 | 状态 | 测试 |
|---|---|---|---|
| 1 | 权限模型基础 (permissions.mjs) | ✅ 完成 | 12 新, 76 总 全过 |
| 2 | Emergency Stop + connector_status | ✅ 完成 | 6 新, 82 总 全过, live smoke |
| 3 | 结构化输出集成到 actions.mjs | 进行中 | — |
| 4 | CONFIRMATION_REQUIRED + pendingActionId | ✅ 完成 | create/confirm/expire/single-use |
| 5 | Provider scope check | ✅ 完成 | Gmail scope map, 4 测试 |
| 6 | Admin CLI: show/evaluate/set/unset | ✅ 完成 | 读写 accounts.json, 86 测试 |
| 7 | promote-to-secure-store | 待定 | 需 Keychain 集成 |
| 8 | 新 MCP tools (send/trash 等) | 待定 | 需 provider 实现 |

## 核心模型

权限强度只有一条规则：

```
deny > confirm > allow > unset
```

没有 `HARD_FORBIDDEN` 特殊层。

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
  "deniedActions": ["message.send"]
}

// 每账号
{
  "accounts": [{
    "accountId": "gmail_dev",
    "permissions": {
      "inheritGlobal": true,
      "allowedActions": ["message.send"],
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

逻辑 schema 缺字段或缺记录 → 合法。

**First Run（secure-store record 不存在）**→ 自动创建空模板。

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
| deny send | allow send | true | **deny** |
| deny send | allow send | false | **allow** ← 账号不继承，global deny 不参与 |
| allow send | deny send | true | **deny** |
| confirm send | allow send | true | **confirm** |
| allow send | unset | true | **allow** |
| allow send | unset | false | **deny** ← global allow 不继承 |
| unset | allow send | true/false | **allow** |

### 7. `raw.request` 和永久禁止动作

**`raw.request` 不暴露为 connector command。** 不放在 global deny 里。

如果将来有永远不能放开的动作，单独加 `systemDeniedActions`，
不要塞进 global permissions——因为 `inheritGlobal: false` 可以绕过。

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

Emergency Stop 记录**不参与启动自动修复**（见下节）。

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
  "action": "message.send",
  "message": "This account allows message.send, but the OAuth token does not include the required provider scope."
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
唯一允许绕过的 MCP tool：`email_connector_status`、`email_emergency_stop_enable`。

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
message: "This account explicitly denies message.send."

# global 和 account 都 deny（双来源）
decisionSources: ["global", "account"]
message: "Both global and account permissions deny message.send."

# 继承 global 但 global 没配
decisionSources: ["defaultUnset"]
message: "This account inherits global permissions, but message.send is not configured. Unset actions are denied by default."
```

### CONFIRMATION_REQUIRED

确认不是拒绝。需要返回 plan 和 pendingActionId，等二次确认。

**pendingActionId 必须绑定不可篡改的操作内容：** accountId、action、targetIds、
recipient/to/cc/bcc、subject/body hash、createdAt、expiresAt、purpose。
**single-use**：确认后立即失效，不能重复使用。
**过期即失效**：超过 expiresAt 的 pendingActionId 作废。

**确认时必须重新跑完整 gate：**

```
confirm pending action
→ emergencyStop check
→ account still valid
→ permission resolver again
→ provider scope/capability check again
→ pendingActionId bound content match
→ execute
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
| `plan` | { action, accountId, targetIds, ... } |
| `message` | 人类可读原因 |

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
email-connector permissions evaluate --accountId <id> [--action message.send]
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

- 不做 HARD_FORBIDDEN 特殊层
- global deny 不强制压倒关闭继承的账号
- 不暴露 permissions write 为 MCP tool
- 不做隐式继承；只有显式写入 `inheritGlobal: true` 才继承 global
- MCP 不可关闭 Emergency Stop（只有开启是单向安全降级）
- 不暴露 `raw.request` 命令
- permissionsRef 失败不 fallback 到 inline
- Emergency Stop 损坏不自动修复

### `delete` 拆分

- `message.trash` — 移到垃圾箱
- `message.deletePermanent` — 永久删除

第一版只实现 `message.trash`。

### 动作命名规范

所有 action 使用 canonical ID 格式：`域.动词`，如 `message.send`、`draft.delete`。
CLI 可接受短别名（如 `send`），但内部必须规范化。

## 待决定

1. `email_send` / `email_trash` 等 MCP tool 和 provider 实现时机。
