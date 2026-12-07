# MiniHTML 0.3 — HTML and CSS spelled for the tokenizer

MiniHTML is a way to *write* HTML and CSS that costs a model as few output
tokens as possible, and compiles to plain HTML and CSS with no runtime. It is
not a new web standard. It is a source spelling, the way Markdown is for
prose: the browser never sees it.

```
div>p.text-gray-500>"hi"          ← the line from the chat (Tailwind spelling, still compiles)
div>p gray5 hi                    ← the MiniHTML spelling
```

```html
<div>
  <p class="gray5">hi</p>
</div>
```

Across the eight examples in `examples/`, the MiniHTML source is **77% fewer
tokens** than the same page written as HTML + Tailwind in o200k_base, and
**78% fewer in Claude's tokenizer** (`bench/bench.py`, written to
`bench/bench.json`). Version 0.1 was 69% fewer. §11
says what changed and what each change saved.

On eight app-sized pages in `examples/apps/` (an inbox, a kanban board, a
dashboard, a chat, a docs page, a product page, a calendar and a calculator)
the saving is **79% in o200k and 80% in Claude's tokenizer**
(`bench/bench.py --set apps`). Writing those pages found seven faults, which 0.3
fixes; §12 lists them.

---

## 1. Design rules

Each rule comes from measuring how a tokenizer splits candidate spellings, in
o200k_base and in Claude's own tokenizer. The measurements are in §9.

1. **Spell by the tokenizer, in context.** A whole English word after a space
   is one token: ` center`, ` between`, ` muted`, ` shadow`. The same word
   after a dot often is not: `.muted`, `.gap`, `.between` and `.lg` are two
   tokens each, because the dot only merges with words common in code
   (`.row`, `.card`). So utilities are separated by spaces. An initialism is
   never cheap: Emmet's `jcsb` is 3 tokens. Every keyword is a real word, and
   every scaled value is a short prefix plus a number (` p4`, ` row3`).
2. **Nothing closes.** One line is one element, and indentation is nesting.
   `</div>` is 3 tokens every time it is written. A newline plus indent is 2,
   and it was going to be written anyway.
3. **Borrow what the model already knows.** Selectors are Emmet's (`tag#id[attr]`),
   the spacing scale and palette are Tailwind's (`p4` is 1rem, `blue7` is
   blue-700), headings and inline text marks are Markdown's (`#`, `**b**`,
   `*i*`, `` `c` ``, `[t](url)`). A new spelling costs accuracy, so it has to
   save tokens to earn its place.
4. **Let the context supply the obvious.** An item under `ul` is an `li`, a
   cell under `tr` is a `td`, a tagless line holding only text is a `p`, a
   tagless line with a URL is an `a`, and `primary Save` is a button.
5. **Plain elements look finished.** A heading is sized, a button looks like a
   button, a field like a field, a table has ruled cells, and nothing has a
   stray margin. A token spent restating what nearly every page wants is a
   token wasted, and the eval's pages were plainest exactly where the model
   left an element bare.
6. **Accept the habit, report the cheaper form.** `text-gray-500` still
   compiles, to the same CSS as `gray5`, with an `info` giving the cheaper
   spelling. 0.1 spellings (`p.muted.m0`) still compile. A model's fallback
   is a cost, not an error.
7. **Compile to boring output.** The output is ordinary HTML with one atomic
   `<style>` block (or Tailwind classes, or inline styles). There is no runtime
   and no custom elements.

## 2. Lines

| A line that starts with | is |
|---|---|
| a tag, `.`, `#id`, `[`, `{` | an element (§3) |
| a utility (`card`, `row3`, `hint`) | an element whose tag the parent implies (§4) |
| `@url` | a link |
| `#`, `##` … `######` and a space | a heading, h1 to h6; `## #pricing Pricing` gives it an id |
| `- ` | an element whose tag the parent implies, with text |
| `\|` | text only: `\| some words`. Consecutive `\|` lines are one paragraph; a blank line between them starts the next |
| `<` | raw HTML, passed through verbatim |
| `=name` | a definition (§6) |
| `! Title` | *(first line only)* wrap the output in a full page |
| `//` | a comment, dropped |
| any other word | prose: `Hello there` under a `div` is text |

