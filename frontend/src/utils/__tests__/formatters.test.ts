import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatCOP, getCategoryBadgeMeta } from '../formatters.ts';

describe('Pruebas Unitarias - formatters (Spec 012 RF-010)', () => {
  it('formatea valores monetarios en pesos colombianos (COP) sin decimales', () => {
    const zero = formatCOP(0);
    assert.match(zero, /\$\s*0$/);

    const mid = formatCOP(45000);
    assert.match(mid, /\$\s*45\.000$/);

    const high = formatCOP(1250000);
    assert.match(high, /\$\s*1\.250\.000$/);

    const rounded = formatCOP(19999.7);
    assert.match(rounded, /\$\s*20\.000$/);
  });

  it('resuelve metadatos visuales para las categorías cosméticas principales', () => {
    assert.deepEqual(getCategoryBadgeMeta('ROSTRO'), {
      label: 'ROSTRO',
      className: 'badge-category badge-rostro',
    });
    assert.deepEqual(getCategoryBadgeMeta('Ojos'), {
      label: 'Ojos',
      className: 'badge-category badge-ojos',
    });
    assert.deepEqual(getCategoryBadgeMeta('LABIOS'), {
      label: 'LABIOS',
      className: 'badge-category badge-labios',
    });
    assert.deepEqual(getCategoryBadgeMeta('Cejas'), {
      label: 'Cejas',
      className: 'badge-category badge-cejas',
    });
  });

  it('usa badge-generic para categorías dinámicas como Cuidado Facial', () => {
    assert.deepEqual(getCategoryBadgeMeta('Cuidado Facial'), {
      label: 'Cuidado Facial',
      className: 'badge-category badge-generic',
    });
    assert.deepEqual(getCategoryBadgeMeta('Accesorios'), {
      label: 'Accesorios',
      className: 'badge-category badge-generic',
    });
  });

  it('soporta objetos Categoria y recorta espacios manteniendo la clase correcta', () => {
    assert.deepEqual(
      getCategoryBadgeMeta({ id: 3, nombre: '  Labios  ', activa: true }),
      {
        label: 'Labios',
        className: 'badge-category badge-labios',
      }
    );

    assert.deepEqual(
      getCategoryBadgeMeta({ id: 8, nombre: 'Cuidado Facial', activa: true }),
      {
        label: 'Cuidado Facial',
        className: 'badge-category badge-generic',
      }
    );
  });

  it('retorna fallback seguro General ante valores null, undefined o vacíos', () => {
    const fallback = {
      label: 'General',
      className: 'badge-category badge-generic',
    };

    assert.deepEqual(getCategoryBadgeMeta(null), fallback);
    assert.deepEqual(getCategoryBadgeMeta(undefined), fallback);
    assert.deepEqual(getCategoryBadgeMeta(''), fallback);
    assert.deepEqual(getCategoryBadgeMeta('   '), fallback);
    assert.deepEqual(getCategoryBadgeMeta({ id: 9, nombre: '   ', activa: true }), fallback);
  });
});
