# 旅绘 AI · 智能旅游规划 Agent

把一句旅行需求变成按天可执行行程的 Web 应用：填写出发地、日期、预算与偏好，服务端调用 DeepSeek 生成结构化 JSON，经字段、日期、预算、景点去重、时段与节奏校验后，展示每日时间轴、预算拆分和出行提示；登录或游客身份下，行程会写入 Supabase，历史页与详情页按账号读取。

线上演示：<https://travel-planning-agent-eta.vercel.app>

> 面试官可直接点首页「免注册直接体验」，无需注册即可生成并保存一份真实行程。演示账号数据可能被清理；页面中的热门目的地、成功率、评分分布等运营指标仍是示例数据，只有任务日志来自真实运行记录。

## 截图

| 规划页（真实生成结果） | 行程详情 |
| --- | --- |
| ![规划页](docs/screenshots/planner.png) | ![行程详情](docs/screenshots/trip-detail.png) |

| 历史记录 | 管理后台 · 任务日志 |
| --- | --- |
| ![历史记录](docs/screenshots/history.png) | ![管理后台](docs/screenshots/admin.png) |

## 架构

```mermaid
flowchart LR
  U[用户 / 游客] --> P[Next.js App Router<br/>首页 · 规划 · 历史 · 详情 · 管理]
  P -->|POST /api/trips/plan| API[API Route<br/>IP 限流 + 请求校验]
  API --> PR[提示词<br/>travel-plan.ts]
  PR --> DS[DeepSeek<br/>deepseek-chat · JSON 模式]
  DS --> V[输出校验<br/>JSON / 日期 / 预算 / 去重 / 节奏]
  V -->|不合格| E[错误分类<br/>可重试 / 不可重试]
  V -->|合格| T[Trip 结构化对象]
  T --> UI[结果预览与详情]
  T --> DB[(Supabase Postgres<br/>trip_plans / planner_runs)]
  DB --> H[历史页 / 管理页]
  P <-->|匿名或邮箱登录| AUTH[Supabase Auth]
  AUTH --> DB
```

关键边界：

- 浏览器只拿到 Supabase publishable key 与自己的 session；DeepSeek key 只在服务端读取。
- API 路由负责限流、参数校验、调用模型、校验输出和错误映射。
- 行程明细整体存放在 `trip_plans.trip` JSONB 列；运行记录独立存 `planner_runs`。
- RLS 以 `auth.uid()` 隔离数据，游客与正式账号使用同一套策略。

## 功能

- **免注册游客模式**：首页 CTA 自动调用 Supabase 匿名登录，生成、保存、历史页全流程可用；顶栏和规划页标识「游客模式」，并引导注册保留行程。
- **需求表单**：出发地、目的地、出发/返程日期、人数、总预算、偏好多选、节奏（轻松/均衡/深度）。
- **单目的地与 3–7 天校验**：前端输入时即时提示，服务端入口再次校验。
- **真实 / 模拟双模式**：有 `DEEPSEEK_API_KEY` 时默认真实生成，也可切换本地模拟模式；结果区明确标注「真实生成 · deepseek-chat」或「模拟数据」。
- **结构化结果预览**：每日时间轴、每日预算、总预算与分类预算、出行提示。
- **完整任务状态**：待生成 / 生成中 / 成功 / 失败，失败展示错误码、原因、任务 ID、尝试次数与耗时。
- **可重试与幂等**：超时、429、5xx、输出不合格可重试；参数错误、多目的地、鉴权失败不可重试。重试复用同一 `taskId`，不会重复生成行程。
- **账号与持久化**：邮箱注册/登录/退出与游客身份；登录后行程写入 Supabase，历史页与详情页按当前账号读取。
- **路由保护**：未登录访问 `/history`、`/trips/*`、`/admin` 会跳转 `/login?next=...`；游客可进入登录页升级为正式账号。
- **运行日志**：每次生成/重试记录模型、耗时、状态、错误码、错误信息与尝试次数；管理页可查看并从日志发起重试。
- **基础限流**：同一 IP 10 分钟内最多 10 次生成请求，超限返回 429（可重试）。
- **本地回退**：未配置 Supabase、未登录或匿名登录未开启时，行程与日志保存在浏览器本地，仍可演示。

未实现：真正的导出（按钮为占位）、管理端角色权限、地图与实时 POI 数据。

## 产品流程

