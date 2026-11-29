import * as pdfjs from "./pdfjs/pdf.min.mjs";
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "./pdfjs/pdf.worker.min.mjs",
  import.meta.url,
).href;
const $ = (id) => document.getElementById(id),
  MAX_BYTES = 50 * 1024 * 1024,
  MAX_PAGES = 100,
  MAX_PIXELS = 16_000_000,
  MAX_TOTAL = 400_000_000,
  MAX_OUTPUT = 150 * 1024 * 1024;
let source = null,
  pdf = null,
  loading = null,
  renderTask = null,
  entries = [],
  order = [],
  busy = false,
  cancelled = false,
  prepared = false,
  filename = "document";
const settingsIds = ["pdfInput", "quality", "dpi", "jpegQuality"];
function say(text, error = false) {
  $("status").textContent = text;
  $("status").dataset.error = String(error);
}
function controls() {
  for (const id of settingsIds) $(id).disabled = busy;
  $("convert").disabled = busy || !pdf;
  $("download").disabled = busy || !prepared;
  $("resetOrder").disabled = busy || !entries.length;
  $("cancel").hidden = !busy;
  for (const b of $("pages").querySelectorAll("button,input"))
    b.disabled = busy || b.dataset.edge === "true";
  for (const card of $("pages").children) card.draggable = !busy;
}
function release() {
  for (const e of entries) URL.revokeObjectURL(e.url);
  entries = [];
  prepared = false;
  $("pages").replaceChildren();
  $("emptyPages").hidden = false;
  $("outputInfo").textContent = "";
}
function checkCancel() {
  if (cancelled) throw Error("cancelled");
}
async function canvasFor(page, scale) {
  const viewport = page.getViewport({ scale });
  if (
    !Number.isFinite(viewport.width) ||
    !Number.isFinite(viewport.height) ||
    viewport.width <= 0 ||
    viewport.height <= 0
  )
    throw Error("페이지 크기를 확인할 수 없습니다.");
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  renderTask = page.render({
    canvas,
    canvasContext: canvas.getContext("2d"),
    viewport,
    background: "white",
    annotationMode: pdfjs.AnnotationMode.ENABLE,
  });
  try {
    await renderTask.promise;
    checkCancel();
    return canvas;
  } catch (e) {
    canvas.width = canvas.height = 1;
    throw e;
  } finally {
    renderTask = null;
  }
}
const blobFrom = (canvas, type, quality) =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b
          ? resolve(b)
          : reject(Error("이미지 변환에 실패했습니다. 해상도를 낮춰 주세요.")),
      type,
      quality,
    ),
  );
