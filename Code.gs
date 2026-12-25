/**
 * Escuela de Natación Mantarrayas — Apps Script de la página web (versión 6 · con ciclos desde el panel)
 * Va pegado en la hoja de inscripciones de CADA sede. Hace cinco cosas:
 *  1. Guarda cada inscripción en la pestaña "Inscripciones" y los archivos en Google Drive.
 *  2. Le entrega a la página los horarios, costos y datos de pago, que viven en el Libro Permanente de la sede.
 *  3. Busca el nivel que le corresponde a un alumno antiguo (y si ya tenemos sus documentos).
 *  4. Cuenta los cupos por horario y no deja pasar del máximo.
 *  5. Permite a los administradores (pestaña "Usuarios" del Libro Permanente) editar horarios, costos y datos.
 *
 * SOLO HAY QUE LLENAR CONFIG_APP (abajo), UNA VEZ. Este script es el "motor" de la sede: su URL no cambia nunca.
 * Las inscripciones van al libro del CICLO ACTIVO (columna "Activo" = Sí en CONFIGURACIÓN APP).
 * Cambiar de periodo = agregar la fila del ciclo nuevo con el ID de una hoja en blanco, marcarla "Sí" y la anterior "No".
 * Horarios: pestaña Web_Horarios del libro del ciclo activo (se copia sola del ciclo anterior).
 * Costos y datos de pago: pestañas Web_Costos y Web_General del Libro Permanente.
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

const VERSION = '2026-12-25b · saldo pendiente';   // para saber qué versión está implementada
const NOMBRE_CLUB = 'Escuela de Natación Mantarrayas';   // sale como remitente y firma del correo de resumen
const HOJA = 'Inscripciones';
const CARPETA = 'Inscripciones Mantarrayas';   // en Drive se crea una carpeta por sede
const AVISAR_POR_CORREO = true;
const CACHE_MINUTOS = 60;                      // memoria de la lista de alumnos antiguos
const ESTADOS_SIN_CUPO = ['retirado', 'anulado', 'cancelado', 'no asistio'];
const LISTA_ESTADOS = ['Pendiente de verificar', 'Confirmado', 'Anulado', 'Retirado'];
const LISTA_EVALUACION = ['P', 'R', 'C'];   // P = Pasa · R = Repite · C = Cancela
const T_HORARIOS = 'Web_Horarios', T_COSTOS = 'Web_Costos', T_GENERAL = 'Web_General', T_CALENDARIO = 'Web_Calendario';

// Columnas de la pestaña "Inscripciones". Los datos se escriben buscando el NOMBRE de la columna,
// así que puedes agregar, mover o reordenar columnas sin dañar nada (no cambies estos nombres).
const COLUMNAS = [
  'Fecha', 'Periodo', 'Sede', 'Nivel', 'Horario', 'Abreviación', 'Primera vez este año', 'Tipo de alumno',
  'Tipo de documento', 'Documento', 'Nombres', 'Apellidos', 'Fecha de nacimiento', 'Edad', 'Género', 'Barrio',
  'Acudiente', 'Parentesco', 'WhatsApp', 'Correo', 'EPS / Sisbén', 'Condición médica o neurodivergencia',
  'Grupo poblacional', 'Comuna',
  'Cómo se enteró', 'Acepta términos', 'Autoriza datos',
  'Documento (archivo)', 'Certificado EPS (archivo)', 'Fecha certificado EPS', 'Comprobante de pago (archivo)',
  'Pago inicial', 'Cuánto pagó', 'Cuánto debe', 'Estado', 'Confirmar por WhatsApp', 'Evaluación', 'Observaciones'
];
// Otros nombres aceptados para algunas columnas (por si cambian los encabezados)
const ALIAS = {
  'Primera vez este año': ['primera vez', 'es el primer nivel que hace con nosotros este ano?'],
  'Condición médica o neurodivergencia': ['condicion medica'],
  'Documento': ['numero de identidad del alumno', 'numero de documento'],
  'Abreviación': ['abreviacion', 'siglas', 'siglas del nivel'],
  'Cuánto pagó': ['cuanto pago'], 'Cuánto debe': ['cuanto debe'],
  'Grupo poblacional': ['grupo poblacional del alumno'], 'Comuna': ['comuna donde vive el alumno'],
  'Evaluación': ['nivel que pasa', 'evaluacion']
};

const NIVELES = ['Pulpitos', 'Pingüinos', 'Ranas', 'Tiburones',
  'Nivel 1', 'Nivel 2', 'Nivel 3', 'Nivel 4', 'Nivel 5', 'Nivel 6', 'Nivel 7', 'Nivel 8', 'Semillero niños',
  'Adultos 0', 'Adultos 1', 'Adultos 2', 'Adultos 3', 'Adultos 4', 'Adultos 5', 'Adultos 6', 'Adultos 7', 'Adultos 8', 'Semillero adultos',
  'Hidroaeróbicos'];
const ORDEN_NINOS = NIVELES.slice(0, 13);   // Pulpitos … Nivel 8 → Semillero niños

/* ============================== ENTRADAS ============================== */
function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.accion === 'config') { const c = leerConfig_(); c.conteo = contarCupos_(obtenerHoja_(), c.periodo); return json_({ ok: true, config: c }); }
    if (p.accion === 'buscar') return json_(Object.assign(buscarNivel_(p), { version: VERSION }));
    if (p.accion === 'usuarios') return json_({ ok: true, usuarios: usuariosAdmin_() });
    if (p.accion === 'cupos') return json_({ ok: true, conteo: contarCupos_(obtenerHoja_(), p.periodo || leerConfig_().periodo) });
    return json_({ ok: true, mensaje: 'Página Mantarrayas — sede ' + CONFIG_APP.pestana + ' activa', version: VERSION });
  } catch (err) { return json_({ ok: false, error: String(err.message || err) }); }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const d = JSON.parse(e.postData.contents);
    if (d.accion === 'login') return json_(login_(d));
    if (d.accion === 'admin') return json_(adminDatos_(d));
    if (d.accion === 'guardar') return json_(guardar_(d));
    if (d.accion === 'ciclo') return json_(cicloAccion_(d));
    if (d.accion === 'espera') return json_(esperaInscribir_(d));
    if (d.accion === 'resumen') return json_(enviarResumen_(d));
    return json_(inscribir_(d));
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  } finally { try { lock.releaseLock(); } catch (e) {} }
}

/* ============================== INSCRIPCIÓN ============================== */
function inscribir_(d) {
  const cfg = leerConfig_(), hoja = obtenerHoja_();
  const fila_h = cfg.horarios.find(h => h.nivel === d.nivel && h.horario === d.horario);
  const sinHorario = /confirmar/i.test(d.horario || '');
  if (!fila_h && !sinHorario) return { ok: false, error: 'El horario ' + d.nivel + ' — ' + d.horario + ' ya no está disponible. Elige otro.' };
  if (yaInscritoReciente_(hoja, d)) return { ok: true, repetida: true };   // mismo alumno, nivel y horario hace menos de 30 min: no se duplica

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
    'Fecha': new Date(), 'Periodo': "'" + cfg.periodo, 'Sede': d.sedeNombre, 'Nivel': d.nivel, 'Horario': d.horario,
    'Abreviación': fila_h ? fila_h.abrev : '', 'Primera vez este año': d.tipo === 'este_anio' ? 'No' : 'Sí',
    'Tipo de alumno': antiguo ? 'Antiguo' : 'Nuevo', 'Tipo de documento': d.tipoDoc, 'Documento': "'" + d.documento,
    'Nombres': d.nombres, 'Apellidos': d.apellidos, 'Fecha de nacimiento': d.nacimiento, 'Edad': d.edad,
    'Género': d.genero, 'Barrio': d.barrio, 'Acudiente': d.acudiente, 'Parentesco': d.parentesco,
    'WhatsApp': "'" + soloDigitos_(d.whatsapp), 'Correo': d.correo, 'EPS / Sisbén': d.eps,
    'Condición médica o neurodivergencia': d.salud, 'Grupo poblacional': d.grupo || '', 'Comuna': d.comuna || '', 'Cómo se enteró': d.fuente,
    'Acepta términos': d.terminos, 'Autoriza datos': d.datos,
    'Documento (archivo)': docLink || 'Pendiente', 'Certificado EPS (archivo)': epsLink || 'Pendiente',
    'Fecha certificado EPS': epsFecha, 'Comprobante de pago (archivo)': pagoLink || (/primer d/i.test(d.pagoInicial || '') ? 'Paga el primer día' : ''),
    'Pago inicial': String(d.pagoInicial || '').slice(0, 120), 'Estado': 'Pendiente de verificar'
  };
  const saldo = saldoDe_(cfg, d);
  if (saldo) fila['Cuánto pagó'] = saldo.pago;
  escribirFila_(hoja, fila);
  if (saldo) try { formulaSaldo_(hoja, saldo.total); } catch (e) {}
  try { enlaceConfirmar_(hoja, d); } catch (e) {}
  try { actualizarOcupacion_(cfg); } catch (e) {}

  if (AVISAR_POR_CORREO && correosAviso_()) try {
    MailApp.sendEmail(correosAviso_(),
      'Nueva inscripción ' + d.sedeNombre + ': ' + d.nombres + ' ' + d.apellidos + ' — ' + d.nivel,
      d.sedeNombre + '\n' + d.nombres + ' ' + d.apellidos + ' (' + d.edad + ' años)\n' + d.nivel + ' · ' + d.horario +
      '\nAcudiente: ' + d.acudiente + '\nWhatsApp: ' + d.whatsapp + '\n\nVer inscripciones: ' + libroActivo_().getUrl());
  } catch (errCorreo) {}
  return { ok: true };
}

