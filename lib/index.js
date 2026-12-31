/**
 * dsh-linked-workspace — Host half.
 *
 * Turns connections the user already established in the SSH Manager (the
 * `dsh-ssh-tunnel` host store) or in `~/.ssh/config` into remote workspaces:
 * a persisted directory on another machine that the sidebar can browse, read
 * and edit through SFTP.
 *
 * The Host owns:
 *  - the persisted workspace registry ($DSH_HOME/linked-workspace/workspaces.json),
 *  - the SSH connection pool (one keepalive connection per host),
 *  - the JSON API the Client half calls over the DSH web server,
 *  - path containment, size limits and write-conflict detection.
 *
 * Credentials never leave this process: the client only sees host names,
 * addresses and workspace paths.
 */
import { createHash, randomUUID } from 'node:crypto'
import { chmodSync, closeSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmdirSync, rmSync, statSync, unlinkSync, watch, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import net from 'node:net'
import { appendFile, lstat, mkdir, readdir, rename, rm, stat as fsStat } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, extname, isAbsolute, join, posix, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { forgetKnownHost, listHosts, listKnownHosts, RemoteHost, SshError, writeLocalCredential } from './ssh.js'
import { renderMarkdownFragment } from './markdown.js'
import { convertOfficeToPdf, sofficePath } from './office.js'
import * as linkedFs from './linked.js'
import * as git from './git.js'

/** Plugin identity for cordis.yml rows and the client-module table. */
export const name = 'dsh-linked-workspace'

/** The web server carries the JSON API; the rest are the linked-workspace tool faces. */
export const inject = ['webServer', 'tools', 'systemPrompt', 'workingDirectory']

/**
 * Bumped whenever the Client half starts relying on a newer Host method table.
 * The Client compares this number with its own and warns when the DSH process
 * is still running an older copy of the Host — refreshing the page only swaps
 * the browser bundle, so the two halves can drift by one restart.
 */
const API_REVISION = 18

/** When this copy of the Host was loaded; shown by `meta.info`. */
const STARTED_AT = new Date().toISOString()

/** The published plugin version, read once so `meta.info` can report it. */
const PACKAGE_VERSION = (() => {
  try {
    const file = fileURLToPath(new URL('../package.json', import.meta.url))
    return JSON.parse(readFileSync(file, 'utf8')).version || ''
  } catch {
    return ''
  }
})()

const DATA_VERSION = 1
const SETTINGS_VERSION = 1
// The chat's `present` tool records the files it showed; the newest one per
// session is what the directory panel's locate button jumps to.
const lastArtifacts = new Map()

function artifactPathsOf(value, depth, out) {
  if (!value || depth > 5) return out
  if (Array.isArray(value)) {
    for (const item of value) artifactPathsOf(item, depth + 1, out)
    return out
  }
  if (typeof value !== 'object') return out
  for (const [key, item] of Object.entries(value)) {
    if (/^(path|paths|file|files|filePath|filePaths|target|targets)$/i.test(key)) {
      if (typeof item === 'string' && item.trim() !== '') out.push(item.trim())
      else if (Array.isArray(item)) artifactPathsOf(item, depth + 1, out)
    } else {
      artifactPathsOf(item, depth + 1, out)
    }
  }
  return out
}

function artifactToolName(event) {
  const candidates = [event && event.name, event && event.tool, event && event.toolName,
    event && event.data && event.data.name, event && event.data && event.data.tool]
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate !== '') return candidate
  }
  return ''
}

function rememberArtifact(sessionId, event) {
  if (typeof sessionId !== 'string' || sessionId === '') return
  if (artifactToolName(event) !== 'present') return
  const payload = (event && event.data) || (event && event.payload) || event
  const paths = artifactPathsOf(payload, 0, [])
  if (paths.length === 0) return
  lastArtifacts.set(sessionId, { path: paths[paths.length - 1], at: Date.now() })
}

const SETTINGS_DEFAULTS = Object.freeze({ editorTheme: 'github-light', editorThemeFamily: 'github', editorThemeMode: 'system', fileOpenMode: 'editor', autoSave: false, execEnabled: false, execTimeoutMs: 60000, execMaxOutputChars: 200000, execShell: '', autoPushEnabled: false, autoPushDebounceMs: 1500, revealSide: 'remote', hostKeyPolicy: 'tofu', outputEncoding: 'utf8' })
const AUTO_PUSH_DEBOUNCE_MIN = 300
const AUTO_PUSH_DEBOUNCE_MAX = 60000
/** `tofu` trusts a new host key once; `strict` refuses one it has never seen. */
const REVEAL_SIDES = new Set(['remote', 'local'])
const HOST_KEY_POLICIES = new Set(['tofu', 'strict'])
/** Command output encoding: `utf8` for POSIX hosts, `gbk` for Chinese Windows. */
const OUTPUT_ENCODINGS = new Set(['utf8', 'gbk'])
/** Exec allow-lists travel as arrays, so they are not part of the frozen defaults. */
const EMPTY_ID_LIST = Object.freeze([])
const EDITOR_THEME_FAMILIES = new Set(['github', 'solarized', 'one', 'dracula', 'monokai', 'nord', 'vscode', 'xcode', 'catppuccin', 'tokyo', 'gruvbox', 'ayu'])
const THEME_FAMILY_OF = (id) => {
  const value = String(id || '')
  if (value.startsWith('solarized')) return 'solarized'
  if (value.startsWith('one')) return 'one'
  if (value.startsWith('dracula')) return 'dracula'
  if (value.startsWith('monokai')) return 'monokai'
  if (value.startsWith('nord')) return 'nord'
  if (value.startsWith('vs-')) return 'vscode'
  if (value.startsWith('xcode')) return 'xcode'
  if (value.startsWith('catppuccin')) return 'catppuccin'
  if (value.startsWith('tokyo')) return 'tokyo'
  if (value.startsWith('gruvbox')) return 'gruvbox'
  if (value.startsWith('ayu')) return 'ayu'
  return 'github'
}
const EDITOR_THEME_MODES = new Set(['system', 'light', 'dark'])
const LIGHT_EDITOR_THEMES = new Set(['github-light', 'solarized-light', 'xcode-light', 'tokyo-night-light', 'gruvbox-light', 'ayu-light'])
const LEGACY_THEME_MIGRATION = 'github-dark'
const FILE_OPEN_MODES = new Set(['editor', 'system', 'copy'])
const WORKSPACE_TITLE_PREFIX = '⇄ '
const LINKED_TOOL_NAME = 'linked_workspace'
const LINKED_PROMPT_SECTION = 'tool:linked-workspace'
const REMOTE_TOOL_NAME = 'remote_workspace'
const REMOTE_PROMPT_SECTION = 'tool:remote-workspace'
const LINKED_READ_CAP = 512 * 1024
const LINKED_SYNC_FILES = 500
const LINKED_SYNC_BYTES = 50 * 1024 * 1024
const LINKED_SYNC_FILE = 20 * 1024 * 1024
const LINKED_SYNC_EXCLUDES = new Set(['.git', 'node_modules', '__pycache__', '.conda', '.venv', '.mypy_cache', '.pytest_cache', '.ipynb_checkpoints', '.ruff_cache'])
const LINKED_SYNC_TIMEOUT_MS = 30_000
const LINKED_SYNC_MAX_DEPTH = 24
const LINKED_OPEN_FILE_CAP = 64 * 1024 * 1024
const MAX_BODY_BYTES = 16 * 1024 * 1024
const EDITABLE_LIMIT = 2 * 1024 * 1024
const PEEK_LIMIT = 512 * 1024
const READ_CAP = 8 * 1024 * 1024
// A read-only page preview (the sandboxed iframe) can afford more than the
// editor ceiling: the bytes never enter the draft, they are only forwarded once.
const PREVIEW_CAP = 16 * 1024 * 1024
const MAX_WRITE_BYTES = 8 * 1024 * 1024
const MAX_MEDIA_BYTES = 24 * 1024 * 1024
// Inline previews carry a base64 copy inside a JS string, so they are capped
// well below the hard media limit; past this the viewer points at the download.
const MAX_INLINE_IMAGE_BYTES = 8 * 1024 * 1024
// ── remote command execution (0.17.0) ───────────────────────────────────────/** Longest command line accepted; anything longer is almost always a paste error. */
const EXEC_MAX_COMMAND = 8000
const EXEC_TIMEOUT_DEFAULT = 60_000
const EXEC_TIMEOUT_MAX = 600_000
const EXEC_OUTPUT_DEFAULT = 200_000
const EXEC_OUTPUT_MAX = 400_000
const EXEC_OUTPUT_HEAD = 4000
const EXEC_AUDIT_NAME = 'exec-audit.jsonl'
const EXEC_AUDIT_MAX_BYTES = 5 * 1024 * 1024
const EXEC_SHELL_RE = /^[\w./-]{1,200}$/
const IMAGE_MIME = Object.freeze({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
})
// Types the read-only byte route may serve. Anything else falls back to
// application/octet-stream, which the browser downloads rather than renders.
const RAW_MIME = Object.freeze({
  ...IMAGE_MIME,
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jsonl': 'application/x-ndjson; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.markdown': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.tsv': 'text/tab-separated-values; charset=utf-8',
  '.pdf': 'application/pdf',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
})
const RAW_PREFIX = '/dsh-linked-workspace/fs'
const CACHE_PREFIX = '/dsh-linked-workspace/cache'
const RAW_CHUNK = 1024 * 1024
const RAW_CACHE_NAME = /^[0-9a-f]{40}\.pdf$/
const MAX_NAME_LENGTH = 120
const CONNECT_TIMEOUT_MS = 20_000
const OP_TIMEOUT_MS = 60_000
// A failed probe only describes the moment it ran: a socket that never came up
// says nothing about the next request, which dials again. After this window the
// state degrades to "unknown" so a single glitch cannot paint a workspace red
// for the rest of the session. A live connection is different — when it drops,
// noteConnectionLost() records that, and the next success clears it.
const STATUS_TTL_MS = 60_000
// Directory listings are paged so a folder with tens of thousands of entries
// cannot stall the Host or flood the renderer.
const LIST_PAGE_SIZE = 500
const LIST_PAGE_MAX = 5000
// SFTP readdir has no paging, so a directory is always read in one call. A
// freshly read listing is kept briefly so "load more" does not repeat the same
// expensive scan; a first page (offset 0) is always re-read.
const LISTING_CACHE_TTL_MS = 5000
const LISTING_CACHE_LIMIT = 128
const listingCache = new Map()
const listingCacheKey = (scope, target) => `${scope.kind === 'linked' ? 'L' : 'W'}:${scope.id}:${target}`
const rememberListing = (key, listing) => {
  listingCache.delete(key)
  listingCache.set(key, { at: Date.now(), listing })
  while (listingCache.size > LISTING_CACHE_LIMIT) {
    listingCache.delete(listingCache.keys().next().value)
  }
}
// Every mutation clears the cache; the counter lets the client notice that a
// listing changed underneath it (a rename made by an agent session, an upload
// from another window) without having to poll the tree itself.
let listingsGeneration = 0
const forgetListings = () => {
  listingsGeneration += 1
  listingCache.clear()
}

/** Clamp a requested page window to the listing limits. */
const pageWindow = (params = {}, total = 0) => {
  const limit = Math.min(Math.max(Number(params.limit) || LIST_PAGE_SIZE, 1), LIST_PAGE_MAX)
  const offset = Math.min(Math.max(Number(params.offset) || 0, 0), Math.max(total, 0))
  return { limit, offset }
}

const LOG_PREFIX = '[dsh-linked-workspace]'

// ── errors ──────────────────────────────────────────────────────────────────

const ERROR_STATUS = {
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  SSH_CONNECT: 502,
  AUTH_FAILED: 401,
  HOST_KEY_MISMATCH: 409,
  HOST_KEY_UNKNOWN: 409,
  TIMEOUT: 408,
  FS_NOT_FOUND: 404,
  FS_PERMISSION: 403,
  FS_IS_DIR: 400,
  FS_NOT_DIR: 400,
  FS_TOO_LARGE: 413,
  FS_INCOMPLETE: 500,
  FS_EXISTS: 409,
  CONFLICT: 409,
  INTERNAL: 500,
  // 0.17.0 — remote command execution
  EXEC_DISABLED: 403,
  EXEC_HOST_NOT_ALLOWED: 403,
  EXEC_WORKSPACE_NOT_ALLOWED: 403,
  EXEC_TIMEOUT: 504,
  EXEC_FAILED: 502,
}

class ApiError extends Error {
  constructor(code, message, status) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status ?? ERROR_STATUS[code] ?? 500
  }
}

function asApiError(error) {
  if (error instanceof ApiError) return error
  if (error instanceof SshError) {
    return new ApiError(error.code || 'INTERNAL', error.message || String(error), error.status)
  }
  const message = error && error.message ? error.message : String(error)
  return new ApiError('INTERNAL', message)
}

// ── small utilities ─────────────────────────────────────────────────────────

function log(level, message) {
  const line = `${LOG_PREFIX} ${message}`
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.log(line)
}

function dshHome() {
  if (process.env.DSH_HOME && process.env.DSH_HOME !== '') return process.env.DSH_HOME
  return join(homedir(), '.dsh')
}

function dataDir() {
  // Testing/advanced knob; production uses the profile's DSH home. The legacy
  // variable name keeps older test scripts working.
  const override = process.env.DSH_LINKED_WORKSPACE_HOME || process.env.DSH_REMOTE_WORKSPACE_HOME
  if (override && override !== '') return override
  return join(dshHome(), 'linked-workspace')
}

/**
 * Rename the 0.1/0.2 data directory on first run after the plugin rename.
 * The registry, known hosts and settings are plain JSON, so a rename (falling
 * back to a recursive copy) preserves every configured workspace.
 */
function migrateLegacyDataDir(dir) {
  if (process.env.DSH_LINKED_WORKSPACE_HOME || process.env.DSH_REMOTE_WORKSPACE_HOME) return
  const legacy = join(dshHome(), 'remote-workspace')
  if (!existsSync(legacy) || existsSync(dir)) return
  try {
    mkdirSync(dirname(dir), { recursive: true })
    renameSync(legacy, dir)
    log('info', 'migrated data directory remote-workspace -> linked-workspace')
  } catch (error) {
    try {
      cpSync(legacy, dir, { recursive: true })
      log('info', `copied legacy data directory (rename failed: ${error && error.message ? error.message : error})`)
    } catch (copyError) {
      log('warn', `legacy data migration failed: ${copyError && copyError.message ? copyError.message : copyError}`)
    }
  }
}

function ensureDir(dir) {
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 })
  } catch (error) {
    if (!existsSync(dir)) throw error
  }
}

/** Open one absolute local path with the OS default application (best effort). */
function openWithSystem(targetPath) {
  let child
  try {
    if (process.platform === 'win32') {
      // explorer.exe resolves the file's default application and, unlike
      // "cmd /c start", it never re-parses &, spaces or quotes in the path.
      child = spawn('explorer.exe', [targetPath], { detached: true, stdio: 'ignore', windowsHide: true })
    } else if (process.platform === 'darwin') {
      child = spawn('open', [targetPath], { detached: true, stdio: 'ignore' })
    } else {
      child = spawn('xdg-open', [targetPath], { detached: true, stdio: 'ignore' })
    }
    if (typeof child.unref === 'function') child.unref()
    return true
  } catch (error) {
    log('warn', `cannot open ${targetPath}: ${error && error.message ? error.message : error}`)
    return false
  }
}

// Same idea for a URL: rundll32 hands it to the registered protocol handler
// without a shell, so nothing re-parses "&" or spaces inside the link.
function openUrlWithSystem(url) {
  let child
  try {
    if (process.platform === 'win32') {
      child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore', windowsHide: true })
    } else if (process.platform === 'darwin') {
      child = spawn('open', [url], { detached: true, stdio: 'ignore' })
    } else {
      child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' })
    }
    if (typeof child.unref === 'function') child.unref()
    return true
  } catch (error) {
    log('warn', `cannot open ${url}: ${error && error.message ? error.message : error}`)
    return false
  }
}

/** Spawn a detached console process and report whether the executable started. */
function launchDetached(command, args, extra = {}) {
  return new Promise((resolveLaunch) => {
    let child
    try {
      child = spawn(command, args, { detached: true, stdio: 'ignore', ...extra })
    } catch {
      resolveLaunch(false)
      return
    }
    let settled = false
    child.once('error', () => {
      if (settled) return
      settled = true
      resolveLaunch(false)
    })
    child.once('spawn', () => {
      if (settled) return
      settled = true
      try { child.unref() } catch { /* already detached */ }
      resolveLaunch(true)
    })
  })
}

function quotePosix(text) {
  return `'${String(text).replace(/'/g, `'\\''`)}'`
}

function quotePowerShell(text) {
  return `'${String(text).replace(/'/g, "''")}'`
}

