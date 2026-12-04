// node demo/record.mjs <run file> [out.mp4]
// Replays a saved race at its recorded speed in headless Chromium, records it
// at 1920×1080, holds the result, and writes an H.264 MP4 X and phones play.
// Needs the race server running (node demo/race/server.mjs) and Playwright.
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [file, out = join(here, 'race.mp4')] = process.argv.slice(2);
const pw = process.env.PLAYWRIGHT || 'playwright';
const { chromium } = await import(pw);
const tmp = join(here, 'runs', '.video'); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: tmp, size: { width: 1920, height: 1080 } } });
const p = await ctx.newPage();
await p.goto(`http://localhost:${process.env.PORT || 4747}/?replay=${encodeURIComponent(file)}&lead=2600&intro=1`);
await p.waitForFunction(() => window.raceDone, null, { timeout: 180000 });
await p.waitForTimeout(+(process.env.HOLD || 5000));
await ctx.close(); await b.close();
const webm = join(tmp, readdirSync(tmp).find(f => f.endsWith('.webm')));
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
// the first ~0.6 s of a Playwright recording is the page loading: start after it
execFileSync(ffmpeg, ['-y', '-ss', '0.6', '-i', webm, '-r', '30', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-g', '60', '-movflags', '+faststart', '-an', out], { stdio: 'inherit' });
console.log('wrote', out);
