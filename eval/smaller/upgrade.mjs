// Rewrite MiniHTML 0.1 source into 0.2 spellings, one feature at a time, so
// each feature's saving can be measured on its own.
//   S  utilities as space-separated words after the head
//   R  row gapN -> rowN, col gapN -> stackN
//   H  h1..h6 -> # .. ######
//   L  a line may start with a utility (tagless div, preset tags)
//   A  a@url -> @url
//   D  drop what the new defaults already give (m0, list-none, field, btn, heading sizes, table lined)
//   B  label + field collapsed into `input Label | placeholder`
//   T  tabs for indentation (no language change)
import { readFileSync } from 'node:fs';
await import('./v1x.js');
await import('./v2x.js');
const { parseHead, utility, fromTailwind, TAGS, ALIAS, implicitTag } = globalThis.__mh1;
const { isUtilWord } = globalThis.__mh2;

const RAW = new Set(['style', 'script', 'pre', 'textarea']);
const RESET = /^(h[1-6]|p|ul|ol|menu|dl|dd|figure|blockquote|pre)$/;
const HEAD_DEF = { h1: ['2xl', 'bold'], h2: ['xl', 'semibold'], h3: ['lg', 'semibold'], h4: ['base', 'semibold'], h5: ['base', 'semibold'], h6: ['base', 'semibold'] };
const PRESET_TAG = { primary: 'button', ghost: 'button', chip: 'span', tag: 'span' };
const isUtil = c => !!(utility(c) || fromTailwind(c));
const canon = c => (utility(c) ? c : fromTailwind(c) || c);
const isField = (tag, type) => (tag === 'input' && !['checkbox', 'radio', 'range', 'color', 'file', 'submit', 'button', 'reset', 'image', 'hidden'].includes(type || 'text')) || tag === 'select' || tag === 'textarea';

