# Datos del servicio en las salas de velación — diseño

Fecha: 2026-11-30. Estado: aprobado con el usuario.

Es el tercero de los cuatro bloques que pidió la reunión de pruebas de Prenecesidad. Los dos primeros (ajustes rápidos y edición de los datos del cliente) ya están publicados. Falta el cuarto: la firma en la gestión presencial.

**Para qué:** que cada tarjeta de `/prenec/salas` muestre el plan, las exequias, el destino final y las observaciones del servicio, para que el asesor llegue a la sala sabiendo qué contrató la familia.

**Decisiones del usuario:**
- **Tipo de plan: "los dos".** El convenio del ERP y el tipo de servicio del ERP, cada uno con su etiqueta.
- **Exequias:** las de H360; si H360 no tiene ninguna para ese servicio, las del ERP.
- **Observaciones:** las de la orden de servicio del ERP.
- **Destino final:** tipo y lugar, por ejemplo "Inhumación — Jardines Los Olivos".

**Viabilidad de `GET /api/h360/duelo/gestion/:orden`: no sirve para esto.**
- Exige el rol `psicologia` o `admin`, que los asesores no tienen.
- Trae datos del acompañamiento psicológico, que el asesor no debe ver.
- No trae exequias, destino final ni observaciones de la orden.

Lo que sí sirve es lo que esa ruta usa por dentro: la conexión de H360 al ERP Karingsoft (`h360/services/karingsoft.service.js`).

**Enfoque elegido (C):**
- La lista sale como hoy.
- Un instante después, una sola petición nueva trae los datos del servicio de todos los homenajes en curso.
- Si el ERP falla, las tarjetas siguen sirviendo para atender y registrar visitas.

## 1. Backend

Código en `mantix-backend`, worktree `.wt/mantix-backend-salas-erp`, rama `feat/salas-datos-erp`, desde origin/main 8866a60.

Nada de este bloque escribe: ni en el ERP, ni en las tablas de H360, ni en las de sv. **No hay migración.**

### 1.1 Ruta nueva: `GET /api/sv/salas/homenajes/servicios`

- **Dónde se declara:** en `src/sv/routes/salas.routes.js`, **antes** de `GET /homenajes/:id`. Si va después, Express la toma como `/homenajes/:id` con id `servicios` y responde 404 `HOMENAJE_NO_ENCONTRADO`.
- **Controlador:** `salas.controller.servicios`, con el mismo manejo de errores que `listar`: un `SalaError` se responde con su código y lo demás va a `next(e)`.
- **Permiso:** el mismo de la lista, `catalogos()` + `exigirAcceso(user, cat)`. Cualquiera con acceso a Prenecesidad la usa; fuera del área responde 403 `FORBIDDEN` "Fuera de tu área".
- **Alcance:** los mismos homenajes en curso que la lista (`repo.listarEnCurso()`). No recibe ids desde la pantalla.
- **Respuesta** (`ok(res, data)`, es decir `{ success: true, data }`):

```
data = {
  erp_error: null | 'No se pudieron leer los datos del ERP.',
  servicios: {
    '<homenaje_id>': {
      tipo_servicio: string | null,
      convenio: string | null,
      destino_final: { tipo: string | null, lugar: string | null } | null,
      observaciones: string | null,
      exequias: [{ origen: 'H360' | 'ERP', tipo: string, fecha: 'YYYY-MM-DD' | null, hora: string, lugar: string | null }]
    }
  }
}
```

  - Hay una entrada por cada homenaje en curso, aunque no tenga datos. En ese caso los campos van en `null` y `exequias` en `[]`.
  - Los textos vacíos o hechos solo de espacios se entregan como `null`.
  - `hora` es `''` cuando no hay hora.

### 1.2 Repositorio de homenajes (`src/sv/services/homenajesSala.repo.js`)