Indentation is any number of spaces (a tab counts as two). A line is a child
of the nearest line above it with less indentation.

The last rule is lenient on purpose: a first word that is neither a tag nor a
utility makes the line text. The cost is prose that *begins* with a tag name
or a utility (`a quick note`, `full refund`). Write `| a quick note` when that
happens.

## 3. The head

```
tag:type#id.class[attr=v]{raw: css}@url*N   util util util   text
```

The glued part comes first and every piece of it is optional: **tag**, **:type**,
**#id**, **.class** (a class that is not a utility), **[attrs]**, **{css}**,
**@url**, **\*N**. Then come utilities, separated by spaces. The first word that
is not a utility starts the text.

```
p muted sm Saved 2 minutes ago          → <p class="muted sm">Saved 2 minutes ago</p>
a bold @/ Home                          → <a class="bold" href="/">Home</a>
span chip "medium"                      → quotes make text that starts with a utility word
```

The glued pieces may also follow the words, in any order, since that is where
models put them: `img full {object-fit: cover} @a.jpg A shoe`,
`button ghost [removes] ×`. A brace after the words counts only when it holds
CSS (`{prop: value}`), so the behaviour words' `{n}` and `{task}` stay text. A
word with an id or a plain class glued on (`semibold#total`) is read as both.
A word shaped like a utility that is not one (`border-l-4`, `round-3xl`,
`-space-x-2`) is kept as a plain class and reported, wherever it falls among
the words, so it never starts the text and swallows the rest of the line.
`right-click to open` is still prose: a word counts as utility-shaped only
with a known prefix and a number or a size word after it.

- **tag**: any HTML tag. If it is missing, the parent implies it (§4). A few
  aliases exist: `btn` button, `in` input, `ta` textarea, `sel` select, `opt`
  option, `bq` blockquote, `fig` figure, `figcap` figcaption.
- **:type**: `input:email`, `button:submit`. `a:blank` becomes
  `target="_blank" rel="noopener"`.
- **[attrs]**: space-separated `k=v`, `k="v w"`, or a bare `k` for a boolean.
  After the words, a quoted `k="v"` without brackets is accepted too.
- **{decls}**: raw CSS declarations, emitted as `style=""`. Emmet's `{text}`
  also works when glued to the head.
- **@url**: `href` on `a`/`link`, `src` on `img`/`script`/`iframe`/media,
  `action` on `form`.
- **\*N**: repeat the line and its children N times. `$` in the text,
  attributes, and children becomes 1…N.
- **>child**: put a single child on the same line: `li>a@/x Home`. Lines
  indented beneath attach to the deepest child. `>"text"` ends the chain
  with text.
- **text**: everything after the utilities. Surrounding quotes are dropped.
  Where it goes depends on the element:

| element | text becomes |
|---|---|
| most | a child text node, with inline marks |
| `img` | `alt` |
| `input`, `textarea` | `placeholder`; `Label \| placeholder` also wraps the field in a `<label>` |
| `select` | a `<label>` wrapped around it |
| `input:checkbox`, `input:radio` | a `<label>` wrapped around the input |
| other void tags | `title` |

A field with its label is one line: `input:email[name=email required] Email | you@example.com`.
`Password |` is a label with no placeholder. The label wraps the field, so it
needs no id and no `for`.

**Inline marks** in text: `**strong**`, `*em*`, `` `code` ``, `[text](url)`,
and `:name:` for an icon (§5¾). HTML a model writes inside text
(`<span class="chip">Paid</span>`, `<br>`) stays HTML, and its classes get
their CSS; inside backticks it is code and is shown as written.

## 4. Implied tags and HTML repair

| parent | a tagless line (`.x`, `card`, `- text`) becomes |
|---|---|
| `ul`, `ol`, `menu` | `li` |
| `table`, `thead`, `tbody`, `tfoot` | `tr`, and `- a \| b \| c` makes the cells too; a cell that starts with `chip`, `tag`, `primary`, `ghost`, `btn`, `avatar` or `icon` holds that component |
| `tr` | `td`, or `th` inside `thead` |
| `select`, `optgroup`, `datalist` | `option` |
| `dl` | `dt` |
| `p`, a heading, `span`, `a`, `button`, `label` … | `span` |
| anything else | `div`, or `p` if it holds only text and has no layout or preset |

