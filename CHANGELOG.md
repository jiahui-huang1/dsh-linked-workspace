# Changelog

## 0.41.0 — 2027-01-01

- **Works on DSH 0.4**: `engines.dsh` is now `>=0.2.0-rc.2 <0.5.0-0` (was `<0.4.0-0`), so the plugin
  manager no longer refuses the bundle on `0.4.0-rc.2`. DSH 0.4 removed `Workspace.path`: workspace
  directories are now read through the default environment
  (`workspaceRegistry.environments.mainDirectory(workspace.defaultEnvironmentId)`) for path matching,
  session scope and `localWorkspace.create`, while older workspaces that still carry `path` keep working.
  Verified against a clean `0.4.0-rc.2` profile with `dsh-better-sidebar@0.37.0`: Host loads, the linked
  directory tab and file editor open, and a new unit test covers both workspace shapes.

## 0.40.0 — 2026-12-17

- **Local folders page past 500 entries**: `local.list` computed `hasMore` from the length of the current page
  slice instead of the whole folder, so the local tree's "load more" row never appeared and folders with more
  than 500 entries stopped at the first page. `hasMore` now compares against the full list length, and the
  Host API test pages a 505-entry folder as 500 + 5.
- **One batch cannot silently overwrite its own files**: `fs.upload` with `conflict: 'error'` checked each
  target against the remote folder but not against files in the same batch, so two sources sharing a name
  (`a/x.txt` and `b/x.txt`) wrote one after the other. The upload now fails with 409 (`FS_EXISTS`, naming the
  duplicates) before writing anything; `conflict: 'unique'` keeps its per-item renaming.
- **Search totals include the extra roots**: with `includeOutside`, `fs.grep` merged the extra roots' hits
  but returned only the main root's `scannedBytes`, `skippedFiles` and truncation reason. All three now
  accumulate across the main and the extra roots.
- **File tabs work from the keyboard**: the tab strip is a `tablist` of `tab`s with roving `tabindex` and
  `aria-selected`; Left/Right/Home/End switch tabs, Enter/Space activate, Delete/Backspace close a clean tab
  (a dirty one stays), Shift+F10 or the ContextMenu key opens the tab menu, and Esc returns focus to the active
  tab. Context-menu items are `menuitem`s with arrow/Home/End navigation, and the first enabled item takes
  focus once the menu is placed.
- **Content search groups hits by file**: each file is one expandable row showing its hit count, with the
  matching lines (line number and preview) under it instead of one flat list of rows.
- **Content search can be filtered by side**: an All / Remote / Local chip row narrows the results to the
  remote tree, the local tree, or both (shown when the workspace has both sides).
- **A tab overflow menu lists every open file**: when the tabs no longer fit, a chevron button opens an
  "All tabs" popover listing every open file (current one checked, unsaved ones dotted) to jump to any of them.

## 0.39.1 — 2026-12-13

- **The panel fills its tab again**: `.rw-workbench` carried `max-height: calc(100vh - 150px)` from the days when the
  sidebar gave its tab no height. The tab host does give one (`height: 100%`), so on a tall window the cap left a
  band of dead space under the directory pane — measured 112 px at 1576×874 (host 836 px, panel 724 px). The cap is
  gone; the panel now measures 836 px on a 836 px host, and 0 px of dead space at 1200×700, 1576×874 and 1440×1000.
- **The two trees split the pane evenly**: the local tree used to size itself by its own rows (`flex: 0 1 auto`,
  `max-height: 50%`), so it was short next to a long remote tree and left the rest of its half empty. Both sections
  now use `flex: 1 1 0`, so each takes exactly half (measured 385/386 px at 1576×874, 448/449 px at 1440×1000) and
  scrolls inside its own half.

## 0.39.0 — 2026-12-13

- **Works on DSH 0.3**: `engines.dsh` is now `>=0.2.0-rc.2 <0.4.0-0`, so the plugin installs on `0.3.0-rc.1` instead
  of being refused by the plugin manager. Verified against a clean `@deepseek-ai/dsh@0.3.0-rc.1` profile with
  `dsh-better-sidebar@0.34.0`: the Host loads, the client bundle loads, both directory tabs and the settings section
  render, and the Host API answers. No API change was needed — the slot registry, module loader, manifest schema,
  workspace registry/controller and the tool definition contract are unchanged.
- **One control scale**: the panel used eleven corner radii, seven control heights and ten font sizes; it now uses
  four radii (4/6/8/12/999), three heights (22/26/30) and four font sizes (10.5/11.5/12/13), with one
  hover/active/disabled ramp instead of three greys.
- **One menu look**: the tree-toolbar popovers, the file-tree context menu and the document outline now share the
  same surface, item height, separator and maximum height; the context menu keeps its floating placement.
- **One file header**: the document viewer, the image preview, the HTML preview and the outside-workspace viewer now
  use the same header — name, size and actions on the first line, the path on one ellipsizing line below. The
  separate bottom status bar is gone, so its height (≈78 px with a wrapped path) goes to the file content instead.
- **The outline is a button now**: the 「目录」 text chip became an icon button that opens the outline anchored
  under it, closing on an outside click, a second click or `Esc`.
- **A grouped toolbar**: actions are grouped by intent with separators (locate/settings │ view・recent・search・
  open-with │ terminal・panel │ sort・hidden │ transfer・sync・history・refresh), every entry is an icon, and the
  sort button shows the active order while offering both orders in a menu. Below 360 px the groups collapse into a
  single **⋯** menu, and actions that do not apply to the current mode stay visible but disabled instead of
  disappearing, so both modes keep one layout.

## 0.38.0 — 2026-12-11

- **Links in the tree are links again**: a symbolic link now shows up as a link row instead of being flattened into
  a folder or a file. On the remote side a link to a folder expands and opens like a folder, a link to a file opens
  in the editor, and a link whose target is gone stays listed as **broken link** — the local tree used to drop that
  row entirely, which made the link impossible to delete.
- **Deleting a link never touches its target**: `local.delete` removes a link as a link (`rmdir`/`unlink` instead of a
  recursive `rm`). A recursive delete walked Windows junctions and wiped the folder the link pointed at.
- **Remove broken links in one go**: a folder’s context menu offers **Remove broken links**, which lists the folder
  and deletes every link whose target no longer exists after a single confirmation.
- **Sort the tree by name or time**: a small pill in the tree toolbar switches between name order and newest first;
  folders stay on top. The choice is remembered in the browser.
- **Arrow keys behave like a tree**: `→` opens a closed folder and, when it is already open, moves into its first
  row; `←` closes an open folder and, from a closed folder or a file, jumps back to the parent folder.
- **Retry every failed transfer at once**: the transfer queue grew a **Retry failed (n)** button next to the clear
  action.
- **Save a download into a folder you pick**: **Save to folder…** sits next to **Download to default folder** and
  opens the local folder picker. The Host refuses a target that is not an existing absolute folder before it writes
  a byte.
- **Faster local listings**: a local folder is sorted and paged with `Dirent` only, and just the rows of the
  requested page are `stat`-ed. A 4 900-entry folder went from 41 ms to 15 ms.
- **Removed a dead branch** in the tree refresh path that could never run (`retained` rows).

## 0.37.2 — 2026-12-10

- **Bulk close moved onto the tab**: the two icon buttons that used to sit at the right edge of the file tab strip
  are gone. Right-click any file tab and the menu offers **Close other clean tabs** / **Close all clean tabs**, both
  acting on the tab that was clicked.
- **A tab with unsaved edits is never closed by them**: the entries are disabled when nothing clean is left to
  close, and a greyed line under them names the dirty tabs that stay open.

## 0.37.1 — 2026-12-09

- **A file link now lands in the tree**: a claimed file used to arrive as a tab only, so a remote workspace (whose
  tree starts collapsed at the root) never showed where the file lived. The panel now reveals the file's folder,
  expanding every level above it, and only a directory link is revealed as itself.
- **A reveal for another workspace is no longer spent**: the panel first checks that the path sits under the
  workspace it is showing; when it does not, the request is left for the panel that owns the path instead of
  expanding a wrong branch and dropping it.
- **Web previews read up to 16 MiB**: the HTML/Markdown viewer asks for `preview: true`, which lifts the read
  ceiling from 2 MiB to 16 MiB on both the remote (`fs.read`) and the local (`local.read`) path. The editor keeps its
  2 MiB read-only guard and saving keeps the 8 MiB write limit.

## 0.37.0 — 2026-12-09

- **The directory panel is a single tab**: opening it again from a workspace card or the + menu focuses the one
  already on screen instead of stacking another copy (three copies used to mean three trees and three polls).
- **A claim keeps its 2.5 s budget on a cold connection**: the session's workspace gets a longer window than the
  300 ms cross-workspace probe, so the first chat link of a session no longer falls back to the native viewer
  while the SSH connection is still being established.
- **A claimed file is revealed in the tree**: the panel expands the parent folders and scrolls to the row. A
  refresh now re-reads every folder the tree has open — including the root — so a folder created after the last
  listing appears as well, and the local absolute-path claim closes the native tab it replaced.
- **A failed claim no longer retries a dead host**: a workspace whose last probe failed with a connection error is
  skipped for a minute, so an offline server cannot add its timeout to every later click.
- **Bulk close**: the file tab strip gained "close other clean tabs" and "close all clean tabs"; files with unsaved
  edits stay open.
- **"Recently opened" shows the folder**: each entry gained a button that reveals its directory in the tree.
- **The "recently opened" popover scrolls**: a long list used to be cut off by the panel's bottom edge.

## 0.36.3 — 2026-12-07

- **A chat link can no longer escape the workspace**: a relative path containing `.` or `..` is refused, and
  the resolved local path is checked against the workspace's own local directory before a tab opens. Until now
  `../file.md` was claimed and opened in the panel.
- **Claiming is concurrent and bounded**: the session's workspace is tried first and the others in parallel, and
  a link that belongs to nobody falls back to the native viewer after 300 ms instead of 624 ms. A late answer
  cannot open a second tab.
- **Dead hosts are skipped for a minute**: a workspace whose last probe failed with a connection error no longer
  pays another timeout on every click.
- **A claim refreshes the tree**: the panel re-lists its expanded directories and drops the row-stat cache, so a
  file created after the last listing shows up with its real size; a hidden file also switches the tree back to
  showing dot-files.
- **"Recently opened" covers claims and search hits** (it only saw tree clicks) and gained a "clear the list" action.

## 0.36.2 — 2026-12-05

- **Workspace-relative chat links are claimed too**: a link like `artifacts_local/bench.py` carries no
  root, so it was handed to the native viewer, which answered "没有找到唯一匹配的路径". A relative path
  with a directory is now resolved against the session workspace first (local directory, then remote root)
  and then against the other workspaces; it is claimed only when the file really exists, so unrelated
  relative paths still open natively.

- **Chat links to local files of a linked workspace open in the panel**: only remote paths were matched
  against the workspace roots, so a drive path (`E:\...\utils\loss.py`) was left to the native viewer,
  which reported `文件不存在` for it. Local paths are now matched against each linked workspace's local
  directory and opened as a file tab in the local tree; a native tab already showing the error is closed
  once it has been taken over.

