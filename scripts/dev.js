import { spawn } from 'node:child_process';

const children = [
  spawn(process.execPath, ['--watch', 'backend/server.js'], { stdio: 'inherit' }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js'], { stdio: 'inherit' })
];

function stop(code) {
  process.exitCode = code;
  for (const child of children) child.kill();
}

for (const child of children) {
  child.on('exit', code => {
    if (process.exitCode === undefined) stop(code ?? 1);
  });
  child.on('error', error => {
    console.error(error);
    stop(1);
  });
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
