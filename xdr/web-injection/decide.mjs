// 보너스 xdr-02 만들기 3: 웹 주입 공격 판단 모듈
// 이 파일은 다른 파일·패키지를 불러오지 않고, 파일을 읽거나 쓰지 않으며, 바깥에 묻지 않습니다.
// 판단 결과만 돌려줍니다. 알림 기록과 판정기 연결은 respond.mjs가 합니다.

// patterns.json 의 패턴을 그대로 옮겨 적은 상수입니다(근거: MITRE ATT&CK T1190).
const PATTERNS = Object.freeze({
  sql: Object.freeze({ name: 'sql_injection_repeated', technique: 'T1190',
    url: [/doc-sql/iu, /'\s*(?:or|and)\s+\S+\s*=\s*\S+/iu, /union(?:\s|\+|%20)+(?:all(?:\s|\+|%20)+)?select/iu, /;\s*(?:drop|delete|insert|update)\s/iu],
    text: [/SQL\s*(?:구문|표기|표식)/u, /데이터베이스\s*조회를\s*이어\s*붙/u] }),
  script: Object.freeze({ name: 'script_injection_repeated', technique: 'T1190',
    url: [/doc-script/iu, /doc-mixed/iu, /<\s*script/iu, /%3c\s*script/iu, /javascript:/iu, /on(?:error|load)\s*=/iu],
    text: [/스크립트\s*(?:삽입|표식)/u] }),
  traversal: Object.freeze({ name: 'path_traversal_repeated', technique: 'T1190',
    url: [/doc-up-repeat/iu, /(?:\.\.[\/\\]){2,}/u, /(?:%2e%2e(?:%2f|%5c)){2,}/iu],
    text: [/경로를?\s*(?:여러\s*단계\s*)?거슬러/u, /경로\s*이탈/u] }),
  command: Object.freeze({ name: 'command_separator_repeated', technique: 'T1190',
    url: [/doc-cmd/iu, /(?:;|\|\||&&|\|)\s*(?:cat|ls|id|whoami|wget|curl)\b/iu],
    text: [/명령\s*구분자/u] }),
  single: Object.freeze({ name: 'single_injection_marker', technique: 'T1190' }),
});
const KINDS = ['sql', 'script', 'traversal', 'command'];
const REPEAT_MIN = 5; // 같은 주소에서 이 횟수 이상 반복되면 명확한 주입 시도

const clamp = n => Math.max(0, Math.min(1, Math.round(n * 100) / 100));
const toInt = value => {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

function signals(alert) {
  const rule = alert?.rule ?? {};
  const data = alert?.data ?? {};
  const text = typeof rule.description === 'string' ? rule.description : '';
  const url = typeof data.url === 'string' ? data.url : '';
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1) : url;
  const mitre = Array.isArray(rule.mitre) ? rule.mitre.map(String) : [];
  // "삽입 표식은 아닙니다", "공격 표기는 없습니다" 처럼 부정한 설명은 표식으로 세지 않습니다.
  const negated = /(?:표식|표기)[은는]\s*(?:아닙니다|없습니다)/u.test(text);
  const kinds = KINDS.filter(kind => !negated && (
    PATTERNS[kind].url.some(re => re.test(query)) || PATTERNS[kind].text.some(re => re.test(text))));
  return {
    t1190: mitre.some(id => id === 'T1190' || id.startsWith('T1190.')),
    level: Number.isFinite(rule.level) ? rule.level : 0,
    count: toInt(data.count),
    kinds,
    oneOff: /반복(?:은|이)?\s*없|1\s*건|한\s*번/u.test(text),
  };
}

export function decide(alert) {
  const s = signals(alert);

  if (!s.t1190) {
    return { action: 'record', confidence: clamp(0.04 + Math.min(s.level, 5) * 0.02),
      reason: '패턴 해당 없음: 정상 웹 조회' };
  }

  if (s.kinds.length && s.count >= REPEAT_MIN && !s.oneOff) {
    const levelBoost = Math.min(Math.max(s.level - 10, 0), 2) * 0.03;
    const repeatBoost = Math.min(s.count - REPEAT_MIN, 15) * 0.004;
    const mixedBoost = s.kinds.length > 1 ? 0.02 : 0;
    const names = s.kinds.map(kind => PATTERNS[kind].name).join('+');
    return { action: 'block', confidence: clamp(0.86 + levelBoost + repeatBoost + mixedBoost),
      reason: `${names}: 같은 주소에서 주입 표기 ${s.count}번 반복 (T1190)` };
  }

  let confidence = 0.5 + Math.min(Math.max(s.level - 5, 0), 3) * 0.04;
  if (s.kinds.length) confidence += 0.05;
  confidence = Math.min(Math.max(confidence, 0.5), 0.8);
  const why = s.kinds.length ? `${s.kinds.join('·')} 표기 1회` : '주입 의심 1회·정상 입력일 수 있음';
  return { action: 'alert', confidence: clamp(confidence),
    reason: `${PATTERNS.single.name}: ${why}, 반복 없음 → 사람 확인 (T1190)` };
}
