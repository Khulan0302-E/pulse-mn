-- =====================================================================
-- Шинэчлэл 2026-12-03 (2). Supabase → SQL Editor → New query → бүтнээр нь Run.
-- «Чөлөөт» нийтлэлд зураг, бичлэг (4 хүртэл) хавсаргана. update-2026-12-03.sql-ийн ДАРАА ажиллуулна.
-- Дахин ажиллуулж болно.
-- =====================================================================

alter table public.free_posts add column if not exists media jsonb not null default '[]'::jsonb;

alter table public.free_posts drop constraint if exists free_posts_not_empty;
alter table public.free_posts add constraint free_posts_not_empty
  check (char_length(btrim(body)) > 0 or repost_of is not null or jsonb_array_length(media) > 0);
alter table public.free_posts drop constraint if exists free_posts_media_shape;
alter table public.free_posts add constraint free_posts_media_shape
  check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 4);

-- «Тайлбаргүй дахин нийтлэл» = текст ч, хавсралт ч үгүй
drop index if exists public.free_posts_one_repost;
create unique index free_posts_one_repost on public.free_posts (author_id, repost_of)
  where repost_of is not null and btrim(body) = '' and media = '[]'::jsonb;

create or replace function public.free_set_author() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  me public.profiles%rowtype;
  root public.free_posts%rowtype;
begin
  select * into me from public.profiles where auth_id = auth.uid() and status = 'active';
  if me.id is null then
    raise exception 'Нэвтэрсэн, идэвхтэй хэрэглэгч л бичнэ.' using errcode = '42501';
  end if;
  new.author_id := me.id;
  new.author_name := coalesce(nullif(btrim(me.full_name), ''), 'Хэрэглэгч');
  new.author_role := me.role;
  new.created_at := now();
  if tg_table_name = 'free_posts' then
    new.hidden := false;
    new.comment_count := 0;
    new.repost_count := 0;
    -- Зураг, бичлэг: зөвхөн тухайн хэрэглэгчийн өөрийн хавтаснаас (media bucket), дээд тал нь 4
    new.media := coalesce(new.media, '[]'::jsonb);
    if jsonb_typeof(new.media) <> 'array' or jsonb_array_length(new.media) > 4 then
      raise exception 'Нэг нийтлэлд 4 хүртэл зураг, бичлэг хавсаргана.' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from jsonb_array_elements(new.media) m
       where coalesce(m->>'type', '') not in ('image', 'video')
          or coalesce(m->>'url', '') !~ ('^https://[^/]+/storage/v1/object/public/media/' || auth.uid()::text || '/[0-9a-f]+\.(jpg|jpeg|png|webp|mp4|webm)$')
    ) then
      raise exception 'Хавсралт буруу байна. Дахин оруулна уу.' using errcode = 'P0001';
    end if;
    new.media := (select coalesce(jsonb_agg(jsonb_build_object('type', m->>'type', 'url', m->>'url',
                    'w', case when (m->>'w') ~ '^\d{1,5}$' then (m->>'w')::int end,
                    'h', case when (m->>'h') ~ '^\d{1,5}$' then (m->>'h')::int end)), '[]'::jsonb)
                    from jsonb_array_elements(new.media) m);
    if (select count(*) from public.free_posts where author_id = me.id and created_at > now() - interval '1 hour') >= 30 then
      raise exception 'Цагт 30-аас олон нийтлэл бичих боломжгүй. Түр хүлээнэ үү.' using errcode = 'P0001';
    end if;
    if new.repost_of is not null then
      select * into root from public.free_posts where id = new.repost_of;
      if root.id is null or root.hidden then
        raise exception 'Энэ нийтлэл олдсонгүй.' using errcode = 'P0001';
      end if;
      -- Тайлбаргүй дахин нийтлэлийг дахин нийтлэхэд эх нийтлэл рүү нь заана
      if root.repost_of is not null and btrim(root.body) = '' and root.media = '[]'::jsonb then
        new.repost_of := root.repost_of;
      end if;
    end if;
  else
    if (select count(*) from public.free_comments where author_id = me.id and created_at > now() - interval '1 hour') >= 120 then
      raise exception 'Хэт олон сэтгэгдэл бичлээ. Түр хүлээнэ үү.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

revoke execute on function public.free_set_author() from public, anon, authenticated;
notify pgrst, 'reload schema';
