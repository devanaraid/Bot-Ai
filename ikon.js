const fs = require("fs"),
  zlib = require("zlib");
const tabel = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  tabel[n] = c;
}
const crc = (b) => {
  let c = 0xffffffff;
  for (const x of b) c = tabel[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(tipe, data) {
  const p = Buffer.alloc(4);
  p.writeUInt32BE(data.length);
  const isi = Buffer.concat([Buffer.from(tipe), data]);
  const s = Buffer.alloc(4);
  s.writeUInt32BE(crc(isi));
  return Buffer.concat([p, isi, s]);
}
function ikon(ukuran, nama) {
  const baris = [];
  for (let y = 0; y < ukuran; y++) {
    const r = Buffer.alloc(1 + ukuran * 4);
    for (let x = 0; x < ukuran; x++) {
      const u = x / ukuran,
        v = y / ukuran;
      let R = 37 + 90 * v,
        G = 99 - 40 * v,
        B = 235 - 20 * v;
      const kiri = u > 0.28 && u < 0.4 && v > 0.26 && v < 0.74;
      const kanan = u > 0.6 && u < 0.72 && v > 0.26 && v < 0.74;
      const diagonal =
        Math.abs(u - 0.34 - (v - 0.26) * 0.66) < 0.055 && v > 0.26 && v < 0.74;
      if (kiri || kanan || diagonal) {
        R = G = B = 255;
      }
      const i = 1 + x * 4;
      r[i] = R;
      r[i + 1] = G;
      r[i + 2] = B;
      r[i + 3] = 255;
    }
    baris.push(r);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(ukuran, 0);
  ihdr.writeUInt32BE(ukuran, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(baris))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  fs.writeFileSync("public/" + nama, png);
  console.log("jadi", nama);
}
ikon(192, "icon-192.png");
ikon(512, "icon-512.png");
