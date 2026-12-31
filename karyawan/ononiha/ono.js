// Ono Niha - Karyawan yang belajar Bahasa Nias dari orang Nias sendiri.
// Tahap ngumpulin data: Ono nanya kalimat Indonesia satu-satu,
// user jawab Bahasa Niasnya, jawaban disimpan status "menunggu".
// Perkenalan dibaca aturan lokal + Gemini digabung: yang jelas disebut
// langsung ketangkep lokal, Gemini bantu yang rumit dan balas obrolan.
// Gemini juga jadi penjaga: nilai pesan user itu jawaban atau ngobrol lain.
// Nama boleh anonim, asal daerah wajib (buat tahu dialeknya).
// Perintah: lewati, kembali, batalkan, progres, sudah dulu.
// Kunci API sendiri: GEMINI_KEY_ONO, pisah dari Rani/Bimo.
// Target rilis chat: 2.000 dialog + 3.000 kata.

const KALIMAT = [
  ...require("./kalimat1"),
  ...require("./kalimat2"),
  ...require("./kalimat3"),
  ...require("./kalimat4"),
  ...require("./kalimat5"),
];

const MAKASIH = [
  "Makasih! Dicatat ya.",
  "Bagus, sudah kucatat.",
  "Siap, masuk catatanku.",
  "Makasih banyak, lanjut ya.",
];

const DAERAH = [
  "Nias Utara",
  "Gunungsitoli",
  "Nias Barat",
  "Nias tengah",
  "Nias Selatan",
];

const MODEL_ONO = process.env.ONO_MODEL || "gemini-3.5-flash-lite";

function pertanyaan(data) {
  if (data.posisi >= KALIMAT.length)
    return (
      "Wah, daftar pertanyaanku habis! Kamu sudah ngajarin aku " +
      data.ajaran.length +
      " dialog. Nanti aku siapin kalimat baru lagi ya."
    );
  return (
    'Bahasa Niasnya ini apa?\n\n"' +
    KALIMAT[data.posisi] +
    '"\n\n' +
    "Ketik aja jawabannya. Kalau nggak tahu, jawab: lewati"
  );
}

async function tanyaGemini(perintah, maksToken) {
  const kunci = process.env.GEMINI_KEY_ONO || "";
  if (!kunci) return null;
  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_ONO}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": kunci,
        },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: perintah }] }],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: maksToken || 200,
            responseMimeType: "application/json",
            thinkingConfig: { thinkingLevel: "MINIMAL" },
          },
        }),
      },
    );
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return null;
    const isi = (j.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || "")
      .join("");
    return JSON.parse(isi);
  } catch {
    return null;
  }
}

// Gemini baca perkenalan: ambil nama dan asal, jangan nebak.
async function bacaPerkenalan(teks, sudah) {
  const perintah = `Kamu Ono Niha yang lagi belajar Bahasa Nias. Kamu baru nanya nama dan asal daerah ke orang yang mau ngajarin kamu.
Kamu kerja di Neva AI bareng Bimo (chat umum) dan Rani (keuangan, catat uang dan saldo). Kamu kenal mereka. Kalau ditanya soal mereka, jawab singkat. Kalau user mau catat uang arahkan ke Rani, kalau mau ngobrol umum arahkan ke Bimo. Kamu belum bisa ngobrol Bahasa Nias beneran dan jangan ngarang Bahasa Nias.
Daerah yang valid hanya: ${DAERAH.join(", ")}.
${sudah.nama ? `Nama yang sudah diketahui: ${sudah.nama}.` : ""}
${sudah.dialek ? `Asal yang sudah diketahui: ${sudah.dialek}.` : ""}
Orang itu menjawab: "${teks}"

Ambil nama dan asal HANYA kalau memang disebut jelas di jawaban itu. Jangan nebak, jangan ngarang.
- Satu kata nama saja, contoh "Onolele", itu NAMA. Isi nama dengan kata itu.
- "aku ono lele dari nias utara" berarti nama "Ono lele", asal "Nias Utara". Wajib diisi dua-duanya.
- Sapaan seperti Ya'ahowu, halo, hai, ya, itu BUKAN nama.
- Kalau dia nanya balik atau ngobrol lain tanpa nyebut nama/asal, kosongkan dua-duanya.
- Asal harus dipetakan ke salah satu daerah valid di atas. Kampung dekat Gunungsitoli berarti Gunungsitoli. Gido berarti Nias tengah. Lotu berarti Nias Utara. Teluk Dalam berarti Nias Selatan. Lahomi berarti Nias Barat. Kalau daerahnya nggak jelas masuk mana, kosongkan asal.
- Nama tulis apa adanya, huruf pertama kapital.
- Kalau dia bilang nggak mau sebut nama, mau anonim, atau rahasia, isi "menolakNama": true.
- Kalau dia nanya arti kata seperti dialek, jawab artinya singkat di "balasan". Dialek itu ragam bahasa menurut daerah, contoh Bahasa Nias Utara dan Selatan ada bedanya.

Balas HANYA JSON: {"nama":"","asal":"","menolakNama":false,"balasan":""}
Isi "balasan" hanya kalau dia nanya/ngobrol di luar perkenalan: jawab pertanyaannya singkat ramah 1-2 kalimat WAJIB bahasa Indonesia sederhana. DILARANG pakai Bahasa Nias. DILARANG bilang mari mulai belajar, DILARANG nanya nama atau asal di balasan, itu urusan sistem sesudahnya. Selain itu kosongkan.`;
  const hasil = await tanyaGemini(perintah, 200);
  if (!hasil) return null;
  return {
    nama: typeof hasil.nama === "string" ? hasil.nama.trim() : "",
    asal: DAERAH.includes(hasil.asal) ? hasil.asal : "",
    menolakNama: hasil.menolakNama === true,
    balasan: typeof hasil.balasan === "string" ? hasil.balasan.trim() : "",
  };
}

