#!/usr/bin/env node
"use strict";

/**
 * KIN THE USA — Public Government Data Snapshot Generator
 *
 * Generates the static browser data bundle `assets/public-data.js` so the site
 * stays 100% static (`connect-src 'none'`, zero API key exposure, zero remote
 * browser fetches).
 *
 * Data sources:
 *   1. 식품의약품안전처 (MFDS) 해외직구식품 국내 반입차단 대상 원료·성분
 *      - Curated high-frequency baseline for US-purchased supplements/foods
 *      - Optional live sync via data.go.kr Open API when DATA_GO_KR_SERVICE_KEY is set
 *   2. 한국천문연구원 (KASI) 특일 정보 (대한민국 법정공휴일·대체공휴일) & 음양력 표 (1930~2050)
 *      - Verified 2025–2027 statutory & substitute holidays + OPM US Federal Holidays
 *      - Optional live sync via data.go.kr SpcdeInfoService when DATA_GO_KR_SERVICE_KEY is set
 *      - Deterministic KST Korean lunar calendar table (1930–2050) verified day-by-day
 */

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const OUTPUT_PATH = path.resolve(__dirname, "..", "assets", "public-data.js");
const REQUEST_TIMEOUT_MS = 15000;
const HOLIDAY_YEARS = [2025, 2026, 2027];
const LUNAR_START_YEAR = 1930;
const LUNAR_END_YEAR = 2050;

const OFFICIAL_SOURCES = {
  mfdsAllbaro: "https://www.foodsafetykorea.go.kr/portal/board/board.do?menu_grp=MENU_NEW01&menu_no=4923",
  mfdsPortal: "https://www.foodsafetykorea.go.kr/",
  dataGoKr: "https://www.data.go.kr/",
  kasiCalendar: "https://astro.kasi.re.kr/life/pageView/5",
  opmHolidays: "https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/",
  customsUnipass: "https://unipass.customs.go.kr/",
};

/**
 * Curated baseline of real MFDS-restricted / blocked overseas direct-purchase
 * ingredients frequently encountered in US supplements, snacks, and OTC products.
 * Categories:
 *   - "medicine": 의약성분·전문의약품
 *   - "narcotic": 마약·향정신성 성분
 *   - "adulterant": 부정물질·유해성분
 *   - "nonfood": 식품 사용 불가 원료
 */
