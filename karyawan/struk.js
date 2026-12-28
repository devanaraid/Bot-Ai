// Struk - pembaca foto struk buat Rani.
// Foto dibaca Gemini, hasilnya diteruskan ke Rani sebagai catatan biasa.

async function bacaStruk(gambar) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { error: "GEMINI_API_KEY belum ada." };

  const perintah = `Baca foto struk ini. Jawab HANYA dengan JSON, tanpa penjelasan, format persis:
{"jenis":"pengeluaran","total":45000,"keterangan":"belanja Indomaret"}
Aturan:
- total adalah angka total bayar akhir, tanpa titik, tanpa Rp.
- keterangan singkat: nama toko atau barang utamanya, maksimal 4 kata, huruf kecil, tanpa angka.
- jenis "pengeluaran" untuk struk belanja. Kalau bukti transfer masuk atau gaji, jenisnya "pemasukan".
- Kalau foto ini bukan struk dan tidak ada total uangnya, jawab {"jenis":"bukan_struk"}.`;

  try {
    const r = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: AbortSignal.timeout(60000),
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { text: perintah },
                { inlineData: { mimeType: gambar.mime, data: gambar.data } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
            responseMimeType: "application/json",
          },
        }),
      },
    );
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { error: "Gemini error " + r.status };
    const teks = (j.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || "")
      .join("");
    const hasil = JSON.parse(teks);
    if (hasil.jenis === "bukan_struk" || !hasil.total || hasil.total <= 0)
      return { bukanStruk: true };
    return hasil;
  } catch (e) {
    return { error: e.message };
  }
}

module.exports = { bacaStruk };
