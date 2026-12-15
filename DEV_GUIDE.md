# STARPORT 개발 가이드

## 목적과 폴더

STARPORT는 개인 업무 공간/AI 컨트롤 타워용 브라우저 앱입니다. GitHub Pages 정적 UI와 별도 Cloudflare 동기화 Worker/D1, AI 요청 Worker로 구성됩니다.

- `index.html`: PIN 잠금 및 앱 부트스트랩.
- `app.js`: 클라이언트 화면과 동작.
- `worker.mjs`: AI 요청 Worker.
- `cloudflare/`: Google 연결 동기화 Worker, D1 스키마, 설정 예시, 검사 스크립트.
- `docs/`: 배포 절차와 현재 구현 상태.
- 루트 PNG 6개: 캐릭터/작업공간 이미지 원본. UI 작업 중에는 이미지 파일을 바꾸지 않습니다.

## 여섯 공간과 서비스

현재 코드의 공간 라벨은 대표실, MUSE, ChatGPT, Gmail, Google Drive, 대회의실입니다. 대표실은 서비스 선택, 대회의실은 현재 비어 있는 공간으로 연결됩니다. MUSE는 Meta, ChatGPT는 OpenAI, Gmail·Drive·Calendar는 Google 연결 기능을 사용합니다.

6개 그림 속 인물 각각의 이름/역할을 공간과 연결하는 명시적 데이터는 코드에서 확인하지 못했습니다. **확인 필요**; 인물 역할을 임의로 만들지 않습니다.

## 로컬 실행 및 검사

- 로컬 정적 미리보기: `python -m http.server 8000`, 브라우저에서 `http://localhost:8000`.
- 정적/Worker 검사: `node --check app.js`, `node --check cloudflare/google-worker.mjs`, `node cloudflare/sync-check.mjs`.
- 프론트엔드 패키지 빌드 명령은 현재 저장소에 없습니다.
- 실제 OAuth, Cloudflare Worker/D1 운영 설정은 라이브 서비스에서 별도로 확인합니다. 테스트 중 실사용 토큰이나 외부 계정을 쓰지 않습니다.

## 디자인 규칙

- 요청된 테마는 검정·초록 계열로 적용합니다.
- 기존 캐릭터, 작업공간, 사무실 그림은 바이트 단위로 보존합니다. 수정·재압축·교체·자르기 하지 않습니다.
- PIN 잠금 화면, 앱 잠금 해제, 사무실/대시보드 전환, Google 동기화와 30일 기기 기억 기능을 유지합니다.
- UI 변경은 별도 커밋으로 관리하고 그림 파일의 SHA-256이 바뀌지 않았는지 확인합니다.

## 비밀과 배포 안전

- Worker 비밀값, OAuth 토큰, 개인 계정 주소, D1 덤프를 커밋하거나 출력하지 않습니다.
- `.env.example`은 변수 이름만 기록합니다. 실제 값은 Cloudflare/Google의 비밀 설정에만 둡니다.
- 수정 전 `AGENTS.md`, `docs/STATUS.md`, `docs/DEPLOYMENT.md`를 읽습니다.
- 운영 Worker/D1을 재생성·재배포하거나 데이터 이전하지 않습니다. 먼저 실제 설정을 확인하고 사용자가 요청한 범위만 변경합니다.
- 웹앱의 암호화된 부트스트랩을 임의로 다시 만들거나 잠금 절차를 우회하지 않습니다.
