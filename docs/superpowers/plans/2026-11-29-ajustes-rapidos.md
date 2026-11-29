# Ajustes rápidos (WhatsApp, punto Telemercadeo, ficha) — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tres cambios de la reunión de pruebas de Prenecesidad:
- un icono de WhatsApp con saludo en el panel del día y en la ficha;
- el punto "Telemercadeo", visible solo en Prenecesidad;
- la ficha del cliente con datos personales y del prospecto que hoy no se ven.

**Architecture:**
- **Backend:** una migración agrega `punto_area_id` a los puntos, y el bootstrap de configuración filtra los puntos por área.
- **Frontend:** dos funciones puras nuevas en `useTelefono` (`waLink` y `saludoWhatsapp`), que usan `AgeCard`, `PanelDia` y `QuickActionRow`. Una función de fecha nueva (`fmtNacimiento`) para la ficha.

**Tech Stack:**
- Backend: Express, Sequelize 6, MySQL 8 y Jest.
- Frontend: Vue 3 (`<script setup>`), Pinia, Tailwind 3, Vitest, @vue/test-utils y dayjs.

**Spec:** `docs/superpowers/specs/2026-11-29-ajustes-rapidos-design.md`, en la rama `feat/ajustes-rapidos` de crm-frontend.

## Global Constraints

- **Dónde se trabaja:**
  - Backend: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-ajustes`, rama `feat/ajustes-rapidos`, desde `04f5f78`.
  - Frontend: `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-ajustes`, rama `feat/ajustes-rapidos`, desde `f6c6d49`.
  - Las dos ramas no tienen upstream y los dos worktrees tienen `node_modules` enlazado.
  - Nunca hacer push. Nunca tocar `main` ni los checkouts principales (`apps/mantix/mantix-backend`, `apps/mantix/crm-frontend`), que usan otras sesiones.
  - Correr cada comando desde la raíz del worktree que toca.
- **Nada de bases de datos:** las pruebas nunca se conectan a una base, no se crea `.env` y nada corre contra la base compartida.
- **Textos de pantalla y del saludo, exactos:**
  - Saludo: `Hola <primer nombre>, le saluda <nombre del asesor> de Los Olivos.`
  - Sin nombre del cliente: `Hola, le saluda <nombre del asesor> de Los Olivos.`
  - El nombre del cliente y el del asesor van con mayúscula inicial y lo demás en minúscula.
- **Enlace de WhatsApp:**
  - Formato: `https://wa.me/57<celular de 10 dígitos que empieza por 3>?text=<saludo con encodeURIComponent>`.
  - Con fijo o sin celular no hay enlace.
  - Se abre con `target="_blank"` y `rel="noopener"`.
- **Punto nuevo:** código `TELE`, nombre `Telemercadeo`. `punto_area_id NULL` significa todas las áreas.
- **Estilo:** textos, identificadores y comentarios en español, como el resto del código.
- **Firma de los commits:** cada commit termina con la línea de coautor del modelo que lo escribe, con su propio nombre (`Co-Authored-By: <tu modelo> <noreply@anthropic.com>`).
- **Suites base (fallos que no cuentan):**
  - Backend: solo pueden fallar las cinco suites que ya fallaban: `test/grupoIndivII`, `tests/invitacion.service`, `src/masajes/__tests__/adapters`, `src/masajes/__tests__/adapters.n8n` y `tests/afiliadoEmpresaAccess`. `tests/strictRateLimit` es inestable con la suite completa: si falla, se corre sola.
  - Frontend: `npx vitest run` debe pasar entero.

---

## Mapa de archivos

| Repo | Archivo | Cambio |
|---|---|---|
| backend | `src/sv/migrations/029_puntos_por_area.sql` | Nuevo. Columna `punto_area_id` y punto `TELE` para PRENEC. |
| backend | `src/sv/migrations/024_prenec_fuentes_puntos.sql` | La lista de puntos que no se desactivan incluye `'TELE'`. |
| backend | `src/sv/models/Punto.js` | Campo `punto_area_id`. |
| backend | `src/sv/services/config.service.js` | El bootstrap filtra los puntos por área. |
| backend | `tests/config.bootstrap.test.js` | Nuevo. |
| frontend | `src/composables/useTelefono.js` | `waLink` y `saludoWhatsapp`. |
| frontend | `src/composables/__tests__/useTelefono.whatsapp.spec.js` | Nuevo. |
| frontend | `src/components/common/IconoWhatsapp.vue` | Nuevo. Logo en SVG. |
| frontend | `src/components/common/AgeCard.vue` | Enlace de WhatsApp. |
| frontend | `src/components/common/__tests__/AgeCard.whatsapp.spec.js` | Nuevo. |
| frontend | `src/views/prenecesidad/PanelDia.vue` | Enlace en la fila de Completados hoy. |
| frontend | `src/views/prenecesidad/__tests__/PanelDia.whatsapp.spec.js` | Nuevo. |
| frontend | `src/components/common/QuickActionRow.vue` | Quinto botón: WhatsApp. |
| frontend | `src/components/common/__tests__/QuickActionRow.spec.js` | Nuevo. |
| frontend | `src/views/prenecesidad/FichaCliente.vue` | Pasa el enlace a `QuickActionRow` (Task 2) y suma filas de datos (Task 3). |
| frontend | `src/utils/format.js` | `fmtNacimiento`. |
| frontend | `src/utils/__tests__/format.nacimiento.spec.js` | Nuevo. |
| frontend | `src/views/prenecesidad/__tests__/FichaCliente.datos.spec.js` | Nuevo. |

