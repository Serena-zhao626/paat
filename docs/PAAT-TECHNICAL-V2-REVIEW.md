# PAAT 跨设备同步 v2 — 技术复盘

> 日期: 2025-06-25  
> 状态: 后端部署成功，前端因网络环境问题暂停

---

## 一、需求转化：从"人话"到"技术操作"

### 你说了什么
> "使手机端和电脑端同步"

### 我理解成了什么

1. **同步什么**：整个数据库（所有表、所有数据）作为一个整体 blob 传输，不做逐字段增量同步。因为你是单用户两台设备，不是多人协作，整库替换更简单可靠。

2. **存在哪里**：Cloudflare D1（云端 SQLite），通过一个 Worker（云端函数）提供读写接口。选择 Cloudflare 是因为项目已经在用它的 Pages 服务，D1 免费额度够用。

3. **怎么鉴权**：每台设备在设置页输入同一个密码 → 浏览器本地做 SHA-256 哈希 → 请求时放在 HTTP 头里 → Worker 端比对。密码本身不传输、不进代码仓库。

4. **冲突怎么办**：比较版本号，不一致就弹窗让你手动选保留哪边，而不是自动覆盖。

5. **保底**：JSON 导出导入功能永久保留，云端挂了也能用。

### 技术操作的转化链路

```
你的需求                    → 技术概念              → 具体实现
──────────────────────────────────────────────────────────────
"两台设备看到相同数据"       → 客户端-服务端同步     → 浏览器 fetch() → Worker
"数据安全，别人看不到"       → HTTP 头鉴权          → X-PAAT-Token: <sha256>
"改了数据自动同步"          → 事件驱动 + 防抖      → onDirty 监听 → 3s 后推送
"两边都改了怎么办"          → 乐观锁冲突检测        → baseVersion 比较 → 弹窗
"密码不进代码"              → 运行时配置 + 环境变量 → localStorage + wrangler secret
"云端保留历史"              → 数据库轮转存储        → D1 保留最近 10 份 blob
```

---

## 二、做了哪些尝试，哪些成功/失败

### 成功项

| # | 做了什么 | 结果 | 为什么做 |
|---|---------|------|---------|
| 1 | 阅读完整代码库结构 | ✅ 理解了 PWA 架构、数据模型、路由、现有导出导入逻辑 | 不改现有功能，只在上面叠加同步层 |
| 2 | 创建 Cloudflare D1 数据库 | ✅ `paat-sync-db` 创建成功 | 云端存储同步数据 |
| 3 | 编写 Worker 代码 (GET/PUT 端点) | ✅ 编译无错，4 个版本成功部署 | 提供 API 供浏览器调用 |
| 4 | 设置鉴权密码 | ✅ secret 设置成功 | 保护数据不被未授权访问 |
| 5 | 编写前端同步服务 | ✅ TypeScript 编译通过，Vite 构建成功 | 浏览器端的同步逻辑 |
| 6 | 创建同步设置界面 | ✅ 密码输入、状态显示、手动按钮、冲突弹窗 | 用户操作入口 |
| 7 | 集成到 AppShell | ✅ 自动拉取、3 秒自动推送、5 分钟轮询、状态指示器 | 自动化同步，减少手动操作 |
| 8 | 编写纯 JS SHA-256 | ✅ 与 Node.js/浏览器原生 hash 完全一致 | 解决非安全上下文的兼容问题 |

### 失败项

| # | 做了什么 | 结果 | 原因 |
|---|---------|------|------|
| 1 | 测试 Worker 连接 | ❌ TCP 超时 | `workers.dev` 域名在中国被 GFW 阻断 |
| 2 | 使用 crypto.subtle 做 SHA-256 | ❌ 在手机上生成的是弱 hash | `http://192.168.x.x` 不是 HTTPS，浏览器拒绝执行加密操作 |
| 3 | 纯 JS SHA-256 修复后推送 | ❌ 仍然 401 | 可能 localStorage 中仍存着旧 hash，需要重新配置同步密码 |

### 未完全验证（因暂停）

- 手机端通过代理访问 Worker 的实际效果
- 版本冲突弹窗的实际触发流程
- D1 历史记录轮转是否正常
- 长时间运行下自动轮询的稳定性

---

## 三、作为非程序员，需要理解的计算机通用知识

### 1. 客户端与服务端（Client vs Server）

```
你的 PWA（浏览器/手机）  ──HTTP请求──▶  Cloudflare Worker（云端函数）
                          ◀──JSON响应──
```

- **客户端**：你设备上的 PWA，数据在浏览器本地（OPFS/IndexedDB）
- **服务端**：Cloudflare 上的 Worker，接收请求并操作 D1 数据库
- **同步**：客户端把本地数据打包上传（PUT），或者下载远端数据（GET）
- **类比**：就像把文件上传到网盘（PUT），然后另一台设备从网盘下载（GET）

### 2. HTTP 请求和 Header

```
浏览器发送给 Worker 的请求：
┌─────────────────────────────────┐
│ PUT /api/sync/blob              │  ← 路径：告诉 Worker 要做什么
│ Host: paat-sync.xxx.workers.dev │  ← 主机：送到哪里
│ X-PAAT-Token: 269a45e2...       │  ← 鉴权头：证明你有权限
│ Content-Type: application/json  │  ← 格式：数据是 JSON
│                                 │
│ { "baseVersion": 5, "blob":... }│  ← 请求体：实际数据
└─────────────────────────────────┘
```

- Header 是请求的"信封"，携带元信息
- `X-PAAT-Token` 是我们自定义的鉴权头，相当于门禁卡
- 浏览器通过 `fetch()` 函数发送这些请求

### 3. 哈希（Hash）

