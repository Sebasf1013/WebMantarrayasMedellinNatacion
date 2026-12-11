# Página web Mantarrayas — cómo ponerla en línea

Todo se hace con la cuenta **fajardojuan321@gmail.com** (Google + GitHub), así la página y los datos quedan a nombre del club.

## Archivos

| Archivo | Para qué sirve |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | La página. No hace falta tocarlos. |
| `config.js` | **Lo que sí vas a editar:** precios, horarios, WhatsApp, cuenta de pago, link del Apps Script. |
| `assets/` | Logo e ícono. |
| `apps-script/Code.gs` | Código que guarda las inscripciones en Google Sheets y Drive. |

## Paso 1 — Publicar la página en GitHub Pages (gratis)

1. Entra a github.com → **New repository** → nombre: `mantarrayas` → Public → **Create**.
2. Clic en **uploading an existing file** y arrastra todo el contenido de esta carpeta (no la carpeta, su contenido). **Commit changes**.
3. Ve a **Settings → Pages** → en *Branch* elige `main` y `/ (root)` → **Save**.
4. En 1–2 minutos la página queda en `https://TU-USUARIO.github.io/mantarrayas/`.

## Paso 2 — Crear la hoja donde llegan las inscripciones

1. Con la cuenta del club, crea una hoja nueva en sheets.google.com llamada **Inscripciones Mantarrayas**.
2. Menú **Extensiones → Apps Script**. Borra lo que aparece y pega todo el contenido de `apps-script/Code.gs`. Guarda (ícono de disquete).

## Paso 3 — Conectar la página con la hoja

1. En Apps Script: **Implementar → Nueva implementación** → tipo **Aplicación web**.
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario**
2. **Implementar** → autoriza los permisos con la cuenta del club (si sale "Google no verificó esta app": *Configuración avanzada → Ir a…*).
3. Copia la **URL de la aplicación web** (termina en `/exec`).
4. Abre `config.js` (en GitHub: clic en el archivo → lápiz ✏️) y pégala entre las comillas de `APPS_SCRIPT_URL`. Guarda (**Commit changes**).

Listo: cada inscripción crea una fila en la hoja, guarda los archivos en la carpeta **Inscripciones Mantarrayas** de Drive y te llega un correo.

> Mientras `APPS_SCRIPT_URL` esté vacío, el formulario funciona en **modo prueba**: se puede llenar pero no guarda nada.

## Cambios frecuentes (todos en `config.js`)

- **Nuevo periodo:** cambia `periodo: "2027-1"`.
- **Horarios:** edita la lista `horarios` de cada sede. Si la de Bello queda vacía, el formulario dice que el horario se confirma por WhatsApp.
- **Precios:** `valores.inscripcion` y `valores.nivel`.

Si cambias `Code.gs`, vuelve a **Implementar → Administrar implementaciones → Editar → Nueva versión** para que tome los cambios.
