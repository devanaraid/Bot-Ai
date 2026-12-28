// Rani - Karyawan Keuangan Neva AI
// Buku catatan disimpan lewat "penyimpanan" yang dikasih dari luar:
// lokal = file keuangan.json, online = database Upstash.

const rupiah = (n) => "Rp" + Math.round(n).toLocaleString("id-ID");

const KATEGORI = [
  ["Makanan", /kopi|makan|nasi|beras|jajan|warteg|ayam|mie|roti|susu|traktir/],
  ["Tempat tinggal", /kost|kos|kontrakan|sewa|listrik|air|gas|wifi|internet/],
  ["Pendidikan", /spp|kuliah|skripsi|buku|kursus|sekolah/],
  ["Kebersihan", /rinso|sabun|shampo|sampo|deterjen|odol|pasta gigi/],
  ["Transportasi", /bensin|ojek|grab|gojek|bus|parkir|tol/],
  ["Keluarga", /kampung|ibu|bapak|mama|papa|keluarga|tf ke|transfer ke/],
  ["Kesehatan", /obat|dokter|apotek|vitamin/],
  ["Belanja", /belanja|indomaret|alfamart|supermarket|minimarket|pasar|toko/],
  [
    "Pemasukan",
    /gaji|bonus|masuk|terima|dapat|【entity-capcut¦canonical_name=CapCut】|【entity-facebook¦canonical_name=Facebook】|payout/,
  ],
];
const kategori = (t) => (KATEGORI.find(([, r]) => r.test(t)) || ["Lainnya"])[0];

function bacaNominal(teks) {
  const t = teks.toLowerCase();
  let h = [...t.matchAll(/([\d]+(?:[.,][\d]+)?)\s*(jt|juta|rb|ribu|k)\b/g)];
  if (h.length) {
    const m = h[h.length - 1];
    let n = parseFloat(m[1].replace(",", "."));
    n *= ["jt", "juta"].includes(m[2]) ? 1000000 : 1000;
    return Math.round(n);
  }
  h = [...t.matchAll(/\b\d{1,3}(?:\.\d{3})+\b|\b\d{4,}\b/g)];
  if (h.length) return parseInt(h[h.length - 1][0].replace(/\./g, ""));
  return 0;
}

const hariIni = (d) => new Date(d).toDateString() === new Date().toDateString();
const bulanIni = (d) => {
  const x = new Date(d),
    n = new Date();
  return x.getMonth() === n.getMonth() && x.getFullYear() === n.getFullYear();
};
const total = (a, j) =>
  a.filter((d) => d.jenis === j).reduce((s, d) => s + d.nominal, 0);

function ringkasan(a, judul) {
  if (!a.length) return judul + ": belum ada catatan.";
  return (
    judul +
    "\nMasuk: " +
    rupiah(total(a, "masuk")) +
    "\nKeluar: " +
    rupiah(total(a, "keluar")) +
    "\nSelisih: " +
    rupiah(total(a, "masuk") - total(a, "keluar")) +
    "\nTransaksi: " +
    a.length
  );
}

function daftar(a, judul) {
  if (!a.length) return judul + ": kosong.";
  return (
    judul +
    "\n" +
    a
      .slice(-15)
      .map(
        (d) =>
          `${d.jenis === "masuk" ? "+" : "-"} ${rupiah(d.nominal)} [${d.kategori}] ${d.catatan}`,
      )
      .join("\n")
  );
}

const MENU = `Halo, aku Rani, karyawan keuanganmu.

Catat transaksi, tulis bebas Contoh:
• kopi 15k
• gaji masuk 4.500.000
• atau upload foto struk lewat tombol +
• traktir teman 75 ribu

Tanya laporan:
• saldo
• rekap
• laporan hari ini
• laporan bulan ini
• list pengeluaran

Utang piutang Contoh:
• utang ke Budi 50k
• piutang Budi 50k
• lunas utang Budi
• list utang

Lainnya:
• hapus terakhir`;

