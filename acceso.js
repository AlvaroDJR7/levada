// Entrada de alumnos y lista del mestre. Los ritmos no están en la web: los da la base de datos a quien tiene permiso.
{
const $ = id => document.getElementById(id), LLAVE = 'levada-llave';
let memoria = null, levada = null, yo = null;
const llave = {
  get v() { try { return localStorage.getItem(LLAVE) || memoria; } catch (e) { return memoria; } },
  set v(x) { memoria = x; try { x ? localStorage.setItem(LLAVE, x) : localStorage.removeItem(LLAVE); } catch (e) {} },
};
async function pedir(funcion, datos) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/levada_${funcion}`, { method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
  if (!r.ok) throw new Error(r.status);
  return r.status === 204 ? null : r.json();
}
const SIN_RED = 'No se puede conectar. Comprueba tu conexión y vuelve a intentarlo.';
const poner = (id, texto, mal = true) => { $(id).textContent = texto; $(id).classList.toggle('mal', mal && !!texto); };

/* ---------- qué pantalla toca ---------- */
function pantalla(p) {
  document.body.dataset.acceso = p;
  for (const s of document.querySelectorAll('[data-puerta]')) s.hidden = s.dataset.puerta !== p;
  if (p !== 'dentro') { levada?.parar(); for (const d of document.querySelectorAll('dialog[open]')) if (d.id !== 'significado') d.close(); }
}
async function comprobar(avisar) {
  if (!llave.v) return pantalla('entrar');
  let e;
  try { e = await pedir('estado', { p_llave: llave.v, p_ritmos: !levada }); }
  catch (x) { if (!levada) pantalla('sinred'); return; }         // si se corta la conexión a mitad, se sigue tocando
  if (e.estado === 'fuera') { llave.v = null; yo = null; return pantalla('entrar'); }
  yo = e;
  $('esperanombre').textContent = e.nombre;
  if (e.estado === 'activo') {
    if (!levada) levada = iniciarLevada(e.ritmos);
    $('cuentanombre').textContent = e.nombre;
    $('veralumnos').hidden = e.rol !== 'mestre';
    $('pendientes').textContent = e.pendientes || ''; $('pendientes').hidden = !e.pendientes;
    if (document.body.dataset.acceso !== 'dentro') { pantalla('dentro'); dispatchEvent(new Event('resize')); }
  } else {
    pantalla(e.estado);
    if (avisar) poner('esperaaviso', 'Todavía no tienes permiso.', false);
  }
}
// quien pierde el permiso con la página abierta sale en pocos minutos; quien espera entra solo
setInterval(() => { if (!document.hidden && llave.v) comprobar(); }, 120000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && llave.v) comprobar(); });

/* ---------- entrar y registrarse ---------- */
const formulario = (id, enviar) => $(id).addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector('[type=submit]'), aviso = f.querySelector('.aviso-f').id;
  b.disabled = true; poner(aviso, '');
  try { const r = await enviar(Object.fromEntries(new FormData(f))); if (r?.error) poner(aviso, r.error); else f.reset(); }
  catch (x) { poner(aviso, SIN_RED); }
  b.disabled = false;
});
const abrir = async r => { if (r.llave) { llave.v = r.llave; await comprobar(); } return r; };
formulario('fentrar', async d => abrir(await pedir('entrar', { p_correo: d.correo, p_clave: d.clave })));
formulario('fregistro', async d => abrir(await pedir('registrar', { p_nombre: d.nombre, p_correo: d.correo, p_clave: d.clave })));
formulario('fclave', async d => {
  const r = await pedir('cambiar_clave', { p_llave: llave.v, p_actual: d.actual, p_nueva: d.nueva });
  if (!r.error) setTimeout(() => poner('avisoclave', 'Contraseña cambiada.', false)); return r;
});
$('airegistro').onclick = () => pantalla('registro');
$('aentrar').onclick = () => pantalla('entrar');
$('reintentar').onclick = () => comprobar();
$('mirar').onclick = () => comprobar(true);
async function salir() { const l = llave.v; llave.v = null; try { await pedir('salir', { p_llave: l }); } catch (e) {} location.reload(); }
for (const b of document.querySelectorAll('.salir')) b.onclick = salir;
$('cuenta').onclick = () => { poner('avisoclave', ''); $('micuenta').showModal(); };

/* ---------- lista de alumnos ---------- */
let alumnos = [], confirmando = null, claves = {};
const fecha = f => {
  if (!f) return 'Aún no ha entrado';
  const d = new Date(f), dias = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return 'Último uso: ' + (dias <= 0 ? 'hoy' : dias === 1 ? 'ayer' : dias < 30 ? `hace ${dias} días` : d.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' }));
};
const hacer = (etiqueta, tipo, padre, texto, clase) => { const e = document.createElement(etiqueta); if (tipo) e.dataset.accion = tipo; if (texto) e.textContent = texto; if (clase) e.className = clase; if (etiqueta === 'button') e.type = 'button'; padre.append(e); return e; };
function pintarAlumnos() {
  const z = $('lista'); z.replaceChildren();
  const busca = $('buscar').value.trim().toLowerCase(), ver = alumnos.filter(a => (a.nombre + ' ' + a.correo).toLowerCase().includes(busca));
  if (!alumnos.length) hacer('p', null, z, 'Todavía no se ha registrado nadie. Manda el enlace de la página a tus alumnos y aparecerán aquí.', 'nota');
  else if (!ver.length) hacer('p', null, z, 'Nadie coincide con esa búsqueda.', 'nota');
  for (const [estado, titulo] of [['pendiente', 'Esperan tu permiso'], ['activo', 'Con acceso'], ['bloqueado', 'Sin acceso']]) {
    const g = ver.filter(a => a.estado === estado); if (!g.length) continue;
    hacer('h3', null, z, `${titulo} (${g.length})`);
    for (const a of g) {
      const f = hacer('div', null, z, '', 'alumno ' + estado); f.dataset.id = a.id;
      const q = hacer('div', null, f); hacer('strong', null, q, a.nombre); hacer('span', null, q, a.correo); hacer('span', null, q, estado === 'pendiente' ? 'Se registró el ' + new Date(a.creado).toLocaleDateString('es', { day: 'numeric', month: 'long' }) : fecha(a.ultimo));
      if (claves[a.id]) hacer('p', null, q, `Contraseña nueva: ${claves[a.id]}. Pásasela: no se volverá a mostrar.`, 'nuevaclave');
      const b = hacer('div', null, f, '', 'acciones');
      if (confirmando === a.id) { hacer('span', null, b, '¿Eliminar del todo?'); hacer('button', 'eliminar', b, 'Sí, eliminar', 'rojo'); hacer('button', 'no', b, 'No'); continue; }
      if (estado !== 'activo') hacer('button', 'autorizar', b, estado === 'pendiente' ? 'Autorizar' : 'Volver a dar acceso', 'azul');
      if (estado === 'activo') { hacer('button', 'bloquear', b, 'Quitar acceso'); hacer('button', 'clave', b, 'Nueva contraseña'); }
      hacer('button', 'confirmar', b, 'Eliminar', 'rojo');
    }
  }
}
async function cargarAlumnos() {
  try { const r = await pedir('lista', { p_llave: llave.v }); if (r.error) return poner('avisolista', r.error); alumnos = r.alumnos; poner('avisolista', ''); pintarAlumnos(); }
  catch (e) { poner('avisolista', SIN_RED); }
}
$('veralumnos').onclick = () => { confirmando = null; claves = {}; $('buscar').value = ''; $('alumnos').showModal(); cargarAlumnos(); };
$('buscar').oninput = pintarAlumnos;
$('lista').onclick = async e => {
  const b = e.target.closest('[data-accion]'); if (!b) return; const id = b.closest('.alumno').dataset.id, accion = b.dataset.accion;
  if (accion === 'confirmar' || accion === 'no') { confirmando = accion === 'no' ? null : id; return pintarAlumnos(); }
  b.disabled = true;
  try {
    const r = await pedir('gestionar', { p_llave: llave.v, p_alumno: id, p_accion: accion });
    if (r.error) poner('avisolista', r.error); if (r.clave) claves[id] = r.clave;
    confirmando = null; await cargarAlumnos(); comprobar();
  } catch (x) { poner('avisolista', SIN_RED); b.disabled = false; }
};
for (const d of document.querySelectorAll('dialog.hoja')) { d.querySelector('.cerrar').onclick = () => d.close(); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
comprobar();
}
