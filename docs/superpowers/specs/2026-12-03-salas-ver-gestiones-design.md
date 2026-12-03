# Ver gestiones del cliente desde Salas de velación

Fecha: 2026-12-03 · Repos: `mantix-backend` y `crm-frontend` (GenFlow) · Rama: `feat/salas-ver-gestiones`

## Qué se pide

En `/prenec/salas`, el asesor ve quién visitó cada sala y a qué hora, pero no qué hizo. Un asesor solo ve el historial de sus propios clientes, así que cuando el contratante es "Cliente de" otro asesor no sabe qué se habló antes.

Se agrega un botón **"Ver gestiones"** en cada sala. Abre el historial completo del cliente vinculado a esa sala.

Decisiones del usuario:

- Se muestra **todo el historial del cliente**: todas sus gestiones, de cualquier asesor y de cualquier canal, también las llamadas de antes del homenaje. No se limita a las visitas de esa sala.
- Se usa el enfoque 1: una consulta propia de Salas. El permiso general del historial (`/gestiones`, la ficha) no cambia.

## Parte 1 · Backend

### Ruta

`GET /api/sv/salas/homenajes/:id/gestiones?page=1&limit=20`

- Va en `salas.routes.js` con `validate(v.gestiones, 'query')`.
- `salas.validation.gestiones`:

```js
const gestiones = Joi.object({
  page:  Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(50).default(20)
});
```

- `salas.controller.gestiones`:
  - Con el mismo patrón de los demás handlers: si el `:id` no es un entero positivo, responde 404 `HOMENAJE_NO_ENCONTRADO`.
  - Los `SalaError` se responden con su código.
  - El resto va a `next(e)`.

### Servicio

`salas.service.historialCliente(homenajeId, user, { page, limit })`. No se llama `gestiones` porque el servicio ya importa el módulo `gestiones`.

1. **Permiso.** `catalogos()` y `exigirAcceso(user, cat)`: es el mismo permiso con que se ve la lista de Salas, el acceso al área de Prenecesidad, sin mirar el rol. Asesores, supervisores y directores lo ven igual que ven las tarjetas. Sin acceso responde 403 `FORBIDDEN` "Fuera de tu área".
2. **Homenaje en curso.** Usa `homenajeEnCurso(homenajeId)`:
   - Si no existe, 404 `HOMENAJE_NO_ENCONTRADO`.
   - Si terminó, 409 `HOMENAJE_CERRADO`.
   - Así nadie consulta el historial de un cliente ajeno después de que la sala cerró.
3. **Cliente vinculado.** Busca `SvSalaContratante` por `sc_homenaje_sala_id`. Sin vínculo responde 409 `SIN_ATENDER` "Esta sala todavía no tiene un cliente vinculado".
4. **Historial.** Devuelve `gestiones.historial(vinculo.sc_prosp_id, { page, limit })`. Es la misma consulta de la ficha, con la misma forma: `{ items, total, page, limit, hasMore }`.
   - Cada item trae resultado, estado nuevo, asesor y `firma` (solo `gf_nombre` y `gf_created_at`, nunca la imagen).
   - Un cliente inactivo también muestra su historial.
5. **Rastro.** Después de leer, `logger.info('[SALA_GESTIONES] homenaje_sala_id=… prosp_id=… usr_id=…')`. Sin nombres ni teléfonos, igual que `[SALA_ATENDER]`.

### Lo que no cambia

- El permiso de `GET /gestiones?prosp_id=` y de la ficha (`fueraDeAlcance`).
- La imagen de la firma (`GET /gestiones/:id/firma`) sigue saliendo solo para quien tiene al cliente en su alcance. Desde Salas no se pide.

## Parte 2 · GenFlow

### `src/api/salasApi.js`

```js
gestiones: (id, params = {}) => api.get(`/salas/homenajes/${id}/gestiones`, { params }).then(r => r.data)
```

### `src/views/prenecesidad/SalasVelacion.vue`

- **Dónde aparece el botón.** Cada tarjeta con `h.cliente` (etiqueta "Tu cliente…" o "Cliente de…") muestra **"Ver gestiones"** (`data-testid="btn-gestiones-<id>"`, `variant="secondary"`, `size="sm"`), al lado de "Abrir ficha" o "Registrar visita".
- **Quién lo ve.** Todo el que ve la tarjeta, aunque no tenga `puede_atender`. El supervisor no tiene botones de acción, pero sí ve este.
- **Sin cliente.** En una tarjeta "Sin atender" el botón no aparece.
- **La fila de botones.** Se muestra si `h.puede_atender || h.cliente`. Los botones actuales siguen bajo `h.puede_atender`, sin cambios.
- **Al pulsarlo.** Se guarda la tarjeta en `viendoGestiones` y se abre `GestionesSalaModal` con `:homenaje` y `:etiqueta="etiqueta(h)"`.
- **Cuando la ventana pide recargar** (evento `recargar`), se cierra y se llama a `cargar()`.

