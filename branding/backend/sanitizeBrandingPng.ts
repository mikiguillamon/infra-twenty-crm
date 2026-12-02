import { deflateSync, inflateSync } from 'node:zlib';

export const MAX_BRANDING_PNG_BYTES = 2 * 1024 * 1024;
const MAX_DIMENSION = 1600;
const MAX_PIXELS = 1600 * 1200;
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const fail = (): never => { throw new Error('Invalid or unsupported branding PNG'); };

const crcTable = Array.from({ length: 256 }, (_, value) => {
  let n = value;
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n >>> 0;
});
const crc = (bytes: Buffer): number => {
  let value = 0xffffffff;
  for (const byte of bytes) value = (value >>> 8) ^ crcTable[(value ^ byte) & 255]!;
  return (value ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Buffer): Buffer => {
  const result = Buffer.alloc(data.length + 12);
  result.writeUInt32BE(data.length, 0);
  result.write(type, 4, 4, 'ascii');
  data.copy(result, 8);
  result.writeUInt32BE(crc(result.subarray(4, result.length - 4)), result.length - 4);
  return result;
};

// Accept a bounded, non-interlaced, 8-bit RGB/RGBA PNG and reconstruct it
// from validated pixel scanlines. Never serve the original uploaded bytes.
// Metadata, arbitrary ancillary chunks, trailing data and non-PNG formats
// cannot survive this conversion. Limits apply before decompression.
export const sanitizeBrandingPng = (encoded: string): Buffer => {
  if (encoded.length === 0 || encoded.length > Math.ceil(MAX_BRANDING_PNG_BYTES / 3) * 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0) return fail();
  const input = Buffer.from(encoded, 'base64');
  if (input.length > MAX_BRANDING_PNG_BYTES || input.toString('base64') !== encoded ||
      !input.subarray(0, 8).equals(SIGNATURE)) return fail();
  let ihdr: Buffer | undefined;
  let stride = 0;
  let height = 0;
  let ended = false;
  let idatClosed = false;
  const compressed: Buffer[] = [];
  let pos = 8;
  while (pos < input.length) {
    if (input.length - pos < 12) return fail();
    const length = input.readUInt32BE(pos);
    if (length > input.length - pos - 12) return fail();
    const type = input.toString('ascii', pos + 4, pos + 8);
    if (!/^[A-Za-z]{4}$/.test(type)) return fail();
    const data = input.subarray(pos + 8, pos + 8 + length);
    if (crc(input.subarray(pos + 4, pos + 8 + length)) !== input.readUInt32BE(pos + 8 + length)) return fail();
    if (!ihdr && type !== 'IHDR') return fail();
    if (type === 'IHDR') {
      if (ihdr || length !== 13) return fail();
      const width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const color = data[9];
      if (!width || !height || width > MAX_DIMENSION || height > MAX_DIMENSION ||
          width * height > MAX_PIXELS || data[8] !== 8 || (color !== 2 && color !== 6) ||
          data[10] !== 0 || data[11] !== 0 || data[12] !== 0) return fail();
      stride = 1 + width * (color === 6 ? 4 : 3);
      ihdr = data;
    } else if (type === 'IDAT') {
      if (idatClosed) return fail();
      compressed.push(data);
    } else if (type === 'IEND') {
      if (length !== 0 || pos + 12 !== input.length || compressed.length === 0) return fail();
      ended = true;
      break;
    } else {
      if (compressed.length) idatClosed = true;
      // Reject unsupported critical chunks; discard all ancillary metadata.
      if ((type.charCodeAt(0) & 32) === 0 && type !== 'PLTE') return fail();
    }
    pos += 12 + length;
  }
  if (!ended || !ihdr) return fail();
  const raw = inflateSync(Buffer.concat(compressed), { maxOutputLength: stride * height });
  if (raw.length !== stride * height) return fail();
  for (let row = 0; row < height; row++) if (raw[row * stride]! > 4) return fail();
  const output = Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  if (output.length > MAX_BRANDING_PNG_BYTES) return fail();
  return output;
};
