import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createApp } from '../app.js';

test('Một Web Service phục vụ React, tệp tĩnh và API trên cùng origin', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'barberhub-web-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const index = '<!doctype html><html lang="vi"><title>BarberHub</title></html>';
  await writeFile(join(directory, 'index.html'), index);
  await writeFile(join(directory, 'main.js'), 'export {};');
  const origin = 'https://barberhub-test.onrender.com';
  const server = createApp({ frontendDir: directory, clientUrl: origin }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;

  for (const path of ['/', '/dang-nhap', '/quan-ly/lich-hen']) {
    const page = await fetch(base + path, { headers: { Accept: 'text/html' } });
    assert.equal(page.status, 200);
    assert.equal(await page.text(), index);
    assert.equal(page.headers.get('cache-control'), 'no-cache');
    assert.match(page.headers.get('content-security-policy'), /https:\/\/res\.cloudinary\.com/);
  }
  assert.equal(await (await fetch(base + '/main.js')).text(), 'export {};');
  assert.equal((await fetch(base + '/assets/missing.js')).status, 404);
  const health = await fetch(base + '/api/health');
  assert.equal(health.status, 503);
  assert.deepEqual(await health.json(), { status: 'unavailable' });

  const login = candidate => fetch(base + '/api/auth/login', {
    method: 'POST', headers: { Origin: candidate, 'Content-Type': 'application/json' }, body: '{}'
  });
  assert.equal((await login(origin)).status, 400);
  assert.equal((await login('https://khac.example')).status, 403);
});
