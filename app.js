(function () {
  "use strict";
  const C = window.MANTARRAYAS;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const money = n => "$" + Number(n || 0).toLocaleString("es-CO");
  const wa = (num, txt) => "https://wa.me/" + num + (txt ? "?text=" + encodeURIComponent(txt) : "");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* =================== ajustes y estado =================== */
  const MAXB = (C.maxArchivoMB || 10) * 1024 * 1024;
  const sedeKeys = Object.keys(C.sedes);
  const urlDe = k => (C.sedes[k] && C.sedes[k].appsScriptUrl) || "";
  const principal = C.sedes[C.sedePrincipal] ? C.sedePrincipal : sedeKeys[0];
  const MSG = C.mensajeWhatsApp || "Hola, vengo de la página web y quiero más información sobre las sedes y las clases de natación.";
  const NIVELES = ["Pulpitos", "Pingüinos", "Ranas", "Tiburones", ...Array.from({ length: 8 }, (_, i) => "Nivel " + (i + 1)), "Semillero niños",
    ...Array.from({ length: 9 }, (_, i) => "Adultos " + i), "Semillero adultos", "Hidroaeróbicos"];
  const CFG = {};            // configuración de cada sede (viene del Libro Permanente)
  const conteos = {};        // inscritos por "Nivel|Horario"
  let enviados = new Set();
  const LS = "mant_cfg_v5_";
  const clave = (n, h) => n + "|" + h;

  /* =================== configuración desde el Libro Permanente =================== */
  function aplicarConfig(k, cfg) {
    CFG[k] = cfg; conteos[k] = cfg.conteo || {};
    renderSedes(); renderCostos(); renderTraer(); renderEspera(); renderHero(); renderConocenos();
    if (typeof cards === "function" && sedeKey() === k) { cards().forEach(fillNivel); fillPago(); }
  }
  async function cargarConfig(k) {
    const url = urlDe(k); if (!url) { renderSedes(); renderCostos(); return; }
    try {
      const j = await (await fetch(url + "?accion=config")).json();
      if (!j.ok) throw new Error(j.error);
      aplicarConfig(k, j.config);
      try { localStorage.setItem(LS + k, JSON.stringify(j.config)); } catch (e) {}
    } catch (e) { console.warn("No se pudo cargar la configuración de " + k, e); if (!CFG[k]) { renderSedes(); renderCostos(); } }
  }
  const nivelesSede = k => { const h = (CFG[k] && CFG[k].horarios) || []; return NIVELES.filter(n => h.some(x => x.nivel === n)); };
  const horariosDe = (k, nivel) => ((CFG[k] && CFG[k].horarios) || []).filter(x => x.nivel === nivel);
  const costoDe = (k, nivel) => { const c = (CFG[k] && CFG[k].costos) || []; return c.find(x => x.programa === nivel) || c.find(x => x.programa === "General") || { inscripcion: 0, nivel: 0 }; };
  const avisarDe = k => (CFG[k] && CFG[k].avisar) || 3;

  function restantes(k, nivel, horario, excepto) {
    const fila = horariosDe(k, nivel).find(x => x.horario === horario);
    if (!fila || !fila.cupo) return Infinity;
    const guardado = c => enviados.has(valOf(c, "documento"));
    let usados = (conteos[k] || {})[clave(nivel, horario)] || 0;
    $$(".alumno").forEach(c => { if (c !== excepto && !guardado(c) && valOf(c, "nivel") === nivel && valOf(c, "horario") === horario) usados++; });
    if (excepto && guardado(excepto) && valOf(excepto, "nivel") === nivel && valOf(excepto, "horario") === horario) usados--;
    return fila.cupo - usados;
  }
  const textoCupo = r => r <= 0 ? "LLENO" : r === 1 ? "¡queda 1 cupo!" : `¡quedan ${r} cupos!`;

  /* =================== secciones de la página =================== */
  $("#year").textContent = new Date().getFullYear();

  function renderSedes() {
    $("#sedes-list").innerHTML = sedeKeys.map(k => {
      const s = C.sedes[k], cfg = CFG[k];
      const fechas = cfg && cfg.calendario && cfg.calendario.some(c => c.fechas.length);
      return `<article class="sede"><div class="sede-head"><h3>${esc(s.nombre)}</h3><p>${esc(s.lugar)} · ${esc(s.ciudad)}</p></div>
        <div class="sede-body"><div class="sede-ver">
          <button type="button" class="btn btn-ghost btn-sm ver-horarios" data-k="${k}">🕒 Ver horarios y niveles</button>
          ${fechas ? `<button type="button" class="btn btn-ghost btn-sm ver-fechas" data-k="${k}">📅 Ver fechas de inicio de clases</button>` : ""}
          <a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="${esc(s.mapa)}">📍 Ver en el mapa</a>
          <a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="${wa(s.whatsapp, `Hola, vengo de la página web y quiero más información sobre las clases de natación en la ${s.nombre}.`)}">WhatsApp ${esc(s.whatsappTexto)}</a></div></div></article>`;
    }).join("");
    if (!$("#cal-modal").hidden && horariosAbiertos) abrirHorarios(horariosAbiertos);   // se actualiza si llegan datos nuevos
  }

  /* =================== ventana de horarios y niveles =================== */
  // Resumen de lo que se aprende en cada nivel (Programa de contenidos Mantarrayas)
  const QUE_APRENDE = {
    "Pulpitos": "Primer contacto con la piscina: juegos, confianza en el agua y hábitos de higiene.",
    "Pingüinos": "Flotación en diferentes posiciones y primeros desplazamientos con patada.",
    "Ranas": "Flotación sin ayuda, patrón respiratorio y patada estable.",
    "Tiburones": "Mantenerse a flote y desplazarse en agua profunda. Prepara para los niveles técnicos.",
    "Nivel 1": "Propulsión: patada en flecha, lateral, de espalda y de delfín.",
    "Nivel 2": "Respiración lateral al desplazarse, apnea, brazada de espalda e inmersiones.",
    "Nivel 3": "Estilos libre y espalda completos.",
    "Nivel 4": "Inicio del estilo pecho: patada y brazada.",
    "Nivel 5": "Estilo pecho completo, coordinado, y cambios de estilo.",
    "Nivel 6": "Inicio del estilo mariposa: patada y brazada.",
    "Nivel 7": "Estilo mariposa completo y cambios de estilo.",
    "Nivel 8": "Integral: se pulen los cuatro estilos y se adapta al nivel competitivo.",
    "Semillero niños": "Entrenamiento para festivales y competencias: vueltas, salidas, clavados y resistencia.",
    "Adultos 0": "Desde cero: perder el miedo, flotar y desplazarse con seguridad.",
    "Adultos 1": "Propulsión: patadas básicas y desplazamiento.",
    "Adultos 2": "Respiración lateral, apnea y brazada de espalda.",
    "Adultos 3": "Estilos libre y espalda completos.",
    "Adultos 4": "Inicio del estilo pecho: patada y brazada.",
    "Adultos 5": "Estilo pecho completo y cambios de estilo.",
    "Adultos 6": "Inicio del estilo mariposa: patada y brazada.",
    "Adultos 7": "Estilo mariposa completo.",
    "Adultos 8": "Se pulen los cuatro estilos y se corrige la técnica.",
    "Semillero adultos": "Entrenamiento para festivales y competencias de adultos.",
    "Hidroaeróbicos": "Ejercicio en el agua, de bajo impacto, para mantenerse activo y cuidar las articulaciones."
  };
  const GRUPOS = [["Ambientación (niños)", /^(Pulpitos|Pingüinos|Ranas|Tiburones)$/], ["Niveles técnicos (niños y jóvenes)", /^Nivel \d/], ["Adultos", /^Adultos \d/],
    ["Semilleros", /^Semillero/], ["Hidroaeróbicos", /^Hidro/]];
  const cargandoHTML = txt => `<p class="cargando"><span class="spin" aria-hidden="true"></span>${txt}</p>`;
  let horariosAbiertos = "";
  function abrirHorarios(k) {
    horariosAbiertos = k;
    const s = C.sedes[k], cfg = CFG[k], avisar = avisarDe(k);
    $("#cal-title").textContent = "Horarios y niveles · " + s.nombre;
    let html;
    if (!cfg) html = urlDe(k) ? cargandoHTML("Un momento, estamos consultando los horarios de esta sede…") : `<p class="hint">Escríbenos por WhatsApp para conocer los horarios de esta sede.</p>`;
    else {
      const niv = nivelesSede(k);
      if (!niv.length) html = `<p class="hint">Por ahora no hay horarios publicados en esta sede. Escríbenos por WhatsApp y te contamos.</p>`;
      else {
        const tarjeta = n => {
          const hs = horariosDe(k, n).map(x => {
            const r = restantes(k, n, x.horario);
            const tag = r <= 0 ? ` <em class="lleno">Lleno</em>` : r <= avisar ? ` <em>${r === 1 ? "1 cupo" : r + " cupos"}</em>` : "";
            return `<li${r <= 0 ? ' class="off"' : ""}>${esc(x.horario)}${tag}</li>`;
          }).join("");
          const d = QUE_APRENDE[n] || "";
          return `<div class="hn" tabindex="0"><b>${esc(n)}${d ? ' <i aria-hidden="true">ⓘ</i>' : ""}</b><ul>${hs}</ul>${d ? `<p class="hn-d">${esc(d)}</p>` : ""}</div>`;
        };
        html = `<p class="hint">${matchMedia("(hover: none)").matches ? "Toca" : "Pasa el cursor sobre"} un nivel para ver qué se aprende en él.</p>` + GRUPOS.map(([t, re]) => {
          const ns = niv.filter(n => re.test(n)); if (!ns.length) return "";
          return `<h4 class="hn-g">${t}</h4><div class="hn-grid">${ns.map(tarjeta).join("")}</div>`;
        }).join("") + `<p class="hn-pie"><a class="btn btn-red" href="#inscripcion" data-cerrar data-k="${k}">Inscribirme en esta sede</a></p>`;
      }
    }
    $("#cal-body").innerHTML = html;
    if ($("#cal-modal").hidden) { $("#cal-modal").hidden = false; document.body.style.overflow = "hidden"; }
  }
  // tocar un nivel (celular) muestra u oculta su descripción
  $("#cal-body").addEventListener("click", e => {
    const h = e.target.closest(".hn"); if (h) { const o = h.classList.contains("ver"); $$("#cal-body .hn.ver").forEach(x => x.classList.remove("ver")); if (!o) h.classList.add("ver"); }
    const ir = e.target.closest("[data-cerrar]");
    if (ir) { $("#cal-modal").hidden = true; document.body.style.overflow = ""; horariosAbiertos = "";
      const r = ir.dataset.k && document.querySelector(`input[name="sede"][value="${ir.dataset.k}"]`); if (r && !r.checked) r.click(); }
  });

  /* =================== calendario de fechas de clase =================== */
  const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
  const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const DSEM = ["domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados"], DSEM1 = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"], ORDEN_SEM = [1, 2, 3, 4, 5, 6, 0];
  // "8 sábados · 8 domingos": cada día de la semana es un grupo distinto, por eso no se suman
  function resumenDias(fechas) {
    const n = {}; fechas.forEach(f => { const [y, m, d] = f.split("-").map(Number); const w = new Date(y, m - 1, d).getDay(); n[w] = (n[w] || 0) + 1; });
    return ORDEN_SEM.filter(w => n[w]).map(w => `${n[w]} ${n[w] === 1 ? DSEM1[w] : DSEM[w]}`).join(" · ");
  }
  const fechaCorta = f => { const [y, m, d] = f.split("-").map(Number); return `${d} ${MESES[m - 1].slice(0, 3).toLowerCase()}`; };
  const finDeSemana = f => { const [y, m, d] = f.split("-").map(Number); const w = new Date(y, m - 1, d).getDay(); return w === 0 || w === 6; };
  // ciclos: [{ciclo, color, fechas:[aaaa-mm-dd]}] · opts.click(fecha) para el panel
  function calHTML(ciclos, year, opts = {}) {
    const mapa = {}; ciclos.forEach((c, i) => c.fechas.forEach(f => { mapa[f] = i; }));
    const hoy = new Date(), hoyIso = iso(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    return `<div class="cal-year">${MESES.map((mes, m) => {
      const ini = (new Date(year, m, 1).getDay() + 6) % 7, dias = new Date(year, m + 1, 0).getDate();
      let celdas = Array.from({ length: ini }, () => `<span></span>`).join("");
      for (let d = 1; d <= dias; d++) {
        const f = iso(year, m, d), i = mapa[f], c = i != null ? ciclos[i] : null;
        celdas += `<span class="cal-d${c ? " on" : ""}${f === hoyIso ? " hoy" : ""}${opts.click ? " clic" : ""}" data-f="${f}"${c ? ` style="background:${esc(c.color)}" title="${esc(c.ciclo)}"` : ""}>${d}</span>`;
      }
      return `<div class="cal-m"><b>${mes}</b><div class="cal-g"><i>L</i><i>M</i><i>X</i><i>J</i><i>V</i><i>S</i><i>D</i>${celdas}</div></div>`;
    }).join("")}</div>`;
  }
  // Leyenda: un ciclo por renglón, con inicio y fin (fin de semana y entre semana por separado) y número de clases
  function leyendaHTML(ciclos) {
    const rango = fs => `Inicio <b>${fechaCorta(fs[0])}</b> · fin <b>${fechaCorta(fs[fs.length - 1])}</b>`;
    return `<div class="cal-ley">${ciclos.filter(c => c.fechas.length).map(c =>
      `<div class="cal-ley-i"><i style="background:${esc(c.color)}"></i><div><b>${esc(c.ciclo)}</b> · ${Number(c.clases) || 8} clases${c.nota ? ` · <span class="hint">${esc(c.nota)}</span>` : ""}<small>${rango(c.fechas)}</small></div></div>`).join("")}</div>`;
  }
  function anioInicial(ciclos) {
    const hoy = new Date(), hoyIso = iso(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    const todas = ciclos.flatMap(c => c.fechas).sort(), prox = todas.find(f => f >= hoyIso) || todas[todas.length - 1];
    return prox ? Number(prox.slice(0, 4)) : hoy.getFullYear() + (hoy.getMonth() >= 10 ? 1 : 0);   // sin fechas: en nov/dic ya se planea el año siguiente
  }
  // Ver fechas: pestañas "Fin de semana" y "Entre semana"; cada una muestra solo sus ciclos y sus días
  function abrirFechas(k) {
    const todos = (CFG[k] && CFG[k].calendario || []).filter(c => c.fechas.length); if (!todos.length) return;
    const de = tipo => todos.map(c => ({ ...c, fechas: c.fechas.filter(f => tipo === "fds" ? finDeSemana(f) : !finDeSemana(f)) })).filter(c => c.fechas.length);
    const grupos = { fds: de("fds"), sem: de("sem") };
    let tipo = grupos.fds.length ? "fds" : "sem", y = anioInicial(grupos[tipo]);
    const pinta = () => {
      const ciclos = grupos[tipo], anios = [...new Set(ciclos.flatMap(c => c.fechas.map(f => Number(f.slice(0, 4)))))].sort();
      $("#cal-title").textContent = "Fechas de clase · " + C.sedes[k].nombre;
      const tabs = grupos.fds.length && grupos.sem.length ? `<div class="cal-tabs"><button type="button" data-t="fds" class="${tipo === "fds" ? "on" : ""}">Clases de fin de semana</button><button type="button" data-t="sem" class="${tipo === "sem" ? "on" : ""}">Clases entre semana</button></div>` : "";
      $("#cal-body").innerHTML = tabs + `<div class="cal-nav"><button type="button" class="btn btn-ghost btn-sm" data-y="-1"${y <= anios[0] ? " disabled" : ""}>‹ ${y - 1}</button><b>${y}</b><button type="button" class="btn btn-ghost btn-sm" data-y="1"${y >= anios[anios.length - 1] ? " disabled" : ""}>${y + 1} ›</button></div>`
        + leyendaHTML(ciclos.filter(c => c.fechas.some(f => f.startsWith(String(y))))) + calHTML(ciclos, y);
      $$("#cal-body .cal-nav button").forEach(b => b.addEventListener("click", () => { y += Number(b.dataset.y); pinta(); }));
      $$("#cal-body .cal-tabs button").forEach(b => b.addEventListener("click", () => { tipo = b.dataset.t; y = anioInicial(grupos[tipo]); pinta(); }));
    };
    pinta(); $("#cal-modal").hidden = false; document.body.style.overflow = "hidden";
  }
  $("#sedes-list").addEventListener("click", e => {
    const b = e.target.closest(".ver-fechas, .ver-horarios"); if (!b) return;
    if (b.classList.contains("ver-fechas")) { horariosAbiertos = ""; abrirFechas(b.dataset.k); }
    else abrirHorarios(b.dataset.k);
  });
  // Fotos de Drive: se prueba primero el enlace directo de Google y, si falla, la miniatura de Drive
  const fotoSrcs = (id, w) => [`https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w${w}`, `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${w}`];
  function cargarFoto(img, id, w, alFallar) {
    const srcs = fotoSrcs(id, w); let i = 0;
    img.onerror = () => { i++; if (i < srcs.length) img.src = srcs[i]; else if (alFallar) alFallar(); };
    img.src = srcs[0];
  }
  // Galería: se abre al tocar las fotos de la portada; flechas para pasar, y enlace a Instagram
  function abrirGaleria(desde) {
    const ids = $$("#hero-media .hero-foto").map(x => x.dataset.id); if (!ids.length) return;
    horariosAbiertos = "";
    let i = Math.max(0, ids.indexOf(desde));
    $("#cal-title").textContent = "Fotos de nuestras clases";
    $("#cal-body").innerHTML = `<div class="galeria"><button type="button" class="gal-btn ant" aria-label="Foto anterior">‹</button><img class="gal-img" alt="Foto de clase"><button type="button" class="gal-btn sig" aria-label="Foto siguiente">›</button></div>
      <p class="gal-num"></p>${C.instagram ? `<div class="fotos-acc"><a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="${esc(C.instagram)}">📷 Ver más en Instagram</a></div>` : ""}`;
    const img = $("#cal-body .gal-img");
    const pinta = () => { cargarFoto(img, ids[i], 1600); $("#cal-body .gal-num").textContent = `${i + 1} / ${ids.length}`; };
    const mover = d => { i = (i + d + ids.length) % ids.length; pinta(); };
    $("#cal-body .ant").addEventListener("click", () => mover(-1)); $("#cal-body .sig").addEventListener("click", () => mover(1));
    let x0 = null; img.addEventListener("touchstart", e => x0 = e.touches[0].clientX, { passive: true });
    img.addEventListener("touchend", e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) mover(dx < 0 ? 1 : -1); x0 = null; });
    A.galeria = mover; pinta(); $("#cal-modal").hidden = false; document.body.style.overflow = "hidden";
  }
  document.addEventListener("keydown", e => { if ($("#cal-modal").hidden || !$("#cal-body .galeria")) return; if (e.key === "ArrowRight") A.galeria(1); if (e.key === "ArrowLeft") A.galeria(-1); });
  const cerrarCal = () => { $("#cal-modal").hidden = true; document.body.style.overflow = ""; horariosAbiertos = ""; };
  $("#cal-close").addEventListener("click", cerrarCal);
  $("#cal-modal").addEventListener("click", e => { if (e.target.id === "cal-modal") cerrarCal(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#cal-modal").hidden) cerrarCal(); });

  /* =================== conócenos: profesores (fotos de Drive con el nombre en el archivo) =================== */
  // "EstebanAranjuez.jpg" → Esteban · Sede Aranjuez   ·   "Juan Pablo_Bello.png" → Juan Pablo · Sede Bello
  function profeDe(archivo) {
    let t = String(archivo || "").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_\-.]+/g, " ").replace(/([a-záéíóúñ])([A-ZÁÉÍÓÚÑ])/g, "$1 $2").trim();
    const pal = t.split(/\s+/), ult = normT(pal[pal.length - 1] || "");
    const k = pal.length > 1 && sedeKeys.find(x => normT(x) === ult || normT(C.sedes[x].nombre).replace(/^sede /, "") === ult);
    const nombre = (k ? pal.slice(0, -1) : pal).join(" ").toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase());
    return { nombre, sede: k ? C.sedes[k].nombre : "", k: k || "" };
  }
  function listaProfes() {
    const vistos = {}, out = [];
    // solo las fotos cuyo nombre trae nombre + sede (ej. EstebanAranjuez.jpg); así la carpeta puede ser la misma de las fotos generales
    sedeKeys.forEach(k => ((CFG[k] && CFG[k].profes) || []).forEach(p => { const d = profeDe(p.n); if (d.k && d.nombre && !vistos[p.id]) { vistos[p.id] = 1; out.push(Object.assign({ id: p.id }, d)); } }));
    return out.sort((a, b) => (a.sede + a.nombre).localeCompare(b.sede + b.nombre, "es"));
  }
  function renderConocenos() { const b = $("#conocenos-btn"); if (b) b.hidden = !listaProfes().length; }
  function abrirConocenos() {
    const ps = listaProfes(); if (!ps.length) return;
    horariosAbiertos = "";
    $("#cal-title").textContent = "Conoce a nuestros profesores";
    $("#cal-body").innerHTML = `<p class="hint">Ellos son los profesores de Mantarrayas.</p><div class="profes">${ps.map(p =>
      `<figure class="profe"><img alt="${esc(p.nombre)}" data-id="${esc(p.id)}"><figcaption><b>${esc(p.nombre)}</b>${p.sede ? `<span>${esc(p.sede)}</span>` : ""}</figcaption></figure>`).join("")}</div>`;
    $$("#cal-body .profe img").forEach(img => cargarFoto(img, img.dataset.id, 600, () => img.closest(".profe").classList.add("sin-foto")));
    $("#cal-modal").hidden = false; document.body.style.overflow = "hidden";
  }
  document.addEventListener("click", e => { if (e.target.closest("#conocenos-btn")) abrirConocenos(); });

  /* =================== lista de espera =================== */
  function renderEspera() {
    const ks = sedeKeys.filter(k => CFG[k] && CFG[k].espera && urlDe(k)), sec = $("#lista-espera");
    sec.hidden = !ks.length; if (!ks.length) return;
    const box = $("#espera-sedes"), prev = box.querySelector("input:checked")?.value;
    box.innerHTML = ks.map(k => `<label class="choice"><input type="radio" name="esede" value="${k}" required${prev === k || ks.length === 1 ? " checked" : ""}><span>${esc(C.sedes[k].nombre)}<small>${esc(C.sedes[k].ciudad)}</small></span></label>`).join("");
  }
  $("#espera-form").addEventListener("input", e => { e.target.classList.remove("invalid"); $("#espera-error").textContent = ""; });
  $("#espera-form").addEventListener("submit", async ev => {
    ev.preventDefault();
    const f = ev.target, err = $("#espera-error"), ok = $("#espera-ok"), b = f.querySelector('button[type="submit"]');
    err.textContent = ""; ok.hidden = true; $$(".invalid", f).forEach(x => x.classList.remove("invalid"));
    const k = f.querySelector('input[name="esede"]:checked')?.value, cero = f.querySelector('input[name="cero"]:checked')?.value;
    const tel = f.whatsapp.value.replace(/\D/g, ""), edad = Number(f.edad.value);
    let msg = "";
    ["nombre", "acudiente"].forEach(n => { if (!f[n].value.trim()) { f[n].classList.add("invalid"); msg = msg || "Completa los campos marcados con *."; } });
    if (!(edad >= 1 && edad <= 100)) { f.edad.classList.add("invalid"); msg = msg || "Escribe la edad del alumno."; }
    if (tel.length < 10) { f.whatsapp.classList.add("invalid"); msg = msg || "El WhatsApp debe tener al menos 10 dígitos."; }
    if (!k || !cero) msg = msg || "Elige la sede y responde si inicia de cero.";
    if (msg) { err.textContent = msg; return; }
    b.disabled = true; b.textContent = "Enviando, un momento…";
    try {
      const j = await (await fetch(urlDe(k), { method: "POST", body: JSON.stringify({ accion: "espera", sedeNombre: C.sedes[k].nombre, nombre: f.nombre.value.trim(), edad, cero, acudiente: f.acudiente.value.trim(), whatsapp: tel, web: f.web.value }) })).json();
      if (!j.ok) throw new Error(j.error);
      ok.textContent = `✓ ${f.nombre.value.trim()} quedó en la lista de espera de la ${C.sedes[k].nombre}. Te escribiremos por WhatsApp cuando haya un cupo.`; ok.hidden = false;
      ["nombre", "edad", "acudiente", "whatsapp"].forEach(n => f[n].value = ""); f.querySelectorAll('input[name="cero"]').forEach(r => r.checked = false);
    } catch (e) { err.textContent = "No se pudo enviar: " + (e.message || "revisa tu conexión") + ". También puedes escribirnos por WhatsApp."; }
    finally { b.disabled = false; b.textContent = "Anotarme en la lista de espera"; }
  });

  function renderCostos() {
    $("#costos-list").innerHTML = sedeKeys.map(k => {
      const s = C.sedes[k], cfg = CFG[k];
      if (!cfg) return `<article class="pago-card"><h3>${esc(s.nombre)}</h3>${urlDe(k) ? cargandoHTML("Un momento, estamos trayendo los valores de esta sede…") : `<p class="hint">Escríbenos por WhatsApp para conocer los costos.</p>`}</article>`;
      const gen = cfg.costos.find(c => c.programa === "General");
      const otros = cfg.costos.filter(c => c.programa !== "General");
      return `<article class="pago-card"><h3>${esc(s.nombre)}</h3>
        ${gen ? `<div class="price-row"><div class="price"><span>Inscripción <small>(una vez al año)</small></span><strong>${money(gen.inscripcion)}</strong></div>
        <div class="price"><span>Nivel (8 clases)</span><strong>${money(gen.nivel)}</strong></div></div>` : ""}
        ${otros.map(c => `<div class="price price-wide"><span>${esc(c.programa)}</span><strong>${money(c.nivel)}</strong><small>${c.inscripcion ? "Inscripción " + money(c.inscripcion) : "Sin inscripción · se paga completo al inscribirse"}${c.nota && !/inscrip/i.test(c.nota) ? " · " + esc(c.nota) : ""}</small></div>`).join("")}
      </article>`;
    }).join("");
  }

  const ICONOS = [
    [/traje|vestido|licra/, '<path d="M20 8c0 6 4 9 12 9s12-3 12-9h6l-3 12c-1 4 1 8 3 12l-4 22H18l-4-22c2-4 4-8 3-12L14 8z"/>'],
    [/gorro/, '<path d="M10 40c0-14 10-26 22-26s22 12 22 26v4H10z"/><path d="M12 46h40v6H12z" opacity=".7"/>'],
    [/chancla|sandalia/, '<ellipse cx="22" cy="34" rx="9" ry="20"/><ellipse cx="44" cy="34" rx="9" ry="20" opacity=".8"/><path d="M15 26q7 8 14 0M37 26q7 8 14 0" stroke="#fff" stroke-width="3" fill="none"/>'],
    [/gafa|lente/, '<circle cx="20" cy="34" r="11"/><circle cx="44" cy="34" r="11"/><path d="M31 34h2" stroke="currentColor" stroke-width="5"/><path d="M4 30l5 2M60 30l-5 2" stroke="currentColor" stroke-width="4"/><circle cx="20" cy="34" r="6" fill="#fff" opacity=".5"/><circle cx="44" cy="34" r="6" fill="#fff" opacity=".5"/>'],
    [/toalla/, '<rect x="14" y="10" width="36" height="44" rx="4"/><path d="M14 44h36" stroke="#fff" stroke-width="3"/>'],
    [/bloqueador|protector/, '<rect x="22" y="14" width="20" height="40" rx="6"/><rect x="27" y="6" width="10" height="9" rx="2"/>']
  ];
  const icono = t => { const n = t.toLowerCase(); const f = ICONOS.find(([re]) => re.test(n)); return `<svg viewBox="0 0 64 64" aria-hidden="true" fill="currentColor">${f ? f[1] : '<path d="M14 33l12 12 24-26" stroke="currentColor" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'}</svg>`; };
  /* portada: fotos de las sedes al azar en el recuadro del logo */
  let heroFotos = [], heroTimer = null;
  function renderHero() {
    const deProfes = new Set(listaProfes().map(p => p.id));   // las fotos de profesores no salen en la portada
    const ids = [...new Set(sedeKeys.flatMap(k => (CFG[k] && CFG[k].fotos) || []))].filter(id => !deProfes.has(id));
    const box = $("#hero-media"); if (!box || !ids.length || ids.join() === heroFotos.join()) return;
    heroFotos = ids; clearInterval(heroTimer);
    const orden = ids.slice().sort(() => Math.random() - .5).slice(0, 12);
    box.querySelectorAll(".hero-foto").forEach(x => x.remove());
    orden.forEach(id => {
      const img = new Image(); img.className = "hero-foto"; img.alt = ""; img.decoding = "async"; img.dataset.id = id;
      cargarFoto(img, id, 900, () => img.remove());
      box.insertBefore(img, box.querySelector(".hero-sello"));
    });
    let i = 0;
    const mostrar = () => { const fs = $$(".hero-foto", box); if (!fs.length) { box.classList.remove("con-fotos"); return; } box.classList.add("con-fotos"); fs.forEach((f, k) => f.classList.toggle("on", k === i % fs.length)); i++; };
    setTimeout(mostrar, 900); heroTimer = setInterval(mostrar, 4500);
  }
  $("#hero-media").addEventListener("click", () => { const on = $("#hero-media .hero-foto.on"); if (on) abrirGaleria(on.dataset.id); });

  function renderTraer() {
    const k = CFG[principal] ? principal : sedeKeys.find(x => CFG[x]);
    const items = (k && CFG[k].implementos && CFG[k].implementos.length) ? CFG[k].implementos : ["Traje de baño de licra", "Gorro de natación", "Chanclas", "Gafas (opcional)"];
    $("#traer-grid").innerHTML = items.map((t, i) => {
      const m = t.match(/^(.*?)\s*\((.*)\)\s*$/);
      return `<div class="traer-item c${i % 4}">${icono(t)}<b>${esc(m ? m[1] : t)}</b>${m ? `<small>${esc(m[2])}</small>` : ""}</div>`;
    }).join("");
    $("#terms-implementos").textContent = items.join(", ") + ".";
    $$(".faq-implementos").forEach(x => x.textContent = items.join(", ") + ".");
  }

  renderSedes(); renderCostos(); renderTraer();
  $("#contact-btns").innerHTML = sedeKeys.map(k => `<a class="btn" target="_blank" rel="noopener" href="${wa(C.sedes[k].whatsapp, `Hola, vengo de la página web y quiero más información sobre las clases de natación en la ${C.sedes[k].nombre}.`)}">WhatsApp ${esc(C.sedes[k].nombre.replace("Sede ", ""))}</a>`).join("")
    + `<a class="btn" target="_blank" rel="noopener" href="${esc(C.instagram)}">Instagram</a>`
    + `<button type="button" class="btn" id="conocenos-btn" hidden>👋 Conoce a nuestros profesores</button>`;
  $("#wa-float").href = wa(C.sedes[principal].whatsapp, MSG);

  const menuBtn = $(".menu-btn"), nav = $(".nav");
  menuBtn.addEventListener("click", () => { const o = nav.classList.toggle("open"); menuBtn.setAttribute("aria-expanded", o); });
  $$(".nav a, .nav button").forEach(a => a.addEventListener("click", () => nav.classList.remove("open")));

  /* =================== formulario =================== */
  const STEPS = [["Alumnos", "Sede y quiénes se inscriben"], ["Acudiente", "Quién inscribe"], ["Pago", "Comprobante"], ["Términos", "Autorizaciones"], ["Resumen", "Revisar y enviar"]];
  const MAX_ALUMNOS = 6;
  const DRAFT = "mantarrayas_borrador_v5";
  const form = $("#form"), sets = $$("fieldset", form), box = $("#alumnos");
  const files = {};
  let cur = 0, maxReached = 0, uid = 0;

  $("#sede-choices").innerHTML = sedeKeys.map(k => `<label class="choice"><input type="radio" name="sede" value="${k}" required><span>${esc(C.sedes[k].nombre)}<small>${esc(C.sedes[k].ciudad)}</small></span></label>`).join("");
  function sedeKey() { return form.querySelector('input[name="sede"]:checked')?.value || ""; }

  function alumnoHTML(id) {
    const n = f => `a${id}_${f}`;
    return `<article class="alumno" data-id="${id}">
      <div class="alumno-head"><h4>Alumno <span class="num"></span></h4><button type="button" class="link quitar">Quitar</button></div>
      <div class="field"><label>¿Es la primera vez que entrena con nosotros este año? *</label>
        <div class="choices choices-3">
          <label class="choice"><input type="radio" name="${n("tipo")}" value="nuevo" required><span>Sí, es nuevo en el club<small>Nunca ha entrenado con nosotros</small></span></label>
          <label class="choice"><input type="radio" name="${n("tipo")}" value="volvio"><span>Sí, pero ya estuvo antes<small>Entrenó con nosotros en años anteriores</small></span></label>
          <label class="choice"><input type="radio" name="${n("tipo")}" value="este_anio"><span>No, ya entrenó este año<small>Viene de un nivel de este año</small></span></label>
        </div></div>
      <div class="grid2">
        <div class="field"><label>Tipo de documento *</label><select name="${n("tipoDoc")}" required><option value="">Selecciona…</option>${TIPOS_DOC.map(o => `<option>${o}</option>`).join("")}</select></div>
        <div class="field"><label>Número de documento *</label><input name="${n("documento")}" inputmode="numeric" required></div>
        <div class="field"><label>Fecha de nacimiento *</label><input name="${n("nacimiento")}" type="date" required><small class="hint edad"></small></div>
      </div>
      <div class="verif" hidden>
        <p class="verif-txt">Como ya estuvo en el club, búscalo con su documento y fecha de nacimiento: llenamos sus datos y su nivel.</p>
        <div class="verif-btns"><button type="button" class="btn btn-blue btn-sm buscar">Buscar alumno</button></div>
        <div class="field verif-tel" hidden><label>WhatsApp del acudiente con el que se inscribió antes</label><input name="${n("telver")}" type="tel" inputmode="numeric" placeholder="300 000 0000"><small class="hint">Algunos registros antiguos no tienen fecha de nacimiento: en ese caso verificamos con este número.</small></div>
        <div class="verif-res" role="status"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Nombres *</label><input name="${n("nombres")}" required autocomplete="off"></div>
        <div class="field"><label>Apellidos *</label><input name="${n("apellidos")}" required autocomplete="off"></div>
        <div class="field"><label>Género *</label><select name="${n("genero")}" required><option value="">Selecciona…</option><option>Femenino</option><option>Masculino</option><option>Otro / Prefiero no decir</option></select></div>
        <div class="field"><label>Barrio donde vive *</label><input name="${n("barrio")}" required></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Nivel a matricular *</label><select name="${n("nivel")}" required></select></div>
        <div class="field"><label>Horario *</label><select name="${n("horario")}" required><option value="">Primero elige el nivel</option></select><small class="cupo-msg"></small></div>
      </div>
      <p class="nivel-help"></p>
      <div class="grid2">
        <div class="field"><label>Parentesco con el acudiente</label><select name="${n("parentesco")}"><option value="">Selecciona…</option><option>Hijo(a)</option><option>Es el mismo acudiente (adulto)</option><option>Otro familiar</option></select></div>
        <div class="field"><label>¿A qué EPS está afiliado el alumno? *</label><select name="${n("eps")}" required data-otro="1"><option value="">Selecciona…</option>${EPS_LISTA.map(o => `<option>${o}</option>`).join("")}<option value="Otro">Otra</option></select><input name="${n("eps")}_otro" class="otro-txt" placeholder="¿Cuál EPS?" hidden required></div>
        <div class="field"><label>Condición médica o neurodivergencia</label><input name="${n("salud")}" placeholder="Ninguna"></div>
      </div>
      <div class="extras grid2"></div>
      <div class="docs grid2">
        <div class="field doc-doc"><label>Copia del documento de identidad *</label><input name="${n("f_doc")}" type="file" accept="image/*,application/pdf" required><small class="hint">Foto o PDF, máximo ${C.maxArchivoMB || 10} MB.</small></div>
        <div class="field doc-eps"><label>Certificado de afiliación a EPS o Sisbén *</label><input name="${n("f_eps")}" type="file" accept="image/*,application/pdf" required><small class="hint">Se pide al inicio de cada semestre (enero y julio). ¿No lo tienes? <a href="${ADRES}" target="_blank" rel="noopener">Descárgalo en ADRES</a>: escribe el tipo y número de documento del alumno, toca Consultar y descarga el certificado en PDF.</small></div>
      </div>
      <p class="note-ok docs-nota" hidden></p>
    </article>`;
  }
  const ADRES = "https://www.adres.gov.co/consulte-su-eps";
  const TIPOS_DOC = ["Registro civil", "Tarjeta de identidad", "Cédula", "Cédula de extranjería o PPT", "Pasaporte"];
  const EPS_LISTA = ["Sura", "Savia Salud", "Salud Total", "Nueva EPS", "Coosalud", "Sanitas", "Policía Nacional", "Sisbén"];
  function cards() { return $$(".alumno", box); }
  const fieldOf = (card, f) => card.querySelector(`[name="a${card.dataset.id}_${f}"]`);
  function valOf(card, f) {
    if (f === "tipo") return card.querySelector(`input[name="a${card.dataset.id}_tipo"]:checked`)?.value || "";
    const el = fieldOf(card, f);
    if (el && el.tagName === "SELECT" && el.value === "Otro" && el.dataset.otro) return (fieldOf(card, f + "_otro")?.value || "").trim();
    return (fieldOf(card, f)?.value || "").trim();
  }
  const esAntiguo = c => ["volvio", "este_anio"].includes(valOf(c, "tipo"));
  const requiereVerificar = c => esAntiguo(c) && !!urlDe(sedeKey()) && c.dataset.manual !== "1";
  function edadDe(v) {
    if (!v) return null;
    const b = new Date(v + "T00:00:00"), t = new Date();
    let e = t.getFullYear() - b.getFullYear();
    if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) e--;
    return e;
  }
  function porEdad(e) {
    if (e == null || e < 4) return [];
    if (e <= 5) return ["Pulpitos"];
    if (e <= 7) return ["Pingüinos"];
    if (e <= 9) return ["Ranas"];
    if (e < 18) return ["Tiburones", ...Array.from({ length: 8 }, (_, i) => "Nivel " + (i + 1))];
    return [...Array.from({ length: 9 }, (_, i) => "Adultos " + i), "Hidroaeróbicos"];
  }

  /* qué niveles puede tomar este alumno */
  function permitidos(card) {
    const k = sedeKey(), tipo = valOf(card, "tipo"), e = edadDe(valOf(card, "nacimiento"));
    if (!k) return { lista: [], ph: "Primero elige la sede (arriba)" };
    if (!CFG[k]) return { lista: [], ph: urlDe(k) ? "Un momento, cargando horarios…" : "Sin horarios en línea" };
    if (!tipo) return { lista: [], ph: "Primero responde si es la primera vez" };
    let ok;
    if (tipo === "nuevo") {
      if (e == null) return { lista: [], ph: "Primero escribe la fecha de nacimiento" };
      ok = porEdad(e);
      if (!ok.length) return { lista: [], ph: "Menores de 4 años: escríbenos" };
    } else if (esAntiguo(card) && card.dataset.manual === "1") {
      if (e == null) return { lista: [], ph: "Primero escribe la fecha de nacimiento" };
      ok = e < 18 ? NIVELES.filter(n => !/^Adultos|adultos|Hidro/.test(n)) : NIVELES.filter(n => /^Adultos|adultos|Hidro/.test(n));
    } else if (requiereVerificar(card)) {
      if (card.dataset.ver !== "ok") return { lista: [], ph: "Primero busca al alumno ↑" };
      ok = JSON.parse(card.dataset.niveles || "[]");
      if (e != null && e >= 18) ok = ok.concat("Hidroaeróbicos");
    } else ok = NIVELES;
    const lista = nivelesSede(k).filter(n => ok.includes(n));
    return { lista, ph: lista.length ? "Selecciona…" : "No hay horarios para su nivel en esta sede" };
  }

  function fillNivel(card) {
    const sel = fieldOf(card, "nivel"), prev = sel.value, { lista, ph } = permitidos(card);
    sel.innerHTML = `<option value="">${esc(ph)}</option>` + lista.map(x => `<option>${esc(x)}</option>`).join("");
    sel.disabled = !lista.length;
    if (lista.includes(prev)) sel.value = prev; else if (lista.length === 1) sel.value = lista[0];
    const k = sedeKey(), help = card.querySelector(".nivel-help");
    help.innerHTML = k ? `¿Tienes dudas sobre el nivel? <a target="_blank" rel="noopener" href="${wa(C.sedes[k].whatsapp, `Hola, vengo de la página web y tengo una duda sobre el nivel para inscribir en la ${C.sedes[k].nombre}.`)}">Escríbenos al WhatsApp de la ${esc(C.sedes[k].nombre)}</a>.` : "";
    fillHorario(card); toggleDocs(card);
  }
  function fillHorario(card) {
    const k = sedeKey(), nivel = fieldOf(card, "nivel").value, sel = fieldOf(card, "horario"), prev = sel.value;
    const msg = card.querySelector(".cupo-msg"); msg.textContent = ""; msg.className = "cupo-msg";
    if (!nivel) { sel.innerHTML = `<option value="">Primero elige el nivel</option>`; sel.disabled = true; return; }
    sel.disabled = false;
    const hs = horariosDe(k, nivel).map(x => x.horario), avisar = avisarDe(k);
    sel.innerHTML = `<option value="">Selecciona…</option>` + hs.map(h => {
      const r = restantes(k, nivel, h, card);
      return `<option value="${esc(h)}"${r <= 0 ? " disabled" : ""}>${esc(h + (r <= avisar ? " — " + textoCupo(r) : ""))}</option>`;
    }).join("");
    const libres = hs.filter(h => restantes(k, nivel, h, card) > 0);
    if (libres.includes(prev)) sel.value = prev; else if (libres.length === 1 && hs.length === 1) sel.value = hs[0];
    if (!libres.length) { msg.innerHTML = CFG[k] && CFG[k].espera ? `Todos los horarios de este nivel están llenos. <a href="#lista-espera">Anótate en la lista de espera</a>.` : "Todos los horarios de este nivel están llenos. Escríbenos por WhatsApp para la lista de espera."; msg.classList.add("alerta"); }
    else if (sel.value) { const r = restantes(k, nivel, sel.value, card); if (r <= avisar) { msg.textContent = r === 1 ? "¡Queda 1 cupo en este horario!" : `¡Quedan ${r} cupos en este horario!`; msg.classList.add("alerta"); } }
  }
  const refreshHorarios = excepto => cards().forEach(c => { if (c !== excepto) fillHorario(c); });

  /* documentos: cuáles se piden */
  function docsPedidos(card) {
    const k = sedeKey(), cfg = CFG[k];
    if (!esAntiguo(card) || !urlDe(k) || !cfg || cfg.pedirTodos) return { doc: true, eps: true };
    if (card.dataset.ver !== "ok") return { doc: false, eps: false, esperar: true };
    return { doc: card.dataset.tieneDoc !== "1", eps: card.dataset.epsVigente !== "1" };
  }
  function toggleDocs(card) {
    const p = docsPedidos(card), cfg = CFG[sedeKey()], nota = card.querySelector(".docs-nota");
    card.querySelector(".doc-doc").hidden = !p.doc;
    card.querySelector(".doc-eps").hidden = !p.eps;
    const txt = [];
    if (esAntiguo(card) && cfg && cfg.pedirTodos) txt.push("En este periodo pedimos documento y certificado de EPS actualizados a todos los alumnos.");
    else if (!p.esperar && esAntiguo(card)) {
      if (!p.doc) txt.push("Usaremos el documento de identidad que ya nos enviaste.");
      if (!p.eps) txt.push("Su certificado de EPS de este semestre ya está registrado.");
    }
    nota.textContent = txt.join(" "); nota.hidden = !txt.length;
  }
  /* preguntas propias de cada sede (config.js → camposExtra) */
  function fillExtras(card) {
    const k = sedeKey(), campos = (C.sedes[k] && C.sedes[k].camposExtra) || [], cont = card.querySelector(".extras");
    const prev = {}; campos.forEach(c => prev[c.id] = valOf(card, c.id));
    cont.innerHTML = campos.map(c => {
      const n = `a${card.dataset.id}_${c.id}`;
      return `<div class="field"><label>${esc(c.etiqueta)}${c.requerido ? " *" : ""}</label>
        <select name="${n}"${c.requerido ? " required" : ""}${c.otro ? ' data-otro="1"' : ""}><option value="">Selecciona…</option>${c.opciones.map(o => `<option>${esc(o)}</option>`).join("")}${c.otro ? "<option>Otro</option>" : ""}</select>
        ${c.otro ? `<input name="${n}_otro" class="otro-txt" placeholder="¿Cuál?" hidden${c.requerido ? " required" : ""}>` : ""}</div>`;
    }).join("");
    cont.hidden = !campos.length;
    campos.forEach(c => setExtra(card, c, prev[c.id]));
  }
  function setExtra(card, c, v) {
    const sel = fieldOf(card, c.id); if (!sel || !v) return;
    if (c.opciones.includes(v)) sel.value = v;
    else if (c.otro) { sel.value = "Otro"; fieldOf(card, c.id + "_otro").value = v; }
    const t = fieldOf(card, c.id + "_otro"); if (t) t.hidden = sel.value !== "Otro";
  }
  function toggleTipo(card) {
    card.querySelector(".verif").hidden = !requiereVerificar(card);
    fillNivel(card);
  }
  function resetVerif(card) {
    if (!card.dataset.ver && !card.dataset.manual) return;
    ["ver", "niveles", "tieneDoc", "epsVigente", "manual"].forEach(x => delete card.dataset[x]);
    const res = card.querySelector(".verif-res"); res.textContent = ""; res.className = "verif-res";
    fillNivel(card);
  }

  // Búsqueda de un alumno antiguo: 1) documento · 2) si no aparece, pide revisarlo · 3) si sigue sin aparecer,
  // busca por nombre y apellidos y luego por fecha de nacimiento · 4) si no lo encuentra, ofrece inscribirlo como nuevo.
  // Pasa los datos de la inscripción anterior al formulario (solo llena lo que esté vacío; todo se puede cambiar)
  const normT = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  let acudientePrevio = null;
  function opcionDe(lista, v, reglas) { const t = normT(v); const r = reglas.find(([k]) => t.includes(k)); return r ? r[1] : lista.find(o => normT(o) === t) || ""; }
  function llenarDatos(card, x) {
    const pon = (f, v) => { const el = fieldOf(card, f); if (el && v && !el.value) el.value = v; };
    const tit = v => { v = String(v || "").trim(); return v && (v === v.toLowerCase() || v === v.toUpperCase() || /\s[a-záéíóúñ]/.test(v)) ? v.toLowerCase().replace(/(^|[\s-])([a-záéíóúñü])/g, (m, a, b) => a + b.toUpperCase()) : v; };
    pon("nombres", tit(x.nombres)); pon("apellidos", tit(x.apellidos)); pon("barrio", tit(x.barrio));
    pon("tipoDoc", opcionDe(TIPOS_DOC, x.tipoDoc, [["registro", "Registro civil"], ["tarjeta", "Tarjeta de identidad"], ["extranj", "Cédula de extranjería o PPT"], ["ppt", "Cédula de extranjería o PPT"], ["pasaporte", "Pasaporte"], ["cedula", "Cédula"], ["ciudadan", "Cédula"]]));
    pon("genero", opcionDe([], x.genero, [["fem", "Femenino"], ["masc", "Masculino"], ["otro", "Otro / Prefiero no decir"]]));
    const eps = fieldOf(card, "eps");
    if (eps && x.eps && !eps.value) {
      const o = opcionDe(EPS_LISTA, x.eps, [["sura", "Sura"], ["savia", "Savia Salud"], ["sabia", "Savia Salud"], ["salud total", "Salud Total"], ["nueva", "Nueva EPS"], ["coosalud", "Coosalud"], ["sanitas", "Sanitas"], ["polic", "Policía Nacional"], ["sisben", "Sisbén"]]);
      if (o) eps.value = o; else if (!/^ningun/.test(normT(x.eps))) { eps.value = "Otro"; const t = fieldOf(card, "eps_otro"); t.value = x.eps; t.hidden = false; }
    }
    if (!acudientePrevio && (x.acudiente || x.whatsapp || x.correo)) acudientePrevio = x;
  }
  function aplicarAlumno(card, al) {
    const res = card.querySelector(".verif-res");
    Object.assign(card.dataset, { ver: "ok", niveles: JSON.stringify(al.niveles), tieneDoc: al.tieneDoc ? "1" : "0", epsVigente: al.epsVigente ? "1" : "0" });
    delete card.dataset.manual;
    llenarDatos(card, al.datos || {});
    const nom = ((al.datos && al.datos.nombres) || "").split(" ")[0];
    res.className = "verif-res bien";
    const hayDatos = al.datos && Object.values(al.datos).some(Boolean);
    res.innerHTML = (hayDatos ? `✓ ${nom ? "Encontramos a " + esc(nom) + ". " : ""}Llenamos sus datos de la inscripción anterior: revísalos abajo y cámbialos si algo cambió.<br>` : "✓ Encontramos su registro. Completa abajo sus datos.<br>")
      + (al.niveles.length === 1 ? `Nivel que le corresponde: <b>${esc(al.niveles[0])}</b>. Elige el horario.` : `Aún no tenemos registrada su evaluación final. Puede seguir en <b>${esc(al.niveles[0])}</b>, o pasar a <b>${esc(al.niveles[1])}</b> si el profesor le dijo que pasaba al siguiente nivel.`);
    fillNivel(card); saveDraft();
    if (fieldOf(card, "nivel").disabled) { res.innerHTML += " Ese nivel no tiene horarios abiertos en esta sede; escríbenos por WhatsApp."; res.className = "verif-res mal"; }
  }
  // Búsqueda: 1) documento + fecha de nacimiento · 2) si no aparece, pide revisarlo · 3) nombre y apellidos, luego fecha + un nombre
  // · 4) si no lo encuentra: "Es nuevo", "Llenar a mano" o WhatsApp. Si hay varios alumnos verificados, se elige cuál es.
  async function buscarNivel(card) {
    const res = card.querySelector(".verif-res"), url = urlDe(sedeKey()), k = sedeKey();
    const doc = valOf(card, "documento"), nac = valOf(card, "nacimiento"), tel = (valOf(card, "telver") || form.whatsapp.value).replace(/\D/g, "");
    res.className = "verif-res";
    const mal = t => { res.textContent = t; res.classList.add("mal"); };
    if (!doc) return mal("Escribe primero el número de documento.");
    if (!nac) return mal("Escribe la fecha de nacimiento del alumno: con ella confirmamos que es él o ella.");
    const q = async modo => {
      const p = new URLSearchParams({ accion: "buscar", modo, documento: doc, nacimiento: nac, whatsapp: tel, nombres: valOf(card, "nombres"), apellidos: valOf(card, "apellidos") });
      const j = await (await fetch(`${url}?${p}`)).json(); if (!j.ok) throw new Error(j.error); return j;
    };
    const manualBtn = `<button type="button" class="btn btn-ghost btn-sm llenar-manual">Llenar los datos a mano</button>`;
    const waBtn = `<a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="${wa(C.sedes[k].whatsapp, `Hola, vengo de la página web. Estoy inscribiendo a un alumno (documento ${doc}) en la ${C.sedes[k].nombre}, ya estuvo en el club pero no aparece su registro.`)}">Escribir por WhatsApp</a>`;
    res.textContent = "Buscando al alumno, un momento…";
    try {
      let j = await q("documento");
      if (!j.encontrado) {
        const n = Number(card.dataset.intentos || 0) + 1; card.dataset.intentos = n;
        if (n === 1) return mal("No encontramos ese número de documento. Revisa que esté bien escrito, corrígelo si hace falta y toca «Buscar alumno» otra vez.");
        if (!valOf(card, "nombres") || !valOf(card, "apellidos")) { res.className = "verif-res mal"; res.innerHTML = `Tampoco aparece con ese número. Escribe abajo sus nombres y apellidos (como se inscribió antes) y toca «Buscar alumno» otra vez: lo buscaremos por nombre y por fecha de nacimiento.<span class="verif-acciones">${manualBtn}</span>`; return; }
        res.textContent = "No aparece con ese documento. Buscando por nombre y apellidos…";
        j = await q("nombre");
        if (!j.encontrado) { res.textContent = "Buscando por fecha de nacimiento…"; j = await q("nacimiento"); }
        if (!j.encontrado) {
          res.className = "verif-res mal";
          res.innerHTML = `No encontramos registros anteriores de este alumno. Si es la primera vez que entrena con nosotros, márcalo como nuevo; si ya estuvo, llena sus datos a mano o escríbenos y te ayudamos.
            <span class="verif-acciones"><button type="button" class="btn btn-ghost btn-sm marcar-nuevo">Es nuevo en el club</button>${manualBtn}${waBtn}</span>`;
          return;
        }
      }
      if (!j.verificado) { card.querySelector(".verif-tel").hidden = false; res.className = "verif-res mal"; res.innerHTML = `Encontramos el registro, pero la fecha de nacimiento no coincide con la que tenemos. Revísala, o escribe arriba el WhatsApp del acudiente con el que se inscribió antes y busca de nuevo.<span class="verif-acciones">${manualBtn}${waBtn}</span>`; return; }
      const als = j.alumnos || [j];
      if (als.length === 1) return aplicarAlumno(card, als[0]);
      card._candidatos = als;
      res.className = "verif-res";
      res.innerHTML = `Encontramos varios alumnos con esos datos. ¿Cuál es?<span class="verif-acciones">${als.map((a, i) => `<button type="button" class="btn btn-ghost btn-sm elegir" data-i="${i}">${esc(((a.datos && a.datos.nombres) || "Alumno") + " " + ((a.datos && a.datos.apellidos) || ""))} · ${esc(a.niveles[0])}</button>`).join("")}${manualBtn}</span>`;
    } catch (e) { console.error(e); mal("No pudimos consultar en este momento. Intenta de nuevo o escríbenos por WhatsApp."); }
  }

  function renumber() {
    const cs = cards();
    cs.forEach((c, i) => { c.querySelector(".num").textContent = i + 1; c.querySelector(".quitar").hidden = cs.length === 1; });
    $("#add-alumno").hidden = cs.length >= MAX_ALUMNOS;
    fillPago();
  }
  function addAlumno(data) {
    const id = ++uid;
    box.insertAdjacentHTML("beforeend", alumnoHTML(id));
    const card = box.lastElementChild;
    fillExtras(card);
    const extras = (C.sedes[sedeKey()] && C.sedes[sedeKey()].camposExtra) || [];
    if (data) for (const [k, v] of Object.entries(data)) {
      const ex = extras.find(c => c.id === k); if (ex) { setExtra(card, ex, v); continue; }
      if (k === "tipo") { const r = card.querySelector(`input[name="a${id}_tipo"][value="${v}"]`); if (r) r.checked = true; continue; }
      if (k === "nivel" || k === "horario") continue;
      const el = fieldOf(card, k); if (el) el.value = v;
    }
    toggleTipo(card);
    if (data && data.nivel && !requiereVerificar(card)) { fieldOf(card, "nivel").value = data.nivel; fillHorario(card); if (data.horario) fieldOf(card, "horario").value = data.horario; }
    const ed = edadDe(valOf(card, "nacimiento")); card.querySelector(".edad").textContent = ed != null && ed >= 0 ? ed + " años" : "";
    renumber();
    return card;
  }
  box.addEventListener("change", e => {
    const card = e.target.closest(".alumno"); if (!card) return;
    const name = e.target.name || "";
    if (name.endsWith("_tipo")) {
      resetVerif(card); toggleTipo(card); fillPago();
      const fu = form.elements.fuente, alguno = cards().some(esAntiguo);
      if (alguno) fu.value = "Ya estaba en el club"; else if (fu.value === "Ya estaba en el club") fu.value = "";
    }
    if (e.target.dataset.otro) { const t = fieldOf(card, name.replace(/^a\d+_/, "") + "_otro"); if (t) { t.hidden = e.target.value !== "Otro"; if (!t.hidden) t.focus(); } }
    if (name.endsWith("_nacimiento")) { const ed = edadDe(e.target.value); card.querySelector(".edad").textContent = ed != null && ed >= 0 ? ed + " años" : ""; fillNivel(card); }
    if (name.endsWith("_nivel") || name.endsWith("_horario")) { fillHorario(card); refreshHorarios(card); fillPago(); }
  });
  box.addEventListener("input", e => {
    const card = e.target.closest(".alumno"); if (!card) return;
    if (/_(documento|nacimiento)$/.test(e.target.name || "")) resetVerif(card);
  });
  box.addEventListener("click", e => {
    const card = e.target.closest(".alumno"); if (!card) return;
    if (e.target.classList.contains("buscar")) { buscarNivel(card); return; }
    if (e.target.classList.contains("elegir")) { aplicarAlumno(card, card._candidatos[+e.target.dataset.i]); return; }
    if (e.target.classList.contains("llenar-manual")) {
      ["ver", "niveles", "tieneDoc", "epsVigente"].forEach(x => delete card.dataset[x]); card.dataset.manual = "1";
      const res = card.querySelector(".verif-res"); res.className = "verif-res";
      res.textContent = "Llena los datos a mano y elige el nivel que te indicó el profesor. Si tienes dudas, escríbenos por WhatsApp.";
      fillNivel(card); saveDraft(); return;
    }
    if (e.target.classList.contains("marcar-nuevo")) {
      const r = card.querySelector(`input[name="a${card.dataset.id}_tipo"][value="nuevo"]`); r.checked = true;
      r.dispatchEvent(new Event("change", { bubbles: true })); return;
    }
    if (!e.target.classList.contains("quitar")) return;
    $$('input[type="file"]', card).forEach(i => delete files[i.name]);
    card.remove(); renumber(); refreshHorarios(); saveDraft();
  });
  $("#add-alumno").addEventListener("click", () => addAlumno().scrollIntoView({ behavior: "smooth", block: "start" }));

  /* pago */
  const pagoHTML = p => `<strong>${esc(p.banco)}</strong><br>Número: <strong>${esc(p.cuenta)}</strong>` + (p.llave ? `<br>Llave: <strong>${esc(p.llave)}</strong>` : "") + `<br>A nombre de ${esc(p.titular)}`;
  const qrHTML = p => p.qr ? `<img class="qr" src="${esc(p.qr)}" alt="Código QR para pagar" onerror="this.remove()">` : "";
  // La inscripción se paga una vez al año. Quien ya entrenó este año no la paga, pero para separar el cupo
  // abona al nivel el mismo valor de la inscripción y el resto lo paga el primer día de clase.
  const pagaInscripcion = c => valOf(c, "tipo") !== "este_anio";
  let pagoOpc = "";
  function montos() {
    const k = sedeKey();
    return cards().filter(c => valOf(c, "nivel")).map(c => {
      const n = valOf(c, "nivel"), co = costoDe(k, n), valIns = Number(co.inscripcion) || 0, niv = Number(co.nivel) || 0;
      const completo = !valIns;   // programas sin inscripción (Hidroaeróbicos): se pagan completos al inscribirse
      const ins = pagaInscripcion(c) ? valIns : 0, abono = completo || pagaInscripcion(c) ? 0 : Math.min(valIns, niv);
      return { c, nombre: valOf(c, "nombres") || "Alumno", nivel: n, ins, abono, niv, completo, separar: completo ? niv : ins + abono };
    });
  }
  function textoPagoDe(m) {
    if (pagoOpc === "todo") return `Todo (${m.ins ? "inscripción + nivel" : "nivel"}): ${money(m.ins + m.niv)}`;
    if (pagoOpc === "ins") return m.completo ? `Pago completo: ${money(m.niv)}` : m.ins ? `Inscripción: ${money(m.ins)} · nivel ${money(m.niv)} pendiente`
      : m.abono ? `Abono al nivel: ${money(m.abono)} · resta ${money(m.niv - m.abono)} el primer día` : `Nivel ${money(m.niv)} el primer día de clase`;
    if (pagoOpc === "dia") return m.completo ? `Pago completo: ${money(m.niv)}` : `Paga el nivel (${money(m.niv)}) el primer día de clase`;
    return "";
  }
  function fillPago() {
    const k = sedeKey(), cfg = CFG[k];
    if (!k) { $("#pago-inline").innerHTML = `<p style="margin:0">Primero elige la sede en el paso 1.</p>`; return; }
    if (!cfg) { $("#pago-inline").innerHTML = `<p style="margin:0">Escríbenos al WhatsApp ${esc(C.sedes[k].whatsappTexto)} para recibir los datos de pago.</p>`; return; }
    const ms = montos(), sum = f => ms.reduce((a, m) => a + m[f], 0);
    const tIns = sum("ins"), tAbono = sum("abono"), tNiv = sum("niv"), tSep = sum("separar"), total = tIns + tNiv;
    if (pagoOpc === "ins" && !tSep) pagoOpc = ""; if (pagoOpc === "dia" && tSep) pagoOpc = "";
    const filas = ms.map(m => `<li><b>${esc(m.nombre)}</b> — ${esc(m.nivel)}: ${m.completo ? "sin inscripción · se paga completo al inscribirse, " + money(m.niv) : (m.ins ? "inscripción " + money(m.ins) : "ya pagó la inscripción este año · abono para separar " + money(m.abono)) + " · nivel " + money(m.niv)}</li>`).join("");
    const opc = (v, t, d) => `<label class="choice"><input type="radio" name="pagoOpc" value="${v}" required${pagoOpc === v ? " checked" : ""}><span>${t}<small>${d}</small></span></label>`;
    const hayComp = ms.some(m => m.completo), soloComp = ms.every(m => m.completo);
    const que = soloComp ? "Pago completo" : hayComp || (tIns && tAbono) ? "Para separar el cupo" : tIns ? "Solo la inscripción" : "Abono para separar el cupo";
    const resto = total - tSep;
    $("#pago-inline").innerHTML = `<div class="pago-datos"><div>
      <p style="margin:0 0 8px">Realiza el pago a la cuenta de la <strong>${esc(C.sedes[k].nombre)}</strong> y sube el comprobante.</p>
      <p style="margin:0">${pagoHTML(cfg.pago)}</p></div>${qrHTML(cfg.pago)}</div>
      ${filas ? `<ul class="ref-list">${filas}</ul>
      <div class="pago-totales">${tIns ? `<div><span>Inscripción (una vez al año)</span><b>${money(tIns)}</b></div>` : ""}<div><span>Nivel${ms.length > 1 ? "es" : ""}</span><b>${money(tNiv)}</b></div><div class="t"><span>Total</span><b>${money(total)}</b></div>${tSep && tSep < total ? `<div><span>Para separar el cupo</span><b>${money(tSep)}</b></div>` : ""}</div>
      <div class="field"><label>¿Qué vas a pagar ahora? *</label><div class="choices choices-3">
        ${tSep ? opc("ins", `${que} · ${money(tSep)}`, resto > 0 ? `El resto (${money(resto)}) lo pagas a más tardar el primer día de clase.` : "Con esto queda todo pago.") : opc("dia", "El nivel, el primer día de clase", "No necesitas subir comprobante ahora.")}
        ${tSep < total || !tSep ? opc("todo", `Todo de una vez · ${money(total)}`, tIns ? "Inscripción y nivel en un solo pago." : "Pagas el nivel completo desde ya.") : ""}
      </div></div>
      ${hayComp ? `<p class="hint" style="margin:0 0 6px">Hidroaeróbicos no paga inscripción, pero el curso se paga completo al inscribirse.</p>` : ""}
      ${tAbono ? `<p class="hint" style="margin:0 0 6px">Quien ya entrenó con nosotros este año no vuelve a pagar inscripción: para separar el cupo abona al nivel el mismo valor (${money(tAbono)}) y el resto lo paga el primer día de clase.</p>` : ""}` : `<p class="hint">Elige el nivel de cada alumno en el paso 1 para ver los valores.</p>`}
      <p class="hint" style="margin:6px 0 0">La inscripción se paga una vez al año. El nivel se paga a más tardar el primer día de clase. Puede ser un solo comprobante para todos.</p>`;
    $$('#pago-inline input[name="pagoOpc"]').forEach(r => r.addEventListener("change", () => { pagoOpc = r.value; togglePagoComprobante(); }));
    togglePagoComprobante();
  }
  function togglePagoComprobante() { $("#pago-comprobante").hidden = pagoOpc === "dia"; }
  $$('input[name="sede"]').forEach(r => r.addEventListener("change", () => { cards().forEach(c => { fillExtras(c); resetVerif(c); toggleTipo(c); }); fillPago(); }));

  /* archivos (base64 para el Apps Script) */
  form.addEventListener("change", e => {
    const inp = e.target; if (inp.type !== "file") return;
    const f = inp.files[0]; delete files[inp.name]; $("#error").textContent = ""; if (!f) return;
    if (f.size > MAXB) { $("#error").textContent = `Cada archivo debe pesar máximo ${C.maxArchivoMB || 10} MB.`; inp.value = ""; return; }
    const r = new FileReader();
    r.onload = () => files[inp.name] = { name: f.name, type: f.type || "application/octet-stream", data: String(r.result).split(",")[1] };
    r.readAsDataURL(f);
  });

  /* términos: hay que bajar hasta el final del texto para poder aceptar */
  const termsBox = $(".terms"), termsChecks = $$('input[name="terminos"], input[name="datos"]');
  function revisarTerminos() {
    const leido = termsBox.scrollTop + termsBox.clientHeight >= termsBox.scrollHeight - 12;
    if (leido) termsBox.dataset.leido = "1";
    const ok = termsBox.dataset.leido === "1";
    termsChecks.forEach(c => { c.disabled = !ok; c.closest(".check").classList.toggle("bloq", !ok); });
    $("#terms-aviso").hidden = ok; $("#terms-bajar").hidden = ok;
    termsBox.parentElement.classList.toggle("leido", ok);
  }
  $("#terms-bajar").addEventListener("click", () => termsBox.scrollBy({ top: termsBox.clientHeight * .8, behavior: "smooth" }));
  termsBox.addEventListener("scroll", revisarTerminos);

  /* pasos */
  function renderSteps() {
    $("#steps").innerHTML = STEPS.map(([t, s], i) => `<div class="step ${i === cur ? "active" : i <= maxReached ? "ok" : ""}" data-i="${i}"><span class="n">${i < cur ? "✓" : i + 1}</span><span><b>${t}</b><small>${i === cur ? "En curso" : i < cur ? "Listo" : s}</small></span></div>`).join("");
    $$("#steps .step.ok").forEach(el => el.addEventListener("click", () => go(+el.dataset.i)));
    $("#bar").style.width = ((cur + 1) / STEPS.length * 100) + "%";
    $("#step-count").textContent = `Paso ${cur + 1} de ${STEPS.length}`;
    $("#prev").disabled = cur === 0;
    const last = cur === STEPS.length - 1;
    $("#next").textContent = last ? (cards().length > 1 ? `Enviar ${cards().length} inscripciones` : "Enviar inscripción") : "Siguiente";
    $("#next").className = "btn " + (last ? "btn-red" : "btn-blue");
  }
  function go(i, scroll = true) {
    sets.forEach((f, k) => f.hidden = k !== i); cur = i; maxReached = Math.max(maxReached, i);
    if (i === 1) {
      const x = acudientePrevio || {}, pon = (n, v) => { if (v && !form.elements[n].value) form.elements[n].value = v; };
      pon("acudiente", x.acudiente); pon("whatsapp", x.whatsapp || cards().map(c => valOf(c, "telver")).find(Boolean)); pon("correo", /@/.test(x.correo || "") ? x.correo : "");
      if (cards().some(esAntiguo)) form.elements.fuente.value = "Ya estaba en el club";
    }
    if (i === 3) setTimeout(revisarTerminos, 50);
    $("#error").textContent = ""; if (i === 2) fillPago(); if (i === STEPS.length - 1) buildSummary(); renderSteps();
    if (scroll) $("#form").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function validate(i) {
    const fs = sets[i]; let msg = "";
    $$(".invalid", fs).forEach(e => e.classList.remove("invalid"));
    if (i === 0) {
      const sv = cards().findIndex(c => requiereVerificar(c) && c.dataset.ver !== "ok");
      if (sv >= 0) { $("#error").textContent = `Alumno ${sv + 1}: toca "Buscar alumno" para confirmar el nivel que le corresponde, o elige "Llenar los datos a mano".`; return false; }
    }
    for (const el of $$("input,select", fs)) {
      if (el.closest("[hidden]")) continue;
      if (el.type === "radio") { if (el.required && !form.querySelector(`input[name="${el.name}"]:checked`)) msg = msg || "Responde todas las preguntas obligatorias (marcadas con *)."; continue; }
      if (el.type === "file") { if (el.required && !files[el.name]) { el.classList.add("invalid"); msg = msg || "Falta adjuntar un archivo."; } continue; }
      if (!el.checkValidity()) { el.classList.add("invalid"); msg = msg || (el.type === "checkbox" ? "Debes aceptar las casillas obligatorias." : "Revisa los campos marcados en rojo."); }
    }
    if (i === 1 && !msg && form.whatsapp.value.replace(/\D/g, "").length < 10) { form.whatsapp.classList.add("invalid"); msg = "El WhatsApp debe tener al menos 10 dígitos."; }
    if (i === 0 && !msg) {
      for (const c of cards()) { const e = edadDe(valOf(c, "nacimiento")); if (e == null || e < 2 || e > 100) { fieldOf(c, "nacimiento").classList.add("invalid"); msg = "Revisa la fecha de nacimiento."; break; } }
      const docs = cards().map(c => valOf(c, "documento"));
      if (!msg && new Set(docs).size !== docs.length) msg = "Hay dos alumnos con el mismo número de documento.";
      if (!msg) for (const c of cards()) if (restantes(sedeKey(), valOf(c, "nivel"), valOf(c, "horario"), c) <= 0) { fieldOf(c, "horario").classList.add("invalid"); msg = `No hay cupo en ${valOf(c, "nivel")} — ${valOf(c, "horario")} para todos los alumnos. Elige otro horario.`; break; }
    }
    $("#error").textContent = msg; return !msg;
  }

  /* datos */
  const CONTACTO = ["acudiente", "whatsapp", "correo", "fuente"];
  const CAMPOS = ["tipo", "telver", "nombres", "apellidos", "tipoDoc", "documento", "nacimiento", "genero", "barrio", "parentesco", "nivel", "horario", "eps", "salud", "grupo", "comuna"];
  const TIPO_TXT = { nuevo: "Nuevo en el club", volvio: "Estuvo en años anteriores", este_anio: "Ya entrenó este año" };
  function contacto() {
    const d = { sede: sedeKey() };
    CONTACTO.forEach(k => d[k] = form.elements[k].value.trim());
    ["terminos", "datos"].forEach(k => d[k] = form.elements[k].checked ? form.elements[k].value : "No");
    return d;
  }
  const alumnoData = c => Object.fromEntries(CAMPOS.map(f => [f, valOf(c, f)]));
  function buildSummary() {
    const d = contacto(), s = C.sedes[d.sede];
    let h = `<dl class="summary"><dt>Sede</dt><dd>${esc(s?.nombre)}</dd></dl>`;
    h += cards().map((c, i) => {
      const a = alumnoData(c), e = edadDe(a.nacimiento), p = docsPedidos(c);
      const docs = [p.doc ? (files[`a${c.dataset.id}_f_doc`] ? "✓ documento" : "✗ falta documento") : "documento ya registrado",
        p.eps ? (files[`a${c.dataset.id}_f_eps`] ? "✓ certificado EPS" : "✗ falta certificado EPS") : "EPS vigente registrada"].join(" · ");
      return `<div class="sum-alumno"><h4>Alumno ${i + 1}: ${esc(a.nombres)} ${esc(a.apellidos)}</h4><p>${esc(a.tipoDoc)} ${esc(a.documento)} · ${e} años · ${esc(a.genero)} · Barrio ${esc(a.barrio)} · ${TIPO_TXT[a.tipo] || ""}<br><strong>${esc(a.nivel)}</strong> — ${esc(a.horario)}<br>EPS: ${esc(a.eps)}${a.salud ? " · " + esc(a.salud) : ""}${a.grupo ? "<br>Grupo poblacional: " + esc(a.grupo) : ""}${a.comuna ? " · " + esc(a.comuna) : ""}<br><small class="hint">${docs}</small></p></div>`;
    }).join("");
    h += `<dl class="summary"><dt>Acudiente</dt><dd>${esc(d.acudiente)}</dd><dt>WhatsApp</dt><dd>${esc(d.whatsapp)}</dd><dt>Correo</dt><dd>${esc(d.correo)}</dd></dl>`;
    const ms = montos(), tIns = ms.reduce((a, m) => a + m.ins, 0), tSep = ms.reduce((a, m) => a + m.separar, 0), tNiv = ms.reduce((a, m) => a + m.niv, 0);
    h += `<p class="sum-total">Pago ahora: ${pagoOpc === "todo" ? "todo, " + money(tIns + tNiv) : pagoOpc === "ins" ? money(tSep) + " para separar el cupo (el resto, " + money(tIns + tNiv - tSep) + ", a más tardar el primer día)" : pagoOpc === "dia" ? "nada; el nivel (" + money(tNiv) + ") el primer día de clase" : "—"}</p>`;
    if (pagoOpc !== "dia") h += `<p class="sum-total">Comprobante de pago: ${files.f_pago ? "✓ " + esc(files.f_pago.name) : "✗ falta"}</p>`;
    $("#summary").innerHTML = h;
  }

  /* borrador */
  function saveDraft() { try { localStorage.setItem(DRAFT, JSON.stringify({ c: contacto(), a: cards().map(alumnoData) })); } catch (e) {} }
  function loadDraft() {
    let d; try { d = JSON.parse(localStorage.getItem(DRAFT) || "null"); } catch (e) {}
    if (!d) { addAlumno(); return; }
    const r = d.c.sede && form.querySelector(`input[name="sede"][value="${d.c.sede}"]`); if (r) r.checked = true;
    CONTACTO.forEach(k => { if (d.c[k]) form.elements[k].value = d.c[k]; });
    (d.a && d.a.length ? d.a : [null]).forEach(a => addAlumno(a));
  }
  // Acudiente = el mismo alumno (adulto que se inscribe a sí mismo)
  $("#mismo").addEventListener("change", e => {
    const c = cards().find(x => (edadDe(valOf(x, "nacimiento")) ?? 0) >= 18) || cards()[0];
    if (e.target.checked && c) {
      form.acudiente.value = (valOf(c, "nombres") + " " + valOf(c, "apellidos")).trim();
      const p = fieldOf(c, "parentesco"); if (p) p.value = "Es el mismo acudiente (adulto)";
    } else if (!e.target.checked) form.acudiente.value = "";
    saveDraft();
  });
  form.addEventListener("input", saveDraft); form.addEventListener("change", saveDraft);
  function reset() { pagoOpc = ""; delete termsBox.dataset.leido; form.reset(); Object.keys(files).forEach(k => delete files[k]); box.innerHTML = ""; enviados = new Set(); addAlumno(); fillPago(); maxReached = 0; }
  $("#clear").addEventListener("click", () => { try { localStorage.removeItem(DRAFT); } catch (e) {} reset(); go(0); });
  $("#prev").addEventListener("click", () => cur > 0 && go(cur - 1));
  $("#next").addEventListener("click", async () => {
    if (cur < STEPS.length - 1) { if (validate(cur)) go(cur + 1); return; }
    for (let i = 0; i < STEPS.length - 1; i++) if (!validate(i)) { go(i); validate(i); return; }
    await send();
  });

  /* envío: una fila por alumno */
  async function send() {
    const btn = $("#next"), d = contacto(), k = d.sede, sede = C.sedes[k], url = urlDe(k), cs = cards();
    btn.disabled = true; $("#error").textContent = "";
    try {
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i], a = alumnoData(c), p = docsPedidos(c);
        if (enviados.has(a.documento)) continue;
        btn.textContent = cs.length > 1 ? `Enviando ${i + 1} de ${cs.length}… no cierres la página` : "Enviando… no cierres la página";
        const archivos = {}; if (pagoOpc !== "dia" && files.f_pago) archivos.f_pago = files.f_pago;
        const mi = montos().find(m => m.c === c);
        if (p.doc) archivos.f_doc = files[`a${c.dataset.id}_f_doc`];
        if (p.eps) archivos.f_eps = files[`a${c.dataset.id}_f_eps`];
        const payload = { ...d, ...a, sedeNombre: sede.nombre, edad: edadDe(a.nacimiento), files: archivos, pagoInicial: mi ? textoPagoDe(mi) : "", pagoOpc };
        if (url) {
          const j = await (await fetch(url, { method: "POST", body: JSON.stringify(payload) })).json();
          if (j.lleno) { await cargarConfig(k); throw Object.assign(new Error("lleno"), { aviso: `${a.nombres}: el horario ${a.nivel} — ${a.horario} se llenó mientras completabas el formulario. Vuelve al paso 1 y elige otro horario.` }); }
          if (!j.ok) throw Object.assign(new Error(j.error), { aviso: j.error });
        } else { await new Promise(r => setTimeout(r, 400)); console.warn("Modo prueba: falta appsScriptUrl en config.js"); }
        enviados.add(a.documento);
        conteos[k] = conteos[k] || {}; conteos[k][clave(a.nivel, a.horario)] = (conteos[k][clave(a.nivel, a.horario)] || 0) + 1;
      }
      try { localStorage.removeItem(DRAFT); } catch (e) {}
      let correoOk = false;
      if (url) try { const r = await (await fetch(url, { method: "POST", body: JSON.stringify({ accion: "resumen", correo: d.correo, documentos: cs.map(c => valOf(c, "documento")) }) })).json(); correoOk = !!r.ok; } catch (e) {}
      renderSedes();
      const lista = cs.map(c => { const a = alumnoData(c); return `${a.nombres.split(" ")[0]} (${a.nivel}, ${a.horario})`; });
      $("#done-txt").textContent = `Quedaron inscritos en la ${sede.nombre}: ${lista.join("; ")}.` + (url ? (correoOk ? ` Te enviamos el resumen a ${d.correo} (si no lo ves en la bandeja de entrada, revisa las carpetas de spam o promociones).` : "") + " Revisaremos tu comprobante de pago y documentación; si hay algún problema con tu inscripción, te escribiremos por WhatsApp." : " (Modo prueba: no se guardó.)");
      const grupo = CFG[k] && CFG[k].grupo;
      $("#done-grupo").href = grupo || wa(sede.whatsapp, MSG);
      $("#done-grupo").textContent = grupo ? "Únete al grupo de WhatsApp" : "Escríbenos por WhatsApp";
      sets.forEach(f => f.hidden = true); $("#actions").hidden = true; $("#done").hidden = false;
      $("#bar").style.width = "100%"; $("#step-count").textContent = "Completado";
      $$("#steps .step").forEach(s => { s.className = "step ok"; s.querySelector(".n").textContent = "✓"; const sm = s.querySelector("small"); if (sm) sm.textContent = "Listo"; });
    } catch (e) {
      console.error(e);
      $("#error").textContent = (enviados.size ? `Se guardaron ${enviados.size} de ${cs.length} alumnos. ` : "") +
        (e.aviso || "No se pudo terminar el envío. Revisa tu conexión y toca de nuevo Enviar (no se duplicarán los que ya se guardaron), o escríbenos por WhatsApp.");
      renderSteps();
    } finally { btn.disabled = false; }
  }
  $("#again").addEventListener("click", () => { reset(); $("#done").hidden = true; $("#actions").hidden = false; go(0); });

  /* =================== panel de administrador =================== */
  const A = { token: "", sede: "", datos: null, tab: "horarios" };
  const adm = $("#admin"), admBody = $("#admin-body");
  function abrevJS(nivel, dia, hora) {
    const base = { "Pulpitos": "Pu", "Pingüinos": "Pi", "Ranas": "Ra", "Tiburones": "Ti", "Semillero niños": "SN", "Semillero adultos": "SA", "Hidroaeróbicos": "Hi" }[nivel]
      || ((/^Nivel (\d+)/.exec(nivel) || [])[1] ? "N" + /^Nivel (\d+)/.exec(nivel)[1] : (/^Adultos (\d+)/.exec(nivel) || [])[1] != null ? "A" + /^Adultos (\d+)/.exec(nivel)[1] : String(nivel).slice(0, 2));
    const h = String(hora).match(/\d+/);
    return base + letrasDias(dia) + (h ? Number(h[0]) : "");
  }
  // Días: se pueden escoger varios (ej. Martes y Jueves). Letras: L M X J V S D
  const DIAS7 = [["Lunes", "L", "lunes"], ["Martes", "M", "martes"], ["Miércoles", "X", "miercoles"], ["Jueves", "J", "jueves"], ["Viernes", "V", "viernes"], ["Sábados", "S", "sabado"], ["Domingos", "D", "domingo"]];
  const normTxt = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const diasDe = t => DIAS7.filter(d => normTxt(t).includes(d[2])).map(d => d[0]);
  const unirDias = ds => ds.length <= 1 ? (ds[0] || "") : ds.slice(0, -1).join(", ") + " y " + ds[ds.length - 1];
  function letrasDias(dia) { const r = DIAS7.filter(d => normTxt(dia).includes(d[2])).map(d => d[1]).join(""); return r || normTxt(dia).charAt(0).toUpperCase(); }
  async function admPost(body) {
    const j = await (await fetch(urlDe(A.sede), { method: "POST", body: JSON.stringify(body) })).json();
    if (!j.ok) { if (/sesi[oó]n/i.test(j.error || "")) { A.token = ""; admLogin(j.error); } throw new Error(j.error); }
    return j;
  }
  const OJO = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const OJO_NO = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19C5 19 1 12 1 12a18.5 18.5 0 0 1 5.1-5.9M9.9 5.2A9.6 9.6 0 0 1 12 5c7 0 11 7 11 7a18.6 18.6 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2"/><path d="M1 1l22 22"/></svg>';
  function admLogin(err) {
    const sedes = sedeKeys.filter(urlDe);
    admBody.innerHTML = `<form class="adm-login" id="adm-login">
      <p class="hint">Entra con el usuario y la contraseña de la pestaña <b>Usuarios</b> del Libro Permanente (rol Administrador).</p>
      <div class="field"><label>Sede</label><select name="sede">${sedes.map(k => `<option value="${k}">${esc(C.sedes[k].nombre)}</option>`).join("")}</select></div>
      <div class="field"><label>Usuario</label><div id="adm-usr"><select name="usuario" required><option value="">Un momento, cargando usuarios…</option></select></div></div>
      <div class="field"><label>Contraseña</label><div class="pass-wrap"><input name="clave" type="password" required autocomplete="current-password"><button type="button" class="pass-eye" aria-label="Mostrar contraseña" title="Mostrar contraseña">${OJO}</button></div></div>
      <p class="error">${esc(err || (sedes.length ? "" : "Primero configura appsScriptUrl en config.js."))}</p>
      <button class="btn btn-blue" type="submit">Entrar</button></form>`;
    const fl = $("#adm-login");
    async function cargarUsuarios() {
      const k = fl.sede.value, box = $("#adm-usr");
      box.innerHTML = `<select name="usuario" required><option value="">Un momento, cargando usuarios…</option></select>`;
      try {
        const j = await (await fetch(urlDe(k) + "?accion=usuarios")).json();
        if (fl.sede.value !== k) return;
        if (!j.ok || !j.usuarios || !j.usuarios.length) throw 0;
        box.innerHTML = `<select name="usuario" required><option value="">Selecciona tu usuario…</option>${j.usuarios.map(u => `<option>${esc(u)}</option>`).join("")}</select>`;
      } catch (e) { if (fl.sede.value === k) box.innerHTML = `<input name="usuario" required autocomplete="username" placeholder="Escribe tu usuario">`; }
    }
    fl.sede.addEventListener("change", cargarUsuarios); cargarUsuarios();
    fl.querySelector(".pass-eye").addEventListener("click", ev => {
      const inp = fl.clave, ver = inp.type === "password";
      inp.type = ver ? "text" : "password";
      ev.currentTarget.innerHTML = ver ? OJO_NO : OJO;
      ev.currentTarget.setAttribute("aria-label", ver ? "Ocultar contraseña" : "Mostrar contraseña");
    });
    $("#adm-login").addEventListener("submit", async ev => {
      ev.preventDefault();
      const f = ev.target, b = f.querySelector('button[type="submit"]'); b.disabled = true; b.textContent = "Entrando, un momento…";
      A.sede = f.sede.value;
      try {
        const j = await admPost({ accion: "login", usuario: f.usuario.value, clave: f.clave.value });
        A.token = j.token; A.datos = j; A.usuario = f.usuario.value; admPanel();
      } catch (e) { f.querySelector(".error").textContent = /fetch|network/i.test(e.message) ? "No se pudo conectar con el sistema de la sede (Failed to fetch). Revisa la implementación del Apps Script." : e.message; b.disabled = false; b.textContent = "Entrar"; }
    });
  }
  function admPanel(msg) {
    const d = A.datos, tabs = [["horarios", "Horarios y cupos"], ["costos", "Costos"], ["general", "Pagos y datos generales"], ["calendario", "Calendario"], ["ciclos", "Ciclos"]];
    admBody.innerHTML = `<div class="adm-head"><div><b>${esc(C.sedes[A.sede].nombre)}</b> · ${esc(A.usuario)} · periodo ${esc(d.periodo)}<br><small class="hint">Versión del sistema: ${esc(d.version || "anterior (falta implementar el Code.gs nuevo)")}</small></div>
      <div class="adm-links"><a href="${esc(d.urlLibro)}" target="_blank" rel="noopener">Abrir Libro Permanente</a><a href="${esc(d.urlInscripciones)}" target="_blank" rel="noopener">Ver inscripciones</a><button type="button" class="link" id="adm-salir">Salir</button></div></div>
      <div class="adm-tabs">${tabs.map(([k, t]) => `<button type="button" data-t="${k}" class="${A.tab === k ? "on" : ""}">${t}</button>`).join("")}</div>
      <div id="adm-tab"></div><p class="adm-msg" id="adm-msg">${esc(msg || "")}</p>
      <div class="adm-actions"><button type="button" class="btn btn-red" id="adm-guardar">Guardar cambios</button></div>`;
    $$(".adm-tabs button").forEach(b => b.addEventListener("click", () => { A.tab = b.dataset.t; A.cal = null; admPanel(); }));
    $("#adm-salir").addEventListener("click", () => { A.token = ""; admLogin(); });
    $("#adm-guardar").addEventListener("click", admGuardar);
    $("#adm-guardar").hidden = A.tab === "ciclos";
    ({ horarios: admHorarios, costos: admCostos, general: admGeneral, calendario: admCalendario, ciclos: admCiclos })[A.tab]();
  }
  function admHorarios() {
    const filas = A.datos.horarios.slice(1).filter(r => r.some(x => String(x).trim()));
    const opt = (lista, v) => lista.map(x => `<option${x === v ? " selected" : ""}>${esc(x)}</option>`).join("");
    const fila = r => {
      const nivel = NIVELES.find(n => n === r[0]) || (/semillero/i.test(r[0] || "") ? (/adult/i.test(r[0]) ? "Semillero adultos" : "Semillero niños") : "") || r[0] || "Pulpitos", dia = r[1] || "Sábados", hora = r[2] || "1:00 p. m.";
      const insc = (A.datos.conteo || {})[clave(nivel, dia + " " + hora)] || 0;
      const sel = diasDe(dia);
      const picker = `<div class="dias" data-c="1" data-v="${esc(dia)}">${DIAS7.map(d => `<button type="button" class="${sel.includes(d[0]) ? "on" : ""}" data-d="${d[0]}" title="${d[0]}">${d[1]}</button>`).join("")}<small>${esc(dia)}</small></div>`;
      return `<tr><td class="drag" title="Arrastra para mover">⠿</td><td><select data-c="0">${opt(NIVELES, nivel)}</select></td><td>${picker}</td>
        <td><input data-c="2" value="${esc(hora)}" placeholder="1:00 p. m."></td><td><input data-c="3" value="${esc(r[3] || "")}" placeholder="${esc(abrevJS(nivel, dia, hora))}" size="6"></td>
        <td><input data-c="4" type="number" min="0" value="${esc(r[4] || "")}" style="width:70px"></td><td class="c"><input data-c="5" type="checkbox"${/^no/i.test(r[5] || "") ? "" : " checked"}></td>
        <td class="c">${insc}</td><td><button type="button" class="fila-menu" title="Más opciones" aria-label="Más opciones">⋮</button></td></tr>`;
    };
    $("#adm-tab").innerHTML = `<p class="hint">Arrastra una fila por <b>⠿</b> para cambiarla de lugar. Clic derecho (o <b>⋮</b>) para duplicar, mover o eliminar. Día: toca una o varias letras (L M X J V S D), por ejemplo <b>M</b> y <b>J</b> para martes y jueves. Hora con el formato <b>1:00 p. m.</b> La abreviación se calcula sola si la dejas vacía. Cupo 0 = sin límite. Desmarca "Activo" para ocultar un horario sin borrarlo.</p>
      <div class="adm-scroll"><table class="adm-t"><thead><tr><th></th><th>Nivel</th><th>Día</th><th>Hora</th><th>Sigla</th><th>Cupo</th><th>Activo</th><th>Inscritos</th><th></th></tr></thead>
      <tbody>${filas.map(fila).join("")}</tbody></table></div><button type="button" class="btn btn-ghost btn-sm" id="adm-add">+ Agregar horario</button>`;
    const tb = $("#adm-tab tbody");
    const sigla = tr => { const g = c => { const el = tr.querySelector(`[data-c="${c}"]`); return el.dataset.v != null ? el.dataset.v : el.value; }; tr.querySelector('[data-c="3"]').placeholder = abrevJS(g(0), g(1), g(2)); };
    tb.addEventListener("click", e => {
      if (e.target.classList.contains("quita")) { e.target.closest("tr").remove(); return; }
      const b = e.target.closest(".dias button"); if (!b) return;
      b.classList.toggle("on");
      const box = b.parentElement, v = unirDias($$("button.on", box).map(x => x.dataset.d));
      box.dataset.v = v; box.querySelector("small").textContent = v || "Escoge el día";
      sigla(b.closest("tr"));
    });
    tb.addEventListener("input", e => sigla(e.target.closest("tr")));
    $("#adm-add").addEventListener("click", () => { tb.insertAdjacentHTML("beforeend", fila(["Pulpitos", "Sábados", "1:00 p. m.", "", 8, "Sí"])); tb.lastElementChild.scrollIntoView({ block: "nearest" }); });
    const valores = tr => $$("[data-c]", tr).map(el => el.dataset.v != null ? el.dataset.v : el.type === "checkbox" ? (el.checked ? "Sí" : "No") : el.value);
    const resaltar = tr => { tr.classList.add("flash"); setTimeout(() => tr.classList.remove("flash"), 900); };
    // arrastrar filas
    let arrastrada = null;
    tb.addEventListener("mousedown", e => { const h = e.target.closest(".drag"); if (h) h.parentElement.draggable = true; });
    tb.addEventListener("dragstart", e => { arrastrada = e.target.closest("tr"); arrastrada.classList.add("moviendo"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", ""); } catch (x) {} });
    tb.addEventListener("dragover", e => {
      if (!arrastrada) return; e.preventDefault();
      const tr = e.target.closest("tr"); if (!tr || tr === arrastrada) return;
      const r = tr.getBoundingClientRect(); tb.insertBefore(arrastrada, e.clientY > r.top + r.height / 2 ? tr.nextSibling : tr);
    });
    tb.addEventListener("dragend", () => { if (arrastrada) { arrastrada.classList.remove("moviendo"); arrastrada.draggable = false; resaltar(arrastrada); } arrastrada = null; });
    // menú: clic derecho o ⋮
    const menu = document.createElement("div"); menu.className = "ctx-menu"; menu.hidden = true;
    menu.innerHTML = `<button data-a="dup">⧉ Duplicar</button><button data-a="arriba">↑ Mover arriba</button><button data-a="abajo">↓ Mover abajo</button><button data-a="borrar" class="rojo">🗑 Eliminar</button>`;
    $("#adm-tab").appendChild(menu);
    let filaMenu = null;
    const abrirMenu = (tr, x, y) => {
      filaMenu = tr; menu.hidden = false;
      const caja = $("#adm-tab").getBoundingClientRect();
      menu.style.left = Math.min(x - caja.left, caja.width - 190) + "px"; menu.style.top = (y - caja.top) + "px";
    };
    tb.addEventListener("contextmenu", e => { const tr = e.target.closest("tr"); if (!tr) return; e.preventDefault(); abrirMenu(tr, e.clientX, e.clientY); });
    tb.addEventListener("click", e => { const b = e.target.closest(".fila-menu"); if (!b) return; e.stopPropagation(); const r = b.getBoundingClientRect(); abrirMenu(b.closest("tr"), r.left - 150, r.bottom); });
    menu.addEventListener("click", e => {
      const a = e.target.closest("button")?.dataset.a, tr = filaMenu; menu.hidden = true; if (!a || !tr) return;
      if (a === "dup") { tr.insertAdjacentHTML("afterend", fila(valores(tr))); const n = tr.nextElementSibling; sigla(n); resaltar(n); }
      if (a === "arriba" && tr.previousElementSibling) { tb.insertBefore(tr, tr.previousElementSibling); resaltar(tr); }
      if (a === "abajo" && tr.nextElementSibling) { tb.insertBefore(tr.nextElementSibling, tr); resaltar(tr); }
      if (a === "borrar") tr.remove();
    });
    if (A.cerrarMenu) { document.removeEventListener("click", A.cerrarMenu); document.removeEventListener("keydown", A.cerrarMenu); }
    A.cerrarMenu = e => { if (e.type === "click" ? !menu.contains(e.target) : e.key === "Escape") menu.hidden = true; };
    document.addEventListener("click", A.cerrarMenu); document.addEventListener("keydown", A.cerrarMenu);
  }
  function admCostos() {
    const filas = A.datos.costos.slice(1).filter(r => r.some(x => String(x).trim()));
    const fila = r => `<tr><td><input data-c="0" value="${esc(r[0] || "")}" list="adm-programas"></td><td><input data-c="1" type="number" min="0" value="${esc(String(r[1] || "").replace(/[^\d]/g, ""))}"></td>
      <td><input data-c="2" type="number" min="0" value="${esc(String(r[2] || "").replace(/[^\d]/g, ""))}"></td><td><input data-c="3" value="${esc(r[3] || "")}"></td><td><button type="button" class="link quita">Quitar</button></td></tr>`;
    $("#adm-tab").innerHTML = `<p class="hint">"General" aplica a todos los niveles. Agrega una fila con el nombre de un nivel (por ejemplo Hidroaeróbicos) para darle un costo distinto. Valores sin puntos ni $.</p>
      <datalist id="adm-programas"><option>General</option>${NIVELES.map(n => `<option>${n}</option>`).join("")}</datalist>
      <div class="adm-scroll"><table class="adm-t"><thead><tr><th>Programa</th><th>Inscripción</th><th>Valor del nivel</th><th>Nota</th><th></th></tr></thead><tbody>${filas.map(fila).join("")}</tbody></table></div>
      <button type="button" class="btn btn-ghost btn-sm" id="adm-add">+ Agregar costo</button>`;
    const tb = $("#adm-tab tbody");
    tb.addEventListener("click", e => { if (e.target.classList.contains("quita")) e.target.closest("tr").remove(); });
    $("#adm-add").addEventListener("click", () => tb.insertAdjacentHTML("beforeend", fila(["", 0, 0, ""])));
  }
  function admGeneral() {
    const filas = A.datos.general.slice(1).filter(r => String(r[0]).trim());
    $("#adm-tab").innerHTML = `<p class="hint">Para el QR puedes pegar el link de una imagen de Google Drive (compartida como "Cualquier persona con el enlace").</p>
      <div class="adm-gen">${filas.map(r => {
        const k = String(r[0]), n = k.toLowerCase(), v = r[1] == null ? "" : String(r[1]);
        const campo = /implementos/.test(n) ? `<textarea data-v rows="5">${esc(v)}</textarea>`
          : /pedir documento/.test(n) ? `<select data-v><option${/^s/i.test(v) ? " selected" : ""}>Sí</option><option${/^n/i.test(v) ? " selected" : ""}>No</option></select>`
          : `<input data-v value="${esc(v)}">`;
        return `<label class="field" data-k="${esc(k)}"><span>${esc(k)}</span>${campo}</label>`;
      }).join("")}</div>`;
  }
  const COLORES = ["#3ba7db", "#d62839", "#1fa855", "#f2a900", "#8e44ad", "#e67e22", "#13307a", "#16a085"];
  function admCalendario() {
    if (!A.cal) {
      const filas = (A.datos.calendario || []).slice(1).filter(r => String(r[0] || "").trim());
      A.cal = filas.map((r, i) => ({ ciclo: String(r[0]).trim(), color: /^#[0-9a-f]{6}$/i.test(String(r[1]).trim()) ? String(r[1]).trim() : COLORES[i % COLORES.length],
        fechas: String(r[2] || "").split(/[,;\s]+/).map(f => { let m = f.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/); if (m) return iso(+m[1], m[2] - 1, +m[3]); m = f.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? iso(+m[3], m[2] - 1, +m[1]) : ""; }).filter(Boolean), nota: String(r[3] || ""), clases: Number(String(r[4] || "").replace(/\D/g, "")) || 8 }));
      A.calSel = 0; A.calY = anioInicial(A.cal);
      if (!A.cal.length) A.cal.push({ ciclo: (A.datos.periodo || new Date().getFullYear() + "-1"), color: COLORES[0], fechas: [], nota: "", clases: 8 });
    }
    const filas = A.cal.map((c, i) => `<tr class="${i === A.calSel ? "sel" : ""}" data-i="${i}"><td class="c"><input type="radio" name="calsel"${i === A.calSel ? " checked" : ""}></td>
      <td><input data-f="ciclo" value="${esc(c.ciclo)}"></td><td><input data-f="color" type="color" value="${esc(c.color)}"></td>
      <td class="c dias-n">${resumenDias(c.fechas) || "—"}</td><td><input data-f="clases" type="number" min="1" value="${esc(c.clases || 8)}" style="width:64px"></td><td><input data-f="nota" value="${esc(c.nota)}" placeholder="Opcional"></td><td><button type="button" class="link quita">Quitar</button></td></tr>`).join("");
    $("#adm-tab").innerHTML = `<p class="hint">1) Escoge el ciclo con el círculo. 2) Toca en el calendario cada día de clase de ese ciclo (tócalo otra vez para quitarlo). Para las clases entre semana crea ciclos aparte (ej. "2027-1 Semana A" y "2027-1 Semana B"). En la página, "Ver fechas" tiene dos pestañas: "Clases de fin de semana" y "Clases entre semana", y cada una muestra solo sus ciclos y sus días. En "Clases" va cuántas clases tiene cada grupo (normalmente 8). Los ciclos y sus colores salen en la página con el botón "Ver fechas" de esta sede. 3) Guarda los cambios.</p>
      <div class="adm-scroll"><table class="adm-t"><thead><tr><th></th><th>Ciclo</th><th>Color</th><th>Días marcados</th><th>Clases</th><th>Nota</th><th></th></tr></thead><tbody>${filas}</tbody></table></div>
      <button type="button" class="btn btn-ghost btn-sm" id="adm-add">+ Agregar ciclo</button>
      <div class="cal-nav"><button type="button" class="btn btn-ghost btn-sm" data-y="-1">‹ ${A.calY - 1}</button><b>${A.calY}</b><button type="button" class="btn btn-ghost btn-sm" data-y="1">${A.calY + 1} ›</button></div>
      <div id="adm-cal">${calHTML(A.cal, A.calY, { click: true })}</div>`;
    const tb = $("#adm-tab tbody");
    tb.addEventListener("input", e => { const tr = e.target.closest("tr"), c = A.cal[+tr.dataset.i]; c[e.target.dataset.f] = e.target.value; if (e.target.dataset.f === "color") $("#adm-cal").innerHTML = calHTML(A.cal, A.calY, { click: true }); });
    tb.addEventListener("click", e => {
      const tr = e.target.closest("tr"); if (!tr) return; const i = +tr.dataset.i;
      if (e.target.classList.contains("quita")) { if (A.cal[i].fechas.length && !confirm(`¿Quitar el ciclo ${A.cal[i].ciclo} y sus ${A.cal[i].fechas.length} fechas?`)) return; A.cal.splice(i, 1); A.calSel = 0; admCalendario(); return; }
      if (e.target.type === "radio" || e.target.tagName === "TD") { A.calSel = i; $$("tr", tb).forEach(x => x.classList.toggle("sel", +x.dataset.i === i)); tr.querySelector('input[type="radio"]').checked = true; }
    });
    $("#adm-add").addEventListener("click", () => {
      const sig = siguienteCiclo(A.cal.map(c => ({ ciclo: c.ciclo })));
      A.cal.push({ ciclo: sig, color: COLORES[A.cal.length % COLORES.length], fechas: [], nota: "", clases: 8 }); A.calSel = A.cal.length - 1; admCalendario();
    });
    $$("#adm-tab .cal-nav button").forEach(b => b.addEventListener("click", () => { A.calY += Number(b.dataset.y); admCalendario(); }));
    $("#adm-cal").addEventListener("click", e => {
      const d = e.target.closest(".cal-d"); if (!d || !A.cal[A.calSel]) return;
      const f = d.dataset.f, actual = A.cal[A.calSel];
      const yaEra = actual.fechas.includes(f);
      A.cal.forEach(c => { c.fechas = c.fechas.filter(x => x !== f); });
      if (!yaEra) actual.fechas.push(f);
      $("#adm-cal").innerHTML = calHTML(A.cal, A.calY, { click: true });
      tb.querySelectorAll("tr").forEach(tr => { tr.children[3].textContent = resumenDias(A.cal[+tr.dataset.i].fechas) || "—"; });
    });
  }
  function siguienteCiclo(lista) {
    const ult = [...lista].reverse().find(c => /^(\d{4})-(\d+)$/.test(c.ciclo));
    if (!ult) return new Date().getFullYear() + "-1";
    const [, y, n] = ult.ciclo.match(/^(\d{4})-(\d+)$/);
    return `${y}-${Number(n) + 1}`;
  }
  function admCiclos() {
    const lista = A.datos.ciclos || [];
    const iAct = lista.map(c => c.activo).lastIndexOf(true);
    const accion = (c, i) => c.activo ? "" : i > iAct
      ? `<button type="button" class="btn btn-ghost btn-sm activar" data-id="${esc(c.id)}" data-n="${esc(c.ciclo)}">Activar</button>`
      : '';
    const esp = A.datos.espera || [];
    const espHTML = esp.length ? `<div class="adm-espera"><h3>Lista de espera</h3><p class="hint">Se activa y desactiva aparte: no cambia el ciclo activo. Mientras esté activa, la página muestra el formulario "Lista de espera" para esta sede.</p>
      ${esp.map(e => `<div class="adm-espera-row"><b>${esc(e.ciclo)}</b> <span class="cupo" style="background:${e.activo ? "#1fa855" : "#8a94a8"}">${e.activo ? "Activa" : "Inactiva"}</span>
        <a href="${esc(e.url)}" target="_blank" rel="noopener">Abrir libro</a>
        <button type="button" class="btn btn-ghost btn-sm esp-toggle" data-id="${esc(e.id)}" data-on="${e.activo ? 0 : 1}">${e.activo ? "Desactivar" : "Activar"}</button></div>`).join("")}</div>`
      : `<div class="adm-espera"><h3>Lista de espera</h3><p class="hint">Para tenerla, agrega en CONFIGURACIÓN APP (pestaña de esta sede) una fila con un ciclo que diga "Lista de espera" y el ID de su libro.</p></div>`;
    $("#adm-tab").innerHTML = `<p class="hint">Las inscripciones de la página llegan al ciclo <b>activo</b>. Esta lista es la misma de la pestaña ${esc(C.sedes[A.sede].nombre.replace("Sede ", ""))} de CONFIGURACIÓN APP.</p>
      <div class="adm-scroll"><table class="adm-t"><thead><tr><th>Ciclo</th><th>Libro</th><th>Estado</th><th></th></tr></thead><tbody>
      ${lista.map((c, i) => [c, i]).reverse().map(([c, i]) => `<tr><td><b>${esc(c.ciclo || "—")}</b></td><td><a href="${esc(c.url)}" target="_blank" rel="noopener">Abrir libro</a></td>
        <td>${c.activo ? '<span class="cupo" style="background:#1fa855">Activo</span>' : `<span class="hint">${i > iAct ? "Inactivo" : "Cerrado"}</span>`}</td>
        <td>${accion(c, i)}</td></tr>`).join("")}
      </tbody></table></div>
      <div class="adm-nuevo"><h3>Crear un ciclo nuevo</h3>
        <p class="hint">Se crea un libro nuevo en la misma carpeta del ciclo activo, compartido con quienes editan CONFIGURACIÓN APP y el Libro Permanente, con su pestaña Inscripciones y los horarios copiados del ciclo activo, y se agrega a CONFIGURACIÓN APP.</p>
        <div class="adm-nuevo-row"><label class="field"><span>Nombre del ciclo</span><input id="adm-ciclo" value="${esc(siguienteCiclo(lista))}"></label>
        <label class="check"><input type="checkbox" id="adm-activar"><span>Activarlo ahora (las inscripciones empezarán a llegar a este libro)</span></label>
        <button type="button" class="btn btn-red" id="adm-crear">Crear ciclo</button></div></div>` + espHTML;
    $$("#adm-tab .esp-toggle").forEach(b => b.addEventListener("click", async () => {
      const on = b.dataset.on === "1";
      if (!confirm(on ? "¿Activar la lista de espera? La página mostrará el formulario para anotarse." : "¿Desactivar la lista de espera? El formulario dejará de verse en la página.")) return;
      b.disabled = true; b.textContent = on ? "Activando…" : "Desactivando…";
      try { A.datos = await admPost({ accion: "ciclo", op: "espera", token: A.token, id: b.dataset.id, activo: on }); admPanel(on ? "✓ Lista de espera activa." : "✓ Lista de espera desactivada."); await cargarConfig(A.sede); }
      catch (e) { if (A.token) { $("#adm-msg").textContent = e.message; b.disabled = false; b.textContent = on ? "Activar" : "Desactivar"; } }
    }));
    $$("#adm-tab .activar").forEach(b => b.addEventListener("click", async () => {
      if (!confirm(`¿Activar el ciclo ${b.dataset.n}? Desde ahora las inscripciones llegarán a ese libro.`)) return;
      b.disabled = true; b.textContent = "Activando…";
      try { A.datos = await admPost({ accion: "ciclo", op: "activar", token: A.token, id: b.dataset.id }); admPanel(`✓ Ciclo ${b.dataset.n} activo.`); await cargarConfig(A.sede); }
      catch (e) { if (A.token) { $("#adm-msg").textContent = e.message; b.disabled = false; b.textContent = "Activar"; } }
    }));
    $("#adm-crear").addEventListener("click", async () => {
      const nombre = $("#adm-ciclo").value.trim(), activar = $("#adm-activar").checked, b = $("#adm-crear");
      if (!nombre) { $("#adm-msg").textContent = "Escribe el nombre del ciclo."; return; }
      if (!confirm(`¿Crear el ciclo ${nombre}${activar ? " y activarlo" : ""}?`)) return;
      b.disabled = true; b.textContent = "Creando… (puede tardar unos segundos)";
      try { A.datos = await admPost({ accion: "ciclo", op: "crear", token: A.token, nombre, activar }); admPanel(`✓ Ciclo ${nombre} creado${activar ? " y activo" : ""}. Revisa sus horarios en la pestaña "Horarios y cupos".`); await cargarConfig(A.sede); }
      catch (e) { if (A.token) { $("#adm-msg").textContent = e.message; b.disabled = false; b.textContent = "Crear ciclo"; } }
    });
  }
  async function admGuardar() {
    const b = $("#adm-guardar"), msgEl = $("#adm-msg");
    let filas;
    if (A.tab === "general") filas = $$("#adm-tab [data-k]").map(l => [l.dataset.k, l.querySelector("[data-v]").value]);
    else if (A.tab === "calendario") filas = A.cal.filter(c => c.ciclo.trim()).map(c => [c.ciclo.trim(), c.color, c.fechas.slice().sort().join(", "), c.nota || "", Number(c.clases) || 8]);
    else filas = $$("#adm-tab tbody tr").map(tr => $$("[data-c]", tr).map(el => el.dataset.v != null ? el.dataset.v : el.type === "checkbox" ? (el.checked ? "Sí" : "No") : el.value.trim()));
    if (A.tab === "horarios") {
      const malas = filas.filter(f => !f[2] || !/\d/.test(f[2]));
      if (malas.length) { msgEl.textContent = "Revisa la hora de todos los horarios (ej.: 1:00 p. m.)."; return; }
      if (filas.some(f => !f[1])) { msgEl.textContent = "Cada horario necesita al menos un día."; return; }
      filas = filas.map(f => [f[0], f[1], f[2], f[3], Number(f[4] || 0), f[5]]);
    }
    if (!filas.length && A.tab !== "calendario") { msgEl.textContent = "No hay filas para guardar."; return; }
    b.disabled = true; b.textContent = "Guardando cambios…";
    try {
      A.datos = await admPost({ accion: "guardar", token: A.token, seccion: A.tab, filas });
      admPanel("✓ Cambios guardados. La página ya muestra la información nueva.");
      await cargarConfig(A.sede);
    } catch (e) { if (A.token) { msgEl.textContent = "No se pudo guardar: " + e.message + (A.tab === "calendario" && /incompletos/i.test(e.message) ? " — el Apps Script de esta sede aún no tiene el Code.gs nuevo (pégalo y haz Nueva versión)." : ""); b.disabled = false; b.textContent = "Guardar cambios"; } }
  }
  $("#admin-open").addEventListener("click", () => {
    adm.hidden = false; document.body.style.overflow = "hidden";
    if (A.token && $("#adm-tab")) return;          // sigue tal como lo dejaste (no se pierde lo que estabas editando)
    if (A.token) admPanel(); else admLogin();
  });
  const cerrarAdm = () => { adm.hidden = true; document.body.style.overflow = ""; };
  $("#admin-close").addEventListener("click", cerrarAdm);
  // Un clic afuera del recuadro ya no cierra el panel: solo se cierra con la ✕ (y al reabrirlo sigue igual)
  adm.addEventListener("click", e => { if (e.target === adm) { const b = $("#admin .admin-box"); b.classList.remove("sacudir"); void b.offsetWidth; b.classList.add("sacudir"); } });

  /* =================== arranque =================== */
  sedeKeys.forEach(k => { try { const c = JSON.parse(localStorage.getItem(LS + k) || "null"); if (c) { CFG[k] = c; conteos[k] = c.conteo || {}; } } catch (e) {} });
  renderSedes(); renderCostos(); renderTraer(); renderEspera(); renderHero(); renderConocenos();
  loadDraft(); fillPago(); go(0, false);
  sedeKeys.forEach(cargarConfig);
})();
