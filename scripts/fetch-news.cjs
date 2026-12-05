#!/usr/bin/env node
"use strict";

/**
 * KIN THE USA — Copyright-safe headline & official consulate notice collector.
 *
 * Strictly collects ONLY factual bibliographic metadata:
 *   - Headline / notice title (plain text, max 140 chars)
 *   - Source name & source ID
 *   - Publication date (ISO timestamp)
 *   - Category & region tag
 *   - Direct outbound URL (https:// only)
 *
 * NEVER collects, stores, or republishes article body text, full excerpts, or images.
 * Uses only public RSS feeds and (when configured) the official data.go.kr MOFA Open API.
 */

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const vm = require("node:vm");

const OUTPUT_PATH = path.resolve(__dirname, "..", "assets", "news-data.js");
const REQUEST_TIMEOUT_MS = 15000;
const POLITE_DELAY_MS = 1500;
const MAX_PER_SOURCE = 8;
const MAX_TOTAL_ITEMS = 60;
const USER_AGENT =
  "KIN-THE-USA-FeedBot/1.0 (+https://smurfinserver.github.io/kintheusa/; headlines-and-links-only)";

const CONSULATE_DIRECTORY = [
  {
    id: "mofa-us-dc",
    name: "주미국 대한민국 대사관",
    shortName: "주미 대사관",
    region: "워싱턴 D.C. · 버지니아 · 메릴랜드",
    boardUrl: "https://overseas.mofa.go.kr/us-ko/brd/m_4490/list.do",
    homeUrl: "https://overseas.mofa.go.kr/us-ko/index.do",
  },
  {
    id: "mofa-us-la",
    name: "주로스앤젤레스 총영사관",
    shortName: "주LA 총영사관",
    region: "남가주 · 애리조나 · 네바다 · 뉴멕시코",
    boardUrl: "https://overseas.mofa.go.kr/us-losangeles-ko/brd/m_4362/list.do",
    homeUrl: "https://overseas.mofa.go.kr/us-losangeles-ko/index.do",
  },
  {
    id: "mofa-us-ny",
    name: "주뉴욕 총영사관",
    shortName: "주뉴욕 총영사관",
    region: "뉴욕 · 뉴저지 · 펜실베이니아 · 커네티컷 · 델라웨어",
    boardUrl: "https://overseas.mofa.go.kr/us-newyork-ko/brd/m_4274/list.do",
    homeUrl: "https://overseas.mofa.go.kr/us-newyork-ko/index.do",
  },
  {
    id: "mofa-us-sf",
    name: "주샌프란시스코 총영사관",
    shortName: "주SF 총영사관",
    region: "북가주 · 콜로라도 · 유타 · 와이오밍",
    boardUrl:
      "https://overseas.mofa.go.kr/us-sanfrancisco-ko/brd/m_4665/list.do",
    homeUrl: "https://overseas.mofa.go.kr/us-sanfrancisco-ko/index.do",
  },
  {
    id: "mofa-us-chi",
    name: "주시카고 총영사관",
    shortName: "주시카고 총영사관",
    region: "일리노이 · 중서부 13개 주",
    boardUrl: "https://overseas.mofa.go.kr/us-chicago-ko/brd/m_46/list.do",
    homeUrl: "https://overseas.mofa.go.kr/us-chicago-ko/index.do",
  },
  {
    id: "mofa-us-atl",
    name: "주애틀랜타 총영사관",
    shortName: "주애틀랜타 총영사관",
    region: "조지아 · 플로리다 · 노스/사우스캐롤라이나 · 동남부",
    boardUrl: "https://overseas.mofa.go.kr/us-atlanta-ko/brd/m_4201/list.do",
    homeUrl: "https://overseas.mofa.go.kr/us-atlanta-ko/index.do",
  },
  {
    id: "mofa-us-hou",
    name: "주휴스턴 총영사관",
    shortName: "주휴스턴 총영사관",
    region: "텍사스 · 오클라호마 · 루이지애나 · 미시시피 · 아칸소",
    boardUrl: "https://overseas.mofa.go.kr/us-houston-ko/brd/m_5852/list.do",
    homeUrl: "https://overseas.mofa.go.kr/us-houston-ko/index.do",
  },
  {
    id: "mofa-us-sea",
    name: "주시애틀 총영사관",
    shortName: "주시애틀 총영사관",
    region: "워싱턴 · 오리건 · 아이다호 · 몬태나 · 알래스카",
    boardUrl: "https://overseas.mofa.go.kr/us-seattle-ko/brd/m_4776/list.do",
    homeUrl: "https://overseas.mofa.go.kr/us-seattle-ko/index.do",
  },
];

