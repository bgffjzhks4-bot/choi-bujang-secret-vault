// 보너스 xdr-04 만들기 3: 몰래 심어진 프로그램(지속성 확보) 판단 모듈
// 이 파일은 다른 파일·패키지를 불러오지 않고, 파일을 읽거나 쓰지 않으며, 바깥에 묻지 않습니다.
// 판단 결과만 돌려줍니다. 알림 기록과 판정기 연결은 respond.mjs가 합니다.

// patterns.json 의 패턴을 그대로 옮겨 적은 상수입니다(근거: MITRE ATT&CK T1543, T1053).
const PATTERNS = Object.freeze({
  service: Object.freeze({ name: 'unsigned_new_service', technique: 'T1543', action: 'block',
    mechanism: /서비스(?:가|를|\s)*(?:새로\s*)?(?:등록|실행\s*파일이\s*바뀌)|새\s*서비스|서비스\s*등록|평소\s*목록에\s*없는\s*서비스/u }),
  task: Object.freeze({ name: 'unfamiliar_scheduled_task', technique: 'T1053', action: 'block',
    mechanism: /예약\s*작업(?:이|을)?\s*(?:하나\s*)?(?:만들|생기|생성|이름|임시|프로그램)|처음\s*보는\s*예약\s*작업|예약\s*작업이\s*같은/u }),
  startup: Object.freeze({ name: 'startup_folder_addition', technique: 'T1543', action: 'block',
    mechanism: /시작\s*(?:폴더|프로그램|항목)(?:에|과|이)?\s*(?:[^.]*?)(?:추가|변경|가리[키킵]|이름)/u }),
  single: Object.freeze({ name: 'single_persistence_change', technique: 'T1543/T1053', action: 'alert' }),
});

// 강한 신호(2개 이상 + 심는 방식이 있으면 명확한 지속성 확보)
const STRONG = Object.freeze([
  ['서명 없음', (t, d) => /서명\s*(?:이\s*)?없/u.test(t)],
  ['임시·시작 폴더 실행 파일', (t, d) => /\\(?:Temp|Startup)\\[^\\]+\.(?:exe|dll|scr|ps1|bat|cmd|vbs)$/iu.test(d.path ?? '')],
  ['평소 목록에 없음·처음 봄', (t, d) => /평소\s*목록에\s*없|처음\s*보는/u.test(t)],
  ['임의 문자열 이름', (t, d) => /임의\s*문자열/u.test(t)],
  ['연속 3건 이상', (t, d) => toInt(d.count) >= 3],
  ['재부팅 생존', (t, d) => /다시\s*켜도\s*남/u.test(t)],
  ['수업 시간 밖 실행', (t, d) => /수업\s*시간\s*밖/u.test(t)],
  ['여러 자동 실행 위치가 같은 파일', (t, d) => /시작\s*프로그램과\s*예약\s*작업이\s*같은/u.test(t)],
]);
// 정상으로 알려진 표시(이미 있던·평소 그대로·서명된 항목)
const KNOWN_GOOD = /기존|평소\s*시각|서명된\s*채|마쳤습니다|업데이트\s*예약/u;
// 심는 방식을 부정하는 설명("서비스 등록은 없습니다")
const NO_MECHANISM = /(?:등록|실행된\s*기록)[은는이]?\s*없습니다/u;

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
  const mechanisms = ['service', 'task', 'startup'].filter(key => PATTERNS[key].mechanism.test(text));
  return {
    persistence: mitre.some(id => /^T1543(?:\.|$)|^T1053(?:\.|$)/u.test(id)),
    level: Number.isFinite(rule.level) ? rule.level : 0,
    mechanisms: NO_MECHANISM.test(text) ? [] : mechanisms,
    strong: STRONG.filter(([, test]) => test(text, data)).map(([label]) => label),
    knownGood: KNOWN_GOOD.test(text),
  };
}

export function decide(alert) {
  const s = signals(alert);

  if (!s.persistence) {
    return { action: 'record', confidence: clamp(0.04 + Math.min(s.level, 5) * 0.02),
      reason: '패턴 해당 없음: 정상 이벤트' };
  }
  // 이미 있던·평소 그대로·서명된 항목이고 강한 신호가 없으면 정상 운영 기록
  if (!s.strong.length && (s.knownGood || s.level <= 3)) {
    return { action: 'record', confidence: clamp(0.1 + Math.min(s.level, 5) * 0.03),
      reason: '패턴 해당 없음: 평소 목록의 서비스·예약 작업' };
  }

  if (s.mechanisms.length && s.strong.length >= 2) {
    const names = [...new Set(s.mechanisms.map(key => PATTERNS[key].name))];
    let confidence = 0.86 + Math.min(s.strong.length - 2, 3) * 0.03;
    confidence += Math.min(Math.max(s.level - 10, 0), 2) * 0.02;
    if (names.length > 1) confidence += 0.02;
    return { action: 'block', confidence: clamp(Math.min(confidence, 0.99)),
      reason: `${names.join('+')}: ${s.strong.join('·')} (T1543/T1053)` };
  }

  let confidence = 0.5 + Math.min(Math.max(s.level - 5, 0), 3) * 0.04;
  if (s.strong.length) confidence += 0.06;
  if (s.mechanisms.length) confidence += 0.02;
  const why = s.strong.length ? `${s.strong.join('·')} 1가지뿐` : '강한 신호 없음';
  return { action: 'alert', confidence: clamp(Math.min(confidence, 0.8)),
    reason: `${PATTERNS.single.name}: ${why} → 사람 확인 (T1543/T1053)` };
}