function quoteAppleScript(text) {
  return `"${String(text).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

function remoteTerminalCommand(remotePath) {
  return `cd ${quotePosix(remotePath)} && exec bash -l`
}

function sshTarget(host, username) {
  return `${username || ''}@${host}`
}

/** Open a local terminal whose working directory is `dir`. */
async function openLocalTerminal(dir) {
  if (process.platform === 'win32') {
    if (await launchDetached('wt.exe', ['-d', dir], { windowsHide: false })) return true
    const script = `Set-Location -LiteralPath ${quotePowerShell(dir)}`
    return launchDetached('powershell.exe', ['-NoLogo', '-NoExit', '-Command', script], { windowsHide: false })
  }
  if (process.platform === 'darwin') {
    return launchDetached('open', ['-a', 'Terminal', dir])
  }
  if (await launchDetached('x-terminal-emulator', [`--working-directory=${dir}`])) return true
  return launchDetached('gnome-terminal', [`--working-directory=${dir}`])
}

/** Open a terminal that SSHes into `host` and cd's to `remotePath`. */
async function openRemoteTerminal(host, port, username, remotePath) {
  const target = sshTarget(host, username)
  const command = remoteTerminalCommand(remotePath)
  if (!username) return false
  if (process.platform === 'win32') {
    const sshArgs = ['-p', String(port || 22), '-t', `${username}@${host}`, command]
    if (await launchDetached('wt.exe', ['new-tab', '--', 'ssh.exe', ...sshArgs], { windowsHide: false })) return true
    const script = `& ssh.exe -p ${Number(port) || 22} -t ${quotePowerShell(`${username}@${host}`)} ${quotePowerShell(command)}`
    return launchDetached('powershell.exe', ['-NoLogo', '-NoExit', '-Command', script], { windowsHide: false })
  }
  if (process.platform === 'darwin') {
    const line = `ssh -p ${Number(port) || 22} -t ${target} ${command}`
    return launchDetached('osascript', ['-e', `tell application "Terminal" to do script ${quoteAppleScript(line)}`])
  }
  const sshArgs = ['-p', String(port || 22), '-t', target, command]
  if (await launchDetached('x-terminal-emulator', ['-e', 'ssh', ...sshArgs])) return true
  return launchDetached('gnome-terminal', ['--', 'ssh', ...sshArgs])
}

function readJsonFile(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

function writeJsonAtomic(file, value, mode) {
  ensureDir(dirname(file))
  const temp = `${file}.${randomUUID()}.tmp`
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: mode ?? 0o600 })
  try {
    chmodSync(temp, mode ?? 0o600)
  } catch {
    /* best effort (Windows) */
  }
  renameSync(temp, file)
}

/** Strip a trailing slash, keep '/' itself. */
function trimSlash(path) {
  if (path === '/') return path
  return path.replace(/\/+$/, '') || '/'
}

function isInside(root, target) {
  const base = trimSlash(root)
  const next = trimSlash(target)
  if (base === '/') return next.startsWith('/')
  return next === base || next.startsWith(`${base}/`)
}

function isInsideLocal(root, target) {
  const base = resolve(root)
  const next = resolve(target)
  return next === base || next.startsWith(`${base}${sep}`)
}

function withTimeout(promise, ms, label) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new ApiError('TIMEOUT', `${label} timed out after ${Math.round(ms / 1000)}s`)), ms)
    if (typeof timer.unref === 'function') timer.unref()
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > MAX_BODY_BYTES) throw new ApiError('BAD_REQUEST', 'request body too large', 413)
    chunks.push(buffer)
  }
  if (size === 0) return {}
  const text = Buffer.concat(chunks).toString('utf8')
  try {
    const value = JSON.parse(text)
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('not an object')
    }
    return value
  } catch {
    throw new ApiError('BAD_REQUEST', 'invalid JSON body')
  }
}

// ── settings ────────────────────────────────────────────────────────────────

function isThemeId(value) {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,39}$/.test(value)
}

/** Keeps only non-empty strings, trims them and drops duplicates. */
function normalizeIdList(value) {
  if (!Array.isArray(value)) return []
  const seen = new Set()
  const out = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    const id = item.trim()
    if (id === '' || seen.has(id)) continue
    seen.add(id)
    out.push(id)
    if (out.length >= 200) break
  }
  return out
}

function clampInt(value, min, max, fallback) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.round(number)))
}

/** Same idea as normalizeIdList, for the auto-push include/exclude patterns. */
function normalizeStringList(value) {
  if (!Array.isArray(value)) return []
  const seen = new Set()
  const out = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    const pattern = item.trim()
    if (pattern === '' || seen.has(pattern)) continue
    seen.add(pattern)
    out.push(pattern)
    if (out.length >= 100) break
  }
  return out
}

class SettingsStore {
  constructor(file) {
    this.file = file
    this.value = { ...SETTINGS_DEFAULTS, execHostIds: [], execWorkspaceIds: [], autoPushInclude: [], autoPushExclude: [], extraRoots: [] }
    const raw = readJsonFile(file, { version: SETTINGS_VERSION, settings: {} })
    const settings = raw && typeof raw === 'object' && raw.settings && typeof raw.settings === 'object'
      ? raw.settings
      : raw
    if (settings && typeof settings === 'object' && isThemeId(settings.editorTheme)) {
      this.value.editorTheme = settings.editorTheme
    }
    if (settings && typeof settings === 'object' && FILE_OPEN_MODES.has(settings.fileOpenMode)) {
      this.value.fileOpenMode = settings.fileOpenMode
    }
    if (settings && typeof settings === 'object' && typeof settings.execEnabled === 'boolean') {
      this.value.execEnabled = settings.execEnabled
    }
    if (settings && typeof settings === 'object') {
      this.value.execHostIds = normalizeIdList(settings.execHostIds)
      this.value.execWorkspaceIds = normalizeIdList(settings.execWorkspaceIds)
      if (settings.execTimeoutMs !== undefined) {
        this.value.execTimeoutMs = clampInt(settings.execTimeoutMs, 1000, EXEC_TIMEOUT_MAX, EXEC_TIMEOUT_DEFAULT)
      }
      if (settings.execMaxOutputChars !== undefined) {
        this.value.execMaxOutputChars = clampInt(settings.execMaxOutputChars, 1000, EXEC_OUTPUT_MAX, EXEC_OUTPUT_DEFAULT)
      }
      if (typeof settings.execShell === 'string' && (settings.execShell === '' || EXEC_SHELL_RE.test(settings.execShell))) {
        this.value.execShell = settings.execShell
      }
    }
    if (settings && typeof settings === 'object' && typeof settings.autoSave === 'boolean') {
      this.value.autoSave = settings.autoSave
    }
    if (settings && typeof settings === 'object' && typeof settings.autoPushEnabled === 'boolean') {
      this.value.autoPushEnabled = settings.autoPushEnabled
    }
    if (settings && typeof settings === 'object') {
      if (settings.autoPushDebounceMs !== undefined) {
        this.value.autoPushDebounceMs = clampInt(settings.autoPushDebounceMs, AUTO_PUSH_DEBOUNCE_MIN, AUTO_PUSH_DEBOUNCE_MAX, SETTINGS_DEFAULTS.autoPushDebounceMs)
      }
      this.value.autoPushInclude = normalizeStringList(settings.autoPushInclude)
      this.value.autoPushExclude = normalizeStringList(settings.autoPushExclude)
      this.value.extraRoots = normalizeStringList(settings.extraRoots)
    }
    if (settings && typeof settings === 'object' && REVEAL_SIDES.has(settings.revealSide)) {
      this.value.revealSide = settings.revealSide
    }
    if (settings && typeof settings === 'object' && HOST_KEY_POLICIES.has(settings.hostKeyPolicy)) {
      this.value.hostKeyPolicy = settings.hostKeyPolicy
    }
    if (settings && typeof settings === 'object' && OUTPUT_ENCODINGS.has(settings.outputEncoding)) {
      this.value.outputEncoding = settings.outputEncoding
    }
    if (settings && typeof settings === 'object' && settings.themeExplicit === true) {
      this.themeExplicit = true
    }
    if (settings && typeof settings === 'object' && EDITOR_THEME_FAMILIES.has(settings.editorThemeFamily)) {
      this.value.editorThemeFamily = settings.editorThemeFamily
    } else if (raw && settings && typeof settings === 'object') {
      this.value.editorThemeFamily = THEME_FAMILY_OF(settings.editorTheme)
    }
    if (settings && typeof settings === 'object' && EDITOR_THEME_MODES.has(settings.editorThemeMode)) {
      this.value.editorThemeMode = settings.editorThemeMode
    } else if (raw && settings && typeof settings === 'object') {
      // 0.5.1: theme selection is a mode (system/light/dark) now. An old
      // explicit theme keeps its light/dark nature; the old implicit default
      // becomes "system".
      this.value.editorThemeMode = settings.themeExplicit === true
        ? (LIGHT_EDITOR_THEMES.has(settings.editorTheme) ? 'light' : 'dark')
        : 'system'
    }
    // 0.5.0: the default editor theme became GitHub Light. Existing settings
    // that still carry the old implicit dark default are migrated once; a
    // theme the user picked explicitly is preserved.
    if (raw && settings && settings.editorTheme === LEGACY_THEME_MIGRATION && settings.themeExplicit !== true) {
      this.value.editorTheme = SETTINGS_DEFAULTS.editorTheme
      writeJsonAtomic(this.file, { version: SETTINGS_VERSION, settings: { ...this.value, themeExplicit: false } })
    }
  }

  get() {
    return {
      ...this.value,
      execHostIds: this.value.execHostIds ? this.value.execHostIds.slice() : [],
      execWorkspaceIds: this.value.execWorkspaceIds ? this.value.execWorkspaceIds.slice() : [],
      autoPushInclude: this.value.autoPushInclude ? this.value.autoPushInclude.slice() : [],
      autoPushExclude: this.value.autoPushExclude ? this.value.autoPushExclude.slice() : [],
      extraRoots: this.value.extraRoots ? this.value.extraRoots.slice() : [],
    }
  }

  update(patch = {}) {
    if (patch && typeof patch === 'object' && patch.editorTheme !== undefined) {
      if (!isThemeId(patch.editorTheme)) throw new ApiError('BAD_REQUEST', '编辑器主题无效')
      this.value.editorTheme = patch.editorTheme
      this.themeExplicit = true
      if (patch.editorThemeMode === undefined) {
        this.value.editorThemeMode = LIGHT_EDITOR_THEMES.has(patch.editorTheme) ? 'light' : 'dark'
      }
    }
    if (patch && typeof patch === 'object' && patch.editorThemeFamily !== undefined) {
      if (!EDITOR_THEME_FAMILIES.has(patch.editorThemeFamily)) throw new ApiError('BAD_REQUEST', '编辑器主题无效')
      this.value.editorThemeFamily = patch.editorThemeFamily
    }
    if (patch && typeof patch === 'object' && patch.editorThemeMode !== undefined) {
      if (!EDITOR_THEME_MODES.has(patch.editorThemeMode)) throw new ApiError('BAD_REQUEST', '编辑器主题模式无效')
      this.value.editorThemeMode = patch.editorThemeMode
    }
    if (patch && typeof patch === 'object' && patch.fileOpenMode !== undefined) {
      if (!FILE_OPEN_MODES.has(patch.fileOpenMode)) throw new ApiError('BAD_REQUEST', '文件打开方式无效')
      this.value.fileOpenMode = patch.fileOpenMode
    }
    if (patch && typeof patch === 'object' && patch.autoSave !== undefined) {
      if (typeof patch.autoSave !== 'boolean') throw new ApiError('BAD_REQUEST', '自动保存设置无效')
      this.value.autoSave = patch.autoSave
    }
    if (patch && typeof patch === 'object' && patch.hostKeyPolicy !== undefined) {
      if (!HOST_KEY_POLICIES.has(patch.hostKeyPolicy)) throw new ApiError('BAD_REQUEST', '主机密钥策略无效')
      this.value.hostKeyPolicy = patch.hostKeyPolicy
    }
    if (patch && typeof patch === 'object' && patch.outputEncoding !== undefined) {
      if (!OUTPUT_ENCODINGS.has(patch.outputEncoding)) throw new ApiError('BAD_REQUEST', '输出编码无效')
      this.value.outputEncoding = patch.outputEncoding
    }
    if (patch && typeof patch === 'object' && patch.execEnabled !== undefined) {
      if (typeof patch.execEnabled !== 'boolean') throw new ApiError('BAD_REQUEST', '远端命令执行设置无效')
      this.value.execEnabled = patch.execEnabled
    }
    if (patch && typeof patch === 'object' && patch.execHostIds !== undefined) {
      if (!Array.isArray(patch.execHostIds)) throw new ApiError('BAD_REQUEST', '执行白名单必须是主机 id 数组')
      this.value.execHostIds = normalizeIdList(patch.execHostIds)
    }
    if (patch && typeof patch === 'object' && patch.execWorkspaceIds !== undefined) {
      if (!Array.isArray(patch.execWorkspaceIds)) throw new ApiError('BAD_REQUEST', '执行白名单必须是工作区 id 数组')
      this.value.execWorkspaceIds = normalizeIdList(patch.execWorkspaceIds)
    }
    if (patch && typeof patch === 'object' && patch.execTimeoutMs !== undefined) {
      this.value.execTimeoutMs = clampInt(patch.execTimeoutMs, 1000, EXEC_TIMEOUT_MAX, EXEC_TIMEOUT_DEFAULT)
    }
    if (patch && typeof patch === 'object' && patch.execMaxOutputChars !== undefined) {
      this.value.execMaxOutputChars = clampInt(patch.execMaxOutputChars, 1000, EXEC_OUTPUT_MAX, EXEC_OUTPUT_DEFAULT)
    }
    if (patch && typeof patch === 'object' && patch.execShell !== undefined) {
      if (typeof patch.execShell !== 'string' || (patch.execShell !== '' && !EXEC_SHELL_RE.test(patch.execShell))) {
        throw new ApiError('BAD_REQUEST', '解释器路径无效')
      }
      this.value.execShell = patch.execShell
    }
    if (patch && typeof patch === 'object' && patch.autoPushEnabled !== undefined) {
      if (typeof patch.autoPushEnabled !== 'boolean') throw new ApiError('BAD_REQUEST', '自动推送设置无效')
      this.value.autoPushEnabled = patch.autoPushEnabled
    }
    if (patch && typeof patch === 'object' && patch.autoPushDebounceMs !== undefined) {
      this.value.autoPushDebounceMs = clampInt(patch.autoPushDebounceMs, AUTO_PUSH_DEBOUNCE_MIN, AUTO_PUSH_DEBOUNCE_MAX, SETTINGS_DEFAULTS.autoPushDebounceMs)
    }
    if (patch && typeof patch === 'object' && patch.autoPushInclude !== undefined) {
      if (!Array.isArray(patch.autoPushInclude)) throw new ApiError('BAD_REQUEST', '自动推送包含列表必须是字符串数组')
      this.value.autoPushInclude = normalizeStringList(patch.autoPushInclude)
    }
    if (patch && typeof patch === 'object' && patch.autoPushExclude !== undefined) {
      if (!Array.isArray(patch.autoPushExclude)) throw new ApiError('BAD_REQUEST', '自动推送排除列表必须是字符串数组')
      this.value.autoPushExclude = normalizeStringList(patch.autoPushExclude)
    }
    if (patch && typeof patch === 'object' && patch.revealSide !== undefined) {
      if (!REVEAL_SIDES.has(patch.revealSide)) throw new ApiError('BAD_REQUEST', '产物默认打开位置无效')
      this.value.revealSide = patch.revealSide
    }
    if (patch && typeof patch === 'object' && patch.extraRoots !== undefined) {
      if (!Array.isArray(patch.extraRoots)) throw new ApiError('BAD_REQUEST', '额外根目录必须是字符串数组')
      this.value.extraRoots = normalizeStringList(patch.extraRoots)
    }
    writeJsonAtomic(this.file, { version: SETTINGS_VERSION, settings: { ...this.value, themeExplicit: this.themeExplicit === true } })
    return this.get()
  }
}

// ── remote workspaces ───────────────────────────────────────────────────────

/**
 * RemoteWorkspaceStore manages remote workspaces: SSH-backed directories that
 * can host DSH sessions without a paired local folder. Each remote workspace
 * maintains a placeholder directory for occupancy records and references a
 * registered DSH workspace created via ensureDshWorkspace.
 */
class RemoteWorkspaceStore {
  constructor(registryFile) {
    this.file = registryFile
    this.records = new Map()
    const raw = readJsonFile(registryFile, { version: 1, remoteWorkspaces: [] })
    const list = raw && Array.isArray(raw.remoteWorkspaces) ? raw.remoteWorkspaces : []
    for (const item of list) {
      if (!item || typeof item !== 'object') continue
      if (typeof item.id !== 'string' || item.id === '') continue
      if (typeof item.hostId !== 'string' || item.hostId === '') continue
      if (typeof item.remotePath !== 'string' || item.remotePath === '') continue
      if (typeof item.placeholderPath !== 'string' || item.placeholderPath === '') continue
      this.records.set(item.id, {
        id: item.id,
        hostId: item.hostId,
        remotePath: item.remotePath,
        placeholderPath: item.placeholderPath,
        name: typeof item.name === 'string' ? item.name : '',
        workspaceId: typeof item.workspaceId === 'string' ? item.workspaceId : '',
        hostSnapshot: item.hostSnapshot && typeof item.hostSnapshot === 'object' ? item.hostSnapshot : null,
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
      })
    }
  }

  list() {
    return Array.from(this.records.values())
  }

  get(id) {
    return this.records.get(id) || null
  }

  add(record) {
    if (!record || typeof record !== 'object') throw new ApiError('BAD_REQUEST', 'invalid record')
    if (typeof record.id !== 'string' || record.id === '') throw new ApiError('BAD_REQUEST', 'id is required')
    if (this.records.has(record.id)) throw new ApiError('BAD_REQUEST', 'id already exists')
    if (typeof record.hostId !== 'string' || record.hostId === '') throw new ApiError('BAD_REQUEST', 'hostId is required')
    if (typeof record.remotePath !== 'string' || record.remotePath === '') throw new ApiError('BAD_REQUEST', 'remotePath is required')
    if (typeof record.placeholderPath !== 'string' || record.placeholderPath === '') {
      throw new ApiError('BAD_REQUEST', 'placeholderPath is required')
    }
    const entry = {
      id: record.id,
      hostId: record.hostId,
      remotePath: record.remotePath,
      placeholderPath: record.placeholderPath,
      name: typeof record.name === 'string' ? record.name : '',
      workspaceId: typeof record.workspaceId === 'string' ? record.workspaceId : '',
      hostSnapshot: record.hostSnapshot && typeof record.hostSnapshot === 'object' ? record.hostSnapshot : null,
      createdAt: typeof record.createdAt === 'number' ? record.createdAt : Date.now(),
    }
    this.records.set(entry.id, entry)
    this.save()
    return entry
  }

  update(id, patch) {
    const record = this.records.get(id)
    if (!record) throw new ApiError('NOT_FOUND', 'remote workspace not found')
    if (patch.name !== undefined) {
      if (typeof patch.name !== 'string') throw new ApiError('BAD_REQUEST', 'name must be a string')
      record.name = patch.name
    }
    if (patch.workspaceId !== undefined) {
      if (typeof patch.workspaceId !== 'string') throw new ApiError('BAD_REQUEST', 'workspaceId must be a string')
      record.workspaceId = patch.workspaceId
    }
    if (patch.hostSnapshot !== undefined) {
      record.hostSnapshot = patch.hostSnapshot && typeof patch.hostSnapshot === 'object' ? patch.hostSnapshot : null
    }
    this.save()
    return record
  }

  remove(id) {
    const record = this.records.get(id)
    if (!record) throw new ApiError('NOT_FOUND', 'remote workspace not found')
    this.records.delete(id)
    this.save()
    return record
  }

  findByPlaceholder(placeholderPath) {
    const wanted = linkedFs.localPathKey(placeholderPath)
    if (wanted === '') return null
    for (const record of this.records.values()) {
      if (linkedFs.localPathKey(record.placeholderPath) === wanted) return record
    }
    return null
  }

  save() {
    const list = Array.from(this.records.values())
    writeJsonAtomic(this.file, { version: 1, remoteWorkspaces: list })
  }
}

// ── local filesystem helpers ────────────────────────────────────────────────

function mapLocalFsError(error, fallback = 'INTERNAL') {
  const code = error && error.code
  if (code === 'ENOENT') return new ApiError('FS_NOT_FOUND', '本地路径不存在')
  if (code === 'EACCES' || code === 'EPERM') return new ApiError('FS_PERMISSION', '没有权限访问本地路径')
  if (code === 'ENOTDIR') return new ApiError('FS_NOT_DIR', '本地路径不是目录')
  if (code === 'EEXIST') return new ApiError('FS_EXISTS', '同名文件或文件夹已存在')
  return new ApiError(fallback, error && error.message ? error.message : String(error))
}

/** Directories first, then a case-insensitive name order (matches the remote listing). */
function compareLocalEntries(left, right) {
  const rankLeft = left.type === 'dir' ? 0 : 1
  const rankRight = right.type === 'dir' ? 0 : 1
  if (rankLeft !== rankRight) return rankLeft - rankRight
  return left.name.localeCompare(right.name, undefined, { sensitivity: 'base' })
}

/**
 * Fill in the size and mtime a row shows, and for a symlink also what it
 * points at. A link whose target is gone keeps `type: "symlink"` with
 * `linkTarget: "broken"`, so it stays visible and can be deleted.
 */
async function describeLocalEntry(entry) {
  let stat
  try {
    stat = await lstat(entry.path)
  } catch {
    return null
  }
  const described = { ...entry, size: stat.size, mtime: stat.mtimeMs }
  if (entry.type !== 'symlink') return described
  try {
    const followed = await fsStat(entry.path)
    described.linkTarget = followed.isDirectory() ? 'dir' : 'file'
  } catch {
    described.linkTarget = 'broken'
  }
  return described
}

/**
 * Read at most `maxBytes` from the start of a local file.
 * Unlike readFileSync this never maps the whole file, so a peek at a huge
 * (or larger-than-2-GiB) file stays cheap.
 */
function readHeadSync(absolute, maxBytes) {
  const fd = openSync(absolute, 'r')
  try {
    const buffer = Buffer.allocUnsafe(Math.max(1, Math.min(maxBytes, 16 * 1024 * 1024)))
    let filled = 0
    while (filled < buffer.length) {
      const read = readSync(fd, buffer, filled, buffer.length - filled, filled)
      if (read <= 0) break
      filled += read
    }
    return buffer.subarray(0, filled)
  } finally {
    closeSync(fd)
  }
}

function localDrives() {
  if (process.platform !== 'win32') return []
  const drives = []
  for (let code = 65; code <= 90; code += 1) {
    const letter = String.fromCharCode(code)
    const root = letter + ':\\'
    try {
      if (existsSync(root)) drives.push({ name: `${letter}:`, path: root })
    } catch {
      /* inaccessible drive */
    }
  }
  return drives
}

async function localBrowse(rawPath) {
  const home = homedir()
  const requested = typeof rawPath === 'string' ? rawPath.trim() : ''
  const target = requested === '' ? home : resolve(requested)
  if (!isAbsolute(target)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
  let info
  try {
    info = await fsStat(target)
  } catch (error) {
    throw mapLocalFsError(error)
  }
  if (!info.isDirectory()) throw new ApiError('FS_NOT_DIR', '本地路径不是目录')
  let rawEntries
  try {
    rawEntries = await readdir(target, { withFileTypes: true })
  } catch (error) {
    throw mapLocalFsError(error)
  }
  const entries = []
  for (const entry of rawEntries) {
    let isDirectory = entry.isDirectory()
    if (!isDirectory && entry.isSymbolicLink()) {
      try {
        isDirectory = (await fsStat(join(target, entry.name))).isDirectory()
      } catch {
        isDirectory = false
      }
    }
    if (!isDirectory) continue
    const name = entry.name
    if (name === '.git' || name === 'node_modules' || name === '__pycache__') continue
    entries.push({ name, path: join(target, name) })
  }
  entries.sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: 'base' }))
  const parent = dirname(target) === target ? null : dirname(target)
  return { path: target, parent, home, entries, drives: localDrives() }
}

async function localMkdir(rawPath, rawName) {
  const parent = typeof rawPath === 'string' && rawPath.trim() !== '' ? resolve(rawPath.trim()) : ''
  if (parent === '' || !isAbsolute(parent)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
  const name = typeof rawName === 'string' ? rawName.trim() : ''
  if (name === '' || name === '.' || name === '..' || /[/\\\u0000]/.test(name)) {
    throw new ApiError('BAD_REQUEST', '文件夹名称无效')
  }
  const target = join(parent, name)
  try {
    await mkdir(target)
  } catch (error) {
    throw mapLocalFsError(error)
  }
  return { path: target }
}

// ── DSH workspace registration helpers ──────────────────────────────────────

function workspacePathKey(path) {
  const normalized = resolve(String(path))
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}

/** Main directory of a registered workspace: 0.4 reads it from the default environment, older builds carry `workspace.path`. */
function workspaceMainPath(registry, workspace) {
  if (!workspace) return ''
  const environments = registry && registry.environments
  const environmentId = workspace.defaultEnvironmentId
  if (environmentId && environments && typeof environments.mainDirectory === 'function') {
    try {
      const directory = environments.mainDirectory(environmentId)
      if (typeof directory === 'string' && directory !== '') return directory
    } catch {
      // fall back to the legacy field below
    }
  }
  return typeof workspace.path === 'string' ? workspace.path : ''
}

function linkedWorkspaceTitle(name) {
  return String(name || '').trim()
}

function findWorkspaceByPath(registry, localPath) {
  if (!registry || typeof registry.list !== 'function') return undefined
  try {
    const key = workspacePathKey(localPath)
    return registry.list().find((workspace) => {
      const main = workspaceMainPath(registry, workspace)
      return main !== '' && workspacePathKey(main) === key
    })
  } catch {
    return undefined
  }
}

async function ensureDshWorkspace(registry, localPath, title) {
  if (!registry || typeof registry.create !== 'function') return undefined
  try {
    const workspace = await registry.create(localPath, title)
    return { id: String(workspace.id), title: workspace.title, path: workspaceMainPath(registry, workspace) || localPath }
  } catch (error) {
    log('warn', `DSH workspace registration failed: ${error && error.message ? error.message : error}`)
    return undefined
  }
}

async function renameDshWorkspace(ctx, workspaceId, title) {
  if (!workspaceId) return
  try {
    const controller = ctx.get('workspaceController', true)
    if (controller && typeof controller.rename === 'function') {
      await controller.rename({ workspaceId, title })
    }
  } catch (error) {
    log('warn', `DSH workspace rename failed: ${error && error.message ? error.message : error}`)
  }
}

/** Create `.local/session/` (session intermediate files) and a short README. */
async function ensureLinkedStateDirs(localPath) {
  const localDir = join(localPath, linkedFs.LINKED_DIR)
  await mkdir(join(localDir, 'session'), { recursive: true })
  const readme = join(localDir, 'README.md')
  if (existsSync(readme)) return
  const text = [
    '# dsh-linked-workspace linked workspace',
    '',
    'This directory is owned by the dsh-linked-workspace plugin.',
    '',
    '- `linked.json` — the local ⇄ remote binding manifest (host, remote root, mirror flag).',
    '- `session/` — intermediate files that sessions may need. Safe to delete while no session is running.',
    '',
    'The local workspace itself is the DSH workspace; the project files live on the SSH host.',
    'Use the `linked_workspace` tool inside a session to read, search and edit them.',
    '',
  ].join('\n')
  try {
    writeFileSync(readme, text, { encoding: 'utf8', mode: 0o600 })
  } catch (error) {
    log('warn', `cannot write .local/README.md: ${error && error.message ? error.message : error}`)
  }
}

function linkedManifestFor(record) {
  return {
    version: 1,
    linkedId: record.id,
    name: record.name,
    hostId: record.hostId,
    hostName: record.hostSnapshot && record.hostSnapshot.name,
    host: record.hostSnapshot && record.hostSnapshot.host,
    port: record.hostSnapshot && record.hostSnapshot.port,
    username: record.hostSnapshot && record.hostSnapshot.username,
    remotePath: record.remotePath,
    mirror: Boolean(record.mirror),
    createdAt: record.createdAt,
  }
}

// ── connection pool ─────────────────────────────────────────────────────────

class HostPool {
  constructor({ knownHostsFile, credentialFile, hostKeyPolicy }) {
    this.knownHostsFile = knownHostsFile
    // Secrets the user stored from the add-workspace dialog. Kept apart from the
    // SSH Manager so the plugin works without `dsh-ssh-tunnel`.
    this.credentialFile = credentialFile || null
    // Function or literal, forwarded to every RemoteHost so the trust policy is
    // decided at connect time rather than at plugin load.
    this.hostKeyPolicy = hostKeyPolicy || 'tofu'
    this.records = new Map() // hostId -> HostRecord
    this.connections = new Map() // hostId -> { authority, remote: RemoteHost }
    this.connecting = new Map() // hostId -> { authority, promise }
    this.statuses = new Map() // hostId -> { state, message?, latencyMs?, checkedAt }
  }

  setHosts(hosts) {
    this.records = new Map(hosts.map((host) => [host.id, host]))
    // Drop connections for hosts whose address changed.
    for (const [hostId, entry] of this.connections) {
      const host = this.records.get(hostId)
      const authority = host ? `${host.host}:${host.port}` : ''
      if (!host || entry.authority !== authority) {
        entry.remote.dispose().catch(() => {})
        this.connections.delete(hostId)
      }
    }
    // In-flight connects for removed or re-addressed hosts must not be reused:
    // the attempt itself notices the lost map entry and disposes its socket.
    for (const [hostId, pending] of [...this.connecting]) {
      const host = this.records.get(hostId)
      if (!host || `${host.host}:${host.port}` !== pending.authority) this.connecting.delete(hostId)
    }
  }

  host(hostId) {
    return this.records.get(hostId)
  }

  connection(hostId) {
    return this.connections.get(hostId)?.remote
  }

  status(hostId) {
    return this.statuses.get(hostId)
  }

  setStatus(hostId, status) {
    this.statuses.set(hostId, { ...status, checkedAt: Date.now() })
  }

  /**
   * Record that an established connection died on its own (network drop, server
   * restart, keepalive timeout). Callers keep working: the next request dials
   * again, and a successful connect clears the error.
   */
  noteConnectionLost(hostId, remote, reason) {
    const entry = this.connections.get(hostId)
    if (!entry || entry.remote !== remote) return
    this.connections.delete(hostId)
    const previous = this.statuses.get(hostId) || {}
    this.setStatus(hostId, {
      state: 'error',
      reason: 'lost',
      message: reason || '',
      latencyMs: previous.latencyMs,
    })
    log('warn', `SSH connection to ${entry.authority} lost: ${reason || 'closed'}`)
  }

  noteConnectionReady(hostId) {
    const previous = this.statuses.get(hostId) || {}
    if (previous.state === 'connected' && !previous.reason) return
    this.setStatus(hostId, {
      state: 'connected',
      latencyMs: previous.latencyMs,
    })
  }

  async remote(hostRecord) {
    const authority = `${hostRecord.host}:${hostRecord.port}`
    const existing = this.connections.get(hostRecord.id)
    if (existing && existing.authority === authority) {
      try {
        await existing.remote.ensureConnected()
        this.noteConnectionReady(hostRecord.id)
        return existing.remote
      } catch (error) {
        existing.remote.dispose().catch(() => {})
        this.connections.delete(hostRecord.id)
        throw error
      }
    }
    // Two concurrent first requests for one host must share one connection;
    // otherwise the second RemoteHost overwrites the map entry and the first
    // SSH socket leaks. The pending attempt is bound to the address it dials,
    // so a host edit during connect never hands the old socket to the new
    // address.
    const pending = this.connecting.get(hostRecord.id)
    if (pending && pending.authority === authority) return pending.promise
    const remote = new RemoteHost({
      host: hostRecord,
      knownHostsFile: this.knownHostsFile,
      credentialFile: this.credentialFile,
      hostKeyPolicy: this.hostKeyPolicy,
      connectTimeoutMs: CONNECT_TIMEOUT_MS,
      logger: log,
      onLost: (info) => this.noteConnectionLost(hostRecord.id, remote, info && info.reason),
    })
    const entry = { authority, remote }
    this.connections.set(hostRecord.id, entry)
    const attempt = (async () => {
      try {
        await remote.connect()
        // The host may have been removed while the socket was connecting: keep
        // the map state authoritative so the unused connection is closed.
        if (this.connections.get(hostRecord.id) !== entry) {
          remote.dispose().catch(() => {})
        } else {
          this.noteConnectionReady(hostRecord.id)
        }
        return remote
      } catch (error) {
        if (this.connections.get(hostRecord.id) === entry) this.connections.delete(hostRecord.id)
        remote.dispose().catch(() => {})
        throw error
      } finally {
        const current = this.connecting.get(hostRecord.id)
        if (current && current.promise === attempt) this.connecting.delete(hostRecord.id)
      }
    })()
    this.connecting.set(hostRecord.id, { authority, promise: attempt })
    return attempt
  }

  async disposeAll() {
    const all = [...this.connections.values()]
    this.connections.clear()
    await Promise.all(all.map((entry) => entry.remote.dispose().catch(() => {})))
  }
}

// ── Host plugin ─────────────────────────────────────────────────────────────

export function apply(ctx) {
  const dir = dataDir()
  migrateLegacyDataDir(dir)
  ensureDir(dir)
  const settingsStore = new SettingsStore(join(dir, 'settings.json'))
  /** localhost TCP tunnels opened by hosts.forward (id -> { server, ... }) */
  const forwardServers = new Map()
  /** Tunnels that are still listed but have no listener right now (port taken, ...). */
  const forwardPending = new Map()
  const forwardFile = join(dir, 'forwards.json')
  const forwardView = (record) => ({
    id: record.id,
    hostId: record.hostId,
    hostName: record.hostName,
    remoteHost: record.remoteHost,
    remotePort: record.remotePort,
    localPort: record.localPort,
    startedAt: record.startedAt,
    url: `http://127.0.0.1:${record.localPort}/`,
  })
  // 0.25.0: a tunnel is a standing arrangement, not a side effect of one page
  // session. Definitions live in forwards.json and the listeners are re-bound
  // on start, so a TensorBoard URL survives a Host restart; only
  // hosts.unforward (the Stop button) takes an entry away.
  const readForwardDefs = () => {
    const data = readJsonFile(forwardFile, null)
    const list = data && Array.isArray(data.forwards) ? data.forwards : []
    return list
      .filter((item) => item && typeof item.id === 'string' && typeof item.hostId === 'string')
      .map((item) => ({
        id: item.id,
        hostId: item.hostId,
        hostName: typeof item.hostName === 'string' && item.hostName !== '' ? item.hostName : item.hostId,
        remoteHost: typeof item.remoteHost === 'string' && item.remoteHost !== '' ? item.remoteHost : '127.0.0.1',
        remotePort: clampInt(item.remotePort, 1, 65535, 0),
        localPort: clampInt(item.localPort, 0, 65535, 0),
        startedAt: clampInt(item.startedAt, 0, Number.MAX_SAFE_INTEGER, Date.now()),
      }))
      .filter((item) => item.remotePort > 0)
  }
  const forwardDefOf = (record) => ({
    id: record.id,
    hostId: record.hostId,
    hostName: record.hostName,
    remoteHost: record.remoteHost,
    remotePort: record.remotePort,
    localPort: record.localPort,
    startedAt: record.startedAt,
  })
  const saveForwardDefs = () => {
    const forwards = [
      ...[...forwardServers.values()].map(forwardDefOf),
      ...[...forwardPending.values()].map((item) => item.def),
    ]
    try {
      writeJsonAtomic(forwardFile, { version: 1, forwards })
    } catch (error) {
      log('warn', `could not save the tunnel list: ${error && error.message ? error.message : error}`)
    }
  }
  /**
   * Bind one tunnel's local listener. `eager` dials the SSH connection first so
   * the caller sees credential/host-key problems immediately; restored tunnels
   * dial on the first connection instead, so a machine that is unreachable at
   * start-up still gets its listener back.
   */
  const openForward = async (def, eager) => {
    const record = { ...def, server: null, remote: null }
    const remoteFor = async () => {
      if (record.remote) return record.remote
      const host = await findHost(record.hostId)
      record.remote = await pool.remote(host)
      return record.remote
    }
    if (eager) await remoteFor()
    const server = net.createServer((socket) => {
      remoteFor()
        .then((remote) => remote.forwardOut(record.remoteHost, record.remotePort))
        .then((channel) => {
          socket.pipe(channel).pipe(socket)
          channel.on('error', () => socket.destroy())
          socket.on('error', () => channel.destroy())
        })
        .catch((error) => {
          log('warn', `forward ${record.id} failed: ${error && error.message ? error.message : error}`)
          socket.destroy()
        })
    })
    await new Promise((resolvePromise, rejectPromise) => {
      server.once('error', rejectPromise)
      server.listen(def.localPort, '127.0.0.1', () => resolvePromise())
    }).catch((error) => {
      throw new ApiError('FORWARD_FAILED', `无法监听本地端口：${error && error.message ? error.message : error}`)
    })
    record.server = server
    record.localPort = server.address().port
    return record
  }
  const linkedStore = new linkedFs.LinkedStore(join(dir, 'linked.json'))
  const remoteStore = new RemoteWorkspaceStore(join(dir, 'remote-workspaces.json'))
  // Old "open in notepad" copies are dead weight; clear them once per start.
  // Deferred: the helper is declared further down in this function body.
  setTimeout(() => {
    sweepOpenTempCopies().catch((error) => log('warn', `could not sweep the open-file temp dir: ${error && error.message ? error.message : error}`))
  }, 0)
  // 0.5.0: mirror sync is opt-in. Records created under the old default
  // (mirror on, never explicitly chosen) are switched off once.
  for (const existing of linkedStore.list()) {
    if (existing.mirror === true && existing.syncChoice !== true) {
      try {
        linkedStore.update(existing.id, { mirror: false })
      } catch (error) {
        log('warn', `could not apply the opt-in sync default to ${existing.id}: ${error && error.message ? error.message : error}`)
      }
    }
  }
  const pool = new HostPool({
    knownHostsFile: join(dir, 'known_hosts.json'),
    credentialFile: join(dir, 'ssh-credentials.json'),
    // Read on every connection: the user can switch the policy while running.
    hostKeyPolicy: () => settingsStore.get().hostKeyPolicy,
  })

  let hostsCache = null
  let hostsRefreshedAt = 0

  const refreshHosts = async (force) => {
    if (!force && hostsCache !== null && Date.now() - hostsRefreshedAt < 15_000) return hostsCache
    try {
      const hosts = await listHosts({ credentialFile: join(dir, 'ssh-credentials.json') })
      hostsCache = hosts
      hostsRefreshedAt = Date.now()
      pool.setHosts(hosts)
      for (const host of hosts) {
        // Keep the denormalized snapshot fresh for every workspace on this host,
        // so a removed SSH host still renders with its last known address.
        const snapshot = { name: host.name, host: host.host, port: host.port, username: host.username }
        const fresh = (record) => {
          const current = record.hostSnapshot || {}
          return current.name === snapshot.name
            && current.host === snapshot.host
            && current.port === snapshot.port
            && current.username === snapshot.username
        }
        for (const record of linkedStore.list()) {
          if (record.hostId !== host.id || fresh(record)) continue
          try { linkedStore.update(record.id, { hostSnapshot: snapshot }) } catch (error) {
            log('warn', `cannot refresh host snapshot for link "${record.id}": ${error && error.message ? error.message : error}`)
          }
        }
        for (const record of remoteStore.list()) {
          if (record.hostId !== host.id || fresh(record)) continue
          try { remoteStore.update(record.id, { hostSnapshot: snapshot }) } catch (error) {
            log('warn', `cannot refresh host snapshot for remote workspace "${record.id}": ${error && error.message ? error.message : error}`)
          }
        }
      }
      return hosts
    } catch (error) {
      log('warn', `cannot read SSH hosts: ${error && error.message ? error.message : error}`)
      if (hostsCache === null) {
        hostsCache = []
        pool.setHosts([])
      }
      return hostsCache
    }
  }

  const findHost = async (hostId) => {
    await refreshHosts()
    const host = pool.host(hostId)
    if (!host) throw new ApiError('NOT_FOUND', `SSH 主机不存在或已被移除: ${hostId}`)
    return host
  }

  const connectHost = async (host) => {
    const started = Date.now()
    try {
      const remote = await pool.remote(host)
      pool.setStatus(host.id, { state: 'connected', latencyMs: Date.now() - started })
      return remote
    } catch (error) {
      const apiError = asApiError(error)
      pool.setStatus(host.id, { state: 'error', message: apiError.message })
      throw apiError
    }
  }

  const normalizeRemotePath = async (remote, rawPath) => {
    if (typeof rawPath !== 'string' || rawPath.trim() === '') {
      throw new ApiError('BAD_REQUEST', 'path is required')
    }
    let target = rawPath.trim()
    if (target === '~' || target.startsWith('~/')) {
      const home = await remote.homeDir()
      target = target === '~' ? home : posix.join(home, target.slice(2))
    }
    if (!target.startsWith('/')) throw new ApiError('BAD_REQUEST', '远程路径必须是绝对路径（以 / 开头）')
    return posix.resolve(target)
  }

  // ── linked workspaces ───────────────────────────────────────────────────

  const linkedRegistry = () => {
    try {
      return ctx.get('workspaceRegistry', true)
    } catch {
      return undefined
    }
  }

  let runningCache = { at: 0, keys: new Set() }

  /** Local directories of linked workspaces that currently own a running Session. */
  const runningLocalKeys = async () => {
    const now = Date.now()
    if (now - runningCache.at < 2500) return runningCache.keys
    const controller = ctx.get('sessionController')
    if (!controller || typeof controller.list !== 'function') return runningCache.keys
    try {
      const signal = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(4000) : undefined
      const result = await controller.list({}, signal)
      const items = result && Array.isArray(result.items) ? result.items : []
      const keys = new Set()
      for (const item of items) {
        if (item && item.running === true && typeof item.cwd === 'string' && item.cwd !== '') {
          keys.add(linkedFs.localPathKey(item.cwd))
        }
      }
      runningCache = { at: Date.now(), keys }
    } catch (error) {
      runningCache = { at: Date.now(), keys: new Set() }
    }
    return runningCache.keys
  }

  /**
   * Status as the UI should see it. A stale failure is reported as "unknown"
   * instead of "error": the connection is redialled on demand, so an old failed
   * attempt proves nothing about the workspace right now.
   */
  const hostStatusView = (hostId) => {
    const status = pool.status(hostId)
    if (!status || typeof status.state !== 'string' || status.state === '') return { state: 'idle' }
    const checkedAt = typeof status.checkedAt === 'number' ? status.checkedAt : 0
    const fresh = checkedAt > 0 && Date.now() - checkedAt <= STATUS_TTL_MS
    if (status.state === 'error' && !fresh) return { state: 'idle', checkedAt }
    return {
      state: status.state,
      ...(status.reason ? { reason: status.reason } : {}),
      ...(status.message ? { message: status.message } : {}),
      ...(typeof status.latencyMs === 'number' ? { latencyMs: status.latencyMs } : {}),
      ...(checkedAt > 0 ? { checkedAt } : {}),
    }
  }

  const describeLink = (record, runningKeys) => {
    const host = pool.host(record.hostId)
    // Skip workspaces whose host is gone from SSH config to avoid blocking
    if (!host) return null
    const snapshot = record.hostSnapshot || {}
    const workspace = findWorkspaceByPath(linkedRegistry(), record.localPath)
    return {
      id: record.id,
      name: record.name,
      localPath: record.localPath,
      hostId: record.hostId,
      hostName: host ? host.name : snapshot.name || record.hostId,
      host: host ? host.host : snapshot.host || '',
      port: host ? host.port : snapshot.port || 22,
      username: host ? host.username : snapshot.username || '',
      remotePath: record.remotePath,
      mirror: Boolean(record.mirror),
      autoPush: record.autoPush,
      running: Boolean(runningKeys && runningKeys.has(linkedFs.localPathKey(record.localPath))),
      createdAt: record.createdAt,
      workspaceId: workspace ? String(workspace.id) : null,
      workspaceTitle: workspace ? workspace.title : null,
      status: hostStatusView(record.hostId),
    }
  }

  /** A record is a remote workspace when it owns a placeholder directory, not a local path. */
  const isRemoteRecord = (record) => Boolean(record && record.placeholderPath && !record.localPath)

  const describeRemote = (record) => {
    const host = pool.host(record.hostId)
    // Skip workspaces whose host is gone from SSH config
    if (!host) return null
    const snapshot = record.hostSnapshot || {}
    return {
      id: record.id,
      name: record.name,
      hostId: record.hostId,
      hostName: host ? host.name : snapshot.name || record.hostId,
      host: host ? host.host : snapshot.host || '',
      port: host ? host.port : snapshot.port || 22,
      username: host ? host.username : snapshot.username || '',
      remotePath: record.remotePath,
      placeholderPath: record.placeholderPath,
      workspaceId: record.workspaceId || null,
      createdAt: record.createdAt,
      status: hostStatusView(record.hostId),
    }
  }

  /** Path the session runs in: the paired local directory, or the placeholder of a remote workspace. */
  const recordLocalPath = (record) => (record && (record.localPath || record.placeholderPath)) || ''

  /** Find the remote workspace whose placeholder directory contains this cwd. */
  const remoteWorkspaceByCwd = (cwd) => {
    const cwdKey = linkedFs.localPathKey(cwd)
    if (!cwdKey) return undefined
    let best
    for (const record of remoteStore.list()) {
      const key = linkedFs.localPathKey(record.placeholderPath)
      if (!key) continue
      const matches = cwdKey === key || cwdKey.startsWith(`${key}${sep}`) || cwdKey.startsWith(`${key}/`)
      if (!matches) continue
      if (!best || key.length > best.key.length) best = { record, key }
    }
    return best ? best.record : undefined
  }

  /** Strip the old "⇄ " title prefix once; the sidebar icon is replaced by CSS. */
  const migrateLinkedWorkspaceTitles = async () => {
    const registry = linkedRegistry()
    if (!registry) return
    for (const record of linkedStore.list()) {
      const workspace = findWorkspaceByPath(registry, record.localPath)
      if (!workspace) continue
      const title = typeof workspace.title === 'string' ? workspace.title : ''
      if (!title.startsWith(WORKSPACE_TITLE_PREFIX)) continue
      const stripped = title.slice(WORKSPACE_TITLE_PREFIX.length).trim() || record.name
      await renameDshWorkspace(ctx, String(workspace.id), stripped)
      log('info', `stripped legacy title prefix from linked workspace "${stripped}"`)
    }
  }

  const requireLinked = (id) => {
    const record = linkedStore.get(id)
    if (!record) throw new ApiError('NOT_FOUND', `联动工作区不存在: ${id}`)
    return record
  }

  const requireRemote = (id) => {
    const record = remoteStore.get(id)
    if (!record) throw new ApiError('NOT_FOUND', `远程工作区不存在: ${id}`)
    return record
  }

  const hostForLink = async (record) => {
    let host = pool.host(record.hostId)
    if (!host) {
      await refreshHosts(true)
      host = pool.host(record.hostId)
    }
    if (!host) {
      const snapshot = record.hostSnapshot || {}
      throw new ApiError('NOT_FOUND', `SSH 连接不可用：主机「${snapshot.name || record.hostId}」已不在 SSH 管理器中`)
    }
    return connectHost(host)
  }

  const linkedRootOf = (record) => posix.resolve(record.remotePath)

  /** Resolve a tool/API path against the remote root; absolute paths must stay inside it. */
  const linkedTarget = (record, rawPath) => {
    const root = linkedRootOf(record)
    const text = typeof rawPath === 'string' ? rawPath.trim() : ''
    if (text === '') return root
    const target = text.startsWith('/') ? posix.resolve(text) : posix.resolve(root, text)
    if (!isInside(root, target)) throw new ApiError('BAD_REQUEST', '路径超出该联动工作区的远程根目录')
    return target
  }

  const linkedRelative = (record, target) => {
    const root = linkedRootOf(record)
    if (target === root) return ''
    return target.slice(root.length + 1)
  }

  const mirrorWrite = async (record, target, data) => {
    if (!record.mirror) return
    const relative = linkedRelative(record, target)
    if (relative === '') return
    try {
      await linkedFs.writeMirrorFile(record.localPath, relative, data)
    } catch (error) {
      log('warn', `mirror write failed for ${relative}: ${error && error.message ? error.message : error}`)
    }
  }

  // ── mirror sync jobs ───────────────────────────────────────────────────

  const AUTO_SYNC_INTERVAL_MS = 5 * 60 * 1000
  const AUTO_SYNC_TICK_MS = 60 * 1000
  const autoSyncLast = new Map()

  /** Check every mirror-enabled linked workspace at most once per 5 minutes. */
  const autoSyncTick = () => {
    const now = Date.now()
    for (const record of linkedStore.list()) {
      if (record.mirror !== true) continue
      const last = autoSyncLast.get(record.id) || 0
      if (now - last < AUTO_SYNC_INTERVAL_MS) continue
      const running = syncJobs.get(record.id)
      if (running && running.state === 'running') continue
      autoSyncLast.set(record.id, now)
      try {
        startSyncJob(record, { reason: 'auto' })
        log('info', `auto sync started for "${record.name}"`)
      } catch (error) {
        log('warn', `auto sync for "${record.name}" failed to start: ${error && error.message ? error.message : error}`)
      }
    }
  }

  const syncJobs = new Map()

  const jobView = (job) => ({
    id: job.id,
    linkId: job.linkId,
    state: job.state,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    files: job.files,
    bytes: job.bytes,
    skipped: job.skipped,
    removed: job.removed,
    checked: job.checked,
    reason: job.reason,
    truncated: job.truncated,
    error: job.error,
    maxFiles: job.maxFiles,
    maxBytes: job.maxBytes,
    excludes: [...LINKED_SYNC_EXCLUDES],
  })

  const mirrorManifestPath = (record) => join(record.localPath, linkedFs.LINKED_DIR, 'mirror-manifest.json')

  const loadMirrorManifest = (record) => {
    const raw = readJsonFile(mirrorManifestPath(record), { version: 1, files: {} })
    if (raw && typeof raw === 'object' && raw.files && typeof raw.files === 'object') return raw
    return { version: 1, files: {} }
  }

  const saveMirrorManifest = (record, manifest) => {
    try {
      writeJsonAtomic(mirrorManifestPath(record), { version: 1, files: manifest.files })
    } catch (error) {
      log('warn', `cannot save mirror manifest: ${error && error.message ? error.message : error}`)
    }
  }

  /**
   * Start (or return the running) background sync. Large projects blow past any
   * single HTTP request, so the job runs detached and the UI polls its status.
   * Unchanged files (size + mtime match the recorded manifest) are skipped, so
   * repeated syncs are cheap.
   */
  const startSyncJob = (record, options = {}) => {
    if (!record.mirror) throw new ApiError('BAD_REQUEST', '该联动工作区未启用 .remote 存档；请先在设置中打开镜像')
    const running = syncJobs.get(record.id)
    // A job that is already winding down must not be handed back: turning the
    // mirror off and on again used to return the cancelled job, so the next
    // `linked.sync` reported "cancelled" without pulling anything.
    if (running && running.state === 'running' && !running.cancel) return running
    const job = {
      id: randomUUID(),
      linkId: record.id,
      state: 'running',
      startedAt: Date.now(),
      finishedAt: null,
      files: 0,
      bytes: 0,
      skipped: 0,
      removed: 0,
      checked: 0,
      walkErrors: 0,
      reason: options.reason || 'manual',
      truncated: false,
      error: null,
      cancel: false,
      maxFiles: Math.min(Math.max(Number(options.maxFiles) || LINKED_SYNC_FILES, 1), 5000),
      maxBytes: Math.min(Math.max(Number(options.maxBytes) || LINKED_SYNC_BYTES, 1024 * 1024), 500 * 1024 * 1024),
    }
    syncJobs.set(record.id, job)
    job.promise = (async () => {
      try {
        const remote = await hostForLink(record)
        const root = linkedRootOf(record)
        const manifest = loadMirrorManifest(record)
        const seen = new Set()
        const shouldStop = () => job.cancel || job.files >= job.maxFiles || job.bytes >= job.maxBytes
        const visit = async (directory, depth) => {
          // Hitting the depth limit makes the scan incomplete, exactly like the
          // file/byte caps: flag it so the removal pass is skipped and the UI
          // can say the archive is partial.
          if (depth > LINKED_SYNC_MAX_DEPTH || shouldStop()) {
            if (!job.cancel) job.truncated = true
            return
          }
          let listing
          try {
            listing = await remote.listDir(directory)
          } catch (error) {
            job.walkErrors += 1
            job.skipped += 1
            return
          }
          for (const entry of listing.entries) {
            if (shouldStop()) {
              if (!job.cancel) job.truncated = true
              return
            }
            if (entry.type === 'dir') {
              if (LINKED_SYNC_EXCLUDES.has(entry.name)) {
                job.skipped += 1
                continue
              }
              await visit(entry.path, depth + 1)
              continue
            }
            if (entry.type !== 'file' || entry.size > LINKED_SYNC_FILE) {
              job.skipped += 1
              continue
            }
            const relative = posix.relative(root, entry.path)
            if (relative === '' || relative.startsWith('..')) {
              job.skipped += 1
              continue
            }
            seen.add(relative)
            const known = manifest.files[relative]
            if (known && known.size === entry.size && known.mtime === entry.mtime) {
              job.skipped += 1
              continue
            }
            try {
              const read = await withTimeout(
                remote.readFile(entry.path, { maxBytes: Math.min(entry.size, LINKED_SYNC_FILE) }),
                LINKED_SYNC_TIMEOUT_MS,
                `sync ${relative}`,
              )
              await linkedFs.writeMirrorFile(record.localPath, relative, read.data)
              manifest.files[relative] = { size: entry.size, mtime: entry.mtime, savedAt: Date.now() }
              job.files += 1
              job.bytes += read.data.length
              if (job.files % 25 === 0) saveMirrorManifest(record, manifest)
            } catch (error) {
              job.skipped += 1
            }
          }
        }
        await visit(root, 0)
        job.checked = seen.size
        // A full, error-free scan also removes mirror files whose remote
        // counterpart disappeared, so .remote matches the remote tree.
        if (!job.cancel && !job.truncated && job.walkErrors === 0) {
          for (const relative of Object.keys(manifest.files)) {
            if (seen.has(relative)) continue
            const top = relative.split('/')[0]
            if (LINKED_SYNC_EXCLUDES.has(top)) continue
            try {
              await linkedFs.removeMirrorPath(record.localPath, relative)
              delete manifest.files[relative]
              job.removed += 1
            } catch {
              /* best effort */
            }
          }
        }
        saveMirrorManifest(record, manifest)
        job.state = job.cancel ? 'cancelled' : 'done'
      } catch (error) {
        job.state = 'error'
        job.error = error && error.message ? error.message : String(error)
        log('warn', `sync job failed: ${job.error}`)
      } finally {
        job.finishedAt = Date.now()
      }
      return jobView(job)
    })()
    job.promise.catch(() => {})
    return job
  }

  /** Find the linked workspace a session belongs to (exact cwd or a directory inside it). */
  const resolveLinkedSelection = async (args, exec) => {
    const reference = args && typeof args.workspace === 'string' ? args.workspace.trim() : ''
    if (reference !== '') {
      const direct = linkedStore.get(reference)
      if (direct) return direct
      const remoteDirect = remoteStore.get(reference)
      if (remoteDirect) return remoteDirect
      const byPath = linkedStore.findByLocalPath(reference)
      if (byPath) return byPath
      const byPlaceholder = remoteStore.findByPlaceholder(reference)
      if (byPlaceholder) return byPlaceholder
      const byName = linkedStore.list().find((record) => record.name === reference)
      if (byName) return byName
      const remoteByName = remoteStore.list().find((record) => record.name === reference)
      if (remoteByName) return remoteByName
      throw new ApiError('NOT_FOUND', `联动工作区或远程工作区不存在: ${reference}`)
    }
    if (!exec || !exec.agent) throw new ApiError('BAD_REQUEST', '需要 agent 会话或显式 workspace 参数')
    const cwd = await ctx.workingDirectory.ensure(exec.agent, exec.signal)
    const cwdKey = linkedFs.localPathKey(cwd)
    let best
    for (const record of linkedStore.list()) {
      const localKey = linkedFs.localPathKey(record.localPath)
      const matches = cwdKey === localKey || cwdKey.startsWith(`${localKey}${sep}`) || cwdKey.startsWith(`${localKey}/`)
      if (!matches) continue
      if (!best || localKey.length > best.key.length) best = { record, key: localKey }
    }
    if (best) return best.record
    // A remote-workspace session runs inside its placeholder directory; the
    // project files live on the SSH host, so the same tool actions apply.
    const remoteRecord = remoteWorkspaceByCwd(cwd)
    if (remoteRecord) return remoteRecord
    throw new ApiError('NOT_FOUND', '当前会话工作目录既不是联动工作区也不是远程工作区；先调用 action="list" 查看可用工作区，或用 workspace 参数指定')
  }

  const linkedPrompt = [
    'Remote workspaces (dsh-linked-workspace)',
    'This plugin provides two kinds of SSH-backed project:',
    '1. Linked workspace — a local directory paired with a remote directory (the local directory shows "⇄" in the sidebar). The session working directory is the LOCAL directory, while the real project files live under the REMOTE root.',
    '2. Remote workspace — a remote directory that owns a local PLACEHOLDER directory under ~/.dsh/linked-workspace/remote-placeholders/<uuid>. The session working directory is that placeholder; it stays empty, and every project file, build output and log lives on the REMOTE host.',
    `Use the \`${LINKED_TOOL_NAME}\` tool for remote files in both cases:`,
    '- action "list" returns every linked and remote workspace with its local path (or placeholder), SSH host, remote root and mirror state.',
    '- action "info" | "list_dir" | "read" | "write" | "replace" | "stat" | "mkdir" | "rename" | "delete" takes `path` relative to the remote root (or an absolute path inside it).',
    '- Writes are atomic. Pass `if_modified_since` (epoch milliseconds from a previous read/stat) to refuse a stale overwrite.',
    '- action "read_doc" returns the text of a PDF/Word/Excel/PowerPoint file; plain action "read" only returns metadata for those, so do not install a parser.',
    '- action "sync_status" reports the progress of the last "sync" job (archived/checked/skipped counts).',
    '- action "forward" opens a local TCP tunnel to a port on the host (for TensorBoard, Jupyter, a notebook preview); "forwards" lists them and "unforward" closes one.',
    '- actions "read_outside"/"write_outside"/"list_outside" reach paths outside the workspace root, but only under the extra roots configured in Settings → Linked workspaces.',
    '- action "sync" archives the remote tree into `.remote/` and only exists for a linked workspace (a remote workspace has no local copy).',
    '- action "exec" runs ONE non-interactive command on the remote host (builds, tests, logs). It only works when the user switched remote execution on and allow-listed this host/workspace; every attempt is audited.',
    '- action "references" lists workspace paths matching a query (best match first, directories marked `dir`), which is how you resolve a remote path a user mentioned by name.',
    'The workspace is resolved from the session working directory; pass `workspace` (id, local path, placeholder path or name) when working elsewhere.',
    'For a REMOTE workspace do not create project files in the placeholder and do not expect local paths to exist: read, write, build and inspect logs on the remote host, through linked_workspace actions or `ssh` when an action does not fit. Prefer action "exec" over `ssh` when it is enabled: it keeps the audit trail and the output limits.',
    'Locally installed skills (~/.dsh/skills, ~/.agents/skills) remain available; use `linked_skills` to list or read them. A linked workspace also sees the project skills of its local directory.',
    'Do not hand-edit `.remote/`; it is a mirror of the remote tree. Prefer linked_workspace over bash/read/write for anything under the remote root, and list first when unsure which workspace you are in.',
  ].join('\n')


  /** Unified remote scope: a direct remote directory or a linked workspace. */
  const requireScope = async (params = {}) => {
    if (typeof params.linkedId === 'string' && params.linkedId.trim() !== '') {
      const record = requireLinked(params.linkedId.trim())
      const remote = await hostForLink(record)
      return { kind: 'linked', record, remote, root: linkedRootOf(record), id: record.id }
    }
    if (typeof params.remoteId === 'string' && params.remoteId.trim() !== '') {
      const record = requireRemote(params.remoteId.trim())
      const host = await findHost(record.hostId)
      const remote = await connectHost(host)
      return { kind: 'remote', record, remote, root: posix.resolve(record.remotePath), id: record.id }
    }
    throw new ApiError('BAD_REQUEST', 'linkedId or remoteId is required')
  }

  const scopeTarget = (scope, rawPath) => {
    const text = typeof rawPath === 'string' ? rawPath.trim() : ''
    if (text === '') return scope.root
    const target = text.startsWith('/') ? posix.resolve(text) : posix.resolve(scope.root, text)
    if (!isInside(scope.root, target)) throw new ApiError('BAD_REQUEST', '路径超出该工作区的范围')
    return target
  }

  const scopeRelative = (scope, target) => {
    if (target === scope.root) return ''
    return target.slice(scope.root.length + 1)
  }

  const scopeMirror = async (scope, target, data) => {
    if (scope.kind !== 'linked') return
    await mirrorWrite(scope.record, target, data)
  }

  const scopeMirrorRemove = async (scope, target) => {
    if (scope.kind !== 'linked') return
    try {
      await linkedFs.removeMirrorPath(scope.record.localPath, scopeRelative(scope, target))
    } catch {
      /* mirror cleanup is best effort */
    }
  }

  // ── extra roots (paths outside the workspace the user opted into) ──────

  const EXTRA_ROOT_HINT = '路径在工作区之外；如需访问，请先在 设置 → 联动工作区 → 额外根目录 里添加该前缀'

  const extraRoots = () => settingsStore.get().extraRoots || []

  const matchExtraRoot = (target) => {
    for (const entry of extraRoots()) {
      const text = String(entry || '').trim()
      if (text === '' || !text.startsWith('/')) continue
      const root = posix.resolve(text)
      if (root === '/' || root === '') continue
      if (target === root || target.startsWith(root + '/')) return root
    }
    return ''
  }

  const appendExtraAudit = async (entry) => {
    try {
      await mkdir(dir, { recursive: true })
      const line = JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n'
      await appendFile(join(dir, 'outside-audit.jsonl'), line, { mode: 0o600 })
    } catch (error) {
      log('warn', `outside audit failed: ${error && error.message ? error.message : error}`)
    }
  }

  /**
   * Resolve a path that may live outside the workspace root, but only under one
   * of the configured extra roots. Every call is appended to
   * `outside-audit.jsonl` so the user can see what the plugin touched.
   */
  const extraTarget = async (params = {}, method = 'fs') => {
    const scope = await requireScope(params)
    const text = typeof params.path === 'string' ? params.path.trim() : ''
    if (text === '') throw new ApiError('BAD_REQUEST', '路径不能为空')
    const target = text.startsWith('/') ? posix.resolve(text) : posix.resolve(scope.root, text)
    const root = matchExtraRoot(target)
    if (root === '') throw new ApiError('BAD_REQUEST', EXTRA_ROOT_HINT)
    await appendExtraAudit({ method, target, root, workspace: scope.id, kind: scope.kind })
    return { scope, root, target }
  }

  // ── context-menu / transfer helpers ─────────────────────────────────────

  const CONTEXT_TREE_LIMITS = { maxFiles: 150, maxBytes: 15 * 1024 * 1024, maxDepth: 12 }

  const downloadsFolder = () => join(homedir(), 'Downloads')

