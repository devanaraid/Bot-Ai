// Pintu masuk login ?entity-Facebook¦canonical_name=Facebook?: anter orang ke halaman login Meta.
// ID HP ikut dibawa lewat state biar buku Ono lamanya bisa disambungin.

const { buatState } = require("../_sesi");

const ALAMAT_BALIK =
  "https://nevaai-tan.vercel.app/api/auth/facebook/callback";

module.exports = function handler(req, res) {
  if (!process.env.FB_APP_ID || !process.env.SESSION_SECRET)
    return res.status(500).send("Login Facebook belum dipasang di server.");
  const perangkat = /^[a-zA-Z0-9-]{8,64}$/.test(
    String(req.query.perangkat || ""),
  )
    ? String(req.query.perangkat)
    : "umum";
  const tujuan =
    "https://www.facebook.com/v21.0/dialog/oauth" +
    "?client_id=" + encodeURIComponent(process.env.FB_APP_ID) +
    "&redirect_uri=" + encodeURIComponent(ALAMAT_BALIK) +
    "&scope=public_profile" +
    "&state=" + encodeURIComponent(buatState(perangkat));
  res.writeHead(302, { Location: tujuan });
  res.end();
};
