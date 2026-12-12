(function () {
  "use strict";
  const C = window.MANTARRAYAS;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const money = n => "$" + Number(n).toLocaleString("es-CO");
  const wa = (num, txt) => "https://wa.me/" + num + (txt ? "?text=" + encodeURIComponent(txt) : "");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- contenido general ---------- */
  $("#year").textContent = new Date().getFullYear();
  $("#valores-nota").textContent = C.nota;
  const MAXB = (C.maxArchivoMB || 10) * 1024 * 1024;
  const sedeKeys = Object.keys(C.sedes);
  const pagoHTML = p => `<strong>${esc(p.banco)}</strong><br>Número: <strong>${esc(p.cuenta)}</strong>` +
    (p.llave ? `<br>Llave: <strong>${esc(p.llave)}</strong>` : "") + `<br>A nombre de ${esc(p.titular)}`;
  const qrHTML = p => p.qr ? `<img class="qr" src="${esc(p.qr)}" alt="Código QR para pagar" onerror="this.remove()">` : "";

  $("#pagos").innerHTML = sedeKeys.map(k => {
    const s = C.sedes[k];
    return `<article class="pago-card"><h3>${esc(s.nombre)}</h3>
      <div class="price-row"><div class="price"><span>Inscripción</span><strong>${money(s.valores.inscripcion)}</strong></div>
      <div class="price"><span>Nivel (8 clases)</span><strong>${money(s.valores.nivel)}</strong></div></div>
      <div class="pago-datos"><p>${pagoHTML(s.pago)}</p>${qrHTML(s.pago)}</div></article>`;
  }).join("");

  $("#sedes-list").innerHTML = sedeKeys.map(k => {
    const s = C.sedes[k], hs = Object.entries(s.horarios);
    const lista = hs.length
      ? `<p class="hint">Toca un nivel para ver sus horarios.</p><div class="levels">${hs.map(([n, h]) =>
          `<details class="lvl"><summary><span>${esc(n)}</span><small>${h.length} horario${h.length > 1 ? "s" : ""}</small></summary><ul>${h.map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>`).join("")}</div>`
      : `<p class="hint">Escríbenos por WhatsApp para conocer los horarios disponibles en esta sede.</p>`;
    return `<article class="sede"><div class="sede-head"><h3>${esc(s.nombre)}</h3><p>${esc(s.lugar)} · ${esc(s.ciudad)}</p></div>
      <div class="sede-body">${lista}<div class="sede-btns">
        <a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="${wa(s.whatsapp, "Hola, quiero información sobre las clases de natación en la " + s.nombre)}">WhatsApp ${esc(s.whatsappTexto)}</a>
        <a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="${esc(s.mapa)}">Ver en el mapa</a></div></div></article>`;
  }).join("");
  $("#contact-btns").innerHTML = sedeKeys.map(k => `<a class="btn" target="_blank" rel="noopener" href="${wa(C.sedes[k].whatsapp, "Hola, quiero información sobre las clases de natación")}">WhatsApp ${esc(C.sedes[k].nombre.replace("Sede ", ""))}</a>`).join("")
    + `<a class="btn" target="_blank" rel="noopener" href="${esc(C.instagram)}">Instagram</a>`;
  $("#wa-float").href = wa(C.sedes[sedeKeys[0]].whatsapp, "Hola, quiero información sobre las clases de natación");

  const menuBtn = $(".menu-btn"), nav = $(".nav");
  menuBtn.addEventListener("click", () => { const o = nav.classList.toggle("open"); menuBtn.setAttribute("aria-expanded", o); });
  $$(".nav a").forEach(a => a.addEventListener("click", () => nav.classList.remove("open")));

  /* ---------- formulario ---------- */
  const NIVELES = ["Pulpitos", "Pingüinos", "Ranas", "Tiburones", ...Array.from({ length: 8 }, (_, i) => "Nivel " + (i + 1)), ...Array.from({ length: 8 }, (_, i) => "Adultos " + (i + 1)), "Hidroaeróbicos"];
  const STEPS = [["Sede y nivel", "Dónde y cuándo"], ["Alumno", "Datos personales"], ["Contacto", "Acudiente"], ["Salud", "EPS y documentos"], ["Pago", "Comprobante"], ["Términos", "Autorizaciones"], ["Resumen", "Revisar y enviar"]];
  const DRAFT = "mantarrayas_borrador_v1";
  const form = $("#form"), sets = $$("fieldset", form);
  let cur = 0, maxReached = 0;

  $("#sede-choices").innerHTML = sedeKeys.map(k => `<label class="choice"><input type="radio" name="sede" value="${k}" required><span>${esc(C.sedes[k].nombre)}<small>${esc(C.sedes[k].ciudad)}</small></span></label>`).join("");

  function fillNiveles() {
    const sede = C.sedes[form.sede.value];
    const prev = form.nivel.value;
    const list = sede && Object.keys(sede.horarios).length ? Object.keys(sede.horarios) : NIVELES;
    form.nivel.innerHTML = `<option value="">Selecciona…</option>` + list.map(n => `<option>${esc(n)}</option>`).join("");
    if (list.includes(prev)) form.nivel.value = prev;
    fillHorarios();
  }
  function fillHorarios() {
    const sede = C.sedes[form.sede.value], prev = form.horario.value;
    const hs = sede && sede.horarios[form.nivel.value];
    if (!form.nivel.value) { form.horario.innerHTML = `<option value="">Primero elige el nivel</option>`; return; }
    const opts = hs && hs.length ? hs : ["Por confirmar (te escribimos por WhatsApp)"];
    form.horario.innerHTML = `<option value="">Selecciona…</option>` + opts.map(h => `<option>${esc(h)}</option>`).join("");
    if (opts.includes(prev)) form.horario.value = prev; else if (opts.length === 1) form.horario.value = opts[0];
  }
  function fillPago() {
    const s = C.sedes[form.sede.value];
    $("#pago-inline").innerHTML = s
      ? `<div class="pago-datos"><div><p style="margin:0 0 8px">Paga la inscripción de <strong>${money(s.valores.inscripcion)}</strong> a la cuenta de la <strong>${esc(s.nombre)}</strong> y sube el comprobante. El nivel (${money(s.valores.nivel)}) se paga a más tardar el primer día de clase.</p><p style="margin:0">${pagoHTML(s.pago)}</p></div>${qrHTML(s.pago)}</div>`
      : `<p style="margin:0">Primero elige la sede en el paso 1.</p>`;
  }
  function toggleDocs() {
    const antiguo = form.querySelector('input[name="nuevo"]:checked')?.value === "No";
    $(".docs-new").hidden = antiguo; $(".docs-old").hidden = !antiguo;
    form.f_doc.required = form.f_eps.required = !antiguo;
  }
  $$('input[name="sede"]').forEach(r => r.addEventListener("change", () => { fillNiveles(); fillPago(); }));
  $$('input[name="nuevo"]').forEach(r => r.addEventListener("change", toggleDocs));
  form.nivel.addEventListener("change", fillHorarios);

  function edad() {
    const v = form.nacimiento.value; if (!v) return null;
    const b = new Date(v + "T00:00:00"), t = new Date();
    let e = t.getFullYear() - b.getFullYear();
    if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) e--;
    return e;
  }
  form.nacimiento.addEventListener("change", () => {
    const e = edad(); $("#edad-txt").textContent = e != null && e >= 0 ? e + " años" : "";
  });

  function renderSteps() {
    $("#steps").innerHTML = STEPS.map(([t, s], i) => `<div class="step ${i === cur ? "active" : i < maxReached || i < cur ? "ok" : ""}" data-i="${i}"><span class="n">${i < cur ? "✓" : i + 1}</span><span><b>${t}</b><small>${i === cur ? "En curso" : i < cur ? "Listo" : s}</small></span></div>`).join("");
    $$("#steps .step.ok").forEach(el => el.addEventListener("click", () => go(+el.dataset.i)));
    $("#bar").style.width = ((cur + 1) / STEPS.length * 100) + "%";
    $("#step-count").textContent = `Paso ${cur + 1} de ${STEPS.length}`;
    $("#prev").disabled = cur === 0;
    $("#next").textContent = cur === STEPS.length - 1 ? "Enviar inscripción" : "Siguiente";
    $("#next").className = "btn " + (cur === STEPS.length - 1 ? "btn-red" : "btn-blue");
  }
  function go(i, scroll = true) {
    sets.forEach((f, k) => f.hidden = k !== i); cur = i; maxReached = Math.max(maxReached, i);
    $("#error").textContent = ""; if (i === STEPS.length - 1) buildSummary(); renderSteps();
    if (scroll) $("#form").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function validate(i) {
    const fs = sets[i]; let msg = "";
    $$(".invalid", fs).forEach(e => e.classList.remove("invalid"));
    for (const el of $$("input,select", fs)) {
      if (el.closest("[hidden]")) continue;
      if (el.type === "radio") { if (el.required && !form.querySelector(`input[name="${el.name}"]:checked`)) { msg = msg || "Selecciona una opción en todas las preguntas obligatorias."; } continue; }
      if (el.type === "file") {
        const f = el.files[0] || files[el.name];
        if (el.required && !f) { el.classList.add("invalid"); msg = msg || "Falta adjuntar un archivo."; }
        else if (el.files[0] && el.files[0].size > MAXB) { el.classList.add("invalid"); msg = `Cada archivo debe pesar máximo ${C.maxArchivoMB || 10} MB.`; }
        continue;
      }
      if (!el.checkValidity()) { el.classList.add("invalid"); msg = msg || (el.type === "checkbox" ? "Debes aceptar las casillas obligatorias." : "Revisa los campos marcados en rojo."); }
    }
    if (i === 1 && !msg) { const e = edad(); if (e == null || e < 2 || e > 100) { form.nacimiento.classList.add("invalid"); msg = "Revisa la fecha de nacimiento."; } }
    if (i === 2 && !msg) { const d = form.whatsapp.value.replace(/\D/g, ""); if (d.length < 10) { form.whatsapp.classList.add("invalid"); msg = "El WhatsApp debe tener al menos 10 dígitos."; } }
    $("#error").textContent = msg; return !msg;
  }

  /* archivos: se leen como base64 para enviarlos al Apps Script */
  const files = {};
  $$('input[type="file"]', form).forEach(inp => inp.addEventListener("change", () => {
    const f = inp.files[0]; delete files[inp.name]; if (!f) return;
    if (f.size > MAXB) { $("#error").textContent = `Cada archivo debe pesar máximo ${C.maxArchivoMB || 10} MB.`; inp.value = ""; return; }
    const r = new FileReader();
    r.onload = () => files[inp.name] = { name: f.name, type: f.type || "application/octet-stream", data: String(r.result).split(",")[1] };
    r.readAsDataURL(f);
  }));

  function data() {
    const d = {};
    for (const el of form.elements) {
      if (!el.name || el.type === "file") continue;
      if (el.type === "radio") { if (el.checked) d[el.name] = el.value; continue; }
      if (el.type === "checkbox") { d[el.name] = el.checked ? el.value : "No"; continue; }
      d[el.name] = el.value.trim();
    }
    return d;
  }
  const LABELS = { sede: "Sede", nivel: "Nivel", horario: "Horario", nuevo: "Primera vez", tipoDoc: "Tipo de documento", documento: "Documento", nombres: "Nombres", apellidos: "Apellidos", nacimiento: "Nacimiento", genero: "Género", barrio: "Barrio", acudiente: "Acudiente", whatsapp: "WhatsApp", correo: "Correo", eps: "EPS / Sisbén", salud: "Salud" };
  function buildSummary() {
    const d = data(); d.sede = C.sedes[d.sede]?.nombre || ""; const e = edad();
    let html = Object.entries(LABELS).filter(([k]) => d[k]).map(([k, l]) => `<dt>${l}</dt><dd>${esc(d[k])}${k === "nacimiento" && e != null ? ` (${e} años)` : ""}</dd>`).join("");
    const keys = d.nuevo === "No" ? ["f_pago"] : ["f_doc", "f_eps", "f_pago"];
    html += `<dt>Archivos</dt><dd>${keys.map(k => files[k] ? "✓ " + esc(files[k].name) : "✗ falta").join("<br>")}${d.nuevo === "No" ? "<br><small class=\"hint\">Documento y EPS: ya registrados en el club</small>" : ""}</dd>`;
    $("#summary").innerHTML = html;
  }

  /* borrador (solo texto, no archivos) */
  function saveDraft() { try { localStorage.setItem(DRAFT, JSON.stringify(data())); } catch (e) {} }
  function loadDraft() {
    let d; try { d = JSON.parse(localStorage.getItem(DRAFT) || "null"); } catch (e) {} if (!d) return;
    if (d.sede) { const r = form.querySelector(`input[name="sede"][value="${d.sede}"]`); if (r) r.checked = true; }
    fillNiveles(); if (d.nivel) { form.nivel.value = d.nivel; fillHorarios(); }
    for (const [k, v] of Object.entries(d)) {
      if (["sede", "nivel"].includes(k)) continue; const el = form.elements[k]; if (!el) continue;
      if (el instanceof RadioNodeList) { const r = form.querySelector(`input[name="${k}"][value="${v}"]`); if (r) r.checked = true; }
      else if (el.type === "checkbox") el.checked = v !== "No"; else el.value = v;
    }
    form.nacimiento.dispatchEvent(new Event("change"));
  }
  form.addEventListener("input", saveDraft); form.addEventListener("change", saveDraft);
  $("#clear").addEventListener("click", () => { try { localStorage.removeItem(DRAFT); } catch (e) {} form.reset(); Object.keys(files).forEach(k => delete files[k]); fillNiveles(); fillPago(); toggleDocs(); maxReached = 0; go(0); });

  $("#prev").addEventListener("click", () => cur > 0 && go(cur - 1));
  $("#next").addEventListener("click", async () => {
    if (cur < STEPS.length - 1) { if (validate(cur)) go(cur + 1); return; }
    for (let i = 0; i < STEPS.length - 1; i++) if (!validate(i)) { go(i); validate(i); return; }
    await send();
  });

  async function send() {
    const btn = $("#next"); btn.disabled = true; btn.textContent = "Enviando…";
    const d = data(); const sede = C.sedes[d.sede];
    const enviar = d.nuevo === "No" ? { f_pago: files.f_pago } : files;
    const payload = { ...d, sedeNombre: sede.nombre, edad: edad(), periodo: C.periodo, files: enviar };
    const url = sede.appsScriptUrl || C.APPS_SCRIPT_URL;
    try {
      if (url) {
        const res = await fetch(url, { method: "POST", body: JSON.stringify(payload) });
        const j = await res.json(); if (!j.ok) throw new Error(j.error || "Error al guardar");
      } else {
        await new Promise(r => setTimeout(r, 700));
        console.warn("Modo prueba: configura APPS_SCRIPT_URL en config.js para guardar las inscripciones.");
      }
      try { localStorage.removeItem(DRAFT); } catch (e) {}
      const nombre = d.nombres.split(" ")[0];
      $("#done-txt").textContent = `${nombre} quedó inscrito(a) en ${d.nivel} (${d.horario}) en la ${sede.nombre}.` + (url ? " Te confirmaremos por WhatsApp." : " (Modo prueba: esta inscripción no se guardó.)");
      $("#done-wa").href = wa(sede.whatsapp, `Hola, acabo de inscribir a ${d.nombres} ${d.apellidos} en ${d.nivel} (${d.horario}), ${sede.nombre}.`);
      sets.forEach(f => f.hidden = true); $("#actions").hidden = true; $("#done").hidden = false;
      $("#bar").style.width = "100%"; $("#step-count").textContent = "Completado";
      $$("#steps .step").forEach(s => { s.className = "step ok"; s.querySelector(".n").textContent = "✓"; });
    } catch (e) {
      $("#error").textContent = "No se pudo enviar la inscripción. Revisa tu conexión e inténtalo de nuevo, o escríbenos por WhatsApp.";
      console.error(e); renderSteps();
    } finally { btn.disabled = false; }
  }
  $("#again").addEventListener("click", () => {
    form.reset(); Object.keys(files).forEach(k => delete files[k]); fillNiveles(); fillPago(); toggleDocs();
    $("#done").hidden = true; $("#actions").hidden = false; maxReached = 0; go(0);
  });

  fillNiveles(); loadDraft(); fillPago(); toggleDocs(); go(0, false);
})();
