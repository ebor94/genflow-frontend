# Cada asesor ve su reporte de ventas en `/prenec/reportes` — Diseño

Fecha: 2026-12-22. Ajuste 3 de los cuatro pedidos ese día.

## 1. Objetivo

Hoy `/prenec/reportes` (Reportes de Prenecesidad) es solo para jefes y supervisores, y la pestaña Ventas muestra las ventas de los clientes de sus grupos o de toda el área. Se pide que **cada asesor pueda ver el reporte de ventas de lo suyo**.

## 2. Decisiones del usuario

- **"Lo suyo" son las ventas que se le cuentan al asesor** (`venta_asesor_id` = el asesor), aunque el cliente después se haya reasignado. Son los mismos números de su Presupuesto: "Suma a la meta" cuadra con su ejecutado.
- **El asesor ve solo la pestaña Ventas.** Clientes nuevos, Descartados y Salas de velación siguen siendo de jefes y supervisores.
- **Enfoque A:** la misma pantalla y el mismo servicio. El servidor filtra las ventas del asesor; el navegador nunca recibe ventas de otros.
- Jefes y supervisores ven todo exactamente como hoy.

## 3. Backend (`mantix-backend`, `src/sv/`)

### 3.1 Permiso — `controllers/reportesPrenec.controller.js`

- `preparar(req, res, opciones)` gana la opción `permitirAsesor` (por omisión `false`). Con `true`, además de `ROLES_SUPERVISORES` deja pasar a quien trae `req.scope.asesorId` (ASESOR; `svAreaGuard` lo pone con el `usr_id` de la sesión). Sin la opción, el asesor recibe 403 "Solo jefes y supervisores ven los reportes", como hoy.
- Solo `ventas` y `ventasExcel` llaman `preparar` con `permitirAsesor: true`. `nuevos`, `descartados`, `salas` y `salasExcel` no cambian.
- Para el asesor, `preparar` devuelve además `asesorId: req.scope.asesorId` y `grupos: null` (no se filtra por grupo: solo por asesor). Para jefes y supervisores, `asesorId: null` y `grupos` como hoy.
- El rango (366 días), la revisión del área (quien no tiene acceso a Prenecesidad recibe 403 "Fuera de tu área") y el registro en el log no cambian.
- El id del asesor sale siempre de la sesión, nunca del pedido. Los esquemas `prenecVentas` y `prenecVentasExcel` no aceptan `asesor_id` (el `validate` lo quita con `stripUnknown`).

### 3.2 Ventas del asesor — `services/reporteVentas.service.js`

- `ventas(cat, { grupos, desde, hasta, asesorId = null })`: con `asesorId`, agrega la condición `v.venta_asesor_id = :asesorId`. Sin él, igual que hoy.
- El tope de 3000 ventas, la forma de la respuesta, los productos y `enOrden` no cambian.
- `ventas` y `ventasExcel` del controlador le pasan `asesorId: p.asesorId`. El Excel se arma con las ventas del asesor, igual que la pantalla.

## 4. GenFlow (`crm-frontend`)

### 4.1 Ruta — `src/router/index.js`

`/prenec/reportes` pasa de `nivelMaximo: 3` a `nivelMaximo: 4`, así entra el asesor. Sigue con `areaCodigo: 'PRENEC'`: un AGENTE_SVC de Servicio al cliente no entra.

### 4.2 Menú — `src/components/layout/AppSidebar.vue`

En Prenecesidad:
- Jefes y supervisores: "📋 Reportes" donde está hoy (después de "Panel supervisor").
- Asesor (no jefe): "💰 Mis ventas" justo después de "Presupuesto", hacia la misma ruta `prenec-reportes`.

### 4.3 Pantalla — `src/views/prenecesidad/ReportesPrenec.vue`

- "Jefe" = el rol está en la lista de roles de supervisión (la misma del menú: SUPER_ADMIN, GERENTE_GENERAL, DIRECTOR_COMERCIAL, ADMIN_AREA, JEFE_PAP, SUPERVISOR, COORDINADOR_PREVISION).
- Para quien no es jefe:
  - El título dice "Mis ventas" (en lugar de "Reportes de Prenecesidad").
  - No hay barra de pestañas; se muestra directamente `ReporteVentas`, con la prop `propias`.
  - El rango y los atajos (Hoy, 7 días, 30 días) y sus avisos no cambian.
- Para jefes y supervisores, la pantalla queda igual que hoy (cuatro pestañas, empieza en Clientes nuevos).

### 4.4 Reporte de ventas — `src/components/reportes/ReporteVentas.vue`

- Prop nueva `propias` (Boolean, por omisión `false`). Con `true` se ocultan el filtro "Asesor" y la opción "Asesor" de "Agrupar por": siempre mostrarían solo al asesor.
- Todo lo demás queda igual: los demás filtros (Fuente, Grupo, Punto, Categoría, Producto, Canal, Origen), las demás agrupaciones (incluido Mes), las tarjetas, el resumen, las dos gráficas, el detalle (con su columna Asesor), el historial de cada cliente y el Excel.
- El historial de un cliente que ya no es del asesor responde "Fuera de tu alcance", como en el resto de GenFlow: el asesor solo ve las gestiones de sus clientes. No se cambia.

## 5. Compatibilidad y publicación

- Primero el backend, después GenFlow.
- Backend nuevo con GenFlow viejo: el asesor no ve la pantalla (la ruta y el menú lo impiden); jefes y supervisores igual que hoy.
- GenFlow nuevo con backend viejo: el asesor vería la pantalla con el error "Solo jefes y supervisores ven los reportes". Por eso el backend va primero.
- Sin migración ni cambios de base.

## 6. Pruebas

Backend (jest, modelos y consultas simulados):
- Un asesor recibe 200 en `GET /reportes/prenec/ventas` y en el Excel; el servicio recibe `asesorId` = su `usr_id` y `grupos: null`.
- Un asesor recibe 403 en nuevos, descartados, salas y el Excel de salas.
- Un `asesor_id` en el pedido no cambia el asesor (sale de la sesión).
- Jefes y supervisores: `asesorId: null` y los grupos como hoy.
- `reporteVentas.ventas` con `asesorId` agrega `v.venta_asesor_id = :asesorId` y lo pasa en los reemplazos; sin él, la consulta no lo lleva.

GenFlow (Vitest):
- La ruta `prenec-reportes` tiene `nivelMaximo: 4`.
- El menú de Prenecesidad: el asesor ve "Mis ventas" (y no "Reportes" ni "Panel supervisor"); el supervisor ve "Reportes" (y no "Mis ventas").
- La pantalla como asesor: título "Mis ventas", sin pestañas, `ReporteVentas` con `propias`. Como supervisor: igual que hoy.
- `ReporteVentas` con `propias`: sin filtro Asesor ni la opción Asesor en "Agrupar por"; sin `propias`, los dos están.

## 7. Fuera de alcance

- Clientes nuevos, Descartados y Salas de velación para asesores.
- Cambiar quién ve el historial de un cliente.
- Cambios en el Excel, las columnas del detalle o las gráficas.
- Otras áreas (Empresariales, PAP, Servicio al cliente).
