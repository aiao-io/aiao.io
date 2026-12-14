import assert from 'node:assert/strict';
import { mkdir, mkdtemp, open, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { bundleReferences, checkDist } from './check-dist.mjs';

const indexHtml = `<!doctype html>
<meta content="https://aiao.io/assets/og-brand.png" property="og:image" />
<link href="/assets/logo.svg" rel="icon" />
<script crossorigin src="/assets/index-B5bakIK6.js" type="module"></script>
<link crossorigin href="/assets/index-DXugG4EU.css" rel="stylesheet" />`;

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'aiao-dist-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'assets'));
  await writeFile(path.join(root, 'index.html'), indexHtml);
  for (const file of [
    '404.html',
    '_headers',
    'i18n.js',
    'robots.txt',
    'sitemap.xml',
    'assets/og-brand.png',
    'assets/logo.svg',
    'assets/index-B5bakIK6.js',
    'assets/index-DXugG4EU.css'
  ]) {
    await writeFile(path.join(root, file), 'fixture');
  }
  return root;
}

test('完整产物通过检查并报告文件数', async t => {
  const root = await fixture(t);
  assert.deepEqual(await checkDist(root), { files: 10, largest: indexHtml.length });
});

test('只把带哈希的打包入口当作本次构建的标识', async t => {
  const root = await fixture(t);
  assert.deepEqual(await bundleReferences(root), ['/assets/index-B5bakIK6.js', '/assets/index-DXugG4EU.css']);
});

for (const file of ['index.html', '404.html', '_headers', 'i18n.js', 'robots.txt', 'sitemap.xml']) {
  test(`缺少 ${file} 时阻止发布`, async t => {
    const root = await fixture(t);
    await rm(path.join(root, file));
    await assert.rejects(checkDist(root), error => error.path === path.join(root, file));
  });
}

test('index.html 引用的资源缺失时阻止发布', async t => {
  const root = await fixture(t);
  await rm(path.join(root, 'assets/logo.svg'));
  await assert.rejects(checkDist(root), error => error.path === path.join(root, 'assets/logo.svg'));
});

test('index.html 没有引用 Vite 打包入口时阻止发布（未经构建的源码）', async t => {
  const root = await fixture(t);
  await writeFile(path.join(root, 'index.html'), '<link href="/src/style.css" rel="stylesheet" />');
  await assert.rejects(checkDist(root), /index-\*\.js/);
});

test('单文件超过 Workers 静态资源 25 MiB 限制时阻止发布', async t => {
  const root = await fixture(t);
  const file = await open(path.join(root, 'assets/huge.bin'), 'w');
  await file.truncate(25 * 1024 * 1024 + 1);
  await file.close();
  await assert.rejects(checkDist(root), /assets\/huge\.bin.*25 MiB/);
});
