# MiniHTML

MiniHTML lets a language model write a web page in about a quarter of the
tokens, so the page arrives about twice as soon. In 15 races on Claude Opus
5.5 and Sonnet 5.5 the median page was 2.3× sooner. A page is one line per
element, nothing closes, and style is written as short words the tokenizer
reads cheaply (`row3`, `muted`, `card`). A small compiler turns it into plain
HTML and CSS, or HTML with Tailwind classes.

![A race between the two formats: same prompt, same model, real time](assets/race-music.png)

*Same prompt, same model (Claude Opus 5.5), real time. The left side writes
HTML + Tailwind and finishes in 42.8 s. The right side writes MiniHTML and
finishes in 13.7 s. [Watch the race](assets/race-music.mp4).*

Try it in your browser: [the playground](https://bdhmin.github.io/miniHTML/playground/).

## The same card, both ways

![The same sign-in card in HTML + Tailwind (553 tokens) and MiniHTML (154 tokens)](assets/same-card.png)

```
form@/login[method=post] card stack4 maxw384px mx-auto mt16
  # Welcome back
  hint Sign in to continue to **Acme**.
  input:email[name=email required] Email | you@example.com
  input:password[name=password required] Password |
  between sm
    input:checkbox[name=remember] Remember me
    @/forgot Forgot password?
  button:submit primary full Sign in
  hint text-center No account? [Create one](/signup)
```

That is 154 tokens in Claude's tokenizer. The same card as HTML + Tailwind is
553.

## Install

In Claude Code:

```text
/plugin marketplace add bdhmin/minihtml
/plugin install minihtml@minihtml
```

In Codex, Gemini CLI and the other agents the Skills CLI supports:

```bash
npx skills add bdhmin/minihtml --global --agent '*'
```

In Claude.ai or Claude Desktop, download
[minihtml.zip](https://github.com/bdhmin/miniHTML/releases/latest/download/minihtml.zip)
(the skill, the spec and the compiler, 52 KB) and upload it under Skills in
Settings. Code execution has to be on, because the skill runs the compiler.

Once it is installed, ask for a page as usual. The agent writes MiniHTML,
compiles it with the bundled compiler, reads the compiler's warnings, and
hands you the HTML file.

The compiler also works on its own. It needs Node 18 and nothing else:

```bash
npx github:bdhmin/minihtml page.mh -o page.html            # HTML + one <style>
npx github:bdhmin/minihtml page.mh --tailwind              # HTML with Tailwind classes
```

## Why it is faster

A model writes its answer one token at a time, about 100 to 140 tokens a
second for Claude Opus 5.5 here, and the page is done only when the last
token is. Most of a Tailwind page's tokens are closing tags and long class
lists. MiniHTML spends none on closing tags, because indentation closes
elements. Its style words are chosen by measuring how the tokenizer splits
them: ` muted` after a space is one token, `.muted` after a dot is two, and
`text-gray-500` is four. Plain elements also look finished by default (a
button looks like a button, a table has ruled cells), so the model writes no
classes for them at all.

Fewer output tokens also cost less, since output tokens are the expensive
ones. The skill itself is about 4,000 input tokens, read once per
conversation and cached after that.

## Measured

`demo/race` gives the same prompt to the same model twice at once. One side
is asked for HTML + Tailwind, the other for MiniHTML, with the skill as its
system prompt. Both get the same instruction about quality, no tools and no
extended thinking. The race page draws both pages as they stream in, and
every saved race replays at its recorded speed.

| page | model | HTML + Tailwind | MiniHTML | fewer tokens | sooner |
|---|---|---|---|---|---|
| dashboard | opus 5.5 | 3,332 tokens, 28.0 s | 1,770 tokens, 19.4 s | 1.9× | 1.4× |
| dashboard | opus 5.5 | 4,476 tokens, 35.3 s | 1,507 tokens, 15.6 s | 3.0× | 2.3× |
| dashboard | sonnet 5.5 | 8,623 tokens, 56.1 s | 2,333 tokens, 17.5 s | 3.7× | 3.2× |
| inbox | opus 5.5 | 4,037 tokens, 34.6 s | 2,037 tokens, 20.8 s | 2.0× | 1.7× |
| inbox | opus 5.5 | 3,306 tokens, 28.9 s | 1,616 tokens, 18.8 s | 2.0× | 1.5× |
| inbox | sonnet 5.5 | 7,357 tokens, 46.8 s | 1,809 tokens, 16.3 s | 4.1× | 2.9× |
| kanban | opus 5.5 | 3,111 tokens, 25.8 s | 840 tokens, 12.0 s | 3.7× | 2.1× |
| kanban | opus 5.5 | 2,879 tokens, 23.1 s | 918 tokens, 12.0 s | 3.1× | 1.9× |
| kanban | sonnet 5.5 | 4,422 tokens, 25.3 s | 2,478 tokens, 19.7 s | 1.8× | 1.3× |
| landing | opus 5.5 | 4,429 tokens, 33.7 s | 1,178 tokens, 14.2 s | 3.8× | 2.4× |
| landing | opus 5.5 | 3,575 tokens, 28.3 s | 1,182 tokens, 14.0 s | 3.0× | 2.0× |
| landing | sonnet 5.5 | 7,500 tokens, 42.6 s | 1,253 tokens, 11.7 s | 6.0× | 3.7× |
| music | opus 5.5 | 5,199 tokens, 42.8 s | 958 tokens, 13.7 s | 5.4× | 3.1× |
| music | opus 5.5 | 4,262 tokens, 35.2 s | 1,032 tokens, 13.5 s | 4.1× | 2.6× |
| music | sonnet 5.5 | 6,229 tokens, 39.8 s | 1,234 tokens, 12.7 s | 5.0× | 3.1× |

Median over 15 races: 3.7× fewer output tokens, finished 2.3× sooner.

Both sides wait about three seconds for their first token, so the writing
itself is faster than the totals show. Both sides are also told to start
writing at once. Without that line, Sonnet 5.5 sometimes spent about 1,000
thinking tokens before writing MiniHTML, which moved its first word from 2.5
seconds to 12.5.

A separate model (Claude Opus 5.5) then judged each pair of finished pages
blind, as A and B in a shuffled order (`demo/judge.mjs`). It preferred the
Tailwind page 12 times, the MiniHTML page twice, and called one a tie. It
scored completeness 4.5 for MiniHTML against 4.9, and quality 3.8 against
4.5. It called two MiniHTML pages broken (a bar chart whose bars had no
height, and a cramped add-card form) and no Tailwind page. Its reasons for
preferring Tailwind were mostly polish: full names beside avatars, a colour
for each tag, a product mockup in a hero.

Without a model in the loop, pages written by hand (`examples/`, counted by
`bench/bench.py --claude`) are 78% fewer tokens than HTML + Tailwind in
Claude's tokenizer for eight components. For eight app-sized pages (an inbox,
a kanban board, a dashboard, a chat, a docs page, a product page, a calendar
and a calculator) they are 80% fewer.

## What the model writes

```
// a definition: written once, used on every row
=Track
  li row3 p2 round hover:bg-white/10
    size44px round {background: $4}
    grow
      semibold $1
      hint $2
    span xs muted $3

flex h-screen bg-gray9 white
  // hidden on phones, a column from md: up, as in Tailwind
  aside hidden md:stack6 w260px p6 br
    # xl Lumen
  main grow stack6 p8
    ## Up next
    ul stack1
      Track Glass Harbor | Marlowe Vance | 4:12 | #38bdf8
      Track Midnight Arcade | Kessa Moon | 3:27 | #f59e0b
    // a behaviour word opens the dialog; :plus: is an icon inside the text
    primary [opens=#add] :plus: Add a song
dialog#add round-lg p6
  input[name=title] Song | Title
```

Each line is a tag (or nothing, when the parent implies it), then style
words separated by spaces, then the text. Spacing and colours use Tailwind's
scales without the hyphen (`p4`, `gap3`, `bg-blue1`). Headings, links and
inline marks are Markdown's (`#`, `@/url`, `**bold**`). `icon play` and
`:play:` draw one of 72 SVG icons in two tokens. Eight behaviour words
(`toggles`, `opens`, `closes`, `removes`, `tabs`, `filters`, `counts`, `adds`)
cover most of what pages do, and anything else is an ordinary `script`.
[SKILL.md](SKILL.md) is what the model reads, and [SPEC.md](SPEC.md) has the
whole grammar, the vocabulary and the measurements behind each rule.

## Limits

MiniHTML pages come out faster and are nearly as complete, but a blind judge
still finds them plainer than the Tailwind pages the same model writes (see
Measured). Some of the difference is detail the model leaves out when it
writes tersely. The skill asks it to spend some of the saved tokens on icons,
coloured tags and a selected state. Each round of races so far has
turned up compiler faults, and fixing them raised the judge's quality score
from 3.3 to 3.8; `SPEC.md` §12 lists them. The compiler reports anything it
had to guess, and the skill tells the agent to read those warnings and fix
them.

Input tokens are cheaper than output tokens, and a cached read of the skill
costs a tenth of a fresh one, so the skill pays for itself within the first
page.

## Files

| path | what it is |
|---|---|
| `SKILL.md` | the skill an agent reads |
| `scripts/minihtml.js` | the compiler: one file, no dependencies, runs in Node and the browser |
| `scripts/mh.mjs` | the command line: `mh page.mh -o page.html` |
| `SPEC.md` | the grammar, vocabulary, defaults and measurements |
| `examples/` | eight components and eight app-sized pages |
| `playground/` | edit MiniHTML in the browser and see the page and the token counts |
| `demo/race/` | the race page and the code that runs a race |
| `demo/runs/` | every saved race, and the blind judge's verdicts |
| `bench/` | exact token counts for the examples |
| `eval/` | the earlier model evaluations and their answers |
| `test/` | the compiler's tests |

## Running it yourself

Clone the repository first. Nothing needs installing for the tests, the
playground or a replayed race.

```bash
git clone https://github.com/bdhmin/miniHTML.git && cd miniHTML
npm test                                     # 55 tests, Node 18.17 or newer
python3 -m http.server 8000                  # then open localhost:8000/playground/
```

The race page replays any saved race in `demo/runs/` at its recorded speed:

```bash
node demo/race/server.mjs
# open localhost:4747/?replay=music-opus-2026-12-04T17-55-50-712Z.json
```

A live race (`localhost:4747/?prompt=music&model=opus`, or `sonnet`) runs
both sides through [Claude Code](https://claude.com/claude-code), so the
`claude` command has to be installed and signed in, and each race uses your
Claude account. The five prompts (`dashboard`, `inbox`, `kanban`, `landing`,
`music`) are in `demo/race/prompts.json`. Each race is saved to `demo/runs/`.
Claude Code can pass your name and email to the model, so set
`RACE_SCRUB="Your Name=Sam Lee;you@mail.com=sam@example.com"` to replace them
in a saved race before you share it.

The other scripts need a little more:

| command | what it does | needs |
|---|---|---|
| `uv run --with tiktoken python bench/bench.py` | counts every example's tokens and writes `bench/bench.json` | Python, tiktoken |
| the same with `--claude` | adds exact counts in Claude's tokenizer | Claude Code, a few cents |
| `node demo/judge.mjs` | screenshots each saved race and has Claude judge the pairs blind | Claude Code, Playwright |
| `node demo/summary.mjs` | prints the results table above from `demo/runs/` | nothing |
| `node demo/record.mjs <run>` | records a replay as an MP4, with the race server running | Playwright, ffmpeg |

## License

MIT
