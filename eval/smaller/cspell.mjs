import { writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
const call = (prompt) => new Promise((res, rej) => {
  const p = spawn('claude', ['-p', prompt, '--model', 'haiku', '--effort', 'low', '--tools', '', '--system-prompt', 'Reply with OK.', '--no-session-persistence', '--output-format', 'json', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--disable-slash-commands'], { cwd: '/tmp', stdio: ['ignore', 'pipe', 'pipe'] });
  let o = ''; p.stdout.on('data', d => o += d);
  p.on('close', c => { try { const u = JSON.parse(o).usage; res(u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens); } catch (e) { rej(e); } });
});
// each pair: [0.1 line, 0.2 line]; a line is repeated 20 times under a parent so boundaries wash out
const pairs = [
  ['  p.muted Hello', '  p muted Hello'],
  ['  div.row.between Hi', '  div row between Hi'],
  ['  .card.col.gap4', '  card stack4'],
  ['  .row.gap3', '  row3'],
  ['  h1.2xl.bold.m0 Welcome back', '  # Welcome back'],
  ['  h2 Pricing', '  ## Pricing'],
  ['  a@/docs Docs', '  @/docs Docs'],
  ['  button.primary Save', '  primary Save'],
  ['  span.chip Open', '  chip Open'],
  ['  p.sm.muted.m0 Due soon', '  hint Due soon'],
  ['  .circle.size40px.row.center.bg-blue1.semibold.sm AK', '  avatar bg-blue1 AK'],
  ['  label.col.gap1.sm.medium\n    | Email\n    input:email.field[name=email] you@x.com', '  input:email[name=email] Email | you@x.com'],
  ['  ul.row.gap6.list-none.m0', '  ul row6'],
];
const N = 20;
const base = await call('x');
const rows = [];
for (const [a, b] of pairs) {
  const ca = (await call('div\n' + Array(N).fill(a).join('\n'))) - base, cb = (await call('div\n' + Array(N).fill(b).join('\n'))) - base;
  rows.push({ a, b, ta: +(ca / N).toFixed(2), tb: +(cb / N).toFixed(2) });
  console.log(JSON.stringify(rows.at(-1)));
}
writeFileSync('claude-spell.json', JSON.stringify(rows, null, 1));
