import { UUID, dbError, denyLog, methodNotAllowed, noteInput, readBody, requireDeviceLogin, sendJson, toNote }
  from '../../src/notes-server.mjs';

// GET·PUT·DELETE /api/notes/:id
// 4단계: 서버가 검증한 사용자 ID와 DB의 owner_id가 같은 행만 읽기·수정·삭제합니다.
// URL·본문의 owner_id는 믿지 않습니다. 남의 메모와 없는 메모는 똑같이 404로 거부합니다(기본 거부).
export default async function handler(request, response) {
  if (!['GET', 'PUT', 'DELETE'].includes(request.method)) {
    return methodNotAllowed(response, ['GET', 'PUT', 'DELETE']);
  }
  const session = await requireDeviceLogin(request, response);
  if (!session) return;
  const { login, db } = session;
  const id = String(request.query?.id ?? '');
  // 8단계 제작 3: 남의 메모·없는 메모·다른 구역 id는 똑같이 404로 거부하고 사유만 짧게 남깁니다.
  const notFound = (reason = 'not_owner_or_missing') => {
    denyLog(reason, `notes ${request.method}`);
    return sendJson(response, 404, { error: 'NOT_FOUND' });
  };
  if (!UUID.test(id)) return notFound('not_a_note_id');
  const noteId = id.toLowerCase();
  const mine = query => query.eq('note_id', noteId).eq('owner_id', login.userId);

  if (request.method === 'GET') {
    const { data, error } = await mine(db.from('notes').select('note_id, title, content')).maybeSingle();
    if (error) return dbError(response, error, 'notes 한 건 실패');
    return data ? sendJson(response, 200, toNote(data)) : notFound();
  }

  if (request.method === 'PUT') {
    const body = readBody(request);
    // 새 행의 소유자도 본인이어야 합니다. 소유자를 바꾸려는 요청은 거부합니다.
    if (body && body.owner_id !== undefined && body.owner_id !== login.userId) {
      denyLog('owner_change', 'notes PUT');
      return sendJson(response, 403, { error: 'FORBIDDEN', message: '메모 소유자는 바꿀 수 없습니다.' });
    }
    const fields = body && noteInput(body, { partial: true });
    if (!fields) return sendJson(response, 400, { error: 'INVALID_NOTE', message: 'title 또는 body를 비어 있지 않은 글자로 보내 주세요.' });
    // 기존 행이 본인 것일 때만 바뀌고, owner_id 칸은 수정 대상에 넣지 않아 새 행도 본인 소유로 남습니다.
    const { data, error } = await mine(db.from('notes').update(fields))
      .select('note_id, title, content, owner_id').maybeSingle();
    if (error) return dbError(response, error, 'notes 수정 실패');
    if (!data) return notFound();
    if (data.owner_id !== login.userId) return dbError(response, null, 'notes 수정 소유자 불일치');
    return sendJson(response, 200, toNote(data));
  }

  const { data, error } = await mine(db.from('notes').delete()).select('note_id');
  if (error) return dbError(response, error, 'notes 삭제 실패');
  return data?.length ? sendJson(response, 200, { id: noteId, deleted: true }) : notFound();
}
