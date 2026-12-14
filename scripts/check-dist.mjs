import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { runAsCli } from './cli.mjs';

const required = ['index.html', '404.html', '_headers', 'i18n.js', 'robots.txt', 'sitemap.xml'];
const maxFiles = 20_000;
const maxBytes = 25 * 1024 * 1024;

async function assetReferences(root) {
  const html = await readFile(path.join(root, 'index.html'), 'utf8');
  return [...new Set(html.match(/\/assets\/[\w.-]+/g) ?? [])].sort();
}

/** index.html 引用的 Vite 打包入口（文件名带内容哈希），用来识别线上跑的是不是这次构建。 */
export async function bundleReferences(root) {
  return (await assetReferences(root)).filter(reference => /^\/assets\/index-[\w-]+\.(?:js|css)$/.test(reference));
}

/**
 * 发布前检查产物：必需文件齐全、index.html 引用的资源都在、确实经过 Vite 构建，
 * 文件数与单文件大小在 Workers 静态资源限制内（免费计划 20000 个文件，单文件 25 MiB）。
 */
export async function checkDist(root) {
  for (const file of required) await stat(path.join(root, file));
  for (const reference of await assetReferences(root)) await stat(path.join(root, reference));
  const bundles = await bundleReferences(root);
  for (const type of ['js', 'css']) {
    if (!bundles.some(bundle => bundle.endsWith(`.${type}`))) {
      throw new Error(`index.html 没有引用打包后的 /assets/index-*.${type}，产物不是 vite build 的输出`);
    }
  }
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  const files = entries.filter(entry => entry.isFile());
  if (files.length > maxFiles) throw new Error(`Workers 静态资源最多 ${maxFiles} 个文件，当前 ${files.length}`);
  let largest = 0;
  for (const entry of files) {
    const file = path.join(entry.parentPath, entry.name);
    const { size } = await stat(file);
    if (size > maxBytes) throw new Error(`${path.relative(root, file)} 超过 Workers 静态资源单文件 25 MiB 限制`);
    largest = Math.max(largest, size);
  }
  return { files: files.length, largest };
}

await runAsCli(import.meta.url, async ([root = 'dist']) => {
  const { files, largest } = await checkDist(path.resolve(root));
  console.log(`产物检查通过：${files} 个文件，最大 ${largest} 字节`);
});
