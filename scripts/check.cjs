const fs = require("node:fs"),
  vm = require("node:vm"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const html = [
  "index.html",
  "tools/pdf-editor.html",
  "tools/passport-form.html",
  "tools/guardian-form.html",
  "tools/passport-forms.html",
];
for (const file of html) {
  const text = fs.readFileSync(file, "utf8");
  assert(text.startsWith("<!doctype html>"), file);
  for (const match of text.matchAll(
    /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g,
  ))
    new vm.Script(match[1], { filename: file });
  for (const m of text.matchAll(/(?:href|src)="([^"#]+)"/g)) {
    const url = m[1];
    if (/^(data:|https?:|mailto:|#)/.test(url)) continue;
    assert(!url.startsWith("/"), "Root-absolute URL: " + url);
    assert(
      fs.existsSync(path.resolve(path.dirname(file), url.split("#")[0])),
      "Missing " + url,
    );
  }
  assert(
    !/fetch\(|XMLHttpRequest|sendBeacon|localStorage|indexedDB/.test(text),
    "Unexpected network/storage API",
  );
}
for (const f of [
  "assets/tools-extra.js",
  "assets/app.js",
  "assets/community.js",
  "assets/news-data.js",
  "assets/columns-data.js",
  "assets/public-data.js",
  "scripts/fetch-news.cjs",
  "scripts/fetch-public-data.cjs",
  "scripts/briefing-regions.cjs",
  "scripts/build-columns.cjs",
  "scripts/draft-column.cjs",
  "scripts/auto-publish-briefing.cjs",
])
  new vm.Script(fs.readFileSync(f, "utf8"), { filename: f });
for (const file of ["passport-application", "legal-guardian-consent"])
  assert(
    fs.readFileSync(`original-forms/${file}.pdf`).subarray(0, 5).toString() ===
      "%PDF-",
  );
const licenses = JSON.parse(fs.readFileSync("assets/vendor-hashes.json"));
for (const [file, hash] of Object.entries(licenses))
  assert.equal(
    crypto
      .createHash("sha256")
      .update(fs.readFileSync("assets/" + file))
      .digest("hex"),
    hash,
  );
console.log(
  "HTML, JS syntax, relative resources, original PDFs and vendor hashes: PASS",
);

for (const file of [
  "assets/app.js",
  "assets/tools-extra.js",
  "assets/community.js",
  "assets/pdf-editor.mjs",
]) {
  const text = fs.readFileSync(file, "utf8");
  assert(
    !/fetch\(|XMLHttpRequest|sendBeacon|localStorage|indexedDB|https?:\/\//.test(
      text,
    ),
    "Unexpected network/storage API: " + file,
  );
}

const newsRaw = fs.readFileSync("assets/news-data.js", "utf8");
assert(
  !/fetch\(|XMLHttpRequest|sendBeacon|localStorage|indexedDB/.test(newsRaw),
  "Unexpected network/storage API: assets/news-data.js",
);
const newsSandbox = { window: {} };
vm.runInNewContext(newsRaw, newsSandbox);
const newsData = newsSandbox.window.KIN_NEWS_DATA;
assert(newsData && newsData.policy && newsData.policy.headlinesOnly === true);
assert(Array.isArray(newsData.consulates) && newsData.consulates.length === 8);
for (const c of newsData.consulates) {
  assert(c.boardUrl.startsWith("https://overseas.mofa.go.kr/"), c.id);
}
assert(Array.isArray(newsData.items) && newsData.items.length > 0);
for (const item of newsData.items) {
  assert(typeof item.title === "string" && item.title.length >= 4 && item.title.length <= 160);
  assert(typeof item.url === "string" && item.url.startsWith("https://"));
  assert(
    !("body" in item) &&
      !("content" in item) &&
      !("html" in item) &&
      !("image" in item) &&
      !("excerpt" in item),
    "News item must only store copyright-safe headline metadata: " + item.id,
  );
}
assert(Array.isArray(newsData.communityPosts) && newsData.communityPosts.length > 0);
console.log(
  `Portal news data (${newsData.items.length} headlines, ${newsData.consulates.length} consulates): PASS`,
);

const colRaw = fs.readFileSync("assets/columns-data.js", "utf8");
assert(
  !/fetch\(|XMLHttpRequest|sendBeacon|localStorage|indexedDB/.test(colRaw),
  "Unexpected network/storage API: assets/columns-data.js",
);
const colSandbox = { window: {} };
vm.runInNewContext(colRaw, colSandbox);
const colData = colSandbox.window.KIN_COLUMNS_DATA;
assert(colData && Array.isArray(colData.items));
function validateColumnEntry(col, label) {
  assert(/^\d{4}-\d{2}-\d{2}$/.test(col.date), `${label}: Invalid column date`);
  assert(typeof col.title === "string" && col.title.length >= 4, `${label}: Invalid title`);
  assert(Array.isArray(col.paragraphs) && col.paragraphs.length > 0, `${label}: Empty paragraphs`);
  if (col.image) {
    assert(
      typeof col.image.src === "string" &&
        col.image.src.startsWith("assets/") &&
        fs.existsSync(col.image.src),
      `${label}: Column image must be an existing local assets/ file`,
    );
  }
  for (const s of col.sources || []) {
    assert(typeof s.url === "string" && s.url.startsWith("https://"), `${label}: Invalid source URL`);
  }
}
for (const col of colData.items) {
  validateColumnEntry(col, `all/${col.date}`);
}
let regionalCount = 0;
if (colData.byRegion && typeof colData.byRegion === "object") {
  for (const [regId, list] of Object.entries(colData.byRegion)) {
    assert(Array.isArray(list), `byRegion.${regId} must be an array`);
    for (const col of list) {
      validateColumnEntry(col, `${regId}/${col.date}`);
      regionalCount++;
    }
  }
}
console.log(
  `Daily briefing columns (${colData.items.length} national, ${regionalCount} regional published): PASS`,
);

const pubRaw = fs.readFileSync("assets/public-data.js", "utf8");
assert(
  !/fetch\(|XMLHttpRequest|sendBeacon|localStorage|indexedDB/.test(pubRaw),
  "Unexpected network/storage API: assets/public-data.js",
);
const pubSandbox = { window: {} };
vm.runInNewContext(pubRaw, pubSandbox);
const pubData = pubSandbox.window.KIN_PUBLIC_DATA;
assert(pubData && pubData.meta && pubData.meta.sources);
assert(
  Array.isArray(pubData.blockedIngredients) &&
    pubData.blockedIngredients.length >= 30,
  "blockedIngredients must contain at least 30 verified items",
);
for (const ing of pubData.blockedIngredients) {
  assert(typeof ing.nameKo === "string" && ing.nameKo.length > 0);
  assert(typeof ing.nameEn === "string" && ing.nameEn.length > 0);
  assert(typeof ing.reason === "string" && ing.reason.length > 0);
}
assert(
  pubData.holidays &&
    Array.isArray(pubData.holidays.years) &&
    pubData.holidays.years.includes(2026),
);
for (const y of pubData.holidays.years) {
  assert(
    Array.isArray(pubData.holidays.kr[y]) && pubData.holidays.kr[y].length >= 15,
    `Missing KR holidays for ${y}`,
  );
  assert(
    Array.isArray(pubData.holidays.us[y]) && pubData.holidays.us[y].length >= 11,
    `Missing US holidays for ${y}`,
  );
}
assert(
  pubData.lunarTable &&
    pubData.lunarTable.startYear === 1930 &&
    pubData.lunarTable.endYear === 2050 &&
    pubData.lunarTable.rows.length === 121,
  "Korean lunar table must cover 1930–2050 (121 rows)",
);
console.log(
  `Public government data (${pubData.blockedIngredients.length} blocked ingredients, ${pubData.holidays.years.join("/")} holidays, 1930–2050 lunar table): PASS`,
);

for (const f of [
  "assets/forms.js",
  "assets/form-pdf.js",
  "assets/form-catalog.js",
])
  new vm.Script(fs.readFileSync(f, "utf8"), { filename: f });
const catalog = vm.runInNewContext(
  fs.readFileSync("assets/form-catalog.js", "utf8") + "; FORM_CATALOG",
);
assert.equal(catalog.length, 14);
for (const form of catalog) {
  const pdf = fs.readFileSync("original-forms/official/" + form.id + ".pdf");
  assert.equal(
    crypto.createHash("sha256").update(pdf).digest("hex"),
    form.sha256,
  );
  if (!form.example)
    for (let i = 1; i <= form.pages; i++)
      assert(fs.existsSync(`assets/form-pages/${form.id}-${i}.png`));
}
console.log("Official form catalog, 14 PDF hashes and page images: PASS");

require("node:child_process").execFileSync(process.execPath, [
  "--check",
  "assets/pdf-editor.mjs",
]);
console.log("PDF editor module syntax: PASS");