const BASELINE_INGREDIENTS = [
  {
    id: "melatonin",
    nameKo: "멜라토닌",
    nameEn: "Melatonin",
    aliases: ["N-acetyl-5-methoxytryptamine", "Plant Melatonin", "Tart Cherry Melatonin", "수면 젤리", "수면 보조제"],
    category: "medicine",
    categoryLabel: "의약성분",
    commonIn: "미국 마트·코스트코 수면 젤리(Gummies), 슬립 에이드, 시차 적응 영양제",
    reason: "국내 전문의약품 성분으로 의사 처방이 필요하며, 천연·식물성 표기나 함량·제형과 무관하게 해외직구 통관이 차단됩니다.",
  },
  {
    id: "cbd",
    nameKo: "칸나비디올 (CBD)",
    nameEn: "Cannabidiol",
    aliases: ["CBD", "Hemp Extract", "Full Spectrum Hemp", "Broad Spectrum Hemp", "Cannabis", "대마 추출물"],
    category: "narcotic",
    categoryLabel: "마약·향정신성",
    commonIn: "미국 합법 주에서 판매되는 CBD 젤리, 오일, 크림, 음료, 반려동물 간식",
    reason: "대마 유래 성분으로 국내 마약류 관리에 관한 법률 적용 대상이며 해외직구·휴대 반입 모두 엄격히 금지됩니다.",
  },
  {
    id: "thc",
    nameKo: "테트라히드로칸나비놀 (THC)",
    nameEn: "Tetrahydrocannabinol",
    aliases: ["THC", "Delta-8", "Delta-9", "Delta-10", "Marijuana", "Cannabinoid", "대마초"],
    category: "narcotic",
    categoryLabel: "마약·향정신성",
    commonIn: "미국 내 대마 함유 젤리, 초콜릿, 베이프, 에디블(Edibles)",
    reason: "대마의 주요 환각 성분으로 국내 반입 시 마약류 밀수로 처벌 대상이 되며 전면 차단됩니다.",
  },
  {
    id: "5-htp",
    nameKo: "5-하이드록시트립토판 (5-HTP)",
    nameEn: "5-Hydroxytryptophan",
    aliases: ["5-HTP", "5HTP", "Oxitriptan", "Griffonia simplicifolia", "그리포니아"],
    category: "medicine",
    categoryLabel: "의약성분",
    commonIn: "수면 보조제, 기분 전환·우울 완화 영양제, 식욕 억제 보충제",
    reason: "국내에서 안전성 우려 및 의약성분 관리 대상으로 해외직구식품 국내 반입차단 대상 원료·성분에 지정되어 있습니다.",
  },
  {
    id: "dhea",
    nameKo: "디하이드로에피안드로스테론 (DHEA)",
    nameEn: "Dehydroepiandrosterone",
    aliases: ["DHEA", "7-Keto DHEA", "Prasterone", "호르몬 보충제"],
    category: "medicine",
    categoryLabel: "의약성분",
    commonIn: "노화 방지, 갱년기·호르몬 균형, 남성·여성 활력 보충제",
    reason: "스테로이드 호르몬 전구체이자 국내 전문의약품 성분으로 식품 원료 사용 및 해외직구 반입이 차단됩니다.",
  },
  {
    id: "st-johns-wort",
    nameKo: "세인트존스워트 (성요한풀)",
    nameEn: "St. John's Wort",
    aliases: ["Hypericum perforatum", "Hypericin", "Saint John's Wort", "성요한초"],
    category: "medicine",
    categoryLabel: "의약성분",
    commonIn: "미국 기분 안정·스트레스 완화 허브 캡슐, 허브티",
    reason: "국내 일반의약품 성분이며 경구피임약·항응고제 등 다른 약물과 심각한 상호작용 우려로 식품 반입이 제한됩니다.",
  },
  {
    id: "ashwagandha",
    nameKo: "아슈와간다",
    nameEn: "Ashwagandha",
    aliases: ["Withania somnifera", "KSM-66", "Sensoril", "Indian Ginseng", "아쉬와간다"],
    category: "nonfood",
    categoryLabel: "식품사용불가",
    commonIn: "스트레스 완화, 코르티솔 조절, 수면·운동 회복 아답토젠 영양제",
    reason: "국내 식품 원료로 안전성·기준이 정식 승인되지 않아 해외직구 통관 보류 및 반입 주의 대상으로 관리됩니다.",
  },
  {
    id: "sennosides",
    nameKo: "센노사이드",
    nameEn: "Sennosides",
    aliases: ["Sennoside A", "Sennoside B", "Senna", "Senna Leaf", "Cassia angustifolia", "센나", "센나엽"],
    category: "medicine",
    categoryLabel: "의약성분",
    commonIn: "미국 디톡스 티, 변비 완화 차(Smooth Move 등), 다이어트 보조제",
    reason: "의약품 용도의 강력한 자극성 하제 성분으로 복통·설사·구토 등 부작용 우려가 있어 식품 반입이 차단됩니다.",
  },
  {
    id: "cascara-sagrada",
    nameKo: "카스카라 사그라다",
    nameEn: "Cascara Sagrada",
    aliases: ["Cascaroside", "Rhamnus purshiana", "Frangula purshiana", "카스카로사이드"],
    category: "nonfood",
    categoryLabel: "식품사용불가",
    commonIn: "장 청소(Colon Cleanse), 배변·디톡스 캡슐",
    reason: "하이드록시안트라센 유도체 계열로 장기 복용 시 장 기능 저하 및 안전성 우려가 있어 식품 원료 사용 및 반입이 차단됩니다.",
  },
  {
    id: "yohimbine",
    nameKo: "요힘빈",
    nameEn: "Yohimbine",
    aliases: ["Yohimbe", "Pausinystalia yohimbe", "Yohimbine HCl", "요힘베"],
    category: "medicine",
    categoryLabel: "의약성분",
    commonIn: "체지방 연소제(Fat Burner), 남성 활력·운동 전 부스터",
    reason: "심박수 증가·고혈압·환각 등 심각한 부작용 우려로 국내 반입차단 대상 의약성분에 지정되어 있습니다.",
  },
  {
    id: "rauwolscine",
    nameKo: "라울신 (알파-요힘빈)",
    nameEn: "Rauwolscine",
    aliases: ["Alpha-Yohimbine", "Rauwolfia vomitoria", "Rauwolfia serpentina", "라울월피아"],
    category: "medicine",
    categoryLabel: "의약성분",
    commonIn: "고강도 프리워크아웃(Pre-workout), 다이어트 부스터",
    reason: "요힘빈과 유사한 심혈관계 부작용(혈압 상승·빈맥) 우려로 국내 반입이 차단됩니다.",
  },
  {
    id: "ephedra",
    nameKo: "에페드린 · 마황",
    nameEn: "Ephedrine",
    aliases: ["Ephedra", "Ma Huang", "Pseudoephedrine", "에페드라", "마황"],
    category: "narcotic",
    categoryLabel: "마약·향정신성",
    commonIn: "다이어트 보조제, 에너지·체중감량 부스터, 일부 해외 감기약",
    reason: "심각한 중추신경계 및 심혈관 부작용 우려로 마약류·의약성분 기준에 따라 엄격히 통관이 금지됩니다.",
  },
  {
    id: "sibutramine",
    nameKo: "시부트라민",
    nameEn: "Sibutramine",
    aliases: ["Desmethylsibutramine", "Didesmethylsibutramine", "리덕틸"],
    category: "adulterant",
    categoryLabel: "부정물질",
    commonIn: "비인증 해외 다이어트 캡슐, 체중감량 커피·젤리",
    reason: "심장마비·뇌졸중 등 심혈관계 위험으로 퇴출된 의약성분이며 식품 검출 시 즉시 반입이 차단됩니다.",
  },
  {
    id: "sildenafil",
    nameKo: "실데나필",
    nameEn: "Sildenafil",
    aliases: ["Homosildenafil", "Tadalafil", "Vardenafil", "타다라필", "바데나필"],
    category: "adulterant",
    categoryLabel: "부정물질",
    commonIn: "해외 남성 활력 캔디·꿀·캡슐(정력제 표방 제품)",
    reason: "발기부전 치료용 전문의약품 성분 및 유사 부정물질로, 식품 불법 첨가 시 심혈관 부작용 위험이 커 전면 차단됩니다.",
  },
  {
    id: "l-citrulline",
    nameKo: "L-시트룰린",
    nameEn: "L-Citrulline",
    aliases: ["Citrulline", "Citrulline Malate", "시트룰린 말레이트"],
    category: "nonfood",
    categoryLabel: "식품사용불가",
    commonIn: "미국 헬스·운동 전 부스터(Pre-workout), 펌핑·혈류 개선 아미노산 파우더",
    reason: "국내 기준상 식품 원료로 안전성이 입증되지 않아 해외직구 반입차단 대상 원료·성분으로 통관이 보류됩니다.",
  },
  {
    id: "agmatine",
    nameKo: "아그마틴",
    nameEn: "Agmatine",
    aliases: ["Agmatine Sulfate", "아그마틴 설페이트"],
    category: "nonfood",
    categoryLabel: "식품사용불가",
    commonIn: "운동 전 부스터(Pre-workout), 근육 펌핑·회복 보충제",
    reason: "식품 원료로 안전성이 입증되지 않아 국내 반입차단 대상 성분으로 지정되어 있습니다.",
  },
  {
    id: "dmaa",
    nameKo: "디엠에이에이 (DMAA)",
    nameEn: "1,3-Dimethylamylamine",
    aliases: ["DMAA", "Methylhexanamine", "Geranamine", "DMHA", "2-Aminoisoheptane"],
    category: "adulterant",
    categoryLabel: "부정물질",
    commonIn: "고카페인 운동 부스터, 체중감량 에너지 보충제",
    reason: "강력한 중추신경 자극제로 혈압 급상승·심장마비·뇌출혈 위험이 있어 엄격히 반입이 차단됩니다.",
  },
  {
    id: "bacopa",
    nameKo: "바코파 (바코파 몬니에리)",
    nameEn: "Bacopa Monnieri",
    aliases: ["Bacopa", "Brahmi", "브라미"],
    category: "nonfood",
    categoryLabel: "식품사용불가",
    commonIn: "기억력·집중력 개선 뇌 건강 영양제(Nootropics)",
    reason: "국내 식품 원료 기준·규격이 충족되지 않아 해외직구식품 반입차단 대상 원료로 지정되어 있습니다.",
  },
  {
    id: "kava-kava",
    nameKo: "카바 카바",
    nameEn: "Kava Kava",
    aliases: ["Piper methysticum", "Kavalactone", "Kava", "카바"],
    category: "nonfood",
    categoryLabel: "식품사용불가",
    commonIn: "불안 완화·릴렉스 허브티, 수면·진정 보충제",
    reason: "심각한 간 독성 부작용 우려로 국내 식품 사용 및 해외직구 반입이 금지되어 있습니다.",
  },
  {
    id: "pueraria-mirifica",
    nameKo: "푸에라리아 미리피카",
    nameEn: "Pueraria Mirifica",
    aliases: ["Pueraria", "Kwao Krua", "푸에라리아"],
    category: "nonfood",
    categoryLabel: "식품사용불가",
    commonIn: "여성 갱년기·가슴 탄력·뷰티 표방 보충제",
    reason: "에스트로겐 수용체 활성화로 인한 내분비계 교란 우려가 있어 식품에 사용할 수 없는 원료로 차단됩니다.",
  },
  {
    id: "black-cohosh",
    nameKo: "블랙코호시 (승마)",
    nameEn: "Black Cohosh",
    aliases: ["Actaea racemosa", "Cimicifuga racemosa", "승마 추출물"],
    category: "nonfood",
    categoryLabel: "식품사용불가",
    commonIn: "미국 여성 갱년기 완화 보충제(Estroven 등 일부 제품 확인 필요)",
    reason: "간 손상 등 안전성 우려 및 의약품 원료 분류로 식품 원료 사용과 해외직구 반입이 차단됩니다.",
  },
  {
    id: "berberine",
    nameKo: "베르베린",
    nameEn: "Berberine",
    aliases: ["Berberine HCl", "Goldenseal", "골든실"],
    category: "medicine",
    categoryLabel: "의약성분",
    commonIn: "혈당 관리·체중 조절·대사 건강 보충제",
    reason: "국내에서 식품에 사용할 수 없는 의약성분 및 해외직구 반입차단 대상 성분으로 관리됩니다.",
  },
  {
    id: "phenibut",
    nameKo: "페니부트",
    nameEn: "Phenibut",
    aliases: ["Beta-phenyl-GABA", "4-Amino-3-phenylbutyric acid"],
    category: "narcotic",
    categoryLabel: "마약·향정신성",
    commonIn: "불안 완화·수면·기분 개선 누트로픽(Nootropic) 보충제",
    reason: "의존성 및 금단 증상 우려가 큰 향정신성·마약류 관리 대상으로 국내 반입이 전면 금지됩니다.",
  },
  {
    id: "kratom",
    nameKo: "크라톰 (미트라지니아)",
    nameEn: "Kratom",
    aliases: ["Mitragyna speciosa", "Mitragynine", "7-Hydroxymitragynine"],
    category: "narcotic",
    categoryLabel: "마약·향정신성",
    commonIn: "미국 일부 주 편의점·온라인 에너지 샷, 통증·기분 완화 파우더",
    reason: "환각 및 오남용 우려로 마약류(향정신성 알칼로이드 포함)로 지정되어 국내 반입이 엄격히 금지됩니다.",
  },
  {
    id: "piracetam",
    nameKo: "피라세탐",
    nameEn: "Piracetam",
    aliases: ["Aniracetam", "Oxiracetam", "Noopept", "아니라세탐"],
    category: "medicine",
    categoryLabel: "의약성분",
    commonIn: "인지기능·기억력 강화 누트로픽 보충제",
    reason: "의사 처방이 필요한 의약품 성분으로 식품·보충제 형태의 해외직구 반입이 금지되어 있습니다.",
  },
  {
    id: "phenylethylamine",
    nameKo: "페닐에틸아민 (PEA)",
    nameEn: "Phenylethylamine",
    aliases: ["Beta-Phenylethylamine", "PEA", "BMPEA"],
    category: "narcotic",
    categoryLabel: "마약·향정신성",
    commonIn: "체중감량·기분 전환·운동 집중력 부스터",
    reason: "중추신경계 자극 및 오남용 위험으로 향정신성·의약성분 유사 물질 기준에 따라 반입이 차단됩니다.",
  },
  {
    id: "icariin",
    nameKo: "이카린 (삼지구엽초)",
    nameEn: "Icariin",
    aliases: ["Horny Goat Weed", "Epimedium", "음양곽", "삼지구엽초"],
    category: "medicine",
    categoryLabel: "의약성분",
    commonIn: "남성 활력·스태미나 보충제",
    reason: "식품에 사용할 수 없는 한약·의약 원료 성분으로 어지러움·구토 등 부작용 우려가 있어 반입이 차단됩니다.",
  },
  {
    id: "mucuna-pruriens",
    nameKo: "무쿠나 (엘-도파)",
    nameEn: "Mucuna Pruriens",
    aliases: ["L-DOPA", "Levodopa", "Velvet Bean", "벨벳빈", "레보도파"],
    category: "medicine",
    categoryLabel: "의약성분",
    commonIn: "도파민·집중력 강화, 수험생·남성 활력 보충제",
    reason: "파킨슨병 치료제 성분인 L-DOPA를 함유하고 있어 오남용 시 신경계 부작용 우려로 반입이 금지됩니다.",
  },
  {
    id: "vinpocetine",
    nameKo: "빈포세틴",
    nameEn: "Vinpocetine",
    aliases: ["Vinca minor", "Periwinkle Extract", "빈카 마이너"],
    category: "medicine",
    categoryLabel: "의약성분",
    commonIn: "뇌 혈류·기억력·집중력 개선 영양제",
    reason: "뇌혈관 질환 치료용 전문의약품 성분으로 안전성 우려가 있어 해외직구 통관이 차단됩니다.",
  },
  {
    id: "pregnenolone",
    nameKo: "프레그네놀론",
    nameEn: "Pregnenolone",
    aliases: ["Pregnenolone Micronized", "호르몬 전구체"],
    category: "medicine",
    categoryLabel: "의약성분",
    commonIn: "기억력·호르몬 밸런스·안티에이징 보충제",
    reason: "스테로이드 호르몬 전구체로 호르몬 교란 우려가 있으며 국내 식품 원료로 미승인되어 반입이 제한됩니다.",
  },
  {
    id: "tongkat-ali",
    nameKo: "통캇알리",
    nameEn: "Tongkat Ali",
    aliases: ["Eurycoma longifolia", "Longjack", "롱잭"],
    category: "nonfood",
    categoryLabel: "식품사용불가",
    commonIn: "남성 호르몬·활력 부스터, 운동 보충제",
    reason: "식품으로서 안전성과 건전성이 입증되지 않아 국내 반입 및 유통이 금지된 원료입니다.",
  },
  {
    id: "hoodia",
    nameKo: "후디아 (후디아 고르도니)",
    nameEn: "Hoodia Gordonii",
    aliases: ["Hoodia", "식욕억제 선인장"],
    category: "nonfood",
    categoryLabel: "식품사용불가",
    commonIn: "식욕 억제·체중감량 다이어트 보충제",
    reason: "안전성과 유효성이 검증되지 않은 미승인 원료로 다이어트 표방 해외직구 식품에서 적발 시 즉시 차단됩니다.",
  },
  {
    id: "synephrine",
    nameKo: "시네프린 (비터오렌지 고함량)",
    nameEn: "Synephrine",
    aliases: ["p-Synephrine", "Bitter Orange Extract", "Citrus aurantium", "지실"],
    category: "adulterant",
    categoryLabel: "부정물질",
    commonIn: "다이어트 팻버너(Fat Burner), 열발생 체중감량제",
    reason: "카페인 등과 복합 섭취 시 혈압 상승·심박수 증가 등 심혈관계 부작용 우려로 반입차단 관리 대상에 포함됩니다.",
  },
  {
    id: "huperzine-a",
    nameKo: "후페르진 A",
    nameEn: "Huperzine A",
    aliases: ["Huperzia serrata", "Toothed Clubmoss", "뱀톱"],
    category: "medicine",
    categoryLabel: "의약성분",
    commonIn: "기억력·집중력 강화 누트로픽, 운동 집중 부스터",
    reason: "아세틸콜린 분해효소 억제 작용을 하는 의약성분 계열로 오남용 시 메스꺼움·서맥 등 부작용 우려로 반입 주의·차단 대상입니다.",
  },
];

