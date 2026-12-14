'use strict';

const { mkdirSync, readdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { brotliCompressSync, constants, gzipSync } = require('node:zlib');

const [, , source, target] = process.argv;
const encoders = {
  br: data => brotliCompressSync(data, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: data.length >= 1_000_000 ? 10 : 7,
      [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
    },
  }),
  gzip: data => gzipSync(data, { level: 9 }),
};

for (const encoding of Object.keys(encoders)) mkdirSync(join(target, encoding), { recursive: true });
for (const file of readdirSync(source)) {
  if (!/\.(?:css|js)$/.test(file)) continue;
  const data = readFileSync(join(source, file));
  if (data.length < 512) continue;
  for (const [encoding, compress] of Object.entries(encoders)) {
    const encoded = compress(data);
    if (encoded.length < data.length) writeFileSync(join(target, encoding, file), encoded);
  }
}
