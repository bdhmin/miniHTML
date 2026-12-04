# How 0.2 was measured

`SPEC.md` §9 and §11 come from here. Run from this folder:

    sh prep.sh                                  # instrumented compilers + the 28-page corpus
    node measure.mjs -,S,SR,SRH,SRHL,SRHLA,SRHLAD,SRHLADB,SRHLADBY,SRHLADBYV,SRHLADBYVU,SRHLADBYVUN --render
    uv run --with tiktoken python count.py -,S,SR,SRH,SRHL,SRHLA,SRHLAD,SRHLADB,SRHLADBY,SRHLADBYV,SRHLADBYVU,SRHLADBYVUN
    node ccount.mjs corpus var/S var/SRHLADBYVUN   # Claude's counts (a minute per set)

`upgrade.mjs` rewrites a 0.1 page into 0.2 one change at a time. Each letter
is one change, and the sets are cumulative:

| letter | change |
|---|---|
| S | utilities separated by spaces, not dots |
| R | `row gap3` → `row3`, `col gap3` → `stack3` |
| H | `h1`…`h6` → `#`…`######` |
| L | a line may start with a utility; `primary`, `ghost`, `chip` bring their tag |
| A | `a@url` → `@url` |
| D | drop what the defaults now give (`m0`, `list-none`, `field`, `btn`, heading sizes, table rules) |
| B | a label holding a field → `input … Label \| placeholder` |
| Y | `row between` → `between` |
| V | a circle of initials → `avatar` |
| U | `sm muted` → `hint` |
| N | `p` dropped from a line of only text |

`measure.mjs` compiles each 0.1 page with 0.1 and each rewrite with 0.2,
renders both in Chromium, and counts differing pixels. Every set without D is
pixel-identical on all 28 pages. Sets with D change the page on purpose.

`ccount.mjs` gets Claude's counts from `claude -p`: each page is sent once to
Haiku, and its reported input tokens, less those of a one-character message,
are the page's tokens. `cspell.mjs` does the same for single lines repeated
twenty times. `split.mjs` separates the page's own words and scripts from
the markup.

The results as measured on 2026-12-03 are `tokens.json` (o200k),
`claude-tokens.json` and `claude-spell.json`.