## 0.36.1 — 2026-12-04

- **Remote documents open again**: the byte route encoded a remote file's absolute path as if it were
  relative, so the Host prepended the workspace root a second time (`<root>/shared_data_ssd1/...`) and the
  render view reported `lstat ...: No such file`. The route now carries an explicit "abs" form, and tabs
  saved by 0.35.x heal on the first request because the doubled path never exists.

## 0.36.0 — 2026-12-04

- **The PDF render view works again**: the per-page branch was tested first, so "framed" could
  never be reached once a page was loaded — the toolbar toggle only changed its own label. The
  browser viewer (selection, search, outline) is now what opens by default, with the raster view
  one click away.
- **Image and document status bars tell the truth**: images show their real size and MIME type
  (a status that read `image · 0 B` after the bytes moved to the route), PDF/Office show their size.
- **"Recently opened" list in the directory toolbar**: the last 12 files per session, one click to
  reopen, cleared when the page reloads. Recorded whenever a file is opened from either tree.
- **Converted PDFs are revalidated instead of re-downloaded**: `/cache/<sha1>.pdf` answers with an
  `ETag` (the content hash) and `Cache-Control: private, max-age=300`, and replies `304` to a
  matching `If-None-Match`.
- **Small remote files are cached in the Host for 30 s** (up to 4 MB, keyed by path + mtime + size),
  which is what the PDF viewer's repeated range requests hit: 300 KB fetched in 438 ms cold, then
  74 ms and 53 ms.
- **One implementation for local bytes**: `/fs/local/…`, `/fs/linked/<id>/local/…` and the converted
  PDF cache all go through the same `serveLocalBytes`, so header/Range fixes cannot land in one of
  them only.
- **`/cache` is now defensive**: a cache entry cleaned up between the existence check and the read
  answers `404 expired` instead of rejecting the request, and carries `nosniff`.
- **"Page view" no longer throws while the document is still loading** (`goPdfPage` guards the
  missing state).

## 0.35.0 — 2026-12-03

- **The PDF page view lost its title/author row** — it was a preview pretending to be a form, and nothing wrote
  those fields back.
- **The page counter shows real numbers**: `docPageOf` used single braces while `makeT` fills `{{name}}`, so the
  counter rendered the placeholders; page responses also carry `pageCount` now, and switching a PDF to the page
  view fetches page 1 when nothing was loaded yet (before, the stepper had no total to work with).
- **PDF, Office pages and the framed viewer zoom**: `−` / `+` / percentage in the toolbar; the frame is widened
  instead of scaled so the browser viewer re-lays out the text, and the frame body scrolls.
- **An image that fails through the byte route falls back to the JSON read** (`media.read`, base64): the error now
  reports the route status and body instead of repeating "无法预览图片".

- **Opening an HTML file no longer crashes the tab**: the HTML preview counted bytes with `Buffer`, a Node
  global that does not exist in the browser, so the first render threw "Buffer is not defined" and the whole
  directory tab went down (and stayed down after a restart, because the tab is restored and re-rendered).
  The count now goes through `TextEncoder`.
- **A render error stays inside the tab**: both tab types are wrapped in a boundary that explains the failure
  and offers "Retry", instead of letting the exception reach `dsh-better-sidebar`, which then showed its own
  error for the tab and kept re-rendering the broken subtree on every restart.
- The client bundle is now checked for Node-only globals: `test/client-smoke.mjs` fails if `Buffer` appears in
  it, and asserts the boundary and the byte-count helper are present.

- **CSV tables render only the visible window**: a 20k-row sheet no longer becomes 20k DOM rows, and the
  1000-row cap is now 20000 with the note saying so.
- **Markdown gets an outline**: the document toolbar grows a "Outline" toggle for previews with two or more
  headings; entries jump to their heading.
- **The local half of a workspace no longer dials the host** before serving bytes: `/fs/…/local/…` reads from
  disk, so a workspace whose machine is unreachable still shows local images and PDFs.

- **One type table for every document family**: `.docx`/`.doc`/`.odt`, `.xlsx`/`.xls`/`.ods`, `.pptx`/`.ppt`/`.odp`
  are all "office" now. The legacy binary formats go through LibreOffice for text extraction as well, so `read_doc`
  and the preview no longer refuse them.
- **A read-only byte route**: `GET /dsh-linked-workspace/fs/linked/<id>/remote/…`, `…/local/…` and
  `/fs/remote/<id>/…` serve files straight from the workspace (Range, `content-length`, `nosniff`,
  `Cache-Control: no-store`, and `Content-Security-Policy: sandbox` for HTML/SVG). Paths are re-encoded per
  segment and escapes are refused.
- **Images are streamed, not embedded**: the image tab loads through the route, so the 24 MB inline cap and the
  base64 copy are gone and animated GIF/SVG work again.
- **HTML preview loads the real file**: the iframe now has a `src` (still `sandbox="allow-scripts"`), so relative
  css/js/img resolve. Source editing and `expectedMtime` saving are unchanged.
- **PDF opens in the browser's viewer** (selection, search, outline, zoom) instead of a page image; the old
  page-by-page view with rotate/delete stays one click away.
- **Office documents are framed from the converted PDF**: new `docs.officePdf { path }` returns
  `/dsh-linked-workspace/cache/<sha1>.pdf` plus the page count, backed by the existing content-hash cache.
  Machines without LibreOffice fall back to the per-page raster path.
- **Markdown relative images work**: `docs.mdPreview` rewrites relative `img src` to the byte route, and the
  preview cache key now includes the document path (the same text in two folders renders differently).
- **Host**: `apiRevision` 17 → 18.

## 0.34.1 — 2026-12-02

- **Word / Excel / PowerPoint 现在能直接看了**：文档面板不再把 .docx/.xlsx/.pptx 拆成段落、单元格、文字块来编辑，
  而是交给 LibreOffice 转成 PDF、再按页渲染成图片 —— 版式、表格、配色、公式位置都保持原样，只读。
  工具栏有 ‹ 页码 › 与「重新加载」；同一份文件第二次打开走缓存（首次约 8–11 秒，之后约 0.5 秒一页）。
- **网页（HTML）可以编辑了**：HTML 标签页多了「编辑 / 预览」切换，编辑用的是源码文本框，`Ctrl/⌘+S` 保存，
  预览仍在 `sandbox="allow-scripts"` 的 iframe 里跑，不碰 DSH 界面。保存走 `fs.write` / `local.write`，
  带 `expectedMtime` 冲突检查。
- **依赖说明**：Office 预览需要本机有 LibreOffice（`soffice`）；没有时该标签页会明确说明「这台机器上没有
  LibreOffice」，不再默默显示文字视图。可用 `DSH_LINKED_WORKSPACE_SOFFICE` 指定路径。
- **Host**：新增 `docs.officePage { path, page }`（转换 + 分页渲染，按内容哈希缓存 PDF），`apiRevision` 16 → 17。

- **Markdown 编辑模式也能批量替换了**：在文档面板点「编辑」后按 `Ctrl/⌘+F`，查找条里多了替换框、「替换」
  与「全部替换」。匹配规则与查找一致（不区分大小写的纯文本，不支持正则）；「替换」只改当前命中并保持光标位置，
  「全部替换」从后往前改，避免偏移互相影响。改完仍是原来的保存路径（`Ctrl/⌘+S` 或「保存」）。

## 0.34.0 — 2026-12-01

- **工作区外下载不会再点出两份**：下载期间按钮变成「下载中…」并禁用，结束后恢复；下载完成的页脚多一个
  「打开所在文件夹」，直接定位到刚保存的文件（Host 新增 `local.reveal`，Windows 用 `explorer /select,`）。
- **工作区外图片的内联预览上限收到 8 MB**：超过就提示下载，而不是把 24 MB 的 base64 塞进内存；图片数据解不开时
  面板给出「图片数据无法解码，请下载后查看。」，不再是一片空白。
- **「只在当前目录搜」对额外根目录也成立**：`fs.grep` 的 `includeOutside` 现在把同一个相对目录套到每个额外根，
  某个根没有这个目录就跳过（不再让整次搜索失败）；结果回报扫过几个根、丢了几个（超出 5 个上限时面板会说明）。
- **槽位满的提示不再只在目录面板里**：面板没打开时（例如直接在会话里点链接）改由框架级 toast 说明
  「文件标签位已满（24 个）」。
- **目录栏头部折叠按钮有了 `aria-label`**，读屏能念出它。
- **Host**：新增 `local.reveal { path }`；`media.readOutside` 的内联上限改为 8 MB；`fs.grep` 新增
  `outsideRoots`/`outsideDropped`/`outsideSkipped` 三个回报字段。

## 0.33.0 — 2026-11-30

- **工作区外的文件终于能拿出来、图片也能看了**：只读标签的工具栏多了「下载到默认文件夹」（落到
  `~/Downloads`，文件名重名自动加序号），工作区外的 PNG/JPEG/GIF/WebP 等直接在面板里内联预览 ——
  这两条正是原先「文件过大请下载」「二进制文件无法预览」两句提示指向、却无处可去的死路。
- **读取上限与二进制的说明不再指向空气**：到达 4 MB 上限或遇到不支持的类型时，同一排按钮里就有下载。
- **一页 1 MB**：4.6 MB 的文件从「14 次点击」变成 5 次；上限仍是 4 MB，DOM 不会失控。
- **标签位排满会说明原因**：24 个位置全被占用时给一条提示，不再让点击无声消失。
- **内容搜索可以覆盖额外根目录**：搜索栏多一个「＋/」开关（最多 5 个前缀），命中行以根目录名作前缀，
  点一下照样落进工作区外的只读标签。默认关闭，不开就不影响原有搜索速度。
- **Host**：新增 `fs.downloadOutside`、`media.readOutside`；`fs.grep` 新增 `includeOutside`，
  结果条目带 `outsideRoot`。

## 0.32.0 — 2026-11-29

- **Working outside the workspace is now readable, not truncated**: the read-only tab pages through a file
  256 KiB at a time ("Load more" continues where the last window stopped), the footer shows "Showing X of Y"
  plus the remote mtime, and it offers "Reload" and "Copy absolute address". Hitting the 4 MB ceiling says so
  and points at downloading the file. Before this, only the first window was reachable and the banner
  reported the file size as if it were what had been shown.
- **A full tab table no longer swallows the click**: file slots went from 12 to 24, and once they are all
  taken a chat link is claimed instead of landing on the native "file not found" page (`slotFull`). Slot
  recycling is not possible on this platform: the sidebar binds a tab kind to one tab for good, a closed kind
  cannot be reopened, and `updateTab` repoints the address without re-rendering the plugin view.
- **Two roots with the same tail no longer steal each other's links**: a chat link is matched against the
  session's own host first, then against the longest prefix.
- **The directory toolbar reads well with a screen reader**: its 12 icon buttons mirror their `title` into
  `aria-label`.
- **Host**: `fs.readOutside` accepts `offset` and reports `returned` (paged reads), and `lib/ssh.js`'s
  `readFile` can start anywhere in the file.

