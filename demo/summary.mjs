// node demo/summary.mjs   prints a Markdown table of every saved race in demo/runs
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = join(dirname(fileURLToPath(import.meta.url)), process.env.RUNS || 'runs');
const runs = readdirSync(dir).filter(f => f.endsWith('.json') && !f.startsWith('judge')).map(f => JSON.parse(readFileSync(join(dir, f), 'utf8')));
const s = ms => (ms / 1000).toFixed(1) + ' s';
const med = a => { const b = [...a].sort((x, y) => x - y); return b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2; };
const name = m => m.replace(/^claude-/, '').replace(/-(\d+)-(\d+)$/, ' $1.$2');
console.log('| page | model | HTML + Tailwind | MiniHTML | fewer tokens | sooner |');
console.log('|---|---|---|---|---|---|');
const tok = [], time = [];
for (const r of runs.sort((a, b) => a.id.localeCompare(b.id) || a.model.localeCompare(b.model))) {
  const t = r.tailwind, m = r.minihtml;
  tok.push(t.outputTokens / m.outputTokens); time.push(t.last / m.last);
  console.log(`| ${r.id} | ${name(r.model)} | ${t.outputTokens.toLocaleString()} tokens, ${s(t.last)} | ${m.outputTokens.toLocaleString()} tokens, ${s(m.last)} | ${(t.outputTokens / m.outputTokens).toFixed(1)}× | ${(t.last / m.last).toFixed(1)}× |`);
}
console.log(`\nMedian over ${runs.length} races: ${med(tok).toFixed(1)}× fewer output tokens, finished ${med(time).toFixed(1)}× sooner.`);
