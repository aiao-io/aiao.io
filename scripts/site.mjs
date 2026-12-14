/**
 * 发布约定：Worker 名、正式地址与 PR 预览域名。site.test.mjs 校验它们与 wrangler.jsonc 一致。
 */

/** wrangler.jsonc 里的 Worker 名；正式与预览都挂在它下面。 */
export const workerName = 'aiao-website';

/** 正式站地址（main 分支）。 */
export const productionUrl = 'https://aiao.io/';

/** PR 预览所在的自定义域名：固定地址为 pr-<编号>.preview.aiao.io。 */
export const previewDomain = 'preview.aiao.io';

const escapedDomain = previewDomain.replaceAll('.', '\\.');

/** PR 编号转为 Preview 名 `pr-<编号>`；只接受正整数，防止拼出任意预览名。 */
export function previewName(number) {
  if (!/^[1-9][0-9]*$/.test(String(number))) throw new Error('PR 编号必须为正整数');
  return `pr-${number}`;
}

/** PR 预览的固定地址，始终指向该 PR 最新一次部署。 */
export function previewUrl(number) {
  return `https://${previewName(number)}.${previewDomain}`;
}

/** 是否为该 PR 的单次部署地址 `https://<部署 ID>-pr-<编号>.preview.aiao.io`。 */
export function isDeploymentUrl(url, number) {
  return new RegExp(`^https://[a-z0-9-]+-${previewName(number)}\\.${escapedDomain}/?$`).test(url);
}