## 0.31.0 — 2026-11-28

- Closing a chat-linked tab no longer brings it back, and activating another native tab no longer
  resurrects the old "file not found" page: once an outside path has its read-only tab, the hand-over stops
  opening it again and closes the stale native duplicate instead. The claim's memory now survives a replaced
  sidebar service, which is what made the tab reappear after switching tabs.


- A chat link that points **outside every workspace root** but at a file on the same host no longer
  ends as a native "file not found" tab. The plugin claims it like the other links and opens a read-only
  tab that reads through the "extra roots" gate; when the path is not allow-listed yet the tab offers
  one-click "add this folder to the extra roots and open it". Folders and the user's own disk keep the
  native viewer.


- The claim now survives a late `dsh-better-sidebar`: its client service can register **after** this plugin
  (that is what happens on the desktop profile), and the hand-over used to give up at apply time. It is retried
  once a second instead, so chat links stop falling through to the native tab even when the companion loads
  late. `openFile` — the path `@` references use — is claimed the same way, and the workspace index is warmed
  at install so the first click does not wait for `linked.list` over SSH.
- A chat file link now opens straight in its workspace tab: the sidebar's `openTab({ type: 'editor' })` call is
  claimed **before** the native tab exists, so the "file not found" page no longer flashes for a second or two
  while the hand-over catches up. Paths outside the workspaces (the user's own disk, POSIX paths elsewhere)
  fall back to the native viewer unchanged.
- Typing a workspace name no longer jumps the caret back into the directory field. The dialog's portal ref was
  re-created on every render, so React detached it with `null` and re-attached it each commit; that state change
  re-ran the "focus the first field" effect after every keystroke. The ref callback is stable now, and the
  effect focuses once per opened dialog and once per tab switch.

## 0.30.0 — 2026-11-27

- A file link in a chat message that points into a remote workspace now opens **inside that workspace's tree
  tab**, as one of its file tabs — not as a sibling of the directory tab, and not as a native tab that could
  only report "file not found" (DSH resolves `/data/x.md` against the drive, so the path arrives as
  `\data\x.md`). Asking for the same file again switches to the tab that is already open; a link to a folder
  expands the tree and scrolls to it without opening anything.

## 0.29.0 — 2026-11-27

- A folder link in a Markdown preview no longer opens a file tab that could only fail. A trailing separator
  settles it immediately; a link without one (say `sub`) is probed with `fs.stat` / `local.stat` first, and a
  directory is revealed in the tree with a short note instead of a dead tab.
- The same error is no longer printed twice: a folder opened as a file used to say "is a directory: is a
  directory, not something that can be read as a file", and now says it once.
- Ctrl/⌘-click and a middle click on a preview link open the target in its own tab, so two documents can be
  compared side by side; dragging a link no longer navigates the window.
- Local file tabs on Windows are keyed case-insensitively, so `pics/note.md` and `PICS/note.md` no longer
  produce two tabs for one file.
- Theme changes arrive through the host's `theme/change` event instead of a 1.5-second `getTheme()` poll
  (the poll remains only as a fallback when no event is available).

## 0.28.1 — 2026-11-27

- Links inside a Markdown preview no longer navigate the window — that navigation is what turned the whole
  DSH window white. A link that resolves to a file inside the workspace now opens it in a file tab of the
  same panel; a link that leaves the workspace is refused with a note instead of being followed; `#anchor`
  scrolls the preview itself; and `http(s)` / `mailto` / `tel` links go to the system browser through the
  new `local.openUrl` Host method (those four schemes, nothing else).

## 0.28.0 — 2026-11-26

- The directory tree now follows renames and deletions instead of waiting for a page reload. Every
  mutation made through the plugin bumps a Host-side `listings` counter that the panel polls every
  five seconds, a quiet refresh no longer keeps rows the listing stopped returning, the remote tree
  refreshes on the same tick as the local one, and the refresh button forces a real re-list instead of
  remounting a panel that restored its cached rows.
- An open file tab no longer outlives its file: pane tabs re-check their path with `fs.stat` /
  `local.stat` whenever the trees refresh, sidebar file tabs probe it every ten seconds, and a tab
  whose file disappeared closes itself, re-lists the tree and says why.

## 0.27.1 — 2026-11-26

- Markdown previews **refuse documents above 512 Ki characters** instead of rendering them
  synchronously on the Host's event loop. A 9 MB plan rendered in ~9 s and produced a 97 MB fragment,
  and every other API call queued behind it. The panel now falls back to the editor with a yellow
  notice, a file whose byte size alone exceeds the ceiling (three UTF-8 bytes per character) is
  rejected from a single `stat` without transferring it, and the last three rendered previews are
  cached by content hash so re-opening a file is instant.
- Markdown opened in a **file tab** shows the document pane (preview, edit, export) instead of the bare
  code editor — the same surface the directory panel already used.
- A missing KaTeX stylesheet no longer breaks the whole preview: the renderer falls back to the base
  fragment with a plain `<pre>` body.
- The free-space chip in the directory header refreshes together with the tree instead of keeping the
  value from the first load until the panel was reopened.
- The placeholder hand-over now polls `nativePathTabs()` every 2 s (was 1 s) and skips hidden windows,
  so a background tab costs nothing.

## 0.27.0 — 2026-11-26

- Markdown previews are rendered **inside the Host process** instead of by spawning
  `node scripts/md-to-html.mjs`. When the DSH process had no `node` on its PATH the child run failed
  and the preview silently fell back to a plain renderer, so every formula showed up as raw
  `$$ … $$` text (one such desktop install hit exactly that). The renderer now lives in
  `lib/markdown.js`, `scripts/md-to-html.mjs` is a thin CLI wrapper over it for standalone use and
  tests, and no preview path shells out any more.
- Equation numbers sit **beside** the formula instead of on top of it. KaTeX pins `\tag{…}` with
  `position: absolute; right: 0`, which parks the number on the formula itself as soon as the block
  is narrower than the column — and the preview needed a narrow block so wide formulas could scroll.
  Tagged formulas now keep KaTeX's block layout and lay the number out in flow (`margin-left: 1.6em`,
  `position: static`, matched with `:has()` so only tagged formulas are affected), while
  `min-width: max-content` keeps horizontal scrolling for anything wider than the pane.
- Markdown previews no longer collapse their formulas. The preview sanitiser used to strip the
  inline `<style>` block that carries the KaTeX stylesheet — and even without that, the HTML parser
  moves a leading `<style>` into `<head>`, so the fragment never survived parsing. The stylesheet is
  now extracted and rendered next to the preview by React, and the sanitiser allows the small set of
  length-only inline styles KaTeX uses for vertical layout (`height`, `top`, `vertical-align`,
  `margin-*`, `border-*`, always `position: relative`). A dense document with 30 display formulas
  renders with zero overlapping rows.
- A file opened from the **active remote workspace placeholder directory** (a markdown link in
  the chat resolves against the session cwd, which is empty by design) is now handed over to the
  plugin's own remote tab: the borrowed page is closed and the file opens on the remote host, where
  it can be edited and saved back. The hand-over polls `nativePathTabs()` once a second because
  native right-column tabs live outside the sidebar store, so `subscribeState` alone never fires.
- The workspace tree no longer hangs on **Loading…**: the panel cache stops persisting the
  "currently loading" flag (a tab torn down mid-request used to come back stuck there forever),
  restored records are cleaned on the way in and refetched, and a listing that produces nothing
  for 20 seconds turns into **“Taking too long — click to retry”** so a dropped request is recoverable.
- The **Where the last artifact opens** setting (previously “Where artifacts open”) now shows which
  choice is active: “Prefer remote tree / Prefer local copy” got the missing selected style.
- **Keyboard shortcuts** and **Allowed hosts** in the settings are collapsed by default, like
  “Allowed workspaces (second layer)”, showing “Show (5)” / “Show (N ticked)” until asked for.
- Linked and remote workspaces whose SSH host is no longer in the DSH config are **skipped from the workspace list** instead of blocking `linked.list` for 20+ seconds trying to reach them.
- Markdown preview rendering now uses **micromark + KaTeX** to match DSH's native pipeline, so math formulas (`$...$` and `$$...$$`) render correctly in both the preview and the sidebar file viewer.
- The preview is self-contained: it ships KaTeX's stylesheet **inside the rendered HTML** and the host serves the KaTeX font files under `/dsh-linked-workspace/assets/`, so formulas no longer collapse when the machine is offline or the page has no CDN access. Removing the CDN link also means no third-party request per preview.
- The workspace directory panel has a **Locate last artifact** button: it asks the host
  which file the chat presented most recently and opens it in the tree: the right-hand workspace pane opens (or comes forward)
  and reveals that exact file, instead of guessing a local path.
- New setting **Where the last artifact opens** (设置 → 联动工作区 → 最近产物打开位置):
  `remote` (default) walks the remote tree first, `local` prefers the local copy
  of a linked workspace. Remote workspaces ignore the preference and only ever
  open the remote side — nothing is written to the local disk.
- A file outside every workspace is reported with its real path in the notice and
  copied to the clipboard, instead of silently opening the wrong tree.
- The button has its own crosshair glyph, so it no longer looks like **Transfer history**.
- Host API: `settings.revealSide`, `linked.lastArtifact`, in-process `docs.mdPreview`, `API_REVISION` 14.

English · [简体中文](CHANGELOG.zh.md)

## 0.26.1 — 2026-11-24

- The remote candidates in the `@` menu now look and behave like DSH's own "Files & folders"
  group: **an icon plus the bare name** (the extra detail line is gone), a folder carries the
  "enter directory · Tab" hint, and pressing Tab (or clicking it) keeps the menu open, turns the
  token into `@folder/` and lists that folder — you walk the tree level by level instead of
  seeing one flattened list.
- Being able to descend also means the menu no longer needs to guess: every keystroke filters the
  current directory, so the group answers in a few hundred milliseconds even when the remote
  folder holds thousands of entries.

## 0.26.0 — 2026-11-24

- The `@` picker now knows which workspace a session belongs to: DSH hands the trigger
  source only a `sessionId`, so the plugin asks the new `linked.sessionScope` method, which
  matches the session against the workspace registry (ids are compared with or without the
  `session-` prefix).
- Remote candidates are listed one directory at a time through `fs.list` instead of walking the
  whole tree: the `@` menu answers in a few hundred milliseconds, where `fs.references` took
  5–20 s (and returns nothing at all for an empty query).
- The remote group now comes first and says what it is: the plugin registers its trigger source
  with `order: -1` (DSH sorts sources by `order`, its own one uses the default 0) and the group is
  titled **Remote files & folders**. DSH's own group keeps its label — it lives in the shell's
  `reference` locale namespace, and registering that namespace again throws, so the plugin cannot
  rename it.
- Open file tabs now survive a page reload and a Host restart: the tab list is mirrored into
  `localStorage` under one key per pane (session + mode + pinned workspace), so reopening the
  directory tab reopens the files you had open, with the same active tab. Unsaved edits and the
  caret position are deliberately not restored — only the list.
