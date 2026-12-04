#!/usr/bin/env node
// mh: compile MiniHTML to HTML.
//   mh page.mh                  HTML with one generated <style>, to stdout
//   mh page.mh -o page.html     write a file instead
//   mh page.mh --tailwind       HTML with Tailwind classes
//   mh page.mh --inline         HTML with style="" attributes
//   mh page.mh --stats          also estimate tokens in and out
//   cat page.mh | mh -          read stdin
// Diagnostics go to stderr. The exit code is 1 only on an error.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
await import(join(dirname(fileURLToPath(import.meta.url)), 'minihtml.js'));
const { compile, countTokens, VERSION } = globalThis.MiniHTML;

const args = process.argv.slice(2);
if (args.includes('--version')) { console.log(VERSION); process.exit(0); }
const oi = args.indexOf('-o');
const outFile = oi >= 0 ? args[oi + 1] : null;
const file = args.find((a, i) => (a === '-' || !a.startsWith('-')) && (oi < 0 || i !== oi + 1)) || '-';
if (file === '-' && process.stdin.isTTY) {
  console.error('usage: mh page.mh [-o page.html] [--tailwind | --inline] [--stats]');
  process.exit(2);
}
const mode = args.includes('--inline') ? 'inline' : args.includes('--tailwind') ? 'tailwind' : 'css';
const src = readFileSync(file === '-' ? 0 : file, 'utf8');
const r = compile(src, { mode });
if (outFile) writeFileSync(outFile, r.html + '\n'); else process.stdout.write(r.html + '\n');
for (const d of r.diagnostics) process.stderr.write(`${file}:${d.line}: ${d.level}: ${d.msg}\n`);
if (args.includes('--stats')) process.stderr.write(`≈ ${countTokens(src)} tokens of MiniHTML, ≈ ${countTokens(r.html)} of HTML\n`);
process.exitCode = r.diagnostics.some(d => d.level === 'error') ? 1 : 0;
