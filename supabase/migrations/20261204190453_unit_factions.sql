-- Each unit's factions (swgoh.gg categories minus non-faction ones such as "Leader"), filled by
-- `npm run units`. The editor offers these as the faction list and pre-fills a team's factions
-- from its leader.
alter table public.units add column factions text[] not null default '{}';
