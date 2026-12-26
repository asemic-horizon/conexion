// node test/engine.test.js   (CONEXP_NG=/path/to/conexp-ng adds its example files)
const F=require('../src/engine.js'),fs=require('fs'),A=require('assert');const J=JSON.stringify;
let n=0;for(const d of JSON.parse(fs.readFileSync(__dirname+'/oracle.json'))){
 const c=F.fromBits(d.G,d.M,d.rows),l=F.lattice(c,{limit:1e6});
 const mine=l.ext.map((e,i)=>J([F.list(e),F.list(l.int[i]),l.up[i].map(u=>F.list(l.int[u])).map(J).sort()])).sort();
 const ref=d.concepts.map(([e,i,u])=>J([e,i,u.map(J).sort()])).sort(); A.deepEqual(mine,ref,d.name); A.equal(F.countConcepts(c).n,ref.length);
 for(let i=0;i<l.n;i++)for(const u of l.up[i])A(u<i,'linear extension');
 const E=F.edgesOf(l),base=F.stemBase(c);
 if(d.stem)A.deepEqual(base.map(r=>J([r.p[0],r.c[0]])).sort(),d.stem.map(J).sort(),d.name+' stem');
 for(const r of base)A(F.eq(F.close(base,r.p),F.closure(c,r.p)));
 if(d.stab)for(const [i,s] of d.stab){const k=l.int.findIndex(b=>J(F.list(b))===J(i));A(Math.abs(l.stab[k]-s)<1e-9,d.name+' stab')}
 for(const s of [1,2,3]){const ib=F.lattice(c,{limit:1e6,minsup:s});A.equal(ib.n,l.supp.filter(v=>v>=s).length);A.equal(F.edgesOf(ib).length,E.filter(([a,b])=>l.supp[b]>=s).length)}
 // arrows against the definition
 const ar=F.arrows(c);if(d.G<=10)for(let g=0;g<d.G;g++)for(let m=0;m<d.M;m++)if(!F.has(c.rows[g],m)){
  const dn=c.rows.every(h=>!(F.sub(c.rows[g],h)&&!F.eq(c.rows[g],h))||F.has(h,m)),up=c.cols.every(h=>!(F.sub(c.cols[m],h)&&!F.eq(c.cols[m],h))||F.has(h,g));
  A.equal(!!F.has(ar.down[g],m),dn);A.equal(!!F.has(ar.up[m],g),up)}
 // reduction keeps the lattice's size
 const gs=F.groups(c.rows).map(g=>g[0]),ms=F.groups(c.cols).map(g=>g[0]);let r=F.mask(c,gs,ms);const rg=F.reducible(r.rows,r.M),rm=F.reducible(r.cols,r.G);
 r=F.mask(r,[...rg.keys()].filter(i=>!rg[i]),[...rm.keys()].filter(i=>!rm[i]));A.equal(F.countConcepts(r).n,l.n,d.name+' reduce');
 // exploration that always says yes == stem base; with hidden universe terminates at its base
 let L=[],a=F.mk(d.M),st;while(st=F.exploreStep(c,L,a)){L.push({p:st.p,c:st.c});a=st.A}
 A.deepEqual(L.map(r=>F.list(r.p)+'>'+F.list(r.c)),base.map(r=>F.list(r.p)+'>'+F.list(r.c)));
 if(d.G<=10&&d.G>1){const seen=[];let ec=F.context(0,d.M,[]);L=[];a=F.mk(d.M);
  while(st=F.exploreStep(ec,L,a)){const g=c.rows.findIndex(x=>F.sub(st.p,x)&&!F.sub(st.c,x));if(g<0)L.push({p:st.p,c:st.c});else{seen.push(c.rows[g]);ec=F.context(seen.length,d.M,seen)}a=st.A}
  A.deepEqual(L.map(r=>F.list(r.p)+'>'+F.list(r.c)),base.map(r=>F.list(r.p)+'>'+F.list(r.c)),'explore')}
 // layouts: edges always point down, positions distinct
 if(l.n<=70&&n%4==0||n<5)for(const k of['auto','layered','additive','freese','force']){const p=F.layout(l,k,1);A.equal(p.x.length,l.n);for(const[u,v]of E)A(p.y[u]<p.y[v]-1e-9,d.name+k);A(p.x.every(isFinite));}
 // formats
 const D={name:d.name,objects:c.rows.map((_,i)=>'o & <'+i),attributes:c.cols.map((_,i)=>'a;"'+i),rows:d.rows};
 for(const[w,rd]of[['writeCXT','readCXT'],['writeCEX','readCEX'],['writeCSV','readCSV'],['writeJSON','readJSON']]){const b=F[rd](F[w](D));A.deepEqual([b.objects,b.attributes,b.rows],[D.objects,D.attributes,D.rows],w)}
 n++}
console.log(n,'contexts ok');
// file formats: bundled fixtures (from xflr6/concepts, MIT), then conexp-ng's own examples when a checkout is given
const X=__dirname+'/fixtures/',rd=f=>F.read(fs.readFileSync(X+f,'utf8'),f),bits=d=>F.fromBits(d.objects.length,d.attributes.length,d.rows);
A.deepEqual(rd('liveinwater.cxt').rows,rd('liveinwater.csv').rows);
for(const [f,k] of [['liveinwater',19],['gewaesser',28],['digits',48],['lattice',24],['tealady',65],['segments',11878]])A.equal(F.countConcepts(bits(rd(f+'.cxt'))).n,k,f);
if(process.env.CONEXP_NG){const R=process.env.CONEXP_NG+'/examples/',cex=f=>F.read(fs.readFileSync(R+f,'utf8'),f),m=cex('manwomangirlboy.cex'),raw=fs.readFileSync(R+'manwomangirlboy.cex','utf8');
 A.equal(Object.keys(m.pos).length,F.lattice(bits(m)).n);A.equal(F.stemBase(bits(m)).length,(raw.match(/<Implication>/g)||[]).length);
 for(const f of fs.readdirSync(R).filter(f=>/\.(cex|csv|cxt|oal)$/.test(f)))A(cex(f).objects.length,f);console.log('conexp-ng examples ok')}
console.log('formats ok');
