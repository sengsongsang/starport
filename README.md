# STARPORT

개인 업무 허브와 AI 작업공간을 위한 정적 웹앱입니다. PIN 잠금 화면 뒤에서 캐릭터 사무실과 업무 대시보드를 전환하고, ChatGPT·MUSE·Gmail·Google Drive/Calendar 연결을 제공합니다.

## 저장소 구성

- `index.html`: PIN 화면, 암호화된 앱 부트스트랩, 잠금 해제 후 앱 로더.
- `app.js`: 사무실/대시보드 UI, 검색과 연결 설정, 브라우저별 환경 설정.
- `worker.mjs`: AI 요청용 Cloudflare Worker.
- `cloudflare/`: Google 연결 동기화 Worker, D1 스키마와 설정 예시.
- `docs/DEPLOYMENT.md`, `docs/STATUS.md`: 운영 배포 및 현황. 실제 서비스 설정은 Cloudflare 대시보드의 현재 설정을 기준으로 확인합니다.
- `AGENTS.md`: 저장소 작업 안전 지침.
- `dev2.png`, `starport-six-v2.png`, `archive-meeting.png`, `developer.png`, `office.png`, `stock.png`: 원본 비주얼 에셋. UI 변경 중 파일 내용을 바꾸지 마세요.

앱에서 확인되는 여섯 공간은 대표실, MUSE, ChatGPT, Gmail, Google Drive, 대회의실입니다. 소스에는 ChatGPT, MUSE/Meta, Gmail, Google Drive/Calendar 서비스 연결이 정의되어 있습니다. 그림 속 6명 각각의 이름과 역할은 코드에서 확인되지 않아 **확인 필요**로 둡니다.

## 로컬 미리보기

저장소 루트에서 정적 파일 서버를 실행합니다.

```sh
python -m http.server 8000
```

브라우저에서 `http://localhost:8000`을 엽니다. 정적 화면 확인은 가능하지만 Google OAuth 및 Worker 연결은 등록된 HTTPS 출처에서 따로 확인해야 합니다. 이 저장소에는 npm 패키지 설치나 프론트엔드 빌드 단계가 없습니다.

## 검사

Node.js가 설치된 환경에서 실행합니다.

```sh
node --check app.js
node --check cloudflare/google-worker.mjs
node cloudflare/sync-check.mjs
```

외부 Google 계정이나 API 키를 사용하지 않는 검사는 위 명령입니다. 라이브 계정 연결·Worker 배포는 별도 운영 권한과 확인이 필요합니다.

## 배포 개요

GitHub Pages는 저장소 루트의 `index.html`과 `app.js`를 배포합니다. Google 동기화와 D1은 별도 Cloudflare Worker입니다. AI 호출 Worker(`worker.mjs`)도 Google 동기화 Worker와 별도입니다. 배포 전 [배포 가이드](docs/DEPLOYMENT.md)와 [현재 상태](docs/STATUS.md)를 확인하세요. 연결 비밀값은 저장소에 넣지 않습니다.

UI 테마 변경은 handover/documentation과 별도 커밋으로 관리합니다. 검정·초록 계열 UI 작업에서도 기존 이미지 에셋은 그대로 유지합니다.
