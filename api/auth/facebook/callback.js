// Alamat balik dari Facebook sesudah orang login.
// Tugasnya: tukar kode dari ?entity-Meta¦canonical_name=Meta? jadi nama + foto, sambungin buku Ono
// lama di HP itu ke akun Facebook-nya, kasih tanda login, anter pulang.

const { buatTokenSesi, bacaState } = require("../../_sesi");

const ALAMAT_BALIK =
  "https://nevaai-tan.vercel.app/api/auth/facebook/callback";

const REDIS_URL =
  process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
const REDIS_TOKEN =
  process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";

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

// Gabung buku HP lama ke buku akun ?entity-Facebook¦canonical_name=Facebook?, ajaran nggak ada yang hilang
// dan nggak dobel. Nama di buku diganti nama ?entity-Facebook¦canonical_name=Facebook?.
async function sambungBuku(idPerangkat, idFb, namaFb) {
  if (!REDIS_URL || !REDIS_TOKEN) return;
  const kunciFb = "neva:ono:fb-" + idFb;
  const bukuFb = (await bacaKunci(kunciFb)) || {};
  const bukuHp =
    idPerangkat && idPerangkat !== "umum"
      ? await bacaKunci("neva:ono:" + idPerangkat)
      : null;

  const ajaran = Array.isArray(bukuFb.ajaran) ? bukuFb.ajaran : [];
  const sudahAda = new Set(
    ajaran.map((a) => a.id || a.tanggal + "|" + a.indonesia),
  );
  if (bukuHp && Array.isArray(bukuHp.ajaran)) {
    for (const a of bukuHp.ajaran) {
      const tanda = a.id || a.tanggal + "|" + a.indonesia;
      if (!sudahAda.has(tanda)) {
        ajaran.push(a);
        sudahAda.add(tanda);
      }
    }
  }
  ajaran.sort((a, b) =>
    String(a.tanggal || "").localeCompare(String(b.tanggal || "")),
  );

  const buku = {
    ...bukuHp,
    ...bukuFb,
    nama: namaFb,
    dialek: bukuFb.dialek || (bukuHp && bukuHp.dialek) || null,
    posisi: Math.max(bukuFb.posisi || 0, (bukuHp && bukuHp.posisi) || 0),
    ajaran,
  };
  await perintahRedis(["SET", kunciFb, JSON.stringify(buku)]);
  await perintahRedis(["SADD", "neva:ono:daftar", "fb-" + idFb]);
}

module.exports = async function handler(req, res) {
  const { code, state } = req.query || {};
  const idPerangkat = bacaState(state);
  if (!code || !idPerangkat) {
    res.writeHead(302, { Location: "/?login=gagal" });
    return res.end();
  }
  try {
    const tukar = await fetch(
      "https://graph.facebook.com/v21.0/oauth/access_token" +
        "?client_id=" + encodeURIComponent(process.env.FB_APP_ID) +
        "&client_secret=" + encodeURIComponent(process.env.FB_APP_SECRET) +
        "&redirect_uri=" + encodeURIComponent(ALAMAT_BALIK) +
        "&code=" + encodeURIComponent(code),
    );
    const token = await tukar.json();
    if (!token.access_token) throw new Error("Meta tidak kasih token.");

    const profilRes = await fetch(
      "https://graph.facebook.com/v21.0/me?fields=id,name,picture.type(large)" +
        "&access_token=" + encodeURIComponent(token.access_token),
    );
    const profil = await profilRes.json();
    if (!profil.id) throw new Error("Profil tidak kebaca.");

    const pengguna = {
      id: String(profil.id),
      nama: profil.name || "Tanpa nama",
      foto:
        (profil.picture && profil.picture.data && profil.picture.data.url) ||
        "",
    };

    await sambungBuku(idPerangkat, pengguna.id, pengguna.nama).catch(() => {});

    res.writeHead(302, {
      Location: "/?login=berhasil",
      "Set-Cookie":
        "nevaSesi=" + encodeURIComponent(buatTokenSesi(pengguna)) +
        "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=" + 60 * 60 * 24 * 180,
    });
    res.end();
  } catch (e) {
    res.writeHead(302, { Location: "/?login=gagal" });
    res.end();
  }
};
