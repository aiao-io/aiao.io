import assert from 'node:assert/strict';
import { test } from 'node:test';
import { previewEligible, updatePreviewComment } from './pull-request.mjs';

const credentials = { repository: 'aiao-io/aiao.io', token: 'test-token' };
const sha = 'a'.repeat(40);
const published = {
  number: '224',
  sha,
  state: 'open',
  previewUrl: 'https://pr-224.preview.aiao.io',
  deploymentUrl: 'https://a1b2c3d4-pr-224.preview.aiao.io',
  runId: '123'
};
const pull = { state: 'open', head: { sha } };
const marker = '<!-- aiao.io-preview -->';

function apiMock(t, replies) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { endpoint, result, status = 200 } = replies.shift();
    assert.equal(url, `https://api.github.com/repos/aiao-io/aiao.io${endpoint}`);
    calls.push({ ...options, body: options.body && JSON.parse(options.body) });
    return Response.json(result, { status });
  });
  return calls;
}

test('首次发布创建含固定预览、单次部署、提交与日志的评论', async t => {
  const calls = apiMock(t, [
    { endpoint: '/pulls/224', result: pull },
    { endpoint: '/issues/224/comments?per_page=100&page=1', result: [] },
    { endpoint: '/issues/224/comments', result: { html_url: 'https://github.com/comment' } }
  ]);
  await updatePreviewComment(credentials, published);
  assert.equal(calls[2].method, 'POST');
  assert.equal(calls[2].headers.Authorization, 'Bearer test-token');
  for (const value of [
    marker,
    published.previewUrl,
    published.deploymentUrl,
    sha,
    '/aiao-io/aiao.io/actions/runs/123'
  ]) {
    assert.ok(calls[2].body.body.includes(value), value);
  }
});

test('分页找到机器人评论后原地更新，忽略用户伪造的标记', async t => {
  const humanComments = Array.from({ length: 100 }, (_, id) => ({ id, body: marker, user: { login: 'contributor' } }));
  const calls = apiMock(t, [
    { endpoint: '/pulls/224', result: pull },
    { endpoint: '/issues/224/comments?per_page=100&page=1', result: humanComments },
    {
      endpoint: '/issues/224/comments?per_page=100&page=2',
      result: [{ id: 101, body: `${marker}\n\n旧内容`, user: { login: 'github-actions[bot]' } }]
    },
    { endpoint: '/issues/comments/101', result: { html_url: 'https://github.com/comment' } }
  ]);
  await updatePreviewComment(credentials, published);
  assert.equal(calls[3].method, 'PATCH');
});

test('PR 已关闭或 head 已更新时不发布过时的预览评论', async t => {
  for (const result of [
    { ...pull, state: 'closed' },
    { ...pull, head: { sha: 'b'.repeat(40) } }
  ]) {
    const calls = apiMock(t, [{ endpoint: '/pulls/224', result }]);
    assert.equal(await updatePreviewComment(credentials, published), null);
    assert.equal(calls.length, 1);
    t.mock.restoreAll();
  }
});

test('发布前确认 PR 仍打开且 head 未变', async t => {
  apiMock(t, [{ endpoint: '/pulls/224', result: pull }]);
  assert.equal(await previewEligible(credentials, { number: '224', state: 'open', sha }), true);
});

test('清理前重新检查状态，重新打开的 PR 不允许删除预览', async t => {
  apiMock(t, [{ endpoint: '/pulls/224', result: pull }]);
  assert.equal(await previewEligible(credentials, { number: '224', state: 'closed' }), false);
});

test('关闭后把同一条评论改为已删除', async t => {
  const calls = apiMock(t, [
    { endpoint: '/pulls/224', result: { ...pull, state: 'closed' } },
    {
      endpoint: '/issues/224/comments?per_page=100&page=1',
      result: [{ id: 101, body: marker, user: { login: 'github-actions[bot]' } }]
    },
    { endpoint: '/issues/comments/101', result: { html_url: 'https://github.com/comment' } }
  ]);
  await updatePreviewComment(credentials, { number: '224', state: 'closed', runId: '123' });
  assert.equal(calls[2].method, 'PATCH');
  assert.match(calls[2].body.body, /已删除/);
  assert.ok(!calls[2].body.body.includes(published.previewUrl));
});

test('关闭时没有预览评论就不新建评论', async t => {
  const calls = apiMock(t, [
    { endpoint: '/pulls/224', result: { ...pull, state: 'closed' } },
    { endpoint: '/issues/224/comments?per_page=100&page=1', result: [] }
  ]);
  assert.equal(await updatePreviewComment(credentials, { number: '224', state: 'closed', runId: '123' }), null);
  assert.equal(calls.length, 2);
});

test('无效的 PR 编号、状态和 SHA 不发请求', async t => {
  const calls = apiMock(t, []);
  await assert.rejects(previewEligible(credentials, { number: '../main', state: 'closed' }), /PR 编号/);
  await assert.rejects(previewEligible(credentials, { number: '224', state: 'merged' }), /open 或 closed/);
  await assert.rejects(previewEligible(credentials, { number: '224', state: 'open' }), /SHA/);
  await assert.rejects(previewEligible({ ...credentials, repository: 'evil/../x' }, published), /GitHub 仓库/);
  assert.equal(calls.length, 0);
});

test('GitHub 拒绝写评论时报告失败', async t => {
  apiMock(t, [
    { endpoint: '/pulls/224', result: pull },
    { endpoint: '/issues/224/comments?per_page=100&page=1', result: [] },
    { endpoint: '/issues/224/comments', result: {}, status: 403 }
  ]);
  await assert.rejects(updatePreviewComment(credentials, published), /GitHub HTTP 403/);
});

test('预览地址指向外站或含 Markdown 注入时不发评论', async t => {
  for (const urls of [
    { previewUrl: 'https://evil.example' },
    { previewUrl: 'https://pr-225.preview.aiao.io' },
    { previewUrl: 'https://pr-224.preview.aiao.io/](https://evil.example)' },
    { deploymentUrl: 'https://a1b2c3d4-pr-225.preview.aiao.io' },
    { deploymentUrl: '' }
  ]) {
    const calls = apiMock(t, [{ endpoint: '/pulls/224', result: pull }]);
    await assert.rejects(updatePreviewComment(credentials, { ...published, ...urls }), /无效的预览地址/);
    assert.equal(calls.length, 1);
    t.mock.restoreAll();
  }
});

test('无效的 Actions run ID 不发评论', async t => {
  apiMock(t, [{ endpoint: '/pulls/224', result: pull }]);
  await assert.rejects(updatePreviewComment(credentials, { ...published, runId: '1)](https://evil' }), /run ID/);
});