- `SELECT_HOMENAJE` agrega `h.asistencia_id`. La lista que ya existe la recibe también; la pantalla no la usa.
- Función nueva `exequiasDe(asistenciaIds)`:
  - Con la lista vacía devuelve `[]` sin consultar.
  - Consulta, con `sequelize.query` y `QueryTypes.SELECT`, solo SELECT:

```sql
SELECT e.asistencia_id, e.tipo,
       DATE_FORMAT(e.fecha, '%Y-%m-%d') AS fecha,
       TIME_FORMAT(e.hora, '%H:%i')     AS hora,
       e.lugar, e.parroquia
  FROM exequias e
 WHERE e.asistencia_id IN (:ids)
   AND e.estado <> 'CANCELADA'
 ORDER BY e.fecha IS NULL, e.fecha, e.hora IS NULL, e.hora, e.id
```

  - La fecha y la hora salen como texto desde MySQL. Con el `typeCast` de `config/database.js`, un `DATE` llegaría como `Date` y se correría de día.

### 1.3 Lectura del ERP: `resumenServicios(contratos)` en `src/h360/services/karingsoft.service.js`

Función nueva, exportada junto a las que ya existen. Usa la misma conexión (`obtenerPool()`), con el mismo tope de 15 s para conectar y 20 s por consulta. Todos los parámetros se atan con `parametrosDe`, como en `buscarOrdenes`.

**Entrada:** una lista de números de contrato tal como están en `asistencias.contrato`.
- Se recortan los espacios y se descartan los vacíos y los repetidos.
- Los que tengan más de 20 caracteres (`MAX_CONTRATO`) se descartan sin error: ninguna orden del ERP tiene un número así, y uno solo no debe tumbar la lectura de todos.
- Si no queda ninguno, devuelve un objeto vacío **sin pedir la conexión**.
- Tope: `TOPE_RESUMEN = 200`, el mismo `LIMIT` de la lista. Con más contratos válidos lanza `malUso` antes de conectar.

**Una sola consulta** para todos los contratos:
- `salas_ordenes_view o` con `o.tipo_documento = 50` y `o.orden_servicio IN (@p_c0, @p_c1, …)`, un parámetro VarChar(20) por contrato.
- Columnas:
  - `RTRIM(o.descripcion_tipos_servicio)` → tipo de servicio;
  - `RTRIM(o.descripcion_convenio)` → convenio;
  - `o.inhumacion` → código del destino;
  - `o.observaciones` → observaciones. Se lee tal cual, como en la consulta de la orden de H360, y los espacios se quitan en Node. Si la columna fuera `text`/`ntext`, `LTRIM`/`RTRIM` harían fallar el resumen entero. Lo decidió el usuario el 2026-11-30.
- **Exequia del ERP:** `OUTER APPLY` con `TOP 1` sobre `salas_ordenes_detalle` del servicio `'170'`, ordenado por `d.fecha, d.contador`, con el tercero (`LEFT JOIN terceros t ON t.compania = 1 AND CAST(t.tercero AS varchar(30)) = d.tercero`). Da:
  - la iglesia (`RTRIM(t.nombre)`);
  - la fecha como texto `CONVERT(varchar(10), d.fecha, 23)`;
  - la hora cruda, que es lo que está antes del `-` en `d.observacion`, igual que en el R-34.
- **Lugar del destino final:** `OUTER APPLY` con `TOP 1` sobre el detalle con `s.servicio_categoria = 4 AND d.servicio <> '104'`, ordenado por `CASE WHEN t.nombre IS NOT NULL THEN 0 ELSE 1 END, d.contador`. Es la misma elección que hace la licencia de inhumación.
  - El lugar es la misma expresión que usa la licencia: los cementerios propios por su nombre fijo ("JARDINES LOS OLIVOS", "JARDINES LA ESPERANZA", "JARDINES DE PAMPLONA") y si no, el proveedor o el nombre del servicio.
  - Esa expresión se saca a una constante que usan las dos consultas, para no duplicarla. La licencia queda con el mismo SQL de hoy.
  - Para eso, el `OUTER APPLY` nuevo se llama `df` y expone las columnas con los mismos nombres que en la licencia: `servicio_desc` (`s.descripcion`) y `tercero_nombre` (`RTRIM(t.nombre)`).

