import { createClient } from '@supabase/supabase-js';
import { readBody, sendJson } from './notes-server.mjs';

// 5단계 가점: 로그인도 서버 함수에서 Supabase Auth 공식 SDK로 처리합니다.
// 화면 코드에는 Supabase 주소·공개 키가 없습니다. 비밀번호와 토큰은 로그에 남기지 않습니다.
export function authClient(response) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    sendJson(response, 500, { error: 'SERVER_NOT_CONFIGURED' });
    return null;
  }
  // 요청마다 새 클라이언트를 만들어 사용자 세션이 서버 메모리에 섞이지 않게 합니다.
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export function postOnly(request, response) {
  if (request.method === 'POST') return true;
  response.setHeader('Allow', 'POST');
  sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
  return false;
}

export function sessionBody(session) {
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
    user: { email: session.user?.email ?? '' },
  };
}

export function loginReason(error) {
  const code = String(error?.code ?? '');
  const message = String(error?.message ?? '');
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) return '이메일 또는 비밀번호가 맞지 않습니다.';
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(message)) return '이메일 인증이 아직 끝나지 않은 계정입니다.';
  if (/rate limit|too many/i.test(message) || error?.status === 429) return '시도가 너무 많습니다. 잠시 뒤 다시 해 주세요.';
  return '로그인하지 못했습니다. 잠시 뒤 다시 해 주세요.';
}

export { readBody, sendJson };
