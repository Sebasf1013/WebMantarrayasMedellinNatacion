/**
 * Escuela de Natación Mantarrayas — Apps Script de la página web (versión 5)
 * Va pegado en la hoja de inscripciones de CADA sede. Hace cinco cosas:
 *  1. Guarda cada inscripción en la pestaña "Inscripciones" y los archivos en Google Drive.
 *  2. Le entrega a la página los horarios, costos y datos de pago, que viven en el Libro Permanente de la sede.
 *  3. Busca el nivel que le corresponde a un alumno antiguo (y si ya tenemos sus documentos).
 *  4. Cuenta los cupos por horario y no deja pasar del máximo.
 *  5. Permite a los administradores (pestaña "Usuarios" del Libro Permanente) editar horarios, costos y datos.
 *
 * SOLO HAY QUE LLENAR CONFIG_APP (abajo). Todo lo demás se configura desde la página (botón Administrador)
 * o en las pestañas Web_Horarios, Web_Costos y Web_General del Libro Permanente.
 */

// ===================== LLENA ESTO =====================
const CONFIG_APP = {
  id: '',                // ID o link del libro "CONFIGURACIÓN APP MANTARRAYAS"
  pestana: 'Aranjuez'    // 'Aranjuez' en la hoja de Aranjuez · 'Bello' en la hoja de Bello
};
// ======================================================

// Hojas adicionales con inscritos de periodos anteriores (opcional). Las pestañas de ESTA hoja se incluyen solas.
const FUENTES_EXTRA = [
  // { url: 'https://docs.google.com/spreadsheets/d/XXXX/edit', pestana: '' },
];

const HOJA = 'Inscripciones';
const CARPETA = 'Inscripciones Mantarrayas';   // en Drive se crea una carpeta por sede
const AVISAR_POR_CORREO = true;
const CACHE_MINUTOS = 60;                      // memoria de la lista de alumnos antiguos
const ESTADOS_SIN_CUPO = ['retirado', 'anulado', 'cancelado', 'no asistio'];
const T_HORARIOS = 'Web_Horarios', T_COSTOS = 'Web_Costos', T_GENERAL = 'Web_General';

// Columnas de la pestaña "Inscripciones". Los datos se escriben buscando el NOMBRE de la columna,
// así que puedes agregar, mover o reordenar columnas sin dañar nada (no cambies estos nombres).
const COLUMNAS = [
  'Fecha', 'Periodo', 'Sede', 'Nivel', 'Horario', 'Abreviación', 'Primera vez este año', 'Tipo de alumno',
  'Tipo de documento', 'Documento', 'Nombres', 'Apellidos', 'Fecha de nacimiento', 'Edad', 'Género', 'Barrio',
  'Acudiente', 'Parentesco', 'WhatsApp', 'Correo', 'EPS / Sisbén', 'Condición médica o neurodivergencia',
  'Grupo poblacional', 'Comuna',
  'Cómo se enteró', 'Acepta términos', 'Autoriza datos',
  'Documento (archivo)', 'Certificado EPS (archivo)', 'Fecha certificado EPS', 'Comprobante de pago (archivo)',
  'Pago inicial', 'Cuánto pagó', 'Cuánto debe', 'Estado', 'Nivel que pasa', 'Observaciones'
];
// Otros nombres aceptados para algunas columnas (por si cambian los encabezados)
const ALIAS = {
  'Primera vez este año': ['primera vez', 'es el primer nivel que hace con nosotros este ano?'],
  'Condición médica o neurodivergencia': ['condicion medica'],
  'Documento': ['numero de identidad del alumno', 'numero de documento'],
  'Abreviación': ['abreviacion', 'siglas', 'siglas del nivel'],
  'Cuánto pagó': ['cuanto pago'], 'Cuánto debe': ['cuanto debe'],
  'Grupo poblacional': ['grupo poblacional del alumno'], 'Comuna': ['comuna donde vive el alumno']
};

const NIVELES = ['Pulpitos', 'Pingüinos', 'Ranas', 'Tiburones',
  'Nivel 1', 'Nivel 2', 'Nivel 3', 'Nivel 4', 'Nivel 5', 'Nivel 6', 'Nivel 7', 'Nivel 8',
  'Adultos 0', 'Adultos 1', 'Adultos 2', 'Adultos 3', 'Adultos 4', 'Adultos 5', 'Adultos 6', 'Adultos 7', 'Adultos 8',
  'Hidroaeróbicos'];
const ORDEN_NINOS = NIVELES.slice(0, 12);

