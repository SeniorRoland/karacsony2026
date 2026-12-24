const $ = (id) => document.getElementById(id);
const t0 = performance.now();

/** Kiírja, hol tart a betöltés (0–100), majd átadja a gépet a böngészőnek, hogy ki is rajzolja. */
export function stage(percent, text) {
  $('loadbar').setAttribute('aria-valuenow', percent);
  $('track').style.setProperty('--p', percent / 100);
  if (text) $('loadtext').textContent = text;
  // háttérben lévő lapon nincs requestAnimationFrame, ezért időzítő is továbbengedi
  return new Promise((done) => { requestAnimationFrame(() => setTimeout(done)); setTimeout(done, 120); });
}

export async function finishLoading() {
  await stage(100, 'Indulhatunk!');
  await new Promise((r) => setTimeout(r, Math.max(350, 1200 - (performance.now() - t0)))); // gyors gépen se csak felvillanjon
  $('menu').classList.remove('off'); $('loading').classList.add('done');
  setTimeout(() => $('loading').remove(), 1000);
}
