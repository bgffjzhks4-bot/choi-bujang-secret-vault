// 보너스 xdr-05 만들기 4: 알림과 세션 회수 연결
// decide.mjs 의 결과 가운데 차단 후보(block)만 ZTNA 판정기 앞에 끼우는 "임시 세션 회수 규칙"으로 만듭니다.
// - 규칙은 (계정 + 출발 주소) 묶음입니다. 같은 계정이라도 평소 주소의 정상 사용은 막지 않습니다.
// - 규칙마다 시작 시각(근거 경보 시각)·만료 시각과 근거 경보 번호를 붙입니다.
// - 정상 이벤트(record)가 나온 (계정 + 주소) 묶음은 규칙에 넣지 않습니다(정상 사용자 보호).
// - block·alert 결과는 xdr/alerts.log 에 한 줄씩 쌓습니다.
// src/decider.mjs 의 기존 규칙(RULE_IDS, decide)은 고치지 않습니다.
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decide } from './decide.mjs';

export const XDR_RULE_ID = 'xdr.privilege.revoke_session';
export const XDR_REASON_CODE = 'xdr_privilege_session_revoked';
const REVOKE_MINUTES = 60;
const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/u;
const ACCOUNT = /^[A-Za-z0-9._-]{1,64}$/u;

const here = dirname(fileURLToPath(import.meta.url));
const xdrDir = join(here, '..');
const keyOf = alert => `${alert?.data?.srcuser ?? ''}@${alert?.data?.srcip ?? ''}`;

export async function buildResponse(alerts) {
  const decided = [];
  for (const alert of alerts) decided.push({ alert, out: await decide(alert) });
  const normalPairs = new Set(decided.filter(({ out }) => out.action === 'record').map(({ alert }) => keyOf(alert)));

  const byPair = new Map();
  const skipped = [];
  for (const { alert, out } of decided) {
    if (out.action !== 'block') continue;
    const srcip = alert?.data?.srcip;
    const srcuser = alert?.data?.srcuser;
    if (!IPV4.test(srcip ?? '') || !ACCOUNT.test(srcuser ?? '') || normalPairs.has(keyOf(alert))) {
      skipped.push(alert?.id);
      continue;
    }
    const seen = Date.parse(alert.timestamp);
    const start = new Date(Number.isFinite(seen) ? seen : Date.now());
    const expires = new Date(start.getTime() + REVOKE_MINUTES * 60_000);
    const rule = byPair.get(keyOf(alert)) ?? {
      ruleId: XDR_RULE_ID, action: 'revoke_session', reasonCode: XDR_REASON_CODE, srcuser, srcip,
      startsAt: start.toISOString(), expiresAt: expires.toISOString(), evidenceAlertIds: [], reasons: [],
    };
    if (start.toISOString() < rule.startsAt) rule.startsAt = start.toISOString();
    if (expires.toISOString() > rule.expiresAt) rule.expiresAt = expires.toISOString();
    rule.evidenceAlertIds.push(alert.id);
    rule.reasons.push(out.reason);
    byPair.set(keyOf(alert), rule);
  }
  return { decided, rules: [...byPair.values()], skipped };
}

// ZTNA 판정기 앞에 끼우는 확인 단계 부품입니다. (계정 + 출발 주소)가 유효한 회수 규칙에 있으면
// 판정기 응답 형식의 deny 를, 없으면 null 을 돌려 기존 판정기(src/decider.mjs)로 넘깁니다.
// 현재 판정 요청 계약(aleph.decision.v1)에는 계정·출발 주소가 없으므로, 엔진이 확인해 넘겨 줄 때 연결합니다.
export function xdrPrecheck({ requestId, srcip, srcuser, at }, rules) {
  const now = Date.parse(at ?? '') || Date.now();
  const hit = rules.find(rule => rule.srcip === srcip && rule.srcuser === srcuser
    && Date.parse(rule.startsAt) <= now && Date.parse(rule.expiresAt) > now);
  if (!hit) return null;
  return { schema: 'aleph.decision.v1', requestId, decision: 'deny', reasonCode: XDR_REASON_CODE, ruleIds: [hit.ruleId] };
}

async function appendAlertLog(decided) {
  const logPath = join(xdrDir, 'alerts.log');
  let existing = '';
  try { existing = await readFile(logPath, 'utf8'); } catch { /* 처음 실행 */ }
  const lines = [];
  for (const { alert, out } of decided) {
    if (out.action === 'record') continue;
    const key = `privilege ${alert.id} ${out.action}`;
    if (existing.includes(key)) continue;
    lines.push(`${alert.timestamp} ${key} src=${alert?.data?.srcip ?? '-'} user=${alert?.data?.srcuser ?? '-'} confidence=${out.confidence} reason=${out.reason}`);
  }
  if (lines.length) await appendFile(logPath, `${lines.join('\n')}\n`, 'utf8');
  return lines.length;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const fixture = JSON.parse(await readFile(join(xdrDir, 'fixtures', 'privilege.json'), 'utf8'));
  const { decided, rules, skipped } = await buildResponse(fixture.alerts);
  await writeFile(join(here, 'deny-rules.json'),
    `${JSON.stringify({ schema: 'aleph.xdr.deny-rules.v1', moduleKey: 'privilege', rules }, null, 2)}\n`, 'utf8');
  const added = await appendAlertLog(decided);

  // 시험 경보를 다시 흘려 확인: 각 경보의 (계정 + 주소)로 그 시각에 요청이 왔다고 가정합니다.
  const blocked = [];
  const passed = [];
  const wronglyBlocked = [];
  for (const { alert, out } of decided) {
    const verdict = xdrPrecheck({ requestId: alert.id, srcip: alert?.data?.srcip,
      srcuser: alert?.data?.srcuser, at: alert.timestamp }, rules);
    (verdict ? blocked : passed).push(alert.id);
    if (verdict && out.action !== 'block') wronglyBlocked.push(alert.id);
  }
  console.log(`세션 회수 규칙 ${rules.length}개 (${rules.map(r => `${r.srcuser}@${r.srcip}`).join(', ')})`);
  if (skipped.length) console.log(`정상 묶음이라 규칙에서 뺀 차단 후보: ${skipped.join(', ')}`);
  console.log(`알림 로그에 새로 쌓은 줄: ${added}`);
  console.log(`다시 흘린 결과: 막힘 ${blocked.length}건 [${blocked.join(', ')}], 통과 ${passed.length}건`);
  console.log(wronglyBlocked.length ? `⚠ block 이 아닌데 막힌 경보: ${wronglyBlocked.join(', ')}` : '정상·애매한 경보 중 막힌 것 없음');
}