---

### Task 1: Puntos por área (backend)

**Files:**
- Create: `src/sv/migrations/029_puntos_por_area.sql`
- Modify: `src/sv/migrations/024_prenec_fuentes_puntos.sql:62`
- Modify: `src/sv/models/Punto.js`
- Modify: `src/sv/services/config.service.js:17`
- Test: `tests/config.bootstrap.test.js`

**Interfaces:**
- Produces: `getBootstrap(areaId)` devuelve en `puntos` solo los puntos activos con `punto_area_id` nulo o igual a `areaId`. La forma de la respuesta no cambia.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `tests/config.bootstrap.test.js`:

```js
jest.mock('../src/sv/models', () => ({
  SvArea: { findByPk: jest.fn() },
  SvGrupo: { findAll: jest.fn() },
  SvProducto: { findAll: jest.fn() },
  SvEstado: { findAll: jest.fn() },
  SvResultado: { findAll: jest.fn() },
  SvFuente: { findAll: jest.fn() },
  SvPunto: { findAll: jest.fn() },
  SvTipoEmpresa: { findAll: jest.fn() }
}));

const { Op } = require('sequelize');
const M = require('../src/sv/models');
const { getBootstrap } = require('../src/sv/services/config.service');

beforeEach(() => {
  jest.resetAllMocks();
  M.SvArea.findByPk.mockResolvedValue({ area_id: 1 });
  for (const m of ['SvGrupo', 'SvProducto', 'SvEstado', 'SvResultado', 'SvFuente', 'SvPunto', 'SvTipoEmpresa']) {
    M[m].findAll.mockResolvedValue([]);
  }
});

describe('getBootstrap: puntos por área', () => {
  it('pide los puntos activos que no tienen área o que son del área pedida', async () => {
    await getBootstrap(1);
    expect(M.SvPunto.findAll).toHaveBeenCalledWith({
      where: { punto_activo: 1, [Op.or]: [{ punto_area_id: null }, { punto_area_id: 1 }] },
      order: [['punto_codigo', 'ASC']]
    });
  });

  it('devuelve los puntos que encontró', async () => {
    const puntos = [{ punto_codigo: 'GC' }, { punto_codigo: 'TELE' }];
    M.SvPunto.findAll.mockResolvedValue(puntos);
    expect((await getBootstrap(1)).puntos).toBe(puntos);
  });

  it('si el área no existe no consulta los puntos', async () => {
    M.SvArea.findByPk.mockResolvedValue(null);
    expect(await getBootstrap(99)).toBeNull();
    expect(M.SvPunto.findAll).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `npx jest tests/config.bootstrap.test.js`
Esperado: FAIL en "pide los puntos activos…", porque hoy el `where` es solo `{ punto_activo: 1 }`. Las otras dos pasan.

- [ ] **Step 3: Cambiar el servicio y el modelo**

En `src/sv/services/config.service.js`, agregar al inicio `const { Op } = require('sequelize');` y cambiar la línea de puntos dentro del `Promise.all` por:

```js
    // Un punto sin área es de todas; uno con área solo se ve en esa (migración 029).
    SvPunto.findAll({
      where: { punto_activo: 1, [Op.or]: [{ punto_area_id: null }, { punto_area_id: areaId }] },
      order: [['punto_codigo', 'ASC']]
    })
```

En `src/sv/models/Punto.js`, después de `punto_activo`, agregar:

```js
    punto_area_id:   { type: DataTypes.INTEGER, allowNull: true }   // NULL = todas las áreas (migración 029)
```

Hay que agregar la coma al final de la línea de `punto_activo`.

- [ ] **Step 4: Escribir la migración 029**

Crear `src/sv/migrations/029_puntos_por_area.sql`:

```sql
-- =====================================================================
-- SerVentas CRM — Migración 029: puntos de atención por área
-- 1) sv_cfg_puntos_atencion.punto_area_id: NULL = el punto es de todas las
--    áreas (así quedan los que ya existen); con valor = solo de esa área.
-- 2) Punto TELE "Telemercadeo", solo para Prenecesidad.
-- Idempotente. Debe correr ANTES de desplegar el backend que lee la columna.
-- =====================================================================
SET NAMES utf8mb4;

SET @hay_columna := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'sv_cfg_puntos_atencion'
     AND COLUMN_NAME = 'punto_area_id'
);
SET @ddl := IF(@hay_columna = 0,
  'ALTER TABLE sv_cfg_puntos_atencion
     ADD COLUMN punto_area_id INT NULL AFTER punto_activo,
     ADD CONSTRAINT fk_punto_area FOREIGN KEY (punto_area_id) REFERENCES sv_cfg_areas_negocio(area_id)',
  'SELECT 1');
PREPARE paso FROM @ddl;
EXECUTE paso;
DEALLOCATE PREPARE paso;

