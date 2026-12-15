# STARPORT 설정

## 웹앱 로컬 확인

정적 웹앱이므로 저장소 루트에서 `python -m http.server 8000` 실행 후 `http://localhost:8000`을 엽니다. 이 방법은 화면 파일을 제공하는 로컬 미리보기이며, 배포된 도메인에 허용된 OAuth·Worker 연결까지 검증하지는 않습니다.

## GitHub Pages

기본 브랜치 `main`의 저장소 루트를 Pages 배포 대상으로 사용합니다. 이 사이트는 브라우저에 전달되는 정적 파일입니다. PIN 화면은 앱 페이로드 잠금 해제 절차이며, 서버 계정 인증이나 비공개 저장소 접근 제어를 대신하지 않습니다. 공개 Pages 사이트에 개인 자료나 비밀값을 넣지 마세요.

## Cloudflare

Google OAuth 연결과 동기화 Worker/D1의 실제 바인딩·환경변수는 [배포 가이드](docs/DEPLOYMENT.md)를 따릅니다. Google 동기화 Worker와 AI용 `worker.mjs`는 서로 다른 Worker입니다. 예시 설정을 운영에 그대로 배포하지 말고 기존 리소스, 도메인, D1 바인딩을 대시보드에서 먼저 확인하세요.

`.env.example`에는 변수 이름만 있습니다. 실제 OAuth 비밀, 토큰, 동기화 암호 및 AI API 키는 해당 Worker의 비밀 설정에만 입력하고 소스나 커밋에 저장하지 않습니다.

## Google OAuth

Gmail, Drive, Calendar 연결에는 Google Cloud OAuth 웹 클라이언트와 서비스 API 설정이 필요합니다. 승인된 JavaScript 출처에는 실제로 사용하는 HTTPS 사이트 주소를 등록합니다. 프로젝트 소유자, 승인 사용자, 동의 화면의 배포 상태는 현재 Cloud 설정에서 **확인 필요**입니다.

## 변경 후 검사

```sh
node --check app.js
node --check cloudflare/google-worker.mjs
node cloudflare/sync-check.mjs
```

이미지 에셋의 원본 바이트를 유지하고, 운영 Worker/D1 변경은 해당 요청이 있을 때만 수행합니다.
