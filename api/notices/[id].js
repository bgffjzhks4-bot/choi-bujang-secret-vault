import { methodNotAllowed, requireDeviceLogin, sendJson, toNotice, denyLog } from '../../src/notes-server.mjs';
import { NOTICES } from '../../src/notices-data.mjs';

// GET /api/notices/:id : 반 공지 한 건(읽기 전용). 쓰기 요청은 누구든 405로 거부합니다.
export default async function handler(request, response) {
  if (request.method !== 'GET') {
    denyLog('notice_write_on_read_route', request.method);
    return methodNotAllowed(response, ['GET']);
  }
  const session = await requireDeviceLogin(request, response);
  if (!session) return;
  const id = String(request.query?.id ?? '');
  const notice = NOTICES.find(item => item.id === id);
  if (!notice) {
    denyLog('notice_not_found');
    return sendJson(response, 404, { error: 'NOT_FOUND' });
  }
  return sendJson(response, 200, toNotice(notice));
}