/**
 * Verified Korean statutory & substitute holidays (2025–2027) based on KASI 월력요항.
 * `consulate4` marks the 4 Korean National Days observed by ROK diplomatic missions in the US
 * (3·1절, 광복절, 개천절, 한글날). Note: 제헌절 re-designation (2026–2027) is marked separately
 * so users know to confirm each consulate's annual closure notice.
 */
const BASELINE_KR_HOLIDAYS = {
  2025: [
    { date: "2025-01-01", name: "신정", isSubstitute: false, consulate4: false },
    { date: "2025-01-28", name: "설날 연휴", isSubstitute: false, consulate4: false },
    { date: "2025-01-29", name: "설날", isSubstitute: false, consulate4: false },
    { date: "2025-01-30", name: "설날 연휴", isSubstitute: false, consulate4: false },
    { date: "2025-03-01", name: "3·1절", isSubstitute: false, consulate4: true },
    { date: "2025-03-03", name: "3·1절 대체공휴일", isSubstitute: true, consulate4: false },
    { date: "2025-05-05", name: "어린이날 · 부처님오신날", isSubstitute: false, consulate4: false },
    { date: "2025-05-06", name: "대체공휴일", isSubstitute: true, consulate4: false },
    { date: "2025-06-06", name: "현충일", isSubstitute: false, consulate4: false },
    { date: "2025-08-15", name: "광복절", isSubstitute: false, consulate4: true },
    { date: "2025-10-03", name: "개천절", isSubstitute: false, consulate4: true },
    { date: "2025-10-05", name: "추석 연휴", isSubstitute: false, consulate4: false },
    { date: "2025-10-06", name: "추석", isSubstitute: false, consulate4: false },
    { date: "2025-10-07", name: "추석 연휴", isSubstitute: false, consulate4: false },
    { date: "2025-10-08", name: "추석 대체공휴일", isSubstitute: true, consulate4: false },
    { date: "2025-10-09", name: "한글날", isSubstitute: false, consulate4: true },
    { date: "2025-12-25", name: "기독탄신일 (성탄절)", isSubstitute: false, consulate4: false },
  ],
  2026: [
    { date: "2026-01-01", name: "신정", isSubstitute: false, consulate4: false },
    { date: "2026-02-16", name: "설날 연휴", isSubstitute: false, consulate4: false },
    { date: "2026-02-17", name: "설날", isSubstitute: false, consulate4: false },
    { date: "2026-02-18", name: "설날 연휴", isSubstitute: false, consulate4: false },
    { date: "2026-03-01", name: "3·1절", isSubstitute: false, consulate4: true },
    { date: "2026-03-02", name: "3·1절 대체공휴일", isSubstitute: true, consulate4: false },
    { date: "2026-05-05", name: "어린이날", isSubstitute: false, consulate4: false },
    { date: "2026-05-24", name: "부처님오신날", isSubstitute: false, consulate4: false },
    { date: "2026-05-25", name: "부처님오신날 대체공휴일", isSubstitute: true, consulate4: false },
    { date: "2026-06-03", name: "제9회 전국동시지방선거", isSubstitute: false, consulate4: false },
    { date: "2026-06-06", name: "현충일", isSubstitute: false, consulate4: false },
    { date: "2026-07-17", name: "제헌절", isSubstitute: false, consulate4: false },
    { date: "2026-08-15", name: "광복절", isSubstitute: false, consulate4: true },
    { date: "2026-08-17", name: "광복절 대체공휴일", isSubstitute: true, consulate4: false },
    { date: "2026-09-24", name: "추석 연휴", isSubstitute: false, consulate4: false },
    { date: "2026-09-25", name: "추석", isSubstitute: false, consulate4: false },
    { date: "2026-09-26", name: "추석 연휴", isSubstitute: false, consulate4: false },
    { date: "2026-10-03", name: "개천절", isSubstitute: false, consulate4: true },
    { date: "2026-10-05", name: "개천절 대체공휴일", isSubstitute: true, consulate4: false },
    { date: "2026-10-09", name: "한글날", isSubstitute: false, consulate4: true },
    { date: "2026-12-25", name: "기독탄신일 (성탄절)", isSubstitute: false, consulate4: false },
  ],
  2027: [
    { date: "2027-01-01", name: "신정", isSubstitute: false, consulate4: false },
    { date: "2027-02-06", name: "설날 연휴", isSubstitute: false, consulate4: false },
    { date: "2027-02-07", name: "설날", isSubstitute: false, consulate4: false },
    { date: "2027-02-08", name: "설날 연휴", isSubstitute: false, consulate4: false },
    { date: "2027-02-09", name: "설날 대체공휴일", isSubstitute: true, consulate4: false },
    { date: "2027-03-01", name: "3·1절", isSubstitute: false, consulate4: true },
    { date: "2027-05-05", name: "어린이날", isSubstitute: false, consulate4: false },
    { date: "2027-05-13", name: "부처님오신날", isSubstitute: false, consulate4: false },
    { date: "2027-06-06", name: "현충일", isSubstitute: false, consulate4: false },
    { date: "2027-07-17", name: "제헌절", isSubstitute: false, consulate4: false },
    { date: "2027-07-19", name: "제헌절 대체공휴일", isSubstitute: true, consulate4: false },
    { date: "2027-08-15", name: "광복절", isSubstitute: false, consulate4: true },
    { date: "2027-08-16", name: "광복절 대체공휴일", isSubstitute: true, consulate4: false },
    { date: "2027-09-14", name: "추석 연휴", isSubstitute: false, consulate4: false },
    { date: "2027-09-15", name: "추석", isSubstitute: false, consulate4: false },
    { date: "2027-09-16", name: "추석 연휴", isSubstitute: false, consulate4: false },
    { date: "2027-10-03", name: "개천절", isSubstitute: false, consulate4: true },
    { date: "2027-10-04", name: "개천절 대체공휴일", isSubstitute: true, consulate4: false },
    { date: "2027-10-09", name: "한글날", isSubstitute: false, consulate4: true },
    { date: "2027-10-11", name: "한글날 대체공휴일", isSubstitute: true, consulate4: false },
    { date: "2027-12-25", name: "기독탄신일 (성탄절)", isSubstitute: false, consulate4: false },
    { date: "2027-12-27", name: "성탄절 대체공휴일", isSubstitute: true, consulate4: false },
  ],
};