async function prosesRani(teks, penyimpanan) {
  const data = (await penyimpanan.baca()) || { transaksi: [], utang: [] };
  if (!data.transaksi) data.transaksi = [];
  if (!data.utang) data.utang = [];
  const simpan = () => penyimpanan.tulis(data);
  const saldo = () =>
    total(data.transaksi, "masuk") - total(data.transaksi, "keluar");
  const t = teks.toLowerCase().trim();

  if (/^(menu|help|bantuan|halo|hai)$/.test(t)) return MENU;
  if (/^(saldo|saldoku|berapa saldo)/.test(t))
    return (
      ringkasan(data.transaksi, "Saldo keseluruhan") +
      "\nSaldo: " +
      rupiah(saldo())
    );
  if (t === "rekap" || /laporan hari ini/.test(t))
    return (
      ringkasan(
        data.transaksi.filter((d) => hariIni(d.tanggal)),
        "Rekap hari ini",
      ) +
      "\n\n" +
      daftar(
        data.transaksi.filter((d) => hariIni(d.tanggal)),
        "Detail",
      ) +
      "\n\nSaldo keseluruhan: " +
      rupiah(saldo())
    );
  if (/laporan bulan ini/.test(t))
    return ringkasan(
      data.transaksi.filter((d) => bulanIni(d.tanggal)),
      "Laporan bulan ini",
    );
  if (/list pengeluaran/.test(t))
    return daftar(
      data.transaksi.filter((d) => d.jenis === "keluar"),
      "Pengeluaran terakhir",
    );
  if (/list pemasukan/.test(t))
    return daftar(
      data.transaksi.filter((d) => d.jenis === "masuk"),
      "Pemasukan terakhir",
    );
  if (/^(list|riwayat|laporan)$/.test(t))
    return daftar(data.transaksi, "Catatan terakhir");

  if (t === "list utang") {
    const aktif = data.utang.filter((u) => !u.lunas);
    if (!aktif.length) return "Nggak ada utang/piutang yang belum lunas. Aman.";
    return (
      "Utang piutang belum lunas:\n" +
      aktif
        .map(
          (u) =>
            `• ${u.jenis === "utang" ? "Utang ke" : "Piutang dari"} ${u.nama}: ${rupiah(u.nominal)}`,
        )
        .join("\n")
    );
  }

  const lunas = t.match(/^lunas (utang|piutang) (.+)$/);
  if (lunas) {
    const u = data.utang.find(
      (x) =>
        !x.lunas &&
        x.jenis === lunas[1] &&
        x.nama.toLowerCase() === lunas[2].trim(),
    );
    if (!u)
      return (
        "Nggak ketemu " +
        lunas[1] +
        " atas nama " +
        lunas[2] +
        ". Ketik list utang buat cek."
      );
    u.lunas = true;
    await simpan();
    return (
      "Lunas: " + u.jenis + " " + u.nama + " " + rupiah(u.nominal) + ". Beres."
    );
  }

  const utang = t.match(/^(utang ke|piutang dari|piutang) ([a-z ]+?) (\d.*)$/);
  if (utang) {
    const nominal = bacaNominal(utang[3]);
    if (!nominal) return "Nominalnya berapa? Contoh: utang ke Budi 50k";
    const jenis = utang[1].startsWith("utang") ? "utang" : "piutang";
    const nama = utang[2].trim().replace(/\b\w/g, (c) => c.toUpperCase());
    data.utang.push({
      tanggal: new Date().toISOString(),
      jenis,
      nama,
      nominal,
      lunas: false,
    });
    await simpan();
    return `Tercatat ${jenis}: ${nama} ${rupiah(nominal)}.\nKetik list utang buat lihat semuanya.`;
  }

  if (/hapus terakhir/.test(t)) {
    const d = data.transaksi.pop();
    if (!d) return "Tidak ada yang bisa dihapus.";
    await simpan();
    return `Dihapus: ${d.jenis} ${rupiah(d.nominal)} - ${d.catatan}\nSaldo sekarang: ${rupiah(saldo())}`;
  }

  const nominal = bacaNominal(t);
  if (nominal) {
    const jenis = /(masuk|terima|gajian|gaji|bonus|dapat|payout)/.test(t)
      ? "masuk"
      : "keluar";
    const kat = kategori(t);
    data.transaksi.push({
      tanggal: new Date().toISOString(),
      jenis,
      kategori: kat,
      nominal,
      catatan: teks,
    });
    await simpan();
    return `Tercatat ${jenis}: ${rupiah(nominal)} [${kat}]\nSaldo sekarang: ${rupiah(saldo())}`;
  }

  return "Belum kupahami. Ketik menu ya, atau catat langsung contoh: kopi 15k";
}

module.exports = { prosesRani };