INSERT INTO sv_cfg_puntos_atencion (punto_codigo, punto_nombre, punto_activo, punto_area_id)
SELECT 'TELE', 'Telemercadeo', 1, a.area_id
  FROM sv_cfg_areas_negocio a
 WHERE a.area_codigo = 'PRENEC'
ON DUPLICATE KEY UPDATE
  punto_nombre  = 'Telemercadeo',
  punto_activo  = 1,
  punto_area_id = a.area_id;
```

- [ ] **Step 5: Ajustar la migración 024**

En `src/sv/migrations/024_prenec_fuentes_puntos.sql`, cambiar la línea 62:

```sql
 WHERE punto_codigo NOT IN ('SJ', 'GC', 'PARQUE', 'KIOSCO');
```

por:

```sql
 WHERE punto_codigo NOT IN ('SJ', 'GC', 'PARQUE', 'KIOSCO', 'TELE'); -- TELE es de la 029: volver a correr la 024 no debe desactivarlo
```

En su encabezado, el punto "2) Puntos de atención" dice que quedan activos "solo San José, Gran Colombia, Oficina Parque y Kiosco". Agregarle: `(y Telemercadeo, que crea la migración 029 solo para Prenecesidad)`.

- [ ] **Step 6: Correr las pruebas y ver que pasan**

Run: `npx jest tests/config.bootstrap.test.js`
Esperado: PASS, 3 de 3.

Run: `npx jest 2>&1 | grep -E "^(FAIL|Tests:|Test Suites:)"`
Esperado: solo las cinco suites de la línea base; `tests/strictRateLimit` puede fallar una vez.

- [ ] **Step 7: Commit**

```bash
git add src/sv/migrations/029_puntos_por_area.sql src/sv/migrations/024_prenec_fuentes_puntos.sql src/sv/models/Punto.js src/sv/services/config.service.js tests/config.bootstrap.test.js
git commit -m "feat(sv): puntos de atención por área y punto Telemercadeo para Prenecesidad

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 2: WhatsApp en el panel del día y en la ficha (frontend)

**Files:**
- Modify: `src/composables/useTelefono.js`
- Create: `src/components/common/IconoWhatsapp.vue`
- Modify: `src/components/common/AgeCard.vue`
- Modify: `src/views/prenecesidad/PanelDia.vue`, en el script y en la fila de Completados hoy (~líneas 147-155)
- Modify: `src/components/common/QuickActionRow.vue`
- Modify: `src/views/prenecesidad/FichaCliente.vue`, en el script (`useTelefono`) y en `<QuickActionRow>` (~línea 130)
- Test: `src/composables/__tests__/useTelefono.whatsapp.spec.js`
- Test: `src/components/common/__tests__/AgeCard.whatsapp.spec.js`
- Test: `src/components/common/__tests__/QuickActionRow.spec.js`
- Test: `src/views/prenecesidad/__tests__/PanelDia.whatsapp.spec.js`

**Interfaces:**
- Produces, en `useTelefono()`:
  - `waLink(telefono, mensaje = '') → string | null`
  - `saludoWhatsapp(personaNombre, asesorNombre) → string`
- Produces, en `QuickActionRow`: el prop nuevo `whatsapp: String`, que es la URL o `''`.
- Produces, en `AgeCard`: el prop nuevo `whatsapp: Boolean` (por defecto `false`). `AgeCard` también se usa en `AgendaInteligente` y en `PanelSvc`; solo `PanelDia` lo activa, para que WhatsApp quede donde lo pide el spec.

- [ ] **Step 1: Escribir la prueba de las funciones**

Crear `src/composables/__tests__/useTelefono.whatsapp.spec.js`:

```js
import { describe, it, expect } from 'vitest';
import { useTelefono } from '@/composables/useTelefono';

const { waLink, saludoWhatsapp } = useTelefono();

describe('waLink', () => {
  it.each([
    ['3001234567', 'https://wa.me/573001234567'],
    ['+57 300 123 4567', 'https://wa.me/573001234567'],
    ['300-123-4567', 'https://wa.me/573001234567'],
    ['573001234567', 'https://wa.me/573001234567']
  ])('celular %s', (telefono, url) => expect(waLink(telefono)).toBe(url));

  it.each([['6075712345'], ['5712345'], [''], [null], [undefined]])('sin celular (%s) no hay enlace', (telefono) => {
    expect(waLink(telefono, 'Hola')).toBeNull();
  });

  it('agrega el saludo codificado', () => {
    expect(waLink('3001234567', 'Hola Ana, le saluda Carmen de Los Olivos.'))
      .toBe('https://wa.me/573001234567?text=Hola%20Ana%2C%20le%20saluda%20Carmen%20de%20Los%20Olivos.');
  });
});

describe('saludoWhatsapp', () => {
  it('usa el primer nombre del cliente y el nombre del asesor con mayúscula inicial', () => {
    expect(saludoWhatsapp('JORGE LUIS PEREZ', 'MARISOL MARTINEZ'))
      .toBe('Hola Jorge, le saluda Marisol Martinez de Los Olivos.');
  });

  it.each([[''], [null], ['(sin nombre)']])('sin nombre (%s) empieza con "Hola,"', (nombre) => {
    expect(saludoWhatsapp(nombre, 'Carmen Contreras')).toBe('Hola, le saluda Carmen Contreras de Los Olivos.');
  });

  it('respeta las tildes', () => {
    expect(saludoWhatsapp('ÁNGELA MARÍA', 'josé ruiz')).toBe('Hola Ángela, le saluda José Ruiz de Los Olivos.');
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `npx vitest run src/composables/__tests__/useTelefono.whatsapp.spec.js`
Esperado: FAIL con `waLink is not a function`.

- [ ] **Step 3: Escribir las funciones**

En `src/composables/useTelefono.js`, agregar estas funciones antes del `return` y exportarlas:

```js
  // Cada palabra con la primera letra en mayúscula y las demás en minúscula.
  function capitalizar(texto) {
    return String(texto || '').trim().toLowerCase().split(/\s+/).filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }

  // «Hola Ana, le saluda Carmen Contreras de Los Olivos.» El asesor lo puede cambiar antes de enviar.
  function saludoWhatsapp(personaNombre, asesorNombre) {
    const nombre = String(personaNombre || '').trim();
    const primero = nombre && nombre !== '(sin nombre)' ? capitalizar(nombre.split(/\s+/)[0]) : '';
    return `Hola${primero ? ` ${primero}` : ''}, le saluda ${capitalizar(asesorNombre)} de Los Olivos.`;
  }

  // Chat de WhatsApp del celular colombiano (10 dígitos que empiezan por 3). Fijo o sin celular: null.
  function waLink(raw, mensaje = '') {
    const n = normalizar(raw);
    if (!/^3\d{9}$/.test(n)) return null;
    return `https://wa.me/57${n}${mensaje ? `?text=${encodeURIComponent(mensaje)}` : ''}`;
  }

  return { normalizar, esValido, formato, linkTel, waLink, saludoWhatsapp };
```

Este `return` reemplaza al que había.

- [ ] **Step 4: Correrla y ver que pasa**

Run: `npx vitest run src/composables/__tests__/useTelefono.whatsapp.spec.js`
Esperado: PASS.

- [ ] **Step 5: Escribir las pruebas de los componentes**

Crear `src/components/common/__tests__/AgeCard.whatsapp.spec.js`:

```js
import { mount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi } from 'vitest';
import AgeCard from '@/components/common/AgeCard.vue';

function montar(telefono, whatsapp = true) {
  const pinia = createTestingPinia({
    createSpy: vi.fn,
    initialState: { svAuth: { usuario: { usr_nombre: 'CARMEN', usr_apellido: 'CONTRERAS' } } }
  });
  return mount(AgeCard, {
    props: { whatsapp, prospecto: { prosp_id: 1, prosp_prox_gestion_fecha: '2026-11-29', persona: { persona_nombre: 'ANA RUIZ', persona_telefono_principal: telefono } } },
    global: { plugins: [pinia] }
  });
}

describe('AgeCard: WhatsApp', () => {
  it('con celular muestra el enlace con el saludo', () => {
    const a = montar('3001234567').find('[data-testid="whatsapp"]');
    expect(a.attributes('href')).toBe('https://wa.me/573001234567?text=' + encodeURIComponent('Hola Ana, le saluda Carmen Contreras de Los Olivos.'));
    expect(a.attributes('target')).toBe('_blank');
    expect(a.attributes('rel')).toBe('noopener');
  });

  it('con fijo no muestra el enlace', () => {
    expect(montar('6075712345').find('[data-testid="whatsapp"]').exists()).toBe(false);
  });

  it('sin el prop whatsapp no muestra el enlace (agenda, SVC)', () => {
    expect(montar('3001234567', false).find('[data-testid="whatsapp"]').exists()).toBe(false);
  });

  it('tocar el enlace no abre la ficha', async () => {
    const w = montar('3001234567');
    await w.find('[data-testid="whatsapp"]').trigger('click');
    expect(w.emitted('abrir')).toBeUndefined();
  });
});
```

Crear `src/components/common/__tests__/QuickActionRow.spec.js`:

```js
import { mount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi } from 'vitest';
import QuickActionRow from '@/components/common/QuickActionRow.vue';

const montar = (props) => mount(QuickActionRow, { props, global: { plugins: [createTestingPinia({ createSpy: vi.fn })] } });

describe('QuickActionRow: WhatsApp', () => {
  it('tiene cinco acciones, con WhatsApp junto a Llamar', () => {
    const w = montar({ telefono: '3001234567', whatsapp: 'https://wa.me/573001234567' });
    expect(w.find('.grid').classes()).toContain('grid-cols-5');
    expect(w.findAll('.grid > *')).toHaveLength(5);
    expect(w.findAll('.grid > *')[1].attributes('data-testid')).toBe('whatsapp');
  });

  it('con enlace queda habilitado y abre en otra pestaña', () => {
    const a = montar({ telefono: '3001234567', whatsapp: 'https://wa.me/573001234567' }).find('[data-testid="whatsapp"]');
    expect(a.attributes('href')).toBe('https://wa.me/573001234567');
    expect(a.attributes('target')).toBe('_blank');
    expect(a.classes()).not.toContain('pointer-events-none');
  });

  it('sin enlace queda deshabilitado', () => {
    const a = montar({ telefono: '6075712345', whatsapp: '' }).find('[data-testid="whatsapp"]');
    expect(a.classes()).toContain('pointer-events-none');
    expect(a.attributes('aria-disabled')).toBe('true');
  });
});
```

Crear `src/views/prenecesidad/__tests__/PanelDia.whatsapp.spec.js`:

```js
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/api/reportesApi', () => ({ reportesApi: { asesor: vi.fn(async () => ({ data: null })) } }));

