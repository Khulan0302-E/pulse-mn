#!/usr/bin/env python3
"""parliament-members-*.jsonl → supabase/update-2026-12-02-mps.sql

Ажиллуулах:  python3 supabase/data/build_mps_sql.py
Мөр бүр: [id, овог нэр, товч нэр, зураг, нам, албан тушаал, [дарга хариуцсан хороо], сонгогдсон тоо,
          facebook, [боловсрол], [ажилласан байдал (сүүлийн 6)]]
Эх сурвалж: https://parliament.mn/api/parliament/members/  (2026-12-02-нд татсан)
"""
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE / 'parliament-members-2026-12-02.jsonl'
OUT = HERE.parent / 'update-2026-12-02-mps.sql'
PHOTO = 'https://parliament.mn/uploads/parliament_members/profile/'
ID_BASE = 2024_0000  # candidates.id = 20240000 + parliament.mn-ийн гишүүний id (дахин ажиллуулахад давхардахгүй)

# Намын графикийн өнгө (өнгө сонгоогүй намд л онооно) — өнгө үл ялгагчид шалгасан
PARTY_COLORS = {
    'Монгол Ардын нам': '#e34948',
    'Ардчилсан нам': '#2a78d6',
    'Хүн нам': '#eda100',
    'Иргэний зориг ногоон нам': '#008300',
    'Үндэсний эвсэл': '#6250d6',
}

YEAR_RE = re.compile(r'^\s*(\d{4}(?:\s*[-–]\s*\d{2,4})?)\s*(?:онд|оноос|он)?\s*[,.-]?\s*(.*)$')


def q(v):
    """SQL string literal (null-safe)."""
    if v is None:
        return 'null'
    return "'" + str(v).replace("'", "''") + "'"


def edu_rows(lines):
    rows = []
    for line in lines:
        m = YEAR_RE.match(line)
        year, text = (m.group(1).replace(' ', ''), m.group(2)) if m and m.group(2) else ('', line)
        text = text.strip().rstrip('.,').strip()
        rows.append({'school': text[:200], 'degree': '', 'year': year[:200]})
    return rows


