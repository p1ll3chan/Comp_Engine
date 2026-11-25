// A small TeX-like notation rendered to native MathML, so equations need no library and work offline.
// Supports: ^ _ {} \frac \sqrt \text \bar \mat{a & b \\ c & d} \cases-free, Greek and common operators.
import { h } from './dom.js';
// Radicals and matrix brackets are drawn with CSS borders and italics come from the text font, because
// many phones and Linux machines have no maths font and would silently drop them.
const M = 'http://www.w3.org/1998/Math/MathML';
const m = (t, ...k) => { const e = document.createElementNS(M, t); k.flat().forEach(c => e.append(c)); return e; };
const vari = c => { const e = m('mi', c); e.setAttribute('mathvariant', 'normal'); e.setAttribute('class', 'v'); return e; };
const SYM = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', theta: 'θ', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', pi: 'π', rho: 'ρ', sigma: 'σ', Sigma: 'Σ', tau: 'τ', phi: 'φ', omega: 'ω', xi: 'ξ' };
const OPS = { times: '×', cdot: '·', le: '≤', ge: '≥', approx: '≈', to: '→', pm: '±', sum: '∑', int: '∫', ne: '≠', Rightarrow: '⇒', infty: '∞', quad: ' ', ',': ' ', partial: '∂', angle: '∠' };
const FN = new Set(['sin', 'cos', 'tan', 'max', 'min', 'ln', 'log']);

export function tex(src, block = false) {
  let i = 0;
  const ws = () => { while (src[i] === ' ') i++; };
  function group() { ws(); if (src[i] === '{') { i++; const r = row('}'); i++; return r; } return atom(); }
  function row(end) {
    const out = [];
    while (i < src.length && src[i] !== end) {
      ws(); if (src[i] === end || i >= src.length) break;
      let a = atom(); if (!a) continue;
      ws(); let sub, sup;
      while (src[i] === '_' || src[i] === '^') { const c = src[i++]; if (c === '_') sub = group(); else sup = group(); ws(); }
      if (sub && sup) a = m('msubsup', a, sub, sup); else if (sub) a = m('msub', a, sub); else if (sup) a = m('msup', a, sup);
      out.push(a);
    }
    return m('mrow', out);
  }
  function atom() {
    ws();
    const c = src[i];
    if (c === '{') { i++; const r = row('}'); i++; return r; }
    if (c === '\\') {
      i++;
      let n = ''; if (/[a-zA-Z]/.test(src[i])) while (/[a-zA-Z]/.test(src[i] || '')) n += src[i++]; else n = src[i++];
      if (n === 'frac') { const a = group(), b = group(); return m('mfrac', a, b); }
      if (n === 'sqrt') { const g = m('mrow', group()); g.setAttribute('class', 'rad'); return m('mrow', m('mo', '√'), g); }
      if (n === 'bar') { const o = m('mover', group(), m('mo', '¯')); o.setAttribute('accent', 'true'); return o; }
      if (n === 'b') { const g = raw(); const e = m('mi', g); e.setAttribute('mathvariant', 'normal'); e.setAttribute('style', 'font-weight:700'); return e; }
      if (n === 'text') { return m('mtext', raw().replace(/ /g, '\u00a0')); }
      if (n === 'mat') {
        const body = raw();
        const t = m('mtable', body.split('\\\\').map(r => m('mtr', splitCells(r).map(x => m('mtd', tex(x).firstChild)))));
        t.setAttribute('class', 'mat'); return t;
      }
      if (FN.has(n)) return m('mi', n);
      if (SYM[n]) return vari(SYM[n]);
      if (OPS[n]) return n === 'quad' || n === ',' ? m('mtext', OPS[n]) : m('mo', OPS[n]);
      return m('mtext', '\\' + n);
    }
    if (/[0-9.]/.test(c)) { let n = ''; while (/[0-9.]/.test(src[i] || '')) n += src[i++]; return m('mn', n); }
    i++;
    if (/[a-zA-Zα-ωΑ-Ωδ]/.test(c)) return vari(c);
    if (c === "'") return m('mo', '′');
    return m('mo', c === '-' ? '−' : c === '*' ? '·' : c);
  }
  function raw() { ws(); let d = 0, o = ''; i++; while (i < src.length) { const c = src[i++]; if (c === '{') d++; if (c === '}') { if (!d) break; d--; } o += c; } return o; }
  const splitCells = r => r.split('&').map(x => x.trim());
  const e = m('math', row('\u0000'));
  e.setAttribute('displaystyle', 'true'); if (block) e.setAttribute('display', 'block');
  return e;
}
/** Text with inline $math$, **bold** and `code`. */
export function rich(text) {
  return text.split(/(\$[^$]+\$|\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map(p =>
    p[0] === '$' ? tex(p.slice(1, -1)) : p.startsWith('**') ? h('strong', {}, p.slice(2, -2)) : p[0] === '`' ? h('code', {}, p.slice(1, -1)) : p);
}
export const eqn = src => h('div', { class: 'eqn' }, tex(src, true));
