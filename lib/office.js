// Convert Office documents to PDF with a headless LibreOffice.
//
// Why a subprocess: the PDF is only a stepping stone — PyMuPDF renders its pages
// for the read-only preview, and a real office engine is the only way to keep
// Word/Excel/PowerPoint layout intact. LibreOffice is started per conversion
// with its own profile directory, because two instances sharing one profile
// block each other and the first one wins.

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const WINDOWS_PATHS = [
  'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
  'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
]

let cachedPath

/** The LibreOffice binary, or '' when this machine has none. */
export function sofficePath() {
  if (cachedPath !== undefined) return cachedPath
  const fromEnv = typeof process.env.DSH_LINKED_WORKSPACE_SOFFICE === 'string'
    ? process.env.DSH_LINKED_WORKSPACE_SOFFICE.trim()
    : ''
  if (fromEnv !== '' && existsSync(fromEnv)) {
    cachedPath = fromEnv
    return cachedPath
  }
  if (process.platform === 'win32') {
    cachedPath = WINDOWS_PATHS.find((item) => existsSync(item)) || ''
    return cachedPath
  }
  const names = process.platform === 'darwin'
    ? ['/Applications/LibreOffice.app/Contents/MacOS/soffice', '/usr/local/bin/soffice']
    : ['/usr/bin/soffice', '/usr/local/bin/soffice', '/snap/bin/libreoffice']
  cachedPath = names.find((item) => existsSync(item)) || ''
  return cachedPath
}

function run(command, args, timeoutMs) {
  return new Promise((resolve, reject) => {
    let child
    try {
      child = spawn(command, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (error) {
      reject(error)
      return
    }
    let stderr = ''
    const timer = setTimeout(() => {
      // LibreOffice ignores SIGTERM on Windows; the tree kill is the only way out.
      try {
        if (process.platform === 'win32') {
          spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
        } else {
          child.kill('SIGKILL')
        }
      } catch (error) {
        /* already gone */
      }
      reject(new Error(`soffice timed out after ${timeoutMs} ms`))
    }, timeoutMs)
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 4000) stderr += chunk.toString('utf8')
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve(stderr)
      else reject(new Error(`soffice exited ${code}: ${stderr.trim().slice(-400)}`))
    })
  })
}

/**
 * Convert one Office document (given as bytes) to PDF.
 * Returns { pdf: Buffer, engine: 'libreoffice' }; throws when nothing can render.
 */
export async function convertOfficeToPdf(bytes, ext, options = {}) {
  const binary = sofficePath()
  if (binary === '') {
    const error = new Error('这台机器上没有 LibreOffice，无法渲染 Office 文档')
    error.code = 'NO_RENDERER'
    throw error
  }
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 120_000
  const work = await mkdtemp(join(tmpdir(), 'dsh-office-'))
  try {
    const source = join(work, `source.${ext}`)
    const profile = join(work, 'profile')
    await writeFile(source, bytes)
    await run(binary, [
      `-env:UserInstallation=file:///${profile.replace(/\\/g, '/')}`,
      '--headless',
      '--norestore',
      '--nologo',
      '--nolockcheck',
      '--nodefault',
      '--convert-to',
      'pdf',
      '--outdir',
      work,
      source,
    ], timeoutMs)
    const pdfPath = join(work, 'source.pdf')
    if (!existsSync(pdfPath)) throw new Error('LibreOffice 没有产出 PDF')
    const pdf = await readFile(pdfPath)
    return { pdf, engine: 'libreoffice' }
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => {})
  }
}