A tagless line with a URL is an `a`. Four presets bring their own tag:
`primary` and `ghost` start a `button`, `chip` and `tag` a `span`. `col` and
`circle` are utilities at the start of a line, except where the tags of those
names belong (`colgroup`, `svg`).

A non-`li` element written straight under a list is wrapped in an `li`, and
a non-cell under `tr` in a `td`. The model is not asked to remember what the
spec already knows.

## 5. Utilities

A utility is a class name the compiler knows. There are four shapes, and the
vocabulary (`MiniHTML.vocabulary()`) lists every one with its CSS and its Tailwind
equivalent.

**Words** (1 token each after a space)

- layout: `row` (flex, centred vertically), `col`/`stack`, `grid`, `flex`,
  `block`, `inline`, `hidden`, `wrap`, `grow`, `shrink0`, `center` (centres
  children on both axes, and makes a flex box of an element with no layout
  of its own, so `min-h-screen center` puts a card in the middle; text
  alignment is `text-center`, because it inherits and a centred dialog must
  not centre its labels), `between`,
  `around`, `evenly` (each of the three makes a row of an element with no
  layout of its own), `start`, `end`, `top`, `middle`, `bottom`, `baseline`,
  `stretch`, `mx-auto`
- size: `full` (width 100%), `h-full`, `h-screen`, `min-h-screen`, `prose`,
  `aspect-square`, `aspect-video`, `cover`
- box: `round`, `round-sm`/`-lg`/`-xl`/`-2xl`, `round-none`, `pill`, `circle`, `square`, `border`,
  `bt`/`bb`/`bl`/`br`, `no-border`, `shadow`, `shadow-sm`/`-lg`/`-xl`,
  `ring`, `clip`, `scroll`, `relative`/`absolute`/`fixed`/`sticky`,
  `pointer`, `ease`, `sr`, `list-none`
- type: `xs sm base lg xl 2xl … 6xl`, `light normal medium semibold bold
  heavy`, `italic`, `uppercase`/`lowercase`/`capitalize`, `mono serif sans`,
  `text-center left right`, `tight snug relaxed loose`, `wide wider
  widest`, `underline`, `no-underline`, `strike`, `truncate`, `nowrap`,
  `balance`
- **theme colours**, named by what they are for: text `ink muted faint accent
  danger ok warn white black`; background `bg-surface bg-sunk bg-accent bg-ink
  bg-white bg-black bg-none`; border `border-white border-black border-none`
  (transparent). They compile to `var(--muted)` and friends,
  declared once in `:root`, so re-theming a page is editing one line.
