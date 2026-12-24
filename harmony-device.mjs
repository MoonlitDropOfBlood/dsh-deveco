/**
 * harmony-device.mjs — zero-dep Node ESM.
 *
 * Wraps the `devecocli` CLI used by the HarmonyOS toolchain, provides parsers
 * for HiLog line output and ArkUI layout JSON dumps, and owns the **hdc
 * fallback channel** (`buildHdc*` / `parseHdcTargets` /
 * `parseWindowManagerDump`) used when devecocli is not installed.
 *
 * Design notes
 * - Zero dependencies. Only `node:child_process` (spawn), `node:fs`
 *   (existsSync) and `node:path` (join) are used.
 * - The `resolved` object passed around describes which CLI source the user has
 *   configured. The shape is:
 *     { source: 'devecocli'|'studio'|'clt'|'none', exec?, path? }
 *   `exec` is the absolute path to a **verified** devecocli executable
 *   (`resolveCli` probes it). `path` is the install root for 'studio'/'clt'.
 * - **`devecocli` is NOT bundled with DevEco Studio / Command Line Tools** —
 *   it is the separate npm package `@deveco/deveco-cli`. `source: 'studio'`
 *   therefore does not mean the CLI exists. `HarmonyDevEcoService._cliExec()`
 *   checks the binary and every feature falls back to the SDK's `hdc` when it
 *   is missing (matrix in AGENTS.md §12).
 * - devecocli exposes device, log and UI operations natively (`device
 *   list|view`, `log`, `ui layout|screenshot|click|swipe|text`), but the hdc
 *   equivalents in section 6 are what DevEco CLI itself shells out to, so they
 *   are behaviourally compatible fallbacks.
 * - devecocli has NO IP/TCP connect command (its `device` subcommands are only
 *   list/view/file/sqlite3). For IP connections we call the SDK-bundled
 *   `hdc tconn <ip>:<port>` directly; `resolveHdc` mirrors devecocli's own
 *   lookup order (DEVECO_SDK_HOME → DEVECO_HOME → Studio/CLT install root →
 *   PATH) to find the binary.
 * - All process invocations go through `execCli` / `execHdc` so error /
 *   timeout / non-zero exit semantics are uniform.
 */

import { spawn } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

// ---------------------------------------------------------------------------
// 1. Executable resolution
// ---------------------------------------------------------------------------

function isWindows () {
  return process.platform === 'win32'
}

/**
 * Resolve the devecocli executable path for a resolved toolchain.
 *
 * Device/log/UI operations are native devecocli subcommands, so one executable
 * covers them — but the caller MUST NOT spawn it unchecked: devecocli is a
 * separate npm package that is often absent. `HarmonyDevEcoService._cliExec`
 * verifies existence and falls back to hdc when it is missing.
 *
 * `resolved.exec` wins when present: `harmony-studio.resolveCli` probes
 * `<root>/bin/devecocli` for studio/CLT sources and only fills `exec` when the
 * file really exists. The synthesized `<root>/bin/devecocli` below is kept as
 * the legacy shape for callers that pass a bare root and for tests; callers
 * must still verify existence before spawning.
 *
 * @param {object} resolved Toolchain resolution.
 * @returns {string|null} Executable path, or null when unsupported/missing.
 */
export function devecoExec (resolved) {
  if (!resolved || !resolved.source) return null
  if (typeof resolved.exec === 'string' && resolved.exec) return resolved.exec
  if (resolved.source === 'devecocli') {
    return null
  }
  if (resolved.source === 'studio' || resolved.source === 'clt') {
    if (!resolved.path) return null
    const sep = isWindows() ? '\\' : '/'
    const bin = isWindows() ? 'devecocli.cmd' : 'devecocli'
    return `${resolved.path.replace(/[\/]+$/, '')}${sep}bin${sep}${bin}`
  }
  return null
}

// ---------------------------------------------------------------------------
// 2. Process execution
// ---------------------------------------------------------------------------

/**
 * Run devecocli with the given args, collecting stdout/stderr.
 *
 * Uses spawn with `shell: true` on Windows so .cmd shims resolve correctly;
 * the (possibly space-containing) executable path is pre-quoted for cmd.exe.
 *
 * @param {object} resolved Toolchain resolution.
 * @param {string[]} args devecocli args (e.g. ['device', 'list']).
 * @param {object} [opts]
 * @param {number} [opts.timeout] Default 30000.
 * @param {object} [opts.env] Extra env vars.
 * @returns {Promise<{stdout: string, stderr: string, code: number|null}>}
 */
export function execCli (resolved, args, opts = {}) {
  const timeout = opts.timeout ?? 30000
  const env = { ...process.env, ...(opts.env || {}) }
  const cmd = devecoExec(resolved)
  if (!cmd) {
    return Promise.reject(withProps(new Error(`execCli: unsupported or incomplete source "${resolved && resolved.source}"`), { code: null, stdout: '', stderr: '' }))
  }
  return spawnCollect(cmd, args, { timeout, env })
}

function spawnCollect (cmd, argv, { timeout, env, shell }) {
  return new Promise((resolve, reject) => {
    // Windows `shell: true` (needed for .cmd shims) hands the whole command
    // line to cmd.exe, which CANNOT resolve an unquoted executable path
    // containing spaces (e.g. "...\DevEco Studio\...") — quote it ourselves.
    // Real .exe binaries (hdc.exe) should pass shell:false and let libuv
    // quote the path instead.
    const useShell = shell !== undefined ? shell : isWindows()
    const file = useShell && isWindows() ? `"${cmd}"` : cmd
    let proc
    try {
      proc = spawn(file, argv, {
        shell: useShell,
        windowsHide: true,
        timeout,
        env
      })
    } catch (err) {
      reject(withProps(err instanceof Error ? err : new Error(String(err)), { code: null, stdout: '', stderr: '' }))
      return
    }

    let stdout = ''
    let stderr = ''
    // Track our own timeout: on Windows a timeout kill reports `code=null`,
    // which is indistinguishable from a signal-kill otherwise. Callers use
    // `timedOut` to tell "hung and we killed it" apart from a real failure.
    let timedOut = false
    const timer = timeout > 0
      ? setTimeout(() => { timedOut = true }, timeout)
      : null
    if (timer && typeof timer.unref === 'function') timer.unref()
    proc.stdout.on('data', d => { stdout += d.toString('utf8') })
    proc.stderr.on('data', d => { stderr += d.toString('utf8') })

    proc.on('error', err => {
      if (timer) clearTimeout(timer)
      reject(withProps(err instanceof Error ? err : new Error(String(err)), { code: null, stdout, stderr, timedOut }))
    })

    proc.on('close', code => {
      if (timer) clearTimeout(timer)
      if (code !== 0) {
        const msg = timedOut
          ? `Command timed out after ${timeout}ms: ${cmd} ${argv.join(' ')}`
          : `Command failed (${code}): ${cmd} ${argv.join(' ')}`
        reject(withProps(new Error(msg), { code, stdout, stderr, timedOut }))
        return
      }
      resolve({ stdout, stderr, code })
    })
  })
}

function withProps (err, extra) {
  for (const k of Object.keys(extra)) err[k] = extra[k]
  return err
}

// ---------------------------------------------------------------------------
// 3. HiLog
// ---------------------------------------------------------------------------

export const LEVEL_SEVERITY = Object.freeze({
  D: 0,
  I: 1,
  W: 2,
  E: 3,
  F: 4
})

const LEVEL_BADGE = Object.freeze({
  D: 'DEBUG',
  I: 'INFO',
  W: 'WARN',
  E: 'ERROR',
  F: 'FATAL'
})

/**
 * Convert a HiLog single-letter level to a UI badge label.
 * Unknown letters map to '?'.
 *
 * @param {string} level
 * @returns {string}
 */
export function formatHilogLevel (level) {
  if (level == null) return '?'
  const upper = String(level).toUpperCase()
  return LEVEL_BADGE[upper] || '?'
}

/**
 * Build argv for `devecocli log` (one-shot history read).
 *
 * `--level` accepts a single letter (D/I/W/E/F); multi-letter sets from the
 * UI (e.g. "DI") are dropped here — level filtering then happens client-side.
 *
 * @param {object} [opts]
 * @param {string} [opts.device] serial or name → `--device`
 * @param {string} [opts.level] D|I|W|E|F → `--level`
 * @param {string} [opts.bundle] bundle name → `--bundle-name`
 * @param {string} [opts.keyword] grep → `--keyword`
 * @param {number} [opts.tail=500] tail lines → `--tail`
 * @param {string} [opts.from] start offset → `--from`
 * @param {string} [opts.to] end offset → `--to`
 * @returns {string[]}
 */
export function buildHilogArgs (opts = {}) {
  const args = ['log']
  if (opts.device) args.push('--device', opts.device)
  if (opts.level && /^[DIWEF]$/.test(opts.level)) args.push('--level', opts.level)
  if (opts.bundle) args.push('--bundle-name', opts.bundle)
  if (opts.keyword) args.push('--keyword', opts.keyword)
  if (opts.from) args.push('--from', opts.from)
  if (opts.to) args.push('--to', opts.to)
  const tail = opts.tail ?? 500
  args.push('--tail', String(tail))
  return args
}

/**
 * Build argv for a live `devecocli log --follow` stream. Mirrors
 * `buildHilogArgs` but never includes `--tail`/`--from`/`--to` (live
 * streaming is unbounded and starts from now).
 *
 * @param {object} [opts]
 * @returns {string[]}
 */
export function buildHilogFollowArgs (opts = {}) {
  const args = ['log', '--follow']
  if (opts.device) args.push('--device', opts.device)
  if (opts.level && /^[DIWEF]$/.test(opts.level)) args.push('--level', opts.level)
  if (opts.bundle) args.push('--bundle-name', opts.bundle)
  if (opts.keyword) args.push('--keyword', opts.keyword)
  return args
}

// Format: 01-01 12:34:56.789  1234  5678 I  0FFFF/AudioManager: msg
const HILOG_RE = /^(\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d{3})\s+(\d+)\s+(\d+)\s+([DIWEF])\s+([\dA-F]+)\/([^:]+):\s?(.*)$/

/**
 * Parse one HiLog line.
 *
 * @param {string} line
 * @returns {{
 *   timestamp: string,
 *   pid: number,
 *   tid: number,
 *   level: string,
 *   domain: string,
 *   tag: string,
 *   message: string
 * } | null}
 */
export function parseHilogLine (line) {
  if (!line) return null
  // Tolerate trailing whitespace / newlines.
  const trimmed = line.replace(/[\r\n]+$/, '')
  if (!trimmed) return null
  const m = HILOG_RE.exec(trimmed)
  if (!m) return null
  return {
    timestamp: m[1],
    pid: Number(m[2]),
    tid: Number(m[3]),
    level: m[4],
    domain: m[5],
    tag: m[6],
    message: m[7]
  }
}

// ---------------------------------------------------------------------------
// 4. ArkUI Inspector
// ---------------------------------------------------------------------------

/**
 * Build argv for `devecocli ui layout --format json`.
 *
 * Window targeting (real CLI surface, verified on DevEco CLI 26):
 *   `--window <id>`  only that window (mutually exclusive with --all-windows)
 *   `--all-windows`  include every window (each window appears as a WindowScene)
 *
 * @param {object} [opts]
 * @param {string} [opts.device]
 * @param {string|number} [opts.windowId] Restrict the dump to one window id.
 * @param {boolean} [opts.allWindows] Dump every window (multi-window apps).
 * @returns {string[]}
 */
export function buildUiDumpArgs (opts = {}) {
  const args = ['ui', 'layout', '--format', 'json']
  if (opts.device) args.push('--device', opts.device)
  // `--window` and `--all-windows` are mutually exclusive; an explicit windowId
  // wins so a stale allWindows flag can never break the call.
  if (opts.windowId !== undefined && opts.windowId !== null && opts.windowId !== '') {
    args.push('--window', String(opts.windowId))
  } else if (opts.allWindows) {
    args.push('--all-windows')
  }
  return args
}

/**
 * Build argv for `devecocli ui window list --format json [--all]`.
 *
 * @param {object} [opts]
 * @param {string} [opts.device]
 * @param {boolean} [opts.all] Include system windows (status bar, gesture nav).
 * @returns {string[]}
 */
export function buildUiWindowListArgs (opts = {}) {
  const args = ['ui', 'window', 'list', '--format', 'json']
  if (opts.device) args.push('--device', opts.device)
  if (opts.all) args.push('--all')
  return args
}

/**
 * Extract the first balanced top-level JSON array from mixed CLI stdout.
 *
 * devecocli appends non-JSON chatter to stdout after the JSON payload — most
 * notably the `New docs version 1.3.6 available, run \`devecocli docs update\`
 * to upgrade` notice observed on real runs (device list / ui window list),
 * which arrives on **stdout**, not stderr. A whole-buffer `JSON.parse` dies on
 * that trailing line, and `first [` … `last ]` slicing breaks the moment the
 * chatter itself contains brackets. Bracket matching here is string- and
 * escape-aware, so `]` inside JSON string values or inside the trailing
 * chatter can no longer poison the carve-out.
 *
 * @param {string} text
 * @returns {Array|null} Parsed array, or null when no balanced array parses.
 */
