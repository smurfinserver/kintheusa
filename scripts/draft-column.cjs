#!/usr/bin/env node
"use strict";

/**
 * KIN THE USA — Subscription-CLI Daily Column Drafter (No API Key Required)
 *
 * Uses local subscription CLI (`agy -p` by default, or `gemini -p` via `--cli gemini`)
 * to generate a 30–60 second Korean-American daily briefing draft from collected
 * headlines in `assets/news-data.js`. Always writes `status: draft` so the owner
 * reviews and approves before publication.
 *
 * Usage:
 *   node scripts/draft-column.cjs [--date YYYY-MM-DD] [--refresh] [--cli agy|gemini] [--force] [--pr]
 */

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");
const { ALL_REGIONS, getRegionById } = require("./briefing-regions.cjs");
const { fetchRegionalHeadlines } = require("./auto-publish-briefing.cjs");

const ROOT_DIR = path.resolve(__dirname, "..");
const NEWS_DATA_PATH = path.join(ROOT_DIR, "assets", "news-data.js");
const COLUMNS_DIR = path.join(ROOT_DIR, "columns");
const REGIONS_DIR = path.join(COLUMNS_DIR, "regions");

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

function parseArgs(argv) {
  const opts = {
    date: getTodayPT(),
    region: "all",
    refresh: false,
    cli: "agy",
    force: false,
    pr: false,
    contextOnly: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--refresh") opts.refresh = true;
    else if (a === "--force") opts.force = true;
    else if (a === "--pr") opts.pr = true;
    else if (a === "--context-only") opts.contextOnly = true;
    else if (a === "--date" && argv[i + 1]) opts.date = argv[++i];
    else if (a === "--region" && argv[i + 1]) opts.region = argv[++i].trim();
    else if (a === "--cli" && argv[i + 1]) opts.cli = argv[++i];
  }
  return opts;
}

