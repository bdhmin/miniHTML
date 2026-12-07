---
name: minihtml
description: Write web pages and UI as MiniHTML (one line per element, nothing closes, style words separated by spaces), then compile it to plain HTML and CSS. Use whenever you are about to write an HTML page, a component, a mockup, a dashboard or an interactive prototype and the output is long enough that writing it costs time. The model writes about 80% fewer output tokens than HTML + Tailwind, so the page arrives several times sooner.
---

# Writing MiniHTML

Write the page in MiniHTML, save it as `page.mh`, and compile it with the
compiler in this skill's folder (Node 18 or newer, no install):

    node <this skill's folder>/scripts/mh.mjs page.mh -o page.html   # HTML + one <style>
    node <this skill's folder>/scripts/mh.mjs page.mh --tailwind     # for a Tailwind project

Read the compiler's stderr. An `info` line gives a cheaper spelling you can use
next time, and a `warn` line means something was guessed, so fix it and compile
again. Hand over the HTML file, not the `.mh` source, unless the person asked
for MiniHTML.

## The whole syntax

```
tag:type#id.class[attr=v bool]@url  util util util  text
```

- One line is one element. Indent two spaces to nest. Never write a closing tag.
- After the tag come **utilities, separated by spaces**. The first word that is
  not a utility starts the text: `p muted sm Saved 2 minutes ago`. If the text
  itself starts with a utility word, quote it: `span chip "medium"`.
- A line may **start with a utility**. It is then a `div` (an `li` in a list, a
  `td` in a row), or a `p` if it holds only text: `card stack4`, `hint Due today`.
  `primary`, `ghost` start a button and `chip` a span: `primary Save`.
- `# Title`, `## Title`, `### Title` are h1, h2, h3, as in Markdown.
- `@url` sets `href` (a), `src` (img, iframe…), or `action` (form). A line that
  starts with `@url` is a link: `@/docs Docs`.
- The text after the head is content. On `img` it is `alt`; on a checkbox or
  radio it is its label; on `input`/`textarea` it is the placeholder, and
  `Label | placeholder` gives the field a label too:
  `input:email[name=email required] Email | you@example.com`. `select Timezone`
  is a labelled select.
- `- text` is an implied element with text. In a table, `- a | b | c` is a whole
  row, and a cell may start with a component: `- #2087 | Ada | chip bg-green1 green7 Paid`.
- `| text` is a text-only line. Consecutive `|` lines are one paragraph, and a
  blank line between them starts the next, as in Markdown. `<…>` is raw HTML.
  `// …` is a comment.
- Inline text marks: `**bold**`, `*em*`, `` `code` ``, `[link](/url)`.
- `style`, `script`, `pre` and `textarea` take indented raw content. In `pre`
  it is shown as written, so code samples need no escaping.
- `! Title` as the first line makes it a full page.
- `*4` after the head repeats a line four times, and `$` becomes 1…4.
- Classes that are not utilities glue on with a dot: `div.tabs`, `li.done`.
- A definition is `=Name` plus an indented body using `$1 $2…` and `slot`.
  Define anything you would write twice. Arguments are separated by ` | `,
  never by spaces, and they are plain values, not classes:

  ```
  =Task
    card stack2
      semibold $1
      between
        chip $2
        avatar size32px $3
      slot
  Task Write API docs | Docs | JK
  Task Fix login bug | Bug | AL
    hint Children of a use go where `slot` is.
  Task bg-blue0 Ship it | Release | ME
  ```

  Style words before the arguments style the use's first element, as long
  as each holds a digit or a dash (`bg-blue0`, `span2`, `md:p2`).

## What plain elements already do

Write nothing for these; a utility on the element overrides any of them.

- Headings, paragraphs and lists have no margins. Space things with a gap on
  the parent (`stack4`, `row3`), as in Tailwind.
- `#` is 2xl bold, `##` xl semibold, `###` lg semibold.
- A `button` looks like a button. `primary` and `ghost` are the other two.
- `input`, `select` and `textarea` look like fields and fill their width.
- A `label` around a field stacks its text above it, small and medium.
- A `table` is full width with padded, ruled cells.
- A `ul`/`ol` given a layout (`row`, `stack2`, `cols3`) has no bullets.
- Links are the accent colour; inside `nav`, `header` and `footer` they take
  the colour around them.

## Utilities (classes that become CSS)

Use words, not initials. **Spacing** (padding, margin, gap) is Tailwind's
scale without the hyphen: `p4`, `px6`, `gap2`, `mt8`. **Sizes** (width, height,
size, min/max) always carry a unit: `size32px`, `w240px`, `maxw640px`, `w50%`,
`h100vh`.

- layout: `row3` (a row, children centred vertically, gap 3: toolbars, nav, an
  icon beside text) `stack4` (a column with gap 4) `row` `col` `flex` (children
  stretched: a sidebar beside main, a kanban board) `grid` `wrap` `grow`
  `between` (a row with its ends apart) `center` (centres children on both
  axes, not text; alone it makes a flex box: `min-h-screen center`) `end` `middle` `top` `hidden` `mx-auto` `ml-auto` · `cols3` (a 3-column grid) `span2` `fit60` (columns at least 15rem wide)
- space: `p px py pt pr pb pl m mx my mt mr mb ml gap gapx gapy` + a number (for
  example `p4`, `mt2`, `-mt1`, `px6`, `py0.5`)
- size: `w h size minw minh maxw maxh` + a number and a unit (`size40px`,
  `maxw480px`, `w30%`), `full` (width 100%), `h-screen`, `prose`
