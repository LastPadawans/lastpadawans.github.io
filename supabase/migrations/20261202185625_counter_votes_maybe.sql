-- Third feedback option, "Talvez funcione" (0): for members whose teams are too weak to be sure.
alter table public.counter_votes drop constraint counter_votes_vote_check;
alter table public.counter_votes add constraint counter_votes_vote_check check (vote in (-1, 0, 1));
