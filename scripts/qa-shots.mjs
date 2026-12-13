#!/usr/bin/env node
// 渲染 QA：原主题 × 3 尺寸，旅行手账 × 3:4 × 有无背景图，逐个截图到 qa/
// 用法：先 npm run dev，再 npm run qa:shots [http://localhost:5173]
// 依赖本机的 agent-browser（通过 npx 调用），不进入 package.json。
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:5173';
const file = process.env.QA_FILE;
const background = process.env.QA_BG ?? 'src/assets/chaohu.jpg';
const outDir = resolve(process.cwd(), 'qa');
mkdirSync(outDir, { recursive: true });

const SIZES = { '3x4': [1080, 1440], '1x1': [1080, 1080], '9x16': [1080, 1920] };

// 用独立会话，不碰默认会话里的浏览器。
const SESSION = 'ride-card-qa';

function agentBrowser(...args) {
  return execFileSync('npx', ['--yes', 'agent-browser@latest', '--session', SESSION, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

for (const theme of ['paper', 'film', 'grape', 'paper-journal', 'magazine', 'gold', 'terrain']) {
  for (const [size, [w, h]] of Object.entries(SIZES)) {
    if (theme === 'paper-journal' && size !== '3x4') continue;
    for (const withBackground of [false, true]) {
      const name = `${theme}-${size}${withBackground ? '-bg' : ''}.png`;
      const url =
        `${base}/?shot=1&theme=${theme}&size=${size}&${file ? "file=" + encodeURIComponent(file) : "sample=1"}` +
        (withBackground ? `&bg=${encodeURIComponent(background)}` : '');
      agentBrowser('set', 'viewport', String(w), String(h));
      agentBrowser('open', url);
      agentBrowser('wait', '--fn', 'window.__cardReady === true');
      agentBrowser('screenshot', resolve(outDir, name));
      console.log('saved', name);
    }
  }
}
agentBrowser('close');