/* ============================== ENTRADAS ============================== */
function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.accion === 'config') { const c = leerConfig_(); c.conteo = contarCupos_(obtenerHoja_(), c.periodo); return json_({ ok: true, config: c }); }
    if (p.accion === 'buscar') return json_(buscarNivel_(p));
    if (p.accion === 'cupos') return json_({ ok: true, conteo: contarCupos_(obtenerHoja_(), p.periodo || leerConfig_().periodo) });
    return json_({ ok: true, mensaje: 'Página Mantarrayas — sede ' + CONFIG_APP.pestana + ' activa' });
  } catch (err) { return json_({ ok: false, error: String(err.message || err) }); }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.accion === 'login') return json_(login_(d));
    if (d.accion === 'admin') return json_(adminDatos_(d));
    if (d.accion === 'guardar') return json_(guardar_(d));
    return json_(inscribir_(d));
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  } finally { lock.releaseLock(); }
}

/* ============================== INSCRIPCIÓN ============================== */
function inscribir_(d) {
  const cfg = leerConfig_(), hoja = obtenerHoja_();
  const fila_h = cfg.horarios.find(h => h.nivel === d.nivel && h.horario === d.horario);
  const sinHorario = /confirmar/i.test(d.horario || '');
  if (!fila_h && !sinHorario) return { ok: false, error: 'El horario ' + d.nivel + ' — ' + d.horario + ' ya no está disponible. Elige otro.' };

  // Cupos (con el máximo que está en Web_Horarios, no el que diga la página)
  if (fila_h && fila_h.cupo > 0) {
    const usados = contarCupos_(hoja, cfg.periodo)[clave_(d.nivel, d.horario)] || 0;
    if (usados >= fila_h.cupo) return { ok: false, lleno: true, error: 'Cupo lleno para ' + d.nivel + ' — ' + d.horario };
  }

  const antiguo = d.tipo === 'volvio' || d.tipo === 'este_anio';
  const f = d.files || {};
  const carpeta = obtenerCarpeta_(d, cfg.periodo);
  const hoy = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');

  // Documentos: los que suba ahora, o (para antiguos verificados) los que ya teníamos
  let docLink = f.f_doc ? guardarArchivo_(carpeta, f.f_doc, 'documento') : '';
  let epsLink = f.f_eps ? guardarArchivo_(carpeta, f.f_eps, 'eps') : '';
  let epsFecha = f.f_eps ? hoy : '';
  if (antiguo && (!docLink || !epsLink)) {
    const r = registroVerificado_(d);
    if (r) {
      if (!docLink && r.dl) docLink = r.dl;
      if (!epsLink && r.el && mismoSemestre_(r.ef, hoy)) { epsLink = r.el; epsFecha = r.ef; }
    }
  }
  const pagoLink = f.f_pago ? guardarArchivo_(carpeta, f.f_pago, 'comprobante') : '';

  const fila = {
    'Fecha': new Date(), 'Periodo': cfg.periodo, 'Sede': d.sedeNombre, 'Nivel': d.nivel, 'Horario': d.horario,
    'Abreviación': fila_h ? fila_h.abrev : '', 'Primera vez este año': d.tipo === 'este_anio' ? 'No' : 'Sí',
    'Tipo de alumno': antiguo ? 'Antiguo' : 'Nuevo', 'Tipo de documento': d.tipoDoc, 'Documento': "'" + d.documento,
    'Nombres': d.nombres, 'Apellidos': d.apellidos, 'Fecha de nacimiento': d.nacimiento, 'Edad': d.edad,
    'Género': d.genero, 'Barrio': d.barrio, 'Acudiente': d.acudiente, 'Parentesco': d.parentesco,
    'WhatsApp': "'" + soloDigitos_(d.whatsapp), 'Correo': d.correo, 'EPS / Sisbén': d.eps,
    'Condición médica o neurodivergencia': d.salud, 'Grupo poblacional': d.grupo || '', 'Comuna': d.comuna || '', 'Cómo se enteró': d.fuente,
    'Acepta términos': d.terminos, 'Autoriza datos': d.datos,
    'Documento (archivo)': docLink || 'Pendiente', 'Certificado EPS (archivo)': epsLink || 'Pendiente',
    'Fecha certificado EPS': epsFecha, 'Comprobante de pago (archivo)': pagoLink, 'Estado': 'Pendiente de verificar'
  };
  escribirFila_(hoja, fila);

  if (AVISAR_POR_CORREO) try {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
      'Nueva inscripción ' + d.sedeNombre + ': ' + d.nombres + ' ' + d.apellidos + ' — ' + d.nivel,
      d.sedeNombre + '\n' + d.nivel + ' · ' + d.horario + '\nAcudiente: ' + d.acudiente + '\nWhatsApp: ' + d.whatsapp);
  } catch (errCorreo) {}
  return { ok: true };
}

