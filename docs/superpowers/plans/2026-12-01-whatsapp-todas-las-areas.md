# Canal WhatsApp en todas las áreas: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que el canal WhatsApp de Registrar gestión valga en todas las áreas, no solo en Prenecesidad.

**Architecture:** se quita la restricción por área en los dos lados.
- **Backend:** `reglasCanal` deja de decidir si un canal está permitido y solo dice si la gestión exige firma (Presencial en Prenecesidad). El controlador pierde el 422 de WhatsApp.
- **GenFlow:** ofrece siempre los cuatro canales.

**Tech Stack:**
- **Backend:** Express 4, Sequelize 6, Jest y supertest.
- **GenFlow:** Vue 3 (`<script setup>`), Pinia, Vitest (happy-dom), @vue/test-utils y @pinia/testing.

**Spec:** `docs/superpowers/specs/2026-12-01-whatsapp-todas-las-areas-design.md` (commit 03b2495).

## Global Constraints

- Todos los canales (`llamada`, `whatsapp`, `presencial`, `correo`) valen en todas las áreas. Ninguna respuesta del backend lleva el texto "El canal WhatsApp solo está disponible en Prenecesidad".
- `reglasCanal(canal, areaId)` devuelve solo `{ exigeFirma }`, sin `permitido`.
  - Solo `'presencial'` consulta `SvArea.findByPk(areaId, { attributes: ['area_codigo'] })`.
  - `exigeFirma` es `true` solo si `area_codigo === AREAS.PRENEC`.
- El orden de respuestas de `POST /api/sv/gestiones` no cambia, salvo que desaparece el 422 de WhatsApp:
  1. validación del cuerpo (422 "Datos inválidos");
  2. 404 o 403 del prospecto;
  3. `reglasCanal`;
  4. 422 "La gestión presencial en Prenecesidad requiere la firma del cliente. Si no ves el recuadro para firmar, cierra GenFlow y vuelve a abrirlo.";
  5. la firma que no se exige se descarta.
- GenFlow ofrece siempre, en este orden: `📞 Llamada`, `💬 WhatsApp`, `🤝 Presencial`, `✉️ Correo`.
  - El canal por defecto sigue siendo `'llamada'`.
  - La firma sigue siendo solo para Presencial en Prenecesidad (`pideFirma` no cambia).
- Sin migración.
- **Commits:**
  - en español, con prefijo `feat(sv):`, `feat(crm):` o `test(...)`;
  - terminan con la línea `Co-Authored-By` del modelo que los escribe;
  - nunca push, rebase ni tocar otros checkouts.
- Los archivos del backend están en `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/mantix-backend-wa-todas`. Los de GenFlow, en `/Users/bortega/Shared/Files From c.localized/apps/mantix/.wt/crm-frontend-wa-todas`. Las dos carpetas están en la rama `feat/whatsapp-todas-las-areas`.

---

### Task 1: Backend: WhatsApp vale en todas las áreas

**Files:**
- Modify: `src/sv/services/gestiones.service.js:197-212` (`CANAL_WHATSAPP`, `CANAL_PRESENCIAL`, `reglasCanal`)
- Modify: `src/sv/controllers/gestiones.controller.js:38-42` (`create`)
- Test: `tests/gestiones.service.test.js:44-75` (bloque `describe('gestiones.service.reglasCanal', …)`)
- Test: `tests/gestiones.routes.test.js` (beforeEach de la línea 84, bloque `describe('POST /api/sv/gestiones — canal WhatsApp', …)`, líneas 365 y 376)
- Test: `tests/validacionesFecha.test.js:13-16` (mock de `reglasCanal`)

**Interfaces:**
- Produces: `reglasCanal(canal: string, areaId: number) → Promise<{ exigeFirma: boolean }>`, exportada igual que hoy desde `gestiones.service.js`. `module.exports` no cambia.

- [ ] **Step 1: Escribir las pruebas del servicio que fallan**

En `tests/gestiones.service.test.js`, reemplaza el bloque entero `describe('gestiones.service.reglasCanal', () => { … });` (hoy en las líneas 44-75) por:

