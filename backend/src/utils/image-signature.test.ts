import { describe, it, expect } from 'vitest';
import { detectImageKind } from './image-signature.js';

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => new Uint8Array([...text].map((c) => c.charCodeAt(0)));

describe('detectImageKind', () => {
  it('reconoce JPEG', () => {
    expect(detectImageKind(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0))).toBe('jpeg');
  });

  it('reconoce PNG', () => {
    expect(detectImageKind(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0))).toBe('png');
  });

  it('reconoce WebP', () => {
    const header = new Uint8Array(12);
    header.set(ascii('RIFF'), 0);
    header.set(ascii('WEBP'), 8);
    expect(detectImageKind(header)).toBe('webp');
  });

  it('rechaza un HTML disfrazado de imagen', () => {
    expect(detectImageKind(ascii('<html><scri'))).toBeNull();
  });

  it('rechaza archivos vacíos o cortos', () => {
    expect(detectImageKind(new Uint8Array())).toBeNull();
    expect(detectImageKind(bytes(0xff, 0xd8))).toBeNull();
  });
});
