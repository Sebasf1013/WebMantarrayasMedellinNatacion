# Página web Mantarrayas — guía rápida

Página: https://sebasf1013.github.io/WebMantarrayasMedellinNatacion/
Cuenta dueña de todo: fajardojuan321@gmail.com (GitHub y Google).

## Archivos

| Archivo | Para qué sirve |
| --- | --- |
| `config.js` | **El que vas a editar:** precios, horarios, datos de pago, QR y links de las hojas de cada sede. |
| `index.html`, `styles.css`, `app.js` | La página. Normalmente no se tocan. |
| `logo.png`, `favicon.png` | Logo e ícono. |
| `qr-aranjuez.png`, `qr-bello.png` | Imágenes de los QR de pago (súbelas con esos nombres exactos). |
| `Code.gs` | Código de Apps Script que guarda las inscripciones en la hoja de cada sede. |

## Una hoja por sede

Cada sede tiene su propia hoja de cálculo y su propio Apps Script:

1. Crea la hoja (por ejemplo **Inscripciones Mantarrayas Bello**) → **Extensiones → Apps Script** → pega `Code.gs` → guarda.
2. **Implementar → Nueva implementación → Aplicación web** · Ejecutar como: Yo · Acceso: Cualquier usuario → Implementar → autoriza.
3. Copia la URL que termina en `/exec` y pégala en `config.js`, en el `appsScriptUrl` de esa sede.

La hoja de Bello puede estar en otra cuenta de Google (por ejemplo, la del encargado de Bello): así las inscripciones y los avisos por correo le llegan solo a él.

Si una sede no tiene `appsScriptUrl`, sus inscripciones van al `APPS_SCRIPT_URL` de respaldo (arriba en `config.js`).

**Si cambias `Code.gs`** en una hoja que ya funciona: **Implementar → Administrar implementaciones → lápiz → Versión: Nueva versión → Implementar**. La URL no cambia.

## Trabajar desde Visual Studio Code

Primera vez:
1. Instala **Git** si VS Code lo pide (en Mac aparece un aviso para instalar las herramientas de desarrollo: acepta).
2. En VS Code: **Ctrl/Cmd + Shift + P** → escribe **Git: Clone** → **Clone from GitHub** → inicia sesión con tu cuenta → elige `WebMantarrayasMedellinNatacion` → elige una carpeta → **Open**.
3. Instala la extensión **Live Server** → clic derecho en `index.html` → **Open with Live Server** para ver la página mientras editas.

Cada vez que hagas cambios:
1. Edita y guarda (Cmd + S).
2. Ícono de **Control de código fuente** (ramita, a la izquierda) → escribe un mensaje, por ejemplo "Horarios 2027-1" → **Commit** → **Sync Changes / Push**.
3. En 1–2 minutos los cambios están en la página publicada.

Si cambiaste algo directamente en github.com, antes de editar en VS Code toca **Sync Changes / Pull** para traer esos cambios.

## Cambios frecuentes (todo en `config.js`)

- Nuevo periodo: `periodo: "2027-1"`.
- Horarios: lista `horarios` de cada sede. Vacía = "te confirmamos por WhatsApp".
- Precios: `valores` de cada sede.
- Tamaño máximo de archivos: `maxArchivoMB`.

Cuidado: cada texto va entre comillas y cada elemento de una lista se separa con coma.