// Saldo: el total de este alumno se calcula aquí con los valores de Web_Costos (no con lo que diga la página).
// "Cuánto pagó" = lo que dijo que pagaba al inscribirse; "Cuánto debe" = fórmula total − pagó, así que al
// cobrar el resto basta con corregir "Cuánto pagó" y el saldo se actualiza solo.
function saldoDe_(cfg, d) {
  const co = cfg.costos.find(x => x.programa === d.nivel) || cfg.costos.find(x => x.programa === 'General');
  if (!co || !co.nivel) return null;
  const valIns = co.inscripcion || 0, niv = co.nivel, completo = !valIns;
  const ins = d.tipo === 'este_anio' ? 0 : valIns, total = ins + niv;
  const separar = completo ? niv : (ins || Math.min(valIns, niv));
  const opc = String(d.pagoOpc || '');
  const pago = opc === 'todo' ? total : opc === 'ins' ? separar : opc === 'dia' ? 0 : '';
  return pago === '' ? null : { total: total, pago: pago };
}
function formulaSaldo_(hoja, total) {
  const fila = hoja.getLastRow(), cp = columnaDe_(hoja, 'Cuánto pagó', true), cd = columnaDe_(hoja, 'Cuánto debe', true);
  hoja.getRange(fila, cp).setNumberFormat('$#,##0');
  hoja.getRange(fila, cd).setFormulaR1C1('=MAX(0,' + total + '-N(RC' + cp + '))').setNumberFormat('$#,##0');
  if (!hoja.getRange(1, cd).getNote()) hoja.getRange(1, cd).setNote('Se calcula solo: total del alumno (inscripción + nivel) menos "Cuánto pagó". Cuando cobres el resto, actualiza "Cuánto pagó" y el saldo queda en $0.');
}

// Columna "Confirmar por WhatsApp": un enlace que abre WhatsApp con el mensaje de confirmación ya escrito.
function enlaceConfirmar_(hoja, d) {
  const col = columnaDe_(hoja, 'Confirmar por WhatsApp', true);
  let tel = soloDigitos_(d.whatsapp); if (tel.length === 10) tel = '57' + tel;
  if (!tel) return;
  const acudiente = String(d.acudiente || '').trim().split(/\s+/)[0] || '';
  const sede = String(d.sedeNombre || '').replace(/^sede\s+/i, '');
  const msg = 'Hola ' + acudiente + ', te saludamos de la Escuela de Natación Mantarrayas (sede ' + sede + '). ' +
    'Ya revisamos el comprobante de pago y los documentos, y confirmamos la inscripción de ' + String(d.nombres || '').trim() +
    ' en ' + d.nivel + ', ' + String(d.horario || '').replace(/\.\s*$/, '') + '. ¡Te esperamos en la piscina!';
  const url = 'https://wa.me/' + tel + '?text=' + encodeURIComponent(msg);
  hoja.getRange(hoja.getLastRow(), col).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Confirmar ✉').setLinkUrl(url).build());
}

// Número de columna (1, 2, 3…) de un encabezado; si crear = true y no existe, lo agrega al final.
function columnaDe_(hoja, nombre, crear) {
  const enc = hoja.getRange(1, 1, 1, Math.max(1, hoja.getLastColumn())).getValues()[0].map(x => norm_(x));
  const claves = [norm_(nombre)].concat(ALIAS[nombre] || []);
  const i = enc.findIndex(x => claves.indexOf(x) >= 0);
  if (i >= 0) return i + 1;
  if (!crear) return 0;
  const c = hoja.getLastColumn() + 1;
  hoja.getRange(1, c).setValue(nombre).setFontWeight('bold').setBackground('#13307a').setFontColor('#ffffff');
  return c;
}

// Listas desplegables en Estado y Evaluación (se aplican al crear la hoja y al ejecutar probarTodo).
function prepararHoja_(hoja) {
  columnaDe_(hoja, 'Confirmar por WhatsApp', true);
  const filas = Math.max(hoja.getMaxRows() - 1, 1);
  [['Estado', LISTA_ESTADOS], ['Evaluación', LISTA_EVALUACION]].forEach(([nombre, lista]) => {
    const c = columnaDe_(hoja, nombre, false); if (!c) return;
    hoja.getRange(2, c, filas, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(lista, true).setAllowInvalid(true).build());
  });
  const ce = columnaDe_(hoja, 'Evaluación', false);
  if (ce) hoja.getRange(1, ce).setNote('P = Pasa al siguiente nivel · R = Repite el nivel · C = Canceló.\nTambién puedes escribir el nombre del nivel (ej. "Nivel 3"). Vacío = la página le ofrece seguir o pasar.');
}

