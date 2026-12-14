// 보너스 xdr-03 만들기 3: 알려진 취약점(CVE-2021-44228, Log4Shell) 악용 판단 모듈
// 이 파일은 다른 파일·패키지를 불러오지 않고, 파일을 읽거나 쓰지 않으며, 바깥에 묻지 않습니다.
// 판단 결과만 돌려줍니다. 알림 기록과 판정기 연결은 respond.mjs가 합니다.

// patterns.json 의 패턴을 그대로 옮겨 적은 상수입니다(근거: CVE-2021-44228, MITRE ATT&CK T1190).
const PATTERNS = Object.freeze({
  header: Object.freeze({ name: 'jndi_lookup_in_header', technique: 'T1190', action: 'block' }),
  args: Object.freeze({ name: 'jndi_lookup_in_args', technique: 'T1190', action: 'block' }),
  scanner: Object.freeze({ name: 'known_scanner_trace', technique: 'T1190', action: 'alert',
    text: [/취약점\s*점검\s*(?:흔적|도구)/u], agent: [/nuclei|log4j-?scan|jndi-?exploit|interactsh/iu] }),
  mention: Object.freeze({ name: 'cve_mention_without_lookup', technique: 'T1190', action: 'alert' }),
});
// 완전한 원격 조회 구문: ${jndi:<프로토콜>://
const JNDI_LOOKUP = /\$\{\s*jndi\s*:\s*(?:ldaps?|rmi|dns|iiop|corba|nds|https?)\s*:\s*\/\//iu;
const HEADER_FIELDS = ['useragent', 'user_agent', 'referer', 'x_forwarded_for', 'x-api-version', 'header', 'headers'];

const clamp = n => Math.max(0, Math.min(1, Math.round(n * 100) / 100));
const toInt = value => {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

// ${lower:j}, ${upper:N}, ${::-d}, ${env:X:-i} 처럼 쪼갠 표기와 URL 인코딩을 풀어 원래 글자로 봅니다.
function normalize(value) {
  let text = typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value);
  for (let i = 0; i < 2; i += 1) {
    try { text = decodeURIComponent(text); } catch { break; }
  }
  for (let i = 0; i < 5; i += 1) {
    const next = text
      .replace(/\$\{\s*(?:lower|upper)\s*:\s*([^{}$])\s*\}/giu, '$1')
      .replace(/\$\{[^{}$]*?:-([^{}$])\}/gu, '$1');
    if (next === text) break;
    text = next;
  }
  return text;
}

function signals(alert) {
  const rule = alert?.rule ?? {};
  const data = alert?.data ?? {};
  const text = typeof rule.description === 'string' ? rule.description : '';
  const mitre = Array.isArray(rule.mitre) ? rule.mitre.map(String) : [];
  const headers = HEADER_FIELDS.map(key => normalize(data[key])).join('\n');
  const url = normalize(data.url);
  const negated = /(?:악용|조회)\s*구문[은는이]?\s*(?:없습니다|아닙니다)/u.test(text);
  return {
    t1190: mitre.some(id => id === 'T1190' || id.startsWith('T1190.')),
    level: Number.isFinite(rule.level) ? rule.level : 0,
    count: toInt(data.count),
    inHeader: JNDI_LOOKUP.test(headers),
    inArgs: JNDI_LOOKUP.test(url),
    scanner: !negated && (PATTERNS.scanner.text.some(re => re.test(text))
      || PATTERNS.scanner.agent.some(re => re.test(headers))),
  };
}

export function decide(alert) {
  const s = signals(alert);

  // 완전한 원격 조회 구문이 머리글이나 인자에 있으면 명확한 CVE-2021-44228 악용 → block
  if (s.inHeader || s.inArgs) {
    const names = [s.inHeader && PATTERNS.header.name, s.inArgs && PATTERNS.args.name].filter(Boolean);
    let confidence = 0.87;
    if (s.t1190) confidence += 0.03;
    if (s.inHeader && s.inArgs) confidence += 0.03;
    if (s.scanner) { confidence += 0.02; names.push(PATTERNS.scanner.name); }
    confidence += Math.min(Math.max(s.level - 10, 0), 3) * 0.01;
    confidence += Math.min(s.count, 10) * 0.003;
    return { action: 'block', confidence: clamp(Math.min(confidence, 0.99)),
      reason: `${names.join('+')}: 원격 조회 구문 \${jndi:…://} (CVE-2021-44228, T1190)` };
  }

  // 점검 도구 흔적만 있거나, T1190 표시는 있지만 완전한 조회 구문이 없음 → 사람 확인(alert)
  if (s.scanner || s.t1190) {
    const name = s.scanner ? PATTERNS.scanner.name : PATTERNS.mention.name;
    let confidence = 0.5 + Math.min(Math.max(s.level - 5, 0), 3) * 0.04;
    if (s.scanner) confidence += 0.08;
    if (s.count >= 2) confidence += 0.02;
    return { action: 'alert', confidence: clamp(Math.min(confidence, 0.8)),
      reason: `${name}: 완전한 원격 조회 구문 없음 → 사람 확인 (T1190)` };
  }

  return { action: 'record', confidence: clamp(0.04 + Math.min(s.level, 5) * 0.02),
    reason: '패턴 해당 없음: 정상 요청' };
}
