-- A more common follow-up answer is no longer a miss: it adds half its value to what the lock holds.
-- A rarer one still lifts the lock to its value times 1, 1.5 or 2. Matches `holds` in index.html.
-- Every run that was allowed before is still allowed and is worth the same.
create or replace function crackr.run_loot(run text) returns integer
language plpgsql immutable set search_path = '' as $$
declare
  tier_value constant integer[] := array[10000, 25000, 50000, 80000, 100000];
  doubled_mult constant integer[] := array[2, 3, 4];
  lock_text text;
  tiers text;
  answer_value integer;
  held integer;
  loot integer := 0;
begin
  if run is null or run !~ '^(w[0-4]{1,3}|[ak][0-4]{1,2}|m)( (w[0-4]{1,3}|[ak][0-4]{1,2}|m)){6}$'
     or run ~ 'k.*k' then
    raise exception 'bad_run';
  end if;
  foreach lock_text in array pg_catalog.string_to_array(run, ' ') loop
    continue when lock_text = 'm';
    tiers := pg_catalog.substr(lock_text, 2);
    held := 0;
    for i in 1..pg_catalog.length(tiers) loop
      answer_value := tier_value[pg_catalog.substr(tiers, i, 1)::integer + 1];
      held := greatest(answer_value * doubled_mult[i] / 2, held + answer_value / 2);
    end loop;
    loot := loot + case when pg_catalog.left(lock_text, 1) = 'a' then held / 2 else held end;
  end loop;
  return loot;
end $$;
