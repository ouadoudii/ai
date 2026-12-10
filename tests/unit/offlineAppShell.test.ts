import {createHash, webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {describe, expect, it, vi} from 'vitest';

const origin = 'https://rhythm.example';
const version = 'test-build';
const cacheName = 'rhythm-offline-app-shell-' + version;
const files = {
  '/index.html': '<main>Public app</main>',
  '/boot-recovery.js': '/* public boot script */',
  '/assets/index-test.js': '/* public bundle */',
  '/assets/index-test.css': '/* public styles */',
};
const manifest = Object.entries(files).map(([path, body]) =>
  [path, createHash('sha256').update(body).digest('hex')]
);
const worker = readFileSync('scripts/offline-app-shell.worker.js', 'utf8');

function harness() {
  const listeners = new Map<string, (event: unknown) => void>();
  const entries = new Map<string, Response>();
  const caches = {
    open: vi.fn(async () => ({put: async (url: string, response: Response) => entries.set(url, response)})),
    match: vi.fn(async (url: string) => entries.get(url)),
    keys: vi.fn(async () => [cacheName, 'rhythm-offline-app-shell-previous', 'unrelated-cache']),
    delete: vi.fn(),
  };
  const fetch = vi.fn(async (url: string | {url: string}, _options?: RequestInit) =>
    new Response(files[typeof url === 'string' ? new URL(url).pathname : new URL(url.url).pathname])
  );
  const scope = {
    location: {origin},
    clients: {claim: vi.fn()},
    addEventListener: (name: string, listener: (event: unknown) => void) => listeners.set(name, listener),
  };
  runInNewContext(worker + '\nstartOfflineAppShell(scope, version, manifest);',
    {scope, version, manifest, caches, fetch, Response, crypto: webcrypto});
  function lifecycle(name: string) {
    const waitUntil = vi.fn();
    listeners.get(name)!({waitUntil});
    return waitUntil.mock.calls[0][0] as Promise<void>;
  }
  function request(path: string, options: {method?: string; mode?: string; destination?: string; headers?: HeadersInit} = {}) {
    const respondWith = vi.fn();
    listeners.get('fetch')!({
      request: {method: 'GET', mode: 'same-origin', destination: '', ...options,
        url: new URL(path, origin).href, headers: new Headers(options.headers)},
      respondWith,
    });
    return respondWith.mock.calls[0]?.[0] as Promise<Response> | undefined;
  }
  return {entries, caches, fetch, scope, lifecycle, request};
}

describe('offline app shell', () => {
  it('stores only the exact published files via credential-free, redirect-free requests', async () => {
    const {lifecycle, entries, fetch, caches, scope} = harness();
    await lifecycle('install');
    expect([...entries.keys()]).toEqual(Object.keys(files).map(path => origin + path));
    expect(fetch.mock.calls).toEqual(Object.keys(files).map(path =>
      [origin + path, {credentials: 'omit', redirect: 'error', cache: 'no-store'}]
    ));
    await lifecycle('activate');
    expect(caches.delete.mock.calls).toEqual([['rhythm-offline-app-shell-previous']]);
    expect(scope.clients.claim).toHaveBeenCalledOnce();
  });

  it.each([
    {body: '{"synthetic":"private record"}', status: 200},
    {body: '<form>Sign in</form>', status: 200},
    {body: null, status: 302},
    {body: 'Missing', status: 404},
  ])('leaves the cache unopened when a listed URL returns different bytes or a non-200', async ({body, status}) => {
    const {lifecycle, fetch, caches} = harness();
    fetch.mockResolvedValueOnce(new Response(body, {status}));
    await expect(lifecycle('install')).rejects.toThrow('Offline app shell');
    expect(caches.open).not.toHaveBeenCalled();
  });

  it('uses the network for the root first and falls back only to the cached static document', async () => {
    const {lifecycle, request, fetch, caches} = harness();
    await lifecycle('install');
    fetch.mockResolvedValueOnce(new Response('Synthetic online login response', {status: 401}));
    await expect(request('/', {mode: 'navigate'})).resolves.toHaveProperty('status', 401);
    expect(caches.match).not.toHaveBeenCalled();
    fetch.mockRejectedValueOnce(new TypeError('offline'));
    const offline = await request('/', {mode: 'navigate'});
    expect(await offline?.text()).toBe(files['/index.html']);
    expect(caches.match).toHaveBeenCalledWith(origin + '/index.html', {cacheName});
    const script = await request('/assets/index-test.js', {destination: 'script'});
    expect(await script?.text()).toBe(files['/assets/index-test.js']);
    expect(fetch).toHaveBeenCalledTimes(Object.keys(files).length + 2);
  });

  it('passes through API, auth, private, third-party and unlisted resource requests', () => {
    const {request, fetch, caches} = harness();
    for (const path of ['/api/session', '/login', '/auth/v1/token', '/private', '/?auth=confirmed', '/?']) {
      expect(request(path, {mode: 'navigate'})).toBeUndefined();
    }
    for (const path of ['/assets/upload.js', '/assets/index-test.js?private=1', '/local-ai-worker.js']) {
      expect(request(path, {destination: 'script'})).toBeUndefined();
    }
    expect(request('/assets/index-test.js')).toBeUndefined();
    expect(request('/', {mode: 'navigate', method: 'POST'})).toBeUndefined();
    expect(request('/', {mode: 'navigate', headers: {Authorization: 'Bearer synthetic'}})).toBeUndefined();
    expect(request('/assets/index-test.js', {destination: 'script', headers: {Range: 'bytes=0-9'}})).toBeUndefined();
    expect(request('https://cdn.example/assets/index-test.js', {destination: 'script'})).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
    expect(caches.match).not.toHaveBeenCalled();
  });
});
