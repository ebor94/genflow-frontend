# Fecha y hora en los historiales de gestiones — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que cada gestión de los historiales muestre su fecha y su hora ("14 dic 2026 · 15:30") en lugar del tiempo transcurrido ("hace 2 días").

**Architecture:** La tarjeta común `HistorialItem.vue` siempre muestra `fmtFechaHora(gest_fecha_hora)`. Con eso cambian la ficha de Prenecesidad, la de Empresariales y las ventanas de Salas, Reportes y supervisor. Se quita la prop `fechaCompleta`, que ya no tiene sentido. "Ver historial cross-área" (`HistorialClienteCompleto.vue`) dibuja sus gestiones sin esa tarjeta y se cambia aparte, igual.

**Tech Stack:** Vue 3 `<script setup>`, Tailwind, dayjs (locale `es`), Vitest + happy-dom + @vue/test-utils + @pinia/testing.

Spec: `docs/superpowers/specs/2026-12-16-historial-fecha-hora-design.md`.

## Global Constraints

- Repo GenFlow (crm-frontend), worktree `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-historial-fecha`, rama `feat/historial-fecha-hora`. Todos los comandos se corren desde esa carpeta.
- Solo cambia GenFlow; el servidor (mantix-backend) no se toca.
- Formato de la fecha: `fmtFechaHora` de `src/utils/format.js`, que usa `'DD MMM YYYY · HH:mm'` en español. Por ejemplo, "14 dic 2026 · 15:30". No se cambia el formato.
- La fecha va en el mismo lugar de hoy: a la derecha del resultado, en `text-xs text-text3 ml-auto`, con `data-testid="fecha-gestion"`. Sin `title`.
- Sin fecha, `fmtFechaHora` devuelve "—", igual que hoy.
- Fuera de alcance: los otros "hace X" que no son gestiones (`ProspectosCrossArea.vue`, las listas de clientes de Prenecesidad, SVC y PAP, las salas de velación). No se tocan.
- Textos, comentarios y nombres de prueba en español, como el resto del repo.
- Cada commit lo firma el modelo que lo hace, por ejemplo `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

---

### Task 1: La tarjeta del historial siempre muestra fecha y hora

**Files:**
- Modify: `src/components/common/HistorialItem.vue:6`, `:11-18`, `:44-46`
- Modify: `src/components/dashboard/GestionesAsesorModal.vue:105`
- Test: `src/components/common/__tests__/HistorialItem.spec.js`
- Test: `src/components/dashboard/__tests__/GestionesAsesorModal.spec.js`

**Interfaces:**
- Consumes: `fmtFechaHora(d)` de `src/utils/format.js` (devuelve `'—'` si no hay fecha).
- Produces: `HistorialItem` queda con las props `gestion` (Object, requerida) y `conVerFirma` (Boolean, default `true`). La prop `fechaCompleta` deja de existir. El elemento `[data-testid="fecha-gestion"]` muestra `fmtFechaHora(gestion.gest_fecha_hora)` y no tiene `title`.

- [ ] **Step 1: Cambiar las pruebas de la fecha en `HistorialItem.spec.js`**

En la línea 4 cambia el import:

```js
import { fmtFechaHora } from '@/utils/format';
```

Reemplaza las dos últimas pruebas del archivo ("con fecha-completa muestra la fecha y la hora exactas" y "sin la prop sigue mostrando la fecha relativa", líneas 75-85) por esta sola:

```js
  it('muestra la fecha y la hora de la gestión, sin title', () => {
    const w = mount(HistorialItem, { props: { gestion: { ...base, gest_canal: 'llamada' } } });
    const fecha = w.get('[data-testid="fecha-gestion"]');
    expect(fecha.text()).toBe(fmtFechaHora(base.gest_fecha_hora));
    expect(fecha.text()).toContain('18 nov 2026');
    expect(fecha.text()).toContain('10:40');
    expect(fecha.attributes('title')).toBeUndefined();
  });
