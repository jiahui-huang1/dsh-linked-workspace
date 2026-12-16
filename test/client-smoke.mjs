/**
 * Client bundle smoke test — loads lib/client.js in Node with a minimal fake
 * browser/module-loader environment and runs `apply()` against a fake Cordis
 * client context. It proves the bundle parses, its factory executes, the
 * settings section, the two directory-flow occupants and the two sidebar tabs
 * register with the expected ids.
 *
 *   node test/client-smoke.mjs
 */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const registered = { settings: [], icons: [], overlays: [], menus: [], flows: [], tabs: [] }
let captured = null
let effectCount = 0
// Cordis disposes every effect it created when the plugin unloads; the fake
// context has to do the same, otherwise a plugin that polls with a timer keeps
// the test process alive forever.
const disposers = []

function disposeAll() {
  while (disposers.length > 0) {
    const disposer = disposers.pop()
    try {
      disposer()
    } catch (error) {
      /* a disposer that throws is not this test's business */
    }
  }
}

globalThis.window = {
  __ModuleLoader__: {
    load(entry) {
      captured = entry
    },
  },
}

function ReactStub() {}
ReactStub.createElement = function createElement(type, props) {
  return { type, props }
}
ReactStub.Fragment = 'Fragment'
ReactStub.useState = (initial) => [typeof initial === 'function' ? initial() : initial, () => {}]
ReactStub.useEffect = () => {}
ReactStub.useRef = () => ({ current: null })
ReactStub.useCallback = (callback) => callback
ReactStub.useMemo = (factory) => factory()

const moduleTable = { react: ReactStub }

const localeService = {
  getSnapshot: () => ({ active: 'zh-CN' }),
  subscribe: () => () => {},
}

const sidebarService = {
  registerTab(descriptor) {
    registered.tabs.push(descriptor)
    return () => {}
  },
}

const ctx = {
  effect(callback) {
    effectCount += 1
    const disposer = callback()
    if (typeof disposer === 'function') disposers.push(disposer)
    return typeof disposer === 'function' ? disposer : () => {}
  },
  get(name) {
    if (name === 'locale') return localeService
    if (name === 'betterSidebar') return sidebarService
    return undefined
  },
  slots: {
    inject(owner, callback) {
      assert.ok(typeof owner === 'string' && owner.length > 0)
      callback()
    },
    register(options, component) {
      const entry = { options, component }
      if (options.name === 'settings.section') registered.settings.push(entry)
      else if (options.name === 'settings.section.icon') registered.icons.push(entry)
      else if (options.name === 'shell.overlay') registered.overlays.push(entry)
      else if (options.name === 'contextMenu.content') registered.menus.push(entry)
      else registered.flows.push(entry)
      return () => {}
    },
  },
}

await import('../lib/client.js')

