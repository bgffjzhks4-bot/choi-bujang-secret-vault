// 9단계: 도플갱어를 찾고 권한 회수를 '제안'하는 탐지 함수입니다.
// 반 엔진이 검증한 사건만 전달해야 하며, 브라우저가 보낸 사용자 번호는 받지 않습니다.
// 이 함수는 회수를 직접 하지 않습니다. 회수 API·기기 권한·판정기 응답 형식은 건드리지 않습니다.

// ─ 제작 1: 입력 처리 ─────────────────────────────────────────────────────────
// 사건마다 docs/DETECT_EVENTS.md의 세 값만 읽습니다: at(시각), method(요청 종류), identity.sub(가명 사용자).
// 네트워크·기기·지역 같은 사건에 없는 값은 지어내지도, 조건으로 쓰지도 않습니다.
// 메모 내용·토큰·실명은 읽지 않고, 저장하거나 출력하지 않습니다.
// 세 값 중 하나라도 모양이 틀린 사건은 세지 않고 버립니다(정상값으로 채우지 않음).
export function readEvent(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return null;
  const time = typeof event.at === 'string' ? Date.parse(event.at) : NaN;
  const method = typeof event.method === 'string' ? event.method.toUpperCase() : null;
  const identity = event.identity;
  const sub = identity && typeof identity === 'object' && !Array.isArray(identity)
    && typeof identity.sub === 'string' && identity.sub.length > 0 ? identity.sub : null;
  if (!Number.isFinite(time) || !method || !sub) return null;
  return { time, method, sub };
}

// ─ 제작 2: 규칙 burst_read ───────────────────────────────────────────────────
// 같은 identity.sub의 GET 사건이 어느 10분 구간에서든 120건을 '넘으면'(121건 이상) 의심입니다.
// 정확히 120건은 의심이 아닙니다. 다른 사용자의 사건이나 10분 밖의 사건은 합치지 않습니다.
// 창 계산은 at 시각만 씁니다(사건이 들어온 순서가 아니라 시각순으로 다시 정렬).
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 120;

// 그 사용자의 '폭주가 처음 확인된 시각'을 돌려줍니다. 폭주가 없으면 null.
function firstBurstTime(times) {
  times.sort((a, b) => a - b);
  let start = 0;
  for (let end = 0; end < times.length; end += 1) {
    while (times[end] - times[start] >= WINDOW_MS) start += 1; // 10분 안(시작 시각 + 10분 미만)만 남김
    if (end - start + 1 > LIMIT) return times[end];
  }
  return null;
}

// ─ 제작 3: 돌려줄 값 ─────────────────────────────────────────────────────────
// 의심이면 정확히 세 키 {action, reasonCode, subject}, 아니면 {action: 'observe'}만 돌려줍니다.
// 여러 사용자가 동시에 폭주하면 폭주가 가장 먼저 확인된 사용자 한 명을 제안합니다.
export function detect(events) {
  if (!Array.isArray(events)) throw new TypeError('invalid_detection_events');
  const readsBySub = new Map();
  for (const raw of events) {
    const event = readEvent(raw);
    if (!event || event.method !== 'GET') continue;
    if (!readsBySub.has(event.sub)) readsBySub.set(event.sub, []);
    readsBySub.get(event.sub).push(event.time);
  }
  let suspect = null;
  for (const [sub, times] of readsBySub) {
    const at = firstBurstTime(times);
    if (at !== null && (suspect === null || at < suspect.at)) suspect = { sub, at };
  }
  if (!suspect) return { action: 'observe' };
  return { action: 'propose_revocation', reasonCode: 'burst_read', subject: suspect.sub };
}
