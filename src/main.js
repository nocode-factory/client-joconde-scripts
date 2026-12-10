// ============================================================
// COOKIEYES × LENIS — scroll natif dans la bannière et le centre de préférences
// ============================================================
(function () {
    "use strict";
    // ─── CONFIG ──────────────────────────────────────────────
    const CKY_ZONES = ".cky-consent-container, .cky-modal"; // conteneurs où Lenis laisse le scroll natif
    const CKY_MODAL = ".cky-modal";
    const CKY_MODAL_OPEN = "cky-modal-open"; // classe posée par CookieYes à l'ouverture
    const PREVENT_ATTR = "data-lenis-prevent";
    const STOPPED_ATTR = "data-cky-lenis-stopped"; // trace que c'est CE script qui a stoppé Lenis

    let modalObserved = null;

    // Pose data-lenis-prevent sur les conteneurs CookieYes (injectés au runtime)
    function tagZones() {
        document.querySelectorAll(CKY_ZONES).forEach((el) => {
            if (!el.hasAttribute(PREVENT_ATTR))
                el.setAttribute(PREVENT_ATTR, "");
        });
    }

    // Stoppe Lenis quand la modale est ouverte, le relance à la fermeture
    // (uniquement si c'est nous qui l'avions stoppé)
    function syncLenis(modal) {
        const lenis = window.__lenis;
        if (!lenis)
            return; // tablet/mobile : pas de Lenis
        const html = document.documentElement;
        const isOpen = modal.classList.contains(CKY_MODAL_OPEN);
        if (isOpen && !html.hasAttribute(STOPPED_ATTR)) {
            lenis.stop();
            html.setAttribute(STOPPED_ATTR, "");
        }
        else if (!isOpen && html.hasAttribute(STOPPED_ATTR)) {
            html.removeAttribute(STOPPED_ATTR);
            lenis.start();
        }
    }

    // Observe la classe de la modale (une seule fois, dès qu'elle existe)
    function watchModal() {
        const modal = document.querySelector(CKY_MODAL);
        if (!modal || modal === modalObserved)
            return;
        modalObserved = modal;
        new MutationObserver(() => syncLenis(modal))
            .observe(modal, { attributes: true, attributeFilter: ["class"] });
        syncLenis(modal);
    }

    function check() {
        tagZones();
        watchModal();
    }

    function init() {
        check();
        // CookieYes injecte son HTML de façon asynchrone → on surveille le body
        new MutationObserver(check).observe(document.body, { childList: true, subtree: true });
        console.log("[cky-lenis] init");
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    }
    else {
        init();
    }
})();

// ============================================================
// NAVBAR
// ============================================================

