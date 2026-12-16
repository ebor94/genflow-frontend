import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { useProspectosStore } from '@/stores/useProspectosStore';
import { useConfigStore } from '@/stores/useConfigStore';
import { useToastStore } from '@/stores/useToastStore';
import EditarComercialModal from '@/components/crm/EditarComercialModal.vue';

enableAutoUnmount(afterEach);

const FUENTES = [
  { fuente_id: 4, fuente_nombre: 'Referido', fuente_activa: 1 },
  { fuente_id: 5, fuente_nombre: 'Encuestas', fuente_activa: 1 },
  { fuente_id: 6, fuente_nombre: 'Vieja', fuente_activa: 0 }
];
const PUNTOS = [
  { punto_id: 2, punto_codigo: 'GC', punto_nombre: 'Gran Colombia', punto_activo: 1 },
  { punto_id: 7, punto_codigo: 'TELE', punto_nombre: 'Telemercadeo', punto_activo: 1 },
  { punto_id: 8, punto_codigo: 'OLD', punto_nombre: 'Cerrado', punto_activo: 0 }
];
const PROSP = {
  prosp_id: 900, prosp_fuente_id: 4, prosp_punto_id: 2, prosp_prioridad: 3,
  prosp_nota_inicial: 'Llamar en la tarde',
  punto: { punto_id: 2, punto_codigo: 'GC', punto_nombre: 'Gran Colombia' },
  fuente: { fuente_id: 4, fuente_nombre: 'Referido' }
};

function montar(prospecto = PROSP) {
  const pinia = createTestingPinia({ createSpy: vi.fn });
  useConfigStore().actual = { fuentes: FUENTES, puntos: PUNTOS };
  const w = mount(EditarComercialModal, {
    props: { open: true, prospecto },
    global: { plugins: [pinia], stubs: { teleport: true } }
  });
  return { w, store: useProspectosStore(), toast: useToastStore() };
}
const sel = (w, id) => w.get(`[data-testid="${id}"]`);
const textos = (w, id) => sel(w, id).findAll('option').map((o) => o.text());
const guardar = async (w) => { await w.get('[data-testid="guardar"]').trigger('click'); await flushPromises(); };