function escribirFila_(hoja, fila) {
  const enc = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0];
  const mapa = {};
  Object.keys(fila).forEach(k => {
    mapa[norm_(k)] = fila[k];
    (ALIAS[k] || []).forEach(a => { if (!(a in mapa)) mapa[a] = fila[k]; });
  });
  hoja.appendRow(enc.map(h => { const k = norm_(h); return k in mapa ? mapa[k] : ''; }));
}

/* ============================== CONFIGURACIÓN (Libro Permanente) ============================== */
function libroConfig_() {
  if (!CONFIG_APP.id) throw new Error('Falta CONFIG_APP.id en el Apps Script');
  const sh = SpreadsheetApp.openById(idDe_(CONFIG_APP.id)).getSheetByName(CONFIG_APP.pestana);
  if (!sh) throw new Error('No existe la pestaña "' + CONFIG_APP.pestana + '" en CONFIGURACIÓN APP');
  return sh.getDataRange().getValues();
}

function libroPermanente_() {
  const datos = libroConfig_();
  for (let r = 0; r < Math.min(datos.length, 5); r++)
    for (let c = 0; c < datos[r].length; c++)
      if (norm_(datos[r][c]).indexOf('libro permanente') === 0) {
        for (let k = c + 1; k < datos[r].length; k++) if (idDe_(datos[r][k])) return SpreadsheetApp.openById(idDe_(datos[r][k]));
      }
  throw new Error('No encontré "LIBRO PERMANENTE" en CONFIGURACIÓN APP');
}

function leerConfig_() {
  const cache = CacheService.getScriptCache(), key = 'cfg_' + CONFIG_APP.pestana;
  const c = cache.get(key);
  if (c) return JSON.parse(c);
  const libro = libroPermanente_();
  asegurarHojasWeb_(libro);
  const cfg = { sede: CONFIG_APP.pestana, horarios: [], costos: [], niveles: NIVELES };

  tabla_(libro.getSheetByName(T_HORARIOS)).forEach(r => {
    const nivel = nivelDe_(r['nivel']), dia = String(r['dia'] || '').trim(), hora = String(r['hora'] || '').trim();
    if (!nivel || !dia || !hora || /^no/.test(norm_(r['activo']))) return;
    const horario = dia + ' ' + hora;
    cfg.horarios.push({ nivel: nivel, horario: horario, abrev: String(r['abreviacion'] || '').trim() || abrev_(nivel, dia, hora), cupo: Number(r['cupo'] || 0) });
  });
  tabla_(libro.getSheetByName(T_COSTOS)).forEach(r => {
    const prog = String(r['programa'] || '').trim(); if (!prog) return;
    cfg.costos.push({ programa: /general/i.test(prog) ? 'General' : (nivelDe_(prog) || prog),
      inscripcion: num_(r['inscripcion']), nivel: num_(r['valor del nivel']), nota: String(r['nota'] || '') });
  });
  const g = {};
  tabla_(libro.getSheetByName(T_GENERAL)).forEach(r => { g[norm_(r['dato'])] = String(r['valor'] == null ? '' : r['valor']).trim(); });
  const gv = k => { const key2 = Object.keys(g).find(x => x.indexOf(k) === 0); return key2 ? g[key2] : ''; };
  cfg.periodo = gv('periodo') || '';
  cfg.pago = { banco: gv('banco'), cuenta: gv('numero de cuenta'), llave: gv('llave'), titular: gv('titular'), qr: qrUrl_(gv('qr')) };
  cfg.grupo = gv('grupo de whatsapp');
  cfg.implementos = gv('implementos').split(/\n|;/).map(s => s.trim()).filter(Boolean);
  cfg.pedirTodos = /^s/i.test(norm_(gv('pedir documento')));
  cfg.avisar = num_(gv('avisar')) || 3;

  cache.put(key, JSON.stringify(cfg), 300);   // 5 minutos
  return cfg;
}

// Lee una pestaña como lista de objetos (claves = encabezados normalizados)
function tabla_(sh) {
  if (!sh) return [];
  const v = sh.getDataRange().getValues(), h = v[0].map(x => norm_(x).replace(/\s*\(.*\)$/, ''));
  return v.slice(1).map(fila => { const o = {}; h.forEach((k, i) => o[k] = fila[i]); return o; });
}

