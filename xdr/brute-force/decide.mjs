// 보너스 xdr-01 만들기 3: 무차별 로그인 공격 판단 모듈
// 이 파일은 다른 파일·패키지를 불러오지 않고, 파일을 읽거나 쓰지 않으며, 바깥에 묻지 않습니다.
// 판단 결과만 돌려줍니다. 알림 기록과 판정기 연결은 respond.mjs가 합니다.

// patterns.json 의 패턴을 그대로 옮겨 적은 상수입니다(근거: MITRE ATT&CK T1110).
const PATTERNS = Object.freeze([
  Object.freeze({
    name: 'rapid_failures_same_source', technique: 'T1110.001', action: 'block',
    evidence: 'T1110.001 Password Guessing: 짧은 시간 같은 출처의 연속 인증 실패',
  }),
  Object.freeze({
    name: 'password_spraying_many_accounts', technique: 'T1110.003', action: 'block',
    evidence: 'T1110.003 Password Spraying: 한 출처가 여러 계정에 같은 비밀번호 대입',
  }),
  Object.freeze({
    name: 'low_volume_failures', technique: 'T1110', action: 'alert',
    evidence: 'T1110 탐지(DS0002): 적은 실패·실패 뒤 성공은 사람 확인 필요',
  }),
]);
const [RAPID, SPRAY, LOW] = PATTERNS;

const RAPID_MIN_FAILURES = 20;   // 이 이상이면 명확한 반복 대입
const SPRAY_MIN_ACCOUNTS = 5;    // 이 이상이면 명확한 다계정 대입
const LOW_MIN_FAILURES = 3;      // 이 이상이면 애매한 시도로 알림

const clamp = n => Math.max(0, Math.min(1, Math.round(n * 100) / 100));
const toInt = value => {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

function signals(alert) {
  const rule = alert?.rule ?? {};
  const data = alert?.data ?? {};
  const text = typeof rule.description === 'string' ? rule.description : '';
  const mitre = Array.isArray(rule.mitre) ? rule.mitre.map(String) : [];
  const level = Number.isFinite(rule.level) ? rule.level : 0;
  const failures = toInt(data.count);
  const listed = typeof data.accounts === 'string'
    ? new Set(data.accounts.split(',').map(s => s.trim()).filter(Boolean)).size : 0;
  const counted = toInt((/계정\s*(\d+)\s*개/u.exec(text) ?? [])[1]);
  const accounts = Math.max(listed, counted);
  return {
    level, failures, accounts,
    t1110: mitre.some(id => id === 'T1110' || id.startsWith('T1110.')),
    failureWords: /실패/u.test(text),
    sprayWords: /같은\s*비밀번호|여러\s*계정|계정\s*\d+\s*개|계정\s*이름을\s*바꿔/u.test(text),
    succeeded: /성공(?!은\s*없)/u.test(text) && !/성공은\s*없/u.test(text),
    irregular: /고르지\s*않/u.test(text),
  };
}

export function decide(alert) {
  const s = signals(alert);

  // 정상 이벤트: T1110 표시가 없거나 실패 신호가 없음
  if (!s.t1110 || (!s.failureWords && s.failures === 0 && s.accounts === 0)) {
    return { action: 'record', confidence: clamp(0.05 + Math.min(s.level, 5) * 0.02),
      reason: '패턴 해당 없음: 정상 로그인·세션 이벤트' };
  }

  const levelBoost = Math.min(Math.max(s.level - 10, 0), 2) * 0.03; // 수준 10~12 → 0~0.06

  // 명확한 다계정 대입 (T1110.003)
  if (s.accounts >= SPRAY_MIN_ACCOUNTS && s.sprayWords && !s.succeeded) {
    const extra = Math.min(s.accounts - SPRAY_MIN_ACCOUNTS, 15) * 0.004;
    return { action: 'block', confidence: clamp(0.86 + levelBoost + extra),
      reason: `${SPRAY.name}: 한 주소가 계정 ${s.accounts}개에 대입 (${SPRAY.technique})` };
  }

  // 명확한 반복 대입 (T1110.001)
  if (s.failures >= RAPID_MIN_FAILURES && !s.succeeded) {
    const extra = Math.min(s.failures - RAPID_MIN_FAILURES, 70) * 0.001;
    return { action: 'block', confidence: clamp(0.86 + levelBoost + extra),
      reason: `${RAPID.name}: 같은 주소 로그인 실패 ${s.failures}건 연속 (${RAPID.technique})` };
  }

  // 애매한 시도: T1110 표시가 있지만 횟수가 적거나 실패 뒤 성공
  let confidence = 0.5 + Math.min(Math.max(s.level - 5, 0), 3) * 0.05
    + Math.min(Math.max(s.failures - LOW_MIN_FAILURES, 0), 10) * 0.01;
  if (s.succeeded) confidence -= 0.03;
  if (s.accounts >= 2) confidence += 0.03;
  confidence = Math.min(Math.max(confidence, 0.5), 0.8);
  const why = s.succeeded ? '실패 뒤 성공' : s.irregular ? '간격 불규칙' : `실패 ${s.failures}건`;
  return { action: 'alert', confidence: clamp(confidence),
    reason: `${LOW.name}: ${why}, 사람 확인 필요 (${LOW.technique})` };
}
