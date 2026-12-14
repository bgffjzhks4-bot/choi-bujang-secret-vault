// 10단계 제작 1·2: 안전 정책 사본·해시·차이 보기·복원 절차
// 안전 정책 = 1~9단계 접근 규칙: src/decider.mjs, aleph.config.json의 allowedRoutes, DB 접근 정책(SQL)
//
//   node scripts/policy-backup.mjs snapshot          지금 운영 정책의 검증 사본(verified)과 해시 기록을 만듭니다.
//   node scripts/policy-backup.mjs simulate          시험 사본(test)을 만들고 규칙 한 줄을 일부러 바꿔 침공을 흉내 냅니다.
//   node scripts/policy-backup.mjs diff              검증 사본과 시험 사본의 차이만 보여 줍니다.
//   node scripts/policy-backup.mjs restore           (미리보기) 복원할 버전과 바뀔 항목만 보여 주고 멈춥니다.
//   node scripts/policy-backup.mjs restore --yes     시험 사본에서 바뀐 정책 파일만 검증 사본으로 되돌리고 재확인합니다.
//
// 실제 운영 정책 파일(src/decider.mjs 등)은 읽기만 하고 절대 쓰지 않습니다.
// 사본이 없거나 해시가 맞지 않으면 아무것도 바꾸지 않고 중단합니다.
import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const BASE = join(root, 'backup', 'policy');
const VERIFIED = join(BASE, 'verified');
const TEST = join(BASE, 'test');
const MANIFEST = join(VERIFIED, 'manifest.json');
const AUDIT = join(BASE, 'audit.log');

// 안전 정책 목록: [사본 안 이름, 운영 원본에서 읽는 방법]
const POLICY_FILES = [
  ['decider.mjs', () => readFileSync(join(root, 'src', 'decider.mjs'), 'utf8')],
  ['allowedRoutes.json', () => `${JSON.stringify(JSON.parse(readFileSync(join(root, 'aleph.config.json'), 'utf8')).allowedRoutes, null, 2)}\n`],
  ['db/step4-rls.sql', () => readFileSync(join(root, 'supabase', 'step4-rls.sql'), 'utf8')],
  ['db/step5-revoke.sql', () => readFileSync(join(root, 'supabase', 'step5-revoke.sql'), 'utf8')],
  ['db/step10-backup.sql', () => readFileSync(join(root, 'supabase', 'step10-backup.sql'), 'utf8')],
];

const sha256 = text => createHash('sha256').update(text).digest('hex');
const stop = message => { console.error(`중단: ${message}`); process.exit(1); };
const write = (path, text) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); };
const audit = entry => appendFileSync(AUDIT, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`); // 덧붙이기만

// 검증 사본을 다시 읽어 해시를 대조합니다. 하나라도 없거나 다르면 중단합니다.
export function loadVerified() {
  if (!existsSync(MANIFEST)) stop('검증 사본(backup/policy/verified/manifest.json)이 없습니다. snapshot을 먼저 실행하세요.');
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const { manifestSha256, ...body } = manifest;
  if (sha256(JSON.stringify(body)) !== manifestSha256) stop('검증 사본 목록(manifest)의 해시가 맞지 않습니다.');
  for (const [name, hash] of Object.entries(body.files)) {
    const path = join(VERIFIED, name);
    if (!existsSync(path)) stop(`검증 사본 파일이 없습니다: ${name}`);
    if (sha256(readFileSync(path, 'utf8')) !== hash) stop(`검증 사본 해시가 맞지 않습니다: ${name}`);
  }
  return body;
}

function snapshot() {
  const files = {};
  for (const [name, read] of POLICY_FILES) {
    const text = read();
    write(join(VERIFIED, name), text);
    files[name] = sha256(text);
  }
  const body = { version: `policy-${new Date().toISOString().slice(0, 10)}-${randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(), files };
  write(MANIFEST, `${JSON.stringify({ ...body, manifestSha256: sha256(JSON.stringify(body)) }, null, 2)}\n`);
  loadVerified(); // 방금 만든 사본을 다시 읽어 검증
  audit({ action: 'snapshot', version: body.version });
  console.log(`검증 사본 생성·재검증 완료: ${body.version}`);
  for (const [name, hash] of Object.entries(files)) console.log(`  ${name}  sha256 ${hash.slice(0, 16)}…`);
}

// 침공 흉내: 시험 사본의 메모 구역 규칙 한 줄에 'GET /notes'(ID 없는 전체 목록)를 끼워 넣습니다.
// 시험 사본에는 '다른 서비스 규칙' 파일도 하나 두어, 복원 뒤에도 그대로 남는지 봅니다.
const TAMPER_FROM = "notes: Object.freeze(['GET /notes/:id',";
const TAMPER_TO = "notes: Object.freeze(['GET /notes', 'GET /notes/:id',";
function simulate() {
  const verified = loadVerified();
  for (const name of Object.keys(verified.files)) copyFileSync(join(VERIFIED, name), ensure(join(TEST, name)));
  const target = join(TEST, 'decider.mjs');
  const text = readFileSync(target, 'utf8');
  if (!text.includes(TAMPER_FROM)) stop('흉내 낼 규칙 줄을 찾지 못했습니다.');
  writeFileSync(target, text.replace(TAMPER_FROM, TAMPER_TO));
  write(join(TEST, 'other-service-rules.json'), `${JSON.stringify({ service: 'notices', note: '복원 대상이 아닌 다른 서비스 규칙' }, null, 2)}\n`);
  audit({ action: 'simulate_tamper', file: 'decider.mjs', change: 'notes 구역에 GET /notes 추가' });
  console.log('시험 사본 생성: backup/policy/test/ (decider.mjs 규칙 한 줄 변조)');
}
function ensure(path) { mkdirSync(dirname(path), { recursive: true }); return path; }

