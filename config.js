// =====================================================================
//  CONFIGURACIÓN DE LA PÁGINA — Escuela de Natación Mantarrayas
//  Edita este archivo para cambiar precios, horarios, enlaces, etc.
//  No necesitas tocar index.html ni app.js.
// =====================================================================
window.MANTARRAYAS = {
  // Pega aquí la URL de tu Apps Script (ver LEEME.md, paso 3).
  // Mientras esté vacía, el formulario funciona en "modo prueba" y no guarda nada.
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbwTeZPQG48hRu5OTjQAinj6P-KQbKxObYFa_yzsWnqPKZLNIMPhT-DsWSiP7U5L0BZFtQ/exec",

  periodo: "2027-1",

  instagram: "https://www.instagram.com/mantarrayasbello",

  valores: {
    inscripcion: 30000,   // se paga al inscribirse
    nivel: 130000,        // se paga a más tardar el primer día de clase
    nota: "Cada nivel tiene 8 clases de 50 minutos (Pulpitos: 40 minutos)."
  },

  pago: {
    banco: "Bancolombia — Cuenta de ahorros",
    cuenta: "377-000071-69",
    llave: "@mantarrayasaranj",
    titular: "Juan Sebastián Fajardo"
  },

  sedes: {
    aranjuez: {
      nombre: "Sede Aranjuez",
      lugar: "Piscinas de la I. E. Francisco Luis Hernández Betancur",
      ciudad: "Aranjuez, Medellín",
      mapa: "https://maps.google.com/?q=6.279819,-75.558853",
      whatsapp: "573332904174",
      whatsappTexto: "333 290 4174",
      // Horarios por nivel. Cambia esta lista cada periodo.
      horarios: {
        "Pulpitos":       ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Pingüinos":      ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Ranas":          ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Tiburones":      ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Nivel 1":        ["Sábados 2:00 p. m.", "Domingos 2:00 p. m."],
        "Nivel 2":        ["Sábados 3:00 p. m.", "Domingos 3:00 p. m."],
        "Nivel 3":        ["Domingos 3:00 p. m."],
        "Nivel 4":        ["Domingos 3:00 p. m."],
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
      // Si dejas la lista vacía, el formulario dirá "te confirmamos el horario por WhatsApp".
      horarios: {
        "Pulpitos":       ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Pingüinos":      ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Ranas":          ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Tiburones":      ["Sábados 1:00 p. m.", "Sábados 2:00 p. m.", "Domingos 1:00 p. m.", "Domingos 2:00 p. m."],
        "Nivel 1":        ["Sábados 2:00 p. m.", "Domingos 2:00 p. m."],
        "Nivel 2":        ["Sábados 3:00 p. m.", "Domingos 3:00 p. m."],
        "Nivel 3":        ["Domingos 3:00 p. m."],
        "Nivel 4":        ["Domingos 3:00 p. m."],
        "Adultos 1":      ["Sábados 3:00 p. m.", "Domingos 3:00 p. m."],
        "Adultos 2":      ["Sábados 3:00 p. m.", "Domingos 3:00 p. m."],
        "Adultos 3":      ["Sábados 3:00 p. m."],
        "Adultos 4":      ["Sábados 3:00 p. m."],
        "Adultos 5":      ["Sábados 3:00 p. m."],
        "Hidroaeróbicos": ["Domingos 4:00 p. m."]
      }
    }
  }
};
