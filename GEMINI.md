# KIN THE USA — Antigravity 작업 규칙

이 저장소는 미국 거주 한국인을 위한 정적 웹 도구 모음 **KIN THE USA**를 GitHub Pages(`https://smurfinserver.github.io/kintheusa/`)로 운영하는 작업 공간입니다.

## 프로젝트 구조 및 참고 문서
- **핵심 정적 사이트**: `index.html`, `assets/` (`app.js`, `tools-extra.js`, `extra.css`, `forms.js`, `form-pdf.js`, `form-catalog.js`, `pdf-editor.*`, 로컬 벤더 라이브러리), `tools/` (서식·PDF 편집기), `original-forms/` (빈 원본 PDF 및 공식 여권 서식 14종)
- **배포 허용 목록**: `scripts/build.cjs`가 `index.html`, `assets/`, `tools/`, `original-forms/`만 `dist/`로 복사해 GitHub Pages에 배포합니다. 문서·테스트·임시 산출물·`location/` 등은 배포에서 제외합니다.
- **참고 문서**:
  - `docs/QA_MATRIX.md` — 도구별 기능 검증 기준
  - `docs/QA_REPORT.md` — 검증 이력, 배포 기록, 남은 제한 사항
  - `docs/OFFICIAL_FORMS.md` — 외교부 공식 여권 서식 14종 출처 및 해시 관리
  - `docs/PWA_ARCHITECTURE.md` — PWA 전환 가능 구조 및 향후 구현 계획
- **별도 위치 공유 서비스 (`location/`)**: 자체 서버용 중계 API·지도·Android 앱이 분리되어 있으며, 독립 비공개 저장소(`smurfinserver/kin-location`)로도 이관되었습니다. 정적 사이트 배포에는 포함되지 않습니다.

## 핵심 설계·보안 원칙
1. **정적 구성 유지**: 순수 HTML/CSS/JS 정적 웹사이트 구조를 유지합니다. 명시적 요청이나 근거 없이 새 프레임워크, DB, 로그인, API 서버를 추가하지 않습니다.
2. **UI 및 기존 기능 보존**: 기존 카드형 디자인과 한국어 인터페이스를 유지합니다. 특히 `tools/passport-form.html`과 `tools/guardian-form.html`의 기존 날짜 좌표 보정·주민등록번호 하이픈 입력·PDF 생성·수기 서명 안내는 회귀되지 않게 보존합니다.
3. **브라우저 내부 처리(프라이버시)**: 사용자 사진, PDF, 이름, 주소, 주민등록번호 등 개인정보는 100% 브라우저 내부에서만 처리합니다. 원격 서버·분석 도구·로그·외부 CDN으로 전송하거나 요청하지 않으며, CSP(`connect-src 'none'` 또는 동일 출처 제한, `form-action 'none'`)를 준수합니다.
4. **로컬 벤더 라이브러리 고정**: 외부 CDN에 의존하지 않고 `assets/`에 로컬 고정 파일로 보관하며, 출처·라이선스(`assets/licenses/`)와 SHA-256 해시(`assets/vendor-hashes.json`)를 함께 관리합니다.
5. **민감 데이터 저장 금지**: `localStorage`, `sessionStorage`, `IndexedDB`, 서비스 워커/Cache Storage에 사용자 입력값, 생성된 PDF/이미지, 오브젝트 URL을 자동 저장하지 않습니다.
6. **상대 경로 유지**: 도메인 루트(`/`)와 프로젝트 서브패스(`/kintheusa/`) 모두에서 정상 작동하도록 루트 절대 경로(`/assets/...`) 대신 상대 경로를 사용합니다.
7. **비공식 도구 고지 준수**: 여권 사진의 법적 적합성 자동 판정이나 AI 배경 제거, 공식 제출 보증처럼 오해될 허위 문구를 넣지 않습니다.

## 검증·테스트·배포 규칙
- **증거 기반 보고**: 저장소 파일과 실행 결과를 직접 확인한 뒤 보고하며, 실제 실행·검증 없이 "검증됨" 또는 "배포 완료"라고 말하지 않습니다.
- **자동화 테스트**:
  - 정적·무결성 검사: `npm run check` (HTML/JS 구문, 상대 경로, 원본 PDF 헤더, 벤더 SHA-256, 금지 API 검사)
  - 빌드 및 로컬 서버: `npm run build` 후 `node scripts/serve.cjs` (`http://127.0.0.1:4173/kintheusa/` — `file://` 대신 HTTP로 검증)
  - 브라우저 E2E 테스트: `npm test` (Playwright — Chromium/Firefox/모바일 뷰포트). 다운로드된 PDF/이미지는 파일명만 보지 않고 실제 파싱하여 페이지 수·크기·픽셀 등을 검증합니다.
- **가상 데이터 전용**: 테스트에는 완전히 가상의 값·합성 이미지·합성 PDF만 사용하며, 테스트 결과물·스크린샷(`.local-qa/`)은 저장소에 커밋하지 않습니다.
- **실패·제한 투명 기록**: 실패나 미검증 항목을 숨기지 않고 `docs/QA_REPORT.md`에 기록합니다. 테스트 통과를 위해 기능을 비활성화하지 않습니다.
- **배포 정책**: `main` 브랜치 push 시 `.github/workflows/pages.yml`이 `check → test → build → deploy → verify-live` 순서로 자동 배포·검증합니다. 커스텀 도메인 DNS 변경이나 유료 서비스 설정은 반드시 사용자의 사전 동의를 받습니다.
