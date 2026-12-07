import { randomUUID } from 'node:crypto';
import { UUID, dbError, methodNotAllowed, noteInput, readBody, requireLogin, sendJson, toNote }
  from '../src/notes-server.mjs';

// GET /api/notes  : 로그인 사용자(owner_id)의 메모 목록
// POST /api/notes : {id?,title,body} 추가, owner_id는 서버가 검사한 사용자 ID
export default async function handler(request, response) {
  if (!['GET', 'POST'].includes(request.method)) return methodNotAllowed(response, ['GET', 'POST']);
  const session = await requireLogin(request, response);
  if (!session) return;
  const { login, db } = session;

  if (request.method === 'GET') {
    const { data, error } = await db.from('notes').select('note_id, title, content')
      .eq('owner_id', login.userId).order('created_at', { ascending: true });
    if (error) return dbError(response, error, 'notes 목록 실패');
    return sendJson(response, 200, { notes: (data ?? []).map(toNote) });
  }

  const body = readBody(request);
  const fields = body && noteInput(body);
  if (!fields) return sendJson(response, 400, { error: 'INVALID_NOTE', message: 'title과 body는 비어 있지 않은 글자여야 합니다.' });
  if (body.id !== undefined && (typeof body.id !== 'string' || !UUID.test(body.id))) {
    return sendJson(response, 400, { error: 'INVALID_ID', message: 'id는 UUID여야 합니다.' });
  }
  const id = (body.id ?? randomUUID()).toLowerCase();
  const { error } = await db.from('notes').insert({ note_id: id, owner_id: login.userId, ...fields });
  if (error?.code === '23505') return sendJson(response, 409, { error: 'ID_ALREADY_EXISTS' });
  if (error) return dbError(response, error, 'notes 추가 실패');
  return sendJson(response, 201, { id });
}
