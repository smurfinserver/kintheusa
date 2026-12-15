#!/usr/bin/env node
"use strict";

/**
 * KIN THE USA — Daily 1-Minute Briefing Column Builder
 *
 * Reads Markdown files from `columns/YYYY-MM-DD.md` and compiles ONLY entries
 * with `status: published` into the static browser bundle `assets/columns-data.js`.
 * Entries marked `status: draft` stay local/unpublished until reviewed and approved.
 */

const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const {
  REGIONAL_EDITIONS,
  getPublicRegionMeta,
} = require("./briefing-regions.cjs");

const ROOT_DIR = path.resolve(__dirname, "..");
const COLUMNS_DIR = path.join(ROOT_DIR, "columns");
const REGIONS_DIR = path.join(COLUMNS_DIR, "regions");
const OUTPUT_PATH = path.join(ROOT_DIR, "assets", "columns-data.js");

function parseFrontmatterMarkdown(raw, filename, expectedRegion = "all") {
  const normalized = raw.replace(/\r\n/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert(match, `${filename}: missing YAML frontmatter (--- ... ---)`);

  const headerLines = match[1].split("\n");
  const bodyRaw = match[2].trim();
  const meta = { sources: [] };
  let inSources = false;

  for (const line of headerLines) {
    if (!line.trim()) continue;
    if (inSources && /^\s*-\s+/.test(line)) {
      const entry = line.replace(/^\s*-\s+/, "").trim();
      const parts = entry.split("|").map((s) => s.trim());
      assert(
        parts.length >= 3,
        `${filename}: source line must be "출처 | 제목 | https://..." -> ${entry}`,
      );
      const [sourceName, title, url] = [
        parts[0],
        parts.slice(1, -1).join(" | "),
        parts[parts.length - 1],
      ];
      assert(
        /^https:\/\//.test(url),
        `${filename}: source URL must start with https:// -> ${url}`,
      );
      meta.sources.push({ sourceName, title, url });
      continue;
    }

    inSources = false;
    const kv = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
    assert(kv, `${filename}: invalid frontmatter line -> ${line}`);
    const key = kv[1];
    const value = kv[2].trim();
    if (key === "sources") {
      inSources = true;
    } else {
      meta[key] = value.replace(/^["']|["']$/g, "");
    }
  }

  assert(
    /^\d{4}-\d{2}-\d{2}$/.test(meta.date || ""),
    `${filename}: invalid or missing date (YYYY-MM-DD)`,
  );
  assert(
    ["draft", "published"].includes(meta.status),
    `${filename}: status must be "draft" or "published"`,
  );
  assert(
    meta.title && meta.title.length >= 4 && meta.title.length <= 120,
    `${filename}: title must be 4..120 characters`,
  );

  const paragraphs = bodyRaw
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\n+/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  assert(paragraphs.length > 0, `${filename}: column body must not be empty`);

  for (const p of paragraphs) {
    for (const ref of p.matchAll(/\[([^\]]+)\]\[(\d+)\]/g)) {
      const idx = Number(ref[2]);
      assert(
        idx >= 1 && idx <= meta.sources.length,
        `${filename}: inline source reference [${ref[1]}][${idx}] out of range (1..${meta.sources.length})`,
      );
    }
  }

  const plainBody = paragraphs
    .join(" ")
    .replace(/\[([^\]]+)\]\[\d+\]/g, "$1");
  const charCount = plainBody.replace(/\s+/g, "").length;
  const readSeconds =
    meta.readSeconds && /^\d+$/.test(meta.readSeconds)
      ? Number(meta.readSeconds)
      : Math.max(25, Math.min(90, Math.round(charCount / 8)));

  const tags = (meta.tags || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 5);

  let image = null;
  if (meta.image) {
    assert(
      !/^https?:\/\//i.test(meta.image) && !meta.image.startsWith("/"),
      `${filename}: image must be a relative local path (e.g. assets/columns/...), not remote URL`,
    );
    assert(
      meta.image.startsWith("assets/"),
      `${filename}: image must live under assets/ so dist/ includes it`,
    );
    assert(
      fs.existsSync(path.join(ROOT_DIR, meta.image)),
      `${filename}: missing local image file ${meta.image}`,
    );
    image = {
      src: meta.image,
      alt: meta.imageAlt || meta.title,
      credit: meta.imageCredit || "",
    };
  }

  const region = meta.region || expectedRegion || "all";
  assert(
    region === expectedRegion,
    `${filename}: region "${region}" does not match expected "${expectedRegion}"`,
  );

  return {
    date: meta.date,
    region,
    status: meta.status,
    title: meta.title,
    readSeconds,
    charCount,
    tags,
    image,
    paragraphs,
    sources: meta.sources,
  };
}

function collectColumnsFromDir(dirPath, expectedRegion, labelPrefix) {
  if (!fs.existsSync(dirPath)) return { published: [], draftCount: 0 };
  const files = fs
    .readdirSync(dirPath)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f))
    .sort()
    .reverse();

  const published = [];
  let draftCount = 0;

  for (const file of files) {
    const raw = fs.readFileSync(path.join(dirPath, file), "utf8");
    const parsed = parseFrontmatterMarkdown(
      raw,
      `${labelPrefix}${file}`,
      expectedRegion,
    );
    if (parsed.status === "published") {
      const { status: _omit, ...publicEntry } = parsed;
      published.push(publicEntry);
    } else {
      draftCount++;
    }
  }
  return { published, draftCount };
}

function main() {
  fs.mkdirSync(COLUMNS_DIR, { recursive: true });

  const national = collectColumnsFromDir(COLUMNS_DIR, "all", "columns/");
  const byRegion = {};
  let regionalPublished = 0;
  let regionalDrafts = 0;

  for (const reg of REGIONAL_EDITIONS) {
    const res = collectColumnsFromDir(
      path.join(REGIONS_DIR, reg.id),
      reg.id,
      `columns/regions/${reg.id}/`,
    );
    byRegion[reg.id] = res.published;
    regionalPublished += res.published.length;
    regionalDrafts += res.draftCount;
  }

  const allDates = [
    ...national.published.map((c) => c.date),
    ...Object.values(byRegion).flatMap((arr) => arr.map((c) => c.date)),
  ].sort();

  const payload = {
    updatedAt: allDates.length > 0 ? allDates[allDates.length - 1] : "",
    policy: {
      reviewedBeforePublish: true,
      noAiGeneratedImages: true,
    },
    regions: getPublicRegionMeta(),
    items: national.published,
    byRegion,
  };

  const out =
    "/* Auto-generated by scripts/build-columns.cjs from published columns/ files. */\n" +
    '"use strict";\n' +
    `window.KIN_COLUMNS_DATA = ${JSON.stringify(payload, null, 2)};\n`;

  fs.writeFileSync(OUTPUT_PATH, out, "utf8");
  console.log(
    `Columns build: ${national.published.length} national + ${regionalPublished} regional published (${national.draftCount + regionalDrafts} draft(s) skipped) -> assets/columns-data.js`,
  );
}

main();
