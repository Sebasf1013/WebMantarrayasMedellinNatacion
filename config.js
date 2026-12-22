// =====================================================================
//  CONFIGURACIÓN FIJA DE LA PÁGINA — Escuela de Natación Mantarrayas
//  Horarios, costos, datos de pago, QR, grupo de WhatsApp e implementos YA NO van aquí:
//  se cambian con el botón "Administrador" de la página o en el Libro Permanente de cada sede
//  (pestañas Web_Horarios, Web_Costos y Web_General).
//  Aquí solo queda lo que casi nunca cambia: datos de cada sede y el link de su Apps Script.
// =====================================================================
window.MANTARRAYAS = {
  instagram: "https://www.instagram.com/mantarrayasbello",
  maxArchivoMB: 10,
  sedePrincipal: "bello",          // su WhatsApp es el del botón verde flotante
  mensajeWhatsApp: "Hola, vengo de la página web y quiero más información sobre las sedes y las clases de natación.",

  sedes: {
    aranjuez: {
      nombre: "Sede Aranjuez",
      lugar: "Piscinas de la I. E. Francisco Luis Hernández Betancur",
      ciudad: "Aranjuez, Medellín",
      mapa: "https://maps.google.com/?q=6.279819,-75.558853",
      whatsapp: "573332904174",
      whatsappTexto: "333 290 4174",
      appsScriptUrl: "https://script.google.com/macros/s/AKfycbzCWfuQP56-5QsbEyEacDWbpuwhNEwB22rzbh8Y0TcuJjhv2ftu4H0gcG0-0wO8b9hW6Q/exec"      // ← pega aquí la URL /exec de la hoja de ARANJUEZ
    },
    bello: {
      nombre: "Sede Bello",
      lugar: "Polideportivo Tulio Ospina",
      ciudad: "Bello, Antioquia",
      mapa: "https://maps.google.com/?q=Polideportivo+Tulio+Ospina+Bello",
      whatsapp: "573157827840",
      whatsappTexto: "315 782 7840",
      appsScriptUrl: "https://script.google.com/macros/s/AKfycbyMDrFvsnix8TlhIaKSKhX7rrlF4_rs0YmjfSADCpfsGJYHbefgqeZz4fFFBNR5zsm8/exec",     // ← pega aquí la URL /exec de la hoja de BELLO

      // Preguntas que SOLO aparecen en la inscripción de esta sede (una por alumno).
      // requerido: true = obligatoria · otro: true = agrega la opción "Otro" con un campo para escribir.
      camposExtra: [
        { id: "grupo", etiqueta: "Grupo poblacional del alumno", requerido: true, opciones: [
          "Ninguno", "Situación de discapacidad", "Rom (Gitanos)", "Desmovilizados", "Desplazados",
          "Víctimas del conflicto armado", "Indígenas", "Comunidades Afro", "LGBTQ+", "Migrantes",
          "Red Unidos", "Madres Cabeza de Familia", "Población Especial"] },
        { id: "comuna", etiqueta: "Comuna donde vive el alumno", requerido: true, otro: true, opciones: [
          "Comuna 1 - París", "Comuna 2 - La Madera", "Comuna 3 - Santa Ana", "Comuna 4 - Suárez",
          "Comuna 5 - La Cumbre", "Comuna 6 - Bellavista", "Comuna 7 - Altos de Niquía", "Comuna 8 - Niquía",
          "Comuna 9 - Guasimalito", "Comuna 10 - Fontidueño", "Comuna 11 - Zamora", "Comuna 12 - El Pinar",
          "Vereda La China", "Vereda La Unión", "Corregimiento San Félix", "Vereda Charco Verde",
          "Vereda El Tambo", "Vereda Cuartas", "Vereda Cerezales", "Vereda Tierradentro",
          "Vereda Granizal", "Vereda Nueva Jerusalén", "Vereda Proterito"] }
      ]
    }
  }
};
