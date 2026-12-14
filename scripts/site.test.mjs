import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { unstable_readConfig } from 'wrangler';
import { isDeploymentUrl, previewDomain, previewName, previewUrl, productionUrl, workerName } from './site.mjs';

const config = unstable_readConfig({ config: fileURLToPath(new URL('../wrangler.jsonc', import.meta.url)) });

test('脚本里的 Worker 名与 wrangler.jsonc 一致', () => {
  assert.equal(config.name, workerName);
});

test('正式站走 aiao.io/* 路由，workers.dev 与 Version URL 关闭', () => {
  assert.equal(new URL(productionUrl).host, 'aiao.io');
  assert.ok(config.routes.some(route => route.pattern === 'aiao.io/*' && route.zone_name === 'aiao.io'));
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
});

test('线上已有的自定义域名都写在配置里（wrangler 按整组同步，漏写的会连同 DNS 记录被删除）', () => {
  const domains = config.routes.filter(route => route.custom_domain).map(route => route.pattern);
  assert.deepEqual(domains.sort(), ['aiao.io', 'preview.aiao.io', 'www.aiao.io']);
});

test('预览域名只承载 Preview 流量', () => {
  const route = config.routes.find(item => item.pattern === previewDomain);
  assert.deepEqual(route, { pattern: previewDomain, custom_domain: true, enabled: false, previews_enabled: true });
  assert.deepEqual(config.previews, {});
});

test('PR 编号映射为 pr-<编号> 预览名与固定地址', () => {
  assert.equal(previewName('224'), 'pr-224');
  assert.equal(previewName(7), 'pr-7');
  assert.equal(previewUrl('224'), 'https://pr-224.preview.aiao.io');
});

test('拒绝非正整数 PR 编号，防止拼出任意预览名', () => {
  for (const number of ['0', '-1', '01', '1.5', '224/../main', '224\n', '', undefined, 'abc']) {
    assert.throws(() => previewName(number), /PR 编号/);
  }
});

test('只接受本 PR 在预览域名下的单次部署地址', () => {
  assert.ok(isDeploymentUrl('https://a1b2c3d4-pr-224.preview.aiao.io', '224'));
  assert.ok(isDeploymentUrl('https://a1b2c3d4-pr-224.preview.aiao.io/', '224'));
  for (const url of [
    'https://pr-224.preview.aiao.io',
    'https://a1b2c3d4-pr-225.preview.aiao.io',
    'https://a1b2c3d4-pr-2245.preview.aiao.io',
    'https://a1b2c3d4-pr-224.preview.aiao.io.evil.example',
    'http://a1b2c3d4-pr-224.preview.aiao.io',
    'https://a1b2c3d4-pr-224.preview.aiao.io/](https://evil.example)',
    'https://a1b2c3d4-pr-224-aiao-website.aiao.workers.dev'
  ]) {
    assert.equal(isDeploymentUrl(url, '224'), false, url);
  }
});
