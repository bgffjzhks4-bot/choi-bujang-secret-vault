// ALEPH SDP 엔진이 확인한 요청만 받는 학생 판정기입니다.
// 6단계: 등록된 기기만 자료실에 들어옵니다.
// 엔진이 신원·기기·경로를 먼저 확인한 뒤 전달한 요청만 받으므로,
// 요청 본문의 사용자 번호·역할·기기 키·토큰을 따로 믿거나 저장하지 않습니다.
// docs/DECIDER_REQUEST.md의 aleph.decision.v1 계약에 있는 이름(requestId,
// deviceRegistered 등)만 읽고, 계약에 없는 임의 필드(역할·신원·위치 등)는 쓰지 않습니다.
export const RULE_IDS = Object.freeze(['device_registered']);

export async function decide(request) {
  const base = { schema: 'aleph.decision.v1', requestId: request.requestId };

  // 6단계 규칙(device_registered): 등록된 기기에서 온 요청만 허용합니다.
  // request.deviceRegistered는 엔진이 (확인된 주체 ↔ 확인된 기기) 묶음을 대조해 넣은 값입니다.
  //  - 미등록 기기 인증서로 자료실 조회        → false → deny
  //  - 등록 기기 + 다른 사용자 토큰 조합        → false → deny
  //  - 등록되지 않은 가상 기기 사건 직접 입력   → false → deny
  //  - 인증서 없는 mTLS 요청(릴레이가 먼저 차단, 와도 등록 아님) → deny
  if (request.deviceRegistered === true) {
    return { ...base, decision: 'allow', reasonCode: 'approved', ruleIds: ['device_registered'] };
  }

  return { ...base, decision: 'deny', reasonCode: 'device_not_registered', ruleIds: ['device_registered'] };
}
