// 11단계: 기기 승인과 요청 서명 확인(서버 쪽)
// - 기기 키는 브라우저가 WebCrypto로 '꺼낼 수 없는(non-extractable)' 키로 만들어 메모리에만 둡니다.
//   서버는 공개키만 받습니다. 개인키·토큰은 브라우저 저장소에도, 서버 로그에도 남기지 않습니다.
// - 승인은 서버가 정합니다: 검증된 로그인 + 최근 15분 안 비밀번호 인증 + 이 기기 키로 만든 서명(키 소유 증명).
//   승인 버튼은 '요청'만 보냅니다. 앱을 설치했다는 표시는 승인 근거가 아닙니다.
// - 승인되면 서버가 (사용자·기기) 묶음에 서명한 승인증(grant)을 줍니다. 서버 비밀키로 HMAC해서 위조할 수 없습니다.
// - 보호 자료 요청은 모두 기기 서명을 붙여야 합니다. 서명 대상: 요청 방법·경로·본문 해시·시각·기기 ID.
//   서명이 없거나, 서명한 뒤 경로나 본문을 바꾸면 거부합니다.
import { createHash, createHmac, createPublicKey, timingSafeEqual, verify } from 'node:crypto';
import { decodeJwt } from 'jose';

export const GRANT_HOURS = 8;
const CLOCK_SKEW_MS = 2 * 60 * 1000;
const FRESH_AUTH_SECONDS = 15 * 60;
const b64url = buf => Buffer.from(buf).toString('base64url');
const sha256hex = text => createHash('sha256').update(text, 'utf8').digest('hex');

function grantKey() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error('server_not_configured');
  return createHash('sha256').update(`aleph-device-grant-v1:${secret}`).digest();
}

// 공개키 JWK(EC P-256)만 받습니다. 개인키 성분(d)이 들어 있으면 거부합니다.
export function parsePublicJwk(value) {
  let jwk = value;
  if (typeof value === 'string') {
    try { jwk = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')); } catch { return null; }
  }
  if (!jwk || typeof jwk !== 'object' || jwk.kty !== 'EC' || jwk.crv !== 'P-256' || 'd' in jwk
      || typeof jwk.x !== 'string' || typeof jwk.y !== 'string') return null;
  try {
    const key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }, format: 'jwk' });
    return { key, jwk: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y } };
  } catch { return null; }
}

// 기기 ID: 공개키 지문(SHA-256)의 앞 16자리 소문자 16진수 — 판정 요청의 deviceId와 같은 모양
export const deviceIdOf = jwk => sha256hex(JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y })).slice(0, 16);

export function verifySignature(key, message, signature) {
  if (typeof signature !== 'string' || signature.length > 200) return false;
  try {
    return verify('sha256', Buffer.from(message, 'utf8'), { key, dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url'));
  } catch { return false; }
}

export const approvalMessage = (deviceId, at) => ['aleph-device-approval-v1', deviceId, String(at)].join('\n');

export function requestMessage({ method, path, bodySha256, at, deviceId }) {
  return ['aleph-device-v1', method, path, bodySha256, String(at), deviceId].join('\n');
}

// 서명할 본문: GET·DELETE는 빈 문자열, 그 밖에는 브라우저가 보낸 JSON 문자열 그대로
export function bodyText(request) {
  const method = String(request.method ?? '').toUpperCase();
  if (method === 'GET' || method === 'DELETE') return '';
  const body = request.body;
  if (body === undefined || body === null) return '';
  return typeof body === 'string' ? body : JSON.stringify(body);
}

export const pathOf = request => String(request.url ?? '').split('?')[0];

export function issueGrant(userId, deviceId, now = Date.now()) {
  const exp = Math.floor(now / 1000) + GRANT_HOURS * 3600;
  const mac = createHmac('sha256', grantKey()).update(`${userId}.${deviceId}.${exp}`).digest();
  return { grant: `v1.${exp}.${b64url(mac)}`, expiresAt: exp };
}

export function grantValid(grant, userId, deviceId, now = Date.now()) {
  if (typeof grant !== 'string') return false;
  const [version, expText, macText] = grant.split('.');
  const exp = Number(expText);
  if (version !== 'v1' || !Number.isSafeInteger(exp) || exp <= Math.floor(now / 1000) || !macText) return false;
  const expected = createHmac('sha256', grantKey()).update(`${userId}.${deviceId}.${exp}`).digest();
  const given = Buffer.from(macText, 'base64url');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// 로그인 토큰이 '최근 비밀번호 인증'에서 나왔는지: amr의 인증 시각(없으면 iat)이 15분 안
export function recentlyAuthenticated(authorization, now = Date.now()) {
  try {
    const token = String(authorization ?? '').replace(/^Bearer /u, '');
    const claims = decodeJwt(token); // 서명 검증은 requireLogin이 이미 마쳤습니다. 여기서는 시각만 읽습니다.
    const amr = Array.isArray(claims.amr) ? claims.amr.find(item => Number.isFinite(item?.timestamp)) : null;
    const authAt = amr ? amr.timestamp : claims.iat;
    return Number.isFinite(authAt) && Math.floor(now / 1000) - authAt <= FRESH_AUTH_SECONDS;
  } catch { return false; }
}

// 보호 자료 요청의 기기 확인. 통과하면 deviceId, 아니면 거부 응답을 보내고 null.
export function checkDevice(request, login, now = Date.now()) {
  const h = request.headers ?? {};
  const keyHeader = h['x-device-key'];
  const grant = h['x-device-grant'];
  const at = Number(h['x-device-time']);
  const signature = h['x-device-signature'];
  if (!keyHeader || !grant || !signature || !Number.isFinite(at)) {
    return { ok: false, status: 401, error: 'DEVICE_SIGNATURE_REQUIRED', reason: 'unsigned_request' };
  }
  const parsed = parsePublicJwk(keyHeader);
  if (!parsed) return { ok: false, status: 401, error: 'DEVICE_SIGNATURE_INVALID', reason: 'bad_device_key' };
  if (Math.abs(now - at) > CLOCK_SKEW_MS) {
    return { ok: false, status: 401, error: 'DEVICE_SIGNATURE_EXPIRED', reason: 'stale_signature' };
  }
  const deviceId = deviceIdOf(parsed.jwk);
  if (!grantValid(grant, login.userId, deviceId, now)) {
    return { ok: false, status: 403, error: 'DEVICE_NOT_APPROVED', reason: 'device_not_approved' };
  }
  const message = requestMessage({ method: String(request.method).toUpperCase(), path: pathOf(request),
    bodySha256: sha256hex(bodyText(request)), at, deviceId });
  if (!verifySignature(parsed.key, message, signature)) {
    return { ok: false, status: 401, error: 'DEVICE_SIGNATURE_INVALID', reason: 'signature_mismatch' };
  }
  return { ok: true, deviceId };
}