```js
describe('gestiones.service.reglasCanal', () => {
  test.each([
    ['llamada', 1], ['llamada', 2],
    ['whatsapp', 1], ['whatsapp', 2],
    ['correo', 1], ['correo', 2]
  ])('%s en el área %i vale sin firma y sin consultar el área', async (canal, areaId) => {
    expect(await reglasCanal(canal, areaId)).toEqual({ exigeFirma: false });
    expect(SvArea.findByPk).not.toHaveBeenCalled();
  });

  test('presencial en Prenecesidad exige firma', async () => {
    SvArea.findByPk.mockResolvedValue({ area_codigo: 'PRENEC' });
    expect(await reglasCanal('presencial', 1)).toEqual({ exigeFirma: true });
    expect(SvArea.findByPk).toHaveBeenCalledWith(1, { attributes: ['area_codigo'] });
  });

  test('presencial en otra área o en un área que no existe no exige firma', async () => {
    SvArea.findByPk.mockResolvedValue({ area_codigo: 'PREV-EMP' });
    expect(await reglasCanal('presencial', 2)).toEqual({ exigeFirma: false });
    SvArea.findByPk.mockResolvedValue(null);
    expect(await reglasCanal('presencial', 99)).toEqual({ exigeFirma: false });
  });
});
```

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run (en el worktree del backend): `npx jest tests/gestiones.service.test.js -t reglasCanal`

Expected: FAIL.
- Los seis casos de `test.each` fallan porque hoy la respuesta trae `permitido`. Los de `whatsapp` además consultan `SvArea.findByPk`.
- Las dos pruebas de presencial fallan por `permitido: true`.

- [ ] **Step 3: Cambiar `reglasCanal`**

En `src/sv/services/gestiones.service.js`, reemplaza desde `const CANAL_WHATSAPP = 'whatsapp';` hasta el cierre de `reglasCanal` (hoy en las líneas 197-210) por:

```js
const CANAL_PRESENCIAL = 'presencial';

// Reglas por canal en el área del prospecto (specs 2026-11-30 y 2026-12-01):
// todos los canales valen en todas las áreas, y solo Presencial en Prenecesidad
// exige la firma del cliente como constancia de la visita. Los demás canales no consultan nada.
async function reglasCanal(canal, areaId) {
  if (canal !== CANAL_PRESENCIAL) return { exigeFirma: false };
  const area = await SvArea.findByPk(areaId, { attributes: ['area_codigo'] });
  return { exigeFirma: area?.area_codigo === AREAS.PRENEC };
}
```

`module.exports = { crear, historial, resumenDia, reglasCanal, firmaDe };` no cambia.

- [ ] **Step 4: Correr las pruebas del servicio y ver que pasan**

Run: `npx jest tests/gestiones.service.test.js`

Expected: PASS, el archivo entero.

- [ ] **Step 5: Commit del servicio**

```bash
git add src/sv/services/gestiones.service.js tests/gestiones.service.test.js
git commit -m "feat(sv): WhatsApp vale en todas las áreas y reglasCanal solo dice si exige firma

Co-Authored-By: <línea de tu modelo>"
```

- [ ] **Step 6: Ajustar las pruebas de la ruta y de validaciones para que fallen**

En `tests/gestiones.routes.test.js`:

1. En el `beforeEach` de nivel superior (hoy en la línea 84), cambia:
   ```js
   gestiones.reglasCanal.mockResolvedValue({ permitido: true, exigeFirma: false });
   ```
   por:
   ```js
   gestiones.reglasCanal.mockResolvedValue({ exigeFirma: false });
   ```
2. En el bloque `describe('POST /api/sv/gestiones — firma de la visita presencial', …)` hay dos líneas iguales (hoy en las líneas 365 y 376):
   ```js
   gestiones.reglasCanal.mockResolvedValue({ permitido: true, exigeFirma: true });
   ```
   Cambia las dos por:
   ```js
   gestiones.reglasCanal.mockResolvedValue({ exigeFirma: true });
   ```
