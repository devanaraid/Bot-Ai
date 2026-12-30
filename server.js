// Server lokal Neva AI. Jalan di laptop: node server.js
// Versi online-nya pakai api/chat.js, karyawannya sama.

const http = require("http");
const fs = require("fs");
const path = require("path");
// Baca .env lokal (di Vercel otomatis, di laptop manual)
try {
  for (const baris of fs
    .readFileSync(path.join(__dirname, ".env"), "utf8")
    .split("\n")) {
    const cocok = baris.match(/^\s*([^#=]+?)\s*=\s*(.*)\s*$/);
    if (cocok && !process.env[cocok[1]]) process.env[cocok[1]] = cocok[2];
  }
} catch {}
const { prosesRani } = require("./karyawan/rani");
const { prosesBimo } = require("./karyawan/bimo");
const { prosesOno } = require("./karyawan/ononiha/ono");
const { bacaStruk } = require("./karyawan/struk");

const PORT = 3000;
const FOLDER_PUBLIC = path.join(__dirname, "public");

function penyimpananFile(namaFile) {
  const lokasi = path.join(__dirname, namaFile);
  return {
    async baca() {
      try {
        return JSON.parse(fs.readFileSync(lokasi, "utf8"));
      } catch {
        return null;
      }
    },
    async tulis(data) {
      fs.writeFileSync(lokasi + ".bak", JSON.stringify(data, null, 2));
      fs.writeFileSync(lokasi, JSON.stringify(data, null, 2));
    },
  };
}

const bukuRani = penyimpananFile("data/keuangan.json");
const limitBimo = penyimpananFile("data/bimo-limit.json");
const bukuOno = penyimpananFile("data/ono.json");

const TIPE = {
  ".html": "text/html; charset=utf-8",
  ".json": "application/json",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function kirimJSON(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  if (req.url === "/api/chat" && req.method === "POST") {
    let badan = "";
    req.on("data", (c) => {
      badan += c;
      if (badan.length > 15e6) req.destroy(); // foto kegedean
    });
    req.on("end", async () => {
      let isi = {};
      try {
        isi = JSON.parse(badan);
      } catch {}
      const { karyawan, pesan, pin, riwayat, versi, gambar } = isi;

      if (!process.env.APP_PIN)
        return kirimJSON(res, 500, {
          balasan: "APP_PIN belum dipasang di perangkat ini.",
        });
      if (String(pin || "") !== String(process.env.APP_PIN))
        return kirimJSON(res, 401, { balasan: "PIN salah." });
      if (isi.aksi === "cekPin")
        return kirimJSON(res, 200, { balasan: "PIN benar." });
      if ((!pesan || !String(pesan).trim()) && !gambar)
        return kirimJSON(res, 400, { balasan: "Pesannya kosong." });

      try {
        let balasan;
        if (karyawan === "rani" && gambar) {
          const struk = await bacaStruk(gambar);
          if (struk.bukanStruk)
            balasan =
              "Foto ini kayaknya bukan struk, nggak ada total uangnya. Coba foto struknya yang jelas ya.";
          else if (struk.error) balasan = "Gagal baca struknya: " + struk.error;
          else {
            const perintah =
              struk.jenis === "pemasukan"
                ? `${struk.keterangan} masuk ${struk.total}`
                : `${struk.keterangan} ${struk.total}`;
            balasan =
              "Struk terbaca: " +
              struk.keterangan +
              " Rp" +
              Number(struk.total).toLocaleString("id-ID") +
              ".\n" +
              (await prosesRani(perintah, bukuRani));
          }
        } else if (karyawan === "rani") {
          balasan = await prosesRani(
            String(pesan),
            bukuRani,
            Array.isArray(riwayat) ? riwayat : [],
          );
        } else if (karyawan === "ono") {
          balasan = await prosesOno(String(pesan || ""), bukuOno);
        } else {
          balasan = await prosesBimo(
            String(pesan || ""),
            Array.isArray(riwayat) ? riwayat : [],
            limitBimo,
            versi,
            gambar || null,
          );
        }
        kirimJSON(res, 200, { balasan });
      } catch (e) {
        kirimJSON(res, 500, { balasan: "Server error: " + e.message });
      }
    });
    return;
  }

  let alamat = decodeURIComponent(req.url.split("?")[0]);
  if (alamat === "/") alamat = "/index.html";
  const lokasi = path.normalize(path.join(FOLDER_PUBLIC, alamat));
  if (!lokasi.startsWith(FOLDER_PUBLIC)) {
    res.writeHead(403);
    return res.end("Dilarang.");
  }
  fs.readFile(lokasi, (err, isi) => {
    if (err) {
      res.writeHead(404);
      return res.end("Tidak ketemu.");
    }
    res.writeHead(200, {
      "Content-Type": TIPE[path.extname(lokasi)] || "application/octet-stream",
    });
    res.end(isi);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("Neva AI jalan di http://localhost:" + PORT);
  console.log("PIN:", process.env.APP_PIN ? "terpasang" : "BELUM dipasang");
  console.log(
    "Gemini:",
    process.env.GEMINI_API_KEY ? "terpasang" : "BELUM dipasang",
  );
  console.log(
    "Gemini Ono:",
    process.env.GEMINI_KEY_ONO ? "terpasang" : "BELUM dipasang",
  );
});
