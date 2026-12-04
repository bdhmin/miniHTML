#!/bin/sh
# Build the two instrumented compilers (0.1 and 0.2, with their parsers
# exposed) and gather the corpus: the 0.1 examples and the pages Sonnet wrote
# in Eval 1 round 5 and Eval 2 round 3. Run from anywhere.
cd "$(dirname "$0")"
sed 's#^globalThis.MiniHTML = MiniHTML;#globalThis.MiniHTML = MiniHTML; globalThis.__mh1 = { parseHead, utility, fromTailwind, TAGS, ALIAS, WORDS, implicitTag };#' ../../versions/0.1/minihtml.js > v1x.js
sed 's#^globalThis.MiniHTML = MiniHTML;#globalThis.MiniHTML2 = MiniHTML; globalThis.__mh2 = { isUtilWord, utility, TAGS, parseHead, takeWords };#' ../../minihtml.js > v2x.js
mkdir -p corpus
for f in ../../versions/0.1/examples/*.mh; do cp "$f" corpus/ex-$(basename "$f"); done
for f in ../../versions/0.1/examples/interactive/*.mh; do cp "$f" corpus/exi-$(basename "$f"); done
for f in ../out/sonnet-r5/*.mh.mh; do cp "$f" corpus/s5-$(basename "$f" .mh.mh).mh; done
for f in ../out/interactive-r3/*.mh.mh; do cp "$f" corpus/i3-$(basename "$f" .mh.mh).mh; done
echo "corpus: $(ls corpus | wc -l) pages"