function asegurarHojasWeb_(libro) {
  const esBello = /bello/i.test(CONFIG_APP.pestana);
  const crear = (nombre, filas, anchos) => {
    if (libro.getSheetByName(nombre)) return;
    const sh = libro.insertSheet(nombre);
    sh.getRange(1, 1, filas.length, filas[0].length).setValues(filas);
    sh.getRange(1, 1, 1, filas[0].length).setFontWeight('bold').setBackground('#13307a').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    (anchos || []).forEach((w, i) => sh.setColumnWidth(i + 1, w));
  };
  const H = (n, d, h, cupo) => [n, d, h + ':00 p. m.', '', cupo || ((n === 'Pulpitos' || n === 'Pingüinos') ? 8 : 10), 'Sí'];
  const S = 'Sábados', D = 'Domingos';
  const horarios = [['Nivel', 'Día', 'Hora', 'Abreviación (automática si la dejas vacía)', 'Cupo', 'Activo (Sí/No)']];
  ['Pulpitos', 'Pingüinos', 'Ranas', 'Tiburones', 'Nivel 1'].forEach(n => [[S, 1], [S, 2], [D, 1], [D, 2]].forEach(x => horarios.push(H(n, x[0], x[1]))));
  [['Nivel 2', [[S, 3], [D, 3]]], ['Nivel 3', [[S, 3], [D, 3]]], ['Nivel 4', [[D, 3]]],
   ['Adultos 0', [[S, 3], [D, 3]]], ['Adultos 1', [[S, 3], [D, 3]]], ['Adultos 2', [[S, 3], [D, 3]]], ['Adultos 3', [[S, 3], [D, 3]]],
   ['Adultos 4', [[S, 3]]], ['Adultos 5', [[S, 3]]], ['Hidroaeróbicos', [[D, 3]]]
  ].forEach(([n, xs]) => xs.forEach(x => horarios.push(H(n, x[0], x[1]))));
  crear(T_HORARIOS, horarios, [140, 110, 110, 260, 70, 110]);

  crear(T_COSTOS, [['Programa', 'Inscripción', 'Valor del nivel', 'Nota'],
    ['General', 30000, 130000, 'Aplica a todos los niveles que no tengan fila propia'],
    ['Hidroaeróbicos', 0, 80000, 'No paga inscripción']], [160, 110, 130, 320]);

  const grupo = 'https://chat.whatsapp.com/JcNUyGn8QDjCKagtJBSHag';
  crear(T_GENERAL, [['Dato', 'Valor'],
    ['Periodo', '2027-1'],
    ['Banco', esBello ? 'PENDIENTE' : 'Bancolombia — Cuenta de ahorros'],
    ['Número de cuenta', esBello ? 'PENDIENTE' : '377-000071-69'],
    ['Llave', esBello ? '' : '@mantarrayasaranj'],
    ['Titular', esBello ? 'Juan Camilo Toro' : 'Juan Sebastián Fajardo'],
    ['QR de pago (link de Drive o nombre del archivo)', esBello ? '' : 'qr-aranjuez.jpg'],
    ['Grupo de WhatsApp', grupo],
    ['Implementos (uno por línea)', 'Traje de baño de licra\nGorro de natación\nChanclas\nGafas (opcional)'],
    ['Pedir documento y EPS a todos (Sí/No)', 'Sí'],
    ['Avisar cuando queden (cupos)', 3]], [300, 420]);
}

/* ============================== ADMINISTRADORES ============================== */
function login_(d) {
  const cache = CacheService.getScriptCache(), u = norm_(d.usuario), kFail = 'fail_' + CONFIG_APP.pestana + '_' + u;
  const fallos = Number(cache.get(kFail) || 0);
  if (fallos >= 5) return { ok: false, error: 'Demasiados intentos. Espera 15 minutos.' };
  const sh = libroPermanente_().getSheets().find(s => norm_(s.getName()) === 'usuarios');
  if (!sh) return { ok: false, error: 'No encontré la pestaña Usuarios en el Libro Permanente' };
  const ok = tabla_(sh).some(r => norm_(r['usuario']) === u && String(r['contrasena']).trim() === String(d.clave || '').trim()
    && /^s/.test(norm_(r['activo'])) && norm_(r['rol']).indexOf('administrador') >= 0);
  if (!ok) { cache.put(kFail, String(fallos + 1), 900); return { ok: false, error: 'Usuario o contraseña incorrectos, o sin rol de Administrador.' }; }
  cache.remove(kFail);
  const token = Utilities.getUuid();
  cache.put('tok_' + token, JSON.stringify({ u: d.usuario, sede: CONFIG_APP.pestana }), 3 * 3600);
  return Object.assign({ token: token }, adminDatos_({ token: token }));
}

function sesion_(token) {
  const s = token && CacheService.getScriptCache().get('tok_' + token);
  if (!s) throw new Error('La sesión venció. Vuelve a entrar.');
  return JSON.parse(s);
}

