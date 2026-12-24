<p align="center">
  <svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" color="#4D6BFE"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
</p>

<h3 align="center">DeepSeek Harness HarmonyOS 开发套件</h3>

<p align="center">
  <img src="https://img.shields.io/badge/DSH-Plugin-4D6BFE?style=flat" alt="DSH plugin">
  <img src="https://img.shields.io/badge/DSH-%5E0.2.0--rc.1-4D6BFE?style=flat" alt="supported DSH versions">
  <a href="https://www.npmjs.com/package/@duke-dsh-plugins/dsh-deveco"><img src="https://img.shields.io/npm/v/@duke-dsh-plugins/dsh-deveco?style=flat" alt="npm version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2EA44F?style=flat" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/Web%20UI-Yes-22C55E?style=flat" alt="Web UI">
</p>

<p align="center"><sub>中文</sub></p>

---

为 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai/deepseek-harness) Web UI 打造的 **HarmonyOS 全栈开发套件**插件：HiLog 检查器、Chrome DevTools 风格 ArkUI Inspector（截图点选 + 组件树 + 盒模型声明值 + 自定义组件名）、ArkTS 语法高亮 .ets 查看器、工具链与设备管理，以及对话内 agent 可直接调用的 `harmony_project` / `harmony_ui_tree` / `harmony_ui_node` / `harmony_debug` / `harmony_web_dom` 工具。

> **兼容性**：支持 DSH **`^0.2.0-rc.1 || ^0.3.0-rc.1`**（0.2.x / 0.3.x；本插件深度依赖 0.2.0 API——官方右侧边栏 `sidebarRightTabs`、设置页、agent 工具 `ctx.tools`，**0.1.x 无右侧边栏，不受支持**）。`engines.dsh` 与 peerDependencies 同步声明。发布走 GitHub `v*` 标签 → Actions 自动构建测试 + GitHub Release + npm（`@duke-dsh-plugins` 组织，OIDC Trusted Publishing）。

## 功能

### 官方右侧边栏 Tab
- **HiLog 检查器**：实时日志流（基于 `devecocli log --follow`）+ 级别过滤（chip 多选）+ **包名/关键词实时过滤**——流跑着随时改随时生效、清空即回溯（不丢已缓冲的行）；包名自动解析为进程 pid 集合过滤（主进程 + `:render` 等后缀进程全收）+ **Ctrl+F 日志内查找**（Tab 内接管快捷键：全部命中高亮 + 计数 + Enter 逐个跳转 + Esc 关闭）+ 「开始/停止」控制
- **ArkUI Inspector**：Chrome Elements 风格三栏——**左侧设备截图**（点「Dump UI」自动抓取，Host 内联返回 PNG dataUrl；**点击截图直接选中对应节点**并显示蓝色高亮框，**按 `origBounds` 真实布局矩形标注**——`bounds` 只是被滚动/遮挡后的可见区域，List 尤其不准；高亮与点击命中共用同一坐标系；点中后 **UI 树自动展开并滚动定位到该行**并高亮选中）+ **右上 UI 树**（**可逐节点折叠/展开 + 「折叠全部」**、层级引导线（**线性缩进不封顶**，深层可横向滚动）、**自定义组件显示组件名**，其内部 `__Common__` 占位节点归属到所属组件、tap/scroll/子节点数标记、`#accessibilityId` 标识、**顶部「树源」下拉两选一**：**DevEco 调试源**（反编译复刻 DevEco Studio 同款 `ark:<pid>@<pkg>` WebSocket 调试链路，**唯一带 padding/margin/border 声明值与 viewTag 组件名**；需 debug 应用且应用侧调试 socket 空闲——DevEco Studio 的 Inspector 面板开着时会占用唯一连接）/ 无障碍树（uitest，适合已发布应用）、**窗口下拉切换窗口**）+ **右下节点属性**（**全部设备原始属性**，支持**按属性名或值搜索过滤**并高亮命中项 + **盒子模型**：组件区域 / **内容区域（子节点并集实测）** / 四边内缩实测值；padding/margin/border 声明值在 uitest 源下显示「未提供」——已穷尽核对 7 条取数路径确实不输出，不做假数据；**DevEco 调试源下显示真实声明值**）；底部 Tap/Swipe/Text 操作
- **Projects 数据面**：紧凑 `listProjects` Remote 可识别 Host 工作目录中的工程；面向 agent 的完整工程模型由 `harmony_project` 提供（当前没有单独的 Projects 图形页）。

