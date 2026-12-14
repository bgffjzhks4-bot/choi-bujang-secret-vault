// 12단계 제작 1·2: 탈환 작전실 보고서 만들기
//   node scripts/ops-report.mjs     → public/ops-report.json
// - 판정기 규칙·탐지·회수·복구 버전 요약은 '검사한 커밋'의 코드로 로컬 시험을 실제로 돌려 만듭니다(실 API 아님).
// - 실제 API 결과는 작전실 화면의 「실측 실행」이 배포 주소에 보낸 요청 결과(ops/live-results.json)만 씁니다.
// - 실행하지 않은 시험은 '미실행'으로 두고 통과로 세지 않습니다. 가상 메모 본문·토큰은 넣지 않습니다.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
const load = rel => import(pathToFileURL(join(root, rel)).href);
const json = rel => JSON.parse(readFileSync(join(root, rel), 'utf8'));

const inspectedCommit = git('rev-parse', 'HEAD');
const config = json('aleph.config.json');
const { decide, RULE_IDS } = await load('src/decider.mjs');
const { fixtureRequests } = await load('scripts/fixture-7.mjs');
const { detect } = await load('src/detect.mjs');

// 판정기: 대표 가상 요청을 실제로 넣어 본 결과
const { normal, suspicious } = fixtureRequests();
const route = (service, method, path, r) => ({ ...normal, requestId: randomUUID(), service, method, path, route: r });
const deciderCases = [
  ['6단계', '등록 기기 내 메모 한 건 읽기', 'allow', normal],
  ['6단계', '미등록 기기 요청', 'deny', { ...normal, requestId: randomUUID(), deviceRegistered: false }],
  ['7단계', '새벽·처음 네트워크·대량 요청 복합 사건', 'step_up', suspicious],
  ['7단계', '같은 사건, 5분 안 재로그인', 'allow', { ...suspicious, requestId: randomUUID(), stepUp: { verified: true, authAgeSeconds: 60 } }],
  ['8단계', '메모 전체 목록(GET /notes)', 'deny', route('notes', 'GET', '/notes', 'GET /notes')],
  ['8단계', '반 공지 쓰기', 'deny', route('notices', 'PUT', '/notices/notice-1', 'PUT /notices/:id')],
  ['8단계', '강사 자료', 'deny', route('instructor', 'GET', '/instructor/x', 'GET /instructor/:id')],
  ['10단계', '메모 한 건 복원 경로', 'allow', route('notes', 'POST', '/restore/notes/x', 'POST /restore/notes/:id')],
];
const decider = [];
for (const [step, name, expected, request] of deciderCases) {
  const out = await decide(request);
  decider.push({ step, name, expected, actual: `${out.decision} (${out.reasonCode})`, match: out.decision === expected,
    ruleIdsKnown: out.ruleIds.every(id => RULE_IDS.includes(id)) });
}

// 탐지: docs/DETECT_EVENTS.md 모양의 가상 사건을 실제로 넣어 본 결과
const start = Date.UTC(2026, 9, 1);
const reads = (n, sub = 'learner_fixture', gap = 2) => Array.from({ length: n }, (_, i) => ({
  at: new Date(start + i * gap * 1000).toISOString(), method: 'GET', identity: { sub } }));
const detectCases = [
  ['정상 조회 30건', 'observe', reads(30)],
  ['10분 안 120건', 'observe', reads(120)],
  ['10분 안 121건', 'propose_revocation', reads(121)],
  ['두 사용자 각 100건', 'observe', [...reads(100), ...reads(100, 'other_fixture')]],
  ['10분 밖으로 흩어진 200건', 'observe', reads(200, 'learner_fixture', 7)],
];
const detection = detectCases.map(([name, expected, events]) => {
  const out = detect(events);
  return { name, expected, actual: out.action + (out.reasonCode ? ` (${out.reasonCode})` : ''), match: out.action === expected };
});

// 복구 버전: 검증한 정책 사본과 메모 사본
const manifest = json('backup/policy/verified/manifest.json');
const live = existsSync(join(root, 'ops', 'live-results.json')) ? json('ops/live-results.json') : null;

const report = {
  schema: 'aleph.ops-report.v1',
  inspectedCommit,
  generatedAt: new Date().toISOString(),
  step: config.step,
  source: '판정기·탐지기·접속 앱·자료실 API는 학생 작업, 신원·기기·경로 확인 릴레이와 판정 요청은 제공 ALEPH SDP 엔진',
  decider: { ruleIds: [...RULE_IDS], localChecks: decider, kind: '로컬 시험(실 API 아님)' },
  detection: { rule: 'burst_read: 같은 가명 사용자 GET이 10분 안 120건 초과', localChecks: detection, kind: '로컬 시험(실 API 아님)' },
  revocation: { status: '미실행', detail: '탐지기는 회수 제안(propose_revocation)만 돌려줍니다. 실제 회수 집행은 제공 엔진 몫이며 이 저장소에서 실행·확인하지 않았습니다.' },
  recovery: {
    policyVersion: manifest.version, policyManifestSha256: manifest.manifestSha256.slice(0, 16),
    policyFiles: Object.keys(manifest.files),
    noteBackup: { noteId: 'c2ccd93a-4033-4521-a06b-1416091d22a4', contentSha256: '373cb314…c3edcb',
      verified: '2026-12-15 SQL [D] 사본 다시 읽기 same = true', liveRestoreByB: '미실행' },
  },
  live: live ?? { status: '미실행', rows: [] },
};
writeFileSync(join(root, 'public', 'ops-report.json'), `${JSON.stringify(report, null, 2)}\n`);
const liveRows = report.live.rows ?? [];
console.log(`작전실 보고서: 커밋 ${inspectedCommit.slice(0, 12)} · 판정기 ${decider.filter(c => c.match).length}/${decider.length} · 탐지 ${detection.filter(c => c.match).length}/${detection.length} · 실측 ${liveRows.length}건(일치 ${liveRows.filter(r => r.match).length})`);