**Salida:** un objeto cuya clave es el contrato, tomado de `orden_servicio` con los espacios recortados.
- Si el ERP devuelve dos filas para el mismo contrato, se usa la primera.
- Cada entrada trae:
  - `tipo_servicio`, `convenio` y `observaciones`, con `''` convertido en `null`;
  - `destino_final: { tipo, lugar }`:
    - `tipo` traduce el código, sin espacios, así: `I` → `Inhumación`, `C` → `Cremación` y `T` → `Traslado`;
    - otro código no vacío pasa tal cual;
    - es `null` si no hay ni tipo ni lugar;
  - `exequia: { fecha, hora, lugar } | null`, con la hora pasada por `normalizarHora`. Es `null` si el detalle no tiene el servicio 170.
- Un contrato que el ERP no conoce no aparece en la salida.

### 1.4 Armado: `servicios(user)` en `salas.service.js`, con la combinación en un módulo aparte

`salas.service.servicios(user)`:
1. `catalogos()` y `exigirAcceso(user, cat)`.
2. `repo.listarEnCurso()`.
3. Le pasa los homenajes a `datosServicio.armar(homenajes)` (archivo nuevo `src/sv/services/datosServicio.js`) y devuelve lo que este arma.

`datosServicio.armar(homenajes)`:
- Pide en paralelo las exequias de H360 (`repo.exequiasDe` con los `asistencia_id` no nulos) y el resumen del ERP (`karingsoft.resumenServicios` con los contratos).
- **Exequias de H360:** van primero, en el orden de la consulta.
  - `tipo`: `EXEQUIA` → `Exequia`, `CEREMONIA` → `Ceremonia`; otro valor pasa tal cual.
  - `lugar`: la parroquia, o el lugar si no hay parroquia.
  - `hora`: `normalizarHora` sobre `HH:MM` (`14:30` → `2:30 PM`); sin hora, `''`.
  - `origen: 'H360'`.
- **Exequia del ERP:** solo si ese homenaje no tiene ninguna en H360. Va con `origen: 'ERP'` y `tipo: 'Exequia'`.
- Un homenaje sin contrato no consulta el ERP, pero sí lleva sus exequias de H360.
- **Si el ERP falla:**
  - Cubre el ERP no configurado (`configurado()` falso, sin intentar conectar), la conexión caída, el tiempo agotado y un error de SQL.
  - `erp_error` queda en `'No se pudieron leer los datos del ERP.'`.
  - Los campos del ERP van en `null` y las exequias de H360 se entregan igual.
  - La respuesta sigue siendo 200.
  - Se registra con `logger.warn` si no está configurado y con `logger.error` con el mensaje del error si falló. No se registran nombres ni teléfonos.
- **Si falla la consulta de exequias de H360** (la base propia), el error sube y la ruta responde 500, como cualquier otra lectura de la base.

## 2. GenFlow (pantalla de salas)

Código en `crm-frontend`, worktree `.wt/crm-frontend-salas-erp`, rama `feat/salas-datos-erp`, desde main eb46ea6.

### 2.1 API (`src/api/salasApi.js`)

- `servicios: () => api.get('/salas/homenajes/servicios').then(r => r.data)`.

### 2.2 Componente nuevo `src/components/salas/DatosServicio.vue`

Props:
- `servicio`: el objeto de un homenaje, o `null`.
- `cargando`: booleano.

