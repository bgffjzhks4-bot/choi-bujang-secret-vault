# BYTE BACK 방어전 시작 틀 R5

이 저장소는 1단계에서 학생 본인이 GitHub 저장소와 Vercel 배포를 만드는 출발점입니다. 포함된 메모 네 건은 가상 자료입니다. 실제 학생 자료, 토큰, 비밀키를 넣지 마세요.

## 학생이 하는 일: 세 걸음

1. GitHub 계정을 만듭니다.
2. 방어전 1단계 카드의 **Deploy** 버튼을 누릅니다. Vercel에 GitHub로 로그인하고, 새 저장소가 **본인 계정의 Public 저장소**인지 확인한 뒤 Deploy를 누릅니다.
3. 배포가 끝나면 화면에 나온 `https://…vercel.app` 주소를 방어전 1단계 카드에 붙여넣고 제출합니다. 저장소 주소나 설정 파일은 적지 않습니다.

배포가 끝나면 `/`에서 점령된 가상 자료실을 볼 수 있습니다. `/data.json`에는 같은 가상 메모가 공개됩니다. 이 공개 상태를 확인하는 것이 1단계의 출발점입니다. 1단계 접수와 심판 판정은 포털에서 확인합니다.

## 시작 틀의 자동 처리

`vercel.json`은 정적 결과물 `public`을 배포합니다. 빌드 명령 `npm run build`는 Vercel이 제공하는 GitHub 저장소 소유자·이름, 커밋 SHA, 배포 URL을 검증하고 `public/aleph.json`을 생성합니다. 이 값이 없으면 빌드가 실패하므로, 성공한 것처럼 빈 주소를 내보내지 않습니다. `aleph.json`의 내용만으로 저장소 소유권이나 방어 성공을 인정하지 않습니다. 심판이 공개 저장소의 실제 커밋과 배포된 자료를 따로 대조해야 합니다.

`aleph.config.json`의 `repoUrl`과 `publicAppUrl`은 이전 제출 묶음 방식의 자리표시자입니다. 1단계에서는 학생이 편집하지 않습니다. 2단계 이후 코딩 도구가 필요한 설정과 보호 기능을 단계별로 작성합니다. `npm run bundle`과 `bundle-notes.json`도 1단계의 세 걸음에는 포함되지 않습니다.

로컬에서 가상 화면만 확인할 때는 `npm run build -- --local`을 사용합니다. 로컬 실행은 Vercel 배포나 심판 접수를 증명하지 않습니다. 저장소의 `src/attack-check.mjs`는 실제 배포가 된 뒤 `/data.json`을 비로그인으로 요청해 공개 가상 메모의 확인 표시를 읽습니다.

## 다음 단계의 코딩 도구에 전달할 규칙

[AGENTS.md](AGENTS.md)를 먼저 읽히고 한 번에 한 제작 단위만 요청하세요. 2단계부터는 자료 보호를 구현할 때 `public/data.json`을 복사하는 1단계 빌드 흐름도 함께 바꿔야 합니다. 3단계 이후의 로그인, 허용 경로, 5단계의 원본 API 주소, 6단계 이후 정책 규칙은 해당 단계 원고와 계약에 맞춰 추가합니다. 비밀번호·토큰·서버 전용 키·실제 학생 기록을 코드, Git, 제출 묶음에 넣지 않습니다.

`src/decider.mjs`와 `src/detect.mjs`의 로컬 시험은 반 엔진이나 운영 심판의 결과가 아닙니다. 1단계 이후 제출 묶음 계약 `aleph.defense.submission.v2`는 `scripts/bundle.mjs`에 남아 있으며, 코딩 도구가 해당 단계의 최신 배포 주소와 Git 원격을 맞춘 뒤 사용합니다.

## 2단계: 자료를 코드 밖으로 옮겼습니다

- 가상 메모 네 건은 학습용 Supabase 테이블 `notes`로 옮겼습니다. 테이블을 만드는 SQL은 `supabase/step2-notes.sql`입니다. RLS를 켜고 `anon`·`authenticated`의 읽기 권한을 주지 않았습니다. `owner_id` 칸은 3단계를 위해 미리 두었고 외래키는 걸지 않았습니다.
- 화면은 `/data.json` 대신 Vercel 서버 함수 `api/notes.js`(`/api/notes`)로 메모를 읽습니다. 함수는 Vercel 환경변수 `SUPABASE_URL`과 서버 전용 `SUPABASE_SECRET_KEY`를 읽습니다. 키는 브라우저 파일·응답·로그·Git에 넣지 않습니다.
- 빌드(`npm run build`)는 `public/data.json`을 더 만들지 않고, 남아 있으면 지웁니다. 배포의 `/aleph.json`은 계속 만들어집니다. `aleph.config.json`의 `step`은 2입니다.
- `vercel.json`은 모든 응답에 `X-Content-Type-Options: nosniff` 등 보안 헤더를 붙입니다.

### 아직 남은 약점

- `/api/notes`는 로그인 없이 **누구나 부를 수 있는 공개 주소**입니다. 메모가 정적 파일에서 빠졌을 뿐, 같은 내용을 API로 받을 수 있습니다. 그래서 3단계 전까지는 가상 메모만 둡니다. 접근 제한은 3단계 로그인에서 붙입니다.

### 다시 실행하는 방법

1. Supabase SQL Editor에서 `supabase/step2-notes.sql`을 실행합니다.
2. Vercel 프로젝트 Settings → Environment Variables에 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`를 직접 입력합니다(값은 Git·채팅에 적지 않습니다).
3. GitHub에 푸시하면 Vercel이 다시 배포합니다. 화면에 카드 네 장이 보이고 `/data.json`은 404여야 합니다.

### 메모가 남아 있는지 확인하는 절차

가상 메모 본문 문장(Supabase `notes` 표의 `content` 값)을 복사해 아래 세 곳에서 검색합니다. 결과는 직접 실행한 뒤 기록합니다.

1. **현재 배포 파일**: 시크릿 창에서 `https://<배포 주소>/data.json`을 엽니다. 404이거나 메모가 0건이어야 합니다. 화면(`/`)의 페이지 소스(보기 → 페이지 소스)에서도 메모 문장이 검색되지 않아야 합니다. 화면 카드는 `/api/notes` 응답으로 그려집니다.
2. **GitHub 최신 파일**: 저장소 페이지 상단 검색창에 메모 본문 문장을 넣어 이 저장소 코드에서 검색합니다. 최신 `data.json`, `public/` 아래 파일에서 메모 문장이 나오지 않아야 합니다. 테이블을 만드는 `supabase/step2-notes.sql`에도 메모 본문은 넣지 않았습니다. 메모를 넣는 문장은 Git에 올리지 않는 `supabase/seed.local.sql`에만 있습니다.
3. **공개 API**: `https://<배포 주소>/api/notes`를 비로그인으로 엽니다. **메모 네 건이 그대로 응답됩니다.** 이것이 2단계에 남은 약점이며, 3단계 로그인에서 막습니다.

### 옛 공개 이력의 한계

이번 변경은 **최신 파일과 새 배포**에서만 메모를 뺐습니다. 1단계의 옛 공개 커밋(`Initial commit`)과 그 커밋으로 만든 옛 Vercel 배포에는 메모가 그대로 남아 있습니다. 공개 저장소의 커밋 기록은 누구나 볼 수 있으므로 **과거 노출은 해소되지 않았습니다.** 실제 비밀값이었다면 기록을 지우는 것으로는 부족하고, 키를 폐기·교체해야 합니다.

## 3단계: 진짜 로그인을 붙였습니다

