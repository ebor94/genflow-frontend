# Ajustes rápidos de la reunión de pruebas — diseño

Fecha: 2026-11-29. Estado: aprobado con el usuario.

Este es el primero de cuatro bloques que pidió la reunión de pruebas de Prenecesidad. Los otros tres tienen su propio diseño: editar los datos del cliente, datos del ERP en salas y firma en la gestión presencial.

## 1. WhatsApp en el panel del día y en la ficha

**Para qué:** el asesor abre el chat de WhatsApp del cliente con un toque, desde su propio WhatsApp (celular o WhatsApp Web), con un saludo ya escrito que puede cambiar o borrar antes de enviar.

**Dónde va el icono:**
- En `/prenec/panel-dia`, en cada cliente de las cuatro listas:
  - Urgentes, Para hoy y Nuevos, que usan la tarjeta `AgeCard`;
  - Completados hoy, que es una fila propia en `PanelDia.vue`.
- En la ficha `/prenec/cliente/:id`, como un botón más de `QuickActionRow`, junto a "Llamar". La fila pasa de 4 a 5 botones. `QuickActionRow` solo se usa en esa ficha.

**El enlace:**
- `https://wa.me/57<celular>?text=<saludo codificado>`, abierto en otra pestaña o app (`target="_blank"`, `rel="noopener"`).
- Solo con celular colombiano: el teléfono principal, normalizado con `useTelefono().normalizar`, debe tener 10 dígitos que empiecen por 3. Con un fijo, sin teléfono o con otro formato, no hay icono en las listas, y en la ficha el botón queda deshabilitado como "Llamar" sin teléfono.
- En las tarjetas, el toque del icono no abre la ficha (`@click.stop`, igual que el botón de llamar).
- Abrir WhatsApp no registra gestión. El asesor la registra como siempre.

**El saludo:**
- Texto: `Hola <primer nombre>, le saluda <nombre del asesor> de Los Olivos.`
- `<primer nombre>` es la primera palabra de `persona_nombre`, con la primera letra en mayúscula y las demás en minúscula ("JORGE LUIS" → "Jorge").
- `<nombre del asesor>` es `useAuthStore().nombreCompleto` con cada palabra así ("MARISOL MARTINEZ" → "Marisol Martinez").
- Si la persona no tiene nombre, o es "(sin nombre)", el saludo empieza con `Hola,` y sigue igual.

**Piezas:**
- `waLink(telefono, mensaje)` en `src/composables/useTelefono.js`: devuelve la URL o `null`.
- `saludoWhatsapp(personaNombre, asesorNombre)` en el mismo archivo: devuelve el texto.

## 2. Punto Telemercadeo solo para Prenecesidad

**Para qué:** en "Datos comerciales" el asesor de Prenecesidad puede elegir el punto "Telemercadeo" para los clientes atendidos por teléfono. Las demás áreas no lo ven.

**Datos (migración 029, la corre el usuario en Workbench antes del backend):**
- `sv_cfg_puntos_atencion` gana la columna `punto_area_id INT NULL`, con llave foránea a `sv_cfg_areas_negocio(area_id)`. `NULL` significa que el punto es de todas las áreas; así quedan los cuatro actuales.
- Se inserta el punto `TELE`, "Telemercadeo", activo y con `punto_area_id` = el área `PRENEC`. Si `TELE` ya existe, se le pone esa área y se activa.
- Es idempotente: se puede correr dos veces sin error.
- La migración 024 desactiva todo punto que no sea SJ, GC, PARQUE o KIOSCO. Se ajusta su lista a `('SJ', 'GC', 'PARQUE', 'KIOSCO', 'TELE')`, para que volver a correrla no desactive Telemercadeo.

**Backend:**
- El modelo `Punto` gana `punto_area_id`.
- En `config.service.getBootstrap(areaId)`, los puntos son los activos con `punto_area_id IS NULL` o `punto_area_id = areaId`.
- Ningún otro uso cambia: el administrador de puntos (`/config/puntos`), el punto del usuario y el punto del prospecto siguen igual.

**Frontend:** no cambia. El selector de puntos de `NuevoProspecto` y el de `NuevaEmpresa` ya salen de los puntos del área (`config.actual.puntos`).

**Fuera de este bloque:** elegir el área de un punto desde la pantalla de administración de puntos, y que la migración del Excel de telemercadeo use el punto Telemercadeo.

## 3. Ficha del cliente con más datos

**Para qué:** que la ficha de Prenecesidad muestre los datos del cliente y del prospecto que ya llegan a la pantalla y hoy no se ven. No cambia el backend: `GET /prospectos/:id` ya trae la persona completa y los campos del prospecto.

**Contacto** (cada fila aparece solo si el dato existe, como las de hoy):
- Documento: `persona_documento_tipo` y `persona_documento_num` ("CC 1090123456"). Si solo está el número, se muestra el número.
- Ciudad: `persona_ciudad`.
- Nacimiento: `persona_fecha_nacimiento` como fecha larga en español, con la edad en años entre paréntesis ("14 de marzo de 1958 (68 años)").
- Género: `persona_genero` `M` → "Masculino", `F` → "Femenino", `N` → "No informa".

**Comercial:**
- Creado: `prosp_created_at` como fecha en español.
- Contrato SAP: `prosp_sap_contrato_id`.
- Convenio: `prosp_fecha_inicio_convenio` – `prosp_fecha_vencimiento_convenio`, si hay alguna de las dos.

Las fechas se formatean con las funciones que ya usa el proyecto. Si no hay una para fecha larga, se crea una en `src/utils`, una sola vez.

## Pruebas

- **`useTelefono`:** `waLink` con celular, con `+57`, con espacios y guiones, con fijo (null) y sin teléfono (null), y que codifique el texto. `saludoWhatsapp` con nombre en mayúsculas, sin nombre y con "(sin nombre)".
- **`AgeCard`:** muestra el enlace de WhatsApp con la URL correcta cuando hay celular, no lo muestra con un fijo, y el toque del enlace no emite `abrir`.
- **`PanelDia`:** la fila de Completados hoy muestra el enlace cuando hay celular.
- **`QuickActionRow`:** cinco botones; WhatsApp habilitado con URL y deshabilitado sin ella.
- **`FichaCliente`:** muestra documento, ciudad, nacimiento con edad, género, creado, contrato SAP y convenio cuando existen, y no muestra esas filas cuando no existen.
- **Backend, `config.service`:** el bootstrap de un área trae los puntos sin área y los de esa área, y no los de otra área.

## Publicación

1. El usuario corre la migración 029 en Workbench. Se le entregan como archivos la revisión previa, la migración y la revisión posterior.
2. Backend: push con su permiso y `deploy-mantix`, que corre él. El modelo pide la columna nueva, así que el backend no puede ir antes de la 029.
3. GenFlow: build y publicación en AppServ con `publicar-genflow.sh`, con su permiso.

## Fuera de alcance

- Registrar una gestión al abrir WhatsApp.
- Enviar mensajes desde el servidor.
- WhatsApp en otras pantallas.
- Administrar el área de los puntos.
- Fechas especiales e historial de otras áreas en la ficha. El usuario no los eligió.
