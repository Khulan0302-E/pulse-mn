// petition.parliament.mn-ийн жагсаалтын HTML-ийг JSON болгоно (тусдаа API байхгүй).
// Хуудас бүрд 12 өргөдөл; ?searchtype=All|New|Over100|NotDoneCompleted|Completed&pageindex=1..
// Энэ файл нь api/petitions.js-д ашиглагдана («_»-ээр эхэлсэн тул Vercel тусдаа зам болгохгүй).

export const PETITION_BASE = 'https://petition.parliament.mn';
export const SEARCH_TYPES = ['All', 'New', 'Over100', 'NotDoneCompleted', 'Completed'];

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…' };

export function decode(s = '') {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}

const text = (html = '') =>
  decode(html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();

const num = (s) => (s == null ? null : Number(String(s).replace(/[^\d]/g, '')) || 0);

/** Тоолуурын скриптээс дуусах хугацааг (Улаанбаатарын цагаар) id-аар нь авна */
function endDates(html) {
  const map = {};
  const re = /new Date\((\d{4}),\s*(\d+)\s*-\s*1,\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+)\)[\s\S]{0,1500}?#tmr_([0-9a-f-]{36})/gi;
  for (const m of html.matchAll(re)) {
    const [, y, mo, d, h, mi, se, id] = m;
    const pad = (v) => String(v).padStart(2, '0');
    map[id] ||= `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:${pad(se)}+08:00`;
  }
  return map;
}

/** Нэг хуудасны HTML → { items, hasNext } */
export function parsePetitionList(html) {
  const ends = endDates(html);
  const chunks = html.split(/<a\s+class="pet-item\b/).slice(1);
  const items = [];
  for (const raw of chunks) {
    const c = raw.slice(0, raw.indexOf('</a>') + 4 || undefined).replace(/<script\b[\s\S]*?<\/script>/gi, '');
    const id = c.match(/Detail\?id=([0-9a-f-]{36})/i)?.[1];
    if (!id) continue;
    const sig = c.match(/title="Нийт\s*(\d+)[^"]*?(\d+)-г/);
    const counts = c.match(/<span class="fs-xxs">\s*([\d,]+)\s*<\/span>\s*\/\s*<span[^>]*>\s*([\d,]+)\s*</);
    const img = c.match(/<img\s+src="([^"]+)"/)?.[1];
    items.push({
      id,
      no: text(c.match(/class="pet-no[^"]*"[^>]*>([\s\S]*?)<\/span>/)?.[1] || ''),
      title: text(c.match(/class="text-dark fs-md[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1] || ''),
      type: text(c.match(/fst-italic"[^>]*>([\s\S]*?)<\/span>/)?.[1] || ''),
      summary: text(c.match(/id="Descr_[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1] || '').slice(0, 600),
      image: img && !/noimg/i.test(img) ? new URL(decode(img), PETITION_BASE).href : null,
      author: text(c.match(/<div class="author[^"]*">[\s\S]*?<p class="text-dark">([\s\S]*?)<\/p>/)?.[1] || ''),
      date: c.match(/fa-calendar[^>]*><\/i>\s*([\d.]+)/)?.[1] || null,
      time: c.match(/fa-clock[^>]*><\/i>\s*([\d:]+)/)?.[1] || null,
      signatures: counts ? num(counts[1]) : sig ? num(sig[2]) : null,
      goal: counts ? num(counts[2]) : sig ? num(sig[1]) : null,
      endsAt: ends[id] || null,
      url: `${PETITION_BASE}/Detail?id=${id}`,
    });
  }
  const next = html.match(/<a class="page-link[^"]*"[^>]*href="[^"]*pageindex=\d+[^"]*"[^>]*>\s*Дараах/);
  const hasNext = Boolean(next) && !/disabled-link/.test(next[0]);
  return { items, hasNext };
}