function adminDatos_(d) {
  sesion_(d.token);
  const libro = libroPermanente_(); asegurarHojasWeb_(libro);
  const valores = n => { const sh = libro.getSheetByName(n); return sh ? sh.getDataRange().getDisplayValues() : []; };
  const cfg = leerConfig_();
  return { ok: true, sede: CONFIG_APP.pestana, horarios: valores(T_HORARIOS), costos: valores(T_COSTOS), general: valores(T_GENERAL),
    conteo: contarCupos_(obtenerHoja_(), cfg.periodo), periodo: cfg.periodo, niveles: NIVELES,
    urlLibro: libro.getUrl(), urlInscripciones: SpreadsheetApp.getActiveSpreadsheet().getUrl() };
}

function guardar_(d) {
  const s = sesion_(d.token);
  const nombre = { horarios: T_HORARIOS, costos: T_COSTOS, general: T_GENERAL }[d.seccion];
  if (!nombre || !Array.isArray(d.filas) || !d.filas.length) throw new Error('Datos incompletos');
  const sh = libroPermanente_().getSheetByName(nombre);
  const ancho = sh.getLastColumn(), filas = d.filas.map(f => Array.from({ length: ancho }, (_, i) => f[i] == null ? '' : f[i]));
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, ancho).clearContent();
  sh.getRange(2, 1, filas.length, ancho).setValues(filas);
  CacheService.getScriptCache().remove('cfg_' + CONFIG_APP.pestana);
  Logger.log('Cambio en ' + nombre + ' por ' + s.u);
  return adminDatos_(d);
}

/* ============================== CUPOS ============================== */
function contarCupos_(hoja, periodo) {
  const datos = hoja.getDataRange().getValues();
  const h = datos[0].map(x => norm_(x));
  const iN = h.indexOf('nivel'), iH = h.indexOf('horario'), iP = h.indexOf('periodo'), iE = h.indexOf('estado');
  const conteo = {};
  for (let r = 1; r < datos.length; r++) {
    const fila = datos[r];
    if (!fila[iN] || !fila[iH]) continue;
    if (periodo && iP >= 0 && String(fila[iP]).trim() !== String(periodo).trim()) continue;
    if (iE >= 0 && ESTADOS_SIN_CUPO.indexOf(norm_(fila[iE])) >= 0) continue;
    const k = clave_(fila[iN], fila[iH]);
    conteo[k] = (conteo[k] || 0) + 1;
  }
  return conteo;
}

/* ============================== ALUMNOS ANTIGUOS ============================== */
// Responde SOLO niveles y si ya tenemos sus documentos (nunca nombres, links ni datos).
function buscarNivel_(p) {
  const r = buscarRegistro_(p);
  if (r === null) return { ok: true, encontrado: false };
  if (r === false) return { ok: true, encontrado: true, verificado: false };
  const hoy = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return { ok: true, encontrado: true, verificado: true, niveles: r.v, evaluado: r.e, tieneDoc: !!r.dl, epsVigente: !!(r.el && mismoSemestre_(r.ef, hoy)) };
}

// null = no existe · false = existe pero no coincide la verificación · objeto = registro verificado
function buscarRegistro_(p) {
  const idx = indice_();
  const doc = soloDigitos_(p.documento), nac = fecha_(p.nacimiento), tel = ultimos10_(p.whatsapp);
  const nombre = norm_((p.nombres || '') + ' ' + (p.apellidos || '')).split(' ').filter(Boolean);
  const cand = p.modo === 'nombre'
    ? (nombre.length >= 2 ? idx.filter(r => nombre.every(t => r.n.indexOf(t) >= 0)) : [])
    : idx.filter(r => doc && r.d === doc);
  if (!cand.length) return null;
  const ver = cand.filter(r => (r.f && nac && r.f === nac) || (!r.f && tel && r.t.indexOf(tel) >= 0));
  return ver.length ? ver[ver.length - 1] : false;
}
function registroVerificado_(d) {
  const r = buscarRegistro_({ modo: 'documento', documento: d.documento, nacimiento: d.nacimiento, whatsapp: d.whatsapp });
  return r || null;
}

