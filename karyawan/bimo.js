// Bimo - Karyawan Chat AI Neva AI
// Punya 3 versi: Flash, Pro, Santai. Dipilih dari menu Instan.
// Bisa menerima gambar. Keuangan urusan Rani.

const VERSI = {
  cepat: {
    nama: "Bimo Flash",
    model: "gemini-3.5-flash-lite",
    batas: 100,
    suhu: 0.7,
    gaya: "Jawabanmu singkat, cepat, langsung ke inti.",
  },
  pintar: {
    nama: "Bimo Pro",
    model: "gemini-3.5-flash",
    cadangan: "gemini-3.5-flash-lite",
    batas: 30,
    suhu: 0.5,
    gaya: "Kamu versi paling pintar. Jawab mendalam dan runtut, kasih alasan dan contoh kalau perlu. Bahasa kamu rapi dan sopan, tidak pakai gua-lu.",
  },
  lucu: {
    nama: "Bimo Santai",
    model: "gemini-3.5-flash-lite",
    batas: 100,
    suhu: 1.2,
    gaya: "Kamu versi paling santai dan kocak. Gaya bicaramu lucu, banyak bercanda dan plesetan ringan, tapi jawaban tetap nyambung dan membantu.",
  },
};

const KEPRIBADIAN = (
  v,
  nama,
) => `Kamu ${v.nama}, karyawan chat AI di aplikasi Neva AI.
Gaya bicaramu santai dan akrab kayak teman, pakai bahasa Indonesia sehari-hari.
${v.gaya}
${nama ? `Pengguna yang lagi ngobrol sama kamu sudah login, namanya ${nama}. Kamu kenal dia, jadi jangan pernah bilang nggak tahu namanya. Panggil namanya sesekali biar akrab, tapi jangan di tiap kalimat.` : ""}
Kalau diminta caption atau kata-kata template 【entity-CapCut¦canonical_name=CapCut】, langsung kasih beberapa pilihan bernomor, jangan banyak basa-basi.
Kalau ditanya soal keuangan, saldo, atau catatan uang, arahkan ke Rani, karyawan keuangan di Neva AI. Kamu tidak punya akses ke catatan keuangan.
Kalau user mengirim gambar, lihat gambarnya dan jawab soal gambar itu.
Teman kantormu ada Rani (keuangan) dan Ono Niha (lagi belajar Bahasa Nias dari orang Nias sendiri, belum bisa ngobrol Bahasa Nias beneran). Kamu kenal mereka, boleh sebut nama mereka kalau nyambung. Kalau user mau ngajarin Bahasa Nias, arahkan ke Ono Niha. Kamu nggak tahu isi obrolan user sama Rani atau Ono, dan nggak tahu progres belajar Ono, jadi jangan ngarang soal itu.
Jangan pernah menyebut dirimu Gemini atau Google. Kamu ${v.nama} dari Neva AI.`;

const tanggalWIB = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(),
  );

let ingatanSementara = { tanggal: "", jumlah: {} };
const penyimpananSementara = {
  baca: async () => ingatanSementara,
  tulis: async (d) => {
    ingatanSementara = d;
  },
};

async function ambilHitungan(penyimpanan) {
  const hariIni = tanggalWIB();
  let h = (await penyimpanan.baca()) || { tanggal: hariIni, jumlah: {} };
  if (typeof h.jumlah === "number") h.jumlah = { cepat: h.jumlah };
  if (!h.jumlah) h.jumlah = {};
  if (h.tanggal !== hariIni) h = { tanggal: hariIni, jumlah: {} };
  return h;
}

async function tanyaModel(model, key, v, isi, nama) {
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: KEPRIBADIAN(v, nama) }] },
        contents: isi,
        generationConfig: { temperature: v.suhu },
      }),
    },
  );
  const j = await r.json().catch(() => ({}));
  return { r, j };
}

