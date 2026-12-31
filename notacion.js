// Dibuja las figuras de un compás encima de sus rectángulos, midiendo dónde ha quedado cada uno.
// capas: una lista por voz de [pulso, valor, barras, tresillo, cabezas]. Las cabezas indican altura y color.
const NOTA = 0.92;                                   // tamaño: 1 = 10 px por espacio del pentagrama
const ALTURA = { n: 0, a: 0, g: 10, r: -10, s: 10, v: -10, m: 0, k: 0, u: 0, t: 10, q: 10, b: 17 };

function dibujarNotacion(caja, capas, opciones) {
  const { corte, color, primero } = opciones, svg = caja.querySelector('svg'), base = caja.getBoundingClientRect();
  const pulsos = [...caja.querySelectorAll('.pulso')].map(p => {
    const r = p.getBoundingClientRect(), c = [...p.children].map(x => x.getBoundingClientRect());
    return { y: r.top - base.top, x: r.left - base.left, fin: r.right - base.left, centros: c.map(x => x.left - base.left + x.width / 2) };
  });
  const dos = capas.length > 1, linea = p => pulsos[p].y + (dos ? 60 : 56);
  const px = t => {                                  // centro del rectángulo de ese pulso, o interpolado si no hay
    const p = Math.min(3, Math.floor(t / 12)), c = pulsos[p].centros, i = (t - p * 12) / 12 * c.length, j = Math.floor(i);
    return c[j] + (i - j) * ((c[j + 1] ?? pulsos[p].fin) - c[j]);
  };
  const g = (n, x, y, c = 'currentColor', extra = '') => `<path d="${GLIFOS[n]}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${NOTA})" fill="${c}" ${extra}/>`;
  const raya = (x1, y1, x2, y2, w) => `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="currentColor" stroke-width="${w}"/>`;
  const barra = (x1, x2, y, s) => `<path d="M${(x1 - .6).toFixed(1)} ${y.toFixed(1)}H${(x2 + .6).toFixed(1)}v${4.6 * s}H${(x1 - .6).toFixed(1)}z" fill="currentColor"/>`;
  let h = '';
  // renglones: en pantallas estrechas el compás ocupa dos
  const renglon = pulsos.map(p => p.y);
  [...new Set(renglon)].forEach((y, i, todos) => {
    const mios = pulsos.filter(p => p.y === y), yl = linea(renglon.indexOf(y)), x2 = mios[mios.length - 1].fin;
    h += `<path d="M${mios[0].x - (primero ? 24 : 4)} ${yl}H${x2}" stroke="#a6acd0" stroke-width="1.3"/>`;
    if (i === 0 && primero) h += g('compas4', mios[0].x - 23, yl - 9.2) + g('compas4', mios[0].x - 23, yl + 9.2);
    if (i === todos.length - 1) h += raya(x2, yl - 12, x2, yl + 12, 1.5);
  });
  capas.forEach((capa, ic) => {
    const s = dos && ic ? 1 : -1, W = 11.8 * NOTA;   // s = -1: plica hacia arriba; 1: hacia abajo
    const notas = capa.map(([t, fig, barras, tres, cab]) => {
      const p = Math.min(3, Math.floor(t / 12)), yl = linea(p), alt = [...cab].map(c => ALTURA[c]);
      if (dos && !cab.length) alt.push(s < 0 ? -15 : 23);
      return { t, fig, barras, tres, cab, alt, yl, ren: renglon[p], x: px(t), silencio: fig[0] === 'r', v: fig.replace(/[r.]/g, ''),
        xp: px(t) + (s < 0 ? W / 2 - .7 : -W / 2 + .7), punta: yl + s * 34 };
    });
    // grupos unidos por barra, cortados si cambian de renglón
    const grupos = []; let ab = null;
    for (const n of notas) {
      if (n.barras[0] === '(') { ab = [n]; grupos.push(ab); } else if (n.barras && ab) { if (ab[0].ren !== n.ren) { ab = []; grupos.push(ab); } ab.push(n); }
      if (n.barras[0] === ')') ab = null;
    }
    for (const gr of grupos) {
      if (gr.length < 2) { gr.forEach(n => n.barras = ''); continue; }
      h += barra(gr[0].xp, gr[gr.length - 1].xp, gr[0].punta, -s);
      let ini = null;
      for (const n of gr) {
        const b = n.barras[1], y = n.punta - s * 7;
        if (b === '(') ini = n.xp;
        if (b === ')') { h += barra(ini ?? gr[0].xp, n.xp, y, -s); ini = null; }
        if (b === '>') h += barra(n.xp, n.xp + 9, y, -s);
        if (b === '<') h += barra(n.xp - 9, n.xp, y, -s);
      }
      if (ini !== null) h += barra(ini, gr[gr.length - 1].xp, gr[0].punta - s * 7, -s);
    }
    for (const n of notas) {
      if (n.silencio) {
        const y = n.yl + (dos ? n.alt[0] : 0);
        h += g('r' + n.v, n.x - (n.v === '2' ? 5 : 4.6), y); if (n.fig.endsWith('.')) h += `<circle cx="${n.x + 9}" cy="${y - 5}" r="2.1" fill="currentColor"/>`;
        continue;
      }
      const cerca = s < 0 ? Math.max(...n.alt) : Math.min(...n.alt);
      let c = '';
      [...n.cab].forEach((k, i) => {
        const y = n.yl + n.alt[i], cruz = k === 'v' || (k === 'r' && !corte);
        c += g(cruz ? 'equis' : n.v === '2' ? 'blanca' : 'negra', n.x - W / 2, y, color(k), 'class="cabeza-nota"');
        if (n.fig.endsWith('.')) c += `<circle cx="${n.x + W / 2 + 5}" cy="${y - 5}" r="2.1" fill="currentColor"/>`;
        if (k === 'a' && !corte) c += g('acento', n.x - 6.2, y + 19);
      });
      h += raya(n.xp, n.yl + cerca + s * 1.5, n.xp, n.punta + (n.barras ? -s * .5 : 0), 1.4);
      if (!n.barras && (n.v === '8' || n.v === '16')) h += g((s < 0 ? 'c' : 'b') + n.v, n.xp - .6, n.punta);
      h += `<g data-f="${n.t}">${c}</g>`;
    }
    // tresillos: número, y corchete cuando no hay barra que los una
    let tr = null;
    for (const n of notas) {
      if (n.tres === '(') tr = [];
      tr?.push(n);
      if (n.tres === ')' && tr) {
        const a = tr[0], b = n, y = a.punta + s * 9, m = (a.x + b.x) / 2 + (s < 0 ? 4 : -4), unido = tr.every(x => x.barras);
        if (!unido) { const e1 = a.x - 6, e2 = b.x + 8; h += `<path d="M${e1} ${y - s * 5}V${y}H${m - 8}M${m + 8} ${y}H${e2}V${y - s * 5}" fill="none" stroke="currentColor" stroke-width="1.2"/>`; }
        h += `<text x="${m}" y="${y + 4.5}" text-anchor="middle">3</text>`; tr = null;
      }
    }
  });
  svg.innerHTML = h;
}