const RSS_SOURCES = [
  {
    id: "consulate",
    name: "재외공관 · 영사 소식",
    homeUrl: "https://overseas.mofa.go.kr/us-ko/index.do",
    region: "주미 대사관 · 총영사관",
    feedUrl:
      "https://news.google.com/rss/search?q=(%EC%B4%9D%EC%98%81%EC%82%AC%EA%B4%80+OR+%EC%A3%BC%EB%AF%B8%EB%8C%80%EC%82%AC%EA%B4%80+OR+%EC%88%9C%ED%9A%8C%EC%98%81%EC%82%AC+OR+%EC%9E%AC%EC%99%B8%EA%B3%B5%EA%B4%80)+(%EB%AF%B8%EA%B5%AD+OR+LA+OR+%EB%89%B4%EC%9A%95+OR+%EC%8B%9C%EC%B9%B4%EA%B3%A0+OR+%EC%95%A0%ED%8B%80%EB%9E%9C%ED%83%80+OR+%ED%9C%B4%EC%8A%A4%ED%84%B4+OR+%EC%8B%9C%EC%95%A0%ED%8B%80+OR+%EC%95%A0%EB%A6%AC%EC%A1%B0%EB%82%98)+when:30d&hl=ko&gl=US&ceid=US:ko",
    fixedCategory: "consulate",
    isOfficial: true,
  },
  {
    id: "radiokorea",
    name: "라디오코리아",
    homeUrl: "https://www.radiokorea.com",
    region: "남가주 · 미주",
    feedUrl:
      "https://news.google.com/rss/search?q=site:radiokorea.com+when:14d&hl=ko&gl=US&ceid=US:ko",
    defaultCategory: "community",
    isOfficial: false,
  },
  {
    id: "koreadaily",
    name: "미주중앙일보",
    homeUrl: "https://www.koreadaily.com",
    region: "미국 전역",
    feedUrl:
      "https://news.google.com/rss/search?q=site:koreadaily.com+when:14d&hl=ko&gl=US&ceid=US:ko",
    defaultCategory: "us-economy",
    isOfficial: false,
  },
  {
    id: "koreatimes",
    name: "미주한국일보",
    homeUrl: "https://www.koreatimes.com",
    region: "미국 전역",
    feedUrl:
      "https://news.google.com/rss/search?q=site:koreatimes.com+when:14d&hl=ko&gl=US&ceid=US:ko",
    defaultCategory: "community",
    isOfficial: false,
  },
  {
    id: "chosundaily",
    name: "미주조선일보",
    homeUrl: "https://chosundaily.com",
    region: "미국 전역",
    feedUrl:
      "https://news.google.com/rss/search?q=site:chosundaily.com+when:30d&hl=ko&gl=US&ceid=US:ko",
    defaultCategory: "us-economy",
    isOfficial: false,
  },
  {
    id: "voakorea",
    name: "VOA 한국어",
    homeUrl: "https://www.voakorea.com",
    region: "워싱턴 · 국제",
    feedUrl:
      "https://news.google.com/rss/search?q=site:voakorea.com+%EB%AF%B8%EA%B5%AD+when:14d&hl=ko&gl=US&ceid=US:ko",
    defaultCategory: "us-economy",
    isOfficial: false,
  },
];

