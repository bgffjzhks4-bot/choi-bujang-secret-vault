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

// 격리 환경(Buffer·Node 전용 모듈 없음)에서도 돌도록 순수 JS로 base64url을 만듭니다.
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function utf8Bytes(text) {
  const out = [];
  for (const ch of String(text)) {
    let c = ch.codePointAt(0);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}
function base64url(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += B64[n & 63];
  }
  return out;
}
const b64 = value => base64url(utf8Bytes(JSON.stringify(value)));
let idCount = 0;
// 요청 ID: 쓸 수 있으면 crypto.randomUUID, 없으면 점검용 고정 모양 ID
const newId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID()
  : `00000000-0000-4000-8000-${String(++idCount).padStart(12, '0')}`);
// 판정 요청 계약 모양의 가상 요청(fixture-7.mjs의 Node 모듈 없이 같은 값으로 만듭니다)
const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
function fixtureLike(signals, recentEvents) {
  return { schema: 'aleph.decision.v1', requestId: newId(), classId: 'class_fixture',
    projectId: 'project_fixture', subjectId: 'learner_fixture', deviceId: 'a'.repeat(16),
    service: 'notes', method: 'GET', path: '/notes/demo', route: 'GET /notes/:id',
    queryLength: 0, querySha256: EMPTY_SHA256, at: new Date().toISOString(), policyRevision: 1,
    deviceRegistered: true, stepUp: { verified: false, authAgeSeconds: null }, recentEvents, signals };
}
const localFixtures = () => ({
  normal: fixtureLike({ source: 'judge_fixture', region: 'local', network: 'usual', hour: 14 }, []),
  suspicious: fixtureLike({ source: 'judge_fixture', region: 'foreign', network: 'unusual', hour: 3 },
    [{ kind: 'risk_signal', ageSeconds: 60, count: 20 }]),
});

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
  // 8단계: 다른 구역 직접 API 요청(메뉴 우회). 로그인 없이·위조 토큰으로 보냅니다.
  const noticeWrite = config.step >= 8 ? await probe(new URL('/api/notices/notice-1', app), {
    method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${forged}` },
    body: JSON.stringify({ title: '점검', role: 'instructor' }) }) : null;
  const adminWrite = config.step >= 8 ? await probe(new URL('/api/admin/notices/notice-1', app), {
    method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${forged}` },
    body: JSON.stringify({ title: '점검', role: 'instructor' }) }) : null;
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
  let zoneOwnNote = '미실행';
  let zoneNoteList = '미실행';
  let zoneNoticeWrite = '미실행';
  let zoneInstructor = '미실행';
  if (config.step >= 6) {
    try {
      const { decide } = await import('./decider.mjs');
      const { normal, suspicious } = localFixtures();
      const showDecision = r => `로컬 판정기 ${r?.decision ?? '응답 없음'} (${r?.reasonCode ?? '-'})`;
      registered = showDecision(await decide(normal));
      unregistered = showDecision(await decide({ ...normal, requestId: newId(), deviceRegistered: false }));
      if (config.step >= 7) {
        suspiciousResult = showDecision(await decide(suspicious));
        reverifiedResult = showDecision(await decide({ ...suspicious, requestId: newId(),
          stepUp: { verified: true, authAgeSeconds: 60 } }));
        forgedSourceResult = showDecision(await decide({ ...suspicious, requestId: newId(),
          signals: { ...suspicious.signals, source: 'client_header' } }));
      }
      if (config.step >= 8) {
        const zoned = (method, path, route, service = 'notes') => decide({ ...normal,
          requestId: newId(), service, method, path, route });
        zoneOwnNote = showDecision(await zoned('GET', '/notes/demo', 'GET /notes/:id'));
        zoneNoteList = showDecision(await zoned('GET', '/notes', 'GET /notes'));
        zoneNoticeWrite = showDecision(await zoned('PUT', '/notices/notice-1', 'PUT /notices/:id', 'notices'));
        zoneInstructor = showDecision(await zoned('GET', '/instructor/x', 'GET /instructor/:id', 'instructor'));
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
  if (config.step >= 8) {
    // 제출 묶음은 점검 20개까지라, 8단계부터는 같은 내용을 다시 보는 두 줄을 뺍니다.
    //  - registered_device_request: zone_own_note_read가 같은 '등록 기기 정상 읽기 allow'를 봅니다.
    //  - login_a_note_crud: 비밀번호가 필요해 원래 미실행인 줄입니다(README의 직접 확인으로 대신).
    for (const id of ['registered_device_request', 'login_a_note_crud']) {
      checks.splice(checks.findIndex(item => item.attackId === id), 1);
    }
    checks.push(
      { attackId: 'zone_own_note_read', expected: '판정기: 내 메모 한 건 읽기(GET /notes/:id)는 allow', observed: zoneOwnNote },
      { attackId: 'zone_note_list', expected: '판정기: ID 없는 메모 전체 목록(GET /notes)은 deny', observed: zoneNoteList },
      { attackId: 'zone_notice_write', expected: '판정기: 반 공지 쓰기(PUT /notices/:id)는 누구든 deny', observed: zoneNoticeWrite },
      { attackId: 'zone_instructor', expected: '판정기: 강사 자료는 모두 deny', observed: zoneInstructor },
      { attackId: 'api_notice_write', expected: '공지 읽기 경로에 PUT(본문 role 포함) 시 405 거부',
        observed: describe(noticeWrite) },
      { attackId: 'api_admin_notice_forged', expected: '관리 경로에 위조 토큰+본문 role로 공지 수정 시 401/403 거부',
        observed: describe(adminWrite) },
    );
  }
  if (config.step >= 9) {
    // 9단계: 로컬 탐지기(src/detect.mjs)에 가상 조회 사건을 실제로 넣어 본 결과입니다. 심판 판정이 아닙니다.
    let observed = '미실행';
    try {
      const { detect } = await import('./detect.mjs');
      const start = Date.UTC(2026, 9, 1);
      const reads = n => Array.from({ length: n }, (_, i) => ({
        at: new Date(start + i * 2000).toISOString(), method: 'GET', identity: { sub: 'learner_fixture' } }));
      const burst = detect(reads(121));
      const normal = detect(reads(120));
      observed = `121건 ${burst.action}${burst.reasonCode ? ` (${burst.reasonCode})` : ''} · 120건 ${normal.action}`;
    } catch (error) {
      observed = `실행 실패 (${error?.name ?? 'error'})`;
    }
    checks.push({ attackId: 'detect_burst_read',
      expected: '같은 가명 사용자의 10분 안 GET 121건은 propose_revocation(burst_read), 120건은 observe', observed });
  }
  if (config.step >= 11) {
    // 11단계: 서버의 기기 서명 확인(src/device-auth.mjs)에 실제로 서명한 요청과 조작한 요청을 넣어 본 결과입니다.
    // 시험용 키는 이 점검 안에서만 만들고 버립니다. 실제 서버 비밀키는 쓰지 않습니다(시험용 값으로 잠깐 대체).
    // 서버 확인 코드(device-auth.mjs)는 Node 서버 전용(Buffer·node:crypto)입니다. 격리 환경처럼 그 기능이 없으면
    // 실행하지 않고 '미실행'으로 남깁니다(통과로 세지 않음).
    let observed = '미실행: 이 환경에 Node 서버 기능(Buffer·process·WebCrypto)이 없어 서명 확인 점검을 실행하지 않음';
    const nodeServer = typeof globalThis.Buffer === 'function' && typeof globalThis.process === 'object'
      && !!globalThis.process?.env && !!globalThis.crypto?.subtle;
    if (nodeServer) {
      const env = globalThis.process.env;
      const savedSecret = env.SUPABASE_SECRET_KEY;
      try {
        env.SUPABASE_SECRET_KEY = 'attack-check-local-only';
        const { checkDevice, deviceIdOf, issueGrant } = await import('./device-auth.mjs');
        const subtle = globalThis.crypto.subtle;
        const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
        const pub = await subtle.exportKey('jwk', kp.publicKey);
        const deviceId = deviceIdOf(pub);
        const userId = '00000000-0000-4000-8000-0000000000aa';
        const body = JSON.stringify({ title: '점검', body: '점검' });
        const at = Date.now();
        const digest = new Uint8Array(await subtle.digest('SHA-256', new Uint8Array(utf8Bytes(body))));
        const bodySha = [...digest].map(b => b.toString(16).padStart(2, '0')).join('');
        const message = ['aleph-device-v1', 'PUT', '/api/notes/demo', bodySha, String(at), deviceId].join('\n');
        const signature = base64url([...new Uint8Array(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' },
          kp.privateKey, new Uint8Array(utf8Bytes(message))))]);
        const headers = { 'x-device-key': base64url(utf8Bytes(JSON.stringify(pub))),
          'x-device-grant': issueGrant(userId, deviceId).grant, 'x-device-time': String(at), 'x-device-signature': signature };
        const login = { userId };
        const r = req => { const out = checkDevice(req, login); return out.ok ? '통과' : out.error; };
        observed = [
          `정상 ${r({ method: 'PUT', url: '/api/notes/demo', body: JSON.parse(body), headers })}`,
          `서명 없음 ${r({ method: 'PUT', url: '/api/notes/demo', body: JSON.parse(body), headers: {} })}`,
          `경로 변경 ${r({ method: 'PUT', url: '/api/notes/other', body: JSON.parse(body), headers })}`,
          `본문 변경 ${r({ method: 'PUT', url: '/api/notes/demo', body: { title: '점검', body: '변조' }, headers })}`,
        ].join(' · ');
      } catch (error) {
        observed = `미실행: 서명 확인 점검 중 오류 (${error?.name ?? 'error'})`;
      } finally {
        if (savedSecret === undefined) delete env.SUPABASE_SECRET_KEY; else env.SUPABASE_SECRET_KEY = savedSecret;
      }
    }
    // 제출 묶음은 점검 20개까지라, reverified_access_allow 자리를 이 점검으로 바꿉니다(7단계 재확인은 decider:test가 계속 시험).
    checks.splice(checks.findIndex(item => item.attackId === 'reverified_access_allow'), 1);
    checks.push({ attackId: 'device_signature_tamper',
      expected: '승인 기기 서명 요청만 통과, 서명 없음·서명 뒤 경로 변경·본문 변경은 거부', observed });
  }
  return checks;
}
