-- 4단계 만들기 3: notes 테이블 RLS와 최소 권한 (다른 테이블은 건드리지 않습니다)
-- 앱 API는 서버 전용 키(service_role)로 접근하며 소유자 검사는 API에서 합니다.
-- 아래 정책은 DB 자체에도 "본인 행만" 규칙을 거는 두 번째 잠금장치입니다.

-- [A] 권한 대조 쿼리: 적용 전에 한 번, 적용 후에 한 번 실행해 비교합니다.
select r.role, p.priv,
  has_table_privilege(r.role, 'public.notes', p.priv) as has_privilege,
  exists (select 1 from information_schema.role_table_grants g
          where g.table_schema = 'public' and g.table_name = 'notes'
            and g.grantee = r.role and g.privilege_type = p.priv) as granted
from (values ('anon'), ('authenticated')) as r(role)
cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'),
                   ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) as p(priv)
order by r.role, p.priv;

-- [B] 적용
alter table public.notes enable row level security;

revoke all on table public.notes from public, anon, authenticated;
grant select, insert, update, delete on table public.notes to authenticated;

drop policy if exists notes_select_own on public.notes;
drop policy if exists notes_insert_own on public.notes;
drop policy if exists notes_update_own on public.notes;
drop policy if exists notes_delete_own on public.notes;

create policy notes_select_own on public.notes
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy notes_insert_own on public.notes
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy notes_update_own on public.notes
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy notes_delete_own on public.notes
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- [C] 정책 확인
select policyname, cmd, roles, qual, with_check
from pg_policies where schemaname = 'public' and tablename = 'notes'
order by policyname;
