# aiao.io 仓库约定

aiao.io 官网的开源仓库：原生 HTML / CSS / JavaScript，Vite 构建，部署在 Cloudflare Workers 静态资源上。用中文回复。

## 原则

- 简洁实用：不引入运行时框架和非必要依赖；页面正文直接写在 HTML 里，关闭 JavaScript 也能阅读和打开所有产品入口。
- 不加 fallback 兜底：发布链路上的异常要让 CI 失败并给出原因，不能静默跳过。
- 先写失败的测试再实现：`scripts/` 下的发布脚本用 `node:test`，`pnpm test` 运行。

## 目录

| 路径                 | 内容                                                                             |
| -------------------- | -------------------------------------------------------------------------------- |
| `index.html`         | 首页正文（中文）、SEO 与社交元数据                                               |
| `src/`               | 样式与交互脚本，经 Vite 打包                                                     |
| `public/`            | 原样发布的文件：`i18n.js`（中英文案）、`_headers`、404 页、robots、sitemap、图片 |
| `wrangler.jsonc`     | Worker `aiao-website` 的部署配置：正式域名、预览域名                             |
| `scripts/`           | 产物检查、部署后冒烟、Worker Preview、PR 评论脚本及测试                          |
| `.github/workflows/` | `ci.yml`（构建、正式发布、PR 预览）、`preview-cleanup.yml`（PR 关闭后删预览）    |

## 规则

- 改文案时同步改两处：HTML 里的中文回退内容，`public/i18n.js` 里的中英文翻译表。
- `src/` 和 `public/` 按手写格式维护（CSS 一条规则一行），不交给 Prettier 重排；其余文件过 `pnpm check-format`。
- `wrangler.jsonc` 的自定义域名按整组同步：`wrangler deploy` 会删除线上存在、配置里没有的自定义域名及其 DNS 记录。改域名先用 `pnpm exec wrangler triggers deploy --dry-run --show-diff` 看差异。
- 改 `public/_headers`（尤其是 CSP）后，在 PR 预览里用浏览器确认页面、字体、图片和 Cloudflare 统计脚本都能加载。
- main 是正式版、PR 是预览版，都由 GitHub Actions 发布；不要从本机直接发布未合入 main 的改动到正式站。

## 命令

```sh
pnpm dev            # 本地开发
pnpm build          # 构建并检查产物
pnpm test           # 发布脚本测试
pnpm check-format   # 格式检查（pnpm format 自动修复）
```
