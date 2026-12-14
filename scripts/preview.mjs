import { readFile } from 'node:fs/promises';
import { runAsCli, writeOutputs } from './cli.mjs';
import { isDeploymentUrl, previewDomain, previewName, previewUrl, workerName } from './site.mjs';

/** Cloudflare 对「Preview 不存在」返回的错误码（wrangler 自己也按它判断）。 */
const previewNotFound = 10025;

function trimSlash(url) {
  return url.replace(/\/$/, '');
}

/**
 * 删除 PR 的 Worker Preview 及其全部部署。返回是否真的删除了；
 * 预览本来就不存在（从未发布成功、已被清理或被 Cloudflare 按配额淘汰）时返回 false，可重复执行。
 */
export async function deletePreview({ accountId, apiToken }, number) {
  const name = previewName(number);
  if (!/^[a-f0-9]{32}$/.test(accountId ?? '') || !apiToken) {
    throw new Error('缺少有效的 CLOUDFLARE_ACCOUNT_ID 或 CLOUDFLARE_API_TOKEN');
  }
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/workers/${workerName}/previews/${name}`,
    { method: 'DELETE', headers: { Authorization: `Bearer ${apiToken}` }, signal: AbortSignal.timeout(30_000) }
  );
  const payload = await response.json();
  if (response.ok && payload.success) return true;
  if (payload.errors?.some(error => error.code === previewNotFound)) return false;
  throw new Error(`Cloudflare HTTP ${response.status}: ${JSON.stringify(payload.errors)}`);
}

/**
 * 从 wrangler 的输出文件（WRANGLER_OUTPUT_FILE_PATH，每行一个 JSON）读取本次 Preview 的
 * 固定地址与单次部署地址，并确认它们都在 preview.aiao.io 下、属于这个 PR。
 */
export async function readPreviewOutput(file, number) {
  const entries = (await readFile(file, 'utf8'))
    .split('\n')
    .filter(Boolean)
    .map(line => JSON.parse(line));
  const result = entries.findLast(entry => entry.type === 'preview');
  if (!result) throw new Error('wrangler 输出里没有 Preview 结果');
  if (result.preview_name !== previewName(number)) {
    throw new Error(`wrangler 发布的 Preview 是 ${result.preview_name}，不是 ${previewName(number)}`);
  }
  const fixed = result.preview_urls?.map(trimSlash).find(url => url === previewUrl(number));
  const deployment = result.deployment_urls?.find(url => isDeploymentUrl(url, number));
  if (!fixed || !deployment) {
    throw new Error(
      `Preview 没有生效的 ${previewDomain} 地址：${JSON.stringify([result.preview_urls, result.deployment_urls])}`
    );
  }
  return { previewUrl: fixed, deploymentUrl: trimSlash(deployment) };
}

await runAsCli(import.meta.url, async ([operation, file]) => {
  const number = process.env.PR_NUMBER;
  if (operation === 'outputs') {
    const { previewUrl, deploymentUrl } = await readPreviewOutput(file, number);
    await writeOutputs({ 'preview-url': previewUrl, 'deployment-url': deploymentUrl });
    console.log(`预览地址：${previewUrl}\n本次部署：${deploymentUrl}`);
    return;
  }
  if (operation === 'delete') {
    const credentials = { accountId: process.env.CLOUDFLARE_ACCOUNT_ID, apiToken: process.env.CLOUDFLARE_API_TOKEN };
    const deleted = await deletePreview(credentials, number);
    console.log(deleted ? `已删除 Preview ${previewName(number)}` : `Preview ${previewName(number)} 不存在，无需删除`);
    return;
  }
  throw new Error(`未知操作：${operation}`);
});
