import { mount } from '@vue/test-utils';
import { describe, it, expect } from 'vitest';
import FiltroAsesor from '@/components/reportes/FiltroAsesor.vue';

const ASESORES = [{ usr_id: 8, nombre: 'Carmen Contreras', total: 5 }, { usr_id: 9, nombre: 'Denis Moreno', total: 2 }];
const opciones = (w) => w.findAll('option').filter((o) => !o.element.disabled).map((o) => [o.element.value, o.text()]);

describe('FiltroAsesor', () => {
  it('ofrece "Todos los asesores" y cada asesor con su conteo', () => {
    const w = mount(FiltroAsesor, { props: { modelValue: 'todos', asesores: ASESORES } });
    expect(opciones(w)).toEqual([
      ['todos', 'Todos los asesores'], ['8', 'Carmen Contreras (5)'], ['9', 'Denis Moreno (2)']
    ]);
    expect(w.find('[data-testid="filtro-asesor"]').exists()).toBe(true);
  });

  it('al elegir emite el usr_id como texto', async () => {
    const w = mount(FiltroAsesor, { props: { modelValue: 'todos', asesores: ASESORES } });
    await w.find('select').setValue('9');
    expect(w.emitted('update:modelValue')).toEqual([['9']]);
  });

  it('el asesor elegido sigue en la lista con (0) si el rango nuevo no lo trae', async () => {
    const w = mount(FiltroAsesor, { props: { modelValue: 'todos', asesores: ASESORES } });
    await w.find('select').setValue('9');
    await w.setProps({ modelValue: '9', asesores: [ASESORES[0]] });
    expect(opciones(w)).toEqual([
      ['todos', 'Todos los asesores'], ['8', 'Carmen Contreras (5)'], ['9', 'Denis Moreno (0)']
    ]);
    expect(w.find('select').element.value).toBe('9');
  });

  it('volver a Todos olvida al asesor elegido', async () => {
    const w = mount(FiltroAsesor, { props: { modelValue: 'todos', asesores: ASESORES } });
    await w.find('select').setValue('9');
    await w.find('select').setValue('todos');
    await w.setProps({ modelValue: 'todos', asesores: [ASESORES[0]] });
    expect(opciones(w)).toEqual([['todos', 'Todos los asesores'], ['8', 'Carmen Contreras (5)']]);
  });
});
