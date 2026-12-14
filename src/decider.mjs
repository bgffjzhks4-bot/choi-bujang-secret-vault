// ALEPH SDP 엔진이 확인한 요청만 받는 학생 판정기입니다.
// 엔진이 신원·기기·경로를 먼저 확인한 뒤 전달한 요청만 받으므로,
// 요청 본문의 사용자 번호·역할·기기 키·토큰을 따로 믿거나 저장하지 않습니다.
// docs/DECIDER_REQUEST.md의 aleph.decision.v1 계약에 있는 이름(requestId, deviceRegistered,
// stepUp, recentEvents, signals)만 읽고, 계약에 없는 임의 필드(역할·신원·위치·헤더 등)는 쓰지 않습니다.
export const RULE_IDS = Object.freeze(['device_registered', 'resource_zone', 'step_up_required']);

// ─ 8단계 제작 2: 자료마다 갈 수 있는 구역(resource_zone) ─────────────────────
// 서비스와 정확한 경로 모양(route)으로 구역을 나눕니다. 여기 없는 조합은 모두 거부합니다(기본 거부).
//  - 메모(notes): 자료 ID 하나를 고르는 경로만. ID 없는 전체 목록·새로 만들기는 판정기에서 거부.
//                 주인 비교는 판정기가 아니라 자료 API(api/notes/[id].js)에서 합니다.
//                 심판의 가상 메모 ID는 UUID가 아닐 수 있어 ID 형식은 좁히지 않습니다.
//  - 반 공지(notices): 읽기(GET)만. 쓰기는 누구에게나 거부. 강사 수정은 서버 관리 경로에서 처리.
//  - 강사 자료(instructor): 판정기에서 모두 거부.
//  - 쿼리 문자열로 기능을 고르지 않습니다(쿼리가 붙은 요청은 거부).
//  - :id와 같은 깊이에 export 같은 기능 경로를 두지 않습니다. /notes/export도 :id 한 건 조회로만 다룹니다.
const ZONE_ROUTES = Object.freeze({
  notes: Object.freeze(['GET /notes/:id', 'PUT /notes/:id', 'DELETE /notes/:id',
    'POST /restore/notes/:id']), // 10단계: 메모 한 건 복원(주인·해시 대조는 API에서)
  notices: Object.freeze(['GET /notices', 'GET /notices/:id']),
  instructor: Object.freeze([]),
});

// route 모양('GET /notes/:id')과 실제 method·path('/notes/abc')가 정확히 맞는지 봅니다.
function routeMatches(route, method, path) {
  const space = route.indexOf(' ');
  if (route.slice(0, space) !== method) return false;
  const want = route.slice(space + 1).split('/');
  const got = path.split('/');
  if (want.length !== got.length) return false;
  return want.every((part, i) => (part === ':id' ? got[i].length > 0 : part === got[i]));
}

export function zoneAllows(request) {
  const { service, method, path, route, queryLength } = request;
  if (typeof service !== 'string' || typeof method !== 'string'
      || typeof path !== 'string' || typeof route !== 'string') return false;
  if (!Object.hasOwn(ZONE_ROUTES, service)) return false; // 알 수 없는 서비스
  if (queryLength !== 0) return false; // 쿼리로 기능을 고르지 않음
  if (!ZONE_ROUTES[service].includes(route)) return false; // 이 구역에 없는 경로·동작
  return routeMatches(route, method.toUpperCase(), path.split('?')[0]);
}

// ─ 7단계 제작 1: 접속 정보 입력 검사 ─────────────────────────────────────────
// 엔진이 검증해 넘긴 가상 접속 정보(source가 judge_fixture)만 판단 근거로 씁니다.
// 출처가 없거나 'none'·'client_header'처럼 불명확하면 trusted=false이고,
// 지역·시각·네트워크는 null(모름)로 둡니다. 모르는 값을 정상값으로 채우지 않습니다.
// 브라우저가 보낸 위치·헤더는 계약에 없으므로 애초에 읽지 않습니다.
const TRUSTED_SIGNAL_SOURCES = new Set(['judge_fixture']);
const KNOWN_REGIONS = new Set(['local', 'foreign']);
const KNOWN_NETWORKS = new Set(['usual', 'unusual']);

