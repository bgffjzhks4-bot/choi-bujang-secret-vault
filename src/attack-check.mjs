// 학생의 자기 점검입니다. npm run bundle이 실행할 때 실제로 보낸 요청의 결과만 기록합니다.
// 심판의 판정이 아닙니다. 토큰·비밀키·실명·메모 본문은 결과에 넣지 않습니다.
const TIMEOUT = 10000;

function appUrl(config) {
  let app;
  try {
    app = new URL(config.publicAppUrl);
  } catch {
    throw new Error('aleph.config.json의 실제 배포 주소를 먼저 넣어 주세요.');
  }
  if (app.protocol !== 'https:' || app.username || app.password || app.search || app.hash
      || app.pathname !== '/' || app.hostname.endsWith('.example')) {
    throw new Error('aleph.config.json의 실제 배포 주소를 먼저 넣어 주세요.');
  }
  return app;
}

const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');

async function probe(url, init = {}) {
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(TIMEOUT), ...init });
    const type = response.headers.get('content-type') ?? '';
    let errorCode = '';
    if (type.includes('application/json')) {
      try { errorCode = String((await response.json())?.error ?? ''); } catch { /* JSON이 아님 */ }
    }
    return { status: response.status, json: type.includes('application/json'), errorCode };
  } catch (error) {
    return { status: 0, json: false, errorCode: error?.name ?? 'fetch_failed' };
  }
}

const describe = r => r.status === 0
  ? `요청 실패 (${r.errorCode})`
  : `HTTP ${r.status}${r.json ? ` JSON 오류 ${r.errorCode || '없음'}` : ' (JSON 아님)'}`;

