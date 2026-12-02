// FR-PUB-004: нүүр хуудсанд мэдээг төрлөөр ангилан харуулах
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Newspaper, FileSignature } from 'lucide-react';
import { useDb } from '../lib/useDb';
import { CATEGORIES } from '../lib/constants';
import { listPublished } from '../api/news';
import NewsCard, { LeadStory, CatLabel } from '../components/NewsCard';
import { WeatherCard, FxCard } from '../components/InfoWidgets';
import FeaturedCarousel from '../components/FeaturedCarousel';
import LatestShowcase from '../components/LatestShowcase';
import { Empty } from '../components/ui';
import { timeAgo } from '../lib/format';
import NotFound from './NotFound';
import Petitions from '../components/Petitions';

function Popular({ list }) {
  return (
    <div className="card widget">
      <div className="widget-head"><h3>Их уншсан</h3></div>
      <ol className="popular">
        {list.map((n, i) => (
          <li key={n.id}>
            <span className="popular-num">{i + 1}</span>
            <Link to={`/news/${n.id}`}>
              <CatLabel id={n.categoryId} />
              <span className="popular-title">{n.title}</span>
              <span className="muted small">{timeAgo(n.publishedAt)}</span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function Home() {
  useDb();
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const cat = slug ? CATEGORIES.find((c) => c.slug === slug) : null;
  if (slug && !cat) return <NotFound />;
  // Улс төр ангилалд «Нийтийн өргөдөл» таб
  const hasPetitions = cat?.slug === 'politics';
  const petitionTab = hasPetitions && params.get('tab') === 'urgudul';

  const all = listPublished();
  const items = cat ? all.filter((n) => n.categoryId === cat.id) : all;
  // «Онцлох мэдээ»: редакторын тэмдэглэсэн мэдээ (сүүлийнх нь эхэндээ, 8 хүртэл).
  // Карусель 3-аас доошгүй карттай байх ёстой тул цөөн бол сүүлийн мэдээгээр нөхнө.
  // Нэг ч мэдээ тэмдэглээгүй бол хамгийн их уншсан 5 мэдээг харуулна
  // («Сүүлийн мэдээ»-тэй давхцахгүйн тулд).
  const byViews = [...items].sort((a, b) => (b.views || 0) - (a.views || 0));
  let featured = [];
  if (!cat && items.length >= 3) {
    const flagged = items.filter((n) => n.featured).slice(0, 8);
    featured = flagged.length ? flagged : byViews.slice(0, 5);
    if (featured.length < 3) featured = [...featured, ...byViews.filter((n) => !featured.includes(n))].slice(0, 3);
  }
  const [lead, ...others] = items;
  // «Сүүлийн мэдээ»: үргэлж хамгийн сүүлд нийтлэгдсэн 6 мэдээ — шинэ мэдээ гармагц эхэнд нь орно
  // (Карусель байхгүй үед эхний мэдээ дээр том «LeadStory» болж харагдах тул давтахгүй)
  const latest = cat ? others : featured.length ? items.slice(0, 6) : others.slice(0, 6);
  const popular = [...all].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 5);

  return (
    <div className="container page">
      {cat && (
        <div className="cat-head" style={{ '--c': cat.color }}>
          <h1>{cat.name}</h1>
          {hasPetitions ? (
            <div className="cat-tabs" role="tablist">
              <button role="tab" aria-selected={!petitionTab} className={`cat-tab ${!petitionTab ? 'active' : ''}`} onClick={() => setParams({})}>
                <Newspaper size={15} /> Мэдээ <span className="muted">{items.length}</span>
              </button>
              <button role="tab" aria-selected={petitionTab} className={`cat-tab ${petitionTab ? 'active' : ''}`} onClick={() => setParams({ tab: 'urgudul' })}>
                <FileSignature size={15} /> Нийтийн өргөдөл
              </button>
            </div>
          ) : (
            <span className="muted">{items.length} мэдээ</span>
          )}
        </div>
      )}
      {petitionTab ? <Petitions /> : (<>
      {featured.length > 0 && (
        <section aria-labelledby="featured-title">
          <h2 id="featured-title" className="section-title top">Онцлох мэдээ</h2>
          <FeaturedCarousel items={featured} />
        </section>
      )}
      <div className="home-grid">
        <div className="home-main">
          {!lead ? (
            <div className="card"><Empty icon={Newspaper} title="Мэдээ олдсонгүй" text="Энэ ангилалд нийтлэгдсэн мэдээ одоогоор алга байна." /></div>
          ) : (
            <>
              {!featured.length && <LeadStory news={lead} />}
              {latest.length > 0 && (
                <>
                  <h2 className={`section-title ${featured.length ? 'first' : ''}`}>{cat ? 'Бусад мэдээ' : 'Сүүлийн мэдээ'}</h2>
                  {/* Нүүр хуудсанд «Сүүлийн мэдээ»-г showcase хэлбэрээр, ангиллын хуудсанд карт хэлбэрээр */}
                  {cat ? (
                    <div className="card-grid">
                      {latest.map((n) => <NewsCard key={n.id} news={n} />)}
                    </div>
                  ) : (
                    <LatestShowcase items={latest} />
                  )}
                </>
              )}
            </>
          )}

          {!cat && (
            <div className="cat-sections">
              {CATEGORIES.map((c) => {
                const list = all.filter((n) => n.categoryId === c.id).slice(0, 3);
                if (!list.length) return null;
                return (
                  <section key={c.id} className="cat-section">
                    <div className="cat-section-head" style={{ '--c': c.color }}>
                      <h2>{c.name}</h2>
                      <Link to={`/category/${c.slug}`} className="link">Бүгдийг үзэх →</Link>
                    </div>
                    <div className="card-grid">
                      {list.map((n) => <NewsCard key={n.id} news={n} />)}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
        <aside className="sidebar">
          <WeatherCard />
          <FxCard />
          {popular.length > 0 && <Popular list={popular} />}
        </aside>
      </div>
      </>)}
    </div>
  );
}
