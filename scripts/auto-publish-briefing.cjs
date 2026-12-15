#!/usr/bin/env node
"use strict";

/**
 * KIN THE USA — Automated Daily 1-Minute Briefing Publisher (National + 7 Regional Editions)
 *
 * Runs unattended on a local Linux machine via crontab using the installed subscription CLI
 * (`agy --disable-slash-commands --output-format json --json-schema ... -p ...`) with NO API key.
 *
 * Guarantees:
 *   - Never lets the LLM copy raw URLs (LLM selects candidate IDs; script maps exact verbatim URLs).
 *   - Validates schema, inline [excerpt][n] indices, `build-columns.cjs`, and `check.cjs` before commit.
 *   - Per-region idempotency: skips editions already marked `status: published` unless `--force`.
 *   - Skips push if unrelated uncommitted files exist.
 *   - Rolls back on build/check failure so broken data is never committed or pushed.
 *
 * Usage:
 *   node scripts/auto-publish-briefing.cjs [--date YYYY-MM-DD] [--region id] [--regions a,b]
 *                                          [--national-only] [--regional-only]
 *                                          [--draft] [--no-push] [--force]
 */

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const {
  NATIONAL_REGION,
  REGIONAL_EDITIONS,
  ALL_REGIONS,
  getRegionById,
} = require("./briefing-regions.cjs");

const ROOT_DIR = path.resolve(__dirname, "..");
const COLUMNS_DIR = path.join(ROOT_DIR, "columns");
const REGIONS_DIR = path.join(COLUMNS_DIR, "regions");
const LOCK_PATH = path.join(ROOT_DIR, ".local-qa", "auto-briefing.lock");

const NATIONAL_SOURCES = [
  { id: "radiokorea", name: "라디오코리아", domain: "radiokorea.com" },
  { id: "koreatimes", name: "미주한국일보", domain: "koreatimes.com" },
  { id: "koreadaily", name: "미주중앙일보", domain: "koreadaily.com" },
  { id: "chosundaily", name: "미주조선일보", domain: "chosundaily.com" },
  { id: "voakorea", name: "VOA 한국어", domain: "voakorea.com" },
];

const RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "tags", "selectedIds", "paragraphs"],
  properties: {
    title: { type: "string", minLength: 10, maxLength: 80 },
    tags: {
      type: "array",
      minItems: 2,
      maxItems: 4,
      items: { type: "string", minLength: 2, maxLength: 16 },
    },
    selectedIds: {
      type: "array",
      minItems: 4,
      maxItems: 6,
      items: { type: "integer", minimum: 1 },
    },
    paragraphs: {
      type: "array",
      minItems: 2,
      maxItems: 4,
      items: { type: "string", minLength: 30, maxLength: 450 },
    },
  },
};

function log(msg) {
  const ts = new Date().toISOString();
  console.log(`[${ts}] ${msg}`);
}

function getTodayPT() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const map = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}-${map.month}-${map.day}`;
}

function addDaysIso(iso, deltaDays) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const pad = (n) => String(n).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

function parseArgs(argv) {
  const opts = {
    date: getTodayPT(),
    regions: null,
    draft: false,
    noPush: false,
    force: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--draft") opts.draft = true;
    else if (a === "--no-push") opts.noPush = true;
    else if (a === "--force") opts.force = true;
    else if (a === "--national-only") opts.regions = ["all"];
    else if (a === "--regional-only")
      opts.regions = REGIONAL_EDITIONS.map((r) => r.id);
    else if (a === "--date" && argv[i + 1]) opts.date = argv[++i];
    else if (a === "--region" && argv[i + 1])
      opts.regions = [argv[++i].trim()];
    else if (a === "--regions" && argv[i + 1])
      opts.regions = argv[++i]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
  }
  return opts;
}

function decodeXml(s) {
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function toPTDate(pubDate) {
  const t = Date.parse(pubDate);
  if (Number.isNaN(t)) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(t));
  const map = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}-${map.month}-${map.day}`;
}

function isAdOrNoise(title, publisher = "") {
  if (/HelloKTown|懂球帝|브런치|토큰포스트/i.test(publisher)) return true;
  return /Hot Deal|핫딜|\[설화수\]|\[슬룸\]|\[로얄캐네디언\]|\[씨가드\]|\[지고트\]|할인|세일|특가|공동구매|마사지기|알부민|스킨커버|클렌저|목베개|가게 팔려고|일당청소|모닝뉴스 헤드라인|보이는 비지니스|벼룩시장|\[팝니다\]|\[구인\]|\[렌트\]|All Football|경기 결과·하이라이트/i.test(
    title,
  );
}