export function extractJsonArray (text) {
  if (!text) return null
  const s = String(text)
  const start = s.indexOf('[')
  if (start < 0) return null
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < s.length; i++) {
    const c = s[i]
    if (inString) {
      if (escaped) escaped = false
      else if (c === '\\') escaped = true
      else if (c === '"') inString = false
      continue
    }
    if (c === '"') { inString = true; continue }
    if (c === '[') depth++
    else if (c === ']') {
      depth--
      if (depth === 0) {
        try {
          const parsed = JSON.parse(s.slice(start, i + 1))
          return Array.isArray(parsed) ? parsed : null
        } catch (_) {
          return null
        }
      }
    }
  }
  return null
}

/**
 * Parse `devecocli ui window list --format json` output.
 *
 * Real shape: `[{ id, name, pid, displayId, focused }, ...]`. Tolerates any
 * non-JSON chatter around the payload (docs-upgrade notices etc.) via
 * `extractJsonArray`.
 *
 * @param {string} stdout
 * @returns {Array<{id:number,name:string,pid:number,displayId:number,focused:boolean}>}
 */
export function parseUiWindowListJson (stdout) {
  const arr = extractJsonArray(stdout)
  if (!arr) return []
  return arr
    .filter((w) => w && typeof w === 'object' && w.id !== undefined && w.id !== null)
    .map((w) => ({
      id: Number(w.id),
      name: typeof w.name === 'string' ? w.name : '',
      pid: Number(w.pid) || 0,
      displayId: Number(w.displayId) || 0,
      focused: w.focused === true,
    }))
}

/**
 * Parse `devecocli device list` output.
 *
 * Preferred input is `--format json`:
 *   [ { "name": "HUAWEI Mate 70", "serial": "55K0...", "kind": "device", "deviceType": "phone" } ]
 *
 * devecocli ≥1.3 pretty-prints that array **and** appends the docs-upgrade
 * notice (`New docs version … available`) to stdout, so the payload must be
 * carved out with `extractJsonArray` — a whole-buffer JSON.parse falls through
 * to the table fallback, which happily turns every pretty-printed JSON line
 * into a bogus device row (the "settings device list shows raw JSON" bug).
 *
 * Fallback: the human table layout (column order is Name, Serial, Kind, Type —
 * NOT serial-first), which looks like:
 *   - Querying connected devices…      ← spinner line, skipped
 *   Name            Serial            Kind    Device Type
 *   --------------  ----------------  ------  -----------
 *   HUAWEI Mate 70  55K0225509025604  device  phone
 *
 * Returns an array of `{serial, name, state, type}`; skips spinner, header and
 * separator rows. Falls back to a single-column interpretation so the UI still
 * gets a usable list on unexpected layouts.
 *
 * @param {string} stdout
 * @returns {Array<{serial:string,name:string,state:string,type:string}>}
 */
export function parseDeviceList (stdout) {
  if (!stdout) return []
  const arr = extractJsonArray(String(stdout))
  if (arr) {
    return arr
      .filter((d) => d && typeof d === 'object' && d.serial)
      .map((d) => ({
        serial: String(d.serial),
        name: typeof d.name === 'string' ? d.name : '',
        state: typeof d.kind === 'string' ? d.kind : '',
        type: typeof d.deviceType === 'string' ? d.deviceType : '',
      }))
  }
  const lines = String(stdout).trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const out = []
  for (const line of lines) {
    if (/^[-\\|/]\s/.test(line)) continue;          // spinner/progress rows
    if (/^[-=\s]+$/.test(line)) continue;           // separator rows (incl. spaced dashes)
    if (/^Name\s+Serial/i.test(line)) continue;     // header (new CLI)
    if (/^Device\s+ID/i.test(line)) continue;       // header (legacy CLI)
    const cols = line.split(/\s{2,}|\t+/).filter((c) => c !== '');
    if (cols.length === 0) continue;
    if (cols.length >= 2) {
      // Real table order: Name, Serial, Kind, Device Type.
      out.push({
        serial: cols[1],
        name: cols[0],
        state: cols[2] || '',
        type: cols[3] || '',
      });
    } else {
      out.push({ serial: cols[0], name: '', state: '', type: '' });
    }
  }
  return out.filter((d) => d.serial)
}

/**
 * Build argv for `devecocli ui screenshot`.
 *
 * @param {object} [opts]
 * @param {string} [opts.device]
 * @param {string} [opts.path] Host-side destination file (required by the CLI).
 * @returns {string[]}
 */
export function buildUiScreenshotArgs (opts = {}) {
  const args = ['ui', 'screenshot']
  if (opts.device) args.push('--device', opts.device)
  if (opts.path) args.push('--path', opts.path)
  return args
}

/**
 * Build argv for `devecocli ui click <x> <y>`.
 *
 * @param {object} opts
 * @param {string} [opts.device]
 * @param {number|string} opts.x
 * @param {number|string} opts.y
 * @returns {string[]}
 */
export function buildUiTapArgs (opts = {}) {
  const args = ['ui', 'click']
  if (opts.device) args.push('--device', opts.device)
  args.push(String(opts.x), String(opts.y))
  return args
}

/**
 * Build argv for `devecocli ui swipe <x1> <y1> <x2> <y2>`.
 *
 * @param {object} opts
 * @param {string} [opts.device]
 * @param {number|string} [opts.speed] pixels per second → `--speed`
 * @returns {string[]}
 */
export function buildUiSwipeArgs (opts = {}) {
  const args = ['ui', 'swipe']
  if (opts.device) args.push('--device', opts.device)
  args.push(String(opts.x1), String(opts.y1), String(opts.x2), String(opts.y2))
  if (opts.speed !== undefined && opts.speed !== null && opts.speed !== '') {
    args.push('--speed', String(opts.speed))
  }
  return args
}

/**
 * Build argv for `devecocli ui text <text>`.
 *
 * @param {object} opts
 * @param {string} [opts.device]
 * @param {string} opts.text
 * @returns {string[]}
 */
export function buildUiTextArgs (opts = {}) {
  const args = ['ui', 'text']
  if (opts.device) args.push('--device', opts.device)
  args.push(String(opts.text))
  return args
}

/**
 * Parse `[left,top][right,bottom]` bounds string (kept for the boundsStr
 * format emitted alongside parsed layout nodes).
 *
 * @param {string} b
 * @returns {{left:number,top:number,right:number,bottom:number,width:number,height:number}}
 */
export function parseBounds (b) {
  if (!b) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }
  const m = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(b)
  if (!m) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }
  const left = Number(m[1])
  const top = Number(m[2])
  const right = Number(m[3])
  const bottom = Number(m[4])
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top
  }
}

/**
 * Parse `devecocli ui layout --format json` output into a flat list of node
 * summaries (depth-first, matching the old uitest uiDump wire shape so the
 * client needs no changes).
 *
 * Layout JSON shape: `[{ id?, type?, bounds: [l, t, r, b], children: [...] }]`.
 * Progress lines go to stderr, but any stray non-JSON prefix is tolerated by
 * slicing from the first `[` to the last `]`.
 *
 * Every node carries the id of the window it belongs to: the dump marks window
 * roots with a `WindowScene` node whose `id` is `session<NN>`, matching the ids
 * reported by `devecocli ui window list` (verified: `session11` ↔ id 11).
 *
 * @param {string} stdout
 * @returns {Array<{
 *   index: number,
 *   depth: number,
 *   parentIndex: number,
 *   windowId: number,
 *   text: string,
 *   resourceId: string,
 *   className: string,
 *   bounds: {left:number,top:number,right:number,bottom:number,width:number,height:number},
 *   boundsStr: string
 * }>}
 */
/**
 * Extract the numeric window id from a `WindowScene` node.
 *
 * The layout dump names window roots `session<NN>` (e.g. `session31`), while
 * `devecocli ui window list` reports the same window as `{ id: 31 }`. Returns 0
 * when the node is not a window root or the id has no numeric suffix.
 *
 * @param {{id?: unknown, type?: unknown}} n
 * @returns {number}
 */
function windowIdFromNode (n) {
  if (!n || typeof n !== 'object') return 0
  const m = /^session(\d+)$/.exec(String(n.id || ''))
  return m ? Number(m[1]) : 0
}

export function parseUiLayoutJson (stdout) {  if (!stdout) return []
  const roots = extractJsonArray(String(stdout))
  if (!roots) return []
  const nodes = []
  // Read a box-model side (padding/margin) that may be a number or a
  // [t, r, b, l] / [v, h] / scalar triple in the layout JSON. Returns
  // { top, right, bottom, left } with 0 defaults.
  const side = (v) => {
    const z = { top: 0, right: 0, bottom: 0, left: 0 }
    if (typeof v === 'number' && Number.isFinite(v)) {
      return { top: v, right: v, bottom: v, left: v }
    }
    if (Array.isArray(v)) {
      const n = v.map((x) => (Number.isFinite(Number(x)) ? Number(x) : 0))
      if (n.length === 1) return { top: n[0], right: n[0], bottom: n[0], left: n[0] }
      if (n.length === 2) return { top: n[0], right: n[1], bottom: n[0], left: n[1] }
      if (n.length === 3) return { top: n[0], right: n[1], bottom: n[2], left: n[1] }
      if (n.length >= 4) return { top: n[0], right: n[1], bottom: n[2], left: n[3] }
    }
    return z
  }
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)
  const visit = (n, depth, parentIndex, windowId) => {
    if (!n || typeof n !== 'object') return
    const b = Array.isArray(n.bounds) ? n.bounds : []
    const left = Number(b[0]) || 0
    const top = Number(b[1]) || 0
    const right = Number(b[2]) || 0
    const bottom = Number(b[3]) || 0
    const myIndex = nodes.length
    // A window starts at its `WindowScene` node, whose id is `session<NN>`
    // (verified: session11/session31 ↔ `ui window list` ids 11/31). Every
    // descendant inherits that window id so the client can group/filter.
    const isScene = n.type === 'WindowScene'
    const ownWindow = isScene ? windowIdFromNode(n) : windowId
    // Preserve any extra scalar attributes the layout JSON carries so the
    // properties pane can show them without a schema change per field.
    const attrs = {}
    for (const [k, v] of Object.entries(n)) {
      if (k === 'children' || k === 'bounds' || k === 'text' || k === 'id' || k === 'type') continue
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') attrs[k] = v
      else if (Array.isArray(v) && v.every((x) => typeof x === 'number')) attrs[k] = v.join(',')
    }
    nodes.push({
      index: myIndex,
      depth,
      parentIndex,
      windowId: ownWindow,
      text: typeof n.text === 'string' ? n.text : '',
      resourceId: typeof n.id === 'string' ? n.id : '',
      className: typeof n.type === 'string' ? n.type : '',
      bounds: { left, top, right, bottom, width: right - left, height: bottom - top },
      boundsStr: `[${left},${top}][${right},${bottom}]`,
      padding: side(n.padding),
      margin: side(n.margin),
      borderWidth: num(n.borderWidth),
      borderRadius: num(n.borderRadius),
      borderColor: typeof n.borderColor === 'string' ? n.borderColor : '',
      opacity: Number.isFinite(Number(n.opacity)) ? Number(n.opacity) : 1,
      visible: n.visible !== false,
      enabled: n.enabled !== false,
      clickable: n.clickable === true,
      attrs
    })
    if (Array.isArray(n.children)) {
      for (const c of n.children) visit(c, depth + 1, myIndex, ownWindow)
    }
  }
  for (const r of roots) visit(r, 0, -1, 0)
  return nodes
}

/**
 * Build argv for `hdc shell uitest dumpLayout -p <devicePath>`.
 *
 * Why hdc and not `devecocli ui layout`: the CLI filters the device dump down to
 * `id/type/text/bounds/children/clickable/longClickable/scrollable/
 * hitTestBehavior` and **drops `origBounds` entirely** — but `bounds` is only the
 * *visible* rect (clipped by scrolling parents and occluded by other windows), so
 * it under-reports List items and anything partly off-screen. The device-side
 * dump carries the true layout rect in `origBounds` plus far more attributes.
 *
 * @param {string} devicePath Absolute path on the device, e.g. /data/local/tmp/x.json
 * @param {object} [opts]
 * @param {boolean} [opts.all] `-i` = do not merge windows (keep them separate)
 * @returns {string[]}
 */
export function buildUiRawDumpArgs (devicePath, opts = {}) {
  const args = ['shell', 'uitest', 'dumpLayout', '-p', devicePath]
  if (opts.all) args.push('-i')
  return args
}

/**
 * Build argv for `hdc file recv <devicePath> <localPath>`.
 *
 * @param {string} devicePath
 * @param {string} localPath
 * @returns {string[]}
 */
export function buildUiRawRecvArgs (devicePath, localPath) {
  return ['file', 'recv', devicePath, localPath]
}

/**
 * Build argv for `hdc shell rm -f <devicePath>` (best-effort cleanup).
 *
 * @param {string} devicePath
 * @returns {string[]}
 */
export function buildUiRawCleanArgs (devicePath) {
  return ['shell', 'rm', '-f', devicePath]
}

