# Firma del cliente en las gestiones presenciales — diseño

Fecha: 2026-11-30. Estado: aprobado con el usuario.

> **Reemplazado en parte (2026-12-01):** `reglasCanal` ya devuelve solo `{ exigeFirma }` y el 422 de WhatsApp desapareció: WhatsApp vale en todas las áreas. Ver `2026-12-01-whatsapp-todas-las-areas-design.md`.

Es el cuarto y último bloque que pidió la reunión de pruebas de Prenecesidad ("Firma del cliente para cuando la gestión es presencial"). Los otros tres, y el canal WhatsApp, ya están publicados.

**Para qué:** dejar constancia de que el asesor sí visitó al cliente. El supervisor puede comprobar las visitas presenciales.

**Decisiones del usuario:**
- **Qué respalda la firma:** la constancia de la visita. No es una autorización de datos ni la aceptación de una propuesta.
- **Obligatoria siempre:** sin firma no se registra una gestión presencial. Si el cliente no quiere firmar, el asesor la registra con otro canal.
- **Dónde se pide:** solo en el canal Presencial de Registrar gestión, para clientes de Prenecesidad. No se pide en la visita en sala, ni en las otras áreas, ni en PAP.
- **Quién firma:** el cliente u otra persona. Se guarda el nombre de quien firma, que viene lleno con el del cliente y se puede cambiar.
- **Quién la ve:** quien ya puede ver el historial del cliente.
- **Enfoque A:**
  - La firma viaja en la misma petición que la gestión y se guarda en la misma transacción, en una tabla propia.
  - El historial solo dice que hay firma.
  - La imagen se pide aparte.

**Patrón de la casa:** H360 ya captura firmas con un lienzo propio (`homenajes360-frontend/src/components/FirmaCanvas.vue`) y las guarda como imagen en la base (`homenaje_sala_visitas.firma_familiar`, LONGTEXT). Aquí se guarda igual, como data URL en la base, pero en una tabla aparte para no cargar las consultas de gestiones.

## 1. Backend

Código en `mantix-backend`, worktree `.wt/mantix-backend-firma`, rama `feat/firma-presencial`, desde origin/main 070f4e5.

### 1.1 Migración `src/sv/migrations/031_gestiones_firmas.sql`

Idempotente. Debe correr **antes** de desplegar el backend.

```sql
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS sv_crm_gestiones_firmas (
  gf_gest_id     BIGINT       NOT NULL PRIMARY KEY,
  gf_imagen      MEDIUMTEXT   NOT NULL,
  gf_nombre      VARCHAR(150) NOT NULL,
  gf_created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_gf_gestion FOREIGN KEY (gf_gest_id) REFERENCES sv_crm_gestiones(gest_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT 'SerVentas: firma del cliente como constancia de la visita presencial (inmutable)';
```

- `gf_gest_id` es `BIGINT` porque `sv_crm_gestiones.gest_id` es `BIGINT`.
- `gf_imagen` guarda la data URL completa (`data:image/png;base64,…`).
- Hay una sola firma por gestión.
- No hay rutas para cambiar ni borrar firmas, igual que con las gestiones.

### 1.2 Modelo

- `src/sv/models/GestionFirma.js` define `SvGestionFirma`: tabla `sv_crm_gestiones_firmas`, `createdAt: 'gf_created_at'` y `updatedAt: false`.
- Se registra en `src/sv/models/index.js` con dos asociaciones:
  - `SvGestion.hasOne(SvGestionFirma, { as: 'firma', foreignKey: 'gf_gest_id' })`;
  - `SvGestionFirma.belongsTo(SvGestion, { as: 'gestion', foreignKey: 'gf_gest_id' })`.

### 1.3 Validación (`src/sv/validations/crm.validation.js`, schema `gestiones.create`)

Campo nuevo opcional `firma`:

```js
firma: Joi.object({
  imagen: Joi.string().max(300000).pattern(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/).custom(esPng).required(),
  nombre: Joi.string().trim().min(2).max(150).required()
})
```

- `esPng` decodifica el base64 y exige que empiece por los ocho bytes de un PNG (`89 50 4E 47 0D 0A 1A 0A`). Si no, da `any.invalid`.
- Los errores salen como hoy: 422 "Datos inválidos", con el campo en `errors`.

### 1.4 Regla por canal y área

