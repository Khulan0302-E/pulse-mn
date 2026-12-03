// Аймгаар мэдээ үзэх: газрын зураг (цаг агаар / мэдээний тоо) + сонгосон аймгийн цаг агаар, нийтлэгдсэн мэдээ
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MapPin, Newspaper, RefreshCw, Wind, Thermometer } from 'lucide-react';
import { useDb } from '../lib/useDb';
import { LOCATIONS } from '../lib/constants';
import { listPublished, locationById } from '../api/news';
import { useAimagWeather, AIMAG_CENTERS, fmtTemp } from '../lib/aimagWeather';
import { weatherLabel } from '../api/external';
import { timeAgo } from '../lib/format';
import MongoliaMap from '../components/MongoliaMap';
import NewsCard from '../components/NewsCard';
import { WeatherIcon } from '../components/InfoWidgets';
import { Empty } from '../components/ui';

const WEEKDAYS = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];

export function useAimagCounts() {
  const db = useDb();
  const counts = {};
  listPublished().forEach((n) => {
    const aimag = locationById(db, n.locationId)?.aimag;
    if (aimag) counts[aimag] = (counts[aimag] || 0) + 1;
  });
  return counts;
}

function AimagWeatherCard({ name, w, fetchedAt }) {
  return (
    <div className="card aimag-wx">
      <div className="aimag-wx-now">
        <span className="aimag-wx-icon"><WeatherIcon code={w.code} size={40} /></span>
        <div>
          <div className="aimag-wx-temp">{fmtTemp(w.temp)}C</div>
          <div className="muted small">{weatherLabel(w.code)} · {AIMAG_CENTERS[name]?.center}</div>
        </div>
        <dl className="aimag-wx-facts">
          <div><dt><Thermometer size={13} /> Мэдрэгдэх</dt><dd>{fmtTemp(w.feels)}</dd></div>
          <div><dt><Wind size={13} /> Салхи</dt><dd>{Math.round(w.wind)} м/с</dd></div>
        </dl>
      </div>
      {w.daily?.length > 0 && (
        <div className="aimag-wx-days">
          {w.daily.map((d, i) => (
            <div key={d.date} className="aimag-wx-day" title={weatherLabel(d.code)}>
              <span className="muted small">{i === 0 ? 'Өнөөдөр' : WEEKDAYS[new Date(`${d.date}T12:00:00`).getDay()]}</span>
              <WeatherIcon code={d.code} size={20} />
              <span><strong>{fmtTemp(d.max)}</strong> <span className="muted">{fmtTemp(d.min)}</span></span>
            </div>
          ))}
        </div>
      )}
      <div className="widget-foot">
        Эх сурвалж: <a className="link" href="https://open-meteo.com" target="_blank" rel="noreferrer">Open-Meteo</a>
        {fetchedAt && <> · {timeAgo(new Date(fetchedAt).toISOString())}</>}
        {' · '}<Link to="/tsag-agaar-hansh" className="link">Дэлгэрэнгүй ›</Link>
      </div>
    </div>
  );
}

export default function AimagNews() {
  const db = useDb();
  const nav = useNavigate();
  const { name } = useParams();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'news' ? 'news' : 'weather';
  const selected = name && LOCATIONS[name] ? name : null;
  const counts = useAimagCounts();
  const wx = useAimagWeather(true);
  const qs = view === 'news' ? '?view=news' : '';
  const go = (aimag) => nav(`/aimag/${encodeURIComponent(aimag)}${qs}`);
  const setView = (v) => setParams(v === 'news' ? { view: 'news' } : {}, { replace: true });
  const list = selected ? listPublished().filter((n) => locationById(db, n.locationId)?.aimag === selected) : [];
  const selWx = selected && wx.data ? wx.data[selected] : null;

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>{selected || 'Аймгаар мэдээ'}</h1>
          <p>
            {selected
              ? `${list.length} нийтлэгдсэн мэдээ · газрын зураг дээрээс өөр аймаг сонгож болно`
              : view === 'weather'
                ? 'Аймаг бүрийн одоогийн цаг агаар. Аймаг дээр дарж тухайн аймгийн мэдээг үзнэ үү.'
                : 'Газрын зураг дээрээс аймгаа сонгоно уу. Өнгө тод байх тусам мэдээ олон.'}
          </p>
        </div>
        {selected && <Link to={`/aimag${qs}`} className="btn btn-secondary btn-sm">Бүх аймаг</Link>}
      </div>

      <div className="card card-body">
        <div className="row between mn-toolbar">
          <div className="segmented mn-switch" role="tablist" aria-label="Газрын зургийн давхарга">
            <button type="button" role="tab" aria-selected={view === 'weather'} className={view === 'weather' ? 'active' : ''} onClick={() => setView('weather')}>
              Цаг агаар
            </button>
            <button type="button" role="tab" aria-selected={view === 'news'} className={view === 'news' ? 'active' : ''} onClick={() => setView('news')}>
              Мэдээний тоо
            </button>
          </div>
          {view === 'weather' && (
            <div className="row nowrap muted small">
              {wx.fetchedAt && <span>Шинэчилсэн: {timeAgo(new Date(wx.fetchedAt).toISOString())}</span>}
              <button className="icon-btn sm" onClick={wx.reload} disabled={wx.loading} title="Шинэчлэх" aria-label="Цаг агаар шинэчлэх">
                <RefreshCw size={15} className={wx.loading ? 'spin' : ''} />
              </button>
            </div>
          )}
        </div>

        {view === 'weather' && wx.error && (
          <p className="stale">
            {wx.data ? `Шинэчилж чадсангүй (${wx.error}). Сүүлд татсан өгөгдлийг харуулж байна.` : `Цаг агаарын мэдээлэл татаж чадсангүй (${wx.error}).`}
          </p>
        )}

        <MongoliaMap counts={counts} selected={selected} onSelect={go} mode={view} weather={wx.data} />

        <div className="aimag-chips">
          {Object.keys(LOCATIONS).map((a) => {
            const w = view === 'weather' && wx.data ? wx.data[a] : null;
            return (
              <button key={a} type="button" className={`aimag-chip ${selected === a ? 'active' : ''}`} onClick={() => go(a)}>
                {a} <span>{w ? fmtTemp(w.temp) : counts[a] || 0}</span>
              </button>
            );
          })}
        </div>
      </div>

      {selected && (
        <section className="mt-16">
          {selWx && <AimagWeatherCard name={selected} w={selWx} fetchedAt={wx.fetchedAt} />}
          <h2 className="section-title mt-16"><MapPin size={20} className="inline-icon" /> {selected} — мэдээ</h2>
          {list.length ? (
            <div className="card-grid">{list.map((n) => <NewsCard key={n.id} news={n} />)}</div>
          ) : (
            <div className="card">
              <Empty icon={Newspaper} title="Мэдээ алга" text="Энэ аймгаас одоогоор нийтлэгдсэн мэдээ алга байна." />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
