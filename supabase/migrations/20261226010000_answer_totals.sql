-- How many players open each lock with each answer, so that rarity can follow real play (tools/rarity.js).
-- Prompts and answers arrive as fingerprints made by answerId in stats.js. No typed text, visitor ids or times are stored.

create table crackr.answers (
  day    integer not null,          -- days since launch, 2026-12-25 is day 0
  prompt text not null,
  answer text not null,
  n      integer not null default 1,
  primary key (day, prompt, answer)
);
alter table crackr.answers enable row level security;

create function public.crackr_count_answer(day integer, prompt text, answer text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  launch constant date := date '2026-12-25';
  utc timestamp := now() at time zone 'utc';
begin
  if prompt is null or answer is null or prompt !~ '^[0-9a-f]{8}$' or answer !~ '^[0-9a-f]{8}$' then
    raise exception 'bad_answer';
  end if;
  -- The same window as crackr_post: today somewhere on Earth, with an hour to finish a heist begun before midnight.
  if day is null or day < (utc - interval '13 hours')::date - launch or day > (utc + interval '14 hours')::date - launch then
    raise exception 'bad_day';
  end if;
  update crackr.answers a set n = a.n + 1
    where a.day = crackr_count_answer.day and a.prompt = crackr_count_answer.prompt and a.answer = crackr_count_answer.answer;
  if found then return true; end if;
  -- A day's seven lists hold a few hundred answers at most, so made-up ones cannot fill the table.
  if (select count(*) from crackr.answers a where a.day = crackr_count_answer.day) >= 3000 then return false; end if;
  insert into crackr.answers as a (day, prompt, answer)
    values (crackr_count_answer.day, crackr_count_answer.prompt, crackr_count_answer.answer)
    on conflict on constraint answers_pkey do update set n = a.n + 1;
  return true;
end $$;

-- Every list's totals over all days, as {prompt: {answer: players}}. For the SQL editor only.
create function crackr.answer_totals() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(pg_catalog.jsonb_object_agg(p.prompt, p.counts), '{}'::jsonb) from (
    select t.prompt, pg_catalog.jsonb_object_agg(t.answer, t.n) as counts from (
      select a.prompt, a.answer, sum(a.n) as n from crackr.answers a group by a.prompt, a.answer) t
    group by t.prompt) p
$$;

revoke all on function crackr.answer_totals() from public;
revoke all on function public.crackr_count_answer(integer, text, text) from public, anon, authenticated;
grant execute on function public.crackr_count_answer(integer, text, text) to anon;
