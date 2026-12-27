"""Browser smoke test. pip install playwright && playwright install chromium; node build.mjs; python test/ui_test.py
CHROME=/path/to/chrome uses an installed browser instead."""
import os, pathlib, re, tempfile
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
FIX, OUT = ROOT / 'test/fixtures', pathlib.Path(tempfile.mkdtemp())

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME'), args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 1280, 'height': 800}, accept_downloads=True).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    st = lambda: pg.inner_text('#status').replace('\n', ' | ')
    def settle(ms=1300): pg.wait_for_timeout(ms)
    def opn(f): pg.click('#open'); pg.set_input_files('#ofi', str(f)); settle(2500)

    # homepage: lattice drawn, node selection reaches the table, link opens the workbench on the same context
    pg.goto((ROOT / 'dist/index.html').as_uri()); settle()
    assert pg.locator('#lat .n').count() == 15 and 'Ganter & Wille 1999' in pg.inner_text('#read')
    before = pg.locator('#ct td.e.m').count(); pg.locator('#lat .n').nth(6).click(); assert pg.locator('#ct td.e.m').count() != before
    pg.click('text=Open this diagram in it'); settle(2000); assert '8 objects | 11 attributes' in st() and '15 concepts' in st()

    # New: blank at once, names typed in place, one undo brings the old context back
    pg.click('#new'); settle(300); assert '0 objects | 0 attributes' in st() and pg.evaluate('document.activeElement.id') == 'am'
    for n in ['a1', 'a2; a3', '']: pg.keyboard.type(n); pg.keyboard.press('Enter')
    assert pg.evaluate('document.activeElement.id') == 'ag'; pg.keyboard.type('o1'); pg.keyboard.press('Enter'); pg.keyboard.type('half-ty'); settle(); pg.keyboard.type('ped'); assert pg.input_value('#ag') == 'half-typed'
    pg.keyboard.press('Enter'); pg.keyboard.press('Enter'); pg.keyboard.type('x.xx'); settle(); assert '2 objects | 3 attributes | 50% filled' in st(), st()
    pg.click('#new'); pg.click('#undo'); settle(); assert '2 objects | 3 attributes' in st()
    fresh = b.new_page(); fresh.goto((ROOT / 'dist/app/index.html').as_uri()); fresh.wait_for_timeout(900); assert '0 objects' in fresh.inner_text('#status'); fresh.click('#msg >> text=Bodies of water'); fresh.wait_for_timeout(1200); assert '28 concepts' in fresh.inner_text('#status'); fresh.close()

    # editing, keyboard entry, undo, renaming, transforms
    pg.click('#open'); pg.click('[data-x="0"]'); settle(); s0 = st(); assert '19 concepts' in s0
    cell = lambda g, m: pg.locator(f'#grid td[data-g="{g}"][data-m="{m}"]')
    cell(0, 2).click(); settle(); assert '21 concepts' in st()
    pg.keyboard.press('.'); settle(); assert st() == s0
    pg.locator('#grid th[data-g="0"]').click(); pg.fill('#mval', 'leech'); pg.keyboard.press('Enter'); settle(); assert 'leech' in pg.text_content('#dia')
    pg.click('#xform'); pg.click('#menu >> text=Reduce context'); settle(); assert '19 concepts' in st(); pg.click('#undo'); settle()

    # hide empty extremes: this example's top carries an attribute and stays, its bottom is empty and goes
    edges = lambda: pg.locator('#dia > g:first-child line').count()
    n0, e0 = pg.locator('.nd').count(), edges(); pg.click('#optb'); pg.check('#o-trim'); settle(300)
    assert pg.locator('.nd').count() == n0 - 1 and edges() < e0 and pg.locator('.nd[data-i="18"]').count() == 0 and '1 empty hidden' in st()
    m = pg.locator('.nd[data-i="17"]').bounding_box(); pg.click('#optb'); mx, my = m['x'] + m['width'] / 2, m['y'] + m['height'] / 2
    pg.mouse.move(mx, my); pg.mouse.down(); pg.mouse.move(mx, my + 150, steps=6); pg.mouse.up(); settle(300); assert pg.locator('.nd[data-i="17"]').bounding_box()['y'] - m['y'] > 140  # no invisible wall
    pg.click('#save'); pg.click('[data-f=tex]'); assert 'c18' not in pg.input_value('#et'); pg.click('[data-f=cex]'); assert pg.input_value('#et').count('<LineDiagramFigure') == 19; pg.click('#dx')
    pg.click('#optb'); pg.uncheck('#o-trim'); settle(300); assert pg.locator('.nd').count() == n0
    y = pg.evaluate("[17,18].map(i => +document.querySelector(`.nd[data-i='${i}']`).getAttribute('transform').split(/[ )]/)[1])"); assert y[1] > y[0]; pg.click('#optb'); pg.click('#undo'); settle()

    # drag a node, export .cex, reload it: same diagram
    n = pg.locator('.nd').nth(4).bounding_box(); x, y = n['x'] + n['width'] / 2, n['y'] + n['height'] / 2
    pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x + 30, y + 20, steps=6); pg.mouse.up(); settle(400); assert 'hand-placed' in st(); s1 = st()
    pg.click('#save')
    for f in ['cex', 'cxt', 'csv', 'oal', 'json', 'svg', 'tex', 'txt', 'png']:
        pg.click(f'[data-f={f}]')
        with pg.expect_download() as d: pg.click('#es')
        d.value.save_as(OUT / f'out.{f}'); assert (OUT / f'out.{f}').stat().st_size > 50
    pg.click('#dx'); opn(OUT / 'out.cex'); assert st() == s1

    # too many concepts: iceberg offered
    opn(FIX / 'segments.cxt'); assert '11,878' in pg.inner_text('#msg'); pg.click('#msg button'); settle(2500); assert '115 concepts' in st()

    # many-valued table with decimal commas
    pg.click('#open'); pg.fill('#ot', 'UF;PIB;regiao\nSP;62,1;SE\nBA;24,8;NE\nRS;50,7;S\nAM;28,0;N'); pg.click('#og'); pg.click('#sg'); settle(); assert '4 objects | 4 attributes' not in st() and '4 objects' in st()

    # exploration with divisibility on 1..30 as the expert
    pg.click('#open'); pg.fill('#ot', 'B\n\n0\n4\n\ndiv2\ndiv3\ndiv4\ndiv6\n'); pg.click('#og'); settle(); pg.click('[data-t=exp]'); pg.click('#xb')
    T = {'div2': 2, 'div3': 3, 'div4': 4, 'div6': 6}
    for _ in range(40):
        if not pg.locator('#xy').count(): break
        t = pg.inner_text('#exp h2'); P, Q = t.split('also have') if 'also' in t else ('', t); P, Q = re.findall(r'div\d', P), re.findall(r'div\d', Q)
        ce = next((k for k in range(1, 31) if all(k % T[a] == 0 for a in P) and not all(k % T[a] == 0 for a in Q)), None)
        if ce is None: pg.click('#xy')
        else:
            pg.click('#xn'); pg.fill('#cen', str(ce))
            for a in T:
                q = pg.locator(f'.chips button:text-is("{a}")')
                if (q.get_attribute('aria-pressed') == 'true') != (ce % T[a] == 0): q.click()
            pg.click('#xa')
        settle(150)
    assert 'complete' in pg.inner_text('#exp h2') and pg.locator('#exp li').count() == 3
    assert not errs, errs
    for path in ['dist/index.html', 'dist/app/index.html']:
        ph = b.new_context(viewport={'width': 360, 'height': 740}, is_mobile=True, has_touch=True).new_page(); ph.goto((ROOT / path).as_uri()); ph.wait_for_timeout(1200); assert ph.evaluate('document.documentElement.scrollWidth') <= 360, path
    b.close(); print('ui ok')