/**
 * Where a download lands: the folder the caller picked when it passed one,
 * the user's Downloads folder otherwise. A bad target fails before any byte
 * is written, so a typo never leaves a half-finished file behind.
 */
async function downloadFolder(targetDir) {
  if (targetDir === undefined || targetDir === null || String(targetDir).trim() === '') return downloadsFolder()
  const folder = resolve(String(targetDir).trim())
  if (!isAbsolute(folder)) throw new ApiError('BAD_REQUEST', '下载位置必须是绝对路径')
  const info = await fsStat(folder).catch(() => null)
  if (!info || !info.isDirectory()) throw new ApiError('BAD_REQUEST', '下载位置不是已存在的文件夹')
  return folder
}

  const shellQuoteArg = (value) => `'${String(value).replace(/'/g, "'\\''")}'`

  const uniqueLocalPath = (baseDir, name) => {
    const safe = String(name || 'file').replace(/[\\/:*?"<>|]/g, '_')
    let candidate = join(baseDir, safe)
    if (!existsSync(candidate)) return candidate
    const dot = safe.lastIndexOf('.')
    const stem = dot > 0 ? safe.slice(0, dot) : safe
    const ext = dot > 0 ? safe.slice(dot) : ''
    for (let index = 2; index < 500; index += 1) {
      candidate = join(baseDir, `${stem} (${index})${ext}`)
      if (!existsSync(candidate)) return candidate
    }
    return join(baseDir, `${Date.now()}-${safe}`)
  }

  const remoteDeleteRecursive = async (remote, target) => {
    const stat = await remote.stat(target)
    if (stat.type !== 'dir') {
      await remote.unlink(target)
      return 1
    }
    let count = 1
    const listing = await remote.listDir(target)
    for (const entry of listing.entries) {
      if (entry.type === 'dir') count += await remoteDeleteRecursive(remote, entry.path)
      else {
        await remote.unlink(entry.path)
        count += 1
      }
    }
    await remote.rmdir(target)
    return count
  }

  const remoteCopyRecursive = async (remote, source, target) => {
    const stat = await remote.stat(source)
    if (stat.type !== 'dir') {
      // readFile truncates silently, so an oversized source has to be refused
      // here: copying only its first 64 MiB would corrupt the destination.
      if (stat.size > LINKED_OPEN_FILE_CAP) {
        throw new ApiError('FS_TOO_LARGE', `${posix.basename(source)} 超过 64 MB，无法复制`)
      }
      const read = await remote.readFile(source, { maxBytes: LINKED_OPEN_FILE_CAP })
      if (read.truncated || read.data.length !== stat.size) {
        throw new ApiError('FS_INCOMPLETE', `${posix.basename(source)} 读取不完整，已取消复制`)
      }
      await remote.writeFileAtomic(target, read.data)
      return 1
    }
    await remote.mkdirp(target)
    let count = 0
    const listing = await remote.listDir(source)
    for (const entry of listing.entries) {
      count += await remoteCopyRecursive(remote, entry.path, posix.join(target, entry.name))
    }
    return count
  }

  const remoteUniqueTarget = async (remote, dir, name) => {
    const safe = String(name || 'file')
    let candidate = posix.join(dir, safe)
    const dot = safe.lastIndexOf('.')
    const stem = dot > 0 ? safe.slice(0, dot) : safe
    const ext = dot > 0 ? safe.slice(dot) : ''
    let index = 2
    for (;;) {
      try {
        await remote.stat(candidate)
      } catch {
        return candidate
      }
      candidate = posix.join(dir, `${stem} copy${index > 2 ? ` ${index}` : ''}${ext}`)
      index += 1
      if (index > 500) return posix.join(dir, `${Date.now()}-${safe}`)
    }
  }

  /** Copy one local file/folder of a linked workspace to the same relative remote path. */
  const transferLocalToRemote = async (record, remote, rawPath, job = null) => {
    const localRoot = resolve(record.localPath)
    const source = resolve(String(rawPath || ''))
    if (source !== localRoot && !source.startsWith(localRoot + sep) && !source.startsWith(localRoot + '/')) {
      throw new ApiError('BAD_REQUEST', '本地路径不在联动工作区根目录内')
    }
    if (source === localRoot) throw new ApiError('BAD_REQUEST', '不能传输联动工作区的本地根目录')
    const relative = source.slice(localRoot.length).replace(/^[\\/]+/, '').replace(/\\/g, '/')
    if (relative === '') throw new ApiError('BAD_REQUEST', '无法计算相对路径')
    const target = posix.join(record.remotePath, relative)
    const limits = { files: 0, bytes: 0, skipped: 0, truncated: false }
    const visit = async (localPath, remotePath, depth) => {
      assertTransferAlive(job)
      if (depth > CONTEXT_TREE_LIMITS.maxDepth || limits.files >= CONTEXT_TREE_LIMITS.maxFiles || limits.bytes >= CONTEXT_TREE_LIMITS.maxBytes) {
        limits.truncated = true
        return
      }
      let info
      try {
        info = await fsStat(localPath)
      } catch {
        limits.skipped += 1
        return
      }
      if (info.isDirectory()) {
        await remote.mkdirp(remotePath)
        const entries = await readdir(localPath, { withFileTypes: true })
        for (const entry of entries) {
          if (limits.files >= CONTEXT_TREE_LIMITS.maxFiles || limits.bytes >= CONTEXT_TREE_LIMITS.maxBytes) {
            limits.truncated = true
            return
          }
          await visit(join(localPath, entry.name), posix.join(remotePath, entry.name), depth + 1)
        }
        return
      }
      if (!info.isFile()) {
        limits.skipped += 1
        return
      }
      if (info.size > LINKED_SYNC_FILE) {
        limits.skipped += 1
        return
      }
      const data = readFileSync(localPath)
      // A single-file transfer can target a directory that does not exist on the
      // remote side yet (only the directory branch used to mkdirp).
      await remote.mkdirp(posix.dirname(remotePath))
      await withTimeout(remote.writeFileAtomic(remotePath, data), LINKED_SYNC_TIMEOUT_MS, `transfer ${relative}`)
      limits.files += 1
      limits.bytes += data.length
      countTransferred(job, data.length)
    }
    await visit(source, target, 0)
    return { side: 'local', files: limits.files, bytes: limits.bytes, skipped: limits.skipped, truncated: limits.truncated, target }
  }

  /** Explicit SFTP transfer of one remote file/folder into <local>/.remote. */
  const transferToMirror = async (record, remote, target, job = null) => {
    const relative = linkedRelative(record, target)
    if (relative === '') throw new ApiError('BAD_REQUEST', '不能传输联动工作区根目录')
    const limits = { files: 0, bytes: 0, skipped: 0, truncated: false }
    const visit = async (remotePath, rel, depth) => {
      assertTransferAlive(job)
      if (depth > CONTEXT_TREE_LIMITS.maxDepth || limits.files >= CONTEXT_TREE_LIMITS.maxFiles || limits.bytes >= CONTEXT_TREE_LIMITS.maxBytes) {
        limits.truncated = true
        return
      }
      const stat = await remote.stat(remotePath)
      if (stat.type === 'dir') {
        const listing = await remote.listDir(remotePath)
        for (const entry of listing.entries) {
          if (limits.files >= CONTEXT_TREE_LIMITS.maxFiles || limits.bytes >= CONTEXT_TREE_LIMITS.maxBytes) {
            limits.truncated = true
            return
          }
          await visit(entry.path, posix.join(rel, entry.name), depth + 1)
        }
        return
      }
      if (stat.type !== 'file') return
      if (stat.size > LINKED_SYNC_FILE) {
        limits.skipped += 1
        return
      }
      const read = await withTimeout(remote.readFile(remotePath, { maxBytes: LINKED_SYNC_FILE }), LINKED_SYNC_TIMEOUT_MS, `transfer ${rel}`)
      await linkedFs.writeMirrorFile(record.localPath, rel, read.data)
      limits.files += 1
      limits.bytes += read.data.length
      countTransferred(job, read.data.length)
    }
    const stat = await remote.stat(target)
    if (stat.type !== 'dir') {
      if (stat.size > LINKED_SYNC_FILE) throw new ApiError('FS_TOO_LARGE', '文件超过 20 MB，请使用同步任务')
      const read = await withTimeout(remote.readFile(target, { maxBytes: LINKED_SYNC_FILE }), LINKED_SYNC_TIMEOUT_MS, 'transfer file')
      await linkedFs.writeMirrorFile(record.localPath, relative, read.data)
      return { files: 1, bytes: read.data.length, skipped: 0, truncated: false, dest: join(record.localPath, linkedFs.MIRROR_DIR, relative) }
    }
    await visit(target, relative, 0)
    return { ...limits, dest: join(record.localPath, linkedFs.MIRROR_DIR, relative) }
  }

  // ── transfer progress ──────────────────────────────────────────────────
  //
  // A transfer is a sequence of whole-file requests, so progress is "how many
  // files and bytes landed so far" rather than a percentage: the Host never
  // walks the tree twice. Cancellation is cooperative — the flag is checked
  // between files, so a cancel never leaves a half-written file behind.

  const TRANSFER_JOB_TTL_MS = 5 * 60 * 1000
  const transferJobs = new Map()

  const beginTransferJob = (id) => {
    if (typeof id !== 'string' || id.trim() === '') return null
    const now = Date.now()
    for (const [key, value] of transferJobs) {
      if (now - value.updatedAt > TRANSFER_JOB_TTL_MS) transferJobs.delete(key)
    }
    const job = { id, files: 0, bytes: 0, skipped: 0, state: 'running', cancelled: false, reason: '', updatedAt: now }
    transferJobs.set(id, job)
    return job
  }

  const finishTransferJob = (job, state, reason = '') => {
    if (!job) return
    job.state = state
    job.reason = reason
    job.updatedAt = Date.now()
  }

  /** Throw when the client asked the running transfer to stop. */
  const assertTransferAlive = (job) => {
    if (job && job.cancelled) throw new ApiError('CANCELLED', '传输已取消')
  }

  const countTransferred = (job, size) => {
    if (!job) return
    job.files += 1
    job.bytes += size
    job.updatedAt = Date.now()
  }

  // ── local → remote push (0.19.0) ────────────────────────────────────────
  //
  // The local directory is the place people edit, and it is also where tools
  // (formatters, codegen, notebooks) write. `linked.plan` compares the two
  // sides file by file against the hash recorded at the last successful push,
  // so "changed here, untouched there" can be pushed safely while a file that
  // moved on *both* sides is reported as a conflict instead of being clobbered.
  // The state file is the only new data structure: without a baseline a two
  // sided hash comparison cannot tell "I edited this" from "they edited this".

  const PUSH_STATE_NAME = 'push-state.json'
  const PUSH_MAX_FILES = 2000
  const PUSH_FILES_CONFLICT = new Set(['skip', 'overwrite', 'newer'])

  const pushStateFile = () => join(dir, PUSH_STATE_NAME)

  const readPushState = () => {
    const raw = readJsonFile(pushStateFile(), { version: 1, byWorkspace: {} })
    const byWorkspace = raw && typeof raw.byWorkspace === 'object' && raw.byWorkspace ? raw.byWorkspace : {}
    return { version: 1, byWorkspace }
  }

  const writePushState = (state) => {
    writeJsonAtomic(pushStateFile(), state)
  }

  const hashBytes = (buffer) => createHash('sha256').update(buffer).digest('hex')

  /** Every regular file under the local directory, mirror/excludes skipped. */
  const walkLocalTree = async (record, limit = PUSH_MAX_FILES) => {
    const root = resolve(record.localPath)
    const files = []
    let truncated = false
    let skipped = 0
    const visit = async (current, prefix, depth) => {
      if (truncated) return
      if (depth > LINKED_SYNC_MAX_DEPTH) { skipped += 1; return }
      let entries
      try {
        entries = await readdir(current, { withFileTypes: true })
      } catch {
        skipped += 1
        return
      }
      for (const entry of entries) {
        if (files.length >= limit) { truncated = true; return }
        const name = entry.name
        if (entry.isDirectory()) {
          if (name === linkedFs.MIRROR_DIR || LINKED_SYNC_EXCLUDES.has(name) || name === '.remote') continue
          await visit(join(current, name), prefix === '' ? name : `${prefix}/${name}`, depth + 1)
          continue
        }
        if (!entry.isFile()) { skipped += 1; continue }
        let info
        try {
          info = await fsStat(join(current, name))
        } catch {
          skipped += 1
          continue
        }
        files.push({
          relative: prefix === '' ? name : `${prefix}/${name}`,
          absolute: join(current, name),
          size: info.size,
          mtimeMs: info.mtimeMs,
        })
      }
    }
    await visit(root, '', 0)
    return { files, truncated, skipped }
  }

  const readLocalHash = async (file) => {
    if (file.size > LINKED_SYNC_FILE) return null
    try {
      return hashBytes(readFileSync(file.absolute))
    } catch {
      return null
    }
  }

  const readRemoteHash = async (remote, remotePath, size) => {
    if (size > LINKED_SYNC_FILE) return null
    try {
      const read = await withTimeout(remote.readFile(remotePath, { maxBytes: LINKED_SYNC_FILE }), LINKED_SYNC_TIMEOUT_MS, 'push plan')
      return hashBytes(read.data)
    } catch {
      return null
    }
  }

  /**
   * Classify every local file against the remote side and the last push:
   * added   — remote has no such file (or it changed and the baseline agrees),
   * changed — both sides differ from the baseline but remote is untouched,
   * conflict— remote moved away from the baseline too,
   * removed — the baseline knows a file that is gone locally (never pushed).
   */
  const buildPlan = async (record, remote, options = {}) => {
    const limit = clampInt(options.maxFiles, 1, 5000, PUSH_MAX_FILES)
    const walk = await walkLocalTree(record, limit)
    const state = readPushState()
    const baseline = state.byWorkspace[record.id] && typeof state.byWorkspace[record.id] === 'object'
      ? state.byWorkspace[record.id]
      : {}
    const buckets = { added: [], changed: [], conflict: [], removed: [] }
    let unchanged = 0
    let skipped = walk.skipped
    for (const file of walk.files) {
      const localHash = await readLocalHash(file)
      if (localHash === null) { skipped += 1; continue }
      const remotePath = posix.join(record.remotePath, file.relative)
      const known = baseline[file.relative]
      let remoteStat = null
      try {
        remoteStat = await remote.stat(remotePath)
      } catch {
        remoteStat = null
      }
      if (!remoteStat || remoteStat.type !== 'file') {
        buckets.added.push({
          relative: file.relative,
          size: file.size,
          localHash,
          remoteHash: null,
          localMtime: file.mtimeMs,
          remoteMtime: null,
        })
        continue
      }
      const remoteHash = await readRemoteHash(remote, remotePath, remoteStat.size)
      if (remoteHash !== null && remoteHash === localHash) {
        unchanged += 1
        continue
      }
      const baselineHash = known && typeof known.hash === 'string' ? known.hash : ''
      const entry = {
        relative: file.relative,
        size: file.size,
        localHash,
        remoteHash,
        localMtime: file.mtimeMs,
        remoteMtime: remoteStat.mtime,
      }
      if (baselineHash === '' || baselineHash === remoteHash) buckets.changed.push(entry)
      else buckets.conflict.push(entry)
    }
    for (const relative of Object.keys(baseline)) {
      if (walk.files.some((file) => file.relative === relative)) continue
      buckets.removed.push({ relative })
    }
    return {
      linkedId: record.id,
      localPath: record.localPath,
      remotePath: record.remotePath,
      maxFiles: limit,
      truncated: walk.truncated,
      skipped,
      unchanged,
      added: buckets.added,
      changed: buckets.changed,
      conflict: buckets.conflict,
      removed: buckets.removed,
      pending: buckets.added.length + buckets.changed.length,
    }
  }

  const pushOneFile = async (record, remote, file, baseline) => {
    const data = readFileSync(file.absolute)
    const target = posix.join(record.remotePath, file.relative)
    await remote.mkdirp(posix.dirname(target))
    await withTimeout(remote.writeFileAtomic(target, data), LINKED_SYNC_TIMEOUT_MS, `push ${file.relative}`)
    baseline[file.relative] = { hash: hashBytes(data), size: data.length, pushedAt: Date.now() }
    return data.length
  }

  const applyPlan = async (record, remote, plan, options = {}, job = null) => {
    const mode = PUSH_FILES_CONFLICT.has(options.conflict) ? options.conflict : 'skip'
    // `paths` may name files or whole folders: the tree hands over whatever the
    // user right-clicked, so a folder has to match everything below it.
    const only = Array.isArray(options.paths) && options.paths.length > 0
      ? options.paths.map((item) => String(item).replace(/^\/+/, '').replace(/\/+$/, '')).filter(Boolean)
      : null
    const inScope = (relative) => {
      if (!only) return true
      return only.some((prefix) => relative === prefix || relative.startsWith(`${prefix}/`))
    }
    const state = readPushState()
    const baseline = state.byWorkspace[record.id] && typeof state.byWorkspace[record.id] === 'object'
      ? state.byWorkspace[record.id]
      : {}
    const queue = [...plan.added, ...plan.changed].filter((item) => inScope(item.relative))
    const conflicted = plan.conflict.filter((item) => inScope(item.relative))
    const pushed = []
    let bytes = 0
    let skipped = 0
    const dryRun = options.dryRun === true
    for (const item of queue) {
      if (job && job.cancelled) break
      if (dryRun) {
        pushed.push({ relative: item.relative, size: item.size, dryRun: true })
        continue
      }
      try {
        const written = await pushOneFile(record, remote, {
          relative: item.relative,
          absolute: join(record.localPath, item.relative),
        }, baseline)
        bytes += written
        pushed.push({ relative: item.relative, size: written })
        countTransferred(job, written)
      } catch (error) {
        skipped += 1
        pushed.push({ relative: item.relative, error: error && error.message ? error.message : String(error) })
      }
    }
    let resolvedConflicts = 0
    if (mode !== 'skip' && !dryRun) {
      for (const item of conflicted) {
        if (job && job.cancelled) break
        const remoteStat = await remote.stat(posix.join(record.remotePath, item.relative)).catch(() => null)
        const takeLocal = mode === 'overwrite'
          || (mode === 'newer' && (!remoteStat || Date.now() >= remoteStat.mtime))
        if (!takeLocal) { skipped += 1; continue }
        try {
          const written = await pushOneFile(record, remote, {
            relative: item.relative,
            absolute: join(record.localPath, item.relative),
          }, baseline)
          bytes += written
          resolvedConflicts += 1
          pushed.push({ relative: item.relative, size: written, resolved: 'conflict' })
          countTransferred(job, written)
        } catch (error) {
          skipped += 1
          pushed.push({ relative: item.relative, error: error && error.message ? error.message : String(error) })
        }
      }
    }
    if (!dryRun && pushed.some((item) => !item.error)) {
      state.byWorkspace[record.id] = baseline
      writePushState(state)
      appendTransferHistory({
        kind: 'push',
        linkedId: record.id,
        localPath: record.localPath,
        remotePath: record.remotePath,
        files: pushed.filter((item) => !item.error).length,
        bytes,
        skipped,
        at: Date.now(),
      })
    }
    return {
      linkedId: record.id,
      dryRun,
      conflict: mode,
      files: pushed,
      pushed: pushed.filter((item) => !item.error).length,
      skipped,
      conflictsLeft: conflicted.length - resolvedConflicts,
      bytes,
      cancelled: Boolean(job && job.cancelled),
    }
  }

  // ── transfer history ────────────────────────────────────────────────────
  //
  // The queue dialog forgets everything when it closes, so the last few
  // transfers are persisted: it is the only place to answer "did that upload
  // actually finish?" after the fact.

  const HISTORY_NAME = 'transfer-history.json'
  const HISTORY_LIMIT = 50

  const appendTransferHistory = (entry) => {
    try {
      const raw = readJsonFile(join(dir, HISTORY_NAME), { version: 1, entries: [] })
      const entries = Array.isArray(raw && raw.entries) ? raw.entries.slice() : []
      entries.unshift(entry)
      writeJsonAtomic(join(dir, HISTORY_NAME), { version: 1, entries: entries.slice(0, HISTORY_LIMIT) })
    } catch (error) {
      console.error('[dsh-linked-workspace] transfer history write failed:', error && error.message ? error.message : error)
    }
  }

  // ── autoPush ────────────────────────────────────────────────────────────
  //
  // Opt-in watcher on the local directory: after a quiet period the changed
  // files are pushed with `conflict: 'skip'`, so a file that moved on the
  // remote side is never overwritten by a formatter saving on this side.
  // `include`/`exclude` are simple globs (`*` only) matched against the
  // workspace-relative path.

  const AUTO_PUSH_RETRY_MS = 2000
  const AUTO_PUSH_RETRY_MAX = 60000
  const AUTO_PUSH_MAX_ATTEMPTS = 5
  const autoPushWatchers = new Map()

  const globToRegExp = (pattern) => {
    const escaped = String(pattern).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')
    return new RegExp(`^${escaped}$`, 'i')
  }

  const autoPushMatches = (patterns, relative) => {
    if (!Array.isArray(patterns) || patterns.length === 0) return null
    for (const pattern of patterns) {
      if (typeof pattern === 'string' && globToRegExp(pattern).test(relative)) return true
    }
    return false
  }

  // The include/exclude globs and the debounce now live on each linked record
  // (`record.autoPush`, see lib/linked.js), so two workspaces can behave very
  // differently: one pushes every save, another only `docs/**`.

  const autoPushFilter = (autoPush, plan) => {
    const keep = (item) => {
      const included = autoPushMatches(autoPush.include, item.relative)
      if (included === false) return false
      const excluded = autoPushMatches(autoPush.exclude, item.relative)
      if (excluded === true) return false
      return true
    }
    return { ...plan, added: plan.added.filter(keep), changed: plan.changed.filter(keep) }
  }

  const stopAutoPush = (id) => {
    const entry = autoPushWatchers.get(id)
    if (!entry) return
    if (entry.timer) clearTimeout(entry.timer)
    try { entry.watcher.close() } catch { /* already closed */ }
    autoPushWatchers.delete(id)
  }

  const runAutoPush = async (recordId, entry) => {
    if (entry.running) return
    entry.running = true
    try {
      // Re-read the record: the config may have changed (or the workspace may
      // be gone) since the watcher was armed.
      const record = linkedStore.get(recordId)
      if (!record || record.autoPush.enabled !== true) {
        stopAutoPush(recordId)
        return
      }
      const host = await findHost(record.hostId)
      const remote = await connectHost(host)
      const plan = autoPushFilter(record.autoPush, await buildPlan(record, remote, {}))
      if (plan.added.length === 0 && plan.changed.length === 0) {
        entry.failures = 0
        return
      }
      const result = await applyPlan(record, remote, plan, { conflict: 'skip' })
      entry.failures = 0
      forgetListings()
      log('info', `autoPush ${record.name}: ${result.pushed} file(s), ${result.skipped} skipped`)
    } catch (error) {
      entry.failures = (entry.failures || 0) + 1
      const message = error && error.message ? error.message : String(error)
      if (entry.failures >= AUTO_PUSH_MAX_ATTEMPTS) {
        // An unreachable host must not retry forever: five attempts with
        // backoff, then wait for the next local edit to start over.
        entry.failures = 0
        log('warn', `autoPush ${recordId} gave up after ${AUTO_PUSH_MAX_ATTEMPTS} attempts: ${message}`)
        return
      }
      const wait = Math.min(AUTO_PUSH_RETRY_MS * 2 ** (entry.failures - 1), AUTO_PUSH_RETRY_MAX)
      log('warn', `autoPush ${recordId} failed (attempt ${entry.failures}/${AUTO_PUSH_MAX_ATTEMPTS}, retry in ${wait}ms): ${message}`)
      entry.timer = setTimeout(() => { entry.timer = null; void runAutoPush(recordId, entry) }, wait)
      if (entry.timer && typeof entry.timer.unref === 'function') entry.timer.unref()
    } finally {
      entry.running = false
    }
  }

  const scheduleAutoPush = (recordId, entry) => {
    if (entry.timer) clearTimeout(entry.timer)
    const record = linkedStore.get(recordId)
    if (!record) {
      stopAutoPush(recordId)
      return
    }
    const delay = clampInt(record.autoPush.debounceMs, AUTO_PUSH_DEBOUNCE_MIN, AUTO_PUSH_DEBOUNCE_MAX, 1500)
    entry.timer = setTimeout(() => {
      entry.timer = null
      void runAutoPush(recordId, entry)
    }, delay)
    if (entry.timer && typeof entry.timer.unref === 'function') entry.timer.unref()
  }

  /** Start/stop watchers so they match each workspace's own autoPush switch. */
  const syncAutoPush = () => {
    const live = new Set()
    for (const record of linkedStore.list()) {
      if (record.autoPush.enabled !== true) continue
      live.add(record.id)
      if (autoPushWatchers.has(record.id)) continue
      let watcher
      try {
        watcher = watch(record.localPath, { recursive: true, persistent: false }, () => {
          const entry = autoPushWatchers.get(record.id)
          if (entry) scheduleAutoPush(record.id, entry)
        })
      } catch (error) {
        log('warn', `autoPush watcher for ${record.name} failed: ${error && error.message ? error.message : error}`)
        continue
      }
      watcher.on('error', () => stopAutoPush(record.id))
      autoPushWatchers.set(record.id, { watcher, timer: null, running: false })
    }
    for (const id of [...autoPushWatchers.keys()]) {
      if (!live.has(id)) stopAutoPush(id)
    }
  }

  // A content search can run for seconds; the client can stop it by job id the
  // same way it stops a transfer. The flag is checked between files.
  const GREP_JOB_TTL_MS = 60 * 1000
  const grepJobs = new Map()

  const beginGrepJob = (id) => {
    if (typeof id !== 'string' || id.trim() === '') return null
    const now = Date.now()
    for (const [key, value] of grepJobs) {
      if (now - value.startedAt > GREP_JOB_TTL_MS) grepJobs.delete(key)
    }
    const job = { id, cancelled: false, startedAt: now }
    grepJobs.set(id, job)
    return job
  }

  /** Download one remote file/folder into the OS Downloads folder. */
  const downloadRemotePath = async (remote, target, destDir) => {
    await mkdir(destDir, { recursive: true })
    const stat = await remote.stat(target)
    const baseName = posix.basename(target) || 'remote'
    const destination = uniqueLocalPath(destDir, baseName)
    if (stat.type !== 'file') {
      const limits = { files: 0, bytes: 0, skipped: 0, truncated: false }
      const visit = async (remotePath, localPath, depth) => {
        if (depth > CONTEXT_TREE_LIMITS.maxDepth || limits.files >= CONTEXT_TREE_LIMITS.maxFiles || limits.bytes >= CONTEXT_TREE_LIMITS.maxBytes) {
          limits.truncated = true
          return
        }
        const entryStat = await remote.stat(remotePath)
        if (entryStat.type === 'dir') {
          await mkdir(localPath, { recursive: true })
          const listing = await remote.listDir(remotePath)
          for (const entry of listing.entries) {
            if (limits.files >= CONTEXT_TREE_LIMITS.maxFiles || limits.bytes >= CONTEXT_TREE_LIMITS.maxBytes) {
              limits.truncated = true
              return
            }
            await visit(entry.path, join(localPath, entry.name), depth + 1)
          }
          return
        }
        if (entryStat.type !== 'file' || entryStat.size > LINKED_SYNC_FILE) {
          limits.skipped += 1
          return
        }
        const read = await withTimeout(remote.readFile(remotePath, { maxBytes: LINKED_SYNC_FILE }), LINKED_SYNC_TIMEOUT_MS, `download ${entryStat.name || remotePath}`)
        writeFileSync(localPath, read.data, { mode: 0o600 })
        limits.files += 1
        limits.bytes += read.data.length
      }
      await visit(target, destination, 0)
      return { path: destination, ...limits }
    }
    if (stat.size > LINKED_OPEN_FILE_CAP) throw new ApiError('FS_TOO_LARGE', '文件超过 64 MB，无法直接下载')
    const read = await remote.readFile(target, { maxBytes: LINKED_OPEN_FILE_CAP })
    writeFileSync(destination, read.data, { mode: 0o600 })
    return { path: destination, files: 1, bytes: read.data.length, skipped: 0, truncated: false }
  }

  // Copies opened in an external editor are throw-away: sweep the ones from
  // earlier sessions so the temp folder does not grow forever (D4).
  const OPEN_TEMP_MAX_AGE_MS = 24 * 60 * 60 * 1000

  const sweepOpenTempCopies = async () => {
    const dir = join(tmpdir(), 'dsh-linked-workspace-open')
    const names = await readdir(dir).catch(() => [])
    const now = Date.now()
    await Promise.all(names.map(async (name) => {
      const target = join(dir, name)
      const info = await fsStat(target).catch(() => null)
      if (!info || !info.isFile()) return
      if (now - info.mtimeMs < OPEN_TEMP_MAX_AGE_MS) return
      await rm(target, { force: true }).catch(() => {})
    }))
  }

  const openTempCopy = async (remote, target, app) => {
    const stat = await remote.stat(target)
    if (stat.type !== 'file') throw new ApiError('FS_IS_DIR', '只能编辑文件')
    const read = await remote.readFile(target, { maxBytes: LINKED_OPEN_FILE_CAP })
    const dir = join(tmpdir(), 'dsh-linked-workspace-open')
    await mkdir(dir, { recursive: true })
    const localPath = join(dir, `${Date.now()}-${posix.basename(target).replace(/[\\/:*?"<>|]/g, '_')}`)
    writeFileSync(localPath, read.data, { mode: 0o600 })
    spawnNotepad(localPath, app)
    return { localPath, size: read.data.length }
  }

  const spawnNotepad = (localPath, app) => {
    try {
      if (process.platform === 'win32') {
        const child = spawn(app === 'default' ? 'explorer.exe' : 'notepad.exe', [localPath], { detached: true, stdio: 'ignore', windowsHide: true })
        if (child.unref) child.unref()
      } else if (process.platform === 'darwin') {
        const args = app === 'notepad' ? ['-e', localPath] : [localPath]
        const child = spawn('open', args, { detached: true, stdio: 'ignore' })
        if (child.unref) child.unref()
      } else {
        const child = spawn('xdg-open', [localPath], { detached: true, stdio: 'ignore' })
        if (child.unref) child.unref()
      }
      return true
    } catch (error) {
      log('warn', `cannot open ${localPath}: ${error && error.message ? error.message : error}`)
      return false
    }
  }

  // ── document bridge (Markdown/PDF/DOCX/XLSX/PPTX) ──────────────────────

  const DOC_MAX_BYTES = 80 * 1024 * 1024
  // A Markdown preview is rendered synchronously on the Host event loop, so an
  // unbounded document freezes every other API call for as long as it takes
  // (9 MB of formula-heavy text measured ~9 s and produced a 97 MB fragment).
  // Above this ceiling the client drops to the text editor instead.
  const PREVIEW_MAX_CHARS = 512 * 1024
  const PREVIEW_CACHE_LIMIT = 3
  const previewCache = new Map()
  const DOC_PDF_SUFFIX_MAX = 999
  const DOC_TOOL = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'doc_tool.py')
  const DOC_KIND_BY_EXT = new Map([
    ['.md', 'markdown'], ['.markdown', 'markdown'],
    ['.pdf', 'pdf'],
    ['.doc', 'doc'], ['.docx', 'docx'], ['.odt', 'odt'],
    ['.xls', 'xls'], ['.xlsx', 'xlsx'], ['.ods', 'ods'],
    ['.ppt', 'ppt'], ['.pptx', 'pptx'], ['.odp', 'odp'],
  ])
  // Everything below is converted by LibreOffice before it is rendered, so the
  // panel never has to understand the binary format itself.
  const OFFICE_KINDS = new Set(['doc', 'docx', 'odt', 'xls', 'xlsx', 'ods', 'ppt', 'pptx', 'odp'])

  function docKind(path) {
    return DOC_KIND_BY_EXT.get(extname(String(path || '')).toLowerCase()) || ''
  }

  function docPython() {
    return process.env.DSH_OFFICE_PYTHON || process.env.DSH_PYTHON || (process.platform === 'win32' ? 'python' : 'python3')
  }

  function runDocTool(args, timeoutMs = 120000) {
    return new Promise((resolvePromise, rejectPromise) => {
      let child
      try {
        child = spawn(docPython(), [DOC_TOOL, ...args], { windowsHide: true })
      } catch (error) {
        rejectPromise(new ApiError('DOC_RUNTIME', '需要 Python 3 与文档库：' + (error && error.message ? error.message : error)))
        return
      }
      const out = []
      const err = []
      const timer = setTimeout(() => {
        try { child.kill() } catch { /* already gone */ }
        rejectPromise(new ApiError('DOC_TIMEOUT', '文档处理超时'))
      }, timeoutMs)
      child.stdout.on('data', (chunk) => out.push(chunk))
      child.stderr.on('data', (chunk) => err.push(chunk))
      child.on('error', (error) => {
        clearTimeout(timer)
        if (error && error.code === 'ENOENT') {
          rejectPromise(new ApiError('DOC_RUNTIME', '未找到 Python。请安装 Python 3 以及 python-docx / openpyxl / python-pptx / PyMuPDF，或设置 DSH_OFFICE_PYTHON。'))
        } else {
          rejectPromise(new ApiError('DOC_RUNTIME', error && error.message ? error.message : String(error)))
        }
      })
      child.on('close', (code) => {
        clearTimeout(timer)
        const stdout = Buffer.concat(out).toString('utf8')
        const stderr = Buffer.concat(err).toString('utf8')
        let parsed
        try {
          parsed = JSON.parse(stdout.trim().split(String.fromCharCode(10)).filter(Boolean).pop() || '{}')
        } catch {
          parsed = null
        }
        if (code !== 0 || !parsed || parsed.ok !== true) {
          const message = (parsed && parsed.error) || stderr.trim() || ('文档处理失败（退出码 ' + code + '）')
          rejectPromise(new ApiError('DOC_FAILED', String(message).slice(0, 800)))
          return
        }
        resolvePromise(parsed.data)
      })
    })
  }

  /** Flatten the tool's structured output into plain text for the model. */
  function flattenDocText(kind, data, maxChars) {
    const chunks = []
    if (kind === 'pdf') {
      for (const page of data.pages || []) {
        chunks.push(`=== page ${page.index + 1} ===\n${String(page.text || '').trimEnd()}`)
      }
    } else if (kind === 'docx') {
      const body = (data.paragraphs || []).join('\n')
      if (body.trim() !== '') chunks.push(body)
      ;(data.tables || []).forEach((rows, index) => {
        const lines = (rows || []).map((row) => row.join('\t'))
        chunks.push(`=== table ${index + 1} ===\n${lines.join('\n')}`)
      })
    } else if (kind === 'xlsx') {
      for (const sheet of data.sheets || []) {
        const lines = (sheet.rows || []).map((row) => row.join('\t'))
        chunks.push(`=== sheet ${sheet.name} ===\n${lines.join('\n')}`)
      }
    } else if (kind === 'pptx') {
      for (const slide of data.slides || []) {
        const body = (slide.texts || []).join('\n')
        const notes = slide.notes && String(slide.notes).trim() !== '' ? `\n[notes] ${String(slide.notes).trim()}` : ''
        chunks.push(`=== slide ${slide.index + 1} ===\n${body}${notes}`)
      }
    }
    let text = chunks.filter((chunk) => chunk.trim() !== '').join('\n\n')
    const limit = clampInt(maxChars, 1000, 200000, 40000)
    const truncated = text.length > limit
    if (truncated) text = text.slice(0, limit) + '\n…(truncated)'
    return { text, truncated, limit }
  }

  async function docTarget(params) {
    if (params.linkedId || params.remoteId || params.workspaceId) {
      const scope = await requireScope(params)
      const target = scopeTarget(scope, params.path)
      return { remote: true, scope, path: target }
    }
    const raw = typeof params.path === 'string' ? params.path.trim() : ''
    if (raw === '' || !isAbsolute(raw)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
    return { remote: false, path: resolve(raw) }
  }

  async function readDocBytes(target, current) {
    if (!current.remote) {
      const info = await fsStat(current.path)
      if (!info.isFile()) throw new ApiError('FS_NOT_DIR', '只能打开文件')
      if (info.size > DOC_MAX_BYTES) throw new ApiError('DOC_TOO_LARGE', '文档超过 80 MB')
      return { data: readFileSync(current.path), mtime: info.mtimeMs, size: info.size }
    }
    const stat = await current.scope.remote.stat(current.path)
    const isFile = target.remote ? stat.type === 'file' : stat.isFile()
    if (!isFile) throw new ApiError('FS_NOT_DIR', '只能打开文件')
    if (stat.size > DOC_MAX_BYTES) throw new ApiError('DOC_TOO_LARGE', '文档超过 80 MB')
    const read = await current.scope.remote.readFile(current.path, { maxBytes: DOC_MAX_BYTES })
    return { data: read.data, mtime: stat.mtime, size: stat.size }
  }

  async function writeDocBytes(target, data) {
    if (!target.remote) {
      await mkdir(dirname(target.path), { recursive: true })
      const temp = target.path + '.' + randomUUID() + '.tmp'
      writeFileSync(temp, data)
      try { renameSync(temp, target.path) } catch (error) { rmSync(temp, { force: true }); throw error }
      const info = await fsStat(target.path)
      return { path: target.path, size: info.size, mtime: info.mtimeMs }
    }
    const result = await target.scope.remote.writeFileAtomic(target.path, data)
    return { path: target.path, size: result.size, mtime: result.mtime }
  }

  const docFileCache = new Map()

  async function ensureDocCache(target) {
    let stat
    try {
      stat = target.remote ? await target.scope.remote.stat(target.path) : await fsStat(target.path)
    } catch (error) {
      if (target.remote) throw error
      throw mapLocalFsError(error)
    }
    const isFile = target.remote ? stat.type === 'file' : stat.isFile()
    if (!isFile) throw new ApiError('FS_NOT_DIR', '只能打开文件')
    if (stat.size > DOC_MAX_BYTES) throw new ApiError('DOC_TOO_LARGE', '文档超过 80 MB')
    const mtime = target.remote ? stat.mtime : stat.mtimeMs
    const key = (target.remote ? String(target.scope.id) : 'local') + '|' + target.path + '|' + String(mtime)
    const existing = docFileCache.get(key)
    if (existing && existsSync(existing)) return { file: existing, size: stat.size, mtime }
    let data
    if (target.remote) {
      const read = await target.scope.remote.readFile(target.path, { maxBytes: DOC_MAX_BYTES })
      data = read.data
    } else {
      data = readFileSync(target.path)
    }
    const directory = join(tmpdir(), 'dsh-linked-workspace-docs')
    mkdirSync(directory, { recursive: true })
    const file = join(directory, randomUUID() + (extname(target.path) || '.bin'))
    writeFileSync(file, data)
    docFileCache.set(key, file)
    if (docFileCache.size > 20) {
      const oldestKey = docFileCache.keys().next().value
      const oldestFile = docFileCache.get(oldestKey)
      docFileCache.delete(oldestKey)
      try { rmSync(oldestFile, { force: true }) } catch { /* best effort */ }
    }
    return { file, size: stat.size, mtime }
  }

  async function makeDocTemp() {
    const directory = mkdtempSync(join(tmpdir(), 'dsh-doc-'))
    return {
      dir: directory,
      file(name) { return join(directory, name) },
      cleanup() { try { rmSync(directory, { recursive: true, force: true }) } catch { /* best effort */ } },
    }
  }

  function assertDocKind(path, expected) {
    const kind = docKind(path)
    if (kind === '') throw new ApiError('DOC_UNSUPPORTED', '仅支持 Markdown、PDF 与 Office 文档（doc/docx/odt、xls/xlsx/ods、ppt/pptx/odp）')
    if (expected && expected !== kind) throw new ApiError('DOC_UNSUPPORTED', '文件类型与请求不一致')
    return kind
  }

  // Office previews: one PDF per (content) hash, kept next to the plugin data so a
// second open of the same document renders instantly.
const officePdfCache = new Map()

function officeRenderDir() {
  const directory = join(tmpdir(), 'dsh-linked-workspace-office')
  mkdirSync(directory, { recursive: true })
  return directory
}

async function officePdfFor(bytes, ext) {
  const key = createHash('sha1').update(bytes).digest('hex')
  const known = officePdfCache.get(key)
  if (known && existsSync(known)) return known
  const file = join(officeRenderDir(), key + '.pdf')
  if (existsSync(file)) {
    officePdfCache.set(key, file)
    return file
  }
  const pending = officePdfPending.get(key)
  if (pending) return await pending
  const job = (async () => {
    const converted = await convertOfficeToPdf(bytes, ext)
    writeFileSync(file, converted.pdf)
    officePdfCache.set(key, file)
    if (officePdfCache.size > 12) {
      const oldest = officePdfCache.keys().next().value
      const oldestFile = officePdfCache.get(oldest)
      officePdfCache.delete(oldest)
      try { rmSync(oldestFile, { force: true }) } catch { /* best effort */ }
    }
    return file
  })()
  officePdfPending.set(key, job)
  try {
    return await job
  } finally {
    officePdfPending.delete(key)
  }
}

const officePdfPending = new Map()

function rawUrlForRemote(scope, absolute) {
  const root = scope.root
  if (typeof absolute !== 'string' || !absolute.startsWith(root + '/')) return ''
  const relative = absolute.slice(root.length + 1).split('/').map((part) => encodeURIComponent(part)).join('/')
  return scope.kind === 'linked'
    ? `${RAW_PREFIX}/linked/${encodeURIComponent(scope.id)}/remote/${relative}`
    : `${RAW_PREFIX}/remote/${encodeURIComponent(scope.id)}/${relative}`
}

function rawUrlForLocal(absolute) {
  const encoded = absolute.split(/[\\/]+/).filter((part) => part !== '').map((part) => encodeURIComponent(part)).join('/')
  return `${RAW_PREFIX}/local/${encoded}`
}

// A preview used to show broken images for every relative reference: the HTML is
// injected into the host page, so "images/x.png" resolved against the app, not
// against the document. Send them through the byte route instead.
function rewriteRelativeImages(html, target) {
  if (typeof html !== 'string' || html.indexOf('<img') < 0) return html
  const baseDir = target.remote ? posix.dirname(target.path) : dirname(target.path)
  return html.replace(/(<img\b[^>]*?\bsrc=")([^"]*)(")/gi, (whole, before, src, after) => {
    if (src === '' || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(src)) return whole
    let decoded = src
    try {
      decoded = decodeURIComponent(src)
    } catch {
      /* keep the raw value */
    }
    const suffix = decoded.search(/[?#]/)
    const clean = suffix < 0 ? decoded : decoded.slice(0, suffix)
    const tail = suffix < 0 ? '' : decoded.slice(suffix)
    if (clean === '') return whole
    if (target.remote) {
      const absolute = posix.resolve(baseDir, clean)
      const url = rawUrlForRemote(target.scope, absolute)
      return url === '' ? whole : before + url + tail + after
    }
    const absolute = resolve(baseDir, clean)
    return before + rawUrlForLocal(absolute) + tail + after
  })
}

async function docStat(target) {
    if (!target.remote) {
      try { const info = await fsStat(target.path); return info } catch { return null }
    }
    try { return await target.scope.remote.stat(target.path) } catch { return null }
  }

  // Content search: `fs.search` (git.localSearch / remoteSearch) only matches
  // file *names*. The workbench therefore needs a separate, bounded scan of
  // file bodies; both sides stop at a budget and report `truncated` instead of
  // hanging on a huge tree.
  const GREP_MAX_FILE_BYTES = 1024 * 1024
  const GREP_MAX_FILES = 2000
  const GREP_MAX_BYTES = 8 * 1024 * 1024
  const GREP_DEADLINE_MS = 5000
  const GREP_DEADLINE_MAX = 10000
  const GREP_PREVIEW_CHARS = 120
  // How many extra roots one content search may sweep.
const OUTSIDE_GREP_ROOTS = 5
const GREP_MAX_QUERY = 200

  // Path completion (`fs.references`) is about names, not contents, so it walks
  // more entries but reads no files.
  const REFERENCE_MAX_RESULTS = 200
  const REFERENCE_MAX_ENTRIES = 20000
  const REFERENCE_DEADLINE_MS = 3000

  // Dependency trees and build output make a content search useless: they
  // dwarf the project and always win the result budget. Both sides skip them.
  const GREP_EXCLUDED_DIRS = [
    '.git', '.hg', '.svn', 'node_modules', '.local', '.remote', '__pycache__',
    '.conda', 'conda-meta', '.venv', 'venv', 'site-packages', 'dist', 'build',
    'target', '.next', '.nuxt', '.cache', '.mypy_cache', '.pytest_cache',
    '.ipynb_checkpoints', '.gradle', '.idea', '.vscode',
  ]

  // Version-control metadata stays hidden even when the user asks for ignored
  // directories: nobody wants `.git/objects` in a completion list.
  const GREP_ALWAYS_EXCLUDED = new Set(['.git', '.hg', '.svn'])

  function grepDirectoryExcluded(name, includeIgnored) {
    if (GREP_ALWAYS_EXCLUDED.has(name)) return true
    if (includeIgnored) return false
    return LINKED_SYNC_EXCLUDES.has(name) || GREP_EXCLUDED_DIRS.indexOf(name) !== -1
  }

  /** Compile the query once: a plain substring match or a regular expression. */
  function compileSearch(query, options) {
    const ignoreCase = Boolean(options && options.ignoreCase)
    if (options && options.regex) {
      let expression
      try {
        expression = new RegExp(query, ignoreCase ? 'i' : '')
      } catch (error) {
        throw new ApiError('BAD_REQUEST', `正则表达式无效：${error.message}`)
      }
      return {
        test: (text) => expression.test(text),
        lineTest: (line) => expression.test(line),
      }
    }
    const needle = ignoreCase ? query.toLowerCase() : query
    return {
      test: (text) => (ignoreCase ? text.toLowerCase() : text).includes(needle),
      lineTest: (line) => (ignoreCase ? line.toLowerCase() : line).includes(needle),
    }
  }

  /** First line (1-based) that matches, plus a trimmed preview of it. */
  function firstMatchLine(text, matcher) {
    const lines = text.split('\n')
    for (let index = 0; index < lines.length; index += 1) {
      if (matcher.lineTest(lines[index])) {
        return { line: index + 1, preview: lines[index].replace(/\s+/g, ' ').trim().slice(0, GREP_PREVIEW_CHARS) }
      }
    }
    return { line: 0, preview: '' }
  }

  /** Count occurrences of the query in one file body (used by `files` mode). */
  function countMatches(text, query, options) {
    if (query === '') return 0
    if (options && options.regex) {
      let expression
      try {
        expression = new RegExp(query, options.ignoreCase ? 'gi' : 'g')
      } catch {
        return 0
      }
      const found = text.match(expression)
      return found ? found.length : 0
    }
    const haystack = options && options.ignoreCase ? text.toLowerCase() : text
    const needle = options && options.ignoreCase ? query.toLowerCase() : query
    let count = 0
    let index = haystack.indexOf(needle)
    while (index !== -1) {
      count += 1
      index = haystack.indexOf(needle, index + needle.length)
    }
    return count
  }

  function contentSearchLocal(root, query, maxResults, options = {}) {
    const matcher = compileSearch(query, options)
    const entries = []
    const started = Date.now()
    const maxFiles = clampInt(options.maxFiles, 1, GREP_MAX_FILES, GREP_MAX_FILES)
    const maxFileBytes = clampInt(options.maxFileBytes, 1024, GREP_MAX_FILE_BYTES, GREP_MAX_FILE_BYTES)
    const deadline = clampInt(options.timeoutMs, 500, GREP_DEADLINE_MAX, GREP_DEADLINE_MS)
    const filesOnly = options.resultMode === 'files'
    let files = 0
    let bytes = 0
    let skippedFiles = 0
    let truncatedReason = ''
    const stop = (reason) => {
      if (truncatedReason === '') truncatedReason = reason
    }
    const visit = (directory, prefix) => {
      if (truncatedReason !== '') return
      if (files >= maxFiles) return stop('files')
      if (bytes >= GREP_MAX_BYTES) return stop('bytes')
      if (Date.now() - started > deadline) return stop('deadline')
      if (options.job && options.job.cancelled) return stop('cancelled')
      let listing
      try {
        listing = readdirSync(directory, { withFileTypes: true })
      } catch {
        return
      }
      for (const entry of listing) {
        if (truncatedReason !== '') return
        if (options.job && options.job.cancelled) return stop('cancelled')
        if (grepDirectoryExcluded(entry.name, options.includeIgnored)) continue
        const absolute = join(directory, entry.name)
        const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`
        if (entry.isDirectory()) {
          visit(absolute, relative)
          continue
        }
        if (!entry.isFile()) continue
        if (files >= maxFiles) return stop('files')
        if (bytes >= GREP_MAX_BYTES) return stop('bytes')
        if (Date.now() - started > deadline) return stop('deadline')
        files += 1
        // Skip oversized files before reading them: pulling a 2 GB blob into
        // memory to answer a text query would stall the whole Host.
        try {
          if (statSync(absolute).size > maxFileBytes) {
            skippedFiles += 1
            continue
          }
        } catch {
          skippedFiles += 1
          continue
        }
        let data
        try {
          data = readFileSync(absolute)
        } catch {
          skippedFiles += 1
          continue
        }
        bytes += data.length
        if (data.includes(0)) continue
        const text = data.toString('utf8')
        if (!matcher.test(text)) continue
        if (entries.length >= maxResults) return stop('results')
        if (filesOnly) {
          entries.push({ path: absolute, relative, size: data.length, line: 0, preview: '', matches: countMatches(text, query, options) })
        } else {
          const hit = firstMatchLine(text, matcher)
          entries.push({ path: absolute, relative, size: data.length, line: hit.line, preview: hit.preview })
        }
      }
    }
    visit(resolve(root), '')
    return {
      ok: true,
      query,
      entries,
      truncated: truncatedReason !== '',
      truncatedReason,
      scannedFiles: files,
      scannedBytes: bytes,
      skippedFiles,
    }
  }

  async function contentSearchRemote(remote, root, query, maxResults, options = {}) {
    const ignoreCase = Boolean(options.ignoreCase)
    const useRegex = Boolean(options.regex)
    if (useRegex) {
      try {
        // Validate here so a bad pattern is reported as a user error instead of
        // surfacing as an opaque grep exit code 2.
        new RegExp(query)
      } catch (error) {
        throw new ApiError('BAD_REQUEST', `正则表达式无效：${error.message}`)
      }
    }
    let searchRoot = root
    const subPath = typeof options.path === 'string' ? options.path.trim() : ''
    if (subPath !== '') {
      const normalized = posix.normalize(subPath).replace(/^\/+/, '')
      if (normalized === '..' || normalized.startsWith('../')) throw new ApiError('BAD_REQUEST', '搜索路径超出工作区范围')
      searchRoot = normalized === '' ? root : posix.join(root, normalized)
    }
    const ignores = options.includeIgnored
      ? [...GREP_ALWAYS_EXCLUDED]
      : GREP_EXCLUDED_DIRS
    const excludes = ignores.map((dir) => `--exclude-dir=${shellQuoteArg(dir)}`).join(' ')
    const pattern = useRegex ? `-E ${shellQuoteArg(query)}` : `-e ${shellQuoteArg(query)}`
    const filesOnly = options.resultMode === 'files'
    const deadline = clampInt(options.timeoutMs, 500, GREP_DEADLINE_MAX, GREP_DEADLINE_MS)
    const listFlag = filesOnly ? 'Il' : 'In'
    const command = `grep -r${listFlag}${ignoreCase ? 'i' : ''} --binary-files=without-match ${excludes} ${pattern}`
      + ` -- ${shellQuoteArg(searchRoot)} 2>/dev/null | head -n ${maxResults + 1}`
    let result
    try {
      result = await remote.exec(command, { timeoutMs: Math.max(deadline + 2000, 20000) })
    } catch (error) {
      // A timeout means "we looked, but not everywhere": report it as a
      // truncated result instead of failing the whole search.
      return {
        ok: true, query, entries: [], truncated: true, truncatedReason: 'deadline',
        scannedFiles: 0, scannedBytes: 0, skippedFiles: 0,
      }
    }
    if (result.code !== 0 && String(result.stdout || '').trim() === '') {
      // grep exits 1 when nothing matched; a real failure has code > 1.
      if (result.code > 1) {
        const detail = String(result.stderr || '').trim().slice(0, 200)
        if (result.code === 2 && /invalid/i.test(detail)) throw new ApiError('BAD_REQUEST', `正则表达式无效：${detail}`)
        throw new ApiError('INTERNAL', `内容搜索失败：${detail}`)
      }
      return {
        ok: true, query, entries: [], truncated: false, truncatedReason: '',
        scannedFiles: 0, scannedBytes: 0, skippedFiles: 0,
      }
    }
    const lines = String(result.stdout || '').replace(/\r/g, '').split('\n').filter((line) => line.trim() !== '')
    const entries = []
    const seen = new Set()
    let truncatedReason = ''
    for (const raw of lines) {
      if (entries.length >= maxResults) {
        truncatedReason = 'results'
        break
      }
      const common = filesOnly ? /^(.*)$/.exec(raw) : /^(.*?):(\d+):(.*)$/.exec(raw)
      if (!common) continue
      const file = common[1]
      seen.add(file)
      const relative = file.startsWith(`${searchRoot}/`) ? file.slice(searchRoot.length + 1) : file
      entries.push({
        path: file,
        relative,
        size: null,
        line: filesOnly ? 0 : Number(common[2]),
        preview: filesOnly ? '' : common[3].replace(/\s+/g, ' ').trim().slice(0, GREP_PREVIEW_CHARS),
      })
    }
    if (truncatedReason === '' && lines.length > maxResults) truncatedReason = 'results'
    return {
      ok: true,
      query,
      entries,
      truncated: truncatedReason !== '',
      truncatedReason,
      scannedFiles: seen.size,
      scannedBytes: 0,
      skippedFiles: 0,
    }
  }

  // ── path completion (`fs.references`, 0.18.0) ─────────────────────────────
  // Ordering rule: an exact file name wins, then names that start with the
  // query, then anything else — shorter paths first inside each group, so the
  // obvious candidate is always at the top of the list.

  function rankReferenceCandidates(list, needle, limit) {
    const scored = list.map((item) => {
      const name = item.name.toLowerCase()
      let score = 2
      if (name === needle) score = 0
      else if (name.startsWith(needle)) score = 1
      return { item, score }
    })
    scored.sort((left, right) => {
      if (left.score !== right.score) return left.score - right.score
      if (left.item.relative.length !== right.item.relative.length) {
        return left.item.relative.length - right.item.relative.length
      }
      return left.item.relative.localeCompare(right.item.relative)
    })
    return scored.slice(0, limit).map((entry) => entry.item)
  }

  function referenceCandidatesLocal(root, query, limit, options = {}) {
    const needle = query.toLowerCase()
    const started = Date.now()
    const hits = []
    let visited = 0
    let truncated = false
    const walk = (directory, prefix) => {
      if (truncated) return
      if (visited >= REFERENCE_MAX_ENTRIES || Date.now() - started > REFERENCE_DEADLINE_MS) {
        truncated = true
        return
      }
      let listing
      try {
        listing = readdirSync(directory, { withFileTypes: true })
      } catch {
        return
      }
      for (const entry of listing) {
        if (visited >= REFERENCE_MAX_ENTRIES || Date.now() - started > REFERENCE_DEADLINE_MS) {
          truncated = true
          return
        }
        if (grepDirectoryExcluded(entry.name, options.includeIgnored)) continue
        visited += 1
        const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`
        if (entry.isDirectory()) {
          if (relative.toLowerCase().indexOf(needle) !== -1) {
            hits.push({ relative, name: entry.name, kind: 'directory' })
          }
          walk(join(directory, entry.name), relative)
        } else if (entry.isFile() && relative.toLowerCase().indexOf(needle) !== -1) {
          hits.push({ relative, name: entry.name, kind: 'file' })
        }
      }
    }
    walk(resolve(root), '')
    const candidates = rankReferenceCandidates(hits, needle, limit)
    return { ok: true, query, candidates, total: hits.length, truncated, scannedEntries: visited }
  }

  async function referenceCandidatesRemote(remote, root, query, limit, options = {}) {
    const needle = query.toLowerCase()
    const ignores = options.includeIgnored ? [...GREP_ALWAYS_EXCLUDED] : GREP_EXCLUDED_DIRS
    const excluded = ignores.length === 0
      ? ''
      : ` | grep -Ev ${shellQuoteArg(ignores.map((dir) => `/${dir}/`).join('|'))}`
    const command = `find ${shellQuoteArg(root)} -mindepth 1 -printf '%y\\t%p\\n' 2>/dev/null`
      + `${excluded} | head -n ${REFERENCE_MAX_ENTRIES + 1}`
    let result
    try {
      result = await remote.exec(command, { timeoutMs: 20000 })
    } catch {
      return { ok: true, query, candidates: [], total: 0, truncated: true, scannedEntries: 0 }
    }
    const rows = String(result.stdout || '').split('\n').filter((line) => line.indexOf('\t') !== -1)
    const truncated = rows.length > REFERENCE_MAX_ENTRIES
    const hits = []
    for (const row of rows.slice(0, REFERENCE_MAX_ENTRIES)) {
      const tab = row.indexOf('\t')
      const kindCode = row.slice(0, tab)
      const absolute = row.slice(tab + 1)
      const kind = kindCode === 'd' ? 'directory' : kindCode === 'f' ? 'file' : ''
      if (kind === '') continue
      const relative = absolute.startsWith(`${root}/`) ? absolute.slice(root.length + 1) : absolute
      if (relative.toLowerCase().indexOf(needle) === -1) continue
      hits.push({ relative, name: posix.basename(relative), kind })
    }
    return {
      ok: true,
      query,
      candidates: rankReferenceCandidates(hits, needle, limit),
      total: hits.length,
      truncated,
      scannedEntries: rows.length,
    }
  }

  // ── remote command execution ──────────────────────────────────────────────

  /**
   * Append-only audit trail for `hosts.exec` (0.17.0). Every attempt is logged,
   * refusals included, so a later "did the agent run anything?" question has an
   * answer even when the command never reached the host.
   */
  const execAuditFile = () => join(dir, EXEC_AUDIT_NAME)

  const rotateExecAudit = async () => {
    const file = execAuditFile()
    const info = await fsStat(file).catch(() => null)
    if (!info || info.size < EXEC_AUDIT_MAX_BYTES) return
    await rm(`${file}.1`, { force: true }).catch(() => {})
    await rename(file, `${file}.1`).catch(() => {})
  }

  const appendExecAudit = async (entry) => {
    const file = execAuditFile()
    const line = `${JSON.stringify(entry)}\n`
    try {
      await rotateExecAudit()
      await appendFile(file, line, { mode: 0o600 })
    } catch {
      // Auditing must not turn a successful command into a failure, but a
      // silently unwritable log is worse: surface it on stderr once.
      if (!appendExecAudit.warned) {
        appendExecAudit.warned = true
        console.error('[dsh-linked-workspace] cannot write the exec audit log')
      }
    }
  }

  const clipOutput = (text, budget) => {
    const value = String(text || '')
    return {
      text: value.length > budget ? value.slice(0, budget) : value,
      bytes: Buffer.byteLength(value, 'utf8'),
      truncated: value.length > budget,
    }
  }

  // ── method table ─────────────────────────────────────────────────────────

  // The trigger hands us a bare session id, the registry stores "session-<id>".
  function sameSessionIdKey(value) {
    const text = String(value == null ? '' : value).trim().toLowerCase()
    return text.startsWith('session-') ? text.slice('session-'.length) : text
  }

  // Windows paths are case-insensitive and may mix separators; compare the
  // resolved forms so a session cwd still matches its workspace record.
  function sameWorkspacePath(left, right) {
    const a = String(left == null ? '' : left)
    const b = String(right == null ? '' : right)
    if (a === '' || b === '') return false
    const normalize = (value) => {
      let text = value
      try {
        text = resolve(value)
      } catch (error) {
        text = value
      }
      text = text.replace(/\\/g, '/').replace(/\/+$/, '')
      return process.platform === 'win32' ? text.toLowerCase() : text
    }
    return normalize(a) === normalize(b)
  }

  const methods = {
    async 'hosts.list'(params) {
      const hosts = await refreshHosts(Boolean(params && params.refresh))
      return {
        hosts: hosts.map((host) => ({
          id: host.id,
          name: host.name,
          host: host.host,
          port: host.port,
          username: host.username,
          authType: host.authType,
          source: host.source,
          hasCredential: host.hasCredential,
          hasStoredPassword: Boolean(host.hasStoredPassword),
        })),
      }
    },

    /**
     * Cheap connection-state read for the sidebar. Reading it never dials, so the
     * client can poll it to keep the workspace cards honest: a dropped socket is
     * recorded by noteConnectionLost(), a successful request by connectHost().
     */
    async 'hosts.status'(params = {}) {
      const requested = Array.isArray(params.hostIds) ? params.hostIds : null
      const ids = new Set()
      if (requested) {
        for (const id of requested) if (typeof id === 'string' && id !== '') ids.add(id)
      } else {
        for (const host of await refreshHosts()) ids.add(host.id)
        for (const record of linkedStore.list()) if (record && record.hostId) ids.add(record.hostId)
        for (const record of remoteStore.list()) if (record && record.hostId) ids.add(record.hostId)
      }
      const statuses = {}
      for (const id of ids) statuses[id] = hostStatusView(id)
      return { statuses }
    },

    /**
     * Drop whatever socket we hold for this host and dial again.
     *
     * `hosts.status` never dials, so a host whose status went stale (a slept
     * laptop, a server that came back) keeps reporting "not connected" until
     * something asks for a file. This is the explicit escape hatch: it returns
     * the resulting status instead of throwing, so the caller can show the real
     * reason in the card.
     */
    async 'hosts.reconnect'(params = {}) {
      const host = await findHost(params.hostId)
      const live = pool.connection(host.id)
      if (live) {
        pool.connections.delete(host.id)
        live.dispose().catch(() => {})
      }
      const startedAt = Date.now()
      try {
        await pool.remote(host)
        pool.setStatus(host.id, { state: 'connected', latencyMs: Date.now() - startedAt })
      } catch (error) {
        const message = error && error.message ? String(error.message) : String(error)
        pool.setStatus(host.id, { state: 'error', reason: 'connect', message })
      }
      return { hostId: host.id, ...hostStatusView(host.id) }
    },

    /**
     * Store a credential for one SSH host on this machine.
     *
     * This is what makes the plugin usable without `dsh-ssh-tunnel`: a host from
     * `~/.ssh/config` that has no `IdentityFile` becomes selectable once a
     * password is stored here. The secret is written to
     * `<dataDir>/ssh-credentials.json` (mode 0600) and never returned.
     */
    async 'hosts.credentials'(params = {}) {
      const hostId = typeof params.hostId === 'string' ? params.hostId.trim() : ''
      if (!hostId) throw new ApiError('BAD_REQUEST', 'hostId is required')
      const clear = params.clear === true
      const password = typeof params.password === 'string' ? params.password : ''
      const passphrase = typeof params.passphrase === 'string' ? params.passphrase : ''
      const privateKey = typeof params.privateKey === 'string' ? params.privateKey : ''
      if (!clear && !password && !passphrase && !privateKey) {
        throw new ApiError('BAD_REQUEST', '请填写 SSH 密码（或用 clear 清除已保存的凭据）')
      }
      const host = await findHost(hostId)
      // A live socket authenticated with the old credential must be dropped so
      // the next request dials again.
      const live = pool.connection(hostId)
      if (live) {
        pool.connections.delete(hostId)
        live.dispose().catch(() => {})
      }
      await writeLocalCredential(join(dir, 'ssh-credentials.json'), hostId, clear
        ? null
        : { password, passphrase, privateKey })
      const hosts = await refreshHosts(true)
      const updated = hosts.find((item) => item.id === host.id) || host
      return {
        hostId: host.id,
        authType: updated.authType,
        hasCredential: Boolean(updated.hasCredential),
        hasStoredPassword: Boolean(updated.hasStoredPassword),
      }
    },

    async 'hosts.browse'(params = {}) {
      const host = await findHost(params.hostId)
      const remote = await connectHost(host)
      const home = await remote.homeDir()
      const requested = typeof params.path === 'string' && params.path.trim() !== '' ? params.path.trim() : home
      const target = await normalizeRemotePath(remote, requested)
      const listing = await remote.listDir(target)
      const entries = listing.entries
        .filter((entry) => entry.type === 'dir' || entry.type === 'file')
        .map((entry) => ({
          name: entry.name,
          path: entry.path,
          type: entry.type,
          size: entry.size,
          mtime: entry.mtime,
        }))
      return {
        path: target,
        parent: target === '/' ? null : posix.dirname(target),
        home,
        entries,
      }
    },

    async 'hosts.mkdir'(params = {}) {
      const host = await findHost(params.hostId)
      const remote = await connectHost(host)
      const rawParent = typeof params.path === 'string' && params.path.trim() !== ''
        ? params.path
        : await remote.homeDir()
      const parent = await normalizeRemotePath(remote, rawParent)
      const name = typeof params.name === 'string' ? params.name.trim() : ''
      if (name === '' || name === '.' || name === '..' || /[/\\\u0000]/.test(name)) {
        throw new ApiError('BAD_REQUEST', '文件夹名称无效')
      }
      const target = posix.join(parent, name)
      const existing = await remote.stat(target).catch(() => null)
      if (existing) throw new ApiError('FS_EXISTS', `远程目录已存在: ${target}`)
      await remote.mkdirp(target)
      return { path: target }
    },

    // Free space on the volume that holds a remote path (F2). `df -Pk` is the
    // portable form: one line of numbers in 1K blocks.
    /**
     * Every remembered host key, so a changed one can be forgotten in the UI
     * instead of hand-editing `known_hosts.json` (0.20.0).
     */
    async 'hosts.forward'(params = {}) {
      const host = await findHost(params.hostId)
      const remotePort = clampInt(params.remotePort, 1, 65535, 0)
      if (remotePort === 0) throw new ApiError('BAD_REQUEST', 'remotePort 必须是 1–65535')
      const remoteHost = typeof params.remoteHost === 'string' && params.remoteHost.trim() !== ''
        ? params.remoteHost.trim()
        : '127.0.0.1'
      const wantedPort = clampInt(params.localPort, 1, 65535, 0)
      const existing = [...forwardServers.values()].find((item) => item.hostId === host.id
        && item.remotePort === remotePort && item.remoteHost === remoteHost)
      if (existing) return { forward: forwardView(existing) }
      const record = await openForward({
        id: randomUUID(),
        hostId: host.id,
        hostName: host.name || host.id,
        remoteHost,
        remotePort,
        localPort: wantedPort,
        startedAt: Date.now(),
      }, true)
      forwardServers.set(record.id, record)
      forwardPending.delete(record.id)
      saveForwardDefs()
      return { forward: forwardView(record) }
    },

    async 'hosts.forwards'() {
      const live = [...forwardServers.values()].map(forwardView)
      // A tunnel whose port was taken on restart is still a definition the user
      // owns: list it with the reason instead of hiding it.
      const stuck = [...forwardPending.values()].map((item) => ({
        ...forwardView({ ...item.def, localPort: 0 }),
        url: '',
        error: item.error,
      }))
      return { forwards: [...live, ...stuck] }
    },

    async 'hosts.unforward'(params = {}) {
      const id = typeof params.id === 'string' ? params.id.trim() : ''
      const record = forwardServers.get(id)
      const stuck = forwardPending.get(id)
      if (!record && !stuck) return { removed: false }
      if (record) {
        try { record.server.close() } catch { /* already closed */ }
        forwardServers.delete(id)
      }
      forwardPending.delete(id)
      saveForwardDefs()
      return { removed: true }
    },

    async 'hosts.hostKeys'() {
      const entries = await listKnownHosts(join(dir, 'known_hosts.json'))
      let hosts = []
      try {
        hosts = await refreshHosts()
      } catch {
        hosts = []
      }
      const byAuthority = new Map()
      for (const host of hosts) {
        const authority = `${host.host}:${host.port === 22 ? 22 : host.port}`
        byAuthority.set(authority, { hostId: host.id, hostName: host.name || host.host })
      }
      return {
        entries: entries.map((entry) => {
          const owner = byAuthority.get(entry.authority) || {}
          return {
            authority: entry.authority,
            fingerprint: entry.fingerprint,
            firstSeen: entry.firstSeen,
            hostId: owner.hostId || '',
            hostName: owner.hostName || '',
          }
        }),
      }
    },

    /**
     * Drop the remembered host key for one host. The next connection goes back
     * to a first-use decision (or a refusal while the policy is `strict`).
     */
    async 'hosts.forgetHostKey'(params = {}) {
      const requestedAuthority = typeof params.authority === 'string' && params.authority.trim() !== ''
        ? params.authority.trim()
        : '';
      let host = null;
      if (typeof params.hostId === 'string' && params.hostId.trim() !== '') {
        host = await findHost(params.hostId.trim());
      } else if (!requestedAuthority) {
        throw new ApiError('BAD_REQUEST', 'hostId 或 authority 必须提供一个');
      }
      const authority = requestedAuthority || `${host.host}:${host.port}`;
      if (host) {
        const connection = pool.connections.get(host.id);
        if (connection) {
          pool.connections.delete(host.id);
          await connection.remote.dispose().catch(() => {});
        }
      }
      const removed = await forgetKnownHost(join(dir, 'known_hosts.json'), authority);
      if (removed) log('info', `forgot the host key for ${authority}`);
      return { authority, removed };
    },

    async 'hosts.df'(params = {}) {
      const host = await findHost(params.hostId)
      const remote = await connectHost(host)
      const rawPath = typeof params.path === 'string' && params.path.trim() !== ''
        ? params.path
        : await remote.homeDir()
      const target = await normalizeRemotePath(remote, rawPath)
      const result = await remote.exec(`df -Pk ${shellQuoteArg(target)} 2>/dev/null || true`)
      const lines = String(result.stdout || '').trim().split('\n')
      if (lines.length < 2) return { disk: null }
      const cols = lines[lines.length - 1].trim().split(/\s+/)
      if (cols.length < 6) return { disk: null }
      const size = Number(cols[1]) * 1024
      const used = Number(cols[2]) * 1024
      const avail = Number(cols[3]) * 1024
      if (!Number.isFinite(size) || !Number.isFinite(avail)) return { disk: null }
      const percent = size > 0 ? Math.round((used / size) * 100) : 0
      return { disk: { path: target, size, used, avail, percent } }
    },

    /**
     * Runs one non-interactive command on the remote host (0.17.0).
     *
     * Three gates must all pass: the feature switch, the host allow-list and —
     * when it is configured — the workspace allow-list. Every attempt, refusals
     * included, is written to `exec-audit.jsonl` before the caller hears back.
     */
    async 'hosts.exec'(params = {}) {
      const settings = settingsStore.get()
      const startedAt = new Date().toISOString()
      const auditId = randomUUID()
      const command = String(typeof params.command === 'string' ? params.command : '').replace(/\r\n/g, '\n').trim()

      let scope = null
      let host = null
      if (typeof params.linkedId === 'string' && params.linkedId.trim() !== '') {
        scope = await requireScope({ linkedId: params.linkedId })
      } else if (typeof params.remoteId === 'string' && params.remoteId.trim() !== '') {
        scope = await requireScope({ remoteId: params.remoteId })
      }
      if (scope) host = await findHost(scope.record.hostId)
      else if (typeof params.hostId === 'string' && params.hostId.trim() !== '') host = await findHost(params.hostId.trim())
      else throw new ApiError('BAD_REQUEST', 'hostId、linkedId 或 remoteId 三选一')

      const hostId = host.id
      const hostName = host.name || host.host || hostId
      const kind = scope ? scope.kind : 'host'
      const workspaceId = scope && scope.record.workspaceId ? scope.record.workspaceId : ''

      const audit = (extra) => appendExecAudit({
        ts: startedAt, auditId, hostId, hostName, workspaceId, kind, command, ...extra,
      })
      const denied = async (code, message) => {
        await audit({ refusal: code, message })
        return new ApiError(code, message)
      }

      if (settings.execEnabled !== true) {
        throw await denied('EXEC_DISABLED', '远端命令执行未启用：先到「设置 → 联动工作区 → 远端命令执行」打开开关，并把主机加入白名单')
      }
      if (!settings.execHostIds.includes(hostId)) {
        throw await denied('EXEC_HOST_NOT_ALLOWED', `主机「${hostName}」不在远端命令执行的白名单里`)
      }
      const workspaceAllow = settings.execWorkspaceIds
      if (workspaceAllow.length > 0) {
        const allowed = Boolean(scope)
          && (workspaceAllow.includes(workspaceId) || workspaceAllow.includes(scope.record.id))
        if (!allowed) {
          const label = scope ? (scope.record.name || scope.record.id) : hostName
          throw await denied('EXEC_WORKSPACE_NOT_ALLOWED', `「${label}」不在远端命令执行的工作区白名单里`)
        }
      }
      if (command === '') throw await denied('BAD_REQUEST', 'command 不能为空')
      if (command.length > EXEC_MAX_COMMAND) {
        throw await denied('BAD_REQUEST', `命令太长（上限 ${EXEC_MAX_COMMAND} 字符）`)
      }

      let cwd = scope ? scope.root : ''
      if (typeof params.cwd === 'string' && params.cwd.trim() !== '') {
        if (scope) {
          cwd = scopeTarget(scope, params.cwd)
        } else {
          const text = params.cwd.trim()
          if (!text.startsWith('/')) throw await denied('BAD_REQUEST', 'cwd 需要是绝对路径')
          cwd = posix.resolve(text)
        }
      }

      const timeoutMs = clampInt(params.timeoutMs, 1000, EXEC_TIMEOUT_MAX, settings.execTimeoutMs || EXEC_TIMEOUT_DEFAULT)
      const budget = clampInt(settings.execMaxOutputChars, 1000, EXEC_OUTPUT_MAX, EXEC_OUTPUT_DEFAULT)
      const perStream = Math.max(1000, Math.floor(budget / 2))
      const shell = settings.execShell ? String(settings.execShell) : ''
      const script = shell ? `${shell} -lc ${shellQuoteArg(command)}` : command
      const wrapped = cwd ? `cd ${shellQuoteArg(cwd)} && ${script}` : script

      const started = Date.now()
      let result
      try {
        const remote = scope ? scope.remote : await connectHost(host)
        result = await remote.exec(wrapped, { timeoutMs, encoding: settings.outputEncoding })
      } catch (error) {
        const durationMs = Date.now() - started
        const timedOut = error && error.code === 'TIMEOUT'
        const message = error && error.message ? error.message : String(error)
        await audit({ cwd, exitCode: null, durationMs, error: message })
        if (timedOut) {
          throw new ApiError('EXEC_TIMEOUT', `命令超时（${timeoutMs} ms 后中止）：${command.slice(0, 120)}`)
        }
        throw new ApiError('EXEC_FAILED', message)
      }

      const durationMs = Date.now() - started
      const out = clipOutput(result.stdout, perStream)
      const err = clipOutput(result.stderr, perStream)
      const exitCode = Number.isFinite(result.code) ? result.code : 0
      const truncated = out.truncated || err.truncated
      const stdoutHead = out.text.slice(0, EXEC_OUTPUT_HEAD)
      const stderrHead = err.text.slice(0, EXEC_OUTPUT_HEAD)
      await audit({
        cwd,
        exitCode,
        durationMs,
        stdoutBytes: out.bytes,
        stderrBytes: err.bytes,
        truncated,
        stdoutHead,
        stderrHead,
      })
      return {
        hostId,
        hostName,
        workspaceId,
        kind,
        command,
        cwd,
        exitCode,
        stdout: out.text,
        stderr: err.text,
        stdoutBytes: out.bytes,
        stderrBytes: err.bytes,
        truncated,
        durationMs,
        startedAt,
        auditId,
      }
    },

    async 'fs.list'(params = {}) {
      const scope = await requireScope(params)
      const target = params.path === undefined || params.path === ''
        ? scope.root
        : scopeTarget(scope, params.path)
      const limit = Math.min(Math.max(Number(params.limit) || LIST_PAGE_SIZE, 1), LIST_PAGE_MAX)
      const requestedOffset = Math.max(Number(params.offset) || 0, 0)
      const key = listingCacheKey(scope, target)
      let listing
      if (requestedOffset > 0) {
        const hit = listingCache.get(key)
        if (hit && Date.now() - hit.at < LISTING_CACHE_TTL_MS) listing = hit.listing
      }
      if (!listing) {
        listing = await scope.remote.listDir(target)
        rememberListing(key, listing)
      }
      const all = listing.entries.map((entry) => ({
        name: entry.name,
        path: entry.path,
        type: entry.type,
        ...(entry.linkTarget ? { linkTarget: entry.linkTarget } : {}),
        size: entry.size,
        mtime: entry.mtime,
        relative: scopeRelative(scope, entry.path),
      }))
      const page = pageWindow({ limit, offset: requestedOffset }, all.length)
      return {
        path: target,
        entries: all.slice(page.offset, page.offset + page.limit),
        total: all.length,
        offset: page.offset,
        limit: page.limit,
        hasMore: page.offset + page.limit < all.length,
      }
    },

    async 'fs.read'(params = {}) {
      const scope = await requireScope(params)
      const target = scopeTarget(scope, params.path)
      let stat = await scope.remote.stat(target)
      // A link to a directory must fail the same way a directory does, so the
      // guard looks through the link instead of treating it as a file.
      if (stat.type === 'symlink') stat = await scope.remote.statFollow(target)
      if (stat.type === 'dir') throw new ApiError('FS_IS_DIR', '目标是目录，无法作为文件读取')
      // `preview` lifts the editor's 2 MB ceiling to the preview cap, so a
      // read-only preview (HTML pages, build logs) can show files the editor
      // refuses to edit. Editing stays capped at EDITABLE_LIMIT either way.
      const previewing = params.preview === true
      const softLimit = previewing ? PREVIEW_CAP : EDITABLE_LIMIT
      const hardLimit = previewing ? PREVIEW_CAP : READ_CAP
      const limit = Math.min(Math.max(Number(params.maxBytes) || softLimit, 1024), hardLimit)
      const tooLarge = stat.size > softLimit
      const read = await scope.remote.readFile(target, { maxBytes: tooLarge ? Math.min(PEEK_LIMIT, limit) : limit })
      const truncated = read.truncated || read.data.length < stat.size
      const binary = looksBinary(read.data)
      const content = binary ? '' : decodeUtf8(read.data)
      if (!binary) await scopeMirror(scope, target, read.data)
      return {
        path: target,
        relative: scopeRelative(scope, target),
        content,
        size: stat.size,
        mtime: stat.mtime,
        truncated,
        binary,
        tooLarge,
        editable: !binary && !tooLarge && !truncated,
        encoding: 'utf-8',
      }
    },

    async 'media.read'(params = {}) {
      const scope = await requireScope(params)
      const target = scopeTarget(scope, params.path)
      const mime = imageMimeOf(target)
      if (!mime) throw new ApiError('BAD_REQUEST', '该文件不是支持的图片格式')
      let stat = await scope.remote.stat(target)
      if (stat.type === 'symlink') stat = await scope.remote.statFollow(target)
      if (stat.type === 'dir') throw new ApiError('FS_IS_DIR', '目标是目录，无法预览')
      if (stat.size > MAX_MEDIA_BYTES) throw new ApiError('FS_TOO_LARGE', '图片超过 24 MB，无法预览')
      const read = await scope.remote.readFile(target, { maxBytes: MAX_MEDIA_BYTES })
      return {
        path: target,
        size: stat.size,
        mtime: stat.mtime,
        mime,
        base64: read.data.toString('base64'),
      }
    },

    async 'fs.write'(params = {}) {
      const scope = await requireScope(params)
      if (typeof params.content !== 'string') throw new ApiError('BAD_REQUEST', 'content is required')
      const bytes = Buffer.byteLength(params.content, 'utf8')
      if (bytes > MAX_WRITE_BYTES) throw new ApiError('FS_TOO_LARGE', '文件超过 8 MB，无法在工作区编辑器中保存')
      const target = scopeTarget(scope, params.path)
      let current
      try {
        current = await scope.remote.stat(target)
      } catch (error) {
        const apiError = asApiError(error)
        if (apiError.code !== 'FS_NOT_FOUND') throw apiError
        current = undefined
      }
      if (params.createOnly === true && current) throw new ApiError('FS_EXISTS', '目标已存在，请使用其他名称')
      if (current && current.type === 'dir') throw new ApiError('FS_IS_DIR', '目标是目录，无法写入')
      if (current && typeof params.expectedMtime === 'number' && params.expectedMtime > 0) {
        const currentSeconds = Math.floor(current.mtime / 1000)
        const expectedSeconds = Math.floor(params.expectedMtime / 1000)
        if (currentSeconds !== expectedSeconds) {
          throw new ApiError('CONFLICT', '远端文件已被其他人修改，请重新加载后再保存')
        }
      }
      const data = Buffer.from(params.content, 'utf8')
      const info = await scope.remote.writeFileAtomic(target, data, {
        mode: current ? current.mode : undefined,
      })
      await scopeMirror(scope, target, data)
      forgetListings()
      return { path: target, size: info.size, mtime: info.mtime }
    },

    async 'docs.read'(params = {}) {
      const target = await docTarget(params)
      const kind = assertDocKind(target.path)
      if (kind === 'pdf') {
        const cached = await ensureDocCache(target)
        const data = await runDocTool(['read', '--kind', 'pdf', '--file', cached.file])
        return { ...data, path: target.path, size: cached.size, mtime: cached.mtime, cached: true }
      }
      const current = await readDocBytes(target, target)
      if (kind === 'markdown') {
        if (looksBinary(current.data)) throw new ApiError('DOC_BINARY', 'Markdown 文件包含二进制内容')
        return { kind, path: target.path, text: decodeUtf8(current.data), size: current.size, mtime: current.mtime }
      }
      const temp = await makeDocTemp()
      try {
        const input = temp.file('input.' + (kind === 'markdown' ? 'md' : kind))
        writeFileSync(input, current.data)
        const data = await runDocTool(['read', '--kind', kind, '--file', input])
        return { ...data, path: target.path, size: current.size, mtime: current.mtime }
      } finally {
        temp.cleanup()
      }
    },

    /**
     * Plain text of a document, for the model rather than the viewer.
     * `docs.read` returns page images so the panel can render them; this returns
     * extractable text so an agent can actually read a PDF, Word, Excel or
     * PowerPoint file instead of installing a parser of its own.
     */
    async 'docs.text'(params = {}) {
      const target = await docTarget(params)
      const kind = assertDocKind(target.path)
      const limit = clampInt(params.maxChars, 1000, 200000, 40000)
      const stat = await docStat(target)
      if (kind === 'markdown') {
        const current = await readDocBytes(target, target)
        if (looksBinary(current.data)) throw new ApiError('DOC_BINARY', 'Markdown 文件包含二进制内容')
        const raw = decodeUtf8(current.data)
        const truncated = raw.length > limit
        return {
          kind,
          path: target.path,
          size: current.size,
          mtime: current.mtime,
          pageCount: null,
          text: truncated ? raw.slice(0, limit) + '\n…(truncated)' : raw,
          truncated,
        }
      }
      const temp = await makeDocTemp()
      try {
        let input
        if (kind === 'pdf') {
          input = (await ensureDocCache(target)).file
        } else {
          const current = await readDocBytes(target, target)
          input = temp.file('input.' + kind)
          writeFileSync(input, current.data)
        }
        const data = await runDocTool(['read-text', '--kind', kind, '--file', input], 180000)
        const flat = flattenDocText(kind, data, limit)
        const pageCount = kind === 'pdf'
          ? (data.pageCount || 0)
          : kind === 'pptx' ? (data.slides || []).length : kind === 'xlsx' ? (data.sheets || []).length : null
        return {
          kind,
          path: target.path,
          size: stat ? stat.size : null,
          mtime: stat ? stat.mtime : null,
          pageCount,
          text: flat.text,
          truncated: flat.truncated,
        }
      } finally {
        temp.cleanup()
      }
    },

    /**
     * Render one page of a Word/Excel/PowerPoint document. The preview is
     * read-only on purpose: a converted PDF is the only way to keep the layout
     * intact, and it cannot be written back into the original file.
     */
    async 'docs.officePage'(params = {}) {
      const target = await docTarget(params)
      const kind = assertDocKind(target.path)
      if (kind !== 'docx' && kind !== 'xlsx' && kind !== 'pptx') {
        throw new ApiError('BAD_REQUEST', '只有 Word、Excel 与 PowerPoint 需要这种渲染')
      }
      const page = Number(params.page)
      if (!Number.isInteger(page) || page < 0) throw new ApiError('BAD_REQUEST', '页码无效')
      const engine = sofficePath() === '' ? '' : 'libreoffice'
      if (engine === '') {
        throw new ApiError('NO_RENDERER', '这台机器上没有 LibreOffice，无法渲染 Office 文档')
      }
      const current = await readDocBytes(target, target)
      const pdf = await officePdfFor(current.data, kind)
      const rendered = await runDocTool(['read', '--kind', 'pdf', '--file', pdf, '--page', String(page)])
      return { kind, engine, path: target.path, mtime: current.mtime, ...rendered }
    },

    /**
     * The Office preview used to arrive as one PNG per page. The converted PDF
     * is already cached by content hash, so give the browser its URL instead and
     * let the built-in viewer handle selection, search and zoom.
     */
    async 'docs.officePdf'(params = {}) {
      const target = await docTarget(params)
      const kind = assertDocKind(target.path)
      if (!OFFICE_KINDS.has(kind)) throw new ApiError('BAD_REQUEST', '只有 Office 文档需要转换')
      if (sofficePath() === '') throw new ApiError('NO_RENDERER', '这台机器上没有 LibreOffice，无法渲染 Office 文档')
      const current = await readDocBytes(target, target)
      const pdf = await officePdfFor(current.data, kind)
      const hash = basename(pdf, '.pdf')
      let pageCount = 0
      try {
        const probe = await runDocTool(['read', '--kind', 'pdf', '--file', pdf, '--page', '0'])
        pageCount = Number(probe.pageCount) || 0
      } catch {
        pageCount = 0
      }
      return {
        kind,
        engine: 'libreoffice',
        path: target.path,
        mtime: current.mtime,
        size: current.size,
        pageCount,
        url: `${CACHE_PREFIX}/${hash}.pdf`,
      }
    },

    async 'docs.pdfPage'(params = {}) {
      const target = await docTarget(params)
      assertDocKind(target.path, 'pdf')
      const page = Number(params.page)
      if (!Number.isInteger(page) || page < 0) throw new ApiError('BAD_REQUEST', '页码无效')
      const cached = await ensureDocCache(target)
      return await runDocTool(['read', '--kind', 'pdf', '--file', cached.file, '--page', String(page)])
    },

    async 'docs.write'(params = {}) {
      const target = await docTarget(params)
      const kind = assertDocKind(target.path)
      const data = params.data
      if (!data || typeof data !== 'object') throw new ApiError('BAD_REQUEST', '缺少文档数据')
      if (typeof params.expectedMtime === 'number' && params.expectedMtime > 0) {
        const current = await docStat(target)
        if (current && Math.floor(current.mtime / 1000) !== Math.floor(params.expectedMtime / 1000)) {
          throw new ApiError('CONFLICT', '文件已被修改，请重新加载后再保存')
        }
      }
      if (kind === 'markdown') {
        if (typeof data.text !== 'string') throw new ApiError('BAD_REQUEST', 'Markdown 内容无效')
        const written = await writeDocBytes(target, Buffer.from(data.text, 'utf8'))
        return { kind, ...written }
      }
      let sourceFile
      if (kind === 'pdf') {
        sourceFile = (await ensureDocCache(target)).file
      } else {
        sourceFile = (await readDocBytes(target, target)).data
      }
      const temp = await makeDocTemp()
      try {
        const source = temp.file('source.' + kind)
        const spec = temp.file('data.json')
        const output = temp.file('output.' + kind)
        writeFileSync(source, Buffer.isBuffer(sourceFile) ? sourceFile : readFileSync(sourceFile))
        writeFileSync(spec, JSON.stringify(data))
        await runDocTool(['write', '--kind', kind, '--file', source, '--data', spec, '--out', output])
        const written = await writeDocBytes(target, readFileSync(output))
        return { kind, ...written }
      } finally {
        temp.cleanup()
      }
    },

    async 'docs.create'(params = {}) {
      const target = await docTarget(params)
      const kind = assertDocKind(target.path, params.kind)
      const existing = await docStat(target)
      if (existing) throw new ApiError('FS_EXISTS', '目标文件已存在')
      const temp = await makeDocTemp()
      try {
        const cliKind = kind === 'markdown' ? 'md' : kind
        const output = temp.file('new.' + cliKind)
        await runDocTool(['create', '--kind', cliKind, '--out', output])
        const written = await writeDocBytes(target, readFileSync(output))
        return { kind, ...written }
      } finally {
        temp.cleanup()
      }
    },

    async 'docs.mdPreview'(params = {}) {
      const target = await docTarget(params)
      assertDocKind(target.path, 'markdown')
      let text = typeof params.text === 'string' ? params.text : null
      if (text === null) {
        // Do not ship a document the preview would refuse anyway: UTF-8 needs
        // at most three bytes per character in the BMP, so a file above 3x the
        // ceiling cannot fit. One stat beats a pointless transfer.
        const info = await docStat(target)
        if (Number(info.size) > PREVIEW_MAX_CHARS * 3) {
          return { kind: 'markdown-preview-too-large', bytes: Number(info.size), limit: PREVIEW_MAX_CHARS }
        }
        const current = await readDocBytes(target, target)
        text = decodeUtf8(current.data)
      }
      // Rendered in-process on purpose: the previous implementation shelled out
      // to `node scripts/md-to-html.mjs`, and a DSH process without `node` on its
      // PATH silently fell back to a plain renderer — every formula came out as
      // raw `$$…$$` text.
      // D1: never render an unbounded document on the event loop. The caller
      // turns this answer into "too large — showing the editor".
      if (text.length > PREVIEW_MAX_CHARS) {
        return { kind: 'markdown-preview-too-large', chars: text.length, limit: PREVIEW_MAX_CHARS }
      }
      // F2: keep the last few previews. The key is the text itself, because the
      // caller may send unsaved text, in which case path + mtime would be stale.
      // The path is part of the key: relative images are rewritten against the
      // document's own directory, so the same text in two folders renders
      // differently.
      const cacheKey = createHash('sha1').update(target.path + '\u0000' + text).digest('hex')
      const cached = previewCache.get(cacheKey)
      if (typeof cached === 'string') {
        previewCache.delete(cacheKey)
        previewCache.set(cacheKey, cached)
        return { kind: 'markdown-preview', html: cached }
      }
      const html = rewriteRelativeImages(renderMarkdownFragment(text), target)
      previewCache.set(cacheKey, html)
      while (previewCache.size > PREVIEW_CACHE_LIMIT) {
        const oldest = previewCache.keys().next()
        if (oldest.done) break
        previewCache.delete(oldest.value)
      }
      return { kind: 'markdown-preview', html }
    },

    async 'docs.mdPdf'(params = {}) {
      const target = await docTarget(params)
      assertDocKind(target.path, 'markdown')
      let text = typeof params.text === 'string' ? params.text : null
      if (text === null) {
        const current = await readDocBytes(target, target)
        text = decodeUtf8(current.data)
      }
      const extension = extname(target.path)
      const base = target.path.slice(0, -extension.length)
      let outputPath = base + '.pdf'
      if (target.remote) {
        const directory = posix.dirname(outputPath)
        let candidate = outputPath
        let index = 1
        while (index <= DOC_PDF_SUFFIX_MAX && await target.scope.remote.stat(candidate).catch(() => null)) {
          candidate = posix.join(directory, posix.basename(base) + '-' + index + '.pdf')
          index += 1
        }
        if (index > DOC_PDF_SUFFIX_MAX) throw new ApiError('FS_EXISTS', '同名 PDF 过多，请先清理目录中的旧导出')
        outputPath = candidate
      } else {
        const directory = dirname(outputPath)
        let candidate = outputPath
        let index = 1
        while (index <= DOC_PDF_SUFFIX_MAX && existsSync(candidate)) {
          candidate = join(directory, basename(base) + '-' + index + '.pdf')
          index += 1
        }
        if (index > DOC_PDF_SUFFIX_MAX) throw new ApiError('FS_EXISTS', '同名 PDF 过多，请先清理目录中的旧导出')
        outputPath = candidate
      }
      const temp = await makeDocTemp()
      try {
        const input = temp.file('export.md')
        const output = temp.file('export.pdf')
        writeFileSync(input, text, 'utf8')
        await runDocTool(['md-pdf', '--file', input, '--out', output], 180000)
        const written = await writeDocBytes({ ...target, path: outputPath }, readFileSync(output))
        return { kind: 'pdf', ...written }
      } finally {
        temp.cleanup()
      }
    },

    async 'fs.stat'(params = {}) {
      const scope = await requireScope(params)
      const target = scopeTarget(scope, params.path)
      const stat = await scope.remote.stat(target)
      return {
        path: target,
        relative: scopeRelative(scope, target),
        type: stat.type,
        size: stat.size,
        mtime: stat.mtime,
        mode: stat.mode,
      }
    },

    async 'fs.mkdir'(params = {}) {
      const scope = await requireScope(params)
      const target = scopeTarget(scope, params.path)
      if (target === scope.root) throw new ApiError('BAD_REQUEST', '不能创建工作区根目录')
      if (params.createOnly === true) {
        let current
        try {
          current = await scope.remote.stat(target)
        } catch (error) {
          const apiError = asApiError(error)
          if (apiError.code !== 'FS_NOT_FOUND') throw apiError
          current = undefined
        }
        if (current) throw new ApiError('FS_EXISTS', '目标已存在，请使用其他名称')
      }
      await scope.remote.mkdirp(target)
      forgetListings()
      return {}
    },

    async 'fs.rename'(params = {}) {
      const scope = await requireScope(params)
      const from = scopeTarget(scope, params.from)
      const to = scopeTarget(scope, params.to)
      if (from === scope.root) throw new ApiError('BAD_REQUEST', '不能移动工作区根目录')
      await scope.remote.rename(from, to)
      await scopeMirrorRemove(scope, from)
      forgetListings()
      return {}
    },

    async 'fs.move'(params = {}) {
      const scope = await requireScope(params)
      const source = scopeTarget(scope, params.path)
      if (source === scope.root) throw new ApiError('BAD_REQUEST', '不能移动工作区根目录')
      const sourceStat = await scope.remote.stat(source)
      const targetDir = params.targetDir === undefined || params.targetDir === ''
        ? posix.dirname(source)
        : scopeTarget(scope, params.targetDir)
      const dirStat = await scope.remote.stat(targetDir)
      if (dirStat.type !== 'dir') throw new ApiError('FS_NOT_DIR', '目标不是目录')
      if (sourceStat.type === 'dir' && (targetDir === source || targetDir.startsWith(`${source}/`))) {
        throw new ApiError('BAD_REQUEST', '不能把目录移动到自身内部')
      }
      const target = posix.join(targetDir, posix.basename(source))
      if (target === source) return { path: target }
      if (await scope.remote.stat(target).catch(() => null)) throw new ApiError('FS_EXISTS', '目标目录中已存在同名文件或文件夹')
      await scope.remote.rename(source, target)
      await scopeMirrorRemove(scope, source)
      forgetListings()
      return { path: target }
    },

    async 'fs.delete'(params = {}) {
      const scope = await requireScope(params)
      const target = scopeTarget(scope, params.path)
      if (target === scope.root) throw new ApiError('BAD_REQUEST', '不能删除工作区根目录')
      await remoteDeleteRecursive(scope.remote, target)
      await scopeMirrorRemove(scope, target)
      forgetListings()
      return {}
    },

    async 'fs.transfer'(params = {}) {
      const scope = await requireScope(params)
      if (scope.kind !== 'linked') throw new ApiError('BAD_REQUEST', '只有联动工作区支持文件传输')
      const job = beginTransferJob(params.jobId)
      // 0.19.0: a batch carries several paths, so a multi-selection no longer
      // turns into N round trips that each rebuild the queue entry.
      const batch = Array.isArray(params.paths) && params.paths.length > 0
        ? params.paths.filter((item) => typeof item === 'string' && item.trim() !== '')
        : null
      try {
        if (params.side === 'local') {
          const list = batch || [params.path]
          const total = { side: 'local', files: 0, bytes: 0, skipped: 0, truncated: false, targets: [] }
          for (const item of list) {
            const result = await transferLocalToRemote(scope.record, scope.remote, item, job)
            total.files += result.files
            total.bytes += result.bytes
            total.skipped += result.skipped
            total.truncated = total.truncated || result.truncated
            total.targets.push(result.target)
          }
          forgetListings()
          finishTransferJob(job, 'done')
          appendTransferHistory({
            kind: 'transfer',
            direction: 'local-to-remote',
            linkedId: scope.record.id,
            files: total.files,
            bytes: total.bytes,
            skipped: total.skipped,
            truncated: total.truncated,
            at: Date.now(),
          })
          return total
        }
        const list = batch || [params.path]
        const total = { side: 'remote', files: 0, bytes: 0, skipped: 0, truncated: false, targets: [] }
        for (const item of list) {
          const target = scopeTarget(scope, item)
          const result = await transferToMirror(scope.record, scope.remote, target, job)
          total.files += result.files
          total.bytes += result.bytes
          total.skipped += result.skipped
          total.truncated = total.truncated || result.truncated
          total.targets.push(result.dest)
        }
        finishTransferJob(job, 'done')
        appendTransferHistory({
          kind: 'transfer',
          direction: 'remote-to-mirror',
          linkedId: scope.record.id,
          files: total.files,
          bytes: total.bytes,
          skipped: total.skipped,
          truncated: total.truncated,
          at: Date.now(),
        })
        return total
      } catch (error) {
        finishTransferJob(job, error && error.code === 'CANCELLED' ? 'cancelled' : 'failed', error && error.message ? error.message : '')
        throw error
      }
    },

    /** Progress of a transfer that was started with a jobId. */
    async 'fs.transferProgress'(params = {}) {
      const id = typeof params.jobId === 'string' ? params.jobId : ''
      const job = transferJobs.get(id) || null
      if (job === null) return { job: null }
      return {
        job: {
          id: job.id,
          files: job.files,
          bytes: job.bytes,
          skipped: job.skipped,
          state: job.state,
          cancelled: job.cancelled,
          reason: job.reason,
        },
      }
    },

    /** Ask a running transfer to stop after the file it is writing. */
    async 'fs.transferCancel'(params = {}) {
      const id = typeof params.jobId === 'string' ? params.jobId : ''
      const job = transferJobs.get(id)
      if (!job) return { cancelled: false }
      job.cancelled = true
      job.updatedAt = Date.now()
      return { cancelled: true }
    },

    async 'fs.download'(params = {}) {
      const scope = await requireScope(params)
      const target = scopeTarget(scope, params.path)
      const folder = await downloadFolder(params.targetDir)
      return await downloadRemotePath(scope.remote, target, folder)
    },

    async 'fs.edit'(params = {}) {
      const scope = await requireScope(params)
      const target = scopeTarget(scope, params.path)
      return await openTempCopy(scope.remote, target, params.app === 'notepad' ? 'notepad' : 'default')
    },

    async 'fs.copy'(params = {}) {
      const scope = await requireScope(params)
      const source = scopeTarget(scope, params.path)
      const stat = await scope.remote.stat(source)
      const parent = params.targetDir === undefined
        ? posix.dirname(source)
        : scopeTarget(scope, params.targetDir)
      const parentStat = await scope.remote.stat(parent)
      if (parentStat.type !== 'dir') throw new ApiError('FS_NOT_DIR', '目标不是目录')
      if (stat.type === 'dir' && (parent === source || parent.startsWith(`${source}/`))) {
        throw new ApiError('BAD_REQUEST', '不能把目录复制到自身内部')
      }
      const target = await remoteUniqueTarget(scope.remote, parent, posix.basename(source))
      let files
      try {
        files = await remoteCopyRecursive(scope.remote, source, target)
      } catch (error) {
        // A half-copied tree is worse than a clean failure: remove what this
        // call created (the target name was unique, so nothing else lives there).
        await remoteDeleteRecursive(scope.remote, target).catch(() => {})
        throw error
      }
      forgetListings()
      return { path: target, files }
    },

    async 'fs.readOutside'(params = {}) {
      const { scope, target } = await extraTarget(params, 'readOutside')
      const stat = await scope.remote.stat(target)
      if (stat.type === 'dir') throw new ApiError('FS_IS_DIR', '目标是目录，请用 list_outside')
      const limit = clampInt(params.maxBytes, 1024, READ_CAP, 262144)
      // Paging: the caller passes the byte it stopped at, so a big artefact can
      // be read in pieces instead of being cut off at one window.
      const offset = clampInt(params.offset, 0, Number.MAX_SAFE_INTEGER, 0)
      const start = Math.min(offset, stat.size)
      const read = await scope.remote.readFile(target, { maxBytes: limit, offset: start })
      const binary = looksBinary(read.data)
      const returned = read.data.length
      return {
        path: target,
        size: stat.size,
        mtime: stat.mtime,
        binary,
        offset: start,
        returned,
        truncated: start + returned < stat.size,
        content: binary ? '' : decodeUtf8(read.data),
      }
    },

    // Outside files were readable but not retrievable: the viewer says "download
    // it" at the ceiling and for binary files, so give it the same download the
    // workspace tree has.
    async 'fs.downloadOutside'(params = {}) {
      const { scope, target } = await extraTarget(params, 'downloadOutside')
      return await downloadRemotePath(scope.remote, target, downloadsFolder())
    },

    // An image outside the workspace used to fall through to "binary file";
    // this is the same read the workspace preview uses, through the extra roots.
    async 'media.readOutside'(params = {}) {
      const { scope, target } = await extraTarget(params, 'readOutside')
      const mime = imageMimeOf(target)
      if (!mime) throw new ApiError('BAD_REQUEST', '该文件不是支持的图片格式')
      let stat = await scope.remote.stat(target)
      if (stat.type === 'symlink') stat = await scope.remote.statFollow(target)
      if (stat.type === 'dir') throw new ApiError('FS_IS_DIR', '目标是目录，无法预览')
      if (stat.size > MAX_INLINE_IMAGE_BYTES) throw new ApiError('FS_TOO_LARGE', '图片超过 8 MB，无法内联预览，请下载后查看')
      const read = await scope.remote.readFile(target, { maxBytes: MAX_INLINE_IMAGE_BYTES })
      return { path: target, size: stat.size, mtime: stat.mtime, mime, base64: read.data.toString('base64') }
    },

    async 'fs.writeOutside'(params = {}) {
      const { scope, target } = await extraTarget(params, 'writeOutside')
      if (typeof params.content !== 'string') throw new ApiError('BAD_REQUEST', 'content is required')
      const bytes = Buffer.byteLength(params.content, 'utf8')
      if (bytes > MAX_WRITE_BYTES) throw new ApiError('FS_TOO_LARGE', '文件超过 8 MB，无法写入')
      let current
      try {
        current = await scope.remote.stat(target)
      } catch (error) {
        const apiError = asApiError(error)
        if (apiError.code !== 'FS_NOT_FOUND') throw apiError
        current = undefined
      }
      if (current && current.type === 'dir') throw new ApiError('FS_IS_DIR', '目标是目录')
      if (current && typeof params.ifModifiedSince === 'number' && params.ifModifiedSince > 0) {
        if (Math.floor(current.mtime / 1000) !== Math.floor(params.ifModifiedSince / 1000)) {
          throw new ApiError('CONFLICT', '文件已被修改，请重新读取后再写入')
        }
      }
      await scope.remote.mkdirp(posix.dirname(target))
      await scope.remote.writeFileAtomic(target, Buffer.from(params.content, 'utf8'))
      const after = await scope.remote.stat(target)
      return { path: target, size: after.size, mtime: after.mtime, created: !current }
    },

    async 'fs.listOutside'(params = {}) {
      const { scope, target } = await extraTarget(params, 'listOutside')
      const listing = await scope.remote.listDir(target)
      return {
        path: target,
        entries: listing.entries.map((entry) => ({
          name: entry.name,
          type: entry.type,
          size: entry.size,
          mtime: entry.mtime,
        })),
      }
    },

    async 'fs.chmod'(params = {}) {
      const scope = await requireScope(params)
      const target = scopeTarget(scope, params.path)
      // chmod 644 on the root would hide the whole workspace from the plugin
      // (a directory without the execute bit looks empty and unreadable).
      if (target === scope.root) throw new ApiError('BAD_REQUEST', '不能修改工作区根目录的权限')
      const mode = String(params.mode || '').trim()
      if (!/^[0-7]{3,4}$/.test(mode)) throw new ApiError('BAD_REQUEST', '权限必须是 3-4 位八进制，例如 644 或 0755')
      await scope.remote.exec(`chmod ${mode} ${shellQuoteArg(target)}`, { timeoutMs: 15000 })
      return await scope.remote.stat(target)
    },

    async 'fs.home'(params = {}) {
      const scope = await requireScope(params)
      return { home: await scope.remote.homeDir() }
    },

    // ── build info ─────────────────────────────────────────────────────────

    /**
     * Lets the Client detect a Host that predates the code on disk: the method
     * itself is missing on old builds, and the revision is lower once a Client
     * needs newer methods.
     */
    async 'meta.info'() {
      return {
        version: PACKAGE_VERSION,
        apiRevision: API_REVISION,
        startedAt: STARTED_AT,
        execAuditFile: join(dir, EXEC_AUDIT_NAME),
        listings: listingsGeneration,
      }
    },

    // ── settings ───────────────────────────────────────────────────────────

    async 'settings.get'() {
      return settingsStore.get()
    },

    async 'settings.update'(params = {}) {
      const next = settingsStore.update(params)
      // Toggling autoPush (or editing its filters) has to start/stop watchers
      // without a restart; the call is cheap and idempotent.
      syncAutoPush()
      return next
    },

    // ── local directories (workspace pickers) ──────────────────────────────

    async 'local.browse'(params = {}) {
      return localBrowse(params.path)
    },

    async 'local.mkdir'(params = {}) {
      return localMkdir(params.path, params.name)
    },

    async 'local.list'(params = {}) {
      const rawPath = typeof params.path === 'string' && params.path.trim() !== '' ? params.path.trim() : homedir()
      if (!isAbsolute(rawPath)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      const target = resolve(rawPath)
      let info
      try {
        info = await fsStat(target)
      } catch (error) {
        throw mapLocalFsError(error)
      }
      if (!info.isDirectory()) throw new ApiError('FS_NOT_DIR', '本地路径不是目录')
      const rawEntries = await readdir(target, { withFileTypes: true }).catch((error) => {
        throw mapLocalFsError(error)
      })
      // The directory itself says what each entry is, so listing no longer
      // stats everything up front: a link stays a link even when its target is
      // gone, and a 5 000-entry folder costs one readdir instead of 5 000
      // stats before the first page renders.
      const all = rawEntries.map((entry) => ({
        name: entry.name,
        path: join(target, entry.name),
        type: entry.isSymbolicLink() ? 'symlink' : entry.isDirectory() ? 'dir' : 'file',
      }))
      all.sort(compareLocalEntries)
      const page = pageWindow(params, all.length)
      // Size and mtime are decoration, not the sort order, so only the page
      // that is actually rendered pays for them.
      const slice = all.slice(page.offset, page.offset + page.limit)
      const entries = []
      for (let start = 0; start < slice.length; start += 128) {
        const batch = slice.slice(start, start + 128)
        const described = await Promise.all(batch.map(describeLocalEntry))
        for (const item of described) if (item) entries.push(item)
      }
      return {
        path: target,
        entries,
        total: all.length,
        offset: page.offset,
        limit: page.limit,
        hasMore: page.offset + page.limit < all.length,
      }
    },

    /** Copy dropped OS files into a local directory (a local drop). */
    async 'local.import'(params = {}) {
      const rawDir = typeof params.dir === 'string' && params.dir.trim() !== '' ? params.dir.trim() : homedir()
      if (!isAbsolute(rawDir)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      const dir = resolve(rawDir)
      let info
      try {
        info = await fsStat(dir)
      } catch (error) {
        throw mapLocalFsError(error)
      }
      if (!info.isDirectory()) throw new ApiError('FS_NOT_DIR', '目标不是目录')
      const rawPaths = Array.isArray(params.paths) ? params.paths : [params.path]
      const paths = rawPaths.filter((item) => typeof item === 'string' && item.trim() !== '').map((item) => resolve(item.trim()))
      if (paths.length === 0) throw new ApiError('BAD_REQUEST', '没有可导入的文件')
      if (paths.length > 50) throw new ApiError('BAD_REQUEST', '一次最多导入 50 个文件')
      let copied = 0
      let skipped = 0
      for (const source of paths) {
        let sourceInfo
        try {
          sourceInfo = await fsStat(source)
        } catch (error) {
          skipped += 1
          continue
        }
        if (!sourceInfo.isFile() || sourceInfo.size > LINKED_OPEN_FILE_CAP) {
          skipped += 1
          continue
        }
        try {
          cpSync(source, uniqueLocalPath(dir, basename(source)))
          copied += 1
        } catch (error) {
          skipped += 1
        }
      }
      return { dir, copied, skipped }
    },

    async 'local.stat'(params = {}) {
      const target = typeof params.path === 'string' ? params.path.trim() : ''
      if (target === '' || !isAbsolute(target)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      let info
      try {
        info = await fsStat(resolve(target))
      } catch (error) {
        throw mapLocalFsError(error)
      }
      return {
        path: resolve(target),
        type: info.isDirectory() ? 'dir' : info.isFile() ? 'file' : 'other',
        size: info.size,
        mtime: info.mtimeMs,
        mode: info.mode & 0o777,
      }
    },

    async 'local.read'(params = {}) {
      const target = typeof params.path === 'string' ? params.path.trim() : ''
      if (target === '' || !isAbsolute(target)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      const absolute = resolve(target)
      let info
      try {
        info = await fsStat(absolute)
      } catch (error) {
        throw mapLocalFsError(error)
      }
      if (info.isDirectory()) throw new ApiError('FS_IS_DIR', '目标是目录，无法作为文件读取')
      const previewing = params.preview === true
      const softLimit = previewing ? PREVIEW_CAP : EDITABLE_LIMIT
      const tooLarge = info.size > softLimit
      const cap = tooLarge ? PEEK_LIMIT : (previewing ? PREVIEW_CAP : READ_CAP)
      // Read at most `cap` bytes. Reading the whole file first would pull
      // multi-gigabyte files into Host memory (and on Windows readFileSync
      // throws ERR_FS_FILE_TOO_LARGE above 2 GiB even for a peek).
      let data
      try {
        data = readHeadSync(absolute, cap)
      } catch (error) {
        throw mapLocalFsError(error)
      }
      const binary = looksBinary(data)
      return {
        path: absolute,
        content: binary ? '' : decodeUtf8(data),
        size: info.size,
        mtime: info.mtimeMs,
        truncated: data.length < info.size,
        binary,
        tooLarge,
        editable: !binary && !tooLarge && data.length === info.size,
        encoding: 'utf-8',
      }
    },

    async 'local.media'(params = {}) {
      const target = typeof params.path === 'string' ? params.path.trim() : ''
      if (target === '' || !isAbsolute(target)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      const absolute = resolve(target)
      const mime = imageMimeOf(absolute)
      if (!mime) throw new ApiError('BAD_REQUEST', '该文件不是支持的图片格式')
      let info
      try {
        info = await fsStat(absolute)
      } catch (error) {
        throw mapLocalFsError(error)
      }
      if (info.isDirectory()) throw new ApiError('FS_IS_DIR', '目标是目录，无法预览')
      if (info.size > MAX_MEDIA_BYTES) throw new ApiError('FS_TOO_LARGE', '图片超过 24 MB，无法预览')
      let data
      try {
        data = readFileSync(absolute)
      } catch (error) {
        throw mapLocalFsError(error)
      }
      return { path: absolute, size: info.size, mtime: info.mtimeMs, mime, base64: data.toString('base64') }
    },

    async 'local.write'(params = {}) {
      const target = typeof params.path === 'string' ? params.path.trim() : ''
      if (target === '' || !isAbsolute(target)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      if (typeof params.content !== 'string') throw new ApiError('BAD_REQUEST', 'content is required')
      const bytes = Buffer.byteLength(params.content, 'utf8')
      if (bytes > MAX_WRITE_BYTES) throw new ApiError('FS_TOO_LARGE', '文件超过 8 MB，无法在工作区编辑器中保存')
      const absolute = resolve(target)
      let info
      try {
        info = await fsStat(absolute)
      } catch (error) {
        if (error && error.code !== 'ENOENT') throw mapLocalFsError(error)
        info = undefined
      }
      if (info && info.isDirectory()) throw new ApiError('FS_IS_DIR', '目标是目录，无法写入')
      if (info && typeof params.expectedMtime === 'number' && params.expectedMtime > 0) {
        if (Math.floor(info.mtimeMs / 1000) !== Math.floor(params.expectedMtime / 1000)) {
          throw new ApiError('CONFLICT', '本地文件已被修改，请重新加载后再保存')
        }
      }
      const temp = join(dirname(absolute), `.~${basename(absolute)}.${process.pid}.${Date.now()}.tmp`)
      try {
        writeFileSync(temp, params.content, 'utf8')
        renameSync(temp, absolute)
      } catch (error) {
        try { rmSync(temp, { force: true }) } catch {}
        throw mapLocalFsError(error)
      }
      const next = await fsStat(absolute)
      return { path: absolute, size: next.size, mtime: next.mtimeMs }
    },

    async 'local.rename'(params = {}) {
      const from = typeof params.from === 'string' ? params.from.trim() : ''
      const to = typeof params.to === 'string' ? params.to.trim() : ''
      if (from === '' || to === '' || !isAbsolute(from) || !isAbsolute(to)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      try {
        if (existsSync(resolve(to))) throw new ApiError('BAD_REQUEST', '目标已存在')
        renameSync(resolve(from), resolve(to))
      } catch (error) {
        if (error instanceof ApiError) throw error
        throw mapLocalFsError(error)
      }
      return { path: resolve(to) }
    },

    async 'local.move'(params = {}) {
      const source = typeof params.path === 'string' ? params.path.trim() : ''
      const targetDir = typeof params.targetDir === 'string' ? params.targetDir.trim() : ''
      if (source === '' || targetDir === '' || !isAbsolute(source) || !isAbsolute(targetDir)) {
        throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      }
      const root = typeof params.root === 'string' && params.root.trim() !== '' ? resolve(params.root.trim()) : ''
      const sourcePath = resolve(source)
      const dirPath = resolve(targetDir)
      if (root && sourcePath === root) throw new ApiError('BAD_REQUEST', '不能移动工作区根目录')
      if (root && (!isInsideLocal(root, sourcePath) || !isInsideLocal(root, dirPath))) {
        throw new ApiError('BAD_REQUEST', '移动范围超出本地目录')
      }
      let sourceInfo
      try {
        sourceInfo = await fsStat(sourcePath)
      } catch (error) {
        throw mapLocalFsError(error)
      }
      let dirInfo
      try {
        dirInfo = await fsStat(dirPath)
      } catch (error) {
        throw mapLocalFsError(error)
      }
      if (!dirInfo.isDirectory()) throw new ApiError('FS_NOT_DIR', '目标不是目录')
      if (sourceInfo.isDirectory() && (dirPath === sourcePath || dirPath.startsWith(sourcePath + sep))) {
        throw new ApiError('BAD_REQUEST', '不能把目录移动到自身内部')
      }
      const target = join(dirPath, basename(sourcePath))
      if (target === sourcePath) return { path: target }
      if (existsSync(target)) throw new ApiError('FS_EXISTS', '目标目录中已存在同名文件或文件夹')
      try {
        renameSync(sourcePath, target)
      } catch (error) {
        throw mapLocalFsError(error)
      }
      return { path: target, type: sourceInfo.isDirectory() ? 'dir' : 'file' }
    },

    async 'local.delete'(params = {}) {
      const target = typeof params.path === 'string' ? params.path.trim() : ''
      if (target === '' || !isAbsolute(target)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      if (typeof params.root === 'string' && params.root !== '' && resolve(params.root) === resolve(target)) {
        throw new ApiError('BAD_REQUEST', '不能删除联动工作区根目录')
      }
      const normalized = resolve(target)
      try {
        const info = await lstat(normalized).catch(() => null)
        if (info && info.isSymbolicLink()) {
          // A link is removed as a link: a recursive rm would follow a
          // junction and delete the folder it points at.
          if (process.platform === 'win32') rmdirSync(normalized)
          else unlinkSync(normalized)
        } else {
          rmSync(normalized, { recursive: true, force: false })
        }
      } catch (error) {
        throw mapLocalFsError(error)
      }
      return {}
    },

    async 'local.copy'(params = {}) {
      const source = typeof params.path === 'string' ? params.path.trim() : ''
      if (source === '' || !isAbsolute(source)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      const targetDir = typeof params.targetDir === 'string' && params.targetDir.trim() !== '' ? resolve(params.targetDir.trim()) : resolve(source, '..')
      let info
      try {
        info = await fsStat(resolve(source))
      } catch (error) {
        throw mapLocalFsError(error)
      }
      let dirInfo
      try {
        dirInfo = await fsStat(targetDir)
      } catch (error) {
        throw mapLocalFsError(error)
      }
      if (!dirInfo.isDirectory()) throw new ApiError('FS_NOT_DIR', '目标不是目录')
      const name = resolve(source).split(/[\\/]/).pop()
      const target = uniqueLocalPath(targetDir, name)
      try {
        cpSync(resolve(source), target, { recursive: true, force: false, errorOnExist: true })
      } catch (error) {
        throw mapLocalFsError(error)
      }
      return { path: target, type: info.isDirectory() ? 'dir' : 'file' }
    },

    async 'local.newFile'(params = {}) {
      const target = typeof params.path === 'string' ? params.path.trim() : ''
      if (target === '' || !isAbsolute(target)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      try {
        writeFileSync(resolve(target), '', { flag: 'wx', mode: 0o644 })
      } catch (error) {
        throw mapLocalFsError(error, 'BAD_REQUEST')
      }
      return { path: resolve(target) }
    },

    async 'local.chmod'(params = {}) {
      const target = typeof params.path === 'string' ? params.path.trim() : ''
      const mode = String(params.mode || '').trim()
      if (target === '' || !isAbsolute(target)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      if (!/^[0-7]{3,4}$/.test(mode)) throw new ApiError('BAD_REQUEST', '权限必须是 3-4 位八进制，例如 644 或 0755')
      try {
        chmodSync(resolve(target), parseInt(mode, 8))
      } catch (error) {
        throw mapLocalFsError(error)
      }
      return { path: resolve(target), mode: parseInt(mode, 8) }
    },

    async 'local.edit'(params = {}) {
      const target = typeof params.path === 'string' ? params.path.trim() : ''
      if (target === '' || !isAbsolute(target)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      try {
        const info = await fsStat(resolve(target))
        if (!info.isFile()) throw new ApiError('FS_NOT_DIR', '只能编辑文件')
      } catch (error) {
        if (error instanceof ApiError) throw error
        throw mapLocalFsError(error)
      }
      spawnNotepad(resolve(target), params.app === 'default' ? 'default' : 'notepad')
      return { path: resolve(target) }
    },

    async 'local.openExternal'(params = {}) {
      const rawPath = typeof params.path === 'string' ? params.path.trim() : ''
      if (rawPath === '' || !isAbsolute(rawPath)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      const target = resolve(rawPath)
      let info
      try {
        info = await fsStat(target)
      } catch (error) {
        throw mapLocalFsError(error)
      }
      if (!info.isFile()) throw new ApiError('FS_NOT_DIR', '目标不是文件')
      if (!openWithSystem(target)) throw new ApiError('INTERNAL', '无法启动系统应用')
      return { opened: true, path: target }
    },

    // A link inside a remote document cannot be followed by the window that
    // shows the preview: the SPA has no route for it and goes blank. External
    // links are handed to the system browser instead.
    async 'local.reveal'(params = {}) {
      const rawPath = typeof params.path === 'string' ? params.path.trim() : ''
      if (rawPath === '' || !isAbsolute(rawPath)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      const target = resolve(rawPath)
      let info
      try {
        info = await fsStat(target)
      } catch (error) {
        throw mapLocalFsError(error)
      }
      const folder = info.isDirectory() ? target : dirname(target)
      const command = process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open'
      const args = process.platform === 'win32' && !info.isDirectory() ? ['/select,', target] : [info.isDirectory() ? target : folder]
      let started = false
      try {
        const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true })
        child.unref()
        started = true
      } catch (error) {
        started = false
      }
      if (!started) throw new ApiError('INTERNAL', '无法打开文件管理器')
      return { opened: true, folder }
    },

    async 'local.openUrl'(params = {}) {
      const raw = typeof params.url === 'string' ? params.url.trim() : ''
      if (!/^(?:https?|mailto|tel):/i.test(raw)) throw new ApiError('BAD_REQUEST', '只支持 http、https、mailto 与 tel 链接')
      if (!openUrlWithSystem(raw)) throw new ApiError('INTERNAL', '无法启动系统浏览器')
      return { opened: true, url: raw }
    },

    async 'fs.openExternal'(params = {}) {
      const scope = await requireScope(params)
      const target = scopeTarget(scope, params.path)
      const stat = await scope.remote.stat(target)
      if (stat.type === 'dir') throw new ApiError('FS_IS_DIR', '目标是目录，无法用应用打开')
      if (stat.size > LINKED_OPEN_FILE_CAP) throw new ApiError('FS_TOO_LARGE', '文件超过 64 MB，暂不支持用本机应用打开')
      const read = await scope.remote.readFile(target, { maxBytes: LINKED_OPEN_FILE_CAP })
      const dir = join(tmpdir(), 'dsh-linked-workspace-open')
      await mkdir(dir, { recursive: true })
      const safeName = String(basename(target) || 'file').replace(/[\\/:*?"<>|]/g, '_')
      const localPath = join(dir, `${Date.now()}-${safeName}`)
      writeFileSync(localPath, read.data, { mode: 0o600 })
      if (!openWithSystem(localPath)) throw new ApiError('INTERNAL', '无法启动系统应用')
      return { opened: true, localPath, size: read.data.length }
    },

    async 'terminal.open'(params = {}) {
      const side = params.side === 'local' ? 'local' : 'remote'
      const testMode = process.env.DSH_LINKED_WORKSPACE_NO_TERMINAL === '1'
      const scope = await requireScope(params)
      const snapshot = (scope.record && scope.record.hostSnapshot) || (pool.host(scope.record.hostId) || {})
      if (side === 'local') {
        if (scope.kind !== 'linked') throw new ApiError('BAD_REQUEST', '该工作区没有本地目录')
        const localRoot = resolve(scope.record.localPath)
        const target = typeof params.path === 'string' && params.path.trim() !== '' ? resolve(params.path.trim()) : localRoot
        if (!isInsideLocal(localRoot, target)) throw new ApiError('BAD_REQUEST', '路径超出该联动工作区的本地根目录')
        let info
        try {
          info = await fsStat(target)
        } catch (error) {
          throw mapLocalFsError(error)
        }
        if (!info.isDirectory()) throw new ApiError('FS_NOT_DIR', '本地目录不存在')
        if (testMode) return { opened: true, side, path: target, test: true }
        if (!(await openLocalTerminal(target))) throw new ApiError('INTERNAL', '无法启动本地终端')
        return { opened: true, side, path: target }
      }
      const target = typeof params.path === 'string' && params.path.trim() !== '' ? scopeTarget(scope, params.path) : scope.root
      const stat = await scope.remote.stat(target)
      if (stat.type !== 'dir') throw new ApiError('FS_NOT_DIR', '远程目录不存在')
      if (!snapshot.host || !snapshot.username) throw new ApiError('AUTH_FAILED', '缺少 SSH 主机或用户名，无法打开终端')
      if (testMode) return { opened: true, side, path: target, host: snapshot.host, test: true }
      if (!(await openRemoteTerminal(snapshot.host, snapshot.port, snapshot.username, target))) {
        throw new ApiError('INTERNAL', '无法启动远程终端（找不到可用的终端程序）')
      }
      return { opened: true, side, path: target, host: snapshot.host }
    },

    async 'session.info'(params = {}) {
      const sessionId = typeof params.sessionId === 'string' ? params.sessionId.trim() : ''
      if (sessionId === '') throw new ApiError('BAD_REQUEST', 'sessionId is required')
      const controller = ctx.get('sessionController')
      if (!controller || typeof controller.list !== 'function') return { sessionId, cwd: null, running: false }
      const signal = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(4000) : undefined
      const result = await controller.list({}, signal)
      const items = result && Array.isArray(result.items) ? result.items : []
      const item = items.find((entry) => String(entry.sessionId) === sessionId)
      return { sessionId, cwd: item && typeof item.cwd === 'string' ? item.cwd : null, running: Boolean(item && item.running) }
    },

    async 'skills.list'(params = {}) {
      const record = requireLinked(params.linkedId)
      return { localPath: record.localPath, skills: await localSkillsFor(record) }
    },

    async 'skills.read'(params = {}) {
      const record = requireLinked(params.linkedId)
      const name = typeof params.name === 'string' ? params.name.trim() : ''
      if (name === '') throw new ApiError('BAD_REQUEST', 'name is required')
      return await readLocalSkill(record, name)
    },

    async 'git.status'(params = {}) {
      const scope = await requireScope(params)
      const side = params.side === 'local' ? 'local' : 'remote'
      if (side === 'remote') return await git.remoteGitStatus(scope.remote, scope.root)
      if (scope.kind !== 'linked') throw new ApiError('BAD_REQUEST', '只有联动工作区有本地目录')
      return await git.localGitStatus(scope.record.localPath)
    },

    async 'fs.search'(params = {}) {
      const scope = await requireScope(params)
      const query = typeof params.query === 'string' ? params.query.trim() : ''
      const maxResults = Math.min(Math.max(Number(params.maxResults) || 200, 1), 1000)
      if (query === '') return { ok: true, query: '', entries: [], truncated: false }
      const side = params.side === 'local' ? 'local' : 'remote'
      if (side === 'remote') {
        return await git.remoteSearch(scope.remote, scope.root, query, { maxResults })
      }
      if (scope.kind !== 'linked') throw new ApiError('BAD_REQUEST', '只有联动工作区有本地目录')
      return await git.localSearch(scope.record.localPath, query, { maxResults })
    },

    /** Search file *contents* (fs.search only matches names). */
    async 'fs.grep'(params = {}) {
      const scope = await requireScope(params)
      const query = typeof params.query === 'string' ? params.query.trim() : ''
      const maxResults = Math.min(Math.max(Number(params.maxResults) || 200, 1), 1000)
      if (query === '') {
        return {
          ok: true, query: '', entries: [], truncated: false, truncatedReason: '',
          scannedFiles: 0, scannedBytes: 0, skippedFiles: 0,
        }
      }
      if (query.length > GREP_MAX_QUERY) throw new ApiError('BAD_REQUEST', `搜索词过长（最多 ${GREP_MAX_QUERY} 个字符）`)
      const side = params.side === 'local' ? 'local' : 'remote'
      const options = {
        path: typeof params.path === 'string' ? params.path : '',
        ignoreCase: params.ignoreCase !== false,
        regex: Boolean(params.regex),
        includeIgnored: params.includeIgnored === true,
        resultMode: params.resultMode === 'files' ? 'files' : 'lines',
        maxFiles: params.maxFiles,
        maxFileBytes: params.maxFileBytes,
        timeoutMs: params.timeoutMs,
        job: beginGrepJob(params.jobId),
      }
      if (side === 'remote') {
        const found = await contentSearchRemote(scope.remote, scope.root, query, maxResults, options)
        if (params.includeOutside !== true) return found
        const allRoots = extraRoots()
        if (allRoots.length === 0) return found
        // "Only this folder" has to mean the same relative folder under every
        // extra root; a root that has no such folder is skipped, not failed.
        const relative = typeof options.path === 'string' ? options.path.trim().replace(/^\/+/, '') : ''
        const roots = allRoots.slice(0, OUTSIDE_GREP_ROOTS)
        const merged = found.entries.slice()
        let truncated = found.truncated
        let truncatedReason = found.truncatedReason
        let scanned = found.scannedFiles
        let scannedBytes = found.scannedBytes
        let skippedFiles = found.skippedFiles
        let outsideSkipped = 0
        for (const root of roots) {
          if (merged.length >= maxResults) {
            truncated = true
            break
          }
          if (relative !== '') {
            let info
            try {
              info = await scope.remote.stat(posix.join(root, relative))
            } catch (error) {
              outsideSkipped += 1
              continue
            }
            if (info.type !== 'dir') {
              outsideSkipped += 1
              continue
            }
          }
          const part = await contentSearchRemote(scope.remote, root, query, maxResults - merged.length, options)
          scanned += part.scannedFiles
          scannedBytes += part.scannedBytes
          skippedFiles += part.skippedFiles
          if (part.truncated) {
            truncated = true
            if (truncatedReason === '' && part.truncatedReason) truncatedReason = part.truncatedReason
          }
          for (const entry of part.entries) {
            merged.push(Object.assign({}, entry, {
              relative: entry.path.startsWith(root + '/') ? entry.path.slice(root.length + 1) : entry.relative,
              outsideRoot: root,
            }))
          }
        }
        return {
          ok: true,
          query,
          entries: merged.slice(0, maxResults),
          truncated,
          truncatedReason: truncated ? (truncatedReason || 'results') : '',
          scannedFiles: scanned,
          scannedBytes,
          skippedFiles,
          outsideRoots: roots.length,
          outsideDropped: Math.max(0, allRoots.length - roots.length),
          outsideSkipped,
        }
      }
      if (scope.kind !== 'linked') throw new ApiError('BAD_REQUEST', '只有联动工作区有本地目录')
      return contentSearchLocal(scope.record.localPath, query, maxResults, options)
    },

    /** Stop a running `fs.grep` (checked between files on the Host). */
    async 'fs.grepCancel'(params = {}) {
      const id = typeof params.jobId === 'string' ? params.jobId : ''
      const job = grepJobs.get(id)
      if (!job) return { cancelled: false }
      job.cancelled = true
      return { cancelled: true }
    },

    /**
     * Path completion for `@`-style references (0.18.0). Returns candidate
     * paths relative to the remote root, best match first. Names only.
     */
    /**
     * Map one session to the linked/remote workspace that owns its directory.
     * The client half has no way to read a session's cwd, so the '@' reference
     * source asks for it here instead of guessing.
     */
    async 'linked.lastArtifact'(params = {}) {
      const sessionId = typeof params.sessionId === 'string' ? params.sessionId : ''
      if (sessionId === '') throw new ApiError('BAD_REQUEST', 'sessionId 不能为空')
      const record = lastArtifacts.get(sessionId)
      if (!record) return { artifact: null }
      return { artifact: { path: record.path, at: record.at } }
    },

    async 'linked.sessionScope'(params = {}) {
      const sessionId = typeof params.sessionId === 'string' ? params.sessionId.trim() : ''
      if (sessionId === '') throw new ApiError('BAD_REQUEST', '缺少 sessionId')
      const registry = typeof ctx.get === 'function' ? ctx.get('workspaceRegistry') : null
      if (!registry || typeof registry.list !== 'function') return { scope: null }
      let cwd = ''
      let workspaces = []
      try {
        workspaces = registry.list() || []
      } catch (error) {
        workspaces = []
      }
      const wanted = sameSessionIdKey(sessionId)
      for (const workspace of workspaces) {
        if (!workspace || !Array.isArray(workspace.sessionIds)) continue
        let owned = false
        for (const candidate of workspace.sessionIds) {
          if (sameSessionIdKey(String(candidate == null ? '' : candidate)) === wanted) {
            owned = true
            break
          }
        }
        if (!owned) continue
        cwd = workspaceMainPath(registry, workspace)
        break
      }
      if (cwd === '') return { scope: null }
      for (const record of linkedStore.list()) {
        if (sameWorkspacePath(cwd, record.localPath)) {
          return { scope: { linkedId: record.id, root: record.remotePath || '', cwd } }
        }
      }
      for (const record of remoteStore.list()) {
        if (sameWorkspacePath(cwd, record.placeholderPath)) {
          return { scope: { remoteId: record.id, root: record.remotePath || '', cwd } }
        }
      }
      return { scope: null, cwd }
    },

    async 'fs.references'(params = {}) {
      const scope = await requireScope(params)
      const query = typeof params.query === 'string' ? params.query.trim() : ''
      const limit = clampInt(params.limit, 1, REFERENCE_MAX_RESULTS, 50)
      const options = { includeIgnored: params.includeIgnored === true }
      if (query.length > GREP_MAX_QUERY) throw new ApiError('BAD_REQUEST', `搜索词过长（最多 ${GREP_MAX_QUERY} 个字符）`)
      if (query === '') {
        return { ok: true, query: '', candidates: [], total: 0, truncated: false, scannedEntries: 0 }
      }
      if (params.side === 'local') {
        if (scope.kind !== 'linked') throw new ApiError('BAD_REQUEST', '只有联动工作区有本地目录')
        return referenceCandidatesLocal(scope.record.localPath, query, limit, options)
      }
      return await referenceCandidatesRemote(scope.remote, scope.root, query, limit, options)
    },

    /**
     * Read-only comparison of one directory pair. Lists files that exist on one
     * side only and files whose size or mtime disagree; it never touches data.
     */
    async 'fs.compare'(params = {}) {
      const scope = await requireScope(params)
      if (scope.kind !== 'linked') throw new ApiError('BAD_REQUEST', '只有联动工作区支持本地与远端对比')
      const root = params.path ? scopeTarget(scope, params.path) : scope.root
      const rootStat = await scope.remote.stat(root)
      if (rootStat.type !== 'dir') throw new ApiError('FS_NOT_DIR', '只能对比目录')
      const relativeRoot = linkedRelative(scope.record, root)
      const localPathRoot = resolve(scope.record.localPath)
      const localRoot = join(localPathRoot, ...(relativeRoot === '' ? [] : relativeRoot.split('/')))
      if (!isInsideLocal(localPathRoot, localRoot)) throw new ApiError('BAD_REQUEST', '路径超出该联动工作区的本地根目录')
      const MAX_FILES = 4000
      const MAX_DEPTH = 12
      const MAX_LIST = 200
      const excluded = (entryName) => LINKED_SYNC_EXCLUDES.has(entryName) || entryName === '.local' || entryName === '.remote'
      const remoteMap = new Map()
      const localMap = new Map()
      // Each side gets its own budget: a huge remote tree must not silently cut
      // the local walk (and the other way round).
      const state = { remoteFiles: 0, localFiles: 0, remoteTruncated: false, localTruncated: false, skippedLinks: 0 }
      const walkRemote = async (directory, prefix, depth) => {
        if (depth > MAX_DEPTH || state.remoteFiles >= MAX_FILES) {
          state.remoteTruncated = true
          return
        }
        let listing
        try {
          listing = await scope.remote.listDir(directory)
        } catch (error) {
          state.remoteTruncated = true
          return
        }
        for (const entry of listing.entries) {
          if (excluded(entry.name)) continue
          if (state.remoteFiles >= MAX_FILES) {
            state.remoteTruncated = true
            return
          }
          const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`
          if (entry.type === 'dir') {
            await walkRemote(entry.path, relative, depth + 1)
            continue
          }
          if (entry.type !== 'file') {
            state.skippedLinks += 1
            continue
          }
          remoteMap.set(relative, { size: entry.size, mtime: entry.mtime })
          state.remoteFiles += 1
        }
      }
      const walkLocal = (directory, prefix, depth) => {
        if (depth > MAX_DEPTH || state.localFiles >= MAX_FILES) {
          state.localTruncated = true
          return
        }
        let entries
        try {
          entries = readdirSync(directory, { withFileTypes: true })
        } catch (error) {
          state.localTruncated = true
          return
        }
        for (const entry of entries) {
          if (excluded(entry.name)) continue
          if (state.localFiles >= MAX_FILES) {
            state.localTruncated = true
            return
          }
          const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`
          const absolute = join(directory, entry.name)
          if (entry.isDirectory()) {
            walkLocal(absolute, relative, depth + 1)
            continue
          }
          if (!entry.isFile()) {
            state.skippedLinks += 1
            continue
          }
          let info
          try {
            info = statSync(absolute)
          } catch (error) {
            state.localTruncated = true
            continue
          }
          localMap.set(relative, { size: info.size, mtime: info.mtimeMs })
          state.localFiles += 1
        }
      }
      await walkRemote(root, '', 0)
      const localExists = existsSync(localRoot)
      if (localExists) walkLocal(localRoot, '', 0)
      const onlyLocal = []
      const changed = []
      for (const [relative, localInfo] of localMap) {
        const remoteInfo = remoteMap.get(relative)
        if (!remoteInfo) {
          onlyLocal.push({ path: relative, size: localInfo.size, mtime: localInfo.mtime })
          continue
        }
        const sizeDiffers = remoteInfo.size !== localInfo.size
        const mtimeDiffers = Math.abs(Number(remoteInfo.mtime) - localInfo.mtime) > 2000
        if (sizeDiffers || mtimeDiffers) {
          changed.push({
            path: relative,
            localSize: localInfo.size,
            remoteSize: remoteInfo.size,
            localMtime: localInfo.mtime,
            remoteMtime: remoteInfo.mtime,
            mtimeDiffers,
          })
        }
      }
      const onlyRemote = []
      for (const [relative, remoteInfo] of remoteMap) {
        if (!localMap.has(relative)) onlyRemote.push({ path: relative, size: remoteInfo.size, mtime: remoteInfo.mtime })
      }
      const sorted = (list) => list.sort((left, right) => left.path.localeCompare(right.path))
      const same = localMap.size - onlyLocal.length - changed.length
      return {
        path: root,
        relative: relativeRoot,
        localPath: localRoot,
        localMissing: !localExists,
        counts: {
          onlyLocal: onlyLocal.length,
          onlyRemote: onlyRemote.length,
          changed: changed.length,
          same: Math.max(same, 0),
        },
        onlyLocal: sorted(onlyLocal).slice(0, MAX_LIST),
        onlyRemote: sorted(onlyRemote).slice(0, MAX_LIST),
        changed: sorted(changed).slice(0, MAX_LIST),
        truncated: state.remoteTruncated || state.localTruncated,
        remoteTruncated: state.remoteTruncated,
        localTruncated: state.localTruncated,
        skippedLinks: state.skippedLinks,
      }
    },

    /** Copy one remote file into the linked local directory (a download). */
    async 'fs.pullToLocal'(params = {}) {
      const scope = await requireScope(params)
      if (scope.kind !== 'linked') throw new ApiError('BAD_REQUEST', '只有联动工作区支持下载到本地目录')
      const target = scopeTarget(scope, params.path)
      const relative = linkedRelative(scope.record, target)
      if (relative === '') throw new ApiError('BAD_REQUEST', '不能下载联动工作区的远端根目录')
      const stat = await scope.remote.stat(target)
      if (stat.type !== 'file') throw new ApiError('BAD_REQUEST', '只能下载单个文件')
      if (stat.size > LINKED_OPEN_FILE_CAP) throw new ApiError('FS_TOO_LARGE', '文件超过 64 MB，无法下载到本地')
      const read = await scope.remote.readFile(target, { maxBytes: LINKED_OPEN_FILE_CAP })
      if (read.truncated || read.data.length !== stat.size) throw new ApiError('FS_INCOMPLETE', '远端文件读取不完整，已取消下载')
      const localRoot = resolve(scope.record.localPath)
      const requestedDir = typeof params.targetDir === 'string' && params.targetDir.trim() !== '' ? resolve(params.targetDir.trim()) : ''
      let localTarget
      if (requestedDir !== '') {
        // Drag-and-drop lets the user pick an arbitrary drop folder inside the
        // linked local root; the plain "download to local" path keeps mirroring
        // the remote relative path.
        if (!isInsideLocal(localRoot, requestedDir)) throw new ApiError('BAD_REQUEST', '路径超出该联动工作区的本地根目录')
        const dirInfo = await fsStat(requestedDir).catch(() => null)
        if (!dirInfo || !dirInfo.isDirectory()) throw new ApiError('FS_NOT_DIR', '目标不是目录')
        localTarget = join(requestedDir, basename(target))
      } else {
        localTarget = join(localRoot, ...relative.split('/'))
      }
      // Dropping a file must never silently replace an existing local file.
      const conflict = params.conflict === 'overwrite' || params.conflict === 'unique' ? params.conflict : 'error'
      if (existsSync(localTarget)) {
        if (conflict === 'error') throw new ApiError('FS_EXISTS', `本地已存在同名文件：${basename(localTarget)}`)
        if (conflict === 'unique') localTarget = uniqueLocalPath(dirname(localTarget), basename(localTarget))
      }
      mkdirSync(dirname(localTarget), { recursive: true })
      const temp = join(dirname(localTarget), `.~${basename(localTarget)}.${process.pid}.${Date.now()}.tmp`)
      try {
        writeFileSync(temp, read.data)
        renameSync(temp, localTarget)
      } catch (error) {
        try { rmSync(temp, { force: true }) } catch {}
        throw mapLocalFsError(error)
      }
      const next = await fsStat(localTarget)
      forgetListings()
      return { path: localTarget, relative, size: next.size, mtime: next.mtimeMs }
    },

    /** Upload dropped local files into a remote directory. */
    async 'fs.upload'(params = {}) {
      const scope = await requireScope(params)
      const targetDir = scopeTarget(scope, params.path)
      // Upload targets come from dialogs and from compare "push"; nested folders
      // may not exist remotely yet, so create the chain before validating.
      let stat = await scope.remote.stat(targetDir).catch(() => null)
      if (!stat) {
        await scope.remote.mkdirp(targetDir)
        stat = await scope.remote.stat(targetDir)
      }
      if (stat.type !== 'dir') throw new ApiError('FS_NOT_DIR', '目标不是目录')
      const rawPaths = Array.isArray(params.paths) ? params.paths : [params.path]
      const paths = rawPaths.filter((item) => typeof item === 'string' && item.trim() !== '').map((item) => resolve(item.trim()))
      if (paths.length === 0) throw new ApiError('BAD_REQUEST', '没有可上传的文件')
      if (paths.length > 50) throw new ApiError('BAD_REQUEST', '一次最多上传 50 个文件')
      const conflict = params.conflict === 'overwrite' || params.conflict === 'unique' ? params.conflict : 'error'
      const prepared = []
      const limits = { files: 0, bytes: 0, skipped: 0 }
      for (const source of paths) {
        let info
        try {
          info = await fsStat(source)
        } catch (error) {
          limits.skipped += 1
          continue
        }
        if (!info.isFile() || info.size > LINKED_OPEN_FILE_CAP) {
          limits.skipped += 1
          continue
        }
        prepared.push({ source, name: basename(source) })
      }
      if (conflict === 'error' && prepared.length > 0) {
        const seen = new Set()
        const repeated = new Set()
        for (const item of prepared) {
          if (seen.has(item.name)) repeated.add(item.name)
          seen.add(item.name)
        }
        if (repeated.size > 0) {
          const names = Array.from(repeated)
          const shown = names.slice(0, 5).join('、')
          const more = names.length > 5 ? ` 等 ${names.length} 个` : ''
          throw new ApiError('FS_EXISTS', `本次上传的文件有同名文件：${shown}${more}`)
        }
        const conflicts = []
        for (const item of prepared) {
          const existing = await scope.remote.stat(posix.join(targetDir, item.name)).catch(() => null)
          if (existing) conflicts.push(item.name)
        }
        if (conflicts.length > 0) {
          const shown = conflicts.slice(0, 5).join('、')
          const more = conflicts.length > 5 ? ` 等 ${conflicts.length} 个` : ''
          throw new ApiError('FS_EXISTS', `目标目录已有同名文件：${shown}${more}`)
        }
      }
      for (const item of prepared) {
        let targetName = item.name
        if (conflict === 'unique') {
          const existing = await scope.remote.stat(posix.join(targetDir, targetName)).catch(() => null)
          // Computed per item, after the previous write landed, so a batch of
          // same-named sources cannot collide with itself.
          if (existing) targetName = posix.basename(await remoteUniqueTarget(scope.remote, targetDir, targetName))
        }
        const data = readFileSync(item.source)
        await scope.remote.writeFileAtomic(posix.join(targetDir, targetName), data)
        limits.files += 1
        limits.bytes += data.length
      }
      forgetListings()
      return { side: 'remote', target: targetDir, files: limits.files, bytes: limits.bytes, skipped: limits.skipped }
    },

    // ── linked workspaces ──────────────────────────────────────────────────

    async 'linked.list'() {
      await refreshHosts()
      const running = await runningLocalKeys()
      return { links: linkedStore.list().map((record) => describeLink(record, running)).filter(Boolean) }
    },

    async 'localWorkspace.create'(params = {}) {
      const rawPath = typeof params.path === 'string' ? params.path.trim() : ''
      if (rawPath === '' || !isAbsolute(rawPath)) throw new ApiError('BAD_REQUEST', '本地路径必须是绝对路径')
      const localPath = resolve(rawPath)
      const name = typeof params.name === 'string' ? params.name.trim() : ''
      if (name.length > MAX_NAME_LENGTH) throw new ApiError('BAD_REQUEST', '工作区名称过长')
      let info
      try {
        info = await fsStat(localPath)
      } catch (error) {
        throw mapLocalFsError(error)
      }
      if (!info.isDirectory()) throw new ApiError('BAD_REQUEST', '本地路径不是目录')
      const registry = ctx.get('workspaceRegistry', true)
      const title = name !== '' ? name : basename(localPath)
      const workspace = await ensureDshWorkspace(registry, localPath, title)
      if (!workspace) throw new ApiError('INTERNAL', '无法注册本地工作区')
      return { workspaceId: workspace.id, title: workspace.title || title, path: workspace.path || localPath }
    },

    async 'linked.create'(params = {}) {
      const host = await findHost(params.hostId)
      const remote = await connectHost(host)
      const rawRemote = await normalizeRemotePath(remote, params.remotePath)
      const remoteRoot = await remote.realpath(rawRemote).catch(() => rawRemote)
      const remoteStat = await remote.stat(remoteRoot)
      if (remoteStat.type !== 'dir') throw new ApiError('FS_NOT_DIR', '远程路径不是目录')

      if (typeof params.localPath !== 'string' || params.localPath.trim() === '' || !isAbsolute(params.localPath.trim())) {
        throw new ApiError('BAD_REQUEST', '本地目录必须是绝对路径')
      }
      const localPath = linkedFs.normalizeLocalPath(params.localPath)
      const localKey = linkedFs.localPathKey(localPath)
      const localClash = linkedStore.list().find((record) => linkedFs.localPathKey(record.localPath) === localKey)
      if (localClash) throw new ApiError('BAD_REQUEST', `该本地目录已绑定联动工作区「${localClash.name}」`)
      const remoteClash = linkedStore.list().find((record) => record.hostId === host.id && record.remotePath === remoteRoot)
      if (remoteClash) throw new ApiError('BAD_REQUEST', `该远程目录已绑定联动工作区「${remoteClash.name}」`)

      const requestedName = typeof params.name === 'string' ? params.name.trim() : ''
      if (requestedName.length > MAX_NAME_LENGTH) throw new ApiError('BAD_REQUEST', '工作区名称过长')
      const name = requestedName !== '' ? requestedName : basename(localPath) || host.name

      await mkdir(localPath, { recursive: true })
      const record = {
        id: randomUUID(),
        name,
        localPath,
        hostId: host.id,
        hostSnapshot: {
          name: host.name,
          host: host.host,
          port: host.port,
          username: host.username,
        },
        remotePath: remoteRoot,
        mirror: Boolean(params.mirror),
        syncChoice: params.mirror === true,
        createdAt: Date.now(),
      }
      linkedStore.add(record)
      const workspace = await ensureDshWorkspace(linkedRegistry(), localPath, linkedWorkspaceTitle(name))
      pool.setStatus(host.id, { state: 'connected', latencyMs: 0 })
      // A new workspace has to be watched too while autoPush is on.
      syncAutoPush()
      log('info', `linked workspace "${name}" (${localPath} ⇄ ${record.hostSnapshot.username}@${record.hostSnapshot.host}:${remoteRoot})`)
      return { link: describeLink(record), workspaceId: workspace ? workspace.id : null }
    },

    async 'linked.update'(params = {}) {
      const record = requireLinked(params.id)
      const nextName = typeof params.name === 'string' ? params.name.trim() : ''
      if (nextName.length > MAX_NAME_LENGTH) throw new ApiError('BAD_REQUEST', '工作区名称过长')
      const nextMirror = typeof params.mirror === 'boolean' ? params.mirror : record.mirror
      const renamed = nextName !== '' && nextName !== record.name
      record.name = nextName !== '' ? nextName : record.name
      record.mirror = nextMirror
      const nextAutoPush = params.autoPush !== undefined ? params.autoPush : record.autoPush
      if (nextAutoPush !== null && typeof nextAutoPush !== 'object') throw new ApiError('BAD_REQUEST', '自动推送设置无效')
      if (nextMirror === false) {
        const running = syncJobs.get(record.id)
        if (running && running.state === 'running') running.cancel = true
      }
      linkedStore.update(record.id, {
        name: record.name,
        mirror: record.mirror,
        autoPush: nextAutoPush,
        syncChoice: true,
      })
      // The store normalises what we just wrote (debounce clamps, glob cleanup),
      // so read it back before describing it or arming watchers.
      const saved = linkedStore.get(record.id) || record
      if (params.autoPush !== undefined) syncAutoPush()
      if (renamed) {
        const workspace = findWorkspaceByPath(linkedRegistry(), record.localPath)
        if (workspace) await renameDshWorkspace(ctx, String(workspace.id), linkedWorkspaceTitle(record.name))
      }
      if (params.ensureWorkspace === true) {
        const existing = findWorkspaceByPath(linkedRegistry(), record.localPath)
        if (!existing) {
          const created = await ensureDshWorkspace(ctx.get('workspaceRegistry', true), record.localPath, linkedWorkspaceTitle(record.name))
          if (!created) throw new ApiError('INTERNAL', '无法注册本地工作区')
        }
      }
      if (nextMirror === true && params.mirror === true) {
        try {
          startSyncJob(record, { reason: 'enable' })
        } catch (error) {
          log('warn', `could not start the first mirror check: ${error && error.message ? error.message : error}`)
        }
      }
      return { link: describeLink(saved) }
    },

    async 'linked.remove'(params = {}) {
      const record = requireLinked(params.id)
      // Drop the watcher before the record disappears, otherwise a stale
      // fs.watch keeps firing for a workspace that is gone.
      stopAutoPush(record.id)
      linkedStore.remove(record.id)
      let removedWorkspace = false
      if (params.removeWorkspace === true) {
        const registry = linkedRegistry()
        const workspace = findWorkspaceByPath(registry, record.localPath)
        if (workspace && registry && typeof registry.delete === 'function') {
          try {
            removedWorkspace = await registry.delete(workspace.id)
          } catch (error) {
            log('warn', `DSH workspace removal failed: ${error && error.message ? error.message : error}`)
          }
        }
      }
      let deletedLocalState = false
      if (params.deleteLocalState === true) {
        try {
          await linkedFs.removeLinkedLayout(record.localPath, { mirror: true })
          deletedLocalState = true
        } catch (error) {
          log('warn', `linked local state removal failed: ${error && error.message ? error.message : error}`)
        }
      }
      return { removedWorkspace, deletedLocalState }
    },

    async 'linked.sync'(params = {}) {
      const record = requireLinked(params.id)
      const job = startSyncJob(record, params)
      return { job: jobView(job) }
    },

    async 'linked.syncStatus'(params = {}) {
      const record = requireLinked(params.id)
      const job = syncJobs.get(record.id)
      return { job: job ? jobView(job) : null }
    },

    async 'linked.syncCancel'(params = {}) {
      const record = requireLinked(params.id)
      const job = syncJobs.get(record.id)
      if (!job || job.state !== 'running') return { cancelled: false }
      job.cancel = true
      return { cancelled: true }
    },

    /** What the local directory has that the remote side does not (and vice versa). */
    async 'linked.plan'(params = {}) {
      const record = requireLinked(params.id)
      const host = await findHost(record.hostId)
      const remote = await connectHost(host)
      return await buildPlan(record, remote, params)
    },

    /** Write local files back to the remote directory, atomically per file. */
    async 'linked.push'(params = {}) {
      const record = requireLinked(params.id)
      const host = await findHost(record.hostId)
      const remote = await connectHost(host)
      const job = beginTransferJob(params.jobId)
      try {
        const plan = await buildPlan(record, remote, params)
        const result = await applyPlan(record, remote, plan, params, job)
        forgetListings()
        finishTransferJob(job, result.cancelled ? 'cancelled' : 'done')
        return result
      } catch (error) {
        finishTransferJob(job, error && error.code === 'CANCELLED' ? 'cancelled' : 'failed', error && error.message ? error.message : '')
        throw error
      }
    },

    /** Ask a running push to stop after the file it is writing. */
    async 'linked.pushCancel'(params = {}) {
      const id = typeof params.jobId === 'string' ? params.jobId : ''
      const job = transferJobs.get(id)
      if (!job) return { cancelled: false }
      job.cancelled = true
      job.updatedAt = Date.now()
      return { cancelled: true }
    },

    /** The last few transfers and pushes, newest first. */
    async 'transfer.history'() {
      const raw = readJsonFile(join(dir, HISTORY_NAME), { version: 1, entries: [] })
      const entries = Array.isArray(raw && raw.entries) ? raw.entries : []
      return { entries: entries.slice(0, HISTORY_LIMIT) }
    },

    // ── remote_workspaces methods ───────────────────────────────────────────────

    async 'remote_workspaces.list'() {
      await refreshHosts()
      return { workspaces: remoteStore.list().map((record) => describeRemote(record)).filter(Boolean) }
    },

    async 'remote_workspaces.create'(params = {}) {
      const host = await findHost(params.hostId)
      const remote = await connectHost(host)
      const rawRemote = await normalizeRemotePath(remote, params.remotePath)
      const remoteRoot = await remote.realpath(rawRemote).catch(() => rawRemote)
      const remoteStat = await remote.stat(remoteRoot)
      if (remoteStat.type !== 'dir') throw new ApiError('FS_NOT_DIR', '远程路径不是目录')

      // Check for conflicts
      const remoteClash = remoteStore.list().find((r) => r.hostId === host.id && r.remotePath === remoteRoot)
      if (remoteClash) throw new ApiError('BAD_REQUEST', `该远程目录已被远程工作区「${remoteClash.name}」使用`)

      const requestedName = typeof params.name === 'string' ? params.name.trim() : ''
      if (requestedName.length > MAX_NAME_LENGTH) throw new ApiError('BAD_REQUEST', '工作区名称过长')
      const name = requestedName !== '' ? requestedName : basename(remoteRoot) || host.name

      // Create placeholder directory
      const placeholderBase = join(dir, 'remote-placeholders')
      await mkdir(placeholderBase, { recursive: true })
      const placeholderId = randomUUID()
      const placeholderPath = join(placeholderBase, placeholderId)
      await mkdir(placeholderPath, { recursive: true })

      // Register as DSH workspace
      const registry = ctx.get('workspaceRegistry', true)
      const workspace = await ensureDshWorkspace(registry, placeholderPath, name)
      if (!workspace) throw new ApiError('INTERNAL', '无法注册占位工作区')

      // Create remote workspace record
      const record = {
        id: randomUUID(),
        hostId: host.id,
        remotePath: remoteRoot,
        placeholderPath,
        name,
        workspaceId: workspace.id,
        hostSnapshot: {
          name: host.name,
          host: host.host,
          port: host.port,
          username: host.username,
        },
        createdAt: Date.now(),
      }
      const saved = remoteStore.add(record)

      pool.setStatus(host.id, { state: 'connected', latencyMs: 0 })
      log('info', `remote workspace "${name}" (placeholder: ${placeholderPath}, remote: ${host.username}@${host.host}:${remoteRoot})`)

      return { workspace: describeRemote(saved) }
    },

    async 'remote_workspaces.get'(params = {}) {
      if (typeof params.id !== 'string' || params.id === '') throw new ApiError('BAD_REQUEST', 'id is required')
      const record = remoteStore.get(params.id)
      if (!record) throw new ApiError('NOT_FOUND', 'remote workspace not found')
      return { workspace: describeRemote(record) }
    },

    async 'remote_workspaces.update'(params = {}) {
      if (typeof params.id !== 'string' || params.id === '') throw new ApiError('BAD_REQUEST', 'id is required')
      const record = remoteStore.get(params.id)
      if (!record) throw new ApiError('NOT_FOUND', 'remote workspace not found')

      const patch = {}
      if (params.name !== undefined) {
        const nextName = typeof params.name === 'string' ? params.name.trim() : ''
        if (nextName.length > MAX_NAME_LENGTH) throw new ApiError('BAD_REQUEST', '工作区名称过长')
        if (nextName !== '') patch.name = nextName
      }

      const updated = remoteStore.update(params.id, patch)

      // Update DSH workspace title if name changed
      if (patch.name && updated.workspaceId) {
        try {
          await renameDshWorkspace(ctx, updated.workspaceId, patch.name)
        } catch (error) {
          log('warn', `Failed to rename DSH workspace: ${error && error.message ? error.message : error}`)
        }
      }

      return { workspace: describeRemote(updated) }
    },

    async 'remote_workspaces.remove'(params = {}) {
      if (typeof params.id !== 'string' || params.id === '') throw new ApiError('BAD_REQUEST', 'id is required')
      const record = remoteStore.get(params.id)
      if (!record) throw new ApiError('NOT_FOUND', 'remote workspace not found')

      remoteStore.remove(params.id)

      // Remove DSH workspace
      let removedWorkspace = false
      if (record.workspaceId) {
        const registry = ctx.get('workspaceRegistry', true)
        if (registry && typeof registry.delete === 'function') {
          try {
            removedWorkspace = await registry.delete(record.workspaceId)
          } catch (error) {
            log('warn', `DSH workspace removal failed: ${error && error.message ? error.message : error}`)
          }
        }
      }

      // Remove placeholder directory
      let removedPlaceholder = false
      try {
        rmSync(record.placeholderPath, { recursive: true, force: true })
        removedPlaceholder = true
      } catch (error) {
        log('warn', `Placeholder removal failed: ${error && error.message ? error.message : error}`)
      }

      return { removedWorkspace, removedPlaceholder }
    },

    async 'remote_workspaces.test'(params = {}) {
      if (typeof params.id !== 'string' || params.id === '') throw new ApiError('BAD_REQUEST', 'id is required')
      const record = remoteStore.get(params.id)
      if (!record) throw new ApiError('NOT_FOUND', 'remote workspace not found')

      const host = await findHost(record.hostId)
      const started = Date.now()
      let remote
      try {
        // connectHost() records the connection state itself: connected on
        // success, error only when the dialect really failed.
        remote = await connectHost(host)
      } catch (error) {
        const apiError = asApiError(error)
        return { ok: false, error: apiError.message, latencyMs: Date.now() - started }
      }
      const latencyMs = Date.now() - started
      try {
        const stat = await remote.stat(record.remotePath)
        return { ok: true, latencyMs, exists: stat.type === 'dir', type: stat.type }
      } catch (error) {
        // The host answered, so the link is fine; only this workspace's directory
        // is missing or unreadable. Reporting that as a connection error would
        // paint every other workspace on the same host red.
        const apiError = asApiError(error)
        return { ok: false, exists: false, error: apiError.message, latencyMs }
      }
    },
  }

  // ── linked_workspace agent tool + prompt section ──────────────────────────

  const toolText = (text) => ({ text, isError: false })

  const LOCAL_SKILL_DIRS = (localPath) => [
    join(localPath, '.dsh', 'skills'),
    join(localPath, '.agents', 'skills'),
    join(homedir(), '.dsh', 'skills'),
    join(homedir(), '.agents', 'skills'),
  ]

  const parseSkillFrontmatter = (text, fallbackName) => {
    const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
    const meta = { name: fallbackName, description: '', whenToUse: '' }
    if (match) {
      for (const line of match[1].split(/\r?\n/)) {
        const pair = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line)
        if (!pair) continue
        const key = pair[1]
        const value = pair[2].trim().replace(/^["']|["']$/g, '')
        if (key === 'name' && value) meta.name = value
        else if (key === 'description') meta.description = value
        else if (key === 'whenToUse' || key === 'when_to_use') meta.whenToUse = value
      }
    }
    return meta
  }

  const scanLocalSkills = (localPath) => {
    const found = []
    const seen = new Set()
    for (const root of LOCAL_SKILL_DIRS(localPath)) {
      let entries
      try {
        entries = readdirSync(root, { withFileTypes: true })
      } catch {
        continue
      }
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        const skillFile = join(root, entry.name, 'SKILL.md')
        if (!existsSync(skillFile)) continue
        let text
        try {
          text = readFileSync(skillFile, 'utf8')
        } catch {
          continue
        }
        const meta = parseSkillFrontmatter(text, entry.name)
        if (seen.has(meta.name)) continue
        seen.add(meta.name)
        found.push({
          name: meta.name,
          description: meta.description,
          whenToUse: meta.whenToUse,
          path: skillFile,
          source: root.startsWith(localPath) ? 'project' : 'user',
        })
      }
    }
    found.sort((left, right) => left.name.localeCompare(right.name))
    return found
  }

  const localSkillsFor = async (link, signal) => {
    const service = ctx.get('skills')
    if (service && typeof service.list === 'function') {
      try {
        const list = await service.list({ cwd: recordLocalPath(link), signal })
        if (Array.isArray(list)) {
          return list.map((skill) => ({
            name: skill.name,
            description: skill.description || '',
            whenToUse: skill.whenToUse || '',
            path: skill.path || '',
            source: skill.source || 'local',
          }))
        }
      } catch {
        /* fall back to a direct scan */
      }
    }
    return scanLocalSkills(recordLocalPath(link))
  }

  const readLocalSkill = async (link, name, signal) => {
    const service = ctx.get('skills')
    if (service && typeof service.get === 'function') {
      try {
        const skill = await service.get(name, { cwd: recordLocalPath(link), signal })
        if (skill && typeof skill.content === 'string') {
          return { name: skill.name, description: skill.description || '', content: skill.content, path: skill.path || '' }
        }
      } catch {
        /* fall back */
      }
    }
    for (const skill of scanLocalSkills(recordLocalPath(link))) {
      if (skill.name !== name) continue
      const content = readFileSync(skill.path, 'utf8')
      return { name: skill.name, description: skill.description, content, path: skill.path }
    }
    throw new ApiError('NOT_FOUND', `本地技能不存在: ${name}`)
  }

  const linkedTool = {
    name: LINKED_TOOL_NAME,
    timeoutMs: 120_000,
    isConcurrencySafe: (args) => ['list', 'info', 'list_dir', 'read', 'read_doc', 'stat', 'sync_status', 'forwards', 'list_outside'].includes(String((args && args.action) || '').trim()),
    description:
      'Read and edit files of a remote project over SSH: either a linked workspace (a local directory paired with a remote directory) or a remote workspace (a remote directory whose session runs in an empty local placeholder). '
      + 'Actions: list (all linked and remote workspaces), info, list_dir, read, read_doc (extractable text of a PDF/Word/Excel/PowerPoint file — use this instead of a parser), write, replace, stat, mkdir, rename, delete, sync (linked workspaces only) + sync_status, forward/forwards/unforward (localhost TCP tunnels to the host), exec (runs one non-interactive command on the remote host; needs the switch and allow-lists), read_outside/write_outside/list_outside (paths under the configured extra roots, outside the workspace). '
      + '`path` is relative to the remote root (or an absolute path inside it). Writes are atomic; pass `if_modified_since` from a previous read/stat to refuse a stale overwrite. '
      + 'The workspace is resolved from the session working directory; pass `workspace` (id, local path, placeholder path or name) when working elsewhere. '
      + 'Local files of a linked workspace (including .local/ and .remote/) still use the normal read/write/bash tools.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'info', 'list_dir', 'read', 'read_doc', 'write', 'replace', 'stat', 'mkdir', 'rename', 'delete', 'sync', 'sync_status', 'forward', 'forwards', 'unforward', 'exec', 'references', 'read_outside', 'write_outside', 'list_outside'],
          description: 'Operation to perform. sync/sync_status only apply to a linked workspace with mirroring on. exec needs the remote-execution switch and allow-lists. read_doc extracts text from PDF/Word/Excel/PowerPoint. read_outside/write_outside/list_outside work under the configured extra roots only.',
        },
        workspace: {
          type: 'string',
          description: 'Optional workspace reference: id, absolute local path, placeholder path, or workspace name. Omit to use the session working directory.',
        },
        path: {
          type: 'string',
          description: 'Remote path relative to the workspace root, or an absolute path inside it. Empty means the root.',
        },
        destination: { type: 'string', description: 'Destination path for rename (relative or absolute inside the root).' },
        content: { type: 'string', description: 'Full file content for write.' },
        old_string: { type: 'string', description: 'Exact text to replace for replace.' },
        new_string: { type: 'string', description: 'Replacement text for replace.' },
        replace_all: { type: 'boolean', description: 'Replace every occurrence (default: exactly one occurrence).' },
        if_modified_since: { type: 'number', description: 'Epoch milliseconds from a previous read/stat; refuse the write when the remote mtime differs.' },
        max_bytes: { type: 'number', description: 'Read cap in bytes for read/list_dir metadata (default 262144, max 524288).' },
        command: { type: 'string', description: 'Command line for exec (≤ 8000 characters). Runs non-interactively on the remote host.' },
        cwd: { type: 'string', description: 'Working directory for exec: relative to the workspace root (or an absolute path inside it).' },
        timeout_ms: { type: 'number', description: 'exec timeout in milliseconds (default from settings, max 600000).' },
        query: { type: 'string', description: 'Search text for references (matches the path, case-insensitive; ≤ 200 characters).' },
        limit: { type: 'number', description: 'How many candidates references returns (default 50, max 200).' },
        max_chars: { type: 'number', description: 'Character cap for read_doc (default 40000, max 200000).' },
        remote_port: { type: 'number', description: 'Remote TCP port to forward to (forward).' },
        remote_host: { type: 'string', description: 'Remote host to forward to (default 127.0.0.1).' },
        local_port: { type: 'number', description: 'Local port to listen on (default: pick a free one).' },
        forward_id: { type: 'string', description: 'Id returned by forward, for unforward.' },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          text: { type: 'string' },
          isError: { type: 'boolean' },
        },
        required: ['text'],
      },
      render: (_args, value) => [{ type: 'text', text: value.text }],
    },
    async execute(args, exec) {
      try {
        if (!exec || !exec.agent) throw new ApiError('BAD_REQUEST', `${LINKED_TOOL_NAME} requires an agent session`)
        const action = String((args && args.action) || '').trim()
        if (action === 'list') {
          const linkedLines = linkedStore.list().map((record) => {
            const described = describeLink(record)
            return [
              `- ${described.name} (linked)`,
              `  local: ${described.localPath}`,
              `  remote: ${described.username}@${described.host}:${described.remotePath}`,
              `  mirror: ${described.mirror ? 'on' : 'off'}`,
            ].join('\n')
          })
          const remoteLines = remoteStore.list().map((record) => {
            const host = pool.host(record.hostId)
            const hostLabel = host ? `${host.username}@${host.host}` : record.hostId
            return [
              `- ${record.name} (remote)`,
              `  placeholder: ${record.placeholderPath}`,
              `  remote: ${hostLabel}:${record.remotePath}`,
              `  workspaceId: ${record.workspaceId || 'none'}`,
            ].join('\n')
          })
          const allLines = [...linkedLines, ...remoteLines]
          return toolText(allLines.length === 0 ? 'No linked or remote workspaces yet.' : allLines.join('\n'))
        }

        const link = await resolveLinkedSelection(args, exec)
        const remoteKind = isRemoteRecord(link)
        const remote = await hostForLink(link)
        const root = linkedRootOf(link)
        const target = linkedTarget(link, args.path)

        if (action === 'info') {
          const stat = await remote.stat(root)
          const host = pool.host(link.hostId)
          const snapshot = link.hostSnapshot || {}
          const hostLabel = host
            ? `${host.username}@${host.host}:${host.port}`
            : `${snapshot.username || '?'}@${snapshot.host || link.hostId}:${snapshot.port || 22}`
          if (remoteKind) {
            return toolText(JSON.stringify({
              id: link.id,
              kind: 'remote',
              name: link.name,
              remoteHost: hostLabel,
              remoteRoot: root,
              placeholderPath: link.placeholderPath,
              workspaceId: link.workspaceId || null,
              mirror: false,
              remoteRootType: stat.type,
              placeholderNote: 'The session working directory is an empty local placeholder: host tools (read/grep/glob) will not see remote files. Always use this tool.',
            }, null, 2))
          }
          return toolText(JSON.stringify({
            id: link.id,
            kind: 'linked',
            name: link.name,
            localPath: link.localPath,
            remoteHost: hostLabel,
            remoteRoot: root,
            mirror: Boolean(link.mirror),
            mirrorDir: link.mirror ? join(link.localPath, linkedFs.MIRROR_DIR) : null,
            stateDir: join(link.localPath, linkedFs.LINKED_DIR),
            remoteRootType: stat.type,
            mirrorNote: link.mirror
              ? `\`${linkedFs.MIRROR_DIR}/\` here is the local mirror of this linked workspace's remote tree, not another workspace's placeholder. Read it when you want a local copy; do not edit it by hand — use action "sync" or the push actions to write remote changes.`
              : 'Mirroring is off for this workspace: there is no local copy of the remote tree. Use action "read" / "list_dir" to inspect it.',
          }, null, 2))
        }

        if (action === 'list_dir') {
          const listing = await remote.listDir(target)
          const rows = listing.entries.map((entry) => {
            if (entry.type === 'dir') return `d ${entry.name}/`
            if (entry.type === 'file') return `f ${entry.name} (${entry.size} B)`
            return `${entry.type} ${entry.name}`
          })
          return toolText(`${target}\n${rows.length === 0 ? '(empty)' : rows.join('\n')}`)
        }

        if (action === 'read') {
          const stat = await remote.stat(target)
          if (stat.type === 'dir') throw new ApiError('FS_IS_DIR', '目标是目录，请用 list_dir')
          const cap = Math.min(Math.max(Number(args.max_bytes) || 262144, 1024), LINKED_READ_CAP)
          const read = await remote.readFile(target, { maxBytes: Math.min(stat.size, cap) })
          if (looksBinary(read.data)) {
            return toolText(`${target} (${stat.size} B, mtime ${stat.mtime}) is a binary file. Use action "read_doc" for PDF/Word/Excel/PowerPoint text; otherwise open it in the app to download it locally.`)
          }
          const content = decodeUtf8(read.data)
          const truncated = read.data.length < stat.size
          const suffix = truncated ? `\n...(truncated at ${read.data.length} of ${stat.size} bytes)` : ''
          // Only a complete read may be archived: mirroring a truncated prefix
          // would leave a silently corrupt copy under .remote.
          if (!truncated) await mirrorWrite(link, target, read.data)
          return toolText(`${target} (${stat.size} B, mtime ${stat.mtime})${suffix}\n\n${content}`)
        }

        if (action === 'read_doc') {
          const request = { path: target, maxChars: args.max_chars }
          if (remoteKind) request.remoteId = link.id
          else request.linkedId = link.id
          const doc = await methods['docs.text'](request)
          const head = [
            `${target} (${doc.kind}, ${doc.size === null ? '?' : doc.size} B`,
            doc.pageCount ? `, ${doc.pageCount} page(s)` : '',
            doc.truncated ? ', text truncated' : '',
            ')',
          ].join('')
          return toolText(`${head}\n\n${doc.text === '' ? '(no extractable text)' : doc.text}`)
        }

        if (action === 'stat') {
          const stat = await remote.stat(target)
          return toolText(JSON.stringify({ path: target, type: stat.type, size: stat.size, mtime: stat.mtime }, null, 2))
        }

        if (action === 'write') {
          if (typeof args.content !== 'string') throw new ApiError('BAD_REQUEST', 'content is required')
          const bytes = Buffer.byteLength(args.content, 'utf8')
          if (bytes > MAX_WRITE_BYTES) throw new ApiError('FS_TOO_LARGE', '文件超过 8 MB，无法写入')
          let current
          try {
            current = await remote.stat(target)
          } catch (error) {
            const apiError = asApiError(error)
            if (apiError.code !== 'FS_NOT_FOUND') throw apiError
            current = undefined
          }
          if (current && current.type === 'dir') throw new ApiError('FS_IS_DIR', '目标是目录')
          if (current && typeof args.if_modified_since === 'number' && args.if_modified_since > 0) {
            if (Math.floor(current.mtime / 1000) !== Math.floor(args.if_modified_since / 1000)) {
              throw new ApiError('CONFLICT', `远端文件已变化（mtime ${current.mtime}），请重新读取后再写入`)
            }
          }
          await remote.mkdirp(posix.dirname(target))
          const data = Buffer.from(args.content, 'utf8')
          const info = await remote.writeFileAtomic(target, data, { mode: current ? current.mode : undefined })
          await mirrorWrite(link, target, data)
          return toolText(`Wrote ${target} (${bytes} B, mtime ${info.mtime})`)
        }

        if (action === 'replace') {
          if (typeof args.old_string !== 'string' || args.old_string === '') throw new ApiError('BAD_REQUEST', 'old_string is required')
          if (typeof args.new_string !== 'string') throw new ApiError('BAD_REQUEST', 'new_string is required')
          const stat = await remote.stat(target)
          if (stat.type === 'dir') throw new ApiError('FS_IS_DIR', '目标是目录')
          if (stat.size > MAX_WRITE_BYTES) throw new ApiError('FS_TOO_LARGE', '文件超过 8 MB，无法在工具中替换')
          const read = await remote.readFile(target, { maxBytes: MAX_WRITE_BYTES })
          const before = decodeUtf8(read.data)
          const occurrences = before.split(args.old_string).length - 1
          if (occurrences === 0) throw new ApiError('BAD_REQUEST', 'old_string was not found in the remote file')
          if (!args.replace_all && occurrences > 1) {
            throw new ApiError('BAD_REQUEST', `old_string appears ${occurrences} times; set replace_all or narrow it`)
          }
          const after = before.split(args.old_string).join(args.new_string)
          const info = await remote.writeFileAtomic(target, Buffer.from(after, 'utf8'), { mode: stat.mode })
          await mirrorWrite(link, target, Buffer.from(after, 'utf8'))
          return toolText(`Replaced ${args.replace_all ? occurrences : 1} occurrence(s) in ${target} (mtime ${info.mtime})`)
        }

        if (action === 'mkdir') {
          if (target === root) throw new ApiError('BAD_REQUEST', '根目录已存在')
          await remote.mkdirp(target)
          return toolText(`Created directory ${target}`)
        }

        if (action === 'rename') {
          if (typeof args.destination !== 'string' || args.destination.trim() === '') {
            throw new ApiError('BAD_REQUEST', 'destination is required')
          }
          const destination = linkedTarget(link, args.destination)
          if (target === root) throw new ApiError('BAD_REQUEST', '不能移动工作区根目录')
          await remote.rename(target, destination)
          if (!remoteKind) await linkedFs.removeMirrorPath(link.localPath, linkedRelative(link, target)).catch(() => {})
          return toolText(`Renamed ${target} -> ${destination}`)
        }

        if (action === 'delete') {
          if (target === root) throw new ApiError('BAD_REQUEST', '不能删除工作区根目录')
          const stat = await remote.stat(target)
          // rmdir only removes empty directories (same as the UI's fs.delete,
          // which uses this recursive helper).
          if (stat.type === 'dir') await remoteDeleteRecursive(remote, target)
          else await remote.unlink(target)
          if (!remoteKind) await linkedFs.removeMirrorPath(link.localPath, linkedRelative(link, target)).catch(() => {})
          return toolText(`Deleted ${target}`)
        }

        if (action === 'sync') {
          if (remoteKind) {
            throw new ApiError('BAD_REQUEST', '远程工作区没有本地副本，无需 sync；sync 只适用于开启镜像的联动工作区')
          }
          const job = startSyncJob(link, args)
          return toolText(
            `Sync job running in the background: ${job.files} file(s) / ${job.bytes} bytes archived so far (${job.skipped} skipped). `
            + 'Call action "sync_status" to follow it; the Connections settings card shows the same numbers.',
          )
        }

        if (action === 'sync_status') {
          if (remoteKind) throw new ApiError('BAD_REQUEST', '远程工作区没有本地副本，也没有 sync 作业')
          const job = methods['linked.syncStatus'] ? await methods['linked.syncStatus']({ id: link.id }) : { job: null }
          const current = job && job.job
          if (!current) return toolText('No sync job has run for this workspace yet.')
          const line = [
            `state: ${current.state}`,
            `archived: ${current.files} file(s) / ${current.bytes} bytes`,
            `checked: ${current.checked || 0}`,
            `skipped: ${current.skipped}`,
            `removed: ${current.removed}`,
            current.truncated ? 'truncated: yes' : '',
            current.reason ? `reason: ${current.reason}` : '',
            current.error ? `error: ${current.error}` : '',
            current.finishedAt ? `finishedAt: ${new Date(current.finishedAt).toISOString()}` : '',
          ].filter(Boolean).join('\n')
          return toolText(line)
        }

        if (action === 'read_outside' || action === 'write_outside' || action === 'list_outside') {
          const request = { path: target }
          if (remoteKind) request.remoteId = link.id
          else request.linkedId = link.id
          if (action === 'read_outside') {
            const file = await methods['fs.readOutside']({ ...request, maxBytes: args.max_bytes })
            if (file.binary) return toolText(`${file.path} (${file.size} B) is binary; only metadata is available.`)
            const suffix = file.truncated ? `\n...(truncated at ${file.content.length} of ${file.size} bytes)` : ''
            return toolText(`${file.path} (${file.size} B, mtime ${file.mtime})${suffix}\n\n${file.content}`)
          }
          if (action === 'write_outside') {
            const written = await methods['fs.writeOutside']({
              ...request,
              content: args.content,
              ifModifiedSince: args.if_modified_since,
            })
            return toolText(`${written.created ? 'Created' : 'Overwrote'} ${written.path} (${written.size} B)`)
          }
          const listing = await methods['fs.listOutside'](request)
          const rows = listing.entries.map((entry) => (entry.type === 'dir'
            ? `d ${entry.name}/`
            : `f ${entry.name} (${entry.size} B)`))
          return toolText(`${listing.path}\n${rows.length === 0 ? '(empty)' : rows.join('\n')}`)
        }

        if (action === 'forwards') {
          const { forwards } = await methods['hosts.forwards']()
          if (forwards.length === 0) return toolText('No port forwards are open.')
          return toolText(forwards.map((item) => `${item.id}  127.0.0.1:${item.localPort} -> ${item.hostName}:${item.remoteHost}:${item.remotePort}  ${item.url}`).join('\n'))
        }

        if (action === 'forward') {
          const { forward } = await methods['hosts.forward']({
            hostId: link.hostId,
            remotePort: args.remote_port,
            remoteHost: args.remote_host,
            localPort: args.local_port,
          })
          return toolText(`Tunnel open: ${forward.url} -> ${forward.hostName}:${forward.remoteHost}:${forward.remotePort} (id ${forward.id}). Open that URL to view it; close it with action "unforward".`)
        }

        if (action === 'unforward') {
          const result = await methods['hosts.unforward']({ id: args.forward_id })
          return toolText(result.removed ? `Closed tunnel ${args.forward_id}.` : `No tunnel with id ${args.forward_id}.`)
        }

        if (action === 'exec') {
          const command = String((args && args.command) || '')
          if (command.trim() === '') throw new ApiError('BAD_REQUEST', 'command is required for exec')
          const request = { command, cwd: args.cwd, timeoutMs: args.timeout_ms }
          let result
          try {
            result = await methods['hosts.exec'](
              remoteKind ? { remoteId: link.id, ...request } : { linkedId: link.id, ...request },
            )
          } catch (error) {
            const apiError = asApiError(error)
            const gated = apiError.code === 'EXEC_DISABLED'
              || apiError.code === 'EXEC_HOST_NOT_ALLOWED'
              || apiError.code === 'EXEC_WORKSPACE_NOT_ALLOWED'
            const hint = gated
              ? ' Remote command execution is opt-in: the switch and both allow-lists live in Settings → Linked workspaces → Remote command execution.'
              : ''
            return { text: `${LINKED_TOOL_NAME} failed: ${apiError.message}${hint}`, isError: true }
          }
          const cap = 20000
          const cut = (text) => (text.length > cap
            ? `${text.slice(0, cap)}\n… ${text.length - cap} more characters (narrow the command with tail/grep)`
            : text)
          const lines = [`exit ${result.exitCode} after ${result.durationMs} ms · ${result.cwd || '(remote home)'}`]
          if (result.stdout.replace(/\s+$/, '') !== '') lines.push(`stdout:\n${cut(result.stdout.replace(/\s+$/, ''))}`)
          if (result.stderr.replace(/\s+$/, '') !== '') lines.push(`stderr:\n${cut(result.stderr.replace(/\s+$/, ''))}`)
          if (result.stdout.trim() === '' && result.stderr.trim() === '') lines.push('(no output)')
          return toolText(lines.join('\n'))
        }

        if (action === 'references') {
          const query = String((args && args.query) || ((args && args.path) || ''))
          if (query.trim() === '') throw new ApiError('BAD_REQUEST', 'query is required for references')
          const result = await methods['fs.references'](
            remoteKind
              ? { remoteId: link.id, query, limit: args.limit }
              : { linkedId: link.id, query, limit: args.limit },
          )
          if (result.candidates.length === 0) return toolText('(no matching path)')
          const lines = result.candidates.map((item) => `${item.kind === 'directory' ? 'dir ' : 'file'}  ${item.relative}`)
          if (result.truncated) lines.push(`… stopped after ${result.scannedEntries} entries; narrow the query`)
          return toolText(lines.join('\n'))
        }

        throw new ApiError('BAD_REQUEST', `unknown action: ${action}`)
      } catch (error) {
        const apiError = asApiError(error)
        return { text: `${LINKED_TOOL_NAME} failed: ${apiError.message}`, isError: true }
      }
    },
  }

  const localSkillsTool = {
    name: 'linked_skills',
    timeoutMs: 30_000,
    isConcurrencySafe: () => true,
    description:
      'List or read skills installed on the LOCAL machine for a linked workspace (the session runs in the local directory; the remote project must not need a copy). '
      + 'Actions: list (all local user/project skills for the linked workspace), read (requires name). '
      + 'The workspace is resolved from the session working directory; pass workspace (link id, local path or name) when needed.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'read'], description: 'Operation to perform.' },
        name: { type: 'string', description: 'Skill name for read.' },
        workspace: { type: 'string', description: 'Optional linked workspace reference.' },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { text: { type: 'string' }, isError: { type: 'boolean' } },
        required: ['text'],
      },
      render: (_args, value) => [{ type: 'text', text: value.text }],
    },
    async execute(args, exec) {
      try {
        if (!exec || !exec.agent) throw new ApiError('BAD_REQUEST', 'linked_skills requires an agent session')
        const action = String((args && args.action) || 'list').trim()
        const link = await resolveLinkedSelection(args, exec)
        if (action === 'list') {
          const skills = await localSkillsFor(link)
          if (skills.length === 0) return toolText(`No local skills found for "${link.name}". Install them under ~/.dsh/skills, ~/.agents/skills or <local>/.dsh/skills.`)
          return toolText(skills.map((skill) => `- ${skill.name}: ${skill.description || skill.whenToUse || '(no description)'} [${skill.source}]`).join('\n'))
        }
        if (action === 'read') {
          const name = typeof args.name === 'string' ? args.name.trim() : ''
          if (name === '') throw new ApiError('BAD_REQUEST', 'name is required for read')
          const skill = await readLocalSkill(link, name)
          return toolText(`# ${skill.name}\n${skill.description}\n\n${skill.content}`)
        }
        throw new ApiError('BAD_REQUEST', `unknown action: ${action}`)
      } catch (error) {
        const apiError = asApiError(error)
        return { text: `linked_skills failed: ${apiError.message}`, isError: true }
      }
    },
  }

  ctx.effect(
    () =>
      ctx.on('session/event', (session, event) => {
        try {
          const sessionId = (session && session.id) || (event && event.sessionId)
          rememberArtifact(sessionId, event)
        } catch (error) {
          log('artifact tracking failed: ' + (error && error.message ? error.message : error))
        }
      }),
    'dsh-linked-workspace: artifact tracking',
  )

  ctx.effect(() => ctx.tools.register(linkedTool), 'dsh-linked-workspace: linked tool')
  ctx.effect(() => ctx.tools.register(localSkillsTool), 'dsh-linked-workspace: local skills tool')
  ctx.effect(
    () => ctx.systemPrompt.section({ name: LINKED_PROMPT_SECTION, order: 1250, text: linkedPrompt }),
    'dsh-linked-workspace: linked prompt section',
  )

  // ── HTTP route ───────────────────────────────────────────────────────────

  const trustRejection = (req) => {
    // Desktop shells serve the GUI from loopback, so the loopback + same-origin
    // fence is the fast path and the one that always works there. Deployments
    // that mount the GUI on a real hostname go through the Host's own
    // `connection` verdict instead (Host/Origin checks + browser credential).
    const local = loopbackRejection(req)
    if (local === 0) return 0
    try {
      const connection = ctx.get('connection', true)
      if (connection && typeof connection.requestRejection === 'function') {
        return connection.requestRejection({ headers: req.headers }) || 0
      }
    } catch {
      /* fall through to the loopback verdict */
    }
    return local
  }

  const handler = async (req, res) => {
    const started = Date.now()
    const rejection = trustRejection(req)
    if (rejection) {
      sendJson(res, rejection, { ok: false, error: { code: 'FORBIDDEN', message: 'request rejected' } })
      return
    }
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: { code: 'BAD_REQUEST', message: 'method not allowed' } })
      return
    }
    let body
    try {
      body = await readJsonBody(req)
    } catch (error) {
      const apiError = asApiError(error)
      sendJson(res, apiError.status, errorEnvelope(apiError))
      return
    }
    const method = typeof body.method === 'string' ? body.method : ''
    const fn = Object.prototype.hasOwnProperty.call(methods, method) ? methods[method] : undefined
    if (!fn) {
      sendJson(res, 400, { ok: false, error: { code: 'BAD_REQUEST', message: `unknown method: ${method}` } })
      return
    }
    try {
      const data = await withTimeout(Promise.resolve(fn(body.params || {})), OP_TIMEOUT_MS, method)
      sendJson(res, 200, { ok: true, data })
      if (Date.now() - started > 3000) log('info', `${method} took ${Date.now() - started}ms`)
    } catch (error) {
      const apiError = asApiError(error)
      if (apiError.status >= 500) log('error', `${method} failed: ${apiError.message}`)
      sendJson(res, apiError.status, errorEnvelope(apiError))
    }
  }

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'prefix',
        path: '/dsh-linked-workspace/api',
        handler,
      }),
    'dsh-linked-workspace: api',
  )

  // The markdown preview is injected into the host page, so it cannot use a CDN
  // for KaTeX's stylesheet or fonts. KaTeX CSS travels inside the preview HTML;
  // the font files it points at are served from the installed katex package.
  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'prefix',
        path: KATEX_ASSET_PREFIX,
        handler: katexAssetHandler,
      }),
    'dsh-linked-workspace: katex assets',
  )

  // ── read-only bytes ──────────────────────────────────────────────────────
  // The renderers (images, HTML, PDF, Office PDFs) point the browser at these
  // URLs instead of shipping base64 through the API: no 24 MB image ceiling, no
  // 33% base64 tax, and a relative <img>/<link> inside a previewed page resolves
  // because the URL mirrors the directory tree.
  function rawMimeOf(filePath) {
    return RAW_MIME[extname(String(filePath || '')).toLowerCase()] || 'application/octet-stream'
  }

  function parseRawUrl(url) {
    const path = String(url || '').split('?')[0]
    if (!path.startsWith(RAW_PREFIX + '/')) return null
    let segments
    try {
      segments = path.slice(RAW_PREFIX.length + 1).split('/').map((part) => decodeURIComponent(part))
    } catch {
      return null
    }
    if (segments.some((part) => part === '' || part === '.' || part === '..' || part.includes('\\') || part.includes('\u0000'))) return null
    if (segments[0] === 'linked' && segments.length >= 4 && (segments[2] === 'remote' || segments[2] === 'local' || segments[2] === 'abs')) {
      return { kind: 'linked', id: segments[1], side: segments[2], relative: segments.slice(3).join('/') }
    }
    if (segments[0] === 'local' && segments.length >= 2) {
      // Windows drive letters arrive as their own segment ("local/D:/x/y"), so a
      // leading slash would turn into D:\D:\x; POSIX paths need it back.
      const rest = segments.slice(1)
      const drive = /^[A-Za-z]:$/.test(rest[0])
      return { kind: 'local', side: 'local', absolute: (drive ? '' : '/') + rest.join('/') }
    }
    if (segments[0] === 'remote' && segments.length >= 3) {
      if (segments[2] === 'abs') {
        return { kind: 'remote', id: segments[1], side: 'abs', relative: segments.slice(3).join('/') }
      }
      return { kind: 'remote', id: segments[1], side: 'remote', relative: segments.slice(2).join('/') }
    }
    return null
  }

  function parseRange(header, size) {
    if (typeof header !== 'string' || !header.startsWith('bytes=')) return null
    const spec = header.slice(6).split(',')[0].trim()
    const parts = spec.split('-')
    if (parts.length !== 2) return null
    let start = parts[0] === '' ? null : Number(parts[0])
    let end = parts[1] === '' ? null : Number(parts[1])
    if (start === null && end === null) return null
    if (start === null) {
      start = Math.max(0, size - end)
      end = size - 1
    } else if (end === null) {
      end = size - 1
    }
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end || start >= size) return null
    return { start, end: Math.min(end, size - 1) }
  }

  const RAW_BYTES_CACHE = 4 * 1024 * 1024;
  const RAW_BYTES_TTL_MS = 30000;
  // The browser's PDF viewer asks for the same few ranges over and over. A small
  // byte cache turns those into one transfer; larger files keep streaming.
  const rawByteCache = new Map();

  function cacheRawBytes(key, data) {
    if (data.length > RAW_BYTES_CACHE) return;
    if (rawByteCache.size >= 4) rawByteCache.clear();
    rawByteCache.set(key, { data, at: Date.now() });
  }

  function cachedRawBytes(key, size) {
    const entry = rawByteCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.at > RAW_BYTES_TTL_MS) {
      rawByteCache.delete(key);
      return null;
    }
    return entry.data.length === size ? entry.data : null;
  }

  async function serveLocalFile(res, req, filePath, size, range) {
    const info = await fsStat(filePath);
    if (!info.isFile()) return false;
    const fd = openSync(filePath, 'r');
    try {
      let offset = range ? range.start : 0;
      const end = range ? range.end : info.size - 1;
      while (offset <= end) {
        const want = Math.min(RAW_CHUNK, end - offset + 1);
        const buffer = Buffer.allocUnsafe(want);
        const read = readSync(fd, buffer, 0, want, offset);
        if (read <= 0) break;
        offset += read;
        if (!res.write(buffer.subarray(0, read))) await new Promise((resolve) => res.once('drain', resolve));
      }
      res.end();
      return true;
    } finally {
      closeSync(fd);
    }
  }

  async function serveRemoteFile(res, remote, target, size, range) {
    let offset = range ? range.start : 0;
    const end = range ? range.end : size - 1;
    while (offset <= end) {
      const want = Math.min(RAW_CHUNK, end - offset + 1);
      const read = await remote.readFile(target, { offset, maxBytes: want });
      const buffer = read && read.data ? read.data : Buffer.alloc(0);
      if (buffer.length === 0) break;
      offset += buffer.length;
      if (!res.write(buffer)) await new Promise((resolve) => res.once('drain', resolve));
    }
    res.end();
  }

  function rawIsSandboxed(mime) {
    return mime === 'text/html; charset=utf-8' || mime === 'image/svg+xml';
  }

  /**
   * One implementation for every "file on this machine" branch: /fs/local,
   * /fs/linked/<id>/local and the converted-PDF cache all go through here, so a
   * header or a Range fix cannot land in one of them only.
   */
  async function serveLocalBytes(req, res, filePath, options = {}) {
    const info = await fsStat(filePath);
    if (!info.isFile()) throw new ApiError('FS_NOT_DIR', '只能读取文件');
    const size = Number(options.size !== undefined ? options.size : info.size) || 0;
    const mime = options.mime || rawMimeOf(filePath);
    const range = parseRange(req.headers.range, size);
    const headers = {
      'content-type': mime,
      'content-length': String(range ? range.end - range.start + 1 : size),
      'accept-ranges': 'bytes',
      'cache-control': options.cacheControl || 'no-store',
      'x-content-type-options': 'nosniff',
    };
    if (options.etag) headers.etag = options.etag;
    if (rawIsSandboxed(mime)) headers['content-security-policy'] = 'sandbox';
    if (range) headers['content-range'] = `bytes ${range.start}-${range.end}/${size}`;
    res.writeHead(range ? 206 : 200, headers);
    if (req.method === 'HEAD' || size === 0) {
      res.end();
      return;
    }
    await serveLocalFile(res, req, filePath, size, range);
  }

  function respondError(res, error) {
    const apiError = asApiError(error);
    if (!res.headersSent) {
      res.writeHead(apiError.status, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(apiError.message);
      return;
    }
    try { res.end(); } catch { /* already gone */ }
  }

  async function rawFileHandler(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('method not allowed');
      return;
    }
    const parsed = parseRawUrl(req.url);
    if (!parsed) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('not found');
      return;
    }
    try {
      // An absolute local path: only inside some workspace's local directory.
      if (parsed.kind === 'local') {
        const absolute = resolve(parsed.absolute);
        const owner = linkedStore.list().find((record) => {
          const root = typeof record.localPath === 'string' ? resolve(record.localPath) : '';
          return root !== '' && (absolute === root || absolute.startsWith(root + sep));
        });
        if (!owner) throw new ApiError('BAD_REQUEST', '本地路径不在任何工作区里');
        await serveLocalBytes(req, res, absolute);
        return;
      }
      // The local half of a linked workspace lives on this machine: serve it
      // straight from disk. Resolving the scope first would dial the SSH host
      // and fail the whole local tree whenever that host is down.
      if (parsed.side === 'local') {
        if (parsed.kind !== 'linked') throw new ApiError('BAD_REQUEST', '这个工作区没有本地目录');
        const record = linkedStore.get(parsed.id);
        if (!record) throw new ApiError('NOT_FOUND', '联动工作区不存在');
        const root = resolve(record.localPath);
        const localTarget = resolve(root, parsed.relative);
        if (!isInsideLocal(root, localTarget)) throw new ApiError('BAD_REQUEST', '路径超出该工作区的本地目录');
        await serveLocalBytes(req, res, localTarget);
        return;
      }
      // Remote side: stat first, then one transfer per small file.
      const scope = await requireScope(parsed.kind === 'linked' ? { linkedId: parsed.id } : { remoteId: parsed.id });
      let target;
      if (parsed.side === 'abs') {
        target = posix.resolve('/', parsed.relative);
        if (!isInside(scope.root, target)) throw new ApiError('BAD_REQUEST', '路径超出该工作区的范围');
      } else {
        target = scopeTarget(scope, parsed.relative);
      }
      let stat;
      try {
        stat = await scope.remote.stat(target);
      } catch (error) {
        // Tabs opened by 0.35.x stored the absolute path as if it were relative.
        if (parsed.side !== 'remote' || !error || error.code !== 'FS_NOT_FOUND') throw error;
        const recovered = posix.resolve('/', parsed.relative);
        if (!isInside(scope.root, recovered)) throw error;
        stat = await scope.remote.stat(recovered);
        target = recovered;
      }
      if (stat.type !== 'file') throw new ApiError('FS_NOT_DIR', '只能读取文件');
      const size = Number(stat.size) || 0;
      const mime = rawMimeOf(target);
      const range = parseRange(req.headers.range, size);
      const cacheKey = `${scope.kind}:${scope.id}:${target}:${stat.mtime}:${size}`;
      let buffered = cachedRawBytes(cacheKey, size);
      if (!buffered && size > 0 && size <= RAW_BYTES_CACHE && (!range || range.start === 0)) {
        const whole = await scope.remote.readFile(target, { maxBytes: size });
        if (whole && whole.data && whole.data.length === size) {
          buffered = whole.data;
          cacheRawBytes(cacheKey, buffered);
        }
      }
      const headers = {
        'content-type': mime,
        'content-length': String(range ? range.end - range.start + 1 : size),
        'accept-ranges': 'bytes',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      };
      if (rawIsSandboxed(mime)) headers['content-security-policy'] = 'sandbox';
      if (range) headers['content-range'] = `bytes ${range.start}-${range.end}/${size}`;
      res.writeHead(range ? 206 : 200, headers);
      if (req.method === 'HEAD' || size === 0) {
        res.end();
        return;
      }
      if (buffered) {
        res.write(range ? buffered.subarray(range.start, range.end + 1) : buffered);
        res.end();
        return;
      }
      await serveRemoteFile(res, scope.remote, target, size, range);
    } catch (error) {
      respondError(res, error);
    }
  }

  // Converted Office PDFs, addressed by the content hash officePdfFor already
  // uses: the browser's own PDF viewer then handles text selection and search.
  async function cachePdfHandler(req, res) {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('method not allowed');
        return;
      }
      const requested = String(req.url || '').split('?')[0];
      if (!requested.startsWith(CACHE_PREFIX + '/')) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('not found');
        return;
      }
      const name = requested.slice(CACHE_PREFIX.length + 1);
      if (!RAW_CACHE_NAME.test(name)) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('not found');
        return;
      }
      // The hash is the content, so it is also the validator: reopening the same
      // document should not download it again.
      const etag = `"${name}"`;
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, { etag });
        res.end();
        return;
      }
      const file = join(officeRenderDir(), name);
      if (!existsSync(file)) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('expired');
        return;
      }
      await serveLocalBytes(req, res, file, {
        mime: 'application/pdf',
        cacheControl: 'private, max-age=300',
        etag,
      });
    } catch (error) {
      respondError(res, error);
    }
  }

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'prefix',
        path: RAW_PREFIX,
        handler: rawFileHandler,
      }),
    'dsh-linked-workspace: raw files',
  )

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'prefix',
        path: CACHE_PREFIX,
        handler: cachePdfHandler,
      }),
    'dsh-linked-workspace: rendered pdf cache',
  )

  ctx.effect(
    () => () => {
      pool.disposeAll().catch(() => {})
    },
    'dsh-linked-workspace: close ssh sessions',
  )

  log('info', `loaded (${linkedStore.list().length} linked, ${remoteStore.list().length} remote workspace${linkedStore.list().length + remoteStore.list().length === 1 ? '' : 's'})`)
  const autoSyncTimer = setInterval(autoSyncTick, AUTO_SYNC_TICK_MS)
  if (autoSyncTimer && typeof autoSyncTimer.unref === 'function') autoSyncTimer.unref()
  ctx.effect(() => () => clearInterval(autoSyncTimer), 'dsh-linked-workspace: auto sync timer')
  const titleMigrationTimer = setTimeout(() => {
    migrateLinkedWorkspaceTitles().catch((error) => {
      log('warn', `linked workspace title migration failed: ${error && error.message ? error.message : error}`)
    })
  }, 900)
  if (titleMigrationTimer && typeof titleMigrationTimer.unref === 'function') titleMigrationTimer.unref()

  // autoPush may already be enabled from a previous run: start its watchers and
  // make sure they are closed when this plugin instance goes away.
  try {
    syncAutoPush()
  } catch (error) {
    log('warn', `autoPush start failed: ${error && error.message ? error.message : error}`)
  }
  ctx.effect(() => () => {
    for (const id of [...autoPushWatchers.keys()]) stopAutoPush(id)
  }, 'dsh-linked-workspace: auto push watchers')
  // Re-bind the tunnels that were open when this Host last stopped. Deferred so
  // the whole apply() body (pool, findHost) is initialised first.
  setTimeout(() => {
    const defs = readForwardDefs()
    if (defs.length === 0) return
    void (async () => {
      for (const def of defs) {
        if (forwardServers.has(def.id) || forwardPending.has(def.id)) continue
        try {
          const record = await openForward(def, false)
          forwardServers.set(record.id, record)
        } catch (error) {
          const message = error && error.message ? error.message : String(error)
          if (def.localPort !== 0) {
            try {
              const retry = await openForward({ ...def, localPort: 0 }, false)
              forwardServers.set(retry.id, retry)
              continue
            } catch { /* keep the definition, report it as stuck */ }
          }
          forwardPending.set(def.id, { def, error: message })
          log('warn', `could not restore tunnel ${def.id}: ${message}`)
        }
      }
      saveForwardDefs()
      if (forwardServers.size > 0 || forwardPending.size > 0) {
        log('info', `tunnels: ${forwardServers.size} re-bound, ${forwardPending.size} waiting`)
      }
    })()
  }, 0)
  ctx.effect(() => () => {
    for (const record of forwardServers.values()) {
      try { record.server.close() } catch { /* already closed */ }
    }
    forwardServers.clear()
  }, 'dsh-linked-workspace: port forwards')
}

