"""Real token counts for every example, in o200k_base (GPT-4o's tokenizer)
and, with --claude, in Claude's.

For each examples/*.mh it compiles three spellings of the same page and
counts all four:

  mini      the MiniHTML source
  tailwind  HTML + Tailwind classes — what a model writes today
  css       HTML + the one generated <style> — no framework at all
  inline    HTML + style="" attributes

Claude's tokenizer has no public library, but every `claude -p` call reports
how many input tokens it read. --claude sends each text once to the cheapest
model (it answers "OK") and takes that count, less the count for a one-
character message. That costs a few cents and a minute or two. Claude spends
about half again as many tokens as o200k on this markup.

Then it checks the playground's estimator against the o200k counts, and
writes bench.json. Run:  uv run --with tiktoken python bench/bench.py [--claude] [--set apps]
"""
import json, pathlib, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import tiktoken

here = pathlib.Path(__file__).parent        # bench/
root = here.parent
enc = tiktoken.get_encoding("o200k_base")
tok = lambda s: len(enc.encode(s))
KINDS = ("mini", "tailwind", "css", "inline")

def compile_all(path):
    js = f"""
    await import('./scripts/minihtml.js');
    const M = globalThis.MiniHTML;
    const src = (await import('node:fs')).readFileSync({json.dumps(str(path))}, 'utf8');
    const out = {{ mini: src }};
    for (const mode of ['tailwind', 'css', 'inline']) out[mode] = M.compile(src, {{ mode }}).html;
    out.est = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, M.countTokens(v)]));
    console.log(JSON.stringify(out));
    """
    r = subprocess.run(["node", "--input-type=module", "-e", js], cwd=root, capture_output=True, text=True, check=True)
    return json.loads(r.stdout)

def claude_in(text):
    r = subprocess.run(["claude", "-p", text, "--model", "haiku", "--effort", "low", "--tools", "", "--system-prompt", "Reply with OK.",
                        "--no-session-persistence", "--output-format", "json", "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}',
                        "--disable-slash-commands"], cwd="/tmp", capture_output=True, text=True, check=True)
    u = json.loads(r.stdout)["usage"]
    return u["input_tokens"] + u["cache_read_input_tokens"] + u["cache_creation_input_tokens"]

use_claude = "--claude" in sys.argv
# --set apps measures examples/apps (the app-sized pages) into bench-apps.json
SET = sys.argv[sys.argv.index("--set") + 1] if "--set" in sys.argv else None
src_dir = root / "examples" / SET if SET else root / "examples"
out_file = here / (f"bench-{SET}.json" if SET else "bench.json")
rows, errs, outs = [], [], []
for f in sorted(src_dir.glob("*.mh")):
    o = compile_all(f)
    row = {"example": f.stem, **{k: tok(o[k]) for k in KINDS}, "est": o["est"]}
    for k in KINDS:
        errs.append(abs(o["est"][k] - row[k]) / row[k])
    rows.append(row)
    outs.append(o)

if use_claude:
    base = claude_in("x") - 1
    texts = [(i, k, o[k]) for i, o in enumerate(outs) for k in KINDS]
    with ThreadPoolExecutor(4) as ex:
        counts = list(ex.map(lambda t: claude_in(t[2]) - base, texts))
    for (i, k, _), n in zip(texts, counts):
        rows[i].setdefault("claude", {})[k] = n
else:
    # keep Claude counts from an earlier --claude run while the examples are unchanged
    try:
        old = json.load(open(out_file))
        if [r.get("mini") for r in old["rows"]] == [r["mini"] for r in rows]:
            for r, o in zip(rows, old["rows"]):
                if "claude" in o: r["claude"] = o["claude"]
    except Exception:
        pass

tot = {k: sum(r[k] for r in rows) for k in KINDS}
print(f"{'example':<14}{'mini':>6}{'tailwind':>10}{'css':>7}{'inline':>8}   saved vs tailwind")
for r in rows + [{"example": "TOTAL", **tot}]:
    print(f"{r['example']:<14}{r['mini']:>6}{r['tailwind']:>10}{r['css']:>7}{r['inline']:>8}   {1 - r['mini'] / r['tailwind']:.0%}")
out = {"tokenizer": "o200k_base", "rows": rows, "total": tot}
if all("claude" in r for r in rows):
    ctot = {k: sum(r["claude"][k] for r in rows) for k in KINDS}
    print(f"\nClaude (input counts): mini {ctot['mini']}  tailwind {ctot['tailwind']}  css {ctot['css']}  inline {ctot['inline']}   saved vs tailwind {1 - ctot['mini'] / ctot['tailwind']:.0%}")
    out["claude_total"] = ctot
mape = sum(errs) / len(errs)
print(f"\nestimator mean abs error vs o200k: {mape:.1%} (max {max(errs):.1%})")
out["estimator_mape"] = mape
json.dump(out, open(out_file, "w"), indent=1)
