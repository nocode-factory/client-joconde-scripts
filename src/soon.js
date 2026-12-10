/* ===================================================================
   JOCONDE — Popup "Coming soon" (temporaire, jusqu'au 16/10)
   -------------------------------------------------------------------
   Webflow → Site settings → Custom code → Head code, tout en haut :
   <script src="https://esm.town/v/ncf/joconde/coming-soon.js"></script>
   Script classique SYNCHRONE (pas de defer / async / type="module") :
   il doit poser le fond avant le premier paint, sinon flash du site.

   - ?preview=true  → pas de popup (mémorisé pour l'onglet)
   - ?preview=false → popup réactivée
   Le 16 : retirer la ligne dans Webflow et publier.
=================================================================== */
(function () {
  /* -----------------------------------------------------------------
     CONFIG
  ----------------------------------------------------------------- */
  var PREVIEW_PARAM   = "preview";        /* ?preview=true → pas de popup */
  var PERSIST_PREVIEW = true;             /* garde le mode preview pendant la navigation dans l'onglet */
  var PREVIEW_KEY     = "jocondePreview"; /* clé sessionStorage */

  var LABEL = "Coming soon";

  /* Lottie : mêmes valeurs que le loader (main.js) */
  var LOTTIE_SRC     = "https://cdn.prod.website-files.com/6a3a9e51a51e414c79bcea85/6abf70a44edfe3a776fce000_JOCONDE.lottie";
  var DRAW_END_FRAME = 70;
  var DRAW_SPEED     = 0.85;

  var LOTTIE_TIMEOUT_MS = 4000;           /* Lottie pas chargé → on affiche le texte quand même */

  var root = document.documentElement;

  /* -----------------------------------------------------------------
     1. MODE PREVIEW
  ----------------------------------------------------------------- */
  var param = null;
  try { param = new URLSearchParams(window.location.search).get(PREVIEW_PARAM); } catch (e) {}

  var isPreview = param === "true";
  if (PERSIST_PREVIEW) {
    try {
      if (param === "true") sessionStorage.setItem(PREVIEW_KEY, "1");
      if (param === "false") sessionStorage.removeItem(PREVIEW_KEY);
      if (sessionStorage.getItem(PREVIEW_KEY) === "1") isPreview = true;
    } catch (e) {}
  }

  if (isPreview) return;

  /* -----------------------------------------------------------------
     2. STYLES + VERROU (posés avant le 1er paint)
  ----------------------------------------------------------------- */
  var CSS = `
/* -----------------------------------------------------------------
   CONFIG (valeurs mesurées sur le loader merge en ligne)
----------------------------------------------------------------- */
:root{
  --cs-bg:#EFE9DF;              /* fond de [data-loader="stage"] */
  --cs-ink:#0E0000;             /* couleur de "deviennent" */
  --cs-z:2147483647;            /* au-dessus du loader (9999) et de la popup profil (99999) */
  --cs-frame-w:min(100vw,1000px); /* = canvas loader min(50vw,500px) × MARK_SCALE 2 */
  --cs-gap:64px;                /* écart logo → texte, mesuré encre à encre (miroir de "deviennent" → logo) */
  --cs-ease:cubic-bezier(.215,.61,.355,1);  /* = power3.out (GSAP) */
}
@media (max-width:599px){
  :root{
    --cs-frame-w:150vw;         /* = canvas loader 75vw × 2 */
    --cs-gap:20px;
  }
}

/* --- Verrou + fond dès le 1er paint (avant que <body> existe) --- */
html[data-coming-soon-lock],
html[data-coming-soon-lock] body{overflow:hidden!important;}
html[data-coming-soon-lock]::before{
  content:"";position:fixed;inset:0;z-index:calc(var(--cs-z) - 1);
  background:var(--cs-bg);
}

/* --- Popup animée (JS) --- */
[data-coming-soon="overlay"]{
  position:fixed;inset:0;z-index:var(--cs-z);background:var(--cs-bg);
  display:flex;align-items:center;justify-content:center;overflow:hidden;
}
[data-coming-soon="frame"]{
  position:relative;flex:0 0 auto;
  width:var(--cs-frame-w);aspect-ratio:1920/1080;
}
[data-coming-soon="canvas"]{
  display:block;width:100%;height:100%;opacity:0;
  transition:opacity .6s cubic-bezier(.25,.46,.45,.94); /* = power2.out */
}
/* Même style que "deviennent" : Manrope 18/16px, 400, #0E0000, fade-up 12px 0.6s power3.out.
   top:53% = bas du mot JOCONDE dans la compo 1920×1080. */
[data-coming-soon="label"]{
  position:absolute;left:0;right:0;top:53%;
  margin:calc(var(--cs-gap) - 6px) 0 0;
  font-family:"Manrope",sans-serif;font-size:18px;font-weight:400;
  line-height:1.4;letter-spacing:normal;text-align:center;color:var(--cs-ink);
  opacity:0;transform:translateY(12px);
  transition:opacity .6s var(--cs-ease),transform .6s var(--cs-ease);
}
@media (max-width:599px){
  [data-coming-soon="label"]{font-size:16px;margin-top:calc(var(--cs-gap) - 5px);}
}
[data-coming-soon][data-visible]{opacity:1;transform:none;}
@media (prefers-reduced-motion:reduce){
  [data-coming-soon="canvas"],[data-coming-soon="label"]{transition:none;transform:none;}
}
`;
  var styleEl = document.createElement("style");
  styleEl.setAttribute("data-coming-soon-style", "");
  styleEl.textContent = CSS;
  document.head.appendChild(styleEl);
  root.setAttribute("data-coming-soon-lock", "");

  /* -----------------------------------------------------------------
     3. INJECTION DE LA POPUP (dès que <body> existe)
  ----------------------------------------------------------------- */
  function whenBody(cb) {
    if (document.body) { cb(); return; }
    var mo = new MutationObserver(function () {
      if (document.body) { mo.disconnect(); cb(); }
    });
    mo.observe(root, { childList: true });
  }

  function mount() {
    if (document.querySelector('[data-coming-soon="overlay"]')) return;

    var overlay = document.createElement("div");
    overlay.setAttribute("data-coming-soon", "overlay");
    overlay.setAttribute("data-nosnippet", "");  /* pas de "Coming soon" dans les extraits Google */
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", LABEL);
    overlay.innerHTML =
      '<div data-coming-soon="frame">' +
        '<canvas data-coming-soon="canvas" aria-hidden="true"></canvas>' +
        '<p data-coming-soon="label">' + LABEL + '</p>' +
      '</div>';
    document.body.appendChild(overlay);

    var canvas = overlay.querySelector('[data-coming-soon="canvas"]');
    var label  = overlay.querySelector('[data-coming-soon="label"]');
    var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var labelShown = false;
    function showLabel() {
      if (labelShown) return;
      labelShown = true;
      label.setAttribute("data-visible", "");
    }
    var fallbackId = setTimeout(showLabel, LOTTIE_TIMEOUT_MS);
    function fail() { clearTimeout(fallbackId); showLabel(); }

    /* --- Lottie : draw jusqu'à DRAW_END_FRAME puis figé (pas de reverse) --- */
    import("https://cdn.jsdelivr.net/npm/@lottiefiles/dotlottie-web/+esm")
      .then(function (mod) {
        var player = new mod.DotLottie({
          canvas:       canvas,
          src:          LOTTIE_SRC,
          autoplay:     false,
          loop:         false,
          segment:      [0, DRAW_END_FRAME],
          speed:        DRAW_SPEED,
          renderConfig: { autoResize: true },
        });

        player.addEventListener("loadError", fail);
        player.addEventListener("load", function onLoad() {
          player.removeEventListener("load", onLoad);
          clearTimeout(fallbackId);
          canvas.setAttribute("data-visible", "");

          if (reduceMotion) {
            player.setFrame(DRAW_END_FRAME);
            showLabel();
            return;
          }
          player.addEventListener("complete", function onComplete() {
            player.removeEventListener("complete", onComplete);
            showLabel();
          });
          player.play();
        });
      })
      .catch(fail);

    /* --- Lenis (desktop) s'initialise après le loader : stoppé dès qu'il existe --- */
    var tries = 0;
    var lenisId = setInterval(function () {
      tries++;
      if (window.__lenis && typeof window.__lenis.stop === "function") {
        window.__lenis.stop();
        clearInterval(lenisId);
      } else if (tries > 100) {
        clearInterval(lenisId); /* 20 s max */
      }
    }, 200);
  }

  whenBody(mount);
})();
