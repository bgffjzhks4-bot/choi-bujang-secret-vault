import { createClient } from '@supabase/supabase-js';
import config from '../aleph.config.json' with { type: 'json' };
import { createLoginVerifier } from './verify-login.mjs';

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
    response.setHeader('WWW-Authenticate', 'Bearer');
    sendJson(response, 401, { error: 'UNAUTHORIZED', message: '로그인이 필요합니다.' });
    return null;
  }
  return { login, db: ready.db };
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

export const toNote = row => ({ id: row.note_id, title: row.title, body: row.content });

export function dbError(response, error, label) {
  console.error(label, error?.code ?? 'unknown');
  return sendJson(response, 500, { error: 'NOTES_DB_FAILED' });
}
