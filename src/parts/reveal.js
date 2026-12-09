// Where a reveal has to land in the tree, derived from the path a claim hands
// the panel.
//
// A directory link reveals itself. A file link cannot: the row only exists once
// its folder has been expanded and listed, so the reveal targets the parent and
// the file is opened separately in a tab. Both halves are plain path maths, kept
// here so they can be tested without a browser.

// Parent of `path`, or '' when there is nothing above it (`/`, `C:\`, `C:/`).
export function parentDirOf(path) {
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
export function revealPlan(options) {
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
