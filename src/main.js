import "./styles.css";
import { PanZoom } from "./viewer.js";

const CATEGORY_ORDER = ["交易与决策", "思维模型", "社会与技术", "认知与哲学", "个人成长"];

const state = {
  books: [],
  category: "全部",
  query: "",
  sort: "latest",
  currentId: null,
  drawerOpen: false,
};

const els = {
  countBadge: document.getElementById("count-badge"),
  filterRow: document.getElementById("filter-row"),
  searchInput: document.getElementById("search-input"),
  gallery: document.getElementById("gallery"),
  emptyState: document.getElementById("empty-state"),
  resultMeta: document.getElementById("result-meta"),
  viewer: document.getElementById("viewer"),
  viewerBody: document.querySelector(".viewer-body"),
  viewerNo: document.getElementById("viewer-no"),
  viewerTitle: document.getElementById("viewer-title"),
  viewerMeta: document.getElementById("viewer-meta"),
  canvas: document.getElementById("canvas"),
  stage: document.getElementById("canvas-stage"),
  fullImage: document.getElementById("full-image"),
  drawer: document.getElementById("drawer"),
  drawerInner: document.getElementById("drawer-inner"),
  toast: document.getElementById("toast"),
};

const panZoom = new PanZoom(els.canvas, els.stage, els.fullImage);
let toastTimer = 0;

init();

async function init() {
  const response = await fetch("/catalog.json");
  if (!response.ok) throw new Error("无法读取 catalog.json");
  state.books = await response.json();
  els.countBadge.textContent = `${state.books.length} 册`;
  renderFilters();
  bindEvents();
  applyDrawer();
  renderGallery();
  syncFromLocation({ replace: true });
}

function bindEvents() {
  els.searchInput.addEventListener("input", () => {
    state.query = els.searchInput.value.trim();
    renderGallery();
  });

  document.querySelectorAll(".sort-btn").forEach((button) => {
    button.addEventListener("click", () => {
      state.sort = button.dataset.sort;
      document.querySelectorAll(".sort-btn").forEach((item) => {
        item.classList.toggle("is-active", item === button);
      });
      renderGallery();
    });
  });

  document.getElementById("viewer-close").addEventListener("click", () => closeViewer());
  document.getElementById("viewer-prev").addEventListener("click", () => stepBook(-1));
  document.getElementById("viewer-next").addEventListener("click", () => stepBook(1));
  document.getElementById("zoom-in").addEventListener("click", () => panZoom.zoomIn());
  document.getElementById("zoom-out").addEventListener("click", () => panZoom.zoomOut());
  document.getElementById("zoom-reset").addEventListener("click", () => panZoom.reset());
  document.getElementById("copy-link").addEventListener("click", copyShareLink);
  document.getElementById("download-hd").addEventListener("click", downloadHd);
  document.getElementById("toggle-drawer").addEventListener("click", toggleDrawer);

  window.addEventListener("popstate", () => syncFromLocation({ replace: false, fromHistory: true }));
  window.addEventListener("keydown", onKeydown);

  els.fullImage.addEventListener("load", () => panZoom.setImageReady());
}

function renderFilters() {
  const counts = new Map();
  for (const book of state.books) {
    counts.set(book.category, (counts.get(book.category) || 0) + 1);
  }
  const extras = [...counts.keys()].filter((name) => !CATEGORY_ORDER.includes(name)).sort();
  const categories = ["全部", ...CATEGORY_ORDER.filter((name) => counts.has(name)), ...extras];

  els.filterRow.replaceChildren(
    ...categories.map((name) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `pill${state.category === name ? " is-active" : ""}`;
      button.dataset.category = name;
      const count = name === "全部" ? state.books.length : counts.get(name);
      button.append(name, spanCount(count));
      button.addEventListener("click", () => {
        state.category = name;
        renderFilters();
        renderGallery();
      });
      return button;
    }),
  );
}

function spanCount(count) {
  const span = document.createElement("span");
  span.className = "count";
  span.textContent = String(count);
  return span;
}

