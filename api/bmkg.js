// Proksi prakiraan cuaca BMKG (Data Terbuka). API BMKG tidak mengizinkan akses langsung dari browser (CORS),
// jadi diambil lewat fungsi Vercel ini. Hanya kode kelurahan Surabaya (35.78.xx.xxxx) yang dilayani.
// Sumber data: BMKG (wajib dicantumkan).
export default async function handler(req, res) {
  const adm4 = String(req.query.adm4 ?? '');
  if (!/^35\.78\.\d{2}\.\d{4}$/.test(adm4)) {
    res.status(400).json({ galat: 'adm4 harus kode kelurahan Surabaya, contoh 35.78.01.1001' });
    return;
  }
  try {
    const r = await fetch(`https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=${adm4}`, { headers: { Accept: 'application/json' } });
    const isi = await r.text();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    // cache di CDN Vercel 30 menit: hemat kuota BMKG (±60 permintaan/menit per IP)
    if (r.ok) res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
    res.status(r.status).send(isi);
  } catch (e) {
    res.status(502).json({ galat: `BMKG tidak terjangkau: ${e instanceof Error ? e.message : e}` });
  }
}
