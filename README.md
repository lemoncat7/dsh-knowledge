# DSH Knowledge

面向 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的知识库、笔记与工作日报插件。支持本地使用和远程中央知识库，不修改 DSH Agent Loop。

[![npm](https://img.shields.io/npm/v/%40lemoncat7%2Fdsh-knowledge)](https://www.npmjs.com/package/@lemoncat7/dsh-knowledge)

## 功能

- 知识库与文档分组、全文检索、项目和会话挂载，按权限召回与回写。
- 会话只暴露一个 `knowledge` 工具入口，按需发现、查看参数和执行 19 项知识库／笔记操作；不改变挂载和确认权限。见[统一工具入口](docs/tool-entry.md)。
- 回答完成后在后台独立提取知识，提供审核、版本历史、冲突保护、任务重试与文档封存。
- 独立笔记文档与目录：编辑、预览、分享、历史恢复；输入框 `@` 可搜索并引用笔记文档及上传的可编辑文本文件（Markdown、纯文本、代码和配置文件）。
- 内置工作日报：按本机工作目录选择采集范围，可显式包含子目录；支持补记、整理与导出，默认开启每天 23:30 的保底整理，可独立关闭，补充当天新增素材（按日报时区）。
- 本地 SQLite 或认证的中央知识服务，多个客户端可连接同一服务。

## 安装

需要 Node.js **>=24.9.0**。不按 DSH 版本号限制安装或加载；兼容性测试作为历史记录保留，见[宿主兼容策略](docs/host-compatibility-policy.md)。

```bash
dsh plugin --profile web add @lemoncat7/dsh-knowledge@latest
```

安装或升级后重启对应的 DSH Profile；`web` 请按实际使用的 Profile 调整。

在「插件 → 已安装 → 知识库」选择本地或远程连接。打开侧栏「知识库」创建知识库，在「项目与会话挂载」选择使用范围和写入模式。笔记不需要先挂载知识库；工作日报在「工作记录」中单独开启采集。

## 使用边界

未挂载知识库不召回、不回写。笔记默认不参与知识自动回写，用户要求修改笔记正文时，AI 核对版本后直接保存，可在「页面历史」中比较和恢复。日报采集默认关闭，不补采历史会话。远程模式不做隐式双向同步；公开访问应配置认证，升级前备份数据。

## 文档

- [使用、权限与部署配置](docs/usage.md)
- [文档分组](docs/document-groups.md)
- [笔记 @ 引用](docs/note-mentions.md)
- [空闲读写与后台处理](docs/idle-performance.md)
- [版本与发布说明](https://github.com/lemoncat7/dsh-knowledge/releases)
- [发布维护约定](docs/releases/README.md)

### 2.17.2

此版本加入了新建笔记、目录及批量创建免确认。详见 [版本说明](docs/releases/2.17.2.md)。

## 2.18.0 笔记离线副本与本地文件

笔记工作区增加远程补同步和可供 Obsidian 打开的 Markdown 目录。支持范围、冲突规则和 schema 升级注意事项见 [说明](docs/note-workspace-sync.md)。

本地文件索引仅在持久化状态变化时执行原子写入和落盘同步；空闲扫描保留索引文件的 inode 与修改时间。写入失败仍会在后续扫描中重试，实际笔记变更、冲突和移动检查点继续同步保存。


## 宿主兼容策略

DSH 更新后不再为了补版本声明单独发布插件；按实际接口和功能验证、修复。[策略及历史测试入口](docs/host-compatibility-policy.md)。

### 工作日历

工作记录新增每日目标与时间段日历，支持月/周视图、进度、改期、标签和回收站。同一天的目标按 P0、P1、P2、P3 排序。在聊天中输入 `/knowable-goal` 和要求即可让 AI 新建或修改目标，例如 `/knowable-goal 把明天的「交付初稿」改为 P0`。日历也支持导出 `.ics` 和外部日历适配器。详见 [工作日历](docs/work-calendar.md)。
