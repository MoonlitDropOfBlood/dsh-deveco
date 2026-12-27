/**
 * dsh-deveco — Client half (web bundle).
 *
 * Rendered by the DSH web shell via `window.__ModuleLoader__.load`. Registers:
 *   1. Two single-instance page tabs in the official right sidebar
 *      (`ctx.sidebarRightTabs` / slot `sidebar.right.pane.tab`): the HiLog
 *      检查器 (log streaming) and the ArkUI Inspector (Chrome-Elements-style
 *      screenshot / UI tree / node properties + box model, plus tap / swipe /
 *      text). Both appear in the sidebar Guide menu.
 *   2. An `ArkTS / TypeScript` file viewer for `.ets` files (patterns
 *      `*.ets`, priority `extension` — preferred over the built-in text
 *      editor). Content is paged through the official `remote.workspaceFiles`
 *      namespace, with the plugin's own `readTextFile` Remote as fallback for
 *      absolute addresses and workspace-relative paths.
 *   3. A settings page under Settings (`settings.section`, id
 *      `harmony-deveco`, order 40) split into a 工具链 section (DevEco Studio /
 *      Command Line Tools paths, three-platform auto-discovery, studio↔clt
 *      mutual exclusion) and a 设备管理 section (device list with one-click
 *      disconnect for network targets + the `hdc tconn` IP connect form).
 *      Its navigation icon is contributed through the official
 *      `settings.section.icon` slot (DSH 0.2.2-rc.1+) under the same id.
 *
 * Host communication goes through the `harmonyDevEco` Remote namespace
 * (`ctx.get('remote.harmonyDevEco').{getConfig, setStudioPath, setCltPath,
 * rescan, deviceList, deviceConnectIp, deviceDisconnectIp, hilog*, ui*,
 * readTextFile, ...}`), published by the Host half in `index.js`. Path writes
 * go through the `setStudioPath` / `setCltPath` Remote methods (the Host
 * persists to config.json); DSH 0.2.0 removed the `settingsScope` client
 * transport.
 *
 * IMPORTANT: every React component below is defined once at bundle scope so
 * its function identity is stable across parent re-renders. Inline component
 * creation wipes local input state on each parent re-render.
 */
