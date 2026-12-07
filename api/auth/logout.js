import { authClient, postOnly, sendJson } from '../../src/auth-server.mjs';

const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/u;

// POST /api/auth/logout  (Authorization: Bearer <access token>) → 이 세션의 refresh token 폐기
export default async function handler(request, response) {
  if (!postOnly(request, response)) return;
  const match = BEARER.exec(request.headers.authorization ?? '');
  if (!match) return sendJson(response, 200, { ok: true });
  const supabase = authClient(response);
  if (!supabase) return;
  const { error } = await supabase.auth.admin.signOut(match[1], 'local');
  if (error) console.error('로그아웃 처리 실패', error.code ?? error.status ?? 'unknown');
  return sendJson(response, 200, { ok: true });
}
