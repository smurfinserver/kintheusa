# KIN THE USA — 일일 1분 브리핑 칼럼 (`columns/`)

하루 소식을 30초~1분(약 300~480자) 분량으로 묶어 발행하는 정적 칼럼 디렉터리입니다.
미국 전역 브리핑(`columns/YYYY-MM-DD.md`)과 함께 7개 주요 한인 밀집 지역별 맞춤 브리핑(`columns/regions/<regionId>/YYYY-MM-DD.md`)을 지원합니다.

## 지원 지역 (`scripts/briefing-regions.cjs`)
- `all` — 미국 전역 (`columns/YYYY-MM-DD.md`)
- `az` — 아리조나 (피닉스 · 스코츠데일 · 챈들러 · 투손)
- `socal` — 남가주 (LA · 오렌지카운티 · 어바인 · 샌디에이고)
- `norcal` — 북가주 (샌프란시스코 · 실리콘밸리 · 산호세 · 베이지역)
- `tx` — 텍사스 (달라스 · 휴스턴 · 오스틴 · 캐롤튼)
- `wa` — 워싱턴주 (시애틀 · 벨뷰 · 타코마 · 페더럴웨이)
- `ny-nj` — 뉴저지·뉴욕 (뉴저지 포트리·팰팍 · 뉴욕시 맨해튼·플러싱)
- `philly` — 필라델피아 (필라델피아 · 몽고메리카운티 · 체리힐)

## 발행 워크플로
1. **자동 발행 (로컬 crontab)**: `npm run auto-briefing` 실행 시 미국 전역 및 7개 지역 브리핑을 순차 수집·생성·검증 후 `status: published`로 빌드·배포합니다(이미 발행된 지역·날짜는 자동 건너뜀). 특정 지역만 실행하려면 `--region az` 또는 `--regions az,socal` 옵션을 사용합니다.
2. **수동 초안 작성**: `npm run draft-column -- --refresh` (또는 특정 지역: `npm run draft-column -- --region az`) → `status: draft` 생성.
3. **검수 및 빌드**: `status: published`로 변경 → `npm run build-columns` → `npm run check && npm test`.

## 파일 형식 (`columns/YYYY-MM-DD.md` 또는 `columns/regions/<regionId>/YYYY-MM-DD.md`)
```markdown
---
date: 2026-12-05
region: az
status: draft
title: 제목 (25~45자 권장)
readSeconds: 45
tags: 아리조나, 생활경제, 한인사회
image:
imageAlt:
imageCredit:
sources:
  - 출처명 | 기사 제목 | https://원문URL
---

첫 번째 문단 (텍스트만으로 완결되도록 간결하게 작성).

두 번째 문단 (미국 거주 한인 생활 관점의 핵심 정리).
```

* 미국 전역 파일(`columns/YYYY-MM-DD.md`)은 `region` 필드를 생략할 수 있으며 기본값은 `all`입니다.
* `status: draft`인 파일은 `assets/columns-data.js` 빌드에 포함되지 않습니다.
* 본문에서 `[핵심 구절][1]` 형태로 적으면 `sources` 목록의 1번 원문 링크가 해당 구절에 인라인으로 연결됩니다(빌드 시 인덱스 유효성 자동 검증).
* `image`는 선택 항목이며, AI 생성 그림은 사용하지 않습니다. 직접 촬영한 사진이나 저작권 문제가 없는 실사 이미지를 `assets/columns/`에 저장한 뒤 상대 경로(`assets/columns/2026-12-05.jpg`)로 지정합니다.