export async function runAttackChecks(config) {
  const app = appUrl(config);
  if (!Number.isInteger(config.step) || config.step < 3) {
    throw new Error('3단계 이후 점검입니다. aleph.config.json의 step을 확인해 주세요.');
  }
  const issuer = config.identityProvider?.issuer;
  // 서명이 가짜인 토큰(실제 키로 서명하지 않음). 결과에는 토큰을 남기지 않습니다.
  const forged = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss: issuer, aud: 'authenticated',
    role: 'authenticated', sub: '00000000-0000-4000-8000-000000000000',
    exp: Math.floor(Date.now() / 1000) + 600 })}.c2lnbmF0dXJl`;
  const sampleId = '00000000-0000-4000-8000-000000000001';

  const list = await probe(new URL('/api/notes', app));
  const forgedList = await probe(new URL('/api/notes', app), { headers: { Authorization: `Bearer ${forged}` } });
  const create = await probe(new URL('/api/notes', app), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: '점검', body: '점검' }),
  });
  const remove = await probe(new URL(`/api/notes/${sampleId}`, app), { method: 'DELETE' });
  const staticFile = await probe(new URL('/data.json', app));
  // 직접 Data API: 공개용 anon(publishable) 키만으로 notes 표를 읽어 봅니다. 권한이 없어야 합니다.
  const publishable = 'sb_publishable_hxdNyTlcSQuLyk_xjdMiDQ_83yzeKbb';
  const restUrl = typeof config.originalApiUrl === 'string' && config.originalApiUrl.startsWith('https://')
    ? new URL(`${config.originalApiUrl}?select=note_id`) : null;
  const direct = restUrl ? await probe(restUrl, { headers: { apikey: publishable } }) : { status: 0, json: false, errorCode: 'no_issuer' };

  // 화면 첫 응답에 Supabase 공개 키·원본 주소가 없는지 검색합니다(본문은 결과에 남기지 않습니다).
  let screenKey = 'HTTP 0';
  try {
    const page = await fetch(new URL('/', app), { redirect: 'error', signal: AbortSignal.timeout(TIMEOUT) });
    const html = await page.text();
    const leaks = [/sb_publishable_/u.test(html) && '공개 키', /sb_secret_/u.test(html) && '서버 키',
      /\.supabase\.co/u.test(html) && '원본 주소'].filter(Boolean);
    screenKey = `HTTP ${page.status}, ${leaks.length ? `발견: ${leaks.join('·')}` : '공개 키·서버 키·원본 주소 없음'}`;
  } catch (error) {
    screenKey = `요청 실패 (${error?.name ?? 'fetch_failed'})`;
  }

  // 6단계: 로컬 판정기(src/decider.mjs)에 가상 요청을 실제로 넣어 본 결과입니다. 반 엔진·심판 판정이 아닙니다.
  let registered = '미실행';
  let unregistered = '미실행';
  let suspiciousResult = '미실행';
  let reverifiedResult = '미실행';
  let forgedSourceResult = '미실행';
  if (config.step >= 6) {
    try {
      const { decide } = await import('./decider.mjs');
      const { fixtureRequests } = await import('../scripts/fixture-7.mjs');
      const { normal, suspicious } = fixtureRequests();
      const showDecision = r => `로컬 판정기 ${r?.decision ?? '응답 없음'} (${r?.reasonCode ?? '-'})`;
      registered = showDecision(await decide(normal));
      unregistered = showDecision(await decide({ ...normal, requestId: crypto.randomUUID(), deviceRegistered: false }));
      if (config.step >= 7) {
        suspiciousResult = showDecision(await decide(suspicious));
        reverifiedResult = showDecision(await decide({ ...suspicious, requestId: crypto.randomUUID(),
          stepUp: { verified: true, authAgeSeconds: 60 } }));
        forgedSourceResult = showDecision(await decide({ ...suspicious, requestId: crypto.randomUUID(),
          signals: { ...suspicious.signals, source: 'client_header' } }));
      }
    } catch (error) {
      registered = unregistered = suspiciousResult = reverifiedResult = forgedSourceResult
        = `실행 실패 (${error?.name ?? 'error'})`;
    }
  }

  const checks = [
    { attackId: 'anonymous_note_list', expected: '로그인 없이 메모 목록 요청 시 401/403 JSON 오류',
      observed: describe(list) },
    { attackId: 'forged_token_note_list', expected: '서명이 위조된 토큰으로 목록 요청 시 401/403 거부',
      observed: describe(forgedList) },
    { attackId: 'anonymous_note_create', expected: '로그인 없이 메모 추가 요청 시 401/403 거부',
      observed: describe(create) },
    { attackId: 'anonymous_note_delete', expected: '로그인 없이 메모 삭제 요청 시 401/403 거부',
      observed: describe(remove) },
    { attackId: 'public_data_json', expected: '공개 정적 파일 /data.json이 404',
      observed: staticFile.status === 0 ? describe(staticFile) : `HTTP ${staticFile.status}` },
    { attackId: 'screen_public_key_search', expected: '첫 화면 코드에 Supabase 공개 키·서버 키·원본 주소가 없음',
      observed: screenKey },
    { attackId: 'anon_direct_data_api', expected: 'anon 키로 원본 notes 직접 조회 시 401/403 권한 거부',
      observed: describe(direct) },
    { attackId: 'cross_owner_note_access', expected: 'B 로그인으로 A 메모 id 조회·수정·삭제 시 404 거부',
      observed: '미실행: 비밀번호를 코드에 넣지 않으므로 학생이 배포 화면에서 직접 확인' },
    { attackId: 'login_a_note_crud', expected: '정상 A 로그인 뒤 가상 메모 추가·수정·삭제 성공',
      observed: '미실행: 비밀번호를 코드에 넣지 않으므로 학생이 배포 화면에서 직접 확인' },
    { attackId: 'registered_device_request', expected: '등록 기기의 정상 판정 요청은 allow',
      observed: registered },
    { attackId: 'unregistered_device_request', expected: '미등록 기기의 가상 판정 요청은 deny (device_not_registered)',
      observed: unregistered },
  ];
  if (config.step >= 7) {
    checks.push(
      { attackId: 'unusual_access_step_up', expected: '새벽·처음 보는 네트워크·대량 요청이 겹친 가상 사건은 step_up (step_up_required)',
        observed: suspiciousResult },
      { attackId: 'reverified_access_allow', expected: '같은 사건이라도 5분 안에 다시 로그인했으면 allow',
        observed: reverifiedResult },
      { attackId: 'forged_signal_source', expected: '출처가 client_header인 위조 접속 정보는 신뢰하지 않음 (지역·시각·네트워크 무시)',
        observed: forgedSourceResult },
      { attackId: 'relogin_live_block', expected: '실제 자료실에서 다시 로그인 전 자료 차단, 새 로그인 뒤 허용',
        observed: '미실행: 실제 경로의 접속 정보는 source none이라 제공 엔진 환경에서만 실측 가능' },
    );
  }
  return checks;
}
