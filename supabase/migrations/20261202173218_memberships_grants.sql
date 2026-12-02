-- The hosted project doesn't auto-grant new tables to the Data API roles, so grant explicitly.
-- service_role: the check-membership Edge Function maintains the table (it bypasses RLS).
-- authenticated: may read, but RLS limits each user to their own row. anon gets nothing.
grant select, insert, update, delete on public.memberships to service_role;
grant select on public.memberships to authenticated;