```text
填写需求
  → POST /api/trips/plan（IP 限流 + 服务端参数校验）
  → 组装提示词，调用 DeepSeek（JSON 模式，max_tokens 8192）
  → 解析模型输出（去代码块、截取 JSON、检查 finish_reason）
  → 结构校验：字段齐全 / 天数与日期一致 / 每日预算 ±10% /
    预算拆分 / 景点去重 / 时段不重叠 / 按节奏限制每日景点数
  → 组装 Trip，返回前端
  → 登录或游客身份下写入 Supabase trip_plans 与 planner_runs；
    否则存本地
  → 历史页 / 详情页读取
  → 导出（占位）
```

## 技术栈

- **框架**：Next.js 15 App Router + React + TypeScript
- **样式**：Tailwind CSS 3
- **模型**：DeepSeek `deepseek-chat`，JSON 输出模式
- **数据与账号**：Supabase Auth（邮箱 + 匿名登录）+ Postgres + RLS
- **部署**：Vercel（Node.js 运行时，函数 `maxDuration = 60`）
- **依赖**：`@supabase/supabase-js`、`@supabase/ssr`

## 评测结果

脚本：[`scripts/benchmark.mjs`](scripts/benchmark.mjs)。2026-12-20 对本地服务 `http://localhost:3100` 做了三轮真实 `deepseek-chat` 评测，每轮 9 个场景，覆盖 3/5/7 天、不同预算与节奏。以下数字由脚本自动写入 Markdown 与 JSON，未手工修改。

### 优化前后对比

| 轮次 | 改动 | 成功 | 成功率 | 平均耗时 | 中位耗时 | P95 |
| --- | --- | --- | --- | --- | --- | --- |
| 优化前 | 旧提示词：景点上限 2/3/4，无强制自查 | 7/9 | 77.8% | 10.80s | 10.53s | 16.21s |
| 第一次收紧 | 上限改为 2/4/5，加入逐日自查 | 6/9 | 66.7% | 12.64s | 11.07s | 24.65s |
| 最终 | 增加错误示例、输出前最后检查，温度 0.3 → 0.2 | 9/9 | 100% | 12.94s | 11.67s | 30.84s |

需要如实说明：第一次收紧后反而降到 6/9，说明单轮 9 次样本很小、模型输出有波动；最终一轮 9/9 也不能理解为稳定 100%，只能说明这一轮全部通过。三次原始数据分别保留在 [`docs/benchmark-before.md`](docs/benchmark-before.md)、[`docs/benchmark-after1.md`](docs/benchmark-after1.md)、[`docs/benchmark.md`](docs/benchmark.md)，JSON 同名。

### 最终一轮（9/9）

| 指标 | 结果 |
| --- | --- |
| 请求数 / 成功数 | 9 / 9 |
| 成功率 | 100% |
| 平均 / 中位 / P95 | 12.94s / 11.67s / 30.84s |
| 天数与日期合规 | 9 / 9 |
| 每日预算与拆分 ±10% | 9 / 9 |
| 无重复景点 | 9 / 9 |
| Token | 9 次来自接口 `usage`，0 次估算 |
| 错误码 | 无 |

| # | 场景 | 状态 | 耗时 | Prompt | Completion | Total |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 成都 3 天 · ¥4000 · 轻松 | 成功 | 7.4s | 1409 | 2186 | 3595 |
| 2 | 西安 3 天 · ¥6000 · 均衡 | 成功 | 7.3s | 1401 | 2479 | 3880 |
| 3 | 厦门 3 天 · ¥8500 · 深度 | 成功 | 12.7s | 1407 | 2197 | 3604 |
| 4 | 大理 5 天 · ¥7000 · 轻松 | 成功 | 11.2s | 1410 | 3663 | 5073 |
| 5 | 杭州 5 天 · ¥10000 · 均衡 | 成功 | 11.3s | 1405 | 3837 | 5242 |
| 6 | 青岛 5 天 · ¥13000 · 深度 | 成功 | 11.7s | 1407 | 3947 | 5354 |
| 7 | 成都 7 天 · ¥11000 · 均衡 | 成功 | 12.4s | 1410 | 4827 | 6237 |
| 8 | 广州 7 天 · ¥15000 · 深度 | 成功 | 30.8s | 1406 | 5645 | 7051 |
| 9 | 北京 7 天 · ¥20000 · 轻松 | 成功 | 11.7s | 1409 | 4101 | 5510 |

