import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { writeOutputs } from './cli.mjs';

const run = promisify(execFile);
const scripts = path.dirname(fileURLToPath(import.meta.url));

async function cli(args, env = {}) {
  try {
    const { stdout, stderr } = await run(process.execPath, args, { env: { PATH: process.env.PATH, ...env } });
    return { code: 0, stdout, stderr };
  } catch (error) {
    return { code: error.code, stdout: error.stdout, stderr: error.stderr };
  }
}

async function tempDir(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'aiao-cli-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('写入步骤输出', async t => {
  const file = path.join(await tempDir(t), 'output');
  await writeOutputs({ 'preview-url': 'https://pr-1.preview.aiao.io', eligible: true }, file);
  assert.equal(await readFile(file, 'utf8'), 'preview-url=https://pr-1.preview.aiao.io\neligible=true\n');
});

test('输出值含换行时拒绝，防止注入额外的步骤输出', async t => {
  const file = path.join(await tempDir(t), 'output');
  await assert.rejects(writeOutputs({ 'preview-url': 'https://x\neligible=true' }, file), /换行/);
  await assert.rejects(readFile(file), { code: 'ENOENT' });
});

test('作为命令行运行时执行，失败以退出码 1 结束并只打印消息', async () => {
  const result = await cli([path.join(scripts, 'preview.mjs'), 'unknown-operation']);
  assert.equal(result.code, 1);
  assert.equal(result.stderr.trim(), '未知操作：unknown-operation');
});

test('经相对路径或符号链接调用同样执行（不会静默跳过）', async t => {
  const link = path.join(await tempDir(t), 'pull-request.mjs');
  await symlink(path.join(scripts, 'pull-request.mjs'), link);
  for (const entry of [path.relative(process.cwd(), path.join(scripts, 'pull-request.mjs')), link]) {
    const result = await cli([entry, 'unknown-operation']);
    assert.equal(result.code, 1, entry);
    assert.match(result.stderr, /未知操作/);
  }
});

test('产物检查命令在缺少产物时失败', async t => {
  const result = await cli([path.join(scripts, 'check-dist.mjs'), await tempDir(t)]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /index\.html/);
});

test('冒烟命令拒绝非 https 地址', async () => {
  const result = await cli([path.join(scripts, 'verify.mjs'), 'http://aiao.io/']);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /用法/);
});