function options() {
  const presets = { small: [96, 0.6], balanced: [150, 0.8], high: [300, 0.92] };
  if ($("quality").value === "original") return null;
  if ($("quality").value === "custom") {
    const dpi = Number($("dpi").value),
      q = Number($("jpegQuality").value);
    if (
      !Number.isInteger(dpi) ||
      dpi < 72 ||
      dpi > 300 ||
      !Number.isInteger(q) ||
      q < 40 ||
      q > 100
    )
      throw Error(
        "해상도는 72~300 DPI, JPEG 품질은 40~100% 정수로 입력해 주세요.",
      );
    return [dpi, q / 100];
  }
  return presets[$("quality").value];
}
function move(from, to) {
  if (busy || to < 0 || to >= order.length || from === to) return;
  const [id] = order.splice(from, 1);
  order.splice(to, 0, id);
  renderCards();
  say(`원본 ${id + 1}페이지를 ${to + 1}번째로 옮겼습니다.`);
  $("pages").children[to]?.querySelector("button")?.focus();
}
function renderCards() {
  const frag = document.createDocumentFragment();
  for (let pos = 0; pos < order.length; pos++) {
    const e = entries.find((x) => x.id === order[pos]);
    if (!e) continue;
    const card = document.createElement("article");
    card.className = "page-card";
    card.dataset.original = String(e.id + 1);
    card.draggable = true;
    const img = document.createElement("img");
    img.src = e.url;
    img.alt = `원본 ${e.id + 1}페이지 미리보기`;
    const title = document.createElement("h3");
    title.textContent = `${pos + 1}번째 · 원본 ${e.id + 1}페이지`;
    const actions = document.createElement("div");
    actions.className = "page-actions";
    for (const [label, delta] of [
      ["← 앞", -1],
      ["뒤 →", 1],
    ]) {
      const b = document.createElement("button");
      b.className = "secondary";
      b.textContent = label;
      b.setAttribute(
        "aria-label",
        `원본 ${e.id + 1}페이지 ${delta < 0 ? "앞으로" : "뒤로"}`,
      );
      b.dataset.edge = String(pos + delta < 0 || pos + delta >= order.length);
      b.onclick = () => move(pos, pos + delta);
      actions.append(b);
    }
    const row = document.createElement("div");
    row.className = "move-row";
    const label = document.createElement("label");
    label.textContent = "이동할 순서";
    const input = document.createElement("input");
    input.type = "number";
    input.min = 1;
    input.max = order.length;
    input.value = pos + 1;
    input.setAttribute("aria-label", `원본 ${e.id + 1}페이지 이동할 순서`);
    label.append(input);
    const go = document.createElement("button");
    go.className = "secondary";
    go.textContent = "이동";
    go.onclick = () => {
      const n = Number(input.value);
      if (!Number.isInteger(n) || n < 1 || n > order.length) {
        say(`1~${order.length} 사이의 순서를 입력해 주세요.`, true);
        return;
      }
      move(pos, n - 1);
    };
    row.append(label, go);
    card.append(img, title, actions, row);
    card.ondragstart = (e) => {
      if (busy) {
        e.preventDefault();
        return;
      }
      e.dataTransfer.setData("text/plain", String(pos));
      card.classList.add("dragging");
    };
    card.ondragend = () => card.classList.remove("dragging");
    card.ondragover = (e) => {
      if (!busy) e.preventDefault();
    };
    card.ondrop = (e) => {
      e.preventDefault();
      const raw = e.dataTransfer.getData("text/plain");
      if (!/^\d+$/.test(raw)) return;
      const from = Number(raw);
      if (from < order.length) move(from, pos);
    };
    frag.append(card);
  }
  $("pages").replaceChildren(frag);
  $("emptyPages").hidden = entries.length > 0;
  controls();
}
async function loadSelectedFile() {
  if (busy) return;
  const file = $("pdfInput").files[0];
  if (!file) return;
  busy = true;
  cancelled = false;
  release();
  source = null;
  order = [];
  controls();
  say("PDF를 읽는 중입니다…");
  try {
    if (pdf) await pdf.destroy();
    pdf = null;
    if (file.size > MAX_BYTES) throw Error("최대 50MB까지 선택할 수 있습니다.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    checkCancel();
    if (!new TextDecoder().decode(bytes.slice(0, 1024)).includes("%PDF-"))
      throw Error("올바른 PDF 파일을 선택해 주세요.");
    source = bytes;
    filename = file.name.replace(/\.pdf$/i, "") || "document";
    loading = pdfjs.getDocument({
      data: bytes.slice(),
      cMapUrl: new URL("./pdfjs/cmaps/", import.meta.url).href,
      cMapPacked: true,
      standardFontDataUrl: new URL("./pdfjs/standard_fonts/", import.meta.url)
        .href,
      wasmUrl: new URL("./pdfjs/wasm/", import.meta.url).href,
      isEvalSupported: false,
      useSystemFonts: false,
    });
    loading.onPassword = () => loading.destroy();
    pdf = await loading.promise;
    loading = null;
    checkCancel();
    if (pdf.numPages < 1 || pdf.numPages > MAX_PAGES)
      throw Error("1~100페이지 PDF만 지원합니다.");
    order = Array.from({ length: pdf.numPages }, (_, i) => i);
    $("fileInfo").textContent =
      `${file.name} · ${pdf.numPages}페이지 · ${(file.size / 1024 / 1024).toFixed(2)}MB`;
    say("품질을 선택한 뒤 변환해 주세요.");
  } catch (e) {
    if (pdf) await pdf.destroy();
    pdf = null;
    source = null;
    loading = null;
    $("fileInfo").textContent = "파일을 다시 선택해 주세요.";
    say(
      cancelled
        ? "파일 읽기를 취소했습니다."
        : e.name === "PasswordException" ||
            /Worker was destroyed|password|Password/.test(e.message)
          ? "암호로 보호된 PDF는 지원하지 않습니다. 암호를 해제한 파일을 선택해 주세요."
          : e.message?.startsWith("최대") ||
              e.message?.startsWith("1~100") ||
              e.message?.startsWith("올바른")
            ? e.message
            : "PDF를 열지 못했습니다. 손상되거나 암호화된 파일인지 확인해 주세요.",
      !cancelled,
    );
  } finally {
    busy = false;
    $("progress").hidden = true;
    controls();
  }
}
$("pdfInput").addEventListener("change", loadSelectedFile);
for (const id of ["quality", "dpi", "jpegQuality"])
  $(id).addEventListener("input", () => {
    prepared = false;
    $("customSettings").hidden = $("quality").value !== "custom";
    $("qualityNote").textContent =
      $("quality").value === "original"
        ? "원본 유지: 페이지 내용을 다시 그리지 않아 텍스트 검색과 벡터 품질을 유지합니다. 문서 수준의 책갈피·양식·전자서명은 보존을 보장하지 않습니다."
        : "품질 변환: 페이지를 JPEG 이미지로 다시 그립니다. 낮은 DPI·품질은 글자를 흐리게 만들 수 있으며, 검색·텍스트 선택·링크·양식은 유지되지 않습니다.";
    if (pdf) say("품질이 변경됐습니다. 다시 변환해 주세요.");
    controls();
  });
$("convert").onclick = async () => {
  if (busy || !pdf) return;
  busy = true;
  cancelled = false;
  controls();
  try {
    const opt = options();
    release();
    let total = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      checkCancel();
      const p = await pdf.getPage(i),
        v = p.getViewport({ scale: opt ? opt[0] / 72 : 1 });
      if (opt) {
        const pixels = Math.ceil(v.width) * Math.ceil(v.height);
        total += pixels;
        if (
          v.width > 8192 ||
          v.height > 8192 ||
          pixels > MAX_PIXELS ||
          total > MAX_TOTAL
        )
          throw Error(
            "페이지 크기 또는 전체 처리량이 큽니다. 해상도를 낮추거나 작은 PDF로 나눠 주세요.",
          );
      }
    }
    $("progress").hidden = false;
    $("progress").max = pdf.numPages;
    $("progress").value = 0;
    let size = 0;
    for (let i = 0; i < pdf.numPages; i++) {
      checkCancel();
      say(`${i + 1}/${pdf.numPages}페이지 변환 중…`);
      const page = await pdf.getPage(i + 1),
        v = page.getViewport({ scale: 1 });
      let bytes = null,
        canvas;
      if (opt) {
        canvas = await canvasFor(page, opt[0] / 72);
        try {
          bytes = new Uint8Array(
            await (await blobFrom(canvas, "image/jpeg", opt[1])).arrayBuffer(),
          );
        } finally {
          canvas.width = canvas.height = 1;
        }
        size += bytes.byteLength;
        if (size > MAX_OUTPUT)
          throw Error("변환 결과가 150MB를 넘습니다. 품질을 낮춰 주세요.");
      }
      canvas = await canvasFor(page, Math.min(260 / v.width, 320 / v.height));
      let thumb;
      try {
        thumb = await blobFrom(canvas, "image/jpeg", 0.8);
      } finally {
        canvas.width = canvas.height = 1;
      }
      checkCancel();
      entries.push({
        id: i,
        bytes,
        width: v.width,
        height: v.height,
        url: URL.createObjectURL(thumb),
      });
      page.cleanup();
      $("progress").value = i + 1;
    }
    checkCancel();
    prepared = true;
    renderCards();
    $("outputInfo").textContent = opt
      ? `${pdf.numPages}페이지 · ${opt[0]} DPI · JPEG ${Math.round(opt[1] * 100)}% · 이미지 합계 ${(size / 1024 / 1024).toFixed(2)}MB`
      : `${pdf.numPages}페이지 · 원본 내용 유지`;
    say("변환했습니다. 페이지 순서를 조정한 뒤 다운로드하세요.");
  } catch (e) {
    release();
    say(
      cancelled
        ? "변환을 취소했습니다. 다시 변환할 수 있습니다."
        : e.message || "변환에 실패했습니다. 해상도를 낮춰 다시 시도해 주세요.",
      !cancelled,
    );
  } finally {
    busy = false;
    $("progress").hidden = true;
    controls();
  }
};
$("cancel").onclick = () => {
  if (!busy) return;
  cancelled = true;
  renderTask?.cancel();
  if (loading) loading.destroy();
  say("작업을 취소하고 있습니다…");
};
$("resetOrder").onclick = () => {
  if (busy) return;
  order.sort((a, b) => a - b);
  renderCards();
  say("원래 페이지 순서로 되돌렸습니다.");
};
$("download").onclick = async () => {
  if (busy || !prepared) return;
  busy = true;
  cancelled = false;
  controls();
  say("다운로드할 PDF를 만드는 중입니다…");
  try {
    const out = await PDFLib.PDFDocument.create();
    if (entries[0].bytes === null) {
      const original = await PDFLib.PDFDocument.load(source);
      const pages = await out.copyPages(original, order);
      checkCancel();
      pages.forEach((p) => out.addPage(p));
    } else {
      for (const id of order) {
        checkCancel();
        const e = entries.find((e) => e.id === id),
          img = await out.embedJpg(e.bytes),
          page = out.addPage([e.width, e.height]);
        page.drawImage(img, { x: 0, y: 0, width: e.width, height: e.height });
      }
    }
    checkCancel();
    const bytes = await out.save();
    checkCancel();
    if (bytes.byteLength > MAX_OUTPUT)
      throw Error("최종 PDF가 150MB를 넘습니다. 품질을 낮춰 주세요.");
    const url = URL.createObjectURL(
        new Blob([bytes], { type: "application/pdf" }),
      ),
      a = document.createElement("a");
    a.href = url;
    a.download = `${filename}-edited.pdf`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    say(
      `${order.length}페이지 PDF를 저장했습니다. (${(bytes.length / 1024 / 1024).toFixed(2)}MB)`,
    );
  } catch (e) {
    say(
      cancelled
        ? "PDF 저장을 취소했습니다."
        : e.message || "PDF 저장에 실패했습니다.",
      !cancelled,
    );
  } finally {
    busy = false;
    controls();
  }
};
controls();
say("PDF를 선택해 주세요.");
if ($("pdfInput").files.length) loadSelectedFile();