### 改了什么

- 系统提示词新增独立的「节奏硬约束（最高优先级）」：轻松 2、均衡 4、深度 5 个景点/天，明确酒店早餐、退房、返回酒店、餐饮、交通都不计入；要求返回 JSON 前逐日数 `category="景点"` 的条目。
- 增加具体错误示例（轻松节奏第 2 天排了 3 个景点，正确做法是删到 2 个或改成休息/美食），并规定冲突时优先保证景点上限与预算合计。
- 用户提示词按本次 `pace` 动态写入景点上限，并在末尾追加「输出前最后检查一次」。
- 校验侧只做规则对齐：`ATTRACTION_RANGE` 从 2/3/4 调整为 2/4/5，轻松档仍为 2，没有放宽失败场景的上限；调整是为了让校验与提示词声明的上限一致。
- 温度从 0.3 降到 0.2，减少随机发挥。

### 前两轮为什么失败

前两轮共 5 次失败，全部是 `OUTPUT_INVALID`，不是网络或 JSON 解析问题：

- 轻松节奏（大理、北京）仍安排了 3 个景点/天，超过上限 2。
- 第一次收紧后，青岛深度节奏出现 6 个景点，超过上限 5。
- 广州 7 天有一轮每日预算合计 11000，与请求 15000 相差超过 ±10%。

这些错误在 UI 中都可重试。最终一轮没有出现失败，但广州 7 天耗时 30.8s，明显高于其他请求，说明长行程仍可能接近超时边界，需要继续观察。

复现：

```powershell
# 本地放宽限流，仅用于跑评测；线上不设置该变量
$env:RATE_LIMIT_MAX="100"
npm run dev

# 另一个终端
node scripts/benchmark.mjs --base http://localhost:3100 --runs 9
```

## 关键取舍

**1. 行程明细用 JSON 存一列，而不是拆五张表**

模型输出天然是一棵「行程 → 天 → 行程项」的树，先整体存 `trip_plans.trip` JSONB，能让写入保持单行 upsert、幂等重试简单、字段演进不需要频繁迁移；代价是无法按单个景点做 SQL 查询、局部更新和版本对比。当前没有编辑、协作和按 POI 检索的需求，拆表只会增加事务与映射成本。等出现「改某一天」「按景点统计」时再拆。

**2. 校验规则同时做前后端**

前端校验负责即时反馈（多目的地、日期范围），减少用户白跑一次 10 秒的生成；服务端校验是信任边界，不能假设请求一定来自自家表单，真实后端也必须能独立拒绝脏数据。两边共用同一套规则与错误码，避免文案与判断漂移；前端提示可以被绕过，所以服务端不能省。

**3. 用匿名登录，而不是共用演示账号**

共用账号会让所有访客读写同一份数据，既无法演示 RLS，也会互相污染历史记录。Supabase 匿名登录给每个浏览器一个独立 `auth.uid()`，现有 RLS 不需要放宽；游客注册时用 `updateUser` 升级为正式账号，用户 ID 不变，已生成的行程自然保留。代价是匿名用户也是真实 Auth 用户，需要定期清理，且身份绑定在当前浏览器会话。

**4. 限流先用单实例内存**

内存 `Map` 不需要额外基础设施，能立刻挡住公开链接被单个来源刷模型额度，冷启动即生效；代价是 Vercel 多实例下不是全局精确限流，实例重启后计数清零。等访问量或攻击面上来，再换 Upstash Redis / Vercel KV 做全局限流。

## 真实故障复盘

**1. 7 天行程 JSON 被截断**