// ── response helpers ────────────────────────────────────────────────────────

const KATEX_ASSET_PREFIX = '/dsh-linked-workspace/assets'
const KATEX_ASSET_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
}
const katexAssetRequire = createRequire(import.meta.url)
// Only these names are reachable: katex.min.css plus the font files it declares.
const KATEX_FONT_FILE = /^fonts\/[A-Za-z0-9_-]+\.(?:woff2|woff|ttf)$/

function katexDistDir() {
  try {
    return join(dirname(katexAssetRequire.resolve('katex/package.json')), 'dist')
  } catch {
    return null
  }
}

function katexAssetHandler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { allow: 'GET, HEAD', 'content-type': 'text/plain; charset=utf-8' })
    res.end('method not allowed')
    return
  }
  const root = katexDistDir()
  const rawUrl = String(req.url || '')
  const queryAt = rawUrl.indexOf('?')
  const pathPart = queryAt === -1 ? rawUrl : rawUrl.slice(0, queryAt)
  let rest = ''
  try {
    rest = decodeURIComponent(pathPart.slice(KATEX_ASSET_PREFIX.length)).replace(/^\/+/, '')
  } catch {
    rest = ''
  }
  const relative = rest === 'katex.min.css' || KATEX_FONT_FILE.test(rest) ? rest : ''
  if (!root || relative === '') {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('not found')
    return
  }
  let body
  try {
    body = readFileSync(join(root, relative))
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('not found')
    return
  }
  res.writeHead(200, {
    'content-type': KATEX_ASSET_TYPES[extname(relative)] || 'application/octet-stream',
    'content-length': String(body.length),
    'cache-control': 'public, max-age=31536000, immutable',
  })
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  res.end(body)
}