### Agent 工具（对话内可调用）
- **`harmony_project`**：只读解析真实 DevEco/Hvigor 工程（JSON5），从工程内任意路径向上定位应用根，返回 bundle/版本、products/build modes、模块/targets、Ability/ExtensionAbility、权限、页面、依赖、HAP/HSP/HAR/APP 构建产物及 Source Map 清单。省略 `path` 时使用当前 agent 工作区；签名配置只返回名称/类型/完整性，不暴露证书路径、别名或密码。
- **`harmony_ui_tree`**：把 DevEco 调试源取树注册为 DSH 的 agent 工具（`ctx.tools`），对话里的 agent 可直接调用，返回**缩进树文本**（或 `format=json` 完整节点）——节点含组件名、bounds、文本与 **padding/margin/border/background 声明值**（投影字段用完整名，不用 `pad:`/`bw:`/`br:`/`bc:` 缩写）；JSON 中每个节点带裁剪前原始直接子节点数 `childCount`（裁剪为叶子也不归零）。Swiper 在 `displayCount` 未配置或 ≤1 时只完整展开 `currentIndex` 页，其他页保留一层（`TabContent` 两层），`displayCount>1` 时不裁剪。支持 `device` / `pid` / `package_name` 定位目标、`include_attrs` 附带该节点的**全部设备属性**（与 Inspector 属性面板同规则）、`max_nodes` **广度优先截断保护**（浅层先占名额，同层从左到右、末层从左到右截断，被省略的节点整棵子树省略；保留的父节点可能一部分子节点保留、一部分省略，任何有直接子节点被省略的节点都带 `childrenOmitted`/`hiddenDirect`；输出仍按文档序排列并重编号 `index`）、**`max_depth` 按深度取节点**（深度相对返回树的根；给每个分支定死层数上限，不受树宽影响，弹窗/对话框这类靠后的分支始终可见；边界节点 `childCount` 保持原始口径，>0 即表示下面还有节点，配 `root_id` 下钻）、**`root_id` 只取某个节点的子树**（id 用设备 accessibilityId（`#123`，`#` 可省）或开发者 `.id()`）。前置条件同 DevEco 调试源（debug 应用、DevEco Inspector 面板未占用）。
- **`harmony_ui_node`**：**按唯一 id 取单个组件的全部属性**——省 token 的替代路径。只需一个 id（设备 accessibilityId 或开发者 `.id()`），返回该节点的 canonical 信息 + **该节点的全部设备属性**（`attrs`，与 ArkUI Inspector 属性面板**逐条同规则**：字号、字色、尺寸、状态等设备上报的一切，以及解析层派生的其余键）+ 根→父的祖先路径；token 消耗与整棵树规模无关，不必为了看一个组件而拉回几百个节点。**面板里有的属性，这里一样有**——不必让 agent 改让人去点 GUI；结果里没有的属性即设备未上报。id 命中多个时列出候选，命中不到时列出当前可用 id。
- **`harmony_web_dom`**：读取 **ArkWeb（HarmonyOS Web 组件）页面的真实 DOM**，走 ArkWeb 自带的 Chromium DevTools Protocol，不依赖 uitest/ArkUI Inspector/Chrome 中间页。
  - `action="targets"` 枚举 `webview_devtools_remote_<pid>` 进程与可调试页面（id / type / title / url / pid / 包名）。
  - `action="snapshot"` 读取指定 target 的 DOM；支持 CSS `selector` 定位子树、`depth` / `max_nodes` 有界裁剪（`max_nodes` 广度优先截断：浅层先占名额，同层从左到右、末层从左到右截断）、`include_attrs` 返回全部属性、`include_html` / `format="html"` 返回 outerHTML。
  - 截断保持「整棵子树省略」语义：任何有直接子节点被省略的保留节点都带 `childrenOmitted` 与 `hiddenDirect`，`childCount` 保留 CDP 原始直接子节点数，不会被误报为叶子。
  - 只读：不执行页面 JavaScript，不修改 DOM；页面标题、URL、属性和文本均是不可信网页数据。
  - 前置条件：应用调用 `webview.WebviewController.setWebDebuggingAccess(true)`、声明 `ohos.permission.INTERNET`、Web 页面已加载、设备 ≥ 4.1.0。**不需要** `aa attach`、debug 签名或 ArkUI inspector 会话。
  - 当前能力先以 Remote + agent 工具提供；ArkUI Inspector 的节点模型/设备像素 overlay 不混用 Web DOM。
