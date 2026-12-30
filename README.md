# Furina Progress

**一个为长期 Codex 开发任务设计的实时本地进度看板。**

Furina Progress 不通过 Token 使用量、运行时长或工具调用次数猜测完成度，而是读取会话主动上报的任务计划和验证结果。即使当前会话没有原生 `update_plan` 工具，也可以通过一个简单的本地命令持续上报。

> 版本：2.2.0 · Windows 本地运行 · 无需 API 密钥、云服务器或 npm 依赖，侧栏使用可选本地 MCP。

## 功能

| 模块 | 能做什么 |
| --- | --- |
| 项目总览 | 同时查看多个开发项目、任务完成情况、最近更新时间及会话状态 |
| 任务清单 | 区分待开始、进行中、已完成、阻塞；显示完成依据 |
| 测试及阻塞 | 每个项目独立记录测试通过、失败、待测、受阻和实际验证证据 |
| 原生会话状态 | 可选读取已配置的 Codex 本机 JSONL 日志，显示运行、结束、中断以及结构化计划事件 |
| 独立进度上报 | 即使没有 `update_plan`，也能通过 `report.mjs` 定期写入计划快照 |
| Codex Skill | 内置 `$furina-progress`，协助会话在阶段完成、测试及阻塞时更新看板 |
| 本机运行 | 只监听 `127.0.0.1`，不向外发送日志、项目数据或凭据 |

**进度计算：** 已完成任务数量 / 当前计划任务总数。没有实际清单时显示「—」，而不是 0% 或虚构数字。该比例代表当前清单，不能代替最终发布验收。

## 快速开始（Windows）

### 1. 获取程序

