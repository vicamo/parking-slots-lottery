import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  readdir,
  rm,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assemblePages, validateTag } from '../scripts/assemble-pages.js';

test('preserves versions and dev, promotes only newer stable versions, reuses retries', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'parking-pages-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const build = join(root, 'build'),
    archive = join(root, 'archive');
  await mkdir(build);
  const read = (path) => readFile(join(archive, path), 'utf8');
  await writeFile(join(build, 'index.html'), 'development');
  await assemblePages(build, archive);
  assert.equal(await read('dev/index.html'), 'development');
  assert.match(await read('index.html'), /No stable version/);
  assert.ok(!(await readdir(archive)).includes('versions'));

  await writeFile(join(build, 'index.html'), 'release 0.3');
  await writeFile(join(build, 'old.css'), 'old asset');
  await assemblePages(build, archive, 'v0.3.0');
  assert.equal(await read('index.html'), 'release 0.3');
  assert.equal(await read('versions/v0.3.0/index.html'), 'release 0.3');
  await writeFile(join(build, 'index.html'), 'new development');
  await assemblePages(build, archive);
  assert.equal(await read('index.html'), 'release 0.3');
  assert.equal(await read('dev/index.html'), 'new development');
  await assemblePages(build, archive, 'v0.3.0');
  assert.equal(await read('versions/v0.3.0/index.html'), 'release 0.3');

  await rm(join(build, 'old.css'));
  await writeFile(join(build, 'index.html'), 'release 0.10');
  await assemblePages(build, archive, 'v0.10.0');
  assert.equal(await read('index.html'), 'release 0.10');
  await assert.rejects(read('old.css'), { code: 'ENOENT' });
  assert.equal(await read('versions/v0.3.0/old.css'), 'old asset');
  await writeFile(join(build, 'index.html'), 'older release');
  await assemblePages(build, archive, 'v0.4.0');
  assert.equal(await read('index.html'), 'release 0.10');
  assert.equal(await read('versions/v0.4.0/index.html'), 'older release');
  assert.equal(await read('dev/index.html'), 'new development');
});

test('rejects unsafe tags and reserved output paths', async (t) => {
  for (const tag of [
    '../main',
    'main',
    'v1.2.3/../../dev',
    'v01.2.3',
    'v1.2.3-rc.1',
  ])
    assert.throws(() => validateTag(tag));
  validateTag('');
  validateTag('v1.2.3');
  const root = await mkdtemp(join(tmpdir(), 'parking-pages-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const build = join(root, 'build');
  await mkdir(build);
  await writeFile(join(build, 'index.html'), 'test');
  await mkdir(join(build, 'versions'));
  await assert.rejects(assemblePages(build, join(root, 'archive')), /reserved/);
});
