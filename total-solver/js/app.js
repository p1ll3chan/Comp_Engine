import { h, fill, store } from './ui/dom.js';
import * as P from './ui/pages.js';
import { progress, dial, calm } from './ui/anim.js';
import { LESSONS } from './content/lessons.js';
import { CASES } from './content/cases.js';

const main = document.getElementById('main'), nav = document.getElementById('nav');
const NAV = [['solve', 'Solvers'], ['learn', 'Learn'], ['cases', 'Case studies'], ['practice', 'Practice'], ['reference', 'Reference'], ['verify', 'Verification']];

let first = true;
function route() {
  // Cross-fade between pages where the browser supports it.
  if (!first && document.startViewTransition && !calm() && !document.hidden) { const t = document.startViewTransition(render); t.ready.catch(() => {}); t.finished.catch(() => {}); t.updateCallbackDone.catch(() => {}); }
  else render();
  first = false;
}
function render() {
  const key = location.hash.slice(1) || 'home', [head, ...rest] = key.split('-'), id = rest.join('-');
  let page;
  try {
    page = key === 'home' ? P.home() : head === 'solve' ? (id ? P.solver(id) : P.solver('lines')) : head === 'learn' ? (id ? P.lesson(id) : P.learn()) : head === 'cases' ? P.cases() : head === 'case' ? P.caseStudy(id) : head === 'practice' ? P.practice() : head === 'reference' ? P.reference() : head === 'verify' ? P.verify() : P.notFound();
  } catch (e) { console.error(e); page = h('div', { class: 'page' }, h('h1', {}, 'This page could not be shown'), h('p', {}, e.message), h('p', {}, 'A saved model may be damaged. ', h('button', { class: 'btn', onclick: () => { try { Object.keys(localStorage).filter(k => k.startsWith('ts.m.')).forEach(k => localStorage.removeItem(k)); } catch { /* nothing saved */ } route(); } }, 'Clear saved models and retry'))); }
  fill(main, page); scrollTo({ top: 0, behavior: 'instant' });
  const title = main.querySelector('h1')?.textContent; document.title = key === 'home' || !title ? 'ForgeSim: Engineering Design Verification & G-Code Simulation Platform' : `${title} · ForgeSim`;
  nav.querySelectorAll('a').forEach(a => { const n = a.dataset.k; const on = n === head || (n === 'cases' && head === 'case'); a.toggleAttribute('aria-current', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.body.classList.remove('menu');
  solveBar(head === 'solve' ? id || 'lines' : null);
}
function solveBar(id) {
  const b = document.getElementById('subnav'); b.hidden = !id;
  fill(b, id ? Object.entries(P.BENCHES).map(([k, v]) => h('a', { href: '#solve-' + k, 'aria-current': k === id ? 'page' : null }, v.title)) : []);
}
fill(nav, NAV.map(([k, l]) => h('a', { href: k === 'solve' ? '#solve-lines' : '#' + k, 'data-k': k }, l)));

const theme = document.getElementById('theme');
function setTheme(t) { if (t) document.documentElement.dataset.theme = t; store.set('theme', t); dispatchEvent(new Event('ts-theme')); }
const saved = store.get('theme', null); if (saved) document.documentElement.dataset.theme = saved;
const gauge = document.getElementById('gauge');
function drawGauge() { const p = progress(LESSONS, CASES); gauge.title = `${p.rank}: ${p.n} of ${p.total} complete`; fill(gauge, dial(p.n / p.total, 42, gauge.title)); }
addEventListener('ts-progress', drawGauge); drawGauge();
theme.addEventListener('click', () => { setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'); });
document.getElementById('menu').addEventListener('click', () => document.body.classList.toggle('menu'));
addEventListener('hashchange', route);
route();