function visibleBooks() {
  const query = state.query.toLowerCase();
  const filtered = state.books.filter((book) => {
    if (state.category !== "全部" && book.category !== state.category) return false;
    if (!query) return true;
    return haystack(book).includes(query);
  });

  return filtered.sort((a, b) => {
    if (state.sort === "number") return a.no - b.no;
    if (a.addedDate === b.addedDate) return b.no - a.no;
    return a.addedDate < b.addedDate ? 1 : -1;
  });
}

function haystack(book) {
  return [
    book.title,
    book.author,
    book.orig,
    book.thesis,
    book.category,
    book.get_note,
    ...(book.quotes || []),
    ...(book.gets || []),
    ...(book.context || []),
  ]
    .join("\n")
    .toLowerCase();
}

function renderGallery() {
  const books = visibleBooks();
  els.resultMeta.textContent = `当前显示 ${books.length} 册`;
  els.emptyState.hidden = books.length > 0;
  els.gallery.replaceChildren(...books.map(renderCard));
}

function renderCard(book) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "card";
  card.dataset.id = book.id;

  const media = document.createElement("div");
  media.className = "card-media";
  const img = document.createElement("img");
  img.src = assetUrl(book.thumbImage);
  img.alt = `${book.title} 一页纸`;
  img.loading = "lazy";
  img.decoding = "async";
  img.width = 1600;
  img.height = 900;
  const no = document.createElement("span");
  no.className = "card-no";
  no.textContent = book.id;
  media.append(img, no);

  const body = document.createElement("div");
  body.className = "card-body";
  const kicker = document.createElement("div");
  kicker.className = "card-kicker";
  const pill = document.createElement("span");
  pill.className = `cat-pill cat-${book.category}`;
  pill.textContent = book.category;
  kicker.append(pill);

  const title = document.createElement("h2");
  title.className = "card-title";
  title.textContent = book.title;
  const author = document.createElement("p");
  author.className = "card-author";
  author.textContent = `${book.author} · ${book.year}`;
  const thesis = document.createElement("p");
  thesis.className = "card-thesis";
  thesis.textContent = book.thesis;
  body.append(kicker, title, author, thesis);

  card.append(media, body);
  card.addEventListener("click", () => openBook(book.id));
  return card;
}

function openBook(id, { push = true } = {}) {
  const book = findBook(id);
  if (!book) return;
  state.currentId = book.id;
  state.drawerOpen = false;
  els.viewer.hidden = false;
  document.body.classList.add("viewer-open");
  els.viewerNo.textContent = book.id;
  els.viewerTitle.textContent = book.title;
  els.viewerMeta.textContent = `${book.author} · ${book.year} · ${book.category}`;
  els.fullImage.alt = `${book.title} 高清一页纸`;
  els.fullImage.src = assetUrl(book.fullImage);
  renderDrawer(book);
  applyDrawer();
  requestAnimationFrame(() => panZoom.setImageReady());
  if (els.fullImage.complete) panZoom.setImageReady();
  if (push) history.pushState({ book: book.id }, "", `/book/${book.id}`);
  document.title = `${book.title} · blind-book`;
}

function closeViewer({ push = true } = {}) {
  if (els.viewer.hidden) return;
  els.viewer.hidden = true;
  document.body.classList.remove("viewer-open");
  state.currentId = null;
  document.title = "blind-book · 把好书和盲区画成一张图";
  if (push) history.pushState({}, "", "/");
}

function stepBook(delta) {
  const sequence = navigationSequence();
  if (!sequence.length || !state.currentId) return;
  const index = sequence.findIndex((book) => book.id === state.currentId);
  const next = sequence[(index + delta + sequence.length) % sequence.length];
  openBook(next.id);
}

function navigationSequence() {
  const visible = visibleBooks();
  if (visible.some((book) => book.id === state.currentId)) return visible;
  return [...state.books].sort((a, b) => a.no - b.no);
}