// Evergreen curated community guides for the static community hub
// (preserved across cron runs; designed to transition cleanly to a future backend API).
const CURATED_COMMUNITY_POSTS = [
  {
    id: "guide-consulate-prep",
    channel: "immigration",
    pinned: true,
    title: "미국 재외공관 방문 전 여권·영사 서류 준비 체크포인트",
    summary:
      "방문 예약(영사민원24), 여권사진 규격, 미성년자 법정대리인 동의서 및 해외출생 아동 서류를 한 번에 점검하세요.",
    author: "KIN 편집팀",
    date: "상시 안내",
    actionLabel: "공식 서식 14종 보기",
    actionHref: "tools/passport-forms.html",
  },
  {
    id: "guide-consulate-jurisdiction",
    channel: "local",
    pinned: true,
    title: "거주 주(State)별 관할 대한민국 총영사관 확인하기",
    summary:
      "애리조나·네바다·뉴멕시코는 주LA 총영사관, 뉴저지·펜실베이니아는 주뉴욕 총영사관 관할입니다. 순회영사 일정은 관할 공관 공지를 꼭 확인하세요.",
    author: "KIN 편집팀",
    date: "상시 안내",
    actionLabel: "재외공관 공지 필터",
    actionHref: "#news-consulate",
  },
  {
    id: "guide-dst-timezone",
    channel: "life",
    pinned: false,
    title: "한국↔미국 시차 & 애리조나 서머타임(DST) 체크 팁",
    summary:
      "미국 대부분 지역은 3월 둘째 일요일~11월 첫째 일요일 서머타임이 적용되지만 애리조나(나바호 자치구 제외)와 하와이는 연중 미적용입니다.",
    author: "KIN 편집팀",
    date: "생활 가이드",
    actionLabel: "한국·미국 시간 비교 열기",
    actionHref: "#tool/time-zone",
  },
  {
    id: "guide-us-living-calc",
    channel: "life",
    pinned: false,
    title: "미국 초기 정착 시 자주 쓰는 단위·세금·영문 주소 표기 모음",
    summary:
      "화씨(°F)·마일·파운드 변환, 주별 판매세·팁 계산, 아파트(Apt/Unit) 포함 USPS 형식 주소 정리를 브라우저에서 바로 처리할 수 있습니다.",
    author: "KIN 편집팀",
    date: "생활 가이드",
    actionLabel: "생활 도구 바로가기",
    actionHref: "#tools-section",
  },
  {
    id: "guide-community-roadmap",
    channel: "general",
    pinned: false,
    title: "소식 제보 및 커뮤니티 기능 확장 안내",
    summary:
      "현재는 개인정보 보호와 빠른 속도를 위해 로그인 없는 정적 모드로 운영 중입니다. 추후 자체 백엔드 커뮤니티 연동 시 지역 게시판과 댓글 기능이 연결됩니다.",
    author: "KIN 운영 안내",
    date: "공지",
    actionLabel: "생활 도구 둘러보기",
    actionHref: "#tools-section",
  },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function decodeEntities(str) {
  return String(str || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanHeadline(rawTitle, sourceName, rssPublisher) {
  let title = decodeEntities(rawTitle);
  const suffixes = [
    rssPublisher,
    sourceName,
    "VOA 한국어 홈페이지",
    "VOA 한국어",
    "VOA",
    "라디오코리아",
    "Radio Korea",
    "미주중앙일보",
    "미주 중앙일보",
    "중앙일보",
    "Korea Daily",
    "koreadaily.com",
    "미주한국일보",
    "한국일보",
    "Korea Times",
    "koreatimes.com",
    "미주조선일보",
    "chosundaily.com",
  ].filter(Boolean);
  for (const s of suffixes) {
    const escaped = s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    title = title.replace(new RegExp(`\\s[-|–—]\\s*${escaped}\\s*$`, "i"), "");
  }
  title = title.replace(/\s+/g, " ").trim();
  if (title.length > 140) title = title.slice(0, 137).trim() + "…";
  return title;
}

function classifyCategory(title, defaultCategory) {
  const t = title.toLowerCase();
  if (
    /여권|영사|순회영사|대사관|총영사관|이민|비자|영주권|시민권|uscis|esta|국적|병역|재외국민|출입국|체류|추방|이민국/.test(
      t,
    )
  ) {
    return "immigration";
  }
  if (
    /금리|물가|인플레|연준|fed|관세|주가|증시|부동산|모기지|세금|irs|세무|고용|실업|경제|환율|달러|월가|트럼프|백악관|의회|연방/.test(
      t,
    )
  ) {
    return "us-economy";
  }
  if (
    /한인|교민|동포|타운|la|로스앤젤레스|남가주|오렌지카운티|뉴욕|뉴저지|애리조나|피닉스|시카고|애틀랜타|달라스|휴스턴|시애틀|샌프란시스코|버지니아|메릴랜드|캘리포니아|가주|한인회|교회|축제|장학/.test(
      t,
    )
  ) {
    return "community";
  }
  return defaultCategory || "community";
}

function safeHttpsUrl(raw) {
  try {
    const u = new URL(String(raw || "").trim());
    if (u.protocol !== "https:") return null;
    return u.href;
  } catch {
    return null;
  }
}

function toIsoDate(raw) {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  const ymd = trimmed.match(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
  if (ymd && !/GMT|UTC|T\d{2}:/.test(trimmed)) {
    const [, y, m, d] = ymd;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}T12:00:00Z`;
  }
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

function makeId(sourceId, title, url) {
  return (
    sourceId +
    "-" +
    crypto
      .createHash("sha256")
      .update(`${sourceId}|${title}|${url}`)
      .digest("hex")
      .slice(0, 10)
  );
}

async function fetchText(url, attempt = 1) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/rss+xml, application/xml, text/xml, application/json;q=0.9",
        "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    if (res.status === 429 && attempt < 3) {
      clearTimeout(timer);
      await sleep(2500 * attempt);
      return fetchText(url, attempt + 1);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function parseRssItems(xml, source) {
  const items = [];
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);
  for (const m of itemMatches) {
    const block = m[1];
    const rawTitle = (block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
    const rawLink = (block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i) || [])[1];
    const rawDate = (block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1];
    const rawSource = (block.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i) || [])[1];
    const rssPublisher = decodeEntities(rawSource);
    const title = cleanHeadline(rawTitle, source.name, rssPublisher);
    const url = safeHttpsUrl(decodeEntities(rawLink));
    const publishedAt = toIsoDate(decodeEntities(rawDate));
    if (!title || title.length < 6 || !url) continue;

    const displaySource =
      source.id === "consulate" && rssPublisher
        ? `공관 소식 · ${rssPublisher}`
        : source.name;

    items.push({
      id: makeId(source.id, title, url),
      title,
      sourceId: source.id,
      sourceName: displaySource,
      category:
        source.fixedCategory ||
        classifyCategory(title, source.defaultCategory),
      region: source.region,
      publishedAt: publishedAt || new Date().toISOString(),
      url,
      isOfficial: Boolean(source.isOfficial),
    });
    if (items.length >= MAX_PER_SOURCE) break;
  }
  return items;
}

/**
 * Optional official MOFA Open API integration via data.go.kr.
 * Activated automatically when `MOFA_API_KEY` env secret is configured.
 * Docs: https://www.data.go.kr (외교부_국가·지역별 안전공지 / 공지사항)
 */
async function fetchMofaOpenApiNotices() {
  const apiKey = process.env.MOFA_API_KEY;
  if (!apiKey) return [];
  const endpoint =
    "https://apis.data.go.kr/1262000/CountryNoticeService2/getCountryNoticeList2" +
    `?serviceKey=${encodeURIComponent(apiKey)}&returnType=JSON&numOfRows=8&pageNo=1&cond[country_iso_alp2::EQ]=US`;
  const text = await fetchText(endpoint);
  const parsed = JSON.parse(text);
  const rows = parsed?.data || parsed?.response?.body?.items?.item || [];
  const items = [];
  for (const row of rows) {
    const title = cleanHeadline(row.title || row.txt_origin_cn || "", "외교부");
    if (!title || title.length < 4) continue;
    const url =
      safeHttpsUrl(row.file_download_url) ||
      "https://overseas.mofa.go.kr/us-ko/brd/m_4490/list.do";
    items.push({
      id: makeId("mofa-api", title, url),
      title,
      sourceId: "consulate",
      sourceName: "외교부 · 주미 공관",
      category: "consulate",
      region: "미국 전역",
      publishedAt: toIsoDate(row.wrt_dt) || new Date().toISOString(),
      url,
      isOfficial: true,
    });
  }
  return items;
}

function loadExistingData() {
  if (!fs.existsSync(OUTPUT_PATH)) return null;
  try {
    const code = fs.readFileSync(OUTPUT_PATH, "utf8");
    const sandbox = { window: {} };
    vm.runInNewContext(code, sandbox);
    return sandbox.window.KIN_NEWS_DATA || null;
  } catch {
    return null;
  }
}

function deduplicateAndSort(items) {
  const seen = new Set();
  const unique = [];
  for (const item of items) {
    const key = item.title.replace(/\s+/g, "").toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  unique.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  return unique.slice(0, MAX_TOTAL_ITEMS);
}

function formatStaticFile(data) {
  return [
    '"use strict";',
    "// Auto-generated by scripts/fetch-news.cjs (headlines & official links only; no article body or images).",
    `window.KIN_NEWS_DATA = ${JSON.stringify(data, null, 2)};`,
    "",
  ].join("\n");
}

async function main() {
  const existing = loadExistingData();
  const prevBySource = new Map();
  if (existing && Array.isArray(existing.items)) {
    for (const item of existing.items) {
      if (!prevBySource.has(item.sourceId)) prevBySource.set(item.sourceId, []);
      prevBySource.get(item.sourceId).push(item);
    }
  }

  const collected = [];
  const report = [];

  // 1. Optional official MOFA Open API (when MOFA_API_KEY is configured)
  if (process.env.MOFA_API_KEY) {
    try {
      const mofaItems = await fetchMofaOpenApiNotices();
      collected.push(...mofaItems);
      report.push(`OK   외교부 Open API: ${mofaItems.length} notices`);
    } catch (err) {
      report.push(`WARN 외교부 Open API: ${err.message}`);
    }
  } else {
    report.push(
      "INFO 외교부 Open API: MOFA_API_KEY 미설정 (공관 RSS + 공식 게시판 직링크 사용)",
    );
  }

  // 2. Collect public RSS headline briefs (US Korean media + consulate notices)
  for (let idx = 0; idx < RSS_SOURCES.length; idx++) {
    const source = RSS_SOURCES[idx];
    if (idx > 0) await sleep(POLITE_DELAY_MS);
    try {
      const xml = await fetchText(source.feedUrl);
      const items = parseRssItems(xml, source);
      if (items.length > 0) {
        collected.push(...items);
        report.push(`OK   ${source.name}: ${items.length} items`);
      } else {
        const fallback = prevBySource.get(source.id) || [];
        collected.push(...fallback.slice(0, MAX_PER_SOURCE));
        report.push(
          `WARN ${source.name}: 0 fresh items (kept ${fallback.length} cached)`,
        );
      }
    } catch (err) {
      const fallback = prevBySource.get(source.id) || [];
      collected.push(...fallback.slice(0, MAX_PER_SOURCE));
      report.push(
        `FAIL ${source.name}: ${err.message} (kept ${fallback.length} cached)`,
      );
    }
  }

  const finalItems = deduplicateAndSort(collected);
  const nowIso = new Date().toISOString();
  const output = {
    schemaVersion: 1,
    updatedAt: nowIso,
    policy: {
      headlinesOnly: true,
      note: "기사 본문·사진을 복제하지 않고 제목·출처·발행일·원문 링크만 안내합니다.",
    },
    sources: RSS_SOURCES.map((s) => ({
      id: s.id,
      name: s.name,
      homeUrl: s.homeUrl,
      type: s.isOfficial ? "official" : "media",
    })),
    consulates: CONSULATE_DIRECTORY,
    items: finalItems,
    communityPosts: CURATED_COMMUNITY_POSTS,
  };

  fs.writeFileSync(OUTPUT_PATH, formatStaticFile(output), "utf8");
  console.log("=== KIN THE USA Feed Update ===");
  for (const line of report) console.log(line);
  console.log(`Total saved: ${finalItems.length} items -> ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error("Feed collector failed:", err);
  process.exitCode = 1;
});
