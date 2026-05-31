# 首次运行问题清单

当前状态：尚未全部闭环。`真正未完成` 表示源码、文档或测试证据仍显示需要继续修复；`误报未完成` 表示旧清单里看起来未完成的说法，对当前这一条具体问题已经过时，剩余关联工作会由其他条目继续跟踪。

## 本次复查新增

- [ ] [真正未完成] 权限 CLI 的变更类路径必须避免提前触发全局权限 secure store 副作用。`src/cli.mjs` 在分发 `permissions set` / `unset` / `reset` / `repair` / `promote-to-secure-store` 之前会先加载配置；`src/permissions-cli.mjs` 的 `readRawConfig()` 即使调用方只需要原始 JSON，也会调用 `loadConfig()`。
- [ ] [真正未完成] 全局权限修复 warning 必须只在真实发生时输出，并且内容必须准确。`src/policy.mjs` 现在会说已修复的全局权限记录“已经写回”，但 `EMAIL_CONNECTOR_TEST` 跳过写入或写入失败时，这句话并不成立。
- [ ] [真正未完成] 测试需要默认的 no-secure-store 或 memory 权限来源，不能只依赖全局 `EMAIL_CONNECTOR_TEST`。这个环境变量只阻止一条 repair 写入路径，但默认 `mergePolicy()` 仍可能读取操作者真实的全局权限 Keychain 记录。

## 逐项真假分类

- [x] 1. [误报未完成；原始缺陷已修复] 全局权限首次运行不再写入一个未检查结果的空 secure-store 模板，然后把内存策略标成 `secureStore`。`src/policy.mjs` 现在把 `NOT_FOUND` 映射成 `secureStore-missing`。剩余的产品行为和文档不一致问题由第 2 项跟踪。
- [ ] 2. [真正未完成] 全局权限首次运行的目标行为仍未统一。当前代码对 `NOT_FOUND` 使用不写入的 `secureStore-missing` 路径，但 `Per-Account Permissions Plan.md` 仍写着首次运行会自动创建空的 `email-connector.permissions.global/global` 模板。这里必须二选一并落地：要么实现带写入检查和读回验证的自动创建；要么把当前不写入的 bootstrap / repair 流程写进文档。
- [ ] 3. [真正未完成] 配置规范化仍然带有 secure-store 副作用。`src/config.mjs` 在规范化时调用 `mergePolicy(parsed.policy)`；`mergePolicy()` 默认会读取全局权限 secure-store 记录，并且在已有记录缺字段时可能尝试 repair 写入。
- [x] 4. [误报未完成；Emergency Stop 首次运行写入已修复] Emergency Stop 首次运行现在会检查 `enabled=false` secure-store 写入结果。`src/emergency-stop.mjs` 在 `writeToKeychain(empty)` 返回 false 时会返回 `enabled: true` 和 `_status: "first-run-write-failed"`，即 fail-closed，不再伪装成 disabled first-run 状态。
- [x] 5. [误报未完成；`set` / `unset` / `reset` 已修复] 账号级 `permissionsRef` 管理命令在普通变更命令里不再静默初始化缺失的 secure-store 记录。`readOrInitKeychainPermissions()` 对 `NOT_FOUND` 返回 `CONFIG_ERROR`；只有显式 `repair` 会 bootstrap 该记录。
- [ ] 6. [真正未完成] 已存在但缺字段的全局权限记录仍未安全闭环。`src/policy.mjs` 里的 repair 写入忽略了 `writeSecureStore()` 返回值；warning 还是普通字符串，而且可能声称写回已经发生，即使实际没有写回。要么实现检查写入结果并输出稳定 warning，例如 `GLOBAL_PERMISSIONS_REPAIRED`；要么修改已记录的目标行为。
- [ ] 7. [真正未完成] 完整验证仍未对全局权限首次运行路径隔离。Emergency Stop 测试已经使用 memory-isolated controller，但很多测试仍用默认 policy 构造配置，因此 `mergePolicy()` 仍可能读取操作者真实的全局权限 Keychain 记录。
- [x] 8. [误报未完成；共享 helper 已修复] secure-store 权限写入不再使用 delete-before-add 替换语义。`writeSecureStore()` 现在使用 `security add-generic-password -U` 写入，避免新记录写入成功前先删除旧记录。
- [ ] 9. [真正未完成] secure-store 权限管理调用方仍丢失过多安全的 `writeSecureStore()` 失败细节。`writeSecureStore()` 已能报告 `TIMEOUT`、`SECURITY_MISSING`、`ACCESS_DENIED`、`INVALID_INPUT` 等类别，但管理命令调用方大多仍把失败压成泛化的 `MIGRATION_FAILED`。