function isEnglishNoise(title) {
  return /\b(?:NBA|NFL|MLB|NHL|MLS|NCAA|Sixers|76ers|Eagles|Flyers|Phillies|Yankees|Mets|Knicks|Nets|Lakers|Clippers|Dodgers|Padres|Warriors|49ers|Sharks|Seahawks|Mariners|Kraken|Cowboys|Mavericks|Astros|Rangers|Suns|Diamondbacks|Cardinals|Taylor Swift|Kardashian|horoscope|wordle|crossword|halftime|touchdown|hat trick|playoffs?|recap|box score|draft pick)\b|best deals|concert tickets|ranked for 202|netflix scraps|movie review|album review/i.test(
    title,
  );
}

function fetchGoogleNewsRss(query, lang = "ko") {
  const hl = lang === "ko" ? "ko" : "en-US";
  const ceid = lang === "ko" ? "US:ko" : "US:en";
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${hl}&gl=US&ceid=${ceid}`;
  const xml = execFileSync(
    "curl",
    [
      "-4",
      "-sS",
      "-L",
      "--max-time",
      "20",
      "-A",
      "KIN-THE-USA-FeedBot/1.0",
      url,
    ],
    { encoding: "utf8", maxBuffer: 4 * 1024 * 1024 },
  );
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = m[1];
    const rawTitle = (block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "";
    const rawLink = (block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || "";
    const rawDate = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || "";
    const rawSource =
      (block.match(/<source\b[^>]*>([\s\S]*?)<\/source>/) || [])[1] || "";
    const publisher = decodeXml(rawSource);
    const title = decodeXml(rawTitle)
      .replace(/\s+-\s+[^-]+$/, "")
      .replace(/\|/g, "-")
      .trim();
    const link = decodeXml(rawLink);
    const date = toPTDate(decodeXml(rawDate));
    const ts = Date.parse(decodeXml(rawDate)) || 0;
    if (!title || title.length < 10) continue;
    if (!link.startsWith("https://")) continue;
    items.push({ publisher, title, url: link, date, ts });
  }
  return items;
}

function diversify(list, max) {
  const buckets = new Map();
  for (const it of list) {
    const key = it.sourceId || it.sourceName || "other";
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(it);
  }
  const out = [];
  let progress = true;
  while (out.length < max && progress) {
    progress = false;
    for (const arr of buckets.values()) {
      if (arr.length && out.length < max) {
        out.push(arr.shift());
        progress = true;
      }
    }
  }
  return out;
}

function fetchNationalHeadlines(targetDate) {
  const after = addDaysIso(targetDate, -2);
  const before = addDaysIso(targetDate, 1);
  const prevDate = addDaysIso(targetDate, -1);

  const exactItems = [];
  const prevItems = [];
  const seen = new Set();

  for (const src of NATIONAL_SOURCES) {
    const q = `site:${src.domain} after:${after} before:${before}`;
    try {
      const parsed = fetchGoogleNewsRss(q, "ko");
      for (const it of parsed) {
        if (isAdOrNoise(it.title)) continue;
        const key = it.title.slice(0, 28).toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const entry = {
          sourceName: src.name,
          sourceId: src.id,
          title: it.title,
          url: it.url,
          date: it.date,
          lang: "ko",
        };
        if (it.date === targetDate) exactItems.push(entry);
        else if (it.date === prevDate) prevItems.push(entry);
      }
    } catch (err) {
      log(`WARN fetch ${src.id}: ${err.message}`);
    }
  }

  const chosen = diversify(exactItems, 35);
  if (chosen.length < 8) {
    for (const it of diversify(prevItems, 20)) {
      if (chosen.length >= 25) break;
      chosen.push(it);
    }
  }
  return chosen;
}

function fetchRegionalHeadlines(region, targetDate) {
  const koAfter = addDaysIso(targetDate, -7);
  const enAfter = addDaysIso(targetDate, -2);
  const before = addDaysIso(targetDate, 1);
  const seen = new Set();

  const koreanItems = [];
  const koreanQueries = [
    { q: `${region.koreanMediaQuery} after:${koAfter} before:${before}`, priority: 1 },
    { q: `${region.koreanQuery} after:${koAfter} before:${before}`, priority: 2 },
  ];

  for (const { q, priority } of koreanQueries) {
    try {
      const parsed = fetchGoogleNewsRss(q, "ko");
      for (const it of parsed) {
        if (it.date && (it.date < koAfter || it.date > targetDate)) continue;
        if (isAdOrNoise(it.title, it.publisher)) continue;
        if (region.koreanExclude && region.koreanExclude.test(it.title)) continue;
        if (region.koreanTitleMatch && !region.koreanTitleMatch.test(it.title)) continue;
        const key = it.title.replace(/\s+/g, "").slice(0, 26).toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        koreanItems.push({
          sourceName: it.publisher || "한인 언론",
          sourceId: `ko-${it.publisher || "media"}`,
          title: it.title,
          url: it.url,
          date: it.date || targetDate,
          ts: it.ts,
          priority,
          lang: "ko",
        });
      }
    } catch (err) {
      log(`WARN fetch ${region.id} ko: ${err.message}`);
    }
  }

  koreanItems.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return (b.ts || 0) - (a.ts || 0);
  });

  const localEnItems = [];
  for (const site of region.localEnglishSites || []) {
    const q = `site:${site.domain} after:${enAfter} before:${before}`;
    try {
      const parsed = fetchGoogleNewsRss(q, "en");
      parsed.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      let added = 0;
      for (const it of parsed) {
        if (it.date && (it.date < enAfter || it.date > targetDate)) continue;
        if (isEnglishNoise(it.title)) continue;
        const key = it.title.replace(/\s+/g, "").slice(0, 32).toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        localEnItems.push({
          sourceName: site.name,
          sourceId: site.domain,
          title: it.title,
          url: it.url,
          date: it.date || targetDate,
          ts: it.ts,
          lang: "en",
        });
        added++;
        if (added >= 10) break;
      }
    } catch (err) {
      log(`WARN fetch ${region.id} ${site.domain}: ${err.message}`);
    }
  }

  // Reserve up to 14 Korean regional candidates + fill remainder (up to 36) with balanced local English news
  const selectedKo = diversify(koreanItems, 14);
  const selectedEn = diversify(localEnItems, Math.max(18, 36 - selectedKo.length));
  return [...selectedKo, ...selectedEn].slice(0, 36);
}

function resolveAgyBin() {
  const localAgy = path.join(process.env.HOME || "/home/smurf", ".local", "bin", "agy");
  if (fs.existsSync(localAgy)) return localAgy;
  return "agy";
}

function buildPrompt(date, candidates, region) {
  const listText = candidates
    .map((c, idx) => `${idx + 1}. [${c.sourceName}] ${c.title}`)
    .join("\n");

  if (!region || region.id === "all") {
    return [
      `당신은 미국 거주 한국인 포털 'KIN THE USA'의 일일 1분 브리핑 에디터입니다.`,
      `아래 ${date} 기준 수집된 미주 한인 언론 헤드라인 목록만을 참고하여, 독자가 30초~1분 만에 읽을 수 있는 브리핑을 JSON으로 작성하세요.`,
      ``,
      `[선정 및 작성 규칙]`,
      `1. 아래 목록에서 미국 거주 한인 실생활(생활비·세금·부동산·건강·날씨·이민·비자·한인사회·미국경제·한미관계)에 유용한 기사 5건을 골라 selectedIds에 번호를 담으세요. (가급적 2곳 이상 언론사를 고루 선택, 연예 가십·단순 쇼핑 광고 제외)`,
      `2. 헤드라인에 없는 수치·발언·배경을 절대 지어내지 마세요.`,
      `3. paragraphs는 정확히 3개의 짧은 한국어 문단으로 작성하고, 전체 분량은 공백 제외 약 320~420자로 맞추세요.`,
      `4. 본문에서 각 기사를 언급하는 핵심 구절마다 반드시 [표시 구절][N] 형태의 인라인 링크를 붙이세요. 여기서 N은 selectedIds 배열의 1-based 순서(1~5)입니다. selectedIds에 고른 모든 기사를 본문에 최소 1회씩 연결하세요.`,
      `5. title은 26~44자 한국어 제목, tags는 3개의 짧은 한국어 키워드로 작성하세요.`,
      ``,
      `[후보 헤드라인 목록]`,
      listText,
    ].join("\n");
  }

  return [
    `당신은 미국 거주 한국인 포털 'KIN THE USA'의 [${region.label}] 지역 1분 브리핑 에디터입니다.`,
    `아래 ${date} 기준 수집된 ${region.label}(${region.subtitle}) 관련 한인 언론 및 현지 지역 언론 헤드라인 목록만을 참고하여, ${region.label} 거주 한인이 30초~1분 만에 읽을 수 있는 지역 맞춤 브리핑을 JSON으로 작성하세요.`,
    ``,
    `[지역 포커스]`,
    region.focusPrompt,
    ``,
    `[선정 및 작성 규칙]`,
    `1. 아래 목록에서 ${region.label} 거주 한인 실생활에 유용한 지역 기사 4~5건을 골라 selectedIds에 번호를 담으세요. (가급적 2곳 이상 언론사를 고루 선택. 한인사회/공관 소식이 있으면 우선 반영하고, 단순 범죄 가십·프로 스포츠 경기 결과·연예·광고·전국 증시 마감 시황은 제외)`,
    `2. 영어 헤드라인을 선정한 경우 헤드라인에 명시된 사실만 자연스러운 한국어로 정확하게 번역·요약하세요. 헤드라인에 없는 수치·발언·배경을 절대 지어내지 마세요.`,
    `3. paragraphs는 정확히 3개의 짧은 한국어 문단으로 작성하고, 전체 분량은 공백 제외 약 300~420자로 맞추세요.`,
    `4. 본문에서 각 기사를 언급하는 핵심 구절마다 반드시 [표시 구절][N] 형태의 인라인 링크를 붙이세요. 여기서 N은 selectedIds 배열의 1-based 순서입니다. selectedIds에 고른 모든 기사를 본문에 최소 1회씩 연결하세요.`,
    `5. title은 ${region.label} 지역 소식임이 자연스럽게 드러나는 24~44자 한국어 제목, tags는 3개의 짧은 한국어 키워드(첫 번째 태그는 '${region.label}' 권장)로 작성하세요.`,
    ``,
    `[후보 헤드라인 목록]`,
    listText,
  ].join("\n");
}

function invokeAgyStructured(prompt) {
  const bin = resolveAgyBin();
  const raw = execFileSync(
    bin,
    [
      "--disable-slash-commands",
      "--output-format",
      "json",
      "--json-schema",
      JSON.stringify(RESPONSE_SCHEMA),
      "-p",
      prompt,
    ],
    {
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024,
      timeout: 180000,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  const outer = JSON.parse(raw.trim());
  if (outer && typeof outer === "object" && Array.isArray(outer.paragraphs)) {
    return outer;
  }
  const inner =
    outer?.structured_output ||
    outer?.structuredOutput ||
    outer?.result ||
    outer?.response ||
    outer?.text;
  if (typeof inner === "string") {
    const cleaned = inner
      .trim()
      .replace(/^```(?:json)?\n/i, "")
      .replace(/\n```$/, "")
      .trim();
    return JSON.parse(cleaned);
  }
  if (inner && typeof inner === "object" && Array.isArray(inner.paragraphs)) {
    return inner;
  }
  throw new Error(`Unexpected agy JSON envelope keys: ${Object.keys(outer || {}).join(", ")}`);
}

function validateAndRenderMarkdown(date, status, candidates, data, region) {
  const title = String(data.title || "").replace(/[\r\n]+/g, " ").trim();
  if (title.length < 10 || title.length > 90) {
    throw new Error(`Invalid title length (${title.length}): ${title}`);
  }

  const uniqueIds = [...new Set((data.selectedIds || []).map(Number))].filter(
    (id) => Number.isInteger(id) && id >= 1 && id <= candidates.length,
  );
  if (uniqueIds.length < 4 || uniqueIds.length > 6) {
    throw new Error(`selectedIds must contain 4..6 valid IDs (got ${uniqueIds.length})`);
  }
  const sources = uniqueIds.map((id) => candidates[id - 1]);

  const paragraphs = (data.paragraphs || [])
    .map((p) => String(p || "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (paragraphs.length < 2 || paragraphs.length > 4) {
    throw new Error(`Expected 2..4 paragraphs (got ${paragraphs.length})`);
  }

  const cited = new Set();
  for (const p of paragraphs) {
    for (const m of p.matchAll(/\[([^\]]+)\]\[(\d+)\]/g)) {
      const n = Number(m[2]);
      if (n < 1 || n > sources.length) {
        throw new Error(`Inline citation [${m[1]}][${n}] out of range 1..${sources.length}`);
      }
      cited.add(n);
    }
  }
  if (cited.size < Math.min(3, sources.length)) {
    throw new Error(`Too few distinct inline citations (${cited.size}/${sources.length})`);
  }

  const plainLen = paragraphs
    .join(" ")
    .replace(/\[([^\]]+)\]\[\d+\]/g, "$1")
    .replace(/\s+/g, "").length;
  if (plainLen < 200 || plainLen > 650) {
    throw new Error(`Body length out of range (${plainLen} chars)`);
  }

  const tags = (data.tags || [])
    .map((t) => String(t || "").replace(/^#/, "").replace(/,/g, "·").trim())
    .filter(Boolean)
    .slice(0, 4);
  if (!tags.length) {
    tags.push(region && region.id !== "all" ? region.label : "미국생활", "한인소식");
  }

  const readSeconds = Math.max(30, Math.min(60, Math.round(plainLen / 8)));
  const sourceLines = sources.map(
    (s) => `  - ${s.sourceName} | ${s.title.replace(/\|/g, "-")} | ${s.url}`,
  );

  const headerLines = [
    "---",
    `date: ${date}`,
  ];
  if (region && region.id !== "all") {
    headerLines.push(`region: ${region.id}`);
  }
  headerLines.push(
    `status: ${status}`,
    `title: ${title}`,
    `readSeconds: ${readSeconds}`,
    `tags: ${tags.join(", ")}`,
    `image:`,
    `imageAlt:`,
    `imageCredit:`,
    `sources:`,
    ...sourceLines,
    "---",
    "",
    paragraphs.join("\n\n"),
    "",
  );

  return headerLines.join("\n");
}

function getColumnFilePath(regionId, date) {
  if (!regionId || regionId === "all") {
    return path.join(COLUMNS_DIR, `${date}.md`);
  }
  return path.join(REGIONS_DIR, regionId, `${date}.md`);
}

function git(args, opts = {}) {
  return execFileSync("git", args, {
    cwd: ROOT_DIR,
    encoding: "utf8",
    stdio: opts.inherit ? "inherit" : ["ignore", "pipe", "pipe"],
  });
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(opts.date)) {
    throw new Error(`Invalid --date: ${opts.date}`);
  }

  const targetRegionIds = opts.regions || ALL_REGIONS.map((r) => r.id);
  const targetRegions = targetRegionIds.map((id) => {
    const reg = getRegionById(id);
    if (!reg) {
      throw new Error(
        `Unknown region "${id}". Valid IDs: ${ALL_REGIONS.map((r) => r.id).join(", ")}`,
      );
    }
    return reg;
  });

  fs.mkdirSync(path.dirname(LOCK_PATH), { recursive: true });
  if (fs.existsSync(LOCK_PATH)) {
    const stat = fs.statSync(LOCK_PATH);
    if (Date.now() - stat.mtimeMs < 45 * 60 * 1000) {
      log("Another auto-briefing run is already in progress; exiting.");
      return;
    }
  }
  fs.writeFileSync(LOCK_PATH, String(process.pid));

  const backups = new Map();
  const writtenFiles = [];
  const publishedRegions = [];
  const failedRegions = [];
  const columnsDataPath = path.join(ROOT_DIR, "assets", "columns-data.js");
  const prevColumnsData = fs.existsSync(columnsDataPath)
    ? fs.readFileSync(columnsDataPath, "utf8")
    : null;

  try {
    const shouldPush = !opts.draft && !opts.noPush;
    if (shouldPush) {
      const dirty = git(["status", "--porcelain"]).trim();
      if (dirty) {
        log(`Working tree is dirty; skipping auto-publish to avoid clobbering local work:\n${dirty}`);
        return;
      }
      log("Pulling latest origin/main...");
      git(["pull", "--rebase", "origin", "main"]);
    }

    const status = opts.draft ? "draft" : "published";

    for (const region of targetRegions) {
      const targetPath = getColumnFilePath(region.id, opts.date);
      const relPath = path.relative(ROOT_DIR, targetPath);

      if (fs.existsSync(targetPath) && !opts.force) {
        const existing = fs.readFileSync(targetPath, "utf8");
        if (/^status:\s*published$/m.test(existing)) {
          log(`Already published: ${relPath} — skipping.`);
          continue;
        }
      }

      try {
        log(`Fetching headlines for [${region.id}: ${region.label}] (${opts.date})...`);
        const candidates =
          region.id === "all"
            ? fetchNationalHeadlines(opts.date)
            : fetchRegionalHeadlines(region, opts.date);
        log(`[${region.id}] Collected ${candidates.length} filtered headline candidates.`);
        if (candidates.length < 4) {
          throw new Error(`Not enough headlines collected (${candidates.length}) for ${region.id}`);
        }

        const prompt = buildPrompt(opts.date, candidates, region);
        let markdown = null;
        let lastErr = null;

        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            log(`[${region.id}] Generating briefing with subscription CLI (attempt ${attempt}/2)...`);
            const structured = invokeAgyStructured(prompt);
            markdown = validateAndRenderMarkdown(
              opts.date,
              status,
              candidates,
              structured,
              region,
            );
            break;
          } catch (err) {
            lastErr = err;
            log(`[${region.id}] Attempt ${attempt} failed validation: ${err.message}`);
          }
        }
        if (!markdown) {
          throw lastErr || new Error(`Failed to generate valid briefing for ${region.id}`);
        }

        backups.set(
          targetPath,
          fs.existsSync(targetPath) ? fs.readFileSync(targetPath, "utf8") : null,
        );
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        fs.writeFileSync(targetPath, markdown, "utf8");
        writtenFiles.push(relPath);
        publishedRegions.push(region.id);
        log(`Wrote ${relPath} (status: ${status}).`);
      } catch (err) {
        failedRegions.push({ id: region.id, error: err.message });
        log(`ERROR [${region.id}]: ${err.message}`);
      }
    }

    if (writtenFiles.length === 0) {
      if (failedRegions.length > 0) {
        throw new Error(
          `No briefings generated; failed regions: ${failedRegions.map((f) => `${f.id} (${f.error})`).join("; ")}`,
        );
      }
      log(`All requested briefings for ${opts.date} are already published — nothing to do.`);
      return;
    }

    // Build columns bundle and run full static integrity checks
    execFileSync(process.execPath, [path.join(__dirname, "build-columns.cjs")], {
      cwd: ROOT_DIR,
      stdio: "inherit",
    });
    execFileSync(process.execPath, [path.join(__dirname, "check.cjs")], {
      cwd: ROOT_DIR,
      stdio: "inherit",
    });

    if (shouldPush) {
      git(["add", ...writtenFiles, "assets/columns-data.js"]);
      const staged = git(["diff", "--cached", "--name-only"]).trim();
      if (!staged) {
        log("No staged changes after build; nothing to push.");
      } else {
        const label =
          publishedRegions.length === 1 && publishedRegions[0] === "all"
            ? `${opts.date} daily briefing`
            : `${opts.date} briefings (${publishedRegions.join(", ")})`;
        git(["commit", "-m", `feat(briefing): auto-publish ${label}`]);
        try {
          git(["push", "origin", "main"]);
        } catch {
          log("Push rejected (remote advanced); rebasing and retrying push once...");
          git(["pull", "--rebase", "origin", "main"]);
          git(["push", "origin", "main"]);
        }
        log(`Successfully published and pushed ${label}!`);
      }
    } else {
      log("Skipping git commit/push (--draft or --no-push).");
    }

    if (failedRegions.length > 0) {
      console.error(
        `[WARN] Some regions failed and will be retried on next run: ${failedRegions
          .map((f) => `${f.id}: ${f.error}`)
          .join("; ")}`,
      );
      process.exitCode = 1;
    }
  } catch (err) {
    // Roll back written files if build/check or fatal step failed before push
    for (const [filePath, prevContent] of backups.entries()) {
      try {
        if (prevContent !== null) {
          fs.writeFileSync(filePath, prevContent, "utf8");
        } else if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch {}
    }
    try {
      if (prevColumnsData !== null) {
        fs.writeFileSync(columnsDataPath, prevColumnsData, "utf8");
      }
    } catch {}
    console.error(`[ERROR] ${err.message}`);
    process.exitCode = 1;
  } finally {
    try {
      fs.unlinkSync(LOCK_PATH);
    } catch {}
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  fetchNationalHeadlines,
  fetchRegionalHeadlines,
  buildPrompt,
};
