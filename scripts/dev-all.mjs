import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const aiDir = join(root, 'ai-service');
const aiPython = join(
  aiDir,
  process.platform === 'win32' ? '.venv\\Scripts\\python.exe' : '.venv/bin/python',
);
const python = existsSync(aiPython) ? aiPython : process.env.PYTHON || 'python';
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const children = [];

const isAiRunning = async () => {
  try {
    const response = await fetch('http://127.0.0.1:8000/health', {
      signal: AbortSignal.timeout(1200),
    });
    return response.ok;
  } catch {
    return false;
  }
};

const start = (command, args, cwd) => {
  const child = spawn(command, args, {
    cwd,
    stdio: 'inherit',
    env: process.env,
    shell: process.platform === 'win32' && command.endsWith('.cmd'),
    windowsHide: false,
  });
  children.push(child);
  return child;
};

const stopAll = () => {
  for (const child of children) {
    if (!child.killed) child.kill('SIGINT');
  }
};

process.on('SIGINT', () => {
  stopAll();
  process.exit(130);
});
process.on('SIGTERM', stopAll);

if (!(await isAiRunning())) {
  start(python, ['-m', 'uvicorn', 'app.main:app', '--host', '0.0.0.0', '--port', '8000'], aiDir);
  console.log('[dev] AI service: http://localhost:8000');
} else {
  console.log('[dev] AI service đã chạy: http://localhost:8000');
}

const build = start(pnpm, ['--filter', '@projectname/shared', 'build'], root);
const buildExitCode = await new Promise((resolve) => build.once('exit', resolve));
if (buildExitCode !== 0) {
  stopAll();
  process.exit(buildExitCode ?? 1);
}

start(pnpm, ['-r', '--parallel', 'dev'], root);