- `canalPermitido(canal, areaId)` pasa a ser `reglasCanal(canal, areaId) → Promise<{ permitido: boolean, exigeFirma: boolean }>`, en `src/sv/services/gestiones.service.js`.
- **Cuándo consulta el área:** solo si el canal es `'whatsapp'` o `'presencial'`, con una sola consulta (`SvArea.findByPk(areaId, { attributes: ['area_codigo'] })`). Para otros canales devuelve `{ permitido: true, exigeFirma: false }` sin consultar.
- **Qué devuelve:**
  - WhatsApp: `permitido` solo si el área es PRENEC, igual que hoy; `exigeFirma` falso.
  - Presencial: `permitido` verdadero; `exigeFirma` solo si el área es PRENEC.
  - Un área que no existe da `{ permitido: false, exigeFirma: false }` para WhatsApp y `{ permitido: true, exigeFirma: false }` para presencial.
- **Constantes:** `CANAL_WHATSAPP = 'whatsapp'` y `CANAL_PRESENCIAL = 'presencial'`.
- `canalPermitido` desaparece. Todas las pruebas que simulan el servicio de gestiones se actualizan a `reglasCanal`, que devuelve por defecto `{ permitido: true, exigeFirma: false }`. Hoy esas pruebas son `tests/gestiones.routes.test.js` y `tests/validacionesFecha.test.js`; `tests/salas.service.test.js` solo simula `crear`.

### 1.5 `POST /api/sv/gestiones` (`gestiones.controller.create`)

Orden de las respuestas:
1. Validación del cuerpo (422 "Datos inválidos").
2. Prospecto que no existe (404) o fuera de tu alcance (403).
3. `reglasCanal(req.body.gest_canal, p.prosp_area_id)`:
   - Si `!permitido`: 422 `VALIDATION_ERROR` "El canal WhatsApp solo está disponible en Prenecesidad", como hoy.
   - Si `exigeFirma` y no llegó `firma`: 422 `VALIDATION_ERROR` "La gestión presencial en Prenecesidad requiere la firma del cliente. Si no ves el recuadro para firmar, cierra GenFlow y vuelve a abrirlo." (revisión final: en la práctica solo lo ven las versiones viejas de GenFlow).
   - Si llegó `firma` y `!exigeFirma`: se borra del cuerpo antes de crear y no se guarda.
4. `gestiones.crear(req.body, req.user.usr_id)`.

### 1.6 Servicio (`gestiones.service.crear`)

- Dentro de la transacción que ya existe, justo después de `SvGestion.create`: si `payload.firma`, `SvGestionFirma.create({ gf_gest_id: gest.gest_id, gf_imagen: payload.firma.imagen, gf_nombre: payload.firma.nombre }, { transaction: t })`.
- Si la firma falla, la transacción se deshace como cualquier otra falla del servicio y no queda la gestión.
- Ni la imagen ni el nombre se escriben en el log.

### 1.7 Historial (`gestiones.service.historial`)

- Suma `{ model: SvGestionFirma, as: 'firma', attributes: ['gf_nombre', 'gf_created_at'] }` al `include`.
- Cada gestión trae `firma` con nombre y fecha, o `null`. Nunca trae la imagen.

### 1.8 Ruta nueva `GET /api/sv/gestiones/:id/firma`

- `router.get('/:id/firma', ctrl.firma)` en `gestiones.routes.js`. No choca con `/resumen-dia`, que no lleva un segundo segmento.
- **Id:** uno que no es un entero positivo da 404 "Firma no encontrada".
- **Servicio nuevo `gestiones.firmaDe(gestId)`:**
  - devuelve `{ gest_prosp_id, firma: { nombre, fecha, imagen } | null }`;
  - devuelve `null` si la gestión no existe.
- **Controlador:**
  - gestión inexistente: 404 `NOT_FOUND` "Firma no encontrada";
  - después, `prospectoVisible(req, res, gest_prosp_id)` con `fueraDeAlcance`, que es la regla del historial (404/403);
  - sin firma: 404 `NOT_FOUND` "Firma no encontrada";
  - si no, 200 con `{ nombre, fecha, imagen }`.
  - La respuesta lleva `Cache-Control: no-store`, para que la firma no quede guardada en cachés (revisión final).
- **Formato de `fecha`:** texto `'YYYY-MM-DD HH:mm'` en hora de Bogotá. Lo da MySQL con `DATE_FORMAT(gf_created_at, '%Y-%m-%d %H:%i')`, pedido como atributo en la consulta, así que nunca sale un `Date`. La sesión de Sequelize ya usa `-05:00`.

## 2. GenFlow

Código en `crm-frontend`, worktree `.wt/crm-frontend-firma`, rama `feat/firma-presencial`, desde main 90303b3.

### 2.1 Componente nuevo `src/components/common/FirmaCanvas.vue`

