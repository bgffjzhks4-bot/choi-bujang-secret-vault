// 보너스 xdr-06 만들기 4: 알림과 차단 연결
// decide.mjs 의 결과 가운데 차단 후보(block)만 ZTNA 판정기 앞에 끼우는 "임시 거부 규칙"으로 만듭니다.
// - 규칙마다 만료 시각과 근거 경보 번호를 붙입니다.
// - 정상 이벤트(record)가 나온 주소는 막지 않습니다(정상 사용자 보호).
// - block·alert 결과는 xdr/alerts.log 에 한 줄씩 쌓습니다.
// src/decider.mjs 의 기존 규칙(RULE_IDS, decide)은 고치지 않습니다.
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decide } from './decide.mjs';

export const XDR_RULE_ID = 'xdr.exfiltration.deny_destination';
export const XDR_REASON_CODE = 'xdr_exfiltration_destination';
const BLOCK_MINUTES = 60;
const DOC_IP = /^(?:192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$|^\d{1,3}(?:\.\d{1,3}){3}$/u;

const here = dirname(fileURLToPath(import.meta.url));
const xdrDir = join(here, '..');

export async function buildResponse(alerts) {
  const decided = [];
  for (const alert of alerts) {
    decided.push({ alert, out: await decide(alert) });
  }
  // 정상 이벤트가 있었던 주소는 정상 사용자도 쓰는 주소로 보고 차단 규칙에서 뺍니다.
  const normalSources = new Set(decided
    .filter(({ out }) => out.action === 'record')
    .map(({ alert }) => alert?.data?.dstip).filter(Boolean));

  const bySource = new Map();
  const skipped = [];
  for (const { alert, out } of decided) {
    if (out.action !== 'block') continue;
    const dstip = alert?.data?.dstip;
    if (typeof dstip !== 'string' || !DOC_IP.test(dstip) || normalSources.has(dstip)) {
      skipped.push(alert?.id);
      continue;
    }
    const seen = Date.parse(alert.timestamp);
    const expires = new Date((Number.isFinite(seen) ? seen : Date.now()) + BLOCK_MINUTES * 60_000);
    const rule = bySource.get(dstip) ?? {
      ruleId: XDR_RULE_ID, action: 'deny', reasonCode: XDR_REASON_CODE, dstip,
      expiresAt: expires.toISOString(), evidenceAlertIds: [], reasons: [],
    };
    if (expires.toISOString() > rule.expiresAt) rule.expiresAt = expires.toISOString();
    rule.evidenceAlertIds.push(alert.id);
    rule.reasons.push(out.reason);
    bySource.set(dstip, rule);
  }
  return { decided, rules: [...bySource.values()], skipped };
}

// ZTNA 판정기 앞에 끼우는 확인 단계 부품입니다. 요청의 목적지 주소가 유효한 거부 규칙에 있으면
// 판정기 응답 형식의 deny 를, 없으면 null 을 돌려 기존 판정기(src/decider.mjs)로 넘깁니다.
// 현재 판정 요청 계약(aleph.decision.v1)에는 목적지 주소가 없으므로, 엔진이 주소를 확인해 넘겨 줄 때 연결합니다.
export function xdrPrecheck({ requestId, dstip, at }, rules) {
  const now = Date.parse(at ?? '') || Date.now();
  const hit = rules.find(rule => rule.dstip === dstip && Date.parse(rule.expiresAt) > now);
  if (!hit) return null;
  return { schema: 'aleph.decision.v1', requestId, decision: 'deny',
    reasonCode: XDR_REASON_CODE, ruleIds: [hit.ruleId] };
}

async function appendAlertLog(decided) {
  const logPath = join(xdrDir, 'alerts.log');
  let existing = '';
  try { existing = await readFile(logPath, 'utf8'); } catch { /* 처음 실행 */ }
  const lines = [];
  for (const { alert, out } of decided) {
    if (out.action === 'record') continue;
    const key = `exfiltration ${alert.id} ${out.action}`;
    if (existing.includes(key)) continue; // 같은 경보를 다시 흘려도 중복으로 쌓지 않음
    lines.push(`${alert.timestamp} ${key} src=${alert?.data?.srcip ?? '-'} dst=${alert?.data?.dstip ?? '-'} user=${alert?.data?.srcuser ?? '-'} confidence=${out.confidence} reason=${out.reason}`);
  }
  if (lines.length) await appendFile(logPath, `${lines.join('\n')}\n`, 'utf8');
  return lines.length;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const fixture = JSON.parse(await readFile(join(xdrDir, 'fixtures', 'exfiltration.json'), 'utf8'));
  const { decided, rules, skipped } = await buildResponse(fixture.alerts);
  await writeFile(join(here, 'deny-rules.json'),
    `${JSON.stringify({ schema: 'aleph.xdr.deny-rules.v1', moduleKey: 'exfiltration', rules }, null, 2)}\n`, 'utf8');
  const added = await appendAlertLog(decided);

  // 시험 경보를 다시 흘려 확인: 각 경보의 목적지 주소로 요청이 왔다고 가정하고 확인 단계를 통과시켜 봅니다.
  const blocked = [];
  const passed = [];
  const wronglyBlocked = [];
  for (const { alert, out } of decided) {
    const verdict = xdrPrecheck({ requestId: alert.id, dstip: alert?.data?.dstip, at: alert.timestamp }, rules);
    (verdict ? blocked : passed).push(alert.id);
    if (verdict && out.action !== 'block') wronglyBlocked.push(alert.id);
  }
  console.log(`거부 규칙 ${rules.length}개 (주소 ${rules.map(r => r.dstip).join(', ')})`);
  if (skipped.length) console.log(`정상 주소라 규칙에서 뺀 차단 후보: ${skipped.join(', ')}`);
  console.log(`알림 로그에 새로 쌓은 줄: ${added}`);
  console.log(`다시 흘린 결과: 막힘 ${blocked.length}건 [${blocked.join(', ')}], 통과 ${passed.length}건`);
  console.log(wronglyBlocked.length ? `⚠ block 이 아닌데 막힌 경보: ${wronglyBlocked.join(', ')}` : '정상·애매한 경보 중 막힌 것 없음');
}
