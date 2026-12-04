import sys, os, json, tiktoken
enc = tiktoken.get_encoding("o200k_base")
T = lambda s: len(enc.encode(s))
sets = sys.argv[1].split(',')
files = sorted(f for f in os.listdir('corpus') if f.endswith('.mh'))
groups = {'examples': [f for f in files if f.startswith('ex')], 'model-written': [f for f in files if not f.startswith('ex')]}
base = {f: T(open('corpus/' + f).read()) for f in files}
out = {}
print(f"{'set':<10}" + ''.join(f"{g:>22}" for g in list(groups) + ['all']))
for s in sets:
    c = {f: T(open(f'var/{s}/{f}').read()) for f in files}
    out[s] = c
    cells = []
    for g, fs in list(groups.items()) + [('all', files)]:
        a, b = sum(base[f] for f in fs), sum(c[f] for f in fs)
        cells.append(f"{b:>8} ({1 - b / a:+6.1%} )".rjust(22))
    print(f"{s:<10}" + ''.join(cells))
print('0.1 totals:', {g: sum(base[f] for f in fs) for g, fs in list(groups.items()) + [('all', files)]})
json.dump({'base': base, 'sets': out}, open('tokens.json', 'w'), indent=1)
