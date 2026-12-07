import { authClient, postOnly, readBody, sendJson, sessionBody } from '../../src/auth-server.mjs';

// POST /api/auth/refresh  {refresh_token} → 새 세션
export default async function handler(request, response) {
  if (!postOnly(request, response)) return;
  const token = readBody(request)?.refresh_token;
  if (typeof token !== 'string' || !token || token.length > 2048) {
    return sendJson(response, 401, { error: 'UNAUTHORIZED', message: '다시 로그인해 주세요.' });
  }
  const supabase = authClient(response);
  if (!supabase) return;
  const { data, error } = await supabase.auth.refreshSession({ refresh_token: token });
  if (error || !data?.session) {
    return sendJson(response, 401, { error: 'UNAUTHORIZED', message: '다시 로그인해 주세요.' });
  }
  return sendJson(response, 200, sessionBody(data.session));
}
