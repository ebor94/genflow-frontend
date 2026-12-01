# Canal WhatsApp en Registrar gestión — diseño

Fecha: 2026-11-30. Estado: aprobado con el usuario.

> **Reemplazado en parte (2026-12-01):** WhatsApp ya vale en todas las áreas, no solo en Prenecesidad. Ver `2026-12-01-whatsapp-todas-las-areas-design.md`.

**Para qué:** que el asesor de Prenecesidad registre como canal "WhatsApp" las gestiones que hace por ese medio. Hoy la ventana Registrar gestión ofrece tres canales: Llamada, Presencial y Correo.

**Decisiones del usuario:**
- **Solo en Prenecesidad.** La ventana es la misma en Empresariales (ficha de empresa), pero allá sigue con los tres canales de hoy.
- **Enfoque A:** la regla depende del área del prospecto, no de la pantalla.
  - La ventana mira el área del cliente para mostrar la opción.
  - El backend rechaza WhatsApp en un prospecto que no sea de Prenecesidad.

**Sin migración:** `sv_crm_gestiones.gest_canal` es `VARCHAR(20)` y `'whatsapp'` cabe.

## 1. Backend

Código en `mantix-backend`, worktree `.wt/mantix-backend-canal-whatsapp`, rama `feat/canal-whatsapp`, desde origin/main 8866a60.

### 1.1 Validación (`src/sv/validations/crm.validation.js`, schema `gestiones.create`)

- `gest_canal: Joi.string().valid('llamada', 'whatsapp', 'presencial', 'correo').default('llamada')`.
- Un canal fuera de la lista sigue dando 422 `VALIDATION_ERROR` "Datos inválidos", como hoy.

### 1.2 Regla por área (`POST /api/sv/gestiones`)

- **Función nueva** en `gestiones.service.js`: `canalPermitido(canal, areaId) → Promise<boolean>`.
  - Si el canal no es `'whatsapp'`, devuelve `true` sin consultar.
  - Si es `'whatsapp'`, busca el área con `SvArea.findByPk(areaId, { attributes: ['area_codigo'] })` y devuelve `true` solo si `area_codigo === AREAS.PRENEC`. Un área que no existe da `false`.
  - El código del canal vive en una constante `CANAL_WHATSAPP = 'whatsapp'`.
- **Uso:** `gestiones.controller.create`, después de `prospectoVisible` y antes de crear. Si `canalPermitido(req.body.gest_canal, p.prosp_area_id)` es falso, responde `fail(res, 422, ERROR_CODES.VALIDATION_ERROR, 'El canal WhatsApp solo está disponible en Prenecesidad')` y no crea nada.
- **Orden de las respuestas:**
  1. Validación del cuerpo (422 "Datos inválidos").
  2. Prospecto que no existe (404) o fuera de tu alcance (403).
  3. Canal por área (422 con el mensaje de arriba).
- **Lo que no cambia:** las gestiones que arma el propio sistema (PAP `presencial`, propuestas, visita en sala `visita_sala`, `sistema`) no pasan por esta ruta ni por esta regla.

## 2. GenFlow

Código en `crm-frontend`, worktree `.wt/crm-frontend-canal-whatsapp`, rama `feat/canal-whatsapp`, desde main eb46ea6.

### 2.1 Registrar gestión (`src/components/crm/RegistrarGestion.vue`)

- **El área del prospecto:** se busca `props.prospecto.prosp_area_id` en `useAuthStore().areasAccesibles`, cuyos elementos traen `area_id` y `area_codigo`.
  - Si el área es `'PRENEC'`, se ofrece WhatsApp.
  - Si no está en la lista, o el prospecto no trae área, no se ofrece.
- **Opciones del canal:** `opcCanales` pasa a ser un `computed`.
  - **Prenecesidad**, en este orden: `📞 Llamada`, `💬 WhatsApp`, `🤝 Presencial`, `✉️ Correo`.
  - **Otras áreas:** `📞 Llamada`, `🤝 Presencial`, `✉️ Correo`, igual que hoy.
  - El valor de WhatsApp es `'whatsapp'`.
- **Etiquetas:** `ETIQUETAS_CANAL` suma `whatsapp: '💬 WhatsApp'`. Es la que usa el resumen de la última gestión cuando se visita al cliente de otro asesor.
- **Lo que no cambia:**
  - El canal por defecto sigue siendo `'llamada'` (`'visita_sala'` en modo sala).
  - "Duración (segundos)" sigue apareciendo solo con Llamada.
  - En modo sala el canal sigue fijo y no hay selector.

### 2.2 Historial

- Hoy `HistorialItem.vue` (`iconoCanal`) y `HistorialClienteCompleto.vue` (`colorCanal`) tienen cada uno su copia del mismo mapa de iconos. Una gestión por WhatsApp saldría con el icono genérico `📝`.
- **Archivo nuevo** `src/utils/canales.js` con `iconoCanal(canal)`:
  - devuelve `{ llamada: '📞', whatsapp: '💬', presencial: '🤝', correo: '✉️', visita_sala: '🏛️' }[canal]`;
  - con un canal desconocido devuelve `'📝'`.
- Los dos historiales usan esa función en lugar de su copia. Así el icono nuevo queda en un solo lugar.

## 3. Pruebas

### Backend (Jest)

- **`tests/gestiones.routes.test.js`:**
  - `gest_canal: 'whatsapp'` pasa la validación.
  - `'sms'` sigue dando 422 "Datos inválidos".
  - WhatsApp con un prospecto de un área que no es PRENEC responde 422 con "El canal WhatsApp solo está disponible en Prenecesidad", sin llamar a `crear`.
  - Con un prospecto de PRENEC, crea la gestión (201).
  - Un prospecto fuera de alcance sigue dando 403 antes que la regla del canal.
- **`tests/gestiones.service.test.js`:**
  - `canalPermitido` da `true` sin consultar con `'llamada'`, `'presencial'` y `'correo'`.
  - Con `'whatsapp'`: `true` para PRENEC, `false` para otra área y `false` para un área que no existe.

### GenFlow (Vitest)

- **`src/components/crm/__tests__/RegistrarGestion.canal.spec.js`** (nuevo):
  - Con un prospecto de Prenecesidad, el selector tiene las cuatro opciones en orden.
  - Con uno de Empresariales tiene las tres de hoy.
  - Con un área que no está en la lista del usuario no aparece WhatsApp.
  - Al elegir WhatsApp no aparece "Duración (segundos)" y la gestión se envía con `gest_canal: 'whatsapp'`.
- **`src/utils/__tests__/canales.spec.js`** (nuevo): el icono de cada canal, incluido `whatsapp` → `💬`, y `📝` para uno desconocido o vacío.
- **`src/components/common/__tests__/HistorialItem.spec.js`:** una gestión `whatsapp` muestra `💬`.

## 4. Publicación

Con el sí del usuario en cada paso. Sin migración.

- **Orden:** backend y después GenFlow.
  - Al revés, elegir WhatsApp daría "Datos inválidos" hasta que suba el backend.
  - El backend solo, sin GenFlow, no cambia nada visible.
- Puede salir junto con el bloque 3 (datos del servicio en salas) o aparte; las dos ramas no tocan los mismos archivos.

## 5. Fuera de alcance

- WhatsApp en Empresariales u otras áreas.
- Abrir WhatsApp (`wa.me`) desde la ventana al elegir el canal: la ficha y el panel del día ya tienen ese botón.
- Contar las gestiones por WhatsApp aparte en métricas o reportes. Hoy `resumenDia` cuenta llamadas y presenciales, y WhatsApp entra solo en el total.