- **presets**, whole components in one word: `card`, `btn`, `primary`,
  `ghost`, `chip` (alias `tag`), `field`, `avatar` (a round 40px tile of
  initials or a picture; `avatar size32px bg-blue1 JK`), `hint` (small muted
  text, the line under a title: the commonest pair in the eval's pages),
  `container`, `scrim` (the dimmed full-screen layer a dialog sits on,
  centring it), and `lined` (pads and rules a table's cells; tables now do
  this by default). Other utilities on the same element override a preset
  (`card p0`).

**Prefix + number** (2 tokens): Tailwind's scale, n × 0.25rem, half steps
included (`py0.5`, `gap1.5`). A unit suffix (`px % rem em vh vw ch`) opts out
of the scale.

- layout with a gap: `rowN` (a row with gap N) and `stackN` (a column with
  gap N). `row gap3` still compiles, with a note that `row3` is one word.
- spacing: `p px py pt pr pb pl`, `m mx my mt mr mb ml` (with a leading `-` for
  negative), `gap gapx gapy`
- size: `w h size minw minh maxw maxh`, `top right bottom left inset`.
  **Write sizes with a unit** (`size32px`, `w240px`, `maxw640px`, `w50%`).
  A bare size number is Tailwind's scale, and the compiler says so, because
  this is the one place a model contradicts itself: in Eval 1 it wrote
  `size8` meaning Tailwind's 32px and `size40` meaning 40px on the same page.
  A number past the scale's end (96) is read as pixels.
- grid: `colsN` (implies `display: grid`), `spanN`, `fitN` (auto-fit columns
  at least N × 0.25rem wide)
- other: `zN`, `opN` (opacity N%), `borderN` (width in px), `lhN` (line-height N/10)

**Colours**: Tailwind's 22 hues, with shade digit 0–9 (0 is 50, bare is 6):
`blue` = blue-600 text, `gray5`, `bg-blue1`, `border-red4`. Five of them are
English words too, so `zinc`, `neutral`, `stone`, `lime` and `fuchsia` are
colours only with a shade or a prefix (`stone5`, `bg-lime1`): `p stone walls`
stays prose. A `/N` suffix is
transparency: `bg-black/50`, `bg-accent/10`.

**Variants** are prefixes and they chain: `hover: focus: active: disabled:
focus-within: first: last: odd: even: checked: open:` and `sm: md: lg: xl:
dark: print:`. For example `md:cols3`, `hover:bg-gray1`, `md:hover:shadow`.
Three read state from elsewhere: `peer-checked:` applies when an earlier
sibling input is checked (`:checked ~ .x`), so a radio can be drawn as a chip
with no CSS of its own; `has-checked:` when the element holds a checked input;
`group-hover:` when an ancestor marked `group` is hovered. In `tailwind` mode
they become `[:checked~&]:`, `[&:has(:checked)]:` and `group-hover:`.

Utility names are reserved: a page cannot have its own class called `row` or
`card`. That is the price of not needing a separate style syntax.

## 5¾. Icons

`icon play` is an inline SVG, drawn with the text colour at 1.25em square;
a text size or a size utility changes it (`icon size16px muted search`). In
text, `:play:` is the same icon, so a button with an icon and a label is one
line: `primary :plus: New task`. There are 72 icons, drawn from Feather
(MIT licence): play pause stop next prev shuffle repeat volume mute heart
star search plus minus x check, the four chevrons and four arrows,
trending-up trending-down menu more home mail inbox send archive trash edit
bell user users settings calendar clock chart squares list filter folder
file image paperclip download upload link lock eye info alert message cart
label dollar zap refresh logout moon sun globe bookmark copy phone map music
camera, and common other names for them (`close`, `gear`, `delete`). An
unknown name draws an empty square and is reported. Icons were the judge's
most frequent reason for preferring the Tailwind page (§12): a model writing
Tailwind spends 50 or more tokens on each inline SVG, and `icon play` is two.

## 5½. Defaults

What a plain element looks like before any utility touches it. Every default
yields to a utility on the element. In `css` mode the defaults are `:where()`
rules with no specificity, and in `inline` mode they come first in `style=""`.
In `tailwind` mode a default is left out when a utility sets the same
property. `compile(src, { defaults: false })` turns them off.

| element | default |
|---|---|
| `h1`–`h6`, `p`, `ul`, `ol`, `menu`, `dl`, `dd`, `figure`, `blockquote`, `pre` | no margin (Tailwind's preflight does the same, so models already expect it) |
| `h1` / `h2` / `h3` / `h4`–`h6` | 2xl bold / xl semibold / lg semibold / base semibold |
| `button` | the `btn` look, unless it has `primary`, `ghost`, `btn` or `chip` |
| `input` (text-like), `select`, `textarea` | the `field` look, body-size text |
| `label` around a field | its text stacked above the field, small and medium |
| `table` | full width, collapsed borders, padded and ruled cells |
| `ul`, `ol`, `menu` with a layout utility, or whose items have one | no bullets, no indent |
| `img` | never wider than its box |
| `a` | the accent colour, underlined on hover; inside `nav`, `header`, `footer` and `menu`, the colour around it |

## 6. Definitions

A repeated component is written once:

```
=nav-link a px3 py2 round hover:bg-gray1     ← alias: a name for a head
nav-link bold @/home Home                    ← more utilities, url, text still apply

=Plan                                        ← block: a name for a subtree
  card stack4
    ### $1
    p 4xl bold $2
    ul stack2
      slot
Plan Pro | $12                               ← args split on " | "
  - Unlimited projects                       ← children go where `slot` was
```

`$1`…`$9` are the arguments, and `$@` is the whole text. Utilities and
attributes on the use are added to the definition's first element: glued
(`Key.bg-gray2 C`, `Day[hidden] 3`), or as words before the arguments when
each holds a digit, a dash, a colon or a slash (`Key bg-gray2 span2 C`,
`Day md:p2 3`). Any other word starts the first argument, so `Tag green`
passes "green". Arguments are plain values. A definition applies to the
lines after it.

## 7. Output

`compile(src, { mode })` returns `{ html, css, map, diagnostics, utilities }`.

| mode | utilities become | for |
|---|---|---|
| `css` *(default)* | a class plus one atomic rule in a `<style>` | self-contained pages |
| `inline` | `style=""`; variants still need the `<style>` | email, pasting into anything |
| `tailwind` | Tailwind classes | projects already on Tailwind |

The HTML is pretty-printed, two spaces per level, one element per line unless
it holds only text. `map` pairs each source line with the output lines it
produced, which an editor can use to highlight a line's output.
`diagnostics` are `info` (a cheaper spelling exists), `warn` (something was
guessed), and `error`.

`node mh.mjs page.mh [--inline|--tailwind] [--stats]` is the CLI.

## 7½. Behaviour and scripts

**Behaviour words.** Eight attributes describe the behaviour most pages need,
and compile to plain JavaScript that is emitted only when a page uses them.
They are to scripts what utilities are to CSS:

| word | written on | does |
|---|---|---|
| `toggles=#sel` / `toggles` | anything clickable | flips `hidden` on the matches (bare: the next element), sets `aria-expanded` |
| `opens=#sel` | a button | `showModal()` on a dialog, or unhides |
| `closes` / `closes=#sel` | a button | closes its own dialog (or parent), or the target |
| `removes` / `removes=sel` | a button | removes its `li`/`tr`/`[data-item]`, or its closest `sel` |
| `tabs` (class or attribute) | a container | first child's children are the tabs; each later child is a panel |
| `filters=#sel` | an input | hides the target's children whose text lacks the query |
| `counts="sel"` | any element | `{n}` in its text is the live count of `sel` |
| `adds=#sel` | a form | fills the target's `<template>` with the form's fields by name (`{task}`), HTML-escaped, and appends it |

In the output they are `data-toggles` and so on, and every listener is
delegated from the document, so rows added later behave like the first ones.
`selected:` and `expanded:` style what they set (`aria-selected`,
`aria-expanded`).

**Scripts.** Anything the words cannot say is ordinary JavaScript in a
`script` block, copied through verbatim. `script@app.js` is external;
`[onclick="…"]` handlers are attributes. Four helpers are emitted before the
page's own scripts only if a script calls them, and never over a `$` the page
already has: `$(sel)`, `$$(sel)` (an array), `on(target, type, fn)`
(delegated when `target` is a selector) and `h(html)`. Three more rules keep
scripts working:

- A repeat's `$` stops at `script` and `style`, where it is jQuery, a
  template literal or a regex backreference. Definitions still fill `$1`…`$9`.
- Classes a script builds (`'<li class="row p2">'`) get their CSS: string
  literals in scripts and `on…` handlers are scanned for utility names, as
  Tailwind scans its content. In `tailwind` mode they are not translated, and
  the compiler warns.
- Output never contains `</body>` inside a script, because a host that
  injects before the first `</body>` would land inside it.

## 8. Why it streams

A MiniHTML element is complete once the next line at the same or lower
indentation arrives. There is no closing tag to wait for. A compiler reading
model output can therefore render each element as soon as it is finished,
which suits interfaces that appear while an agent writes them.
`demo/race` does this: it compiles the source again at every newline.

## 9. Measurements behind the rules

Claude's tokenizer has no public library, but `claude -p` reports the input
tokens of every call, which is an exact count. `bench/bench.py --claude` and
`eval/smaller/ccount.mjs` count that way: each text once, less the count for
a one-character message. Claude spends about half again as many tokens as
o200k on this markup (9,206 against 6,077 for the 28 pages in §11).

Each line below is repeated twenty times under a parent, so the counts
include the newline and indent:

| 0.1 line | 0.2 line | Claude | o200k |
|---|---|---|---|
| `p.muted Hello` | `p muted Hello` | 9 → 8 | 6 → 5 |
| `.card.col.gap4` | `card stack4` | 10 → 6 | 8 → 5 |
| `.row.gap3` | `row3` | 8 → 4 | 7 → 4 |
| `h1.2xl.bold.m0 Welcome back` | `# Welcome back` | 20 → 8 | 12 → 5 |
| `a@/docs Docs` | `@/docs Docs` | 10 → 9 | 7 → 6 |
| `button.primary Save` | `primary Save` | 8 → 6 | 5 → 4 |
| `p.sm.muted.m0 Due soon` | `hint Due soon` | 17 → 8 | 10 → 5 |
| `.circle.size40px.row.center.bg-blue1.semibold.sm AK` | `avatar bg-blue1 AK` | 29 → 14 | 16 → 7 |
| `ul.row.gap6.list-none.m0` | `ul row6` | 17 → 6 | 11 → 5 |
| `label.col.gap1.sm.medium` + `\| Email` + `input:email.field[name=email] you@x.com` | `input:email[name=email] Email \| you@x.com` | 37 → 18 | 26 → 14 |

And single words in o200k, as they appear mid-line:

| spelling | tokens | | spelling | tokens |
|---|---|---|---|---|
| `justify-content:space-between` | 5 | | ` between` | 1 |
| `jcsb` (Emmet) | 3 | | `.between` | 2 |
| `text-gray-500` | 4 | | ` gray5` / ` muted` | 2 / 1 |
| `.muted` `.gap` `.lg` `.semibold` | 2 each | | ` muted` ` gap` ` lg` | 1 each |
| `<li>Home</li>` | 6 | | `li Home` + newline and indent | 4 |
| `<a href="/about">About</a>` | 9 | | `@/about About` | 4 |
| `h1` | 2 | | `#` | 1 |

Over all 126 utility words, a dot separator costs 205 tokens and a space 161.
No other separator comes close (`-` 199, `_` 207, `:` 264).

Two things that look cheaper and are not: one-space indentation saves about
2% in o200k and nothing at all in Claude's tokenizer, and tabs cost more than
spaces in both.

## 10. Open questions

- **Does a model write it correctly?** Eval 1, round 6 (`eval/RESULTS.md`):
  Sonnet 5 writing 0.2 spent 4,737 output tokens on the ten briefs where
  Tailwind took 20,352, 77% fewer. As first written, four pages broke on one
  parser gap (raw CSS after the words); once the parser accepted it, the same
  answers scored completeness 4.4 against 4.8 and quality 3.3 against 4.3,
  with one broken page each. The judge still preferred Tailwind 9 times out
  of 10. On the interactive briefs (Eval 2, round 4), the same answers passed
  32 of 32 steps after two parser fixes, and 30 of 32 before them.
- **Polish.** The defaults close part of the gap for free, but the judge's
  reasons are now about taste: icons, tinted panels, coloured tags. That polish
  is content the model chose not to write, not syntax it could not.
- **Prompt cost against output cost.** The skill file costs tokens every time
  it is read. It pays for itself after one medium page, since output tokens
  are the expensive and slow ones.
- **Ids.** An editor that addresses every element by id wants one on each,
  about 8 tokens apiece. `compile(src, { ids })` mints them at compile time
  so the model never writes one.
- **The reverse direction.** An HTML → MiniHTML decompiler would let an
  agent *read* a page in MiniHTML too, since input tokens cost money as well.

## 11. What 0.2 changed, and what each change saved

The corpus is the eight examples, the two interactive examples, and the 18
pages Sonnet 5 wrote in Eval 1 round 5 and Eval 2 round 3: 28 pages, 566
lines. `eval/smaller/upgrade.mjs` rewrites each 0.1 page one change at a time,
and the counts are cumulative. Every change marked *same page* was checked by
rendering the 0.1 page and the rewritten page and comparing pixels: all 28
were identical. The defaults change the page on purpose (§5½), and every
changed page was looked at side by side.

| change | Claude tokens | o200k tokens | page |
|---|---|---|---|
| 0.1 | 9,206 | 6,077 | |
| utilities separated by spaces, not dots | 8,421 (−8.5%) | 5,770 (−5.1%) | same page |
| `rowN`, `stackN` | 8,289 | 5,671 | same page |
| `#` headings | 8,266 | 5,647 | same page |
| a line may start with a utility; presets bring their tag | 8,115 | 5,514 | same page |
| `@url` lines are links | 8,093 | 5,492 | same page |
| defaults: no stray margins, sized headings, buttons, fields, tables, lists | 7,869 | 5,327 | looks finished |
| a field's text carries its label | 7,696 | 5,210 | looks finished |
| `between` makes a row | 7,666 | 5,180 | same page |
| `avatar` | 7,603 | 5,119 | looks finished |
| `hint` | 7,537 | 5,086 | same page |
| a line of only text is a `p` | 7,522 (−18.3%) | 5,071 (−16.6%) | same page |

The page's own words (text and scripts) are about a third of 0.1's tokens and
do not shrink, so on the markup alone 0.2 is 24% smaller (o200k).

## 12. What 0.3 fixed

Eight app-sized pages (`examples/apps/`) were written by hand, rendered at
four widths from 390 to 1280px, and clicked through headlessly (35 steps, all
passing). Writing them turned up seven faults. Each is fixed and has a test.
Across the 126 pages in `examples/` and `eval/out/`, the markup of 117 is
exactly what 0.2 made. The other nine used `center` with no layout, which now
centres as their authors meant, or wrote HTML inside their text, which now
stays HTML. Pages that use `ghost` or `chip` also get the new CSS for them.

| fault in 0.2 | what happened | 0.3 |
|---|---|---|
| an unknown utility-shaped word started the text, silently | `round-2xl`, `py0.5`, `border-white`, `bg-stone1` and `-space-x-2` each turned the rest of their line into text | the missing words exist (§5), and any other utility-shaped word is kept as a class and reported (§3) |
| style words on a definition's use became its first argument | `Key bg-gray2 C` gave a calculator key `data-k="bg-gray2 C"`, so the key did nothing | style words before the arguments style the use (§6) |
| `pre` passed its content through as markup | a code sample's `<h1>` drew a real heading | `pre` and `textarea` content is text |
| `center` needed a layout beside it | `min-h-screen center` left a calculator in the top corner | `center` alone makes a flex box |
| text with a mark under a flex box split apart | a sentence with inline code under `stack6` became three items | the run is wrapped in one `span` |
| a list kept its indent when only its items had a layout | an inbox's message list kept 40px of padding | such a list loses bullets and indent |
| smaller | `## #id Title` put "#id" in the text; an element a script fills warned that it had no text | the heading takes the id; an element with an id may be empty |
| no component in a table row's shorthand | a status chip in `- a \| b \| c` was printed as text | a cell that starts with `chip` (or another component word) holds it |
| no way to style a radio drawn as a chip | a size picker needed a raw `input:checked + span` rule | `peer-checked:` and `has-checked:` |
| `\|` lines could not make paragraphs | an email's paragraphs ran together | a blank line between `\|` lines starts a new paragraph |

Racing the two formats with a model in the loop (`demo/race`, 15 races on
Claude Opus 5.5 and Sonnet 5.5) and judging the finished pages blind turned
up six more. The judge preferred the Tailwind page 14 times in 15 and called
five MiniHTML pages broken; the same answers, compiled again with these fixes,
were broken twice and as complete as Tailwind's.

| fault | what happened | 0.3 |
|---|---|---|
| HTML written inside text was printed as text | a status cell showed `<span class="chip">Paid</span>` literally | inline HTML stays HTML, and its classes get CSS |
| `ghost` buttons and chips used dark text on every page | on a dark music player the controls disappeared | `ghost` takes the text colour around it; `chip` is tinted by it |
| button labels wrapped | "Export report" broke over two lines | buttons keep their label on one line |
| a list kept its bullets when only its items' contents were styled | an inbox showed a bullet beside every message | such a list is a UI list, with no bullets or indent |
| a definition written after its uses did not apply | a kanban's `=Card` at the bottom left its cards as plain text | top-level definitions reach the lines above them |
| no icons | pages used glyphs and emoji for controls | `icon name` and `:name:` (§5¾) |
