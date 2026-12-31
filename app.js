function iniciarLevada(RITMOS) {
const $ = id => document.getElementById(id);
const NOMBRE = { grave: 'Surdo grave', medio: 'Surdo medio', agudo: 'Surdo agudo', caja: 'Caja', repenique: 'Repenique', tamborim: 'Tamborim', agogo: 'Agogô', agogo2: 'Agogô 2' };
const INST = Object.keys(NOMBRE), SURDOS = ['grave', 'medio', 'agudo'];
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5v17l15-8.5z"/></svg>', STOP = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>';
// Voces de entradas y cortes: quién toca cada una y cómo se llama
const VOZ = {
  m: ['Mestre', []], t: ['Contestan todos', INST], b: ['Surdos graves', ['grave']], k: ['Mestre y cajas', ['caja']], q: ['Contestación', []], u: ['Todos', INST],
  a: ['Cajas, repeniques, tamborim y agogô', INST.filter(k => !SURDOS.includes(k))], s: ['Surdos', SURDOS], v: ['Voz', []],
};
const VOCES = Object.keys(VOZ), hay = (c, v) => c.compases.some(b => b[v]);
const PULSOS = 48;   // por compás: 12 por negra

/* ---------- estado y preferencias ---------- */
const E = { r: 0, sec: -1, mi: 'caja', modo: 'todo', mudos: {}, solos: {}, metro: false, bucle: false, sorpresa: false, bpm: {} };
try { Object.assign(E, JSON.parse(localStorage.getItem('levada') || '{}')); } catch (e) {}
if (E.v !== 2) { E.v = 2; E.bpm = {}; }     // velocidades originales revisadas: se olvidan las guardadas antes
if (!RITMOS[E.r]) E.r = 0;
E.sec = -1;                                // -1 es el ritmo; 0, 1, 2... entrada y cortes
const quien = (v, turno) => turno?.voz?.[v] || VOZ[v][1];
const guardar = () => { try { localStorage.setItem('levada', JSON.stringify(E)); } catch (e) {} };
const R = () => RITMOS[E.r], tempo = () => E.bpm[R().id] || R().bpm;
const mia = () => R().partes[E.mi] ? E.mi : E.mi === 'agogo2' ? 'agogo' : INST.find(k => R().partes[k]);
const ciclo = r => Math.max(2, ...Object.values(r.partes).map(p => p.length));
const subs = (golpes, base) => [0, 1, 2, 3].map(q => {          // 4 semicorcheas o 3 de tresillo en cada negra
  const t = golpes.map(g => g[0] - q * 12).filter(x => x > 0 && x < 12);
  return t.length ? (t.every(x => x % 3 === 0) ? 4 : 3) : base;
});

/* ---------- sonido ---------- */
let ac = null, salida, buf = {}, sonando = false, reloj = 0, tSig = 0, pulso = 0, compas = null, visuales = [], bloqueo = null;
function preparar() {
  if (ac) return;
  ac = new (window.AudioContext || window.webkitAudioContext)();
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .12;
  salida = ac.createGain(); salida.gain.value = .55; salida.connect(comp).connect(ac.destination);
  const s = sintetizar(ac.sampleRate);
  for (const k in s) { buf[k] = ac.createBuffer(1, s[k].length, ac.sampleRate); buf[k].getChannelData(0).set(s[k]); }
}
let bus = null;
function golpe(nombre, tipo, t, vol) {
  const inst = nombre === 'mestre' ? 'repenique' : nombre.replace('2', ''), b = buf[inst + '.' + tipo] || buf[inst]; if (!b) return;
  const n = ac.createBufferSource(), g = ac.createGain(); n.buffer = b;
  g.gain.value = NIVEL[nombre] * vol * (.93 + Math.random() * .14); n.connect(g).connect(bus); n.start(t);
}
const suena = k => {
  const mi = k === mia();
  if (E.modo === 'solomi') return mi;
  if (E.modo === 'sinmi' && mi) return false;
  const haySolo = INST.some(i => E.solos[i] && R().partes[i]);
  return haySolo ? !!E.solos[k] : !E.mudos[k];
};
const volumen = (k, tipo, r) => tipo === 'a' ? 1 : k === 'caja' && r.partes.caja[0].some(g => g[1] === 'a') ? .42 : .8;   // la caja susurra entre acentos

/* ---------- qué compás viene ahora ---------- */
let plan;
const arrancar = () => { plan = { cuenta: true, sec: E.sec, i: 0, cola: null, armada: null, vueltas: 0 }; };
function siguiente() {
  const r = R(), p = plan, f = ciclo(r);
  if (p.cuenta) { p.cuenta = false; return { r, sec: p.sec, cuenta: true, n: 0 }; }
  if (p.sec >= 0) {
    const c = r.cortes[p.sec];
    if (p.i >= c.orden.length) {
      if (p.cola !== null && p.cola !== p.sec) { p.sec = p.cola; p.cola = null; p.i = 0; }
      else if (E.bucle && !p.salir) p.i = 0;
      else { p.sec = -1; p.i = 0; p.vueltas = 0; }
      p.salir = false;
    }
  } else if (p.i % f === 0) {
    if (p.armada !== null) { p.sec = p.armada; p.armada = null; p.i = 0; }
    else if (E.sorpresa && p.cola === null && ++p.vueltas > 2 && Math.random() < .6) {
      const op = r.cortes.map((c, j) => j).filter(j => !/^entrada/i.test(r.cortes[j].nombre));
      p.cola = op[Math.floor(Math.random() * op.length)]; p.vueltas = 0;
    }
  }
  if (p.sec >= 0) { const c = r.cortes[p.sec]; const n = c.orden[p.i++], vuelta = Math.floor((p.i - 1) / c.compases.length); return { r, sec: p.sec, n, paso: p.i, de: c.orden.length, vuelta, turno: c.turnos?.[vuelta] }; }
  const b = { r, sec: -1, n: p.i++ };
  if (p.cola !== null && p.i % f === 0) { b.aviso = p.cola; p.armada = p.cola; p.cola = null; }
  return b;
}
function tocarPulso(b, k, t) {
  if (b.cuenta) { if (k % 12 === 0) golpe('clic', k ? 'n' : 'a', t, 1); return; }
  if (E.metro && k % 12 === 0) golpe('clic', k ? 'n' : 'a', t, .7);
  if (b.aviso !== undefined && k % 12 === 0) golpe('pito', 'n', t, 1);
  const ritmo = i => { const p = b.r.partes[i]; if (suena(i)) for (const g of p[b.n % p.length]) if (g[0] === k && g[1] !== 'x') golpe(i, g[1], t, volumen(i, g[1], b.r)); };
  if (b.sec < 0) for (const i in b.r.partes) ritmo(i);
  else {
    const c = b.r.cortes[b.sec].compases[b.n];
    const toca = v => c[v]?.some(g => g[0] === k), haySolo = INST.some(i => E.solos[i] && b.r.partes[i]);
    for (const v of VOCES) if (toca(v)) for (const i of quien(v, b.turno)) if (b.r.partes[i] && suena(i)) golpe(i, 'n', t, .9);
    if ((toca('m') || toca('k')) && E.modo !== 'solomi' && !haySolo) golpe('mestre', 'n', t, 1);
    if (toca('v')) golpe('voz', 'n', t, 1);
    if (b.turno?.ritmo) for (const i in b.r.partes) if (!quien('u', b.turno).includes(i)) ritmo(i);
  }
}
function programar() {
  if (!sonando) return;
  if (tSig < ac.currentTime - .05) tSig = ac.currentTime + .05;          // el móvil se durmió: seguimos desde aquí
  const hasta = ac.currentTime + (document.hidden ? 1.4 : .14);
  while (tSig < hasta) {
    if (pulso === 0) compas = siguiente();
    tocarPulso(compas, pulso, tSig);
    visuales.push({ t: tSig, b: compas, k: pulso });
    tSig += 5 / tempo(); pulso = (pulso + 1) % PULSOS;
  }
}
function tocar() {
  preparar(); ac.resume();
  bus = ac.createGain(); bus.connect(salida);
  sonando = true; pulso = 0; visuales = []; tSig = ac.currentTime + .12; arrancar();
  clearInterval(reloj); reloj = setInterval(programar, 25); programar(); requestAnimationFrame(cuadro);
  try { navigator.wakeLock?.request('screen').then(b => { sonando ? bloqueo = b : b.release(); }, () => {}); } catch (e) {}
  botones();
}
function parar() {
  if (!sonando) return;
  sonando = false; clearInterval(reloj); visuales = [];
  const viejo = bus; viejo.gain.setTargetAtTime(0, ac.currentTime, .02); setTimeout(() => viejo.disconnect(), 200);
  bloqueo?.release().catch(() => {}); bloqueo = null;
  vista = ver(E.sec); pintar();
}

/* ---------- dibujo ---------- */
// En algunas pasadas de un corte, mi instrumento sigue con el ritmo normal: entonces se enseña mi parte
const miRitmo = () => vista.sec < 0 || !!vista.turno?.ritmo && !quien('u', vista.turno).includes(mia());
const ver = (sec, n = 0, vuelta = 0) => ({ sec, n, vuelta, turno: sec < 0 ? undefined : R().cortes[sec].turnos?.[vuelta] });
let vista = { sec: -1, n: 0 }, marcas = new Map(), casillas = new Map();
const voces = () => {                         // lo que se ve en los aros del tambor
  const r = R(), mi = mia();
  if (vista.sec < 0) return INST.filter(k => r.partes[k]).map(k => ({ k, g: r.partes[k][vista.n % r.partes[k].length], viva: suena(k) || k === mi }));
  const s = r.cortes[vista.sec], c = s.compases[vista.n], tu = vista.turno;
  if (tu?.ritmo) return INST.filter(k => r.partes[k]).map(k => ({ k, g: quien('u', tu).includes(k) ? c.u || [] : r.partes[k][vista.n % r.partes[k].length], viva: suena(k) || k === mi }));
  return VOCES.filter(v => hay(s, v)).reverse().map(v => ({ k: v, g: c[v] || [], viva: true, mia: quien(v, tu).includes(mi) }));
};
function pintarTambor() {
  const vs = voces(), sec = vista.sec >= 0 && !vista.turno?.ritmo, mi = mia(), ini = 154, paso = sec ? 34 : (154 - 58) / Math.max(1, vs.length - 1);
  const pt = (rad, k) => { const a = k / PULSOS * 2 * Math.PI; return [rad * Math.sin(a), -rad * Math.cos(a)].map(x => x.toFixed(1)); };
  marcas = new Map();
  let h = `<circle cy="7" r="196" fill="#0b124f" opacity=".35"/><circle r="194" fill="#c9cfe8"/><circle r="194" fill="none" stroke="#fff" stroke-width="3"/><circle r="183" fill="none" stroke="#8d96c4" stroke-width="2"/>`;
  for (let i = 0; i < 8; i++) h += `<g transform="rotate(${i * 45 + 22.5})"><rect x="-8" y="-199" width="16" height="22" rx="5" fill="#8d96c4"/><circle cy="-188" r="3.5" fill="#fff"/></g>`;
  h += '<circle r="176" fill="#fbfaff"/>';
  for (let q = 0; q < 4; q++) { const [x, y] = pt(174, q * 12), [a, b] = pt(44, q * 12); h += `<path d="M${a} ${b}L${x} ${y}" stroke="#d3d8f0" stroke-width="2"/>`; }
  h += '<path id="aguja" d="M0-44V-172" stroke="#ffb800" stroke-width="7" stroke-linecap="round" opacity="0"/>';
  vs.forEach((v, j) => {
    const rad = ini - j * paso, yo = v.k === mi || v.mia, c = `var(--${v.k})`;
    h += `<g opacity="${v.viva ? 1 : .22}"><circle r="${rad}" fill="none" stroke="${c}" stroke-width="${yo ? 3 : 1.2}" opacity="${yo ? .55 : .3}"/>`;
    v.g.forEach((g, i) => {
      if (g[1] === 'x') return;
      const [x, y] = pt(rad, g[0]), t = (g[1] === 'a' ? 7.4 : 5) * (sec ? 1.7 : yo ? 1.2 : 1), hueco = g[1] === 'g' || g[1] === 'r';
      h += `<circle class="g" data-k="${g[0]}" cx="${x}" cy="${y}" r="${t.toFixed(1)}" fill="${hueco ? '#fbfaff' : c}" stroke="${hueco ? c : '#fbfaff'}" stroke-width="${hueco ? 3 : 1.5}"/>`;
    });
    h += '</g>';
  });
  $('tambor').innerHTML = h;
  for (const e of $('tambor').querySelectorAll('.g')) { const k = +e.dataset.k; marcas.has(k) ? marcas.get(k).push(e) : marcas.set(k, [e]); }
}
const celda = (n, q, sub, golpes, color) => {
  let h = '<div class="pulso">';
  const num = s => s ? '' : `<em>${q + 1}</em>`;
  for (let s = 0; s < sub; s++) {
    const k = q * 12 + s * 12 / sub, g = golpes.filter(x => x[0] === k), d = g.find(x => x[1] !== 'x') || g[0], sil = (g.find(x => x[2]) || [])[2] || '';
    h += d ? `<div class="casilla ${d[1] === 'x' ? 'x' : 'on ' + d[1]}" style="${color(k, g)}" data-c="${n}-${k}">${num(s)}<span>${sil}</span></div>` : `<div class="casilla" data-c="${n}-${k}">${num(s)}</div>`;
  }
  return h + '</div>';
};
function pintarCuadricula() {
  const r = R(), base = r.id === 'afro' ? 3 : 4, mi = mia(), z = $('cuadricula');
  let h = '';
  const suelto = miRitmo(), total = suelto ? r.partes[mi].length : r.cortes[vista.sec].compases.length;
  const linea = (n, golpes, color, dos) => { const s = subs(golpes, base); h += `<div class="compas ${dos ? 'dos' : ''}" data-n="${n}">${total > 1 ? `<b>Compás ${n + 1}</b>` : ''}<svg aria-hidden="true"></svg>${s.map((x, q) => celda(n, q, x, golpes, color)).join('')}</div>`; };
  if (suelto) {
    $('tituloparte').textContent = NOMBRE[mi]; $('clave').innerHTML = '';
    const p = r.partes[mi], tiene = t => p.some(b => b.some(g => g[1] === t)), cl = [];
    if (tiene('a')) cl.push('El punto amarillo marca el acento.');
    if (tiene('g')) cl.push('Relleno, campana aguda. Con borde, campana grave.');
    if (tiene('r')) cl.push('A rayas, golpe en el aro.');
    $('clave').textContent = cl.join(' ');
    p.forEach((b, n) => linea(n, b, () => `--c:var(--${mi})`));
    z.className = '';
  } else {
    const c = r.cortes[vista.sec], vs = VOCES.filter(v => hay(c, v)), esc = c.orden.length / c.compases.length;
    $('tituloparte').textContent = c.nombre;
    const grupos = (c.turnos || []).reduce((l, t, i) => { const u = l[l.length - 1]; u && u.t === t.texto ? u.b = i : l.push({ t: t.texto, a: i, b: i }); return l; }, []);
    $('clave').innerHTML = vs.map(v => `<span style="--c:var(--${v})"><i></i>${VOZ[v][0]}</span>`).join('') + (esc > 1 && Number.isInteger(esc) ? `<strong>Se toca ${esc} veces</strong>` : '')
      + (grupos.length ? `<ol>${grupos.map(g => `<li class="${vista.vuelta >= g.a && vista.vuelta <= g.b ? 'ya' : ''}"><b>${g.a === g.b ? g.a + 1 : `${g.a + 1} ${g.b - g.a > 1 ? "a" : "y"} ${g.b + 1}`}</b>${g.t}</li>`).join('')}</ol>` : '');
    c.compases.forEach((b, n) => {
      const color = k => { const x = vs.filter(v => b[v]?.some(g => g[0] === k)); return x.length > 1 ? `background:linear-gradient(var(--${x[0]}) 50%,var(--${x[1]}) 50%)` : `--c:var(--${x[0]})`; };
      linea(n, [...(b.x || []), ...vs.flatMap(v => b[v] || [])], color, b.f.length > 1);
    });
    z.className = c.compases.length > 4 ? 'larga' : '';
  }
  z.innerHTML = h; z.scrollTop = 0;
  pintarNotas();
  casillas = new Map([...z.querySelectorAll('.casilla')].map(e => [e.dataset.c, e]));
}
let figuras = new Map();
function pintarNotas() {
  const r = R(), corte = !miRitmo(), mi = mia(); figuras = new Map();
  [...$('cuadricula').children].forEach((caja, n) => {
    dibujarNotacion(caja, corte ? r.cortes[vista.sec].compases[n].f : r.figuras[mi][n], { corte, primero: n === 0, color: k => `var(--${corte ? k : mi})` });
    for (const e of caja.querySelectorAll('[data-f]')) { const c = n + '-' + e.dataset.f; figuras.has(c) ? figuras.get(c).push(e) : figuras.set(c, [e]); }
  });
}
let ancho = 0;
const mirador = new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w !== ancho) { ancho = w; pintarNotas(); } });
const ICONO = { suena: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>', mudo: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5"/></svg>', solo: '<svg viewBox="0 0 24 24"><path d="M4 15v-3a8 8 0 0 1 16 0v3M4 14.5h3v5.5H5.5A1.5 1.5 0 0 1 4 18.5zM20 14.5h-3v5.5h1.5a1.5 1.5 0 0 0 1.5-1.5z"/></svg>' };
function pintarBateria() {
  const r = R(), n = vista.sec < 0 ? vista.n : 0;
  $('bateria').innerHTML = INST.filter(k => r.partes[k]).map(k => `<div class="fila ${k === mia() ? 'mia' : ''} ${suena(k) || k === mia() ? '' : 'muda'}" style="--c:var(--${k})">
    <button type="button" data-mi="${k}" aria-pressed="${k === mia()}">${NOMBRE[k]}</button>
    <div class="tira">${r.partes[k][n % r.partes[k].length].filter(g => g[1] !== 'x').map(g => `<i class="${g[1]}" style="left:${(g[0] / PULSOS * 100).toFixed(2)}%"></i>`).join('')}</div>
    <button type="button" class="peq" data-mudo="${k}" aria-pressed="${!!E.mudos[k]}" aria-label="Silenciar ${NOMBRE[k]}" title="Silenciar">${E.mudos[k] ? ICONO.mudo : ICONO.suena}</button>
    <button type="button" class="peq" data-solo="${k}" aria-pressed="${!!E.solos[k]}" aria-label="Aislar ${NOMBRE[k]}" title="Aislar">${ICONO.solo}</button></div>`).join('');
}
function botones() {
  const r = R();
  $('titulo').textContent = r.nombre;
  $('ritmos').innerHTML = RITMOS.map((x, i) => `<button type="button" data-r="${i}" aria-current="${i === E.r}">${x.nombre}</button>`).join('');
  const cola = sonando && plan ? plan.cola ?? plan.armada : null;
  $('secciones').innerHTML = ['Ritmo', ...r.cortes.map(c => c.nombre)].map((x, i) => `<button type="button" data-sec="${i - 1}" aria-pressed="${vista.sec === i - 1}" class="${cola === i - 1 ? 'cola' : ''}">${x}</button>`).join('');
  for (const b of $('modos').children) b.setAttribute('aria-pressed', b.dataset.modo === E.modo);
  for (const [id, v] of [['bucle', E.bucle], ['sorpresa', E.sorpresa], ['metronomo', E.metro]]) $(id).setAttribute('aria-pressed', v);
  for (const id of ['tocar', 'centro']) { $(id).innerHTML = sonando ? STOP : PLAY; $(id).setAttribute('aria-label', sonando ? 'Parar' : 'Tocar'); }
  $('bpm').textContent = tempo(); $('velocidad').value = tempo();
  if (!sonando) estado('Pulsa el centro del tambor para empezar.');
}
let ultimo = '';
function estado(t, aviso) { const s = t + !!aviso; if (s === ultimo) return; ultimo = s; $('estado').textContent = t; $('estado').className = aviso ? 'aviso' : ''; }
function pintar() { pintarTambor(); pintarCuadricula(); pintarBateria(); botones(); }