/**
 * Parse a raw `uitest dumpLayout` document into the same flat node shape the
 * client already consumes.
 *
 * Real shape (captured from a Mate 70):
 *   `{ attributes: { bounds:"[0,0][1216,2688]", origBounds:"[0,0][1216,2688]",
 *                    type:"Text", id:"", accessibilityId:"2701", text:"…",
 *                    clickable:"false", scrollable:"false", opacity:"1.000000",
 *                    hostWindowId:"826", hierarchy:"ROOT826,0,0,…", … },
 *     children: [ … ] }`
 * Every attribute is a **string**; both rects are `"[l,t][r,b]"`.
 *
 * `bounds` is the *visible* rect — clipped by scrolling parents and occluded by
 * other windows — so it under-reports scrolled List items. `origBounds` is the
 * true layout rect and is what the Inspector highlights with. Both are kept:
 * `bounds` feeds tap coordinates (what the user can actually see/tap),
 * `origBounds` feeds the annotation and the box model.
 *
 * @param {string|object} input JSON text or the already-parsed document.
 * @returns {Array<object>} flat nodes, depth-first.
 */
/**
 * Detect a custom `@Component` struct instance from a node id.
 *
 * The ArkUI tree gives component instances a generated id while their `type`
 * stays the rendered node type, so custom components are easy to miss:
 *   `MyRow` (struct name)                  → componentName "MyRow"
 *   `SCBDesktop_Flex_Desktop` (auto)       → componentName "SCBDesktop_Flex_Desktop"
 * while ids in snake_case are developer-assigned `.id('…')` values
 * (`tv_stock_name`, `mainNavigationId`) and are NOT component names.
 *
 * @param {string} id
 * @param {string} [key]
 * @returns {string} The component name, or "" when the id is not one.
 */
export function detectCustomComponentName (id, key) {
  return extractComponentName(id, key)
}

/**
 * 从 id 提取**自定义组件名**。
 *
 * ArkUI 工具链生成的 id 形如 `组件名-实例_类型_字段` / `组件名_序号`（实测：
 * `SignalComponent-SignalOperatorInfo_Text_operator`、`ImageKnifePro_1447`、
 * `StatusBarBackground_Row_0`、`BatteryComponent-batteryIcon_Image_batteryIcon`），
 * **第一段就是组件名**。snake_case / lowerCamel 开头的（`tv_stock_name`、
 * `left`、`mainNavigationId`）是开发者 `.id('…')` 或 @Builder 插槽名，不含组件名。
 *
 * @param {string} id
 * @returns {string} 组件名，提取不到返回 ""。
 */
export function extractComponentName (id, key) {
  const s = String(id || key || '')
  if (!s) return ''
  const first = s.split(/[-_]/)[0]
  return /^[A-Z]/.test(first) ? first : ''
}

export function parseUiRawDump (input) {
  let root = input
  if (typeof input === 'string') {
    const text = input.trim()
    if (!text) return []
    // Documents come either as one merged object or (with `-i`) as an array of
    // per-window roots. Try the whole text, then the outermost bracket/brace span.
    root = null
    try {
      root = JSON.parse(text)
    } catch (_) {
      for (const [open, close] of [['[', ']'], ['{', '}']]) {
        const start = text.indexOf(open)
        const end = text.lastIndexOf(close)
        if (start < 0 || end <= start) continue
        try {
          root = JSON.parse(text.slice(start, end + 1))
          break
        } catch (_) { /* try the next span */ }
      }
    }
    if (root === null || root === undefined) return []
  }
  if (!root || typeof root !== 'object') return []

  const nodes = []
  const str = (v) => (typeof v === 'string' ? v : (v === undefined || v === null ? '' : String(v)))
  const bool = (v, dflt = false) => {
    const s = str(v).toLowerCase()
    // Explicit negatives must NOT fall through to the default — uitest dump
    // attribute values are strings, and `visible: "false"` used to be parsed
    // as `true` because only "true"/"1" were recognised (the invisible-node
    // filtering bug).
    if (s === 'true' || s === '1' || s === 'yes') return true
    if (s === 'false' || s === '0' || s === 'no') return false
    return dflt
  }
  const num = (v, dflt = 0) => {
    const n = Number(v)
    return Number.isFinite(n) ? n : dflt
  }
  // With `-i` the document is an array holding one root per window; without it
  // the windows are merged into a single root. Walk every root in both cases.
  const roots = Array.isArray(root) ? root : [root]

  const SKIP = new Set([
    'bounds', 'origBounds', 'text', 'originalText', 'id', 'type', 'key', 'hostWindowId',
    'clickable', 'longClickable', 'scrollable', 'checkable', 'checked', 'enabled',
    'focused', 'selected', 'visible', 'clip', 'opacity', 'accessibilityId', 'hierarchy',
    'zIndex', 'hitTestBehavior',
  ])

  const visit = (node, depth, parentIndex, windowId, ownerComponent) => {
    if (!node || typeof node !== 'object') return
    const a = (node.attributes && typeof node.attributes === 'object') ? node.attributes : node
    // 不可见节点「存根」语义（用户决策）：只看节点自身、不看后代（单次 DFS，
    // 高效）。自身可见 → 正常保留并递归子树；自身不可见 → **保留该节点本身**
    // （如 Navigation 压栈后被整体标 Hidden 的 NavBar 主页——页面活着，只是
    // 被盖住，必须在树上可见、属性可查），但其**所有子节点剪掉**（内容是纯
    // 噪音）。缺失 visible 属性默认可见。树展示、属性面板与 agent 工具共用
    // 这份解析结果；截图命中（hitTest）另行跳过 visible:false 的存根。
    const selfVisible = bool(a.visible, true)
    const bounds = parseBounds(str(a.bounds))
    const origRaw = str(a.origBounds)
    const origBounds = origRaw ? parseBounds(origRaw) : bounds
    const type = str(a.type)
    const id = str(a.id)
    const key = str(a.key)
    // Window ownership: `hostWindowId` is present on every node (verified) and
    // matches `ui window list` ids; fall back to the WindowScene `session<NN>`
    // or the `ROOT<NN>` hierarchy prefix when a document omits it.
    let win = windowId
    const host = num(a.hostWindowId, 0)
    if (host > 0) {
      win = host
    } else {
      const scene = /^session(\d+)$/.exec(id || key)
      if (scene) win = Number(scene[1])
      else {
        const hier = /^ROOT(\d+)/.exec(str(a.hierarchy))
        if (hier) win = Number(hier[1])
      }
    }
    const index = nodes.length
    const kids = Array.isArray(node.children) ? node.children : []
    // 内容区 = 所有**可见**子节点真实矩形的并集。它不是「声明的 padding」，但与
    // origBounds 的差就是**实测**的内缩（容器未填满 / 滚动溢出时会偏大或越界，
    // UI 会据实标注）。uitest 不输出声明值，这是唯一可获得的真实几何。
    // 不可见存根自身不渲染，不测算内容区。
    let contentBox = null
    if (selfVisible && kids.length > 0) {
      let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity
      for (const c of kids) {
        const ca = (c && c.attributes && typeof c.attributes === 'object') ? c.attributes : c
        if (!ca || typeof ca !== 'object') continue
        // 不可见子节点不参与内容区并集——它不渲染，计入会虚增实测内缩。
        if (!bool(ca.visible, true)) continue
        const cr = str(ca.origBounds) ? parseBounds(str(ca.origBounds)) : parseBounds(str(ca.bounds))
        if (!Number.isFinite(cr.left) || !Number.isFinite(cr.top)) continue
        minL = Math.min(minL, cr.left); minT = Math.min(minT, cr.top)
        maxR = Math.max(maxR, cr.right); maxB = Math.max(maxB, cr.bottom)
      }
      if (minL <= maxR && minT <= maxB) {
        contentBox = { left: minL, top: minT, right: maxR, bottom: maxB, width: maxR - minL, height: maxB - minT }
      }
    }
    // Every attribute the device reports, verbatim — the properties pane renders
    // this list as-is so nothing from the dump is silently dropped.
    const rawAttrs = {}
    if (a && typeof a === 'object') {
      for (const [k, v] of Object.entries(a)) {
        if (v === undefined || v === null) continue
        rawAttrs[k] = str(v)
      }
    }
    // `dumpLayout -a` adds font metrics in a sibling `extraAttrs` container
    // ({ extra: { Content, FontSize, FontColor, BackgroundColor } }); fold them
    // in so the properties pane shows them too.
    const ex = node.extraAttrs
    if (ex && typeof ex === 'object') {
      for (const [k, v] of Object.entries(ex)) {
        if (v === undefined || v === null) continue
        if (v && typeof v === 'object') {
          for (const [ek, ev] of Object.entries(v)) {
            if (ev === undefined || ev === null) continue
            rawAttrs[ek] = str(ev)
          }
        } else {
          rawAttrs[k] = str(v)
        }
      }
    }
    // Attributes we do not model explicitly (kept for forward compat).
    const attrs = {}
    for (const [k, v] of Object.entries(rawAttrs)) {
      if (SKIP.has(k)) continue
      if (v === '' || v === 'empty source') continue
      attrs[k] = v
    }
    nodes.push({
      index,
      depth,
      parentIndex,
      windowId: win,
      text: str(a.text),
      originalText: str(a.originalText),
      resourceId: id || key || str(a.accessibilityId),
      // The developer-assigned `.id('…')` value — `id` and `key` are identical
      // in every dump captured (214/214). Empty for the ~half of nodes that
      // never set one; deliberately NOT falling back to `accessibilityId`,
      // otherwise a plain number would masquerade as an id in the UI.
      devId: id || key,
      key,
      accessibilityId: str(a.accessibilityId),
      // A @Component struct instance (`MyRow`, `StatusBarBox`, or the
      // auto-generated `SCBDesktop_Flex_Desktop`). Its `type` is merely the
      // rendered node type (Row/Stack/…), which is why they are easy to miss.
      componentName: detectCustomComponentName(id, key),
      // Nearest ancestor that IS a custom component. The toolchain emits
      // `__Common__` placeholders for a component's internal nodes (per Huawei
      // docs: "开发工具链会额外生成节点 __Common__"), and those carry no id at
      // all — this lets the tree label them with their owning component instead
      // of a bare, meaningless `__Common__`.
      ownerComponent: detectCustomComponentName(id, key) || ownerComponent || "",
      className: type,
      bundleName: str(a.bundleName),
      abilityName: str(a.abilityName),
      pagePath: str(a.pagePath),
      bounds,
      boundsStr: `[${bounds.left},${bounds.top}][${bounds.right},${bounds.bottom}]`,
      // True layout rect — drives the highlight overlay and the box model.
      origBounds,
      origBoundsStr: `[${origBounds.left},${origBounds.top}][${origBounds.right},${origBounds.bottom}]`,
      // 真实测得的内容区（子节点并集）；无子节点或无有效矩形时为 undefined
      // （可选字段有值才挂 key，不能用 null）。
      contentBox: contentBox || undefined,
      // NOTE: the HarmonyOS uitest dump exposes NO padding/margin/border data
      // (`dumpLayout -e` only accepts `uniqueId`), so these stay undefined on
      // purpose — the UI shows "未提供" instead of fabricating zeros.
      padding: undefined,
      margin: undefined,
      borderWidth: undefined,
      borderRadius: undefined,
      borderColor: str(a.backgroundColor),
      opacity: (a.opacity === undefined || str(a.opacity) === '') ? 1 : num(a.opacity, 1),
      visible: bool(a.visible, true),
      enabled: bool(a.enabled, true),
      focused: bool(a.focused, false),
      selected: bool(a.selected, false),
      checked: bool(a.checked, false),
      checkable: bool(a.checkable, false),
      clipped: bool(a.clip, false),
      clickable: bool(a.clickable, false),
      longClickable: bool(a.longClickable, false),
      scrollable: bool(a.scrollable, false),
      zIndex: num(a.zIndex, 0),
      hitTestBehavior: str(a.hitTestBehavior),
      hierarchy: str(a.hierarchy),
      hashcode: str(a.hashcode),
      displayId: str(a.displayId),
      backgroundColor: str(a.backgroundColor),
      backgroundImage: str(a.backgroundImage),
      blur: str(a.blur),
      description: str(a.description),
      hint: str(a.hint),
      rawAttrs,
      attrs
    })
    // 自身不可见：到此为止——保留存根，不递归子节点。
    if (!selfVisible) return
    for (const c of kids) {
      visit(c, depth + 1, index, win, ownerComponent || detectCustomComponentName(id, key))
    }
  }
  for (const top of roots) visit(top, 0, -1, 0, "")
  return nodes
}

/**
 * ── DevEco 开发调试源（反编译 `layout-inspector-server` / `ohos-debug-common` 还原）──
 *
 * DevEco 拿组件树**不是**走 uitest dump，而是：
 *   1. `hdc fport tcp:<本机端口> ark:<pid>@<包名>`（旧协议 `localabstract:<pid><tid><serviceName>`）
 *   2. 连 `ws://127.0.0.1:<本机端口>`（**裸 socket + 极简 6 头握手**，见下）
 *   3. 发 `{"type":"connected"}` → `{"type":"inspectorAbilities"}` → `{"type":"tree"}`
 *   4. 应用回 `{"type":"root", …}` ← **组件树**（含 `$attrs.margin/padding/border`、
 *      `viewTag`/`$attrs.label`、`type:"custom"|"build-in"`）
 *
 * 这些字段**只存在于应用侧 inspector 树**，uitest（30 属性）不含，所以走
 * dump 时盒子模型永远「未提供」、组件/Builder 名也分不出来。
 */

