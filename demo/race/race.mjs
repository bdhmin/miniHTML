// The race: one prompt, one model, two answers written at the same time.
// Left is asked for HTML + Tailwind, right for MiniHTML (with the skill as its
// system prompt). Both get the same quality instruction, no tools and no
// extended thinking. Every text delta is timed from the moment both requests
// start, so a saved run replays at its real speed.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const POLISH = 'Make it look polished and production-quality, with realistic content. Invent every name and detail; use nothing you may know about the person running this. Start writing the page at once, top to bottom, without planning it first.';
// RACE_SCRUB="Real Name=Sam Lee;real@mail=sam@example.com" replaces anything
// personal the CLI's context let slip into an answer before a run is saved.
const SCRUB = (process.env.RACE_SCRUB || '').split(';').filter(Boolean).map(p => p.split('='));
const scrub = t => SCRUB.reduce((s, [a, b]) => s.split(a).join(b ?? ''), t);
const skill = readFileSync(join(root, 'SKILL.md'), 'utf8').replace(/^---[\s\S]*?---\n/, '');

export const SYSTEM = {
  tailwind: `You are writing a web page. Write one complete, self-contained HTML document styled with Tailwind CSS loaded from its CDN: <script src="https://cdn.tailwindcss.com"></script>. Put any JavaScript the page needs in a <script> at the end of the body. ${POLISH} Reply with the HTML only: no explanation and no Markdown fences.`,
  minihtml: `You are writing a web page in MiniHTML, which a compiler turns into HTML and CSS. This is how to write it:\n\n${skill}\n\nStart with a \`! Page title\` line so it compiles to a full page. ${POLISH} Reply with the MiniHTML source only: no explanation and no Markdown fences.`,
};

function ask(side, prompt, model, effort, t0, emit) {
  return new Promise((resolve, reject) => {
    const args = ['-p', prompt, '--model', model, '--effort', effort, '--tools', '', '--system-prompt', SYSTEM[side],
      '--no-session-persistence', '--output-format', 'stream-json', '--include-partial-messages', '--verbose',
      '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--disable-slash-commands'];
    // no extended thinking on either side, as in the evals: the race is about
    // writing the page, and thinking would be the same work on both sides
    const env = { ...process.env, MAX_THINKING_TOKENS: '0' };
    const p = spawn('claude', args, { cwd: '/tmp', stdio: ['ignore', 'pipe', 'pipe'], env });
    let buf = '', text = '', first = null, result = null, modelId = null, started = null, thinking = 0, messages = 0;
    p.stdout.on('data', d => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (!line.trim()) continue;
        let m; try { m = JSON.parse(line); } catch { continue; }
        if (m.type === 'stream_event' && m.event.type === 'message_start') { modelId = m.event.message.model; messages++; if (started == null) started = Date.now() - t0; }
        if (m.type === 'stream_event' && m.event.type === 'content_block_delta' && m.event.delta.type === 'thinking_delta') thinking += m.event.delta.thinking.length;
        if (m.type === 'stream_event' && m.event.type === 'content_block_delta' && m.event.delta.type === 'text_delta') {
          const t = Date.now() - t0;
          if (first == null) first = t;
          text += m.event.delta.text;
          emit({ side, type: 'delta', t, text: m.event.delta.text });
        }
        if (m.type === 'result') result = m;
      }
    });
    let err = '';
    p.stderr.on('data', d => (err += d));
    p.on('close', code => {
      const t = Date.now() - t0;
      if (!result) return reject(new Error(`${side}: claude exited ${code} ${err.slice(0, 400)}`));
      const out = { side, model: modelId, started, first, last: t, text, outputTokens: result.usage.output_tokens, usage: result.usage, apiMs: result.duration_api_ms, thinkingChars: thinking, messages };
      emit({ side, type: 'done', t, outputTokens: out.outputTokens, first, model: modelId });
      resolve(out);
    });
  });
}

// Run both sides at once. `emit` sees every event; the whole run is returned
// and saved under demo/runs so it can be replayed and recorded later.
export async function race({ id = 'custom', prompt, model = 'opus', effort = 'low' }, emit = () => {}) {
  const t0 = Date.now();
  const events = [];
  const tap = e => { events.push(e); emit(e); };
  tap({ type: 'start', t: 0, prompt, model });
  const [tw, mh] = await Promise.all([ask('tailwind', prompt, model, effort, t0, tap), ask('minihtml', prompt, model, effort, t0, tap)]);
  for (const side of [tw, mh]) side.text = scrub(side.text);
  for (const e of events) if (e.text) e.text = scrub(e.text);
  const run = { id, prompt, model: mh.model || model, effort, at: new Date(t0).toISOString(), tailwind: tw, minihtml: mh, events };
  mkdirSync(join(here, '..', 'runs'), { recursive: true });
  const file = `${id}-${model}-${run.at.replace(/[:.]/g, '-')}.json`;
  writeFileSync(join(here, '..', 'runs', file), JSON.stringify(run));
  return { ...run, file };
}

// node race.mjs <prompt id> [model] [effort]   runs one race and prints the numbers
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [id = 'dashboard', model = 'opus', effort = 'low'] = process.argv.slice(2);
  const p = JSON.parse(readFileSync(join(here, 'prompts.json'), 'utf8')).find(x => x.id === id);
  const r = await race({ id, prompt: p.prompt, model, effort });
  const s = x => (x / 1000).toFixed(1) + ' s';
  console.log(`${r.file}\n${r.model}  tailwind ${r.tailwind.outputTokens} tok, done ${s(r.tailwind.last)}  |  minihtml ${r.minihtml.outputTokens} tok, done ${s(r.minihtml.last)}  |  ${(r.tailwind.outputTokens / r.minihtml.outputTokens).toFixed(1)}x fewer tokens, ${(r.tailwind.last / r.minihtml.last).toFixed(1)}x sooner`);
}