let notasYa = [], encendida = null, compasVisto = null;
function mostrar(v) {
  const { b, k } = v, nuevo = b !== compasVisto;
  if (nuevo) {
    compasVisto = b;
    const cambia = vista.sec !== b.sec || !!b.turno && vista.vuelta !== b.vuelta; vista = { sec: b.sec, n: b.n, vuelta: b.vuelta || 0, turno: b.turno || ver(b.sec).turno };
    if (cambia) pintar(); else { pintarTambor(); if (b.sec < 0) pintarBateria(); }
    const filas = $('cuadricula').children, i = b.n % filas.length;
    for (let j = 0; j < filas.length; j++) filas[j].classList.toggle('ya', j === i && !b.cuenta);
    if (b.sec >= 0 && filas[i] && $('cuadricula').className) $('cuadricula').scrollTop = filas[i].offsetTop - 8;
    botones();
  }
  if (b.cuenta) { if (k % 12 === 0) estado(`Cuenta: ${k / 12 + 1}`); return; }
  if (nuevo || k === 24) {
    const c = b.r.cortes, enCola = plan.cola ?? plan.armada;
    if (b.aviso !== undefined) estado(`¡Viene ${c[b.aviso].nombre.toLowerCase()}!`, true);
    else if (b.sec >= 0) estado(b.turno ? `${b.vuelta + 1}.ª vez: ${b.turno.texto.toLowerCase()}` : `${c[b.sec].nombre}, compás ${b.paso} de ${b.de}`);
    else estado(enCola !== null && !E.sorpresa ? `${c[enCola].nombre} entra enseguida` : 'Ritmo');
  }
  if (marcas.has(k)) for (const e of marcas.get(k)) { e.classList.remove('ya'); e.getBoundingClientRect(); e.classList.add('ya'); }
  const fila = b.n % $('cuadricula').children.length, c = casillas.get(fila + '-' + k);
  if (c) { encendida?.classList.remove('ya'); encendida = c; c.classList.add('ya'); }
  if (c) { for (const e of notasYa) e.classList.remove('ya'); notasYa = figuras.get(fila + '-' + k) || []; for (const e of notasYa) e.classList.add('ya'); }
}
function cuadro() {
  const ag = document.getElementById('aguja');
  if (!sonando) { ag?.setAttribute('opacity', 0); encendida?.classList.remove('ya'); for (const e of notasYa) e.classList.remove('ya'); notasYa = []; compasVisto = null; return; }
  const t = ac.currentTime - (ac.outputLatency || ac.baseLatency || 0);
  let v = null; while (visuales.length && visuales[0].t <= t) { v = visuales.shift(); mostrar(v); }
  if (v) cuadro.v = v;
  const a = document.getElementById('aguja'), u = cuadro.v;
  if (u && a) { a.setAttribute('opacity', .9); a.setAttribute('transform', `rotate(${((u.k + Math.min(1, Math.max(0, (t - u.t) * tempo() / 5))) * 7.5).toFixed(1)})`); }
  requestAnimationFrame(cuadro);
}

