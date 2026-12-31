// Tanda login Neva: isi sesi + cap HMAC pakai SESSION_SECRET.
// Cap-nya yang bikin tanda ini nggak bisa dipalsuin dari HP orang.

const crypto = require("crypto");

function cap(teks) {
  return crypto
    .createHmac("sha256", process.env.SESSION_SECRET || "")
    .update(teks)
    .digest("base64url");
}

function buatTokenSesi(pengguna) {
  const isi = Buffer.from(JSON.stringify(pengguna)).toString("base64url");
  return isi + "." + cap(isi);
}

function bacaSesi(req) {
  const kue = String(req.headers.cookie || "");
  const cocok = kue.match(/(?:^|;\s*)nevaSesi=([^;]+)/);
  if (!cocok) return null;
  const [isi, tanda] = decodeURIComponent(cocok[1]).split(".");
  if (!isi || !tanda || cap(isi) !== tanda) return null;
  try {
    return JSON.parse(Buffer.from(isi, "base64url").toString());
  } catch {
    return null;
  }
}

// State buat perjalanan ke ?entity-Facebook¦canonical_name=Facebook?: bawa ID HP biar buku lama bisa
// disambungin ke akun, dicap biar nggak bisa ditukar di jalan.
function buatState(idPerangkat) {
  return idPerangkat + "." + cap("state:" + idPerangkat);
}

function bacaState(state) {
  const [idPerangkat, tanda] = String(state || "").split(".");
  if (!idPerangkat || cap("state:" + idPerangkat) !== tanda) return null;
  return idPerangkat;
}

module.exports = { buatTokenSesi, bacaSesi, buatState, bacaState };
