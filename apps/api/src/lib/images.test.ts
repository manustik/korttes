import { describe, expect, it } from 'vitest';
import { hasImageSignature, logoExtension } from './images.js';

describe('logo upload validation', () => {
  it('accepts only passive raster formats', () => {
    expect(logoExtension('image/png')).toBe('png');
    expect(logoExtension('image/jpeg')).toBe('jpg');
    expect(logoExtension('image/webp')).toBe('webp');
    expect(logoExtension('image/svg+xml')).toBeNull();
    expect(logoExtension('text/html')).toBeNull();
  });

  it('checks the file signature instead of trusting the declared MIME type', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    const webp = Buffer.from('RIFF0000WEBP', 'ascii');
    const html = Buffer.from('<script>alert(1)</script>');

    expect(hasImageSignature(png, 'image/png')).toBe(true);
    expect(hasImageSignature(jpeg, 'image/jpeg')).toBe(true);
    expect(hasImageSignature(webp, 'image/webp')).toBe(true);
    expect(hasImageSignature(html, 'image/png')).toBe(false);
  });
});