安装 [Node.js 24 LTS](https://nodejs.org/) 后，下载本仓库 ZIP 并解压，或使用 Git：

```powershell
git clone https://github.com/qdTXTbp/furina-progress.git
cd furina-progress
node --version
```

无需执行 npm install。建议把整个目录放在一个自己有写入权限的独立位置。

### 2. 添加自己的项目

复制示例配置：

```powershell
Copy-Item projects.example.json projects.json
notepad projects.json
```

例如：

```json
[
  {
    "id": "example",
    "name": "My Project",
    "description": "多阶段代码开发与验收",
    "thread": "",
    "color": "#0e7490"
  }
]
```

| 字段 | 含义 |
| --- | --- |
| `id` | 项目唯一标识，小写字母开头，仅使用小写字母、数字及连字符；长度 2–40 |
| `name` | 看板上的项目名称 |
| `description` | 项目简短说明 |
| `thread` | 可选：本机 Codex 会话 UUID。留空仍可使用独立上报；填入真实 UUID 后可读取该会话的结构化日志及状态 |
| `color` | 项目强调色，建议使用六位十六进制颜色 |

多个项目只需在 JSON 数组内增加记录，确保 ID 不重复。配置是本机文件，请保存为 UTF-8（带或不带 BOM 均可，包括 Windows PowerShell 5.1 的 UTF-8 输出），修改后重新启动看板。不要将真实 `projects.json` 提交到 Git。

### 3. 启动看板

双击 `Start-Furina-Progress.cmd`，或手动执行：

```powershell
node server.mjs
```

在浏览器打开：

[http://127.0.0.1:47841/](http://127.0.0.1:47841/)

页面会每约 2 秒自动更新。关闭页面不一定停止后台服务；双击 `Stop-Furina-Progress.cmd` 可只停止看板，不影响正在运行的开发会话。

### 4. 可选：随 Windows 登录静默启动（推荐 Codex 侧栏用户）

在仓库根目录的 PowerShell 运行：

```powershell
.\Set-Furina-Autostart.ps1
.\Start-Furina-Background.ps1
```

第一条只为当前 Windows 用户添加启动快捷方式，不需要管理员权限；第二条立即启动后台。以后登录 Windows 时看板会提前启动，打开 ChatGPT / Codex 侧栏无需再手动开浏览器或启动服务器。启动器检查本地健康接口并防止重复启动，使用系统中可用的 Node.js（也可回退到已安装的 Codex Primary Runtime）。不启动、停止或修改任何开发会话。如果侧栏之前已显示错误，可在服务就绪后重试一次。

关闭自启动但保留现有数据和目前运行中的服务：

```powershell
.\Set-Furina-Autostart.ps1 -Disable
```

手动停止看板仍使用 Stop-Furina-Progress.cmd。若移动了整个工具目录，应先在旧目录禁用自启动，再在新目录启用。该选项跟随 Windows 用户登录，而不是修改 ChatGPT 本身。

## 将看板连接到 Codex 会话

**零额外模型调用的自动观察：** 后台读取已登记会话的增量结构化日志，显示命令执行、文件修改、工具回执、测试/构建命令及数字测试摘要。仅显示观察片段中的事件数量，原始命令/输出不进入观察数据；没有可确认的任务清单时不显示虚构百分比，已有清单与观察记录分开。日常刷新无需手工报告；关键验收、计划实质变化、安全停工或用户要求时仍可主动上报。安全控制、额度和优先级不受影响。

**三阶段独立进度（2.2.0）：** 总览、工作台与原生侧栏分别显示开发、修复、测试三个独立分母，可展开阶段事项。关键检查点上报可包含 currentPhase 与 stageTasks.development/repair/test（参见 SKILL.md）；原有报告保持兼容，旧清单仅归类有明确阶段证据的部分，历史测试记录不冒充完整集中测试。旧会话上报未提供阶段字段时保留既有阶段快照及时间。

**默认开发流程：先实现功能，再集中修复问题和 Bug，最后集中测试与验收。** 实现阶段保留必要的编译和局部冒烟检查，阻塞性问题与安全问题即时修复；用户指定的顺序、暂停请求与额度保护优先。自动接入仅对已登记会话生效。

### 推荐方式：安装独立 Skill

从仓库根目录运行：

```powershell
$skillRoot = if ($env:CODEX_HOME) { Join-Path $env:CODEX_HOME 'skills' } else { Join-Path $HOME '.codex\skills' }
New-Item -ItemType Directory -Path $skillRoot -Force | Out-Null
Copy-Item .\skills\furina-progress -Destination $skillRoot -Recurse
```

若同名 Skill 已存在，请先检查版本，不要直接覆盖其他修改。

在开发会话中输入以下提示词，将路径和项目 ID 换成你的实际值：

```text
请使用 $furina-progress。
看板安装目录为 <dashboard-directory>，当前项目 ID 为 example。
在开始时建立真实计划清单；每当重要阶段完成、测试结果变化或遇到阻塞，
使用该目录的 report.mjs 上报任务状态、验证证据、当前阶段和测试结果。
不要求原生 update_plan，按新 Skill 在阶段边界检查共享额度，不要猜测完成度。
```

现有会话如果尚未加载新 Skill，直接让它阅读仓库中的 `SKILL.md` 即可。看板的「复制上报指令」也可以快速生成该项目的提示词；首次接入时确保会话知道看板的本地安装路径。

仓库同时提供 `.codex-plugin/plugin.json` 插件清单和标准 Skill 目录。无需把它绑定到特定 Codex 版本或安装 MCP 服务才能使用。

### 不安装 Skill：直接使用 CLI

任何可以访问本机目录并执行 Node.js 的开发会话都可以上报，不依赖 Codex 特定工具。

先查当前报告和 `revision`：

```powershell
node report.mjs --project example --read
```

首次使用时，返回的 revision 为 0。然后把真实任务清单写入一个临时 JSON 文件，例如：

```json
{
  "milestone": "第一阶段：核心功能",
  "summary": "下面仅为演示报告，请使用实际任务与验证结果替换。",
  "tasks": [
    {
      "id": "baseline",
      "title": "核对现有项目结构",
      "status": "done",
      "evidence": "示例：记录实际检查结果"
    },
    {
      "id": "feature",
      "title": "实现核心模块",
      "status": "running",
      "evidence": ""
    },
    {
      "id": "test",
      "title": "执行真实回归测试",
      "status": "pending",
      "evidence": ""
    }
  ],
  "tests": [
    {
      "name": "集成测试",
      "status": "pending",
      "evidence": ""
    }
  ],
  "blockers": []
}
```

保存至一个临时位置后上报：

```powershell
node report.mjs --project example --revision 0 --file "C:\path\to\report.json"
```

会返回类似：

```json
{"ok":true,"project":"example","revision":1,"total":3,"done":1,"percent":33,"running":1,"blocked":0}
```

下一次先读取最新 revision，再提交更新后的完整清单。使用稳定的 task ID；保留尚未完成的任务。`done` 和 `pass` 必须有证据。版本冲突时先读取并合并，不要盲目覆盖其他上报。

> 上述例子是格式演示，不是实际项目成果。实际开发中建议每个明确的阶段完成、测试结束、任务阻塞以及交付时上报，无需每秒调用模型。

### 状态定义

| 对象 | 可用状态 |
| --- | --- |
| 任务 | `pending` 待开始、`running` 进行中、`done` 已完成、`blocked` 阻塞 |
| 测试 | `pending` 待测、`pass` 通过、`fail` 失败、`blocked` 受阻 |

## 主要目录

```text
furina-progress/
├─ server.mjs              本机看板服务
├─ sessions.mjs            可选的只读会话事件识别
├─ model.mjs               上报数据校验与任务统计
├─ report.mjs              独立上报 CLI
├─ projects.example.json   项目配置示例
├─ index.html               看板页面
├─ app.js                   页面渲染及自动刷新
├─ style.css                看板样式
├─ test.mjs                 自动化测试（合成数据）
├─ Start-Furina-Progress.cmd
├─ Stop-Furina-Progress.cmd
├─ .codex-plugin/plugin.json
└─ skills/furina-progress/SKILL.md
```

运行后生成的 `reports/` 和用户自己创建的 `projects.json` 都是本机数据，Git 默认忽略它们。

## 常见问题

**为什么进度是「—」？**  
该项目尚未提交结构化计划，或当前原生会话没有记录计划。使用独立上报 CLI 即可显示真实任务比例。

**没有 update_plan 工具怎么办？**  
完全没有关系。通过 `report.mjs` 直接上报就是推荐方式，不需要任何原生计划工具。

**新安装的 Skill 在已有会话中看不到？**  
将安装目录中的 `SKILL.md` 路径发给当前会话，让它直接阅读；无需为了加载 Skill 停止或重启开发任务。

**为什么显示「本轮结束」但进度不到 100%？**  
本轮模型响应结束并不表示整个项目完成，看板不会把运行状态和任务完成率混为一谈。

**为什么自己的会话状态是未知？**  
检查 `thread` 是否是正确的本机会话 UUID，并确认本机存在可读的 Codex 日志。云端会话没有本地日志时，使用独立报告模式。对于超长记录，程序从末尾有限范围启动并增量读取；不保证还原全部历史。

**端口冲突怎么办？**  
默认端口为 47841。也可手动运行 `$env:FURINA_PROGRESS_PORT='47842'; node server.mjs`，访问对应端口。自定义端口时使用对应进程的终止命令，不使用针对默认端口的停止脚本。

## 安全与隐私

- 服务仅绑定本机回环地址，不对局域网或互联网开放。
- 不请求账户 Token，不访问互联网，不需要额外模型调用。
- 原生日志模式检查已配置项目的结构化计划事件，以及近期会话的全局额度快照，跳过超大记录，不复制或修改会话日志。
- 报告和配置都保存到本机独立文件。不要把账号、令牌、完整命令输出或客户敏感信息写进任务证据。
- 已经正在运行的 Codex 会话不需要重启；新增上报不会改变其原有代码、权限、工作区或模型设置。

## 开发及测试

```powershell
node --test test.mjs quota-test.mjs panel-test.mjs control-test.mjs view-test.mjs auto-context-test.mjs
```

已提供 34 项自动化测试（含额度与侧栏），覆盖无计划空态、完成度、证据校验、重复任务、并发版本冲突、续写文件识别、半行增量解析、大记录跳过，以及带 UTF-8 BOM 的 Windows 项目配置（CLI 与 HTTP 启动）。

---

## English quick start

Furina Progress is a local, evidence-based development dashboard for multiple Codex projects.

1. Install Node.js 24 and clone or extract this repository.
2. Copy `projects.example.json` to `projects.json` and add your own projects. A local Codex thread UUID is optional.
3. Run `node server.mjs` and open http://127.0.0.1:47841/.
4. Install the bundled `furina-progress` skill or ask the active coding session to read `SKILL.md`.
5. Use `node report.mjs --project example --read` to get the current revision, then submit a real task snapshot with `node report.mjs --project example --revision 0 --file report.json` (replace 0 with the current revision).

No native `update_plan` tool, MCP server, additional model calls or cloud service is required. Reports are local, and unknown progress is never fabricated.

## 新增：本地共享额度与 Codex 侧栏（1.2.0）
- 1.1.0：共享额度快照、窗口重置倒计时、记录时间；默认保留 2%。
- 1.2.0：本地 MCP Apps 面板，提供 global（全局侧栏）与 thread（对话旁侧栏）入口；不开放公网、不提交原始日志。
- 额度来自最近的 token_count.rate_limits 本地日志，不等于实时账户 API。陈旧、缺失或到期记录标为未知。node quota.mjs --check 退出码 0/2/3 分别表示继续/安全暂停/未知。复制 quota-settings.example.json 为 quota-settings.json 可配置阈值。已运行会话须读取新版 Skill 后才会执行协作式停工，绝不会强杀后台进程。

### 在 Codex 侧栏打开
1. 先按上文启动本地服务（默认端口 47841）。
2. 在支持本地插件市场的 Codex 客户端添加仓库的 marketplace（支持的 CLI 可用 codex plugin marketplace add qdTXTbp/furina-progress）。或添加仓库目录为本地 marketplace。打开插件目录并安装 Furina Progress；版本刷新可能需要等现有任务结束后重启客户端。
3. 支持 MCP Apps 扩展的客户端可从全局侧栏或对话面板打开 Furina Progress；也可在插件会话调用 open_dashboard。所有刷新为只读本地 RPC，不发起模型推理。
4. 备用方法：在桌面 Codex 内置 Browser（不是外部浏览器）按 Ctrl+T 输入 http://127.0.0.1:47841/，使用 Ctrl+Shift+B 切换分屏。此方法不要求安装 MCP 插件。仅本地客户端支持本机服务。
5. 若修改默认端口，同时更新 .mcp.json 与 mcp.json 中的地址。无需暴露公共地址。

MCP 侧栏仅展示任务名称、状态、测试状态、完成率及额度；不返回线程 UUID、原始日志、完整证据或详细阻塞文本。请勿在任务标题中写敏感信息。详细证据仍在普通本地看板。
参考：[OpenAI Plugin Extensions](https://developers.openai.com/plugins/build/extensions)、[ChatGPT Browser](https://learn.chatgpt.com/docs/browser)。

### 1.2.1 专用按钮
原生入口名为「进度看板」，带独立进度图标。支持的桌面客户端在全局侧栏或会话内容面板选择该按钮即可打开，无需给模型发消息。安装后的全局入口也可使用官方 codex://plugins/<plugin-id>@<marketplace>/app/open_dashboard?path=%2F 深链接；插件市场名称以实际安装为准。当前已打开的会话可能需要重新加载插件。

### 1.3.0 紧凑会话总览
共享额度压缩为顶部条，默认展示所有项目的简洁卡片：进度、阶段、任务数和状态。宽屏四列，中窄屏两列，点击项目展开独立详情，支持按任务状态过滤和收起；页面刷新保留当前选中项目。原始报告和额度规则不变。

1.3.1：额度按窗口独立判定有效性，任何仍有效的低额度窗口触发协作式暂停；若仅有过期或陈旧记录，则保持未知，不推断额度已重置。

### 1.4.0 交互式任务控制台
- 卡片手柄支持鼠标拖拽、触屏拖动、方向键排序，排序保存在本机；卡片重排、进度条、详情与操作反馈有自然过渡，遵循系统减少动态效果设置。
- 展开项目，在未完成任务右侧选择紧急 / 高 / 普通 / 低。新版 Skill 在下一安全检查点按优先级调整顺序，仍须满足依赖与正确性，不修改原计划的完成证据。
- 暂停按钮发起持久化安全暂停请求；会话读取新版 Skill、保存报告并确认后，才显示确认暂停。当前宿主没有公开任意已有会话的强制中断接口；不杀进程，不冒充即时停工。
- 安全额度按钮可修改 0–100% 的保留值（默认 2%）；0 不保留，100 会要求有效窗口全部停工。陈旧/未知或达到阈值时禁止从看板续跑，不因调低阈值自动启动任务。
- 继续按钮由用户确认后解除暂停；已在运行则不重复启动。可选配置 runtime-settings.json：复制 runtime-settings.example.json，填写可信官方 Codex CLI 绝对路径及各项目实际工作目录绝对路径。只有原会话已结束、有未完成任务、额度有效且高于阈值、CLI/目录正确且没有正在启动的同一任务时，才会调用官方 codex exec resume 原 UUID。该操作消耗正常额度，使用 workspace-write 沙箱，不绕过审批、不使用任意命令。未知状态/无配置时在原会话手动继续。CLI 发出请求不代表模型已成功执行；查看后续日志。不要同时在原桌面会话和 CLI 发起同一任务。
- 原生侧栏使用 app-only MCP 控制工具；普通本地网页使用同源控制 API。动作使用随机本机凭证、版本校验并拒绝跨站来源。控制状态与 CLI 配置不提交 Git。默认只监听回环地址。
- 已有会话应在恢复前重新阅读最新版 Skill。命令 node control.mjs --project example --check 提供控制状态、优先顺序和额度 gate；暂停后按 requestId 使用 --ack 确认，必须先保存最新报告。


### 1.5.0 会话工作台与状态语义
- 将会话总览改为紧凑导航列表 + 所选会话的详细工作台，窄窗口自适应双列导航与纵向详情。不再将所有项目详情和测试一起铺开。顶部额度保持可见，主要操作集中于所选会话，任务按优先级排序并默认只展示未完成项，提供名称搜索、状态筛选、分页与单独的测试/会话信息标签；拖拽有上下移动按钮和键盘替代。
- 区分会话日志状态、报告计划状态和暂停请求的确认状态。真实 task_complete 即便起始事件在有界尾部范围外也能确认本轮结束。已经停止、未知或旧上报的 running 任务仅在 UI 中显示待续，不重写报告，也不虚增完成数；当前轮的真实报告才显示上报进行中。陈旧的未结束日志标为未知，不推断已经停工。已有安全暂停确认单独表达且不能覆盖更新的运行中会话。
- 参考 [Linear Display options](https://linear.app/docs/display-options)、[GitHub Projects](https://docs.github.com/en/issues/planning-and-tracking-with-projects/learning-about-projects/about-projects)、[Microsoft List/details](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/list-details)、[Carbon Data table](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines)、[W3C Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements) 的交互原则；不是复刻任何专有界面。


### 2.0 冰蓝工作台
- 会话总览使用信息矩阵横向比较项目、阶段、状态、完成度、任务分布与更新时间；任务工作台使用侧栏与详细任务表。两种视图可互切，适配窄侧栏。
- 冰蓝/藏青与少量香槟金的统一主题、线性 SVG 状态图标、浅色/深色/跟随系统，主题与布局偏好独立保存在现有本机控制状态中，不改变原任务报告、优先级或安全额度。
- 鼠标拖拽浮动图、触屏浮层、方向键/上下移动替代、目标指示和位置变化过渡；仅在实际完成率改变时更新动效，支持系统减少动态效果。
- 仍然保留真实状态解释、确认和门槛、安全暂停以及原有本地网页/MCP Apps 控制接口。新偏好工具只接受 layout/theme 枚举并使用同一版本校验。
- 使用合成数据进行2套设计预览对比，选择矩阵式总览。2026年12月验证四种窗口尺寸与双视图、浅/深色、原生桥接模拟宿主、搜索/筛选/排序、待续与陈旧记录、额度控制；不实际开启或中断真实开发会话。设计规范见 DESIGN.md。


### 2.1 整行拖动及全局自动上报
直接抓住项目整行/卡片进行拖动，无常驻手柄点或上下箭头。短按打开任务工作台；触屏长按后拖动，普通滑动保持滚动。键盘 Alt+Up/Down 与右键文字「上移/下移」仍可访问。

可在 Codex 用户级 AGENTS.md 加入以下条件规则（替换成真实安装目录）：多阶段开发先在本机执行 node "<dashboard-directory>/auto-context.mjs" --current；仅 matched=true 时自动执行 furina-progress 的安全检查和上报，不要求手动复制提示词。只匹配注册的完整 CODEX_THREAD_ID，其他会话、缺失或重复匹配一律跳过；不依目录猜测、不写不相关报告。

可选全局用户 hooks.json 中增加 SessionStart（startup|resume|compact）和 UserPromptSubmit command hook，执行 node "<dashboard-directory>/auto-context.mjs"（Windows 使用 commandWindows）。该脚本读取 stdin JSON 的 session_id/hook_event_name，只为匹配会话返回简短 additionalContext，不写报告、不读 transcript、忽略 prompt、不联网。Codex 要求用户通过正常的 /hooks 审查并信任新 hook，绝不绕过。已有会话必须重新加载全局指导或可信 hook；没有实时插入任意运行中会话的保证。官方文档：[AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md) / [Hooks](https://learn.chatgpt.com/docs/hooks/)。

## 开源许可 / License

本项目原创代码与文档采用 [MIT License](LICENSE)。第三方软件、商标及素材（如有）仍适用各自的权利或许可证。

The original project code and documentation are licensed under the [MIT License](LICENSE). Third-party software, trademarks and assets, if any, remain subject to their respective terms.
