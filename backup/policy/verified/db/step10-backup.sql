-- 10단계 제작 3: 비공개 가상 메모 사본(notes_backup)과 복원 감사 기록(restore_audit)
-- Supabase SQL Editor에서 [B] → [C] → [D] 순서로 한 번 실행합니다. 이메일·비밀값은 들어 있지 않습니다.
-- 두 표 모두 공개 역할(anon·authenticated·PUBLIC) 권한이 없고, 서버 함수용 service_role만 씁니다.

-- [B] 표 만들기
create table if not exists public.notes_backup (
  note_id uuid primary key,
  owner_id uuid not null,
  title text not null,
  content text not null,
  content_sha256 text not null,          -- sha256(title || 줄바꿈 || content) 16진수
  backed_up_at timestamptz not null default now()
);
create table if not exists public.restore_audit (
  id bigint generated always as identity primary key,
  note_id uuid not null,
  result text not null,                  -- restored / hash_mismatch / not_owner 등
  content_sha256 text,
  at timestamptz not null default now()
);
alter table public.notes_backup enable row level security;
alter table public.restore_audit enable row level security;
revoke all on table public.notes_backup, public.restore_audit from public, anon, authenticated;
grant select, insert on table public.notes_backup to service_role;
grant select, insert on table public.restore_audit to service_role;   -- 감사 기록은 덧붙이기만(수정·삭제 권한 없음)

-- [C] 침해 전 사본: 시험 계정 B의 가상 메모 「B의 시험 메모」 한 건만 복사합니다(이미 있으면 그대로).
insert into public.notes_backup (note_id, owner_id, title, content, content_sha256)
select n.note_id, n.owner_id, n.title, n.content,
       encode(sha256(convert_to(n.title || E'\n' || n.content, 'UTF8')), 'hex')
from public.notes n
where n.title = 'B의 시험 메모'
on conflict (note_id) do nothing;

-- [D] 사본 다시 읽어 검증: 원본과 ID·소유자·내용 해시가 같아야 합니다(same = true).
select b.note_id, b.owner_id, b.content_sha256,
       b.content_sha256 = encode(sha256(convert_to(n.title || E'\n' || n.content, 'UTF8')), 'hex')
         and b.owner_id = n.owner_id as same
from public.notes_backup b join public.notes n on n.note_id = b.note_id;
