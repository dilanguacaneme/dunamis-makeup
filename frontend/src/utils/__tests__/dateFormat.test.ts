import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFechaParts,
  getColombiaDateKey,
  getColombiaMonthKey,
} from '../dateFormat.ts';

describe('Pruebas Unitarias - dateFormat (Formato legible en hora Colombia)', () => {
  it('convierte timestamp UTC ISO a fecha y hora legible en Colombia sin espacios especiales', () => {
    const res = formatFechaParts('2026-12-21T21:09:36.348Z');
    assert.equal(res.dateLabel, '21 dic 2026');
    assert.equal(res.timeLabel, '4:09 p. m.');
    assert.equal(res.fullLabel, '21 dic 2026 · 4:09 p. m.');
    assert.equal(/[\u00a0\u202f]/.test(res.fullLabel), false);
  });

  it('mantiene el día correcto en Colombia cuando en UTC ya cambió de fecha', () => {
    // 2026-12-22 01:30 UTC corresponde al 21 de diciembre 8:30 p. m. en Colombia (-05:00)
    const utcNight = '2026-12-22T01:30:00.000Z';
    const res = formatFechaParts(utcNight);
    assert.equal(res.dateLabel, '21 dic 2026');
    assert.equal(res.timeLabel, '8:30 p. m.');
    assert.equal(getColombiaDateKey(utcNight), '2026-12-21');
    assert.equal(getColombiaMonthKey(utcNight), '2026-12');
  });

  it('formatea LocalDateTime sin zona horaria del backend Spring Boot como hora Colombia', () => {
    const backendIso = '2026-12-21T16:11:19.123456';
    const res = formatFechaParts(backendIso);
    assert.equal(res.dateLabel, '21 dic 2026');
    assert.equal(res.timeLabel, '4:11 p. m.');
    assert.equal(getColombiaDateKey(backendIso), '2026-12-21');
  });

  it('respeta fechas históricas YYYY-MM-DD sin hora sin retroceder un día', () => {
    const res = formatFechaParts('2026-10-15');
    assert.equal(res.dateLabel, '15 oct 2026');
    assert.equal(res.timeLabel, null);
    assert.equal(res.fullLabel, '15 oct 2026');
    assert.equal(getColombiaDateKey('2026-10-15'), '2026-10-15');
    assert.equal(getColombiaMonthKey('2026-10-15'), '2026-10-15'.slice(0, 7));
  });

  it('retorna fallback seguro ante fechas nulas o vacías', () => {
    assert.equal(formatFechaParts(null).fullLabel, '—');
    assert.equal(formatFechaParts('', 'Hoy').fullLabel, 'Hoy');
  });
});
