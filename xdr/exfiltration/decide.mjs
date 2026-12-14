// 보너스 xdr-06 만들기 3: 자료 빼돌리기(유출) 판단 모듈
// 이 파일은 다른 파일·패키지를 불러오지 않고, 파일을 읽거나 쓰지 않으며, 바깥에 묻지 않습니다.
// 판단 결과만 돌려줍니다. 알림 기록과 판정기 연결은 respond.mjs가 합니다.

// patterns.json 의 패턴을 그대로 옮겨 적은 상수입니다(근거: MITRE ATT&CK T1041, T1048).
const PATTERNS = Object.freeze({
  newDest: Object.freeze({ name: 'large_transfer_new_destination', technique: 'T1048', action: 'block' }),
  archive: Object.freeze({ name: 'off_hours_archive_exfil', technique: 'T1048', action: 'block' }),
  c2: Object.freeze({ name: 'c2_channel_bulk_transfer', technique: 'T1041', action: 'block' }),
  single: Object.freeze({ name: 'single_unusual_transfer', technique: 'T1041/T1048', action: 'alert' }),
});
const LARGE_BYTES = 50_000_000; // 50MB 이상이면 대용량
const MANY_FILES = 50;
const REPEAT_MIN = 5;

// 대용량과 함께 볼 강한 신호: [이름, 속한 패턴, 검사]
const STRONG = Object.freeze([
  ['처음 보는·외부 목적지', 'newDest', (t, d) => /처음\s*보는|처음\s*봅니다|외부\s*주소/u.test(t)],
  ['파일 50개 이상', 'newDest', (t, d) => toInt(d.files) >= MANY_FILES],
  ['평소 쓰지 않던 포트', 'newDest', (t, d) => /평소에?\s*쓰지\s*않던\s*포트/u.test(t)],
  ['같은 목적지 5번 이상 반복', 'c2', (t, d) => toInt(d.count) >= REPEAT_MIN],
  ['명령 통로', 'c2', (t, d) => /명령\s*통로/u.test(t)],
  ['자료실 전체 복사', 'c2', (t, d) => /자료실\s*전체/u.test(t)],
  ['업무·수업 시간 밖', 'archive', (t, d) => /(?:업무|수업)\s*시간\s*밖/u.test(t)],
  ['압축 파일 연속·여러 목적지', 'archive', (t, d) => /압축\s*파일/u.test(t) && /연속|두\s*곳|여러|나갔|올라갔/u.test(t)],
]);
// 전송이 실제로 없었거나 실패한 경우
const NOT_SENT = /전송[은이]?\s*(?:아직\s*)?없습니다|실패/u;

const clamp = n => Math.max(0, Math.min(1, Math.round(n * 100) / 100));
function toInt(value) {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function signals(alert) {
  const rule = alert?.rule ?? {};
  const data = alert?.data && typeof alert.data === 'object' ? alert.data : {};
  const text = typeof rule.description === 'string' ? rule.description : '';
  const mitre = Array.isArray(rule.mitre) ? rule.mitre.map(String) : [];
  const notSent = NOT_SENT.test(text);
  const hits = notSent ? [] : STRONG.filter(([, , test]) => test(text, data));
  return {
    exfil: mitre.some(id => /^T1041(?:\.|$)|^T1048(?:\.|$)/u.test(id)),
    level: Number.isFinite(rule.level) ? rule.level : 0,
    bytes: toInt(data.bytes),
    large: !notSent && toInt(data.bytes) >= LARGE_BYTES,
    strong: hits.map(([label]) => label),
    patterns: [...new Set(hits.map(([, key]) => PATTERNS[key].name))],
  };
}

export function decide(alert) {
  const s = signals(alert);

  if (!s.exfil) {
    return { action: 'record', confidence: clamp(0.04 + Math.min(s.level, 5) * 0.02),
      reason: '패턴 해당 없음: 정상 자료 이용' };
  }
  // 유출 표시가 있어도 작고 평범한 동기화(수준 3 이하, 강한 신호 없음)는 정상 운영 기록
  if (!s.large && !s.strong.length && s.level <= 3) {
    return { action: 'record', confidence: clamp(0.1 + Math.min(s.level, 5) * 0.03),
      reason: '패턴 해당 없음: 평소 목적지로 가는 작은 전송' };
  }

  // 대용량 + 강한 신호 1가지 이상 → 명확한 유출
  if (s.large && s.strong.length >= 1) {
    const mb = Math.round(s.bytes / 1_000_000);
    let confidence = 0.86 + Math.min(s.strong.length - 1, 3) * 0.03;
    confidence += Math.min(Math.max(s.level - 10, 0), 2) * 0.02;
    confidence += Math.min(Math.floor(s.bytes / 100_000_000), 3) * 0.01;
    return { action: 'block', confidence: clamp(Math.min(confidence, 0.99)),
      reason: `${s.patterns.join('+')}: ${mb}MB · ${s.strong.join('·')} (T1041/T1048)` };
  }

  let confidence = 0.5 + Math.min(Math.max(s.level - 5, 0), 3) * 0.04;
  if (s.strong.length) confidence += 0.05;
  if (s.large) confidence += 0.1;
  const why = s.large ? '대용량이지만 다른 신호 없음' : `약 ${(s.bytes / 1_000_000).toFixed(1)}MB, 50MB 미만`;
  return { action: 'alert', confidence: clamp(Math.min(confidence, 0.8)),
    reason: `${PATTERNS.single.name}: ${why} → 사람 확인 (T1041/T1048)` };
}
