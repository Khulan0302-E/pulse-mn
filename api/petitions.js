// GET /api/petitions?type=All|New|Over100|NotDoneCompleted|Completed&page=1
// petition.parliament.mn-ээс нийтийн өргөдлийн жагсаалтыг уншиж JSON-оор буцаана.
// Vercel-ийн CDN 10 минут хадгална (өргөдлийн сайтад ачаалал өгөхгүй).
import { PETITION_BASE, SEARCH_TYPES, parsePetitionList } from './_petitions.js';

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const type = SEARCH_TYPES.includes(url.searchParams.get('type')) ? url.searchParams.get('type') : 'All';
  const page = Math.min(Math.max(parseInt(url.searchParams.get('page'), 10) || 1, 1), 200);
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    const r = await fetch(`${PETITION_BASE}/?searchtype=${type}&pageindex=${page}`, {
      headers: { 'user-agent': 'FreshestNews/1.0 (+https://pulse-mn.vercel.app)', accept: 'text/html' },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!r.ok) throw new Error(`petition.parliament.mn ${r.status}`);
    const { items, hasNext } = parsePetitionList(await r.text());
    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=1800');
    res.status(200).json({ type, page, hasNext, items, fetchedAt: new Date().toISOString(), source: PETITION_BASE });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'Нийтийн өргөдлийн системээс мэдээлэл авч чадсангүй.', detail: String(e.message || e) });
  }
}