def main():
    rows = [json.loads(l) for l in SRC.read_text(encoding='utf-8').splitlines() if l.strip()]
    assert len(rows) == len({r[0] for r in rows}), 'давхардсан id'
    values = []
    for pid, full, short, photo, party, role, chairs, elected, fb, edu, work in rows:
        position = ' · '.join([role, *chairs])[:150]
        history = [{'year': '2024', 'election': 'УИХ-ын ээлжит сонгууль', 'district': '', 'party': party or '',
                    'result': 'Сонгогдсон', 'votes': ''}]
        bio = ('Ажилласан байдал (сүүлийн):\n' + '\n'.join(work)) if work else None
        values.append('  (' + ', '.join([
            str(ID_BASE + pid), q(full), q(short), q(PHOTO + photo if photo else None), q(party), q(position),
            str(int(elected or 1)), q(fb),
            q(json.dumps(edu_rows(edu), ensure_ascii=False)) + '::jsonb',
            q(json.dumps(history, ensure_ascii=False)) + '::jsonb',
            q(bio), q(f'https://parliament.mn/member/{pid}'),
        ]) + ')')

    colors = ',\n'.join(f'  ({q(n)}, {q(c)})' for n, c in PARTY_COLORS.items())
    sql = f"""-- =====================================================================
-- Шинэчлэл 2026-12-02 (2). Supabase → SQL Editor → New query → бүтнээр нь Run.
--   1. Нэр дэвшигчид: УИХ-ын гишүүн эсэх, хэд дахь удаа сонгогдсон, хүйс, эх сурвалж
--   2. «Үндэсний эвсэл»-ийг нам/эвслийн жагсаалтад нэмж, 5 намд графикийн өнгө онооно (өнгөгүй бол л)
--   3. УИХ-ын одоогийн 126 гишүүнийг parliament.mn-ийн нийтэд нээлттэй мэдээллээс оруулна
--      (нэр, нам, албан тушаал, боловсрол, сүүлийн ажлууд, сонгогдсон тоо, албан ёсны зураг).
--      Утас, имэйл, хаяг, хөрөнгийн мэдүүлэг ОРУУЛААГҮЙ.
-- Дахин ажиллуулж болно: аль хэдийн байгаа гишүүнийг дарж бичихгүй (засварласан нь хэвээр).
-- Эх файл: supabase/data/parliament-members-2026-12-02.jsonl  (build_mps_sql.py-гаар үүсгэв)
-- =====================================================================

alter table public.candidates add column if not exists is_mp         boolean not null default false;
alter table public.candidates add column if not exists elected_count int check (elected_count is null or elected_count between 0 and 20);
alter table public.candidates add column if not exists gender        varchar(10) check (gender is null or gender in ('male', 'female'));
alter table public.candidates add column if not exists source_url    varchar(500);
alter table public.candidates add column if not exists social_links  text;
create index if not exists candidates_is_mp_idx on public.candidates (is_mp) where is_mp;

-- Үндэсний эвсэл (2024 оны сонгуульд эвслээр оролцсон)
insert into public.parties (id, name, short_name)
select 900001, 'Үндэсний эвсэл', 'ҮЭ'
 where not exists (select 1 from public.parties where lower(trim(name)) = lower('Үндэсний эвсэл'))
   and not exists (select 1 from public.parties where id = 900001);

update public.parties p set color = c.color, updated_at = now()
  from (values
{colors}
  ) as c(name, color)
 where lower(trim(p.name)) = lower(c.name) and p.color is null;

with src (id, full_name, short_name, photo_url, party_name, position, elected_count, fb, education, election_history, bio, source_url) as (values
{',\n'.join(values)}
),
resolved as (
  select s.*, (select p.id from public.parties p where lower(trim(p.name)) = lower(s.party_name) limit 1) as party_id
    from src s
),
-- Өмнө нь гараар нэмсэн ижил нэртэй нэр дэвшигч байвал хоосон талбарыг нь л нөхнө
upd as (
  update public.candidates c
     set is_mp         = true,
         elected_count = coalesce(c.elected_count, r.elected_count),
         party_id      = coalesce(c.party_id, r.party_id),
         position      = coalesce(c.position, r.position),
         photo_url     = coalesce(c.photo_url, r.photo_url),
         education     = case when c.education = '[]'::jsonb then r.education else c.education end,
         election_history = case when c.election_history = '[]'::jsonb then r.election_history else c.election_history end,
         bio           = coalesce(c.bio, r.bio),
         source_url    = coalesce(c.source_url, r.source_url),
         social_links  = coalesce(c.social_links, r.fb),
         updated_at    = now()
    from resolved r
   where c.id <> r.id
     and lower(trim(c.full_name)) in (lower(r.full_name), lower(r.short_name))
  returning r.id
)
insert into public.candidates (id, full_name, photo_url, party_id, position, education, election_history, bio,
                               is_mp, elected_count, source_url, social_links)
select r.id, r.full_name, r.photo_url, r.party_id, r.position, r.education, r.election_history, r.bio,
       true, r.elected_count, r.source_url, r.fb
  from resolved r
 where r.id not in (select id from upd)
on conflict (id) do nothing;

notify pgrst, 'reload schema';

-- Шалгах:
-- select count(*) filter (where is_mp) as mps, count(*) as all_candidates from public.candidates;
-- select p.name, count(*) from public.candidates c left join public.parties p on p.id = c.party_id where c.is_mp group by 1 order by 2 desc;
"""
    OUT.write_text(sql, encoding='utf-8')
    print(f'{OUT.name}: {len(values)} гишүүн, {len(sql.encode())} байт')


if __name__ == '__main__':
    main()