function indice_() {
  const cache = CacheService.getScriptCache(), base = 'idx_' + CONFIG_APP.pestana;
  const n = Number(cache.get(base + '_n') || 0);
  if (n) {
    const partes = cache.getAll(Array.from({ length: n }, (_, i) => base + '_' + i));
    if (Object.keys(partes).length === n) try { return JSON.parse(Array.from({ length: n }, (_, i) => partes[base + '_' + i]).join('')); } catch (e) {}
  }
  const porDoc = {};
  cargarRegistros_().forEach(r => {
    const a = porDoc[r.doc] || { d: r.doc, t: [], dl: '', el: '', ef: '' };
    a.n = r.nombre || a.n || '';
    a.f = r.nac || a.f || '';
    if (r.tel && a.t.indexOf(r.tel) < 0) a.t.push(r.tel);
    if (r.docLink) a.dl = r.docLink;
    if (r.epsLink) { a.el = r.epsLink; a.ef = r.epsFecha || a.ef; }
    a.v = r.niveles; a.e = r.evaluado;
    delete porDoc[r.doc]; porDoc[r.doc] = a;
  });
  const idx = Object.keys(porDoc).map(k => porDoc[k]);
  try {
    const txt = JSON.stringify(idx), trozo = 90000, obj = {}, partes = Math.ceil(txt.length / trozo);
    for (let i = 0; i < partes; i++) obj[base + '_' + i] = txt.slice(i * trozo, (i + 1) * trozo);
    obj[base + '_n'] = String(partes);
    cache.putAll(obj, Math.min(CACHE_MINUTOS, 360) * 60);
  } catch (e) {}
  return idx;
}

function fuentes_() {
  const lista = [], ids = {};
  const datos = libroConfig_();
  let fh = -1, cCiclo = -1, cId = -1;
  for (let r = 0; r < Math.min(datos.length, 15) && fh < 0; r++) {
    const h = datos[r].map(x => norm_(x));
    cId = h.findIndex(x => x.indexOf('id libro') >= 0); cCiclo = h.indexOf('ciclo');
    if (cId >= 0) fh = r;
  }
  if (fh >= 0) for (let r = fh + 1; r < datos.length; r++) {
    const id = idDe_(datos[r][cId]);
    if (id) { lista.push({ id: id, nombre: cCiclo >= 0 ? String(datos[r][cCiclo]) : id, pestana: '' }); ids[id] = 1; }
  }
  FUENTES_EXTRA.forEach(f => { const id = idDe_(f.url); lista.push({ id: id, nombre: f.pestana || id, pestana: f.pestana || '' }); ids[id] = 1; });
  const propia = SpreadsheetApp.getActiveSpreadsheet();
  if (!ids[propia.getId()]) {
    const hojas = propia.getSheets().map(s => s.getName()).filter(n => n !== HOJA);
    hojas.concat([HOJA]).forEach(n => lista.push({ id: propia.getId(), nombre: 'Esta hoja / ' + n, pestana: n }));
  }
  return lista;
}

function tablaInscritos_(libro, pestana) {
  const hojas = pestana ? [libro.getSheetByName(pestana)].filter(Boolean) : libro.getSheets();
  for (const sh of hojas) {
    const datos = sh.getDataRange().getValues();
    for (let r = 0; r < Math.min(datos.length, 5); r++) {
      const c = columnas_(datos[r]);
      if (c.doc >= 0 && c.nivel >= 0) return { hoja: sh, datos: datos.slice(r), c: c };
    }
  }
  return null;
}

function cargarRegistros_() {
  const out = [], libros = {};
  fuentes_().forEach(fu => {
    let t;
    try { libros[fu.id] = libros[fu.id] || SpreadsheetApp.openById(fu.id); t = tablaInscritos_(libros[fu.id], fu.pestana); } catch (e) { return; }
    if (!t) return;
    const datos = t.datos, c = t.c;
    for (let r = 1; r < datos.length; r++) {
      const f = datos[r], doc = soloDigitos_(f[c.doc]), actual = nivelDe_(f[c.nivel]);
      if (!doc || !actual) continue;
      const pasaTxt = c.pasa >= 0 ? String(f[c.pasa] || '').trim() : '';
      const pasa = nivelDe_(pasaTxt);
      let niveles, evaluado;
      if (pasa) { niveles = [pasa]; evaluado = true; }
      else if (pasaTxt) { niveles = [actual]; evaluado = true; }
      else { niveles = [actual, siguiente_(actual)].filter((x, i, a) => x && a.indexOf(x) === i); evaluado = false; }
      const link = i => { const v = i >= 0 ? String(f[i] || '').trim() : ''; return /^https?:/.test(v) ? v : ''; };
      const epsLink = link(c.archEps);
      out.push({
        doc: doc, nombre: norm_((c.nom >= 0 ? f[c.nom] : '') + ' ' + (c.ape >= 0 ? f[c.ape] : '')),
        nac: c.nac >= 0 ? fecha_(f[c.nac]) : '', tel: c.tel >= 0 ? ultimos10_(f[c.tel]) : '',
        niveles: niveles, evaluado: evaluado, docLink: link(c.archDoc), epsLink: epsLink,
        epsFecha: epsLink ? (c.fechaEps >= 0 && fecha_(f[c.fechaEps])) || (c.fechaFila >= 0 ? fecha_(f[c.fechaFila]) : '') : ''
      });
    }
  });
  return out;
}

