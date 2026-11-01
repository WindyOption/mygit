# C2CLAB 网站工作台前端

本目录为 2026-10-26 网站修正版的 React/Vite 前端。请先阅读上级 [交付说明](../README.md)、[部署与回滚](../部署与回滚.md) 和 [最终检查报告](../最终检查报告.md)。

- 安装：`npm ci`（Node.js >= 22.13）。
- 构建：`npm run build`，结果在 `dist-lan/`。它是生产静态前端，包含同一套卡片、简表、绩效及任务编辑界面。
- 当前网站业务 API 是上级 `nooldes/src/main/java/com/ohcolours/work/` 的 Java/Spring Boot 实现，使用独立 SQLite。
- `app/page.tsx` 为主界面，`lan-client/main.tsx` 为网站入口，`workflow.ts` 为界面权限辅助；最终授权以 Java 后端为准。
- `project-draft.ts`、`task-assignees.ts`、`quantity.ts` 分别处理分配草稿、每人一条任务及整数数量；`task-links.ts` 处理带权限的任务直达链接。
- 当前每位线上团队成员单独一条任务；新任务逐人填整数张数；修改任务不计修图张数绩效；开始月份为月度绩效归属。
- `app/api/`、原 Vinext/D1 配置及 `lan/` Python 网关为历史遗留，不是这次网站部署入口。请勿按旧 4176/8443 入口部署此版本。
- 不要在前端放邮箱专用密码、数据库、私钥或服务器账号。本目录不含生产配置及真实数据库。
