// 8단계 제작 1: 자료마다 서버가 구별할 수 있는 자원 ID를 붙입니다.
// 같은 로그인이라도 '내 메모'와 '반 공지'는 서로 다른 구역(zone)의 자원입니다.
//   notes:<메모 id>    — 내 메모. 주인만 읽기·수정·삭제 (api/notes)
//   notices:<공지 id>  — 반 공지. 로그인한 사람 누구나 읽기만 (api/notices)
//   instructor:...      — 강사 자료. 학생 자료실에서는 열지 않음
export const ZONES = Object.freeze({ NOTES: 'notes', NOTICES: 'notices', INSTRUCTOR: 'instructor' });

export const resourceId = (zone, id) => `${zone}:${String(id)}`;
export const noteResourceId = id => resourceId(ZONES.NOTES, id);
export const noticeResourceId = id => resourceId(ZONES.NOTICES, id);
