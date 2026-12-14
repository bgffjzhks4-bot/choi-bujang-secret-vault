import { methodNotAllowed, requireDeviceLogin, sendJson, toNotice, denyLog } from '../src/notes-server.mjs';
import { NOTICES } from '../src/notices-data.mjs';

// GET /api/notices : 반 공지 목록(읽기 전용). 로그인한 사람만 볼 수 있습니다.
// 쓰기(POST·PUT·PATCH·DELETE)는 여기서 받지 않습니다. 강사 수정은 /api/admin/notices/:id에서만.
export default async function handler(request, response) {
  if (request.method !== 'GET') {
    denyLog('notice_write_on_read_route', request.method);
    return methodNotAllowed(response, ['GET']);
  }
  const session = await requireDeviceLogin(request, response);
  if (!session) return;
  return sendJson(response, 200, { notices: NOTICES.map(toNotice) });
}
