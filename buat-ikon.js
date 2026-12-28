const fs = require('fs'), zlib = require('zlib');
const tabel = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; tabel[n] = c; }
const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = tabel[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function chunk(tipe, data) { const p = Buffer.alloc(4); p.writeUInt32BE(data.length); const isi = Buffer.concat([Buffer.from(tipe), data]); const s = Buffer.alloc(4); s.writeUInt32BE(crc(isi)); return Buffer.concat([p, isi, s]); }
const campur = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
function ikon(ukuran, nama) {
  const baris = [], warna = [[232,121,249],[168,85,247],[99,102,241],[59,130,246],[56,189,248],[129,140,248]];
  for (let y = 0; y < ukuran; y++) {
    const r = Buffer.alloc(1 + ukuran * 4);
    for (let x = 0; x < ukuran; x++) {
      const u = x / ukuran - .5, v = y / ukuran - .5;
      let c = [255,255,255];
      for (let k = 0; k < 6; k++) {
        const sudut = k * Math.PI / 3 - Math.PI / 2;
        const cx = Math.cos(sudut) * .21, cy = Math.sin(sudut) * .21;
        const dx = u - cx, dy = v - cy;
        const putarX = dx * Math.cos(-sudut) - dy * Math.sin(-sudut);
        const putarY = dx * Math.sin(-sudut) + dy * Math.cos(-sudut);
        if ((putarX / .17) ** 2 + (putarY / .085) ** 2 < 1) c = campur(warna[k], warna[(k + 1) % 6], .35);
      }
      const kiri = u > -.11 && u < -.045 && v > -.15 && v < .15;
      const kanan = u > .045 && u < .11 && v > -.15 && v < .15;
      const diagonal = Math.abs(u - v * .37) < .032 && v > -.15 && v < .15;
      if (kiri || kanan || diagonal) c = [255,255,255];
      const i = 1 + x * 4; r[i] = c[0]; r[i + 1] = c[1]; r[i + 2] = c[2]; r[i + 3] = 255;
    }
    baris.push(r);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(ukuran, 0); ihdr.writeUInt32BE(ukuran, 4); ihdr[8] = 8; ihdr[9] = 6;
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(baris))), chunk('IEND', Buffer.alloc(0))]);
  fs.writeFileSync('public/' + nama, png); console.log('jadi', nama);
}
ikon(192, 'icon-192.png'); ikon(512, 'icon-512.png');