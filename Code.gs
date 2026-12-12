/**
 * Escuela de Natación Mantarrayas — receptor de inscripciones
 * Guarda cada inscripción en la hoja "Inscripciones" y los archivos en Google Drive.
 * Instrucciones de instalación: ver LEEME.md
 *
 */

const HOJA = 'Inscripciones';
const CARPETA = 'Inscripciones Mantarrayas';     // en Drive se crea una carpeta por sede: 'Inscripciones Mantarrayas - Sede …'
const AVISAR_POR_CORREO = true;                  // te llega un correo por cada inscripción

const COLUMNAS = [
  'Fecha', 'Periodo', 'Sede', 'Nivel', 'Horario', 'Primera vez',
  'Tipo de documento', 'Documento', 'Nombres', 'Apellidos', 'Fecha de nacimiento', 'Edad', 'Género', 'Barrio',
  'Acudiente', 'Parentesco', 'WhatsApp', 'Correo',
  'EPS / Sisbén', 'Condición médica',
  'Cómo se enteró', 'Acepta términos', 'Autoriza datos', 'Autoriza imagen',
  'Documento (archivo)', 'Certificado EPS (archivo)', 'Comprobante de pago (archivo)',
  'Pagó', 'Debe', 'Estado', 'Observaciones'
];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const d = JSON.parse(e.postData.contents);
    const hoja = obtenerHoja_();
    const carpeta = obtenerCarpeta_(d);
    const f = d.files || {};
    const link = k => f[k] ? guardarArchivo_(carpeta, f[k], k) : (d.nuevo === 'No' && k !== 'f_pago' ? 'Ya registrado (antiguo)' : '');

    // Se escribe cada dato según el NOMBRE del encabezado (fila 1), no según la posición.
    // Así puedes agregar columnas propias en cualquier lugar: quedan en blanco para que las llenes.
    const fila = {
      'Fecha': new Date(), 'Periodo': d.periodo, 'Sede': d.sedeNombre, 'Nivel': d.nivel, 'Horario': d.horario,
      'Primera vez': d.nuevo, 'Tipo de documento': d.tipoDoc, 'Documento': "'" + d.documento,
      'Nombres': d.nombres, 'Apellidos': d.apellidos, 'Fecha de nacimiento': d.nacimiento, 'Edad': d.edad,
      'Género': d.genero, 'Barrio': d.barrio, 'Acudiente': d.acudiente, 'Parentesco': d.parentesco,
      'WhatsApp': "'" + String(d.whatsapp).replace(/\D/g, ''), 'Correo': d.correo,
      'EPS / Sisbén': d.eps, 'Condición médica': d.salud, 'Cómo se enteró': d.fuente,
      'Acepta términos': d.terminos, 'Autoriza datos': d.datos, 'Autoriza imagen': d.imagen,
      'Documento (archivo)': link('f_doc'), 'Certificado EPS (archivo)': link('f_eps'),
      'Comprobante de pago (archivo)': link('f_pago'), 'Estado': 'Pendiente de verificar'
    };
    const encabezados = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0];
    hoja.appendRow(encabezados.map(h => (String(h).trim() in fila) ? fila[String(h).trim()] : ''));

    if (AVISAR_POR_CORREO) try {
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
        'Nueva inscripción ' + d.sedeNombre + ': ' + d.nombres + ' ' + d.apellidos + ' — ' + d.nivel,
        d.sedeNombre + '\n' + d.nivel + ' · ' + d.horario + '\nAcudiente: ' + d.acudiente + '\nWhatsApp: ' + d.whatsapp);
    } catch (errCorreo) {}   // si se acaba el cupo diario de correos, la inscripción igual se guarda
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return json_({ ok: true, mensaje: 'Receptor de inscripciones Mantarrayas activo' });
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

function obtenerCarpeta_(d) {
  const nombreRaiz = CARPETA + ' - ' + (d.sedeNombre || 'Sin sede');
  const raices = DriveApp.getFoldersByName(nombreRaiz);
  const raiz = raices.hasNext() ? raices.next() : DriveApp.createFolder(nombreRaiz);
  const nombre = (d.periodo || '') + ' - ' + d.documento + ' - ' + d.nombres + ' ' + d.apellidos;
  return raiz.createFolder(nombre);
}

function guardarArchivo_(carpeta, f, tipo) {
  const blob = Utilities.newBlob(Utilities.base64Decode(f.data), f.type, tipo + ' - ' + f.name);
  return carpeta.createFile(blob).getUrl();
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}