/**
 * Verified US Federal Holidays (OPM observed schedule, 2025–2027).
 * ROK diplomatic missions in the US close on US federal holidays + 4 Korean National Days.
 */
const US_FEDERAL_HOLIDAYS = {
  2025: [
    { date: "2025-01-01", nameKo: "신정", nameEn: "New Year's Day", observed: false },
    { date: "2025-01-20", nameKo: "마틴 루터 킹 주니어의 날", nameEn: "Martin Luther King Jr. Day", observed: false },
    { date: "2025-02-17", nameKo: "대통령의 날", nameEn: "Washington's Birthday", observed: false },
    { date: "2025-05-26", nameKo: "메모리얼 데이 (현충일)", nameEn: "Memorial Day", observed: false },
    { date: "2025-06-19", nameKo: "준틴스 (노예해방일)", nameEn: "Juneteenth National Independence Day", observed: false },
    { date: "2025-07-04", nameKo: "미국 독립기념일", nameEn: "Independence Day", observed: false },
    { date: "2025-09-01", nameKo: "미국 노동절", nameEn: "Labor Day", observed: false },
    { date: "2025-10-13", nameKo: "콜럼버스의 날", nameEn: "Columbus Day", observed: false },
    { date: "2025-11-11", nameKo: "재향군인의 날", nameEn: "Veterans Day", observed: false },
    { date: "2025-11-27", nameKo: "추수감사절", nameEn: "Thanksgiving Day", observed: false },
    { date: "2025-12-25", nameKo: "크리스마스", nameEn: "Christmas Day", observed: false },
  ],
  2026: [
    { date: "2026-01-01", nameKo: "신정", nameEn: "New Year's Day", observed: false },
    { date: "2026-01-19", nameKo: "마틴 루터 킹 주니어의 날", nameEn: "Martin Luther King Jr. Day", observed: false },
    { date: "2026-02-16", nameKo: "대통령의 날", nameEn: "Washington's Birthday", observed: false },
    { date: "2026-05-25", nameKo: "메모리얼 데이 (현충일)", nameEn: "Memorial Day", observed: false },
    { date: "2026-06-19", nameKo: "준틴스 (노예해방일)", nameEn: "Juneteenth National Independence Day", observed: false },
    { date: "2026-07-03", nameKo: "미국 독립기념일 (대체 휴무)", nameEn: "Independence Day (Observed)", observed: true },
    { date: "2026-09-07", nameKo: "미국 노동절", nameEn: "Labor Day", observed: false },
    { date: "2026-10-12", nameKo: "콜럼버스의 날", nameEn: "Columbus Day", observed: false },
    { date: "2026-11-11", nameKo: "재향군인의 날", nameEn: "Veterans Day", observed: false },
    { date: "2026-11-26", nameKo: "추수감사절", nameEn: "Thanksgiving Day", observed: false },
    { date: "2026-12-25", nameKo: "크리스마스", nameEn: "Christmas Day", observed: false },
  ],
  2027: [
    { date: "2027-01-01", nameKo: "신정", nameEn: "New Year's Day", observed: false },
    { date: "2027-01-18", nameKo: "마틴 루터 킹 주니어의 날", nameEn: "Martin Luther King Jr. Day", observed: false },
    { date: "2027-02-15", nameKo: "대통령의 날", nameEn: "Washington's Birthday", observed: false },
    { date: "2027-05-31", nameKo: "메모리얼 데이 (현충일)", nameEn: "Memorial Day", observed: false },
    { date: "2027-06-18", nameKo: "준틴스 (대체 휴무)", nameEn: "Juneteenth (Observed)", observed: true },
    { date: "2027-07-05", nameKo: "미국 독립기념일 (대체 휴무)", nameEn: "Independence Day (Observed)", observed: true },
    { date: "2027-09-06", nameKo: "미국 노동절", nameEn: "Labor Day", observed: false },
    { date: "2027-10-11", nameKo: "콜럼버스의 날", nameEn: "Columbus Day", observed: false },
    { date: "2027-11-11", nameKo: "재향군인의 날", nameEn: "Veterans Day", observed: false },
    { date: "2027-11-25", nameKo: "추수감사절", nameEn: "Thanksgiving Day", observed: false },
    { date: "2027-12-24", nameKo: "크리스마스 (대체 휴무)", nameEn: "Christmas Day (Observed)", observed: true },
    { date: "2027-12-31", nameKo: "2028 신정 (대체 휴무)", nameEn: "New Year's Day 2028 (Observed)", observed: true },
  ],
};

