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


  /* ---------- formulario (varios alumnos por inscripción) ---------- */
  const NIVELES = ["Pulpitos", "Pingüinos", "Ranas", "Tiburones", ...Array.from({ length: 8 }, (_, i) => "Nivel " + (i + 1)), ...Array.from({ length: 8 }, (_, i) => "Adultos " + (i + 1)), "Hidroaeróbicos"];
  const STEPS = [["Contacto", "Sede y acudiente"], ["Alumnos", "Quiénes se inscriben"], ["Pago", "Comprobante"], ["Términos", "Autorizaciones"], ["Resumen", "Revisar y enviar"]];
  const MAX_ALUMNOS = 6;
  const DRAFT = "mantarrayas_borrador_v2";
  const form = $("#form"), sets = $$("fieldset", form), box = $("#alumnos");
  const files = {};          // archivos leídos en base64, por nombre de campo
  let cur = 0, maxReached = 0, uid = 0, enviados = new Set();

  $("#sede-choices").innerHTML = sedeKeys.map(k => `<label class="choice"><input type="radio" name="sede" value="${k}" required><span>${esc(C.sedes[k].nombre)}<small>${esc(C.sedes[k].ciudad)}</small></span></label>`).join("");
  const sedeSel = () => C.sedes[form.querySelector('input[name="sede"]:checked')?.value];

  /* ---- tarjetas de alumno ---- */
  function alumnoHTML(id) {
    const n = f => `a${id}_${f}`;
    return `<article class="alumno" data-id="${id}">
      <div class="alumno-head"><h4>Alumno <span class="num"></span></h4><button type="button" class="link quitar">Quitar</button></div>
      <div class="grid2">
        <div class="field"><label>Nombres *</label><input name="${n("nombres")}" required autocomplete="off"></div>
        <div class="field"><label>Apellidos *</label><input name="${n("apellidos")}" required autocomplete="off"></div>
        <div class="field"><label>Tipo de documento *</label><select name="${n("tipoDoc")}" required><option value="">Selecciona…</option><option>Registro civil</option><option>Tarjeta de identidad</option><option>Cédula</option><option>Cédula de extranjería o PPT</option><option>Pasaporte</option></select></div>
        <div class="field"><label>Número de documento *</label><input name="${n("documento")}" inputmode="numeric" required></div>
        <div class="field"><label>Fecha de nacimiento *</label><input name="${n("nacimiento")}" type="date" required><small class="hint edad"></small></div>
        <div class="field"><label>Género *</label><select name="${n("genero")}" required><option value="">Selecciona…</option><option>Femenino</option><option>Masculino</option><option>Otro / Prefiero no decir</option></select></div>
        <div class="field"><label>Parentesco con el acudiente</label><select name="${n("parentesco")}"><option value="">Selecciona…</option><option>Hijo(a)</option><option>Es el mismo acudiente (adulto)</option><option>Otro familiar</option></select></div>
        <div class="field"><label>Nivel a matricular *</label><select name="${n("nivel")}" class="sel-nivel" required></select></div>
        <div class="field"><label>Horario *</label><select name="${n("horario")}" class="sel-horario" required><option value="">Primero elige el nivel</option></select></div>
        <div class="field"><label>EPS o Sisbén *</label><input name="${n("eps")}" required></div>
        <div class="field"><label>Condición médica, alergias o lesiones</label><input name="${n("salud")}" placeholder="Ninguna"></div>
      </div>
      <div class="field"><label>¿Es la primera vez que entrena con nosotros? *</label>
        <div class="choices"><label class="choice"><input type="radio" name="${n("nuevo")}" value="Sí" required><span>Sí, es nuevo</span></label><label class="choice"><input type="radio" name="${n("nuevo")}" value="No"><span>No, ya estaba en el club</span></label></div></div>
      <div class="docs-new grid2">
        <div class="field"><label>Copia del documento de identidad *</label><input name="${n("f_doc")}" type="file" accept="image/*,application/pdf" required><small class="hint">Foto o PDF, máximo ${C.maxArchivoMB || 10} MB.</small></div>
        <div class="field"><label>Certificado de EPS o Sisbén *</label><input name="${n("f_eps")}" type="file" accept="image/*,application/pdf" required><small class="hint">Se descarga en la página de ADRES.</small></div>
      </div>
      <p class="note-ok docs-old" hidden>Como ya estuvo en el club, no necesita volver a subir el documento ni el certificado de EPS.</p>
    </article>`;
  }
  const cards = () => $$(".alumno", box);
  const fieldOf = (card, f) => card.querySelector(`[name="a${card.dataset.id}_${f}"]`);
  const valOf = (card, f) => {
    if (f === "nuevo") return card.querySelector(`input[name="a${card.dataset.id}_nuevo"]:checked`)?.value || "";
    return (fieldOf(card, f)?.value || "").trim();
  };

  function fillNivel(card) {
    const s = sedeSel(), sel = fieldOf(card, "nivel"), prev = sel.value;
    const list = s && Object.keys(s.horarios).length ? Object.keys(s.horarios) : NIVELES;
    sel.innerHTML = `<option value="">Selecciona…</option>` + list.map(x => `<option>${esc(x)}</option>`).join("");
    if (list.includes(prev)) sel.value = prev;
    fillHorario(card);
  }
  function fillHorario(card) {
    const s = sedeSel(), nivel = fieldOf(card, "nivel").value, sel = fieldOf(card, "horario"), prev = sel.value;
    if (!nivel) { sel.innerHTML = `<option value="">Primero elige el nivel</option>`; return; }
    const hs = s && s.horarios[nivel];
    const opts = hs && hs.length ? hs : ["Por confirmar (te escribimos por WhatsApp)"];
    sel.innerHTML = `<option value="">Selecciona…</option>` + opts.map(h => `<option>${esc(h)}</option>`).join("");
    if (opts.includes(prev)) sel.value = prev; else if (opts.length === 1) sel.value = opts[0];
  }
  function toggleDocs(card) {
    const antiguo = valOf(card, "nuevo") === "No";
    card.querySelector(".docs-new").hidden = antiguo;
    card.querySelector(".docs-old").hidden = !antiguo;
  }
  function edadDe(v) {
    if (!v) return null;
    const b = new Date(v + "T00:00:00"), t = new Date();
    let e = t.getFullYear() - b.getFullYear();
    if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) e--;
    return e;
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
    fillNivel(card);
    if (data) {
      for (const [k, v] of Object.entries(data)) {
        if (k === "nuevo") { const r = card.querySelector(`input[name="a${id}_nuevo"][value="${v}"]`); if (r) r.checked = true; continue; }
        const el = fieldOf(card, k); if (!el) continue;
        el.value = v; if (k === "nivel") fillHorario(card);
      }
      if (data.horario) fieldOf(card, "horario").value = data.horario;
    }
    toggleDocs(card);
    fieldOf(card, "nacimiento").dispatchEvent(new Event("change", { bubbles: true }));
    renumber();
    return card;
  }
  box.addEventListener("change", e => {
    const card = e.target.closest(".alumno"); if (!card) return;
    const name = e.target.name || "";
    if (name.endsWith("_nivel")) fillHorario(card);
    if (name.endsWith("_nuevo")) toggleDocs(card);
    if (name.endsWith("_nacimiento")) { const ed = edadDe(e.target.value); card.querySelector(".edad").textContent = ed != null && ed >= 0 ? ed + " años" : ""; }
  });
  box.addEventListener("click", e => {
    if (!e.target.classList.contains("quitar")) return;
    const card = e.target.closest(".alumno");
    $$('input[type="file"]', card).forEach(i => delete files[i.name]);
    card.remove(); renumber(); saveDraft();
  });
  $("#add-alumno").addEventListener("click", () => {
    const card = addAlumno();
    card.scrollIntoView({ behavior: "smooth", block: "start" });
    fieldOf(card, "nombres").focus({ preventScroll: true });
  });

  /* ---- pago ---- */
  function fillPago() {
    const s = sedeSel(), n = Math.max(cards().length, 1);
    if (!s) { $("#pago-inline").innerHTML = `<p style="margin:0">Primero elige la sede en el paso 1.</p>`; return; }
    const total = s.valores.inscripcion * n;
    $("#pago-inline").innerHTML = `<div class="pago-datos"><div>
      <p style="margin:0 0 8px">Paga la inscripción de ${n === 1 ? "<strong>1 alumno</strong>" : `<strong>${n} alumnos</strong> (${n} × ${money(s.valores.inscripcion)})`}: <strong class="total">${money(total)}</strong> a la cuenta de la <strong>${esc(s.nombre)}</strong>, y sube el comprobante.</p>
      <p style="margin:0 0 8px" class="hint">El valor del nivel (${money(s.valores.nivel)} por alumno) se paga a más tardar el primer día de clase.</p>
      <p style="margin:0">${pagoHTML(s.pago)}</p></div>${qrHTML(s.pago)}</div>`;
  }
  $$('input[name="sede"]').forEach(r => r.addEventListener("change", () => { cards().forEach(fillNivel); fillPago(); }));

  /* ---- archivos (base64 para el Apps Script) ---- */
  form.addEventListener("change", e => {
    const inp = e.target; if (inp.type !== "file") return;
    const f = inp.files[0]; delete files[inp.name]; $("#error").textContent = ""; if (!f) return;
    if (f.size > MAXB) { $("#error").textContent = `Cada archivo debe pesar máximo ${C.maxArchivoMB || 10} MB.`; inp.value = ""; return; }
    const r = new FileReader();
    r.onload = () => files[inp.name] = { name: f.name, type: f.type || "application/octet-stream", data: String(r.result).split(",")[1] };
    r.readAsDataURL(f);
  });

  /* ---- pasos ---- */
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
    $("#error").textContent = ""; if (i === STEPS.length - 1) buildSummary(); renderSteps();
    if (scroll) $("#form").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function validate(i) {
    const fs = sets[i]; let msg = "";
    $$(".invalid", fs).forEach(e => e.classList.remove("invalid"));
    for (const el of $$("input,select", fs)) {
      if (el.closest("[hidden]")) continue;
      if (el.type === "radio") { if (el.required && !form.querySelector(`input[name="${el.name}"]:checked`)) msg = msg || "Responde todas las preguntas obligatorias (marcadas con *)."; continue; }
      if (el.type === "file") { if (el.required && !files[el.name]) { el.classList.add("invalid"); msg = msg || "Falta adjuntar un archivo."; } continue; }
      if (!el.checkValidity()) { el.classList.add("invalid"); msg = msg || (el.type === "checkbox" ? "Debes aceptar las casillas obligatorias." : "Revisa los campos marcados en rojo."); }
    }
    if (i === 0 && !msg && form.whatsapp.value.replace(/\D/g, "").length < 10) { form.whatsapp.classList.add("invalid"); msg = "El WhatsApp debe tener al menos 10 dígitos."; }
    if (i === 1 && !msg) {
      for (const c of cards()) { const e = edadDe(valOf(c, "nacimiento")); if (e == null || e < 2 || e > 100) { fieldOf(c, "nacimiento").classList.add("invalid"); msg = "Revisa la fecha de nacimiento."; break; } }
      const docs = cards().map(c => valOf(c, "documento"));
      if (!msg && new Set(docs).size !== docs.length) msg = "Hay dos alumnos con el mismo número de documento.";
    }
    $("#error").textContent = msg; return !msg;
  }

  /* ---- datos ---- */
  const CONTACTO = ["acudiente", "whatsapp", "correo", "barrio", "fuente"];
  const CAMPOS = ["nombres", "apellidos", "tipoDoc", "documento", "nacimiento", "genero", "parentesco", "nivel", "horario", "eps", "salud", "nuevo"];
  function contacto() {
    const d = { sede: form.querySelector('input[name="sede"]:checked')?.value || "" };
    CONTACTO.forEach(k => d[k] = form.elements[k].value.trim());
    ["terminos", "datos", "imagen"].forEach(k => d[k] = form.elements[k].checked ? form.elements[k].value : "No");
    return d;
  }
  const alumnoData = c => Object.fromEntries(CAMPOS.map(f => [f, valOf(c, f)]));

  function buildSummary() {
    const d = contacto(), s = C.sedes[d.sede], cs = cards();
    let h = `<dl class="summary"><dt>Sede</dt><dd>${esc(s?.nombre)}</dd><dt>Acudiente</dt><dd>${esc(d.acudiente)}</dd><dt>WhatsApp</dt><dd>${esc(d.whatsapp)}</dd>${d.correo ? `<dt>Correo</dt><dd>${esc(d.correo)}</dd>` : ""}<dt>Barrio</dt><dd>${esc(d.barrio)}</dd></dl>`;
    h += cs.map((c, i) => {
      const a = alumnoData(c), e = edadDe(a.nacimiento), docs = a.nuevo === "No" ? "Ya registrados en el club" : ["f_doc", "f_eps"].map(k => files[`a${c.dataset.id}_${k}`] ? "✓ " + esc(files[`a${c.dataset.id}_${k}`].name) : "✗ falta").join(" · ");
      return `<div class="sum-alumno"><h4>Alumno ${i + 1}: ${esc(a.nombres)} ${esc(a.apellidos)}</h4><p>${esc(a.tipoDoc)} ${esc(a.documento)} · ${e} años · ${esc(a.genero)}<br><strong>${esc(a.nivel)}</strong> — ${esc(a.horario)} · Primera vez: ${esc(a.nuevo)}<br>EPS: ${esc(a.eps)}${a.salud ? " · Salud: " + esc(a.salud) : ""}<br><small class="hint">Documentos: ${docs}</small></p></div>`;
    }).join("");
    h += `<p class="sum-total">Total inscripción: <strong>${money((s?.valores.inscripcion || 0) * cs.length)}</strong> · Comprobante: ${files.f_pago ? "✓ " + esc(files.f_pago.name) : "✗ falta"}</p>`;
    $("#summary").innerHTML = h;
  }

  /* ---- borrador (solo texto, no archivos) ---- */
  function saveDraft() {
    try { localStorage.setItem(DRAFT, JSON.stringify({ c: contacto(), a: cards().map(alumnoData) })); } catch (e) {}
  }
  function loadDraft() {
    let d; try { d = JSON.parse(localStorage.getItem(DRAFT) || "null"); } catch (e) {}
    if (!d) { addAlumno(); return; }
    const r = d.c.sede && form.querySelector(`input[name="sede"][value="${d.c.sede}"]`); if (r) r.checked = true;
    CONTACTO.forEach(k => { if (d.c[k]) form.elements[k].value = d.c[k]; });
    (d.a && d.a.length ? d.a : [null]).forEach(a => addAlumno(a));
  }
  form.addEventListener("input", saveDraft); form.addEventListener("change", saveDraft);

  function reset() {
    form.reset(); Object.keys(files).forEach(k => delete files[k]); box.innerHTML = ""; enviados = new Set();
    addAlumno(); fillPago(); maxReached = 0;
  }
  $("#clear").addEventListener("click", () => { try { localStorage.removeItem(DRAFT); } catch (e) {} reset(); go(0); });
  $("#prev").addEventListener("click", () => cur > 0 && go(cur - 1));
  $("#next").addEventListener("click", async () => {
    if (cur < STEPS.length - 1) { if (validate(cur)) go(cur + 1); return; }
    for (let i = 0; i < STEPS.length - 1; i++) if (!validate(i)) { go(i); validate(i); return; }
    await send();
  });

  /* ---- envío: una fila por alumno ---- */
  async function send() {
    const btn = $("#next"), d = contacto(), sede = C.sedes[d.sede], url = sede.appsScriptUrl || C.APPS_SCRIPT_URL, cs = cards();
    btn.disabled = true; $("#error").textContent = "";
    try {
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i], a = alumnoData(c);
        if (enviados.has(a.documento)) continue;
        btn.textContent = `Enviando ${i + 1} de ${cs.length}…`;
        const archivos = { f_pago: files.f_pago };
        if (a.nuevo !== "No") { archivos.f_doc = files[`a${c.dataset.id}_f_doc`]; archivos.f_eps = files[`a${c.dataset.id}_f_eps`]; }
        const payload = { ...d, ...a, parentesco: a.parentesco, sedeNombre: sede.nombre, edad: edadDe(a.nacimiento), periodo: C.periodo, files: archivos };
        if (url) {
          const res = await fetch(url, { method: "POST", body: JSON.stringify(payload) });
          const j = await res.json(); if (!j.ok) throw new Error(j.error || "Error al guardar");
        } else {
          await new Promise(r => setTimeout(r, 500));
          console.warn("Modo prueba: configura appsScriptUrl en config.js para guardar las inscripciones.");
        }
        enviados.add(a.documento);
      }
      try { localStorage.removeItem(DRAFT); } catch (e) {}
      const lista = cs.map(c => { const a = alumnoData(c); return `${a.nombres.split(" ")[0]} (${a.nivel}, ${a.horario})`; });
      $("#done-txt").textContent = `Quedaron inscritos en la ${sede.nombre}: ${lista.join("; ")}.` + (url ? " Te confirmaremos por WhatsApp." : " (Modo prueba: no se guardó.)");
      $("#done-wa").href = wa(sede.whatsapp, `Hola, acabo de inscribir en la ${sede.nombre} a: ${cs.map(c => { const a = alumnoData(c); return `${a.nombres} ${a.apellidos} (${a.nivel}, ${a.horario})`; }).join("; ")}.`);
      sets.forEach(f => f.hidden = true); $("#actions").hidden = true; $("#done").hidden = false;
      $("#bar").style.width = "100%"; $("#step-count").textContent = "Completado";
      $$("#steps .step").forEach(s => { s.className = "step ok"; s.querySelector(".n").textContent = "✓"; });
    } catch (e) {
      console.error(e);
      const ok = enviados.size;
      $("#error").textContent = (ok ? `Se guardaron ${ok} de ${cs.length} alumnos. ` : "") + "No se pudo terminar el envío. Revisa tu conexión y toca de nuevo Enviar (no se duplicarán los que ya se guardaron), o escríbenos por WhatsApp.";
      renderSteps();
    } finally { btn.disabled = false; }
  }
  $("#again").addEventListener("click", () => { reset(); $("#done").hidden = true; $("#actions").hidden = false; go(0); });

  loadDraft(); fillPago(); go(0, false);
})();