- **Props y salida:** `v-model` (`modelValue: String`, default `''`).
- **Lienzo:**
  - `<canvas>` con resolución interna fija de 600 × 300, mostrado al 100 % del ancho con `aspect-ratio: 600 / 300` (unos 150 px de alto en un celular). Revisión final: con un alto fijo la imagen quedaba estirada en el celular;
  - fondo blanco, trazo `#111827` de 2,5 px, puntas redondeadas.
- **Eventos:**
  - Usa *pointer events* (`pointerdown`, `pointermove`, `pointerup`, `pointerleave`) con `setPointerCapture`, para que dedo, lápiz y mouse funcionen igual.
  - Las coordenadas se escalan del tamaño en pantalla a los 600 × 300 internos. Con la misma proporción, la escala es igual en los dos ejes.
  - Un solo dedo a la vez: se ignora un puntero que no es el principal o un botón distinto del izquierdo, y los eventos de otro puntero mientras hay un trazo activo.
  - El trazo es de 3,5 px internos.
  - `touch-action: none`, para que la ventana no se mueva mientras se firma.
- **Qué emite:** al soltar cada trazo, `update:modelValue` con `canvas.toDataURL('image/png')`.
- **Cómo se ve:**
  - "✍️ Firme aquí" encima del lienzo mientras `modelValue` está vacío.
  - Con firma, "✓ Firma registrada" y un botón "Limpiar", que borra el lienzo y emite `''`.
  - Si el padre pone `modelValue` en `''`, el lienzo se borra.
- **Accesibilidad:** el lienzo lleva `aria-label="Recuadro para la firma del cliente"`.

### 2.2 Registrar gestión (`src/components/crm/RegistrarGestion.vue`)

- **Cuándo se muestra:** si el cliente es de Prenecesidad (`esDePrenec`, la regla de WhatsApp, o `prosp_area_id === AREAS.PRENEC`, para que un SUPER_ADMIN sin esa área en su lista no quede bloqueado) y `form.gest_canal === 'presencial'`, y no en modo sala, aparece la sección "Firma del cliente" después del comentario.
- **Al salir de Presencial** la imagen se descarta (el nombre se conserva), porque al volver el recuadro nace en blanco.
- **Texto de la constancia:**
  > Firmo como constancia de que **{asesor}** de Los Olivos me visitó hoy, **{fecha}**. Esta firma se guarda solo como constancia de la visita.
  - `{asesor}` es `auth.nombreCompleto` capitalizado con la misma función del saludo de WhatsApp: `capitalizar`, que `useTelefono` pasa a exportar.
  - `{fecha}` es la de hoy en formato largo, "30 de noviembre de 2026" (dayjs `D [de] MMMM [de] YYYY`, español).
- **Campos:**
  - `FirmaCanvas` con `v-model="firma.imagen"`.
  - `BaseInput` "Nombre de quien firma" con `v-model="firma.nombre"`. Arranca con nombre y apellido del cliente capitalizados; si el nombre es `(sin nombre)` o está vacío, arranca vacío.
- **Al abrir la ventana (`inicializar`):** la firma vuelve a vacío y el nombre al del cliente.
- **Al registrar**, si la sección está visible:
  - sin imagen: `toast.warning('Falta la firma del cliente')` y no se envía nada;
  - sin nombre: `toast.warning('Escribe el nombre de quien firma')` y no se envía nada;
  - con los dos: la gestión sale con `firma: { imagen, nombre }`, con el nombre recortado.
- **Si la sección no está visible**, por ejemplo porque el asesor cambió a Llamada después de firmar, la gestión sale sin `firma`.
- **Lo que no cambia:** las otras áreas, los otros canales y el modo sala.

### 2.3 Historial (`src/components/common/HistorialItem.vue`)

- **Con firma** (`gestion.firma`), debajo del comentario:
  - "✍️ Firmada por {gf_nombre}" (`data-testid="firmada-por"`);
  - un botón "Ver firma" (`data-testid="ver-firma"`).
- **"Ver firma"** abre `VerFirmaModal` (componente nuevo, `src/components/common/VerFirmaModal.vue`, sobre `BaseModal`), que llama `gestionesApi.firma(gest_id)`.
- **La ventana muestra:**
  - "Cargando firma…" mientras llega;
  - después, la imagen sobre fondo blanco (`alt="Firma de {nombre}"`) con "Firmada por {nombre} · {fecha}";
  - si falla, "No se pudo cargar la firma.".
- **Gestiones antiguas o sin firma:** no muestran nada nuevo.

### 2.4 API

- `gestionesApi.firma: (id) => api.get(\`/gestiones/${id}/firma\`).then(r => r.data)`.

## 3. Pruebas

### Backend (Jest)

- **Validación:**
  - imagen sin el prefijo, con caracteres fuera de base64, de más de 300.000 caracteres, o un base64 válido que no es PNG: 422;
  - nombre de 1 carácter o de 151: 422;
  - firma válida: pasa.
