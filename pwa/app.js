'use strict';
const $ = s => document.querySelector(s);
const form = $('#formulario');
const CAMPOS = ['nombre','mac','procesador','ramTotal','dimms','discoTotal','discoTecnologia','monitorDim','monitorTipo','monitorConexion','serie','ubicacion'];

const leer = (k, def = null) => { try { const v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch { return def; } };
const escribir = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

function avisar(texto, error = false) {
  const a = $('#aviso');
  a.textContent = texto; a.className = error ? 'error' : ''; a.hidden = false;
}

/* ---------- Recinto: se solicita solo la primera vez ---------- */
function iniciarRecinto() {
  const guardado = leer('recinto');
  if (guardado) { $('#recintoActual').textContent = 'UTESA · ' + guardado; return; }
  const dlg = $('#dlgRecinto'), sel = $('#selRecinto');
  CONFIG.RECINTOS.forEach(r => sel.add(new Option(r, r)));
  dlg.addEventListener('cancel', e => e.preventDefault());
  dlg.addEventListener('close', () => { if (!leer('recinto')) dlg.showModal(); });
  $('#formRecinto').addEventListener('submit', e => {
    e.preventDefault();
    if (!sel.value) return;
    if (!escribir('recinto', sel.value)) { alert('El navegador no permite guardar datos. No use modo incógnito.'); return; }
    $('#recintoActual').textContent = 'UTESA · ' + sel.value;
    dlg.close();
    navigator.storage?.persist?.();
  });
  dlg.showModal();
}

/* ---------- Datos del equipo ---------- */
function llenar(d) {
  CAMPOS.forEach(c => { if (d[c] !== undefined && d[c] !== '') form.elements[c].value = d[c]; });
  if (d.fechaLectura) $('#fechaLectura').textContent = 'Última lectura del recolector: ' + d.fechaLectura;
}
const valores = () => Object.fromEntries(CAMPOS.map(c => [c, form.elements[c].value.trim()]));

function aplicarLectura(d) {
  if (!d || !d.mac) throw new Error('sin MAC');
  const previo = leer('equipo', {});
  const mismo = previo.mac === d.mac;
  form.reset();
  if (mismo) llenar(previo);           // conserva ubicación y tipo de monitor
  llenar(d);
  escribir('equipo', { ...valores(), fechaLectura: d.fechaLectura });
  avisar('Datos del equipo cargados. Revise, complete lo que falte y guarde.');
}

function leerHash() {
  const m = location.hash.match(/^#hw=([A-Za-z0-9_-]+)/);
  if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const bin = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'));
    aplicarLectura(JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))));
  } catch { avisar('No se pudieron leer los datos del recolector.', true); }
}

$('#archivo').addEventListener('change', async e => {
  const f = e.target.files[0];
  if (!f) return;
  try { aplicarLectura(JSON.parse((await f.text()).replace(/^﻿/, ''))); }
  catch { avisar('Archivo no válido.', true); }
  e.target.value = '';
});

/* ---------- Envío (con cola sin conexión) ---------- */
let enviando = false;
async function enviarPendientes() {
  if (enviando) return;
  let cola = leer('cola', []);
  if (!cola.length) { pintarEstado(); return; }
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(CONFIG.API_URL)) { avisar('Falta configurar la URL /exec en config.js.', true); return; }
  enviando = true; $('#btnGuardar').disabled = true;
  try {
    while ((cola = leer('cola', [])).length) {
      const item = cola[0];
      // text/plain evita la verificación CORS previa, que Apps Script no admite
      const r = await fetch(CONFIG.API_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ token: CONFIG.TOKEN, datos: item })
      });
      const res = await r.json();
      escribir('cola', leer('cola', []).filter(x => x.id !== item.id));
      if (!res.ok) { avisar('Google Sheets rechazó el registro: ' + res.error, true); break; }
      avisar(`Equipo ${res.accion} en Google Sheets.` + (res.cambios ? ` Cambios detectados: ${res.cambios}.` : ''));
    }
  } catch {
    avisar('No se pudo confirmar el envío. Quedó pendiente y se reintentará.', true);
  } finally {
    enviando = false; $('#btnGuardar').disabled = false; pintarEstado();
  }
}
function pintarEstado() {
  const n = leer('cola', []).length;
  $('#estado').textContent = n ? `Registros pendientes de envío: ${n}` : '';
}

form.addEventListener('submit', e => {
  e.preventDefault();
  const recinto = leer('recinto');
  if (!recinto) return;
  const d = valores();
  d.mac = d.mac.toUpperCase().replace(/-/g, ':');
  escribir('equipo', { ...leer('equipo', {}), ...d });
  const cola = leer('cola', []).filter(x => x.mac !== d.mac);
  cola.push({ ...d, recinto, id: Date.now() + '-' + Math.random() });
  if (!escribir('cola', cola)) { avisar('No se pudo guardar localmente.', true); return; }
  enviarPendientes();
});

/* ---------- PWA ---------- */
let promptInstalar;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptInstalar = e; $('#btnInstalar').hidden = false; });
$('#btnInstalar').addEventListener('click', async () => { await promptInstalar?.prompt(); $('#btnInstalar').hidden = true; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
addEventListener('online', enviarPendientes);
addEventListener('hashchange', leerHash);

llenar(leer('equipo', {}));
leerHash();
iniciarRecinto();
enviarPendientes();
