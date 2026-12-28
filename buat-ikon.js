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
const campur = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const PALET = [
  [236, 72, 153],
  [217, 70, 239],
  [168, 85, 247],
  [99, 102, 241],
  [59, 130, 246],
  [56, 189, 248],
];
function warnaSudut(sudut) {
  const posisi = ((((sudut / (Math.PI * 2)) % 1) + 1) % 1) * PALET.length;
  const i = Math.floor(posisi) % PALET.length;
  return campur(
    PALET[i],
    PALET[(i + 1) % PALET.length],
    posisi - Math.floor(posisi),
  );
}
function jarakGaris(u, v, x1, y1, x2, y2) {
  const dx = x2 - x1,
    dy = y2 - y1;
  const t = Math.max(
    0,
    Math.min(1, ((u - x1) * dx + (v - y1) * dy) / (dx * dx + dy * dy)),
  );
  return Math.hypot(u - (x1 + dx * t), v - (y1 + dy * t));
}
function warnaDi(u, v) {
  const r = Math.hypot(u, v);
  const sudut = Math.atan2(v, u);
  const batas = 0.335 + 0.055 * Math.cos(6 * sudut + r * 5.5);
  let c = [255, 255, 255, 255];
  if (r < batas) {
    const jalur = (((6 * (sudut / (Math.PI * 2)) + r * 1.9) % 1) + 1) % 1;
    if (jalur > 0.09) c = [...warnaSudut(sudut + r * 1.4), 255];
  }
  const n = Math.min(
    jarakGaris(u, v, -0.088, -0.128, -0.088, 0.128),
    jarakGaris(u, v, -0.088, -0.128, 0.088, 0.128),
    jarakGaris(u, v, 0.088, -0.128, 0.088, 0.128),
  );
  if (n < 0.029) c = [255, 255, 255, 255];
  return c;
}
function ikon(ukuran, nama) {
  const baris = [];
  for (let y = 0; y < ukuran; y++) {
    const r = Buffer.alloc(1 + ukuran * 4);
    for (let x = 0; x < ukuran; x++) {
      let total = [0, 0, 0, 0];
      for (let sy = 0; sy < 3; sy++)
        for (let sx = 0; sx < 3; sx++) {
          const c = warnaDi(
            (x + (sx + 0.5) / 3) / ukuran - 0.5,
            (y + (sy + 0.5) / 3) / ukuran - 0.5,
          );
          for (let k = 0; k < 3; k++) total[k] += (c[k] * c[3]) / 255 / 9;
          total[3] += c[3] / 9;
        }
      const i = 1 + x * 4;
      for (let k = 0; k < 3; k++)
        r[i + k] = total[3] ? Math.round((total[k] * 255) / total[3]) : 0;
      r[i + 3] = Math.round(total[3]);
    }
    baris.push(r);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(ukuran, 0);
  ihdr.writeUInt32BE(ukuran, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const png = Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(baris))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  fs.writeFileSync("public/" + nama, png);
  console.log("jadi", nama);
}
ikon(192, "icon-192.png");
ikon(512, "icon-512.png");
