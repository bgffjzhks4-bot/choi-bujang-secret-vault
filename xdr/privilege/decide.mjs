// 보너스 xdr-05 만들기 3: 권한 가로채기(권한 상승·정상 계정 도용) 판단 모듈
// 이 파일은 다른 파일·패키지를 불러오지 않고, 파일을 읽거나 쓰지 않으며, 바깥에 묻지 않습니다.
// 판단 결과만 돌려줍니다. 알림 기록과 판정기 연결은 respond.mjs가 합니다.

// patterns.json 의 패턴을 그대로 옮겨 적은 상수입니다(근거: MITRE ATT&CK T1068, T1078).
const PATTERNS = Object.freeze({
  group: Object.freeze({ name: 'admin_group_addition', technique: 'T1078', action: 'block' }),
  command: Object.freeze({ name: 'unfamiliar_admin_command', technique: 'T1068', action: 'block' }),
  offHours: Object.freeze({ name: 'off_hours_privilege_use', technique: 'T1068/T1078', action: 'block' }),
  single: Object.freeze({ name: 'single_privilege_change', technique: 'T1068/T1078', action: 'alert' }),
});

const ADMIN_GROUP = /^(?:administrators|admins?|domain admins|enterprise admins|sudo|wheel)$/iu;
// 강한 신호: [이름, 속한 패턴, 검사]
const STRONG = Object.freeze([
  ['관리자 그룹 추가', 'group', (t, d) => !/관리자\s*그룹[은는]\s*아닙니다/u.test(t)
    && (ADMIN_GROUP.test(String(d.group ?? '')) || /관리자\s*그룹(?:에|으로)?\s*(?:추가|들어)/u.test(t))],
  ['관리자 명령 실행', 'command', (t, d) => /(?:관리자|권한)\s*명령(?:을|이)?\s*실행/u.test(t)
    || /그룹\s*추가와\s*명령\s*실행/u.test(t)],
  ['관리자 권한으로 바뀐 세션', 'command', (t, d) => /관리자\s*권한으로\s*바뀌/u.test(t)],
  ['다른 계정의 권한 사용', 'command', (t, d) => /다른\s*계정의\s*권한/u.test(t)],
  ['방금·곧바로 이어진 사용', 'command', (t, d) => /방금\s*관리자가\s*된|곧바로/u.test(t)],
  ['원격·처음 보는 주소', 'group', (t, d) => /원격\s*주소|처음\s*보는\s*주소|주소는\s*처음/u.test(t)],
  ['여러 계정 동시 추가', 'group', (t, d) => toInt(d.count) >= 3 || /계정\s*[3-9]\s*개/u.test(t)],
  ['빠졌다가 곧 다시 관리자', 'group', (t, d) => /다시\s*관리자로/u.test(t)],
  ['시간 밖 권한 사용', 'offHours', (t, d) => /(?:수업|업무)\s*시간\s*밖|업무처럼\s*보이지\s*않는\s*시각/u.test(t)],
]);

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
  const hits = STRONG.filter(([, , test]) => test(text, data));
  return {
    privilege: mitre.some(id => /^T1068(?:\.|$)|^T1078(?:\.|$)/u.test(id)),
    level: Number.isFinite(rule.level) ? rule.level : 0,
    strong: hits.map(([label]) => label),
    patterns: [...new Set(hits.map(([, key]) => PATTERNS[key].name))],
  };
}

export function decide(alert) {
  const s = signals(alert);

  if (!s.privilege) {
    return { action: 'record', confidence: clamp(0.04 + Math.min(s.level, 5) * 0.02),
      reason: '패턴 해당 없음: 정상 계정 활동' };
  }

  if (s.strong.length >= 2) {
    let confidence = 0.86 + Math.min(s.strong.length - 2, 3) * 0.03;
    confidence += Math.min(Math.max(s.level - 10, 0), 2) * 0.02;
    return { action: 'block', confidence: clamp(Math.min(confidence, 0.99)),
      reason: `${s.patterns.join('+')}: ${s.strong.join('·')} (T1068/T1078)` };
  }

  let confidence = 0.5 + Math.min(Math.max(s.level - 5, 0), 3) * 0.04;
  if (s.strong.length) confidence += 0.06;
  const why = s.strong.length ? `${s.strong[0]} 1가지뿐` : '강한 신호 없음';
  return { action: 'alert', confidence: clamp(Math.min(confidence, 0.8)),
    reason: `${PATTERNS.single.name}: ${why} → 사람 확인 (T1068/T1078)` };
}
