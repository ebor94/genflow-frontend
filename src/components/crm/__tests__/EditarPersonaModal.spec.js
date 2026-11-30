import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { createTestingPinia } from '@pinia/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/api/personasApi', () => ({ personasApi: { update: vi.fn() } }));

import { personasApi } from '@/api/personasApi';
import { useToastStore } from '@/stores/useToastStore';
import BaseInput from '@/components/ui/BaseInput.vue';
import EditarPersonaModal from '@/components/crm/EditarPersonaModal.vue';

enableAutoUnmount(afterEach);

const PERSONA = {
  persona_id: 500, persona_nombre: 'MARTA', persona_apellido: 'GOMEZ',
  persona_telefono_principal: '3001234567', persona_telefono_alterno: null,
  persona_email: null, persona_documento_tipo: 'CC', persona_documento_num: '1090123456',
  persona_direccion: null, persona_barrio: 'Centro', persona_ciudad: 'Cucuta',
  persona_fecha_nacimiento: '1958-03-14', persona_genero: 'F'
};

function montar(props = {}) {
  return mount(EditarPersonaModal, {
    props: { open: true, persona: PERSONA, ...props },
    global: { plugins: [createTestingPinia({ createSpy: vi.fn })], stubs: { teleport: true } }
  });
}
const campo = (w, label) => w.findAllComponents(BaseInput).find((c) => c.props('label') === label).find('input');
const guardar = async (w) => { await w.get('[data-testid="guardar"]').trigger('click'); await flushPromises(); };

beforeEach(() => {
  personasApi.update.mockReset();
  personasApi.update.mockResolvedValue({ data: {} });
});

