-- 5단계 만들기 2: notes 테이블의 직접 접근 권한 회수 (다른 테이블은 건드리지 않습니다)
-- 브라우저는 Vercel 서버 함수(/api/notes)로만 메모를 다룹니다.
-- 서버 함수는 서버 전용 키(service_role)를 쓰므로 그 권한과 RLS는 그대로 둡니다.

-- [A] 권한 대조 쿼리: 적용 전 한 번, 적용 후 한 번 실행해 비교합니다.
select r.role, p.priv,
  has_table_privilege(r.role, 'public.notes', p.priv) as has_privilege,
  exists (select 1 from information_schema.role_table_grants g
          where g.table_schema = 'public' and g.table_name = 'notes'
            and g.grantee = r.role and g.privilege_type = p.priv) as granted
from (values ('anon'), ('authenticated'), ('service_role')) as r(role)
cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) as p(priv)
order by r.role, p.priv;

-- [B] 적용: 공개 키(anon)·로그인 토큰(authenticated)·PUBLIC의 직접 권한을 모두 회수
revoke all on table public.notes from public, anon, authenticated;
alter table public.notes enable row level security;
-- 서버 함수용 권한은 유지
grant select, insert, update, delete on table public.notes to service_role;
