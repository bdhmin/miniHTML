// node demo/race/server.mjs  →  http://localhost:4747
// /?prompt=dashboard&model=opus runs a live race; /?replay=<file> replays a
// saved one from demo/runs at its recorded speed.
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { race } from './race.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const runs = join(here, '..', 'runs');
const prompts = JSON.parse(readFileSync(join(here, 'prompts.json'), 'utf8'));
const send = (res, type, body) => { res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body); };

createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/') return send(res, 'text/html; charset=utf-8', readFileSync(join(here, 'race.html')));
  if (u.pathname === '/minihtml.js') return send(res, 'text/javascript', readFileSync(join(here, '..', '..', 'scripts', 'minihtml.js')));
  if (u.pathname === '/prompts') return send(res, 'application/json', JSON.stringify(prompts));
  if (u.pathname === '/runs') return send(res, 'application/json', JSON.stringify(readdirSync(runs).filter(f => f.endsWith('.json')).sort().reverse()));
  if (u.pathname.startsWith('/runs/')) return send(res, 'application/json', readFileSync(join(runs, decodeURIComponent(u.pathname.slice(6)).replace(/[\/\\]/g, ''))));
  if (u.pathname === '/run') {
    const p = prompts.find(x => x.id === u.searchParams.get('prompt'));
    const prompt = p ? p.prompt : u.searchParams.get('text');
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    try {
      const r = await race({ id: p?.id || 'custom', prompt, model: u.searchParams.get('model') || 'opus' }, e => res.write(`data: ${JSON.stringify(e)}\n\n`));
      res.write(`data: ${JSON.stringify({ type: 'saved', file: r.file })}\n\n`);
    } catch (e) { res.write(`data: ${JSON.stringify({ type: 'error', message: String(e.message || e) })}\n\n`); }
    return res.end();
  }
  res.writeHead(404); res.end();
}).listen(+process.env.PORT || 4747, () => console.log(`race on http://localhost:${process.env.PORT || 4747}`));
