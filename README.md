# aiao.io

[aiao.io](https://aiao.io) 官网的源代码：上海艾奥网络科技有限公司的中英双语企业官网，以「用 AI 创造更好的产品」为主题。

The source of [aiao.io](https://aiao.io), the bilingual (Chinese / English) website of Shanghai Aiao Network Technology Co., Ltd. Plain HTML, CSS and JavaScript built with Vite and served by Cloudflare Workers static assets.

原生 HTML、CSS 与 JavaScript，使用 Vite 构建，没有运行时框架、后端或外部字体，图片与图标全部随网站发布。

## 本地开发

需要 Node.js 24 与 pnpm 10（`corepack enable` 后按 `packageManager` 自动使用）。

```sh
pnpm install
pnpm dev            # http://localhost:5173
pnpm build          # 构建到 dist/ 并检查产物
pnpm preview        # 本地预览构建结果
pnpm test           # 发布脚本的单元测试
pnpm check-format   # 格式检查（pnpm format 自动修复）
```

## 发布

部署在 Cloudflare Workers 静态资源上（Worker `aiao-website`），由 GitHub Actions 自动完成：

| 分支 | 环境 | 地址                                                                    |
| ---- | ---- | ----------------------------------------------------------------------- |
| main | 正式 | https://aiao.io 、https://www.aiao.io                                   |
| PR   | 预览 | `https://pr-<编号>.preview.aiao.io`（固定地址，始终是该 PR 的最新部署） |

- **main**：合入后 [CI](.github/workflows/ci.yml) 依次做格式检查、测试、构建，再 `wrangler deploy` 发布正式站，最后在线上确认运行的是这次构建。
- **PR**：本仓库分支发起的 PR 构建通过后用 `wrangler preview --name pr-<编号>` 发布 [Worker Preview](https://developers.cloudflare.com/workers/previews/)，机器人在 PR 里维护一条评论，给出固定预览地址和本次部署地址；之后的提交更新同一个预览。PR 关闭或合并后，[preview-cleanup](.github/workflows/preview-cleanup.yml) 删除该预览及其全部部署。
- fork 与 Dependabot 的 PR 拿不到部署凭据，只构建、不发布预览。
- 预览域名响应带 `X-Robots-Tag: noindex`，不会被搜索引擎收录；页面的 canonical、sitemap 始终指向 https://aiao.io 。
- 预览与正式站共用同一份构建产物和配置，纯静态站没有需要隔离的变量或绑定（`wrangler.jsonc` 里的 `previews` 为空）。

### 仓库配置

在 GitHub 仓库 Settings → Secrets and variables → Actions 中配置：

| Secret                  | 说明                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`  | Cloudflare API Token，用「Edit Cloudflare Workers」模板创建，账户限定为 aiao.io 所在账户、区域限定为 `aiao.io` |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 账户 ID                                                                                             |

`wrangler.jsonc` 里的自定义域名按整组同步：`wrangler deploy` 会删除线上存在、配置里没有的自定义域名（连同它的 DNS 记录），所以在 Cloudflare 控制台增删域名后，要同步改这里。

### 手动发布与回滚

本机 `pnpm exec wrangler login` 后：

```sh
pnpm build && pnpm exec wrangler deploy                    # 发布正式站
pnpm build && pnpm exec wrangler preview --name <名称>     # 手动预览：https://<名称>.preview.aiao.io
pnpm exec wrangler preview delete --name <名称> -y         # 删除手动预览
pnpm exec wrangler deployments list                        # 查看正式站历史版本
pnpm exec wrangler rollback <version-id>                   # 回滚正式站
```

## 参与贡献

欢迎提交 issue 和 PR。提交前请运行 `pnpm check-format && pnpm test && pnpm build`。修改文案时同步更新 HTML 中的中文内容与 `public/i18n.js` 的翻译表（见下文「语言」）。修改 `public/_headers` 的安全策略后，请在预览里用浏览器确认页面与统计脚本仍能正常加载。

## 语言

按浏览器的首选语言自动显示：`zh`、`zh-CN`、`zh-TW` 等中文偏好显示简体中文，英文及其他语言偏好显示英文。不依赖 IP 地址、第三方翻译服务或服务端。

`public/i18n.js` 统一维护中英文文案，覆盖首页、导航、按钮、无障碍标签、页面标题、社交元数据和 404 页面。语言在页面开始解析时确定，英文文案在布局和动画初始化前替换，避免先显示中文再切换。英文单独调整了标题字号与移动端间距。

`index.html` 和 `public/404.html` 保留完整中文内容，禁用 JavaScript 时仍可直接阅读和使用产品入口。修改文案时，同步更新 HTML 中的中文回退内容与翻译表。

## 页面与产品

- 品牌首页：品牌理念、官方蓝红 Logo 视觉、产品入口；去除重复分类、网址、装饰标签和泛泛的说明，只保留产品介绍与必要信息。
- 产品生态：标题居中，去除顶部额外留白；直接展示 RxDB 主卡和三款产品卡片，RxDB 介绍最小字号为 20px。
- 开源共建：RxDB 源代码与 MIT 开源许可介绍。
- 关于艾奥：标题与三项价值主张居中；公司名称保留在页脚左侧，AI 产品开发说明放在页脚右侧。
- 首屏 Logo 周围采用同心圆轨道，蓝色、橙红色小球与装饰符号缓慢环绕；开源区域的双色光点也沿圆形轨道运行。
- 首屏使用鼠标跟随的 CSS 3D 分层视差，滚动时 Logo、开源图形和底部装饰产生小幅位移；桌面产品卡片支持悬浮倾斜。
- 使用原生 JavaScript 与 requestAnimationFrame 插值，数值稳定后停止渲染；首屏和开源图形离开视口后暂停各自的环绕动画，后台标签页也会暂停。
- 手机端采用较小幅度的滚动与悬浮效果，不接入设备姿态传感器。系统开启「减少动态效果」时自动关闭动画与视差，运行中更改偏好也会立即生效。
- 导航栏的 aiao 文字始终显示；首屏品牌区域可见时隐藏旁边的 Logo 图片，滚过品牌区域后图片淡入并轻微下移，回到首屏时淡出。图片隐藏时文字左对齐，图片出现时文字平滑右移，导航位置保持固定；开启「减少动态效果」时直接切换。
- 大屏幕使用流式内容宽度：1920px 视口约 1520px、2560px 视口约 1920px，最大 2080px；同步放大首屏、产品插图和字号。1800px 以上的两侧留白加入淡蓝网格、光晕和轨道线。
- 移动端导航、键盘焦点、跳转正文链接支持。

| 产品         | 定位                                                          | 入口                    |
| ------------ | ------------------------------------------------------------- | ----------------------- |
| RxDB         | Local-first TypeScript 全栈数据层                             | https://rxdb.aiao.io    |
| Aiao Media   | 创作工作台                                                    | https://media.aiao.io   |
| Aiao VSCode  | 浏览器开发工作台                                              | https://vscode.aiao.io  |
| Aiao Desktop | 浏览器里的 macOS 风格桌面，用 Finder 管理文件，在终端运行代码 | https://desktop.aiao.io |

RxDB 源码：https://github.com/aiao-io/rxdb 。

## 内容维护

- `index.html`：公司信息、产品说明、跳转地址、SEO 元数据。
- `src/style.css`：基础样式及桌面布局。
- `src/responsive.css`：响应式布局与减少动态效果设置。
- `src/main.js`：导航 Logo 显隐、移动菜单、入场效果、上海时区版权年份。
- `src/motion.js`、`src/motion.css`：鼠标视差、滚动视差、卡片倾斜及动态效果偏好处理。
- `public/i18n.js`：浏览器语言识别、中英文文案和页面翻译。
- `public/assets/`：矢量品牌 Logo、网页优化版品牌图标、社交分享图片。
- `public/_headers`：安全响应头、缓存策略，以及预览域名的 `noindex`。
- `wrangler.jsonc`：Cloudflare Worker 名、静态资源目录、正式与预览域名。
- `scripts/`：发布用的产物检查、部署后冒烟、Preview 与 PR 评论脚本（`pnpm test` 覆盖）。

页面正文直接写在 HTML 中，关闭 JavaScript 仍可阅读内容并打开所有产品入口。Aiao Desktop 卡片使用产品截图与官方图标，文案依据[产品 README](https://github.com/aiao-io/aiao-desktop#readme)；其他产品图为概念视觉。

`public/assets/logo.svg` 是平面品牌 Logo 的矢量版本，导航、页脚与浏览器图标直接使用；首屏使用立体 Logo 的网页优化版 `hero-logo.webp`（优先加载 `hero-logo.avif`）。整站采用白底、深蓝文字和亮蓝强调色，橙红色用于少量点缀。

`public/assets` 中的图片均为随网站发布的成品：能用 SVG 的地方用 SVG，苹果触屏图标与社交分享封面保留 PNG。原始 PNG 源文件不重复存储。

## 许可

代码以 [MIT](LICENSE) 许可开源。「aiao」「艾奥」名称、Logo 与 `public/assets/` 中的品牌图形、产品截图属于上海艾奥网络科技有限公司，不在 MIT 许可范围内；基于本仓库搭建自己的网站时，请替换为你自己的品牌素材。
