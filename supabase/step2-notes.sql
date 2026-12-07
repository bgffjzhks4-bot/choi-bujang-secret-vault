-- 2단계: 가상 메모 네 건을 학습용 Supabase 테이블로 옮깁니다.
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 을 누르세요.
-- 실제 개인정보·실제 키는 넣지 않습니다.

create table if not exists public.notes (
  id bigint generated always as identity primary key,
  -- 3단계 로그인에서 쓸 소유자 칸입니다. 지금은 auth.users 외래키를 걸지 않습니다.
  owner_id uuid,
  title text not null,
  content text not null,
  created_at timestamptz not null default now()
);

-- 행 단위 보안(RLS)을 켭니다. 정책을 만들지 않았으므로 anon·authenticated 는 아무 행도 읽지 못합니다.
alter table public.notes enable row level security;

-- 공개 역할의 테이블 권한도 거둡니다. 서버 전용 키(service role)만 읽을 수 있습니다.
revoke all on table public.notes from anon, authenticated;

-- 프로젝트를 만들 때 'Grant API access to new tables automatically'를 끄면 서버 역할에도 권한이 없습니다.
-- 서버 함수(서버 전용 키 = service_role)만 읽을 수 있도록 읽기 권한을 따로 줍니다.
grant usage on schema public to service_role;
grant select on table public.notes to service_role;

-- 가상 메모 네 건은 이 공개 저장소에 적지 않습니다(GitHub 최신 파일에 메모 문장을 남기지 않기 위해).
-- 처음 한 번만 Git에 올리지 않는 supabase/seed.local.sql 을 SQL Editor에서 실행해 넣었습니다.
-- 저장소에 다시 넣을 때는 Supabase Table Editor에서 notes 표에 직접 입력합니다.

-- 확인용: owner_id 칸과 RLS 상태
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'notes';
select relname, relrowsecurity from pg_class where relname = 'notes';
