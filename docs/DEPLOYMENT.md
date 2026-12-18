# 배포와 클라우드 작업

## 웹앱

GitHub Pages는 기본 브랜치 루트를 제공한다. `app.js` 수정 후 `index.html`의 잠금 해제 로더가 사용하는 `app.js?v=...` 버전을 함께 변경한다. 배포가 끝나면 공개 페이지와 로드되는 JS 버전을 확인하고, 브라우저에서 PIN 잠금, 화면 전환, 연결 설정을 확인한다. 공유 PC에서 기기 기억하기 설정은 사용자가 선택한다.

## Google 동기화 Worker

기기 인증과 보안 센터에는 같은 Google 동기화 D1의 `cloudflare/device-schema.sql`과 `cloudflare/security-schema.sql`도 필요하다. 신규 설치나 복구 시 Worker 배포 전에 적용한다. 기존 서명 세션은 첫 연장 전까지 원래 만료일을 사용한다. `device_sessions`는 세션 식별자의 해시와 만료 시각만 보관하며 0은 로그아웃을 의미한다. 로컬 세션 테스트는 node:sqlite를 지원하는 Node.js 24에서 실행한다.

운영 Worker와 기존 D1은 Cloudflare에 있다. GitHub Pages의 배포와 독립적으로 운영된다. 이관 과정에서는 기존 리소스를 다시 만들거나 운영 데이터를 옮길 필요가 없다.

| 종류 | 이름 | 용도 |
| --- | --- | --- |
| D1 바인딩 | `DB` | 사용자 Google 연결과 진행 중인 OAuth 연결 |
| 환경변수 | `GOOGLE_CLIENT_ID`, `GOOGLE_REDIRECT_URI` | 기존 Google OAuth 웹 클라이언트와 Worker의 `/google/callback` |
| 환경변수 | `MAIL_ACCOUNT`, `CALENDAR_ACCOUNT` | 기존 배포 호환을 위해 보존. 신규 연결은 인증된 요청에서 지정한 주소와 Google이 확인한 주소를 대조 |
| Secret | `GOOGLE_CLIENT_SECRET` | Google OAuth 토큰 교환 |
| Secret | `TOKEN_SECRET` | D1에 저장한 토큰 암호화. 값을 임의로 바꾸면 기존 연결을 읽지 못함 |
| Secret | `ACCESS_SECRET` | 동기화 암호 및 기기 세션 서명. 변경 시 기존 기기 세션 무효화 |

신규 작업 환경에서 기존 Worker를 배포해야 할 때는 `cloudflare/wrangler.example.toml`을 기반으로 로컬 전용 설정을 만들고, Cloudflare에서 실제 바인딩과 환경변수를 확인한다. 예시 설정으로 배포하지 않는다. 기존 Worker와 D1을 대상으로 한다. 비밀값은 Cloudflare에 보관하며 코드와 배포 로그에 넣지 않는다. 인증한 Wrangler로 설정을 지정해 배포하고, 활성 버전의 트래픽 배정과 세 서비스 조회를 확인한다. 읽기 조회에 필요한 `fetch_redirect_error` 설정을 보존한다. `google-schema.sql`은 신규 또는 복구 환경에 필요한 스키마이며 기존 운영 D1에는 이미 적용되어 있다.

## Cloud에서 실행할 검사

```sh
node --check app.js
node --check cloudflare/google-worker.mjs
node cloudflare/sync-check.mjs
```

이 검사는 실제 Google 계정 없이 실행한다. 라이브 Google 연결과 브라우저 저장 동작은 사용자 승인 세션을 사용해 별도로 확인한다. 웹 Codex Cloud는 개발 환경이며 운영 호스팅과 별개다. CLI 로그인이나 비밀키를 이전 PC에서 복사할 필요는 없다.

## 작곡 동기화

공식 Google Worker의 기존 DB에 cloudflare/music-schema.sql을 한 번 적용한다. 기존 Drive 연결의 음원 읽기와 업로드에는 drive.readonly 및 drive.file 재승인이 필요하다. 업로드는 Worker를 통해 Drive에 전달된다. 운영 음원을 사용하지 않는 저장 충돌 및 모의 Drive 테스트는 node cloudflare/sync-check.mjs에 포함돼 있다.

## PC 가계부 고정비

전용 금융 Worker의 FINANCE 바인딩에만 fixed-schema.sql을 적용한다. 기존 FINANCE_KEY와 별개로 FIXED_KEY 비밀 바인딩을 유지한다. 두 키 모두 변경하면 해당 자료를 해독할 수 없다. 초기값은 공개 파일에 두지 않는다. 로컬 검사는 node cloudflare/finance-check.mjs로 실행한다.
