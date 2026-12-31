// Neva nanya ke server: aku lagi login sebagai siapa?
// POST ke sini buat keluar, tanda loginnya dihapus.

const { bacaSesi } = require("../_sesi");

module.exports = function handler(req, res) {
  if (req.method === "POST") {
    res.setHeader(
      "Set-Cookie",
      "nevaSesi=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0",
    );
    return res.status(200).json({ pengguna: null });
  }
  return res.status(200).json({ pengguna: bacaSesi(req) });
};