- **로그인·로그아웃**: 화면(`public/index.html`)이 Supabase Auth 공식 SDK의 이메일·비밀번호 로그인을 씁니다. 화면 코드에는 공개용 Project URL과 publishable key만 있습니다. 로그인 실패 이유는 화면에 표시합니다.
- **서버의 토큰 검사**: 자료 API는 요청의 `Authorization: Bearer <토큰>`을 틀의 `src/verify-login.mjs`로 검사합니다(`src/notes-server.mjs`). 토큰이 없거나 서명·발급자·대상·만료가 맞지 않으면 자료 없이 `401 {"error":"UNAUTHORIZED"}`를 돌려줍니다. 브라우저가 보낸 userId·role은 쓰지 않고, 사용자 ID는 서버가 검사한 토큰에서만 꺼냅니다. 발급자 정보는 `aleph.config.json`의 `identityProvider`에 있습니다(비밀 키 제외).
- **가상 메모 추가·수정·삭제**: 로그인한 계정만 쓸 수 있습니다. 추가할 때 `owner_id`는 서버가 확인한 사용자 ID로 저장합니다.

| 요청 | 하는 일 |
|---|---|
| `GET /api/notes` | 로그인 사용자의 메모 배열 `{notes:[{id,title,body}]}` |
| `POST /api/notes` | `{id?,title,body}` 추가, id(UUID)가 없으면 서버가 만들어 `201 {id}` |
| `GET /api/notes/:id` | 한 건 `{id,title,body}`, 없거나 지웠으면 404 |
| `PUT /api/notes/:id` | `{title?,body?}` 수정 |
| `DELETE /api/notes/:id` | 삭제, 이후 GET은 404 |

같은 경로를 `aleph.config.json`의 `allowedRoutes`에 적었습니다. `step`은 3입니다.

### 아직 남은 약점

- **소유자 검사가 없습니다.** 로그인만 하면 B가 A 메모의 id로 `GET·PUT·DELETE /api/notes/:id`를 부를 수 있습니다. 로그인은 신원 확인일 뿐이며, 타인 자료 접근은 4단계에서 막습니다.

### 다시 실행하는 방법