- **`harmony_debug`**：**ArkTS 运行时调试器**（与 DevEco Studio 同款通道：`hdc fport ark:<pid>@Debugger` + 裸 socket WebSocket + CDP 风格 JSON-RPC）。动作：`attach`（`launch=true` 走已验证的 wait-for-debugger 流程：`aa appdebug` → force-stop → `aa start` → fport → 握手 → `Runtime.runIfWaitingForDebugger`）、`status` / `scripts`（已加载脚本 url，断点必须逐字匹配）、`set_breakpoint` / `remove_breakpoint` / `breakpoints`、`pause` / `resume` / `step`（over/into/out）、`run`、`stack`（调用栈）、`evaluate`（暂停帧求值——该 runtime 不支持 `Runtime.evaluate`）、`properties`（展开远程对象）、`exceptions`（none/uncaught/all）、`events`、`notify`（开关自动通知）、`skip_pauses`（开关 runtime 的「跳过暂停」启动快进）、`detach`。**应用停在断点/异常暂停时，会话会自动收到一条通知**（暂停位置 + 调用栈 + 下一步建议），agent 不必轮询 `status`；自己触发的暂停（attach 入口暂停、`pause`、`step`）由工具结果内联回报，不会重复通知。**启动期默认跳过 ArkVM 的逐脚本暂停**（`Debugger.setSkipAllPauses`，实测 55 个脚本 = 55 次「Break on start」会让 app 卡在启动页）；设断点 / `pause` / `step` 会自动关掉它。**推荐源码断点**：`source_path` + 1 基 `source_line`（可选 1 基 `source_column`、`project_path`、`build_mode`），通过真实 Hvigor Source Map v3 定位 ArkVM 编译 URL/0 基位置；空白行会明确移动到下一可执行映射，源文件比映射新时拒绝使用旧映射。`attach/status/stack/step` 与自动暂停通知都会把帧反解为 `.ets` 位置，同时保留编译位置。旧的 `url` + 0 基 `line` 编译断点仍然兼容。前置条件：应用必须是 **debug 签名**；同一 pid 同时只允许一个调试客户端（DevEco 调试会话开着时 attach 会连不上）。

> 日志与应用管理不另做工具——直接用官方 CLI：`devecocli log`（`--level/--keyword/--bundle-name/--tail/--format json/--follow`）与 `devecocli device app list|info|start|stop|install|uninstall`（`device app info --format json` 里含 `applicationInfo.appProvisionType`，即 debug 签名判定）。

工程理解与源码调试示例（JSON 为工具参数）：

```json
// harmony_project：path 可省略，默认当前会话工作区
{ "path": "D:/ai-projects/dsh/dsh-remote-control/app" }

// harmony_debug：attach 时记住工程，后续 stack/通知都带源码位置
{ "action": "attach", "package_name": "com.dukedsh.remotecontrol", "launch": true, "project_path": "D:/ai-projects/dsh/dsh-remote-control/app" }

// harmony_debug：直接用 .ets 第 296 行，不需要手查编译后的 Index.ts
{ "action": "set_breakpoint", "source_path": "entry/src/main/ets/pages/Index.ets", "source_line": 296 }

// harmony_web_dom：先找 ArkWeb 页面，再按 CSS 选择器读取 DOM
{ "action": "targets", "package_name": "com.example.app" }
{ "action": "snapshot", "target_id": "<target-id>", "selector": "div#app", "depth": 8, "max_nodes": 400 }
```