(function () {
  var nav = document.querySelector("[data-nav]");
  if (!nav) return;

  var SCROLL_THRESHOLD = 80;
  var lastScrollY = window.scrollY;
  var scrollState = "top";
  var burgerIsOpen = false;

  function isCurrentlyOpen(el) {
    return (
      el.getAttribute("aria-expanded") === "true" ||
      el.classList.contains("w--open")
    );
  }

  function getToggles() {
    return nav.querySelectorAll("[data-nav-dropdown] .w-dropdown-toggle");
  }

  function anyDropdownOpen() {
    var toggles = getToggles();
    for (var i = 0; i < toggles.length; i++) {
      if (isCurrentlyOpen(toggles[i])) return true;
    }
    return false;
  }

  function setNav(state) {
    nav.setAttribute("data-nav", state);
  }

  function restoreScrollState() {
    setNav(scrollState === "scrolled" ? "scrolled" : "default");
  }

  function open() {
    setNav("open");
  }

  function syncNavClosed() {
    if (!anyDropdownOpen() && !burgerIsOpen) restoreScrollState();
  }

  function onScroll() {
    if (nav.getAttribute("data-nav") === "open") {
      lastScrollY = window.scrollY;
      return;
    }
    var currentScrollY = window.scrollY;
    var scrollingDown = currentScrollY > lastScrollY;
    if (currentScrollY <= SCROLL_THRESHOLD) {
      scrollState = "top";
      setNav("default");
    } else if (scrollingDown) {
      scrollState = "hidden";
      setNav("hidden");
    } else {
      scrollState = "scrolled";
      setNav("scrolled");
    }
    lastScrollY = currentScrollY;
  }

  function init() {
    var MOBILE_DELAY = parseInt(nav.getAttribute("data-duration"), 10) || 400;

    var dropdowns = nav.querySelectorAll("[data-nav-dropdown]");
    for (var i = 0; i < dropdowns.length; i++) {
      (function (dropdown) {
        var toggle = dropdown.querySelector(".w-dropdown-toggle");
        if (!toggle) return;
        toggle.addEventListener("click", function () {
          if (burgerIsOpen) return; // en mobile, c'est le burger qui gère le fond
          if (nav.getAttribute("data-nav") === "open") {
            restoreScrollState(); // fermeture → fond retiré immédiatement
          } else {
            open(); // ouverture → fond posé immédiatement
          }
        });
      })(dropdowns[i]);
    }

    var observer = new MutationObserver(syncNavClosed);
    var toggles = getToggles();
    for (var j = 0; j < toggles.length; j++) {
      observer.observe(toggles[j], {
        attributes: true,
        attributeFilter: ["class", "aria-expanded"],
      });
    }

    // Burger tablet / mobile
    var burger = nav.querySelector("[data-nav-burger]");
    if (burger) {
      burger.addEventListener("click", function () {
        if (burgerIsOpen) {
          burgerIsOpen = false;
          setTimeout(function () {
            restoreScrollState();
          }, MOBILE_DELAY);
        } else {
          burgerIsOpen = true;
          open();
        }
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

// ============================================================
// PRODUCT CARD ANIMATION
// ============================================================
(function () {
  "use strict";

  var CLOSE_DELAY = 150;
  var LOCKED_HEIGHT_BUFFER = 8;   // marge d'arrondi uniquement
  var IMG_HOVER_MIN = 86;         // hauteur mini de l'image au hover (surchargeable via [product-img-hover])

  function isDesktop() {
    return window.innerWidth > 991;
  }

  // Calcule la hauteur d'image au hover pour que le contenu remplisse exactement
  // la place libérée. Si le minimum l'empêche, renvoie le surplus de hauteur nécessaire.
  function computeHover(card, imgRestHeight, contentHeight, lockedHeight) {
    var min = parseFloat(card.getAttribute("product-img-hover")) || IMG_HOVER_MIN;
    var ideal = imgRestHeight - contentHeight;
    var imgHover = Math.min(imgRestHeight, Math.max(min, ideal));
    var extra = Math.max(0, imgHover - ideal);
    return { imgHover: imgHover, required: lockedHeight + extra };
  }

  function getBuffer(card) {
    return card.closest("[data-pc-no-buffer]") ? 0 : LOCKED_HEIGHT_BUFFER;
  }

  // Mesure unitaire (usage console)
  function measureCard(card) {
    var content = card.querySelector("[product-content]");
    var img = card.querySelector("[product-img]");

    card.classList.remove("pc-ready");
    card.style.removeProperty("--pc-locked-height");
    card.style.removeProperty("--pc-content-height");
    card.style.removeProperty("--pc-img-rest-height");
    card.style.removeProperty("--pc-img-hover-height");

    if (content) content.style.removeProperty("display");
    void card.offsetHeight;
    var contentHeight = content ? content.getBoundingClientRect().height : 0;
    var imgRestHeight = img ? img.getBoundingClientRect().height : 0;

    if (content) content.style.setProperty("display", "none");
    void card.offsetHeight;
    var lockedHeight = card.getBoundingClientRect().height;

    if (content) content.style.removeProperty("display");

    var h = computeHover(card, imgRestHeight, contentHeight, lockedHeight);

    card.style.setProperty("--pc-locked-height", (h.required + getBuffer(card)) + "px");
    card.style.setProperty("--pc-content-height", contentHeight + "px");
    card.style.setProperty("--pc-img-rest-height", imgRestHeight + "px");
    card.style.setProperty("--pc-img-hover-height", h.imgHover + "px");

    requestAnimationFrame(function () { card.classList.add("pc-ready"); });
  }

  // Mesure batch : layout stable + hauteur égalisée par groupe d'imgRestHeight
  function measureAll() {
    var cards = document.querySelectorAll('[hover="product-card"]');

    // 1. Retirer pc-ready de toutes simultanément
    cards.forEach(function (card) {
      card.classList.remove("pc-ready");
      card.style.removeProperty("--pc-locked-height");
      card.style.removeProperty("--pc-content-height");
      card.style.removeProperty("--pc-img-rest-height");
      card.style.removeProperty("--pc-img-hover-height");
      var content = card.querySelector("[product-content]");
      if (content) content.style.setProperty("display", "none");
    });

    // 2. Reflow unique
    void document.body.offsetHeight;

    // 3. Mesurer les locked heights (contenu masqué = hauteur de repos réelle)
    var measurements = [];
    cards.forEach(function (card) {
      var content = card.querySelector("[product-content]");
      var img = card.querySelector("[product-img]");
      var imgRestHeight = img ? img.getBoundingClientRect().height : 0;
      var lockedHeight = card.getBoundingClientRect().height;

      card.style.setProperty("--pc-img-rest-height", imgRestHeight + "px");
      measurements.push({ card: card, content: content, lockedHeight: lockedHeight, contentHeight: 0, imgRestHeight: imgRestHeight });
    });

    // 4. Remettre le contenu + reflow pour mesurer contentHeight
    measurements.forEach(function (m) {
      if (m.content) m.content.style.removeProperty("display");
    });
    void document.body.offsetHeight;

    measurements.forEach(function (m) {
      m.contentHeight = m.content ? m.content.getBoundingClientRect().height : 0;
      var h = computeHover(m.card, m.imgRestHeight, m.contentHeight, m.lockedHeight);
      m.imgHover = h.imgHover;
      m.required = h.required;
    });

    // 5. Égaliser par groupe d'imgRestHeight identique + buffer d'arrondi
    var groups = {};
    measurements.forEach(function (m) {
      var key = Math.round(m.imgRestHeight);
      if (!groups[key]) groups[key] = [];
      groups[key].push(m);
    });

    Object.values(groups).forEach(function (group) {
      var maxRequired = Math.max.apply(null, group.map(function (m) { return m.required; }));
      group.forEach(function (m) {
        m.card.style.setProperty("--pc-locked-height", (maxRequired + getBuffer(m.card)) + "px");
        m.card.style.setProperty("--pc-content-height", m.contentHeight + "px");
        m.card.style.setProperty("--pc-img-hover-height", m.imgHover + "px");
      });
    });

    // 6. pc-ready en une seule frame
    requestAnimationFrame(function () {
      cards.forEach(function (card) {
        card.classList.add("pc-ready");
      });
    });
  }

  function bindHoverTimers(card) {
    var closeTimer = null;
    card.addEventListener("mouseenter", function () {
      clearTimeout(closeTimer);
      card.classList.add("is-hovered");
    });
    card.addEventListener("mouseleave", function () {
      closeTimer = setTimeout(function () {
        card.classList.remove("is-hovered");
      }, CLOSE_DELAY);
    });
  }

  var resizeTimer;
  function handleResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (isDesktop()) measureAll();
    }, 150);
  }

  function init() {
    var cards = document.querySelectorAll('[hover="product-card"]');
    if (!cards.length) return;
    if (!isDesktop()) return;

    console.log("[product-card-hover] init —", cards.length, "card(s)");
    measureAll();
    cards.forEach(bindHoverTimers);
    window.addEventListener("resize", handleResize);
  }

  window.__productCard = { init: init, measureAll: measureAll, measureCard: measureCard };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

// ============================================================
// GSAP BIG TEXT REVEAL — multi-section & multi-text
// ============================================================
(function () {
  "use strict";

  // ─── Groupes à garder sur une même ligne ──────────────────────────────────
  // "2 500", "12 000 000", "2 500 m²", "1 000 m²", "100 m²", "15 %", "300 €"
  // Séparateurs acceptés : espace normale, insécable (U+00A0), fine insécable (U+202F).
  // Le \b initial évite de matcher le milieu d'un nombre ("en 2026 100" → rien).
  // Pas de lookbehind (?<!...) : sur les vieux Safari, il provoque une erreur de
  // syntaxe qui empêcherait TOUT main.js de s'exécuter.
  const NOWRAP_REGEX =
    /\b\d{1,3}(?:[ \u00A0\u202F]\d{3})+(?:[ \u00A0\u202F](?:m²|m2|%|€))?|\b\d+[ \u00A0\u202F](?:m²|m2|%|€)/g;

  // Vrai si ce nœud texte est déjà dans un groupe protégé (évite les spans imbriqués
  // si runRevealAnimation est relancée depuis la console).
  function isAlreadyProtected(textNode) {
    return Boolean(textNode.parentElement?.closest("[data-nowrap]"));
  }

  // Remplace un nœud texte par : texte avant + <span nowrap>groupe</span> + texte après.
  // On construit des nœuds avec textContent, jamais innerHTML : aucun risque
  // d'injecter du HTML ni de casser les <em> colorés ou les liens du Rich Text.
  function wrapMatches(textNode) {
    if (isAlreadyProtected(textNode)) return;

    const text = textNode.nodeValue;
    const matches = [...text.matchAll(NOWRAP_REGEX)];
    if (matches.length === 0) return; // rien à faire : on ne touche pas au DOM

    const fragment = document.createDocumentFragment();
    let lastIndex = 0;

    matches.forEach((match) => {
      fragment.append(text.slice(lastIndex, match.index)); // texte avant le groupe
      const span = document.createElement("span");
      span.style.whiteSpace = "nowrap";
      span.setAttribute("data-nowrap", "");
      span.textContent = match[0];
      fragment.append(span);
      lastIndex = match.index + match[0].length;
    });

    fragment.append(text.slice(lastIndex)); // texte après le dernier groupe
    textNode.replaceWith(fragment);
  }

  // On collecte d'abord TOUS les nœuds texte, puis on les modifie.
  // Modifier le DOM pendant qu'un TreeWalker le parcourt peut lui faire sauter des nœuds.
  function protectNumbers(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    textNodes.forEach(wrapMatches);
  }

  // ─── Affichage d'origine des éléments du Rich Text ────────────────────────
  // SplitType passe en inline-block (+ position relative) chaque élément imbriqué
  // qu'il traverse : <p>, <em>, <a>, <strong>... Les <p> cessent d'être des blocs,
  // et un paragraphe vide (saut de ligne du client) se colle en bout de ligne.
  // On prend donc une "photo" des styles inline AVANT le découpage, pour les remettre APRÈS.
  // Les [data-nowrap] sont exclus : on les laisse en inline-block, ce qui les rend
  // insécables de façon encore plus sûre.
  function snapshotDisplay(textEl) {
    return [...textEl.querySelectorAll("*:not([data-nowrap])")].map((el) => ({
      el,
      display: el.style.display,
      position: el.style.position,
    }));
  }

  // Remet chaque élément dans son état d'origine. Une valeur vide ("") retire
  // simplement le style inline : l'élément reprend l'affichage défini par le CSS
  // (block pour un <p>, inline pour un <em>...). Les .word créés par SplitType
  // n'étaient pas dans la photo : ils restent en inline-block, l'animation est intacte.
  function restoreDisplay(snapshot) {
    snapshot.forEach(({ el, display, position }) => {
      el.style.display = display;
      el.style.position = position;
    });
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        if (existing.dataset.loaded === "true") return resolve();
        existing.addEventListener("load", () => resolve());
        existing.addEventListener("error", reject);
        return;
      }
      const s = document.createElement("script");
      s.src = src;
      s.addEventListener("load", () => {
        s.dataset.loaded = "true";
        resolve();
      });
      s.addEventListener("error", reject);
      document.head.appendChild(s);
    });
  }

  async function ensureDependencies() {
    if (!window.gsap) {
      await loadScript(
        "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js",
      );
    }
    if (!window.ScrollTrigger) {
      await loadScript(
        "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js",
      );
    }
    if (!window.SplitType) {
      await loadScript(
        "https://cdn.jsdelivr.net/npm/split-type@0.3.4/umd/index.min.js",
      );
    }
  }

  function buildColorQueue(textEl) {
    const colorQueue = [];
    textEl.querySelectorAll("em").forEach((em) => {
      const color = getComputedStyle(em).getPropertyValue("--word-color")
        .trim();
      if (!color) return;
      em.textContent.trim().split(/\s+/).forEach((word) => {
        colorQueue.push({ word, color });
      });
    });
    return colorQueue;
  }

  function assignColors(textEl, colorQueue) {
    const split = new window.SplitType(textEl, { types: "words" });
    let qi = 0;
    split.words.forEach((wordEl) => {
      const text = wordEl.textContent.trim();
      if (qi < colorQueue.length && colorQueue[qi].word === text) {
        wordEl.dataset.color = colorQueue[qi].color;
        qi++;
      }
    });
    return split;
  }

  function runRevealAnimation(section, textEl) {
    // 1. AVANT SplitType : regrouper "1 000 m²" pour qu'il ne soit jamais coupé
    protectNumbers(textEl);

    // 2. Photo de l'affichage d'origine, avant que SplitType ne le modifie
    const displaySnapshot = snapshotDisplay(textEl);

    // 3. Découpage en mots (SplitType)
    const colorQueue = buildColorQueue(textEl);
    const split = assignColors(textEl, colorQueue);

    // 4. On rend aux <p>, <em>, <a>... leur affichage naturel
    restoreDisplay(displaySnapshot);

    window.gsap.set(split.words, { opacity: 0.15 });

    window.gsap.to(split.words, {
      opacity: 1,
      stagger: 0.05,
      scrollTrigger: {
        trigger: textEl,
        start: "top 85%",
        end: "center 55%",
        scrub: 2,
      },
    });

    split.words.forEach((wordEl) => {
      if (!wordEl.dataset.color) return;
      window.gsap.fromTo(
        wordEl,
        { color: "rgba(255,255,255,0.15)" },
        {
          color: wordEl.dataset.color,
          scrollTrigger: {
            trigger: textEl,
            start: "top 85%",
            end: "center 70%",
            scrub: 2,
          },
        },
      );
    });
  }

  async function init() {
    const sections = document.querySelectorAll("[data-scroll-section]");
    if (!sections.length) return;

    // Si un CDN ne répond pas, on l'indique clairement et on s'arrête proprement :
    // le texte reste affiché normalement, sans animation.
    try {
      await ensureDependencies();
    } catch (error) {
      console.warn("[text-reveal] dépendance non chargée, animation désactivée", error);
      return;
    }

    window.gsap.registerPlugin(window.ScrollTrigger);

    sections.forEach((section) => {
      const textEls = section.querySelectorAll("[data-reveal-text]");
      if (!textEls.length) return;
      textEls.forEach((textEl) => runRevealAnimation(section, textEl));
    });

    // Le refresh arrive APRÈS restoreDisplay : ScrollTrigger recalcule ses positions
    // sur la hauteur réelle des textes (les paragraphes ont retrouvé leurs sauts de ligne).
    requestAnimationFrame(() => {
      window.ScrollTrigger.refresh();
    });
  }

  window.__textReveal = { init, runRevealAnimation, protectNumbers };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

// ============================================================
// LENIS SMOOTH SCROLL
// ============================================================
let _lenisRafCallback = null;

function initLenis() {
  if (window.innerWidth <= 991) return;

  if (window.__lenis) {
    window.__lenis.destroy();
    window.__lenis = null;
  }
  if (_lenisRafCallback) {
    gsap.ticker.remove(_lenisRafCallback);
    _lenisRafCallback = null;
  }

  const lenis = new Lenis({
    prevent: (node) => node.hasAttribute("data-lenis-prevent"),
  });

  _lenisRafCallback = (time) => lenis.raf(time * 1000);
  gsap.ticker.add(_lenisRafCallback);
  gsap.ticker.lagSmoothing(0);
  lenis.on("scroll", ScrollTrigger.update);

  window.__lenis = lenis;
  console.log("[Lenis] initialisé");
}

function waitForLoaderThenInitLenis() {
  if (window.innerWidth <= 991) return;

  if (window.__loaderDone) {
    initLenis();
    return;
  }

  const interval = setInterval(() => {
    if (
      window.__loaderDone || !document.querySelector('[data-loader="stage"]')
    ) {
      clearInterval(interval);
      initLenis();
    }
  }, 100);
}

waitForLoaderThenInitLenis();

// ============================================================
// DATA REVEAL SITE — reveal au scroll + parallaxe
// ============================================================
(function () {
  "use strict";

  // --- EFFET 1 — Reveal AU SCROLL ---

  function handleIntersect(entries, observer) {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.setAttribute("data-revealed", "true");
        observer.unobserve(entry.target);
      }
    });
  }

  function setupReveal() {
    // Cible : les éléments marqués data-reveal.
    const targets = document.querySelectorAll("[data-reveal]");
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(handleIntersect, {
      // 15% visible avant de déclencher : ni trop tôt (1px), ni trop tard (100%).
      threshold: 0.15,
      // On attend que l'élément soit un peu remonté dans le viewport : rendu plus naturel.
      rootMargin: "0px 0px -10% 0px",
    });

    targets.forEach((el) => {
      // On active l'état caché AVANT d'observer.
      el.setAttribute("data-reveal-init", "");
      observer.observe(el);
    });
  }

  // --- EFFET 2 — Parallaxe de fond, RELATIVE à la position de la section ---

  let ticking = false;

  function applyParallax() {
    const layers = document.querySelectorAll("[data-parallax]");

    layers.forEach((el) => {
      // On se base sur la position de la SECTION parente à l'écran, pas sur
      // le scroll absolu. Ainsi le décalage reste borné à la traversée de la section.
      const section = el.closest("section, header");
      if (!section) return;

      const rect = section.getBoundingClientRect();

      // Position du centre de la section par rapport au centre du viewport.
      const viewportCenter = window.innerHeight / 2;
      const sectionCenter = rect.top + rect.height / 2;
      const distanceFromCenter = sectionCenter - viewportCenter;

      // Intensité. 0.15 = subtil. Facteur négatif = fond à contre-sens du scroll.
      const speed = parseFloat(el.getAttribute("data-parallax-speed")) || 0.15;
      const offset = distanceFromCenter * speed * -1;

      el.style.transform = `translate3d(0, ${offset}px, 0)`;
    });

    ticking = false;
  }

  function onScroll() {
    if (!ticking) {
      window.requestAnimationFrame(applyParallax);
      ticking = true;
    }
  }

  function setupParallax() {
    const layers = document.querySelectorAll("[data-parallax]");
    if (layers.length === 0) return;

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    // Calcul initial (page déjà scrollée au chargement).
    onScroll();
  }

  // --- Point d'entrée unique ---
  function init() {
    setupReveal(); // reveal au scroll
    setupParallax(); // flottement au scroll
  }

  window.__reveal = { init, applyParallax, setupReveal, setupParallax };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

// ============================================================
// APPROACH SCROLL SECTION — reveal empilé + nav ancres + fade en fin de rail
// ============================================================
(function () {
  "use strict";

  const SELECTORS = {
    scroll:     "[data-approach-scroll]",
    track:      "[data-approach-slides]",
    slide:      "[data-approach-slide]",
    anchor:     "[data-approach-anchor]",
    fade:       "[data-approach-fade]",
    fadeSplit:  "[data-approach-fade-split]",
  };

  const state = {
    scrollEl:        null,
    trackEl:         null,
    slides:          [],
    anchors:         [],
    fadeEls:         [],
    splitFadeItems:  [], // cache initial — peut être périmé si SplitType régénère le DOM
    targetProgress:  0,
    currentProgress: 0,
    rafId:           null,
  };

  // ─── Easing identique au design system ───────────────────────────────────
  function cubicBezier(t, p1x, p1y, p2x, p2y) {
    function sampleCurveX(t) {
      return ((1 - 3 * p2x + 3 * p1x) * t + (3 * p2x - 6 * p1x)) * t * t + 3 * p1x * t;
    }
    function sampleCurveY(t) {
      return ((1 - 3 * p2y + 3 * p1y) * t + (3 * p2y - 6 * p1y)) * t * t + 3 * p1y * t;
    }
    function solveCurveX(x) {
      let t2 = x;
      for (let i = 0; i < 8; i++) {
        const x2 = sampleCurveX(t2) - x;
        const d  = (3 * (1 - 3 * p2x + 3 * p1x) * t2 + 2 * (3 * p2x - 6 * p1x)) * t2 + 3 * p1x;
        if (Math.abs(d) < 1e-6) break;
        t2 -= x2 / d;
      }
      return t2;
    }
    return sampleCurveY(solveCurveX(t));
  }

  function isDesktop() {
    return window.innerWidth > 991;
  }

  function getScrollProgress() {
    const rect       = state.trackEl.getBoundingClientRect();
    const scrollable = state.trackEl.offsetHeight - window.innerHeight;
    if (scrollable <= 0) return 0;
    const progress = -rect.top / scrollable;
    return Math.min(Math.max(progress, 0), 1);
  }

  function render(progress) {
    const count     = state.slides.length;
    const scrollPos = progress * (count - 1);

    // ── Clip-path slides (desktop seulement) ────────────────────────────
    if (isDesktop()) {
      state.slides.forEach((slide, i) => {
        if (i === 0) {
          slide.style.clipPath = "inset(0% 0% 0% 0%)";
          return;
        }
        const reveal   = Math.min(Math.max(scrollPos - (i - 1), 0), 1);
        const topInset = (1 - reveal) * 100;
        slide.style.clipPath = `inset(${topInset}% 0% 0% 0%)`;
      });

      const activeIndex = Math.round(scrollPos);
      state.anchors.forEach((anchor, i) => {
        if (i === activeIndex) anchor.setAttribute("data-active", "");
        else                   anchor.removeAttribute("data-active");
      });
    }

    // ── Fade-out du sticky en fin de rail ────────────────────────────────
    if (state.fadeEls.length) {
      const FADE_START = 0.80; // ← configurable
      const FADE_END   = 0.98; // ← configurable
      const raw = (progress - FADE_START) / (FADE_END - FADE_START);
      const t   = Math.min(Math.max(raw, 0), 1);

      // Opacité globale du conteneur (label, anchors, etc.)
      const easedGlobal = cubicBezier(t, 0.16, 1, 0.3, 1);
      state.fadeEls.forEach((el) => {
        el.style.opacity = String(1 - easedGlobal);
      });

      // ── Recollecte live les [data-split-item] ───────────────────────────
      // SplitType peut régénérer le DOM après init() (fonts async, resize…).
      // Si on garde le cache initial et que les nœuds ont été remplacés,
      // les styles sont écrits sur des éléments détachés → aucun effet visible.
      // La recollecte à chaque render() est négligeable en perf (querySelectorAll
      // sur un seul host léger) et garantit que l'animation est toujours
      // bidirectionnelle (descente ET remontée).
      const splitHost  = state.scrollEl.querySelector(SELECTORS.fadeSplit);
      const liveItems  = splitHost
        ? Array.from(splitHost.querySelectorAll("[data-split-item]"))
        : state.splitFadeItems; // fallback sur le cache si le host a disparu

      // Mots du H2 : fade par mot, index inversé
      // (dernier mot disparaît en premier, symétrique à l'entrée)
      if (liveItems.length) {
        const total   = liveItems.length;
        // STAGGER : étale les départs sur les 40 premiers % de la fenêtre
        const STAGGER = 0.4 / total;
        liveItems.forEach((item, i) => {
          // Index rebours : le dernier mot (index total-1) part en premier
          const revIdx    = total - 1 - i;
          const itemStart = revIdx * STAGGER;
          const itemT     = Math.min(Math.max((t - itemStart) / (1 - itemStart), 0), 1);
          const itemEased = cubicBezier(itemT, 0.16, 1, 0.3, 1);
          item.style.opacity = String(1 - itemEased);
        });
      }
    }
  }

  const LERP_FACTOR = 0.15;

  function loop() {
    state.currentProgress +=
      (state.targetProgress - state.currentProgress) * LERP_FACTOR;
    if (Math.abs(state.targetProgress - state.currentProgress) < 0.0008) {
      state.currentProgress = state.targetProgress;
      render(state.currentProgress);
      state.rafId = null;
      return;
    }
    render(state.currentProgress);
    state.rafId = requestAnimationFrame(loop);
  }

  function onScroll() {
    state.targetProgress = getScrollProgress();
    if (!state.rafId) {
      state.rafId = requestAnimationFrame(loop);
    }
  }

  function resetClip() {
    state.slides.forEach((slide) => {
      slide.style.clipPath = "";
      slide.style.removeProperty("--z");
    });
  }

  function handleResize() {
    if (isDesktop()) {
      state.slides.forEach((slide, i) => {
        slide.style.setProperty("--z", String(i + 1));
      });
      onScroll();
    } else {
      resetClip();
    }
  }

  function handleAnchorClick(event) {
    const anchor = event.currentTarget;
    const index  = state.anchors.indexOf(anchor);
    if (index === -1) return;
    const count          = state.slides.length;
    const scrollable     = state.trackEl.offsetHeight - window.innerHeight;
    const trackTop       = state.trackEl.getBoundingClientRect().top + window.scrollY;
    const targetProgress = count > 1 ? index / (count - 1) : 0;
    const targetY        = trackTop + targetProgress * scrollable;
    window.scrollTo({ top: targetY, behavior: "smooth" });
  }

  function init() {
    state.scrollEl = document.querySelector(SELECTORS.scroll);
    if (!state.scrollEl) return;

    state.trackEl = state.scrollEl.querySelector(SELECTORS.track);
    if (!state.trackEl) return;

    state.slides = Array.from(state.trackEl.querySelectorAll(SELECTORS.slide));
    if (state.slides.length === 0) return;

    state.anchors = Array.from(state.scrollEl.querySelectorAll(SELECTORS.anchor));
    state.fadeEls = Array.from(state.scrollEl.querySelectorAll(SELECTORS.fade));

    // Cache initial des [data-split-item] — utilisé comme fallback uniquement
    // si le host [data-approach-fade-split] venait à disparaître du DOM.
    // En pratique, render() recollecte toujours en live pour rester synchrone
    // avec les régénérations éventuelles de SplitType.
    const splitHost = state.scrollEl.querySelector(SELECTORS.fadeSplit);
    state.splitFadeItems = splitHost
      ? Array.from(splitHost.querySelectorAll("[data-split-item]"))
      : [];

    if (isDesktop()) {
      state.slides.forEach((slide, i) => {
        slide.style.setProperty("--z", String(i + 1));
      });
      state.anchors.forEach((anchor) => {
        anchor.addEventListener("click", handleAnchorClick);
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", handleResize, { passive: true });
    onScroll();
  }

  // API publique pour debug console
  window.__approach = { render, getScrollProgress, handleAnchorClick, state, cubicBezier };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

// ============================================================
// FAQ ACCORDION — exclusif (une seule ouverte), Collection List
// ============================================================
// Deux modes, choisis automatiquement par item :
//  • MODE WEBFLOW (item = composant Dropdown .w-dropdown) : Webflow est le
//    SEUL maître de l'état (clic, exclusivité, IX2). Le JS ne fait que
//    recopier son état (aria-expanded du toggle) dans data-faq-open,
//    qui pilote l'animation CSS. Il ne toggle jamais lui-même.
//  • MODE JS (item = simples Div Blocks) : le JS gère tout.
// Ne jamais faire piloter le même item par les deux.
(function () {
    "use strict";
    const OPEN_FIRST_ON_LOAD = true;  // premier item ouvert au chargement
    const WF_READY_MAX_FRAMES = 60;   // attente max de l'init des dropdowns Webflow
    const SELECTORS = {
        list: "[data-faq-list]",
        item: "[data-faq-item]",
        question: "[data-faq-question]",
        answer: "[data-faq-answer]",
        arrow: "[data-faq-arrow]",
        wfToggle: ".w-dropdown-toggle",
    };
    const OPEN_ATTR = "data-faq-open";
    const WF_DATA_KEY = ".w-dropdown"; // clé jQuery.data posée par Webflow à l'init
    const isWebflowItem = (item) => item.classList.contains("w-dropdown");
    // Pose le hook de style sur l'enfant direct de la réponse (celui qui porte
    // overflow:hidden). Évite un attribut de plus à placer à la main dans Webflow.
    function tagAnswerInner(item) {
        const answer = item.querySelector(SELECTORS.answer);
        if (!answer)
            return;
        const inner = answer.firstElementChild;
        if (inner)
            inner.setAttribute("data-faq-answer-inner", "");
    }
    // ---------- MODE WEBFLOW ----------
    // Recopie l'état Webflow → data-faq-open. aria-expanded est mis à jour par
    // Webflow immédiatement à l'ouverture comme à la fermeture (avant IX2).
    function syncFromWebflow(item) {
        const toggle = item.querySelector(SELECTORS.wfToggle);
        const open = !!toggle && toggle.getAttribute("aria-expanded") === "true";
        item.setAttribute(OPEN_ATTR, open ? "true" : "false");
    }
    // Couvre tous les cas de fermeture Webflow : clic sur l'item, ouverture
    // d'un autre dropdown, clic en dehors.
    function observeWebflow(item) {
        const toggle = item.querySelector(SELECTORS.wfToggle);
        if (!toggle)
            return;
        new MutationObserver(() => syncFromWebflow(item))
            .observe(toggle, { attributes: true, attributeFilter: ["aria-expanded"] });
    }
    // Ouvre via le handler clavier natif de Webflow (Entrée sur le toggle) :
    // dropdown, IX2 et data-faq-open passent tous à "ouvert" ensemble.
    function openViaWebflow(item) {
        const $ = window.jQuery;
        const toggle = item.querySelector(SELECTORS.wfToggle);
        if (!$ || !toggle || toggle.getAttribute("aria-expanded") === "true")
            return;
        $(toggle).trigger($.Event("keydown", { keyCode: 13 }));
    }
    // ---------- MODE JS ----------
    function setOpenJs(item, open) {
        item.setAttribute(OPEN_ATTR, open ? "true" : "false");
        const question = item.querySelector(SELECTORS.question);
        const answer = item.querySelector(SELECTORS.answer);
        if (question)
            question.setAttribute("aria-expanded", open ? "true" : "false");
        if (answer)
            answer.toggleAttribute("inert", !open);
    }
    function setupA11yJs(item, index) {
        const question = item.querySelector(SELECTORS.question);
        const answer = item.querySelector(SELECTORS.answer);
        if (!question || !answer)
            return;
        if (!answer.id)
            answer.id = "faq-answer-" + index + "-" + Math.random().toString(36).slice(2, 7);
        question.setAttribute("role", "button");
        question.setAttribute("tabindex", "0");
        question.setAttribute("aria-controls", answer.id);
    }
    // Exclusivité limitée aux items JS (Webflow gère la sienne nativement).
    function toggleItemJs(list, item) {
        const isOpen = item.getAttribute(OPEN_ATTR) === "true";
        list.querySelectorAll(SELECTORS.item).forEach((other) => {
            if (other !== item && !isWebflowItem(other))
                setOpenJs(other, false);
        });
        setOpenJs(item, !isOpen);
    }
    function getJsItemFromEvent(list, event) {
        const question = event.target.closest(SELECTORS.question);
        if (!question)
            return null;
        const item = question.closest(SELECTORS.item);
        if (!item || !list.contains(item) || isWebflowItem(item))
            return null; // items Webflow : on ne touche à rien
        return item;
    }
    function bindJsEvents(list) {
        list.addEventListener("click", (event) => {
            const item = getJsItemFromEvent(list, event);
            if (item)
                toggleItemJs(list, item);
        });
        list.addEventListener("keydown", (event) => {
            if (event.key !== "Enter" && event.key !== " ")
                return;
            const item = getJsItemFromEvent(list, event);
            if (!item)
                return;
            event.preventDefault();
            toggleItemJs(list, item);
        });
    }
    // ---------- INIT ----------
    function initList(list) {
        const items = list.querySelectorAll(SELECTORS.item);
        items.forEach((item, index) => {
            tagAnswerInner(item);
            if (isWebflowItem(item)) {
                observeWebflow(item);
                syncFromWebflow(item);
            }
            else {
                setupA11yJs(item, index);
                setOpenJs(item, false);
            }
        });
        bindJsEvents(list);
        const first = items[0];
        if (OPEN_FIRST_ON_LOAD && first) {
            if (isWebflowItem(first))
                openViaWebflow(first);
            else
                setOpenJs(first, true);
        }
    }
    // Attend que Webflow ait initialisé ses dropdowns (sinon openViaWebflow
    // n'aurait aucun handler à déclencher).
    function whenDropdownsReady(lists, callback, frame = 0) {
        const $ = window.jQuery;
        const pending = [...lists].some((list) => [...list.querySelectorAll(SELECTORS.item)]
            .some((item) => isWebflowItem(item) && !($ && $.data(item, WF_DATA_KEY))));
        if (!pending || frame >= WF_READY_MAX_FRAMES)
            return callback();
        requestAnimationFrame(() => whenDropdownsReady(lists, callback, frame + 1));
    }
    function init() {
        // GUARD : pas de FAQ sur cette page → on sort, rien ne tourne.
        const lists = document.querySelectorAll(SELECTORS.list);
        if (lists.length === 0)
            return;
        whenDropdownsReady(lists, () => lists.forEach(initList));
    }
    window.__faq = { openViaWebflow, syncFromWebflow, toggleItemJs, setOpenJs };
    window.Webflow = window.Webflow || [];
    window.Webflow.push(init);
})();

// ============================================================
// STRATEGIE — hover reveal image/paragraph (desktop only)
// ============================================================
(function () {
  "use strict";

  const SELECTORS = {
    list: "[data-strategie-list]",
    item: "[data-strategie-item]",
  };
  const ACTIVE_ATTR  = "data-strategie-active";
  const HOVERING_ATTR = "data-strategie-hovering";
  const DESKTOP_MIN  = 992;

  function isDesktop() {
    return window.innerWidth >= DESKTOP_MIN;
  }

  function initList(list) {
    const items = Array.from(list.querySelectorAll(SELECTORS.item));
    if (items.length === 0) return;

    // État interne : dernier item activé (premier par défaut)
    let lastActive = items[0];

    function setActive(item) {
      lastActive = item;
      items.forEach((el) => {
        if (el === item) {
          el.setAttribute(ACTIVE_ATTR, "");
        } else {
          el.removeAttribute(ACTIVE_ATTR);
        }
      });
    }

    // Pose l'état initial côté JS (le CSS le gère déjà via :first-child,
    // mais le JS doit connaître lastActive pour le maintenir au mouseleave)
    setActive(items[0]);

    list.addEventListener("mouseover", (event) => {
      if (!isDesktop()) return;
      const item = event.target.closest(SELECTORS.item);
      if (!item || !list.contains(item)) return;
      list.setAttribute(HOVERING_ATTR, "");
      setActive(item);
    });

    list.addEventListener("mouseleave", () => {
      // On retire uniquement l'état "hovering" (atténuation des non-actifs),
      // mais on conserve l'attribut active sur le dernier item survolé.
      // La transition CSS (opacity, max-height) assure un retour progressif.
      list.removeAttribute(HOVERING_ATTR);
      // lastActive garde son data-strategie-active → pas de clearActive()
    });

    const variant = list.querySelector("[data-strategie-img]") ? "image" : "paragraph";
    console.log("[strategie] init —", items.length, "item(s) —", variant);

    return { list, items, setActive };
  }

  function init() {
    const lists = Array.from(document.querySelectorAll(SELECTORS.list));
    if (lists.length === 0) return;

    document.documentElement.classList.add("js-ready");

    const instances = lists.map(initList).filter(Boolean);
    window.__strategie = { instances, isDesktop };

    console.log("[strategie]", instances.length, "liste(s) initialisée(s)");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

// ============================================================
// PULSE DOTS — diffusion des halos à l'entrée dans le viewport
// ============================================================
(function () {
  "use strict";

  const SELECTORS = {
    dot: "[data-pulse]",
  };

  const REVEALED_ATTR = "data-pulse-revealed";

  const state = {
    dots: [],
    observer: null,
  };

  // Callback de l'IntersectionObserver : dès qu'un point est suffisamment
  // visible, on pose l'attribut qui déclenche la diffusion CSS, puis on
  // cesse de l'observer (l'effet ne joue qu'une fois).
  function handleIntersect(entries, observer) {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.setAttribute(REVEALED_ATTR, "");
      // ── NOUVEAU : révèle le numéro adjacent dans le même pulse_wrapper ──
    const wrapper = entry.target.closest(".pulse_wrapper");
    if (wrapper) {
      const num = wrapper.querySelector("[data-value-number]");
      if (num) num.setAttribute("data-number-revealed", "");
    }
      observer.unobserve(entry.target);
    });
  }

  function setupObserver() {
    state.observer = new IntersectionObserver(handleIntersect, {
      // 40% du point visible avant de déclencher : le point est bien
      // entré dans l'écran, la diffusion ne se lance pas trop tôt.
      threshold: 0.4,
      // On resserre un peu le bas du viewport pour un rendu plus naturel
      // (le point déclenche quand il est remonté, pas collé au bord bas).
      rootMargin: "0px 0px -10% 0px",
    });

    state.dots.forEach((dot) => state.observer.observe(dot));
  }

  // --- Point d'entrée unique ---
  function init() {
    // GUARD : aucun point sur cette page → on sort, rien ne tourne.
    state.dots = Array.from(document.querySelectorAll(SELECTORS.dot));
    if (state.dots.length === 0) return;

    console.log("[pulse] init —", state.dots.length, "point(s)");
    setupObserver();
  }

  window.__pulse = { init, handleIntersect, state };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

// ============================================================
// NEW PULSE DOTS 
// Déclenchement changer : data-pulse-trigger = scroll | hover | click dans la div
// ============================================================
(function () {
  "use strict";

  const WRAPPER   = ".jc-pulse";
  const HALO      = ".jc-pulse-halo";
  const DOT       = ".jc-pulse-dot";
  const REVEALED  = "data-pulse-revealed";
  const ACTIVE    = "data-pulse-active";

  // ── Helpers ──────────────────────────────────────────────

  function resetHalo(wrapper) {
    const halo = wrapper.querySelector(HALO);
    if (!halo) return;
    halo.style.animation = "none";
    void halo.offsetWidth;
    halo.style.animation = "";
  }

  // ── Modes ────────────────────────────────────────────────

  function initScroll(wrappers) {
    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.setAttribute(REVEALED, "");
          obs.unobserve(entry.target);
        });
      },
      { threshold: 0.5, rootMargin: "0px 0px -10% 0px" }
    );
    wrappers.forEach((w) => observer.observe(w));
  }

  function initHover(wrappers) {
    wrappers.forEach((wrapper) => {
      wrapper.addEventListener("mouseenter", () => {
        resetHalo(wrapper);
        wrapper.setAttribute(ACTIVE, "");
      });
      wrapper.addEventListener("mouseleave", () => {
        wrapper.removeAttribute(ACTIVE);
      });
    });
  }

  function initClick(wrappers) {
    wrappers.forEach((wrapper) => {
      wrapper.addEventListener("click", () => {
        if (wrapper.hasAttribute(ACTIVE)) return;
        resetHalo(wrapper);
        wrapper.setAttribute(ACTIVE, "");
        setTimeout(() => wrapper.removeAttribute(ACTIVE), 1600);
      });
    });
  }

  // ── Init ─────────────────────────────────────────────────

  function init() {
    const all = Array.from(document.querySelectorAll(WRAPPER));
    if (all.length === 0) return;

    const groups = { scroll: [], hover: [], click: [] };

    all.forEach((w) => {
      const mode = w.getAttribute("data-pulse-trigger");
      if (groups[mode]) groups[mode].push(w);
    });

    if (groups.scroll.length) initScroll(groups.scroll);
    if (groups.hover.length)  initHover(groups.hover);
    if (groups.click.length)  initClick(groups.click);

    console.log("[jc-pulse] init —", all.length, "pulse(s)");
  }

  window.__jcPulse = { init };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();


// ============================================================
// ACTIFS CARDS HOVER (projet)
// ============================================================
(function () {
  function injectStyles() {
    const style = document.createElement("style");
    style.textContent = `
      [data-card="cta"] { display: none; }
      [data-card-cta="visible"] { display: flex !important; }
      [data-card="overlay"] { opacity: 0; transition: opacity 0.3s cubic-bezier(.22,1,.36,1); }
      [data-card-hover="true"] [data-card="overlay"] { opacity: 1; }
      @media (max-width: 991px) {
        [data-card-last="true"] [data-card="overlay"] { opacity: 0; }
        [data-card="overlay"] { opacity: 1; }
      }
      [data-card-last="true"] [data-card="link"] {
        pointer-events: none;
        cursor: default;
      }
      [data-card-pe-inactive="true"] {
        pointer-events: none;
        cursor: default;
      }
    `;
    document.head.appendChild(style);
  }

  function initList(list, withHover) {
    const items = Array.from(list.children);
    if (!items.length) return;

    const total = items.length;

    items.forEach(function (item, index) {
      const isLast = index === total - 1;
      const card = item.querySelector('[data-card="item"]');
      if (!card) return;

      if (isLast) {
        card.setAttribute("data-card-last", "true");
        const cta = card.querySelector('[data-card="cta"]');
        if (cta) cta.setAttribute("data-card-cta", "visible");
      } else if (withHover) {
        const overlay = card.querySelector('[data-card="overlay"]');
        if (!overlay) return;
        card.addEventListener("mouseenter", function () {
          card.setAttribute("data-card-hover", "true");
        });
        card.addEventListener("mouseleave", function () {
          card.removeAttribute("data-card-hover");
        });
      } else {
        card.setAttribute("data-card-pe-inactive", "true");
      }
    });
  }

  function init() {
    injectStyles();
    document.querySelectorAll('[data-cards-list="actifs"]').forEach(function (list) {
      initList(list, true);
    });
    document.querySelectorAll('[data-cards-list="actifs-pe"]').forEach(function (list) {
      initList(list, false);
    });
  }

  window.Webflow = window.Webflow || [];
  window.Webflow.push(init);
})();

// ============================================================
// SPLIT TEXT REVEAL — mot par mot ou ligne par ligne, au scroll
// ============================================================
(function () {
  "use strict";

  // ─── Direction du scroll ───────────────────────────────────────────────────
  let lastScrollY = window.scrollY;
  let scrollDirection = "down";

  window.addEventListener("scroll", () => {
    scrollDirection = window.scrollY < lastScrollY ? "up" : "down";
    lastScrollY = window.scrollY;
  }, { passive: true });

  const SELECTORS = {
    root: "[data-split-text]",
    mask: "[data-split-mask]",
    item: "[data-split-item]",
  };

  const DEFAULT_MODE = "word";

  function getOriginalText(el) {
    return el.hasAttribute("aria-label")
      ? el.getAttribute("aria-label")
      : el.textContent.trim();
  }

  function applyOptions(el) {
    const stagger = el.getAttribute("data-split-stagger");
    if (stagger) el.style.setProperty("--split-stagger", `${stagger}ms`);
    const duration = el.getAttribute("data-split-duration");
    if (duration) el.style.setProperty("--split-duration", `${duration}ms`);
  }

  function makeItem(text, index) {
    const mask = document.createElement("span");
    mask.setAttribute("data-split-mask", "");
    mask.setAttribute("aria-hidden", "true");
    const item = document.createElement("span");
    item.setAttribute("data-split-item", "");
    item.style.setProperty("--split-index", index);
    item.textContent = text;
    mask.appendChild(item);
    return mask;
  }

  function splitByWord(el) {
    const original = getOriginalText(el);
    el.setAttribute("aria-label", original);
    el.textContent = "";
    const words = original.split(/\s+/);
    words.forEach((word, i) => {
      el.appendChild(makeItem(word, i));
      if (i < words.length - 1) el.appendChild(document.createTextNode(" "));
    });
  }

  function measureLines(el, original) {
    el.textContent = "";
    const words = original.split(/\s+/);
    const probes = [];
    words.forEach((word, i) => {
      const span = document.createElement("span");
      span.textContent = word;
      el.appendChild(span);
      probes.push(span);
      if (i < words.length - 1) el.appendChild(document.createTextNode(" "));
    });
    const groups = [];
    let currentTop = null;
    probes.forEach((span) => {
      const top = Math.round(span.getBoundingClientRect().top);
      if (currentTop === null || top !== currentTop) groups.push([]);
      groups[groups.length - 1].push(span.textContent);
      currentTop = top;
    });
    return groups;
  }

  function splitByLine(el) {
    const original = getOriginalText(el);
    el.setAttribute("aria-label", original);
    const groups = measureLines(el, original);
    el.textContent = "";
    groups.forEach((wordsInLine, i) => {
      el.appendChild(makeItem(wordsInLine.join(" "), i));
    });
  }

  function splitEl(el) {
    const mode = el.getAttribute("data-split-text") || DEFAULT_MODE;
    if (mode === "line") splitByLine(el);
    else splitByWord(el);
  }

  let resizeTimer;
  function handleResize(lineTargets) {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      lineTargets.forEach(splitByLine);
    }, 150);
  }

  function handleIntersect(entries) {
    entries.forEach((entry) => {
      const el = entry.target;
      const items = el.querySelectorAll("[data-split-item]");
      const total = items.length;

      if (entry.isIntersecting) {
        // Apparition : reset les delays inline → CSS --split-index reprend le relais
        items.forEach((item) => {
          item.style.transitionDelay = "";
        });
        el.setAttribute("data-split-revealed", "");
      } else {
        // Disparition uniquement au scroll vers le haut
        // (vers le bas : l'élément reste visible, on le laisse sortir naturellement)
        if (scrollDirection !== "up") return;

        const staggerMs = parseFloat(
          getComputedStyle(el).getPropertyValue("--split-stagger") || "40"
        );

        // Delays inversés : le dernier mot part en premier
        items.forEach((item, i) => {
          const reverseIndex = total - 1 - i;
          item.style.transitionDelay = `${reverseIndex * staggerMs}ms`;
        });

        el.removeAttribute("data-split-revealed");

        // Nettoyage des delays inline après fin de transition
        const totalDuration = 800 + total * staggerMs;
        setTimeout(() => {
          items.forEach((item) => {
            item.style.transitionDelay = "";
          });
        }, totalDuration);
      }
    });
  }

  function setupObserver(targets) {
    const observer = new IntersectionObserver(handleIntersect, {
      threshold: 0.05,
      rootMargin: "-20% 0px -20% 0px",
    });
    targets.forEach((el) => observer.observe(el));
  }

  function init() {
    const targets = document.querySelectorAll(SELECTORS.root);
    if (targets.length === 0) return;

    const lineTargets = [];
    targets.forEach((el) => {
      if (el.hasAttribute("data-reveal")) {
        console.warn(
          "[split-text] élément avec data-reveal ET data-split-text en même temps — combo non supporté, retire l'un des deux",
          el,
        );
      }
      applyOptions(el);
      if ((el.getAttribute("data-split-text") || DEFAULT_MODE) === "line") {
        lineTargets.push(el);
      }
    });

    const fontsReady = document.fonts?.ready ?? Promise.resolve();

    fontsReady.then(() => {
      console.log("[split-text] init —", targets.length, "élément(s)");
      targets.forEach((el) => {
        splitEl(el);
        el.setAttribute("data-split-init", "");
      });
      setupObserver(targets);
      if (lineTargets.length) {
        window.addEventListener("resize", () => handleResize(lineTargets));
      }
    });
  }

  window.__splitText = { init, splitByWord, splitByLine };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

/* ===================================================================
   JOCONDE — Loader d'intro
   Choisir le variant ici :
   true  = variant merge (4 logos + "deviennent" + Joconde)
   false = variant standard (logo Joconde seul, pause-reverse)
=================================================================== */
(function () {
  var USE_MERGE_VARIANT = true; /* ← changer ici */

  if (!document.querySelector('[data-loader="headline"]')) return;
  document.body.classList.add("loader-injected");

  /* -----------------------------------------------------------------
     CONFIG
  ----------------------------------------------------------------- */
  var LOTTIE_SRC =
    //"https://cdn.prod.website-files.com/6a3a9e51a51e414c79bcea85/6a73069f4bc6f0bc6f83a215_LOGO%20IN%20-%20FILL%20%20%20STROKES.lottie";
    "https://cdn.prod.website-files.com/6a3a9e51a51e414c79bcea85/6abf70a44edfe3a776fce000_JOCONDE.lottie";
  var DRAW_END_FRAME          = 70;
  var DRAW_SPEED              = 0.85;
  var SAFETY_MS               = 9000;
  var MARK_SCALE              = 2;

  var PAUSE_REVERSE_HOLD_MS   = 400;
  var PAUSE_REVERSE_SPEED     = 1.3;
  var PAUSE_REVERSE_FADE_DUR  = 0.6;
  var PAUSE_REVERSE_FADE_EASE = "power2.inOut";

  /* Merge : durée du hold après la fin du draw avant fade out */
  var MERGE_HOLD_MS  = 600;
  var MERGE_FADE_DUR = 0.7;

  /* Décalage vertical de "deviennent" vers le logo Joconde (px) */
  var DEVIENNENT_OFFSET        = 6;
  var DEVIENNENT_OFFSET_MOBILE = 4;

  /* -----------------------------------------------------------------
     LOGOS DU VARIANT MERGE
  ----------------------------------------------------------------- */
  var MERGE_LOGOS = [
    {
      url: "https://cdn.prod.website-files.com/6a3a9e51a51e414c79bcea85/6aab989361e5bde4091a5fb0_0bfc347bf6b5f26f3309a7974f103ec1_kerria.svg",
      alt: "Kerria",
      style: "height:34px;width:auto;",
    },
    {
      url: "https://cdn.prod.website-files.com/6a3a9e51a51e414c79bcea85/6aab989261e5bde4091a5f64_jerikho.svg",
      alt: "Jerikho IM",
      style: "height:34px;width:auto;",
    },
    {
      url: "https://cdn.prod.website-files.com/6a3a9e51a51e414c79bcea85/6aab9892c769a52e90cc515f_mineral.svg",
      alt: "Mineral",
      style: "height:34px;width:auto;",
    },
    {
      url: "https://cdn.prod.website-files.com/6a3a9e51a51e414c79bcea85/6aba2708b4ebeb080baea424_bbe894ca2525752e0f111398272b8935_arioka-soon.svg",
      alt: "Arioka",
      style: "height:34px;width:auto;",
    },
  ];

  /* -----------------------------------------------------------------
     INJECTION HTML
  ----------------------------------------------------------------- */
  var stageHTML = '<div data-loader="stage" aria-hidden="true"></div>';

  var markHTML = USE_MERGE_VARIANT
    ? '<div data-loader="mark" role="presentation" aria-hidden="true">' +
        '<div data-loader="merge-scene">' +
          '<div data-loader="logos-block">' +
            '<div data-loader="logos-grid">' +
              '<div data-loader="logos-row">' +
                '<img src="' + MERGE_LOGOS[0].url + '" alt="' + MERGE_LOGOS[0].alt + '" style="' + MERGE_LOGOS[0].style + '" />' +
                '<img src="' + MERGE_LOGOS[1].url + '" alt="' + MERGE_LOGOS[1].alt + '" style="' + MERGE_LOGOS[1].style + '" />' +
              '</div>' +
              '<div data-loader="logos-row">' +
                '<img src="' + MERGE_LOGOS[2].url + '" alt="' + MERGE_LOGOS[2].alt + '" style="' + MERGE_LOGOS[2].style + '" />' +
                '<img src="' + MERGE_LOGOS[3].url + '" alt="' + MERGE_LOGOS[3].alt + '" style="' + MERGE_LOGOS[3].style + '" />' +
              '</div>' +
            '</div>' +
            '<p data-loader="deviennent">deviennent</p>' +
          '</div>' +
          '<div data-loader="canvas-frame"><canvas data-loader="canvas"></canvas></div>' +
        '</div>' +
      '</div>'
    : '<div data-loader="mark" role="presentation" aria-hidden="true">' +
        '<div data-loader="canvas-frame"><canvas data-loader="canvas"></canvas></div>' +
      '</div>';

  document.body.insertAdjacentHTML("afterbegin", stageHTML + markHTML);

  /* -----------------------------------------------------------------
     STYLES INJECTÉS
  ----------------------------------------------------------------- */
  var styleEl = document.createElement("style");
  styleEl.textContent = [
    '[data-loader="stage"]{',
    '  position:fixed;inset:0;z-index:9998;background:#EFE9DF;',
    '}',
    '[data-loader="mark"]{',
    '  position:fixed;inset:0;z-index:9999;',
    '  display:flex;align-items:center;justify-content:center;',
    '  pointer-events:none;',
    '}',

    /* ---- MERGE SCENE ---- */
    '[data-loader="merge-scene"]{',
    '  position:relative;',
    '  display:flex;flex-direction:column;align-items:center;',
    '  gap:0;width:100%;max-width:860px;padding:0 24px;box-sizing:border-box;',
    '}',

    '[data-loader="logos-block"]{',
    '  display:flex;flex-direction:column;align-items:center;gap:0;',
    '  width:100%;position:relative;z-index:1;',
    '  transform:translateY(-12vh);',
    '}',

    '[data-loader="logos-grid"]{',
    '  display:flex;flex-direction:row;',
    '  gap:clamp(24px,4vw,59px);',
    '  width:100%;max-width:786px;',
    '  align-items:flex-start;justify-content:center;',
    '  margin-bottom:70px;',
    '}',
    '[data-loader="logos-row"]{display:contents;}',

    /* top (et non transform) : GSAP anime déjà le y de cet élément */
    '[data-loader="deviennent"]{',
    '  margin:0;position:relative;top:' + DEVIENNENT_OFFSET + 'px;',
    '  font-family:"Manrope",sans-serif;',
    '  font-size:18px;font-weight:400;',
    '  color:#0e0000;letter-spacing:0;',
    '  opacity:0;transform:translateY(12px);',
    '}',

    '[data-loader="logos-grid"] img{',
    '  object-fit:contain;display:block;opacity:0;',
    '}',

    /* Canvas-frame standard : centré par le mark flex */
    '[data-loader="canvas-frame"]{',
    '  display:flex;align-items:center;justify-content:center;',
    '}',

    /* Canvas-frame merge : absolute décalé vers le bas */
    '[data-loader="merge-scene"] [data-loader="canvas-frame"]{',
    '  position:absolute;top:50%;left:50%;',
    '  transform:translate(-50%, -30%);',
    '  z-index:0;pointer-events:none;',
    '}',

    '[data-loader="canvas"]{display:block;opacity:0;}',

    '[data-loader="merge-scene"] [data-loader="canvas"]{',
    '  width:min(50vw,500px)!important;height:min(50vw,500px)!important;',
    '}',

    /* ---- MOBILE ---- */
    '@media(max-width:599px){',
    '  [data-loader="logos-grid"]{flex-direction:column;align-items:center;gap:32px;margin-bottom:40px;}',
    '  [data-loader="logos-row"]{display:flex;flex-direction:row;gap:46px;align-items:center;}',
    '  [data-loader="logos-row"]:first-child img{height:26px!important;width:auto;}',
    '  [data-loader="logos-row"]:last-child img{height:26px!important;width:auto;}',
    '  [data-loader="deviennent"]{font-size:16px;top:' + DEVIENNENT_OFFSET_MOBILE + 'px;}',
    '  [data-loader="merge-scene"] [data-loader="canvas"]{width:75vw!important;height:75vw!important;}',
    '}',
  ].join('\n');
  document.head.appendChild(styleEl);

  /* -----------------------------------------------------------------
     RÉFÉRENCES DOM
  ----------------------------------------------------------------- */
  var stage  = document.querySelector('[data-loader="stage"]');
  var mark   = document.querySelector('[data-loader="mark"]');
  var canvas = document.querySelector('[data-loader="canvas"]');
  if (!stage || !canvas) return;

  var body        = document.body;
  var STORAGE_KEY = "jocondeLoaderShown";
  var alreadySeen = false;
  try { alreadySeen = sessionStorage.getItem(STORAGE_KEY) === "1"; } catch (e) {}

  var reduceMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var dotLottie = null;

  /* --- Éléments du hero --- */
  var eyebrowEl   = document.querySelector('[data-loader="eyebrow"]');
  var h1El        = document.querySelector('[data-loader="headline"]');
  var dividerEl   = document.querySelector('[data-loader="divider"]');
  var buttonGrpEl = document.querySelector('[data-loader="cta"]');
  var paraWrapEl  = document.querySelector('[data-loader="paragraph"]');
  var revealBlurEls = [buttonGrpEl, paraWrapEl].filter(Boolean);
  var navLinkEls  = Array.prototype.slice.call(
    document.querySelectorAll('[data-loader="nav-link"]')
  );
  var heroImg    = document.querySelector(".full-bg-img");
  var wordInners = [];

  if (h1El) {
    var words = h1El.textContent.trim().split(/\s+/);
    h1El.innerHTML = words
      .map(function (w) {
        return '<span class="word-mask"><span class="word-inner">' + w + "</span></span>";
      })
      .join(" ");
    wordInners = Array.prototype.slice.call(h1El.querySelectorAll(".word-inner"));
  }

  /* -----------------------------------------------------------------
     UTILITAIRES
  ----------------------------------------------------------------- */
  function hideHeroForIntro() {
    if (eyebrowEl) {
      eyebrowEl.style.opacity   = "0";
      eyebrowEl.style.transform = "translateY(20px)";
    }
    wordInners.forEach(function (el) { el.style.transform = "translateY(115%)"; });
    if (dividerEl) {
      dividerEl.style.transform       = "scaleX(0)";
      dividerEl.style.transformOrigin = "left center";
    }
    revealBlurEls.forEach(function (el) {
      el.style.opacity   = "0";
      el.style.filter    = "blur(14px)";
      el.style.transform = "translateY(14px)";
    });
    navLinkEls.forEach(function (el) {
      el.style.opacity   = "0";
      el.style.transform = "translateY(16px)";
    });
  }

  function setHeroVisibleInstant() {
    if (eyebrowEl) { eyebrowEl.style.opacity = ""; eyebrowEl.style.transform = ""; }
    wordInners.forEach(function (el) { el.style.transform = ""; });
    if (dividerEl) dividerEl.style.transform = "";
    revealBlurEls.forEach(function (el) {
      el.style.opacity = ""; el.style.filter = ""; el.style.transform = "";
    });
    navLinkEls.forEach(function (el) { el.style.opacity = ""; el.style.transform = ""; });
  }

  function hideLoaderElements() {
    stage.style.display = "none";
    mark.style.display  = "none";
  }

  function revealHeroInstant() {
    hideLoaderElements();
    setHeroVisibleInstant();
    window.__loaderDone = true;
  }

  if (alreadySeen || typeof gsap === "undefined") {
    revealHeroInstant();
    return;
  }

  hideHeroForIntro();
  body.classList.add("is-locked");

  function preloadHeroImage(timeout) {
    return new Promise(function (resolve) {
      var img  = document.querySelector(".full-bg-img");
      var done = false;
      var finish = function () { if (!done) { done = true; resolve(); } };
      if (img && img.complete) { finish(); return; }
      if (img) {
        img.addEventListener("load",  finish, { once: true });
        img.addEventListener("error", finish, { once: true });
      }
      setTimeout(finish, timeout);
    });
  }

  /* -----------------------------------------------------------------
     REVEAL HERO
  ----------------------------------------------------------------- */
  function revealHero(skipImageZoom) {
    if (!skipImageZoom && heroImg) {
      gsap.to(heroImg, { scale: 1, duration: 1.6, ease: "power2.out" });
    }
    var heroTl = gsap.timeline();
    if (eyebrowEl) {
      heroTl.to(eyebrowEl, { opacity: 1, y: 0, duration: 0.9, ease: "power2.out" }, 0);
    }
    if (navLinkEls.length) {
      heroTl.to(navLinkEls, {
        opacity: 1, y: 0, duration: 0.8, ease: "power2.out", stagger: 0.08,
      }, 0);
    }
    if (wordInners.length) {
      heroTl.to(wordInners, {
        y: "0%", duration: 1.1, ease: "power4.out", stagger: 0.12,
      }, 0.15);
    }
    if (dividerEl) {
      heroTl.to(dividerEl, { scaleX: 1, duration: 1.1, ease: "power3.inOut" }, 0.75);
    }
    if (revealBlurEls.length) {
      heroTl.to(revealBlurEls, {
        opacity: 1, filter: "blur(0px)", y: 0,
        duration: 1.0, ease: "power2.out", stagger: 0.18,
      }, 1.05);
    }
  }

  function finishLoader() {
    body.classList.remove("is-locked");
    hideLoaderElements();
    try { sessionStorage.setItem(STORAGE_KEY, "1"); } catch (e) {}
    if (dotLottie) { try { dotLottie.destroy(); } catch (e) {} }
    window.__loaderDone = true;
  }

  /* -----------------------------------------------------------------
     SORTIE STANDARD : pause → reverse → fade
  ----------------------------------------------------------------- */
  function exitLoaderReverse() {
    if (reduceMotion || !dotLottie) {
      gsap.timeline({ onComplete: function () { finishLoader(); revealHero(true); } })
        .to(mark,  { opacity: 0, duration: 0.3 }, 0)
        .to(stage, { opacity: 0, duration: 0.3 }, 0);
      return;
    }
    dotLottie.setSpeed(PAUSE_REVERSE_SPEED);
    dotLottie.setMode("reverse");
    dotLottie.play();
    dotLottie.addEventListener("complete", function onRev() {
      dotLottie.removeEventListener("complete", onRev);
      gsap.timeline({ onComplete: function () { finishLoader(); revealHero(true); } })
        .to(mark,  { opacity: 0, duration: PAUSE_REVERSE_FADE_DUR, ease: PAUSE_REVERSE_FADE_EASE }, 0)
        .to(stage, { opacity: 0, duration: PAUSE_REVERSE_FADE_DUR, ease: PAUSE_REVERSE_FADE_EASE }, 0);
    });
  }

  /* -----------------------------------------------------------------
     SORTIE MERGE : fade out direct (pas de reverse)
  ----------------------------------------------------------------- */
  function exitLoaderFade() {
    gsap.timeline({ onComplete: function () { finishLoader(); revealHero(true); } })
      .to(mark,  { opacity: 0, duration: MERGE_FADE_DUR, ease: "power2.inOut" }, 0)
      .to(stage, { opacity: 0, duration: MERGE_FADE_DUR, ease: "power2.inOut" }, 0);
  }

  var exited = false;
  function triggerExit() {
    if (exited) return;
    exited = true;
    clearTimeout(safetyId);
    if (USE_MERGE_VARIANT) {
      exitLoaderFade();
    } else {
      exitLoaderReverse();
    }
  }
  var safetyId = setTimeout(triggerExit, SAFETY_MS);

  /* -----------------------------------------------------------------
     CHARGEMENT LOTTIE + REVEAL SCÈNE
  ----------------------------------------------------------------- */
  import("https://cdn.jsdelivr.net/npm/@lottiefiles/dotlottie-web/+esm")
    .then(function (mod) {

      dotLottie = new mod.DotLottie({
        canvas:       canvas,
        src:          LOTTIE_SRC,
        autoplay:     false,
        loop:         false,
        segment:      [0, DRAW_END_FRAME],
        speed:        DRAW_SPEED,
        renderConfig: { autoResize: true },
      });

      dotLottie.addEventListener("loadError", triggerExit);

      dotLottie.addEventListener("load", function onLoad() {
        dotLottie.removeEventListener("load", onLoad);

        preloadHeroImage(2500).then(function () {
          if (reduceMotion) {
            dotLottie.setFrame(DRAW_END_FRAME);
            setTimeout(triggerExit, 300);
            return;
          }

          if (USE_MERGE_VARIANT) {
            /* --------------------------------------------------
               REVEAL MERGE
               1. Logos stagger fade-up
               2. "deviennent" fade-up
               3. Canvas fade in + Lottie joue (draw)
               4. Fin draw → hold MERGE_HOLD_MS → fade out tout
            -------------------------------------------------- */
            var devientEl = document.querySelector('[data-loader="deviennent"]');
            var logoImgs  = Array.prototype.slice.call(
              document.querySelectorAll('[data-loader="logos-grid"] img')
            );
            gsap.set(logoImgs, { opacity: 0, y: 10 });
            if (devientEl) gsap.set(devientEl, { opacity: 0, y: 12 });
            gsap.set(canvas, { scale: MARK_SCALE, transformOrigin: "50% 50%" });

            gsap.timeline({
              onComplete: function () {
                /* Lance le draw Lottie */
                dotLottie.addEventListener("complete", function onComplete() {
                  dotLottie.removeEventListener("complete", onComplete);
                  /* Hold puis fade out direct */
                  setTimeout(triggerExit, MERGE_HOLD_MS);
                });
                dotLottie.play();
              },
            })
            .to(logoImgs, {
              opacity: 1, y: 0,
              duration: 0.8, ease: "power3.out", stagger: 0.18,
            }, 0)
            .to(devientEl || [], {
              opacity: 1, y: 0,
              duration: 0.6, ease: "power3.out",
            }, 1.1)
            .to(canvas, {
              opacity: 1,
              duration: 0.6, ease: "power2.out",
            }, 1.6);

          } else {
            /* --------------------------------------------------
               VARIANT STANDARD : draw → pause → reverse → exit
            -------------------------------------------------- */
            gsap.set(canvas, { scale: MARK_SCALE, transformOrigin: "50% 50%" });
            dotLottie.addEventListener("complete", function onComplete() {
              dotLottie.removeEventListener("complete", onComplete);
              setTimeout(triggerExit, PAUSE_REVERSE_HOLD_MS);
            });
            dotLottie.play();
          }
        });
      });
    })
    .catch(triggerExit);
})();

// ============================================================
// ACTIFS IMAGES ACQUISITION
// ============================================================
(function () {
  const lists = document.querySelectorAll("[data-img-cycle]");
  if (!lists.length) return;

  lists.forEach((list) => {
    const pattern = list
      .getAttribute("data-img-cycle")
      .split(","); // ["medium", "", "small", "small", ""]

    Array.from(list.children).forEach((item, index) => {
      if (index >= pattern.length) return; // au-delà du schéma → rien

      const cls = pattern[index].trim();
      if (!cls) return; // case vide → rien

      const img = item.querySelector('[data-img-cycle="item"]');
      if (!img) return;

      img.classList.add(cls);
    });
  });
})();

// ============================================================
// COUNTER CHIFFRES
// ============================================================
function initCounters() {
  const DURATION = 1600; // ← était 700
  const ease = t => 1 - Math.pow(1 - t, 3);

  function animateTo(el, target) {
    const from = parseInt(el.textContent.replace(/\s/g, '')) || 0;
    if (from === target) return;
    const t0 = performance.now();
    (function step(now) {
      const p = Math.min((now - t0) / DURATION, 1);
      el.textContent = Math.round(from + (target - from) * ease(p));
      if (p < 1) requestAnimationFrame(step);
    })(performance.now());
  }

  const observer = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      animateTo(e.target, parseInt(e.target.dataset.count));
      observer.unobserve(e.target);
    });
  }, { threshold: 0.7 }); // ← était 0.2

  document.querySelectorAll('[data-count]').forEach(el => {
    el.dataset.count = parseInt(el.textContent.replace(/\s/g, '')) || 0;
    el.textContent = '0';
    observer.observe(el);
  });
}
initCounters();

// ============================================================
// PATTERN SVG — Révélation au scroll (section Notre approche)
// ============================================================

function initPatternReveal() {
  const svg = document.getElementById('chain-pattern');
  if (!svg) return;

  const paths = svg.querySelectorAll('path');
  if (!paths.length) return;

  // Mesure les longueurs et initialise stroke-dasharray/offset
  paths.forEach(p => {
    const len = p.getTotalLength();
    p.style.strokeDasharray = len;
    p.style.strokeDashoffset = len;
    p.style.fill = 'none';
    p.style.strokeWidth = p.getAttribute('stroke-width') || '0.5';
    // La couleur de stroke est déjà définie via les linearGradient du SVG original
    // Si tu veux une couleur fixe : p.style.stroke = '#A69579';
    p.style.willChange = 'stroke-dashoffset';
  });

  // Easing : ease-out-cubic
  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  let rafId = null;

  function updatePaths() {
    const section = svg.closest('section') || svg.closest('[data-value-canvas]')?.closest('section');
    if (!section) return;

    const rect = section.getBoundingClientRect();
    const vh = window.innerHeight;

    // Commence quand le haut de la section entre dans le viewport
    // Se termine quand le bas de la section sort
    const sectionH = rect.height;
    const scrolled = -rect.top; // pixels scrollés dans la section
    const totalRange = sectionH + vh;
    const progress = Math.max(0, Math.min(1, (scrolled + vh) / totalRange));

    paths.forEach((p, i) => {
      // Stagger léger entre les paths (les paths voisins se dessinent en décalé)
      const stagger = i * 0.012;
      const p2 = Math.max(0, Math.min(1, (progress - stagger) / (1 - stagger)));
      const eased = easeOutCubic(p2);
      const len = parseFloat(p.style.strokeDasharray);
      p.style.strokeDashoffset = len * (1 - eased);
    });
  }

  function onScroll() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      updatePaths();
      rafId = null;
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  // Lenis : si tu utilises GSAP ScrollTrigger, connecte aussi
  // gsap.ticker.add(updatePaths);

  updatePaths(); // init au chargement
}

initPatternReveal();
