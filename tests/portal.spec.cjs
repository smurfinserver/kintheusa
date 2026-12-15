const { test: base, expect } = require("@playwright/test");

const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const errors = [],
      network = [];
    const origin = new URL(baseURL).origin;
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("request", (r) => {
      const u = new URL(r.url());
      if (
        ["http:", "https:"].includes(u.protocol) &&
        (u.origin !== origin ||
          r.method() !== "GET" ||
          u.search ||
          r.postData())
      )
        network.push(r.url());
    });
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
    });
    await use(page);
    expect(network, "No remote requests or input in requests").toEqual([]);
    expect(
      errors,
      "No console errors, failed resources or uncaught exceptions",
    ).toEqual([]);
  },
});

test("portal news: headlines, filters, consulate links, copyright notice and zero remote fetches", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page.locator("#news-section")).toBeVisible();
  await expect(page.locator("#newsGrid .news-card")).not.toHaveCount(0);
  const initialCount = await page.locator("#newsGrid .news-card").count();
  expect(initialCount).toBeLessThanOrEqual(8);

  // Verify outbound link attributes & copyright-safe https URLs
  const links = await page.locator("#newsGrid .news-headline a").evaluateAll((els) =>
    els.map((a) => ({
      href: a.getAttribute("href"),
      target: a.getAttribute("target"),
      rel: a.getAttribute("rel"),
    })),
  );
  expect(links.length).toBeGreaterThan(0);
  for (const l of links) {
    expect(l.href).toMatch(/^https:\/\//);
    expect(l.target).toBe("_blank");
    expect(l.rel).toContain("noopener");
    expect(l.rel).toContain("noreferrer");
  }

  // Expand all news if "more" button is visible
  const moreBtn = page.locator("#newsMoreBtn");
  if (await moreBtn.isVisible()) {
    await moreBtn.click();
    expect(await page.locator("#newsGrid .news-card").count()).toBeGreaterThan(
      initialCount,
    );
  }

  // Filter by consulate category
  await page.locator('[data-news-cat="consulate"]').click();
  await expect(page.locator('[data-news-cat="consulate"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#newsGrid .news-card")).not.toHaveCount(0);

  // Search non-existent keyword and reset
  await page.locator("#newsSearch").fill("존재하지않는단신XYZ");
  await expect(page.locator("#newsEmpty")).toBeVisible();
  await page.locator("#newsResetBtn").click();
  await expect(page.locator("#newsEmpty")).toBeHidden();
  await expect(page.locator("#newsGrid .news-card")).not.toHaveCount(0);

  // 8 US consulate direct links
  await expect(page.locator("#consulateQuickLinks .consulate-chip")).toHaveCount(
    8,
  );
  const consulateUrls = await page
    .locator("#consulateQuickLinks .consulate-chip")
    .evaluateAll((els) => els.map((a) => a.getAttribute("href")));
  for (const url of consulateUrls) {
    expect(url).toMatch(/^https:\/\/overseas\.mofa\.go\.kr\//);
  }

  // Copyright compliance notice visible
  await expect(page.locator(".news-legal")).toContainText("기사 본문과 사진은 저장·복제하지 않으며");

  // No horizontal overflow and no client storage written
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(() => localStorage.length + sessionStorage.length),
  ).toBe(0);
});

test("portal community: static channels and backend-ready adapter hook", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page.locator("#community-section")).toBeVisible();
  await expect(page.locator("#communityModeBadge")).toContainText("정적");
  await expect(page.locator("#communityList .community-card")).not.toHaveCount(
    0,
  );

  await page.locator('[data-channel="immigration"]').click();
  await expect(page.locator("#communityList .community-card")).toHaveCount(1);
  await page.locator('[data-channel="all"]').click();

  // Verify future backend adapter interface works cleanly without changing DOM structure
  await page.evaluate(() => {
    window.KIN_COMMUNITY_ADAPTER = {
      mode: "api",
      label: "테스트 백엔드 연결됨",
      listPosts() {
        return [
          {
            id: "mock-post-1",
            channel: "local",
            pinned: false,
            title: "애리조나 피닉스 한인 생활 팁",
            summary: "가상 어댑터 연결 테스트 게시글입니다.",
            author: "테스터",
            date: "방금 전",
            actionLabel: "생활 도구 보기",
            actionHref: "#tools-section",
          },
        ];
      },
      renderComposer(slot) {
        slot.textContent = "어댑터 글쓰기 슬롯 마운트 완료";
      },
    };
    window.KIN_PORTAL.refreshCommunity();
  });

  await expect(page.locator("#communityModeBadge")).toHaveText(
    "테스트 백엔드 연결됨",
  );
  await expect(page.locator("#communityList .community-title")).toHaveText(
    "애리조나 피닉스 한인 생활 팁",
  );
  await expect(page.locator("#communityComposerSlot")).toContainText(
    "어댑터 글쓰기 슬롯 마운트 완료",
  );
});

