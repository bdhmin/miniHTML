// Claude token counts from the input side: total prompt tokens of each text,
// minus the same call's overhead measured on a one-character message.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
const SYS = 'Reply with OK.';
const call = (prompt) => new Promise((res, rej) => {
  const p = spawn('claude', ['-p', prompt, '--model', 'haiku', '--effort', 'low', '--tools', '', '--system-prompt', SYS, '--no-session-persistence', '--output-format', 'json', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--disable-slash-commands'], { cwd: '/tmp', stdio: ['ignore', 'pipe', 'pipe'] });
  let o = '', e = ''; p.stdout.on('data', d => o += d); p.stderr.on('data', d => e += d);
  p.on('close', c => { try { const u = JSON.parse(o).usage; res(u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens); } catch { rej(new Error(c + e.slice(0, 300))); } });
});
const dirs = process.argv.slice(2);
const files = readdirSync('corpus').filter(f => f.endsWith('.mh')).sort();
const base = await call('x');
const jobs = [];
for (const d of dirs) for (const f of files) jobs.push([d, f]);
const out = { overhead: base };
let i = 0;
async function worker() { while (i < jobs.length) { const [d, f] = jobs[i++]; const n = await call(readFileSync(`${d}/${f}`, 'utf8')); (out[d] ||= {})[f] = n - base + 1; } }
await Promise.all([1, 2, 3, 4].map(worker));
writeFileSync('claude-tokens.json', JSON.stringify(out, null, 1));
const groups = { examples: files.filter(f => f.startsWith('ex')), 'model-written': files.filter(f => !f.startsWith('ex')), all: files };
for (const d of dirs) console.log(d.padEnd(22), Object.entries(groups).map(([g, fs]) => `${g} ${fs.reduce((s, f) => s + out[d][f], 0)}`).join('   '));