const bundleSource = await readFile(new URL('../lib/client.js', import.meta.url), 'utf8')
assert.match(bundleSource, /terminal\.open/, 'terminal API call is part of the client bundle')
assert.match(bundleSource, /requestCloseInternalFile/, 'dirty-close prompt is part of the client bundle')
assert.match(bundleSource, /autoSave/, 'auto-save setting is part of the client bundle')
assert.match(bundleSource, /media\.read/, 'image preview API is part of the client bundle')
assert.match(bundleSource, /fs\.move/, 'remote move API is part of the client bundle')
assert.match(bundleSource, /local\.move/, 'local move API is part of the client bundle')
assert.match(bundleSource, /rw-csv-table/, 'CSV table preview is part of the client bundle')
assert.match(bundleSource, /ImagePreview/, 'image preview component is part of the client bundle')
assert.match(bundleSource, /HtmlPreview/, 'HTML preview component is part of the client bundle')
assert.match(bundleSource, /rw-image-canvas/, 'image zoom canvas is part of the client bundle')
assert.match(bundleSource, /htmlSandboxed/, 'HTML preview safety note is part of the client bundle')
assert.match(bundleSource, /sandbox: 'allow-scripts'/, 'HTML preview runs page scripts inside an opaque-origin sandbox')
assert.match(bundleSource, /PREVIEW_MAX_BYTES/, 'HTML preview asks the Host for the larger read cap')
assert.match(bundleSource, /newEntryMenuItems/, 'direct new-entry menu actions are part of the client bundle')
assert.match(bundleSource, /createOnly: true/, 'remote new files are created without overwriting existing targets')
assert.doesNotMatch(bundleSource, /readOnly:\s*remoteOnly/, 'the editor is never gated by the remote-only tree')
assert.match(bundleSource, /transferNeedsLinked/, 'the disabled transfer button explains the linked-workspace requirement')
assert.match(bundleSource, /hosts\.reconnect/, 'the workspace cards can force a fresh connection')
assert.match(bundleSource, /ExecSettingsGroup/, 'remote command execution has its own settings block')
assert.match(bundleSource, /execHostsTitle/, 'the exec block lists the host allow-list')
assert.match(bundleSource, /execWorkspacesTitle/, 'the exec block lists the workspace allow-list')
assert.match(bundleSource, /linked\.lastArtifact/, 'the panel button asks the host for the last presented file')
assert.match(bundleSource, /locateArtifact/, 'the locate button has its own copy')
assert.match(bundleSource, /revealPath/, 'the tree tab accepts a reveal target from the tab meta')
assert.match(bundleSource, /revealSide/, 'the default reveal side is a stored preference')
assert.match(bundleSource, /ownedNativeTabs/, 'the hand-over remembers which native tabs are its own')
assert.match(bundleSource, /takeRemotePath/, 'a chat link to a remote path is handed over to the workspace')
assert.match(bundleSource, /revealKind/, 'the tree tab can reveal a folder instead of opening a file')
assert.match(bundleSource, /revealPlan\(\{/, 'a file reveal expands the parent folder instead of the file itself')
assert.match(bundleSource, /parentDirOf/, 'the parent folder is computed in a tested part')
assert.match(bundleSource, /__lwClaimed/, 'the sidebar editor tab is claimed before it opens, not moved afterwards')
assert.match(bundleSource, /focusSigRef/, 'the workspace dialog focuses once per tab instead of on every keystroke')
assert.match(bundleSource, /buildTabMenuItems/, 'a file tab carries its bulk-close actions in a right-click menu')
assert.match(bundleSource, /handleTabKeys/, 'file tabs can be focused and switched from the keyboard')
assert.match(bundleSource, /role: 'tablist'/, 'the file tab strip is a tablist')
assert.match(bundleSource, /aria-selected/, 'the selected file tab is announced')
assert.match(bundleSource, /rw-file-tabs-more/, 'a tab overflow menu lists every open file')
assert.match(bundleSource, /searchFilterLabel/, 'content results can be filtered by side')
assert.match(bundleSource, /searchFileHits/, 'content results group hits per file')
assert.match(bundleSource, /late sidebar hand-over/, 'the claim is retried when dsh-better-sidebar registers late')
assert.match(bundleSource, /openFileOriginal/, 'references that open through openFile are claimed too')
assert.match(bundleSource, /outsideLoadMore/, 'the outside view can page past the first window')
assert.match(bundleSource, /sessionWorkspaceOf/, 'a chat link prefers the root on the session own host')
assert.match(bundleSource, /slotFull/, 'a full slot table is reported instead of showing the wrong file')
assert.match(bundleSource, /fs\.downloadOutside/, 'an outside file can be downloaded, not only read')
assert.match(bundleSource, /media\.readOutside/, 'an outside image is previewed instead of labelled binary')
assert.match(bundleSource, /includeOutside/, 'the content search can reach the extra roots')
// A remote path is absolute; encoding it as relative made the Host prepend the
// workspace root a second time ("<root>/shared_data_ssd1/...").
assert.match(bundleSource, /\? 'abs' : 'remote'/, 'an absolute remote path is marked absolute in the byte route')
// A chat link to a local file of a linked workspace used to fall through to the
// native viewer, which reported "文件不存在" for the drive path.
assert.match(bundleSource, /linkedLocalOwner/, 'a local path is matched against the workspaces\' local directories')
assert.match(bundleSource, /claimLocalPath/, 'a local file is claimed into the directory tab')
assert.match(bundleSource, /claimRelative/, 'a workspace-relative link is resolved before the native viewer')
assert.match(bundleSource, /tabsFull/, 'a full slot table explains itself')
assert.match(bundleSource, /rw-csv-wrap/, 'the table preview exists')
assert.match(bundleSource, /csvWindow/, 'a big sheet renders only the visible window')
assert.match(bundleSource, /rw-toc/, 'the markdown outline exists')
assert.match(bundleSource, /scrollIntoView/, 'an outline entry jumps to its heading')
// The bundle also runs in the browser, where Node globals do not exist: a stray
// Buffer reference once threw "Buffer is not defined" and took a tab down.
assert.doesNotMatch(bundleSource, /\bBuffer\b/, 'the browser bundle never touches the Node Buffer global')
assert.match(bundleSource, /byteLengthOf/, 'byte counts go through the browser-safe helper')
assert.match(bundleSource, /tabCrashed/, 'a render error is caught inside the tab, not by the sidebar')
assert.match(bundleSource, /rw-tab-crash/, 'the crash view has its own container')
// makeT fills {{name}}; single braces render literally (the page counter did).
assert.match(bundleSource, /\{\{page\}\}/, 'the page counter uses the interpolation makeT understands')
assert.match(bundleSource, /media\.read/, 'an image falls back to the JSON read when the byte route fails')
assert.doesNotMatch(bundleSource, /docPdfTitle/, 'the PDF metadata row is gone')
assert.match(bundleSource, /function ToastHost/, 'a full table also speaks from the conversation, not only the panel')
assert.match(bundleSource, /local\.reveal/, 'a finished download can open its folder')
assert.match(bundleSource, /outsideDownloading/, 'a download shows it is running and cannot be started twice')
assert.match(bundleSource, /replaceDocAll/, 'the markdown editor can replace every match, not only find')
assert.match(bundleSource, /docs\.officePage/, 'Word, Excel and PowerPoint render through the office pipeline')
assert.match(bundleSource, /rw-html-source/, 'an HTML page can be edited, not only previewed')
assert.match(bundleSource, /function rawFileUrl/, 'documents and images are served by the read-only byte route')
assert.match(bundleSource, /rw-doc-frame/, 'PDF and Office open in the browser viewer, not as page images')
assert.match(bundleSource, /docs\.officePdf/, 'the office PDF is requested once and framed')
assert.match(bundleSource, /orderTreeEntries/, 'the tree sorts by name or modification time on the client')
assert.match(bundleSource, /rowIsBrokenLink/, 'a link whose target is gone is labelled instead of dropped')
assert.match(bundleSource, /ctxPruneBroken/, 'a folder can delete every broken link below it')
assert.match(bundleSource, /queueRetryAll/, 'the transfer queue retries every failed item at once')
assert.match(bundleSource, /kind: 'downloadTo'/, 'a download can be saved into a folder the user picks')

// The two halves must agree, or a freshly restarted DSH greets the user with
// the "the plugin host is still running older code" banner even though nothing
// is stale. `API_REVISION` lives in lib/index.js, `HOST_API_REVISION` in the
// client source, and the second one is baked into the bundle.
const hostSource = await readFile(new URL('../lib/index.js', import.meta.url), 'utf8')
const clientRevision = Number((bundleSource.match(/var HOST_API_REVISION = (\d+)/) || [])[1])
const hostRevision = Number((hostSource.match(/const API_REVISION = (\d+)/) || [])[1])
const sourceRevision = Number(
  ((await readFile(new URL('../src/client.js', import.meta.url), 'utf8')).match(/var HOST_API_REVISION = (\d+)/) || [])[1],
)
assert.ok(Number.isInteger(clientRevision), 'the bundle declares the Host API revision it needs')
assert.equal(clientRevision, sourceRevision, 'the built bundle matches the client source')
assert.equal(hostRevision, clientRevision, 'API_REVISION in lib/index.js must match HOST_API_REVISION in the client')

assert.ok(captured, 'the bundle registered itself with the module loader')
assert.equal(captured.id, 'dsh-linked-workspace')
assert.equal(typeof captured.factory, 'function')

const mod = captured.factory((name) => {
  assert.ok(moduleTable[name], `unexpected require(${name})`)
  return moduleTable[name]
})

assert.deepEqual(mod.inject, ['slots', 'locale', 'sessions', 'inputTriggers'])
mod.apply(ctx)

assert.equal(registered.settings.length, 1, 'exactly one settings section registered')
const section = registered.settings[0]
assert.equal(section.options.name, 'settings.section')
assert.equal(section.options.id, 'linked-workspaces')
assert.equal(section.options.order, 52)
assert.equal(typeof section.options.label, 'function')
assert.equal(section.options.label(), '联动工作区', 'the nav label follows the zh locale')
assert.equal(typeof section.component, 'function')

assert.equal(registered.icons.length, 1, 'exactly one settings nav icon registered')
const navIcon = registered.icons[0]
assert.equal(navIcon.options.name, 'settings.section.icon')
assert.equal(navIcon.options.id, 'linked-workspaces', 'the icon claims the same id as the section')
assert.equal(navIcon.options.order, 52)
assert.equal(typeof navIcon.component, 'function')
const navIconNode = navIcon.component({ size: 16 })
assert.equal(navIconNode.type, 'svg')
assert.equal(navIconNode.props.viewBox, '0 0 1024 1024', 'the settings glyph keeps the 1024 grid')
assert.equal(navIconNode.props.width, 16, 'the host size is honoured')
assert.equal(navIconNode.props.height, 16)

assert.equal(registered.overlays.length, 2, 'both frame-wide overlays registered: the welcome card and the toast')
const welcome = registered.overlays.find((entry) => entry.options.id === 'linked-workspace-welcome')
const toast = registered.overlays.find((entry) => entry.options.id === 'linked-workspace-toast')
assert.ok(welcome && toast, 'the welcome card and the toast are the two overlays')
assert.equal(typeof toast.options.label, 'function')
assert.match(toast.options.label(), /文件标签位已满/, 'the toast label explains a full table')
assert.equal(typeof toast.component, 'function')
assert.equal(welcome.options.name, 'shell.overlay')
assert.equal(welcome.options.id, 'linked-workspace-welcome')
assert.equal(typeof welcome.options.label, 'function')
assert.equal(welcome.options.label(), '欢迎使用联动工作区插件', 'the overlay label follows the zh locale')
assert.equal(typeof welcome.component, 'function')

assert.equal(registered.menus.length, 0, 'the plugin no longer contributes file menu rows')

assert.equal(registered.flows.length, 2, 'the sidebar and hero directory flows registered')
const flowNames = registered.flows.map((entry) => entry.options.name).sort()
assert.deepEqual(flowNames, ['conversation.hero.workspace.directoryFlow', 'sidebar.workspaces.directoryFlow'])
for (const flow of registered.flows) {
  assert.equal(flow.options.priority, -2, 'the flow must shadow the shipped browser')
  assert.equal(typeof flow.component, 'function')
}

assert.equal(registered.tabs.length, 29, 'both tree tabs, the settings tab, the file tab, 24 file slots and the legacy file alias register eagerly')
const settingsTab = registered.tabs.find((tab) => tab.id === 'dsh-linked-workspace:settings')
assert.ok(settingsTab, 'the settings tab descriptor exists so the web build can reach the switches')
assert.equal(typeof settingsTab.available, 'function')
assert.equal(settingsTab.available({}, { cwd: 'C:/somewhere/else', workspaceId: 'ws-unrelated' }), true, 'settings stay reachable from any session')
assert.equal(settingsTab.hidden, undefined, 'the settings page is never hidden from the + menu')
const tree = registered.tabs.find((tab) => tab.id === 'dsh-linked-workspace')
assert.ok(tree, 'linked tree tab descriptor exists')
assert.equal(typeof tree.available, 'function')
assert.equal(tree.available({}, { cwd: 'C:/somewhere/else', workspaceId: 'ws-unrelated' }), true, 'the linked page is enabled whenever the "+" menu lists it')
const linkedHidden = Object.getOwnPropertyDescriptor(tree, 'hidden')
assert.equal(typeof linkedHidden.get, 'function', 'the linked page hides itself per session instead of being unregistered')
assert.equal(tree.hidden, true, 'the linked page is hidden outside linked workspaces')
const remoteTree = registered.tabs.find((tab) => tab.id === 'dsh-remote-workspace')
assert.ok(remoteTree, 'remote tree tab descriptor exists')
assert.equal(typeof remoteTree.available, 'function')
assert.equal(remoteTree.available({}, { cwd: 'C:/somewhere/else', workspaceId: 'ws-unrelated' }), true, 'the remote page is enabled whenever the "+" menu lists it')
const remoteHidden = Object.getOwnPropertyDescriptor(remoteTree, 'hidden')
assert.equal(typeof remoteHidden.get, 'function', 'the remote page hides itself per session instead of being unregistered')
assert.equal(remoteTree.hidden, true, 'the remote page is hidden outside remote workspaces')
const file = registered.tabs.find((tab) => tab.id === 'dsh-linked-workspace:file')
assert.ok(file, 'file tab descriptor exists')
assert.equal(file.hidden, true)
assert.equal(typeof file.dedupeKey, 'function')
assert.equal(file.dedupeKey({ id: 'rw-file:x' }), 'rw-file:x')
assert.ok(effectCount >= 2, 'resources were registered through ctx.effect')

disposeAll()

console.log('PASS — client bundle factory + registrations')
console.log('  settings section:', section.options.id, '/', section.options.label())
console.log('  directory flows:', flowNames.join(', '))
console.log('  sidebar tabs:', registered.tabs.map((tab) => tab.id).join(', '))

// ── optional companion ─────────────────────────────────────────────────────
// `dsh-better-sidebar` is optional: a deployment without it must still load the
// bundle, register the settings page and the directory flows, and simply skip
// the sidebar pages. `ctx.get` throws for an unknown service, which is exactly
// what the plugin sees when the companion is not installed.
const orphan = { settings: [], icons: [], overlays: [], menus: [], flows: [], tabs: [] }
const orphanCtx = {
  effect(callback) {
    const disposer = callback()
    if (typeof disposer === 'function') disposers.push(disposer)
    return typeof disposer === 'function' ? disposer : () => {}
  },
  get(name) {
    if (name === 'locale') return localeService
    if (name === 'betterSidebar') throw new Error('service "betterSidebar" not found')
    return undefined
  },
  slots: {
    inject(_owner, callback) {
      callback()
    },
    register(options, component) {
      const entry = { options, component }
      if (options.name === 'settings.section') orphan.settings.push(entry)
      else if (options.name === 'settings.section.icon') orphan.icons.push(entry)
      else if (options.name === 'shell.overlay') orphan.overlays.push(entry)
      else if (options.name === 'contextMenu.content') orphan.menus.push(entry)
      else orphan.flows.push(entry)
      return () => {}
    },
  },
}

const orphanModule = captured.factory((name) => moduleTable[name])
assert.doesNotThrow(() => orphanModule.apply(orphanCtx), 'apply() survives a missing dsh-better-sidebar')
assert.equal(orphan.settings.length, 1, 'the settings section still registers without the sidebar')
assert.equal(orphan.settings[0].options.id, 'linked-workspaces')
assert.equal(orphan.icons.length, 1, 'the settings nav icon still registers without the sidebar')
assert.equal(orphan.icons[0].options.id, 'linked-workspaces')
assert.equal(orphan.overlays.length, 2, 'both overlays still register without the sidebar')
assert.equal(orphan.menus.length, 0, 'no file menu rows are contributed any more')
assert.equal(orphan.flows.length, 2, 'both directory flows still register without the sidebar')
assert.equal(orphan.tabs.length, 0, 'no sidebar page is registered when the companion is absent')

disposeAll()

console.log('PASS — the plugin runs without dsh-better-sidebar')
