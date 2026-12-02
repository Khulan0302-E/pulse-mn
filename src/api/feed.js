// «Чөлөөт»: бүртгэлтэй хэрэглэгчдийн нийтлэл, реакц, сэтгэгдэл, дахин нийтлэл.
// Бусад хэсгээс ялгаатай нь бүх өгөгдлийг нэг дор ачаалдаггүй — хуудаслан Supabase-ээс шууд уншина.
// Эрхийг серверийн RLS, триггер хамгаална (update-2026-12-03.sql).
import { isRemote, supabase } from '../lib/supabase';
import { fromRow, translateError } from '../lib/remote';
import { removePostMedia } from '../lib/feedMedia';

export const FEED_ENABLED = isRemote;
export const POST_MAX = 2000;
export const COMMENT_MAX = 1000;
export const PAGE_SIZE = 20;

export const REACTIONS = [
  { kind: 'like', emoji: '👍', label: 'Таалагдлаа' },
  { kind: 'love', emoji: '❤️', label: 'Хайртай' },
  { kind: 'haha', emoji: '😆', label: 'Инээдтэй' },
  { kind: 'sad', emoji: '😢', label: 'Гунигтай' },
  { kind: 'angry', emoji: '😡', label: 'Уурласан' },
];

const MESSAGES = {
  free_posts_one_repost: 'Та энэ нийтлэлийг аль хэдийн дахин нийтэлсэн байна.',
  free_reports_once: 'Та үүнийг аль хэдийн мэдээлсэн байна. Баярлалаа!',
};

function fail(error) {
  const name = error?.message?.match(/constraint "([^"]+)"/)?.[1];
  if (error?.code === '23505' && MESSAGES[name]) throw new Error(MESSAGES[name]);
  if (error?.code === 'P0001' || (error?.code === '42501' && /Нэвтэр/.test(error.message || ''))) throw new Error(error.message);
  if (error?.code === 'PGRST205' || error?.code === '42P01') {
    throw new Error('«Чөлөөт» хэсгийн хүснэгт Supabase дээр алга. supabase/update-2026-12-03.sql-ийг ажиллуулна уу.');
  }
  throw new Error(translateError(error));
}

async function run(query) {
  const { data, error } = await query;
  if (error) fail(error);
  return data;
}

const need = () => {
  if (!FEED_ENABLED) throw new Error('«Чөлөөт» хэсэг зөвхөн Supabase горимд ажиллана.');
};

/** Нийтлэлүүдэд эх нийтлэл (repost), реакц, (нэвтэрсэн бол) өөрөө дахин нийтэлсэн эсэхийг нэмнэ */
async function hydrate(posts, userId = null) {
  const ids = new Set(posts.map((p) => p.id));
  const missing = [...new Set(posts.map((p) => p.repostOf).filter((id) => id && !ids.has(id)))];
  const originals = missing.length
    ? (await run(supabase.from('free_posts').select('*').in('id', missing))).map(fromRow)
    : [];
  const all = [...posts, ...originals];
  const reactions = all.length
    ? (await run(supabase.from('free_reactions').select('post_id, user_id, kind').in('post_id', all.map((p) => p.id)))).map(fromRow)
    : [];
  const mine = userId && all.length
    ? new Set((await run(supabase.from('free_posts').select('repost_of, media').eq('author_id', userId).eq('body', '').in('repost_of', all.map((p) => p.id))))
      .filter((r) => !(r.media || []).length).map((r) => r.repost_of))
    : new Set();
  const byId = new Map(all.map((p) => [p.id, { ...p, reactions: reactions.filter((r) => r.postId === p.id), iReposted: mine.has(p.id) }]));
  return posts.map((p) => ({ ...byId.get(p.id), original: p.repostOf ? byId.get(p.repostOf) || null : undefined }));
}

/**
 * Нийтлэлийн жагсаалт (шинэ нь эхэндээ).
 * filter: 'all' | 'mine' | 'hidden' (редактор, админ) ; before: ISO огноо — үүнээс өмнөхийг
 */
export async function listPosts({ before = null, filter = 'all', userId = null } = {}) {
  need();
  let q = supabase.from('free_posts').select('*').order('created_at', { ascending: false }).limit(PAGE_SIZE);
  if (before) q = q.lt('created_at', before);
  if (filter === 'mine' && userId) q = q.eq('author_id', userId);
  if (filter === 'hidden') q = q.eq('hidden', true);
  else if (filter !== 'mine') q = q.eq('hidden', false);
  const posts = (await run(q)).map(fromRow);
  return { posts: await hydrate(posts, userId), hasMore: posts.length === PAGE_SIZE };
}

