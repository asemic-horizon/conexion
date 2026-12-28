# pip install scikit-learn; rewrites bins_oracle.json from KBinsDiscretizer
import json, os, warnings
import numpy as np
from sklearn.preprocessing import KBinsDiscretizer
warnings.filterwarnings('ignore'); r = np.random.default_rng(3); out = []
draw = [lambda n: r.normal(size=n), lambda n: r.lognormal(0, 1.4, n), lambda n: r.integers(0, 12, n).astype(float), lambda n: np.where(r.random(n) < .5, 0, r.exponential(5, n)),
        lambda n: np.concatenate([r.normal(m, .4, n // 3 + 1) for m in (-9, 0, 4)])[:n], lambda n: 1e6 + r.random(n)]
for t in range(150):
    n = int(r.integers(3, 90)); x = draw[t % 6](n); k = int(r.integers(2, 9)); d = {'x': x.tolist(), 'k': k}
    if len(set(x)) < 2: continue
    for s in ('uniform', 'quantile', 'kmeans'):
        if s == 'kmeans' and len(set(x)) < k: continue
        m = KBinsDiscretizer(k, encode='ordinal', strategy=s).fit(x[:, None]); d[s] = {'edges': m.bin_edges_[0].tolist(), 'code': m.transform(x[:, None])[:, 0].astype(int).tolist()}
    out.append(d)
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bins_oracle.json'), 'w')); print(len(out))
