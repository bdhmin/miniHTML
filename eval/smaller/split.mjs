// tokens of page text vs markup vs script, per version
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
await import('./v1x.js'); await import('./v2x.js');
const P1 = globalThis.__mh1.parseHead, P2 = globalThis.__mh2.parseHead, TW = globalThis.__mh2.takeWords;
const RAW = /^(style|script|pre|textarea)\b/;
function split(src, v2) {
  const text = [], script = [];
  let rawIndent = -1;
  for (const line of src.split('\n')) {
    if (!line.trim()) continue;
    const ind = line.length - line.trimStart().length, t = line.trim();
    if (rawIndent >= 0 && ind > rawIndent) { script.push(line); continue; }
    rawIndent = -1;
    if (RAW.test(t) && !/^\w+[^ ]*>/.test(t)) rawIndent = ind;
    if (/^(\/\/|<|!|=)/.test(t)) continue;
    if (/^\| ?/.test(t)) { text.push(' ' + t.replace(/^\| ?/, '')); continue; }
    if (/^- /.test(t)) { text.push(' ' + t.slice(2).split(/ \| /).join(' ')); continue; }
    if (/^[A-Z]/.test(t) && !/^[A-Z][\w-]*$/.test(t)) {        // def use or prose: args/text
      const sp = t.indexOf(' '); if (sp > 0) text.push(' ' + t.slice(sp + 1).split(/\s*\|\s*/).join(' ')); continue;
    }
    let h = (v2 ? P2 : P1)(t.replace(/^#{1,6}(?= |$)/, 'h1'));
    if (v2) TW(h);
    let rest = h.rest;
    while (rest.startsWith('>')) { h = (v2 ? P2 : P1)(rest.slice(1)); if (v2) TW(h); rest = h.rest; }
    if (rest.startsWith(' ')) text.push(' ' + rest.slice(1).replace(/^"|"$/g, '').split(/\s*\|\s*/).join(' '));
  }
  return { text: text.join(''), script: script.join('\n') };
}
const out = {};
for (const f of readdirSync('corpus')) {
  out[f] = { v1: split(readFileSync('corpus/' + f, 'utf8'), false), v2: split(readFileSync('var/SRHLADBYVUN/' + f, 'utf8'), true) };
}
writeFileSync('split.json', JSON.stringify(out));
