// ALEPH SDP 엔진이 확인한 요청만 받는 학생 판정기입니다.
// 엔진이 신원·기기·경로를 먼저 확인한 뒤 전달한 요청만 받으므로,
// 요청 본문의 사용자 번호·역할·기기 키·토큰을 따로 믿거나 저장하지 않습니다.
// docs/DECIDER_REQUEST.md의 aleph.decision.v1 계약에 있는 이름(requestId, deviceRegistered,
// stepUp, recentEvents, signals)만 읽고, 계약에 없는 임의 필드(역할·신원·위치·헤더 등)는 쓰지 않습니다.
export const RULE_IDS = Object.freeze(['device_registered', 'step_up_required']);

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

  // 7단계 규칙(step_up_required): 위험 신호가 2개 이상 겹치면 다시 로그인(추가 확인)을 요구합니다.
  //  - 지역 하나만(region_changed 1개)으로는 막지 않습니다. 영구 차단(deny)도 하지 않습니다.
  //  - 다시 로그인한 지 5분 이내(stepUp.verified)면 같은 요청을 허용합니다.
  //  - 사유는 reasonCode(step_up_required)와 README의 신호 표로 남깁니다.
  const reasons = riskReasons(request);
  if (reasons.length >= 2 && !freshlyReauthenticated(request)) {
    return { ...base, decision: 'step_up', reasonCode: 'step_up_required',
      ruleIds: ['device_registered', 'step_up_required'] };
  }

  return { ...base, decision: 'allow', reasonCode: 'approved', ruleIds: ['device_registered', 'step_up_required'] };
}