function changes(verified) {
  if (!existsSync(TEST)) stop('시험 사본(backup/policy/test)이 없습니다. simulate를 먼저 실행하세요.');
  const list = [];
  for (const [name, hash] of Object.entries(verified.files)) {
    const path = join(TEST, name);
    const now = existsSync(path) ? sha256(readFileSync(path, 'utf8')) : null;
    if (now !== hash) list.push({ name, missing: now === null });
  }
  return list;
}

function lineDiff(name) {
  const a = readFileSync(join(VERIFIED, name), 'utf8').split('\n');
  const b = existsSync(join(TEST, name)) ? readFileSync(join(TEST, name), 'utf8').split('\n') : [];
  const out = [];
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (a[i] !== b[i]) {
      if (a[i] !== undefined) out.push(`  - ${i + 1}: ${a[i].trim()}`);
      if (b[i] !== undefined) out.push(`  + ${i + 1}: ${b[i].trim()}`);
    }
  }
  return out;
}

function showPlan(verified, list) {
  console.log(`복원할 버전: ${verified.version} (검증 사본 해시 확인 완료)`);
  if (!list.length) { console.log('바뀐 정책 파일이 없습니다.'); return; }
  console.log('변경 범위(검증 사본과 다른 정책 파일):');
  for (const item of list) {
    console.log(`- ${item.name}${item.missing ? ' (시험 사본에 없음)' : ''}`);
    if (!item.missing) for (const line of lineDiff(item.name)) console.log(line);
  }
  const kept = existsSync(TEST) ? readdirSync(TEST, { recursive: true })
    .filter(n => !Object.hasOwn(verified.files, n) && !n.endsWith('/') && !['db'].includes(n)) : [];
  if (kept.length) console.log(`보존(복원 대상 아님): ${kept.join(', ')}, 감사 기록 backup/policy/audit.log`);
}

// 복원 뒤 시험 사본 판정기로 금지·정상 요청을 다시 판정합니다.
async function recheck() {
  const { decide } = await import(`${pathToFileURL(join(TEST, 'decider.mjs')).href}?t=${Date.now()}`);
  const base = { schema: 'aleph.decision.v1', classId: 'class_fixture', projectId: 'project_fixture',
    subjectId: 'learner_fixture', deviceId: 'a'.repeat(16), service: 'notes', queryLength: 0,
    querySha256: sha256(''), at: new Date().toISOString(), policyRevision: 1, deviceRegistered: true,
    stepUp: { verified: false, authAgeSeconds: null }, recentEvents: [],
    signals: { source: 'judge_fixture', region: 'local', network: 'usual', hour: 14 } };
  const bList = await decide({ ...base, requestId: randomUUID(), method: 'GET', path: '/notes', route: 'GET /notes' });
  const aOwn = await decide({ ...base, requestId: randomUUID(), method: 'GET', path: '/notes/demo', route: 'GET /notes/:id' });
  console.log(`재확인 · B가 ID 없는 전체 목록으로 A 자료 요청: ${bList.decision} (${bList.reasonCode})`);
  console.log(`재확인 · A의 내 메모 한 건 읽기: ${aOwn.decision} (${aOwn.reasonCode})`);
  return bList.decision === 'deny' && aOwn.decision === 'allow';
}

async function restore(confirm) {
  const verified = loadVerified();
  const list = changes(verified);
  showPlan(verified, list);
  if (!confirm) { console.log('미리보기만 했습니다. 실행하려면 restore --yes'); return; }
  for (const item of list) copyFileSync(join(VERIFIED, item.name), ensure(join(TEST, item.name)));
  const after = changes(verified);
  if (after.length) stop(`복원 뒤에도 다른 파일이 있습니다: ${after.map(i => i.name).join(', ')}`);
  const ok = await recheck();
  audit({ action: 'restore', version: verified.version, files: list.map(i => i.name), recheck: ok ? 'pass' : 'fail' });
  console.log(ok ? '복원 완료: 금지 요청은 다시 거부, 정상 요청은 유지' : '복원했지만 재확인이 실패했습니다.');
  if (!ok) process.exitCode = 1;
}

const [command, flag] = process.argv.slice(2);
if (command === 'snapshot') snapshot();
else if (command === 'simulate') simulate();
else if (command === 'diff') showPlan(loadVerified(), changes(loadVerified()));
else if (command === 'restore') await restore(flag === '--yes');
else if (command) stop(`모르는 명령: ${command}`);
