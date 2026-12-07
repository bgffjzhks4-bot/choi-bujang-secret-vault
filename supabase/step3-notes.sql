-- 3단계: 메모 추가·수정·삭제를 위한 표 보완. Supabase SQL Editor에서 한 번 실행합니다.
-- API의 id는 UUID입니다. 기존 bigint id는 그대로 두고 note_id(UUID) 칸을 추가합니다.
alter table public.notes add column if not exists note_id uuid not null default gen_random_uuid();
create unique index if not exists notes_note_id_key on public.notes (note_id);

-- 서버 전용 키(service_role)만 쓰기 권한을 가집니다. anon·authenticated에는 여전히 아무 권한도 없습니다.
grant select, insert, update, delete on table public.notes to service_role;
revoke all on table public.notes from anon, authenticated;

-- 확인
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'notes' order by ordinal_position;