/** 端口转发 argv：新协议 `ark:<pid>@<pkg>`（hdclib 的 SocketPortForwardOperation）。 */
export function buildArkForwardArgs (localPort, pid, packageName) {
  return ['fport', `tcp:${localPort}`, `ark:${pid}@${packageName}`]
}

/** 端口转发 argv：旧协议 `localabstract:<pid><tid><serviceName>`（ArkTsPortForwardOperation）。 */
export function buildLocalAbstractForwardArgs (localPort, pid, tid, serviceName) {
  return ['fport', `tcp:${localPort}`, `localabstract:${pid}${tid || ''}${serviceName || ''}`]
}

/** 解除转发的 argv（`hdc fport rm`——实测 `--remove` 不是合法子命令，会静默失败泄漏规则）。 */
export function buildForwardRemoveArgs (localPort, remoteNode) {
  return ['fport', 'rm', `tcp:${localPort}`, remoteNode]
}

/** DevEco 发给应用调试 socket 的三条消息（`MessageConstant` / `ConnectServerSession`）。 */
export const DEV_ECO_WS_MESSAGES = {
  connected: '{"type":"connected"}',
  inspectorAbilities: '{"type":"inspectorAbilities","content":[]}',
  tree: '{"type":"tree"}',
}

/**
 * 在 `{"type":"root", …}` 回包里定位组件树根节点。应用侧节点形如
 * `{ $type, $ID, $attrs, $rect, $children, viewTag, type }`；根可能直接就是
 * 节点，也可能在 `root`/`data`/`content`/`tree` 下（含 JSON 字符串）。
 */
export function findDevEcoTreeRoot (message) {
  if (!message || typeof message !== 'object') return null
  const looksLikeNode = (o) => !!o && typeof o === 'object' &&
    (o.$children !== undefined || o.$type !== undefined || o.$attrs !== undefined || o.children !== undefined)
  if (looksLikeNode(message)) return message
  for (const k of ['root', 'data', 'content', 'tree', 'componentJson', 'getComponentJson']) {
    const v = message[k]
    if (looksLikeNode(v)) return v
    if (typeof v === 'string') {
      try {
        const r = findDevEcoTreeRoot(JSON.parse(v))
        if (r) return r
      } catch (_) { /* 不是 JSON */ }
    }
  }
  return null
}

/** DSH 的结构化输出要求无损 JSON 数字，明确不接受负零。设备声明里的
 *  "-0.00vp" / "-0.00" 与 0 语义相同，在进入结构树返回值前统一归一。 */
function normalizeNegativeZero (n) {
  return Object.is(n, -0) ? 0 : n
}

/** `$rect` 归一化成 `{left,top,right,bottom,width,height}`；拿不到返回 null。真实形态（实测）：
 *  字符串 `"[0.00, 136.00],[1316.00,2734.00]"`、数组 `[l,t,r,b]`、对象 `{startX,startY,endX,endY}` 都支持。 */
function rectToBounds (rect) {
  if (!rect) return null
  const fin = (arr) => Array.isArray(arr) && arr.length >= 4 && arr.every(Number.isFinite)
  const makeBounds = (l, t, r, b, w = r - l, h = b - t) => {
    if (!fin([l, t, r, b, w, h])) return null
    return {
      left: normalizeNegativeZero(l), top: normalizeNegativeZero(t),
      right: normalizeNegativeZero(r), bottom: normalizeNegativeZero(b),
      width: normalizeNegativeZero(w), height: normalizeNegativeZero(h),
    }
  }
  // 字符串 "[l,t],[r,b]"（应用侧 inspector 树的真实形态）
  if (typeof rect === 'string') {
    const m = rect.match(/\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\]\s*,?\s*\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\]/)
    if (m) {
      const [l, t, r, b] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])]
      return makeBounds(l, t, r, b)
    }
    return null
  }
  if (Array.isArray(rect)) {
    const [l, t, r, b] = rect.map(Number)
    return makeBounds(l, t, r, b)
  }
  if (typeof rect === 'object') {
    const l = Number(rect.startX ?? rect.left ?? rect.x)
    const t = Number(rect.startY ?? rect.top ?? rect.y)
    const r = Number(rect.endX ?? rect.right)
    const b = Number(rect.endY ?? rect.bottom)
    if (fin([l, t, r, b])) return makeBounds(l, t, r, b)
    const w = Number(rect.width), h = Number(rect.height)
    if (fin([l, t, w, h])) return makeBounds(l, t, l + w, t + h, w, h)
  }
  return null
}

/**
 * 解析应用侧组件树（DevEco 开发调试源）为与 `parseUiRawDump` 同形的扁平节点。
 * 与 dump 的关键差别：**有**盒模型声明值（`$attrs.margin/padding/border*`）、
 * **有**组件/Builder 名（`viewTag`/`$attrs.label`/`$attrs.inspectorLabel`），
 * 并且 `$type === "JsView"` 或 `type ∈ {"custom","build-in"}` 可权威判定自定义组件。
 */
/** 声明值字符串 → 数字：剥掉 `vp`/`px`/`fp`/`%` 单位（真实数据全是 `"12.00vp"` 这类带单位字符串）。 */
function toUnitNumber (v) {
  if (v === undefined || v === null || v === '') return undefined
  if (typeof v === 'number') return Number.isFinite(v) ? normalizeNegativeZero(v) : undefined
  if (typeof v !== 'string') return undefined
  const m = String(v).trim().match(/^(-?[\d.]+)\s*(vp|px|fp|%)?$/i)
  if (!m) return undefined
  const n = Number(m[1])
  return Number.isFinite(n) ? normalizeNegativeZero(n) : undefined
}

/**
 * `$attrs` 盒模型声明值 → 四边对象。真实形态（实测）：
 *  `"0.00vp"`（四边同值）、JSON 字符串 `{"top":"0.00vp","right":"16.00vp",…}`、
 *  对象 `{top,right,bottom,left}`（值可带单位）、数字、CSS 四值串。拿不到返回 undefined。
 */
function toBoxSides (v) {
  if (v === undefined || v === null || v === '') return undefined
  if (typeof v === 'number') {
    const n = toUnitNumber(v)
    if (n !== undefined) return { top: n, right: n, bottom: n, left: n }
  }
  if (typeof v === 'string') {
    const s = v.trim()
    // JSON 字符串对象（margin 的真实形态）
    if (s.startsWith('{')) {
      try { return toBoxSides(JSON.parse(s)) } catch (_) { return undefined }
    }
    const n = toUnitNumber(s)
    if (n !== undefined) return { top: n, right: n, bottom: n, left: n }
    // "12 8" / "12 8 4" / "12 8 6 4"（CSS 顺序：上 右 下 左）
    const parts = s.split(/[\s,]+/).map((x) => toUnitNumber(x))
    if (parts.length >= 4 && parts.every((x) => x !== undefined)) {
      return { top: parts[0], right: parts[1], bottom: parts[2], left: parts[3] }
    }
    return undefined
  }
  if (typeof v === 'object') {
    const top = toUnitNumber(v.top ?? v.start ?? v.y)
    const right = toUnitNumber(v.right ?? v.end ?? v.x)
    const bottom = toUnitNumber(v.bottom ?? v.end ?? v.y)
    const left = toUnitNumber(v.left ?? v.start ?? v.x)
    if ([top, right, bottom, left].every((x) => x !== undefined)) return { top, right, bottom, left }
    return undefined
  }
  return undefined
}

/**
 * 圆角声明值 → 数字。真实形态：`"28.00px"` 字符串，或
 * `{topLeft,topRight,bottomLeft,bottomRight}` 四角对象（取最大角）。拿不到返回 undefined。
 */
function toBorderRadius (v) {
  if (v === undefined || v === null || v === '') return undefined
  const n = toUnitNumber(v)
  if (n !== undefined) return n
  if (typeof v === 'object') {
    const corners = [v.topLeft, v.topRight, v.bottomLeft, v.bottomRight].map((x) => toUnitNumber(x)).filter((x) => x !== undefined)
    return corners.length ? Math.max(...corners) : undefined
  }
  if (typeof v === 'string' && v.trim().startsWith('{')) {
    try { return toBorderRadius(JSON.parse(v)) } catch (_) { return undefined }
  }
  return undefined
}

/** 声明值 → 有限数字（borderWidth 用），带单位字符串可解析，拿不到返回 undefined。 */
function toNumOrUndefined (v) {
  return toUnitNumber(v)
}

export function parseDevEcoTree (root, windowId = 0) {
  const tree = findDevEcoTreeRoot(root)
  if (!tree) return []
  const nodes = []
  const toStr = (v) => (v === undefined || v === null) ? '' : String(v)
  const truthy = (v) => { const s = toStr(v).toLowerCase(); return s === 'true' || s === '1' || s === 'yes' }
  const visit = (node, depth, parentIndex, maxDepth = Infinity) => {
    if (!node || typeof node !== 'object') return
    const attrs = node.$attrs && typeof node.$attrs === 'object' ? node.$attrs : {}
    // 可见性「存根」语义（与 uitest 源一致，用户决策）：只看节点自身。自身
    // 不可见（枚举串 Visibility.Hidden / Visibility.None 归一化后比较、显式
    // false、节点级 visible:false 任一命中）→ **保留该节点本身**（如
    // Navigation 压栈后被整体标 Hidden 的 NavBar 主页），但其所有子节点剪掉。
    // 缺失 visibility 默认可见。单次 DFS，无后代回溯。
    const visibilityEnum = toStr(attrs.visibility ?? '').replace(/^Visibility\./i, '').toLowerCase()
    const nodeVisible = node.visible !== false
      ? !(visibilityEnum === 'hidden' || visibilityEnum === 'none' || toStr(attrs.visible) === 'false')
      : false
    const bounds = rectToBounds(node.$rect ?? node.rect ?? attrs.rect) ||
      { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }
    // 组件名 / Builder 名：viewTag（JsView 的名字）→ $attrs.label → $attrs.inspectorLabel
    const name = toStr(node.viewTag ?? attrs.label ?? attrs.inspectorLabel ?? '')
    const rawType = toStr(node.$type ?? node.type ?? '')
    const typeTag = toStr(node.type)                       // "custom" | "build-in" | ""
    const isCustom = rawType === 'JsView' || typeTag === 'custom'
    const rectStr = `[${bounds.left},${bounds.top}][${bounds.right},${bounds.bottom}]`
    const rawAttrs = {}
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) rawAttrs[k] = typeof v === 'object' ? JSON.stringify(v) : toStr(v)
    // 真实数据语义（实测）：Text 文本在 $attrs.content、Button 在 $attrs.label；
    // focused/enabled 是布尔。
    const devId = toStr(attrs.id ?? '')
    const selfIndex = nodes.length
    const kids = Array.isArray(node.$children) ? node.$children
      : (Array.isArray(node.children) ? node.children : [])
    nodes.push({
      index: selfIndex,
      depth,
      parentIndex,
      windowId,
      // 原始树的直接子节点数：不可见/Swiper/max_nodes 裁剪均不得把它改成 0。
      childCount: kids.length,
      text: toStr(node.$text ?? node.text ?? attrs.text ?? attrs.content ?? attrs.label),
      originalText: toStr(attrs.accessibilityText ?? ''),
      devId,
      key: devId || name,
      resourceId: name || devId || toStr(node.$ID),
      accessibilityId: toStr(node.$ID ?? ''),
      componentName: extractComponentName(name),
      ownerComponent: '',
      className: rawType === 'JsView' ? (name || 'JsView') : rawType,
      bundleName: '',
      abilityName: '',
      pagePath: '',
      bounds,
      boundsStr: rectStr,
      origBounds: bounds,
      origBoundsStr: rectStr,
      contentBox: undefined,
      // 声明值——这条源终于能给全，不再显示「未提供」。
      padding: toBoxSides(attrs.padding),
      margin: toBoxSides(attrs.margin),
      borderWidth: toNumOrUndefined(attrs.borderWidth ?? attrs.borderTopWidth),
      borderRadius: toBorderRadius(attrs.borderRadius ?? attrs.cornerRadius),
      borderColor: toStr(attrs.borderColor ?? ''),
      opacity: toNumOrUndefined(attrs.opacity) ?? 1,
      visible: nodeVisible,
      enabled: attrs.enabled === undefined ? true : (attrs.enabled === true || truthy(attrs.enabled)),
      focused: attrs.focused === true || truthy(attrs.focused),
      selected: false,
      checked: truthy(attrs.checked),
      checkable: truthy(attrs.checkable),
      clipped: false,
      clickable: truthy(attrs.clickable),
      longClickable: truthy(attrs.longClickable ?? attrs.longclickable),
      scrollable: truthy(attrs.scrollable),
      zIndex: toNumOrUndefined(attrs.zIndex) || 0,
      hitTestBehavior: toStr(attrs.hitTestBehavior ?? ''),
      hierarchy: '',
      hashcode: '',
      displayId: '',
      backgroundColor: toStr(attrs.backgroundColor ?? ''),
      backgroundImage: toStr(attrs.backgroundImage ?? ''),
      blur: '',
      description: toStr(attrs.accessibilityDescription ?? attrs.description ?? ''),
      hint: toStr(attrs.hint ?? attrs.accessibilityTextHint ?? ''),
      rawAttrs,
      attrs: Object.assign({}, rawAttrs,
        name ? { componentOrBuilderName: name } : {},
        isCustom ? { isCustom: 'true' } : {},
        typeTag ? { type: typeTag } : {}),
    })
    // 自身不可见：保留存根，不递归子节点。maxDepth 同时限制 Swiper 非当前页。
    // 子节点被省略时保留原始 childCount，并明确标记，避免被误认为天然叶子。
    if (!nodeVisible || depth >= maxDepth) {
      if (kids.length) {
        nodes[selfIndex].childrenOmitted = true
        nodes[selfIndex].hiddenDirect = kids.length
      }
      return
    }
    // Swiper 一般只展示 currentIndex 对应的直接子页面：当前页完整保留；其他页
    // 若是 TabContent 保留两层（页根 + 其直接子节点），否则只保留页根一层。
    // displayCount 未配置时默认 1；只有明确大于 1 才完全不做这套裁剪。
    const pruneSwiperPages = rawType === 'Swiper' && !(Number(attrs.displayCount ?? 1) > 1)
    const rawCurrentIndex = Number(attrs.currentIndex ?? attrs.index ?? 0)
    const currentIndex = Number.isFinite(rawCurrentIndex) ? Math.trunc(rawCurrentIndex) : 0
    for (let childIndex = 0; childIndex < kids.length; childIndex++) {
      const child = kids[childIndex]
      let childMaxDepth = maxDepth
      if (pruneSwiperPages && childIndex !== currentIndex) {
        const childType = child && typeof child === 'object' ? toStr(child.$type ?? child.type ?? '') : ''
        childMaxDepth = Math.min(maxDepth, depth + (childType === 'TabContent' ? 2 : 1))
      }
      visit(child, depth + 1, selfIndex, childMaxDepth)
    }
  }
  visit(tree, 0, -1)
  // ownerComponent：最近的命名自定义组件祖先（供属性面板显示「所属组件」）。
  const byIndex = new Map(nodes.map((n) => [n.index, n]))
  for (const n of nodes) {
    if (n.componentName) { n.ownerComponent = n.componentName; continue }
    let p = n.parentIndex
    const seen = new Set()
    while (p !== undefined && p >= 0 && !seen.has(p)) {
      seen.add(p)
      const parent = byIndex.get(p)
      if (!parent) break
      if (parent.componentName) { n.ownerComponent = parent.componentName; break }
      p = parent.parentIndex
    }
  }
  return nodes
}