function attrText(attrs) {
  if (!attrs.length) return '';
  return '[' + attrs.map(([k, v]) => (v === true ? k : /[\s"'\]]/.test(v) || v === '' ? `${k}="${v}"` : `${k}=${v}`)).join(' ') + ']';
}

// Parse every line once into a record we can rewrite.
function parse(src) {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const recs = [];
  const stack = [{ indent: -1, tag: 'body', raw: false }];
  const defs = new Set();
  for (const raw of lines) {
    if (!raw.trim()) { recs.push({ blank: true, raw }); continue; }
    const indent = raw.length - raw.trimStart().length;
    while (stack.length > 1 && indent <= stack.at(-1).indent) stack.pop();
    const parent = stack.at(-1);
    const text = raw.trim();
    const rec = { raw, indent, text, parentTag: parent.tag, parent: parent.rec, kids: [] };
    recs.push(rec);
    if (parent.rec) parent.rec.kids.push(rec);
    if (parent.raw) { rec.verbatim = true; continue; }
    if (/^(\||<|!|\/\/|- |-$|=)/.test(text)) {
      rec.kind = 'other';
      if (text.startsWith('=')) { const m = /^=([A-Za-z][\w-]*)/.exec(text); if (m) defs.add(m[1]); rec.tag = 'div'; }
      stack.push({ indent, tag: text.startsWith('- ') ? implicitTag(parent.tag) : 'div', raw: false, rec });
      continue;
    }
    const nm = /^[A-Za-z][\w-]*/.exec(text);
    if (nm && defs.has(nm[0])) { rec.kind = 'use'; stack.push({ indent, tag: 'div', raw: false, rec }); continue; }
    const h = parseHead(text);
    if (h.tag && !(TAGS.has(h.tag) || ALIAS[h.tag] || h.tag.includes('-'))) { rec.kind = 'prose'; stack.push({ indent, tag: 'div', raw: false, rec }); continue; }
    const tag = h.tag ? (ALIAS[h.tag] || h.tag) : implicitTag(parent.tag);
    rec.kind = 'el';
    rec.h = h;
    rec.tag = tag;
    rec.tagWritten = h.tag;
    rec.utils = h.classes.filter(isUtil);
    rec.plain = h.classes.filter(c => !isUtil(c));
    const isRaw = RAW.has(tag) && !/[>]/.test(text.slice((h.tag || '').length).split(' ')[0]);
    stack.push({ indent, tag, raw: isRaw, rec });
  }
  return recs;
}

export function upgrade(src, F) {
  const recs = parse(src);
  const drop = new Set();
  for (const r of recs) {
    if (r.kind !== 'el') continue;
    const h = r.h;
    let utils = [...r.utils];
    let attrs = [...h.attrs];
    let text = h.rest;
    let tagW = r.tagWritten;
    const type = h.type;
    if (text.startsWith('>')) { r.out = r.text; continue; }   // chains: leave as written

    // D: what the defaults now give
    if (F.D) {
      if (RESET.test(r.tag)) utils = utils.filter(u => !/^m[trblxy]?0$/.test(canon(u)));
      if (/^(ul|ol|menu)$/.test(r.tag) && utils.some(u => /display: (flex|grid)/.test((utility(canon(u)) || {}).css || '')))
        utils = utils.filter(u => !['list-none', 'p0', 'pl0'].includes(canon(u)));
      if (HEAD_DEF[r.tag]) {
        const [sz, wt] = HEAD_DEF[r.tag];
        const sizes = utils.filter(u => /^(xs|sm|base|lg|xl|[2-6]xl)$/.test(canon(u)));
        const wts = utils.filter(u => /^(light|normal|medium|semibold|bold|heavy)$/.test(canon(u)));
        if (sizes.length === 1 && canon(sizes[0]) === sz) utils = utils.filter(u => u !== sizes[0]);
        if (wts.length === 1 && canon(wts[0]) === wt) utils = utils.filter(u => u !== wts[0]);
      }
      if (r.tag === 'button' && utils.includes('btn')) utils = utils.filter(u => u !== 'btn');
      if (isField(r.tag, type)) utils = utils.filter(u => u !== 'field');
      if (r.tag === 'table') {
        utils = utils.filter(u => !['full', 'lined'].includes(canon(u)));
        attrs = attrs.filter(([k, v]) => !(k === 'style' && /^border-collapse:\s*collapse;?$/.test(String(v).trim())));
      }
    }
    // V: the avatar preset
    if (F.V && !/^(button|a|img)$/.test(r.tag)) {
      const has = x => utils.includes(x);
      const sz = utils.find(u => /^size\d+(px)?$/.test(u));
      if (has('circle') && has('center') && sz) {
        utils = utils.filter(u => !['circle', 'center', 'row', 'flex', 'semibold', 'sm', 'inline-flex'].includes(u) && !(u === sz && /^size(40px|10)$/.test(u)));
        utils.unshift('avatar');
      }
    }
    // U: hint is sm + muted
    if (F.U) {
      const mi = utils.indexOf('muted'), si = utils.indexOf('sm');
      if (mi >= 0 && si >= 0) { utils[mi] = 'hint'; utils.splice(utils.indexOf('sm'), 1); }
    }
    // Y: between on its own is a row
    if (F.Y && utils.includes('between') && utils.includes('row')) utils = utils.filter(u => u !== 'row');
    // R: one word for a row or stack with its gap
    if (F.R) {
      const gi = utils.findIndex(u => /^gap\d+(\.\d+)?$/.test(u));
      const di = utils.findIndex(u => ['row', 'col', 'stack', 'flex-col'].includes(u));
      if (gi >= 0 && di >= 0) {
        const n = utils[gi].slice(3);
        utils[di] = (utils[di] === 'row' ? 'row' : 'stack') + n;
        utils.splice(gi, 1);
      }
    }
    // B: a label holding `| Text` and one field, or a wrapper holding label[for] + field
    if (F.B && F.D) {
      const kids = (r.kids || []).filter(k => !k.blank);
      const LBL = new Set(['col', 'stack', 'gap1', 'stack1', 'sm', 'medium', 'text-sm', 'font-medium', 'flex-col', 'gap-1']);
      if (r.tag === 'label' && kids.length === 2 && kids[0].kind === 'other' && kids[0].text.startsWith('|') && kids[1].kind === 'el' && isField(kids[1].tag, kids[1].h.type) && !(kids[1].kids || []).length && utils.every(u => LBL.has(u)) && !text.trim()) {
        kids[1].labelText = kids[0].text.replace(/^\|\s?/, '');
        kids[1].lift = r.indent;
        drop.add(r); drop.add(kids[0]);
        continue;
      }
      if ((r.tagWritten == null || r.tag === 'div') && kids.length === 2 && !text.trim() && kids[0].kind === 'el' && kids[0].tag === 'label' && kids[1].kind === 'el' && isField(kids[1].tag, kids[1].h.type)
          && !(kids[0].kids || []).length && utils.every(u => ['col', 'stack', 'flex-col', 'stack1', 'stack2', 'gap1', 'gap2', 'gap-1', 'gap-2'].includes(u))) {
        const forId = (kids[0].h.attrs.find(a => a[0] === 'for') || [])[1];
        const fid = kids[1].h.id || (kids[1].h.attrs.find(a => a[0] === 'id') || [])[1];
        if (forId && forId === fid && kids[0].h.rest.startsWith(' ')) {
          kids[1].labelText = kids[0].h.rest.slice(1);
          kids[1].lift = r.indent;
          drop.add(r); drop.add(kids[0]);
          continue;
        }
      }
    }
    if (r.labelText != null) {
      // placeholder moves from [placeholder=…] or the text into `Label | placeholder`
      let ph = text.startsWith(' ') ? text.slice(1) : '';
      const pa = attrs.findIndex(a => a[0] === 'placeholder');
      if (pa >= 0) { ph = attrs[pa][1]; attrs.splice(pa, 1); }
      if (r.tag === 'select' && !ph) text = ' ' + r.labelText;
      else text = ' ' + r.labelText + ' | ' + ph;
      text = text.replace(/ \| $/, ' |');
    }

    // assemble
    const id = h.id ? '#' + h.id : '';
    const typ = type ? ':' + type : '';
    const plain = r.plain.map(c => '.' + c).join('');
    const css = h.css.map(c => `{${c}}`).join('') + (h.braceText != null ? `{${h.braceText}}` : '');
    const url = h.url != null ? '@' + h.url : '';
    const rep = h.repeat ? '*' + h.repeat : '';
    const at = attrText(attrs);
    let head;
    let words = '';
    if (!F.S) {
      head = (tagW || '') + typ + id + plain + utils.map(u => '.' + u).join('') + at + css + url + rep;
      if (!head) head = 'div';
    } else {
      let lead = tagW || '';
      let how = 'glued';
      // H: markdown headings
      if (F.H && /^h[1-6]$/.test(r.tag) && !typ && !id && !plain && !at && !css && !url && !rep) lead = '#'.repeat(+r.tag[1]);
      // A: a tagless line with a url is a link
      else if (F.A && r.tag === 'a' && !typ && !id && url) how = 'link';
      // L: a line may start with a utility
      else if (F.L && !typ && !id && !plain && utils.length) {
        const elKids = (r.kids || []).filter(k => !k.blank && !(k.kind === 'other' && k.text.startsWith('|')));
        if (F.N && tagW === 'p' && !elKids.length && text.trim() && !at && !css && !url && !rep && implicitTag(r.parentTag) === 'div' && !/^(p|h[1-6]|span|a|button|label)$/.test(r.parentTag)
            && !utils.some(u => { const x = utility(canon(u)); return !x || /display:/.test(x.css) || (x.group === 'preset' && x.base !== 'hint'); }))
          tagW = null;
        const p = utils.findIndex(u => PRESET_TAG[u] === r.tag);
        if (p >= 0) { const [u] = utils.splice(p, 1); utils.unshift(u); how = 'word'; }
        else if (tagW == null || (r.tag === 'div' && implicitTag(r.parentTag) === 'div')) how = 'word';
        if (how === 'word' && ((TAGS.has(utils[0]) && utils[0] !== 'col' && utils[0] !== 'circle') || ALIAS[utils[0]])) how = 'glued';
      }
      if (how === 'link') {
        head = url + at + css + rep;
        words = utils.length ? ' ' + utils.join(' ') : '';
      } else if (how === 'word') {
        head = utils.shift() + at + css + url + rep;
        words = utils.length ? ' ' + utils.join(' ') : '';
      } else {
        const tagless = !lead && !typ && !id && !plain;
        head = lead + typ + id + plain + (tagless && utils.length ? '.' + utils.shift() : '') + at + css + url + rep;
        if (!head) head = 'div';
        words = utils.length ? ' ' + utils.join(' ') : '';
      }
    }
    // text that would read as a utility (or a head part) is quoted
    if (F.S && text.startsWith(' ')) {
      const first = text.slice(1).split(' ')[0];
      if (isUtilWord(first) || /^(@|\[|\*\d)/.test(first) || (/^#{1,6}$/.test(first))) {
        if (!text.includes('"')) text = ` "${text.slice(1)}"`;
      }
    }
    r.out = head + words + text;
  }
  // write out
  const out = [];
  for (const r of recs) {
    if (drop.has(r)) continue;
    if (r.blank) { out.push(''); continue; }
    let indent = r.indent;
    // lifted fields take the indent of what was removed, and so do their descendants
    let p = r, lift = 0;
    while (p) { if (p.lift != null) { lift += p.indent - p.lift; } p = p.parent; }
    // dropped ancestors shift kids left by one level each
    let q = r.parent, dropped = 0;
    while (q) { if (drop.has(q) && q !== r) dropped++; q = q.parent; }
    indent = Math.max(0, r.verbatim ? r.indent - (lift ? lift : 0) : r.indent - lift);
    const body = r.out ?? r.text;
    out.push(r.verbatim ? r.raw.slice(Math.min(r.indent, lift)) : ' '.repeat(indent) + body);
  }
  let s = out.join('\n').replace(/\n{3,}/g, '\n\n');
  if (F.T) s = s.replace(/^( {2})+/gm, m => '\t'.repeat(m.length / 2));
  return s;
}

if (import.meta.url === "file://" + process.argv[1] && process.argv[2]) {
  const F = Object.fromEntries([...process.argv[2]].map(c => [c, true]));
  process.stdout.write(upgrade(readFileSync(process.argv[3], 'utf8'), F));
}
