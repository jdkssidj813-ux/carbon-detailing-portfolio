"use strict";

const one = (sel, root = document) => root.querySelector(sel);
const all = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* Mobile navigation */
const menuBtn = one(".menu-btn");
const mobileNav = one("#mobile-nav");

function toggleMenu(show) {
  if (!menuBtn || !mobileNav) return;
  mobileNav.hidden = !show;
  menuBtn.setAttribute("aria-expanded", String(show));
  menuBtn.setAttribute("aria-label", show ? "Закрыть меню" : "Открыть меню");
}

if (menuBtn && mobileNav) {
  menuBtn.addEventListener("click", () => toggleMenu(mobileNav.hidden));

  all("a, button", mobileNav).forEach((el) => {
    el.addEventListener("click", () => toggleMenu(false));
  });

  document.addEventListener("click", (e) => {
    if (!mobileNav.hidden && !mobileNav.contains(e.target) && !menuBtn.contains(e.target)) {
      toggleMenu(false);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !mobileNav.hidden && !pageLock) {
      toggleMenu(false);
      menuBtn.focus();
    }
  });

  matchMedia("(min-width: 961px)").addEventListener("change", (e) => {
    if (e.matches) toggleMenu(false);
  });
}

/* Shared deliberate slider/lightbox controls (no auto-play) */
function bindNavigationControls(region, move) {
  if (!region) return;
  const prevBtn = one(".prev", region);
  const nextBtn = one(".next", region);
  if (prevBtn) prevBtn.addEventListener("click", () => move(-1));
  if (nextBtn) nextBtn.addEventListener("click", () => move(1));

  region.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      move(e.key === "ArrowLeft" ? -1 : 1);
    }
  });

  let startTouch = null;
  region.addEventListener(
    "touchstart",
    (e) => {
      startTouch = e.touches.length === 1 ? e.touches[0] : null;
    },
    { passive: true },
  );

  region.addEventListener(
    "touchend",
    (e) => {
      if (!startTouch || e.touches.length) return;
      const dx = e.changedTouches[0].clientX - startTouch.clientX;
      const dy = e.changedTouches[0].clientY - startTouch.clientY;
      if (Math.abs(dx) > 50 && Math.abs(dx) > 1.6 * Math.abs(dy)) {
        move(dx < 0 ? 1 : -1);
      }
      startTouch = null;
    },
    { passive: true },
  );
}

/* Hero slider (no leading zeros in counter) */
const heroSection = one(".hero");
const heroSlides = all(".hero-slide");
const heroDots = all(".hero-dot-btn");
const heroTitle = one("#hero-slide-title");
const heroNote = one("#hero-slide-note");
let heroIndex = 0;
let intendedHeroIndex = 0;
let heroRequestSerial = 0;
let pendingHero = null;

function clearPendingHero() {
  if (!pendingHero) return;
  const { image, loaded, failed } = pendingHero;
  image.removeEventListener("load", loaded);
  image.removeEventListener("error", failed);
  pendingHero = null;
}

function commitHeroSlide(index, serial) {
  if (serial !== heroRequestSerial || index === heroIndex) return;
  heroIndex = index;
  heroSlides.forEach((img, idx) => {
    const active = idx === heroIndex;
    img.hidden = false;
    img.classList.remove("is-transitioning");
    img.classList.toggle("is-active", active);
    if (active) {
      void img.offsetWidth;
      img.classList.add("is-transitioning");
    }
  });
  const activeSlide = heroSlides[heroIndex];
  heroDots.forEach((dot, idx) => {
    dot.setAttribute("aria-current", String(idx === heroIndex));
  });
  if (heroTitle) heroTitle.textContent = activeSlide.dataset.title || "";
  if (heroNote) heroNote.textContent = activeSlide.dataset.note || "";
}

