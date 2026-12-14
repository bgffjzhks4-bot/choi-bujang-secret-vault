import { createClient } from '@supabase/supabase-js';
import config from '../aleph.config.json' with { type: 'json' };
import { createLoginVerifier } from './verify-login.mjs';
import { noteResourceId, noticeResourceId } from './resources.mjs';
import { checkDevice } from './device-auth.mjs';

// 3단계 자료 API 공통 부분: 로그인 토큰 검사와 서버 전용 DB 연결.
// 사용자 ID는 서버가 검사한 토큰에서만 꺼냅니다. 브라우저가 보낸 userId·role은 쓰지 않습니다.
// 아직 소유자 검사는 하지 않습니다(4단계에서 추가).
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const TITLE_MAX = 200;
const BODY_MAX = 5000;

let verifier;
let db;

export function sendJson(response, status, body) {
  response.setHeader('Cache-Control', 'no-store');
  return response.status(status).json(body);
}

function setup(response) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    sendJson(response, 500, { error: 'SERVER_NOT_CONFIGURED' });
    return null;
  }
  try {
    verifier ??= createLoginVerifier({ config, supabaseSecretKey: key });
  } catch (error) {
    console.error('로그인 검사 설정 오류', error?.message ?? 'unknown');
    sendJson(response, 500, { error: 'LOGIN_CHECK_FAILED' });
    return null;
  }
  db ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return { verify: verifier, db };
}

// 로그인한 요청이면 { login, db }를, 아니면 401/500 응답을 보내고 null을 돌려줍니다.
export async function requireLogin(request, response) {
  const ready = setup(response);
  if (!ready) return null;
  let login = null;
  try {
    login = await ready.verify(request.headers.authorization);
  } catch {
    login = null;
  }
  if (!login?.userId) {
    denyLog('unauthenticated', requestTag(request));
    response.setHeader('WWW-Authenticate', 'Bearer');
    sendJson(response, 401, { error: 'UNAUTHORIZED', message: '로그인이 필요합니다.' });
    return null;
  }
  return { login, db: ready.db };
}

// 11단계: 보호 자료는 로그인 + 승인된 기기의 요청 서명이 모두 맞아야 엽니다.
export async function requireDeviceLogin(request, response) {
  const session = await requireLogin(request, response);
  if (!session) return null;
  let result;
  try { result = checkDevice(request, session.login); } catch {
    sendJson(response, 500, { error: 'SERVER_NOT_CONFIGURED' });
    return null;
  }
  if (!result.ok) {
    denyLog(result.reason, requestTag(request));
    sendJson(response, result.status, { error: result.error, message: '승인된 기기의 서명이 필요합니다.' });
    return null;
  }
  return { ...session, deviceId: result.deviceId };
}

export function methodNotAllowed(response, allowed) {
  response.setHeader('Allow', allowed.join(', '));
  return sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
}

export function readBody(request) {
  let body = request.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return null; }
  }
  return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
}

function text(value, max) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= max ? trimmed : null;
}

// partial=true면 title·body 중 보낸 것만 검사합니다(PUT).
export function noteInput(body, { partial = false } = {}) {
  const out = {};
  for (const [field, column, max] of [['title', 'title', TITLE_MAX], ['body', 'content', BODY_MAX]]) {
    if (partial && body[field] === undefined) continue;
    const value = text(body[field], max);
    if (value === null) return null;
    out[column] = value;
  }
  return Object.keys(out).length ? out : null;
}

export const toNote = row => ({ id: row.note_id, resourceId: noteResourceId(row.note_id),
  title: row.title, body: row.content });
export const toNotice = notice => ({ id: notice.id, resourceId: noticeResourceId(notice.id),
  title: notice.title, body: notice.body });

// 8단계 제작 3: 거부 사유를 짧게 남깁니다. 토큰·메모 본문·사용자 번호 원문은 남기지 않습니다.
// 12단계: 화면의 실측 표와 서버 기록을 맞춰 보기 위한 요청 ID 앞 8자리(가린 값). UUID 모양이 아니면 남기지 않습니다.
export function requestTag(request) {
  const id = String(request?.headers?.['x-request-id'] ?? '');
  return UUID.test(id) ? `요청 ${id.slice(0, 8)}` : '';
}

export function denyLog(reason, detail = '') {
  console.warn(`거부: ${reason}${detail ? ` (${detail})` : ''}`);
}

// 강사 권한은 요청 본문·화면 메뉴의 role이 아니라 서버에 저장된 설정(INSTRUCTOR_USER_IDS)으로만 확인합니다.
// Vercel 환경 변수에 강사 사용자 번호를 쉼표로 적습니다. 비어 있으면 아무도 강사가 아닙니다(기본 거부).
export function isInstructor(login) {
  if (!login || login.kind !== 'student' || !UUID.test(login.userId ?? '')) return false;
  const ids = String(process.env.INSTRUCTOR_USER_IDS ?? '').split(',')
    .map(v => v.trim().toLowerCase()).filter(v => UUID.test(v));
  return ids.includes(login.userId.toLowerCase());
}

export function dbError(response, error, label) {
  console.error(label, error?.code ?? 'unknown');
  return sendJson(response, 500, { error: 'NOTES_DB_FAILED' });
}
