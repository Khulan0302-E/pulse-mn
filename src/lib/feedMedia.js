// «Чөлөөт» нийтлэлийн зураг, бичлэг: шалгах, том зургийг жижигрүүлэх, Supabase Storage руу байршуулах.
import { uploadFile, validateFile } from './files';
import { isRemote, supabase } from './supabase';

export const MAX_ATTACH = 4;
const MAX_SIDE = 2048; // зургийн урт тал (px)

const loadImage = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Зургийг уншиж чадсангүй.')); };
    img.src = url;
  });

const toBlob = (canvas, type, q) => new Promise((r) => canvas.toBlob(r, type, q));

/**
 * Зургийг шаардлагатай бол жижигрүүлж WEBP (эсвэл JPEG) болгоно.
 * Утасны том зураг, хуулсан (paste) дэлгэцийн зураг 5 MB-аас хэтрэхгүй болно.
 */
export async function prepareImage(file) {
  const { img, url } = await loadImage(file);
  try {
    const w0 = img.naturalWidth;
    const h0 = img.naturalHeight;
    const scale = Math.min(1, MAX_SIDE / Math.max(w0, h0));
    const small = file.size <= 1.5 * 1024 * 1024 && scale === 1 && /^image\/(jpeg|png|webp)$/.test(file.type);
    if (small) return { file, w: w0, h: h0 };
    const w = Math.round(w0 * scale);
    const h = Math.round(h0 * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    let blob = await toBlob(canvas, 'image/webp', 0.86);
    let ext = 'webp';
    if (!blob || blob.type !== 'image/webp') { blob = await toBlob(canvas, 'image/jpeg', 0.86); ext = 'jpg'; }
    if (!blob) throw new Error('Зургийг боловсруулж чадсангүй.');
    return { file: new File([blob], `photo.${ext}`, { type: blob.type }), w, h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

const videoSize = (file) =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => { resolve({ w: v.videoWidth || null, h: v.videoHeight || null }); URL.revokeObjectURL(url); };
    v.onerror = () => { resolve({ w: null, h: null }); URL.revokeObjectURL(url); };
    v.src = url;
  });

/** Файлыг шалгаж, байршуулаад { type, url, w, h } буцаана */
export async function uploadPostMedia(raw) {
  const isVideo = /^video\//.test(raw.type) || /\.(mp4|webm|mov)$/i.test(raw.name || '');
  if (isVideo && (/quicktime/.test(raw.type) || /\.mov$/i.test(raw.name || ''))) {
    throw new Error('MOV бичлэгийг дэмжихгүй. MP4 эсвэл WEBM болгож оруулна уу.');
  }
  let file = raw;
  let dims = { w: null, h: null };
  if (!isVideo) {
    if (!/^image\//.test(raw.type)) throw new Error(`«${raw.name || 'файл'}» — зураг эсвэл бичлэг биш байна.`);
    const prepared = await prepareImage(raw);
    file = prepared.file;
    dims = { w: prepared.w, h: prepared.h };
  } else {
    dims = await videoSize(raw);
  }
  // Paste хийсэн зураг нэргүй ирж болно
  if (!/\.[a-z0-9]+$/i.test(file.name || '')) {
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm' }[file.type];
    if (ext) file = new File([file], `file.${ext}`, { type: file.type });
  }
  const check = await validateFile(file, 'media');
  if (!check.ok) throw new Error(check.error);
  const url = await uploadFile(file, 'media');
  return { type: check.type, url, ...dims };
}

/** Нийтлэл устгахад хавсралтыг Storage-оос цэвэрлэнэ (алдааг үл тооно) */
export async function removePostMedia(media = []) {
  if (!isRemote || !media.length) return;
  const paths = media
    .map((m) => m.url?.split('/storage/v1/object/public/media/')[1])
    .filter(Boolean)
    .map(decodeURIComponent);
  if (paths.length) await supabase.storage.from('media').remove(paths).catch(() => {});
}