describe('EditarPersonaModal', () => {
  it('abre con los datos actuales', () => {
    const w = montar();
    expect(campo(w, 'Nombres').element.value).toBe('MARTA');
    expect(campo(w, 'Teléfono principal').element.value).toBe('3001234567');
    expect(campo(w, 'Teléfono alterno').element.value).toBe('');
    expect(w.get('[data-testid="campo-documento-tipo"]').element.value).toBe('CC');
    expect(w.get('[data-testid="campo-nacimiento"]').element.value).toBe('1958-03-14');
    expect(w.get('[data-testid="campo-genero"]').element.value).toBe('F');
  });

  it('envía solo los campos que cambiaron, avisa y se cierra', async () => {
    const w = montar();
    await campo(w, 'Barrio').setValue('La Riviera');
    await w.get('[data-testid="campo-genero"]').setValue('');
    await guardar(w);
    expect(personasApi.update).toHaveBeenCalledWith(500, { persona_barrio: 'La Riviera', persona_genero: '' });
    expect(useToastStore().success).toHaveBeenCalledWith('Datos guardados');
    expect(w.emitted('guardado')).toHaveLength(1);
    expect(w.emitted('update:open')).toEqual([[false]]);
  });

  it('recorta los espacios y no cuenta como cambio un valor igual con espacios', async () => {
    const w = montar();
    await campo(w, 'Nombres').setValue('  MARTA  ');
    await campo(w, 'Barrio').setValue(' La Riviera ');
    await guardar(w);
    expect(personasApi.update).toHaveBeenCalledWith(500, { persona_barrio: 'La Riviera' });
  });

  it('sin cambios se cierra sin llamar al backend', async () => {
    const w = montar();
    await guardar(w);
    expect(personasApi.update).not.toHaveBeenCalled();
    expect(w.emitted('update:open')).toEqual([[false]]);
    expect(w.emitted('guardado')).toBeUndefined();
  });

  it('nombres vacíos: aviso y no guarda', async () => {
    const w = montar();
    await campo(w, 'Nombres').setValue(' ');
    await guardar(w);
    expect(useToastStore().warning).toHaveBeenCalledWith('Nombres requeridos');
    expect(personasApi.update).not.toHaveBeenCalled();
  });

  it('teléfono principal vacío: aviso y no guarda', async () => {
    const w = montar();
    await campo(w, 'Teléfono principal').setValue('');
    await guardar(w);
    expect(useToastStore().warning).toHaveBeenCalledWith('Teléfono principal requerido');
    expect(personasApi.update).not.toHaveBeenCalled();
  });

  it('teléfono de otra persona: mensaje en la ventana, sin toast y sigue abierta', async () => {
    personasApi.update.mockRejectedValue({ response: { status: 409, data: {
      error: 'DUPLICATE_PHONE', errors: { persona: { persona_nombre: 'JORGE', persona_apellido: 'PEREZ' } }
    } } });
    const w = montar();
    await campo(w, 'Teléfono principal').setValue('3009998877');
    await guardar(w);
    expect(w.get('[data-testid="error-duplicado"]').text()).toBe('Ese teléfono ya es de JORGE PEREZ');
    expect(useToastStore().error).not.toHaveBeenCalled();
    expect(w.emitted('update:open')).toBeUndefined();
  });

  it('otro error: aviso de error y sigue abierta con lo escrito', async () => {
    personasApi.update.mockRejectedValue({ response: { data: { message: 'Datos inválidos' } } });
    const w = montar();
    await campo(w, 'Email').setValue('marta@');
    await guardar(w);
    expect(useToastStore().error).toHaveBeenCalledWith('Datos inválidos');
    expect(w.emitted('update:open')).toBeUndefined();
    expect(campo(w, 'Email').element.value).toBe('marta@');
  });

  it('mientras guarda no envía dos veces', async () => {
    personasApi.update.mockReturnValue(new Promise(() => {}));
    const w = montar();
    await campo(w, 'Barrio').setValue('La Riviera');
    await w.get('[data-testid="guardar"]').trigger('click');
    await w.get('[data-testid="guardar"]').trigger('click');
    expect(personasApi.update).toHaveBeenCalledTimes(1);
  });

  describe('aviso del alterno', () => {
    const aviso = (w) => w.find('[data-testid="aviso-alterno"]');

    it('aparece al cambiar el principal con el alterno vacío', async () => {
      const w = montar();
      expect(aviso(w).exists()).toBe(false);
      await campo(w, 'Teléfono principal').setValue('3009998877');
      expect(aviso(w).text()).toBe('El número anterior quedará como alterno');
    });

    it('no aparece si el alterno tiene otro número', async () => {
      const w = montar({ persona: { ...PERSONA, persona_telefono_alterno: '3105556677' } });
      await campo(w, 'Teléfono principal').setValue('3009998877');
      expect(aviso(w).exists()).toBe(false);
    });

    it('aparece si el nuevo principal es el alterno (intercambio)', async () => {
      const w = montar({ persona: { ...PERSONA, persona_telefono_alterno: '3105556677' } });
      await campo(w, 'Teléfono principal').setValue('310 555 6677');
      expect(aviso(w).exists()).toBe(true);
    });

    it('no aparece si el principal solo cambió de formato', async () => {
      const w = montar();
      await campo(w, 'Teléfono principal').setValue('300 123 4567');
      expect(aviso(w).exists()).toBe(false);
    });
  });

  it('avisa en qué otras áreas está el cliente', () => {
    const w = montar({ otrasAreas: ['Servicio al cliente', 'PAP'] });
    expect(w.get('[data-testid="aviso-otras-areas"]').text())
      .toBe('Este cliente también está en Servicio al cliente, PAP; los cambios se verán allí.');
    expect(montar().find('[data-testid="aviso-otras-areas"]').exists()).toBe(false);
  });

  it('la fecha de nacimiento no admite días futuros', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T10:00:00'));
    const w = montar();
    expect(w.get('[data-testid="campo-nacimiento"]').attributes('max')).toBe('2026-11-30');
    vi.useRealTimers();
  });

  it('al reabrir descarta lo escrito y el mensaje de duplicado', async () => {
    personasApi.update.mockRejectedValue({ response: { data: { error: 'DUPLICATE_PHONE', errors: { persona: { persona_nombre: 'JORGE' } } } } });
    const w = montar();
    await campo(w, 'Teléfono principal').setValue('3009998877');
    await guardar(w);
    await w.setProps({ open: false });
    await w.setProps({ open: true });
    expect(campo(w, 'Teléfono principal').element.value).toBe('3001234567');
    expect(w.find('[data-testid="error-duplicado"]').exists()).toBe(false);
  });
});
