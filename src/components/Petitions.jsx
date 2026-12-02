// «Нийтийн өргөдөл»: petition.parliament.mn-ийн өргөдлүүд (/api/petitions-ээр дамжиж ирнэ).
// Гарын үсэг зурах нь албан ёсны сайт дээр (иргэний цахим гарын үсгээр) хийгдэнэ.
import { useEffect, useState } from 'react';
import { ExternalLink, FileSignature, RefreshCw, Users, Clock } from 'lucide-react';
import { Empty, Spinner } from './ui';

const TYPES = [
  { id: 'All', label: 'Бүгд' },
  { id: 'New', label: 'Нэгдүгээр шат' },
  { id: 'Over100', label: 'Хоёрдугаар шат' },
  { id: 'NotDoneCompleted', label: 'Хугацаа дууссан' },
  { id: 'Completed', label: 'Амжилттай' },
];
const SOURCE = 'https://petition.parliament.mn';
const fmt = (n) => (n ?? 0).toLocaleString('en-US');

function remaining(endsAt) {
  if (!endsAt) return null;
  const ms = new Date(endsAt).getTime() - Date.now();
  if (Number.isNaN(ms)) return null;
  if (ms <= 0) return { ended: true, text: 'Санал авах хугацаа дууссан' };
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  return { ended: false, text: d > 0 ? `${d} хоног ${h} цаг үлдсэн` : `${h} цаг үлдсэн` };
}

// Ихэнх гарчиг бүтэн том үсгээр бичигдсэн тул уншихад хялбар болгоно
const sentence = (s = '') => (s.length > 12 && s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s);

function PetitionCard({ p }) {
  const left = remaining(p.endsAt);
  const share = p.goal ? Math.min(100, (p.signatures / p.goal) * 100) : 0;
  const reached = p.goal && p.signatures >= p.goal;
  return (
    <article className="pet-card">
      {p.image && <img className="pet-img" src={p.image} alt="" loading="lazy" />}
      <div className="pet-body">
        <div className="pet-meta">
          <span className="pet-no">{p.no}</span>
          {p.type && <span className="muted small">{p.type.replace(/^\d+\.\s*/, '')}</span>}
        </div>
        <h3 className="pet-title"><a href={p.url} target="_blank" rel="noreferrer">{sentence(p.title)}</a></h3>
        {p.summary && <p className="pet-summary">{p.summary}</p>}
        <div className="pet-progress" aria-label={`${fmt(p.signatures)} / ${fmt(p.goal)} гарын үсэг`}>
          <div className="pet-bar"><span style={{ width: `${Math.max(share, p.signatures ? 1 : 0)}%` }} className={reached ? 'done' : ''} /></div>
          <div className="pet-nums">
            <span><Users size={13} /> <strong>{fmt(p.signatures)}</strong> / {fmt(p.goal)}</span>
            {left && <span className={left.ended ? 'muted' : 'pet-left'}><Clock size={13} /> {left.text}</span>}
          </div>
        </div>
        <div className="pet-foot">
          <span className="muted small">{p.author}{p.date ? ` · ${p.date}` : ''}</span>
          {left?.ended ? (
            <a className="btn btn-secondary btn-sm" href={p.url} target="_blank" rel="noreferrer">Дэлгэрэнгүй <ExternalLink size={13} /></a>
          ) : (
            <a className="btn btn-primary btn-sm" href={p.url} target="_blank" rel="noreferrer"><FileSignature size={14} /> Гарын үсэг зурах <ExternalLink size={13} /></a>
          )}
        </div>
      </div>
    </article>
  );
}

export default function Petitions() {
  const [type, setType] = useState('All');
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [state, setState] = useState('loading'); // loading | more | ok | error
  const [reload, setReload] = useState(0);

  const load = async (t, pg) => {
    setState(pg === 1 ? 'loading' : 'more');
    try {
      const r = await fetch(`/api/petitions?type=${t}&page=${pg}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !Array.isArray(j.items)) throw new Error(j.error || 'error');
      setItems((prev) => (pg === 1 ? j.items : [...prev, ...j.items.filter((x) => !prev.some((y) => y.id === x.id))]));
      setHasNext(Boolean(j.hasNext));
      setPage(pg);
      setState('ok');
    } catch {
      setState('error');
    }
  };

  useEffect(() => { load(type, 1); }, [type, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="petitions" aria-label="Нийтийн өргөдөл">
      <div className="pet-intro">
        <p>
          Иргэд хууль санаачлах, Улсын Их Хуралд санал хүргүүлэх албан ёсны систем. Гарын үсгийг иргэний цахим гарын үсгээр
          <a className="link" href={SOURCE} target="_blank" rel="noreferrer"> petition.parliament.mn <ExternalLink size={12} /></a> дээр зурна.
        </p>
      </div>
      <div className="pet-chips" role="tablist" aria-label="Өргөдлийн шат">
        {TYPES.map((t) => (
          <button key={t.id} role="tab" aria-selected={type === t.id} className={`pet-chip ${type === t.id ? 'active' : ''}`} onClick={() => setType(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {state === 'loading' ? (
        <div className="pet-loading"><Spinner /> Өргөдлүүдийг ачаалж байна…</div>
      ) : state === 'error' && !items.length ? (
        <div className="card"><Empty icon={FileSignature} title="Өргөдлийн системээс мэдээлэл авч чадсангүй" text="Түр хүлээгээд дахин оролдоно уу."
          action={<button className="btn btn-secondary btn-sm" onClick={() => setReload((x) => x + 1)}><RefreshCw size={14} /> Дахин ачаалах</button>} /></div>
      ) : !items.length ? (
        <div className="card"><Empty icon={FileSignature} title="Энэ шатанд өргөдөл алга" /></div>
      ) : (
        <>
          <div className="pet-list">{items.map((p) => <PetitionCard key={p.id} p={p} />)}</div>
          {hasNext && (
            <div className="center mt-16">
              <button className="btn btn-secondary" disabled={state === 'more'} onClick={() => load(type, page + 1)}>
                {state === 'more' ? 'Ачаалж байна…' : 'Цааш үзэх'}
              </button>
            </div>
          )}
        </>
      )}
      <p className="muted small mt-16">Эх сурвалж: <a className="link" href={SOURCE} target="_blank" rel="noreferrer">УИХ-ын Нийтийн өргөдлийн систем</a>. Мэдээлэл 10 минут тутамд шинэчлэгдэнэ.</p>
    </section>
  );
}
