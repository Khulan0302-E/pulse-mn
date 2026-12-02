// «Чөлөөт»: бүртгэлтэй хэрэглэгч бүр санаа бодлоо нийтэлж, реакц дарж, сэтгэгдэл бичиж, дахин нийтэлнэ.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  MessageCircle, Repeat2, MoreHorizontal, Flag, Trash2, EyeOff, Eye, Send, RefreshCw, MessagesSquare, ChevronLeft, ChevronRight, Quote, CheckCircle2, Link2,
  ImagePlus, X, Play, AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ROLES, ROLE_LABELS } from '../lib/constants';
import { timeAgo } from '../lib/format';
import { Empty, Modal, Confirm, Spinner } from '../components/ui';
import {
  FEED_ENABLED, POST_MAX, COMMENT_MAX, REACTIONS, listPosts, getPost, listReports, resolveReports, createPost, deletePost,
  setPostHidden, react, undoRepost, listComments, addComment, deleteComment, report,
} from '../api/feed';
import { MAX_ATTACH, uploadPostMedia } from '../lib/feedMedia';

const isPlainRepost = (p) => Boolean(p.repostOf) && !p.body.trim() && !(p.media || []).length;

/** Зургийг бүтэн дэлгэцээр (← → товчоор шилжинэ) */
function Lightbox({ media, start, onClose }) {
  const [i, setI] = useState(start);
  const n = media.length;
  useEffect(() => {
    const k = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((x) => (x + 1) % n);
      if (e.key === 'ArrowLeft') setI((x) => (x - 1 + n) % n);
    };
    document.addEventListener('keydown', k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = prev; };
  }, [n, onClose]);
  const m = media[i];
  return (
    <div className="fp-lightbox" role="dialog" aria-modal="true" aria-label="Зураг" onClick={onClose}>
      <button type="button" className="fp-lb-close" aria-label="Хаах" onClick={onClose}><X size={22} /></button>
      {n > 1 && <button type="button" className="fp-lb-nav prev" aria-label="Өмнөх" onClick={(e) => { e.stopPropagation(); setI((i - 1 + n) % n); }}><ChevronLeft size={26} /></button>}
      <div className="fp-lb-stage" onClick={(e) => e.stopPropagation()}>
        {m.type === 'video' ? <video src={m.url} controls autoPlay playsInline /> : <img src={m.url} alt="" />}
      </div>
      {n > 1 && <button type="button" className="fp-lb-nav next" aria-label="Дараах" onClick={(e) => { e.stopPropagation(); setI((i + 1) % n); }}><ChevronRight size={26} /></button>}
      {n > 1 && <div className="fp-lb-count">{i + 1} / {n}</div>}
    </div>
  );
}

/** Нийтлэлийн зураг, бичлэгийн тор (1–4) */
function MediaGrid({ media = [] }) {
  const [open, setOpen] = useState(null);
  if (!media.length) return null;
  const single = media.length === 1 ? media[0] : null;
  const ratio = single?.w && single?.h ? Math.min(Math.max(single.w / single.h, 0.6), 2) : null;
  return (
    <>
      <div className={`fp-media fp-media-${media.length}`}>
        {media.map((m, i) => (
          m.type === 'video' ? (
            <div key={m.url} className="fp-media-item" style={single && ratio ? { aspectRatio: ratio } : undefined}>
              <video src={m.url} controls preload="metadata" playsInline />
            </div>
          ) : (
            <button key={m.url} type="button" className="fp-media-item" style={single && ratio ? { aspectRatio: ratio } : undefined} onClick={() => setOpen(i)} aria-label="Зургийг томоор харах">
              <img src={m.url} alt="" loading="lazy" />
            </button>
          )
        ))}
      </div>
      {open !== null && <Lightbox media={media.filter((m) => m.type === 'image')} start={media.filter((m, j) => m.type === 'image' && j < open).length} onClose={() => setOpen(null)} />}
    </>
  );
}

const STAFF = [ROLES.EDITOR, ROLES.ADMIN];
const AVATAR_COLORS = ['#2448d8', '#0f9f6e', '#c2410c', '#6d28d9', '#be185d', '#0e7490', '#a16207', '#4d7c0f'];
const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