// ---- DevEco 调试 socket 的裸 WebSocket 客户端（纯函数，供 Host 编排） ---------
//
// 为什么不用 Node 自带 WebSocket（实测大坑，2026-10）：应用侧 inspector 服务
// （ets_runtime 的 ConnectServer/HttpHandShake）是**手写的极简 HTTP 解析器**，
// Node WHATWG WebSocket 的握手带一堆多余头（`sec-websocket-extensions:
// permessage-deflate`、`sec-fetch-mode`、`user-agent`、`accept-encoding`、
// 小写头名……），直接被判「HTTP upgrade parameters failure」秒拒（hilog 实证）。
// DevEco 的 Java-WebSocket 客户端只发 6 个标准头，一次通过。所以这里手写
// 同款极简握手 + 最小 WS 帧编解码（客户端帧必须 MASK，RFC 6455）。

/**
 * 构造 Java-WebSocket 风格的极简 WS 升级请求（正好 6 个头，无多余参数）。
 * @param {string} host 请求行的 Host 值（如 `127.0.0.1:18100`）
 * @param {string} key Sec-WebSocket-Key（16 字节 base64）
 */
export function buildDevEcoWsHandshake (host, key) {
  return [
    'GET / HTTP/1.1',
    'Connection: Upgrade',
    `Host: ${host}`,
    `Sec-WebSocket-Key: ${key}`,
    'Sec-WebSocket-Version: 13',
    'Upgrade: websocket',
    '', '',
  ].join('\r\n')
}

/** 判断握手响应是否 101（以 `\r\n\r\n` 结尾的完整响应头）。 */
export function isWsHandshakeAccepted (responseText) {
  return /^HTTP\/1\.1 101/.test(String(responseText || '').split('\r\n\r\n')[0] || '')
}

/** 客户端 → 服务端的 MASK 文本帧（RFC 6455：客户端帧必须带 4 字节掩码）。 */
export function encodeWsClientTextFrame (text, maskBytes) {
  const mask = maskBytes && maskBytes.length === 4 ? Buffer.from(maskBytes) : Buffer.from([0x11, 0x22, 0x33, 0x44])
  const payload = Buffer.from(String(text), 'utf8')
  let header
  if (payload.length < 126) {
    header = Buffer.from([0x81, 0x80 | payload.length])
  } else if (payload.length <= 0xffff) {
    header = Buffer.alloc(4)
    header[0] = 0x81; header[1] = 0x80 | 126
    header.writeUInt16BE(payload.length, 2)
  } else {
    header = Buffer.alloc(10)
    header[0] = 0x81; header[1] = 0x80 | 127
    header.writeBigUInt64BE(BigInt(payload.length), 2)
  }
  const masked = Buffer.alloc(payload.length)
  for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i % 4]
  return Buffer.concat([header, mask, masked])
}

/** PONG 帧（服务端 PING 的应答，同样要 MASK）。 */
export function encodeWsPongFrame (payloadBytes, maskBytes) {
  const mask = maskBytes && maskBytes.length === 4 ? Buffer.from(maskBytes) : Buffer.from([0x55, 0x66, 0x77, 0x88])
  const payload = Buffer.from(payloadBytes || Buffer.alloc(0))
  const header = payload.length < 126
    ? Buffer.from([0x8a, 0x80 | payload.length])
    : (() => { const h = Buffer.alloc(4); h[0] = 0x8a; h[1] = 0x80 | 126; h.writeUInt16BE(payload.length, 2); return h })()
  const masked = Buffer.alloc(payload.length)
  for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i % 4]
  return Buffer.concat([header, mask, masked])
}

/**
 * 尽量从缓冲区解码完整的服务端帧（服务端帧不 MASK）。
 * @returns {{texts:string[], pings:Buffer[], closed:boolean, rest:Buffer}}
 *   `texts` 是按序解出的文本帧（二进制帧按 utf8 尝试解码）；不完整帧留在 `rest`。
 */
export function decodeWsServerFrames (buffer) {
  const texts = []
  const pings = []
  let closed = false
  let buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || Buffer.alloc(0))
  while (true) {
    if (buf.length < 2) break
    const op = buf[0] & 0x0f
    const masked = (buf[1] & 0x80) !== 0
    let len = buf[1] & 0x7f
    let off = 2
    if (len === 126) {
      if (buf.length < 4) break
      len = buf.readUInt16BE(2); off = 4
    } else if (len === 127) {
      if (buf.length < 10) break
      len = Number(buf.readBigUInt64BE(2)); off = 10
    }
    let maskKey = null
    if (masked) {
      if (buf.length < off + 4) break
      maskKey = buf.subarray(off, off + 4); off += 4
    }
    if (buf.length < off + len) break
    let payload = buf.subarray(off, off + len)
    if (maskKey) {
      const un = Buffer.alloc(len)
      for (let i = 0; i < len; i++) un[i] = payload[i] ^ maskKey[i % 4]
      payload = un
    }
    buf = buf.subarray(off + len)
    if (op === 0x1 || op === 0x2 || op === 0x0) texts.push(payload.toString('utf8'))
    else if (op === 0x9) pings.push(payload)
    else if (op === 0x8) closed = true
    // op 0xA（pong）忽略
  }
  return { texts, pings, closed, rest: buf }
}

// ---- Agent 工具面：DevEco 调试树的模型友好投影（纯函数，供 harmony_ui_tree 工具用） ----

/**
 * 节点的**全部**设备属性 —— 与 ArkUI Inspector「设备原始属性」面板**逐条同规则**。
 *
 * Inspector 的属性面板（client.js）是这样列的：先列 `rawAttrs`（设备上报的原始
 * 键值，一个不漏），再把 `attrs` 里**尚未出现**的键补进来（按 key 去重）。所以
 * 「Inspector 能看到的属性」＝`rawAttrs ∪ attrs`，而不是只有 rawAttrs。
 *
 * 之前 agent 工具只回 `rawAttrs`，比 GUI 少几个键（例如 DevEco 源派生出的
 * `componentOrBuilderName` / `isCustom` / `type`）——同一个节点，GUI 看到的比
 * 工具多，这不该发生：工具的价值正是「不把人支去点 GUI」。
 *
 * 冲突时以 `rawAttrs` 为准（原始上报优先于派生值），与 Inspector 完全一致。
 *
 * @param {object} n parseDevEcoTree / parseUiRawDump 输出节点
 * @returns {Object<string, string>} 合并后的属性表（值均为字符串）
 */
export function devEcoMergedAttrs (n) {
  const out = {}
  if (!n || typeof n !== 'object') return out
  const raw = (n.rawAttrs && typeof n.rawAttrs === 'object') ? n.rawAttrs : null
  const extra = (n.attrs && typeof n.attrs === 'object') ? n.attrs : null
  if (raw) for (const [k, v] of Object.entries(raw)) out[k] = v
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (!Object.hasOwn(out, k)) out[k] = v
    }
  }
  return out
}

/**
 * 把 `parseDevEcoTree` 节点收缩成 agent 工具的紧凑节点（canonical JSON）。
 * 展示名沿用 UI 的标签规则：组件名 → 开发者 id → 真实类型。
 * @param {object} n parseDevEcoTree 输出节点
 * @param {boolean} [includeAttrs] 附带全部原始属性（很占篇幅，默认不带）
 */
export function devEcoNodeSummary (n, includeAttrs = false) {
  if (!n || typeof n !== 'object') return null
  const toStr = (v) => (v === undefined || v === null) ? '' : String(v)
  const out = {
    index: Number(n.index) || 0,
    depth: Number(n.depth) || 0,
    parentIndex: Number.isFinite(n.parentIndex) ? n.parentIndex : -1,
    name: toStr(n.componentName || n.devId || n.className),
    componentName: toStr(n.componentName),
    className: toStr(n.className),
    kind: (n.attrs && n.attrs.isCustom === 'true') ? 'custom' : 'build-in',
    text: toStr(n.text),
    devId: toStr(n.devId),
    accessibilityId: toStr(n.accessibilityId),
    bounds: n.bounds && typeof n.bounds === 'object'
      ? {
          left: Number(n.bounds.left) || 0,
          top: Number(n.bounds.top) || 0,
          right: Number(n.bounds.right) || 0,
          bottom: Number(n.bounds.bottom) || 0,
          width: Number(n.bounds.width) || 0,
          height: Number(n.bounds.height) || 0,
        }
      : { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 },
    visible: n.visible !== false,
    enabled: n.enabled !== false,
    clickable: n.clickable === true,
    scrollable: n.scrollable === true,
  }
  // 声明值：有值才挂 key
  if (n.padding) out.padding = n.padding
  if (n.margin) out.margin = n.margin
  if (n.borderWidth !== undefined && n.borderWidth !== null) out.borderWidth = n.borderWidth
  if (n.borderRadius !== undefined && n.borderRadius !== null) out.borderRadius = n.borderRadius
  if (n.borderColor) out.borderColor = toStr(n.borderColor)
  // 背景色也是声明值：与盒模型一样有值才挂 key（此前只在原始 attrs 里躺着，
  // agent 看不到，就无法把「边框色」误读成「背景色」或反过来）。
  if (n.backgroundColor) out.backgroundColor = toStr(n.backgroundColor)
  // 「全部属性」＝与 Inspector 属性面板同规则（rawAttrs ∪ attrs），不是只回 rawAttrs。
  if (includeAttrs) out.attrs = devEcoMergedAttrs(n)
  return out
}

/** 摘要节点数组 → 缩进树文本行（每个节点一行，模型可读的紧凑形态）。 */
export function devEcoTreeLines (nodes) {
  const out = []
  for (const n of (Array.isArray(nodes) ? nodes : [])) {
    if (!n) continue
    const indent = '  '.repeat(Math.max(0, Number(n.depth) || 0))
    const b = n.bounds || {}
    const parts = [`${indent}${n.name || n.className || 'Node'}`]
    if (n.kind === 'custom') parts.push('[组件]')
    if (n.className && n.className !== n.name) parts.push(n.className)
    parts.push(`(${b.left ?? 0},${b.top ?? 0},${b.right ?? 0},${b.bottom ?? 0})`)
    if (n.text) parts.push(JSON.stringify(n.text))
    if (n.devId && n.devId !== n.name) parts.push(`id=${n.devId}`)
    if (n.padding) parts.push(`padding:${n.padding.top} ${n.padding.right} ${n.padding.bottom} ${n.padding.left}`)
    if (n.margin) parts.push(`margin:${n.margin.top} ${n.margin.right} ${n.margin.bottom} ${n.margin.left}`)
    // 声明值用全名：缩写（pad/bw/br/bc）会被误读——尤其 `bc:` 看着像
    // background color，实际是 borderColor。宁可多几个字符，也不要歧义。
    if (n.borderWidth !== undefined && n.borderWidth !== null) parts.push(`borderWidth:${n.borderWidth}`)
    if (n.borderRadius !== undefined && n.borderRadius !== null) parts.push(`borderRadius:${n.borderRadius}`)
    if (n.borderColor) parts.push(`borderColor:${n.borderColor}`)
    if (n.backgroundColor) parts.push(`backgroundColor:${n.backgroundColor}`)
    if (n.childrenOmitted) {
      parts.push(`+${n.hiddenDirect ?? 0} children hidden` + (n.depthLimited ? ' (depth limit)' : ''))
    }
    out.push(parts.join(' '))
  }
  return out
}