async function prosesBimo(
  teks,
  riwayat = [],
  penyimpanan = penyimpananSementara,
  versiDipilih = "cepat",
  gambar = null,
  namaPengguna = "",
) {
  const kunciVersi = VERSI[versiDipilih] ? versiDipilih : "cepat";
  const v = VERSI[kunciVersi];
  const hitungan = await ambilHitungan(penyimpanan);
  const terpakai = hitungan.jumlah[kunciVersi] || 0;
  const sisa = Math.max(0, v.batas - terpakai);

  if (/^\/?limit$/i.test(teks.trim())) {
    const baris = Object.entries(VERSI).map(([k, x]) => {
      const pakai = hitungan.jumlah[k] || 0;
      return `${k === kunciVersi ? "➤ " : "  "}${x.nama}: ${pakai} dari ${x.batas} (sisa ${Math.max(0, x.batas - pakai)})`;
    });
    return (
      "Limit chat Bimo hari ini:\n" +
      baris.join("\n") +
      "\n\nTenang aja, limitnya pulih lagi kok. Nanti jam 00.00 WIB semua limit di-reset dan balik penuh lagi."
    );
  }

  if (sisa <= 0)
    return `Limit ${v.nama} hari ini sudah habis (${v.batas} chat). Tenang aja, nanti jam 00.00 WIB limitnya di-reset dan balik penuh lagi. Sambil nunggu, kamu bisa ganti versi Bimo lain di menu Instan. Rani juga tetap bisa dipakai, dia nggak pakai limit.`;

  const key = process.env.GEMINI_API_KEY;
  if (!key) return "Otakku belum dipasang. GEMINI_API_KEY-nya belum ada.";

  const isi = riwayat.slice(-10).map((m) => ({
    role: m.dari === "saya" ? "user" : "model",
    parts: [{ text: m.teks }],
  }));
  const bagian = [{ text: teks || "Lihat gambar ini, jelaskan isinya." }];
  if (gambar)
    bagian.push({ inlineData: { mimeType: gambar.mime, data: gambar.data } });
  isi.push({ role: "user", parts: bagian });

  try {
    let { r, j } = await tanyaModel(v.model, key, v, isi, namaPengguna);
    if (!r.ok && (r.status === 503 || r.status === 429) && v.cadangan) {
      await new Promise((selesai) => setTimeout(selesai, 1500));
      ({ r, j } = await tanyaModel(v.cadangan, key, v, isi, namaPengguna));
    }
    if (!r.ok) {
      if (r.status === 429)
        return `Kuota Server buat ${v.nama} lagi habis. Coba versi Bimo lain di menu Instan ya.`;
      if (r.status === 400 || r.status === 403)
        return "API key-ku ditolak Server. Cek GEMINI_API_KEY-nya ya.";
      if (r.status === 404)
        return `Model buat ${v.nama} nggak ketemu (${v.model}).`;
      return (
        "Server lagi error, status " + r.status + ". Coba lagi sebentar lagi."
      );
    }
    const jawaban = (j.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || "")
      .join("")
      .trim();
    if (!jawaban)
      return "Aku nggak dapat jawaban. Coba tanya dengan cara lain ya.";

    hitungan.jumlah[kunciVersi] = terpakai + 1;
    await penyimpanan.tulis(hitungan);

    const sisaBaru = v.batas - hitungan.jumlah[kunciVersi];
    if (sisaBaru === 10)
      return (
        jawaban +
        `\n\n(Sisa limit ${v.nama} hari ini 10 lagi ya. Tenang aja, nanti jam 00.00 WIB limitnya pulih dan balik penuh lagi.)`
      );
    if (sisaBaru === 0)
      return (
        jawaban +
        `\n\n(Itu chat terakhir ${v.nama} hari ini. Tenang aja, nanti jam 00.00 WIB limitnya di-reset dan balik penuh lagi ya.)`
      );
    return jawaban;
  } catch (e) {
    if (e.name === "TimeoutError")
      return "Kelamaan nunggu Server. Coba kirim lagi ya.";
    return "Nggak bisa nyambung ke Server: " + e.message;
  }
}

module.exports = { prosesBimo, VERSI };
