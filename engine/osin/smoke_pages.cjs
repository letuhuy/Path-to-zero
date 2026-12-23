// Run with a locally served Pages build or a live Pages URL.
const { chromium } = require(process.env.OSIN_PLAYWRIGHT_MODULE);
const assert = require('node:assert/strict');
(async () => {
  const base = process.argv[2];
  assert(base.endsWith('/'));
  const browser = await chromium.launch({args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport: {width: 1280, height: 900}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.getByText('37,525 crashes involving injury or death', {exact: false}).waitFor({timeout: 90000});
    await page.locator('canvas.maplibregl-canvas').first().waitFor({state: 'visible'});
    await page.getByText('Loading streets…', {exact: true}).waitFor({state:'hidden',timeout:90000});
    assert.equal(await page.getByText('Street data unavailable', {exact:true}).count(), 0);
    await page.getByRole('checkbox', {name:'Infrastructure problems'}).check();
    await page.getByText('Reported problems · 4 request types', {exact:false}).waitFor({timeout:90000});
    await page.getByRole('button', {name:'Compare areas'}).click();
    await page.getByText('11,165 requests', {exact:false}).waitFor({timeout:90000});
    const manifest = await page.request.get(new URL('osin/v1/manifest.json',base).href);
    assert(manifest.ok());
    const metadata = await manifest.json();
    assert(metadata.feeds);
    assert((await page.request.get(new URL(metadata.streets, new URL('osin/v1/manifest.json',base)).href)).ok());
    assert(await page.getByRole('checkbox',{name:'Fatal and serious injury harm'}).isDisabled());
    await page.getByText('No verified street-level fatal or serious injury counts', {exact:false}).waitFor();
    const nav = page.getByRole('navigation',{name:'Primary observatory views'});
    for (const [tab, label] of [['Obstacles','Obstacle evidence'],['Dynamics','Feedback-loop evidence'],['Institutions','Institutional evidence'],['Solutions','Intervention evidence'],['Simulator','Scenario evidence'],['Progress','Progress evidence'],['Community','Community evidence']]) {
      const button = nav.getByRole('button',{name:tab,exact:true});
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'),'true');
      const notice = page.getByRole('complementary',{name:label});
      await notice.waitFor();
      assert.match(await notice.getByRole('link').getAttribute('href'), /^https:\/\//);
      assert.equal(await page.getByText('7,978',{exact:true}).count(),0);
    }
    const worker = await page.request.get(new URL('maplibre-gl-worker.js',base).href);
    assert(worker.ok());
    assert.match(worker.headers()['content-type'], /javascript/);
    assert.deepEqual(errors, []);
    console.log('Vancouver WebGL map, ICBC casualties, streets, 311 request layer, area analysis, manifest and worker passed');
  } finally {
    await browser.close();
  }
  const fallback = await chromium.launch({args:['--disable-webgl','--disable-webgl2']});
  try {
    const page = await fallback.newPage({viewport:{width:1280,height:900}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base,{waitUntil:'domcontentloaded'});
    await page.getByRole('heading',{name:'Interactive map unavailable'}).waitFor({timeout:30000});
    await page.getByRole('button',{name:'Compare areas'}).click();
    await page.getByText('11,165 requests',{exact:false}).waitFor({timeout:90000});
    await page.getByRole('button',{name:'Path to Zero',exact:true}).click();
    await page.getByText('Interactive map unavailable. This map requires WebGL2',{exact:false}).waitFor({timeout:30000});
    assert.deepEqual(errors, []);
    console.log('WebGL-disabled fallback: navigation and Vancouver 311 area comparison passed');
  } finally {
    await fallback.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