- The directory panel no longer gets demolished by session polling: while a session snapshot
  briefly lacks a cwd the tab descriptors are kept instead of disposed, and a signature change
  must stay stable for 900 ms before the tabs are re-registered, so an open file tab (and the
  expanded folders behind it) survive idle refreshes. The per-pane memory key also ignores the
  optional `session-` prefix.
- One `@` now lists the remote tree: inside a linked or remote workspace the picker grows a
  **Remote files** group next to DSH's own local suggestions, so the remote tree needs a single
  keystroke instead of the old double `@`.
- The `@@` entry point is gone, and with it the separate "link an address" group: an address
  after `@` (`/shared_data_…`, `~/…` or a workspace-relative path) simply appears as a remote
  candidate you can pick.
- Fixed `npm run build` failing on a Windows checkout: the inline-parts marker was matched with
  an LF-only string, so a CRLF working copy refused to build.

## 0.25.0 — 2026-11-23

- Three more theme families — **Tokyo Night**, **Gruvbox** and **Ayu** — bring the grid to twelve. Every card now previews both halves of the pair (light band on top, dark underneath) with the palette's keyword/string/function colours, so a family is recognisable without switching the app mode first. It lists four colour dots per band — keyword, string, function name and comment.
- The plugin now has its **own settings tab** (`联动工作区设置`, opened from the gear in the directory toolbar or the "+" menu). The DSH settings dialog only exists in the desktop shell, so the web build could never reach themes, remote exec, SSH trust, extra roots or port forwarding — now it can.
- Settings page polish: the mode cards share one height and mark the active choice in the brand colour, the section headings line up with their count chips, and the theme grid reports how many families are available.
- The **auto push** block on each workspace card is tidier: the title and the switch share one row with the state sentence underneath, the divider sits the same distance from its neighbours as the rest of the card, and the labels finally have a style of their own (that class had been referenced but never defined, so they rendered larger and darker than everything around them).
- The known-host-keys list is folded by default, like the workspace allow-list: one line says how many keys are remembered, and the expand button reveals the fingerprints.
- Long context menus no longer spill past the bottom of the window: the menu is measured after it renders and flips above the cursor when there is more room up there, otherwise it shrinks and scrolls inside itself. The last items ("Permissions", "Properties") used to be unreachable on a short window.
- **Port-forward tunnels survive a restart.** The definitions live in `forwards.json`, the listener is re-bound when the Host starts (a taken port moves the tunnel instead of losing it), and only the Stop button removes an entry. A page refresh never affected them; a Host restart used to close them.
- **Push to the remote** now lives on the local tree (the plan reads the local directory); the remote tree no longer offers it.
- The preview pane keeps its reading position too: the scroll offset is restored
  after the rendered Markdown comes back, not only in the editing view.
- The directory panel now survives switching sessions: the open file tabs, the
  active tab and both trees (expansion plus already listed entries) are kept per
  session, so coming back to a workspace no longer looks like a fresh panel.
- Markdown files now open in **preview** in both workspace kinds; the toolbar
  button switches to editing, and the chosen mode plus the reading position
  survive switching to another file and coming back. Word, Excel, PDF and
  PowerPoint panes remember their page, sheet and slide the same way.
- `@@` in the composer opens the picker on the **remote** workspace's files and
  folders; a single `@` keeps the stock local menu.
- `@`/`@@` followed by an address (absolute, `~/…` or workspace relative) offers
  that exact path, and picking it inserts a real reference chip that the model
  receives as a path.
- The context menu copies addresses: **Copy relative address** gives the path
  relative to the workspace root (the local root in the left tree, the remote
  root in the right one), **Copy absolute address** gives the full path.

## 0.24.1 — 2026-11-22

- Fix: every directory pane showed "the plugin host is still running older code" right after a full DSH restart. 0.24.0 raised the revision the Client expects to 9 but left `API_REVISION` in the Host at 8, so the two halves disagreed on a process that was perfectly up to date.
- `test/client-smoke.mjs` now reads both files and fails when `API_REVISION` and the Client's `HOST_API_REVISION` drift apart, which is what allowed the mismatch to ship.

## 0.24.0 — 2026-11-22

- Auto push moved from one global switch to **each linked workspace card**: every workspace has its own on/off switch, its own debounce (300–60000 ms) and its own include/exclude globs, so "watch this repo" no longer means "watch all of them".
- The Host keeps one `fs.watch` per enabled workspace (`linked.json` → `autoPush`), re-reads the record before every push and stops the watcher the moment the switch goes off or the workspace is removed.
- `linked.list` now reports each record's `autoPush`, and `linked.update { id, autoPush }` writes it (the debounce is clamped, globs are trimmed, de-duplicated and capped at 100). The four old global `autoPush*` settings are still accepted so an existing `settings.json` loads unchanged, but they no longer drive anything.
- The first time you turn it on for a workspace, an inline confirmation still explains that files will be written behind your back; cancelling leaves the switch off.
- The "allowed workspaces (second layer)" list in the remote-exec settings now starts **collapsed**, with a button that shows how many are ticked and expands the list only when you ask for it.

## 0.23.0 — 2026-11-21

- Models can read the **text of PDF / Word / Excel / PowerPoint** files: new `read_doc` action and `docs.text` method (PDF page by page, Word paragraphs and tables, one block per Excel sheet, PPT slides plus notes, 40k characters by default). No more installing PyPDF2 to read one paper.
- `sync` is now observable: new `sync_status` action. The prompt used to tell models to poll `linked.syncStatus` while the action list never had it.
- Port forwards: `forward` / `forwards` / `unforward` actions plus a "Port forwards" settings block that maps a remote TensorBoard or Jupyter onto a local `127.0.0.1` port; tunnels are closed when the plugin unloads.
- Paths outside the workspace have a supported route: the "Extra roots" setting plus `read_outside` / `write_outside` / `list_outside`. Every access is appended to `outside-audit.jsonl`, and paths that match no prefix still fail hard with a hint pointing at the setting.
- `info` now spells out the two easiest things to misread: in a linked workspace `.remote/` is that workspace's own mirror (not another workspace's placeholder), and inside a remote workspace's placeholder the host tools (read/grep/glob) see no remote files at all.
- The binary-file hint points at `read_doc` instead of telling models to download the file locally.

## 0.22.0 — 2026-11-20

- Workspace cards gained a **Reconnect** button: it drops the pooled socket, dials once and reports either “Reconnected” with the round-trip time or the host's own error message. New host method `hosts.reconnect` — the read-only `hosts.status` snapshot never dials, so a stale “Not connected” chip previously had no way to refresh itself.
- “Not connected” now has a documented meaning: the process has not dialled that host yet (or the last failure is older than 60 s), which is normal right after DSH starts. The README explains it and points at the new button.
- Fixed a mirror regression: turning the mirror off and on again handed the **cancelling** sync job back to the next `linked.sync`, which then finished as “cancelled” without pulling anything. A job that is already winding down is no longer reused.

## 0.21.0 — 2026-11-20

- The diff preview is scoped: right-click a folder → “Push this to the remote”, or select files and choose “Push the N selected items to the remote”, and the rows you see are exactly the rows that get pushed (the host matches a folder as a prefix, so the old “shows 5, pushes 0” mismatch is gone).
- Each preview row now carries its size, both mtimes and the first eight characters of both hashes; the dialog also gained a “conflicts only” filter and a 500 / 2000 / 5000 plan limit.
- “Removed remotely” rows gained a “Delete remote file” action, and a file that is already gone counts as handled.
- New “Transfer and push history” dialog showing the last 50 transfer/push entries the host keeps on disk.
- The directory header shows an “auto push” chip with the time of the last push (hover for the debounce interval).
- Auto push follows the workspace lifecycle: a new workspace starts watching immediately and a removed one stops at once; failures now back off (2 s doubling, capped at 60 s, five attempts) instead of logging a failure every two seconds.
- Fixed an overlay regression introduced in 0.20.1: wheel scrolling inside dialogs works again (the inner list chains to the outer one at its edge) and focus lands on the first input when a dialog opens.

## 0.20.2 — 2026-11-19

- **The sheet stays readable under a translucent theme.** Some themes (a mica / frosted preset, for example) make the panel background semi-transparent, and since the overlay moved into the top layer the host's own blur no longer applies to it — the page behind showed through as mirrored text. The sheet now blurs whatever sits behind it, and the top-layer backdrop paints its own dim layer instead of relying on a theme scrim.

## 0.20.1 — 2026-11-19

- **Overlays now live in the browser top layer.** The add-workspace dialog, every confirm/prompt dialog and the welcome card render into a `<dialog>` element with `showModal()`, so no neighbouring column (the right pane or the chat composer) can cover them. The old `z-index` values only worked inside one stacking context, which is why the same dialog was sometimes clipped.
- Esc still closes these overlays, and it now hangs off the top-layer host itself: cancelling goes through React, so the overlay is removed from the DOM instead of leaving a closed dialog behind.

## 0.20.0 — 2026-11-19

- **Host key policy**: new `hostKeyPolicy` setting — `tofu` (default: trust and remember the first key) or `strict` (refuse any key we have never seen, which also covers a man-in-the-middle on the very first connection).
- **Forget a host key**: `hosts.hostKeys` and `hosts.forgetHostKey` list the remembered authorities with their fingerprints and let you forget one so it is trusted again on the next connect.
- **Command output encoding**: new `outputEncoding` setting — `utf8` (default) or `gbk`, so `hosts.exec` on a Chinese Windows remote no longer returns mojibake (`TextDecoder`, no new dependency).
- `HOST_KEY_UNKNOWN` (409): a strict refusal now has its own error code and message instead of a generic `INTERNAL`.
- `apiRevision` 5 → 6.
## 0.19.0 — 2026-11-19

- **Push local edits back.** `linked.plan` compares the local directory with the remote one file by file against the hash remembered from the last push, and classifies each file as added / changed / conflict / gone-upstream; the tree toolbar gained a sync button with a diff preview, and the row menu gained "push this to the remote side".
- `linked.push` writes the planned files back with a temporary file + rename per file, a `dryRun` switch, and `conflict: 'skip' | 'overwrite' | 'newer'`; a file that moved on both sides is never clobbered unless you ask for it. `linked.pushCancel { jobId }` stops a running push after the current file.
- **Opt-in autoPush**: `autoPushEnabled` (off by default, first enable asks for confirmation in place), `autoPushDebounceMs` (default 1500, 300–60000), plus `autoPushInclude`/`autoPushExclude` globs. It always pushes with `conflict: 'skip'`, so a formatter on this side never overwrites a remote edit.
- `fs.transfer` accepts `paths: string[]`, so a multi-selection becomes one request instead of N.
- `transfer.history` returns the last 50 transfers and pushes (`transfer-history.json`).
- `apiRevision` 4 → 5.

## 0.18.0 — 2026-11-19

