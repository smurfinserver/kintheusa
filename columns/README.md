# KIN THE USA — 일일 1분 브리핑 칼럼 (`columns/`)

하루 소식을 30초~1분(약 300~480자) 분량으로 묶어 발행하는 정적 칼럼 디렉터리입니다.

## 발행 워크플로 (Antigravity 패널 검수 · 방법 A)
1. **초안 작성**: Antigravity 패널에서 *"오늘 브리핑 초안 써줘"* 요청 (또는 로컬에서 `npm run draft-column -- --refresh` 실행 → 정액제 CLI `agy -p` 사용, API 키 불필요).
2. **검수**: 생성된 `columns/YYYY-MM-DD.md`(`status: draft`)를 패널에서 확인하고 수정 요청.
3. **발행**: 검수 승인 시 `status: published`로 변경 → `npm run build-columns` → `npm run check && npm test` → `main` 푸시로 GitHub Pages 자동 배포.

## 파일 형식 (`columns/YYYY-MM-DD.md`)
```markdown
---
date: 2026-12-05
status: draft
title: 제목 (25~45자 권장)
readSeconds: 45
tags: 이민·비자, 생활경제, 재외공관
image:
imageAlt:
imageCredit:
sources:
  - 출처명 | 기사 제목 | https://원문URL
---

첫 번째 문단 (텍스트만으로 완결되도록 간결하게 작성).

두 번째 문단 (미국 거주 한인 생활 관점의 핵심 정리).
```

* `status: draft`인 파일은 `assets/columns-data.js` 빌드에 포함되지 않습니다.
* 본문에서 `[핵심 구절][1]` 형태로 적으면 `sources` 목록의 1번 원문 링크가 해당 구절에 인라인으로 연결됩니다(빌드 시 인덱스 유효성 자동 검증).
* `image`는 선택 항목이며, AI 생성 그림은 사용하지 않습니다. 직접 촬영한 사진이나 저작권 문제가 없는 실사 이미지를 `assets/columns/`에 저장한 뒤 상대 경로(`assets/columns/2026-12-05.jpg`)로 지정합니다.
