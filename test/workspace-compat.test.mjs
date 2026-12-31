/**
 * Workspace registry compatibility: DSH 0.4 workspaces carry their directory in
 * `environments` (defaultEnvironmentId → mainDirectory), older builds in `path`.
 *
 *   node --test test/workspace-compat.test.mjs
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../lib/index.js'

function boot(registry) {
  const routes = []
  const services = {
    workspaceRegistry: registry,
    workspaceController: { rename: async () => {} },
    tools: { register: () => () => {} },
    systemPrompt: { section: () => () => {} },
    workingDirectory: { ensure: async () => process.cwd() },
    sessionController: { cwd: '', async list() { return { items: [] } } },
  }
  const ctx = {
    ...services,
    effect(callback) { return callback() },
    on() { return () => {} },
    get(name) { return services[name] },
    webServer: { register(route) { routes.push(route); return () => {} } },
  }
  apply(ctx)
  const route = routes.find((entry) => entry.path === '/dsh-linked-workspace/api')
  return async function call(method, params) {
    const payload = Buffer.from(JSON.stringify({ method, params: params || {} }))
    const request = {
      method: 'POST',
      url: '/dsh-linked-workspace/api',
      headers: { host: '127.0.0.1:7113' },
      async *[Symbol.asyncIterator]() { yield payload },
    }
    const response = {
      status: 0,
      chunks: [],
      headersSent: false,
      writeHead(status) { this.status = status; this.headersSent = true; return this },
      end(chunk) { if (chunk !== undefined) this.chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))) },
      destroy() {},
    }
    await route.handler(request, response)
    return { status: response.status, body: JSON.parse(Buffer.concat(response.chunks).toString('utf8')) }
  }
}

test('0.4.0 workspace: path comes from the default environment, not workspace.path', async () => {
  const home = mkdtempSync(join(tmpdir(), 'dsh-lw-compat-'))
  process.env.DSH_LINKED_WORKSPACE_HOME = home
  const mainDir = mkdtempSync(join(tmpdir(), 'dsh-lw-compat-ws-'))
  const createdDir = mkdtempSync(join(tmpdir(), 'dsh-lw-compat-new-'))
  const environments = new Map([['env-1', mainDir], ['env-2', createdDir]])
  const workspaces = [{ id: 'ws-1', title: 'existing', defaultEnvironmentId: 'env-1', sessionIds: ['sess-1'] }]
  const registry = {
    list: () => workspaces.slice(),
    environments: { mainDirectory: (id) => environments.get(id) },
    create: async () => ({ id: 'ws-2', title: 'created', defaultEnvironmentId: 'env-2' }),
    delete: async () => true,
  }
  const call = boot(registry)
  try {
    const scope = await call('linked.sessionScope', { sessionId: 'sess-1' })
    assert.equal(scope.status, 200)
    assert.equal(scope.body.data.cwd, mainDir)
    const created = await call('localWorkspace.create', { path: createdDir, name: 'created' })
    assert.equal(created.status, 200)
    assert.equal(created.body.data.workspaceId, 'ws-2')
    assert.equal(created.body.data.path, createdDir)
    assert.equal(created.body.data.title, 'created')
  } finally {
    rmSync(createdDir, { recursive: true, force: true })
    rmSync(mainDir, { recursive: true, force: true })
    rmSync(home, { recursive: true, force: true })
  }
})

test('legacy workspace: workspaces carrying path directly keep working', async () => {
  const home = mkdtempSync(join(tmpdir(), 'dsh-lw-compat-'))
  process.env.DSH_LINKED_WORKSPACE_HOME = home
  const mainDir = mkdtempSync(join(tmpdir(), 'dsh-lw-compat-old-'))
  mkdirSync(join(mainDir, 'child'), { recursive: true })
  const workspaces = [{ id: 'ws-old', title: 'old', path: mainDir, sessionIds: ['sess-old'] }]
  const registry = {
    list: () => workspaces.slice(),
    create: async () => workspaces[0],
  }
  const call = boot(registry)
  try {
    const scope = await call('linked.sessionScope', { sessionId: 'sess-old' })
    assert.equal(scope.status, 200)
    assert.equal(scope.body.data.cwd, mainDir)
    const created = await call('localWorkspace.create', { path: mainDir, name: 'old' })
    assert.equal(created.status, 200)
    assert.equal(created.body.data.path, mainDir)
  } finally {
    rmSync(mainDir, { recursive: true, force: true })
    rmSync(home, { recursive: true, force: true })
  }
})