function errorEnvelope(error) {
  return { ok: false, error: { code: error.code || 'INTERNAL', message: error.message || String(error) } }
}

function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  try {
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': String(body.length),
      'cache-control': 'no-store',
    })
    res.end(body)
  } catch {
    try {
      res.destroy()
    } catch {
      /* ignore */
    }
  }
}

function headerValue(headers, name) {
  const value = headers ? headers[name] : undefined
  if (Array.isArray(value)) return value[0]
  return typeof value === 'string' ? value : undefined
}

function isLoopbackHostname(hostname) {
  if (hostname === 'localhost' || hostname === '[::1]' || hostname === '::1') return true
  const parts = hostname.split('.')
  return (
    parts.length === 4 &&
    parts[0] === '127' &&
    parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
  )
}

/** Fallback fence used only when the Host has no `connection` service. */
function loopbackRejection(req) {
  const host = headerValue(req.headers, 'host')
  if (!host) return 403
  let hostname
  try {
    hostname = new URL(`http://${host}`).hostname
  } catch {
    return 403
  }
  if (!isLoopbackHostname(hostname)) return 403
  if (headerValue(req.headers, 'sec-fetch-site') === 'cross-site') return 403
  const origin = headerValue(req.headers, 'origin')
  if (origin === undefined) return 0
  try {
    return new URL(origin).host === host ? 0 : 403
  } catch {
    return 403
  }
}

// ── file helpers ────────────────────────────────────────────────────────────

function imageMimeOf(filePath) {
  return IMAGE_MIME[extname(String(filePath || '')).toLowerCase()] || ''
}

function looksBinary(buffer) {
  const sample = buffer.subarray(0, Math.min(buffer.length, 8192))
  for (let index = 0; index < sample.length; index += 1) {
    if (sample[index] === 0) return true
  }
  return false
}

function decodeUtf8(buffer) {
  const decoder = new TextDecoder('utf-8', { fatal: false })
  return decoder.decode(buffer)
}
