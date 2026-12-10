# Presupuesto: CYM y Póliza integral no suman a la meta

Fecha: 2026-12-10 · Repos: `mantix-backend` y `crm-frontend` (GenFlow) · Rama: `feat/presupuesto-fuera-meta`

## Qué se pide

En el presupuesto de ventas de Prenecesidad, las categorías CYM y Póliza integral no deben sumar para la meta del asesor, o deben poder distinguirse del resto.

Decisiones del usuario:

- **Aparte, sin sumar.** Las dos categorías se siguen cargando y se ven en un bloque aparte, "No suman a la meta". No entran en el total del asesor ni en el % de cumplimiento.
- **Lista fija.** Las categorías que no suman se escriben en el backend. Si mañana otra tampoco suma, se agrega a la lista y se despliega. No hay casilla en Gestión de productos.
- Las dos categorías ya existen en Gestión de productos de Prenecesidad.

Es el primero de tres pedidos. Después vienen el reporte de salas de velación y el reporte de ventas, cada uno con su propio spec.

## Regla

Una categoría **no suma a la meta** si su nombre, normalizado, está en la lista `CYM`, `POLIZA INTEGRAL`.

Normalizar es:
- quitar las tildes;
- pasar a mayúsculas;
- quitar los espacios de los extremos;
- dejar un solo espacio entre palabras.

Así, "Póliza integral", "POLIZA  INTEGRAL" y "cym" quedan fuera de la meta. "Póliza integral familiar" sí suma, porque no es igual.

La regla vale para cualquier categoría que salga en el presupuesto: las del catálogo y las que ya no están en el catálogo pero tienen datos ese mes.

## Parte 1 · Backend

### Módulo nuevo `src/sv/utils/categoriasMeta.js`

```js
const CATEGORIAS_FUERA_DE_META = ['CYM', 'POLIZA INTEGRAL'];
const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '')
  .toUpperCase().trim().replace(/\s+/g, ' ');
const sumaALaMeta = (categoria) => !CATEGORIAS_FUERA_DE_META.includes(normalizar(categoria));
module.exports = { CATEGORIAS_FUERA_DE_META, sumaALaMeta };
```

### `GET /api/sv/presupuestos` (`presupuestos.service.consultar`)

- `categorias` no cambia: todas, en el orden de hoy.
- Nuevo `categorias_fuera_meta`: las de `categorias` que no suman, en ese mismo orden. Si no hay ninguna, es `[]`.
- En cada asesor:
  - `presupuesto` y `realizado` suman solo las categorías que suman a la meta;
  - nuevo `fuera_meta: { presupuesto, realizado }` con la suma de las que no suman;
  - `categorias` sigue trayendo todas, con sus valores.
- En `total`, lo mismo: `presupuesto` y `realizado` solo con las que suman, y nuevo `total.fuera_meta: { presupuesto, realizado }`. `total.categorias` no cambia.

### Plantilla de Excel (`plantilla` y `presupuestosExcel.escribir`)

- Orden de las columnas:
  1. ID, Usuario de red y Asesor, como hoy;
  2. las categorías que suman, en el orden del catálogo;
  3. **"Total meta"**, con la fórmula `SUM` solo de las columnas del paso 2;
  4. las categorías que no suman.
- `escribir` recibe `{ …, categorias, fueraMeta }`, con `categorias` en el orden del catálogo. Pone primero las que no están en `fueraMeta`, luego "Total meta" y al final las de `fueraMeta`, cada grupo en el orden de `categorias`. Sin `fueraMeta`, se toma como `[]`.
- Si no hay categorías que sumen, "Total meta" vale 0 y no lleva fórmula.
- Si hay categorías fuera de la meta, la fila 2 dice: "Cambia solo los valores. No agregues filas ni columnas. Las columnas después de «Total meta» no suman a la meta." Si no hay, queda el texto de hoy.

### Lectura del Excel (`presupuestosExcel.leer`)

