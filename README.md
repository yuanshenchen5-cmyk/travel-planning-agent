# 旅绘 AI · 智能旅游规划 Agent

一个把「旅行需求」转成「按天可执行行程」的 Web 应用：填写出发地、日期、预算与偏好，服务端调用 DeepSeek 生成结构化 JSON，经过字段、日期、预算、景点去重与时段校验后，展示每日时间轴、预算拆分与出行提示，并在登录后把行程和历史记录保存到 Supabase。

线上演示：<https://travel-planning-agent-eta.vercel.app>

> 演示账号产生的数据可能被清理；页面中的热门目的地、成功率、评分分布等运营指标目前是示例数据，只有任务日志来自真实运行记录。

## 截图

| 规划页（真实生成结果） | 行程详情 |
| --- | --- |
| ![规划页](docs/screenshots/planner.png) | ![行程详情](docs/screenshots/trip-detail.png) |

| 历史记录 | 管理后台 · 任务日志 |
| --- | --- |
| ![历史记录](docs/screenshots/history.png) | ![管理后台](docs/screenshots/admin.png) |

## 功能

- **需求表单**：出发地、目的地、出发/返程日期、人数、总预算、偏好多选、节奏（轻松/均衡/深度）。
- **单目的地与 3–7 天校验**：前端输入时即时提示，服务端入口再次校验。
- **真实 / 模拟双模式**：有 `DEEPSEEK_API_KEY` 时默认真实生成，也可切换本地模拟模式；结果区明确标注「真实生成 · deepseek-chat」或「模拟数据」。
- **结构化结果预览**：每日时间轴、每日预算、总预算与分类预算、出行提示。
- **完整任务状态**：待生成 / 生成中 / 成功 / 失败，失败展示错误码、原因、任务 ID、尝试次数与耗时。
- **可重试与幂等**：超时、429、5xx、输出不合格可重试；参数错误、多目的地、鉴权失败不可重试。重试复用同一 `taskId`，不会重复生成行程。
- **账号与持久化**：邮箱注册/登录/退出，登录态持久化；登录后行程写入 Supabase，历史页与详情页按当前账号读取。
- **路由保护**：未登录访问 `/history`、`/trips/*`、`/admin` 会跳转 `/login?next=...`。
- **运行日志**：每次生成/重试记录模型、耗时、状态、错误码、错误信息与尝试次数；管理页可查看并从日志发起重试。
- **基础限流**：同一 IP 10 分钟内最多 10 次生成请求，超限返回 429（可重试）。
- **本地回退**：未配置 Supabase 或未登录时，行程与日志保存在浏览器本地，仍可演示。

未实现：真正的导出（按钮为占位）、管理端角色权限、地图与实时 POI 数据。

## 技术栈

- **框架**：Next.js 15 App Router + React + TypeScript
- **样式**：Tailwind CSS 3
- **模型**：DeepSeek `deepseek-chat`，JSON 输出模式
- **数据与账号**：Supabase Auth + Postgres + RLS（可选）
- **部署**：Vercel（Node.js 运行时，函数 `maxDuration = 60`）
- **依赖**：`@supabase/supabase-js`、`@supabase/ssr`

## 产品流程

```text
填写需求
  → POST /api/trips/plan（服务端参数校验 + 限流）
  → 组装提示词，调用 DeepSeek（JSON 模式，max_tokens 8192）
  → 解析模型输出（去代码块、截取 JSON、检查 finish_reason）
  → 结构校验：字段齐全 / 天数与日期一致 / 每日预算 ±10% /
    预算拆分 / 景点去重 / 时段不重叠 / 按节奏限制每日景点数
  → 组装 Trip，返回前端
  → 登录时写入 Supabase trip_plans 与 planner_runs；否则存本地
  → 历史页 / 详情页读取
  → 导出（占位）
```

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
- 没有 Supabase 变量：登录入口不可用，历史与日志回退到浏览器本地数据。

### Supabase 初始化

1. 在 Supabase Dashboard 的 SQL Editor 执行 [`supabase/schema.sql`](supabase/schema.sql)。
2. 脚本会创建 `trip_plans`、`planner_runs`、索引、`updated_at` 触发器、表授权与 RLS 策略。
3. 本地演示建议关闭 Authentication → Providers → Email 的 `Confirm email`；开启时注册后需先完成邮件确认。
4. 部署到 Vercel 后，在 Authentication → URL Configuration 把 Site URL 与 Redirect URLs 更新为正式域名。

## 错误处理与可观测性

- **任务状态机**：`idle → running → success / failed`，页面只渲染对应当前状态的结果区。
- **双层校验**：前端负责即时提示（多目的地、日期范围），服务端用同一套规则兜底，真实模式还会校验请求体。
- **错误分类**：超时、429、5xx、网络失败、`OUTPUT_INVALID`、`OUTPUT_TRUNCATED` 可重试；请求参数错误、多目的地、日期越界、预算非法、`AUTH_FAILED`、`MODEL_NOT_CONFIGURED` 不可重试。
- **输出容错**：剥离代码块围栏与前后文字，截取第一个 `{` 到最后一个 `}`；`finish_reason=length` 单独提示「输出被截断」。
- **幂等重试**：同一 `taskId` 只产出一份计划，`attempt` 递增；数据库写入使用 `upsert`，重试不会产生重复行程。
- **`planner_runs`**：记录 `task_id`、模型、模式、耗时、状态、错误码、错误信息、`attempt` 与原始请求；管理页读取当前账号的记录，失败任务可直接重试。
- **限流**：按 IP 的内存计数，单实例有效，冷启动或多实例下不是全局精确限流。

## 已知限制

- 导出、反馈提交只有按钮与提示，没有真正实现。
- 管理后台没有角色权限：任何已登录用户都能进入 `/admin`，但 RLS 决定其只能看到自己的数据；这不是面向运营的全量后台。
- KPI、热门目的地、评分分布、用户反馈为示例数据，仅任务日志来自 `planner_runs`。
- 限流是单实例内存实现，Vercel 多实例下不精确；需要严格限流时应接入 Redis / Upstash。
- 未接地图、POI、营业时间、天气与实时价格，行程内容由模型生成，出行前需自行核对开放时间、预约要求与价格。
- 行程明细整体存放在 `trip_plans.trip` JSONB 中，未拆分每日/每项表，也没有版本记录与分页（最多读取 100 条）。
- 账号仅支持邮箱密码，没有找回密码、OAuth、邮箱修改。
- 单目的地、3–7 天是硬限制；7 天等长行程偶尔会因预算或景点数量不合规被判为输出不合格，需要重试。
- 没有自动化测试。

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
src/components/         规划工作台、时间轴、历史卡片、任务日志、登录表单等
src/lib/planner-service.ts   状态机调用、重试、幂等、本地日志
src/lib/plan-validator.ts    模型输出校验与 Trip 组装
src/lib/prompts/        DeepSeek 提示词
src/lib/supabase/       浏览器/服务端客户端与数据访问
src/middleware.ts       登录态刷新与受保护路由
supabase/schema.sql     建表、授权与 RLS
docs/screenshots/       README 截图
```
