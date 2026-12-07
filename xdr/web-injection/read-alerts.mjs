// 보너스 xdr-02 만들기 1: Wazuh 경보 읽기 모듈 (확인용, decide.mjs가 불러오지 않습니다)
// 원본 경보는 고치지 않고 시각·출발 주소·계정·규칙 수준·설명만 뽑아 출력합니다(계정이 없으면 '-').
// 비밀값처럼 보이는 문자열은 [가림]으로 바꿉니다.
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SECRET_LIKE = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bBearer\s+\S+|\bsb_(?:secret|publishable)_[A-Za-z0-9_-]+|\beyJ[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]+){0,2}|\b(?:password|passwd|pwd|token|secret|api[_-]?key)\s*[:=]\s*\S+/giu;
const mask = value => (typeof value === 'string' ? value.replace(SECRET_LIKE, '[가림]') : value);

export function extractAlert(alert) {
  return {
    id: mask(alert?.id ?? ''),
    time: mask(alert?.timestamp ?? ''),
    srcip: mask(alert?.data?.srcip ?? ''),
    user: mask(alert?.data?.srcuser ?? '-'),
    level: Number.isFinite(alert?.rule?.level) ? alert.rule.level : null,
    description: mask(alert?.rule?.description ?? ''),
  };
}

export async function readAlerts(path) {
  const fixture = JSON.parse(await readFile(path, 'utf8'));
  const alerts = Array.isArray(fixture?.alerts) ? fixture.alerts : [];
  return { total: alerts.length, rows: alerts.map(extractAlert) };
}

const here = dirname(fileURLToPath(import.meta.url));
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { total, rows } = await readAlerts(join(here, '..', 'fixtures', 'web-injection.json'));
  for (const r of rows) {
    console.log([r.id, r.time, r.srcip, r.user, `level ${r.level}`, r.description].join(' | '));
  }
  console.log(`경보 ${total}건 / 뽑은 줄 ${rows.length}줄 ${total === rows.length ? '(일치)' : '(불일치)'}`);
}
