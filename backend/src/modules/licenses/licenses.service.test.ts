import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../utils/prisma.js', () => ({
  prisma: {
    licencia: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  },
}));

import { listLicenses, licenseStatusWhere, resolveLicenseStatus } from './licenses.service.js';
import { createLicenseSchema, updateLicenseSchema } from './licenses.routes.js';
import { prisma } from '../../utils/prisma.js';

type Mock = ReturnType<typeof vi.fn>;
const licencia = (prisma as unknown as { licencia: Record<string, Mock> }).licencia;

beforeEach(() => {
  vi.clearAllMocks();
  licencia.findMany.mockResolvedValue([]);
  licencia.count.mockResolvedValue(0);
});

describe('schema de licencias', () => {
  it('acepta la fecha sola que manda el formulario (YYYY-MM-DD)', () => {
    const result = createLicenseSchema.safeParse({
      software: 'Office',
      fechaCompra: '2026-01-15',
      fechaExpiracion: '2027-01-15',
    });
    expect(result.success).toBe(true);
  });

  it('acepta fecha y hora ISO completa', () => {
    expect(createLicenseSchema.safeParse({ software: 'Office', fechaExpiracion: '2027-01-15T00:00:00.000Z' }).success).toBe(true);
  });

  it('rechaza fechas inválidas', () => {
    expect(createLicenseSchema.safeParse({ software: 'Office', fechaExpiracion: '15/01/2027' }).success).toBe(false);
    expect(createLicenseSchema.safeParse({ software: 'Office', fechaExpiracion: '2027-13-40' }).success).toBe(false);
  });

  it('en edición permite borrar la fecha con null', () => {
    expect(updateLicenseSchema.safeParse({ fechaExpiracion: null }).success).toBe(true);
  });
});

describe('licenseStatusWhere', () => {
  const now = new Date('2026-06-01T12:00:00Z');
  const day = 24 * 60 * 60 * 1000;

  /** Evalúa en memoria el where que genera, para compararlo con resolveLicenseStatus */
  function matches(where: ReturnType<typeof licenseStatusWhere>, lic: { sinExpiracion: boolean; fechaExpiracion: Date | null }) {
    if (where.sinExpiracion !== undefined && where.sinExpiracion !== lic.sinExpiracion) return false;
    if (where.fechaExpiracion === null) return lic.fechaExpiracion === null;
    const f = where.fechaExpiracion as { lt?: Date; gt?: Date; gte?: Date; lte?: Date } | undefined;
    if (!f) return true;
    if (!lic.fechaExpiracion) return false;
    const t = lic.fechaExpiracion.getTime();
    if (f.lt && !(t < f.lt.getTime())) return false;
    if (f.gt && !(t > f.gt.getTime())) return false;
    if (f.gte && !(t >= f.gte.getTime())) return false;
    if (f.lte && !(t <= f.lte.getTime())) return false;
    return true;
  }

  const casos = [
    { sinExpiracion: true, fechaExpiracion: null },
    { sinExpiracion: false, fechaExpiracion: null },
    { sinExpiracion: false, fechaExpiracion: new Date(now.getTime() - day) },
    { sinExpiracion: false, fechaExpiracion: new Date(now.getTime() + 10 * day) },
    { sinExpiracion: false, fechaExpiracion: new Date(now.getTime() + 30 * day) },
    { sinExpiracion: false, fechaExpiracion: new Date(now.getTime() + 31 * day) },
  ];

  it('cada licencia cae exactamente en el estado que calcula resolveLicenseStatus', () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    try {
      for (const lic of casos) {
        const esperado = resolveLicenseStatus(lic.fechaExpiracion, lic.sinExpiracion);
        for (const estado of ['VIGENTE', 'POR_VENCER', 'VENCIDA', 'PERPETUA', 'SIN_FECHA'] as const) {
          expect(matches(licenseStatusWhere(estado, now), lic)).toBe(estado === esperado);
        }
      }
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('listLicenses', () => {
  it('filtra por estado en la consulta (antes de paginar) y usa el mismo where para el total', async () => {
    await listLicenses({ page: 2, limit: 10 } as never, { estado: 'VENCIDA', search: 'office' });

    const findArgs = licencia.findMany.mock.calls[0][0];
    const countArgs = licencia.count.mock.calls[0][0];
    expect(findArgs.where).toEqual(countArgs.where);
    expect(findArgs.where.AND).toHaveLength(2);
    expect(findArgs.where.AND[0]).toMatchObject({ sinExpiracion: false, fechaExpiracion: { lt: expect.any(Date) } });
    expect(findArgs.skip).toBe(10);
  });
});
