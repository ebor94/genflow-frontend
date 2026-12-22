# Cantidad de registros por día en las agendas — Diseño

Fecha: 2026-12-22. Pedido del usuario: "En /agenda y /prenec/agenda agregar la cantidad de registros que tiene en el día".

## 1. Objetivo

En `/agenda` (AgendaUnificada) y en `/prenec/agenda` (AgendaInteligente), cada día del calendario muestra cuántos registros tiene, y el encabezado del día elegido dice cuántos hay. Los dos números cuentan lo mismo que la lista del día.

## 2. Decisiones del usuario

- El número va **en el calendario y en el encabezado** del día.
- **Solo pendientes, en el calendario y en la lista**, y **la misma regla en las dos agendas**: un cliente cuyo estado es final no cuenta ni aparece en la agenda.
- Diseño aprobado por partes el 2026-12-22.

## 3. Backend (mantix-backend)

### 3.1 Qué es "pendiente"

Un prospecto con `prosp_estado_id IN (SELECT estado_id FROM sv_cfg_estados_gestion WHERE estado_es_final = 0)`. Es la misma regla que ya usan `prospectos.agendaMes` (el calendario de `/prenec/agenda`) y `applyFiltroRapido` en `src/sv/services/prospectos.service.js`. `prosp_activo = 1` y el alcance del usuario siguen como están.

### 3.2 `/agenda`: `src/sv/services/agenda.service.js`

- `listarDia` y `listarMes`: el `whereProsp` de los prospectos agrega `prosp_estado_id: { [Op.in]: <estados no finales> }`.
- Los eventos manuales (`sv_org_eventos_agenda`) no cambian: se cuentan y se listan como hoy.
- `listarSemana` no cambia (fuera de alcance, ver 7).
- La respuesta no cambia de forma: `listarMes` sigue devolviendo `{ 'YYYY-MM-DD': { gestiones, eventos, total } }` y `listarDia` `{ gestiones, eventos }`.

### 3.3 `/prenec/agenda`: filtro nuevo en la lista de prospectos

- `src/sv/validations/crm.validation.js`, esquema `prospectos.list` (query): `solo_pendientes: Joi.boolean()`.
- `prospectos.service.list`: si `filtros.solo_pendientes` es `true` (o el texto `'true'`), agrega la condición de 3.1 **sin pisar** otro filtro de estado: va en `where[Op.and]` (se suma a lo que ya haya), no en `where.prosp_estado_id`.
- Sin el parámetro, la lista se comporta exactamente como hoy. Solo AgendaInteligente lo manda.
- `prospectos.agendaMes` no cambia: ya cuenta solo pendientes.

## 4. GenFlow (crm-frontend)

### 4.1 `src/components/common/MiniCalendar.vue`

- Prop nueva `conCantidad` (Boolean, por defecto `false`). Con `false` el calendario se ve **exactamente como hoy** (los puntos). Así queda el de Fidelización (`/fideliz/calendario`), que no la activa.
- Con `true`, el día que tiene `total > 0` muestra, en lugar del punto y en la misma esquina, `<span data-testid="dia-cantidad">` con el número (`total`; si pasa de 99, "99+"), en letra pequeña y en negrilla, y con `title` "N registros" ("1 registro" si es uno).
- Color del número: rojo (`text-danger`) si `vencidas > 0`; si no, el `color` que traiga el día (estilo en línea); si no trae, dorado (`text-gold`).

### 4.2 `/agenda`: `src/views/comun/AgendaUnificada.vue`

- `<MiniCalendar con-cantidad …>`.
- `itemsCalendar` agrega `vencidas`: las `gestiones` del día si el día es anterior a `hoy` (el `diaLocal()` que ya existe en la vista); si no, 0. `color`: morado (`#9333ea`) si el día tiene eventos; si no, ninguno, y MiniCalendar usa `text-gold`, el verde de la leyenda "Gestiones" (decisión del usuario en la revisión final: antes iba `#C8902A`, ámbar, que no coincidía con la leyenda). Así la leyenda "Eventos / Gestiones" por fin se ve en el calendario.
- Encabezado del día: después de la fecha, `<span data-testid="dia-total">· N registros</span>` ("· 1 registro"), con N = gestiones del día + eventos del día. No sale mientras carga ni si N es 0 (ya sale "Nada agendado para este día.").

### 4.3 `/prenec/agenda`: `src/views/prenecesidad/AgendaInteligente.vue`

- `<MiniCalendar con-cantidad …>`.
- `cargarDia` manda `solo_pendientes: true` en `store.fetchList` (con lo que ya manda: área, fecha, página 1, límite 50).
- Encabezado: `<span data-testid="dia-total">· N registros</span>` con N = `store.total` (el total real, aunque la lista traiga 50). No sale mientras carga ni si N es 0.
- Si `store.total` es mayor que lo que trae la lista, debajo de la lista: `<p data-testid="dia-mostrando">Se muestran 50 de 63</p>` (con los números reales).

### 4.4 Textos exactos

"N registros", "1 registro", "99+", "Se muestran X de Y". El formato de la fecha del encabezado no cambia en ninguna de las dos vistas.

## 5. Orden de publicación y compatibilidad

- Sin migración.
- Primero el backend, después GenFlow.
- Backend nuevo con GenFlow viejo: `/agenda` deja de mostrar y de contar los clientes cerrados desde el despliegue; `/prenec/agenda` sigue igual hasta publicar GenFlow.
- GenFlow nuevo con backend viejo: el validador quita los parámetros que no conoce (`stripUnknown`), así que `solo_pendientes` se ignora y la lista sale como hoy; los números se ven igual. Nada se rompe.

## 6. Pruebas

Backend (jest, con los modelos simulados, nunca contra la base):
- `listarDia` y `listarMes` piden los prospectos con la condición de estados no finales; los eventos no la llevan.
- `list` con `solo_pendientes: true` agrega la condición en `Op.and` y conserva `estado_id` si también llega; sin el parámetro, el `where` no cambia.
- El esquema acepta `solo_pendientes` y lo convierte a booleano.

GenFlow (Vitest):
- MiniCalendar sin `conCantidad`: puntos como hoy, sin `dia-cantidad`. Con `conCantidad`: número, "99+", colores (rojo con vencidas, el `color` del día, dorado por defecto), `title`.
- AgendaUnificada: el calendario recibe `vencidas` y `color`; encabezado con "· N registros" / "· 1 registro" y sin número cuando no hay nada.
- AgendaInteligente: `fetchList` con `solo_pendientes: true`; encabezado con `store.total`; "Se muestran X de Y" solo cuando el total pasa lo mostrado.

## 7. Fuera de alcance

- La vista semanal de seguimiento (`AgendaSeguimientoView`, `/agenda/semana`, `listarSemana`): sigue contando como hoy.
- El calendario de Fidelización: no cambia.
- Las demás pantallas que usan la lista de prospectos (buscador, mis clientes, panel del día): no mandan `solo_pendientes` y no cambian.
- El límite de 50 de la lista del día en `/prenec/agenda`: se queda; solo se avisa cuántos se muestran.

## 8. Restricciones

- Ni nombres ni teléfonos en logs; no se agregan logs.
- No arrancar `server.js` ni conectarse a la base compartida; las pruebas simulan todo.
- Backend y GenFlow en sus ramas `feat/agenda-cantidad`; nada a `main` ni a producción sin el sí del usuario por cada paso.
