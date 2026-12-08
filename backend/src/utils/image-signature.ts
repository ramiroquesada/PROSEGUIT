import { open, unlink } from 'fs/promises';

export type ImageKind = 'jpeg' | 'png' | 'webp';

/** Extensión con la que se guarda cada tipo de imagen aceptado */
export const IMAGE_EXTENSION: Record<ImageKind, string> = {
  jpeg: '.jpg',
  png: '.png',
  webp: '.webp',
};

/** Tipo declarado por el cliente → tipo de imagen esperado */
export const MIME_TO_KIND: Record<string, ImageKind> = {
  'image/jpeg': 'jpeg',
  'image/jpg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * Detecta el tipo de imagen mirando los primeros bytes del archivo ("magic numbers").
 * El mimetype que manda el navegador lo elige el cliente y no sirve como garantía.
 */
export function detectImageKind(header: Uint8Array): ImageKind | null {
  if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return 'jpeg';
  }
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (header.length >= 8 && png.every((b, i) => header[i] === b)) {
    return 'png';
  }
  const ascii = (from: number, to: number) => String.fromCharCode(...header.subarray(from, to));
  if (header.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    return 'webp';
  }
  return null;
}

/** Lee la cabecera de un archivo ya guardado y devuelve su tipo real */
export async function detectImageKindFromFile(filePath: string): Promise<ImageKind | null> {
  const handle = await open(filePath, 'r');
  try {
    const buffer = new Uint8Array(12);
    const { bytesRead } = await handle.read(buffer, 0, 12, 0);
    return detectImageKind(buffer.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
}

/** Borra un archivo subido sin fallar si ya no existe */
export async function discardUpload(filePath: string): Promise<void> {
  await unlink(filePath).catch(() => undefined);
}
