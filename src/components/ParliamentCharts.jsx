// «УИХ-ын бүрэлдэхүүн»: намын хуваарь (дугуй диаграм), хүйс (126 суудлын хүснэгт), насны бүлэг (хэвтээ багана).
// Намын хуваарийг сайтад орсон гишүүдээс тоолно; хүйс, насыг parliament.mn-ийн нийт дүнгээс авна.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Landmark, ExternalLink } from 'lucide-react';
import { PARLIAMENT_STATS, PARTY_FALLBACK_COLORS } from '../lib/parliamentStats';
import { fmtDate } from '../lib/format';

const pct = (n, total) => (total ? ((n / total) * 100).toFixed(1) : '0.0');
const norm = (s = '') => s.trim().toLowerCase();

/** Намын хуваарь: гишүүд орсон бол тэднээс, үгүй бол албан ёсны хуулбараас */
export function partyBreakdown(db) {
  const parties = db.parties || [];
  const mps = (db.candidates || []).filter((c) => c.isMp);
  let rows;
  if (mps.length) {
    const by = new Map();
    mps.forEach((c) => by.set(c.partyId ?? null, (by.get(c.partyId ?? null) || 0) + 1));
    rows = [...by].map(([id, count]) => {
      const p = parties.find((x) => x.id === id);
      return { id: p?.id ?? null, name: p ? p.name : 'Бие даагч', short: p?.shortName, color: p?.color, count };
    });
  } else {
    rows = PARLIAMENT_STATS.party.map((r) => {
      const p = parties.find((x) => norm(x.name) === norm(r.name));
      return { id: p?.id ?? null, name: p?.name || r.name, short: p?.shortName, color: p?.color, count: r.count };
    });
  }
  rows.sort((a, b) => b.count - a.count);
  rows.forEach((r, i) => { r.color ||= PARTY_FALLBACK_COLORS[i % PARTY_FALLBACK_COLORS.length]; });
  return { rows, total: rows.reduce((s, r) => s + r.count, 0), live: mps.length > 0 };
}

function PartyDonut({ rows, total }) {
  const [active, setActive] = useState(null);
  const R = 52;
  const C = 2 * Math.PI * R;
  const GAP = rows.length > 1 ? 2.2 : 0; // сегмент хоорондын зай (px)
  let start = 0;
  const segs = rows.map((r) => {
    const len = (r.count / total) * C;
    const seg = { ...r, dash: Math.max(len - GAP, 0.5), offset: -start };
    start += len;
    return seg;
  });
  const a = active != null ? rows[active] : null;
  return (
    <div className="pc-donut-wrap">
      <div className="pc-donut">
        <svg viewBox="0 0 140 140" role="img" aria-label={`Намын хуваарь: ${rows.map((r) => `${r.name} ${r.count}`).join(', ')}`}>
          <g transform="rotate(-90 70 70)">
            {segs.map((s, i) => (
              <circle key={s.name} cx="70" cy="70" r={R} fill="none" stroke={s.color} strokeWidth={active === i ? 22 : 18}
                strokeDasharray={`${s.dash} ${C - s.dash}`} strokeDashoffset={s.offset}
                className={`pc-seg ${active != null && active !== i ? 'dim' : ''}`}
                onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}>
                <title>{`${s.name}: ${s.count} (${pct(s.count, total)}%)`}</title>
              </circle>
            ))}
          </g>
        </svg>
        <div className="pc-donut-center" aria-hidden="true">
          {a ? (
            <><strong>{a.count}</strong><span>{a.short || a.name}</span><em>{pct(a.count, total)}%</em></>
          ) : (
            <><strong>{total}</strong><span>суудал</span></>
          )}
        </div>
      </div>
      <ul className="pc-legend">
        {rows.map((r, i) => {
          const body = (
            <>
              <span className="pc-swatch" style={{ background: r.color }} />
              <span className="pc-name">{r.name}</span>
              <span className="pc-num">{r.count}</span>
              <span className="pc-pct">{pct(r.count, total)}%</span>
            </>
          );
          return (
            <li key={r.name} className={active === i ? 'on' : ''} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}>
              {r.id ? <Link to={`/songuuli/nam/${r.id}`}>{body}</Link> : <span className="pc-row">{body}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SeatGrid({ female, male }) {
  const total = female + male;
  return (
    <div className="pc-gender">
      <div className="pc-gender-stats">
        <div className="pc-stat pc-stat-f">
          <strong>{female}</strong>
          <span>эмэгтэй · {pct(female, total)}%</span>
        </div>
        <div className="pc-stat pc-stat-m">
          <strong>{male}</strong>
          <span>эрэгтэй · {pct(male, total)}%</span>
        </div>
      </div>
      <div className="pc-seats" role="img" aria-label={`${total} суудлаас ${female} нь эмэгтэй, ${male} нь эрэгтэй гишүүн`}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={i < female ? 'f' : 'm'} title={i < female ? 'Эмэгтэй' : 'Эрэгтэй'} />
        ))}
      </div>
      <p className="pc-note">Нэг дөрвөлжин = нэг суудал</p>
    </div>
  );
}

function AgeBars({ rows }) {
  const known = rows.reduce((s, r) => s + r.count, 0);
  const max = Math.max(...rows.map((r) => r.count), 1);
  return (
    <div className="pc-age">
      <ul className="pc-bars" aria-label="Насны бүлгээр">
        {rows.map((r) => (
          <li key={r.label} title={`${r.label} нас: ${r.count} гишүүн (${pct(r.count, known)}%)`} className={r.count === max ? 'top' : ''}>
            <span className="pc-bar-label">{r.label}</span>
            <span className="pc-bar-track"><span className="pc-bar" style={{ width: `${(r.count / max) * 100}%` }} /></span>
            <span className="pc-bar-num">{r.count}</span>
          </li>
        ))}
      </ul>
      <p className="pc-note">Насны мэдээлэл нийтлэгдсэн {known} гишүүнээр</p>
    </div>
  );
}

export default function ParliamentCharts({ db }) {
  const { rows, total } = partyBreakdown(db);
  const s = PARLIAMENT_STATS;
  return (
    <section className="section pc" aria-labelledby="pc-title">
      <div className="section-head pc-head">
        <h2 id="pc-title" className="h-title"><Landmark size={18} /> УИХ-ын бүрэлдэхүүн</h2>
        <a className="pc-source" href={s.source} target="_blank" rel="noreferrer">
          Эх сурвалж: parliament.mn · {fmtDate(s.asOf, { time: false })} <ExternalLink size={12} />
        </a>
      </div>
      <div className="pc-grid">
        <div className="card pc-card pc-card-wide">
          <h3>Намаар</h3>
          <PartyDonut rows={rows} total={total} />
        </div>
        <div className="card pc-card">
          <h3>Хүйсээр</h3>
          <SeatGrid female={s.sex.female} male={s.sex.male} />
        </div>
        <div className="card pc-card">
          <h3>Насны бүлгээр</h3>
          <AgeBars rows={s.age} />
        </div>
      </div>
    </section>
  );
}