import PanelDia from '@/views/prenecesidad/PanelDia.vue';

enableAutoUnmount(afterEach);

async function montar(telefono) {
  const completado = {
    gest_id: 7, gest_fecha_hora: '2026-11-29T10:00:00',
    prospecto: { prosp_id: 1, persona: { persona_nombre: 'ANA', persona_telefono_principal: telefono } },
    resultado: { resultado_nombre: 'Interesado' }
  };
  const pinia = createTestingPinia({
    createSpy: vi.fn,
    initialState: {
      svAuth: { usuario: { usr_nombre: 'CARMEN', usr_apellido: 'CONTRERAS' } },
      svProspectos: { panelDia: { urgentes: [], hoy: [], nuevos: [], completados_hoy: [completado], fecha: null } }
    }
  });
  const w = mount(PanelDia, {
    global: { plugins: [pinia], stubs: { AgeCard: true, MetaBar: true, RegistrarGestion: true, NuevoProspecto: true, EmptyState: true } }
  });
  await flushPromises();
  return w;
}

describe('PanelDia: WhatsApp en Completados hoy', () => {
  it('con celular muestra el enlace', async () => {
    const a = (await montar('3001234567')).find('[data-testid="whatsapp"]');
    expect(a.attributes('href')).toBe('https://wa.me/573001234567?text=' + encodeURIComponent('Hola Ana, le saluda Carmen Contreras de Los Olivos.'));
  });

  it('con fijo no muestra el enlace', async () => {
    expect((await montar('5712345')).find('[data-testid="whatsapp"]').exists()).toBe(false);
  });
});
```

- [ ] **Step 6: Correrlas y ver que fallan**

Run: `npx vitest run src/components/common/__tests__/AgeCard.whatsapp.spec.js src/components/common/__tests__/QuickActionRow.spec.js src/views/prenecesidad/__tests__/PanelDia.whatsapp.spec.js`
Esperado: FAIL, porque no existe ningún elemento `[data-testid="whatsapp"]` y la fila tiene `grid-cols-4`.

- [ ] **Step 7: Crear el icono**

Crear `src/components/common/IconoWhatsapp.vue`:

```vue
<script setup>
/** Logo de WhatsApp (Simple Icons, CC0). Toma el color del texto (currentColor). */
</script>

<template>
  <svg viewBox="0 0 24 24" class="w-4 h-4" fill="currentColor" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
  </svg>
</template>
```

- [ ] **Step 8: AgeCard**

En `src/components/common/AgeCard.vue`:
1. **Imports:** agregar `import { useAuthStore } from '@/stores/useAuthStore';` y `import IconoWhatsapp from './IconoWhatsapp.vue';`.
2. **Script:** agregar al `defineProps` el prop `whatsapp: { type: Boolean, default: false }`, que activa el icono solo donde lo pide el spec. Cambiar `const { formato, linkTel } = useTelefono();` por `const { formato, linkTel, waLink, saludoWhatsapp } = useTelefono();` y agregar debajo de `const p = computed(...)`:

```js
const auth = useAuthStore();
const enlaceWhatsapp = computed(() => props.whatsapp && waLink(
  p.value?.persona_telefono_principal,
  saludoWhatsapp(p.value?.persona_nombre, auth.nombreCompleto)
));
```

3. **Template:** justo antes del `<a :href="linkTel(...)">` del teléfono, agregar:

```vue
    <a v-if="enlaceWhatsapp" :href="enlaceWhatsapp" target="_blank" rel="noopener" @click.stop
       data-testid="whatsapp" aria-label="Abrir WhatsApp" title="WhatsApp"
       class="sv-btn-secondary py-1 px-3 text-xs">
      <IconoWhatsapp class="text-[#25D366]" />
    </a>
```

- [ ] **Step 9: Fila de Completados hoy en PanelDia**

En `src/views/prenecesidad/PanelDia.vue`:
1. **Imports:** agregar `import { useTelefono } from '@/composables/useTelefono';` y `import IconoWhatsapp from '@/components/common/IconoWhatsapp.vue';`.
2. **Script:** después de `const { notify } = useApiError();`, agregar:

```js
const { waLink, saludoWhatsapp } = useTelefono();
const whatsappDe = (persona) => waLink(persona?.persona_telefono_principal, saludoWhatsapp(persona?.persona_nombre, auth.nombreCompleto));
```

3. **Template, tarjetas:** en las tres `<AgeCard …>` (Urgentes, Para hoy y Nuevos), agregar el atributo `whatsapp`.
4. **Template, Completados hoy:** en la fila de cada completado (`<div v-for="g in store.panelDia.completados_hoy" …>`), después del `<div class="flex-1">…</div>`, agregar:

```vue
          <a v-if="whatsappDe(g.prospecto?.persona)" :href="whatsappDe(g.prospecto?.persona)" target="_blank" rel="noopener"
             data-testid="whatsapp" aria-label="Abrir WhatsApp" title="WhatsApp"
             class="sv-btn-secondary py-1 px-3 text-xs">
            <IconoWhatsapp class="text-[#25D366]" />
          </a>
