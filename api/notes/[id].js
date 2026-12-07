import { UUID, dbError, methodNotAllowed, noteInput, readBody, requireLogin, sendJson, toNote }
  from '../../src/notes-server.mjs';

// GET·PUT·DELETE /api/notes/:id
// 로그인 여부만 검사합니다. 소유자 검사는 아직 없어 B가 A의 메모를 고칠 수 있습니다(4단계에서 막음).
export default async function handler(request, response) {
  if (!['GET', 'PUT', 'DELETE'].includes(request.method)) {
    return methodNotAllowed(response, ['GET', 'PUT', 'DELETE']);
  }
  const session = await requireLogin(request, response);
  if (!session) return;
  const { db } = session;
  const id = String(request.query?.id ?? '');
  const notFound = () => sendJson(response, 404, { error: 'NOT_FOUND' });
  if (!UUID.test(id)) return notFound();
  const noteId = id.toLowerCase();

  if (request.method === 'GET') {
    const { data, error } = await db.from('notes').select('note_id, title, content')
      .eq('note_id', noteId).maybeSingle();
    if (error) return dbError(response, error, 'notes 한 건 실패');
    return data ? sendJson(response, 200, toNote(data)) : notFound();
  }

  if (request.method === 'PUT') {
    const body = readBody(request);
    const fields = body && noteInput(body, { partial: true });
    if (!fields) return sendJson(response, 400, { error: 'INVALID_NOTE', message: 'title 또는 body를 비어 있지 않은 글자로 보내 주세요.' });
    const { data, error } = await db.from('notes').update(fields).eq('note_id', noteId)
      .select('note_id, title, content').maybeSingle();
    if (error) return dbError(response, error, 'notes 수정 실패');
    return data ? sendJson(response, 200, toNote(data)) : notFound();
  }

  const { data, error } = await db.from('notes').delete().eq('note_id', noteId).select('note_id');
  if (error) return dbError(response, error, 'notes 삭제 실패');
  return data?.length ? sendJson(response, 200, { id: noteId, deleted: true }) : notFound();
}