```
密码 "zsj20182019"
      │
      ▼ SHA-256（单向数学函数）
269a45e2dde1ffbd0f5f4dcf3c811f0ad6e818d1079bcb382201a788be969aef
```

核心性质：
- **确定性**：相同输入 → 永远相同输出（这是同步能在两台设备上用同一密码的基础）
- **单向性**：知道 hash 推不出原密码（所以 hash 泄漏也不要紧）
- **雪崩效应**：密码改一个字符，hash 面目全非

### 4. 安全上下文（Secure Context）

| 访问方式 | 是否安全上下文 | crypto.subtle 可用？ |
|----------|:------------:|:-------------------:|
| `https://xxx.com` | ✅ | ✅ |
| `http://localhost` | ✅ | ✅ |
| `http://127.0.0.1` | ✅ | ✅ |
| `http://192.168.x.x` | ❌ | ❌ |

这是浏览器的安全策略。`localhost` 是特例（本地回环），但局域网 IP 不是。这就是为什么电脑端（localhost）可能正常，但手机通过 WiFi IP 访问时加密功能被禁用。

### 5. DNS 解析 vs TCP 连接

```
你的网络请求：
1. DNS 解析：paat-sync.xxx.workers.dev → 31.13.94.49 ✅（成功）
2. TCP 连接：连接 31.13.94.49:443           ❌（被 GFW 阻断）
```

- DNS 把域名翻译成 IP 地址（像查电话号码）
- TCP 连接是真正建立通信通道（像拨通电话）
- GFW（防火长城）可以在第 2 步选择性阻断某些域名的 IP 地址
- 这就是为什么 `workers.dev` 能解析到 IP 但连不上

### 6. localStorage

```javascript
// 浏览器里存数据的地方，刷新/关机不丢失
localStorage.setItem('paat_sync_config', '{"workerUrl":"...","tokenHash":"..."}')
localStorage.getItem('paat_sync_config')  // 读取
```

- 同步密码的 hash、Worker URL、版本号都存在这里
- 仅限当前浏览器/设备，不会自动同步（得手动设置）
- 和我们之前做 JSON 导入导出的数据不同——这是 PWA 的配置，不是业务数据

### 7. CORS（跨域资源共享）

```
PWA (192.168.1.21:5173)  →  Worker (workers.dev)
       不同域                      不同域
               └── 跨域请求 ──┘
```

浏览器默认禁止跨域请求。Worker 必须返回特殊的 Header（`Access-Control-Allow-Origin: *`）告诉浏览器"我允许你跨域访问我"。没这个的话，即使网络通，浏览器也会拦截。

### 8. 乐观锁（Optimistic Concurrency）

```
时间线：
  设备A: 拉取(v5) → 修改 → 推送(baseVersion=5) → Worker 检查 5==5 ✅ → 变成 v6
  设备B: 拉取(v5) → 修改 → 推送(baseVersion=5) → Worker 检查 5≠6 ❌ → 409 冲突
```

- 不是真的"锁"，而是版本号校验
- `baseVersion` = "我上次同步时的版本号"
- Worker 比对：你给我的 baseVersion 还是不是现在的版本？不是 → 说明别人改过了 → 冲突
- 这种模式叫"乐观"因为它假设大多数时候不会有冲突，只在真正发生时才处理

---

## 四、代码变更清单

| 文件 | 操作 | 用途 |
|------|------|------|
| `wrangler.toml` | 新建 | Cloudflare 部署配置 |
| `functions/api/sync.ts` | 新建 | Worker 代码，2 个 API 端点 + 鉴权 |
| `src/utils/crypto.ts` | 新建 | 纯 JS SHA-256 |
| `src/services/sync.ts` | 新建 | 同步逻辑（推送/拉取/版本/冲突） |
| `src/hooks/useSync.ts` | 新建 | React 状态管理 |
| `src/context/SyncContext.tsx` | 新建 | 全局共享同步状态 |
| `src/components/settings/SyncSection.tsx` | 新建 | 同步设置界面 |
| `src/components/settings/SettingsPage.tsx` | 修改 | 加入同步区域 |
| `src/components/layout/AppShell.tsx` | 修改 | 自动同步触发 + 状态指示器 |
| `src/App.tsx` | 修改 | 加入 SyncProvider |
| `src/db/connection.ts` | 修改 | 加入 onDirty 监听 |
| `src/context/AuthContext.tsx` | 修改 | 改用共享 SHA-256 |
| `.gitignore` | 修改 | 排除 .wrangler |

共 13 个文件，+975 行，3 个 git commit。

---

## 五、当前状态和后续路径

### 当前状态

```
✅ Worker 部署成功  → https://paat-sync.sijiazhao863.workers.dev
✅ D1 数据库就绪    → paat-sync-db
✅ 鉴权已设置       → SHA-256("zsj20182019")
✅ 前端 UI 完整     → 设置页面可操作
❌ 国内网络不通     → workers.dev 被墙
❌ 非安全上下文     → 局域网 IP 加密功能受限
⚠️  鉴权联调未完成  → 401 问题待定位根因
```

### 后续如果有需要

| 路径 | 难度 | 适用场景 |
|------|------|---------|
| 绑定自定义域名 | 中 | 有域名，国内直连 |
| 换国内云（阿里云/腾讯云函数） | 高 | 纯国内用户 |
| 纯局域网同步（WebRTC/蓝牙） | 高 | 两台设备在同一网络 |
| 继续用 JSON 导出导入 | 无 | 低频同步，当前最实用 |
| 端到端加密后再上云 | 高 | 安全要求更高的场景 |

---

*文档结束。相关: PAAT-TECHNICAL-DESIGN.md §5*