// ¿Ya hay una fila de este alumno, con el mismo nivel y horario, de los últimos 30 minutos? (doble clic, reenvío, etc.)
function yaInscritoReciente_(hoja, d) {
  const v = hoja.getDataRange().getValues(); if (v.length < 2) return false;
  const h = v[0].map(x => norm_(x)), c = n => h.indexOf(norm_(n)), doc = soloDigitos_(d.documento), limite = Date.now() - 30 * 60 * 1000;
  for (let r = v.length - 1; r >= 1 && r >= v.length - 80; r--) {
    const f = v[r], fecha = f[c('Fecha')];
    if (!(fecha instanceof Date) || fecha.getTime() < limite) continue;
    if (soloDigitos_(f[c('Documento')]) === doc && String(f[c('Nivel')]) === String(d.nivel) && String(f[c('Horario')]) === String(d.horario)) return true;
  }
  return false;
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

  tabla_(libroActivo_().getSheetByName(T_HORARIOS), true).forEach(r => {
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
  tabla_(libro.getSheetByName(T_GENERAL), true).forEach(r => { g[norm_(r['dato'])] = String(r['valor'] == null ? '' : r['valor']).trim(); });
  const gv = k => { const key2 = Object.keys(g).find(x => x.indexOf(k) === 0); return key2 ? g[key2] : ''; };
  cfg.periodo = cicloActivo_().ciclo || gv('periodo') || '';
  cfg.pago = { banco: gv('banco'), cuenta: gv('numero de cuenta'), llave: gv('llave'), titular: gv('titular'), qr: qrUrl_(gv('qr')) };
  cfg.grupo = gv('grupo de whatsapp');
  cfg.fotos = fotosSede_(gv('carpeta de fotos'));
  cfg.profes = fotosSede_(gv('carpeta de profesores'), true);
  cfg.implementos = gv('implementos').split(/\n|;/).map(s => s.trim()).filter(Boolean);
  cfg.pedirTodos = /^s/i.test(norm_(gv('pedir documento')));
  cfg.avisar = num_(gv('avisar')) || 3;
  cfg.espera = ciclos_().some(x => x.espera && x.activo);
  cfg.calendario = [];
  tabla_(libro.getSheetByName(T_CALENDARIO), true).forEach(r => {
    const ciclo = String(r['ciclo'] || '').trim(), kf = Object.keys(r).find(k => k.indexOf('fechas') === 0);
    if (!ciclo || !kf) return;
    const fechas = String(r[kf] || '').split(/[,;\s]+/).map(fecha_).filter(Boolean).sort();
    cfg.calendario.push({ ciclo: ciclo, color: /^#[0-9a-f]{6}$/i.test(String(r['color'] || '').trim()) ? String(r['color']).trim() : '#3ba7db', fechas: fechas, nota: String(r['nota'] || ''), clases: num_(r['clases']) || 8 });
  });

  cache.put(key, JSON.stringify(cfg), 300);   // 5 minutos
  return cfg;
}

// Lee una pestaña como lista de objetos (claves = encabezados normalizados)
function tabla_(sh, comoTexto) {
  if (!sh) return [];
  const v = comoTexto ? sh.getDataRange().getDisplayValues() : sh.getDataRange().getValues(), h = v[0].map(x => norm_(x).replace(/\s*\(.*\)$/, ''));
  return v.slice(1).map(fila => { const o = {}; h.forEach((k, i) => o[k] = fila[i]); return o; });
}

function asegurarHojasWeb_(libro) {
  const esBello = /bello/i.test(CONFIG_APP.pestana);
  const propia = libroActivo_();
  const crear = (nombre, filas, anchos, destino) => {
    destino = destino || libro;
    if (destino.getSheetByName(nombre)) return;
    const sh = destino.insertSheet(nombre);
    sh.getRange(1, 1, filas.length, filas[0].length).setValues(filas);
    sh.getRange(1, 1, 1, filas[0].length).setFontWeight('bold').setBackground('#13307a').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    (anchos || []).forEach((w, i) => sh.setColumnWidth(i + 1, w));
  };
  const H = (n, d, h, cupo) => [n, d, h + ':00 p. m.', '', cupo || ((n === 'Pulpitos' || n === 'Pingüinos') ? 8 : 10), 'Sí'];
  const S = 'Sábados', D = 'Domingos';
  let horarios = [['Nivel', 'Día', 'Hora', 'Abreviación (automática si la dejas vacía)', 'Cupo', 'Activo (Sí/No)']];
  ['Pulpitos', 'Pingüinos', 'Ranas', 'Tiburones', 'Nivel 1'].forEach(n => [[S, 1], [S, 2], [D, 1], [D, 2]].forEach(x => horarios.push(H(n, x[0], x[1]))));
  [['Nivel 2', [[S, 3], [D, 3]]], ['Nivel 3', [[S, 3], [D, 3]]], ['Nivel 4', [[D, 3]]],
   ['Adultos 0', [[S, 3], [D, 3]]], ['Adultos 1', [[S, 3], [D, 3]]], ['Adultos 2', [[S, 3], [D, 3]]], ['Adultos 3', [[S, 3], [D, 3]]],
   ['Adultos 4', [[S, 3]]], ['Adultos 5', [[S, 3]]], ['Hidroaeróbicos', [[D, 3]]]
  ].forEach(([n, xs]) => xs.forEach(x => horarios.push(H(n, x[0], x[1]))));
  // Web_Horarios vive en el libro del ciclo activo. Si no existe, se copia del ciclo anterior
  // (o de la hoja del motor, o del Libro Permanente, donde estaba en versiones anteriores).
  if (!propia.getSheetByName(T_HORARIOS)) {
    const origenes = cicloActivo_().anteriores.concat([SpreadsheetApp.getActiveSpreadsheet().getId(), libro.getId()]);
    for (const id of origenes) {
      try {
        const vieja = (id === propia.getId() ? null : SpreadsheetApp.openById(id).getSheetByName(T_HORARIOS));
        if (vieja && vieja.getLastRow() > 1) { horarios = vieja.getDataRange().getValues(); break; }
      } catch (e) {}
    }
  }
  crear(T_HORARIOS, horarios, [140, 110, 110, 260, 70, 110], propia);

  crear(T_COSTOS, [['Programa', 'Inscripción', 'Valor del nivel', 'Nota'],
    ['General', 30000, 130000, 'Aplica a todos los niveles que no tengan fila propia'],
    ['Hidroaeróbicos', 0, 80000, 'No paga inscripción']], [160, 110, 130, 320]);

  const grupo = 'https://chat.whatsapp.com/JcNUyGn8QDjCKagtJBSHag';
  if (!libro.getSheetByName(T_CALENDARIO)) {
    crear(T_CALENDARIO, [['Ciclo', 'Color', 'Fechas de clase (aaaa-mm-dd, separadas por coma)', 'Nota', 'Clases']], [120, 90, 520, 220, 70]);
    try { libro.getSheetByName(T_CALENDARIO).getRange('C:C').setNumberFormat('@'); } catch (e) {}
  } else {
    try {
      const shC = libro.getSheetByName(T_CALENDARIO);   // versiones anteriores no tenían la columna Clases
      if (norm_(shC.getRange(1, 5).getValues()[0][0]) !== 'clases')
        shC.getRange(1, 5).setValues([['Clases']]).setFontWeight('bold').setBackground('#13307a').setFontColor('#ffffff');
    } catch (e) {}
  }
  const shG = libro.getSheetByName(T_GENERAL);
  if (shG) {   // datos que se agregaron en versiones nuevas
    const ya = shG.getDataRange().getValues().map(r => norm_(r[0]));
    [['carpeta de fotos', 'Carpeta de fotos (link de Drive, compartida con cualquiera que tenga el enlace)'],
     ['correo para avisos', 'Correo para avisos de inscripción (uno o varios, separados por coma)'],
     ['carpeta de profesores', 'Carpeta de profesores (link de Drive; cada foto con el nombre y la sede, ej. EstebanAranjuez.jpg)']].forEach(([k, txt]) => {
      if (!ya.some(x => x.indexOf(k) === 0)) shG.appendRow([txt, '']);
    });
  }
  crear(T_GENERAL, [['Dato', 'Valor'],
    ['Periodo (solo se usa si no hay ciclo activo)', '2027-1'],
    ['Banco', esBello ? 'PENDIENTE' : 'Bancolombia — Cuenta de ahorros'],
    ['Número de cuenta', esBello ? 'PENDIENTE' : '377-000071-69'],
    ['Llave', esBello ? '' : '@mantarrayasaranj'],
    ['Titular', esBello ? 'Juan Camilo Toro' : 'Juan Sebastián Fajardo'],
    ['QR de pago (link de Drive o nombre del archivo)', esBello ? '' : 'qr-aranjuez.jpg'],
    ['Grupo de WhatsApp', grupo],
    ['Implementos (uno por línea)', 'Traje de baño de licra\nGorro de natación\nChanclas\nGafas (opcional)'],
    ['Pedir documento y EPS a todos (Sí/No)', 'Sí'],
    ['Avisar cuando queden (cupos)', 3],
    ['Carpeta de fotos (link de Drive, compartida con cualquiera que tenga el enlace)', ''],
    ['Correo para avisos de inscripción (uno o varios, separados por coma)', ''],
    ['Carpeta de profesores (link de Drive; cada foto con el nombre y la sede, ej. EstebanAranjuez.jpg)', '']], [300, 420]);
}

/* ============================== FOTOS DE LA SEDE ============================== */
// Lista de imágenes de la carpeta de Drive de la sede (compartida como "Cualquier persona con el enlace").
function fotosSede_(link, conNombre) {
  const id = idDe_(link); if (!id) return [];
  const cache = CacheService.getScriptCache(), key = (conNombre ? 'pro_' : 'fot_') + CONFIG_APP.pestana + '_' + id, c = cache.get(key);
  if (c) return JSON.parse(c);
  const lista = [];
  try {
    const it = DriveApp.getFolderById(id).getFiles();
    while (it.hasNext() && lista.length < 80) { const f = it.next(); if (/^image\//.test(f.getMimeType())) lista.push(conNombre ? { id: f.getId(), n: f.getName() } : f.getId()); }
  } catch (e) { Logger.log('Fotos: no pude abrir la carpeta ' + id + ' — ' + e); }
  cache.put(key, JSON.stringify(lista), lista.length ? 3600 : 60);   // si no hubo fotos, se vuelve a intentar al minuto
  return lista;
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

// Nombres de los usuarios activos con rol Administrador (solo nombres, para el menú del login).
function usuariosAdmin_() {
  const cache = CacheService.getScriptCache(), key = 'usr_' + CONFIG_APP.pestana, c = cache.get(key);
  if (c) return JSON.parse(c);
  const sh = libroPermanente_().getSheets().find(s => norm_(s.getName()) === 'usuarios');
  const lista = sh ? tabla_(sh).filter(r => /^s/.test(norm_(r['activo'])) && norm_(r['rol']).indexOf('administrador') >= 0)
    .map(r => String(r['usuario'] || '').trim()).filter(Boolean) : [];
  cache.put(key, JSON.stringify(lista), 300);
  return lista;
}

function sesion_(token) {
  const s = token && CacheService.getScriptCache().get('tok_' + token);
  if (!s) throw new Error('La sesión venció. Vuelve a entrar.');
  return JSON.parse(s);
}

function adminDatos_(d) {
  sesion_(d.token);
  const libro = libroPermanente_(); asegurarHojasWeb_(libro);
  const valores = (n, b) => { const sh = (b || libro).getSheetByName(n); return sh ? sh.getDataRange().getDisplayValues() : []; };
  const cfg = leerConfig_();
  return { ok: true, sede: CONFIG_APP.pestana, horarios: valores(T_HORARIOS, libroActivo_()), costos: valores(T_COSTOS), general: valores(T_GENERAL),
    conteo: contarCupos_(obtenerHoja_(), cfg.periodo), periodo: cfg.periodo, niveles: NIVELES, version: VERSION,
    urlLibro: libro.getUrl(), urlInscripciones: libroActivo_().getUrl(),
    calendario: valores(T_CALENDARIO),
    ciclos: ciclos_().filter(c => !c.espera).map((c, i, l) => ({ ciclo: c.ciclo, id: c.id, activo: c.activo && !l.slice(i + 1).some(x => x.activo), url: 'https://docs.google.com/spreadsheets/d/' + c.id + '/edit' })),
    espera: ciclos_().filter(c => c.espera).map(c => ({ ciclo: c.ciclo, id: c.id, activo: c.activo, url: 'https://docs.google.com/spreadsheets/d/' + c.id + '/edit' })) };
}

function guardar_(d) {
  const s = sesion_(d.token);
  const nombre = { horarios: T_HORARIOS, costos: T_COSTOS, general: T_GENERAL, calendario: T_CALENDARIO }[d.seccion];
  if (!nombre || !Array.isArray(d.filas) || (!d.filas.length && d.seccion !== 'calendario')) throw new Error('Datos incompletos');
  const sh = (d.seccion === 'horarios' ? libroActivo_() : libroPermanente_()).getSheetByName(nombre);
  const ancho = d.seccion === 'horarios' ? 6 : sh.getLastColumn(), filas = d.filas.map(f => Array.from({ length: ancho }, (_, i) => f[i] == null ? '' : f[i]));
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, Math.max(ancho, sh.getLastColumn())).clearContent();
  if (d.seccion === 'calendario') sh.getRange(2, 3, Math.max(filas.length, 1), 1).setNumberFormat('@');
  if (filas.length) sh.getRange(2, 1, filas.length, ancho).setValues(filas);
  CacheService.getScriptCache().remove('cfg_' + CONFIG_APP.pestana);
  if (d.seccion === 'horarios') try { actualizarOcupacion_(leerConfig_()); } catch (e) {}
  Logger.log('Cambio en ' + nombre + ' por ' + s.u);
  return adminDatos_(d);
}

/* ============================== CICLOS (desde el panel) ============================== */
// op 'crear': crea el libro del ciclo nuevo (con Inscripciones y Web_Horarios copiados del ciclo actual),
//            lo deja en la misma carpeta y con los mismos editores del ciclo actual, y lo agrega a CONFIGURACIÓN APP.
// op 'activar': deja ese ciclo con Activo = Si y los demás en No.
function cicloAccion_(d) {
  const s = sesion_(d.token);
  const sh = SpreadsheetApp.openById(idDe_(CONFIG_APP.id)).getSheetByName(CONFIG_APP.pestana);
  const datos = sh.getDataRange().getValues();
  let fh = -1, cCiclo = -1, cId = -1, cAct = -1;
  for (let r = 0; r < Math.min(datos.length, 15) && fh < 0; r++) {
    const h = datos[r].map(x => norm_(x));
    cId = h.findIndex(x => x.indexOf('id libro') >= 0); cCiclo = h.indexOf('ciclo'); cAct = h.indexOf('activo');
    if (cId >= 0) fh = r;
  }
  if (fh < 0 || cCiclo < 0 || cAct < 0) throw new Error('En CONFIGURACIÓN APP faltan las columnas Ciclo, ID libro del ciclo o Activo');
  const filas = [];
  for (let r = fh + 1; r < datos.length; r++) if (idDe_(datos[r][cId])) filas.push(r);
  const todas = filas.slice(), esperaFila = r => esEspera_(textoCiclo_(datos[r][cCiclo]));
  filas.length = 0; todas.filter(r => !esperaFila(r)).forEach(r => filas.push(r));   // los ciclos normales (sin la lista de espera)
  const marcar = idActivo => {
    try {
      filas.forEach(r => sh.getRange(r + 1, cAct + 1).setValue(idDe_(datos[r][cId]) === idActivo ? 'Si' : 'No'));
    } catch (e) { throw new Error('La cuenta del motor necesita permiso de Editor en CONFIGURACIÓN APP'); }
  };

  if (d.op === 'espera') {
    const r = todas.find(x => esperaFila(x) && idDe_(datos[x][cId]) === d.id);
    if (r == null) throw new Error('No encontré la lista de espera en CONFIGURACIÓN APP');
    try { sh.getRange(r + 1, cAct + 1).setValue(d.activo ? 'Si' : 'No'); }
    catch (e) { throw new Error('La cuenta del motor necesita permiso de Editor en CONFIGURACIÓN APP'); }
  } else if (d.op === 'activar') {
    const iDest = filas.findIndex(r => idDe_(datos[r][cId]) === d.id);
    if (iDest < 0) throw new Error('Ese ciclo no está en la lista');
    let iAct = -1; filas.forEach((r, k) => { if (/^s/.test(norm_(datos[r][cAct]))) iAct = k; });
    if (iAct >= 0 && iDest < iAct) throw new Error('Solo se pueden activar ciclos posteriores al activo. Para volver a uno anterior, cámbialo directamente en CONFIGURACIÓN APP.');
    marcar(d.id);
  } else if (d.op === 'crear') {
    const nombre = String(d.nombre || '').trim();
    if (!nombre) throw new Error('Escribe el nombre del ciclo (por ejemplo 2027-3)');
    if (todas.some(r => textoCiclo_(datos[r][cCiclo]).toLowerCase() === nombre.toLowerCase())) throw new Error('Ya existe un ciclo llamado ' + nombre);
    if (esEspera_(nombre)) throw new Error('La lista de espera se agrega directamente en CONFIGURACIÓN APP, no desde aquí.');
    const actual = libroActivo_();
    const nuevo = SpreadsheetApp.create('Inscripciones Mantarrayas ' + CONFIG_APP.pestana + ' ' + nombre);
    // Misma carpeta y mismos editores que el ciclo actual
    try {
      const fA = DriveApp.getFileById(actual.getId()), fN = DriveApp.getFileById(nuevo.getId()), padres = fA.getParents();
      if (padres.hasNext()) fN.moveTo(padres.next());
    } catch (e) {}
    compartirLibro_(nuevo.getId());
    // Pestaña Inscripciones
    const hoja = nuevo.getSheets()[0];
    hoja.setName(HOJA);
    hoja.getRange(1, 1, 1, COLUMNAS.length).setValues([COLUMNAS]).setFontWeight('bold').setBackground('#13307a').setFontColor('#ffffff');
    hoja.setFrozenRows(1);
    try { prepararHoja_(hoja); } catch (e) {}
    // Web_Horarios copiado del ciclo actual (sin las columnas de ocupación)
    const vieja = actual.getSheetByName(T_HORARIOS);
    if (vieja && vieja.getLastRow() > 1) {
      const v = vieja.getRange(1, 1, vieja.getLastRow(), 6).getValues();
      const wh = nuevo.insertSheet(T_HORARIOS);
      wh.getRange(1, 1, v.length, 6).setValues(v);
      wh.getRange(1, 1, 1, 6).setFontWeight('bold').setBackground('#13307a').setFontColor('#ffffff');
      wh.setFrozenRows(1);
    }
    // Fila nueva en CONFIGURACIÓN APP
    const fila = (todas.length ? Math.max.apply(null, todas) : fh) + 2;
    try {
      sh.getRange(fila, cCiclo + 1).setNumberFormat('@').setValue(nombre);
      sh.getRange(fila, cId + 1).setValue(nuevo.getId());
      sh.getRange(fila, cAct + 1).setValue('No');
    } catch (e) { throw new Error('Se creó el libro, pero la cuenta del motor necesita permiso de Editor en CONFIGURACIÓN APP para agregarlo a la lista: ' + nuevo.getUrl()); }
    if (d.activar) { filas.push(fila - 1); datos[fila - 1] = []; datos[fila - 1][cId] = nuevo.getId(); marcar(nuevo.getId()); }
  } else throw new Error('Acción no válida');

  const cache = CacheService.getScriptCache();
  cache.removeAll(['act_' + CONFIG_APP.pestana, 'cfg_' + CONFIG_APP.pestana]);
  _activo = null; _libroActivo = null;
  Logger.log('Ciclos: ' + d.op + ' por ' + s.u);
  return adminDatos_(d);
}

// Da permiso de Editor sobre un libro a todas las personas que editan CONFIGURACIÓN APP, el Libro Permanente,
// el ciclo activo y la hoja del motor (así el socio y los administradores pueden abrir los ciclos nuevos).
function compartirLibro_(idLibro) {
  const yo = (Session.getEffectiveUser().getEmail() || '').toLowerCase(), correos = {};
  const base = [idDe_(CONFIG_APP.id), SpreadsheetApp.getActiveSpreadsheet().getId()];
  try { base.push(libroPermanente_().getId()); } catch (e) {}
  try { base.push(cicloActivo_().id); } catch (e) {}
  base.forEach(id => {
    try {
      const f = DriveApp.getFileById(id), dueno = f.getOwner();
      f.getEditors().concat(dueno ? [dueno] : []).forEach(u => { const c = (u.getEmail() || '').toLowerCase(); if (c && c !== yo) correos[c] = 1; });
    } catch (e) {}
  });
  const archivo = DriveApp.getFileById(idLibro), ya = {};
  try { archivo.getEditors().forEach(u => ya[(u.getEmail() || '').toLowerCase()] = 1); } catch (e) {}
  const agregados = [];
  Object.keys(correos).forEach(c => { if (ya[c]) return; try { archivo.addEditor(c); agregados.push(c); } catch (e) {} });
  return agregados;
}

/* ============================== AVISOS POR CORREO ============================== */
// A quién le llega el correo de cada inscripción: el "Correo para avisos" de Web_General (panel → Pagos y datos generales).
// Si está vacío, no se envía aviso. Nunca se muestra en la página.
function correosAviso_() {
  try {
    const fila = libroPermanente_().getSheetByName(T_GENERAL).getDataRange().getValues().find(r => norm_(r[0]).indexOf('correo para avisos') === 0);
    const lista = fila ? String(fila[1] || '').split(/[,;\s]+/).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)) : [];
    if (lista.length) return lista.join(',');
  } catch (e) {}
  return '';   // sin correo configurado no se envía aviso al club
}

/* ============================== RESUMEN AL ACUDIENTE ============================== */
// Al terminar, la página pide enviar el resumen. Para que nadie lo use para mandar correos a cualquiera, el resumen se arma
// SOLO con las filas que se acaban de guardar en Inscripciones (mismo correo, últimos 60 minutos). Lo envía la cuenta dueña del motor.
function enviarResumen_(d) {
  const correo = String(d.correo || '').trim().toLowerCase(), docs = (d.documentos || []).map(soloDigitos_).filter(Boolean);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo) || !docs.length) return { ok: false, error: 'Datos incompletos' };
  const cache = CacheService.getScriptCache(), kc = 'res_' + correo;
  if (cache.get(kc)) return { ok: true, repetido: true };
  const hoja = obtenerHoja_(), v = hoja.getDataRange().getValues(), h = v[0].map(x => norm_(x)), col = n => h.indexOf(norm_(n));
  const limite = Date.now() - 60 * 60 * 1000, filas = [];
  for (let r = v.length - 1; r >= 1 && r >= v.length - 60; r--) {
    const f = v[r], fecha = f[col('Fecha')];
    if (String(f[col('Correo')] || '').trim().toLowerCase() !== correo) continue;
    if (docs.indexOf(soloDigitos_(f[col('Documento')])) < 0) continue;
    if (!(fecha instanceof Date) || fecha.getTime() < limite) continue;
    if (filas.some(x => soloDigitos_(x[col('Documento')]) === soloDigitos_(f[col('Documento')]))) continue;   // una vez por alumno (la más reciente)
    filas.unshift(f);
  }
  if (!filas.length) return { ok: false, error: 'No encontré la inscripción' };
  const cfg = leerConfig_(), x = filas[0], e = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const alumnos = filas.map(f => '<li><b>' + e(f[col('Nombres')]) + ' ' + e(f[col('Apellidos')]) + '</b> — ' + e(f[col('Nivel')]) + ', ' + e(f[col('Horario')]) +
    (col('Pago inicial') >= 0 && f[col('Pago inicial')] ? '<br><span style="color:#5a6785">Pago: ' + e(f[col('Pago inicial')]) + '</span>' : '') + '</li>').join('');
  const html = '<div style="font-family:Arial,sans-serif;color:#13213d;max-width:560px">' +
    '<h2 style="color:#13307a;margin:0 0 6px">¡Recibimos tu inscripción!</h2>' +
    '<p>Hola ' + e(String(x[col('Acudiente')] || '').split(' ')[0]) + ', este es el resumen de tu inscripción en la <b>' + e(x[col('Sede')]) + '</b> (periodo ' + e(String(x[col('Periodo')] || '').replace(/^'/, '')) + '):</p>' +
    '<ul>' + alumnos + '</ul>' +
    '<p>Revisaremos tu inscripción, el pago y la documentación. Si hay algún problema, te escribiremos por WhatsApp.</p>' +
    (cfg.implementos && cfg.implementos.length ? '<p><b>Debes traer a clase:</b> ' + e(cfg.implementos.join(', ')) + '.</p>' : '') +
    (cfg.grupo ? '<p><a href="' + e(cfg.grupo) + '" style="background:#25a855;color:#fff;padding:10px 16px;border-radius:20px;text-decoration:none;font-weight:bold">Únete al grupo de WhatsApp</a></p>' : '') +
    '<p style="color:#5a6785;font-size:12px">' + e(NOMBRE_CLUB) + '. Este correo se envió automáticamente desde la página de inscripciones.</p></div>';
  const op = { to: correo, subject: 'Resumen de tu inscripción · ' + NOMBRE_CLUB + ' · ' + x[col('Sede')], htmlBody: html, name: NOMBRE_CLUB };
  const aviso = correosAviso_(); if (aviso) op.replyTo = aviso.split(',')[0];
  MailApp.sendEmail(op);
  cache.put(kc, '1', 600);
  return { ok: true };
}

/* ============================== LISTA DE ESPERA ============================== */
// Escribe en el libro de la lista de espera (fila de CONFIGURACIÓN APP cuyo ciclo dice "espera" y está Activo = Si).
function esperaInscribir_(d) {
  if (d.web) return { ok: true };                                   // campo trampa: lo llenan solo los robots
  const e = ciclos_().filter(x => x.espera && x.activo).pop();
  if (!e) return { ok: false, error: 'La lista de espera no está abierta en esta sede.' };
  const t = v => String(v == null ? '' : v).trim().slice(0, 120), tel = soloDigitos_(d.whatsapp), edad = Number(d.edad);
  if (!t(d.nombre) || !t(d.acudiente) || !t(d.cero) || tel.length < 10 || !(edad >= 1 && edad <= 100)) return { ok: false, error: 'Faltan datos o hay datos inválidos.' };
  const libro = SpreadsheetApp.openById(e.id);
  let sh = libro.getSheets().find(x => x.getLastRow() >= 1 && x.getRange(1, 1, 1, x.getLastColumn()).getValues()[0].some(h => norm_(h).indexOf('whatsapp') >= 0)) || libro.getSheets()[0];
  if (sh.getLastRow() < 1) sh.appendRow(['Timestamp', 'Nombre del alumno', 'Edad del alumno', 'Inicia de cero?', 'Nombre del acudiente', 'WhatsApp del acudiente', 'Sede']);
  const enc = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(h => norm_(h));
  sh.appendRow(enc.map(h =>
    /timestamp|marca temporal|^fecha/.test(h) ? new Date()
    : h.indexOf('alumno') >= 0 && h.indexOf('nombre') >= 0 ? t(d.nombre)
    : h.indexOf('edad') >= 0 ? edad
    : h.indexOf('cero') >= 0 ? t(d.cero)
    : h.indexOf('acudiente') >= 0 && h.indexOf('nombre') >= 0 ? t(d.acudiente)
    : h.indexOf('whatsapp') >= 0 ? "'" + tel
    : h.indexOf('sede') >= 0 ? t(d.sedeNombre)
    : ''));
  if (AVISAR_POR_CORREO && correosAviso_()) try {
    MailApp.sendEmail(correosAviso_(), 'Lista de espera ' + t(d.sedeNombre) + ': ' + t(d.nombre),
      t(d.nombre) + ' (' + edad + ' años) · Inicia de cero: ' + t(d.cero) + '\nAcudiente: ' + t(d.acudiente) + ' · WhatsApp: ' + tel);
  } catch (err) {}
  return { ok: true };
}

/* ============================== CUPOS ============================== */
// Escribe en Web_Horarios (libro del ciclo activo) las columnas "Inscritos" y "Estado del cupo".
function actualizarOcupacion_(cfg) {
  const sh = libroActivo_().getSheetByName(T_HORARIOS); if (!sh || sh.getLastRow() < 2) return;
  const conteo = contarCupos_(obtenerHoja_(), cfg.periodo), avisar = cfg.avisar || 3;
  sh.getRange(1, 7, 1, 2).setValues([['Inscritos', 'Estado del cupo']]).setFontWeight('bold').setBackground('#13307a').setFontColor('#ffffff');
  const v = sh.getRange(2, 1, sh.getLastRow() - 1, 6).getDisplayValues();
  sh.getRange(2, 7, v.length, 2).setValues(v.map(r => {
    const nivel = nivelDe_(r[0]); if (!nivel || !r[1]) return ['', ''];
    const n = conteo[clave_(nivel, String(r[1]).trim() + ' ' + String(r[2]).trim())] || 0, cupo = Number(r[4] || 0);
    const estado = /^no/.test(norm_(r[5])) ? 'Oculto' : !cupo ? 'Sin límite' : n >= cupo ? 'Lleno' : cupo - n <= avisar ? 'Últimos cupos (' + (cupo - n) + ')' : 'Disponible (' + (cupo - n) + ')';
    return [n, estado];
  }));
}

function contarCupos_(hoja, periodo) {
  const datos = hoja.getDataRange().getValues();
  const h = datos[0].map(x => norm_(x));
  const iN = h.indexOf('nivel'), iH = h.indexOf('horario'), iP = h.indexOf('periodo'), iE = h.indexOf('estado');
  const conteo = {};
  for (let r = 1; r < datos.length; r++) {
    const fila = datos[r];
    if (!fila[iN] || !fila[iH]) continue;
    if (periodo && iP >= 0 && textoCiclo_(fila[iP]) !== String(periodo).trim()) continue;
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
  // Solo después de verificar (documento + fecha de nacimiento, o WhatsApp) se devuelven sus datos para llenar el formulario
  const alumnos = r.map(x => ({ niveles: x.v, evaluado: x.e, tieneDoc: !!x.dl, epsVigente: !!(x.el && mismoSemestre_(x.ef, hoy)), datos: x.x || {} }));
  return Object.assign({ ok: true, encontrado: true, verificado: true, alumnos: alumnos }, alumnos[alumnos.length - 1]);
}

// null = no existe · false = existe pero no coincide la verificación · lista = registros verificados
function buscarRegistro_(p) {
  const idx = indice_();
  const doc = soloDigitos_(p.documento), nac = fecha_(p.nacimiento), tel = ultimos10_(p.whatsapp);
  const nombre = norm_((p.nombres || '') + ' ' + (p.apellidos || '')).split(' ').filter(Boolean);
  const palabras = nombre.filter(t => t.length >= 3);
  const cand = p.modo === 'nombre'
    ? (nombre.length >= 2 ? idx.filter(r => nombre.every(t => r.n.indexOf(t) >= 0)) : [])
    : p.modo === 'nacimiento'   // misma fecha de nacimiento y al menos un nombre o apellido igual
    ? (nac && palabras.length ? idx.filter(r => r.f === nac && palabras.some(t => (' ' + r.n + ' ').indexOf(' ' + t + ' ') >= 0)) : [])
    : idx.filter(r => doc && r.d === doc);
  if (!cand.length) return null;
  const ver = cand.filter(r => (r.f && nac && r.f === nac) || (!r.f && tel && r.t.indexOf(tel) >= 0));
  return ver.length ? ver.slice(-5) : false;
}
function registroVerificado_(d) {
  const q = w => { const l = buscarRegistro_({ modo: 'documento', documento: d.documento, nacimiento: d.nacimiento, whatsapp: w }); return l ? l[l.length - 1] : null; };
  return (d.telver && q(d.telver)) || q(d.whatsapp) || null;
}

function indice_() {
  const cache = CacheService.getScriptCache(), base = 'idx2_' + CONFIG_APP.pestana;
  const n = Number(cache.get(base + '_n') || 0);
  if (n) {
    const partes = cache.getAll(Array.from({ length: n }, (_, i) => base + '_' + i));
    if (Object.keys(partes).length === n) try { return JSON.parse(Array.from({ length: n }, (_, i) => partes[base + '_' + i]).join('')); } catch (e) {}
  }
  const porDoc = {};
  cargarRegistros_().forEach(r => {
    const clave = r.doc + '|' + r.nac + '|' + (r.nombre.split(' ')[0] || '');   // mismo documento, fecha y primer nombre = mismo alumno (hermanos con el mismo documento quedan aparte)
    const a = porDoc[clave] || { d: r.doc, t: [], dl: '', el: '', ef: '', x: {} };
    Object.keys(r.datos).forEach(k => { if (r.datos[k]) a.x[k] = r.datos[k]; });
    a.n = r.nombre || a.n || '';
    a.f = r.nac || a.f || '';
    if (r.tel && a.t.indexOf(r.tel) < 0) a.t.push(r.tel);
    if (r.docLink) a.dl = r.docLink;
    if (r.epsLink) { a.el = r.epsLink; a.ef = r.epsFecha || a.ef; }
    a.v = r.niveles; a.e = r.evaluado;
    delete porDoc[clave]; porDoc[clave] = a;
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

// Un ciclo cuyo nombre contiene "espera" es la LISTA DE ESPERA: se activa y desactiva aparte y no recibe inscripciones.
function esEspera_(ciclo) { return /espera/.test(norm_(ciclo)); }

// Lista de ciclos de la pestaña de la sede en CONFIGURACIÓN APP: [{id, ciclo, activo, espera}]
function ciclos_() {
  const datos = libroConfig_(), lista = [];
  let fh = -1, cCiclo = -1, cId = -1, cAct = -1;
  for (let r = 0; r < Math.min(datos.length, 15) && fh < 0; r++) {
    const h = datos[r].map(x => norm_(x));
    cId = h.findIndex(x => x.indexOf('id libro') >= 0); cCiclo = h.indexOf('ciclo'); cAct = h.indexOf('activo');
    if (cId >= 0) fh = r;
  }
  if (fh >= 0) for (let r = fh + 1; r < datos.length; r++) {
    const id = idDe_(datos[r][cId]);
    const ciclo = cCiclo >= 0 ? textoCiclo_(datos[r][cCiclo]) : '';
    if (id) lista.push({ id: id, ciclo: ciclo, activo: cAct >= 0 && /^s/.test(norm_(datos[r][cAct])), espera: esEspera_(ciclo) });
  }
  return lista;
}

// Ciclo donde caen las inscripciones: el último con Activo = Sí. Si no hay ninguno, esta misma hoja.
let _activo = null;
function cicloActivo_() {
  if (_activo) return _activo;
  const cache = CacheService.getScriptCache(), key = 'act_' + CONFIG_APP.pestana, c = cache.get(key);
  if (c) return (_activo = JSON.parse(c));
  const lista = ciclos_().filter(x => !x.espera);
  let i = -1; lista.forEach((x, k) => { if (x.activo) i = k; });
  _activo = i >= 0
    ? { id: lista[i].id, ciclo: lista[i].ciclo, anteriores: lista.slice(0, i).reverse().map(x => x.id) }
    : { id: SpreadsheetApp.getActiveSpreadsheet().getId(), ciclo: '', anteriores: [], sinActivo: true };
  cache.put(key, JSON.stringify(_activo), 300);
  return _activo;
}
let _libroActivo = null;
function libroActivo_() { return _libroActivo || (_libroActivo = SpreadsheetApp.openById(cicloActivo_().id)); }

function fuentes_() {
  const lista = [], ids = {};
  ciclos_().filter(x => !x.espera).forEach(x => { lista.push({ id: x.id, nombre: x.ciclo || x.id, pestana: '' }); ids[x.id] = 1; });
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
      const ev = norm_(pasaTxt);
      if (pasa) { niveles = [pasa]; evaluado = true; }                                 // escribieron el nivel
      else if (/^p(asa)?\b/.test(ev)) { niveles = [siguiente_(actual)]; evaluado = true; } // P = Pasa
      else if (pasaTxt) { niveles = [actual]; evaluado = true; }                        // R = Repite, C = Cancela u otro texto
      else { niveles = [actual, siguiente_(actual)].filter((x, i, a) => x && a.indexOf(x) === i); evaluado = false; }
      const link = i => { const v = i >= 0 ? String(f[i] || '').trim() : ''; return /^https?:/.test(v) ? v : ''; };
      const epsLink = link(c.archEps);
      const crudo = i => i >= 0 ? String(f[i] == null ? '' : f[i]).trim().slice(0, 120) : '';
      out.push({
        datos: { nombres: crudo(c.nom), apellidos: crudo(c.ape), tipoDoc: crudo(c.tipoDoc), genero: crudo(c.genero), eps: crudo(c.eps),
          barrio: crudo(c.barrio), acudiente: crudo(c.acu), correo: crudo(c.correo), whatsapp: c.tel >= 0 ? ultimos10_(f[c.tel]) : '' },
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
    pasa: (() => { const a = primero(x => x.indexOf('evaluacion') === 0); return a >= 0 ? a : primero(x => x.indexOf('pasa') >= 0); })(),
    archDoc: primero(x => x.indexOf('documento') >= 0 && archivo(x)),
    archEps: primero(x => x.indexOf('eps') >= 0 && (archivo(x) || x.indexOf('certificado') >= 0) && x.indexOf('fecha') < 0),
    fechaEps: primero(x => x.indexOf('fecha') >= 0 && x.indexOf('eps') >= 0),
    fechaFila: primero(x => x === 'fecha' || x.indexOf('marca temporal') >= 0 || x === 'fecha registro'),
    tipoDoc: primero(x => x.indexOf('tipo de documento') >= 0),
    genero: primero(x => x.indexOf('genero') === 0 || x.indexOf('sexo') >= 0),
    eps: primero(x => x.indexOf('eps') >= 0 && !archivo(x) && x.indexOf('certificado') < 0 && x.indexOf('fecha') < 0 && x.indexOf('detalle') < 0),
    barrio: primero(x => x.indexOf('barrio') >= 0),
    acu: primero(x => x.indexOf('acudiente') >= 0 && x.indexOf('parentesco') < 0),
    correo: primero(x => x.indexOf('correo') >= 0 || x.indexOf('email') >= 0)
  };
}

/* ============================== UTILIDADES ============================== */
function nivelDe_(v) {
  const t = norm_(v);
  if (!t) return '';
  if (t.indexOf('semillero') >= 0) return t.indexOf('adult') >= 0 ? 'Semillero adultos' : 'Semillero niños';
  const m = t.match(/(adultos|nivel)\s*(\d+)/);
  const claves = [['pulpito', 'Pulpitos'], ['pinguino', 'Pingüinos'], ['rana', 'Ranas'], ['tiburon', 'Tiburones'], ['hidro', 'Hidroaeróbicos']];
  let mejor = null, pos = 1e9;
  claves.forEach(([k, n]) => { const i = t.indexOf(k); if (i >= 0 && i < pos) { pos = i; mejor = n; } });
  if (m && t.indexOf(m[0]) < pos) return (m[1] === 'adultos' ? 'Adultos ' : 'Nivel ') + Number(m[2]);
  return mejor || '';
}
function siguiente_(n) {
  const a = n.match(/^Adultos (\d+)$/);
  if (a) return Number(a[1]) < 8 ? 'Adultos ' + (Number(a[1]) + 1) : 'Semillero adultos';
  const i = ORDEN_NINOS.indexOf(n);
  return i >= 0 && i < ORDEN_NINOS.length - 1 ? ORDEN_NINOS[i + 1] : n;
}
function abrev_(nivel, dia, hora) {
  const base = { 'Pulpitos': 'Pu', 'Pingüinos': 'Pi', 'Ranas': 'Ra', 'Tiburones': 'Ti', 'Semillero niños': 'SN', 'Semillero adultos': 'SA', 'Hidroaeróbicos': 'Hi' }[nivel]
    || (nivel.match(/^Nivel (\d+)/) ? 'N' + nivel.match(/^Nivel (\d+)/)[1] : nivel.match(/^Adultos (\d+)/) ? 'A' + nivel.match(/^Adultos (\d+)/)[1] : nivel.slice(0, 2));
  const h = String(hora).match(/\d+/);
  return base + letrasDias_(dia) + (h ? Number(h[0]) : '');
}
// "Sábados" → S · "Martes y Jueves" → MJ · "Lunes, Miércoles y Viernes" → LXV
function letrasDias_(dia) {
  const t = norm_(dia), L = [['lunes', 'L'], ['martes', 'M'], ['miercoles', 'X'], ['jueves', 'J'], ['viernes', 'V'], ['sabado', 'S'], ['domingo', 'D']];
  const r = L.filter(x => t.indexOf(x[0]) >= 0).map(x => x[1]).join('');
  return r || t.charAt(0).toUpperCase();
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
function textoCiclo_(v) {   // "2027-1" que Sheets convirtió en fecha → "2027-1"
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy') + '-' + Number(Utilities.formatDate(v, Session.getScriptTimeZone(), 'M'));
  return String(v == null ? '' : v).replace(/^'/, '').trim();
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
  const ss = libroActivo_();
  let hoja = ss.getSheetByName(HOJA);
  if (!hoja) {
    hoja = ss.insertSheet(HOJA);
    hoja.appendRow(COLUMNAS);
    hoja.setFrozenRows(1);
    hoja.getRange(1, 1, 1, COLUMNAS.length).setFontWeight('bold').setBackground('#13307a').setFontColor('#ffffff');
    try { prepararHoja_(hoja); } catch (e) {}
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
  CacheService.getScriptCache().remove('act_' + CONFIG_APP.pestana);
  if (!revisarPermisos()) return;
  try {
    const libro = libroPermanente_();
    asegurarHojasWeb_(libro);
    Logger.log('✓ Libro Permanente: ' + libro.getName() + ' — pestañas Web_Costos y Web_General listas');
    const act = cicloActivo_();
    Logger.log(act.sinActivo ? '⚠ No hay ningún ciclo con Activo = Sí en CONFIGURACIÓN APP: las inscripciones van a ESTA hoja (' + SpreadsheetApp.getActiveSpreadsheet().getName() + ')'
      : '✓ Ciclo activo: ' + act.ciclo + ' → las inscripciones van a "' + libroActivo_().getName() + '"');
    Logger.log('✓ Web_Horarios lista en "' + libroActivo_().getName() + '"');
    if (libro.getSheetByName(T_HORARIOS)) Logger.log('· La pestaña Web_Horarios vieja del Libro Permanente ya no se usa: puedes borrarla.');
    const usuarios = libro.getSheets().find(s => norm_(s.getName()) === 'usuarios');
    Logger.log(usuarios ? '✓ Pestaña Usuarios encontrada (' + tabla_(usuarios).filter(r => norm_(r['rol']).indexOf('administrador') >= 0).length + ' administradores)' : '✗ No encontré la pestaña Usuarios');
    CacheService.getScriptCache().remove('cfg_' + CONFIG_APP.pestana);
    const cfg = leerConfig_();
    actualizarOcupacion_(cfg);
    prepararHoja_(obtenerHoja_());
    if (!cicloActivo_().sinActivo) { const nuevos = compartirLibro_(cicloActivo_().id); if (nuevos.length) Logger.log('✓ Libro del ciclo activo compartido con: ' + nuevos.join(', ')); }
    Logger.log('✓ Pestaña Inscripciones lista: listas de Estado y Evaluación (P/R/C) y columna "Confirmar por WhatsApp"');
    const gF = libro.getSheetByName(T_GENERAL).getDataRange().getValues().find(r => norm_(r[0]).indexOf('carpeta de fotos') === 0);
    if (!gF || !idDe_(gF[1])) Logger.log('· Fotos: no hay link en "Carpeta de fotos" (Web_General del Libro Permanente)');
    else {
      CacheService.getScriptCache().remove('fot_' + CONFIG_APP.pestana + '_' + idDe_(gF[1]));
      try { DriveApp.getFolderById(idDe_(gF[1])); Logger.log('✓ Fotos: ' + fotosSede_(gF[1]).length + ' imágenes en la carpeta'); }
      catch (e) { Logger.log('✗ Fotos: ' + Session.getEffectiveUser().getEmail() + ' no puede abrir la carpeta ' + idDe_(gF[1]) + '. Compártela con esa cuenta y como "Cualquier persona con el enlace".'); }
    }
    const gP = libro.getSheetByName(T_GENERAL).getDataRange().getValues().find(r => norm_(r[0]).indexOf('carpeta de profesores') === 0);
    if (gP && idDe_(gP[1])) { CacheService.getScriptCache().remove('pro_' + CONFIG_APP.pestana + '_' + idDe_(gP[1]));
      try { DriveApp.getFolderById(idDe_(gP[1])); Logger.log('✓ Profesores: ' + fotosSede_(gP[1], true).length + ' fotos'); } catch (e) { Logger.log('✗ Profesores: no puedo abrir la carpeta ' + idDe_(gP[1])); } }
    Logger.log('Versión del código: ' + VERSION);
    Logger.log('✓ Periodo ' + cfg.periodo + ' · ' + cfg.horarios.length + ' horarios activos · ' + cfg.costos.length + ' costos');
  } catch (err) { Logger.log('✗ Configuración: ' + err); return; }
  fuentes_().forEach(fu => {
    try {
      const libro = SpreadsheetApp.openById(fu.id), t = tablaInscritos_(libro, fu.pestana);
      if (!t) { Logger.log('· ' + fu.nombre + ': sin columnas de documento y nivel (se omite)'); return; }
      const h = t.datos[0], c = t.c, col = i => i >= 0 ? '"' + String(h[i]).trim().slice(0, 40) + '"' : 'NO ENCONTRADA';
      Logger.log('✓ ' + fu.nombre + ' — ' + libro.getName() + ' / ' + t.hoja.getName() + ' — ' + (t.datos.length - 1) + ' filas' +
        '\n   Documento: ' + col(c.doc) + ' | Nivel: ' + col(c.nivel) + ' | Evaluación: ' + col(c.pasa) +
        '\n   Nacimiento: ' + col(c.nac) + ' | WhatsApp: ' + col(c.tel) + ' | Doc (archivo): ' + col(c.archDoc) + ' | EPS (archivo): ' + col(c.archEps) +
        '\n   Para llenar datos → Nombre: ' + col(c.nom) + ' | Apellidos: ' + col(c.ape) + ' | Barrio: ' + col(c.barrio) + ' | EPS: ' + col(c.eps) + ' | Acudiente: ' + col(c.acu) + ' | Correo: ' + col(c.correo));
    } catch (err) { Logger.log('✗ ' + fu.nombre + ': no pude abrirlo (¿está compartido con esta cuenta?) — ' + err); }
  });
  try {
    limpiarCache();
    const idx = indice_();
    Logger.log('Con datos para llenar el formulario (nombre guardado): ' + idx.filter(r => r.x && r.x.nombres).length);
    Logger.log('Alumnos distintos: ' + idx.length + ' · con fecha de nacimiento: ' + idx.filter(r => r.f).length + ' · con documento guardado: ' + idx.filter(r => r.dl).length);
  } catch (err) { Logger.log('✗ Lista de alumnos: ' + err + (err.stack ? '\n' + err.stack : '')); }
  Logger.log('Listo. Si todo tiene ✓, implementa una Nueva versión.');
}

// Revisa uno por uno los libros que necesita el motor y dice cuál no se puede abrir (y con qué cuenta).
function revisarPermisos() {
  const yo = Session.getEffectiveUser().getEmail() || '(cuenta desconocida)';
  Logger.log('Cuenta que ejecuta este Apps Script: ' + yo);
  const prueba = (nombre, id) => {
    try { const l = SpreadsheetApp.openById(id); Logger.log('✓ ' + nombre + ': "' + l.getName() + '"'); return true; }
    catch (e) { Logger.log('✗ ' + nombre + ' (ID ' + id + '): ' + yo + ' no tiene acceso. Pide que lo compartan como Editor con ' + yo + '.'); return false; }
  };
  if (!idDe_(CONFIG_APP.id)) { Logger.log('✗ Falta llenar CONFIG_APP.id (arriba, en "LLENA ESTO") con el ID de CONFIGURACIÓN APP.'); return false; }
  if (!prueba('CONFIGURACIÓN APP', idDe_(CONFIG_APP.id))) return false;
  let ok = true, datos;
  try { datos = libroConfig_(); } catch (e) { Logger.log('✗ ' + e.message); return false; }
  let idPerm = '';
  for (let r = 0; r < Math.min(datos.length, 5) && !idPerm; r++) for (let c = 0; c < datos[r].length; c++)
    if (norm_(datos[r][c]).indexOf('libro permanente') === 0) { for (let k = c + 1; k < datos[r].length && !idPerm; k++) idPerm = idDe_(datos[r][k]); }
  ok = (idPerm ? prueba('Libro Permanente', idPerm) : (Logger.log('✗ No encontré el ID del Libro Permanente en la pestaña ' + CONFIG_APP.pestana), false)) && ok;
  const activos = ciclos_().filter(x => !x.espera && x.activo);
  if (activos.length) ok = prueba('Libro del ciclo activo ' + activos[activos.length - 1].ciclo, activos[activos.length - 1].id) && ok;
  ciclos_().filter(x => x.espera && x.activo).forEach(x => { ok = prueba('Lista de espera', x.id) && ok; });
  if (!ok) Logger.log('Corrige los ✗ (compartir como Editor) y vuelve a ejecutar probarTodo.');
  return ok;
}

// 2) limpiarCache: para que la página tome YA un cambio hecho directamente en las hojas.
function limpiarCache() {
  const cache = CacheService.getScriptCache(), base = 'idx2_' + CONFIG_APP.pestana;
  const n = Number(cache.get(base + '_n') || 0);
  cache.removeAll([base + '_n', 'cfg_' + CONFIG_APP.pestana, 'act_' + CONFIG_APP.pestana, 'usr_' + CONFIG_APP.pestana].concat(Array.from({ length: n }, (_, i) => base + '_' + i)));
  try {
    const g = libroPermanente_().getSheetByName(T_GENERAL).getDataRange().getValues().find(r => norm_(r[0]).indexOf('carpeta de fotos') === 0);
    if (g && idDe_(g[1])) cache.remove('fot_' + CONFIG_APP.pestana + '_' + idDe_(g[1]));
  } catch (e) {}
  Logger.log('Memoria borrada.');
}