export function readSignals(request) {
  const raw = request.signals;
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw.source : undefined;
  if (typeof source !== 'string' || !TRUSTED_SIGNAL_SOURCES.has(source)) {
    return { trusted: false, source: typeof source === 'string' ? source : null,
      region: null, network: null, hour: null };
  }
  return {
    trusted: true,
    source,
    region: KNOWN_REGIONS.has(raw.region) ? raw.region : null,
    network: KNOWN_NETWORKS.has(raw.network) ? raw.network : null,
    hour: Number.isInteger(raw.hour) && raw.hour >= 0 && raw.hour <= 23 ? raw.hour : null,
  };
}

// 엔진이 준 최근 사건 배열. 모양이 틀린 항목은 버리고 최대 12건만 봅니다.
export function readRecentEvents(request) {
  if (!Array.isArray(request.recentEvents)) return [];
  return request.recentEvents.slice(0, 12).filter(e => e && typeof e === 'object' && !Array.isArray(e)
    && typeof e.kind === 'string'
    && Number.isFinite(e.ageSeconds) && e.ageSeconds >= 0
    && Number.isInteger(e.count) && e.count >= 0);
}

// ─ 7단계 제작 2: 평소와 다른 접속은 다시 확인(step_up_required) ──────────────
const UNUSUAL_HOURS = h => h !== null && h >= 0 && h < 6; // 새벽 0~5시
const BURST_WINDOW_SECONDS = 600; // 최근 10분
const BURST_COUNT = 10; // 10분 안 10건 이상이면 '갑자기 많은 요청'
const FRESH_LOGIN_SECONDS = 300; // 다시 로그인한 지 5분 이내만 재확인 완료로 인정

export function riskReasons(request) {
  const s = readSignals(request);
  const reasons = [];
  if (s.trusted && UNUSUAL_HOURS(s.hour)) reasons.push('unusual_hour');
  if (s.trusted && s.network === 'unusual') reasons.push('new_network');
  if (s.trusted && s.region === 'foreign') reasons.push('region_changed');
  const recent = readRecentEvents(request)
    .filter(e => e.ageSeconds <= BURST_WINDOW_SECONDS)
    .reduce((sum, e) => sum + e.count, 0);
  if (recent >= BURST_COUNT) reasons.push('burst_activity');
  return reasons;
}

function freshlyReauthenticated(request) {
  const s = request.stepUp;
  return !!s && typeof s === 'object' && s.verified === true
    && Number.isFinite(s.authAgeSeconds) && s.authAgeSeconds >= 0
    && s.authAgeSeconds <= FRESH_LOGIN_SECONDS;
}

export async function decide(request) {
  const base = { schema: 'aleph.decision.v1', requestId: request.requestId };

  // 6단계 규칙(device_registered): 등록된 기기에서 온 요청만 통과합니다.
  if (request.deviceRegistered !== true) {
    return { ...base, decision: 'deny', reasonCode: 'device_not_registered', ruleIds: ['device_registered'] };
  }

  // 8단계 규칙(resource_zone): 구역에 없는 서비스·동작·경로는 거부합니다.
  if (!zoneAllows(request)) {
    return { ...base, decision: 'deny', reasonCode: 'route_not_allowed',
      ruleIds: ['device_registered', 'resource_zone'] };
  }

  // 7단계 규칙(step_up_required): 위험 신호가 2개 이상 겹치면 다시 로그인(추가 확인)을 요구합니다.
  //  - 지역 하나만(region_changed 1개)으로는 막지 않습니다. 영구 차단(deny)도 하지 않습니다.
  //  - 다시 로그인한 지 5분 이내(stepUp.verified)면 같은 요청을 허용합니다.
  //  - 사유는 reasonCode(step_up_required)와 README의 신호 표로 남깁니다.
  const reasons = riskReasons(request);
  if (reasons.length >= 2 && !freshlyReauthenticated(request)) {
    return { ...base, decision: 'step_up', reasonCode: 'step_up_required',
      ruleIds: ['device_registered', 'resource_zone', 'step_up_required'] };
  }

  return { ...base, decision: 'allow', reasonCode: 'approved',
    ruleIds: ['device_registered', 'resource_zone', 'step_up_required'] };
}
