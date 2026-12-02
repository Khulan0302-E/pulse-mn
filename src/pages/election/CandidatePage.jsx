// Нэр дэвшигчийн дэлгэрэнгүй: нас, нам, тойрог, боловсрол, өмнөх сонгуулийн түүх
import { Link, useParams } from 'react-router-dom';
import { ChevronRight, GraduationCap, Vote, Star, Building2, ExternalLink } from 'lucide-react';
import { useDb } from '../../lib/useDb';
import { candidateById, partyById, ageOf, socialLinksOf, GENDERS, setCandidateFeatured } from '../../api/election';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ROLES } from '../../lib/constants';
import { useState } from 'react';

/** Редактор, админ нэр дэвшигчийг шууд энэ хуудаснаас «Онцлох» болгоно */
function FeatureCandidateButton({ c }) {
  const { user } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (![ROLES.EDITOR, ROLES.ADMIN].includes(user?.role)) return null;
  const on = Boolean(c.featured);
  const toggle = async () => {
    setBusy(true);
    try {
      await setCandidateFeatured(user, c.id, !on);
      toast.success(on ? 'Онцлохоос хаслаа.' : '«Онцлох нэр дэвшигч» болголоо.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className={`btn btn-sm btn-secondary featured-toggle ${on ? 'on' : ''}`} onClick={toggle} disabled={busy} aria-pressed={on}>
      <Star size={14} fill={on ? 'currentColor' : 'none'} /> {on ? 'Онцлохоос хасах' : 'Онцлох болгох'}
    </button>
  );
}
import { Portrait, PartyChip } from './Election';
import NotFound from '../NotFound';

const RESULT_TONE = { 'Сонгогдсон': 'green', 'Сонгогдоогүй': 'gray', 'Нөхөн сонгууль': 'blue', 'Нэрээ татсан': 'amber' };

export default function CandidatePage() {
  const db = useDb();
  const c = candidateById(db, useParams().id);
  if (!c) return <NotFound />;
  const party = partyById(db, c.partyId);
  const age = ageOf(c.birthYear);
  const history = [...(c.electionHistory || [])].sort((a, b) => Number(b.year || 0) - Number(a.year || 0));
  return (
    <div className="container page narrow-page">
      <nav className="crumbs">
        <Link to={c.isMp ? '/songuuli?tab=gishuud' : '/songuuli'}>{c.isMp ? 'УИХ-ын гишүүд' : 'Сонгууль'}</Link><ChevronRight size={14} /><span>{c.fullName}</span>
      </nav>
      <div className="card cand-profile" style={{ '--party': party?.color || 'var(--accent)' }}>
        <div>
          <Portrait c={c} size="xl" />
          {/parliament\.mn/i.test(c.photoUrl || '') && <div className="photo-credit">Зураг: parliament.mn</div>}
        </div>
        <div className="cand-profile-body">
          {c.isMp && <span className="badge badge-blue mp-badge"><Building2 size={12} /> УИХ-ын гишүүн</span>}{' '}
          {c.featured && <span className="badge badge-amber"><Star size={12} /> Онцлох нэр дэвшигч</span>}{' '}
          <FeatureCandidateButton c={c} />
          <h1>{c.fullName}</h1>
          <PartyChip party={party} />
          <dl className="party-facts mt-16">
            <div><dt>Нас</dt><dd>{age ? `${age} (${c.birthYear} онд төрсөн)` : '—'}</dd></div>
            <div><dt>Тойрог</dt><dd>{c.district || '—'}</dd></div>
            {c.gender && <div><dt>Хүйс</dt><dd>{GENDERS[c.gender]}</dd></div>}
            {c.electedCount > 0 && <div><dt>УИХ-д сонгогдсон</dt><dd>{c.electedCount} удаа</dd></div>}
            <div className="span-2"><dt>Одоогийн албан тушаал</dt><dd>{c.position ? c.position.split(' · ').map((x) => <div key={x}>{x}</div>) : '—'}</dd></div>
            {socialLinksOf(c).length > 0 && (
              <div className="span-2"><dt>Сошиал хуудас</dt><dd className="social-links">
                {socialLinksOf(c).map((u) => <a key={u} className="link" href={u} target="_blank" rel="noreferrer">{/facebook\.com/i.test(u) ? 'Facebook' : /x\.com|twitter\.com/i.test(u) ? 'X' : 'Холбоос'} <ExternalLink size={12} /></a>)}
              </dd></div>
            )}
          </dl>
          {c.sourceUrl && (
            <p className="muted small mt-16">Эх сурвалж: <a className="link" href={c.sourceUrl} target="_blank" rel="noreferrer">{c.sourceUrl.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]} <ExternalLink size={11} /></a></p>
          )}
        </div>
      </div>

      {c.bio && (
        <section className="card mt-16"><div className="card-body">
          <h2 className="h-title">Танилцуулга</h2>
          {c.bio.split(/\n+/).map((p, i) => (/:$/.test(p) ? <h3 key={i} className="bio-sub">{p.slice(0, -1)}</h3> : <p key={i}>{p}</p>))}
        </div></section>
      )}

      <section className="card mt-16"><div className="card-body">
        <h2 className="h-title"><GraduationCap size={18} /> Боловсрол</h2>
        {c.education?.length ? (
          <ul className="timeline">
            {c.education.map((e, i) => (
              <li key={i}><span className="tl-year">{e.year || '—'}</span><div><strong>{e.school}</strong>{e.degree && <div className="muted small">{e.degree}</div>}</div></li>
            ))}
          </ul>
        ) : <p className="muted">Мэдээлэл ороогүй.</p>}
      </div></section>

      <section className="card mt-16"><div className="card-body">
        <h2 className="h-title"><Vote size={18} /> Өмнөх сонгуулийн оролцоо</h2>
        {history.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Он</th><th>Сонгууль</th><th>Тойрог</th><th>Нам</th><th>Санал</th><th>Үр дүн</th></tr></thead>
              <tbody>
                {history.map((h, i) => (
                  <tr key={i}>
                    <td className="nowrap">{h.year || '—'}</td><td>{h.election || '—'}</td><td>{h.district || '—'}</td>
                    <td>{h.party || '—'}</td><td className="nowrap">{h.votes || '—'}</td>
                    <td>{h.result ? <span className={`badge badge-${RESULT_TONE[h.result] || 'gray'}`}>{h.result}</span> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="muted">Өмнө нь сонгуульд нэр дэвшиж байсан мэдээлэл ороогүй.</p>}
      </div></section>
    </div>
  );
}
