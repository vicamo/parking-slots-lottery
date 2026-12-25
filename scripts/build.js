import { mkdir, copyFile, cp } from 'node:fs/promises';
await mkdir('dist', { recursive: true });
for (const file of ['index.html', 'annotation.html', 'style.css'])
  await copyFile(file, `dist/${file}`);
for (const dir of ['src', 'examples'])
  await cp(dir, `dist/${dir}`, { recursive: true });