```

El archivo debe seguir cerrando con `});` del `describe`.

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `npx vitest run src/components/common/__tests__/HistorialItem.spec.js`
Expected: FAIL en "muestra la fecha y la hora de la gestión, sin title": el texto es el relativo (por ejemplo "hace un mes") en lugar de "18 nov 2026 · 10:40".

- [ ] **Step 3: Cambiar `HistorialItem.vue`**

Línea 6, el import queda:

```js
import { fmtFecha, fmtFechaHora } from '@/utils/format';
```

El bloque de props (líneas 11-18) queda así, sin `fechaCompleta` ni su comentario:

```js
const props = defineProps({
  gestion: { type: Object, required: true },
  // Desde Salas se apaga: quien ve la sala no siempre tiene al cliente en su alcance,
  // y la imagen de la firma solo sale para quien lo tiene (spec 2026-12-03).
  conVerFirma: { type: Boolean, default: true }
});
```

El `span` de la fecha (líneas 44-46) queda en una línea, sin `title`:

```html
      <span class="text-xs text-text3 ml-auto" data-testid="fecha-gestion">{{ fmtFechaHora(gestion.gest_fecha_hora) }}</span>
```

- [ ] **Step 4: Correr la prueba y ver que pasa**

Run: `npx vitest run src/components/common/__tests__/HistorialItem.spec.js`
Expected: PASS, todas las pruebas del archivo.

- [ ] **Step 5: Quitar `fecha-completa` de la ventana del supervisor y ajustar su prueba**

En `src/components/dashboard/GestionesAsesorModal.vue`, línea 105:

```html
        <HistorialItem :gestion="g" />
```

En `src/components/dashboard/__tests__/GestionesAsesorModal.spec.js`:

1. Agrega este import después de `import BaseModal from '@/components/ui/BaseModal.vue';`:

```js
import { fmtFechaHora } from '@/utils/format';
```

2. En la primera prueba, cambia el nombre `'al abrir pide la página 1 del asesor en el rango y pinta las gestiones con fecha completa'` por `'al abrir pide la página 1 del asesor en el rango y pinta las gestiones con fecha y hora'`.

3. En esa misma prueba, reemplaza la línea

```js
    expect(w.findAllComponents(HistorialItem).every((c) => c.props('fechaCompleta') === true)).toBe(true);
```

por

```js
    expect(w.findAll('[data-testid="fecha-gestion"]').map((e) => e.text()))
      .toEqual([fmtFechaHora('2026-12-10T10:40:00'), fmtFechaHora('2026-12-10T10:40:00')]);
```

- [ ] **Step 6: Correr las pruebas de la tarjeta y de todas las vistas que la usan**

Run: `npx vitest run src/components/common/__tests__/HistorialItem.spec.js src/components/dashboard/__tests__/GestionesAsesorModal.spec.js src/components/salas/__tests__/GestionesSalaModal.spec.js src/components/reportes/__tests__/GestionesClienteModal.spec.js src/views/prenecesidad/__tests__/`
Expected: PASS en todos los archivos.

Run: `grep -rn "fechaCompleta\|fecha-completa" src`
Expected: sin resultados.

- [ ] **Step 7: Commit**

```bash
git add src/components/common/HistorialItem.vue src/components/common/__tests__/HistorialItem.spec.js src/components/dashboard/GestionesAsesorModal.vue src/components/dashboard/__tests__/GestionesAsesorModal.spec.js
git commit -m "feat(crm): el historial de gestiones muestra la fecha y la hora de cada gestión en vez del tiempo transcurrido

Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>"
```

(Cambia `Claude <Modelo>` por el nombre del modelo que hace el commit.)

---

### Task 2: "Ver historial cross-área" muestra fecha y hora

**Files:**
- Modify: `src/views/comun/HistorialClienteCompleto.vue:15`, `:162-164`
- Create: `src/views/comun/__tests__/HistorialClienteCompleto.fechas.spec.js`

**Interfaces:**
- Consumes: `fmtFechaHora(d)` de `src/utils/format.js`; `personasApi.historialCompleto(personaId)` de `src/api/personasApi.js`, que devuelve el cuerpo de la respuesta `{ success, data }`. La vista guarda `r.data`, que trae `persona`, `prospectos`, `gestiones`, `total_prospectos`, `total_gestiones` y `areas_con_actividad`.
- Produces: cada gestión del timeline tiene un `[data-testid="fecha-gestion"]` con `fmtFechaHora(g.gest_fecha_hora)`, sin `title`.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `src/views/comun/__tests__/HistorialClienteCompleto.fechas.spec.js`:

```js
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { personaId: '5' } }),
  useRouter: () => ({ back: vi.fn(), push: vi.fn() })
}));
vi.mock('@/api/personasApi', () => ({ personasApi: { historialCompleto: vi.fn() } }));

