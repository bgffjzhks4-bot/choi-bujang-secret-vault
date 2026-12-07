import { authClient, loginReason, postOnly, readBody, sendJson, sessionBody } from '../../src/auth-server.mjs';

// POST /api/auth/login  {email, password} → {access_token, refresh_token, expires_at, user:{email}}
export default async function handler(request, response) {
  if (!postOnly(request, response)) return;
  const body = readBody(request);
  const email = typeof body?.email === 'string' ? body.email.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!email || !password || email.length > 320 || password.length > 1024) {
    return sendJson(response, 400, { error: 'INVALID_LOGIN', message: '이메일과 비밀번호를 입력해 주세요.' });
  }
  const supabase = authClient(response);
  if (!supabase) return;
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data?.session) {
    return sendJson(response, error?.status === 429 ? 429 : 401,
      { error: 'LOGIN_FAILED', message: loginReason(error) });
  }
  return sendJson(response, 200, sessionBody(data.session));
}