/* ---------- controles ---------- */
const alternar = () => sonando ? parar() : tocar();
$('tocar').onclick = $('centro').onclick = alternar;
$('ritmos').onclick = e => {
  const b = e.target.closest('[data-r]'); if (!b) return;
  const seguia = sonando; parar(); E.r = +b.dataset.r; E.sec = -1; E.solos = {}; vista = { sec: -1, n: 0 }; guardar(); pintar(); if (seguia) tocar();
  $('ritmos').querySelector('[aria-current=true]').scrollIntoView({ inline: 'center', block: 'nearest' });
};
$('secciones').onclick = e => {
  const b = e.target.closest('[data-sec]'); if (!b) return; const s = +b.dataset.sec; E.sec = s;
  if (!sonando) { vista = ver(s); pintar(); return; }
  if (s < 0) { plan.cola = plan.armada = null; if (plan.sec >= 0) plan.salir = true; }
  else if (plan.sec < 0 && plan.armada !== null) plan.armada = s;
  else if (s !== plan.sec) plan.cola = s;
  botones();
  if (s >= 0 && plan.sec !== s) estado(`${R().cortes[s].nombre} entra enseguida`);
};
$('modos').onclick = e => { const b = e.target.closest('[data-modo]'); if (!b) return; E.modo = b.dataset.modo; guardar(); botones(); pintarTambor(); pintarBateria(); };
$('bateria').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, sel = Object.keys(d)[0];
  if (d.mi) E.mi = d.mi;
  if (d.mudo) { E.mudos[d.mudo] = !E.mudos[d.mudo]; E.solos[d.mudo] = false; }
  if (d.solo) { E.solos[d.solo] = !E.solos[d.solo]; E.mudos[d.solo] = false; }
  if ((d.mudo || d.solo) && E.modo !== 'todo') E.modo = 'todo';
  guardar(); pintar(); $('bateria').querySelector(`[data-${sel}="${d[sel]}"]`)?.focus();
};
for (const [id, k] of [['bucle', 'bucle'], ['sorpresa', 'sorpresa'], ['metronomo', 'metro']]) $(id).onclick = () => { E[k] = !E[k]; guardar(); botones(); };
const ponTempo = v => { E.bpm[R().id] = Math.max(40, Math.min(160, v)); guardar(); $('bpm').textContent = tempo(); $('velocidad').value = tempo(); };
$('velocidad').oninput = e => ponTempo(+e.target.value);
$('menos').onclick = () => ponTempo(tempo() - 4);
$('mas').onclick = () => ponTempo(tempo() + 4);
$('original').onclick = () => ponTempo(R().bpm);
$('marca').onclick = () => $('significado').showModal();
$('cerrar').onclick = () => $('significado').close();
$('significado').onclick = e => { if (e.target === $('significado')) $('significado').close(); };   // clic fuera
addEventListener('keydown', e => { if (e.code === 'Space' && document.body.dataset.acceso === 'dentro' && !document.querySelector('dialog[open]') && !/BUTTON|INPUT/.test(e.target.tagName)) { e.preventDefault(); alternar(); } });
document.addEventListener('visibilitychange', () => { if (sonando) programar(); });
window.LEVADA = { E, siguiente, arrancar, get plan() { return plan; }, get ac() { return ac; }, get salida() { return salida; } };
pintar();
mirador.observe($('cuadricula'));
return { parar };
}
