import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { bundleReferences } from './check-dist.mjs';
import { runAsCli } from './cli.mjs';

async function get(url) {
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20_000) });
  return { status: response.status, headers: response.headers, body: await response.text() };
}

async function checkOnce(url, bundles, preview) {
  const nonce = randomUUID();
  const home = await get(`${url}?verify=${nonce}`);
  if (home.status !== 200) throw new Error(`${url} 返回 HTTP ${home.status}`);
  const missing = bundles.filter(bundle => !home.body.includes(bundle));
  if (missing.length > 0) throw new Error(`${url} 还不是这次构建，页面里没有 ${missing.join('、')}`);
  if (!home.headers.has('content-security-policy'))
    throw new Error(`${url} 缺少 Content-Security-Policy，_headers 未生效`);
  const noindex = /noindex/i.test(home.headers.get('x-robots-tag') ?? '');
  if (preview && !noindex) throw new Error(`预览 ${url} 缺少 X-Robots-Tag: noindex`);
  if (!preview && noindex) throw new Error(`正式站 ${url} 被标记了 noindex`);
  const unknown = await get(new URL(`__verify-missing-${nonce}`, url).href);
  if (unknown.status !== 404) throw new Error(`未知路径返回 HTTP ${unknown.status}，应为自定义 404 页`);
}

/**
 * 部署后冒烟：首页 200 且引用了这次构建的打包资源（Cloudflare 可能往 HTML 注入统计脚本，所以比对引用而非逐字节），
 * 安全响应头生效，未知路径返回自定义 404；预览必须带 noindex，正式站不能带。
 * 新版本或预览证书生效需要时间，失败会按间隔重试。
 */
export async function verifyDeployment({ url, root, preview, attempts = 10, delayMs = 6_000 }) {
  const bundles = await bundleReferences(root);
  for (let attempt = 1; ; attempt++) {
    try {
      return await checkOnce(url, bundles, preview);
    } catch (error) {
      if (attempt >= attempts) throw error;
      console.log(`第 ${attempt} 次检查未通过：${error.message}`);
      await sleep(delayMs);
    }
  }
}

await runAsCli(import.meta.url, async ([url, mode]) => {
  if (!/^https:\/\//.test(url ?? '')) throw new Error('用法：node scripts/verify.mjs <https 地址> [--preview]');
  const preview = mode === '--preview';
  // 预览域名的通配证书在第一次发布预览后才签发，最多等 5 分钟；之后的预览和正式站几秒内就生效。
  await verifyDeployment({ url, root: path.resolve('dist'), preview, attempts: preview ? 30 : 10, delayMs: 10_000 });
  console.log(`${url} 已在线上运行这次构建`);
});
