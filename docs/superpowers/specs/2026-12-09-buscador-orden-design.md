# Búsqueda por número de orden (contrato) en el buscador global — diseño

**Para qué:** que el buscador global de GenFlow (botón "Buscar" del menú lateral, ⌘K) encuentre al cliente escribiendo el número de orden (contrato) que tiene anotado en "Número de orden (contrato)", por ejemplo 42662.

**Decisiones del usuario (2026-12-09):**
- **Alcance:** solo clientes de GenFlow, es decir, los prospectos con ese número guardado en `prosp_orden_servicio` (spec 2026-12-01). No se consulta el ERP.
- **Coincidencia:** "que lo contenga", igual que nombre y teléfono. Escribir "4266" ya encuentra la orden 42662.
- **Enfoque B:** una consulta aparte para el número de orden. Sus resultados van primero en la lista.

## 1. Backend (`mantix-backend`)

### 1.1 `src/sv/services/buscador.service.js`

`buscar({ q, scope, limit })` mantiene la firma, la forma de la respuesta y el caso `q` de menos de 2 caracteres, que responde vacío sin consultar.

Agrega una tercera consulta, **prospectos por número de orden**, que corre en el mismo `Promise.all` que las de personas y prospectos por nombre:

- **Cuándo corre:** solo si `q` puede ser un número de orden.
  - El número es `q` sin espacios alrededor.
  - Debe tener al menos un dígito (ajuste de la revisión final, aprobado por el usuario). Así no corre en búsquedas por nombre o correo como "Ana".
  - Debe cumplir `SIN_ESPACIOS` y tener como máximo `MAX_ORDEN_SERVICIO` (20) caracteres. Las dos constantes vienen de `src/sv/utils/ordenServicio.js`.
  - Así, buscar "Ana Ruiz" no la dispara.
- **Consulta:** `SvProspecto.findAll`.
  - `where`: `buildScopeWhere(scope)` más `prosp_orden_servicio LIKE '%<número>%'`.
  - Mismos `include` que la consulta por nombre: `persona` (`required: true`, sin `where`), `estado` y `asesor` con `usr_id`, `usr_nombre`, `usr_apellido`.
  - `order`: primero `LENGTH(prosp_orden_servicio)` ascendente y luego `prosp_id` descendente. El número exacto es la coincidencia más corta posible, así que sale primero aunque haya otras que lo contengan. La columna va calificada con el modelo (`SvProspecto.prosp_orden_servicio`).
  - `limit`: el mismo `limit` del buscador.
- **Unión con los prospectos por nombre y teléfono** (ajuste de la revisión final, aprobado por el usuario), sin repetir `prosp_id` y hasta `limit` en total:
  1. Los de orden exacta: el número guardado es igual a lo escrito, sin distinguir mayúsculas, como el LIKE de MySQL.
  2. Los encontrados por nombre y teléfono.
  3. Los de orden parcial: el número solo contiene lo escrito.

  Así, quien escribe parte de un teléfono no queda tapado por órdenes que contienen esos dígitos.
- **Sin cambios:**
  - La consulta de personas y la de prospectos por nombre y teléfono.
  - La validación: `q` de mínimo 2 caracteres, `limit` entre 1 y 20 con 5 por omisión.
  - El controlador y la ruta `GET /buscar`.
- **Sin línea de log:** el buscador hoy no deja rastro y esto no lo cambia.

La respuesta sigue siendo `{ personas, prospectos, empresas: [], casos: [] }`.
- Cada prospecto ya trae `prosp_orden_servicio` porque `findAll` devuelve todas las columnas del modelo. Eso no cambia.
- Los comodines `%` y `_` que alguien escriba funcionan como hoy en nombre y teléfono, sin escapar.

### 1.2 Sin migración

No se agrega índice: con "que lo contenga" (`LIKE '%…%'`) un índice no ayuda. La tabla de prospectos, filtrada por el alcance de cada rol, es pequeña para recorrerla. Los 300 ms de espera del buscador evitan una consulta por cada tecla.

## 2. GenFlow (`crm-frontend`)

### 2.1 `src/components/crm/BusquedaGlobalModal.vue`

- En cada prospecto de la lista, la línea pequeña (teléfono · estado · asesor) suma "· Orden 42662" al final cuando `p.prosp_orden_servicio` tiene número.
  - Va en un `<span data-testid="orden-<prosp_id>">`.
  - Sin número (null o vacío), no se muestra nada.
  - La línea pasa a varios renglones si no cabe (`flex flex-wrap gap-x-2`), para que en el celular no se salga de la pantalla (ajuste de la revisión final).
- El texto de ayuda del campo pasa a "Nombre, teléfono, email, NIT, # orden, # caso...".
- Nada más cambia:
  - Al tocar un resultado se abre el cliente con `abrirProspecto`, como hoy.
  - La sección "Personas", la espera de 300 ms y el cierre con clic afuera siguen igual.

`buscadorApi` no cambia.

## 3. Pruebas

**Backend:** archivo nuevo `tests/buscador.service.test.js`. Simula los modelos y `buildScopeWhere`; no toca la base. Casos:
- Con "42662" corren dos consultas de prospectos.
  - La de orden lleva el `where` del alcance que devuelve `buildScopeWhere(scope)` más `prosp_orden_servicio LIKE '%42662%'`.
  - Lleva los `include` de persona, estado y asesor, el `order` por largo y luego `prosp_id` descendente, y el `limit`.
- La orden exacta va primero, luego nombre y teléfono, y al final las órdenes parciales.
- Las órdenes parciales no tapan a los encontrados por teléfono.
- La orden exacta se reconoce sin distinguir mayúsculas.
- Un prospecto que sale en las dos consultas aparece una sola vez.
- El total no pasa de `limit`.
- No consulta por orden cuando:
  - `q` no tiene dígitos, como "Ana";
  - `q` tiene un espacio por dentro, como "426 62";
  - `q` tiene más de 20 caracteres.
- Con espacios alrededor (" 42662 "), busca "42662".
- Con `q` de menos de 2 caracteres responde vacío sin consultar, como hoy.
- La consulta de personas no cambia.

**GenFlow:** archivo nuevo `src/components/crm/__tests__/BusquedaGlobalModal.spec.js`. Simula `buscadorApi` y usa temporizadores falsos para la espera de 300 ms. Casos:
- Un prospecto con número muestra "· Orden 42662" en su línea.
- Uno sin número (null o vacío) no muestra el `span`.
- El texto de ayuda incluye "# orden".
- Tocar un resultado emite `close` y abre el cliente.

## 4. Publicación

- Sin migración.
- Cualquier orden de publicación funciona: el backend de hoy ya devuelve `prosp_orden_servicio` en los resultados, y el GenFlow de hoy ignora el campo.
- Como siempre:
  1. Push del backend, revisando que `origin/main` sea ancestro.
  2. El usuario corre `deploy-mantix`.
  3. Publicar GenFlow con `publicar-genflow.sh`, incluida la revisión de `sw.js`.

## 5. Fuera de alcance

- Buscar órdenes del ERP que no estén anotadas en ningún cliente.
- Empresas y casos en el buscador.
- Un índice sobre `prosp_orden_servicio`.
- Buscar por número de orden en la sección "Personas", que no tiene ese dato.
