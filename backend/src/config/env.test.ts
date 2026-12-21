import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

const validDevelopmentEnv = {
  NODE_ENV: 'development',
  PORT: '3001',
  DATABASE_URL: 'postgresql://user:password@localhost:5432/proseguit',
  JWT_SECRET: 'development-secret-value',
  JWT_REFRESH_SECRET: 'development-refresh-secret-value',
  JWT_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',
};

describe('parseEnv', () => {
  it('normalizes a valid development configuration', () => {
    const parsed = parseEnv(validDevelopmentEnv);

    expect(parsed.port).toBe(3001);
    expect(parsed.nodeEnv).toBe('development');
    expect(parsed.database.url).toContain('postgresql://');
  });

  it('rejects a missing database URL without exposing secret values', () => {
    const { DATABASE_URL: _databaseUrl, ...incompleteEnv } = validDevelopmentEnv;

    expect(() => parseEnv(incompleteEnv)).toThrow('DATABASE_URL');
    expect(() => parseEnv(incompleteEnv)).not.toThrow(validDevelopmentEnv.JWT_SECRET);
  });

  it('rejects invalid ports and token durations', () => {
    expect(() => parseEnv({ ...validDevelopmentEnv, PORT: '70000' })).toThrow('PORT');
    expect(() => parseEnv({ ...validDevelopmentEnv, JWT_EXPIRES_IN: 'forever' })).toThrow(
      'JWT_EXPIRES_IN'
    );
  });

  it('rejects placeholders in production secrets', () => {
    expect(() => parseEnv({
      ...validDevelopmentEnv,
      NODE_ENV: 'production',
      JWT_SECRET: 'cambiar-esto-por-un-secreto-seguro',
      JWT_REFRESH_SECRET: 'cambiar-esto-por-otro-secreto-seguro',
    })).toThrow('secreto productivo aleatorio');
  });

  it('requires distinct production secrets', () => {
    const repeatedSecret = '0123456789abcdef0123456789abcdef';

    expect(() => parseEnv({
      ...validDevelopmentEnv,
      NODE_ENV: 'production',
      JWT_SECRET: repeatedSecret,
      JWT_REFRESH_SECRET: repeatedSecret,
    })).toThrow('debe ser diferente');
  });

  it('deja Redmine apagado sin URL ni clave, con los valores por defecto de Soporte', () => {
    const parsed = parseEnv(validDevelopmentEnv);
    expect(parsed.redmine).toMatchObject({ enabled: false, project: 'soporte-informatico', trackerId: 3, statusId: 1, priorityId: 2 });
  });

  it('activa Redmine con URL y clave, sin la barra final', () => {
    const parsed = parseEnv({ ...validDevelopmentEnv, REDMINE_URL: 'http://10.20.10.191/', REDMINE_API_KEY: 'abc' });
    expect(parsed.redmine.enabled).toBe(true);
    expect(parsed.redmine.url).toBe('http://10.20.10.191');
  });

  it('rechaza una URL de Redmine sin clave o mal escrita', () => {
    expect(() => parseEnv({ ...validDevelopmentEnv, REDMINE_URL: 'http://10.20.10.191' })).toThrow('REDMINE_API_KEY');
    expect(() => parseEnv({ ...validDevelopmentEnv, REDMINE_URL: '10.20.10.191', REDMINE_API_KEY: 'abc' })).toThrow('REDMINE_URL');
  });
});