Qué muestra:
- **Cargando** (`cargando` y `servicio === null`): "Cargando datos del servicio…".
- **Sin información** (`servicio === null` y no carga): nada. Es el caso en que la petición falló, y el aviso de arriba lo explica.
- **Con datos:** filas en texto pequeño, cada una con su etiqueta. Las filas sin dato no se muestran.
  - **Convenio.**
  - **Tipo de servicio.**
  - **Exequias:** una línea por exequia.
    - Formato: tipo · fecha · hora · lugar, omitiendo las partes vacías.
    - La fecha dice "hoy" o "mañana" cuando corresponde. Si no, va con dayjs en español, `ddd D MMM`: `2026-12-04` → "vie. 4 dic".
    - Las de origen ERP terminan con "(ERP)".
  - **Destino final:** "tipo — lugar". Si falta una de las dos partes, se muestra la que haya.
  - **Observaciones:** con los saltos de línea respetados (`whitespace-pre-line`).
    - Si el texto pasa de 160 caracteres o de 3 líneas, se recorta a 3 líneas (`line-clamp-3`) y aparece el botón "Ver más". Abierto dice "Ver menos". El botón lleva `aria-expanded`.
- **Objeto sin ningún dato** (todo `null` y sin exequias): "Sin datos del servicio".

### 2.3 Pantalla `src/views/prenecesidad/SalasVelacion.vue`

- **Lugar en la tarjeta:** `DatosServicio` va entre la línea "Contrato …" y la del contratante.
- **Estado nuevo:** `servicios` (objeto por id de homenaje), `cargandoServicios` y `avisoServicios` (texto o `null`).
- **Carga:**
  - `cargar()` trae la lista como hoy.
  - Si la lista llegó bien, llama a `cargarServicios()` sin esperarla: la lista ya se ve.
  - Si la lista falla, no se piden los datos del servicio.
- **`cargarServicios()`:**
  - Lleva un contador de peticiones: solo aplica la respuesta de la última, para que una respuesta vieja no pise una nueva.
  - Al recargar, los datos anteriores se mantienen hasta que llegan los nuevos. Así la tarjeta no parpadea después de atender o registrar una visita.
  - "Cargando datos del servicio…" solo sale en las tarjetas que aún no tienen datos.
  - Si la respuesta trae `erp_error`, `avisoServicios` queda en "No se pudieron leer los datos del ERP. Las exequias de H360 sí se muestran.".
  - Si la petición falla entera (red, 4xx, 5xx), `avisoServicios` queda en "No se pudieron cargar los datos del servicio." y los datos anteriores se conservan.
  - No hay toast en ningún caso.
- **Aviso:** uno solo, arriba de la lista, con `role="status"`, el texto de `avisoServicios` y un botón "Reintentar" que llama solo a `cargarServicios()`.
- **Lo que no cambia:** atender, abrir ficha, registrar visita, las etiquetas y "Recargar" funcionan igual, haya o no datos del servicio.
- **Celular:** la tarjeta sigue en una columna, los textos se ajustan sin desbordar y las observaciones largas se recortan.

## 3. Pruebas

### Backend (Jest)

- **`src/h360/services/__tests__/karingsoft.resumen.test.js`** (nuevo). Usa el mismo doble de `mssql` que `karingsoft.duelo.test.js`, sin conectar al ERP. Cubre:
  - El WHERE tiene `tipo_documento = 50` y `orden_servicio IN (...)`.
  - Cada parámetro que nombra el SQL está atado, y al revés.
  - Cada contrato va como VarChar(20).
  - Los contratos vacíos, repetidos o de más de 20 caracteres no se atan.
  - Sin contratos válidos no se pide la conexión.
  - Con más de 200 contratos lanza `malUso` antes de conectar.
  - I/C/T se traducen y un código desconocido pasa tal cual.
  - Un destino sin tipo ni lugar es `null`.
  - La hora sale normalizada (`230PM-LVZ087` → `2:30 PM`) y sin servicio 170 `exequia` es `null`.
  - Dos filas del mismo contrato dejan la primera.
  - Los textos vacíos son `null`.
  - La consulta de la licencia sigue teniendo la expresión del lugar.
- **`tests/salas.service.test.js`:**
  - `servicios` responde 403 fuera del área.
  - Arma una entrada por homenaje.
  - Las exequias de H360 van primero; la del ERP solo cuando H360 no tiene ninguna.
  - Un homenaje sin contrato no manda su contrato al ERP.
  - Con el ERP sin configurar o lanzando un error: `erp_error`, el log y las exequias de H360 se conservan.
  - `14:30` → `2:30 PM`, sin hora → `''`, y parroquia antes que lugar.
