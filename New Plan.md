# New Plan — Config Cache & Hot Reload

**状态：已废弃。** 经 benchmark 验证，50 账户 500 条规则下每次 config 编译仅
1.7ms，占一次 Gmail API 调用（200-800ms）的不到 1%。加缓存层的复杂度不值得。

## 原始方案

### 问题

当前 MCP server 每次 tool call 都走完整路径：

```
读文件 → JSON.parse → normalizeConfig → 每个账户编译 selectorRules → 创建 connector
```

虽然功能上能读到新配置，但编译是白做的。用户手动编辑 `accounts.json` 后，
文件没变的那段时间里，每次调用都重新编译同样的 rules。

### 方案：mtime 缓存层

新增 `src/config-cache.mjs`，暴露一个函数：

```
getCachedConfig(configPath):
  取文件 mtime
  如果 mtime === 上次缓存的 mtime → 返回缓存
  否则 → loadConfig() → 缓存新结果 + 新 mtime → 返回
```

MCP server 的 `connectorFactory`：

```
改前: () => createConnector({ configPath })
改后: () => createConnector({ config: getCachedConfig(configPath) })
```

### 附加增强

1. `email_config_reload` MCP tool
2. health 里加 `configFileMtime`

## 废弃原因

Benchmark 实测：

| 场景 | 账户 | 规则 | 每次编译 |
|---|---|---|---|
| 当前实际配置 | 6 | 23 | 0.21ms |
| 合理规模 | 10 | 70 | 0.23ms |
| 极端规模 | 50 | 500 | 1.74ms |

极端场景下编译开销仅占一次 API 调用的 0.2%~0.9%。加缓存换来的性能提升肉眼不可见，
却引入 mtime 比较、缓存失效、文件删除/改名边界情况等额外复杂度。

**结论：全部不做。**
