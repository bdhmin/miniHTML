# Eval 1 — does a model write MiniHTML as well as HTML + Tailwind?

2026-09-22. Ten UI requests (`briefs.json`) were each written twice by Claude
Sonnet 5 (`--effort low`, no tools, fresh session): once as HTML + Tailwind,
and once as MiniHTML with `skill/SKILL.md` as the system prompt. Both answers
were rendered headlessly (`render.mjs`; Tailwind from its CDN). A second
Sonnet 5 then judged each pair blind (`judge.mjs`): it saw the request and two
screenshots labelled A and B in shuffled order, and never learned which syntax
made which. Token counts are Claude's own `usage.output_tokens`, with no
thinking tokens in any call.

Between rounds, only the MiniHTML side changed: the compiler and the skill.
The Tailwind answers are the same ones in rounds 1–4 and were re-asked in
round 5, where both sides got the same extra sentence.

| round | what changed | MiniHTML tokens | Tailwind tokens | fewer | completeness (mh / tw) | quality (mh / tw) | broken (mh / tw) | judge preferred |
|---|---|---|---|---|---|---|---|---|
| 1 | the draft skill as written | 4,328 | 15,546 | 72% | 3.8 / 5.0 | 2.9 / 4.8 | 4 / 1 | tw 8, mh 1, tie 1 |
| 2 | 6 fixes (below) | 4,669 | 15,546 | 70% | 4.2 / 4.9 | 3.5 / 4.7 | 2 / 1 | tw 8, mh 2 |
| 3 | scale wording, `scrim`, `/N` alpha | 4,703 | 15,546 | 70% | 3.8 / 4.9 | 3.1 / 4.8 | 5 / 2 | tw 7, mh 1, tie 2 |
| 4 | sizes carry a unit | 3,572 | 15,546 | 77% | 3.9 / 5.0 | 3.2 / 4.9 | 2 / 0 | tw 9, tie 1 |
| 5 | `lined`; both told "production-quality, every detail" | 5,006 | 20,352 | 75% | 4.4 / 4.9 | 3.3 / 4.8 | 4 / 1 | tw 7, mh 1, tie 2 |
| 6 | MiniHTML 0.2 (spaces between utilities, defaults); Tailwind answers kept from round 5 | 4,737 | 20,352 | 77% | 4.1 / 4.8 | 2.7 / 4.3 | 4 / 1 | tw 9, mh 1 |
| 6b | round 6 answers, the parser taking raw CSS after the words | 4,737 | 20,352 | 77% | 4.4 / 4.8 | 3.3 / 4.3 | 1 / 1 | tw 9, mh 1 |

Scores are 1–5, averaged over the ten requests.

## What it says

**The token saving is real in Claude's own tokens.** It is in line with the
69% the o200k benchmark measured on the hand-written examples, though these
are different pages, so the two are not a direct comparison. Across every round, the model spent 70–77% fewer output tokens
writing MiniHTML, and answered 2–2.6× faster (median API time 4.0–6.7 s
per answer against 10.4–14.7 s).

**The quality is not there yet.** The judge preferred the Tailwind page 7–9
times out of 10 in every round. There are two separate causes.

1. **Breakage that the language or skill caused.** Each round's screenshots
   named a cause, and each cause was fixable:
   - **Round 1:** definition arguments separated by spaces, the compiler
     joining wrapped lines without a space, `center` centring every label's
     text, and no `box-sizing`.
   - **Round 2:** size numbers read as pixels, and an overlay recipe in the
     skill that faded the dialog it held.
   - **Round 3:** my own round-2 wording ("`size10` is 40px") made the model
     write pixels everywhere.
   - **Round 4:** broken pages dropped to 2.

   What is left are model slips: an invented image path, a class written as
   text, a mis-indented line, and `[style=a; b]` written without quotes. Most
   of these are what a compile, read the warnings, and fix loop would catch.
