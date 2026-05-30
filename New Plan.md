# New Plan — Config Cache & Hot Reload

## 问题

当前 MCP server 每次 tool call 都走完整路径：

```
读文件 → JSON.parse → normalizeConfig → 每个账户编译 selectorRules → 创建 connector
```

虽然功能上能读到新配置，但编译是白做的。用户手动编辑 `accounts.json` 后，
文件没变的那段时间里，每次调用都重新编译同样的 rules。

## 目标

- MCP server 启动后，配置编译一次
- 配置文件没变 → 复用缓存的编译结果（快路径）
- 配置文件变了（mtime 不同）→ 重新加载 + 重新编译（慢路径）
- CLI 不动（每次都是新进程，无所谓）

## 方案：mtime 缓存层

新增 `src/config-cache.mjs`，暴露一个函数：

```
getCachedConfig(configPath):
  取文件 mtime
  如果 mtime === 上次缓存的 mtime → 返回缓存
  否则 → loadConfig() → 缓存新结果 + 新 mtime → 返回

reloadConfig(configPath):
  清缓存 → 调 getCachedConfig → 返回新编译结果
```

MCP server 的 `connectorFactory`：

```
改前: () => createConnector({ configPath })
改后: () => createConnector({ config: getCachedConfig(configPath) })
```

## 附加增强

1. **`email_config_reload`** MCP tool
   - 强制清缓存、重新加载
   - 返回 reload 后的 health（含账户列表、policy、configFileMtime）
   - agent 改完配置后可主动调用，确认变更生效

2. **health 里加 `configFileMtime`**
   - 返回配置文件的最后修改时间（ISO 字符串）
   - 调用方不用 reload 也能确认当前用的是哪个版本的配置

## 不做

- 不用 `fs.watch`（macOS 上不可靠，会重复触发）
- 不在 CLI 里加缓存（每次新进程，没意义）
- 不做配置 diff（先不引入复杂度，reload 返回 health 够用）

## 待决定

- `email_config_reload` 返回内容：只返回 reload 后的 health？还是加 `previous`/`current` 对比？
