import fs from 'node:fs/promises';
import path from 'node:path';

const jobs = [
  ['uiarc', ['arc-foundation','button','segmented-control','combobox','dialog','copy-button','scroll-area','chip-group']],
  ['beui', ['tabs','animated-number','action-swap-blur','animated-badge','alert','radio','switch','animated-toast-stack']],
];

const base = { uiarc: 'https://uiarc.dev/r/', beui: 'https://beui.dev/r/' };

function target(reg, p) {
  if (reg === 'uiarc') {
    if (p === 'registry/foundation.css') return 'src/components/arc/foundation.css';
    return 'src/components/arc/' + p.replace(/^registry\/components\//, '');
  }
  return 'src/' + p;
}

const deps = new Set();
const seen = new Set();

async function get(reg, name) {
  const key = reg + '/' + name;
  if (seen.has(key)) return;
  seen.add(key);
  const res = await fetch(base[reg] + name + '.json');
  if (!res.ok) { console.log('FAIL', key, res.status); return; }
  const item = await res.json();
  for (const d of item.dependencies || []) deps.add(d);
  for (const rd of item.registryDependencies || []) {
    if (typeof rd === 'string' && !rd.includes('/') && !rd.startsWith('@')) await get(reg, rd);
  }
  for (const f of item.files || []) {
    const out = target(reg, f.path);
    await fs.mkdir(path.dirname(out), { recursive: true });
    await fs.writeFile(out, f.content);
    console.log('wrote', out, f.content.length);
  }
}

for (const [reg, names] of jobs) for (const n of names) await get(reg, n);
console.log('DEPS:', [...deps].join(' '));
