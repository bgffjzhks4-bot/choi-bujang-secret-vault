import { approvalMessage, deviceIdOf, issueGrant, parsePublicJwk, recentlyAuthenticated, verifySignature }
  from '../src/device-auth.mjs';
import { denyLog, methodNotAllowed, readBody, requireLogin, sendJson } from '../src/notes-server.mjs';

// POST /api/devices  {publicKey, at, signature}
// 11단계 기기 승인 요청. 승인 여부는 서버가 정합니다(버튼을 누른 것만으로는 승인되지 않음).
//  1) 검증된 로그인  2) 최근 15분 안 비밀번호 인증  3) 이 기기 키로 만든 승인 메시지 서명(키 소유 증명)
//  모두 맞을 때만 (사용자·기기) 승인증을 돌려줍니다. 공개키만 받고, 개인키는 받지도 저장하지도 않습니다.
export default async function handler(request, response) {
  if (request.method !== 'POST') return methodNotAllowed(response, ['POST']);
  const session = await requireLogin(request, response);
  if (!session) return;
  const body = readBody(request);
  const parsed = parsePublicJwk(body?.publicKey);
  const at = Number(body?.at);
  if (!parsed || !Number.isFinite(at)) {
    denyLog('device_request_invalid');
    return sendJson(response, 400, { error: 'INVALID_DEVICE_REQUEST', approved: false });
  }
  const deviceId = deviceIdOf(parsed.jwk);
  if (Math.abs(Date.now() - at) > 2 * 60 * 1000
      || !verifySignature(parsed.key, approvalMessage(deviceId, at), body?.signature)) {
    denyLog('device_proof_failed');
    return sendJson(response, 401, { error: 'DEVICE_PROOF_FAILED', approved: false, deviceId });
  }
  if (!recentlyAuthenticated(request.headers.authorization)) {
    denyLog('device_needs_fresh_login');
    return sendJson(response, 403, { error: 'FRESH_LOGIN_REQUIRED', approved: false, deviceId,
      message: '기기 승인은 15분 안에 비밀번호로 다시 로그인한 뒤에만 됩니다.' });
  }
  const { grant, expiresAt } = issueGrant(session.login.userId, deviceId);
  return sendJson(response, 200, { approved: true, deviceId, grant, expiresAt });
}
