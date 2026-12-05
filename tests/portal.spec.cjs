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