- La lectura de columnas ignora el encabezado "Total meta", igual que hoy ignora "Total".
- Se pueden seguir subiendo las plantillas que se bajaron antes de este cambio, con "Total" al final.
- Revisar y guardar no cambian: siguen guardando todas las categorías.

## Parte 2 · GenFlow

### `views/prenecesidad/Presupuesto.vue`

- Las tarjetas Presupuesto, Realizado y Cumplimiento, y las barras por asesor, no cambian de código. Como usan `presupuesto` y `realizado` de cada asesor, ya muestran solo lo que suma a la meta.
- Si `categorias_fuera_meta` no está vacío, debajo de las tarjetas va una línea con los asesores visibles de la pestaña:
  - "No suman a la meta: CYM y Póliza integral · realizado $X de $Y";
  - los nombres salen de `categorias_fuera_meta`, unidos con comas y "y";
  - X y Y son la suma de `fuera_meta.realizado` y `fuera_meta.presupuesto` de esos asesores.
- Le pasa `categorias_fuera_meta` a `TablaPresupuesto`.
- Con un backend viejo, `categorias_fuera_meta` no viene: se toma como `[]` y la pantalla queda como hoy.

### `components/prenec/TablaPresupuesto.vue`

Prop nuevo `fueraMeta` (arreglo, por omisión `[]`).

- Sin categorías fuera de la meta, la tabla queda como hoy, con la fila "Total".
- Con categorías fuera de la meta:
  1. las filas de las categorías que suman;
  2. la fila **"Total meta"**, con `asesor.presupuesto`, `asesor.realizado` y su cumplimiento;
  3. una fila de título que ocupa toda la tabla: **"No suman a la meta"**;
  4. las filas de las categorías fuera de la meta, con su presupuesto, realizado y cumplimiento;
  5. la fila **"Subtotal fuera de la meta"**, con `asesor.fuera_meta`.

### Mis métricas

No cambia de código. La tarjeta "Presupuesto del mes" usa `presupuesto` y `realizado` del asesor, así que ya muestra solo lo que suma a la meta.

## Qué no cambia

- El valor vendido del panel del supervisor, de los reportes y de la ficha sigue contando todas las ventas: es lo vendido, no la meta.
- Lo guardado en `sv_org_presupuestos` y en las ventas.
- Quién ve y quién carga el presupuesto.

No hay migración.

## Pruebas

Backend (jest, con simulaciones):
- `sumaALaMeta`: "CYM", "cym", "Póliza integral", "POLIZA  INTEGRAL" y " póliza integral " no suman; "Póliza integral familiar", "Mausoleos" y "" sí.
- `consultar`: un asesor con ventas y presupuesto en Mausoleos, CYM y Póliza integral da `presupuesto` y `realizado` solo con Mausoleos, `fuera_meta` con las otras dos, `total` y `total.fuera_meta` igual, y `categorias_fuera_meta` en el orden de `categorias`. Una categoría fuera del catálogo con datos también sigue la regla.
- `escribir`: el orden de las columnas, "Total meta" con la fórmula solo de las que suman, el texto de la fila 2 y el caso sin categorías que sumen.
- `leer`: acepta una plantilla con "Total meta" en el medio y una vieja con "Total" al final.

GenFlow (vitest):
- `TablaPresupuesto`: sin `fueraMeta` queda igual que hoy; con `fueraMeta`, el orden de las filas, "Total meta" y el subtotal.
- `Presupuesto.vue`: la línea "No suman a la meta" con los nombres y las sumas de la pestaña, y sin la línea cuando `categorias_fuera_meta` falta o está vacío.

## Despliegue

1. Backend: rama → `main` → `deploy-mantix`.
2. GenFlow: publicar con `publicar-genflow.sh`.

Entre los dos pasos, el GenFlow viejo muestra los totales nuevos, pero sin el bloque aparte: el total no cuadra con la suma de las filas. Por eso GenFlow se publica justo después del backend.

Prueba con datos reales: abrir el presupuesto del mes y revisar que el total de un asesor sea la suma de sus categorías sin CYM ni Póliza integral, y que la plantilla tenga "Total meta" antes de esas dos columnas.
