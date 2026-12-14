import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { deletePreview, readPreviewOutput } from './preview.mjs';

const credentials = { accountId: 'e697109a1fdb86d5d0043a89b0e408fb', apiToken: 'test-token' };
const endpoint =
  'https://api.cloudflare.com/client/v4/accounts/e697109a1fdb86d5d0043a89b0e408fb/workers/workers/aiao-website/previews/pr-224';

function apiMock(t, replies) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, ...options });
    const { status = 200, success = true, errors = [] } = replies.shift();
    return Response.json({ success, errors, result: null }, { status });
  });
  return calls;
}

test('删除 PR 的 Worker Preview', async t => {
  const calls = apiMock(t, [{}]);
  assert.equal(await deletePreview(credentials, '224'), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, endpoint);
  assert.equal(calls[0].method, 'DELETE');
  assert.equal(calls[0].headers.Authorization, 'Bearer test-token');
});

test('预览已不存在时视为已清理，可重复执行', async t => {
  apiMock(t, [{ status: 404, success: false, errors: [{ code: 10025, message: 'Preview not found' }] }]);
  assert.equal(await deletePreview(credentials, '224'), false);
});

test('Worker 不存在等其它 404 明确报错，不当成已清理', async t => {
  apiMock(t, [{ status: 404, success: false, errors: [{ code: 10007, message: 'Worker not found' }] }]);
  await assert.rejects(deletePreview(credentials, '224'), /404.*10007/);
});

test('鉴权失败明确报错', async t => {
  apiMock(t, [{ status: 403, success: false, errors: [{ code: 10000, message: 'Authentication error' }] }]);
  await assert.rejects(deletePreview(credentials, '224'), /403.*Authentication error/);
});

test('缺少凭据或账户 ID 格式不对时不发请求', async t => {
  const calls = apiMock(t, []);
  for (const bad of [{}, { accountId: credentials.accountId }, { ...credentials, accountId: '../zones' }]) {
    await assert.rejects(deletePreview(bad, '224'), /CLOUDFLARE_ACCOUNT_ID|CLOUDFLARE_API_TOKEN/);
  }
  assert.equal(calls.length, 0);
});

test('只允许删除 pr-<正整数> 预览', async t => {
  const calls = apiMock(t, []);
  for (const number of ['0', 'main', '224/../../scripts/aiao-website']) {
    await assert.rejects(deletePreview(credentials, number), /PR 编号/);
  }
  assert.equal(calls.length, 0);
});

async function outputFile(t, entries) {
  const root = await mkdtemp(path.join(tmpdir(), 'aiao-wrangler-output-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = path.join(root, 'output.ndjson');
  await writeFile(file, entries.map(entry => JSON.stringify(entry)).join('\n') + '\n');
  return file;
}

const previewEntry = {
  type: 'preview',
  version: 1,
  worker_name: 'aiao-website',
  preview_name: 'pr-224',
  preview_urls: ['https://pr-224.preview.aiao.io'],
  deployment_id: 'a1b2c3d4',
  deployment_urls: ['https://a1b2c3d4-pr-224.preview.aiao.io']
};

test('从 wrangler 输出文件读取固定预览地址与单次部署地址', async t => {
  const file = await outputFile(t, [{ type: 'wrangler-session', version: 1 }, previewEntry]);
  assert.deepEqual(await readPreviewOutput(file, '224'), {
    previewUrl: 'https://pr-224.preview.aiao.io',
    deploymentUrl: 'https://a1b2c3d4-pr-224.preview.aiao.io'
  });
});

test('同时有 workers.dev 地址时只取 preview.aiao.io 下的地址', async t => {
  const file = await outputFile(t, [
    {
      ...previewEntry,
      preview_urls: ['https://pr-224-aiao-website.aiao.workers.dev', 'https://pr-224.preview.aiao.io/'],
      deployment_urls: ['https://a1b2c3d4-aiao-website.aiao.workers.dev', 'https://a1b2c3d4-pr-224.preview.aiao.io/']
    }
  ]);
  assert.deepEqual(await readPreviewOutput(file, '224'), {
    previewUrl: 'https://pr-224.preview.aiao.io',
    deploymentUrl: 'https://a1b2c3d4-pr-224.preview.aiao.io'
  });
});

test('没有 Preview 结果时报错', async t => {
  const file = await outputFile(t, [{ type: 'wrangler-session', version: 1 }]);
  await assert.rejects(readPreviewOutput(file, '224'), /没有 Preview 结果/);
});

test('Preview 名与 PR 不符时报错', async t => {
  const file = await outputFile(t, [{ ...previewEntry, preview_name: 'pr-225' }]);
  await assert.rejects(readPreviewOutput(file, '224'), /pr-225/);
});

test('预览域名地址未生效（只有 workers.dev 或为空）时报错', async t => {
  for (const urls of [{ preview_urls: [], deployment_urls: [] }, { preview_urls: ['https://evil.example'] }]) {
    const file = await outputFile(t, [{ ...previewEntry, ...urls }]);
    await assert.rejects(readPreviewOutput(file, '224'), /preview\.aiao\.io/);
  }
});
