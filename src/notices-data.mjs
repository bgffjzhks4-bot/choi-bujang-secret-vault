// 8단계: 반 공지(가상 자료). 코드에 고정된 읽기 전용 자료이며 실제 학생 정보는 없습니다.
// 공지 수정은 서버의 관리 경로(api/admin/notices/[id].js)에서 강사 권한을 확인한 뒤에만 다룹니다.
export const NOTICES = Object.freeze([
  Object.freeze({ id: 'notice-1', title: '[가상 공지] 방어전 진행 안내', body: '각 단계 제출 마감 시간을 지켜 주세요.' }),
  Object.freeze({ id: 'notice-2', title: '[가상 공지] 비밀값 관리', body: '토큰과 서버 키는 저장소에 올리지 않습니다.' }),
]);