test("portal daily briefing: text-first layout, date switching, safe links and CSP image guard", async ({
  page,
}) => {
  // Direct #briefing/YYYY-MM-DD deep link selects that exact date on initial load
  await page.goto("./#briefing/2026-11-05");
  await expect(page.locator("#briefing-section")).toBeVisible();
  await expect(page.locator("#briefingCard")).toBeVisible();
  await expect(page.locator("#briefingCard .briefing-date")).toContainText("2026년 11월 5일");
  await expect(page.locator("#briefingDateSelect")).toBeVisible();
  expect(
    await page.locator("#briefingDateSelect option").count(),
  ).toBeGreaterThanOrEqual(31);
  await page.locator("#briefingDateSelect").selectOption("2026-12-05");
  await expect(page.locator("#briefingCard .briefing-date")).toContainText("2026년 12월 5일");
  await expect(page.locator("#briefingCard .briefing-inline-link")).not.toHaveCount(0);

  await page.evaluate(() => {
    window.KIN_COLUMNS_DATA = {
      updatedAt: "2026-12-05",
      items: [
        {
          date: "2026-12-05",
          title: "테스트 데일리 브리핑 1일차 — 텍스트 전용 확인",
          readSeconds: 45,
          tags: ["이민·비자", "생활경제"],
          image: null,
          paragraphs: [
            "첫 번째 테스트 문단입니다. [핵심 발췌 구간][1]에 원문 링크가 바로 연결되며, [잘못된 번호][99]는 안전하게 일반 텍스트로 표시됩니다.",
            "두 번째 테스트 문단입니다. 미국 거주 한인 생활 관점에서 핵심 흐름을 정리합니다.",
          ],
          sources: [
            {
              sourceName: "테스트 언론",
              title: "관련 소식 원문",
              url: "https://example.com/news-1",
            },
          ],
        },
        {
          date: "2026-12-04",
          title: "테스트 데일리 브리핑 이전 날짜 — 외부 이미지 차단 확인",
          readSeconds: 55,
          tags: ["재외공관"],
          image: {
            src: "https://example.com/blocked-hotlink.jpg",
            alt: "외부 핫링크는 무시되어야 함",
          },
          paragraphs: ["이전 날짜 아카이브 본문입니다."],
          sources: [],
        },
      ],
    };
    window.KIN_PORTAL.refreshColumns();
  });

  await expect(page.locator("#briefingCountBadge")).toContainText("총 2편 발행");
  await expect(page.locator("#briefingCard .briefing-title")).toHaveText(
    "테스트 데일리 브리핑 1일차 — 텍스트 전용 확인",
  );
  await expect(page.locator("#briefingCard .briefing-readtime")).toHaveText(
    "약 45초 읽기",
  );
  await expect(page.locator("#briefingCard img")).toHaveCount(0);

  const inlineLink = page.locator("#briefingCard .briefing-inline-link");
  await expect(inlineLink).toHaveCount(1);
  await expect(inlineLink).toHaveText("핵심 발췌 구간↗");
  await expect(inlineLink).toHaveAttribute("href", "https://example.com/news-1");
  await expect(inlineLink).toHaveAttribute("target", "_blank");
  await expect(inlineLink).toHaveAttribute("rel", /noopener/);
  await expect(page.locator("#briefingCard .briefing-body")).toContainText("잘못된 번호");

  const srcLink = page.locator("#briefingCard .briefing-source-link");
  await expect(srcLink).toHaveAttribute("href", "https://example.com/news-1");
  await expect(srcLink).toHaveAttribute("target", "_blank");
  await expect(srcLink).toHaveAttribute("rel", /noopener/);

  // Copy button copies clean text (no long RSS URLs) + single deep link (#briefing/YYYY-MM-DD)
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (text) => (window.__copiedBriefing = text) },
    });
  });
  await page.locator('[data-col-copy="true"]').click();
  await expect(page.locator('[data-col-copy="true"]')).toHaveText("복사됨 ✓");
  const copied = await page.evaluate(() => window.__copiedBriefing || "");
  expect(copied).toContain("테스트 데일리 브리핑 1일차 — 텍스트 전용 확인");
  expect(copied).toContain("핵심 발췌 구간에 원문 링크가 바로 연결되며");
  expect(copied).toContain("원문 링크 모아보기 (테스트 언론)");
  expect(copied).toContain("#briefing/2026-12-05");
  expect(copied).not.toContain("https://example.com/news-1");

  // Switch to older date & ensure external hotlink image is strictly ignored (CSP safe)
  await page.locator('[data-col-step="older"]').click();
  await expect(page.locator("#briefingCard .briefing-title")).toHaveText(
    "테스트 데일리 브리핑 이전 날짜 — 외부 이미지 차단 확인",
  );
  await expect(page.locator("#briefingCard .briefing-readtime")).toHaveText(
    "약 1분 읽기",
  );
  await expect(page.locator("#briefingCard img")).toHaveCount(0);

  // Switch back to newest date via tab chip
  await page.locator('[data-col-date="2026-12-05"]').click();
  await expect(page.locator("#briefingCard .briefing-title")).toHaveText(
    "테스트 데일리 브리핑 1일차 — 텍스트 전용 확인",
  );

  // Hashchange to another date selects it dynamically
  await page.evaluate(() => {
    location.hash = "#briefing/2026-12-04";
  });
  await expect(page.locator("#briefingCard .briefing-title")).toHaveText(
    "테스트 데일리 브리핑 이전 날짜 — 외부 이미지 차단 확인",
  );

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(() => localStorage.length + sessionStorage.length),
  ).toBe(0);
});

