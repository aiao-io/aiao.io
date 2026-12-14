import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { verifyDeployment } from './verify.mjs';

const bundles = ['/assets/index-B5bakIK6.js', '/assets/index-DXugG4EU.css'];
const builtHtml = `<script src="${bundles[0]}"></script><link href="${bundles[1]}" rel="stylesheet" />`;
const csp = "default-src 'self'";

async function dist(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'aiao-verify-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'assets'));
  await writeFile(path.join(root, 'index.html'), builtHtml);
  return root;
}

function siteMock(t, pages) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    const { pathname } = new URL(url);
    const page = pathname === '/' ? pages.home.shift() : pages.missing.shift();
    return new Response(page.body, { status: page.status, headers: page.headers });
  });
  return calls;
}

const home = (
  headers = {},
  body = `${builtHtml}<script src="https://static.cloudflareinsights.com/beacon.min.js"></script>`
) => ({
  status: 200,
  body,
  headers: { 'content-security-policy': csp, ...headers }
});
const missing = { status: 404, body: '<title>页面未找到 · aiao</title>' };

test('正式站：首页引用本次构建的打包资源（允许 Cloudflare 注入统计脚本）、安全头生效、未知路径 404', async t => {
  const calls = siteMock(t, { home: [home()], missing: [missing] });
  await verifyDeployment({ url: 'https://aiao.io/', root: await dist(t), preview: false, delayMs: 0 });
  assert.equal(calls.length, 2);
  assert.match(calls[0], /^https:\/\/aiao\.io\/\?verify=[\w-]+$/);
  assert.match(calls[1], /^https:\/\/aiao\.io\/__verify-missing-[\w-]+$/);
});

test('预览：必须带 X-Robots-Tag: noindex', async t => {
  siteMock(t, { home: [home({ 'x-robots-tag': 'noindex' })], missing: [missing] });
  await verifyDeployment({ url: 'https://pr-224.preview.aiao.io', root: await dist(t), preview: true, delayMs: 0 });
});

test('预览缺少 noindex 时失败', async t => {
  siteMock(t, { home: [home()], missing: [missing] });
  await assert.rejects(
    verifyDeployment({ url: 'https://pr-224.preview.aiao.io', root: await dist(t), preview: true, attempts: 1 }),
    /noindex/
  );
});

test('正式站被标记 noindex 时失败', async t => {
  siteMock(t, { home: [home({ 'x-robots-tag': 'noindex' })], missing: [missing] });
  await assert.rejects(
    verifyDeployment({ url: 'https://aiao.io/', root: await dist(t), preview: false, attempts: 1 }),
    /noindex/
  );
});

test('线上仍是旧版本时重试，直到新版本生效', async t => {
  const stale = home({}, '<script src="/assets/index-OLD.js"></script>');
  const calls = siteMock(t, { home: [stale, stale, home()], missing: [missing] });
  await verifyDeployment({ url: 'https://aiao.io/', root: await dist(t), preview: false, attempts: 3, delayMs: 0 });
  assert.equal(calls.length, 4);
});

test('重试用尽仍是旧版本时报告缺少的资源', async t => {
  const stale = home({}, '<script src="/assets/index-OLD.js"></script>');
  siteMock(t, { home: [stale, stale], missing: [] });
  await assert.rejects(
    verifyDeployment({ url: 'https://aiao.io/', root: await dist(t), preview: false, attempts: 2, delayMs: 0 }),
    /index-B5bakIK6\.js/
  );
});

test('缺少安全响应头时失败（_headers 未生效）', async t => {
  siteMock(t, { home: [{ status: 200, body: builtHtml, headers: {} }], missing: [missing] });
  await assert.rejects(
    verifyDeployment({ url: 'https://aiao.io/', root: await dist(t), preview: false, attempts: 1 }),
    /Content-Security-Policy/
  );
});

test('首页非 200 时失败', async t => {
  siteMock(t, { home: [{ status: 522, body: 'origin error', headers: {} }], missing: [] });
  await assert.rejects(
    verifyDeployment({ url: 'https://aiao.io/', root: await dist(t), preview: false, attempts: 1 }),
    /HTTP 522/
  );
});

test('未知路径不是 404 时失败（not_found_handling 未生效）', async t => {
  siteMock(t, { home: [home()], missing: [{ status: 200, body: builtHtml }] });
  await assert.rejects(
    verifyDeployment({ url: 'https://aiao.io/', root: await dist(t), preview: false, attempts: 1 }),
    /404/
  );
});
