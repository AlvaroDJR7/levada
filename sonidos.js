// Sonidos provisionales, sintetizados. Se sustituirán por grabaciones de los tambores del grupo:
// basta con que sintetizar() devuelva los mismos nombres con el audio real.
const NIVEL = { grave: 1, medio: .9, agudo: .8, caja: .5, repenique: .6, mestre: .75, tamborim: .5, agogo: .34, agogo2: .34, voz: .8, clic: .5, pito: .3 };

function sintetizar(sr) {
  let semilla = 7;
  const ruido = () => { semilla = (semilla * 16807) % 2147483647; return semilla / 1073741823.5 - 1; };
  const crear = (seg, f) => {
    const n = Math.floor(sr * seg), d = new Float32Array(n);
    for (let i = 0; i < n; i++) d[i] = f(i / sr) * Math.min(1, (n - i) / (sr * .01));
    let max = 0; for (const v of d) max = Math.max(max, Math.abs(v));
    for (let i = 0; i < n; i++) d[i] /= max;
    return d;
  };
  const cae = (t, tau) => Math.exp(-t / tau), seno = (f, t) => Math.sin(2 * Math.PI * f * t);
  // filtro paso banda sencillo para dar color al ruido
  const banda = (f, q) => {
    const w = 2 * Math.PI * f / sr, a = Math.sin(w) / (2 * q), c = Math.cos(w); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    return x => { const y = (a * x - a * x2 + 2 * c * y1 - (1 - a) * y2) / (1 + a); x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
  };
  // Parche: el tono cae al golpear; los parciales altos hacen que se oiga en el altavoz del móvil
  const parche = (f, tau, golpe, chasquido, seg) => {
    const b = banda(chasquido, 1.2);
    return crear(seg, t => {
      const fase = f * t + f * .35 * .03 * (1 - cae(t, .03));
      const s = k => Math.sin(2 * Math.PI * fase * k);
      return s(1) * cae(t, tau) + .5 * s(1.59) * cae(t, tau * .45) + .32 * s(2.14) * cae(t, tau * .35) + .2 * s(3.6) * cae(t, tau * .15) + golpe * b(ruido()) * cae(t, .007);
    });
  };
  const aro = f => { const b = banda(f * 3, 2); return crear(.12, t => seno(f, t) * cae(t, .014) + .6 * seno(f * 2.7, t) * cae(t, .009) + 1.5 * b(ruido()) * cae(t, .006)); };
  const caja = (cola, brillo) => { const b = banda(3800, .6), g = banda(1700, .8); return crear(.3, t => .55 * seno(205, t) * cae(t, .035) + .3 * seno(330, t) * cae(t, .025) + brillo * b(ruido()) * cae(t, cola) + .7 * g(ruido()) * cae(t, .02)); };
  const campana = f => crear(.5, t => seno(f, t) * cae(t, .13) + .6 * seno(f * 1.51, t) * cae(t, .09) + .4 * seno(f * 2.62, t) * cae(t, .06) + .25 * seno(f * 4.2, t) * cae(t, .02));
  const eh = () => {
    const f1 = banda(560, 6), f2 = banda(1900, 9), f3 = banda(2600, 9), voces = [138, 151, 176, 214, 229];
    return crear(.42, t => {
      let s = ruido() * .25; for (const v of voces) { const f = v * (1 - .25 * t); s += 2 * ((f * t + v * .013) % 1) - 1; }
      return (f1(s) + .6 * f2(s) + .35 * f3(s)) * Math.min(1, t / .02) * cae(Math.max(0, t - .12), .09);
    });
  };
  const pito = () => { const b = banda(2900, 5); return crear(.34, t => { const v = .5 + .5 * Math.sin(2 * Math.PI * 34 * t); return (seno(2850, t) * (.35 + .65 * v) + .7 * b(ruido()) * v) * Math.min(1, t / .008); }); };
  return {
    grave: parche(66, .3, 1.6, 900, 1.1), medio: parche(88, .24, 1.6, 1100, .9), agudo: parche(118, .18, 1.7, 1400, .7),
    'grave.r': aro(520), 'medio.r': aro(600), 'agudo.r': aro(680),
    caja: caja(.045, 1.6), 'caja.a': caja(.085, 2.4),
    repenique: parche(310, .06, 2.6, 2600, .4), tamborim: parche(720, .03, 2.4, 4200, .2),
    agogo: campana(1108), 'agogo.g': campana(784), voz: eh(),
    clic: crear(.05, t => seno(1500, t) * cae(t, .009)), 'clic.a': crear(.06, t => seno(2250, t) * cae(t, .011)), pito: pito(),
  };
}
if (typeof module !== 'undefined') module.exports = { sintetizar, NIVEL };