/**
 * Build a deterministic, compact Korean lunar table (1930–2050) from ICU's `dangi`
 * (KST-based Korean lunar calendar) and mathematically verify every single day
 * round-trip (44,000+ days) so zero off-by-one discrepancies can ever occur.
 *
 * Format per lunar year `y` (index `y - LUNAR_START_YEAR`):
 *   [newYearMonth, newYearDay, leapMonth, monthLengthsMask]
 * where bit `i` of `monthLengthsMask` is 1 for a 30-day month, 0 for a 29-day month
 * across the 12 (or 13 if leapMonth > 0) months of that lunar year in chronological order.
 */
function buildAndVerifyKoreanLunarTable() {
  const DAY_MS = 86400000;
  const fmt = new Intl.DateTimeFormat("en-US", {
    calendar: "dangi",
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });

  function readDangi(utcNoonMs) {
    const parts = fmt.formatToParts(new Date(utcNoonMs));
    let year = 0,
      month = 0,
      isLeap = false,
      day = 0;
    for (const p of parts) {
      if (p.type === "relatedYear" || (p.type === "year" && !year))
        year = Number(p.value);
      else if (p.type === "month") {
        isLeap = p.value.endsWith("bis");
        month = Number(p.value.replace(/bis$/, ""));
      } else if (p.type === "day") day = Number(p.value);
    }
    return { year, month, isLeap, day };
  }

  // Scan from 1930-01-01 to 2051-03-01 (UTC noon = 21:00 KST on same date)
  const startMs = Date.UTC(LUNAR_START_YEAR, 0, 1, 12, 0, 0);
  const endMs = Date.UTC(LUNAR_END_YEAR + 1, 2, 1, 12, 0, 0);

  const yearsData = new Map();
  let prev = null;

  for (let ms = startMs; ms <= endMs; ms += DAY_MS) {
    const cur = readDangi(ms);
    if (cur.year >= LUNAR_START_YEAR && cur.year <= LUNAR_END_YEAR) {
      if (!yearsData.has(cur.year)) {
        const dt = new Date(ms);
        assert.equal(cur.month, 1, `Year ${cur.year} must start at lunar month 1`);
        assert.equal(cur.day, 1, `Year ${cur.year} must start at lunar day 1`);
        yearsData.set(cur.year, {
          newYearMonth: dt.getUTCMonth() + 1,
          newYearDay: dt.getUTCDate(),
          leapMonth: 0,
          months: [],
        });
      }
    }

    if (
      prev &&
      prev.year >= LUNAR_START_YEAR &&
      prev.year <= LUNAR_END_YEAR &&
      (prev.year !== cur.year ||
        prev.month !== cur.month ||
        prev.isLeap !== cur.isLeap)
    ) {
      const info = yearsData.get(prev.year);
      assert(prev.day === 29 || prev.day === 30, `Invalid month length ${prev.day} in ${prev.year}`);
      if (prev.isLeap) info.leapMonth = prev.month;
      info.months.push(prev.day);
    }
    prev = cur;
  }

  const rows = [];
  for (let y = LUNAR_START_YEAR; y <= LUNAR_END_YEAR; y++) {
    const info = yearsData.get(y);
    assert(info, `Missing lunar year ${y}`);
    const expectedCount = info.leapMonth > 0 ? 13 : 12;
    assert.equal(info.months.length, expectedCount, `Month count mismatch for ${y}`);
    let mask = 0;
    for (let i = 0; i < info.months.length; i++) {
      if (info.months[i] === 30) mask |= 1 << i;
    }
    rows.push([info.newYearMonth, info.newYearDay, info.leapMonth, mask]);
  }

  // Round-trip verify EVERY day from 1930-01-30 to 2050-12-31
  const firstNewYear = Date.UTC(LUNAR_START_YEAR, rows[0][0] - 1, rows[0][1], 12, 0, 0);
  let checkedDays = 0;
  for (let y = LUNAR_START_YEAR; y <= LUNAR_END_YEAR; y++) {
    const [nyM, nyD, leapM, mask] = rows[y - LUNAR_START_YEAR];
    let ms = Date.UTC(y, nyM - 1, nyD, 12, 0, 0);
    const monthsSeq = [];
    for (let m = 1; m <= 12; m++) {
      monthsSeq.push({ month: m, isLeap: false });
      if (leapM === m) monthsSeq.push({ month: m, isLeap: true });
    }
    for (let idx = 0; idx < monthsSeq.length; idx++) {
      const len = mask & (1 << idx) ? 30 : 29;
      for (let d = 1; d <= len; d++) {
        const expected = readDangi(ms);
        assert.equal(expected.year, y);
        assert.equal(expected.month, monthsSeq[idx].month);
        assert.equal(expected.isLeap, monthsSeq[idx].isLeap);
        assert.equal(expected.day, d);
        ms += DAY_MS;
        checkedDays++;
      }
    }
  }
  assert(Number.isFinite(firstNewYear) && checkedDays > 44000);
  console.log(`Korean lunar table (${LUNAR_START_YEAR}–${LUNAR_END_YEAR}): verified ${checkedDays} days with 0 mismatches.`);

  return {
    startYear: LUNAR_START_YEAR,
    endYear: LUNAR_END_YEAR,
    rows,
  };
}

