import { denyLog, isInstructor, methodNotAllowed, requireDeviceLogin, sendJson } from '../../../src/notes-server.mjs';
import { NOTICES } from '../../../src/notices-data.mjs';

// PUT /api/admin/notices/:id : 강사의 공지 수정은 판정기가 아니라 이 서버 관리 경로에서 처리합니다.
// 강사 여부는 요청 본문·화면 메뉴의 role이 아니라 서버 설정(INSTRUCTOR_USER_IDS)으로만 확인합니다.
// 학생 계정·심판 시험 계정은 403으로 거부합니다.
// 지금 반 공지는 코드에 고정된 가상 자료라 저장소가 없으므로, 강사라도 501로 '저장 안 됨'을 알립니다.
export default async function handler(request, response) {
  if (request.method !== 'PUT') return methodNotAllowed(response, ['PUT']);
  const session = await requireDeviceLogin(request, response);
  if (!session) return;
  if (!isInstructor(session.login)) {
    denyLog('not_instructor', 'admin notices PUT');
    return sendJson(response, 403, { error: 'FORBIDDEN', message: '강사만 공지를 수정할 수 있습니다.' });
  }
  const id = String(request.query?.id ?? '');
  if (!NOTICES.some(item => item.id === id)) return sendJson(response, 404, { error: 'NOT_FOUND' });
  return sendJson(response, 501, { error: 'NOTICE_STORE_NOT_CONFIGURED',
    message: '반 공지는 읽기 전용 가상 자료라 아직 수정 내용을 저장하지 않습니다.' });
}
