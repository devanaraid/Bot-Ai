// Pintu masuk Neva AI di Vercel.
// Cek PIN, teruskan pesan ke karyawan yang dipilih.

const { prosesRani } = require("../karyawan/rani");
const { prosesBimo } = require("../karyawan/bimo");
const { prosesOno } = require("../karyawan/ononiha/ono");
const { bacaStruk } = require("../karyawan/struk");

const REDIS_URL =
  process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
const REDIS_TOKEN =
  process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
const ingatan = {};

// Kirim perintah ke Upstash Redis lewat REST, formatnya ["SET", kunci, isi].
async function perintahRedis(perintah) {
  const r = await fetch(REDIS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${REDIS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(perintah),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Redis menolak: " + JSON.stringify(j));
  return j.result;
}

function penyimpanan(kunci) {
  return {
    async baca() {
      if (!REDIS_URL || !REDIS_TOKEN) return ingatan[kunci] || null;
      const hasil = await perintahRedis(["GET", kunci]);
      if (!hasil) return null;
      try {
        let data = JSON.parse(hasil);
        // Data lama sempat kebungkus JSON dua kali, buka sekalian.
        if (typeof data === "string") data = JSON.parse(data);
        return data && typeof data === "object" ? data : null;
      } catch {
        return null;
      }
    },
    async tulis(data) {
      if (!REDIS_URL || !REDIS_TOKEN) {
        ingatan[kunci] = data;
        return;
      }
      await perintahRedis(["SET", kunci, JSON.stringify(data)]);
    },
  };
}

const { bacaSesi } = require("./_sesi");
const bukuRani = penyimpanan("neva:keuangan");
const limitBimo = penyimpanan("neva:bimo-limit");
const bukuOno = penyimpanan("neva:ono");

module.exports = async function handler(req, res) {
  if (req.method !== "POST")
    return res.status(405).json({ balasan: "Pakai POST ya." });

  const { karyawan, pesan, pin, riwayat, versi, gambar, aksi, idPengguna } =
    req.body || {};

  if (!process.env.APP_PIN)
    return res
      .status(500)
      .json({ balasan: "APP_PIN belum dipasang di server." });
  if (String(pin || "").trim() !== String(process.env.APP_PIN).trim())
    return res.status(401).json({ balasan: "PIN salah." });
  if (aksi === "cekPin") return res.status(200).json({ balasan: "PIN benar." });
  if ((!pesan || !String(pesan).trim()) && !gambar)
    return res.status(400).json({ balasan: "Pesannya kosong." });

  const sesiLogin = bacaSesi(req);
  const namaLogin = sesiLogin ? sesiLogin.nama : "";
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
          (await prosesRani(perintah, bukuRani, [], namaLogin));
      }
    } else if (karyawan === "rani") {
      balasan = await prosesRani(
        String(pesan),
        bukuRani,
        Array.isArray(riwayat) ? riwayat : [],
        namaLogin,
      );
        } else if (karyawan === "ono") {
      // Buku Ono: kalau login Facebook, nempel di akun (neva:ono:fb-<id>),
      // kalau belum, nempel di HP (neva:ono:<idPengguna>).
      // ID dicatat di daftar biar halaman data bisa baca semua buku.
      const sesi = bacaSesi(req);
      const id = sesi
        ? "fb-" + sesi.id
        : /^[a-zA-Z0-9-]{8,64}$/.test(String(idPengguna || ""))
          ? String(idPengguna)
          : "umum";
      if (REDIS_URL && REDIS_TOKEN)
        await perintahRedis(["SADD", "neva:ono:daftar", id]).catch(() => {});
      balasan = await prosesOno(
        String(pesan || ""),
        penyimpanan("neva:ono:" + id),
      );
    } else {
      balasan = await prosesBimo(
        String(pesan || ""),
        Array.isArray(riwayat) ? riwayat : [],
        limitBimo,
        versi,
        gambar || null,
        namaLogin,
      );
    }
    return res.status(200).json({ balasan });
  } catch (e) {
    return res.status(500).json({ balasan: "Server error: " + e.message });
  }
};