import { personasApi } from '@/api/personasApi';
import { fmtFechaHora } from '@/utils/format';
import HistorialClienteCompleto from '@/views/comun/HistorialClienteCompleto.vue';

const ASESOR = { usr_nombre: 'Carmen', usr_apellido: 'Contreras' };
const DATOS = {
  persona: { persona_nombre: 'Ana', persona_apellido: 'Ruiz', persona_telefono_principal: '3001234567' },
  prospectos: [],
  gestiones: [
    { gest_id: 2, gest_fecha_hora: '2026-12-14T15:30:00', gest_canal: 'llamada', asesor: ASESOR },
    { gest_id: 1, gest_fecha_hora: '2026-11-18T10:40:00', gest_canal: 'whatsapp', asesor: ASESOR }
  ],
  total_prospectos: 0,
  total_gestiones: 2,
  areas_con_actividad: []
};

enableAutoUnmount(afterEach);

describe('HistorialClienteCompleto — fecha de cada gestión', () => {
  it('muestra la fecha y la hora de cada gestión, sin title y sin "hace"', async () => {
    personasApi.historialCompleto.mockResolvedValue({ success: true, data: DATOS });
    const w = mount(HistorialClienteCompleto, { global: { plugins: [createTestingPinia({ createSpy: vi.fn })] } });
    await flushPromises();

    expect(personasApi.historialCompleto).toHaveBeenCalledWith(5);
    const fechas = w.findAll('[data-testid="fecha-gestion"]');
    expect(fechas.map((e) => e.text())).toEqual([fmtFechaHora('2026-12-14T15:30:00'), fmtFechaHora('2026-11-18T10:40:00')]);
    expect(fechas[0].text()).toContain('15:30');
    expect(fechas.every((e) => e.attributes('title') === undefined)).toBe(true);
    expect(w.text()).not.toContain('hace ');
  });
});
```

- [ ] **Step 2: Correr la prueba y ver que falla**

Run: `npx vitest run src/views/comun/__tests__/HistorialClienteCompleto.fechas.spec.js`
Expected: FAIL: no hay ningún `[data-testid="fecha-gestion"]` (la lista sale vacía, `[]` en lugar de las dos fechas).

- [ ] **Step 3: Cambiar `HistorialClienteCompleto.vue`**

Línea 15, el import queda (`fmtRelativo` no tiene otro uso en este archivo):

```js
import { fmtFecha, fmtFechaHora } from '@/utils/format';
```

El `span` de la fecha de cada gestión (líneas 162-164) queda en una línea, sin `title`:

```html
              <span class="text-xs text-text3 ml-auto" data-testid="fecha-gestion">{{ fmtFechaHora(g.gest_fecha_hora) }}</span>
```

- [ ] **Step 4: Correr la prueba y ver que pasa**

Run: `npx vitest run src/views/comun/__tests__/HistorialClienteCompleto.fechas.spec.js`
Expected: PASS.

Run: `grep -n "fmtRelativo" src/views/comun/HistorialClienteCompleto.vue src/components/common/HistorialItem.vue`
Expected: sin resultados.

- [ ] **Step 5: Correr toda la suite y el build**

Run: `npx vitest run`
Expected: todos los archivos pasan.

Run: `npm run build`
Expected: termina con código 0.

- [ ] **Step 6: Commit**

```bash
git add src/views/comun/HistorialClienteCompleto.vue src/views/comun/__tests__/HistorialClienteCompleto.fechas.spec.js
git commit -m "feat(crm): el historial cross-área muestra la fecha y la hora de cada gestión

Co-Authored-By: Claude <Modelo> <noreply@anthropic.com>"
```

(Cambia `Claude <Modelo>` por el nombre del modelo que hace el commit.)