```

- [ ] **Step 10: QuickActionRow y la ficha**

En `src/components/common/QuickActionRow.vue`:
1. **Comentario de cabecera:** pasa a "fila de 5 botones… Llamar, WhatsApp, Registrar gestión, Agendar próxima, Compartir".
2. **Script:** agregar `import IconoWhatsapp from './IconoWhatsapp.vue';` y el prop `whatsapp: { type: String, default: '' }` junto a `telefono`.
3. **Template:** cambiar `grid-cols-4` por `grid-cols-5` y agregar este botón justo después del de "Llamar":

```vue
    <a :href="whatsapp || '#'" target="_blank" rel="noopener" data-testid="whatsapp"
       class="sv-btn-secondary flex-col py-3" :class="{ 'opacity-40 pointer-events-none': !whatsapp }"
       :aria-disabled="!whatsapp ? 'true' : 'false'">
      <IconoWhatsapp class="w-5 h-5 text-[#25D366]" />
      <span class="text-xs mt-1">WhatsApp</span>
    </a>
```

En `src/views/prenecesidad/FichaCliente.vue`:
1. **Script:** cambiar `const { formato } = useTelefono();` por `const { formato, waLink, saludoWhatsapp } = useTelefono();` y agregar debajo:

```js
const whatsappFicha = computed(() => waLink(
  persona.value?.persona_telefono_principal,
  saludoWhatsapp(persona.value?.persona_nombre, auth.nombreCompleto)
) || '');
```

   `persona` y `auth` ya existen en el script. Si `persona` está definida más abajo que la línea de `useTelefono`, poner `whatsappFicha` después de `persona`.
2. **Template:** en `<QuickActionRow …>`, agregar `:whatsapp="whatsappFicha"`.

- [ ] **Step 11: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/composables src/components/common src/views/prenecesidad`
Esperado: PASS, incluidas las pruebas que ya había de FichaCliente, que tienen `QuickActionRow` sustituido.

Run: `npx vitest run`
Esperado: todo en verde.

- [ ] **Step 12: Commit**

```bash
git add src/composables/useTelefono.js src/composables/__tests__/useTelefono.whatsapp.spec.js src/components/common/IconoWhatsapp.vue src/components/common/AgeCard.vue src/components/common/__tests__/AgeCard.whatsapp.spec.js src/views/prenecesidad/PanelDia.vue src/views/prenecesidad/__tests__/PanelDia.whatsapp.spec.js src/components/common/QuickActionRow.vue src/components/common/__tests__/QuickActionRow.spec.js src/views/prenecesidad/FichaCliente.vue
git commit -m "feat(prenec): WhatsApp con saludo en el panel del día y en la ficha

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 3: Ficha del cliente con datos personales y del prospecto (frontend)

**Files:**
- Modify: `src/utils/format.js`
- Modify: `src/views/prenecesidad/FichaCliente.vue`, en el script y en las secciones Contacto y Comercial (~líneas 158-180)
- Test: `src/utils/__tests__/format.nacimiento.spec.js`
- Test: `src/views/prenecesidad/__tests__/FichaCliente.datos.spec.js`

**Interfaces:**
- Consumes: `fmtFecha(d, fmt)` de `src/utils/format.js`, que ya existe.
- Produces: `fmtNacimiento(fecha, hoy = new Date()) → string`, por ejemplo `'14 de marzo de 1958 (68 años)'`. Sin fecha o con una fecha inválida devuelve `'—'`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crear `src/utils/__tests__/format.nacimiento.spec.js`:

```js
import { describe, it, expect } from 'vitest';
import { fmtNacimiento } from '@/utils/format';

const HOY = new Date('2026-11-29T10:00:00');

describe('fmtNacimiento', () => {
  it('fecha larga en español con la edad', () => {
    expect(fmtNacimiento('1958-03-14', HOY)).toBe('14 de marzo de 1958 (68 años)');
  });
  it('antes del cumpleaños aún no suma el año', () => {
    expect(fmtNacimiento('1958-12-10', HOY)).toBe('10 de diciembre de 1958 (67 años)');
  });
  it('un año dice "año"', () => {
    expect(fmtNacimiento('2025-11-01', HOY)).toBe('1 de noviembre de 2025 (1 año)');
  });
  it.each([[null], [''], ['no es fecha']])('sin fecha válida (%s) devuelve —', (f) => {
    expect(fmtNacimiento(f, HOY)).toBe('—');
  });
});
```

Crear `src/views/prenecesidad/__tests__/FichaCliente.datos.spec.js`:

```js
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: '900' }, query: {} }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
  RouterLink: { template: '<a><slot /></a>' }
}));
vi.mock('@/api/salasApi', () => ({ salasApi: { obtener: vi.fn() } }));
vi.mock('@/api/personasApi', () => ({ personasApi: { prospectosActivos: vi.fn(async () => ({ data: [] })) } }));