describe('EditarComercialModal', () => {
  it('abre con los valores actuales', () => {
    const { w } = montar();
    expect(sel(w, 'campo-fuente').element.value).toBe('4');
    expect(sel(w, 'campo-punto').element.value).toBe('2');
    expect(w.get('[data-testid="campo-prioridad"] select').element.value).toBe('3');
    expect(w.get('[data-testid="campo-nota"] textarea').element.value).toBe('Llamar en la tarde');
  });

  it('ofrece las fuentes y los puntos activos del área, y la opción de dejarlos vacíos', () => {
    const { w } = montar();
    expect(textos(w, 'campo-fuente')).toEqual(['Sin fuente', 'Referido', 'Encuestas']);
    expect(textos(w, 'campo-punto')).toEqual(['Sin punto', 'GC — Gran Colombia', 'TELE — Telemercadeo']);
  });

  it('un punto que ya tenía y no está en la lista sigue como opción', () => {
    const { w } = montar({ ...PROSP, prosp_punto_id: 9, punto: { punto_id: 9, punto_codigo: 'PARQUE', punto_nombre: 'Parque' } });
    expect(textos(w, 'campo-punto')).toContain('PARQUE — Parque');
    expect(sel(w, 'campo-punto').element.value).toBe('9');
  });

  it('envía solo lo que cambió, con números y null', async () => {
    const { w, store, toast } = montar();
    await sel(w, 'campo-punto').setValue('');
    await w.get('[data-testid="campo-prioridad"] select').setValue('2');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_punto_id: null, prosp_prioridad: 2 });
    expect(toast.success).toHaveBeenCalledWith('Datos guardados');
    expect(w.emitted('guardado')).toHaveLength(1);
    expect(w.emitted('update:open')).toEqual([[false]]);
  });

  it('cambiar la fuente la envía como número', async () => {
    const { w, store } = montar();
    await sel(w, 'campo-fuente').setValue('5');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_fuente_id: 5 });
  });

  it('la nota se envía sin espacios sobrantes', async () => {
    const { w, store } = montar();
    await w.get('[data-testid="campo-nota"] textarea').setValue('  Llamar en la mañana ');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_nota_inicial: 'Llamar en la mañana' });
  });

  it('sin cambios se cierra sin llamar al backend', async () => {
    const { w, store } = montar();
    await guardar(w);
    expect(store.actualizar).not.toHaveBeenCalled();
    expect(w.emitted('update:open')).toEqual([[false]]);
  });

  it('abre con el número de orden actual y el campo admite hasta 20 caracteres', () => {
    const { w } = montar({ ...PROSP, prosp_orden_servicio: '42662' });
    expect(sel(w, 'campo-orden').element.value).toBe('42662');
    expect(sel(w, 'campo-orden').attributes('maxlength')).toBe('20');
    expect(sel(w, 'campo-orden').attributes('placeholder')).toBe('Ej. 42662');
    expect(w.get('label[for="editar-comercial-orden"]').text()).toBe('Número de orden (contrato)');
  });

  it('el número de orden se envía sin espacios', async () => {
    const { w, store } = montar();
    await sel(w, 'campo-orden').setValue(' 42 662 ');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_orden_servicio: '42662' });
  });

  it('borrar el número de orden lo envía como null', async () => {
    const { w, store } = montar({ ...PROSP, prosp_orden_servicio: '42662' });
    await sel(w, 'campo-orden').setValue('   ');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_orden_servicio: null });
  });

  it('el mismo número con espacios no cuenta como cambio', async () => {
    const { w, store } = montar({ ...PROSP, prosp_orden_servicio: '42662' });
    await sel(w, 'campo-orden').setValue(' 42662');
    await guardar(w);
    expect(store.actualizar).not.toHaveBeenCalled();
  });

  it('el número de orden de parque abre con el actual, admite 20 caracteres y lleva la ayuda del cero', () => {
    const { w } = montar({ ...PROSP, prosp_orden_parque: '024132' });
    expect(sel(w, 'campo-orden-parque').element.value).toBe('024132');
    expect(sel(w, 'campo-orden-parque').attributes('maxlength')).toBe('20');
    expect(w.get('label[for="editar-comercial-orden-parque"]').text()).toBe('N.º orden de parque');
    expect(sel(w, 'ayuda-orden-parque').text()).toBe('Con el cero adelante, ej. 024132');
    expect(sel(w, 'campo-orden-parque').attributes('aria-describedby')).toBe('editar-comercial-orden-parque-ayuda');
  });

  it('el número de orden de parque se envía sin espacios y con el cero', async () => {
    const { w, store } = montar();
    await sel(w, 'campo-orden-parque').setValue(' 024 132 ');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_orden_parque: '024132' });
  });

  it('borrar el número de orden de parque lo envía como null', async () => {
    const { w, store } = montar({ ...PROSP, prosp_orden_parque: '024132' });
    await sel(w, 'campo-orden-parque').setValue('   ');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_orden_parque: null });
  });

  it('el mismo número de orden de parque con espacios no cuenta como cambio', async () => {
    const { w, store } = montar({ ...PROSP, prosp_orden_parque: '024132' });
    await sel(w, 'campo-orden-parque').setValue(' 024132 ');
    await guardar(w);
    expect(store.actualizar).not.toHaveBeenCalled();
  });

  it('error: aviso y sigue abierta', async () => {
    const { w, store, toast } = montar();
    store.actualizar.mockRejectedValue({ response: { data: { message: 'Fuera de tu grupo' } } });
    await w.get('[data-testid="campo-prioridad"] select').setValue('1');
    await guardar(w);
    expect(toast.error).toHaveBeenCalledWith('Fuera de tu grupo');
    expect(w.emitted('update:open')).toBeUndefined();
  });

  it('sin venta cerrada ni día no muestra el día de pago', () => {
    const { w } = montar({ ...PROSP, prosp_area_id: 1, estado: { estado_es_ganado: 0 } });
    expect(w.find('[data-testid="campo-dia-pago"]').exists()).toBe(false);
  });

  it('con la venta cerrada en Prenecesidad lo muestra vacío, con los días del 1 al 31', () => {
    const { w } = montar({ ...PROSP, prosp_area_id: 1, estado: { estado_es_ganado: 1 } });
    expect(w.get('label[for="editar-comercial-dia-pago"]').text()).toBe('Día de pago (cada mes)');
    expect(sel(w, 'campo-dia-pago').element.value).toBe('');
    expect(textos(w, 'campo-dia-pago')).toEqual(['Sin día', ...Array.from({ length: 31 }, (_, i) => String(i + 1))]);
  });

  it('en otra área con venta cerrada no lo muestra', () => {
    const { w } = montar({ ...PROSP, prosp_area_id: 2, estado: { estado_es_ganado: 1 } });
    expect(w.find('[data-testid="campo-dia-pago"]').exists()).toBe(false);
  });

  it('si el cliente ya tiene día, lo muestra y envía el cambio como número', async () => {
    const { w, store } = montar({ ...PROSP, prosp_dia_pago: 15 });
    expect(sel(w, 'campo-dia-pago').element.value).toBe('15');
    await sel(w, 'campo-dia-pago').setValue('20');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_dia_pago: 20 });
  });

  it('dejarlo sin día envía null', async () => {
    const { w, store } = montar({ ...PROSP, prosp_dia_pago: 15 });
    await sel(w, 'campo-dia-pago').setValue('');
    await guardar(w);
    expect(store.actualizar).toHaveBeenCalledWith(900, { prosp_dia_pago: null });
  });
});