function Avatar({ id, name, size = 40 }) {
  return (
    <span className="fp-avatar" style={{ width: size, height: size, fontSize: size * 0.38, background: AVATAR_COLORS[Number(id) % AVATAR_COLORS.length] }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

/** Текст доторх холбоосыг аюулгүйгээр холбоос болгоно */
function Linkified({ text }) {
  const parts = String(text || '').split(/(https?:\/\/[^\s<>"']+)/g);
  return parts.map((p, i) => (i % 2 ? <a key={i} href={p} target="_blank" rel="noreferrer nofollow ugc" className="link">{p.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)}</a> : p));
}

function PostText({ text }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 600;
  return (
    <div className="fp-text">
      <Linkified text={long && !open ? `${text.slice(0, 520).trimEnd()}…` : text} />
      {long && <button type="button" className="fp-more" onClick={() => setOpen(!open)}>{open ? 'Хураах' : 'Цааш унших'}</button>}
    </div>
  );
}

function AuthorLine({ p, small }) {
  return (
    <div className="fp-author">
      <Avatar id={p.authorId} name={p.authorName} size={small ? 30 : 40} />
      <div className="fp-author-text">
        <span className="fp-name">
          {p.authorName}
          {p.authorRole !== ROLES.CITIZEN && <span className={`fp-role fp-role-${p.authorRole}`}>{ROLE_LABELS[p.authorRole] || p.authorRole}</span>}
        </span>
        <Link to={`/cholot/${p.id}`} className="fp-time" title={new Date(p.createdAt).toLocaleString('mn-MN')}>{timeAgo(p.createdAt)}</Link>
      </div>
    </div>
  );
}

/** Гадуур дарахад хаагддаг жижиг цэс */
function useOutside(open, close) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) close(); };
    const k = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', h);
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [open, close]);
  return ref;
}

function ReactionSummary({ reactions }) {
  if (!reactions.length) return null;
  const counts = REACTIONS.map((r) => ({ ...r, n: reactions.filter((x) => x.kind === r.kind).length })).filter((r) => r.n).sort((a, b) => b.n - a.n);
  return (
    <span className="fp-rsum" title={counts.map((c) => `${c.emoji} ${c.label}: ${c.n}`).join('\n')}>
      <span className="fp-rsum-emoji">{counts.slice(0, 3).map((c) => <span key={c.kind}>{c.emoji}</span>)}</span>
      {reactions.length}
    </span>
  );
}

function ReactButton({ mine, onPick, disabled }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useOutside(open, close);
  const cur = REACTIONS.find((r) => r.kind === mine);
  return (
    <div className="fp-react" ref={ref}>
      <button type="button" className={`fp-act ${cur ? `on fp-on-${cur.kind}` : ''}`} onClick={() => setOpen(!open)} disabled={disabled} aria-haspopup="true" aria-expanded={open}>
        <span className="fp-act-emoji">{cur ? cur.emoji : '👍'}</span> {cur ? cur.label : 'Реакц'}
      </button>
      {open && (
        <div className="fp-picker" role="menu">
          {REACTIONS.map((r) => (
            <button key={r.kind} type="button" role="menuitem" className={mine === r.kind ? 'on' : ''} title={r.label} aria-label={r.label}
              onClick={() => { setOpen(false); onPick(mine === r.kind ? null : r.kind); }}>
              {r.emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Menu({ items }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useOutside(open, close);
  const list = items.filter(Boolean);
  if (!list.length) return null;
  return (
    <div className="fp-menu" ref={ref}>
      <button type="button" className="icon-btn fp-menu-btn" aria-label="Бусад үйлдэл" aria-expanded={open} onClick={() => setOpen(!open)}><MoreHorizontal size={18} /></button>
      {open && (
        <div className="fp-menu-list" role="menu">
          {list.map((it) => (
            <button key={it.label} type="button" role="menuitem" className={it.danger ? 'danger-text' : ''} onClick={() => { setOpen(false); it.onClick(); }}>
              {it.icon} {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ReportModal({ onSend, onClose }) {
  const [reason, setReason] = useState('');
  const presets = ['Спам, зар сурталчилгаа', 'Доромжилсон, үзэн ядсан үг', 'Худал, төөрөгдүүлсэн мэдээлэл', 'Хувийн мэдээлэл задруулсан'];
  return (
    <Modal title="Мэдээлэх" onClose={onClose} footer={<><button className="btn btn-secondary" onClick={onClose}>Болих</button><button className="btn btn-primary" disabled={!reason.trim()} onClick={() => onSend(reason)}>Илгээх</button></>}>
      <p className="muted small">Яагаад зохисгүй гэж үзэж байгаагаа сонгоно уу. Редактор шалгаж шийдвэрлэнэ.</p>
      <div className="fp-reasons">
        {presets.map((r) => (
          <label key={r} className="check"><input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} /> <span>{r}</span></label>
        ))}
        <input className="input" placeholder="Бусад шалтгаан…" maxLength={300} value={presets.includes(reason) ? '' : reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}

function Comments({ post, user, isStaff, onCount, toast }) {
  const [list, setList] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(null);
  useEffect(() => {
    listComments(post.id).then(setList).catch((e) => { toast.error(e.message); setList([]); });
  }, [post.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      const c = await addComment(post.id, text);
      setList((l) => [...(l || []), c]);
      setText('');
      onCount(1);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (c) => {
    try {
      await deleteComment(c.id);
      setList((l) => l.filter((x) => x.id !== c.id));
      onCount(-1);
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <div className="fp-comments">
      {list === null ? <div className="fp-loading-sm"><Spinner /></div> : list.map((c) => (
        <div key={c.id} className="fp-comment">
          <Avatar id={c.authorId} name={c.authorName} size={30} />
          <div className="fp-comment-body">
            <div className="fp-bubble">
              <span className="fp-name">{c.authorName}{c.authorRole !== ROLES.CITIZEN && <span className={`fp-role fp-role-${c.authorRole}`}>{ROLE_LABELS[c.authorRole]}</span>}</span>
              <div className="fp-text"><Linkified text={c.body} /></div>
            </div>
            <div className="fp-comment-meta">
              <span>{timeAgo(c.createdAt)}</span>
              {user && user.id !== c.authorId && <button type="button" onClick={() => setReporting(c)}>Мэдээлэх</button>}
              {user && (user.id === c.authorId || isStaff) && <button type="button" className="danger-text" onClick={() => remove(c)}>Устгах</button>}
            </div>
          </div>
        </div>
      ))}
      {user ? (
        <form className="fp-comment-form" onSubmit={send}>
          <Avatar id={user.id} name={user.fullName} size={30} />
          <textarea className="input" rows={1} placeholder="Сэтгэгдэл бичих…" maxLength={COMMENT_MAX} value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(e); } }} />
          <button className="icon-btn" disabled={busy || !text.trim()} aria-label="Илгээх"><Send size={17} /></button>
        </form>
      ) : (
        <p className="muted small fp-login-hint"><Link className="link" to="/login">Нэвтэрч</Link> сэтгэгдэл бичнэ үү.</p>
      )}
      {reporting && (
        <ReportModal onClose={() => setReporting(null)} onSend={async (reason) => {
          try { await report({ commentId: reporting.id, reason }); toast.success('Мэдээлсэнд баярлалаа. Редактор шалгана.'); } catch (err) { toast.error(err.message); }
          setReporting(null);
        }} />
      )}
    </div>
  );
}

function Embedded({ p }) {
  if (!p) return <div className="fp-embed fp-embed-gone muted small">Эх нийтлэл устгагдсан эсвэл нуугдсан.</div>;
  return (
    <Link to={`/cholot/${p.id}`} className="fp-embed">
      <AuthorLine p={p} small />
      {p.body && <div className="fp-text">{p.body.length > 280 ? `${p.body.slice(0, 280)}…` : p.body}</div>}
      {(p.media || []).length > 0 && (
        <div className="fp-embed-media">
          {p.media.slice(0, 4).map((m) => (m.type === 'video'
            ? <span key={m.url} className="fp-embed-thumb fp-embed-video"><Play size={18} /></span>
            : <img key={m.url} className="fp-embed-thumb" src={m.url} alt="" loading="lazy" />))}
        </div>
      )}
    </Link>
  );
}

/** Нэг нийтлэл. Тайлбаргүй дахин нийтлэл бол эх нийтлэлийг нь харуулж, үйлдлүүд эх нийтлэл дээр хийгдэнэ. */
function PostCard({ post, user, onChange, onRemove, onQuote, defaultOpen = false, toast }) {
  const isStaff = STAFF.includes(user?.role);
  const plainRepost = isPlainRepost(post);
  const target = plainRepost ? post.original : post;
  const [showComments, setShowComments] = useState(defaultOpen);
  const [ask, setAsk] = useState(null);
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);

  if (plainRepost && !target) {
    return null; // эх нийтлэл нь устгагдсан
  }
  const mine = user && target.reactions.find((r) => r.userId === user.id)?.kind;
  const needLogin = () => toast.info('Энэ үйлдлийг хийхийн тулд нэвтэрнэ үү.');
  const patch = (fields) => onChange(target.id, fields);

  const pick = async (kind) => {
    if (!user) return needLogin();
    const before = target.reactions;
    patch({ reactions: [...before.filter((r) => r.userId !== user.id), ...(kind ? [{ postId: target.id, userId: user.id, kind }] : [])] });
    try { await react(target.id, user.id, kind); } catch (e) { patch({ reactions: before }); toast.error(e.message); }
  };
  const repost = async () => {
    if (!user) return needLogin();
    setBusy(true);
    try {
      if (target.iReposted) {
        await undoRepost(target.id, user.id);
        patch({ iReposted: false, repostCount: Math.max(0, target.repostCount - 1) });
        onRemove({ repostOf: target.id, authorId: user.id });
        toast.success('Дахин нийтлэлээ буцаалаа.');
      } else {
        const created = await createPost({ repostOf: target.id, userId: user.id });
        patch({ iReposted: true, repostCount: target.repostCount + 1 });
        onRemove(null, created);
        toast.success('Дахин нийтэллээ.');
      }
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  const removePost = async (p) => {
    try { await deletePost(p.id, p.authorId === user?.id || isStaff ? p.media : []); onRemove({ id: p.id }); toast.success('Устгалаа.'); } catch (e) { toast.error(e.message); }
  };
  const toggleHidden = async (p) => {
    try { await setPostHidden(p.id, !p.hidden); onChange(p.id, { hidden: !p.hidden }); toast.success(p.hidden ? 'Дахин ил болголоо.' : 'Нийтлэлийг нуулаа.'); } catch (e) { toast.error(e.message); }
  };
  const copyLink = async () => {
    const url = `${window.location.origin}/cholot/${target.id}`;
    try { await navigator.clipboard.writeText(url); toast.success('Холбоосыг хууллаа.'); } catch { window.prompt('Холбоос:', url); }
  };

  return (
    <article className={`card fp-post ${post.hidden ? 'is-hidden' : ''}`}>
      {plainRepost && (
        <div className="fp-repost-line"><Repeat2 size={14} /> <strong>{user?.id === post.authorId ? 'Та' : post.authorName}</strong> дахин нийтэлсэн · {timeAgo(post.createdAt)}</div>
      )}
      <div className="fp-head">
        <AuthorLine p={target} />
        <Menu items={[
          { label: 'Холбоос хуулах', icon: <Link2 size={15} />, onClick: copyLink },
          user && user.id !== target.authorId && { label: 'Мэдээлэх', icon: <Flag size={15} />, onClick: () => setReporting(true) },
          isStaff && { label: target.hidden ? 'Ил болгох' : 'Нуух', icon: target.hidden ? <Eye size={15} /> : <EyeOff size={15} />, onClick: () => toggleHidden(target) },
          user && (user.id === target.authorId || isStaff) && { label: 'Устгах', icon: <Trash2 size={15} />, danger: true, onClick: () => setAsk(target) },
          plainRepost && user?.id === post.authorId && { label: 'Дахин нийтлэлээ буцаах', icon: <Repeat2 size={15} />, onClick: repost },
        ]} />
      </div>
      {target.hidden && <div className="fp-hidden-note"><EyeOff size={14} /> Редактор нуусан — зөвхөн танд болон редакторт харагдана.</div>}
      {target.body && <PostText text={target.body} />}
      <MediaGrid media={target.media} />
      {target.repostOf && <Embedded p={target.original} />}

      <div className="fp-stats">
        <ReactionSummary reactions={target.reactions} />
        <span className="fp-stats-right">
          {target.commentCount > 0 && <button type="button" onClick={() => setShowComments(true)}>{target.commentCount} сэтгэгдэл</button>}
          {target.repostCount > 0 && <span>{target.repostCount} дахин нийтэлсэн</span>}
        </span>
      </div>
      <div className="fp-actions">
        <ReactButton mine={mine} onPick={pick} />
        <button type="button" className={`fp-act ${showComments ? 'on' : ''}`} onClick={() => setShowComments(!showComments)}><MessageCircle size={17} /> Сэтгэгдэл</button>
        <RepostButton reposted={target.iReposted} busy={busy} onRepost={repost} onQuote={() => (user ? onQuote(target) : needLogin())} />
      </div>
      {showComments && (
        <Comments post={target} user={user} isStaff={isStaff} toast={toast} onCount={(d) => patch({ commentCount: Math.max(0, target.commentCount + d) })} />
      )}
      {ask && <Confirm title="Нийтлэлийг устгах уу?" text="Устгасан нийтлэл, түүний сэтгэгдэл, реакц бүгд бүрмөсөн устна." confirmLabel="Устгах" tone="danger" onConfirm={() => removePost(ask)} onClose={() => setAsk(null)} />}
      {reporting && (
        <ReportModal onClose={() => setReporting(false)} onSend={async (reason) => {
          try { await report({ postId: target.id, reason }); toast.success('Мэдээлсэнд баярлалаа. Редактор шалгана.'); } catch (err) { toast.error(err.message); }
          setReporting(false);
        }} />
      )}
    </article>
  );
}

function RepostButton({ reposted, busy, onRepost, onQuote }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useOutside(open, close);
  return (
    <div className="fp-react" ref={ref}>
      <button type="button" className={`fp-act ${reposted ? 'on fp-on-repost' : ''}`} disabled={busy} onClick={() => setOpen(!open)} aria-expanded={open}>
        <Repeat2 size={17} /> {reposted ? 'Дахин нийтэлсэн' : 'Дахин нийтлэх'}
      </button>
      {open && (
        <div className="fp-menu-list fp-menu-up" role="menu">
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onRepost(); }}><Repeat2 size={15} /> {reposted ? 'Дахин нийтлэлээ буцаах' : 'Шууд дахин нийтлэх'}</button>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onQuote(); }}><Quote size={15} /> Санал бодлоо нэмж нийтлэх</button>
        </div>
      )}
    </div>
  );
}

function Composer({ user, onPosted, toast, quote = null, onCancel, autoFocus }) {
  const [text, setText] = useState('');
  const [items, setItems] = useState([]); // { key, preview, type, status: 'up'|'ok'|'err', media, error }
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => () => itemsRef.current.forEach((it) => URL.revokeObjectURL(it.preview)), []);

  const addFiles = (list) => {
    const files = [...list].filter((f) => /^(image|video)\//.test(f.type) || /\.(jpe?g|png|webp|mp4|webm|mov)$/i.test(f.name || ''));
    if (!files.length) return;
    const room = MAX_ATTACH - itemsRef.current.length;
    if (room <= 0) { toast.error(`Нэг нийтлэлд ${MAX_ATTACH} хүртэл зураг, бичлэг хавсаргана.`); return; }
    if (files.length > room) toast.info(`Эхний ${room} файлыг л нэмлээ (дээд тал нь ${MAX_ATTACH}).`);
    files.slice(0, room).forEach((f) => {
      const key = `${Date.now()}-${Math.random()}`;
      const type = /^video\//.test(f.type) || /\.(mp4|webm|mov)$/i.test(f.name || '') ? 'video' : 'image';
      setItems((l) => [...l, { key, type, preview: URL.createObjectURL(f), status: 'up' }]);
      uploadPostMedia(f)
        .then((media) => setItems((l) => l.map((x) => (x.key === key ? { ...x, status: 'ok', media } : x))))
        .catch((e) => {
          setItems((l) => l.map((x) => (x.key === key ? { ...x, status: 'err', error: e.message } : x)));
          toast.error(e.message || 'Файл байршуулж чадсангүй.');
        });
    });
  };
  const removeItem = (key) => setItems((l) => {
    const it = l.find((x) => x.key === key);
    if (it) URL.revokeObjectURL(it.preview);
    return l.filter((x) => x.key !== key);
  });
  const onPaste = (e) => {
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) { e.preventDefault(); addFiles(files); }
  };
  const uploading = items.some((x) => x.status === 'up');
  const ready = items.filter((x) => x.status === 'ok').map((x) => x.media);
  const canPost = !busy && !uploading && (text.trim() || ready.length || quote);

  const submit = async () => {
    if (!canPost) return;
    setBusy(true);
    try {
      const p = await createPost({ body: text, repostOf: quote?.id || null, media: ready, userId: user.id });
      items.forEach((it) => URL.revokeObjectURL(it.preview));
      setText('');
      setItems([]);
      onPosted(p);
      toast.success('Нийтэллээ.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  const left = POST_MAX - text.length;
  return (
    <div className={`${quote ? 'fp-composer fp-composer-modal' : 'card fp-composer'} ${drag ? 'is-drag' : ''}`}
      onDragOver={(e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}>
      <div className="fp-composer-row">
        <Avatar id={user.id} name={user.fullName} />
        <textarea className="fp-input" rows={quote ? 3 : 2} maxLength={POST_MAX} autoFocus={autoFocus}
          placeholder={quote ? 'Энэ нийтлэлийн талаар юу бодож байна?' : `${(user.fullName || '').split(' ').pop() || 'Та'}, юу бодож байна?`}
          value={text} onChange={(e) => setText(e.target.value)} onPaste={onPaste}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(); }} />
      </div>
      {items.length > 0 && (
        <div className="fp-attach-list">
          {items.map((it) => (
            <div key={it.key} className={`fp-attach ${it.status}`} title={it.error || ''}>
              {it.type === 'video' ? <video src={it.preview} muted playsInline /> : <img src={it.preview} alt="" />}
              {it.type === 'video' && <span className="fp-attach-badge"><Play size={12} /></span>}
              {it.status === 'up' && <span className="fp-attach-state"><Spinner /></span>}
              {it.status === 'err' && <span className="fp-attach-state err"><AlertCircle size={20} /></span>}
              <button type="button" className="fp-attach-x" aria-label="Хасах" onClick={() => removeItem(it.key)}><X size={14} /></button>
            </div>
          ))}
        </div>
      )}
      {quote && <Embedded p={quote} />}
      {drag && <div className="fp-drop-hint">Зураг, бичлэгээ энд тавина уу</div>}
      <div className="fp-composer-foot">
        <button type="button" className="btn btn-ghost btn-sm fp-attach-btn" onClick={() => fileRef.current?.click()} disabled={items.length >= MAX_ATTACH}
          title="Зураг (JPG, PNG, WEBP) эсвэл бичлэг (MP4, WEBM ≤50 MB). Ctrl+V-ээр хуулсан зургаа шууд оруулж болно.">
          <ImagePlus size={17} /> Зураг / бичлэг
        </button>
        <input ref={fileRef} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,image/*,video/mp4,video/webm"
          onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
        <span className={`small fp-count ${left < 100 ? 'danger-text' : 'muted'}`}>{text.length ? `${left}` : ''}</span>
        <span className="fp-composer-btns">
          {onCancel && <button className="btn btn-secondary btn-sm" onClick={onCancel}>Болих</button>}
          <button className="btn btn-primary btn-sm" disabled={!canPost} onClick={submit}>{busy ? 'Нийтэлж байна…' : uploading ? 'Байршуулж байна…' : 'Нийтлэх'}</button>
        </span>
      </div>
    </div>
  );
}

function useFeedState() {
  const [posts, setPosts] = useState([]);
  const change = useCallback((id, fields) => {
    setPosts((list) => list.map((p) => {
      let n = p.id === id ? { ...p, ...fields } : p;
      if (n.original?.id === id) n = { ...n, original: { ...n.original, ...fields } };
      return n;
    }));
  }, []);
  // remove({id}) — нийтлэл хасах; remove({repostOf, authorId}) — тухайн хүний дахин нийтлэлийг хасах; remove(null, created) — шинэ нийтлэл нэмэх
  const remove = useCallback((what, created) => {
    if (created) { setPosts((list) => [created, ...list]); return; }
    setPosts((list) => list.filter((p) => (what.id ? p.id !== what.id && p.repostOf !== what.id
      : !(p.repostOf === what.repostOf && p.authorId === what.authorId && isPlainRepost(p)))));
  }, []);
  return { posts, setPosts, change, remove };
}

function ReportsPanel({ user, toast }) {
  const [data, setData] = useState(null);
  const load = useCallback(() => listReports().then(setData).catch((e) => { toast.error(e.message); setData({ reports: [], posts: [], comments: [] }); }), [toast]);
  useEffect(() => { load(); }, [load]);
  if (!data) return <div className="fp-loading"><Spinner /></div>;
  const groups = [
    ...data.posts.map((p) => ({ key: `p${p.id}`, post: p, reasons: data.reports.filter((r) => r.postId === p.id) })),
    ...data.comments.map((c) => ({ key: `c${c.id}`, comment: c, reasons: data.reports.filter((r) => r.commentId === c.id) })),
  ].sort((a, b) => b.reasons.length - a.reasons.length);
  if (!groups.length) return <div className="card"><Empty icon={CheckCircle2} title="Шийдвэрлээгүй мэдээлэл алга" /></div>;
  const act = async (fn, msg) => { try { await fn(); toast.success(msg); load(); } catch (e) { toast.error(e.message); } };
  return groups.map((g) => (
    <div key={g.key} className="card fp-report">
      <div className="fp-report-head">
        <span className="badge badge-red"><Flag size={12} /> {g.reasons.length} мэдээлэл</span>
        <span className="muted small">{[...new Set(g.reasons.map((r) => r.reason))].join(' · ')}</span>
      </div>
      {g.post ? (
        <div className="fp-report-target"><AuthorLine p={g.post} small />{g.post.body && <div className="fp-text">{g.post.body}</div>}<MediaGrid media={g.post.media} />{g.post.hidden && <span className="badge">Нуусан</span>}</div>
      ) : (
        <div className="fp-report-target"><span className="muted small">Сэтгэгдэл · {g.comment.authorName} · {timeAgo(g.comment.createdAt)}</span><div className="fp-text">{g.comment.body}</div></div>
      )}
      <div className="fp-report-actions">
        <button className="btn btn-secondary btn-sm" onClick={() => act(() => resolveReports({ postId: g.post?.id, commentId: g.comment?.id }), 'Зөрчилгүй гэж тэмдэглэлээ.')}><CheckCircle2 size={14} /> Зөрчилгүй</button>
        {g.post && !g.post.hidden && <button className="btn btn-secondary btn-sm" onClick={() => act(async () => { await setPostHidden(g.post.id, true); await resolveReports({ postId: g.post.id }); }, 'Нийтлэлийг нуулаа.')}><EyeOff size={14} /> Нуух</button>}
        <button className="btn btn-danger btn-sm" onClick={() => act(() => (g.post ? deletePost(g.post.id, g.post.media) : deleteComment(g.comment.id)), 'Устгалаа.')}><Trash2 size={14} /> Устгах</button>
      </div>
    </div>
  ));
}

export default function Free() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const isStaff = STAFF.includes(user?.role);
  const [filter, setFilter] = useState('all');
  const { posts, setPosts, change, remove } = useFeedState();
  const [state, setState] = useState('loading');
  const [hasMore, setHasMore] = useState(false);
  const [quote, setQuote] = useState(null);

  const load = useCallback(async (more = false) => {
    if (!FEED_ENABLED) { setState('ok'); return; }
    setState(more ? 'more' : 'loading');
    try {
      if (id) {
        const p = await getPost(Number(id), user?.id);
        setPosts(p ? [p] : []);
        setHasMore(false);
      } else if (filter !== 'reports') {
        const before = more && posts.length ? posts[posts.length - 1].createdAt : null;
        const r = await listPosts({ before, filter, userId: user?.id });
        setPosts((list) => (more ? [...list, ...r.posts.filter((p) => !list.some((x) => x.id === p.id))] : r.posts));
        setHasMore(r.hasMore);
      }
      setState('ok');
    } catch (e) {
      toast.error(e.message);
      setState('error');
    }
  }, [id, filter, user?.id, posts, setPosts, toast]);

  useEffect(() => { load(false); }, [id, filter, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const tabs = [
    { id: 'all', label: 'Бүх нийтлэл' },
    user && { id: 'mine', label: 'Миний нийтлэл' },
    isStaff && { id: 'reports', label: 'Мэдээлэгдсэн' },
    isStaff && { id: 'hidden', label: 'Нуусан' },
  ].filter(Boolean);

  return (
    <div className="container page fp-page">
      <div className="fp-layout">
        <div className="fp-main">
          {id ? (
            <button className="btn btn-ghost btn-sm fp-back" onClick={() => nav('/cholot')}><ChevronLeft size={16} /> Чөлөөт</button>
          ) : (
            <div className="fp-hero">
              <h1>Чөлөөт</h1>
              <p className="muted">Санаа бодлоо чөлөөтэй хуваалцаж, бусадтай ярилцах талбар.</p>
            </div>
          )}

          {!FEED_ENABLED ? (
            <div className="card"><Empty icon={MessagesSquare} title="«Чөлөөт» хэсэг Supabase горимд ажиллана" text="Демо горимд нийтлэл хадгалагдахгүй." /></div>
          ) : (
            <>
              {!id && (user ? (
                <Composer user={user} toast={toast} onPosted={(p) => { if (filter === 'all' || filter === 'mine') setPosts((l) => [p, ...l]); }} />
              ) : (
                <div className="card fp-guest">
                  <MessagesSquare size={22} />
                  <div><strong>Та ч бас санаа бодлоо хуваалцаарай</strong><p className="muted small">Бүртгэлтэй хэрэглэгч бүр нийтлэл бичиж, реакц дарж, сэтгэгдэл үлдээж, дахин нийтэлнэ.</p></div>
                  <div className="fp-guest-btns"><Link to="/login" className="btn btn-secondary btn-sm">Нэвтрэх</Link><Link to="/register" className="btn btn-primary btn-sm">Бүртгүүлэх</Link></div>
                </div>
              ))}

              {!id && tabs.length > 1 && (
                <div className="fp-tabs" role="tablist">
                  {tabs.map((t) => (
                    <button key={t.id} role="tab" aria-selected={filter === t.id} className={`pet-chip ${filter === t.id ? 'active' : ''}`} onClick={() => setFilter(t.id)}>{t.label}</button>
                  ))}
                  <button className="icon-btn fp-refresh" aria-label="Шинэчлэх" title="Шинэчлэх" onClick={() => load(false)}><RefreshCw size={16} /></button>
                </div>
              )}

              {filter === 'reports' && !id ? (
                <ReportsPanel user={user} toast={toast} />
              ) : state === 'loading' ? (
                <div className="fp-loading"><Spinner /> Ачаалж байна…</div>
              ) : !posts.length ? (
                <div className="card"><Empty icon={MessagesSquare} title={id ? 'Нийтлэл олдсонгүй' : filter === 'mine' ? 'Та одоогоор нийтлэл бичээгүй байна' : 'Анхны нийтлэлийг та бичээрэй'} /></div>
              ) : (
                <div className="fp-list">
                  {posts.map((p) => (
                    <PostCard key={p.id} post={p} user={user} toast={toast} onChange={change} onRemove={remove} onQuote={setQuote} defaultOpen={Boolean(id)} />
                  ))}
                  {hasMore && (
                    <div className="center"><button className="btn btn-secondary" disabled={state === 'more'} onClick={() => load(true)}>{state === 'more' ? 'Ачаалж байна…' : 'Цааш үзэх'}</button></div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
        <aside className="fp-side">
          <div className="card card-body fp-rules">
            <h3>Чөлөөт хэсгийн дүрэм</h3>
            <ul>
              <li>Бусдыг хүндэтгэж, доромжилсон үг хэрэглэхгүй.</li>
              <li>Худал, төөрөгдүүлсэн мэдээлэл түгээхгүй.</li>
              <li>Бусдын хувийн мэдээллийг (утас, хаяг г.м.) нийтлэхгүй.</li>
              <li>Зохисгүй нийтлэлийг ⋯ → «Мэдээлэх» дарж редакторт мэдэгдэнэ.</li>
            </ul>
            <p className="muted small">Нийтлэл бүр зохиогчийн хувийн байр суурь бөгөөд Freshest News-ийн байр суурийг илэрхийлэхгүй.</p>
          </div>
        </aside>
      </div>
      {quote && user && (
        <Modal title="Санал бодлоо нэмж нийтлэх" onClose={() => setQuote(null)}>
          <Composer user={user} toast={toast} quote={quote} autoFocus onCancel={() => setQuote(null)} onPosted={(p) => {
            setQuote(null);
            change(quote.id, { repostCount: (quote.repostCount || 0) + 1 });
            if (!id && filter !== 'hidden') setPosts((l) => [p, ...l]);
          }} />
        </Modal>
      )}
    </div>
  );
}