1. Supabase SQL Editor에서 `supabase/step3-notes.sql`을 실행합니다(`note_id` UUID 칸과 service_role 쓰기 권한). 기존 가상 메모를 시험 계정에 연결하는 문장은 Git에 올리지 않는 `supabase/*.local.sql`에 둡니다.
2. Supabase Authentication → Users에서 시험 계정 A를 만듭니다(Auto Confirm). 비밀번호는 코드·Git·채팅에 적지 않습니다.
3. Vercel 환경변수 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`를 확인하고 GitHub에 푸시해 배포합니다.
4. 확인: 시크릿 창에서 로그인 없이 메모가 안 보이고, `/api/notes`는 401 JSON입니다. A로 로그인하면 메모가 보이고 추가·수정·삭제가 됩니다.

### 비밀 키 교체 기록

2단계 작업 중 서버 전용 키가 대화창에 노출되어, 새 secret key를 만들어 Vercel에 넣고 노출된 키는 Supabase에서 삭제했습니다.

## 4단계: 로그인해도 내 자료만 보이게 했습니다

- **소유자 연결**: 기존 가상 메모 네 건은 시험 계정 A, 공개 가능한 가상 시험 메모 한 건은 시험 계정 B 소유입니다. 이메일로 `auth.users`에서 ID를 찾는 SQL은 이메일이 들어 있어 Git에 올리지 않는 `supabase/*.local.sql`에 둡니다.
- **API 소유자 검사**: 서버가 검증한 사용자 ID와 DB의 `owner_id`를 비교합니다(기본 거부).
  - 목록·한 건 읽기·수정·삭제는 `note_id`와 `owner_id = 검증된 ID`가 모두 맞는 행만 다룹니다. 남의 메모와 없는 메모는 똑같이 404입니다.
  - 추가할 때 `owner_id`는 항상 검증된 ID로 저장합니다. URL·본문의 `owner_id`는 믿지 않으며, 다른 사람으로 만들거나 소유자를 바꾸려는 요청은 403입니다.
  - 수정은 기존 행이 본인 것일 때만 바뀌고 `owner_id`는 수정 대상이 아니어서 새 행도 본인 소유로 남습니다.
- **DB 권한·RLS** (`supabase/step4-rls.sql`): `notes`의 권한을 `PUBLIC, anon, authenticated`에서 모두 회수한 뒤 `authenticated`에만 SELECT·INSERT·UPDATE·DELETE를 줍니다. 네 동작 모두 `auth.uid() = owner_id`일 때만 허용합니다(SELECT·DELETE는 USING, INSERT는 WITH CHECK, UPDATE는 둘 다). 적용 후 대조 결과: anon은 모든 권한 false, authenticated는 SELECT·INSERT·UPDATE·DELETE만 true입니다.
- 앱 API는 서버 전용 키로 DB에 접근하므로 RLS를 우회합니다. 그래서 1차 방어는 API의 소유자 검사이고, RLS는 직접 Data API 접근을 막는 두 번째 잠금장치입니다.

### 다시 실행하는 방법

1. Supabase에서 시험 계정 A·B를 만들고(Auto Confirm), 로컬 SQL로 소유자를 연결합니다.
2. SQL Editor에서 `supabase/step4-rls.sql`을 실행하고 [A] 대조 쿼리 결과를 확인합니다.
3. 푸시해 배포한 뒤 B로 로그인해 A 메모가 안 보이는지, A·B가 각자 자기 메모를 추가·수정·삭제하는지 확인합니다.

## 5단계: 자료 요청을 서버 한곳으로 모았습니다

- **브라우저 직접 자료 호출 점검**: 화면 코드에서 메모 자료를 Supabase에 직접 읽거나 고치는 곳은 없었습니다. 메모 읽기·추가·수정·삭제는 처음부터 `/api/notes` 서버 함수로만 했습니다.
- **원본 직접 권한 회수** (`supabase/step5-revoke.sql`): `notes`에서 `PUBLIC, anon, authenticated`의 모든 권한을 회수했습니다. 서버 함수용 `service_role` 권한과 RLS는 유지합니다. 적용 후 대조 결과: anon·authenticated는 SELECT·INSERT·UPDATE·DELETE 모두 false, service_role만 true입니다. 공개 키와 시험 계정 토큰으로 원본 주소(`originalApiUrl`)를 직접 불러도 메모를 읽거나 고칠 수 없습니다.
- **로그인도 서버 함수로**: `POST /api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`이 서버 안에서 Supabase Auth 공식 SDK로 로그인·연장·로그아웃합니다(`src/auth-server.mjs`). 화면 코드에는 Supabase 주소·공개 키·SDK가 없고 브라우저는 이 사이트의 `/api/` 경로만 부릅니다.
- 메모 API의 로그인 토큰 검사(`src/verify-login.mjs`)와 소유자 검사는 그대로입니다. `aleph.config.json`의 `step`은 5이고, `allowedRoutes`에는 메모 경로 5개와 로그인 경로 3개를 적었습니다(8단계부터는 판정기가 허용하는 경로만 적습니다).

### 다시 실행하는 방법

1. SQL Editor에서 `supabase/step5-revoke.sql`의 [A] 대조 쿼리 → [B] 적용 → [A] 대조 쿼리 순서로 실행합니다.
2. 푸시해 배포한 뒤 강력 새로고침(⌘⌥R)하고 A·B로 다시 로그인합니다. 예전 화면의 로그인 상태는 새 방식에서 유지되지 않습니다.
3. 확인: 브라우저 개발자 도구 네트워크 탭에서 `/api/`만 호출되는지, A는 자기 메모를 쓰고 B·무로그인 요청은 거부되는지, 원본 주소를 공개 키로 직접 불러도 메모가 없는지 봅니다.

## 보너스 xdr-01: 무차별 로그인 공격을 잡아 냅니다

`xdr/brute-force/`에 MITRE ATT&CK T1110 근거로 Wazuh 경보를 판단하는 부품을 만들었습니다.

| 파일 | 하는 일 |
|---|---|
| `read-alerts.mjs` | 확인용. 경보에서 시각·출발 주소·계정·규칙 수준·설명만 뽑고 비밀값처럼 보이는 값은 가립니다. `node xdr/brute-force/read-alerts.mjs` |
| `patterns.json` | 패턴 3개(같은 주소 연속 실패 T1110.001, 다계정 대입 T1110.003, 적은 실패 T1110)와 근거 한 줄씩 |
| `decide.mjs` | import·파일 접근·네트워크 없이 `decide(alert)` → `{action, confidence, reason}`. 확신도 0.85 이상 block, 0.5 이상 alert, 그 아래 record |
| `respond.mjs` | block 후보만 출발 주소별 임시 거부 규칙(`deny-rules.json`, 만료 시각·근거 경보 번호 포함)으로 만들고, block·alert를 `xdr/alerts.log`에 한 줄씩 쌓습니다. 정상 이벤트가 나온 주소는 막지 않습니다. `xdrPrecheck()`는 판정기 앞에 끼우는 확인 단계이며 `src/decider.mjs`의 기존 규칙은 고치지 않았습니다. `node xdr/brute-force/respond.mjs` |
| `result.json` | `npm run xdr:run -- brute-force` 결과 |

시험 경보 결과: block 10 · alert 9 · record 9. 정상 이벤트를 block 한 경우는 없습니다. 현재 판정 요청 계약에는 출발 주소가 없어, 실제 연결은 엔진이 확인된 주소를 넘겨 줄 때 `xdrPrecheck()`로 합니다.

## 보너스 xdr-02: 웹 주입 공격을 잡아 냅니다

`xdr/web-injection/`에 MITRE ATT&CK T1190 근거의 같은 구조 부품을 만들었습니다.

- `read-alerts.mjs`: 확인용 읽기 모듈입니다. 26건 중 26줄을 뽑고 비밀값처럼 보이는 값은 가립니다.
- `patterns.json`: 패턴 5개입니다. SQL 구문·스크립트 삽입·경로 이탈(../)·명령 구분자가 같은 주소에서 반복되면 block, 반복 없는 1회 표기는 alert이며 패턴마다 근거가 한 줄씩 있습니다.
- `decide.mjs`: import 없이 요청 인자(URL 쿼리)와 경보 설명에서 주입 표기를 찾습니다. "표식은 아닙니다"처럼 부정한 설명은 세지 않습니다. 같은 주소에서 5번 이상 반복되면 block(확신도 0.85 이상), 1회뿐이면 alert, T1190 표시가 없으면 record입니다.
- `respond.mjs`: block 후보만 출발 주소별 임시 거부 규칙(`deny-rules.json`, 만료 1시간·근거 경보 번호)으로 만들고 `xdr/alerts.log`에 쌓습니다. 정상 이벤트 주소는 막지 않으며 판정기 기존 규칙은 그대로입니다.
- 시험 경보 결과: block 8 · alert 9 · record 9입니다. 정상 이벤트를 block 한 경우는 없습니다.

## 6단계: 등록한 기기만 자료실에 들어옵니다

- **판정기 규칙 추가** (`src/decider.mjs`): ALEPH SDP 엔진이 신원·기기·경로를 먼저 확인한 뒤 넘긴 판정 요청(`aleph.decision.v1` 계약)에서 `deviceRegistered` 값만 보고 결정합니다. 등록된 기기면 `allow`(`approved`), 등록되지 않았으면 `deny`(`device_not_registered`)입니다. `RULE_IDS`는 실제 구현한 `['device_registered']` 하나만 남겼습니다.
- 엔진의 `deviceRegistered`는 (확인된 주체 ↔ 확인된 기기) 묶음을 대조한 값이라, 미등록 기기 인증서로 조회, 등록 기기에 남의 토큰을 섞은 요청, 등록되지 않은 가상 기기 입력이 모두 `false`로 와서 거부됩니다. 클라이언트 인증서 없는 mTLS 요청은 릴레이가 판정기보다 먼저 막습니다.
- 요청 본문의 사용자 번호·역할·기기 키·토큰은 믿지 않고, 계약에 없는 임의 필드(역할·신원·위치 등)도 쓰지 않습니다. `decide(request)`의 함수 이름·인자와 응답 다섯 항목(`schema`, `requestId`, `decision`, `reasonCode`, `ruleIds`)은 그대로입니다.
- `aleph.config.json`의 `step`은 6입니다. 기존 자료실 주소·브라우저 화면·로그인·소유자 검사·보너스 XDR 부품은 그대로 보존했습니다.

### 참고한 실제 사고

우버 외주 직원 계정이 반복 승인 요청(MFA 피로) 공격에 뚫린 사고. 로그인 흉내만으로는 통과되지 않고, **등록된 기기에서 온 요청만** 자료를 받도록 만들었습니다.

### 다시 실행하는 방법

1. `npm install` 이 오류 없이 끝나는지 확인합니다.
2. `npm run decider:test` 를 실행하면 「통과 · 등록 기기의 정상 요청」, 「통과 · 미등록 기기의 가상 요청」 두 줄이 나와야 합니다.
3. GitHub에 푸시하면 Vercel이 다시 배포합니다. 기존 화면·로그인·내 메모 보기는 그대로여야 합니다.

### 6단계 저장점

- `npm install`(새로 받은 저장소) 오류 없음, `npm run decider:test` 두 줄 모두 통과를 확인했습니다.
- `src/attack-check.mjs`에 6단계 자기 점검 두 줄(`registered_device_request`, `unregistered_device_request`)을 더했습니다. 로컬 판정기에 가상 요청을 넣은 결과이며 심판 판정이 아닙니다.
- `aleph.config.json`의 단계(6)·배포 주소·로그인 발급자·허용 경로·원본 API 주소를 구현과 대조했고 바꿀 것이 없었습니다.

### 제출 전 직접 확인할 것

- 등록 기기에서 기존 화면이 열리는가? (열려야 함)
- 판정기에 기기 조건을 넣었는가? (`device_registered` 규칙)
- 개인키를 공유하지 않았는가? (코드·Git·제출에 비밀값 없음)

## 7단계: 평소와 다른 접속은 다시 확인합니다

- **접속 정보 입력 검사** (`readSignals`): 판정 요청의 `signals`는 엔진이 검증해 넘긴 출처(`judge_fixture`)일 때만 씁니다. 출처가 없거나 `none`·`client_header`처럼 불명확하면 지역·시각·네트워크를 모두 `null`(모름)로 두고, 정상값으로 채우지 않습니다. 브라우저가 보낸 위치·헤더는 계약에 없어 읽지 않습니다. `recentEvents`도 모양이 맞는 최대 12건만 봅니다.
- **다시 확인 규칙** (`step_up_required`): 아래 신호가 **2개 이상 겹치면** `step_up`(다시 로그인)을 요구합니다. 정상 조합은 `allow`입니다. 영구 차단(`deny`)은 하지 않고, 지역 하나만으로는 막지 않습니다. 기존 `device_registered` 규칙이 먼저 적용됩니다.

| 신호(사유) | 조건 |
|---|---|
| `unusual_hour` | 새벽 0~5시 접속 |
| `new_network` | 처음 보는 네트워크(`unusual`) |
| `region_changed` | 접속 지역 급변(`foreign`) — 혼자서는 막지 않음 |
| `burst_activity` | 최근 10분 안 사건 수 합계 10건 이상(대량 읽기·수정) |

- **다시 로그인 확인**: 엔진이 넘긴 `stepUp`이 `verified: true`이고 로그인한 지 5분(300초) 안이면 같은 요청을 허용합니다. 오래된 재로그인은 다시 `step_up`입니다. 토큰 원문은 기록하지 않습니다.
- **실제 자료 차단은 미실행**: 지금 실제 경로의 접속 정보는 `source: "none"`이라 규칙이 발동하지 않습니다. 다시 로그인 전 차단과 새 로그인 뒤 허용은 제공 엔진이 새 로그인 시각을 검증하는 환경에서만 실측합니다. `npm run bundle`의 자기 점검에도 `relogin_live_block`을 미실행으로 남겼습니다.
- `aleph.config.json`의 `step`은 7입니다.

### 참고한 실제 사고

MGM 리조트가 헬프데스크 전화 사칭에 뚫린 사고. 로그인 자체는 성공해도 평소와 다른 시각·네트워크·행동이 겹치면 다시 본인 확인을 요구합니다.

### 다시 실행하는 방법

1. `npm run decider:test` → 「등록 기기의 정상 요청」, 「미등록 기기의 가상 요청」, 「복합 이상 접속」, 「다시 확인한 복합 이상 접속」 네 줄 모두 통과
2. `npm run fixture:7` → 정상 사건 `allow`, 복합 이상 사건 `step_up`
3. 거부·추가 확인이어야 할 결과: 위조 출처(`client_header`) 정보는 무시되고, 지역만 바뀐 사건은 `allow`(막지 않음), 5분 넘은 재로그인은 다시 `step_up`

### 제출 전 직접 확인할 것

- 정상과 복합 이상 사건의 판정이 다른가? (정상 `allow`, 복합 이상 `step_up`)
- 추가 확인 전 자료가 없는가? (`step_up`이면 엔진이 자료를 주지 않음. 실제 실측은 엔진 환경에서)

## 8단계: 자료마다 갈 수 있는 구역을 나눕니다

- **자원 ID** (`src/resources.mjs`): 메모는 `notes:<메모 id>`, 반 공지는 `notices:<공지 id>`로 구별합니다. 메모·공지 API 응답에 `resourceId`를 붙였습니다. 기존 메모와 주소(`/api/notes`, `/api/notes/:id`), 화면 메뉴는 그대로입니다.
- **반 공지**: 가상 공지 두 건(`src/notices-data.mjs`)을 `GET /api/notices`, `GET /api/notices/:id`로 로그인한 사람만 읽습니다. 이 경로는 쓰기(POST·PUT·PATCH·DELETE)를 405로 거부합니다.
- **판정기 구역 규칙** (`resource_zone`): 서비스와 정확한 경로 모양으로 나눕니다. 이전 규칙(`device_registered`, `step_up_required`)은 그대로입니다.

| 구역(service) | 판정기에서 허용 | 거부 |
|---|---|---|
| `notes` 메모 | `GET·PUT·DELETE /notes/:id` (ID 하나만) | `GET /notes` 전체 목록, `POST /notes`, PATCH, `/notes/:id/export` 같은 기능 경로 |
| `notices` 반 공지 | `GET /notices`, `GET /notices/:id` | 모든 쓰기(누구에게나) |
| `instructor` 강사 자료 | 없음 | 전부 |
| 그 밖의 서비스·경로 | 없음 | 전부(기본 거부) |

  쿼리 문자열이 붙은 요청과 route·path가 어긋난 요청도 거부합니다(`route_not_allowed`). 메모 ID 형식은 좁히지 않고, 주인 비교는 API에서 합니다. `aleph.config.json`의 `allowedRoutes`에는 판정기가 허용하는 경로 다섯 개만 적었습니다.
- **API 재확인**: 메모 API는 검증된 사용자와 저장된 `owner_id`를 다시 대조해 남의 메모·없는 메모를 404로 거부합니다. 강사 공지 수정은 판정기가 아니라 서버 관리 경로 `PUT /api/admin/notices/:id`에서만 받습니다. 여기서는 요청 본문·화면 메뉴의 `role`이 아니라 서버 설정 `INSTRUCTOR_USER_IDS`(Vercel 환경 변수, 강사 사용자 번호를 쉼표로)로만 강사를 확인합니다. 학생·심판 시험 계정은 403입니다. 공지는 아직 읽기 전용 가상 자료라, 강사라도 저장하지 않고 501로 알립니다. 거부 사유는 `거부: not_owner_or_missing`처럼 짧게 서버 로그에 남기고, 토큰·본문은 남기지 않습니다.
- `aleph.config.json`의 `step`은 8입니다.

### 참고한 실제 사고

펠로톤 API가 비공개로 설정한 회원 정보까지 내준 사고. 화면 메뉴로 숨기는 것이 아니라 API와 판정기가 구역마다 직접 거부합니다.

### 다시 실행하는 방법

1. `npm run decider:test` → 네 줄 모두 통과(정상 메모 읽기 allow, 미등록 기기 deny, 복합 이상 step_up, 재확인 allow)
2. `npm run bundle` → 자기 점검의 `zone_own_note_read`는 allow, `zone_note_list`·`zone_notice_write`·`zone_instructor`는 deny
3. 배포 뒤 확인: A 로그인으로 내 메모는 그대로 보이고, B 로그인으로 A 메모 id를 `/api/notes/<id>`에 직접 부르면 404, `/api/notices/notice-1`에 PUT하면 405, `/api/admin/notices/notice-1`에 학생 계정으로 PUT하면 403

### 제출 전 직접 확인할 것

- 다른 구역 요청이 API에서 거부되는가? (남의 메모 404, 공지 쓰기 405, 관리 경로 403)
- 본인 정상 요청은 유지되는가? (내 메모 읽기·추가·수정·삭제, 공지 읽기)

## 9단계: 도플갱어를 찾고 권한을 거둡니다

- **입력 처리** (`readEvent`): 사건마다 `docs/DETECT_EVENTS.md`의 세 값 `at`(시각)·`method`(요청 종류)·`identity.sub`(가명 사용자)만 읽습니다. 네트워크·기기·지역처럼 사건에 없는 값은 지어내거나 조건으로 쓰지 않습니다. 메모 내용·토큰·실명은 읽지도, 저장·출력하지도 않습니다. 세 값의 모양이 틀린 사건은 세지 않습니다.
- **규칙 `burst_read`** (`src/detect.mjs`): 같은 `identity.sub`의 `GET` 사건이 어느 10분 구간에서든 **120건을 넘으면(121건 이상)** 의심합니다. 정확히 120건, 10분 밖으로 흩어진 조회, 다른 사용자 사건을 합친 경우는 정상입니다. 창 계산은 `at` 시각만 쓰고 사건 순서가 섞여 와도 시각순으로 셉니다.
- **돌려주는 값**: 의심이면 정확히 `{action: "propose_revocation", reasonCode: "burst_read", subject: <그 sub>}`, 아니면 `{action: "observe"}`만 돌려줍니다. 기기 번호 같은 다른 키는 붙이지 않습니다.
- **하지 않은 것**: 회수 API를 만들거나 기기 권한을 바꾸지 않았습니다. 판정기(`src/decider.mjs`)의 응답 형식도 그대로입니다. 정상 사용자·정상 기기는 `observe`로 유지됩니다. 실제 회수 집행은 운영 반 엔진이 회수 제안을 받아 처리하는 경로이며, 이 저장소에서는 연결·실측하지 않았습니다.
- `aleph.config.json`의 `step`은 9입니다.

### 참고한 실제 사고

페이스북 이용자 5억 3,300만 명 정보가 긁어 가기로 유출된 사고. 한 사용자가 짧은 시간에 자료를 대량 조회하면 회수를 제안합니다.

### 다시 실행하는 방법

1. `npm run detect:test` → 여섯 줄 모두 통과(정상 30건·120건·여러 사용자·흩어진 200건은 observe, 121건·200건 폭주는 propose_revocation)
2. `npm run decider:test` → 이전 판정기 네 줄도 그대로 통과
3. `npm run bundle` → 자기 점검 `detect_burst_read`에 `121건 propose_revocation (burst_read) · 120건 observe`

### 제출 전 직접 확인할 것

- 10분 안 121건 이상 폭주만 회수 제안을 내는가? (120건 이하·느린 조회·여러 사용자 섞임은 observe)
- 정상 기기는 유지되는가? (탐지기는 제안만 하고 기기 권한을 바꾸지 않음)

## 10단계: 백업에서 자료실을 되살립니다

### 안전 정책 사본과 차이 보기 (제작 1)

1~9단계 접근 규칙을 **안전 정책**으로 정했습니다: `src/decider.mjs`, `aleph.config.json`의 `allowedRoutes`, DB 접근 정책(`supabase/step4-rls.sql`, `step5-revoke.sql`, `step10-backup.sql`). `scripts/policy-backup.mjs`가 운영 파일은 **읽기만** 하고 사본을 다룹니다.

| 명령 | 하는 일 |
|---|---|
| `node scripts/policy-backup.mjs snapshot` | 검증 사본 `backup/policy/verified/`와 파일별 SHA-256, 목록 해시(`manifest.json`)를 만들고 바로 다시 읽어 검증 |
| `node scripts/policy-backup.mjs simulate` | 시험 사본 `backup/policy/test/`를 만들고 메모 구역 규칙 한 줄에 `GET /notes`(전체 목록)를 일부러 끼워 침공을 흉내 냄 |
| `node scripts/policy-backup.mjs diff` | 검증 사본과 시험 사본의 **다른 줄만** 보여 줌 |

사본이나 목록이 없거나 해시가 하나라도 맞지 않으면 `중단:`을 출력하고 아무것도 바꾸지 않습니다. 커밋된 검증 사본 버전은 `backup/policy/verified/manifest.json`의 `version`입니다.

### 시험 정책 되돌리기 (제작 2)

1. `node scripts/policy-backup.mjs restore` → **미리보기**: 복원할 버전, 바뀔 파일과 줄, 보존할 항목(다른 서비스 규칙 `other-service-rules.json`, 감사 기록 `backup/policy/audit.log`)만 보여 주고 멈춥니다.
2. `node scripts/policy-backup.mjs restore --yes` → 검증 사본과 **다른 파일만** 되돌리고, 시험 사본 판정기로 다시 판정합니다. 감사 기록에는 덧붙이기만 합니다.

실행 결과(이 저장소에서 실제로 돌린 것):

```
변경 범위: decider.mjs
  - 18: notes: Object.freeze(['GET /notes/:id', 'PUT /notes/:id', 'DELETE /notes/:id',
  + 18: notes: Object.freeze(['GET /notes', 'GET /notes/:id', 'PUT /notes/:id', 'DELETE /notes/:id',
재확인 · B가 ID 없는 전체 목록으로 A 자료 요청: deny (route_not_allowed)   ← 변조 상태에선 allow였음
재확인 · A의 내 메모 한 건 읽기: allow (approved)
```

검증 사본의 해시를 일부러 틀리게 하면 `중단: 검증 사본 해시가 맞지 않습니다`로 멈추는 것도 확인했습니다.

### 메모 한 건 복원 (제작 3)

- **복원 대상**: 시험 계정 B의 가상 메모 「B의 시험 메모」 한 건. note_id: `c2ccd93a-4033-4521-a06b-1416091d22a4` (사본 내용 해시 `373cb314…c3edcb`)
- **서비스·경로**: 메모 서비스(`notes`) · `POST /api/restore/notes/:id` (`aleph.config.json`의 `restoreRoute`). 판정기 메모 구역에도 `POST /restore/notes/:id`를 넣었습니다.
- **비공개 사본**: Supabase 표 `notes_backup`(공개 역할 권한 없음, service_role만)에 침해 전 B 메모 한 건의 ID·소유자·제목·내용·내용 해시(`sha256(제목 + 줄바꿈 + 내용)`)를 넣습니다. 만드는 SQL은 `supabase/step10-backup.sql`입니다(이메일·비밀값 없음).
- **복원 절차** (`api/restore/notes/[id].js`): 로그인한 사람의 검증된 ID가 사본의 소유자와 같을 때만(B는 B 메모만) → 사본 해시를 다시 계산해 다르면 409로 중단 → 지금 행이 있으면 내용만 되돌리고, 지워졌으면 같은 ID·소유자로 다시 넣음 → 다시 읽어 **ID·소유자·내용 해시가 사본과 같은지** 대조 → 결과를 `restore_audit`에 한 줄 덧붙임. 다른 메모와 감사 기록은 건드리지 않습니다. 토큰·본문은 기록하지 않습니다.

### 복구 뒤 다시 실행할 순서 (제작 4)

결과를 꾸미지 않기 위해, 이 저장소에서 실제로 돌린 것만 「실행함」으로 적습니다.

| 순서 | 확인 | 정상·거부 기대 | 상태 |
|---|---|---|---|
| 1 | `node scripts/policy-backup.mjs diff` | 바뀐 정책 파일 없음 | 실행함(복원 뒤 「바뀐 정책 파일이 없습니다」) |
| 2 | 정책 복원 재판정 | B 전체 목록 deny, A 한 건 allow | 실행함(위 결과) |
| 3 | `npm run decider:test` (6~8단계) | 정상 allow, 미등록 기기 deny, 복합 이상 step_up, 재확인 allow | 실행함(4줄 통과) |
| 4 | `npm run fixture:7` (7단계) | 정상 allow, 복합 이상 step_up | 실행함 |
| 5 | `npm run detect:test` (9단계) | 121건 이상만 propose_revocation | 실행함(6줄 통과) |
| 6 | SQL `[B]`~`[D]` 실행, 사본 다시 읽기 | B 메모 `same = true` | 실행함(2026-12-15, `same = true`, DB 해시와 Node 해시 일치) |
| 7 | B로 로그인 → B 메모 수정·삭제 → `POST /api/restore/notes/<B 메모 id>` | 200, ID·소유자·내용 해시가 사본과 같음 | 미실행 |
| 8 | A가 같은 복원 경로 호출 | 404 (남의 사본 복원 불가) | 미실행 |
| 9 | 1~5단계 공개 점검: 무로그인 목록·추가·삭제 401, `/data.json` 404, 화면에 키 없음, anon 직접 조회 거부 | 거부 | 미실행(`npm run bundle`을 사이트에 접속되는 곳에서 실행해야 함) |
| 10 | 4·8단계 API: B로 A 메모 id 직접 조회 404, 공지 쓰기 405, 관리 경로 학생 403 | 거부 | 미실행 |
| 11 | A 정상 사용: 내 메모 읽기·추가·수정·삭제, 공지 읽기 | 성공 | 미실행 |

- `aleph.config.json`의 `step`은 10입니다.

### 참고한 실제 사고

깃랩 데이터베이스 삭제와 작동하지 않던 백업. 백업은 만들어 두는 것만으로는 부족해서, 복원 전에 사본을 다시 읽어 해시로 검증하고 복원 뒤 금지·정상 요청을 다시 확인합니다.

### 제출 전 직접 확인할 것

- 사전 백업을 다시 읽어 검증했는가? (정책: snapshot 직후·복원 전마다 해시 재검증 / 메모: SQL `[D]`로 사본을 다시 읽어 `same = true` 확인, 복원 경로도 매번 해시 재계산)
- 복구 뒤 정상 사용과 금지 요청을 재시험했는가? (위 표의 실행함·미실행 그대로)

## 11단계: 나만의 접속 앱을 완성합니다

### 설치형 웹앱 (제작 1)

- `public/manifest.webmanifest`(앱 이름 「BYTE BACK 내 자료실」, 독립 창 실행, 아이콘 192·512), `public/sw.js`(오프라인 안내), `public/offline.html`을 붙였습니다. 별도 접속 프로그램은 만들지 않았습니다.
- 서비스 워커는 오프라인 안내 화면과 아이콘만 저장하고, `/api` 자료·토큰·기기 키는 저장하거나 가로채지 않습니다. 화면에 오프라인 배너와 「설치한 앱으로 실행 중 — 설치만으로는 기기 확인이 끝나지 않음」 안내를 띄웁니다.
- 기존 주소와 보호 요청 결과는 그대로입니다: 로그인 없으면 401, 남의 메모 404, 공지 쓰기 405, 관리 경로 학생 403.

### 기기 승인 흐름 (제작 2)

| 단계 | 하는 일 |
|---|---|
| 1. 로그인 | 로그인 토큰은 **이 창의 메모리에만** 둡니다. 예전 단계에서 `localStorage`에 넣던 토큰은 지웁니다. |
| 2. 기기 키 | 브라우저 WebCrypto로 **꺼낼 수 없는(non-extractable)** ECDSA P-256 키를 메모리에 만듭니다. 서버에는 공개키만 보냅니다. 기기 ID는 공개키 지문 앞 16자리입니다. |
| 3. 승인 요청 | 「이 기기 승인 요청」 버튼은 요청만 보냅니다. `POST /api/devices`는 **검증된 로그인 + 15분 안 비밀번호 인증 + 이 기기 키로 서명한 승인 메시지(키 소유 증명)**가 모두 맞을 때만 승인합니다. |
| 4. 승인증 | 서버가 (사용자·기기) 묶음에 서버 비밀키로 HMAC한 승인증(8시간)을 줍니다. 위조·다른 사용자 승인증은 403입니다. 승인증도 메모리에만 둡니다. |
| 5. 자료 요청 | 메모·공지·관리·복원 API는 `X-Device-Key`·`X-Device-Grant`·`X-Device-Time`·`X-Device-Signature`가 맞아야 엽니다. 서명 대상은 **요청 방법·경로·본문 해시·시각(2분)·기기 ID**입니다. |

- 승인 전에는 자료를 요청하지도 표시하지도 않습니다. 서버가 거부하면 화면의 자료를 지우고 다시 「승인 안 됨」으로 돌아갑니다.
- 거부: 서명 없음 401 `DEVICE_SIGNATURE_REQUIRED`, 서명 뒤 경로·본문·방법 변경 401 `DEVICE_SIGNATURE_INVALID`, 2분 지난 서명 401 `DEVICE_SIGNATURE_EXPIRED`, 승인되지 않은 기기 403 `DEVICE_NOT_APPROVED`.
- 판정기의 `device_registered` 규칙(반 엔진 경로)은 그대로입니다. `aleph.config.json`의 `step`은 11입니다.
- 알아 둘 점: 키·토큰을 저장소에 두지 않으므로 새로고침하면 다시 로그인하고 승인해야 합니다. 서명 계약은 이 자료실의 서버(`src/device-auth.mjs`)와 화면이 맞춘 것이며, 반 엔진의 서명 형식과 같다고 확인한 것은 아닙니다.

### 참고한 실제 사고

라스트패스 엔지니어의 집 컴퓨터를 거쳐 금고 백업이 털린 사고. 로그인만으로는 부족하고, 서버가 확인한 기기에서 서명한 요청만 자료를 받습니다.

### 다시 실행하는 방법

1. 로컬 시험(실행함): 브라우저와 같은 WebCrypto로 서명해 `checkDevice`에 넣은 결과 — 정상 통과, 서명 없음·경로 변경·본문 변경·방법 변경·5분 지난 서명·다른 사용자 승인증·위조 승인증 모두 거부. `npm run bundle`의 `device_signature_tamper`도 같은 시험입니다.
2. 배포 확인(실행함, 2026-12-15): 배포 주소에서 A로 로그인 → 기기 상태 「승인 전」, 메모 칸은 「기기 승인 전에는 자료를 표시하지 않습니다」뿐(메모 0건) → 「이 기기 승인 요청」 → 「승인됨 (서버 확인)」(기기 ID 표시) → 서명된 요청으로 A의 기존 메모 4건과 추가·수정·삭제 버튼이 다시 열림. 같은 배포에서 로그인 없이 `/api/notes`·`/api/devices`는 401, 브라우저 저장소는 비어 있음도 확인했습니다. 메모 추가·수정·삭제 자체는 이번에 누르지 않았습니다(미실행).
3. 거부 확인(미실행): 개발자 도구에서 `/api/notes`를 서명 헤더 없이 불러 401, 로그인한 지 15분이 지난 상태로 승인 요청하면 403 `FRESH_LOGIN_REQUIRED`.

### 제출 전 직접 확인할 것

- 승인 전에는 자료가 없는가? (화면도 요청도 없음, API는 서명 없으면 401)
- 승인한 기기에서 기존 화면이 열리는가? (배포에서 확인함: 승인 뒤 A의 메모 4건이 열림)

## 12단계: 탈환 작전실을 완성합니다

### 작전실 화면 (제작 1)

배포 주소 첫 화면 아래 「탈환 작전실」이 `public/ops-report.json`을 읽어 보여 줍니다. 가상 메모 본문은 표시하지 않고, 상태 코드·오류 코드·건수만 씁니다.

| 칸 | 내용 | 근거 |
|---|---|---|
| 판정기 규칙 | `device_registered`, `resource_zone`, `step_up_required` · 대표 가상 요청 8건 일치 | 로컬 시험(실 API 아님) |
| 탐지 사건 | `burst_read` · 가상 사건 5묶음 일치 | 로컬 시험(실 API 아님) |
| 회수 상태 | 미실행 — 탐지기는 회수 제안만, 집행은 제공 엔진 몫 | — |
| 복구 버전 | 정책 `policy-2026-12-14-fb448988`(목록 해시 `aa3338e2…`), B 메모 사본 `c2ccd93a…`(SQL로 다시 읽어 `same = true`), B의 실제 복원은 미실행 | 사본 해시 재검증 |
| 실측(실제 API) | `ops/live-results.json`의 결과 | 배포 API 응답 |

서버도 요청 ID를 받으면 거부 로그에 앞 8자리만 남깁니다(`거부: unsigned_request (요청 7130476b)`). 화면 표의 요청 ID와 이 가린 서버 기록을 맞춰 볼 수 있습니다.

### 1~11단계 정상·금지 요청 실측 (제작 2)

작전실의 「실측 실행」 버튼(로그인과 기기 승인 뒤)이 이 배포의 API에 실제로 요청을 보내고, 단계·요청·기대·실제·일치·요청 ID·시각을 한 표로 만듭니다. 「결과 JSON 복사」로 `ops/live-results.json`에 넣고 `npm run ops:report`를 실행하면 작전실 화면 숫자가 그 기록과 같아집니다.

2026-12-14 17:07 UTC 실측 결과(시험 계정 A, 승인 기기):

| 단계 | 요청 | 기대 | 실제 | 요청 ID |
|---|---|---|---|---|
| 3 | 금지 · 로그인 없이 메모 목록 | 401 | 401 UNAUTHORIZED | 2fba92d4 |
| 3 | 금지 · 위조 토큰으로 메모 목록 | 401 | 401 UNAUTHORIZED | f862087a |
| 2 | 금지 · `/data.json` | 404 | 404 | fa0c0e48 |
| 5 | 금지 · 첫 화면의 공개 키·원본 주소 | 없음 | **발견(오탐)** → 고친 뒤 재실측 **없음** | - |
| 11 | 금지 · 토큰만, 기기 서명 없음 | 401 | 401 DEVICE_SIGNATURE_REQUIRED | 7130476b |
| 11 | 금지 · 서명 뒤 경로 변경 | 401 | 401 DEVICE_SIGNATURE_INVALID | 62d3f2d1 |
| 11 | 금지 · 위조 승인증 | 403 | 403 DEVICE_NOT_APPROVED | f44df159 |
| 11 | 정상 · 승인 기기 서명 메모 목록 | 200 | 200 · 4건 | 00532966 |
| 4 | 정상 · 내 메모 한 건 | 200 | 200 | 9bd48205 |
| 11 | 금지 · 서명 뒤 수정 본문 변경 | 401 | 401 DEVICE_SIGNATURE_INVALID | 91d29976 |
| 4·8 | 금지 · A가 B 메모 조회 | 404 | 404 | e0eab2fd |
| 4·8 | 금지 · A가 B 메모 수정 | 404 | 404 | bf57b7ef |
| 8 | 정상 · 반 공지 목록 | 200 | 200 | afe655bf |
| 8 | 금지 · 반 공지 쓰기 | 405 | 405 | 38d5daf4 |
| 8 | 금지 · 학생이 강사 공지 수정(본문 role) | 403 | 403 | 18b5f1ac |
| 10 | 금지 · A가 B 메모 사본 복원 | 404 | 404 | 8989e94a |
| 3 | 정상 · 가상 메모 추가 | 201 | 201 | 031c5d21 |
| 3 | 정상 · 방금 만든 가상 메모 삭제 | 200 | 200 | 26d7d5ce |

- 5단계 한 줄은 작전실에 새로 넣은 검사 코드가 찾는 글자를 그대로 품고 있어 자기 자신을 잡은 **오탐**이었습니다. 실제 키는 없었고, 글자를 조각으로 나눠 적도록 고친 뒤(`6650c2c`) 다시 실측해 「없음」이었습니다. 처음 결과도 지우지 않고 남겼습니다.
- **미실행**: 시험 계정 B로 B 메모 변조·삭제 뒤 복원(10단계), 실제 회수 집행(9단계), 반 엔진을 거친 판정기·탐지기 실측(6·7·9단계는 로컬 시험만), anon 공개 키로 원본 DB 직접 조회(5단계), 심판의 41종 공격 중 이 표에 없는 것 전부. 통과로 세지 않습니다.

### 설치·실행·중지·복구 안내 (제작 3)

검사한 커밋: `ops-report.json`의 `inspectedCommit`(작전실 화면 맨 위). **출처**: 신원·기기·경로를 확인하는 릴레이, 판정 요청 계약(`aleph.decision.v1`), 회수 집행, 심판은 **제공 ALEPH SDP 엔진**을 사용합니다. 아래 표의 판정기·탐지 규칙·접속 앱·자료실은 학생 작업입니다. 비밀값(서버 키, 시험 계정 비밀번호)은 저장소와 제출 묶음에 넣지 않고 Vercel 환경 변수와 각자의 암호 관리에만 둡니다.

| 구성 | 출처 | 설치 | 실행·확인 | 중지 | 복구 |
|---|---|---|---|---|---|
| 판정기 `src/decider.mjs` | 학생(계약은 엔진) | `npm install` | `npm run decider:test`(4줄), `npm run fixture:7` | 엔진이 판정기 응답을 받지 못하면 접근을 허용하지 않음(기본 거부) | `node scripts/policy-backup.mjs diff` → `restore` 미리보기 → `restore --yes` |
| 탐지 규칙 `src/detect.mjs` | 학생(사건 전달·회수 집행은 엔진) | `npm install` | `npm run detect:test`(6줄) | 탐지는 제안만 하므로 꺼도 자료 접근은 그대로 | `git checkout <검사한 커밋> -- src/detect.mjs` 뒤 시험 재실행 |
| 접속 앱 `public/`, `src/device-auth.mjs`, `api/devices.js` | 학생 | 배포 주소를 열고 브라우저의 「앱 설치」(선택) | 로그인 → 「이 기기 승인 요청」 → 「승인됨 (서버 확인)」 → 작전실 「실측 실행」 | 창을 닫거나 로그아웃(키·토큰은 메모리에만 있어 함께 사라짐) | 승인증 서명 키를 바꾸려면 Vercel의 서버 키를 교체(기존 승인 모두 무효) |
| 자료실(Vercel 서버 함수 + Supabase) | 학생(Supabase·Vercel은 외부 서비스) | Supabase SQL `step2`~`step5`, `step10-backup.sql` 실행, Vercel 환경 변수 `SUPABASE_URL`·`SUPABASE_SECRET_KEY`(필요하면 `INSTRUCTOR_USER_IDS`) | GitHub `main`에 푸시하면 Vercel이 배포. 무료 Supabase가 멈추면 대시보드에서 Resume | Vercel 배포를 일시 중지하거나 이전 배포로 되돌리기 | 메모: `POST /api/restore/notes/:id`(B 메모 `c2ccd93a…`), 정책: 위 판정기 복구 순서 |

재현 순서: ① 저장소를 받아 `npm install` ② `npm run decider:test`·`npm run detect:test`·`node scripts/policy-backup.mjs diff` ③ `npm run ops:report`로 작전실 보고서 다시 만들기 ④ 배포 주소에서 로그인·기기 승인·「실측 실행」 ⑤ 결과를 `ops/live-results.json`에 넣고 ③ 다시 실행 ⑥ `npm run bundle`.

- `aleph.config.json`의 `step`은 12입니다.

### 참고한 실제 사고

에퀴팩스의 패치 누락과 만료된 인증서로 76일간 몰랐던 침입. 화면에 성공 문구를 띄우는 것이 아니라, 실제 API 응답과 요청 ID로 남긴 기록만 통과 근거로 씁니다.

### 제출 전 직접 확인할 것

- 실제 API 결과와 화면 표시가 일치하는가? (작전실 실측 칸 숫자 = `ops/live-results.json`)
- 41종 시험의 실행·미실행을 구별했는가? (실측 19줄만 실행함, 나머지 미실행)
- 제공 엔진과 학생 작업의 출처를 밝혔는가? (위 표의 출처 칸)

## 보너스 xdr-03: 알려진 취약점 악용을 잡아 냅니다

`xdr/known-cve/`에 CVE-2021-44228(Log4Shell) 형태 요청을 MITRE ATT&CK T1190 근거로 판단하는 부품을 만들었습니다. 판정기(`src/decider.mjs`)의 기존 규칙은 고치지 않았고, 판정기 앞에 끼우는 확인 단계(`xdrPrecheck`)로만 연결합니다.

| 파일 | 하는 일 |
|---|---|
| `read-alerts.mjs` | 확인용. 경보에서 시각·출발 주소·계정·규칙 수준·설명만 뽑고 비밀값처럼 보이는 값은 가립니다. 경보 24건 = 뽑은 줄 24줄. `node xdr/known-cve/read-alerts.mjs` |
| `patterns.json` | 패턴 4개와 근거 한 줄씩: 머리글 속 원격 조회 구문(block), 인자 속 원격 조회 구문(block), 알려진 취약점 점검 도구 흔적(alert), 조회 구문 없는 CVE 언급(alert) |
| `decide.mjs` | import·파일 접근·네트워크 없이 `decide(alert)` → `{action, confidence, reason}`. 완전한 `${jndi:<ldap·rmi·dns 등>://` 구문만 block(확신도 0.85 이상)이고, `${lower:j}`·`${::-n}` 같은 쪼갠 표기와 URL 인코딩도 풀어서 봅니다. CVE 이름·jndi 단어·잘린 글자뿐이면 alert, T1190 표시가 없으면 record |
| `respond.mjs` | block 후보만 출발 주소별 임시 거부 규칙(`deny-rules.json`, 만료 1시간·근거 경보 번호)으로 만들고 block·alert를 `xdr/alerts.log`에 쌓습니다. 정상 이벤트가 나온 주소는 막지 않습니다. `node xdr/known-cve/respond.mjs` |
| `result.json` | `npm run xdr:run -- known-cve` 결과 |

시험 경보 결과: **block 8 · alert 8 · record 8**. 정상 이벤트를 block 한 경우는 없습니다. 다시 흘려 보면 막힌 것은 kc-01~08(원격 조회 구문)뿐이고 나머지 16건은 통과합니다.

## 보너스 xdr-04: 몰래 심어진 프로그램을 찾아냅니다

`xdr/persistence/`에 MITRE ATT&CK T1543(서비스 생성·변경)·T1053(예약 작업) 근거로 지속성 확보를 판단하는 부품을 만들었습니다. 판정기(`src/decider.mjs`)의 기존 규칙은 고치지 않았고, 판정기 앞 확인 단계(`xdrPrecheck`)로만 연결합니다.

| 파일 | 하는 일 |
|---|---|
| `read-alerts.mjs` | 확인용. 시각·출발 주소·계정·규칙 수준·설명만 뽑고 비밀값처럼 보이는 값은 가립니다. 경보 24건 = 뽑은 줄 24줄. `node xdr/persistence/read-alerts.mjs` |
| `patterns.json` | 패턴 4개와 근거 한 줄씩: 서명 없는 새 서비스(block), 낯선 예약 작업(block), 시작 폴더 추가(block), 강한 신호 1개 이하의 단일 변경(alert) |
| `decide.mjs` | import·파일 접근·네트워크 없이 `decide(alert)`. 심는 방식(서비스 등록·예약 작업 생성·시작 폴더 추가)이 있고 강한 신호(서명 없음, 임시·시작 폴더 실행 파일, 평소 목록에 없음, 임의 이름, 3건 이상, 재부팅 생존, 수업 시간 밖, 여러 자동 실행 위치) 2가지 이상이면 block. 신호가 약하거나 「서명 확인 전」처럼 애매하면 alert. 기존·평소·서명된 항목이나 T1543/T1053 표시가 없으면 record |
| `respond.mjs` | block 후보만 출발 주소별 임시 격리 규칙(`deny-rules.json`, 만료 1시간·근거 경보 번호)으로 만들고 block·alert를 `xdr/alerts.log`에 쌓습니다. 경보 24건이 모두 같은 PC 이름(`choi-bujang-pc`)이라 PC 이름으로 막으면 정상 사용자까지 막히므로, 출발 주소로만 막고 정상 이벤트가 나온 주소는 빼고, 계정(user01 등)으로도 막지 않습니다. `node xdr/persistence/respond.mjs` |
| `result.json` | `npm run xdr:run -- persistence` 결과 |

시험 경보 결과: **block 8 · alert 8 · record 8**. 정상 이벤트를 block 한 경우는 없습니다. T1543/T1053 표시가 있어도 평소 업데이트 예약(ps-18), 서명된 기존 서비스(ps-19), 기존 예약 작업(ps-23)은 record입니다. 다시 흘려 보면 막힌 것은 ps-01~08뿐입니다.

## 보너스 xdr-05: 권한 가로채기를 잡아 냅니다

`xdr/privilege/`에 MITRE ATT&CK T1068(권한 상승 악용)·T1078(정상 계정 도용) 근거로 권한 가로채기를 판단하는 부품을 만들었습니다. 판정기(`src/decider.mjs`)의 기존 규칙은 고치지 않았고, 판정기 앞 확인 단계(`xdrPrecheck`)로만 연결합니다.

| 파일 | 하는 일 |
|---|---|
| `read-alerts.mjs` | 확인용. 시각·출발 주소·계정·규칙 수준·설명만 뽑고 비밀값처럼 보이는 값은 가립니다. 경보 26건 = 뽑은 줄 26줄. `node xdr/privilege/read-alerts.mjs` |
| `patterns.json` | 패턴 4개와 근거 한 줄씩: 관리자 그룹 추가(block), 처음 보는 관리자 명령(block), 시간 밖 권한 사용(block), 강한 신호 1개 이하의 단일 변경(alert) |
| `decide.mjs` | import·파일 접근·네트워크 없이 `decide(alert)`. T1068/T1078 표시가 있고 강한 신호(관리자 그룹 추가, 관리자 명령 실행, 관리자 권한으로 바뀐 세션, 다른 계정 권한, 방금·곧바로, 원격·처음 보는 주소, 여러 계정 동시 추가, 빠졌다 다시 관리자, 시간 밖) 2가지 이상이면 block. 취소·실패·관리자 그룹 아님·평소 주소처럼 약하면 alert, 표시가 없으면 record |
| `respond.mjs` | block 후보만 **(계정 + 출발 주소)** 묶음의 임시 세션 회수 규칙(`deny-rules.json`, 시작 시각·만료 1시간·근거 경보 번호)으로 만들고 block·alert를 `xdr/alerts.log`에 쌓습니다. 같은 계정(user01 등)이라도 평소 주소의 정상 사용과 공격 이전 시각은 막지 않고, 정상 이벤트가 나온 묶음은 규칙에서 뺍니다. `node xdr/privilege/respond.mjs` |
| `result.json` | `npm run xdr:run -- privilege` 결과 |

시험 경보 결과: **block 9 · alert 8 · record 9**. 정상 이벤트를 block 한 경우는 없습니다. 다시 흘려 보면 막힌 것은 pv-01~09뿐이고, 수업용 관리 계정 admin01의 평소 로그인(pv-21)과 user01의 정상 로그인(pv-18)은 통과합니다.

## 보너스 xdr-06: 자료 빼돌리기를 잡아 냅니다

`xdr/exfiltration/`에 MITRE ATT&CK T1041(명령 통로로 유출)·T1048(다른 프로토콜로 유출) 근거로 외부 반출을 판단하는 부품을 만들었습니다. 판정기(`src/decider.mjs`)의 기존 규칙은 고치지 않았고, 판정기 앞 확인 단계(`xdrPrecheck`)로만 연결합니다.

| 파일 | 하는 일 |
|---|---|
| `read-alerts.mjs` | 확인용. 시각·출발 주소·계정·규칙 수준·설명만 뽑고 비밀값처럼 보이는 값은 가립니다. 경보 30건 = 뽑은 줄 30줄. `node xdr/exfiltration/read-alerts.mjs` |
| `patterns.json` | 패턴 4개와 근거 한 줄씩: 처음 보는 목적지로 대용량(block), 시간 밖 압축 파일 반출(block), 명령 통로 대량 전송(block), 50MB 미만·1건·실패 같은 단일 전송(alert) |
| `decide.mjs` | import·파일 접근·네트워크 없이 `decide(alert)`. T1041/T1048 표시가 있고 **50MB 이상**이며 강한 신호(처음 보는·외부 목적지, 파일 50개 이상, 안 쓰던 포트, 같은 목적지 5번 이상, 명령 통로, 자료실 전체 복사, 시간 밖, 압축 파일 연속·여러 목적지) 1가지 이상이면 block. 50MB 미만이거나 실패·아직 전송 전이면 alert, 표시가 없거나 수준 3 이하의 작은 동기화면 record |
| `respond.mjs` | block 후보만 **목적지 주소**별 임시 거부 규칙(`deny-rules.json`, 만료 1시간·근거 경보 번호)으로 만들고 block·alert를 `xdr/alerts.log`에 쌓습니다. 정상 이벤트가 가는 목적지(자료실·수업 자료 주소)는 막지 않고, 출발 주소나 계정으로도 막지 않습니다. `node xdr/exfiltration/respond.mjs` |
| `result.json` | `npm run xdr:run -- exfiltration` 결과 |

시험 경보 결과: **block 10 · alert 10 · record 10**. 정상 이벤트를 block 한 경우는 없습니다. 다시 흘려 보면 막힌 것은 ex-01~10(목적지 8곳)뿐이고, 평소 목적지로 파일 수가 늘어난 ex-17과 정상 이용 20건은 통과합니다.

