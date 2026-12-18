import { describe, it, expect } from 'vitest';
import { entradaSchema } from '@proseguit/shared';

describe('entradaSchema (ENTRADA a Mantenimiento)', () => {
  it('acepta un número de ticket', () => {
    expect(entradaSchema.safeParse({ motivo: 'x', ticket: ' 4521 ' })).toMatchObject({ success: true, data: { ticket: '4521' } });
  });

  it('acepta "no hay ticket"', () => {
    expect(entradaSchema.safeParse({ motivo: 'x', sinTicket: true }).success).toBe(true);
  });

  it('exige una de las dos cosas, y no las dos', () => {
    expect(entradaSchema.safeParse({ motivo: 'x' }).success).toBe(false);
    expect(entradaSchema.safeParse({ motivo: 'x', ticket: '   ' }).success).toBe(false);
    expect(entradaSchema.safeParse({ motivo: 'x', sinTicket: false }).success).toBe(false);
    expect(entradaSchema.safeParse({ motivo: 'x', ticket: '1', sinTicket: true }).success).toBe(false);
  });
});
