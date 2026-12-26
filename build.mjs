// Inlines the sources into self-contained pages: dist/index.html (homepage) and dist/app/index.html (workbench).
// Nothing is minified; there are no dependencies. REPO_URL adds a source link to the homepage.
import { readFileSync as r, writeFileSync as w, mkdirSync } from 'node:fs';
const src = f => r(new URL('src/' + f, import.meta.url), 'utf8'), refs = JSON.parse(src('references.json')), engine = src('engine.js');
const fill = (page, parts) => { for (const [k, v] of Object.entries(parts)) { if (!page.includes(k)) throw Error('marker missing: ' + k); if (v.includes('</script')) throw Error('closing script tag in ' + k); page = page.split(k).join(v); } return page; };
const json = o => JSON.stringify(o).replace(/</g, '\\u003c');
const P = refs.programs.filter(p => !p.open), lit = { name: 'FCA programs and their literature', objects: P.map(p => p.id), attributes: refs.works.map(x => x.short), rows: P.map(p => refs.works.map(x => x.cited.includes(p.id) ? '1' : '0').join('')) };
const examples = [...JSON.parse(src('examples.json')), { ...lit, slug: 'literature' }];
const app = fill(src('app.html'), { '/*ENGINE*/': engine, '/*APP*/': fill(src('app.js'), { '/*EXAMPLES*/[]': json(examples) }) });
const home = fill(src('home.html'), { '/*ENGINE*/': engine, '/*REFS*/{}': json(refs), '<!--SOURCELINK-->': process.env.REPO_URL ? `<a href="${process.env.REPO_URL}">Source</a>` : '' });
const out = f => new URL('dist/' + f, import.meta.url); mkdirSync(out('app/'), { recursive: true });
const site = app.replace(/(<header id="top">)(<svg[\s\S]*?<b>Conexion<\/b>)/, '$1<a href="../index.html" aria-label="Conexion homepage" style="display:flex;gap:6px;align-items:center;color:inherit;text-decoration:none">$2</a>');
if (site === app) throw Error('home link not inserted');
w(out('app/index.html'), site); w(out('index.html'), home); w(out('conexion.html'), app); w(out('.nojekyll'), '');
console.log('built', home.length, site.length);
