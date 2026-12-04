# Eval 2: behaviour words and helpers

2026-09-22. Same setup as Eval 1 (Sonnet 5, `--effort low`, fresh sessions, no
tools), on eight interactive requests (`briefs-interactive.json`). The Tailwind side may
write one `<script>` of plain JavaScript. The MiniHTML side gets
`skill/SKILL.md`, which now teaches the eight behaviour words and the four
helpers.

The judge is not a model this time. `check.mjs` clicks through every page the
way the request describes it: it finds elements by their labels, placeholders and
visible text, never by ids or structure, so any correct page passes. There are
32 steps in all. Six requests fit the words (menu, dialog, tabs, todo, filter,
FAQ). Two need arithmetic, so they need a script (cart total, character counter).

| run | steps passed (mh / tw) | pages fully working (mh / tw) | Claude output tokens (mh / tw) | fewer |
|---|---|---|---|---|
| R1, compiler as first written | 23 / 32 | 4 / 8 | 1,910 / 8,137 | 77% |
| R1 answers, `[hidden]` bug fixed | 29 / 32 | 7 / 8 | 1,910 / 8,137 | 77% |
| R2, skill adds bare `toggles` and the accordion note | 31 / 32 | 7 / 8 | 2,059 / 8,137 | 75% |
| R3, a fresh sample of both sides | 29 / 32 | 7 / 8 | 2,207 / 8,427 | 74% |
| R4, MiniHTML 0.2 (Tailwind answers kept from R3) | 30 / 32 | 7 / 8 | 1,916 / 8,427 | 77% |
| R4 answers, the parser taking an id glued to a utility | 32 / 32 | 8 / 8 | 1,916 / 8,427 | 77% |

The Tailwind side passed 32/32 in every run.

By kind of page (R2–R3): the six word pages cost MiniHTML **79–80% fewer**
tokens, and the two script pages **48–59% fewer**, using the helpers.

## What failed, and why

- **A compiler bug, found only by clicking (R1).** Display utilities (`col`,
  `row`) beat the `hidden` attribute, so menus, tab panels and filtered rows
  never hid. It cost 6 steps on three pages. Tailwind's reset has a `[hidden]`
  rule, and now so does every MiniHTML stylesheet. No screenshot judge would
  have found this, because the starting state looks right.
- **A gap in the words (R1).** There was no accordion. The model reached for
  `.tabs`, whose buttons become tabs and which always shows one panel. Bare
  `toggles` (it toggles the next element) plus one sentence in the skill fixed
  it in R2 and R3.
- **Model slips in the script pages (R2, R3), both on the cart.** In R2 the
  script never ran its `render()` at load, so the total was hard-coded and
  wrong. In R3 the model wrote `span $#cart-total 4`, putting the id in the
  text, so its script found nothing. Neither is a missing feature. The second
  is a MiniHTML syntax slip that the compiler cannot see yet.

## How far to trust it

- Eight requests, two fresh samples. The word pages were perfect in both
  samples once the bug was fixed (6 of 6, twice); the script pages went 1 of 2
  twice.
- The checks test behaviour, not looks. Eval 1 found that MiniHTML pages look
  plainer; that was not re-judged here.
- The token figures include content choices as well as syntax, as in Eval 1.

## R4: MiniHTML 0.2

2026-12-03. The eight briefs again with the 0.2 skill. The one failure as
written was the cart: Sonnet wrote `div bt pt3 semibold#total Total: $7`, an
id glued to a utility word, so the line lost its id and the script that
updates the total found nothing. The parser now reads `semibold#total` as a
utility and an id. With that, every step passes on every page, the first run
where MiniHTML matches the Tailwind side. A first try at that fix also read
`{task}` and `{n}` as Emmet text and broke the todo; braces after the words now
count only when they hold CSS, and a test covers both.