### .ets 文件编辑器（git 增强）
- 注册为官方侧边栏 file tab（`patterns: ["dsh-resource://file/**"]` + `canOpen` 按扩展名过滤），`extension` 优先级优先于内置 text editor
- 提供 ArkTS 语法高亮：关键字 + 装饰器（@Entry /@Component /@State 等）+ 注释 + 字符串 + 数字
- **git 信息显示**（参考抽屉编辑器的 VS Code 风格，完全自研）：变更行行号左侧 2px 竖条 + 行号染色（增绿/改琥珀/删红）；悬停行显示 blame（作者 · 相对时间 + commit summary）；meta 行显示分支/状态/增删改计数并可手动刷新；git 缺失或非仓库时静默降级，不影响代码显示
- **可编辑并保存**：Ctrl/Cmd+S 或保存按钮；原子写回磁盘并保留原文件 EOL 与 BOM；脏标记与保存状态反馈；中文输入法组字正常；截断读取或超 2000 行的文件只读预览（禁止编辑，防止写坏文件）
- 内容经官方 `remote.workspaceFiles.read` 分页读取；绝对路径文件回退插件自有 `readTextFile` Remote；git 信息与保存走 `fileGitInfo` / `fileGitBlame` / `writeTextFile` Remote

### 设置 → HarmonyOS Suite

导航项图标是手机造型（16px，跟随主题色）。**自定义图标需要 DSH ≥ 0.2.2-rc.1**（该版本新增了官方 `settings.section.icon` 接口）；在 0.2.0 / 0.2.1 上插件改用壳的通用齿轮图标，设置页本身功能不受影响。

页面分两个分区：

**工具链**
- 「DevEco Studio 路径」输入框 + 「扫描系统默认」+ 自发现结果列表
- 「HarmonyOS Command Line Tools 路径」输入框 + 版本校验（≥ 26.0.0）+ 自发现结果列表
- 「重新扫描」按钮 + 「保存 / 放弃」
- 状态徽章（devecocli / hdc 降级（未安装 devecocli）/ CLT ≥26 / CLT<26 / Studio / 未配置）

**设备管理**
- **设备列表**：实时列出 USB / 网络设备（`devecocli device list`；未安装 devecocli 时自动降级 `hdc list targets`），网络目标（`ip:port`）带「网络」徽章，可一键「断开」（`hdc tconn <ip>:<port> -remove`）
- **IP 网络连接**：输入设备 IP 和端口（**端口必填**——hdc 无默认端口，须与设备开启调试后暴露的端口一致）后「连接」，底层执行 `hdc tconn <ip>:<port>`；连接/断开后列表自动刷新。devecocli 本身没有 IP 连接能力，这里直连 SDK 自带的 hdc（按 `DEVECO_SDK_HOME` → `DEVECO_HOME` → 已配置/已发现的 Studio/CLT 安装根 → PATH 顺序解析）。前提：设备已在「设置 → 开发者选项」中开启调试

## 工具链解析优先级（用户决策）

1. **`PATH` 存在 `devecocli`** → 优先使用，**忽略设置路径**
2. **CLT 路径 ≥ 26.0.0** → 用 CLT（与 Studio 互斥）
3. **DevEco Studio 路径** → 兜底
4. **都没有** → 设备/日志/截图/操作自动降级到 SDK 自带的 `hdc`；`hdc` 也找不到才提示去设置

互斥规则：`setCltPath` 清空 `studioPath`；`setStudioPath` 清空 `cltPath`。

> **devecocli 不是 DevEco Studio / Command Line Tools 自带的**——它是独立的 npm 包（`@deveco/deveco-cli`）。本插件在未安装它时**不会变砖**：所有设备与 UI 能力都会自动切换到 SDK 自带的 `hdc`。

## 没有 devecocli 也能用（hdc 降级）

装了 DevEco Studio 或 Command Line Tools（拿到 SDK 里的 `hdc`）但没有装 `devecocli` 时，插件按下面的矩阵自动降级——不需要任何额外开关：