function columnas_(fila) {
  const h = fila.map(x => norm_(x)), primero = fn => h.findIndex(fn);
  const archivo = x => x.indexOf('archivo') >= 0 || x.indexOf('cargue') >= 0 || x.indexOf('copia') >= 0;
  return {
    doc: primero(x => (x.indexOf('identidad') >= 0 || x === 'documento' || x.indexOf('numero de documento') >= 0) && !archivo(x)),
    nom: primero(x => x === 'nombres' || x.indexOf('nombre del alumno') >= 0),
    ape: primero(x => x === 'apellidos' || x.indexOf('apellidos del alumno') >= 0),
    nac: primero(x => x.indexOf('nacimiento') >= 0),
    tel: primero(x => x.indexOf('whatsapp') >= 0 || x.indexOf('numero de contacto') >= 0),
    nivel: (() => { const a = primero(x => x.indexOf('nivel a matricular') >= 0); return a >= 0 ? a : primero(x => x === 'nivel'); })(),
    pasa: primero(x => x.indexOf('pasa') >= 0),
    archDoc: primero(x => x.indexOf('documento') >= 0 && archivo(x)),
    archEps: primero(x => x.indexOf('eps') >= 0 && (archivo(x) || x.indexOf('certificado') >= 0) && x.indexOf('fecha') < 0),
    fechaEps: primero(x => x.indexOf('fecha') >= 0 && x.indexOf('eps') >= 0),
    fechaFila: primero(x => x === 'fecha' || x.indexOf('marca temporal') >= 0 || x === 'fecha registro')
  };
}

