// 2단계: 학습용 Supabase DB의 가상 메모를 서버에서만 읽어 화면에 돌려줍니다.
// 서버 전용 키(SUPABASE_SECRET_KEY)는 Vercel 환경변수에서만 읽고, 응답·로그에 넣지 않습니다.
// 주의: 3단계 로그인 전까지 이 함수는 누구나 부를 수 있는 공개 주소입니다. 가상 메모만 둡니다.
import { createClient } from '@supabase/supabase-js';

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    return response.status(500).json({ error: 'SERVER_NOT_CONFIGURED' });
  }
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase
    .from('notes')
    .select('title, content')
    .order('id', { ascending: true });
  if (error) {
    console.error('notes 조회 실패', error.code ?? 'unknown');
    return response.status(500).json({ error: 'NOTES_READ_FAILED' });
  }
  return response.status(200).json({ notes: data ?? [] });
}