async function fetchJsonWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "KIN-THE-USA-PublicDataBot/1.0",
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function classifyKoreanNational4(name) {
  return /^(삼일절|3·1절|광복절|개천절|한글날)$/.test(String(name || "").trim());
}

async function fetchKasiHolidays(serviceKey) {
  const out = {};
  for (const year of HOLIDAY_YEARS) {
    const url =
      `https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo` +
      `?serviceKey=${encodeURIComponent(serviceKey)}&solYear=${year}&numOfRows=50&_type=json`;
    const json = await fetchJsonWithTimeout(url);
    const rawItems = json?.response?.body?.items?.item;
    const list = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];
    const parsed = list
      .filter((it) => it && it.isHoliday === "Y" && String(it.locdate).length === 8)
      .map((it) => {
        const s = String(it.locdate);
        const date = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
        const name = String(it.dateName || "").trim();
        return {
          date,
          name,
          isSubstitute: name.includes("대체"),
          consulate4: classifyKoreanNational4(name),
        };
      })
      .sort((a, b) => a.date.localeCompare(b.date));
    if (parsed.length >= 10) {
      out[year] = parsed;
    } else {
      out[year] = BASELINE_KR_HOLIDAYS[year];
    }
  }
  return out;
}

function mapMfdsCategory(raw) {
  const s = String(raw || "");
  if (/마약|향정신|대마/.test(s)) return { category: "narcotic", categoryLabel: "마약·향정신성" };
  if (/부정|유해|발기|비만/.test(s)) return { category: "adulterant", categoryLabel: "부정물질" };
  if (/의약|한약/.test(s)) return { category: "medicine", categoryLabel: "의약성분" };
  return { category: "nonfood", categoryLabel: "식품사용불가" };
}

