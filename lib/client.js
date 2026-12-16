/*!
 * dsh-linked-workspace — Client half (browser bundle source).
 *
 * This file is the build source: `scripts/build-client.mjs` inlines
 * `src/parts/*.js` (themes, tokenizer, file icons) at the __INLINE_PARTS__
 * marker and writes `lib/client.js`. The emitted bundle keeps the official DSH
 * client-bundle shape — a lazy-CJS closure registered with
 * window.__ModuleLoader__.load({ id, factory }). `react` is an external
 * resolved from the shell's module table at runtime.
 *
 * The module contributes:
 *  - a DSH Settings section ("连接") with editor theme picker, remote
 *    directories and linked (local ⇄ remote) workspaces;
 *  - two dsh-better-sidebar tab types: the remote directory workbench
 *    (tree + inline editor split) and a standalone remote file editor tab;
 *  - occupants of the sidebar/hero directory-flow holes, so the sidebar's
 *    "添加工作区" button offers both a local folder and a linked workspace.
 * Everything talks to this plugin's own Host route
 * POST /dsh-linked-workspace/api.
 */
window.__ModuleLoader__.load({
  id: 'dsh-linked-workspace',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    'use strict';

    var React = require('react');
    // react-dom is optional: some hosts expose it, some do not. It is only needed
    // to portal overlays out of the plugin's slot subtree (see PortalBackdrop).
    var reactDom = null;
    try { reactDom = require('react-dom'); } catch (error) { reactDom = null; }
    var h = React.createElement;
    var useState = React.useState;
    var useEffect = React.useEffect;
    var useRef = React.useRef;
    var useCallback = React.useCallback;
    var useMemo = React.useMemo;

// ---- themes.js ----
/*
 * dsh-linked-workspace — editor colour themes.
 *
 * These palettes are plain data: no imports, no DOM, no React. The build
 * script (scripts/build-client.mjs) inlines this file into the browser bundle
 * by stripping the leading `export ` keywords, so every export below must stay
 * a top-level named declaration.
 *
 * Twelve colour keys are shared by every theme; the renderer maps token types
 * (`keyword`, `string`, `comment`, `number`, `functionName`, `typeName`,
 * `operator`, `punctuation`) directly onto them. Plain text between tokens uses
 * `colors.plain`. Note that `literal` tokens have no dedicated colour key — the
 * editor maps them onto `colors.number` (numbers / literals read alike).
 */

const DEFAULT_THEME_ID = 'github-light'

const EDITOR_THEMES = [
  {
    id: 'github-dark',
    label: { zh: 'GitHub 深色', en: 'GitHub Dark' },
    kind: 'dark',
    colors: {
      bg: '#0d1117',
      fg: '#c9d1d9',
      gutterBg: '#010409',
      gutterFg: '#6e7681',
      border: '#30363d',
      selection: '#264f78',
      lineHighlight: '#161b22',
      caret: '#c9d1d9',
      keyword: '#ff7b72',
      string: '#a5d6ff',
      comment: '#8b949e',
      number: '#79c0ff',
      functionName: '#d2a8ff',
      typeName: '#ffa657',
      operator: '#ff7b72',
      punctuation: '#8b949e',
      plain: '#c9d1d9'
    }
  },
  {
    id: 'github-light',
    label: { zh: 'GitHub 浅色', en: 'GitHub Light' },
    kind: 'light',
    colors: {
      bg: '#ffffff',
      fg: '#24292f',
      gutterBg: '#f6f8fa',
      gutterFg: '#8c959f',
      border: '#d0d7de',
      selection: '#cce5ff',
      lineHighlight: '#f6f8fa',
      caret: '#24292f',
      keyword: '#cf222e',
      string: '#0a3069',
      comment: '#6e7781',
      number: '#0550ae',
      functionName: '#8250df',
      typeName: '#953800',
      operator: '#0550ae',
      punctuation: '#57606a',
      plain: '#24292f'
    }
  },
  {
    id: 'one-dark',
    label: { zh: 'One Dark 深色', en: 'One Dark' },
    kind: 'dark',
    colors: {
      bg: '#282c34',
      fg: '#abb2bf',
      gutterBg: '#21252b',
      gutterFg: '#5c6370',
      border: '#3e4451',
      selection: '#3e4451',
      lineHighlight: '#2c313c',
      caret: '#528bff',
      keyword: '#c678dd',
      string: '#98c379',
      comment: '#5c6370',
      number: '#d19a66',
      functionName: '#61afef',
      typeName: '#e5c07b',
      operator: '#56b6c2',
      punctuation: '#abb2bf',
      plain: '#abb2bf'
    }
  },
  {
    id: 'dracula',
    label: { zh: 'Dracula 深色', en: 'Dracula' },
    kind: 'dark',
    colors: {
      bg: '#282a36',
      fg: '#f8f8f2',
      gutterBg: '#21222c',
      gutterFg: '#6272a4',
      border: '#44475a',
      selection: '#44475a',
      lineHighlight: '#343746',
      caret: '#f8f8f2',
      keyword: '#ff79c6',
      string: '#f1fa8c',
      comment: '#6272a4',
      number: '#bd93f9',
      functionName: '#50fa7b',
      typeName: '#8be9fd',
      operator: '#ff79c6',
      punctuation: '#f8f8f2',
      plain: '#f8f8f2'
    }
  },
  {
    id: 'monokai',
    label: { zh: 'Monokai 深色', en: 'Monokai' },
    kind: 'dark',
    colors: {
      bg: '#272822',
      fg: '#f8f8f2',
      gutterBg: '#1e1f1c',
      gutterFg: '#75715e',
      border: '#3e3d32',
      selection: '#49483e',
      lineHighlight: '#3e3d32',
      caret: '#f8f8f2',
      keyword: '#f92672',
      string: '#e6db74',
      comment: '#75715e',
      number: '#ae81ff',
      functionName: '#a6e22e',
      typeName: '#66d9ef',
      operator: '#f92672',
      punctuation: '#f8f8f2',
      plain: '#f8f8f2'
    }
  },
  {
    id: 'nord',
    label: { zh: 'Nord 深色', en: 'Nord' },
    kind: 'dark',
    colors: {
      bg: '#2e3440',
      fg: '#d8dee9',
      gutterBg: '#272c36',
      gutterFg: '#616e88',
      border: '#3b4252',
      selection: '#434c5e',
      lineHighlight: '#3b4252',
      caret: '#d8dee9',
      keyword: '#81a1c1',
      string: '#a3be8c',
      comment: '#616e88',
      number: '#b48ead',
      functionName: '#88c0d0',
      typeName: '#8fbcbb',
      operator: '#81a1c1',
      punctuation: '#d8dee9',
      plain: '#d8dee9'
    }
  },
  {
    id: 'solarized-dark',
    label: { zh: 'Solarized 深色', en: 'Solarized Dark' },
    kind: 'dark',
    colors: {
      bg: '#002b36',
      fg: '#839496',
      gutterBg: '#00252e',
      gutterFg: '#586e75',
      border: '#073642',
      selection: '#073642',
      lineHighlight: '#073642',
      caret: '#93a1a1',
      keyword: '#859900',
      string: '#2aa198',
      comment: '#586e75',
      number: '#d33682',
      functionName: '#268bd2',
      typeName: '#b58900',
      operator: '#859900',
      punctuation: '#839496',
      plain: '#839496'
    }
  },
  {
    id: 'solarized-light',
    label: { zh: 'Solarized 浅色', en: 'Solarized Light' },
    kind: 'light',
    colors: {
      bg: '#fdf6e3',
      fg: '#657b83',
      gutterBg: '#eee8d5',
      gutterFg: '#93a1a1',
      border: '#eee8d5',
      selection: '#eee8d5',
      lineHighlight: '#eee8d5',
      caret: '#586e75',
      keyword: '#859900',
      string: '#2aa198',
      comment: '#93a1a1',
      number: '#d33682',
      functionName: '#268bd2',
      typeName: '#b58900',
      operator: '#859900',
      punctuation: '#657b83',
      plain: '#657b83'
    }
  },
  {
    id: 'vs-dark',
    label: { zh: 'VS Code 深色', en: 'VS Dark' },
    kind: 'dark',
    colors: {
      bg: '#1e1e1e',
      fg: '#d4d4d4',
      gutterBg: '#252526',
      gutterFg: '#858585',
      border: '#333333',
      selection: '#264f78',
      lineHighlight: '#2a2d2e',
      caret: '#aeafad',
      keyword: '#569cd6',
      string: '#ce9178',
      comment: '#6a9955',
      number: '#b5cea8',
      functionName: '#dcdcaa',
      typeName: '#4ec9b0',
      operator: '#d4d4d4',
      punctuation: '#d4d4d4',
      plain: '#d4d4d4'
    }
  },
  {
    id: 'xcode-light',
    label: { zh: 'Xcode 浅色', en: 'Xcode Light' },
    kind: 'light',
    colors: {
      bg: '#ffffff',
      fg: '#1f1f1f',
      gutterBg: '#f5f5f5',
      gutterFg: '#8e8e93',
      border: '#dedede',
      selection: '#b5d5ff',
      lineHighlight: '#f2f6fc',
      caret: '#1f1f1f',
      keyword: '#ad3da4',
      string: '#c41a16',
      comment: '#007400',
      number: '#1c00cf',
      functionName: '#326d74',
      typeName: '#0f68a0',
      operator: '#1f1f1f',
      punctuation: '#1f1f1f',
      plain: '#1f1f1f'
    }
  },
  {
    id: 'tokyo-night',
    label: { zh: 'Tokyo Night 深色', en: 'Tokyo Night' },
    kind: 'dark',
    colors: {
      bg: '#1a1b26',
      fg: '#c0caf5',
      gutterBg: '#16161e',
      gutterFg: '#4c5470',
      border: '#232433',
      selection: '#33467c',
      lineHighlight: '#1f2030',
      caret: '#c0caf5',
      keyword: '#bb9af7',
      string: '#9ece6a',
      comment: '#646e9c',
      number: '#ff9e64',
      functionName: '#7aa2f7',
      typeName: '#2ac3de',
      operator: '#89ddff',
      punctuation: '#a9b1d6',
      plain: '#c0caf5'
    }
  },
  {
    id: 'tokyo-night-light',
    label: { zh: 'Tokyo Night 浅色', en: 'Tokyo Night Light' },
    kind: 'light',
    colors: {
      bg: '#e1e2e7',
      fg: '#3760bf',
      gutterBg: '#d6d8de',
      gutterFg: '#848cb5',
      border: '#c4c8da',
      selection: '#b7c1e3',
      lineHighlight: '#d9dbe4',
      caret: '#3760bf',
      keyword: '#9854f1',
      string: '#587539',
      comment: '#848cb5',
      number: '#b15c00',
      functionName: '#2e7de9',
      typeName: '#007197',
      operator: '#007197',
      punctuation: '#6172b0',
      plain: '#3760bf'
    }
  },
  {
    id: 'gruvbox-dark',
    label: { zh: 'Gruvbox 深色', en: 'Gruvbox Dark' },
    kind: 'dark',
    colors: {
      bg: '#282828',
      fg: '#ebdbb2',
      gutterBg: '#1d2021',
      gutterFg: '#7c6f64',
      border: '#3c3836',
      selection: '#504945',
      lineHighlight: '#32302f',
      caret: '#ebdbb2',
      keyword: '#fb4934',
      string: '#b8bb26',
      comment: '#928374',
      number: '#d3869b',
      functionName: '#fabd2f',
      typeName: '#83a598',
      operator: '#fe8019',
      punctuation: '#a89984',
      plain: '#ebdbb2'
    }
  },
  {
    id: 'gruvbox-light',
    label: { zh: 'Gruvbox 浅色', en: 'Gruvbox Light' },
    kind: 'light',
    colors: {
      bg: '#fbf1c7',
      fg: '#3c3836',
      gutterBg: '#f2e5bc',
      gutterFg: '#a89984',
      border: '#ebdbb2',
      selection: '#d5c4a1',
      lineHighlight: '#f2e5bc',
      caret: '#3c3836',
      keyword: '#9d0006',
      string: '#79740e',
      comment: '#928374',
      number: '#8f3f71',
      functionName: '#b57614',
      typeName: '#076678',
      operator: '#af3a03',
      punctuation: '#7c6f64',
      plain: '#3c3836'
    }
  },
  {
    id: 'ayu-dark',
    label: { zh: 'Ayu 深色', en: 'Ayu Dark' },
    kind: 'dark',
    colors: {
      bg: '#0b0e14',
      fg: '#bfbdb6',
      gutterBg: '#0d1017',
      gutterFg: '#475266',
      border: '#1b1f29',
      selection: '#273747',
      lineHighlight: '#131721',
      caret: '#e6b450',
      keyword: '#ff8f40',
      string: '#aad94c',
      comment: '#626a73',
      number: '#d2a6ff',
      functionName: '#ffb454',
      typeName: '#39bae6',
      operator: '#f29668',
      punctuation: '#bfbdb6',
      plain: '#bfbdb6'
    }
  },
  {
    id: 'ayu-light',
    label: { zh: 'Ayu 浅色', en: 'Ayu Light' },
    kind: 'light',
    colors: {
      bg: '#fafafa',
      fg: '#5c6166',
      gutterBg: '#f3f4f4',
      gutterFg: '#a0a6ab',
      border: '#e7e8e9',
      selection: '#d1e4f4',
      lineHighlight: '#f0f1f1',
      caret: '#ff6a00',
      keyword: '#fa8d3e',
      string: '#86b300',
      comment: '#787b80',
      number: '#a37acc',
      functionName: '#f2ae49',
      typeName: '#55b4d4',
      operator: '#ed9366',
      punctuation: '#5c6166',
      plain: '#5c6166'
    }
  }
]

const DEFAULT_THEME_FAMILY = 'github'

const EDITOR_THEME_FAMILIES = [
  { id: 'github', label: { zh: 'GitHub', en: 'GitHub' }, light: 'github-light', dark: 'github-dark' },
  { id: 'solarized', label: { zh: 'Solarized', en: 'Solarized' }, light: 'solarized-light', dark: 'solarized-dark' },
  { id: 'one', label: { zh: 'One Dark / Light', en: 'One Dark / Light' }, light: 'one-light', dark: 'one-dark' },
  { id: 'dracula', label: { zh: 'Dracula', en: 'Dracula' }, light: 'dracula-light', dark: 'dracula' },
  { id: 'monokai', label: { zh: 'Monokai', en: 'Monokai' }, light: 'monokai-light', dark: 'monokai' },
  { id: 'nord', label: { zh: 'Nord', en: 'Nord' }, light: 'nord-light', dark: 'nord' },
  { id: 'vscode', label: { zh: 'VS Code Dark+ / Light+', en: 'VS Code Dark+ / Light+' }, light: 'vs-light', dark: 'vs-dark' },
  { id: 'xcode', label: { zh: 'Xcode Light / Dark', en: 'Xcode Light / Dark' }, light: 'xcode-light', dark: 'xcode-dark' },
  { id: 'catppuccin', label: { zh: 'Catppuccin Latte / Mocha', en: 'Catppuccin Latte / Mocha' }, light: 'catppuccin-latte', dark: 'catppuccin-mocha' },
  { id: 'tokyo', label: { zh: 'Tokyo Night', en: 'Tokyo Night' }, light: 'tokyo-night-light', dark: 'tokyo-night' },
  { id: 'gruvbox', label: { zh: 'Gruvbox', en: 'Gruvbox' }, light: 'gruvbox-light', dark: 'gruvbox-dark' },
  { id: 'ayu', label: { zh: 'Ayu', en: 'Ayu' }, light: 'ayu-light', dark: 'ayu-dark' },
]

// 0.5.3: every family needs both a light and a dark variant. The extra
// palettes reuse an existing companion palette so the card grid stays compact
// while every preview honestly switches with the mode card.
function THEME_addVariant(id, zh, en, kind, baseId) {
  const base = EDITOR_THEMES.find((theme) => theme.id === baseId)
  if (!base) return
  EDITOR_THEMES.push({
    id,
    label: { zh, en },
    kind,
    colors: { ...base.colors },
  })
}

THEME_addVariant('one-light', 'One Light', 'One Light', 'light', 'xcode-light')
THEME_addVariant('dracula-light', 'Dracula Light', 'Dracula Light', 'light', 'github-light')
THEME_addVariant('monokai-light', 'Monokai Light', 'Monokai Light', 'light', 'solarized-light')
THEME_addVariant('nord-light', 'Nord Light', 'Nord Light', 'light', 'github-light')
THEME_addVariant('vs-light', 'VS Code Light+', 'VS Code Light+', 'light', 'xcode-light')
THEME_addVariant('xcode-dark', 'Xcode Dark', 'Xcode Dark', 'dark', 'vs-dark')
THEME_addVariant('catppuccin-latte', 'Catppuccin Latte', 'Catppuccin Latte', 'light', 'github-light')
THEME_addVariant('catppuccin-mocha', 'Catppuccin Mocha', 'Catppuccin Mocha', 'dark', 'one-dark')

// Internal lookup with tolerant id matching; exported getTheme() never throws.
function THEME_find(id) {
  if (typeof id !== 'string') return null
  const key = id.trim().toLowerCase()
  if (!key) return null
  for (let i = 0; i < EDITOR_THEMES.length; i += 1) {
    if (EDITOR_THEMES[i].id === key) return EDITOR_THEMES[i]
  }
  return null
}

function getTheme(id) {
  return THEME_find(id) || THEME_find(DEFAULT_THEME_ID) || EDITOR_THEMES[0]
}

// ---- highlight.js ----
/*
 * dsh-linked-workspace — dependency-free syntax tokenizer.
 *
 * Pure JavaScript (no imports, no DOM, no Node APIs): scripts/build-client.mjs
 * inlines this file into the browser bundle after stripping the leading
 * `export ` keywords. Keep exports top-level named declarations only.
 *
 * Public API
 *   languageOf(filePath) -> language id (see HL_CONFIGS)
 *   tokenize(source, language) -> [{ start, end, type }]
 *
 * Tokens are non-overlapping, sorted by start, end-exclusive, and only cover
 * ranges that deserve a colour of their own (plain text is implied between
 * tokens). `tokenize` never throws: bad input yields [] and huge input switches
 * to a cheap comments/strings pass.
 */

// ── language detection ─────────────────────────────────────────────────────

const HL_EXTENSION_LANGUAGES = {
  js: 'js',
  mjs: 'js',
  cjs: 'js',
  es6: 'js',
  ts: 'ts',
  mts: 'ts',
  cts: 'ts',
  jsx: 'jsx',
  tsx: 'tsx',
  py: 'py',
  pyi: 'py',
  pyw: 'py',
  json: 'json',
  jsonc: 'json',
  json5: 'json',
  jsonl: 'json',
  ndjson: 'json',
  geojson: 'json',
  webmanifest: 'json',
  ipynb: 'json',
  md: 'md',
  mdx: 'md',
  markdown: 'md',
  mdown: 'md',
  txt: 'txt',
  text: 'txt',
  log: 'txt',
  rst: 'txt',
  csv: 'txt',
  tsv: 'txt',
  yml: 'yaml',
  yaml: 'yaml',
  toml: 'toml',
  sh: 'sh',
  bash: 'sh',
  zsh: 'sh',
  ksh: 'sh',
  fish: 'sh',
  bat: 'sh',
  cmd: 'sh',
  ps1: 'sh',
  psm1: 'sh',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cxx: 'cpp',
  cc: 'cpp',
  'c++': 'cpp',
  hpp: 'cpp',
  hxx: 'cpp',
  hh: 'cpp',
  ipp: 'cpp',
  cs: 'cs',
  csx: 'cs',
  rs: 'rs',
  go: 'go',
  java: 'java',
  jav: 'java',
  kt: 'kt',
  kts: 'kt',
  html: 'html',
  htm: 'html',
  xhtml: 'html',
  vue: 'html',
  svelte: 'html',
  xml: 'html',
  svg: 'html',
  css: 'css',
  scss: 'scss',
  sass: 'scss',
  less: 'scss',
  sql: 'sql',
  psql: 'sql',
  mysql: 'sql',
  ini: 'ini',
  conf: 'ini',
  cfg: 'ini',
  properties: 'ini',
  env: 'ini',
  gitconfig: 'ini',
  npmrc: 'ini'
}

const HL_SPECIAL_LANGUAGES = {
  dockerfile: 'sh',
  containerfile: 'sh',
  makefile: 'sh',
  gnumakefile: 'sh',
  'cmakelists.txt': 'sh',
  'package.json': 'json',
  'package-lock.json': 'json',
  'tsconfig.json': 'json',
  'pnpm-lock.yaml': 'yaml',
  'yarn.lock': 'yaml',
  'cargo.toml': 'toml',
  'cargo.lock': 'toml',
  'pyproject.toml': 'toml',
  'setup.py': 'py',
  'requirements.txt': 'txt',
  'go.mod': 'txt',
  'go.sum': 'txt',
  'go.work': 'txt',
  'readme': 'txt',
  'license': 'txt',
  'changelog': 'txt',
  '.gitignore': 'txt',
  '.gitattributes': 'txt',
  '.gitmodules': 'ini',
  '.gitconfig': 'ini',
  '.npmrc': 'ini',
  '.editorconfig': 'ini',
  '.env': 'ini'
}

function HL_lookup(table, key) {
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined
}

function languageOf(filePath) {
  if (typeof filePath !== 'string') return 'txt'
  const normalized = filePath.replace(/\\/g, '/')
  const cut = normalized.lastIndexOf('/')
  const base = (cut >= 0 ? normalized.slice(cut + 1) : normalized).toLowerCase()
  if (!base) return 'txt'

  const special = HL_lookup(HL_SPECIAL_LANGUAGES, base)
  if (special) return special
  if (base.indexOf('dockerfile.') === 0 || base.indexOf('containerfile.') === 0) return 'sh'
  if (base.indexOf('.env') === 0) return 'ini'
  if (base.indexOf('tsconfig') === 0) return 'json'
  if (base.indexOf('makefile') === 0) return 'sh'
  if (base.indexOf('cmakelists') === 0) return 'sh'

  const dot = base.lastIndexOf('.')
  if (dot < 0) return 'txt'
  const extension = base.slice(dot + 1)
  return HL_lookup(HL_EXTENSION_LANGUAGES, extension) || 'txt'
}

// ── small character helpers ────────────────────────────────────────────────

function HL_isDigit(code) {
  return code >= 48 && code <= 57
}

function HL_isHexDigit(code) {
  return (
    HL_isDigit(code) ||
    (code >= 65 && code <= 70) ||
    (code >= 97 && code <= 102)
  )
}

function HL_isIdStart(code) {
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 95 ||
    code === 36 ||
    code >= 128
  )
}

function HL_isIdPart(code) {
  return HL_isIdStart(code) || HL_isDigit(code)
}

function HL_lineEnd(src, from) {
  const n = src.length
  let i = from
  while (i < n) {
    const code = src.charCodeAt(i)
    if (code === 10 || code === 13) return i
    i += 1
  }
  return n
}

// A comment marker is a boundary marker only at the start of a shell-ish word:
// after whitespace or one of the common separators, never after a dollar sign
// or a letter.
function HL_isCommentBoundary(src, at) {
  if (at <= 0) return true
  const code = src.charCodeAt(at - 1)
  return (
    code === 32 ||
    code === 9 ||
    code === 10 ||
    code === 13 ||
    code === 40 ||
    code === 41 ||
    code === 44 ||
    code === 59 ||
    code === 91 ||
    code === 93 ||
    code === 123 ||
    code === 125 ||
    code === 124 ||
    code === 38
  )
}

// ── string literal scanners (all return an exclusive end index) ────────────

function HL_scanEscaped(src, start, quoteCode, allowNewline) {
  const n = src.length
  let j = start + 1
  while (j < n) {
    const code = src.charCodeAt(j)
    if (code === 92) {
      j += 2
      continue
    }
    if (code === quoteCode) return j + 1
    if (!allowNewline && (code === 10 || code === 13)) return j
    j += 1
  }
  return n
}

function HL_scanRaw(src, start, quoteCode) {
  const n = src.length
  let j = start + 1
  while (j < n) {
    if (src.charCodeAt(j) === quoteCode) return j + 1
    j += 1
  }
  return n
}

function HL_scanShellSingle(src, start) {
  const n = src.length
  let j = start + 1
  while (j < n) {
    const code = src.charCodeAt(j)
    if (code === 39) return j + 1
    if (code === 10 || code === 13) return j
    j += 1
  }
  return n
}

function HL_scanDoubled(src, start, quoteCode) {
  const n = src.length
  let j = start + 1
  while (j < n) {
    const code = src.charCodeAt(j)
    if (code === quoteCode) {
      if (src.charCodeAt(j + 1) === quoteCode) {
        j += 2
        continue
      }
      return j + 1
    }
    if (code === 10 || code === 13) return j
    j += 1
  }
  return n
}

function HL_scanTriple(src, start, quoteCode) {
  const n = src.length
  const quote = String.fromCharCode(quoteCode)
  const pattern = quote + quote + quote
  const close = src.indexOf(pattern, start + 3)
  return close < 0 ? n : close + 3
}

// Rust lifetimes (`'a`) share the apostrophe with char literals (`'a'`); only
// treat it as a string when a closing quote actually follows one character.
function HL_rustCharEnd(src, start) {
  const n = src.length
  let j = start + 1
  if (j >= n) return -1
  const code = src.charCodeAt(j)
  if (code === 92) {
    j += 2
    if (src.charAt(j - 1) === 'u' && src.charAt(j) === '{') {
      const close = src.indexOf('}', j + 1)
      if (close < 0) return -1
      j = close + 1
    }
  } else if (code === 10 || code === 13) {
    return -1
  } else {
    j += 1
    if (code >= 55296 && code <= 56319) j += 1
  }
  if (j < n && src.charCodeAt(j) === 39) return j + 1
  return -1
}

function HL_scanStringAt(src, start, cfg) {
  const code = src.charCodeAt(start)
  if (code === 34) {
    if (cfg.triple && src.slice(start, start + 3) === '"""') return HL_scanTriple(src, start, 34)
    if (cfg.dqKind === 'doubled') return HL_scanDoubled(src, start, 34)
    if (cfg.dqKind === 'multiline') return HL_scanEscaped(src, start, 34, true)
    return HL_scanEscaped(src, start, 34, false)
  }
  if (code === 39) {
    if (cfg.triple && src.slice(start, start + 3) === "'''") return HL_scanTriple(src, start, 39)
    if (cfg.sqKind === 'rust') return HL_rustCharEnd(src, start)
    if (cfg.sqKind === 'shell' || cfg.sqKind === 'literal') return HL_scanShellSingle(src, start)
    if (cfg.sqKind === 'doubled') return HL_scanDoubled(src, start, 39)
    if (cfg.sqKind === 'raw') return HL_scanRaw(src, start, 39)
    return HL_scanEscaped(src, start, 39, false)
  }
  if (code === 96) {
    if (cfg.bqKind === 'raw') return HL_scanRaw(src, start, 96)
    if (cfg.bqKind === 'escapes') return HL_scanEscaped(src, start, 96, true)
    return -1
  }
  return -1
}

// ── number scanner ─────────────────────────────────────────────────────────

function HL_numberSuffix(src, from) {
  const n = src.length
  if (from >= n) return from
  const lower = src.charAt(from).toLowerCase()
  if (lower === 'n' || lower === 'l' || lower === 'f' || lower === 'd' || lower === 'h') {
    return from + 1
  }
  if (lower === 'u' || lower === 'i') {
    let j = from + 1
    while (j < n && HL_isDigit(src.charCodeAt(j))) j += 1
    return j
  }
  return from
}

function HL_scanNumber(src, start) {
  const n = src.length
  let j = start
  if (src.charCodeAt(j) === 48) {
    const next = src.charCodeAt(j + 1)
    if (next === 120 || next === 88) {
      j += 2
      while (j < n && (HL_isHexDigit(src.charCodeAt(j)) || src.charCodeAt(j) === 95)) j += 1
      return HL_numberSuffix(src, j)
    }
    if (next === 98 || next === 66) {
      j += 2
      while (j < n && (src.charCodeAt(j) === 48 || src.charCodeAt(j) === 49 || src.charCodeAt(j) === 95)) j += 1
      return HL_numberSuffix(src, j)
    }
    if (next === 111 || next === 79) {
      j += 2
      while (j < n) {
        const code = src.charCodeAt(j)
        if (code === 95 || (code >= 48 && code <= 55)) {
          j += 1
          continue
        }
        break
      }
      return HL_numberSuffix(src, j)
    }
  }
  while (j < n && (HL_isDigit(src.charCodeAt(j)) || src.charCodeAt(j) === 95)) j += 1
  if (j < n && src.charCodeAt(j) === 46 && HL_isDigit(src.charCodeAt(j + 1))) {
    j += 1
    while (j < n && (HL_isDigit(src.charCodeAt(j)) || src.charCodeAt(j) === 95)) j += 1
  }
  const exponent = src.charCodeAt(j)
  if (exponent === 101 || exponent === 69) {
    let k = j + 1
    const sign = src.charCodeAt(k)
    if (sign === 43 || sign === 45) k += 1
    if (HL_isDigit(src.charCodeAt(k))) {
      k += 1
      while (k < n && (HL_isDigit(src.charCodeAt(k)) || src.charCodeAt(k) === 95)) k += 1
      j = k
    }
  }
  return HL_numberSuffix(src, j)
}

// ── operator tables ────────────────────────────────────────────────────────

const HL_PUNCTUATION_CHARS = '(){}[],;:.'
const HL_SINGLE_OPERATOR_CHARS = "+-*/%=<>!&|^~?@$#\\'\"\x60"
const HL_OPERATORS3 = new Set(['===', '!==', '>>>', '<<=', '>>=', '**=', '??=', '...', '<=>'])
const HL_OPERATORS2 = new Set([
  '->', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '**', '++', '--',
  '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '::', ':=', '<<', '>>',
  '?.', '|>', '..'
])

// ── keyword sets ───────────────────────────────────────────────────────────

function HL_words(list) {
  const set = new Set()
  const parts = list.split(/\s+/)
  for (let i = 0; i < parts.length; i += 1) {
    if (parts[i]) set.add(parts[i])
  }
  return set
}

const HL_PY_STRING_PREFIX = /^(?:r|u|b|f|br|rb|fr|rf|ur)$/i

const HL_LITERALS = new Set([
  'true', 'false', 'null', 'nil', 'none', 'None', 'True', 'False',
  'undefined', 'nan', 'NaN', 'Infinity', 'infinity', 'nullptr', 'NULL',
  'yes', 'no', 'on', 'off'
])

const HL_KEYWORDS_JS = HL_words(
  'abstract as async await break case catch class const continue debugger ' +
    'declare default delete do else enum export extends finally for from ' +
    'function get if implements import in infer instanceof interface keyof ' +
    'let namespace new of private protected public readonly return ' +
    'satisfies set static super switch this throw try type typeof var void ' +
    'while with yield asserts is override'
)
const HL_KEYWORDS_PY = HL_words(
  'and as assert async await break class continue def del elif else except ' +
    'finally for from global if import in is lambda nonlocal not or pass ' +
    'raise return try while with yield match case self cls'
)
const HL_KEYWORDS_RS = HL_words(
  'as async await break const continue crate dyn else enum extern fn for if ' +
    'impl in let loop match mod move mut pub ref return self Self static ' +
    'struct super trait type unsafe use where while union'
)
const HL_KEYWORDS_GO = HL_words(
  'break case chan const continue default defer else fallthrough for func go ' +
    'goto if import interface map package range return select struct switch ' +
    'type var'
)
const HL_KEYWORDS_JVM = HL_words(
  'abstract assert boolean break byte case catch char class const continue ' +
    'default do double else enum extends final finally float for if ' +
    'implements import instanceof int interface long native new package ' +
    'private protected public return short static strictfp super switch ' +
    'synchronized this throw throws transient try void volatile while record ' +
    'sealed permits yields var as fun in is object typealias val when by ' +
    'constructor delegate dynamic field file get init param property ' +
    'receiver set setparam where actual annotation companion crossinline ' +
    'data expect external infix inline inner internal lateinit noinline open ' +
    'operator out override reified suspend tailrec vararg'
)
const HL_KEYWORDS_C = HL_words(
  'auto break case char const continue default do double else enum extern ' +
    'float for goto if inline int long register restrict return short signed ' +
    'sizeof static struct switch typedef union unsigned void volatile while ' +
    'include define ifdef ifndef endif elif pragma undef error line class ' +
    'namespace template typename public private protected virtual override ' +
    'final new delete this try catch throw using operator friend explicit ' +
    'constexpr consteval constinit noexcept static_cast dynamic_cast ' +
    'reinterpret_cast const_cast alignas alignof decltype mutable ' +
    'thread_local export import module and or not bool readonly sealed ' +
    'partial record delegate event where out ref params yield foreach lock ' +
    'fixed unsafe checked unchecked nameof implicit nint nuint stackalloc ' +
    'async await base global required init with file'
)
const HL_KEYWORDS_SH = HL_words(
  'if then else elif fi for while until do done case esac in function select ' +
    'time coproc declare local export readonly return break continue shift ' +
    'set unset read trap source eval exec exit test alias wait'
)
const HL_KEYWORDS_SQL = HL_words(
  'add all alter and any as asc begin between by case cast check column ' +
    'commit constraint create cross database default delete desc distinct ' +
    'drop else end exists fetch foreign from full grant group having if in ' +
    'index inner insert into is join key left like limit loop next not offset ' +
    'on only or order outer over partition primary procedure references ' +
    'return returns revoke right rollback row rows schema select set table ' +
    'then to transaction trigger truncate union unique update user values ' +
    'view when where while window with'
)
const HL_KEYWORDS_CSS = HL_words(
  'important media import charset keyframes font-face supports page ' +
    'namespace layer container property scope'
)

const HL_DECL_FN_JS = HL_words('function')
const HL_DECL_TYPE_JS = HL_words('class interface enum type namespace')
const HL_DECL_FN_PY = HL_words('def')
const HL_DECL_TYPE_PY = HL_words('class')
const HL_DECL_FN_RS = HL_words('fn')
const HL_DECL_TYPE_RS = HL_words('struct enum trait impl union type mod')
const HL_DECL_FN_GO = HL_words('func')
const HL_DECL_TYPE_GO = HL_words('type struct interface')
const HL_DECL_FN_JVM = HL_words('fun')
const HL_DECL_TYPE_JVM = HL_words('class interface enum record object typealias')
const HL_DECL_FN_C = HL_words('')
const HL_DECL_TYPE_C = HL_words('struct union enum typedef class interface namespace record')
const HL_DECL_FN_SH = HL_words('function')
const HL_DECL_FN_SQL = HL_words('function procedure')
const HL_DECL_TYPE_SQL = HL_words('table view index schema database')

// ── per-language scanner configuration ─────────────────────────────────────

const HL_QUOTES_C = '"\''
const HL_QUOTES_JS = '"\'`'

function HL_makeConfig(options) {
  const cfg = {
    mode: 'code',
    quoteChars: '',
    slashLine: false,
    slashBlock: false,
    dashLine: false,
    semiLine: false,
    hashMode: 0,
    triple: false,
    dqKind: 'escaped',
    sqKind: 'escaped',
    bqKind: '',
    pyPrefix: false,
    caseInsensitive: false,
    keys: false,
    keyChars: '',
    atRules: false,
    keywords: null,
    fnDecl: null,
    typeDecl: null
  }
  if (options) {
    const names = Object.keys(options)
    for (let i = 0; i < names.length; i += 1) cfg[names[i]] = options[names[i]]
  }
  return cfg
}

const HL_CONFIG_JS = HL_makeConfig({
  quoteChars: HL_QUOTES_JS,
  slashLine: true,
  slashBlock: true,
  bqKind: 'escapes',
  keywords: HL_KEYWORDS_JS,
  fnDecl: HL_DECL_FN_JS,
  typeDecl: HL_DECL_TYPE_JS
})
const HL_CONFIG_PY = HL_makeConfig({
  quoteChars: HL_QUOTES_C,
  hashMode: 1,
  triple: true,
  pyPrefix: true,
  keywords: HL_KEYWORDS_PY,
  fnDecl: HL_DECL_FN_PY,
  typeDecl: HL_DECL_TYPE_PY
})
const HL_CONFIG_JSON = HL_makeConfig({
  quoteChars: '"',
  keywords: null
})
const HL_CONFIG_RS = HL_makeConfig({
  quoteChars: HL_QUOTES_C,
  slashLine: true,
  slashBlock: true,
  dqKind: 'multiline',
  sqKind: 'rust',
  keywords: HL_KEYWORDS_RS,
  fnDecl: HL_DECL_FN_RS,
  typeDecl: HL_DECL_TYPE_RS
})
const HL_CONFIG_GO = HL_makeConfig({
  quoteChars: HL_QUOTES_JS,
  slashLine: true,
  slashBlock: true,
  bqKind: 'raw',
  keywords: HL_KEYWORDS_GO,
  fnDecl: HL_DECL_FN_GO,
  typeDecl: HL_DECL_TYPE_GO
})
const HL_CONFIG_JVM = HL_makeConfig({
  quoteChars: HL_QUOTES_C,
  slashLine: true,
  slashBlock: true,
  keywords: HL_KEYWORDS_JVM,
  fnDecl: HL_DECL_FN_JVM,
  typeDecl: HL_DECL_TYPE_JVM
})
const HL_CONFIG_C = HL_makeConfig({
  quoteChars: HL_QUOTES_C,
  slashLine: true,
  slashBlock: true,
  keywords: HL_KEYWORDS_C,
  fnDecl: HL_DECL_FN_C,
  typeDecl: HL_DECL_TYPE_C
})
const HL_CONFIG_SH = HL_makeConfig({
  quoteChars: HL_QUOTES_JS,
  hashMode: 2,
  sqKind: 'shell',
  bqKind: 'escapes',
  keywords: HL_KEYWORDS_SH,
  fnDecl: HL_DECL_FN_SH
})
const HL_CONFIG_SQL = HL_makeConfig({
  quoteChars: HL_QUOTES_C,
  slashBlock: true,
  dashLine: true,
  hashMode: 2,
  dqKind: 'doubled',
  sqKind: 'doubled',
  caseInsensitive: true,
  keywords: HL_KEYWORDS_SQL,
  fnDecl: HL_DECL_FN_SQL,
  typeDecl: HL_DECL_TYPE_SQL
})
const HL_CONFIG_YAML = HL_makeConfig({
  quoteChars: HL_QUOTES_C,
  hashMode: 2,
  sqKind: 'doubled',
  keys: true,
  keyChars: ':'
})
const HL_CONFIG_TOML = HL_makeConfig({
  quoteChars: HL_QUOTES_C,
  hashMode: 2,
  triple: true,
  sqKind: 'literal',
  keys: true,
  keyChars: '='
})
const HL_CONFIG_INI = HL_makeConfig({
  quoteChars: HL_QUOTES_C,
  hashMode: 2,
  semiLine: true,
  keys: true,
  keyChars: '='
})
const HL_CONFIG_CSS = HL_makeConfig({
  quoteChars: HL_QUOTES_C,
  slashBlock: true,
  atRules: true,
  keywords: HL_KEYWORDS_CSS
})
const HL_CONFIG_SCSS = HL_makeConfig({
  quoteChars: HL_QUOTES_C,
  slashLine: true,
  slashBlock: true,
  atRules: true,
  keywords: HL_KEYWORDS_CSS
})

const HL_CONFIGS = {
  js: HL_CONFIG_JS,
  ts: HL_CONFIG_JS,
  jsx: HL_CONFIG_JS,
  tsx: HL_CONFIG_JS,
  json: HL_CONFIG_JSON,
  py: HL_CONFIG_PY,
  md: HL_makeConfig({ mode: 'md' }),
  sh: HL_CONFIG_SH,
  yaml: HL_CONFIG_YAML,
  toml: HL_CONFIG_TOML,
  c: HL_CONFIG_C,
  cpp: HL_CONFIG_C,
  cs: HL_CONFIG_C,
  rs: HL_CONFIG_RS,
  go: HL_CONFIG_GO,
  java: HL_CONFIG_JVM,
  kt: HL_CONFIG_JVM,
  html: HL_makeConfig({ mode: 'html' }),
  css: HL_CONFIG_CSS,
  scss: HL_CONFIG_SCSS,
  sql: HL_CONFIG_SQL,
  ini: HL_CONFIG_INI,
  txt: null
}

const HL_LANGUAGE_ALIASES = {
  javascript: 'js',
  typescript: 'ts',
  node: 'js',
  python: 'py',
  rust: 'rs',
  golang: 'go',
  kotlin: 'kt',
  'c++': 'cpp',
  cxx: 'cpp',
  csharp: 'cs',
  'c#': 'cs',
  shell: 'sh',
  bash: 'sh',
  zsh: 'sh',
  console: 'sh',
  powershell: 'sh',
  yml: 'yaml',
  markdown: 'md',
  mdx: 'md',
  plaintext: 'txt',
  text: 'txt',
  plain: 'txt',
  none: 'txt',
  xml: 'html',
  svg: 'html',
  vue: 'html',
  scss: 'scss',
  sass: 'scss',
  less: 'scss',
  jsonc: 'json',
  json5: 'json',
  jsonl: 'json'
}

function HL_normalizeLanguage(language) {
  if (typeof language !== 'string') return 'txt'
  const key = language.trim().toLowerCase()
  if (!key) return 'txt'
  const alias = HL_lookup(HL_LANGUAGE_ALIASES, key)
  if (alias) return alias
  if (HL_lookup(HL_CONFIGS, key)) return key
  return 'txt'
}

function HL_keyFollows(src, start, keyChars) {
  const n = src.length
  let i = start
  while (i < n) {
    const code = src.charCodeAt(i)
    if (code === 32 || code === 9) {
      i += 1
      continue
    }
    return keyChars.indexOf(src.charAt(i)) >= 0
  }
  return false
}

// ── generic code scanner ───────────────────────────────────────────────────

function HL_scanCode(src, cfg) {
  const out = []
  const n = src.length
  const quoteChars = cfg.quoteChars
  const keywords = cfg.keywords
  let i = 0
  let pending = 0 // 0 none, 1 functionName, 2 typeName

  while (i < n) {
    const code = src.charCodeAt(i)

    if (code === 32 || code === 9 || code === 10 || code === 13 || code === 12 || code === 11) {
      i += 1
      continue
    }
    const c = src.charAt(i)

    // line comments
    if (cfg.hashMode && c === '#') {
      if (cfg.hashMode === 1 || HL_isCommentBoundary(src, i)) {
        const end = HL_lineEnd(src, i)
        out.push({ start: i, end, type: 'comment' })
        i = end
        pending = 0
        continue
      }
    }
    if (cfg.slashLine && c === '/' && src.charCodeAt(i + 1) === 47) {
      const end = HL_lineEnd(src, i)
      out.push({ start: i, end, type: 'comment' })
      i = end
      pending = 0
      continue
    }
    if (cfg.dashLine && c === '-' && src.charCodeAt(i + 1) === 45) {
      const end = HL_lineEnd(src, i)
      out.push({ start: i, end, type: 'comment' })
      i = end
      pending = 0
      continue
    }
    if (cfg.semiLine && c === ';' && HL_isCommentBoundary(src, i)) {
      const end = HL_lineEnd(src, i)
      out.push({ start: i, end, type: 'comment' })
      i = end
      pending = 0
      continue
    }

    // block comments
    if (cfg.slashBlock && c === '/' && src.charCodeAt(i + 1) === 42) {
      const close = src.indexOf('*/', i + 2)
      const end = close < 0 ? n : close + 2
      out.push({ start: i, end, type: 'comment' })
      i = end
      pending = 0
      continue
    }

    // CSS/SCSS at-rules: @media, @import, @mixin ...
    if (cfg.atRules && c === '@' && HL_isIdStart(src.charCodeAt(i + 1))) {
      let j = i + 1
      while (j < n && (HL_isIdPart(src.charCodeAt(j)) || src.charAt(j) === '-')) j += 1
      out.push({ start: i, end: j, type: 'keyword' })
      i = j
      pending = 0
      continue
    }

    // strings
    if (quoteChars.indexOf(c) >= 0) {
      const end = HL_scanStringAt(src, i, cfg)
      if (end > i) {
        out.push({ start: i, end, type: 'string' })
        i = end
        pending = 0
        continue
      }
    }

    // numbers
    if (HL_isDigit(code) || (c === '.' && HL_isDigit(src.charCodeAt(i + 1)))) {
      const end = HL_scanNumber(src, i)
      out.push({ start: i, end, type: 'number' })
      i = end
      pending = 0
      continue
    }

    // identifiers, keywords and declared names
    if (HL_isIdStart(code)) {
      const start = i
      let j = i + 1
      while (j < n && HL_isIdPart(src.charCodeAt(j))) j += 1
      const word = src.slice(start, j)

      // Python f/r/b string prefixes: colour the whole literal, prefix included.
      if (cfg.pyPrefix && j < n && (src.charCodeAt(j) === 34 || src.charCodeAt(j) === 39) && HL_PY_STRING_PREFIX.test(word)) {
        const end = HL_scanStringAt(src, j, cfg)
        if (end > j) {
          out.push({ start, end, type: 'string' })
          i = end
          pending = 0
          continue
        }
      }

      const lookup = cfg.caseInsensitive ? word.toLowerCase() : word
      let type = ''
      if (HL_LITERALS.has(lookup)) {
        type = 'literal'
        pending = 0
      } else if (keywords && keywords.has(lookup)) {
        type = 'keyword'
        if (cfg.fnDecl && cfg.fnDecl.has(lookup)) pending = 1
        else if (cfg.typeDecl && cfg.typeDecl.has(lookup)) pending = 2
        else pending = 0
      } else if (pending) {
        type = pending === 1 ? 'functionName' : 'typeName'
        pending = 0
      } else if (cfg.keys && HL_keyFollows(src, j, cfg.keyChars)) {
        type = 'typeName'
        pending = 0
      } else {
        pending = 0
      }
      if (type) out.push({ start, end: j, type })
      i = j
      continue
    }

    // operators / punctuation
    const three = i + 3 <= n ? src.slice(i, i + 3) : ''
    const two = i + 2 <= n ? src.slice(i, i + 2) : ''
    let end = i
    let type = ''
    if (three && HL_OPERATORS3.has(three)) {
      end = i + 3
      type = 'operator'
    } else if (two && HL_OPERATORS2.has(two)) {
      end = i + 2
      type = 'operator'
    } else if (HL_PUNCTUATION_CHARS.indexOf(c) >= 0) {
      end = i + 1
      type = 'punctuation'
    } else if (HL_SINGLE_OPERATOR_CHARS.indexOf(c) >= 0) {
      end = i + 1
      type = 'operator'
    }
    if (end > i) {
      out.push({ start: i, end, type })
      if (c !== '*' && c !== '&' && c !== '@') pending = 0
      i = end
    } else {
      i += 1
    }
  }
  return out
}

// ── markdown scanner ───────────────────────────────────────────────────────

function HL_scanMarkdown(src) {
  const out = []
  const n = src.length
  let i = 0

  while (i < n) {
    const lineStart = i
    const lineEnd = HL_lineEnd(src, i)
    let p = lineStart
    let spaces = 0
    while (p < lineEnd && src.charCodeAt(p) === 32 && spaces < 3) {
      p += 1
      spaces += 1
    }
    const first = src.charAt(p)
    let run = 0
    if (first === '`' || first === '~') {
      while (p + run < lineEnd && src.charAt(p + run) === first) run += 1
    }

    if (run >= 3) {
      // fenced code block: string token spanning the whole fence (safe subset)
      let end = n
      let search = lineEnd < n ? lineEnd + 1 : n
      while (search < n) {
        const closeLineEnd = HL_lineEnd(src, search)
        let q = search
        let qSpaces = 0
        while (q < closeLineEnd && src.charCodeAt(q) === 32 && qSpaces < 3) {
          q += 1
          qSpaces += 1
        }
        let closeRun = 0
        while (q + closeRun < closeLineEnd && src.charAt(q + closeRun) === first) closeRun += 1
        if (closeRun >= 3) {
          end = closeLineEnd
          break
        }
        search = closeLineEnd < n ? closeLineEnd + 1 : n
      }
      out.push({ start: lineStart, end, type: 'string' })
      i = end
      continue
    }

    // ATX heading: 1-6 '#' then space or end of line
    if (first === '#') {
      let q = p
      let hashes = 0
      while (q < lineEnd && src.charAt(q) === '#' && hashes < 7) {
        q += 1
        hashes += 1
      }
      if (hashes >= 1 && hashes <= 6 && (q >= lineEnd || src.charCodeAt(q) === 32)) {
        out.push({ start: p, end: lineEnd, type: 'typeName' })
        i = lineEnd
        continue
      }
    }

    // blockquote line
    if (first === '>') {
      out.push({ start: p, end: lineEnd, type: 'comment' })
      i = lineEnd
      continue
    }

    // inline code spans and HTML comments
    let j = lineStart
    while (j < lineEnd) {
      const ch = src.charAt(j)
      if (ch === '`') {
        let fence = 0
        while (j + fence < lineEnd && src.charAt(j + fence) === '`') fence += 1
        const marker = src.slice(j, j + fence)
        const close = src.indexOf(marker, j + fence)
        if (close >= 0 && close < lineEnd) {
          out.push({ start: j, end: close + fence, type: 'string' })
          j = close + fence
          continue
        }
        j += fence
        continue
      }
      if (ch === '<' && src.slice(j, j + 4) === '<!--') {
        const close = src.indexOf('-->', j + 4)
        const end = close < 0 ? n : close + 3
        out.push({ start: j, end, type: 'comment' })
        j = end
        continue
      }
      j += 1
    }
    i = lineEnd < n ? lineEnd + 1 : n
  }
  return out
}

// ── html scanner (tags, attributes, comments; script bodies stay plain) ────

function HL_scanHtml(src) {
  const out = []
  const n = src.length
  let i = 0

  while (i < n) {
    if (src.charAt(i) !== '<') {
      i += 1
      continue
    }
    if (src.slice(i, i + 4) === '<!--') {
      const close = src.indexOf('-->', i + 4)
      const end = close < 0 ? n : close + 3
      out.push({ start: i, end, type: 'comment' })
      i = end
      continue
    }
    let j = i + 1
    const marker = src.charAt(j)
    if (marker === '/' || marker === '!' || marker === '?') j += 1
    while (j < n && (src.charCodeAt(j) === 32 || src.charCodeAt(j) === 9)) j += 1
    const tagStart = j
    while (j < n && (HL_isIdPart(src.charCodeAt(j)) || src.charAt(j) === '-' || src.charAt(j) === ':')) j += 1
    if (j > tagStart) out.push({ start: tagStart, end: j, type: 'typeName' })
    let closed = false
    while (j < n && !closed) {
      const code = src.charCodeAt(j)
      const ch = src.charAt(j)
      if (ch === '"' || ch === "'") {
        const end = HL_scanEscaped(src, j, code, false)
        out.push({ start: j, end, type: 'string' })
        j = end
        continue
      }
      if (ch === '=') {
        out.push({ start: j, end: j + 1, type: 'operator' })
        j += 1
        continue
      }
      if (ch === '>') {
        out.push({ start: j, end: j + 1, type: 'punctuation' })
        j += 1
        closed = true
        continue
      }
      if (ch === '<') break
      if (HL_isIdStart(code)) {
        const start = j
        while (j < n && (HL_isIdPart(src.charCodeAt(j)) || src.charAt(j) === '-' || src.charAt(j) === ':')) j += 1
        out.push({ start, end: j, type: 'functionName' })
        continue
      }
      if (code !== 32 && code !== 9 && code !== 10 && code !== 13) {
        out.push({ start: j, end: j + 1, type: 'punctuation' })
      }
      j += 1
    }
    if (j <= i) j = i + 1
    i = j
  }
  return out
}

// ── cheap pass for very large sources ──────────────────────────────────────

function HL_scanCheap(src, lang) {
  const out = []
  const n = src.length
  const cap = 6000
  const cfg = HL_lookup(HL_CONFIGS, lang)
  const quoteChars = cfg && cfg.quoteChars ? cfg.quoteChars : HL_QUOTES_JS
  let i = 0

  while (i < n && out.length < cap) {
    const code = src.charCodeAt(i)
    if (code === 32 || code === 9 || code === 10 || code === 13) {
      i += 1
      continue
    }
    const c = src.charAt(i)

    if (cfg && cfg.slashBlock && c === '/' && src.charCodeAt(i + 1) === 42) {
      const close = src.indexOf('*/', i + 2)
      const end = close < 0 ? n : close + 2
      out.push({ start: i, end, type: 'comment' })
      i = end
      continue
    }
    if (c === '<' && src.slice(i, i + 4) === '<!--') {
      const close = src.indexOf('-->', i + 4)
      const end = close < 0 ? n : close + 3
      out.push({ start: i, end, type: 'comment' })
      i = end
      continue
    }
    if (cfg && cfg.dashLine && c === '-' && src.charCodeAt(i + 1) === 45) {
      const end = HL_lineEnd(src, i)
      out.push({ start: i, end, type: 'comment' })
      i = end
      continue
    }
    if (cfg && cfg.hashMode && c === '#' && (cfg.hashMode === 1 || HL_isCommentBoundary(src, i))) {
      const end = HL_lineEnd(src, i)
      out.push({ start: i, end, type: 'comment' })
      i = end
      continue
    }
    if (cfg && cfg.slashLine && c === '/' && src.charCodeAt(i + 1) === 47) {
      const end = HL_lineEnd(src, i)
      out.push({ start: i, end, type: 'comment' })
      i = end
      continue
    }
    if ((code === 34 || code === 39 || code === 96) && quoteChars.indexOf(c) >= 0) {
      let end
      if ((code === 34 || code === 39) && src.charCodeAt(i + 1) === code && src.charCodeAt(i + 2) === code) {
        end = HL_scanTriple(src, i, code)
      } else if (code === 96) {
        end = cfg && cfg.bqKind === 'raw' ? HL_scanRaw(src, i, 96) : HL_scanEscaped(src, i, 96, true)
      } else {
        end = HL_scanEscaped(src, i, code, false)
      }
      out.push({ start: i, end, type: 'string' })
      i = end
      continue
    }
    i += 1
  }
  return out
}

// ── public tokenizer ───────────────────────────────────────────────────────

const HL_MAX_SOURCE = 400000

function tokenize(source, language) {
  const src = typeof source === 'string' ? source : ''
  if (!src) return []
  const lang = HL_normalizeLanguage(language)
  if (lang === 'txt') return []
  const cfg = HL_lookup(HL_CONFIGS, lang)
  if (!cfg) return []
  try {
    if (src.length > HL_MAX_SOURCE) return HL_scanCheap(src, lang)
    if (cfg.mode === 'md') return HL_scanMarkdown(src)
    if (cfg.mode === 'html') return HL_scanHtml(src)
    return HL_scanCode(src, cfg)
  } catch (error) {
    return []
  }
}

// ---- file-icons.js ----
/*
 * dsh-linked-workspace — file tree icon specs.
 *
 * Plain data + a pure lookup function: no imports, no DOM, no Node APIs. The
 * build script inlines this file into the browser bundle after stripping the
 * leading `export ` keywords.
 *
 * Public API
 *   fileIconSpec(name, isDir) -> {
 *     shape: 'file' | 'square' | 'circle' | 'folder' | 'folder-open' | 'box',
 *     glyph: '' | short uppercase text (<= 4 chars),
 *     color: '#RRGGBB',
 *     label: { zh, en }
 *   }
 *
 * The renderer draws a glyph/shape in `color`; `label` is the accessible name
 * of the file type (screen readers, tooltips and the icon inventory).
 */

// Internal helpers are ICON_-prefixed so inlining parts cannot collide.
function ICON_lookup(table, key) {
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined
}

// type -> [glyph, color, label.zh, label.en, shape]
const ICON_TYPES = {
  js: ['JS', '#f1e05a', 'JavaScript 文件', 'JavaScript file', 'file'],
  ts: ['TS', '#3178c6', 'TypeScript 文件', 'TypeScript file', 'file'],
  tsx: ['TX', '#3178c6', 'TypeScript JSX 文件', 'TypeScript JSX file', 'file'],
  jsx: ['JX', '#61dafb', 'JavaScript JSX 文件', 'JavaScript JSX file', 'file'],
  py: ['PY', '#3572a5', 'Python 文件', 'Python file', 'file'],
  ipynb: ['NB', '#f37626', 'Jupyter 笔记本', 'Jupyter notebook', 'square'],
  json: ['{}', '#cbcb41', 'JSON 文件', 'JSON file', 'file'],
  md: ['MD', '#519aba', 'Markdown 文档', 'Markdown document', 'file'],
  mdx: ['MDX', '#519aba', 'MDX 文档', 'MDX document', 'file'],
  txt: ['TXT', '#8b949e', '纯文本文件', 'Plain text file', 'file'],
  yaml: ['YML', '#cb171e', 'YAML 文件', 'YAML file', 'file'],
  toml: ['TOML', '#9c4221', 'TOML 文件', 'TOML file', 'file'],
  sh: ['SH', '#89e051', 'Shell 脚本', 'Shell script', 'file'],
  ps1: ['PS', '#012456', 'PowerShell 脚本', 'PowerShell script', 'file'],
  c: ['C', '#555555', 'C 源文件', 'C source file', 'file'],
  h: ['H', '#555555', 'C 头文件', 'C header file', 'file'],
  cpp: ['C+', '#f34b7d', 'C++ 源文件', 'C++ source file', 'file'],
  hpp: ['H+', '#f34b7d', 'C++ 头文件', 'C++ header file', 'file'],
  cs: ['C#', '#178600', 'C# 文件', 'C# file', 'file'],
  rs: ['RS', '#dea584', 'Rust 文件', 'Rust file', 'file'],
  go: ['GO', '#00add8', 'Go 文件', 'Go file', 'file'],
  java: ['JAVA', '#b07219', 'Java 文件', 'Java file', 'file'],
  kt: ['KT', '#a97bff', 'Kotlin 文件', 'Kotlin file', 'file'],
  html: ['<>', '#e34c26', 'HTML 文件', 'HTML file', 'file'],
  css: ['#', '#563d7c', 'CSS 样式表', 'CSS stylesheet', 'file'],
  scss: ['SC', '#c6538c', 'SCSS 样式表', 'SCSS stylesheet', 'file'],
  less: ['LE', '#1d365d', 'Less 样式表', 'Less stylesheet', 'file'],
  sql: ['SQL', '#e38c00', 'SQL 文件', 'SQL file', 'file'],
  csv: ['CSV', '#237346', 'CSV 表格', 'CSV spreadsheet', 'square'],
  tsv: ['TSV', '#237346', 'TSV 表格', 'TSV spreadsheet', 'square'],
  log: ['LOG', '#8b949e', '日志文件', 'Log file', 'file'],
  xml: ['XML', '#e37933', 'XML 文件', 'XML file', 'file'],
  ini: ['INI', '#6d8086', 'INI 配置', 'INI configuration', 'file'],
  cfg: ['CFG', '#6d8086', '配置文件', 'Config file', 'file'],
  env: ['ENV', '#ecd53f', '环境变量文件', 'Environment file', 'file'],
  lock: ['LOCK', '#8b949e', '锁文件', 'Lockfile', 'file'],
  pdf: ['PDF', '#ec1c24', 'PDF 文档', 'PDF document', 'square'],
  image: ['IMG', '#a074c4', '图片', 'Image', 'circle'],
  svg: ['SVG', '#ffb13b', 'SVG 图片', 'SVG image', 'circle'],
  ico: ['ICO', '#a074c4', '图标', 'Icon', 'circle'],
  archive: ['ZIP', '#f0b132', '压缩包', 'Archive', 'box'],
  wasm: ['WASM', '#654ff0', 'WebAssembly 模块', 'WebAssembly module', 'box'],
  pyc: ['PYC', '#3572a5', 'Python 字节码', 'Python bytecode', 'box'],
  pth: ['PTH', '#3572a5', 'Python 路径文件', 'Python path file', 'file'],
  font: ['FONT', '#6d8086', '字体文件', 'Font file', 'circle'],
  video: ['VID', '#f97316', '视频文件', 'Video file', 'circle'],
  audio: ['AUD', '#a855f7', '音频文件', 'Audio file', 'circle'],
  docx: ['DOC', '#2b579a', 'Word 文档', 'Word document', 'square'],
  xlsx: ['XLS', '#217346', 'Excel 表格', 'Excel spreadsheet', 'square'],
  pptx: ['PPT', '#d24726', 'PowerPoint 演示', 'PowerPoint presentation', 'square'],
  vue: ['VUE', '#41b883', 'Vue 组件', 'Vue component', 'file'],
  svelte: ['SVE', '#ff3e00', 'Svelte 组件', 'Svelte component', 'file'],
  docker: ['DOCK', '#2496ed', 'Docker 构建文件', 'Dockerfile', 'file'],
  compose: ['DOCK', '#2496ed', 'Docker Compose 配置', 'Docker Compose config', 'file'],
  make: ['MAKE', '#427819', 'Make 构建文件', 'Makefile', 'file'],
  cmake: ['CMAK', '#064f8c', 'CMake 构建文件', 'CMake build file', 'file'],
  git: ['GIT', '#f14e32', 'Git 配置', 'Git config', 'file'],
  npm: ['NPM', '#cbcb41', 'npm 包清单', 'npm manifest', 'box'],
  npmlock: ['LOCK', '#cb3837', 'npm 锁文件', 'npm lockfile', 'box'],
  npmrc: ['NPM', '#cb3837', 'npm 配置', 'npm config', 'file'],
  pnpm: ['LOCK', '#f69220', 'pnpm 锁文件', 'pnpm lockfile', 'box'],
  yarn: ['LOCK', '#2c8ebb', 'Yarn 锁文件', 'Yarn lockfile', 'box'],
  tsconfig: ['TS', '#3178c6', 'TypeScript 配置', 'TypeScript config', 'box'],
  readme: ['MD', '#519aba', '说明文档', 'README', 'file'],
  license: ['LIC', '#a0a0a0', '许可证', 'License', 'square'],
  pip: ['PY', '#3572a5', 'pip 依赖清单', 'pip requirements', 'file'],
  pythonproj: ['PY', '#3572a5', 'Python 项目配置', 'Python project config', 'box'],
  cargo: ['RS', '#dea584', 'Cargo 清单', 'Cargo manifest', 'box'],
  gomod: ['GO', '#00add8', 'Go 模块文件', 'Go module file', 'file'],
  agents: ['AG', '#519aba', 'Agent 指令', 'Agent instructions', 'file'],
  claude: ['CL', '#d97757', 'Claude 指令', 'Claude instructions', 'file'],
  editorconfig: ['ECFG', '#8b949e', '编辑器配置', 'Editor config', 'file'],
  unknown: ['', '#8b949e', '文件', 'File', 'file']
}

// extension -> type
const ICON_EXTENSIONS = {
  js: 'js',
  mjs: 'js',
  cjs: 'js',
  es6: 'js',
  ts: 'ts',
  mts: 'ts',
  cts: 'ts',
  jsx: 'jsx',
  tsx: 'tsx',
  py: 'py',
  pyi: 'py',
  pyw: 'py',
  ipynb: 'ipynb',
  json: 'json',
  jsonc: 'json',
  json5: 'json',
  jsonl: 'json',
  ndjson: 'json',
  geojson: 'json',
  webmanifest: 'json',
  md: 'md',
  mdx: 'mdx',
  markdown: 'md',
  mdown: 'md',
  txt: 'txt',
  text: 'txt',
  log: 'log',
  rst: 'txt',
  yml: 'yaml',
  yaml: 'yaml',
  toml: 'toml',
  sh: 'sh',
  bash: 'sh',
  zsh: 'sh',
  ksh: 'sh',
  fish: 'sh',
  bat: 'sh',
  cmd: 'sh',
  ps1: 'ps1',
  psm1: 'ps1',
  c: 'c',
  h: 'h',
  cpp: 'cpp',
  cxx: 'cpp',
  cc: 'cpp',
  'c++': 'cpp',
  hpp: 'hpp',
  hxx: 'hpp',
  hh: 'hpp',
  ipp: 'cpp',
  cs: 'cs',
  csx: 'cs',
  rs: 'rs',
  go: 'go',
  java: 'java',
  jav: 'java',
  kt: 'kt',
  kts: 'kt',
  html: 'html',
  htm: 'html',
  xhtml: 'html',
  vue: 'vue',
  svelte: 'svelte',
  xml: 'xml',
  svg: 'svg',
  css: 'css',
  scss: 'scss',
  sass: 'scss',
  less: 'less',
  sql: 'sql',
  mysql: 'sql',
  pgsql: 'sql',
  csv: 'csv',
  tsv: 'tsv',
  ini: 'ini',
  conf: 'cfg',
  cfg: 'cfg',
  properties: 'ini',
  env: 'env',
  gitconfig: 'ini',
  npmrc: 'ini',
  lock: 'lock',
  pdf: 'pdf',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  bmp: 'image',
  tif: 'image',
  tiff: 'image',
  avif: 'image',
  ico: 'ico',
  zip: 'archive',
  tar: 'archive',
  gz: 'archive',
  tgz: 'archive',
  bz2: 'archive',
  xz: 'archive',
  '7z': 'archive',
  rar: 'archive',
  wasm: 'wasm',
  pyc: 'pyc',
  pth: 'pth',
  ttf: 'font',
  otf: 'font',
  woff: 'font',
  woff2: 'font',
  eot: 'font',
  mp4: 'video',
  mov: 'video',
  webm: 'video',
  mkv: 'video',
  avi: 'video',
  m4v: 'video',
  mp3: 'audio',
  wav: 'audio',
  flac: 'audio',
  ogg: 'audio',
  m4a: 'audio',
  aac: 'audio',
  docx: 'docx',
  doc: 'docx',
  xlsx: 'xlsx',
  xls: 'xlsx',
  pptx: 'pptx',
  ppt: 'pptx'
}

// exact (lower-cased) file name -> type
const ICON_SPECIAL = {
  'package.json': 'npm',
  'package-lock.json': 'npmlock',
  'pnpm-lock.yaml': 'pnpm',
  'yarn.lock': 'yarn',
  'tsconfig.json': 'tsconfig',
  dockerfile: 'docker',
  'docker-compose.yml': 'compose',
  'docker-compose.yaml': 'compose',
  makefile: 'make',
  gnumakefile: 'make',
  'cmakelists.txt': 'cmake',
  '.gitignore': 'git',
  '.gitattributes': 'git',
  '.gitmodules': 'git',
  '.env': 'env',
  readme: 'readme',
  'readme.md': 'readme',
  'readme.txt': 'readme',
  license: 'license',
  'license.md': 'license',
  'license.txt': 'license',
  licence: 'license',
  'requirements.txt': 'pip',
  'pyproject.toml': 'pythonproj',
  'setup.py': 'pythonproj',
  'cargo.toml': 'cargo',
  'go.mod': 'gomod',
  'go.sum': 'gomod',
  'agents.md': 'agents',
  'claude.md': 'claude',
  '.npmrc': 'npmrc',
  '.editorconfig': 'editorconfig'
}

// Prefix rules catch common variants (Dockerfile.dev, tsconfig.build.json, ...).
function ICON_specialType(base) {
  const exact = ICON_lookup(ICON_SPECIAL, base)
  if (exact) return exact
  if (base.indexOf('dockerfile') === 0 || base.indexOf('containerfile') === 0) return 'docker'
  if (base.indexOf('docker-compose') === 0 || base.indexOf('compose.') === 0) return 'compose'
  if (base.indexOf('makefile') === 0) return 'make'
  if (base.indexOf('readme') === 0) return 'readme'
  if (base.indexOf('license') === 0 || base.indexOf('licence') === 0 || base.indexOf('copying') === 0) return 'license'
  if (base.indexOf('.env') === 0) return 'env'
  if (base.indexOf('tsconfig') === 0) return 'tsconfig'
  if (base.indexOf('requirements') === 0 && base.length > 4 && base.slice(-4) === '.txt') return 'pip'
  if (base.indexOf('cargo.') === 0) return 'cargo'
  return ''
}

// Copy the descriptor into a fresh spec object so callers can never mutate the
// shared tables by accident.
function ICON_spec(typeName) {
  const desc = ICON_lookup(ICON_TYPES, typeName) || ICON_TYPES.unknown
  return {
    shape: desc[4],
    glyph: desc[0],
    color: desc[1],
    label: { zh: desc[2], en: desc[3] }
  }
}

function fileIconSpec(name, isDir) {
  if (isDir) {
    return {
      shape: 'folder',
      glyph: '',
      color: '#dcb67a',
      label: { zh: '文件夹', en: 'Folder' }
    }
  }
  if (typeof name !== 'string' || !name) return ICON_spec('unknown')

  const normalized = name.replace(/\\/g, '/')
  const cut = normalized.lastIndexOf('/')
  const base = (cut >= 0 ? normalized.slice(cut + 1) : normalized).toLowerCase()
  if (!base) return ICON_spec('unknown')

  const special = ICON_specialType(base)
  if (special) return ICON_spec(special)

  const dot = base.lastIndexOf('.')
  if (dot >= 0) {
    const extension = base.slice(dot + 1)
    const type = ICON_lookup(ICON_EXTENSIONS, extension)
    if (type) return ICON_spec(type)
  }
  return ICON_spec('unknown')
}

// ---- file-creation.js ----
// Shared by the directory menu, its submit handler and API regression tests.
// Preview formats (CSV/HTML/images) are regular files; only document templates
// are sent to docs.create.
function newEntryMenuItems(menu, t, onNew) {
  return [true, false].map(function (isDir) {
    var title = t(isDir ? 'newFolderTitle' : 'newFileTitle');
    return {
      label: t(isDir ? 'ctxNewFolder' : 'ctxNewFile'),
      onSelect: function () {
        onNew({ kind: 'new', side: menu.side, dir: menu.path, isDir: isDir,
          title: title, label: t('nameLabel'), value: title });
      },
    };
  });
}

function newEntryRequest(side, dirPath, name, isDir, scope) {
  var child = String(name || '').trim();
  if (!child || child === '.' || child === '..' || /[/\\\0]/.test(child)) {
    var error = new Error('文件或文件夹名称无效 / Invalid file or folder name');
    error.code = 'BAD_REQUEST';
    throw error;
  }
  var parent = String(dirPath || '');
  var separator = side === 'remote' || parent.indexOf('\\') < 0 ? '/' : '\\';
  var target = parent + (/[\\/]$/.test(parent) ? '' : separator) + child;
  var match = child.toLowerCase().match(/\.[^./\\]+$/);
  var extension = match ? match[0] : '';
  var kinds = { '.md': 'markdown', '.markdown': 'markdown', '.pdf': 'pdf',
    '.docx': 'docx', '.xlsx': 'xlsx', '.pptx': 'pptx' };
  var kind = isDir ? '' : (kinds[extension] || '');
  var method;
  var params;
  if (isDir) {
    method = side === 'remote' ? 'fs.mkdir' : 'local.mkdir';
    params = side === 'remote' ? { path: target, createOnly: true } : { path: parent, name: child };
  } else if (kind) {
    method = 'docs.create';
    params = { path: target, kind: kind };
  } else {
    method = side === 'remote' ? 'fs.write' : 'local.newFile';
    params = side === 'remote' ? { path: target, content: '', createOnly: true } : { path: target };
  }
  if (side === 'remote') params = Object.assign({}, scope, params);
  return { method: method, params: params, path: target, kind: kind };
}

// ---- url-safety.js ----
// URL safety helpers shared by the document sanitizer and its unit tests.
//
// Browsers strip ASCII control characters, tabs and newlines while parsing a
// URL scheme, so `jav&#9;ascript:` reaches the address bar as `javascript:`.
// The checks below normalise the value the same way before looking at it.
var SAFE_SCHEMES = { http: 1, https: 1, mailto: 1, tel: 1 };
var IMAGE_DATA = /^data:image\/(?:png|jpeg|jpg|gif|webp|bmp|avif|x-icon)[;,]/
var URL_ATTRIBUTES = {
  href: 1,
  src: 1,
  'xlink:href': 1,
  action: 1,
  formaction: 1,
  data: 1,
  poster: 1,
  background: 1,
  cite: 1,
  longdesc: 1,
  usemap: 1,
};

function normalizeUrlValue(value) {
  return String(value == null ? '' : value)
    // C0/C1 controls, space, zero-width and line/paragraph separators are what
    // URL parsers silently drop inside a scheme.
    .replace(/[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, '')
    .trim();
}

function urlSchemeOf(value) {
  var text = normalizeUrlValue(value);
  var match = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(text);
  return match ? match[1].toLowerCase() : '';
}

// Returns '' when the attribute is safe to keep, or a short reason when the
// sanitizer has to drop it. `tagName` is only needed for data: URLs, which are
// allowed for images and rejected everywhere else.
function urlAttributeViolation(name, value, tagName) {
  var attribute = String(name || '').toLowerCase();
  if (/^on/.test(attribute)) return 'event handler';
  if (!URL_ATTRIBUTES[attribute]) return '';
  var text = normalizeUrlValue(value);
  if (text === '') return '';
  // Relative paths, fragments and protocol-relative URLs have no scheme.
  if (text.charAt(0) === '#' || text.slice(0, 2) === '//') return '';
  var scheme = urlSchemeOf(text);
  if (scheme === '') return '';
  if (SAFE_SCHEMES[scheme]) return '';
  if (scheme === 'data' && String(tagName || '').toLowerCase() === 'img' && IMAGE_DATA.test(text)) return '';
  return scheme + ': URL';
}

// Complete attribute policy for the document preview. Inline styles are dropped
// as well: `position:fixed; inset:0; z-index:99999` can cover the whole Harness
// window, which turns a preview into a clickjacking / phishing surface without
// a single line of script. Callers may opt in to `allowInlineStyle` for KaTeX
// subtrees, where the style attribute is the layout (see katexStyleViolation).
function attributeViolation(name, value, tagName, options) {
  if (String(name || '').toLowerCase() === 'style') {
    if (options && options.allowInlineStyle && katexStyleViolation(value) === '') return '';
    return 'inline style';
  }
  return urlAttributeViolation(name, value, tagName);
}

// KaTeX positions every glyph with an inline style — `height:1.2em` on a vlist,
// `top:-0.5em` on its children, `vertical-align:-0.2em` on the base — so a
// preview that drops them turns each formula into a pile of overlapping spans.
// Only that shape is accepted, and only inside `.katex`: lengths, `position:
// relative`, and a solid border. Anything that could escape the box
// (absolute/fixed positioning, inset, z-index, transforms, url()) is refused.
var KATEX_STYLE_PROPERTIES = {
  height: 'length',
  top: 'length',
  left: 'length',
  width: 'length',
  'min-width': 'length',
  'margin-left': 'length',
  'margin-right': 'length',
  'padding-left': 'length',
  'vertical-align': 'length',
  'border-width': 'length',
  'border-bottom-width': 'length',
  'border-style': 'keyword',
  position: 'keyword',
};

var KATEX_LENGTH = /^-?(?:\d+\.?\d*|\.\d+)(?:em|ex|px|pt|rem|%)?$/;
var KATEX_KEYWORDS = {
  'border-style': /^(?:solid|dashed|dotted)$/,
  position: /^relative$/,
};

function katexStyleViolation(value) {
  var text = normalizeUrlValue(value);
  if (text === '') return '';
  var declarations = text.split(';');
  for (var index = 0; index < declarations.length; index += 1) {
    var declaration = declarations[index].trim();
    if (declaration === '') continue;
    var colon = declaration.indexOf(':');
    if (colon < 0) return 'unsafe style';
    var property = declaration.slice(0, colon).trim().toLowerCase();
    var kind = KATEX_STYLE_PROPERTIES[property];
    if (!kind) return 'unsafe style';
    var value = declaration.slice(colon + 1).trim();
    if (kind === 'keyword') {
      if (!KATEX_KEYWORDS[property].test(value)) return 'unsafe style';
    } else if (!KATEX_LENGTH.test(value)) {
      return 'unsafe style';
    }
  }
  return '';
}

// Turns a link found inside a document into an absolute path on the document's
// own side. Returns '' for in-page anchors ("#section") and for anything that
// is not a path at all (http(s), mailto, tel, protocol-relative), so the caller
// can decide between scrolling, the system browser and opening a file.
function resolveLinkTarget(baseDir, href) {
  var raw = String(href == null ? '' : href).trim()
  // Browsers drop the query and the fragment before asking for a file, and so do
  // we: neither can be part of a name on either side.
  var cut = raw.indexOf('#')
  if (cut >= 0) raw = raw.slice(0, cut)
  cut = raw.indexOf('?')
  if (cut >= 0) raw = raw.slice(0, cut)
  if (raw === '') return ''
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw) && !/^[a-zA-Z]:[\\/]/.test(raw)) return ''
  if (raw.slice(0, 2) === '//') return ''
  try { raw = decodeURIComponent(raw) } catch (error) { /* keep the literal text */ }
  var sep = baseDir && baseDir.indexOf('\\') >= 0 ? '\\' : '/'
  var text = raw.replace(/[\\/]/g, '/')
  var parts
  if (/^[a-zA-Z]:\//.test(text) || text.charAt(0) === '/') {
    parts = text.split('/')
  } else {
    parts = String(baseDir == null ? '' : baseDir).replace(/[\\/]/g, '/').split('/')
    if (parts.length > 1) parts.pop()
    text.split('/').forEach(function (part) {
      if (part === '' || part === '.') return
      if (part === '..') { if (parts.length > 1) parts.pop(); return }
      parts.push(part)
    })
  }
  // A trailing separator is information, not noise: the caller tells "docs/"
  // (a folder) from "docs" (a file) with it, before anything is stat'ed.
  var trailing = /[\\/]$/.test(raw)
  var joined = parts.join('/')
  // An absolute path already ends with the separator it was written with.
  if (trailing && joined !== '' && joined.charAt(joined.length - 1) !== '/') joined += '/'
  return sep === '\\' ? joined.replace(/\//g, '\\') : joined
}

// True when `target` sits inside `root` (or is the root itself). Comparison is
// case-sensitive on purpose: both paths come from the same host listing, so the
// spelling already agrees, and Linux remotes really do distinguish case.
function isInsideRoot(root, target) {
  var base = String(root == null ? '' : root).replace(/[\\/]+$/, '').replace(/\\/g, '/')
  var full = String(target == null ? '' : target).replace(/[\\/]+$/, '').replace(/\\/g, '/')
  if (base === '' || full === '') return false
  return full === base || full.indexOf(base + '/') === 0
}

// ---- reveal.js ----
// Where a reveal has to land in the tree, derived from the path a claim hands
// the panel.
//
// A directory link reveals itself. A file link cannot: the row only exists once
// its folder has been expanded and listed, so the reveal targets the parent and
// the file is opened separately in a tab. Both halves are plain path maths, kept
// here so they can be tested without a browser.

// Parent of `path`, or '' when there is nothing above it (`/`, `C:\`, `C:/`).
function parentDirOf(path) {
  var full = String(path == null ? '' : path).replace(/[\\/]+$/, '')
  if (full === '') return ''
  var cut = full.replace(/[\\/][^\\/]*$/, '')
  if (cut === full) return ''
  // `C:/a` -> `C:` is the drive root; `/a` -> `` is the POSIX root.
  if (cut === '') return full.charAt(0) === '/' ? '/' : ''
  if (/^[A-Za-z]:$/.test(cut)) return cut + '/'
  return cut
}

/*
 * Resolve one reveal request.
 *
 *   side   'local' | 'remote'
 *   root   workspace root the panel is showing on that side
 *   path   absolute path named by the claim
 *   kind   'dir' for a folder link, anything else for a file link
 *
 * Returns null when the request belongs to another workspace (acting on it here
 * would open the file against the wrong root and burn the reveal), otherwise
 * { dirPath, openFile }: `dirPath` is what the tree scrolls to, and `openFile`
 * says whether the panel still has to open the file in a tab.
 */
function revealPlan(options) {
  var settings = options || {}
  var side = settings.side === 'local' ? 'local' : 'remote'
  var path = String(settings.path == null ? '' : settings.path)
  if (path === '') return null
  var root = String(settings.root == null ? '' : settings.root).replace(/\\/g, '/').replace(/\/+$/, '')
  var wanted = path.replace(/\\/g, '/')
  if (root !== '' && wanted !== root && wanted.indexOf(root + '/') !== 0) return null
  if (settings.kind === 'dir') return { side: side, dirPath: path, openFile: false }
  var parent = parentDirOf(path)
  return { side: side, dirPath: parent, openFile: true }
}

    // A render error in this subtree used to escape to dsh-better-sidebar, which
    // then showed its own error banner for the tab — and re-rendered the same
    // broken subtree on every restart. Catch it here instead, explain, offer a retry.
    var TabBoundary = (function () {
      var Base = React && typeof React.Component === 'function' ? React.Component : null;
      // Without a Component to extend there is nothing to catch with; fall back
      // to a pass-through so the tab still renders.
      if (!Base) return function (props) { return props.children; };

      function Boundary(props) {
        Base.call(this, props);
        this.state = { error: null };
        this.retry = this.retry.bind(this);
      }

      Boundary.prototype = Object.create(Base.prototype);
      Boundary.prototype.constructor = Boundary;
      Boundary.getDerivedStateFromError = function (error) { return { error: error }; };

      Boundary.prototype.componentDidCatch = function (error) {
        try { console.error('[dsh-linked-workspace] tab render failed', error); } catch (ignored) { /* no console */ }
      };

      Boundary.prototype.retry = function () {
        this.setState({ error: null });
      };

      Boundary.prototype.render = function () {
        if (!this.state.error) return this.props.children;
        var t = this.props.t || function (key) { return key; };
        var detail = this.state.error && this.state.error.message ? this.state.error.message : String(this.state.error);
        return h('div', { className: 'rw-tab-crash' },
          h(Banner, { kind: 'error' }, t('tabCrashed')),
          h('div', { className: 'rw-muted', style: { marginTop: 4 } }, detail),
          h('button', { type: 'button', className: 'rw-btn', style: { marginTop: 8 }, onClick: this.retry }, IconRefresh(13), t('retry')));
      };

      return Boundary;
    })();

    var TREE_TAB_TYPE = 'dsh-linked-workspace';
    // Remote workspaces get their own page kind: the two modes show different
    // trees (local ⇄ remote pair vs. a plain remote root), so a session must be
    // able to hold both, and each one filters its own workspace list.
    var REMOTE_TREE_TAB_TYPE = 'dsh-remote-workspace'
    // The DSH settings dialog only exists in the desktop shell, so the web build
    // had no way to reach these switches. This tab is our own surface for them.
    var SETTINGS_TAB_TYPE = 'dsh-linked-workspace:settings';
    // One tree page; a folder with 20k entries must not render 20k rows.
    var TREE_PAGE_SIZE = 500;
    var TREE_PAGE_MAX = 5000;
    // Background tree refresh interval per directory. The app ticks every 4 s,
    // but a full remote listing on a huge folder is expensive; 15 s keeps the
    // tree fresh without hammering the SSH channel.
    var REFRESH_MIN_INTERVAL_MS = 15000;
    // Long enough for a slow directory on a busy cluster, short enough that a
    // dead request does not stare back at the user forever.
    var TREE_LIST_TIMEOUT_MS = 20000;
    // HTML previews read the whole document (a plotly/figure page is one big
    // inlined script), so they ask the Host for the preview cap instead of the
    // editor's 2 MB one: 16 MiB, which is also what fs.read/local.read return
    // for `preview: true`.
    var PREVIEW_MAX_BYTES = 16 * 1024 * 1024;
    // Connection state is a live fact, not a property of the workspace: the
    // sidebar rows and the hover card poll the Host so a dropped socket turns
    // red within a few seconds and a recovered one turns back. The call reads
    // memory only (it never dials), so a short interval is cheap.
    var STATUS_POLL_MS = 6000;
    var linkedLocalKeys = new Set();
    var linkedWorkspaceKeys = new Set();
    // Remote workspaces run inside a placeholder directory, so they are matched
    // by that path (and by their DSH workspace id) instead of a local directory.
    var remotePlaceholderKeys = new Set();
    var remoteWorkspaceKeys = new Set();
    var linkedTabDisposer = null;
    var remoteTabDisposer = null
    var settingsTabDisposer = null;
    var syncDirectoryTabsRef = null;
    // Set by the sidebar registration block so the availability refresh can ask
    // the sidebar to rebuild its "+" entries after the workspace lists change.
    var refreshTabVisibilityRef = null;

    function linkedScopeKey(cwd) {
      return String(cwd || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    }

    function pathInsideOf(root, target) {
      var base = linkedScopeKey(root);
      var value = linkedScopeKey(target);
      if (!base) return true;
      return value === base || value.indexOf(base + '/') === 0;
    }

    function isLinkedWorkspaceId(workspaceId) {
      return Boolean(workspaceId) && linkedWorkspaceKeys.has(String(workspaceId));
    }

    function isLinkedScope(scope) {
      var key = linkedScopeKey(scope && scope.cwd);
      if (!key) return false;
      var found = false;
      linkedLocalKeys.forEach(function (localKey) {
        if (found) return;
        if (key === localKey || key.indexOf(localKey + '/') === 0) found = true;
      });
      return found;
    }

    function isRemoteWorkspaceId(workspaceId) {
      return Boolean(workspaceId) && remoteWorkspaceKeys.has(String(workspaceId));
    }

    function isRemoteScope(scope) {
      var key = linkedScopeKey(scope && scope.cwd);
      if (!key) return false;
      var found = false;
      remotePlaceholderKeys.forEach(function (placeholderKey) {
        if (found) return;
        if (key === placeholderKey || key.indexOf(placeholderKey + '/') === 0) found = true;
      });
      return found;
    }

    function dismissSettingsOverlay() {
      // 设置面板以 Escape 关闭；事件必须落在当前焦点元素上，直接派发到 window 不会触发它。
      function fire(target) {
        if (!target || typeof target.dispatchEvent !== 'function') return;
        target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }));
      }
      try {
        fire((typeof document !== 'undefined' && (document.activeElement || document.body)) || null);
        fire(typeof window !== 'undefined' ? window : null);
      } catch (error) { /* keyboard unavailable */ }
    }

    // `dsh-better-sidebar` is an optional companion: everything that touches
    // its service goes through here, so a deployment without it keeps the
    // settings page, the directory flows and the agent tools working instead of
    // failing on a missing service lookup.
    function sidebarService(ctx) {
      if (!ctx || typeof ctx.get !== 'function') return undefined;
      try {
        return ctx.get('betterSidebar') || undefined;
      } catch (error) {
        return undefined;
      }
    }

    function rememberDirectoryAvailability(links, remotes) {
      var next = new Set();
      var workspaceKeys = new Set();
      (links || []).forEach(function (link) {
        var key = linkedScopeKey(link.localPath);
        if (key) next.add(key);
        if (link.workspaceId) workspaceKeys.add(String(link.workspaceId));
      });
      linkedLocalKeys = next;
      linkedWorkspaceKeys = workspaceKeys;

      var placeholderKeys = new Set();
      var remoteKeys = new Set();
      (remotes || []).forEach(function (workspace) {
        var key = linkedScopeKey(workspace.placeholderPath);
        if (key) placeholderKeys.add(key);
        if (workspace.workspaceId) remoteKeys.add(String(workspace.workspaceId));
      });
      remotePlaceholderKeys = placeholderKeys;
      remoteWorkspaceKeys = remoteKeys;
    }

    function refreshDirectoryAvailability() {
      return Promise.all([
        apiCall('linked.list').catch(function () { return { links: [] }; }),
        apiCall('remote_workspaces.list').catch(function () { return { workspaces: [] }; }),
      ]).then(function (results) {
        var links = (results[0] && results[0].links) || [];
        var remotes = (results[1] && results[1].workspaces) || [];
        rememberDirectoryAvailability(links, remotes);
        publishWorkspaceIcons(links, remotes);
        // The "+" menu decides visibility from this availability data, and the
        // sidebar only rebuilds its entries when something notifies it.
        if (refreshTabVisibilityRef !== null) {
          try { refreshTabVisibilityRef(); } catch (error) { /* ignore */ }
        }
      });
    }
    function releaseRemoteFileSlot(kind) {
      var key = fileSlotByKind.get(kind);
      if (key !== undefined) fileSlotByKey.delete(key);
      fileSlotByKind.delete(kind);
    }

    // A slot is a one-shot slot: better-sidebar binds a tab kind to its one tab,
    // a closed kind can never be reopened, and updateTab repoints the address
    // without re-rendering the plugin view (so the previous file would stay on
    // screen). A full table is therefore reported as "full" and the caller
    // falls back, instead of showing the wrong file under a new title.
    var slotFull = false;
    // Set by the directory panel so a swallowed click can explain itself.
    var slotFullNotice = null;

    function remoteFileSlotFor(key) {
      slotFull = false;
      var taken = fileSlotByKey.get(key);
      if (taken !== undefined) return taken;
      for (var index = 1; index <= FILE_SLOT_COUNT; index += 1) {
        var kind = FILE_SLOT_PREFIX + index;
        if (!fileSlotByKind.has(kind)) {
          fileSlotByKey.set(key, kind);
          fileSlotByKind.set(kind, key);
          return kind;
        }
      }
      slotFull = true;
      return undefined;
    }

    // Open a file into the slot its key owns. Slots are one-shot (see above), so
    // there is no recycle branch here: a new key gets a free slot or nothing.
    function openFileSlotTab(sidebar, scope, kind, seed) {
      var known = nativeTabKeys(sidebar);
      try {
        sidebar.openTab(seed(kind), scope);
      } catch (error) {
        return false;
      }
      claimNewNativeTabs(sidebar, known);
      return true;
    }

    // A link inside a remote document has to become an absolute path on the same
    // host, and the panel that owns the tab does not carry the workspace root.
    // The two lists change rarely, so one lookup serves every click for 30 s.
    var scopeRootState = { at: 0, roots: null };
    // Same idea, but keeping the records: a hand-over needs the workspace name.
    var workspaceIndexState = { at: 0, index: null };
    function scopeRootOf(scope) {
      if (!scope || (scope.kind !== 'linked' && scope.kind !== 'remote')) return Promise.resolve('');
      var key = scope.kind + ':' + (scope.id || '');
      var now = Date.now();
      if (scopeRootState.roots && now - scopeRootState.at < 30000) {
        return Promise.resolve(scopeRootState.roots[key] || '');
      }
      return Promise.all([
        apiCall('linked.list').then(function (result) { return (result && result.links) || []; }, function () { return []; }),
        apiCall('remote_workspaces.list').then(function (result) { return (result && result.workspaces) || []; }, function () { return []; }),
      ]).then(function (both) {
        var roots = {};
        (both[0] || []).forEach(function (item) { if (item && item.id) roots['linked:' + item.id] = String(item.remotePath || ''); });
        (both[1] || []).forEach(function (item) { if (item && item.id) roots['remote:' + item.id] = String(item.remotePath || ''); });
        scopeRootState = { at: Date.now(), roots: roots };
        return roots[key] || '';
      });
    }

    // Chat links open native tabs inside the sidebar's own adapter, and the tabs
    // we open land in that very list too. Remember the ids we created so the
    // hand-over below never mistakes its own work for something to take over.
    var ownedNativeTabs = new Set();
    // The hand-over is re-installed whenever the sidebar service is replaced, so
    // its memory has to live out here: forgetting which tabs were already taken
    // makes a closed tab come back on the next tick.
    var handedNativeTabs = new Set();
    var outsideSeenPaths = new Set();
    // sessionId -> cwd, learned from the native path tabs, so an outside link
    // can be mapped to its workspace before any tab of ours exists.
    var sessionCwds = new Map();

    function nativeTabKeys(sidebar) {
      try {
        var tabs = sidebar.nativePathTabs() || [];
        var keys = [];
        for (var index = 0; index < tabs.length; index += 1) {
          keys.push(String(tabs[index].sessionId || '') + '|' + String(tabs[index].id || ''));
        }
        return keys;
      } catch (error) {
        return null;
      }
    }

    // The sidebar publishes the tab on its next render, so the diff runs on the
    // following task rather than inline.
    function claimNewNativeTabs(sidebar, known) {
      if (!known) return;
      setTimeout(function () {
        var keys = nativeTabKeys(sidebar);
        if (!keys) return;
        for (var index = 0; index < keys.length; index += 1) {
          if (known.indexOf(keys[index]) < 0) {
            if (ownedNativeTabs.size > 200) ownedNativeTabs.clear();
            ownedNativeTabs.add(keys[index]);
          }
        }
      }, 0);
    }

    function openRemoteFileTab(sidebar, scope, source, filePath, options) {
      if (!sidebar || typeof sidebar.openTab !== 'function') return false;
      var key = scopeKeyOf(sourceScopeOf(source)) + ':' + filePath;
      var kind = remoteFileSlotFor(key);
      if (kind === undefined) return false;
      // The slot id is the identity, so asking for the same file again focuses
      // the tab that is already open instead of stacking a second one.
      return openFileSlotTab(sidebar, scope, kind, function (kind) {
        return {
          type: kind,
          id: kind,
          title: basename(filePath),
          path: filePath,
          meta: sourceMetaOf(source),
        };
      });
    }

    // The folder that has to be allow-listed before an outside path is readable.
    function outsideDirOf(filePath) {
      var cut = filePath.lastIndexOf('/')
      return cut > 0 ? filePath.slice(0, cut) : filePath
    }

    // A chat link may point at a file that is not inside any workspace root yet
    // still lives on the same host (artefacts written next to the working copy).
    // The workspace tree cannot reach it, so open a read-only tab that reads
    // through the "extra roots" gate instead of letting the native viewer report
    // "file not found" for a path it never could read.
    function openOutsideFileTab(sidebar, scope, scoped, filePath) {
      if (!sidebar || typeof sidebar.openTab !== 'function') return false;
      var source = scoped.linkedId
        ? { kind: 'linked', id: scoped.linkedId, name: '' }
        : scoped.remoteId
          ? { kind: 'remote', id: scoped.remoteId, name: '' }
          : null;
      if (!source) return false;
      var key = 'outside:' + scopeKeyOf(sourceScopeOf(source)) + ':' + filePath;
      var kind = remoteFileSlotFor(key);
      if (kind === undefined) return false;
      var meta = sourceMetaOf(source);
      meta.outside = true;
      return openFileSlotTab(sidebar, scope, kind, function (kind) {
        return { type: kind, id: kind, title: basename(filePath), path: filePath, meta: meta };
      });
    }

    // Chat artifacts live outside our tabs, so opening one has to travel
    // through the tab meta: the tab component reads revealPath on every render.
    // F1: the panel is a single instance per type. Opening it again from the
// settings card or the + menu must focus the one already there instead of
// stacking another SSH-polling copy (D1).
function collectTabs(node, out) {
  if (!node || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (var index = 0; index < node.length; index += 1) collectTabs(node[index], out)
    return out
  }
  if (Array.isArray(node.tabs)) {
    for (var cursor = 0; cursor < node.tabs.length; cursor += 1) out.push(node.tabs[cursor])
  }
  if (node.first) collectTabs(node.first, out)
  if (node.second) collectTabs(node.second, out)
  if (node.children) collectTabs(node.children, out)
  return out
}

function focusTreeTab(sidebar, type, meta, scope) {
  if (!sidebar || typeof sidebar.getSnapshot !== 'function') return false
  var snapshot = null
  try { snapshot = sidebar.getSnapshot() } catch (error) { return false }
  var state = snapshot && snapshot.state
  if (!state || !state.bottomSplits) return false
  var tabs = collectTabs(state.bottomSplits, [])
  var found = false
  for (var index = 0; index < tabs.length; index += 1) {
    if (tabs[index] && tabs[index].type === type) { found = true; break }
  }
  if (!found) return false
  try {
    if (typeof sidebar.updateTab === 'function') sidebar.updateTab(type, { meta: meta || {} })
    if (typeof sidebar.activateTab === 'function') sidebar.activateTab(type, scope)
  } catch (error) {
    return false
  }
  return true
}

function openTreeTabAt(ctx, options, scope) {
      var sidebar = sidebarService(ctx);
      if (!sidebar || typeof sidebar.openTab !== 'function') return false;
      var remoteOnly = options.kind === 'remote';
      var type = remoteOnly ? REMOTE_TREE_TAB_TYPE : TREE_TAB_TYPE;
      var t = makeT(readLocale(ctx));
      var meta = remoteOnly ? { remoteId: options.id } : { linkedId: options.id };
      meta.revealPath = options.relative || '';
      meta.revealSide = options.side === 'local' ? 'local' : 'remote';
      meta.revealAt = String(Date.now());
      // A folder has no file to open, so the panel reveals it in the tree.
      if (options.dir) meta.revealKind = 'dir';
      try {
        // Mark it as ours right away: the tree tab stores the workspace root as
        // its path, and the hand-over would otherwise mistake it for a file that
        // needs rescuing.
        // F1: reuse the panel that is already open for this workspace.
        if (focusTreeTab(sidebar, type, meta, scope)) return true;
        var known = typeof nativeTabKeys === 'function' ? nativeTabKeys(sidebar) : null;
        sidebar.openTab({ type: type, id: type, title: t(remoteOnly ? 'remoteTabTitle' : 'tabTitle'), path: '/', meta: meta }, scope);
        if (known) claimNewNativeTabs(sidebar, known);
        return true;
      } catch (error) {
        return false;
      }
    }

    var FILE_TAB_TYPE = 'dsh-linked-workspace:file';
    var FILE_SLOT_PREFIX = 'dsh-linked-workspace:file:';
    var FILE_SLOT_COUNT = 24;
    // DSH's native right sidebar deduplicates ordinary page tabs by kind, so a
    // second file opened under one kind would focus the first tab. Each file
    // slot is its own hidden page kind; this map hands a free slot to a file and
    // releases it again when its tab closes.
    var fileSlotByKey = new Map();
    var fileSlotByKind = new Map();
    var FLOW_SLOTS = ['sidebar.workspaces.directoryFlow', 'conversation.hero.workspace.directoryFlow'];
    var API_PATH = 'dsh-linked-workspace/api';

    // ── i18n ────────────────────────────────────────────────────────────────

    var ZH = {
      settingsNav: '联动工作区',
      revealSection: '最近产物打开位置',
      revealHint: '会话里点开会话产物（截图、图表、生成的文件）时，默认落到哪一侧。远程工作区只有远程侧。',
      revealSideRemote: '优先远程目录',
      revealSideLocal: '优先本地目录',
      locateArtifact: '定位最近产物',
      revealOutside: '这个文件不在任何联动/远程工作区目录里：{{path}}',
      revealOpenTree: '展开定位',
      artifactNone: '聊天里还没有可定位的产物',
      artifactNoSession: '当前会话不可用，无法定位产物',
      revealMissing: '找不到这个文件在工作区里的相对路径，已复制实际路径：{{path}}',
      revealCopied: '已复制远程路径：{{path}}',
      title: '联动&远程工作区',
      welcomeEyebrow: 'DSH-LINKED-WORKSPACE',
      welcomeTitle: '欢迎使用联动工作区插件',
      welcomeLead: '把 SSH 主机上的远端目录接进 DSH：既能和本地目录配对成联动工作区，也能让会话直接运行在远端目录。会话里的模型可以读写远端代码。',
      welcomeCreate: '创建联动或远程工作区',
      welcomeCreateWhere: '设置 →「联动工作区」，或左侧工作区栏的「添加工作区」',
      welcomeBrowse: '在右侧栏浏览远端文件',
      welcomeBrowseWhere: '标签栏「+」→「联动工作区目录」或「远程工作区目录」',
      welcomeTools: '让模型读写远端代码',
      welcomeToolsWhere: '直接在会话里提需求，模型会用 linked_workspace 工具',
      welcomePassword: '不用装 SSH Manager 也能连',
      welcomePasswordWhere: '添加工作区时直接填 SSH 密码，只保存在本机',
      welcomeStar: '★ 点个 Star',
      welcomeDone: '知道了',
      welcomeReplay: '再次查看欢迎卡片',
      intro: '把 SSH 连接变成工作区：联动工作区把本地目录与远端目录配对，远程工作区让会话直接运行在远端目录。会话都能读取、搜索和编辑远端文件。',
      addWorkspace: '添加工作区',
      addLinked: '添加联动工作区',
      createLinked: '创建联动工作区',
      addShort: '添加',
      refresh: '刷新',
      open: '打开',
      openSidebar: '打开右侧栏',
      test: '测试',
      remove: '移除',
      confirmRemove: '确认移除',
      removeHint: '只移除记录，不会删除远端文件。',
      emptyTitle: '还没有可浏览的工作区',
      emptyBody: '先在「设置 → 连接」里创建联动工作区或远程工作区，左侧「添加工作区」里也能创建。',
      emptyHint: '没有找到可用的 SSH 连接。请先在右侧栏的 SSH Tunnel 面板里添加主机。',
      stepHost: '1. 选择 SSH 连接',
      stepPath: '2. 远程目录',
      stepLocalPath: '3. 本地目录',
      stepName: '4. 工作区名称',
      remoteStepName: '3. 工作区名称',
      pathPlaceholder: '/shared_data_ssd1/huangjh/project',
      localPathPlaceholder: 'C:\\Users\\you\\projects\\demo',
      localPathRequired: '先选择或填写一个本地目录',
      namePlaceholder: '留空则使用目录名',
      browse: '浏览…',
      browsing: '正在浏览…',
      useThisDir: '使用此目录',
      parentDir: '上一级',
      home: '主目录',
      cancel: '取消',
      back: '返回',
      create: '创建',
      creating: '正在连接并验证…',
      loading: '加载中…',
      retry: '重试',
      connected: '已连接',
      idle: '未连接',
      errorState: '连接异常',
      disconnected: '连接已断开',
      testOk: '连接正常',
      testFail: '连接失败',
      testRunning: '正在测试…',
      saved: '已保存',
      saving: '保存中…',
      save: '保存',
      reload: '重新加载',
      conflictTitle: '远端文件已被修改',
      conflictBody: '保存前请重新加载，或强制覆盖远端文件。',
      forceSave: '强制保存',
      dirty: '有未保存的修改',
      readOnly: '只读',
      binaryFile: '这是二进制文件，暂不支持在侧边栏内编辑。',
      tooLarge: '文件过大（{{size}}），暂不支持在侧边栏内编辑。',
      truncated: '内容已截断',
      fileLoadError: '无法打开文件',
      imageLoadError: '无法预览图片',
      imageZoomIn: '放大',
      imageZoomOut: '缩小',
      imageFit: '适应窗口',
      imageActualSize: '原始大小',
      htmlLoadError: '无法预览网页',
      htmlPreviewTooLarge: '文件 {{size}} 超过预览上限 {{limit}}，请右键「下载到默认文件夹」后用浏览器打开。',
      htmlPreviewBinary: '这是二进制文件，无法按网页预览。',
      htmlSandboxed: '沙箱预览（脚本可运行，无法访问 DSH 界面）',
      previewOnly: '图片预览',
      csvTable: '表格',
      csvSource: '源码',
      csvEmpty: '没有可显示的数据',
      csvTruncated: '仅显示前 20000 行（其余请在文本模式查看）',
      moveTitle: '移动到…',
      moveMessage: '选择「{{name}}」要移动到的目录',
      moveMessageMany: '选择这 {{count}} 项要移动到的目录',
      moveDone: '已移动',
      moveDoneCount: '已移动 {{count}} 项',
      moveDirty: '该文件有未保存修改，请先保存或关闭后再移动',
      moveFailed: '移动失败',
      moveHint: '进入目标文件夹后点击「使用此目录」',
      ctxMove: '移动到…',
      ctxMoveSelected: '移动所选的 {{count}} 项…',
      noWorkspace: '远程工作区不存在，请重新添加。',
      noTarget: '没有可浏览的工作区。先在设置 → 连接中创建，或点击左侧「添加工作区」。',
      treeEmpty: '空目录',
      sourceManager: 'SSH 管理器',
      sourceConfig: '~/.ssh/config',
      tabTitle: '联动工作区目录',
      tabDesc: '联动工作区的远程与本地目录；点击文件在新标签页打开。',
      fileTabTitle: '远程文件',
      connecting: '正在连接远端…',
      needsSidebar: '未检测到 dsh-better-sidebar，无法注册侧边栏页面。安装并启用它之后即可在侧边栏浏览远程文件。',
      hostsFailed: '读取 SSH 连接失败',
      workspacesFailed: '读取远程目录失败',
      linksFailed: '读取联动工作区失败',
      settingsFailed: '读取设置失败',
      addFailed: '添加失败',
      addLinkedFailed: '创建联动工作区失败',
      openFailed: '打开失败',
      diskHint: '路径以 / 开头',
      lineCount: '行',
      nameLabel: '名称',
      hostLabel: '主机',
      pathLabel: '路径',
      statusLabel: '状态',
      latency: '延迟',
      countSuffix: ' 个',
      noEntries: '空目录',
      loadMore: '加载更多（剩余 {{count}} 项）',
      loadMoreShort: '加载更多',
      pickerTruncated: '目录项过多，仅显示前 {{count}} 项；可直接在输入框中输入路径',
      filterPlaceholder: '按名称过滤…',
      filterEmpty: '没有匹配当前过滤条件的条目',
      searchTruncated: '结果过多，仅显示前 200 条；请输入更精确的关键词',
      searchTruncatedFiles: '文件太多，搜索结果不完整；请缩小目录范围或换个关键词',
      searchTruncatedBytes: '读取的文件总量已达上限，搜索结果不完整；请缩小目录范围',
      searchTruncatedDeadline: '搜索超时，结果不完整；请缩小目录范围或换个关键词',
      searchCase: '区分大小写',
      searchRegex: '正则表达式',
      searchScopeAll: '整个工作区',
      searchScopeHere: '只搜当前目录',
      searchIncludeIgnored: '连通常忽略的目录一起搜（.git 仍然排除）',
      searchFilesOnly: '只列文件名（不显示命中行）',
      searchOutside: '连额外根目录一起搜（最多 5 个）',
      searchStop: '停止',
      searchStats: '扫描 {{files}} 个文件 · {{size}}',
      searchStatsSkipped: '跳过 {{count}} 个',
      searchFilterLabel: '筛选结果来源',
      searchFilterAll: '全部',
      searchFileHits: '{{count}} 处命中',
      ctxCopyReference: '复制相对地址',
      referenceCopied: '已复制 {{reference}}',
      searchScopeLabel: '范围：{{scope}}',
      findPlaceholder: '查找…',
      replacePlaceholder: '替换为…',
      findCounter: '第 {{index}} / {{total}} 个',
      findNoMatch: '无匹配',
      findNext: '下一个',
      findPrev: '上一个',
      replaceOne: '替换',
      replaceAll: '全部替换',
      compareTitle: '本地与远端对比',
      compareOnlyLocal: '仅本地存在',
      compareOnlyRemote: '仅远端存在',
      compareChanged: '大小或时间不同',
      compareNone: '无',
      compareTruncated: '文件过多，对比结果已截断（最多 4000 个文件 / 12 层）',
      compareFailed: '对比失败',
      ctxCompare: '与本地对比…',
      ctxTerminalHere: '在此打开终端',
      ctxTransferSelected: '传输所选的 {{count}} 项',
      ctxDeleteSelected: '删除所选的 {{count}} 项',
      deleteManyTitle: '批量删除',
      deleteManyMessage: '确定删除所选的 {{count}} 个项目吗？此操作不可撤销。',
      dropNeedsDesktop: '当前浏览器无法读取被拖入文件的路径，请在 DSH 桌面窗口中拖拽',
      dropImported: '已导入 {{count}} 个文件',
      dropSkipped: '{{count}} 个文件被跳过（过大或不是普通文件）',
      dropDirUnsupported: '暂不支持把远程目录拖拽到本地，请使用右键「传输」',
      dropLocalDirUnsupported: '暂不支持把本地目录拖拽到远端，请使用右键「传输」',
      sheetTruncated: '仅显示前 {{rows}} 行 × {{cols}} 列',
      sheetMore: '工作表较多，仅显示前 20 个',
      noCredential: '缺少凭据',
      needPassword: '需要密码',
      sshPassword: 'SSH 密码',
      sshPasswordPlaceholder: '输入这台主机的密码',
      sshPasswordHint: '密码只保存在本机（DSH 数据目录的 ssh-credentials.json），只有本插件读取；不需要安装 SSH Manager 插件。',
      sshPasswordStored: '已保存密码，留空则保持不变',
      sshPasswordStoredHint: '已保存密码。想更换就重新输入，留空则继续使用原密码。',
      sshPasswordRequired: '请先在下面填写这台 SSH 主机的密码',
      sshVerify: '验证密码',
      sshVerifying: '验证中…',
      sshPasswordOk: '密码可用，可以继续创建。',
      sshPasswordFailed: '验证失败：',
      staleHost: 'DSH 的插件进程仍在运行旧版代码，请完全退出并重启 DSH 后再试',
      sourceManagerShort: 'SSH',
      linkedGroup: '联动工作区',
      linkedEmpty: '还没有联动工作区。联动工作区会把本地目录与远端目录配对，会话可直接编辑远端文件。',
      linkedName: '联动工作区',
      localPathLabel: '本地目录',
      remotePathLabel: '远端目录',
      mirrorLabel: '镜像存档（.remote）',
      mirrorHint: '把读取/保存过的远端文件归档到本地 .remote；开启后每 5 分钟自动检查一次远端与 .remote 的差异并修复。',
      mirrorOn: '镜像开启',
      mirrorOff: '镜像关闭',
      initialSyncHint: '创建后可用「同步」把远端文件归档到 .remote（最多 500 个文件 / 50 MB）。',
      sync: '同步',
      syncing: '同步中…',
      syncDone: '已同步 {{files}} 个文件（{{size}}）',
      syncSkipped: '{{n}} 项跳过',
      removeLinked: '移除联动',
      removeLinkedOnly: '仅移除联动',
      removeLinkedAndWorkspace: '同时移除工作区',
      removeLocalState: '删除 .local 与 .remote',
      removeWorkspaceHint: '「同时移除工作区」会把该本地目录从 DSH 工作区列表移除（会话保留，显示在未分组下）。',
      openWorkspace: '打开工作区',
      workspaceMissing: '工作区未注册',
      workspaceRegister: '注册为工作区',
      workspaceRegistered: '已注册为工作区',
      conflictDropTitle: '目标已存在',
      conflictOverwrite: '覆盖',
      conflictKeepBoth: '保留两者',
      conflictCancel: '取消',
      compareLocalMissing: '本地没有对应目录，远端独有的文件无法对比',
      compareTruncatedRemote: '远端条目过多，对比只覆盖前 4000 项',
      compareTruncatedLocal: '本地条目过多，对比只覆盖前 4000 项',
      comparePush: '推送到远端',
      comparePull: '拉取到本地',
      comparePushed: '已推送 {{name}}',
      comparePulled: '已拉取 {{name}}',
      dropSameSide: '同一工作区内请使用「移动到…」；拖拽只用于本地与远端之间',
      searchModeName: '文件名',
      searchModeContent: '内容',
      searchPlaceholderContent: '在文件内容中搜索…',
      queueRetry: '重试',
      rowModifiedAt: '修改于 {{when}}',
      ctxRenameSelected: '批量重命名所选的 {{count}} 项…',
      renameManyTitle: '批量重命名 {{count}} 项',
      renameManyPattern: '按序号',
      renameManyReplace: '查找替换',
      renameManyPrefix: '前缀',
      renameManyStart: '起始序号',
      renameManyPad: '序号位数',
      renameManyFind: '查找',
      renameManyReplaceWith: '替换为',
      renameManyEmpty: '（名称不能为空）',
      renameManyConflict: '有重名，先调整规则再重命名',
      renameManyApply: '重命名 {{count}} 项',
      renameManyDone: '已重命名 {{count}} 项',
      queueCancel: '取消',
      queueProgress: '已传 {{files}} 个 · {{size}}',
      queueCancelling: '正在取消…',
      queueCancelled: '已取消（已传 {{files}} 个）',
      shortcutWebNote: 'Web GUI 中 Ctrl+W、Ctrl+Tab 由浏览器占用，请在 DSH 桌面端使用这些快捷键。',
      themeTitle: '编辑器主题',
      themeHint: '远程文件编辑器的配色；主题只影响本插件的远程文件视图。',
      themeDark: '深色',
      themeLight: '浅色',
      themeSaved: '主题已保存',
    themeActiveNow: '当前生效',
    settingsTabTitle: '联动工作区设置',
    settingsTabDesc: '主题、远端命令执行、SSH 信任、额外根目录与端口转发，浏览器里也能改。',
      themeModeTitle: '显示模式',
      themeModeHint: '系统模式跟随 DSH 当前的浅色/深色主题；浅色/深色模式强制使用对应配色。',
      themeModeSystem: '系统',
      themeModeLight: '浅色',
      themeModeDark: '深色',
      themeModeSystemDesc: '跟随 DSH',
      themeModeLightDesc: '强制浅色',
      themeModeDarkDesc: '强制深色',
      themeSpecific: '指定主题',
      themeSpecificHint: '选择具体主题会切换到对应的浅色/深色模式。',
      themeModeSaved: '主题模式已保存',
      openFileTitle: '打开文件',
      openFileHint: '从工作区目录树中选择文件',
      toggleDirectory: '开启/关闭联动工作区目录面板',
      closeFile: '关闭文件标签',
      openFileTabs: '已打开的文件',
      resizeDirectory: '拖动调整目录面板宽度；双击恢复默认宽度',
      docPreview: '预览',
      docEdit: '编辑',
      exportPdf: '导出 PDF',
      docPages: '页',
      docRotate: '旋转 90°',
      docDeletePage: '删除当前页',
      docParagraph: '段落',
      docTable: '表格',
      docSheet: '工作表',
      docSlide: '幻灯片',
      docPageOf: '第 {{page}} / {{total}} 页',
      docExportDone: '已导出 PDF：{path}',
      docRenderEmpty: '这一页没有渲染出内容，点「重新加载」再试一次。',
      docPageView: '逐页视图',
      docRenderedView: '渲染视图',
      recentTitle: '最近打开',
      recentEmpty: '还没有打开过文件',
      recentClear: '清空列表',
      closeOthers: '关闭其它（保留未保存的）',
      closeAllFiles: '全部关闭（保留未保存的）',
      tabMenuUnsaved: '未保存：{{names}}（不会被关闭）',
      allTabs: '全部标签',
      noOpenFiles: '没有打开的文件',
      more: '更多',
      locateInTree: '在目录树中定位',
      outline: '目录',
      closeOutline: '关闭目录',
      tabCrashed: '这个标签页渲染时出错了。点「重试」可以重新渲染，或关掉它再从「+」打开。',
      docPreviewFailed: '预览失败',
      previewTooLarge: '这个文件太大（{{chars}} 字符，上限 {{limit}}），没有生成预览；可以在编辑器里查看，或下载后用别的工具打开。',
      previewTooLargeBytes: '这个文件太大（{{bytes}}），没有生成预览；可以在编辑器里查看，或下载后用别的工具打开。',
      fileGone: '这个文件已不在远端（可能被重命名或删除），已关闭它的标签并刷新目录。',
      outsideNote: '这个路径在工作区之外，插件还没有读取它的权限。',
      outsideAddRoot: '把 {{dir}} 加入额外根目录并打开',
      outsideBadge: '工作区外',
      outsideBinary: '二进制文件，无法在这里预览（{{size}}）。',
      outsideReload: '重新加载',
      outsideCopyPath: '复制绝对地址',
      outsideLoadMore: '加载更多',
      outsideShown: '已显示 {{shown}}，共 {{total}}',
      outsideMtime: '修改于 {{when}}',
      outsideCeiling: '已达到 {{size}} 的读取上限，剩下的内容请下载后查看。',
      outsideDownload: '下载到默认文件夹',
      outsideDownloading: '下载中…',
      outsideReveal: '打开所在文件夹',
      imageBroken: '图片数据无法解码，请下载后查看。',
      searchOutsideDropped: '还有 {{count}} 个额外根目录没有扫（上限 5 个）。',
      outsideDownloaded: '已下载到 {{path}}',
      tabsFull: '文件标签位已满（{{count}} 个）。先关掉一个再点。',
    linkOutside: '这个链接指向工作区之外，没有打开：{{path}}',
    linkFolder: '这是文件夹链接，这里只打开文件：{{path}}',
      linkedTitle: '联动工作区',
      linkedHint: '本地目录与远端目录成对出现：DSH 会话在该本地目录中工作，并通过 linked_workspace 工具直接编辑远端文件。',
      localFlow: '本地目录',
      linkedFlow: '远程联动',
      localFlowHint: '选择一个已有的本地文件夹，或新建一个普通 DSH 工作区。',
      linkedFlowHint: '本地目录会成为 DSH 工作区；远端目录的文件可在该工作区的会话中直接编辑。',
      useLocalDir: '使用此目录',
      useLocalDirHint: '该目录将注册为 DSH 工作区。',
      newFolder: '新建文件夹',
      folderName: '文件夹名称',
      folderCreated: '文件夹已创建',
      nativePicker: '使用系统选择器',
      pickFolder: '选择文件夹',
      pathEdited: '路径',
      localBrowserHint: '只显示文件夹；.git、node_modules 等已隐藏。',
      emptyFolder: '没有子文件夹',
      cannotUseDir: '请选择目录',
      splitHint: '点击左侧文件在右侧分栏中打开',
      closeEditor: '关闭分栏',
      openInTab: '在标签中打开',
      linkedBadge: '本地 ⇄ 远端',
      linkedChip: '联动',
      remoteChip: '远程',
      remoteGroup: '远程工作区',
      remoteEmpty: '还没有远程工作区。远程工作区会让会话直接运行在 SSH 主机的目录里，本地不落任何项目文件。',
      remoteTitle: '远程工作区',
      remoteHint: '会话运行在远端目录：DSH 不在本地创建项目文件，模型通过 remote_workspace 与 linked_workspace 工具读写远端。',
      addRemote: '添加远程工作区',
      createRemote: '创建远程工作区',
      remoteTabTitle: '远程工作区目录',
      remoteTabDesc: '远程工作区的远端目录；点击文件在新标签页打开。',
      remotePlaceholderLabel: '本地占位目录',
      remotePlaceholderHint: '占位目录只用于把工作区注册进 DSH，不会同步任何远端文件；请不要在里面存放项目文件。',
      remoteCreateFailed: '创建远程工作区失败',
      remoteUpdateFailed: '重命名远程工作区失败',
      remoteRemoveFailed: '移除远程工作区失败',
      remoteRemoved: '已移除远程工作区',
      removeRemote: '移除远程工作区',
      remoteRemoveHint: '只移除记录与占位目录，不会删除远端文件。',
      remoteSessionHint: '在该工作区下新建会话即可直接使用远端目录。',
      flowRemote: '远程工作区',
      flowRemoteDesc: '会话运行在远端目录，本地只保留一个占位目录',
      localSideMissing: '该工作区没有本地目录',
      remoteWorkspacesFailed: '读取远程工作区失败',
      openTree: '打开目录树',
      testConnection: '测试连接',
      testFailed: '连接失败',
      rename: '重命名',
      pathLocalShort: '本地',
      pathRemoteShort: '远端',
      flowTitle: '添加工作区',
      flowLocal: '本地工作区',
      localDirStep: '1. 本地目录',
      nameStep: '2. 工作区名称',
      flowLinked: '联动工作区（本地 ⇄ 远端）',
      flowLocalDesc: '选一个本地目录并命名，作为普通 DSH 工作区',
      flowLinkedDesc: '配对本地目录与远端目录，会话可直接编辑远端文件',
      selectRemoteDir: '选择远端目录',
      selectLocalDir: '选择本地目录',
      mirrorCreate: '创建后镜像远端文件到 .remote（默认关闭）',
      workspaceNameOptional: '名称（可选）',
      creatingWorkspace: '正在创建…',
      createFailed: '创建失败',
      wsFlowBusy: '正在创建工作区…',
      nothingChosen: '请先选择路径',
      toggleShowHidden: '显示隐藏文件夹',
      showHidden: '显示隐藏',
      pickDifferent: '换一个',
      fileType: '文件类型',
      allFiles: '所有文件',
      localGroup: '本地目录',
      switchTree: '切换文件树',
      modeAllFiles: '所有文件',
      modeChanged: '已更改的文件',
      modeChanges: '所有更改',
      searchInFiles: '在文件中搜索',
      searchPlaceholder: '在文件中搜索…',
      searchHint: '输入至少 2 个字符',
      searchEmpty: '没有匹配的文件',
      searchResults: '搜索结果',
      openOptions: '打开选项菜单',
      openWithTitle: '打开方式',
      openWithEditor: '编辑器',
      openWithSystem: '系统默认应用',
      openWithCopy: '复制路径',
      openModeSaved: '打开方式已保存',
      autoSaveTitle: '自动保存',
      autoSaveHint: '编辑停顿约 1 秒后自动保存；关闭后请按 Ctrl+S 手动保存。',
      autoSaveLabel: '开启自动保存',
      autoSaveSaved: '自动保存设置已保存',
      syncTitle: '把本地改动推回远端',
      syncNeedsLinked: '只有联动工作区有本地目录可以推送',
      syncSummary: '新增 {{added}} · 修改 {{changed}} · 冲突 {{conflict}} · 远端已删 {{removed}}',
      syncNothing: '本地与远端一致，没有需要推送的文件。',
      syncTruncated: '文件太多，只比较了前 {{max}} 个；请先清理或分批推送。',
      syncSkipped: '跳过了 {{count}} 个（过大或无法读取）。',
      syncAdded: '新增',
      syncChanged: '修改',
      syncConflict: '冲突',
      syncRemoved: '远端已删',
      syncMore: '还有 {{count}} 个未列出…',
      syncPushSkip: '推送（跳过冲突）',
      syncPushOverwrite: '推送并覆盖冲突',
      syncPushing: '正在推送…',
      syncPushed: '已推送 {{pushed}} 个文件',
      syncConflictLeft: '{{count}} 个冲突未处理',
      ctxPushThis: '推送到远端',
      ctxPushSelected: '推送所选的 {{count}} 项到远端',
      syncOnlyConflict: '只看冲突',
      syncLocalTime: '本地 {{when}}',
      syncRemoteTime: '远端 {{when}}',
      syncMaxFiles: '最多比较',
      syncTruncatedHint: '可提高上限或缩小范围。',
      syncDeleteRemote: '删除远端文件',
      syncDeleteRemoteDone: '已在远端删除 {{count}} 个文件',
      syncDeleteRemoteFailed: '{{count}} 个删除失败',
      historyTitle: '传输与推送历史',
      historyEmpty: '还没有记录。',
      historyPush: '推送',
      historyToRemote: '本地 → 远端',
      historyToMirror: '远端 → 镜像',
      historyDetail: '{{files}} 个文件 · {{size}}',
      autoPushChip: '自动推送',
      autoPushChipTitle: '已开启：本地静止 {{debounce}} ms 后推送',
      autoPushChipLast: '最近一次 {{when}}',
      autoPushOn: '已开启：本工作区的本地改动会自动推回远端',
      autoPushOff: '已关闭：本工作区的改动不会自动推回远端',
      execWorkspacesShow: '展开（已选 {{count}} 个）',
      execWorkspacesHide: '收起',
      knownKeysShow: '展开（{{count}} 条）',
      knownKeysHide: '收起',
      knownKeysCount: '{{count}} 条已知主机密钥',
      reconnect: '重新连接',
      reconnecting: '正在连接…',
      reconnectOk: '已重新连接',
      reconnectFail: '连接失败：{{reason}}',
      autoPushTitle: '自动推回远端',
      autoPushLabel: '开启自动推送',
      autoPushWarn: '开启后，本地目录里保存的文件会在停止编辑约 1.5 秒后自动写回远端；如果同一文件在远端也被改过，会保留远端版本（不覆盖）。',
      autoPushConfirm: '我明白，开启自动推送',
      autoPushCancel: '先不开',
      autoPushIncludeLabel: '只推送这些路径（每行一个，支持 *）',
      autoPushExcludeLabel: '不要推送这些路径（每行一个，支持 *）',
      autoPushDebounceLabel: '停止编辑后等待（毫秒）',
      autoPushSaved: '自动推送设置已保存',
      sshTrustTitle: 'SSH 信任与编码',
      sshTrustHint: '默认信任第一次连接看到的主机密钥（TOFU）；选「严格」后，没见过的主机一律拒绝。远端命令输出按下面的编码解码，中文 Windows 服务器常需要 GBK。',
      hostKeyPolicyLabel: '主机密钥策略',
      hostKeyPolicyTofu: '信任首次连接（TOFU）',
      hostKeyPolicyStrict: '只连接见过的主机（严格）',
      outputEncodingLabel: '远端命令输出编码',
      outputEncodingUtf8: 'UTF-8（大多数 Linux）',
      outputEncodingGbk: 'GBK（中文 Windows）',
      knownKeysTitle: '已知主机密钥',
      knownKeysEmpty: '还没有记录任何主机密钥。',
      forgetHostKey: '忘记',
      forgotHostKey: '已忘记 {{authority}} 的主机密钥',
      sshTrustSaved: 'SSH 设置已保存',
      extraRootsTitle: '额外根目录',
      extraRootsHint: '每行一个绝对路径前缀。默认情况下，模型只能在当前工作区内读写；把共享盘之类的前缀加到这里，模型才能用 read_outside / write_outside / list_outside 访问，每次访问都会写进审计日志。',
      extraRootsPlaceholder: '/shared_data_ssd1/huangjh',
      extraRootsSaved: '已保存 {{count}} 个前缀',
      forwardTitle: '端口转发',
      forwardHint: '把远端服务（TensorBoard、Jupyter 等）映射到本机 127.0.0.1 的端口，开好后点开 URL 就能在浏览器里看。',
      forwardHostLabel: '主机',
      forwardRemoteLabel: '远端地址（host:port）',
      forwardLocalLabel: '本机端口（留空自动分配）',
      forwardAdd: '开一条隧道',
      forwardStop: '停止',
      forwardOpen: '打开',
      forwardStuck: '端口被占用，未监听',
      forwardStuckHint: '本机端口被占用，重启 Host 时没能恢复；点「停止」删掉它，再重新开一条即可。',
      forwardEmpty: '还没有隧道。',
      forwardAdded: '隧道已开启：{{url}}',
      forwardStopped: '隧道已停止',
      execTitle: '远端命令执行',
      execHint: '默认关闭。开启后，会话里的模型可以通过 linked_workspace 的 exec 动作在远端跑命令；只对下面勾选的主机/工作区生效，每次尝试（含被拒）都记进审计日志。',
      execEnabledLabel: '允许在远端执行命令',
      execWarn: '命令会以你的 SSH 账号身份在远端运行，请只对可信主机开启。',
      execHostsTitle: '允许的主机',
      execHostsEmpty: '没有可用的 SSH 主机',
      execWorkspacesTitle: '允许的工作区（第二层）',
      execWorkspacesHint: '留空表示上一步勾选的主机全部放行；勾选后只允许这些工作区。',
      execTimeoutLabel: '默认超时（秒）',
      execOutputLabel: '输出上限（字符）',
      execAuditOpen: '打开审计日志',
      execSaved: '远端命令执行设置已保存',
      shortcutTitle: '常用快捷键',
      shortcutShow: '展开（{{count}} 条）',
      shortcutHide: '收起',
      listTimedOut: '加载超时，点击重试',
      shortcutHint: '与 VS Code 类似的默认快捷键；macOS 上把 Ctrl 换成 ⌘。',
      shortcutSave: '保存当前文件',
      shortcutClose: '关闭当前文件',
      shortcutSwitch: '切换文件标签',
      shortcutDirectory: '显示/隐藏目录面板',
      shortcutSearch: '在文件中搜索',
      terminalRemote: '打开远程终端',
      terminalLocal: '打开本地终端',
      terminalOpened: '已打开终端',
      terminalOpenFailed: '打开终端失败',
      dirtyCloseTitle: '文件尚未保存',
      dirtyCloseMessage: '「{{name}}」有未保存的修改。关闭前要保存吗？',
      dirtyCloseSave: '保存并关闭',
      dirtyCloseDiscard: '不保存关闭',
      saveFailed: '保存失败，文件未关闭',
      noChanges: '没有检测到更改',
      notGitRepo: '该目录不是 Git 仓库',
      changesRemote: '远端更改',
      changesLocal: '本地更改',
      changedFiles: '已更改的文件',
      noLocalDir: '该工作区没有本地目录',
      remoteTree: '远程目录',
      localTree: '本地目录',
      openFailed: '打开失败',
      copyPathDone: '已复制路径',
      addressCopied: '已复制：{{address}}',
      mirrorAutoHint: '开启后每 5 分钟自动检查远端与 .remote 的差异并修复。',
      ctxTransfer: '传输（下载到 .remote）',
      ctxTransferLocal: '传输（到远程目录）',
      ctxDownload: '下载到默认文件夹',
      ctxDownloadTo: '另存到文件夹…',
      ctxQueue: '队列',
      ctxOpen: '打开',
      ctxNotepad: '用记事本打开副本（不回写）',
      ctxCopy: '复制',
      ctxPaste: '粘贴',
      ctxCopyPath: '复制绝对地址',
      remoteRefSection: '远程文件与文件夹',
      ctxRename: '重命名',
      ctxDelete: '删除',
      ctxChmod: '更改权限',
      ctxNew: '新建',
      ctxNewFolder: '新建文件夹',
      ctxNewFile: '新建文件',
      ctxProperties: '属性',
      queueTitle: '传输队列',
      queueEmpty: '队列为空；右击远端或本地文件选择「传输」即可加入。',
      queueQueued: '等待中',
      queueRunning: '传输中',
      queueDone: '完成',
      queueFailed: '失败',
      transferDone: '已传输 {{files}} 个文件（{{size}}）',
      transferTruncated: '（达到上限，未全部传输）',
      downloadDone: '已下载到 {{path}}',
      downloadCount: '{{files}} 个文件（{{size}}）',
      downloadTruncated: '达到上限，未全部下载',
      downloadSkipped: '跳过 {{count}} 个（超过 20 MB）',
      downloadManyDone: '已下载 {{count}} 项，共 {{files}} 个文件（{{size}}）',
      downloadFailed: '{{count}} 项失败',
      ctxDownloadSelected: '下载所选的 {{count}} 项',
      ctxCopySsh: '复制 ssh 命令',
      sshCopied: '已复制 ssh 命令',
      searchRecent: '最近搜索',
      editorNextHit: '下一个命中（Ctrl+↓）',
      transferHistoryTitle: '最近的传输',
      transferHistoryEmpty: '还没有传输记录。',
      diskFree: '可用 {{free}}（已用 {{percent}}%）',
      diskUnavailable: '磁盘信息不可用',
      renameTitle: '重命名',
      renameLabel: '新名称',
      deleteTitle: '确认删除',
      deleteMessage: '删除「{{name}}」？此操作不可撤销。',
      deleteConfirm: '删除',
      newFolderTitle: '新建文件夹',
      newFileTitle: '新建文件',
      nameLabel: '名称',
      chmodTitle: '更改权限',
      chmodLabel: '八进制权限（如 644 / 0755）',
      chmodLabelDir: '目录权限（需要含 7 才有进入权限，如 755）',
      propsTitle: '属性',
      propsName: '名称',
      propsPath: '路径',
      propsType: '类型',
      propsSize: '大小',
      propsMtime: '修改时间',
      propsMode: '权限',
      propsDir: '文件夹',
      propsFile: '文件',
      copiedEntry: '已复制，可在目标文件夹粘贴',
      pasteDone: '粘贴完成',
      newDone: '已创建',
      renameDone: '已重命名',
      deleteDone: '已删除',
      chmodDone: '权限已更新',
      actionFailed: '操作失败',
      permissionHint: '（目录可能缺少执行位：用「更改权限」改回 755 即可恢复）',
      close: '关闭',
      confirm: '确定',
      queueClear: '清空已完成',
      queueRetryAll: '全部重试失败项（{{count}}）',
      tooManyTabs: '同时打开的文件标签已达上限（12 个），请先关闭一些标签。',
      transferSelected: '传输所选文件/文件夹',
      transferNeedsLinked: '传输只在联动工作区可用（远端 → 本地）',
      selectFirst: '先在目录树中选择一个远端文件或文件夹。',
      showHidden: '显示以 . 开头的文件',
      hideHidden: '不显示以 . 开头的文件',
      sortName: '名称',
      sortMtime: '时间',
      sortTitle: '文件夹优先；点按切换排序：名称 / 最新在前',
      linkBroken: '链接已失效',
      downloadToTitle: '选择下载位置',
      ctxPruneBroken: '删除失效的链接',
      pruneBrokenNone: '这个文件夹里没有失效的链接',
      syncStarting: '正在启动同步…',
      syncRunning: '同步中：{{files}} 个文件 / {{size}}',
      syncDone2: '同步完成：{{files}} 个文件（{{size}}）',
      syncCancelled: '同步已取消',
      syncFailed: '同步失败',
      syncCancel: '取消同步',
      syncTruncated: '已达到上限，剩余文件未同步',
      sideRemote: '远端',
      sideLocal: '本地',
      changedCount: '{{n}} 个',
      refreshTree: '刷新目录',
    };

    var EN = {
      settingsNav: 'Linked workspaces',
      revealSection: 'Where the last artifact opens',
      revealHint: 'Side used when a chat artifact (screenshot, chart, generated file) is opened from the conversation. Remote workspaces only have the remote side.',
      revealSideRemote: 'Prefer the remote tree',
      revealSideLocal: 'Prefer the local tree',
      locateArtifact: 'Locate last artifact',
      revealOutside: 'This file is not inside any linked or remote workspace directory: {{path}}',
      revealOpenTree: 'Reveal in the tree',
      artifactNone: 'No artifact to locate in this chat yet',
      artifactNoSession: 'This session is not available, so the artifact cannot be located',
      revealMissing: 'No workspace-relative path for this file; the real path was copied: {{path}}',
      revealCopied: 'Remote path copied: {{path}}',
      title: 'Linked & remote workspaces',
      welcomeEyebrow: 'DSH-LINKED-WORKSPACE',
      welcomeTitle: 'Welcome to the linked-workspaces plugin',
      welcomeLead: 'Bring a folder on an SSH host into DSH: pair it with a local folder as a linked workspace, or run sessions straight inside the remote folder. Sessions can read and edit the remote code.',
      welcomeCreate: 'Create a linked or remote workspace',
      welcomeCreateWhere: 'Settings → “Linked workspaces”, or “Add workspace” in the left column',
      welcomeBrowse: 'Browse remote files in the right sidebar',
      welcomeBrowseWhere: 'Tab bar “+” → “Linked workspace directory” or “Remote workspace directory”',
      welcomeTools: 'Let the model read and write remote code',
      welcomeToolsWhere: 'Just ask in a session; the model uses the linked_workspace tool',
      welcomePassword: 'No SSH Manager needed',
      welcomePasswordWhere: 'Type the SSH password when adding a workspace; it stays on this machine',
      welcomeStar: '★ Star the repo',
      welcomeDone: 'Got it',
      welcomeReplay: 'Show the welcome card again',
      intro: 'Turn an SSH connection into a workspace: a linked workspace pairs a local folder with a remote folder, and a remote workspace runs sessions directly inside the remote folder. Either way sessions can read, search and edit remote files.',
      addWorkspace: 'Add workspace',
      addLinked: 'Add linked workspace',
      createLinked: 'Create linked workspace',
      addShort: 'Add',
      refresh: 'Refresh',
      open: 'Open',
      openSidebar: 'Open sidebar',
      test: 'Test',
      remove: 'Remove',
      confirmRemove: 'Confirm remove',
      removeHint: 'Removes the record only; remote files stay untouched.',
      emptyTitle: 'No workspace to browse yet',
      emptyBody: 'Create a linked or remote workspace in Settings → Connections, or from “Add workspace” on the left.',
      emptyHint: 'No SSH connections found. Add a host in the Side card’s SSH Tunnel panel first.',
      stepHost: '1. Choose an SSH connection',
      stepPath: '2. Remote directory',
      stepLocalPath: '3. Local directory',
      stepName: '4. Workspace name',
      remoteStepName: '3. Workspace name',
      pathPlaceholder: '/home/you/project',
      localPathPlaceholder: 'C:\\Users\\you\\projects\\demo',
      localPathRequired: 'Choose or enter a local directory first',
      namePlaceholder: 'Defaults to the directory name',
      browse: 'Browse…',
      browsing: 'Browsing…',
      useThisDir: 'Use this directory',
      parentDir: 'Parent',
      home: 'Home',
      cancel: 'Cancel',
      back: 'Back',
      create: 'Create',
      creating: 'Connecting and validating…',
      loading: 'Loading…',
      retry: 'Retry',
      connected: 'Connected',
      idle: 'Not connected',
      errorState: 'Connection error',
      disconnected: 'Connection lost',
      testOk: 'Connection OK',
      testFail: 'Connection failed',
      testRunning: 'Testing…',
      saved: 'Saved',
      saving: 'Saving…',
      save: 'Save',
      reload: 'Reload',
      conflictTitle: 'The remote file changed',
      conflictBody: 'Reload before saving, or overwrite the remote file anyway.',
      forceSave: 'Force save',
      dirty: 'Unsaved changes',
      readOnly: 'Read-only',
      binaryFile: 'This is a binary file; editing it in the sidebar is not supported yet.',
      tooLarge: 'File too large ({{size}}); editing it in the sidebar is not supported yet.',
      truncated: 'Content truncated',
      fileLoadError: 'Cannot open the file',
      imageLoadError: 'Cannot preview this image',
      imageZoomIn: 'Zoom in',
      imageZoomOut: 'Zoom out',
      imageFit: 'Fit to window',
      imageActualSize: 'Actual size',
      htmlLoadError: 'Cannot preview this page',
      htmlPreviewTooLarge: 'This file is {{size}}, above the {{limit}} preview limit. Download it to the default folder and open it in a browser.',
      htmlPreviewBinary: 'This is a binary file, so it cannot be previewed as a page.',
      htmlSandboxed: 'Sandboxed preview (scripts run, no access to the DSH UI)',
      previewOnly: 'Image preview',
      csvTable: 'Table',
      csvSource: 'Source',
      csvEmpty: 'No rows to show',
      csvTruncated: 'Showing the first 20000 rows only (text mode shows the rest)',
      moveTitle: 'Move to…',
      moveMessage: 'Choose the destination folder for "{{name}}"',
      moveMessageMany: 'Choose the destination folder for these {{count}} items',
      moveDone: 'Moved',
      moveDoneCount: 'Moved {{count}} items',
      moveDirty: 'This file has unsaved changes; save or close it before moving',
      moveFailed: 'Move failed',
      moveHint: 'Open the destination folder, then click “Use this directory”',
      ctxMove: 'Move to…',
      ctxMoveSelected: 'Move selected ({{count}})…',
      noWorkspace: 'This remote workspace no longer exists. Add it again.',
      noTarget: 'No workspace to browse. Create one in Settings → Connections, or click “Add workspace” on the left.',
      treeEmpty: 'Empty directory',
      sourceManager: 'SSH Manager',
      sourceConfig: '~/.ssh/config',
      tabTitle: 'Linked Workspaces',
      tabDesc: 'Remote and local trees of linked workspaces; files open in a new tab.',
      fileTabTitle: 'Remote file',
      connecting: 'Connecting to the remote host…',
      needsSidebar: 'dsh-better-sidebar was not detected, so the sidebar pages cannot register. Install and enable it to browse remote files.',
      hostsFailed: 'Could not read SSH connections',
      workspacesFailed: 'Could not read remote directories',
      linksFailed: 'Could not read linked workspaces',
      settingsFailed: 'Could not read settings',
      addFailed: 'Could not add the workspace',
      addLinkedFailed: 'Could not create the linked workspace',
      openFailed: 'Could not open',
      diskHint: 'Absolute path starting with /',
      lineCount: 'lines',
      nameLabel: 'Name',
      hostLabel: 'Host',
      pathLabel: 'Path',
      statusLabel: 'Status',
      latency: 'Latency',
      countSuffix: '',
      noEntries: 'Empty directory',
      loadMore: 'Load more ({{count}} left)',
      loadMoreShort: 'Load more',
      pickerTruncated: 'Too many entries; only the first {{count}} are shown. Type a path directly.',
      filterPlaceholder: 'Filter by name…',
      filterEmpty: 'No entries match the current filter',
      searchTruncated: 'Too many results; showing the first 200. Narrow the query.',
      searchTruncatedFiles: 'Too many files were scanned; results are incomplete. Narrow the folder or the query.',
      searchTruncatedBytes: 'The byte budget ran out; results are incomplete. Narrow the folder.',
      searchTruncatedDeadline: 'The search timed out; results are incomplete. Narrow the folder or the query.',
      searchCase: 'Match case',
      searchRegex: 'Regular expression',
      searchScopeAll: 'Whole workspace',
      searchScopeHere: 'Current folder only',
      searchIncludeIgnored: 'Also search usually ignored folders (.git stays out)',
      searchFilesOnly: 'List file names only (no matching lines)',
      searchOutside: 'Also search the extra roots (up to 5)',
      searchStop: 'Stop',
      searchStats: 'Scanned {{files}} files · {{size}}',
      searchStatsSkipped: '{{count}} skipped',
      searchFilterLabel: 'Filter results by side',
      searchFilterAll: 'All',
      searchFileHits: '{{count}} hits',
      ctxCopyReference: 'Copy relative address',
      referenceCopied: 'Copied {{reference}}',
      searchScopeLabel: 'Scope: {{scope}}',
      findPlaceholder: 'Find…',
      replacePlaceholder: 'Replace with…',
      findCounter: '{{index}} / {{total}}',
      findNoMatch: 'No match',
      findNext: 'Next match',
      findPrev: 'Previous match',
      replaceOne: 'Replace',
      replaceAll: 'Replace all',
      compareTitle: 'Local vs remote comparison',
      compareOnlyLocal: 'Local only',
      compareOnlyRemote: 'Remote only',
      compareChanged: 'Different size or time',
      compareNone: 'None',
      compareTruncated: 'Too many files; the comparison was truncated (4000 files / 12 levels).',
      compareFailed: 'Comparison failed',
      ctxCompare: 'Compare with local…',
      ctxTerminalHere: 'Open terminal here',
      ctxTransferSelected: 'Transfer selected ({{count}})',
      ctxDeleteSelected: 'Delete selected ({{count}})',
      deleteManyTitle: 'Delete multiple',
      deleteManyMessage: 'Delete the {{count}} selected items? This cannot be undone.',
      dropNeedsDesktop: 'This browser cannot read dropped file paths; drag files in the DSH desktop window',
      dropImported: 'Imported {{count}} file(s)',
      dropSkipped: '{{count}} file(s) skipped (too large or not a regular file)',
      dropDirUnsupported: 'Dropping a remote folder onto local is not supported yet; use Transfer instead',
      dropLocalDirUnsupported: 'Dropping a local folder onto remote is not supported yet; use Transfer instead',
      sheetTruncated: 'Showing the first {{rows}} rows × {{cols}} columns',
      sheetMore: 'Showing the first 20 worksheets only',
      noCredential: 'No credentials',
      needPassword: 'Password needed',
      sshPassword: 'SSH password',
      sshPasswordPlaceholder: 'Enter the password for this host',
      sshPasswordHint: 'Stored on this machine only (ssh-credentials.json in the DSH data directory) and read by this plugin. The SSH Manager plugin is not required.',
      sshPasswordStored: 'Password stored — leave empty to keep it',
      sshPasswordStoredHint: 'A password is already stored. Type a new one to replace it, or leave empty to keep it.',
      sshPasswordRequired: 'Enter the password for this SSH host below first',
      sshVerify: 'Check password',
      sshVerifying: 'Checking…',
      sshPasswordOk: 'The password works — you can create the workspace now.',
      sshPasswordFailed: 'Check failed:',
      staleHost: 'The plugin host is still running older code; quit and restart DSH, then retry',
      sourceManagerShort: 'SSH',
      linkedGroup: 'Linked workspaces',
      linkedEmpty: 'No linked workspaces yet. A linked workspace pairs a local folder with a remote folder so sessions can edit remote files directly.',
      linkedName: 'Linked workspace',
      localPathLabel: 'Local directory',
      remotePathLabel: 'Remote directory',
      mirrorLabel: 'Mirror archive (.remote)',
      mirrorHint: 'Archives remote files into the local .remote folder; when enabled, differences are checked and repaired every 5 minutes.',
      mirrorOn: 'Mirror on',
      mirrorOff: 'Mirror off',
      initialSyncHint: 'After creation, “Sync” archives the remote tree into .remote (up to 500 files / 50 MB).',
      sync: 'Sync',
      syncing: 'Syncing…',
      syncDone: 'Synced {{files}} files ({{size}})',
      syncSkipped: '{{n}} skipped',
      removeLinked: 'Remove link',
      removeLinkedOnly: 'Remove link only',
      removeLinkedAndWorkspace: 'Remove workspace too',
      removeLocalState: 'Delete .local and .remote',
      removeWorkspaceHint: '“Remove workspace too” also removes the local folder from the DSH workspace list (sessions stay, shown under ungrouped).',
      openWorkspace: 'Open workspace',
      workspaceMissing: 'Workspace not registered',
      workspaceRegister: 'Register as workspace',
      workspaceRegistered: 'Registered as workspace',
      conflictDropTitle: 'Target already exists',
      conflictOverwrite: 'Overwrite',
      conflictKeepBoth: 'Keep both',
      conflictCancel: 'Cancel',
      compareLocalMissing: 'The local folder has no counterpart here; remote-only entries cannot be compared',
      compareTruncatedRemote: 'Too many remote entries; the comparison covers the first 4000',
      compareTruncatedLocal: 'Too many local entries; the comparison covers the first 4000',
      comparePush: 'Push to remote',
      comparePull: 'Pull to local',
      comparePushed: 'Pushed {{name}}',
      comparePulled: 'Pulled {{name}}',
      dropSameSide: 'Within one side, use “Move to…”; dragging is for local ↔ remote only',
      searchModeName: 'Name',
      searchModeContent: 'Content',
      searchPlaceholderContent: 'Search file contents…',
      queueRetry: 'Retry',
      rowModifiedAt: 'Modified {{when}}',
      ctxRenameSelected: 'Rename the {{count}} selected…',
      renameManyTitle: 'Rename {{count}} entries',
      renameManyPattern: 'Numbering',
      renameManyReplace: 'Find and replace',
      renameManyPrefix: 'Prefix',
      renameManyStart: 'Start at',
      renameManyPad: 'Digits',
      renameManyFind: 'Find',
      renameManyReplaceWith: 'Replace with',
      renameManyEmpty: '(name cannot be empty)',
      renameManyConflict: 'Two entries would share a name — adjust the rule first',
      renameManyApply: 'Rename {{count}}',
      renameManyDone: 'Renamed {{count}} entries',
      queueCancel: 'Cancel',
      queueProgress: '{{files}} sent · {{size}}',
      queueCancelling: 'Cancelling…',
      queueCancelled: 'Cancelled ({{files}} sent)',
      shortcutWebNote: 'In the Web GUI, Ctrl+W and Ctrl+Tab are reserved by the browser; use these shortcuts in the DSH desktop app.',
      themeTitle: 'Editor theme',
      themeHint: 'Colors of the remote file editor. Themes affect this plugin’s remote file views only.',
      themeDark: 'Dark',
      themeLight: 'Light',
      themeSaved: 'Theme saved',
    themeActiveNow: 'Active now',
    settingsTabTitle: 'Linked workspace settings',
    settingsTabDesc: 'Themes, remote exec, SSH trust, extra roots and port forwarding — editable in the browser too.',
      themeModeTitle: 'Appearance',
      themeModeHint: 'System follows the current DSH light/dark theme; Light and Dark force the matching palette.',
      themeModeSystem: 'System',
      themeModeLight: 'Light',
      themeModeDark: 'Dark',
      themeModeSystemDesc: 'Follow DSH',
      themeModeLightDesc: 'Force light',
      themeModeDarkDesc: 'Force dark',
      themeSpecific: 'Specific theme',
      themeSpecificHint: 'Picking a specific theme switches to its light/dark mode.',
      themeModeSaved: 'Appearance saved',
      openFileTitle: 'Open a file',
      openFileHint: 'Select a file from the workspace directory tree',
      toggleDirectory: 'Show or hide the linked workspace directory panel',
      closeFile: 'Close file tab',
      openFileTabs: 'Open files',
      resizeDirectory: 'Drag to resize the directory panel; double-click to reset',
      docPreview: 'Preview',
      docEdit: 'Edit',
      exportPdf: 'Export PDF',
      docPages: 'pages',
      docRotate: 'Rotate 90°',
      docDeletePage: 'Delete current page',
      docParagraph: 'Paragraph',
      docTable: 'Table',
      docSheet: 'Sheet',
      docSlide: 'Slide',
      docPageOf: 'Page {{page}} / {{total}}',
      docExportDone: 'Exported PDF: {path}',
      docRenderEmpty: 'This page rendered empty; try reloading it.',
      docPageView: 'Page by page',
      docRenderedView: 'Rendered view',
      recentTitle: 'Recently opened',
      recentEmpty: 'Nothing opened yet',
      recentClear: 'Clear the list',
      closeOthers: 'Close other clean tabs',
      closeAllFiles: 'Close all clean tabs',
      tabMenuUnsaved: 'Unsaved: {{names}} (kept open)',
      allTabs: 'All tabs',
      noOpenFiles: 'No open files',
      more: 'More',
      locateInTree: 'Show in the directory tree',
      outline: 'Outline',
      closeOutline: 'Close the outline',
      tabCrashed: 'This tab failed to render. Retry re-renders it; you can also close it and open it from "+".',
      docPreviewFailed: 'Preview failed',
      previewTooLarge: 'Too large to preview ({{chars}} characters, the ceiling is {{limit}}). Read it in the editor, or download it and open it elsewhere.',
      previewTooLargeBytes: 'Too large to preview ({{bytes}}). Read it in the editor, or download it and open it elsewhere.',
      fileGone: 'That file is gone from the remote side (renamed or deleted). Closed its tab and refreshed the tree.',
      outsideNote: 'That path sits outside the workspace, so the plugin is not allowed to read it yet.',
      outsideAddRoot: 'Add {{dir}} to the extra roots and open it',
      outsideBadge: 'Outside',
      outsideBinary: 'Binary file, so it cannot be previewed here ({{size}}).',
      outsideReload: 'Reload',
      outsideCopyPath: 'Copy absolute address',
      outsideLoadMore: 'Load more',
      outsideShown: 'Showing {{shown}} of {{total}}',
      outsideMtime: 'Modified {{when}}',
      outsideCeiling: 'Reached the {{size}} reading ceiling; download the file for the rest.',
      outsideDownload: 'Download to the default folder',
      outsideDownloading: 'Downloading…',
      outsideReveal: 'Open the folder',
      imageBroken: 'The image data could not be decoded; download it instead.',
      searchOutsideDropped: '{{count}} more extra roots were left out (the sweep stops at 5).',
      outsideDownloaded: 'Saved to {{path}}',
      tabsFull: 'Every file tab is in use ({{count}}). Close one and try again.',
    linkOutside: 'That link points outside the workspace, so it was left alone: {{path}}',
    linkFolder: 'That link is a folder; only files open here: {{path}}',
      linkedTitle: 'Linked workspaces',
      linkedHint: 'A local folder paired with a remote folder: DSH sessions work in the local folder and edit remote files through the linked_workspace tool.',
      localFlow: 'Local folder',
      linkedFlow: 'Remote link',
      localFlowHint: 'Pick an existing local folder, or create a normal DSH workspace.',
      linkedFlowHint: 'The local folder becomes a DSH workspace; its sessions can edit the remote files directly.',
      useLocalDir: 'Use this directory',
      useLocalDirHint: 'This directory will be registered as a DSH workspace.',
      newFolder: 'New folder',
      folderName: 'Folder name',
      folderCreated: 'Folder created',
      nativePicker: 'Use system picker',
      pickFolder: 'Choose folder',
      pathEdited: 'Path',
      localBrowserHint: 'Folders only; .git, node_modules and similar are hidden.',
      emptyFolder: 'No subfolders',
      cannotUseDir: 'Choose a directory first',
      splitHint: 'Click a file on the left to open it in the right pane',
      closeEditor: 'Close split',
      openInTab: 'Open in tab',
      linkedBadge: 'Local ⇄ remote',
      linkedChip: 'Linked',
      remoteChip: 'Remote',
      remoteGroup: 'Remote workspaces',
      remoteEmpty: 'No remote workspace yet. A remote workspace runs sessions directly inside an SSH host folder, so nothing is written to your machine.',
      remoteTitle: 'Remote workspaces',
      remoteHint: 'Sessions run in the remote folder: DSH creates no local project files, and the model reads and writes the remote side through the remote_workspace and linked_workspace tools.',
      addRemote: 'Add remote workspace',
      createRemote: 'Create remote workspace',
      remoteTabTitle: 'Remote workspace tree',
      remoteTabDesc: 'The remote folder of this remote workspace; click a file to open it in a new tab.',
      remotePlaceholderLabel: 'Local placeholder',
      remotePlaceholderHint: 'The placeholder only registers the workspace in DSH and never mirrors remote files; do not keep project files in it.',
      remoteCreateFailed: 'Could not create the remote workspace',
      remoteUpdateFailed: 'Could not rename the remote workspace',
      remoteRemoveFailed: 'Could not remove the remote workspace',
      remoteRemoved: 'Remote workspace removed',
      removeRemote: 'Remove remote workspace',
      remoteRemoveHint: 'Only the record and the placeholder are removed; remote files are untouched.',
      remoteSessionHint: 'Start a session in this workspace to work directly in the remote folder.',
      flowRemote: 'Remote workspace',
      flowRemoteDesc: 'Sessions run in the remote folder; only a placeholder stays local',
      localSideMissing: 'This workspace has no local folder',
      remoteWorkspacesFailed: 'Could not read remote workspaces',
      openTree: 'Open tree',
      testConnection: 'Test connection',
      testFailed: 'Connection failed',
      rename: 'Rename',
      pathLocalShort: 'Local',
      pathRemoteShort: 'Remote',
      flowTitle: 'Add workspace',
      flowLocal: 'Local workspace',
      localDirStep: '1. Local directory',
      nameStep: '2. Workspace name',
      flowLinked: 'Linked workspace (local ⇄ remote)',
      flowLocalDesc: 'Pick a local directory and name it as a normal DSH workspace',
      flowLinkedDesc: 'Pair a local folder with a remote folder; sessions edit remote files directly',
      selectRemoteDir: 'Select remote directory',
      selectLocalDir: 'Select local directory',
      mirrorCreate: 'Mirror remote files into .remote after creation (off by default)',
      workspaceNameOptional: 'Name (optional)',
      creatingWorkspace: 'Creating…',
      createFailed: 'Creation failed',
      wsFlowBusy: 'Creating workspace…',
      nothingChosen: 'Choose a path first',
      toggleShowHidden: 'Show hidden folders',
      showHidden: 'Show hidden',
      pickDifferent: 'Change',
      fileType: 'File type',
      allFiles: 'All files',
      localGroup: 'Local directory',
      switchTree: 'Switch file tree',
      modeAllFiles: 'All files',
      modeChanged: 'Changed files',
      modeChanges: 'All changes',
      searchInFiles: 'Search in files',
      searchPlaceholder: 'Search files…',
      searchHint: 'Type at least 2 characters',
      searchEmpty: 'No matching files',
      searchResults: 'Search results',
      openOptions: 'Open options',
      openWithTitle: 'Open with',
      openWithEditor: 'Editor',
      openWithSystem: 'System default app',
      openWithCopy: 'Copy path',
      openModeSaved: 'Open mode saved',
      autoSaveTitle: 'Auto save',
      autoSaveHint: 'Saves about one second after you stop typing. When off, press Ctrl+S to save.',
      autoSaveLabel: 'Enable auto save',
      autoSaveSaved: 'Auto-save setting saved',
      syncTitle: 'Push local changes back to the remote side',
      syncNeedsLinked: 'Only a linked workspace has a local directory to push',
      syncSummary: 'added {{added}} · changed {{changed}} · conflict {{conflict}} · gone upstream {{removed}}',
      syncNothing: 'Local and remote agree; nothing to push.',
      syncTruncated: 'Too many files; only the first {{max}} were compared. Tidy up or push in batches.',
      syncSkipped: '{{count}} skipped (too large or unreadable).',
      syncAdded: 'added',
      syncChanged: 'changed',
      syncConflict: 'conflict',
      syncRemoved: 'gone upstream',
      syncMore: '{{count}} more not listed…',
      syncPushSkip: 'Push (skip conflicts)',
      syncPushOverwrite: 'Push and overwrite conflicts',
      syncPushing: 'Pushing…',
      syncPushed: 'Pushed {{pushed}} file(s)',
      syncConflictLeft: '{{count}} conflict(s) left',
      ctxPushThis: 'Push to the remote',
      ctxPushSelected: 'Push the {{count}} selected to the remote',
      syncOnlyConflict: 'Conflicts only',
      syncLocalTime: 'local {{when}}',
      syncRemoteTime: 'remote {{when}}',
      syncMaxFiles: 'Compare up to',
      syncTruncatedHint: 'Raise the limit or narrow the range.',
      syncDeleteRemote: 'Delete on remote',
      syncDeleteRemoteDone: 'Deleted {{count}} file(s) on the remote',
      syncDeleteRemoteFailed: '{{count}} delete(s) failed',
      historyTitle: 'Transfer and push history',
      historyEmpty: 'Nothing recorded yet.',
      historyPush: 'push',
      historyToRemote: 'local → remote',
      historyToMirror: 'remote → mirror',
      historyDetail: '{{files}} files · {{size}}',
      autoPushChip: 'auto push',
      autoPushChipTitle: 'on · pushes after {{debounce}} ms of local quiet',
      autoPushChipLast: 'last {{when}}',
      autoPushOn: 'on: local edits in this workspace are pushed automatically',
      autoPushOff: 'off: local edits in this workspace stay local',
      execWorkspacesShow: 'Show ({{count}} ticked)',
      execWorkspacesHide: 'Hide',
      knownKeysShow: 'Show ({{count}})',
      knownKeysHide: 'Hide',
      knownKeysCount: '{{count}} known host keys',
      reconnect: 'Reconnect',
      reconnecting: 'Connecting…',
      reconnectOk: 'Reconnected',
      reconnectFail: 'Could not connect: {{reason}}',
      autoPushTitle: 'Push back automatically',
      autoPushLabel: 'Enable automatic push',
      autoPushWarn: 'Once enabled, files saved locally are written back about 1.5 s after you stop editing. If the same file also changed on the remote side, the remote version is kept (never overwritten).',
      autoPushConfirm: 'I understand, enable it',
      autoPushCancel: 'Not now',
      autoPushIncludeLabel: 'Only push these paths (one per line, * allowed)',
      autoPushExcludeLabel: 'Never push these paths (one per line, * allowed)',
      autoPushDebounceLabel: 'Wait after editing stops (ms)',
      autoPushSaved: 'Automatic push settings saved',
      sshTrustTitle: 'SSH trust and encodings',
      sshTrustHint: 'The first host key seen is trusted by default (TOFU); "strict" refuses a host we have never seen. Command output is decoded with the encoding below — Chinese Windows servers usually need GBK.',
      hostKeyPolicyLabel: 'Host key policy',
      hostKeyPolicyTofu: 'Trust the first key (TOFU)',
      hostKeyPolicyStrict: 'Only connect to known hosts (strict)',
      outputEncodingLabel: 'Remote command output encoding',
      outputEncodingUtf8: 'UTF-8 (most Linux hosts)',
      outputEncodingGbk: 'GBK (Chinese Windows)',
      knownKeysTitle: 'Known host keys',
      knownKeysEmpty: 'No host key recorded yet.',
      forgetHostKey: 'Forget',
      forgotHostKey: 'Forgot the host key for {{authority}}',
      sshTrustSaved: 'SSH settings saved',
      extraRootsTitle: 'Extra roots',
      extraRootsHint: 'One absolute path prefix per line. By default the model can only read and write inside the current workspace; add shared drives here to let it use read_outside / write_outside / list_outside. Every access is written to the audit log.',
      extraRootsPlaceholder: '/shared_data_ssd1/huangjh',
      extraRootsSaved: 'Saved {{count}} prefixes',
      forwardTitle: 'Port forwards',
      forwardHint: 'Map a remote service (TensorBoard, Jupyter, …) onto a local 127.0.0.1 port and open the URL in a browser.',
      forwardHostLabel: 'Host',
      forwardRemoteLabel: 'Remote address (host:port)',
      forwardLocalLabel: 'Local port (blank picks one)',
      forwardAdd: 'Open a tunnel',
      forwardStop: 'Stop',
      forwardOpen: 'Open',
      forwardStuck: 'Port busy, not listening',
      forwardStuckHint: 'Another program held the local port when the Host restarted; stop this entry and open a new one.',
      forwardEmpty: 'No tunnels yet.',
      forwardAdded: 'Tunnel open: {{url}}',
      forwardStopped: 'Tunnel stopped',
      execTitle: 'Remote command execution',
      execHint: 'Off by default. When on, the model can run commands on the remote host through the linked_workspace "exec" action — only for the hosts and workspaces ticked below, and every attempt (refusals included) is audited.',
      execEnabledLabel: 'Allow running commands remotely',
      execWarn: 'Commands run on the remote host with your SSH account. Enable this only for hosts you trust.',
      execHostsTitle: 'Allowed hosts',
      execHostsEmpty: 'No SSH hosts available',
      execWorkspacesTitle: 'Allowed workspaces (second layer)',
      execWorkspacesHint: 'Leave empty to allow every workspace on the hosts ticked above; tick some to restrict execution to them.',
      execTimeoutLabel: 'Default timeout (seconds)',
      execOutputLabel: 'Output limit (characters)',
      execAuditOpen: 'Open the audit log',
      execSaved: 'Remote-execution settings saved',
      shortcutTitle: 'Keyboard shortcuts',
      shortcutShow: 'Show ({{count}})',
      shortcutHide: 'Hide',
      listTimedOut: 'Taking too long — click to retry',
      shortcutHint: 'VS Code-like defaults; use ⌘ instead of Ctrl on macOS.',
      shortcutSave: 'Save the current file',
      shortcutClose: 'Close the current file',
      shortcutSwitch: 'Switch file tabs',
      shortcutDirectory: 'Show/hide the directory pane',
      shortcutSearch: 'Search in files',
      terminalRemote: 'Open remote terminal',
      terminalLocal: 'Open local terminal',
      terminalOpened: 'Terminal opened',
      terminalOpenFailed: 'Could not open terminal',
      dirtyCloseTitle: 'Unsaved changes',
      dirtyCloseMessage: '“{{name}}” has unsaved changes. Save before closing?',
      dirtyCloseSave: 'Save and close',
      dirtyCloseDiscard: 'Close without saving',
      saveFailed: 'Save failed; the file was left open',
      noChanges: 'No changes detected',
      notGitRepo: 'Not a Git repository',
      changesRemote: 'Remote changes',
      changesLocal: 'Local changes',
      changedFiles: 'Changed files',
      noLocalDir: 'This workspace has no local directory',
      remoteTree: 'Remote directory',
      localTree: 'Local directory',
      openFailed: 'Could not open',
      copyPathDone: 'Path copied',
      addressCopied: 'Copied: {{address}}',
      mirrorAutoHint: 'When enabled, differences between the remote tree and .remote are checked and repaired every 5 minutes.',
      ctxTransfer: 'Transfer (download to .remote)',
      ctxTransferLocal: 'Transfer (to remote directory)',
      ctxDownload: 'Download to default folder',
      ctxDownloadTo: 'Save to folder…',
      ctxQueue: 'Queue',
      ctxOpen: 'Open',
      ctxNotepad: 'Open a copy in Notepad (edits are not written back)',
      ctxCopy: 'Copy',
      ctxPaste: 'Paste',
      ctxCopyPath: 'Copy absolute address',
      remoteRefSection: 'Remote files & folders',
      ctxRename: 'Rename',
      ctxDelete: 'Delete',
      ctxChmod: 'Change permissions',
      ctxNew: 'New',
      ctxNewFolder: 'New folder',
      ctxNewFile: 'New file',
      ctxProperties: 'Properties',
      queueTitle: 'Transfer queue',
      queueEmpty: 'The queue is empty. Right-click a remote or local file and choose Transfer.',
      queueQueued: 'Queued',
      queueRunning: 'Transferring',
      queueDone: 'Done',
      queueFailed: 'Failed',
      transferDone: 'Transferred {{files}} files ({{size}})',
      transferTruncated: ' (limit reached; not everything was transferred)',
      downloadDone: 'Downloaded to {{path}}',
      downloadCount: '{{files}} files ({{size}})',
      downloadTruncated: 'hit the cap, not everything was downloaded',
      downloadSkipped: 'skipped {{count}} (over 20 MB)',
      downloadManyDone: 'Downloaded {{count}} items, {{files}} files ({{size}})',
      downloadFailed: '{{count}} failed',
      ctxDownloadSelected: 'Download {{count}} selected',
      ctxCopySsh: 'Copy ssh command',
      sshCopied: 'ssh command copied',
      searchRecent: 'Recent searches',
      editorNextHit: 'Next hit (Ctrl+Down)',
      transferHistoryTitle: 'Recent transfers',
      transferHistoryEmpty: 'No transfers yet.',
      diskFree: '{{free}} free ({{percent}}% used)',
      diskUnavailable: 'Disk usage unavailable',
      renameTitle: 'Rename',
      renameLabel: 'New name',
      deleteTitle: 'Confirm delete',
      deleteMessage: 'Delete "{{name}}"? This cannot be undone.',
      deleteConfirm: 'Delete',
      newFolderTitle: 'New folder',
      newFileTitle: 'New file',
      nameLabel: 'Name',
      chmodTitle: 'Change permissions',
      chmodLabel: 'Octal permissions (e.g. 644 / 0755)',
      chmodLabelDir: 'Directory permissions (needs a 7 to stay enterable, e.g. 755)',
      propsTitle: 'Properties',
      propsName: 'Name',
      propsPath: 'Path',
      propsType: 'Type',
      propsSize: 'Size',
      propsMtime: 'Modified',
      propsMode: 'Permissions',
      propsDir: 'Folder',
      propsFile: 'File',
      copiedEntry: 'Copied; paste it in the target folder',
      pasteDone: 'Pasted',
      newDone: 'Created',
      renameDone: 'Renamed',
      deleteDone: 'Deleted',
      chmodDone: 'Permissions updated',
      actionFailed: 'Action failed',
      permissionHint: ' (a folder without the execute bit — use “Change permissions” and set 755 again)',
      close: 'Close',
      confirm: 'OK',
      queueClear: 'Clear finished',
      queueRetryAll: 'Retry failed ({{count}})',
      tooManyTabs: 'At most 12 file tabs can be open at once; close one first.',
      transferSelected: 'Transfer the selected file/folder',
      transferNeedsLinked: 'Transfer needs a linked workspace (remote → local)',
      selectFirst: 'Select a remote file or folder in the tree first.',
      showHidden: 'Show dotfiles (names starting with .)',
      hideHidden: 'Hide dotfiles (names starting with .)',
      sortName: 'Name',
      sortMtime: 'Time',
      sortTitle: 'Folders first; click to sort by name or newest first',
      linkBroken: 'broken link',
      downloadToTitle: 'Choose where to save',
      ctxPruneBroken: 'Remove broken links',
      pruneBrokenNone: 'This folder has no broken links',
      syncStarting: 'Starting sync…',
      syncRunning: 'Syncing: {{files}} files / {{size}}',
      syncDone2: 'Sync finished: {{files}} files ({{size}})',
      syncCancelled: 'Sync cancelled',
      syncFailed: 'Sync failed',
      syncCancel: 'Cancel sync',
      syncTruncated: 'Limit reached; remaining files were not synced',
      sideRemote: 'Remote',
      sideLocal: 'Local',
      changedCount: '{{n}}',
      refreshTree: 'Refresh tree',
    };

    function normalizeLocale(value) {
      return typeof value === 'string' && value.toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en';
    }

    function readLocale(ctx) {
      try {
        var svc = ctx && ctx.get ? ctx.get('locale') : undefined;
        var snapshot = svc && typeof svc.getSnapshot === 'function' ? svc.getSnapshot() : undefined;
        if (snapshot && typeof snapshot.active === 'string') return normalizeLocale(snapshot.active);
      } catch (error) {
        /* fall through */
      }
      var lang = typeof document !== 'undefined' ? document.documentElement.getAttribute('lang') : '';
      return normalizeLocale(lang || 'zh');
    }

    function useLocale(ctx) {
      var state = useState(function () { return readLocale(ctx); });
      var locale = state[0];
      var setLocale = state[1];
      useEffect(function () {
        var svc = ctx && ctx.get ? ctx.get('locale') : undefined;
        if (!svc || typeof svc.subscribe !== 'function') return undefined;
        setLocale(readLocale(ctx));
        return svc.subscribe(function () { setLocale(readLocale(ctx)); });
      }, []);
      return locale;
    }

    function makeT(locale) {
      var dict = locale === 'zh' ? ZH : EN;
      return function t(key, vars) {
        var value = dict[key];
        if (value === undefined) value = EN[key];
        if (value === undefined) value = key;
        if (vars) {
          Object.keys(vars).forEach(function (name) {
            value = value.split('{{' + name + '}}').join(String(vars[name]));
          });
        }
        return value;
      };
    }

    // ── api ─────────────────────────────────────────────────────────────────

    function apiUrl() {
      try {
        return new URL(API_PATH, document.baseURI).toString();
      } catch (error) {
        return '/' + API_PATH;
      }
    }

    function apiCall(method, params) {
      return fetch(apiUrl(), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ method: method, params: params || {} }),
      }).then(function (response) {
        return response.json().catch(function () { return null; }).then(function (payload) {
          if (payload && payload.ok === true) return payload.data;
          var message = payload && payload.error && payload.error.message ? payload.error.message : 'HTTP ' + response.status;
          var error = new Error(message);
          if (payload && payload.error && payload.error.code) error.code = payload.error.code;
          throw error;
        });
      });
    }

    /**
     * Keep in sync with `API_REVISION` in lib/index.js. When this build needs
     * Host methods the running DSH process does not have yet, the directory
     * pane says so instead of surfacing an unrelated error.
     */
    var HOST_API_REVISION = 18;
    var hostInfoProbe = null;

    function probeHostInfo() {
      if (hostInfoProbe) return hostInfoProbe;
      hostInfoProbe = apiCall('meta.info', {}).then(function (info) {
        var revision = Number(info && info.apiRevision) || 0;
        return { stale: revision < HOST_API_REVISION, info: info || null };
      }, function (error) {
        var message = error && typeof error.message === 'string' ? error.message : '';
        // No such method: the running Host predates this Client.
        return { stale: message.indexOf('unknown method:') === 0, info: null };
      });
      return hostInfoProbe;
    }

    var CODE_TEXT = {
      zh: {
        NOT_FOUND: '远端对象不存在',
        SSH_CONNECT: '无法连接到 SSH 主机',
        AUTH_FAILED: 'SSH 认证失败，请检查主机凭据',
        HOST_KEY_MISMATCH: '远端主机指纹已变化，连接被拒绝',
        TIMEOUT: '操作超时',
        FS_NOT_FOUND: '路径不存在',
        FS_PERMISSION: '没有权限访问该路径',
        FS_IS_DIR: '目标是目录',
        FS_NOT_DIR: '目标不是目录',
        FS_TOO_LARGE: '文件过大',
        FS_EXISTS: '目标已存在，请使用其他名称',
        CONFLICT: '远端文件已被修改',
        BAD_REQUEST: '请求参数无效',
      },
      en: {
        NOT_FOUND: 'The remote target does not exist',
        SSH_CONNECT: 'Cannot reach the SSH host',
        AUTH_FAILED: 'SSH authentication failed; check the host credentials',
        HOST_KEY_MISMATCH: 'The remote host key changed; the connection was rejected',
        TIMEOUT: 'The operation timed out',
        FS_NOT_FOUND: 'The path does not exist',
        FS_PERMISSION: 'Permission denied for this path',
        FS_IS_DIR: 'That path is a directory',
        FS_NOT_DIR: 'That path is not a directory',
        FS_TOO_LARGE: 'The file is too large',
        FS_EXISTS: 'The target already exists; choose another name',
        CONFLICT: 'The remote file changed',
        BAD_REQUEST: 'Invalid request',
      },
    };

    function messageOf(error, t, locale) {
      if (!error) return '';
      // `unknown method` means the page is newer than the Host process: the
      // plugin's server half only changes on restart.
      if (typeof error.message === 'string' && error.message.indexOf('unknown method:') === 0) {
        return t('staleHost') + ' (' + error.message + ')';
      }
      var known = error.code ? (locale === 'zh' ? CODE_TEXT.zh : CODE_TEXT.en)[error.code] : '';
      if (!known) return error.message || String(error);
      if (error.code === 'BAD_REQUEST' && error.message) return error.message;
      // Keep the server's own wording: "All configured authentication methods
      // failed" tells the user far more than the generic code text alone.
      var detail = typeof error.message === 'string' ? error.message.trim() : '';
      // A folder without the execute bit looks empty instead of failing loudly,
      // so name the usual cause and the way back whenever this code shows up.
      var hint = error.code === 'FS_PERMISSION' ? t('permissionHint') : '';
      if (!detail || detail === known) return known + hint;
      // The host often starts its own message with the generic text ("is a
      // directory; open it as a folder"), so prefixing the code text said the
      // same thing twice: "is a directory: is a directory, ...".
      if (detail.indexOf(known) === 0) return detail + hint;
      return known + (locale === 'zh' ? '：' : ': ') + detail + hint;
    }

    // Points at the Host's read-only byte route. Remote paths are absolute
    // inside the workspace; local ones are absolute on this machine and the Host
    // only serves them when they sit inside a configured workspace.
    var IMAGE_MIME = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.bmp': 'image/bmp',
      '.ico': 'image/x-icon',
      '.avif': 'image/avif',
      '.svg': 'image/svg+xml',
    };

    function imageMimeOf(filePath) {
      var match = String(filePath || '').toLowerCase().match(/\.[^./\\]+$/);
      return match ? IMAGE_MIME[match[0]] || '' : '';
    }

    function rawFileUrl(scope, local, filePath) {
      var normalized = String(filePath || '').split('\\').join('/');
      if (normalized === '') return '';
      // A remote path arrives absolute. Encoding it as "relative" made the Host
      // join the workspace root in front of it again, so the route must be told
      // when the path is already absolute.
      var absolute = normalized.charAt(0) === '/';
      var segments = normalized.split('/').filter(function (part) { return part !== ''; });
      if (segments.length === 0) return '';
      var encoded = segments.map(encodeURIComponent).join('/');
      if (local) return '/dsh-linked-workspace/fs/local/' + encoded;
      if (!scope || !scope.id) return '';
      if (scope.kind === 'linked') {
        return '/dsh-linked-workspace/fs/linked/' + encodeURIComponent(scope.id) + '/' + (absolute ? 'abs' : 'remote') + '/' + encoded;
      }
      if (scope.kind === 'remote') {
        return '/dsh-linked-workspace/fs/remote/' + encodeURIComponent(scope.id) + '/' + (absolute ? 'abs/' : '') + encoded;
      }
      return '';
    }

    function documentKindOf(path) {
      var ext = String(path || '').toLowerCase().match(/\.[^./\\]+$/);
      if (!ext) return '';
      var value = ext[0];
      if (value === '.md' || value === '.markdown') return 'markdown';
      if (value === '.pdf') return 'pdf';
      // Every office format is converted before it is shown, so the client only
      // needs to know that it is one: doc/docx/odt, xls/xlsx/ods, ppt/pptx/odp.
      if (value === '.doc' || value === '.docx' || value === '.odt') return 'office';
      if (value === '.xls' || value === '.xlsx' || value === '.ods') return 'office';
      if (value === '.ppt' || value === '.pptx' || value === '.odp') return 'office';
      if (value === '.csv' || value === '.tsv') return 'csv';
      if (value === '.html' || value === '.htm') return 'html';
      if (value === '.png' || value === '.jpg' || value === '.jpeg' || value === '.gif'
        || value === '.webp' || value === '.bmp' || value === '.ico' || value === '.avif'
        || value === '.svg') return 'image';
      return '';
    }

    function isCsvPath(path) {
      var ext = String(path || '').toLowerCase().match(/\.[^./\\]+$/);
      return Boolean(ext && (ext[0] === '.csv' || ext[0] === '.tsv'));
    }

    function parseDelimited(text, delimiter) {
      var rows = [];
      var row = [];
      var field = '';
      var quoted = false;
      var index = 0;
      var source = String(text || '');
      function pushField() { row.push(field); field = ''; }
      function pushRow() {
        pushField();
        rows.push(row);
        row = [];
      }
      while (index < source.length) {
        var ch = source[index];
        if (quoted) {
          if (ch === '"') {
            if (source[index + 1] === '"') { field += '"'; index += 2; continue; }
            quoted = false; index += 1; continue;
          }
          field += ch; index += 1; continue;
        }
        if (ch === '"') { quoted = true; index += 1; continue; }
        if (ch === delimiter) { pushField(); index += 1; continue; }
        if (ch === '\r') { index += 1; continue; }
        if (ch === '\n') { pushRow(); index += 1; continue; }
        field += ch; index += 1;
      }
      if (field !== '' || row.length > 0) pushRow();
      return rows;
    }

    function csvDelimiterOf(path, text) {
      if (/\.tsv$/i.test(String(path || ''))) return '\t';
      var firstLine = String(text || '').split(/\r?\n/, 1)[0] || '';
      var commas = (firstLine.match(/,/g) || []).length;
      var semicolons = (firstLine.match(/;/g) || []).length;
      return semicolons > commas ? ';' : ',';
    }

    // Returns `{ html, css }`. The stylesheet is handed back separately because
    // the HTML parser moves a <style> start tag into <head>, so it never reached
    // `body.innerHTML` — and KaTeX needs those rules: without them a formula
    // collapses into a pile of overlapping spans.
    function sanitizeDocumentHtml(html) {
      try {
        var parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
        var css = '';
        // The renderer ships exactly one stylesheet, marked for this purpose;
        // anything else is removed like before.
        parsed.querySelectorAll('style').forEach(function (node) {
          if (node.getAttribute('data-rw-katex') === '1') css += node.textContent || '';
          node.remove();
        });
        parsed.querySelectorAll('script,iframe,object,embed,link,meta,base,form').forEach(function (node) { node.remove(); });
        parsed.querySelectorAll('*').forEach(function (element) {
          // KaTeX lays a formula out with inline lengths and nothing else, so
          // that shape survives inside `.katex` while the rest of the document
          // keeps the `position:fixed; inset:0` defence.
          var inFormula = typeof element.closest === 'function' && element.closest('.katex') !== null;
          Array.from(element.attributes).forEach(function (attribute) {
            if (attributeViolation(attribute.name, attribute.value, element.tagName, { allowInlineStyle: inFormula })) {
              element.removeAttribute(attribute.name);
            }
          });
        });
        return { html: parsed.body.innerHTML, css: css };
      } catch (error) {
        return { html: '', css: '' };
      }
    }

    function basename(path) {
      if (!path) return '';
      var clean = path.replace(/[\\/]+$/, '');
      var index = Math.max(clean.lastIndexOf('/'), clean.lastIndexOf('\\'));
      return index < 0 ? clean : clean.slice(index + 1) || '/';
    }

    function dirname(path) {
      if (!path || path === '/') return '/';
      var clean = path.replace(/\/+$/, '');
      var index = clean.lastIndexOf('/');
      return index <= 0 ? '/' : clean.slice(0, index);
    }

    function byteLengthOf(text) {
      var value = typeof text === 'string' ? text : '';
      if (typeof TextEncoder === 'function') {
        try { return new TextEncoder().encode(value).length; } catch (error) { /* fall through */ }
      }
      return value.length;
    }

    function formatBytes(size) {
      var value = Number(size) || 0;
      if (value < 1024) return value + ' B';
      if (value < 1024 * 1024) return (value / 1024).toFixed(value < 10 * 1024 ? 1 : 0) + ' KB';
      if (value < 1024 * 1024 * 1024) return (value / (1024 * 1024)).toFixed(1) + ' MB';
      return (value / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
    }

    function hexToRgba(hex, alpha) {
      try {
        var value = String(hex || '').replace('#', '');
        if (value.length === 3) value = value[0] + value[0] + value[1] + value[1] + value[2] + value[2];
        var number = parseInt(value, 16);
        return 'rgba(' + ((number >> 16) & 255) + ',' + ((number >> 8) & 255) + ',' + (number & 255) + ',' + alpha + ')';
      } catch (error) {
        return 'rgba(127,127,127,' + alpha + ')';
      }
    }

    function scopeParams(scope) {
      if (!scope) return {};
      if (scope.kind === 'linked') return { linkedId: scope.id };
      if (scope.kind === 'remote') return { remoteId: scope.id };
      return { workspaceId: scope.id };
    }

    function scopeKeyOf(scope) {
      return (scope && scope.kind ? scope.kind : 'workspace') + ':' + (scope && scope.id ? scope.id : '');
    }

    // ── shared refresh bus + runtime settings ──────────────────────────────

    var bus = {
      listeners: new Set(),
      subscribe: function (listener) {
        bus.listeners.add(listener);
        return function () { bus.listeners.delete(listener); };
      },
      emit: function () {
        bus.listeners.forEach(function (listener) {
          try { listener(); } catch (error) { /* isolated */ }
        });
      },
    };

    var runtimeSettings = {
      value: { editorTheme: DEFAULT_THEME_ID, editorThemeFamily: DEFAULT_THEME_FAMILY, editorThemeMode: 'system', appThemeDark: false, fileOpenMode: 'editor', autoSave: false, revealSide: 'remote' },
      loaded: false,
      loading: null,
      listeners: new Set(),
      get: function () { return runtimeSettings.value; },
      subscribe: function (listener) {
        runtimeSettings.listeners.add(listener);
        return function () { runtimeSettings.listeners.delete(listener); };
      },
      apply: function (next) {
        runtimeSettings.value = Object.assign({}, runtimeSettings.value, next);
        runtimeSettings.listeners.forEach(function (listener) {
          try { listener(); } catch (error) { /* isolated */ }
        });
      },
      load: function () {
        if (runtimeSettings.loaded) return Promise.resolve(runtimeSettings.value);
        if (runtimeSettings.loading) return runtimeSettings.loading;
        runtimeSettings.loading = apiCall('settings.get').then(function (settings) {
          runtimeSettings.loaded = true;
          runtimeSettings.loading = null;
          var openMode = settings && (settings.fileOpenMode === 'system' || settings.fileOpenMode === 'copy') ? settings.fileOpenMode : 'editor';
          var mode = settings && (settings.editorThemeMode === 'light' || settings.editorThemeMode === 'dark') ? settings.editorThemeMode : 'system';
          runtimeSettings.apply({ editorTheme: settings && settings.editorTheme ? settings.editorTheme : DEFAULT_THEME_ID, editorThemeFamily: themeFamilyFor(settings), editorThemeMode: mode, fileOpenMode: openMode, autoSave: Boolean(settings && settings.autoSave), revealSide: settings && settings.revealSide === 'local' ? 'local' : 'remote' });
          return runtimeSettings.value;
        }).catch(function () {
          runtimeSettings.loaded = true;
          runtimeSettings.loading = null;
          return runtimeSettings.value;
        });
        return runtimeSettings.loading;
      },
      saveThemeFamily: function (familyId) {
        return apiCall('settings.update', { editorThemeFamily: familyId }).then(function (settings) {
          runtimeSettings.loaded = true;
          runtimeSettings.apply({ editorThemeFamily: settings && settings.editorThemeFamily ? settings.editorThemeFamily : familyId });
          return runtimeSettings.value;
        });
      },
      saveThemeMode: function (mode) {
        return apiCall('settings.update', { editorThemeMode: mode }).then(function (settings) {
          runtimeSettings.loaded = true;
          runtimeSettings.apply({ editorThemeMode: settings && settings.editorThemeMode ? settings.editorThemeMode : mode });
          return runtimeSettings.value;
        });
      },
      saveAutoSave: function (enabled) {
        return apiCall('settings.update', { autoSave: Boolean(enabled) }).then(function (settings) {
          runtimeSettings.loaded = true;
          runtimeSettings.apply({ autoSave: Boolean(settings && settings.autoSave) });
          return runtimeSettings.value;
        });
      },
    };

    function themeFamilyFor(settings) {
      var explicit = settings && settings.editorThemeFamily;
      var families = typeof EDITOR_THEME_FAMILIES !== 'undefined' ? EDITOR_THEME_FAMILIES : [];
      if (explicit && families.some(function (family) { return family.id === explicit; })) return explicit;
      var legacy = String(settings && settings.editorTheme || '');
      var derived = legacy.startsWith('solarized') ? 'solarized'
        : legacy.startsWith('one') ? 'one'
          : legacy.startsWith('dracula') ? 'dracula'
            : legacy.startsWith('monokai') ? 'monokai'
              : legacy.startsWith('nord') ? 'nord'
                : legacy.startsWith('vs-') ? 'vscode'
                  : legacy.startsWith('xcode') ? 'xcode'
                    : legacy.startsWith('catppuccin') ? 'catppuccin'
                      : 'github';
      return derived;
    }

    function resolveEditorTheme(settings) {
      var families = typeof EDITOR_THEME_FAMILIES !== 'undefined' ? EDITOR_THEME_FAMILIES : [];
      var familyId = themeFamilyFor(settings);
      var family = families.filter(function (entry) { return entry.id === familyId; })[0] || families[0];
      if (!family) return DEFAULT_THEME_ID;
      var mode = settings && settings.editorThemeMode ? settings.editorThemeMode : 'system';
      var dark = mode === 'dark' ? true : mode === 'light' ? false : Boolean(settings && settings.appThemeDark);
      return getTheme(dark ? family.dark : family.light).id;
    }

    function useRuntimeSettings() {
      var state = useState(function () { return runtimeSettings.get(); });
      var value = state[0];
      var setValue = state[1];
      useEffect(function () {
        runtimeSettings.load();
        return runtimeSettings.subscribe(function () { setValue(runtimeSettings.get()); });
      }, []);
      return value;
    }

    // ── styles ──────────────────────────────────────────────────────────────

    var CSS = [
      '.rw-root{display:flex;flex-direction:column;gap:16px;width:100%;max-width:820px;box-sizing:border-box;font-size:13px;color:var(--dsw-alias-label-primary)}',
      '.rw-root,.rw-workbench{--rw-r-xs:4px;--rw-r-sm:6px;--rw-r-md:8px;--rw-r-lg:12px;--rw-h-row:22px;--rw-h-sm:26px;--rw-h-md:30px;--rw-fs-xs:10.5px;--rw-fs-sm:11px;--rw-fs-md:11.5px;--rw-fs-base:12px;--rw-fs-lg:13px;--rw-hover:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14));--rw-active:var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.2));--rw-menu-shadow:0 10px 32px rgba(0,0,0,.26);--rw-menu-max:min(60vh,420px)}',
      '.rw-intro{margin:0;padding:0 2px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-tertiary)}',
      '.rw-head-row{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap}',
      '.rw-title{margin:0;font-size:20px;line-height:28px;font-weight:600;color:var(--dsw-alias-label-primary)}',
      '.rw-sub{margin:2px 0 0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-tertiary)}',
      '.rw-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.rw-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:var(--rw-h-md);padding:0 12px;border-radius:var(--rw-r-md);border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer;white-space:nowrap;transition:background .12s ease,border-color .12s ease,opacity .12s ease}',
      '.rw-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}',
      '.rw-btn:disabled{opacity:.5;cursor:not-allowed}',
      '.rw-btn-primary{background:var(--dsw-alias-brand-primary);border-color:transparent;color:var(--dsw-alias-bg-base)}',
      '.rw-btn-primary:hover{filter:brightness(1.06)}',
      'body[data-ds-dark-theme] .rw-btn-primary{color:#000}',
      '.rw-btn-ghost{background:transparent;border-color:transparent;color:var(--dsw-alias-label-secondary)}',
      '.rw-btn-ghost:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}',
      '.rw-btn-danger{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 40%,transparent)}',
      '.rw-btn-sm{height:var(--rw-h-sm);padding:0 9px;font-size:var(--rw-fs-base);border-radius:var(--rw-r-sm)}',
      '.rw-group{display:flex;flex-direction:column;gap:10px;padding:16px;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-layer-2)}',
      '.rw-group-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.rw-group-title{font-size:14px;line-height:22px;font-weight:600;color:var(--dsw-alias-label-primary)}',
      '.rw-group-hint{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.rw-list{display:flex;flex-direction:column;gap:10px}',
      '.rw-card{display:flex;flex-direction:column;gap:10px;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);box-sizing:border-box}',
      '.rw-card-head{display:flex;align-items:flex-start;gap:10px;min-width:0}',
      '.rw-icon-chip{display:flex;align-items:center;justify-content:center;flex:none;width:30px;height:30px;border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent);color:var(--dsw-alias-brand-primary)}',
      '.rw-icon-chip-link{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);color:var(--dsw-alias-state-success-primary)}',
      '.rw-card-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}',
      '.rw-name{font-size:14px;line-height:22px;font-weight:600;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-chip{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px;white-space:nowrap}',
      '.rw-chip-link{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 45%,transparent)}',
      '.rw-path{font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);word-break:break-all}',
      // Injected into the host's workspace hover preview, which always paints on
      // a fixed dark card, so these colours cannot follow the theme tokens.
      '.rw-hover-host{margin:1px 0 0;font-size:12px;line-height:18px;color:rgb(207,211,214)}',
      '.rw-hover-host.is-on{color:#3fb950}',
      '.rw-hover-host.is-off{color:#f85149}',
      '.rw-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}',
      '.rw-meta-text{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}',
      '.rw-pair-item{display:flex;flex-direction:column;gap:2px;min-width:0}',
      '.rw-pair-label{font-size:10.5px;line-height:15px;letter-spacing:.02em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary)}',
      '.rw-dot{flex:none;width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}',
      '.rw-dot-ok{background:var(--dsw-alias-state-success-primary)}',
      '.rw-dot-error{background:var(--dsw-alias-state-error-primary)}',
      '.rw-empty{display:flex;flex-direction:column;align-items:center;gap:10px;padding:34px 16px;border:1px dashed var(--dsw-alias-border-l2);border-radius:14px;text-align:center}',
      '.rw-empty-title{font-size:14px;line-height:22px;font-weight:600;color:var(--dsw-alias-label-primary)}',
      '.rw-empty-body{max-width:440px;font-size:12.5px;line-height:20px;color:var(--dsw-alias-label-tertiary)}',
      '.rw-banner{display:flex;align-items:flex-start;gap:8px;padding:9px 12px;border-radius:9px;font-size:12.5px;line-height:19px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}',
      '.rw-banner-error{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary)}',
      '.rw-banner-warn{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 8%,var(--dsw-alias-bg-layer-1))}',
      '.rw-banner-success{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 8%,var(--dsw-alias-bg-layer-1))}',
      '.rw-add{display:flex;flex-direction:column;gap:14px;padding:16px;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-layer-2);box-sizing:border-box}',
      '.rw-add-title{font-size:14px;line-height:22px;font-weight:600}',
      '.rw-field{display:flex;flex-direction:column;gap:6px;min-width:0}',
      '.rw-label{font-size:12px;line-height:18px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
      '.rw-hint{font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-tertiary)}',
      '.rw-input{height:32px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;outline:none;min-width:0;box-sizing:border-box}',
      '.rw-input:focus{border-color:var(--dsw-alias-brand-primary)}',
      '.rw-input-mono{font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-size:12.5px}',
      // A long remote path must never push the "use this directory" button out of
      // the row; it ellipsizes inside its own flex item instead.
      '.rw-path-text{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-input-row{display:flex;align-items:center;gap:8px;min-width:0}',
      '.rw-input-row .rw-input{flex:1 1 auto}',
      '.rw-host-list{display:flex;flex-direction:column;gap:2px;max-height:216px;overflow:auto;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
      '.rw-host{display:flex;align-items:center;gap:9px;padding:7px 9px;border-radius:7px;border:1px solid transparent;cursor:pointer;background:transparent;font:inherit;color:inherit;text-align:left;width:100%;box-sizing:border-box}',
      '.rw-host:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}',
      '.rw-host.is-on{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent)}',
      '.rw-host-main{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1 1 auto}',
      '.rw-host-name{font-size:13px;line-height:19px;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-host-meta{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-browser{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}',
      '.rw-drives{display:flex;flex-wrap:wrap;gap:6px;padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.rw-drive{padding:2px 9px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;cursor:pointer}',
      '.rw-drive.is-on{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary)}',
      '.rw-browser-head{display:flex;align-items:center;gap:6px;padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);min-width:0}',
      '.rw-breadcrumb{display:flex;align-items:center;gap:2px;flex:1 1 auto;min-width:0;overflow:hidden;font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-size:11.5px;color:var(--dsw-alias-label-secondary)}',
      '.rw-crumb{background:transparent;border:0;padding:2px 4px;border-radius:5px;font:inherit;color:var(--dsw-alias-label-secondary);cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:120px}',
      '.rw-crumb:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary)}',
      '.rw-crumb-sep{color:var(--dsw-alias-label-tertiary);flex:none}',
      '.rw-browser-list{max-height:200px;overflow:auto;padding:4px}',
      '.rw-browser-row{display:flex;align-items:center;gap:7px;width:100%;padding:5px 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;cursor:pointer;text-align:left;box-sizing:border-box}',
      '.rw-browser-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}',
      '.rw-browser-row span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-browser-actions{display:flex;justify-content:space-between;align-items:center;gap:8px}',
      '.rw-spin{animation:rw-spin .9s linear infinite;transform-origin:center}',
      '@keyframes rw-spin{to{transform:rotate(360deg)}}',
      '.rw-spinner{display:inline-flex;flex:none}',
      // No max-height: the tab host already gives the content a definite height
      // (data-dsh-native-tab-host is height:100%), so a vh-based cap left a band
      // of dead space under the directory pane whenever the sidebar was taller
      // than the guess. Sizing against the host also survives window resizes.
      '.rw-workbench{display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}',
      '.rw-workbench-body{display:flex;flex:1 1 auto;min-height:0;position:relative}',
      '.rw-tree-pane{display:flex;flex-direction:column;min-width:0;min-height:0;flex:1 1 auto}',
      '.rw-tree-pane.is-split{flex:0 0 38%;min-width:150px;max-width:52%;border-right:1px solid var(--dsw-alias-border-l1)}',
      '.rw-editor-pane{display:flex;flex-direction:column;flex:1 1 auto;min-width:0;min-height:0;border-left:1px solid var(--dsw-alias-border-l1)}',
      '.rw-tree-scroll{flex:1 1 auto;min-height:0;overflow:auto;padding:8px}',
      '.rw-tree-toolbar{display:flex;align-items:center;gap:6px;padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);min-width:0}',
      '.rw-settings-tab{height:100%;overflow:auto;padding:16px;box-sizing:border-box}',
      '.rw-settings-tab .rw-root{max-width:none}',
      '.rw-tree-toolbar-title{font-size:12px;line-height:18px;font-weight:600;color:var(--dsw-alias-label-secondary);flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-icon-btn{display:inline-flex;align-items:center;justify-content:center;flex:none;width:22px;height:22px;border-radius:var(--rw-r-sm);border:0;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background .12s ease,color .12s ease}',
      '.rw-icon-btn:disabled{opacity:.4;cursor:default;background:transparent}',
      '.rw-row-tag{margin-left:6px;padding:0 4px;border-radius:4px;font-size:10px;line-height:15px;flex:none;color:var(--dsw-alias-state-warning-primary,#b7791f);background:var(--dsw-alias-state-warning-surface,rgba(183,121,31,.12))}',
      '.rw-icon-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary)}',
      '.rw-tree-group{display:flex;flex-direction:column;gap:4px;margin-bottom:10px}',
      '.rw-tree-group-label{display:flex;align-items:center;gap:6px;padding:2px 6px;font-size:10.5px;line-height:16px;letter-spacing:.03em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary)}',
      '.rw-tree-ws{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}',
      '.rw-tree-ws + .rw-tree-ws{margin-top:6px}',
      '.rw-tree-ws-head{display:flex;align-items:center;gap:7px;padding:7px 8px;cursor:pointer;background:transparent;border:0;width:100%;font:inherit;color:inherit;text-align:left}',
      '.rw-tree-ws-head:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}',
      '.rw-tree-ws-title{display:flex;flex-direction:column;gap:0;min-width:0;flex:1 1 auto}',
      '.rw-tree-ws-name{font-size:12.5px;line-height:18px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-tree-ws-sub{font-size:10.5px;line-height:15px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-tree-body{padding:2px 4px 6px;border-top:1px solid var(--dsw-alias-border-l1)}',
      '.rw-row{display:flex;align-items:center;gap:5px;width:100%;min-width:0;height:var(--rw-h-row);padding:0 6px;border:0;border-radius:var(--rw-r-xs);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;cursor:pointer;text-align:left;box-sizing:border-box}',
      '.rw-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}',
      '.rw-row:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4176e6));outline-offset:-1px}',
      '.rw-input:focus-visible,.rw-textarea:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4176e6));outline-offset:-1px}',
      '.rw-btn:focus-visible,.rw-doc-tab:focus-visible,.rw-icon-btn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4176e6));outline-offset:1px}',
      '.rw-row.is-active{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent)}',
      '.rw-row-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1 1 auto;min-width:0}',
      '.rw-row-size{flex:none;font-size:10.5px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}',
      '.rw-chevron{display:flex;align-items:center;justify-content:center;flex:none;width:14px;height:14px;color:var(--dsw-alias-label-tertiary);transition:transform .12s ease}',
      '.rw-chevron.is-open{transform:rotate(90deg)}',
      '.rw-file-icon{display:flex;flex:none;color:var(--dsw-alias-label-tertiary)}',
      '.rw-dir-icon{display:flex;flex:none;color:#dcb67a}',
      '.rw-row-msg{display:flex;align-items:center;gap:6px;padding:3px 8px 3px 24px;font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-tertiary)}',
      '.rw-glyph{display:inline-flex;align-items:center;justify-content:center;flex:none;font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-weight:700;letter-spacing:-.02em;line-height:1;box-sizing:border-box}',
      '.rw-editor{display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;background:var(--rw-bg,var(--dsw-alias-bg-base));color:var(--rw-fg,var(--dsw-alias-label-primary))}',
      '.rw-editor-head{display:flex;align-items:center;gap:6px;padding:5px 8px;border-bottom:1px solid var(--rw-border,var(--dsw-alias-border-l1));min-width:0;background:var(--rw-head-bg,var(--dsw-alias-bg-layer-1))}',
      '.rw-editor-title{display:flex;flex-direction:column;gap:0;min-width:0;flex:1 1 auto}',
      '.rw-editor-name{font-size:12.5px;line-height:18px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-editor-path{font-size:10px;line-height:14px;opacity:.72;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:ui-monospace,"Cascadia Code",Consolas,monospace}',
      '.rw-editor-body{display:flex;flex:1 1 auto;min-height:0;position:relative}',
      '.rw-code{display:flex;flex:1 1 auto;min-height:0;position:relative}',
      '.rw-gutter{flex:none;overflow:hidden;padding:8px 6px 8px 8px;text-align:right;color:var(--rw-gutter-fg,var(--dsw-alias-label-tertiary));background:var(--rw-gutter-bg,var(--dsw-alias-bg-layer-1));border-right:1px solid var(--rw-border,var(--dsw-alias-border-l1));user-select:none;z-index:2}',
      '.rw-gutter-inner{font:12px/18px ui-monospace,"Cascadia Code",Consolas,monospace;white-space:pre}',
      '.rw-code-area{position:relative;flex:1 1 auto;min-width:0;min-height:0;overflow:hidden}',
      '.rw-highlight{position:absolute;inset:0;margin:0;overflow:hidden;pointer-events:none;padding:8px 10px 8px 6px;font:12.5px/18px ui-monospace,"Cascadia Code",Consolas,monospace;white-space:pre;tab-size:4;color:var(--rw-fg,var(--dsw-alias-label-primary));z-index:0}',
      '.rw-textarea{position:absolute;inset:0;width:100%;height:100%;resize:none;border:0;outline:none;background:transparent;color:transparent;caret-color:var(--rw-caret,var(--dsw-alias-label-primary));padding:8px 10px 8px 6px;font:12.5px/18px ui-monospace,"Cascadia Code",Consolas,monospace;white-space:pre;overflow:auto;tab-size:4;z-index:1}',
      '.rw-textarea::selection{background:var(--rw-selection,rgba(90,140,220,.35))}',
      '.rw-textarea::-webkit-scrollbar{width:10px;height:10px}',
      '.rw-editor-status{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:3px 8px;border-top:1px solid var(--rw-border,var(--dsw-alias-border-l1));font-size:10.5px;line-height:16px;color:var(--rw-status-fg,var(--dsw-alias-label-tertiary));background:var(--rw-head-bg,var(--dsw-alias-bg-layer-1))}',
      '.rw-status-chip{display:inline-flex;align-items:center;gap:4px}',
      '.rw-status-warn{color:var(--dsw-alias-state-warn-primary)}',
      '.rw-status-error{color:var(--dsw-alias-state-error-primary)}',
      '.rw-status-ok{color:var(--dsw-alias-state-success-primary)}',
      '.rw-editor-message{display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:18px;font-size:12.5px;line-height:19px;color:var(--dsw-alias-label-secondary)}',
      '.rw-editor-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;height:100%;padding:24px;text-align:center;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}',
      '.rw-fill{flex:1 1 auto;min-height:0}',
      '.rw-muted{color:var(--dsw-alias-label-tertiary)}',
      '.rw-block{display:block}',
      '.rw-inline{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
      '.rw-kbd{font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-size:10px;padding:1px 4px;border-radius:4px;border:1px solid var(--rw-border,var(--dsw-alias-border-l2));background:var(--rw-gutter-bg,var(--dsw-alias-bg-layer-1))}',
      '.rw-switch{display:inline-flex;align-items:center;gap:8px;cursor:pointer;user-select:none;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.rw-switch input{position:absolute;opacity:0;width:0;height:0}',
      '.rw-switch-track{position:relative;flex:none;width:30px;height:18px;border-radius:999px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);transition:background .12s ease,border-color .12s ease}',
      '.rw-switch-thumb{position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:var(--dsw-alias-label-tertiary);transition:transform .12s ease,background .12s ease}',
      '.rw-switch input:checked + .rw-switch-track{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,transparent);border-color:transparent}',
      '.rw-switch input:checked + .rw-switch-track .rw-switch-thumb{transform:translateX(12px);background:var(--dsw-alias-bg-base)}',
      '.rw-theme-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:10px}',
      '.rw-theme-card{display:flex;flex-direction:column;gap:6px;padding:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1);cursor:pointer;font:inherit;color:inherit;text-align:left}',
      '.rw-theme-card.is-on{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,transparent)}',
      '.rw-theme-preview{display:flex;flex-direction:column;gap:3px;height:52px}',
      '.rw-theme-band{display:flex;align-items:center;gap:5px;flex:1;min-height:0;padding:0 8px;border:1px solid transparent;border-radius:6px;font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-size:11px;line-height:1;overflow:hidden}',
      '.rw-theme-aa{font-weight:600;margin-right:auto;letter-spacing:.02em}',
      '.rw-theme-dot{width:7px;height:7px;border-radius:50%;flex:none;opacity:.9}',
      '.rw-theme-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-theme-check{color:var(--dsw-alias-brand-primary);font-weight:700;flex:none}',
      '.rw-theme-card:hover{border-color:var(--dsw-alias-border-l3,rgba(127,127,127,.4));background:var(--dsw-alias-bg-layer-1)}',
      '.rw-theme-card.is-on:hover{border-color:var(--dsw-alias-brand-primary)}',
      '.rw-theme-label{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px;line-height:18px}',
      '.rw-theme-kind{font-size:10px;line-height:14px;padding:0 4px;border-radius:3px;border:1px solid currentColor;color:var(--dsw-alias-label-tertiary)}',
      '.rw-tabs{display:flex;gap:4px;padding:3px;border-radius:9px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1)}',
      '.rw-tab{flex:1 1 auto;height:var(--rw-h-sm);display:inline-flex;align-items:center;justify-content:center;gap:6px;border:0;border-radius:var(--rw-r-sm);background:transparent;font:inherit;font-size:12px;color:var(--dsw-alias-label-secondary);cursor:pointer}',
      '.rw-tab.is-on{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600;box-shadow:0 0 0 1px var(--dsw-alias-border-l1)}',
      '.rw-top-layer{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:transparent;overflow:visible;color:inherit}',
      '.rw-top-layer::backdrop{background:rgba(0,0,0,.42);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px)}',
      // A theme can make the sheet translucent (the mica / floating-card look),
      // and because the sheet now lives in the top layer the host's own blur no
      // longer applies to it — the page behind would show through as readable
      // mirrored text. Blur whatever sits behind the sheet so only colour leaks.
      '.rw-top-layer .rw-modal,.rw-top-layer .rw-dialog,.rw-top-layer .rw-welcome{backdrop-filter:blur(18px) saturate(140%);-webkit-backdrop-filter:blur(18px) saturate(140%)}',
      '.rw-modal-backdrop{position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.34)}',
      '.rw-modal{display:flex;flex-direction:column;width:min(620px,100%);max-height:min(760px,88vh);border:1px solid var(--dsw-alias-border-l2);border-radius:16px;background:var(--dsw-alias-bg-overlay);box-shadow:0 18px 60px rgba(0,0,0,.35);overflow:hidden}',
      '.rw-modal-head{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.rw-modal-title{font-size:15px;line-height:22px;font-weight:600;flex:1 1 auto}',
      '.rw-modal-body{display:flex;flex-direction:column;gap:12px;padding:14px 16px;overflow:auto}',
      '.rw-modal-foot{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:12px 16px;border-top:1px solid var(--dsw-alias-border-l1)}',
      '.rw-option-card{display:flex;flex-direction:column;gap:4px;padding:12px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1);cursor:pointer;font:inherit;color:inherit;text-align:left}',
      '.rw-option-card.is-on{border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent)}',
      '.rw-option-title{display:flex;align-items:center;gap:8px;font-size:13px;line-height:20px;font-weight:600}',
      '.rw-option-desc{font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-tertiary)}',
      '.rw-warn-box{padding:8px 10px;border-radius:8px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 8%,var(--dsw-alias-bg-layer-1));font-size:12px;line-height:18px}',
      '.rw-setting-row{display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1)}',
      '.rw-exec-list{display:flex;flex-direction:column;gap:4px;margin-top:8px}',
    '.rw-sync-list{display:flex;flex-direction:column;gap:2px;max-height:260px;overflow:auto;margin:8px 0;padding:6px 8px;border-radius:10px;background:var(--dsw-alias-bg-base)}',
    '.rw-sync-row{display:flex;align-items:center;gap:8px;font-size:12px;line-height:20px}',
    '.rw-sync-tag{flex:none;min-width:52px;color:rgb(150,150,152)}',
    '.rw-sync-path{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--dsw-font-mono,monospace)}',
    '.rw-autopush-list{width:100%;resize:vertical;font-family:var(--dsw-font-mono,monospace);font-size:12px}',
    '.rw-setting-label{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#8b949e);flex:none;white-space:nowrap}',
      '.rw-autopush-card{margin-top:2px;padding-top:12px;border-top:1px solid var(--dsw-alias-separator,rgba(127,127,127,0.18))}',
      '.rw-autopush-head{display:flex;align-items:center;gap:8px;min-width:0}',
    '.rw-autopush-row{display:flex;align-items:center;gap:8px;margin-top:8px}',
    '.rw-known-keys{display:flex;flex-direction:column;gap:6px;margin-top:8px}',
    '.rw-known-key{display:flex;align-items:center;gap:10px}',
    '.rw-known-key-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}',
    '.rw-known-key-host{font-size:12px;color:var(--dsw-alias-text-2)}',
    '.rw-known-key-fp{font-size:11px;font-family:var(--dsw-font-mono,monospace);color:var(--dsw-alias-text-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-exec-item{display:flex;align-items:center;gap:8px;padding:7px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);cursor:pointer;font-size:13px}',
      '.rw-exec-item input[type=checkbox]{margin:0;flex:none}',
      '.rw-exec-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-exec-meta{flex:none;color:var(--dsw-alias-text-3);font-size:12px;font-variant-numeric:tabular-nums}',
      '.rw-shortcut-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:4px 16px}',
      '.rw-shortcut-row{display:flex;align-items:center;gap:10px;min-height:28px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.rw-kbd{display:inline-flex;align-items:center;justify-content:center;min-width:64px;padding:2px 7px;border:1px solid var(--dsw-alias-border-l2);border-bottom-width:2px;border-radius:5px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:11px/16px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:nowrap}',
      '@media (max-width:720px){.rw-theme-grid{grid-template-columns:repeat(auto-fill,minmax(132px,1fr))}.rw-pair{grid-template-columns:minmax(0,1fr)}}',
      '.rw-linked-toolbar{display:flex;align-items:center;gap:4px;padding:5px 8px;border-bottom:1px solid var(--dsw-alias-border-l1);min-width:0;position:relative;z-index:5}',
      '.rw-menu-wrap{position:relative;display:inline-flex;flex:none}',
      '.rw-toolbar-sep{width:1px;height:16px;margin:0 2px;background:var(--dsw-alias-border-l1);flex:none}',
      '.rw-toolbar-title{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;font-weight:600}',
      '.rw-icon-btn.is-on{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent);color:var(--dsw-alias-brand-primary)}',
      '.rw-popover{position:absolute;top:calc(100% + 4px);right:0;z-index:45;min-width:200px;max-height:var(--rw-menu-max);overflow-y:auto;overscroll-behavior:contain;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--rw-r-md);background:var(--dsw-alias-bg-overlay);box-shadow:var(--rw-menu-shadow)}',
      '.rw-popover-label{padding:4px 8px 2px;font-size:10.5px;line-height:16px;letter-spacing:.03em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary)}',
      '.rw-popover-row{display:flex;align-items:center;gap:2px}',
      '.rw-popover-row>button:first-child{flex:1 1 auto;min-width:0}',
      '.rw-popover-locate{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:4px;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer;flex:none}',
      '.rw-popover-locate:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14));color:var(--dsw-alias-label-primary)}',
      '.rw-popover-clear{width:100%;margin-top:4px;padding:5px 9px;border:0;border-top:1px solid var(--dsw-alias-border-l1);background:transparent;color:var(--dsw-alias-label-secondary,#8b949e);font:inherit;font-size:11.5px;text-align:left;cursor:pointer}',
      '.rw-popover-clear:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary)}',
      '.rw-popover-empty{padding:6px 9px;font-size:11.5px;color:var(--dsw-alias-label-tertiary)}',
      '.rw-popover-item{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:var(--rw-h-sm);padding:0 8px;border:0;border-radius:var(--rw-r-sm);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:var(--rw-fs-base);cursor:pointer;text-align:left}',
      '.rw-popover-item:hover:not(:disabled){background:var(--rw-hover)}',
      '.rw-popover-item:disabled{opacity:.42;cursor:default}',
      '.rw-popover-item.is-on{color:var(--dsw-alias-brand-primary)}',
      '.rw-menu-backdrop{position:fixed;inset:0;z-index:40}',
      '.rw-searchbar{display:flex;align-items:center;gap:6px;margin:6px 8px 0;padding:0 8px;height:30px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);flex:none}',
      '.rw-searchbar input{flex:1 1 auto;border:0;outline:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;min-width:0}',
      '.rw-search-flags{display:inline-flex;align-items:center;gap:2px;flex:none}',
      '.rw-chips{display:flex;gap:4px;padding:6px 8px 0;overflow:auto;flex:none}',
      '.rw-chip-btn{display:inline-flex;align-items:center;gap:4px;max-width:190px;padding:1px 7px;border-radius:var(--rw-r-sm);border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:16px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:none}',
      '.rw-chip-btn.is-on{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent)}',
      '.rw-linked-body{display:flex;flex-direction:column;flex:1 1 auto;min-height:0}',
      // Both trees share the pane evenly: a zero flex-basis is what makes the
      // split equal, an auto basis (or a max-height cap) sizes each section by
      // its own rows and leaves the shorter one with dead space.
      '.rw-tree-section{display:flex;flex-direction:column;min-height:0;flex:1 1 0}',
      '.rw-tree-section.is-bottom{border-top:1px solid var(--dsw-alias-border-l1)}',
      '.rw-tree-section-head{display:flex;align-items:center;gap:6px;padding:4px 8px;font-size:10.5px;line-height:16px;letter-spacing:.03em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary);background:var(--dsw-alias-bg-layer-1);border-bottom:1px solid var(--dsw-alias-border-l1);flex:none}',
      '.rw-tree-section-body{flex:1 1 auto;min-height:0;overflow:auto;padding:4px 6px}',
      '.rw-change-list{flex:1 1 auto;min-height:0;overflow:auto;padding:6px 8px}',
      '.rw-change-group{margin-bottom:10px}',
      '.rw-change-group-title{display:flex;align-items:center;gap:6px;padding:2px 4px 4px;font-size:10.5px;line-height:16px;letter-spacing:.03em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary)}',
      '.rw-change-row{display:flex;align-items:center;gap:6px;width:100%;padding:3px 4px;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer;text-align:left;box-sizing:border-box}',
      '.rw-change-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}',
      '.rw-change-row.is-disabled{opacity:.45;cursor:default}',
      '.rw-st-badge{display:inline-flex;align-items:center;justify-content:center;flex:none;width:16px;height:16px;border-radius:3px;font-family:ui-monospace,Consolas,monospace;font-size:9px;font-weight:700;color:#fff}',
      '.rw-st-modified{background:#e2a03f}.rw-st-added{background:#3fb950}.rw-st-deleted{background:#f85149}.rw-st-renamed{background:#58a6ff}.rw-st-untracked{background:#8b949e}.rw-st-conflicted{background:#d29922}.rw-st-copied{background:#58a6ff}',
      '.rw-change-path{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1 1 auto;min-width:0}',
      '.rw-change-meta{flex:none;font-size:10.5px;color:var(--dsw-alias-label-tertiary)}',
      '.rw-search-results{flex:1 1 auto;min-height:0;overflow:auto;padding:6px 8px}',
      '.rw-result-row{display:flex;align-items:center;gap:6px;width:100%;padding:4px;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer;text-align:left}',
      '.rw-result-row.is-content{flex-direction:column;align-items:stretch;gap:1px}',
      '.rw-result-head{display:flex;align-items:center;gap:6px;min-width:0}',
      '.rw-result-line{flex:none;font-size:11px;color:var(--dsw-alias-label-secondary)}',
      '.rw-result-preview{display:block;font-size:11px;line-height:15px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.rw-result-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}',
      '.rw-result-file{display:flex;align-items:center;gap:6px;width:100%;padding:4px;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer;text-align:left}',
      '.rw-result-file:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}',
      '.rw-result-file-rows{padding-left:14px}',
      '.rw-hint-row{padding:9px 6px;font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-tertiary)}',
      '.rw-linked-notice{margin:6px 8px 0}',
      '.rw-disk{flex:none;font-size:11px;color:var(--dsw-alias-label-secondary,#8b949e);font-variant-numeric:tabular-nums}',
      '.rw-autopush-chip{display:inline-flex;align-items:center;gap:4px;flex:none;padding:0 5px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.16));color:var(--dsw-alias-label-secondary,#8b949e);font-size:10px;letter-spacing:0;text-transform:none}',
      '.rw-autopush-when{font-variant-numeric:tabular-nums;opacity:.8}',
      '.rw-sync-toolbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:2px 0 6px}',
      '.rw-sync-toggle{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--dsw-alias-label-secondary,#8b949e)}',
      '.rw-sync-max{padding:1px 4px;font-size:11.5px;border-radius:6px}',
      '.rw-sync-detail{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10.5px;color:var(--dsw-alias-label-tertiary,#8b949e);font-variant-numeric:tabular-nums}',
      '.rw-sync-delete{flex:none}',
      '.rw-search-history{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:4px 8px 6px}',
      '.rw-search-history-label{font-size:11px;color:var(--dsw-alias-label-secondary,#8b949e);flex:none}',
      '.rw-search-stats{padding:2px 8px 4px;font-size:11px;color:var(--dsw-alias-label-secondary,#8b949e);font-variant-numeric:tabular-nums}',
      '.rw-queue-history{margin-top:12px;border-top:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.28));padding-top:8px}',
      '.rw-queue-history-title{font-size:11px;color:var(--dsw-alias-label-secondary,#8b949e);margin-bottom:4px}',
      '.rw-queue-row.is-history .rw-queue-state{opacity:.75}',
      '.rw-notice-body{display:flex;align-items:flex-start;gap:8px}',
      '.rw-notice-text{flex:1 1 auto;min-width:0;white-space:pre-wrap;word-break:break-word}',
      '.rw-ctx-backdrop{position:fixed;inset:0;z-index:70}',
      '.rw-workspace-body{display:flex;flex:1 1 auto;min-height:0;min-width:0}',
      '.rw-content-pane{display:flex;flex-direction:column;flex:1 1 auto;min-width:0;min-height:0}',
      '.rw-directory-pane{display:flex;flex-direction:column;flex:0 0 auto;max-width:60%;min-width:240px;min-height:0;border-left:1px solid var(--dsw-alias-border-l1)}',
      '.rw-pane-resizer{flex:0 0 6px;align-self:stretch;cursor:col-resize;background:transparent;position:relative;z-index:2;touch-action:none}',
      '.rw-doc{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;min-width:0;background:var(--dsw-alias-bg-base)}',
      '.rw-file-head{display:flex;flex-direction:column;gap:1px;padding:5px 8px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);flex:none;min-width:0}',
      '.rw-file-head-row{display:flex;align-items:center;gap:6px;min-width:0}',
      '.rw-file-head-title{font-size:12.5px;line-height:18px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
      '.rw-file-head-size{flex:none;font-size:var(--rw-fs-xs);line-height:16px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}',
      '.rw-file-head-path{font-family:ui-monospace,"Cascadia Code",Consolas,monospace;font-size:10px;line-height:14px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;padding-left:20px}',
      '.rw-file-head .rw-actions{margin-left:auto;flex:none;flex-wrap:nowrap;gap:2px}',
      '.rw-doc-body{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;overflow:auto;padding:10px}',
      '.rw-outside-actions{display:flex;flex-direction:column;gap:8px;padding:4px 0}',
      '.rw-outside-footer{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 0 2px;border-top:1px solid var(--dsw-alias-border-l1);margin-top:8px;flex:none}',
      '.rw-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:70;max-width:70vw;padding:8px 14px;border-radius:8px;background:var(--dsw-alias-bg-layer-3,#2c2c2e);color:var(--dsw-alias-label-primary);box-shadow:0 8px 24px rgba(0,0,0,.28);font-size:12px;line-height:18px}',
      '.rw-outside-image{display:block;max-width:100%;max-height:100%;margin:0 auto;object-fit:contain}',
      '.rw-outside-text{margin:0;font-family:var(--dsw-alias-font-mono,ui-monospace,SFMono-Regular,Menlo,monospace);font-size:12px;line-height:1.5;white-space:pre-wrap;word-break:break-word;flex:1 1 auto;min-height:0}',
      '.rw-doc-textarea{width:100%;min-height:260px;flex:1 1 auto;resize:none;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:12.5px/18px ui-monospace,"Cascadia Code",Consolas,monospace;outline:none;box-sizing:border-box}',
      '.rw-doc-preview{max-width:920px;margin:0 auto;color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.65;overflow-wrap:anywhere}',
      '.rw-doc-preview h1,.rw-doc-preview h2,.rw-doc-preview h3{line-height:1.3;margin:1em 0 .5em}',
      '.rw-doc-preview pre{background:var(--dsw-alias-bg-layer-2);padding:10px;border-radius:8px;overflow:auto}',
      '.rw-doc-preview table{border-collapse:collapse;margin:.8em 0}',
      '.rw-doc-preview th,.rw-doc-preview td{border:1px solid var(--dsw-alias-border-l2);padding:5px 8px}',
      '.rw-doc-preview img{max-width:100%}',
      '.rw-doc-preview blockquote{border-left:3px solid var(--dsw-alias-border-l2);margin:0;padding-left:10px;color:var(--dsw-alias-label-secondary)}',
      '.rw-html-source{flex:1 1 auto;min-height:0;resize:none;border:0;border-radius:0;font-family:var(--dsw-alias-font-mono,ui-monospace,SFMono-Regular,Menlo,monospace);font-size:12px;line-height:1.55}',
      '.rw-tab-crash{padding:14px;display:flex;flex-direction:column;align-items:flex-start}',
      '.rw-toc{position:absolute;top:calc(100% + 6px);right:0;z-index:45;width:240px;max-height:var(--rw-menu-max);display:flex;flex-direction:column;background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--rw-r-md);box-shadow:var(--rw-menu-shadow);overflow:hidden}',
      '.rw-toc-list{display:flex;flex-direction:column;overflow:auto;overscroll-behavior:contain;padding:4px}',
      '.rw-toc-item{display:flex;align-items:center;width:100%;min-height:var(--rw-h-sm);text-align:left;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:var(--rw-fs-base);line-height:18px;padding:0 8px;border-radius:var(--rw-r-sm);cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.rw-toc-item:hover{background:var(--rw-hover)}',
      '.rw-toc-l1{font-weight:600}',
      '.rw-toc-l2{padding-left:20px}',
      '.rw-toc-l3{padding-left:34px;color:var(--dsw-alias-label-secondary)}',
      '.rw-doc-frame{flex:1 1 auto;width:100%;min-height:0;border:0;background:#fff}',
      '.rw-doc-page{display:block;margin:0 auto;max-width:100%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.18);border-radius:2px}',
      '.rw-doc-pdf-page{display:block;max-width:100%;margin:0 auto 10px;border:1px solid var(--dsw-alias-border-l2);box-shadow:0 2px 10px rgba(0,0,0,.08);background:#fff}',
      '.rw-doc-field{display:flex;align-items:center;gap:8px;margin:6px 0}',
      '.rw-doc-field label{font-size:11.5px;color:var(--dsw-alias-label-tertiary);min-width:38px}',
      '.rw-doc-input{height:28px;padding:0 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;box-sizing:border-box}',
      '.rw-doc-block{border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:7px;margin:0 0 8px;background:var(--dsw-alias-bg-layer-1)}',
      '.rw-doc-block-label{font-size:10px;line-height:15px;color:var(--dsw-alias-label-tertiary);margin-bottom:3px}',
      '.rw-doc-block textarea{width:100%;min-height:52px;resize:vertical;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;outline:none;box-sizing:border-box}',
      '.rw-doc-table{border-collapse:collapse;width:100%;margin:0 0 10px;font-size:12px}',
      '.rw-doc-table td{border:1px solid var(--dsw-alias-border-l2);padding:0}',
      '.rw-doc-table input{width:100%;border:0;background:transparent;padding:4px 5px;font:inherit;color:var(--dsw-alias-label-primary);outline:none;box-sizing:border-box}',
      '.rw-doc-tabs{display:flex;gap:3px;padding:5px;border-bottom:1px solid var(--dsw-alias-border-l1);overflow:auto;flex:none}',
      '.rw-doc-note{padding:3px 10px;font-size:11px;color:var(--dsw-alias-label-tertiary);border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.rw-load-more{width:100%;border:0;background:transparent;cursor:pointer;text-align:left;font:inherit;font-size:11.5px;color:var(--dsw-alias-brand-primary)}',
      '.rw-load-more:hover{text-decoration:underline}',
      '.rw-load-more:disabled{opacity:.6;cursor:default}',
      '.rw-filter-row{padding:4px 8px;border-bottom:1px solid var(--dsw-alias-border-l1)}',
      '.rw-filter-row .rw-input{width:100%}',
      '.rw-find-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-l1)}',
      '.rw-find-bar .rw-input{height:26px;font-size:11.5px;min-width:120px;flex:0 1 160px}',
      '.rw-find-counter{font-size:11px;color:var(--dsw-alias-label-tertiary);white-space:nowrap}',
      '.rw-compare-root{font-family:ui-monospace,Consolas,monospace;font-size:11px}',
      '.rw-compare-section{margin:0 0 8px}',
      '.rw-compare-title{font-size:11.5px;font-weight:600;padding:2px 0}',
      '.rw-compare-empty{font-size:11px;color:var(--dsw-alias-label-tertiary);padding-left:8px}',
      '.rw-compare-row{display:flex;width:100%;gap:8px;align-items:center;border:0;background:transparent;cursor:pointer;text-align:left;font:inherit;font-size:11px;padding:3px 6px;border-radius:4px}',
      '.rw-compare-row:hover{background:var(--dsw-alias-interactive-bg-hover)}',
      '.rw-compare-path{flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-compare-size{flex:0 0 auto;color:var(--dsw-alias-label-tertiary)}',
      '.rw-compare-item{display:flex;align-items:center;gap:4px}',
      '.rw-compare-item .rw-compare-row{flex:1 1 auto;min-width:0}',
      '.rw-compare-actions{display:flex;gap:4px;flex:0 0 auto;padding-right:4px}',
      '.rw-compare-act{border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:10.5px;padding:1px 6px;border-radius:4px;cursor:pointer;white-space:nowrap}',
      '.rw-compare-act:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
      '.rw-search-mode{display:flex;gap:2px;flex:0 0 auto}',
      '.rw-doc-find{flex:0 0 auto}',
      '.rw-dialog-note{font-size:11px;color:var(--dsw-alias-label-tertiary);padding:2px 0}',
      '.rw-dialog-error{color:var(--dsw-alias-state-error-primary)}',
      '.rw-row.is-drop-target{outline:1px dashed var(--dsw-alias-brand-primary);outline-offset:-1px}',
      '.rw-doc-tab{padding:2px 8px;border:1px solid transparent;border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11.5px;cursor:pointer;white-space:nowrap}',
      '.rw-doc-tab.is-on{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary)}',
      '.rw-doc-grid{width:100%;border-collapse:collapse;font-size:11.5px}',
      '.rw-doc-grid th{position:sticky;top:0;background:var(--dsw-alias-bg-layer-2);font-weight:500;color:var(--dsw-alias-label-tertiary);padding:3px 4px;border:1px solid var(--dsw-alias-border-l1);z-index:1}',
      '.rw-doc-grid td{border:1px solid var(--dsw-alias-border-l1);padding:0;min-width:60px}',
      '.rw-doc-grid input{width:100%;border:0;background:transparent;padding:3px 4px;font:inherit;color:var(--dsw-alias-label-primary);outline:none;box-sizing:border-box}',
      '.rw-pane-resizer:hover,.rw-pane-resizer:active{background:var(--dsw-alias-brand-primary)}',
      '.rw-directory-head{display:flex;align-items:center;gap:6px;padding:5px 8px;font-size:10.5px;line-height:16px;letter-spacing:.03em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary);background:var(--dsw-alias-bg-layer-1);border-bottom:1px solid var(--dsw-alias-border-l1);flex:none}',
      '.rw-directory-body{display:flex;flex-direction:column;flex:1 1 auto;min-height:0}',
      '.rw-file-tabs{display:flex;align-items:stretch;gap:2px;min-height:28px;padding:2px 6px;background:var(--dsw-alias-bg-layer-1);border-bottom:1px solid var(--dsw-alias-border-l1);flex:none;min-width:0}',
      '.rw-file-tabs-scroll{display:flex;align-items:stretch;gap:2px;flex:1 1 auto;min-width:0;overflow-x:auto;overflow-y:hidden}',
      '.rw-file-tab{display:inline-flex;align-items:center;gap:5px;max-width:180px;height:var(--rw-h-row);padding:0 4px 0 7px;border:1px solid transparent;border-radius:var(--rw-r-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:var(--rw-fs-md);line-height:20px;cursor:pointer;flex:none}',
      '.rw-file-tab:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}',
      '.rw-file-tab.is-on{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary)}',
      '.rw-file-tab:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4176e6));outline-offset:-2px}',
      '.rw-file-tab-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-file-tab-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-label-tertiary);flex:none}',
      '.rw-file-tab-close{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;padding:0;border:0;border-radius:var(--rw-r-xs);background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer}',
      '.rw-file-tab-close:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.16));color:var(--dsw-alias-label-primary)}',

      '.rw-content-body{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;overflow:hidden}',
      '.rw-placeholder{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;flex:1 1 auto;padding:24px;color:var(--dsw-alias-label-tertiary);text-align:center}',
      '.rw-placeholder-title{font-size:14px;line-height:20px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
      '.rw-placeholder-hint{font-size:11.5px;line-height:17px}',
      '.rw-tree-toolbar-title{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.rw-mode-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}',
      '.rw-mode-card{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:3px;min-height:58px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;text-align:left}',
      '.rw-mode-card:hover{border-color:var(--dsw-alias-border-l3,rgba(127,127,127,.4))}',
      '.rw-mode-card.is-on{border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,transparent)}',
      '.rw-mode-card.is-on .rw-mode-name{color:var(--dsw-alias-brand-primary)}',
      '.rw-btn.is-on{border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent);color:var(--dsw-alias-label-primary);font-weight:600}',
      '.rw-btn.is-on:hover{border-color:var(--dsw-alias-brand-primary)}',
      '.rw-mode-name{font-size:12px;font-weight:600;line-height:17px}',
      '.rw-mode-desc{font-size:10.5px;line-height:14px;color:var(--dsw-alias-label-tertiary)}',
      '.rw-ctx-menu{position:fixed;min-width:200px;max-height:var(--rw-menu-max);overflow:auto;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--rw-r-md);background:var(--dsw-alias-bg-overlay);box-shadow:var(--rw-menu-shadow);z-index:71;font-size:12px;user-select:none}',
      '.rw-ctx-item{display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%;min-height:var(--rw-h-sm);padding:0 8px;border:0;border-radius:var(--rw-r-sm);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:var(--rw-fs-base);line-height:20px;cursor:pointer;text-align:left;position:relative}',
      '.rw-ctx-item:hover:not(.is-disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14))}',
      '.rw-ctx-item.is-disabled{opacity:.42;cursor:default}',
      '.rw-ctx-sep{height:1px;margin:4px 0;background:var(--dsw-alias-border-l1)}',
      '.rw-ctx-arrow{display:inline-flex;color:var(--dsw-alias-label-tertiary)}',
      '.rw-ctx-sub{display:none;position:absolute;left:100%;top:0;min-width:170px;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--rw-r-md);background:var(--dsw-alias-bg-overlay);box-shadow:var(--rw-menu-shadow)}',
      '.rw-ctx-item.has-sub:hover .rw-ctx-sub{display:block}',
      '.rw-dialog-backdrop{position:fixed;inset:0;z-index:80;padding:24px;background:rgba(0,0,0,.34);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center}',
      // D4: dialogs share the add-workspace modal's frame so a confirm never
      // looks like a foreign panel next to it.
      '.rw-dialog{width:min(460px,calc(100vw - 48px));max-height:min(80vh,620px);overflow:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:16px;background:var(--dsw-alias-bg-overlay);box-shadow:0 18px 60px rgba(0,0,0,.35);padding:18px 20px}',
      '.rw-dialog-title{font-size:15px;font-weight:600;line-height:22px;margin-bottom:10px}',
      '.rw-dialog-label{display:block;margin:7px 0 4px;font-size:11.5px;color:var(--dsw-alias-label-tertiary)}',
      '.rw-dialog-input{width:100%;box-sizing:border-box;padding:6px 9px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;outline:none}',
      '.rw-dialog-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}',
      '.rw-dialog-message{font-size:13px;line-height:19px;color:var(--dsw-alias-label-secondary)}',
      // First-run welcome card: sits in shell.overlay, so the backdrop is its own.
      '.rw-welcome-backdrop{position:fixed;inset:0;z-index:2000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.42)}',
      '.rw-welcome{position:relative;width:min(470px,100%);max-height:min(86vh,700px);overflow:auto;box-sizing:border-box;padding:22px 22px 18px;border:1px solid var(--dsw-alias-border-l2);border-radius:18px;background:var(--dsw-alias-bg-layer-2);box-shadow:0 26px 70px rgba(0,0,0,.42);color:var(--dsw-alias-label-primary)}',
      '.rw-welcome-x{position:absolute;top:12px;right:12px;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer}',
      '.rw-welcome-x:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14))}',
      '.rw-welcome-eyebrow{display:inline-flex;align-items:center;gap:6px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary)}',
      '.rw-welcome-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-brand-primary)}',
      '.rw-welcome-title{margin:8px 0 0;font-size:19px;line-height:26px;font-weight:650}',
      '.rw-welcome-lead{margin:8px 0 0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}',
      '.rw-welcome-rows{display:flex;flex-direction:column;gap:8px;margin:16px 0 0}',
      '.rw-welcome-row{padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-base)}',
      '.rw-welcome-row-main{font-size:13px;line-height:19px;font-weight:600}',
      '.rw-welcome-row-where{margin-top:2px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.rw-welcome-foot{display:flex;align-items:center;gap:10px;margin-top:18px}',
      '.rw-welcome-foot .rw-btn{height:32px;padding:0 16px;text-decoration:none}',
      '.rw-props{display:grid;grid-template-columns:70px minmax(0,1fr);gap:5px 9px;font-size:12px;line-height:18px}',
      '.rw-props-key{color:var(--dsw-alias-label-tertiary)}',
      '.rw-props-value{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-image-preview{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}',
      '.rw-image-stage{display:block;flex:1 1 auto;min-height:0;overflow:auto;padding:18px;text-align:center;background:repeating-conic-gradient(var(--dsw-alias-bg-layer-1) 0% 25%,var(--dsw-alias-bg-base) 0% 50%) 50%/18px 18px}',
      '.rw-image-canvas{display:inline-block;min-width:100%;min-height:100%;box-sizing:border-box}',
      '.rw-image{display:inline-block;max-width:none;max-height:none;vertical-align:top;border-radius:4px;box-shadow:0 2px 16px rgba(0,0,0,.18)}',
      '.rw-image-tools{display:flex;align-items:center;gap:4px;flex:none}',
      '.rw-image-zoom{min-width:52px;text-align:center;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.rw-html-preview{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}',
      '.rw-html-stage{flex:1 1 auto;min-height:0;background:#fff;position:relative}',
      '.rw-html-frame{display:block;width:100%;height:100%;border:0;background:#fff}',
      '.rw-csv-wrap{flex:1 1 auto;min-height:0;overflow:auto;background:var(--dsw-alias-bg-base)}',
      '.rw-csv-table{border-collapse:collapse;font:12px/18px ui-monospace,"Cascadia Code",Consolas,monospace;min-width:100%}',
      '.rw-csv-table th{position:sticky;top:0;z-index:1;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-tertiary);font-weight:600;text-align:left;padding:4px 8px;border:1px solid var(--dsw-alias-border-l1);white-space:nowrap}',
      '.rw-csv-table td{height:26px;box-sizing:border-box;padding:3px 8px;border:1px solid var(--dsw-alias-border-l1);vertical-align:top;max-width:360px;overflow-wrap:anywhere}',
      '.rw-csv-table tr:nth-child(even) td{background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 52%,transparent)}',
      '.rw-csv-note{padding:5px 9px;font-size:10.5px;color:var(--dsw-alias-label-tertiary);border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}',
      '.rw-queue-row{display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--dsw-alias-border-l1);font-size:12px}',
      '.rw-rename-preview{max-height:min(38vh,300px);overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:4px 8px;margin:2px 0 10px}',
      '.rw-rename-row{display:flex;align-items:center;gap:6px;padding:3px 0;font-size:12px;line-height:18px}',
      '.rw-rename-row.is-bad{color:var(--dsw-alias-state-error-primary)}',
      '.rw-rename-from{flex:1 1 0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary)}',
      '.rw-rename-arrow{flex:none;color:var(--dsw-alias-label-tertiary)}',
      '.rw-rename-to{flex:1 1 0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}',
      '.rw-queue-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.rw-queue-state{flex:none;font-size:10.5px;color:var(--dsw-alias-label-tertiary)}',
    ].join('\n');

    function installStyles() {
      var id = 'dsh-linked-workspace/styles';
      if (typeof document === 'undefined' || !document.head) return function () {};
      var existing = document.querySelector('style[data-plugin-css="' + id + '"]');
      if (existing) return function () {};
      var tag = document.createElement('style');
      tag.setAttribute('data-plugin', 'dsh-linked-workspace');
      tag.setAttribute('data-plugin-css', id);
      tag.textContent = CSS;
      document.head.appendChild(tag);
      return function () {
        try { tag.remove(); } catch (error) { /* ignore */ }
      };
    }

    // ── workspace row icons ────────────────────────────────────────────────
    // DSH renders a fixed folder glyph for every workspace row; the sidebar
    // gives plugins no per-row icon slot. This stylesheet swaps that glyph for
    // the icon of the workspace kind (identified by the documented
    // data-row-key attribute). If the host markup ever changes the selector
    // simply stops matching and the folder glyph stays — a safe degradation.

    // Filled 1024-unit shapes, shared by the row masks and the JSX icons so a
    // workspace looks the same in the sidebar, the settings cards, the dialogs
    // and the sidebar "+" menu.
    // Linked workspace: two interlocking chain links (local ⇄ remote).
    var LINKED_ICON_PATHS = [
      'M861.866667 164.266667c-87.466667-87.466667-230.4-89.6-320-2.133334l-68.266667 68.266667c-12.8 12.8-12.8 32 0 44.8s32 12.8 44.8 0l68.266667-68.266667c64-61.866667 166.4-61.866667 230.4 2.133334 64 64 64 168.533333 2.133333 232.533333l-117.333333 119.466667c-34.133333 34.133333-81.066667 51.2-128 49.066666-46.933333-4.266667-91.733333-27.733333-119.466667-66.133333-10.666667-14.933333-29.866667-17.066667-44.8-6.4-14.933333 10.666667-17.066667 29.866667-6.4 44.8 40.533333 53.333333 100.266667 87.466667 166.4 91.733333h17.066667c59.733333 0 119.466667-23.466667 162.133333-68.266666l117.333333-119.466667c83.2-89.6 83.2-234.666667-4.266666-322.133333z',
      'M505.6 750.933333l-66.133333 68.266667c-64 61.866667-166.4 61.866667-230.4-2.133333-64-64-64-168.533333-2.133334-232.533334l117.333334-119.466666c34.133333-34.133333 81.066667-51.2 128-49.066667 46.933333 4.266667 91.733333 27.733333 119.466666 66.133333 10.666667 14.933333 29.866667 17.066667 44.8 6.4 14.933333-10.666667 17.066667-29.866667 6.4-44.8-40.533333-53.333333-100.266667-87.466667-166.4-91.733333-66.133333-4.266667-130.133333 19.2-177.066666 66.133333l-117.333334 119.466667c-85.333333 89.6-85.333333 234.666667 2.133334 322.133333 44.8 44.8 102.4 66.133333 162.133333 66.133334 57.6 0 115.2-21.333333 160-64l66.133333-68.266667c12.8-12.8 12.8-32 0-44.8-14.933333-10.666667-34.133333-10.666667-46.933333 2.133333z',
    ];
    // Remote workspace: a display with an outbound arrow — the session itself
    // runs on the far side of the connection.
    var REMOTE_ICON_PATHS = [
      'M896 64a64 64 0 0 1 64 64v608a64 64 0 0 1-64 64H128a64 64 0 0 1-64-64V128a64 64 0 0 1 64-64h768z m-12.8 76.8H140.8v582.4h742.4V140.8z',
      'M320 883.2m38.4 0l307.2 0q38.4 0 38.4 38.4l0 0q0 38.4-38.4 38.4l-307.2 0q-38.4 0-38.4-38.4l0 0q0-38.4 38.4-38.4Z',
      'M262.4 224h243.2a38.4 38.4 0 1 1 0 76.8H351.808L586.24 535.168a38.4 38.4 0 0 1 4.032 49.536l-4.032 4.736-4.736 4.032a38.4 38.4 0 0 1-49.6-4.032L300.8 358.272 300.8 505.6a38.4 38.4 0 0 1-76.8 0V262.4a38.4 38.4 0 0 1 38.4-38.4z',
    ];

    // Settings-nav glyph: a stack of sheets (the linked / remote pairing sits on
    // top of the plain local workspace). Registered through the host's
    // `settings.section.icon` seat so the settings list shows it instead of the
    // default gear.
    var SETTINGS_ICON_PATHS = [
      'M20.66204445 509.34044445l475.70488888 256.27306667A35.10044445 35.10044445 0 0 0 542.72 753.6896a31.07271111 31.07271111 0 0 0-10.71786667-42.60977778c-0.63715555-0.38684445-1.29706667-0.73955555-1.96835555-1.08088888L54.35164445 453.72586667a35.11182222 35.11182222 0 0 0-46.31893334 11.91253333 31.08408889 31.08408889 0 0 0 10.68373334 42.63253334c0.62577778 0.37546667 1.28568889 0.73955555 1.9456 1.06951111z',
      'M972.07182222 453.72586667l-475.70488889 256.27306667a31.07271111 31.07271111 0 0 0-13.65333333 41.75644444c0.34133333 0.65991111 0.69404445 1.30844445 1.06951111 1.93422222 9.29564445 15.38275555 30.04871111 20.69617778 46.31893334 11.92391112L1005.79555555 509.34044445a31.07271111 31.07271111 0 0 0 13.76711112-41.73368889c-0.32995555-0.67128889-0.69404445-1.31982222-1.13777778-1.96835556a35.10044445 35.10044445 0 0 0-46.35306667-11.91253333z',
      'M20.66204445 701.54524445l475.70488888 256.27306667A35.10044445 35.10044445 0 0 0 542.72 945.84888889a31.07271111 31.07271111 0 0 0-10.71786667-42.60977777c-0.63715555-0.38684445-1.29706667-0.75093333-1.96835555-1.13777778L54.35164445 645.93066667a35.11182222 35.11182222 0 0 0-46.31893334 11.91253333 31.08408889 31.08408889 0 0 0 10.68373334 42.63253334c0.62577778 0.37546667 1.28568889 0.75093333 1.9456 1.06951111z',
      'M972.07182222 645.93066667l-475.70488889 256.27306667a31.07271111 31.07271111 0 0 0-13.65333333 41.75644444c0.34133333 0.65991111 0.69404445 1.30844445 1.06951111 1.93422222 9.29564445 15.38275555 30.04871111 20.69617778 46.31893334 11.92391112L1005.79555555 701.54524445a31.07271111 31.07271111 0 0 0 13.76711112-41.73368889c-0.32995555-0.67128889-0.69404445-1.31982222-1.13777778-1.96835556a35.10044445 35.10044445 0 0 0-46.35306667-11.91253333z',
      'M500.62222222 122.496L142.32462222 291.62666667 512 509.34044445l357.48977778-196.36906667z m3.77742223-70.54222222l483.04355555 249.42364444a13.75573333 13.75573333 0 0 1 6.53084445 17.80622223 12.12871111 12.12871111 0 0 1-5.12 5.50684444L520.64711111 581.76a13.23235555 13.23235555 0 0 1-13.07306666-0.38684444L23.54062222 296.24604445a13.65333333 13.65333333 0 0 1-5.44995555-18.20444445 12.25386667 12.25386667 0 0 1 5.44995555-5.13137778l469.17404445-221.27502222a13.18684445 13.18684445 0 0 1 11.71911111 0.31857778z',
    ];

    var ICON_DISCONNECTED_COLOR = '#f85149';
    var ICON_BUSY_COLOR = '#2f81f7';

    function iconMaskUrl(paths) {
      var markup = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="black">'
        + paths.map(function (path) { return '<path d="' + path + '"/>'; }).join('')
        + '</svg>';
      return 'url("data:image/svg+xml,' + encodeURIComponent(markup) + '")';
    }

    var LINKED_ICON_MASK = iconMaskUrl(LINKED_ICON_PATHS);
    var REMOTE_ICON_MASK = iconMaskUrl(REMOTE_ICON_PATHS);

    function workspaceIconStyleTag() {
      if (typeof document === 'undefined' || !document.head) return null;
      var selector = 'style[data-plugin-css="dsh-linked-workspace/workspace-icons"]';
      var tag = document.querySelector(selector);
      if (tag) return tag;
      tag = document.createElement('style');
      tag.setAttribute('data-plugin', 'dsh-linked-workspace');
      tag.setAttribute('data-plugin-css', 'dsh-linked-workspace/workspace-icons');
      document.head.appendChild(tag);
      return tag;
    }

    function stateOf(item) {
      var status = item && item.status;
      var state = status && status.state;
      return typeof state === 'string' && state !== '' ? state : 'idle';
    }

    function isDisconnected(item) {
      return stateOf(item) === 'error';
    }

    // Rows are React-rendered and get recreated on every sidebar update, so the
    // decorations have to be re-applied. A debounced observer handles that.
    var workspaceRowTips = [];
    var workspaceRowObserver = null;
    var workspaceRowTimer = null;
    var workspaceHoverRecords = {};

    function applyWorkspaceRowTips() {
      if (typeof document === 'undefined') return;
      for (var index = 0; index < workspaceRowTips.length; index += 1) {
        var tip = workspaceRowTips[index];
        var rows = document.querySelectorAll('[data-row-key="workspace:' + tip.id + '"]');
        for (var rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
          var row = rows[rowIndex];
          if (tip.disconnected) row.setAttribute('data-lw-disconnected', 'true');
          else row.removeAttribute('data-lw-disconnected');
          // The native tooltip would pop up next to the hover preview card, so
          // the connection state is written into that card instead.
          if (row.hasAttribute('title')) row.removeAttribute('title');
        }
      }
    }

    function queueWorkspaceRowTips() {
      if (typeof window === 'undefined' || workspaceRowTimer !== null) return;
      workspaceRowTimer = window.setTimeout(function () {
        workspaceRowTimer = null;
        applyWorkspaceRowTips();
        applyHoverCards();
      }, 200);
      if (workspaceRowTimer && typeof workspaceRowTimer.unref === 'function') workspaceRowTimer.unref();
    }

    function watchWorkspaceRows() {
      if (workspaceRowObserver !== null) return;
      if (typeof MutationObserver === 'undefined' || typeof document === 'undefined' || !document.body) return;
      try {
        workspaceRowObserver = new MutationObserver(function () { queueWorkspaceRowTips(); });
        // Only structural changes: our own attribute writes must not retrigger it.
        workspaceRowObserver.observe(document.body, { childList: true, subtree: true });
      } catch (error) {
        workspaceRowObserver = null;
      }
    }

    function statusLabel(t, item) {
      var state = stateOf(item);
      if (state === 'error') return item && item.status && item.status.reason === 'lost' ? t('disconnected') : t('errorState');
      return state === 'connected' ? t('connected') : t('idle');
    }

    // ── workspace hover preview ────────────────────────────────────────────
    // The host renders the hover card itself (name / directory / created at)
    // inside a portal that lives outside our row, so it can only be enriched by
    // decorating it after it appears. Class names are hashed, hence the
    // substring selectors.
    var HOVER_CARD_QUERY = '[class*="hoverContent"]';
    var HOVER_LINE_ATTR = 'data-lw-hover-line';
    var hoverCardObserver = null;
    var hoverCardState = typeof WeakMap === 'function' ? new WeakMap() : null;
    // Document panes unmount whenever another tab becomes active, so the view mode
    // (preview or edit) and the reading position have to live outside the component.
    var viewMemory = typeof Map === 'function' ? new Map() : null;

    function recallView(key) {
      if (!viewMemory || !key) return null;
      return viewMemory.get(key) || null;
    }

    function rememberView(key, next) {
      if (!viewMemory || !key || !next) return;
      viewMemory.set(key, Object.assign({}, viewMemory.get(key) || {}, next));
    }

    // The directory tab is torn down whenever another session takes focus, so the
    // open file tabs and the two trees (expansion + already listed entries) are
    // kept per session here: switching sessions and coming back must look untouched.
    var panelMemory = typeof Map === 'function' ? new Map() : null;

    function recallPanel(key) {
      if (!panelMemory || !key) return null;
      return panelMemory.get(key) || null;
    }

    function rememberPanel(key, next) {
      if (!panelMemory || !key || !next) return;
      panelMemory.set(key, Object.assign({}, panelMemory.get(key) || {}, next));
    }

    var RECENT_LIMIT = 12;
    var recentFiles = [];
    var recentListeners = new Set();

    function getRecentFiles() {
      return recentFiles;
    }

    function rememberRecentFile(side, filePath) {
      if (!filePath) return;
      var next = recentFiles.filter(function (item) { return !(item.side === side && item.path === filePath); });
      next.unshift({ side: side, path: filePath, name: basename(filePath) || filePath, at: Date.now() });
      recentFiles = next.slice(0, RECENT_LIMIT);
      recentListeners.forEach(function (listener) {
        try { listener(recentFiles.slice()); } catch (error) { /* a stale listener */ }
      });
    }

    function clearRecentFiles() {
      if (recentFiles.length === 0) return;
      recentFiles = [];
      recentListeners.forEach(function (listener) {
        try { listener([]); } catch (error) { /* a stale listener */ }
      });
    }

    function useRecentFiles() {
      var state = useState(getRecentFiles());
      var setList = state[1];
      useEffect(function () {
        var listener = function (next) { setList(next); };
        recentListeners.add(listener);
        setList(getRecentFiles());
        return function () { recentListeners.delete(listener); };
      }, []);
      return state[0];
    }

    // The panel memory dies with the page: keep the open file tabs in
    // localStorage too, one entry per pane key (session + mode + pinned
    // workspace), so a reload or a Host restart reopens what was open.
    var PANE_TABS_KEY = 'dsh-linked-workspace:pane-tabs';
    var PANE_TABS_LIMIT = 12;
    var PANE_FILES_LIMIT = 24;

    function readPaneTabs() {
      try {
        var raw = window.localStorage.getItem(PANE_TABS_KEY);
        if (!raw) return {};
        var parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
      } catch (error) { return {}; }
    }

    function storedFile(file) {
      if (!file || typeof file !== 'object') return null;
      if (typeof file.key !== 'string' || file.key === '') return null;
      if (file.side !== 'local' && file.side !== 'remote') return null;
      if (typeof file.path !== 'string' || file.path === '') return null;
      var name = typeof file.name === 'string' && file.name !== '' ? file.name : file.path.split('/').pop();
      return { key: file.key, side: file.side, path: file.path, name: name, pinned: file.pinned !== false, line: 0 };
    }

    function recallPaneTabs(key) {
      if (!key) return null;
      var saved = readPaneTabs()[key];
      if (!saved || typeof saved !== 'object') return null;
      var files = (Array.isArray(saved.files) ? saved.files : [])
        .map(storedFile).filter(Boolean).slice(0, PANE_FILES_LIMIT);
      if (files.length === 0) return null;
      var activeKey = typeof saved.activeFileKey === 'string' ? saved.activeFileKey : '';
      var known = false;
      files.forEach(function (file) { if (file.key === activeKey) known = true; });
      if (!known) activeKey = files[files.length - 1].key;
      return { openFiles: files, activeFileKey: activeKey };
    }

    function rememberPaneTabs(key, openFiles, activeFileKey) {
      if (!key) return;
      try {
        var store = readPaneTabs();
        var files = (Array.isArray(openFiles) ? openFiles : []).map(storedFile).filter(Boolean).slice(0, PANE_FILES_LIMIT);
        if (files.length === 0) delete store[key];
        else store[key] = { files: files, activeFileKey: typeof activeFileKey === 'string' ? activeFileKey : '' };
        var keys = Object.keys(store);
        if (keys.length > PANE_TABS_LIMIT) {
          keys.slice(0, keys.length - PANE_TABS_LIMIT).forEach(function (stale) { delete store[stale]; });
        }
        window.localStorage.setItem(PANE_TABS_KEY, JSON.stringify(store));
      } catch (error) { /* a full or blocked localStorage must not break the panel */ }
    }

    function clearHoverLines(card) {
      var injected = card.querySelectorAll('[' + HOVER_LINE_ATTR + ']');
      for (var index = 0; index < injected.length; index += 1) {
        var node = injected[index];
        if (node.parentNode) node.parentNode.removeChild(node);
      }
    }

    /** Repaint the "host · state" line of an already decorated card. */
    function refreshHoverStatus(card, scopeKey) {
      var line = card.querySelector('.rw-hover-host');
      if (!line) return;
      var record = workspaceHoverRecords[scopeKey];
      if (!record || !record.remotePath) return;
      var nextText = record.host ? record.host + ' · ' + record.status : record.status;
      var nextClass = 'rw-hover-host' + (record.disconnected ? ' is-off' : record.connected ? ' is-on' : '');
      if (line.textContent === nextText && line.className === nextClass) return;
      line.textContent = nextText;
      line.className = nextClass;
    }

    function decorateHoverCard(card) {
      if (!card || !hoverCardState || !card.querySelector) return;
      var pathEl = card.querySelector('[class*="hoverPath"]');
      if (!pathEl) return;
      var known = hoverCardState.get(card);
      var current = (pathEl.textContent || '').trim();
      // Already decorated for this very content: the paths stay, but the status
      // may have moved on (the connection drops or comes back while the card is
      // open), so refresh that one line instead of giving up. The key has to be
      // remembered, because the path text has been rewritten by now.
      if (known && known.rendered === current) {
        refreshHoverStatus(card, known.key || linkedScopeKey(current));
        return;
      }
      // The host re-rendered the card for another workspace: drop our lines.
      if (known) clearHoverLines(card);
      var key = linkedScopeKey(current);
      var record = workspaceHoverRecords[key];
      if (!record || !record.remotePath) return;
      var t = makeT(readLocale());
      var remote = record.remotePath;
      var local = record.localPath || '';

      // Second line: the SSH host that backs this workspace plus its live
      // connection state, e.g. "RTX-PRO-6000-1 · 已连接". Both pieces come from
      // the same record, so a host without a name still shows the state alone.
      var stateLine = document.createElement('div');
      stateLine.className = 'rw-hover-host' + (record.disconnected ? ' is-off' : record.connected ? ' is-on' : '');
      stateLine.setAttribute(HOVER_LINE_ATTR, '1');
      stateLine.textContent = record.host ? record.host + ' · ' + record.status : record.status;
      var titleEl = card.querySelector('[class*="hoverTitle"]');
      var anchor = titleEl || pathEl;
      anchor.parentNode.insertBefore(stateLine, anchor.nextSibling);

      if (record.kind === 'linked' && local !== '') {
        pathEl.textContent = t('pathRemoteShort') + ' ' + remote;
        var localEl = pathEl.cloneNode(false);
        localEl.setAttribute(HOVER_LINE_ATTR, '1');
        localEl.textContent = t('pathLocalShort') + ' ' + local;
        pathEl.parentNode.insertBefore(localEl, pathEl.nextSibling);
      } else {
        pathEl.textContent = remote;
      }

      // The card doubles as a "copy this path" button; keep its label in sync so
      // a remote workspace copies the remote directory, not the placeholder.
      var host = card.parentElement;
      var label = host && host.getAttribute ? host.getAttribute('aria-label') : null;
      if (label && current !== '' && label.indexOf(current) !== -1) {
        host.setAttribute('aria-label', label.split(current).join(remote));
      }

      hoverCardState.set(card, { rendered: (pathEl.textContent || '').trim(), key: key });
    }

    function applyHoverCards() {
      if (typeof document === 'undefined') return;
      var cards = document.querySelectorAll(HOVER_CARD_QUERY);
      for (var index = 0; index < cards.length; index += 1) decorateHoverCard(cards[index]);
    }

    function watchHoverCards() {
      if (hoverCardObserver !== null) return;
      if (typeof MutationObserver === 'undefined' || typeof document === 'undefined' || !document.body) return;
      try {
        hoverCardObserver = new MutationObserver(function (records) {
          for (var index = 0; index < records.length; index += 1) {
            var added = records[index].addedNodes;
            for (var nodeIndex = 0; nodeIndex < added.length; nodeIndex += 1) {
              var node = added[nodeIndex];
              if (!node || node.nodeType !== 1) continue;
              if (node.closest) {
                var outer = node.closest(HOVER_CARD_QUERY);
                if (outer) decorateHoverCard(outer);
              }
              if (node.querySelectorAll) {
                var inner = node.querySelectorAll(HOVER_CARD_QUERY);
                for (var innerIndex = 0; innerIndex < inner.length; innerIndex += 1) decorateHoverCard(inner[innerIndex]);
              }
            }
          }
        });
        hoverCardObserver.observe(document.body, { childList: true, subtree: true });
      } catch (error) {
        hoverCardObserver = null;
      }
    }

    function publishRowTips(entries) {
      var t = makeT(readLocale());
      var records = {};
      workspaceRowTips = entries.map(function (entry) {
        var item = entry.item || {};
        var linked = entry.kind === 'linked';
        var key = linkedScopeKey(linked ? item.localPath : item.placeholderPath);
        if (key !== '') {
          records[key] = {
            kind: entry.kind,
            name: item.name,
            host: item.hostName || item.host || '',
            remotePath: item.remotePath || '',
            localPath: linked ? (item.localPath || '') : '',
            status: statusLabel(t, item),
            connected: stateOf(item) === 'connected',
            disconnected: isDisconnected(item),
          };
        }
        return { id: entry.id, disconnected: isDisconnected(item) };
      });
      workspaceHoverRecords = records;
      applyWorkspaceRowTips();
      watchWorkspaceRows();
      watchHoverCards();
      applyHoverCards();
    }

    function publishWorkspaceIcons(links, remotes) {
      var tag = workspaceIconStyleTag();
      if (!tag) return;
      var entries = [];
      (links || []).forEach(function (link) {
        entries.push({ item: link, id: link && link.workspaceId, mask: LINKED_ICON_MASK, running: Boolean(link.running), kind: 'linked' });
      });
      (remotes || []).forEach(function (workspace) {
        entries.push({ item: workspace, id: workspace && workspace.workspaceId, mask: REMOTE_ICON_MASK, running: false, kind: 'remote' });
      });
      var rules = entries.map(function (entry) {
        var id = entry.id ? String(entry.id).replace(/[^0-9a-zA-Z-]/g, '') : '';
        if (id === '') return '';
        var row = '[data-row-key="workspace:' + id + '"] > span:first-child';
        var rule = row + '{display:inline-flex;align-items:center;justify-content:center;flex:none;}'
          + row + ' svg{display:none!important;}'
          + row + '::before{content:"";display:block;width:14px;height:14px;background:currentColor;'
          + '-webkit-mask:' + entry.mask + ' center/contain no-repeat;mask:' + entry.mask + ' center/contain no-repeat;}';
        // A dropped SSH connection turns the row icon red; a running mirror
        // sync keeps the existing accent highlight.
        if (isDisconnected(entry.item)) rule += row + '::before{background:' + ICON_DISCONNECTED_COLOR + '!important}';
        else if (entry.running) rule += row + '::before{background:' + ICON_BUSY_COLOR + '!important}';
        return rule;
      }).filter(function (rule) { return rule !== ''; });
      tag.textContent = rules.join('\n');
      publishRowTips(entries);
    }

    // ── icons (16px outline set, currentColor) ─────────────────────────────

    function svg(size, children, extra) {
      var props = {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        xmlns: 'http://www.w3.org/2000/svg',
        'aria-hidden': 'true',
        focusable: 'false',
      };
      if (extra) Object.keys(extra).forEach(function (key) { props[key] = extra[key]; });
      return h('svg', props, children);
    }

    // Filled workspace-kind icons. The supplied shapes are drawn on a 1024 grid
    // and carry no stroke, so they are rendered apart from the outline set.
    function solidIcon(size, paths) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 1024 1024',
        fill: 'currentColor',
        xmlns: 'http://www.w3.org/2000/svg',
        'aria-hidden': 'true',
        focusable: 'false',
      }, paths.map(function (path, index) { return h('path', { key: index, d: path }); }));
    }

    function IconLinkedWorkspace(size) {
      return solidIcon(size || 14, LINKED_ICON_PATHS);
    }

    function IconRemoteWorkspace(size) {
      return solidIcon(size || 14, REMOTE_ICON_PATHS);
    }

    function IconSettingsNav(size) {
      return solidIcon(size || 16, SETTINGS_ICON_PATHS);
    }

    function IconChevron(size) {
      return svg(size || 14, h('path', {
        d: 'm6 3 5 5-5 5', stroke: 'currentColor', strokeWidth: 1.6,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
    }
    function IconFolder(size, open) {
      return svg(size || 14, [
        open
          ? h('path', { key: 'p', d: 'M1.5 5.5 3 4h4l1.4 1.5H13a1.5 1.5 0 0 1 1.5 1.6l-.7 4.3a1.5 1.5 0 0 1-1.5 1.26H2.4a1.5 1.5 0 0 1-1.5-1.3l-.8-4.5A1.5 1.5 0 0 1 1.5 5.5Z', stroke: 'currentColor', strokeWidth: 1.2, strokeLinejoin: 'round' })
          : h('path', { key: 'p', d: 'M1.8 4.5A1.5 1.5 0 0 1 3.3 3h2.5l1.4 1.5h5.5A1.5 1.5 0 0 1 14.2 6v5.6a1.5 1.5 0 0 1-1.5 1.5H3.3a1.5 1.5 0 0 1-1.5-1.5V4.5Z', stroke: 'currentColor', strokeWidth: 1.2, strokeLinejoin: 'round' }),
      ]);
    }
    function IconFile(size) {
      return svg(size || 14, [
        h('path', { key: 'p', d: 'M3.5 2.2A1.2 1.2 0 0 1 4.7 1h4.6l3.2 3.2v9.6a1.2 1.2 0 0 1-1.2 1.2H4.7a1.2 1.2 0 0 1-1.2-1.2V2.2Z', stroke: 'currentColor', strokeWidth: 1.2, strokeLinejoin: 'round' }),
        h('path', { key: 'f', d: 'M9 1.2v3.4h3.4', stroke: 'currentColor', strokeWidth: 1.2, strokeLinejoin: 'round' }),
      ]);
    }
    function IconServer(size) {
      return svg(size || 16, [
        h('rect', { key: 'a', x: 2, y: 2.2, width: 12, height: 5, rx: 1.4, stroke: 'currentColor', strokeWidth: 1.2 }),
        h('rect', { key: 'b', x: 2, y: 8.8, width: 12, height: 5, rx: 1.4, stroke: 'currentColor', strokeWidth: 1.2 }),
        h('circle', { key: 'c', cx: 4.6, cy: 4.7, r: 0.8, fill: 'currentColor' }),
        h('circle', { key: 'd', cx: 4.6, cy: 11.3, r: 0.8, fill: 'currentColor' }),
      ]);
    }
    function IconTerminal(size) {
      return svg(size || 14, [
        h('rect', { key: 'a', x: 1.8, y: 2.4, width: 12.4, height: 11.2, rx: 1.8, stroke: 'currentColor', strokeWidth: 1.25 }),
        h('path', { key: 'b', d: 'm4.4 6 2.1 2-2.1 2M8.2 10h3.3', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      ]);
    }
    function IconEye(size) {
      return svg(size || 14, [
        h('path', { key: 'a', d: 'M1.6 8s2.4-4.1 6.4-4.1S14.4 8 14.4 8 12 12.1 8 12.1 1.6 8 1.6 8Z', stroke: 'currentColor', strokeWidth: 1.25, strokeLinejoin: 'round' }),
        h('circle', { key: 'b', cx: 8, cy: 8, r: 1.9, stroke: 'currentColor', strokeWidth: 1.25 }),
      ]);
    }
    function IconEyeOff(size) {
      return svg(size || 14, [
        h('path', { key: 'a', d: 'M1.6 8s2.4-4.1 6.4-4.1c1.1 0 2.1.3 3 .7M14.4 8s-2.4 4.1-6.4 4.1c-1.1 0-2.1-.3-3-.7', stroke: 'currentColor', strokeWidth: 1.25, strokeLinecap: 'round' }),
        h('path', { key: 'b', d: 'm2.4 2.4 11.2 11.2', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
      ]);
    }
    function IconDownload(size) {
      return svg(size || 14, [
        h('path', { key: 'a', d: 'M8 2.4v7.4M4.9 6.6 8 9.7l3.1-3.1', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { key: 'b', d: 'M2.8 11.4v1.2a1.1 1.1 0 0 0 1.1 1.1h8.2a1.1 1.1 0 0 0 1.1-1.1v-1.2', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
      ]);
    }
    function IconRefresh(size) {
      return svg(size || 14, [
        h('path', { key: 'a', d: 'M13.3 8a5.3 5.3 0 1 1-1.6-3.8', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
        h('path', { key: 'b', d: 'M13.6 2.4v3.2h-3.2', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      ]);
    }
    function IconPlus(size) {
      return svg(size || 14, h('path', {
        d: 'M8 3.2v9.6M3.2 8h9.6', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round',
      }));
    }
    function IconTrash(size) {
      return svg(size || 14, h('path', {
        d: 'M2.8 4.2h10.4M6.2 4.2V2.8h3.6v1.4M4.2 4.2l.6 9h6.4l.6-9',
        stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
    }
    function IconSave(size) {
      return svg(size || 14, [
        h('path', { key: 'a', d: 'M3 2.5h7.2L13 5.3v8.2a1 1 0 0 1-1 1H3.6a1 1 0 0 1-1-1V3.5a1 1 0 0 1 .4-.9Z', stroke: 'currentColor', strokeWidth: 1.2, strokeLinejoin: 'round' }),
        h('path', { key: 'b', d: 'M5 2.5v3.2h4.6V2.8M5.2 14.4v-3.6h5.6v3.6', stroke: 'currentColor', strokeWidth: 1.2, strokeLinejoin: 'round' }),
      ]);
    }
    function IconClose(size) {
      return svg(size || 14, h('path', {
        d: 'm4 4 8 8M12 4l-8 8', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round',
      }));
    }
    function IconAlert(size) {
      return svg(size || 14, [
        h('circle', { key: 'a', cx: 8, cy: 8, r: 6, stroke: 'currentColor', strokeWidth: 1.2 }),
        h('path', { key: 'b', d: 'M8 4.8v3.6', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
        h('circle', { key: 'c', cx: 8, cy: 11, r: 0.85, fill: 'currentColor' }),
      ]);
    }
    function IconCheck(size) {
      return svg(size || 14, h('path', {
        d: 'm3.2 8.4 3.1 3.1 6.5-6.8', stroke: 'currentColor', strokeWidth: 1.5,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
    }
    function IconLink(size) {
      return svg(size || 14, [
        h('path', { key: 'a', d: 'M6.4 9.6a2.8 2.8 0 0 0 4 0l2-2a2.8 2.8 0 0 0-4-4l-1 1', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { key: 'b', d: 'M9.6 6.4a2.8 2.8 0 0 0-4 0l-2 2a2.8 2.8 0 0 0 4 4l1-1', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      ]);
    }
    function IconPanelRight(size) {
      return svg(size || 14, [
        h('rect', { key: 'a', x: 1.8, y: 2.2, width: 12.4, height: 11.6, rx: 1.4, stroke: 'currentColor', strokeWidth: 1.25 }),
        h('path', { key: 'b', d: 'M9.4 2.2v11.6', stroke: 'currentColor', strokeWidth: 1.25 }),
      ]);
    }
    function IconSearch(size) {
      return svg(size || 14, [
        h('circle', { key: 'a', cx: 7, cy: 7, r: 4.2, stroke: 'currentColor', strokeWidth: 1.3 }),
        h('path', { key: 'b', d: 'm10.2 10.2 3.3 3.3', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
      ]);
    }
    function IconOpenApp(size) {
      return svg(size || 14, [
        h('path', { key: 'a', d: 'M6.5 3.2H3.4a1.2 1.2 0 0 0-1.2 1.2v8.2a1.2 1.2 0 0 0 1.2 1.2h8.2a1.2 1.2 0 0 0 1.2-1.2V9.5', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { key: 'b', d: 'M9.4 2.5h4.1v4.1M13.2 2.8 7.8 8.2', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      ]);
    }
    function IconTree(size) {
      return svg(size || 14, [
        h('path', { key: 'a', d: 'M2.4 3.8h3.1M2.4 8h3.1M2.4 12.2h3.1M5.5 3.8h2.1v8.4h2.1', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      ]);
    }
    function IconFolderTree(size) {
      return svg(size || 14, [
        h('path', { key: 'a', d: 'M1.8 4.2a1.2 1.2 0 0 1 1.2-1.2h2.2l1.2 1.3h5.6a1.2 1.2 0 0 1 1.2 1.2v5.6a1.2 1.2 0 0 1-1.2 1.2H3a1.2 1.2 0 0 1-1.2-1.2V4.2Z', stroke: 'currentColor', strokeWidth: 1.2, strokeLinejoin: 'round' }),
      ]);
    }
    function IconColumns(size) {
      return svg(size || 14, [
        h('rect', { key: 'a', x: 1.8, y: 2.5, width: 12.4, height: 11, rx: 1.6, stroke: 'currentColor', strokeWidth: 1.2 }),
        h('path', { key: 'b', d: 'M8 2.8v10.4', stroke: 'currentColor', strokeWidth: 1.2 }),
      ]);
    }
    function IconExternal(size) {
      return svg(size || 14, [
        h('path', { key: 'a', d: 'M9 2.5h4.5V7M13.2 2.8 7.6 8.4', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { key: 'b', d: 'M12.4 9.4v3.2a1.2 1.2 0 0 1-1.2 1.2H3.4a1.2 1.2 0 0 1-1.2-1.2V4.8a1.2 1.2 0 0 1 1.2-1.2h3.2', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      ]);
    }
    function IconSync(size) {
      return svg(size || 14, [
        h('path', { key: 'a', d: 'M2.4 6.2A5.8 5.8 0 0 1 13 4.4M13.6 9.8A5.8 5.8 0 0 1 3 11.6', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
        h('path', { key: 'b', d: 'M11.2 2.2v3h-3M4.8 13.8v-3h3', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      ]);
    }
    function IconLocate(size) {
      return svg(size || 14, [
        h('circle', { key: 'a', cx: 8, cy: 8, r: 4.2, stroke: 'currentColor', strokeWidth: 1.3 }),
        h('path', { key: 'b', d: 'M8 1.4v2.6M8 12v2.6M1.4 8h2.6M12 8h2.6', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
        h('circle', { key: 'c', cx: 8, cy: 8, r: 0.9, fill: 'currentColor' }),
      ]);
    }
    function IconClock(size) {
      return svg(size || 14, [
        h('circle', { key: 'a', cx: 8, cy: 8, r: 5.8, stroke: 'currentColor', strokeWidth: 1.3 }),
        h('path', { key: 'b', d: 'M8 4.6V8l2.4 1.6', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      ]);
    }
    function IconSortName(size) {
      return svg(size || 14, [
        h('path', { key: 'a', d: 'M2.2 4.2h7.2M2.2 8h5.2M2.2 11.8h3.2', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
        h('path', { key: 'b', d: 'M12.4 3.4v9.2M10.8 11l1.6 1.8 1.6-1.8', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      ]);
    }
    function IconSortTime(size) {
      return svg(size || 14, [
        h('path', { key: 'a', d: 'M1.8 4.2h6M1.8 8h4M1.8 11.8h2.4', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
        h('circle', { key: 'b', cx: 11, cy: 8.4, r: 3.2, stroke: 'currentColor', strokeWidth: 1.2 }),
        h('path', { key: 'c', d: 'M11 6.6v1.9l1.2.9', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      ]);
    }
    function IconHistory(size) {
      return svg(size || 14, [
        h('path', { key: 'a', d: 'M2.6 8.2a5.4 5.4 0 1 1 1.8 4', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
        h('path', { key: 'b', d: 'M2.2 4.6v4h4', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { key: 'c', d: 'M8 5v3.2l2.2 1.4', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      ]);
    }
    function IconMore(size) {
      return svg(size || 14, [
        h('circle', { key: 'a', cx: 3.2, cy: 8, r: 1.15, fill: 'currentColor' }),
        h('circle', { key: 'b', cx: 8, cy: 8, r: 1.15, fill: 'currentColor' }),
        h('circle', { key: 'c', cx: 12.8, cy: 8, r: 1.15, fill: 'currentColor' }),
      ]);
    }
    function IconOutline(size) {
      return svg(size || 14, [
        h('circle', { key: 'a', cx: 1.9, cy: 4.2, r: 0.75, fill: 'currentColor' }),
        h('circle', { key: 'b', cx: 1.9, cy: 8, r: 0.75, fill: 'currentColor' }),
        h('circle', { key: 'c', cx: 1.9, cy: 11.8, r: 0.75, fill: 'currentColor' }),
        h('path', { key: 'd', d: 'M4.2 4.2h10M4.2 8h10M4.2 11.8h6.6', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
      ]);
    }
    function Spinner(size) {
      var s = size || 14;
      return h('span', { className: 'rw-spinner', 'aria-hidden': 'true' }, svg(s, h('circle', {
        cx: 8, cy: 8, r: 5.6, stroke: 'currentColor', strokeWidth: 1.8, 'stroke-dasharray': '24 12',
        className: 'rw-spin',
      })));
    }

    function FileGlyph(props) {
      var spec = props.spec || fileIconSpec(props.name || '', Boolean(props.dir));
      var size = props.size || 14;
      if (props.dir) {
        return h('span', { className: 'rw-dir-icon' }, IconFolder(size, Boolean(props.open)));
      }
      if (!spec || !spec.glyph) {
        return h('span', { className: 'rw-file-icon' }, IconFile(size));
      }
      return h('span', {
        className: 'rw-glyph',
        style: {
          width: size,
          height: size,
          borderRadius: spec.shape === 'circle' ? '50%' : '3px',
          background: hexToRgba(spec.color, 0.16),
          color: spec.color,
          fontSize: spec.glyph.length <= 2 ? Math.max(7, size - 5) : Math.max(6, size - 7),
        },
        'aria-hidden': 'true',
        title: spec.label ? spec.label.zh : undefined,
      }, spec.glyph);
    }

    // ── data hooks ─────────────────────────────────────────────────────────

    function useRemoteData(ctx) {
      var dataState = useState({ loading: true, hosts: [], remotes: [], links: [], error: null, hostError: null, linkError: null });
      var data = dataState[0];
      var setData = dataState[1];
      var alive = useRef(true);

      var load = useCallback(function () {
        var jobs = [
          apiCall('remote_workspaces.list').then(function (result) { return { remotes: result.workspaces || [] }; }),
          apiCall('hosts.list').then(function (result) { return { hosts: result.hosts || [] }; }),
          apiCall('linked.list').then(function (result) { return { links: result.links || [] }; }),
        ];
        return Promise.all(jobs.map(function (promise) {
          return promise.then(function (value) { return { ok: true, value: value }; }, function (error) { return { ok: false, error: error }; });
        })).then(function (results) {
          if (!alive.current) return;
          var remotesResult = results[0];
          var hostsResult = results[1];
          var linksResult = results[2];
          setData(function (previous) {
            return {
              loading: false,
              remotes: remotesResult.ok ? remotesResult.value.remotes : previous.remotes,
              hosts: hostsResult.ok ? hostsResult.value.hosts : previous.hosts,
              links: linksResult.ok ? linksResult.value.links : previous.links,
              error: remotesResult.ok ? null : remotesResult.error,
              hostError: hostsResult.ok ? null : hostsResult.error,
              linkError: linksResult.ok ? null : linksResult.error,
            };
          });
          rememberDirectoryAvailability(linksResult.ok ? linksResult.value.links : [], remotesResult.ok ? remotesResult.value.remotes : []);
          publishWorkspaceIcons(linksResult.ok ? linksResult.value.links : [], remotesResult.ok ? remotesResult.value.remotes : []);
        });
      }, []);

      useEffect(function () {
        alive.current = true;
        load();
        var unsubscribe = bus.subscribe(load);
        return function () {
          alive.current = false;
          unsubscribe();
        };
      }, [load]);

      // Keep the connection state in step with reality. Only the status field is
      // patched, and only when it actually changed, so polling never re-renders
      // the whole page or re-fetches the trees.
      var dataRef = useRef(data);
      dataRef.current = data;
      useEffect(function () {
        var stopped = false;
        var tick = function () {
          apiCall('hosts.status', {}).then(function (result) {
            if (stopped) return;
            var statuses = (result && result.statuses) || {};
            var previous = dataRef.current;
            var changed = false;
            var apply = function (list) {
              return (list || []).map(function (item) {
                var status = item && item.hostId ? statuses[item.hostId] : null;
                if (!status) return item;
                if (JSON.stringify(item.status || null) === JSON.stringify(status)) return item;
                changed = true;
                return Object.assign({}, item, { status: status });
              });
            };
            var links = apply(previous.links);
            var remotes = apply(previous.remotes);
            if (!changed) return;
            setData(function (current) {
              return Object.assign({}, current, { links: links, remotes: remotes });
            });
            publishWorkspaceIcons(links, remotes);
          }).catch(function () {});
        };
        var timer = setInterval(tick, STATUS_POLL_MS);
        if (timer && typeof timer.unref === 'function') timer.unref();
        tick();
        return function () {
          stopped = true;
          clearInterval(timer);
        };
      }, []);

      return { data: data, reload: load };
    }

    // ── small building blocks ───────────────────────────────────────────────

    function statusTitle(t, item) {
      var status = (item && item.status) || {};
      if (status.state === 'connected') {
        return typeof status.latencyMs === 'number' ? t('connected') + ' · ' + status.latencyMs + ' ms' : t('connected');
      }
      if (status.state === 'error') {
        if (status.reason === 'lost') return t('disconnected');
        return status.message ? t('errorState') + ' · ' + status.message : t('errorState');
      }
      return t('idle');
    }

    function StatusPill(props) {
      var t = props.t;
      var status = props.status || { state: 'idle' };
      var cls = status.state === 'connected' ? 'rw-dot-ok' : status.state === 'error' ? 'rw-dot-error' : '';
      var label = status.state === 'connected'
        ? t('connected')
        : status.state === 'error'
          ? (status.reason === 'lost' ? t('disconnected') : t('errorState'))
          : t('idle');
      return h('span', { className: 'rw-chip', title: statusTitle(t, props) || label },
        h('span', { className: 'rw-dot ' + cls }),
        label);
    }

    function FileHead(props) {
      var name = props.name || '';
      return h('div', { className: 'rw-file-head' },
        h('div', { className: 'rw-file-head-row' },
          h(FileGlyph, { name: name, size: 14 }),
          h('span', { className: 'rw-file-head-title', title: name }, name),
          props.size != null && Number(props.size) > 0 ? h('span', { className: 'rw-file-head-size' }, formatBytes(Number(props.size))) : null,
          props.extra || null,
          h('div', { className: 'rw-actions' }, props.actions)),
        props.path ? h('div', { className: 'rw-file-head-path', title: props.path }, props.path) : null);
    }

    function Banner(props) {
      var cls = 'rw-banner' + (props.kind ? ' rw-banner-' + props.kind : '');
      return h('div', { className: cls, role: props.role || 'status' },
        props.kind === 'error' ? h('span', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, IconAlert(14)) : null,
        h('span', { className: 'rw-fill', style: { flex: '1 1 auto' } }, props.children),
        props.onClose ? h('button', { type: 'button', className: 'rw-btn rw-btn-ghost rw-btn-sm', onClick: props.onClose }, IconClose(12)) : null);
    }

    function Switch(props) {
      return h('label', { className: 'rw-switch', title: props.title || props.label },
        h('input', {
          type: 'checkbox',
          checked: Boolean(props.checked),
          onChange: function (event) { if (props.onChange) props.onChange(event.currentTarget.checked); },
          'aria-label': props.label || 'toggle',
        }),
        h('span', { className: 'rw-switch-track', 'aria-hidden': 'true' }, h('span', { className: 'rw-switch-thumb' })),
        props.text ? h('span', null, props.text) : null);
    }

    // Each card previews both halves of the pair, so a light theme and its dark
    // companion are recognisable without switching the app mode first.
    function ThemeSwatch(props) {
      function band(theme, key) {
        var c = theme.colors;
        return h('span', {
          key: key,
          className: 'rw-theme-band',
          style: { background: c.bg, color: c.fg, borderColor: c.border },
        },
          h('span', { className: 'rw-theme-aa', style: { color: c.fg } }, 'Aa'),
          h('span', { className: 'rw-theme-dot', style: { background: c.keyword } }),
          h('span', { className: 'rw-theme-dot', style: { background: c.string } }),
          h('span', { className: 'rw-theme-dot', style: { background: c.functionName } }),
          h('span', { className: 'rw-theme-dot', style: { background: c.comment } }));
      }
      return h('span', { className: 'rw-theme-preview' },
        band(props.light, 'light'),
        band(props.dark, 'dark'));
    }

    // ── local / remote path pickers ────────────────────────────────────────

    function LocalPathPicker(props) {
      var t = props.t;
      var locale = props.locale;
      var initialPath = props.initialPath || '';
      var root = props.root || '';
      var state = useState({ loading: true, listing: null, error: '', input: initialPath, creating: false, folderName: '', filter: '' });
      var local = state[0];
      var setLocal = state[1];

      var load = useCallback(function (path) {
        setLocal(function (previous) { return Object.assign({}, previous, { loading: true, error: '', input: path || previous.input }); });
        apiCall('local.browse', path ? { path: path } : {}).then(function (result) {
          setLocal(function (previous) {
            return Object.assign({}, previous, { loading: false, listing: result, error: '', input: result.path, filter: '' });
          });
        }).catch(function (error) {
          setLocal(function (previous) {
            return Object.assign({}, previous, { loading: false, error: messageOf(error, t, locale) });
          });
        });
      }, []);

      useEffect(function () { load(initialPath); }, []);

      function navigate(path) {
        if (!path) return;
        if (root && !pathInsideOf(root, path)) return;
        load(path);
      }

      function createFolder() {
        var name = local.folderName.trim();
        if (name === '' || !local.listing) return;
        apiCall('local.mkdir', { path: local.listing.path, name: name }).then(function () {
          setLocal(function (previous) { return Object.assign({}, previous, { creating: false, folderName: '' }); });
          load(local.listing.path);
        }).catch(function (error) {
          setLocal(function (previous) { return Object.assign({}, previous, { error: messageOf(error, t, locale) }); });
        });
      }

      function nativePick() {
        var pick = typeof window !== 'undefined' ? window.__DSH_DESKTOP_PICK_DIRECTORY__ : undefined;
        if (typeof pick !== 'function') return;
        Promise.resolve().then(function () { return pick(); }).then(function (chosen) {
          if (typeof chosen === 'string' && chosen !== '') navigate(chosen);
        }).catch(function () { /* native picker cancelled */ });
      }

      var listing = local.listing;
      var entries = listing ? listing.entries : [];
      // A folder with thousands of sub-folders must not build thousands of DOM
      // rows; the input box below still accepts any path.
      var PICKER_LIMIT = 500;
      var filterText = String(local.filter || '').trim().toLowerCase();
      var matchedEntries = filterText === '' ? entries : entries.filter(function (entry) {
        return String(entry.name || '').toLowerCase().indexOf(filterText) !== -1;
      });
      var shownEntries = matchedEntries.slice(0, PICKER_LIMIT);
      var crumbs = useMemo(function () {
        if (!listing || !listing.path) return [];
        var path = listing.path;
        var pieces = path.split(/[\\/]+/).filter(function (piece) { return piece !== ''; });
        var list = [];
        var current = '';
        if (/^[A-Za-z]:/.test(path)) {
          current = pieces.length > 0 ? pieces[0] + '/' : '/';
          list.push({ label: pieces[0], path: pieces.length > 0 ? pieces[0] + '/' : '/' });
          pieces = pieces.slice(1);
        } else {
          list.push({ label: '/', path: '/' });
        }
        pieces.forEach(function (piece) {
          current = current.endsWith('/') ? current + piece : current + '/' + piece;
          list.push({ label: piece, path: current });
        });
        return list;
      }, [listing && listing.path]);

      return h('div', { className: 'rw-browser' },
        h('div', { className: 'rw-browser-head' },
          h('button', {
            type: 'button', className: 'rw-icon-btn', title: t('parentDir'),
            disabled: local.loading || !listing || !listing.parent,
            onClick: function () { if (listing && listing.parent) navigate(listing.parent); },
          }, h('span', { style: { transform: 'rotate(180deg)', display: 'inline-flex' } }, IconChevron(13))),
          h('div', { className: 'rw-breadcrumb' },
            crumbs.map(function (crumb, index) {
              return h('span', { key: crumb.path + ':' + index, className: 'rw-inline', style: { minWidth: 0 } },
                index > 0 ? h('span', { className: 'rw-crumb-sep' }, '/') : null,
                h('button', {
                  type: 'button', className: 'rw-crumb', title: crumb.path,
                  onClick: function () { navigate(crumb.path); },
                }, crumb.label));
            })),
          local.loading ? Spinner(13) : null),
        listing && listing.drives && listing.drives.length > 0
          ? h('div', { className: 'rw-drives' },
            listing.drives.map(function (drive) {
              return h('button', {
                key: drive.path, type: 'button',
                className: 'rw-drive' + (linkedScopeKey(listing.path) === linkedScopeKey(drive.path) ? ' is-on' : ''),
                onClick: function () { navigate(drive.path); },
              }, drive.name);
            }))
          : null,
        h('div', { className: 'rw-filter-row' },
          h('input', {
            className: 'rw-input', style: { height: 26, fontSize: 11.5 },
            value: local.filter,
            placeholder: t('filterPlaceholder'),
            'aria-label': t('filterPlaceholder'),
            spellCheck: false,
            onChange: function (event) { var value = event.currentTarget.value; setLocal(function (previous) { return Object.assign({}, previous, { filter: value }); }); },
          })),
        h('div', { className: 'rw-browser-list', role: 'list' },
          local.error
            ? h('div', { className: 'rw-row-msg' }, IconAlert(12), local.error)
            : entries.length === 0
              ? h('div', { className: 'rw-row-msg' }, t('emptyFolder'))
              : matchedEntries.length === 0
                ? h('div', { className: 'rw-row-msg' }, t('filterEmpty'))
                : shownEntries.map(function (entry) {
                return h('button', {
                  key: entry.path, type: 'button', className: 'rw-browser-row', role: 'listitem',
                  onClick: function () { navigate(entry.path); },
                }, h('span', { className: 'rw-dir-icon' }, IconFolder(13, false)), h('span', null, entry.name));
              }),
          matchedEntries.length > PICKER_LIMIT
            ? h('div', { className: 'rw-row-msg' }, t('pickerTruncated', { count: PICKER_LIMIT }))
            : null),
        h('div', { className: 'rw-browser-actions', style: { padding: '8px', gap: 8 } },
          h('div', { className: 'rw-inline', style: { minWidth: 0, flex: '1 1 auto' } },
            h('input', {
              className: 'rw-input rw-input-mono', style: { height: 28, fontSize: 11.5 },
              value: local.input,
              spellCheck: false,
              onChange: function (event) { var value = event.currentTarget.value; setLocal(function (previous) { return Object.assign({}, previous, { input: value }); }); },
              onKeyDown: function (event) { if (event.key === 'Enter') navigate(local.input); },
            }),
            typeof window !== 'undefined' && typeof window.__DSH_DESKTOP_PICK_DIRECTORY__ === 'function'
              ? h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: nativePick, title: t('nativePicker') }, t('nativePicker'))
              : null,
            h('button', {
              type: 'button', className: 'rw-btn rw-btn-sm',
              onClick: function () { setLocal(function (previous) { return Object.assign({}, previous, { creating: !previous.creating }); }); },
            }, IconPlus(12), t('newFolder'))),
          h('div', { className: 'rw-actions' },
            h('button', {
              type: 'button', className: 'rw-btn rw-btn-sm rw-btn-primary',
              disabled: !listing || local.loading || (root && !pathInsideOf(root, listing.path)),
              onClick: function () { if (listing && props.onPick) props.onPick(listing.path); },
            }, IconCheck(12), t('useThisDir')))),
        local.creating
          ? h('div', { className: 'rw-browser-actions', style: { padding: '0 8px 8px', gap: 8 } },
            h('input', {
              className: 'rw-input', style: { height: 28, fontSize: 12 }, placeholder: t('folderName'),
              value: local.folderName, autoFocus: true,
              onChange: function (event) { var value = event.currentTarget.value; setLocal(function (previous) { return Object.assign({}, previous, { folderName: value }); }); },
              onKeyDown: function (event) { if (event.key === 'Enter') createFolder(); },
            }),
            h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-primary', disabled: local.folderName.trim() === '', onClick: createFolder }, t('create')),
            h('button', {
              type: 'button', className: 'rw-btn rw-btn-sm',
              onClick: function () { setLocal(function (previous) { return Object.assign({}, previous, { creating: false, folderName: '' }); }); },
            }, t('cancel')))
          : null);
    }

    function RemotePathPicker(props) {
      var t = props.t;
      var locale = props.locale;
      var hostId = props.hostId;
      var state = useState({ loading: true, listing: null, error: '', input: props.initialPath || '', filter: '', creating: false, folderName: '', busy: false });
      var remote = state[0];
      var setRemote = state[1];

      var load = useCallback(function (path) {
        if (!hostId) {
          setRemote(function (previous) { return Object.assign({}, previous, { loading: false, error: '' }); });
          return;
        }
        setRemote(function (previous) { return Object.assign({}, previous, { loading: true, error: '' }); });
        apiCall('hosts.browse', { hostId: hostId, path: path || undefined }).then(function (result) {
          setRemote(function (previous) {
            return Object.assign({}, previous, { loading: false, listing: result, error: '', input: result.path, filter: '' });
          });
        }).catch(function (error) {
          setRemote(function (previous) { return Object.assign({}, previous, { loading: false, error: messageOf(error, t, locale) }); });
        });
      }, [hostId]);

      useEffect(function () { load(props.initialPath || ''); }, [hostId]);

      function navigate(path) {
        if (!path) return;
        load(path);
      }

      function createFolder() {
        var name = remote.folderName.trim();
        if (name === '' || !listing || remote.busy) return;
        setRemote(function (previous) { return Object.assign({}, previous, { busy: true, error: '' }); });
        apiCall('hosts.mkdir', { hostId: hostId, path: listing.path, name: name }).then(function (result) {
          setRemote(function (previous) { return Object.assign({}, previous, { busy: false, creating: false, folderName: '' }); });
          // Land inside the folder that was just made: it is almost always the
          // directory the user wants to pick.
          load(result && result.path ? result.path : listing.path);
        }).catch(function (error) {
          setRemote(function (previous) { return Object.assign({}, previous, { busy: false, error: messageOf(error, t, locale) }); });
        });
      }

      var listing = remote.listing;
      var dirs = listing ? (listing.entries || []).filter(function (entry) { return entry.type === 'dir'; }) : [];
      var PICKER_LIMIT = 500;
      var filterText = String(remote.filter || '').trim().toLowerCase();
      var matchedDirs = filterText === '' ? dirs : dirs.filter(function (entry) {
        return String(entry.name || '').toLowerCase().indexOf(filterText) !== -1;
      });
      var shownDirs = matchedDirs.slice(0, PICKER_LIMIT);
      var pickerTruncated = matchedDirs.length > PICKER_LIMIT || Boolean(listing && listing.hasMore);
      var crumbs = useMemo(function () {
        if (!listing || !listing.path) return [];
        var pieces = listing.path.split('/').filter(function (piece) { return piece !== ''; });
        var list = [{ label: '/', path: '/' }];
        var current = '';
        pieces.forEach(function (piece) {
          current += '/' + piece;
          list.push({ label: piece, path: current });
        });
        return list;
      }, [listing && listing.path]);

      return h('div', { className: 'rw-browser' },
        h('div', { className: 'rw-browser-head' },
          h('button', {
            type: 'button', className: 'rw-icon-btn', title: t('parentDir'),
            disabled: remote.loading || !listing || !listing.parent,
            onClick: function () { if (listing && listing.parent) navigate(listing.parent); },
          }, h('span', { style: { transform: 'rotate(180deg)', display: 'inline-flex' } }, IconChevron(13))),
          h('div', { className: 'rw-breadcrumb' },
            crumbs.map(function (crumb, index) {
              return h('span', { key: crumb.path + ':' + index, className: 'rw-inline', style: { minWidth: 0 } },
                index > 0 && crumbs[index - 1].label !== '/' ? h('span', { className: 'rw-crumb-sep' }, '/') : null,
                h('button', { type: 'button', className: 'rw-crumb', title: crumb.path, onClick: function () { navigate(crumb.path); } }, crumb.label));
            })),
          remote.loading ? Spinner(13) : null),
        h('div', { className: 'rw-filter-row' },
          h('input', {
            className: 'rw-input', style: { height: 26, fontSize: 11.5 },
            value: remote.filter,
            placeholder: t('filterPlaceholder'),
            'aria-label': t('filterPlaceholder'),
            spellCheck: false,
            onChange: function (event) { var value = event.currentTarget.value; setRemote(function (previous) { return Object.assign({}, previous, { filter: value }); }); },
          })),
        h('div', { className: 'rw-browser-list', role: 'list' },
          remote.error
            ? h('div', { className: 'rw-row-msg' }, IconAlert(12), remote.error)
            : dirs.length === 0
              ? h('div', { className: 'rw-row-msg' }, t('noEntries'))
              : matchedDirs.length === 0
                ? h('div', { className: 'rw-row-msg' }, t('filterEmpty'))
                : shownDirs.map(function (entry) {
                return h('button', {
                  key: entry.path, type: 'button', className: 'rw-browser-row', role: 'listitem',
                  onClick: function () { navigate(entry.path); },
                }, h('span', { className: 'rw-dir-icon' }, IconFolder(13, false)), h('span', null, entry.name));
              }),
          pickerTruncated
            ? h('div', { className: 'rw-row-msg' }, t('pickerTruncated', { count: PICKER_LIMIT }))
            : null),
        h('div', { className: 'rw-browser-actions', style: { padding: '8px', gap: 8 } },
          h('div', { className: 'rw-inline', style: { minWidth: 0, flex: '1 1 auto', flexWrap: 'nowrap' } },
            h('span', {
              className: 'rw-hint rw-input-mono rw-path-text',
              title: remote.input || (listing && listing.path) || '',
            }, (listing && listing.path) || (remote.input !== '' ? remote.input : t('home'))),
            h('button', {
              type: 'button', className: 'rw-btn rw-btn-sm',
              disabled: !listing || remote.loading,
              onClick: function () { setRemote(function (previous) { return Object.assign({}, previous, { creating: !previous.creating, folderName: '' }); }); },
            }, IconPlus(12), t('newFolder'))),
          h('div', { className: 'rw-actions', style: { flex: 'none' } },
            h('button', {
              type: 'button', className: 'rw-btn rw-btn-sm rw-btn-primary',
              disabled: !listing || remote.loading,
              onClick: function () { if (listing && props.onPick) props.onPick(listing.path); },
            }, IconCheck(12), t('useThisDir')))),
        remote.creating
          ? h('div', { className: 'rw-browser-actions', style: { padding: '0 8px 8px', gap: 8 } },
            h('div', { className: 'rw-inline', style: { minWidth: 0, flex: '1 1 auto', flexWrap: 'nowrap' } },
              h('input', {
                className: 'rw-input', style: { height: 28, fontSize: 12 }, placeholder: t('folderName'),
                value: remote.folderName, autoFocus: true,
                onChange: function (event) { var value = event.currentTarget.value; setRemote(function (previous) { return Object.assign({}, previous, { folderName: value }); }); },
                onKeyDown: function (event) { if (event.key === 'Enter') createFolder(); },
              })),
            h('div', { className: 'rw-actions', style: { flex: 'none' } },
              h('button', {
                type: 'button', className: 'rw-btn rw-btn-sm rw-btn-primary',
                disabled: remote.busy || remote.folderName.trim() === '',
                onClick: createFolder,
              }, t('create')),
              h('button', {
                type: 'button', className: 'rw-btn rw-btn-sm',
                onClick: function () { setRemote(function (previous) { return Object.assign({}, previous, { creating: false, folderName: '' }); }); },
              }, t('cancel'))))
          : null);
    }

    function ScopePathPicker(props) {
      var t = props.t;
      var locale = props.locale;
      var scope = props.scope;
      var root = props.root || '';
      var state = useState({ loading: true, listing: null, error: '' });
      var view = state[0];
      var setView = state[1];

      var load = useCallback(function (path) {
        setView(function (previous) { return Object.assign({}, previous, { loading: true, error: '' }); });
        var request = Object.assign({ path: path || root }, scopeParams(scope));
        apiCall('fs.list', request).then(function (result) {
          setView({ loading: false, listing: result, error: '' });
        }).catch(function (error) {
          setView({ loading: false, listing: null, error: messageOf(error, t, locale) });
        });
      }, [scopeKeyOf(scope), root]);

      useEffect(function () { load(props.initialPath || root); }, []);

      var listing = view.listing;
      var dirs = listing ? (listing.entries || []).filter(function (entry) { return entry.type === 'dir'; }) : [];
      var parent = listing && listing.path !== root
        ? listing.path.replace(/\/+$/, '').replace(/\/[^/]*$/, '') || '/'
        : '';
      return h('div', { className: 'rw-browser rw-move-browser' },
        h('div', { className: 'rw-browser-head' },
          h('button', {
            type: 'button', className: 'rw-icon-btn', title: t('parentDir'),
            disabled: view.loading || !parent,
            onClick: function () { if (parent) load(parent); },
          }, h('span', { style: { transform: 'rotate(180deg)', display: 'inline-flex' } }, IconChevron(13))),
          h('div', { className: 'rw-breadcrumb rw-input-mono', title: listing ? listing.path : '' },
            listing ? listing.path : t('loading')),
          view.loading ? Spinner(13) : null),
        h('div', { className: 'rw-browser-list', role: 'list' },
          view.error
            ? h('div', { className: 'rw-row-msg' }, IconAlert(12), view.error)
            : dirs.length === 0
              ? h('div', { className: 'rw-row-msg' }, t('noEntries'))
              : dirs.map(function (entry) {
                return h('button', {
                  key: entry.path, type: 'button', className: 'rw-browser-row', role: 'listitem',
                  onClick: function () { load(entry.path); },
                }, h('span', { className: 'rw-dir-icon' }, IconFolder(13, false)), h('span', null, entry.name));
              })),
        h('div', { className: 'rw-browser-actions', style: { padding: '8px' } },
          h('span', { className: 'rw-hint' }, t('moveHint')),
          h('button', {
            type: 'button', className: 'rw-btn rw-btn-sm rw-btn-primary',
            disabled: !listing || view.loading,
            onClick: function () { if (listing) props.onPick(listing.path); },
          }, IconCheck(12), t('useThisDir'))));
    }

    function ImagePreview(props) {
      var ctx = props.ctx;
      var t = props.t;
      var locale = props.locale;
      var scope = props.scope;
      var local = props.local === true;
      var filePath = props.path;
      var state = useState({ loading: true, error: null, data: null });
      var view = state[0];
      var setView = state[1];
      var naturalState = useState(null);
      var natural = naturalState[0];
      var setNatural = naturalState[1];
      var zoomState = useState(1);
      var zoom = zoomState[0];
      var setZoom = zoomState[1];
      var stageRef = useRef(null);
      var fallbackRef = useRef(false);
      var params = scopeParams(scope);
      var MIN_ZOOM = 0.05;
      var MAX_ZOOM = 8;

      function clampZoom(value) {
        return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
      }

      function zoomBy(factor) {
        setZoom(function (previous) { return clampZoom(previous * factor); });
      }

      function fitToStage() {
        if (!natural || !stageRef.current) return;
        var width = Math.max(40, stageRef.current.clientWidth - 36);
        var height = Math.max(40, stageRef.current.clientHeight - 36);
        setZoom(clampZoom(Math.min(1, width / natural.width, height / natural.height)));
      }

      var load = useCallback(function () {
        if (!filePath || (!local && !scope)) {
          setView({ loading: false, error: new Error(t('noWorkspace')), data: null });
          return;
        }
        setNatural(null);
        setView({ loading: true, error: null, data: null });
        var url = rawFileUrl(scope, local, filePath);
        if (url === '') {
          setView({ loading: false, error: new Error(t('noWorkspace')), data: null });
          return;
        }
        setView({ loading: false, error: null, data: { url: url, mime: imageMimeOf(filePath), size: 0, mtime: 0 } });
        // The route serves bytes, not metadata: one stat keeps the status bar
        // honest about what is on screen.
        var statMethod = local ? 'local.stat' : 'fs.stat';
        var statParams = local ? { path: filePath } : Object.assign({ path: filePath }, params);
        apiCall(statMethod, statParams).then(function (info) {
          if (!info) return;
          setView(function (previous) {
            if (!previous.data || previous.data.url !== url) return previous;
            return {
              loading: false,
              error: null,
              data: Object.assign({}, previous.data, {
                size: Number(info.size) || 0,
                mtime: Number(info.mtime) || 0,
                mime: previous.data.mime || info.mime || '',
              }),
            };
          });
        }, function () { /* the picture still shows without the numbers */ });
      }, [scopeKeyOf(scope), filePath, local]);

      useEffect(function () { load(); }, [load]);

      useEffect(function () {
        setZoom(1);
        setNatural(null);
        fallbackRef.current = false;
      }, [filePath]);

      useEffect(function () {
        if (!natural || !stageRef.current) return;
        var width = Math.max(40, stageRef.current.clientWidth - 36);
        var height = Math.max(40, stageRef.current.clientHeight - 36);
        setZoom(clampZoom(Math.min(1, width / natural.width, height / natural.height)));
      }, [natural]);

      useEffect(function () {
        var stage = stageRef.current;
        if (!stage) return;
        function onWheel(event) {
          if (!event.ctrlKey && !event.metaKey) return;
          event.preventDefault();
          setZoom(function (previous) {
            return clampZoom(previous * (event.deltaY < 0 ? 1.2 : 1 / 1.2));
          });
        }
        stage.addEventListener('wheel', onWheel, { passive: false });
        return function () { stage.removeEventListener('wheel', onWheel); };
      }, [view.data]);

      var name = basename(filePath) || t('fileTabTitle');
      var zoomTools = view.data ? h('div', { className: 'rw-image-tools' },
        h('button', {
          type: 'button', className: 'rw-btn rw-btn-sm', title: t('imageZoomOut'),
          onClick: function () { zoomBy(1 / 1.2); },
        }, '−'),
        h('span', { className: 'rw-image-zoom' }, Math.round(zoom * 100) + '%'),
        h('button', {
          type: 'button', className: 'rw-btn rw-btn-sm', title: t('imageZoomIn'),
          onClick: function () { zoomBy(1.2); },
        }, '+'),
        h('button', {
          type: 'button', className: 'rw-btn rw-btn-sm', title: t('imageFit'),
          onClick: fitToStage,
        }, t('imageFit')),
        h('button', {
          type: 'button', className: 'rw-btn rw-btn-sm', title: t('imageActualSize'),
          onClick: function () { setZoom(1); },
        }, '1:1')) : null;

      var header = h(FileHead, {
        name: name,
        path: filePath,
        size: view.data ? view.data.size : null,
        extra: h('span', { className: 'rw-chip' }, String((view.data && view.data.mime) || imageMimeOf(filePath) || 'image').replace('image/', '')),
        actions: h(React.Fragment, null,
          zoomTools,
          h('button', { type: 'button', className: 'rw-icon-btn', title: t('reload'), 'aria-label': t('reload'), onClick: load, disabled: view.loading }, IconRefresh(14))),
      });

      if (view.loading) {
        return h('div', { className: 'rw-image-preview' }, header,
          h('div', { className: 'rw-editor-message' }, Spinner(14), t('loading')));
      }
      if (view.error) {
        return h('div', { className: 'rw-image-preview' }, header,
          h('div', { className: 'rw-editor-message' },
            h(Banner, { kind: 'error' }, t('imageLoadError') + '：' + messageOf(view.error, t, locale)),
            h('button', { type: 'button', className: 'rw-btn', onClick: load }, IconRefresh(13), t('retry'))));
      }
      var data = view.data;
      var imageStyle = natural
        ? { width: natural.width * zoom + 'px', height: natural.height * zoom + 'px' }
        : { maxWidth: '100%', maxHeight: '100%' };
      return h('div', { className: 'rw-image-preview' },
        header,
        h('div', { className: 'rw-image-stage', ref: stageRef },
          h('div', { className: 'rw-image-canvas' },
            h('img', {
              className: 'rw-image',
              src: data.url,
              alt: name,
              style: imageStyle,
              onLoad: function (event) {
                var image = event.currentTarget;
                if (image.naturalWidth && image.naturalHeight) {
                  setNatural({ width: image.naturalWidth, height: image.naturalHeight });
                }
              },
              onError: function (event) {
                var url = event.currentTarget.currentSrc || data.url;
                if (fallbackRef.current || local || !scope) {
                  setView({ loading: false, error: new Error(t('imageLoadError')), data: null });
                  return;
                }
                fallbackRef.current = true;
                // Ask the route why, then read the bytes over the JSON channel:
                // that path never depends on a subresource request succeeding.
                fetch(url, { credentials: 'same-origin' }).then(function (response) {
                  if (response.ok) return '';
                  return response.text().then(function (body) { return response.status + ' ' + String(body || '').trim().slice(0, 160); });
                }, function () { return ''; }).then(function (reason) {
                  apiCall('media.read', Object.assign({ path: filePath }, params)).then(function (result) {
                    setView({
                      loading: false,
                      error: null,
                      data: {
                        url: 'data:' + String(result.mime || 'application/octet-stream') + ';base64,' + String(result.base64 || ''),
                        mime: result.mime,
                        size: result.size,
                      },
                    });
                  }, function (error) {
                    setView({ loading: false, error: reason ? new Error(reason) : error, data: null });
                  });
                });
              },
            }))),
        h('div', { className: 'rw-editor-status' },
          h('span', { className: 'rw-status-chip' }, Math.round(zoom * 100) + '%'),
          h('span', { className: 'rw-fill', style: { flex: '1 1 auto' } }),
          h('span', { className: 'rw-status-chip' }, t('previewOnly'))));
    }

    function HtmlPreview(props) {
      var ctx = props.ctx;
      var t = props.t;
      var locale = props.locale;
      var scope = props.scope;
      var local = props.local === true;
      var filePath = props.path;
      var state = useState({ loading: true, error: null, data: null, editing: false, draft: '', saving: false, notice: '', dirty: false });
      var view = state[0];
      var setView = state[1];
      var params = scopeParams(scope);

      function patch(next) { setView(function (previous) { return Object.assign({}, previous, next); }); }

      var load = useCallback(function () {
        if (!filePath || (!local && !scope)) {
          setView({ loading: false, error: new Error(t('noWorkspace')), data: null, editing: false, draft: '', saving: false, notice: '', dirty: false });
          return;
        }
        setView(function (previous) { return Object.assign({}, previous, { loading: true, error: null }); });
        var request = local ? { path: filePath, preview: true } : Object.assign({ path: filePath, preview: true }, params);
        apiCall(local ? 'local.read' : 'fs.read', request).then(function (result) {
          if (result.tooLarge || result.truncated) {
            setView({
              loading: false,
              error: new Error(t('htmlPreviewTooLarge', { size: formatBytes(result.size), limit: formatBytes(PREVIEW_MAX_BYTES) })),
              data: null, editing: false, draft: '', saving: false, notice: '', dirty: false,
            });
            return;
          }
          if (result.binary) {
            setView({ loading: false, error: new Error(t('htmlPreviewBinary')), data: null, editing: false, draft: '', saving: false, notice: '', dirty: false });
            return;
          }
          setView({
            loading: false, error: null, data: result,
            draft: typeof result.content === 'string' ? result.content : '',
            editing: false, saving: false, notice: '', dirty: false,
          });
        }).catch(function (error) {
          setView({ loading: false, error: error, data: null, editing: false, draft: '', saving: false, notice: '', dirty: false });
        });
      }, [scopeKeyOf(scope), filePath, local]);

      useEffect(function () { load(); }, [load]);

      function save() {
        if (view.saving || !view.dirty) return;
        patch({ saving: true, error: null, notice: '' });
        var request = local
          ? { path: filePath, content: view.draft, expectedMtime: view.data ? view.data.mtime : undefined }
          : Object.assign({ path: filePath, content: view.draft, expectedMtime: view.data ? view.data.mtime : undefined }, params);
        apiCall(local ? 'local.write' : 'fs.write', request).then(function (result) {
          patch({
            saving: false, dirty: false, notice: t('saved'),
            data: Object.assign({}, view.data, { content: view.draft, size: result.size, mtime: result.mtime }),
          });
          if (typeof props.onSaved === 'function') props.onSaved();
        }).catch(function (error) {
          patch({ saving: false, error: error });
        });
      }

      var name = basename(filePath) || t('fileTabTitle');
      var header = h(FileHead, {
        name: name,
        path: filePath,
        size: byteLengthOf(view.draft),
        actions: h(React.Fragment, null,
          h('button', {
            type: 'button',
            className: 'rw-btn rw-btn-sm',
            onClick: function () { patch({ editing: !view.editing, notice: '' }); },
            disabled: view.loading,
          }, view.editing ? t('docPreview') : t('docEdit')),
          view.editing
            ? h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-primary', onClick: save, disabled: view.saving || !view.dirty }, view.saving ? Spinner(12) : IconSave(12), view.saving ? t('saving') : t('save'))
            : null,
          h('button', { type: 'button', className: 'rw-icon-btn', title: t('reload'), 'aria-label': t('reload'), onClick: load, disabled: view.loading }, IconRefresh(14))),
      });

      if (view.loading) {
        return h('div', { className: 'rw-html-preview' }, header,
          h('div', { className: 'rw-editor-message' }, Spinner(14), t('loading')));
      }
      if (view.error && !view.data) {
        return h('div', { className: 'rw-html-preview' }, header,
          h('div', { className: 'rw-editor-message' },
            h(Banner, { kind: 'error' }, t('htmlLoadError') + '：' + messageOf(view.error, t, locale)),
            h('button', { type: 'button', className: 'rw-btn', onClick: load }, IconRefresh(13), t('retry'))));
      }
      var data = view.data || {};
      // A real src lets the page pull its relative css/js/img through the same
      // read-only route; sandbox still keeps it in an opaque origin away from
      // the DSH UI.
      var htmlUrl = rawFileUrl(scope, local, filePath);
      var stage = view.editing
        ? h('textarea', {
          className: 'rw-doc-textarea rw-html-source',
          value: view.draft,
          spellCheck: false,
          onChange: function (event) { patch({ draft: event.currentTarget.value, dirty: true, notice: '' }); },
          onKeyDown: function (event) {
            if ((event.ctrlKey || event.metaKey) && (event.key === 's' || event.key === 'S')) {
              event.preventDefault();
              save();
            }
          },
        })
        : h('iframe', {
          className: 'rw-html-frame',
          title: name,
          // allow-scripts runs the page's own JS (charts need it) inside an
          // opaque origin: no access to the DSH UI, its storage or the tree.
          sandbox: 'allow-scripts',
          src: htmlUrl,
        });

      return h('div', { className: 'rw-html-preview' },
        header,
        view.notice ? h('div', { style: { padding: '6px 10px 0' } }, h(Banner, { kind: 'success' }, view.notice)) : null,
        view.error && view.data ? h('div', { style: { padding: '6px 10px 0' } }, h(Banner, { kind: 'error' }, messageOf(view.error, t, locale))) : null,
        h('div', { className: 'rw-html-stage' }, stage),
        h('div', { className: 'rw-editor-status' },
          view.dirty ? h('span', { className: 'rw-status-chip rw-status-warn' }, t('dirty')) : null,
          h('span', { className: 'rw-fill', style: { flex: '1 1 auto' } }),
          h('span', { className: 'rw-status-chip' }, view.editing ? t('docEdit') : t('htmlSandboxed'))));
    }

    // ── editor ─────────────────────────────────────────────────────────────

    function colorForToken(colors, type) {
      switch (type) {
        case 'comment': return colors.comment;
        case 'string': return colors.string;
        case 'number': return colors.number;
        case 'keyword': return colors.keyword;
        case 'literal': return colors.literal || colors.number;
        case 'functionName': return colors.functionName;
        case 'typeName': return colors.typeName;
        case 'operator': return colors.operator;
        case 'punctuation': return colors.punctuation;
        default: return null;
      }
    }

    function highlightNodes(text, language, theme, maxChars) {
      if (typeof tokenize !== 'function') return null;
      if (!text || text.length > maxChars) return null;
      var tokens = tokenize(text, language);
      if (!tokens || tokens.length === 0 || tokens.length > 4000) return null;
      var nodes = [];
      var cursor = 0;
      for (var index = 0; index < tokens.length; index += 1) {
        var token = tokens[index];
        if (token.start > cursor) nodes.push(text.slice(cursor, token.start));
        var color = colorForToken(theme.colors, token.type);
        if (color) {
          nodes.push(h('span', { key: 'tk' + index, style: { color: color } }, text.slice(token.start, token.end)));
        } else {
          nodes.push(text.slice(token.start, token.end));
        }
        cursor = token.end;
      }
      if (cursor < text.length) nodes.push(text.slice(cursor));
      return nodes;
    }

    // Rows are plain buttons, so ↑/↓/Home/End only have to move focus; the
    // browser keeps the click and Enter behaviour for free.
    var LIST_KEY_STEP = { ArrowDown: 1, ArrowUp: -1 };

    function handleListKeys(event, container, selector) {
      if (!container) return false;
      if (event.ctrlKey || event.metaKey || event.altKey) return false;
      var step = LIST_KEY_STEP[event.key];
      var isHome = event.key === 'Home';
      var isEnd = event.key === 'End';
      if (step === undefined && !isHome && !isEnd) return false;
      var rows = Array.prototype.slice.call(container.querySelectorAll(selector));
      if (rows.length === 0) return false;
      var index = rows.indexOf(document.activeElement);
      var next;
      if (isHome) next = 0;
      else if (isEnd) next = rows.length - 1;
      else if (index === -1) next = step > 0 ? 0 : rows.length - 1;
      else next = Math.min(rows.length - 1, Math.max(0, index + step));
      event.preventDefault();
      event.stopPropagation();
      rows[next].focus();
      return true;
    }

    function RemoteFileEditor(props) {
      var ctx = props.ctx;
      var t = props.t;
      var locale = props.locale;
      var scope = props.scope;
      var local = props.local === true;
      var filePath = props.path;
      var sidebar = sidebarService(ctx);
      var settings = useRuntimeSettings();
      var theme = getTheme(resolveEditorTheme(settings));
      var language = languageOf(filePath);
      var csvMode = isCsvPath(filePath);
      var csvTableState = useState(true);
      var showCsvTable = csvTableState[0];
      var setShowCsvTable = csvTableState[1];

      var loadState = useState({ loading: true, error: null, file: null });
      var load = loadState[0];
      var setLoad = loadState[1];
      var contentState = useState('');
      var content = contentState[0];
      var setContent = contentState[1];
      var dirtyState = useState(false);
      var dirty = dirtyState[0];
      var setDirty = dirtyState[1];
      var saveState = useState({ saving: false, conflict: false, error: '', ok: false });
      var save = saveState[0];
      var setSave = saveState[1];
      var textareaRef = useRef(null);
      var highlightRef = useRef(null);
      var gutterRef = useRef(null);
      var baseTitle = basename(filePath) || t('fileTabTitle');
      var params = scopeParams(scope);
      var editable = Boolean(load.file && load.file.editable);

      var loadFile = useCallback(function () {
        if (!filePath || (!local && !scope)) {
          setLoad({ loading: false, error: new Error(t('noWorkspace')), file: null });
          return;
        }
        setLoad({ loading: true, error: null, file: null });
        var readParams = local ? { path: filePath } : Object.assign({ path: filePath }, params);
        apiCall(local ? 'local.read' : 'fs.read', readParams).then(function (result) {
          setLoad({ loading: false, error: null, file: result });
          setContent(result.content || '');
          setDirty(false);
          setSave({ saving: false, conflict: false, error: '', ok: false });
        }).catch(function (error) {
          setLoad({ loading: false, error: error, file: null });
          if (error && error.code === 'FS_NOT_FOUND' && typeof props.onMissing === 'function') props.onMissing(props.path);
        });
      }, [scopeKeyOf(scope), filePath, local]);

      useEffect(function () { loadFile(); }, [loadFile]);

      useEffect(function () {
        if (typeof props.onDirtyChange === 'function') props.onDirtyChange(dirty);
      }, [dirty]);

      // A content-search hit opens the file at the matching line: place the
      // caret on it and centre the row, but only once per (file, line) pair so
      // typing and saving never yank the viewport back.
      var jumpedRef = useRef('');
      useEffect(function () {
        var target = Number(props.focusLine) || 0;
        if (target <= 0 || load.loading || load.error || content === '') return undefined;
        var stamp = filePath + '#' + target;
        if (jumpedRef.current === stamp) return undefined;
        // The textarea can mount one commit after the content arrives, so retry
        // for a few frames instead of giving up on the first pass.
        var tries = 0;
        var timers = [];
        function attempt() {
          if (jumpedRef.current === stamp) return;
          var area = textareaRef.current;
          if (!area) {
            if (tries < 12) { tries += 1; timers.push(setTimeout(attempt, 40)); }
            return;
          }
          jumpedRef.current = stamp;
          var lines = String(content).split('\n');
          var offset = 0;
          var last = Math.min(Math.max(target - 1, 0), Math.max(lines.length - 1, 0));
          for (var index = 0; index < last; index += 1) offset += lines[index].length + 1;
          var end = offset + (lines[last] ? lines[last].length : 0);
          try {
            area.focus();
            area.setSelectionRange(offset, end);
          } catch (error) { /* not focusable yet */ }
          var lineHeight = 18;
          area.scrollTop = Math.max(0, (last - 4) * lineHeight);
          if (highlightRef.current) highlightRef.current.scrollTop = area.scrollTop;
          if (gutterRef.current) gutterRef.current.scrollTop = area.scrollTop;
        }
        attempt();
        return function () { timers.forEach(function (timer) { clearTimeout(timer); }); };
      }, [filePath, props.focusLine, load.loading, load.error, content]);

      // F5: hop between the hits of the current search without leaving the
      // keyboard — Ctrl+Down / Ctrl+Up move to the next / previous occurrence.
      useEffect(function () {
        var query = String(props.hitQuery || '');
        if (query === '') return undefined;
        function move(direction) {
          var area = textareaRef.current;
          if (!area) return;
          var haystack = String(content).toLowerCase();
          var needle = query.toLowerCase();
          var from = area.selectionStart;
          var at = direction > 0
            ? haystack.indexOf(needle, Math.min(from + 1, haystack.length))
            : haystack.lastIndexOf(needle, Math.max(from - 1, 0));
          if (at < 0) at = direction > 0 ? haystack.indexOf(needle) : haystack.lastIndexOf(needle);
          if (at < 0) return;
          area.focus();
          try { area.setSelectionRange(at, at + needle.length); } catch (error) { /* not focusable yet */ }
          var lineIndex = haystack.slice(0, at).split('\n').length - 1;
          area.scrollTop = Math.max(0, (lineIndex - 4) * 18);
          if (highlightRef.current) highlightRef.current.scrollTop = area.scrollTop;
          if (gutterRef.current) gutterRef.current.scrollTop = area.scrollTop;
        }
        function onKey(event) {
          if (!event.ctrlKey && !event.metaKey) return;
          if (event.key === 'ArrowDown') { event.preventDefault(); move(1); }
          else if (event.key === 'ArrowUp') { event.preventDefault(); move(-1); }
        }
        window.addEventListener('keydown', onKey, true);
        return function () { window.removeEventListener('keydown', onKey, true); };
      }, [props.hitQuery, content]);

      useEffect(function () {
        if (!sidebar || typeof sidebar.updateTab !== 'function' || !props.tabId) return;
        try {
          sidebar.updateTab(props.tabId, { title: (dirty ? '● ' : '') + baseTitle }, props.sessionId);
        } catch (error) { /* ignore */ }
      }, [dirty, baseTitle]);

      function saveFile(force) {
        if (!load.file || load.file.binary || load.file.tooLarge || save.saving) return Promise.resolve(false);
        setSave({ saving: true, conflict: false, error: '', ok: false });
        var payload = local ? { path: filePath, content: content } : Object.assign({ path: filePath, content: content }, params);
        if (!force && load.file && typeof load.file.mtime === 'number') payload.expectedMtime = load.file.mtime;
        return apiCall(local ? 'local.write' : 'fs.write', payload).then(function (result) {
          setLoad(function (previous) {
            if (!previous.file) return previous;
            return { loading: false, error: null, file: Object.assign({}, previous.file, { mtime: result.mtime, size: result.size }) };
          });
          setDirty(false);
          setSave({ saving: false, conflict: false, error: '', ok: true });
          setTimeout(function () {
            setSave(function (previous) { return previous.ok ? { saving: false, conflict: false, error: '', ok: false } : previous; });
          }, 2200);
          return true;
        }).catch(function (error) {
          if (error && error.code === 'CONFLICT') {
            setSave({ saving: false, conflict: true, error: '', ok: false });
          } else {
            setSave({ saving: false, conflict: false, error: messageOf(error, t, locale), ok: false });
          }
          return false;
        });
      }

      var saveRef = useRef(null);
      saveRef.current = saveFile;
      useEffect(function () {
        var notify = props.onSaveReady;
        if (typeof notify === 'function') notify(function () { return saveRef.current(false); });
        return function () {
          if (typeof notify === 'function') notify(null);
        };
      }, [filePath, local]);

      useEffect(function () {
        if (!settings.autoSave || !dirty || !editable || save.saving || save.conflict) return undefined;
        var timer = setTimeout(function () { saveRef.current(false); }, 900);
        return function () { clearTimeout(timer); };
      }, [content, dirty, settings.autoSave, editable, save.saving, save.conflict]);

      useEffect(function () {
        if (props.visible === false) return undefined;
        function onKey(event) {
          var mod = event.ctrlKey || event.metaKey;
          if (mod && (event.key === 's' || event.key === 'S')) {
            event.preventDefault();
            saveFile(false);
          }
          if (mod && (event.key === 'f' || event.key === 'F') && !event.shiftKey) {
            // Ctrl+F inside the editor opens the in-file find bar; the browser
            // find dialog cannot see textarea content anyway.
            event.preventDefault();
            openFind();
          }
        }
        window.addEventListener('keydown', onKey, true);
        return function () { window.removeEventListener('keydown', onKey, true); };
      }, [content, dirty, load.file, props.visible]);

      function syncScroll(event) {
        var target = event.currentTarget;
        if (highlightRef.current) {
          highlightRef.current.scrollTop = target.scrollTop;
          highlightRef.current.scrollLeft = target.scrollLeft;
        }
        if (gutterRef.current) gutterRef.current.scrollTop = target.scrollTop;
      }

      // ── in-file find / replace ──────────────────────────────────────────
      var findInputRef = useRef(null);
      var findState = useState({ open: false, query: '', replace: '', caseSensitive: false, index: 0 });
      var find = findState[0];
      var setFind = findState[1];
      var FIND_MATCH_LIMIT = 5000;
      var findResult = useMemo(function () {
        if (!find.open || find.query === '') return { list: [], truncated: false };
        var text = content;
        var needle = find.caseSensitive ? find.query : find.query.toLowerCase();
        var haystack = find.caseSensitive ? text : text.toLowerCase();
        var list = [];
        var from = 0;
        while (list.length < FIND_MATCH_LIMIT) {
          var at = haystack.indexOf(needle, from);
          if (at === -1) break;
          list.push(at);
          from = at + Math.max(needle.length, 1);
        }
        // The list is capped so a huge file cannot freeze the editor, but the
        // counter must not pretend the cap is the real number of matches.
        var truncated = list.length === FIND_MATCH_LIMIT && haystack.indexOf(needle, from) !== -1;
        return { list: list, truncated: truncated };
      }, [content, find.open, find.query, find.caseSensitive]);
      var findMatches = findResult.list;
      var findIndex = findMatches.length === 0 ? -1 : Math.min(Math.max(find.index, 0), findMatches.length - 1);

      function focusMatch(index) {
        var target = textareaRef.current;
        var at = findMatches.length === 0 ? -1 : findMatches[Math.min(Math.max(index, 0), findMatches.length - 1)];
        if (!target || at < 0) return;
        target.focus();
        target.selectionStart = at;
        target.selectionEnd = at + find.query.length;
        // Re-focusing makes the textarea scroll the selection into view.
        target.blur();
        target.focus();
      }

      function stepMatch(delta) {
        if (findMatches.length === 0) return;
        var next = (findIndex + delta + findMatches.length) % findMatches.length;
        setFind(function (previous) { return Object.assign({}, previous, { index: next }); });
        focusMatch(next);
      }

      function openFind() {
        setFind(function (previous) { return Object.assign({}, previous, { open: true }); });
        requestAnimationFrame(function () {
          if (findInputRef.current) {
            findInputRef.current.focus();
            findInputRef.current.select();
          }
        });
      }

      function closeFind() {
        setFind({ open: false, query: '', replace: '', caseSensitive: false, index: 0 });
      }

      function replaceCurrent() {
        if (findMatches.length === 0 || !editable) return;
        var at = findMatches[findIndex];
        var next = content.slice(0, at) + find.replace + content.slice(at + find.query.length);
        setContent(next);
        setDirty(true);
        setSave({ saving: false, conflict: false, error: '', ok: false });
        setFind(function (previous) { return Object.assign({}, previous, { index: Math.min(previous.index, Math.max(findMatches.length - 1, 0)) }); });
      }

      function replaceAll() {
        if (findMatches.length === 0 || !editable || find.query === '') return;
        var escaped = find.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        var pattern = new RegExp(escaped, find.caseSensitive ? 'g' : 'gi');
        var next = content.replace(pattern, function () { return find.replace; });
        setContent(next);
        setDirty(true);
        setSave({ saving: false, conflict: false, error: '', ok: false });
        setFind(function (previous) { return Object.assign({}, previous, { index: 0 }); });
      }

      function renderFindBar() {
        if (!find.open) return null;
        var counterTotal = findResult.truncated ? String(findMatches.length) + '+' : findMatches.length;
        var counter = findMatches.length === 0 ? t('findNoMatch') : t('findCounter', { index: findIndex + 1, total: counterTotal });
        return h('div', { className: 'rw-find-bar', role: 'search' },
          h('input', {
            ref: findInputRef,
            className: 'rw-input',
            value: find.query,
            placeholder: t('findPlaceholder'),
            'aria-label': t('findPlaceholder'),
            spellCheck: false,
            onChange: function (event) {
              var value = event.currentTarget.value;
              setFind(function (previous) { return Object.assign({}, previous, { query: value, index: 0 }); });
            },
            onKeyDown: function (event) {
              if (event.key === 'Enter') { event.preventDefault(); stepMatch(event.shiftKey ? -1 : 1); }
              if (event.key === 'Escape') { event.preventDefault(); closeFind(); }
            },
          }),
          h('span', { className: 'rw-find-counter', 'aria-live': 'polite' }, counter),
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm', title: t('findNext'), disabled: findMatches.length === 0, onClick: function () { stepMatch(1); } }, IconChevron(12)),
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm', title: t('findPrev'), disabled: findMatches.length === 0, onClick: function () { stepMatch(-1); } }, h('span', { style: { display: 'inline-flex', transform: 'rotate(180deg)' } }, IconChevron(12))),
          h('input', {
            className: 'rw-input',
            value: find.replace,
            placeholder: t('replacePlaceholder'),
            'aria-label': t('replacePlaceholder'),
            spellCheck: false,
            disabled: !editable,
            onChange: function (event) {
              var value = event.currentTarget.value;
              setFind(function (previous) { return Object.assign({}, previous, { replace: value }); });
            },
            onKeyDown: function (event) {
              if (event.key === 'Enter') { event.preventDefault(); replaceCurrent(); }
              if (event.key === 'Escape') { event.preventDefault(); closeFind(); }
            },
          }),
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm', disabled: !editable || findMatches.length === 0, onClick: replaceCurrent }, t('replaceOne')),
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm', disabled: !editable || findMatches.length === 0, onClick: replaceAll }, t('replaceAll')),
          h('button', { type: 'button', className: 'rw-icon-btn', title: t('close'), onClick: closeFind }, IconClose(12)));
      }

      var file = load.file;
      var lineCount = useMemo(function () {
        if (content.length > 200000) return null;
        var count = 1;
        for (var index = 0; index < content.length; index += 1) {
          if (content.charCodeAt(index) === 10) count += 1;
        }
        return count;
      }, [content]);
      var gutterLines = typeof lineCount === 'number' && lineCount <= 20000;
      var csvRows = useMemo(function () {
        if (!csvMode) return [];
        var text = content.length > 1000000 ? content.slice(0, 1000000) : content;
        var delimiter = csvDelimiterOf(filePath, text);
        return parseDelimited(text, delimiter).slice(0, 20000).map(function (row) {
          return row.slice(0, 80);
        });
      }, [content, filePath, csvMode]);
      var csvWindowRef = useState({ start: 0, count: 60 });
      var csvWindow = csvWindowRef[0];
      var setCsvWindow = csvWindowRef[1];
      var highlighted = useMemo(function () {
        if (!editable) return null;
        return highlightNodes(content, language, theme, 180000);
      }, [content, language, settings.editorTheme, settings.editorThemeMode, settings.appThemeDark, editable]);

      var colors = theme.colors;
      var containerStyle = {
        '--rw-bg': colors.bg,
        '--rw-fg': colors.fg,
        '--rw-gutter-bg': colors.gutterBg,
        '--rw-gutter-fg': colors.gutterFg,
        '--rw-border': colors.border,
        '--rw-caret': colors.caret,
        '--rw-selection': hexToRgba(colors.selection, 0.35),
        '--rw-head-bg': colors.gutterBg,
        '--rw-status-fg': colors.comment,
      };

      var header = props.hideHeader ? null : h('div', { className: 'rw-editor-head' },
        h(FileGlyph, { name: baseTitle, size: 15 }),
        h('div', { className: 'rw-editor-title' },
          h('span', { className: 'rw-editor-name', title: baseTitle }, baseTitle + (dirty ? ' ●' : '')),
          h('span', { className: 'rw-editor-path', title: filePath }, filePath)),
        h('div', { className: 'rw-actions' },
          props.onOpenTab
            ? h('button', { type: 'button', className: 'rw-icon-btn', title: t('openInTab'), onClick: props.onOpenTab }, IconExternal(13))
            : null,
          props.onClose
            ? h('button', { type: 'button', className: 'rw-icon-btn', title: t('closeEditor'), onClick: props.onClose }, IconClose(13))
            : null,
          csvMode
            ? h('button', {
              type: 'button', className: 'rw-btn rw-btn-sm',
              onClick: function () { setShowCsvTable(function (previous) { return !previous; }); },
              title: showCsvTable ? t('csvSource') : t('csvTable'),
            }, showCsvTable ? t('csvSource') : t('csvTable'))
            : null,
          h('button', {
            type: 'button', className: 'rw-btn rw-btn-sm', onClick: function () { loadFile(); },
            disabled: load.loading || save.saving,
          }, IconRefresh(12), t('reload')),
          h('button', {
            type: 'button', className: 'rw-btn rw-btn-sm rw-btn-primary', onClick: function () { saveFile(false); },
            disabled: !editable || save.saving || (csvMode && showCsvTable),
          }, save.saving ? Spinner(12) : IconSave(12), save.saving ? t('saving') : t('save'))));

      if (load.loading) {
        return h('div', { className: 'rw-editor', style: containerStyle }, header,
          h('div', { className: 'rw-editor-message' }, Spinner(14), t('loading')));
      }

      if (load.error) {
        return h('div', { className: 'rw-editor', style: containerStyle }, header,
          h('div', { className: 'rw-editor-message' },
            h(Banner, { kind: 'error' }, t('fileLoadError') + '：' + messageOf(load.error, t, locale)),
            h('button', { type: 'button', className: 'rw-btn', onClick: function () { loadFile(); } }, IconRefresh(13), t('retry'))));
      }

      if (!file) return h('div', { className: 'rw-editor', style: containerStyle }, header);

      var notice = null;
      if (file.binary) notice = h(Banner, { kind: 'warn' }, t('binaryFile') + '（' + formatBytes(file.size) + '）');
      else if (file.tooLarge || file.truncated) notice = h(Banner, { kind: 'warn' }, t('tooLarge', { size: formatBytes(file.size) }));

      var banner = save.error
        ? h(Banner, { kind: 'error' }, save.error)
        : save.conflict
          ? h(Banner, { kind: 'warn' },
            h('div', { className: 'rw-block' },
              h('div', { style: { fontWeight: 600 } }, t('conflictTitle')),
              h('div', { className: 'rw-muted', style: { marginTop: 2 } }, t('conflictBody')),
              h('div', { className: 'rw-actions', style: { marginTop: 8 } },
                h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: function () { loadFile(); } }, IconRefresh(12), t('reload')),
                h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-danger', onClick: function () { saveFile(true); } }, IconSave(12), t('forceSave')))))
          : save.ok
            ? h(Banner, { kind: 'success' }, t('saved'))
            : null;

      var canView = Boolean(load.file && !load.file.binary && !load.file.tooLarge);
      var csvColumnCount = 0;
      csvRows.forEach(function (row) { if (row.length > csvColumnCount) csvColumnCount = row.length; });
      var CSV_ROW_PX = 26;
      var csvBodyRows = csvRows.length > 0 ? csvRows.slice(1) : [];
      var csvStart = Math.min(csvWindow.start, Math.max(0, csvBodyRows.length - 1));
      var csvEnd = Math.min(csvBodyRows.length, csvStart + csvWindow.count);
      var csvSpacer = function (rows) {
        return rows > 0
          ? h('tr', { key: 'sp' + rows, 'aria-hidden': 'true' }, h('td', {
            colSpan: Math.max(csvColumnCount, 1),
            style: { height: rows * CSV_ROW_PX + 'px', padding: 0, border: 0 },
          }))
          : null;
      };
      var csvTable = csvRows.length === 0
        ? h('div', { className: 'rw-editor-message' }, t('csvEmpty'))
        : h('div', {
          className: 'rw-csv-wrap',
          onScroll: function (event) {
            var node = event.currentTarget;
            var height = Number(node.clientHeight) || 480;
            var start = Math.max(0, Math.floor(node.scrollTop / CSV_ROW_PX) - 6);
            var count = Math.ceil(height / CSV_ROW_PX) + 12;
            setCsvWindow(function (previous) {
              return previous.start === start && previous.count === count ? previous : { start: start, count: count };
            });
          },
        },
        h('table', { className: 'rw-csv-table' },
          h('thead', null, h('tr', null,
            Array.from({ length: csvColumnCount }, function (_, index) {
              return h('th', { key: 'h' + index, title: csvRows[0][index] || '' }, csvRows[0][index] || '');
            }))),
          h('tbody', null,
            csvSpacer(csvStart),
            csvBodyRows.slice(csvStart, csvEnd).map(function (row, index) {
              var rowIndex = csvStart + index;
              return h('tr', { key: 'r' + rowIndex },
                Array.from({ length: csvColumnCount }, function (_, columnIndex) {
                  var value = row[columnIndex] === undefined ? '' : row[columnIndex];
                  return h('td', { key: 'c' + columnIndex, title: value }, value);
                }));
            }),
            csvSpacer(csvBodyRows.length - csvEnd))),
        csvRows.length >= 20000 ? h('div', { className: 'rw-csv-note' }, t('csvTruncated')) : null);
      var body = canView
        ? (csvMode && showCsvTable
          ? csvTable
          : h('div', { className: 'rw-editor-body' },
            h('div', { className: 'rw-code' },
              h('div', { className: 'rw-gutter', ref: gutterRef },
                gutterLines
                  ? h('div', { className: 'rw-gutter-inner' }, Array.from({ length: lineCount }, function (_, index) { return index + 1; }).join('\n'))
                  : null),
              h('div', { className: 'rw-code-area' },
                h('pre', { className: 'rw-highlight', ref: highlightRef, 'aria-hidden': 'true' },
                  highlighted || content),
                h('textarea', {
                  ref: textareaRef,
                  className: 'rw-textarea',
                  readOnly: !editable,
                  value: content,
                  spellCheck: false,
                  wrap: 'off',
                  onChange: function (event) {
                    setContent(event.currentTarget.value);
                    setDirty(true);
                    setSave({ saving: false, conflict: false, error: '', ok: false });
                  },
                  onScroll: syncScroll,
                  onKeyDown: function (event) {
                    if (!editable) return;
                    if (event.key === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey) {
                      event.preventDefault();
                      var target = event.currentTarget;
                      var start = target.selectionStart;
                      var end = target.selectionEnd;
                      var next = content.slice(0, start) + '    ' + content.slice(end);
                      setContent(next);
                      setDirty(true);
                      requestAnimationFrame(function () {
                        target.selectionStart = start + 4;
                        target.selectionEnd = start + 4;
                      });
                    }
                  },
                })))))
        : h('div', { className: 'rw-editor-message' }, notice, h('span', { className: 'rw-muted' }, t('readOnly')));

      return h('div', { className: 'rw-editor', style: containerStyle },
        header,
        banner ? h('div', { style: { padding: '8px 10px 0' } }, banner) : null,
        renderFindBar(),
        body,
        h('div', { className: 'rw-editor-status' },
          h('span', { className: 'rw-status-chip' }, 'UTF-8'),
          h('span', { className: 'rw-status-chip' }, content.indexOf('\r\n') >= 0 ? 'CRLF' : 'LF'),
          h('span', { className: 'rw-status-chip' }, lineCount === null ? '—' : lineCount + ' ' + t('lineCount')),
          h('span', { className: 'rw-status-chip' }, formatBytes(file.size)),
          dirty
            ? h('span', { className: 'rw-status-chip rw-status-warn' }, t('dirty'))
            : file.tooLarge || file.truncated || file.binary
              ? h('span', { className: 'rw-status-chip rw-status-error' }, t('readOnly'))
              : h('span', { className: 'rw-status-chip rw-status-ok' }, theme.label ? (locale === 'zh' ? theme.label.zh : theme.label.en) : theme.id),
          h('span', { className: 'rw-fill', style: { flex: '1 1 auto' } })));
    }

    // ── linked workspace directory workbench ──────────────────────────────

    var CHANGE_STATUS_META = {
      modified: { code: 'M', zh: '修改', en: 'Modified' },
      added: { code: 'A', zh: '新增', en: 'Added' },
      deleted: { code: 'D', zh: '删除', en: 'Deleted' },
      renamed: { code: 'R', zh: '重命名', en: 'Renamed' },
      copied: { code: 'C', zh: '复制', en: 'Copied' },
      untracked: { code: 'U', zh: '未跟踪', en: 'Untracked' },
      conflicted: { code: '!', zh: '冲突', en: 'Conflict' },
      typechange: { code: 'T', zh: '类型变化', en: 'Type changed' },
    };

    function changeMeta(change) {
      return CHANGE_STATUS_META[change && change.status] || CHANGE_STATUS_META.modified;
    }

    function sourceScopeOf(source) {
      if (source && source.kind === 'linked') return { kind: 'linked', id: source.id };
      if (source && source.kind === 'remote') return { kind: 'remote', id: source.id };
      return { kind: 'workspace', id: source ? source.id : '' };
    }

    function sourceMetaOf(source) {
      if (source && source.kind === 'linked') return { linkedId: source.id, linkedName: source.name };
      if (source && source.kind === 'remote') return { remoteId: source.id, remoteName: source.name };
      return { workspaceId: source ? source.id : undefined, workspaceName: source ? source.name : undefined };
    }

    function workspaceRelativePath(rootPath, filePath) {
      var root = String(rootPath || '').replace(/\\/g, '/').replace(/\/+$/, '');
      var file = String(filePath || '').replace(/\\/g, '/');
      if (root === '') return filePath;
      if (file === root) return '';
      if (file.indexOf(root + '/') === 0) return file.slice(root.length + 1);
      return filePath;
    }

    function TreePanel(props) {
      var t = props.t;
      var locale = props.locale;
      var rootPath = props.rootPath;
      var rememberedTree = recallPanel(props.memoryKey);
      var expandedState = useState(function () {
        var set = new Set();
        set.add(rootPath);
        if (rememberedTree && Array.isArray(rememberedTree.expanded)) {
          rememberedTree.expanded.forEach(function (item) { if (item) set.add(item); });
        }
        return set;
      });
      var expanded = expandedState[0];
      var setExpanded = expandedState[1];
      var cacheState = useState(function () {
        var entries = new Map();
        if (rememberedTree && Array.isArray(rememberedTree.entries)) {
          rememberedTree.entries.forEach(function (pair) {
            if (!pair || pair.length !== 2) return;
            entries.set(pair[0], Object.assign({}, pair[1] || {}, { loading: false, loadingMore: false }));
          });
        }
        return { entries: entries };
      });
      var cache = cacheState[0];
      var setCache = cacheState[1];

      useEffect(function () {
        // A record captured while its request was still in flight comes back
        // with `loading: true` and nothing will ever clear it (the request died
        // with the panel), so the tree would spin forever. Persist only what is
        // settled; the reload below refetches the rest.
        rememberPanel(props.memoryKey, {
          expanded: Array.from(expanded),
          entries: Array.from(cache.entries.entries()).map(function (pair) {
            return [pair[0], Object.assign({}, pair[1] || {}, { loading: false, loadingMore: false })];
          }),
        });
      }, [expanded, cache]);
      var pending = useRef(new Set());
      var lastRefreshAt = useRef(new Map());

      useEffect(function () {
        if (!props.refreshTick) return;
        // A background refresh costs one full listing per expanded directory, so
        // it stays quiet while the tab is hidden and never runs more often than
        // REFRESH_MIN_INTERVAL_MS per directory.
        if (typeof document !== 'undefined' && document.hidden) return;
        var now = Date.now();
        Array.from(expanded).forEach(function (path) {
          var at = lastRefreshAt.current.get(path) || 0;
          if (now - at < REFRESH_MIN_INTERVAL_MS) return;
          load(path, true);
        });
      }, [props.refreshTick]);

      // An explicit refresh (the toolbar button, or a mutation this panel did
      // not make) must not trust the listing remembered from a previous mount:
      // the cache is dropped and every expanded directory is read again,
      // bypassing the REFRESH_MIN_INTERVAL_MS throttle the background tick obeys.
      useEffect(function () {
        if (!props.forceTick) return;
        pending.current.clear();
        lastRefreshAt.current.clear();
        setCache({ entries: new Map() });
        // Dropping the cache alone leaves the tree blank until the user
        // collapses something: a claim or a mutation elsewhere expects the rows
        // to come back on their own. The root is always in `expanded`, so this
        // also picks up a folder that was created after the last listing — the
        // case a claim-triggered reveal has to show.
        Array.from(expanded).forEach(function (path) { load(path); });
      }, [props.forceTick]);

      // F1: a folder link in a preview should land the reader on that folder, and
      // a row only exists once its parents are expanded and listed — so expand the
      // whole chain, ask for every level, then scroll the row into view.
      useEffect(function () {
        if (!props.revealDirPath || !props.revealDirTick) return undefined;
        var base = String(rootPath || '').replace(/[\\/]+$/, '');
        var wanted = String(props.revealDirPath).replace(/[\\/]+$/, '');
        if (base === '' || wanted === '') return undefined;
        var sep = base.indexOf('\\') >= 0 ? '\\' : '/';
        var baseSlash = base.replace(/\\/g, '/');
        var wantedSlash = wanted.replace(/\\/g, '/');
        if (wantedSlash !== baseSlash && wantedSlash.indexOf(baseSlash + '/') !== 0) return undefined;
        var chain = [baseSlash];
        if (wantedSlash !== baseSlash) {
          wantedSlash.slice(baseSlash.length + 1).split('/').forEach(function (part) {
            if (!part || part === '.' || part === '..') return;
            chain.push(chain[chain.length - 1] + '/' + part);
          });
        }
        var paths = chain.map(function (item) { return sep === '\\' ? item.replace(/\//g, '\\') : item; });
        setExpanded(function (previous) {
          var next = new Set(previous);
          paths.forEach(function (item) { next.add(item); });
          return next;
        });
        paths.forEach(function (item) { load(item); });
        var targetPath = paths[paths.length - 1];
        var timer = setTimeout(function () {
          var row = document.querySelector('button.rw-row[data-dir-path="' + targetPath.replace(/"/g, '\\"') + '"]');
          if (row && typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'center' });
        }, 700);
        return function () { clearTimeout(timer); };
      }, [props.revealDirTick]);

      function toggle(path) {
        setExpanded(function (previous) {
          var next = new Set(previous);
          if (next.has(path)) next.delete(path);
          else next.add(path);
          return next;
        });
      }

      function listRequest(path, offset, limit) {
        var params = { path: path, limit: limit || TREE_PAGE_SIZE, offset: offset };
        return props.kind === 'local'
          ? apiCall('local.list', params)
          : apiCall('fs.list', Object.assign(params, scopeParams(props.scope)));
      }

      function applyEntries(list) {
        return props.showHidden ? list : list.filter(function (entry) {
          return String(entry.name || '').charAt(0) !== '.';
        });
      }

      function load(path, silent) {
        if (pending.current.has(path)) return;
        pending.current.add(path);
        lastRefreshAt.current.set(path, Date.now());
        var previousRecord = cache.entries.get(path) || {};
        // A silent refresh keeps as many rows as the user already loaded:
        // re-reading only the first page would drop everything past it.
        var keep = silent ? Math.max(Number(previousRecord.raw) || 0, TREE_PAGE_SIZE) : TREE_PAGE_SIZE;
        keep = Math.min(keep, TREE_PAGE_MAX);
        setCache(function (previous) {
          var entries = new Map(previous.entries);
          var existing = entries.get(path) || {};
          entries.set(path, { loading: !silent, error: null, entries: existing.entries || [], loaded: existing.loaded, raw: existing.raw, total: existing.total, hasMore: existing.hasMore });
          return { entries: entries };
        });
        listRequest(path, 0, keep).then(function (result) {
          pending.current.delete(path);
          setCache(function (previous) {
            var next = new Map(previous.entries);
            var existing = next.get(path) || {};
            var fresh = applyEntries(result.entries || []);
            // A silent refresh asks for at least as many rows as were already
            // loaded, so the page it gets back is authoritative: a row that
            // disappeared because the file was renamed or deleted elsewhere has
            // to go, or it lingers as a phantom that fails with ENOENT when the
            // user clicks it.
            var pageRaw = (result.entries || []).length;
            var raw = silent ? Math.max(Number(existing.raw) || 0, pageRaw) : pageRaw;
            var total = Number(result.total) || pageRaw;
            next.set(path, {
              loading: false,
              error: null,
              loaded: true,
              entries: fresh,
              raw: raw,
              total: total,
              // A silent refresh asks for `keep` rows; when everything is already
              // loaded the server still reports hasMore for the page it did not
              // return, so trust the row counts instead of the flag alone.
              hasMore: Boolean(result.hasMore) && raw < total,
            });
            return { entries: next };
          });
          setExpanded(function (previous) {
            var next = new Set(previous);
            next.add(path);
            return next;
          });
        }).catch(function (error) {
          pending.current.delete(path);
          setCache(function (previous) {
            var next = new Map(previous.entries);
            next.set(path, { loading: false, error: error, loaded: false, entries: [] });
            return { entries: next };
          });
        });
      }

      // `load` refuses to re-ask while a path is pending, which is what keeps
      // duplicate requests down but also traps a request whose response never
      // arrived. The retry below drops the guard first.
      function retry(path) {
        pending.current.delete(path);
        lastRefreshAt.current.delete(path);
        load(path);
      }

      function loadMore(path) {
        var record = cache.entries.get(path);
        if (!record || record.loadingMore || !record.hasMore) return;
        // Offset is the number of RAW entries already fetched, not the number of
        // visible rows: hidden entries are filtered out of the list but still
        // occupy positions in the server-side listing.
        var offset = Number(record.raw);
        if (!Number.isFinite(offset)) offset = (record.entries || []).length;
        setCache(function (previous) {
          var next = new Map(previous.entries);
          var current = next.get(path);
          if (current) next.set(path, Object.assign({}, current, { loadingMore: true }));
          return { entries: next };
        });
        listRequest(path, offset).then(function (result) {
          setCache(function (previous) {
            var next = new Map(previous.entries);
            var current = next.get(path) || { entries: [] };
            next.set(path, Object.assign({}, current, {
              loadingMore: false,
              loaded: true,
              entries: current.entries.concat(applyEntries(result.entries || [])),
              raw: offset + (result.entries || []).length,
              total: Number(result.total) || current.total,
              hasMore: Boolean(result.hasMore),
            }));
            return { entries: next };
          });
        }).catch(function (error) {
          setCache(function (previous) {
            var next = new Map(previous.entries);
            var current = next.get(path);
            if (current) next.set(path, Object.assign({}, current, { loadingMore: false, moreError: error }));
            return { entries: next };
          });
        });
      }

      var rootRecord = cache.entries.get(rootPath);
      var rootSiblings = rootRecord && rootRecord.entries ? rootRecord.entries.map(function (item) {
        return { path: item.path, name: item.name, isDir: item.type === 'dir' };
      }) : [];
      return h('div', {
        className: 'rw-tree',
        role: 'tree',
        'aria-label': t('allFiles'),
        onKeyDown: function (event) { handleListKeys(event, event.currentTarget, '[role="treeitem"]'); },
        onDragOver: function (event) {
          if (!props.onDropOnPath) return;
          event.preventDefault();
          try { event.dataTransfer.dropEffect = 'copy'; } catch (error) { /* ignore */ }
        },
        onDrop: function (event) {
          if (props.onDropOnPath) props.onDropOnPath(rootPath, event);
        },
      }, h(TreeDirectory, {
        path: rootPath,
        name: props.rootName || t('allFiles'),
        depth: 0,
        source: props.source || { kind: props.kind },
        t: t,
        locale: locale,
        expanded: expanded,
        toggle: toggle,
        state: { entries: cache.entries },
        load: load,
        retry: retry,
        loadMore: loadMore,
        onSelect: props.onSelect,
        onPin: props.onPin,
        onSelectPath: props.onSelectPath,
        onContextMenu: props.onContextMenu,
        onDragStart: props.onDragStartRow
          ? function (event, info) { props.onDragStartRow(props.kind, event, info); }
          : null,
        onDropOnPath: props.onDropOnPath
          ? function (path, event) { props.onDropOnPath(props.kind, path, event); }
          : null,
        selectedPath: props.selectedPath || '',
        selectedSet: props.selectedPaths && props.selectedPaths.length > 0 ? new Set(props.selectedPaths) : null,
        siblings: rootSiblings,
        statSide: props.kind || 'remote',
      }));
    }

    function TreeSection(props) {
      return h('div', { className: 'rw-tree-section' + (props.bottom ? ' is-bottom' : '') },
        h('div', { className: 'rw-tree-section-head' },
          props.icon ? h('span', { style: { display: 'inline-flex' } }, props.icon) : null,
          h('span', null, props.title),
          props.extra ? h('span', { className: 'rw-change-meta', style: { marginLeft: 'auto' } }, props.extra) : null),
        h('div', { className: 'rw-tree-section-body' }, props.children));
    }

    function PopoverItem(props) {
      return h('button', {
        type: 'button',
        className: 'rw-popover-item' + (props.on ? ' is-on' : ''),
        disabled: props.disabled ? true : undefined,
        onClick: function () { if (props.onClick) props.onClick(); },
      },
        h('span', null, props.label),
        props.on ? h('span', { style: { display: 'inline-flex' } }, IconCheck(12)) : null);
    }

    function openPluginSettings(ctx) {
      var sidebar = sidebarService(ctx);
      if (!sidebar || typeof sidebar.openTab !== 'function') return;
      sidebar.openTab({
        type: SETTINGS_TAB_TYPE,
        id: SETTINGS_TAB_TYPE,
        title: makeT(readLocale(ctx))('settingsTabTitle'),
        path: '/',
        meta: {},
      });
    }

    function PluginSettingsTab(props) {
      return h('div', { className: 'rw-settings-tab' }, h(ConnectionsPage, { ctx: props.ctx }));
    }

    function LinkedDirectoryToolbar(props) {
      var t = props.t;
      var menuState = useState(null);
      var menu = menuState[0];
      var setMenu = menuState[1];
      var widthState = useState(9999);
      var width = widthState[0];
      var setWidth = widthState[1];
      var modeLabel = props.mode === 'changed' ? t('modeChanged') : props.mode === 'changes' ? t('modeChanges') : t('modeAllFiles');
      var openMode = props.openMode || 'editor';
      var compact = width < 360;
      var sortIcon = props.sortMode === 'mtime' ? IconSortTime : IconSortName;
      var sortLabel = props.sortMode === 'mtime' ? t('sortMtime') : t('sortName');

      function close() { setMenu(null); }
      function toggle(name) { setMenu(menu === name ? null : name); }

      var toolbarRef = useRef(null);
      useEffect(function () {
        var node = toolbarRef.current;
        if (!node || typeof node.querySelectorAll !== 'function') return;
        var buttons = node.querySelectorAll('button.rw-icon-btn');
        for (var index = 0; index < buttons.length; index += 1) {
          if (buttons[index].getAttribute('aria-label')) continue;
          buttons[index].setAttribute('aria-label', buttons[index].getAttribute('title') || '');
        }
      });
      useEffect(function () {
        var node = toolbarRef.current;
        if (!node) return;
        function apply() { setWidth(node.clientWidth || 9999); }
        apply();
        if (typeof ResizeObserver === 'function') {
          var observer = new ResizeObserver(apply);
          observer.observe(node);
          return function () { observer.disconnect(); };
        }
        window.addEventListener('resize', apply);
        return function () { window.removeEventListener('resize', apply); };
      }, []);

      function iconButton(key, title, icon, options) {
        var opts = options || {};
        return h('button', {
          key: key,
          type: 'button',
          className: 'rw-icon-btn' + (opts.on ? ' is-on' : ''),
          title: title,
          disabled: opts.disabled ? true : undefined,
          onClick: opts.onClick,
        }, icon(14));
      }

      function item(key, label, on, run, disabled) {
        return h(PopoverItem, { key: key, label: label, on: on, disabled: disabled ? true : undefined, onClick: run });
      }

      function sep(key) {
        return h('span', { key: key, className: 'rw-toolbar-sep', 'aria-hidden': 'true' });
      }

      function pick(list, current, run) {
        return list.map(function (entry) {
          return item(entry[0], entry[1], current === entry[0], function () { close(); run(entry[0]); });
        });
      }

      var recentItems = props.recent || [];
      var sortMenu = h('div', { key: 'sort', className: 'rw-menu-wrap' },
        iconButton('sort-btn', t('sortTitle') + ' · ' + sortLabel, sortIcon, { on: props.sortMode === 'mtime', onClick: function () { toggle('sort'); } }),
        menu === 'sort' && props.onToggleSort
          ? h(React.Fragment, null,
            h('div', { className: 'rw-menu-backdrop', onClick: close }),
            h('div', { className: 'rw-popover' },
              h('div', { className: 'rw-popover-label' }, t('sortTitle')),
              pick([['name', t('sortName')], ['mtime', t('sortMtime')]], props.sortMode || 'name', function (value) {
                if (value !== (props.sortMode || 'name')) props.onToggleSort();
              })))
          : null);

      var wide = [
        sep('s1'),
        h('div', { key: 'view', className: 'rw-menu-wrap' },
          iconButton('view-btn', t('switchTree') + ' · ' + modeLabel, IconTree, { on: props.mode !== 'files', onClick: function () { toggle('tree'); } }),
          menu === 'tree'
            ? h(React.Fragment, null,
              h('div', { className: 'rw-menu-backdrop', onClick: close }),
              h('div', { className: 'rw-popover' },
                h('div', { className: 'rw-popover-label' }, t('switchTree')),
                pick([['files', t('modeAllFiles')], ['changed', t('modeChanged')], ['changes', t('modeChanges')]], props.mode, props.onMode)))
            : null),
        h('div', { key: 'recent', className: 'rw-menu-wrap' },
          iconButton('recent-btn', t('recentTitle'), IconClock, { onClick: function () { toggle('recent'); } }),
          menu === 'recent'
            ? h(React.Fragment, null,
              h('div', { className: 'rw-menu-backdrop', onClick: close }),
              h('div', { className: 'rw-popover', style: { minWidth: '220px' } },
                h('div', { className: 'rw-popover-label' }, t('recentTitle')),
                recentItems.length > 0
                  ? recentItems.map(function (entry) {
                    return h('div', { key: entry.side + ':' + entry.path, className: 'rw-popover-row' },
                      h(PopoverItem, {
                        label: (entry.side === 'local' ? t('localTree') + ' · ' : '') + entry.name,
                        onClick: function () { close(); if (props.onOpenRecent) props.onOpenRecent(entry); },
                      }),
                      h('button', {
                        type: 'button',
                        className: 'rw-popover-locate',
                        title: t('locateInTree'),
                        onClick: function () { close(); if (props.onLocateRecent) props.onLocateRecent(entry); },
                      }, IconTree(12)));
                  })
                  : h('div', { className: 'rw-popover-empty' }, t('recentEmpty')),
                recentItems.length > 0
                  ? h('button', {
                    type: 'button',
                    className: 'rw-popover-clear',
                    onClick: function () { close(); clearRecentFiles(); },
                  }, t('recentClear'))
                  : null))
            : null),
        iconButton('search-btn', t('searchInFiles'), IconSearch, { on: props.searchOpen, onClick: props.onToggleSearch }),
        h('div', { key: 'open', className: 'rw-menu-wrap' },
          iconButton('open-btn', t('openOptions'), IconOpenApp, { onClick: function () { toggle('open'); } }),
          menu === 'open'
            ? h(React.Fragment, null,
              h('div', { className: 'rw-menu-backdrop', onClick: close }),
              h('div', { className: 'rw-popover' },
                h('div', { className: 'rw-popover-label' }, t('openWithTitle')),
                pick([['editor', t('openWithEditor')], ['system', t('openWithSystem')], ['copy', t('openWithCopy')]], openMode, props.onOpenMode)))
            : null),
        sep('s2'),
        iconButton('terminal-remote', t('terminalRemote'), IconTerminal, { onClick: function () { props.onOpenTerminal('remote'); } }),
        iconButton('terminal-local', t('terminalLocal'), IconTerminal, {
          disabled: !props.localEnabled,
          onClick: function () { if (props.localEnabled) props.onOpenTerminal('local'); },
        }),
        iconButton('panel-btn', t('toggleDirectory'), IconPanelRight, { on: props.directoryOpen, onClick: props.onToggleDirectory }),
        sep('s3'),
        sortMenu,
        iconButton('hidden-btn', props.showHidden ? t('hideHidden') : t('showHidden'), props.showHidden ? IconEye : IconEyeOff, { on: props.showHidden, onClick: props.onToggleHidden }),
        sep('s4'),
        iconButton('transfer-btn', props.transferTitle || t('transferSelected'), IconDownload, { disabled: !props.transferEnabled, onClick: props.transferSelected }),
        iconButton('sync-btn', props.syncTitle || t('syncTitle'), IconSync, { on: props.syncBusy, disabled: !props.syncEnabled, onClick: props.onSync }),
        iconButton('history-btn', props.historyTitle || t('historyTitle'), IconHistory, { onClick: props.onHistory }),
        iconButton('refresh-btn', t('refreshTree'), IconRefresh, { onClick: props.onRefresh }),
      ];

      var more = h('div', { key: 'more', className: 'rw-menu-wrap' },
        iconButton('more-btn', t('more'), IconMore, { on: menu === 'more', onClick: function () { toggle('more'); } }),
        menu === 'more'
          ? h(React.Fragment, null,
            h('div', { className: 'rw-menu-backdrop', onClick: close }),
            h('div', { className: 'rw-popover', style: { minWidth: '210px' } },
              h('div', { className: 'rw-popover-label' }, t('switchTree')),
              pick([['files', t('modeAllFiles')], ['changed', t('modeChanged')], ['changes', t('modeChanges')]], props.mode, props.onMode),
              props.onToggleSort
                ? h('div', null,
                  h('div', { className: 'rw-popover-label' }, t('sortTitle')),
                  pick([['name', t('sortName')], ['mtime', t('sortMtime')]], props.sortMode || 'name', function (value) {
                    if (value !== (props.sortMode || 'name')) props.onToggleSort();
                  }))
                : null,
              h('div', { className: 'rw-popover-label' }, t('openWithTitle')),
              pick([['editor', t('openWithEditor')], ['system', t('openWithSystem')], ['copy', t('openWithCopy')]], openMode, props.onOpenMode),
              h('div', { className: 'rw-popover-label' }, t('recentTitle')),
              recentItems.length > 0
                ? recentItems.slice(0, 5).map(function (entry) {
                  return item(entry.side + ':' + entry.path, (entry.side === 'local' ? t('localTree') + ' · ' : '') + entry.name, false, function () {
                    close();
                    if (props.onOpenRecent) props.onOpenRecent(entry);
                  });
                })
                : h('div', { className: 'rw-popover-empty' }, t('recentEmpty')),
              h('div', { className: 'rw-popover-label' }, t('more')),
              item('more-search', t('searchInFiles'), Boolean(props.searchOpen), function () { close(); if (props.onToggleSearch) props.onToggleSearch(); }),
              item('more-locate', props.locateTitle || t('locateArtifact'), false, function () { close(); if (props.onLocate) props.onLocate(); }),
              item('more-settings', t('settingsTabTitle'), false, function () { close(); if (props.onSettings) props.onSettings(); }),
              item('more-terminal', t('terminalRemote'), false, function () { close(); props.onOpenTerminal('remote'); }),
              item('more-terminal-local', t('terminalLocal'), false, function () { close(); props.onOpenTerminal('local'); }, !props.localEnabled),
              item('more-panel', t('toggleDirectory'), Boolean(props.directoryOpen), function () { close(); if (props.onToggleDirectory) props.onToggleDirectory(); }),
              item('more-hidden', props.showHidden ? t('hideHidden') : t('showHidden'), Boolean(props.showHidden), function () { close(); if (props.onToggleHidden) props.onToggleHidden(); }),
              item('more-transfer', props.transferTitle || t('transferSelected'), false, function () { close(); props.transferSelected(); }, !props.transferEnabled),
              item('more-sync', props.syncTitle || t('syncTitle'), Boolean(props.syncBusy), function () { close(); props.onSync(); }, !props.syncEnabled),
              item('more-history', props.historyTitle || t('historyTitle'), false, function () { close(); props.onHistory(); }),
              item('more-refresh', t('refreshTree'), false, function () { close(); props.onRefresh(); })))
          : null);

      return h('div', { className: 'rw-linked-toolbar', ref: toolbarRef },
        h('span', { className: 'rw-toolbar-title', title: props.title || t('tabTitle') }, props.title || t('tabTitle')),
        h('div', { className: 'rw-actions', style: { marginLeft: 'auto', gap: 2, flexWrap: 'nowrap' } },
          iconButton('locate-btn', props.locateTitle || t('locateArtifact'), IconLocate, { onClick: function () { if (props.onLocate) props.onLocate(); } }),
          iconButton('settings-btn', t('settingsTabTitle'), IconSettingsNav, { onClick: function () { if (props.onSettings) props.onSettings(); } }),
          compact ? more : wide));
    }

    function SearchResults(props) {
      var t = props.t;
      var locale = props.locale;
      var state = props.state;
      var contentMode = props.mode === 'content';
      var resultsRef = useRef(null);
      var sideFilterState = useState('all');
      var sideFilter = sideFilterState[0];
      var setSideFilter = sideFilterState[1];
      var expandedState = useState({});
      var expanded = expandedState[0];
      var setExpanded = expandedState[1];
      var groups = [
        { side: 'remote', label: t('remoteTree'), entries: state.remote || [] },
        { side: 'local', label: t('localTree'), entries: props.hasLocal ? state.local || [] : [] },
      ];
      if (!props.showHidden) {
        groups = groups.map(function (group) {
          return {
            side: group.side,
            label: group.label,
            entries: group.entries.filter(function (entry) {
              var relative = String(entry.relative || entry.path || '');
              return relative.split(/[\\/]/).every(function (segment) { return segment === '' || segment.charAt(0) !== '.'; });
            }),
          };
        });
      }
      var total = groups.reduce(function (sum, group) { return sum + group.entries.length; }, 0);
      if (sideFilter !== 'all') {
        groups = groups.filter(function (group) { return group.side === sideFilter; });
      }
      var shownTotal = groups.reduce(function (sum, group) { return sum + group.entries.length; }, 0);
      // The Host reports *why* it stopped, because "too many results" and "the
      // search timed out" need different advice from the user.
      var reasonKey = state.truncatedReason === 'files' ? 'searchTruncatedFiles'
        : state.truncatedReason === 'bytes' ? 'searchTruncatedBytes'
          : state.truncatedReason === 'deadline' ? 'searchTruncatedDeadline'
            : 'searchTruncated';
      function toggleFile(fileKey) {
        setExpanded(function (previous) {
          var next = Object.assign({}, previous);
          if (next[fileKey]) delete next[fileKey]; else next[fileKey] = true;
          return next;
        });
      }
      function renderRow(group, entry) {
        var line = Number(entry.line) || 0;
        return h('button', {
          key: group.side + ':' + entry.path + ':' + line,
          type: 'button',
          className: 'rw-result-row' + (contentMode ? ' is-content' : ''),
          title: line > 0 ? entry.path + ':' + line : entry.path,
          onClick: function () { props.onOpen(group.side, entry.path, entry); },
        },
          contentMode
            ? h('span', { className: 'rw-result-head' },
              h(FileGlyph, { name: entry.relative || entry.path, size: 13 }),
              h('span', { className: 'rw-change-path' }, entry.relative || entry.path),
              line > 0 ? h('span', { className: 'rw-result-line' }, ':' + line) : null,
              h('span', { className: 'rw-change-meta' }, group.side === 'remote' ? t('sideRemote') : t('sideLocal')))
            : [
              h(FileGlyph, { name: entry.relative || entry.path, size: 13 }),
              h('span', { className: 'rw-change-path' }, entry.relative || entry.path),
              h('span', { className: 'rw-change-meta' }, group.side === 'remote' ? t('sideRemote') : t('sideLocal')),
            ],
          contentMode && entry.preview ? h('span', { className: 'rw-result-preview' }, entry.preview) : null);
      }
      function renderGroup(group) {
        if (group.entries.length === 0) return null;
        var rows;
        if (contentMode) {
          var files = [];
          var byFile = {};
          group.entries.forEach(function (entry) {
            var filePath = String(entry.path || entry.relative || '');
            if (!byFile[filePath]) {
              byFile[filePath] = { key: filePath, name: String(entry.relative || entry.path || ''), entries: [] };
              files.push(byFile[filePath]);
            }
            byFile[filePath].entries.push(entry);
          });
          rows = files.map(function (file) {
            var fileKey = group.side + ':' + file.key;
            var open = Boolean(expanded[fileKey]);
            return h('div', { key: 'file:' + fileKey, className: 'rw-result-file-group' },
              h('button', {
                type: 'button',
                className: 'rw-result-file',
                'aria-expanded': open,
                title: file.name,
                onClick: function () { toggleFile(fileKey); },
              },
                h('span', { className: 'rw-chevron' + (open ? ' is-open' : '') }, IconChevron(11)),
                h(FileGlyph, { name: file.name, size: 13 }),
                h('span', { className: 'rw-change-path' }, file.name),
                h('span', { className: 'rw-change-meta' }, t('searchFileHits', { count: String(file.entries.length) }))),
              open
                ? h('div', { className: 'rw-result-file-rows' }, file.entries.map(function (entry) { return renderRow(group, entry); }))
                : null);
          });
        } else {
          rows = group.entries.map(function (entry) { return renderRow(group, entry); });
        }
        return h('div', { key: group.side, className: 'rw-change-group' },
          h('div', { className: 'rw-change-group-title' }, group.label, h('span', { className: 'rw-change-meta' }, String(group.entries.length))),
          rows);
      }
      return h('div', {
        className: 'rw-search-results',
        ref: resultsRef,
        onKeyDown: function (event) { handleListKeys(event, resultsRef.current, '.rw-result-row'); },
      },
        props.hasLocal
          ? h('div', { className: 'rw-chips', role: 'group', 'aria-label': t('searchFilterLabel') },
            [['all', t('searchFilterAll')], ['remote', t('sideRemote')], ['local', t('sideLocal')]].map(function (option) {
              return h('button', {
                key: option[0],
                type: 'button',
                className: 'rw-chip-btn' + (sideFilter === option[0] ? ' is-on' : ''),
                'aria-pressed': sideFilter === option[0],
                onClick: function () { setSideFilter(option[0]); },
              }, option[1]);
            }))
          : null,
        state.error ? h(Banner, { kind: 'error' }, state.error) : null,
        state.loading ? h('div', { className: 'rw-hint-row' }, Spinner(12), t('loading')) : null,
        !state.loading && total === 0 ? h('div', { className: 'rw-hint-row' }, t('searchEmpty')) : null,
        !state.loading && total > 0 && shownTotal === 0 ? h('div', { className: 'rw-hint-row' }, t('searchEmpty')) : null,
        !state.loading && state.truncated ? h('div', { className: 'rw-hint-row' }, t(reasonKey)) : null,
        !state.loading && Number(state.outsideDropped) > 0
          ? h('div', { className: 'rw-hint-row' }, t('searchOutsideDropped', { count: String(state.outsideDropped) }))
          : null,
        groups.map(renderGroup));
    }

    function GitChangesView(props) {
      var t = props.t;
      var locale = props.locale;
      var state = props.git || { loading: true, remote: null, local: null, error: null };
      var selected = props.selected;
      function sideData(side) {
        return side === 'remote' ? state.remote : state.local;
      }
      function renderRows(side) {
        var data = sideData(side);
        if (!data) return null;
        if (data.ok === false && data.error) return h('div', { className: 'rw-hint-row' }, data.error);
        if (data.repo === false) return h('div', { className: 'rw-hint-row' }, t('notGitRepo'));
        var changes = data.changes || [];
        if (changes.length === 0) return h('div', { className: 'rw-hint-row' }, t('noChanges'));
        return changes.map(function (change) {
          var meta = changeMeta(change);
          var label = locale === 'zh' ? meta.zh : meta.en;
          var disabled = change.status === 'deleted';
          return h('button', {
            key: side + ':' + (change.path || '') + ':' + (change.worktree || '') + ':' + (change.index || ''),
            type: 'button',
            className: 'rw-change-row' + (disabled ? ' is-disabled' : ''),
            title: change.path + ' · ' + label + (change.staged ? ' · staged' : ''),
            onClick: function () { if (!disabled) props.onOpen(side, change.absolutePath || change.path, change); },
          },
            h('span', { className: 'rw-st-badge rw-st-' + (change.status || 'modified') }, meta.code),
            h(FileGlyph, { name: change.path || '', size: 13 }),
            h('span', { className: 'rw-change-path' }, change.path || ''),
            h('span', { className: 'rw-change-meta' }, label));
        });
      }

      if (state.loading) return h('div', { className: 'rw-change-list' }, h('div', { className: 'rw-hint-row' }, Spinner(13), t('loading')));
      if (props.mode === 'changed') {
        return h('div', { className: 'rw-change-list' },
          h('div', { className: 'rw-change-group' },
            h('div', { className: 'rw-change-group-title' }, t('changesRemote'), h('span', { className: 'rw-change-meta' }, String((sideData('remote') && sideData('remote').changes ? sideData('remote').changes.length : 0)))),
            renderRows('remote')),
          selected && selected.kind === 'linked'
            ? h('div', { className: 'rw-change-group' },
              h('div', { className: 'rw-change-group-title' }, t('changesLocal'), h('span', { className: 'rw-change-meta' }, String((sideData('local') && sideData('local').changes ? sideData('local').changes.length : 0)))),
              renderRows('local'))
            : null);
      }

      var remoteChanges = (sideData('remote') && sideData('remote').changes) || [];
      var localChanges = (sideData('local') && sideData('local').changes) || [];
      var rows = [];
      remoteChanges.forEach(function (change) { rows.push({ side: 'remote', change: change }); });
      localChanges.forEach(function (change) { rows.push({ side: 'local', change: change }); });
      if (rows.length === 0) {
        return h('div', { className: 'rw-change-list' }, h('div', { className: 'rw-hint-row' }, t('noChanges')));
      }
      return h('div', { className: 'rw-change-list' },
        rows.map(function (row) {
          var meta = changeMeta(row.change);
          var label = locale === 'zh' ? meta.zh : meta.en;
          var disabled = row.change.status === 'deleted';
          return h('button', {
            key: row.side + ':' + row.change.path + ':' + (row.change.index || '') + ':' + (row.change.worktree || ''),
            type: 'button',
            className: 'rw-change-row' + (disabled ? ' is-disabled' : ''),
            title: row.change.path + ' · ' + label,
            onClick: function () { if (!disabled) props.onOpen(row.side, row.change.absolutePath || row.change.path, row.change); },
          },
            h('span', { className: 'rw-st-badge rw-st-' + (row.change.status || 'modified') }, meta.code),
            h(FileGlyph, { name: row.change.path || '', size: 13 }),
            h('span', { className: 'rw-change-path' }, row.change.path || ''),
            h('span', { className: 'rw-change-meta' }, (row.side === 'remote' ? t('sideRemote') : t('sideLocal')) + ' · ' + label));
        }));
    }

    // ── context menu / dialogs / transfer queue ───────────────────────────

    function parentPathOf(filePath, side) {
      var text = String(filePath || '');
      var slash = Math.max(text.lastIndexOf('/'), text.lastIndexOf('\\'));
      if (slash < 0) return side === 'remote' ? '/' : text;
      if (slash === 0) return text.slice(0, 1);
      return text.slice(0, slash);
    }

    function joinChildPath(parent, name, side) {
      var text = String(parent || '');
      var sep = side === 'remote' ? '/' : (text.indexOf('\\') >= 0 ? '\\' : '/');
      if (text === '' || text === '/' || text.endsWith('/') || text.endsWith('\\')) return text + name;
      return text + sep + name;
    }

    function formatFileMode(mode) {
      if (typeof mode !== 'number') return '';
      return '0' + (mode & 0o777).toString(8).padStart(3, '0');
    }

    function ContextMenu(props) {
      var menu = props.menu;
      var items = props.items;
      // The old clamp guessed the height from the item count, so a long menu on a
      // short window ran past the bottom edge and lost its last entries. Measure
      // the real box instead: flip above the pointer when there is more room up
      // there, otherwise cap the height and scroll inside.
      var boxRef = useRef(null);
      var placedState = useState(null);
      var placed = placedState[0];
      var setPlaced = placedState[1];
      var style = placed
        ? { left: placed.left, top: placed.top, maxHeight: placed.maxHeight }
        : { left: Math.max(8, Math.min(menu.x, window.innerWidth - 260)), top: menu.y, visibility: 'hidden' };
      useEffect(function () {
        var node = boxRef.current;
        if (!node) return;
        var margin = 8;
        var width = node.offsetWidth;
        var height = node.offsetHeight;
        var vw = window.innerWidth;
        var vh = window.innerHeight;
        var left = Math.max(margin, Math.min(menu.x, vw - width - margin));
        var spaceBelow = vh - menu.y - margin;
        var spaceAbove = menu.y - margin;
        var top = menu.y;
        var maxHeight = height;
        if (height > spaceBelow) {
          if (spaceAbove > spaceBelow) {
            maxHeight = Math.min(height, spaceAbove);
            top = Math.max(margin, menu.y - maxHeight);
          } else {
            maxHeight = Math.max(160, spaceBelow);
            top = menu.y;
          }
        }
        setPlaced({ left: left, top: top, maxHeight: maxHeight });
      }, [menu.x, menu.y, items.length]);
      useEffect(function () {
        function onKey(event) { if (event.key === 'Escape') props.onClose(); }
        window.addEventListener('keydown', onKey);
        return function () { window.removeEventListener('keydown', onKey); };
      }, []);
      useEffect(function () {
        if (!placed) return;
        var node = boxRef.current;
        if (!node || typeof node.querySelector !== 'function') return;
        var first = node.querySelector('button:not(.is-disabled):not(:disabled)');
        if (first && typeof first.focus === 'function') first.focus();
      }, [placed]);
      function menuKeyDown(event) {
        var node = boxRef.current;
        if (!node || typeof node.querySelectorAll !== 'function') return;
        var buttons = Array.prototype.slice.call(node.querySelectorAll('button:not(.is-disabled):not(:disabled)'));
        if (buttons.length === 0) return;
        var index = buttons.indexOf(document.activeElement);
        var key = event.key;
        if (key === 'ArrowDown') { event.preventDefault(); buttons[(index + 1 + buttons.length) % buttons.length].focus(); }
        else if (key === 'ArrowUp') { event.preventDefault(); buttons[(index - 1 + buttons.length) % buttons.length].focus(); }
        else if (key === 'Home') { event.preventDefault(); buttons[0].focus(); }
        else if (key === 'End') { event.preventDefault(); buttons[buttons.length - 1].focus(); }
        else if (key === 'Tab') { event.preventDefault(); }
      }
      function renderItem(item, key) {
        if (item.separator) return h('div', { key: key, className: 'rw-ctx-sep' });
        if (item.sub) {
          return h('div', { key: key, className: 'rw-ctx-item has-sub' },
            h('span', null, item.label),
            h('span', { className: 'rw-ctx-arrow' }, IconChevron(10)),
            h('div', { className: 'rw-ctx-sub' }, item.sub.map(function (child, index) {
              return h('button', {
                key: key + ':' + index,
                type: 'button',
                role: 'menuitem',
                'aria-disabled': child.disabled ? 'true' : undefined,
                tabIndex: child.disabled ? -1 : undefined,
                className: 'rw-ctx-item' + (child.disabled ? ' is-disabled' : ''),
                onClick: function () { if (child.disabled) return; props.onClose(); child.onSelect(); },
              }, child.label);
            })));
        }
        return h('button', {
          key: key,
          type: 'button',
          role: 'menuitem',
          'aria-disabled': item.disabled ? 'true' : undefined,
          tabIndex: item.disabled ? -1 : undefined,
          className: 'rw-ctx-item' + (item.disabled ? ' is-disabled' : ''),
          onClick: function () { if (item.disabled) return; props.onClose(); item.onSelect(); },
        }, item.label);
      }
      return h('div', {
        className: 'rw-ctx-backdrop',
        onMouseDown: props.onClose,
        onContextMenu: function (event) { event.preventDefault(); props.onClose(); },
      }, h('div', {
        className: 'rw-ctx-menu',
        role: 'menu',
        ref: boxRef,
        style: style,
        onKeyDown: menuKeyDown,
        onMouseDown: function (event) { event.stopPropagation(); },
      }, items.map(renderItem)));
    }

    // ── first-run welcome card ──────────────────────────────────────────────

    // Shown once per browser profile: the flag lives in localStorage so the
    // dialog never reopens on refresh, and a fresh DSH install opens it again.
    var WELCOME_KEY = 'dsh-linked-workspace:welcome';
    // F6: the settings page can replay the card, so the flag is cleared and an
    // event wakes the overlay instead of the user hunting for local storage.
    var WELCOME_EVENT = 'dsh-linked-workspace:welcome-open';
  var TOAST_EVENT = 'dsh-linked-workspace:toast';

  // A one-line message for things that happen outside any panel (a chat link
  // with every file slot taken, for instance).
  function notifyToast(key, vars) {
    try {
      window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: { key: key, vars: vars || {} } }));
    } catch (error) {
      /* no window (tests) */
    }
  }
var SHOW_HIDDEN_KEY = 'dsh-linked-workspace:show-hidden';

function readShowHidden() {
  try {
    var stored = window.localStorage.getItem(SHOW_HIDDEN_KEY);
    if (stored === '0') return false;
    if (stored === '1') return true;
  } catch (error) {
    /* private mode: fall through to the default */
  }
  return true;
}

function rememberShowHidden(value) {
  try {
    window.localStorage.setItem(SHOW_HIDDEN_KEY, value ? '1' : '0');
  } catch (error) {
    /* ignore quota / private mode */
  }
}
var TREE_SORT_KEY = 'dsh-linked-workspace:tree-sort';

function readTreeSort() {
  try {
    if (window.localStorage.getItem(TREE_SORT_KEY) === 'mtime') return 'mtime';
  } catch (error) {
    /* private mode: fall through to the default */
  }
  return 'name';
}

function rememberTreeSort(value) {
  try {
    window.localStorage.setItem(TREE_SORT_KEY, value === 'mtime' ? 'mtime' : 'name');
  } catch (error) {
    /* ignore quota / private mode */
  }
}

    function welcomeSeen() {
      try {
        if (typeof window === 'undefined' || !window.localStorage) return true;
        return window.localStorage.getItem(WELCOME_KEY) === '1';
      } catch (error) {
        return true;
      }
    }

    function welcomeRemember() {
      try {
        if (typeof window !== 'undefined' && window.localStorage) window.localStorage.setItem(WELCOME_KEY, '1');
      } catch (error) { /* storage unavailable: the card simply shows again */ }
    }

    // F4: keep the last few content searches so the bar is not blank every time.
    var SEARCH_HISTORY_KEY = 'dsh-linked-workspace:search-history';
    var SEARCH_HISTORY_MAX = 8;

    function readSearchHistory() {
      try {
        if (typeof window === 'undefined' || !window.localStorage) return [];
        var raw = window.localStorage.getItem(SEARCH_HISTORY_KEY);
        if (!raw) return [];
        var list = JSON.parse(raw);
        if (!Array.isArray(list)) return [];
        return list.filter(function (item) { return typeof item === 'string' && item !== ''; }).slice(0, SEARCH_HISTORY_MAX);
      } catch (error) {
        return [];
      }
    }

    function rememberSearch(term) {
      var text = String(term || '').trim();
      if (text === '') return readSearchHistory();
      var list = readSearchHistory().filter(function (item) { return item !== text; });
      list.unshift(text);
      list = list.slice(0, SEARCH_HISTORY_MAX);
      try {
        if (typeof window !== 'undefined' && window.localStorage) window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(list));
      } catch (error) { /* storage unavailable: history stays in memory */ }
      return list;
    }

    function WelcomeRow(props) {
      return h('div', { className: 'rw-welcome-row' },
        h('div', { className: 'rw-welcome-row-main' }, props.main),
        h('div', { className: 'rw-welcome-row-where' }, props.where));
    }

    function ToastHost(props) {
    var locale = useLocale(props.ctx);
    var t = useMemo(function () { return makeT(locale); }, [locale]);
    var stateRef = useState(null);
    var toast = stateRef[0];
    var setToast = stateRef[1];

    useEffect(function () {
      function onToast(event) {
        var detail = (event && event.detail) || {};
        if (!detail.key) return;
        setToast({ text: t(detail.key, detail.vars || {}), at: Date.now() });
      }
      window.addEventListener(TOAST_EVENT, onToast);
      return function () { window.removeEventListener(TOAST_EVENT, onToast); };
    }, [t]);

    useEffect(function () {
      if (!toast) return undefined;
      var timer = setTimeout(function () { setToast(null); }, 5000);
      return function () { clearTimeout(timer); };
    }, [toast && toast.at]);

    if (!toast) return null;
    return h('div', { className: 'rw-toast', role: 'status', 'aria-live': 'polite' }, toast.text);
  }

  function WelcomeCard(props) {
      var locale = useLocale(props.ctx);
      var t = useMemo(function () { return makeT(locale); }, [locale]);
      var state = useState(function () { return !welcomeSeen(); });
      var open = state[0];
      var setOpen = state[1];
      function close() { welcomeRemember(); setOpen(false); }
      useEffect(function () {
        function onReplay() { setOpen(true); }
        window.addEventListener(WELCOME_EVENT, onReplay);
        return function () { window.removeEventListener(WELCOME_EVENT, onReplay); };
      }, []);
      useEffect(function () {
        if (!open) return undefined;
        function onKey(event) {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          welcomeRemember();
          setOpen(false);
        }
        window.addEventListener('keydown', onKey, true);
        return function () { window.removeEventListener('keydown', onKey, true); };
      }, [open]);
      if (!open) return null;
      var rows = [
        { main: t('welcomeCreate'), where: t('welcomeCreateWhere') },
        { main: t('welcomeBrowse'), where: t('welcomeBrowseWhere') },
        { main: t('welcomeTools'), where: t('welcomeToolsWhere') },
        { main: t('welcomePassword'), where: t('welcomePasswordWhere') },
      ];
      return h(PortalBackdrop, {
        className: 'rw-welcome-backdrop',
        onMouseDown: function (event) { if (event.target === event.currentTarget) close(); },
      }, h('div', {
        className: 'rw-welcome',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': t('welcomeTitle'),
      },
        h('button', {
          type: 'button',
          className: 'rw-welcome-x',
          'aria-label': t('close'),
          onClick: close,
        }, IconClose(14)),
        h('div', { className: 'rw-welcome-eyebrow' }, h('span', { className: 'rw-welcome-dot' }), t('welcomeEyebrow')),
        h('div', { className: 'rw-welcome-title' }, t('welcomeTitle')),
        h('div', { className: 'rw-welcome-lead' }, t('welcomeLead')),
        h('div', { className: 'rw-welcome-rows' }, rows.map(function (row, index) {
          return h(WelcomeRow, { key: String(index), main: row.main, where: row.where });
        })),
        h('div', { className: 'rw-welcome-foot' },
          h('a', {
            className: 'rw-btn rw-btn-primary',
            href: 'https://github.com/jiahui-huang1/dsh-linked-workspace',
            target: '_blank',
            rel: 'noreferrer',
          }, t('welcomeStar')),
          h('button', { type: 'button', className: 'rw-btn', onClick: close }, t('welcomeDone')))));
    }

    /**
     * Host for every overlay this plugin draws.
     *
     * DSH renders plugin slots inside its own layout tree, and the session column
     * (composer included) paints above neighbouring columns. A `position: fixed`
     * overlay that stays in the slot subtree is therefore still trapped by the
     * stacking context of its ancestor chain: raising z-index only wins against
     * some panes, never against a later top-layer or a higher ancestor context.
     *
     * So the overlay is portalled into a native <dialog> opened with showModal(),
     * which lives in the browser's top layer and paints above every column and
     * every future overlay regardless of z-index. When react-dom is missing (or the
     * browser has no <dialog>), it falls back to the in-place node, which still
     * works as before.
     */
    function PortalBackdrop(props) {
      var hostState = useState(null);
      var host = hostState[0];
      var setHost = hostState[1];
      var hostRef = useRef(null);
      var canPortal = Boolean(
        reactDom
        && typeof reactDom.createPortal === 'function'
        && typeof document !== 'undefined'
        && typeof document.createElement === 'function',
      );

      useEffect(function () {
        if (!canPortal) return undefined;
        var element = document.createElement('dialog');
        element.className = 'rw-top-layer';
        element.setAttribute('data-lw-top-layer', '1');
        // Esc has to leave through React: the overlay owns its own cleanup, so if
        // the browser closed the <dialog> on its own the component would keep
        // rendering into a closed host. Every close path is funnelled to
        // props.onEscape instead.
        var onCancel = function (event) {
          if (event && typeof event.preventDefault === 'function') event.preventDefault();
          if (props.onEscape) props.onEscape();
        };
        var onNativeClose = function () {
          if (props.onEscape) props.onEscape();
        };
        element.addEventListener('cancel', onCancel);
        element.addEventListener('close', onNativeClose);
        document.body.appendChild(element);
        try {
          if (typeof element.showModal === 'function') element.showModal();
          else element.setAttribute('open', '');
        } catch (error) {
          element.setAttribute('open', '');
        }
        hostRef.current = element;
        setHost(element);
        return function () {
          hostRef.current = null;
          element.removeEventListener('cancel', onCancel);
          element.removeEventListener('close', onNativeClose);
          try { if (typeof element.close === 'function') element.close(); } catch (error) { /* already closed */ }
          if (element.parentNode) element.parentNode.removeChild(element);
        };
      }, [canPortal]);

      var node = h('div', {
        className: props.className,
        role: props.role,
        onMouseDown: props.onMouseDown,
      }, props.children);

      if (!canPortal) return node;
      if (!host) return null;
      return reactDom.createPortal(node, host);
    }

    function DialogShell(props) {
      var boxRef = useRef(null);
      var restoreRef = useRef(null);
      useEffect(function () {
        restoreRef.current = typeof document === 'undefined' ? null : document.activeElement;
        var box = boxRef.current;
        if (box) {
          var target = box.querySelector('input:not([disabled]), textarea:not([disabled]), select:not([disabled])')
            || box.querySelector('button:not([disabled])')
            || box;
          try { target.focus(); } catch (error) { /* focus is cosmetic */ }
        }
        return function () {
          var previous = restoreRef.current;
          if (previous && typeof previous.focus === 'function') {
            try { previous.focus(); } catch (error) { /* the row may be gone */ }
          }
        };
      }, []);
      useEffect(function () {
        function onKey(event) {
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            props.onClose();
            return;
          }
          if (event.key !== 'Tab') return;
          var box = boxRef.current;
          if (!box) return;
          var nodes = box.querySelectorAll('input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])');
          var focusable = [].slice.call(nodes).filter(function (node) { return node.offsetParent !== null; });
          if (focusable.length === 0) return;
          var first = focusable[0];
          var last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
        window.addEventListener('keydown', onKey, true);
        return function () { window.removeEventListener('keydown', onKey, true); };
      }, [props.onClose]);
      return h(PortalBackdrop, {
        className: 'rw-dialog-backdrop',
        onMouseDown: function (event) { if (event.target === event.currentTarget) props.onClose(); },
      }, h('div', {
        className: 'rw-dialog',
        ref: boxRef,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': typeof props.title === 'string' ? props.title : undefined,
        tabIndex: -1,
      },
        h('div', { className: 'rw-dialog-title' }, props.title),
        props.children));
    }

    function PromptDialog(props) {
      var state = useState(props.value || '');
      var value = state[0];
      var setValue = state[1];
      var statusState = useState({ busy: false, error: '' });
      var status = statusState[0];
      var setStatus = statusState[1];
      var pendingRef = useRef(false);
      var mountedRef = useRef(true);
      useEffect(function () {
        mountedRef.current = true;
        return function () { mountedRef.current = false; };
      }, []);
      function close() { if (!pendingRef.current) props.onClose(); }
      function submit() {
        if (value.trim() === '' || pendingRef.current) return;
        pendingRef.current = true;
        setStatus({ busy: true, error: '' });
        Promise.resolve().then(function () { return props.onSubmit(value.trim()); }).then(function () {
          pendingRef.current = false;
          if (mountedRef.current) setStatus({ busy: false, error: '' });
        }).catch(function (error) {
          pendingRef.current = false;
          if (mountedRef.current) setStatus({ busy: false, error: messageOf(error, props.t, props.locale) });
        });
      }
      return h(DialogShell, { title: props.title, onClose: close },
        h('label', { className: 'rw-dialog-label' }, props.label),
        h('input', {
          className: 'rw-dialog-input',
          value: value,
          disabled: status.busy,
          autoFocus: true,
          spellCheck: false,
          onChange: function (event) { setValue(event.currentTarget.value); },
          onKeyDown: function (event) {
            if (event.key === 'Enter' && (!event.nativeEvent || !event.nativeEvent.isComposing)) { event.preventDefault(); submit(); }
            else if (event.key === 'Escape') close();
          },
        }),
        status.error ? h(Banner, { kind: 'error' }, status.error) : null,
        h('div', { className: 'rw-dialog-actions' },
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm', disabled: status.busy, onClick: close }, props.t('cancel')),
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-primary', disabled: status.busy || value.trim() === '', onClick: submit }, props.t(status.busy ? 'loading' : 'confirm'))));
    }

    function ConfirmDialog(props) {
      return h(DialogShell, { title: props.title, onClose: props.onClose },
        h('div', { className: 'rw-dialog-message' }, props.message),
        h('div', { className: 'rw-dialog-actions' },
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: props.onClose }, props.t('cancel')),
          props.secondaryLabel
            ? h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-primary', onClick: props.onSecondary }, props.secondaryLabel)
            : null,
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-danger', onClick: props.onConfirm }, props.confirmLabel)));
    }

    // F2: renaming a dozen files one by one is the slowest thing left in the
    // tree, so a multi-selection gets a single batch dialog with a live preview.
    function BatchRenameDialog(props) {
      var t = props.t;
      var entries = props.entries || [];
      var modeState = useState('pattern');
      var mode = modeState[0];
      var setMode = modeState[1];
      var prefixState = useState('');
      var prefix = prefixState[0];
      var setPrefix = prefixState[1];
      var startState = useState('1');
      var start = startState[0];
      var setStart = startState[1];
      var padState = useState('2');
      var pad = padState[0];
      var setPad = padState[1];
      var findState = useState('');
      var find = findState[0];
      var setFind = findState[1];
      var replaceState = useState('');
      var replaceWith = replaceState[0];
      var setReplaceWith = replaceState[1];
      var busyState = useState(false);
      var busy = busyState[0];
      var setBusy = busyState[1];

      function splitName(name) {
        var dot = String(name).lastIndexOf('.');
        if (dot <= 0) return { base: String(name), ext: '' };
        return { base: String(name).slice(0, dot), ext: String(name).slice(dot) };
      }

      var pairs = entries.map(function (entry, index) {
        var parts = splitName(entry.name);
        var next = '';
        if (mode === 'pattern') {
          var number = String(Number(start || 0) + index).padStart(Math.max(1, Number(pad) || 1), '0');
          next = prefix + number + (entry.isDir ? '' : parts.ext);
        } else {
          next = find === '' ? entry.name : String(entry.name).split(find).join(replaceWith);
        }
        return { entry: entry, from: entry.name, to: next };
      });
      var seen = {};
      var conflict = false;
      var invalid = false;
      pairs.forEach(function (pair) {
        if (pair.to === '') invalid = true;
        if (seen[pair.to]) conflict = true;
        seen[pair.to] = true;
        if (pair.to !== pair.from && pairs.some(function (other) { return other.entry.name === pair.to; })) conflict = true;
      });
      var changed = pairs.filter(function (pair) { return pair.to !== pair.from; }).length;

      function apply() {
        if (busy || invalid || conflict || changed === 0) return;
        setBusy(true);
        props.onApply(pairs.filter(function (pair) { return pair.to !== pair.from; })).then(function () {
          setBusy(false);
          props.onClose();
        }).catch(function () { setBusy(false); });
      }

      return h(DialogShell, { title: t('renameManyTitle', { count: entries.length }), onClose: props.onClose },
        h('div', { className: 'rw-inline', style: { gap: 6, marginBottom: 10 } },
          h('button', {
            type: 'button',
            className: 'rw-chip-btn' + (mode === 'pattern' ? ' is-on' : ''),
            'aria-pressed': mode === 'pattern',
            onClick: function () { setMode('pattern'); },
          }, t('renameManyPattern')),
          h('button', {
            type: 'button',
            className: 'rw-chip-btn' + (mode === 'replace' ? ' is-on' : ''),
            'aria-pressed': mode === 'replace',
            onClick: function () { setMode('replace'); },
          }, t('renameManyReplace'))),
        mode === 'pattern'
          ? h('div', { className: 'rw-inline', style: { gap: 6, marginBottom: 10 } },
            h('input', {
              className: 'rw-input', style: { flex: '2 1 0', minWidth: 0 }, value: prefix,
              placeholder: t('renameManyPrefix'), 'aria-label': t('renameManyPrefix'),
              onChange: function (event) { var value = event.currentTarget.value; setPrefix(value); },
            }),
            h('input', {
              className: 'rw-input rw-input-mono', style: { flex: '1 1 0', minWidth: 0 }, value: start,
              placeholder: t('renameManyStart'), 'aria-label': t('renameManyStart'),
              onChange: function (event) { var value = event.currentTarget.value; setStart(value.replace(/[^0-9]/g, '')); },
            }),
            h('input', {
              className: 'rw-input rw-input-mono', style: { flex: '1 1 0', minWidth: 0 }, value: pad,
              placeholder: t('renameManyPad'), 'aria-label': t('renameManyPad'),
              onChange: function (event) { var value = event.currentTarget.value; setPad(value.replace(/[^0-9]/g, '')); },
            }))
          : h('div', { className: 'rw-inline', style: { gap: 6, marginBottom: 10 } },
            h('input', {
              className: 'rw-input', style: { flex: '1 1 0', minWidth: 0 }, value: find,
              placeholder: t('renameManyFind'), 'aria-label': t('renameManyFind'),
              onChange: function (event) { var value = event.currentTarget.value; setFind(value); },
            }),
            h('input', {
              className: 'rw-input', style: { flex: '1 1 0', minWidth: 0 }, value: replaceWith,
              placeholder: t('renameManyReplaceWith'), 'aria-label': t('renameManyReplaceWith'),
              onChange: function (event) { var value = event.currentTarget.value; setReplaceWith(value); },
            })),
        h('div', { className: 'rw-rename-preview' }, pairs.slice(0, 50).map(function (pair) {
          return h('div', { key: pair.entry.path, className: 'rw-rename-row' + (pair.to === '' || seen[pair.to] > 1 ? ' is-bad' : '') },
            h('span', { className: 'rw-rename-from', title: pair.entry.path }, pair.from),
            h('span', { className: 'rw-rename-arrow' }, '→'),
            h('span', { className: 'rw-rename-to' }, pair.to === '' ? t('renameManyEmpty') : pair.to));
        })),
        conflict ? h('div', { className: 'rw-dialog-message rw-dialog-error' }, t('renameManyConflict')) : null,
        h('div', { className: 'rw-dialog-actions' },
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: props.onClose }, t('cancel')),
          h('button', {
            type: 'button',
            className: 'rw-btn rw-btn-sm rw-btn-primary',
            disabled: busy || invalid || conflict || changed === 0,
            onClick: apply,
          }, t(busy ? 'loading' : 'renameManyApply', { count: changed }))));
    }

    function PropertiesDialog(props) {
      return h(DialogShell, { title: props.title, onClose: props.onClose },
        h('div', { className: 'rw-props' }, props.rows.map(function (row) {
          return h(React.Fragment, { key: row.key },
            h('div', { className: 'rw-props-key' }, row.label),
            h('div', { className: 'rw-props-value', title: String(row.value) }, String(row.value)));
        })),
        h('div', { className: 'rw-dialog-actions' },
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: props.onClose }, props.t('close'))));
    }

    function joinRelativePath(parent, relative, side) {
      var sep = side === 'remote' ? '/' : (String(parent || '').indexOf('\\') >= 0 ? '\\' : '/');
      var base = String(parent || '').replace(/[\\/]+$/, '');
      var tail = String(relative || '').split('/').filter(function (part) { return part !== ''; }).join(sep);
      if (base === '') return sep + tail;
      if (base === '/') return '/' + tail;
      return base + sep + tail;
    }

    function CompareDialog(props) {
      var t = props.t;
      var data = props.data;
      function rowAction(side, row, kind) {
        var label = kind === 'push' ? t('comparePush') : t('comparePull');
        var title = label + ' · ' + row.path;
        return h('button', {
          key: kind,
          type: 'button',
          className: 'rw-btn rw-btn-sm rw-compare-act',
          title: title,
          onClick: function () {
            if (kind === 'push') props.onPush(row.path);
            else props.onPull(row.path);
          },
        }, label);
      }
      function section(key, title, rows, count, side, actions) {
        return h('div', { key: key, className: 'rw-compare-section' },
          h('div', { className: 'rw-compare-title' }, title + ' (' + count + ')'),
          count === 0
            ? h('div', { className: 'rw-compare-empty' }, t('compareNone'))
            : rows.map(function (row) {
              var size = row.size != null ? row.size : row.localSize;
              return h('div', { key: row.path, className: 'rw-compare-item' },
                h('button', {
                  type: 'button',
                  className: 'rw-compare-row',
                  title: row.path,
                  onClick: function () { props.onOpen(side, row.path); },
                },
                h('span', { className: 'rw-compare-path' }, row.path),
                h('span', { className: 'rw-compare-size' }, typeof size === 'number' ? formatBytes(size) : '')),
                actions && actions.length > 0 ? h('span', { className: 'rw-compare-actions' }, actions.map(function (kind) { return rowAction(side, row, kind); })) : null);
            }));
      }
      var notes = [];
      if (data.localMissing) notes.push(t('compareLocalMissing'));
      if (data.remoteTruncated) notes.push(t('compareTruncatedRemote'));
      if (data.localTruncated) notes.push(t('compareTruncatedLocal'));
      var note = notes.length > 0
        ? h('div', { className: 'rw-dialog-note' }, notes.join(' '))
        : null;
      return h(DialogShell, { title: props.title, onClose: props.onClose },
        h('div', { className: 'rw-dialog-message rw-compare-root', title: data.localPath }, data.localPath),
        note,
        section('onlyLocal', t('compareOnlyLocal'), data.onlyLocal || [], data.counts.onlyLocal, 'local', ['push']),
        section('onlyRemote', t('compareOnlyRemote'), data.onlyRemote || [], data.counts.onlyRemote, 'remote', ['pull']),
        section('changed', t('compareChanged'), data.changed || [], data.counts.changed, 'remote', ['push', 'pull']),
        data.truncated ? h('div', { className: 'rw-dialog-note' }, t('compareTruncated')) : null,
        h('div', { className: 'rw-dialog-actions' },
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: props.onClose }, t('close'))));
    }

    function MoveDialog(props) {
      var picker = props.side === 'local'
        ? h(LocalPathPicker, {
          t: props.t, locale: props.locale, initialPath: props.initialPath, root: props.root,
          onPick: props.onPick,
        })
        : h(ScopePathPicker, {
          t: props.t, locale: props.locale, scope: props.scope, root: props.root,
          initialPath: props.initialPath, onPick: props.onPick,
        });
      return h(DialogShell, { title: props.title, onClose: props.onClose },
        h('div', { className: 'rw-dialog-message' }, props.message),
        picker,
        h('div', { className: 'rw-dialog-actions' },
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: props.onClose }, props.t('cancel'))));
    }

    function SyncPlanDialog(props) {
      var t = props.t;
      var plan = props.plan;
      var conflictOnlyState = useState(false);
      var conflictOnly = conflictOnlyState[0];
      var setConflictOnly = conflictOnlyState[1];
      var when = function (value) {
        if (!value) return '';
        var date = new Date(value);
        return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
      };
      var detailOf = function (item) {
        var parts = [];
        if (typeof item.size === 'number') parts.push(formatBytes(item.size));
        if (item.localHash) parts.push('L ' + String(item.localHash).slice(0, 8));
        if (item.remoteHash) parts.push('R ' + String(item.remoteHash).slice(0, 8));
        if (item.localMtime) parts.push(t('syncLocalTime', { when: when(item.localMtime) }));
        if (item.remoteMtime) parts.push(t('syncRemoteTime', { when: when(item.remoteMtime) }));
        return parts.join(' · ');
      };
      var rows = []
        .concat((plan.added || []).map(function (item) { return { tag: t('syncAdded'), item: item, kind: 'added' }; }))
        .concat((plan.changed || []).map(function (item) { return { tag: t('syncChanged'), item: item, kind: 'changed' }; }))
        .concat((plan.conflict || []).map(function (item) { return { tag: t('syncConflict'), item: item, kind: 'conflict' }; }))
        .concat((plan.removed || []).map(function (item) { return { tag: t('syncRemoved'), item: item, kind: 'removed' }; }));
      if (conflictOnly) rows = rows.filter(function (row) { return row.kind === 'conflict'; });
      var busy = Boolean(props.busy);
      return h(DialogShell, { title: t('syncTitle'), onClose: busy ? function () {} : props.onClose },
        h('div', { className: 'rw-dialog-message' },
          t('syncSummary', {
            added: (plan.added || []).length,
            changed: (plan.changed || []).length,
            conflict: (plan.conflict || []).length,
            removed: (plan.removed || []).length,
          })),
        h('div', { className: 'rw-sync-toolbar' },
          h('label', { className: 'rw-sync-toggle' },
            h('input', {
              type: 'checkbox',
              checked: conflictOnly,
              onChange: function (event) { setConflictOnly(event.currentTarget.checked); },
            }),
            h('span', null, t('syncOnlyConflict'))),
          h('label', { className: 'rw-sync-toggle' },
            h('span', null, t('syncMaxFiles')),
            h('select', {
              className: 'rw-input rw-sync-max',
              value: String(props.maxFiles || 2000),
              disabled: busy,
              onChange: function (event) { props.onReload(Number(event.currentTarget.value)); },
            }, [500, 2000, 5000].map(function (value) {
              return h('option', { key: value, value: String(value) }, String(value));
            })))),
        plan.truncated
          ? h('div', { className: 'rw-dialog-message rw-warn-text' }, t('syncTruncated', { max: plan.maxFiles }) + ' ' + t('syncTruncatedHint'))
          : null,
        plan.skipped ? h('div', { className: 'rw-dialog-message' }, t('syncSkipped', { count: plan.skipped })) : null,
        rows.length === 0
          ? h('div', { className: 'rw-dialog-message' }, t('syncNothing'))
          : h('div', { className: 'rw-sync-list' }, rows.slice(0, 40).map(function (row) {
            return h('div', { key: row.tag + row.item.relative, className: 'rw-sync-row' },
              h('span', { className: 'rw-sync-tag' }, row.tag),
              h('span', { className: 'rw-sync-path', title: row.item.relative }, row.item.relative),
              row.kind === 'removed'
                ? h('button', {
                  type: 'button',
                  className: 'rw-btn rw-btn-sm rw-sync-delete',
                  disabled: busy,
                  title: t('syncDeleteRemote'),
                  onClick: function () { props.onDeleteRemote(row.item.relative); },
                }, t('syncDeleteRemote'))
                : h('span', { className: 'rw-sync-detail', title: detailOf(row.item) }, detailOf(row.item)));
          })),
        rows.length > 40 ? h('div', { className: 'rw-dialog-message' }, t('syncMore', { count: rows.length - 40 })) : null,
        props.message ? h('div', { className: 'rw-dialog-message' }, props.message) : null,
        h('div', { className: 'rw-dialog-actions' },
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm', disabled: busy, onClick: props.onClose }, t('cancel')),
          h('button', {
            type: 'button',
            className: 'rw-btn rw-btn-sm',
            disabled: busy || plan.pending === 0,
            onClick: function () { props.onPush('skip'); },
          }, t('syncPushSkip')),
          h('button', {
            type: 'button',
            className: 'rw-btn rw-btn-sm rw-btn-primary',
            disabled: busy,
            onClick: function () { props.onPush('overwrite'); },
          }, t('syncPushOverwrite'))));
    }

    function TransferHistoryDialog(props) {
      var t = props.t;
      var entries = props.entries || [];
      var when = function (value) {
        var date = new Date(value || 0);
        return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
      };
      return h(DialogShell, { title: t('historyTitle'), onClose: props.onClose },
        entries.length === 0
          ? h('div', { className: 'rw-dialog-message' }, t('historyEmpty'))
          : h('div', { className: 'rw-sync-list' }, entries.slice(0, 50).map(function (entry, index) {
            var direction = entry.kind === 'push'
              ? t('historyPush')
              : entry.direction === 'remote-to-mirror' ? t('historyToMirror') : t('historyToRemote');
            return h('div', { key: String(entry.at || '') + index, className: 'rw-sync-row' },
              h('span', { className: 'rw-sync-tag' }, direction),
              h('span', { className: 'rw-sync-path', title: entry.remotePath || '' }, when(entry.at)),
              h('span', { className: 'rw-sync-detail' },
                t('historyDetail', { files: entry.files || 0, size: formatBytes(entry.bytes || 0) })));
          })),
        h('div', { className: 'rw-dialog-actions' },
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: props.onClose }, t('close'))));
    }

    function QueueDialog(props) {
      var history = props.history && props.history.length > 0 ? props.history : null;
      return h(DialogShell, { title: props.title, onClose: props.onClose },
        props.queue.length === 0
          ? h('div', { className: 'rw-dialog-message' }, props.t('queueEmpty'))
          : props.queue.map(function (entry) {
            return h('div', { key: entry.id, className: 'rw-queue-row' },
              h('span', { className: 'rw-queue-label', title: entry.path }, entry.label),
              h('span', { className: 'rw-queue-state' }, entry.message || entry.state),
              entry.state === 'running' && props.onCancel
                ? h('button', {
                  type: 'button',
                  className: 'rw-btn rw-btn-sm',
                  disabled: Boolean(entry.cancelling),
                  onClick: function () { props.onCancel(entry); },
                }, props.t('queueCancel'))
                : null,
              entry.state === 'error' && props.onRetry
                ? h('button', {
                  type: 'button',
                  className: 'rw-btn rw-btn-sm',
                  onClick: function () { props.onRetry(entry); },
                }, props.t('queueRetry'))
                : null);
          }),
        history
          ? h('div', { className: 'rw-queue-history' },
            h('div', { className: 'rw-queue-history-title' }, props.t('transferHistoryTitle')),
            history.slice().reverse().map(function (item) {
              return h('div', { key: item.id, className: 'rw-queue-row is-history' },
                h('span', { className: 'rw-queue-label' }, item.label),
                h('span', { className: 'rw-queue-state' }, item.message || item.state));
            }))
          : null,
        h('div', { className: 'rw-dialog-actions' },
          props.onRetryAll && props.queue.some(function (entry) { return entry.state === 'error'; })
            ? h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: props.onRetryAll },
              props.t('queueRetryAll', { count: props.queue.filter(function (entry) { return entry.state === 'error'; }).length }))
            : null,
          props.queue.some(function (entry) { return entry.state === 'done' || entry.state === 'error'; })
            ? h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: props.onClear }, props.t('queueClear'))
            : null,
          h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: props.onClose }, props.t('close'))));
    }

    function DocumentPane(props) {
      var ctx = props.ctx;
      var t = props.t;
      var locale = props.locale;
      var scope = props.scope;
      var path = props.path;
      var local = props.local === true;
      var onSaved = props.onSaved;
      var onOpenLink = props.onOpenLink;
      var settings = useRuntimeSettings();
      var kind = documentKindOf(path);
  // Word/Excel/PowerPoint are rendered through a PDF: the preview keeps the real
  // layout and is read-only, because the PDF cannot be written back as .docx.
  var officeKind = kind === 'office';
      var viewKey = (local ? 'local' : ((scope && scope.kind ? scope.kind : 'remote') + ':' + ((scope && scope.id) || ''))) + '|' + path;
      var rememberedView = recallView(viewKey);
      var stateRef = useState({
        loading: true, error: '', data: null, text: '', dirty: false, saving: false,
        preview: rememberedView ? rememberedView.preview === true : kind === 'markdown',
        html: '', css: '', previewLoading: false,
        page: rememberedView ? Number(rememberedView.page) || 0 : 0,
        sheet: rememberedView ? Number(rememberedView.sheet) || 0 : 0,
        slide: rememberedView ? Number(rememberedView.slide) || 0 : 0,
        updates: {}, pptxUpdates: {}, rotations: {}, deleted: {}, pdfLoading: false, notice: '', warn: '',
        findOpen: false, findQuery: '', findIndex: 0, findReplace: '',
        office: null,
        frameUrl: '',
        frameMode: 'render',
        tocOpen: false,
        toc: [],
        zoom: 1,
      });
      var state = stateRef[0];
      var setState = stateRef[1];
      var docTextareaRef = useRef(null);
      var docBodyRef = useRef(null);
      var docPreviewRef = useRef(null);

      useEffect(function () {
        var node = docPreviewRef.current;
        if (!node || !state.html) {
          if (state.toc.length > 0) patch({ toc: [] });
          return;
        }
        var headings = node.querySelectorAll('h1, h2, h3');
        var items = [];
        for (var index = 0; index < headings.length; index += 1) {
          var element = headings[index];
          var text = (element.textContent || '').replace(/\s+/g, ' ').trim();
          if (text === '') continue;
          var id = 'rw-toc-' + index;
          element.id = id;
          items.push({ id: id, level: element.tagName === 'H1' ? 1 : element.tagName === 'H2' ? 2 : 3, text: text });
        }
        // A single heading is not an outline; keep the toolbar quiet below two.
        if (items.length < 2) items = [];
        patch({ toc: items });
      }, [state.html]);

      function patch(next) {
        setState(function (previous) { return Object.assign({}, previous, next); });
      }

      // D1: the Host refuses to render a document above its preview ceiling and
      // answers with a typed result; drop to the editor and say why.
      function applyPreviewResult(result) {
        if (result && result.kind === 'markdown-preview-too-large') {
          patch({
            preview: false, previewLoading: false, html: '', css: '',
            warn: result.bytes
              ? t('previewTooLargeBytes', { bytes: formatBytes(result.bytes) })
              : t('previewTooLarge', { chars: String(result.chars), limit: String(result.limit) }),
          });
          return;
        }
        var clean = sanitizeDocumentHtml(result.html);
        patch({ previewLoading: false, html: clean.html, css: clean.css });
      }

      function params(extra) {
        var base = local ? { path: path } : Object.assign({ path: path }, scopeParams(scope));
        return Object.assign(base, extra || {});
      }

      // A link in the preview used to navigate the whole window: the client is a
      // single-page app with no route for a file path, so the page went blank and
      // the reader lost the panel with it. Every anchor is ours to handle now,
      // including the two gestures that never reach onClick: the middle button
      // (auxclick) and dragging a link out of the page.
      function anchorOf(event) {
        var node = event && event.target;
        return node && typeof node.closest === 'function' ? node.closest('a') : null;
      }

      function followAnchor(anchor, options) {
        var href = String(anchor.getAttribute('href') || '').trim();
        if (href === '') return;
        if (href.charAt(0) === '#') {
          var body = docPreviewRef.current;
          var id = href.slice(1);
          var target = body && id ? body.querySelector('[id="' + id.replace(/"/g, '\\"') + '"]') : null;
          if (target && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'nearest' });
          return;
        }
        var scheme = urlSchemeOf(href);
        if (scheme === 'http' || scheme === 'https' || scheme === 'mailto' || scheme === 'tel') {
          apiCall('local.openUrl', { url: href }).catch(function (error) {
            patch({ warn: t('openFailed') + '：' + messageOf(error, t, locale) });
          });
          return;
        }
        if (scheme !== '' && !/^[a-zA-Z]:[\\/]/.test(href)) return;
        if (onOpenLink) onOpenLink(href, options || {});
      }

      function previewLink(event) {
        var anchor = anchorOf(event);
        if (!anchor) return;
        event.preventDefault();
        event.stopPropagation();
        followAnchor(anchor, { newTab: Boolean(event.ctrlKey || event.metaKey) });
      }

      // The middle button is the browser's own "open elsewhere" gesture: swallow
      // it and open the target in its own tab instead of letting the app navigate.
      function previewAuxClick(event) {
        if (!event || event.button !== 1) return;
        var anchor = anchorOf(event);
        if (!anchor) return;
        event.preventDefault();
        event.stopPropagation();
        followAnchor(anchor, { newTab: true });
      }

      function previewDragStart(event) {
        if (anchorOf(event)) event.preventDefault();
      }

      function loadOffice(index) {
        patch({ loading: true, error: '', notice: '', warn: '' });
        return apiCall('docs.officePdf', params()).then(function (result) {
          patch({
            loading: false,
            frameUrl: String(result.url || ''),
            office: { png: '', page: 0, pageCount: Number(result.pageCount) || 0, engine: result.engine || '' },
            page: 0,
          });
        }, function (error) {
          // No renderer (or a failed conversion): the raster path still works and
          // the panel keeps telling the user what happened.
          if (!error || (error.code !== 'NO_RENDERER' && error.code !== 'DOC_UNSUPPORTED')) {
            patch({ error: messageOf(error, t, locale) });
          }
          return apiCall('docs.officePage', params({ page: index })).then(function (result) {
          var rendered = (result.pages && result.pages[0]) || {};
          patch({
            loading: false,
            office: { png: rendered.png || '', page: Number(rendered.index) || 0, pageCount: Number(result.pageCount) || 0, engine: result.engine || '' },
            page: Number(rendered.index) || 0,
          });
          }).catch(function (fallbackError) {
            patch({ loading: false, error: messageOf(fallbackError, t, locale) });
            if (fallbackError && fallbackError.code === 'FS_NOT_FOUND' && typeof props.onMissing === 'function') props.onMissing(path);
          });
        });
      }

      function goOfficePage(index) {
        if (!state.office) return;
        if (index < 0 || index >= state.office.pageCount || index === state.office.page) return;
        patch({ pdfLoading: true });
        apiCall('docs.officePage', params({ page: index })).then(function (result) {
          var rendered = (result.pages && result.pages[0]) || {};
          patch({
            pdfLoading: false,
            page: Number(rendered.index) || 0,
            office: Object.assign({}, state.office, { png: rendered.png || state.office.png, page: Number(rendered.index) || 0 }),
          });
        }).catch(function (error) {
          patch({ pdfLoading: false, error: messageOf(error, t, locale) });
        });
      }

      function load() {
        if (officeKind) return loadOffice(Number((recallView(viewKey) || {}).page) || 0);
        patch({ loading: true, error: '', notice: '', warn: '' });
        if (kind === 'pdf') patch({ frameUrl: rawFileUrl(scope, local, path) });
        apiCall('docs.read', params()).then(function (result) {
          var remembered = recallView(viewKey);
          patch({
            loading: false, error: '', data: result,
            text: result.kind === 'markdown' ? String(result.text || '') : '',
            preview: remembered ? remembered.preview === true : kind === 'markdown',
            html: '', previewLoading: false,
            page: remembered ? Number(remembered.page) || 0 : 0,
            sheet: remembered ? Number(remembered.sheet) || 0 : 0,
            slide: remembered ? Number(remembered.slide) || 0 : 0,
            updates: {}, pptxUpdates: {}, rotations: {}, deleted: {}, pdfLoading: false, dirty: false,
          });
        }).catch(function (error) {
          patch({ loading: false, error: messageOf(error, t, locale) });
          // The path no longer exists: say so once and let the panel drop the tab
          // rather than reopening it on every mount.
          if (error && error.code === 'FS_NOT_FOUND' && typeof props.onMissing === 'function') props.onMissing(path);
        });
      }

      useEffect(function () { load(); }, [path, local, scope && scope.kind, scope && scope.id]);

      useEffect(function () {
        if (state.loading) return;
        rememberView(viewKey, { preview: state.preview === true, page: state.page, sheet: state.sheet, slide: state.slide });
      }, [state.loading, state.preview, state.page, state.sheet, state.slide]);

      useEffect(function () {
        if (state.loading) return;
        var remembered = recallView(viewKey);
        var top = remembered ? Number(remembered.scrollTop) || 0 : 0;
        var body = docBodyRef.current;
        if (body) body.scrollTop = top;
        var preview = docPreviewRef.current;
        if (preview) preview.scrollTop = top;
        var area = docTextareaRef.current;
        if (area) area.scrollTop = top;
      }, [state.loading, state.preview, state.html, state.previewLoading]);

      function rememberScroll(event) {
        var node = event && event.currentTarget;
        if (!node) return;
        rememberView(viewKey, { scrollTop: node.scrollTop });
      }

      useEffect(function () {
        if (state.loading || !state.preview || kind !== 'markdown' || state.html || state.previewLoading) return;
        patch({ previewLoading: true });
        apiCall('docs.mdPreview', params({ text: state.text })).then(function (result) {
          applyPreviewResult(result);
        }).catch(function (error) {
          patch({ previewLoading: false, error: messageOf(error, t, locale) });
        });
      }, [state.loading, state.preview, state.html, state.previewLoading]);

      useEffect(function () {
        if (typeof props.onDirtyChange === 'function') props.onDirtyChange(state.dirty);
      }, [state.dirty]);

      function save() {
        if (officeKind) return Promise.resolve(false);
        if (state.saving) return Promise.resolve(false);
        patch({ saving: true, error: '', notice: '' });
        var data = {};
        if (kind === 'markdown') data = { text: state.text };
        if (kind === 'docx' && state.data) data = { paragraphs: state.data.paragraphs || [], tables: state.data.tables || [] };
        if (kind === 'xlsx') data = { updates: Object.keys(state.updates).map(function (key) { return state.updates[key]; }) };
        if (kind === 'pptx') data = { updates: Object.keys(state.pptxUpdates).map(function (key) { return state.pptxUpdates[key]; }) };
        if (kind === 'pdf' && state.data) {
          data = {
            metadata: state.data.metadata || {},
            rotations: Object.keys(state.rotations).map(function (index) { return { index: Number(index), degrees: state.rotations[index] }; }),
            deleted: Object.keys(state.deleted).filter(function (index) { return state.deleted[index]; }).map(Number),
          };
        }
        return apiCall('docs.write', params({ data: data, expectedMtime: state.data ? state.data.mtime : undefined })).then(function (result) {
          patch({
            saving: false,
            dirty: false,
            notice: t('saved'),
            data: state.data ? Object.assign({}, state.data, { mtime: result.mtime, size: result.size }) : state.data,
          });
          if (onSaved) onSaved();
          return true;
        }).catch(function (error) {
          patch({ saving: false, error: messageOf(error, t, locale) });
          return false;
        });
      }

      var saveRef = useRef(null);
      saveRef.current = save;
      useEffect(function () {
        var notify = props.onSaveReady;
        if (typeof notify === 'function') notify(function () { return saveRef.current(); });
        return function () {
          if (typeof notify === 'function') notify(null);
        };
      }, [path, local]);

      useEffect(function () {
        if (props.visible === false) return undefined;
        function onKey(event) {
          var mod = event.ctrlKey || event.metaKey;
          if (!mod) return;
          var key = String(event.key || '').toLowerCase();
          if (key === 's') {
            event.preventDefault();
            saveRef.current();
            return;
          }
          // Read-only find inside the document editor (no replace).
          if (key === 'f' && kind === 'markdown' && !state.preview) {
            event.preventDefault();
            patch({ findOpen: true });
          }
        }
        window.addEventListener('keydown', onKey, true);
        return function () { window.removeEventListener('keydown', onKey, true); };
      }, [props.visible, kind, state.preview]);

      function docMatches() {
        var query = state.findQuery;
        if (!query) return [];
        var haystack = state.text;
        var needle = query.toLowerCase();
        var lower = haystack.toLowerCase();
        var found = [];
        var from = 0;
        while (found.length < 2000) {
          var at = lower.indexOf(needle, from);
          if (at < 0) break;
          found.push(at);
          from = at + Math.max(needle.length, 1);
        }
        return found;
      }

      function stepDocMatch(delta) {
        var matches = docMatches();
        if (matches.length === 0) return;
        var next = ((state.findIndex + delta) % matches.length + matches.length) % matches.length;
        patch({ findIndex: next });
        var area = docTextareaRef.current;
        if (!area) return;
        area.focus();
        area.setSelectionRange(matches[next], matches[next] + state.findQuery.length);
        var ratio = matches[next] / Math.max(area.value.length, 1);
        area.scrollTop = Math.max(0, ratio * area.scrollHeight - area.clientHeight / 2);
      }

      function closeDocFind() {
        patch({ findOpen: false });
        if (docTextareaRef.current) docTextareaRef.current.focus();
      }

      // Same matching rule as docMatches: plain case-insensitive text, no
      // regex, so the replacement stays predictable.
      function replaceRange(text, at, length) {
        return text.slice(0, at) + state.findReplace + text.slice(at + length);
      }

      function replaceDocCurrent() {
        var matches = docMatches();
        if (matches.length === 0) return;
        var index = Math.min(Math.max(state.findIndex, 0), matches.length - 1);
        var at = matches[index];
        var nextText = replaceRange(state.text, at, state.findQuery.length);
        patch({ text: nextText, dirty: true, html: '', findIndex: index });
        var area = docTextareaRef.current;
        if (area) {
          area.focus();
          var caret = at + state.findReplace.length;
          area.setSelectionRange(caret, caret);
        }
      }

      function replaceDocAll() {
        var matches = docMatches();
        if (matches.length === 0) return;
        var text = state.text;
        // Back to front: the earlier offsets stay valid while splicing.
        for (var cursor = matches.length - 1; cursor >= 0; cursor -= 1) {
          text = replaceRange(text, matches[cursor], state.findQuery.length);
        }
        patch({ text: text, dirty: true, html: '', findIndex: 0 });
      }

      useEffect(function () {
        if (!settings.autoSave || !state.dirty || state.saving) return undefined;
        var timer = setTimeout(function () { saveRef.current(); }, 900);
        return function () { clearTimeout(timer); };
      }, [settings.autoSave, state.dirty, state.saving, state.text, state.data, state.updates, state.pptxUpdates, state.rotations, state.deleted]);

      function showPreview() {
        var next = !state.preview;
        patch({ preview: next, previewLoading: next && !state.html, warn: '' });
        if (!next || state.html) return;
        apiCall('docs.mdPreview', params({ text: state.text })).then(function (result) {
          applyPreviewResult(result);
        }).catch(function (error) {
          patch({ previewLoading: false, error: messageOf(error, t, locale) });
        });
      }

      function exportPdf() {
        patch({ saving: true, error: '', notice: '' });
        apiCall('docs.mdPdf', params({ text: state.text })).then(function (result) {
          patch({ saving: false, notice: t('docExportDone', { path: result.path }) });
          if (onSaved) onSaved();
        }).catch(function (error) {
          patch({ saving: false, error: messageOf(error, t, locale) });
        });
      }

      function updateParagraph(index, value) {
        var data = state.data || {};
        var paragraphs = (data.paragraphs || []).slice();
        paragraphs[index] = Object.assign({}, paragraphs[index], { text: value });
        patch({ data: Object.assign({}, data, { paragraphs: paragraphs }), dirty: true });
      }

      function updateTableCell(tableIndex, rowIndex, cellIndex, value) {
        var data = state.data || {};
        var tables = (data.tables || []).map(function (rows) { return rows.map(function (row) { return row.slice(); }); });
        if (!tables[tableIndex] || !tables[tableIndex][rowIndex]) return;
        tables[tableIndex][rowIndex][cellIndex] = value;
        patch({ data: Object.assign({}, data, { tables: tables }), dirty: true });
      }

      function updateCell(sheetName, cell, value) {
        var key = sheetName + '!' + cell;
        var updates = Object.assign({}, state.updates);
        updates[key] = { sheet: sheetName, cell: cell, value: value };
        patch({ updates: updates, dirty: true });
      }

      function updateSlideText(slideIndex, shapeIndex, value) {
        var key = slideIndex + ':' + shapeIndex;
        var updates = Object.assign({}, state.pptxUpdates);
        updates[key] = { slide: slideIndex, shape: shapeIndex, text: value };
        patch({ pptxUpdates: updates, dirty: true });
      }

      function goPdfPage(index) {
        if (!state.data) return;
        var known = Number(state.data.pageCount) || 0;
        if (index < 0 || (known > 0 && index >= known)) return;
        var cached = (state.data.pages || []).filter(function (page) { return page.index === index; })[0];
        if (cached) {
          patch({ page: index });
          return;
        }
        patch({ pdfLoading: true, error: '' });
        apiCall('docs.pdfPage', params({ page: index })).then(function (result) {
          var pages = (state.data.pages || []).filter(function (page) { return page.index !== result.pages[0].index; }).concat(result.pages);
          pages.sort(function (left, right) { return left.index - right.index; });
          // The first page response also carries the total.
          if (Number(result.pageCount) > 0) state.data.pageCount = Number(result.pageCount);
          patch({ data: Object.assign({}, state.data, { pages: pages }), page: index, pdfLoading: false });
        }).catch(function (error) {
          patch({ pdfLoading: false, error: messageOf(error, t, locale) });
        });
      }

      function stepPdfPage(delta) {
        var total = state.data.pageCount || 0;
        var next = state.page + delta;
        while (next >= 0 && next < total) {
          if (!state.deleted[next]) {
            goPdfPage(next);
            return;
          }
          next += delta;
        }
      }

      var fileName = String(path || '').split('/').pop() || path || '';
      var outlineMenu = null;
      if (kind === 'markdown' && state.preview && state.toc.length > 0) {
        outlineMenu = h('div', { className: 'rw-menu-wrap' },
          h('button', {
            type: 'button',
            className: 'rw-icon-btn' + (state.tocOpen ? ' is-on' : ''),
            title: t('outline'),
            'aria-label': t('outline'),
            'aria-haspopup': 'menu',
            'aria-expanded': state.tocOpen ? 'true' : 'false',
            onClick: function () { patch({ tocOpen: !state.tocOpen }); },
          }, IconOutline(14)),
          state.tocOpen
            ? h(React.Fragment, null,
              h('div', { className: 'rw-menu-backdrop', onClick: function () { patch({ tocOpen: false }); } }),
              h('div', { className: 'rw-toc', role: 'menu' }, h('div', { className: 'rw-toc-list' }, state.toc.map(function (item) {
                return h('button', {
                  key: item.id,
                  type: 'button',
                  role: 'menuitem',
                  className: 'rw-toc-item rw-toc-l' + item.level,
                  title: item.text,
                  onClick: function () {
                    patch({ tocOpen: false });
                    var target = document.getElementById(item.id);
                    if (target && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'start', behavior: 'smooth' });
                  },
                }, item.text);
              }))))
            : null);
      }

      var toolbar = h(FileHead, {
        name: fileName,
        path: path,
        size: state.data ? state.data.size : null,
        actions: h(React.Fragment, null,
          kind === 'markdown' ? h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: showPreview }, state.preview ? t('docEdit') : t('docPreview')) : null,
          kind === 'markdown' ? h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: exportPdf, disabled: state.saving }, IconDownload(12), t('exportPdf')) : null,
          kind === 'pdf' || officeKind
            ? h('button', {
              type: 'button',
              className: 'rw-btn rw-btn-sm',
              onClick: function () {
                var nextMode = state.frameMode === 'render' ? 'pages' : 'render';
                patch({ frameMode: nextMode });
                if (nextMode === 'pages' && kind === 'pdf' && !(state.data && Number(state.data.pageCount) > 0)) goPdfPage(0);
              },
            }, state.frameMode === 'render' ? t('docPageView') : t('docRenderedView'))
            : null,
          (kind === 'pdf' || officeKind) && state.data
            ? h('div', { className: 'rw-inline' },
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', title: t('imageZoomOut'), onClick: function () { patch({ zoom: Math.max(0.5, Math.round(state.zoom / 1.25 * 100) / 100) }); } }, '−'),
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', title: t('imageZoomIn'), onClick: function () { patch({ zoom: Math.min(4, Math.round(state.zoom * 1.25 * 100) / 100) }); } }, '+'),
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: function () { patch({ zoom: 1 }); } }, Math.round(state.zoom * 100) + '%'))
            : null,
          officeKind && state.office && state.frameMode === 'pages'
            ? h('div', { className: 'rw-inline' },
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', disabled: state.pdfLoading || state.office.page <= 0, onClick: function () { goOfficePage(state.office.page - 1); } }, '‹'),
              h('span', { className: 'rw-hint' }, (state.office.page + 1) + ' / ' + Math.max(state.office.pageCount, 1)),
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', disabled: state.pdfLoading || state.office.page >= state.office.pageCount - 1, onClick: function () { goOfficePage(state.office.page + 1); } }, '›'))
            : null,
          outlineMenu,
          officeKind || kind === 'pdf'
            ? h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: function () { if (officeKind) loadOffice(state.office ? state.office.page : 0); else load(); }, disabled: state.loading || state.pdfLoading }, IconRefresh(13), t('reload'))
            : h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-primary', onClick: save, disabled: state.saving || !state.dirty }, state.saving ? Spinner(12) : IconSave(12), state.saving ? t('saving') : t('save'))),
      });

      if (state.loading) {
        return h('div', { className: 'rw-doc' }, toolbar, h('div', { className: 'rw-editor-message' }, Spinner(14), t('loading')));
      }
      if (state.error && !state.data) {
        return h('div', { className: 'rw-doc' }, toolbar,
          h('div', { className: 'rw-editor-message' },
            h(Banner, { kind: 'error' }, state.error),
            h('button', { type: 'button', className: 'rw-btn', onClick: load }, IconRefresh(13), t('reload'))));
      }

      var body = null;
      // PDF and Office both arrive as a real PDF over the byte route: the
      // browser's viewer gives text selection, search and the outline for free.
      // The per-page raster view stays one click away for the old workflows.
      var framed = (kind === 'pdf' || officeKind) && state.frameMode === 'render' && state.frameUrl !== '';
      if (kind === 'markdown') {
        body = state.preview
          ? h('div', { className: 'rw-doc-body', ref: docBodyRef, onScroll: rememberScroll },
            state.previewLoading ? h('div', { className: 'rw-editor-message' }, Spinner(14), t('loading')) : null,
            state.html ? h('style', { 'data-rw-katex': '1', dangerouslySetInnerHTML: { __html: state.css || '' } }) : null,
            state.html ? h('div', { ref: docPreviewRef, className: 'rw-doc-preview', onScroll: rememberScroll, onClick: previewLink, onAuxClick: previewAuxClick, onDragStart: previewDragStart, dangerouslySetInnerHTML: { __html: state.html } }) : null)
          : h('div', { className: 'rw-doc-body', ref: docBodyRef, onScroll: rememberScroll },
            state.findOpen ? h('div', { className: 'rw-find-bar rw-doc-find' },
              h('input', {
                className: 'rw-input',
                value: state.findQuery,
                placeholder: t('findPlaceholder'),
                'aria-label': t('findPlaceholder'),
                spellCheck: false,
                autoFocus: true,
                onChange: function (event) { patch({ findQuery: event.currentTarget.value, findIndex: 0 }); },
                onKeyDown: function (event) {
                  if (event.key === 'Enter') { event.preventDefault(); stepDocMatch(event.shiftKey ? -1 : 1); }
                  if (event.key === 'Escape') { event.preventDefault(); closeDocFind(); }
                },
              }),
              h('span', { className: 'rw-find-counter', 'aria-live': 'polite' },
                (function () {
                  var total = docMatches().length;
                  if (state.findQuery === '') return '';
                  return total === 0 ? t('findNoMatch') : t('findCounter', { index: state.findIndex + 1, total: total });
                })()),
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', title: t('findPrev'), onClick: function () { stepDocMatch(-1); } }, h('span', { style: { display: 'inline-flex', transform: 'rotate(180deg)' } }, IconChevron(12))),
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', title: t('findNext'), onClick: function () { stepDocMatch(1); } }, IconChevron(12)),
              h('input', {
                className: 'rw-input',
                value: state.findReplace,
                placeholder: t('replacePlaceholder'),
                'aria-label': t('replacePlaceholder'),
                spellCheck: false,
                onChange: function (event) { patch({ findReplace: event.currentTarget.value }); },
                onKeyDown: function (event) {
                  if (event.key === 'Enter') { event.preventDefault(); replaceDocCurrent(); }
                  if (event.key === 'Escape') { event.preventDefault(); closeDocFind(); }
                },
              }),
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', disabled: docMatches().length === 0, onClick: replaceDocCurrent }, t('replaceOne')),
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', disabled: docMatches().length === 0, onClick: replaceDocAll }, t('replaceAll')),
              h('button', { type: 'button', className: 'rw-icon-btn', title: t('close'), onClick: closeDocFind }, IconClose(12)))
              : null,
            h('textarea', {
              ref: docTextareaRef,
              className: 'rw-doc-textarea', value: state.text, spellCheck: false, onScroll: rememberScroll,
              onChange: function (event) { patch({ text: event.currentTarget.value, dirty: true, html: '' }); },
            }));
      } else if (kind === 'pdf' && state.data && !framed) {
        var total = state.data.pageCount || 0;
        var current = (state.data.pages || []).filter(function (page) { return page.index === state.page; })[0] || null;
        body = h('div', { className: 'rw-doc-body' },
          h('div', { className: 'rw-inline', style: { justifyContent: 'space-between', margin: '6px 0' } },
            h('div', { className: 'rw-inline' },
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', disabled: state.page <= 0, onClick: function () { stepPdfPage(-1); } }, '‹'),
              h('span', { className: 'rw-hint' }, t('docPageOf', { page: state.page + 1, total: total })),
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', disabled: state.page >= total - 1, onClick: function () { stepPdfPage(1); } }, '›')),
            h('div', { className: 'rw-inline' },
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', disabled: !current, onClick: function () { var rotations = Object.assign({}, state.rotations); rotations[state.page] = ((rotations[state.page] || (current && current.rotation) || 0) + 90) % 360; patch({ rotations: rotations, dirty: true }); } }, t('docRotate')),
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-danger', disabled: total <= 1, onClick: function () { var deleted = Object.assign({}, state.deleted); deleted[state.page] = true; var next = state.page + 1; while (next < total && deleted[next]) next += 1; if (next >= total) { next = state.page - 1; while (next >= 0 && deleted[next]) next -= 1; } var nextPage = next >= 0 ? next : state.page; patch({ deleted: deleted, dirty: true, page: nextPage }); if (next >= 0 && !((state.data.pages || []).some(function (page) { return page.index === next; }))) goPdfPage(next); } }, t('docDeletePage')))),
          state.pdfLoading ? h('div', { className: 'rw-editor-message' }, Spinner(14), t('loading')) : null,
          current ? h('img', { className: 'rw-doc-pdf-page', src: current.png, style: { width: Math.round(state.zoom * 100) + '%', maxWidth: state.zoom <= 1 ? '100%' : 'none', transform: 'rotate(' + ((state.rotations[current.index] || current.rotation || 0) % 360) + 'deg)' } }) : null);
      } else if (framed) {
        // A widened frame has to be able to scroll.
        body = h('div', { className: 'rw-doc-body', style: { padding: 0, overflow: 'auto' } },
          h('iframe', {
            className: 'rw-doc-frame',
            title: basename(path),
            src: state.frameUrl,
            // The browser viewer lays out at the frame's width, so widening the
            // frame is the zoom it understands.
            style: { width: Math.round(state.zoom * 100) + '%', height: Math.round(state.zoom * 100) + '%', minWidth: '100%', minHeight: '100%' },
          }));
      } else if (officeKind && state.office) {
        // A rendered page is the whole point: the layout came out of LibreOffice,
        // so nothing here re-flows the document.
        body = h('div', { className: 'rw-doc-body', ref: docBodyRef, onScroll: rememberScroll },
          state.pdfLoading ? h('div', { className: 'rw-editor-message' }, Spinner(14), t('loading')) : null,
          state.office.png
            ? h('img', { className: 'rw-doc-page', alt: basename(path), src: state.office.png, style: { width: Math.round(state.zoom * 100) + '%', maxWidth: state.zoom <= 1 ? '100%' : 'none' } })
            : h('div', { className: 'rw-editor-message' }, t('docRenderEmpty')));
      }

      return h('div', { className: 'rw-doc' }, toolbar,
        state.notice ? h('div', { style: { padding: '6px 10px 0' } }, h(Banner, { kind: 'success' }, state.notice)) : null,
        state.error ? h('div', { style: { padding: '6px 10px 0' } }, h(Banner, { kind: 'error' }, state.error)) : null,
        state.warn ? h('div', { style: { padding: '6px 10px 0' } }, h(Banner, { kind: 'warn', onClose: function () { patch({ warn: '' }); } }, state.warn)) : null,
        body);
    }

    function RemoteDirectoryTab(props) {
      var ctx = props.ctx;
      var t = props.t;
      var locale = props.locale;
      var scope = props.scope;
      var remoteOnly = props.variant === 'remote';
      var data = useRemoteData(ctx);
      var settings = useRuntimeSettings();
      var sidebar = sidebarService(ctx);
      var selectedState = useState('');
      var selectedKey = selectedState[0];
      var setSelectedKey = selectedState[1];
      var modeState = useState('files');
      var mode = modeState[0];
      var setMode = modeState[1];
      var searchOpenState = useState(false);
      var searchOpen = searchOpenState[0];
      var setSearchOpen = searchOpenState[1];
      var searchQueryState = useState('');
      var searchQuery = searchQueryState[0];
      var setSearchQuery = searchQueryState[1];
      var searchModeState = useState('name');
      var searchMode = searchModeState[0];
      var setSearchMode = searchModeState[1];
      var searchCaseState = useState(false);
      var searchCase = searchCaseState[0];
      var setSearchCase = searchCaseState[1];
      var searchRegexState = useState(false);
      var searchRegex = searchRegexState[0];
      var setSearchRegex = searchRegexState[1];
      var searchHereState = useState(false);
      var searchHere = searchHereState[0];
      var setSearchHere = searchHereState[1];
      var searchIncludeIgnoredState = useState(false);
      var searchIncludeIgnored = searchIncludeIgnoredState[0];
      var setSearchIncludeIgnored = searchIncludeIgnoredState[1];
      var searchFilesOnlyState = useState(false);
      var searchFilesOnly = searchFilesOnlyState[0];
      var setSearchFilesOnly = searchFilesOnlyState[1];
      var searchOutsideState = useState(false);
      var searchOutside = searchOutsideState[0];
      var setSearchOutside = searchOutsideState[1];
      var searchStatsState = useState(null);
      var searchStats = searchStatsState[0];
      var setSearchStats = searchStatsState[1];
      var searchJobRef = useRef('');
      // Relatives the user deleted from the remote side: the push baseline
      // still remembers them, so the plan would keep offering them.
      var removedRemotely = useRef(new Set());
      var searchState = useState({ loading: false, remote: [], local: [], truncated: false, truncatedReason: '', error: null });
      var search = searchState[0];
      var setSearch = searchState[1];
      var gitState = useState({ loading: false, remote: null, local: null, error: null });
      var git = gitState[0];
      var setGit = gitState[1];
      var versionState = useState(0);
      var version = versionState[0];
      var bumpVersion = versionState[1];
      var noticeState = useState(null);
      var notice = noticeState[0];
      var setNotice = noticeState[1];
      var noticeTimer = useRef(null);
      var ctxState = useState(null);
      var ctxMenu = ctxState[0];
      var setCtxMenu = ctxState[1];
      // A file tab carries its own right-click menu, so the two bulk-close
      // actions sit on the tab they act on instead of at the strip's edge.
      var tabMenuState = useState(null);
      var tabMenu = tabMenuState[0];
      var setTabMenu = tabMenuState[1];
      var tabsOverflowState = useState(false);
      var tabsOverflow = tabsOverflowState[0];
      var setTabsOverflow = tabsOverflowState[1];
      var dialogState = useState(null);
      var dialog = dialogState[0];
      var setDialog = dialogState[1];
      var clipboardState = useState(null);
      var clipboard = clipboardState[0];
      var setClipboard = clipboardState[1];
      var queueState = useState([]);
      var queueList = queueState[0];
      var setQueueList = queueState[1];
      // F6: keep the last finished transfers so closing the queue dialog does
      // not lose the record of what actually went through.
      var transferHistoryState = useState([]);
      var transferHistory = transferHistoryState[0];
      var setTransferHistory = transferHistoryState[1];
      useEffect(function () {
        var finished = queueList.filter(function (entry) {
          return entry.state === 'done' || entry.state === 'error' || entry.state === 'cancelled';
        });
        if (finished.length === 0) return;
        setTransferHistory(function (previous) {
          var seen = {};
          previous.forEach(function (item) { seen[item.id] = true; });
          var next = previous.slice();
          finished.forEach(function (entry) {
            if (seen[entry.id]) return;
            seen[entry.id] = true;
            next.push({ id: entry.id, label: entry.label, state: entry.state, message: entry.message || entry.state });
          });
          return next.slice(-20);
        });
      }, [queueList]);
      var queueRef = useRef([]);
      var queueRunning = useRef(false);
      var selectedEntryState = useState(null);
      var selectedEntry = selectedEntryState[0];
      var setSelectedEntry = selectedEntryState[1];
      var multiState = useState([]);
      var multi = multiState[0];
      var setMulti = multiState[1];
      // Anchor for Shift+click range selection (a ref: it must not re-render).
      var selectionAnchorRef = useRef(null);
      var recentList = useRecentFiles();
      var showHiddenState = useState(readShowHidden);
      var showHidden = showHiddenState[0];
      var setShowHidden = showHiddenState[1];
      var treeSortState = useState(readTreeSort);
      var treeSort = treeSortState[0];
      var setTreeSort = treeSortState[1];
      // A refresh only reloads this bundle, so the running Host may be older.
      var hostStaleState = useState(false);
      var hostStale = hostStaleState[0];
      var setHostStale = hostStaleState[1];
      var searchHistoryState = useState(readSearchHistory);
      var searchHistory = searchHistoryState[0];
      var setSearchHistory = searchHistoryState[1];      useEffect(function () {
        var alive = true;
        probeHostInfo().then(function (result) {
          if (alive && result && result.stale) setHostStale(true);
        });
        return function () { alive = false; };
      }, []);

      // Rename tabs persisted before 0.3.0 (type alias keeps the title "远程目录").
      useEffect(function () {
        var tab = props.tab;
        if (!sidebar || typeof sidebar.updateTab !== 'function' || !tab || !tab.id) return;
        var wanted = remoteOnly ? t('remoteTabTitle') : t('tabTitle');
        if (tab.title === wanted) return;
        try {
          sidebar.updateTab(tab.id, { title: wanted }, props.sessionId);
        } catch (error) { /* title refresh is cosmetic */ }
      }, []);

      var tabMeta = props.tab && props.tab.meta ? props.tab.meta : {};
      var pinnedLinkedId = tabMeta.linkedId ? String(tabMeta.linkedId) : '';
      var pinnedRemoteId = tabMeta.remoteId ? String(tabMeta.remoteId) : '';
      var sources = useMemo(function () {
        var pinned = remoteOnly ? pinnedRemoteId : pinnedLinkedId;
        var scopeKey = linkedScopeKey(scope && scope.cwd);
        var all = (remoteOnly ? (data.data.remotes || []) : (data.data.links || []));
        function pathOf(item) {
          return remoteOnly ? item.placeholderPath : item.localPath;
        }
        function toSource(item) {
          if (remoteOnly) {
            return {
              key: 'remote:' + item.id,
              kind: 'remote',
              id: item.id,
              name: item.name,
              localPath: null,
              placeholderPath: item.placeholderPath,
              remotePath: item.remotePath,
              hostId: item.hostId,
              host: item.host,
              username: item.username,
              hostName: item.hostName,
              mirror: false,
              status: item.status,
            };
          }
          return {
            key: 'linked:' + item.id,
            kind: 'linked',
            id: item.id,
            name: item.name,
            localPath: item.localPath,
            remotePath: item.remotePath,
            hostId: item.hostId,
            host: item.host,
            username: item.username,
            hostName: item.hostName,
            mirror: item.mirror,
            autoPush: item.autoPush,
            status: item.status,
          };
        }
        var matched = all.filter(function (item) {
          if (pinned) return String(item.id) === pinned;
          if (!scopeKey) return true;
          return linkedScopeKey(pathOf(item)) === scopeKey;
        });
        // 标签页也可能从起始页或设置页直接打开：当前会话不属于任何联动/远程工作区时，
        // 列出全部，而不是让标签页空着。
        return (matched.length === 0 && !pinned ? all : matched).map(toSource);
      }, [data.data.links, data.data.remotes, remoteOnly, scope && scope.cwd, pinnedLinkedId, pinnedRemoteId]);

      var selected = useMemo(function () {
        return sources.filter(function (source) { return source.key === selectedKey; })[0] || sources[0] || null;
      }, [sources, selectedKey]);

      useEffect(function () {
        if (sources.length === 0) {
          if (selectedKey !== '') setSelectedKey('');
          return;
        }
        var exists = sources.some(function (source) { return source.key === selectedKey; });
        if (!exists) setSelectedKey(sources[0].key);
      }, [sources.length, selectedKey]);

      // Reveal a chat artifact: the tab meta carries the path, and every new
      // reveal bumps revealAt so repeats still fire.
      var revealedRef = useRef('');
      useEffect(function () {
        var wanted = tabMeta.revealPath ? String(tabMeta.revealPath) : '';
        if (!wanted || !selected) return;
        var side = tabMeta.revealSide === 'local' && !remoteOnly ? 'local' : 'remote';
        // The claim names a workspace; acting before this panel shows that one
        // would open the file against another root and burn the reveal, because
        // the folder is not under the tree on screen.
        var plan = revealPlan({
          side: side,
          root: side === 'local' ? selected.localPath : selected.remotePath,
          path: wanted,
          kind: tabMeta.revealKind,
        });
        if (!plan) return;
        var stamp = String(tabMeta.revealAt || '') + ':' + wanted + ':' + String(tabMeta.revealKind || '') + ':' + selected.key;
        if (revealedRef.current === stamp) return;
        revealedRef.current = stamp;
        // A file link has to land in the tree as well, not only in its own tab:
        // the row appears once its folder is expanded and listed, which is how
        // a remote workspace shows where the opened file actually lives.
        if (plan.dirPath) setRevealDir({ side: side, path: plan.dirPath, at: Date.now() });
        if (plan.openFile) openInternalFile(side, wanted, { pinned: true });
      }, [tabMeta.revealPath, tabMeta.revealAt, tabMeta.revealSide, tabMeta.revealKind, selected && selected.key]);

      var scopeRef = selected ? sourceScopeOf(selected) : null;

      // Free space on the remote volume: fetched once per workspace and again
      // whenever the tree refreshes (`version` bumps inside refreshTree()), so
      // the number does not go stale while the panel stays open (D4).
      var diskState = useState(null);
      var disk = diskState[0];
      var setDisk = diskState[1];
      var diskHostId = selected && selected.hostId ? selected.hostId : '';
      var diskPath = selected && selected.remotePath ? selected.remotePath : '';
      useEffect(function () {
        if (!diskHostId) { setDisk(null); return; }
        var alive = true;
        apiCall('hosts.df', { hostId: diskHostId, path: diskPath || undefined }).then(function (result) {
          if (alive) setDisk(result && result.disk ? result.disk : null);
        }).catch(function () { if (alive) setDisk(null); });
        return function () { alive = false; };
      }, [diskHostId, diskPath, version]);

      // autoPush is host-side and silent, so surface it here: the per-workspace
      // switch state (0.24.0) plus the newest push from the transfer history.
      var autoPushState = useState(null);
      var autoPush = autoPushState[0];
      var setAutoPush = autoPushState[1];
      useEffect(function () {
        var alive = true;
        function load() {
          apiCall('transfer.history', {}).catch(function () { return { entries: [] }; }).then(function (result) {
            if (!alive) return;
            var entries = (result && result.entries) || [];
            var lastPush = null;
            for (var index = 0; index < entries.length; index += 1) {
              if (entries[index] && entries[index].kind === 'push') { lastPush = entries[index]; break; }
            }
            var config = (selected && selected.autoPush) || null;
            setAutoPush({
              enabled: Boolean(config && config.enabled === true),
              debounceMs: (config && config.debounceMs) || 1500,
              lastPushAt: lastPush ? lastPush.at : null,
            });
          }).catch(function () { if (alive) setAutoPush(null); });
        }
        load();
        var timer = setInterval(load, 15000);
        if (timer && typeof timer.unref === 'function') timer.unref();
        return function () { alive = false; clearInterval(timer); };
      }, [selected && selected.key, selected && selected.autoPush]);

      // Same idea as the trees: the tab strip outlives this component only if it
      // is remembered per session.
      var paneSessionKey = String(props.sessionId || '').replace(/^session-/, '')
        || String(pinnedLinkedId || pinnedRemoteId || '') || 'pane';
        var paneMemoryKey = [paneSessionKey, remoteOnly ? 'remote' : 'linked', pinnedLinkedId, pinnedRemoteId].join('|');
      var rememberedPane = recallPanel(paneMemoryKey) || recallPaneTabs(paneMemoryKey) || {};
      var openFilesState = useState(function () {
        return Array.isArray(rememberedPane.openFiles) ? rememberedPane.openFiles.slice() : [];
      });
      var openFiles = openFilesState[0];
      var setOpenFiles = openFilesState[1];
      var activeFileKeyState = useState(function () {
        return typeof rememberedPane.activeFileKey === 'string' ? rememberedPane.activeFileKey : '';
      });
      var activeFileKey = activeFileKeyState[0];
      var setActiveFileKey = activeFileKeyState[1];

      useEffect(function () {
        rememberPanel(paneMemoryKey, { openFiles: openFiles, activeFileKey: activeFileKey });
        rememberPaneTabs(paneMemoryKey, openFiles, activeFileKey);
      }, [openFiles, activeFileKey]);
      var directoryOpenState = useState(true);
      var directoryOpen = directoryOpenState[0];
      var setDirectoryOpen = directoryOpenState[1];
      var directoryWidthState = useState(function () {
        try {
          var saved = parseInt(window.localStorage.getItem('dsh-linked-workspace:directory-width'), 10);
          return saved >= 240 && saved <= 900 ? saved : 300;
        } catch (error) { return 300; }
      });
      var directoryWidth = directoryWidthState[0];
      var setDirectoryWidth = directoryWidthState[1];
      var directoryWidthRef = useRef(directoryWidth);
      var workbenchRef = useRef(null);
      var localTickState = useState(0);
      var localTick = localTickState[0];
      var setLocalTick = localTickState[1];
      var treeForceState = useState(0);
      var treeForceTick = treeForceState[0];
      var setTreeForceTick = treeForceState[1];

      // Claims and refreshes come from outside this component; keep the trees in sync.
      useEffect(function () {
        var refresh = function () { forceRefreshTrees(); bumpVersion(function (value) { return value + 1; }); };
        var hidden = function (value) { setShowHidden(value); };
        panelRefreshListeners.add(refresh);
        showHiddenListeners.add(hidden);
        return function () {
          panelRefreshListeners.delete(refresh);
          showHiddenListeners.delete(hidden);
        };
      }, []);
      // F1: a folder link asks the trees to open the way down to that folder.
      var revealDirState = useState(null);
      var revealDir = revealDirState[0];
      var setRevealDir = revealDirState[1];

      // D4: a claim asks for its folder to be opened in the tree once the
      // refreshed listing has arrived, so a file in a never-listed folder lands
      // on screen without a second click.
      useEffect(function () {
        var listener = function (side, dirPath) {
          setRevealDir({ side: side === 'local' ? 'local' : 'remote', path: dirPath, at: Date.now() });
        };
        revealListeners.add(listener);
        return function () { revealListeners.delete(listener); };
      }, []);
      var fileDirtyState = useState({});
      var fileDirty = fileDirtyState[0];
      var setFileDirty = fileDirtyState[1];

      // Closing the browser tab or reloading the page would silently drop
      // unsaved edits: ask for confirmation while any open file is dirty.
      useEffect(function () {
        var dirty = openFiles.some(function (file) { return Boolean(fileDirty[file.key]); });
        if (!dirty) return undefined;
        function onBeforeUnload(event) {
          event.preventDefault();
          event.returnValue = '';
          return '';
        }
        window.addEventListener('beforeunload', onBeforeUnload);
        return function () { window.removeEventListener('beforeunload', onBeforeUnload); };
      }, [openFiles, fileDirty]);
      var saveHandlersRef = useRef({});
      var directoryTabId = props.tab && props.tab.id;

      useEffect(function () {
        directoryWidthRef.current = directoryWidth;
        try { window.localStorage.setItem('dsh-linked-workspace:directory-width', String(directoryWidth)); } catch (error) { /* storage unavailable */ }
      }, [directoryWidth]);

      useEffect(function () {
        if (!directoryOpen) return undefined;
        var bump = function () {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          setLocalTick(function (value) { return value + 1; });
        };
        var timer = setInterval(bump, 4000);
        if (timer && typeof timer.unref === 'function') timer.unref();
        window.addEventListener('focus', bump);
        return function () {
          clearInterval(timer);
          window.removeEventListener('focus', bump);
        };
      }, [directoryOpen, selectedKey]);

      // A rename or delete made anywhere else (an agent session, another window)
      // bumps the Host's listings counter. Following it keeps the tree honest
      // without polling every directory: meta.info answers from memory, no SSH.
      useEffect(function () {
        if (!directoryOpen) return undefined;
        var last = null;
        var timer = setInterval(function () {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          apiCall('meta.info', {}).then(function (info) {
            var value = info && typeof info.listings === 'number' ? info.listings : null;
            if (value === null) return; // older Host without the counter
            if (last === null) { last = value; return; }
            if (value !== last) { last = value; forceRefreshTrees(); }
          }).catch(function () { /* meta.info is best effort */ });
        }, 5000);
        if (timer && typeof timer.unref === 'function') timer.unref();
        return function () { clearInterval(timer); };
      }, [directoryOpen]);

      function beginResize(event) {
        if (event.button !== undefined && event.button !== 0) return;
        event.preventDefault();
        var startX = event.clientX;
        var startWidth = directoryWidthRef.current;
        var workbench = workbenchRef.current;
        var maxWidth = workbench ? Math.max(260, workbench.clientWidth - 320) : 720;
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
        function move(moveEvent) {
          var next = Math.max(240, Math.min(maxWidth, startWidth + (startX - moveEvent.clientX)));
          setDirectoryWidth(next);
        }
        function finish() {
          document.removeEventListener('pointermove', move);
          document.removeEventListener('pointerup', finish);
          document.removeEventListener('pointercancel', finish);
          document.body.style.cursor = '';
          document.body.style.userSelect = '';
        }
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', finish);
        document.addEventListener('pointercancel', finish);
      }
      function restoreDirectoryTab() {
        if (!sidebar || typeof sidebar.activateTab !== 'function' || !directoryTabId) return;
        setTimeout(function () {
          try { sidebar.activateTab(directoryTabId, scope); } catch (error) { /* cosmetic */ }
        }, 0);
      }

      useEffect(function () {
        return function () { if (noticeTimer.current) clearTimeout(noticeTimer.current); };
      }, []);

      function showNotice(kind, text) {
        if (noticeTimer.current) clearTimeout(noticeTimer.current);
        setNotice({ kind: kind, text: text });
        // Errors stay until dismissed: they can carry a whole SSH message and
        // the user may want to read or copy it.
        if (kind === 'error') return;
        noticeTimer.current = setTimeout(function () { setNotice(null); }, 4200);
      }

      // Everything that changes the tree comes through here: the toolbar button,
      // every mutation this panel makes, and the listings counter below. Bumping
      // the tree epoch drops the remembered listings first, so a rename made in
      // another session cannot leave a phantom row behind.
      function forceRefreshTrees() {
        rowStatCache.clear();
        setTreeForceTick(function (value) { return value + 1; });
      }

      function refreshAll() {
        forceRefreshTrees();
        bumpVersion(function (value) { return value + 1; });
        data.reload();
      }

      function refreshTree() {
        clearStaleError();
        forceRefreshTrees();
        bumpVersion(function (value) { return value + 1; });
        data.reload();
      }

      function openCompare(path) {
        if (!selected) return;
        setDialog({ kind: 'compare', loading: true, error: '', data: null });
        apiCall('fs.compare', Object.assign({ path: path }, scopeParams(scopeRef))).then(function (result) {
          setDialog({
            kind: 'compare', loading: false, error: '',
            data: result, root: result.path, localPath: result.localPath,
          });
        }).catch(function (error) {
          setDialog({ kind: 'compare', loading: false, error: t('compareFailed') + '：' + messageOf(error, t, locale), data: null });
        });
      }

      function updateOpenMode(next) {
        apiCall('settings.update', { fileOpenMode: next }).then(function (result) {
          runtimeSettings.apply({ fileOpenMode: result && result.fileOpenMode ? result.fileOpenMode : next });
          showNotice('success', t('openModeSaved'));
        }).catch(function (error) {
          showNotice('error', messageOf(error, t, locale));
        });
      }

      function activeTabSessionId() {
        try {
          var snapshot = typeof sidebar.getSnapshot === 'function' ? sidebar.getSnapshot() : null;
          return snapshot && snapshot.sessionId ? String(snapshot.sessionId) : '';
        } catch (error) {
          return '';
        }
      }

      function openTerminal(side, atPath) {
        if (!selected) return;
        if (side === 'local' && selected.kind !== 'linked') {
          showNotice('info', t('localSideMissing'));
          return;
        }
        var request = Object.assign({ side: side }, scopeParams(selected));
        if (typeof atPath === 'string' && atPath !== '') request.path = atPath;
        apiCall('terminal.open', request).then(function () {
          showNotice('success', t('terminalOpened'));
        }).catch(function (error) {
          showNotice('error', t('terminalOpenFailed') + '：' + messageOf(error, t, locale));
        });
      }

      function pinByMode(side, filePath) {
        var mode = settings.fileOpenMode || 'editor';
        if (mode !== 'editor') return;
        openByMode(side, filePath, { pinned: true, preview: false });
      }

      // A link inside the preview resolves against the file that holds it, and
      // only opens when it stays inside this workspace.
      function openPreviewLink(href, options) {
        if (!selected) return;
        var file = openFiles.filter(function (item) { return item.key === activeFileKey; })[0];
        if (!file) return;
        var side = file.side;
        var root = side === 'remote' ? String(selected.remotePath || '') : String(selected.localPath || '');
        var resolved = resolveLinkTarget(file.path, href);
        if (!resolved) return;
        // F1: a folder link is not a failure, it is a place. Expand the tree down
        // to it and locate the row, then say why nothing was opened.
        if (/[\\/]$/.test(resolved)) {
          if (isInsideRoot(root, resolved)) setRevealDir({ side: side, path: resolved, at: Date.now() });
          showNotice('info', t('linkFolder', { path: resolved }));
          return;
        }
        if (!isInsideRoot(root, resolved)) { showNotice('info', t('linkOutside', { path: resolved })); return; }
        // "sub" without a trailing slash may still be a folder, and the separator
        // alone cannot tell. Ask the host before opening a tab that could only
        // fail with "is a directory".
        var probe = side === 'local'
          ? apiCall('local.stat', { path: resolved })
          : apiCall('fs.stat', Object.assign({}, scopeParams(scopeRef), { path: resolved }));
        probe.then(function (result) {
          var type = result && result.type ? String(result.type) : '';
          if (type === 'dir' || type === 'directory') {
            setRevealDir({ side: side, path: resolved, at: Date.now() });
            showNotice('info', t('linkFolder', { path: resolved }));
            return;
          }
          // F2: Ctrl/⌘-click asks for both documents at once, which only a sidebar
          // tab can give: the pane shows one file at a time.
          if (options && options.newTab && openInSidebarTab(side, resolved)) return;
          openByMode(side, resolved);
        }, function (error) {
          showNotice('error', t('openFailed') + '：' + messageOf(error, t, locale));
        });
      }

      // F2: a second view of the same workspace, opened from a link.
      function openInSidebarTab(side, filePath) {
        var service = sidebarService(ctx);
        if (!service) return false;
        if (side === 'remote') {
          return Boolean(selected) && openRemoteFileTab(service, props.scope, selected, filePath);
        }
        if (typeof service.openFile === 'function') {
          try { service.openFile(props.scope, filePath, basename(filePath)); return true; } catch (error) { return false; }
        }
        return false;
      }

      function openByMode(side, filePath, options) {
        if (!selected || !filePath) return;
        clearStaleError();
        if (side === 'remote' || side === 'local') rememberRecentFile(side, filePath);
        var openMode = settings.fileOpenMode || 'editor';
        if (openMode === 'copy') {
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(filePath).then(function () { showNotice('success', t('copyPathDone')); }).catch(function () {});
            }
          } catch (error) { /* clipboard unavailable */ }
          return;
        }
        if (openMode === 'system') {
          var method = side === 'remote' ? 'fs.openExternal' : 'local.openExternal';
          var params = side === 'remote' ? Object.assign({ path: filePath }, scopeParams(scopeRef)) : { path: filePath };
          apiCall(method, params).catch(function (error) {
            showNotice('error', t('openFailed') + '：' + messageOf(error, t, locale));
          });
          return;
        }
        openInternalFile(side, filePath, options || { pinned: true });
      }

      // Windows and macOS resolve paths case-insensitively, so one file can reach
      // us as "pics/note.md" from one link and "PICS/note.md" from another; both
      // used to become their own tab. Normalise the local side only — the remote
      // side is POSIX, where case is meaningful.
      function panelFileKey(side, filePath) {
        var path = String(filePath || '');
        if (side !== 'remote') {
          if (path.indexOf('\\') >= 0 || /^[a-zA-Z]:[\\/]/.test(path)) path = path.replace(/\//g, '\\');
          path = path.toLowerCase();
        }
        return side + ':' + (side === 'remote' ? scopeKeyOf(scopeRef) : 'local') + ':' + path;
      }

      function openInternalFile(side, filePath, options) {
        var opts = options || { pinned: true };
        // Chat links and search hits land here, not in openByMode, so the recent list
        // has to be fed from this single place as well.
        if (side === 'remote' || side === 'local') rememberRecentFile(side, filePath);
        var key = panelFileKey(side, filePath);
        setOpenFiles(function (previous) {
          var existing = previous.filter(function (file) { return file.key === key; })[0];
          if (existing) {
            var wanted = Number(opts.line) || 0;
            if (wanted > 0 && existing.line !== wanted) {
              // Re-opening the same file from another hit must move the caret,
              // so the line travels with the tab instead of being dropped.
              return previous.map(function (file) { return file.key === key ? Object.assign({}, file, { line: wanted, pinned: Boolean(opts.pinned) || file.pinned }) : file; });
            }
            if (opts.pinned && !existing.pinned) {
              return previous.map(function (file) { return file.key === key ? Object.assign({}, file, { pinned: true }) : file; });
            }
            return previous;
          }
          if (opts.preview === true) {
            var activeIndex = -1;
            previous.forEach(function (file, index) { if (file.key === activeFileKey) activeIndex = index; });
            if (activeIndex >= 0) {
              var active = previous[activeIndex];
              if (!active.pinned && !fileDirty[active.key]) {
                var replaced = previous.slice();
                replaced[activeIndex] = { key: key, side: side, path: filePath, name: basename(filePath), pinned: false, line: Number(opts.line) || 0 };
                setFileDirty(function (dirtyMap) { var copy = Object.assign({}, dirtyMap); delete copy[active.key]; return copy; });
                return replaced;
              }
            }
          }
          return previous.concat([{ key: key, side: side, path: filePath, name: basename(filePath), pinned: Boolean(opts.pinned), line: Number(opts.line) || 0 }]);
        });
        setActiveFileKey(key);
        setDirectoryOpen(true);
      }

      // A file read came back FS_NOT_FOUND: the tab was restored from a listing
      // that has since changed. Close it and re-read the tree instead of leaving
      // a tab that can only fail.
      function dropOpenFile(side, filePath) {
        var key = panelFileKey(side, filePath);
        setOpenFiles(function (previous) {
          return previous.filter(function (file) { return file.key !== key; });
        });
        setFileDirty(function (dirtyMap) {
          if (!dirtyMap[key]) return dirtyMap;
          var copy = Object.assign({}, dirtyMap);
          delete copy[key];
          return copy;
        });
        showNotice('info', t('fileGone'));
        forceRefreshTrees();
      }

      // A pane tab keeps its file open for the whole session, so a rename on the
      // other side leaves it pointing at a path that no longer exists (the
      // 0.27.1 report: the tree still listed the old name and clicking it opened
      // a tab that could only fail with lstat). Re-stat the open pane files
      // whenever the trees are force-refreshed and drop the ones that are gone,
      // so the panel heals itself instead of waiting for a read to fail.
      useEffect(function () {
        slotFullNotice = function () {
          showNotice('info', t('tabsFull', { count: String(FILE_SLOT_COUNT) }));
        };
        return function () { slotFullNotice = null; };
      }, [t, locale]);

      var openFileKeys = openFiles.map(function (file) { return file.key; }).join('|');
      var staleProbeRef = useRef(0);
      function probeOpenFiles() {
        var cancelled = false;
        openFiles.forEach(function (file) {
          var probe = file.side === 'local'
            ? apiCall('local.stat', { path: file.path })
            : (selected ? apiCall('fs.stat', Object.assign({}, scopeParams(selected), { path: file.path })) : null);
          if (!probe) return;
          probe.then(function () { return null; }, function (error) {
            if (cancelled || !error || error.code !== 'FS_NOT_FOUND') return;
            dropOpenFile(file.side, file.path);
          });
        });
        return function () { cancelled = true; };
      }
      // A mutation made through the plugin (or the refresh button) is worth an
      // immediate check; an outside change only needs to be caught eventually, so
      // the periodic tree tick is throttled to keep the host quiet.
      useEffect(function () {
        if (!treeForceTick || openFiles.length === 0) return undefined;
        staleProbeRef.current = Date.now();
        return probeOpenFiles();
      }, [treeForceTick, openFileKeys]);
      useEffect(function () {
        if (!localTick || openFiles.length === 0) return undefined;
        var now = Date.now();
        if (now - staleProbeRef.current < 10000) return undefined;
        staleProbeRef.current = now;
        return probeOpenFiles();
      }, [localTick, openFileKeys]);

      function closeInternalFile(key) {
        setOpenFiles(function (previous) {
          var next = previous.filter(function (file) { return file.key !== key; });
          setFileDirty(function (dirtyMap) { var copy = Object.assign({}, dirtyMap); delete copy[key]; return copy; });
          delete saveHandlersRef.current[key];
          if (activeFileKey === key) setActiveFileKey(next.length > 0 ? next[next.length - 1].key : '');
          return next;
        });
      }

      // F2: close every tab except one (or all) in a single action. Files with
      // unsaved edits stay open �?dropping them silently would lose the work.
      function closeCleanFiles(keepKey) {
        var survivors = openFiles.filter(function (file) {
          if (keepKey !== '' && file.key === keepKey) return true;
          return Boolean(fileDirty[file.key]);
        });
        setOpenFiles(survivors);
        var stillOpen = survivors.filter(function (file) { return file.key === activeFileKey; }).length > 0;
        if (!stillOpen) setActiveFileKey(survivors.length > 0 ? survivors[survivors.length - 1].key : '');
      }

      function requestCloseInternalFile(key) {
        if (!fileDirty[key]) { closeInternalFile(key); return; }
        var file = openFiles.filter(function (entry) { return entry.key === key; })[0];
        setDialog({ kind: 'closeDirty', key: key, name: file ? file.name : '' });
      }

      function saveAndCloseInternalFile(key) {
        var handler = saveHandlersRef.current[key];
        setDialog(null);
        if (!handler) { closeInternalFile(key); return; }
        handler().then(function (ok) {
          if (ok) closeInternalFile(key);
          else showNotice('error', t('saveFailed'));
        });
      }

      useEffect(function () {
        function onKey(event) {
          var mod = event.ctrlKey || event.metaKey;
          if (!mod) return;
          var key = String(event.key || '').toLowerCase();
          if (key === 'w') {
            if (!activeFileKey) return;
            event.preventDefault();
            event.stopPropagation();
            requestCloseInternalFile(activeFileKey);
            return;
          }
          if (key === 'tab') {
            if (openFiles.length < 2) return;
            event.preventDefault();
            event.stopPropagation();
            var index = -1;
            openFiles.forEach(function (file, i) { if (file.key === activeFileKey) index = i; });
            var step = event.shiftKey ? -1 : 1;
            var nextIndex = (index + step + openFiles.length) % openFiles.length;
            setActiveFileKey(openFiles[nextIndex].key);
            return;
          }
          if (key === 'b') {
            event.preventDefault();
            event.stopPropagation();
            setDirectoryOpen(function (open) { return !open; });
            return;
          }
          if (key === 'f' && event.shiftKey) {
            event.preventDefault();
            event.stopPropagation();
            setSearchOpen(true);
          }
        }
        window.addEventListener('keydown', onKey, true);
        return function () { window.removeEventListener('keydown', onKey, true); };
      }, [activeFileKey, openFiles, directoryOpen]);

      function closeContextMenu() { setCtxMenu(null); }

      function closeTabMenu() {
        setTabMenu(null);
        if (typeof window === 'undefined' || typeof document === 'undefined') return;
        window.requestAnimationFrame(function () {
          var active = document.querySelector('.rw-file-tabs-scroll .rw-file-tab.is-on')
            || document.querySelector('.rw-file-tabs-scroll .rw-file-tab');
          if (active && typeof active.focus === 'function') active.focus();
        });
      }

      function openTabMenuAt(fileKey, x, y) {
        setTabMenu({ key: fileKey, x: x, y: y });
      }

      function openTabMenu(fileKey, event) {
        event.preventDefault();
        event.stopPropagation();
        openTabMenuAt(fileKey, event.clientX, event.clientY);
      }

      function focusTabByKey(key) {
        if (typeof document === 'undefined') return;
        var nodes = document.querySelectorAll('.rw-file-tabs-scroll .rw-file-tab');
        for (var index = 0; index < nodes.length; index += 1) {
          if (nodes[index].getAttribute('data-file-key') === key && typeof nodes[index].focus === 'function') {
            nodes[index].focus();
            break;
          }
        }
      }

      function focusActiveTab() {
        if (typeof document === 'undefined') return;
        var active = document.querySelector('.rw-file-tabs-scroll .rw-file-tab.is-on')
          || document.querySelector('.rw-file-tabs-scroll .rw-file-tab');
        if (active && typeof active.focus === 'function') active.focus();
      }

      function handleTabKeys(event, fileKey) {
        if (event.target !== event.currentTarget) return;
        var key = event.key;
        var count = openFiles.length;
        if (key === 'ArrowRight' || key === 'ArrowLeft' || key === 'Home' || key === 'End') {
          if (count < 2) return;
          event.preventDefault();
          event.stopPropagation();
          var index = -1;
          openFiles.forEach(function (entry, i) { if (entry.key === fileKey) index = i; });
          var nextIndex = key === 'Home' ? 0
            : key === 'End' ? count - 1
              : (index + (key === 'ArrowRight' ? 1 : -1) + count) % count;
          var nextKey = openFiles[nextIndex].key;
          setActiveFileKey(nextKey);
          window.requestAnimationFrame(function () { focusTabByKey(nextKey); });
          return;
        }
        if (key === 'Enter' || key === ' ' || key === 'Spacebar') {
          event.preventDefault();
          event.stopPropagation();
          setActiveFileKey(fileKey);
          return;
        }
        if (key === 'Delete' || key === 'Backspace') {
          event.preventDefault();
          event.stopPropagation();
          var dirty = Boolean(fileDirty[fileKey]);
          requestCloseInternalFile(fileKey);
          if (!dirty) window.requestAnimationFrame(focusActiveTab);
          return;
        }
        if ((key === 'F10' && event.shiftKey) || key === 'ContextMenu') {
          event.preventDefault();
          event.stopPropagation();
          var rect = typeof event.currentTarget.getBoundingClientRect === 'function'
            ? event.currentTarget.getBoundingClientRect()
            : null;
          openTabMenuAt(fileKey, rect ? rect.left : 8, rect ? rect.bottom : 8);
        }
      }

      // Both entries keep a tab with unsaved edits open, so an entry is disabled
      // exactly when it has nothing left to close; the greyed line below them
      // names the tabs that survive, which is why the action closed nothing.
      function buildTabMenuItems(keepKey) {
        var clean = openFiles.filter(function (file) { return !fileDirty[file.key]; });
        var others = clean.filter(function (file) { return file.key !== keepKey; });
        var dirty = openFiles.filter(function (file) { return Boolean(fileDirty[file.key]); });
        var items = [
          { label: t('closeOthers'), disabled: others.length === 0, onSelect: function () { closeCleanFiles(keepKey); } },
          { label: t('closeAllFiles'), disabled: clean.length === 0, onSelect: function () { closeCleanFiles(''); } },
        ];
        if (dirty.length > 0) {
          items.push({ separator: true });
          items.push({
            label: t('tabMenuUnsaved', { names: dirty.map(function (file) { return file.name; }).join(locale === 'zh' ? '、' : ', ') }),
            disabled: true,
            onSelect: function () {},
          });
        }
        return items;
      }

      function openContextMenu(side, info) {
        setCtxMenu({
          side: side,
          path: info.path,
          name: info.name,
          isDir: Boolean(info.isDir),
          x: info.event ? info.event.clientX : 40,
          y: info.event ? info.event.clientY : 40,
        });
      }

      function noticeError(error) {
        showNotice('error', t('actionFailed') + '：' + messageOf(error, t, locale));
      }

      // Errors stay on screen until the user closes them, so anything that
      // navigates or starts a new job drops the old one first.
      function clearStaleError() {
        setNotice(function (previous) {
          return previous && previous.kind === 'error' ? null : previous;
        });
      }

      // Ctrl/Cmd-click toggles an entry in the multi-selection; a plain click
      // collapses the selection to that entry (Shift extends it).
      function updateSelection(side, info) {
        if (!info || typeof info.path !== 'string') return;
        var event = info.event;
        var entry = { side: side, path: info.path, name: info.name, isDir: Boolean(info.isDir) };
        setSelectedEntry(entry);
        var toggle = Boolean(event && (event.ctrlKey || event.metaKey));
        var extend = Boolean(event && event.shiftKey);
        if (extend) {
          var anchor = selectionAnchorRef.current;
          var siblings = Array.isArray(info.siblings) ? info.siblings : [];
          if (anchor && anchor.side === side && siblings.length > 0) {
            var anchorIndex = -1;
            var targetIndex = -1;
            siblings.forEach(function (item, index) {
              if (item.path === anchor.path) anchorIndex = index;
              if (item.path === info.path) targetIndex = index;
            });
            if (anchorIndex >= 0 && targetIndex >= 0) {
              var start = Math.min(anchorIndex, targetIndex);
              var end = Math.max(anchorIndex, targetIndex);
              setMulti(siblings.slice(start, end + 1).map(function (item) {
                return { side: side, path: item.path, name: item.name, isDir: Boolean(item.isDir) };
              }));
              return;
            }
          }
        }
        setMulti(function (previous) {
          var exists = previous.some(function (item) { return item.side === side && item.path === entry.path; });
          if (extend) return exists ? previous : previous.concat([entry]);
          if (toggle) {
            return exists
              ? previous.filter(function (item) { return !(item.side === side && item.path === entry.path); })
              : previous.concat([entry]);
          }
          return [entry];
        });
        if (!extend) selectionAnchorRef.current = toggle ? selectionAnchorRef.current : { side: side, path: info.path };
      }

      function selectedOn(side) {
        return multi.filter(function (item) { return item.side === side; });
      }

      function selectionFor(side) {
        var list = selectedOn(side);
        if (list.length > 0) return list;
        if (selectedEntry && selectedEntry.side === side) return [selectedEntry];
        return [];
      }

      function transferSelection() {
        var list = multi.length > 0 ? multi : (selectedEntry ? [selectedEntry] : []);
        list.forEach(function (item) { enqueueTransfer(item.side, item.path, item.name); });
      }

      function deleteSelection() {
        var list = multi.length > 0 ? multi : (selectedEntry ? [selectedEntry] : []);
        if (list.length === 0) return;
        setDialog({ kind: 'deleteMany', entries: list });
      }

      function copyPathToClipboard(text) {
        var value = String(text == null ? '' : text);
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(value).then(function () {
              showNotice('success', t('addressCopied', { address: value }));
            }).catch(function () {});
            return;
          }
        } catch (error) { /* clipboard unavailable */ }
      }

      /** Turn an absolute remote path into a workspace-relative one (for linked.plan). */
      function relativeToRemote(filePath) {
        var root = (selected && selected.remotePath) || '';
        var relative = String(filePath || '');
        if (root && relative.indexOf(root) === 0) relative = relative.slice(root.length);
        return relative.replace(/^\/+/, '');
      }

      /**
       * The row's address relative to the root of the tree it lives in: the local
       * root for the left tree, the remote root for the right one.
       */
      function relativeAddressOf(side, filePath) {
        var record = selected || {};
        var root = side === 'local' ? record.localPath : record.remotePath;
        var text = String(filePath == null ? '' : filePath).replace(/\\/g, '/');
        var base = String(root == null ? '' : root).replace(/\\/g, '/').replace(/\/+$/, '');
        if (base !== '' && (text === base || text.indexOf(base + '/') === 0)) {
          return text.slice(base.length).replace(/^\/+/, '');
        }
        return text.replace(/^\/+/, '');
      }

      function copyRelativeAddress(side, filePath) {
        copyPathToClipboard(relativeAddressOf(side, filePath));
      }

      function copyAbsoluteAddress(filePath) {
        copyPathToClipboard(String(filePath == null ? '' : filePath));
      }

      /** Copy a ready-made ssh command that lands in the given remote directory. */
      function copySshCommand(dirPath) {
        var source = selected || {};
        var target = source.hostName
          ? source.hostName
          : (source.username ? source.username + '@' : '') + (source.host || '');
        if (!target) return;
        var command = 'ssh ' + target + " -t 'cd " + String(dirPath).replace(/'/g, "'\\''") + " && exec $SHELL -l'";
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(command).then(function () { showNotice('success', t('sshCopied')); }).catch(function () {});
            return;
          }
        } catch (error) { /* clipboard unavailable */ }
      }

      function enqueueTransfer(side, filePath, name) {
        var entry = {
          id: String(Date.now()) + Math.random().toString(16).slice(2),
          jobId: 'job-' + String(Date.now()) + '-' + Math.random().toString(16).slice(2, 8),
          side: side || 'remote',
          path: filePath,
          label: name,
          state: 'queued',
          files: 0,
          bytes: 0,
          message: t('queueQueued'),
        };
        queueRef.current = queueRef.current.concat([entry]);
        setQueueList(queueRef.current.slice());
        pumpQueue();
      }

      /** Ask the Host to stop a running transfer after the current file. */
      function cancelTransfer(entry) {
        if (!entry || !entry.jobId) return;
        entry.cancelling = true;
        entry.message = t('queueCancelling');
        setQueueList(queueRef.current.slice());
        apiCall('fs.transferCancel', { jobId: entry.jobId }).catch(function () { /* the transfer may be over */ });
      }

      function pumpQueue() {
        if (queueRunning.current) return;
        var next = queueRef.current.filter(function (entry) { return entry.state === 'queued'; })[0];
        if (!next) return;
        queueRunning.current = true;
        next.state = 'running';
        next.files = 0;
        next.bytes = 0;
        next.message = t('queueRunning');
        next.startedAt = Date.now();
        setQueueList(queueRef.current.slice());
        // Poll the Host while the transfer runs: a folder can take minutes and
        // the row otherwise sits on “running” with no evidence of progress.
        var poll = setInterval(function () {
          apiCall('fs.transferProgress', { jobId: next.jobId }).then(function (result) {
            var job = result && result.job;
            if (!job || next.state !== 'running') return;
            next.files = job.files;
            next.bytes = job.bytes;
            var span = (Date.now() - (next.startedAt || Date.now())) / 1000;
            next.message = t('queueProgress', { files: job.files, size: formatBytes(job.bytes) })
              + (span >= 1 && job.bytes > 0 ? ' · ' + formatBytes(job.bytes / span) + '/s' : '');
            setQueueList(queueRef.current.slice());
          }).catch(function () { /* progress is best-effort */ });
        }, 700);
        apiCall('fs.transfer', Object.assign({ side: next.side || 'remote', path: next.path, jobId: next.jobId }, scopeParams(scopeRef))).then(function (result) {
          next.state = 'done';
          next.message = t('transferDone', { files: result.files, size: formatBytes(result.bytes) }) + (result.truncated ? t('transferTruncated') : '');
          showNotice('success', next.message);
          refreshTree();
        }).catch(function (error) {
          var cancelled = error && error.code === 'CANCELLED';
          next.state = cancelled ? 'cancelled' : 'error';
          next.message = cancelled ? t('queueCancelled', { files: next.files }) : messageOf(error, t, locale);
        }).then(function () {
          clearInterval(poll);
          next.cancelling = false;
          setQueueList(queueRef.current.slice());
          queueRunning.current = false;
          pumpQueue();
        });
      }

      function downloadSuffix(result) {
        var text = '';
        if (result.truncated) text += ' · ' + t('downloadTruncated');
        if (result.skipped) text += ' · ' + t('downloadSkipped', { count: result.skipped });
        return text;
      }

      function downloadEntry(entry) {
        return apiCall('fs.download', Object.assign({ path: entry.path, targetDir: entry.targetDir }, scopeParams(scopeRef))).then(function (result) {
          var files = typeof result.files === 'number' ? result.files : 1;
          var bytes = typeof result.bytes === 'number' ? result.bytes : 0;
          var summary = result.files === 1 && !result.truncated
            ? t('downloadDone', { path: result.path })
            : t('downloadManyDone', { count: 1, files: files, size: formatBytes(bytes) }) + ' · ' + t('downloadDone', { path: result.path });
          var kind = result.truncated || result.skipped ? 'warn' : 'success';
          showNotice(kind, summary + downloadSuffix(result));
          return result;
        }).catch(noticeError);
      }

      /** Download several selected remote entries one after another. */
      function downloadSelected(entries) {
        var batch = (entries || []).filter(function (item) { return item.side === 'remote'; });
        if (batch.length === 0) return;
        var files = 0;
        var bytes = 0;
        var skipped = 0;
        var truncated = 0;
        var failed = 0;
        var chain = Promise.resolve();
        batch.forEach(function (item) {
          chain = chain.then(function () {
            return apiCall('fs.download', Object.assign({ path: item.path }, scopeParams(scopeRef))).then(function (result) {
              files += typeof result.files === 'number' ? result.files : 1;
              bytes += typeof result.bytes === 'number' ? result.bytes : 0;
              skipped += result.skipped || 0;
              if (result.truncated) truncated += 1;
            }).catch(function () { failed += 1; });
          });
        });
        chain.then(function () {
          var text = t('downloadManyDone', { count: batch.length, files: files, size: formatBytes(bytes) });
          if (truncated) text += ' · ' + t('downloadTruncated');
          if (skipped) text += ' · ' + t('downloadSkipped', { count: skipped });
          if (failed) text += ' · ' + t('downloadFailed', { count: failed });
          showNotice(truncated || skipped || failed ? 'warn' : 'success', text);
        });
      }

      /** Offer to delete every link in one folder whose target is gone. */
      function pruneBrokenLinks(side, dirPath) {
        var request = side === 'local'
          ? apiCall('local.list', { path: dirPath, limit: TREE_PAGE_MAX })
          : apiCall('fs.list', Object.assign({ path: dirPath, limit: TREE_PAGE_MAX }, scopeParams(scopeRef)));
        request.then(function (result) {
          var broken = (result.entries || []).filter(function (entry) { return rowIsBrokenLink(entry); });
          if (broken.length === 0) {
            showNotice('info', t('pruneBrokenNone'));
            return;
          }
          setDialog({
            kind: 'deleteMany',
            entries: broken.map(function (entry) { return { side: side, path: entry.path, name: entry.name, isDir: false }; }),
          });
        }).catch(noticeError);
      }

      /**
       * Open the diff preview. `paths` narrows both the preview and the push to
       * a file or a folder (the server matches a folder as a prefix, so what the
       * dialog shows is exactly what gets pushed).
       */
      function openSyncPlan(paths, maxFiles) {
        var scope = sourceScopeOf(selected);
        if (!scope || scope.kind !== 'linked') return;
        var limit = maxFiles || 2000;
        apiCall('linked.plan', { id: scope.id, maxFiles: limit }).then(function (plan) {
          var narrowed = restrictPlan(plan, paths, removedRemotely.current);
          setDialog({
            kind: 'syncPlan',
            plan: narrowed,
            paths: Array.isArray(paths) && paths.length > 0 ? paths : null,
            maxFiles: limit,
            busy: false,
            message: '',
          });
        }).catch(noticeError);
      }

      /**
       * Keep only the plan rows that live inside `paths` (files or folders).
       * Rows the user deleted from the remote side are dropped too: the push
       * baseline still lists them, so re-planning would show them again.
       */
      function restrictPlan(plan, paths, deleted) {
        var prefixes = Array.isArray(paths) && paths.length > 0
          ? paths.map(function (item) { return String(item).replace(/^\/+/, '').replace(/\/+$/, ''); })
          : null;
        var gone = new Set(Array.isArray(deleted) ? deleted : []);
        var keep = function (item) {
          if (gone.has(item.relative)) return false;
          if (!prefixes) return true;
          return prefixes.some(function (prefix) {
            return item.relative === prefix || item.relative.indexOf(prefix + '/') === 0;
          });
        };
        var added = (plan.added || []).filter(keep);
        var changed = (plan.changed || []).filter(keep);
        return Object.assign({}, plan, {
          added: added,
          changed: changed,
          conflict: (plan.conflict || []).filter(keep),
          removed: (plan.removed || []).filter(keep),
          pending: added.length + changed.length,
        });
      }

      /** Delete the local-only leftovers from the remote side (the `removed` rows). */
      function deleteRemoteEntries(dialog, relatives) {
        var scope = sourceScopeOf(selected);
        var root = String((selected && selected.remotePath) || '').replace(/\/+$/, '');
        if (!scope || scope.kind !== 'linked' || root === '') return;
        var target = relatives.map(function (relative) {
          return root + '/' + String(relative).replace(/^\/+/, '');
        });
        Promise.all(target.map(function (filePath) {
          return apiCall('fs.delete', Object.assign({ path: filePath }, scopeParams(scope))).catch(function (error) {
            // Already gone on the remote side counts as done: the baseline can
            // list files that were removed outside the plugin.
            if (error && (error.code === 'FS_NOT_FOUND' || /ENOENT|No such file/i.test(String(error.message || '')))) {
              return { missing: true };
            }
            return { error: error };
          });
        })).then(function (results) {
          var failed = results.filter(function (item) { return item && item.error; }).length;
          var done = target.length - failed;
          if (failed === 0) {
            relatives.forEach(function (relative) { removedRemotely.current.add(relative); });
          }
          showNotice(failed === 0 ? 'success' : 'warn',
            failed === 0 ? t('syncDeleteRemoteDone', { count: done }) : t('syncDeleteRemoteFailed', { count: failed }));
          refreshTree();
          openSyncPlan(dialog.paths, dialog.maxFiles);
        });
      }

      /** Show the recent transfer / push history the host keeps on disk. */
      function openHistory() {
        apiCall('transfer.history', {}).then(function (result) {
          setDialog({ kind: 'history', entries: (result && result.entries) || [] });
        }).catch(noticeError);
      }

      /** Push the planned files back to the remote directory. */
      function pushPlan(plan, conflict, paths, maxFiles) {
        var scope = sourceScopeOf(selected);
        if (!scope || scope.kind !== 'linked') return;
        setDialog({
          kind: 'syncPlan', plan: plan, paths: paths || null, maxFiles: maxFiles || 2000,
          busy: true, message: t('syncPushing'),
        });
        var jobId = 'push-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
        var params = { id: scope.id, conflict: conflict, jobId: jobId };
        if (Array.isArray(paths) && paths.length > 0) params.paths = paths;
        apiCall('linked.push', params).then(function (result) {
          setDialog(null);
          var text = t('syncPushed', { pushed: result.pushed, skipped: result.skipped });
          if (result.conflictsLeft > 0) text += ' · ' + t('syncConflictLeft', { count: result.conflictsLeft });
          showNotice(result.pushed > 0 ? 'success' : 'warn', text);
          refreshTree();
        }).catch(function (error) {
          setDialog({
            kind: 'syncPlan', plan: plan, paths: paths || null, maxFiles: maxFiles || 2000,
            busy: false, message: messageOf(error, t, locale),
          });
        });
      }

      function editNotepad(side, filePath) {
        var method = side === 'remote' ? 'fs.edit' : 'local.edit';
        var params = side === 'remote'
          ? Object.assign({ path: filePath, app: 'notepad' }, scopeParams(scopeRef))
          : { path: filePath, app: 'notepad' };
        apiCall(method, params).catch(noticeError);
      }

      function pasteEntry(menu) {
        if (!clipboard) return;
        if (clipboard.side === 'remote') {
          apiCall('fs.copy', Object.assign({ path: clipboard.path, targetDir: menu.path }, scopeParams(scopeRef))).then(function () {
            showNotice('success', t('pasteDone'));
            refreshTree();
          }).catch(noticeError);
          return;
        }
        apiCall('local.copy', { path: clipboard.path, targetDir: menu.path }).then(function () {
          showNotice('success', t('pasteDone'));
          refreshTree();
        }).catch(noticeError);
      }

      function showProperties(side, targetPath) {
        var method = side === 'remote' ? 'fs.stat' : 'local.stat';
        var params = side === 'remote'
          ? Object.assign({ path: targetPath }, scopeParams(scopeRef))
          : { path: targetPath };
        apiCall(method, params).then(function (stat) {
          var stamp = typeof stat.mtime === 'number' ? stat.mtime : 0;
          if (stamp > 0 && stamp < 1e12) stamp *= 1000;
          setDialog({
            kind: 'props',
            title: t('propsTitle'),
            rows: [
              { key: 'name', label: t('propsName'), value: parentPathOf(targetPath, side) === targetPath ? targetPath : (targetPath.split(side === 'remote' ? '/' : '\\').pop() || targetPath) },
              { key: 'path', label: t('propsPath'), value: stat.path || targetPath },
              { key: 'type', label: t('propsType'), value: stat.type === 'dir' ? t('propsDir') : t('propsFile') },
              { key: 'size', label: t('propsSize'), value: stat.type === 'dir' ? '-' : formatBytes(stat.size || 0) },
              { key: 'mtime', label: t('propsMtime'), value: stamp > 0 ? new Date(stamp).toLocaleString() : '-' },
              { key: 'mode', label: t('propsMode'), value: formatFileMode(stat.mode) || '-' },
            ],
          });
        }).catch(noticeError);
      }

      function confirmDelete(entry) {
        var method = entry.side === 'remote' ? 'fs.delete' : 'local.delete';
        var params = entry.side === 'remote'
          ? Object.assign({ path: entry.path }, scopeParams(scopeRef))
          : { path: entry.path, root: selected.localPath };
        apiCall(method, params).then(function () {
          showNotice('success', t('deleteDone'));
          refreshTree();
        }).catch(noticeError);
      }

      function confirmDeleteMany(entries) {
        var list = Array.isArray(entries) ? entries : [];
        var failures = [];
        var chain = Promise.resolve();
        list.forEach(function (entry) {
          chain = chain.then(function () {
            var method = entry.side === 'remote' ? 'fs.delete' : 'local.delete';
            var params = entry.side === 'remote'
              ? Object.assign({ path: entry.path }, scopeParams(scopeRef))
              : { path: entry.path, root: selected.localPath };
            return apiCall(method, params).then(function () {
              setMulti(function (previous) {
                return previous.filter(function (item) { return !(item.side === entry.side && item.path === entry.path); });
              });
            }).catch(function (error) { failures.push(error); });
          });
        });
        chain.then(function () {
          if (failures.length > 0) showNotice('error', messageOf(failures[0], t, locale));
          else showNotice('success', t('deleteDone'));
          refreshTree();
        });
      }

      var DRAG_MIME = 'application/x-dsh-linked-entry';

      function beginDragRow(side, event, info) {
        if (!event.dataTransfer || !info) return;
        // Dragging one row of a multi-selection carries the whole selection, so
        // a single gesture can move or copy several entries at once.
        var picked = selectionFor(side).filter(function (item) {
          return item && typeof item.path === 'string';
        });
        var containsDragged = picked.some(function (item) { return item.path === info.path; });
        var entries = (containsDragged && picked.length > 1 ? picked : [{ path: info.path, name: info.name, isDir: Boolean(info.isDir) }])
          .map(function (item) {
            return { path: item.path, name: item.name, isDir: Boolean(item.isDir) };
          });
        try {
          event.dataTransfer.setData(DRAG_MIME, JSON.stringify({
            side: side, path: info.path, name: info.name, isDir: Boolean(info.isDir), entries: entries,
          }));
          event.dataTransfer.effectAllowed = 'copyMove';
        } catch (error) { /* drag payload unsupported */ }
      }

      // A drop that would replace an existing file asks first: file transfer is
      // destructive and previously overwrote the target silently.
      function openConflict(error, method, params) {
        if (!error || String(error.code || '') !== 'FS_EXISTS') return false;
        setDialog({ kind: 'conflict', message: messageOf(error, t, locale), method: method, params: params });
        return true;
      }

      function resolveConflict(choice) {
        var current = dialog;
        setDialog(null);
        if (!current || current.kind !== 'conflict' || choice === 'cancel') return;
        var params = Object.assign({}, current.params, { conflict: choice === 'overwrite' ? 'overwrite' : 'unique' });
        apiCall(current.method, params).then(function (result) {
          var skipped = Number(result && result.skipped) || 0;
          var count = current.method === 'fs.upload' ? Number(result && result.files) || 0 : 1;
          if (count > 0) showNotice('success', t('dropImported', { count: count }));
          if (skipped > 0) showNotice('warn', t('dropSkipped', { count: skipped }));
          refreshTree();
        }).catch(noticeError);
      }

      // Drop target handling for both trees: OS files are imported into the
      // target directory, while an entry dragged from the other tree is pushed
      // across the boundary (remote→local or local→remote).
      function dropOnPath(side, targetDir, event) {
        event.preventDefault();
        event.stopPropagation();
        var transfer = event.dataTransfer;
        if (!transfer || typeof targetDir !== 'string' || targetDir === '') return;
        var files = Array.prototype.slice.call(transfer.files || []);
        var osPaths = files.map(function (file) {
          return file && typeof file.path === 'string' ? file.path : '';
        }).filter(Boolean);
        if (files.length > 0 && osPaths.length === 0) {
          showNotice('error', t('dropNeedsDesktop'));
          return;
        }
        if (osPaths.length > 0) {
          var payload = side === 'remote'
            ? Object.assign({ path: targetDir, paths: osPaths }, scopeParams(scopeRef))
            : { dir: targetDir, paths: osPaths };
          var method = side === 'remote' ? 'fs.upload' : 'local.import';
          apiCall(method, payload).then(function (result) {
            var count = side === 'remote' ? Number(result.files) || 0 : Number(result.copied) || 0;
            showNotice('success', t('dropImported', { count: count }));
            if (Number(result.skipped) > 0) showNotice('warn', t('dropSkipped', { count: result.skipped }));
            refreshTree();
          }).catch(function (error) {
            if (openConflict(error, method, payload)) return;
            noticeError(error);
          });
          return;
        }
        var raw = '';
        try { raw = transfer.getData(DRAG_MIME); } catch (error) { raw = ''; }
        if (!raw) return;
        var payload;
        try { payload = JSON.parse(raw); } catch (error) { return; }
        if (!payload || typeof payload.path !== 'string') return;
        var entries = Array.isArray(payload.entries)
          ? payload.entries.filter(function (item) { return item && typeof item.path === 'string'; })
          : [];
        if (entries.length === 0) entries = [{ path: payload.path, name: payload.name, isDir: Boolean(payload.isDir) }];
        if (payload.side === side) {
          moveEntries(side, entries, targetDir);
          return;
        }
        if (payload.side === 'remote') {
          var files = entries.filter(function (item) { return !item.isDir; });
          if (files.length < entries.length) showNotice('error', t('dropDirUnsupported'));
          if (files.length > 0) pullEntries(files, targetDir);
          return;
        }
        var localFiles = entries.filter(function (item) { return !item.isDir; });
        if (localFiles.length < entries.length) showNotice('error', t('dropLocalDirUnsupported'));
        if (localFiles.length > 0) pushEntries(localFiles, targetDir);
      }

      // Batch transfer: one request per entry, so a conflict is still answered
      // per file and a partial batch reports how many files actually landed.
      function pullEntries(entries, targetDir) {
        var done = 0;
        function settled() {
          if (done > 0) {
            showNotice('success', t('dropImported', { count: done }));
            refreshTree();
          }
        }
        function step(index) {
          if (index >= entries.length) { settled(); return; }
          var params = Object.assign({ path: entries[index].path, targetDir: targetDir }, scopeParams(scopeRef));
          apiCall('fs.pullToLocal', params).then(function () {
            done += 1;
            step(index + 1);
          }).catch(function (error) {
            if (openConflict(error, 'fs.pullToLocal', params)) return;
            settled();
            noticeError(error);
          });
        }
        step(0);
      }

      function pushEntries(entries, targetDir) {
        var done = 0;
        var skipped = 0;
        function settled() {
          if (done > 0) {
            showNotice('success', t('dropImported', { count: done }));
            refreshTree();
          }
          if (skipped > 0) showNotice('warn', t('dropSkipped', { count: skipped }));
        }
        function step(index) {
          if (index >= entries.length) { settled(); return; }
          var params = Object.assign({ path: targetDir, paths: [entries[index].path] }, scopeParams(scopeRef));
          apiCall('fs.upload', params).then(function (result) {
            if (Number(result && result.skipped) > 0) skipped += Number(result.skipped);
            else done += 1;
            step(index + 1);
          }).catch(function (error) {
            if (openConflict(error, 'fs.upload', params)) return;
            settled();
            noticeError(error);
          });
        }
        step(0);
      }

      // Moves several entries into one directory (same side). Items already in
      // the target folder and folders dropped onto themselves are skipped.
      function moveEntries(side, entries, targetDir) {
        if (typeof targetDir !== 'string' || targetDir === '') return;
        var moving = entries.filter(function (entry) {
          if (!entry || typeof entry.path !== 'string' || entry.path === '') return false;
          if (entry.path === targetDir) return false;
          if (entry.isDir && pathUnder(targetDir, entry.path)) return false;
          return parentPathOf(entry.path, side) !== targetDir;
        });
        if (moving.length === 0) return;
        var blocked = openFiles.some(function (file) {
          if (file.side !== side || !fileDirty[file.key]) return false;
          return moving.some(function (entry) { return pathUnder(file.path, entry.path); });
        });
        if (blocked) {
          showNotice('error', t('moveDirty'));
          return;
        }
        var movedPaths = [];
        var firstError = null;
        function finish() {
          if (movedPaths.length > 0) {
            var keep = openFiles.filter(function (file) {
              return !(file.side === side && movedPaths.some(function (moved) { return pathUnder(file.path, moved); }));
            });
            setOpenFiles(keep);
            setActiveFileKey(function (activeKey) {
              var stillOpen = keep.some(function (file) { return file.key === activeKey; });
              if (stillOpen) return activeKey;
              return keep.length > 0 ? keep[keep.length - 1].key : null;
            });
            setFileDirty(function (previous) {
              var next = Object.assign({}, previous);
              openFiles.forEach(function (file) {
                if (file.side !== side) return;
                if (movedPaths.some(function (moved) { return pathUnder(file.path, moved); })) delete next[file.key];
              });
              return next;
            });
            setMulti([]);
            setDialog(null);
            refreshTree();
            showNotice('success', movedPaths.length === 1 ? t('moveDone') : t('moveDoneCount', { count: movedPaths.length }));
          }
          if (firstError) noticeError(firstError);
        }
        function step(index) {
          if (index >= moving.length) { finish(); return; }
          var entry = moving[index];
          var method = side === 'remote' ? 'fs.move' : 'local.move';
          var params = side === 'remote'
            ? Object.assign({ path: entry.path, targetDir: targetDir }, scopeParams(scopeRef))
            : { path: entry.path, targetDir: targetDir, root: selected.localPath };
          apiCall(method, params).then(function (result) {
            movedPaths.push(result && result.path ? result.path : entry.path);
            step(index + 1);
          }).catch(function (error) {
            if (!firstError) firstError = error;
            step(index + 1);
          });
        }
        step(0);
      }

      function submitRenamed(side, oldPath, name) {
        var target = joinChildPath(parentPathOf(oldPath, side), name, side);
        if (target === oldPath) return;
        var method = side === 'remote' ? 'fs.rename' : 'local.rename';
        var params = side === 'remote'
          ? Object.assign({ from: oldPath, to: target }, scopeParams(scopeRef))
          : { from: oldPath, to: target };
        apiCall(method, params).then(function () {
          showNotice('success', t('renameDone'));
          refreshTree();
        }).catch(noticeError);
      }

      /**
       * F2: rename sequentially so one failure (a clash on disk) does not leave
       * the rest half-applied without a word.
       */
      function renameManyEntries(side, pairs) {
        var method = side === 'remote' ? 'fs.rename' : 'local.rename';
        var done = 0;
        return pairs.reduce(function (chain, pair) {
          return chain.then(function () {
            var target = joinChildPath(parentPathOf(pair.entry.path, side), pair.to, side);
            var params = side === 'remote'
              ? Object.assign({ from: pair.entry.path, to: target }, scopeParams(scopeRef))
              : { from: pair.entry.path, to: target };
            return apiCall(method, params).then(function () { done += 1; });
          });
        }, Promise.resolve()).then(function () {
          showNotice('success', t('renameManyDone', { count: done }));
          refreshTree();
          return done;
        }).catch(function (error) {
          if (done > 0) showNotice('success', t('renameManyDone', { count: done }));
          noticeError(error);
          throw error;
        });
      }

      function pathUnder(filePath, parentPath) {
        if (!filePath || !parentPath) return false;
        var normalized = String(filePath).replace(/\\/g, '/').replace(/\/+$/, '');
        var parent = String(parentPath).replace(/\\/g, '/').replace(/\/+$/, '');
        return normalized === parent || normalized.indexOf(parent + '/') === 0 || normalized.indexOf(parent + '\\') === 0;
      }

      function submitNew(side, dirPath, name, isDir) {
        var request = newEntryRequest(side, dirPath, name, isDir, scopeParams(scopeRef));
        return apiCall(request.method, request.params).then(function () {
          setDialog(null);
          showNotice('success', t('newDone'));
          refreshTree();
          if (!isDir && request.kind) openInternalFile(side, request.path);
        });
      }

      function submitChmod(side, targetPath, mode) {
        var method = side === 'remote' ? 'fs.chmod' : 'local.chmod';
        var params = side === 'remote'
          ? Object.assign({ path: targetPath, mode: mode }, scopeParams(scopeRef))
          : { path: targetPath, mode: mode };
        apiCall(method, params).then(function () {
          showNotice('success', t('chmodDone'));
          refreshTree();
        }).catch(noticeError);
      }

      function submitDialog(current, value) {
        if (current.kind === 'new') return submitNew(current.side, current.dir, value, current.isDir);
        setDialog(null);
        if (current.kind === 'rename') submitRenamed(current.side, current.path, value);
        else if (current.kind === 'chmod') submitChmod(current.side, current.path, value);
      }

      function buildContextItems(menu) {
        var isRemote = menu.side === 'remote';
        // Transfer, compare and the local terminal need a local directory, so
        // they only show up for a linked workspace; everything else works on
        // both kinds (a remote workspace just has the remote side).
        var hasLocal = Boolean(selected && selected.kind === 'linked');
        var canPaste = clipboard !== null && clipboard.side === menu.side && menu.isDir;
        var items = [];
        var batch = multi.filter(function (item) { return item.side === menu.side; });
        if (batch.length > 1) {
          if (hasLocal) {
            items.push({ label: t('ctxTransferSelected', { count: batch.length }), onSelect: function () {
              batch.forEach(function (item) { enqueueTransfer(item.side, item.path, item.name); });
            } });
          }
          items.push({ label: t('ctxDeleteSelected', { count: batch.length }), onSelect: deleteSelection });
          var downloadable = batch.filter(function (item) { return item.side === 'remote'; });
          if (downloadable.length > 0) {
            items.push({ label: t('ctxDownloadSelected', { count: downloadable.length }), onSelect: function () { downloadSelected(downloadable); } });
          }
          if (batch.some(function (item) { return item.path === menu.path; })) {
            items.push({ label: t('ctxMoveSelected', { count: batch.length }), onSelect: function () {
              setDialog({
                kind: 'move', side: menu.side, entries: batch, name: menu.name, isDir: true,
                initialPath: parentPathOf(menu.path, menu.side),
              });
            } });
            items.push({ label: t('ctxRenameSelected', { count: batch.length }), onSelect: function () {
              setDialog({ kind: 'renameMany', side: menu.side, entries: batch });
            } });
            if (hasLocal && isRemote) {
              // Push several entries at once; folders are matched as prefixes.
              items.push({ label: t('ctxPushSelected', { count: batch.length }), onSelect: function () {
                openSyncPlan(batch.map(function (item) { return relativeToRemote(item.path); }));
              } });
            }
          }
          items.push({ separator: true });
        }
        if (isRemote) {
          if (hasLocal) {
            items.push({ label: t('ctxTransfer'), onSelect: function () { enqueueTransfer('remote', menu.path, menu.name); } });
          }
          items.push({ label: t('ctxDownload'), onSelect: function () { downloadEntry(menu); } });
          items.push({ label: t('ctxDownloadTo'), onSelect: function () {
            setDialog({ kind: 'downloadTo', path: menu.path, name: menu.name });
          } });
          if (hasLocal) {
            items.push({ label: t('ctxQueue'), onSelect: function () { setDialog({ kind: 'queue' }); } });
          }
          items.push({ separator: true });
        } else {
          items.push({ label: t('ctxTransferLocal'), onSelect: function () { enqueueTransfer('local', menu.path, menu.name); } });
          items.push({ label: t('ctxQueue'), onSelect: function () { setDialog({ kind: 'queue' }); } });
          items.push({ separator: true });
        }
        if (!menu.isDir) {
          items.push({ label: t('ctxOpen'), onSelect: function () { openByMode(menu.side, menu.path); } });
          items.push({ label: t('ctxNotepad'), onSelect: function () { editNotepad(menu.side, menu.path); } });
          items.push({ separator: true });
        }
        items.push({ label: t('ctxCopy'), onSelect: function () {
          setClipboard({ side: menu.side, path: menu.path, isDir: menu.isDir, name: menu.name });
          showNotice('success', t('copiedEntry'));
        } });
        items.push({ label: t('ctxPaste'), disabled: !canPaste, onSelect: function () { pasteEntry(menu); } });
        items.push({ separator: true });
        items.push({ label: t('ctxCopyPath'), onSelect: function () { copyAbsoluteAddress(menu.path); } });
        items.push({ label: t('ctxCopyReference'), onSelect: function () { copyRelativeAddress(menu.side, menu.path); } });
        if (menu.side === 'remote' && menu.isDir) {
          items.push({ label: t('ctxCopySsh'), onSelect: function () { copySshCommand(menu.path); } });
        }
        // Pushing walks the LOCAL tree (linked.plan reports paths relative to the
        // local root), so the entry belongs on the local side: a remote row would
        // have to strip the remote root just to rebuild the same string.
        if (selected.kind === 'linked' && menu.side === 'local') {
          var localRelative = relativeAddressOf('local', menu.path);
          if (localRelative !== '') {
            items.push({ label: t('ctxPushThis'), onSelect: function () { openSyncPlan([localRelative]); } });
          }
        }
        items.push({ separator: true });
        var rootPath = menu.side === 'remote' ? selected.remotePath : selected.localPath;
        if (menu.path !== rootPath) {
          items.push({ label: t('ctxMove'), onSelect: function () {
            setDialog({
              kind: 'move', side: menu.side, path: menu.path, name: menu.name, isDir: menu.isDir,
              initialPath: parentPathOf(menu.path, menu.side),
            });
          } });
        }
        if (menu.path !== rootPath) {
          items.push({ label: t('ctxRename'), onSelect: function () {
            setDialog({ kind: 'rename', side: menu.side, path: menu.path, value: menu.name, title: t('renameTitle'), label: t('renameLabel') });
          } });
          items.push({ label: t('ctxDelete'), onSelect: function () {
            setDialog({ kind: 'delete', side: menu.side, path: menu.path, name: menu.name, isDir: menu.isDir });
          } });
          // The Host refuses chmod on the workspace root: a stray 644 there makes
          // the whole tree look empty, so the entry is not offered at all.
          items.push({ label: t('ctxChmod'), onSelect: function () {
            setDialog({
              kind: 'chmod', side: menu.side, path: menu.path, title: t('chmodTitle'),
              label: menu.isDir ? t('chmodLabelDir') : t('chmodLabel'),
              value: menu.isDir ? '755' : '644',
            });
          } });
        }
        if (menu.isDir) {
          items.push({ separator: true });
          items.push({ label: t('ctxTerminalHere'), onSelect: function () { openTerminal(menu.side, menu.path); } });
          items = items.concat(newEntryMenuItems(menu, t, setDialog));
          items.push({ label: t('ctxPruneBroken'), onSelect: function () { pruneBrokenLinks(menu.side, menu.path); } });
        }
        if (menu.isDir && menu.side === 'remote' && hasLocal) {
          items.push({ label: t('ctxCompare'), onSelect: function () { openCompare(menu.path); } });
        }
        items.push({ separator: true });
        items.push({ label: t('ctxProperties'), onSelect: function () { showProperties(menu.side, menu.path); } });
        return items;
      }

      function renderDialog() {
        if (!dialog) return null;
        if (dialog.kind === 'compare') {
          return dialog.loading
            ? h(DialogShell, { title: t('compareTitle'), onClose: function () { setDialog(null); } },
              h('div', { className: 'rw-dialog-message' }, Spinner(13), t('loading')))
            : dialog.error
              ? h(DialogShell, { title: t('compareTitle'), onClose: function () { setDialog(null); } },
                h('div', { className: 'rw-dialog-message rw-dialog-error' }, dialog.error),
                h('div', { className: 'rw-dialog-actions' },
                  h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: function () { setDialog(null); } }, t('close'))))
              : h(CompareDialog, {
                t: t,
                title: t('compareTitle'),
                data: dialog.data,
                onClose: function () { setDialog(null); },
                onOpen: function (side, relative) {
                  setDialog(null);
                  var target = side === 'local' ? dialog.localPath : dialog.root;
                  openInternalFile(side === 'local' ? 'local' : 'remote', joinRelativePath(target, relative, side === 'local' ? 'local' : 'remote'));
                },
                onPush: function (relative) {
                  var source = joinRelativePath(dialog.localPath, relative, 'local');
                  var remoteDir = parentPathOf(joinRelativePath(dialog.root, relative, 'remote'), 'remote');
                  apiCall('fs.upload', Object.assign({ path: remoteDir, paths: [source], conflict: 'overwrite' }, scopeParams(scopeRef))).then(function () {
                    showNotice('success', t('comparePushed', { name: relative.split('/').pop() }));
                    setDialog(null);
                    refreshTree();
                  }).catch(noticeError);
                },
                onPull: function (relative) {
                  var remoteFile = joinRelativePath(dialog.root, relative, 'remote');
                  var localDir = parentPathOf(joinRelativePath(dialog.localPath, relative, 'local'), 'local');
                  apiCall('fs.pullToLocal', Object.assign({ path: remoteFile, targetDir: localDir, conflict: 'overwrite' }, scopeParams(scopeRef))).then(function () {
                    showNotice('success', t('comparePulled', { name: relative.split('/').pop() }));
                    setDialog(null);
                    refreshTree();
                  }).catch(noticeError);
                },
              });
        }
        if (dialog.kind === 'props') {
          return h(PropertiesDialog, { t: t, title: dialog.title, rows: dialog.rows, onClose: function () { setDialog(null); } });
        }
        if (dialog.kind === 'queue') {
          return h(QueueDialog, {
            t: t,
            title: t('queueTitle'),
            queue: queueList,
            history: transferHistory,
            onClose: function () { setDialog(null); },
            onClear: function () {
              queueRef.current = queueRef.current.filter(function (entry) { return entry.state !== 'done' && entry.state !== 'error'; });
              setQueueList(queueRef.current.slice());
            },
            onRetry: function (entry) { enqueueTransfer(entry.side, entry.path, entry.label); },
            onRetryAll: function () {
              queueRef.current.filter(function (entry) { return entry.state === 'error'; }).forEach(function (entry) {
                enqueueTransfer(entry.side, entry.path, entry.label);
              });
            },
            onCancel: cancelTransfer,
          });
        }
        if (dialog.kind === 'downloadTo') {
          return h(DialogShell, { title: t('downloadToTitle'), onClose: function () { setDialog(null); } },
            h(LocalPathPicker, {
              t: t,
              locale: locale,
              onPick: function (folder) {
                setDialog(null);
                downloadEntry({ path: dialog.path, name: dialog.name, targetDir: folder });
              },
            }));
        }
        if (dialog.kind === 'delete') {
          return h(ConfirmDialog, {
            t: t,
            title: t('deleteTitle'),
            message: t('deleteMessage', { name: dialog.name }),
            confirmLabel: t('deleteConfirm'),
            onClose: function () { setDialog(null); },
            onConfirm: function () { setDialog(null); confirmDelete(dialog); },
          });
        }
        if (dialog.kind === 'deleteMany') {
          return h(ConfirmDialog, {
            t: t,
            title: t('deleteManyTitle'),
            message: t('deleteManyMessage', { count: dialog.entries.length }),
            confirmLabel: t('deleteConfirm'),
            onClose: function () { setDialog(null); },
            onConfirm: function () { setDialog(null); confirmDeleteMany(dialog.entries); },
          });
        }
        if (dialog.kind === 'conflict') {
          return h(DialogShell, { title: t('conflictDropTitle'), onClose: function () { resolveConflict('cancel'); } },
            h('div', { className: 'rw-dialog-message' }, dialog.message),
            h('div', { className: 'rw-dialog-actions' },
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: function () { resolveConflict('cancel'); } }, t('conflictCancel')),
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: function () { resolveConflict('unique'); } }, t('conflictKeepBoth')),
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-danger', onClick: function () { resolveConflict('overwrite'); } }, t('conflictOverwrite'))));
        }
        if (dialog.kind === 'move') {
          var moveTargets = Array.isArray(dialog.entries) && dialog.entries.length > 0
            ? dialog.entries
            : [{ path: dialog.path, name: dialog.name, isDir: dialog.isDir }];
          return h(MoveDialog, {
            t: t, locale: locale,
            title: t('moveTitle'),
            message: moveTargets.length > 1
              ? t('moveMessageMany', { count: moveTargets.length })
              : t('moveMessage', { name: dialog.name }),
            side: dialog.side,
            scope: dialog.side === 'remote' ? sourceScopeOf(selected) : null,
            root: dialog.side === 'remote' ? selected.remotePath : selected.localPath,
            initialPath: dialog.initialPath,
            onClose: function () { setDialog(null); },
            onPick: function (targetDir) { moveEntries(dialog.side, moveTargets, targetDir); },
          });
        }
        if (dialog.kind === 'syncPlan') {
          return h(SyncPlanDialog, {
            t: t,
            plan: dialog.plan,
            maxFiles: dialog.maxFiles || 2000,
            busy: Boolean(dialog.busy),
            message: dialog.message,
            onClose: function () { if (!dialog.busy) setDialog(null); },
            onPush: function (conflict) { return pushPlan(dialog.plan, conflict, dialog.paths); },
            onReload: function (nextMax) { openSyncPlan(dialog.paths, nextMax); },
            onDeleteRemote: function (relative) { deleteRemoteEntries(dialog, [relative]); },
          });
        }
        if (dialog.kind === 'history') {
          return h(TransferHistoryDialog, {
            t: t,
            entries: dialog.entries,
            onClose: function () { setDialog(null); },
          });
        }
        if (dialog.kind === 'renameMany') {
          return h(BatchRenameDialog, {
            t: t,
            entries: dialog.entries,
            onClose: function () { setDialog(null); },
            onApply: function (pairs) { return renameManyEntries(dialog.side, pairs); },
          });
        }
        if (dialog.kind === 'closeDirty') {
          return h(ConfirmDialog, {
            t: t,
            title: t('dirtyCloseTitle'),
            message: t('dirtyCloseMessage', { name: dialog.name }),
            secondaryLabel: t('dirtyCloseSave'),
            confirmLabel: t('dirtyCloseDiscard'),
            onClose: function () { setDialog(null); },
            onSecondary: function () { saveAndCloseInternalFile(dialog.key); },
            onConfirm: function () { setDialog(null); closeInternalFile(dialog.key); },
          });
        }
        return h(PromptDialog, {
          t: t,
          locale: locale,
          title: dialog.title,
          label: dialog.label,
          value: dialog.value,
          onClose: function () { setDialog(null); },
          onSubmit: function (value) { return submitDialog(dialog, value); },
        });
      }

      useEffect(function () {
        if (mode === 'files' || !selected) return undefined;
        var alive = true;
        setGit({ loading: true, remote: null, local: null, error: null });
        var scopeNow = sourceScopeOf(selected);
        var remoteJob = apiCall('git.status', Object.assign({ side: 'remote' }, scopeParams(scopeNow))).catch(function (error) {
          return { ok: false, repo: false, error: messageOf(error, t, locale), changes: [] };
        });
        var jobs = [remoteJob];
        if (selected.kind === 'linked') {
          jobs.push(apiCall('git.status', Object.assign({ side: 'local' }, scopeParams(scopeNow))).catch(function (error) {
            return { ok: false, repo: false, error: messageOf(error, t, locale), changes: [] };
          }));
        } else {
          jobs.push(Promise.resolve(null));
        }
        Promise.all(jobs).then(function (results) {
          if (!alive) return;
          setGit({ loading: false, remote: results[0], local: results[1], error: null });
        });
        return function () { alive = false; };
      }, [mode, selectedKey, version]);

      // F3: when the user ticks “current folder only”, the sweep starts from the
      // row they have selected (its parent when the row is a file).
      var searchRootPath = '';
      if (selected && selected.kind !== 'workspace' && selectedEntry && selectedEntry.side === 'remote' && selected.remotePath) {
        var entryPath = String(selectedEntry.path || '');
        var rootPrefix = String(selected.remotePath).replace(/\/+$/, '');
        if (entryPath === rootPrefix) {
          searchRootPath = '';
        } else if (entryPath.indexOf(rootPrefix + '/') === 0) {
          var inside = entryPath.slice(rootPrefix.length + 1);
          searchRootPath = selectedEntry.isDir === false ? parentPathOf(inside, 'remote') : inside;
        }
      }

      useEffect(function () {
        if (!searchOpen) {
          setSearch({ loading: false, remote: [], local: [], truncated: false, truncatedReason: '', error: null });
          return undefined;
        }
        var query = searchQuery.trim();
        if (query.length < 2 || !selected) {
          setSearch({ loading: false, remote: [], local: [], truncated: false, truncatedReason: '', error: null });
          return undefined;
        }
        var alive = true;
        var timer = setTimeout(function () {
          clearStaleError();
          setSearch(function (previous) { return { loading: true, remote: previous.remote, local: previous.local, truncated: false, truncatedReason: '', error: null }; });
          var scopeNow = sourceScopeOf(selected);
          var contentMode = searchMode === 'content';
          var method = contentMode ? 'fs.grep' : 'fs.search';
          var extra = { side: 'remote', query: query, maxResults: 200 };
          var jobId = '';
          if (contentMode) {
            // F3: narrow the sweep to the folder the user is standing in.
            if (searchHere && searchRootPath !== '') extra.path = searchRootPath;
            extra.ignoreCase = !searchCase;
            extra.regex = searchRegex;
            extra.includeIgnored = searchIncludeIgnored;
            extra.includeOutside = searchOutside;
            extra.resultMode = searchFilesOnly ? 'files' : 'lines';
            // One job id per sweep so 「停止」 can cancel it on the Host.
            jobId = 'grep-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
            extra.jobId = jobId;
            searchJobRef.current = jobId;
          }
          var jobs = [apiCall(method, Object.assign(extra, scopeParams(scopeNow))).catch(function (error) {
            return { ok: false, entries: [], error: messageOf(error, t, locale) };
          })];
          if (selected.kind === 'linked') {
            var localExtra = Object.assign({}, extra, { side: 'local' });
            if (contentMode) localExtra.ignoreCase = !searchCase;
            jobs.push(apiCall(method, Object.assign(localExtra, scopeParams(scopeNow))).catch(function (error) {
              return { ok: false, entries: [], error: messageOf(error, t, locale) };
            }));
          } else {
            jobs.push(Promise.resolve({ ok: true, entries: [] }));
          }
          Promise.all(jobs).then(function (results) {
            if (!alive) return;
            if (contentMode && jobId !== '' && searchJobRef.current === jobId) searchJobRef.current = '';
            var stats = null;
            if (contentMode && results[0] && typeof results[0].scannedFiles === 'number') {
              stats = {
                files: (results[0].scannedFiles || 0) + ((results[1] && results[1].scannedFiles) || 0),
                bytes: (results[0].scannedBytes || 0) + ((results[1] && results[1].scannedBytes) || 0),
                skipped: (results[0].skippedFiles || 0) + ((results[1] && results[1].skippedFiles) || 0),
              };
            }
            if (contentMode) setSearchStats(stats);
            setSearch({
              loading: false,
              // A hit outside the workspace gets its root as a prefix: otherwise
              // two files with the same name are indistinguishable, and the row
              // is the only place the user can see where it came from.
              remote: (results[0] && results[0].entries ? results[0].entries : []).map(function (entry) {
                if (!entry || !entry.outsideRoot) return entry;
                var tail = String(entry.outsideRoot).replace(/\/+$/, '').split('/').pop() || entry.outsideRoot;
                return Object.assign({}, entry, { relative: tail + '/' + String(entry.relative || '') });
              }),
              local: results[1] && results[1].entries ? results[1].entries : [],
              truncated: Boolean((results[0] && results[0].truncated) || (results[1] && results[1].truncated)),
              outsideDropped: Number(results[0] && results[0].outsideDropped) || 0,
              truncatedReason: (results[0] && results[0].truncatedReason) || (results[1] && results[1].truncatedReason) || '',
              error: (results[0] && results[0].error) || (results[1] && results[1].error) || null,
            });
          });
        }, 320);
        return function () { alive = false; clearTimeout(timer); };
      }, [searchOpen, searchQuery, selectedKey, version, searchMode, searchCase, searchRegex, searchHere, searchIncludeIgnored, searchFilesOnly, searchOutside]);

      if (!selected) {
      return h('div', { className: 'rw-workbench rw-workspace', ref: workbenchRef },
          h('div', { className: 'rw-tree-scroll' },
            data.data.loading
              ? h('div', { className: 'rw-row-msg' }, Spinner(13), t('loading'))
              : h('div', { className: 'rw-empty' },
                h('div', { className: 'rw-empty-title' }, t('emptyTitle')),
                h('div', { className: 'rw-empty-body' }, t('noTarget')))));
      }

      var info = null;
      if (notice) {
        info = h('div', { className: 'rw-linked-notice', role: 'status', 'aria-live': 'polite' },
          h(Banner, { kind: notice.kind },
            h('div', { className: 'rw-notice-body' },
              h('span', { className: 'rw-notice-text' }, notice.text),
              h('button', {
                type: 'button',
                className: 'rw-icon-btn',
                title: t('close'),
                onClick: function () { setNotice(null); },
              }, IconClose(12)))));
      } else if (data.data.error) info = h('div', { className: 'rw-linked-notice' }, h(Banner, { kind: 'error' }, t('workspacesFailed') + '：' + messageOf(data.data.error, t, locale)));
      if (hostStale) {
        var staleNotice = h('div', { className: 'rw-linked-notice' }, h(Banner, { kind: 'warn' }, t('staleHost')));
        info = info ? h('div', null, staleNotice, info) : staleNotice;
      }

      var body;
      if (searchOpen && searchQuery.trim().length >= 2) {
        body = h(SearchResults, {
          t: t, locale: locale, state: search,
          mode: searchMode,
          hasLocal: selected.kind === 'linked',
          showHidden: showHidden,
          onOpen: function (side, filePath, entry) {
            if (entry && entry.outsideRoot) {
              // Outside the workspace: the claim turns this into the read-only
              // outside tab, the only view that can show such a path.
              var service = sidebarService(ctx);
              if (service && typeof service.openTab === 'function') {
                var snapshot = typeof service.getSnapshot === 'function' ? service.getSnapshot() : null;
                service.openTab(
                  { type: 'editor', path: filePath, title: basename(filePath) },
                  snapshot && snapshot.sessionId ? { sessionId: snapshot.sessionId } : {},
                );
              }
              return;
            }
            var line = entry && Number(entry.line) ? Number(entry.line) : 0;
            openByMode(side, filePath, line > 0 ? { pinned: true, line: line } : undefined);
          },
        });
      } else if (mode !== 'files') {
        body = h(GitChangesView, {
          t: t, locale: locale, git: git, mode: mode, selected: selected, onOpen: openByMode,
        });
      } else {
        body = h('div', { className: 'rw-linked-body' },
          h(TreeSection, {
            key: 'remote:' + selected.key + ':' + version + ':' + (showHidden ? 'h' : 's'),
            title: t('remoteTree'),
            icon: IconRemoteWorkspace(11),
          }, h(TreePanel, {
            key: 'remote:' + selected.key + ':' + version + ':' + (showHidden ? 'h' : 's'),
            kind: 'remote',
            scope: scopeRef,
            rootPath: selected.remotePath,
            rootName: t('allFiles'),
            memoryKey: paneMemoryKey + ':remote',
            t: t,
            locale: locale,
            showHidden: showHidden,
            sortMode: treeSort,
            selectedPath: selectedEntry && selectedEntry.side === 'remote' ? selectedEntry.path : '',
            selectedPaths: selectionFor('remote').map(function (item) { return item.path; }),
            onSelectPath: function (info) { updateSelection('remote', info); },
            onDragStartRow: beginDragRow,
            onDropOnPath: dropOnPath,
            onSelect: function (filePath) { openByMode('remote', filePath, { pinned: false, preview: true }); },
            onPin: function (filePath) { pinByMode('remote', filePath); },
            refreshTick: localTick,
            forceTick: treeForceTick,
            revealDirPath: revealDir && revealDir.side === 'remote' ? revealDir.path : '',
            revealDirTick: revealDir && revealDir.side === 'remote' ? revealDir.at : 0,
            onContextMenu: function (info) { setSelectedEntry(Object.assign({ side: 'remote' }, info)); openContextMenu('remote', info); },
          })),
          selected.kind === 'linked'
            ? h(TreeSection, {
              key: 'local:' + selected.key + ':' + version + ':' + (showHidden ? 'h' : 's'),
              title: t('localTree'),
              icon: IconFolder(11, false),
              bottom: true,
            }, h(TreePanel, {
              key: 'local:' + selected.key + ':' + version + ':' + (showHidden ? 'h' : 's'),
              kind: 'local',
              scope: null,
              rootPath: selected.localPath,
              rootName: t('allFiles'),
              memoryKey: paneMemoryKey + ':local',
              t: t,
              locale: locale,
              showHidden: showHidden,
            sortMode: treeSort,
              selectedPath: selectedEntry && selectedEntry.side === 'local' ? selectedEntry.path : '',
              selectedPaths: selectionFor('local').map(function (item) { return item.path; }),
              onSelectPath: function (info) { updateSelection('local', info); },
              onDragStartRow: beginDragRow,
              onDropOnPath: dropOnPath,
              onSelect: function (filePath) { openByMode('local', filePath, { pinned: false, preview: true }); },
              onPin: function (filePath) { pinByMode('local', filePath); },
              refreshTick: localTick,
              forceTick: treeForceTick,
              revealDirPath: revealDir && revealDir.side === 'local' ? revealDir.path : '',
              revealDirTick: revealDir && revealDir.side === 'local' ? revealDir.at : 0,
              onContextMenu: function (info) { setSelectedEntry(Object.assign({ side: 'local' }, info)); openContextMenu('local', info); },
            }))
            : null);
      }

      var activeFile = openFiles.filter(function (file) { return file.key === activeFileKey; })[0] || null;
      var activeDocKind = activeFile ? documentKindOf(activeFile.name) : '';
      // A hit that carries a line number needs the code view: the document pane
      // has no caret, so the jump would be lost on Markdown/HTML files.
      var activeForceCode = Boolean(activeFile && Number(activeFile.line) > 0);
      if (activeForceCode) activeDocKind = '';
      var contentArea = activeFile
        ? (activeDocKind === 'image'
          ? h(ImagePreview, {
            ctx: ctx, t: t, locale: locale,
            scope: activeFile.side === 'remote' ? sourceScopeOf(selected) : undefined,
            path: activeFile.path,
            local: activeFile.side === 'local',
          })
          : activeDocKind === 'html'
          ? h(HtmlPreview, {
            ctx: ctx, t: t, locale: locale,
            scope: activeFile.side === 'remote' ? sourceScopeOf(selected) : undefined,
            path: activeFile.path,
            local: activeFile.side === 'local',
          })
          : activeDocKind && activeDocKind !== 'csv'
          ? h(DocumentPane, {
            ctx: ctx, t: t, locale: locale,
            scope: activeFile.side === 'remote' ? sourceScopeOf(selected) : undefined,
            path: activeFile.path,
            local: activeFile.side === 'local',
            onSaved: refreshTree,
            onOpenLink: openPreviewLink,
            onMissing: function (filePath) { dropOpenFile(activeFile.side, filePath); },
            onSaveReady: function (handler) {
              if (handler) saveHandlersRef.current[activeFile.key] = handler;
              else delete saveHandlersRef.current[activeFile.key];
            },
            onDirtyChange: function (dirty) {
              setFileDirty(function (previous) {
                if (Boolean(previous[activeFile.key]) === Boolean(dirty)) return previous;
                var next = Object.assign({}, previous);
                next[activeFile.key] = Boolean(dirty);
                return next;
              });
            },
          })
          : h(RemoteFileEditor, {
          ctx: ctx, t: t, locale: locale,
          scope: activeFile.side === 'remote' ? sourceScopeOf(selected) : undefined,
          path: activeFile.path,
          local: activeFile.side === 'local',
          hideHeader: true,
          focusLine: activeFile.line || 0,
          hitQuery: searchQuery,
          onMissing: function (filePath) { dropOpenFile(activeFile.side, filePath); },
          onSaveReady: function (handler) {
            if (handler) saveHandlersRef.current[activeFile.key] = handler;
            else delete saveHandlersRef.current[activeFile.key];
          },
          onDirtyChange: function (dirty) {
            setFileDirty(function (previous) {
              if (Boolean(previous[activeFile.key]) === Boolean(dirty)) return previous;
              var next = Object.assign({}, previous);
              next[activeFile.key] = Boolean(dirty);
              return next;
            });
          },
        }))
        : h('div', { className: 'rw-placeholder' },
          h('span', { style: { display: 'inline-flex', opacity: 0.7 } }, IconFolder(30, false)),
          h('div', { className: 'rw-placeholder-title' }, t('openFileTitle')),
          h('div', { className: 'rw-placeholder-hint' }, t('openFileHint')));

      return h('div', { className: 'rw-workbench rw-workspace' },
        h(LinkedDirectoryToolbar, {
          t: t,
          title: remoteOnly ? t('remoteTabTitle') : t('tabTitle'),
          mode: mode,
          recent: recentList,
          onOpenRecent: function (item) { openByMode(item.side, item.path); },
          onLocateRecent: function (item) {
            requestPanelReveal(item.side, dirOfPath(item.path));
          },
          searchOpen: searchOpen,
          openMode: settings.fileOpenMode || 'editor',
          directoryOpen: directoryOpen,
          onToggleDirectory: function () { setDirectoryOpen(!directoryOpen); },
          onOpenTerminal: openTerminal,
          onLocate: function () {
            locateLastArtifact({
              ctx: ctx,
              t: t,
              locale: locale,
              settings: settings,
              showNotice: showNotice,
              sessionId: props.sessionId || activeTabSessionId(),
              data: data.data || {},
            });
          },
          localEnabled: !remoteOnly && selected.kind === 'linked',
          showHidden: showHidden,
          onToggleHidden: function () {
          var next = !showHidden;
          rememberShowHidden(next);
          setShowHidden(next);
        },
          sortMode: treeSort,
          onToggleSort: function () {
            var next = treeSort === 'mtime' ? 'name' : 'mtime';
            rememberTreeSort(next);
            setTreeSort(next);
          },
          transferEnabled: selected.kind === 'linked' && (multi.length > 0 || Boolean(selectedEntry)),
          transferTitle: selected.kind === 'linked' ? undefined : t('transferNeedsLinked'),
          transferSelected: function () {
            if (multi.length === 0 && !selectedEntry) {
              showNotice('info', t('selectFirst'));
              return;
            }
            transferSelection();
          },
          onSettings: function () { openPluginSettings(props.ctx); },
          onMode: function (next) { setMode(next); },
          onToggleSearch: function () { setSearchOpen(!searchOpen); },
          onOpenMode: updateOpenMode,
          onRefresh: refreshAll,
          syncEnabled: selected.kind === 'linked',
          syncTitle: selected.kind === 'linked' ? t('syncTitle') : t('syncNeedsLinked'),
          onSync: function () { openSyncPlan(null); },
          historyTitle: t('historyTitle'),
          onHistory: openHistory,
        }),
        searchOpen
          ? h('div', { className: 'rw-searchbar' },
            IconSearch(13),
            h('span', { className: 'rw-search-mode' },
              h('button', {
                type: 'button',
                className: 'rw-chip-btn' + (searchMode === 'name' ? ' is-on' : ''),
                title: t('searchModeName'),
                onClick: function () { setSearchMode('name'); },
              }, t('searchModeName')),
              h('button', {
                type: 'button',
                className: 'rw-chip-btn' + (searchMode === 'content' ? ' is-on' : ''),
                title: t('searchModeContent'),
                onClick: function () { setSearchMode('content'); },
              }, t('searchModeContent'))),
            h('input', {
              value: searchQuery,
              placeholder: searchMode === 'content' ? t('searchPlaceholderContent') : t('searchPlaceholder'),
              spellCheck: false,
              autoFocus: true,
              onChange: function (event) { setSearchQuery(event.currentTarget.value); },
              onKeyDown: function (event) {
                if (event.key === 'Enter') {
                  var remembered = rememberSearch(searchQuery);
                  setSearchHistory(remembered);
                  return;
                }
                if (event.key !== 'ArrowDown') return;
                // Landing on the first hit without leaving the keyboard is the
                // whole point of the list shortcuts.
                var list = document.querySelector('.rw-search-results');
                var first = list && list.querySelector('.rw-result-row');
                if (!first) return;
                event.preventDefault();
                first.focus();
              },
            }),
            searchMode === 'content'
              ? h('span', { className: 'rw-search-flags' },
                h('button', {
                  type: 'button',
                  className: 'rw-chip-btn' + (searchCase ? ' is-on' : ''),
                  title: t('searchCase'),
                  'aria-pressed': searchCase ? 'true' : 'false',
                  onClick: function () { setSearchCase(!searchCase); },
                }, 'Aa'),
                h('button', {
                  type: 'button',
                  className: 'rw-chip-btn' + (searchRegex ? ' is-on' : ''),
                  title: t('searchRegex'),
                  'aria-pressed': searchRegex ? 'true' : 'false',
                  onClick: function () { setSearchRegex(!searchRegex); },
                }, '.*'),
                h('button', {
                  type: 'button',
                  className: 'rw-chip-btn' + (searchHere ? ' is-on' : ''),
                  title: searchHere ? t('searchScopeHere') : t('searchScopeAll'),
                  'aria-pressed': searchHere ? 'true' : 'false',
                  disabled: searchRootPath === '',
                  onClick: function () { setSearchHere(!searchHere); },
                }, IconFolderTree(11)),
                h('button', {
                  type: 'button',
                  className: 'rw-chip-btn' + (searchIncludeIgnored ? ' is-on' : ''),
                  title: t('searchIncludeIgnored'),
                  'aria-pressed': searchIncludeIgnored ? 'true' : 'false',
                  onClick: function () { setSearchIncludeIgnored(!searchIncludeIgnored); },
                }, '.*/'),
                h('button', {
                  type: 'button',
                  className: 'rw-chip-btn' + (searchFilesOnly ? ' is-on' : ''),
                  title: t('searchFilesOnly'),
                  'aria-pressed': searchFilesOnly ? 'true' : 'false',
                  onClick: function () { setSearchFilesOnly(!searchFilesOnly); },
                }, IconFile(11)),
                h('button', {
                  type: 'button',
                  className: 'rw-chip-btn' + (searchOutside ? ' is-on' : ''),
                  title: t('searchOutside'),
                  'aria-pressed': searchOutside ? 'true' : 'false',
                  onClick: function () { setSearchOutside(!searchOutside); },
                }, '＋/'),
                search.loading && searchJobRef.current !== ''
                  ? h('button', {
                    type: 'button',
                    className: 'rw-chip-btn',
                    title: t('searchStop'),
                    onClick: function () {
                      var jobId = searchJobRef.current;
                      searchJobRef.current = '';
                      if (jobId) apiCall('fs.grepCancel', { jobId }).catch(function () {});
                    },
                  }, t('searchStop'))
                  : null)
              : null,
            h('button', {
              type: 'button', className: 'rw-icon-btn', title: t('cancel'),
              onClick: function () { setSearchOpen(false); setSearchQuery(''); },
            }, IconClose(12)))
          : null,
        searchOpen && searchMode === 'content' && searchQuery === '' && searchHistory.length > 0
          ? h('div', { className: 'rw-search-history' },
            h('span', { className: 'rw-search-history-label' }, t('searchRecent')),
            searchHistory.map(function (term) {
              return h('button', {
                key: term,
                type: 'button',
                className: 'rw-chip-btn',
                title: term,
                onClick: function () { setSearchQuery(term); },
              }, h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '160px' } }, term));
            }))
          : null,
        searchOpen && searchMode === 'content' && !search.loading && searchStats && searchStats.files > 0
          ? h('div', { className: 'rw-search-stats' },
            t('searchStats', { files: searchStats.files, size: formatBytes(searchStats.bytes) }),
            searchStats.skipped > 0 ? ' · ' + t('searchStatsSkipped', { count: searchStats.skipped }) : '')
          : null,
        sources.length > 1
          ? h('div', { className: 'rw-chips' },
            sources.map(function (source) {
              return h('button', {
                key: source.key,
                type: 'button',
                className: 'rw-chip-btn' + (selected.key === source.key ? ' is-on' : ''),
                title: source.name + ' · ' + source.remotePath + ' · ' + statusTitle(t, source),
                onClick: function () { setSelectedKey(source.key); },
              }, source.kind === 'linked' ? IconLinkedWorkspace(11) : source.kind === 'remote' ? IconRemoteWorkspace(11) : IconFolderTree(11), h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, source.name));
            }))
          : null,
        info,
        h('div', { className: 'rw-workspace-body' },
          h('div', { className: 'rw-content-pane' },
            openFiles.length > 0
              ? h('div', { className: 'rw-file-tabs' },
                h('div', { className: 'rw-file-tabs-scroll', role: 'tablist', 'aria-label': t('openFileTabs') },
                  openFiles.map(function (file) {
                    var on = file.key === activeFileKey;
                    return h('div', {
                      key: file.key,
                      role: 'tab',
                      'data-file-key': file.key,
                      'aria-selected': on ? 'true' : 'false',
                      tabIndex: on ? 0 : -1,
                      className: 'rw-file-tab' + (on ? ' is-on' : ''),
                      title: file.path,
                      onClick: function () { setActiveFileKey(file.key); },
                      onContextMenu: function (event) { openTabMenu(file.key, event); },
                      onKeyDown: function (event) { handleTabKeys(event, file.key); },
                    },
                      fileDirty && fileDirty[file.key] ? h('span', { className: 'rw-file-tab-dot' }) : null,
                      h('span', { className: 'rw-file-tab-name' }, file.name),
                      h('button', {
                        type: 'button', className: 'rw-file-tab-close', title: t('closeFile'),
                        'aria-label': t('closeFile'),
                        tabIndex: -1,
                        onClick: function (event) { event.stopPropagation(); requestCloseInternalFile(file.key); },
                      }, IconClose(10)));
                  })),
                openFiles.length > 1
                  ? h('div', { className: 'rw-menu-wrap' },
                    h('button', {
                      type: 'button',
                      className: 'rw-icon-btn rw-file-tabs-more',
                      title: t('allTabs'),
                      'aria-label': t('allTabs'),
                      'aria-haspopup': 'menu',
                      'aria-expanded': tabsOverflow ? 'true' : 'false',
                      onClick: function (event) { event.stopPropagation(); setTabsOverflow(!tabsOverflow); },
                    }, h('span', { style: { display: 'inline-flex', transform: 'rotate(90deg)' } }, IconChevron(11))),
                    tabsOverflow
                      ? h(React.Fragment, null,
                        h('div', { className: 'rw-menu-backdrop', onClick: function () { setTabsOverflow(false); } }),
                        h('div', { className: 'rw-popover', role: 'menu', 'aria-label': t('allTabs'), style: { minWidth: '220px' } },
                          h('div', { className: 'rw-popover-label' }, t('allTabs')),
                          openFiles.map(function (file) {
                            return h('button', {
                              key: file.key,
                              type: 'button',
                              role: 'menuitem',
                              className: 'rw-popover-item' + (file.key === activeFileKey ? ' is-on' : ''),
                              title: file.path,
                              onClick: function () { setActiveFileKey(file.key); setTabsOverflow(false); },
                            },
                              h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '5px', minWidth: 0 } },
                                fileDirty && fileDirty[file.key] ? h('span', { className: 'rw-file-tab-dot' }) : null,
                                h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, file.name)),
                              file.key === activeFileKey ? h('span', { style: { display: 'inline-flex' } }, IconCheck(12)) : null);
                          })))
                      : null)
                  : null,
              )
              : null,
            h('div', { className: 'rw-content-body' }, contentArea)),
          directoryOpen
            ? h('div', {
              className: 'rw-pane-resizer',
              role: 'separator',
              'aria-orientation': 'vertical',
              title: t('resizeDirectory'),
              onPointerDown: beginResize,
              onDoubleClick: function () { setDirectoryWidth(300); },
            })
            : null,
          directoryOpen
            ? h('div', { className: 'rw-directory-pane', style: { flexBasis: directoryWidth + 'px' } },
              h('div', { className: 'rw-directory-head' },
                IconFolder(11, false),
                h('span', { style: { flex: '1 1 auto', minWidth: 0 } }, remoteOnly ? t('remoteTabTitle') : t('tabTitle')),
                disk
                  ? h('span', {
                    className: 'rw-disk',
                    title: (disk.path ? disk.path + ' · ' : '') + t('diskFree', { free: formatBytes(disk.avail), percent: disk.percent }) + (disk.used ? ' · ' + formatBytes(disk.used) + ' / ' + formatBytes(disk.size) : ''),
                  }, formatBytes(disk.avail))
                  : null,
                autoPush && autoPush.enabled
                  ? h('span', {
                    className: 'rw-autopush-chip',
                    title: t('autoPushChipTitle', { debounce: autoPush.debounceMs }) +
                      (autoPush.lastPushAt ? ' · ' + t('autoPushChipLast', { when: new Date(autoPush.lastPushAt).toLocaleString() }) : ''),
                  }, t('autoPushChip'), autoPush.lastPushAt
                    ? h('span', { className: 'rw-autopush-when' }, new Date(autoPush.lastPushAt).toLocaleTimeString())
                    : null)
                  : null,
                h('button', {
                  type: 'button',
                  className: 'rw-icon-btn',
                  title: t('toggleDirectory'),
                  'aria-label': t('toggleDirectory'),
                  onClick: function () { setDirectoryOpen(false); },
                }, IconClose(11))),
              h('div', { className: 'rw-directory-body' }, body))
            : null),
        ctxMenu ? h(ContextMenu, { menu: ctxMenu, items: buildContextItems(ctxMenu), t: t, onClose: closeContextMenu }) : null,
        tabMenu ? h(ContextMenu, { menu: tabMenu, items: buildTabMenuItems(tabMenu.key), t: t, onClose: closeTabMenu }) : null,
        dialog ? renderDialog() : null);
    }

    // Read-only view for a path outside every workspace root. The host only
    // hands out such files when their prefix is in the extra roots, so an
    // unreadable path offers to add its folder instead of showing a raw error.
    function OutsideFileView(props) {
      var t = props.t;
      var locale = props.locale;
      var scope = props.scope;
      var filePath = props.filePath;
      var loadRef = useState({ loading: true, more: false, error: null, data: null });
      var load = loadRef[0];
      var setLoad = loadRef[1];
      var busyRef = useState(false);
      var busy = busyRef[0];
      var setBusy = busyRef[1];
      var downloadingRef = useState(false);
      var downloading = downloadingRef[0];
      var setDownloading = downloadingRef[1];
      var savedRef = useState('');
      var savedPath = savedRef[0];
      var setSavedPath = savedRef[1];
      var noteRef = useState('');
      var note = noteRef[0];
      var setNote = noteRef[1];
      // One page per click keeps a 200 MB log from freezing the tab, and the
      // ceiling keeps the DOM bounded even if someone keeps clicking.
      var PAGE_BYTES = 1024 * 1024;
      var CEILING_BYTES = 4 * 1024 * 1024;
      var isImage = /\.(?:png|jpe?g|gif|webp|bmp|ico|avif|svg)$/i.test(filePath);
      var imageState = useState({ loading: isImage, error: null, data: null });
      var image = imageState[0];
      var setImage = imageState[1];

      function read(from, append) {
        var start = Math.max(0, Number(from) || 0);
        setLoad(function (previous) {
          return { loading: !append, more: append, error: null, data: previous.data };
        });
        apiCall('fs.readOutside', Object.assign({ path: filePath, maxBytes: PAGE_BYTES, offset: start }, scopeParams(scope)))
          .then(function (result) {
            setLoad(function (previous) {
              var earlier = append && previous.data ? previous.data : null;
              var text = typeof result.content === 'string' ? result.content : '';
              var merged = Object.assign({}, result, {
                content: earlier && typeof earlier.content === 'string' ? earlier.content + text : text,
                shown: (earlier && Number(earlier.shown) ? Number(earlier.shown) : 0) + (Number(result.returned) || 0),
                next: (Number(result.offset) || 0) + (Number(result.returned) || 0),
              });
              return { loading: false, more: false, error: null, data: merged };
            });
          }, function (error) {
            setLoad(function (previous) {
              return { loading: false, more: false, error: error, data: previous.data };
            });
          });
      }

      useEffect(function () { read(0, false); }, [filePath, scope.kind, scope.id]);

      useEffect(function () {
        if (!isImage) return undefined;
        var alive = true;
        setImage({ loading: true, error: null, data: null });
        apiCall('media.readOutside', Object.assign({ path: filePath }, scopeParams(scope)))
          .then(function (result) {
            if (alive) setImage({ loading: false, error: null, data: result });
          }, function (error) {
            if (alive) setImage({ loading: false, error: error, data: null });
          });
        return function () { alive = false; };
      }, [filePath, scope.kind, scope.id, isImage]);

      function loadMore() {
        if (!load.data || load.more) return;
        read(Number(load.data.next) || 0, true);
      }

      function copyPath() {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(filePath).then(function () {
              setNote(t('addressCopied', { address: filePath }));
              setTimeout(function () { setNote(''); }, 2500);
            }).catch(function () {});
          }
        } catch (error) { /* clipboard unavailable */ }
      }

      function download() {
        if (downloading) return;
        setDownloading(true);
        setNote('');
        apiCall('fs.downloadOutside', Object.assign({ path: filePath }, scopeParams(scope))).then(function (result) {
          setDownloading(false);
          var saved = result && result.path ? String(result.path) : '';
          setSavedPath(saved);
          setNote(t('outsideDownloaded', { path: saved }));
        }, function (error) {
          setDownloading(false);
          setLoad(function (previous) {
            return { loading: false, more: false, error: error, data: previous.data };
          });
        });
      }

      function revealSaved() {
        if (savedPath === '') return;
        apiCall('local.reveal', { path: savedPath }).catch(function () { /* the file manager may refuse */ });
      }

      function addRoot() {
        if (busy) return;
        setBusy(true);
        apiCall('settings.get').then(function (settings) {
          var roots = settings && Array.isArray(settings.extraRoots) ? settings.extraRoots.slice() : [];
          var dir = outsideDirOf(filePath);
          if (dir && roots.indexOf(dir) < 0) roots.push(dir);
          return apiCall('settings.update', { extraRoots: roots });
        }).then(function () {
          setBusy(false);
          read(0, false);
        }, function (error) {
          setBusy(false);
          setLoad({ loading: false, more: false, error: error, data: null });
        });
      }

      var toolbar = h(FileHead, {
        name: basename(filePath) || filePath,
        path: filePath,
        size: load.data ? load.data.size : null,
        extra: h('span', { className: 'rw-chip' }, t('outsideBadge')),
        actions: h(React.Fragment, null,
          h('button', {
            type: 'button',
            className: 'rw-icon-btn',
            title: t('outsideCopyPath'),
            'aria-label': t('outsideCopyPath'),
            onClick: copyPath,
          }, IconLink(14)),
          h('button', {
            type: 'button',
            className: 'rw-icon-btn',
            title: t('outsideDownload'),
            'aria-label': t('outsideDownload'),
            disabled: downloading,
            onClick: download,
          }, IconDownload(14)),
          h('button', {
            type: 'button',
            className: 'rw-icon-btn',
            title: t('outsideReload'),
            'aria-label': t('outsideReload'),
            disabled: load.loading || load.more,
            onClick: function () { read(0, false); },
          }, IconRefresh(14))),
      });
      var body;
      if (load.loading) {
        body = h('div', { className: 'rw-doc-loading' }, h('div', { className: 'rw-spinner' }), h('span', null, t('loading')));
      } else if (load.error && !load.data) {
        // A folder outside the workspace is not a permission problem: nothing
        // here can open it, so say so instead of offering an allow-list entry.
        var blocked = load.error.code === 'BAD_REQUEST';
        var isDir = load.error.code === 'FS_IS_DIR' || load.error.code === 'FS_NOT_DIRECTORY';
        body = h('div', { className: 'rw-doc-body' },
          h(Banner, { kind: 'warn' }, messageOf(load.error, t, locale)),
          h('div', { className: 'rw-outside-actions' },
            blocked && !isDir
              ? h('button', { className: 'rw-btn rw-btn-sm rw-btn-primary', disabled: busy, onClick: addRoot },
                t('outsideAddRoot', { dir: outsideDirOf(filePath) }))
              : null,
            h('div', { className: 'rw-hint' }, isDir ? t('linkFolder', { path: filePath }) : t('outsideNote'))));
      } else {
        var data = load.data || {};
        var shown = Number(data.shown) || 0;
        var total = Number(data.size) || 0;
        var canMore = Boolean(data.truncated) && shown < CEILING_BYTES;
        var footer = h('div', { className: 'rw-outside-footer' },
          h('span', { className: 'rw-hint' }, t('outsideShown', { shown: formatBytes(shown), total: formatBytes(total) })),
          typeof data.mtime === 'number' && data.mtime > 0
            ? h('span', { className: 'rw-hint' }, t('outsideMtime', { when: new Date(data.mtime).toLocaleString() }))
            : null,
          note ? h('span', { className: 'rw-hint' }, note) : null,
          savedPath !== '' ? h('button', {
            className: 'rw-btn rw-btn-sm rw-btn-ghost',
            title: t('outsideReveal'),
            'aria-label': t('outsideReveal'),
            onClick: revealSaved,
          }, t('outsideReveal')) : null,
          canMore
            ? h('button', { className: 'rw-btn rw-btn-sm', disabled: load.more, onClick: loadMore },
              load.more ? t('loading') : t('outsideLoadMore'))
            : null,
          Boolean(data.truncated) && !canMore
            ? h('span', { className: 'rw-hint' }, t('outsideCeiling', { size: formatBytes(CEILING_BYTES) }))
            : null);
        if (isImage) {
          var picture = image.error
            ? h('div', { className: 'rw-outside-actions' }, h(Banner, { kind: 'warn' }, messageOf(image.error, t, locale)))
            : image.data
              ? h('img', {
                className: 'rw-outside-image',
                alt: basename(filePath),
                src: 'data:' + String(image.data.mime || 'application/octet-stream') + ';base64,' + String(image.data.base64 || ''),
                onError: function () {
                  setImage({ loading: false, error: { code: 'FS_DECODE', message: t('imageBroken') }, data: null });
                },
              })
              : h('div', { className: 'rw-doc-loading' }, h('div', { className: 'rw-spinner' }), h('span', null, t('loading')));
          body = h('div', { className: 'rw-doc-body' }, picture, footer);
        } else {
          body = h('div', { className: 'rw-doc-body' },
            data.binary
              ? h('div', { className: 'rw-outside-actions' }, h('div', { className: 'rw-hint' }, t('outsideBinary', { size: formatBytes(total) })))
              : h('pre', { className: 'rw-outside-text' }, typeof data.content === 'string' ? data.content : ''),
            footer);
        }
      }
      return h('div', { className: 'rw-editor-pane' }, toolbar, body);
    }

    function RemoteFileTab(props) {
      var ctx = props.ctx;
      var t = props.t;
      var locale = props.locale;
      var tab = props.tab;
      var meta = tab && tab.meta ? tab.meta : {};
      var scope = meta.linkedId
        ? { kind: 'linked', id: meta.linkedId }
        : meta.remoteId
          ? { kind: 'remote', id: meta.remoteId }
          : { kind: 'workspace', id: meta.workspaceId };
      var filePath = tab && tab.path ? tab.path : '';
      var visible = props.visible !== false;
      // D2: this tab used to be a plain code editor only, so the same Markdown
      // opened here (placeholder paths, references) had no preview while the
      // very same file opened in the directory panel did. Mirror that dispatch.
      var docKind = documentKindOf(filePath);
      var linkNoteRef = useState('');
      var linkNote = linkNoteRef[0];
      var setLinkNote = linkNoteRef[1];
      function openPreviewLink(href) {
        scopeRootOf(scope).then(function (root) {
          var resolved = resolveLinkTarget(filePath, href);
          if (!resolved) return;
          if (/[\\/]$/.test(resolved)) { setLinkNote(t('linkFolder', { path: resolved })); return; }
          if (!isInsideRoot(root, resolved)) { setLinkNote(t('linkOutside', { path: resolved })); return; }
          var service = sidebarService(ctx);
          if (!service || typeof service.openTab !== 'function') return;
          var source = { kind: scope.kind, id: scope.id, name: meta.linkedName || meta.remoteName || '' };
          openRemoteFileTab(service, props.scope, source, resolved);
        }, function () { /* a failed lookup leaves the link alone */ });
      }
      // A file tab whose target vanished closes itself; the panel that opened it
      // is gone, so the sidebar is the only thing that can reclaim the tab.
      function closeSelf() {
        try {
          var service = sidebarService(ctx);
          if (service && typeof service.closeTab === 'function' && tab && tab.id) service.closeTab(tab.id, props.scope);
        } catch (error) { /* no sidebar attached */ }
      }
      // A sidebar tab outlives the panel that opened it, so nothing else ever
      // re-reads this file: probe it now and then and reclaim the tab once the
      // path is gone (a rename inside a session is the usual cause).
      useEffect(function () {
        // An outside file has no workspace scope to stat; its own view handles
        // the reads and their errors.
        if (meta.outside === true) return function () { /* nothing to probe */ };
        var cancelled = false;
        var timer = setInterval(function () {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          apiCall('fs.stat', Object.assign({ path: filePath }, scopeParams(scope))).then(function () { return null; }, function (error) {
            if (cancelled || !error || error.code !== 'FS_NOT_FOUND') return;
            closeSelf();
          });
        }, 10000);
        return function () { cancelled = true; clearInterval(timer); };
      }, [filePath, scope.kind, scope.id]);

      var pane = meta.outside === true
        ? h(OutsideFileView, { t: t, locale: locale, scope: scope, filePath: filePath })
        : docKind === 'image'
        ? h(ImagePreview, { ctx: ctx, t: t, locale: locale, scope: scope, path: filePath, local: false })
        : docKind === 'html'
          ? h(HtmlPreview, { ctx: ctx, t: t, locale: locale, scope: scope, path: filePath, local: false })
          : docKind && docKind !== 'csv'
            ? h(DocumentPane, { ctx: ctx, t: t, locale: locale, scope: scope, path: filePath, local: false, visible: visible, onMissing: closeSelf, onOpenLink: openPreviewLink })
            : h(RemoteFileEditor, {
              ctx: ctx, t: t, locale: locale,
              scope: scope,
              path: filePath,
              visible: visible,
              tabId: tab ? tab.id : undefined,
              sessionId: props.scope ? props.scope.sessionId : undefined,
              onMissing: closeSelf,
            });
      return h('div', { className: 'rw-editor-pane' },
        linkNote ? h('div', { style: { padding: '6px 10px 0' } }, h(Banner, { kind: 'warn', onClose: function () { setLinkNote(''); } }, linkNote)) : null,
        pane);
    }

    // ── tree ───────────────────────────────────────────────────────────────

    // F5: the row tooltip shows where a file lives, which is the one thing a
    // hover cannot tell you about time. One stat per row per 5 s is cheap and
    // keeps the tree quiet otherwise.
    var ROW_STAT_TTL_MS = 5000;
    var rowStatCache = new Map();
    var panelRefreshListeners = new Set();
    var showHiddenListeners = new Set();
    // D4: a claimed file may sit in a folder the tree has never listed. After the
    // refresh the panel replays this reveal so the directory opens on it.
    var revealListeners = new Set();

    function dirOfPath(filePath) {
      var value = String(filePath || '');
      var parent = value.replace(/[\\/][^\\/]*$/, '');
      return parent === value ? value : parent;
    }

    function requestPanelReveal(side, dirPath) {
      revealListeners.forEach(function (listener) {
        try { listener(side, dirPath); } catch (error) { /* a stale panel */ }
      });
    }
    // Chat links are claimed outside the panel, yet the tree has to show what they
    // just opened: ask whoever is mounted to drop its listings and re-read them.
    function requestPanelRefresh() {
      rowStatCache.clear();
      panelRefreshListeners.forEach(function (listener) {
        try { listener(); } catch (error) { /* a stale panel */ }
      });
    }

    // A claimed dot-file would be invisible in a tree that hides them.
    function forceShowHidden() {
      rememberShowHidden(true);
      showHiddenListeners.forEach(function (listener) {
        try { listener(true); } catch (error) { /* a stale panel */ }
      });
    }

    function rowStatKey(side, filePath) {
      return (side === 'remote' ? 'r:' : 'l:') + filePath;
    }

    function decorateRowStat(row, side, filePath, scope, t, locale) {
      if (!row || !filePath) return;
      var key = rowStatKey(side, filePath);
      var cached = rowStatCache.get(key);
      if (cached && Date.now() - cached.at < ROW_STAT_TTL_MS) {
        row.title = cached.text;
        return;
      }
      row.title = filePath;
      var method = side === 'remote' ? 'fs.stat' : 'local.stat';
      var params = side === 'remote'
        ? Object.assign({ path: filePath }, scopeParams(scope))
        : { path: filePath };
      apiCall(method, params).then(function (result) {
        var stamp = Number(result && result.mtime);
        var when = stamp > 0 ? new Date(stamp).toLocaleString() : '-';
        var text = filePath + '\n' + t('rowModifiedAt', { when: when })
          + (result && result.type === 'dir' ? '' : ' · ' + formatBytes(result && result.size));
        rowStatCache.set(key, { at: Date.now(), text: text });
        if (row.isConnected) row.title = text;
      }).catch(function () { /* a tooltip is not worth a notice */ });
    }

    /** A row behaves like a folder when it is one, or a link that resolves to one. */
    function rowIsDir(entry) {
      return Boolean(entry) && (entry.type === 'dir' || entry.linkTarget === 'dir');
    }

    /** A link whose target no longer exists (the Host could not resolve it). */
    function rowIsBrokenLink(entry) {
      return Boolean(entry) && entry.type === 'symlink' && entry.linkTarget === 'broken';
    }

    /**
     * Display order for one directory: folders first, then name or newest
     * first. Sorting lives in the client so switching it never re-fetches.
     */
    function orderTreeEntries(entries, sortMode) {
      var list = (entries || []).slice();
      var byTime = sortMode === 'mtime';
      list.sort(function (left, right) {
        var leftDir = rowIsDir(left);
        var rightDir = rowIsDir(right);
        if (leftDir !== rightDir) return leftDir ? -1 : 1;
        if (byTime) {
          var delta = (Number(right.mtime) || 0) - (Number(left.mtime) || 0);
          if (delta !== 0) return delta;
        }
        return String(left.name).localeCompare(String(right.name));
      });
      return list;
    }

    function TreeDirectory(props) {
      var path = props.path;
      var name = props.name;
      var depth = props.depth;
      var source = props.source;
      var t = props.t;
      var locale = props.locale;
      var expanded = props.expanded;
      var toggle = props.toggle;
      var state = props.state;
      var onSelect = props.onSelect;
      var onPin = props.onPin;
      var onSelectPath = props.onSelectPath;
      var onContextMenu = props.onContextMenu;
      var selectedPath = props.selectedPath;
      var isOpen = expanded.has(path);
      var entry = state.entries.get(path) || { loading: false, error: null, entries: [] };
      var shownEntries = orderTreeEntries(entry.entries, props.sortMode);
      var childSiblings = shownEntries.map(function (item) {
        return { path: item.path, name: item.name, isDir: rowIsDir(item) };
      });
      // Hovering over a collapsed folder during a drag expands it after a short
      // delay, so dropping into a nested folder does not require two passes.
      // A listing that never settles (dropped socket, aborted request) has to
      // stop looking like progress at some point.
      var stalledState = useState(false);
      var stalled = stalledState[0];
      var setStalled = stalledState[1];
      var dragOpenTimer = useRef(null);

      useEffect(function () {
        if (!entry.loading) { setStalled(false); return undefined; }
        var timer = setTimeout(function () { setStalled(true); }, TREE_LIST_TIMEOUT_MS);
        return function () { clearTimeout(timer); };
      }, [entry.loading, path]);

      useEffect(function () {
        return function () {
          if (dragOpenTimer.current) clearTimeout(dragOpenTimer.current);
        };
      }, []);

      useEffect(function () {
        // `load` is guarded per path, so asking again while a request is in
        // flight costs nothing; doing it whenever the record is unsettled also
        // heals one restored from panel memory still flagged as loading.
        if (isOpen && !entry.loaded && !entry.error) props.load(path);
      }, [isOpen, entry.loading, entry.loaded, entry.error]);

      var children = [];
      if (isOpen) {
        if (entry.loading) {
          children.push(stalled
            ? h('button', {
              key: 'loading',
              type: 'button',
              className: 'rw-row-msg',
              style: { width: '100%', border: 0, background: 'transparent', cursor: 'pointer', textAlign: 'left' },
              onClick: function () { setStalled(false); props.retry(path); },
            }, IconAlert(12), t('listTimedOut'))
            : h('div', { key: 'loading', className: 'rw-row-msg' }, Spinner(12), t('loading')));
        }
        else if (entry.error) children.push(h('button', {
          key: 'error',
          type: 'button',
          className: 'rw-row-msg',
          style: { color: 'var(--dsw-alias-state-error-primary)', width: '100%', border: 0, background: 'transparent', cursor: 'pointer', textAlign: 'left' },
          onClick: function () { props.load(path); },
        }, IconAlert(12), messageOf(entry.error, t, locale)));
        else if (entry.entries.length === 0) children.push(h('div', { key: 'empty', className: 'rw-row-msg' }, t('noEntries')));
        else {
          shownEntries.forEach(function (child) {
            if (rowIsDir(child)) {
              children.push(h(TreeDirectory, {
                key: child.path,
                path: child.path,
                name: child.name,
                depth: depth + 1,
                source: source,
                t: t,
                locale: locale,
                expanded: expanded,
                toggle: toggle,
                state: state,
                load: props.load,
                retry: props.retry,
                loadMore: props.loadMore,
                onSelect: onSelect,
                onPin: onPin,
                onSelectPath: onSelectPath,
                onContextMenu: onContextMenu,
                onDragStart: props.onDragStart,
                onDropOnPath: props.onDropOnPath,
                selectedPath: selectedPath,
                selectedSet: props.selectedSet,
                siblings: childSiblings,
                statSide: props.statSide || 'remote',
              }));
            } else if (child.type === 'file' || child.type === 'symlink') {
              var active = selectedPath === child.path || Boolean(props.selectedSet && props.selectedSet.has(child.path));
              children.push(h('button', {
                key: child.path,
                type: 'button',
                role: 'treeitem',
                'aria-level': depth + 1,
                'aria-selected': active,
                className: 'rw-row' + (active ? ' is-active' : ''),
                style: { paddingLeft: 6 + (depth + 1) * 12 },
                title: rowIsBrokenLink(child) ? child.path + '\n' + t('linkBroken') : child.path,
                draggable: Boolean(props.onDragStart),
                onDragStart: function (event) {
                  if (props.onDragStart) props.onDragStart(event, { path: child.path, name: child.name, isDir: false });
                },
                onClick: function (event) {
                  if (onSelectPath) onSelectPath({ path: child.path, name: child.name, isDir: false, siblings: childSiblings, event: event });
                  if (event.detail !== 2) onSelect(child.path);
                },
                onDoubleClick: function () { if (onPin) onPin(child.path); },
                onMouseEnter: function (event) {
                  decorateRowStat(event.currentTarget, props.statSide || 'remote', child.path, source, t, locale);
                },
                onKeyDown: function (event) {
                  // ← on a file folds the focus back onto its parent folder,
                  // which is what a file tree is expected to do.
                  if (event.key !== 'ArrowLeft') return;
                  var owner = event.currentTarget.closest('[data-dir-path]');
                  // The folder header is the wrapper's previous sibling, not a
                  // child of it, so look sideways first and fall back inside.
                  var header = owner ? owner.previousElementSibling : null;
                  if (!header || String(header.getAttribute('role')) !== 'treeitem') {
                    header = owner ? owner.querySelector('[data-dir-path]') : null;
                  }
                  if (!header) return;
                  event.preventDefault();
                  event.stopPropagation();
                  header.focus();
                },
                onContextMenu: function (event) {
                  if (!onContextMenu) return;
                  event.preventDefault();
                  event.stopPropagation();
                  onContextMenu({ path: child.path, name: child.name, isDir: false, event: event });
                },
              },
                h('span', { className: 'rw-chevron' }),
                h(FileGlyph, { name: child.name, size: 13 }),
                h('span', { className: 'rw-row-name' }, child.name),
                rowIsBrokenLink(child) ? h('span', { className: 'rw-row-tag' }, t('linkBroken')) : null,
                h('span', { className: 'rw-row-size' }, formatBytes(child.size))));
            }
          });
          if (entry.hasMore) {
            children.push(h('button', {
              key: 'more',
              type: 'button',
              className: 'rw-row-msg rw-load-more',
              style: { paddingLeft: 6 + (depth + 1) * 12 },
              disabled: Boolean(entry.loadingMore),
              onClick: function () { if (props.loadMore) props.loadMore(path); },
            }, entry.loadingMore ? Spinner(12) : null,
            entry.moreError
              ? messageOf(entry.moreError, t, locale)
              : t('loadMore', { count: Math.max((entry.total || 0) - (Number.isFinite(entry.raw) ? entry.raw : entry.entries.length), 0) })));
          }
        }
      }

      return h(React.Fragment, null,
        h('button', {
          type: 'button',
          role: 'treeitem',
          'aria-level': depth + 1,
          'aria-expanded': isOpen,
          'data-dir-path': path,
          className: 'rw-row' + (selectedPath === path || (props.selectedSet && props.selectedSet.has(path)) ? ' is-active' : ''),
          style: { paddingLeft: 6 + depth * 12 },
          title: path,
          draggable: Boolean(props.onDragStart),
          onDragStart: function (event) {
            if (props.onDragStart) props.onDragStart(event, { path: path, name: name, isDir: true });
          },
          onClick: function (event) {
            if (onSelectPath) onSelectPath({ path: path, name: name, isDir: true, siblings: props.siblings || [], event: event });
            if (event.detail !== 2) toggle(path);
          },
          onMouseEnter: function (event) {
            decorateRowStat(event.currentTarget, props.statSide || 'remote', path, source, t, locale);
          },
          onKeyDown: function (event) {
            if (event.key === 'ArrowRight') {
              event.preventDefault();
              if (!isOpen) { toggle(path); return; }
              var group = event.currentTarget.nextElementSibling;
              var first = group ? group.querySelector('[role="treeitem"]') : null;
              if (first) first.focus();
            } else if (event.key === 'ArrowLeft') {
              event.preventDefault();
              if (isOpen) { toggle(path); return; }
              // The header sits inside the parent folder's wrapper, so the
              // parent is found from the element that contains it.
              var host = event.currentTarget.parentElement;
              var owner = host ? host.closest('[data-dir-path]') : null;
              var header = owner ? owner.previousElementSibling : null;
              if (header && String(header.getAttribute('role')) === 'treeitem') header.focus();
            }
          },
          onDragOver: function (event) {
            if (!props.onDropOnPath) return;
            event.preventDefault();
            event.stopPropagation();
            try { event.dataTransfer.dropEffect = 'copy'; } catch (error) { /* ignore */ }
            event.currentTarget.classList.add('is-drop-target');
            if (!isOpen && !dragOpenTimer.current) {
              dragOpenTimer.current = setTimeout(function () {
                dragOpenTimer.current = null;
                toggle(path);
              }, 700);
            }
          },
          onDragLeave: function (event) {
            event.currentTarget.classList.remove('is-drop-target');
            if (dragOpenTimer.current) {
              clearTimeout(dragOpenTimer.current);
              dragOpenTimer.current = null;
            }
          },
          onDrop: function (event) {
            event.currentTarget.classList.remove('is-drop-target');
            if (dragOpenTimer.current) {
              clearTimeout(dragOpenTimer.current);
              dragOpenTimer.current = null;
            }
            if (props.onDropOnPath) props.onDropOnPath(path, event);
          },
          onContextMenu: function (event) {
            if (!onContextMenu) return;
            event.preventDefault();
            event.stopPropagation();
            onContextMenu({ path: path, name: name, isDir: true, event: event });
          },
        },
          h('span', { className: 'rw-chevron' + (isOpen ? ' is-open' : '') }, IconChevron(12)),
          h(FileGlyph, { name: name, dir: true, open: isOpen, size: 13 }),
          h('span', { className: 'rw-row-name' }, name)),
        // The wrapper carries the folder path so a child row can walk back up
        // to the folder that owns it (← from a file focuses its folder).
        children.length > 0 ? h('div', { className: 'rw-tree-children', 'data-dir-path': path }, children) : null);
    }

    function WorkspaceTreeSource(props) {
      var source = props.source;
      var t = props.t;
      var locale = props.locale;
      var openState = useState(false);
      var open = openState[0];
      var setOpen = openState[1];
      var expandedState = useState(function () { return new Set(); });
      var expanded = expandedState[0];
      var setExpanded = expandedState[1];
      var cacheState = useState({ entries: new Map() });
      var cache = cacheState[0];
      var setCache = cacheState[1];

      function toggle(path) {
        setExpanded(function (previous) {
          var next = new Set(previous);
          if (next.has(path)) next.delete(path);
          else next.add(path);
          return next;
        });
      }

      function listRequest(path, offset) {
        return Object.assign({ path: path, limit: TREE_PAGE_SIZE, offset: offset }, scopeParams(source));
      }

      function load(path) {
        // Ref-based guard: a state setter callback is not a lock, so checking
        // record.loading inside setCache would still fire duplicate requests.
        if (pending.current.has(path)) return;
        pending.current.add(path);
        setCache(function (previous) {
          var entries = new Map(previous.entries);
          var existing = entries.get(path) || {};
          entries.set(path, { loading: true, error: null, entries: existing.entries || [], loaded: existing.loaded });
          return { entries: entries };
        });
        apiCall('fs.list', listRequest(path, 0)).then(function (result) {
          pending.current.delete(path);
          setCache(function (previous) {
            var entries = new Map(previous.entries);
            entries.set(path, {
              loading: false,
              error: null,
              loaded: true,
              entries: result.entries || [],
              raw: (result.entries || []).length,
              total: Number(result.total) || (result.entries || []).length,
              hasMore: Boolean(result.hasMore),
            });
            return { entries: entries };
          });
          setExpanded(function (previous) {
            var next = new Set(previous);
            next.add(path);
            return next;
          });
        }).catch(function (error) {
          pending.current.delete(path);
          setCache(function (previous) {
            var entries = new Map(previous.entries);
            entries.set(path, { loading: false, error: error, loaded: false, entries: [] });
            return { entries: entries };
          });
        });
      }

      function retry(path) {
        pending.current.delete(path);
        load(path);
      }

      function loadMore(path) {
        var record = cache.entries.get(path);
        if (!record || record.loadingMore || !record.hasMore) return;
        var offset = Number.isFinite(Number(record.raw)) ? Number(record.raw) : (record.entries || []).length;
        setCache(function (previous) {
          var entries = new Map(previous.entries);
          var current = entries.get(path);
          if (current) entries.set(path, Object.assign({}, current, { loadingMore: true }));
          return { entries: entries };
        });
        apiCall('fs.list', listRequest(path, offset)).then(function (result) {
          setCache(function (previous) {
            var entries = new Map(previous.entries);
            var current = entries.get(path) || { entries: [] };
            entries.set(path, Object.assign({}, current, {
              loadingMore: false,
              loaded: true,
              entries: current.entries.concat(result.entries || []),
              raw: offset + (result.entries || []).length,
              total: Number(result.total) || current.total,
              hasMore: Boolean(result.hasMore),
            }));
            return { entries: entries };
          });
        }).catch(function (error) {
          setCache(function (previous) {
            var entries = new Map(previous.entries);
            var current = entries.get(path);
            if (current) entries.set(path, Object.assign({}, current, { loadingMore: false, moreError: error }));
            return { entries: entries };
          });
        });
      }

      useEffect(function () {
        if (!open) return;
        var root = source.remotePath;
        setExpanded(function (previous) {
          if (previous.has(root)) return previous;
          var next = new Set(previous);
          next.add(root);
          return next;
        });
        var record = cache.entries.get(root);
        if (!record || (!record.loaded && !record.error)) load(root);
      }, [open]);

      return h('div', { className: 'rw-tree-ws' },
        h('button', {
          type: 'button',
          className: 'rw-tree-ws-head',
          onClick: function () { setOpen(function (value) { return !value; }); },
          'aria-expanded': open,
          title: source.name + ' · ' + statusTitle(t, source),
        },
          h('span', { className: 'rw-chevron' + (open ? ' is-open' : '') }, IconChevron(12)),
          h('span', { className: 'rw-icon-chip' + (source.kind === 'linked' ? ' rw-icon-chip-link' : ''), style: { width: 24, height: 24, borderRadius: 7 } },
            source.kind === 'linked' ? IconLinkedWorkspace(13) : source.kind === 'remote' ? IconRemoteWorkspace(13) : IconFolderTree(13)),
          h('span', { className: 'rw-tree-ws-title' },
            h('span', { className: 'rw-tree-ws-name' }, source.name),
            h('span', { className: 'rw-tree-ws-sub' }, source.username + '@' + source.host
              + (source.kind === 'linked' ? ' · ' + t('linkedChip') : source.kind === 'remote' ? ' · ' + t('remoteChip') : ''))),
          h(StatusPill, { status: source.status, t: t })),
        open
          ? h('div', {
            className: 'rw-tree-body',
            role: 'tree',
            'aria-label': source.name,
            // D3: ↑/↓/Home/End walk the visible rows; ←/→ are handled per row
            // (expand/collapse a folder, fold back up from a file).
            onKeyDown: function (event) { handleListKeys(event, event.currentTarget, '[role="treeitem"]'); },
          },
            h(TreeDirectory, {
              path: source.remotePath,
              name: '/',
              depth: 0,
              source: source,
              t: t,
              locale: locale,
              expanded: expanded,
              toggle: toggle,
              state: { entries: cache.entries },
              load: load,
              retry: retry,
              loadMore: loadMore,
              onSelect: props.onSelect,
              selectedPath: props.selectedPath,
              statSide: 'remote',
            }))
          : null);
    }

    // ── add workspace flows ────────────────────────────────────────────────

    function HostList(props) {
      var t = props.t;
      var hosts = props.hosts || [];
      if (props.loading) return h('div', { className: 'rw-inline rw-muted', style: { padding: '10px 2px', fontSize: 12 } }, Spinner(13), t('loading'));
      if (hosts.length === 0) return h(Banner, { kind: 'warn' }, t('emptyHint'));
      return h('div', { className: 'rw-host-list', role: 'listbox', 'aria-label': t('stepHost') },
        hosts.map(function (host) {
          var on = host.id === props.selectedId;
          var usable = host.hasCredential !== false;
          return h('button', {
            key: host.id,
            type: 'button',
            role: 'option',
            'aria-selected': on,
            title: host.name,
            className: 'rw-host' + (on ? ' is-on' : ''),
            onClick: function () { if (props.onSelect) props.onSelect(host); },
          },
            h('span', { className: 'rw-file-icon', style: { color: on ? 'var(--dsw-alias-brand-primary)' : undefined } }, IconServer(16)),
            h('span', { className: 'rw-host-main' },
              h('span', { className: 'rw-host-name' }, host.name),
              h('span', { className: 'rw-host-meta' }, host.username + '@' + host.host + ':' + host.port)),
            usable
              ? h('span', { className: 'rw-chip' }, host.source === 'ssh-config' ? t('sourceConfig') : t('sourceManager'))
              : h('span', { className: 'rw-chip', style: { color: 'var(--dsw-alias-state-warn-primary)' } }, t('needPassword')));
        }));
    }

    // Password field for a host that has no usable key. The plugin keeps the
    // secret itself, so this works without the optional `dsh-ssh-tunnel` plugin.
    function SshCredentialField(props) {
      var t = props.t;
      var host = props.host;
      if (!host) return null;
      var stored = host.hasStoredPassword === true;
      var needed = host.hasCredential === false || host.authType === 'password';
      if (!needed && !stored) return null;
      var checkState = useState({ busy: false, ok: false, message: '' });
      var check = checkState[0];
      var setCheck = checkState[1];
      var inputRef = useRef(null);
      // Selecting a host that still needs a secret should put the cursor in the
      // password box, so the dialog asks for it instead of leaving the user to
      // find the field.
      useEffect(function () {
        if (!needed && !stored) return;
        var node = inputRef.current;
        if (node && typeof node.focus === 'function') node.focus();
      }, [host.id, needed, stored]);
      function verify() {
        if (check.busy || props.busy) return;
        var value = props.value || '';
        if (value === '') { setCheck({ busy: false, ok: false, message: t('sshPasswordRequired') }); return; }
        setCheck({ busy: true, ok: false, message: '' });
        apiCall('hosts.credentials', { hostId: host.id, password: value })
          .then(function () { return apiCall('hosts.browse', { hostId: host.id, path: '' }); })
          .then(function () {
            setCheck({ busy: false, ok: true, message: t('sshPasswordOk') });
            if (props.onVerified) props.onVerified();
          })
          .catch(function (err) {
            setCheck({ busy: false, ok: false, message: t('sshPasswordFailed') + ' ' + messageOf(err, t, props.locale) });
            if (props.onVerified) props.onVerified();
          });
      }
      return h('div', { className: 'rw-field' },
        h('div', { className: 'rw-label' }, t('sshPassword')),
        h('div', { className: 'rw-inline' },
          h('input', {
            className: 'rw-input',
            type: 'password',
            ref: inputRef,
            value: props.value || '',
            placeholder: stored ? t('sshPasswordStored') : t('sshPasswordPlaceholder'),
            autoComplete: 'new-password',
            spellCheck: false,
            disabled: props.busy,
            onChange: function (event) { props.onChange(event.currentTarget.value); },
            onKeyDown: function (event) { if (event.key === 'Enter' && props.onSubmit) props.onSubmit(); },
          }),
          h('button', {
            type: 'button',
            className: 'rw-btn rw-btn-sm',
            disabled: check.busy || props.busy,
            onClick: verify,
          }, check.busy ? t('sshVerifying') : t('sshVerify'))),
        check.message
          ? h('div', { className: 'rw-hint', style: check.ok ? { color: '#3fb950' } : { color: '#f85149' } }, check.message)
          : h('div', { className: 'rw-hint' }, needed && !stored ? t('sshPasswordHint') : t('sshPasswordStoredHint')));
    }

    function AddWorkspaceFlow(props) {      var ctx = props.ctx;
      var t = props.t;
      var locale = props.locale;
      var onDone = props.onDone;
      var onCancel = props.onCancel;

      var hostState = useState({ loading: true, hosts: [], error: null });
      var hostData = hostState[0];
      var setHostData = hostState[1];
      var selectedState = useState('');
      var selectedHostId = selectedState[0];
      var setSelectedHostId = selectedState[1];
      var pathState = useState('');
      var remotePath = pathState[0];
      var setRemotePath = pathState[1];
      var localPathState = useState('');
      var localPath = localPathState[0];
      var setLocalPath = localPathState[1];
      var nameState = useState('');
      var name = nameState[0];
      var setName = nameState[1];
      var mirrorState = useState(false);
      var mirror = mirrorState[0];
      var setMirror = mirrorState[1];
      var busyState = useState(false);
      var busy = busyState[0];
      var setBusy = busyState[1];
      var errorState = useState('');
      var error = errorState[0];
      var setError = errorState[1];
      var remoteOpenState = useState(false);
      var remoteOpen = remoteOpenState[0];
      var setRemoteOpen = remoteOpenState[1];
      var localOpenState = useState(false);
      var localOpen = localOpenState[0];
      var setLocalOpen = localOpenState[1];
      var passwordState = useState('');
      var password = passwordState[0];
      var setPassword = passwordState[1];

      var loadHosts = useCallback(function () {
        setHostData(function (previous) { return { loading: previous.hosts.length === 0, hosts: previous.hosts, error: null }; });
        apiCall('hosts.list', {}).then(function (result) {
          setHostData({ loading: false, hosts: result.hosts || [], error: null });
          setSelectedHostId(function (current) {
            if (current) return current;
            return result.hosts && result.hosts.length > 0 ? result.hosts[0].id : '';
          });
        }).catch(function (err) {
          setHostData({ loading: false, hosts: [], error: err });
        });
      }, []);

      useEffect(function () { loadHosts(); }, [loadHosts]);

      function chooseHost(host) {
        setSelectedHostId(host.id);
        setPassword('');
        setError('');
        setRemoteOpen(false);
        if (remotePath.trim() === '' && host && host.hasCredential !== false) {
          apiCall('hosts.browse', { hostId: host.id }).then(function (result) {
            setRemotePath(function (current) { return current.trim() === '' ? result.home : current; });
          }).catch(function () { /* silent prefill */ });
        }
      }

      function selectedHost() {
        return hostData.hosts.filter(function (item) { return item.id === selectedHostId; })[0] || null;
      }

      function needsPassword(host) {
        if (!host) return false;
        if (host.hasCredential === false) return true;
        return host.authType === 'password' && host.hasStoredPassword !== true;
      }

      function submit() {
        if (busy) return;
        if (!selectedHostId) { setError(t('stepHost')); return; }
        var trimmedRemote = remotePath.trim();
        if (trimmedRemote === '') { setError(t('stepPath')); return; }
        var trimmedLocal = localPath.trim();
        if (trimmedLocal === '') { setBusy(false); setError(t('stepLocalPath')); return; }
        var typedPassword = password;
        if (needsPassword(selectedHost()) && typedPassword === '') { setError(t('sshPasswordRequired')); return; }
        setBusy(true);
        setError('');
        var stored = typedPassword === ''
          ? Promise.resolve()
          : apiCall('hosts.credentials', { hostId: selectedHostId, password: typedPassword }).then(loadHosts);
        stored.then(function () {
          return apiCall('linked.create', {
            hostId: selectedHostId,
            remotePath: trimmedRemote,
            localPath: trimmedLocal,
            name: name.trim(),
            mirror: mirror,
          });
        }).then(function () {
          setBusy(false);
          bus.emit();
          if (onDone) onDone();
        }).catch(function (err) {
          setBusy(false);
          setError(t('addLinkedFailed') + '：' + messageOf(err, t, locale));
        });
      }

      if (props.submitRef) props.submitRef.current = { submit: submit, busy: busy };

      return h('div', { className: 'rw-add' },
        h('div', { className: 'rw-inline', style: { justifyContent: 'space-between' } },
          h('div', { className: 'rw-add-title' }, t('createLinked'))),
        h('div', { className: 'rw-field' },
          h('div', { className: 'rw-label' }, t('stepHost')),
          h(HostList, { t: t, hosts: hostData.hosts, loading: hostData.loading, selectedId: selectedHostId, onSelect: chooseHost }),
          hostData.error ? h(Banner, { kind: 'error' }, t('hostsFailed') + '：' + messageOf(hostData.error, t, locale)) : null),
        h(SshCredentialField, {
          t: t, locale: locale, host: selectedHost(), value: password, busy: busy,
          onChange: setPassword, onSubmit: submit, onVerified: loadHosts,
        }),
        h('div', { className: 'rw-field' },
          h('div', { className: 'rw-label' }, t('stepPath')),
          h('div', { className: 'rw-input-row' },
            h('input', {
              className: 'rw-input rw-input-mono',
              value: remotePath,
              placeholder: t('pathPlaceholder'),
              spellCheck: false,
              autoComplete: 'off',
              onChange: function (event) { setRemotePath(event.currentTarget.value); },
              onKeyDown: function (event) { if (event.key === 'Enter') submit(); },
            }),
            h('button', {
              type: 'button', className: 'rw-btn',
              onClick: function () { setRemoteOpen(function (value) { return !value; }); },
              disabled: !selectedHostId,
            }, IconFolder(13), remoteOpen ? t('cancel') : t('browse'))),
          remoteOpen
            ? h(RemotePathPicker, {
              t: t, locale: locale, hostId: selectedHostId,
              initialPath: remotePath,
              onPick: function (picked) { setRemotePath(picked); setRemoteOpen(false); },
            })
            : null,
          h('div', { className: 'rw-hint' }, t('diskHint'))),
        h('div', { className: 'rw-field' },
            h('div', { className: 'rw-label' }, t('stepLocalPath')),
            h('div', { className: 'rw-input-row' },
              h('input', {
                className: 'rw-input rw-input-mono',
                value: localPath,
                placeholder: t('localPathPlaceholder'),
                spellCheck: false,
                onChange: function (event) { setLocalPath(event.currentTarget.value); },
              }),
              h('button', {
                type: 'button', className: 'rw-btn',
                onClick: function () { setLocalOpen(function (value) { return !value; }); },
              }, IconFolder(13), localOpen ? t('cancel') : t('browse'))),
            localOpen
              ? h(LocalPathPicker, {
                t: t, locale: locale, initialPath: localPath,
                onPick: function (picked) { setLocalPath(picked); setLocalOpen(false); },
              })
              : null,
            h('div', { className: 'rw-hint' }, t('linkedFlowHint')),
            h('div', { className: 'rw-inline', style: { marginTop: 4 } },
              h(Switch, {
                checked: mirror, onChange: setMirror, label: t('mirrorLabel'),
                text: t('mirrorLabel'),
              })),
            h('div', { className: 'rw-hint' }, t('mirrorHint'))),
        h('div', { className: 'rw-field' },
          h('div', { className: 'rw-label' }, t('stepName')),
          h('input', {
            className: 'rw-input',
            value: name,
            placeholder: basename(localPath) || t('namePlaceholder'),
            maxLength: 120,
            onChange: function (event) { setName(event.currentTarget.value); },
            onKeyDown: function (event) { if (event.key === 'Enter') submit(); },
          })),
        error ? h(Banner, { kind: 'error' }, error) : null,
        props.compact ? null : h('div', { className: 'rw-actions' },
          h('button', { type: 'button', className: 'rw-btn', disabled: busy, onClick: onCancel }, t('cancel')),
          h('button', {
            type: 'button', className: 'rw-btn rw-btn-primary',
            disabled: busy || !selectedHostId || remotePath.trim() === '' || localPath.trim() === '',
            onClick: submit,
          }, busy ? Spinner(13) : IconLinkedWorkspace(13), busy ? t('creating') : t('create'))));
    }

    // ── remote workspace flow (sessions run inside the remote folder) ──────

    function AddRemoteWorkspaceFlow(props) {
      var t = props.t;
      var locale = props.locale;
      var onDone = props.onDone;
      var onCancel = props.onCancel;

      var hostState = useState({ loading: true, hosts: [], error: null });
      var hostData = hostState[0];
      var setHostData = hostState[1];
      var selectedState = useState('');
      var selectedHostId = selectedState[0];
      var setSelectedHostId = selectedState[1];
      var pathState = useState('');
      var remotePath = pathState[0];
      var setRemotePath = pathState[1];
      var nameState = useState('');
      var name = nameState[0];
      var setName = nameState[1];
      var busyState = useState(false);
      var busy = busyState[0];
      var setBusy = busyState[1];
      var errorState = useState('');
      var error = errorState[0];
      var setError = errorState[1];
      var remoteOpenState = useState(false);
      var remoteOpen = remoteOpenState[0];
      var setRemoteOpen = remoteOpenState[1];
      var passwordState = useState('');
      var password = passwordState[0];
      var setPassword = passwordState[1];

      var loadHosts = useCallback(function () {
        setHostData(function (previous) { return { loading: previous.hosts.length === 0, hosts: previous.hosts, error: null }; });
        apiCall('hosts.list', {}).then(function (result) {
          setHostData({ loading: false, hosts: result.hosts || [], error: null });
          setSelectedHostId(function (current) {
            if (current) return current;
            return result.hosts && result.hosts.length > 0 ? result.hosts[0].id : '';
          });
        }).catch(function (err) {
          setHostData({ loading: false, hosts: [], error: err });
        });
      }, []);

      useEffect(function () { loadHosts(); }, [loadHosts]);

      function chooseHost(host) {
        setSelectedHostId(host.id);
        setPassword('');
        setError('');
        setRemoteOpen(false);
        if (remotePath.trim() === '' && host && host.hasCredential !== false) {
          apiCall('hosts.browse', { hostId: host.id }).then(function (result) {
            setRemotePath(function (current) { return current.trim() === '' ? result.home : current; });
          }).catch(function () { /* silent prefill */ });
        }
      }

      function selectedHost() {
        return hostData.hosts.filter(function (item) { return item.id === selectedHostId; })[0] || null;
      }

      function needsPassword(host) {
        if (!host) return false;
        if (host.hasCredential === false) return true;
        return host.authType === 'password' && host.hasStoredPassword !== true;
      }

      function submit() {
        if (busy) return;
        if (!selectedHostId) { setError(t('stepHost')); return; }
        var trimmedRemote = remotePath.trim();
        if (trimmedRemote === '') { setError(t('stepPath')); return; }
        var typedPassword = password;
        if (needsPassword(selectedHost()) && typedPassword === '') { setError(t('sshPasswordRequired')); return; }
        setBusy(true);
        setError('');
        var stored = typedPassword === ''
          ? Promise.resolve()
          : apiCall('hosts.credentials', { hostId: selectedHostId, password: typedPassword }).then(loadHosts);
        stored.then(function () {
          return apiCall('remote_workspaces.create', {
            hostId: selectedHostId,
            remotePath: trimmedRemote,
            name: name.trim(),
          });
        }).then(function () {
          setBusy(false);
          bus.emit();
          if (onDone) onDone();
        }).catch(function (err) {
          setBusy(false);
          setError(t('remoteCreateFailed') + '：' + messageOf(err, t, locale));
        });
      }

      if (props.submitRef) props.submitRef.current = { submit: submit, busy: busy };

      return h('div', { className: 'rw-add' },
        h('div', { className: 'rw-inline', style: { justifyContent: 'space-between' } },
          h('div', { className: 'rw-add-title' }, t('createRemote'))),
        h('div', { className: 'rw-hint' }, t('flowRemoteDesc')),
        h('div', { className: 'rw-field' },
          h('div', { className: 'rw-label' }, t('stepHost')),
          h(HostList, { t: t, hosts: hostData.hosts, loading: hostData.loading, selectedId: selectedHostId, onSelect: chooseHost }),
          hostData.error ? h(Banner, { kind: 'error' }, t('hostsFailed') + '：' + messageOf(hostData.error, t, locale)) : null),
        h(SshCredentialField, {
          t: t, locale: locale, host: selectedHost(), value: password, busy: busy,
          onChange: setPassword, onSubmit: submit, onVerified: loadHosts,
        }),
        h('div', { className: 'rw-field' },
          h('div', { className: 'rw-label' }, t('stepPath')),
          h('div', { className: 'rw-input-row' },
            h('input', {
              className: 'rw-input rw-input-mono',
              value: remotePath,
              placeholder: t('pathPlaceholder'),
              spellCheck: false,
              autoComplete: 'off',
              onChange: function (event) { setRemotePath(event.currentTarget.value); },
              onKeyDown: function (event) { if (event.key === 'Enter') submit(); },
            }),
            h('button', {
              type: 'button', className: 'rw-btn',
              onClick: function () { setRemoteOpen(function (value) { return !value; }); },
              disabled: !selectedHostId,
            }, IconFolder(13), remoteOpen ? t('cancel') : t('browse'))),
          remoteOpen
            ? h(RemotePathPicker, {
              t: t, locale: locale, hostId: selectedHostId,
              initialPath: remotePath,
              onPick: function (picked) { setRemotePath(picked); setRemoteOpen(false); },
            })
            : null,
          h('div', { className: 'rw-hint' }, t('diskHint'))),
        h('div', { className: 'rw-field' },
          h('div', { className: 'rw-label' }, t('remoteStepName')),
          h('input', {
            className: 'rw-input',
            value: name,
            placeholder: basename(remotePath) || t('namePlaceholder'),
            maxLength: 120,
            onChange: function (event) { setName(event.currentTarget.value); },
            onKeyDown: function (event) { if (event.key === 'Enter') submit(); },
          })),
        h('div', { className: 'rw-hint' }, t('remotePlaceholderHint')),
        error ? h(Banner, { kind: 'error' }, error) : null,
        props.compact ? null : h('div', { className: 'rw-actions' },
          h('button', { type: 'button', className: 'rw-btn', disabled: busy, onClick: onCancel }, t('cancel')),
          h('button', {
            type: 'button', className: 'rw-btn rw-btn-primary',
            disabled: busy || !selectedHostId || remotePath.trim() === '',
            onClick: submit,
          }, busy ? Spinner(13) : IconRemoteWorkspace(13), busy ? t('creating') : t('create'))));
    }

    // ── directory flow (sidebar / hero "add workspace" hole) ───────────────

    function WorkspaceDirectoryFlow(props) {
      var ctx = props.ctx;
      var t = props.t;
      var locale = props.locale;
      var flowState = useState('local');
      var flow = flowState[0];
      var setFlow = flowState[1];
      var localPathState = useState('');
      var localPath = localPathState[0];
      var setLocalPath = localPathState[1];
      var localNameState = useState('');
      var localName = localNameState[0];
      var setLocalName = localNameState[1];
      var localBusyState = useState(false);
      var localBusy = localBusyState[0];
      var setLocalBusy = localBusyState[1];
      var localErrorState = useState('');
      var localError = localErrorState[0];
      var setLocalError = localErrorState[1];
      var flowLocalOpenState = useState(false);
      var flowLocalOpen = flowLocalOpenState[0];
      var setFlowLocalOpen = flowLocalOpenState[1];
      var flowSubmitRef = useRef(null);

      function createLocal() {
        var target = localPath.trim();
        if (localBusy) return;
        // Keep the button looking the same as the linked/remote ones and report
        // the missing folder instead of silently ignoring the click.
        if (target === '') { setLocalError(t('localPathRequired')); return; }
        setLocalBusy(true);
        setLocalError('');
        apiCall('localWorkspace.create', { path: target, name: localName.trim() }).then(function () {
          setLocalBusy(false);
          bus.emit();
          if (props.onCancel) props.onCancel();
        }).catch(function (error) {
          setLocalBusy(false);
          setLocalError(messageOf(error, t, locale));
        });
      }

      var modalRef = useRef(null);
      // The overlay lives in a portal (`PortalBackdrop`), so the modal element
      // only exists one commit after `open` flips. Keep it in state: the focus
      // and wheel effects below must run again once it is really mounted.
      var modalNodeState = useState(null);
      var modalNode = modalNodeState[0];
      var setModalNode = modalNodeState[1];
      // A ref callback is re-created on every render, so React detaches it with
      // null and attaches it again on every commit; calling setModalNode(null)
      // there re-ran the focus effect just after each keystroke and pulled the
      // caret out of the name field and back into the first input. Keep the
      // callback stable so the node never flickers.
      var attachModal = useCallback(function (node) {
        modalRef.current = node;
        setModalNode(node);
      }, []);
      var focusablesOf = function () {
        var node = modalRef.current;
        if (!node) return [];
        return Array.prototype.filter.call(
          node.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])'),
          function (element) { return !element.disabled && element.offsetParent !== null; });
      };

      var focusSigRef = useRef('');
      useEffect(function () {
        if (!props.open) { focusSigRef.current = ''; return; }
        var node = modalRef.current;
        if (!node) return;
        // Focus once per opened dialog and once per tab switch — never on the
        // re-renders a keystroke causes, or typing a name jumps back to the
        // first field.
        var sig = String(flow);
        if (focusSigRef.current === sig) return;
        focusSigRef.current = sig;
        // Focus the first real field, not the tab strip, so typing works at once.
        var target = node.querySelector('.rw-modal-body input, .rw-modal-body textarea') || focusablesOf()[0];
        if (target && typeof target.focus === 'function') target.focus();
      }, [props.open, flow, modalNode]);

      // The app shell listens for wheel gestures on the document root and moves
      // the conversation behind the dialog, so a wheel over the host list (or
      // anywhere else in the dialog) never reaches the dialog's own scroll
      // areas. Take the gesture in the capture phase: scroll the innermost
      // scrollable element inside the dialog, chain to the next one at the
      // edges, and never let the page behind move while the dialog is open.
      useEffect(function () {
        if (!props.open) return undefined;
        var node = modalRef.current;
        if (!node) return undefined;
        var overlay = node.closest ? (node.closest('.rw-modal-backdrop') || node) : node;

        function firstScrollable(start) {
          var el = start;
          while (el && el !== overlay) {
            if (el.scrollHeight > el.clientHeight + 1) {
              var overflow = getComputedStyle(el).overflowY;
              if (overflow === 'auto' || overflow === 'scroll') return el;
            }
            el = el.parentElement;
          }
          return null;
        }

        function onWheel(event) {
          if (!event.deltaY) return;
          if (!overlay.contains(event.target)) return;
          event.preventDefault();
          event.stopPropagation();
          if (event.stopImmediatePropagation) event.stopImmediatePropagation();
          var step = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1);
          var el = firstScrollable(event.target && event.target.nodeType === 1 ? event.target : overlay);
          while (el) {
            var before = el.scrollTop;
            el.scrollTop = before + step;
            if (el.scrollTop !== before) return;
            el = firstScrollable(el.parentElement);
          }
        }

        window.addEventListener('wheel', onWheel, { passive: false, capture: true });
        return function () { window.removeEventListener('wheel', onWheel, { capture: true }); };
      }, [props.open, modalNode]);

      // Esc has to be caught on the window: the overlay now lives in a top-layer
      // <dialog>, so key events start at that element and never reach the modal
      // div's own handler.
      useEffect(function () {
        if (!props.open) return undefined;
        function onKey(event) {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          if (props.onCancel) props.onCancel();
        }
        window.addEventListener('keydown', onKey, true);
        return function () { window.removeEventListener('keydown', onKey, true); };
      }, [props.open, props.onCancel]);

      function onModalKeyDown(event) {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          if (props.onCancel) props.onCancel();
          return;
        }
        if (event.key !== 'Tab') return;
        // Keep Tab inside the dialog: without this the focus escapes to the
        // page behind the backdrop.
        var focusables = focusablesOf();
        if (focusables.length === 0) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }

      if (!props.open) return null;

      return h(PortalBackdrop, {
        className: 'rw-modal-backdrop',
        role: 'presentation',
        onEscape: function () { if (props.onCancel) props.onCancel(); },
      },
        h('div', {
          ref: attachModal,
          className: 'rw-modal',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': t('flowTitle'),
          onKeyDown: onModalKeyDown,
        },
          h('div', { className: 'rw-modal-head' },
            h('span', { className: 'rw-icon-chip' }, IconFolderTree(16)),
            h('span', { className: 'rw-modal-title' }, t('flowTitle')),
            h('button', { type: 'button', className: 'rw-icon-btn', title: t('cancel'), onClick: function () { if (props.onCancel) props.onCancel(); } }, IconClose(14))),
          h('div', { className: 'rw-modal-body' },
            h('div', { className: 'rw-tabs' },
              h('button', { type: 'button', className: 'rw-tab' + (flow === 'local' ? ' is-on' : ''), onClick: function () { setFlow('local'); } }, IconFolder(13), t('flowLocal')),
              h('button', { type: 'button', className: 'rw-tab' + (flow === 'linked' ? ' is-on' : ''), onClick: function () { setFlow('linked'); } }, IconLinkedWorkspace(13), t('flowLinked')),
              h('button', { type: 'button', className: 'rw-tab' + (flow === 'remote' ? ' is-on' : ''), onClick: function () { setFlow('remote'); } }, IconRemoteWorkspace(13), t('flowRemote'))),
            h('div', { className: 'rw-hint' }, flow === 'local' ? t('localFlowHint') : flow === 'remote' ? t('flowRemoteDesc') : t('linkedFlowHint')),
            flow === 'local'
              ? h('div', { className: 'rw-add' },
                h('div', { className: 'rw-field' },
                  h('div', { className: 'rw-label' }, t('localDirStep')),
                  h('div', { className: 'rw-input-row' },
                    h('input', {
                      className: 'rw-input rw-input-mono',
                      value: localPath,
                      placeholder: t('localPathPlaceholder'),
                      spellCheck: false,
                      onChange: function (event) { setLocalPath(event.currentTarget.value); if (localError) setLocalError(''); },
                    }),
                    h('button', {
                      type: 'button', className: 'rw-btn',
                      onClick: function () { setFlowLocalOpen(function (value) { return !value; }); },
                    }, IconFolder(13), flowLocalOpen ? t('cancel') : t('browse'))),
                  flowLocalOpen
                    ? h(LocalPathPicker, {
                      t: t, locale: locale, initialPath: localPath,
                      onPick: function (picked) { setLocalPath(picked); setFlowLocalOpen(false); },
                    })
                    : null),
                h('div', { className: 'rw-field' },
                  h('div', { className: 'rw-label' }, t('nameStep')),
                  h('input', {
                    className: 'rw-input',
                    value: localName,
                    placeholder: basename(localPath) || t('namePlaceholder'),
                    maxLength: 120,
                    onChange: function (event) { setLocalName(event.currentTarget.value); },
                    onKeyDown: function (event) { if (event.key === 'Enter') createLocal(); },
                  })),
                localError ? h(Banner, { kind: 'error' }, localError) : null)
              : flow === 'remote'
                ? h(AddRemoteWorkspaceFlow, {
                  ctx: ctx, t: t, locale: locale, compact: true, submitRef: flowSubmitRef,
                  onDone: function () { if (props.onCancel) props.onCancel(); },
                  onCancel: function () { if (props.onCancel) props.onCancel(); },
                })
                : h(AddWorkspaceFlow, {
                  ctx: ctx, t: t, locale: locale, compact: true, submitRef: flowSubmitRef,
                  onDone: function () { if (props.onCancel) props.onCancel(); },
                  onCancel: function () { if (props.onCancel) props.onCancel(); },
                })),
          h('div', { className: 'rw-modal-foot' },
            h('span', { className: 'rw-hint', style: { flex: '1 1 auto' } }, props.busy ? t('wsFlowBusy') : flow === 'linked' ? t('linkedFlowHint') : flow === 'remote' ? t('flowRemoteDesc') : t('useLocalDirHint')),
            h('button', {
              type: 'button', className: 'rw-btn', disabled: Boolean(props.busy) || localBusy,
              onClick: function () { if (props.onCancel) props.onCancel(); },
            }, t('cancel')),
            flow === 'local'
              ? h('button', {
                type: 'button', className: 'rw-btn rw-btn-primary',
                disabled: Boolean(props.busy) || localBusy,
                onClick: createLocal,
              }, localBusy ? Spinner(13) : IconPlus(13), localBusy ? t('creating') : t('create'))
              : h('button', {
                type: 'button', className: 'rw-btn rw-btn-primary',
                disabled: Boolean(props.busy),
                onClick: function () {
                  var ref = flowSubmitRef.current;
                  if (ref && typeof ref.submit === 'function') ref.submit();
                },
              }, IconPlus(13), t('create')))));
    }

    // ── settings section ───────────────────────────────────────────────────

    function LinkedWorkspaceCard(props) {
      var link = props.link;
      var t = props.t;
      var ctx = props.ctx;
      var locale = props.locale;
      var refresh = props.refresh;
      var state = useState({ busy: '', message: null, removing: false, removeWorkspace: false, deleteLocalState: false });
      var local = state[0];
      var setLocal = state[1];
      var pollRef = useRef(null);

      useEffect(function () {
        return function () { if (pollRef.current) clearTimeout(pollRef.current); };
      }, []);

      function openWorkspace() {
        if (!link.workspaceId) return;
        var uiWorkspace = null;
        try { uiWorkspace = ctx.get('uiWorkspace'); } catch (error) { uiWorkspace = null; }
        if (!uiWorkspace && ctx.root && typeof ctx.root.get === 'function') {
          try { uiWorkspace = ctx.root.get('uiWorkspace'); } catch (error) { uiWorkspace = null; }
        }
        if (uiWorkspace && typeof uiWorkspace.openWorkspace === 'function') {
          try {
            var navigation = uiWorkspace.openWorkspace(link.workspaceId);
            if (navigation && typeof navigation.catch === 'function') navigation.catch(function () { /* navigation aborted */ });
          } catch (error) { /* ignore */ }
        }
        dismissSettingsOverlay();
      }

      function registerWorkspace() {
        setLocal(function (previous) { return Object.assign({}, previous, { busy: 'register', message: null }); });
        apiCall('linked.update', { id: link.id, ensureWorkspace: true }).then(function () {
          setLocal(function (previous) {
            return Object.assign({}, previous, { busy: '', message: { kind: 'success', text: t('workspaceRegistered') } });
          });
          refresh();
        }).catch(function (error) {
          setLocal(function (previous) {
            return Object.assign({}, previous, { busy: '', message: { kind: 'error', text: messageOf(error, t, locale) } });
          });
        });
      }

      function pollSync(job) {
        if (!job) {
          setLocal(function (previous) { return Object.assign({}, previous, { busy: '', message: null }); });
          return;
        }
        if (job.state === 'running') {
          setLocal(function (previous) {
            return Object.assign({}, previous, {
              busy: 'sync',
              message: { kind: 'info', text: t('syncRunning', { files: job.files, size: formatBytes(job.bytes) }) },
            });
          });
          pollRef.current = setTimeout(function () {
            apiCall('linked.syncStatus', { id: link.id }).then(function (result) {
              pollSync(result.job);
            }).catch(function (error) {
              setLocal(function (previous) { return Object.assign({}, previous, { busy: '', message: { kind: 'error', text: messageOf(error, t, locale) } }); });
            });
          }, 900);
          return;
        }
        var message
        if (job.state === 'done') {
          message = {
            kind: 'success',
            text: t('syncDone2', { files: job.files, size: formatBytes(job.bytes) })
              + (job.skipped ? ' · ' + t('syncSkipped', { n: job.skipped }) : '')
              + (job.truncated ? ' · ' + t('syncTruncated') : ''),
          };
        } else if (job.state === 'cancelled') {
          message = { kind: 'info', text: t('syncCancelled') };
        } else {
          message = { kind: 'error', text: t('syncFailed') + (job.error ? '：' + job.error : '') };
        }
        setLocal(function (previous) { return Object.assign({}, previous, { busy: '', message: message }); });
        refresh();
      }

      function sync() {
        if (local.busy === 'sync') return;
        setLocal(function (previous) { return Object.assign({}, previous, { busy: 'sync', message: { kind: 'info', text: t('syncStarting') } }); });
        apiCall('linked.sync', { id: link.id }).then(function (result) {
          pollSync(result.job);
        }).catch(function (error) {
          setLocal(function (previous) { return Object.assign({}, previous, { busy: '', message: { kind: 'error', text: messageOf(error, t, locale) } }); });
        });
      }

      function cancelSync() {
        apiCall('linked.syncCancel', { id: link.id }).catch(function () { /* best effort */ });
      }

      function toggleMirror(next) {
        setLocal(function (previous) { return Object.assign({}, previous, { busy: 'mirror', message: null }); });
        apiCall('linked.update', { id: link.id, mirror: next }).then(function () {
          setLocal(function (previous) { return Object.assign({}, previous, { busy: '', message: { kind: 'success', text: next ? t('mirrorOn') : t('mirrorOff') } }); });
          refresh();
        }).catch(function (error) {
          setLocal(function (previous) { return Object.assign({}, previous, { busy: '', message: { kind: 'error', text: messageOf(error, t, locale) } }); });
        });
      }

      /**
       * Drop this host's socket and dial again. A stale “not connected” chip is
       * the usual reason to press it: nothing else asks the host for a file, so
       * the status would otherwise stay idle until some other action dials.
       */
      function reconnect() {
        setLocal(function (previous) { return Object.assign({}, previous, { busy: 'reconnect', message: null }); });
        apiCall('hosts.reconnect', { hostId: link.hostId }).then(function (status) {
          var ok = Boolean(status && status.state === 'connected');
          setLocal(function (previous) {
            return Object.assign({}, previous, {
              busy: '',
              message: ok
                ? { kind: 'success', text: t('reconnectOk') }
                : { kind: 'error', text: t('reconnectFail', { reason: (status && status.message) || t('errorState') }) },
            });
          });
          refresh();
        }).catch(function (error) {
          setLocal(function (previous) { return Object.assign({}, previous, { busy: '', message: { kind: 'error', text: messageOf(error, t, locale) } }); });
        });
      }

      function remove() {
        if (!local.removing) {
          setLocal(function (previous) { return Object.assign({}, previous, { removing: true, message: null }); });
          return;
        }
        setLocal(function (previous) { return Object.assign({}, previous, { busy: 'remove' }); });
        apiCall('linked.remove', {
          id: link.id,
          removeWorkspace: local.removeWorkspace,
          deleteLocalState: local.deleteLocalState,
        }).then(function () {
          setLocal(function (previous) { return Object.assign({}, previous, { busy: '', removing: false }); });
          bus.emit();
        }).catch(function (error) {
          setLocal(function (previous) { return Object.assign({}, previous, { busy: '', message: { kind: 'error', text: messageOf(error, t, locale) } }); });
        });
      }

      return h('div', { className: 'rw-card', title: link.name + ' · ' + statusTitle(t, link) },
        h('div', { className: 'rw-card-head' },
          h('span', { className: 'rw-icon-chip rw-icon-chip-link' }, IconLinkedWorkspace(16)),
          h('div', { className: 'rw-fill', style: { flex: '1 1 auto', minWidth: 0 } },
            h('div', { className: 'rw-card-title' },
              h('span', { className: 'rw-name', title: link.name }, link.name),
              h('span', { className: 'rw-chip rw-chip-link' }, t('linkedBadge')),
              h(StatusPill, { status: link.status, t: t })),
            h('div', { className: 'rw-pair' },
              h('div', { className: 'rw-pair-item' },
                h('span', { className: 'rw-pair-label' }, t('pathLocalShort')),
                h('span', { className: 'rw-path', title: link.localPath }, link.localPath)),
              h('div', { className: 'rw-pair-item' },
                h('span', { className: 'rw-pair-label' }, t('pathRemoteShort') + ' · ' + link.username + '@' + link.host),
                h('span', { className: 'rw-path', title: link.remotePath }, link.remotePath)))),
          h('div', { className: 'rw-actions' },
            link.workspaceId
              ? h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: openWorkspace }, IconExternal(12), t('openWorkspace'))
              : h('button', {
                type: 'button', className: 'rw-btn rw-btn-sm',
                onClick: registerWorkspace,
                disabled: local.busy === 'register',
                title: t('workspaceMissing'),
              }, local.busy === 'register' ? Spinner(12) : IconPlus(12), t('workspaceRegister')),
            h('button', {
              type: 'button', className: 'rw-btn rw-btn-sm',
              onClick: sync, disabled: local.busy !== '' || !link.mirror, title: link.mirror ? t('sync') : t('mirrorHint'),
            }, local.busy === 'sync' ? Spinner(12) : IconSync(12), local.busy === 'sync' ? t('syncing') : t('sync')),
            local.busy === 'sync'
              ? h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-ghost', onClick: cancelSync }, t('syncCancel'))
              : null,
            h('button', {
              type: 'button', className: 'rw-btn rw-btn-sm rw-btn-ghost', onClick: reconnect,
              disabled: local.busy !== '', title: t('reconnect'),
            }, local.busy === 'reconnect' ? Spinner(12) : IconRefresh(12), local.busy === 'reconnect' ? t('reconnecting') : t('reconnect')),
            h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-ghost', onClick: remove }, IconTrash(12), t('removeLinked')))),
        h('div', { className: 'rw-meta' },
          h('span', { className: 'rw-chip' }, link.mirror ? t('mirrorOn') : t('mirrorOff')),
          h(Switch, {
            checked: Boolean(link.mirror),
            onChange: toggleMirror,
            label: t('mirrorLabel'),
            text: t('mirrorLabel'),
          })),
        h('div', { className: 'rw-hint' }, t('mirrorHint')),
        h(AutoPushCardSection, { t: t, locale: locale, link: link, refresh: refresh }),
        local.removing
          ? h('div', { className: 'rw-warn-box' },
            h('div', null, t('removeWorkspaceHint')),
            h('div', { className: 'rw-inline', style: { marginTop: 6 } },
              h(Switch, {
                checked: local.removeWorkspace,
                onChange: function (next) { setLocal(function (previous) { return Object.assign({}, previous, { removeWorkspace: next }); }); },
                label: t('removeLinkedAndWorkspace'), text: t('removeLinkedAndWorkspace'),
              }),
              h(Switch, {
                checked: local.deleteLocalState,
                onChange: function (next) { setLocal(function (previous) { return Object.assign({}, previous, { deleteLocalState: next }); }); },
                label: t('removeLocalState'), text: t('removeLocalState'),
              })),
            h('div', { className: 'rw-actions', style: { marginTop: 8 } },
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: function () { setLocal(function (previous) { return Object.assign({}, previous, { removing: false }); }); } }, t('cancel')),
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-danger', onClick: remove, disabled: local.busy === 'remove' }, IconTrash(12), t('removeLinkedOnly'))))
          : null,
        local.message
          ? h(Banner, {
            kind: local.message.kind === 'success' ? 'success' : local.message.kind === 'error' ? 'error' : undefined,
            onClose: function () { setLocal(function (previous) { return Object.assign({}, previous, { message: null }); }); },
          }, local.message.text)
          : null);
    }

    function RemoteWorkspaceCard(props) {
      var workspace = props.workspace;
      var t = props.t;
      var ctx = props.ctx;
      var locale = props.locale;
      var refresh = props.refresh;
      var state = useState({ busy: '', message: null, removing: false, renaming: false, draft: workspace.name });
      var local = state[0];
      var setLocal = state[1];

      function openWorkspace() {
        if (!workspace.workspaceId) return;
        var uiWorkspace = null;
        try { uiWorkspace = ctx.get('uiWorkspace'); } catch (error) { uiWorkspace = null; }
        if (!uiWorkspace && ctx.root && typeof ctx.root.get === 'function') {
          try { uiWorkspace = ctx.root.get('uiWorkspace'); } catch (error) { uiWorkspace = null; }
        }
        if (uiWorkspace && typeof uiWorkspace.openWorkspace === 'function') {
          try {
            var navigation = uiWorkspace.openWorkspace(workspace.workspaceId);
            if (navigation && typeof navigation.catch === 'function') navigation.catch(function () { /* navigation aborted */ });
          } catch (error) { /* ignore */ }
        }
        dismissSettingsOverlay();
      }

      function openTree() {
        var sidebar = sidebarService(ctx);
        if (!sidebar || typeof sidebar.openTab !== 'function') return;
        // F1: the panel already open for this workspace is the one to focus.
        if (focusTreeTab(sidebar, REMOTE_TREE_TAB_TYPE, { remoteId: workspace.id }, undefined)) {
          dismissSettingsOverlay();
          return;
        }
        sidebar.openTab({
          type: REMOTE_TREE_TAB_TYPE,
          id: REMOTE_TREE_TAB_TYPE,
          title: workspace.name,
          path: '/',
          meta: { remoteId: workspace.id },
        });
        dismissSettingsOverlay();
      }

      function startRename() {
        setLocal(function (previous) { return Object.assign({}, previous, { renaming: true, draft: workspace.name, message: null }); });
      }

      function submitRename() {
        var next = String(local.draft == null ? '' : local.draft).trim();
        if (next === '' || next === workspace.name) {
          setLocal(function (previous) { return Object.assign({}, previous, { renaming: false }); });
          return;
        }
        setLocal(function (previous) { return Object.assign({}, previous, { busy: 'rename', message: null }); });
        apiCall('remote_workspaces.update', { id: workspace.id, name: next }).then(function () {
          setLocal(function (previous) { return Object.assign({}, previous, { busy: '', renaming: false }); });
          refresh();
        }).catch(function (error) {
          setLocal(function (previous) {
            return Object.assign({}, previous, { busy: '', message: { kind: 'error', text: t('remoteUpdateFailed') + '：' + messageOf(error, t, locale) } });
          });
        });
      }

      /**
       * Drop this host's socket and dial again. A stale “not connected” chip is
       * the usual reason to press it: nothing else asks the host for a file, so
       * the status would otherwise stay idle until some other action dials.
       */
      function reconnect() {
        setLocal(function (previous) { return Object.assign({}, previous, { busy: 'reconnect', message: null }); });
        apiCall('hosts.reconnect', { hostId: workspace.hostId }).then(function (status) {
          var ok = Boolean(status && status.state === 'connected');
          setLocal(function (previous) {
            return Object.assign({}, previous, {
              busy: '',
              message: ok
                ? { kind: 'success', text: t('reconnectOk') }
                : { kind: 'error', text: t('reconnectFail', { reason: (status && status.message) || t('errorState') }) },
            });
          });
          refresh();
        }).catch(function (error) {
          setLocal(function (previous) { return Object.assign({}, previous, { busy: '', message: { kind: 'error', text: messageOf(error, t, locale) } }); });
        });
      }

      function testConnection() {
        setLocal(function (previous) { return Object.assign({}, previous, { busy: 'test', message: null }); });
        apiCall('remote_workspaces.test', { id: workspace.id }).then(function (result) {
          var ok = result && result.ok;
          var text = ok
            ? t('testOk', { ms: result.latencyMs == null ? '' : result.latencyMs })
            : (t('testFailed') + '：' + (result && result.error ? result.error : t('testFailed')));
          setLocal(function (previous) { return Object.assign({}, previous, { busy: '', message: { kind: ok ? 'success' : 'error', text: text } }); });
        }).catch(function (error) {
          setLocal(function (previous) {
            return Object.assign({}, previous, { busy: '', message: { kind: 'error', text: t('testFailed') + '：' + messageOf(error, t, locale) } });
          });
        });
      }

      function remove() {
        if (!local.removing) {
          setLocal(function (previous) { return Object.assign({}, previous, { removing: true, message: null }); });
          return;
        }
        setLocal(function (previous) { return Object.assign({}, previous, { busy: 'remove' }); });
        apiCall('remote_workspaces.remove', { id: workspace.id }).then(function () {
          setLocal(function (previous) { return Object.assign({}, previous, { busy: '', removing: false, message: { kind: 'success', text: t('remoteRemoved') } }); });
          bus.emit();
          refresh();
        }).catch(function (error) {
          setLocal(function (previous) {
            return Object.assign({}, previous, { busy: '', message: { kind: 'error', text: t('remoteRemoveFailed') + '：' + messageOf(error, t, locale) } });
          });
        });
      }

      var hostLabel = (workspace.username ? workspace.username + '@' : '') + (workspace.host || workspace.hostName || '');

      return h('div', { className: 'rw-card', title: workspace.name + ' · ' + statusTitle(t, workspace) },
        h('div', { className: 'rw-card-head' },
          h('span', { className: 'rw-icon-chip' }, IconRemoteWorkspace(16)),
          h('div', { className: 'rw-fill', style: { flex: '1 1 auto', minWidth: 0 } },
            h('div', { className: 'rw-card-title' },
              local.renaming
                ? h('input', {
                  className: 'rw-input',
                  value: local.draft,
                  autoFocus: true,
                  onChange: function (event) { setLocal(function (previous) { return Object.assign({}, previous, { draft: event.target.value }); }); },
                  onKeyDown: function (event) {
                    if (event.key === 'Enter') { event.preventDefault(); submitRename(); }
                    if (event.key === 'Escape') { event.preventDefault(); setLocal(function (previous) { return Object.assign({}, previous, { renaming: false }); }); }
                  },
                })
                : h('span', { className: 'rw-name', title: workspace.name }, workspace.name),
              h('span', { className: 'rw-chip' }, t('remoteChip')),
              h(StatusPill, { status: workspace.status, t: t })),
            local.renaming
              ? null
              : h('div', { className: 'rw-pair' },
                h('div', { className: 'rw-pair-item' },
                  h('span', { className: 'rw-pair-label' }, t('pathRemoteShort') + (hostLabel ? ' · ' + hostLabel : '')),
                  h('span', { className: 'rw-path', title: workspace.remotePath }, workspace.remotePath)),
                h('div', { className: 'rw-pair-item' },
                  h('span', { className: 'rw-pair-label' }, t('remotePlaceholderLabel')),
                  h('span', { className: 'rw-path', title: workspace.placeholderPath }, workspace.placeholderPath)))),
          h('div', { className: 'rw-actions' },
            local.renaming
              ? h('span', null,
                h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-ghost', onClick: function () { setLocal(function (previous) { return Object.assign({}, previous, { renaming: false }); }); } }, t('cancel')),
                h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-primary', onClick: submitRename, disabled: local.busy === 'rename' }, local.busy === 'rename' ? Spinner(12) : null, t('save')))
              : h('span', null,
                workspace.workspaceId
                  ? h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: openWorkspace }, IconExternal(12), t('openWorkspace'))
                  : null,
                h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: openTree }, IconFolderTree(12), t('openTree')),
                h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-ghost', onClick: testConnection, disabled: local.busy !== '' }, local.busy === 'test' ? Spinner(12) : IconRefresh(12), t('testConnection')),
                h('button', {
                  type: 'button', className: 'rw-btn rw-btn-sm rw-btn-ghost', onClick: reconnect,
                  disabled: local.busy !== '', title: t('reconnect'),
                }, local.busy === 'reconnect' ? Spinner(12) : IconSync(12), local.busy === 'reconnect' ? t('reconnecting') : t('reconnect')),
                h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-ghost', onClick: startRename, disabled: local.busy !== '' }, t('rename')),
                h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-ghost', onClick: remove, disabled: local.busy === 'remove' }, IconTrash(12), t('removeRemote'))))),
        h('div', { className: 'rw-hint' }, t('remoteSessionHint')),
        local.removing
          ? h('div', { className: 'rw-warn-box' },
            h('div', null, t('remoteRemoveHint')),
            h('div', { className: 'rw-actions', style: { marginTop: 8 } },
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', onClick: function () { setLocal(function (previous) { return Object.assign({}, previous, { removing: false }); }); } }, t('cancel')),
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm rw-btn-danger', onClick: remove, disabled: local.busy === 'remove' }, IconTrash(12), t('confirmRemove'))))
          : null,
        local.message
          ? h(Banner, {
            kind: local.message.kind === 'success' ? 'success' : local.message.kind === 'error' ? 'error' : undefined,
            onClose: function () { setLocal(function (previous) { return Object.assign({}, previous, { message: null }); }); },
          }, local.message.text)
          : null);
    }

    function ThemeGroup(props) {
      var t = props.t;
      var locale = props.locale;
      var settings = useRuntimeSettings();
      var state = useState({ saving: '', message: null });
      var local = state[0];
      var setLocal = state[1];
      var mode = settings.editorThemeMode || 'system';
      var effective = resolveEditorTheme(settings);

      function chooseMode(next) {
        if (mode === next || local.saving) return;
        setLocal({ saving: next, message: null });
        runtimeSettings.saveThemeMode(next).then(function () {
          setLocal({ saving: '', message: { kind: 'success', text: t('themeModeSaved') } });
          bus.emit();
        }).catch(function (error) {
          setLocal({ saving: '', message: { kind: 'error', text: messageOf(error, t, locale) } });
        });
      }

      function chooseFamily(familyId) {
        if (settings.editorThemeFamily === familyId || local.saving) return;
        setLocal({ saving: familyId, message: null });
        runtimeSettings.saveThemeFamily(familyId).then(function () {
          setLocal({ saving: '', message: { kind: 'success', text: t('themeSaved') } });
          bus.emit();
        }).catch(function (error) {
          setLocal({ saving: '', message: { kind: 'error', text: messageOf(error, t, locale) } });
        });
      }

      var modes = [
        { id: 'system', label: t('themeModeSystem'), desc: t('themeModeSystemDesc') },
        { id: 'light', label: t('themeModeLight'), desc: t('themeModeLightDesc') },
        { id: 'dark', label: t('themeModeDark'), desc: t('themeModeDarkDesc') },
      ];

      return h('div', { className: 'rw-group' },
        h('div', { className: 'rw-group-head' },
          h('span', { className: 'rw-group-title' }, t('themeModeTitle')),
          h('span', { className: 'rw-group-hint' }, t('themeModeHint'))),
        h('div', { className: 'rw-mode-grid' },
          modes.map(function (item) {
            var active = mode === item.id;
            return h('button', {
              key: item.id,
              type: 'button',
              className: 'rw-mode-card' + (active ? ' is-on' : ''),
              onClick: function () { chooseMode(item.id); },
              'aria-pressed': active,
            }, h('span', { className: 'rw-mode-name' }, item.label), h('span', { className: 'rw-mode-desc' }, item.desc));
          })),
        h('div', { className: 'rw-group-head', style: { marginTop: 12 } },
          h('span', { className: 'rw-group-title' }, t('themeSpecific')),
          h('span', { className: 'rw-chip' }, String(EDITOR_THEME_FAMILIES.length)),
          h('span', { className: 'rw-group-hint' }, t('themeSpecificHint'))),
        h('div', { className: 'rw-theme-grid' },
          EDITOR_THEME_FAMILIES.map(function (family) {
            var active = (settings.editorThemeFamily || 'github') === family.id;
            return h('button', {
              key: family.id,
              type: 'button',
              className: 'rw-theme-card' + (active ? ' is-on' : ''),
              onClick: function () { chooseFamily(family.id); },
              'aria-pressed': active,
              title: locale === 'zh' ? family.label.zh : family.label.en,
            },
              h(ThemeSwatch, { light: getTheme(family.light), dark: getTheme(family.dark) }),
              h('span', { className: 'rw-theme-label' },
                h('span', { className: 'rw-theme-name' }, locale === 'zh' ? family.label.zh : family.label.en),
                active ? h('span', { className: 'rw-theme-check', title: t('themeActiveNow') }, '✓') : null));
          })),
        local.message
          ? h(Banner, {
            kind: local.message.kind === 'success' ? 'success' : 'error',
            onClose: function () { setLocal({ saving: '', message: null }); },
          }, local.message.text)
          : null);
    }

    function EditorSettingsGroup(props) {
      var t = props.t;
      var locale = props.locale;
      var settings = useRuntimeSettings();
      var state = useState({ saving: false, message: null });
      var local = state[0];
      var setLocal = state[1];
      // The key list is reference material: folded until asked for, like the
      // second-layer lists below it.
      var shortcutOpenState = useState(false);
      var shortcutsOpen = shortcutOpenState[0];
      var setShortcutsOpen = shortcutOpenState[1];
      var shortcuts = [
        ['Ctrl+S', t('shortcutSave')],
        ['Ctrl+W', t('shortcutClose')],
        ['Ctrl+Tab', t('shortcutSwitch')],
        ['Ctrl+B', t('shortcutDirectory')],
        ['Ctrl+Shift+F', t('shortcutSearch')],
      ];

      function toggleAutoSave(next) {
        if (local.saving) return;
        setLocal({ saving: true, message: null });
        runtimeSettings.saveAutoSave(next).then(function () {
          setLocal({ saving: false, message: { kind: 'success', text: t('autoSaveSaved') } });
          bus.emit();
        }).catch(function (error) {
          setLocal({ saving: false, message: { kind: 'error', text: messageOf(error, t, locale) } });
        });
      }

      return h('div', { className: 'rw-group' },
        h('div', { className: 'rw-group-head' },
          h('span', { className: 'rw-group-title' }, t('autoSaveTitle')),
          h('span', { className: 'rw-group-hint' }, t('autoSaveHint'))),
        h('div', { className: 'rw-setting-row' },
          h(Switch, {
            checked: Boolean(settings.autoSave),
            onChange: toggleAutoSave,
            label: t('autoSaveLabel'),
            text: t('autoSaveLabel'),
          }),
          local.saving ? Spinner(12) : null),
        h('div', { className: 'rw-group-head', style: { marginTop: 14 } },
          h('span', { className: 'rw-group-title' }, t('shortcutTitle')),
          h('button', {
            type: 'button',
            className: 'rw-btn rw-btn-ghost rw-btn-sm',
            onClick: function () { setShortcutsOpen(function (open) { return !open; }); },
          }, t(shortcutsOpen ? 'shortcutHide' : 'shortcutShow', { count: String(shortcuts.length) }))),
        shortcutsOpen
          ? h('div', null,
            h('div', { className: 'rw-group-hint', style: { marginTop: 4 } }, t('shortcutHint')),
            h('div', { className: 'rw-shortcut-grid' },
              shortcuts.map(function (item) {
                return h('div', { key: item[0], className: 'rw-shortcut-row' },
                  h('kbd', { className: 'rw-kbd' }, item[0]),
                  h('span', null, item[1]));
              })),
            h('div', { className: 'rw-group-hint', style: { marginTop: 8 } }, t('shortcutWebNote')))
          : null,
        local.message
          ? h(Banner, {
            kind: local.message.kind === 'success' ? 'success' : 'error',
            onClose: function () { setLocal({ saving: false, message: null }); },
          }, local.message.text)
          : null);
    }

    function ExecSettingsGroup(props) {
      var t = props.t;
      var locale = props.locale;
      var hosts = props.hosts || [];
      var workspaces = props.workspaces || [];
      var state = useState({
        loading: true,
        saving: false,
        message: null,
        execEnabled: false,
        execHostIds: [],
        execWorkspaceIds: [],
        execTimeoutSec: 60,
        execMaxOutputChars: 200000,
      });
      var local = state[0];
      var setLocal = state[1];
      // Both lists are long and rarely touched: start collapsed.
      var hostListState = useState(false);
      var hostsOpen = hostListState[0];
      var setHostsOpen = hostListState[1];
      var workspaceListState = useState(false);
      var workspacesOpen = workspaceListState[0];
      var setWorkspacesOpen = workspaceListState[1];

      var adopt = function (settings, extra) {
        var value = settings || {};
        setLocal(function (previous) {
          return Object.assign({}, previous, {
            loading: false,
            execEnabled: typeof value.execEnabled === 'boolean' ? value.execEnabled : previous.execEnabled,
            execHostIds: Array.isArray(value.execHostIds) ? value.execHostIds : previous.execHostIds,
            execWorkspaceIds: Array.isArray(value.execWorkspaceIds) ? value.execWorkspaceIds : previous.execWorkspaceIds,
            execTimeoutSec: Math.round((Number(value.execTimeoutMs) || previous.execTimeoutSec * 1000) / 1000),
            execMaxOutputChars: Number(value.execMaxOutputChars) || previous.execMaxOutputChars,
          }, extra || {});
        });
      };

      useEffect(function () {
        var alive = true;
        apiCall('settings.get', {}).then(function (settings) {
          if (alive) adopt(settings);
        }).catch(function (error) {
          if (!alive) return;
          setLocal(function (previous) {
            return Object.assign({}, previous, {
              loading: false,
              message: { kind: 'error', text: messageOf(error, t, locale) },
            });
          });
        });
        return function () { alive = false; };
      }, []);

      function save(patch, okText) {
        if (local.saving) return;
        setLocal(function (previous) { return Object.assign({}, previous, { saving: true, message: null }); });
        apiCall('settings.update', patch).then(function (settings) {
          adopt(settings, {
            saving: false,
            message: okText ? { kind: 'success', text: okText } : null,
          });
        }).catch(function (error) {
          setLocal(function (previous) {
            return Object.assign({}, previous, {
              saving: false,
              message: { kind: 'error', text: messageOf(error, t, locale) },
            });
          });
        });
      }

      function withId(list, id, checked) {
        var next = (list || []).filter(function (item) { return item !== id; });
        if (checked) next.push(id);
        return next;
      }

      function openAudit() {
        apiCall('meta.info', {}).then(function (info) {
          if (!info || !info.execAuditFile) return null;
          return apiCall('local.openExternal', { path: info.execAuditFile });
        }).catch(function (error) {
          setLocal(function (previous) {
            return Object.assign({}, previous, {
              message: { kind: 'error', text: messageOf(error, t, locale) },
            });
          });
        });
      }

      function numberRow(label, value, min, max, step, onCommit) {
        return h('label', { className: 'rw-inline', style: { gap: 6 } },
          h('span', { className: 'rw-group-hint' }, label),
          h('input', {
            className: 'rw-input',
            style: { width: 92 },
            type: 'number',
            min: min,
            max: max,
            step: step,
            value: String(value),
            onChange: function (event) {
              var next = Number(event.currentTarget.value);
              setLocal(function (previous) {
                var patch = {};
                patch[onCommit.field] = Number.isFinite(next) ? next : previous[onCommit.field];
                return Object.assign({}, previous, patch);
              });
            },
            onBlur: function () { onCommit.commit(local[onCommit.field]); },
          }));
      }

      var children = [
        h('div', { className: 'rw-group-head' },
          h('span', { className: 'rw-group-title' }, t('execTitle')),
          h('span', { className: 'rw-group-hint' }, t('execHint'))),
        h('div', { className: 'rw-setting-row' },
          h(Switch, {
            checked: local.execEnabled,
            onChange: function (next) { save({ execEnabled: Boolean(next) }, t('execSaved')); },
            label: t('execEnabledLabel'),
            text: t('execEnabledLabel'),
          }),
          local.saving ? Spinner(12) : null),
      ];

      if (local.execEnabled) {
        children.push(h('div', { className: 'rw-group-hint', style: { marginTop: 8, color: 'rgb(210,153,34)' } }, t('execWarn')));
        children.push(h('div', { className: 'rw-group-head', style: { marginTop: 12 } },
          h('span', { className: 'rw-group-title' }, t('execHostsTitle')),
          h('button', {
            type: 'button',
            className: 'rw-btn rw-btn-ghost rw-btn-sm',
            onClick: function () { setHostsOpen(function (open) { return !open; }); },
          }, t(hostsOpen ? 'execWorkspacesHide' : 'execWorkspacesShow', { count: String(local.execHostIds.length) }))));
        if (hostsOpen) {
          children.push(hosts.length === 0
            ? h('div', { className: 'rw-hint' }, t('execHostsEmpty'))
            : h('div', { className: 'rw-exec-list' }, hosts.map(function (host) {
              var checked = local.execHostIds.indexOf(host.id) >= 0;
              return h('label', { key: host.id, className: 'rw-exec-item' },
                h('input', {
                  type: 'checkbox',
                  checked: checked,
                  onChange: function (event) {
                    var on = event.currentTarget.checked;
                    save({ execHostIds: withId(local.execHostIds, host.id, on) }, t('execSaved'));
                  },
                }),
                h('span', { className: 'rw-exec-name' }, host.name || host.host || host.id),
                h('span', { className: 'rw-exec-meta' }, (host.username ? host.username + '@' : '') + (host.host || '') + (host.port ? ':' + host.port : '')));
            })));
        } else {
          var pickedNames = hosts.filter(function (host) {
            return local.execHostIds.indexOf(host.id) >= 0;
          }).map(function (host) { return host.name || host.host || host.id; });
          children.push(h('div', { className: 'rw-group-hint', style: { marginTop: 4 } },
            pickedNames.length === 0 ? t('execHostsEmpty') : pickedNames.join('、')));
        }
        var picked = local.execWorkspaceIds;
        children.push(h('div', { className: 'rw-group-head', style: { marginTop: 12 } },
          h('span', { className: 'rw-group-title' }, t('execWorkspacesTitle')),
          h('button', {
            type: 'button',
            className: 'rw-btn rw-btn-ghost rw-btn-sm',
            onClick: function () { setWorkspacesOpen(function (open) { return !open; }); },
          }, t(workspacesOpen ? 'execWorkspacesHide' : 'execWorkspacesShow', { count: String(picked.length) }))));
        if (workspacesOpen) {
          children.push(h('div', { className: 'rw-group-hint', style: { marginTop: 4 } }, t('execWorkspacesHint')));
          children.push(workspaces.length === 0
            ? h('div', { className: 'rw-hint' }, t('execHostsEmpty'))
            : h('div', { className: 'rw-exec-list' }, workspaces.map(function (item) {
              var checked = picked.indexOf(item.id) >= 0;
              return h('label', { key: item.id, className: 'rw-exec-item' },
                h('input', {
                  type: 'checkbox',
                  checked: checked,
                  onChange: function (event) {
                    var on = event.currentTarget.checked;
                    save({ execWorkspaceIds: withId(local.execWorkspaceIds, item.id, on) }, t('execSaved'));
                  },
                }),
                h('span', { className: 'rw-exec-name' }, item.name || item.id),
                h('span', { className: 'rw-exec-meta' }, item.remotePath || ''));
            })));
        } else if (picked.length > 0) {
          // Collapsed but not empty: spell out what is allowed, one line.
          var names = workspaces.filter(function (item) { return picked.indexOf(item.id) >= 0; })
            .map(function (item) { return item.name || item.id; });
          children.push(h('div', { className: 'rw-group-hint', style: { marginTop: 4 } },
            names.length > 0 ? names.join('、') : String(picked.length)));
        }
        children.push(h('div', { className: 'rw-inline', style: { marginTop: 12, flexWrap: 'wrap', gap: 12 } },
          numberRow(t('execTimeoutLabel'), local.execTimeoutSec, 1, 600, 1, {
            field: 'execTimeoutSec',
            commit: function (value) {
              save({ execTimeoutMs: Math.round((Number(value) || 60) * 1000) }, t('execSaved'));
            },
          }),
          numberRow(t('execOutputLabel'), local.execMaxOutputChars, 1000, 400000, 1000, {
            field: 'execMaxOutputChars',
            commit: function (value) {
              save({ execMaxOutputChars: Math.round(Number(value) || 200000) }, t('execSaved'));
            },
          }),
          h('button', {
            type: 'button',
            className: 'rw-btn rw-btn-ghost rw-btn-sm',
            onClick: openAudit,
          }, IconTerminal(13), t('execAuditOpen'))));
      }

      if (local.message) {
        children.push(h(Banner, {
          kind: local.message.kind === 'success' ? 'success' : 'error',
          onClose: function () {
            setLocal(function (previous) { return Object.assign({}, previous, { message: null }); });
          },
        }, local.message.text));
      }

      return h('div', { className: 'rw-group' }, children);
    }

    /**
     * Auto push lives on the workspace card (0.24.0): every linked workspace has
     * its own switch, debounce and include/exclude globs, so "watch this repo"
     * never implies "watch all of them".
     */
    function AutoPushCardSection(props) {
      var t = props.t;
      var locale = props.locale;
      var link = props.link;
      var config = link.autoPush || { enabled: false, debounceMs: 1500, include: [], exclude: [] };
      var statePack = useState({
        saving: false,
        asking: false,
        message: null,
        include: (config.include || []).join('\n'),
        exclude: (config.exclude || []).join('\n'),
        debounceMs: Number(config.debounceMs) || 1500,
      });
      var local = statePack[0];
      var setLocal = statePack[1];

      function patchLocal(patch) {
        setLocal(function (previous) { return Object.assign({}, previous, patch); });
      }

      function lines(text) {
        return String(text || '').split('\n').map(function (line) { return line.trim(); }).filter(function (line) { return line !== ''; });
      }

      function save(patch, okText) {
        var next = {
          enabled: patch.enabled !== undefined ? patch.enabled : config.enabled === true,
          debounceMs: patch.debounceMs !== undefined ? patch.debounceMs : Math.round(Number(local.debounceMs) || 1500),
          include: patch.include !== undefined ? patch.include : lines(local.include),
          exclude: patch.exclude !== undefined ? patch.exclude : lines(local.exclude),
        };
        patchLocal({ saving: true, message: null, asking: false });
        apiCall('linked.update', { id: link.id, autoPush: next }).then(function () {
          patchLocal({ saving: false, message: { kind: 'success', text: okText } });
          if (typeof props.refresh === 'function') props.refresh();
        }).catch(function (error) {
          patchLocal({ saving: false, message: { kind: 'error', text: messageOf(error, t, locale) } });
        });
      }

      function toggle(next) {
        if (next === true && config.enabled !== true) {
          // Turning it on writes files behind the user's back: ask once, in
          // place, before the switch actually flips.
          patchLocal({ asking: true, message: null });
          return;
        }
        save({ enabled: Boolean(next) }, t('autoPushSaved'));
      }

      var children = [
        h('div', { className: 'rw-autopush-head' },
          h('span', { className: 'rw-setting-label' }, t('autoPushTitle')),
          local.saving ? Spinner(12) : null,
          h('div', { style: { marginLeft: 'auto', display: 'flex' } },
            h(Switch, {
              checked: config.enabled === true,
              onChange: toggle,
              label: t('autoPushLabel'),
              text: t('autoPushLabel'),
            }))),
        h('div', { className: 'rw-hint', style: { marginTop: 4 } }, config.enabled ? t('autoPushOn') : t('autoPushOff')),
      ];

      if (local.asking && config.enabled !== true) {
        children.push(h('div', { className: 'rw-hint', style: { color: 'rgb(210,153,34)' } }, t('autoPushWarn')));
        children.push(h('div', { className: 'rw-actions', style: { marginTop: 6, justifyContent: 'flex-end' } },
          h('button', {
            type: 'button', className: 'rw-btn rw-btn-sm',
            onClick: function () { patchLocal({ asking: false }); },
          }, t('autoPushCancel')),
          h('button', {
            type: 'button', className: 'rw-btn rw-btn-sm rw-btn-primary',
            onClick: function () { save({ enabled: true }, t('autoPushSaved')); },
          }, t('autoPushConfirm'))));
      }

      if (config.enabled === true) {
        children.push(h('div', { className: 'rw-autopush-row' },
          h('span', { className: 'rw-setting-label' }, t('autoPushDebounceLabel')),
          h('input', {
            className: 'rw-input rw-input-num',
            type: 'number',
            min: 300,
            max: 60000,
            step: 100,
            value: local.debounceMs,
            onChange: function (event) {
              var value = event.currentTarget.value;
              patchLocal({ debounceMs: value });
            },
            onBlur: function () { save({ debounceMs: Math.round(Number(local.debounceMs) || 1500) }, t('autoPushSaved')); },
          })));
        children.push(h('div', { className: 'rw-autopush-row' },
          h('span', { className: 'rw-setting-label' }, t('autoPushIncludeLabel'))));
        children.push(h('textarea', {
          className: 'rw-input rw-input-mono rw-autopush-list',
          style: { marginTop: 6 },
          rows: 2,
          value: local.include,
          placeholder: 'src/**\ndocs/*.md',
          onChange: function (event) {
            var value = event.currentTarget.value;
            patchLocal({ include: value });
          },
          onBlur: function () { save({ include: lines(local.include) }, t('autoPushSaved')); },
        }));
        children.push(h('div', { className: 'rw-autopush-row' },
          h('span', { className: 'rw-setting-label' }, t('autoPushExcludeLabel'))));
        children.push(h('textarea', {
          className: 'rw-input rw-input-mono rw-autopush-list',
          style: { marginTop: 6 },
          rows: 2,
          value: local.exclude,
          placeholder: '*.log\n.remote/**',
          onChange: function (event) {
            var value = event.currentTarget.value;
            patchLocal({ exclude: value });
          },
          onBlur: function () { save({ exclude: lines(local.exclude) }, t('autoPushSaved')); },
        }));
      }

      if (local.message) {
        children.push(h(Banner, {
          kind: local.message.kind === 'success' ? 'success' : 'error',
          onClose: function () { patchLocal({ message: null }); },
        }, local.message.text));
      }

      return h('div', { className: 'rw-autopush-card' }, children);
    }

    /**
     * Host key trust and command-output encoding (0.20.0).
     *
     * Before this, a changed host key could only be cleared by hand-editing
     * `known_hosts.json`, and a Windows shell's GBK output arrived as mojibake.
     */
    function SshTrustSettingsGroup(props) {
      var t = props.t;
      var locale = props.locale;
      var localState = useState({ loading: true, saving: false, message: null });
      var local = localState[0];
      var setLocal = localState[1];
      var valuesState = useState({ hostKeyPolicy: 'tofu', outputEncoding: 'utf8' });
      var values = valuesState[0];
      var setValues = valuesState[1];
      var keysState = useState([]);
      var keys = keysState[0];
      var setKeys = keysState[1];
      // The list is long and rarely needed: keep it folded unless asked for.
      var keysOpenState = useState(false);
      var keysOpen = keysOpenState[0];
      var setKeysOpen = keysOpenState[1];

      function refreshKeys() {
        apiCall('hosts.hostKeys', {}).then(function (result) {
          setKeys(Array.isArray(result.entries) ? result.entries : []);
        }).catch(function () {
          setKeys([]);
        });
      }

      useEffect(function () {
        var alive = true;
        apiCall('settings.get', {}).then(function (settings) {
          if (!alive) return;
          setValues({
            hostKeyPolicy: settings.hostKeyPolicy === 'strict' ? 'strict' : 'tofu',
            outputEncoding: settings.outputEncoding === 'gbk' ? 'gbk' : 'utf8',
          });
          setLocal(function (previous) { return Object.assign({}, previous, { loading: false }); });
        }).catch(function () {
          if (alive) setLocal(function (previous) { return Object.assign({}, previous, { loading: false }); });
        });
        refreshKeys();
        return function () { alive = false; };
      }, []);

      function save(patch, okText) {
        setLocal(function (previous) { return Object.assign({}, previous, { saving: true, message: null }); });
        apiCall('settings.update', patch).then(function (settings) {
          setValues({
            hostKeyPolicy: settings.hostKeyPolicy === 'strict' ? 'strict' : 'tofu',
            outputEncoding: settings.outputEncoding === 'gbk' ? 'gbk' : 'utf8',
          });
          setLocal({ loading: false, saving: false, message: { kind: 'success', text: okText } });
        }).catch(function (error) {
          setLocal({ loading: false, saving: false, message: { kind: 'error', text: messageOf(error, t, locale) } });
        });
      }

      function forget(entry) {
        var params = entry.hostId ? { hostId: entry.hostId } : { authority: entry.authority };
        setLocal(function (previous) { return Object.assign({}, previous, { saving: true, message: null }); });
        apiCall('hosts.forgetHostKey', params).then(function () {
          setLocal({
            loading: false,
            saving: false,
            message: { kind: 'success', text: t('forgotHostKey', { authority: entry.authority }) },
          });
          refreshKeys();
        }).catch(function (error) {
          setLocal({ loading: false, saving: false, message: { kind: 'error', text: messageOf(error, t, locale) } });
        });
      }

      var children = [
        h('div', { className: 'rw-group-head' },
          h('span', { className: 'rw-group-title' }, t('sshTrustTitle')),
          local.saving ? Spinner(12) : null),
        h('div', { className: 'rw-group-hint' }, t('sshTrustHint')),
        h('div', { className: 'rw-inline', style: { marginTop: 10, flexWrap: 'wrap', gap: 12 } },
          h('span', { className: 'rw-setting-label' }, t('hostKeyPolicyLabel')),
          h('select', {
            className: 'rw-input',
            value: values.hostKeyPolicy,
            onChange: function (event) {
              var next = event.currentTarget.value;
              setValues(function (previous) { return Object.assign({}, previous, { hostKeyPolicy: next }); });
              save({ hostKeyPolicy: next }, t('sshTrustSaved'));
            },
          },
            h('option', { value: 'tofu' }, t('hostKeyPolicyTofu')),
            h('option', { value: 'strict' }, t('hostKeyPolicyStrict')))),
        h('div', { className: 'rw-inline', style: { marginTop: 10, flexWrap: 'wrap', gap: 12 } },
          h('span', { className: 'rw-setting-label' }, t('outputEncodingLabel')),
          h('select', {
            className: 'rw-input',
            value: values.outputEncoding,
            onChange: function (event) {
              var next = event.currentTarget.value;
              setValues(function (previous) { return Object.assign({}, previous, { outputEncoding: next }); });
              save({ outputEncoding: next }, t('sshTrustSaved'));
            },
          },
            h('option', { value: 'utf8' }, t('outputEncodingUtf8')),
            h('option', { value: 'gbk' }, t('outputEncodingGbk')))),
        h('div', { className: 'rw-group-head', style: { marginTop: 14 } },
          h('span', { className: 'rw-group-title' }, t('knownKeysTitle')),
          h('button', {
            type: 'button',
            className: 'rw-btn rw-btn-ghost rw-btn-sm',
            onClick: function () { setKeysOpen(function (open) { return !open; }); },
          }, t(keysOpen ? 'knownKeysHide' : 'knownKeysShow', { count: String(keys.length) }))),
      ];

      if (!keysOpen) {
        // Folded: one line that says how many are remembered.
        children.push(h('div', { className: 'rw-group-hint' },
          keys.length === 0 ? t('knownKeysEmpty') : t('knownKeysCount', { count: String(keys.length) })));
      } else if (keys.length === 0) {
        children.push(h('div', { className: 'rw-group-hint' }, t('knownKeysEmpty')));
      } else {
        children.push(h('div', { className: 'rw-known-keys' }, keys.map(function (entry) {
          return h('div', { className: 'rw-known-key', key: entry.authority },
            h('div', { className: 'rw-known-key-main' },
              h('span', { className: 'rw-known-key-host' }, entry.hostName ? entry.hostName + ' · ' + entry.authority : entry.authority),
              h('span', { className: 'rw-known-key-fp', title: entry.fingerprint }, entry.fingerprint)),
            h('button', {
              type: 'button',
              className: 'rw-btn rw-btn-sm',
              onClick: function () { forget(entry); },
            }, t('forgetHostKey')));
        })));
      }

      if (local.message) {
        children.push(h(Banner, {
          kind: local.message.kind === 'success' ? 'success' : 'error',
          onClose: function () {
            setLocal(function (previous) { return Object.assign({}, previous, { message: null }); });
          },
        }, local.message.text));
      }

      return h('div', { className: 'rw-group' }, children);
    }

    function ExtraRootsSettingsGroup(props) {
      var t = props.t;
      var locale = props.locale;
      var localState = useState({ loading: true, saving: false, message: null });
      var local = localState[0];
      var setLocal = localState[1];
      var textState = useState('');
      var text = textState[0];
      var setText = textState[1];

      useEffect(function () {
        var alive = true;
        apiCall('settings.get', {}).then(function (settings) {
          if (!alive) return;
          var roots = Array.isArray(settings.extraRoots) ? settings.extraRoots : [];
          setText(roots.join('\n'));
          setLocal({ loading: false, saving: false, message: null });
        }).catch(function () {
          if (alive) setLocal({ loading: false, saving: false, message: null });
        });
        return function () { alive = false; };
      }, []);

      function save() {
        var roots = text.split('\n').map(function (line) { return line.trim(); })
          .filter(function (line) { return line !== ''; });
        setLocal(function (previous) { return Object.assign({}, previous, { saving: true, message: null }); });
        apiCall('settings.update', { extraRoots: roots }).then(function (settings) {
          var saved = Array.isArray(settings.extraRoots) ? settings.extraRoots : roots;
          setText(saved.join('\n'));
          setLocal({ loading: false, saving: false, message: { kind: 'success', text: t('extraRootsSaved', { count: String(saved.length) }) } });
        }).catch(function (error) {
          setLocal({ loading: false, saving: false, message: { kind: 'error', text: messageOf(error, t, locale) } });
        });
      }

      var children = [
        h('div', { className: 'rw-group-head' },
          h('span', { className: 'rw-group-title' }, t('extraRootsTitle')),
          local.saving ? Spinner(12) : null),
        h('div', { className: 'rw-group-hint' }, t('extraRootsHint')),
        h('textarea', {
          className: 'rw-input rw-textarea-mono',
          style: { marginTop: 10, minHeight: 84, fontFamily: 'var(--dsw-font-mono, monospace)' },
          spellCheck: false,
          value: text,
          placeholder: t('extraRootsPlaceholder'),
          onChange: function (event) {
            var next = event.currentTarget.value;
            setText(next);
          },
          onBlur: save,
        }),
      ];

      if (local.message) {
        children.push(h(Banner, {
          kind: local.message.kind === 'success' ? 'success' : 'error',
          onClose: function () { setLocal(function (previous) { return Object.assign({}, previous, { message: null }); }); },
        }, local.message.text));
      }

      return h('div', { className: 'rw-group' }, children);
    }

    function ForwardSettingsGroup(props) {
      var t = props.t;
      var locale = props.locale;
      var localState = useState({ busy: false, message: null });
      var local = localState[0];
      var setLocal = localState[1];
      var listState = useState([]);
      var forwards = listState[0];
      var setForwards = listState[1];
      var formState = useState({ hostId: '', remote: '127.0.0.1:6006', localPort: '' });
      var form = formState[0];
      var setForm = formState[1];
      var hosts = props.hosts || [];

      function refresh() {
        apiCall('hosts.forwards', {}).then(function (result) {
          setForwards(Array.isArray(result.forwards) ? result.forwards : []);
        }).catch(function () { setForwards([]); });
      }

      useEffect(function () {
        refresh();
        var timer = setInterval(refresh, 15000);
        return function () { clearInterval(timer); };
      }, []);

      useEffect(function () {
        if (form.hostId === '' && hosts.length > 0) {
          setForm(function (previous) { return Object.assign({}, previous, { hostId: hosts[0].id }); });
        }
      }, [hosts.length]);

      function open() {
        var text = String(form.remote || '').trim();
        var cut = text.lastIndexOf(':');
        var remoteHost = cut > 0 ? text.slice(0, cut) : '127.0.0.1';
        var remotePort = Number(cut > 0 ? text.slice(cut + 1) : text);
        if (!remotePort || form.hostId === '') return;
        var params = { hostId: form.hostId, remoteHost: remoteHost, remotePort: remotePort };
        var localPort = Number(form.localPort);
        if (localPort > 0) params.localPort = localPort;
        setLocal({ busy: true, message: null });
        apiCall('hosts.forward', params).then(function (result) {
          setLocal({ busy: false, message: { kind: 'success', text: t('forwardAdded', { url: result.forward.url }) } });
          refresh();
        }).catch(function (error) {
          setLocal({ busy: false, message: { kind: 'error', text: messageOf(error, t, locale) } });
        });
      }

      function stop(entry) {
        setLocal({ busy: true, message: null });
        apiCall('hosts.unforward', { id: entry.id }).then(function () {
          setLocal({ busy: false, message: { kind: 'success', text: t('forwardStopped') } });
          refresh();
        }).catch(function (error) {
          setLocal({ busy: false, message: { kind: 'error', text: messageOf(error, t, locale) } });
        });
      }

      var children = [
        h('div', { className: 'rw-group-head' },
          h('span', { className: 'rw-group-title' }, t('forwardTitle')),
          local.busy ? Spinner(12) : null),
        h('div', { className: 'rw-group-hint' }, t('forwardHint')),
        h('div', { className: 'rw-inline', style: { marginTop: 10, flexWrap: 'wrap', gap: 8 } },
          h('select', {
            className: 'rw-input',
            style: { maxWidth: 220 },
            value: form.hostId,
            onChange: function (event) {
              var next = event.currentTarget.value;
              setForm(function (previous) { return Object.assign({}, previous, { hostId: next }); });
            },
            title: t('forwardHostLabel'),
          }, hosts.map(function (host) {
            return h('option', { key: host.id, value: host.id }, host.name || host.id);
          })),
          h('input', {
            className: 'rw-input',
            style: { width: 190 },
            value: form.remote,
            placeholder: t('forwardRemoteLabel'),
            onChange: function (event) {
              var next = event.currentTarget.value;
              setForm(function (previous) { return Object.assign({}, previous, { remote: next }); });
            },
          }),
          h('input', {
            className: 'rw-input',
            style: { width: 150 },
            value: form.localPort,
            placeholder: t('forwardLocalLabel'),
            onChange: function (event) {
              var next = event.currentTarget.value;
              setForm(function (previous) { return Object.assign({}, previous, { localPort: next }); });
            },
          }),
          h('button', { type: 'button', className: 'rw-btn rw-btn-primary', disabled: local.busy, onClick: open }, t('forwardAdd'))),
      ];

      if (forwards.length === 0) {
        children.push(h('div', { className: 'rw-group-hint', style: { marginTop: 10 } }, t('forwardEmpty')));
      } else {
        children.push(h('div', { className: 'rw-known-keys', style: { marginTop: 10 } }, forwards.map(function (entry) {
          // A tunnel restored after a Host restart whose port was taken has no
          // URL: say why instead of offering a dead link.
          var stuck = entry.url === '';
          var detail = stuck ? (entry.error || t('forwardStuck')) : entry.url;
          return h('div', { className: 'rw-known-key', key: entry.id },
            h('div', { className: 'rw-known-key-main' },
              h('span', { className: 'rw-known-key-host' }, entry.hostName + ' → ' + entry.remoteHost + ':' + entry.remotePort),
              h('span', { className: 'rw-known-key-fp', title: detail, style: stuck ? { color: 'var(--dsw-alias-state-error-primary, #ff7b72)' } : null }, detail)),
            h('div', { className: 'rw-actions' },
              stuck
                ? h('span', { className: 'rw-group-hint' }, t('forwardStuckHint'))
                : h('a', { className: 'rw-btn rw-btn-sm', href: entry.url, target: '_blank', rel: 'noreferrer' }, t('forwardOpen')),
              h('button', { type: 'button', className: 'rw-btn rw-btn-sm', disabled: local.busy, onClick: function () { stop(entry); } }, t('forwardStop'))));
        })));
      }

      if (local.message) {
        children.push(h(Banner, {
          kind: local.message.kind === 'success' ? 'success' : 'error',
          onClose: function () { setLocal(function (previous) { return Object.assign({}, previous, { message: null }); }); },
        }, local.message.text));
      }

      return h('div', { className: 'rw-group' }, children);
    }

    // ── chat artifacts: open them in our own tree ───────────────────────────
    // DSH hands every file chip, deliverable card and file tool row the same
    // context-menu target: { kind: 'file', value: { sessionId, path } }. That is
    // the only place the original path survives, so the reveal action lives here.

    function workspaceRelativePath(source, filePath) {
      var path = String(filePath || '');
      if (!path || !source) return '';
      if (source.kind === 'remote') {
        var remoteRoot = String(source.remotePath || '');
        if (remoteRoot && (path === remoteRoot || path.indexOf(remoteRoot + '/') === 0)) {
          return path.slice(remoteRoot.length).replace(/^\/+/, '');
        }
        return '';
      }
      var posixPath = path.split('\\').join('/');
      var localRoot = String(source.localPath || '').split('\\').join('/');
      if (localRoot && (posixPath.toLowerCase() === localRoot.toLowerCase() || posixPath.toLowerCase().indexOf((localRoot + '/').toLowerCase()) === 0)) {
        return posixPath.slice(localRoot.length).replace(/^\/+/, '');
      }
      var linkedRemote = String(source.remotePath || '');
      if (linkedRemote && (path === linkedRemote || path.indexOf(linkedRemote + '/') === 0)) {
        return path.slice(linkedRemote.length).replace(/^\/+/, '');
      }
      return '';
    }

    function remoteAbsolutePath(source, relative) {
      var root = String(source.remotePath || '').replace(/\/+$/, '');
      var rel = String(relative || '').replace(/^\/+/, '');
      if (!root) return rel;
      return rel ? root + '/' + rel : root;
    }

    function localAbsolutePath(source, relative) {
      var root = String(source.localPath || '').replace(/[\\/]+$/, '');
      var rel = String(relative || '').replace(/^[\\/]+/, '');
      return rel ? root + '\\' + rel.replace(/\//g, '\\') : root;
    }

    function revealCandidates(data) {
      var out = [];
      (data.links || []).forEach(function (item) {
        out.push({ kind: 'linked', id: item.id, name: item.name, localPath: item.localPath, remotePath: item.remotePath, status: item.status });
      });
      (data.remotes || []).forEach(function (item) {
        out.push({ kind: 'remote', id: item.id, name: item.name, localPath: null, remotePath: item.remotePath, status: item.status });
      });
      return out;
    }

    function locateLastArtifact(options) {
      var ctx = options.ctx;
      var t = options.t;
      var locale = options.locale;
      var settings = options.settings;
      var showNotice = options.showNotice;
      var sessionId = String(options.sessionId || '');
      if (!sessionId) {
        showNotice('error', t('artifactNoSession'));
        return;
      }
      apiCall('linked.lastArtifact', { sessionId: sessionId }).then(function (result) {
        var artifact = result && result.artifact ? result.artifact : null;
        if (!artifact || !artifact.path) {
          showNotice('info', t('artifactNone'));
          return;
        }
        var filePath = String(artifact.path);
        var candidates = revealCandidates(options.data || {});
        var hit = null;
        for (var index = 0; index < candidates.length; index += 1) {
          var relative = workspaceRelativePath(candidates[index], filePath);
          if (relative) { hit = { source: candidates[index], relative: relative }; break; }
        }
        if (!hit) {
          copyPathToClipboard(filePath);
          showNotice('warn', t('revealOutside', { path: filePath }));
          return;
        }
        var side = settings.revealSide === 'local' && hit.source.kind === 'linked' ? 'local' : 'remote';
        var opened = openTreeTabAt(ctx, { kind: hit.source.kind, id: hit.source.id, relative: hit.relative, side: side }, sessionId);
        if (!opened) showNotice('error', t('revealMissing'));
      }).catch(function (error) {
        showNotice('error', messageOf(error, t, locale));
      });
    }

    function RevealSettingsGroup(props) {
      var t = props.t;
      var settings = useRuntimeSettings();
      var state = useState({ saving: false, message: null });
      var local = state[0];
      var setLocal = state[1];
      var current = settings.revealSide === 'local' ? 'local' : 'remote';

      function choose(side) {
        if (local.saving || side === current) return;
        setLocal({ saving: true, message: null });
        apiCall('settings.update', { revealSide: side }).then(function () {
          runtimeSettings.apply({ revealSide: side });
          bus.emit();
          setLocal({ saving: false, message: null });
        }).catch(function (error) {
          setLocal({ saving: false, message: { kind: 'error', text: messageOf(error, t, props.locale) } });
        });
      }

      return h('div', { className: 'rw-group' },
        h('div', { className: 'rw-group-head' },
          h('span', { className: 'rw-group-title' }, t('revealSection')),
          h('span', { className: 'rw-group-hint' }, t('revealHint'))),
        h('div', { className: 'rw-setting-row' },
          h('button', {
            type: 'button',
            className: 'rw-btn rw-btn-sm' + (current === 'remote' ? ' is-on' : ''),
            onClick: function () { choose('remote'); },
            'aria-pressed': current === 'remote',
          }, t('revealSideRemote')),
          h('button', {
            type: 'button',
            className: 'rw-btn rw-btn-sm' + (current === 'local' ? ' is-on' : ''),
            onClick: function () { choose('local'); },
            'aria-pressed': current === 'local',
          }, t('revealSideLocal')),
          local.saving ? Spinner(12) : null),
        local.message ? h(Banner, { kind: local.message.kind === 'error' ? 'error' : 'success' }, local.message.text) : null);
    }

    function ConnectionsPage(props) {
      var ctx = props.ctx;
      var locale = useLocale(ctx);
      var t = useMemo(function () { return makeT(locale); }, [locale]);
      var remote = useRemoteData(ctx);
      var addingState = useState('');
      var adding = addingState[0];
      var setAdding = addingState[1];
      var sidebarAvailable = Boolean(sidebarService(ctx));
      var links = remote.data.links || [];
      var remotes = remote.data.remotes || [];
      var hosts = remote.data.hosts || [];

      function openTree() {
        var sidebar = sidebarService(ctx);
        if (!sidebar || typeof sidebar.openTab !== 'function') return;
        // F1: the panel already open for this workspace is the one to focus.
        if (focusTreeTab(sidebar, TREE_TAB_TYPE, {}, undefined)) {
          dismissSettingsOverlay();
          return;
        }
        sidebar.openTab({
          type: TREE_TAB_TYPE,
          id: TREE_TAB_TYPE,
          title: t('tabTitle'),
          path: '/',
          meta: {},
        });
        dismissSettingsOverlay();
      }

      function toggleAdding(mode) {
        setAdding(adding === mode ? '' : mode);
      }

      return h('div', { className: 'rw-root' },
        h('div', { className: 'rw-head-row' },
          h('div', { style: { minWidth: 0 } },
            h('h1', { className: 'rw-title' }, t('title')),
            h('p', { className: 'rw-sub' }, t('intro'))),
          h('div', { className: 'rw-actions' },
            h('button', {
              type: 'button', className: 'rw-btn' + (adding === 'linked' ? '' : ' rw-btn-primary'),
              onClick: function () { toggleAdding('linked'); },
            }, adding === 'linked' ? IconClose(13) : IconLinkedWorkspace(13), t('createLinked')),
            h('button', {
              type: 'button', className: 'rw-btn' + (adding === 'remote' ? '' : ' rw-btn-primary'),
              onClick: function () { toggleAdding('remote'); },
            }, adding === 'remote' ? IconClose(13) : IconRemoteWorkspace(13), t('createRemote')),
            // F6: the welcome card only shows once, so offer a way back to it.
            h('button', {
              type: 'button', className: 'rw-btn rw-btn-sm',
              title: t('welcomeReplay'),
              onClick: function () {
                try { if (window.localStorage) window.localStorage.removeItem(WELCOME_KEY); } catch (error) { /* ignore */ }
                // The card sits under the settings overlay, so close it first.
                dismissSettingsOverlay();
                setTimeout(function () {
                  try { window.dispatchEvent(new CustomEvent(WELCOME_EVENT)); } catch (error) { /* ignore */ }
                }, 60);
              },
            }, IconAlert(13), t('welcomeReplay')))),
        !sidebarAvailable ? h(Banner, { kind: 'warn' }, t('needsSidebar')) : null,
        h(ThemeGroup, { t: t, locale: locale }),
        h(EditorSettingsGroup, { t: t, locale: locale }),
        h(RevealSettingsGroup, { t: t, locale: locale }),
        h(ExecSettingsGroup, {
          t: t,
          locale: locale,
          hosts: remote.data.hosts || [],
          workspaces: links.concat(remotes),
        }),
        h(SshTrustSettingsGroup, { t: t, locale: locale }),
        h(ExtraRootsSettingsGroup, { t: t, locale: locale }),
        h(ForwardSettingsGroup, { t: t, locale: locale, hosts: hosts }),
        adding === 'linked'
          ? h(AddWorkspaceFlow, {
            ctx: ctx, t: t, locale: locale,
            onDone: function () { setAdding(''); remote.reload(); },
            onCancel: function () { setAdding(''); },
          })
          : null,
        adding === 'remote'
          ? h(AddRemoteWorkspaceFlow, {
            ctx: ctx, t: t, locale: locale,
            onDone: function () { setAdding(''); remote.reload(); },
            onCancel: function () { setAdding(''); },
          })
          : null,
        remote.data.error ? h(Banner, { kind: 'error' }, t('remoteWorkspacesFailed') + '：' + messageOf(remote.data.error, t, locale)) : null,
        remote.data.hostError ? h(Banner, { kind: 'error' }, t('hostsFailed') + '：' + messageOf(remote.data.hostError, t, locale)) : null,
        remote.data.linkError ? h(Banner, { kind: 'error' }, t('linksFailed') + '：' + messageOf(remote.data.linkError, t, locale)) : null,
        h('div', { className: 'rw-group' },
          h('div', { className: 'rw-group-head' },
            h('span', { className: 'rw-group-title' }, t('linkedTitle')),
            h('span', { className: 'rw-chip rw-chip-link' }, String(links.length)),
            h('span', { className: 'rw-group-hint' }, t('linkedHint'))),
          links.length === 0
            ? h('div', { className: 'rw-hint' }, t('linkedEmpty'))
            : h('div', { className: 'rw-list' },
              links.map(function (link) {
                return h(LinkedWorkspaceCard, {
                  key: link.id,
                  link: link,
                  t: t,
                  ctx: ctx,
                  locale: locale,
                  refresh: remote.reload,
                });
              }))),
        h('div', { className: 'rw-group' },
          h('div', { className: 'rw-group-head' },
            h('span', { className: 'rw-group-title' }, t('remoteGroup')),
            h('span', { className: 'rw-chip' }, String(remotes.length)),
            h('span', { className: 'rw-group-hint' }, t('remoteHint'))),
          remotes.length === 0
            ? h('div', { className: 'rw-hint' }, t('remoteEmpty'))
            : h('div', { className: 'rw-list' },
              remotes.map(function (workspace) {
                return h(RemoteWorkspaceCard, {
                  key: workspace.id,
                  workspace: workspace,
                  t: t,
                  ctx: ctx,
                  locale: locale,
                  refresh: remote.reload,
                });
              }))),
        h('div', { className: 'rw-inline', style: { justifyContent: 'flex-end' } },
          h('button', { type: 'button', className: 'rw-btn rw-btn-ghost rw-btn-sm', onClick: remote.reload }, IconRefresh(12), t('refresh'))));
    }

    // ── @ references ───────────────────────────────────────────────────────

    // The composer's own @ menu can only list what the host's fileReferences
    // service knows about, and it has no provider seat. The client does expose
    // an input-trigger seat though, so this source widens the same menu: a
    // leading "@" in the query (the user typed "@@") lists the remote tree, and
    // a query that looks like a path is offered as a reference for that path.
    function sessionCwdOf(session) {
      if (!session) return '';
      if (typeof session.cwd === 'string') return session.cwd;
      if (session.snapshot && typeof session.snapshot.cwd === 'string') return session.snapshot.cwd;
      if (session.meta && typeof session.meta.cwd === 'string') return session.meta.cwd;
      return '';
    }

    function sessionWorkspaceIdOf(session) {
      if (!session) return '';
      if (typeof session.workspaceId === 'string') return session.workspaceId;
      if (session.snapshot && typeof session.snapshot.workspaceId === 'string') return session.snapshot.workspaceId;
      if (session.meta && typeof session.meta.workspaceId === 'string') return session.meta.workspaceId;
      return '';
    }

    function samePath(left, right) {
      function norm(value) {
        return String(value == null ? '' : value).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
      }
      var a = norm(left);
      var b = norm(right);
      return a !== '' && a === b;
    }

    function referenceScopeFor(session) {
      var cwd = sessionCwdOf(session);
      var workspaceId = sessionWorkspaceIdOf(session);
      var sessionId = String((session && (session.sessionId || session.id)) || '');
      // The session object handed to a trigger source only carries its id, so ask
      // the Host which workspace owns it; fall back to the local scan below.
      if (sessionId !== '') {
        return apiCall('linked.sessionScope', { sessionId: sessionId }).then(function (resolved) {
          var scope = resolved && resolved.scope;
          if (scope && (scope.linkedId || scope.remoteId)) {
            return { linkedId: scope.linkedId, remoteId: scope.remoteId, root: scope.root || '' };
          }
          return scanReferenceScope(cwd, workspaceId);
        }).catch(function () { return scanReferenceScope(cwd, workspaceId); });
      }
      return scanReferenceScope(cwd, workspaceId);
    }

    function scanReferenceScope(cwd, workspaceId) {
      return apiCall('linked.list').catch(function () { return { links: [] }; }).then(function (linked) {
        var links = (linked && linked.links) || [];
        for (var index = 0; index < links.length; index += 1) {
          if (workspaceId && links[index].workspaceId === workspaceId) return { linkedId: links[index].id, root: links[index].remotePath || '' };
          if (cwd && links[index].localPath && samePath(cwd, links[index].localPath)) return { linkedId: links[index].id, root: links[index].remotePath || '' };
        }
        return apiCall('remote_workspaces.list').catch(function () { return { workspaces: [] }; }).then(function (remote) {
          var list = (remote && remote.workspaces) || [];
          for (var cursor = 0; cursor < list.length; cursor += 1) {
            if (workspaceId && list[cursor].workspaceId === workspaceId) return { remoteId: list[cursor].id, root: list[cursor].remotePath || '' };
            if (cwd && list[cursor].placeholderPath && samePath(cwd, list[cursor].placeholderPath)) return { remoteId: list[cursor].id, root: list[cursor].remotePath || '' };
          }
          return null;
        });
      });
    }

    function mentionRefFor(path, isDir) {
      var text = String(path == null ? '' : path);
      if (isDir && text.slice(-1) !== '/') text += '/';
      if (/[\u0000-\u001f\u007f-\u009f"]/u.test(text)) return null;
      if (!/\s/u.test(text)) return '@' + text;
      return isDir ? '@"' + text : '@"' + text + '"';
    }

    function installReferenceTriggers(ctx) {
      var service = null;
      try { service = ctx.get('inputTriggers'); } catch (error) { service = null; }
      if (!service || typeof service.registerSource !== 'function') return;
      var t = makeT(readLocale(ctx));

      // One "@" lists the remote tree next to DSH's own local suggestions; the
      // section title keeps the two groups apart. Sessions that are not backed
      // by a linked/remote workspace return nothing, leaving the stock menu as
      // it is.
      //
      // Only ONE directory is listed per keystroke: "dir/prefix" is split and the
      // folder is listed, so the menu answers immediately. A fuzzy scan of the
      // whole tree (fs.references) takes 5–20 s over SSH and always lost the race
      // with the menu.
      function candidates(session, request) {
        var query = String((request && request.query) || '');
        var signal = request && request.signal;
        if (signal && signal.aborted) return Promise.resolve([]);
        return referenceScopeFor(session).then(function (scope) {
          if (!scope) return [];
          var slash = query.lastIndexOf('/');
          var dirPart = slash >= 0 ? query.slice(0, slash) : '';
          var namePart = slash >= 0 ? query.slice(slash + 1) : query;
          var params = { path: dirPart === '' ? '.' : dirPart, limit: 500 };
          if (scope.linkedId) params.linkedId = scope.linkedId;
          if (scope.remoteId) params.remoteId = scope.remoteId;
          return apiCall('fs.list', params).catch(function () { return { entries: [] }; }).then(function (result) {
            if (signal && signal.aborted) return [];
            var needle = namePart.toLowerCase();
            var entries = (result && result.entries) || [];
            var out = [];
            for (var index = 0; index < entries.length && out.length < 30; index += 1) {
              var entry = entries[index] || {};
              var name = String(entry.name || '');
              if (name === '') continue;
              if (needle !== '' && name.toLowerCase().indexOf(needle) < 0) continue;
              var isDir = entry.type === 'dir';
              var relative = String(entry.relative || (dirPart === '' ? name : dirPart.replace(/\/+$/, '') + '/' + name));
              var mention = mentionRefFor(relative, isDir);
              if (!mention) continue;
              // Same shape as DSH's own file source: name carries the trailing
              // slash for folders, "drill" makes the row open the folder instead
              // of inserting it, and no description is rendered (the menu shows
              // the icon plus the bare name, exactly like "文件与文件夹").
              out.push(Object.assign({
                name: isDir ? name + '/' : name,
                icon: isDir ? 'folder' : 'file',
                section: t('remoteRefSection'),
                value: JSON.stringify({ kind: 'file', fileKind: isDir ? 'directory' : 'file', label: name, mention: mention }),
              }, isDir ? { drill: true } : {}));
            }
            return out;
          });
        });
      }

      function candidateValue(candidate) {
        try {
          var parsed = JSON.parse(String((candidate && candidate.value) || ''));
          if (parsed && parsed.kind === 'file' && typeof parsed.mention === 'string' && parsed.mention !== '') return parsed;
        } catch (error) { /* fall through to the name-based path */ }
        return null;
      }

      function onPick(pick) {
        var candidate = (pick && pick.candidate) || {};
        var value = candidateValue(candidate);
        var isDir = value ? value.fileKind === 'directory' : candidate.icon === 'folder';
        var label = value && typeof value.label === 'string' && value.label !== ''
          ? value.label
          : String(candidate.name || '').replace(/\/+$/, '').split('/').pop();
        var mention = value ? value.mention : mentionRefFor(String(candidate.name || ''), isDir);
        if (!mention) return undefined;
        // Tab (and clicking) on a folder walks INTO it, mirroring DSH's own file
        // group: the token becomes "@dir/" and the menu stays open.
        if (isDir && pick && pick.action === 'drill') {
          return { text: mention, continue: true };
        }
        return {
          insert: {
            source: 'linked-workspace',
            ref: mention,
            label: isDir ? (label || mention) + '/' : (label || mention),
            appearance: isDir ? 'folder' : 'file',
            clipboardText: mention,
          },
        };
      }

      var source = {
        trigger: '@',
        name: 'linked-workspace',
        // DSH's own @ sources leave `order` at 0 (see dsh-client-ui-reference:
        // `{ trigger: '@', name: 'reference' }`), and the menu sorts sources by
        // that number, so a negative value puts the remote group first.
        order: -1,
        showGroupTitle: true,
        candidates: candidates,
        onPick: onPick,
        codec: {
          clipboardText: function (ref) { return String(ref == null ? '' : ref).replace(/^@/, ''); },
          serialize: function (ref) { return Promise.resolve(String(ref == null ? '' : ref).replace(/^@/, '')); },
        },
      };

      ctx.effect(function () {
        try {
          return service.registerSource(source);
        } catch (error) {
          return undefined;
        }
      }, 'dsh-linked-workspace: @ reference source');
    }

    // ── placeholder hand-over ─────────────────────────────────────────────

    // A remote workspace's session cwd is an EMPTY local placeholder: the files
    // only exist on the SSH host. So a relative link in the chat ("docs/plan.md")
    // is resolved against the placeholder and the native editor tries to read it
    // from the local disk, where it can never exist — the user gets a "file not
    // found" page for a file that is right there on the remote machine.
    //
    // Whenever the sidebar opens a tab bound to a path under
    // "remote-placeholders/<uuid>/", reopen that same file in our own remote tab
    // (which reads AND writes over SSH) and drop the broken one. Only the
    // placeholder prefix is claimed, so ordinary local files are untouched, and
    // our own tabs carry the resolved remote path — never a placeholder — so the
    // hand-over cannot repeat itself.
    var PLACEHOLDER_PATH = /[\\/]remote-placeholders[\\/]([^\\/]+)([\\/].*)$/i;

    function installPlaceholderHandover(ctx) {
      var installedFor = null;
      var stopHandover = null;

      // better-sidebar registers its client service lazily, and on the desktop
      // profile it can come up after this plugin. A single check at apply time
      // used to leave chat links unclaimed for the whole session, which looked
      // exactly like the old "moved after two seconds" behaviour.
      function attach() {
        var sidebar = sidebarService(ctx);
        if (!sidebar || typeof sidebar.nativePathTabs !== 'function' || typeof sidebar.subscribeState !== 'function') return;
        if (installedFor === sidebar) return;
        if (stopHandover) {
          try { stopHandover(); } catch (error) { /* already torn down */ }
        }
        installedFor = sidebar;
        stopHandover = installHandover(ctx, sidebar);
      }

      attach();
      // One object lookup per second; it also picks up a sidebar that is
      // replaced after a plugin reload.
      ctx.effect(function () {
        var timer = setInterval(attach, 1000);
        return function () {
          clearInterval(timer);
          if (stopHandover) {
            try { stopHandover(); } catch (error) { /* already torn down */ }
            stopHandover = null;
          }
        };
      }, 'dsh-linked-workspace: late sidebar hand-over');
    }

    function installHandover(ctx, sidebar) {
      var handled = handedNativeTabs;
      // Paths for which we already opened an "outside" tab. If the user closes
      // that tab we must not open it again from the scan: the stale native tab
      // is closed, nothing reopens, and a later click goes through the claim.
      var outsideSeen = outsideSeenPaths;
      var known = null;
      var knownAt = 0;
      var scanning = false;

      // The list is asked for at most once every 30 s, and once more (uncached)
      // when a placeholder path matches nothing — a workspace created while the
      // page is open then works without a reload.
      function remoteWorkspaces(fresh) {
        if (!fresh && known && Date.now() - knownAt < 30000) return Promise.resolve(known);
        return apiCall('remote_workspaces.list').then(function (result) {
          known = (result && result.workspaces) || [];
          knownAt = Date.now();
          return known;
        }).catch(function () { return []; });
      }

      function placeholderOwnerOf(list, normalized) {
        for (var index = 0; index < list.length; index += 1) {
          var placeholder = String(list[index].placeholderPath || '').replace(/\\/g, '/').replace(/\/+$/, '');
          if (placeholder !== '' && normalized.indexOf(placeholder + '/') === 0) return list[index];
        }
        return null;
      }

      function openOnRemote(owner, relative, scope, tab) {
        var remotePath = String(owner.remotePath || '').replace(/\/+$/, '') + '/' + relative;
        var source = { kind: 'remote', id: owner.id, name: owner.name };
        if (!openRemoteFileTab(sidebar, scope, source, remotePath)) return;
        try { sidebar.closeTab(tab.id, scope); } catch (error) { /* the page is gone already */ }
      }

      // A chat link to a remote file reaches the sidebar as a native tab whose
      // path DSH resolved against the drive ("\data\x.md"), and the native
      // viewer can only report "file not found". Paths that land inside one of
      // our workspaces are ours: open the file in our own tab, or reveal the
      // folder in the tree when the link points at one.
      var probing = new Set();

      function workspaceIndex() {
        if (workspaceIndexState.index && Date.now() - workspaceIndexState.at < 30000) {
          return Promise.resolve(workspaceIndexState.index);
        }
        return Promise.all([
          apiCall('linked.list').then(function (result) { return (result && result.links) || []; }, function () { return []; }),
          apiCall('remote_workspaces.list').then(function (result) { return (result && result.workspaces) || []; }, function () { return []; }),
        ]).then(function (both) {
          var index = { linked: both[0] || [], remote: both[1] || [] };
          workspaceIndexState = { at: Date.now(), index: index };
          return index;
        });
      }

      function recordOf(index, scoped) {
        var list = scoped.linkedId ? index.linked : index.remote;
        var id = scoped.linkedId || scoped.remoteId;
        for (var cursor = 0; cursor < list.length; cursor += 1) {
          if (list[cursor] && list[cursor].id === id) return list[cursor];
        }
        return null;
      }

      function takeRemotePath(tab, normalized) {
        if (normalized === '') return;
        var candidate = normalized;
        var key = String(tab.sessionId || '') + '|' + String(tab.id || '');
        if (ownedNativeTabs.has(key)) return;
        if (handled.has(key) || probing.has(key)) return;
        var scope = { sessionId: tab.sessionId };
        if (tab.cwd) scope.cwd = tab.cwd;
        // A drive path is this machine's disk: ours only when it sits inside a linked
        // workspace's local directory. Anything else stays with the native tab.
        if (/^[A-Za-z]:[\\/]/.test(candidate)) {
          workspaceIndex().then(function (index) {
            var owner = linkedLocalOwner(index, candidate);
            if (!owner) return undefined;
            return claimLocalPath(owner, candidate).then(function (claimed) {
              if (!claimed) return undefined;
              if (handled.size > 200) handled.clear();
              handled.add(key);
              try { sidebar.closeTab(tab.id, scope); } catch (error) { /* already gone */ }
              return undefined;
            });
          }, function () { return undefined; });
          return;
        }
        // A bare "artifacts_local/x.py" is a workspace-relative link: resolve it
        // against our roots before the native tab keeps showing "文件不存在".
        if (candidate.charAt(0) !== '/' && /^[A-Za-z]:[\\/]/.test(candidate) === false && candidate.indexOf('/') > 0) {
          claimRelative(candidate, String(tab.cwd || '')).then(function (claimed) {
            if (!claimed) return undefined;
            if (handled.size > 200) handled.clear();
            handled.add(key);
            try { sidebar.closeTab(tab.id, scope); } catch (error) { /* already gone */ }
            return undefined;
          }, function () { return undefined; });
          return;
        }
        if (probing.size > 50) probing.clear();
        probing.add(key);
        scanReferenceScope(String(tab.cwd || ''), '')
          .then(function (scoped) {
            if (!scoped || !scoped.root) return undefined;
            return workspaceIndex().then(function (index) {
              var owner = recordOf(index, scoped);
              if (!owner) return undefined;
              var root = String(scoped.root);
              var absolute;
              if (candidate.charAt(0) === '/') {
                absolute = root.charAt(0) === '/' ? candidate : candidate.replace(/\//g, '\\');
              } else {
                // The sidebar may have stored a workspace-relative path.
                absolute = root.replace(/[\/]+$/, '') + (root.charAt(0) === '/' ? '/' : '\\') + candidate.replace(/^[\/]+/, '');
              }
              if (!isInsideRoot(root, absolute)) {
                // Outside this workspace but on the same host: keep the tab by
                // opening it read-only rather than leaving the native error.
                if (!outsideOpenable(absolute)) return undefined;
                var outsideKey = String(tab.sessionId || '') + '|' + absolute;
                if (!outsideSeen.has(outsideKey)) {
                  if (outsideSeen.size > 200) outsideSeen.clear();
                  outsideSeen.add(outsideKey);
                  openOutside(scoped, absolute);
                }
                // The native tab cannot show this path, so it goes away for good
                // — otherwise closing our tab would resurrect it on the next
                // scan, and activating another native tab would bring it back.
                if (handled.size > 200) handled.clear();
                handled.add(key);
                try { sidebar.closeTab(tab.id, scope); } catch (error) { /* already gone */ }
                return undefined;
              }
              if (handled.size > 200) handled.clear();
              handled.add(key);
              var kind = scoped.linkedId ? 'linked' : 'remote';
              var stat = apiCall('fs.stat', scoped.linkedId
                ? { linkedId: scoped.linkedId, path: absolute }
                : { remoteId: scoped.remoteId, path: absolute });
              return stat.then(function (result) {
                return result && result.type ? String(result.type) : '';
              }, function () { return ''; }).then(function (type) {
                if (type === 'dir' || type === 'directory') {
                  var opened = openTreeTabAt(ctx, { kind: kind, id: owner.id, side: 'remote', relative: absolute, dir: true }, scope);
                  if (!opened) return;
                } else {
                  // A file belongs under the workspace's own tree tab, as one of
                  // its file tabs — not as a sibling of the directory tab.
                  var shown = openTreeTabAt(ctx, { kind: kind, id: owner.id, side: 'remote', relative: absolute }, scope);
                  if (!shown) return;
                }
                try { sidebar.closeTab(tab.id, scope); } catch (error) { /* the page is gone already */ }
              });
            });
          })
          .catch(function () { /* not ours after all */ })
          .then(function () { probing.delete(key); }, function () { probing.delete(key); });
      }

      // Chat links reach the sidebar as `openTab({ type: 'editor', path })` with
      // the path already resolved against the drive ("\data\x.md"), so waiting
      // for the native tab and moving it afterwards always shows a "file not
      // found" page first. Claim the tab before it exists: a path that lands
      // inside one of our workspaces opens straight in its tree tab, and the
      // caller never has a native tab to close.
      // The session's own workspace, matched by its local directory (linked) or
      // its placeholder (remote). Used to give the right machine priority when
      // two workspaces live on different hosts but share a path.
      function sessionWorkspaceOf(index, cwd) {
        var wanted = String(cwd == null ? '' : cwd).replace(/\\/g, '/').replace(/\/+$/, '');
        if (wanted === '') return null;
        var all = (index.linked || []).concat(index.remote || []);
        var lowered = wanted.toLowerCase();
        for (var cursor = 0; cursor < all.length; cursor += 1) {
          var record = all[cursor];
          if (!record) continue;
          var local = String(record.localPath || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
          var placeholder = String(record.placeholderPath || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
          if ((local !== '' && local === lowered) || (placeholder !== '' && placeholder === lowered)) return record;
        }
        return null;
      }

      function ownerOfPath(index, normalized, preferredHostId) {
        var best = null;
        var bestHere = null;
        var host = String(preferredHostId || '');
        function consider(list, kind) {
          for (var cursor = 0; cursor < list.length; cursor += 1) {
            var record = list[cursor];
            if (!record) continue;
            var root = String(record.remotePath || '').replace(/\/+$/, '');
            if (root === '' || root === '/') continue;
            if (normalized !== root && normalized.indexOf(root + '/') !== 0) continue;
            // The deepest root wins, so a workspace nested inside another one
            // keeps its own files.
            if (!best || root.length > best.root.length) best = { kind: kind, record: record, root: root };
            if (host !== '' && String(record.hostId || '') === host) {
              if (!bestHere || root.length > bestHere.root.length) bestHere = { kind: kind, record: record, root: root };
            }
          }
        }
        consider(index.linked || [], 'linked');
        consider(index.remote || [], 'remote');
        return bestHere || best;
      }

      // Native path tabs are the only place DSH shows us a session's cwd, so
      // remember it: an outside link has to be attributed to a host even before
      // its first tab exists.
      function currentSessionId() {
        try {
          var snapshot = typeof sidebar.getSnapshot === 'function' ? sidebar.getSnapshot() : null;
          return snapshot && snapshot.sessionId ? String(snapshot.sessionId) : '';
        } catch (error) {
          return '';
        }
      }

      // The sidebar is not the only source of that cwd: the session list knows it
      // from the first moment, which is what makes an outside link land on the
      // right host before any tab of ours has ever been seen.
      function sessionCwdOf(sessionId) {
        var rememberedCwd = sessionId !== '' ? sessionCwds.get(sessionId) || '' : '';
        if (rememberedCwd !== '') return rememberedCwd;
        try {
          var service = ctx.sessions;
          var listing = service && service.list && typeof service.list.getSnapshot === 'function'
            ? service.list.getSnapshot()
            : null;
          var record = listing && listing.byId ? listing.byId[sessionId] : null;
          var cwd = record && typeof record.cwd === 'string' ? record.cwd : '';
          if (cwd !== '') sessionCwds.set(sessionId, cwd);
          return cwd;
        } catch (error) {
          return '';
        }
      }

      // Only a file path can become an outside tab. A bare "/" is how the
      // sidebar stores its own directory tabs, and a trailing slash names a
      // folder the tree can reveal instead.
      function outsideOpenable(absolute) {
        if (typeof absolute !== 'string' || absolute.length < 2) return false;
        if (absolute.charAt(0) !== '/') return false;
        if (/\/$/.test(absolute)) return false;
        var base = absolute.slice(absolute.lastIndexOf('/') + 1);
        return base !== '' && base !== '.' && base !== '..';
      }

      function openOutside(scoped, absolute) {
        var sessionId = currentSessionId();
        var scope = sessionId !== '' ? { sessionId: sessionId } : {};
        var opened = openOutsideFileTab(sidebar, scope, scoped, absolute) === true;
        // With every slot busy the click is claimed but has nowhere to land: the
        // native viewer would only show "file not found", so report it as handled
        // and let the panel say why nothing opened.
        if (!opened && slotFull === true) {
          if (typeof slotFullNotice === 'function') {
            try { slotFullNotice(); } catch (error) { /* the panel may be gone */ }
          } else {
            notifyToast('tabsFull', { count: String(FILE_SLOT_COUNT) });
          }
        }
        return opened || slotFull === true;
      }

      function claimScope(owner) {
        var scope = {};
        var sessionId = '';
        try {
          var snapshot = typeof sidebar.getSnapshot === 'function' ? sidebar.getSnapshot() : null;
          if (snapshot && snapshot.sessionId) sessionId = String(snapshot.sessionId);
        } catch (error) { /* no session on screen */ }
        if (sessionId !== '') scope.sessionId = sessionId;
        scope.cwd = owner.kind === 'linked'
          ? String(owner.record.localPath || '')
          : String(owner.record.placeholderPath || '');
        return scope;
      }

      function linkedLocalOwner(index, normalized) {
        var needle = String(normalized || '').split('\\').join('/').toLowerCase();
        var best = null;
        var list = (index && index.linked) || [];
        for (var cursor = 0; cursor < list.length; cursor += 1) {
          var record = list[cursor];
          if (!record || !record.localPath) continue;
          var root = String(record.localPath).split('\\').join('/').replace(/\/+$/, '');
          if (root === '') continue;
          var lower = root.toLowerCase();
          if (needle !== lower && needle.indexOf(lower + '/') !== 0) continue;
          if (!best || root.length > best.root.length) best = { record: record, root: root };
        }
        return best;
      }

      // A local file of a linked workspace is ours too: claiming it keeps the file in
      // the directory tab instead of the native viewer, which cannot read the path.
      // A chat link can also be bare: "artifacts_local/x.py". Resolve it against
      // the session's workspace first (local directory, then remote root), then the
      // other workspaces. Nothing is claimed unless the file exists.
      // A claimed path has to stay inside the workspace it claims to belong to:
      // ".." is refused instead of resolved (a chat link must not walk out of a root).
      function hasDotDot(relative) {
        var parts = String(relative || '').replace(/\\/g, '/').split('/');
        for (var index = 0; index < parts.length; index += 1) {
          if (parts[index] === '..' || parts[index] === '.') return true;
        }
        return false;
      }

      function normalizeLocal(pathValue) {
        var parts = String(pathValue || '').replace(/\\/g, '/').split('/');
        var out = [];
        for (var index = 0; index < parts.length; index += 1) {
          var part = parts[index];
          if (part === '' || part === '.') continue;
          if (part === '..') { out.pop(); continue; }
          out.push(part);
        }
        return out.join('/').toLowerCase();
      }

      function insideLocalRoot(root, target) {
        var base = normalizeLocal(root);
        var next = normalizeLocal(target);
        if (base === '' || next === '') return false;
        return next === base || next.indexOf(base + '/') === 0;
      }

      var CLAIM_BUDGET_MS = 300;
      // The session's own workspace pays the SSH dial on the first click, so it gets
      // a real budget; the short one stays for "does anyone else own this path".
      var CLAIM_SESSION_BUDGET_MS = 2500;
      var CLAIM_DEAD_TTL_MS = 60000;
      var claimDeadHosts = new Map();

      // D4: one dead host must not add its SSH timeout to every later claim.
      function claimHostDead(record) {
        var at = claimDeadHosts.get(String((record && record.hostId) || ''));
        return Boolean(at) && Date.now() - at < CLAIM_DEAD_TTL_MS;
      }

      function noteClaimFailure(record, error) {
        var text = String((error && (error.message || error.code)) || '');
        if (!/ECONN|ETIMEDOUT|EHOSTUNREACH|ENOTFOUND|handshake|Cannot reach|Connection lost|not connected/i.test(text)) return;
        claimDeadHosts.set(String((record && record.hostId) || ''), Date.now());
      }

      function claimLocalPath(owner, absolute) {
        var record = owner && owner.record;
        var root = String((record && record.localPath) || '');
        if (!record) return Promise.resolve(false);
        if (root === '' || !insideLocalRoot(root, absolute)) return Promise.resolve(false);
        return apiCall('local.stat', { path: absolute }).then(function (info) {
          var opened = openTreeTabAt(ctx, {
            kind: 'linked',
            id: record.id,
            side: 'local',
            relative: absolute,
            dir: Boolean(info && info.type === 'dir'),
          }, claimScope({ kind: 'linked', record: record })) === true;
          if (opened) {
            if (/(^|[\\/])\.[^\\/]*$/.test(absolute)) forceShowHidden();
            requestPanelRefresh();
            requestPanelReveal('local', info && info.type === 'dir' ? absolute : dirOfPath(absolute));
          }
          return opened;
        }, function (error) { noteClaimFailure(record, error); return false; });
      }

      // Stats only: probing every candidate in parallel and opening the first winner
      // keeps a miss at one round trip instead of one per workspace.
      function probeRecord(record, needle) {
        var localRoot = String(record.localPath || '').replace(/[\\/]+$/, '');
        var remoteRoot = String(record.remotePath || '').replace(/\/+$/, '');
        var remoteOnly = localRoot === '' && Boolean(record.placeholderPath);
        var localProbe = remoteOnly || localRoot === ''
          ? Promise.resolve(null)
          : apiCall('local.stat', { path: localRoot + '/' + needle }).then(function (info) {
            return { record: record, side: 'local', absolute: localRoot + '/' + needle, dir: Boolean(info && info.type === 'dir') };
          }, function () { return null; });
        return localProbe.then(function (hit) {
          if (hit) return hit;
          if (remoteRoot === '') return null;
          var absolute = remoteRoot + '/' + needle;
          var params = remoteOnly ? { remoteId: record.id, path: absolute } : { linkedId: record.id, path: absolute };
          return apiCall('fs.stat', params).then(function (info) {
            return { record: record, side: 'remote', absolute: absolute, dir: Boolean(info && (info.type === 'dir' || info.type === 'directory')) };
          }, function (error) { noteClaimFailure(record, error); return null; });
        });
      }

      function claimFound(hit) {
        if (hit.side === 'local') return claimLocalPath({ record: hit.record }, hit.absolute);
        var remoteOnly = !hit.record.localPath && Boolean(hit.record.placeholderPath);
        var opened = openTreeTabAt(ctx, {
          kind: remoteOnly ? 'remote' : 'linked',
          id: hit.record.id,
          side: 'remote',
          relative: hit.absolute,
          dir: hit.dir,
        }, claimScope({ kind: remoteOnly ? 'remote' : 'linked', record: hit.record })) === true;
        if (opened) {
          if (/\/[^/]*\.[^/]*$/.test(hit.absolute) && hit.absolute.indexOf('/.') >= 0) forceShowHidden();
          requestPanelRefresh();
        }
        return opened;
      }

function withBudget(promise, ms, fallback) {
  return new Promise(function (resolve) {
    var timer = setTimeout(function () { resolve(fallback) }, ms)
    promise.then(function (value) {
      clearTimeout(timer)
      resolve(value)
    }, function () {
      clearTimeout(timer)
      resolve(fallback)
    })
  })
}

function claimRelative(relative, cwd) {
  var needle = String(relative || '').replace(/^\.\//, '').replace(/^\/+/, '')
  if (needle === '' || needle.indexOf('/') < 0) return Promise.resolve(false)
  if (hasDotDot(needle)) return Promise.resolve(false)
  return new Promise(function (resolve) {
    var settled = false
    var pending = 0
    function finish(value) {
      if (settled) return
      settled = true
      resolve(value)
    }
    function tryClaim(hit) {
      if (!hit || settled) return
      if (claimFound(hit)) finish(true)
    }
    // D2: a chat artifact almost always lives in the session's own workspace,
    // and its first stat pays the SSH dial. That probe gets a real budget; the
    // others keep the short one so a link that belongs to nobody still falls
    // back to the native viewer quickly.
    workspaceIndex().then(function (index) {
      var here = sessionWorkspaceOf(index, cwd)
      var linked = (index && index.linked) || []
      var others = []
      for (var cursor = 0; cursor < linked.length; cursor += 1) {
        if (!here || linked[cursor].id !== here.id) others.push(linked[cursor])
      }
      var own = here && !claimHostDead(here) ? here : null
      others = others.filter(function (record) { return !claimHostDead(record) })
      if (own) pending += 1
      if (others.length) pending += 1
      if (pending === 0) {
        finish(false)
        return
      }
      if (own) {
        withBudget(probeRecord(own, needle), CLAIM_SESSION_BUDGET_MS, null).then(function (hit) {
          pending -= 1
          tryClaim(hit)
          if (pending === 0) finish(false)
        })
      }
      if (others.length) {
        withBudget(Promise.all(others.map(function (record) { return probeRecord(record, needle) })), CLAIM_BUDGET_MS, null).then(function (hits) {
          pending -= 1
          if (hits) {
            for (var position = 0; position < hits.length; position += 1) tryClaim(hits[position])
          }
          if (pending === 0) finish(false)
        })
      }
    }, function () { finish(false) })
  })
}


      function takeSeed(normalized, sessionCwd) {
        // DSH may keep the drive letter ("D:\data\x.md") or drop it
        // ("\data\x.md"); both spellings have to be tried against the roots.
        var candidates = [normalized];
        var stripped = normalized.replace(/^[A-Za-z]:/, '');
        if (stripped !== normalized && stripped.charAt(0) === '/') candidates.push(stripped);
        return workspaceIndex().then(function (index) {
          var localOwner = linkedLocalOwner(index, candidates[0]);
          if (localOwner) return claimLocalPath(localOwner, candidates[0]);
          var here = sessionWorkspaceOf(index, sessionCwd);
          var preferredHost = here && here.hostId ? String(here.hostId) : '';
          var found = null;
          for (var cursor = 0; cursor < candidates.length && !found; cursor += 1) {
            var owner = ownerOfPath(index, candidates[cursor], preferredHost);
            if (owner) found = { owner: owner, absolute: candidates[cursor] };
          }
          if (!found) {
            // Not inside any workspace root: the link may still name a file on
            // the same host, which the workspace tree can never show.
            var outside = candidates[0];
            if (!outsideOpenable(outside)) return false;
            var sessionId = currentSessionId();
            var cwd = String(sessionCwd || '') || sessionCwdOf(sessionId);
            if (cwd === '') return false;
            return scanReferenceScope(cwd, '').then(function (scoped) {
              if (!scoped || !scoped.root) return false;
              // Remember it here too: a native duplicate that shows up later must
              // be closed rather than turned into a second copy of this tab.
              var outsideKey = sessionId + '|' + outside;
              if (outsideSeen.size > 200) outsideSeen.clear();
              outsideSeen.add(outsideKey);
              return openOutside(scoped, outside);
            }, function () { return false; });
          }
          var record = found.owner.record;
          var absolute = found.absolute;
          // A trailing separator or a file extension settles the kind without
          // a round trip; only an extension-less name has to be asked.
          var looksDir = /\/$/.test(absolute);
          var looksFile = !looksDir && /\.[^./]+$/.test(absolute);
          var open = function (dir) {
            return openTreeTabAt(ctx, {
              kind: found.owner.kind, id: record.id, side: 'remote',
              relative: absolute, dir: dir,
            }, claimScope(found.owner)) === true;
          };
          if (looksFile) return open(false);
          if (looksDir) return open(true);
          var stat = found.owner.kind === 'linked'
            ? apiCall('fs.stat', { linkedId: record.id, path: absolute })
            : apiCall('fs.stat', { remoteId: record.id, path: absolute });
          return stat.then(function (result) {
            var type = result && result.type ? String(result.type) : '';
            return open(type === 'dir' || type === 'directory');
          }, function () { return false; });
        });
      }

      function installOpenTabClaim() {
        if (typeof sidebar.openTab !== 'function' || sidebar.__lwClaimed === true) return false;
        var original = sidebar.openTab;
        try {
          Object.defineProperty(sidebar, '__lwClaimed', { value: true, enumerable: false });
        } catch (error) { sidebar.__lwClaimed = true; }
        sidebar.openTab = function (seed, scope) {
          // Only "show me this file" goes through the claim; every other kind —
          // including the tabs this plugin opens itself — keeps the old path.
          if (!seed || seed.type !== 'editor' || typeof seed.path !== 'string') {
            return original.apply(sidebar, arguments);
          }
          var normalized = String(seed.path).replace(/\\/g, '/');
          // Only a path that could name one of our roots: "/data/x.md" or
          // "D:/data/x.md". A relative or UNC path stays native.
          var rooted = normalized.charAt(0) === '/' || /^[A-Za-z]:\//.test(normalized);
          if (!rooted) {
            // A bare "artifacts_local/x.py" names a file inside the workspace: the
            // native viewer cannot resolve it, so try our roots first.
            if (normalized.indexOf('/') < 0) return original.apply(sidebar, arguments);
            var relativeCwd = scope && typeof scope.cwd === 'string' ? scope.cwd : '';
            claimRelative(normalized, relativeCwd).then(function (claimed) {
              if (!claimed) original.call(sidebar, seed, scope);
            }, function () { original.call(sidebar, seed, scope); });
            return undefined;
          }
          var seedCwd = scope && typeof scope.cwd === 'string' ? scope.cwd : '';
          takeSeed(normalized, seedCwd).then(function (claimed) {
            if (!claimed) original.call(sidebar, seed, scope);
          }, function () { original.call(sidebar, seed, scope); });
          return undefined;
        };
        // References open through openFile, not openTab; the same remote
        // path has to land in the tree there as well.
        var openFileOriginal = sidebar.openFile;
        if (typeof openFileOriginal === 'function') {
          sidebar.openFile = function (scope, path, title, options) {
            var args = arguments;
            var normalizedFile = typeof path === 'string' ? path.split(String.fromCharCode(92)).join('/') : '';
            var rooted = normalizedFile !== '' && (normalizedFile.charAt(0) === '/' || /^[A-Za-z]:\//.test(normalizedFile));
            if (!rooted) {
              if (normalizedFile === '' || normalizedFile.indexOf('/') < 0) return openFileOriginal.apply(sidebar, args);
              var relativeFileCwd = scope && typeof scope.cwd === 'string' ? scope.cwd : '';
              claimRelative(normalizedFile, relativeFileCwd).then(function (claimed) {
                if (!claimed) openFileOriginal.apply(sidebar, args);
              }, function () { openFileOriginal.apply(sidebar, args); });
              return undefined;
            }
            var fileCwd = scope && typeof scope.cwd === 'string' ? scope.cwd : '';
            takeSeed(normalizedFile, fileCwd).then(function (claimed) {
              if (!claimed) openFileOriginal.apply(sidebar, args);
            }, function () { openFileOriginal.apply(sidebar, args); });
            return undefined;
          };
        }
        return true;
      }

      function handOver(tab) {
        var normalized = String(tab && tab.path ? tab.path : '').replace(/\\/g, '/');
        var match = PLACEHOLDER_PATH.exec(normalized);
        if (!match) { takeRemotePath(tab, normalized); return; }
        var relative = String(match[2] || '').replace(/^\/+/, '');
        // Directories and extension-less names are not ours to render.
        if (relative === '' || /\/$/.test(relative) || !/\.[^./]+$/.test(relative)) return;
        var key = String(tab.sessionId || '') + '|' + String(tab.id || '');
        if (handled.has(key)) return;
        // Tab ids are recycled, so the set only has to outlive the pass that
        // closed the page — keeping it bounded is enough.
        if (handled.size > 200) handled.clear();
        handled.add(key);
        var scope = { sessionId: tab.sessionId };
        if (tab.cwd) scope.cwd = tab.cwd;
        remoteWorkspaces(false).then(function (list) {
          var owner = placeholderOwnerOf(list, normalized);
          if (owner) return openOnRemote(owner, relative, scope, tab);
          return remoteWorkspaces(true).then(function (fresh) {
            var again = placeholderOwnerOf(fresh, normalized);
            if (again) openOnRemote(again, relative, scope, tab);
          });
        });
      }

      function scan() {
        if (scanning) return;
        // F1: a hidden window cannot be looking at a file, so do not poll for
        // nothing — the visibility handler below catches up on return.
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        scanning = true;
        try {
          var tabs = sidebar.nativePathTabs() || [];
          for (var remember = 0; remember < tabs.length; remember += 1) {
            var remembered = tabs[remember];
            if (remembered && remembered.sessionId && remembered.cwd) {
              sessionCwds.set(String(remembered.sessionId), String(remembered.cwd));
            }
          }
          if (ownedNativeTabs.size > 0) {
            var live = new Set();
            for (var cursor = 0; cursor < tabs.length; cursor += 1) {
              live.add(String(tabs[cursor].sessionId || '') + '|' + String(tabs[cursor].id || ''));
            }
            ownedNativeTabs.forEach(function (item) { if (!live.has(item)) ownedNativeTabs.delete(item); });
          }
          for (var index = 0; index < tabs.length; index += 1) handOver(tabs[index]);
        } catch (error) {
          /* a sidebar without path tabs simply never hands over */
        } finally {
          scanning = false;
        }
      }

      // Claiming has to be installed before the first chat link is clicked; the
      // scan below stays as the safety net for a sidebar that owns a different
      // object than the one we patched.
      installOpenTabClaim();
      scan();
      // Native right-column tabs live in the sidebar's own adapter and never
      // reach the shared store, so `subscribeState` stays silent when one opens
      // — the interval is what actually catches them. It only runs the prefix
      // test, so a tick costs nothing when nothing is open.
      // Warm the index now: the first click should not wait for two host
      // calls, and linked.list can take seconds over SSH.
      workspaceIndex();

      return ctx.effect(function () {
        var stop = sidebar.subscribeState(scan);
        var timer = setInterval(scan, 800);
        // A hand-over skipped while the window was hidden has to happen as soon
        // as it is back, otherwise the click looks like it did nothing.
        function onVisibility() {
          if (typeof document !== 'undefined' && document.visibilityState === 'visible') scan();
        }
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
        return function () {
          try { stop(); } catch (error) { /* already disposed */ }
          clearInterval(timer);
          if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
        };
      }, 'dsh-linked-workspace: placeholder hand-over');
    }

    // ── apply ──────────────────────────────────────────────────────────────

    // `sessions` is a core client service (the sidebar shell injects it too):
    // the directory entries need the focused session's cwd/workspaceId to
    // decide whether they belong in the "+" menu.
    var inject = ['slots', 'locale', 'sessions', 'inputTriggers'];

    function apply(ctx) {
      ctx.effect(installStyles, 'dsh-linked-workspace: styles');
      installReferenceTriggers(ctx);
      installPlaceholderHandover(ctx);
      ctx.effect(function () {
        var lastDark = null;
        var sync = function () {
          try {
            var service = ctx.get('theme');
            if (!service || typeof service.getTheme !== 'function') return;
            var snapshot = service.getTheme();
            var dark = Boolean(snapshot && snapshot.active && snapshot.active.colorScheme === 'dark');
            if (lastDark === dark) return;
            lastDark = dark;
            runtimeSettings.apply({ appThemeDark: dark });
          } catch (error) { /* theme service unavailable */ }
        };
        sync();
        // The theme contract asks for event-driven sync ("continuous sync only
        // through the theme/change event"); a 1.5 s poll was only a stand-in.
        var off = null;
        if (typeof ctx.on === 'function') {
          try { off = ctx.on('theme/change', function () { sync(); }); } catch (error) { off = null; }
        }
        if (!off) {
          var timer = setInterval(sync, 1500);
          if (timer && typeof timer.unref === 'function') timer.unref();
          return function () { clearInterval(timer); };
        }
        return function () {
          if (typeof off !== 'function') return;
          try { off(); } catch (error) { /* already disposed */ }
        };
      }, 'dsh-linked-workspace: app theme sync');
      ctx.effect(function () {
        if (syncDirectoryTabsRef) syncDirectoryTabsRef();
        else refreshDirectoryAvailability().catch(function () { /* ignore */ });
        var timer = setInterval(function () {
          if (syncDirectoryTabsRef) syncDirectoryTabsRef();
          else refreshDirectoryAvailability().catch(function () { /* ignore */ });
        }, 5000);
        if (timer && typeof timer.unref === 'function') timer.unref();
        return function () { clearInterval(timer); };
      }, 'dsh-linked-workspace: running icon poll');
      ctx.effect(function () {
        return function () {
          var tag = document.querySelector('style[data-plugin-css="dsh-linked-workspace/workspace-icons"]');
          if (tag) tag.remove();
        };
      }, 'dsh-linked-workspace: workspace row icons');

      // The settings list draws a default glyph unless a plugin claims the icon
      // seat; the id has to match the section id above.
      try {
        ctx.slots.inject('settings.section.icon', function () {
          return ctx.slots.register({
            name: 'settings.section.icon',
            id: 'linked-workspaces',
            order: 52,
            label: function () { return makeT(readLocale(ctx))('settingsNav'); },
          }, function (props) {
            return IconSettingsNav(props && props.size ? props.size : 16);
          });
        });
      } catch (error) {
        console.error('[dsh-linked-workspace] settings icon registration failed', error && error.message ? error.message : error);
      }

      // First-run welcome card: shell.overlay is the frame-wide floating layer,
      // so the card lands above every column without touching any panel.
      try {
        ctx.slots.inject('shell.overlay', function () {
          return ctx.slots.register({
            name: 'shell.overlay',
            id: 'linked-workspace-welcome',
            order: 80,
            label: function () { return makeT(readLocale(ctx))('welcomeTitle'); },
          }, function (props) {
            return h(WelcomeCard, Object.assign({}, props, { ctx: ctx }));
          });
        });
      } catch (error) {
        console.error('[dsh-linked-workspace] welcome card registration failed', error && error.message ? error.message : error);
      }

      try {
        ctx.slots.inject('shell.overlay', function () {
          return ctx.slots.register({
            name: 'shell.overlay',
            id: 'linked-workspace-toast',
            order: 81,
            label: function () { return makeT(readLocale(ctx))('tabsFull'); },
          }, function (props) {
            return h(ToastHost, Object.assign({}, props, { ctx: ctx }));
          });
        });
      } catch (error) {
        console.error('[dsh-linked-workspace] toast registration failed', error && error.message ? error.message : error);
      }

      try {
        ctx.slots.inject('settings.section', function () {
          return ctx.slots.register({
            name: 'settings.section',
            id: 'linked-workspaces',
            order: 52,
            label: function () { return makeT(readLocale(ctx))('settingsNav'); },
          }, function (props) {
            return h(ConnectionsPage, Object.assign({}, props, { ctx: ctx }));
          });
        });
      } catch (error) {
        console.error('[dsh-linked-workspace] settings section registration failed', error && error.message ? error.message : error);
      }

      // The sidebar's "+" opens the directory-flow hole; shadowing the shipped
      // browser (lowest priority wins) lets that one button offer BOTH a plain
      // local folder and a local ⇄ remote linked workspace.
      FLOW_SLOTS.forEach(function (slotName) {
        try {
          ctx.slots.inject(slotName, function () {
            return ctx.slots.register({
              name: slotName,
              priority: -2,
            }, function (props) {
              var locale = useLocale(ctx);
              var t = useMemo(function () { return makeT(locale); }, [locale]);
              return h(WorkspaceDirectoryFlow, Object.assign({}, props, { ctx: ctx, t: t, locale: locale }));
            });
          });
        } catch (error) {
          console.error('[dsh-linked-workspace] directory flow registration failed for ' + slotName, error && error.message ? error.message : error);
        }
      });

      var sidebarRegistered = false;
      var tabDisposers = [];
      var tabPollTimer = null;

      function registerSidebarTabs() {
        if (sidebarRegistered) return;
        var sidebar = sidebarService(ctx);
        if (!sidebar || typeof sidebar.registerTab !== 'function') return;
        sidebarRegistered = true;
        if (tabPollTimer !== null) {
          clearInterval(tabPollTimer);
          tabPollTimer = null;
        }
        var syncDirectoryTabsInFlight = false;

        // The "+" menu filters on `descriptor.hidden` and only maps `available`
        // to a disabled flag, so a per-session entry has to be hidden rather
        // than marked unavailable. These two helpers resolve the session on
        // screen right when the menu asks, which keeps the entries in sync with
        // the workspace kind without unregistering anything (an unregistered
        // kind would orphan its open pages and break "Open directory tree").
        var activeScopeCache = { cwd: '', workspaceId: '' };

        function readActiveScope() {
          var info = { cwd: '', workspaceId: '' };
          try {
            var snapshot = typeof sidebar.getSnapshot === 'function' ? sidebar.getSnapshot() : null;
            var sessionId = snapshot && snapshot.sessionId;
            if (!sessionId) return info;
            var sessions = ctx.sessions || (ctx.get && ctx.get('sessions'));
            var list = sessions && sessions.list ? sessions.list : sessions;
            var sessionState = list && typeof list.getSnapshot === 'function' ? list.getSnapshot() : null;
            var record = sessionState && sessionState.byId ? sessionState.byId[sessionId] : null;
            if (record) {
              info.cwd = record.cwd || '';
              info.workspaceId = record.workspaceId || '';
            }
          } catch (error) { /* fall back to an empty scope */ }
          return info;
        }

        function activeScope() {
          activeScopeCache = readActiveScope();
          return activeScopeCache;
        }

        function linkedTabHidden() {
          var scope = activeScope();
          return !(isLinkedScope(scope) || isLinkedWorkspaceId(scope.workspaceId));
        }

        function remoteTabHidden() {
          var scope = activeScope();
          return !(isRemoteScope(scope) || isRemoteWorkspaceId(scope.workspaceId));
        }

        // `hidden` is read whenever the sidebar builds its "+" entries, so the
        // answer is always fresh — but the sidebar only rebuilds those entries
        // when something notifies it. Re-registering the same two descriptors
        // notifies without touching the stored tabs, so open pages survive.
        var visibilitySignature = '';

        // '' means "the session store has not caught up yet" — a poll can hand us
        // a snapshot without the session on screen for a moment, and tearing the
        // entries down then would close the pages open inside them.
        function currentVisibilitySignature() {
          var scope = readActiveScope();
          if (!scope.cwd && !scope.workspaceId) return '';
          activeScopeCache = scope;
          return (linkedTabHidden() ? '0' : '1') + (remoteTabHidden() ? '0' : '1');
        }

        // Re-registering is what makes the sidebar rebuild its "+" entries, and it
        // is only safe while the answer is stable: a page keeps its open files and
        // its scroll position as long as the descriptor stays put, so a short quiet
        // period is required before the descriptors are swapped.
        var visibilityTimer = null;

        function applyVisibilitySignature(next) {
          visibilitySignature = next;
          if (linkedTabDisposer === null && remoteTabDisposer === null) return;
          disposeLinkedTab();
          disposeRemoteTab();
          installLinkedTab(false);
          installRemoteTab(false);
        }

        function syncTabVisibility() {
          var next = currentVisibilitySignature();
          if (next === '') return;
          if (next === visibilitySignature) {
            if (visibilityTimer !== null) {
              clearTimeout(visibilityTimer);
              visibilityTimer = null;
            }
            return;
          }
          if (visibilityTimer !== null) clearTimeout(visibilityTimer);
          visibilityTimer = setTimeout(function () {
            visibilityTimer = null;
            var settled = currentVisibilitySignature();
            if (settled === '' || settled === visibilitySignature) return;
            applyVisibilitySignature(settled);
          }, 900);
        }

        function watchSessionScope() {
          visibilitySignature = currentVisibilitySignature();
          try {
            var sessions = ctx.sessions || (ctx.get && ctx.get('sessions'));
            var list = sessions && (sessions.list || sessions);
            if (!list || typeof list.subscribe !== 'function') return;
            var unsubscribe = list.subscribe(function () { syncTabVisibility(); });
            if (typeof unsubscribe === 'function') tabDisposers.push(unsubscribe);
          } catch (error) { /* without a store the entries simply stay as they are */ }
        }

        function installLinkedTab(track) {
          if (linkedTabDisposer !== null) return;
          linkedTabDisposer = sidebar.registerTab({
            id: TREE_TAB_TYPE,
            title: function () { return makeT(readLocale(ctx))('tabTitle'); },
            description: function () { return makeT(readLocale(ctx))('tabDesc'); },
            icon: function (size) { return IconLinkedWorkspace(size); },
            order: 62,
            single: true,
            get hidden() { return linkedTabHidden(); },
            available: function () { return true; },
            component: function (props) {
              var currentLocale = useLocale(ctx);
              var t = useMemo(function () { return makeT(currentLocale); }, [currentLocale]);
              return h(TabBoundary, { t: t },
          h(RemoteDirectoryTab, Object.assign({}, props, { ctx: ctx, t: t, locale: currentLocale, variant: 'linked' })));
            },
          });
          if (track !== false) tabDisposers.push(function () { disposeLinkedTab(); });
        }

        function disposeLinkedTab() {
          if (linkedTabDisposer === null) return;
          try { linkedTabDisposer(); } catch (error) { /* ignore */ }
          linkedTabDisposer = null;
        }

        function installRemoteTab(track) {
          if (remoteTabDisposer !== null) return;
          remoteTabDisposer = sidebar.registerTab({
            id: REMOTE_TREE_TAB_TYPE,
            title: function () { return makeT(readLocale(ctx))('remoteTabTitle'); },
            description: function () { return makeT(readLocale(ctx))('remoteTabDesc'); },
            icon: function (size) { return IconRemoteWorkspace(size); },
            order: 61,
            single: true,
            get hidden() { return remoteTabHidden(); },
            available: function () { return true; },
            component: function (props) {
              var currentLocale = useLocale(ctx);
              var t = useMemo(function () { return makeT(currentLocale); }, [currentLocale]);
              return h(TabBoundary, { t: t },
          h(RemoteDirectoryTab, Object.assign({}, props, { ctx: ctx, t: t, locale: currentLocale, variant: 'remote' })));
            },
          });
          if (track !== false) tabDisposers.push(function () { disposeRemoteTab(); });
        }

        function disposeRemoteTab() {
          if (remoteTabDisposer === null) return;
          try { remoteTabDisposer(); } catch (error) { /* ignore */ }
          remoteTabDisposer = null;
        }

        function installSettingsTab(track) {
          if (settingsTabDisposer !== null) return;
          settingsTabDisposer = sidebar.registerTab({
            id: SETTINGS_TAB_TYPE,
            title: function () { return makeT(readLocale(ctx))('settingsTabTitle'); },
            description: function () { return makeT(readLocale(ctx))('settingsTabDesc'); },
            icon: function (size) { return IconSettingsNav(size); },
            order: 60,
            single: true,
            available: function () { return true; },
            component: function (props) {
              return h(PluginSettingsTab, Object.assign({}, props, { ctx: ctx }));
            },
          });
          if (track !== false) tabDisposers.push(function () { disposeSettingsTab(); });
        }

        function disposeSettingsTab() {
          if (settingsTabDisposer === null) return;
          try { settingsTabDisposer(); } catch (error) { /* ignore */ }
          settingsTabDisposer = null;
        }

        // Both page kinds stay registered for the whole session: `available`
        // only greys out the "+" entry for a mismatched session, while
        // `openTab` refuses a kind it has never seen. Registering lazily per
        // session meant "open the tree" from the settings page silently did
        // nothing whenever the workspace was not the one on screen.
        function syncDirectoryTabs() {
          if (syncDirectoryTabsInFlight) return;
          syncDirectoryTabsInFlight = true;
          refreshDirectoryAvailability().catch(function () { /* ignore */ }).then(function () {
            syncDirectoryTabsInFlight = false;
          });
        }

        syncDirectoryTabsRef = syncDirectoryTabs;
        refreshTabVisibilityRef = syncTabVisibility;
        installLinkedTab();
        installRemoteTab();
        installSettingsTab();
        watchSessionScope();
        var initialSignature = currentVisibilitySignature();
        if (initialSignature !== '') applyVisibilitySignature(initialSignature);
        tabDisposers.push(function () {
          if (visibilityTimer !== null) {
            clearTimeout(visibilityTimer);
            visibilityTimer = null;
          }
        });
        try {
          tabDisposers.push(sidebar.subscribeState(function () { syncDirectoryTabs(); }));
        } catch (error) { /* state subscription is optional */ }
        syncDirectoryTabs();
        try {
          tabDisposers.push(sidebar.registerTab({
            id: FILE_TAB_TYPE,
            title: function () { return makeT(readLocale(ctx))('fileTabTitle'); },
            hidden: true,
            order: 63,
            dedupeKey: function (tab) { return tab.id; },
            component: function (props) {
              var currentLocale = useLocale(ctx);
              var t = useMemo(function () { return makeT(currentLocale); }, [currentLocale]);
              return h(RemoteFileTab, Object.assign({}, props, { ctx: ctx, t: t, locale: currentLocale }));
            },
          }));
        } catch (error) {
          console.error('[dsh-linked-workspace] file tab registration failed', error && error.message ? error.message : error);
        }

        // One hidden page kind per file slot: the native sidebar dedupes page
        // tabs by kind, so distinct kinds are what keep several files open at once.
        for (let slot = 1; slot <= FILE_SLOT_COUNT; slot += 1) {
          const slotKind = FILE_SLOT_PREFIX + slot;
          try {
            tabDisposers.push(sidebar.registerTab({
              id: slotKind,
              title: function () { return makeT(readLocale(ctx))('fileTabTitle'); },
              hidden: true,
              order: 63 + slot,
              dedupeKey: function (tab) { return tab.id; },
              onClose: function (tab) { releaseRemoteFileSlot(tab && tab.type ? tab.type : slotKind); },
              component: function (props) {
                var currentLocale = useLocale(ctx);
                var t = useMemo(function () { return makeT(currentLocale); }, [currentLocale]);
                return h(RemoteFileTab, Object.assign({}, props, { ctx: ctx, t: t, locale: currentLocale }));
              },
            }));
          } catch (error) {
            console.error('[dsh-linked-workspace] file slot registration failed', error && error.message ? error.message : error);
          }
        }

        // Tabs persisted before the 0.3.0 rename still carry the old file type
        // id; register a hidden alias so a reloaded page restores it instead of
        // showing "no available view" for the legacy tab. The legacy tree kind
        // ("dsh-remote-workspace") is now the real remote-workspace tab.
        try {
          tabDisposers.push(sidebar.registerTab({
            id: 'dsh-remote-workspace:file',
            title: function () { return makeT(readLocale(ctx))('fileTabTitle'); },
            hidden: true,
            order: 64,
            dedupeKey: function (tab) { return tab.id; },
            component: function (props) {
              var currentLocale = useLocale(ctx);
              var t = useMemo(function () { return makeT(currentLocale); }, [currentLocale]);
              return h(RemoteFileTab, Object.assign({}, props, { ctx: ctx, t: t, locale: currentLocale }));
            },
          }));
        } catch (error) {
          console.error('[dsh-linked-workspace] legacy tab alias registration failed', error && error.message ? error.message : error);
        }
      }

      ctx.effect(function () {
        registerSidebarTabs();
        if (!sidebarRegistered) {
          tabPollTimer = setInterval(registerSidebarTabs, 400);
          if (tabPollTimer && typeof tabPollTimer.unref === 'function') tabPollTimer.unref();
        }
        return function () {
          if (tabPollTimer !== null) {
            clearInterval(tabPollTimer);
            tabPollTimer = null;
          }
          for (var index = 0; index < tabDisposers.length; index += 1) {
            try {
              tabDisposers[index]();
            } catch (error) {
              /* ignore */
            }
          }
          tabDisposers = [];
        };
      }, 'dsh-linked-workspace: sidebar tabs');

      if (!sidebarRegistered) {
        console.warn('[dsh-linked-workspace] dsh-better-sidebar is not available yet; waiting for it in the background');
      }
    }

    module.exports = { inject: inject, apply: apply };
    return module.exports;
  },
});