2. **Sparseness.** Even when nothing is broken, the MiniHTML page carries less
   detail: fewer helper lines, no hover states, plainer chips, a missing close
   button. Adding the same "production-quality, every detail" sentence to
   *both* sides lifted MiniHTML's completeness from 3.9 to 4.4 and cost
   Tailwind nothing, so part of the gap is register: a terse syntax invites a
   terse UI. Quality barely moved (3.2 → 3.3). The polish Tailwind carries is
   bought with the tokens MiniHTML saves.

## What changed in the language

These came from the screenshots, not from guessing:

- **Wrapped text:** consecutive `| text` lines are one run of prose, so
  `**bold**` can wrap across lines.
- **Base rule:** any generated stylesheet starts with `box-sizing: border-box`.
- **`center`** centres children only; `text-center` centres text. Text
  alignment inherits, so the old `center` centred every label in a dialog.
- **Definition arguments** split on `|` with or without spaces, and a use that
  supplies too few arguments is a warning. It used to be silent.
- **Near-miss warning:** a class that looks like a utility but isn't one
  (`s8`, `border-l4`) is a warning.
- **Doubled prefix:** `bg-bg-blue4` is repaired.
- **Numbers past Tailwind's scale** (`w240`) are read as pixels, with a note.
- **Size numbers** get a note saying which reading was taken. The skill now
  says sizes always carry a unit (`size32px`, `w240px`). This is the one place
  the model contradicts itself: it wrote `size8` meaning Tailwind's 32px and
  `size40` meaning 40px on the same page.
- **New words:**
  - `scrim`: the dimmed layer a dialog sits on.
  - `/N` alpha: `bg-black/50`.
  - `lined`: pads and rules a table's cells.
  - Chips size to their content.
- **Table-row warning:** `- a | b` outside a table is a warning.

## How far to trust it

- Ten requests, one model, one sample each. A 3.2 against 4.9 average is a
  large gap, but the round-to-round swings (broken 2 → 5 → 2 → 4) are
  within noise.
- The judge is the same model family as the author. It was blind to the
  syntax, but it may share the author's taste.
- Tailwind rendered with its preflight reset and MiniHTML without one. That
  favours Tailwind, and fairly so: it is what a real page gets.
- The Tailwind answers include some content the MiniHTML ones chose not to
  write, such as inline SVG stars (the product card's 2,123 tokens are mostly
  five star paths). Some of the saving is therefore "wrote less", not "wrote
  the same thing shorter".

## What to try next

1. **A compile-and-fix loop.** Let the model read the compiler's warnings and
   answer once more. Most remaining breaks were exactly what the warnings name.
2. **A same-content comparison.** Translate each Tailwind answer into MiniHTML
   by hand (or with a decompiler) and count tokens, which isolates the syntax
   saving from the content saving.
3. **Richer presets for the sparseness gap.** A preset is where polish can
   cost one token: hover states on `btn`, focus rings on `field`, and so on.

## Round 6: MiniHTML 0.2

2026-12-03. Same ten briefs, same settings as round 5 (`--polish`), with the
0.2 skill and compiler (`SPEC.md` §11 lists what changed). Only the MiniHTML
side was asked again; the Tailwind answers are round 5's, so the judge saw
the same Tailwind pages and scored them lower this time (quality 4.3 against
4.8), which is the judge's own noise.

- **Tokens.** 4,737 against round 5's 5,006 for MiniHTML 0.1. The pages are
  different samples, so the 5% is not the language's saving; `SPEC.md` §11
  measures that on identical pages (18% in Claude's tokens).
- **As written, four pages broke on one gap.** Sonnet put raw CSS after the
  utility words (`flex gap4 {overflow-x: auto} pb4`), where 0.2 stopped
  reading utilities and showed the rest as text. The product card's `@url`
  came after such a brace, so its image broke too. The parser now takes
  `{css}`, `@url`, `[attrs]` and a quoted `k="v"` anywhere among the words.
  Re-rendered and re-judged (6b), one page stays broken: the article's pull
  quote has `border-l-4`, a near-miss Tailwind class, mid-line. The parser now
  keeps such a word as a plain class when utilities follow it; that fix came
  after the judging.
- **Completeness and quality are where 0.1 left them** (4.4 and 3.3), with
  fewer broken pages. The judge's reasons are now about taste: direction
  arrows, icons, tinted panels, coloured tags.