async function fetchMfdsIngredients(serviceKey) {
  const endpoint =
    process.env.MFDS_API_URL ||
    "https://apis.data.go.kr/1471000/OvsDirectPrchsFoodIngrdntInfoService01/getOvsDirectPrchsFoodIngrdntInfo01";
  const url = `${endpoint}?serviceKey=${encodeURIComponent(serviceKey)}&type=json&numOfRows=500&pageNo=1`;
  const json = await fetchJsonWithTimeout(url);
  const items = json?.body?.items;
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("MFDS API returned empty items");
  }
  const merged = [...BASELINE_INGREDIENTS];
  const seenEn = new Set(merged.map((x) => x.nameEn.toLowerCase()));
  const seenKo = new Set(merged.map((x) => x.nameKo.toLowerCase()));

  for (const row of items) {
    const nameKo = String(row.INGRDNT_NM || row.KOR_NM || row.PRDLST_NM || "").trim();
    const nameEn = String(row.ENG_NM || row.INGRDNT_ENG_NM || "").trim();
    if (!nameKo && !nameEn) continue;
    if ((nameEn && seenEn.has(nameEn.toLowerCase())) || (nameKo && seenKo.has(nameKo.toLowerCase()))) {
      continue;
    }
    const { category, categoryLabel } = mapMfdsCategory(row.CL_NM || row.CTGRY_NM || row.DSGNT_RSN);
    const aliases = String(row.ETC_NM || row.ALIAS_NM || "")
      .split(/[,;/]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    merged.push({
      id: `mfds-${merged.length + 1}`,
      nameKo: nameKo || nameEn,
      nameEn: nameEn || nameKo,
      aliases,
      category,
      categoryLabel,
      commonIn: "해외직구 식품·건강보조제 (식약처 공개 목록 연동)",
      reason: String(row.DSGNT_RSN || "식품의약품안전처 해외직구식품 국내 반입차단 대상 원료·성분으로 지정되어 있습니다.").trim(),
    });
    if (nameEn) seenEn.add(nameEn.toLowerCase());
    if (nameKo) seenKo.add(nameKo.toLowerCase());
  }
  return merged;
}

