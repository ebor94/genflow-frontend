# Canal WhatsApp en todas las áreas — diseño

Fecha: 2026-12-01. Estado: aprobado con el usuario (enfoque A).

**Para qué:** que cualquier asesor registre como canal "WhatsApp" las gestiones que hace por ese medio, no solo los de Prenecesidad. Cambia la decisión "Solo en Prenecesidad" del spec `2026-11-30-canal-whatsapp-design.md`.

**Enfoque A:** quitar la restricción por área en el backend y en GenFlow. WhatsApp queda igual que Llamada y Correo: vale en cualquier área.

**Sin migración:** `sv_crm_gestiones.gest_canal` ya acepta `'whatsapp'`.

## 1. Backend

Código en `mantix-backend`, worktree `.wt/mantix-backend-wa-todas`, rama `feat/whatsapp-todas-las-areas`, desde origin/main f08ad40.

### 1.1 Regla del canal (`src/sv/services/gestiones.service.js`)

- `reglasCanal(canal, areaId)` pasa a devolver solo `{ exigeFirma }`. Se quita `permitido`.
- **Presencial:** sigue buscando el área con `SvArea.findByPk(areaId, { attributes: ['area_codigo'] })`.
  - En Prenecesidad devuelve `{ exigeFirma: true }`.
  - En otra área, o en un área que no existe, devuelve `{ exigeFirma: false }`.
- **Cualquier otro canal** (WhatsApp incluido) devuelve `{ exigeFirma: false }` sin consultar nada.
- Se quita la constante `CANAL_WHATSAPP`, que solo usaba esta regla.
- El comentario de la función dice:
  - que todos los canales valen en todas las áreas;
  - que solo Presencial en Prenecesidad exige la firma.

### 1.2 Controlador (`src/sv/controllers/gestiones.controller.js`, `create`)

- Se quita la rama `if (!reglas.permitido)` con el 422 "El canal WhatsApp solo está disponible en Prenecesidad".
- Lo demás no cambia:
  1. validación del cuerpo (422 "Datos inválidos");
  2. prospecto que no existe (404) o fuera de tu alcance (403);
  3. `reglasCanal`;
  4. 422 de la firma que falta;
  5. la firma que no se pide se descarta.
- Un canal fuera de la lista (`'sms'`) sigue dando 422 "Datos inválidos".

## 2. GenFlow

Código en `crm-frontend`, worktree `.wt/crm-frontend-wa-todas`, rama `feat/whatsapp-todas-las-areas`, desde main a5a6e6d.

### 2.1 Registrar gestión (`src/components/crm/RegistrarGestion.vue`)

- **Canales:** `opcCanales` vuelve a ser una lista fija, sin depender del área: `📞 Llamada`, `💬 WhatsApp`, `🤝 Presencial`, `✉️ Correo`, en ese orden.
- **`esDePrenec`** se queda, porque lo usa `pideFirma`. Su comentario deja de hablar de WhatsApp y explica que sirve para la firma.
- **Lo que no cambia:**
  - El canal por defecto sigue siendo `'llamada'`.
  - "Duración (segundos)" sigue apareciendo solo con Llamada.
  - En modo sala no hay selector de canal.
  - La firma sigue siendo solo para Presencial en Prenecesidad.
  - El historial ya muestra 💬 para cualquier área.

## 3. Pruebas

### Backend (Jest)

- **`tests/gestiones.service.test.js`, `reglasCanal`:**
  - Con `'llamada'`, `'whatsapp'` y `'correo'`, en Prenecesidad y en otra área, devuelve `{ exigeFirma: false }` sin llamar a `SvArea.findByPk`.
  - Con `'presencial'`: `{ exigeFirma: true }` en PRENEC, y `{ exigeFirma: false }` en otra área y en un área que no existe.
- **`tests/gestiones.routes.test.js`:**
  - La prueba "whatsapp en un prospecto de otra área → 422" pasa a decir que WhatsApp en otra área responde 201 y crea la gestión con `gest_canal: 'whatsapp'`.
  - Ninguna respuesta lleva el texto "solo está disponible en Prenecesidad".
  - Los mocks de `reglasCanal` devuelven `{ exigeFirma: … }`, sin `permitido`.
- **`tests/validacionesFecha.test.js`:** el mock de `reglasCanal` devuelve `{ exigeFirma: false }`.

### GenFlow (Vitest)

**`src/components/crm/__tests__/RegistrarGestion.canal.spec.js`:**
- **Cambian dos pruebas:**
  - "en otra área quedan los tres canales de siempre" pasa a esperar los cuatro canales, en el mismo orden que en Prenecesidad.
  - "si el área del prospecto no está en las del usuario, no ofrece WhatsApp" pasa a decir que sí lo ofrece. Es el caso de un SUPER_ADMIN que no tiene el área en su lista.
- **Prueba nueva:** con WhatsApp en un prospecto de otra área se envía `gest_canal: 'whatsapp'` y no aparece la sección de la firma.
- **Las demás pruebas del archivo** se quedan como están.

## 4. Publicación

Con el sí del usuario en cada paso. Sin migración.

- **Orden:** primero el backend y después GenFlow.
  - Al revés, una gestión por WhatsApp fuera de Prenecesidad daría 422 hasta que suba el backend.
  - El backend solo, sin GenFlow, no cambia nada visible.
- Los asesores de las otras áreas ven WhatsApp cuando GenFlow se recarga. Una versión vieja guardada en el teléfono sigue mostrando los tres canales, pero no da error.

## 5. Fuera de alcance

- Contar WhatsApp en el resumen del día. Hoy `resumenDia` cuenta llamadas y presenciales, y WhatsApp entra solo en el total. Ya era así en Prenecesidad.
- Abrir WhatsApp (`wa.me`) desde la ventana al elegir el canal.
- Una lista de áreas con WhatsApp configurable desde Administración (enfoque B, descartado).