function renderDrawer(book) {
  const wrap = document.createElement("div");

  const title = document.createElement("h3");
  title.textContent = book.title;
  wrap.append(title);

  const orig = document.createElement("p");
  orig.className = "orig";
  orig.textContent = [book.author, book.year, book.orig].filter(Boolean).join(" · ");
  wrap.append(orig);

  const thesis = document.createElement("p");
  thesis.className = "thesis";
  thesis.textContent = book.thesis;
  wrap.append(thesis);

  if (book.context?.length) {
    wrap.append(section("这本书讲什么", book.context, "p"));
  }
  if (book.gets?.length) {
    wrap.append(section("可以带走的收获", book.gets, "li"));
    if (book.get_note) {
      const note = document.createElement("p");
      note.className = "get-note";
      note.textContent = book.get_note;
      wrap.lastChild.append(note);
    }
  }
  if (book.quotes?.length) {
    const block = document.createElement("section");
    const heading = document.createElement("h4");
    heading.textContent = "摘句";
    block.append(heading);
    for (const quote of book.quotes) {
      const p = document.createElement("p");
      p.className = "quote";
      p.textContent = quote;
      block.append(p);
    }
    wrap.append(block);
  }

  const href = safeHttpUrl(book.link);
  if (href) {
    const link = document.createElement("a");
    link.className = "read-link";
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "打开阅读链接";
    wrap.append(link);
  }

  els.drawerInner.replaceChildren(wrap);
}

function section(title, items, kind) {
  const block = document.createElement("section");
  const heading = document.createElement("h4");
  heading.textContent = title;
  block.append(heading);
  if (kind === "p") {
    for (const item of items) {
      const p = document.createElement("p");
      p.textContent = item;
      block.append(p);
    }
  } else {
    const list = document.createElement("ol");
    for (const item of items) {
      const li = document.createElement("li");
      li.textContent = item;
      list.append(li);
    }
    block.append(list);
  }
  return block;
}

function toggleDrawer() {
  state.drawerOpen = !state.drawerOpen;
  applyDrawer();
  panZoom.fit(false);
}

function applyDrawer() {
  els.drawer.classList.toggle("is-collapsed", !state.drawerOpen);
  els.viewerBody.classList.toggle("drawer-collapsed", !state.drawerOpen);
  document.getElementById("toggle-drawer").setAttribute("aria-expanded", String(state.drawerOpen));
}

async function copyShareLink() {
  if (!state.currentId) return;
  const url = `${location.origin}/book/${state.currentId}`;
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    const input = document.createElement("textarea");
    input.value = url;
    document.body.append(input);
    input.select();
    document.execCommand("copy");
    input.remove();
  }
  showToast("分享链接已复制");
}

async function downloadHd() {
  const book = findBook(state.currentId);
  if (!book) return;
  const response = await fetch(assetUrl(book.fullImage));
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `blind-book-${book.id}.png`;
  link.click();
  URL.revokeObjectURL(url);
  showToast("高清图已开始下载");
}

function showToast(message) {
  els.toast.hidden = false;
  els.toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    els.toast.hidden = true;
  }, 1800);
}

function onKeydown(event) {
  if (els.viewer.hidden) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeViewer();
  } else if (event.key === "ArrowLeft") {
    event.preventDefault();
    stepBook(-1);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    stepBook(1);
  }
}

function syncFromLocation({ replace = false, fromHistory = false } = {}) {
  const id = readBookId(location);
  if (id && findBook(id)) {
    openBook(id, { push: false });
    if (replace && location.pathname !== `/book/${id}`) {
      history.replaceState({ book: id }, "", `/book/${id}`);
    }
    return;
  }
  if (!els.viewer.hidden) closeViewer({ push: false });
  if (!fromHistory && location.pathname.startsWith("/book/")) {
    history.replaceState({}, "", "/");
  }
}

function readBookId(loc) {
  const pathMatch = loc.pathname.match(/^\/book\/(\d{1,2})\/?$/);
  if (pathMatch) return pathMatch[1].padStart(2, "0");
  const query = new URLSearchParams(loc.search).get("book");
  if (query && /^\d{1,2}$/.test(query)) return query.padStart(2, "0");
  return null;
}

function findBook(id) {
  return state.books.find((book) => book.id === id);
}

function assetUrl(path) {
  return `/${String(path).replace(/^\/+/, "")}`;
}

function safeHttpUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch {
    return "";
  }
  return "";
}