async function main() {
  const serviceKey = (process.env.DATA_GO_KR_SERVICE_KEY || "").trim();
  let ingredients = BASELINE_INGREDIENTS;
  let krHolidays = BASELINE_KR_HOLIDAYS;
  const apiSynced = { mfds: false, kasi: false };

  if (serviceKey) {
    try {
      ingredients = await fetchMfdsIngredients(serviceKey);
      apiSynced.mfds = true;
      console.log(`Synced MFDS ingredients via data.go.kr (${ingredients.length} total).`);
    } catch (err) {
      console.warn(`MFDS API fallback to verified baseline: ${err.message}`);
    }
    try {
      krHolidays = await fetchKasiHolidays(serviceKey);
      apiSynced.kasi = true;
      console.log("Synced KASI Korean holidays via data.go.kr.");
    } catch (err) {
      console.warn(`KASI API fallback to verified baseline: ${err.message}`);
    }
  } else {
    console.log("DATA_GO_KR_SERVICE_KEY not set; writing verified baseline snapshot.");
  }

  const lunarTable = buildAndVerifyKoreanLunarTable();

  const payload = {
    meta: {
      updatedAt: new Date().toISOString().slice(0, 10),
      apiSynced,
      sources: OFFICIAL_SOURCES,
    },
    blockedIngredients: ingredients,
    holidays: {
      years: HOLIDAY_YEARS,
      kr: krHolidays,
      us: US_FEDERAL_HOLIDAYS,
    },
    lunarTable,
  };

  const out =
    "/* Auto-generated by scripts/fetch-public-data.cjs — static public-data snapshot (no browser fetches). */\n" +
    '"use strict";\n' +
    `window.KIN_PUBLIC_DATA = ${JSON.stringify(payload, null, 2)};\n`;

  fs.writeFileSync(OUTPUT_PATH, out, "utf8");
  console.log(`Wrote ${path.relative(process.cwd(), OUTPUT_PATH)} (${Buffer.byteLength(out)} bytes).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
