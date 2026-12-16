# Fecha y hora en los historiales de gestiones — diseño

Fecha: 2026-12-16. Rama `feat/historial-fecha-hora` de GenFlow (crm-frontend), desde main 079917d. Solo cambia GenFlow; el servidor no cambia.

## Para qué

En `/prenec/cliente/:id`, el historial de gestiones dice cuándo fue cada gestión con el tiempo transcurrido ("hace 2 días"). El usuario pidió ver la fecha y la hora de la gestión.

## Decisiones del usuario

- Todos los historiales de gestiones muestran la fecha y la hora, no solo la ficha de Prenecesidad.

## Lo que se encontró

- `src/components/common/HistorialItem.vue` dibuja cada gestión de los historiales. Muestra `fmtRelativo(gest_fecha_hora)`, con `fmtFechaHora` en el `title`. Con la prop `fechaCompleta` muestra `fmtFechaHora` en lugar de la fecha relativa.
- `HistorialItem` se usa en estas cinco vistas:
  - la ficha de Prenecesidad (`views/prenecesidad/FichaCliente.vue`);
  - la ficha de Empresariales (`views/empresariales/FichaEmpresa.vue`);
  - la ventana de gestiones de Salas (`components/salas/GestionesSalaModal.vue`);
  - la ventana de gestiones de Reportes (`components/reportes/GestionesClienteModal.vue`);
  - la ventana del supervisor (`components/dashboard/GestionesAsesorModal.vue`). Es la única que pasa `fecha-completa`.
- "Ver historial cross-área" (`views/comun/HistorialClienteCompleto.vue`) no usa `HistorialItem`. Dibuja sus gestiones con su propio marcado, con `fmtRelativo(g.gest_fecha_hora)` y `fmtFechaHora` en el `title`.
- `fmtFechaHora` (`src/utils/format.js`) usa el formato `'DD MMM YYYY · HH:mm'` en español. Por ejemplo, "14 dic 2026 · 15:30".

## Lo que se ve

- Cada gestión de los historiales muestra su fecha y su hora con `fmtFechaHora`, por ejemplo "14 dic 2026 · 15:30" (hora de 24 horas). Va en el mismo lugar de hoy: a la derecha del resultado, en `text-xs text-text3`.
- Sin fecha, `fmtFechaHora` devuelve "—", igual que hoy.
- Ya no hay `title` con la fecha al pasar el mouse, porque repetiría el mismo texto.

## Cambios

- **`HistorialItem.vue`:**
  - el elemento `data-testid="fecha-gestion"` siempre muestra `fmtFechaHora(gestion.gest_fecha_hora)`, sin `title`;
  - se quitan la prop `fechaCompleta` y su comentario;
  - se quita `fmtRelativo` del import.
- **`GestionesAsesorModal.vue`:** se quita el atributo `fecha-completa`.
- **`HistorialClienteCompleto.vue`:**
  - el `span` de la fecha de cada gestión muestra `fmtFechaHora(g.gest_fecha_hora)`, sin `title`, y lleva `data-testid="fecha-gestion"`;
  - se quita `fmtRelativo` del import si no queda otro uso.

## Fuera de alcance

- Otros textos "hace X" que no son gestiones: la actualización de los prospectos de otras áreas (`ProspectosCrossArea.vue`), las listas de clientes de Prenecesidad, SVC y PAP, y las salas de velación.
- El formato de `fmtFechaHora`.
- La lista "Últimas visitas" del panel de PAP (`PanelPAP.vue`): son las visitas que el asesor registró en el día, en la sesión, y no un historial. Sigue con el tiempo transcurrido (decisión del usuario del 2026-12-16, tras la revisión final).

## Pruebas (Vitest)

- **`HistorialItem.spec.js`:** sin ninguna prop extra, `fecha-gestion` muestra `fmtFechaHora(gest_fecha_hora)`, con la hora (por ejemplo `10:40`), y no tiene `title`. La prueba de "sin la prop sigue mostrando la fecha relativa" desaparece.
- **`GestionesAsesorModal.spec.js`:** la comprobación de `fechaCompleta` cambia por una que mire el texto: cada `fecha-gestion` muestra la fecha y hora de su gestión.
- **`HistorialClienteCompleto`:** una prueba nueva monta la vista con un historial simulado y comprueba que cada gestión muestra `fmtFechaHora` de su fecha.
- Las demás pruebas de las vistas que usan `HistorialItem` siguen pasando.

## Publicación

Mezclar, subir y publicar GenFlow con `publicar-genflow.sh`, con respaldo y comprobación de paridad. No hay deploy del servidor ni SQL.
