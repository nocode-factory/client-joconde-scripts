// ============================================================
// PROFILE GATE — popup d'accès profil investisseur
// Déclenchement : présence de #profile-gate dans le DOM
// Debug console : window.__profileGate
// ============================================================
(function () {
  "use strict";

  // ── CONFIG ──────────────────────────────────────────────────────────────────
  const STORAGE_KEY = "user_profile";
  const EXPIRY_HOURS = 24; // ← durée de validité du profil
  const ALLOWED_PROFILES = ["institutional", "distributor"];
  const EXIT_URL = "/"; // ← redirection si fermeture sans profil
  const VIEW_DECLARATION = "declaration";
  const VIEW_OTHER = "other-profile";
  // Classe posée par Webflow sur ses radios / checkbox custom.
  // Seule exception à la règle "pas de classe en JS" : c'est Webflow qui la gère,
  // on la retire uniquement au reset pour resynchroniser le visuel.
  const WF_CHECKED_CLASS = "w--redirected-checked";
  const LEGAL_TRANSITION_MS = 500; // ← doit matcher la transition grid-template-rows du CSS
  const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), [tabindex]:not([tabindex="-1"])';

  // ── ÉTAT ────────────────────────────────────────────────────────────────────
  let gate = null;
  let form = null;
  let validateBtn = null;
  let ackInput = null;
  let hint = null;
  let radios = [];
  let titleEl = null;
  let closeBtn = null;
  let goOtherBtn = null;
  let backBtn = null;
  let backHomeBtn = null;
  let avtLink = null;
  let legalToggle = null;
  let legalWrap = null;
  let legalContent = null;

  let _lenisStopInterval = null;
  let _lastFocus = null;
  let _isOpen = false;

  // ── LOCALSTORAGE ────────────────────────────────────────────────────────────

  function saveProfile(profile) {
    if (!ALLOWED_PROFILES.includes(profile)) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          profile,
          expiry: Date.now() + EXPIRY_HOURS * 60 * 60 * 1000,
        })
      );
    } catch (e) {
      console.warn("[ProfileGate] Écriture localStorage impossible", e);
    }
  }

  function clearProfile() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
  }

  function loadProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;

      const data = JSON.parse(raw);
      const valid =
        data &&
        ALLOWED_PROFILES.includes(data.profile) &&
        typeof data.expiry === "number" &&
        Date.now() <= data.expiry;

      if (!valid) {
        clearProfile();
        return null;
      }
      return data.profile;
    } catch (e) {
      // Valeur corrompue → on repart de zéro
      clearProfile();
      return null;
    }
  }

  // ── PAGE GATÉE ? ────────────────────────────────────────────────────────────

  function isGatedPage() {
    return document.getElementById("profile-gate") !== null;
  }

  // ── FILTRAGE DE CONTENU ─────────────────────────────────────────────────────

  function applyProfile(profile) {
    document.querySelectorAll("[data-profile-access]").forEach((el) => {
      if (el.getAttribute("data-profile-access") === profile) {
        el.setAttribute("data-profile-visible", "");
      } else {
        el.removeAttribute("data-profile-visible");
      }
    });
    console.log(`[ProfileGate] Profil "${profile}" appliqué`);
  }

  // ── VUES (declaration / other-profile) ─────────────────────────────────────

  function setView(view) {
    if (!gate) return;
    if (view !== VIEW_DECLARATION && view !== VIEW_OTHER) return;
    gate.setAttribute("data-profile-view", view);
  }

  // ── FORMULAIRE ──────────────────────────────────────────────────────────────

  function getSelectedProfile() {
    const checked = gate
      ? gate.querySelector("[data-profile-choice]:checked")
      : null;
    return checked ? checked.value : null;
  }

  function setValidateState(active) {
    if (!validateBtn) return;
    if (active) {
      validateBtn.removeAttribute("data-profile-inactive");
      validateBtn.setAttribute("aria-disabled", "false");
    } else {
      validateBtn.setAttribute("data-profile-inactive", "");
      validateBtn.setAttribute("aria-disabled", "true");
    }
  }

  function setHintVisible(visible) {
    if (!hint) return;
    if (visible) hint.setAttribute("data-profile-hint-visible", "");
    else hint.removeAttribute("data-profile-hint-visible");
  }

  function syncState() {
    const profile = getSelectedProfile();
    const ack = !!(ackInput && ackInput.checked);
    setValidateState(!!profile && ack);
    setHintVisible(!!profile && !ack);
  }

  // Aucun radio précoché, case décochée (y compris après un retour navigateur
  // qui restaure l'état du formulaire)
  function resetForm() {
    radios.forEach((r) => {
      r.checked = false;
    });
    if (ackInput) ackInput.checked = false;
    gate
      .querySelectorAll("." + WF_CHECKED_CLASS)
      .forEach((el) => el.classList.remove(WF_CHECKED_CLASS));
    syncState();
  }

  // ── ACCORDÉON AVERTISSEMENT ─────────────────────────────────────────────────

  function prefersReducedMotion() {
    return (
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function isLegalOpen() {
    return !!legalToggle && legalToggle.getAttribute("aria-expanded") === "true";
  }

  function setLegalOpen(open) {
    if (!legalToggle) return;
    legalToggle.setAttribute("aria-expanded", open ? "true" : "false");
    if (!legalWrap) return;
    if (open) legalWrap.setAttribute("data-legal-open", "");
    else legalWrap.removeAttribute("data-legal-open");
  }

  // Fait remonter le bloc jusqu'au titre "Avertissement" (ou au toggle en fallback)
  function scrollToLegal() {
    const target = gate.querySelector("[data-profile-avt]") || legalToggle;
    if (!target) return;
    target.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "start",
    });
  }

  // Attend la fin de l'ouverture de l'accordéon avant d'exécuter callback :
  // sans ça, le scroll est calculé sur le contenu encore replié → pas de remontée
  function afterLegalOpened(callback) {
    if (!legalContent || prefersReducedMotion()) {
      callback();
      return;
    }
    let done = false;
    let timer = null;

    function finish() {
      if (done) return;
      done = true;
      legalContent.removeEventListener("transitionend", onEnd);
      clearTimeout(timer);
      callback();
    }
    function onEnd(e) {
      if (e.target === legalContent && e.propertyName === "grid-template-rows") {
        finish();
      }
    }

    legalContent.addEventListener("transitionend", onEnd);
    // Fallback si transitionend ne se déclenche pas
    timer = setTimeout(finish, LEGAL_TRANSITION_MS + 100);
  }

  function openLegalAndScroll() {
    if (isLegalOpen()) {
      scrollToLegal();
      return;
    }
    setLegalOpen(true);
    afterLegalOpened(scrollToLegal);
  }

  function toggleLegal() {
    if (isLegalOpen()) setLegalOpen(false);
    else openLegalAndScroll();
  }

  // ── LENIS ───────────────────────────────────────────────────────────────────

  function stopLenis() {
    if (window.__lenis) {
      window.__lenis.stop();
      return;
    }
    if (_lenisStopInterval !== null) return;
    _lenisStopInterval = setInterval(() => {
      if (window.__lenis) {
        window.__lenis.stop();
        clearInterval(_lenisStopInterval);
        _lenisStopInterval = null;
      }
    }, 50);
  }

  function startLenis() {
    if (_lenisStopInterval !== null) {
      clearInterval(_lenisStopInterval);
      _lenisStopInterval = null;
    }
    if (window.__lenis) {
      window.__lenis.start();
      // Recalcul de la hauteur de scroll après fermeture
      requestAnimationFrame(() => {
        window.__lenis.resize();
      });
    }
  }

  // ── PREFETCH PAGE DE SORTIE ─────────────────────────────────────────────────
  // Précharge EXIT_URL dès l'ouverture → redirection plus rapide à la fermeture

  function prefetchExit() {
    if (document.querySelector('link[data-profile-prefetch]')) return;
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.href = EXIT_URL;
    link.setAttribute("data-profile-prefetch", "");
    document.head.appendChild(link);
  }

  // ── MODAL ───────────────────────────────────────────────────────────────────

  function showModal() {
    if (!gate) return;

    _lastFocus = document.activeElement;

    resetForm();
    setView(VIEW_DECLARATION);
    setLegalOpen(false);

    gate.setAttribute("data-profile-open", "");
    document.documentElement.classList.add("modal-open");
    document.body.classList.add("modal-open");
    stopLenis();

    _isOpen = true;
    prefetchExit();

    // Focus sur le titre (pas sur un radio → aucune sélection accidentelle).
    // Double rAF : attend que la popup soit visible (visibility) avant le focus.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (titleEl) titleEl.focus({ preventScroll: true });
      });
    });
  }

  function hideModal() {
    if (!gate) return;

    gate.removeAttribute("data-profile-open");
    document.documentElement.classList.remove("modal-open");
    document.body.classList.remove("modal-open");
    startLenis();

    _isOpen = false;

    if (_lastFocus && document.contains(_lastFocus) && _lastFocus.focus) {
      _lastFocus.focus({ preventScroll: true });
    }
    _lastFocus = null;
  }

  function closeModal() {
    if (!loadProfile()) {
      // Pas de profil → redirection immédiate, sans fermer la popup
      // (pas de flash de la page gatée pendant le chargement).
      // replace() : le bouton retour ne ramène pas sur la page gatée.
      window.location.replace(EXIT_URL);
      return;
    }
    hideModal();
  }

  // ── HANDLERS ────────────────────────────────────────────────────────────────

  // Active un handler au clavier (Entrée / Espace) sur un [role="button"]
  function onKeyActivate(handler) {
    return function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handler(e);
      }
    };
  }

  function handleOverlayClick(e) {
    if (e.target === e.currentTarget) closeModal();
  }

  function handleValidateClick(e) {
    e.preventDefault();
    if (validateBtn.hasAttribute("data-profile-inactive")) return;

    const profile = getSelectedProfile();
    if (!profile || !ackInput || !ackInput.checked) return;

    saveProfile(profile);
    applyProfile(profile);
    hideModal();
  }

  function handleGoOther(e) {
    e.preventDefault();
    setView(VIEW_OTHER);
    if (backHomeBtn) backHomeBtn.focus({ preventScroll: true });
  }

  function handleBack(e) {
    e.preventDefault();
    setView(VIEW_DECLARATION);
    syncState();
    if (goOtherBtn) goOtherBtn.focus({ preventScroll: true });
  }

  function handleAvtLinkClick(e) {
    e.preventDefault();
    openLegalAndScroll();
  }

  // Filet de sécurité : jamais de soumission Webflow Forms
  function blockSubmit(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  function handleKeydown(e) {
    if (!_isOpen) return;

    if (e.key === "Escape") {
      e.preventDefault();
      closeModal();
      return;
    }

    if (e.key !== "Tab") return;

    // Focus trap
    const items = Array.from(gate.querySelectorAll(FOCUSABLE)).filter(
      (el) => el.getClientRects().length > 0
    );
    if (!items.length) return;

    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;

    if (e.shiftKey && (active === first || active === titleEl)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    } else if (!gate.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  }

  // ── ÉVÉNEMENTS ──────────────────────────────────────────────────────────────

  function bindEvents() {
    gate.addEventListener("click", handleOverlayClick);
    gate.addEventListener("change", syncState);
    document.addEventListener("keydown", handleKeydown);

    if (form) form.addEventListener("submit", blockSubmit, true);

    if (closeBtn) {
      closeBtn.addEventListener("click", closeModal);
      closeBtn.addEventListener("keydown", onKeyActivate(closeModal));
    }

    if (validateBtn) validateBtn.addEventListener("click", handleValidateClick);
    if (goOtherBtn) goOtherBtn.addEventListener("click", handleGoOther);
    if (backBtn) backBtn.addEventListener("click", handleBack);
    if (avtLink) avtLink.addEventListener("click", handleAvtLinkClick);

    if (legalToggle) {
      legalToggle.addEventListener("click", toggleLegal);
      legalToggle.addEventListener("keydown", onKeyActivate(toggleLegal));
    }
  }

  // ── INIT ────────────────────────────────────────────────────────────────────

  function init() {
    gate = document.getElementById("profile-gate");
    if (!gate) return; // page sans popup → rien

    form = gate.querySelector("form");
    validateBtn = document.getElementById("profile-validate");
    ackInput = gate.querySelector("[data-profile-ack]");
    hint = gate.querySelector("[data-profile-hint]");
    radios = Array.from(gate.querySelectorAll("[data-profile-choice]"));
    titleEl = document.getElementById("profile-title");
    closeBtn = document.getElementById("profile-close");
    goOtherBtn = document.getElementById("go-other-profile");
    backBtn = document.getElementById("profile-back");
    backHomeBtn = document.getElementById("profile-back-home");
    avtLink = gate.querySelector("[data-profile-avt-link]");
    legalToggle = gate.querySelector("[toggle-legal]");
    legalWrap = legalToggle ? legalToggle.parentElement : null;
    legalContent = gate.querySelector("[legal-content]");

    // Scroll natif dans le texte légal (Lenis ne l'intercepte pas)
    if (legalContent) {
      legalContent.setAttribute("data-lenis-prevent", "");
      if (legalContent.firstElementChild) {
        legalContent.firstElementChild.setAttribute("data-lenis-prevent", "");
      }
    }

    if (!radios.length) console.warn("[ProfileGate] Aucun [data-profile-choice]");
    if (!ackInput) console.warn("[ProfileGate] [data-profile-ack] introuvable");
    if (!validateBtn) console.warn("[ProfileGate] #profile-validate introuvable");
    if (!closeBtn) console.warn("[ProfileGate] #profile-close introuvable");
    if (!goOtherBtn) console.warn("[ProfileGate] #go-other-profile introuvable");
    if (!backBtn) console.warn("[ProfileGate] #profile-back introuvable");
    if (!titleEl) console.warn("[ProfileGate] #profile-title introuvable");

    if (form) form.setAttribute("autocomplete", "off");

    bindEvents();

    const profile = loadProfile();
    if (profile) {
      applyProfile(profile);
    } else {
      showModal();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  // ── DEBUG CONSOLE ───────────────────────────────────────────────────────────
  window.__profileGate = {
    loadProfile,
    saveProfile,
    clearProfile,
    isGatedPage,
    applyProfile,
    showModal,
    hideModal,
    setView,
    setValidateState,
    syncState,
  };
})();
