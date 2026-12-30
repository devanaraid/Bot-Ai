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

function penyimpanan(kunci) {
  return {
    async baca() {
      if (!REDIS_URL || !REDIS_TOKEN) return ingatan[kunci] || null;
      const r = await fetch(`${REDIS_URL}/get/${kunci}`, {
        headers: { Authorization: `Bearer ${REDIS_TOKEN}` },
      });
      const j = await r.json().catch(() => ({}));
      if (!j.result) return null;
      try {
        return JSON.parse(j.result);
      } catch {
        return null;
      }
    },
    async tulis(data) {
      if (!REDIS_URL || !REDIS_TOKEN) {
        ingatan[kunci] = data;
        return;
      }
      await fetch(`${REDIS_URL}/set/${kunci}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${REDIS_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(JSON.stringify(data)),
      });
    },
  };
}

const bukuRani = penyimpanan("neva:keuangan");
const limitBimo = penyimpanan("neva:bimo-limit");
const bukuOno = penyimpanan("neva:ono");

module.exports = async function handler(req, res) {
  if (req.method !== "POST")
    return res.status(405).json({ balasan: "Pakai POST ya." });

  const { karyawan, pesan, pin, riwayat, versi, gambar, aksi } = req.body || {};

  if (!process.env.APP_PIN)
    return res
      .status(500)
      .json({ balasan: "APP_PIN belum dipasang di server." });
  if (String(pin || "").trim() !== String(process.env.APP_PIN).trim())
    return res.status(401).json({ balasan: "PIN salah." });
  if (aksi === "cekPin") return res.status(200).json({ balasan: "PIN benar." });
  if ((!pesan || !String(pesan).trim()) && !gambar)
    return res.status(400).json({ balasan: "Pesannya kosong." });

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
    return res.status(200).json({ balasan });
  } catch (e) {
    return res.status(500).json({ balasan: "Server error: " + e.message });
  }
};
