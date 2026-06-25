# PAAT (个人资产追踪) 技术设计文档

> 版本: 1.0  
> 日期: 2025-06-25  
> 状态: 核心功能已完成，跨设备同步方案设计中

---

## 目录

1. [项目概述](#1-项目概述)
2. [技术架构](#2-技术架构)
3. [数据模型](#3-数据模型)
4. [已完成功能详解](#4-已完成功能详解)
5. [跨设备同步方案](#5-跨设备同步方案)
6. [安全设计](#6-安全设计)
7. [实施路线图](#7-实施路线图)
8. [附录：设计决策记录](#8-附录设计决策记录)

---

## 1. 项目概述

### 1.1 定位

PAAT 是一个**私人财务总控台 PWA**，核心功能：

- 记录多个银行/支付/券商平台上的理财产品持仓
- 模拟资产配置方案，对比不同产品组合的预期收益
- 跟踪到期日历，提示到期处置
- 跨币种资产统一视图（CNY/GBP/USD/EUR）

### 1.2 核心设计原则

| 原则 | 说明 |
|------|------|
| **本地优先** | 数据主权在用户设备，浏览器本地存储（OPFS/IndexedDB），不依赖服务器 |
| **PWA 离线可用** | 安装为独立应用，无网络时完全可用 |
| **最小依赖** | 零外部图表库，SVG 自绘；零后端框架，单文件 Workers |
| **财务数据安全** | 鉴权在设备端，密钥不进仓库，冲突时让用户决策而非自动覆盖 |

---

## 2. 技术架构

### 2.1 技术栈

```
前端: React 19 + TypeScript + Tailwind CSS 4
构建: Vite 8 + vite-plugin-pwa
数据库: sql.js (SQLite compiled to WASM)
持久化: OPFS (Chromium) / IndexedDB (Safari/Firefox fallback)
计算: decimal.js (精确十进制运算，避免浮点误差)
部署: Cloudflare Pages (静态站点) + Cloudflare Workers + D1 (待建)
```

### 2.2 目录结构

```
src/
├── components/
│   ├── allocate/          # 资产配置方案（核心业务）
│   │   ├── AllocatePage.tsx      # 配置方案列表
│   │   ├── PlanDetail.tsx        # 方案详情（产品CRUD、执行、撤销）
│   │   ├── PlanCompare.tsx       # 多方案对比
│   │   └── ReturnChart.tsx       # SVG收益对比图表（柱状/折线）
│   ├── dashboard/         # 总资产看板
│   │   ├── DashboardPage.tsx     # 主看板（原币/人民币切换、到期提醒）
│   │   ├── MetricCards.tsx       # 指标卡片
│   │   └── CurrencyToggle.tsx    # 币种视图切换
│   ├── products/          # 产品目录
│   │   └── ProductCatalogPage.tsx # 产品CRUD、搜索、上下架
│   ├── calendar/          # 到期日历
│   ├── settings/          # 设置（水位线、汇率、导入导出）
│   ├── data/              # 数据管理弹窗（账户、持仓、收支）
│   ├── disposition/       # 持仓处置
│   ├── layout/            # AppShell + TabBar
│   └── shared/            # 通用组件
├── db/
│   ├── schema.ts          # SQLite 建表语句
│   ├── connection.ts      # 数据库初始化、持久化（OPFS/IDB）、自动保存
│   └── migrations.ts      # Schema 版本迁移
├── models/                # 数据访问层（每个表一个文件）
├── logic/                 # 业务计算（看板聚合、收益计算、到期对比）
├── hooks/                 # React hooks
├── importExport/          # JSON/Excel 导入导出
├── types/                 # TypeScript 类型定义
├── constants/             # 常量（币种、产品类型、平台等）
└── utils/                 # 工具函数（日期、decimal 格式化）
```

### 2.3 路由（Hash-based）

| Hash | 页面 | TabBar |
|------|------|--------|
| `#/` | 总资产看板 | 📊 看板 |
| `#/allocate` | 资产配置方案 | 📋 配置 |
| `#/products` | 产品目录 | 🏷️ 产品 |
| `#/calendar` | 到期日历 | 📅 日历 |
| `#/settings` | 设置 | ⚙️ 设置 |

---

## 3. 数据模型

### 3.1 核心实体关系

```
account (账户)           product (产品目录)
    │                         │
    │ 1:N                      │ (引用)
    ▼                         ▼
holding (持仓) ◄──── allocation_item (配置项)
    │                         │
    │ 1:1                     │ N:1
    ▼                         ▼
disposition (处置)      allocation_plan (配置方案)
```

### 3.2 表结构

#### account — 账户
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PK | |
| name | TEXT | 账户名称，如"工资卡" |
| platform | TEXT | 平台，如"工商银行"、"支付宝" |
| account_type | CHECK(银行,三方支付,券商) | |
| currency | CHECK(CNY,GBP,USD,EUR) | |
| region | CHECK(境内,境外) | |
| balance | TEXT | 活期余额（decimal 字符串） |

#### product — 产品目录（大池子）
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PK | |
| name | TEXT | 产品名称 |
| issuer | TEXT | 发行机构/平台 |
| product_type | CHECK(定期理财,结构性存款,现金管理,场外公募基金) | |
| risk_level | CHECK(PR1,PR2,PR3) | 风险等级 |
| term_days | INTEGER | 期限天数 |
| expected_annual_return | TEXT | 预期年化收益率（可为 null） |
| expected_return_min | TEXT | 收益下限（结构性存款用） |
| expected_return_max | TEXT | 收益上限（结构性存款用） |
| capital_protected | INTEGER | 是否保本 (0/1) |
| min_purchase | TEXT | 起购金额 |
| entry_date | TEXT | 录入日期（即当日平台显示的日期） |
| still_available | INTEGER | 是否仍在售 (0/1) |

#### allocation_plan — 配置方案
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PK | |
| name | TEXT | 方案名称，如"稳健型方案A" |
| notes | TEXT | 备注 |

#### allocation_item — 配置明细
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PK | |
| plan_id | INTEGER FK | 所属方案 |
| product_name | TEXT | 产品名称（可从 product 目录选择或手动输入） |
| platform | TEXT | 平台（可从关联账户自动填充） |
| invest_amount | TEXT | 投入金额（decimal 字符串） |
| currency | CHECK(CNY,GBP,USD,EUR) | 币种 |
| expected_annual_return | TEXT | 预期年化 |
| term_days | INTEGER | 期限天数（现金管理=0） |
| **product_subtype** | CHECK(现金管理,持有期固收,到期自动型) | **新增字段**，区别赎回机制 |
| risk_level | CHECK(PR1,PR2,PR3) | |
| start_date | TEXT | 投入日期 |
| end_date | TEXT | 到期日期（现金管理为 null） |
| status | CHECK(计划中,已执行,已到期) | |
| converted_holding_id | INTEGER FK | 执行后关联的持仓ID |
| notes | TEXT | 备注 |

#### holding — 实际持仓
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PK | |
| account_id | INTEGER FK | 关联账户 |
| product_name | TEXT | |
| holding_type | CHECK(定期理财,结构性存款,现金管理) | |
| principal | TEXT | 本金 |
| currency | CHECK(CNY,GBP,USD,EUR) | |
| expected_annual_return | TEXT | |
| start_date | TEXT | |
| end_date | TEXT | |
| status | CHECK(持有中,已到期,提前赎回,已处置) | |
| risk_level | CHECK(PR1,PR2,PR3) | |

#### disposition — 处置记录
| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER PK | |
| holding_id | INTEGER FK UNIQUE | 1:1 关联持仓 |
| disposition_type | CHECK(续投同款,赎回到活期,换其他产品,部分赎回) | |
| actual_amount | TEXT | 实际到手金额 |
| actual_annual_return | TEXT | 实际年化 |
| deviation | TEXT | 与预期的偏差 |
| disposition_date | TEXT | 处置日期 |

### 3.3 关键设计决策

**Q: 为什么金额字段用 TEXT 而非 REAL？**
A: SQLite 的 REAL 是浮点数，会产生 `0.1 + 0.2 !== 0.3` 的问题。所有金额以 decimal 字符串存储，计算时通过 `decimal.js` 保证精度。

**Q: 为什么 `product_subtype` 不放在 product 表？**
A: product 表描述的是"这个产品在平台上的客观属性"（定期理财/结构性存款/现金管理），而 product_subtype 是配置层面的主观分类——同一个 30 天定期理财，用户可以当成"到期自动型"（看到期日）也可以当成"持有期固收"（关心至少持有多少天）。在 allocation_item 层面做这个区分，不污染产品目录的客观性。

---

## 4. 已完成功能详解

### 4.1 总资产看板

**功能**：聚合所有账户余额 + 持仓本金，按币种 / 人民币双视图展示。

**原币视图卡片化**（v1.1）： 每种币种独立彩色卡片展示余额 + CNY 等值。
```
CNY (红)  │  USD (蓝)
GBP (紫)  │  EUR (绿)
```
不设统一的 CNY 汇总（原币模式的本意就是看各币种独立情况）。

### 4.2 产品目录

**功能**：维护一个跨平台的产品信息库（大池子），记录各平台在售产品的客观属性。

**用途**：
- 在不同平台间快速定位同一产品，对比收益变化
- 作为配置方案"添加产品"的数据源（下拉选择自动填充）

**关键字段解读**：
- `entry_date`：录入日期 = 你在平台上看到该产品的当天日期。配合 `still_available` 可以判断产品是否还在售、预期年化是否变化
- `expected_annual_return`：你输入的一定是基于当天平台显示的固定值（手动输入，非动态抓取）
- `expected_return_min/max`：仅结构性存款关注此区间

### 4.3 资产配置方案

**功能**：从产品目录（或手动）挑选产品，设定投入金额，模拟到期收益，多方案横向对比。

#### 4.3.1 产品子类型（v1.0 新增）

配置方案中每个产品可选择子类型，决定期限字段的行为：

| 子类型 | term_days 含义 | 收益预览 |
|--------|---------------|----------|
| 💰 现金管理 | 自动=0，无固定期限 | 展示 30/60/90/120/180/365 天多周期预估 |
| 🔒 持有期固收 | 最少持有 X 天后可赎回 | 按 X 天计算到期收益 |
| 📅 到期自动型 | 固定封闭天数，到期自动兑付 | 按 X 天计算到期收益 |

**设计理由**：现金管理（零钱通/余额宝类）填 0 天后预估收益为 0，无法和固收产品对比。改为多周期预估后，可以按 30/60/90/120 天来看"如果持有一段时间大概能拿多少"，和固收产品同屏对比。

#### 4.3.2 平台关联账户

添加产品时选择"关联账户"，自动填充 `platform` 和 `currency`。来源于 `account` 表（和数据管理中"添加持仓"的关联账户是同一套）。券商类型已保留，后续扩展。

#### 4.3.3 统一金额

工具栏 `统一金额: [____] [应用到全部(N个)]`，一键批量设置方案内所有产品的投入金额，方便等额对比。

#### 4.3.4 执行与撤销

- **执行**：将配置项转为实际持仓。同时**从关联账户余额中扣除**投入金额（decimal 精确计算）
- **撤销**：删除对应持仓，配置项恢复"计划中"，**归还金额到账户余额**

#### 4.3.5 收益对比图表（ReturnChart）

纯 SVG 实现，零外部依赖。

- **柱状图模式**（默认）：分组柱状图，每个持有周期一组柱子，产品多时易于横向对比
- **折线图模式**：适合观察单个产品的收益增长趋势
- 右上角切换按钮
- Hover 显示具体数值 tooltip
- 仅当方案有 ≥2 个产品时渲染

#### 4.3.6 多方案对比（PlanCompare）

- 方案摘要卡片（投入、预估收益、加权年化、产品数）
- 柱状图：总投入 / 预估收益 / 平台分布 / 风险分布对比
- **收益增长曲线**：各方案按加权年化推算的收益增长曲线（跨方案对比）
- 投资效率（每万元预期收益）

### 4.4 产品目录 → 配置方案的连接

配置方案"添加产品"表单中：

```
┌─ 从产品目录选择（自动填充）────── [▼] ─┐  ← 靛蓝色下拉框
│  工银稳健14天 · 工商银行 · 2.8% · 14天  │
│  招行日日盈 · 招商银行 · 2.1% · 1天     │
│  — 手动输入 —                          │
└─────────────────────────────────────────┘
┌─ 产品名称 * ────────────────────────────┐  ← 自动填充后可修改
└─────────────────────────────────────────┘
```

选择产品后自动填充：`product_name`, `expected_annual_return`, `term_days`, `risk_level`, `product_subtype`。

### 4.5 到期日历

- 逾期持仓：红色卡片，突出显示逾期天数 + 处置/对比按钮
- 未来到期：按时间排序，显示剩余天数
- 产品对比：选择持仓后，从产品目录匹配期限 ±30 天、同风险等级的替代产品

---

## 5. 跨设备同步方案

### 5.1 问题定义

**真实场景**：用户一个人使用，在电脑端录入/修改数据后，手机端打开 PWA 看到的不是最新数据。这是一个**延迟同步问题**，不是并发冲突问题。

**当前状态**：数据存在浏览器本地（OPFS/IndexedDB），设备和设备之间完全隔离。

### 5.2 设计原则

1. **最小化变更**：复用现有 `jsonExport`/`jsonImport` 的整库序列化逻辑，不做字段级增量同步
2. **冲突时通知用户，不自动决策**：财务数据绝不能"系统帮你丢了还不吭声"
3. **鉴权在设备端**：密钥不进仓库、不写死在源码
4. **本地优先，云端为辅**：PWA 离线能力不变，网络不可用时本地正常工作

### 5.3 方案设计：Cloudflare Worker + D1 整库 Blob 同步

#### 5.3.1 架构

```
┌─────────────┐         ┌──────────────────┐        ┌──────────┐
│  浏览器(桌面) │──PUT──▶│  Cloudflare Worker │──读写──▶│  D1 数据库 │
│  sql.js     │◀─GET───│  /api/sync        │        │  (blobs) │
└─────────────┘         └──────────────────┘        └──────────┘
       │                        │
       │  Auth: X-PAAT-Token    │  校验 token hash
       │  (本地存储的密码)        │  匹配才放行
       │                        │
┌─────────────┐                 │
│  浏览器(手机) │────────────────┘
│  sql.js     │
└─────────────┘
```

#### 5.3.2 API 设计（2 个端点）

```
GET  /api/sync/blob
  请求头: X-PAAT-Token: <device_token>
  响应:
    200 { version: number, updated_at: string, blob: <base64 encoded db> }
    401 未授权
    404 尚无数据

PUT  /api/sync/blob
  请求头: X-PAAT-Token: <device_token>
  请求体: { version: number, blob: "<base64>" }
  响应:
    200 { version: number, ok: true }         // 上传成功
    409 { version: number, message: "..." }   // 版本冲突，远端有更新
    401 未授权
```

#### 5.3.3 D1 表结构（极简）

```sql
CREATE TABLE sync_blob (
  id INTEGER PRIMARY KEY DEFAULT 1,  -- 单行，始终 id=1
  version INTEGER NOT NULL DEFAULT 0,
  blob TEXT NOT NULL,                 -- base64 编码的 sql.js .export()
  updated_at TEXT NOT NULL
);

CREATE TABLE sync_blob_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  version INTEGER NOT NULL,
  blob TEXT NOT NULL,
  saved_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- 保留最近 10 条，Worker 端自动清理
```

#### 5.3.4 前端同步逻辑

```
页面加载/定时轮询:
  1. GET /api/sync/blob → 拿到远端的 version + blob
  2. 如果本地 version < 远端 version:
     a. 如果本地无未同步修改 → 直接导入远端 blob（覆盖本地）
     b. 如果本地有未同步修改 → 弹出冲突对话框：
        ┌──────────────────────────────────────┐
        │ ⚠️ 数据冲突                          │
        │ 另一台设备上有更新的数据                │
        │ 远端: 2025-06-25 14:30 (version 12)  │
        │ 本地: 2025-06-25 14:25 (version 11)  │
        │                                      │
        │ [用远端覆盖本地]  [用本地覆盖远端]      │
        └──────────────────────────────────────┘

用户修改数据后:
  1. 本地 version += 1
  2. PUT /api/sync/blob (带当前 version)
  3. 如果返回 200 → 同步完成
  4. 如果返回 409 → 远端有更新，弹冲突对话框
```

#### 5.3.5 鉴权流程

```
首次使用（每台设备各做一次）:
  1. 用户在设置页输入一个密码（如 "my-finance-2025"）
  2. 前端对密码做 SHA-256 hash，存入 localStorage（不进代码仓库）
  3. Worker 端存储此 hash（通过管理接口或首次 PUT 时自动记录）

每次 API 请求:
  请求头: X-PAAT-Token: <sha256(密码)>
  Worker: 比较请求头中的 hash 与存储的 hash，匹配则放行

安全特性:
  - 密码本身不出现在请求中（传输的是 hash）
  - hash 不在前端源码中（运行时从 localStorage 读取）
  - 即使 Worker URL 被扫到，没有 token 无法读写数据
  - 每台设备设置时用的是同一个密码（用户自己记忆）
```

### 5.4 同步时机

| 时机 | 操作 | 说明 |
|------|------|------|
| 页面加载 | GET blob | 拉取远端最新数据 |
| 数据修改后 | PUT blob | 推送本地最新数据（debounce 3s） |
| 定时轮询 | GET blob | 每 5 分钟检查一次（仅检查 version，不拉 blob） |
| 手动触发 | 设置页按钮 | "立即同步"按钮 |

### 5.5 保底方案（永久保留）

JSON 导出导入功能作为云端服务的退路，在设置页**永久保留**。

---

## 6. 安全设计

### 6.1 数据安全层级

| 层级 | 措施 |
|------|------|
| 传输 | Worker 部署在 Cloudflare，默认 HTTPS |
| 鉴权 | 设备端密码 → SHA-256 hash → 请求头 token，Worker 端校验 |
| 密钥管理 | 密码 hash 存 localStorage，不进 Git 仓库 |
| 数据完整性 | 整库 blob 替换，不存在部分同步不一致问题 |
| 误操作保护 | 冲突时弹窗让用户决策，不清除本地未同步数据 |
| 回退 | D1 保留最近 10 份 blob 历史，可手动回退 |
| 保底 | 本地 JSON 导出导入永久可用 |

### 6.2 不做的事

- **不把密钥写死在源码里**：编译后的 JS 任何人都能读
- **不用 OAuth/第三方登录**：过度设计，单用户场景不需要
- **不做端到端加密**：数据在 D1 端是明文（Worker 需要能读写），如果未来需要，可以在前端加一层 AES 加密再存 blob

---

## 7. 实施路线图

### 7.1 已完成（v1.0 — v1.3）

- [x] PWA 基础框架（React + sql.js + OPFS/IndexedDB）
- [x] 总资产看板（人民币/原币双视图、原币卡片）
- [x] 账户/持仓/收支 CRUD
- [x] 产品目录页面（CRUD、搜索、上下架）
- [x] 资产配置方案（产品子类型、平台关联账户、统一金额）
- [x] 配置→执行（扣减余额）、撤销（归还余额）
- [x] 产品目录→配置方案连接（下拉选择自动填充）
- [x] SVG 收益对比图表（柱状/折线切换）
- [x] 多方案对比（含收益增长曲线）
- [x] 到期日历 + 产品对比
- [x] JSON/Excel 导入导出
- [x] 汇率设置、水位线提醒

### 7.2 下一阶段：跨设备同步（v2.0）

| 步骤 | 内容 | 预估文件 |
|------|------|----------|
| 1 | 创建 Cloudflare D1 数据库 | wrangler.toml |
| 2 | 编写 Worker（2 个端点 + 鉴权 + 历史保留） | `functions/api/sync.ts` |
| 3 | 前端 sync service（GET/PUT、版本管理、冲突检测） | `src/services/sync.ts` |
| 4 | 设置页：密码设置、同步状态、手动同步按钮 | `SettingsPage.tsx` |
| 5 | 集成测试：多设备模拟 | — |

### 7.3 后续可做（v2.1+）

- [ ] 券商产品支持（账户类型已有，产品逻辑待扩展）
- [ ] 产品目录支持"预期年化变动历史"（同一产品多次录入，对比利率变化）
- [ ] 持仓的批量处置（到期列表多选一键处置）
- [ ] 数据备份提醒（30 天未导出时推送通知）
- [ ] 暗色模式

---

## 8. 附录：设计决策记录

### 决策 1：为什么用 sql.js 而不是 IndexedDB 直接存？

- sql.js 提供完整的 SQL 查询能力（JOIN、聚合、子查询），复杂报表不需要在 JS 层手动拼接数据
- 现有 Python 后台（models.py）的逻辑可以几乎逐行翻译
- 整库导出导入（一个二进制 blob）比 IndexedDB 的表级别导出简单得多

代价：WASM 体积约 1.2MB，首次加载略慢。

### 决策 2：为什么图表不用 ECharts/Chart.js？

- 依赖体积：ECharts ~1MB，Chart.js ~200KB + react-chartjs-2
- 需求简单：只需要柱状图+折线图，SVG 自绘 < 200 行代码
- PWA 离线场景：零外部 CDN 依赖

### 决策 3：为什么金额不直接存为 number？

SQLite 的 REAL 类型是 IEEE 754 双精度浮点数，`0.1 + 0.2 = 0.30000000000000004`。所有金额用字符串存储 + `decimal.js` 计算，精度 30 位，舍入模式 ROUND_HALF_UP。

### 决策 4：同步用整库 blob 而不是字段级增量

- 现有 `sql.js.export()` 已经能产生一个完整的数据库二进制
- 字段级增量同步需要处理：新增、修改、删除、表间依赖、外键约束——工作量大 10 倍
- 单用户场景下数据库通常 < 1MB，整库上传下载的性能完全可接受
- 整库替换比增量同步更不容易出现"某张表漏了"的问题

### 决策 5：冲突策略"通知用户"而非"自动解决"

- 财务数据，"系统默默丢了一条修改" 不可接受
- 即使是简单的"时间戳谁新谁赢"，也可能因为设备时钟不同步导致新数据被旧数据覆盖
- 弹窗让用户选，交互成本极低（平时不会触发），数据安全度大幅提高

### 决策 6：product_subtype 为什么在 allocation_item 而不是 product

product 表记录的是客观属性（这个产品在平台上叫什么、什么类型、什么利率），product_subtype 是用户在配置时对产品的主观使用方式分类。同一个 14 天定期理财，不同用户（或同一用户不同方案中）可能以不同的策略持有。

---

*文档结束。代码库: `D:\Projects\paat-pwa`*