3. En el bloque `describe('POST /api/sv/gestiones — canal WhatsApp', …)`, reemplaza las dos primeras pruebas:
   - `'whatsapp en un prospecto de Prenecesidad → 201'`;
   - `'whatsapp en un prospecto de otra área → 422 con el mensaje y no registra'`.

   En su lugar va esta sola prueba:
   ```js
   test('whatsapp → 201 y registra con el canal: no hay regla por área', async () => {
     const r = await request(await app(ASESOR)).post('/api/sv/gestiones').send({ ...GESTION, gest_canal: 'whatsapp' });
     expect(r.status).toBe(201);
     expect(gestiones.reglasCanal).toHaveBeenCalledWith('whatsapp', 1);
     expect(gestiones.crear).toHaveBeenCalledWith(expect.objectContaining({ gest_canal: 'whatsapp' }), 10);
   });
   ```
   Las otras tres pruebas del bloque se quedan como están:
   - `'un canal inventado sigue dando 422 Datos inválidos…'`;
   - `'fuera de alcance responde 403 antes de mirar el canal'`;
   - `'los canales de siempre también pasan por la regla…'`.

En `tests/validacionesFecha.test.js`, cambia el mock (hoy en la línea 15):
```js
  reglasCanal: jest.fn().mockResolvedValue({ permitido: true, exigeFirma: false })
```
por:
```js
  reglasCanal: jest.fn().mockResolvedValue({ exigeFirma: false })
```

- [ ] **Step 7: Correr las pruebas de la ruta y ver que fallan**

Run: `npx jest tests/gestiones.routes.test.js tests/validacionesFecha.test.js`

Expected: FAIL. Sin `permitido` en el mock, el controlador de hoy responde 422 "El canal WhatsApp solo está disponible en Prenecesidad" en cada `POST /api/sv/gestiones` que llega a `reglasCanal`. Fallan, entre otras:
- `'whatsapp → 201 y registra con el canal: no hay regla por área'`;
- `'asesor sobre su propio prospecto → 201 a nombre suyo'`;
- las de `validacionesFecha` que esperan 201.

- [ ] **Step 8: Quitar el 422 de WhatsApp del controlador**

En `src/sv/controllers/gestiones.controller.js`, función `create`, borra estas tres líneas (hoy en las líneas 40-42):

```js
    if (!reglas.permitido) {
      return fail(res, 422, ERROR_CODES.VALIDATION_ERROR, 'El canal WhatsApp solo está disponible en Prenecesidad');
    }
```

El resto de `create` queda igual. Así queda el tramo:

```js
    // Las reglas del canal se miran después del alcance, para no revelar el área de un prospecto ajeno.
    const reglas = await gestiones.reglasCanal(req.body.gest_canal, p.prosp_area_id);
    const { firma, ...sinFirma } = req.body;
    if (reglas.exigeFirma && !firma) {
```

- [ ] **Step 9: Correr las pruebas y ver que pasan**

Run: `npx jest tests/gestiones.routes.test.js tests/gestiones.service.test.js tests/validacionesFecha.test.js tests/gestionesFirma.models.test.js tests/gestionesFirma.validation.test.js`

Expected: PASS, los cinco archivos.

Run: `grep -rn "solo está disponible en Prenecesidad\|CANAL_WHATSAPP\|permitido" src/sv/services/gestiones.service.js src/sv/controllers/gestiones.controller.js tests/gestiones.routes.test.js tests/gestiones.service.test.js tests/validacionesFecha.test.js`

Expected: sin salida.

- [ ] **Step 10: Commit del controlador**

```bash
git add src/sv/controllers/gestiones.controller.js tests/gestiones.routes.test.js tests/validacionesFecha.test.js
git commit -m "feat(sv): el registro de gestiones ya no rechaza WhatsApp fuera de Prenecesidad

Co-Authored-By: <línea de tu modelo>"
```

---

### Task 2: GenFlow: Registrar gestión ofrece WhatsApp en todas las áreas

**Files:**
- Modify: `src/components/crm/RegistrarGestion.vue:187-199` (`esDePrenec`, `opcCanales`)
- Test: `src/components/crm/__tests__/RegistrarGestion.canal.spec.js`

**Interfaces:**
- Consumes: el backend de la Task 1 acepta `gest_canal: 'whatsapp'` en cualquier área. GenFlow no llama nada nuevo.
- Produces: nada que use otra tarea.

- [ ] **Step 1: Escribir las pruebas que fallan**

En `src/components/crm/__tests__/RegistrarGestion.canal.spec.js`, dentro de `describe('RegistrarGestion: canal WhatsApp', …)`:

