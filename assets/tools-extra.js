/* Local-only tools. No uploads, telemetry, persistence, or remote dependencies. */
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) =>
    String(s).replace(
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
  const field = (id, label, type = "text", value = "") =>
    `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="${type}" value="${value}" autocomplete="off"></div>`;
  const select = (id, label, options) =>
    `<div class="field"><label for="${id}">${label}</label><select id="${id}">${options.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></div>`;
  const btn = (id, label) =>
    `<button class="subbtn" type="button" id="${id}">${label}</button>`;
  const status =
    '<p id="extraStatus" class="statusline" role="status" aria-live="polite"></p>';
  const note = (text) => `<div class="work-note">${text}</div>`;
  function say(text, error = false) {
    if ($("#extraStatus")) {
      $("#extraStatus").textContent = text;
      $("#extraStatus").dataset.error = error;
    }
  }
  function download(data, name, type = "text/plain;charset=utf-8") {
    const blob = data instanceof Blob ? data : new Blob([data], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      say("복사했습니다.");
    } catch {
      say("복사 권한이 없습니다. 본문을 선택해 직접 복사해 주세요.", true);
    }
  }
  let libraryPromise;
  function pdfLib() {
    if (window.PDFLib) return Promise.resolve(window.PDFLib);
    if (!libraryPromise)
      libraryPromise = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "assets/pdf-lib.min.js";
        s.onload = () => resolve(window.PDFLib);
        s.onerror = () => {
          libraryPromise = null;
          s.remove();
          reject(
            Error(
              "PDF 라이브러리를 불러오지 못했습니다. 페이지를 다시 열어 주세요.",
            ),
          );
        };
        document.head.append(s);
      });
    return libraryPromise;
  }
  function content(id) {
    switch (id) {
      case "document-checklist":
        return (
          select("scenario", "방문 목적", [
            ["passport", "여권 신청"],
            ["minor", "미성년자 여권"],
            ["custom", "직접 작성"],
          ]) +
          '<ul id="checkItems" class="extra-list"></ul>' +
          field("newItem", "추가할 서류") +
          `<div class="actions-row">${btn("addItem", "항목 추가")}</div><div class="field"><label for="checkMemo">메모</label><textarea id="checkMemo" class="text-area"></textarea></div><div class="actions-row">${btn("checkSave", "TXT 저장")}${btn("checkPrint", "인쇄")}</div>` +
          status +
          note(
            "참고용 목록입니다. 최신 공관 요구사항을 자동 확인하지 않습니다. 방문 전 해당 공관의 공식 안내를 확인하세요.",
          )
        );
      case "pdf-merge":
        return (
          field("pdfFiles", "PDF 파일 선택 (여러 개)", "file") +
          '<ul id="pdfItems" class="extra-list"></ul>' +
          btn("mergeSave", "PDF 병합 다운로드") +
          status +
          note(
            "파일 순서대로 모든 페이지를 병합합니다. 암호화된 PDF는 지원하지 않습니다. 파일은 브라우저에서만 처리하며 서버에 전송하지 않습니다.",
          )
        );
      case "image-pdf":
        return (
          field("imageFiles", "사진 선택 (여러 개)", "file") +
          '<ul id="imageItems" class="extra-list"></ul><div class="formgrid">' +
          select("paperSize", "용지", [
            ["a4", "A4"],
            ["letter", "Letter"],
          ]) +
          select("orientation", "방향", [
            ["portrait", "세로"],
            ["landscape", "가로"],
          ]) +
          field("margin", "여백 (mm)", "number", "10") +
          "</div>" +
          btn("imagePdfSave", "PDF 다운로드") +
          status
        );
      case "bg-remove":
        return (
          field("bgFile", "사진 선택", "file") +
          '<div class="formgrid">' +
          select("brushMode", "편집 모드", [
            ["remove", "클릭 영역 제거"],
            ["erase", "지우기 브러시"],
            ["restore", "복원 브러시"],
          ]) +
          field("tolerance", "색상 허용 오차 (0~255)", "number", "35") +
          field("brushSize", "브러시 크기 (px)", "number", "30") +
          '</div><div class="actions-row">' +
          btn("bgAuto", "가장자리 배경 제거") +
          btn("bgUndo", "실행 취소") +
          btn("bgSave", "투명 PNG 저장") +
          '</div><div class="brush-stage"><canvas id="bgCanvas" width="1" height="1" aria-label="배경 제거 편집 화면"></canvas></div>' +
          status +
          note(
            "단색 배경의 색상과 연결 영역을 이용합니다. AI 인물 분리 기능이 아닙니다. 복잡한 배경은 브러시로 보정하세요.",
          )
        );
      case "tax-helper":
        return (
          '<div class="formgrid">' +
          field("price", "상품 가격 ($)", "number", "100") +
          field("quantity", "수량", "number", "1") +
          field("tax", "판매세 (%)", "number", "8.5") +
          field("tip", "팁 (%)", "number", "15") +
          select("tipBasis", "팁 계산 기준", [
            ["before", "세전"],
            ["after", "세후"],
          ]) +
          '</div><div class="resulttile"><small>최종 결제액</small><strong id="taxTotal"></strong></div>' +
          status +
          note("입력한 세율로 결제액을 추정합니다. 세금 신고 도구가 아닙니다.")
        );
      case "address-helper":
        return (
          '<div class="formgrid">' +
          field("recipient", "수령인") +
          field("street", "거리 주소") +
          field("unit", "호수 (Apt / Unit)") +
          field("city", "도시") +
          field("state", "주 (2자리 약자)") +
          field("zip", "ZIP 코드") +
          '</div><label class="checkline"><input id="uppercase" type="checkbox" checked> 대문자로 정리</label><pre id="addressOutput" class="extra-preview"></pre><div class="actions-row">' +
          btn("addressCopy", "복사") +
          btn("addressSave", "TXT 저장") +
          "</div>" +
          status +
          note(
            "주소 표기를 정리하는 도구이며 실제 배송 가능한 주소인지 공식 검증하지 않습니다.",
          )
        );
      case "keyboard":
        return (
          select("keyboardDirection", "변환 방향", [
            ["ko", "영문 자판 → 한글"],
            ["en", "한글 → 영문 자판"],
          ]) +
          '<div class="field"><label for="keyboardInput">입력</label><textarea id="keyboardInput" class="text-area"></textarea></div><pre id="keyboardOutput" class="extra-preview"></pre>' +
          btn("keyboardCopy", "복사") +
          status +
          note("표준 두벌식 자판 기준입니다. 공백과 특수 문자는 유지됩니다.")
        );
      case "letter-template":
        return (
          '<div class="formgrid">' +
          select("letterType", "문구 선택", [
            ["appointment", "일정 문의"],
            ["absence", "결석 안내"],
            ["repair", "수리 요청"],
          ]) +
          field("letterName", "보내는 사람 이름") +
          field("letterDate", "일정") +
          '</div><div class="field"><label for="letterDetail">상세 내용</label><textarea id="letterDetail" class="text-area"></textarea></div><div class="field"><label for="letterBody">이메일 본문 (직접 수정 가능)</label><textarea id="letterBody" class="text-area"></textarea></div><div class="actions-row">' +
          btn("letterCopy", "복사") +
          btn("letterSave", "TXT 저장") +
          '<a id="letterMail" class="subbtn" href="mailto:">메일 앱 열기</a></div>' +
          status +
          note(
            "입력 내용을 바꾸면 문구를 다시 만듭니다. 메일 앱에서 수신인과 내용을 확인한 뒤 직접 보내세요. 자동 발송되지 않습니다.",
          )
        );
      case "customs-ingredients":
        return (
          '<div class="pub-meta-bar"><span id="ingDataMeta" class="portal-badge">식약처 반입차단 성분 스냅샷</span><span id="ingCountLabel" class="pub-count"></span></div>' +
          '<h2 class="work-title">성분명 빠른 검색</h2>' +
          '<div class="field"><label for="ingSearch">영문 성분명(Supplement Facts) 또는 한글명 검색</label><input id="ingSearch" type="search" placeholder="예: Melatonin, CBD, Ashwagandha, St. John\'s Wort, 센노사이드" autocomplete="off"></div>' +
          '<div id="ingQuickChips" class="pub-chips" role="group" aria-label="자주 찾는 성분 빠른 검색"></div>' +
          '<div id="ingCatFilters" class="pub-chips" role="group" aria-label="성분 분류 필터"></div>' +
          '<div id="ingResults" class="pub-card-list" aria-live="polite"></div>' +
          '<hr class="pub-divider">' +
          '<h2 class="work-title">미국 영양제 성분표 일괄 검사</h2>' +
          '<div class="field"><label for="ingBulkInput">제품 성분표(Supplement Facts / Other Ingredients)를 통째로 붙여넣으세요</label><textarea id="ingBulkInput" class="text-area" placeholder="예: Melatonin 5mg, Vitamin B6, Ashwagandha Root Extract (Withania somnifera), Cellulose..."></textarea></div>' +
          `<div class="actions-row"><button class="mainbtn" type="button" id="ingBulkBtn">성분표 일괄 검사</button>${btn("ingBulkSample", "예시 성분표 넣기")}${btn("ingBulkClear", "지우기")}</div>` +
          '<div id="ingBulkResult" aria-live="polite"></div>' +
          status +
          '<div id="ingSourceNote" class="work-note"></div>'
        );
      case "kr-us-holidays":
        return (
          '<div class="pub-meta-bar"><span id="holDataMeta" class="portal-badge">한국천문연구원 · 미국 OPM 기준</span></div>' +
          '<h2 class="work-title">오늘의 한국 · 미국 · 재외공관 현황</h2>' +
          '<div id="holTodayStatus" class="pub-status-grid"></div>' +
          '<hr class="pub-divider">' +
          '<div class="pub-head-row"><h2 class="work-title" style="margin:0">연도별 한·미 공휴일 및 재외공관 휴무일</h2>' +
          '<div class="field pub-year-select"><label for="holYear" class="sr-only">연도 선택</label><select id="holYear"></select></div></div>' +
          '<div id="holFilterChips" class="pub-chips" role="group" aria-label="공휴일 분류 필터"></div>' +
          '<div id="holList" class="pub-hol-list" aria-live="polite"></div>' +
          '<hr class="pub-divider">' +
          '<h2 class="work-title">음력 ↔ 양력 변환 (부모님 음력 생일 찾기)</h2>' +
          '<div id="lunarModeTabs" class="pub-chips" role="group" aria-label="변환 방향 선택">' +
          '<button type="button" class="source-chip active" data-lunar-mode="l2s" aria-pressed="true">음력 → 양력 · 올해 생일</button>' +
          '<button type="button" class="source-chip" data-lunar-mode="s2l" aria-pressed="false">양력 → 음력</button>' +
          "</div>" +
          '<div id="lunarToSolarPane">' +
          '<div class="pub-lunar-inputs">' +
          '<div class="field"><label for="lunarYear">음력 연도 (1930~2050)</label><input id="lunarYear" type="number" min="1930" max="2050" value="1965"></div>' +
          '<div class="field"><label for="lunarMonth">음력 월</label><select id="lunarMonth"></select></div>' +
          '<div class="field"><label for="lunarDay">음력 일</label><select id="lunarDay"></select></div>' +
          "</div>" +
          '<label class="checkline" style="margin-top:12px"><input id="lunarLeap" type="checkbox"> 윤달 (해당 연·월에 윤달이 있는 경우)</label>' +
          '<div id="lunarToSolarResult" class="resultbox pub-result-3" aria-live="polite"></div>' +
          "</div>" +
          '<div id="solarToLunarPane" hidden>' +
          '<div class="formgrid"><div class="field"><label for="solarInput">양력 날짜 (1930-01-30 ~ 2050-12-31)</label><input id="solarInput" type="date" min="1930-01-30" max="2050-12-31"></div></div>' +
          '<div id="solarToLunarResult" class="resultbox" aria-live="polite"></div>' +
          "</div>" +
          status +
          '<div id="holSourceNote" class="work-note"></div>'
        );
    }
    return "";
  }
  function initChecklist() {
    const scenarios = {
      passport: [
        "여권발급신청서",
        "여권용 사진",
        "신분증",
        "기존 여권 (해당 시)",
      ],
      minor: [
        "여권발급신청서",
        "여권용 사진",
        "법정대리인 동의서",
        "법정대리인 신분증",
      ],
      custom: [],
    };
    let items = [];
    function render() {
      $("#checkItems").innerHTML = items
        .map(
          (x, i) =>
            `<li><label class="checkline item-name"><input type="checkbox" data-check="${i}" ${x.done ? "checked" : ""}>${esc(x.text)}</label><button data-delete="${i}" aria-label="${esc(x.text)} 삭제">삭제</button></li>`,
        )
        .join("");
    }
    function reset() {
      items = scenarios[$("#scenario").value].map((text) => ({
        text,
        done: false,
      }));
      render();
    }
    $("#scenario").onchange = reset;
    $("#checkItems").onchange = (e) => {
      if (e.target.dataset.check !== undefined)
        items[+e.target.dataset.check].done = e.target.checked;
    };
    $("#checkItems").onclick = (e) => {
      if (e.target.dataset.delete !== undefined) {
        items.splice(+e.target.dataset.delete, 1);
        render();
      }
    };
    $("#addItem").onclick = () => {
      const text = $("#newItem").value.trim();
      if (text) {
        items.push({ text, done: false });
        $("#newItem").value = "";
        render();
      }
    };
    $("#checkSave").onclick = () =>
      download(
        items.map((x) => `[${x.done ? "✓" : " "}] ${x.text}`).join("\n") +
          "\n\n메모: " +
          $("#checkMemo").value,
        "checklist.txt",
      );
    $("#checkPrint").onclick = () => window.print();
    reset();
  }
  function fileList(list, selector, render) {
    $(selector).innerHTML = list
      .map(
        (x, i) =>
          `<li><span class="item-name">${esc(x.name)}</span><button data-up="${i}" ${i === 0 ? "disabled" : ""} aria-label="${esc(x.name)} 위로">↑</button><button data-down="${i}" ${i === list.length - 1 ? "disabled" : ""} aria-label="${esc(x.name)} 아래로">↓</button><button data-remove="${i}" aria-label="${esc(x.name)} 삭제">삭제</button></li>`,
      )
      .join("");
    $(selector).onclick = (e) => {
      const d = e.target.dataset;
      if (d.up !== undefined) {
        const i = +d.up;
        [list[i - 1], list[i]] = [list[i], list[i - 1]];
      } else if (d.down !== undefined) {
        const i = +d.down;
        [list[i + 1], list[i]] = [list[i], list[i + 1]];
      } else if (d.remove !== undefined) list.splice(+d.remove, 1);
      else return;
      render();
    };
  }
  function initPdf(images) {
    const list = [];
    const input = $(images ? "#imageFiles" : "#pdfFiles"),
      button = $(images ? "#imagePdfSave" : "#mergeSave");
    input.multiple = true;
    input.accept = images ? "image/jpeg,image/png" : "application/pdf,.pdf";
    let busy = false;
    const render = () =>
      fileList(list, images ? "#imageItems" : "#pdfItems", render);
    input.onchange = () => {
      list.push(...input.files);
      input.value = "";
      render();
    };
    button.onclick = async () => {
      if (busy) return;
      if (!list.length) {
        say("파일을 먼저 선택해 주세요.", true);
        return;
      }
      busy = true;
      button.disabled = true;
      input.disabled = true;
      say("PDF를 만드는 중입니다…");
      try {
        const { PDFDocument } = await pdfLib();
        const out = await PDFDocument.create();
        const files = [...list];
        for (const f of files) {
          if (f.size > 50 * 1024 * 1024)
            throw Error("파일 하나당 최대 50MB까지 지원합니다.");
          const data = await f.arrayBuffer();
          if (!images) {
            const doc = await PDFDocument.load(data);
            const pages = await out.copyPages(doc, doc.getPageIndices());
            pages.forEach((p) => out.addPage(p));
          } else {
            let size =
              $("#paperSize").value === "a4" ? [595.276, 841.89] : [612, 792];
            if ($("#orientation").value === "landscape") size.reverse();
            const mm = Number($("#margin").value);
            if (
              $("#margin").value === "" ||
              !Number.isFinite(mm) ||
              mm < 0 ||
              mm > 50
            )
              throw Error("여백은 0~50mm로 입력해 주세요.");
            const margin = (mm * 72) / 25.4;
            const bytes = new Uint8Array(data);
            let img;
            if (bytes[0] === 137 && bytes[1] === 80)
              img = await out.embedPng(data);
            else if (bytes[0] === 255 && bytes[1] === 216)
              img = await out.embedJpg(data);
            else throw Error("JPG 또는 PNG 사진을 선택해 주세요.");
            const scale = Math.min(
              (size[0] - 2 * margin) / img.width,
              (size[1] - 2 * margin) / img.height,
            );
            const page = out.addPage(size);
            page.drawImage(img, {
              x: (size[0] - img.width * scale) / 2,
              y: (size[1] - img.height * scale) / 2,
              width: img.width * scale,
              height: img.height * scale,
            });
          }
        }
        if (!out.getPageCount()) throw Error("PDF에 페이지가 없습니다.");
        download(
          await out.save(),
          images ? "photos.pdf" : "merged.pdf",
          "application/pdf",
        );
        say(`${out.getPageCount()}페이지 PDF를 저장했습니다.`);
      } catch {
        say(
          images
            ? "사진을 처리하지 못했습니다. JPG/PNG 형식, 50MB 이하 파일, 0~50mm 여백을 확인하세요."
            : "PDF를 열지 못했습니다. 손상되거나 암호화된 PDF는 지원하지 않습니다. 파일 크기(50MB 이하)를 확인하세요.",
          true,
        );
      } finally {
        busy = false;
        button.disabled = false;
        input.disabled = false;
      }
    };
  }
  function initBackground() {
    const canvas = $("#bgCanvas"),
      ctx = canvas.getContext("2d", { willReadFrequently: true });
    let original = null,
      history = [],
      drawing = false;
    const snapshot = () => {
      history.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
      if (history.length > 8) history.shift();
    };
    $("#bgFile").accept = "image/*";
    $("#bgFile").onchange = () => {
      const file = $("#bgFile").files[0];
      if (!file) return;
      const url = URL.createObjectURL(file),
        img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        original = ctx.getImageData(0, 0, canvas.width, canvas.height);
        history = [];
        URL.revokeObjectURL(url);
        say(`편집 크기: ${canvas.width} × ${canvas.height}px (최대 2,000px)`);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        say("이미지를 열지 못했습니다.", true);
      };
      img.src = url;
    };
    function flood(seeds) {
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height),
        p = data.data,
        w = canvas.width,
        h = canvas.height,
        t = Math.max(0, Math.min(255, Number($("#tolerance").value) || 0));
      const seen = new Uint8Array(w * h);
      for (const start of seeds) {
        if (seen[start]) continue;
        const color = p.slice(start * 4, start * 4 + 3),
          stack = [start];
        while (stack.length) {
          const i = stack.pop();
          if (seen[i]) continue;
          const k = i * 4;
          if (Math.max(...color.map((v, j) => Math.abs(v - p[k + j]))) > t)
            continue;
          seen[i] = 1;
          p[k + 3] = 0;
          const x = i % w,
            y = Math.floor(i / w);
          if (x) stack.push(i - 1);
          if (x < w - 1) stack.push(i + 1);
          if (y) stack.push(i - w);
          if (y < h - 1) stack.push(i + w);
        }
      }
      ctx.putImageData(data, 0, 0);
    }
    function point(e) {
      const r = canvas.getBoundingClientRect();
      return [
        Math.max(
          0,
          Math.min(
            canvas.width - 1,
            Math.floor(((e.clientX - r.left) * canvas.width) / r.width),
          ),
        ),
        Math.max(
          0,
          Math.min(
            canvas.height - 1,
            Math.floor(((e.clientY - r.top) * canvas.height) / r.height),
          ),
        ),
      ];
    }
    function brush(e) {
      const [x, y] = point(e),
        size = Math.max(1, Math.min(200, Number($("#brushSize").value) || 30)),
        r = size / 2;
      const d = ctx.getImageData(0, 0, canvas.width, canvas.height);
      for (
        let yy = Math.max(0, Math.floor(y - r));
        yy < Math.min(canvas.height, y + r);
        yy++
      )
        for (
          let xx = Math.max(0, Math.floor(x - r));
          xx < Math.min(canvas.width, x + r);
          xx++
        ) {
          if ((xx - x) ** 2 + (yy - y) ** 2 > r * r) continue;
          const i = (yy * canvas.width + xx) * 4;
          if ($("#brushMode").value === "restore")
            d.data.set(original.data.subarray(i, i + 4), i);
          else d.data[i + 3] = 0;
        }
      ctx.putImageData(d, 0, 0);
    }
    canvas.onpointerdown = (e) => {
      if (!original) return;
      snapshot();
      canvas.setPointerCapture(e.pointerId);
      if ($("#brushMode").value === "remove") {
        const [x, y] = point(e);
        flood([y * canvas.width + x]);
      } else {
        drawing = true;
        brush(e);
      }
    };
    canvas.onpointermove = (e) => {
      if (drawing) brush(e);
    };
    canvas.onpointerup = canvas.onpointercancel = () => (drawing = false);
    $("#bgAuto").onclick = () => {
      if (!original) return;
      snapshot();
      const seeds = [];
      for (let x = 0; x < canvas.width; x++)
        seeds.push(x, (canvas.height - 1) * canvas.width + x);
      for (let y = 0; y < canvas.height; y++)
        seeds.push(y * canvas.width, y * canvas.width + canvas.width - 1);
      flood(seeds);
      say("가장자리 배경을 제거했습니다.");
    };
    $("#bgUndo").onclick = () => {
      if (history.length) ctx.putImageData(history.pop(), 0, 0);
    };
    $("#bgSave").onclick = () => {
      if (original)
        canvas.toBlob(
          (b) => download(b, "background-removed.png"),
          "image/png",
        );
      else say("사진을 먼저 선택해 주세요.", true);
    };
  }
  function initTax() {
    const update = () => {
      const ids = ["price", "quantity", "tax", "tip"];
      const nums = ids.map((id) => Number($("#" + id).value));
      if (
        ids.some((id) => $("#" + id).value === "") ||
        nums.some((n) => !Number.isFinite(n) || n < 0) ||
        !Number.isInteger(nums[1]) ||
        nums[1] < 1
      ) {
        $("#taxTotal").textContent = "—";
        say(
          "가격·세율·팁은 0 이상, 수량은 1 이상의 정수로 입력해 주세요.",
          true,
        );
        return;
      }
      const [p, q, tax, tip] = nums,
        subtotal = p * q,
        withTax = subtotal * (1 + tax / 100),
        total =
          withTax +
          (($("#tipBasis").value === "after" ? withTax : subtotal) * tip) / 100;
      if (!Number.isFinite(total)) {
        say("계산 가능한 범위를 넘었습니다.", true);
        $("#taxTotal").textContent = "—";
        return;
      }
      $("#taxTotal").textContent = total.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
      });
      say("");
    };
    ["price", "quantity", "tax", "tip", "tipBasis"].forEach((id) =>
      $("#" + id).addEventListener("input", update),
    );
    update();
  }
  function initAddress() {
    const update = () => {
      const get = (id) => $("#" + id).value.trim();
      let text = [
        get("recipient"),
        [get("street"), get("unit")].filter(Boolean).join(" "),
        [get("city"), [get("state"), get("zip")].filter(Boolean).join(" ")]
          .filter(Boolean)
          .join(", "),
      ]
        .filter(Boolean)
        .join("\n");
      if ($("#uppercase").checked) text = text.toUpperCase();
      $("#addressOutput").textContent = text;
      const zip = get("zip"),
        state = get("state");
      say(
        zip && !/^\d{5}(-\d{4})?$/.test(zip)
          ? "ZIP은 숫자 5자리 또는 12345-6789 형식이어야 합니다."
          : state && !/^[a-z]{2}$/i.test(state)
            ? "주는 영문 2자리 약자로 입력해 주세요."
            : "",
        true,
      );
    };
    [
      "recipient",
      "street",
      "unit",
      "city",
      "state",
      "zip",
      "uppercase",
    ].forEach((id) => ($("#" + id).oninput = update));
    $("#addressCopy").onclick = () => copy($("#addressOutput").textContent);
    $("#addressSave").onclick = () =>
      download($("#addressOutput").textContent, "address.txt");
  }
  function initKeyboard() {
    const keys = "rRseEfaqQtTdwWczxvgkoiOjpuPhynbml",
      jamo =
        "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎㅏㅐㅑㅒㅓㅔㅕㅖㅗㅛㅜㅠㅡㅣ";
    const update = () => {
      const text = $("#keyboardInput").value;
      if ($("#keyboardDirection").value === "ko")
        $("#keyboardOutput").textContent = Hangul.assemble(
          [...text].map((c) => {
            const i = keys.indexOf(c);
            return i < 0 ? c : jamo[i];
          }),
        );
      else
        $("#keyboardOutput").textContent = Hangul.disassemble(text)
          .map((c) => {
            const i = jamo.indexOf(c);
            return i < 0 ? c : keys[i];
          })
          .join("");
    };
    $("#keyboardInput").oninput = update;
    $("#keyboardDirection").onchange = update;
    $("#keyboardCopy").onclick = () => copy($("#keyboardOutput").textContent);
  }
  function initLetter() {
    const mail = () => {
      $("#letterMail").href =
        "mailto:?subject=" +
        encodeURIComponent(
          {
            appointment: "Appointment inquiry",
            absence: "Absence notice",
            repair: "Repair request",
          }[$("#letterType").value],
        ) +
        "&body=" +
        encodeURIComponent($("#letterBody").value);
    };
    const update = () => {
      const name = $("#letterName").value,
        date = $("#letterDate").value,
        detail = $("#letterDetail").value;
      const lines = {
        appointment: `I would like to ask about an appointment for ${date}.`,
        absence: `I am writing to let you know about an absence on ${date}.`,
        repair: `I would like to request a repair. My preferred date is ${date}.`,
      };
      $("#letterBody").value =
        `Hello,\n\n${lines[$("#letterType").value]}\n${detail}\n\nThank you,\n${name}`;
      mail();
    };
    ["letterType", "letterName", "letterDate", "letterDetail"].forEach(
      (id) => ($("#" + id).oninput = update),
    );
    $("#letterBody").oninput = mail;
    $("#letterCopy").onclick = () => copy($("#letterBody").value);
    $("#letterSave").onclick = () =>
      download($("#letterBody").value, "email.txt");
    update();
  }
  function escapeRegex(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  function initCustomsIngredients() {
    const data = window.KIN_PUBLIC_DATA;
    if (!data || !Array.isArray(data.blockedIngredients)) {
      say("공공데이터 스냅샷을 불러오지 못했습니다.", true);
      return;
    }
    const items = data.blockedIngredients;
    const sources = (data.meta && data.meta.sources) || {};
    const updatedAt = (data.meta && data.meta.updatedAt) || "";
    const metaEl = $("#ingDataMeta");
    if (metaEl && updatedAt) {
      metaEl.textContent = `식약처 공개 목록 스냅샷 · ${updatedAt} 기준 (${items.length}종)`;
    }
    const noteEl = $("#ingSourceNote");
    if (noteEl) {
      const linkHtml = sources.mfdsAllbaro
        ? ` <a href="${esc(sources.mfdsAllbaro)}" target="_blank" rel="noopener noreferrer">식품안전나라 해외직구식품 올바로에서 공식 확인 →</a>`
        : "";
      noteEl.innerHTML =
        `식품의약품안전처 '해외직구식품 국내 반입차단 대상 원료·성분' 공개 정보를 바탕으로 제작한 <strong>참고용 검색 도구</strong>입니다. ` +
        `통관 가능 여부를 법적으로 보증하지 않으며, 미수록 성분 및 신규 지정 항목은 반드시 공식 누리집에서 최종 확인해 주세요.` +
        linkHtml;
    }

    const categories = [
      ["all", "전체"],
      ["medicine", "의약성분"],
      ["narcotic", "마약·향정신성"],
      ["adulterant", "부정물질"],
      ["nonfood", "식품사용불가"],
    ];
    const quickTerms = [
      "Melatonin",
      "CBD",
      "Ashwagandha",
      "St. John's Wort",
      "DHEA",
      "5-HTP",
      "L-Citrulline",
      "Sennosides",
    ];
    let activeCat = "all";

    const quickBox = $("#ingQuickChips");
    quickBox.innerHTML =
      '<span class="pub-chip-label">자주 찾는 성분:</span>' +
      quickTerms
        .map(
          (term) =>
            `<button type="button" class="source-chip" data-quick-term="${esc(term)}">${esc(term)}</button>`,
        )
        .join("");
    quickBox.addEventListener("click", (e) => {
      const b = e.target.closest("[data-quick-term]");
      if (!b) return;
      $("#ingSearch").value = b.dataset.quickTerm;
      activeCat = "all";
      renderCatFilters();
      renderList();
    });

    function renderCatFilters() {
      $("#ingCatFilters").innerHTML = categories
        .map(([id, label]) => {
          const count =
            id === "all"
              ? items.length
              : items.filter((it) => it.category === id).length;
          return `<button type="button" class="source-chip ${activeCat === id ? "active" : ""}" data-ing-cat="${id}" aria-pressed="${activeCat === id}">${label} <span>${count}</span></button>`;
        })
        .join("");
    }
    $("#ingCatFilters").addEventListener("click", (e) => {
      const b = e.target.closest("[data-ing-cat]");
      if (!b) return;
      activeCat = b.dataset.ingCat;
      renderCatFilters();
      renderList();
    });

    function cardHtml(it, matchedTerms = []) {
      const matchBadge = matchedTerms.length
        ? `<div class="pub-match-line">감지된 표기: <strong>${matchedTerms.map(esc).join(", ")}</strong></div>`
        : "";
      const aliasesHtml =
        it.aliases && it.aliases.length
          ? `<div class="pub-aliases">이명·라벨 표기: ${it.aliases.map(esc).join(" · ")}</div>`
          : "";
      return (
        `<article class="pub-ing-card">` +
        `<div class="pub-ing-head"><div><strong class="pub-ing-ko">${esc(it.nameKo)}</strong> <span class="pub-ing-en">${esc(it.nameEn)}</span></div>` +
        `<span class="pub-cat-badge cat-${esc(it.category)}">${esc(it.categoryLabel)}</span></div>` +
        matchBadge +
        aliasesHtml +
        `<p class="pub-ing-common"><strong>주요 포함 제품:</strong> ${esc(it.commonIn)}</p>` +
        `<p class="pub-ing-reason">${esc(it.reason)}</p>` +
        `</article>`
      );
    }

    function renderList() {
      const q = ($("#ingSearch").value || "").trim().toLowerCase();
      const filtered = items.filter((it) => {
        if (activeCat !== "all" && it.category !== activeCat) return false;
        if (!q) return true;
        const hay = [
          it.nameKo,
          it.nameEn,
          ...(it.aliases || []),
          it.commonIn,
          it.reason,
          it.categoryLabel,
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      });
      $("#ingCountLabel").textContent = `${filtered.length}개 성분 표시`;
      if (!filtered.length) {
        $("#ingResults").innerHTML =
          '<div class="pub-empty"><strong>현재 스냅샷에서 일치하는 차단 성분이 없습니다.</strong><p>영문 철자를 다시 확인하거나, 전체 300여 종 공식 목록은 아래 식품안전나라 링크에서 확인해 주세요.</p></div>';
        return;
      }
      $("#ingResults").innerHTML = filtered.map((it) => cardHtml(it)).join("");
    }

    function matchIngredientInBulk(rawText, it) {
      const lower = rawText.toLowerCase();
      const terms = [it.nameKo, it.nameEn, ...(it.aliases || [])].filter(
        Boolean,
      );
      const hits = [];
      for (const term of terms) {
        const t = term.trim();
        if (!t || t.length < 2) continue;
        const isAscii = /^[\x20-\x7e]+$/.test(t);
        let matched = false;
        if (isAscii) {
          // Match short ambiguous acronyms like PEA case-sensitively so "Pea Protein" does not trigger false alarms.
          const caseSensitive = t === "PEA";
          const re = new RegExp(
            `(?<![A-Za-z0-9])${escapeRegex(t)}(?![A-Za-z0-9])`,
            caseSensitive ? "" : "i",
          );
          matched = re.test(rawText);
        } else {
          matched = lower.includes(t.toLowerCase());
        }
        if (matched && !hits.includes(t)) hits.push(t);
      }
      return hits;
    }

    function runBulkScan() {
      const raw = ($("#ingBulkInput").value || "").trim();
      const box = $("#ingBulkResult");
      if (!raw) {
        box.innerHTML = "";
        say("검사할 성분표 텍스트를 먼저 붙여넣어 주세요.", true);
        return;
      }
      say("");
      const found = [];
      for (const it of items) {
        const hits = matchIngredientInBulk(raw, it);
        if (hits.length) found.push({ item: it, hits });
      }
      if (!found.length) {
        box.innerHTML =
          `<div class="pub-scan-banner safe"><strong>주의·차단 성분 미감지 (스냅샷 ${items.length}종 기준)</strong>` +
          `<p>붙여넣은 텍스트에서 주요 반입차단 성분 ${items.length}종과 일치하는 항목이 발견되지 않았습니다. 단, 전체 식약처 지정 목록 및 개별 위해 제품은 식품안전나라에서 최종 확인해 주세요.</p></div>`;
        return;
      }
      box.innerHTML =
        `<div class="pub-scan-banner warn"><strong>반입 주의·차단 성분 ${found.length}종이 감지되었습니다</strong>` +
        `<p>한국으로 택배 발송 또는 입국 휴대 전 아래 성분의 통관 제한 여부를 꼭 확인하세요.</p></div>` +
        `<div class="pub-card-list" style="margin-top:12px">${found.map((f) => cardHtml(f.item, f.hits)).join("")}</div>`;
    }

    $("#ingSearch").addEventListener("input", renderList);
    $("#ingBulkBtn").addEventListener("click", runBulkScan);
    $("#ingBulkSample").addEventListener("click", () => {
      $("#ingBulkInput").value =
        "Supplement Facts: Vitamin B6 10mg, Magnesium 100mg, Melatonin 5mg, Ashwagandha Root Extract (Withania somnifera) 300mg, L-Theanine 100mg, Pea Protein Isolate 5g.";
      runBulkScan();
    });
    $("#ingBulkClear").addEventListener("click", () => {
      $("#ingBulkInput").value = "";
      $("#ingBulkResult").innerHTML = "";
      say("");
    });

    renderCatFilters();
    renderList();
  }

  function initKrUsHolidays() {
    const data = window.KIN_PUBLIC_DATA;
    if (!data || !data.holidays || !data.lunarTable) {
      say("공휴일·음양력 데이터를 불러오지 못했습니다.", true);
      return;
    }
    const { holidays, lunarTable, meta } = data;
    const sources = (meta && meta.sources) || {};
    const DAY_MS = 86400000;
    const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
    const STEMS = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];
    const BRANCHES = [
      "자",
      "축",
      "인",
      "묘",
      "진",
      "사",
      "오",
      "미",
      "신",
      "유",
      "술",
      "해",
    ];
    const ANIMALS = [
      "쥐",
      "소",
      "호랑이",
      "토끼",
      "용",
      "뱀",
      "말",
      "양",
      "원숭이",
      "닭",
      "개",
      "돼지",
    ];

    const pad2 = (n) => String(n).padStart(2, "0");
    const toIso = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`;
    const parseIsoUtc = (iso) => {
      const [y, m, d] = iso.split("-").map(Number);
      return Date.UTC(y, m - 1, d);
    };
    const isoWeekday = (iso) => WEEKDAYS[new Date(parseIsoUtc(iso)).getUTCDay()];
    const isoInZone = (now, timeZone) => {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(now);
      const map = {};
      for (const p of parts) map[p.type] = p.value;
      return `${map.year}-${map.month}-${map.day}`;
    };
    const formatKoDate = (iso) => {
      const [y, m, d] = iso.split("-").map(Number);
      return `${y}년 ${m}월 ${d}일 (${isoWeekday(iso)})`;
    };
    const dayDiff = (fromIso, toDateIso) =>
      Math.round((parseIsoUtc(toDateIso) - parseIsoUtc(fromIso)) / DAY_MS);

    if ($("#holDataMeta") && meta && meta.updatedAt) {
      $("#holDataMeta").textContent =
        `한국천문연구원 · 미국 OPM 기준 (${holidays.years[0]}~${holidays.years[holidays.years.length - 1]}년) · ${meta.updatedAt} 갱신`;
    }
    if ($("#holSourceNote")) {
      const links = [];
      if (sources.kasiCalendar)
        links.push(
          `<a href="${esc(sources.kasiCalendar)}" target="_blank" rel="noopener noreferrer">한국천문연구원 월력요항</a>`,
        );
      if (sources.opmHolidays)
        links.push(
          `<a href="${esc(sources.opmHolidays)}" target="_blank" rel="noopener noreferrer">미국 OPM 연방 공휴일</a>`,
        );
      $("#holSourceNote").innerHTML =
        `한국천문연구원 특일·음양력(KST)과 미국 인사관리처(OPM) 연방 공휴일 기준을 반영한 참고 도구입니다. ` +
        `주미 대한민국 재외공관은 통상 <strong>미국 연방 공휴일 + 한국 4대 국경일(3·1절·광복절·개천절·한글날)</strong>에 휴무하며, ` +
        `임시휴무·대체공휴일·제헌절 적용 여부는 방문 전 관할 공관 공지사항을 확인해 주세요.` +
        (links.length ? ` (${links.join(" · ")})` : "");
    }

    // Build lookup maps across available years
    const krByDate = new Map();
    const usByDate = new Map();
    for (const y of holidays.years) {
      for (const h of holidays.kr[y] || []) krByDate.set(h.date, h);
      for (const h of holidays.us[y] || []) usByDate.set(h.date, h);
    }

    const now = new Date();
    const todayKr = isoInZone(now, "Asia/Seoul");
    const todayUsEast = isoInZone(now, "America/New_York");
    const todayUsWest = isoInZone(now, "America/Los_Angeles");

    function dayStatus(iso, holidayMap, consulateMode = false) {
      const dow = new Date(parseIsoUtc(iso)).getUTCDay();
      const isWeekend = dow === 0 || dow === 6;
      if (consulateMode) {
        const usH = usByDate.get(iso);
        const krH = krByDate.get(iso);
        if (usH)
          return {
            closed: true,
            label: `휴무 (${usH.nameKo})`,
            sub: "미국 연방 공휴일",
          };
        if (krH && krH.consulate4)
          return {
            closed: true,
            label: `휴무 (${krH.name})`,
            sub: "대한민국 4대 국경일",
          };
        if (isWeekend)
          return { closed: true, label: "주말 휴무", sub: "토·일요일 휴무" };
        return {
          closed: false,
          label: "정상 업무 예정",
          sub: "관할 공관 예약·임시휴무 확인 권장",
        };
      }
      const h = holidayMap.get(iso);
      if (h)
        return {
          closed: true,
          label: `공휴일 (${h.name || h.nameKo})`,
          sub: isWeekend ? "주말 중복" : "관공서·은행 휴무",
        };
      if (isWeekend)
        return { closed: true, label: "주말", sub: "일반 관공서·은행 휴무" };
      return { closed: false, label: "평일 (정상 업무)", sub: "일반 영업일" };
    }

    const krTodaySt = dayStatus(todayKr, krByDate, false);
    const usTodaySt = dayStatus(todayUsEast, usByDate, false);
    const conTodaySt = dayStatus(todayUsEast, usByDate, true);
    $("#holTodayStatus").innerHTML = [
      {
        title: "한국 오늘 (KST)",
        date: formatKoDate(todayKr),
        st: krTodaySt,
      },
      {
        title: "미국 오늘 (동부 기준)",
        date:
          formatKoDate(todayUsEast) +
          (todayUsWest !== todayUsEast ? ` / 서부 ${todayUsWest.slice(5)}` : ""),
        st: usTodaySt,
      },
      {
        title: "주미 대한민국 재외공관",
        date: formatKoDate(todayUsEast),
        st: conTodaySt,
      },
    ]
      .map(
        (card) =>
          `<div class="pub-status-card ${card.st.closed ? "is-closed" : "is-open"}">` +
          `<small>${esc(card.title)}</small>` +
          `<div class="pub-status-date">${esc(card.date)}</div>` +
          `<strong class="pub-status-badge">${esc(card.st.label)}</strong>` +
          `<span class="pub-status-sub">${esc(card.st.sub)}</span>` +
          `</div>`,
      )
      .join("");

    // Year selector & holiday list
    const yearSel = $("#holYear");
    const currentYear = Number(todayUsEast.slice(0, 4));
    const defaultYear = holidays.years.includes(currentYear)
      ? currentYear
      : holidays.years[holidays.years.length - 1];
    yearSel.innerHTML = holidays.years
      .map(
        (y) =>
          `<option value="${y}" ${y === defaultYear ? "selected" : ""}>${y}년</option>`,
      )
      .join("");

    let activeHolFilter = "all";
    const holFilters = [
      ["all", "전체 보기"],
      ["consulate", "주미 재외공관 휴무일"],
      ["kr", "한국 공휴일"],
      ["us", "미국 연방 공휴일"],
    ];

    function buildYearEntries(year) {
      const entries = [];
      for (const h of holidays.kr[year] || []) {
        entries.push({
          date: h.date,
          country: "kr",
          title: h.name,
          subtitle: h.isSubstitute ? "대체공휴일" : "대한민국 법정공휴일",
          consulateClosed: Boolean(h.consulate4),
          isSubstitute: Boolean(h.isSubstitute),
        });
      }
      for (const h of holidays.us[year] || []) {
        entries.push({
          date: h.date,
          country: "us",
          title: h.nameKo,
          subtitle: h.nameEn,
          consulateClosed: true,
          isSubstitute: Boolean(h.observed),
        });
      }
      entries.sort((a, b) =>
        a.date === b.date
          ? a.country.localeCompare(b.country)
          : a.date.localeCompare(b.date),
      );
      return entries;
    }

    function renderHolFilterChips(entries) {
      $("#holFilterChips").innerHTML = holFilters
        .map(([id, label]) => {
          const count = entries.filter((e) => {
            if (id === "all") return true;
            if (id === "consulate") return e.consulateClosed;
            return e.country === id;
          }).length;
          return `<button type="button" class="source-chip ${activeHolFilter === id ? "active" : ""}" data-hol-filter="${id}" aria-pressed="${activeHolFilter === id}">${label} <span>${count}</span></button>`;
        })
        .join("");
    }

    function renderHolidays() {
      const year = Number(yearSel.value);
      const allEntries = buildYearEntries(year);
      renderHolFilterChips(allEntries);
      const list = allEntries.filter((e) => {
        if (activeHolFilter === "all") return true;
        if (activeHolFilter === "consulate") return e.consulateClosed;
        return e.country === activeHolFilter;
      });
      $("#holList").innerHTML = list
        .map((e) => {
          const diff = dayDiff(todayUsEast, e.date);
          const dday =
            diff === 0
              ? '<span class="pub-dday is-today">오늘</span>'
              : diff > 0 && diff <= 60
                ? `<span class="pub-dday">D-${diff}</span>`
                : "";
          const countryBadge =
            e.country === "kr"
              ? '<span class="pub-tag kr">한국</span>'
              : '<span class="pub-tag us">미국 연방</span>';
          const conBadge = e.consulateClosed
            ? '<span class="pub-tag consulate">공관 휴무</span>'
            : "";
          const subBadge = e.isSubstitute
            ? '<span class="pub-tag sub">대체</span>'
            : "";
          return (
            `<div class="pub-hol-row ${diff < 0 ? "is-past" : ""}">` +
            `<div class="pub-hol-date"><strong>${esc(e.date.slice(5).replace("-", "."))}</strong><span>${esc(isoWeekday(e.date))}요일</span></div>` +
            `<div class="pub-hol-body"><div class="pub-hol-tags">${countryBadge}${conBadge}${subBadge}${dday}</div>` +
            `<div class="pub-hol-name">${esc(e.title)}</div>` +
            `<div class="pub-hol-sub">${esc(e.subtitle)}</div></div>` +
            `</div>`
          );
        })
        .join("");
    }

    yearSel.addEventListener("change", renderHolidays);
    $("#holFilterChips").addEventListener("click", (e) => {
      const b = e.target.closest("[data-hol-filter]");
      if (!b) return;
      activeHolFilter = b.dataset.holFilter;
      renderHolidays();
    });
    renderHolidays();

    // Offline Korean Lunar <-> Solar Engine (verified 1930–2050 KST dangi table)
    function lunarYearInfo(y) {
      const row = lunarTable.rows[y - lunarTable.startYear];
      if (!row) return null;
      const [nyM, nyD, leapM, mask] = row;
      const months = [];
      let bit = 0;
      for (let m = 1; m <= 12; m++) {
        months.push({
          month: m,
          isLeap: false,
          days: mask & (1 << bit) ? 30 : 29,
        });
        bit++;
        if (leapM === m) {
          months.push({
            month: m,
            isLeap: true,
            days: mask & (1 << bit) ? 30 : 29,
          });
          bit++;
        }
      }
      return {
        year: y,
        startUtc: Date.UTC(y, nyM - 1, nyD),
        leapMonth: leapM,
        months,
      };
    }

    function ganjiOfYear(y) {
      const s = STEMS[(((y - 4) % 10) + 10) % 10];
      const bIdx = (((y - 4) % 12) + 12) % 12;
      return `${s}${BRANCHES[bIdx]}년 (${ANIMALS[bIdx]}띠)`;
    }

    function lunarToSolar(ly, lm, ld, isLeap) {
      const info = lunarYearInfo(ly);
      if (!info)
        return {
          error: `${lunarTable.startYear}~${lunarTable.endYear}년 범위의 음력 연도를 입력해 주세요.`,
        };
      let offset = 0;
      for (const m of info.months) {
        if (m.month === lm && m.isLeap === Boolean(isLeap)) {
          if (ld < 1 || ld > m.days) {
            return {
              error: `${ly}년 음력 ${isLeap ? "윤" : ""}${lm}월은 ${m.days}일까지입니다.`,
            };
          }
          const dt = new Date(info.startUtc + (offset + ld - 1) * DAY_MS);
          const iso = toIso(
            dt.getUTCFullYear(),
            dt.getUTCMonth() + 1,
            dt.getUTCDate(),
          );
          return {
            iso,
            formatted: formatKoDate(iso),
            ganji: ganjiOfYear(ly),
            daysInMonth: m.days,
          };
        }
        offset += m.days;
      }
      return {
        error: `${ly}년에는 음력 윤${lm}월이 없습니다. 윤달 체크를 해제해 주세요.`,
      };
    }

    function solarToLunar(iso) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso))
        return { error: "올바른 양력 날짜를 선택해 주세요." };
      const targetUtc = parseIsoUtc(iso);
      const sy = Number(iso.slice(0, 4));
      let ly = sy;
      let info = lunarYearInfo(ly);
      if (!info || targetUtc < info.startUtc) {
        ly = sy - 1;
        info = lunarYearInfo(ly);
      }
      if (!info)
        return {
          error: "1930-01-30 ~ 2050-12-31 사이의 날짜를 선택해 주세요.",
        };
      let offset = Math.round((targetUtc - info.startUtc) / DAY_MS);
      for (const m of info.months) {
        if (offset < m.days) {
          return {
            year: ly,
            month: m.month,
            isLeap: m.isLeap,
            day: offset + 1,
            ganji: ganjiOfYear(ly),
            formatted: `${ly}년 음력 ${m.isLeap ? "윤" : ""}${m.month}월 ${offset + 1}일`,
          };
        }
        offset -= m.days;
      }
      return { error: "지원 범위를 벗어난 날짜입니다." };
    }

    function nextLunarOccurrence(targetYear, lm, ld, preferLeap) {
      let usedFallback = false;
      let res = lunarToSolar(targetYear, lm, ld, preferLeap);
      if (res.error && preferLeap) {
        res = lunarToSolar(targetYear, lm, ld, false);
        usedFallback = true;
      }
      if (res.error && ld === 30) {
        res = lunarToSolar(targetYear, lm, 29, false);
        usedFallback = true;
      }
      return { res, usedFallback };
    }

    $("#lunarMonth").innerHTML = Array.from(
      { length: 12 },
      (_, i) => `<option value="${i + 1}" ${i + 1 === 8 ? "selected" : ""}>${i + 1}월</option>`,
    ).join("");
    $("#lunarDay").innerHTML = Array.from(
      { length: 30 },
      (_, i) => `<option value="${i + 1}" ${i + 1 === 15 ? "selected" : ""}>${i + 1}일</option>`,
    ).join("");
    $("#solarInput").value = todayKr;

    function updateLunarToSolar() {
      const ly = Number($("#lunarYear").value);
      const lm = Number($("#lunarMonth").value);
      const ld = Number($("#lunarDay").value);
      const isLeap = $("#lunarLeap").checked;
      const box = $("#lunarToSolarResult");
      if (!Number.isInteger(ly)) {
        box.innerHTML =
          '<div class="resulttile"><small>변환 오류</small><strong>연도를 입력해 주세요</strong></div>';
        return;
      }
      const exact = lunarToSolar(ly, lm, ld, isLeap);
      if (exact.error) {
        box.innerHTML = `<div class="resulttile" style="grid-column:1/-1"><small>입력 확인</small><strong>${esc(exact.error)}</strong></div>`;
        return;
      }
      const thisYear = Number(todayKr.slice(0, 4));
      const cur = nextLunarOccurrence(thisYear, lm, ld, isLeap);
      const next = nextLunarOccurrence(thisYear + 1, lm, ld, isLeap);
      const curDday =
        cur.res && !cur.res.error ? dayDiff(todayKr, cur.res.iso) : null;
      const ddayText =
        curDday === null
          ? ""
          : curDday === 0
            ? " · 오늘!"
            : curDday > 0
              ? ` · D-${curDday}`
              : ` · ${Math.abs(curDday)}일 지남`;

      box.innerHTML =
        `<div class="resulttile"><small>${ly}년 음력 ${isLeap ? "윤" : ""}${lm}월 ${ld}일 (${esc(exact.ganji)})</small><strong>${esc(exact.formatted)}</strong></div>` +
        `<div class="resulttile"><small>${thisYear}년 양력 날짜${cur.usedFallback ? " (평달/말일 기준)" : ""}${esc(ddayText)}</small><strong>${esc(cur.res.error ? "—" : cur.res.formatted)}</strong></div>` +
        `<div class="resulttile"><small>${thisYear + 1}년 양력 날짜${next.usedFallback ? " (평달/말일 기준)" : ""}</small><strong>${esc(next.res.error ? "—" : next.res.formatted)}</strong></div>`;
    }

    function updateSolarToLunar() {
      const val = $("#solarInput").value;
      const box = $("#solarToLunarResult");
      const res = solarToLunar(val);
      if (res.error) {
        box.innerHTML = `<div class="resulttile" style="grid-column:1/-1"><small>입력 확인</small><strong>${esc(res.error)}</strong></div>`;
        return;
      }
      box.innerHTML =
        `<div class="resulttile"><small>음력 변환 결과 (KST 기준)</small><strong>${esc(res.formatted)}</strong></div>` +
        `<div class="resulttile"><small>세차 · 띠</small><strong>${esc(res.ganji)}</strong></div>`;
    }

    $("#lunarModeTabs").addEventListener("click", (e) => {
      const b = e.target.closest("[data-lunar-mode]");
      if (!b) return;
      const mode = b.dataset.lunarMode;
      $("#lunarModeTabs")
        .querySelectorAll("[data-lunar-mode]")
        .forEach((btnEl) => {
          const active = btnEl.dataset.lunarMode === mode;
          btnEl.classList.toggle("active", active);
          btnEl.setAttribute("aria-pressed", String(active));
        });
      $("#lunarToSolarPane").hidden = mode !== "l2s";
      $("#solarToLunarPane").hidden = mode !== "s2l";
    });

    ["lunarYear", "lunarMonth", "lunarDay", "lunarLeap"].forEach((id) => {
      $("#" + id).addEventListener("input", updateLunarToSolar);
      $("#" + id).addEventListener("change", updateLunarToSolar);
    });
    $("#solarInput").addEventListener("input", updateSolarToLunar);
    $("#solarInput").addEventListener("change", updateSolarToLunar);
    updateLunarToSolar();
    updateSolarToLunar();
  }

  window.KIN_EXTRA = {
    content,
    init(id) {
      (
        ({
          "document-checklist": initChecklist,
          "pdf-merge": () => initPdf(false),
          "image-pdf": () => initPdf(true),
          "bg-remove": initBackground,
          "tax-helper": initTax,
          "address-helper": initAddress,
          keyboard: initKeyboard,
          "letter-template": initLetter,
          "customs-ingredients": initCustomsIngredients,
          "kr-us-holidays": initKrUsHolidays,
        })[id] || (() => {})
      )();
    },
  };
})();
