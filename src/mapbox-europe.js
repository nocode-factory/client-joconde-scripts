(function () {

  /* ─────────────────────────────────────────────
     CONFIG
  ───────────────────────────────────────────── */
  const MAPBOX_TOKEN = document.currentScript.getAttribute('data-mapbox-token');
  const MAPBOX_STYLE = 'mapbox://styles/kerria/cms7edblu003r01qtcfylbb9s';

  const CENTROIDES_PAYS = {
    'France':     [2.2137,  46.2276],
    'Espagne':    [-3.7038, 40.4168],
    'Italie':     [12.5674, 41.8719],
    'Allemagne':  [10.4515, 51.1657],
    'Portugal':   [-8.2245, 39.3999],
    'Pays-Bas':   [5.2913,  52.1326],
    'Belgique':   [4.4699,  50.5039],
    'Suisse':     [8.2275,  46.8182],
    'Luxembourg': [6.1296,  49.8153],
    'Autriche':   [14.5501, 47.5162],
    'Pologne':    [19.1451, 51.9194],
    'Suède':      [18.6435, 60.1282],
  };

  const ZOOM_PAYS = {
    'France':     5.2,
    'Espagne':    5.2,
    'Italie':     5.2,
    'Allemagne':  5.2,
    'Portugal':   5.8,
    'Pays-Bas':   6.5,
    'Belgique':   6.8,
    'Suisse':     6.8,
    'Luxembourg': 8.0,
    'Autriche':   6.2,
    'Pologne':    5.5,
    'Suède':      4.8,
  };

  const CENTER_INIT   = [10.0, 52.0];
  const ZOOM_INIT     = 3.4;
  const OVERLAP_SEUIL  = 30;
  const OVERLAP_OFFSET = 10;

  /* ─────────────────────────────────────────────
     ÉTAT
  ───────────────────────────────────────────── */
  let projets        = [];
  let map            = null;
  let paysPins       = [];
  let projetMarkers  = [];
  let activeMarkerEl = null;
  let paysActif      = null;
  let cardOuverte    = false;
  let clusterEls     = [];

  /* ─────────────────────────────────────────────
     LECTURE CMS
  ───────────────────────────────────────────── */
  function lireProjetsCMS() {
    var items = document.querySelectorAll('[data-projet-pays][data-projet-lat]');
    var liste = [];
    items.forEach(function (el, i) {
      var lat = parseFloat(el.dataset.projetLat);
      var lng = parseFloat(el.dataset.projetLng);
      if (isNaN(lat) || isNaN(lng)) return;
      var imgEl = el.querySelector('[data-projet-img]');
      liste.push({
        id:          i,
        name:        el.dataset.projetName        || '',
        slug:        el.dataset.projetSlug        || '',
        pays:        el.dataset.projetPays        || '',
        ville:       el.dataset.projetVille       || '',
        description: el.dataset.projetDescription || '',
        ca:          el.dataset.projetCa          || '',
        paysCount:   el.dataset.projetPaysCount   || '',
        paysList:    el.dataset.projetPaysList     || '',
        legend:      el.dataset.legend            || '',
        img:         imgEl ? imgEl.src : '',
        lat:         lat,
        lng:         lng,
      });
    });
    return liste;
  }

  /* ─────────────────────────────────────────────
     GROUPER PAR PAYS
  ───────────────────────────────────────────── */
  function grouperParPays() {
    var groupes = {};
    projets.forEach(function (p) {
      var pays = p.pays || 'Inconnu';
      if (!groupes[pays]) groupes[pays] = [];
      groupes[pays].push(p);
    });
    return groupes;
  }

  /* ─────────────────────────────────────────────
     PINS PAYS
  ───────────────────────────────────────────── */
  function creerPinPays(pays, groupe) {
    var centroide = CENTROIDES_PAYS[pays];
    if (!centroide) return;

    var el = document.createElement('div');
    el.className = 'pe-pin-pays';
    el.innerHTML =
      '<div class="pe-pin-pays-dot">' +
        '<span class="pe-pin-pays-count">' + groupe.length + '</span>' +
      '</div>';

    el.addEventListener('mouseenter', function () { el.setAttribute('data-pulse-revealed', ''); });
    el.addEventListener('mouseleave', function () { el.removeAttribute('data-pulse-revealed'); });
    el.addEventListener('click', function (e) {
      e.stopPropagation();
      el.removeAttribute('data-pulse-revealed');
      zoomerSurPays(pays);
    });

    new mapboxgl.Marker({ element: el, anchor: 'center' })
      .setLngLat(centroide)
      .addTo(map);

    paysPins.push(el);
  }

  function afficherPinsPays() {
    paysPins.forEach(function (el) { el.remove(); });
    paysPins = [];
    var groupes = grouperParPays();
    Object.keys(groupes).forEach(function (pays) {
      creerPinPays(pays, groupes[pays]);
    });
  }

  /* ─────────────────────────────────────────────
     MARKERS PROJETS
  ───────────────────────────────────────────── */
  function creerMarkerProjet(projet) {
    var el = document.createElement('div');
    el.className = 'pe-marker';

    var logoHtml = projet.img
      ? '<img src="' + projet.img + '" alt="' + projet.name + '" class="pe-marker-logo">'
      : '';

    el.innerHTML =
      (logoHtml ? '<div class="pe-marker-logo-wrap">' + logoHtml + '</div>' : '') +
      '<svg class="pe-marker-svg" width="64" height="64" viewBox="0 0 64 64" fill="none">' +
        '<circle data-pulse-ring="2" cx="32" cy="32" r="21" fill="#AD330A" fill-opacity="0.2"/>' +
        '<circle data-pulse-ring="1" cx="32" cy="32" r="13" fill="#AD330A" fill-opacity="0.4"/>' +
        '<circle cx="32" cy="32" r="6" fill="#AD330A"/>' +
      '</svg>';

    el.style.visibility    = 'hidden';
    el.style.pointerEvents = 'none';

    el.addEventListener('mouseenter', function () { el.setAttribute('data-pulse-revealed', ''); });
    el.addEventListener('mouseleave', function () {
      if (activeMarkerEl !== el) el.removeAttribute('data-pulse-revealed');
    });
    el.addEventListener('click', function (e) {
      e.stopPropagation();
      if (activeMarkerEl && activeMarkerEl !== el) {
        activeMarkerEl.removeAttribute('data-pulse-revealed');
      }
      activeMarkerEl = el;
      el.setAttribute('data-pulse-revealed', '');
      ouvrirCard(projet);
    });

    var marker = new mapboxgl.Marker({ element: el, anchor: 'center' })
      .setLngLat([projet.lng, projet.lat]);

    projetMarkers.push({ projet: projet, el: el, marker: marker });
  }

  /* ─────────────────────────────────────────────
     RÉINITIALISER LOGO D'UN MARKER
  ───────────────────────────────────────────── */
  function resetLogoMarker(m) {
    m.el.style.marginTop = '';
    var lw = m.el.querySelector('.pe-marker-logo-wrap');
    if (lw) lw.style.transform = '';
  }

  /* ─────────────────────────────────────────────
     CORRIGER SUPERPOSITIONS
  ───────────────────────────────────────────── */
  function corrigerSuperpositions(duPays) {
    duPays.forEach(function (m) { resetLogoMarker(m); });

    for (var i = 0; i < duPays.length; i++) {
      for (var j = i + 1; j < duPays.length; j++) {
        var a   = duPays[i];
        var b   = duPays[j];
        var pxA = map.project([a.projet.lng, a.projet.lat]);
        var pxB = map.project([b.projet.lng, b.projet.lat]);
        var dx  = pxA.x - pxB.x;
        var dy  = pxA.y - pxB.y;

        if (Math.sqrt(dx * dx + dy * dy) < OVERLAP_SEUIL) {
          var offsetA = parseInt(a.el.style.marginTop || '0', 10);
          var offsetB = parseInt(b.el.style.marginTop || '0', 10);
          a.el.style.marginTop = (offsetA - OVERLAP_OFFSET) + 'px';
          b.el.style.marginTop = (offsetB + OVERLAP_OFFSET) + 'px';
          var lwB = b.el.querySelector('.pe-marker-logo-wrap');
          if (lwB) lwB.style.transform = 'translate(-50%, 42px)';
        }
      }
    }
  }

  /* ─────────────────────────────────────────────
     AFFICHER MARKERS INDIVIDUELS
  ───────────────────────────────────────────── */
  function afficherMarkersIndividuels(pays) {
    clusterEls.forEach(function (el) { el.remove(); });
    clusterEls = [];

    projetMarkers.forEach(function (m) {
      m.el.style.visibility    = 'hidden';
      m.el.style.pointerEvents = 'none';
      resetLogoMarker(m);
    });

    var duPays = projetMarkers.filter(function (m) { return m.projet.pays === pays; });

    duPays.forEach(function (m) {
      if (!m.marker._map) m.marker.addTo(map);
      m.marker.setLngLat([m.projet.lng, m.projet.lat]);
    });

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        corrigerSuperpositions(duPays);
        duPays.forEach(function (m) {
          m.el.style.visibility    = 'visible';
          m.el.style.pointerEvents = 'auto';
        });
      });
    });
  }

  function masquerTousMarkersProjet() {
    clusterEls.forEach(function (el) { el.remove(); });
    clusterEls = [];
    projetMarkers.forEach(function (m) {
      if (m.marker._map) m.marker.remove();
      m.el.style.visibility    = 'hidden';
      m.el.style.pointerEvents = 'none';
      resetLogoMarker(m);
    });
  }

  /* ─────────────────────────────────────────────
     ZOOM PAYS
  ───────────────────────────────────────────── */
  function zoomerSurPays(pays) {
    paysActif = pays;
    var centroide = CENTROIDES_PAYS[pays] || [2.0, 46.0];
    var zoom      = ZOOM_PAYS[pays]       || 5.0;

    paysPins.forEach(function (el) {
      el.removeAttribute('data-pulse-revealed');
      el.style.display = 'none';
    });

    var btnRetour = document.getElementById('pe-btn-retour');
    if (btnRetour) btnRetour.style.display = 'flex';

    map.easeTo({ center: centroide, zoom: zoom, duration: 700 });

    map.once('moveend', function () {
      afficherMarkersIndividuels(pays);
    });
  }

  function revenirEurope() {
    paysActif = null;
    fermerCard();
    masquerTousMarkersProjet();
    paysPins.forEach(function (el) {
      el.style.display = '';
      el.style.opacity = '1';
    });
    map.easeTo({ center: CENTER_INIT, zoom: ZOOM_INIT, duration: 700 });
    var btnRetour = document.getElementById('pe-btn-retour');
    if (btnRetour) btnRetour.style.display = 'none';
  }

  /* ─────────────────────────────────────────────
     CARD PROJET
  ───────────────────────────────────────────── */
  function ouvrirCard(projet) {
    cardOuverte = true;
    var card = document.getElementById('pe-card');
    if (!card) return;

    var logo = projet.img
      ? '<img src="' + projet.img + '" alt="' + projet.name + '" class="pe-card-logo">'
      : '<div class="pe-card-logo-placeholder">' + projet.name + '</div>';

    var caBlock = projet.ca
      ? '<div class="pe-card-stat">' +
          '<span class="pe-card-stat-label">Chiffre d\'affaires</span>' +
          '<span class="pe-card-stat-value">' + projet.ca + '</span>' +
        '</div>'
      : '';

    var presenceBlock = projet.paysCount
      ? '<div class="pe-card-stat">' +
          '<span class="pe-card-stat-label">Présence</span>' +
          '<span class="pe-card-stat-value">' + projet.paysCount + ' pays</span>' +
        '</div>'
      : '';

    var paysListBlock = projet.paysList
      ? '<p class="pe-card-pays-list">' + projet.paysList + '</p>'
      : '';

    var legendBlock = projet.legend
      ? '<p class="pe-card-legend">' + projet.legend + '</p>'
      : '';

    var statsHtml = '';
    if (caBlock || presenceBlock) {
      statsHtml =
        '<div class="pe-card-stats">' +
          caBlock +
          (caBlock && presenceBlock ? '<div class="pe-card-stat-divider"></div>' : '') +
          presenceBlock +
        '</div>';
    }

    card.innerHTML =
      '<button class="pe-card-close" id="pe-card-close" aria-label="Fermer">×</button>' +
      '<div class="pe-card-logo-wrap">' + logo + '</div>' +
      (projet.description ? '<p class="pe-card-desc">' + projet.description + '</p>' : '') +
      statsHtml +
      paysListBlock +
      legendBlock;

    if (activeMarkerEl) {
      var logoWrap = activeMarkerEl.querySelector('.pe-marker-logo-wrap');
      if (logoWrap) logoWrap.style.opacity = '0';
    }

    var closeBtn = document.getElementById('pe-card-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        fermerCard();
      });
    }

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        card.classList.add('pe-card--visible');
      });
    });

    var backdrop = document.getElementById('pe-backdrop');
    if (backdrop) backdrop.classList.add('pe-backdrop--visible');
  }

  function fermerCard() {
    cardOuverte = false;
    var card = document.getElementById('pe-card');
    if (card) {
      card.classList.remove('pe-card--visible');
      setTimeout(function () {
        card.innerHTML = '';
      }, 400);
    }

    var backdrop = document.getElementById('pe-backdrop');
    if (backdrop) backdrop.classList.remove('pe-backdrop--visible');

    if (activeMarkerEl) {
      var logoWrap = activeMarkerEl.querySelector('.pe-marker-logo-wrap');
      if (logoWrap) logoWrap.style.opacity = '1';
      activeMarkerEl.removeAttribute('data-pulse-revealed');
      activeMarkerEl = null;
    }
  }

  /* ─────────────────────────────────────────────
     CONSTRUCTION DOM
  ───────────────────────────────────────────── */
  function construireDOM() {
    var section = document.getElementById('projets-map-europe-section');
    if (!section) return false;

    var cms = section.querySelector('.w-dyn-list');
    if (cms) cms.style.display = 'none';

    section.innerHTML +=
      '<div class="pe-map-wrap">' +
        '<div class="pe-scroll-trap" id="pe-scroll-trap">' +
          '<div class="pe-scroll-trap-msg">' +
            '<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><rect x="2" y="2" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.5"/><rect x="11" y="2" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.5"/><rect x="2" y="11" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.5"/><rect x="11" y="11" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.5"/></svg>' +
            '<span>Cliquez pour naviguer dans la carte</span>' +
          '</div>' +
        '</div>' +
        '<button class="pe-recentrer" id="pe-recentrer" title="Recentrer">' +
          '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="3" stroke="currentColor" stroke-width="1.5"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>' +
        '</button>' +
        '<div id="pe-map"></div>' +
        '<button class="pe-btn-retour" id="pe-btn-retour" style="display:none">' +
          '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M10 4L6 8l4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
          'Vue Europe' +
        '</button>' +
        '<div class="pe-card" id="pe-card"></div>' +
        '<div class="pe-backdrop" id="pe-backdrop" aria-hidden="true"></div>' +
      '</div>';

    return true;
  }

  /* ─────────────────────────────────────────────
     SCROLL TRAP
  ───────────────────────────────────────────── */
  function bindScrollTrap() {
    var trap = document.getElementById('pe-scroll-trap');
    if (!trap) return;

    function desactiverMap() {
      if (!map) return;
      map.scrollZoom.disable();
      map.dragPan.disable();
    }

    function activerMap() {
      if (!map) return;
      map.scrollZoom.enable();
      map.dragPan.enable();
      trap.classList.add('pe-scroll-trap--actif');
      setTimeout(function () { trap.style.display = 'none'; }, 300);
    }

    trap.addEventListener('click', activerMap);

    var btnRecentrer = document.getElementById('pe-recentrer');
    if (btnRecentrer) {
      btnRecentrer.addEventListener('click', function (e) {
        e.stopPropagation();
        revenirEurope();
      });
    }

    document.addEventListener('scroll', function () {
      var section = document.getElementById('projets-map-europe-section');
      if (!section) return;
      var rect    = section.getBoundingClientRect();
      var visible = rect.top < window.innerHeight && rect.bottom > 0;
      if (!visible) {
        map.scrollZoom.disable();
        map.dragPan.disable();
        trap.style.display = '';
        trap.classList.remove('pe-scroll-trap--actif');
      }
    });

    setTimeout(desactiverMap, 800);
  }

  /* ─────────────────────────────────────────────
     EVENTS
  ───────────────────────────────────────────── */
  function bindEvents() {
    var btnRetour = document.getElementById('pe-btn-retour');
    if (btnRetour) btnRetour.addEventListener('click', revenirEurope);

    var backdrop = document.getElementById('pe-backdrop');
    if (backdrop) {
      backdrop.addEventListener('click', function () { fermerCard(); });
    }

    var mapEl = document.getElementById('pe-map');
    if (mapEl) {
      mapEl.addEventListener('click', function () {
        if (cardOuverte) fermerCard();
      });
    }
  }

  /* ─────────────────────────────────────────────
     INIT MAP
  ───────────────────────────────────────────── */
  function initMap() {
    mapboxgl.accessToken = MAPBOX_TOKEN;

    map = new mapboxgl.Map({
      container:          'pe-map',
      style:              MAPBOX_STYLE,
      center:             CENTER_INIT,
      zoom:               ZOOM_INIT,
      minZoom:            3.0,
      maxZoom:            14,
      pitchWithRotate:    false,
      dragRotate:         false,
      touchPitch:         false,
      attributionControl: false,
    });

    map.on('load', function () {
      afficherPinsPays();
      projets.forEach(function (p) { creerMarkerProjet(p); });
      map.resize();
    });
  }

  /* ─────────────────────────────────────────────
     INIT
  ───────────────────────────────────────────── */
  function init() {
    var section = document.getElementById('projets-map-europe-section');
    if (!section) return;

    projets = lireProjetsCMS();
    if (!construireDOM()) return;
    bindEvents();
    initMap();
    setTimeout(bindScrollTrap, 900);

    window.__projetsEurope = {
      getMap:        function () { return map; },
      revenirEurope: revenirEurope,
      debug:         function () { return { paysActif: paysActif }; }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();