1. Reemplaza la prueba `'en otra área quedan los tres canales de siempre'` por:
   ```js
   it('en otra área también ofrece Llamada, WhatsApp, Presencial y Correo, en ese orden', async () => {
     const w = await abrir(2);
     expect(canales(w)).toEqual(['📞 Llamada', '💬 WhatsApp', '🤝 Presencial', '✉️ Correo']);
   });
   ```
2. Reemplaza la prueba `'si el área del prospecto no está en las del usuario, no ofrece WhatsApp'` por:
   ```js
   it('si el área del prospecto no está en las del usuario (p. ej. un SUPER_ADMIN), también ofrece WhatsApp', async () => {
     const w = await abrir(1, { areas: [{ area_id: 2, area_codigo: 'PREV-EMP' }] });
     expect(canales(w)).toContain('💬 WhatsApp');
   });
   ```
3. Agrega esta prueba al final del mismo `describe`:
   ```js
   it('con WhatsApp en otra área envía gest_canal whatsapp y no pide firma', async () => {
     const w = await abrir(2);
     await selectCanal(w).setValue('whatsapp');
     expect(w.find('[data-testid="seccion-firma"]').exists()).toBe(false);
     await w.findAll('select')[1].setValue('3');
     await w.findAll('button').find((b) => b.text().trim() === 'Registrar').trigger('click');
     await flushPromises();
     const registrar = useGestionesStore(pinia).registrar;
     expect(registrar).toHaveBeenCalledWith(expect.objectContaining({
       gest_prosp_id: 900, gest_canal: 'whatsapp', gest_duracion_seg: null
     }));
     expect(registrar.mock.calls[0][0]).not.toHaveProperty('firma');
   });
   ```

Las demás pruebas del archivo se quedan como están.

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run (en el worktree de GenFlow): `npx vitest run src/components/crm/__tests__/RegistrarGestion.canal.spec.js`

Expected: FAIL en las tres pruebas nuevas o cambiadas.
- En el área 2 la lista tiene tres canales.
- Con un área ajena no aparece WhatsApp.
- Elegir `'whatsapp'` en el área 2 no envía `gest_canal: 'whatsapp'`.

- [ ] **Step 3: Ofrecer siempre los cuatro canales**

En `src/components/crm/RegistrarGestion.vue`, reemplaza el tramo que hoy va de `// WhatsApp es solo de Prenecesidad (spec 2026-11-30): se ofrece según el área` hasta el cierre de `opcCanales` (líneas 187-199) por:

```js
// ¿El prospecto es de Prenecesidad? Lo usa la firma de la visita presencial (pideFirma).
const esDePrenec = computed(() => {
  const areaId = props.prospecto?.prosp_area_id;
  return auth.areasAccesibles.some((a) => a.area_id === areaId && a.area_codigo === 'PRENEC');
});

// Los cuatro canales valen en todas las áreas (spec 2026-12-01). El backend aplica la misma regla.
const opcCanales = [
  { value: 'llamada', label: '📞 Llamada' },
  { value: 'whatsapp', label: '💬 WhatsApp' },
  { value: 'presencial', label: '🤝 Presencial' },
  { value: 'correo', label: '✉️ Correo' }
];
```

La plantilla no cambia: `<BaseSelect v-if="!modoSala" v-model="form.gest_canal" label="Canal" :options="opcCanales" required />` sigue igual. `pideFirma` y `ETIQUETAS_CANAL` tampoco cambian.

- [ ] **Step 4: Correr las pruebas y ver que pasan**

Run: `npx vitest run src/components/crm/__tests__/RegistrarGestion.canal.spec.js src/components/crm/__tests__/RegistrarGestion.firma.spec.js`

Expected: PASS, los dos archivos.

Run: `npx vitest run`

Expected: PASS, la suite entera.

Run: `npm run build`

Expected: termina sin errores.

- [ ] **Step 5: Commit**

```bash
git add src/components/crm/RegistrarGestion.vue src/components/crm/__tests__/RegistrarGestion.canal.spec.js
git commit -m "feat(crm): Registrar gestión ofrece WhatsApp en todas las áreas

Co-Authored-By: <línea de tu modelo>"
```
