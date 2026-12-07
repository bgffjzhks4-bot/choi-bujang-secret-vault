import { createClient } from '@supabase/supabase-js';
import config from '../aleph.config.json' with { type: 'json' };
import { createLoginVerifier } from '../src/verify-login.mjs';

// 3단계: 요청의 Authorization 토큰을 틀의 src/verify-login.mjs로 검사합니다.
// 브라우저가 보낸 userId·role 같은 값은 읽지도 믿지도 않습니다.
let verifier;
function loginVerifier(secretKey) {
  verifier ??= createLoginVerifier({ config, supabaseSecretKey: secretKey });
  return verifier;
}

function deny(response) {
  response.setHeader('WWW-Authenticate', 'Bearer');
  return response.status(401).json({ error: 'UNAUTHORIZED', message: '로그인이 필요합니다.' });
}

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return response.status(500).json({ error: 'SERVER_NOT_CONFIGURED' });

  let login;
  try {
    login = await loginVerifier(key)(request.headers.authorization);
  } catch (error) {
    console.error('로그인 검사 설정 오류', error?.message ?? 'unknown');
    return response.status(500).json({ error: 'LOGIN_CHECK_FAILED' });
  }
  if (!login) return deny(response);

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.from('notes').select('title, content').order('id', { ascending: true });
  if (error) {
    console.error('notes 조회 실패', error.code ?? 'unknown');
    return response.status(500).json({ error: 'NOTES_READ_FAILED' });
  }
  return response.status(200).json({ notes: data ?? [] });
}