function loadHeadlines() {
  const raw = fs.readFileSync(NEWS_DATA_PATH, "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(raw, sandbox);
  const items = sandbox.window.KIN_NEWS_DATA?.items || [];
  return items.slice(0, 28);
}

function buildPrompt(date, items, region) {
  const isRegional = region && region.id !== "all";
  const headlineLines = items
    .map(
      (it, idx) =>
        `${idx + 1}. [${it.sourceName}]${it.category ? ` (${it.category})` : ""} ${it.title} | ${it.url}`,
    )
    .join("\n");

  const headerIntro = isRegional
    ? [
        `당신은 미국 거주 한국인 포털 'KIN THE USA'의 [${region.label}] 지역 1분 브리핑 에디터입니다.`,
        `아래 ${date} 기준 수집된 ${region.label}(${region.subtitle}) 관련 한인 언론 및 현지 지역 언론 헤드라인 목록만을 참고하여, ${region.label} 거주 한인이 30초~1분 만에 읽을 수 있는 짧은 브리핑 칼럼 초안을 작성하세요.`,
        `지역 포커스: ${region.focusPrompt}`,
      ]
    : [
        `당신은 미국 거주 한국인 포털 'KIN THE USA'의 일일 1분 브리핑 에디터입니다.`,
        `아래 ${date} 기준 수집된 미주 한인 언론·재외공관 헤드라인 목록만을 참고하여, 독자가 30초~1분 만에 읽을 수 있는 짧은 브리핑 칼럼 초안을 작성하세요.`,
      ];

  return [
    ...headerIntro,
    ``,
    `[엄격한 규칙]`,
    `1. 헤드라인에 없는 구체적 수치·인물 발언·세부 배경을 절대 지어내지 마세요.`,
    `2. 단일 기사를 베끼지 말고, 4~5개 주요 흐름을 ${isRegional ? `${region.label} 거주 한인` : "미국 거주 한인"}의 생활 관점으로 자연스럽게 묶어 주세요.`,
    `3. 분량: 공백 제외 약 300~450자, 2~3개의 짧은 문단. 텍스트만으로 읽기 매끄럽게 작성하세요.`,
    `4. 본문에서 각 소식을 언급하는 핵심 구절마다 [표시 문구][번호] 형태로 인라인 링크를 달아 주세요(번호는 sources 목록의 1번부터 순서대로 매핑).`,
    `5. 반드시 아래 Markdown Frontmatter 형식만 그대로 출력하세요(설명 문구·코드펜스 없이 바로 ---로 시작):`,
    ``,
    `---`,
    `date: ${date}`,
    ...(isRegional ? [`region: ${region.id}`] : []),
    `status: draft`,
    `title: (한눈에 들어오는 25~45자 한국어 제목)`,
    `readSeconds: 45`,
    `tags: (쉼표로 구분된 2~3개 키워드)`,
    `image:`,
    `imageAlt:`,
    `imageCredit:`,
    `sources:`,
    `  - 출처명 | 기사 제목 | https://원문URL`,
    `---`,
    ``,
    `(본문 2~3문단)`,
    ``,
    `[수집된 헤드라인 목록]`,
    headlineLines,
  ].join("\n");
}

function resolveCliBin(cliName) {
  if (cliName === "agy") {
    const localAgy = path.join(process.env.HOME || "", ".local", "bin", "agy");
    if (fs.existsSync(localAgy)) return localAgy;
    return "agy";
  }
  return cliName;
}

function runSubscriptionCli(cliName, prompt) {
  const bin = resolveCliBin(cliName);
  const args =
    cliName === "agy"
      ? ["--disable-slash-commands", "--output-format", "text", "-p", prompt]
      : ["-p", prompt];
  const out = execFileSync(bin, args, {
    encoding: "utf8",
    maxBuffer: 2 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
  return out.trim().replace(/^```(?:markdown|md)?\n/i, "").replace(/\n```$/, "").trim();
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(opts.date)) {
    console.error("Invalid --date format. Expected YYYY-MM-DD.");
    process.exit(1);
  }

  const region = getRegionById(opts.region);
  if (!region) {
    console.error(
      `Unknown --region "${opts.region}". Valid: ${ALL_REGIONS.map((r) => r.id).join(", ")}`,
    );
    process.exit(1);
  }

  let items;
  if (region.id === "all") {
    if (opts.refresh) {
      execFileSync(process.execPath, [path.join(__dirname, "fetch-news.cjs")], {
        stdio: "inherit",
      });
    }
    items = loadHeadlines();
  } else {
    items = fetchRegionalHeadlines(region, opts.date);
  }

  const prompt = buildPrompt(opts.date, items, region);
  if (opts.contextOnly) {
    console.log(prompt);
    return;
  }

  const targetDir =
    region.id === "all" ? COLUMNS_DIR : path.join(REGIONS_DIR, region.id);
  fs.mkdirSync(targetDir, { recursive: true });
  const targetPath = path.join(targetDir, `${opts.date}.md`);
  if (fs.existsSync(targetPath) && !opts.force) {
    console.error(`Already exists: ${targetPath} (use --force to overwrite)`);
    process.exit(1);
  }

  console.log(`Generating draft for ${opts.date} using subscription CLI (${opts.cli})...`);
  const draft = runSubscriptionCli(opts.cli, prompt);
  if (!draft.startsWith("---\n")) {
    console.error("CLI output did not start with expected frontmatter (---).");
    process.exit(1);
  }
  const safeDraft = draft.replace(/^status:\s*published$/m, "status: draft");
  fs.writeFileSync(targetPath, safeDraft + "\n", "utf8");
  console.log(`Draft saved (status: draft): ${path.relative(ROOT_DIR, targetPath)}`);

  if (opts.pr) {
    const branch = `column/${opts.date}`;
    execFileSync("git", ["checkout", "-B", branch], { stdio: "inherit" });
    execFileSync("git", ["add", targetPath], { stdio: "inherit" });
    execFileSync("git", ["commit", "-m", `draft(column): ${opts.date} daily 1-minute briefing`], {
      stdio: "inherit",
    });
    execFileSync("git", ["push", "-u", "origin", branch, "--force-with-lease"], {
      stdio: "inherit",
    });
    execFileSync(
      "gh",
      [
        "pr",
        "create",
        "--title",
        `[브리핑 검수] ${opts.date} 오늘의 1분 브리핑`,
        "--body",
        `검수 후 \`status: draft\`를 \`status: published\`로 바꾸고 Merge하면 자동 배포됩니다.\n\n---\n\n${safeDraft}`,
      ],
      { stdio: "inherit" },
    );
  }
}

main();