- **`reglasCanal`:**
  - Llamada y Correo devuelven `{ permitido: true, exigeFirma: false }` sin consultar;
  - Presencial: PRENEC exige firma, otra área no, área inexistente no;
  - WhatsApp: PRENEC lo permite, otra área no, área inexistente no.
- **Rutas (`tests/gestiones.routes.test.js`):**
  - presencial con `exigeFirma` y sin firma: 422 con su mensaje y sin `crear`;
  - con firma: 201 y `crear` recibe `firma`;
  - firma con `exigeFirma` falso: `crear` no la recibe;
  - fuera de alcance: 403 sin llamar a `reglasCanal`;
  - las pruebas de WhatsApp siguen pasando con `reglasCanal`.
- **`GET /:id/firma`:**
  - id no numérico, gestión inexistente o gestión sin firma: 404;
  - fuera de alcance: 403;
  - si no, 200 con `{ nombre, fecha, imagen }`.
  - La respuesta lleva `Cache-Control: no-store`, para que la firma no quede guardada en cachés (revisión final).
- **Servicio:**
  - `crear` guarda la firma con la misma transacción;
  - si `SvGestionFirma.create` falla, hay rollback y el error sube;
  - sin firma no la crea;
  - `historial` incluye `firma` sin `gf_imagen`;
  - `firmaDe` devuelve la firma o `null`.
- **Las demás pruebas** que simulan el servicio de gestiones quedan con `reglasCanal`. Se buscan con `grep -rn "services/gestiones.service'" tests src`.

### GenFlow (Vitest)

- **`FirmaCanvas.spec.js`**, con `getContext` y `toDataURL` simulados porque jsdom no dibuja:
  - un trazo emite el PNG;
  - "Limpiar" emite `''`;
  - "Firme aquí" se ve solo vacío;
  - poner `modelValue` en `''` borra el lienzo.
- **`RegistrarGestion.firma.spec.js`**, con `FirmaCanvas` sustituido por un stub:
  - la sección sale con Presencial y un cliente de Prenecesidad, con el texto de la constancia (asesor capitalizado y fecha larga) y el nombre del cliente;
  - no sale con Llamada, ni en otra área, ni en modo sala;
  - sin firma o sin nombre sale el aviso y no se registra;
  - con firma, `registrar` recibe `firma: { imagen, nombre }`;
  - al cambiar a Llamada después de firmar no se envía la firma.
- **`HistorialItem.spec.js` / `VerFirmaModal.spec.js`:**
  - "Firmada por" solo con firma;
  - "Ver firma" llama la API y muestra la imagen con el nombre y la fecha;
  - si falla, sale el mensaje de error.

### Verificación antes de publicar (la hago yo)

- **Docker:** con MySQL 8 y la 031 corrida dos veces, sin error y con la llave foránea. Se prueban:
  - una gestión presencial con firma por el servicio real;
  - una falla de la firma, que deja sin gestión ni firma;
  - el historial real con la firma incluida;
  - `firmaDe`.
- **Navegador a 375 px:** con una página local que monta solo `FirmaCanvas`, se firma con el mouse, se revisa que no haya desborde y que el PNG pese menos de 50 KB.
- **La prueba real con el dedo** la hace el usuario en un celular o tableta.

## 4. Publicación

Con el sí del usuario en cada paso.

1. **031 en Workbench:** el usuario la corre con `USE serfuweb;`. Se le entregan los archivos de antes, migración y después.
2. **Backend:** se sube a main y el usuario corre `deploy-mantix`.
3. **GenFlow:** respaldo, `publicar-genflow.sh` y paridad de los assets y del index en los dos hosts.

**El orden es obligatorio:**
- **Backend antes de la 031:** al arrancar, `sequelize.sync` crea la tabla por su cuenta (con otra llave foránea, `…_ibfk_1` con `ON DELETE CASCADE`, y sin el valor por defecto de la fecha), y la 031 ya no hace nada. El archivo de después en Workbench muestra el nombre de la llave foránea para detectarlo.
- **GenFlow antes del backend:** el backend viejo descarta en silencio el campo `firma` (validación con `stripUnknown`), y esas gestiones quedan sin firma.

## 5. Fuera de alcance

- La firma en la visita en sala, en otras áreas y en PAP.
- "El cliente no quiso firmar". Si no firma, la gestión se registra con otro canal.
- La autorización de tratamiento de datos (Ley 1581), que es otro asunto pendiente.
- Mostrar la firma en el historial completo del cliente (vista 360°) y en reportes.
- Cambiar o borrar una firma.