- New `fs.references` and a `references` action on `linked_workspace`: case-insensitive path completion with the **best match first** (exact name → prefix → substring) and directories flagged `dir`; it stops after 20000 entries or 3 s and reports `truncated`. The model can now resolve a remote path you mention by name.
- The sidebar context menu gained “Copy as @ reference”, which puts `@relative/path` (for example `@src/app.py`) on the clipboard, ready to paste into the chat.
- Content search options: a “search usually ignored folders” switch (`includeIgnored` — `node_modules`/`.venv`/`dist` … are searched too while `.git`/`.hg`/`.svn` stay out), a files-only mode (`resultMode: 'files'`), and adjustable `maxFiles`/`maxFileBytes`/`timeoutMs` (5 s by default, 10 s at most). The search bar has two more chips for these.
- Content search now reports what it walked (`scannedFiles`/`scannedBytes`/`skippedFiles`) and shows “Scanned N files · X” above the results, and it can be **stopped midway**: new `fs.grepCancel { jobId }` backs a “Stop” button in the search bar, and a cancelled sweep reports `truncatedReason: 'cancelled'`.
- Known limitation (0.18.0): DSH's `@` completion popup cannot be extended by a plugin — the Host `fileReferences` service only exposes `list(agent, query, signal)` with no provider registration — so remote paths do not appear in that popup; use the `references` action or “Copy as @ reference”.
- Host API revision is now `apiRevision: 4`.

## 0.17.0 — 2026-11-19

- New `hosts.exec`: let the model run **one** non-interactive command on the remote host (builds, tests, logs) instead of composing `ssh`. Off by default and gated three ways: the `execEnabled` switch, the host allow-list `execHostIds`, and the optional workspace allow-list `execWorkspaceIds` (empty means no restriction). Refusals are audited too.
- Every attempt is written to `$DSH_HOME/linked-workspace/exec-audit.jsonl`: command, `cwd`, exit code, duration, the first 4 KB of output and any refusal reason; rotated to `.1` past 5 MB. `meta.info` returns that path and the settings block can open it.
- Output and time are bounded: each stream is clipped to `execMaxOutputChars` (200000 by default, head+tail, flagged `truncated`), timeouts follow `execTimeoutMs` (60 s by default, 600 s per call at most) and surface as `EXEC_TIMEOUT`; `cwd` may not escape the workspace root.
- `linked_workspace` gained an `exec` action (`command` up to 8000 characters, optional `cwd` and `timeout_ms`) and its prompt now prefers it over hand-written `ssh`. The settings page has a “Remote command execution” block (switch, both allow-lists, timeout/output caps, open audit log).
- Host API revision is now `apiRevision: 3`: a Host still running older code shows the “restart DSH” banner above the tree.

## 0.16.1 — 2026-11-19

- The hover card's connection state now follows reality in both directions: the
  page polls the new `hosts.status` (memory only, no dialling) every 6 seconds
  and repaints just that one line, even while the card is open, so a host that
  drops shows "connection lost" within seconds and one that recovers goes back
  to "connected" without a reload.
- A missing remote folder is no longer reported as a dead connection: `remote_workspaces.test`
  returns `exists: false` and leaves the host alone, so checking a workspace
  whose directory was renamed elsewhere no longer turns every other workspace on
  that host red.
- A recorded failure decays after 60 seconds (`STATUS_TTL_MS`) instead of
  sticking forever: an error nobody has re-checked reads as "not connected",
  and the next successful call sets the state again.
- HTML preview is no longer blocked by the editor's 2 MB ceiling: it reads with `preview`, which raises the cap to the 8 MB read cap, so a 7 MB plotly page opens; only files above 8 MB show "download it to the default folder and open it in a browser", and the doubled "无法预览网页：无法预览网页" wording is gone.
- HTML preview now uses `sandbox="allow-scripts"`: the page's own scripts run in a separate opaque origin (charts are no longer blank) and still cannot reach the DSH UI, host storage or tabs; the status chip reads "Sandboxed preview (scripts run, no access to the DSH UI)".

## 0.16.0 — 2026-11-16

- The workspace root no longer offers “Change permissions”, and the Host rejects it too: a stray 644 on the root makes the whole workspace look empty.
- The workspace root no longer offers “Rename” or “Delete”: the Host rejects both, so the old menu only produced a confirm dialog followed by an error.
- “Change permissions” starts from the right default per kind — 755 for folders (with a note that the execute bit matters) and 644 for files; the dialog also explains why 644 on a folder makes it look empty.
- Permission failures now name the usual cause (a folder missing its execute bit — set 755 again) in the editor panel, inside dialogs and in the banner.
- The hidden-file toggle is remembered in localStorage, so it survives reopening the tab; its tooltip no longer reads like a stutter.
- Starting a new action (open a file, refresh the tree, run a search) clears the previous error banner instead of leaving it pinned.
- The transfer queue reports throughput (for example `12.4 MB/s`) next to the byte count.
- Tree header shows the free space of the remote volume the workspace lives on
  (`hosts.df`) and refreshes with the tree.
- "Download to the default folder" reports what actually landed — file count and
  size — and warns when the 150-file / 15 MB cap cut the run short or a single
  file over 20 MB was skipped. Multi-select can download every selected remote
  entry at once ("Download N selected").
- Every confirmation dialog answers Escape, keeps Tab inside the dialog and
  returns focus to the row that opened it.
- Notices can be closed by hand and are announced to screen readers; error
  notices no longer vanish after 4.2 seconds, so a long SSH message can be read
  and copied.
- Content search remembers the last eight queries and offers them as chips when
  the box is empty; inside the editor Ctrl+Up / Ctrl+Down walk the hits of the
  query that opened the file.
- The transfer dialog keeps the last 20 finished transfers, so closing it no
  longer loses the record.
- The context menu gains "Copy ssh command" for remote folders — a ready to
  paste `ssh host -t 'cd <dir> && exec $SHELL -l'`.
- "Open a copy in Notepad" is labelled as such (the copy is never written back)
  and copies older than a day are swept on start, so the temp folder stops
  growing forever.
- The host API suite removes its remote scratch tree in `finally` and clears
  leftovers before it starts, so a failed run cannot leave debris behind.

## 0.15.0 — 2026-11-15

- **Remote workspace files are editable**: a remote workspace’s remote tree now behaves like the remote side of a linked workspace — files open in the built-in editor, `Ctrl/Cmd+S` (and autosave) write straight back to the host, save conflicts are detected the usual way, and Markdown / Word / Excel / PowerPoint / PDF documents open in their document panes. Only the features that need a local directory stay linked-only: transfer to the local mirror, the transfer queue, two-way comparison, and the local terminal / local pane (the transfer button is disabled there and its tooltip says so).
- **`docs.*` accepts `remoteId`**: the document methods used to ignore `remoteId`, so remote documents were resolved as local absolute paths and failed; they now resolve the remote scope exactly like the `fs.*` methods do.
- **A stale Host is called out**: a new `meta.info` check (`{ version, apiRevision, startedAt }`) means a DSH process that still runs an older copy of the plugin now shows a banner in the directory pane (quit and restart DSH), instead of failing later with something like `ENOENT ... C:\shared_data_...`.

## 0.14.0 — 2026-11-14