window.__ModuleLoader__.load({
  id: "@duke-dsh-plugins/dsh-deveco",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
    const React = require("react");

    // ---- CSS (package-owned, mirrors DSH design tokens) ------------------
    const CSS = `
.harm-page{max-width:760px;width:100%;box-sizing:border-box;color:var(--dsw-alias-label-primary);display:flex;flex-direction:column;gap:14px}
.harm-pane{max-width:none;height:100%;min-height:0;overflow:hidden;padding:14px 16px}
.harm-pane .harm-scroll,.harm-pane .harm-tree{flex:1;min-height:0;max-height:none}
.ark-root{display:flex;flex-direction:column;height:100%;min-height:0}
.harm-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.harm-head-title{font-size:16px;font-weight:500;line-height:24px;margin:0;flex:1}
.harm-status{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;min-height:18px}
.harm-tabs{display:inline-flex;gap:4px;padding:3px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:10px;align-self:flex-start}
.harm-tab{box-sizing:border-box;height:26px;font:inherit;font-size:12px;cursor:pointer;border:none;background:transparent;color:var(--dsw-alias-label-secondary);border-radius:7px;padding:0 14px;line-height:26px}
.harm-tab-active{background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);box-shadow:0 1px 2px rgba(0,0,0,.08)}
.harm-input{box-sizing:border-box;height:30px;font:inherit;font-size:13px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:0 10px;outline:none;min-width:0;flex:1}
.harm-input:focus{border-color:var(--dsw-alias-brand-primary,#4a7dff)}
.harm-btn{box-sizing:border-box;height:30px;font:inherit;font-size:12px;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);padding:0 14px;white-space:nowrap}
.harm-btn:hover{border-color:var(--dsw-alias-border-l1)}
.harm-btn:disabled{opacity:.5;cursor:not-allowed}
.harm-btn-primary{background:var(--dsw-alias-button-info-fill,#4a7dff);border-color:transparent;color:#fff}
.harm-btn-primary:hover{background:var(--dsw-alias-button-info-hover,#3d6cd9);border-color:transparent}
.harm-btn-danger{color:var(--dsw-alias-state-error-primary,#e5484d)}
.harm-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.harm-field{display:flex;flex-direction:column;gap:5px;flex:1;min-width:0}
.harm-label{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.harm-hint{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);margin-top:4px}
.harm-banner{padding:8px 12px;border-radius:8px;font-size:12px;line-height:18px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary)}
.harm-banner-warn{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f5b942) 10%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f5b942) 30%,transparent);color:var(--dsw-alias-state-warn-primary,#f5b942)}
.harm-banner-err{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e5484d) 10%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e5484d) 30%,transparent);color:var(--dsw-alias-state-error-primary,#e5484d)}
.harm-badge{display:inline-flex;align-items:center;height:22px;padding:0 10px;border-radius:999px;font-size:12px;line-height:22px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-weight:500}
.harm-badge-ok{background:var(--dsw-alias-state-success-primary,#2fb37d);color:#fff;border-color:transparent}
.harm-badge-warn{background:var(--dsw-alias-state-warn-primary,#f5b942);color:#fff;border-color:transparent}
.harm-badge-err{background:var(--dsw-alias-state-error-primary,#e5484d);color:#fff;border-color:transparent}
.harm-chip{display:inline-flex;align-items:center;justify-content:center;height:24px;padding:0 10px;border-radius:6px;font-size:11px;font-weight:600;line-height:24px;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-secondary);user-select:none}
.harm-chip-on{background:var(--dsw-alias-button-info-fill,#4a7dff);border-color:transparent;color:#fff}
.harm-scroll{overflow-y:auto;max-height:50vh;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}
.harm-log-line{padding:6px 10px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:18px;border-bottom:1px solid var(--dsw-alias-border-l1);display:flex;gap:8px;align-items:flex-start}
.harm-log-line:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.06))}
.harm-log-level{flex:none;display:inline-flex;align-items:center;justify-content:center;height:18px;min-width:24px;padding:0 6px;border-radius:4px;font-size:10px;font-weight:700;color:#fff}
.harm-level-D{background:var(--dsw-alias-label-dimmed,#888)}.harm-level-I{background:var(--dsw-alias-button-info-fill,#4a7dff)}.harm-level-W{background:var(--dsw-alias-state-warn-primary,#f5b942);color:#000}.harm-level-E{background:var(--dsw-alias-state-error-primary,#e5484d)}.harm-level-F{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e5484d) 65%,#000)}
.harm-log-pid{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px;min-width:48px}
.harm-log-tag{flex:none;color:var(--dsw-alias-label-secondary);font-size:11px;min-width:80px}
.harm-log-msg{flex:1;color:var(--dsw-alias-label-primary);word-break:break-word;white-space:pre-wrap;min-width:0}
.harm-log-raw{flex:1;color:var(--dsw-alias-label-tertiary);font-style:italic;word-break:break-word}
.harm-logStat{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:1.6;padding:2px 2px 6px}
.harm-logStat b{color:var(--dsw-alias-label-secondary);font-weight:600;font-variant-numeric:tabular-nums}
/* 日志内查找（Ctrl+F 接管）：命中片段 <mark> + 当前命中行整行描边 */
.harm-findBar{display:flex;align-items:center;gap:6px}
.harm-findBar .harm-propsSearchInput{height:24px}
.harm-log-msg mark,.harm-log-tag mark,.harm-log-raw mark{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f5b942) 45%,transparent);color:inherit;border-radius:2px}
.harm-log-line.harm-findCur{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#4a7dff) 12%,transparent);outline:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary,#4a7dff) 60%,transparent)}
.harm-tree{display:flex;flex-direction:column;gap:2px;overflow-y:auto;max-height:50vh;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:8px;background:var(--dsw-alias-bg-layer-1)}
.harm-tree-node{padding:5px 7px;font-size:12px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;border-radius:5px;cursor:pointer;line-height:18px;color:var(--dsw-alias-label-primary);border:1px solid transparent;display:flex;gap:8px;align-items:baseline}
.harm-tree-node:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.08))}
.harm-tree-node.selected{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#4a7dff) 15%,transparent);border-color:var(--dsw-alias-brand-primary,#4a7dff)}
.harm-tree-idx{flex:none;color:var(--dsw-alias-label-tertiary);font-size:10px;min-width:28px;text-align:right}
.harm-tree-class{flex:none;color:var(--dsw-alias-label-secondary);font-size:11px}
.harm-tree-text{flex:none;color:var(--dsw-alias-label-primary)}
.harm-tree-rid{flex:none;color:var(--dsw-alias-brand-primary,#4a7dff);font-size:11px}
.harm-tree-bounds{flex:1;color:var(--dsw-alias-label-tertiary);font-size:10px;text-align:right;margin-left:auto}
.harm-empty{color:var(--dsw-alias-label-tertiary);text-align:center;padding:32px 16px;font-size:13px;line-height:20px}
.harm-error{padding:8px 14px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e5484d) 10%,transparent);color:var(--dsw-alias-state-error-primary,#e5484d);font-size:12px;line-height:18px}
.harm-loading{display:flex;align-items:center;gap:8px;color:var(--dsw-alias-label-secondary);font-size:12px;padding:12px 0}
.harm-spinner{width:14px;height:14px;border-radius:50%;border:2px solid var(--dsw-alias-border-l1);border-top-color:var(--dsw-alias-brand-primary);animation:harm-spin .8s linear infinite;flex:none}
@keyframes harm-spin{to{transform:rotate(360deg)}}
.harm-split{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:stretch}

/* ---- ArkUI Inspector（Chrome Elements 风格：左截图 / 右上树 / 右下属性）---- */
.harm-insp{flex:1;min-height:0;display:grid;grid-template-columns:minmax(260px,42%) 1fr;gap:12px;align-items:stretch}
.harm-inspCol{display:flex;flex-direction:column;gap:8px;min-height:0;min-width:0}
.harm-inspColTop{flex:1 1 55%;min-height:0;display:flex;flex-direction:column;gap:6px}
.harm-inspColBot{flex:1 1 45%;min-height:0;display:flex;flex-direction:column;gap:6px}
.harm-inspTitle{flex:none;display:flex;align-items:center;gap:8px;color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:600;line-height:1.5}
.harm-inspTitle .harm-inspCount{margin-left:auto;color:var(--dsw-alias-label-tertiary);font-weight:400}
/* 截图预览：wrapper 收缩包裹 img，overlay 用百分比定位，天然跟随缩放 */
.harm-shot{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);padding:6px}
.harm-shotFrame{position:relative;display:inline-block;max-width:100%;max-height:100%;line-height:0;cursor:crosshair}
.harm-shotImg{display:block;max-width:100%;max-height:100%;width:auto;height:auto;border-radius:4px;user-select:none;-webkit-user-drag:none}
.harm-shotOverlay{position:absolute;pointer-events:none;box-sizing:border-box;border:2px solid var(--dsw-alias-button-info-fill,#4a7dff);border-radius:2px;background:color-mix(in srgb,var(--dsw-alias-button-info-fill,#4a7dff) 12%,transparent)}
.harm-shotEmpty{color:var(--dsw-alias-label-tertiary);text-align:center;font-size:13px;line-height:1.5;padding:16px}
/* 截图操作提示并入标题行右侧：放在截图下方会占掉一截高度，把截图压小/裁掉底部 */
.harm-inspTitle .harm-inspHint{margin-left:auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary);font-size:11px;font-weight:400;line-height:1.5}
/* 窗口选择器 */
.harm-winSel{display:inline-flex;align-items:center;gap:6px}
.harm-winSelLabel{flex:none;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:30px}
.harm-winSelSelect{box-sizing:border-box;height:30px;font:inherit;font-size:12px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:0 8px;outline:none;max-width:220px;cursor:pointer}
.harm-winSelSelect:focus-visible{border-color:var(--dsw-alias-brand-primary)}
.harm-winSelSelect:disabled{opacity:.5;cursor:default}
/* 节点列表 */
.harm-tree2{flex:1;min-height:0;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);padding:6px 4px 6px 0}
.harm-node{position:relative;display:flex;align-items:baseline;gap:6px;padding:3px 6px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:18px;border-radius:5px;cursor:pointer;color:var(--dsw-alias-label-primary);white-space:nowrap;min-width:max-content}
.harm-node:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.08))}
.harm-node.selected{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#4a7dff) 16%,transparent)}
.harm-node.isComponent{background:color-mix(in srgb,var(--dsw-alias-button-info-fill,#4a7dff) 9%,transparent)}
.harm-node.isComponent.selected{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#4a7dff) 18%,transparent)}
.harm-node.isHidden .harm-nodeText{opacity:.55}
.harm-nodeTag{flex:none;color:var(--dsw-alias-brand-primary,#4a7dff)}
.harm-nodePh{opacity:.55}
.harm-nodeBadge{flex:none;font-size:9px;line-height:14px;padding:0 5px;border-radius:4px;background:color-mix(in srgb,var(--dsw-alias-button-info-fill,#4a7dff) 22%,transparent);color:var(--dsw-alias-button-info-fill,#4a7dff);font-weight:600}
.harm-btnOn{background:color-mix(in srgb,var(--dsw-alias-button-info-fill,#4a7dff) 22%,transparent);border-color:var(--dsw-alias-button-info-fill,#4a7dff);color:var(--dsw-alias-button-info-fill,#4a7dff)}
.harm-node.isComponent .harm-nodeTag{color:var(--dsw-alias-label-primary);font-weight:600}
.harm-nodeType{flex:none;color:var(--dsw-alias-label-secondary)}
.harm-nodeText{min-width:0;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.harm-nodeId{flex:none;color:var(--dsw-alias-label-tertiary)}
.harm-nodeBounds{flex:none;margin-left:auto;color:var(--dsw-alias-label-tertiary);font-size:10px}
.harm-nodeFlags{flex:none;display:inline-flex;gap:3px}
.harm-nodeDepth{flex:none;color:var(--dsw-alias-label-tertiary);font-size:9px;opacity:.75}
/* 单个元素的层级引导线（repeating gradient 由行内 style 给宽度） */
.harm-nodeGuides{position:absolute;top:0;bottom:0;pointer-events:none;background-repeat:repeat}
.harm-nodeFlag{font-size:9px;line-height:14px;padding:0 4px;border-radius:4px;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-tertiary)}
.harm-nodeFlag-ok{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#2fb37d) 20%,transparent);color:var(--dsw-alias-state-success-primary,#2fb37d)}
.harm-nodeFlag-hit{background:color-mix(in srgb,var(--dsw-alias-button-info-fill,#4a7dff) 22%,transparent);color:var(--dsw-alias-button-info-fill,#4a7dff)}
/* 组件树搜索：命中片段 <mark> 高亮（与属性面板同配色）；祖先行弱化为路径上下文 */
.harm-treeSearch{flex:none;display:flex;align-items:center;gap:6px}
.harm-treeSearch .harm-propsSearchInput{height:24px}
.harm-node.isPath .harm-nodeTag{color:var(--dsw-alias-label-tertiary);font-weight:400}
.harm-node.isPath .harm-nodeType,.harm-node.isPath .harm-nodeText,.harm-node.isPath .harm-nodeId{opacity:.6}
.harm-node.isPath.selected .harm-nodeTag{color:var(--dsw-alias-label-primary);font-weight:600}
.harm-nodeTag mark,.harm-nodeType mark,.harm-nodeText mark,.harm-nodeId mark{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f5b942) 45%,transparent);color:inherit;border-radius:2px}
/* 折叠箭头 */
.harm-caret{flex:none;width:14px;height:14px;display:inline-flex;align-items:center;justify-content:center;border:0;background:0 0;padding:0;color:var(--dsw-alias-label-tertiary);cursor:pointer;border-radius:3px}
.harm-caret:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.14));color:var(--dsw-alias-label-primary)}
.harm-caret svg{width:10px;height:10px;display:block;transition:transform .15s}
.harm-caretOpen svg{transform:rotate(90deg)}
/* 属性面板 */
.harm-props{flex:1;min-height:0;overflow-y:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);padding:10px}
.harm-propsSearch{position:sticky;top:-10px;z-index:1;align-items:center;gap:6px;margin:-10px -10px 8px;padding:8px 10px;background:var(--dsw-alias-bg-layer-1);border-bottom:1px solid var(--dsw-alias-border-l1);display:flex}
.harm-propsSearchInput{box-sizing:border-box;flex:1;min-width:0;height:26px;font:inherit;font-size:12px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-3);border:1px solid var(--dsw-alias-border-l2);border-radius:6px;padding:0 8px;outline:none}
.harm-propsSearchInput:focus-visible{border-color:var(--dsw-alias-brand-primary)}
.harm-propsSearchCount{flex:none;color:var(--dsw-alias-label-tertiary);font-size:11px;font-variant-numeric:tabular-nums}
.harm-propsEmpty{color:var(--dsw-alias-label-tertiary);text-align:center;font-size:13px;padding:24px 8px}
.harm-propsHead{display:flex;align-items:center;gap:8px;margin-bottom:8px;color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px;font-weight:600;word-break:break-all}
.harm-propsSec{margin:12px 0 4px;color:var(--dsw-alias-label-tertiary);font-size:10px;font-weight:600;letter-spacing:.04em}
.harm-propsTable{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:12px;line-height:1.6}
.harm-propsKey{color:var(--dsw-alias-label-secondary);white-space:nowrap}
.harm-propsVal{color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;word-break:break-all}
.harm-propsVal mark{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f5b942) 45%,transparent);color:inherit;border-radius:2px}
/* 盒子模型（真实几何；设备未提供的层显示「未提供」而不是假的 0） */
.harm-boxWrap{display:flex;justify-content:center;margin:10px 0 4px}
.harm-box{align-items:center;font-size:10px;line-height:1.4;display:inline-flex;flex-direction:column}
.harm-boxLayer{align-items:center;justify-content:center;border-radius:3px;padding:4px 8px;color:#fff;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;box-sizing:border-box;display:flex}
.harm-boxOuter{background:color-mix(in srgb,#8b7bd8 55%,#3b2f6e);flex-direction:column;gap:4px;padding:10px}
.harm-boxInset{background:color-mix(in srgb,#6fbf73 60%,#2b6f2f);flex-direction:column;gap:4px;padding:8px 10px}
.harm-boxContent{background:color-mix(in srgb,#4a7dff 65%,#1b45ad);min-width:104px;min-height:36px;flex-direction:column;gap:2px}
.harm-boxContent b{font-size:12px;font-weight:600}
.harm-boxUnknown{background:transparent;color:var(--dsw-alias-label-tertiary);border:1px dashed var(--dsw-alias-border-l2);font-style:italic}
.harm-boxEmpty{color:var(--dsw-alias-label-tertiary);font-size:11px;padding:6px 0 0;text-align:center}
.harm-boxTable{grid-template-columns:auto auto 1fr;gap:3px 10px;font-size:11px;line-height:1.6;margin-top:8px;display:grid}
.harm-boxKey{color:var(--dsw-alias-label-secondary);white-space:nowrap}
.harm-boxNum{color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;text-align:right;font-variant-numeric:tabular-nums}
.harm-boxNA{color:var(--dsw-alias-label-tertiary);font-style:italic}
.harm-boxNote{margin-top:8px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:1.5}
/* 操作区 */
.harm-ops{border-top:1px solid var(--dsw-alias-border-l2);padding-top:8px;display:flex;flex-direction:column;gap:6px}
.harm-opsRow{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.harm-opsLabel{flex:none;width:44px;color:var(--dsw-alias-label-secondary);font-size:12px}
.harm-opsRow .harm-input{flex:1 1 60px;max-width:90px;height:28px}
.harm-list{display:flex;flex-direction:column;gap:6px}
.harm-list-item{display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);font-size:12px;line-height:18px}
.harm-list-item-path{flex:1;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--dsw-alias-label-primary);word-break:break-all;min-width:0}
.harm-list-item-ver{flex:none;color:var(--dsw-alias-label-secondary);font-size:11px}

/* The settings navigation icon is drawn by the official settings.section.icon
   slot (DSH 0.2.2-rc.1) as a real SVG component — no CSS mask, no DOM patching.
   The shell wraps it in its own span.navIcon and falls back to the generic
   gear only when no icon is registered for that section id. */

/* Plugin-config collapsible card (mirrors ui-settings-plugins PluginCard) */
.harm-card{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);border-radius:12px;list-style:none;transition:border-color .16s,background .16s}
.harm-card:hover{border-color:var(--dsw-alias-label-dimmed)}
.harm-cardOpen{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-label-dimmed)}
.harm-cardHeader{appearance:none;width:100%;font:inherit;color:inherit;text-align:left;cursor:pointer;background:0 0;border:0;border-radius:12px;align-items:center;gap:12px;padding:14px 16px;display:flex}
.harm-cardHeader:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.harm-cardHeadText{flex-direction:column;flex:1;gap:4px;min-width:0;display:flex}
.harm-cardName{color:var(--dsw-alias-label-primary);font-size:15px;font-weight:600;line-height:1.4;display:inline-flex;align-items:center;gap:10px}
.harm-cardBadge{display:inline-flex;align-items:center;height:24px;padding:0 12px;border-radius:999px;font-size:12px;font-weight:600;line-height:24px;border:1px solid transparent;white-space:nowrap}
.harm-badge-info{background:var(--dsw-alias-button-info-fill,#4a7dff);color:#fff;border-color:transparent}
.harm-badge-muted{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);border-color:var(--dsw-alias-border-l1)}
.harm-cardDescription{color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:1.5}
.harm-cardPending{white-space:nowrap;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary);border-radius:999px;flex:none;padding:1px 8px;font-size:11px;font-weight:500;line-height:17px}
.harm-cardChevron{color:var(--dsw-alias-label-tertiary);flex:none;transition:transform .16s}
.harm-cardChevronOpen{transform:rotate(180deg)}
.harm-cardBody{border-top:1px solid var(--dsw-alias-border-l2);margin:0 16px;padding:12px 0 8px}
.harm-cardNote{color:var(--dsw-alias-label-tertiary);margin:0 0 10px;font-size:12px;line-height:1.5}
.harm-fieldRow{flex-direction:column;gap:6px;padding:12px 0;display:flex}
.harm-fieldRow+.harm-fieldRow{border-top:1px solid var(--dsw-alias-border-l2)}
.harm-fieldHead{align-items:center;gap:8px;display:flex}
.harm-fieldLabel{min-width:0;color:var(--dsw-alias-label-primary);flex:1;font-size:13px;font-weight:500;line-height:1.5}
.harm-fieldInput{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);height:34px;font:inherit;color:var(--dsw-alias-label-primary);border-radius:8px;padding:0 12px;font-size:13px;line-height:1.5;width:100%;box-sizing:border-box}
.harm-fieldInput:focus-visible{border-color:var(--dsw-alias-brand-primary);outline:none}
.harm-fieldHint{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:1.5}
.harm-ipRow{display:flex;gap:8px}
.harm-ipRow .harm-fieldInput{flex:1;min-width:0}
.harm-ipRow .harm-ipPort{flex:none;width:96px}
.harm-ipOk{min-width:0;color:var(--dsw-alias-state-success-primary,#2fb37d);flex:1;font-size:12px;line-height:1.5}
.harm-discovery{display:flex;flex-direction:column;gap:4px}
.harm-discoveryItem{appearance:none;font:inherit;font-size:12px;line-height:1.5;text-align:left;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary);padding:6px 10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.harm-discoveryItem:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-dimmed)}
.harm-cardActions{border-top:1px solid var(--dsw-alias-border-l2);justify-content:flex-end;align-items:center;gap:8px;padding:12px 0 4px;display:flex;margin-top:4px}
.harm-cardError{min-width:0;color:var(--dsw-alias-state-error-primary,#e5484d);flex:1;font-size:12px;line-height:1.5}
/* Settings sections（工具链 / 设备管理） */
.harm-secHead{align-items:center;gap:10px;margin:20px 0 6px;display:flex}
.harm-secTitle{flex:none;color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:600;letter-spacing:.02em;line-height:1.5}
.harm-secRule{flex:1;height:1px;background:var(--dsw-alias-border-l2)}
/* Device management list */
.harm-devList{display:flex;flex-direction:column;gap:4px}
.harm-devRow{align-items:center;gap:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-3);padding:6px 10px;display:flex}
.harm-devType{flex:none;display:inline-flex;align-items:center;height:18px;padding:0 8px;border-radius:999px;font-size:10px;font-weight:600;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary);white-space:nowrap}
.harm-devTypeNet{background:var(--dsw-alias-button-info-fill,#4a7dff);color:#fff}
.harm-devSerial{flex:1;min-width:0;color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.harm-devName{flex:none;max-width:40%;color:var(--dsw-alias-label-tertiary);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.harm-devDiscard{flex:none;appearance:none;font:inherit;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:0 0;color:var(--dsw-alias-label-secondary);padding:3px 10px;font-size:12px;line-height:1.5}
.harm-devDiscard:hover:not(:disabled){color:var(--dsw-alias-state-error-primary,#e5484d);border-color:var(--dsw-alias-state-error-primary,#e5484d)}
.harm-devDiscard:disabled{opacity:.4;cursor:default}
.harm-devDiscard:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.harm-ipRow .harm-cardSave{flex:none;height:34px;padding:0 14px}
.harm-cardDiscard,.harm-cardSave{appearance:none;font:inherit;cursor:pointer;border:1px solid transparent;border-radius:8px;padding:5px 14px;font-size:13px;line-height:1.5}
.harm-cardDiscard{border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);background:0 0}
.harm-cardDiscard:hover:not(:disabled){color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-dimmed)}
.harm-cardSave{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-3)}
.harm-cardDiscard:disabled,.harm-cardSave:disabled{opacity:.4;cursor:default}
.harm-cardDiscard:focus-visible,.harm-cardSave:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}

/* ArkTS syntax highlight —— 编辑器布局（透明 textarea 叠在高亮层上） */
.ark-lineno{flex:none;width:52px;color:var(--dsw-alias-label-tertiary);text-align:right;padding-right:14px;user-select:none;font-size:11px}
.ark-kw{color:var(--shiki-token-keyword,#c586c0);font-weight:600}.ark-str{color:var(--shiki-token-string,#ce9178)}.ark-num{color:var(--shiki-token-constant,#b5cea8)}.ark-com{color:var(--shiki-token-comment,#6a9955);font-style:italic}.ark-deco{color:var(--shiki-token-function,#dcdcaa)}.ark-fn{color:var(--shiki-token-function,#dcdcaa)}.ark-type{color:var(--shiki-token-link,#4ec9b0)}
.ark-meta{color:var(--dsw-alias-label-secondary);font-size:11px;padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2)}
.ark-metaMain{color:var(--dsw-alias-label-secondary)}
.ark-metaRow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
/* ---- 编辑器主体：gutter 独立成列 + 高亮层叠透明 textarea ---- */
.ark-editor{flex:1;min-height:0;display:flex;position:relative;overflow:hidden;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}
.ark-gutter{flex:none;width:70px;overflow:hidden;user-select:none;position:relative;background:var(--dsw-alias-bg-layer-2);border-right:1px solid var(--dsw-alias-border-l1)}
.ark-gutterInner{will-change:transform;padding-top:8px}
.ark-gcell{display:flex;align-items:stretch;height:20px;line-height:20px;overflow:hidden}
.ark-gcell .ark-lineno{flex:1;width:auto;padding-right:10px}
.ark-codearea{flex:1;min-width:0;position:relative}
/* 高亮层与 textarea 必须共享完全一致的度量（font/padding/white-space/
   word-break/tab-size/letter-spacing/border/margin/宽度），否则字符错位。 */
.ark-highlight,.ark-input{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:20px;padding:8px;margin:0;border:none;letter-spacing:normal;tab-size:2;white-space:pre-wrap;word-break:break-word;overflow-wrap:break-word;box-sizing:border-box}
.ark-highlight{position:absolute;inset:0;overflow:hidden;pointer-events:none;color:var(--dsw-alias-label-primary)}
.ark-hl{display:block;min-height:20px}
.ark-input{position:absolute;inset:0;resize:none;overflow:auto;background:transparent;color:transparent;-webkit-text-fill-color:transparent;caret-color:var(--dsw-alias-label-primary);outline:none}
.ark-input::selection{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#4a7dff) 30%,transparent)}
.ark-input::placeholder{color:var(--dsw-alias-label-tertiary)}
/* ---- git 装饰：变更行竖条 + 行号染色 + blame tooltip ---- */
.ark-gitbar{flex:none;width:2px;align-self:stretch;background:transparent}
.ark-gitbar-add{background:var(--dsw-alias-state-success-primary,#2fb37d)}
.ark-gitbar-mod{background:var(--dsw-alias-state-warn-primary,#f5b942)}
.ark-gitbar-del{background:var(--dsw-alias-state-error-primary,#e5484d)}
.ark-lineno-add{color:var(--dsw-alias-state-success-primary,#2fb37d)}
.ark-lineno-mod{color:var(--dsw-alias-state-warn-primary,#f5b942)}
.ark-lineno-del{color:var(--dsw-alias-state-error-primary,#e5484d)}
.ark-blameTip{position:absolute;z-index:30;pointer-events:none;max-width:min(420px,calc(100% - 80px));padding:6px 9px;border-radius:6px;font-size:11px;line-height:16px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);box-shadow:0 4px 12px rgba(0,0,0,.18)}
.ark-blameTip-meta{color:var(--dsw-alias-label-secondary)}
.ark-blameTip-sum{color:var(--dsw-alias-label-primary);word-break:break-word}
.ark-gitMeta{display:inline-flex;align-items:center;gap:6px}
.ark-gitBranch{display:inline-flex;align-items:center;height:18px;padding:0 8px;border-radius:999px;font-size:11px;line-height:18px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}
.ark-gitState{color:var(--dsw-alias-label-secondary);font-size:11px}
.ark-gitState-clean{color:var(--dsw-alias-state-success-primary,#2fb37d)}
.ark-gitState-dirty{color:var(--dsw-alias-state-warn-primary,#f5b942)}
.ark-gitState-err{color:var(--dsw-alias-state-error-primary,#e5484d)}
.ark-gitCounts{font-size:11px;font-variant-numeric:tabular-nums;display:inline-flex;gap:6px}
.ark-gitAdd{color:var(--dsw-alias-state-success-primary,#2fb37d)}
.ark-gitMod{color:var(--dsw-alias-state-warn-primary,#f5b942)}
.ark-gitDel{color:var(--dsw-alias-state-error-primary,#e5484d)}
.ark-gitRefresh{appearance:none;font:inherit;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);padding:0 7px;font-size:12px;line-height:18px}
.ark-gitRefresh:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l1)}
.ark-gitRefresh:focus-visible,.ark-saveBtn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.ark-gitHint{color:var(--dsw-alias-label-tertiary);font-size:11px}
/* ---- 编辑状态：脏标记 / 保存按钮 / 保存提示 ---- */
.ark-dirty{color:var(--dsw-alias-state-warn-primary,#f5b942);font-size:11px}
.ark-saved{color:var(--dsw-alias-state-success-primary,#2fb37d);font-size:11px}
.ark-saveErr{color:var(--dsw-alias-state-error-primary,#e5484d);font-size:11px;max-width:320px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ark-saveBtn{appearance:none;font:inherit;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);padding:1px 10px;font-size:11px;line-height:18px}
.ark-saveBtn:hover:not(:disabled){border-color:var(--dsw-alias-border-l1)}
.ark-saveBtn:disabled{opacity:.45;cursor:not-allowed}
.ark-readonlyNote{color:var(--dsw-alias-label-tertiary);font-size:11px}
`;

    // ---- Settings navigation ----------------------------------------------
    // The nav label is the address of our `settings.section` contribution: the
    // icon slot below is registered under the SAME id, and the shell matches
    // the two by id (never by label text).
    const SETTINGS_LABEL = "HarmonyOS Suite";

    // ---- apply-scope service bindings ------------------------------------
    // Components below are defined at FACTORY scope (stable React identity),
    // so the services they need must also live at factory scope. apply()
    // assigns them during activation — every render happens after apply()
    // completes, so the values are always in place by first paint.
    let remote = null;
    let clientCtx = null;

    // ---- Client Remote namespace self-mount ------------------------------
    const passthrough = () => ({ parse: (v) => v });
    const method = (m, params) => ({
      id: "dsh-deveco#harmonyDevEco/" + m,
      service: "harmonyDevEco",
      namespace: "harmonyDevEco",
      method: m,
      invocation: { kind: "direct" },
      parameters: (params || []).map((name) => ({
        name,
        wire: name,
        source: "json",
        codec: { mode: "strict", typeSymbol: "dsh-deveco#HarmonyDevEco" + m + "Request", schema: passthrough(), create: () => passthrough() },
      })),
      result: { mode: "strict", typeSymbol: "dsh-deveco#HarmonyDevEco" + m + "Result", schema: passthrough(), create: () => passthrough() },
    });
    const CLIENT_REMOTE = {
      package: "dsh-deveco",
      descriptors: [
        method("getConfig", []),
        method("setStudioPath", ["request"]),
        method("setCltPath", ["request"]),
        method("readTextFile", ["request"]),
        method("fileGitInfo", ["request"]),
        method("fileGitBlame", ["request"]),
        method("writeTextFile", ["request"]),
        method("rescan", []),
        method("deviceList", []),
        method("deviceInfo", ["request"]),
        method("deviceConnectIp", ["request"]),
        method("deviceDisconnectIp", ["request"]),
        method("deviceProcessPids", ["request"]),
        method("hilogList", ["request"]),
        method("hilogStreamStart", ["request"]),
        method("hilogStreamRead", ["request"]),
        method("hilogStreamStop", ["request"]),
        method("uiDump", ["request"]),
        method("uiDevEcoTree", ["request"]),
        method("uiWindowList", ["request"]),
        method("uiScreenshot", ["request"]),
        method("uiTap", ["request"]),
        method("uiSwipe", ["request"]),
        method("uiText", ["request"]),
        method("listProjects", []),
      ],
    };

    // ---- shared helpers ---------------------------------------------------
    function unwrap(res) {
      if (!res || res.ok !== true) return { ok: false, error: (res && res.error) || { code: "transport", message: "调用失败" } };
      const v = res.value;
      if (v && typeof v === "object" && typeof v.ok === "boolean") return v;
      return { ok: true, value: v };
    }

    const LEVEL_BADGES = ["D", "I", "W", "E", "F"];

    function formatHilogLevel(level) {
      return ({ D: "DEBUG", I: "INFO", W: "WARN", E: "ERROR", F: "FATAL" })[level] || (level || "?");
    }

    // ---- dsh-resource://file address parsing --------------------------------
    // Mirror of the official address scheme: `dsh-resource://file/<scope>/...`
    // with URI-encoded segments. `session` scope carries
    // `<sessionId>/<path>[?host=<hostId>]` (DSH 0.4 adds the query to select a
    // non-local execution host); `absolute` carries a host path (drive segment
    // `C:` → `C:/...`, leading empty segment → UNC `//...`). Query and fragment
    // suffixes never belong to the path.
    function parseHostQuery(address, suffixStart) {
      if (suffixStart === -1 || address[suffixStart] !== "?") return undefined;
      const hash = address.indexOf("#", suffixStart + 1);
      const query = address.slice(suffixStart + 1, hash === -1 ? undefined : hash);
      const parts = query.split("&");
      for (let i = 0; i < parts.length; i++) {
        if (!parts[i].startsWith("host=")) continue;
        let decoded;
        try { decoded = decodeURIComponent(parts[i].slice(5)); } catch (e) { return undefined; }
        return decoded.length > 0 ? decoded : undefined;
      }
      return undefined;
    }

    function parseFileAddress(address) {
      if (typeof address !== "string") return undefined;
      const prefix = "dsh-resource://file/";
      if (!address.startsWith(prefix)) return undefined;
      const end = address.search(/[?#]/);
      const raw = address.slice(prefix.length, end === -1 ? undefined : end).split("/");
      const scope = raw.shift();
      const segs = raw.map((seg) => { try { return decodeURIComponent(seg); } catch (e) { return seg; } });
      if (scope === "session") {
        const sessionId = segs.shift() || "";
        const hostId = parseHostQuery(address, end);
        return hostId === undefined
          ? { scope: "session", sessionId: sessionId, path: segs.join("/") }
          : { scope: "session", sessionId: sessionId, path: segs.join("/"), hostId: hostId };
      }
      if (scope === "absolute") {
        let path;
        if (segs.length > 0 && segs[0] === "") {
          path = "//" + segs.slice(1).join("/");
        } else if (segs.length > 0 && /^[A-Za-z]:$/.test(segs[0])) {
          path = segs[0] + "/" + segs.slice(1).join("/");
        } else {
          path = "/" + segs.join("/");
        }
        return { scope: "absolute", sessionId: "", path: path };
      }
      return undefined;
    }

    // The wire rule DSH 0.4 enforces on a workspace-file path: POSIX root,
    // Windows drive or UNC — nothing else.
    function isAbsolutePath(path) {
      return typeof path === "string"
        && (path.startsWith("/") || path.startsWith("\\\\") || /^[A-Za-z]:[/\\]/.test(path));
    }

    function fileTitleOf(address) {
      const p = parseFileAddress(address);
      const path = p ? p.path : "";
      const segs = path.split("/").filter(Boolean);
      return segs.length > 0 ? segs[segs.length - 1] : "ArkTS";
    }

    // Page the official `workspaceFiles` Remote until EOF (pages are
    // line-aligned; `read` returns `{ text, lines, offset, eof, bytes?, ... }`).
    // Total cap guards the viewer.
    //
    // 实测三个坑（2026-10）：① 官方命名空间由 dsh-api-remotes **异步** `$mount`，
    // 在 apply() 一次性 `ctx.get` 会竞态缓存 null——必须读取时懒解析 + 用
    // ctx.inject(["remote.workspaceFiles"]) 挂起等待（运行时的 blessed 机制，
    // 官方 consumer 就是靠 inject 挂起的）；② 官方 read() 解析出的是**裸 page
    // 对象**（documentpreview 直接用 page.text），不是 `{ok,value}` 包络——两种
    // 形态都要认；③ 命名空间对象的 read 可能是 accessor（取 typeof 会 throw），
    // 用 `"read" in ns` 判存在、try/catch 记探针，报错时带诊断信息。
    let parkedWorkspaceFiles = null;
    const wsProbe = { notes: [], keys: "" };
    function workspaceFilesRemote() {
      const inspect = (label, ns) => {
        if (!ns || typeof ns !== "object") { wsProbe.notes.push(label + ":∅"); return null; }
        try {
          if (!("read" in ns)) { wsProbe.notes.push(label + ":no-read"); return null; }
          const fn = ns.read;
          if (typeof fn !== "function") { wsProbe.notes.push(label + ":read-" + typeof fn); return null; }
          wsProbe.notes.push(label + ":ok");
          return ns;
        } catch (e) {
          wsProbe.notes.push(label + ":throw-" + String((e && e.message) || "").slice(0, 30));
          return null;
        }
      };
      if (parkedWorkspaceFiles) {
        const ns = inspect("parked", parkedWorkspaceFiles);
        if (ns) return ns;
      }
      try {
        if (clientCtx) {
          const carrier = clientCtx.remote || (typeof clientCtx.get === "function" ? clientCtx.get("remote") : null);
          if (carrier && !wsProbe.keys) {
            try { wsProbe.keys = Object.keys(carrier).filter((k) => typeof k === "string").slice(0, 12).join(","); } catch (e) { /* */ }
          }
          const viaProp = inspect("carrier", carrier && carrier.workspaceFiles);
          if (viaProp) return viaProp;
          // DSH 0.4 registers namespace services as `remote:<ns>`, 0.3 as
          // `remote.<ns>` (and does not normalize): try the colon key first.
          const viaGet = inspect("get", typeof clientCtx.get === "function"
            ? (clientCtx.get("remote:workspaceFiles") || clientCtx.get("remote.workspaceFiles"))
            : null);
          if (viaGet) return viaGet;
        } else {
          wsProbe.notes.push("ctx:∅");
        }
      } catch (e) {
        wsProbe.notes.push("probe-throw-" + String((e && e.message) || "").slice(0, 30));
      }
      return null;
    }

    // read() 返回值归一化：裸 page 对象 / {ok,value} 包络 都接受。
    function normalizePage(res) {
      if (res && typeof res === "object") {
        if (typeof res.text === "string") return { ok: true, value: res };
        if (res.ok === true && res.value && typeof res.value.text === "string") return { ok: true, value: res.value };
        if (res.value && typeof res.value.text === "string") return { ok: true, value: res.value };
        if (res.ok === false) return res;
      }
      return { ok: false, error: (res && res.error) || { code: "read-failed", message: "workspaceFiles.read 返回了无法识别的形态" } };
    }

    const VIEWER_MAX_LINES = 20000;
    // Which wire shape the official `workspaceFiles.read` takes on this Host:
    // DSH 0.4 takes a `WorkspaceLocation` object as the second argument, 0.3 a
    // bare path string. Both refuse the other shape at the wire boundary with
    // `gateway/input-invalid`, so the first call probes the 0.4 shape and the
    // answer is remembered for the rest of the page's life.
    let readShape; // undefined | "location" | "path"

    function isWireShapeMismatch(error) {
      return !!error && error.code === "gateway/input-invalid";
    }

    async function readWorkspaceFilePage(workspaceFiles, sessionId, path, hostId, range) {
      const call = (shape) => shape === "location"
        ? workspaceFiles.read(sessionId, hostId === undefined ? { path: path } : { path: path, hostId: hostId }, range)
        : workspaceFiles.read(sessionId, path, range);
      const attempt = async (shape) => {
        try {
          const r = normalizePage(await call(shape));
          if (r.ok) readShape = shape;
          return r;
        } catch (error) {
          if (!isWireShapeMismatch(error)) throw error;
          return { ok: false, error: { code: error.code, message: error.message } };
        }
      };
      const first = readShape === "path" ? "path" : "location";
      const outcome = await attempt(first);
      // An undetermined shape the Host refused at the boundary is a 0.3 Host:
      // retry once with the bare path. Once a shape has worked, a later
      // `gateway/input-invalid` is a real rejection and is returned as is.
      if (outcome.ok || readShape !== undefined || !isWireShapeMismatch(outcome.error)) return outcome;
      return attempt("path");
    }

    async function readWorkspaceFileText(sessionId, path, hostId) {
      const workspaceFiles = workspaceFilesRemote();
      if (!workspaceFiles) {
        throw new Error("workspaceFiles-remote-unavailable [" + wsProbe.notes.slice(-6).join(" ") + (wsProbe.keys ? " keys=" + wsProbe.keys : "") + "]");
      }
      const PAGE = 1000;
      let offset = 1;
      let text = "";
      let size = 0;
      for (;;) {
        const r = await readWorkspaceFilePage(workspaceFiles, sessionId, path, hostId, { offset: offset, limit: PAGE });
        if (!r.ok) {
          const error = new Error((r.error && (r.error.message || r.error.code)) || "read-failed");
          if (r.error && r.error.code) error.code = r.error.code;
          throw error;
        }
        const v = r.value || {};
        const pageText = typeof v.text === "string" ? v.text : "";
        const lines = typeof v.lines === "number" ? v.lines : 0;
        text += (text ? "\n" : "") + pageText;
        if (typeof v.bytes === "number") size = v.bytes;
        if (v.eof || lines === 0) return { content: text, bytes: size, truncated: false };
        if (offset + lines > VIEWER_MAX_LINES) return { content: text, bytes: size, truncated: true };
        offset += lines;
      }
    }

    // ---- ArkTS syntax highlight（参考 DevEco Studio 的着色项：注释/字符串/
    // 数字/装饰器/关键字/类型（含声明式 UI 组件名）。字符扫描状态机——字符串内
    // 的 // 不再被当注释、模板串与块注释跨行携带状态，build() { … } 声明式 UI
    // 里的 URL、Don't、`…${}…` 等不再打乱后续高亮）--------------------------
    const ARKTS_KEYWORDS = new Set([
      "component", "struct", "build", "function", "const", "let", "var", "if", "else", "for",
      "while", "do", "return", "import", "export", "from", "as", "class", "extends", "implements",
      "interface", "type", "enum", "public", "private", "protected", "static", "readonly",
      "async", "await", "this", "super", "new", "throw", "try", "catch", "finally",
      "true", "false", "null", "undefined", "in", "of", "instanceof", "typeof", "switch",
      "case", "break", "continue", "default", "yield", "delete",
    ]);
    // 基本类型注解按类型色显示（DevEco 同款）；大写 Promise/Array 等直接走 type
    const ARKTS_PRIM_TYPES = new Set([
      "string", "number", "boolean", "void", "symbol", "bigint", "object", "never", "unknown", "any",
    ]);

    // 全文扫描 → 每行一个 token 数组（{t:'kw'|'str'|'num'|'com'|'deco'|'type'|'plain', v}）。
    // 模板串 `…` 与块注释 /* … */ 跨行时状态延续，每行按段着色。
    function tokenizeArkts(content) {
      const out = [];
      let line = [];
      let buf = "";
      let bufKind = "plain";
      const endBuf = () => { if (buf) { line.push({ t: bufKind, v: buf }); buf = ""; bufKind = "plain"; } };
      const nl = () => { endBuf(); out.push(line); line = []; };
      const isIdStart = (c) => (c >= "A" && c <= "Z") || (c >= "a" && c <= "z") || c === "_";
      const isId = (c) => isIdStart(c) || (c >= "0" && c <= "9");
      let state = "code"; // code | block | squote | dquote | template
      let i = 0;
      const n = content.length;
      while (i < n) {
        const c = content[i];
        if (c === "\r") { i++; continue; }
        if (c === "\n") { nl(); i++; continue; }
        if (state === "block") {
          bufKind = "com";
          if (c === "*" && content[i + 1] === "/") { buf += "*/"; i += 2; endBuf(); state = "code"; continue; }
          buf += c; i++; continue;
        }
        if (state === "squote" || state === "dquote" || state === "template") {
          bufKind = "str";
          const closer = state === "squote" ? "'" : state === "dquote" ? '"' : "`";
          if (c === "\\") { buf += c + (content[i + 1] !== undefined ? content[i + 1] : ""); i += 2; continue; }
          buf += c; i++;
          if (c === closer) { endBuf(); state = "code"; }
          continue;
        }
        // ---- code ----
        if (c === "/" && content[i + 1] === "/") {
          endBuf(); bufKind = "com"; buf = "//"; i += 2;
          while (i < n && content[i] !== "\n") buf += content[i++];
          endBuf(); continue;
        }
        if (c === "/" && content[i + 1] === "*") {
          endBuf(); bufKind = "com"; buf = "/*"; i += 2; state = "block"; continue;
        }
        if (c === "'" || c === '"' || c === "`") {
          endBuf(); bufKind = "str"; buf = c; i++;
          state = c === "'" ? "squote" : c === '"' ? "dquote" : "template";
          continue;
        }
        if (c >= "0" && c <= "9") {
          endBuf(); bufKind = "num";
          if (c === "0" && (content[i + 1] === "x" || content[i + 1] === "X")) {
            buf += content[i++] + content[i++];
            while (i < n && /[0-9a-fA-F]/.test(content[i])) buf += content[i++];
          } else {
            while (i < n && content[i] >= "0" && content[i] <= "9") buf += content[i++];
            if (content[i] === "." && content[i + 1] >= "0" && content[i + 1] <= "9") {
              buf += content[i++];
              while (i < n && content[i] >= "0" && content[i] <= "9") buf += content[i++];
            }
          }
          endBuf(); continue;
        }
        if (c === "@") {
          endBuf(); bufKind = "deco"; buf = "@"; i++;
          while (i < n && isId(content[i])) buf += content[i++];
          endBuf(); continue;
        }
        if (isIdStart(c)) {
          endBuf();
          let w = "";
          while (i < n && isId(content[i])) w += content[i++];
          if (ARKTS_KEYWORDS.has(w)) line.push({ t: "kw", v: w });
          else if (ARKTS_PRIM_TYPES.has(w)) line.push({ t: "type", v: w });
          else if (w[0] >= "A" && w[0] <= "Z") line.push({ t: "type", v: w }); // 类型与声明式 UI 组件名
          else {
            // 小写标识符紧邻 `(` → 方法声明/调用（DevEco 按函数色显示方法名）
            let j = i;
            while (j < n && (content[j] === " " || content[j] === "\t")) j++;
            if (content[j] === "(") line.push({ t: "fn", v: w });
            else line.push({ t: "plain", v: w });
          }
          continue;
        }
        buf += c; i++;
      }
      endBuf();
      out.push(line);
      return out;
    }

    // ---- git 辅助（factory 作用域；不依赖任何第三方库）--------------------
    // blame 记忆化：key = path + '\0' + line → Promise<entry|null>；上限 500，
    // 超出整体清空。gitInfo 刷新时按 path 丢弃该文件的记忆。
    const GIT_BLAME_CACHE = new Map();
    const GIT_BLAME_CACHE_MAX = 500;

    function gitBlameKey(path, line) {
      return String(path) + "\0" + String(line);
    }

    function forgetBlameForPath(path) {
      const prefix = String(path) + "\0";
      for (const key of Array.from(GIT_BLAME_CACHE.keys())) {
        if (key.startsWith(prefix)) GIT_BLAME_CACHE.delete(key);
      }
    }

    // 取单行 blame；任何失败（无 git / 无仓库 / 未跟踪 / 命令失败）→ null
    // （tooltip 不显示），绝不抛出到 UI。
    //
    // cachePath 是缓存身份（会话作用域下带 sessionId，避免不同会话的同名
    // 相对路径互相污染）；reqPath 是发给 Host 的路径（契约要求：相对路径
    // 必须原样传）。
    function loadBlameEntry(cachePath, reqPath, line, sessionId) {
      const key = gitBlameKey(cachePath, line);
      const hit = GIT_BLAME_CACHE.get(key);
      if (hit) return hit;
      const pending = (async () => {
        try {
          if (!remote) return null;
          const req = { path: reqPath, line: line };
          if (sessionId) req.sessionId = sessionId;
          const r = unwrap(await remote.fileGitBlame(req));
          if (!r.ok || !r.value || r.value.available !== true || !r.value.entry) return null;
          return r.value.entry;
        } catch (e) {
          return null;
        }
      })();
      GIT_BLAME_CACHE.set(key, pending);
      if (GIT_BLAME_CACHE.size > GIT_BLAME_CACHE_MAX) GIT_BLAME_CACHE.clear();
      // 失败（null）不长期缓存：瞬时错误后下次悬停可重试，不必手动刷新 git。
      pending.then((entry) => {
        if (entry === null && GIT_BLAME_CACHE.get(key) === pending) GIT_BLAME_CACHE.delete(key);
        return entry;
      });
      return pending;
    }

    // 相对时间（中文）：<60s 刚刚 / <60min N 分钟前 / <24h N 小时前 /
    // <30d N 天前 / 否则 YYYY-MM-DD；非法日期 → 原串截断。
    function relativeTime(iso) {
      if (typeof iso !== "string" || !iso) return "";
      const t = Date.parse(iso);
      if (!isFinite(t)) return iso.length > 24 ? iso.slice(0, 24) + "…" : iso;
      const diff = Date.now() - t;
      if (diff < 0) return "刚刚";
      const s = Math.floor(diff / 1000);
      if (s < 60) return "刚刚";
      const m = Math.floor(s / 60);
      if (m < 60) return m + " 分钟前";
      const h = Math.floor(m / 60);
      if (h < 24) return h + " 小时前";
      const d = Math.floor(h / 24);
      if (d < 30) return d + " 天前";
      const dt = new Date(t);
      const p2 = (n) => (n < 10 ? "0" + n : String(n));
      return dt.getFullYear() + "-" + p2(dt.getMonth() + 1) + "-" + p2(dt.getDate());
    }

    const GIT_STATE_LABEL = {
      clean: "干净",
      modified: "已修改",
      untracked: "未跟踪",
      added: "已暂存新增",
      deleted: "已删除",
      renamed: "重命名",
      copied: "复制",
      conflict: "冲突",
    };

    // meta 行的 git 状态段（数组，交给 ArktsCodeView 渲染）。
    function gitMetaNodes(gitInfo, gitLoading, onRefresh) {
      if (gitLoading) {
        return [React.createElement("span", { key: "gload", className: "ark-gitState" }, "git…")];
      }
      if (!gitInfo || gitInfo.available !== true) {
        if (!gitInfo) return [];
        const reason = gitInfo.reason || "";
        const text = reason === "no-git" ? "未安装 git"
          : reason === "no-repo" ? "非 git 仓库"
          : reason === "no-session-cwd" ? "无法定位工作目录"
          : reason === "git-failed" ? "git 查询失败"
          : "git 不可用";
        return [
          React.createElement("span", { key: "gna", className: "ark-gitState", title: gitInfo.message || "" }, text),
          // 不可用时也给刷新入口：装好 git / 移进仓库后可直接重试。
          React.createElement("button", {
            key: "grefresh", className: "ark-gitRefresh", type: "button", title: "重试 git 查询",
            onMouseDown: (e) => e.preventDefault(), onClick: onRefresh,
          }, "↻"),
        ];
      }
      const state = gitInfo.state || "clean";
      const label = GIT_STATE_LABEL[state] || state;
      const nodes = [];
      nodes.push(React.createElement(
        "span",
        { key: "gbranch", className: "ark-gitBranch", title: "当前分支" },
        "⎇ " + (gitInfo.branch || "HEAD"),
      ));
      const stateClass = state === "clean" ? " ark-gitState-clean"
        : (state === "conflict" || state === "deleted") ? " ark-gitState-err"
        : state === "untracked" ? ""
        : " ark-gitState-dirty";
      nodes.push(React.createElement(
        "span",
        { key: "gstate", className: "ark-gitState" + stateClass },
        label,
      ));
      const added = gitInfo.added || 0;
      const modified = gitInfo.modified || 0;
      const deleted = gitInfo.deleted || 0;
      if (state === "untracked") {
        nodes.push(React.createElement("span", { key: "guntracked", className: "ark-gitState" }, "全部行视为新增"));
      } else if (added || modified || deleted) {
        nodes.push(React.createElement(
          "span",
          { key: "gcounts", className: "ark-gitCounts" },
          React.createElement("span", { key: "ga", className: "ark-gitAdd" }, "+" + added),
          React.createElement("span", { key: "gm", className: "ark-gitMod" }, "~" + modified),
          React.createElement("span", { key: "gd", className: "ark-gitDel" }, "−" + deleted),
        ));
      }
      nodes.push(React.createElement(
        "button",
        { key: "grefresh", className: "ark-gitRefresh", type: "button", title: "刷新 git 信息", onMouseDown: (e) => e.preventDefault(), onClick: onRefresh },
        "↻",
      ));
      nodes.push(React.createElement("span", { key: "ghint", className: "ark-gitHint" }, "悬停行看 blame"));
      return nodes;
    }

    // 编辑器可编辑的硬上限：超过 2000 行的文件只读预览（防止在大文件上编辑）。
    const ARK_MAX_EDITABLE_LINES = 2000;
    const ARK_MAX_RENDER_LINES = 2000;
    const ARK_EDITOR_PAD = 8;

    function ArktsCodeView(props) {
      const content = props.content || "";
      const editable = !!props.editable;
      // 全文一次扫描（模板串/块注释跨行状态正确携带），每行一个 token 数组。
      // 必须缓存：加了 hover state 后每次 render 都重扫全文会明显卡顿。
      const allLines = React.useMemo(() => tokenizeArkts(content), [content]);
      // 渲染截断只用于「只读大文件」；可编辑时绝不截断——截断用户自己的
      // 编辑内容会静默吞输入（editable 按加载时行数判定，编辑中不会翻转）。
      const truncated = !editable && allLines.length > ARK_MAX_RENDER_LINES;
      const view = truncated ? allLines.slice(0, ARK_MAX_RENDER_LINES) : allLines;
      // textarea 的文本必须与高亮层渲染的行数一致（只读截断时只放前 N 行），
      // 否则滚动到底后两层会错位。原始行按 "\n" 切（与 tokenizer 的分行一致，
      // tokenizer 跳过 \r）。
      const taValue = truncated
        ? content.split("\n").slice(0, ARK_MAX_RENDER_LINES).map((l) => (l.endsWith("\r") ? l.slice(0, -1) : l)).join("\n")
        : content;
      // 文件以换行结尾时，最后一个空行在 textarea 里不占视觉行（浏览器把末尾
      // 换行当作行终止符），但高亮层会渲染这一行 → 给 textarea 补一行
      // padding-bottom，两层滚动高度才完全一致，末尾空行也能滚到。
      const trailingNewline = /\n$/.test(taValue);
      const inputPadBottom = trailingNewline ? (ARK_EDITOR_PAD + 20) : ARK_EDITOR_PAD;
      const gitInfo = props.gitInfo || null;
      // 变更行 → kind 的映射（useMemo 依赖 gitInfo；不可用时为空）
      const kindMap = React.useMemo(() => {
        const map = new Map();
        if (!gitInfo || gitInfo.available !== true) return map;
        const changes = Array.isArray(gitInfo.changes) ? gitInfo.changes : [];
        for (const c of changes) {
          if (c && typeof c.line === "number" && c.kind) map.set(c.line, c.kind);
        }
        return map;
      }, [gitInfo]);
      // 未跟踪 / HEAD 未出生的已暂存新文件 → 渲染范围内全部行标 add
      const allAdd = !!(gitInfo && gitInfo.available === true
        && (gitInfo.state === "untracked" || gitInfo.allAdded === true));

      // ---- DOM refs ----
      const taRef = React.useRef(null);
      const hlRef = React.useRef(null);
      const gutterInnerRef = React.useRef(null);
      const codeareaRef = React.useRef(null);
      const tipRef = React.useRef(null);
      // 行高实测（不是 行号×固定行高：长行会换行）。
      const [lineHeights, setLineHeights] = React.useState([]);
      const lineHeightsRef = React.useRef([]);
      const tipAnchorRef = React.useRef(0);
      const tipHeightRef = React.useRef(0);
      const tipLineHeightRef = React.useRef(20);
      const scrollTopRef = React.useRef(0);
      // IME 组字中：禁止把外部值回写 textarea（会把中文组字打断）。
      const composingRef = React.useRef(false);

      const measureLines = React.useCallback(() => {
        const hl = hlRef.current;
        const ta = taRef.current;
        if (!hl) return;
        // textarea 的竖向滚动条会吃掉内容宽度 → 高亮层补同样的 padding-right，
        // 否则两层的换行点不同，字符会错位。
        if (ta) {
          const sbw = ta.offsetWidth - ta.clientWidth;
          const want = (ARK_EDITOR_PAD + sbw) + "px";
          if (hl.style.paddingRight !== want) hl.style.paddingRight = want;
        }
        const nodes = hl.children;
        const heights = new Array(nodes.length);
        for (let i = 0; i < nodes.length; i++) {
          const h = nodes[i].offsetHeight || 0;
          heights[i] = h > 0 ? h : 20;
        }
        lineHeightsRef.current = heights;
        setLineHeights((prev) => {
          if (prev.length === heights.length) {
            let same = true;
          for (let i = 0; i < heights.length; i++) if (prev[i] !== heights[i]) { same = false; break; }
            if (same) return prev;
          }
          return heights;
        });
      }, []);

      React.useLayoutEffect(() => { measureLines(); }, [content, view.length, measureLines]);

      // textarea 是「非受控」的（受控 textarea 会在 IME 组字期间被 React 回写
      // value，中文输入直接坏掉）。代价是外部换文件时 value 不会自动更新 →
      // 这里手动同步（组字期间不碰）。
      React.useLayoutEffect(() => {
        const ta = taRef.current;
        if (!ta) return;
        if (composingRef.current) return;
        if (ta.value === taValue) return;
        ta.value = taValue;
        ta.setSelectionRange(ta.value.length, ta.value.length);
        measureLines();
      }, [taValue, measureLines]);

      React.useLayoutEffect(() => {
        const el = codeareaRef.current;
        if (!el || typeof ResizeObserver === "undefined") return undefined;
        const ro = new ResizeObserver(() => measureLines());
        ro.observe(el);
        return () => ro.disconnect();
      }, [measureLines]);

      // tooltip 定位（命令式，避免每帧 re-render 2000 行）。
      // anchor 是该行在「高亮层内容坐标系」里的上边缘；显示位置 = anchor - scrollTop。
      // 上方空间不够时落在该行「下方」——不盖住用户正在看的那一行。
      const placeTip = React.useCallback(() => {
        const el = tipRef.current;
        if (!el) return;
        const y = tipAnchorRef.current - scrollTopRef.current;
        const h = tipHeightRef.current;
        if (y < h) {
          el.style.top = (y + tipLineHeightRef.current) + "px";
          el.style.transform = "none";
        } else {
          el.style.top = y + "px";
          el.style.transform = "translateY(-100%)";
        }
      }, []);

      // textarea 是唯一滚动源 → 同步高亮层 scrollTop/Left + gutter 位移。
      const syncScroll = React.useCallback(() => {
        const ta = taRef.current;
        const hl = hlRef.current;
        const gi = gutterInnerRef.current;
        if (!ta) return;
        if (hl) { hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft; }
        if (gi) gi.style.transform = "translateY(" + (-ta.scrollTop) + "px)";
        scrollTopRef.current = ta.scrollTop;
        placeTip();
        // 滚动隐藏 tooltip 时同步清零命中缓存，否则鼠标在同一行内微动
        // 不会重新触发（line === hoverLineRef.current 提前返回）。
        hoverLineRef.current = 0;
        if (props.onLineLeave) props.onLineLeave();
      }, [props.onLineLeave, placeTip]);

      React.useLayoutEffect(() => {
        const ta = taRef.current;
        const hl = hlRef.current;
        const gi = gutterInnerRef.current;
        if (!ta) return;
        if (hl) { hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft; }
        if (gi) gi.style.transform = "translateY(" + (-ta.scrollTop) + "px)";
        scrollTopRef.current = ta.scrollTop;
        placeTip();
      }, [content, placeTip]);

      // ---- 编辑：Tab / Enter auto-indent / Ctrl+S ----
      const insertAtCursor = React.useCallback((ta, text) => {
        ta.focus();
        let ok = false;
        try {
          // execCommand 保留原生 undo 栈。
          ok = document.execCommand("insertText", false, text);
        } catch (e) { ok = false; }
        if (!ok) {
          const start = ta.selectionStart;
          const end = ta.selectionEnd;
          const next = ta.value.slice(0, start) + text + ta.value.slice(end);
          ta.setRangeText(text, start, end, "end");
          if (props.onChange) props.onChange(next);
        }
      }, [props.onChange]);

      const onKeyDown = React.useCallback((e) => {
        if (!editable) return;
        const ta = e.currentTarget;
        if (e.key === "Escape") {
          // 键盘逃生舱：Tab 被编辑器占用，Esc 释放焦点。
          ta.blur();
          return;
        }
        if (e.key === "Tab") {
          e.preventDefault();
          insertAtCursor(ta, "  ");
          return;
        }
        if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
          // auto-indent：复制当前行前导空白。
          const pos = ta.selectionStart;
          const before = ta.value.slice(0, pos);
          const lineStart = before.lastIndexOf("\n") + 1;
          const indent = (before.slice(lineStart).match(/^[ \t]*/) || [""])[0];
          e.preventDefault();
          insertAtCursor(ta, "\n" + indent);
        }
      }, [editable, insertAtCursor]);

      // Ctrl/Cmd+S 挂在 .ark-root 上：焦点在 Tab 内任意位置（含保存/刷新
      // 按钮）都生效，不会漏到浏览器触发「保存网页」。仅可编辑时触发写入——
      // 只读/截断文件的 draft 不是完整文件，写回会毁掉原文件。
      const onRootKeyDown = React.useCallback((e) => {
        if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S")) {
          e.preventDefault();
          if (editable && props.onSave) props.onSave();
        }
      }, [editable, props.onSave]);

      // IME：composition 期间强制文字可见（否则中文输入完全看不见）。
      const onCompositionStart = React.useCallback((e) => {
        composingRef.current = true;
        const ta = e.currentTarget;
        if (ta) ta.style.webkitTextFillColor = "var(--dsw-alias-label-primary)";
      }, []);
      const onCompositionEnd = React.useCallback((e) => {
        composingRef.current = false;
        const ta = e.currentTarget;
        if (ta) ta.style.webkitTextFillColor = "transparent";
        // React 的 onChange 在 composition 期间可能不触发 → 结束时补一次。
        if (props.onChange && ta) props.onChange(ta.value);
      }, [props.onChange]);

      // ---- 悬停 blame：codearea 的 mousemove 命中检测 ----
      // textarea 盖住代码区，行 div 收不到 mouseenter → 用实测行高前缀和 +
      // offsetY 定位逻辑行（禁止 行号×固定行高 估算）。
      const hoverLineRef = React.useRef(0);

      const clearHover = React.useCallback(() => {
        hoverLineRef.current = 0;
        if (props.onLineLeave) props.onLineLeave();
      }, [props.onLineLeave]);

      const lineAtOffset = React.useCallback((offsetY) => {
        const heights = lineHeightsRef.current;
        if (!heights.length) return 0;
        let acc = 0;
        for (let i = 0; i < heights.length; i++) {
          const h = heights[i];
          if (offsetY < acc + h) return i + 1;
          acc += h;
        }
        return 0;
      }, []);

      const onCodeMove = React.useCallback((e) => {
        const hl = hlRef.current;
        if (!hl) return;
        const hlRect = hl.getBoundingClientRect();
        // 高亮层自身被滚动了 → 命中判定要加回 scrollTop；再减去 padding-top，
        // 行块从 padding 之后才开始（否则行边界处命中区整体偏移 8px）。
        const offsetY = e.clientY - hlRect.top + scrollTopRef.current - ARK_EDITOR_PAD;
        const line = lineAtOffset(offsetY);
        if (line === hoverLineRef.current) return;
        hoverLineRef.current = line;
        if (props.onLineHover) props.onLineHover(line);
      }, [lineAtOffset, props.onLineHover]);

      // gutter 单元格同样可 hover（同一套命中判定）。
      const onGutterMove = React.useCallback((e) => {
        const gi = gutterInnerRef.current;
        if (!gi) return;
        const rect = gi.getBoundingClientRect();
        // gutterInner 有 padding-top:8px（与代码区对齐），命中同样要减掉。
        const offsetY = e.clientY - rect.top - ARK_EDITOR_PAD;
        const line = lineAtOffset(offsetY);
        if (line === hoverLineRef.current) return;
        hoverLineRef.current = line;
        if (props.onLineHover) props.onLineHover(line);
      }, [lineAtOffset, props.onLineHover]);

      // ---- 高亮层：每逻辑行一个 .ark-hl ----
      // memo：hover/保存等 state 变化不重建 2000 个元素（content 变了才重建）。
      const hlRows = React.useMemo(() => {
        const rows = [];
        for (let i = 0; i < view.length; i++) {
          const tokens = view[i];
          rows.push(
            React.createElement(
              "div",
              { key: i, className: "ark-hl", "data-line": i + 1 },
              tokens.map((tk, j) =>
                React.createElement("span", { key: j, className: "ark-" + tk.t }, tk.v),
              ),
            ),
          );
        }
        return rows;
      }, [view]);

      // ---- gutter 独立成列：每逻辑行一个 .ark-gcell（高度 = 实测行高）----
      const gutterCells = React.useMemo(() => {
        const cells = [];
        for (let i = 0; i < view.length; i++) {
          const lineNo = i + 1;
          const kind = allAdd ? "add" : (kindMap.get(lineNo) || "");
          const h = lineHeights[i];
          cells.push(
            React.createElement(
              "div",
              {
                key: i,
                className: "ark-gcell",
                style: h ? { height: h + "px" } : null,
              },
              // 2px 竖条：无变更也渲染透明占位，避免行号横移
              React.createElement("span", { className: "ark-gitbar" + (kind ? " ark-gitbar-" + kind : "") }),
              React.createElement("span", { className: "ark-lineno" + (kind ? " ark-lineno-" + kind : "") }, String(lineNo)),
            ),
          );
        }
        return cells;
      }, [view, kindMap, allAdd, lineHeights]);

      // ---- blame tooltip（absolute，定位在 codearea 内，随内容滚动）----
      const tip = props.tooltip || null;
      React.useLayoutEffect(() => {
        const el = tipRef.current;
        if (!el) { tipHeightRef.current = 0; return; }
        tipHeightRef.current = el.offsetHeight || 0;
        if (tip && tip.line > 0) {
          const heights = lineHeightsRef.current;
          let acc = 0;
          for (let i = 0; i < tip.line - 1 && i < heights.length; i++) acc += heights[i];
          tipAnchorRef.current = acc + ARK_EDITOR_PAD;
          tipLineHeightRef.current = heights[tip.line - 1] || 20;
        }
        placeTip();
      }, [tip, lineHeights, placeTip]);

      const tipNode = tip
        ? React.createElement(
          "div",
          {
            className: "ark-blameTip",
            ref: tipRef,
            style: { left: "16px", top: "0px" },  // top/transform 由 placeTip 命令式维护
          },
          React.createElement(
            "div",
            { className: "ark-blameTip-meta" },
            (tip.entry.author || "未知作者") + " · " + relativeTime(tip.entry.date) + (props.dirty ? "（对应上次保存版本）" : ""),
          ),
          React.createElement("div", { className: "ark-blameTip-sum" }, tip.entry.summary || ""),
        )
        : null;

      const metaChildren = [
        React.createElement(
          "span",
          { key: "meta", className: "ark-metaMain" },
          props.path || "",
          " · ",
          String(allLines.length),
          " 行",
          props.bytes !== undefined ? " · " + String(props.bytes) + " 字节" : "",
          props.readTruncated ? " · 读取已截断" : "",
          truncated ? " · 已截断（前 " + ARK_MAX_RENDER_LINES + " 行）" : "",
        ),
      ];
      const gitNodes = gitMetaNodes(gitInfo, props.gitLoading, props.onRefreshGit);
      if (gitNodes.length) {
        metaChildren.push(React.createElement(
          "span",
          { key: "git", className: "ark-gitMeta" },
          gitNodes,
        ));
      }
      if (props.saveError) {
        metaChildren.push(React.createElement("span", { key: "saveerr", className: "ark-saveErr", title: props.saveErrorDetail || props.saveError }, "保存失败：" + props.saveError));
      } else if (props.savedFlash) {
        metaChildren.push(React.createElement("span", { key: "saved", className: "ark-saved" }, "已保存"));
      }
      if (props.dirty) {
        metaChildren.push(React.createElement("span", { key: "dirty", className: "ark-dirty" }, "● 未保存"));
      }
      if (editable) {
        metaChildren.push(React.createElement(
          "button",
          {
            key: "save",
            className: "ark-saveBtn",
            type: "button",
            disabled: !props.dirty || props.saving,
            title: "保存（Ctrl+S）",
            onMouseDown: (e) => e.preventDefault(),
            onClick: () => { if (props.onSave) props.onSave(); },
          },
          props.saving ? "保存中…" : "保存",
        ));
      } else if (props.readonlyReason) {
        metaChildren.push(React.createElement("span", { key: "ro", className: "ark-readonlyNote" }, props.readonlyReason));
      }

      return React.createElement(
        "div",
        { className: "ark-root", onKeyDown: onRootKeyDown },
        React.createElement(
          "div",
          { className: "ark-meta" },
          React.createElement("div", { className: "ark-metaRow" }, metaChildren),
        ),
        React.createElement(
          "div",
          { className: "ark-editor" },
          // gutter 独立成列（行高实测同步）
          React.createElement(
            "div",
            {
              className: "ark-gutter",
              onMouseMove: onGutterMove,
              onMouseLeave: clearHover,
            },
            React.createElement(
              "div",
              { className: "ark-gutterInner", ref: gutterInnerRef },
              gutterCells,
            ),
          ),
          // 代码区：高亮层 + 透明 textarea
          React.createElement(
            "div",
            {
              className: "ark-codearea",
              ref: codeareaRef,
              onMouseMove: onCodeMove,
              onMouseLeave: clearHover,
            },
            React.createElement(
              "pre",
              { className: "ark-highlight", ref: hlRef, "aria-hidden": "true" },
              hlRows,
            ),
            React.createElement("textarea", {
              className: "ark-input",
              ref: taRef,
              // 不受控（defaultValue）：受控 textarea 在 IME 组字期间会被 React
              // 回写 value，中文输入会被打断/光标跳变。
              defaultValue: taValue,
              style: { paddingBottom: inputPadBottom + "px" },
              readOnly: !editable,
              spellCheck: false,
              onChange: (e) => { if (props.onChange) props.onChange(e.target.value); },
              onScroll: syncScroll,
              onKeyDown: onKeyDown,
              onCompositionStart: onCompositionStart,
              onCompositionEnd: onCompositionEnd,
              onBlur: clearHover,
            }),
            tipNode,
          ),
        ),
      );
    }

    /**
     * Official `sidebar.right.pane.tab` body for `.ets` files. The tab's
     * navigation address (`dsh-resource://file/<scope>/...`) comes from the
     * bound `useTabInfo()` hook the slot contract provides. Content is paged
     * through the official `remote.workspaceFiles` namespace; for absolute
     * addresses it falls back to the plugin's own `readTextFile` Remote.
     */
    function ArkTSViewerTab(props) {
      const info = props.useTabInfo ? props.useTabInfo() : null;
      const address = info && info.tab && info.tab.navigation ? info.tab.navigation.address : "";
      const parsed = parseFileAddress(address);
      const [state, setState] = React.useState({ loading: true, content: "", bytes: 0, error: "", loaded: false, loadedPath: "", truncated: false });
      const [gitInfo, setGitInfo] = React.useState(null);
      const [gitLoading, setGitLoading] = React.useState(false);
      const [tooltip, setTooltip] = React.useState(null);
      const [gitRefreshTick, setGitRefreshTick] = React.useState(0);
      // ---- 编辑状态 ----
      const [draft, setDraft] = React.useState("");
      const [baseline, setBaseline] = React.useState("");
      const [saving, setSaving] = React.useState(false);
      const [saveError, setSaveError] = React.useState("");
      const [saveErrorDetail, setSaveErrorDetail] = React.useState("");
      const [savedFlash, setSavedFlash] = React.useState(false);
      const hoverTimer = React.useRef(null);
      const pendingLine = React.useRef(0);
      const sessionId = (parsed && parsed.scope === "session" ? parsed.sessionId : "") || props.sessionId || "";
      const pathKey = parsed ? parsed.scope + ":" + (parsed.hostId ? parsed.hostId + ":" : "") + parsed.path : "";
      // dirty = draft ≠ baseline
      const dirty = draft !== baseline;

      React.useEffect(() => {
        let alive = true;
        setState({ loading: true, content: "", bytes: 0, error: "", loaded: false, loadedPath: "", truncated: false });
        (async () => {
          if (!parsed || !parsed.path) {
            if (alive) setState({ loading: false, content: "", bytes: 0, error: "无法解析文件地址：" + (address || "(空)"), loaded: false, loadedPath: "", truncated: false });
            return;
          }
          const readOnce = () => readWorkspaceFileText(sessionId, parsed.path, parsed.hostId);
          try {
            let out;
            for (let attempt = 0; ; attempt++) {
              try {
                out = await readOnce();
                break;
              } catch (e1) {
                // 官方命名空间异步挂载：给挂起等待/重试留足窗口（3 次 × 2s）。
                if (attempt >= 2 || !/workspaceFiles-remote-unavailable/.test(String((e1 && e1.message) || ""))) throw e1;
                await new Promise((r2) => setTimeout(r2, 2000));
                if (!alive) return;
              }
            }
            if (alive) {
              setState({ loading: false, content: out.content, bytes: out.bytes, error: "", loaded: true, loadedPath: pathKey, truncated: !!out.truncated });
              setDraft(out.content);
              setBaseline(out.content);
            }
          } catch (e) {
            // Fallback to the Host's own readTextFile Remote: absolute-scope
            // addresses (no Session authorizes the official read) and
            // workspace-relative session paths, which DSH 0.4's official
            // `workspaceFiles.read` refuses (it takes absolute paths only).
            if ((parsed.scope === "absolute" || !isAbsolutePath(parsed.path)) && remote) {
              try {
                const r = unwrap(await remote.readTextFile({ path: parsed.path, sessionId: sessionId || undefined }));
                if (r.ok && r.value) {
                  if (alive) {
                    setState({ loading: false, content: r.value.content || "", bytes: r.value.bytes || 0, error: "", loaded: true, loadedPath: pathKey, truncated: !!r.value.truncated });
                    setDraft(r.value.content || "");
                    setBaseline(r.value.content || "");
                  }
                  return;
                }
                if (alive) setState({ loading: false, content: "", bytes: 0, error: (r.error && (r.error.message || r.error.code)) || "读取失败", loaded: false, loadedPath: "", truncated: false });
                return;
              } catch (e2) { /* fall through */ }
            }
            const msg = e instanceof Error ? e.message : String(e);
            if (alive) setState({ loading: false, content: "", bytes: 0, error: /workspaceFiles-remote-unavailable/.test(msg) ? "文件服务（remote.workspaceFiles）未就绪，请稍后重开此标签页 —— " + msg : msg, loaded: false, loadedPath: "", truncated: false });
          }
        })();
        return () => { alive = false; };
      }, [pathKey, sessionId]);

      // 换文件 → 清空上一份文件的 git 装饰（避免旧分支/旧变更行残留），
      // 并丢弃该文件的 blame 记忆（外部改动过的文件不能显示过期作者）。
      React.useEffect(() => {
        setGitInfo(null);
        setGitLoading(false);
        setTooltip(null);
        setSaveError("");
        setSaveErrorDetail("");
        setSavedFlash(false);
        if (parsed && parsed.path) {
          forgetBlameForPath(parsed.scope === "session" ? sessionId + ":" + parsed.path : parsed.path);
        }
      }, [pathKey]);

      // ---- git 信息（内容加载成功后请求；失败静默降级，代码照常显示）----
      React.useEffect(() => {
        if (!parsed || !parsed.path || !state.loaded || state.loadedPath !== pathKey) return undefined;
        let alive = true;
        setGitLoading(true);
        (async () => {
          try {
            if (!remote) { if (alive) { setGitInfo(null); setGitLoading(false); } return; }
            const req = { path: parsed.path };
            if (parsed.scope === "session" && sessionId) req.sessionId = sessionId;
            const r = unwrap(await remote.fileGitInfo(req));
            if (!alive) return;
            setGitInfo(r.ok && r.value ? r.value : null);
          } catch (e) {
            if (alive) setGitInfo(null);
          }
          if (alive) setGitLoading(false);
        })();
        return () => { alive = false; };
      }, [pathKey, sessionId, state.loaded, state.loadedPath, gitRefreshTick]);

      // 刷新 git 信息：丢弃该 path 的 blame 记忆后重新请求。
      const refreshGit = React.useCallback(() => {
        if (!parsed || !parsed.path) return;
        const cachePath = parsed.scope === "session"
          ? sessionId + ":" + parsed.path
          : parsed.path;
        forgetBlameForPath(cachePath);
        setGitRefreshTick((n) => n + 1);
      }, [pathKey]);

      // ---- 悬停 blame tooltip（250ms 延迟；取到 entry 且仍悬停同一行才显示）----
      const gitInfoRef = React.useRef(null);
      gitInfoRef.current = gitInfo;
      const clearHover = React.useCallback(() => {
        if (hoverTimer.current) { clearTimeout(hoverTimer.current); hoverTimer.current = null; }
        pendingLine.current = 0;
        setTooltip(null);
      }, []);

      const handleLineHover = React.useCallback((line) => {
        if (!parsed || !parsed.path) return;
        if (hoverTimer.current) { clearTimeout(hoverTimer.current); hoverTimer.current = null; }
        pendingLine.current = line;
        if (!line) return;
        hoverTimer.current = setTimeout(async () => {
          hoverTimer.current = null;
          if (pendingLine.current !== line) return;
          const gi = gitInfoRef.current;
          // 未跟踪 / HEAD 未出生的文件没有 blame 答案，不发请求。
          if (!gi || gi.available !== true) return;
          if (gi.state === "untracked" || gi.allAdded === true) return;
          // 缓存身份：会话作用域下带 sessionId（同名相对路径不跨会话串味）。
          const cachePath = parsed.scope === "session"
            ? sessionId + ":" + parsed.path
            : parsed.path;
          const entry = await loadBlameEntry(cachePath, parsed.path, line, parsed.scope === "session" ? sessionId : "");
          if (!entry) return;
          if (pendingLine.current !== line) return;
          setTooltip({ entry: entry, line: line });
        }, 250);
      }, [pathKey]);

      React.useEffect(() => {
        return () => { if (hoverTimer.current) { clearTimeout(hoverTimer.current); hoverTimer.current = null; } };
      }, []);

      // ---- 保存 ----
      const saveFile = React.useCallback(async () => {
        if (!parsed || !parsed.path || saving) return;
        if (!remote) { setSaveError("远程服务未就绪"); return; }
        setSaving(true);
        setSaveError("");
        try {
          const req = { path: parsed.path, content: draft };
          if (parsed.scope === "session" && sessionId) req.sessionId = sessionId;
          const r = unwrap(await remote.writeTextFile(req));
          if (!r.ok) {
            // 错误码 → 中文可操作文案（原始 message 放 title 供排查）。
            const code = (r.error && r.error.code) || "";
            const raw = (r.error && (r.error.message || r.error.code)) || "写入失败";
            const msg = code === "not-found" ? "文件已被删除或移动，无法保存（只支持覆盖已存在文件）"
              : code === "too-large" ? "内容超过 2 MB 上限，未写入"
              : code === "invalid-request" ? "路径无法解析，未写入"
              : code === "write-failed" ? "写入失败（检查文件是否只读/被占用）"
              : raw;
            setSaveError(msg);
            setSaveErrorDetail(raw);
            return;
          }
          // 保存成功 → baseline 更新（不再 dirty）+ 刷新 git + 清 blame 记忆。
          setBaseline(draft);
          if (r.value && typeof r.value.bytes === "number") {
            const savedBytes = r.value.bytes;
            setState((s) => ({ ...s, bytes: savedBytes }));
          }
          const cachePath = parsed.scope === "session"
            ? sessionId + ":" + parsed.path
            : parsed.path;
          forgetBlameForPath(cachePath);
          setGitRefreshTick((n) => n + 1);
          setSavedFlash(true);
          const t = setTimeout(() => setSavedFlash(false), 2000);
          if (typeof t === "object" && t && typeof t.unref === "function") t.unref();
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          setSaveError("保存请求异常");
          setSaveErrorDetail(msg);
        } finally {
          setSaving(false);
        }
      }, [pathKey, draft, saving]);

      // ---- 可编辑性判定 ----
      // 按「加载时」内容判定：完整加载（读取未被截断）且行数 ≤ 2000 才可编辑。
      // 绝不按实时 draft 判定——否则用户把 1500 行编辑到 2001 行会瞬间变只读
      // 且渲染截断吞掉刚敲的内容。编辑中越过上限不限制（保存只受 Host 2 MiB 约束）。
      // 逻辑行数：末尾换行不额外算一行（"a\nb\n" 是 2 行不是 3 行）。
      const loadedLines = state.content === ""
        ? 0
        : (state.content.split("\n").length - (state.content.endsWith("\n") ? 1 : 0));
      const editable = state.loaded && state.loadedPath === pathKey && !state.truncated
        && loadedLines <= ARK_MAX_EDITABLE_LINES;
      const readonlyReason = !editable
        ? (state.truncated
          ? "文件过大（读取已截断），仅预览，不可编辑"
          : loadedLines > ARK_MAX_EDITABLE_LINES
            ? "文件超过 " + ARK_MAX_RENDER_LINES + " 行，仅预览前 " + ARK_MAX_RENDER_LINES + " 行，不可编辑"
            : "只读预览")
        : "";

      if (state.loading) {
        return React.createElement("div", { className: "harm-page harm-pane" },
          React.createElement("p", { className: "harm-status" }, "加载中…"));
      }
      if (state.error) {
        return React.createElement("div", { className: "harm-page harm-pane" },
          React.createElement("div", { className: "harm-banner harm-banner-err" }, "读取失败：" + state.error));
      }
      return React.createElement(ArktsCodeView, {
        path: parsed ? parsed.path : "",
        content: draft,
        bytes: state.bytes,
        editable: editable,
        readonlyReason: readonlyReason,
        readTruncated: state.truncated,
        dirty: dirty,
        saving: saving,
        saveError: saveError,
        saveErrorDetail: saveErrorDetail,
        savedFlash: savedFlash,
        onChange: setDraft,
        onSave: saveFile,
        gitInfo: gitInfo,
        gitLoading: gitLoading,
        onRefreshGit: refreshGit,
        onLineHover: handleLineHover,
        onLineLeave: clearHover,
        tooltip: tooltip,
      });
    }

    // ---- shared device hook -------------------------------------------------
    // Both feature tabs need the device list. A small shared hook keeps each
    // tab independent (its own state, its own refresh) without coupling them.
    function useDeviceList() {
      const [devices, setDevices] = React.useState([]);
      const [device, setDevice] = React.useState("");
      // Device enumeration can fail for two very different reasons: no
      // devecocli AND no hdc (nothing works), or a transient device/hdc
      // error. Before, this was swallowed silently and the dropdown just
      // stayed empty ("the plugin is unusable" report).
      const [deviceError, setDeviceError] = React.useState("");
      const refresh = React.useCallback(async () => {
        if (!remote) return;
        try {
          const r = await remote.deviceList();
          const out = unwrap(r);
          if (out.ok && out.value && Array.isArray(out.value.devices)) {
            setDevices(out.value.devices);
            setDeviceError("");
            setDevice((prev) => {
              if (prev && out.value.devices.some((d) => d.serial === prev)) return prev;
              return out.value.devices.length > 0 ? (out.value.devices[0].serial || "") : "";
            });
          } else {
            setDeviceError((out.error && (out.error.message || out.error.code)) || "获取设备列表失败");
          }
        } catch (e) {
          setDeviceError(e instanceof Error ? e.message : String(e));
        }
      }, []);
      React.useEffect(() => { refresh(); }, [refresh]);
      return { devices, device, setDevice, refresh, deviceError };
    }

    /**
     * One shared badge model for the toolchain resolution state. The label is
     * Chinese and self-explanatory (the raw `source` enum alone reads like an
     * error); DevEco Studio is a legitimate fallback, so it uses the info
     * tint — red is reserved for states that need action (no toolchain at
     * all, or a CLT below the 26.0.0 floor).
     */
    function toolchainBadgeFor(resolved) {
      if (!resolved) return { cls: "harm-badge-muted", label: "检测中…", title: "正在读取工具链状态" };
      const v = typeof resolved.version === "string" ? resolved.version
        : Array.isArray(resolved.version) ? resolved.version.join(".") : "";
      // Runtime capability flags are the honest view: `source: 'studio'`
      // alone does NOT mean devecocli is installed (it is a separate npm
      // package). When it is missing but hdc was found, the plugin still
      // works through the hdc fallback — say so instead of showing a healthy
      // toolchain badge.
      if (resolved.cliAvailable === false && resolved.hdcAvailable === true) {
        return { cls: "harm-badge-info", label: "hdc 降级（未安装 devecocli）", title: resolved.message };
      }
      if (resolved.cliAvailable === false && resolved.hdcAvailable === false) {
        return { cls: "harm-badge-err", label: "未找到 devecocli / hdc", title: resolved.message };
      }
      if (resolved.source === "devecocli") {
        return { cls: "harm-badge-ok", label: "devecocli（PATH）", title: resolved.message };
      }
      if (resolved.source === "clt") {
        return resolved.minVersionOk
          ? { cls: "harm-badge-ok", label: v ? "Command Line Tools " + v : "Command Line Tools", title: resolved.message }
          : { cls: "harm-badge-err", label: "CLT 版本过低（需 ≥ 26.0.0）", title: resolved.message };
      }
      if (resolved.source === "studio") {
        return { cls: "harm-badge-info", label: "DevEco Studio", title: resolved.message };
      }
      return { cls: "harm-badge-err", label: "未配置工具链", title: resolved.message };
    }

    function useToolchainBadge() {
      const [resolved, setResolved] = React.useState(null);
      React.useEffect(() => {
        let alive = true;
        (async () => {
          if (!remote) return;
          try {
            const r = await remote.getConfig();
            const out = unwrap(r);
            if (alive && out.ok && out.value) setResolved(out.value.resolved || null);
          } catch (e) { /* */ }
        })();
        return () => { alive = false; };
      }, []);
      const badge = toolchainBadgeFor(resolved);
      return { resolved, cls: badge.cls, label: badge.label, title: badge.title };
    }

    function DevicePicker(props) {
      const { devices, device, setDevice, refresh, busy, error } = props;
      return React.createElement(
        React.Fragment, null,
        React.createElement(
          "select",
          {
            className: "harm-input",
            style: { minWidth: 0, maxWidth: 220, flex: "0 1 auto" },
            value: device,
            onChange: (e) => setDevice(e.target.value),
            title: error || undefined,
          },
          React.createElement("option", { value: "" }, error ? "设备列表不可用" : "未选择"),
          devices.map((d, i) =>
            React.createElement("option", { key: i, value: d.serial }, d.name || d.serial),
          ),
        ),
        React.createElement("button", { className: "harm-btn", disabled: !!busy, onClick: refresh }, "刷新设备"),
        error ? React.createElement("span", { className: "harm-cardError", style: { flexBasis: "100%" } }, "设备列表获取失败：" + error) : null,
        !error && devices.length === 0
          ? React.createElement("span", { className: "harm-fieldHint", style: { flexBasis: "100%" } },
              "未发现设备：连接 USB / 启动模拟器后点「刷新设备」，或在设置 → HarmonyOS Suite 中用 IP 连接。")
          : null,
      );
    }

    // ---- HiLog 检查器 tab（独立入口）--------------------------------------
    function HarmonyHiLogTab(props) {
      const { devices, device, setDevice, refresh: refreshDevices, deviceError } = useDeviceList();
      const badge = useToolchainBadge();
      const [busy, setBusy] = React.useState(false);
      const [errorMsg, setErrorMsg] = React.useState("");
      const [hilogLines, setHilogLines] = React.useState([]);
      const [hilogStreamId, setHilogStreamId] = React.useState("");
      const [hilogRunning, setHilogRunning] = React.useState(false);
      const [hilogLevels, setHilogLevels] = React.useState(new Set(["I", "W", "E"]));
      const [hilogBundle, setHilogBundle] = React.useState("");
      const [hilogKeyword, setHilogKeyword] = React.useState("");
      // 包名实时过滤：HiLog 行只有 pid 没有包名，经 deviceProcessPids（hdc ps -ef）
      // 把包名解析成 pid 集合后在本地过滤。bundlePids=null 表示未启用；
      // bundleLookup 跟踪解析状态（loading/ok/none/error）供 UI 提示。
      const [bundlePids, setBundlePids] = React.useState(null);
      const [bundleLookup, setBundleLookup] = React.useState("idle");
      // 日志内查找（Ctrl/Cmd+F 由本 Tab 接管）：查找栏显隐 + 关键词 + 光标。
      const [findOpen, setFindOpen] = React.useState(false);
      const [findQuery, setFindQuery] = React.useState("");
      const [findCursor, setFindCursor] = React.useState(0);
      const hilogRootRef = React.useRef(null);
      const findInputRef = React.useRef(null);
      const logScrollRef = React.useRef(null);

      React.useEffect(() => {
        if (!hilogRunning || !hilogStreamId || !remote) return;
        let cancelled = false;
        const tick = async () => {
          try {
            const r = await remote.hilogStreamRead({ streamId: hilogStreamId, maxLines: 200 });
            if (cancelled) return;
            const out = unwrap(r);
            if (out.ok && out.value && Array.isArray(out.value.lines)) {
              const filtered = out.value.lines.filter((l) => !l.level || hilogLevels.has(l.level));
              if (filtered.length > 0) {
                setHilogLines((prev) => {
                  const next = prev.concat(filtered);
                  return next.length > 500 ? next.slice(next.length - 500) : next;
                });
              }
              // A dead stream (spawn failure / device unplugged) must be
              // surfaced: the Host reports it via `error` and `closed`, and
              // silently stopping used to leave "等待日志…" on screen forever.
              if (typeof out.value.error === "string" && out.value.error) setErrorMsg(out.value.error);
              if (out.value.closed) setHilogRunning(false);
            }
          } catch (e) { /* */ }
        };
        const id = setInterval(tick, 1000);
        return () => { cancelled = true; clearInterval(id); };
      }, [hilogRunning, hilogStreamId, hilogLevels, remote]);

      // 包名 → pid 集合的实时解析（防抖 500ms）。解析失败不拦截日志——退化为
      // 未过滤并提示。换设备 / 流启停（应用可能重启换了 pid）都会重新解析。
      React.useEffect(() => {
        const b = hilogBundle.trim();
        if (!b || !remote) { setBundlePids(null); setBundleLookup("idle"); return; }
        let cancelled = false;
        setBundlePids(null);
        setBundleLookup("loading");
        const t = setTimeout(async () => {
          try {
            const out = unwrap(await remote.deviceProcessPids({ device: device || undefined, bundle: b }));
            if (cancelled) return;
            if (out.ok && out.value && Array.isArray(out.value.pids)) {
              const pids = out.value.pids.map(Number).filter((v) => Number.isFinite(v));
              setBundlePids(pids);
              setBundleLookup(pids.length ? "ok" : "none");
            } else {
              setBundleLookup("error");
            }
          } catch (_) {
            if (!cancelled) setBundleLookup("error");
          }
        }, 500);
        return () => { cancelled = true; clearTimeout(t); };
      }, [hilogBundle, remote, device, hilogRunning, hilogStreamId]);

      // Ctrl/Cmd+F 接管：本 Tab 可见（offsetParent 非 null，被隐藏的 Tab 为
      // null）时阻止浏览器/壳层默认行为，打开日志内查找栏并聚焦。其他 Tab
      // 激活时不接管，原生行为不受影响。capture 阶段监听以抢先壳层快捷键。
      React.useEffect(() => {
        const onKey = (e) => {
          if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
          if (String(e.key).toLowerCase() !== "f") return;
          const root = hilogRootRef.current;
          if (!root || root.offsetParent === null) return;
          e.preventDefault();
          e.stopPropagation();
          setFindOpen(true);
          // 等查找栏渲染出来再聚焦并全选（便于直接覆盖输入）。
          setTimeout(() => {
            const el = findInputRef.current;
            if (el) { el.focus(); el.select(); }
          }, 0);
        };
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
      }, []);

      // 查找跳转定位：只在 查找开关/关键词/光标 变化（全是用户动作）时滚动
      // 当前命中行进视野。刻意不 keyed on hilogLines/viewLines——日志每秒追加
      // 都会重渲，挂那些 deps 会不停把视图拽回命中行（同树搜索 reveal 教训）。
      // findHits 在渲染体后段计算；effect 回调执行时该绑定已初始化。
      React.useEffect(() => {
        if (!findOpen || !findQuery.trim() || !findHits || !findHits.length) return;
        const i = findHits[Math.min(findCursor, findHits.length - 1)];
        if (i === undefined || !logScrollRef.current) return;
        const row = logScrollRef.current.querySelector('[data-log-i="' + i + '"]');
        if (row && typeof row.scrollIntoView === "function") {
          row.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      }, [findOpen, findQuery, findCursor]);

      const toggleLevel = (lv) => {
        setHilogLevels((prev) => {
          const next = new Set(prev);
          if (next.has(lv)) next.delete(lv); else next.add(lv);
          return next;
        });
      };

      const startHilog = async () => {
        if (!remote) return;
        setBusy(true); setErrorMsg("");
        try {
          if (hilogStreamId) {
            await remote.hilogStreamStop({ streamId: hilogStreamId });
            setHilogStreamId("");
          }
          setHilogLines([]);
          // 只把 device（和单选级别）传给流：关键词/包名都是**客户端实时视图
          // 过滤**，不再作为 spawn 参数快照——流跑起来后随时改、随时生效、
          // 清空可回溯（服务端一旦预滤，未命中的行永远到不了缓冲）。
          const r = await remote.hilogStreamStart({
            device: device || undefined,
            level: Array.from(hilogLevels).join("") || undefined,
          });
          const out = unwrap(r);
          if (!out.ok) { setErrorMsg((out.error && (out.error.message || out.error.code)) || "启动失败"); return; }
          setHilogStreamId(out.value.streamId);
          setHilogRunning(true);
        } catch (e) {
          setErrorMsg(e instanceof Error ? e.message : String(e));
        } finally { setBusy(false); }
      };

      const stopHilog = async () => {
        if (!remote || !hilogStreamId) return;
        setBusy(true);
        try {
          await remote.hilogStreamStop({ streamId: hilogStreamId });
        } catch (e) { /* */ }
        setHilogRunning(false);
        setHilogStreamId("");
        setBusy(false);
      };

      if (!remote) {
        return React.createElement("div", { className: "harm-page harm-pane" },
          React.createElement("div", { className: "harm-empty" }, "Remote 命名空间尚未挂载（请检查 console 报错）"));
      }

      const levelChips = LEVEL_BADGES.map((lv) =>
        React.createElement(
          "span",
          {
            key: lv, className: "harm-chip" + (hilogLevels.has(lv) ? " harm-chip-on" : ""),
            onClick: () => toggleLevel(lv),
          },
          lv,
        ),
      );
      // ---- 实时视图过滤（关键词 + 包名 pid），随输入即时生效、清空即回溯 ----
      // 级别 chips 仍在读取环里过滤（进缓冲的门槛，与旧行为一致）；这里只做
      // 关键词（message/raw/tag/domain/pid 全字段不区分大小写子串）与包名
      // （行 pid ∈ deviceProcessPids 解析出的集合）。
      const kw = hilogKeyword.trim().toLowerCase();
      const viewLines = hilogLines.filter((l) => {
        if (bundlePids && !bundlePids.includes(l.pid)) return false;
        if (kw) {
          const hay = ((l.message || "") + "\n" + (l.raw || "") + "\n" + (l.tag || "")
            + "\n" + (l.domain || "") + (l.pid != null ? "\npid " + l.pid : "")).toLowerCase();
          if (!hay.includes(kw)) return false;
        }
        return true;
      });
      const filterActive = !!kw || !!bundlePids;
      const bundleHint = bundleLookup === "none"
        ? `未找到包「${hilogBundle.trim()}」的运行进程（未启动或包名有误），当前无匹配行`
        : (bundleLookup === "error"
            ? `包「${hilogBundle.trim()}」的 pid 解析失败，包名过滤暂未生效（hdc 不可用或设备未连接）`
            : (bundleLookup === "loading" ? "正在解析包名对应进程…" : ""));

      // ---- 日志内查找（Ctrl+F）：在**当前视图**（关键词/包名过滤后的行）里
      // 逐个跳转——所见即所查，与 Chrome find 语义一致。命中字段与关键词过滤
      // 同集：message/raw/tag/domain/pid，不区分大小写子串。 ----
      const fq = findOpen ? findQuery.trim().toLowerCase() : "";
      const findHits = [];
      if (fq) {
        viewLines.forEach((l, i) => {
          const hay = ((l.message || "") + "\n" + (l.raw || "") + "\n" + (l.tag || "")
            + "\n" + (l.domain || "") + (l.pid != null ? "\npid " + l.pid : "")).toLowerCase();
          if (hay.includes(fq)) findHits.push(i);
        });
      }
      const findCur = findHits.length ? Math.min(findCursor, findHits.length - 1) : 0;
      const findCurLine = findHits.length ? findHits[findCur] : -1;
      const moveFind = (delta) => {
        if (!findHits.length) return;
        setFindCursor((findCur + delta + findHits.length) % findHits.length);
      };
      const closeFind = () => { setFindOpen(false); setFindQuery(""); setFindCursor(0); };

      const linesView = hilogLines.length === 0
        ? React.createElement("div", { className: "harm-empty" }, hilogRunning ? "等待日志…" : "尚未启动 HiLog 流。设置过滤后点击「开始」。")
        : React.createElement(
            "div", { className: "harm-scroll", ref: logScrollRef },
            (filterActive || bundleHint)
              ? React.createElement(
                  "div", { className: "harm-logStat" },
                  filterActive ? React.createElement("span", null, "显示 ", React.createElement("b", null, String(viewLines.length)), " / ", String(hilogLines.length), " 行") : null,
                  bundleHint ? React.createElement("div", null, bundleHint) : null,
                )
              : null,
            viewLines.length === 0 && filterActive
              ? React.createElement("div", { className: "harm-empty" },
                  bundleHint ? "等待包名解析或调整过滤条件。" : "缓冲区中没有匹配当前过滤条件的日志行（只搜已收到的行；新日志到达后实时过滤。）")
              : null,
            viewLines.map((l, i) => {
              // hilog 原生格式为 domain/tag（如 0FFFF/AudioManager）——Host 的
              // parseHilogLine 一直返回 domain 字段，渲染层此前漏显示。
              const tagText = (l.domain ? l.domain + "/" : "") + (l.tag || "");
              const isFindCur = !!fq && i === findCurLine;
              return React.createElement(
                "div",
                { key: i, className: "harm-log-line" + (isFindCur ? " harm-findCur" : ""), "data-log-i": i },
                l.level
                  ? React.createElement("span", { className: "harm-log-level harm-level-" + l.level }, l.level)
                  : React.createElement("span", { className: "harm-log-level" }, "?"),
                l.pid !== undefined ? React.createElement("span", { className: "harm-log-pid" }, "pid " + l.pid) : null,
                tagText ? React.createElement("span", { className: "harm-log-tag" }, markAll(tagText, fq)) : null,
                l.message
                  ? React.createElement("span", { className: "harm-log-msg" }, markAll(l.message, fq))
                  : React.createElement("span", { className: "harm-log-raw" }, markAll(l.raw || "", fq)),
              );
            }),
          );

      return React.createElement(
        "div", { className: "harm-page harm-pane", ref: hilogRootRef },
        React.createElement(
          "div", { className: "harm-head" },
          React.createElement("h3", { className: "harm-head-title" }, "HiLog 检查器"),
          React.createElement("span", { className: "harm-badge " + badge.cls }, badge.label),
        ),
        React.createElement(
          "div", { className: "harm-row" },
          React.createElement(DevicePicker, { devices, device, setDevice, refresh: refreshDevices, busy, error: deviceError }),
          hilogRunning
            ? React.createElement("button", { className: "harm-btn harm-btn-danger", disabled: busy, onClick: stopHilog }, "停止")
            : React.createElement("button", { className: "harm-btn harm-btn-primary", disabled: busy, onClick: startHilog }, "开始"),
        ),
        React.createElement(
          "div", { className: "harm-row" },
          React.createElement("span", { className: "harm-label" }, "级别"),
          levelChips,
        ),
        React.createElement(
          "div", { className: "harm-row" },
          React.createElement("div", { className: "harm-field" },
            React.createElement("span", { className: "harm-label" }, "包名"),
            React.createElement("input", { className: "harm-input", value: hilogBundle, onChange: (e) => setHilogBundle(e.target.value), placeholder: "实时过滤，如 com.example.app" }),
          ),
          React.createElement("div", { className: "harm-field" },
            React.createElement("span", { className: "harm-label" }, "关键词"),
            React.createElement("input", { className: "harm-input", value: hilogKeyword, onChange: (e) => setHilogKeyword(e.target.value), placeholder: "实时过滤，如 focus" }),
          ),
        ),
        // 日志内查找栏（Ctrl/Cmd+F 打开；只在 HiLog Tab 可见时接管快捷键）。
        findOpen ? React.createElement(
          "div", { className: "harm-findBar" },
          React.createElement("input", {
            ref: findInputRef,
            className: "harm-propsSearchInput",
            value: findQuery,
            placeholder: "查找日志：Enter 下一个 · Shift+Enter 上一个 · Esc 关闭",
            spellCheck: false, autoComplete: "off", "aria-label": "查找日志",
            onChange: (e) => { setFindQuery(e.target.value); setFindCursor(0); },
            onKeyDown: (e) => {
              if (e.key === "Escape") { e.preventDefault(); closeFind(); return; }
              if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp") {
                if (!findHits.length) return;
                e.preventDefault();
                moveFind(e.key === "ArrowUp" || (e.shiftKey && e.key === "Enter") ? -1 : 1);
              }
            },
          }),
          fq
            ? React.createElement("span", { className: "harm-propsSearchCount" },
                (findHits.length ? findCur + 1 : 0) + "/" + findHits.length)
            : null,
          React.createElement("button", {
            type: "button", className: "harm-btn",
            style: { height: "22px", padding: "0 6px", fontSize: "11px" },
            disabled: !findHits.length, title: "上一个（Shift+Enter / ↑）",
            onClick: () => moveFind(-1),
          }, "‹"),
          React.createElement("button", {
            type: "button", className: "harm-btn",
            style: { height: "22px", padding: "0 6px", fontSize: "11px" },
            disabled: !findHits.length, title: "下一个（Enter / ↓）",
            onClick: () => moveFind(1),
          }, "›"),
          React.createElement("button", {
            type: "button", className: "harm-btn",
            style: { height: "22px", padding: "0 8px", fontSize: "11px" },
            title: "关闭（Esc）", onClick: closeFind,
          }, "×"),
        ) : null,
        errorMsg ? React.createElement("div", { className: "harm-error" }, errorMsg) : null,
        linesView,
      );
    }

    /** boolean → 是/否（属性表用）。 */
    function yn(v) {
      return v ? "是" : "否";
    }

    /**
     * 查找高亮：把 text 中**所有**命中 q 的片段包上 <mark>（每字段封顶 50 处
     * 防超长行生成海量节点）。无命中时原样返回 string，命中时返回 React 子
     * 元素数组——两者都可直接作 children。
     */
    function markAll(text, q) {
      const s = String(text == null ? "" : text);
      if (!q) return s;
      const lower = s.toLowerCase();
      const parts = [];
      let i = 0;
      let n = 0;
      while (n < 50) {
        const k = lower.indexOf(q, i);
        if (k < 0) break;
        if (k > i) parts.push(s.slice(i, k));
        parts.push(React.createElement("mark", { key: "m" + n }, s.slice(k, k + q.length)));
        i = k + q.length;
        n++;
      }
      if (!parts.length) return s;
      if (i < s.length) parts.push(s.slice(i));
      return parts;
    }

    // UI 树缩进：每层 8px，**不封顶**（真机 dump 实测深度到 36 层，绝大多数
    // 节点在 10 层以下；封顶会把它们全压平，等于缩进消失）。深层内容靠容器
    // 横向滚动访问，与 Chrome DevTools 一致。
    const INDENT_STEP = 8;
    const INDENT_BASE = 6;

    // ---- ArkUI Inspector tab（Chrome Elements 风格）--------------------------
    // 布局：左侧设备截图（可点选节点），右上 UI 树，右下节点属性 + 盒子模型。
    // 截图由 Host 以 data URL 内联返回（uiScreenshot.dataUrl + 像素尺寸），
    // overlay 用百分比定位，天然跟随图片缩放；点击截图按 device 像素命中节点。

    /** 命中测试：从后往前找 bounds 含点的最小节点（后序 = 更深/更小）。 */
    function hitNode(nodes, x, y) {
      let best = null;
      let bestArea = Infinity;
      for (const n of nodes) {
        const b = n.bounds;
        if (!b) continue;
        if (x < b.left || x > b.right || y < b.top || y > b.bottom) continue;
        const area = Math.max(0, b.right - b.left) * Math.max(0, b.bottom - b.top);
        if (area < bestArea) { best = n; bestArea = area; }
      }
      return best;
    }

    /**
     * 盒子模型：margin → border → padding → content。
     *
     * 研究结论（2026-10，已穷尽核对）：**margin / padding / border 的声明值在任何
     * 外部 dump 中都不存在**。已核对：uitest dumpLayout 全部开关（v7.0.0.1，30 个
     * 属性，`-e` 仅接受 uniqueId）、devecocli ui layout（3 种 --format + --id +
     * --mode full）、hidumper 服务表、devecocli serve mcp（只有 LSP 工具）、
     * uiRecord widget CSV。唯一返回样式声明值的是 `UIContext.getFilteredInspectorTree`
     * （应用内 API）/ DevEco Studio ArkUI Inspector 的调试连接，都要求 debug 包配合，
     * 第三方应用从外部拿不到。
     *
     * 但有**实测几何**可用：内容区 = 子节点矩形并集，它与 origBounds 的差即实测
     * 内缩。这里据实呈现（未填满/滚动溢出时标注出来），**绝不用内缩冒充声明值**。
     */
    function HarmonyBoxModel(props) {
      const n = props.node;
      if (!n) return null;
      const b = (n.origBounds || n.bounds) || {};
      const vb = n.bounds || b;
      const cb = n.contentBox || null;
      const hasInset = cb && [cb.left - b.left, b.right - cb.right, b.bottom - cb.bottom, cb.top - b.top]
        .every((v) => Number.isFinite(v) && v >= 0);
      const ins = cb ? {
        top: cb.top - b.top, right: b.right - cb.right,
        bottom: b.bottom - cb.bottom, left: cb.left - b.left,
      } : null;
      const fmtIns = (v) => (v < 0 ? "溢出 " + (-v) : String(v));

      // 图：外层＝组件区域（真实），内层＝内容区域（实测），环为示意非等比。
      const contentLayer = React.createElement(
        "div", { className: "harm-boxLayer harm-boxContent" },
        React.createElement("b", null, (cb ? cb.width : (b.width || 0)) + " × " + (cb ? cb.height : (b.height || 0))),
        React.createElement("span", null, cb ? "内容区域（实测）" : "组件区域"),
      );
      const insetLayer = hasInset
        ? React.createElement("div", { className: "harm-boxLayer harm-boxInset" },
            React.createElement("span", null, "内缩（实测） " + ins.top + " " + ins.right + " " + ins.bottom + " " + ins.left),
            contentLayer)
        : contentLayer;

      const row = (k, v, na) => React.createElement(React.Fragment, { key: k },
        React.createElement("span", { className: "harm-boxKey" }, k),
        React.createElement("span", { className: na ? "harm-boxNA" : "harm-boxNum" }, na ? "未提供" : v),
        React.createElement("span", { className: "harm-boxKey" }, ""));
      const fmtSides = (s) => [s.top, s.right, s.bottom, s.left].map((v) => (Math.round(v * 100) / 100)).join(" ");
      const rows = [];
      rows.push(row("组件区域", (b.width || 0) + " × " + (b.height || 0)));
      rows.push(row("位置", (b.left || 0) + ", " + (b.top || 0)));
      rows.push(row("内容区域", cb ? cb.width + " × " + cb.height : "（无子节点）"));
      if (ins) {
        rows.push(row("内缩 t r b l", ins.top + " " + ins.right + " " + ins.bottom + " " + ins.left + (hasInset ? "（实测）" : "（含溢出）")));
      }
      // 声明值：只有 DevEco 调试源（deveco）能拿到；其余源保持「未提供」。
      rows.push(row("padding", n.padding ? fmtSides(n.padding) + "（声明）" : "", !n.padding));
      rows.push(row("border", n.borderWidth !== undefined && n.borderWidth !== null
        ? String(n.borderWidth) + (n.borderColor ? " " + n.borderColor : "") + "（声明）" : "", n.borderWidth === undefined || n.borderWidth === null));
      rows.push(row("margin", n.margin ? fmtSides(n.margin) + "（声明）" : "", !n.margin));
      rows.push(row("圆角", n.borderRadius !== undefined && n.borderRadius !== null ? String(n.borderRadius) : "", n.borderRadius === undefined || n.borderRadius === null));
      if (vb !== b && (vb.width !== b.width || vb.height !== b.height)) {
        rows.push(row("可见尺寸", (vb.width || 0) + " × " + (vb.height || 0)));
      }

      return React.createElement(
        "div",
        null,
        React.createElement(
          "div", { className: "harm-boxWrap" },
          React.createElement("div", { className: "harm-box" },
            React.createElement("div", { className: "harm-boxLayer harm-boxOuter" },
              React.createElement("span", null, "组件区域 " + (b.width || 0) + " × " + (b.height || 0)),
              insetLayer),
          ),
        ),
        React.createElement("div", { className: "harm-boxTable" }, rows),
        React.createElement("div", { className: "harm-boxNote" },
          n.padding || n.margin || n.borderWidth !== undefined
            ? "声明值来自 DevEco 调试源（应用侧 inspector 树）；「内缩」是子节点几何实测值，两者可互相印证。"
            : "margin / border / padding 的**声明值**组件树/无障碍树 dump 不输出（已穷尽核对）；图中「内缩」是子节点几何实测值，容器未填满或滚动溢出时会偏离真实 padding。声明值请切到「DevEco 调试源」（需 debug 包）。"),
      );
    }

    function HarmonyArkUITab(props) {
      const { devices, device, setDevice, refresh: refreshDevices, deviceError } = useDeviceList();
      const badge = useToolchainBadge();
      const [busy, setBusy] = React.useState(false);
      const [errorMsg, setErrorMsg] = React.useState("");
      // 两套树源（用户定位）：deveco＝DevEco 开发调试源（ark socket，唯一带
      // padding/margin/border 声明值和组件/Builder 名，需 debug 应用 + aa attach，
      // 且 IDE Inspector 面板占用时不可用）；uitest＝无障碍树（适合已发布应用，属性更全）。
      // hidumper 通路已废弃删除（deveco 源全面取代）。
      const [treeSource, setTreeSource] = React.useState("deveco");
      const [trees, setTrees] = React.useState({ deveco: [], uitest: [] });
      const uiNodes = treeSource === "deveco" ? trees.deveco : trees.uitest;
      const [selected, setSelected] = React.useState(null);
      const [shot, setShot] = React.useState(null); // { dataUrl, imageWidth, imageHeight }
      const [windows, setWindows] = React.useState([]); // [{ id, name, focused }]
      const [windowId, setWindowId] = React.useState(""); // 选中的窗口 id（"" = 尚未选，随后自动选前台窗口）
      // 自动选中**前台窗口**（首次拿到窗口列表 / 前台窗口变化时跟随）。
      // Hooks 必须在任何 early return 之前调用，所以放在这里而不是渲染体中部。
      React.useEffect(() => {
        if (!windows.length) return;
        const focused = windows.find((w) => w.focused) || windows[0];
        setWindowId((cur) => (cur === "" || !windows.some((w) => String(w.id) === String(cur)) ? String(focused.id) : cur));
      }, [windows]);
      const [collapsed, setCollapsed] = React.useState(() => new Set()); // node indexes
      const [onlyComponents, setOnlyComponents] = React.useState(false); // 仅显示自定义组件
      const [propsQuery, setPropsQuery] = React.useState("");
      // 组件树搜索（Chrome Elements 风格）：query + 当前命中光标。
      const [treeQuery, setTreeQuery] = React.useState("");
      const [matchCursor, setMatchCursor] = React.useState(0);
      const [swipe, setSwipe] = React.useState({ x1: "", y1: "", x2: "", y2: "", speed: "" });
      const [textInput, setTextInput] = React.useState("");
      const frameRef = React.useRef(null);
      const imgRef = React.useRef(null);
      const treeRef = React.useRef(null);
      // Selecting by clicking the screenshot must reveal the row in the tree,
      // which may be collapsed or scrolled out of view — this bump asks the
      // scroll effect to run once for the given node index.
      const [reveal, setReveal] = React.useState(null);
      // Overlay geometry in CSS pixels, measured from the rendered <img> so the
      // highlight box and the click→hit-test path share one coordinate source.
      const [imgBox, setImgBox] = React.useState(null);

      // Measure the rendered image box whenever the shot or layout changes, and
      // on pane resize. This keeps the overlay pixel-exact at any scale.
      React.useLayoutEffect(() => {
        const measure = () => {
          const el = imgRef.current;
          const fr = frameRef.current;
          if (!el || !fr) { setImgBox(null); return; }
          const r = el.getBoundingClientRect();
          const fr_r = fr.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) { setImgBox(null); return; }
          // Store the image rect in frame-local coordinates so the overlay
          // (a child of the frame) is positioned identically to the hit test.
          setImgBox({
            offsetLeft: r.left - fr_r.left,
            offsetTop: r.top - fr_r.top,
            width: r.width,
            height: r.height,
          });
        };
        measure();
        if (typeof ResizeObserver !== "undefined" && imgRef.current) {
          const ro = new ResizeObserver(measure);
          ro.observe(imgRef.current);
          return () => ro.disconnect();
        }
        window.addEventListener("resize", measure);
        return () => window.removeEventListener("resize", measure);
      }, [shot]);

      const snapshot = React.useCallback(async (wid, source) => {
        // 只抓**当前树源 + 当前窗口**：全部窗口数量太多会卡顿（用户要求自动选
        // 前台窗口、禁掉「全部窗口」）。uitest 的 `-w` 对 app 窗口不生效，所以
        // 它仍抓全量、由客户端按窗口过滤；deveco 源按**应用**抓
        // （前台窗口 pid → ark socket），不按窗口过滤。
        const widNum = wid === "" || wid == null ? undefined : Number(wid);
        const treeCall = source === "deveco"
          ? remote.uiDevEcoTree({ device: device || undefined })
          : remote.uiDump({ device: device || undefined, windowId: widNum });
        const [treeRes, shotRes, winRes] = await Promise.all([
          treeCall,
          remote.uiScreenshot({ device: device || undefined, outPath: "~/.dsh/data/dsh-deveco/shot-" + Date.now() + ".png" }),
          remote.uiWindowList({ device: device || undefined, all: true }),
        ]);
        const tree = unwrap(treeRes);
        const cap = unwrap(shotRes);
        const wins = unwrap(winRes);
        const problems = [];
        const nodes = tree.ok ? (tree.value.nodes || []) : [];
        setTrees((prev) => Object.assign({}, prev, { [source === "deveco" ? "deveco" : "uitest"]: nodes }));
        if (!tree.ok) problems.push((tree.error && (tree.error.message || tree.error.code)) || (source === "deveco" ? "DevEco 调试树获取失败" : "dump 失败"));
        if (wins.ok) setWindows(Array.isArray(wins.value && wins.value.windows) ? wins.value.windows : []);
        else problems.push("窗口列表获取失败：" + ((wins.error && (wins.error.message || wins.error.code)) || "未知错误"));
        if (cap.ok && cap.value && cap.value.dataUrl) {
          setShot({ dataUrl: cap.value.dataUrl, imageWidth: cap.value.imageWidth, imageHeight: cap.value.imageHeight });
        } else if (!cap.ok) {
          problems.push((cap.error && (cap.error.message || cap.error.code)) || "截图失败");
        }
        return problems;
      }, [remote, device]);

      const doDump = async (wid, source) => {
        if (!remote) return;
        setBusy(true); setErrorMsg("");
        try {
          const problems = await snapshot(wid, source);
          setSelected(null);
          // Node indexes are per-dump, so a stale collapse set would hide the
          // wrong subtrees — start fresh on every capture.
          setCollapsed(new Set());
          if (problems.length) setErrorMsg(problems.join("；"));
        } catch (e) { setErrorMsg(e instanceof Error ? e.message : String(e)); }
        finally { setBusy(false); }
      };

      const doScreenshot = async () => {
        if (!remote) return;
        setBusy(true); setErrorMsg("");
        try {
          const out = unwrap(await remote.uiScreenshot({ device: device || undefined, outPath: "~/.dsh/data/dsh-deveco/shot-" + Date.now() + ".png" }));
          if (out.ok && out.value && out.value.dataUrl) setShot({ dataUrl: out.value.dataUrl, imageWidth: out.value.imageWidth, imageHeight: out.value.imageHeight });
          else if (!out.ok) setErrorMsg((out.error && (out.error.message || out.error.code)) || "截图失败");
        } catch (e) { setErrorMsg(e instanceof Error ? e.message : String(e)); }
        finally { setBusy(false); }
      };

      // The node list scoped to the selected window (all windows when "all").
      // deveco 源是「应用级」树（节点 windowId 全 0），不按窗口过滤。
      const windowNodes = React.useMemo(() => {
        if (treeSource === "deveco") return uiNodes;
        if (windowId === "") return [];
        return uiNodes.filter((n) => String(n.windowId) === String(windowId));
      }, [uiNodes, windowId, treeSource]);

      // ---- 组件树搜索：匹配行 ∪ 祖先链（纯客户端过滤，两树源通用）----
      // 命中字段 = 行的身份链 componentName → devId → className，外加 text；
      // `#` 前缀只匹配 accessibilityId（与树行 `#数字` 展示写法一致）。候选集随
      // 「仅组件」收窄，但祖先链不受其影响——上下文行必须保留，层级才不断裂。
      const treeSearch = React.useMemo(() => {
        const raw = treeQuery.trim();
        const q = raw.toLowerCase();
        if (!q) return null;
        const byAcc = q.startsWith("#");
        const acc = byAcc ? q.slice(1) : "";
        const candidates = onlyComponents ? windowNodes.filter((n) => !!n.componentName) : windowNodes;
        const matchList = [];
        const matchSet = new Set();
        for (const n of candidates) {
          const hit = byAcc
            ? (!!acc && String(n.accessibilityId || "").includes(acc))
            : ((n.componentName && n.componentName.toLowerCase().includes(q))
              || (n.devId && n.devId.toLowerCase().includes(q))
              || (n.className && n.className.toLowerCase().includes(q))
              || (n.text && n.text.toLowerCase().includes(q)));
          if (hit) { matchList.push(n.index); matchSet.add(n.index); }
        }
        // 祖先链：每条命中行到根的路径。已在集合里的节点，其祖先此刻必已收
        // 录过（加入时是一路向上走完的），可以安全 break。
        const byIndex = new Map(windowNodes.map((n) => [n.index, n]));
        const ancestorSet = new Set();
        for (const idx of matchList) {
          let cur = byIndex.get(idx);
          while (cur && cur.parentIndex !== undefined && cur.parentIndex !== -1) {
            const p = cur.parentIndex;
            if (ancestorSet.has(p)) break;
            ancestorSet.add(p);
            cur = byIndex.get(p);
          }
        }
        return { q, raw, matchList, matchSet, ancestorSet, count: matchList.length };
      }, [windowNodes, treeQuery, onlyComponents]);

      // 换树（重新 Dump / 切源 / 切窗口）后命中集合变了，光标回到第一个。
      React.useEffect(() => { setMatchCursor(0); }, [windowNodes]);

      // 搜索态下当前光标行即选中节点：属性面板、盒子模型、截图蓝框全部沿用
      // 既有联动；滚动定位复用截图点选的一次性 reveal（只在输入/跳转这些用户
      // 动作后触发，不会引发「树自动跳走」——该 effect 不 keyed on collapsed）。
      React.useEffect(() => {
        if (!treeSearch || !treeSearch.count) return;
        const idx = treeSearch.matchList[Math.min(matchCursor, treeSearch.count - 1)];
        if (idx === undefined) return;
        setSelected(idx);
        setReveal({ index: idx, at: Date.now() });
      }, [treeSearch, matchCursor]);

      const moveMatch = (delta) => {
        if (!treeSearch || !treeSearch.count) return;
        const cur = Math.min(matchCursor, treeSearch.count - 1);
        setMatchCursor((cur + delta + treeSearch.count) % treeSearch.count);
      };

      // 点击截图 → 映射到 device 像素 → 命中最深节点（与高亮框同一坐标系）
      const onShotClick = (e) => {
        if (!shot || !shot.imageWidth || !imgBox || !frameRef.current) return;
        const fr = frameRef.current.getBoundingClientRect();
        if (fr.width <= 0 || fr.height <= 0) return;
        // The image box is frame-local; add the frame's viewport origin to map
        // the click into the image's coordinate space.
        const imgLeft = fr.left + imgBox.offsetLeft;
        const imgTop = fr.top + imgBox.offsetTop;
        const x = ((e.clientX - imgLeft) / imgBox.width) * shot.imageWidth;
        const y = ((e.clientY - imgTop) / imgBox.height) * shot.imageHeight;
        const hit = hitNode(windowNodes, x, y);
        if (!hit) return;
        setSelected(hit.index);
        // Reveal it in the tree: expand every collapsed ancestor first, then
        // scroll the row into view (see the reveal effect below).
        const ancestors = [];
        let cur = uiNodes.find((n) => n.index === hit.index);
        while (cur && cur.parentIndex !== undefined && cur.parentIndex !== -1) {
          ancestors.push(cur.parentIndex);
          cur = uiNodes.find((n) => n.index === cur.parentIndex);
        }
        if (ancestors.length) {
          setCollapsed((prev) => {
            const next = new Set(prev);
            for (const a of ancestors) next.delete(a);
            return next;
          });
        }
        setReveal({ index: hit.index, at: Date.now() });
      };

      // Scroll the selected row into view after a screenshot pick. `reveal` is a
      // fresh object per click, so this runs exactly once per pick — after the
      // click's batched re-render (ancestor expansion + selection), when the row
      // already exists. Deliberately NOT keyed on uiNodes/windowId/collapsed:
      // those deps made every later expand/collapse re-scroll the tree back to
      // the revealed row ("树自动跳走"). Auto-scroll belongs to the screenshot
      // pick only — expanding unrelated nodes must not move the view（用户决策）.
      React.useEffect(() => {
        if (!reveal || !treeRef.current) return;
        const row = treeRef.current.querySelector('[data-node-index="' + reveal.index + '"]');
        if (row && typeof row.scrollIntoView === "function") {
          row.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      }, [reveal]);

      const selectNode = (n) => { setSelected(n.index); };

      const doTap = async () => {
        if (!remote) return;
        if (selected == null) { setErrorMsg("先在截图或 UI 树中选择一个节点"); return; }
        const n = uiNodes[selected];
        // Tap the centre of the *visible* rect: origBounds can sit partly (or
        // fully) outside the viewport for scrolled List items, and tapping an
        // off-screen point would miss.
        const b = n.bounds;
        const x = Math.round((b.left + b.right) / 2);
        const y = Math.round((b.top + b.bottom) / 2);
        setBusy(true); setErrorMsg("");
        try {
          const out = unwrap(await remote.uiTap({ device: device || undefined, x, y }));
          if (!out.ok) setErrorMsg((out.error && (out.error.message || out.error.code)) || "tap 失败");
        } catch (e) { setErrorMsg(e instanceof Error ? e.message : String(e)); }
        finally { setBusy(false); }
      };

      const doSwipe = async () => {
        if (!remote) return;
        const x1 = Number(swipe.x1), y1 = Number(swipe.y1), x2 = Number(swipe.x2), y2 = Number(swipe.y2);
        if ([x1, y1, x2, y2].some((v) => !Number.isFinite(v))) { setErrorMsg("swipe 坐标必须是数字"); return; }
        setBusy(true); setErrorMsg("");
        try {
          const req = { device: device || undefined, x1, y1, x2, y2 };
          const sp = Number(swipe.speed);
          if (Number.isFinite(sp)) req.speed = sp;
          const out = unwrap(await remote.uiSwipe(req));
          if (!out.ok) setErrorMsg((out.error && (out.error.message || out.error.code)) || "swipe 失败");
        } catch (e) { setErrorMsg(e instanceof Error ? e.message : String(e)); }
        finally { setBusy(false); }
      };

      const doText = async () => {
        if (!remote) return;
        if (!textInput) { setErrorMsg("text 不能为空"); return; }
        setBusy(true); setErrorMsg("");
        try {
          const out = unwrap(await remote.uiText({ device: device || undefined, text: textInput }));
          if (!out.ok) setErrorMsg((out.error && (out.error.message || out.error.code)) || "text 失败");
        } catch (e) { setErrorMsg(e instanceof Error ? e.message : String(e)); }
        finally { setBusy(false); }
      };

      if (!remote) {
        return React.createElement("div", { className: "harm-page harm-pane" },
          React.createElement("div", { className: "harm-empty" }, "Remote 命名空间尚未挂载（请检查 console 报错）"));
      }

      // ---- 左侧：截图 + 选中高亮 ----
      // The selected node must belong to the active window, else no highlight.
      const selNode = (selected != null && windowNodes.some((n) => n.index === selected))
        ? uiNodes[selected]
        : null;
      let overlay = null;
      // Annotate with `origBounds` (true layout rect); `bounds` is only the
      // visible slice — clipped by scrolling parents and occluded by other
      // windows — so it under-reports scrolled List items. `rectOf` falls back
      // to `bounds` for the devecocli-only dump that carries no origBounds.
      const rectOf = (n) => (n && (n.origBounds || n.bounds)) || null;
      if (shot && shot.imageWidth && shot.imageHeight && imgBox && selNode) {
        const b = rectOf(selNode);
        if (b) {
          const sx = imgBox.width / shot.imageWidth;
          const sy = imgBox.height / shot.imageHeight;
          overlay = React.createElement("div", {
            className: "harm-shotOverlay",
            style: {
              left: imgBox.offsetLeft + b.left * sx + "px",
              top: imgBox.offsetTop + b.top * sy + "px",
              width: Math.max(0, b.width * sx) + "px",
              height: Math.max(0, b.height * sy) + "px",
            },
          });
        }
      }
      const shotPane = shot
        ? React.createElement(
            "div", { className: "harm-shot" },
            React.createElement(
              "div",
              { className: "harm-shotFrame", ref: frameRef, onClick: onShotClick, title: "点击选中节点" },
              React.createElement("img", { className: "harm-shotImg", ref: imgRef, src: shot.dataUrl, alt: "设备截图", draggable: false }),
              overlay,
            ),
          )
        : React.createElement("div", { className: "harm-shot" },
            React.createElement("div", { className: "harm-shotEmpty" }, busy ? "正在抓取截图…" : "点「Dump UI」自动截图，或点「截图」单独抓取。"));

      // ---- 右上：UI 树（按窗口过滤 + 可折叠 + 层级引导线 + 自定义组件标注）----
      // Children are contiguous in the flat list, so collapsing a node simply
      // skips its descendants until we pass the next node at the same-or-shallower
      // depth. No separate child index needed.
      const childCountOf = React.useMemo(() => {
        const counts = new Map();
        for (const n of windowNodes) {
          const p = n.parentIndex;
          if (p !== undefined && p !== -1) counts.set(p, (counts.get(p) || 0) + 1);
        }
        return counts;
      }, [windowNodes]);

      const visibleTree = [];
      let hideBelowDepth = -1;
      for (const n of windowNodes) {
        const d = n.depth || 0;
        if (hideBelowDepth >= 0) {
          if (d > hideBelowDepth) continue;
          hideBelowDepth = -1;
        }
        visibleTree.push(n);
        if (collapsed.has(n.index)) hideBelowDepth = d;
      }

      const toggle = (index) => {
        setCollapsed((prev) => {
          const next = new Set(prev);
          if (next.has(index)) next.delete(index); else next.add(index);
          return next;
        });
      };
      const collapseAll = () => {
        // Collapse every node that has children; leaves become leaves again.
        const next = new Set();
        for (const n of windowNodes) if (childCountOf.get(n.index)) next.add(n.index);
        setCollapsed(next);
      };
      const expandAll = () => setCollapsed(new Set());

      const caretSvg = React.createElement("svg", {
        viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
        strokeWidth: "3", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true",
      }, React.createElement("polyline", { points: "9 18 15 12 9 6" }));

      // 「仅组件」过滤：只留能提取出组件名的行（保留缩进层级以便看出嵌套关系）。
      const isCompRow = (n) => !!n.componentName;
      const shownTree = onlyComponents ? visibleTree.filter(isCompRow) : visibleTree;

      // 搜索态行集：匹配行 ∪ 祖先链，保持原 DFS 顺序；忽略折叠状态（collapsed
      // 不被修改，清空搜索后原折叠状态天然还原）。另把「当前选中节点」的路径
      // 一并纳入——搜索中点截图命中的节点即使不匹配 query，也要能在树上看到。
      let selPathSet = null;
      if (treeSearch && selected != null) {
        selPathSet = new Set([selected]);
        let cur = windowNodes.find((n) => n.index === selected);
        while (cur && cur.parentIndex !== undefined && cur.parentIndex !== -1) {
          selPathSet.add(cur.parentIndex);
          cur = windowNodes.find((n) => n.index === cur.parentIndex);
        }
      }
      const searchRows = treeSearch
        ? windowNodes.filter((n) =>
            treeSearch.matchSet.has(n.index) || treeSearch.ancestorSet.has(n.index)
            || (selPathSet && selPathSet.has(n.index)))
        : null;

      // 首处命中片段 <mark> 高亮（与属性面板同一模式/配色）；path 行不高亮。
      const hl = (text, q) => {
        const s = String(text);
        if (!q) return s;
        const i = s.toLowerCase().indexOf(q);
        if (i < 0) return s;
        return React.createElement(React.Fragment, null,
          s.slice(0, i),
          React.createElement("mark", { key: "m" }, s.slice(i, i + q.length)),
          s.slice(i + q.length));
      };

      const treeRows = (searchRows || shownTree).map((n) => {
        const isMatchRow = !!(treeSearch && treeSearch.matchSet.has(n.index));
        const q = isMatchRow ? treeSearch.q : "";
        const depth = n.depth || 0;
        const kids = childCountOf.get(n.index) || 0;
        const isOpen = !collapsed.has(n.index);
        // One guide-line element per row (a repeating gradient) instead of one
        // DOM node per ancestor level — deep rows used to cost dozens of nodes.
        const guides = depth > 0
          ? React.createElement("span", {
              key: "g",
              className: "harm-nodeGuides",
              style: {
                // absolute 定位以行的 padding box 为参照：从行左缘起，每层一条
                left: INDENT_BASE + "px",
                width: depth * INDENT_STEP + "px",
                backgroundImage:
                  "repeating-linear-gradient(90deg, var(--dsw-alias-border-l1) 0 1px, transparent 1px " + INDENT_STEP + "px)",
              },
            })
          : null;
        const cls = "harm-node"
          + (selected === n.index ? " selected" : "")
          + (n.componentName ? " isComponent" : "")
          + (n.visible === false ? " isHidden" : "")
          + (treeSearch ? (isMatchRow ? " isMatch" : " isPath") : "");
        // 不可见存根（visible:false，如 Navigation 压栈后被标 Hidden 的 NavBar
        // 主页）在 Host 解析层保留节点本身、剪掉其全部子节点——这里变暗提示
        // 它当前不在画面上。
        // 组件名优先：能提取就只显示组件名（`ImageKnifePro_1447` → `ImageKnifePro`）；
        // 提取不到的 compid **照 DevEco 原样显示**（`left`、`linearGradient_bg`、
        // `task_title`……否则名字就"显示不出来"）；再没有才显示真实类型（含 `__Common__`）。
        const isComp = !!n.componentName;
        const label = n.componentName || n.devId || n.className || "Node";
        // 组件行补渲染类型（ImageKnifePro · Image）；其余直接是名字/类型。
        const subType = isComp && n.className ? n.className : "";
        // 命中字段若在行上不可见（组件行命中 devId、非组件行命中 className），
        // 补一段高亮小字，保证每个命中行都有可见反馈。
        const lowerHas = (v) => !!v && String(v).toLowerCase().includes(q);
        const hitVisible = lowerHas(label) || lowerHas(subType) || lowerHas(n.text)
          || (!!n.accessibilityId && lowerHas("#" + n.accessibilityId));
        const note = (isMatchRow && q && !hitVisible)
          ? ((n.devId && n.devId !== label && lowerHas(n.devId)) ? n.devId
            : ((n.className && n.className !== label && lowerHas(n.className)) ? n.className : ""))
          : "";
        return React.createElement(
          "div",
          {
            key: n.index,
            className: cls,
            // Lets the reveal effect scroll a screenshot pick into view.
            "data-node-index": n.index,
            style: { paddingLeft: INDENT_BASE + depth * INDENT_STEP + "px" },
            onClick: () => selectNode(n),
            title: n.componentName
              ? `自定义组件 ${n.componentName}（渲染为 ${n.className}）`
              : (n.className === "__Common__"
                  ? "自定义组件 / @Builder 包装节点（工具链生成）"
                  : (n.className || "")),
          },
          guides,
          // 搜索态忽略折叠（不提供折叠交互）；其余路径照旧。
          (!treeSearch && kids > 0)
            ? React.createElement("span", {
                key: "c",
                className: "harm-caret" + (isOpen ? " harm-caretOpen" : ""),
                role: "button",
                tabIndex: 0,
                title: isOpen ? "折叠" : "展开",
                onClick: (e) => { e.stopPropagation(); toggle(n.index); },
                onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); toggle(n.index); } },
              }, caretSvg)
            : React.createElement("span", { key: "c", className: "harm-caret", style: { visibility: "hidden" } }),
          React.createElement("span", { key: "t", className: "harm-nodeTag" }, hl(label, q)),
          // 自定义组件徽标：组件名节点 + `__Common__` 包装节点。
          isComp
            ? React.createElement("span", { key: "badge", className: "harm-nodeBadge" }, "组件")
            : null,
          // 渲染类型放次要位置（DevEco 用图标，这里用淡色文字）。
          subType
            ? React.createElement("span", { key: "rt", className: "harm-nodeType" }, hl(subType, q))
            : null,
          note
            ? React.createElement("span", { key: "hn", className: "harm-nodeType" }, hl(note, q))
            : null,
          n.text ? React.createElement("span", { key: "x", className: "harm-nodeText" }, hl(n.text, q)) : null,
          // 与属性面板同一取值：`#accessibilityId`（每个节点都有、全局唯一）。
          // **不显示 id**（devId）—— DevEco 也只显示组件名。
          n.accessibilityId
            ? React.createElement("span", { key: "i", className: "harm-nodeId" }, hl("#" + n.accessibilityId, q))
            : null,
          React.createElement("span", { key: "f", className: "harm-nodeFlags" },
            n.clickable ? React.createElement("span", { className: "harm-nodeFlag harm-nodeFlag-hit" }, "tap") : null,
            n.scrollable ? React.createElement("span", { className: "harm-nodeFlag" }, "scroll") : null,
            kids > 0 ? React.createElement("span", { className: "harm-nodeFlag" }, kids) : null),
          React.createElement("span", { key: "b", className: "harm-nodeBounds" }, n.origBoundsStr || n.boundsStr || ""),
        );
      });
      const compCount = windowNodes.filter(isCompRow).length;
      // 光标可能在换树后越界（count 变小），统一在这里夹取。
      const matchCur = treeSearch && treeSearch.count ? Math.min(matchCursor, treeSearch.count - 1) : 0;
      const navBtn = (delta, glyph, title) => React.createElement("button", {
        type: "button", className: "harm-btn",
        style: { height: "22px", padding: "0 6px", fontSize: "11px" },
        disabled: !treeSearch || !treeSearch.count,
        title,
        onClick: () => moveMatch(delta),
      }, glyph);
      const clearTreeQuery = () => { setTreeQuery(""); setMatchCursor(0); };
      const treePane = React.createElement(
        "div", { className: "harm-inspColTop" },
        React.createElement("div", { className: "harm-inspTitle" }, "UI 树",
          React.createElement("span", { className: "harm-inspCount" },
            treeSearch
              ? treeSearch.count + " 命中 / " + windowNodes.length + " 个节点"
              : shownTree.length + " / " + windowNodes.length + " 个节点" + (compCount ? " · " + compCount + " 个组件" : "")),
          React.createElement("button", {
            type: "button",
            className: "harm-btn" + (onlyComponents ? " harm-btnOn" : ""),
            style: { height: "22px", padding: "0 8px", fontSize: "11px" },
            disabled: !windowNodes.length,
            title: "只显示自定义组件（@Component struct 实例）",
            onClick: () => setOnlyComponents((v) => !v),
          }, onlyComponents ? "✓ 仅组件" : "仅组件"),
          React.createElement("button", { type: "button", className: "harm-btn", style: { height: "22px", padding: "0 8px", fontSize: "11px" }, disabled: !windowNodes.length, onClick: collapsed.size ? expandAll : collapseAll },
            collapsed.size ? "展开全部" : "折叠全部")),
        // 搜索行：Enter/↓ 下一个、Shift+Enter/↑ 上一个、Esc 清空。
        React.createElement(
          "div", { className: "harm-treeSearch" },
          React.createElement("input", {
            className: "harm-propsSearchInput",
            value: treeQuery,
            placeholder: "搜索组件名 / id / 类型 / 文本；#数字＝accessibilityId",
            spellCheck: false, autoComplete: "off",
            "aria-label": "搜索 UI 树",
            onChange: (e) => { setTreeQuery(e.target.value); setMatchCursor(0); },
            onKeyDown: (e) => {
              if (e.key === "Escape") { e.preventDefault(); clearTreeQuery(); return; }
              if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp") {
                if (!treeSearch || !treeSearch.count) return;
                e.preventDefault();
                moveMatch(e.key === "ArrowUp" || (e.shiftKey && e.key === "Enter") ? -1 : 1);
              }
            },
          }),
          treeSearch
            ? (treeSearch.count
                ? React.createElement("span", { className: "harm-propsSearchCount" }, (matchCur + 1) + "/" + treeSearch.count)
                : React.createElement("span", { className: "harm-propsSearchCount" }, "0 命中"))
            : null,
          navBtn(-1, "‹", "上一个（Shift+Enter / ↑）"),
          navBtn(1, "›", "下一个（Enter / ↓）"),
          treeQuery
            ? React.createElement("button", {
                type: "button", className: "harm-btn",
                style: { height: "22px", padding: "0 8px", fontSize: "11px" },
                onClick: clearTreeQuery,
              }, "清除")
            : null,
        ),
        !windowNodes.length
          ? React.createElement("div", { className: "harm-propsEmpty" }, busy ? "正在抓取…" : "点「Dump UI」获取节点树")
          : (treeSearch && !treeSearch.count)
            ? React.createElement("div", { className: "harm-propsEmpty" }, "没有匹配「" + treeSearch.raw + "」的节点")
            : React.createElement("div", { className: "harm-tree2", ref: treeRef }, treeRows),
      );

      // ---- 右下：属性（全部字段 + 搜索）+ 盒子模型 ----
      let propsPane;
      if (selNode) {
        const vb = selNode.bounds || {};                                  // 可见矩形
        const ob = (selNode.origBounds || selNode.bounds) || {};         // 真实矩形
        // Three groups so nothing from the dump is silently dropped:
        //   概览  — the fields we model explicitly
        //   设备原始属性 — every attribute the device reported, verbatim
        //   布局矩形 — both rects side by side
        const overview = [];
        if (selNode.componentName) overview.push(["自定义组件", selNode.componentName + "（渲染为 " + (selNode.className || "?") + "）"]);
        else if (selNode.ownerComponent) overview.push(["所属自定义组件", selNode.ownerComponent + "（内部节点）"]);
        overview.push(["类型 type", selNode.className || ""]);
        // `id` is the developer-assigned `.id('…')` — the same string the tree
        // renders as `#id`. accessibilityId is a different, always-numeric id.
        overview.push(["id", selNode.devId || "（未设置）"]);
        overview.push(["accessibilityId", selNode.accessibilityId || "—"]);
        overview.push(["树序号", String(selNode.index)]);
        if (selNode.text) overview.push(["text", selNode.text]);
        if (selNode.originalText && selNode.originalText !== selNode.text) overview.push(["originalText", selNode.originalText]);
        overview.push(["visible", yn(selNode.visible)]);
        overview.push(["enabled", yn(selNode.enabled)]);
        overview.push(["clickable", yn(selNode.clickable)]);
        overview.push(["longClickable", yn(selNode.longClickable)]);
        overview.push(["scrollable", yn(selNode.scrollable)]);
        overview.push(["focused", yn(selNode.focused)]);
        overview.push(["selected", yn(selNode.selected)]);
        overview.push(["checked", yn(selNode.checked)]);
        overview.push(["checkable", yn(selNode.checkable)]);
        overview.push(["clip", yn(selNode.clipped)]);
        overview.push(["opacity", String(selNode.opacity)]);
        overview.push(["zIndex", String(selNode.zIndex)]);
        if (selNode.hitTestBehavior) overview.push(["hitTestBehavior", selNode.hitTestBehavior]);
        overview.push(["windowId", String(selNode.windowId)]);
        if (selNode.bundleName) overview.push(["bundleName", selNode.bundleName]);
        if (selNode.abilityName) overview.push(["abilityName", selNode.abilityName]);
        if (selNode.pagePath) overview.push(["pagePath", selNode.pagePath]);

        const rectRows = [
          ["origBounds（真实）", selNode.origBoundsStr || selNode.boundsStr || ""],
          ["bounds（可见）", selNode.boundsStr || ""],
          ["真实位置 / 尺寸", ob.left + "," + ob.top + "  ·  " + ob.width + " × " + ob.height],
          ["可见位置 / 尺寸", vb.left + "," + vb.top + "  ·  " + vb.width + " × " + vb.height],
        ];

        // Every device-reported attribute, verbatim — including ones we model
        // explicitly, so the pane is a complete view of what the device said.
        const rawRows = Object.entries(selNode.rawAttrs || {}).map(([k, v]) => [k, v === "" ? "—" : v]);
        for (const [k, v] of Object.entries(selNode.attrs || {})) {
          if (!rawRows.some((r) => r[0] === k)) rawRows.push([k, v]);
        }

        const q = propsQuery.trim().toLowerCase();
        const match = (k, v) => !q || String(k).toLowerCase().includes(q) || String(v).toLowerCase().includes(q);
        const allRows = overview.concat(rectRows, rawRows);
        const shown = allRows.filter(([k, v]) => match(k, v));
        const highlight = (text) => {
          const s = String(text);
          if (!q) return s;
          const i = s.toLowerCase().indexOf(q);
          if (i < 0) return s;
          return React.createElement(React.Fragment, null,
            s.slice(0, i),
            React.createElement("mark", { key: "m" }, s.slice(i, i + q.length)),
            s.slice(i + q.length));
        };
        const table = React.createElement(
          "div", { className: "harm-propsTable" },
          shown.flatMap(([k, v], i) => [
            React.createElement("span", { key: "k" + i, className: "harm-propsKey" }, highlight(k)),
            React.createElement("span", { key: "v" + i, className: "harm-propsVal" }, highlight(v)),
          ]),
        );
        propsPane = React.createElement(
          "div", { className: "harm-inspColBot" },
          React.createElement("div", { className: "harm-inspTitle" }, "节点属性",
            React.createElement("span", { className: "harm-inspCount" },
              q ? shown.length + " / " + allRows.length : allRows.length + " 项")),
          React.createElement(
            "div", { className: "harm-props" },
            React.createElement(
              "div", { className: "harm-propsSearch" },
              React.createElement("input", {
                className: "harm-propsSearchInput", value: propsQuery,
                placeholder: "搜索属性名或值（如 bounds、opacity、tv_stock）",
                spellCheck: false, autoComplete: "off",
                onChange: (e) => setPropsQuery(e.target.value),
              }),
              propsQuery
                ? React.createElement("button", { type: "button", className: "harm-btn", style: { height: "24px", padding: "0 8px", fontSize: "11px" }, onClick: () => setPropsQuery("") }, "清除")
                : null,
            ),
            React.createElement("div", { className: "harm-propsHead" },
              // 与 UI 树同一取值：`#` + accessibilityId（设备无障碍 id，每节点唯一）。
              // 曾经这里用 `index`（扁平数组下标）而树用 accessibilityId，两个 `#数字`
              // 对不上——同一个节点必须在两处显示同一个数。
              "#" + (selNode.accessibilityId || selNode.devId || selNode.index) + " " + (selNode.componentName || selNode.className || "Node")),
            React.createElement(HarmonyBoxModel, { node: selNode }),
            q && shown.length === 0
              ? React.createElement("div", { className: "harm-propsEmpty" }, "没有匹配「" + propsQuery + "」的属性")
              : table,
          ),
        );
      } else {
        propsPane = React.createElement(
          "div", { className: "harm-inspColBot" },
          React.createElement("div", { className: "harm-inspTitle" }, "节点属性"),
          React.createElement("div", { className: "harm-props" },
            React.createElement("div", { className: "harm-propsEmpty" }, "在左侧截图或右上 UI 树中选择一个节点，查看属性与盒子模型")),
        );
      }

      // ---- 操作区 ----
      const ops = React.createElement(
        "div", { className: "harm-ops" },
        React.createElement(
          "div", { className: "harm-opsRow" },
          React.createElement("span", { className: "harm-opsLabel" }, "Tap"),
          React.createElement("button", { className: "harm-btn", disabled: busy || !selNode, onClick: doTap }, "点击选中节点"),
        ),
        React.createElement(
          "div", { className: "harm-opsRow" },
          React.createElement("span", { className: "harm-opsLabel" }, "Swipe"),
          ["x1", "y1", "x2", "y2", "speed"].map((k) =>
            React.createElement("input", {
              key: k, className: "harm-input", value: swipe[k], placeholder: k,
              onChange: (e) => setSwipe({ ...swipe, [k]: e.target.value }),
            })),
          React.createElement("button", { className: "harm-btn", disabled: busy, onClick: doSwipe }, "执行"),
        ),
        React.createElement(
          "div", { className: "harm-opsRow" },
          React.createElement("span", { className: "harm-opsLabel" }, "Text"),
          React.createElement("input", { className: "harm-input", style: { maxWidth: "240px" }, value: textInput, placeholder: "输入文本", onChange: (e) => setTextInput(e.target.value) }),
          React.createElement("button", { className: "harm-btn", disabled: busy, onClick: doText }, "输入"),
        ),
      );

      // ---- 窗口选择器 ----
      // 窗口选项来自 `ui window list`（有名字 + focused 标记）。**不提供「全部窗口」**
      // —— 全量渲染数量太多会卡顿，必须固定选中一个窗口（默认前台）。
      const windowOptions = windows.map((w) => ({
        id: w.id,
        label: (w.name || "窗口 " + w.id) + (w.focused ? "（前台）" : ""),
        focused: !!w.focused,
      }));
      // 树源切换：DevEco 调试源（ark socket，带盒模型声明值与组件名；需 debug
      // 应用且 IDE Inspector 面板未占用）/ 无障碍树（uitest，适合已发布应用）。
      // 切换即重抓。（hidumper 通路已废弃删除。）
      const treeSourceSelect = React.createElement(
        "label", { className: "harm-winSel", title: "DevEco 调试源＝应用侧 ark 调试 socket（唯一带 padding/margin/border 声明值与组件名，需 debug 包 + aa attach，且 DevEco Studio 的 Inspector 面板开着时会占用唯一连接）；无障碍树＝uitest（适合已发布应用，属性最全）" },
        React.createElement("span", { className: "harm-winSelLabel" }, "树源"),
        React.createElement(
          "select",
          {
            className: "harm-winSelSelect", value: treeSource, disabled: busy,
            onChange: (e) => { const v = e.target.value; setTreeSource(v); doDump(windowId, v); },
          },
          React.createElement("option", { value: "deveco" }, "DevEco 调试源（盒模型+组件名）"),
          React.createElement("option", { value: "uitest" }, "无障碍树（uitest · 已发布）"),
        ),
      );
      const windowSelect = React.createElement(
        "label", { className: "harm-winSel", title: treeSource === "deveco" ? "DevEco 调试源按应用抓取，不区分窗口" : undefined },
        React.createElement("span", { className: "harm-winSelLabel" }, "窗口"),
        React.createElement(
          "select",
          {
            className: "harm-winSelSelect", value: windowId, disabled: busy || treeSource === "deveco",
            onChange: (e) => { const v = e.target.value; setWindowId(v); doDump(v, treeSource); },
          },
          windowOptions.map((o) =>
            React.createElement("option", { value: String(o.id), key: o.id }, o.label)),
        ),
      );

      return React.createElement(
        "div", { className: "harm-page harm-pane" },
        React.createElement(
          "div", { className: "harm-head" },
          React.createElement("h3", { className: "harm-head-title" }, "ArkUI Inspector"),
          React.createElement("span", { className: "harm-badge " + badge.cls }, badge.label),
        ),
        React.createElement(
          "div", { className: "harm-row" },
          React.createElement(DevicePicker, { devices, device, setDevice, refresh: refreshDevices, busy, error: deviceError }),
          treeSourceSelect,
          windowSelect,
          React.createElement("button", { className: "harm-btn", disabled: busy, onClick: () => doDump(windowId, treeSource) }, busy ? "抓取中…" : "Dump UI"),
          React.createElement("button", { className: "harm-btn", disabled: busy, onClick: doScreenshot }, "截图"),
        ),
        React.createElement(
          "div", { className: "harm-insp" },
          React.createElement(
            "div", { className: "harm-inspCol" },
            // 操作提示并入标题行（右侧小字）：放在截图下方会吃掉可用高度，
            // 截图就展示不完整。
            React.createElement("div", { className: "harm-inspTitle" },
              "设备截图",
              shot ? React.createElement("span", { className: "harm-inspHint" }, "点击截图可选中对应节点（蓝框）") : null,
            ),
            shotPane,
          ),
          React.createElement(
            "div", { className: "harm-inspCol" },
            treePane,
            propsPane,
          ),
        ),
        ops,
        errorMsg ? React.createElement("div", { className: "harm-error" }, errorMsg) : null,
      );
    }

    // ---- settings sections（设置页分区 + 设备管理） --------------------------
    /** Section header: small title + hairline rule. */
    function HarmonySectionHeader(props) {
      return React.createElement(
        "div", { className: "harm-secHead" },
        React.createElement("span", { className: "harm-secTitle" }, props.title),
        React.createElement("div", { className: "harm-secRule" }),
      );
    }

    /** hdc 的 TCP 目标以 `ip:port` 形式出现在设备列表里（USB 是串号）。 */
    function isNetworkSerial(serial) {
      return /^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(String(serial || "").trim());
    }

    /**
     * Settings-page device management card: live device list (devecocli device
     * list) with per-row disconnect for network (ip:port) targets, plus the IP
     * connect form (`hdc tconn`). Connect/disconnect refresh the list.
     */
    function HarmonyDevicesCard() {
      const [devices, setDevices] = React.useState([]);
      const [loading, setLoading] = React.useState(false);
      const [busyKey, setBusyKey] = React.useState("");
      const [notice, setNotice] = React.useState(null); // { ok, text }
      const [ip, setIp] = React.useState("");
      const [port, setPort] = React.useState("");

      const refresh = React.useCallback(async () => {
        if (!remote) return;
        setLoading(true);
        try {
          const out = unwrap(await remote.deviceList());
          if (out.ok) {
            setDevices(Array.isArray(out.value && out.value.devices) ? out.value.devices : []);
          } else {
            setNotice({ ok: false, text: (out.error && (out.error.message || out.error.code)) || "获取设备列表失败" });
          }
        } catch (e) {
          setNotice({ ok: false, text: e instanceof Error ? e.message : String(e) });
        } finally {
          setLoading(false);
        }
      }, []);

      React.useEffect(() => { refresh(); }, [refresh]);

      const disconnect = async (serial) => {
        const m = /^(\d{1,3}(?:\.\d{1,3}){3}):(\d+)$/.exec(serial.trim());
        if (!m) return;
        setBusyKey(serial); setNotice(null);
        try {
          const out = unwrap(await remote.deviceDisconnectIp({ ip: m[1], port: Number(m[2]) }));
          if (out.ok) {
            setNotice({ ok: true, text: "已断开 " + ((out.value && out.value.address) || serial) });
          } else {
            setNotice({ ok: false, text: (out.error && (out.error.message || out.error.code)) || "断开失败" });
          }
          await refresh();
        } catch (e) {
          setNotice({ ok: false, text: e instanceof Error ? e.message : String(e) });
        } finally {
          setBusyKey("");
        }
      };

      const connect = async () => {
        const ipTrim = ip.trim();
        if (!ipTrim) { setNotice({ ok: false, text: "请输入设备 IP 地址" }); return; }
        const portText = port.trim();
        // HarmonyOS hdc 无默认端口 —— 端口必填，须与设备开启的调试端口一致。
        if (!portText) { setNotice({ ok: false, text: "请输入端口号（设备开启调试时使用的端口）" }); return; }
        const portNum = Number(portText);
        if (!Number.isFinite(portNum) || portNum <= 0 || portNum > 65535 || Math.floor(portNum) !== portNum) {
          setNotice({ ok: false, text: "端口必须是 1–65535 的整数" });
          return;
        }
        setBusyKey("__connect__"); setNotice(null);
        try {
          const out = unwrap(await remote.deviceConnectIp({ ip: ipTrim, port: portNum }));
          if (out.ok) {
            setNotice({ ok: true, text: "已连接 " + ((out.value && out.value.address) || ipTrim) });
            setIp(""); setPort("");
          } else {
            setNotice({ ok: false, text: (out.error && (out.error.message || out.error.code)) || "连接失败" });
          }
          await refresh();
        } catch (e) {
          setNotice({ ok: false, text: e instanceof Error ? e.message : String(e) });
        } finally {
          setBusyKey("");
        }
      };

      const rows = devices.map((d, i) => {
        const net = isNetworkSerial(d.serial);
        return React.createElement(
          "div", { key: d.serial || i, className: "harm-devRow" },
          React.createElement("span", { className: "harm-devType" + (net ? " harm-devTypeNet" : "") }, net ? "网络" : "USB"),
          React.createElement("span", { className: "harm-devSerial", title: d.serial }, d.serial),
          d.name && d.name !== d.serial ? React.createElement("span", { className: "harm-devName" }, d.name) : null,
          net ? React.createElement("button", {
            type: "button", className: "harm-devDiscard", disabled: busyKey === d.serial,
            onClick: () => disconnect(d.serial),
          }, busyKey === d.serial ? "断开中…" : "断开") : null,
        );
      });

      const busy = busyKey !== "";

      return React.createElement(
        "div", { className: "harm-fieldRow" },
        React.createElement(
          "div", { className: "harm-fieldHead" },
          React.createElement("label", { className: "harm-fieldLabel" }, "设备列表"),
          loading ? React.createElement("span", { className: "harm-fieldHint" }, "获取中…") : null,
          React.createElement("button", { type: "button", className: "harm-btn", disabled: busy, onClick: refresh }, "刷新"),
        ),
        rows.length > 0
          ? React.createElement("div", { className: "harm-devList" }, rows)
          : React.createElement("p", { className: "harm-fieldHint" }, "未发现设备。USB 连接后点「刷新」；或用下方 IP 连接。"),
        React.createElement(
          "div", { className: "harm-fieldHead", style: { marginTop: "4px" } },
          React.createElement("label", { className: "harm-fieldLabel" }, "IP 网络连接（hdc tconn）"),
        ),
        React.createElement(
          "div", { className: "harm-ipRow" },
          React.createElement("input", {
            className: "harm-fieldInput", placeholder: "设备 IP，如 192.168.0.100",
            value: ip, disabled: busy, spellCheck: false, autoComplete: "off",
            onChange: (e) => setIp(e.target.value),
          }),
          React.createElement("input", {
            className: "harm-fieldInput harm-ipPort", placeholder: "端口（必填）",
            value: port, disabled: busy, spellCheck: false, autoComplete: "off", inputMode: "numeric",
            onChange: (e) => setPort(e.target.value),
          }),
          React.createElement("button", {
            type: "button", className: "harm-cardSave", disabled: busy, onClick: connect,
          }, busyKey === "__connect__" ? "连接中…" : "连接"),
        ),
        React.createElement("p", { className: "harm-fieldHint" },
          "通过局域网 TCP 连接设备。需先在设备「设置 → 开发者选项」中开启调试，再填写设备的 IP 和端口（hdc 无默认端口，须与设备上的一致）；连接成功后上方列表会出现 ip:port 目标，可直接「断开」。"),
        notice ? React.createElement("p", { className: notice.ok ? "harm-ipOk" : "harm-cardError" }, notice.text) : null,
      );
    }

    // ---- settings navigation icon -----------------------------------------
    // DSH 0.2.2-rc.1 added the `settings.section.icon` slot: a plugin
    // registers an icon component under the SAME id as its `settings.section`
    // contribution and the shell renders it inside its own `span.navIcon`
    // wrapper instead of the generic settings gear. The shell owns the button,
    // the label and the decorative wrapper — the component only draws the
    // glyph.
    //
    // Markup mirrors dsh-client-ui-primitives' outline icons (16×16 viewBox,
    // `fill:none`, `stroke:currentColor`, medium stroke width 1.3) so the
    // smartphone inherits the nav row's hover/active color for free and sits
    // at the same visual weight as the built-in account/models/plugins glyphs.
    function HarmonySettingsNavIcon(props) {
      const size = props && typeof props.size === "number" && props.size > 0 ? props.size : 16;
      return React.createElement(
        "svg",
        {
          width: size,
          height: size,
          viewBox: "0 0 16 16",
          fill: "none",
          xmlns: "http://www.w3.org/2000/svg",
          "aria-hidden": "true",
          stroke: "currentColor",
          strokeWidth: 1.3,
          strokeLinecap: "round",
          strokeLinejoin: "round",
        },
        React.createElement("rect", { x: 3.5, y: 1.5, width: 9, height: 13, rx: 1.5 }),
        React.createElement("path", { d: "M8 12h.01" }),
      );
    }

    function HarmonySettingsPage(props) {
      const [resolved, setResolved] = React.useState(null);
      const [discovery, setDiscovery] = React.useState(null);
      // Saved values (mirrored from the Host config) and staged drafts.
      const [savedStudio, setSavedStudio] = React.useState("");
      const [savedClt, setSavedClt] = React.useState("");
      const [studioDraft, setStudioDraft] = React.useState("");
      const [cltDraft, setCltDraft] = React.useState("");
      const [busy, setBusy] = React.useState(false);
      const [errorMsg, setErrorMsg] = React.useState("");

      // Single source of truth: the Host config.json via the harmonyDevEco
      // Remote. `getConfig` returns `{ config, resolved, discovery }`.
      const loadToolchainState = React.useCallback(async () => {
        if (!remote) return;
        try {
          const r = await remote.getConfig();
          const out = unwrap(r);
          if (out.ok && out.value) {
            const cfg = out.value.config || {};
            const s = typeof cfg.studioPath === "string" ? cfg.studioPath : "";
            const c = typeof cfg.cltPath === "string" ? cfg.cltPath : "";
            setSavedStudio(s);
            setSavedClt(c);
            setStudioDraft(s);
            setCltDraft(c);
            setResolved(out.value.resolved || null);
            setDiscovery(out.value.discovery || null);
          }
        } catch (e) { /* */ }
      }, []);

      React.useEffect(() => { loadToolchainState(); }, [loadToolchainState]);

      const dirty = studioDraft !== savedStudio || cltDraft !== savedClt;

      const discard = () => {
        setStudioDraft(savedStudio);
        setCltDraft(savedClt);
        setErrorMsg("");
      };

      // Single save point: CLT wins over Studio; an empty draft clears its
      // field; the Host enforces the mutual exclusion on every write.
      const save = async () => {
        if (!remote) return;
        setBusy(true); setErrorMsg("");
        try {
          const c = cltDraft.trim();
          const s = studioDraft.trim();
          let out;
          if (c) {
            // Host mutex: writing CLT clears studioPath.
            out = unwrap(await remote.setCltPath({ path: c }));
          } else if (s) {
            // Host mutex: writing Studio clears cltPath.
            out = unwrap(await remote.setStudioPath({ path: s }));
          } else {
            // Both drafts empty → clear both fields.
            out = unwrap(await remote.setStudioPath({ path: "" }));
            if (out.ok) out = unwrap(await remote.setCltPath({ path: "" }));
          }
          if (!out || !out.ok) {
            setErrorMsg((out && out.error && (out.error.message || out.error.code)) || "保存失败");
            return;
          }
          await loadToolchainState();
        } catch (e) {
          setErrorMsg(e instanceof Error ? e.message : String(e));
        } finally {
          setBusy(false);
        }
      };

      const rescan = async () => {
        if (!remote) return;
        setBusy(true); setErrorMsg("");
        try {
          const r = await remote.rescan();
          const out = unwrap(r);
          if (!out.ok) { setErrorMsg((out.error && (out.error.message || out.error.code)) || "扫描失败"); return; }
          setDiscovery(out.value.discovery || null);
        } catch (e) { setErrorMsg(e instanceof Error ? e.message : String(e)); }
        finally { setBusy(false); }
      };

      const badge = toolchainBadgeFor(resolved);

      const studios = discovery && Array.isArray(discovery.studios) ? discovery.studios : [];
      const clts = discovery && Array.isArray(discovery.clts) ? discovery.clts : [];

      // Linux 没有 DevEco Studio（官方 CLI 在 Linux 上直接报 not available），
      // 占位文案按平台给，不再恒贴 Windows 路径
      const isLinux = discovery && discovery.platform === "linux";
      const studioPlaceholder = isLinux
        ? "（Linux 无 DevEco Studio，请配置下方 CLT 路径）"
        : "C:\\Program Files\\Huawei\\DevEco Studio";
      const cltPlaceholder = isLinux
        ? "/opt/huawei/command-line-tools"
        : "C:\\Program Files\\Huawei\\Command Line Tools\\26.0.0";

      const studioField = React.createElement(
        "div", { className: "harm-fieldRow" },
        React.createElement("div", { className: "harm-fieldHead" },
          React.createElement("label", { className: "harm-fieldLabel" }, "DevEco Studio 路径"),
        ),
        React.createElement("input", {
          className: "harm-fieldInput", type: "text", value: studioDraft,
          placeholder: studioPlaceholder,
          onChange: (e) => setStudioDraft(e.target.value),
        }),
        studios.length > 0
          ? React.createElement("div", { className: "harm-discovery" },
              studios.map((s, i) =>
                React.createElement("button", {
                  key: i, type: "button", className: "harm-discoveryItem",
                  title: s.path, disabled: busy,
                  onClick: () => setStudioDraft(s.path),
                }, s.path),
              ),
            )
          : React.createElement("p", { className: "harm-fieldHint" }, "暂无自发现结果；可手动填写，或点下方「重新扫描」。"),
      );

      const cltField = React.createElement(
        "div", { className: "harm-fieldRow" },
        React.createElement("div", { className: "harm-fieldHead" },
          React.createElement("label", { className: "harm-fieldLabel" }, "HarmonyOS Command Line Tools（≥ 26.0.0）"),
        ),
        React.createElement("input", {
          className: "harm-fieldInput", type: "text", value: cltDraft,
          placeholder: cltPlaceholder,
          onChange: (e) => setCltDraft(e.target.value),
        }),
        clts.length > 0
          ? React.createElement("div", { className: "harm-discovery" },
              clts.map((c, i) =>
                React.createElement("button", {
                  key: i, type: "button", className: "harm-discoveryItem",
                  title: c.path, disabled: busy,
                  onClick: () => setCltDraft(c.path),
                }, c.path + "  ·  " + c.version),
              ),
            )
          : React.createElement("p", { className: "harm-fieldHint" }, "暂无自发现结果；可手动填写，或点下方「重新扫描」。"),
      );

      return React.createElement(
        "div", { className: "harm-page" },
        React.createElement(
          "div", { className: "harm-head" },
          React.createElement("h2", { className: "harm-head-title" }, "HarmonyOS Suite"),
          React.createElement("span", {
            className: "harm-cardBadge " + badge.cls,
            title: badge.title,
          }, badge.label),
        ),
        React.createElement(HarmonySectionHeader, { title: "工具链" }),
        React.createElement("p", { className: "harm-cardDescription" },
          "DevEco Studio / Command Line Tools 路径、三平台自发现与互斥规则"),
        React.createElement(
          "p", { className: "harm-cardNote" },
          "两者互斥：保存 CLT 会清空 Studio，反之亦然；同时配置时优先 CLT（最低 26.0.0）。devecocli 是独立 npm 包（@deveco/deveco-cli），不随 Studio / CLT 安装——PATH 中存在时优先使用并忽略以下路径；未安装时设备 / 日志 / 截图 / 操作会自动降级到 SDK 自带的 hdc。",
        ),
        studioField,
        cltField,
        React.createElement(
          "div", { className: "harm-cardActions" },
          React.createElement("button", { type: "button", className: "harm-btn", disabled: busy, onClick: rescan }, "重新扫描"),
          React.createElement("span", { style: { flex: 1 } }),
          dirty ? React.createElement("span", { className: "harm-cardPending" }, "未保存") : null,
          errorMsg ? React.createElement("span", { className: "harm-cardError" }, errorMsg) : null,
          React.createElement("button", { type: "button", className: "harm-cardDiscard", disabled: !dirty || busy, onClick: discard }, "放弃"),
          React.createElement("button", { type: "button", className: "harm-cardSave", disabled: (!dirty && !busy) || busy, onClick: save }, busy ? "保存中…" : "保存"),
        ),
        React.createElement(HarmonySectionHeader, { title: "设备管理" }),
        React.createElement(HarmonyDevicesCard, null),
      );
    }

    // ---- guide artworks ----------------------------------------------------
    // Built-in guide entries (terminal/files/…) use flat, chunky, brand-color
    // artwork glyphs (36×36 viewBox, fill-based, ~3.5 stroke). Plain
    // currentColor Lucide strokes look washed out next to them, so our entries
    // follow the same visual language and the same #679EFE/#658EFF/#4561EE +
    // #A797FC/#A23AE7 palette as dsh-client-ui-primitives' PluginArtwork*.
    /** HiLog tab artwork: three log rows (dot + line) in descending blues. */
    function HarmonyLogArtwork(props) {
      const size = props.size || 36;
      return React.createElement(
        "svg",
        { width: size, height: size, viewBox: "0 0 36 36", fill: "none", xmlns: "http://www.w3.org/2000/svg" },
        React.createElement("circle", { cx: 8.5, cy: 11, r: 2.6, fill: "#679EFE" }),
        React.createElement("path", { d: "M15 11H28", stroke: "#679EFE", strokeWidth: 3.4, strokeLinecap: "round" }),
        React.createElement("circle", { cx: 8.5, cy: 18, r: 2.6, fill: "#658EFF" }),
        React.createElement("path", { d: "M15 18H28", stroke: "#658EFF", strokeWidth: 3.4, strokeLinecap: "round" }),
        React.createElement("circle", { cx: 8.5, cy: 25, r: 2.6, fill: "#4561EE" }),
        React.createElement("path", { d: "M15 25H23.5", stroke: "#4561EE", strokeWidth: 3.4, strokeLinecap: "round" }),
      );
    }

    /** ArkUI tab artwork: UI containment tree (one root, two children). */
    function HarmonyTreeArtwork(props) {
      const size = props.size || 36;
      return React.createElement(
        "svg",
        { width: size, height: size, viewBox: "0 0 36 36", fill: "none", xmlns: "http://www.w3.org/2000/svg" },
        React.createElement("path", {
          d: "M18 13.5v3.5M18 17H11v3.5M18 17h7v3.5",
          stroke: "#A797FC", strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round",
        }),
        React.createElement("rect", { x: 12.5, y: 6.5, width: 11, height: 7, rx: 2, fill: "#A23AE7" }),
        React.createElement("rect", { x: 5.5, y: 22.5, width: 11, height: 7, rx: 2, fill: "#A797FC" }),
        React.createElement("rect", { x: 19.5, y: 22.5, width: 11, height: 7, rx: 2, fill: "#658EFF" }),
      );
    }

    // ---- apply() ----------------------------------------------------------
    // Official right-sidebar tab ids (tab definition id == body slot key).
    const TAB_HILOG_ID = "dsh-deveco:hilog";
    const TAB_ARKUI_ID = "dsh-deveco:arkui";
    const VIEWER_ARKTS_ID = "dsh-deveco:arkts";

    async function apply(ctx) {
      // Mount the harmonyDevEco namespace before anything touches it.
      // The browser-side `ctx.remote.harmonyDevEco` is a Proxy namespace created
      // by $mount; reading the same key on the bundle's own ctx via ctx.get()
      // resolves the namespace object.
      await ctx.remote.$mount(CLIENT_REMOTE);
      // Bind the services into the FACTORY-scope variables declared above (the
      // components are defined at factory scope for stable React identity, so
      // a closure declared inside apply() would never be visible to them).
      // DSH 0.4 registers namespace services as `remote:<ns>`, 0.3 as
      // `remote.<ns>` (and does not normalize): try the colon key first.
      remote = ctx.get("remote:harmonyDevEco") || ctx.get("remote.harmonyDevEco");
      // The official workspace-files Remote (mounted asynchronously by
      // dsh-api-remotes) pages UTF-8 content for the .ets viewer. Capture the
      // ctx and resolve the namespace LAZILY at read time (workspaceFilesRemote)
      // — a one-shot ctx.get() here races the official $mount and caches null.
      clientCtx = ctx;
      // 挂起等待官方命名空间（blessed 机制：服务出现时回调；未出现则不阻塞）。
      try {
        if (typeof ctx.inject === "function") {
          ctx.inject(["remote.workspaceFiles"], (injected) => {
            try {
              const ns = injected.get
                ? (injected.get("remote:workspaceFiles") || injected.get("remote.workspaceFiles"))
                : null;
              if (ns) parkedWorkspaceFiles = ns;
            } catch (e) { /* 读取时再兜底 */ }
          });
        }
      } catch (e) { /* 读取时懒解析兜底 */ }

      const styleTag = document.createElement("style");
      styleTag.textContent = CSS;
      document.head.appendChild(styleTag);
      ctx.effect(() => () => styleTag.remove());

      // ---- Official right sidebar (DSH 0.2.0 sidebarRightTabs) -------------
      // Two-stage registration, mirroring the proven pattern:
      //   stage 1 — `tabs.register({id, kind, ...})` declares the tab type;
      //   stage 2 — a keyed `sidebar.right.pane.tab` slot binds the body
      //             component to that id. A slot registration can fail after
      //             the type registration succeeded (context disposal races),
      //             so disposers are collected as handed out and the partial
      //             set is rolled back on error.
      const seat = ctx.inject(["sidebarRightTabs"], (injected) => {
        const tabs = injected.get("sidebarRightTabs");
        if (tabs === undefined) return undefined;
        const disposers = [];
        const registerBodySlot = (id, component) => {
          disposers.push(ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({
            name: "sidebar.right.pane.tab",
            key: id,
            inject: (sessionId) => ({ sessionId: sessionId }),
          }, component)));
        };
        try {
          disposers.push(tabs.register({
            id: TAB_HILOG_ID,
            kind: "harmony-hilog",
            priority: "extension",
            title: () => "HiLog 检查器",
            guide: [{
              id: "harmony-hilog",
              order: 50,
              title: () => "HiLog 检查器",
              description: () => "HarmonyOS 设备实时日志流（hdc hilog -f），支持级别 / 包名 / 关键词过滤。",
              icon: (p) => React.createElement(HarmonyLogArtwork, { size: (p && p.size) || 36 }),
            }],
          }));
          registerBodySlot(TAB_HILOG_ID, HarmonyHiLogTab);

          disposers.push(tabs.register({
            id: TAB_ARKUI_ID,
            kind: "harmony-arkui",
            priority: "extension",
            title: () => "ArkUI Inspector",
            guide: [{
              id: "harmony-arkui",
              order: 51,
              title: () => "ArkUI Inspector",
              description: () => "UI 树 dump（点节点自动填充 tap 坐标）、截图、Tap / Swipe / 文本输入。",
              icon: (p) => React.createElement(HarmonyTreeArtwork, { size: (p && p.size) || 36 }),
            }],
          }));
          registerBodySlot(TAB_ARKUI_ID, HarmonyArkUITab);

          // .ets file viewer: one tab per file, preferred over the built-in
          // text editor by the extension priority band.
          disposers.push(tabs.register({
            id: VIEWER_ARKTS_ID,
            kind: "arkts-source",
            multiple: true,
            patterns: ["dsh-resource://file/**"],
            canOpen: (address) => {
              const file = parseFileAddress(address);
              return file !== undefined && /\.ets$/i.test(file.path);
            },
            priority: "extension",
            title: (address) => fileTitleOf(address),
          }));
          registerBodySlot(VIEWER_ARKTS_ID, ArkTSViewerTab);
        } catch (error) {
          for (let i = disposers.length - 1; i >= 0; i--) {
            try { disposers[i](); } catch (e) { /* best effort rollback */ }
          }
          throw error;
        }
        return () => {
          for (let i = disposers.length - 1; i >= 0; i--) {
            try { disposers[i](); } catch (e) { /* best effort dispose */ }
          }
        };
      });
      ctx.effect(() => seat);

      // Settings page (DSH 0.2.0 `settings.section`, list scope root): an own
      // entry in the settings navigation labeled "HarmonyOS Suite".
      ctx.slots.inject("settings.section", () => ctx.slots.register({
        name: "settings.section",
        id: "harmony-deveco",
        order: 40,
        label: () => SETTINGS_LABEL,
      }, HarmonySettingsPage));

      // Settings navigation icon (DSH 0.2.2-rc.1 `settings.section.icon`).
      // The registration id MUST equal the section id above: the shell filters
      // the icon ledger by the section id it is rendering, and falls back to
      // the generic gear only when no icon is registered for that id. (Only
      // `id` matters here — the shell ignores an icon's label and order.)
      //
      // On DSH releases without this slot the injection simply never fires
      // (the slot is declared by the settings shell, which older releases do
      // not declare) — the shell keeps its default gear. No error, and no
      // second icon: the old CSS/DOM patch that hid the gear is gone, because
      // the gear now lives inside `span.navIcon` and would have been drawn
      // next to our own glyph.
      ctx.slots.inject("settings.section.icon", () => ctx.slots.register({
        name: "settings.section.icon",
        id: "harmony-deveco",
        label: () => SETTINGS_LABEL,
      }, HarmonySettingsNavIcon));
    }

    exports.apply = apply;
    exports.inject = ["slots", "remote"];
    return module.exports;
  },
});