import FichaCliente from '@/views/prenecesidad/FichaCliente.vue';

async function montar(extraPersona = {}, extraProspecto = {}) {
  const activo = {
    prosp_id: 900, prosp_area_id: 1, prosp_grupo_id: 1, prosp_persona_id: 500, prosp_prioridad: 3, productos: [],
    persona: { persona_nombre: 'Marta', persona_telefono_principal: '3001234567', ...extraPersona },
    asesor: {}, estado: { estado_nombre: 'Nuevo' }, ...extraProspecto
  };
  const pinia = createTestingPinia({ createSpy: vi.fn, initialState: { svProspectos: { activo } } });
  const w = mount(FichaCliente, {
    global: {
      plugins: [pinia],
      stubs: { teleport: true, RegistrarGestion: true, AgendarProximaModal: true, ReasignarProspectoModal: true,
        ProspectosCrossArea: true, QuickActionRow: true, HistorialItem: true, VentasCliente: true }
    }
  });
  await flushPromises();
  return w;
}

enableAutoUnmount(afterEach);

describe('FichaCliente: datos personales y del prospecto', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-29T10:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('muestra los datos que existen', async () => {
    const w = await montar(
      { persona_documento_tipo: 'CC', persona_documento_num: '1090123456', persona_ciudad: 'Cucuta',
        persona_fecha_nacimiento: '1958-03-14', persona_genero: 'F' },
      { prosp_created_at: '2026-11-28T12:00:00', prosp_sap_contrato_id: 'C-4521',
        prosp_fecha_inicio_convenio: '2026-01-01', prosp_fecha_vencimiento_convenio: '2026-12-31' }
    );
    const texto = (id) => w.find(`[data-testid="${id}"] dd`).text();
    expect(texto('dato-documento')).toBe('CC 1090123456');
    expect(texto('dato-ciudad')).toBe('Cucuta');
    expect(texto('dato-nacimiento')).toBe('14 de marzo de 1958 (68 años)');
    expect(texto('dato-genero')).toBe('Femenino');
    expect(texto('dato-creado')).toBe('28 nov 2026');
    expect(texto('dato-sap')).toBe('C-4521');
    expect(texto('dato-convenio')).toBe('01 ene 2026 – 31 dic 2026');
  });

  it('documento solo con número muestra el número', async () => {
    const w = await montar({ persona_documento_num: '1090123456' });
    expect(w.find('[data-testid="dato-documento"] dd').text()).toBe('1090123456');
  });

  it('convenio con una sola fecha muestra — en la otra', async () => {
    const w = await montar({}, { prosp_fecha_vencimiento_convenio: '2026-12-31' });
    expect(w.find('[data-testid="dato-convenio"] dd').text()).toBe('— – 31 dic 2026');
  });

  it.each([['M', 'Masculino'], ['N', 'No informa']])('género %s → %s', async (codigo, etiqueta) => {
    const w = await montar({ persona_genero: codigo });
    expect(w.find('[data-testid="dato-genero"] dd').text()).toBe(etiqueta);
  });

  it('no muestra las filas de datos que no existen', async () => {
    const w = await montar();
    for (const id of ['dato-documento', 'dato-ciudad', 'dato-nacimiento', 'dato-genero', 'dato-creado', 'dato-sap', 'dato-convenio']) {
      expect(w.find(`[data-testid="${id}"]`).exists()).toBe(false);
    }
  });
});
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `npx vitest run src/utils/__tests__/format.nacimiento.spec.js src/views/prenecesidad/__tests__/FichaCliente.datos.spec.js`
Esperado: FAIL. `fmtNacimiento` no existe y no hay elementos `data-testid="dato-…"`.

- [ ] **Step 3: Escribir `fmtNacimiento`**

Al final de `src/utils/format.js`, agregar:

```js
/** Fecha de nacimiento larga con la edad: «14 de marzo de 1958 (68 años)». */
export function fmtNacimiento(fecha, hoy = new Date()) {
  if (!fecha) return '—';
  const f = dayjs(fecha);
  if (!f.isValid()) return '—';
  const edad = dayjs(hoy).diff(f, 'year');
  return `${f.format('D [de] MMMM [de] YYYY')} (${edad} ${edad === 1 ? 'año' : 'años'})`;
}
```

- [ ] **Step 4: Las filas nuevas de la ficha**

En `src/views/prenecesidad/FichaCliente.vue`:
1. **Script:** cambiar `import { fmtFecha } from '@/utils/format';` por `import { fmtFecha, fmtNacimiento } from '@/utils/format';` y, después de `const persona = computed(...)`, agregar:

```js
const GENEROS = { M: 'Masculino', F: 'Femenino', N: 'No informa' };
const documento = computed(() => [persona.value?.persona_documento_tipo, persona.value?.persona_documento_num].filter(Boolean).join(' '));
const convenio = computed(() => {
  const ini = p.value?.prosp_fecha_inicio_convenio;
  const fin = p.value?.prosp_fecha_vencimiento_convenio;
  return `${ini ? fmtFecha(ini) : '—'} – ${fin ? fmtFecha(fin) : '—'}`;
});
```