| 能力 | 有 devecocli | 没有 devecocli（hdc 降级） |
|---|---|---|
| 设备列表 | `devecocli device list` | `hdc list targets` |
| 设备详情 | `devecocli device view` | `hdc shell param get const.*` |
| 实时 / 历史日志 | `devecocli log [--follow]` | `hdc shell hilog` / `hilog -x` |
| 窗口列表 | `devecocli ui window list` | `hdc shell hidumper -s WindowManagerService -a -a` |
| 截图 | `devecocli ui screenshot` | `hdc shell uitest screenCap`（失败退 `snapshot_display`）+ `hdc file recv` |
| Tap / Swipe / Text | `devecocli ui click/swipe/text` | `hdc shell uitest uiInput click/swipe/text` |
| ArkUI 无障碍树 | — | `hdc shell uitest dumpLayout`（本来就走 hdc，不受影响） |
| DevEco 调试树 / ArkTS 调试器 / IP 连接 / 包名→pid | — | 本来就走 hdc，不受影响 |

降级状态下设置页徽章显示「**hdc 降级（未安装 devecocli）**」；设备列表获取失败时 Tab 内会显示错误原因，而不是只给一个空下拉。想用 devecocli 的完整能力（例如更友好的 `device view` 输出）时再安装即可：`npm i -g @deveco/deveco-cli`。

## 安装

```bash
dsh plugin --profile web add @duke-dsh-plugins/dsh-deveco
```

本地开发版：

```bash
git clone https://github.com/MoonlitDropOfBlood/dsh-deveco
cd dsh-deveco
dsh plugin --profile web add .
```

## 开发

```bash
npm run check    # 全部 JS 语法检查
npm test         # 214 个独立核心单元测试（含 JSON5 工程模型/签名脱敏 + Source Map VLQ 双向映射 + 源码断点工具执行 + 源码暂停通知 + ArkUI 树投影、属性合并口径与 UI 工具严格 schema）

# 真实 Hvigor 工程 Source Map 双向映射探针（不依赖设备/DSH）
node scripts/e2e-source-map.mjs --project <工程根> --source entry/src/main/ets/pages/Index.ets --line 296

# 模拟器跑 agent 工程/调试工具（不依赖 DSH；--source 可选，省略则测编译断点）
node scripts/e2e-agent-tools.mjs --device 127.0.0.1:5555 --bundle <你的 debug 包名> --project <工程根> --source entry/src/main/ets/pages/Index.ets --source-line 296 --attach
```

**改插件后必须重启 DSH** 生效（Host 加载、typert 注册、client bundle 注入都在启动时发生）。

详细开发规范见 `AGENTS.md`。

## 三平台自动发现

| 平台 | Studio 默认路径 | CLT 根默认路径 |
|---|---|---|
| Windows | `C:\Program Files\Huawei\DevEco Studio`<br>`C:\Program Files (x86)\Huawei\DevEco Studio`<br>`C:\DevEco Studio` | `C:\Program Files\Huawei\Command Line Tools`<br>`%LOCALAPPDATA%\Huawei\Command Line Tools` |
| macOS | `/Applications/DevEco Studio.app/Contents`<br>`/Applications/Huawei DevEco Studio.app/Contents`<br>`~/Applications/DevEco Studio.app/Contents` | `/Applications/Command Line Tools.app/Contents`<br>`~/Library/Huawei/Command Line Tools` |
| Linux | `/opt/deveco-studio`<br>`/opt/Huawei DevEco Studio`<br>`~/deveco-studio` | `/opt/Huawei/Command Line Tools`<br>`~/Huawei/Command Line Tools`<br>`/opt/huawei/command-line-tools`<br>`~/command-line-tools` |

Linux 的 CLT 是**扁平根**：官方 linux-x64 包解压后根下直接是 `version.txt` + `sdk/` + `bin/`，没有 `<root>/26.0.0/` 版本号子目录。插件两种布局都支持——根目录自带 `version.txt` 时按根识别（版本取 `# Version:` 行），否则扫版本号子目录。另外 Linux 上没有 DevEco Studio 发行版，`hdc` 除了 `<root>/sdk/default/openharmony/toolchains/hdc`，也认官方 devecocli 的 `DEVECO_CLI_CLT_PATH` 与独立 SDK 包的 `<root>/toolchains/hdc`。

## 持久化

- 配置：`<DSH_HOME>/data/dsh-deveco/config.json`
- 自发现缓存：`<DSH_HOME>/data/dsh-deveco/discovery.json`

首次启动（`discovery.json` 不存在）自动触发三平台自发现，结果缓存到 `<DSH_HOME>/data/dsh-deveco/discovery.json`。

## 许可证

MIT