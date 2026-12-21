import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function validateTag(tag) {
  if (tag && !/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag))
    throw Error('Release tag must be a stable vMAJOR.MINOR.PATCH version');
}
function newer(a, b) {
  if (!b) return true;
  const av = a.slice(1).split('.').map(BigInt);
  const bv = b.slice(1).split('.').map(BigInt);
  for (let i = 0; i < 3; i++) {
    if (av[i] !== bv[i]) return av[i] > bv[i];
  }
  return false;
}
export async function assemblePages(build, archive, tag = '') {
  validateTag(tag);
  await readFile(join(build, 'index.html'));
  await mkdir(archive, { recursive: true });
  let state = { latest: null, rootEntries: [] };
  try {
    state = JSON.parse(
      await readFile(join(archive, '.pages-state.json'), 'utf8'),
    );
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const reserved = new Set([
    '.git',
    'dev',
    'versions',
    '.pages-state.json',
    '.nojekyll',
  ]);
  const entries = await readdir(build);
  if (entries.some((name) => reserved.has(name)))
    throw Error('Build contains a reserved Pages path');
  const copyBuild = async (destination) => {
    await mkdir(destination, { recursive: true });
    for (const name of entries)
      await cp(join(build, name), join(destination, name), { recursive: true });
  };
  if (tag) {
    const versions = join(archive, 'versions');
    await mkdir(versions, { recursive: true });
    // Published version directories are immutable; retries reuse the stored build.
    if (!(await readdir(versions)).includes(tag))
      await copyBuild(join(versions, tag));
    if (newer(tag, state.latest)) {
      for (const name of state.rootEntries) {
        if (
          reserved.has(name) ||
          name.includes('/') ||
          name.includes('\\') ||
          name === '..'
        )
          throw Error('Invalid root entry');
        await rm(join(archive, name), { recursive: true, force: true });
      }
      const versionBuild = join(versions, tag);
      state.rootEntries = await readdir(versionBuild);
      for (const name of state.rootEntries)
        await cp(join(versionBuild, name), join(archive, name), {
          recursive: true,
        });
      state.latest = tag;
    }
  } else {
    await rm(join(archive, 'dev'), { recursive: true, force: true });
    await copyBuild(join(archive, 'dev'));
    if (!state.latest) {
      await writeFile(
        join(archive, 'index.html'),
        '<!doctype html><html lang="en"><meta charset="utf-8"><title>Parking lottery</title><h1>Parking lottery</h1><p>No stable version has been deployed yet.</p><a href="./dev/">Open the development version</a></html>\n',
      );
      state.rootEntries = ['index.html'];
    }
  }
  await writeFile(join(archive, '.nojekyll'), '');
  await writeFile(
    join(archive, '.pages-state.json'),
    JSON.stringify(state, null, 2) + '\n',
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const [, , build, archive, tag = ''] = process.argv;
  if (!build || !archive)
    throw Error('Usage: node assemble-pages.js BUILD ARCHIVE [TAG]');
  await assemblePages(resolve(build), resolve(archive), tag);
}