export async function getPost(id, userId = null) {
  need();
  const rows = (await run(supabase.from('free_posts').select('*').eq('id', id))).map(fromRow);
  return rows[0] ? (await hydrate(rows, userId))[0] : null;
}

/** Мэдээлэгдсэн (report) нийтлэл, сэтгэгдлүүд — редактор, админд */
export async function listReports() {
  need();
  const reports = (await run(supabase.from('free_reports').select('*').eq('status', 'open').order('created_at', { ascending: false }).limit(200))).map(fromRow);
  const postIds = [...new Set(reports.map((r) => r.postId).filter(Boolean))];
  const commentIds = [...new Set(reports.map((r) => r.commentId).filter(Boolean))];
  const posts = postIds.length ? await hydrate((await run(supabase.from('free_posts').select('*').in('id', postIds))).map(fromRow)) : [];
  const comments = commentIds.length ? (await run(supabase.from('free_comments').select('*').in('id', commentIds))).map(fromRow) : [];
  return { reports, posts, comments };
}

export async function resolveReports({ postId = null, commentId = null }) {
  need();
  let q = supabase.from('free_reports').update({ status: 'resolved' }).eq('status', 'open');
  q = postId ? q.eq('post_id', postId) : q.eq('comment_id', commentId);
  await run(q);
}

export async function createPost({ body = '', repostOf = null, media = [], userId = null }) {
  need();
  const text = String(body || '').trim();
  if (!text && !repostOf && !media.length) throw new Error('Юу хэлэхийг хүсэж байгаагаа бичих эсвэл зураг хавсаргана уу.');
  if (text.length > POST_MAX) throw new Error(`Нийтлэл ${POST_MAX} тэмдэгтээс хэтрэхгүй.`);
  const rows = await run(supabase.from('free_posts').insert({ body: text, repost_of: repostOf, media }).select('*'));
  return (await hydrate(rows.map(fromRow), userId))[0];
}

export async function deletePost(id, media = []) {
  need();
  const rows = await run(supabase.from('free_posts').delete().eq('id', id).select('id'));
  if (!rows?.length) throw new Error('Танд энэ нийтлэлийг устгах эрх байхгүй байна.');
  await removePostMedia(media);
}

export async function setPostHidden(id, hidden) {
  need();
  const rows = await run(supabase.from('free_posts').update({ hidden }).eq('id', id).select('id'));
  if (!rows?.length) throw new Error('Танд энэ үйлдлийг хийх эрх байхгүй байна.');
}

/** Реакц тавих / солих; kind = null бол хасна */
export async function react(postId, userId, kind) {
  need();
  if (!kind) {
    await run(supabase.from('free_reactions').delete().eq('post_id', postId).eq('user_id', userId));
    return;
  }
  await run(supabase.from('free_reactions').upsert({ post_id: postId, user_id: userId, kind }, { onConflict: 'post_id,user_id' }));
}

/** Тайлбаргүй дахин нийтлэлээ буцаах */
export async function undoRepost(postId, userId) {
  need();
  const rows = await run(supabase.from('free_posts').select('id, media').eq('repost_of', postId).eq('author_id', userId).eq('body', ''));
  const plain = (rows || []).filter((r) => !(r.media || []).length).map((r) => r.id);
  if (plain.length) await run(supabase.from('free_posts').delete().in('id', plain));
}

export async function listComments(postId) {
  need();
  return (await run(supabase.from('free_comments').select('*').eq('post_id', postId).order('created_at').limit(500))).map(fromRow);
}

export async function addComment(postId, body) {
  need();
  const text = String(body || '').trim();
  if (!text) throw new Error('Сэтгэгдлээ бичнэ үү.');
  if (text.length > COMMENT_MAX) throw new Error(`Сэтгэгдэл ${COMMENT_MAX} тэмдэгтээс хэтрэхгүй.`);
  const rows = await run(supabase.from('free_comments').insert({ post_id: postId, body: text }).select('*'));
  return fromRow(rows[0]);
}

export async function deleteComment(id) {
  need();
  const rows = await run(supabase.from('free_comments').delete().eq('id', id).select('id'));
  if (!rows?.length) throw new Error('Танд энэ сэтгэгдлийг устгах эрх байхгүй байна.');
}

/** Зохисгүй нийтлэл, сэтгэгдлийг мэдээлэх (RLS-ийн улмаас буцааж уншихгүй) */
export async function report({ postId = null, commentId = null, reason = '' }) {
  need();
  await run(supabase.from('free_reports').insert({ post_id: postId, comment_id: commentId, reason: String(reason).slice(0, 300) }));
}
