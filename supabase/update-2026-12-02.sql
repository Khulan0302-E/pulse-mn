-- =====================================================================
-- Шинэчлэл 2026-12-02. Supabase → SQL Editor → New query → бүтнээр нь Run.
--   1. Намд бүртгэлийн дугаар (№), сошиал хуудас нэмнэ
--   2. Бүртгэлтэй 30 намыг оруулна. Ижил нэртэй нам байвал хоосон талбарыг нь л нөхнө.
-- Дахин ажиллуулж болно (давхардахгүй).
-- =====================================================================

alter table public.parties add column if not exists reg_no int;
alter table public.parties add column if not exists social_links text;   -- мөр бүрд нэг холбоос

with src (reg_no, name, short_name, website, social_links) as (values
  ( 1, 'Монгол Ардын нам',                    'МАН',   'http://nam.mn/',                    'https://www.facebook.com/Ardiinnam'),
  ( 2, 'Ардчилсан нам',                       'АН',    'https://an.mn/',                    'https://www.facebook.com/dempartym'),
  ( 3, 'Монголын Ногоон нам',                 'МНН',   'https://mongoliangreenparty.mn/',   'https://www.facebook.com/MongoliinNogoonNam'),
  ( 4, 'Иргэний зориг ногоон нам',            'ИЗНН',  'https://iznn.mn',                   'https://www.facebook.com/iznn.mn'),
  ( 5, 'Монголын уламжлалын нэгдсэн нам',     'МУНН',  'https://www.munn.mn',               'https://www.facebook.com/munnmn'),
  ( 6, 'Монголын Либерал Ардчилсан нам',      'МоЛАН', 'https://www.liberaldemparty.mn/',   'https://www.facebook.com/liberaldemparty'),
  ( 7, 'Эх орон нам',                         null,    null,                                null),
  ( 8, 'Бүгд Найрамдах нам',                  'БНН',   null,                                null),
  ( 9, 'Монголын социал демократ нам',        'МСДН',  null,                                null),
  (10, 'Монгол үндэсний ардчилсан нам',       'МҮАН',  'https://mndp.mn/',                  'https://www.facebook.com/muan.mndp'),
  (11, 'Эрх Чөлөө нам',                       'ЭЧН',   'https://www.freedomparty.mn',       E'https://www.facebook.com/profile.php?id=100081339829837\nhttps://www.facebook.com/Tumursukh2021'),
  (12, 'Их нам',                              'ИХН',   'https://www.ikhnam.mn/',            'https://www.facebook.com/IkhNamMn'),
  (13, 'Хөгжлийн хөтөлбөр нам',               'ХХН',   'https://www.devpparty.com',         null),
  (14, 'Монголын Ардчилсан Хөдөлгөөний нам',  'АХН',   null,                                null),
  (15, 'ХҮН нам',                             'ХҮН',   'https://www.hunnam.mn',             'https://www.facebook.com/Hunnam.mn'),
  (16, 'Эх орончдын нэгдсэн нам',             'ЭХНАМ', null,                                null),
  (17, 'Монгол Консерватив нам',              'МКН',   'https://mongolnam.mn/',             'https://www.facebook.com/profile.php?id=100069132013265'),
  (18, 'Тусгаар тогтнол, эв нэгдлийн нам',    'ТТЭНН', null,                                null),
  (19, 'Ард түмний хүч нам',                  'АТХН',  null,                                null),
  (20, 'Монголын хүний төлөө нам',            'МХТН',  null,                                null),
  (21, 'Үнэн ба Зөв нам',                     'ҮБЗН',  'https://unenzuv.mn/',               'https://www.facebook.com/UnenBaZuv'),
  (22, 'Эрх Чөлөөний Эвсэл нам',              'ЭН',    'https://liberte.mn/',               E'https://www.facebook.com/Liberte1206\nhttps://x.com/liberte1206'),
  (23, 'Дэлхийн монголчууд нам',              'ДМН',   null,                                'https://www.facebook.com/OfficialWorldMongolsParty'),
  (24, 'Ард түмний олонхийн засаглал нам',    'АТОЗН', null,                                E'https://www.facebook.com/groups/385125351871618\nhttps://www.facebook.com/groups/1803502769964858'),
  (25, 'Их эв нам',                           'ИЭН',   null,                                null),
  (26, 'Гэр Хороолол Хөгжлийн Нам',           'ГХХН',  null,                                null),
  (27, 'Миний Монгол нам',                    'ММН',   'https://mmnam.mn',                  null),
  (28, 'Иргэдийн Оролцооны Нэгдэл Нам',       'ИОН',   'https://cup.mn/',                   'https://www.facebook.com/civicunitypartyMN'),
  (29, 'Хамтын Сонголт нам',                  'ХСН',   null,                                'https://www.facebook.com/groups/175362893887377'),
  (30, 'Либертари нам',                       'ЛН',    'https://www.lpmongolia.org/',       null)
),
upd as (
  -- Өмнө нь гараар нэмсэн ижил нэртэй намын хоосон талбарыг л нөхнө (засварласныг дарахгүй)
  update public.parties p
     set reg_no       = coalesce(p.reg_no, s.reg_no),
         short_name   = coalesce(p.short_name, s.short_name),
         website      = coalesce(p.website, s.website),
         social_links = coalesce(p.social_links, s.social_links),
         updated_at   = now()
    from src s
   where lower(trim(p.name)) = lower(s.name)
  returning lower(trim(p.name)) as name
)
insert into public.parties (id, reg_no, name, short_name, website, social_links)
select s.reg_no, s.reg_no, s.name, s.short_name, s.website, s.social_links
  from src s
 where lower(s.name) not in (select name from upd)
   and not exists (select 1 from public.parties p where p.id = s.reg_no);

notify pgrst, 'reload schema';

-- Шалгах: select reg_no, name, short_name, website from public.parties order by reg_no;