### `src/components/salas/GestionesSalaModal.vue` (nuevo)

- **Props:** `open` (Boolean), `homenaje` (Object o null) y `etiqueta` (String).
- **Emite:** `close` y `recargar`.
- **Marco.** Usa `BaseModal` con el título "Gestiones del cliente". Debajo del título va el nombre del contratante (`homenaje.contratante_nombre`, o "Sin nombre registrado") y la etiqueta.
- **Al abrirse** (`open` pasa a true), vacía la lista y pide la página 1 con `limit` 20.
- **Lista.** Usa `HistorialItem` con `:con-ver-firma="false"`, en el orden en que llega (más reciente primero).
- **"Cargar más".** Va al final mientras `hasMore`. Pide la página siguiente y la agrega al final de la lista.
- **Mientras carga la página 1:** "Cargando gestiones…".
- **Sin gestiones:** "Este cliente todavía no tiene gestiones".
- **Códigos que recargan.** Con `HOMENAJE_CERRADO`, `HOMENAJE_NO_ENCONTRADO` o `SIN_ATENDER` hace `toast.warning(extract(e))` y emite `recargar`. Son los mismos códigos de `CODIGOS_RECARGA` en `SalasVelacion`.
- **Otro error:** muestra dentro de la ventana el mensaje (`extract(e)`) y un botón **"Reintentar"**, que vuelve a pedir la misma página. Las gestiones que ya se cargaron se quedan.
- **Respuestas atrasadas.** Si la ventana se cierra o se abre con otra sala mientras llega una respuesta, esa respuesta se descarta: solo se aplica la del último pedido, con el patrón de `pedidoServicios`.

### `src/components/common/HistorialItem.vue`

- **Prop nueva:** `conVerFirma` (Boolean, `true` por omisión).
- **Con `false`:** se ve "✍️ Firmada por …", pero no el botón "Ver firma" ni el `VerFirmaModal`.
- **La ficha** usa el valor por omisión y no cambia.

## Pruebas

**Backend (Jest), `salas.service.historialCliente` y la ruta:**

- Sin acceso al área de Prenecesidad responde 403.
- Homenaje inexistente responde 404.
- Homenaje terminado responde 409 `HOMENAJE_CERRADO`.
- Sala sin cliente vinculado responde 409 `SIN_ATENDER`.
- Con cliente:
  - Llama a `gestiones.historial` con el `prosp_id` del vínculo, la página y el límite.
  - Devuelve su resultado tal cual.
- El log `[SALA_GESTIONES]` lleva solo los ids.
- La validación:
  - Sin `page` ni `limit` toma 1 y 20.
  - `limit` 51 o `page` 0 responden 422.

**GenFlow (Vitest):**

- `SalasVelacion`:
  - El botón aparece en las tarjetas con cliente, propio o ajeno, y no en las "Sin atender".
  - Aparece también con `puede_atender: false`.
- `GestionesSalaModal`:
  - Al abrir pide la página 1 y pinta las gestiones.
  - "Cargar más" pide la página 2 y agrega al final.
  - Sin gestiones muestra el mensaje.
  - Cada uno de los tres códigos que recargan avisa y emite `recargar`.
  - Con otro error muestra "Reintentar", y al pulsarlo vuelve a pedir.
  - Una respuesta que llega después de cerrar no se pinta.
- `HistorialItem`: con `con-ver-firma` en false no está `ver-firma`, pero sí `firmada-por`.

## Publicación

No hay migración.

1. Push del backend, después de revisar que `origin/main` sea ancestro. El usuario corre `deploy-mantix`.
2. Se publica GenFlow con `publicar-genflow.sh`.

Cada paso lleva el sí del usuario. El backend va primero: un GenFlow nuevo con el backend viejo recibiría 404 al pulsar el botón. Un GenFlow viejo con el backend nuevo no nota nada.

## Fuera de alcance

- Abrir la ficha de un cliente de otro asesor.
- Ver la imagen de la firma desde Salas.
- El historial de homenajes ya terminados.
- El detalle de productos vendidos.