/**
 * agent 工具面的节点裁剪：**广度优先（BFS）前缀保留**。
 *
 * 为什么不是 DFS 前缀（2026-12 用户要求）：DFS 前缀下，靠后的分支（弹窗/对话框）
 * 会被整支吞掉——agent 常常因此看不到弹窗。BFS 让浅层骨架先占名额：每一层的
 * 兄弟按输入顺序从左到右取，末层从左到右截断，于是「浅层全景」先到手，具体分支
 * 再用 `root_id` 下钻。
 *
 * 语义（顺序固定）：
 * 1. **深度上限优先**：`depth > depthLimit` 的节点省略；被深度上限省略的直接子
 *    子节点使父节点带 `depthLimited: true`（`childCount` 仍是原始口径，agent 由此
 *    知道「下面还有节点」，可以用 `root_id` 下钻）。
 * 2. **节点上限按层序取**：在通过深度上限的节点里按 BFS 取前 `limit` 个保留；
 *    到达上限后该层剩余节点与更深的所有层全部省略。被省略节点的后代一律省略
 *    （绝不发「半棵被省略节点的子树」）。
 * 3. **输出仍按输入的文档序（DFS 序）**，缩进树文本才能正确嵌套；但 `index`
 *    重编号为 0..n-1，`parentIndex` 重映射到输出数组里的位置（根为 -1）——保留
 *    集合不再是输入前缀，原来的 index 不再连续。
 *
 * 标记口径：
 * - `childCount`：原始未裁剪树中的直接子节点总数。
 * - `hiddenDirect`：**输入列表里未被保留的直接子节点数** ＋ parse 层已有的
 *   `hiddenDirect`（不可见存根/Swiper 裁剪已经在 parse 层剪掉的子节点不在列表里，
 *   要补回来）。`hiddenDirect > 0` 才挂 `childrenOmitted` 与 `hiddenDirect`。
 *   **保留的父节点可能一部分直接子节点保留、一部分省略**——这是 BFS 与旧 DFS
 *   行为的唯一结构性差别。
 * - `depthLimited: true` 只在「被省略的直接子节点里至少有一个是因为深度上限」
 *   时出现；被 `max_nodes` 省略的子节点**不得**打这个标记。
 *
 * @param {Array<object>} nodes parseDevEcoTree 的扁平节点（index/parentIndex/depth）
 * @param {number} cap 节点上限（4000 封顶）
 * @param {boolean} [includeAttrs] 附带全部原始属性
 * @param {number} [maxDepth] 深度上限（相对 nodes 的根，0 = 只要根）；省略/非有限数 = 不限深
 * @returns {{ nodes: object[], nodeCount: number, truncated: boolean, hiddenNodes: number, depthLimited: boolean }}
 */
export function devEcoToolNodes (nodes, cap = 400, includeAttrs = false, maxDepth = Infinity) {
  const list = Array.isArray(nodes) ? nodes : []
  const limit = Math.max(1, Math.min(Number(cap) || 400, 4000))
  const depthLimit = Number.isFinite(maxDepth) ? Math.max(0, Math.floor(maxDepth)) : Infinity

  // ---- 1. 由 parentIndex 建邻接表（父 → 子节点数组，保持输入顺序）----
  // 为什么不假设「输入一定是 DFS 序」：层序遍历要靠结构，不能靠数组位置；
  // 环/自引用/找不到父的节点都要有兜底，不能死循环。
  const keyOf = new Array(list.length)
  const byIndex = new Map()
  for (let i = 0; i < list.length; i++) {
    const n = list[i]
    const raw = n && typeof n === 'object' ? Number(n.index) : NaN
    const key = Number.isFinite(raw) ? raw : i
    keyOf[i] = key
    if (!byIndex.has(key)) byIndex.set(key, i)
  }
  const parentOf = new Array(list.length).fill(null)
  const childrenOf = new Map()
  const roots = []
  for (let i = 0; i < list.length; i++) {
    const n = list[i]
    const p = n && typeof n === 'object' ? Number(n.parentIndex) : NaN
    let parent = null
    if (Number.isFinite(p) && p >= 0 && p !== keyOf[i]) {
      const cand = byIndex.get(p)
      if (cand !== undefined && cand !== i) parent = cand
    }
    parentOf[i] = parent
    if (parent === null) {
      roots.push(i)
    } else {
      const kids = childrenOf.get(parent)
      if (kids) kids.push(i)
      else childrenOf.set(parent, [i])
    }
  }

  // ---- 2. BFS 层序遍历（根先，兄弟按输入顺序从左到右）----
  const order = []
  const visited = new Set()
  const queue = []
  for (const r of roots) {
    if (visited.has(r)) continue
    visited.add(r)
    queue.push(r)
  }
  let head = 0
  for (;;) {
    while (head < queue.length) {
      const pos = queue[head++]
      order.push(pos)
      const kids = childrenOf.get(pos)
      if (!kids) continue
      for (const c of kids) {
        if (visited.has(c)) continue
        visited.add(c)
        queue.push(c)
      }
    }
    // 异常数据（环/孤立节点）：根走完后仍有未访问节点，按输入顺序补进队列
    // 继续 BFS，保证每个输入节点恰好被考虑一次。
    let added = false
    for (let i = 0; i < list.length; i++) {
      if (visited.has(i)) continue
      visited.add(i)
      queue.push(i)
      added = true
      break
    }
    if (!added) break
  }

  // ---- 3. 逐节点判定：深度上限优先，其次广度优先节点上限 ----
  // status: 'kept'（保留）/ 'depth'（被深度上限省略）/ 'cap'（被 max_nodes 省略）
  // 初始为 null（未知）：异常数据里父节点可能还没被处理过，此时不能当成「被省略」。
  const status = new Array(list.length).fill(null)
  let keptCount = 0
  let depthLimited = false
  for (const pos of order) {
    const n = list[pos]
    if (!n || typeof n !== 'object') { status[pos] = 'cap'; continue }
    const depth = Math.max(0, Number(n.depth) || 0)
    const p = parentOf[pos]
    const parentStatus = p === null ? null : status[p]
    let st
    if (depth > depthLimit) st = 'depth'
    else if (parentStatus === 'depth') st = 'depth'
    else if (parentStatus === 'cap') st = 'cap'
    else if (keptCount >= limit) st = 'cap'
    else { st = 'kept'; keptCount++ }
    status[pos] = st
    if (st === 'depth') depthLimited = true
  }

  // ---- 4. 保留集合按输入文档序输出（缩进树文本要靠它正确嵌套）----
  const kept = []
  for (let i = 0; i < list.length; i++) if (status[i] === 'kept') kept.push(i)
  const outPos = new Map()
  for (let k = 0; k < kept.length; k++) outPos.set(kept[k], k)

  // ---- 5. 投影 + 标记 ----
  const items = []
  for (const pos of kept) {
    const n = list[pos]
    const s = devEcoNodeSummary(n, includeAttrs)
    if (!s) continue
    // 保留集合不再是输入前缀 → index 必须重编号，parentIndex 重映射到输出位置
    s.index = outPos.get(pos)
    const p = parentOf[pos]
    s.parentIndex = (p !== null && outPos.has(p)) ? outPos.get(p) : -1
    const kids = childrenOf.get(pos) || []
    // parseDevEcoTree 已保存原始直接子节点数；裁剪后的扁平列表只作旧输入回退。
    s.childCount = Number.isFinite(n.childCount) ? n.childCount : kids.length
    let hiddenDirect = 0
    let depthOmitted = false
    for (const c of kids) {
      if (status[c] === 'kept') continue
      hiddenDirect++
      if (status[c] === 'depth') depthOmitted = true
    }
    // parse 层已剪掉的子节点（不可见存根/Swiper）不在列表里，要补回计数
    if (n.childrenOmitted) hiddenDirect += Math.max(0, Number(n.hiddenDirect) || 0)
    if (hiddenDirect > 0) {
      s.childrenOmitted = true
      s.hiddenDirect = hiddenDirect
    }
    // 只有「因深度上限被省略的直接子节点」才打 depthLimited；被 max_nodes
    // 省略的子节点不标——两种原因要能分开（root_id 下钻的提示不一样）。
    if (depthOmitted) s.depthLimited = true
    items.push(s)
  }
  return {
    nodes: items,
    nodeCount: list.length,
    truncated: items.length < list.length,
    hiddenNodes: list.length - keptCount,
    depthLimited,
  }
}

// ---- 按 id 定位节点 / 取子树 / 取祖先链（纯函数，供 root_id 与单节点工具用） ----

/**
 * 规范化查询 id：两侧都按字符串精确比较，所以数字与字符串等价；`#123` 与
 * `123` 等价（UI 树里 accessibilityId 就是以 `#123` 展示的）。
 */
function normalizeDevEcoQueryId (id) {
  const raw = id === undefined || id === null ? '' : String(id).trim()
  return raw.startsWith('#') ? raw.slice(1).trim() : raw
}

/**
 * 按 id 在扁平节点数组里定位一个节点：`accessibilityId` → `devId` →
 * `componentName` 逐层精确匹配。
 *
 * 为什么要分层而不是一次全字段搜：accessibilityId 是设备分配的**全树唯一** id；
 * devId（开发者 `.id()`）与 componentName（组件/Builder 名）都可能重复。一次
 * 混合搜索会把「两个节点同名」变成静默误命中，agent 随后拿到的子树是错的。
 * 同层命中多个时明确报 `ambiguous` 并列候选，让 agent 改用 accessibilityId。
 *
 * @param {Array<object>} nodes parseDevEcoTree 的扁平节点（DFS 序）
 * @param {string|number} id 查询串（`#123` 与 `123` 等价）
 * @returns {{ok:true, node:object, matchedBy:'accessibilityId'|'devId'|'componentName', id:string}
 *   |{ok:false, reason:'not-found'|'ambiguous', matchedBy?:string, candidates:object[]}}
 */
export function findDevEcoNodeById (nodes, id) {
  const list = Array.isArray(nodes) ? nodes : []
  const key = normalizeDevEcoQueryId(id)
  if (!key) return { ok: false, reason: 'not-found', candidates: [] }
  const layers = [
    ['accessibilityId', (n) => n.accessibilityId],
    ['devId', (n) => n.devId],
    ['componentName', (n) => n.componentName],
  ]
  for (const [matchedBy, pick] of layers) {
    const hits = []
    for (const n of list) {
      if (!n || typeof n !== 'object') continue
      const v = pick(n)
      if (v === undefined || v === null) continue
      if (String(v) !== key) continue
      hits.push(n)
    }
    if (hits.length === 1) return { ok: true, node: hits[0], matchedBy, id: key }
    if (hits.length > 1) {
      return {
        ok: false,
        reason: 'ambiguous',
        matchedBy,
        candidates: hits.slice(0, 20).map((n) => ({
          index: Number(n.index) || 0,
          name: String(n.componentName || n.devId || n.className || ''),
          className: String(n.className || ''),
          accessibilityId: String(n.accessibilityId || ''),
          devId: String(n.devId || ''),
        })),
      }
    }
  }
  return { ok: false, reason: 'not-found', candidates: [] }
}

/**
 * 在扁平节点数组里定位一个节点的位置：先按对象身份，再按 `index` 字段
 * （调用方可能只拿到一个反序列化的副本，身份对不上）。
 */
function locateDevEcoNode (nodes, node) {
  const list = Array.isArray(nodes) ? nodes : []
  if (!node || typeof node !== 'object') return -1
  for (let i = 0; i < list.length; i++) if (list[i] === node) return i
  const wanted = Number(node.index)
  if (Number.isFinite(wanted)) {
    for (let i = 0; i < list.length; i++) {
      if (list[i] && typeof list[i] === 'object' && Number(list[i].index) === wanted) return i
    }
  }
  return -1
}

/**
 * 浅拷贝一个节点并把数值字段里的负零归一（DSH 的结构化输出不接受 `-0`）。
 * 除数值外所有字段（rawAttrs/attrs/可见性/声明值……）原样保留。
 */