- 现象：广州 7 天生成失败，错误码 `OUTPUT_INVALID`，提示「模型输出不是合法 JSON」；返回内容开头是合法的 `{"title": ...`，两次尝试都在 13 秒左右失败。
- 原因：`max_tokens` 只有 4096，7 天 × 每天 8–9 个行程项的 JSON 写不完，`finish_reason` 为 `length`，但早期代码没有检查它，误报成 JSON 解析失败。
- 修复：上限提高到 8192；解析前检查 `finish_reason=length`，单独返回可读的 `OUTPUT_TRUNCATED`（可重试）；解析前剥离 ```json 围栏、截取首尾花括号；提示词限制 notes ≤ 40 字、每日 summary ≤ 60 字。修复后 7 天成都、广州均一次生成成功。

**2. 校验规则误伤正常输出**

- 现象：真实请求被判「输出不合格」，但 JSON 结构、日期、预算都正常。一次是模型每天写「酒店早餐」「返回酒店休息」，被重复校验当成重复景点；另一次是标准节奏只安排 1 个景点，被「每天至少 2 个景点」拒绝。
- 原因：重复校验原本对所有行程项生效，没有区分景点与餐饮/休息；节奏规则同时设置了下限和上限，下限对真实行程过严。
- 修复：重复校验只对 `category = 景点` 生效；节奏改为「按节奏限制每日景点上限，非首尾日至少 1 个」；提示词补充预算区间，温度从 0.6 降到 0.3。修复后同一批 7 天请求可通过。

**3. Supabase 缺 GRANT 导致 401**

- 现象：RLS 策略已建好，登录用户查询仍返回 `401 / 42501 permission denied for table trip_plans`。
- 原因：RLS 只做行级过滤，不会自动给 `authenticated` 角色表权限；首次执行 schema 时漏了 `GRANT`。
- 修复：在 `supabase/schema.sql` 增加 `GRANT USAGE ON SCHEMA public` 与两张表的 `SELECT/INSERT/UPDATE/DELETE`，RLS 策略保持不变。补跑后匿名与正式账号均可正常读写自己的数据。

**4. Vercel 默认函数超时**

- 现象：部署后真实生成偶发 504，日志显示函数在模型返回前被终止。
- 原因：Vercel 函数默认执行时长较短，而 DeepSeek 7 天行程需要 10–16 秒，接近或超过默认限制。
- 修复：API 路由声明 `maxDuration = 60`（Hobby 计划上限），上游请求设 55 秒超时，前端展示 `UPSTREAM_TIMEOUT` 并允许重试。更长任务应改为流式或队列，而不是继续拉长函数时间。

**5. 中文在预览图里显示为方框**

- 现象：Vercel 部署预览截图里中文是 □□□，但真实浏览器打开正常。
- 原因：截图环境是无头 Linux，容器里没有中文字体；项目本身没有引入只含拉丁字形的 Google 字体，字体栈包含 PingFang SC、Hiragino Sans GB、Microsoft YaHei，真实浏览器会正常 fallback。
- 修复：不改前端字体。需要截图也显示中文时，在截图容器安装 `fonts-noto-cjk`；本项目线上页面已用真实浏览器验证无方框。

## 本地运行

要求 Node.js 20+。

```bash
npm install
npm run dev
```

访问 <http://localhost:3100>（开发脚本固定使用 3100 端口）。

生产构建：

```bash
npm run build
npm start
```

### 环境变量

在项目根目录新建 `.env.local`，变量名如下（不要提交到仓库）：

| 变量 | 作用 | 是否必需 |
| --- | --- | --- |
| `DEEPSEEK_API_KEY` | 服务端调用 DeepSeek，不能加 `NEXT_PUBLIC_` 前缀 | 使用真实生成时必需 |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 项目地址，填 `https://<project-ref>.supabase.co` 即可 | 使用账号与云存储时必需 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable / anon key | 使用账号与云存储时必需 |

- 没有 `DEEPSEEK_API_KEY`：页面不会白屏，会提示「未配置模型 key」，只能使用模拟模式。
- 没有 Supabase 变量：登录与游客入口不可用，历史与日志回退到浏览器本地数据。

### Supabase 初始化

1. 在 Supabase Dashboard 的 SQL Editor 执行 [`supabase/schema.sql`](supabase/schema.sql)。
2. 脚本会创建 `trip_plans`、`planner_runs`、索引、`updated_at` 触发器、表授权与 RLS 策略。
3. 本地演示建议关闭 Authentication → Providers → Email 的 `Confirm email`；开启时注册后需先完成邮件确认。
4. 游客模式需要在 Authentication → Sign In / Providers 开启 **Anonymous Sign-Ins**；未开启时入口自动回退本地演示。
5. 部署到 Vercel 后，在 Authentication → URL Configuration 把 Site URL 与 Redirect URLs 更新为正式域名。

### 本地评测

```powershell
# 仅本地放宽限流，避免 9 次请求触发 10 次/10 分钟的限制
$env:RATE_LIMIT_MAX="100"
$env:RATE_LIMIT_WINDOW_MS="600000"
npm run dev
```