- type: `xs sm base lg xl 2xl…6xl`, `medium semibold bold`, `italic`
  `uppercase` `mono` `text-center left right` `tight relaxed` `wide` `truncate` `nowrap`
- colour: `ink muted faint accent danger ok warn white`, `bg-surface bg-sunk
  bg-accent`, and Tailwind's hues with a shade digit (`blue`, `gray5`,
  `bg-blue1`, `border-red4`, `stone5`); a slash adds transparency (`bg-black/50`)
- box: `round round-lg round-xl round-2xl round-none pill circle border bt bb
  border-white shadow shadow-lg clip sticky pointer ease`
- presets: `card` `primary` `ghost` `chip` `avatar` (a round tile of
  initials, 40px; `avatar size32px bg-blue1 JK`) `hint` (small muted text, the
  line under a title) `container`, and `scrim` (the dimmed full-screen layer a
  dialog sits on, centring it). Prefer these to building a component by hand.
- variants chain: `hover:` `focus:` `md:` `lg:` `dark:`, as in `md:cols3`
  and `hover:bg-gray1`. `peer-checked:` styles an element after a checked
  input (a radio drawn as a chip: `span border peer-checked:bg-ink peer-checked:white`),
  `has-checked:` one that holds a checked input, and `group-hover:` one inside a
  hovered `group`.
- anything else goes in `{prop: value}`, which becomes inline style.

A word that is not a utility starts the text. A word shaped like one that the
compiler does not know (`round-3xl`) is kept as a plain class and reported, so
read the compiler's warnings.

## Icons

`icon play` is an SVG icon drawn in the text colour, 1.25em square; a text size
or `size16px` changes it. In text, `:name:` is the same icon:
`primary :plus: New task`, `@/inbox :inbox: Inbox`. An icon-only button needs
a label: `button ghost [aria-label=Close]>icon x`. Use these, never emoji.

play pause stop next prev shuffle repeat volume mute heart star search plus
minus x check chevron-right chevron-left chevron-down chevron-up arrow-right
arrow-left arrow-up arrow-down trending-up trending-down menu more home mail
inbox send archive trash edit bell user users settings calendar clock chart
squares list filter folder file image paperclip download upload link lock eye
info alert message cart label dollar zap refresh logout moon sun globe
bookmark copy phone map music camera

## Finish the page

MiniHTML saves most of the tokens a page costs. Spend some of them on what
makes a page look finished, because a plain page is the usual way a short
format loses:

- an icon beside each nav item and on every icon button
- coloured status tags: `chip bg-green1 green7 Paid`, `chip bg-amber1 amber7 Pending`
- the selected row, tab or nav item marked: `bg-blue0 blue7 semibold`
- real detail: a name beside an avatar, a date beside a total, a count beside a folder
- a secondary action as `btn` (outlined) beside a `primary`; `ghost` is for toolbars and icon buttons
- the featured option set apart: a `ring`, a darker card, a `primary` button

## Behaviour: words first, script second

Eight attributes cover most page behaviour. They compile to plain JavaScript,
so there is nothing to load. Reach for them before writing a script:

| attribute | on | does |
|---|---|---|
| `[toggles=#menu]` / `[toggles]` | anything clickable | shows/hides `#menu` (bare: the next element), sets `aria-expanded` |
| `[opens=#dlg]` | a button | opens a `dialog` (or unhides the target) |
| `[closes]` / `[closes=#dlg]` | a button | closes its own `dialog`, or the target |
| `[removes]` / `[removes=.card]` | a button | removes its `li`/`tr`, or its closest match |
| `.tabs` | a container | first child = the tab buttons, the rest = one panel each |
| `[filters=#list]` | an input | hides children of `#list` that don't contain the text |
| `[counts="#list li"]` | any text | `{n}` in its text becomes the live number of matches |
| `[adds=#list]` | a form | on submit, fills `#list`'s `template` with the fields by name (`{task}`) and appends it |

```
form row2 [adds=#list]
  input grow [name=task required] Add a task
  button:submit primary Add
ul#list stack1
  template
    li between
      input:checkbox {task}
      button ghost [removes] ×
hint [counts="#list input:not(:checked)"] {n} left
```

An accordion is a bare `toggles` per question with a `[hidden]` answer right
after it. `.tabs` is only for tabs: exactly one panel always shows.

Style what the words set with the `selected:` and `expanded:` prefixes
(`button selected:accent`). Start hidden things with `[hidden]`.

For anything else, write a `script` block of ordinary JavaScript. It is copied
through untouched, and four helpers exist if you use them: `$(sel)`, `$$(sel)`
(an array), `on(sel or el, event, fn)` (delegated for selectors, so it covers
rows added later), and `h(html)` (an element from a string). Classes a script
writes into markup (`'<li class="row p2">'`) still get their CSS.

## Easy mistakes

- `hidden` hides the element. A dialog over a dimmed page is `scrim` with the
  `card` inside it. Opacity (`op50`) fades the children too, so never dim a
  parent that way.
- `@` is only for URLs. Other attributes go in brackets: `label[for=email]`.

## Example

```
nav between px6 py3 bb
  @/ bold lg Acme
  ul row6 muted
    @/docs Docs
    @/blog Blog
  primary Sign up
card stack4 maxw384px mx-auto
  # Welcome back
  hint Sign in to continue to **Acme**.
  input:email[name=email required] Email | you@example.com
  button:submit primary full Sign in
```
