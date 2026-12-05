"use strict";
/* KIN THE USA — Portal News Briefs & Backend-Ready Community Module
 * Strictly static by default (zero network requests, zero client storage).
 * Future self-hosted backend can mount `window.KIN_COMMUNITY_ADAPTER` with:
 *   { mode: "api", listPosts(opts), renderComposer(el), openPost(id) }
 */
(function () {
  const NEWS_CATEGORIES = [
    { id: "all", label: "전체 소식" },
    { id: "consulate", label: "재외공관 · 영사" },
    { id: "community", label: "한인 사회 · 지역" },
    { id: "us-economy", label: "미국 뉴스 · 경제" },
    { id: "immigration", label: "이민 · 비자 · 한국" },
  ];

  const COMMUNITY_CHANNELS = [
    { id: "all", label: "전체 채널" },
    { id: "immigration", label: "이민 · 여권 Q&A" },
    { id: "local", label: "지역 소식" },
    { id: "life", label: "생활 정보 · 꿀팁" },
    { id: "general", label: "자유 · 운영 안내" },
  ];

  const INITIAL_NEWS_LIMIT = 8;

  const $ = (s) => document.querySelector(s);
  const escapeHtml = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );

  function safeExternalUrl(raw) {
    try {
      const u = new URL(String(raw || "").trim());
      return u.protocol === "https:" ? u.href : null;
    } catch {
      return null;
    }
  }

  function safeInternalOrExternalHref(raw) {
    const str = String(raw || "").trim();
    if (!str) return "#";
    if (
      str.startsWith("#") ||
      /^(?:tools\/[a-z0-9._/-]+|index\.html)$/i.test(str)
    ) {
      return str;
    }
    return safeExternalUrl(str) || "#";
  }

  function formatDateLabel(iso) {
    if (!iso) return "";
    const time = Date.parse(iso);
    if (Number.isNaN(time)) return "";
    try {
      return new Intl.DateTimeFormat("ko-KR", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(time));
    } catch {
      return String(iso).slice(0, 10);
    }
  }

  function formatUpdatedLabel(iso) {
    if (!iso) return "업데이트 대기 중";
    const time = Date.parse(iso);
    if (Number.isNaN(time)) return "업데이트 정보 없음";
    try {
      const pt = new Intl.DateTimeFormat("ko-KR", {
        timeZone: "America/Los_Angeles",
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(time));
      return `최근 갱신 ${pt} (미 서부)`;
    } catch {
      return `최근 갱신 ${String(iso).slice(0, 10)}`;
    }
  }

  function categoryLabel(id) {
    const found = NEWS_CATEGORIES.find((c) => c.id === id);
    return found ? found.label : "한인 소식";
  }

  function channelLabel(id) {
    const found = COMMUNITY_CHANNELS.find((c) => c.id === id);
    return found ? found.label : "커뮤니티";
  }

  function sourceToneClass(sourceId, isOfficial) {
    if (isOfficial || sourceId === "consulate") return "src-official";
    if (sourceId === "radiokorea") return "src-rk";
    if (sourceId === "koreadaily") return "src-kd";
    if (sourceId === "koreatimes") return "src-kt";
    if (sourceId === "chosundaily") return "src-cd";
    if (sourceId === "voakorea") return "src-voa";
    return "src-default";
  }

  function initPortal() {
    const data = window.KIN_NEWS_DATA || {
      updatedAt: "",
      sources: [],
      consulates: [],
      items: [],
      communityPosts: [],
    };
    const allItems = Array.isArray(data.items)
      ? data.items.filter((i) => i && i.title && safeExternalUrl(i.url))
      : [];
    const consulates = Array.isArray(data.consulates) ? data.consulates : [];
    const sources = Array.isArray(data.sources) ? data.sources : [];

    let activeNewsCategory = "all";
    let activeNewsSource = "all";
    let newsQuery = "";
    let showAllNews = false;
    let activeChannel = "all";

    const updatedEl = $("#newsUpdatedAt");
    if (updatedEl) {
      updatedEl.textContent = formatUpdatedLabel(data.updatedAt);
    }

    function getFilteredNews() {
      const q = newsQuery.trim().toLocaleLowerCase();
      return allItems.filter((item) => {
        if (
          activeNewsCategory !== "all" &&
          item.category !== activeNewsCategory
        ) {
          return false;
        }
        if (activeNewsSource !== "all" && item.sourceId !== activeNewsSource) {
          return false;
        }
        if (q) {
          const hay =
            `${item.title} ${item.sourceName} ${item.region || ""} ${categoryLabel(item.category)}`.toLocaleLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    function renderNewsFilters() {
      const catBox = $("#newsCategoryFilters");
      if (catBox) {
        catBox.innerHTML = NEWS_CATEGORIES.map((c) => {
          const count =
            c.id === "all"
              ? allItems.length
              : allItems.filter((i) => i.category === c.id).length;
          return `<button type="button" class="filter news-filter ${activeNewsCategory === c.id ? "active" : ""}" data-news-cat="${escapeHtml(c.id)}" aria-pressed="${activeNewsCategory === c.id}">${escapeHtml(c.label)}<span class="filter-count">${count}</span></button>`;
        }).join("");
      }

      const srcBox = $("#newsSourceFilters");
      if (srcBox) {
        const list = [{ id: "all", name: "전체 출처" }, ...sources];
        srcBox.innerHTML = list
          .map((s) => {
            const count =
              s.id === "all"
                ? allItems.length
                : allItems.filter((i) => i.sourceId === s.id).length;
            return `<button type="button" class="source-chip ${activeNewsSource === s.id ? "active" : ""}" data-news-src="${escapeHtml(s.id)}" aria-pressed="${activeNewsSource === s.id}">${escapeHtml(s.name)} <span>${count}</span></button>`;
          })
          .join("");
      }
    }

    function renderNewsList() {
      const grid = $("#newsGrid");
      const countEl = $("#newsResultCount");
      const emptyEl = $("#newsEmpty");
      const moreWrap = $("#newsMoreWrap");
      const moreBtn = $("#newsMoreBtn");
      if (!grid) return;

      const filtered = getFilteredNews();
      const visible = showAllNews
        ? filtered
        : filtered.slice(0, INITIAL_NEWS_LIMIT);

      if (countEl) {
        countEl.innerHTML = `<span>${filtered.length}</span>건의 단신 · 공지`;
      }

      grid.innerHTML = visible
        .map((item) => {
          const safeUrl = safeExternalUrl(item.url);
          const dateText = formatDateLabel(item.publishedAt);
          const tone = sourceToneClass(item.sourceId, item.isOfficial);
          const badgePrefix = item.isOfficial ? "공식 공지 · " : "";
          return `<article class="news-card ${item.isOfficial ? "is-official" : ""}">
            <div class="news-card-meta">
              <span class="news-source ${tone}">${escapeHtml(badgePrefix + item.sourceName)}</span>
              <span class="news-cat-tag">${escapeHtml(categoryLabel(item.category))}</span>
              ${dateText ? `<time class="news-date" datetime="${escapeHtml(item.publishedAt)}">${escapeHtml(dateText)}</time>` : ""}
            </div>
            <h3 class="news-headline">
              <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a>
            </h3>
            <div class="news-card-foot">
              <span class="news-region">${escapeHtml(item.region || "미국 전역")}</span>
              <a class="news-outlink" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(item.title)} 원문 열기">원문 보기 ↗</a>
            </div>
          </article>`;
        })
        .join("");

      if (emptyEl) emptyEl.hidden = filtered.length > 0;
      if (moreWrap && moreBtn) {
        const remaining = filtered.length - visible.length;
        if (filtered.length > INITIAL_NEWS_LIMIT) {
          moreWrap.hidden = false;
          moreBtn.textContent = showAllNews
            ? "단신 접기"
            : `단신 더 보기 (${remaining}건 더 있음)`;
          moreBtn.setAttribute("aria-expanded", String(showAllNews));
        } else {
          moreWrap.hidden = true;
        }
      }
    }

    function renderConsulates() {
      const box = $("#consulateQuickLinks");
      if (!box) return;
      box.innerHTML = consulates
        .map((m) => {
          const url = safeExternalUrl(m.boardUrl);
          if (!url) return "";
          return `<a class="consulate-chip" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(m.name + " (" + m.region + ")")}">
            <strong>${escapeHtml(m.shortName)}</strong>
            <span>${escapeHtml(m.region)}</span>
          </a>`;
        })
        .join("");
    }

    // Static default adapter; can be swapped later with a self-hosted backend adapter.
    const staticCommunityAdapter = {
      mode: "static",
      label: "정적 큐레이션 모드 · 로그인 없음",
      listPosts(channel) {
        const posts = Array.isArray(data.communityPosts)
          ? data.communityPosts
          : [];
        return channel === "all"
          ? posts
          : posts.filter((p) => p.channel === channel);
      },
    };

    function getCommunityAdapter() {
      const custom = window.KIN_COMMUNITY_ADAPTER;
      if (custom && typeof custom.listPosts === "function") return custom;
      return staticCommunityAdapter;
    }

    function renderCommunityChannels() {
      const box = $("#communityChannels");
      if (!box) return;
      const adapter = getCommunityAdapter();
      const allPosts = adapter.listPosts("all") || [];
      box.innerHTML = COMMUNITY_CHANNELS.map((ch) => {
        const count =
          ch.id === "all"
            ? allPosts.length
            : allPosts.filter((p) => p.channel === ch.id).length;
        return `<button type="button" class="filter ${activeChannel === ch.id ? "active" : ""}" data-channel="${escapeHtml(ch.id)}" aria-pressed="${activeChannel === ch.id}">${escapeHtml(ch.label)}<span class="filter-count">${count}</span></button>`;
      }).join("");
    }

    function renderCommunityBoard() {
      const listEl = $("#communityList");
      const modeBadge = $("#communityModeBadge");
      const composerSlot = $("#communityComposerSlot");
      if (!listEl) return;

      const adapter = getCommunityAdapter();
      if (modeBadge) {
        modeBadge.textContent =
          adapter.label ||
          (adapter.mode === "api"
            ? "실시간 커뮤니티 연결됨"
            : "정적 큐레이션 모드 · 로그인 없음");
      }

      const posts = adapter.listPosts(activeChannel) || [];
      listEl.innerHTML = posts
        .map((post) => {
          const href = safeInternalOrExternalHref(post.actionHref);
          const isExternal = Boolean(safeExternalUrl(href));
          const extAttrs = isExternal
            ? ' target="_blank" rel="noopener noreferrer"'
            : "";
          const actionAttr =
            href === "#news-consulate" ? ' data-jump-consulate="true"' : "";
          return `<article class="community-card ${post.pinned ? "is-pinned" : ""}">
            <div class="community-card-top">
              <span class="community-channel">${escapeHtml(channelLabel(post.channel))}</span>
              ${post.pinned ? '<span class="community-pin">고정 안내</span>' : ""}
              <span class="community-meta">${escapeHtml(post.author || "KIN")} · ${escapeHtml(post.date || "")}</span>
            </div>
            <h3 class="community-title">${escapeHtml(post.title)}</h3>
            <p class="community-summary">${escapeHtml(post.summary)}</p>
            ${
              post.actionLabel
                ? `<div class="community-foot"><a class="community-action" href="${escapeHtml(href)}"${extAttrs}${actionAttr}>${escapeHtml(post.actionLabel)} →</a></div>`
                : ""
            }
          </article>`;
        })
        .join("");

      if (composerSlot && typeof adapter.renderComposer === "function") {
        adapter.renderComposer(composerSlot);
      }
    }

    // Event wiring
    $("#newsCategoryFilters")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-news-cat]");
      if (!btn) return;
      activeNewsCategory = btn.dataset.newsCat;
      showAllNews = false;
      renderNewsFilters();
      renderNewsList();
    });

    $("#newsSourceFilters")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-news-src]");
      if (!btn) return;
      activeNewsSource = btn.dataset.newsSrc;
      showAllNews = false;
      renderNewsFilters();
      renderNewsList();
    });

    $("#newsSearch")?.addEventListener("input", (e) => {
      newsQuery = e.target.value;
      showAllNews = false;
      renderNewsList();
    });

    $("#newsResetBtn")?.addEventListener("click", () => {
      activeNewsCategory = "all";
      activeNewsSource = "all";
      newsQuery = "";
      showAllNews = false;
      const input = $("#newsSearch");
      if (input) input.value = "";
      renderNewsFilters();
      renderNewsList();
    });

    $("#newsMoreBtn")?.addEventListener("click", () => {
      showAllNews = !showAllNews;
      renderNewsList();
    });

    $("#communityChannels")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-channel]");
      if (!btn) return;
      activeChannel = btn.dataset.channel;
      renderCommunityChannels();
      renderCommunityBoard();
    });

    function jumpToSection(sectionId, options) {
      if (location.hash.startsWith("#tool/")) {
        location.hash = "";
      }
      if (options && options.newsCategory) {
        activeNewsCategory = options.newsCategory;
        activeNewsSource = "all";
        showAllNews = false;
        renderNewsFilters();
        renderNewsList();
      }
      const target = document.getElementById(sectionId);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    document.querySelectorAll("[data-portal-nav]").forEach((el) => {
      el.addEventListener("click", (e) => {
        const dest = el.dataset.portalNav;
        if (!dest) return;
        e.preventDefault();
        if (dest === "home") {
          if (location.hash.startsWith("#tool/")) location.hash = "";
          window.scrollTo({ top: 0, behavior: "smooth" });
        } else if (dest === "consulate") {
          jumpToSection("news-section", { newsCategory: "consulate" });
        } else if (dest === "news") {
          jumpToSection("news-section", { newsCategory: "all" });
        } else if (dest === "tools") {
          jumpToSection("tools-section");
        } else if (dest === "community") {
          jumpToSection("community-section");
        }
      });
    });

    $("#communityList")?.addEventListener("click", (e) => {
      const link = e.target.closest("[data-jump-consulate]");
      if (!link) return;
      e.preventDefault();
      jumpToSection("news-section", { newsCategory: "consulate" });
    });

    renderNewsFilters();
    renderNewsList();
    renderConsulates();
    renderCommunityChannels();
    renderCommunityBoard();

    window.KIN_PORTAL = {
      refreshCommunity() {
        renderCommunityChannels();
        renderCommunityBoard();
      },
      filterNewsByCategory(cat) {
        activeNewsCategory = cat || "all";
        showAllNews = false;
        renderNewsFilters();
        renderNewsList();
      },
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPortal);
  } else {
    initPortal();
  }
})();
