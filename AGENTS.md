# STARPORT 작업 지침

- GitHub Pages가 저장소 루트의 `index.html`과 `app.js`를 제공한다. Cloudflare Worker 및 D1은 별도로 운영한다.
- 현재 라이브 코드를 기준으로 작은 변경을 만든다. PIN 잠금, Google 동기화, 30일 기기 기억하기, 기존 사무실과 대시보드 전환을 유지한다.
- `index.html`은 PIN 잠금과 잠금 해제 화면을 담고 있다. 일반 UI 수정은 `app.js`에서 하고, 배포할 때 잠금 해제 로더가 참조하는 앱 버전도 갱신한다. 잠금 해제를 우회하거나 PIN을 저장소에 넣지 않는다.
- 운영 비밀값, 계정 주소, OAuth 토큰, 실제 Gmail·Drive·Calendar 데이터, D1 덤프, 로컬 CLI 로그인 파일을 커밋하거나 출력하지 않는다. Worker 배포는 환경변수와 D1 바인딩을 보존한다.
- 작업 전 [현황](docs/STATUS.md)과 [배포 가이드](docs/DEPLOYMENT.md)를 읽는다. 변경 전후 `node --check app.js`, `node --check cloudflare/google-worker.mjs`, `node cloudflare/sync-check.mjs`를 실행한다.
- 검증에서는 운영 비밀값 없이 할 수 있는 검사부터 한다. 사용자 데이터 변경이나 운영 Worker 재배포는 해당 작업이 명시적으로 요청된 경우에만 한다.
