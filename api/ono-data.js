// Halaman admin Ono: tarik data ajaran dari Upstash, hitung peringkat pengajar.
// Dilindungi APP_PIN yang sama kayak aplikasi.

const REDIS_URL =
  process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
const REDIS_TOKEN =
  process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";

const PER_FILE = 250;
const JUMLAH_FILE = 5;
const TOTAL_KALIMAT = PER_FILE * JUMLAH_FILE;
const TARGET_DIALOG = 2000;
const TARGET_KATA = 3000;

async function bacaOno() {
  if (!REDIS_URL || !REDIS_TOKEN) return null;
  const r = await fetch(`${REDIS_URL}/get/neva:ono`, {
    headers: { Authorization: `Bearer ${REDIS_TOKEN}` },
  });
  const j = await r.json().catch(() => ({}));
  if (!j.result) return null;
  try {
    return JSON.parse(j.result);
  } catch {
    return null;
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST")
    return res.status(405).json({ error: "Pakai POST ya." });

  const { pin } = req.body || {};
  if (!process.env.APP_PIN)
    return res.status(500).json({ error: "APP_PIN belum dipasang." });
  if (String(pin || "").trim() !== String(process.env.APP_PIN).trim())
    return res.status(401).json({ error: "PIN salah." });

  const data = (await bacaOno()) || {};
  const ajaran = Array.isArray(data.ajaran) ? data.ajaran : [];
  const posisi = typeof data.posisi === "number" ? data.posisi : 0;

  // Peringkat pengajar: kelompok per nama + daerah.
  const kelompok = {};
  for (const a of ajaran) {
    const nama = a.nama || "Anonim";
    const daerah = a.dialek || "-";
    const kunci = nama + "|" + daerah;
    if (!kelompok[kunci])
      kelompok[kunci] = {
        nama,
        daerah,
        jumlah: 0,
        menunggu: 0,
        terakhir: "",
      };
    kelompok[kunci].jumlah += 1;
    if (a.status === "menunggu") kelompok[kunci].menunggu += 1;
    if (a.tanggal && a.tanggal > kelompok[kunci].terakhir)
      kelompok[kunci].terakhir = a.tanggal;
  }
  const peringkat = Object.values(kelompok).sort(
    (a, b) => b.jumlah - a.jumlah,
  );

  // Progres tiap file kalimat.
  const file = [];
  for (let i = 0; i < JUMLAH_FILE; i++) {
    const mulai = i * PER_FILE;
    const terjawab = Math.max(0, Math.min(PER_FILE, posisi - mulai));
    file.push({
      nomor: i + 1,
      terjawab,
      total: PER_FILE,
      sisa: PER_FILE - terjawab,
      status:
        terjawab >= PER_FILE
          ? "selesai"
          : terjawab > 0
            ? "lagi jalan"
            : "belum mulai",
    });
  }

  // Perkiraan kata unik dari jawaban Bahasa Nias.
  const kata = new Set();
  for (const a of ajaran) {
    String(a.nias || "")
      .toLowerCase()
      .replace(/[^a-zö\s'-]/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .forEach((k) => kata.add(k));
  }

  res.status(200).json({
    totalDialog: ajaran.length,
    targetDialog: TARGET_DIALOG,
    kataUnik: kata.size,
    targetKata: TARGET_KATA,
    posisi,
    totalKalimat: TOTAL_KALIMAT,
    sisaKalimat: Math.max(0, TOTAL_KALIMAT - posisi),
    fileSekarang: Math.min(JUMLAH_FILE, Math.floor(posisi / PER_FILE) + 1),
    menunggu: ajaran.filter((a) => a.status === "menunggu").length,
    peringkat,
    file,
    terakhir: ajaran.slice(-20).reverse(),
  });
};