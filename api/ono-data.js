// Halaman admin Ono: tarik data ajaran dari Upstash, hitung peringkat pengajar,
// susun antrian persetujuan per nama, dan terima perintah setuju/tolak.
// Buku Ono dipisah per HP (neva:ono:<id>), daftar ID-nya di neva:ono:daftar.
// Buku lama neva:ono tetap dibaca biar ajaran lama nggak hilang.
// Dilindungi APP_PIN yang sama kayak aplikasi.

const KALIMAT = [
  ...require("../karyawan/ononiha/kalimat1"),
  ...require("../karyawan/ononiha/kalimat2"),
  ...require("../karyawan/ononiha/kalimat3"),
  ...require("../karyawan/ononiha/kalimat4"),
  ...require("../karyawan/ononiha/kalimat5"),
];

const REDIS_URL =
  process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
const REDIS_TOKEN =
  process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";

const PER_FILE = 250;
const JUMLAH_FILE = 5;
const TOTAL_KALIMAT = PER_FILE * JUMLAH_FILE;
const TARGET_DIALOG = 2000;
const TARGET_KATA = 3000;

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

async function bacaKunci(kunci) {
  const hasil = await perintahRedis(["GET", kunci]);
  if (!hasil) return null;
  try {
    let data = JSON.parse(hasil);
    if (typeof data === "string") data = JSON.parse(data);
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

// Baca buku lama + semua buku per pengajar, gabung ajarannya.
// Tiap ajaran ditandai buku asalnya biar bisa diubah statusnya.
async function bacaSemuaOno() {
  if (!REDIS_URL || !REDIS_TOKEN) return { ajaran: [], posisi: 0, bukuMap: {} };
  const daftar = (await perintahRedis(["SMEMBERS", "neva:ono:daftar"])) || [];
  const kunciSemua = ["neva:ono", ...daftar.map((id) => "neva:ono:" + id)];
  const bukuSemua = await Promise.all(kunciSemua.map((k) => bacaKunci(k)));
  const ajaran = [];
  const bukuMap = {};
  let posisi = 0;
  kunciSemua.forEach((kunci, i) => {
    const buku = bukuSemua[i];
    if (!buku) return;
    bukuMap[kunci] = buku;
    if (Array.isArray(buku.ajaran))
      for (const a of buku.ajaran) ajaran.push({ ...a, buku: kunci });
    if (typeof buku.posisi === "number" && buku.posisi > posisi)
      posisi = buku.posisi;
  });
  ajaran.sort((a, b) =>
    String(a.tanggal || "").localeCompare(String(b.tanggal || "")),
  );
  return { ajaran, posisi, bukuMap };
}

// Ubah status satu ajaran di buku asalnya, lalu simpan balik.
async function ubahStatus({ buku, id, tanggal, indonesia, statusBaru }) {
  if (!buku || !String(buku).startsWith("neva:ono"))
    throw new Error("Buku tidak dikenal.");
  const isi = await bacaKunci(buku);
  if (!isi || !Array.isArray(isi.ajaran)) throw new Error("Buku kosong.");
  const target = isi.ajaran.find((a) =>
    id ? a.id === id : a.tanggal === tanggal && a.indonesia === indonesia,
  );
  if (!target) throw new Error("Ajaran tidak ketemu, mungkin sudah diubah.");
  target.status = statusBaru;
  await perintahRedis(["SET", buku, JSON.stringify(isi)]);
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST")
    return res.status(405).json({ error: "Pakai POST ya." });

  const { pin, aksi, buku, id, tanggal, indonesia } = req.body || {};
  if (!process.env.APP_PIN)
    return res.status(500).json({ error: "APP_PIN belum dipasang." });
  if (String(pin || "").trim() !== String(process.env.APP_PIN).trim())
    return res.status(401).json({ error: "PIN salah." });

  // Perintah setuju / tolak dari halaman data.
  if (aksi === "setuju" || aksi === "tolak") {
    try {
      await ubahStatus({
        buku,
        id,
        tanggal,
        indonesia,
        statusBaru: aksi === "setuju" ? "disetujui" : "ditolak",
      });
      return res.status(200).json({ ok: true });
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }
  }

  const { ajaran: semua, posisi } = await bacaSemuaOno();
  // Yang ditolak tidak dihitung di mana pun.
  const ajaran = semua.filter((a) => a.status !== "ditolak");
  const menunggu = ajaran.filter((a) => a.status === "menunggu");

  // Antrian persetujuan: kelompok per nama + daerah, isinya ajaran menunggu.
  const antrianMap = {};
  for (const a of menunggu) {
    const nama = a.nama || "Anonim";
    const daerah = a.dialek || "-";
    const kunci = nama + "|" + daerah;
    if (!antrianMap[kunci]) antrianMap[kunci] = { nama, daerah, ajaran: [] };
    antrianMap[kunci].ajaran.push({
      id: a.id || null,
      buku: a.buku,
      tanggal: a.tanggal || "",
      indonesia: a.indonesia,
      nias: a.nias,
    });
  }
  const antrian = Object.values(antrianMap).sort(
    (a, b) => b.ajaran.length - a.ajaran.length,
  );

  // Peringkat pengajar: kelompok per nama + daerah.
  const kelompok = {};
  for (const a of ajaran) {
    const nama = a.nama || "Anonim";
    const daerah = a.dialek || "-";
    const kunci = nama + "|" + daerah;
    if (!kelompok[kunci])
      kelompok[kunci] = { nama, daerah, jumlah: 0, menunggu: 0, terakhir: "" };
    kelompok[kunci].jumlah += 1;
    if (a.status === "menunggu") kelompok[kunci].menunggu += 1;
    if (a.tanggal && a.tanggal > kelompok[kunci].terakhir)
      kelompok[kunci].terakhir = a.tanggal;
  }
  const peringkat = Object.values(kelompok).sort((a, b) => b.jumlah - a.jumlah);

  // Progres tiap file: kalimat yang sudah pernah dijawab siapa pun.
  const terjawabIdx = new Set();
  for (const a of ajaran) {
    const idx = KALIMAT.indexOf(a.indonesia);
    if (idx >= 0) terjawabIdx.add(idx);
  }
  const file = [];
  for (let i = 0; i < JUMLAH_FILE; i++) {
    const mulai = i * PER_FILE;
    let terjawab = 0;
    for (const idx of terjawabIdx)
      if (idx >= mulai && idx < mulai + PER_FILE) terjawab += 1;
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
    menunggu: menunggu.length,
    antrian,
    peringkat,
    file,
    terakhir: ajaran.slice(-20).reverse(),
  });
};
