#!/usr/bin/env node
"use strict";

/**
 * KIN THE USA — Automated Daily 1-Minute Briefing Publisher (Local Subscription CLI + Cron)
 *
 * Runs unattended on a local Linux machine via crontab using the installed subscription CLI
 * (`agy --disable-slash-commands --output-format json --json-schema ... -p ...`) with NO API key.
 *
 * Guarantees:
 *   - Never lets the LLM copy raw URLs (LLM selects candidate IDs; script maps exact verbatim URLs).
 *   - Validates schema, inline [excerpt][n] indices, `build-columns.cjs`, and `check.cjs` before commit.
 *   - Skips push if unrelated uncommitted files exist or if today's date is already published.
 *   - Rolls back on any validation failure so broken data is never committed or pushed.
 *
 * Usage:
 *   node scripts/auto-publish-briefing.cjs [--date YYYY-MM-DD] [--draft] [--no-push] [--force]
 */

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT_DIR = path.resolve(__dirname, "..");
const COLUMNS_DIR = path.join(ROOT_DIR, "columns");
const LOCK_PATH = path.join(ROOT_DIR, ".local-qa", "auto-briefing.lock");

const SOURCES = [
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
    draft: false,
    noPush: false,
    force: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--draft") opts.draft = true;
    else if (a === "--no-push") opts.noPush = true;
    else if (a === "--force") opts.force = true;
    else if (a === "--date" && argv[i + 1]) opts.date = argv[++i];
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
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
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

function isAdOrNoise(title) {
  return /Hot Deal|핫딜|\[설화수\]|\[슬룸\]|\[로얄캐네디언\]|\[씨가드\]|\[지고트\]|할인|세일|특가|공동구매|마사지기|알부민|스킨커버|클렌저|목베개|가게 팔려고|일당청소|모닝뉴스 헤드라인|보이는 비지니스/i.test(
    title,
  );
}

function fetchDateHeadlines(targetDate) {
  const after = addDaysIso(targetDate, -2);
  const before = addDaysIso(targetDate, 1);
  const prevDate = addDaysIso(targetDate, -1);

  const exactItems = [];
  const prevItems = [];
  const seen = new Set();

  for (const src of SOURCES) {
    const q = `site:${src.domain} after:${after} before:${before}`;
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=ko&gl=US&ceid=US:ko`;
    try {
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
      for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
        const block = m[1];
        const rawTitle = (block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "";
        const rawLink = (block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || "";
        const rawDate = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || "";
        const title = decodeXml(rawTitle)
          .replace(/\s+-\s+[^-]+$/, "")
          .replace(/\|/g, "-")
          .trim();
        const link = decodeXml(rawLink);
        const date = toPTDate(decodeXml(rawDate));
        if (!title || title.length < 10 || isAdOrNoise(title)) continue;
        if (!link.startsWith("https://")) continue;
        const key = title.slice(0, 28);
        if (seen.has(key)) continue;
        seen.add(key);
        const entry = { sourceName: src.name, sourceId: src.id, title, url: link, date };
        if (date === targetDate) exactItems.push(entry);
        else if (date === prevDate) prevItems.push(entry);
      }
    } catch (err) {
      log(`WARN fetch ${src.id}: ${err.message}`);
    }
  }

  // Balance across sources (round-robin up to 35 candidates)
  function diversify(list, max) {
    const buckets = new Map();
    for (const it of list) {
      if (!buckets.has(it.sourceId)) buckets.set(it.sourceId, []);
      buckets.get(it.sourceId).push(it);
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

  const chosen = diversify(exactItems, 35);
  if (chosen.length < 8) {
    for (const it of diversify(prevItems, 20)) {
      if (chosen.length >= 25) break;
      chosen.push(it);
    }
  }
  return chosen;
}

function resolveAgyBin() {
  const localAgy = path.join(process.env.HOME || "/home/smurf", ".local", "bin", "agy");
  if (fs.existsSync(localAgy)) return localAgy;
  return "agy";
}

function buildPrompt(date, candidates) {
  const listText = candidates
    .map((c, idx) => `${idx + 1}. [${c.sourceName}] ${c.title}`)
    .join("\n");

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
  // Handle both direct structured output and CLI envelope ({ result / response / structured_output })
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

function validateAndRenderMarkdown(date, status, candidates, data) {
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
  if (!tags.length) tags.push("미국생활", "한인소식");

  const readSeconds = Math.max(30, Math.min(60, Math.round(plainLen / 8)));
  const sourceLines = sources.map(
    (s) => `  - ${s.sourceName} | ${s.title.replace(/\|/g, "-")} | ${s.url}`,
  );

  return [
    "---",
    `date: ${date}`,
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
  ].join("\n");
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

  fs.mkdirSync(path.dirname(LOCK_PATH), { recursive: true });
  if (fs.existsSync(LOCK_PATH)) {
    const stat = fs.statSync(LOCK_PATH);
    if (Date.now() - stat.mtimeMs < 30 * 60 * 1000) {
      log("Another auto-briefing run is already in progress; exiting.");
      return;
    }
  }
  fs.writeFileSync(LOCK_PATH, String(process.pid));

  const targetPath = path.join(COLUMNS_DIR, `${opts.date}.md`);
  const existedBefore = fs.existsSync(targetPath);
  const prevColumnContent = existedBefore ? fs.readFileSync(targetPath, "utf8") : null;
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

    if (fs.existsSync(targetPath) && !opts.force) {
      const existing = fs.readFileSync(targetPath, "utf8");
      if (/^status:\s*published$/m.test(existing)) {
        log(`Already published: columns/${opts.date}.md — nothing to do.`);
        return;
      }
    }

    log(`Fetching Korean-American headlines for ${opts.date}...`);
    const candidates = fetchDateHeadlines(opts.date);
    log(`Collected ${candidates.length} filtered headline candidates.`);
    if (candidates.length < 4) {
      throw new Error(`Not enough headlines collected (${candidates.length}) for ${opts.date}`);
    }

    const prompt = buildPrompt(opts.date, candidates);
    const status = opts.draft ? "draft" : "published";
    let markdown = null;
    let lastErr = null;

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        log(`Generating briefing with subscription CLI (attempt ${attempt}/2)...`);
        const structured = invokeAgyStructured(prompt);
        markdown = validateAndRenderMarkdown(opts.date, status, candidates, structured);
        break;
      } catch (err) {
        lastErr = err;
        log(`Attempt ${attempt} failed validation: ${err.message}`);
      }
    }
    if (!markdown) throw lastErr || new Error("Failed to generate valid briefing");

    fs.mkdirSync(COLUMNS_DIR, { recursive: true });
    fs.writeFileSync(targetPath, markdown, "utf8");
    log(`Wrote columns/${opts.date}.md (status: ${status}).`);

    // Build columns bundle and run full static integrity checks
    execFileSync(process.execPath, [path.join(__dirname, "build-columns.cjs")], {
      cwd: ROOT_DIR,
      stdio: "inherit",
    });
    execFileSync(process.execPath, [path.join(__dirname, "check.cjs")], {
      cwd: ROOT_DIR,
      stdio: "inherit",
    });

    if (!shouldPush) {
      log("Skipping git commit/push (--draft or --no-push).");
      return;
    }

    git(["add", `columns/${opts.date}.md`, "assets/columns-data.js"]);
    const staged = git(["diff", "--cached", "--name-only"]).trim();
    if (!staged) {
      log("No staged changes after build; nothing to push.");
      return;
    }
    git(["commit", "-m", `feat(briefing): auto-publish ${opts.date} daily briefing`]);
    try {
      git(["push", "origin", "main"]);
    } catch {
      log("Push rejected (remote advanced); rebasing and retrying push once...");
      git(["pull", "--rebase", "origin", "main"]);
      git(["push", "origin", "main"]);
    }
    log(`Successfully published and pushed ${opts.date} daily briefing!`);
  } catch (err) {
    // Roll back written files if anything failed before push
    try {
      if (existedBefore && prevColumnContent !== null) {
        fs.writeFileSync(targetPath, prevColumnContent, "utf8");
      } else if (!existedBefore && fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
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

main();
