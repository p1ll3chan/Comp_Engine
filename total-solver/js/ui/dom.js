// Tiny DOM helpers. No framework.
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (['value', 'checked', 'disabled', 'selected', 'hidden', 'textContent'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  put(el, kids);
  return el;
}
export function put(el, kids) { for (const k of kids.flat(Infinity)) if (k !== null && k !== undefined && k !== false) el.append(k.nodeType ? k : String(k)); return el; }
export const fill = (el, ...kids) => { el.replaceChildren(); return put(el, kids); };
const NS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined && v !== false) { if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v); }
  return put(el, kids);
}

const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
/** Engineering-friendly number: 4 significant figures, thin minus, ×10ⁿ when needed. */
export function fmt(v, sig = 4) {
  if (v === null || v === undefined) return '–';
  if (v === Infinity) return '∞';
  if (!Number.isFinite(v)) return '?';
  const a = Math.abs(v);
  if (a < 1e-9) return '0';
  let t;
  if (a >= 1e6 || a < 1e-3) {
    const e = Math.floor(Math.log10(a));
    t = `${(v / 10 ** e).toPrecision(Math.min(sig, 4)).replace(/\.?0+$/, '')}×10${String(e).split('').map(c => SUP[c]).join('')}`;
  } else {
    t = v.toPrecision(sig);
    if (t.includes('e')) t = String(Math.round(v));
    if (t.includes('.')) t = t.replace(/\.?0+$/, '');
  }
  return t.replace('-', '−');
}
export const secs = t => t >= 60 ? `${Math.floor(t / 60)} min ${(t % 60).toFixed(0)} s` : `${t.toFixed(1)} s`;

export const store = {
  get(k, d) { try { const v = localStorage.getItem('ts.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ts.' + k, JSON.stringify(v)); if (/^(quiz|case)/.test(k)) dispatchEvent(new Event('ts-progress')); } catch { /* private mode: work without saving */ } },
};
export async function copyText(text, btn, done = 'Copied') {
  const old = btn.textContent;
  try { await navigator.clipboard.writeText(text); btn.textContent = done; } catch { btn.textContent = 'Select and copy'; }
  setTimeout(() => { btn.textContent = old; }, 1600);
}
export function table(head, rows, { cap, cls = '', caption } = {}) {
  return h('div', { class: 'scroll ' + cls, tabindex: 0, role: 'region', 'aria-label': caption || cap || 'Table' },
    h('table', { class: 'data' }, cap ? h('caption', {}, cap) : null,
      h('thead', {}, h('tr', {}, head.map(c => h('th', { scope: 'col' }, c)))),
      h('tbody', {}, rows.map(r => h('tr', { class: r.cls || null }, (r.cells || r).map(c => cell(c)))))));
}
function cell(c) {
  if (c && c.nodeType) return h('td', {}, c);
  if (typeof c === 'number') return h('td', { class: 'n' }, fmt(c));
  if (c === 'tension' || c === 'compression') return h('td', {}, h('span', { class: 'tag ' + c }, c === 'tension' ? 'T  tension' : 'C  compression'));
  return h('td', { class: c === null ? 'n' : null }, c === null ? '–' : c);
}
let uid = 0;
export const nextId = p => `${p}-${++uid}`;
