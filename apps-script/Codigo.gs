/** Auditoria de equipos UTESA - Backend (Google Apps Script) */
const SHEET_ID = '1eHqLTE1qCj1II8c4c8pIjzTd3vmOdJMPeFECaNAXAH8';
const SHEET_GID = 0;
const HOJA_HISTORIAL = 'HISTORIAL';
const TOKEN = 'CAMBIE-ESTA-CLAVE'; // Debe ser igual en pwa/config.js y recolector/config.json

// [campo, encabezado, alias aceptados, se registra en historial]
const COLUMNAS = [
  ['nombre',          'NOMBRE COMPUTADORA',  [], true],
  ['mac',             'MACADDRESS',          ['MAC ADDRESS'], false],
  ['procesador',      'PROCESADOR',          [], true],
  ['ramTotal',        'RAM TOTAL',           [], true],
  ['dimms',           'CANTIDAD DE DIMM',    [], true],
  ['discoTotal',      'DISCO ESPACIO TOTAL', [], true],
  ['discoTecnologia', 'DISCO TECNOLOGIA',    [], true],
  ['monitorDim',      'MONITOR DIMENSIONES', ['MOTINOR DIMENSIONES'], true],
  ['monitorTipo',     'MONITOR TIPO',        [], true],
  ['ubicacion',       'UBICACION',           [], true],
  ['recinto',         'RECINTO',             [], true],
  ['monitorConexion', 'MONITOR CONEXION',    [], true],
  ['serie',           'NUMERO DE SERIE',     [], true],
  ['fechaRegistro',   'FECHA REGISTRO',      [], false],
  ['ultimaAuditoria', 'ULTIMA AUDITORIA',    [], false]
];

/** Ejecutar UNA vez desde el editor para autorizar y preparar la hoja. */
function configurar() {
  const hoja = obtenerHoja_();
  prepararEncabezados_(hoja);
  obtenerHistorial_(hoja.getParent());
}

function doGet() {
  return json_({ ok: true, servicio: 'Auditoria UTESA' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const req = JSON.parse(e.postData.contents);
    if (req.token !== TOKEN) return json_({ ok: false, error: 'Clave no autorizada' });
    const d = req.datos || {};
    d.mac = normalizarMac_(d.mac);
    if (!d.mac) return json_({ ok: false, error: 'MAC address invalida' });
    lock.waitLock(20000);
    return json_(guardar_(d));
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function guardar_(d) {
  const hoja = obtenerHoja_();
  const col = prepararEncabezados_(hoja);
  const ultima = hoja.getLastRow();
  let fila = 0;
  if (ultima > 1) {
    const macs = hoja.getRange(2, col.mac, ultima - 1, 1).getDisplayValues();
    for (let i = 0; i < macs.length; i++) {
      if (normalizarMac_(macs[i][0]) === d.mac) { fila = i + 2; break; }
    }
  }
  const nuevo = !fila;
  if (nuevo && (!limpiar_(d.recinto) || !limpiar_(d.ubicacion) || !limpiar_(d.nombre))) {
    return { ok: false, error: 'Equipo no registrado: registrelo primero desde la aplicacion (nombre, recinto y ubicacion).' };
  }
  const ahora = Utilities.formatDate(new Date(), 'America/Santo_Domingo', 'yyyy-MM-dd HH:mm:ss');
  if (nuevo) fila = Math.max(ultima, 1) + 1;
  const anchura = hoja.getLastColumn();
  const actual = nuevo ? new Array(anchura).fill('') : hoja.getRange(fila, 1, 1, anchura).getDisplayValues()[0];
  d.fechaRegistro = nuevo ? ahora : '';
  d.ultimaAuditoria = ahora;
  const cambios = [];

  COLUMNAS.forEach(function (c) {
    const campo = c[0], encabezado = c[1], auditar = c[3];
    const valor = limpiar_(d[campo]);
    if (!valor) return; // un dato vacio nunca borra uno existente
    const anterior = String(actual[col[campo] - 1] || '').trim();
    if (anterior === valor) return;
    if (!nuevo && auditar) cambios.push([ahora, d.mac, '', encabezado, anterior, valor]);
    const celda = hoja.getRange(fila, col[campo]);
    celda.setNumberFormat('@').setValue(/^[=+\-@]/.test(valor) ? "'" + valor : valor);
    actual[col[campo] - 1] = valor;
  });

  const nombre = actual[col.nombre - 1];
  const filas = nuevo
    ? [[ahora, d.mac, nombre, 'ALTA DE EQUIPO', '', 'Registrado']]
    : cambios.map(function (x) { x[2] = nombre; return x; });
  if (filas.length) {
    const h = obtenerHistorial_(hoja.getParent());
    const seguras = filas.map(function (f) {
      return f.map(function (v) { v = String(v); return /^[=+\-@]/.test(v) ? "'" + v : v; });
    });
    h.getRange(h.getLastRow() + 1, 1, seguras.length, 6).setNumberFormat('@').setValues(seguras);
  }
  return { ok: true, accion: nuevo ? 'registrado' : 'actualizado', cambios: cambios.length };
}

function obtenerHoja_() {
  const libro = SpreadsheetApp.openById(SHEET_ID);
  const hojas = libro.getSheets();
  return hojas.filter(function (h) { return h.getSheetId() === SHEET_GID; })[0] || hojas[0];
}

/** Ubica cada columna por su encabezado y agrega al final las que falten. */
function prepararEncabezados_(hoja) {
  const n = hoja.getLastColumn();
  const actuales = n ? hoja.getRange(1, 1, 1, n).getDisplayValues()[0].map(norm_) : [];
  const col = {};
  COLUMNAS.forEach(function (c) {
    const nombres = [c[1]].concat(c[2]).map(norm_);
    let i = actuales.findIndex(function (a) { return nombres.indexOf(a) >= 0; });
    if (i < 0) {
      actuales.push(norm_(c[1]));
      i = actuales.length - 1;
      hoja.getRange(1, i + 1).setValue(c[1]).setFontWeight('bold');
    }
    col[c[0]] = i + 1;
  });
  hoja.setFrozenRows(1);
  return col;
}

function obtenerHistorial_(libro) {
  let h = libro.getSheetByName(HOJA_HISTORIAL);
  if (!h) {
    h = libro.insertSheet(HOJA_HISTORIAL);
    h.appendRow(['FECHA', 'MACADDRESS', 'NOMBRE COMPUTADORA', 'CAMPO', 'VALOR ANTERIOR', 'VALOR NUEVO']);
    h.getRange(1, 1, 1, 6).setFontWeight('bold');
    h.setFrozenRows(1);
  }
  return h;
}

function norm_(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
}
function normalizarMac_(s) {
  const h = String(s || '').replace(/[^0-9a-f]/gi, '').toUpperCase();
  return h.length === 12 && !/^0{12}$/.test(h) ? h.match(/../g).join(':') : '';
}
function limpiar_(v) {
  return String(v === undefined || v === null ? '' : v).trim().slice(0, 500);
}
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