2. **Sección Contacto:** dentro de su `<dl>`, después de la fila de Barrio, agregar:

```vue
            <div v-if="persona?.persona_documento_num" class="flex" data-testid="dato-documento"><dt class="text-text3 w-28">Documento</dt><dd>{{ documento }}</dd></div>
            <div v-if="persona?.persona_ciudad" class="flex" data-testid="dato-ciudad"><dt class="text-text3 w-28">Ciudad</dt><dd>{{ persona.persona_ciudad }}</dd></div>
            <div v-if="persona?.persona_fecha_nacimiento" class="flex" data-testid="dato-nacimiento"><dt class="text-text3 w-28">Nacimiento</dt><dd>{{ fmtNacimiento(persona.persona_fecha_nacimiento) }}</dd></div>
            <div v-if="GENEROS[persona?.persona_genero]" class="flex" data-testid="dato-genero"><dt class="text-text3 w-28">Género</dt><dd>{{ GENEROS[persona.persona_genero] }}</dd></div>
```

3. **Sección Comercial:** dentro de su `<dl>`, después de la fila de Prioridad, agregar:

```vue
            <div v-if="p.prosp_created_at" class="flex" data-testid="dato-creado"><dt class="text-text3 w-28">Creado</dt><dd>{{ fmtFecha(p.prosp_created_at) }}</dd></div>
            <div v-if="p.prosp_sap_contrato_id" class="flex" data-testid="dato-sap"><dt class="text-text3 w-28">Contrato SAP</dt><dd>{{ p.prosp_sap_contrato_id }}</dd></div>
            <div v-if="p.prosp_fecha_inicio_convenio || p.prosp_fecha_vencimiento_convenio" class="flex" data-testid="dato-convenio"><dt class="text-text3 w-28">Convenio</dt><dd>{{ convenio }}</dd></div>
```

- [ ] **Step 5: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/utils/__tests__/format.nacimiento.spec.js src/views/prenecesidad/__tests__/FichaCliente.datos.spec.js`
Esperado: PASS.

Run: `npx vitest run`
Esperado: todo en verde.

- [ ] **Step 6: Commit**

```bash
git add src/utils/format.js src/utils/__tests__/format.nacimiento.spec.js src/views/prenecesidad/FichaCliente.vue src/views/prenecesidad/__tests__/FichaCliente.datos.spec.js
git commit -m "feat(prenec): la ficha muestra documento, ciudad, nacimiento, género y datos del prospecto

Co-Authored-By: <tu modelo> <noreply@anthropic.com>"
```

---

### Task 4: Verificación local (la hace el coordinador)

No hay commits en esta tarea. Los scripts auxiliares van en el scratchpad de la sesión.

**Interfaces:**
- Consumes: la migración 029 y `getBootstrap` de la Task 1, y el build del frontend.
- Produces: la evidencia para el usuario. No produce código.

- [ ] **Step 1: Migración 029 en un MySQL 8 desechable**

Usar Docker con `--tmpfs` y el puerto abierto solo en 127.0.0.1.
1. **Tablas de partida:** crear `sv_cfg_areas_negocio` y `sv_cfg_puntos_atencion` con el DDL original de `src/sv/migrations/001_cfg.sql`, que no tiene la columna nueva.
2. **Datos:** insertar las áreas `PRENEC` y `PREV-EMP` y los puntos SJ, GC, PARQUE y KIOSCO.
3. **029 dos veces:** correr la 029, y luego otra vez. Debe terminar sin error, con un solo `TELE`, activo y del área PRENEC.
4. **024 otra vez:** correr la 024 (con sus fuentes de PRENEC). `TELE` debe seguir activo.

- [ ] **Step 2: Consulta real del bootstrap**

Con el modelo nuevo, correr `getBootstrap(<id de PRENEC>)` y `getBootstrap(<id de PREV-EMP>)` contra ese MySQL. En la primera debe venir `TELE`; en la segunda no, y las dos deben traer los cuatro puntos sin área.

- [ ] **Step 3: Build del frontend**

`npm run build` en el worktree del frontend debe terminar sin errores.

- [ ] **Step 4: Limpieza**

`docker rm -fv` del contenedor.

## Después del plan

1. **Revisión final** de cada rama sobre su review package.
2. **Entrega de la migración 029 para Workbench**, como archivos:
   - `1_antes.sql`: muestra la tabla de puntos y verifica que la columna no existe.
   - `2_migracion_029.sql`: la migración con `USE serfuweb;`.
   - `3_despues.sql`: muestra la columna, la llave foránea y el punto `TELE`.
3. **Backend:** push con permiso del usuario (`fetch` antes y refspec explícito). Luego `deploy-mantix`, que corre el usuario.
4. **GenFlow:** con permiso del usuario, se mezcla a `main` (`--ff-only`), se hace push y build, se compara `.htaccess`, se respalda y se publica con `publicar-genflow.sh`. Al final se comparan los tamaños de los `assets/*.js` contra el sitio.