function copyDevEcoNodeNormalized (node) {
  const out = Object.assign({}, node)
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? normalizeNegativeZero(v) : v)
  for (const key of ['index', 'depth', 'parentIndex', 'childCount', 'hiddenDirect', 'borderWidth', 'borderRadius', 'opacity', 'zIndex']) {
    if (typeof out[key] === 'number') out[key] = num(out[key])
  }
  if (out.bounds && typeof out.bounds === 'object') {
    const b = Object.assign({}, out.bounds)
    for (const key of ['left', 'top', 'right', 'bottom', 'width', 'height']) {
      if (typeof b[key] === 'number') b[key] = num(b[key])
    }
    out.bounds = b
  }
  for (const key of ['padding', 'margin']) {
    const box = out[key]
    if (box && typeof box === 'object') {
      const b = Object.assign({}, box)
      for (const side of ['top', 'right', 'bottom', 'left']) {
        if (typeof b[side] === 'number') b[side] = num(b[side])
      }
      out[key] = b
    }
  }
  return out
}

/**
 * 取某个节点的**整棵子树**：从该节点起、到下一个 `depth <= 根.depth` 的节点
 * 之前的连续 DFS 区间（扁平数组里 DFS 序天然保证子树是一段连续区间）。
 *
 * 为什么要重编号：子树要能独立当成一棵树交给 agent/前端渲染——原树的 index
 * 有空洞、depth 带整树偏移、parentIndex 指向子树外的祖先。`index` 重新编成
 * 0..n-1、`depth` 以子树根为 0、`parentIndex` 重映射（根为 -1），返回的节点
 * 数组才是自洽的局部树。
 *
 * `childCount` / `childrenOmitted` / `hiddenDirect` / `rawAttrs` / `attrs` 等
 * **原样保留**——`childCount` 是整树口径（子树根仍显示它在整树里的孩子数），
 * 不能因为裁剪归零。
 *
 * @param {Array<object>} nodes parseDevEcoTree 的扁平节点（DFS 序）
 * @param {object} node nodes 中的某个元素
 * @returns {Array<object>} 子树节点（浅拷贝 + 重编号）；节点不在 nodes 里返回 []
 */
export function devEcoSubtreeNodes (nodes, node) {
  const list = Array.isArray(nodes) ? nodes : []
  const start = locateDevEcoNode(list, node)
  if (start < 0) return []
  const rootDepth = Math.max(0, Number(list[start].depth) || 0)
  const picked = []
  for (let i = start; i < list.length; i++) {
    const n = list[i]
    if (!n || typeof n !== 'object') continue
    const depth = Math.max(0, Number(n.depth) || 0)
    // 子树边界：下一个「深度不大于根」的节点就是根的兄弟（或叔伯）了。
    if (i > start && depth <= rootDepth) break
    picked.push(n)
  }
  const remap = new Map()
  picked.forEach((n, i) => remap.set(Number(n.index), i))
  return picked.map((n, i) => {
    const copy = copyDevEcoNodeNormalized(n)
    copy.index = i
    copy.depth = normalizeNegativeZero(Math.max(0, Number(n.depth) || 0) - rootDepth)
    const parent = Number(n.parentIndex)
    copy.parentIndex = (Number.isFinite(parent) && parent >= 0 && remap.has(parent)) ? remap.get(parent) : -1
    return copy
  })
}

/**
 * 取某个节点的祖先链（根 → 父，不含节点自身）。
 *
 * 用途：agent 拿到一个节点时需要知道它**在哪条路径上**（面包屑），否则无法
 * 解释「这个 Text 属于哪个页面/哪个容器」。用 Set 防环——设备上报的树偶尔有
 * 异常的 parentIndex，自引用会让遍历死循环。
 *
 * @param {Array<object>} nodes parseDevEcoTree 的扁平节点（DFS 序）
 * @param {object} node nodes 中的某个元素
 * @returns {Array<{index:number,name:string,className:string,accessibilityId:string,devId:string}>}
 */
export function devEcoAncestorChain (nodes, node) {
  const list = Array.isArray(nodes) ? nodes : []
  const at = locateDevEcoNode(list, node)
  if (at < 0) return []
  const byIndex = new Map()
  for (const n of list) {
    if (n && typeof n === 'object' && Number.isFinite(Number(n.index))) byIndex.set(Number(n.index), n)
  }
  const chain = []
  const seen = new Set()
  let parent = Number(list[at].parentIndex)
  while (Number.isFinite(parent) && parent >= 0 && !seen.has(parent)) {
    seen.add(parent)
    const p = byIndex.get(parent)
    if (!p) break
    chain.push({
      index: Number(p.index) || 0,
      name: String(p.componentName || p.devId || p.className || ''),
      className: String(p.className || ''),
      accessibilityId: String(p.accessibilityId || ''),
      devId: String(p.devId || ''),
    })
    parent = Number(p.parentIndex)
  }
  chain.reverse()
  return chain
}

export function hitTest (nodes, x, y) {
  if (!Array.isArray(nodes) || nodes.length === 0) return null
  let best = null
  let bestArea = Infinity
  for (const n of nodes) {
    const b = n && n.bounds
    if (!b) continue
    // 不可见存根（如 Navigation 压栈后被标 Hidden 的 NavBar 主页）矩形往往
    // 覆盖整屏，且内容并不在当前画面上——截图点击命中必须跳过它们。
    if (n.visible === false) continue
    if (x < b.left || x > b.right || y < b.top || y > b.bottom) continue
    const area = Math.max(0, b.right - b.left) * Math.max(0, b.bottom - b.top)
    if (area < bestArea) {
      best = n
      bestArea = area
    }
  }
  return best
}

/**
 * Read a PNG's pixel dimensions straight from the IHDR chunk (bytes 16..24).
 * Lets the client scale the screenshot preview and map click coordinates into
 * device pixels without any image library on the Host.
 *
 * @param {Buffer|Uint8Array} buf
 * @returns {{width:number,height:number}|null} null when not a valid PNG.
 */
export function readPngSize (buf) {
  if (!buf || buf.length < 24) return null
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null
  const width = buf.readUInt32BE ? buf.readUInt32BE(16) : (buf[16] << 24) | (buf[17] << 16) | (buf[18] << 8) | buf[19]
  const height = buf.readUInt32BE ? buf.readUInt32BE(20) : (buf[20] << 24) | (buf[21] << 16) | (buf[22] << 8) | buf[23]
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null
  return { width, height }
}

// ---------------------------------------------------------------------------
// 5. IP 网络连接（hdc tconn）
// ---------------------------------------------------------------------------

const HDC_EXE = isWindows() ? 'hdc.exe' : 'hdc'

/**
 * Scan PATH for an executable by name. Returns the first existing absolute
 * candidate, or null. (Same strategy as harmony-studio.findDevecoCli.)
 *
 * @param {string} name Executable file name (e.g. 'hdc.exe').
 * @returns {string|null}
 */
export function findOnPath (name) {
  const pathEnv = process.env.PATH || ''
  if (!pathEnv) return null
  const sepChar = isWindows() ? ';' : ':'
  for (const dir of pathEnv.split(sepChar)) {
    if (!dir) continue
    const candidate = join(dir, name)
    try {
      if (existsSync(candidate)) return candidate
    } catch (_) { /* keep scanning */ }
  }
  return null
}

/**
 * Resolve the hdc executable bundled with the HarmonyOS SDK.
 *
 * devecocli has no IP/TCP connect command, so IP connections go through
 * `hdc tconn <ip>:<port>` directly. The lookup order mirrors devecocli's own
 * tool-provider resolution (observed on DevEco CLI 26 / Studio 6):
 *   1. $DEVECO_SDK_HOME        → <sdk>/default/openharmony/toolchains/hdc
 *   2. $DEVECO_HOME            → <home>/sdk/default/openharmony/toolchains/hdc
 *   3. $DEVECO_CLI_CLT_PATH / $DEVECO_CLI_STUDIO_PATH / $DEVECO_PATH
 *                              (devecocli's own overrides; Linux has no
 *                               DevEco Studio, so CLT is declared with the first)
 *   4. resolved Studio/CLT root → <path>/sdk/default/openharmony/toolchains/hdc
 *   5. opts.extraRoots (discovery candidates) → same sub-path
 *   6. flat layouts → <root>/toolchains/hdc (standalone `ohos-sdk` package)
 *   7. PATH
 *
 * @param {object} [resolved] Toolchain resolution ({ source, exec?, path? }).
 * @param {object} [opts]
 * @param {string[]} [opts.extraRoots] Additional install roots (discovery).
 * @returns {string|null} Absolute hdc path, or null when not found.
 */
export function resolveHdc (resolved, opts = {}) {
  const sub = ['sdk', 'default', 'openharmony', 'toolchains', HDC_EXE]
  // 独立 ohos-sdk 包（`ohos-sdk/linux`）没有 sdk/default 这层，hdc 在
  // <root>/toolchains/hdc
  const flatSub = ['toolchains', HDC_EXE]
  // mac 主修复：DevEco Studio / Command Line Tools 常以 .app 包形态给出
  // （`/Applications/DevEco Studio.app`，Finder 复制出来的就是这个），工具链
  // 根其实在 <xxx>.app/Contents——直接拿 .app 根拼 sdk/…必然落空，先补
  // /Contents（已是 .app/Contents 或普通目录则原样）。
  const cleanRoot = (root) => {
    if (typeof root !== 'string' || !root.trim()) return null
    const cleaned = root.trim().replace(/[\\/]+$/, '')
    return /\.app$/i.test(cleaned) ? `${cleaned}/Contents` : cleaned
  }
  const fromRoot = (root) => {
    const base = cleanRoot(root)
    return base ? join(base, ...sub) : null
  }
  const flatFromRoot = (root) => {
    const base = cleanRoot(root)
    return base ? join(base, ...flatSub) : null
  }
  const candidates = []
  const sdkHome = fromRoot(process.env.DEVECO_SDK_HOME)
  if (sdkHome) candidates.push(sdkHome)
  const devecoHome = fromRoot(process.env.DEVECO_HOME)
  if (devecoHome) candidates.push(devecoHome)
  if (resolved && (resolved.source === 'studio' || resolved.source === 'clt')) {
    const p = fromRoot(resolved.path)
    if (p) candidates.push(p)
  }
  const extras = Array.isArray(opts.extraRoots) ? opts.extraRoots : []
  for (const root of extras) {
    const p = fromRoot(root)
    if (p) candidates.push(p)
  }
  // devecocli 自己的显式覆盖变量：Linux 没有 DevEco Studio，CLT 只能用
  // DEVECO_CLI_CLT_PATH 声明（只认前两个变量会「配了 CLT 却找不到 hdc」）。
  // 追加在既有顺序之后，不改变 Windows/mac 的解析优先级。
  for (const name of ['DEVECO_CLI_CLT_PATH', 'DEVECO_CLI_STUDIO_PATH', 'DEVECO_PATH']) {
    const p = fromRoot(process.env[name])
    if (p) candidates.push(p)
  }
  for (const c of candidates) {
    try {
      if (existsSync(c)) return c
    } catch (_) { /* keep scanning */ }
  }
  // 扁平布局兜底（独立 SDK 包 / 用户手填的 SDK 根）
  for (const root of [
    process.env.DEVECO_SDK_HOME,
    process.env.DEVECO_CLI_CLT_PATH,
    resolved && resolved.path,
    ...extras,
  ]) {
    const p = flatFromRoot(root)
    if (!p) continue
    try {
      if (existsSync(p)) return p
    } catch (_) { /* keep scanning */ }
  }
  // macOS：Studio 的 app bundle 里不必然带 sdk/（SDK 常由 SDK Manager 下载到
  // ~/Library/OpenHarmony/Sdk 或 ~/Library/Huawei/Sdk，目录带版本号、布局不
  // 固定，固定子路径枚举不到）——在已解析工具链根的 sdk/ 与 SDK 库目录里
  // 限深扫描名为 hdc 的文件。
  if (process.platform !== 'win32') {
    const home = process.env.HOME || ''
    const walkRoots = []
    if (resolved && resolved.path) {
      const base = cleanRoot(resolved.path)
      if (base) walkRoots.push(join(base, 'sdk'))
    }
    if (process.env.DEVECO_SDK_HOME) walkRoots.push(process.env.DEVECO_SDK_HOME)
    // 设置里手填 / 自发现到的路径也要进 walk，否则「配了路径还是找不到 hdc」
    for (const root of extras) {
      const base = cleanRoot(root)
      if (base) walkRoots.push(base)
    }
    if (home) {
      walkRoots.push(join(home, 'Library', 'OpenHarmony'))
      walkRoots.push(join(home, 'Library', 'Huawei'))
    }
    for (const root of walkRoots) {
      const found = walkFindHdc(root)
      if (found) return found
    }
  }
  return findOnPath(HDC_EXE)
}

/**
 * 在 root 下限深搜索名为 hdc 的可执行文件（macOS SDK 目录带版本号、布局不
 * 固定——按目录逐层找，限深 6、限目录数 500，防大目录拖慢）。
 */
function walkFindHdc (root, maxDepth = 6) {
  if (!root || !existsSync(root)) return null
  const stack = [[root, 0]]
  let visited = 0
  while (stack.length && visited < 500) {
    const [dir, depth] = stack.pop()
    visited++
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch (_) { continue }
    for (const e of entries) {
      if (!e.isDirectory() && (e.name === HDC_EXE || e.name === HDC_EXE + '.exe')) return join(dir, e.name)
    }
    if (depth < maxDepth) {
      for (const e of entries) {
        if (e.isDirectory() && !e.name.startsWith('.')) stack.push([join(dir, e.name), depth + 1])
      }
    }
  }
  return null
}

