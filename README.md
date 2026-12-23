# U_Campus · U校园学习助手

针对 U校园（Unipus）的 DSH 插件：只读取并处理**必修**内容，支持自动完成视频/音频/阅读/练习，自动将题目发到当前 DSH 对话由 AI 作答并调用工具填写提交，支持低分重做、刷课时与定时关机。

> 仅处理必修项，不读取或操作非必修内容；不绕过验证码或平台权限校验。请遵守课程与学校相关规定使用。

## 下载与安装

- **最新版本**：[v2.30.0 下载](https://github.com/Huzhenghua/U_Campus/releases/download/v2.30.0/unipus-study-companion-2.30.0.zip)
- **全部版本**：[Releases](https://github.com/Huzhenghua/U_Campus/releases)
- **更新已安装的插件**：面板顶部「检查更新」→ 发现新版本后点「立即更新」→ 自动下载 zip、校验解压、备份并原地替换插件文件、DSH HMR 热重载（无需手动装 zip 或重启）。
- **AI 对话更新 / 安装（检查更新失败时也能用）**：在对话里对 AI 说「**更新 U校园插件**」→ AI 调用 `unipus_update_plugin` 工具：检查 GitHub 最新 Release → 下载 zip → 校验解压 → 备份并替换已安装的插件文件 → HMR 热重载。
  - 已经手动从仓库 Release 页面下载了 zip：告诉 AI 「用 `C:\...\unipus-study-companion-2.30.0.zip` 更新 U校园插件」（或调用 `unipus_update_plugin` 并传 `zipPath`）→ 直接安装该 zip。
  - 新用户首次安装：能把本仓库放进 DSH 的 profile（`node_modules/@local/unipus-study-companion`，或 zip 解压到该目录）后，再让 AI 说「更新 U校园插件」即可装到最新版。

## Android 客户端

原生 Android 应用（Kotlin + Jetpack Compose + WebView），版本独立于 DSH 插件（tag 前缀 `android-v`，与插件 `v2.x` 更新通道互不影响）。

- **最新版本**：[android-v1.3.0 下载](https://github.com/Huzhenghua/U_Campus/releases/download/android-v1.3.0/UcampusCompanion-1.3.0.apk)
- **全部版本**：[Releases](https://github.com/Huzhenghua/U_Campus/releases)
- **检查更新**：应用每次启动自动检查；也可在「设置 → 应用更新」手动点击「检查更新」

## 主要功能

- **仅必修**：只保留 `strategies.required=true` 的正式必修项；非必修内容不会出现在列表、不会被打开或自动处理。
- **自动学习必修**：按队列打开未完成必修项，识别页面类型后处理。
  - 视频/音频：页面内真实播放，2x 倍速，实时检测暂停并恢复继续播放；快进改为随机落在视频最后 1–4 秒内。
  - 阅读：纯阅读页（`rich-text-read`，Reading in detail）驻留约 3 分钟（180 秒）；其他阅读按内容长度驻留。
  - 词汇卡片：自动浏览全部卡片并验收平台进度。
  - 词汇学练（`vocabulary-learn-practice`）：电脑端被平台拦截、要求“请在手机APP中学习”的必修模块，自动调用移动端内容/答案/提交接口完成并验收进度，并加入学习/逐题作答延迟降低自动化特征。
  - 练习/答题：把题目整理后发到当前 DSH 对话，由 DSH AI 作答并调用 `unipus_answer_quiz` 工具填写、提交、验收；支持外部 AI 与面板手动答案兜底。
- **拟人节奏**：每次点击/填写前至少等待 1.5 秒并叠加随机抖动，答题前有审题停顿，提交前随机移动鼠标/滚动并停留，提交与结果读取等待随机化。
- **版本更新检测与自动更新**：启动/打开面板时自动检查 GitHub 最新 Release（api.github.com 失败会重试并回退 github.com/.../releases/latest 解析 tag；遇到代理/加速器自签证书导致的 `UNABLE_TO_VERIFY_LEAF_SIGNATURE` 等证书错误时，自动回退到原生 https 请求，仅用于 GitHub 更新源），发现新版本在面板顶部提醒；点击“点击更新”会自动：API asset 端点优先下载 zip（失败回退公共下载 URL，重试 + 大小/ZIP 校验）→ 解压校验版本 → 备份当前插件目录 → 原地替换文件 → DSH HMR 热重载（无需手动装 zip 或重启）。
- **AI 对话更新**：DSH 工具 `unipus_update_plugin` —— 对 AI 说“更新 U校园插件”即可自动检查最新 Release、下载并安装到当前插件目录、热重载；也可以传已下载到本地的 release zip 路径直接安装（`zipPath`）。适合“检查更新失败”或手动从仓库下载了 zip 的用户。
- **题型专属提示词**：覆盖内嵌下拉选择、选词填空、摘要/句子填空、普通填空、简答/改写、翻译、单选、多选、判断、阅读理解、段落匹配、听力、词汇、配对/排序匹配（`sequence`）等，按题型自动附加专属作答规则。
- **低分仅提示**：读取已完成必修练习的历史分数，低分仅在日志中提示（`autoRedoNeeded`）；已通过（pass/pass2=1）的任务不重新作答，平台对重复提交的正常 0 分计分也不会被误标为“需重做”。
- **刷课时**：随机进入一个必修页面并定时模拟鼠标/滚动/按键活动、关闭未操作提示、恢复暂停媒体；可随时停止或定时关闭，可选关闭后 1 分钟内关机（可取消）。
- **出错自动跳过**：出错、未标记、手机端题目、人工题型会自动跳过并标记，不会卡住队列。

## 使用步骤

1. 打开插件面板，点击“打开登录窗口”，在专用 Edge 窗口中登录 U校园。
2. 选择课程，插件会读取必修目录与当前进度。
3. 点击“开始自动学习”自动处理待完成必修；需要答题时会在当前 DSH 对话中提问并等待 AI 调用工具提交。
4. 如需累积学习时长，可使用“刷课时”卡片，支持定时关闭与可取消的关机倒计时。

更多细节见插件说明：[unipus-study-companion/README.md](unipus-study-companion/README.md)。

## 目录结构

```text
U_campus/
├─ unipus-study-companion/   # DSH 插件源码（Host / Client / lib / 测试）
├─ Android/                  # Android 客户端源码（Kotlin + Compose）
├─ dist/                     # 各版本成品附件（插件 zip / Android APK）
├─ doc/
│  ├─ version.md             # 版本迭代记录（Release 说明来源）
│  └─ mistake.md             # 问题与修复记录
└─ README.md
```

## Android 客户端发布记录

| 版本 | 日期 | 发布说明 / 下载 |
|---|---|---|
| android-v1.3.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/android-v1.3.0) · [apk](https://github.com/Huzhenghua/U_Campus/releases/download/android-v1.3.0/UcampusCompanion-1.3.0.apk) |

## 版本发布记录

每个版本的完整更新说明来自 [doc/version.md](doc/version.md)，并发布到 GitHub Releases。

| 版本 | 日期 | 发布说明 / 下载 |
|---|---|---|
| v2.30.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.30.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.30.0/unipus-study-companion-2.30.0.zip) |
| v2.29.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.29.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.29.0/unipus-study-companion-2.29.0.zip) |
| v2.28.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.28.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.28.0/unipus-study-companion-2.28.0.zip) |
| v2.27.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.27.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.27.0/unipus-study-companion-2.27.0.zip) |
| v2.26.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.26.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.26.0/unipus-study-companion-2.26.0.zip) |
| v2.25.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.25.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.25.0/unipus-study-companion-2.25.0.zip) |
| v2.24.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.24.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.24.0/unipus-study-companion-2.24.0.zip) |
| v2.23.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.23.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.24.0/unipus-study-companion-2.24.0.zip) |
| v2.22.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.22.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.22.0/unipus-study-companion-2.22.0.zip) |
| v2.21.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.21.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.21.0/unipus-study-companion-2.21.0.zip) |
| v2.20.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.20.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.20.0/unipus-study-companion-2.20.0.zip) |
| v2.19.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.19.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.19.0/unipus-study-companion-2.19.0.zip) |
| v2.18.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.18.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.18.0/unipus-study-companion-2.18.0.zip) |
| v2.17.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.17.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.17.0/unipus-study-companion-2.17.0.zip) |
| v2.16.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.16.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.16.0/unipus-study-companion-2.16.0.zip) |
| v2.15.0 | 2026-12-23 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.15.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.15.0/unipus-study-companion-2.15.0.zip) |
| v2.14.0 | 2026-12-22 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.14.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.14.0/unipus-study-companion-2.14.0.zip) |
| v2.13.0 | 2026-12-22 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.13.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.13.0/unipus-study-companion-2.13.0.zip) |
| v2.12.0 | 2026-12-22 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.12.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.12.0/unipus-study-companion-2.12.0.zip) |
| v2.11.0 | 2026-12-22 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.11.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.11.0/unipus-study-companion-2.11.0.zip) |
| v2.10.0 | 2026-12-22 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.10.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.10.0/unipus-study-companion-2.10.0.zip) |
| v2.9.0 | 2026-12-22 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.9.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.9.0/unipus-study-companion-2.9.0.zip) |
| v2.8.0 | 2026-12-22 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.8.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.8.0/unipus-study-companion-2.8.0.zip) |
| v2.7.0 | 2026-12-22 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.7.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.7.0/unipus-study-companion-2.7.0.zip) |
| v2.6.0 | 2026-12-22 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.6.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.6.0/unipus-study-companion-2.6.0.zip) |
| v2.5.0 | 2026-12-22 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.5.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.5.0/unipus-study-companion-2.5.0.zip) |
| v2.4.0 | 2026-12-22 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.4.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.4.0/unipus-study-companion-2.4.0.zip) |
| v2.3.0 | 2026-12-22 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.3.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.3.0/unipus-study-companion-2.3.0.zip) |
| v2.2.0 | 2026-12-22 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.2.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.2.0/unipus-study-companion-2.2.0.zip) |
| v2.1.0 | 2026-12-22 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.1.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.1.0/unipus-study-companion-2.1.0.zip) |
| v2.0.0 | 2026-12-21 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v2.0.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v2.0.0/unipus-study-companion-2.0.0.zip) |
| v1.0.0 | 初始版本 | [Release](https://github.com/Huzhenghua/U_Campus/releases/tag/v1.0.0) · [zip](https://github.com/Huzhenghua/U_Campus/releases/download/v1.0.0/unipus-study-companion-1.0.0.zip) |

## 许可与致谢

- 本项目基于 MIT 许可，详见 [LICENSE](unipus-study-companion/LICENSE)。
- 浏览器生命周期与部分自动化思路借鉴 `66Union/ucampus-auto`（MIT），详见 [THIRD_PARTY_NOTICES.md](unipus-study-companion/THIRD_PARTY_NOTICES.md)。
