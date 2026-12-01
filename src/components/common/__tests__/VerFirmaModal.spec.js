import { mount, flushPromises } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/api/gestionesApi', () => ({ gestionesApi: { firma: vi.fn() } }));

import { gestionesApi } from '@/api/gestionesApi';
import VerFirmaModal from '@/components/common/VerFirmaModal.vue';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const montar = (props = {}) => mount(VerFirmaModal, { props: { open: true, gestId: 77, ...props }, global: { stubs: { teleport: true } } });

describe('VerFirmaModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('al abrir pide la firma y mientras tanto dice Cargando firma…', async () => {
    gestionesApi.firma.mockReturnValue(new Promise(() => {}));
    const w = montar();
    await flushPromises();
    expect(gestionesApi.firma).toHaveBeenCalledWith(77);
    expect(w.find('[data-testid="firma-cargando"]').text()).toBe('Cargando firma…');
  });

  it('muestra la imagen con el nombre y la fecha', async () => {
    gestionesApi.firma.mockResolvedValue({ success: true, data: { nombre: 'Marta Gómez', fecha: '2026-11-30 10:15', imagen: PNG } });
    const w = montar();
    await flushPromises();
    const img = w.find('img');
    expect(img.attributes('src')).toBe(PNG);
    expect(img.attributes('alt')).toBe('Firma de Marta Gómez');
    expect(w.find('[data-testid="firma-pie"]').text()).toBe('Firmada por Marta Gómez · 30 nov 2026 · 10:15');
  });

  it('si falla dice No se pudo cargar la firma.', async () => {
    gestionesApi.firma.mockRejectedValue(new Error('403'));
    const w = montar();
    await flushPromises();
    expect(w.find('[data-testid="firma-error"]').text()).toBe('No se pudo cargar la firma.');
    expect(w.find('img').exists()).toBe(false);
  });

  it('cerrada no pide nada', async () => {
    montar({ open: false });
    await flushPromises();
    expect(gestionesApi.firma).not.toHaveBeenCalled();
  });
});
