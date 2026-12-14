# STARPORT 설정
- Pages → Deploy from a branch → main / (root). 공개 화면입니다. 탭을 닫으면 인증과 기록은 사라집니다.
- Google Cloud에서 Gmail API, Drive API를 켜고 OAuth 동의 화면과 테스트 사용자를 설정합니다. 웹 클라이언트의 승인된 JavaScript 원본에 https://sengsongsang.github.io 를 등록합니다. 연결 설정에 클라이언트 ID를 넣고 각각 인증합니다. 메일 제목 5개, 파일명 10개까지 조회합니다.
- worker.mjs를 별도 Cloudflare Worker에 배포하고 비밀 변수 ACCESS_SECRET(무작위 32자 이상), OPENAI_API_KEY, META_API_KEY를 서버에서 설정합니다. 모델 변경 시 OPENAI_MODEL, META_MODEL 사용. 비용 한도와 호출 제한을 설정하세요. 화면에는 Worker HTTPS 주소와 ACCESS_SECRET만 입력합니다. 단일 질문 방식이며 소비자 앱 대화와 동기화되지 않습니다.
- 미인증 시 검색은 서비스 사이트에서, AI는 복사 후 직접 붙여넣기로 사용합니다. 다음 단계는 개인 로그인과 기기 간 동기화입니다.