import { runAsCli, writeOutputs } from './cli.mjs';
import { isDeploymentUrl, previewName, previewUrl } from './site.mjs';

const marker = '<!-- aiao.io-preview -->';
const bot = 'github-actions[bot]';

async function request({ repository, token }, suffix, { method = 'GET', body } = {}) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository ?? '') || repository.includes('..') || !token) {
    throw new Error('缺少有效的 GitHub 仓库或 token');
  }
  const response = await fetch(`https://api.github.com/repos/${repository}${suffix}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28'
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000)
  });
  if (!response.ok) throw new Error(`GitHub HTTP ${response.status}: ${method} ${suffix}`);
  return response.json();
}

/**
 * 发布或清理前读取 PR 的实时状态：发布要求 PR 仍打开且 head 就是本次构建的提交，
 * 清理要求 PR 仍是关闭状态（重新打开后不能删）。
 */
export async function previewEligible(credentials, { number, state, sha }) {
  previewName(number);
  if (!['open', 'closed'].includes(state)) throw new Error('PR 状态必须为 open 或 closed');
  if (state === 'open' && !/^[a-f0-9]{40}$/.test(sha ?? '')) throw new Error('发布预览必须指定有效的 head SHA');
  const pull = await request(credentials, `/pulls/${number}`);
  return pull.state === state && (state === 'closed' || pull.head.sha === sha);
}

async function findComment(credentials, number) {
  for (let page = 1; ; page++) {
    const comments = await request(credentials, `/issues/${number}/comments?per_page=100&page=${page}`);
    const comment = comments.find(item => item.user?.login === bot && item.body?.startsWith(marker));
    if (comment) return comment;
    if (comments.length < 100) return null;
  }
}

function commentBody(credentials, { number, state, sha, previewUrl: fixed, deploymentUrl, runId }) {
  if (!/^[1-9][0-9]*$/.test(runId ?? '')) throw new Error('无效的 Actions run ID');
  const runUrl = `https://github.com/${credentials.repository}/actions/runs/${runId}`;
  if (state === 'closed') {
    return `${marker}\n\n网站预览已删除：PR 已关闭或合并，Cloudflare 上的 \`${previewName(number)}\` 预览及其全部部署已清理。重新打开 PR 会重新构建并发布。\n\n[清理任务](${runUrl})`;
  }
  if (fixed !== previewUrl(number) || !isDeploymentUrl(deploymentUrl, number)) throw new Error('无效的预览地址');
  return [
    `${marker}\n`,
    '网站预览已发布。\n',
    `- [打开 PR #${number} 预览](${fixed})（始终是这个 PR 的最新部署）`,
    `- [本次部署](${deploymentUrl})（固定不变）`,
    `- 提交：\`${sha}\``,
    `- [构建与发布日志](${runUrl})\n`,
    'PR 关闭或合并后自动删除这个预览。'
  ].join('\n');
}

/**
 * 幂等维护机器人自己的那一条预览评论（只认 github-actions[bot] 带标记的评论，不改用户评论）。
 * PR 状态已变化时不写，避免发布过时链接；关闭时只更新已有评论，从没发布过预览的 PR 不新增评论。
 */
export async function updatePreviewComment(credentials, options) {
  if (!(await previewEligible(credentials, options))) return null;
  const body = commentBody(credentials, options);
  const comment = await findComment(credentials, options.number);
  if (comment) return request(credentials, `/issues/comments/${comment.id}`, { method: 'PATCH', body: { body } });
  if (options.state === 'closed') return null;
  return request(credentials, `/issues/${options.number}/comments`, { method: 'POST', body: { body } });
}

await runAsCli(import.meta.url, async ([operation]) => {
  const credentials = { repository: process.env.GITHUB_REPOSITORY, token: process.env.GH_TOKEN };
  const options = {
    number: process.env.PR_NUMBER,
    state: process.env.PR_STATE,
    sha: process.env.PR_HEAD_SHA,
    runId: process.env.GITHUB_RUN_ID,
    previewUrl: process.env.PREVIEW_URL,
    deploymentUrl: process.env.DEPLOYMENT_URL
  };
  if (operation === 'state') {
    const eligible = await previewEligible(credentials, options);
    await writeOutputs({ eligible });
    console.log(eligible ? 'PR 状态允许继续' : 'PR 状态已变化，跳过后续操作');
    return;
  }
  if (operation === 'comment') {
    const comment = await updatePreviewComment(credentials, options);
    console.log(comment ? `已更新预览评论：${comment.html_url}` : '没有需要更新的预览评论');
    return;
  }
  throw new Error(`未知操作：${operation}`);
});
