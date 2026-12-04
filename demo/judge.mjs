// node demo/judge.mjs   blind-judges every saved race in demo/runs
// Renders both finished pages of each race at 1280 wide, shows them to a judge
// as A and B in an order shuffled per race (seeded, so a rerun asks the same
// question), and never says which format made which. Writes runs/judge.json.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
const here = dirname(fileURLToPath(import.meta.url));
const runsDir = process.env.RUNS ? join(here, process.env.RUNS) : join(here, 'runs'), shots = join(runsDir, 'shots');
mkdirSync(shots, { recursive: true });
await import(join(here, '..', 'scripts', 'minihtml.js'));
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const model = process.env.JUDGE || 'opus';
const runs = readdirSync(runsDir).filter(f => f.endsWith('.json') && !f.startsWith('judge'));
const unfence = t => t.replace(/^\s*```[a-z]*\n/, '').replace(/\n```\s*$/, '');

const b = await chromium.launch();
for (const f of runs) {
  const r = JSON.parse(readFileSync(join(runsDir, f), 'utf8'));
  const base = f.replace(/\.json$/, '');
  const pages = { tailwind: unfence(r.tailwind.text), minihtml: globalThis.MiniHTML.compile(unfence(r.minihtml.text)).html };
  for (const [k, html] of Object.entries(pages)) {
    const out = join(shots, `${base}.${k}.png`);
    if (existsSync(out)) continue;
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    await p.setContent(html, { waitUntil: 'networkidle' }).catch(() => {});
    await p.waitForTimeout(k === 'tailwind' ? 1200 : 300);
    await p.screenshot({ path: out, fullPage: true });
    await p.close();
  }
}
await b.close();

const flip = id => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 2 === 1;
const PROMPT = (brief, a, bb) => `You are judging two web pages made independently from the same request. Judge only what you see.

Request: ${brief}

Read the two screenshots: ${a} (call it A) and ${bb} (call it B).

Score each 1-5 on completeness (everything the request asks for is there and right) and quality (how polished and well laid out it looks as a real product). Mark broken=true if something is clearly wrong: overlapping or clipped content, raw markup or stray text showing, an element that failed to render.

Reply with only this JSON:
{"A":{"completeness":n,"quality":n,"broken":bool},"B":{"completeness":n,"quality":n,"broken":bool},"better":"A"|"B"|"tie","why":"one sentence"}`;
function ask(prompt) {
  return new Promise((resolve, reject) => {
    const p = spawn('claude', ['-p', prompt, '--model', model, '--effort', 'low', '--tools', 'Read', '--allowedTools', 'Read', '--add-dir', shots,
      '--system-prompt', 'You are a careful UI design reviewer.', '--no-session-persistence', '--output-format', 'json',
      '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--disable-slash-commands'], { cwd: shots });
    let out = ''; p.stdout.on('data', d => (out += d));
    p.on('close', () => { try { const t = JSON.parse(out).result; resolve(JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1))); } catch (e) { reject(new Error(out.slice(0, 300))); } });
  });
}
const results = {};
await Promise.all(runs.map(async f => {
  const r = JSON.parse(readFileSync(join(runsDir, f), 'utf8'));
  const base = f.replace(/\.json$/, '');
  const fl = flip(base);
  const A = fl ? 'minihtml' : 'tailwind', B = fl ? 'tailwind' : 'minihtml';
  const v = await ask(PROMPT(r.prompt, join(shots, `${base}.${A}.png`), join(shots, `${base}.${B}.png`)));
  const pick = s => ({ ...v[s] });
  results[base] = { id: r.id, model: r.model, tailwind: pick(A === 'tailwind' ? 'A' : 'B'), minihtml: pick(A === 'minihtml' ? 'A' : 'B'),
    better: v.better === 'tie' ? 'tie' : (v.better === 'A' ? A : B), why: v.why };
}));
writeFileSync(join(runsDir, 'judge.json'), JSON.stringify(results, null, 1));
const rows = Object.values(results);
const n = k => rows.filter(r => r.better === k).length;
const mean = (s, f) => (rows.reduce((a, r) => a + r[s][f], 0) / rows.length).toFixed(1);
console.log(`${rows.length} races judged by ${model}: preferred MiniHTML ${n('minihtml')}, Tailwind ${n('tailwind')}, tie ${n('tie')}`);
console.log(`completeness ${mean('minihtml', 'completeness')} vs ${mean('tailwind', 'completeness')}, quality ${mean('minihtml', 'quality')} vs ${mean('tailwind', 'quality')} (MiniHTML vs Tailwind)`);
console.log(`broken: MiniHTML ${rows.filter(r => r.minihtml.broken).length}, Tailwind ${rows.filter(r => r.tailwind.broken).length}`);
for (const r of rows) console.log(`  ${r.id} ${r.model}: ${r.better} — ${r.why}`);
