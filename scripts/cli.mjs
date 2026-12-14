import { appendFile, realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

/**
 * 模块作为命令行入口运行时执行 `main`，被测试导入时什么都不做。
 * 出错只打印消息并以退出码 1 结束，让 CI 步骤失败。
 */
export async function runAsCli(moduleUrl, main) {
  const entry = await realpath(process.argv[1] ?? '').catch(() => '');
  if (entry !== fileURLToPath(moduleUrl)) return;
  await main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

/** 写 GitHub Actions 步骤输出（本地运行没有 GITHUB_OUTPUT 时只做校验）；值里有换行会注入额外的输出项，直接拒绝。 */
export async function writeOutputs(outputs, file = process.env.GITHUB_OUTPUT) {
  const lines = Object.entries(outputs).map(([key, value]) => {
    if (/[\r\n]/.test(String(value))) throw new Error(`步骤输出 ${key} 含换行`);
    return `${key}=${value}\n`;
  });
  if (file) await appendFile(file, lines.join(''));
}
