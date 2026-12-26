# pip install concepts; rewrites oracle.json. Oracle: PyPI concepts for lattices, brute force for stem bases/arrows/stability
import concepts,json,random,os
HERE=os.path.dirname(os.path.abspath(__file__))
random.seed(7); X=HERE+'/fixtures/'
def dump(name,objs,props,bools,base=True):
    G,M=len(objs),len(props); rows=[sum(1<<m for m in range(M) if b[m]) for b in bools]; full=(1<<M)-1
    c=concepts.Context(['o%d'%i for i in range(G)],['p%d'%i for i in range(M)],[tuple(b) for b in bools])
    L=[]
    for k in c.lattice:
        L.append([sorted(int(o[1:]) for o in k.extent),sorted(int(p[1:]) for p in k.intent),
          sorted(sorted(int(p[1:]) for p in u.intent) for u in k.upper_neighbors)])
    d=dict(name=name,G=G,M=M,rows=[''.join('01'[bool(v)] for v in b) for b in bools],concepts=L)
    if base:
        def clo(a):
            r=full
            for x in rows:
                if x&a==a: r&=x
            return r
        P=[]
        for a in sorted(range(1<<M),key=lambda a:bin(a).count('1')):
            if clo(a)!=a and all(not(p&a==p and p!=a) or q&a==q for p,q in P): P.append((a,clo(a)))
        d['stem']=[[a,q&~a] for a,q in P]
    if G<=10:
        from collections import Counter
        n=Counter()
        for s in range(1<<G):
            r=full
            for g in range(G):
                if s>>g&1: r&=rows[g]
            n[r]+=1
        d['stab']=[[k[1],n[sum(1<<m for m in k[1])]/2**len(k[0])] for k in L]
    return d
out=[]
for f in ['liveinwater','gewaesser','digits','lattice','tealady']:
    c=concepts.load_cxt(X+f+'.cxt'); out.append(dump(f,c.objects,c.properties,c.bools,len(c.properties)<=14))
for i in range(120):
    G,M=random.randint(1,10),random.randint(1,9); p=random.random()
    out.append(dump('rnd%d'%i,range(G),range(M),[[random.random()<p for _ in range(M)] for _ in range(G)]))
for i in range(4):
    out.append(dump('wide%d'%i,range(40),range(37),[[random.random()<.25 for _ in range(37)] for _ in range(40)],False))
json.dump(out,open(HERE+'/oracle.json','w'))