- **Content search shows the hit**: results now list the file **and** the matching line (number + trimmed snippet, one row per hit), clicking one opens the file with the caret on that line, and Markdown files switch to the code editor for the jump. Local and remote searches share the same limits (1 MB per file, 2000 files, 8 MB, 5 s) and the same default folder exclusions (`node_modules`, `.git`, `site-packages`, `dist`, `build`, `target`, `.venv`, `.conda`, …), so a remote scan no longer crawls a conda tree; when a scan is cut short the notice names the reason (files / bytes / time / result cap) instead of a bare “too many”.
- **Search options**: three toggles in the search bar — `Aa` (match case), `.*` (regular expression, with the server's own “invalid regular expression” message) and a folder chip that limits the scan to the selected folder.
- **Keyboard navigation**: the file tree and the result list accept `↑`/`↓`/`Home`/`End`, `→` expands a folder, `←` collapses it (or jumps to the parent from a file), and `Enter` opens; `↓` from the search box drops into the results.
- **Transfer progress and cancel**: queued transfers report live progress (“2 sent · 2.0 MB”) by polling the new `fs.transferProgress`, and the queue dialog gained a cancel button backed by `fs.transferCancel`; a cancelled run keeps the files already landed and says so.
- **Batch rename**: with several entries selected the row menu offers “Batch rename selected (N)…” — numbering mode (prefix + start + padding, extension kept) or find-and-replace, with a live preview that flags empty names and duplicates before anything is renamed.
- **Hover tooltips with mtime**: hovering a row now appends “modified …” and the size to the path tooltip, fetched on demand and cached for 5 s.
- **Welcome card again**: the settings header gained a “Show the welcome card again” button.
- **Consistent dialogs**: the confirm dialogs use the plugin's own modal styling (blurred backdrop, rounded card) instead of the host's plain white box.
- **New folder on the remote side**: the remote path picker gained a “New folder” button (backed by the new `hosts.mkdir` host method), matching the local picker — type a name, press Enter or “Create”, and the picker lands inside the folder it just made. Duplicates report “remote directory already exists”, and names containing `/`, `\` or `..` are refused.
- **Long paths no longer push the buttons out**: the remote path line ellipsizes in place (hover for the full path), so “New folder” and “Use this directory” always stay visible.
- **Dropped the redundant “Open” button**: the local path field no longer needs it — Enter navigates to the typed path; the desktop “Browse…” system picker stays.
- **Fixed**: typing in any picker's filter or folder-name box used to crash the whole “Add workspace” dialog (the React event object was read inside a state updater). The value is now captured before the update.

## 0.13.0 — 2026-11-14

- **Batch drag and move**: dragging inside one tree is now a move instead of a dead end — remote-to-remote in a linked or remote workspace, local-to-local in a linked workspace — and a multi-selection travels as one gesture in both directions (one request per entry, so a failure leaves the rest untouched and the notice reports how many landed). The row menu gained “Move selected (N)…” for the same job without dragging.
- **Hover card host line**: the host's workspace hover preview now shows the SSH host of the connection together with its live state, on one line right under the workspace name (`RTX-PRO-6000-1 · Connected` / `RTX-PRO-6000-1 · Connection lost`), for both linked and remote workspaces. The line is green while the connection is up and red once it drops; the previous standalone state line and the session counter are gone.
- **First-run welcome card**: the first time the plugin loads in a browser profile it shows one card that says what the plugin does, where to create a linked or remote workspace, where the two remote trees live, and that an SSH password can be kept on this machine — plus a “Star the repo” link. Dismissing it (button, `Esc`, or clicking the backdrop) is remembered in `localStorage`, so it never reopens; a fresh DSH profile shows it once again.

## 0.12.0 — 2026-11-14

- **Password diagnostics**: an SSH failure now shows the server's own reason next to the translated text (for example “SSH 认证失败：… All configured authentication methods failed.”), and the add-workspace dialog gained a **Check password** button that stores the secret and opens a probe connection, so a wrong password is caught before creating the workspace. Password logins also answer `keyboard-interactive` prompts with the same secret, which is what PAM-based servers often ask for.
- **Local SSH credentials**: hosts listed in `~/.ssh/config` without an `IdentityFile` used to require `dsh-ssh-tunnel` for a password. The “Add workspace” dialog now shows them as “Password needed” instead of disabling them, takes the password once, and stores it in the plugin's own `$DSH_HOME/linked-workspace/ssh-credentials.json` (mode `0600`, Host process only). New API `hosts.credentials` (`{ hostId, password?, passphrase?, privateKey?, clear? }`); `hosts.list` entries gained `hasStoredPassword`, and a password typed earlier is reused when the field is left empty.
- **Settings nav icon**: the “Linked workspaces” entry in the settings list now uses the plugin's own stacked-sheets glyph (registered through the host's `settings.section.icon` seat) instead of the default gear.
- **Dialog scrolling (fix)**: a wheel over the “Add workspace” dialog used to scroll the conversation behind it — the SSH host list and the dialog body never moved. The dialog now takes the gesture in the capture phase, scrolls its own scroll areas (host list first, then the body) and never lets the page behind move while it is open.

## 0.11.0 — 2026-11-13

**Breaking change**: Remote workspaces replace remote directories.

- **Remote workspaces (feature)**: sessions run directly in a remote directory without requiring a local copy. The Host creates a placeholder directory for DSH workspace registration, sessions use the `linked_workspace` tool (or `fs.*` APIs with `remoteId`), and local Skills stay accessible. The old read-only "remote directory" mode is removed.
- **Settings UI (feature)**: the settings “Connections” page is now “Linked & remote workspaces” (“Linked workspaces” in the settings nav) with a **Remote workspaces** group — create (host + remote directory + name), open workspace, open directory tree, test connection, rename inline, and remove behind a two-step confirmation.
- **Sidebar (feature)**: a dedicated **Remote workspace directory** tab shows the remote tree without the local pane; files open read-only in the editor. Both tree tabs (linked and remote) register eagerly, so a remote tree opens from settings even while the current session belongs to a linked workspace.
- **Add workspace flow (feature)**: the sidebar “Add workspace” dialog gains a third tab, “Remote workspace”, with steps *SSH connection → remote directory → workspace name*.
- **API changes**: `workspaces.*` methods removed, replaced by `remote_workspaces.*` (list/create/get/update/remove/test). `requireScope` now accepts `linkedId` or `remoteId` (not `workspaceId`). All existing `fs.*` methods work with both linked and remote workspaces. `linked_workspace` resolves remote workspaces by id, placeholder path or name, and reports `kind: "remote"` from `info`.
- **Data persistence**: `remote-workspaces.json` registry (including the SSH host snapshot for display), placeholder directories under `remote-placeholders/<uuid>/`.
- **Fixes**: removing a remote workspace now really deletes its placeholder directory (the code called an unimported `rm`), the host-snapshot refresh no longer calls a non-existent `LinkedStore.updateSnapshot`, and `terminal.open` no longer reads the removed remote-directory scope.
- **Smaller fixes**: a directory-tree tab opened from the start page lists every linked/remote workspace when the current session belongs to none of them (it used to show an empty pane), the tree empty state names workspaces instead of “remote directories”, and “Open directory tree” now closes the settings dialog the way “Open workspace” does. In the add-workspace dialog the local “Create” button no longer starts out disabled (it looked greyed out next to the linked/remote ones); clicking it without a folder now explains what is missing instead of doing nothing.
- **Workspace icons (feature)**: linked workspaces now use a two-link glyph and remote workspaces a display-with-arrow glyph everywhere the plugin renders them — the sidebar workspace row, the sidebar “+” menu, the directory-tree chips and headers, the settings cards and create buttons, and the “Add workspace” dialog tabs.
- **Connection state (feature)**: the sidebar row icon belongs to the plugin, so a dropped SSH connection paints it red (`data-lw-disconnected` + a `#f85149` mask). Hovering the sidebar row reports the state in the host's own hover preview (see below); the settings card, the tree chip and the tree header keep it in their tooltip. The Host now reports a lost connection itself: `RemoteHost` gained an `onLost` hook, `HostPool.noteConnectionLost` stores `{ state: "error", reason: "lost" }`, and the next successful connect clears it.
- **Naming**: the settings nav entry is “Linked workspaces” (was “Connections”) and the page title is “Linked & remote workspaces”; the “Add workspace” tab is plain “Remote workspace”.
- **Hover preview**: the workspace hover card is rendered by the host, so the plugin decorates it after it appears — the connection state becomes one line (“已连接” / “连接已断开” / “未连接”), a remote workspace shows its remote directory instead of the local placeholder, and a linked workspace lists both the remote and the local directory. The row `title` tooltip is gone so the two no longer overlap, and the card's “copy path” label always matches the path it shows.
- **Dark theme**: primary buttons take their label colour from `--dsw-alias-bg-base` (pure black `#000` in the dark theme) instead of a hard-coded `#fff`, so they are no longer white-on-white; the checked switch thumb follows the theme too.
- **Sidebar entries (change)**: the “+” new-tab menu lists only the directory page that matches the session's workspace kind — a linked workspace session offers “Linked Workspace Directory”, a remote workspace session offers “Remote Workspace Directory”, and a plain local workspace offers neither. The entry is hidden through the descriptor's `hidden` flag rather than unregistered, so “Open directory tree” in Settings → Linked workspaces still opens any of them, and opening one from a start tab falls back to listing every workspace of that kind.
- **Optional companion (change)**: `dsh-better-sidebar` is no longer part of the client injection list; it is resolved at runtime instead. Without it the plugin still loads and keeps the settings page, the directory pickers and the `linked_workspace` tools — it simply registers no sidebar pages. Every lookup goes through a `sidebarService()` helper that tolerates a missing service.
- **Plugin name (change)**: the plugin is listed as “Linked & Remote Workspaces” (Chinese “联动与远程工作区”) instead of “Remote Workspaces & Links”.
- Tests: 63 unit tests pass; `test/host-api.mjs` covers `remote_workspaces.*` end to end.

## 0.10.0 — 2026-11-12

Fourth review round: transfer safety, content search, document find and comparison actions.

- **No silent overwrite (fix)**: dropping a file onto a folder that already has that name now asks first — cancel, keep both, or overwrite. `fs.pullToLocal` and `fs.upload` accept `conflict=error|overwrite|unique`; `unique` goes through `uniqueLocalPath` / `remoteUniqueTarget`. Verified by overwriting `REMOTE-OVER` with `LOCAL-OVER` and by creating `same copy.txt` and `overwrite (2).txt`.
- **Transfer and drag fixes**: single-file transfers create missing parent directories (previously `writeFileAtomic … No such file`); same-tree drops point at “Move to…”; dropping a folder shows a direction-specific notice; hovering a folder for 700 ms while dragging expands it.
- **Content search (feature)**: `fs.grep` searches file contents — the local scan is bounded to 1 MB per file, 2000 files, 8 MB and 5 s; the remote side runs `grep -rIl … | head`. The search bar switches between “File name” and “Content” modes; `fs.search` stays a filename search (now documented, and the placeholder was corrected).
- **Document find (feature)**: the Markdown document pane supports Ctrl/Cmd+F with a counter, next/previous and Escape; it is read-only (replace remains in the text editor).
- **Compare actions (feature)**: comparison rows can be pushed to the remote side or pulled to the local side; the dialog notes a missing local folder and per-side truncation, closes when a row is opened, and derives the local path separator instead of hardcoding `\`.
- **Queue retry (feature)**: failed transfer-queue items gain “Retry”.
- **Workspace registration (feature)**: when a link has no `workspaceId`, settings offers “Register workspace” (`linked.update` with `ensureWorkspace: true`).
- **Smaller fixes**: the find counter is announced (`aria-live`), Escape closes the find bar from the replace field, and the editor status bar no longer shows a pointless `Ctrl+S` keycap.
- Tests: 63 unit tests pass; `test/host-api.mjs` passes 28 steps.
## 0.9.0 — 2026-11-12

Third review round: in-editor editing, local/remote comparison and drag-and-drop, plus refresh behaviour.

- **Find and replace (feature)**: `Ctrl/Cmd + F` opens an in-editor bar with a case-sensitive toggle, previous/next, a match counter, replace and replace all. Matching stops at 5000 hits and the counter shows `5000+` when more exist; replace-all still edits the whole document (6000 replacements verified).
- **Terminal in a directory (feature)**: the tree context menu gains “Open terminal here” for folders. `terminal.open` accepts an optional `path`, validated to stay inside the linked workspace, and starts the shell in that directory (verified with a real `ssh -t … "cd <dir> && exec bash -l"` process).
- **Filter in the path pickers (feature)**: the local and remote directory pickers filter already-loaded entries while typing, with an empty-state hint.
- **Local/remote comparison (feature)**: `fs.compare` compares a remote directory with its local counterpart and returns only-local / only-remote / changed entries (size differs, or mtime differs by more than 2 s), capped at 4000 files, depth 12 and 200 rows per group with a `truncated` flag. The dialog lists the three groups; clicking a row opens it.
- **Multi-select and batch actions (feature)**: Ctrl/Cmd-click toggles a row, Shift-click extends the selection; the context menu offers “Transfer selected (N)” and “Delete selected (N)” with a confirmation dialog, and per-item errors are aggregated (a file deleted outside the app reports “path does not exist” while the others are removed).
- **Drag and drop (feature)**: drag rows between the local and remote trees (a remote file is copied through `fs.pullToLocal`, a local file through `fs.upload`), and drop OS files onto either tree (`fs.upload` / `local.import`; up to 50 files, 64 MB each). If the browser hides file paths, or a remote folder is dropped onto the local tree, a notice explains the limitation instead of failing silently.
- **Refresh throttling**: the 4-second tick now refreshes each directory at most every 15 seconds and pauses while the page is hidden (measured intervals 18–19 s), so a large tree no longer re-lists on every tick.
- **Unsaved-changes guard**: a dirty editor registers `beforeunload`, so reloading or closing the window asks for confirmation.
- **Refresh keeps loaded rows**: a silent refresh merges the first page with already-loaded rows instead of truncating back to 500 (or 5000); a 5500-entry directory stayed at 5522 rendered rows across refresh cycles.
- **Search truncation**: results over the 200-row cap now show “showing the first 200 matches” instead of dropping the flag.
- **Load-more and counter fixes**: “Load more (0 left)” disappears once everything is loaded; the find counter reports `5000+` instead of pretending the document has exactly 5000 matches.
- Review note: two previously reported issues (no context menu in the right-sidebar tree, hidden-file toggle not refreshing expanded folders) were re-tested and could not be reproduced; neither was changed.

## 0.8.3 — 2026-11-11

Second review round: follow-ups to the 0.8.2 paging and preview work.

- **Preview overlay (medium)**: the sanitizer now strips inline `style` attributes as well. A document containing `<div style="position:fixed;inset:0;z-index:99999;background:#fff">` used to cover the whole DSH window and could impersonate a login page (click-jacking / phishing without any script).
- **Paging survives refresh (medium)**: the local tree refreshes every 4 seconds; it now re-requests only the number of entries already loaded instead of resetting to the first page, so “Load more” results no longer disappear after up to 4 s.
- **Paging offset with hidden files (medium)**: “Load more” uses the raw server offset, so with hidden files toggled off entries are neither duplicated (200 duplicates before) nor skipped; the remaining count follows the same offset.
- **Directory listing cache (medium)**: `fs.list` caches a listing for 5 seconds, so paging a huge directory reads it once instead of re-running a full `listDir` (20,000 entries: ~10.4 s per call). Writes, mkdir, rename, move, delete, copy and transfers invalidate the cache, and `limit` is clamped server-side to 1..5000.
- **Partial copy cleanup (low)**: if a directory copy fails midway (for example on a >64 MB file), the partial target is removed and the error is `FS_INCOMPLETE`; `FS_TOO_LARGE` now only means an actual size cap.
- **Connection reuse (low)**: `HostPool` keys in-flight connects by host *and* authority, so an address change cannot attach an old connection to a new request; a connection replaced while connecting is disposed instead of leaked, and `setHosts` clears stale pending entries.
- **Right-sidebar requests (low)**: the linked-workspace tree source de-duplicates in-flight loads instead of sending the same request twice.
- **Large pickers and PDF export (low)**: the local/remote directory pickers render at most 500 entries plus a “type the path directly” note; markdown-to-PDF export stops after 999 name suffixes with an explicit error instead of looping forever.
- **Tests**: fixed two self-inconsistent assertions in `test/host-api.mjs` (a folder left behind made a later create return 409, and an already-existing folder was expected to answer 400); the suite now passes all 28 steps.

## 0.8.2 — 2026-11-11

Three-day review round: security, data-integrity and large-directory fixes.

- **Document preview XSS (high)**: the preview sanitizer now normalizes control characters, whitespace and zero-width characters before checking a URL scheme, so `jav\tascript:` links (and `vbscript:`, `file:`, `blob:`, `data:text/html`) can no longer run in the GUI. Only `http(s)`, `mailto`, `tel`, relative URLs and bitmap `data:image/*` sources are kept; SVG data URLs stay blocked.
- **Mirror containment on Windows**: `realpathSync.native` is used for the containment check, so a directory junction can no longer make `.remote` (or a mirrored file) point outside the workspace. Linked `.local`/`.remote` entries that are themselves links are removed as links, never followed.
- **No silent truncation when copying**: copying a remote file larger than 64 MB, or reading one incompletely, now fails with an explicit error instead of writing a truncated copy. The `linked_workspace` read tool no longer mirrors a truncated payload into `.remote`.
- **Large local files**: `local.read` reads only the requested head of the file instead of loading the whole thing into memory, so peeking at multi-gigabyte files no longer allocates them (or fails with `ERR_FS_FILE_TOO_LARGE`).
- **Non-empty directory delete from the tool**: `linked_workspace` `delete` now removes directories recursively, matching the UI, instead of failing on SFTP `rmdir`.
- **Paged directory listings**: `fs.list` and `local.list` return `limit`/`offset` with `total` and `hasMore` (default 500, max 5000); both trees render a “Load more (N left)” row. A 20,000-entry folder no longer freezes the UI (it used to render all 20,012 rows).
- **Deep sync trees**: the mirror sync marks a job truncated when it stops at the depth limit, instead of reporting success with missing files.
- **Accessibility**: visible `:focus-visible` rings for tree rows, inputs, buttons and tabs; `role="treeitem"`/`aria-level`/`aria-selected`/`aria-expanded` on tree rows with ←/→ collapse/expand; the add-workspace dialog focuses its first field, traps Tab, and closes on Escape.
- **Excel preview honesty**: `read_xlsx` reports `totalRow`/`totalCol`/`truncated`, and the grid notes when it shows only the first 200 rows × 40 columns or the first 20 worksheets.
- **Build and host fixes**: the client build fails loudly when a `src/parts/*` file is missing; the dead branch in `linked.update` is gone; `HostPool` reuses one in-flight connection per host instead of leaking a duplicate on concurrent first connects.

Earlier unreleased work included in this version:

- Fixed linked-directory context-menu creation on both the remote and local trees: New folder and New file are direct menu actions, so the scrollable menu no longer clips the creation submenu.
- CSV, HTML, SVG and other preview formats now create ordinary empty files; only Markdown, PDF, DOCX, XLSX and PPTX use document templates.
- Creation keeps the name dialog open on failure, displays the error and prevents repeated submissions while pending. New files and folders reject existing names with HTTP 409 instead of replacing or silently reusing them, on both remote and local trees.

## 0.8.1 — 2026-11-09

- **Image zoom**: the image preview gains zoom-out/zoom-in buttons, a percentage readout, “Fit to window” and “1:1” controls, plus `Ctrl/Cmd + wheel` zoom.
- **HTML preview**: `.html` and `.htm` files now render in a sandboxed iframe in the content panel. Scripts are disabled; the status bar notes this.

## 0.8.0 — 2026-11-09

- **Image previews**: PNG/JPG/GIF/WebP/BMP/ICO/AVIF/SVG now render in the content panel for both remote and local files (`media.read` / `local.media`, 24 MB cap).
- **CSV/TSV table view**: CSV and TSV files open in a table by default with a Table/Source toggle. The source view keeps editing, syntax highlighting, and save; tables are capped at 1000 rows and 80 columns.
- **Move files and folders**: the directory context menu gains "Move to…" for remote and local entries. A directory picker chooses the destination inside the same tree; the plugin rejects collisions, moving a folder into itself, moving the workspace root, and moving a file with unsaved edits.
- New host APIs `media.read`, `fs.move`, `local.media`, `local.move`; `FS_EXISTS` now maps to HTTP 409.

## 0.7.0 — 2026-11-09

- **VSCode-like tree interaction**: single-click a folder to expand/collapse and single-click a file to open it. A single-click preview tab is replaced by the next file; double-click pins the tab so later single clicks do not overwrite it. Double-clicking a folder keeps it expanded.
- **Terminal shortcuts in the directory toolbar**: one button opens a system terminal at the current remote directory (via `ssh`), and linked workspaces get a second button for the local directory.
- **Keyboard shortcuts**: `Ctrl/Cmd+S` save, `Ctrl/Cmd+W` close tab, `Ctrl+Tab` / `Shift+Ctrl+Tab` cycle tabs, `Ctrl/Cmd+B` toggle the directory panel, `Ctrl/Cmd+Shift+F` file search.
- **Unsaved-close prompt**: closing a dirty tab now offers Save / Discard / Cancel instead of silently losing edits.
- **Auto save setting**: Settings → Connections → Editor behavior adds an auto-save switch; when enabled, edits are saved about one second after typing stops. Default remains off.

## 0.6.2 — 2026-11-05

- Fixed Markdown/document JSON transport failing with a Windows GBK codec error for characters such as the superscript minus (U+207B); the Python bridge now emits UTF-8/ASCII-safe JSON and configures UTF-8 stdout.
- PDF files now load lazily: only the current page is rendered; other pages are fetched on demand (`docs.pdfPage`), and a large PDF is downloaded/opened once and cached. This removes the long “加载中” hang on large (30 MB+) PDFs.
- PDF page navigation, rotation, deletion and metadata remain available.

## 0.6.1 — 2026-11-05

- Fixed the linked-workspace directory tab disappearing for a new or blank linked-workspace session: the client session store is now consulted for cwd/workspaceId before falling back to session.info, so the tab and the start-page option are registered immediately when the workspace session opens.
- Availability also matches the linked record workspaceId, not only the local path.

## 0.6.0 — 2026-11-05

- **Document editing in the content panel** for Markdown, PDF, DOCX, XLSX and PPTX, on both local and remote files.
  - Markdown: raw editing, rendered preview, export to PDF.
  - DOCX: paragraph and table text editing (styles are preserved at paragraph level; rich inline formatting may be simplified).
  - XLSX: sheet tabs and editable cell grid; formulas and untouched styles are preserved.
  - PPTX: slide navigation and text-frame editing.
  - PDF: page navigation, rotate/delete page, title/author metadata; page images are rendered by PyMuPDF.
- New document files can be created from the directory context menu (`.md`, `.pdf`, `.docx`, `.xlsx`, `.pptx`).
- A small Python bridge (`scripts/doc_tool.py`) implements the format-specific read/write/create operations. Python 3 with `python-docx`, `openpyxl`, `python-pptx` and `PyMuPDF` is required for Office/PDF operations; Markdown works without them.
- Runs on both local folders and remote linked/directories (remote files are downloaded, processed and uploaded atomically).

## 0.5.13 — 2026-11-05

- The linked-workspace directory panel can now be resized by dragging the divider; double-click the divider to reset to 300 px. The width is persisted.
- The local directory tree now refreshes silently every 4 seconds (and on window focus), so newly created local subdirectories appear without a manual refresh; expanded folders are reloaded in place.

## 0.5.12 — 2026-11-04

- Published as **dsh-linked-workspace** on npm (public).
- Added the `v*` tag release workflow: it verifies the tag against `package.json`, skips an already-published version, and otherwise publishes to npm with provenance.
- Added repository metadata, `dsh-plugin` topic, and marketplace submission files.

## 0.5.11 — 2026-11-04

- Documentation: added an **English README** (`README.en.md`) with language links; refreshed stale Chinese README details (read-only remote directories, bidirectional transfer, local-workspace form, lazy `.local`).

- **Fixed remote directory file viewing**: read-only tabs now render the file content (gutter, syntax colors, status bar with 只读 chip) instead of only showing a “只读” message. Binary/oversized files still show the read-only notice.
- **Fixed Settings → 连接 open actions**: “打开工作区” now navigates to the linked workspace and closes settings; remote directory “打开” now opens the remote-directory tab (was opening the linked tab type) and closes settings. Tab metadata pins the requested linked workspace / remote directory.
- Save keys remain disabled in read-only views.

## 0.5.10 — 2026-11-04

- The add-workspace **本地工作区** tab now behaves like the linked tab: the local directory is an input plus a **浏览…** button, and the directory picker opens only after clicking browse (picking a folder collapses it again).
- Removed the **打开右侧栏** button from Settings → 连接.

## 0.5.9 — 2026-11-04

- Ctrl+O / add-workspace linked flow: the inner card no longer renders its own 取消/添加联动工作区 buttons; the modal footer now shows **取消 + 创建**.
- Settings: the linked action is now **创建联动工作区**; its form title is **创建联动工作区** and the submit button is **创建**.
- Settings: adding a remote directory now submits with the **添加** button.

## 0.5.8 — 2026-11-04

- Add-form titles now match the action: **添加联动工作区** / **添加远程目录** instead of the generic 添加工作区.
- The Ctrl+O / add-workspace flow's first tab is renamed **本地工作区**; it now has a real form with **1. 本地目录** and **2. 工作区名称** (directory picker no longer closes the flow on pick; the footer creates the workspace).
- New host API `localWorkspace.create` registers a plain local DSH workspace by path + optional name.
- Tests: host API suite now 24 steps (localWorkspace.create).

## 0.5.7 — 2026-11-04

- Adding a **linked workspace** now locks the form to linked mode: no “远程目录 / 联动工作区” switch inside the add card (both settings and the Ctrl+O directory flow).
- Adding a **remote directory** locks the form to remote mode: no linked switch and **no workspace-name field**; the workspace name is derived from the path.
- Existing name field remains for linked workspaces, where it titles the DSH workspace.

## 0.5.6 — 2026-11-04

- Wording: the direct-remote section now reads **直接浏览远端目录（只读）**.
- **Bidirectional transfer**: the linked-workspace transfer button/context menu works for both sides. Remote → local copies only into the local `.remote` directory; local → remote preserves the path relative to the linked local root. The queue records the direction.
- **No eager `.local`**: creating or updating a linked workspace no longer creates `.local` (or `.remote`); plugin metadata is created lazily only when mirror sync needs it.
- **Local path picker supports all drives**: `local.browse` returns Windows drive roots and the browser shows C:/D:/E: chips; this also fixes adding normal local workspaces and linked local folders on non-C drives.
- **Remote breadcrumb**: no more doubled leading slash (//home → /home).
- Tests: host API suite still 23 steps (drive roots, local→remote transfer, no eager `.local`).

## 0.5.5 — 2026-11-04

- The right-sidebar start page now offers **联动工作区目录 only for sessions of a linked workspace**, and the opened panel is bound to that session's own linked workspace (never another one). Non-linked sessions no longer register the linked tab at all (dynamic registration via `session.info`).
- **远程目录** is a separate tab type, offered in every session as soon as at least one remote directory is configured; it is **read-only** — tree browsing, file viewing, download/copy path/properties, no editing, no transfer/rename/delete/new actions. Only linked-workspace tabs are editable.
- The empty remote-directory wording is now **还没有远程目录**.
- Host API `session.info` (sessionId → cwd/running) added for the dynamic tab availability.
- Tests: host API suite still 23 steps (now also checks `session.info`).

## 0.5.4 — 2026-11-04

- Hidden files are **shown by default** when the linked-workspace directory opens (including `.local`/`.remote`), and the directory panel is open by default; the eye button still hides them.
- Internal file tabs no longer show a file-type icon for either remote or local files (only the file name).
- The internal editor header (path, reload/save buttons) is removed; saving stays on Ctrl/Cmd+S. Unsaved changes now show as a small gray dot in front of the file name in the tab strip.

## 0.5.3 — 2026-11-04

- **Theme families (9 cards)**: GitHub, Solarized, One, Dracula, Monokai, Nord, VS Code, Xcode and Catppuccin each keep both a light and a dark variant on one card; the preview follows the selected mode (System follows the DSH light/dark scheme). The three mode cards no longer carry preview strips.
- **Workspace layout**: the linked-workspace directory is now a fixed **right-side panel** (never its own tab) with a toolbar button to show/hide it. Between the conversation and that panel sits the **file content panel** with its own internal tabs; with nothing open it shows the “打开文件 / 从工作区目录树中选择文件” placeholder.
- **Local files are editable in the content panel** via new `local.read`/`local.write` host APIs; local file tabs show no icon and no longer depend on the native editor.
- Clicking a tree row still only selects; double-click expands a folder or opens a file in the internal content panel while the directory panel stays visible.
- Tests: host API suite now 23 steps (local read/write + theme-family settings).

## 0.5.2 — 2026-11-04

- **Local tree hidden toggle**: `.local`/`.remote` are no longer filtered unconditionally; the show/hide-hidden-files button now governs both the remote and the local tree (showing the linkage directories when enabled).
- **Single click selects, double click opens**: tree rows select on one click; double-click expands folders or opens files. Files open as a background tab (via `reveal: false` + re-activating the directory tab), so the panel keeps showing the linked-workspace directories until the new tab is clicked.
- **Theme distinction**: the three mode cards now carry light/dark preview strips (system is split), and every specific theme shows a 浅色/深色 badge; light themes render with their true light palette (verified GitHub Light / Xcode Light).
- **Settings buttons swapped**: 添加联动工作区 now precedes 添加远程目录.
- Toolbar transfer-file and show-hidden-files buttons remain as in 0.5.1.

## 0.5.1 — 2026-11-04

- **Editor theme modes**: 系统 / 浅色 / 深色, default **系统**. System follows the current DSH light/dark theme; Light/Dark force the matching palette; the specific-theme grid is still available and picking one switches to its mode.
- **Running workspace icon**: linked-workspace rows whose local directory currently owns a running Session turn **blue** (host reads running Session cwds via the session controller; the client refreshes the icon styles every 5 s).
- **Local skills bridge**: linked sessions run in the local directory, so locally installed skills (user + project) stay available. New tool `linked_skills` (list/read) and host APIs `skills.list` / `skills.read` expose them; the prompt section explicitly says not to install skills into the remote project. The earlier transfer-file/hidden-file toolbar buttons remain.
- Host API `linked.list` now returns `running` per link; `settings` carries `editorThemeMode`.
- Tests: host API suite 22 steps (local skill discovery/read + running flag included).

## 0.5.0 — 2026-11-04

- **GitHub Light is the default editor theme.** Settings written by older versions that still carry the old implicit dark default are migrated once; an explicitly chosen theme is kept.
- **Mirror sync is opt-in and defaults off.** Existing records created under the old default are switched off once; when enabled, the first check starts immediately and a background consistency check then runs every five minutes (downloads changed/missing files, removes mirror files whose remote counterpart disappeared, skips unchanged files via the manifest, per-file timeout, cancel on demand).
- **Context menu in the directory panel** (right-click a file, folder or root row): transfer the selection to `.remote`, download to the OS Downloads folder, transfer queue, open, edit in Notepad, copy/paste, copy path, rename, delete, change permissions, new folder/file, properties. The transfer queue runs one SFTP transfer at a time with live state.
- **Toolbar additions**: a transfer button for the selected remote file/folder, a show/hide-hidden-files toggle, plus the existing tree modes, search, open-with menu and refresh.
- **Several remote files can be open in separate tabs at once** (12 hidden page kinds act as file slots; reopening the same file focuses its tab, closing it frees the slot).
- The settings page title is now **连接与联动工作区** / Connections & Linked Workspaces.
- New host APIs: `fs.transfer`, `fs.download`, `fs.edit`, `fs.copy`, `fs.chmod`, recursive `fs.delete`, `local.stat/rename/delete/copy/newFile/chmod/edit`.
- Tests: host API suite now 21 steps (transfer/download/copy/chmod/recursive delete included).

## 0.4.0 — 2026-11-03

- Sidebar tab renamed **联动工作区目录**: for a linked workspace the panel shows the remote tree on top and the local tree below (root row "所有文件"); clicking a file opens a new tab, the directory panel stays in place.
- Toolbar: **切换文件树** (所有文件 / 已更改的文件 / 所有更改 via git status on both sides), **在文件中搜索** (remote `find` + local walk, debounced), **打开选项菜单** (editor / system default app / copy path) and refresh. The chosen open mode is persisted in settings.
- Linked workspace rows now show a real link icon instead of the "⇄" title prefix: the host strips the old prefix from existing workspaces and the client replaces the folder glyph via a scoped stylesheet (documented safe degradation).
- **Sync no longer times out**: `linked.sync` now starts a background job with progress polling (`linked.syncStatus` / `linked.syncCancel`), skips unchanged files via a mirror manifest, excludes VCS/dependency directories, stops at the caps and uses a per-file timeout. The settings card shows live progress and a cancel action.
- Host additions: `RemoteHost.exec`, `git.status`, `fs.search`, `local.list`, `fs.openExternal`, `local.openExternal`, plus `fileOpenMode` in settings.
- Tests: 10 new git/search tests (local temp repos + read-only remote checks); host API suite now 20 steps.

## 0.3.0 — 2026-11-03

- Renamed the plugin from `dsh-remote-workspace` to **`dsh-linked-workspace`** (bundle row id `linked-workspace-ui`, HTTP route `/dsh-linked-workspace/api`, client module id `dsh-linked-workspace`).
- Data directory renamed from `$DSH_HOME/remote-workspace` to `$DSH_HOME/linked-workspace`; the first start after the upgrade migrates the old directory (rename, copy fallback) so existing remote directories, linked workspaces, settings and trusted host keys survive.
- Environment knob renamed to `DSH_LINKED_WORKSPACE_HOME` (the old `DSH_REMOTE_WORKSPACE_HOME` still works).
- Settings section id is now `linked-workspaces` (nav label unchanged: 连接 / Connections).
- Tabs persisted before the rename keep the old type ids; hidden legacy aliases (`dsh-remote-workspace`, `dsh-remote-workspace:file`) restore them after a page reload instead of showing an empty view.

## 0.2.0 — 2026-11-03

- **Linked workspaces** (local ⇄ remote): the sidebar/hero "add workspace" hole now offers a local folder or a linked workspace. Creating one writes `.local/linked.json` + `.local/session/`, optionally `.remote/`, registers a real DSH workspace titled `⇄ <name>`, and exposes the `linked_workspace` agent tool (list/info/list_dir/read/write/replace/stat/mkdir/rename/delete/sync) plus a system-prompt section so sessions edit remote files directly.
- **Editor themes**: 10 built-in themes (GitHub Dark/Light, One Dark, Dracula, Monokai, Nord, Solarized Dark/Light, VS Code Dark+, Xcode Light) selectable in Settings → Connections; the remote editor background/text/gutter/selection/token colors follow the choice.
- **Syntax highlighting**: a dependency-free tokenizer powers an overlay highlighter in the remote editor (strings, comments, keywords, numbers, functions…), with a plain-text fallback for very large files.
- **Split workbench**: the sidebar tab is now a split view — remote directory tree on the left, editor on the right; files open in place, with "open in tab" as an escape hatch. Tab renamed to 远程目录 / Remote Directory.
- **File-type icons**: colored glyph icons per extension and well-known file names, plus a distinct link icon for linked workspaces (sidebar group, cards, tree).
- **Settings → Connections** reorganized into editor theme / linked workspaces / remote directories, with mirror toggle + sync, safe removal options, and local directory browsing (system picker included).
- Host: `settings.get/update`, `local.browse/mkdir`, `linked.create/list/update/remove/sync`; every `fs.*` method now accepts `linkedId` as well as `workspaceId`; reads/writes of linked workspaces mirror into `.remote` and every write is atomic.
- Build: `src/client.js` + `src/parts/{themes,highlight,file-icons}.js` are inlined by `scripts/build-client.mjs` into `lib/client.js`.

## 0.1.0 — 2026-11-03

First release.

- Settings → **连接** page: list, test, open and remove remote workspaces; an
  `添加工作区` flow that picks an existing SSH connection and a remote
  directory (with a remote directory browser).
- Sidebar (dsh-better-sidebar) pages: a lazy remote file tree per workspace and
  an editor tab with line numbers, dirty marker, `Ctrl/Cmd+S`, conflict
  detection, binary/large-file read-only protection and a UTF-8/LF/CRLF status
  bar.
- Host: JSON API on the DSH web server, persisted workspace registry, one SSH
  connection per host, SFTP reads/writes with atomic replace, path containment,
  8 MB save cap, trust-on-first-use host-key pinning.
- Host discovery reuses the `dsh-ssh-tunnel` SSH Manager store and
  `~/.ssh/config`; credentials never cross the client boundary.
- zh/en UI following the DSH locale; DSH theme tokens only.
