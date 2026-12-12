// =====================================================================
//  CONFIGURACIÓN DE LA PÁGINA — Escuela de Natación Mantarrayas
//  Edita este archivo para cambiar precios, horarios, pagos, enlaces, etc.
//  No necesitas tocar index.html ni app.js.
// =====================================================================
window.MANTARRAYAS = {
  // Respaldo: se usa solo si una sede no tiene su propio "appsScriptUrl".
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbwTeZPQG48hRu5OTjQAinj6P-KQbKxObYFa_yzsWnqPKZLNIMPhT-DsWSiP7U5L0BZFtQ/exec",

  periodo: "2027-1",
  instagram: "https://www.instagram.com/mantarrayasbello",
  nota: "Cada nivel tiene 8 clases de 50 minutos (Pulpitos: 40 minutos). La inscripción se paga al inscribirse y el nivel a más tardar el primer día de clase.",
  maxArchivoMB: 10,

  sedes: {
    aranjuez: {
      nombre: "Sede Aranjuez",
      lugar: "Piscinas de la I. E. Francisco Luis Hernández Betancur",
      ciudad: "Aranjuez, Medellín",
      mapa: "https://maps.google.com/?q=6.279819,-75.558853",
      whatsapp: "573332904174",
      whatsappTexto: "333 290 4174",

      // URL del Apps Script de la hoja de ARANJUEZ (termina en /exec)
      appsScriptUrl: "https://script.google.com/macros/s/AKfycbwTeZPQG48hRu5OTjQAinj6P-KQbKxObYFa_yzsWnqPKZLNIMPhT-DsWSiP7U5L0BZFtQ/exec",

      valores: { inscripcion: 30000, nivel: 130000 },
      pago: {
        banco: "Bancolombia — Cuenta de ahorros",
        cuenta: "377-000071-69",
        llave: "@mantarrayasaranj",
        titular: "Juan Sebastián Fajardo",
        qr: "qr-aranjuez.jpg"   // sube la imagen del QR con este nombre
      },

      // Horarios por nivel. Cambia esta lista cada periodo.
      horarios: {
        "Pulpitos":       ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Pingüinos":      ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Ranas":          ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Tiburones":      ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Nivel 1 (jóvenes)":        ["Sábados 2:00 p. m.", "Domingos 2:00 p. m."],
        "Nivel 2 (jóvenes)":        ["Sábados 3:00 p. m.", "Domingos 3:00 p. m."],
        "Nivel 3 (jóvenes)":        ["Domingos 3:00 p. m."],
        "Nivel 4 (jóvenes)":        ["Domingos 3:00 p. m."],
        "Adultos 1":      ["Sábados 3:00 p. m.", "Domingos 3:00 p. m."],
        "Adultos 2":      ["Sábados 3:00 p. m.", "Domingos 3:00 p. m."],
        "Adultos 3":      ["Sábados 3:00 p. m."],
        "Adultos 4":      ["Sábados 3:00 p. m."],
        "Adultos 5":      ["Sábados 3:00 p. m."],
        "Hidroaeróbicos": ["Domingos 4:00 p. m."]
      }
    },

    bello: {
      nombre: "Sede Bello",
      lugar: "Polideportivo Tulio Ospina",
      ciudad: "Bello, Antioquia",
      mapa: "https://maps.google.com/?q=Polideportivo+Tulio+Ospina+Bello",
      whatsapp: "573157827840",
      whatsappTexto: "315 782 7840",

      // URL del Apps Script de la hoja de BELLO (termina en /exec)
      appsScriptUrl: "https://script.google.com/macros/s/AKfycbyv34spN_k9d-CgMN3fi6BVMlsDCxEahA8jxrJYH9Do_fK62rw1Bu-SmpK7ErbCVdfd/exec",

      valores: { inscripcion: 30000, nivel: 130000 },   // PENDIENTE confirmar valores de Bello
      pago: {
        banco: "PENDIENTE — Banco y tipo de cuenta",
        cuenta: "PENDIENTE",
        llave: "PENDIENTE",
        titular: "Juan Camilo Toro",
        qr: "qr-bello.jpg"
      },

      // Si dejas la lista vacía, el formulario dice "te confirmamos el horario por WhatsApp".
      horarios: {
        "Pulpitos":       ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Pingüinos":      ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Ranas":          ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Tiburones":      ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Nivel 1 (jóvenes)":        ["Sábados 2:00 p. m.", "Domingos 2:00 p. m."],
        "Nivel 2 (jóvenes)":        ["Sábados 3:00 p. m.", "Domingos 3:00 p. m."],
        "Nivel 3 (jóvenes)":        ["Domingos 3:00 p. m."],
        "Nivel 4 (jóvenes)":        ["Domingos 3:00 p. m."],
        "Adultos 1":      ["Sábados 3:00 p. m.", "Domingos 3:00 p. m."],
        "Adultos 2":      ["Sábados 3:00 p. m.", "Domingos 3:00 p. m."],
        "Adultos 3":      ["Sábados 3:00 p. m."],
        "Adultos 4":      ["Sábados 3:00 p. m."],
        "Adultos 5":      ["Sábados 3:00 p. m."],
        "Adultos 6":      ["Sábados 3:00 p. m."],
        "Adultos 7":      ["Sábados 3:00 p. m."],
        "Adultos 8":      ["Sábados 3:00 p. m."],
        "Hidroaeróbicos": ["Domingos 4:00 p. m."]
      }
    }
  }
};