/* ============================== UTILIDADES ============================== */
function nivelDe_(v) {
  const t = norm_(v);
  if (!t) return '';
  const m = t.match(/(adultos|nivel)\s*(\d+)/);
  const claves = [['pulpito', 'Pulpitos'], ['pinguino', 'Pingüinos'], ['rana', 'Ranas'], ['tiburon', 'Tiburones'], ['hidro', 'Hidroaeróbicos']];
  let mejor = null, pos = 1e9;
  claves.forEach(([k, n]) => { const i = t.indexOf(k); if (i >= 0 && i < pos) { pos = i; mejor = n; } });
  if (m && t.indexOf(m[0]) < pos) return (m[1] === 'adultos' ? 'Adultos ' : 'Nivel ') + Number(m[2]);
  return mejor || '';
}
function siguiente_(n) {
  const a = n.match(/^Adultos (\d+)$/);
  if (a) return Number(a[1]) < 8 ? 'Adultos ' + (Number(a[1]) + 1) : n;
  const i = ORDEN_NINOS.indexOf(n);
  return i >= 0 && i < ORDEN_NINOS.length - 1 ? ORDEN_NINOS[i + 1] : n;
}
function abrev_(nivel, dia, hora) {
  const base = { 'Pulpitos': 'Pu', 'Pingüinos': 'Pi', 'Ranas': 'Ra', 'Tiburones': 'Ti', 'Hidroaeróbicos': 'Hi' }[nivel]
    || (nivel.match(/^Nivel (\d+)/) ? 'N' + nivel.match(/^Nivel (\d+)/)[1] : nivel.match(/^Adultos (\d+)/) ? 'A' + nivel.match(/^Adultos (\d+)/)[1] : nivel.slice(0, 2));
  const h = String(hora).match(/\d+/);
  return base + norm_(dia).charAt(0).toUpperCase() + (h ? Number(h[0]) : '');
}
function qrUrl_(v) {
  const id = /drive\.google\.com/.test(v) && idDe_(v);
  return id ? 'https://drive.google.com/thumbnail?id=' + id + '&sz=w600' : v;
}
function mismoSemestre_(a, b) {
  if (!a || !b) return false;
  const s = x => x.slice(0, 4) + (Number(x.slice(5, 7)) <= 6 ? '-1' : '-2');
  return s(a) === s(b);
}
function norm_(v) { return String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
function num_(v) { return Number(String(v == null ? '' : v).replace(/[^\d]/g, '')) || 0; }
function soloDigitos_(v) { return String(v == null ? '' : v).replace(/\.0$/, '').replace(/\D/g, ''); }
function ultimos10_(v) { const d = soloDigitos_(v); return d.length >= 10 ? d.slice(-10) : d; }
function clave_(nivel, horario) { return String(nivelDe_(nivel) || nivel).trim() + '|' + String(horario).trim(); }
function idDe_(v) { const m = String(v || '').match(/[-\w]{25,}/); return m ? m[0] : ''; }
function fecha_(v) {
  if (!v) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return '';
}

function obtenerHoja_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let hoja = ss.getSheetByName(HOJA);
  if (!hoja) {
    hoja = ss.insertSheet(HOJA);
    hoja.appendRow(COLUMNAS);
    hoja.setFrozenRows(1);
    hoja.getRange(1, 1, 1, COLUMNAS.length).setFontWeight('bold').setBackground('#13307a').setFontColor('#ffffff');
  }
  return hoja;
}
function obtenerCarpeta_(d, periodo) {
  const nombreRaiz = CARPETA + ' - ' + (d.sedeNombre || 'Sin sede');
  const raices = DriveApp.getFoldersByName(nombreRaiz);
  const raiz = raices.hasNext() ? raices.next() : DriveApp.createFolder(nombreRaiz);
  return raiz.createFolder((periodo || '') + ' - ' + d.documento + ' - ' + d.nombres + ' ' + d.apellidos);
}
function guardarArchivo_(carpeta, f, tipo) {
  const blob = Utilities.newBlob(Utilities.base64Decode(f.data), f.type, tipo + ' - ' + f.name);
  return carpeta.createFile(blob).getUrl();
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ============================== HERRAMIENTAS (ejecútalas desde el editor) ============================== */
// 1) probarTodo: revisa la configuración, crea las pestañas Web_ si faltan y muestra qué ciclos leyó.
function probarTodo() {
  try {
    const libro = libroPermanente_();
    asegurarHojasWeb_(libro);
    Logger.log('✓ Libro Permanente: ' + libro.getName() + ' — pestañas Web_Horarios, Web_Costos y Web_General listas');
    const usuarios = libro.getSheets().find(s => norm_(s.getName()) === 'usuarios');
    Logger.log(usuarios ? '✓ Pestaña Usuarios encontrada (' + tabla_(usuarios).filter(r => norm_(r['rol']).indexOf('administrador') >= 0).length + ' administradores)' : '✗ No encontré la pestaña Usuarios');
    CacheService.getScriptCache().remove('cfg_' + CONFIG_APP.pestana);
    const cfg = leerConfig_();
    Logger.log('✓ Periodo ' + cfg.periodo + ' · ' + cfg.horarios.length + ' horarios activos · ' + cfg.costos.length + ' costos');
  } catch (err) { Logger.log('✗ Configuración: ' + err); return; }
  fuentes_().forEach(fu => {
    try {
      const libro = SpreadsheetApp.openById(fu.id), t = tablaInscritos_(libro, fu.pestana);
      if (!t) { Logger.log('· ' + fu.nombre + ': sin columnas de documento y nivel (se omite)'); return; }
      const h = t.datos[0], c = t.c, col = i => i >= 0 ? '"' + String(h[i]).trim().slice(0, 40) + '"' : 'NO ENCONTRADA';
      Logger.log('✓ ' + fu.nombre + ' — ' + libro.getName() + ' / ' + t.hoja.getName() + ' — ' + (t.datos.length - 1) + ' filas' +
        '\n   Documento: ' + col(c.doc) + ' | Nivel: ' + col(c.nivel) + ' | Nivel que pasa: ' + col(c.pasa) +
        '\n   Nacimiento: ' + col(c.nac) + ' | WhatsApp: ' + col(c.tel) + ' | Doc (archivo): ' + col(c.archDoc) + ' | EPS (archivo): ' + col(c.archEps));
    } catch (err) { Logger.log('✗ ' + fu.nombre + ': no pude abrirlo (¿está compartido con esta cuenta?) — ' + err); }
  });
  limpiarCache();
  const idx = indice_();
  Logger.log('Alumnos distintos: ' + idx.length + ' · con fecha de nacimiento: ' + idx.filter(r => r.f).length + ' · con documento guardado: ' + idx.filter(r => r.dl).length);
}

// 2) limpiarCache: para que la página tome YA un cambio hecho directamente en las hojas.
function limpiarCache() {
  const cache = CacheService.getScriptCache(), base = 'idx_' + CONFIG_APP.pestana;
  const n = Number(cache.get(base + '_n') || 0);
  cache.removeAll([base + '_n', 'cfg_' + CONFIG_APP.pestana].concat(Array.from({ length: n }, (_, i) => base + '_' + i)));
  Logger.log('Memoria borrada.');
}
