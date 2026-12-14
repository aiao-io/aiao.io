(() => {
  const messages = {
    'site.title': ['aiao · 用 AI 创造更好的产品', 'aiao · Better products with AI'],
    'site.description': ['aiao 上海艾奥网络科技有限公司，致力于用 AI 创造更好的产品。探索 RxDB、Aiao Media、Aiao VSCode 与 Aiao Desktop', 'Aiao builds better products with AI. Explore RxDB, Aiao Media, Aiao VSCode and Aiao Desktop from Shanghai Aiao Network Technology.'],
    'site.socialDescription': ['从开源工具到创作产品，用 AI 让想法成为产品', 'From open source tools to creative products, turn ideas into products with AI.'],
    'site.ogLocale': ['zh_CN', 'en_US'],
    'skip': ['跳转到主要内容', 'Skip to main content'],
    'brand.home': ['aiao 首页', 'aiao home'],
    'nav.label': ['主导航', 'Main navigation'],
    'nav.products': ['产品生态', 'Products'],
    'nav.opensource': ['开源共建', 'Open source'],
    'nav.about': ['关于艾奥', 'About'],
    'menu.open': ['打开导航菜单', 'Open navigation menu'],
    'menu.close': ['关闭导航菜单', 'Close navigation menu'],
    'hero.lead': ['用 AI 创造', 'Create with AI'],
    'hero.highlight': ['更好的产品', 'Better products'],
    'hero.description': ['以 AI 加速开发，构建开源工具与创作产品', 'AI driven development for open source tools and creative products'],
    'hero.explore': ['探索我们的产品', 'Explore products'],
    'hero.opensource': ['从开源开始', 'Start with open source'],
    'hero.image': ['艾奥品牌标志 蓝色与橙红色交织的立体字母 a', 'Aiao brand mark with a blue and coral three dimensional letter a'],
    'products.title': ['让创作更简单', 'Simpler tools for creativity'],
    'rxdb.badge': ['开源项目', 'Open source'],
    'rxdb.description': ['面向 Local-first 应用的 TypeScript 全栈数据层', 'A TypeScript data layer for local first apps'],
    'rxdb.model': ['用一份模型连接数据库、类型与响应式界面', 'One model for your database, types and reactive UI'],
    'rxdb.features': ['RxDB 特性', 'RxDB features'],
    'rxdb.explore': ['探索 RxDB', 'Explore RxDB'],
    'rxdb.source': ['查看源码', 'View source'],
    'rxdb.code': ['RxDB 实体模型代码示例', 'RxDB entity model code example'],
    'media.description': ['浏览器里的内容创作工作台', 'Your workspace for creating content in the browser'],
    'media.open': ['开始创作', 'Start creating'],
    'vscode.description': ['在浏览器中阅读、编写与探索代码', 'Read, write and explore code in your browser'],
    'vscode.open': ['打开工作台', 'Open workspace'],
    'desktop.description': ['浏览器里的 macOS 风格桌面，用 Finder 管理文件，在终端运行代码', 'A macOS-style desktop in your browser. Manage files in Finder and run code in Terminal.'],
    'desktop.open': ['打开桌面', 'Open desktop'],
    'opensource.title': ['开源 一起做得更好', 'Better together in the open'],
    'opensource.description': ['RxDB 以 MIT 许可开源，欢迎一起参与', 'RxDB is open source under the MIT license and open to your contributions'],
    'opensource.join': ['一起在 GitHub 上构建', 'Build with us on GitHub'],
    'about.title': ['技术向前 体验向人', 'Technology with a human touch'],
    'company.name': ['上海艾奥网络科技有限公司', 'Shanghai Aiao Network Technology Co., Ltd.'],
    'footer.tagline': ['专注于 AI 驱动的产品开发', 'Building products with AI'],
    'values.ai': ['与 AI 一起创造', 'Create with AI'],
    'values.needs': ['为真实需求而做', 'Build for real needs'],
    'values.open': ['保持开放与好奇', 'Stay open and curious'],
    'closing.title': ['一起创造更好的产品', 'Let’s build better products'],
    'closing.github': ['访问 GitHub', 'Visit GitHub'],
    'footer.top': ['回到顶部', 'Back to top'],
    '404.title': ['页面未找到 · aiao', 'Page not found · aiao'],
    '404.lead': ['这个想法', 'This page'],
    '404.heading': ['还没有变成页面', 'is still an idea'],
    '404.description': ['回到首页 看看我们正在创造的产品', 'Visit our home page to explore what we are building'],
    '404.home': ['返回首页', 'Back to home'],
  };

  const preferred = (navigator.languages?.[0] || navigator.language || 'en').replaceAll('_', '-');
  const language = /^zh(?:-|$)/i.test(preferred) ? 'zh-CN' : 'en';
  const root = document.documentElement;
  const t = key => messages[key]?.[language === 'en' ? 1 : 0] ?? key;
  root.lang = language;
  if (language === 'en') root.classList.add('locale-pending');

  function apply() {
    document.querySelectorAll('[data-i18n]').forEach(element => {
      element.textContent = t(element.dataset.i18n);
    });
    for (const attribute of ['aria-label', 'content']) {
      document.querySelectorAll(`[data-i18n-${attribute}]`).forEach(element => {
        element.setAttribute(attribute, t(element.getAttribute(`data-i18n-${attribute}`)));
      });
    }
    root.classList.remove('locale-pending');
  }

  window.aiaoI18n = Object.freeze({ language, t, apply });
  document.addEventListener('DOMContentLoaded', apply, { once: true });
})();
