# KIN THE USA 검증 보고서

검증일: 2026-10-20~21 (America/Los_Angeles). 실제 개인정보 없이 합성 이미지, 합성 PDF, 가상 입력만 사용했다. PASS는 아래 명시한 주요 기능의 통과이며 모든 브라우저·모든 입력에 대한 보증이 아니다.

## 배포 상태

- **정식 배포 완료 / HTTPS 검증 PASS**: https://smurfinserver.github.io/kintheusa/
- 사용자 승인 후 2026-10-21에 저장소를 public으로 전환하고 Pages를 GitHub Actions 방식으로 활성화했다. HTTPS 강제 적용 상태이며 HTTP 200 응답을 확인했다. DNS·유료 요금제 변경 없음.
- 배포 완료: **2026-10-21 20:14:25 PDT** (2026-10-22 03:14:25 UTC), 앱 커밋 `92808f5`.
- [GitHub Actions 실행 39545197739](https://github.com/smurfinserver/kintheusa/actions/runs/39545197739): 사전 테스트 60개 통과, 배포 성공, 실제 HTTPS 대상 Chromium 사후 테스트 20개 통과. 이전 실패 단계 재실행으로 완료했다.
- 추가로 실제 HTTPS 주소에 대해 Chromium / Firefox / 모바일 Chromium **60/60 PASS (1.0분)**. 16개 도구 주요 기능, 다운로드 파일 파싱, 경로, 오류 처리, 네트워크/저장 검사 모두 통과했다.
- 초기 배포는 비공개 저장소의 요금제 제한(HTTP 422)으로 중단됐으나 공개 전환 승인 후 해결했다. [GitHub 공식 Pages 요금제 안내](https://docs.github.com/en/pages/quickstart).
- `main` push 및 PR에서 구문·상대 경로·라이브러리 해시·Playwright 검증을 수행한다. `deploy`는 `needs: test`로 테스트 성공에 의존하며 실패 시 배포하지 않는다. PR은 배포하지 않는다.
- 배포 후 공개 URL에서 Chromium 전체 기능 테스트를 별도로 실행한다. 사후 검증 실패 시 워크플로가 실패하지만 자동 롤백은 하지 않는다.
- `dist/` 허용 목록: 홈페이지, 앱 자산, 두 서식 편집기, 빈 원본 PDF. 작업 문서·소스 테스트·테스트 결과·스크린샷·입력/출력 파일·node_modules·Git 메타데이터는 배포에서 제외한다.
- 복구 및 CI 구현 커밋: `9c8b7ea`. Pages 제한 기록 커밋: `9fdcb1c`.
- GitHub Pages 설정만 사용한다. DNS, 사용자 도메인, 유료 서비스는 변경하지 않는다.

## 초기 문제 및 수정

1. `index.html`, `assets/extra.css`, `assets/tools-extra.js`, 두 `tools/*.html`에 잘못된 내용(작업 지시문·홈페이지 HTML·PDF 바이너리)이 뒤섞여 있던 초기 상태를 파일 내용과 Git 기준선으로 비교해 올바른 위치로 복구했다.
2. 초기 작업 파일에 포함되어 있던 여권 편집기와 동의서 편집기를 복원했다. **두 편집기의 기존 JavaScript와 날짜 좌표는 변경하지 않았다.** 잘못된 확장자의 중복 파일을 제거하고 빈 PDF 경로를 `original-forms/`로 통일했다.
3. 누락된 추가 도구 8개(체크리스트, 배경 제거, PDF 병합, 사진 PDF, 세금, 주소, 타자, 이메일)를 정적 JS로 구현했다. 기존 홈페이지 카드 디자인과 한국어 UI를 유지했다.
4. `pdf-lib` 1.17.1 및 `hangul-js` 0.2.6을 로컬 정적 파일로 고정했다. 출처·MIT 라이선스·SHA-256을 `assets/licenses/`와 `assets/vendor-hashes.json`에 기록했다. CDN fallback은 없다.
5. 홈페이지 로직을 `assets/app.js`로 분리했다. 잘못된 URI 해시가 예외를 일으키지 않게 했고 단위 변환 정밀도를 소수 8자리까지 확대했다. 코드포인트 글자 수의 의미를 UI에 표시했다.
6. CSP로 원격 연결과 폼 제출을 차단하고, 공식 서식 확인 및 수기 서명 안내·빈 원본 다운로드 링크를 추가했다.
7. README를 짧은 사이트 소개와 로컬 실행/테스트 안내로 교체했다.

## 테스트 환경과 증거

- Playwright 1.56.1, Chromium 141.0.7390.37, Firefox 142.0.1.
- 데스크톱 1280×720, 모바일 Chromium 375×812 (터치 에뮬레이션), 추가 시각 검토 1440×1000.
- `/kintheusa/`에서 주요 기능·공통 시나리오 54/54 PASS. 추가 클립보드/손상 이미지 테스트 6/6 PASS. 도메인 루트 `/`에서는 Chromium 20개 시나리오가 통과했다(19개 통과 후 메시지 정규식 수정 테스트 1개 재실행). 최종 `/kintheusa/` 통합 실행은 **60/60 PASS (51.9초)**다.
- `npm run check`: HTML 형식, JS 구문, 상대 링크/자산 존재, 빈 PDF 헤더, 로컬 라이브러리 해시, 불필요한 네트워크/저장 API 검사 PASS.
- 다운로드는 파일명만 확인하지 않고 `pdf-lib`, `jpeg-js`, `pngjs`로 파싱했다. PDF 페이지 수·용지 크기·순서, 이미지 실제 픽셀과 alpha를 확인했다.
- 여권/동의서의 독립 PDF 생성 및 Chromium 인쇄용 PDF 모두 A4·2/1페이지를 검증했다. PDF 내부 JPEG도 실제 디코딩했다.
- `scripts/visual-qa.cjs`로 생성 PDF를 `pdftoppm`에서 렌더한 후 직접 확인: 한글·주민번호 칸·체크 표시·신청/동의 날짜, 여권 뒷면, 동의서의 대리인 1/2, 서명 공간 확인. 기존 날짜 보정 유지.
- 스크린샷·가상 작성 PDF는 `.local-qa/visual/`에만 보관하며 Git에서 제외했다. CI는 테스트 trace/video/screenshot/다운로드 결과를 업로드하지 않는다. Playwright 다운로드는 임시 저장소를 사용한다.
- 첫 실행의 여권 테스트 실패는 2페이지 `.overlay` 선택자의 모호성으로 발생했고 첫 페이지 선택으로 수정했다. 추가 손상 이미지 테스트의 메시지 정규식도 두 안내 문구를 허용하도록 수정했다. 실패를 숨기거나 기능을 끄지 않았다.

## 16개 도구 결과

아래 PASS는 Chromium / Firefox / 모바일 Chromium에서 동일하게 검증한 결과다. 테스트 근거는 `tests/tools.spec.cjs`의 ID 및 테스트명이다.

| ID | 도구 | 결과 | 주요 검증 |
|---|---|---|---|
| 01 | 여권사진 크롭 | PASS | 업로드, 확대, 마우스 드래그/모바일 터치 이동, 한국 413×531 및 미국 600×600 실제 JPG 픽셀, 공식 적합성 자동 판정 아님 안내 |
| 02 | 한국 여권 신청서 | PASS | 이름·하이픈 주민번호·체크·두 날짜, 원본 오버레이, JSON 저장/복원, A4 PDF 2페이지, 인쇄 호출/인쇄 PDF, 날짜 좌표 및 수기 서명 안내 |
| 03 | 법정대리인 동의서 | PASS | 대리인 1/2 주민번호 자동 하이픈·이름·주소·관계, 동의 체크·날짜, JSON 저장/복원, A4 PDF 1페이지 및 인쇄, 날짜 좌표 유지 |
| 04 | 영사 서류 체크리스트 | PASS | 목적 변경, 체크/해제, 추가/삭제, 메모, 실제 TXT 내용, 인쇄 호출, 최신 공관 요구사항 별도 확인 안내 |
| 05 | 사진 배경 제거 | PASS | 가장자리 제거·클릭 영역·지우기/복원·undo, PNG alpha=0인 배경과 불투명 피사체 확인, 색상 기반 기능 안내 |
| 06 | 이미지 크기 변경 | PASS | PNG/JPG 입력, 비율 잠금/해제, 실제 60×30 출력 및 확장자, 6,000px 초과 오류 |
| 07 | PDF 합치기 | PASS | 합성 PDF 2개, 파일 순서 변경 및 결과 페이지 순서·개수, 실제 PDF 파싱, 손상/암호화 표시 PDF 오류, 로컬 라이브러리 사용, 로드된 탭의 네트워크 차단 후 병합 |
| 08 | 사진을 PDF로 | PASS | PNG/JPG 2개, 정렬/제거, A4 세로·Letter 가로, 여백 변경 및 오류, 실제 PDF 페이지 수·크기 |
| 09 | 한국·미국 시간 비교 | PASS | 서울·피닉스·LA·뉴욕 TZ 식별자, 겨울/여름 고정 시각, 피닉스 DST 미적용 |
| 10 | 미국 단위 변환기 | PASS | 화씨/섭씨, mi/km, lb/kg, in/cm, ft/m 양방향, 소수점, 빈 값 안내 |
| 11 | 날짜 차이 계산기 | PASS | 윤일 2일/양끝 포함 3일, DST 전후, 역순 -2일/포함 3일, 빈 값 및 브라우저가 거부한 날짜 |
| 12 | 미국 세금 계산 도우미 | PASS | 세전 팁 $123.50, 세후 팁 $124.78, 음수·소수 수량·빈 값 오류, 세금 신고 도구 아님 안내 |
| 13 | 글자수 세기 | PASS | 한글·영문·이모지, 공백 포함/제외·단어·줄, 결합 이모지 코드포인트 의미, 빈 입력 |
| 14 | 미국 주소 표기 도우미 | PASS | 구성요소·대문자, ZIP 경고, 복사 호출/실제 TXT, 공식 배송 가능 주소 검증 아님 안내 |
| 15 | 한영 타자 변환 | PASS | `dkssudgktpdy` ↔ `안녕하세요`, 혼합 문자열·공백·특수문자, 복사 |
| 16 | 영문 이메일 문구 | PASS | 3종 문구, 이름·일정·상세 반영, 직접 수정·복사/TXT, mailto 본문 인코딩, 자동 발송 없음 |

## 공통·개인정보 검증

- 정확히 16개 카드, 검색/카테고리/초기화/홈 복귀/새로고침, 모든 도구 및 서식의 가로 넘침 없음 확인. 콘솔 오류·404·외부 요청은 테스트 실패로 처리한다.
- 파일 업로드와 서식 입력, 다운로드 생성 중 원격 호스트 요청, POST, 요청 본문, URL query 전송이 관찰되지 않았다. 로컬 이미지/PDF 처리는 File/Blob/Canvas API만 사용한다.
- CSP: `connect-src 'none'`, `form-action 'none'`, `object-src 'none'`; 홈페이지 JS는 동일 출처만 허용. 기존 서식의 inline 코드만 호환을 위해 허용한다. 분석/추적 SDK 없음.
- localStorage/sessionStorage가 비어 있고, 서비스 워커 및 Cache Storage가 없음을 검사했다. 입력값·작성 PDF·사진 자동 저장 없음. 사용자가 직접 내려받는 파일은 본인 기기에 저장된다.
- 호스팅 서버는 정적 페이지/자산 요청을 받는다. 이 검증은 브라우저 앱이 사용자 파일·입력 내용을 업로드하지 않는다는 범위이며 호스팅 제공자의 일반 접속 로그 정책 검증은 아니다.
- 키보드 검색, input label, 주요 버튼 focus 스타일, 상태 메시지, 사진 대체 설명을 점검했다. 전체 WCAG 적합성 감사나 스크린리더 실기기 검증은 수행하지 않았다.

## PWA 준비와 미해결 범위

- **PWA-ready**: 상대 경로, 서버 API 없는 정적 처리, 로컬 라이브러리·라이선스·해시, 공개 배포 허용 목록, 기능별 스크립트 분리, 개인정보 저장 금지 구조 정리 완료.
- **미구현 / BLOCKED**: Manifest, 앱 아이콘, 서비스 워커, 오프라인 재실행, 캐시 버전 교체·업데이트 UI. 설치 가능한 PWA 출시로 보고하지 않는다.
- 네트워크 차단 후 PDF 병합은 **이미 라이브러리를 로드한 탭에서만 PASS**다. 오프라인 첫 접속 또는 새로고침은 지원하지 않는다.
- **NOT TESTED**: Android/iOS 실기기 설치, Safari, 실제 프린터 출력, OS 메일 앱의 실제 실행·발송, 전체 접근성, 수십~수백 MB 극한 부하. 메일은 자동 발송하지 않는다.
- 암호화 PDF 테스트는 합성 Encrypt 표시 문서의 거부를 검증했다. 다양한 실사용 암호화 알고리즘/손상 유형 전체를 검증한 것은 아니다.
- PDF 순서는 파일 단위로 변경한다. 개별 PDF 내부 페이지 재배열 UI는 현재 제공하지 않는다.
- 배경 제거는 색상/브러시 방식이며 최대 2,000px로 축소한다. PDF 입력은 파일당 50MB까지다. 사진과 서식의 공식 적합성·최신 법적 요건을 보증하지 않는다.
- 다음 단계는 `docs/PWA_ARCHITECTURE.md`의 Manifest/SW/안전한 업데이트 및 실기기 테스트다.

## 재현

```sh
npm ci
npx playwright install --with-deps chromium firefox
npm run check
npm test
npm run build
node scripts/serve.cjs
# 별도 터미널: 로컬 시각 검토 (poppler의 pdftoppm 필요)
node scripts/visual-qa.cjs
# 실제 배포 검증
BASE_URL=https://smurfinserver.github.io/kintheusa/ npx playwright test --project=chromium
```

배포 방식 참고: [GitHub 공식 custom Pages workflows 문서](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

## 2026-10-22 추가 공식 서식 검증

- [외교부 신청서식 모음](https://www.passport.go.kr/home/kor/applicationForm/index.do?menuPos=42)의 PDF 14개(빈 서식 13종 + 작성예시 1종)를 2026-10-21 공식 다운로드 기능으로 수집했다. 각 원본의 파일명·키·페이지 수·SHA-256을 `assets/form-catalog.js`에 기록했고 원본 PDF는 수정하지 않았다.
- 추가 범위: 공동친권자 부동의서/철회서, 보호자 동의서, 위임장, 로마자성명 변경, 기재사항변경, 분실 신고, 실효확인, 비자 노트, 사실증명, 긴급여권 사유서 11종 및 작성예시. 기존 2종도 새로 확인한 공식 원본으로 모음에 포함했다.
- 홈의 기존 도구 카드 16개를 유지하고 별도 ‘공식 서식 14종’ 진입 영역을 추가했다. `tools/passport-forms.html`은 검색, 원본 다운로드, 13종 공통 편집기를 제공한다. 작성예시는 다운로드 전용이다.
- 새 편집기는 **원본에서 위치를 직접 선택하는 방식**이다. 한글 텍스트와 체크 표시, 좌표/글자 크기, 삭제/undo, JSON 저장/복원, A4 PDF 저장/인쇄를 제공한다. 항목별 자동 위치 매핑이나 전자서명·자동 제출은 제공하지 않는다.
- 기존 두 편집기의 JavaScript를 Git 기준선과 비교해 동일함을 확인했다. 날짜 보정·PDF 생성은 유지했고 공식 원본 모음 링크만 추가했다.
- 공식 페이지의 컬러·100% 출력 및 신청서/동의서 수기 작성 안내를 표시했다. 판본 차이와 제출기관 안내 확인을 설명하며 원본 출처와 구현 범위는 `docs/OFFICIAL_FORMS.md`에 기록했다.
- 테스트: `tests/forms.spec.cjs`는 브라우저당 목록 1개 + 원본 다운로드/해시 14개 + 편집/JSON/PDF 픽셀 비교 13개 + 마우스/터치·체크·이동취소 1개 시나리오다. PDF는 실제 페이지 수·A4 크기뿐 아니라 JPEG를 디코딩해 미리보기 전체와 입력 영역을 비교한다. 분실 신고서의 두 페이지와 인쇄 출력도 확인한다.
- 개발 중 확인한 문제: 연속 다중 다운로드 테스트가 Chromium 제한에 걸려 원본별 독립 브라우저 테스트로 분리했다. 두 테스트 프로세스가 임시 서버를 공유한 실행은 서버 종료로 중단되어 단일 통합 실행으로 다시 검증했다. Firefox의 별도 캔버스 글꼴 렌더링 차이는 PDF 생성에 실제 미리보기 캔버스를 재사용하도록 수정했다.
- 프라이버시: 원본/이미지/스크립트 모두 동일 출처 정적 파일이며 입력값 네트워크 전송 및 자동 저장이 없다. 공식 사이트는 사용자가 안내 링크를 직접 누를 때만 별도 탭으로 열린다.
- 시각 확인: 데스크톱과 375px 모바일에서 목록·편집기를 확인했다. 가상 입력 스크린샷과 테스트 결과는 `.local-qa/`에만 저장하며 공개 저장소/Pages에 올리지 않는다.
- 로컬 검증 결과: `npm run check`, `npm run build` 통과. Chromium·Firefox·모바일 통합 **147/147 PASS (1.4분)** — 기존 16개 도구 60개 및 추가 서식 87개. 실제 배포 검증은 아래 후속 기록으로 관리한다.

- CI 환경 수정: 2026-10-22 `ubuntu-latest`가 Ubuntu 26.04로 변경되면서 Playwright 1.56.1 브라우저 설치가 실패해 배포가 차단됐다. 실행 환경을 지원되는 `ubuntu-24.04`로 고정했다(테스트 생략 없음).
- 실제 배포 검증: [Actions 실행 39867916664](https://github.com/smurfinserver/kintheusa/actions/runs/39867916664)에서 전체 147개 테스트 → Pages 배포 → 공개 URL Chromium 49개 테스트가 모두 성공했다. 추가로 공개 URL에서 신규 서식 Firefox·모바일 **58/58 PASS (37.6초)**를 확인했다.
- 배포 주소: https://smurfinserver.github.io/kintheusa/tools/passport-forms.html . 원본 PDF 14개와 편집기·이미지 모두 `/kintheusa/` 하위 경로에서 제공된다. 테스트 산출물은 업로드하지 않았다.
- 남은 제한: 위치를 직접 지정하는 편집기이며 실제 기관 접수 승인·실물 프린터·Safari/iOS 실기기는 미검증이다. 설치형 PWA와 오프라인 새로고침은 아직 구현하지 않았다. 새 정적 서식은 향후 안전한 오프라인 캐시 대상으로 문서화했다.

## 해외출생 아동 주민등록번호 안내 추가

- 여권·영사/전체 목록에 안내 카드 추가: 입국 후 24시간, 세대주 주소지 주민센터, 세대주 신분증 및 아이 여권(혹은 출생증명서). 주민번호 검색에도 표시하고 다른 카테고리에서는 숨긴다. 기존 16개 도구는 유지한다.
- 요청받은 방문 안내를 수록했으며 24시간 및 출생증명서 대체 조건은 공식 자료로 독립 확인하지 못해 관할 주민센터 사전 확인 문구를 함께 표시했다.
- 정적 검사·빌드 통과. Playwright로 카테고리 전환·주민번호 검색·375px 가로 넘침 여부 확인 PASS. 기존 홈 회귀 테스트 Chromium/Firefox/모바일 결과는 배포 CI에서도 재검증한다.
- 홈 회귀 3/3 PASS. 첫 CI는 모바일 사진 크롭 터치 후 이미지 변화 검사에서 실패해 배포가 차단됐다(146/147 통과). 좌표 계산 전에 캔버스를 화면으로 스크롤하고 렌더링 결과를 기다리도록 테스트를 보완했다. 이미지 변화 검증은 유지했으며 해당 모바일 테스트 3회 반복 PASS.

## 2026-10-25 Android 위치 공유 / 자체 서버 구현

- 사용자 요청에 따라 위치 공유를 기존 정적 도구와 분리해 `location/`에 구현했다. Ubuntu 24.04/Docker 환경을 확인했으며 Android 앱, Node 중계 API, 웹 지도, 자체 OSRM/타일 서버 구성을 추가했다. iPhone 구현은 후속 작업이며 HTTP API 계약을 공유한다.
- Android 앱: 사용자가 앱에서 시작한 `location` foreground service, 지속 알림, 위치 전송, 읽기 전용 링크 전달, 지도에서 목적지 지정, 종료/오프라인 종료 재시도. APK 빌드 성공. 초기 lint에서 LinearLayout 상수 오류와 백업/아이콘 경고를 발견해 수정하고 Android 12+ 기기 전송/클라우드 백업 제외 규칙을 추가했다.
- API/브라우저 자동 검증: **9/9 PASS**. 권한 분리, 다른 세션 격리, 폐기/만료, 오래된 위치·잘못된 좌표 거부, 목적지 설정/해제, Origin/TTL/JSON 검증, Chromium/Firefox 두 뷰어의 위치 변경 및 종료 반영, 375px 화면, 외부 요청 없음. 합성 피닉스 좌표만 사용했으며 모든 테스트 세션은 종료했다.
- 애리조나 실제 OSM 데이터로 자체 OSRM 경로 계산 PASS: 합성 피닉스→스코츠데일 좌표 간 약 19,103m, 도로 경로 565개 좌표점. 직선 대체 경로를 제공하지 않는다. 교통 정보/음성/차선 안내는 미구현.
- 기존 정적 사이트: check/build PASS, 기존 **147/147 테스트 PASS (1.4분)**. 위치 서비스는 GitHub Pages 배포 allowlist 밖에 있으며 기존 16개 도구와 서식은 변경하지 않았다.
- 토큰/최신 위치는 서버 메모리에만 유지하고 만료/폐기/재시작 시 조회 불가. 기본 1시간 TTL, owner/viewer 별도 무작위 토큰, 서버에는 토큰 해시, no-store, URL fragment 인증정보, 요청 로그 미보관. `.env`, 지도 데이터, 빌드 결과와 가상 위치 스크린샷은 gitignore 대상이다. Android 개인 설정의 세션 토큰도 백업 제외.
- 남은 검증: 실제 외부 HTTPS 도메인/프록시 경로 확인, Android 실기기 화면 잠금·절전·권한 거부·네트워크 복구·종료 동작. 현재 환경에는 Android 실기기/가속 에뮬레이터가 없어 백그라운드 실동작 완료로 표시하지 않는다.

- 자체 타일 지도 import 완료. 로컬 Docker 3개 서비스 실행, health 200. 실제 지도/도로 경로/모바일/종료 흐름 PASS. 초기 타일 로딩이 HTTP 연결을 점유해 종료 표시가 지연되는 문제를 발견했고 타일 동시 요청을 2개로 제한했다. 느린 타일 응답에서도 종료 확인이 8초 내 반영되는 회귀 테스트를 추가해 통과했다. 실지도 스크린샷은 `.local-qa/`에만 보관한다.
- Android APK assembleDebug 및 lintDebug PASS. 실기기 설치·화면 잠금·Doze 검증은 별도 필요하며 iPhone 앱은 아직 구현하지 않았다. 위치 공유의 공개 HTTPS 배포 및 홈 메뉴 연결은 도메인/프록시 확인 전까지 미완료다.

- 최종 보완: 공유 생성 중 취소 처리, 앱 프로세스 재시작 시 대기 상태 초기화, 대략적 위치 권한 처리, 요청 본문 수신 중 폐기된 세션 재검사, 경로 계산 중 목적지 변경 시 재계산. 최종 Android 빌드/lint 및 9개 위치 서비스 테스트 PASS.
- 2026-10-26 최종 GitHub 검증: 구현 커밋 `5d821f9`의 [위치 서비스/Android CI](https://github.com/smurfinserver/kintheusa/actions/runs/40454626298) 성공(위치 테스트 9개 + APK assemble/lint). [기존 Pages CI](https://github.com/smurfinserver/kintheusa/actions/runs/40454626384)도 전체 테스트·배포·실제 URL 재검증까지 성공했다. 로컬 relay `/health`는 200이며 Android APK 서명 검증도 통과했다. 외부 위치 공유 URL은 HTTPS 호스트 정보가 없어 아직 제공하지 않는다.

## 2026-11-28 PDF 편집 도구(17번째 도구) 추가 및 검증

- 홈 카드 목록에 17번째 도구 **PDF 편집**(`tools/pdf-editor.html`, `assets/pdf-editor.mjs`, `assets/pdf-editor.css`)을 추가했다. 모든 처리는 브라우저 내부에서 수행하며 외부 요청·자동 저장이 없다.
- 로컬 벤더 라이브러리: `pdfjs-dist` 6.4.299의 브라우저 호환 `legacy/build`(`pdf.min.mjs`, `pdf.worker.min.mjs`), `cmaps`, `standard_fonts`, `wasm` 및 Apache-2.0 라이선스(`assets/licenses/pdfjs-LICENSE.txt`)를 `assets/pdfjs/`에 고정하고 전체 파일의 SHA-256을 `assets/vendor-hashes.json`에 등록했다.
- 기능 범위: PDF 업로드(최대 50MB·100페이지), 출력 품질 선택(원본 유지 / 작은 용량 96 DPI·60% / 표준 150 DPI·80% / 고화질 300 DPI·92% / 직접 설정 72~300 DPI·40~100%), 페이지 미리보기 기반 순서 조정(드래그, 앞·뒤 버튼, 이동할 순서 숫자 입력, 원래 순서 복원), 작업 취소, 편집본 PDF 다운로드. 품질 변환 시 이미지 기반 PDF가 되어 텍스트 검색·선택·링크·양식이 유지되지 않는다는 안내를 표시한다.
- 테스트 중 발견·수정한 버그:
  1. `pdfjs-dist` 6.4.299 일반 빌드가 Chromium 141·Firefox 142에 없는 `Map.prototype.getOrInsertComputed`를 호출해 변환이 실패하는 문제를 발견했고, 공식 `legacy/build`로 교체해 벤더 해시를 갱신했다.
  2. ES 모듈(`pdf-editor.mjs`) 로드 완료 직전에 파일이 선택될 때 이벤트가 누락되는 레이스 컨디션을 발견했고, 초기화 완료 전 `#pdfInput` 비활성화 및 모듈 로드 시 이미 선택된 파일 자동 처리로 수정했다.
- 자동화 검증(`tests/tools.spec.cjs` `17`, `17b`): 합성 3페이지 PDF(서로 다른 가로폭 200/300/400pt 및 빨강·초록·파랑 단색)로 원본 유지 순서 변경, 96 DPI/60% 변환, 직접 설정 144 DPI/85% 변환, 원래 순서 복원, 비PDF/손상/암호화 PDF 및 잘못된 DPI/순서 오류, `localStorage`/`sessionStorage`/Cache Storage/원격 요청 0건을 확인했다. 다운로드 PDF는 `pdf-lib`으로 페이지 수·폭 순서를 파싱하고 내부 JPEG를 `jpeg-js`로 디코딩해 실제 해상도와 재정렬된 페이지 색상을 검증했다.
- 로컬 통합 결과: `npm run check`, `npm run build` PASS. Chromium·Firefox·모바일(375×812) 통합 **153/153 PASS (1.4분)**.
- 남은 제한: 실제 50MB·100페이지 대용량 PDF 극한 부하, Safari/iOS 실기기, 복잡한 암호화·특수 글꼴 PDF 전체 호환성은 미검증이다. 설치형 PWA와 오프라인 재실행은 아직 구현하지 않았다.

## 2026-12-04 한인 소식 포털 및 백엔드 확장형 커뮤니티 허브 개편

- 홈페이지(`index.html`, `assets/extra.css`, `assets/community.js`, `assets/news-data.js`)를 **포털형 홈**으로 개편했다. 상단 내비게이션(`홈 · 한인 소식 · 재외공관 공지 · 생활 도구 · 커뮤니티`)과 히어로 바로가기 필을 추가하고, 메인 화면을 **① 미국 한인 소식 · 재외공관 공지 → ② 미국 생활 도구 모음(기존 17종 + 공식 서식 14종 + 해외출생 아동 안내 보존) → ③ 한인 커뮤니티 허브** 순서로 구성했다.
- 저작권 안전 헤드 단신 수집(`scripts/fetch-news.cjs`, `.github/workflows/update-news.yml`):
  - 기사 본문·발췌 문단·이미지를 수집·복제하지 않고 **제목(최대 140자), 출처명, 카테고리, 지역 태그, 발행일, 원문 `https://` 직링크**만 정적 파일(`assets/news-data.js`)로 저장한다.
  - 수집 출처 6종 실동작 검증 PASS: 재외공관·영사 소식(8건), 라디오코리아(8건), 미주중앙일보(8건), 미주한국일보(8건), 미주조선일보(4건), VOA 한국어(8건) — 총 44건.
  - 미국 주요 대한민국 재외공관 8곳(주미 대사관, LA·뉴욕·샌프란시스코·시카고·애틀랜타·휴스턴·시애틀 총영사관)의 공식 공지사항 게시판(`overseas.mofa.go.kr`) 직링크 디렉터리를 제공한다. 개별 공관 사이트의 F5 WAF(`TMOSHCooKie`) 우회 크롤링은 수행하지 않고, 공공데이터포털 외교부 Open API(`MOFA_API_KEY` 환경변수 설정 시 자동 활성화)와 공개 RSS·공식 직링크만 사용한다.
  - GitHub Actions 크론 워크플로(`.github/workflows/update-news.yml`, 6시간 간격 + 수동 실행)는 수집 후 변경 시 `check → chromium test → build → commit → deploy` 순서로 자동 반영한다.
- 백엔드 확장형 커뮤니티 허브: 현재는 `connect-src 'none'` 정적 큐레이션 모드로 동작하며, 추후 자체 백엔드 연동 시 `window.KIN_COMMUNITY_ADAPTER` 인터페이스와 `#communityComposerSlot`에 실시간 게시판·댓글을 마운트할 수 있도록 설계했다(`docs/COMMUNITY_ARCHITECTURE.md`).
- 검증 결과:
  - `npm run check`: HTML/JS 구문, 상대 경로, 벤더 해시, `assets/community.js` 네트워크/저장 API 금지, `assets/news-data.js` 저작권 안전 스키마(44건 단신·8개 공관·본문/이미지 필드 부재) PASS.
  - `npm run build` PASS.
  - `npm test`: Chromium·Firefox·모바일(375×812) 통합 **159/159 PASS (1.5분)** — 신규 포털 테스트(`tests/portal.spec.cjs`) 6건 포함, 원격 요청 0건, 콘솔 오류 0건, 스토리지 사용 0건, 모바일 가로 넘침 없음, 기존 17개 도구·공식 서식 14종 회귀 없음.
- 남은 제한: GitHub Actions 크론 자동 배포 및 `MOFA_API_KEY` 시크릿 연동은 `main` 푸시 및 저장소 시크릿 등록 후 실제 워크플로 실행 검증이 필요하다. 실시간 글쓰기·댓글용 자체 커뮤니티 백엔드는 아직 미구현이다.

## 2026-12-04 공공데이터 기반 도구 2종(18·19번째 도구) 추가 및 검증

- 생활 도구 목록을 17종에서 **19종**으로 확장했다(`index.html`, `assets/app.js`, `assets/tools-extra.js`, `assets/extra.css`, `assets/public-data.js`).
  1. **한국 반입 주의 성분 검색**(`#tool/customs-ingredients`): 식품의약품안전처 '해외직구식품 국내 반입차단 대상 원료·성분' 공개 정보를 기반으로 미국 마트·영양제에서 빈번히 접하는 주요 반입차단 성분 34종(의약성분·마약/향정신성·부정물질·식품사용불가)을 영문/한글·이명으로 검색하고, 미국 영양제 `Supplement Facts` 텍스트를 붙여넣어 일괄 스캔할 수 있게 구현했다(`Pea Protein`이 `PEA`로 오탐되지 않도록 단축 약어 대소문자 구분 처리 포함). 법적 통관 보증이 아닌 참고용 안내와 식품안전나라 공식 확인 링크를 표시한다.
  2. **한·미 공휴일 · 음력 변환**(`#tool/kr-us-holidays`): 한국천문연구원 월력요항 기준 대한민국 법정·대체공휴일(2025~2027년)과 미국 OPM 연방 공휴일(2025~2027년, Observed 포함), 주미 대한민국 재외공관 휴무일(미국 연방 공휴일 + 한국 4대 국경일)을 제공하고, 1930~2050년 KST 기준 한국 음양력 표(44,207일 전수 검증, 오차 0건)를 정적 내장해 오프라인 음력↔양력 변환 및 올해/내년 음력 생일 계산을 지원한다.
- 정적 프라이버시 원칙(`connect-src 'none'`) 준수 및 자동 갱신 구조:
  - 브라우저에서는 외부 API를 호출하지 않으며 정적 데이터 스냅샷 `assets/public-data.js`만 읽는다.
  - `scripts/fetch-public-data.cjs` 및 주간 스케줄 워크플로(`.github/workflows/update-public-data.yml`)를 추가했다. 저장소 시크릿 `DATA_GO_KR_SERVICE_KEY` 등록 시 공공데이터포털 식약처 반입차단 원료 API와 한국천문연구원 특일 정보 API(`SpcdeInfoService/getRestDeInfo`)를 자동 동기화하고, 미등록 시 검증된 내장 스냅샷을 유지한다.
- 검증 결과:
  - `node scripts/fetch-public-data.cjs`: 1930~2050년 한국 음양력 44,207일 전수 라운드트립 검증 0건 불일치, `assets/public-data.js` 생성 PASS.
  - `npm run check`: HTML/JS 구문, 상대 경로, 벤더 해시, 금지 API 검사, `assets/public-data.js` 스키마(34종 성분·2025/2026/2027 공휴일·1930~2050 음양력 121행) PASS.
  - `npm run build` PASS.
  - `npm test`: Chromium·Firefox·모바일(375×812) 통합 **165/165 PASS (1.7분)** — 신규 테스트 `18`(성분 검색·분류·일괄 스캔·`Pea Protein` 오탐 방지) 및 `19`(오늘 현황·2026 공관 휴무 15건·음력 설날/윤6월/비윤달 오류/양력→음력 간지 변환) 포함, 원격 요청 0건, 콘솔 오류 0건, 스토리지 사용 0건, 모바일 가로 넘침 없음.
- 남은 제한: `DATA_GO_KR_SERVICE_KEY`를 이용한 공공데이터포털 실 API 호출 및 `.github/workflows/update-public-data.yml` 자동 커밋·배포는 사용자가 시크릿 등록 후 워크플로를 실행해야 검증할 수 있다. 식약처 전체 300여 종 원료는 시크릿 연동 전까지 주요 34종 스냅샷으로 제공된다.

## 2026-12-05 일일 1분 브리핑 칼럼 시스템 및 최근 1개월(31일치) 아카이브 발행

- 홈 상단에 **오늘의 1분 브리핑**(`#briefing-section`)을 추가했다(`index.html`, `assets/community.js`, `assets/extra.css`, `assets/columns-data.js`, `columns/YYYY-MM-DD.md`).
  - 텍스트만으로 완결되는 30초~1분(약 320~450자, 3문단) 에디토리얼 카드에 날짜·예상 읽기 시간·태그·**본문 발췌 구간별 인라인 원문 링크(`[구절][번호]` → `↗`)**·하단 참고 원문 목록을 제공한다.
  - 선택 로컬 이미지(`assets/columns/...`, AI 생성 그림 미사용)만 허용하고 외부 핫링크 이미지는 차단해 `img-src 'self' data: blob:` CSP를 유지한다.
  - 최근 10일 빠른 칩, 이전/다음 날짜 버튼, 전체 아카이브 드롭다운(`#briefingDateSelect`)으로 전 기간 날짜를 바로 전환할 수 있다.
- 검수·발행 파이프라인:
  - `scripts/build-columns.cjs` (`npm run build-columns`, `npm run build` 연동): `columns/YYYY-MM-DD.md` 중 `status: published`만 `assets/columns-data.js`로 빌드하고 `status: draft`는 자동 제외하며, 모든 인라인 번호(`[구절][번호]`)와 `https://` 출처 URL을 검증한다.
  - `scripts/draft-column.cjs` (`npm run draft-column`): API 키 없이 로컬 정액제 CLI(`agy -p` / `gemini -p`)로 초안(`status: draft`)을 생성할 수 있다.
- 발행 내역: `2026-12-05` 검수 발행본 + 최근 1개월(`2026-11-05`~`2026-12-04`) 실제 미주 한인 언론(라디오코리아·미주한국일보·미주중앙일보·미주조선일보·VOA 한국어) 일자별 헤드라인 기반 **총 31편**을 발행했다.
- 검증 결과:
  - `npm run build` (`build-columns` + `build`): 31편 빌드 PASS.
  - `npm run check`: HTML/JS 구문, 상대 경로, 벤더 해시, 금지 API, 31편 칼럼 스키마·출처 URL·인라인 인덱스 검증 PASS.
  - `npm test`: Chromium·Firefox·모바일(375×812) 통합 **168/168 PASS (1.7분)** — 신규 일일 브리핑 테스트(아카이브 드롭다운·날짜 전환·인라인 링크·잘못된 인덱스 안전 처리·외부 이미지 차단·원격 요청 0건·스토리지 0건·모바일 가로 넘침 없음) 포함.
- 남은 제한: 일일 브리핑 자동 초안 예약(`/schedule` 또는 로컬 cron)은 로컬 PC가 켜져 있는 시간대에만 동작하며, 현재는 요청 시 Antigravity 패널에서 수동 검수 후 발행하는 방식(방법 A)으로 운영한다.
