// MiniHTML — HTML and CSS spelled for the tokenizer.
//
// One line is one element. Indentation is nesting, so nothing ever closes.
// After the tag come utilities, separated by spaces, then the text:
// `p muted sm Hello`. A utility compiles to real CSS. Every utility is spelled
// in one of the two shapes tokenizers spend the fewest tokens on: a whole
// English word after a space (` muted`, ` card` — 1 token; after a dot,
// `.muted` is 2) or a short prefix and a number (` p4`, ` row3` — 2 tokens).
// Initialisms like Emmet's `jcsb` look short and cost 3, so there are none.
// Plain elements already look finished (no stray margins, sized headings,
// controls that look like controls), so a page spends no words on them.
// 0.1 spellings (`p.muted.m0`) still compile. SPEC.md has the grammar; this
// file is the whole implementation.
//
// Works as a classic <script> (sets globalThis.MiniHTML) and as a side-effect
// import from Node (`import './minihtml.js'; globalThis.MiniHTML`).
(() => {
'use strict';
const VERSION = '0.3.0';

// ------------------------------------------------------------------ palette
// Tailwind's palette, because models already know it: `blue7` is blue-700.
// A bare colour is shade 6; shade 0 is 50.
const PALETTE = {
  slate:   'f8fafc f1f5f9 e2e8f0 cbd5e1 94a3b8 64748b 475569 334155 1e293b 0f172a',
  gray:    'f9fafb f3f4f6 e5e7eb d1d5db 9ca3af 6b7280 4b5563 374151 1f2937 111827',
  red:     'fef2f2 fee2e2 fecaca fca5a5 f87171 ef4444 dc2626 b91c1c 991b1b 7f1d1d',
  orange:  'fff7ed ffedd5 fed7aa fdba74 fb923c f97316 ea580c c2410c 9a3412 7c2d12',
  amber:   'fffbeb fef3c7 fde68a fcd34d fbbf24 f59e0b d97706 b45309 92400e 78350f',
  yellow:  'fefce8 fef9c3 fef08a fde047 facc15 eab308 ca8a04 a16207 854d0e 713f12',
  green:   'f0fdf4 dcfce7 bbf7d0 86efac 4ade80 22c55e 16a34a 15803d 166534 14532d',
  emerald: 'ecfdf5 d1fae5 a7f3d0 6ee7b7 34d399 10b981 059669 047857 065f46 064e3b',
  teal:    'f0fdfa ccfbf1 99f6e4 5eead4 2dd4bf 14b8a6 0d9488 0f766e 115e59 134e4a',
  cyan:    'ecfeff cffafe a5f3fc 67e8f9 22d3ee 06b6d4 0891b2 0e7490 155e75 164e63',
  sky:     'f0f9ff e0f2fe bae6fd 7dd3fc 38bdf8 0ea5e9 0284c7 0369a1 075985 0c4a6e',
  blue:    'eff6ff dbeafe bfdbfe 93c5fd 60a5fa 3b82f6 2563eb 1d4ed8 1e40af 1e3a8a',
  indigo:  'eef2ff e0e7ff c7d2fe a5b4fc 818cf8 6366f1 4f46e5 4338ca 3730a3 312e81',
  violet:  'f5f3ff ede9fe ddd6fe c4b5fd a78bfa 8b5cf6 7c3aed 6d28d9 5b21b6 4c1d95',
  purple:  'faf5ff f3e8ff e9d5ff d8b4fe c084fc a855f7 9333ea 7e22ce 6b21a8 581c87',
  pink:    'fdf2f8 fce7f3 fbcfe8 f9a8d4 f472b6 ec4899 db2777 be185d 9d174d 831843',
  rose:    'fff1f2 ffe4e6 fecdd3 fda4af fb7185 f43f5e e11d48 be123c 9f1239 881337',
  zinc:    'fafafa f4f4f5 e4e4e7 d4d4d8 a1a1aa 71717a 52525b 3f3f46 27272a 18181b',
  neutral: 'fafafa f5f5f5 e5e5e5 d4d4d4 a3a3a3 737373 525252 404040 262626 171717',
  stone:   'fafaf9 f5f5f4 e7e5e4 d6d3d1 a8a29e 78716c 57534e 44403c 292524 1c1917',
  lime:    'f7fee7 ecfccb d9f99d bef264 a3e635 84cc16 65a30d 4d7c0f 3f6212 365314',
  fuchsia: 'fdf4ff fae8ff f5d0fe f0abfc e879f9 d946ef c026d3 a21caf 86198f 701a75',
};
// The last five are English words too ("stone walls", "neutral"), so they are
// colours only with a shade or a prefix: `stone5`, `bg-lime1`, never bare.
const WORDY_HUES = new Set(['zinc', 'neutral', 'stone', 'lime', 'fuchsia']);
for (const k in PALETTE) PALETTE[k] = PALETTE[k].split(' ').map(h => '#' + h);
const shadeName = d => (d === 0 ? 50 : d * 100);

// Seven words that say what a colour is for, not what it is. Changing the
// theme is changing these, once.
const THEME = {
  ink: ['#111827', 'gray-900'], muted: ['#6b7280', 'gray-500'], faint: ['#9ca3af', 'gray-400'],
  line: ['#e5e7eb', 'gray-200'], surface: ['#ffffff', 'white'], sunk: ['#f9fafb', 'gray-50'],
  accent: ['#2563eb', 'blue-600'], danger: ['#dc2626', 'red-600'], ok: ['#16a34a', 'green-600'],
  warn: ['#d97706', 'amber-600'],
};
const TEXT_THEME = ['ink', 'muted', 'faint', 'accent', 'danger', 'ok', 'warn'];

// ------------------------------------------------------------ vocabulary
// name -> [css, tailwind, group]. `css` is declarations, `tailwind` the
// classes a model would otherwise have written for the same thing.
const SH = {
  sm: '0 1px 2px 0 rgb(0 0 0 / .05)',
  md: '0 1px 3px 0 rgb(0 0 0 / .1), 0 1px 2px -1px rgb(0 0 0 / .1)',
  lg: '0 10px 15px -3px rgb(0 0 0 / .1), 0 4px 6px -4px rgb(0 0 0 / .1)',
  xl: '0 20px 25px -5px rgb(0 0 0 / .1), 0 8px 10px -6px rgb(0 0 0 / .1)',
};
const BTN = 'display: inline-flex; align-items: center; justify-content: center; gap: .5rem; padding: .5rem 1rem; border-radius: .5rem; border: 1px solid var(--line); background: var(--surface); color: var(--ink); font: inherit; font-weight: 500; cursor: pointer; white-space: nowrap';
const BTN_TW = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-gray-200 bg-white text-gray-900 font-medium cursor-pointer whitespace-nowrap';
// Presets that also style what is inside them, emitted as a second rule.
const NESTED = { lined: ['th, td', 'padding: .5rem .75rem; border-bottom: 1px solid var(--line); text-align: left'] };

// ------------------------------------------------------------ defaults
// What a plain element looks like before any utility touches it. Each part
// is [css, tailwind]. Utilities always win: in css mode these are :where()
// rules with no specificity, inline they come first in style="", and in
// tailwind mode a part is left out when a utility sets the same property.
// They exist so the model spends no tokens on what nearly every page wants:
// no stray margins, headings that look like headings, buttons and fields
// that look like controls, tables with ruled cells, lists laid out as rows
// or columns without bullets.
const FIELD_SKIP = ['checkbox', 'radio', 'range', 'color', 'file', 'submit', 'button', 'reset', 'image', 'hidden'];
const BTN_PARTS = [
  ['display: inline-flex; align-items: center; justify-content: center', 'inline-flex items-center justify-center'], ['gap: .5rem', 'gap-2'],
  ['padding: .5rem 1rem', 'px-4 py-2'], ['border-radius: .5rem', 'rounded-lg'], ['border: 1px solid var(--line)', 'border border-gray-200'],
  ['background: var(--surface)', 'bg-white'], ['color: var(--ink)', 'text-gray-900'], ['font: inherit', ''], ['font-weight: 500', 'font-medium'], ['cursor: pointer', 'cursor-pointer'], ['white-space: nowrap', 'whitespace-nowrap'],
];
const FIELD_PARTS = [
  ['display: block', 'block'], ['width: 100%', 'w-full'], ['padding: .5rem .75rem', 'px-3 py-2'], ['border: 1px solid var(--line)', 'border border-gray-200'],
  ['border-radius: .5rem', 'rounded-lg'], ['background: var(--surface)', 'bg-white'], ['color: var(--ink)', 'text-gray-900'], ['font: inherit', ''],
  // a label around the field sets its own text small and medium; the field keeps body text
  ['font-size: 1rem; line-height: 1.5rem', 'text-base'], ['font-weight: 400', 'font-normal'],
];
const BASE = {
  reset: { sel: 'h1, h2, h3, h4, h5, h6, p, ul, ol, menu, dl, dd, figure, blockquote, pre', parts: [['margin: 0', '']],
    match: el => /^(h[1-6]|p|ul|ol|menu|dl|dd|figure|blockquote|pre)$/.test(el.tag) },
  h1: { sel: 'h1', parts: [['font-size: 1.5rem; line-height: 2rem', 'text-2xl'], ['font-weight: 700', 'font-bold']], match: el => el.tag === 'h1' },
  h2: { sel: 'h2', parts: [['font-size: 1.25rem; line-height: 1.75rem', 'text-xl'], ['font-weight: 600', 'font-semibold']], match: el => el.tag === 'h2' },
  h3: { sel: 'h3', parts: [['font-size: 1.125rem; line-height: 1.75rem', 'text-lg'], ['font-weight: 600', 'font-semibold']], match: el => el.tag === 'h3' },
  h4: { sel: 'h4, h5, h6', parts: [['font-size: 1rem; line-height: 1.5rem', 'text-base'], ['font-weight: 600', 'font-semibold']], match: el => /^h[4-6]$/.test(el.tag) },
  button: { sel: 'button', parts: BTN_PARTS, match: el => el.tag === 'button' && !el.utils.some(u => ['btn', 'primary', 'ghost', 'chip', 'tag'].includes(u.base) && !u.pseudo.length && !u.media.length) },
  field: { sel: `input:not(${FIELD_SKIP.map(t => `[type=${t}]`).join(', ')}), select, textarea`, parts: FIELD_PARTS,
    match: el => ((el.tag === 'input' && !FIELD_SKIP.includes(typeOf(el))) || el.tag === 'select' || el.tag === 'textarea') && !el.utils.some(u => u.base === 'field' && !u.pseudo.length) },
  label: { sel: 'label:has(> :is(input:not([type=checkbox], [type=radio]), select, textarea))',
    parts: [['display: flex; flex-direction: column', 'flex flex-col'], ['gap: .25rem', 'gap-1'], ['font-size: .875rem; line-height: 1.25rem', 'text-sm'], ['font-weight: 500', 'font-medium']],
    match: el => el.tag === 'label' && el.kids.some(k => (k.tag === 'input' && !['checkbox', 'radio'].includes(typeOf(k))) || k.tag === 'select' || k.tag === 'textarea') },
  table: { sel: 'table', parts: [['width: 100%', 'w-full'], ['border-collapse: collapse', 'border-collapse']],
    nested: ['th, td', 'padding: .5rem .75rem; border-bottom: 1px solid var(--line); text-align: left', '[&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:border-b [&_th]:border-gray-200 [&_td]:px-3 [&_td]:py-2 [&_td]:text-left [&_td]:border-b [&_td]:border-gray-200'],
    match: el => el.tag === 'table' && !el.utils.some(u => u.base === 'lined') },
  // a list given a layout (row, stack3, cols2…), or whose items have one, is a
  // layout, not a bulleted list
  list: { sel: null, parts: [['list-style: none', ''], ['padding-left: 0', '']],
    match: el => /^(ul|ol|menu)$/.test(el.tag) && (el.utils.some(u => !u.pseudo.length && !u.media.length && /display: (flex|grid)/.test(u.css))
      || el.kids.some(k => k.tag === 'li' && [k, ...k.kids.filter(c => c.tag)].some(n => n.utils.some(u => !u.pseudo.length && !u.media.length)))) },
  img: { sel: 'img', parts: [['max-width: 100%; height: auto', '']], match: el => el.tag === 'img' },
  // links read as links in text, and take the colour around them in a bar
  link: { sel: 'a', parts: [['color: var(--accent)', 'text-blue-600'], ['text-decoration: none', 'no-underline']], match: (el, bar) => el.tag === 'a' && !bar,
    extra: [':where(a:hover) { text-decoration: underline }'] },
  barlink: { sel: 'nav a, header a, footer a, menu a', parts: [['color: inherit', ''], ['text-decoration: none', '']], match: (el, bar) => el.tag === 'a' && bar },
};
const typeOf = el => (el.attrs.find(a => a[0] === 'type') || [])[1] || (el.tag === 'input' ? 'text' : '');
const propsOf = css => css.split(';').map(d => d.split(':')[0].trim()).filter(Boolean);
const clash = (a, b) => a === b || a.startsWith(b + '-') || b.startsWith(a + '-');
const WORDS = {
  // layout
  block: ['display: block', 'block', 'layout'],
  inline: ['display: inline', 'inline', 'layout'],
  'inline-block': ['display: inline-block', 'inline-block', 'layout'],
  flex: ['display: flex', 'flex', 'layout'],
  grid: ['display: grid', 'grid', 'layout'],
  hidden: ['display: none', 'hidden', 'layout'],
  row: ['display: flex; flex-direction: row; align-items: center', 'flex flex-row items-center', 'layout'],
  col: ['display: flex; flex-direction: column', 'flex flex-col', 'layout'],
  stack: ['display: flex; flex-direction: column', 'flex flex-col', 'layout'],
  wrap: ['flex-wrap: wrap', 'flex-wrap', 'layout'],
  // `center` centres children and nothing else: text-align inherits, and a
  // centred dialog must not centre every label inside it.
  center: ['align-items: center; justify-content: center', 'items-center justify-center', 'layout'],
  'text-center': ['text-align: center', 'text-center', 'type'],
  between: ['justify-content: space-between', 'justify-between', 'layout'],
  around: ['justify-content: space-around', 'justify-around', 'layout'],
  evenly: ['justify-content: space-evenly', 'justify-evenly', 'layout'],
  start: ['justify-content: flex-start', 'justify-start', 'layout'],
  end: ['justify-content: flex-end', 'justify-end', 'layout'],
  top: ['align-items: flex-start', 'items-start', 'layout'],
  middle: ['align-items: center', 'items-center', 'layout'],
  bottom: ['align-items: flex-end', 'items-end', 'layout'],
  baseline: ['align-items: baseline', 'items-baseline', 'layout'],
  stretch: ['align-items: stretch', 'items-stretch', 'layout'],
  grow: ['flex: 1 1 0%', 'flex-1', 'layout'],
  shrink0: ['flex-shrink: 0', 'shrink-0', 'layout'],
  'mx-auto': ['margin-inline: auto', 'mx-auto', 'layout'],
  'my-auto': ['margin-block: auto', 'my-auto', 'layout'],
  'mt-auto': ['margin-top: auto', 'mt-auto', 'layout'],
  'mb-auto': ['margin-bottom: auto', 'mb-auto', 'layout'],
  'ml-auto': ['margin-left: auto', 'ml-auto', 'layout'],
  'mr-auto': ['margin-right: auto', 'mr-auto', 'layout'],
  full: ['width: 100%', 'w-full', 'size'],
  'h-full': ['height: 100%', 'h-full', 'size'],
  'h-screen': ['height: 100vh', 'h-screen', 'size'],
  'min-h-screen': ['min-height: 100vh', 'min-h-screen', 'size'],
  prose: ['max-width: 65ch', 'max-w-prose', 'size'],
  'aspect-square': ['aspect-ratio: 1 / 1', 'aspect-square', 'size'],
  'aspect-video': ['aspect-ratio: 16 / 9', 'aspect-video', 'size'],
  cover: ['object-fit: cover', 'object-cover', 'size'],
  // box
  round: ['border-radius: .5rem', 'rounded-lg', 'box'],
  'round-sm': ['border-radius: .25rem', 'rounded', 'box'],
  'round-lg': ['border-radius: .75rem', 'rounded-xl', 'box'],
  'round-xl': ['border-radius: 1rem', 'rounded-2xl', 'box'],
  'round-2xl': ['border-radius: 1.5rem', 'rounded-3xl', 'box'],
  'round-none': ['border-radius: 0', 'rounded-none', 'box'],
  pill: ['border-radius: 9999px', 'rounded-full', 'box'],
  circle: ['border-radius: 50%', 'rounded-full', 'box'],
  square: ['border-radius: 0', 'rounded-none', 'box'],
  border: ['border: 1px solid var(--line)', 'border border-gray-200', 'box'],
  bt: ['border-top: 1px solid var(--line)', 'border-t border-gray-200', 'box'],
  bb: ['border-bottom: 1px solid var(--line)', 'border-b border-gray-200', 'box'],
  bl: ['border-left: 1px solid var(--line)', 'border-l border-gray-200', 'box'],
  br: ['border-right: 1px solid var(--line)', 'border-r border-gray-200', 'box'],
  'no-border': ['border: 0', 'border-0', 'box'],
  shadow: ['box-shadow: ' + SH.md, 'shadow', 'box'],
  'shadow-sm': ['box-shadow: ' + SH.sm, 'shadow-sm', 'box'],
  'shadow-lg': ['box-shadow: ' + SH.lg, 'shadow-lg', 'box'],
  'shadow-xl': ['box-shadow: ' + SH.xl, 'shadow-xl', 'box'],
  ring: ['box-shadow: 0 0 0 2px var(--accent)', 'ring-2 ring-blue-600', 'box'],
  clip: ['overflow: hidden', 'overflow-hidden', 'box'],
  scroll: ['overflow: auto', 'overflow-auto', 'box'],
  relative: ['position: relative', 'relative', 'box'],
  absolute: ['position: absolute', 'absolute', 'box'],
  fixed: ['position: fixed', 'fixed', 'box'],
  sticky: ['position: sticky', 'sticky', 'box'],
  pointer: ['cursor: pointer', 'cursor-pointer', 'box'],
  ease: ['transition: all .15s ease', 'transition', 'box'],
  sr: ['position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap', 'sr-only', 'box'],
  'list-none': ['list-style: none; padding-left: 0', 'list-none pl-0', 'box'],
  // marks the element a `group-hover:` inside it reads; it has no look of its own
  group: ['--group: 1', 'group', 'box'],
  // type
  xs: ['font-size: .75rem; line-height: 1rem', 'text-xs', 'type'],
  sm: ['font-size: .875rem; line-height: 1.25rem', 'text-sm', 'type'],
  base: ['font-size: 1rem; line-height: 1.5rem', 'text-base', 'type'],
  lg: ['font-size: 1.125rem; line-height: 1.75rem', 'text-lg', 'type'],
  xl: ['font-size: 1.25rem; line-height: 1.75rem', 'text-xl', 'type'],
  '2xl': ['font-size: 1.5rem; line-height: 2rem', 'text-2xl', 'type'],
  '3xl': ['font-size: 1.875rem; line-height: 2.25rem', 'text-3xl', 'type'],
  '4xl': ['font-size: 2.25rem; line-height: 2.5rem', 'text-4xl', 'type'],
  '5xl': ['font-size: 3rem; line-height: 1', 'text-5xl', 'type'],
  '6xl': ['font-size: 3.75rem; line-height: 1', 'text-6xl', 'type'],
  light: ['font-weight: 300', 'font-light', 'type'],
  normal: ['font-weight: 400', 'font-normal', 'type'],
  medium: ['font-weight: 500', 'font-medium', 'type'],
  semibold: ['font-weight: 600', 'font-semibold', 'type'],
  bold: ['font-weight: 700', 'font-bold', 'type'],
  heavy: ['font-weight: 900', 'font-black', 'type'],
  italic: ['font-style: italic', 'italic', 'type'],
  uppercase: ['text-transform: uppercase', 'uppercase', 'type'],
  lowercase: ['text-transform: lowercase', 'lowercase', 'type'],
  capitalize: ['text-transform: capitalize', 'capitalize', 'type'],
  mono: ['font-family: ui-monospace, SFMono-Regular, Menlo, monospace', 'font-mono', 'type'],
  serif: ['font-family: ui-serif, Georgia, serif', 'font-serif', 'type'],
  sans: ['font-family: ui-sans-serif, system-ui, sans-serif', 'font-sans', 'type'],
  left: ['text-align: left', 'text-left', 'type'],
  right: ['text-align: right', 'text-right', 'type'],
  tight: ['line-height: 1.25', 'leading-tight', 'type'],
  snug: ['line-height: 1.375', 'leading-snug', 'type'],
  relaxed: ['line-height: 1.625', 'leading-relaxed', 'type'],
  loose: ['line-height: 2', 'leading-loose', 'type'],
  wide: ['letter-spacing: .025em', 'tracking-wide', 'type'],
  wider: ['letter-spacing: .05em', 'tracking-wider', 'type'],
  widest: ['letter-spacing: .1em', 'tracking-widest', 'type'],
  underline: ['text-decoration: underline', 'underline', 'type'],
  'no-underline': ['text-decoration: none', 'no-underline', 'type'],
  strike: ['text-decoration: line-through', 'line-through', 'type'],
  truncate: ['overflow: hidden; text-overflow: ellipsis; white-space: nowrap', 'truncate', 'type'],
  nowrap: ['white-space: nowrap', 'whitespace-nowrap', 'type'],
  balance: ['text-wrap: balance', 'text-balance', 'type'],
  white: ['color: #fff', 'text-white', 'color'],
  black: ['color: #000', 'text-black', 'color'],
  'bg-white': ['background: #fff', 'bg-white', 'color'],
  'bg-black': ['background: #000', 'bg-black', 'color'],
  'bg-none': ['background: transparent', 'bg-transparent', 'color'],
  'border-white': ['border-color: #fff', 'border-white', 'color'],
  'border-black': ['border-color: #000', 'border-black', 'color'],
  'border-none': ['border-color: transparent', 'border-transparent', 'color'],
  // presets: whole components in one word
  card: ['background: var(--surface); border: 1px solid var(--line); border-radius: .75rem; padding: 1.5rem; box-shadow: ' + SH.sm, 'bg-white border border-gray-200 rounded-xl p-6 shadow-sm', 'preset'],
  btn: [BTN, BTN_TW, 'preset'],
  primary: [BTN + '; background: var(--accent); color: #fff; border-color: transparent', BTN_TW.replace(' border-gray-200 bg-white text-gray-900', ' border-transparent bg-blue-600 text-white'), 'preset'],
  ghost: [BTN + '; background: transparent; border-color: transparent; color: inherit', BTN_TW.replace(' border-gray-200 bg-white text-gray-900', ' border-transparent bg-transparent text-inherit'), 'preset'],
  // tinted by the text colour around it, so a chip reads on a dark page too
  chip: ['display: inline-flex; align-items: center; gap: .25rem; padding: .125rem .5rem; border-radius: 9999px; font-size: .75rem; line-height: 1rem; font-weight: 500; background: color-mix(in srgb, currentColor 7%, transparent); border: 1px solid color-mix(in srgb, currentColor 16%, transparent); width: fit-content', 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-50 border border-gray-200 w-fit', 'preset'],
  field: ['display: block; width: 100%; padding: .5rem .75rem; border: 1px solid var(--line); border-radius: .5rem; background: var(--surface); color: var(--ink); font: inherit', 'block w-full px-3 py-2 border border-gray-200 rounded-lg bg-white text-gray-900', 'preset'],
  // a table whose cells are padded and ruled, since `- a | b` rows leave the
  // cells themselves nowhere to put a class
  lined: ['width: 100%; border-collapse: collapse', 'w-full border-collapse [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:border-b [&_th]:border-gray-200 [&_td]:px-3 [&_td]:py-2 [&_td]:text-left [&_td]:border-b [&_td]:border-gray-200', 'preset'],
  // the dimmed layer a dialog sits on, already centring what it holds
  scrim: ['position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center; padding: 1rem; background: rgb(0 0 0 / .5)', 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50', 'preset'],
  container: ['max-width: 72rem; margin-inline: auto; padding-inline: 1.5rem', 'max-w-6xl mx-auto px-6', 'preset'],
  // the round tile of initials or a picture beside a name
  avatar: ['display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: 2.5rem; height: 2.5rem; border-radius: 9999px; background: var(--sunk); border: 1px solid var(--line); font-size: .875rem; line-height: 1.25rem; font-weight: 600; overflow: hidden', 'inline-flex items-center justify-center shrink-0 size-10 rounded-full bg-gray-50 border border-gray-200 text-sm font-semibold overflow-hidden', 'preset'],
  // the secondary line under a title: small and muted, the commonest pair there is
  hint: ['font-size: .875rem; line-height: 1.25rem; color: var(--muted)', 'text-sm text-gray-500', 'preset'],
};
WORDS.hide = WORDS.hidden;
WORDS.tag = WORDS.chip;
for (const t of TEXT_THEME) WORDS[t] = [`color: var(--${t})`, 'text-' + THEME[t][1], 'color'];
for (const t of ['surface', 'sunk', 'accent', 'ink', 'danger', 'ok', 'warn'])
  WORDS['bg-' + t] = [`background: var(--${t})`, 'bg-' + THEME[t][1], 'color'];
WORDS['border-accent'] = ['border-color: var(--accent)', 'border-blue-600', 'color'];

// Numbers are Tailwind's scale — n × 0.25rem — so `p4` is 1rem, and a model's
// sense of what p-4 looks like carries straight over. A unit suffix opts out.
const SPACE = {
  p: ['padding'], px: ['padding-inline'], py: ['padding-block'], pt: ['padding-top'], pr: ['padding-right'], pb: ['padding-bottom'], pl: ['padding-left'],
  m: ['margin'], mx: ['margin-inline'], my: ['margin-block'], mt: ['margin-top'], mr: ['margin-right'], mb: ['margin-bottom'], ml: ['margin-left'],
  gap: ['gap'], gapx: ['column-gap', 'gap-x'], gapy: ['row-gap', 'gap-y'],
  w: ['width'], h: ['height'], size: ['width', 'size', 'height'], minw: ['min-width', 'min-w'], minh: ['min-height', 'min-h'],
  maxw: ['max-width', 'max-w'], maxh: ['max-height', 'max-h'],
  top: ['top'], right: ['right'], bottom: ['bottom'], left: ['left'], inset: ['inset'],
};
const NUM = /^(-?)([a-z]+)(\d+(?:\.\d+)?)(px|%|rem|em|vh|vw|ch)?$/;

function scale(n, unit) {
  if (unit) return n + unit;
  if (+n === 0) return '0';
  return +(n * 0.25).toFixed(4) + 'rem';
}

// Resolve one utility name to { css, tw, group } or null when it is not one.
function atom(name) {
  const alpha = /^(.+)\/(\d{1,3})$/.exec(name);
  if (alpha) {
    const a = atom(alpha[1]);
    const m = a && /^(background|color|border-color): ([^;]+)$/.exec(a.css);
    if (!m) return null;
    return { css: `${m[1]}: color-mix(in srgb, ${m[2]} ${+alpha[2]}%, transparent)`, tw: `${a.tw}/${alpha[2]}`, group: 'color' };
  }
  if (Object.prototype.hasOwnProperty.call(WORDS, name)) {
    const [css, tw, group] = WORDS[name];
    return { css, tw, group };
  }
  let m = NUM.exec(name);
  if (m) {
    const [, neg, pre, n, unit] = m;
    const sp = SPACE[pre];
    if (sp) {
      // Tailwind's scale stops at 96. `w240` is not 60rem, it is somebody
      // meaning 240px, and saying so beats rendering a 960px box.
      if (!unit && +n > 96) {
        const a = atom(name + 'px');
        return a && { ...a, pxGuess: true };
      }
      const v = (neg ? '-' : '') + scale(n, unit);
      const twPre = sp[1] || pre;
      const twv = unit ? `[${n}${unit}]` : n;
      if (pre === 'size') return { css: `width: ${v}; height: ${v}`, tw: `${neg}size-${twv}`, group: 'space' };
      return { css: `${sp[0]}: ${v}`, tw: `${neg}${twPre}-${twv}`, group: pre.match(/^[pm]|gap/) ? 'space' : 'size' };
    }
    // a row or a stack with its gap in one word: `row3`, `stack4`
    if (!neg && pre === 'row') return { css: `display: flex; flex-direction: row; align-items: center; gap: ${scale(n, unit)}`, tw: `flex flex-row items-center gap-${unit ? `[${n}${unit}]` : n}`, group: 'layout' };
    if (!neg && pre === 'stack') return { css: `display: flex; flex-direction: column; gap: ${scale(n, unit)}`, tw: `flex flex-col gap-${unit ? `[${n}${unit}]` : n}`, group: 'layout' };
    if (neg || unit) return null;
    if (pre === 'z') return { css: `z-index: ${n}`, tw: `z-${n}`, group: 'box' };
    if (pre === 'op') return { css: `opacity: ${+(n / 100).toFixed(2)}`, tw: `opacity-${n}`, group: 'box' };
    if (pre === 'cols') return { css: `display: grid; grid-template-columns: repeat(${n}, minmax(0, 1fr))`, tw: `grid grid-cols-${n}`, group: 'layout' };
    if (pre === 'span') return { css: `grid-column: span ${n} / span ${n}`, tw: `col-span-${n}`, group: 'layout' };
    if (pre === 'fit') return { css: `display: grid; grid-template-columns: repeat(auto-fit, minmax(${scale(n)}, 1fr))`, tw: `grid grid-cols-[repeat(auto-fit,minmax(${scale(n)},1fr))]`, group: 'layout' };
    if (pre === 'border') return { css: `border: ${n}px solid var(--line)`, tw: `border-${n} border-gray-200`, group: 'box' };
    if (pre === 'lh') return { css: `line-height: ${+(n / 10).toFixed(2)}`, tw: `leading-[${+(n / 10).toFixed(2)}]`, group: 'type' };
  }
  // colours: `blue`, `blue7`, `bg-blue1`, `border-red4`
  m = /^(?:(bg|border)-)?([a-z]+?)(\d)?$/.exec(name);
  if (m && PALETTE[m[2]] && !(WORDY_HUES.has(m[2]) && !m[1] && m[3] === undefined)) {
    const d = m[3] === undefined ? 6 : +m[3];
    const hex = PALETTE[m[2]][d];
    const twc = `${m[2]}-${shadeName(d)}`;
    if (m[1] === 'bg') return { css: `background: ${hex}`, tw: `bg-${twc}`, group: 'color' };
    if (m[1] === 'border') return { css: `border-color: ${hex}`, tw: `border-${twc}`, group: 'color' };
    return { css: `color: ${hex}`, tw: `text-${twc}`, group: 'color' };
  }
  return null;
}

// State and width prefixes, chainable: `md:hover:bg-blue7`.
const PSEUDO = {
  hover: ':hover', focus: ':focus-visible', active: ':active', disabled: ':disabled',
  'focus-within': ':focus-within', first: ':first-child', last: ':last-child', odd: ':nth-child(odd)', even: ':nth-child(even)',
  checked: ':checked', open: '[open]',
  // what the behaviour words set, so a tab or a menu button can be styled by it
  selected: '[aria-selected="true"]', expanded: '[aria-expanded="true"]',
  // state read from somewhere else; `&` is the element itself. `peer-checked:`
  // styles an element after a checked input (a radio drawn as a chip),
  // `has-checked:` one that holds a checked input, `group-hover:` one inside
  // a hovered `group`
  'peer-checked': ':checked ~ &', 'has-checked': '&:has(:checked)', 'group-hover': '.group:hover &',
};
// how Tailwind spells the same variants
const TW_VARIANT = { focus: 'focus-visible', selected: 'aria-selected', expanded: 'aria-expanded', 'peer-checked': '[:checked~&]', 'has-checked': '[&:has(:checked)]' };
const MEDIA = {
  sm: '(min-width: 640px)', md: '(min-width: 768px)', lg: '(min-width: 1024px)', xl: '(min-width: 1280px)',
  dark: '(prefers-color-scheme: dark)', print: 'print',
};

// A utility with its prefixes: { name, base, css, tw, pseudo[], media[] }
function utility(name) {
  const parts = name.split(':');
  const baseName = parts.pop();
  const pseudo = [], media = [];
  for (const p of parts) {
    if (PSEUDO[p]) pseudo.push(p);
    else if (MEDIA[p]) media.push(p);
    else return null;
  }
  const a = atom(baseName);
  if (!a) return null;
  const prefix = parts.map(p => (TW_VARIANT[p] || p) + ':').join('');
  const tw = a.tw.split(' ').map(c => prefix + c).join(' ');
  return { name, base: baseName, css: a.css, tw, group: a.group, pseudo, media, pxGuess: a.pxGuess, nested: NESTED[baseName] };
}

// Tailwind spellings still compile — a model's habit should not be an error —
// but each one is reported with the cheaper MiniHTML spelling.
const TW_WORDS = {
  'flex-col': 'col', 'flex-row': 'flex', 'flex-1': 'grow', 'flex-wrap': 'wrap', 'shrink-0': 'shrink0',
  'items-center': 'middle', 'items-start': 'top', 'items-end': 'bottom', 'items-baseline': 'baseline', 'items-stretch': 'stretch',
  'justify-between': 'between', 'justify-around': 'around', 'justify-evenly': 'evenly', 'justify-start': 'start', 'justify-end': 'end',
  'text-left': 'left', 'text-right': 'right', 'w-full': 'full', 'max-w-prose': 'prose',
  rounded: 'round-sm', 'rounded-md': 'round', 'rounded-lg': 'round', 'rounded-xl': 'round-lg', 'rounded-2xl': 'round-xl', 'rounded-3xl': 'round-2xl', 'rounded-full': 'pill', 'rounded-none': 'round-none',
  'overflow-hidden': 'clip', 'overflow-auto': 'scroll', 'cursor-pointer': 'pointer', transition: 'ease', 'sr-only': 'sr',
  'font-bold': 'bold', 'font-semibold': 'semibold', 'font-medium': 'medium', 'font-light': 'light', 'font-normal': 'normal', 'font-black': 'heavy',
  'font-mono': 'mono', 'font-serif': 'serif', 'font-sans': 'sans', 'line-through': 'strike', 'whitespace-nowrap': 'nowrap',
  'leading-tight': 'tight', 'leading-snug': 'snug', 'leading-relaxed': 'relaxed', 'leading-loose': 'loose',
  'tracking-wide': 'wide', 'tracking-wider': 'wider', 'tracking-widest': 'widest', 'text-white': 'white', 'text-black': 'black',
  'bg-transparent': 'bg-none', 'border-0': 'no-border', 'border-t': 'bt', 'border-b': 'bb', 'border-l': 'bl', 'border-r': 'br',
  'object-cover': 'cover', 'shadow-md': 'shadow', 'list-none': 'list-none', 'border-transparent': 'border-none',
};
function fromTailwind(name) {
  const parts = name.split(':');
  let b = parts.pop();
  const pre = parts.length ? parts.join(':') + ':' : '';
  let out = TW_WORDS[b];
  let m;
  if (!out && (m = /^(-?)(p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|w|h|size|min-w|min-h|max-w|max-h|top|right|bottom|left|inset|z|opacity)-(\d+(?:\.\d+)?)$/.exec(b)))
    out = m[1] + m[2].replace('-', '').replace('opacity', 'op') + m[3];
  if (!out && (m = /^text-(xs|sm|base|lg|[2-6]?xl)$/.exec(b))) out = m[1];
  if (!out && (m = /^(text|bg|border)-([a-z]+)-(\d+)$/.exec(b)) && PALETTE[m[2]]) {
    const d = +m[3] === 50 ? 0 : Math.round(+m[3] / 100);
    out = (m[1] === 'text' ? '' : m[1] + '-') + m[2] + (d === 6 ? '' : d);
  }
  if (!out && (m = /^grid-cols-(\d+)$/.exec(b))) out = 'cols' + m[1];
  if (!out && (m = /^col-span-(\d+)$/.exec(b))) out = 'span' + m[1];
  if (!out && (m = /^border-(\d)$/.exec(b))) out = 'border' + m[1];
  if (!out) return null;
  return utility(pre + out) ? pre + out : null;
}

// ------------------------------------------------------------ behaviour
// Eight words for the behaviour most pages need, written as attributes and
// compiled to plain JavaScript that is emitted only when a page uses it. They
// are to scripts what utilities are to CSS: `button[toggles=#menu]` instead of
// a query, a listener and a flip. Every listener is delegated from the
// document, so rows a page adds later behave like the ones it started with.
// Each function below is emitted as its own source text; none of them runs
// inside the compiler.
const BEHAVIOUR = ['toggles', 'opens', 'closes', 'removes', 'tabs', 'filters', 'counts', 'adds'];
const RUNTIME = {
  toggles(q, qa, recount) {
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-toggles]');
      if (!el) return;
      // bare `toggles` means the element right after it: an accordion needs no ids
      const targets = el.dataset.toggles ? qa(el.dataset.toggles) : [el.nextElementSibling].filter(Boolean);
      for (const t of targets) {
        t.hidden = !t.hidden;
        el.setAttribute('aria-expanded', String(!t.hidden));
      }
    });
  },
  opens(q) {
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-opens]');
      const t = el && q(el.dataset.opens);
      if (!t) return;
      if (t.showModal) t.showModal(); else t.hidden = false;
    });
  },
  closes(q) {
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-closes]');
      if (!el) return;
      const t = el.dataset.closes ? q(el.dataset.closes) : el.closest('dialog') || el.parentElement;
      if (!t) return;
      if (t.close) t.close(); else t.hidden = true;
    });
  },
  removes(q, qa, recount) {
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-removes]');
      if (!el) return;
      const t = el.dataset.removes ? el.closest(el.dataset.removes) : el.closest('li, tr, [data-item]') || el.parentElement;
      if (t) { t.remove(); recount(); }
    });
  },
  tabs(q, qa) {
    for (const box of qa('[data-tabs]')) {
      const [bar, ...panels] = box.children;
      if (!bar) continue;
      const tabs = [...bar.children];
      const pick = i => {
        tabs.forEach((b, k) => b.setAttribute('aria-selected', String(k === i)));
        panels.forEach((p, k) => { p.hidden = k !== i; });
      };
      bar.setAttribute('role', 'tablist');
      tabs.forEach((b, i) => { b.setAttribute('role', 'tab'); b.addEventListener('click', () => pick(i)); });
      pick(Math.max(0, tabs.findIndex(b => b.getAttribute('aria-selected') === 'true')));
    }
  },
  filters(q) {
    document.addEventListener('input', e => {
      const el = e.target.closest && e.target.closest('[data-filters]');
      const list = el && q(el.dataset.filters);
      if (!list) return;
      const v = el.value.trim().toLowerCase();
      for (const c of list.children) if (c.tagName !== 'TEMPLATE') c.hidden = !c.textContent.toLowerCase().includes(v);
    });
  },
  counts(q, qa, recount) {
    for (const ev of ['click', 'input', 'change', 'submit']) document.addEventListener(ev, () => queueMicrotask(recount));
    recount();
  },
  adds(q, qa, recount) {
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    document.addEventListener('submit', e => {
      const f = e.target.closest && e.target.closest('[data-adds]');
      if (!f) return;
      e.preventDefault();
      const list = q(f.dataset.adds);
      const data = Object.fromEntries(new FormData(f));
      if (!list || !Object.values(data).some(v => String(v).trim())) return;
      const tpl = list.querySelector(':scope > template');
      const html = tpl
        ? tpl.innerHTML.replace(/\{(\w+)\}/g, (m, k) => (k in data ? esc(data[k]) : m))
        : '<li>' + esc(Object.values(data)[0]) + '</li>';
      const t = document.createElement('template');
      t.innerHTML = html.trim();
      list.append(t.content);
      f.reset();
      const first = f.querySelector('input, textarea');
      if (first) first.focus();
      recount();
    });
  },
};
// `counts` keeps each element's own text as its pattern: "{n} left".
function RECOUNT(qa) {
  const pattern = new WeakMap();
  return () => {
    for (const el of qa('[data-counts]')) {
      if (!pattern.has(el)) pattern.set(el, el.textContent);
      el.textContent = pattern.get(el).replace(/\{n\}/g, qa(el.dataset.counts).length);
    }
  };
}
// Four helpers a page's own script may use; defined only if the script calls
// them, and never over a `$` the page already has (jQuery keeps its own).
function HELPERS() {
  self.$ = self.$ || ((s, r = document) => r.querySelector(s));
  self.$$ = self.$$ || ((s, r = document) => [...r.querySelectorAll(s)]);
  self.on = self.on || ((t, type, fn) => {
    if (typeof t !== 'string') return t.addEventListener(type, fn);
    document.addEventListener(type, e => {
      const el = e.target.closest && e.target.closest(t);
      if (el) fn.call(el, e, el);
    });
  });
  self.h = self.h || (html => {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  });
}
const usesHelpers = code => /(^|[^\w.$])(\$\$?|on|h)\(/.test(code);

// A function's source keeps the indentation it had in this file after its
// first line; take it back to the left margin, then indent it where it goes.
function source(fn, indent = '') {
  const lines = fn.toString().replace(/^\w+\(/, 'function (').split('\n');
  const rest = lines.slice(1).filter(l => l.trim());
  const cut = rest.length ? Math.min(...rest.map(l => l.length - l.trimStart().length)) : 0;
  return [lines[0], ...lines.slice(1).map(l => l.slice(Math.min(cut, l.length - l.trimStart().length)))].map((l, i) => (i && l ? indent + l : l)).join('\n');
}
function runtimeSource(words) {
  return ['(() => {',
    '  const q = s => document.querySelector(s);',
    '  const qa = s => [...document.querySelectorAll(s)];',
    `  const recount = (${source(RECOUNT, '  ')})(qa);`,
    ...words.map(w => `  (${source(RUNTIME[w], '  ')})(q, qa, recount);`),
    '})();'].join('\n');
}

// ------------------------------------------------------------ HTML facts
const VOID = new Set('area base br col embed hr img input link meta source track wbr'.split(' '));
const RAW = new Set(['style', 'script', 'pre', 'textarea']);
const TAGS = new Set(('a abbr address area article aside audio b base bdi bdo blockquote body br button canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label legend li link main map mark menu meta meter nav noscript object ol optgroup option output p picture pre progress q rp rt ruby s samp script search section select slot small source span strong style sub summary sup svg table tbody td template textarea tfoot th thead time title tr track u ul var video wbr path circle rect line polyline polygon g').split(' '));
// Short spellings, only where the long one costs more than one token.
const ALIAS = { icon: 'svg', btn: 'button', img: 'img', in: 'input', ta: 'textarea', sel: 'select', opt: 'option', fig: 'figure', figcap: 'figcaption', bq: 'blockquote' };
const URL_ATTR = { a: 'href', link: 'href', area: 'href', base: 'href', img: 'src', script: 'src', iframe: 'src', video: 'src', audio: 'src', source: 'src', embed: 'src', track: 'src', form: 'action' };
const INLINE = new Set('a abbr b bdi bdo br cite code data dfn em i kbd label mark q s samp small span strong sub sup time u var img input button select textarea option'.split(' '));
// A line may start with a utility instead of a tag. The presets that are
// always one kind of element bring their tag with them: `primary Save` is a
// button, `chip New` a span. Anything else is the tag the parent implies.
const TEXTY = new Set('a b button em h1 h2 h3 h4 h5 h6 label li option p span strong td th summary'.split(' '));
const PRESET_TAG = { primary: 'button', ghost: 'button', chip: 'span', tag: 'span' };

// Is this word (or a.dotted.run of words) a utility? Tailwind spellings count,
// because they compile too.
const splitDots = w => w.split(/(?<!\d)\.|\.(?!\d)/);
// Shaped like a utility, though it is not one: a prefix every model knows
// plus a number or a size word (`round-3xl`, `-space-x-2`, `ring-white`).
// Prose almost never looks like this, so such a word is kept as a class and
// reported instead of starting the text and swallowing the rest of the line.
const UTIL_SHAPE = /^-?(bg|border|text|round|rounded|shadow|ring|space|divide|font|leading|tracking|p[xytrbl]?|m[xytrbl]?|gap|w|h|min|max|size|inset|top|left|right|bottom|z|opacity|op|grid|cols?|row|flex|items|justify|self|place|overflow|object|aspect|translate|scale|rotate|duration|delay|outline|stack|span|fit)(-[a-z0-9.\/%\[\]#]+)*$/;
const SIZE_WORD = /-(none|white|black|transparent|current|full|screen|auto|xs|sm|md|lg|[2-7]?xl|inner|x|y)$/;
const utilShaped = w => !!w && (/^[a-z]+N$/.test(w) && UTIL_SHAPE.test(w.slice(0, -1))) || !!w && UTIL_SHAPE.test(w) && /[-\d]/.test(w.replace(/^-/, '').slice(1)) && (/\d/.test(w) || SIZE_WORD.test(w));
function isUtilWord(w) {
  if (!w) return false;
  return splitDots(w).every(p => p === 'tabs' || !!utility(p) || !!fromTailwind(p) || (/^(bg|border)-\1-/.test(p) && !!utility(p.replace(/^(bg|border)-/, ''))));
}
// After the head, words separated by spaces are utilities for as long as they
// are utilities; the first word that is not one starts the text. A space
// costs nothing where a dot costs a token: o200k reads ` muted` as one token
// and `.muted` as two.
function takeWords(h) {
  let rest = h.rest;
  for (;;) {
    // the head's own parts may follow the words too: `a bold @/ Home`
    if (rest.startsWith(' @') && h.url == null) {
      const t = /^ @([^\s>\[{]+)/.exec(rest);
      if (t) { h.url = t[1]; rest = rest.slice(t[0].length); continue; }
    }
    if (rest.startsWith(' [') || (rest.startsWith('[') && h.lastWord)) {
      const at = rest.indexOf('[');
      const end = matchClose(rest, at, '[', ']');
      if (end > 0) { h.attrs.push(...parseAttrs(rest.slice(at + 1, end))); rest = rest.slice(end + 1); continue; }
    }
    // raw CSS after the words: `flex {overflow-x: auto}`. Only CSS: `{task}`
    // and `{n}` are the behaviour words' placeholders, and stay text.
    if (rest.startsWith(' {')) {
      const end = matchClose(rest, 1, '{', '}');
      const b = end > 0 ? rest.slice(2, end).trim() : '';
      if (/^[a-z-]+\s*:/.test(b)) { h.css.push(b.replace(/;\s*$/, '')); rest = rest.slice(end + 1); continue; }
    }
    // an attribute written without its brackets: aria-label="Close"
    const qa = /^ ([a-z][\w-]*)=("[^"]*"|'[^']*')(?=[\s>]|$)/.exec(rest);
    if (qa) { h.attrs.push([qa[1], qa[2].slice(1, -1)]); rest = rest.slice(qa[0].length); continue; }
    if (/^ \*\d/.test(rest) && !h.repeat) {
      const t = /^ \*(\d+)(?=[\s>]|$)/.exec(rest);
      if (t) { h.repeat = +t[1]; rest = rest.slice(t[0].length); continue; }
    }
    const m = /^ ([^\s>"'\[@]+)(?=[\s>\[]|$)/.exec(rest);
    if (!m) break;
    if (!isUtilWord(m[1])) {
      // a near miss in the middle of the words (`border-l-4` between two
      // utilities) is kept as a plain class, and reported, so it does not
      // turn the rest of the line into text
      const next = /^ ([^\s>"']+)/.exec(rest.slice(m[0].length));
      if ((/^-?[a-z]+(-[a-z]+)*-?\d+$/.test(m[1]) && next && (isUtilWord(next[1]) || /^[{\[@]/.test(next[1]))) || utilShaped(m[1])) {
        h.classes.push(m[1]); rest = rest.slice(m[0].length); continue;
      }
      // a utility with an id or a plain class glued on: `semibold#total`
      const parts = m[1].split(/(?=[#.][A-Za-z])/);
      if (parts.length < 2 || !isUtilWord(parts[0]) || parts.slice(1).some(p => !/^[#.][A-Za-z][\w-]*$/.test(p)) || parts.filter(p => p[0] === '#').length > (h.id ? 0 : 1)) break;
      h.classes.push(parts[0]);
      for (const p of parts.slice(1)) if (p[0] === '#') h.id = p.slice(1); else h.classes.push(p.slice(1));
      rest = rest.slice(m[0].length);
      continue;
    }
    h.classes.push(...splitDots(m[1]));
    h.lastWord = m[1];
    rest = rest.slice(m[0].length);
  }
  h.rest = rest;
  return h;
}

function implicitTag(parentTag, inHead) {
  switch (parentTag) {
    case 'ul': case 'ol': case 'menu': return 'li';
    case 'table': case 'thead': case 'tbody': case 'tfoot': return 'tr';
    case 'tr': return inHead ? 'th' : 'td';
    case 'select': case 'optgroup': case 'datalist': return 'option';
    case 'dl': return 'dt';
    default: return 'div';
  }
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// for pre and textarea: escape markup, but leave entities a model already wrote
const escText = s => String(s).replace(/&(?![a-zA-Z]+;|#\d+;|#x[0-9a-fA-F]+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');

// Icons: `icon play`, `icon search sm`, `button ghost>icon x`. Each is an
// inline SVG drawn with the text colour, 1.25em square unless a size is given.
// The shapes are Feather's (feathericons.com, MIT licence, © Cole Bemis),
// written as their SVG child elements in a 24 × 24 box.
const ICONS = {
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
  next: '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/>',
  prev: '<polygon points="19 20 9 12 19 4 19 20"/><line x1="5" y1="19" x2="5" y2="5"/>',
  shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
  repeat: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>',
  mute: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>',
  heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  'chevron-right': '<polyline points="9 18 15 12 9 6"/>',
  'chevron-left': '<polyline points="15 18 9 12 15 6"/>',
  'chevron-down': '<polyline points="6 9 12 15 18 9"/>',
  'chevron-up': '<polyline points="18 15 12 9 6 15"/>',
  'arrow-right': '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  'arrow-left': '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
  'arrow-up': '<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>',
  'arrow-down': '<line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/>',
  'trending-up': '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
  'trending-down': '<polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/>',
  menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  mail: '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>',
  inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
  archive: '<polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  edit: '<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  squares: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  filter: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  file: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
  paperclip: '<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  link: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>',
  label: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  dollar: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  sun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
  globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  bookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
  map: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
};
const ICON_ALIAS = { close: 'x', add: 'plus', delete: 'trash', pencil: 'edit', gear: 'settings', cog: 'settings', 'skip-forward': 'next', 'skip-back': 'prev', forward: 'next', back: 'prev', 'more-horizontal': 'more', dots: 'more', ellipsis: 'more', notification: 'bell', bell: 'bell', person: 'user', profile: 'user', team: 'users', people: 'users', chat: 'message', comment: 'message', basket: 'cart', 'shopping-cart': 'cart', grid: 'squares', dashboard: 'squares', 'bar-chart': 'chart', analytics: 'chart', attach: 'paperclip', 'external-link': 'link', external: 'link', warning: 'alert', location: 'map', pin: 'map', time: 'clock', date: 'calendar', like: 'heart', favorite: 'star', price: 'dollar', document: 'file', photo: 'image', speaker: 'volume', sound: 'volume', reload: 'refresh', 'log-out': 'logout', 'sign-out': 'logout', tag: 'label' };
const ICON_ATTRS = [['width', '1.25em'], ['height', '1.25em'], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'],
  ['stroke-width', '2'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']];
const iconName = n => (ICONS[n] ? n : ICONS[ICON_ALIAS[n]] ? ICON_ALIAS[n] : null);
const iconSvg = n => `<svg data-icon="${n}" ${ICON_ATTRS.map(([k, v]) => `${k}="${v}"`).join(' ')} style="vertical-align: -.25em; flex-shrink: 0">${ICONS[n]}</svg>`;

// Inline text: the four marks every model already writes in Markdown. Inline
// HTML a model writes in its text (`<span class="chip">Paid</span>`, `<br>`)
// is kept as HTML, since printing it as text is never what was meant; inside
// backticks it is code and is shown as written.
const INLINE_TAG = /<\/?(a|abbr|b|bdi|bdo|br|cite|code|data|del|dfn|em|i|img|ins|kbd|mark|q|s|samp|small|span|strong|sub|sup|time|u|var|wbr|svg|path|circle|rect|line|polyline|polygon|g)(?:\s[^<>]*)?\/?>/gi;
function inline(text) {
  const keep = [];
  const hold = h => `\u0000${keep.push(h) - 1}\u0000`;
  let s = String(text).replace(/`([^`]+)`/g, (_, c) => hold(`<code>${esc(c)}</code>`)).replace(INLINE_TAG, hold)
    // `:plus: New task`: an icon inside text, by the same names as `icon plus`
    .replace(/(^|[\s(>\u0000]):([a-z][a-z-]*):(?=$|[\s.,;!?)<\u0000])/g, (m, pre, n) => (iconName(n) ? pre + hold(iconSvg(iconName(n))) : m));
  s = esc(s);
  s = s.replace(/\*\*(\S(?:.*?\S)?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*\w])\*(\S(?:.*?\S)?)\*(?![*\w])/g, '$1<em>$2</em>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${escAttr(u)}">${t}</a>`);
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[+i]);
}

// ------------------------------------------------------------ line tree
// Pass one turns text into a tree of lines by indentation alone, so macros
// and repeats can copy and substitute whole blocks before anything is parsed.
function lineTree(src) {
  const lines = src.replace(/\r\n?/g, '\n').replace(/\t/g, '  ').split('\n');
  const root = { text: null, indent: -1, kids: [], line: 0 };
  const stack = [root];
  let blank = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim()) {
      // blank lines matter inside a raw block, and between two `|` runs
      const top = stack[stack.length - 1];
      if (top.raw) top.rawLines.push({ indent: 1e9, text: '' });
      blank = true;
      continue;
    }
    const indent = raw.length - raw.trimStart().length;
    const text = raw.trim();
    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) stack.pop();
    const parent = stack[stack.length - 1];
    if (parent.raw) { parent.rawLines.push({ indent, text: raw }); continue; }
    if (text.startsWith('//')) continue;
    const node = { text, indent, kids: [], line: i + 1 };
    // style/script/pre/textarea: everything indented under them is verbatim
    const head = /^([a-z][\w-]*)/.exec(text);
    if (head && RAW.has(ALIAS[head[1]] || head[1]) && !/[>]/.test(text.slice(head[1].length).split(' ')[0])) {
      node.raw = true; node.rawLines = [];
    }
    // consecutive `| text` lines are one run of prose, so a sentence (or a
    // **mark**) can wrap across lines the way it does in Markdown; a blank
    // line between two runs makes each a paragraph of its own
    const prev = parent.kids[parent.kids.length - 1];
    const wasBlank = blank;
    blank = false;
    if (text.startsWith('|') && prev && prev.text.startsWith('|') && !prev.kids.length) {
      if (!wasBlank) { prev.text += ' ' + text.replace(/^\|\s?/, ''); continue; }
      prev.para = node.para = true;
    }
    parent.kids.push(node);
    stack.push(node);
  }
  return root;
}

function rawText(node) {
  const ls = node.rawLines;
  while (ls.length && !ls[ls.length - 1].text.trim()) ls.pop();
  const min = Math.min(...ls.filter(l => l.text.trim()).map(l => l.indent));
  return ls.map(l => (l.text.trim() ? l.text.slice(min) : '')).join('\n');
}

// ------------------------------------------------------------ head parser
// tag? :type? (#id | .class | [attrs] | {css} | @url)* (*N)?
function parseHead(s) {
  const h = { tag: null, type: null, id: null, classes: [], attrs: [], css: [], url: null, repeat: 0, rest: '' };
  let i = 0;
  const m = /^[A-Za-z][\w-]*/.exec(s);
  if (m) { h.tag = m[0]; i = m[0].length; }
  if (h.tag && s[i] === ':' && /[a-z]/.test(s[i + 1] || '')) {
    const t = /^[a-z-]+/.exec(s.slice(i + 1))[0];
    h.type = t; i += 1 + t.length;
  }
  for (;;) {
    const c = s[i];
    if (c === '#' ) {
      const t = /^[\w-]+/.exec(s.slice(i + 1));
      if (!t) break;
      h.id = t[0]; i += 1 + t[0].length;
    } else if (c === '.') {
      let j = i + 1;
      while (j < s.length) {
        const ch = s[j];
        if (/[\w\-:%\/]/.test(ch)) { j++; continue; }
        if (ch === '.' && /\d/.test(s[j - 1]) && /\d/.test(s[j + 1] || '')) { j++; continue; }
        break;
      }
      if (j === i + 1) break;
      h.classes.push(s.slice(i + 1, j)); i = j;
    } else if (c === '[') {
      const end = matchClose(s, i, '[', ']');
      if (end < 0) break;
      h.attrs.push(...parseAttrs(s.slice(i + 1, end)));
      i = end + 1;
    } else if (c === '{') {
      const end = matchClose(s, i, '{', '}');
      if (end < 0) break;
      const body = s.slice(i + 1, end).trim();
      if (/^[a-z-]+\s*:/.test(body)) h.css.push(body.replace(/;\s*$/, ''));
      else h.braceText = body;          // Emmet's {text}
      i = end + 1;
    } else if (c === '@') {
      const t = /^[^\s>\[{]+/.exec(s.slice(i + 1));
      if (!t) break;
      h.url = t[0]; i += 1 + t[0].length;
    } else if (c === '*' && /\d/.test(s[i + 1] || '')) {
      const t = /^\d+/.exec(s.slice(i + 1))[0];
      h.repeat = +t; i += 1 + t.length;
    } else break;
  }
  h.rest = s.slice(i);
  return h;
}

function matchClose(s, i, open, close) {
  let depth = 0, q = null;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (q) { if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === open) depth++;
    else if (c === close && --depth === 0) return j;
  }
  return -1;
}

function parseAttrs(s) {
  const out = [];
  const re = /([^\s=]+)(?:=("([^"]*)"|'([^']*)'|[^\s]*))?/g;
  let m;
  while ((m = re.exec(s))) {
    const v = m[2] === undefined ? true : (m[3] ?? m[4] ?? m[2]);
    out.push([m[1], v]);
  }
  return out;
}

// ------------------------------------------------------------ compile
function compile(src, opts = {}) {
  const mode = opts.mode || 'css';            // 'css' | 'inline' | 'tailwind'
  const diags = [];
  const defs = Object.create(null);
  const used = new Map();                     // utility name -> utility
  const behaviours = new Set();               // behaviour words the page uses
  let doc = null;                             // `! Title` makes a full page

  const noted = new Set();
  const note = (line, level, msg) => { const k = line + level + msg; if (!noted.has(k)) { noted.add(k); diags.push({ line, level, msg }); } };

  // Resolve a head into an element, or null if the line is really text.
  function element(h, line, parentTag, inHead, strict) {
    let tag = h.tag;
    if (tag && !defs[tag]) {
      const known = TAGS.has(tag) || ALIAS[tag] || tag.includes('-');
      const bare = !h.type && !h.id && !h.classes.length && !h.attrs.length && !h.css.length && !h.url && !h.repeat && h.braceText == null && !h.rest.startsWith('>');
      if (!known && bare && !strict) return null;
      if (!known && !bare) note(line, 'warn', `\`${tag}\` is not an HTML tag; kept as <${tag}>`);
    }
    // a tagless element with a URL is a link: `@/docs Docs`
    tag = tag ? (ALIAS[tag] || tag) : h.url != null ? 'a' : implicitTag(parentTag, inHead);
    const el = { tag, attrs: [], classes: [], utils: [], css: [...h.css], kids: [], line };
    if (h.tag === 'icon' && !defs.icon) el.icon = true;
    if (h.id) el.attrs.push(['id', h.id]);
    if (h.type) {
      if (tag === 'input' || tag === 'button') el.attrs.push(['type', h.type]);
      else if (tag === 'a' && h.type === 'blank') el.attrs.push(['target', '_blank'], ['rel', 'noopener']);
      else el.attrs.push(['type', h.type]);
    }
    if (h.url != null) el.attrs.push([URL_ATTR[tag] || 'href', h.url]);
    for (const [k, v] of h.attrs) {
      if (BEHAVIOUR.includes(k)) { el.attrs.push(['data-' + k, v === true ? '' : v]); behaviours.add(k); }
      else el.attrs.push([k, v]);
    }
    if (h.classes.includes('tabs')) { h = { ...h, classes: h.classes.filter(c => c !== 'tabs') }; el.attrs.push(['data-tabs', '']); behaviours.add('tabs'); }
    for (const c of h.classes) {
      let u = utility(c);
      if (!u) {
        const alt = fromTailwind(c);
        if (alt) {
          u = utility(alt);
          note(line, 'info', `\`${c}\` is Tailwind spelling — MiniHTML writes \`${alt}\``);
        }
      }
      if (!u && /^(bg|border)-\1-/.test(c) && utility(c.replace(/^(bg|border)-/, ''))) {
        u = utility(c.replace(/^(bg|border)-/, ''));
        note(line, 'info', `\`${c}\` repeats its prefix — read as \`${u.name}\``);
      }
      // A bare number on a size is the one place models disagree with
      // themselves (size8 as Tailwind's 32px, size40 as 40px), so say which
      // reading was taken.
      if (u?.pxGuess) {}
      else if (u && !u.pseudo.length && /^-?(w|h|size|minw|minh|maxw|maxh)\d+$/.test(u.base) && +u.base.match(/\d+$/)[0] > 0)
        note(line, 'info', `\`${c}\` is Tailwind's scale (${+u.base.match(/\d+$/)[0] * 4}px); sizes are clearest with a unit: \`${c}px\` or \`${c.replace(/\d+$/, d => d * 4)}px\``);
      if (u?.pxGuess) note(line, 'info', `\`${c}\` is past Tailwind's scale (0–96), so it is read as pixels — write \`${c}px\`, or \`${c.replace(/\d+$/, d => Math.round(d / 4))}\` for the same size on the scale`);
      if (u) { el.utils.push(u); used.set(u.name, u); }
      else {
        if (/^-?[a-z]+(-[a-z]+)*-?\d+(\.\d+)?$/.test(c) || utilShaped(c)) note(line, 'warn', `\`${c}\` looks like a utility but is not one; kept as a plain class`);
        el.classes.push(c);
      }
    }
    // `between` (or `around`, `evenly`) on something with no layout of its own
    // is a row: nobody spreads the ends of a block
    const plainU = el.utils.filter(u => !u.pseudo.length && !u.media.length);
    if (plainU.some(u => ['between', 'around', 'evenly'].includes(u.base)) && !plainU.some(u => /display:/.test(u.css))) {
      const r = utility('row');
      el.utils.unshift(r); plainU.unshift(r); used.set('row', r);
    }
    // and `center` with no layout of its own is settled once the children are
    // known (lone()): a flex box around elements, centred text around text
    if (plainU.some(u => u.base === 'center') && !plainU.some(u => /display:/.test(u.css))) el.loneCenter = true;
    el.tagless = !h.tag && h.url == null;
    // `row gap3` is `row3`, and `col gap3` is `stack3`: one word, one token less
    const gap = plainU.find(u => /^gap\d/.test(u.base));
    const dir = plainU.find(u => ['row', 'col', 'stack'].includes(u.base) && h.classes.includes(u.name));   // written, not implied by `between`
    if (gap && dir) note(line, 'info', `\`${dir.base} ${gap.base}\` is one word: \`${dir.base === 'row' ? 'row' : 'stack'}${gap.base.slice(3)}\``);
    return el;
  }

  // The text a line carries, placed where that element keeps text.
  function giveText(el, text) {
    if (text == null || text === '') return;
    let t = text;
    if (/^".*"$/.test(t) || /^'.*'$/.test(t)) t = t.slice(1, -1);
    const type = (el.attrs.find(a => a[0] === 'type') || [])[1];
    // A field's text may carry its label: `input:email Email | you@example.com`
    // is a labelled input with a placeholder, and `select Timezone` a labelled
    // select. The label wraps the field, so nothing needs an id or a `for`.
    const field = (el.tag === 'input' && type !== 'checkbox' && type !== 'radio') || el.tag === 'textarea' || el.tag === 'select';
    if (field) {
      const m = /^(.*?)\s*\|\s*(.*)$/.exec(t);
      if (m) { if (m[1]) el.fieldLabel = m[1]; t = m[2]; }
      else if (el.tag === 'select') { el.fieldLabel = t; return; }
      if (!t) return;
    }
    if (el.tag === 'img') el.attrs.push(['alt', t]);
    else if (el.tag === 'input' && (type === 'checkbox' || type === 'radio')) el.label = t;
    else if (el.tag === 'input' || el.tag === 'textarea') el.attrs.push(['placeholder', t]);
    else if (el.tag === 'input') el.attrs.push(['value', t]);
    else if (VOID.has(el.tag)) el.attrs.push(['title', t]);
    else el.kids.push({ text: inline(t) });
  }

  // Walk a line node into output nodes (an array, because *N and macros
  // turn one line into several).
  function build(node, parentTag, inHead) {
    const t = node.text;
    const line = node.line;
    if (t.startsWith('|')) {
      const text = { text: inline(t.replace(/^\|\s?/, '')) };
      return [node.para ? { tag: 'p', attrs: [], classes: [], utils: [], css: [], kids: [text], line } : text];
    }
    // `:heart: Liked` is text that starts with an icon
    if (/^:[a-z][a-z-]*:(\s|$)/.test(t) && iconName(t.slice(1, t.indexOf(':', 1)))) return [{ text: inline(t) }];
    if (t.startsWith('<')) return [{ raw: t }, ...node.kids.flatMap(k => build(k, parentTag, inHead))];
    if (t.startsWith('!')) {
      if (line !== firstLine) note(line, 'warn', '`!` only means a full page on the first line');
      doc = { title: t.slice(1).trim() || 'Untitled' };
      return node.kids.flatMap(k => build(k, parentTag, inHead));
    }
    if (t.startsWith('=')) {
      const m = /^=([A-Za-z][\w-]*)\s*(.*)$/.exec(t);
      if (!m) { note(line, 'error', 'a definition is `=name` followed by a head or an indented body'); return []; }
      defs[m[1]] = { head: m[2], body: node.kids, line };
      return [];
    }
    if (t.startsWith('- ') || t === '-') {
      const tag = implicitTag(parentTag, inHead);
      const text = t.slice(2);
      if (tag === 'tr') {
        const cellTag = inHead ? 'th' : 'td';
        const tr = { tag: 'tr', attrs: [], classes: [], utils: [], css: [], kids: [], line };
        // a cell that starts with a component word holds that component:
        // `- #2087 | Ada | chip bg-green1 green7 Paid | $120`
        for (const cell of text.split(/\s\|\s/).map(c => c.trim()))
          tr.kids.push({ tag: cellTag, attrs: [], classes: [], utils: [], css: [], line,
            kids: /^(chip|tag|primary|ghost|btn|avatar|icon)\s/.test(cell) ? build({ text: cell, kids: [], line }, cellTag, inHead) : [{ text: inline(cell) }] });
        return [tr];
      }
      const el = { tag, attrs: [], classes: [], utils: [], css: [], kids: [], line };
      if (/\s\|\s/.test(text)) note(line, 'warn', `\`- a | b\` makes cells only inside a table; under <${parentTag}> it is one line of text`);
      giveText(el, text);
      el.kids.push(...node.kids.flatMap(k => build(k, tag, inHead)));
      return [el];
    }

    // A defined name: an alias head, or a whole block with $1..$9 holes.
    const nm = /^[A-Za-z][\w-]*/.exec(t);
    if (nm && defs[nm[0]]) return expand(defs[nm[0]], node, t.slice(nm[0].length), parentTag, inHead);

    // `# Title` … `###### Title` are headings, as in Markdown: `#` is one
    // token and `h1` is two.
    let head = t;
    const hm = /^(#{1,6})(?= |$)/.exec(head);
    if (hm) {
      const rest = head.slice(hm[1].length);
      const id = /^ #([A-Za-z][\w-]*)(?= |$)/.exec(rest);
      head = 'h' + hm[1].length + (id ? '#' + id[1] + rest.slice(id[0].length) : rest);
    }
    else {
      // a line may start with a utility: `card`, `row3 between`, `primary Save`
      const w = /^[^\s.#\[{@>*]+/.exec(head)?.[0];
      if (w && /^[a-z0-9-]/.test(w) && !defs[w] && !ALIAS[w] && (!TAGS.has(w) || (w === 'col' && parentTag !== 'colgroup') || (w === 'circle' && !/^(svg|g|defs|mask|clipPath|symbol|pattern)$/.test(parentTag))) && isUtilWord(w))
        head = (PRESET_TAG[w] || '') + '.' + head;
    }
    return buildHead(head, node, parentTag, inHead, false);
  }

  function buildHead(t, node, parentTag, inHead, strict) {
    const line = node.line;
    const h = parseHead(t);
    if (!h.tag || strict || TAGS.has(h.tag) || ALIAS[h.tag] || h.tag.includes('-')) takeWords(h);
    const el = element(h, line, parentTag, inHead, strict);
    // `span chip medium` is a chip with no text: say so, since the word may
    // have been meant as the text
    if (el && h.lastWord && !h.id && !h.rest.trim() && !node.kids.length && /^[a-z]+$/.test(h.lastWord) && !WORDS[h.lastWord]?.[2]?.startsWith('preset') && TEXTY.has(el.tag))
      note(line, 'warn', `\`${h.lastWord}\` was read as a utility, so <${el.tag}> has no text. If it is the text, quote it: "${h.lastWord}"`);
    if (!el) return [{ text: inline(t) }];   // a line of prose, not a tag
    const count = h.repeat || 1;
    const out = [];
    for (let n = 1; n <= count; n++) {
      const sub = count > 1 ? s => s.replace(/\$(?![\d@])/g, n) : s => s;
      const e = count > 1 ? cloneWith(el, sub) : el;
      let deepest = e;
      let rest = h.rest;
      // `>` chains a single child onto the same line: div>p.muted>"hi"
      while (rest.startsWith('>')) {
        rest = rest.slice(1);
        const q = /^("[^"]*"|'[^']*')/.exec(rest);
        if (q) { giveText(deepest, sub(q[1])); rest = rest.slice(q[1].length); break; }
        const ch = parseHead(sub(rest));
        takeWords(ch);
        const kid = element(ch, line, deepest.tag, inHead || deepest.tag === 'thead', true);
        deepest.kids.push(kid);
        deepest = kid;
        if (ch.braceText != null) giveText(kid, ch.braceText);
        rest = ch.rest;
      }
      if (h.braceText != null && deepest === e) giveText(e, sub(h.braceText));
      if (rest.startsWith(' ')) giveText(deepest, sub(rest.slice(1)));
      else if (rest) note(line, 'warn', `could not read \`${rest}\` — text starts after one space`);
      // a tagless line is a div, but one holding only text is a paragraph, and
      // one inside a paragraph, heading, link or button is a span
      if (e.tagless && e.tag === 'div' && opts.defaults !== false) {
        if (/^(p|h[1-6]|span|a|button|label|strong|em|b|i|small|summary|legend|caption|code)$/.test(parentTag)) e.tag = 'span';
        else if (!node.kids.some(k => !k.text.startsWith('|')) && e.kids.length && e.kids.every(k => k.text != null)
          && !e.utils.some(u => !u.pseudo.length && !u.media.length && (/display:/.test(u.css) || (u.group === 'preset' && u.base !== 'hint'))))
          e.tag = 'p';
      }
      const kidsHead = inHead || deepest.tag === 'thead';
      if (node.raw) {
        const r = rawText(node);
        if (r) deepest.kids.push({ raw: /^(pre|textarea)$/.test(deepest.tag) ? escText(r) : r });
      }
      else {
        const kids = count > 1 ? node.kids.map(k => mapLines(k, sub, true)) : node.kids;
        deepest.kids.push(...kids.flatMap(k => build(k, deepest.tag, kidsHead)));
      }
      // `icon play`: the text names the icon, and the line becomes its SVG
      for (const x of new Set([e, deepest])) if (x.icon) {
        delete x.icon;
        // the name may come before the style words too: `icon heart danger`
        const words = x.kids.map(k => k.text ?? '').join(' ').replace(/<[^>]*>/g, '').trim().split(/\s+/).filter(Boolean);
        let n = null, said = '';
        for (const w of words) {
          if (!said && iconName(w)) { n = iconName(w); said = w; continue; }
          const u = utility(w);
          if (u) { x.utils.push(u); used.set(u.name, u); } else if (!said) said = w;
        }
        if (!n) note(line, 'warn', `\`icon ${said}\` is not one of the icons, so nothing is drawn. Some names: ${Object.keys(ICONS).slice(0, 14).join(', ')}…`);
        x.kids = n ? [{ raw: ICONS[n] }] : [];
        x.attrs.unshift(['data-icon', n || said], ...ICON_ATTRS);
        x.css.unshift('vertical-align: -.25em; flex-shrink: 0');
      }
      // `center` with no layout: around elements, or in a sized box, it is a
      // flex column (`min-h-screen center` puts a card in the middle); on a table
      // cell, or around text alone, it centres the text, as the author meant
      if (e.loneCenter) {
        delete e.loneCenter;
        const sized = e.utils.some(u => /^(w|h|size|minh|min-h-screen|h-screen|h-full|aspect)/.test(u.base));
        // a column, so several children stay stacked: centred, never put in a row
        const u = utility(!/^(td|th)$/.test(e.tag) && (e.kids.some(k => k.tag) || sized) ? 'col' : 'text-center');
        e.utils.unshift(u); used.set(u.name, u);
      }
      // Text with a mark in it (`code`, **bold**), straight under a flex or
      // grid box, is one item: unwrapped, every mark would be an item of its own
      if (deepest.utils.some(u => !u.pseudo.length && !u.media.length && /display: (flex|grid)/.test(u.css)))
        deepest.kids = deepest.kids.map(k => (k.text != null && k.text.includes('<') ? { tag: 'span', attrs: [], classes: [], utils: [], css: [], kids: [k], line } : k));
      out.push(e);
    }
    return out;
  }

  function expand(def, node, extra, parentTag, inHead) {
    if (!def.body.length) {
      // alias: the name stands for a head; whatever follows it still applies
      const merged = (def.head || 'div') + extra;
      return buildHead(merged, node, parentTag, inHead, true);
    }
    const eh = parseHead('x' + extra.replace(/^\s+/, m => (extra.trim() ? ' ' : '')));
    let text = eh.rest.startsWith(' ') ? eh.rest.slice(1) : '';
    // Style words before the arguments style the use, as they would on any
    // line: `Key bg-gray2 C`. Only words no argument starts with count (they
    // hold a digit, a dash, a colon or a slash), so `Tag green` keeps "green".
    // The run of style words counts whole when the argument after it starts
    // with a capital, a digit or a sign (`Plan bg-gray9 white Pro | $8`);
    // otherwise only words no argument starts with do (`Say green apples`).
    {
      const words = text.split(' ');
      let k = 0;
      while (k < words.length - 1 && isUtilWord(words[k])) k++;
      const take = k && !/^[a-z]/.test(words[k] || '') ? k : words.findIndex(w => !(isUtilWord(w) && /[-:\d\/]/.test(w)));
      const n = Math.max(0, Math.min(take < 0 ? 0 : take, words.length - 1));
      for (const w of words.slice(0, n)) eh.classes.push(...splitDots(w));
      text = words.slice(n).join(' ');
    }
    const args = text.split(/\s*\|\s*/);
    const wants = Math.max(0, ...[...JSON.stringify(def.body).matchAll(/\$([1-9])/g)].map(m => +m[1]));
    if (wants > 1 && args.length < wants)
      note(node.line, 'warn', `\`${node.text.split(/[\s.#\[{@]/)[0]}\` uses $1…$${wants} but got ${args.length} argument${args.length === 1 ? '' : 's'} — separate them with \` | \``);
    const sub = s => s.replace(/\$([1-9@])/g, (_, k) => (k === '@' ? text : (args[+k - 1] ?? '')));
    const out = def.body.flatMap(k => build(mapLines(k, sub), parentTag, inHead));
    for (const n of walk(out)) n.use ??= node.line;   // the use line owns what it made
    const rootEl = out.find(o => o.tag);
    if (rootEl) {
      const extraEl = element({ ...eh, tag: 'div', rest: '' }, node.line, parentTag, inHead, true);
      rootEl.classes.push(...extraEl.classes);
      rootEl.utils.push(...extraEl.utils);
      rootEl.css.push(...extraEl.css);
      rootEl.attrs.push(...extraEl.attrs);
      // children written under a use go into its `slot`, else the root
      const slot = findSlot(rootEl);
      const host = slot ? slot.parent : rootEl;
      const kids = node.kids.flatMap(k => build(k, host.tag, inHead));
      if (slot) slot.parent.kids.splice(slot.index, 1, ...kids);
      else rootEl.kids.push(...kids);
    }
    return out;
  }

  function findSlot(el) {
    for (let i = 0; i < el.kids.length; i++) {
      const k = el.kids[i];
      if (k.tag === 'slot' && !k.kids.length) return { parent: el, index: i };
      if (k.tag) { const f = findSlot(k); if (f) return f; }
    }
    return null;
  }

  // A list holds items and a row holds cells, whatever was written: an `a`
  // straight under `ul` is wrapped in the `li` HTML requires, not reported.
  const WRAP = { ul: 'li', ol: 'li', menu: 'li', tr: 'td' };
  const KEEP = new Set(['li', 'td', 'th', 'script', 'template']);
  function repair(list) {
    for (const n of list) {
      if (!n.tag) continue;
      const w = WRAP[n.tag];
      if (w) n.kids = n.kids.map(k => (k.tag && !KEEP.has(k.tag) ? { tag: w, attrs: [], classes: [], utils: [], css: [], kids: [k], line: k.line } : k));
      repair(n.kids);
    }
    return list;
  }

  // a field with a label in its text is wrapped in that label
  function wrapLabels(list) {
    return list.map(n => {
      if (!n.tag) return n;
      n.kids = wrapLabels(n.kids);
      // a checkbox already inside a label takes no second label of its own
      if (n.tag === 'label') for (const k of n.kids) if (k.label != null) k.inLabel = true;
      if (n.fieldLabel == null) return n;
      return { tag: 'label', attrs: [], classes: [], utils: [], css: [], kids: [{ text: inline(n.fieldLabel) }, n], line: n.line, use: n.use };
    });
  }

  const tree = lineTree(src);
  const firstLine = tree.kids[0]?.line;
  // Models often write a page's components at the bottom, the way a script
  // defines its functions last. A top-level definition therefore reaches the
  // lines above it too; a later redefinition still applies from its line on.
  for (const k of tree.kids) {
    const m = /^=([A-Za-z][\w-]*)\s*(.*)$/.exec(k.text || '');
    if (m && !defs[m[1]]) defs[m[1]] = { head: m[2], body: k.kids, line: k.line };
  }
  const nodes = repair(wrapLabels(tree.kids.flatMap(k => build(k, 'body', false))));
  // which defaults each element takes
  const baseUsed = new Map();      // kind -> elements
  const takeBase = (list, bar) => {
    for (const n of list) {
      if (!n.tag) continue;
      for (const [k, b] of Object.entries(BASE)) if (b.match(n, bar)) {
        (n.base ||= []).push(k);
        if (!baseUsed.has(k)) baseUsed.set(k, []);
        baseUsed.get(k).push(n);
      }
      takeBase(n.kids, bar || /^(nav|header|footer|menu)$/.test(n.tag));
    }
  };
  if (opts.defaults !== false) takeBase(nodes, false);
  // Marble wants an id on every element; the model should never spell one.
  if (typeof opts.ids === 'function') for (const n of walk(nodes)) n.mid = opts.ids(n);

  // ---------------------------------------------------------- serialize
  const map = [];            // { src, from, to } source line -> output lines
  const out = [];
  const sheetRules = [];
  const needVars = new Set();

  function attrsOf(el) {
    const classes = [...el.classes];
    const style = [];
    if (el.base && mode !== 'css') {
      const set = el.utils.filter(u => !u.pseudo.length && !u.media.length).flatMap(u => propsOf(u.css));
      for (const k of el.base) for (const [css, tw] of BASE[k].parts) {
        if (propsOf(css).some(p => set.some(q => clash(p, q)))) continue;
        if (mode === 'inline') style.push(css);
        else if (tw) classes.push(tw);
      }
      if (mode === 'tailwind') for (const k of el.base) if (BASE[k].nested) classes.push(BASE[k].nested[2]);
    }
    for (const u of el.utils) {
      if (mode === 'tailwind') classes.push(u.tw);
      else if (mode === 'inline' && !u.pseudo.length && !u.media.length && !u.nested) style.push(u.css);
      else classes.push(u.name);
    }
    style.push(...el.css);
    const a = [];
    const id = el.attrs.find(x => x[0] === 'id');
    if (id) a.push(id);
    if (classes.length) a.push(['class', classes.join(' ')]);
    for (const x of el.attrs) if (x[0] !== 'id') a.push(x);
    if (style.length) a.push(['style', style.join('; ')]);
    if (el.mid) a.push(['data-marble-id', el.mid]);
    if (opts.lines) a.push(['data-mh-line', el.use ? `${el.line} ${el.use}` : String(el.line)]);
    return a.map(([k, v]) => (v === true ? ' ' + k : ` ${k}="${escAttr(v)}"`)).join('');
  }

  function oneLine(el) {
    if (!el.kids.length) return true;
    if (el.kids.some(k => k.raw != null && k.raw.includes('\n'))) return false;
    const onlyInline = el.kids.every(k => k.text != null || (k.tag && INLINE.has(k.tag) && oneLine(k) && !k.kids.some(kk => kk.tag)));
    if (!onlyInline) return false;
    if (!el.kids.some(k => k.tag)) return true;          // text only: always one line
    return el.kids.filter(k => k.tag).length <= 2 && flat(el).length < 110;
  }
  function flat(n) {
    if (n.text != null) return n.text;
    if (n.raw != null) return n.raw;
    const open = `<${n.tag}${attrsOf(n)}>`;
    if (VOID.has(n.tag)) return n.label != null ? (n.inLabel ? `${open} ${inline(n.label)}` : `<label>${open} ${inline(n.label)}</label>`) : open;
    return open + n.kids.map(flat).join('') + `</${n.tag}>`;
  }

  function emit(n, depth) {
    const pad = '  '.repeat(depth);
    const from = out.length;
    if (n.text != null) out.push(pad + n.text);
    else if (n.raw != null) {
      for (const l of n.raw.split('\n')) out.push(l ? pad + l : '');
    } else if (VOID.has(n.tag) || oneLine(n)) out.push(pad + flat(n));
    else {
      out.push(`${pad}<${n.tag}${attrsOf(n)}>`);
      for (const k of n.kids) {
        if (k.raw != null && (n.tag === 'pre' || n.tag === 'textarea')) out[out.length - 1] += k.raw.split('\n').join('\n');
        else emit(k, depth + 1);
      }
      out.push(`${pad}</${n.tag}>`);
    }
    if (n.tag) {
      map.push({ src: n.line, from, to: out.length - 1 });
      if (n.use) map.push({ src: n.use, from, to: out.length - 1 });
    }
  }

  // the utilities, as one atomic stylesheet
  const order = { preset: 0 };
  // Markup a script builds (`li.innerHTML = '<label class="row gap2">'`) is
  // not a line the compiler read, so its utilities would have no CSS. Scan the
  // string literals in scripts and in on… handlers for utility names, the way
  // Tailwind scans its content files. A stray match costs one unused rule.
  const fromScripts = [];
  const scan = code => {
    for (const m of code.matchAll(/(['"`])((?:\\.|(?!\1)[^\\])*)\1/g))
      for (const w of m[2].split(/[\s'"`<>=(){};,]+/)) {
        if (!w || used.has(w) || !/^[a-z0-9-][\w\-:%\/.]*$/.test(w)) continue;
        const u = utility(w);
        if (u) { used.set(w, u); fromScripts.push(w); }
      }
  };
  let helpers = false;
  for (const n of walk(nodes)) {
    if (n.tag === 'script') for (const k of n.kids) if (k.raw) { scan(k.raw); helpers ||= usesHelpers(k.raw); }
    for (const [k, v] of n.attrs) if (/^on/.test(k) && typeof v === 'string') scan(v);
    if (n.tag !== 'script' && n.tag !== 'style') for (const k of n.kids || []) {
      const html = k.text ?? k.raw;
      if (html && html.includes('class=')) for (const m of html.matchAll(/class="([^"]*)"/g)) scan(`"${m[1]}"`);
    }
  }
  if (fromScripts.length && mode === 'tailwind')
    note(0, 'warn', `scripts build markup with MiniHTML classes (${fromScripts.slice(0, 4).join(', ')}${fromScripts.length > 4 ? '…' : ''}); Tailwind will not know them — write Tailwind names inside scripts for this mode`);

  const rank = u => (u.base === 'btn' ? -1 : order[u.group] ?? 1);
  const utils = [...used.values()].sort((a, b) => rank(a) - rank(b) || (a.pseudo.length + a.media.length) - (b.pseudo.length + b.media.length));
  const plain = [], media = new Map();
  for (const u of utils) {
    if (mode === 'tailwind') continue;
    if (mode === 'inline' && !u.pseudo.length && !u.media.length && !u.nested) {
      for (const v of u.css.matchAll(/var\(--([a-z]+)\)/g)) needVars.add(v[1]);
      continue;
    }
    for (const v of u.css.matchAll(/var\(--([a-z]+)\)/g)) needVars.add(v[1]);
    const sel = u.pseudo.reduce((s, p) => (PSEUDO[p].includes('&') ? PSEUDO[p].replace('&', s) : s + PSEUDO[p]), '.' + cssEscape(u.name));
    let rule = `${sel} { ${u.css} }`;
    if (u.nested) {
      for (const v of u.nested[1].matchAll(/var\(--([a-z]+)\)/g)) needVars.add(v[1]);
      rule += '\n' + (u.media.length ? '  ' : '') + u.nested[0].split(', ').map(t => `${sel} ${t}`).join(', ') + ` { ${u.nested[1]} }`;
    }
    if (u.media.length) {
      const q = u.media.map(m => MEDIA[m]).join(' and ');
      if (!media.has(q)) media.set(q, []);
      media.get(q).push(rule);
    } else plain.push(rule);
  }
  // inline mode still needs variables for inline declarations that use them
  for (const n of walk(nodes)) for (const c of n.css || []) for (const v of c.matchAll(/var\(--([a-z]+)\)/g)) needVars.add(v[1]);
  sheetRules.push(...plain);
  for (const [q, rules] of media) sheetRules.push(`@media ${q} {`, ...rules.map(r => '  ' + r), '}');

  // Every page since 2012 starts here; without it a `full` input in a padded
  // card is wider than the card.
  // `[hidden]` must beat `row`/`col`/`grid`, or a menu, a tab panel or a
  // filtered row set to hidden stays on screen (Tailwind's reset does this too).
  const base = ['*, ::before, ::after { box-sizing: border-box }', '[hidden] { display: none !important }'];
  const defaults = [];
  // in the table's order, so a narrower default (a link in a nav) follows the broad one
  for (const k of Object.keys(BASE).filter(k => baseUsed.has(k))) {
    const els = baseUsed.get(k), b = BASE[k];
    for (const [css] of b.parts) for (const v of css.matchAll(/var\(--([a-z]+)\)/g)) needVars.add(v[1]);
    if (b.nested) for (const v of b.nested[1].matchAll(/var\(--([a-z]+)\)/g)) needVars.add(v[1]);
    if (mode === 'tailwind') continue;
    let sel = b.sel;
    if (k === 'list') {
      const lay = e => e.utils.filter(u => !u.pseudo.length && !u.media.length && /display: (flex|grid)/.test(u.css));
      const names = [...new Set(els.flatMap(e => lay(e).map(u => '.' + cssEscape(u.name))))];
      const tags = ['ul', 'ol', 'menu'].filter(t => els.some(e => e.tag === t));
      // a list styled only through its items is found by those items: an item
      // with a class, or a classed element straight inside one
      const viaItems = els.some(e => !lay(e).length);
      sel = [...tags.flatMap(t => names.map(c => t + c)), ...(viaItems ? tags.map(t => `${t}:has(> li[class], > li > [class])`) : [])].join(', ');
    }
    if (mode === 'css') defaults.push(`:where(${sel}) { ${b.parts.map(p => p[0]).join('; ')} }`);
    if (b.extra && mode !== 'tailwind') defaults.push(...b.extra);
    if (b.nested) defaults.push(`:where(${sel.split(', ').flatMap(s => b.nested[0].split(', ').map(t => s + ' ' + t)).join(', ')}) { ${b.nested[1]} }`);
  }
  if (doc) base.push('body { margin: 0; font-family: ui-sans-serif, system-ui, sans-serif; line-height: 1.5; color: var(--ink) }');
  if (doc && mode !== 'tailwind') needVars.add('ink');
  const root = needVars.size ? [':root { ' + [...needVars].filter(v => THEME[v]).map(v => `--${v}: ${THEME[v][0]}`).join('; ') + ' }'] : [];
  const css = mode === 'tailwind' || (!sheetRules.length && !defaults.length && !doc) ? '' : [...base, ...root, ...defaults, ...sheetRules].join('\n');

  let depth = 0;
  if (doc) {
    out.push('<!doctype html>', '<html lang="en">', '<head>', '  <meta charset="utf-8">',
      '  <meta name="viewport" content="width=device-width, initial-scale=1">', `  <title>${esc(doc.title)}</title>`);
    if (mode === 'tailwind') out.push('  <script src="https://cdn.tailwindcss.com"><\/script>');
    else if (css) { out.push('  <style>'); for (const l of fixRoot(css, needVars).split('\n')) out.push('    ' + l); out.push('  </style>'); }
    out.push('</head>', '<body>');
    depth = 1;
  } else if (css) {
    out.push('<style>'); for (const l of css.split('\n')) out.push('  ' + l); out.push('</style>');
  }
  const pad = '  '.repeat(depth);
  const block = code => { out.push(pad + '<script>'); for (const l of code.split('\n')) out.push(l ? pad + '  ' + l : ''); out.push(pad + '<\/script>'); };
  // helpers before the page's own scripts, which may call them at once
  if (helpers) block(`(${source(HELPERS)})();`);
  for (const n of nodes) emit(n, depth);
  // behaviour after the markup it wires up
  const words = BEHAVIOUR.filter(w => behaviours.has(w));
  if (words.length) block(runtimeSource(words));
  // Written escaped: a host that injects its scripts before the first
  // </body> in a page must not find one inside this file when it is embedded.
  if (doc) out.push('<\/body>', '<\/html>');

  return { html: out.join('\n'), css, map, diagnostics: diags, doc: !!doc, utilities: utils.map(u => u.name), behaviours: words, helpers };
}

// the :root line is built before `ink` is known to be needed on a full page
function fixRoot(css, vars) {
  const root = ':root { ' + [...vars].filter(v => THEME[v]).map(v => `--${v}: ${THEME[v][0]}`).join('; ') + ' }';
  return css.includes(':root {') ? css.replace(/^:root \{.*\}$/m, root) : root + '\n' + css;
}

function* walk(nodes) {
  for (const n of nodes) { if (n.tag) { yield n; yield* walk(n.kids); } }
}

function cloneWith(el, sub) {
  return {
    ...el,
    attrs: el.attrs.map(([k, v]) => [k, v === true ? v : sub(v)]),
    classes: [...el.classes], utils: [...el.utils], css: el.css.map(sub),
    kids: el.kids.map(k => (k.text != null ? { text: sub(k.text) } : k)),
  };
}
// `keepRaw`: a repeat's bare `$` must not reach script or style, where `$` is
// jQuery, a template literal or a regex backreference. Definitions still fill
// `$1`…`$9` there, since a component's script may need its own arguments.
function mapLines(node, sub, keepRaw) {
  return { ...node, text: sub(node.text), kids: node.kids.map(k => mapLines(k, sub, keepRaw)), rawLines: node.rawLines && (keepRaw ? node.rawLines : node.rawLines.map(l => ({ ...l, text: sub(l.text) }))) };
}

function cssEscape(name) {
  let s = name.replace(/[^\w-]/g, c => '\\' + c);
  if (/^\d/.test(s)) s = '\\3' + s[0] + ' ' + s.slice(1);
  return s;
}

// ------------------------------------------------------------ tokens
// An estimate of o200k_base (GPT-4o's tokenizer; Claude's is not public).
// It runs the real pre-tokenizer regex, then prices each piece by shape,
// with weights fitted by bench.py against tiktoken on this folder's
// examples. The live counts in the playground are this; the numbers in
// bench.json (and the Measured table in the playground) are the real thing.
const PRE = /[^\r\n\p{L}\p{N}]?[\p{Lu}\p{Lt}\p{Lm}\p{Lo}\p{M}]*[\p{Ll}\p{Lm}\p{Lo}\p{M}]+(?:'s|'t|'re|'ve|'m|'ll|'d)?|[^\r\n\p{L}\p{N}]?[\p{Lu}\p{Lt}\p{Lm}\p{Lo}\p{M}]+[\p{Ll}\p{Lm}\p{Lo}\p{M}]*(?:'s|'t|'re|'ve|'m|'ll|'d)?|\p{N}{1,3}| ?[^\s\p{L}\p{N}]+[\r\n/]*|\s*[\r\n]+|\s+(?!\S)|\s+/gu;
const COMMON = new Set(('a an the and or of to in is it for on with as by at be this that from are was not but all can your you we our one new more about get sign up log out home menu search save cancel submit next back close open edit delete add remove view show hide title name email password user account settings profile help price plan pro free team start today learn read write post blog news card list item table row col grid flex block inline center left right top bottom middle between wrap full small large medium bold light normal italic muted accent ink faint white black gray blue red green round pill shadow border clip pointer sticky fixed relative absolute hidden primary ghost chip field button input label select option form nav header footer main section article aside div span href src alt type class style width height margin padding display color background font size weight text align items justify content space solid radius none auto px rem em transition hover focus active disabled dark light sm md lg xl base first last odd even link image icon logo layout rounded gap flex col overflow cursor position index opacity line height family transform decoration px py mt mb ml mr pt pb pl pr mx my container screen stack grow shrink prose card btn tag week month year day time date status done draft total amount order orders customer revenue users active paid pending failed welcome hello world hi get started features pricing contact about login signup dashboard overview analytics reports billing notifications security general appearance language theme mode dark rem vh vw important ul li ol td tr th img svg path meta charset utf viewport initial scale lang html head body doctype').split(' '));

function countTokens(text) {
  let n = 0;
  for (const m of text.matchAll(PRE)) {
    const p = m[0];
    if (/^\s+$/.test(p)) { n += 1; continue; }
    if (/^\p{N}+$/u.test(p)) { n += 1; continue; }
    const letters = p.replace(/[^\p{L}]/gu, '');
    if (!letters) { n += Math.max(1, Math.ceil(p.replace(/^ /, '').length / 2.2)); continue; }
    const lead = p.length - p.trimStart().length ? 0 : (/^[^\p{L}]/u.test(p) ? 0 : 0);
    const w = letters.toLowerCase();
    if (w.length <= 3 || COMMON.has(w)) n += 1;
    else n += Math.max(1, Math.round(w.length / 5.2 + 0.35)) + lead;
  }
  return n;
}

// ------------------------------------------------------------ reference
// The vocabulary as rows, for the cheat sheet and SPEC.md.
function vocabulary() {
  const rows = [];
  const seen = new Set();
  for (const [name, [css, tw, group]] of Object.entries(WORDS)) {
    if (seen.has(css + name)) continue; seen.add(css + name);
    rows.push({ name, css, tw, group });
  }
  const eg = [['row3', 'layout'], ['stack4', 'layout'], ['p4', 'space'], ['px6', 'space'], ['mt2', 'space'], ['-mt2', 'space'], ['gap3', 'space'], ['w64', 'size'], ['h10', 'size'], ['size8', 'size'], ['maxw160', 'size'], ['w50%', 'size'], ['top0', 'size'], ['cols3', 'layout'], ['span2', 'layout'], ['fit60', 'layout'], ['z10', 'box'], ['op50', 'box'], ['border2', 'box'], ['blue', 'color'], ['gray5', 'color'], ['bg-blue1', 'color'], ['border-red4', 'color']];
  for (const [name, group] of eg) { const a = atom(name); rows.push({ name, css: a.css, tw: a.tw, group, pattern: true }); }
  return rows;
}

const MiniHTML = { VERSION, BEHAVIOUR, compile, atom, utility, fromTailwind, countTokens, vocabulary, PALETTE, THEME, PSEUDO, MEDIA };
globalThis.MiniHTML = MiniHTML;
})();
