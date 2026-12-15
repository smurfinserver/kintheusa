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

  const DEFAULT_BRIEFING_REGIONS = [
    { id: "all", label: "미국 전역", shortLabel: "미국 전역", subtitle: "미주 한인 주요 소식 · 재외공관 흐름" },
    { id: "az", label: "아리조나", shortLabel: "아리조나", subtitle: "피닉스 · 스코츠데일 · 챈들러 · 투손" },
    { id: "socal", label: "남가주", shortLabel: "남가주", subtitle: "LA · 오렌지카운티 · 어바인 · 샌디에이고" },
    { id: "norcal", label: "북가주", shortLabel: "북가주", subtitle: "샌프란시스코 · 실리콘밸리 · 산호세 · 베이지역" },
    { id: "tx", label: "텍사스", shortLabel: "텍사스", subtitle: "달라스 · 휴스턴 · 오스틴 · 캐롤튼" },
    { id: "wa", label: "워싱턴주", shortLabel: "워싱턴주", subtitle: "시애틀 · 벨뷰 · 타코마 · 페더럴웨이" },
    { id: "ny-nj", label: "뉴저지·뉴욕", shortLabel: "뉴저지·뉴욕", subtitle: "뉴저지(포트리·팰팍) · 뉴욕시(맨해튼·플러싱)" },
    { id: "philly", label: "필라델피아", shortLabel: "필라델피아", subtitle: "필라델피아 · 몽고메리카운티 · 체리힐" },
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
    let activeColumnRegion = "all";
    let activeColumnDate = "";

    function formatKoreanIsoDate(iso) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return String(iso || "");
      const [y, m, d] = iso.split("-").map(Number);
      const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
      const dow = weekdays[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
      return `${y}년 ${m}월 ${d}일 (${dow})`;
    }

    function formatShortIsoDate(iso) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return String(iso || "");
      const [y, m, d] = iso.split("-").map(Number);
      const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
      const dow = weekdays[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
      return `${m}.${d} (${dow})`;
    }

    function formatReadDuration(seconds) {
      const sec = Number(seconds) || 45;
      if (sec < 55) return `약 ${sec}초 읽기`;
      return "약 1분 읽기";
    }

    function safeLocalAssetPath(raw) {
      const str = String(raw || "").trim();
      if (!str || str.startsWith("/") || str.includes("..")) return null;
      return /^assets\/[a-z0-9._/-]+\.(?:png|jpe?g|webp|svg)$/i.test(str)
        ? str
        : null;
    }

    function getBriefingRegions() {
      const colData = window.KIN_COLUMNS_DATA;
      if (colData && Array.isArray(colData.regions) && colData.regions.length > 0) {
        return colData.regions;
      }
      return DEFAULT_BRIEFING_REGIONS;
    }

    function hasRegionalBriefings() {
      const colData = window.KIN_COLUMNS_DATA;
      if (!colData) return false;
      if (Array.isArray(colData.regions) && colData.regions.length > 1) return true;
      if (colData.byRegion && typeof colData.byRegion === "object") {
        return Object.values(colData.byRegion).some(
          (arr) => Array.isArray(arr) && arr.length > 0,
        );
      }
      return false;
    }

    function getColumns(regionId) {
      const colData = window.KIN_COLUMNS_DATA;
      if (!colData) return [];
      const reg = regionId || activeColumnRegion || "all";
      const list =
        reg === "all"
          ? colData.items
          : colData.byRegion && Array.isArray(colData.byRegion[reg])
            ? colData.byRegion[reg]
            : [];
      if (!Array.isArray(list)) return [];
      return list.filter(
        (c) => c && c.date && c.title && Array.isArray(c.paragraphs) && c.paragraphs.length > 0,
      );
    }

    function getActiveRegionMeta() {
      const regions = getBriefingRegions();
      return (
        regions.find((r) => r.id === activeColumnRegion) ||
        DEFAULT_BRIEFING_REGIONS[0]
      );
    }

    function renderBriefingParagraph(text, sources) {
      const str = String(text || "");
      const list = Array.isArray(sources) ? sources : [];
      const re = /\[([^\]]+)\]\[(\d+)\]/g;
      let html = "";
      let lastIndex = 0;
      let match;
      while ((match = re.exec(str)) !== null) {
        if (match.index > lastIndex) {
          html += escapeHtml(str.slice(lastIndex, match.index));
        }
        const label = match[1];
        const idx = Number(match[2]) - 1;
        const src = idx >= 0 && idx < list.length ? list[idx] : null;
        const url = src ? safeExternalUrl(src.url) : null;
        if (url) {
          const tip = src.sourceName
            ? `${src.sourceName} · ${src.title || ""}`
            : src.title || "";
          html += `<a class="briefing-inline-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(tip)}">${escapeHtml(label)}<span class="briefing-inline-arrow" aria-hidden="true">↗</span></a>`;
        } else {
          html += escapeHtml(label);
        }
        lastIndex = re.lastIndex;
      }
      if (lastIndex < str.length) {
        html += escapeHtml(str.slice(lastIndex));
      }
      return `<p>${html}</p>`;
    }

    function formatBriefingCopyText(col) {
      const bodyLines = (col.paragraphs || []).map((p) =>
        String(p || "").replace(/\[([^\]]+)\]\[\d+\]/g, "$1"),
      );

      const uniqueSources = [];
      for (const s of col.sources || []) {
        const name = String(s.sourceName || "").trim();
        if (name && !uniqueSources.includes(name)) uniqueSources.push(name);
      }

      const isRegional = activeColumnRegion && activeColumnRegion !== "all";
      const regionMeta = getActiveRegionMeta();
      const hashPath = isRegional
        ? `#briefing/${activeColumnRegion}/${col.date}`
        : `#briefing/${col.date}`;
      const pageUrl = `${location.origin}${location.pathname}${hashPath}`;
      const sourceSummary = uniqueSources.length
        ? ` (${uniqueSources.join(" · ")})`
        : "";
      const heading = isRegional
        ? `[KIN THE USA ${regionMeta.label} 1분 브리핑 · ${formatKoreanIsoDate(col.date)}]`
        : `[KIN THE USA 오늘의 1분 브리핑 · ${formatKoreanIsoDate(col.date)}]`;

      return [
        heading,
        col.title,
        "",
        ...bodyLines.flatMap((line, i) =>
          i < bodyLines.length - 1 ? [line, ""] : [line],
        ),
        "",
        `원문 링크 모아보기${sourceSummary}`,
        pageUrl,
      ].join("\n");
    }

    function applyBriefingHash(scrollIntoView) {
      const hash = location.hash || "";
      let nextRegion = null;
      let nextDate = "";

      const mRegDate = hash.match(/^#briefing\/([a-z0-9-]+)\/(\d{4}-\d{2}-\d{2})$/);
      const mDate = hash.match(/^#briefing\/(\d{4}-\d{2}-\d{2})$/);
      const mReg = hash.match(/^#briefing\/([a-z0-9-]+)$/);

      if (mRegDate) {
        nextRegion = mRegDate[1];
        nextDate = mRegDate[2];
      } else if (mDate) {
        nextRegion = "all";
        nextDate = mDate[1];
      } else if (mReg) {
        nextRegion = mReg[1];
      } else {
        return false;
      }

      const regions = getBriefingRegions();
      if (!regions.some((r) => r.id === nextRegion)) return false;
      const columns = getColumns(nextRegion);
      if (nextDate && !columns.some((c) => c.date === nextDate)) return false;

      activeColumnRegion = nextRegion;
      activeColumnDate = nextDate || (columns[0] ? columns[0].date : "");
      renderColumns();
      if (scrollIntoView) {
        const sec = document.getElementById("briefing-section");
        if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return true;
    }

    function renderBriefingRegions() {
      const regionTabsEl = $("#briefingRegionTabs");
      if (!regionTabsEl) return;
      if (!hasRegionalBriefings()) {
        regionTabsEl.hidden = true;
        regionTabsEl.innerHTML = "";
        return;
      }
      const regions = getBriefingRegions();
      regionTabsEl.hidden = false;
      regionTabsEl.innerHTML = regions
        .map((r) => {
          const count = getColumns(r.id).length;
          const active = activeColumnRegion === r.id;
          return `<button type="button" class="filter briefing-region-btn ${active ? "active" : ""}" data-col-region="${escapeHtml(r.id)}" aria-pressed="${active}" title="${escapeHtml(r.subtitle || r.label)}">${escapeHtml(r.shortLabel || r.label)}<span class="filter-count">${count}</span></button>`;
        })
        .join("");
    }

    function renderColumns() {
      const cardEl = $("#briefingCard");
      const tabsEl = $("#briefingDateTabs");
      const badgeEl = $("#briefingCountBadge");
      const selectWrap = $("#briefingSelectWrap");
      const selectEl = $("#briefingDateSelect");
      if (!cardEl) return;

      const regions = getBriefingRegions();
      if (!regions.some((r) => r.id === activeColumnRegion)) {
        activeColumnRegion = "all";
      }
      renderBriefingRegions();

      const regionMeta = getActiveRegionMeta();
      const isRegional = activeColumnRegion !== "all";
      const columns = getColumns(activeColumnRegion);
      if (!columns.length) {
        if (tabsEl) {
          tabsEl.hidden = true;
          tabsEl.innerHTML = "";
        }
        if (selectWrap) selectWrap.hidden = true;
        if (badgeEl) {
          badgeEl.textContent = isRegional
            ? `${regionMeta.label} · 브리핑 준비 중`
            : "첫 브리핑 검수 대기 중";
        }
        cardEl.innerHTML =
          `<div class="briefing-empty">` +
          `<strong>${escapeHtml(isRegional ? `${regionMeta.label} 1분 브리핑을 준비하고 있습니다` : "오늘의 1분 브리핑을 준비하고 있습니다")}</strong>` +
          `<p>${escapeHtml(isRegional ? `${regionMeta.subtitle || regionMeta.label} 중심 지역 브리핑이 발행되면 이 영역에서 바로 확인하실 수 있습니다.` : "검수 완료된 일자별 브리핑이 발행되면 이 영역에서 30초~1분 분량의 요약과 원문 링크를 날짜별로 바로 확인하실 수 있습니다.")}</p>` +
          `</div>`;
        return;
      }

      if (!columns.some((c) => c.date === activeColumnDate)) {
        activeColumnDate = columns[0].date;
      }
      const activeIdx = columns.findIndex((c) => c.date === activeColumnDate);
      const current = columns[activeIdx >= 0 ? activeIdx : 0];

      if (badgeEl) {
        badgeEl.textContent = isRegional
          ? `${regionMeta.label} · 총 ${columns.length}편 발행 · 최신 ${columns[0].date}`
          : `총 ${columns.length}편 발행 · 최신 ${columns[0].date}`;
      }

      if (selectWrap && selectEl) {
        if (columns.length > 1) {
          selectWrap.hidden = false;
          selectEl.innerHTML = columns
            .map((c) => {
              const shortTitle =
                c.title.length > 26 ? c.title.slice(0, 26) + "…" : c.title;
              return `<option value="${escapeHtml(c.date)}" ${c.date === current.date ? "selected" : ""}>${escapeHtml(c.date)} · ${escapeHtml(shortTitle)}</option>`;
            })
            .join("");
        } else {
          selectWrap.hidden = true;
          selectEl.innerHTML = "";
        }
      }

      if (tabsEl) {
        if (columns.length > 1) {
          tabsEl.hidden = false;
          tabsEl.innerHTML = columns
            .slice(0, 10)
            .map(
              (c, idx) =>
                `<button type="button" class="source-chip ${c.date === current.date ? "active" : ""}" data-col-date="${escapeHtml(c.date)}" aria-pressed="${c.date === current.date}">${idx === 0 ? "최신 · " : ""}${escapeHtml(formatShortIsoDate(c.date))}</button>`,
            )
            .join("");
        } else {
          tabsEl.hidden = true;
          tabsEl.innerHTML = "";
        }
      }

      const tagsHtml = Array.isArray(current.tags) && current.tags.length
        ? `<div class="briefing-tags">${current.tags.map((t) => `<span class="briefing-tag">#${escapeHtml(t)}</span>`).join("")}</div>`
        : "";

      const imgSrc = current.image && safeLocalAssetPath(current.image.src);
      const figureHtml = imgSrc
        ? `<figure class="briefing-figure">` +
          `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(current.image.alt || current.title)}" loading="lazy">` +
          (current.image.credit
            ? `<figcaption>${escapeHtml(current.image.credit)}</figcaption>`
            : "") +
          `</figure>`
        : "";

      const bodyHtml = current.paragraphs
        .map((p) => renderBriefingParagraph(p, current.sources))
        .join("");

      const validSources = Array.isArray(current.sources)
        ? current.sources
            .map((s) => ({
              sourceName: s.sourceName || "",
              title: s.title || "",
              url: safeExternalUrl(s.url),
            }))
            .filter((s) => s.url && s.title)
        : [];

      const sourcesHtml = validSources.length
        ? `<div class="briefing-sources">` +
          `<span class="briefing-sources-label">참고 원문</span>` +
          `<div class="briefing-source-links">` +
          validSources
            .map(
              (s) =>
                `<a class="briefing-source-link" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer"><strong>${escapeHtml(s.sourceName)}</strong><span>${escapeHtml(s.title)} ↗</span></a>`,
            )
            .join("") +
          `</div></div>`
        : "";

      const navHtml =
        columns.length > 1
          ? `<div class="briefing-nav">` +
            `<button type="button" class="subbtn" data-col-step="older" ${activeIdx >= columns.length - 1 ? "disabled" : ""}>← 이전 날짜 브리핑</button>` +
            `<button type="button" class="subbtn" data-col-step="newer" ${activeIdx <= 0 ? "disabled" : ""}>최신 날짜 브리핑 →</button>` +
            `</div>`
          : "";

      const regionPillHtml = isRegional
        ? `<span class="briefing-region-pill">${escapeHtml(regionMeta.label)}</span>`
        : "";
      const regionSubHtml =
        isRegional && regionMeta.subtitle
          ? `<div class="briefing-region-sub">${escapeHtml(regionMeta.subtitle)} 포커스</div>`
          : "";

      cardEl.innerHTML =
        `<div class="briefing-meta">` +
        regionPillHtml +
        `<time class="briefing-date" datetime="${escapeHtml(current.date)}">${escapeHtml(formatKoreanIsoDate(current.date))}</time>` +
        `<span class="briefing-readtime">${escapeHtml(formatReadDuration(current.readSeconds))}</span>` +
        tagsHtml +
        `<button type="button" class="subbtn briefing-copy-btn" data-col-copy="true" aria-label="브리핑 내용과 원문 링크 복사">내용·링크 복사</button>` +
        `</div>` +
        regionSubHtml +
        `<span id="briefingCopyStatus" class="sr-only" role="status" aria-live="polite"></span>` +
        `<h3 class="briefing-title">${escapeHtml(current.title)}</h3>` +
        figureHtml +
        `<div class="briefing-body">${bodyHtml}</div>` +
        sourcesHtml +
        navHtml;
    }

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
    $("#briefingRegionTabs")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-col-region]");
      if (!btn) return;
      activeColumnRegion = btn.dataset.colRegion || "all";
      const nextCols = getColumns(activeColumnRegion);
      if (!nextCols.some((c) => c.date === activeColumnDate)) {
        activeColumnDate = nextCols[0] ? nextCols[0].date : "";
      }
      renderColumns();
    });

    $("#briefingDateTabs")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-col-date]");
      if (!btn) return;
      activeColumnDate = btn.dataset.colDate;
      renderColumns();
    });

    $("#briefingDateSelect")?.addEventListener("change", (e) => {
      activeColumnDate = e.target.value;
      renderColumns();
    });

    $("#briefingCard")?.addEventListener("click", async (e) => {
      const copyBtn = e.target.closest("[data-col-copy]");
      if (copyBtn) {
        const columns = getColumns();
        const current = columns.find((c) => c.date === activeColumnDate) || columns[0];
        if (!current) return;
        const text = formatBriefingCopyText(current);
        const statusEl = $("#briefingCopyStatus");
        try {
          await navigator.clipboard.writeText(text);
          copyBtn.textContent = "복사됨 ✓";
          copyBtn.classList.add("is-copied");
          if (statusEl) statusEl.textContent = "브리핑 내용과 원문 링크를 복사했습니다.";
          setTimeout(() => {
            if (document.contains(copyBtn)) {
              copyBtn.textContent = "내용·링크 복사";
              copyBtn.classList.remove("is-copied");
            }
          }, 2200);
        } catch {
          copyBtn.textContent = "복사 권한 없음";
          if (statusEl) statusEl.textContent = "클립보드 복사 권한이 없습니다. 본문을 직접 선택해 복사해 주세요.";
        }
        return;
      }
      const btn = e.target.closest("[data-col-step]");
      if (!btn || btn.disabled) return;
      const columns = getColumns();
      const idx = columns.findIndex((c) => c.date === activeColumnDate);
      if (idx < 0) return;
      if (btn.dataset.colStep === "older" && idx + 1 < columns.length) {
        activeColumnDate = columns[idx + 1].date;
        renderColumns();
      } else if (btn.dataset.colStep === "newer" && idx - 1 >= 0) {
        activeColumnDate = columns[idx - 1].date;
        renderColumns();
      }
    });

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
        } else if (dest === "briefing") {
          jumpToSection("briefing-section");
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

    window.addEventListener("hashchange", () => {
      applyBriefingHash(true);
    });

    if (!applyBriefingHash(false)) {
      renderColumns();
    }
    renderNewsFilters();
    renderNewsList();
    renderConsulates();
    renderCommunityChannels();
    renderCommunityBoard();

    window.KIN_PORTAL = {
      refreshColumns() {
        if (!hasRegionalBriefings()) activeColumnRegion = "all";
        activeColumnDate = "";
        renderColumns();
      },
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