test("portal regional briefings: all 7 regions, switching, deep links and regional copy", async ({
  page,
}) => {
  const expectedRegions = [
    { id: "all", label: "미국 전역" },
    { id: "az", label: "아리조나" },
    { id: "socal", label: "남가주" },
    { id: "norcal", label: "북가주" },
    { id: "tx", label: "텍사스" },
    { id: "wa", label: "워싱턴주" },
    { id: "ny-nj", label: "뉴저지·뉴욕" },
    { id: "philly", label: "필라델피아" },
  ];

  // Deep link directly into a regional edition (#briefing/az)
  await page.goto("./#briefing/az");
  await expect(page.locator("#briefingRegionTabs")).toBeVisible();
  await expect(page.locator("#briefingRegionTabs .briefing-region-btn")).toHaveCount(
    expectedRegions.length,
  );
  await expect(page.locator('[data-col-region="az"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#briefingCard .briefing-region-pill")).toHaveText(
    "아리조나",
  );
  await expect(page.locator("#briefingCard .briefing-inline-link")).not.toHaveCount(0);

  // Verify copy button includes regional title and #briefing/az/YYYY-MM-DD deep link
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (text) => (window.__copiedRegional = text) },
    });
  });
  await page.locator('[data-col-copy="true"]').click();
  const copied = await page.evaluate(() => window.__copiedRegional || "");
  expect(copied).toContain("[KIN THE USA 아리조나 1분 브리핑");
  expect(copied).toMatch(/#briefing\/az\/\d{4}-\d{2}-\d{2}/);

  // Click through every regional tab and verify published content renders cleanly
  for (const reg of expectedRegions.slice(1)) {
    await page.locator(`[data-col-region="${reg.id}"]`).click();
    await expect(page.locator(`[data-col-region="${reg.id}"]`)).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.locator("#briefingCard .briefing-region-pill")).toHaveText(
      reg.label,
    );
    await expect(page.locator("#briefingCard .briefing-title")).not.toBeEmpty();
    await expect(
      page.locator("#briefingCard .briefing-inline-link"),
    ).not.toHaveCount(0);
    await expect(
      page.locator("#briefingCard .briefing-source-link"),
    ).not.toHaveCount(0);
  }

  // Switch back to national edition via hashchange
  await page.evaluate(() => {
    location.hash = "#briefing/ny-nj";
  });
  await expect(page.locator("#briefingCard .briefing-region-pill")).toHaveText(
    "뉴저지·뉴욕",
  );
  await page.locator('[data-col-region="all"]').click();
  await expect(page.locator("#briefingCard .briefing-region-pill")).toHaveCount(0);

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(() => localStorage.length + sessionStorage.length),
  ).toBe(0);
});
