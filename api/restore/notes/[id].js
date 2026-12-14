import { createHash } from 'node:crypto';
import { UUID, dbError, denyLog, methodNotAllowed, requireDeviceLogin, sendJson, toNote } from '../../../src/notes-server.mjs';

// 10단계 제작 3: POST /api/restore/notes/:id
// 비공개 사본(notes_backup)에서 그 메모 한 건만 되살립니다. 다른 메모와 감사 기록(restore_audit)은 건드리지 않습니다.
//  1) 로그인한 사람의 검증된 ID = 사본의 owner_id 일 때만(시험 계정 B는 B 메모만) 복원합니다.
//  2) 사본의 내용 해시를 다시 계산해 저장된 해시와 다르면 복원하지 않고 중단합니다.
//  3) 지금 행이 있으면 내용만 되돌리고, 지워졌으면 같은 ID·소유자로 다시 넣습니다.
//  4) 복원한 행을 다시 읽어 ID·소유자·내용 해시가 사본과 같은지 대조합니다.
//  5) 결과를 restore_audit에 한 줄 덧붙입니다(토큰·본문은 기록하지 않음).
const hashOf = (title, content) => createHash('sha256').update(`${title}\n${content}`, 'utf8').digest('hex');

export default async function handler(request, response) {
  if (request.method !== 'POST') return methodNotAllowed(response, ['POST']);
  const session = await requireDeviceLogin(request, response);
  if (!session) return;
  const { login, db } = session;
  const id = String(request.query?.id ?? '').toLowerCase();
  const record = async (result, sha = null) => {
    const { error } = await db.from('restore_audit').insert({ note_id: id, result, content_sha256: sha });
    if (error) console.error('restore_audit 기록 실패', error.code ?? 'unknown');
  };
  if (!UUID.test(id)) return sendJson(response, 404, { error: 'NOT_FOUND' });

  const { data: copy, error: copyError } = await db.from('notes_backup')
    .select('note_id, owner_id, title, content, content_sha256').eq('note_id', id).maybeSingle();
  if (copyError) return dbError(response, copyError, 'notes_backup 읽기 실패');
  if (!copy || copy.owner_id !== login.userId) {
    denyLog('restore_not_owner_or_no_backup');
    await record('not_owner_or_no_backup');
    return sendJson(response, 404, { error: 'NOT_FOUND' });
  }
  if (hashOf(copy.title, copy.content) !== copy.content_sha256) {
    denyLog('restore_backup_hash_mismatch');
    await record('backup_hash_mismatch');
    return sendJson(response, 409, { error: 'BACKUP_HASH_MISMATCH', message: '사본이 손상되어 복원을 중단했습니다.' });
  }

  const { data: current, error: currentError } = await db.from('notes')
    .select('owner_id').eq('note_id', id).maybeSingle();
  if (currentError) return dbError(response, currentError, 'notes 읽기 실패');
  if (current && current.owner_id !== copy.owner_id) {
    denyLog('restore_owner_conflict');
    await record('owner_conflict');
    return sendJson(response, 409, { error: 'OWNER_CONFLICT' });
  }
  const write = current
    ? db.from('notes').update({ title: copy.title, content: copy.content }).eq('note_id', id).eq('owner_id', copy.owner_id)
    : db.from('notes').insert({ note_id: id, owner_id: copy.owner_id, title: copy.title, content: copy.content });
  const { error: writeError } = await write;
  if (writeError) return dbError(response, writeError, 'notes 복원 실패');

  const { data: after, error: afterError } = await db.from('notes')
    .select('note_id, owner_id, title, content').eq('note_id', id).maybeSingle();
  if (afterError) return dbError(response, afterError, 'notes 복원 확인 실패');
  const sha = after ? hashOf(after.title, after.content) : null;
  const same = !!after && after.note_id === copy.note_id && after.owner_id === copy.owner_id && sha === copy.content_sha256;
  await record(same ? 'restored' : 'verify_failed', sha);
  if (!same) return sendJson(response, 500, { error: 'RESTORE_VERIFY_FAILED' });
  return sendJson(response, 200, { ...toNote(after), restored: true, contentSha256: sha });
}