function showHeroSlide(delta) {
  if (!heroSlides.length) return;
  intendedHeroIndex = (intendedHeroIndex + delta + heroSlides.length) % heroSlides.length;
  const serial = ++heroRequestSerial;
  const index = intendedHeroIndex;
  clearPendingHero();
  if (index === heroIndex) return;
  const image = heroSlides[index];
  // Decode the selected photograph before changing the visible slide.
  const reveal = () => {
    const ready = typeof image.decode === "function" ? image.decode() : Promise.resolve();
    ready.then(() => commitHeroSlide(index, serial)).catch(() => {
      // Keep the current image; the next arrow can advance past a bad source.
    });
  };
  if (image.complete && image.naturalWidth > 0) {
    reveal();
    return;
  }

  // Keep the existing photo visible while a deliberately selected local image
  // is loading. Only the latest navigation action may update the photo/caption.
  const loaded = () => {
    if (serial !== heroRequestSerial) return;
    clearPendingHero();
    reveal();
  };
  const failed = () => {
    if (serial !== heroRequestSerial) return;
    clearPendingHero();
    intendedHeroIndex = heroIndex;
    // Do not trap forward navigation on an unavailable photograph.
  };
  pendingHero = { image, loaded, failed };
  image.addEventListener("load", loaded);
  image.addEventListener("error", failed);
  image.fetchPriority = "high";
  image.loading = "eager";
  // A cached image might become ready synchronously as eager loading is set.
  if (image.complete) {
    if (image.naturalWidth > 0) loaded();
    else failed();
  }
}

// Do not compete with the first photo. Once it is ready, warm the three
// deliberately available slides at low priority on ordinary connections.
// Slow/data-saving connections fetch only the photo the visitor selects.
function warmHeroSlides() {
  const network = navigator.connection;
  if (network && (network.saveData || /(^|-)2g$|^3g$/.test(network.effectiveType || ""))) return;
  heroSlides.slice(1).forEach((image) => {
    if (image.fetchPriority !== "high") image.fetchPriority = "low";
    image.loading = "eager";
  });
}
const initialHero = heroSlides[0];
if (initialHero) {
  if (initialHero.complete && initialHero.naturalWidth) warmHeroSlides();
  else initialHero.addEventListener("load", warmHeroSlides, { once: true });
}
bindNavigationControls(heroSection, showHeroSlide);

heroDots.forEach((dot) => {
  dot.addEventListener("click", () => {
    const targetIdx = Number(dot.dataset.slide);
    if (!Number.isFinite(targetIdx) || targetIdx === intendedHeroIndex) return;
    showHeroSlide(targetIdx - intendedHeroIndex);
  });
});

/* Service category tabs */
const tabButtons = all(".tab-btn");
const servicePanels = all(".service-panel");

function activateTab(tabBtn) {
  const targetId = tabBtn.getAttribute("aria-controls");
  tabButtons.forEach((btn) => {
    const selected = btn === tabBtn;
    btn.classList.toggle("is-active", selected);
    btn.setAttribute("aria-selected", String(selected));
    btn.tabIndex = selected ? 0 : -1;
  });
  servicePanels.forEach((panel) => {
    panel.hidden = panel.id !== targetId;
  });
}

tabButtons.forEach((btn, idx) => {
  btn.tabIndex = idx === 0 ? 0 : -1;
  btn.addEventListener("click", () => activateTab(btn));
  btn.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const dir = e.key === "ArrowRight" ? 1 : -1;
    const next = tabButtons[(idx + dir + tabButtons.length) % tabButtons.length];
    activateTab(next);
    next.focus();
  });
});

/* Portfolio filtering & expand */
const filterButtons = all("[data-filter]");
const workCards = all(".work-card");
const moreBtn = one(".more-btn");
const INITIAL_VISIBLE = 6;
let currentFilter = "all";
let isExpanded = false;