- **`tests/salas.routes.test.js`:**
  - `GET /homenajes/servicios` llega al controlador nuevo y no a `/homenajes/:id`.
  - Responde 403 con su código.
- **`tests/homenajesSala.repo.test.js`:**
  - El SELECT incluye `h.asistencia_id`.
  - `exequiasDe([])` no consulta.
  - La consulta excluye `CANCELADA`, formatea fecha y hora como texto y ordena por fecha y hora.

### GenFlow (Vitest)

- **`src/components/salas/__tests__/DatosServicio.spec.js`** (nuevo):
  - Muestra las filas con dato y oculta las vacías.
  - "Sin datos del servicio" con el objeto vacío; nada con `null`; "Cargando…" con `cargando`.
  - "hoy" y "mañana" con una fecha fija (`vi.setSystemTime`), y la fecha corta en otro día.
  - Marca "(ERP)".
  - Destino con las dos partes y con una sola.
  - "Ver más" / "Ver menos" cambia `aria-expanded`, y no aparece con un texto corto.
- **`src/views/prenecesidad/__tests__/SalasVelacion.spec.js`:**
  - Pide los datos del servicio después de la lista y no los pide si la lista falló.
  - Muestra "Cargando datos del servicio…" mientras tanto.
  - Una respuesta vieja no pisa a la nueva.
  - Con `erp_error` sale el aviso, y "Reintentar" llama solo a `servicios`.
  - Si falla la petición entera, sale su aviso y se conservan los datos anteriores.
  - Atender y registrar visita siguen funcionando con el aviso visible.

### Verificación antes de publicar (la hago yo)

- **Docker:** MySQL con las tablas de H360 que se leen (`homenajes_sala`, `asistencias`, `salas_velacion`, `sedes`, `exequias` con las columnas que usa H360) y las de sv. Se corren:
  - la consulta real de exequias, con estados y horas variados;
  - la ruta completa con el ERP sin configurar. Debe dar `erp_error` y las exequias de H360.
- **La consulta del ERP no se corre desde aquí:** el ERP es de producción y de otro sistema. Por eso las pruebas revisan su forma con detalle.
  - Si en producción tuviera un error, la pantalla muestra el aviso, el log guarda el detalle y lo demás sigue funcionando.
  - Opcional: si el usuario tiene un cliente SQL con lectura al ERP, se le entrega la consulta en un archivo para correrla antes con un contrato conocido.

## 4. Publicación

Con el sí del usuario en cada paso. Sin migración.

1. **Backend:**
   - Se sube `feat/salas-datos-erp` a origin/main después de verificar que origin/main sigue siendo su ancestro.
   - El usuario corre `deploy-mantix`.
2. **GenFlow:**
   - Se hace merge `--ff-only` a main.
   - Build, comparación del `.htaccess`, respaldo en `~/respaldos/genflow-<fecha>`, `publicar-genflow.sh` y paridad de los assets y del index en los dos hosts.
3. **Prueba del usuario:**
   - Abrir /prenec/salas y comparar un servicio con el detalle de su asistencia en H360, que muestra el mismo tipo de servicio, convenio, destino final y observaciones del ERP, y con sus exequias.

**Orden:** backend y después GenFlow. Al revés no rompe nada: la ruta daría 404, la pantalla mostraría "No se pudieron cargar los datos del servicio." y las tarjetas seguirían funcionando.

## 5. Fuera de alcance

- Mostrar los datos del servicio en la ficha del cliente o en otras pantallas.
- Los datos de duelo o de psicología.
- Actualización automática periódica de la pantalla.
- Escribir o corregir algo del servicio desde GenFlow: se corrige en H360 o en el ERP.
- El destino final que H360 guarda en `exequias.destino_final`: el usuario eligió el de la orden del ERP.
