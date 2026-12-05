# KIN THE USA — 한인 소식 포털 & 커뮤니티 확장 아키텍처

## 1. 현재 정적 포털 구조 (Phase 1)

현재 KIN THE USA는 GitHub Pages 정적 호스팅과 도구 프라이버시 원칙(`connect-src 'none'`, 브라우저 내부 처리, `localStorage`·`IndexedDB` 비사용)을 유지하면서 미국 한인 소식·재외공관 공지·커뮤니티 허브를 통합 제공합니다.

- **데이터 스냅샷 (`assets/news-data.js`)**:
  - `scripts/fetch-news.cjs`가 GitHub Actions 스케줄(`.github/workflows/update-news.yml`, 6시간 간격 + 수동 실행)로 공개 피드·재외공관 공지 목록을 수집해 정적 파일로 생성합니다.
  - 정적 파일로 번들되므로 사용자 브라우저에서 언론사·외부 API로 백그라운드 네트워크 요청을 보내지 않습니다.
- **저작권 안전 원칙**:
  - 저장 및 표시 항목을 **제목(헤드라인), 출처명, 카테고리, 관할/지역 태그, 발행일, 원문 `https://` 직링크**로 엄격히 제한합니다.
  - 기사 본문, 발췌 문단, 기사 사진은 수집·저장·재게시하지 않으며, 사용자가 링크를 클릭할 때만 `target="_blank" rel="noopener noreferrer"`로 원출처로 이동합니다.
  - `scripts/check.cjs`가 매 빌드·배포 전 스키마, `https://` URL, 본문/이미지 필드 부재, 제목 길이 제한을 자동 검증합니다.
- **대상 출처**:
  - **대한민국 재외공관 공지 (`overseas.mofa.go.kr`)**: 주미국 대사관(워싱턴 D.C.), 주LA·주뉴욕·주샌프란시스코·주시카고·주애틀랜타·주휴스턴·주시애틀 총영사관
  - **미주 한인 언론 공개 RSS**: 라디오코리아(`radiokorea.com`), 미주중앙일보(`koreadaily.com`), 미주한국일보(`koreatimes.com`), 미주조선일보(`chosundaily.com`), VOA 한국어(`voakorea.com`)

## 2. 향후 자체 백엔드 커뮤니티 연동 설계 (Phase 2)

추후 별도 서버(예: `location/`과 동일한 자체 호스팅 인프라)에 커뮤니티 백엔드를 구축할 때 기존 홈페이지 UI와 도구 보안을 깨뜨리지 않고 확장할 수 있도록 아래 접점을 미리 분리해 두었습니다.

### 프론트엔드 어댑터 인터페이스 (`window.KIN_COMMUNITY_ADAPTER`)

`assets/community.js`는 기본적으로 정적 어댑터(`mode: "static"`)로 동작하며, 향후 외부 스크립트에서 `window.KIN_COMMUNITY_ADAPTER`를 등록하고 `window.KIN_PORTAL.refreshCommunity()`를 호출하면 동일한 채널 탭(`immigration`, `local`, `life`, `general`)과 카드 레이아웃에 실시간 게시글·글쓰기 폼을 그대로 마운트할 수 있습니다.

```js
window.KIN_COMMUNITY_ADAPTER = {
  mode: "api",
  label: "실시간 한인 커뮤니티",
  listPosts(channel) {
    // 반환 형식: [{ id, channel, pinned, title, summary, author, date, actionLabel, actionHref }]
  },
  renderComposer(slotElement) {
    // #communityComposerSlot 영역에 글쓰기/댓글 UI 마운트
  },
};
```

### 권장 보안·CSP 분리 전략

- **도구 페이지 격리 유지**: `index.html` 및 `tools/*.html`(여권·동의서·사진·PDF 도구)은 앞으로도 계속 `connect-src 'none'`을 유지하여 개인정보(주민등록번호·사진·PDF)가 네트워크로 유출될 가능성을 원천 차단합니다.
- **커뮤니티 전용 페이지 분리**: 실시간 글쓰기·댓글·로그인 API 호출이 필요해지면 별도 페이지(예: `community/index.html`)에서만 자체 커뮤니티 API 도메인으로 `connect-src`를 제한 허용하고, 메인 홈페이지의 `#community-section`은 최신 글 스냅샷·진입 허브 역할을 유지합니다.

### 권장 백엔드 API 초안 (자체 서버 도입 시)

- `GET /api/v1/posts?channel=local&cursor=...` — 채널별 게시글 목록
- `POST /api/v1/posts` — 게시글 작성 (레이트 리밋, 스팸 방지, 익명/닉네임 또는 OAuth)
- `GET /api/v1/posts/:id/comments` / `POST /api/v1/posts/:id/comments` — 댓글 조회·작성
- `POST /api/v1/reports` — 게시물 신고 및 스팸·권리침해 대응