function renderPortfolio() {
  const portfolio = one("#portfolio");
  if (portfolio) portfolio.classList.toggle("is-filtered", currentFilter !== "all");
  workCards.forEach((card, idx) => {
    if (currentFilter === "all") {
      card.hidden = !isExpanded && idx >= INITIAL_VISIBLE;
    } else {
      card.hidden = card.dataset.kind !== currentFilter;
    }
    if (!card.hidden && card.classList.contains("reveal")) {
      card.style.setProperty("--reveal-delay", "0ms");
      card.classList.add("is-in");
    }
  });

  if (moreBtn) {
    const showMoreControl = currentFilter === "all" && workCards.length > INITIAL_VISIBLE;
    moreBtn.hidden = !showMoreControl;
    moreBtn.setAttribute("aria-expanded", String(isExpanded));
    moreBtn.textContent = isExpanded
      ? "Свернуть"
      : "Показать ещё " + (workCards.length - INITIAL_VISIBLE) + " фото";
  }
}

filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (currentFilter === btn.dataset.filter) return;
    currentFilter = btn.dataset.filter;
    isExpanded = false;
    filterButtons.forEach((other) => {
      other.setAttribute("aria-pressed", String(other === btn));
    });
    renderPortfolio();
  });
});

if (moreBtn) {
  moreBtn.addEventListener("click", (e) => {
    isExpanded = !isExpanded;
    renderPortfolio();
    if (isExpanded && e.detail === 0 && workCards[INITIAL_VISIBLE]) {
      workCards[INITIAL_VISIBLE].focus();
    }
    if (!isExpanded) {
      one("#work").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
}

renderPortfolio();

/* Dialog helpers */
const lightboxDialog = one("#lightbox");
const requestDialog = one("#request");
const lockRoot = document.documentElement;
const lockProperties = [
  "--lock-top", "--lock-left", "--lock-width", "--lock-scroll-y",
  "--dialog-viewport-width", "--dialog-viewport-height", "--dialog-center-x", "--dialog-center-y",
];
let pageLock = null;

function viewportNumber(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function setLockPixels(name, value) {
  lockRoot.style.setProperty(name, value + "px");
}

function updateLockedViewport() {
  if (!pageLock) return;
  const viewport = window.visualViewport;
  const layoutWidth = viewportNumber(window.innerWidth, lockRoot.clientWidth);
  const layoutHeight = viewportNumber(window.innerHeight, lockRoot.clientHeight);
  const scrollbar = Math.max(0, layoutWidth - lockRoot.clientWidth);
  const width = Math.max(1, viewportNumber(viewport?.width, layoutWidth - scrollbar));
  const height = Math.max(1, viewportNumber(viewport?.height, layoutHeight));
  const left = viewportNumber(viewport?.offsetLeft, 0);
  const top = viewportNumber(viewport?.offsetTop, 0);

  setLockPixels("--lock-width", Math.max(1, layoutWidth - scrollbar));
  setLockPixels("--dialog-viewport-width", width);
  setLockPixels("--dialog-viewport-height", height);
  setLockPixels("--dialog-center-x", left + width / 2);
  setLockPixels("--dialog-center-y", top + height / 2);
}

function lockPage(dialog) {
  const x = viewportNumber(window.scrollX, 0);
  const y = viewportNumber(window.scrollY, 0);
  pageLock = {
    dialog,
    x,
    y,
    scrollbar: Math.max(0, window.innerWidth - lockRoot.clientWidth),
    focus: document.activeElement,
  };
  setLockPixels("--lock-top", -y);
  setLockPixels("--lock-left", -x);
  setLockPixels("--lock-scroll-y", y);
  updateLockedViewport();
  lockRoot.classList.add("dialog-lock");
}

function unlockPage(dialog) {
  if (!pageLock || pageLock.dialog !== dialog) return;
  const state = pageLock;
  pageLock = null;
  lockRoot.classList.add("dialog-restoring");
  lockRoot.classList.remove("dialog-lock");
  lockProperties.forEach((name) => lockRoot.style.removeProperty(name));

  // Native dialog close may restore focus itself. Restore again without moving
  // the document, then enforce the exact position saved before opening.
  const focus = state.focus;
  if (focus && typeof focus.focus === "function") {
    const isVisible = focus.getClientRects && focus.getClientRects().length > 0;
    const fallback =
      menuBtn && menuBtn.getClientRects && menuBtn.getClientRects().length > 0
        ? menuBtn
        : one(".brand");
    const target = isVisible ? focus : fallback;
    if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
  }
  window.scrollTo(state.x, state.y);
  lockRoot.classList.remove("dialog-restoring");
}

function openDialog(dialog) {
  if (!dialog || !dialog.showModal || dialog.open || pageLock) return;
  lockPage(dialog);
  try {
    dialog.showModal();
  } catch (error) {
    unlockPage(dialog);
    throw error;
  }
  const shell = one(".modal-shell", dialog);
  if (shell) shell.scrollTop = 0;
  updateLockedViewport();
}

function preventBackgroundScroll(event) {
  if (!pageLock) return;
  const shell = one(".modal-shell", pageLock.dialog);
  if (!shell || !shell.contains(event.target)) {
    if (event.cancelable !== false) event.preventDefault();
  }
}

// Block gestures on the backdrop; let the dialog's own scroll container work.
document.addEventListener("wheel", preventBackgroundScroll, { passive: false, capture: true });
document.addEventListener("touchmove", preventBackgroundScroll, { passive: false, capture: true });
document.addEventListener("keydown", (event) => {
  if (!pageLock || pageLock.dialog.contains(event.target)) return;
  if ([" ", "Spacebar", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
    event.preventDefault();
  }
}, { capture: true });

window.addEventListener("resize", updateLockedViewport);
window.visualViewport?.addEventListener("resize", updateLockedViewport);
window.visualViewport?.addEventListener("scroll", updateLockedViewport);
window.addEventListener("pageshow", () => {
  if (pageLock && !pageLock.dialog.open) unlockPage(pageLock.dialog);
});

[lightboxDialog, requestDialog].forEach((dialog) => {
  if (!dialog) return;
  const closeBtn = one(".modal-close", dialog);
  if (closeBtn) closeBtn.addEventListener("click", () => dialog.close());

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });

  dialog.addEventListener("close", () => unlockPage(dialog));
});

/* Lightbox viewer */
const lightboxImg = one("#lightbox-img");
const lightboxCaption = one("#lightbox-caption");
const lightboxCounter = one("#lightbox-counter");
let selectedWork = null;
let lightboxLoadSerial = 0;

function showLightboxPhoto(delta) {
  const visibleWorks = workCards.filter((card) => !card.hidden);
  if (!visibleWorks.length) return;
  const currentIdx = visibleWorks.indexOf(selectedWork);
  const safeIdx = currentIdx === -1 ? 0 : currentIdx;
  const nextIdx = (safeIdx + delta + visibleWorks.length) % visibleWorks.length;
  selectedWork = visibleWorks[nextIdx];

  const thumb = one("img", selectedWork);
  const titleEl = one(".work-title", selectedWork);
  if (lightboxImg) {
    const fullSource = selectedWork.getAttribute("href");
    const serial = ++lightboxLoadSerial;
    lightboxImg.alt = thumb ? thumb.alt : "";
    // The gallery thumbnail is already decoded when someone opens a photo.
    // Show it immediately; promote the full photograph only after it arrives.
    // The serial prevents a slow prior image from overriding a newer choice.
    if (thumb && thumb.complete && thumb.naturalWidth && typeof Image === "function") {
      lightboxImg.src = thumb.currentSrc || thumb.src;
      const full = new Image();
      full.fetchPriority = "high";
      full.decoding = "async";
      full.onload = () => {
        if (serial === lightboxLoadSerial && lightboxDialog.open) lightboxImg.src = fullSource;
      };
      full.src = fullSource;
    } else {
      lightboxImg.src = fullSource;
    }
  }
  if (lightboxCaption) {
    lightboxCaption.textContent = titleEl ? titleEl.textContent.trim() : "";
  }
  if (lightboxCounter) {
    lightboxCounter.textContent = nextIdx + 1 + " / " + visibleWorks.length;
  }
}

bindNavigationControls(lightboxDialog, showLightboxPhoto);

workCards.forEach((card) => {
  card.addEventListener("click", (e) => {
    if (!lightboxDialog || !lightboxDialog.showModal || e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) {
      return;
    }
    e.preventDefault();
    selectedWork = card;
    showLightboxPhoto(0);
    openDialog(lightboxDialog);
  });
});

/* Context-aware request modal (calculate price vs ask a question) + 152-FZ consent */
const modalHeading = one("#modal-heading");
const modalSubtitle = one("#modal-subtitle");
const fieldJob = one("#field-job");
const labelCar = one("#label-car");
const labelNote = one("#label-note");
const jobSelect = one("#job");
const carInput = one("#car");
const noteInput = one("#note");
const showPreview = one("#show-preview");
const copyPreview = one("#copy-preview");
const previewText = one("#demo-preview");
const previewStatus = one("#demo-status");
let modalMode = "calc";

function applyModalMode(mode) {
  modalMode = mode === "question" ? "question" : "calc";
  const isQuestion = modalMode === "question";

  if (modalHeading) {
    modalHeading.textContent = isQuestion ? "Задать вопрос" : "Узнать стоимость";
  }
  if (modalSubtitle) {
    modalSubtitle.textContent = isQuestion
      ? "Демо: сформируйте вопрос в браузере. Сообщение никуда не отправляется."
      : "Демо: текст заявки формируется в браузере и никуда не отправляется.";
  }
  if (fieldJob) fieldJob.hidden = isQuestion;
  if (labelCar) labelCar.textContent = isQuestion ? "Автомобиль (если актуально)" : "Автомобиль";
  if (labelNote) labelNote.textContent = isQuestion ? "Ваш вопрос" : "Пожелания";
  if (noteInput) {
    noteInput.placeholder = isQuestion
      ? "Например: сколько держится полиуретан, как ухаживать после мойки?"
      : "Цвет плёнки, зоны, вопросы";
  }
  if (showPreview) showPreview.textContent = isQuestion ? "Сформировать вопрос" : "Сформировать заявку";
  if (previewText) previewText.hidden = true;
  if (previewStatus) previewStatus.hidden = true;
}

function composeRequestMessage() {
  const carVal = carInput ? carInput.value.trim() : "";
  const noteVal = noteInput ? noteInput.value.trim() : "";

  let message = "";
  if (modalMode === "question") {
    message = [
      "Здравствуйте! У меня вопрос по услугам студии «КАРБОН».",
      carVal && "Автомобиль: " + carVal + ".",
      noteVal,
    ]
      .filter(Boolean)
      .join("\n");
  } else {
    const greeting =
      jobSelect && jobSelect.value
        ? "Здравствуйте! Интересует услуга «" + jobSelect.selectedOptions[0].textContent + "»."
        : "Здравствуйте! Помогите подобрать услугу.";
    message = [
      greeting,
      carVal && "Автомобиль: " + carVal + ".",
      noteVal,
      "Сколько будет стоить работа и когда можно приехать?",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (previewText) previewText.textContent = message;
  if (previewStatus) previewStatus.hidden = true;
  return message;
}

[jobSelect, carInput, noteInput].forEach((field) => {
  if (!field) return;
  field.addEventListener("input", composeRequestMessage);
  field.addEventListener("change", composeRequestMessage);
});

all("[data-request]").forEach((trigger) => {
  trigger.addEventListener("click", () => {
    const mode = trigger.dataset.requestMode || "calc";
    applyModalMode(mode);
    if (jobSelect) jobSelect.value = mode === "question" ? "" : trigger.dataset.request || "";
    composeRequestMessage();
    openDialog(requestDialog);
    if (mode === "question" && noteInput) {
      window.setTimeout(() => {
        if (requestDialog && requestDialog.open) noteInput.focus({ preventScroll: true });
      }, 40);
    }
  });
});

function openPreview() {
  const message = composeRequestMessage();
  previewText.hidden = false;
  return message;
}
if (showPreview) showPreview.addEventListener("click", openPreview);
if (copyPreview) copyPreview.addEventListener("click", async () => {
  const message = openPreview();
  try {
    await navigator.clipboard.writeText(message);
    previewStatus.textContent = "Текст скопирован. Ничего не отправлено.";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(previewText);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    previewStatus.textContent = "Текст выделен — скопируйте вручную.";
  }
  previewStatus.hidden = false;
});

applyModalMode("calc");
composeRequestMessage();

const requestForm = one("#request-form");
if (requestForm) requestForm.addEventListener("submit", (event) => { event.preventDefault(); openPreview(); });

/* Full Cookie Preferences Center (3 categories, persisted in localStorage) */
const cookieBanner = one("#cookie-banner");
const cookieModal = one("#cookie-modal");
const cookieAcceptAll = one("#cookie-accept-all");
const cookieOpenPrefs = one("#cookie-open-prefs");
const cookieModalAcceptAll = one("#cookie-modal-accept-all");
const cookieRejectOpt = one("#cookie-reject-opt");
const cookieSavePrefs = one("#cookie-save-prefs");
const cookiePrefFunc = one("#cookie-pref-func");
const cookiePrefAnalytics = one("#cookie-pref-analytics");
const COOKIE_KEY = "carbon_cookie_prefs_v1";

function readCookiePrefs() {
  try {
    const raw = window.localStorage.getItem(COOKIE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function saveCookiePrefs(prefs) {
  try {
    window.localStorage.setItem(
      COOKIE_KEY,
      JSON.stringify({ necessary: true, functional: !!prefs.functional, analytics: !!prefs.analytics, ts: Date.now() }),
    );
  } catch {
    // Ignore restricted storage modes.
  }
  if (cookieBanner) cookieBanner.hidden = true;
  if (cookieModal && cookieModal.open) cookieModal.close();
}

function openCookiePrefsModal() {
  const saved = readCookiePrefs();
  if (cookiePrefFunc) cookiePrefFunc.checked = saved ? Boolean(saved.functional) : true;
  if (cookiePrefAnalytics) cookiePrefAnalytics.checked = saved ? Boolean(saved.analytics) : false;
  if (cookieBanner) cookieBanner.hidden = true;
  openDialog(cookieModal);
}

if (cookieModal) {
  const closeBtn = one(".modal-close", cookieModal);
  if (closeBtn) closeBtn.addEventListener("click", () => cookieModal.close());
  cookieModal.addEventListener("click", (e) => {
    if (e.target === cookieModal) cookieModal.close();
  });
  cookieModal.addEventListener("close", () => unlockPage(cookieModal));
}

if (cookieBanner && !readCookiePrefs()) {
  cookieBanner.hidden = false;
}
if (cookieAcceptAll) cookieAcceptAll.addEventListener("click", () => saveCookiePrefs({ functional: true, analytics: true }));
if (cookieModalAcceptAll) cookieModalAcceptAll.addEventListener("click", () => saveCookiePrefs({ functional: true, analytics: true }));
if (cookieRejectOpt) cookieRejectOpt.addEventListener("click", () => saveCookiePrefs({ functional: false, analytics: false }));
if (cookieSavePrefs) {
  cookieSavePrefs.addEventListener("click", () =>
    saveCookiePrefs({
      functional: cookiePrefFunc ? cookiePrefFunc.checked : true,
      analytics: cookiePrefAnalytics ? cookiePrefAnalytics.checked : false,
    }),
  );
}
if (cookieOpenPrefs) cookieOpenPrefs.addEventListener("click", openCookiePrefsModal);

/* Scroll-spy highlight for top navigation */
const navLinks = all('.main-nav a[href^="#"]');
if (navLinks.length && "IntersectionObserver" in window) {
  const linkById = new Map();
  const observed = [];
  navLinks.forEach((link) => {
    const id = link.getAttribute("href").slice(1);
    const el = document.getElementById(id);
    if (el) {
      linkById.set(id, link);
      observed.push(el);
    }
  });
  const spy = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((l) => l.classList.remove("is-current"));
        const active = linkById.get(entry.target.id);
        if (active) active.classList.add("is-current");
      });
    },
    { rootMargin: "-30% 0px -60% 0px", threshold: 0 },
  );
  observed.forEach((el) => spy.observe(el));
}

/* Adaptive header (transparent over dark hero -> solid white after scroll) */
const siteHeader = one(".site-header");
function updateHeaderSurface() {
  if (!siteHeader) return;
  siteHeader.classList.toggle("is-scrolled", window.scrollY > 48);
}
updateHeaderSurface();
window.addEventListener("scroll", updateHeaderSurface, { passive: true });

/* Static example hours; this is not an operating studio. */

/* Interactive Protection Package Configurator (zero-flash stacked layers) */
const pkgButtons = all(".pkg-btn");
const addonButtons = all(".addon-btn");
const configLayers = all(".config-img-layer");
const configScope = one("#config-scope");
const configDays = one("#config-days");
const configFinish = one("#config-finish");
const configTotal = one("#config-total");
const configCta = one("#config-cta");

function formatRub(val) {
  return val.toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0") + "\u00a0₽";
}

function updateConfigurator() {
  const activePkg = pkgButtons.find((b) => b.getAttribute("aria-pressed") === "true") || pkgButtons[0];
  if (!activePkg) return;
  const basePrice = Number(activePkg.dataset.pkgPrice) || 55000;
  const chosenAddons = addonButtons.filter((b) => b.getAttribute("aria-pressed") === "true");
  const addonsSum = chosenAddons.reduce((sum, b) => sum + (Number(b.dataset.addonPrice) || 0), 0);
  const total = basePrice + addonsSum;

  if (configScope) configScope.textContent = activePkg.dataset.pkgScope || "";
  if (configDays) configDays.textContent = activePkg.dataset.pkgDays || "";
  if (configFinish) configFinish.textContent = activePkg.dataset.pkgFinish || "";
  if (configTotal) configTotal.textContent = "от " + formatRub(total);

  const nextSrc = activePkg.dataset.pkgImg;
  if (nextSrc && configLayers.length) {
    configLayers.forEach((img) => {
      img.classList.toggle("is-active", img.dataset.layerSrc === nextSrc);
    });
  }

  if (configCta) {
    const params = new URLSearchParams();
    params.set("service", activePkg.dataset.pkgId || "17");
    if (chosenAddons.length) {
      params.set(
        "addons",
        chosenAddons.map((b) => b.dataset.addonLabel).filter(Boolean).join(", "),
      );
      params.set("total", String(total));
    }
    configCta.href = "calc.html?" + params.toString();
  }
}

pkgButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    pkgButtons.forEach((other) => other.setAttribute("aria-pressed", String(other === btn)));
    updateConfigurator();
  });
});

addonButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const pressed = btn.getAttribute("aria-pressed") === "true";
    btn.setAttribute("aria-pressed", String(!pressed));
    updateConfigurator();
  });
});

updateConfigurator();

/* Spyker segmented hero auto-progress bar (no WebGL distortion) */
const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const heroViewport = one(".hero-viewport");
let heroTimer = null;
let heroPaused = false;

function resetSegmentAnimation(activeIdx) {
  heroDots.forEach((dot, idx) => {
    const isCurrent = idx === activeIdx;
    dot.setAttribute("aria-current", "false");
    void dot.offsetWidth;
    if (isCurrent) dot.setAttribute("aria-current", "true");
  });
}

function scheduleNextHeroSlide() {
  if (prefersReduced || heroSlides.length < 2) return;
  if (heroTimer) window.clearTimeout(heroTimer);
  heroTimer = window.setTimeout(() => {
    if (!heroPaused && document.visibilityState !== "hidden") {
      showHeroSlide(1);
    }
    scheduleNextHeroSlide();
  }, 6000);
}

const origCommitHero = commitHeroSlide;
commitHeroSlide = function (index, serial) {
  origCommitHero(index, serial);
  resetSegmentAnimation(heroIndex);
  scheduleNextHeroSlide();
};

if (heroViewport) {
  heroViewport.addEventListener("pointerenter", () => {
    heroPaused = true;
    heroViewport.classList.add("is-paused");
    if (heroTimer) {
      window.clearTimeout(heroTimer);
      heroTimer = null;
    }
  });
  heroViewport.addEventListener("pointerleave", () => {
    heroPaused = false;
    heroViewport.classList.remove("is-paused");
    scheduleNextHeroSlide();
  });
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    if (heroTimer) {
      window.clearTimeout(heroTimer);
      heroTimer = null;
    }
  } else if (!heroPaused) {
    scheduleNextHeroSlide();
  }
});
scheduleNextHeroSlide();