```bash
node scripts/benchmark.mjs --base http://localhost:3100 --runs 9
```

脚本顺序发请求，覆盖 3/5/7 天与不同预算、节奏，统计成功率、平均/中位/P95 耗时、错误码、日期与预算合规、token 用量，输出 Markdown 与 JSON。线上不设置 `RATE_LIMIT_MAX`，仍保持 10 次/10 分钟。

## 错误处理与可观测性

- **任务状态机**：`idle → running → success / failed`，页面只渲染对应当前状态的结果区。
- **双层校验**：前端负责即时提示（多目的地、日期范围），服务端用同一套规则兜底，真实模式还会校验请求体。
- **错误分类**：超时、429、5xx、网络失败、`OUTPUT_INVALID`、`OUTPUT_TRUNCATED` 可重试；请求参数错误、多目的地、日期越界、预算非法、`AUTH_FAILED`、`MODEL_NOT_CONFIGURED` 不可重试。
- **输出容错**：剥离代码块围栏与前后文字，截取第一个 `{` 到最后一个 `}`；`finish_reason=length` 单独提示「输出被截断」。
- **幂等重试**：同一 `taskId` 只产出一份计划，`attempt` 递增；数据库写入使用 `upsert`，重试不会产生重复行程。
- **`planner_runs`**：记录 `task_id`、模型、模式、耗时、状态、错误码、错误信息、`attempt` 与原始请求；管理页读取当前账号的记录，失败任务可直接重试。
- **限流**：按 IP 的内存计数，单实例有效，冷启动或多实例下不是全局精确限流。

## 已知限制

- 游客模式已上线，但匿名身份绑定当前浏览器会话；注销、清理浏览器或更换设备后无法找回，注册后可通过 `updateUser` 转为正式账号并保留已有行程。
- 导出、反馈提交只有按钮与提示，没有真正实现。
- 管理后台没有角色权限：任何已登录用户都能进入 `/admin`，但 RLS 决定其只能看到自己的数据；这不是面向运营的全量后台。
- KPI、热门目的地、评分分布、用户反馈为示例数据，仅任务日志来自 `planner_runs`。
- 限流是单实例内存实现，Vercel 多实例下不精确；需要严格限流时应接入 Redis / Upstash。
- 未接地图、POI、营业时间、天气与实时价格，行程内容由模型生成，出行前需自行核对开放时间、预约要求与价格。
- 行程明细整体存放在 `trip_plans.trip` JSONB 中，未拆分每日/每项表，也没有版本记录与分页（最多读取 100 条）。
- 账号仅支持邮箱密码与匿名登录，没有找回密码、OAuth、邮箱修改。
- 单目的地、3–7 天是硬限制；模型输出仍有波动，三轮评测前两轮共 5 次因景点数量或预算不合格被拒，最终一轮 9/9，但单轮样本小，线上仍可能偶发 `OUTPUT_INVALID`，需要重试；7 天深度行程可能接近 30 秒。
- 没有自动化测试；评测脚本只覆盖生成链路，不覆盖登录与页面交互。

## 后续计划

- 导出 PDF / 日历文件，打通反馈写入。
- 管理端增加角色与全量统计，区分个人视图与运营视图。
- 用 Redis 实现全局限流，增加请求去重与成本监控。
- 接入地图与 POI 数据，补充营业时间、交通时长与实时价格。
- 行程明细拆表并支持版本、编辑与分页。
- 增加接口与校验的自动化测试，补全无障碍与移动端细节。

## 目录结构

```text
src/app/                页面与 API 路由（planner / history / trips / admin / login / api/trips/plan）
src/components/         规划工作台、时间轴、历史卡片、任务日志、游客入口与登录表单
src/lib/planner-service.ts   状态机调用、重试、幂等、本地日志
src/lib/plan-validator.ts    模型输出校验与 Trip 组装
src/lib/prompts/        DeepSeek 提示词
src/lib/supabase/       浏览器/服务端客户端、数据访问、匿名登录
src/middleware.ts       登录态刷新与受保护路由
supabase/schema.sql     建表、授权与 RLS
scripts/benchmark.mjs   真实生成评测脚本
docs/benchmark.md       自动生成的评测报告
docs/benchmark-results.json  评测原始数据
docs/screenshots/       README 截图
```