/**
 * Run hdc with the given args, collecting stdout/stderr.
 *
 * @param {string} hdcPath Absolute hdc executable path.
 * @param {string[]} args hdc args (e.g. ['tconn', '192.168.0.100:5555']).
 * @param {object} [opts]
 * @param {number} [opts.timeout] Default 15000.
 * @param {object} [opts.env] Extra env vars.
 * @returns {Promise<{stdout: string, stderr: string, code: number|null}>}
 */
export function execHdc (hdcPath, args, opts = {}) {
  if (!hdcPath) {
    return Promise.reject(withProps(new Error('execHdc: hdcPath required'), { code: null, stdout: '', stderr: '' }))
  }
  const timeout = opts.timeout ?? 15000
  const env = { ...process.env, ...(opts.env || {}) }
  // hdc.exe is a real binary (no .cmd shim): spawn WITHOUT a shell so a path
  // containing spaces (e.g. "D:\...\DevEco Studio\...\hdc.exe") is quoted by
  // libuv — cmd.exe would split it at the first space and fail to launch.
  return spawnCollect(hdcPath, args, { timeout, env, shell: false })
}

function formatTconnAddress (ip, port) {
  const p = Number(port)
  // HarmonyOS hdc has no default TCP port — the port is mandatory and must
  // match the debug port the device exposes after enabling debugging.
  if (!Number.isFinite(p) || p <= 0 || p > 65535) {
    throw new Error('hdc tconn: port required (integer in 1..65535)')
  }
  return `${String(ip || '').trim()}:${Math.floor(p)}`
}

/**
 * Args for `hdc tconn <ip>:<port>` (TCP connect; the device must already have
 * debugging enabled via 设置 → 开发者选项). `port` is required — hdc has no
 * default port.
 */
export function buildHdcConnectArgs ({ ip, port } = {}) {
  return ['tconn', formatTconnAddress(ip, port)]
}

/** Args for `hdc tconn <ip>:<port> -remove` (disconnect a TCP target). `port` is required. */
export function buildHdcDisconnectArgs ({ ip, port } = {}) {
  return ['tconn', formatTconnAddress(ip, port), '-remove']
}

/**
 * Parse `hdc tconn` output. hdc quirks: failures print `[Fail]...` yet still
 * exit 0; a successful (or already-connected) target prints `[Info]Target is
 * connected, repeat operation` or `Connect OK`; `-remove` prints a
 * Remove-target message. Exit code alone cannot detect failure.
 *
 * @param {string} text Combined stdout+stderr.
 * @returns {{ ok: boolean, message: string }}
 */
export function parseTconnResult (text) {
  const raw = (typeof text === 'string' ? text : '').trim()
  const fail = /\[Fail\]\s*([^\r\n]*)/m.exec(raw)
  if (fail) {
    return { ok: false, message: (fail[1] || '').trim() || 'hdc 操作失败' }
  }
  if (/Connect failed/i.test(raw)) return { ok: false, message: raw }
  // "Target is connected, repeat operation" = the connect succeeded (the target
  // was already connected, or this call established it). Treat as success.
  if (/Target is connected/i.test(raw)) return { ok: true, message: '已连接' }
  if (/Connect OK/i.test(raw)) return { ok: true, message: '已连接' }
  if (/remove/i.test(raw)) return { ok: true, message: raw }
  // Generic [Info] with no failure marker → hdc considered it a success.
  if (/\[Info\]/i.test(raw)) return { ok: true, message: raw }
  // Unknown output — treat as failure so the caller surfaces the raw text.
  return { ok: false, message: raw || 'hdc 无输出（连接超时：设备不可达或端口不正确）' }
}

/**
 * Parse `ps -ef` output (toybox format: `UID PID PPID C STIME TTY TIME CMD`)
 * and collect the PIDs of the processes belonging to `bundle`.
 *
 * Match rule: the CMD **token** is the bundle exactly, or `<bundle>:<suffix>`
 * (ArkTS apps run extra processes like `com.example.app:render`). Exact token
 * match only — a substring like `com.example.app2` must NOT match
 * `com.example.app`. HiLog lines carry no bundle name (only pid), so the
 * client-side bundle filter needs this mapping.
 *
 * @param {string} psText raw `ps -ef` stdout (stderr tolerated, ignored).
 * @param {string} bundle exact bundle name, e.g. `com.example.app`.
 * @returns {number[]} unique ascending PIDs; `[]` when not running / no match.
 */
export function parseProcessPids (psText, bundle) {
  const target = String(bundle || '').trim()
  if (!target) return []
  const out = []
  for (const rawLine of String(psText || '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const tokens = line.split(/\s+/)
    if (tokens.length < 2) continue
    const pid = Number(tokens[1])
    if (!Number.isInteger(pid) || pid <= 0) continue // header / garbage rows
    // CMD = 从固定列后开始；取不到完整 CMD 时用最后一个 token 兜底。
    const cmdTokens = tokens.length > 7 ? tokens.slice(7) : [tokens[tokens.length - 1]]
    for (const t of cmdTokens) {
      if (t === target || t.startsWith(target + ':')) {
        out.push(pid)
        break
      }
    }
  }
  return Array.from(new Set(out)).sort((a, b) => a - b)
}

// ---------------------------------------------------------------------------
// 6. hdc fallback channel（devecocli 未安装 / 不可用时的降级实现）
// ---------------------------------------------------------------------------
//
// `devecocli` is a **separate** npm package (`@deveco/deveco-cli`) — it is NOT
// bundled with DevEco Studio or Command Line Tools. When it is absent the
// plugin must still work, so every device operation below has an hdc-backed
// fallback. These are exactly the commands DevEco CLI itself shells out to
// (verified in `@deveco/deveco-cli-common/dist/cli.js`), so they are the
// authoritative degradation surface:
//
//   devices   → `hdc list targets`
//   HiLog     → `hdc [-t s] shell hilog -x` (snapshot) / `hilog` (follow)
//   windows   → `hdc [-t s] shell hidumper -s WindowManagerService -a -a`
//   screenshot→ `hdc [-t s] shell uitest screenCap -p <p>` (fallback
//               `snapshot_display -f <p>`) + `hdc file recv`
//   input     → `hdc [-t s] shell uitest uiInput click|swipe|text`
//
// Every builder returns argv **after** the executable; the caller prepends an
// optional `-t <serial>` target.

/** `hdc list targets`. @returns {string[]} */
export function buildHdcListTargetsArgs () { return ['list', 'targets'] }

/**
 * Parse `hdc list targets` output.
 *
 * Real lines: `127.0.0.1:5555`, `55K0225509025604\tdevice`, `[Empty]`.
 * Unauthorized / offline targets are skipped (same rule as DevEco CLI).
 *
 * @param {string} stdout
 * @returns {Array<{serial:string,name:string,state:string,type:string}>}
 */
export function parseHdcTargets (stdout) {
  const out = []
  for (const rawLine of String(stdout || '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('[Empty]')) continue
    const cols = line.split(/\s+/)
    const serial = cols[0]
    if (!serial || serial.startsWith('[')) continue
    const state = (cols[1] || 'device').toLowerCase()
    if (state === 'unauthorized' || state === 'offline' || state === 'unknown') continue
    out.push({ serial, name: '', state: cols[1] || 'device', type: '' })
  }
  return out
}

/**
 * Quote one value for the device shell (`sh` single-quote form). hdc joins
 * argv into one command line on the device, so values containing spaces must
 * be quoted here.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function quoteDeviceShellArg (value) {
  const text = value === undefined || value === null ? '' : String(value)
  return "'" + text.replace(/'/g, "'\\''") + "'"
}

/**
 * Build argv for `hdc [-t s] shell hilog [-x] ...` (HiLog snapshot / follow).
 *
 * `devecocli log` translates to exactly this (`-L` level, `-e` keyword).
 * Bundle filtering is NOT passed as `-P` here: the pid lookup is a separate
 * remote call and the client already filters by pid, so a stale `-P` would
 * silently starve the buffer.
 *
 * @param {object} [opts]
 * @param {string} [opts.device] Target serial → `-t`
 * @param {boolean} [opts.follow] true = live stream (no `-x`)
 * @param {string} [opts.level] D|I|W|E|F → `-L`
 * @param {string} [opts.keyword] grep expression → `-e`
 * @returns {string[]}
 */
export function buildHdcHilogArgs (opts = {}) {
  const args = []
  if (opts.device) args.push('-t', String(opts.device))
  args.push('shell', 'hilog')
  if (opts.follow !== true) args.push('-x')
  if (opts.level && /^[DIWEF]$/.test(opts.level)) args.push('-L', opts.level)
  if (opts.keyword) args.push('-e', quoteDeviceShellArg(opts.keyword))
  return args
}

/** Live `hdc ... shell hilog` stream (no `-x`). @returns {string[]} */
export function buildHdcHilogFollowArgs (opts = {}) {
  return buildHdcHilogArgs({ ...opts, follow: true })
}

/** `hdc ... shell uitest screenCap -p <devicePath>` (preferred screenshot). */
export function buildHdcScreenCapArgs (devicePath) {
  return ['shell', 'uitest', 'screenCap', '-p', String(devicePath)]
}

/** `hdc ... shell snapshot_display -f <devicePath>` (screenshot fallback). */
export function buildHdcSnapshotDisplayArgs (devicePath) {
  return ['shell', 'snapshot_display', '-f', String(devicePath)]
}

/** `hdc file recv <devicePath> <localPath>`. */
export function buildHdcFileRecvArgs (devicePath, localPath) {
  return ['file', 'recv', String(devicePath), String(localPath)]
}

/** `hdc ... shell rm -f <devicePath>` (best-effort cleanup). */
export function buildHdcFileRemoveArgs (devicePath) {
  return ['shell', 'rm', '-f', String(devicePath)]
}

/** `hdc ... shell uitest uiInput click <x> <y>`. */
export function buildHdcTapArgs (opts = {}) {
  return ['shell', 'uitest', 'uiInput', 'click', String(opts.x), String(opts.y)]
}

/** `hdc ... shell uitest uiInput swipe <x1> <y1> <x2> <y2> [speed]`. */
export function buildHdcSwipeArgs (opts = {}) {
  const args = ['shell', 'uitest', 'uiInput', 'swipe',
    String(opts.x1), String(opts.y1), String(opts.x2), String(opts.y2)]
  if (opts.speed !== undefined && opts.speed !== null && opts.speed !== '') {
    args.push(String(opts.speed))
  }
  return args
}

/** `hdc ... shell uitest uiInput text '<text>'` (device shell quoted). */
export function buildHdcTextArgs (opts = {}) {
  return ['shell', 'uitest', 'uiInput', 'text', quoteDeviceShellArg(opts.text)]
}

/**
 * `hdc ... shell hidumper -s WindowManagerService -a -a` — the window dump
 * DevEco CLI itself parses for `ui window list`.
 */
export function buildHdcWindowListArgs () {
  return ['shell', 'hidumper', '-s', 'WindowManagerService', '-a', '-a']
}

/**
 * Parse the `hidumper -s WindowManagerService -a -a` table.
 *
 * DevEco CLI's parser (verified): find the `WindowName` header, then each row
 * is `name displayId pid winId type`; stop at the blank line / dashes /
 * `Focus window` / `total window`; `Focused` = the id after `Focus window:`.
 *
 * @param {string} stdout
 * @returns {Array<{id:number,name:string,pid:number,displayId:number,type:number,focused:boolean}>}
 */
export function parseWindowManagerDump (stdout) {
  const lines = String(stdout || '').split(/\r?\n/)
  const start = lines.findIndex((l) => l.trimStart().startsWith('WindowName'))
  if (start < 0) return []
  const rows = []
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line || /^-+$/.test(line) || line.startsWith('Focus window') || line.startsWith('total window')) break
    const cols = line.split(/\s+/)
    if (cols.length < 5) continue
    const displayId = Number(cols[1])
    const pid = Number(cols[2])
    const id = Number(cols[3])
    const type = Number(cols[4])
    if (![displayId, pid, id, type].every(Number.isFinite)) continue
    rows.push({ id, name: cols[0], pid, displayId, type, focused: false })
  }
  const focusLine = lines.find((l) => l.trim().startsWith('Focus window'))
  const focusId = focusLine ? Number(focusLine.replace(/.*:\s*/, '').trim()) : NaN
  if (Number.isFinite(focusId)) {
    for (const row of rows) row.focused = row.id === focusId
  }
  return rows
}

/**
 * Device params used by the `deviceInfo` fallback (`hdc shell param get …`).
 * Values are keyed by the `const.*` system parameter names DevEco CLI reads.
 */
export const HDC_DEVICE_PARAM_KEYS = Object.freeze([
  'const.product.brand',
  'const.product.model',
  'const.product.devicetype',
  'const.ohos.apiversion',
  'const.build.characteristics',
])

/** `hdc ... shell param get <key>`. @returns {string[]} */
export function buildHdcParamArgs (key) {
  return ['shell', 'param', 'get', String(key)]
}
