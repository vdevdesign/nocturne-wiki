
export default async function run(page) {
  await page.goto('http://127.0.0.1:5188/index.html', { waitUntil: 'load', timeout: 60000 });
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(1500);
    const s = await page.evaluate(() => ({
      sb: typeof window.supabase, react: typeof window.React, babel: typeof window.Babel
    }));
    console.log('tick', i, JSON.stringify(s));
  }
  const s = await page.evaluate(() => {
    const sc = [...document.scripts].filter(x => x.src && /supabase|react|babel/.test(x.src));
    return sc.map(x => ({ src: x.src.slice(0, 60), readyState: x.readyState, async: x.async, defer: x.defer }));
  });
  return s;
}
