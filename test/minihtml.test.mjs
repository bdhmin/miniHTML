// npm test  (node --test test/minihtml.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
await import('../scripts/minihtml.js');
const { compile, atom, fromTailwind } = globalThis.MiniHTML;
const body = (src, mode = 'css') => compile(src, { mode }).html.replace(/<style>[\s\S]*?<\/style>\n?/, '');

test('indentation is nesting and nothing closes by hand', () => {
  assert.equal(body('div\n  p hi'), '<div>\n  <p>hi</p>\n</div>');
});
test('the chat line: div>p.text-gray-500>"hi"', () => {
  const r = compile('div>p.text-gray-500>"hi"');
  assert.match(r.html, /<p class="gray5">hi<\/p>/);
  assert.match(r.html, /\.gray5 \{ color: #6b7280 \}/);
  assert.equal(r.diagnostics[0].level, 'info');
});
test('implicit tags follow the parent', () => {
  assert.match(body('ul\n  - a\n  - b'), /<li>a<\/li>\n  <li>b<\/li>/);
  assert.match(body('select\n  - One'), /<option>One<\/option>/);
  assert.match(body('.card hi'), /<div class="card">hi<\/div>/);
});
test('a table row is one line of cells', () => {
  const h = body('table\n  thead\n    - A | B\n  tbody\n    - 1 | 2');
  assert.match(h, /<th>A<\/th>/);
  assert.match(h, /<td>2<\/td>/);
});
test('an a straight under ul is wrapped in li', () => {
  assert.match(body('ul\n  a@/x X'), /<li><a href="\/x">X<\/a><\/li>/);
});
test('@url lands on the attribute the tag uses', () => {
  assert.match(body('a@/x Go'), /href="\/x"/);
  assert.match(body('img@cat.png A cat'), /<img src="cat.png" alt="A cat">/);
  assert.match(body('form@/login[method=post]'), /action="\/login" method="post"/);
});
test('input text is a placeholder; a checkbox gets a label', () => {
  assert.match(body('input:email you@x.com'), /type="email" placeholder="you@x.com"/);
  assert.match(body('input:checkbox Remember'), /<label><input type="checkbox"> Remember<\/label>/);
});
test('utilities compile; other classes stay classes', () => {
  const r = compile('.hero.p4.row hi');
  assert.match(r.html, /class="hero p4 row"/);
  assert.match(r.html, /\.p4 \{ padding: 1rem \}/);
  assert.doesNotMatch(r.html, /\.hero \{/);
});
test('three output modes', () => {
  assert.match(body('.p4.hover:bg-blue1 x', 'tailwind'), /class="p-4 hover:bg-blue-100"/);
  const inl = compile('.p4.hover:bg-blue1 x', { mode: 'inline' }).html;
  assert.match(inl, /class="hover:bg-blue1" style="margin: 0; padding: 1rem"/);   // text alone is a p, and a p has no margin
  assert.match(inl, /\.hover\\:bg-blue1:hover/);
});
test('media and state variants', () => {
  const r = compile('.cols1.md:cols3 x');
  assert.match(r.html, /@media \(min-width: 768px\) \{\n\s+\.md\\:cols3/);
});
test('repeat with $ index', () => {
  assert.equal((body('li*3 Item $').match(/<li>Item \d<\/li>/g) || []).length, 3);
});
test('macros: alias and block with args and slot', () => {
  assert.match(body('=nl a.muted\nnl@/x X'), /<a class="muted" href="\/x">X<\/a>/);
  const h = body('=Card\n  .card\n    h3 $1\n    slot\nCard Hello\n  p body');
  assert.match(h, /<h3>Hello<\/h3>\n  <p>body<\/p>/);
});
test('raw blocks keep their text', () => {
  assert.equal(compile('style\n  .a { color: red }').html, '<style>\n  .a { color: red }\n</style>');
});
test('inline markdown marks', () => {
  assert.match(body('p **b** *i* `c` [l](/u)'), /<strong>b<\/strong> <em>i<\/em> <code>c<\/code> <a href="\/u">l<\/a>/);
});
test('a line whose first word is not a tag is prose', () => {
  assert.match(body('div\n  Hello there'), /<div>Hello there<\/div>/);
});
test('full page with !', () => {
  const r = compile('! Hi\np.muted x');
  assert.match(r.html, /^<!doctype html>/);
  assert.match(r.html, /<title>Hi<\/title>/);
  assert.match(r.html, /--ink: #111827/);
});
test('scale, units, negatives and colours', () => {
  assert.equal(atom('p4').css, 'padding: 1rem');
  assert.equal(atom('w50%').css, 'width: 50%');
  assert.equal(atom('-mt2').css, 'margin-top: -0.5rem');
  assert.equal(atom('bg-blue1').css, 'background: #dbeafe');
  assert.equal(atom('jcsb'), null);
  assert.equal(fromTailwind('justify-between'), 'between');
  assert.equal(fromTailwind('hover:bg-gray-100'), 'hover:bg-gray1');
});
test('every example compiles without an error', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const files = readdirSync(new URL('../examples', import.meta.url), { recursive: true }).filter(f => f.endsWith('.mh'));
  assert.ok(files.length >= 9);
  for (const f of files)
    assert.ok(!compile(readFileSync(new URL('../examples/' + f, import.meta.url), 'utf8')).diagnostics.some(d => d.level === 'error'), f);
});
test('ids are minted, never written', () => {
  let n = 0;
  const h = compile('div\n  p hi', { ids: () => 'm' + ++n }).html;
  assert.match(h, /<div data-marble-id="m1">\n  <p data-marble-id="m2">hi<\/p>/);
});
test('consecutive | lines are one run of prose', () => {
  assert.match(body('p\n  | one **two\n  | three** four'), /<p>one <strong>two three<\/strong> four<\/p>/);
});
test('box-sizing comes with any generated CSS', () => {
  assert.match(compile('.p4 x').html, /box-sizing: border-box/);
  assert.doesNotMatch(compile('span x').html, /<style>/);
});
test('center centres children, text-center centres text', () => {
  assert.equal(atom('center').css, 'align-items: center; justify-content: center');
  assert.equal(atom('text-center').css, 'text-align: center');
});
test('definition arguments: | with or without spaces, and too few is a warning', () => {
  assert.match(body('=T\n  b $1\n  i $2\nT x|y'), /<b>x<\/b>\n<i>y<\/i>/);
  const r = compile('=T\n  b $1\n  i $2\nT x y');
  assert.ok(r.diagnostics.some(d => d.level === 'warn' && /got 1 argument/.test(d.msg)));
});
test('near-miss utilities are reported, doubled prefixes repaired', () => {
  assert.ok(compile('.s8 x').diagnostics.some(d => /looks like a utility/.test(d.msg)));
  assert.match(compile('.bg-bg-blue4 x').html, /class="bg-blue4"/);
});
test('past the scale is pixels; alpha; scrim; chips fit their content', () => {
  assert.equal(atom('w240').css, 'width: 240px');
  assert.ok(compile('.w240 x').diagnostics.some(d => /read as pixels/.test(d.msg)));
  assert.equal(atom('bg-black/50').css, 'background: color-mix(in srgb, #000 50%, transparent)');
  assert.equal(atom('bg-accent/10').tw, 'bg-blue-600/10');
  assert.match(atom('scrim').css, /position: fixed; inset: 0/);
  assert.match(atom('chip').css, /width: fit-content/);
});
test('lined styles the cells of a table', () => {
  const h = compile('table.lined\n  - a | b').html;
  assert.match(h, /\.lined th, \.lined td \{ padding/);
  assert.match(compile('table.lined\n  - a | b', { mode: 'inline' }).html, /class="lined"/);
});
test('scripts: verbatim, untouched by a repeat, and an empty src script closes on one line', () => {
  const h = compile('li*2 x\n  script\n    $(".a").hide(); const t = `${1}`;').html;
  assert.equal((h.match(/\$\("\.a"\)\.hide\(\); const t = `\$\{1\}`;/g) || []).length, 2);
  assert.match(compile('script@app.js').html, /<script src="app.js"><\/script>/);
});
test('utilities named inside script strings and handlers get their CSS', () => {
  const h = compile('ul#l\nscript\n  l.innerHTML = `<li class="row gap2 p2">x</li>`;\nbutton[onclick="this.classList.toggle(\'hidden\')"] t').html;
  assert.match(h, /\.p2 \{ padding: 0\.5rem \}/);
  assert.match(h, /\.row \{/);
  assert.match(h, /\.hidden \{ display: none \}/);
  assert.ok(compile('script\n  x.className = "p2"', { mode: 'tailwind' }).diagnostics.some(d => /Tailwind will not know/.test(d.msg)));
});
test('behaviour words become data-* attributes and bring only their own runtime', () => {
  const r = compile('button[toggles=#m] M\nnav#m[hidden]');
  assert.match(r.html, /<button data-toggles="#m">M<\/button>/);
  assert.deepEqual(r.behaviours, ['toggles']);
  assert.match(r.html, /\[data-toggles\]/);
  assert.doesNotMatch(r.html, /data-adds/);
  assert.doesNotMatch(compile('p hi').html, /<script>/);
  assert.match(compile('.tabs\n  .row\n    button A').html, /data-tabs/);
});
test('helpers are emitted only when a script calls them, before that script', () => {
  const r = compile('p#x\nscript\n  on("#x", "click", () => $("#x").remove())');
  assert.ok(r.helpers);
  assert.ok(r.html.indexOf('self.$ = self.$ ||') < r.html.indexOf('on("#x"'));
  assert.ok(!compile('script\n  document.body.dataset.on = "x"').helpers);
});
test('[hidden] beats display utilities; bare toggles targets the next element', () => {
  assert.match(compile('ul.col[hidden] x').html, /\[hidden\] \{ display: none !important \}/);
  assert.match(compile('button[toggles] Q\np[hidden] A').html, /dataset\.toggles \? qa\(el\.dataset\.toggles\) : \[el\.nextElementSibling\]/);
});

// ------------------------------------------------------------ 0.2
test('0.2: utilities follow the head as words, and the first other word starts the text', () => {
  assert.equal(body('p muted sm Hello there'), '<p class="muted sm">Hello there</p>');
  assert.equal(body('a bold @/x Home'), '<a class="bold" href="/x">Home</a>');
  assert.equal(body('input:email field [name=e required] you@x'), '<input class="field" type="email" name="e" required placeholder="you@x">');
  assert.equal(body('p.muted.sm Hello'), '<p class="muted sm">Hello</p>');           // 0.1 still compiles
  assert.equal(body('span chip "medium"'), '<span class="chip">medium</span>');
  // the head's own parts may come after the words, in any order (Eval 1, round 6)
  assert.equal(body('img full {object-fit: cover} @a.jpg A shoe'), '<img class="full" src="a.jpg" alt="A shoe" style="object-fit: cover">');
  const nm = compile('blockquote my4 border-l-4 xl italic {border-left: 4px solid} Quote');
  assert.match(nm.html, /<blockquote class="border-l-4 my4 xl italic" style="border-left: 4px solid">Quote<\/blockquote>/);
  assert.match(nm.diagnostics.map(d => d.msg).join(), /border-l-4/);
  assert.equal(body('p bt semibold#total.sum Total'), '<p id="total" class="sum bt semibold">Total</p>');
  assert.match(body('p hint {n} left'), /<p class="hint">\{n\} left<\/p>/);
  assert.match(body('input:checkbox {task}'), /> \{task\}<\/label>/);
  assert.equal(body('span warn {letter-spacing: 2px} aria-label="4.5 stars" ★★★★'), '<span class="warn" aria-label="4.5 stars" style="letter-spacing: 2px">★★★★</span>');
  const r = compile('span chip medium');
  assert.match(r.diagnostics.map(d => d.msg).join(), /read as a utility/);
});
test('0.2: a line may start with a utility; presets bring their tag; text alone is a paragraph', () => {
  assert.match(body('card\n  hint Two days ago'), /<div class="card">\n  <p class="hint">Two days ago<\/p>\n<\/div>/);
  assert.equal(body('primary Save'), '<button class="primary">Save</button>');
  assert.equal(body('chip New'), '<span class="chip">New</span>');
  assert.match(body('ul\n  row3\n    span a'), /<li class="row3">/);
  assert.match(body('p\n  muted x'), /<p><span class="muted">x<\/span><\/p>/);
  assert.match(body('col gap2\n  span a'), /<div class="col gap2">/);
  assert.match(body('svg\n  circle[r=4]'), /<circle r="4"><\/circle>/);
});
test('0.2: # headings, @ links, row3 and stack4', () => {
  assert.equal(body('## 4xl Pricing'), '<h2 class="4xl">Pricing</h2>');
  assert.equal(body('#hero'), '<div id="hero"></div>');
  assert.equal(body('@/docs Docs'), '<a href="/docs">Docs</a>');
  assert.equal(atom('row3').css, 'display: flex; flex-direction: row; align-items: center; gap: 0.75rem');
  assert.equal(atom('stack4').css, 'display: flex; flex-direction: column; gap: 1rem');
  assert.match(compile('.col.gap3 x').diagnostics[0].msg, /stack3/);
  assert.match(body('between\n  span a'), /class="row between"/);
});
test('0.2: a field\'s text can carry its label', () => {
  assert.equal(body('input:email Email | you@x'), '<label>Email<input type="email" placeholder="you@x"></label>');
  assert.match(body('select Size\n  - S'), /<label>\n  Size\n  <select><option>S<\/option><\/select>\n<\/label>/);
  assert.equal(body('input Search'), '<input placeholder="Search">');
});
test('0.2: plain elements take defaults that any utility overrides', () => {
  const css = compile('# Hi\nbutton Go\ninput x\ntable\n  - a | b\nul row\n  - x').css;
  assert.match(css, /:where\(h1\) \{ font-size: 1.5rem/);
  assert.match(css, /:where\(h1, h2, h3, h4, h5, h6, p, ul, ol, menu, dl, dd, figure, blockquote, pre\) \{ margin: 0 \}/);
  assert.match(css, /:where\(button\) \{ display: inline-flex/);
  assert.match(css, /:where\(table th, table td\) \{ padding/);
  assert.match(css, /:where\(ul\.row\) \{ list-style: none/);
  // tailwind: a default is left out where a utility sets the same property
  assert.equal(body('# 4xl Big', 'tailwind'), '<h1 class="font-bold text-4xl">Big</h1>');
  assert.equal(body('# Big', 'inline'), '<h1 style="margin: 0; font-size: 1.5rem; line-height: 2rem; font-weight: 700">Big</h1>');
  assert.doesNotMatch(compile('# Hi', { defaults: false }).html, /<style>/);
});
test('0.2: avatar and hint', () => {
  assert.match(atom('avatar').css, /border-radius: 9999px/);
  assert.equal(atom('hint').css, 'font-size: .875rem; line-height: 1.25rem; color: var(--muted)');
});

// 0.3: what eight app-sized pages turned up
test('a word shaped like a utility is kept as a class, not the start of the text', () => {
  const r = compile('card round-3xl shadow-lg Hi\nspan -space-x-2 bold Ev');
  assert.match(r.html, /<div class="round-3xl card shadow-lg">Hi<\/div>/);
  assert.match(r.html, /<span class="-space-x-2 bold">Ev<\/span>/);
  assert.ok(r.diagnostics.some(d => d.level === 'warn' && d.msg.includes('round-3xl')));
  // prose that merely has a dash stays prose
  assert.match(body('p right-click to open'), /<p>right-click to open<\/p>/);
});
test('half steps, round-2xl, round-none, border-white and five more hues', () => {
  const h = compile('span py0.5 px1.5 round-2xl round-none border-white bg-stone1 lime7 x').html;
  assert.match(h, /class="py0\.5 px1\.5 round-2xl round-none border-white bg-stone1 lime7">x</);
  assert.match(h, /padding-block: 0\.125rem/);
  assert.match(h, /background: #f5f5f4/);
  // a bare `stone` is still a word
  assert.match(body('p stone walls'), /<p>stone walls<\/p>/);
  assert.equal(fromTailwind('rounded-3xl'), 'round-2xl');
});
test('style words before a definition\'s arguments style the use', () => {
  const h = body('=Key\n  button [data-k="$1"] $1\nKey bg-gray2 span2 C\n=Say\n  p Said: $1\nSay green');
  assert.match(h, /<button class="bg-gray2 span2" data-k="C">C<\/button>/);
  assert.match(h, /<p>Said: green<\/p>/);
});
test('pre shows markup instead of drawing it', () => {
  const h = body('pre\n  return <h1>{a && b}</h1>;\n  &lt;kept&gt;');
  assert.match(h, /return &lt;h1&gt;\{a &amp;&amp; b\}&lt;\/h1&gt;;/);
  assert.match(h, /&lt;kept&gt;/);
  assert.match(body('script\n  if (a < b) go();'), /if \(a < b\) go\(\);/);
});
test('center with no layout of its own is a flex box', () => {
  assert.match(body('min-h-screen center\n  card Hi'), /<div class="col min-h-screen center">/);
  assert.match(body('table\n  tr\n    th center Pro'), /<th class="text-center center">Pro<\/th>/);
  assert.match(body('stack4 center\n  card Hi'), /<div class="stack4 center">/);
});
test('marked text under a flex box stays one item', () => {
  const h = body('stack4\n  | A request for `/x` matches\n  | the first file.');
  assert.match(h, /<span>A request for <code>\/x<\/code> matches the first file\.<\/span>/);
  assert.match(body('row2\n  | ›'), /<div class="row2">›<\/div>/);
});
test('a list whose items have the layout loses its bullets and indent', () => {
  const r = compile('ul grow\n  li stack1 a\n  li stack1 b');
  assert.match(r.html, /:where\(ul:has\(> li\[class\], > li > \[class\]\)\) \{ list-style: none; padding-left: 0 \}/);
  assert.match(compile('ul row3\n  - a').html, /:where\(ul\.row3\) \{ list-style: none/);
  assert.doesNotMatch(compile('ul\n  - a').html, /list-style/);
});
test('a heading may carry an id', () => {
  assert.match(body('## #pricing mt4 Pricing'), /<h2 id="pricing" class="mt4">Pricing<\/h2>/);
});
test('an element a script fills is empty without a warning', () => {
  assert.ok(!compile('p#expr sm faint truncate').diagnostics.some(d => d.level === 'warn'));
});
test('a definition written after its uses still applies', () => {
  assert.match(body('ul\n  Task Ship it\n=Task\n  li bold $1'), /<li class="bold">Ship it<\/li>/);
  // a redefinition still takes over from its own line
  assert.match(body('=A\n  p one $1\nA x\n=A\n  p two $1\nA y'), /<p>one x<\/p>\n<p>two y<\/p>/);
});
test('HTML written inside text stays HTML, and its classes get CSS', () => {
  const r = compile('table\n  tbody\n    - #1 | <span class="chip bg-green1 green7">Paid</span>\np Best,<br>Ada');
  assert.match(r.html, /<td><span class="chip bg-green1 green7">Paid<\/span><\/td>/);
  assert.match(r.html, /<p>Best,<br>Ada<\/p>/);
  assert.match(r.html, /\.bg-green1 \{/);
  assert.match(body('p Use `<b>` for bold, and keep a < b.'), /<code>&lt;b&gt;<\/code> for bold, and keep a &lt; b\./);
});
test('a list of styled items has no bullets', () => {
  assert.match(compile('ul\n  li px4 py3 bb a\n  li px4 py3 bb b').html, /:where\(ul:has\([^)]*\)\) \{ list-style: none/);
  assert.doesNotMatch(compile('ul\n  - a\n  - b').html, /list-style: none/);
});
test('ghost buttons and chips take the colour around them', () => {
  const css = compile('ghost Play\nchip Tag').html;
  assert.match(css, /\.ghost \{[^}]*color: inherit/);
  assert.match(css, /\.chip \{[^}]*currentColor/);
});
test('icons: a line, a chained child, and :name: in text', () => {
  const h = body('icon play\nbutton ghost>icon x\nprimary :plus: New task');
  assert.match(h, /<svg data-icon="play" width="1\.25em"[^>]*>\n\s*<polygon points="6 3 20 12 6 21 6 3"\/>/);
  assert.match(h, /<button class="ghost">\n\s*<svg data-icon="x"/);
  assert.match(h, /<button class="primary"><svg data-icon="plus"[^>]*>.*<\/svg> New task<\/button>/);
  assert.match(body('p At 10:30: lunch'), /<p>At 10:30: lunch<\/p>/);
  assert.ok(compile('icon nope').diagnostics.some(d => d.level === 'warn'));
});
test('what the races turned up: icon word order, :icons: in HTML and at line start, glued attributes', () => {
  assert.match(body('icon heart danger'), /<svg class="danger" data-icon="heart"/);
  assert.match(body('row3\n  :heart: Liked'), /data-icon="heart"[^]*Liked/);
  assert.match(body('p <span class="green7">:trending-up: 12%</span>'), /<span class="green7"><svg data-icon="trending-up"/);
  assert.match(body('input grow[name=tag required] Tag'), /<input class="grow" name="tag" required placeholder="Tag">/);
  assert.ok(compile('div grid colsN gap4 x').diagnostics.some(d => d.msg.includes('colsN')));
  assert.match(body('=Plan\n  card\n    h3 $1\nPlan ring Pro | x'), /<div class="card ring">\n\s*<h3>Pro<\/h3>/);
  assert.match(body('=Say\n  p Said: $1\nSay green apples'), /<p>Said: green apples<\/p>/);
  assert.match(compile('mt-auto x').html, /margin-top: auto/);
});
test('a run of style words before a capitalised argument styles the use', () => {
  assert.match(body('=Plan\n  card\n    h3 $1\nPlan bg-gray9 white shadow-lg Pro | x'), /<div class="card bg-gray9 white shadow-lg">\n\s*<h3>Pro<\/h3>/);
});
test('a component in a table cell, and a blank line between | lines makes paragraphs', () => {
  assert.match(body('table\n  tbody\n    - #1 | chip bg-green1 green7 Paid | full refund'), /<td><span class="chip bg-green1 green7">Paid<\/span><\/td>\n\s*<td>full refund<\/td>/);
  assert.match(body('card\n  | One, which\n  | wraps.\n\n  | Two.'), /<p>One, which wraps\.<\/p>\n\s*<p>Two\.<\/p>/);
  assert.match(body('p\n  | one\n  | two'), /<p>one two<\/p>/);
});
test('relational variants: peer-checked, has-checked, group-hover', () => {
  const css = compile('label\n  input:radio[name=s] sr\n  span peer-checked:bg-ink 9\nlabel has-checked:ring\n  input:checkbox Remember\nli group\n  span group-hover:ink x').html;
  assert.match(css, /:checked ~ \.peer-checked\\:bg-ink \{ background: var\(--ink\) \}/);
  assert.match(css, /\.has-checked\\:ring:has\(:checked\)/);
  assert.match(css, /\.group:hover \.group-hover\\:ink/);
  assert.match(css, /<label class="has-checked:ring"><input type="checkbox"> Remember<\/label>/);
  assert.match(compile('span peer-checked:bg-ink x', { mode: 'tailwind' }).html, /class="\[:checked~&amp;\]:bg-gray-900"/);
});