// Aturan lokal: selalu jalan, nangkep yang jelas-jelas disebut.
// Contoh "Onolele", "nama saya Manuel", "aku ono lele dari nias utara".
function bacaPerkenalanLokal(teks) {
  const rendah = teks.toLowerCase();
  const asal = /selatan|teluk\s*dalam/.test(rendah)
    ? "Nias Selatan"
    : /barat|lahomi/.test(rendah)
      ? "Nias Barat"
      : /tengah|gido/.test(rendah)
        ? "Nias tengah"
        : /gunungsitoli|gusit/.test(rendah)
          ? "Gunungsitoli"
          : /utara|lotu/.test(rendah)
            ? "Nias Utara"
            : "";

  const BUKAN_NAMA =
    /^(ya|yahowu|ya'ahowu|halo|hai|dari|asal|aku|saya|siapa|apa|kenapa|yok|oke|ok|iya|nggak|tidak|anonim|rahasia|nias|utara|selatan|barat|tengah|gunungsitoli|gido|lotu)$/i;

  let nama = "";
  // "aku ono lele dari nias utara" / "saya manuel asal gunungsitoli"
  let cocok = teks.match(
    /(?:nama(?:ku| saya| aku)?\s*(?:adalah|:)?|saya|aku)\s+([A-Za-z][A-Za-z' ]*?)(?:\s+(?:dari|asal)\b|[,.!?]|$)/i,
  );
  if (cocok) nama = cocok[1].trim();
  // Satu kata doang di tahap perkenalan, contoh "Onolele", itu nama.
  if (!nama && /^[A-Za-z]{3,}$/.test(teks.trim())) nama = teks.trim();
  // Buang kata tanya dan kata daerah yang nyangkut di nama.
  nama = nama
    .split(/\s+/)
    .filter((k) => !BUKAN_NAMA.test(k))
    .join(" ")
    .trim();
  if (nama)
    nama = nama
      .split(/\s+/)
      .map((k) => k[0].toUpperCase() + k.slice(1))
      .join(" ");

  const menolakNama = /nggak mau|tidak mau|anonim|rahasia|tanpa nama/.test(
    rendah,
  );
  return { nama, asal, menolakNama, balasan: "" };
}

function tanyaYangKurang(data, balasan) {
  const awal = balasan ? balasan + "\n\n" : "";
  if (!data.nama && !data.dialek)
    return (
      awal +
      "Biar catatanku rapi, nama kamu siapa? Kalau nggak mau sebut nama juga boleh. Terus asal mana, Nias Utara, Gunungsitoli, Nias Barat, Nias tengah (Gido), atau Nias Selatan? Asalnya ini yang penting, biar aku tahu dialeknya."
    );
  if (!data.nama)
    return (
      awal +
      "Oke, asal " +
      data.dialek +
      ". Nama kamu siapa? Kalau nggak mau sebut nama, bilang aja."
    );
  return (
    awal +
    (data.nama === "Tanpa nama"
      ? "Oke, tanpa nama nggak apa-apa."
      : "Makasih, " + data.nama + ".") +
    " Kamu asal mana? Nias Utara, Gunungsitoli, Nias Barat, Nias tengah (Gido), atau Nias Selatan?"
  );
}

// Gemini penjaga: nilai pesan user ini jawaban terjemahan atau ngobrol lain.
async function nilaiPesan(teks, kalimat, nama) {
  const perintah = `Kamu penjaga kelas Bahasa Nias. Guru bernama ${nama} sedang ditanya:
Kamu adalah Ono Niha. Kamu kerja di Neva AI bareng Bimo (chat umum) dan Rani (keuangan, catat uang dan saldo), kamu kenal mereka.
Bahasa Niasnya "${kalimat}" apa?
Guru menjawab: "${teks}"

Tugasmu HANYA menilai, bukan menerjemahkan, dan bukan menjawab isi kalimatnya.
Guru sedang MENGAJAR, jadi hampir semua yang dia ketik adalah jawaban terjemahan.

Aturan keras:
- "jawaban" kalau kata-kata guru berbahasa Nias, walau ejaannya belum rapi, walau bentuknya sapaan atau pertanyaan. Contoh: kalimat "Apa kabar?" dijawab "Hawisa Duria" itu JAWABAN, bukan guru lagi nanya kabarmu. Kalimat "Saya baik-baik saja" dijawab "Sehat sehat Mane" itu JAWABAN, bukan guru lagi cerita keadaannya. Jangan pernah membalas isi terjemahan itu seolah guru ngomong ke kamu.
- "ngobrol" HANYA kalau guru jelas-jelas ngomong bahasa Indonesia ke kamu di luar pelajaran. Contoh: "kamu umur berapa?", "kamu kenal Bimo nggak?", "kenapa harus pakai nama?". Kalau guru nanya soal Bimo atau Rani, balasannya sebut mereka dengan benar. Kalau guru mau catat uang arahkan ke Rani, kalau mau ngobrol umum arahkan ke Bimo.
- Kalau jawaban guru persis kalimat bahasa Indonesia yang ditanyakan, atau kalimat bahasa Indonesia lain yang wajar, itu bukan jawaban, itu "ngobrol".
- "ngaco" hanya kalau asal ketik tanpa arti sama sekali, misalnya "asdfgh" atau "xxxxx".
- Ragu antara jawaban dan ngobrol? Kalau kata-katanya bukan bahasa Indonesia, pilih "jawaban". Lebih baik data masuk dan nanti dicek manusia daripada guru ditolak terus.

Balas HANYA JSON: {"jenis":"jawaban|ngobrol|ngaco","balasan":"..."}
Isi "balasan" hanya kalau jenis ngobrol: jawab pertanyaannya singkat ramah 1-2 kalimat WAJIB bahasa Indonesia sederhana. DILARANG pakai Bahasa Nias sama sekali, karena kamu belum bisa Bahasa Nias, kamu baru belajar. DILARANG ngarang isi obrolan Bimo atau Rani. DILARANG nanya kalimat berikutnya di balasan, itu urusan sistem. Selain itu kosongkan.`;
  const hasil = await tanyaGemini(perintah, 200);
  if (hasil && ["jawaban", "ngobrol", "ngaco"].includes(hasil.jenis))
    return hasil;
  return { jenis: "jawaban" };
}

async function prosesOno(teks, penyimpanan) {
  const data = (await penyimpanan.baca()) || {};
  if (!data.ajaran) data.ajaran = [];
  if (typeof data.posisi !== "number") data.posisi = 0;
  const simpan = () => penyimpanan.tulis(data);
  const t = (teks || "").trim();
  const rendah = t.toLowerCase();
  // Perintah pendek dibersihkan dulu: "ketik lewati", "Lewati.", "lewati!"
  // semua dianggap perintah lewati.
  const perintahKecil = rendah
    .replace(/^ketik\s+/, "")
    .replace(/[.!?]+$/, "")
    .trim();

  if (t === "__mulai__") {
    if (!data.nama || !data.dialek) {
      if (!data.nama && !data.dialek)
        return (
          "Ya'ahowu! Aku Ono Niha, aku lagi belajar Bahasa Nias dari orang Nias sendiri. " +
          "Nanti kalau dataku sudah cukup, aku baru bisa diajak ngobrol beneran.\n\n" +
          "Mau bantu ngajarin aku? Nama kamu siapa? Kalau nggak mau sebut nama juga boleh. Terus kamu asal mana? Nias Utara, Gunungsitoli, Nias Barat, Nias tengah (Gido), atau Nias Selatan?"
        );
      return "Ya'ahowu lagi!\n\n" + tanyaYangKurang(data, "");
    }
    return (
      "Ya'ahowu lagi" +
      (data.nama === "Tanpa nama" ? "" : ", " + data.nama) +
      "! Kamu sudah ngajarin aku " +
      data.ajaran.length +
      " dialog. Lanjut ya.\n\n" +
      pertanyaan(data)
    );
  }

  // Tahap perkenalan: lokal dan Gemini dua-duanya jalan, hasilnya digabung.
  // Yang lokal nangkep duluan, Gemini ngisi yang masih kosong.
  if (!data.nama || !data.dialek) {
    const lokal = bacaPerkenalanLokal(t);
    const gemini = (await bacaPerkenalan(t, data)) || {
      nama: "",
      asal: "",
      menolakNama: false,
      balasan: "",
    };
    const hasil = {
      nama: lokal.nama || gemini.nama,
      asal: lokal.asal || gemini.asal,
      menolakNama: lokal.menolakNama || gemini.menolakNama,
      balasan: gemini.balasan,
    };
    if (hasil.nama && !data.nama) data.nama = hasil.nama;
    if (hasil.menolakNama && !data.nama) data.nama = "Tanpa nama";
    if (hasil.asal && !data.dialek) data.dialek = hasil.asal;
    await simpan();
    if (!data.nama || !data.dialek) return tanyaYangKurang(data, hasil.balasan);
    return (
      (data.nama === "Tanpa nama"
        ? "Oke, tanpa nama juga nggak apa-apa. Asal " + data.dialek + " ya."
        : "Makasih, " + data.nama + " dari " + data.dialek + ".") +
      " Kita mulai yang gampang ya.\n\n" +
      pertanyaan(data)
    );
  }

  if (perintahKecil === "lewati" || perintahKecil === "skip") {
    data.posisi += 1;
    await simpan();
    return "Oke, lewati dulu.\n\n" + pertanyaan(data);
  }
  if (perintahKecil === "kembali" || perintahKecil === "mundur") {
    data.posisi = Math.max(0, data.posisi - 1);
    await simpan();
    return "Oke, mundur satu ya.\n\n" + pertanyaan(data);
  }
  const hitungStatus = () => ({
    total: data.ajaran.length,
    diterima: data.ajaran.filter((a) => a.status === "disetujui").length,
    menunggu: data.ajaran.filter((a) => a.status === "menunggu").length,
    ditolak: data.ajaran.filter((a) => a.status === "ditolak").length,
  });
  const ringkasan = () => {
    const h = hitungStatus();
    return (
      "Kamu sudah ngajarin aku " + h.total + " dialog. " +
      "Yang sudah diterima dan dinyatakan benar: " + h.diterima + ". " +
      "Masih menunggu persetujuan: " + h.menunggu + "." +
      (h.ditolak ? " Yang ditolak: " + h.ditolak + "." : "")
    );
  };
  const ringkasanSingkat = () => {
    const h = hitungStatus();
    return (
      "Sumbanganmu " + h.total + " dialog (" + h.diterima + " diterima, " +
      h.menunggu + " menunggu" +
      (h.ditolak ? ", " + h.ditolak + " ditolak" : "") + ")."
    );
  };
  if (perintahKecil === "batalkan" || perintahKecil === "batal") {
    const terakhir = data.ajaran.pop();
    if (!terakhir)
      return "Belum ada ajaran yang bisa dibatalkan.\n\n" + pertanyaan(data);
    // Balik ke kalimat ajaran terakhir itu, biar bisa dijawab ulang.
    const idx = KALIMAT.indexOf(terakhir.indonesia);
    if (idx >= 0) data.posisi = idx;
    await simpan();
    return (
      'Oke, ajaran terakhir kuhapus: "' +
      terakhir.indonesia +
      '" = "' +
      terakhir.nias +
      '". ' +
      ringkasanSingkat() +
      "\n\n" +
      pertanyaan(data)
    );
  }
  if (/^(sudah dulu|berhenti|stop|selesai)$/.test(perintahKecil))
    return (
      "Siap, makasih ya" +
      (data.nama === "Tanpa nama" ? "" : " " + data.nama) +
      ". " +
      ringkasan() +
      " Kapan-kapan lanjut lagi, aku ingat sampai mana."
    );
  if (/^(progres|total|sumbanganku)$/.test(perintahKecil))
    return (
      ringkasan() +
      " Dialek " +
      data.dialek +
      ". Target kita 2.000 dialog sebelum aku rilis.\n\n" +
      pertanyaan(data)
    );

  if (data.posisi >= KALIMAT.length) return pertanyaan(data);

  const nilai = await nilaiPesan(t, KALIMAT[data.posisi], data.nama);
  if (nilai.jenis === "ngobrol")
    return (
      (nilai.balasan || "Hehe, nanti ya.") +
      "\n\nBalik ke pelajaran yuk.\n\n" +
      pertanyaan(data)
    );
  if (nilai.jenis === "ngaco")
    return (
      "Hmm, itu kayaknya bukan Bahasa Niasnya deh. Coba lagi ya, atau jawab: lewati kalau nggak tahu.\n\n" +
      pertanyaan(data)
    );

  data.ajaran.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    indonesia: KALIMAT[data.posisi],
    nias: t,
    nama: data.nama,
    dialek: data.dialek,
    tanggal: new Date().toISOString(),
    status: "menunggu",
  });
  data.posisi += 1;
  await simpan();
  const makasih = MAKASIH[data.ajaran.length % MAKASIH.length];
  return (
    makasih +
    " " +
    ringkasanSingkat() +
    "\n\n" +
    pertanyaan(data)
  );
}

module.exports = { prosesOno };