/* Sliding underline indicator for tabs & gallery filters (handles keyboard & wrap) */
function setupSlidingBar(containerSel, itemSel, activeCheck) {
  const container = one(containerSel);
  if (!container) return;
  const bar = document.createElement("span");
  bar.className = "sliding-bar";
  bar.setAttribute("aria-hidden", "true");
  container.appendChild(bar);
  container.classList.add("has-bar");

  function moveBar() {
    const items = all(itemSel, container);
    const active = items.find(activeCheck) || items[0];
    if (!active) return;
    const firstTop = items[0].getBoundingClientRect().top;
    const isWrapped = items.some((el) => Math.abs(el.getBoundingClientRect().top - firstTop) > 6);
    container.classList.toggle("is-wrapped", isWrapped);
    if (isWrapped) return;
    const cRect = container.getBoundingClientRect();
    const aRect = active.getBoundingClientRect();
    bar.style.width = aRect.width + "px";
    bar.style.transform = "translateX(" + (aRect.left - cRect.left) + "px)";
  }

  container.addEventListener("click", () => window.requestAnimationFrame(moveBar));
  container.addEventListener("keydown", () => window.requestAnimationFrame(moveBar));
  window.addEventListener("resize", moveBar);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(moveBar);
  }
  window.requestAnimationFrame(moveBar);
}

setupSlidingBar(".tabs-nav", ".tab-btn", (el) => el.getAttribute("aria-selected") === "true");
setupSlidingBar(".filters", ".filter-btn", (el) => el.getAttribute("aria-pressed") === "true");

/* Staggered scroll reveals (Spyker-style restrained entrance) */
if (!prefersReduced && "IntersectionObserver" in window) {
  const revealTargets = all(
    ".config-head, .config-visual, .config-panel, .section-head, .process-card, .review-card, .work-card",
  );
  revealTargets.forEach((el) => {
    el.classList.add("reveal");
    if (el.matches(".process-card, .review-card, .work-card")) {
      const siblingIdx = Array.from(el.parentElement.children).indexOf(el);
      el.style.setProperty("--reveal-delay", Math.min(siblingIdx, 5) * 60 + "ms");
    } else {
      el.style.setProperty("--reveal-delay", "0ms");
    }
  });

  const revealIo = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
  );
  revealTargets.forEach((el) => revealIo.observe(el));
}
