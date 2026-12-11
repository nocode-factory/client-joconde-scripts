(function () {

  const MAPBOX_TOKEN = document.currentScript.getAttribute('data-mapbox-token');
  const MAPBOX_STYLE = 'mapbox://styles/kerria/cmrdxix32000a01s64lei9vfj';
  const GEOJSON_URL  = 'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/arrondissements/exports/geojson?lang=fr&timezone=Europe%2FParis';

  const COULEURS = { 'bureau': '#AD330A', 'residentiel': '#D6A089', 'hotellerie': '#F7D5AC' };

  // ── Card desktop : réglages de placement ─────────────────────
  const CARD_DESKTOP_W   = 197; // largeur de la card (px)
  const CARD_GAP         = 14;  // espace entre le marker et la card
  const CARD_MARGE       = 16;  // marge mini avec les bords haut / droite de la carte
  const CARD_MARGE_BAS   = 60;  // marge mini en bas (compteur + bouton recentrer)
  const MARKER_RAYON     = 13;  // rayon du marker actif (18px × 1.35 / 2 ≈ 12) + 1
  const CARD_PAN_DUREE   = 450; // durée du déplacement auto de la carte (ms)

  // ── Format des nombres (surface) ─────────────────────────────
  const SEPARATEUR_MILLIERS = '\u202F'; // espace fine insécable (norme typo FR). '\u00A0' = espace insécable classique
  const FORMAT_NOMBRE       = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

  function couleurType(type) {
    var key = (type || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return COULEURS[key] || '#AD330A';
  }

  // "3500" → "3 500" (séparateur insécable). "12,5" → "12,5".
  // Valeur vide ou non numérique : renvoyée telle quelle.
  function formaterNombre(valeur) {
    var texte = String(valeur == null ? '' : valeur).trim();
    var brut  = texte.replace(/[\s\u00A0\u202F]/g, '').replace(',', '.');
    if (brut === '' || isNaN(brut)) return texte;
    return FORMAT_NOMBRE.format(Number(brut)).replace(/[\u00A0\u202F]/g, SEPARATEUR_MILLIERS);
  }

  let projets        = [];
  let filtreType     = [];
  let filtreStatut   = [];
  let markers        = [];
  let activeMarkerEl = null;
  let map            = null;
  let cardOuverte    = false;
  let projetEnCours  = null;
  let cardDesktopAffichee = false; // true quand la card desktop est visible et suit le marker

  // ══════════════════════════════════════════════════════════════
  //  LECTURE CMS
  // ══════════════════════════════════════════════════════════════

  function lireProjetsCMS() {
    var items = document.querySelectorAll('[data-projet-lat]');
    var liste = [];
    items.forEach(function(el, i) {
      var lat = parseFloat(el.dataset.projetLat);
      var lng = parseFloat(el.dataset.projetLng);
      if (isNaN(lat) || isNaN(lng)) return;
      var imgEl    = el.querySelector('[data-projet-img]');
      var colorRaw = (el.dataset.projetColor || '').trim().replace(/^#/, '');
      var color    = colorRaw ? '#' + colorRaw : couleurType(el.dataset.projetType);
      liste.push({
        id:    i,
        name:  el.dataset.projetName   || '',
        slug:  el.dataset.projetSlug   || '',
        type:  el.dataset.projetType   || '',
        color: color,
        arr:   el.dataset.projetArr    || '',
        year:  el.dataset.projetYear   || '',
        area:  el.dataset.projetArea   || '', // valeur brute conservée (tri / calculs éventuels), formatée à l'affichage
        livre: (el.dataset.projetStatut || '').trim() === 'Livré',
        img:   imgEl ? imgEl.src : '',
        lat:   lat,
        lng:   lng,
      });
    });
    return liste;
  }

  // ══════════════════════════════════════════════════════════════
  //  FILTRES
  // ══════════════════════════════════════════════════════════════

  function projetVisible(p) {
    var matchType   = filtreType.length === 0 || filtreType.includes(p.type);
    var statut      = p.livre ? 'Livré' : 'En cours';
    var matchStatut = filtreStatut.length === 0 || filtreStatut.includes(statut);
    return matchType && matchStatut;
  }

  function mettreAJour() {
    // calculerClusters n'a besoin que du zoom et des markers, pas du style :
    // isStyleLoaded() renvoie false tant qu'une source/tuile charge, ce qui
    // bloquait le calcul des clusters au premier affichage.
    if (map && markers.length > 0) {
      requestAnimationFrame(function() { calculerClusters(); });
    }

    var count = projets.filter(projetVisible).length;
    var total = projets.length;
    var affichage = (filtreType.length > 0 || filtreStatut.length > 0)
      ? count + '/' + total
      : total;
    var nbM = document.getElementById('pm-compteur-nb');
    var nbD = document.getElementById('pm-compteur-nb-desktop');
    if (nbM) nbM.textContent = affichage;
    if (nbD) nbD.textContent = affichage;

    var countVisible = projets.filter(projetVisible).length;
    var bv = document.getElementById('pm-btn-voir');
    if (bv) bv.textContent = 'Voir ' + countVisible + (countVisible > 1 ? ' projets' : ' projet');

    var totalFiltres = filtreType.length + filtreStatut.length;
    var badge = document.getElementById('pm-filtre-badge');
    if (badge) { badge.textContent = totalFiltres; badge.style.display = totalFiltres > 0 ? 'flex' : 'none'; }

    renderChips();
    renderPills();
  }

  function renderChips() {
    var c = document.getElementById('pm-chips-actifs');
    if (!c) return;
    c.innerHTML = '';
    filtreType.forEach(function(v) {
      c.appendChild(chip(v, function() { filtreType = filtreType.filter(function(t){ return t !== v; }); mettreAJour(); }));
    });
    filtreStatut.forEach(function(v) {
      // FIX : comparait à `val` (non défini) → ReferenceError à la suppression d'un chip Statut
      c.appendChild(chip(v, function() { filtreStatut = filtreStatut.filter(function(s){ return s !== v; }); mettreAJour(); }));
    });
  }

  function chip(label, fn) {
    var b = document.createElement('button');
    b.className = 'pm-chip-actif';
    b.innerHTML = label + ' <span>×</span>';
    b.addEventListener('click', fn);
    return b;
  }

  function renderPills() {
    var counts = compterProjets();

    document.querySelectorAll('[data-statut="Livré"]').forEach(function(el) {
      el.classList.toggle('pm-pill--actif', filtreStatut.includes('Livré'));
      var span = el.querySelector('.pm-pill-count');
      if (!span) { span = document.createElement('span'); span.className = 'pm-pill-count'; el.appendChild(span); }
      span.textContent = formatCount(counts.parStatut['Livré'] || 0);
    });
    document.querySelectorAll('[data-statut="En cours"]').forEach(function(el) {
      el.classList.toggle('pm-pill--actif', filtreStatut.includes('En cours'));
      var span = el.querySelector('.pm-pill-count');
      if (!span) { span = document.createElement('span'); span.className = 'pm-pill-count'; el.appendChild(span); }
      span.textContent = formatCount(counts.parStatut['En cours'] || 0);
    });
    document.querySelectorAll('[data-pm-type]').forEach(function(p) {
      p.classList.toggle('pm-pill--actif', filtreType.includes(p.dataset.pmType));
      var span = p.querySelector('.pm-pill-count');
      if (!span) { span = document.createElement('span'); span.className = 'pm-pill-count'; p.appendChild(span); }
      span.textContent = formatCount(counts.parType[p.dataset.pmType] || 0);
    });
  }

  // ══════════════════════════════════════════════════════════════
  //  MARKERS
  // ══════════════════════════════════════════════════════════════

  function estDesktop() { return window.innerWidth >= 992; }

  function creerMarqueurEl(projet) {
    var c  = projet.color;
    var el = document.createElement('div');
    el.className = 'pm-marker-wrap';
    // Caché par défaut : c'est calculerClusters() qui décide de l'afficher
    // (évite le flash des points individuels avant l'apparition des clusters)
    el.style.display       = 'none';
    el.style.opacity       = '0';
    el.style.pointerEvents = 'none';

    var pulse = document.createElement('div');
    pulse.className = 'jc-pulse';

    var halo = document.createElement('div');
    halo.className = 'jc-pulse-halo';
    halo.style.background = c;

    var dot = document.createElement('div');
    dot.className = 'jc-pulse-dot';
    dot.style.background = c;

    pulse.appendChild(halo);
    pulse.appendChild(dot);
    el.appendChild(pulse);

    function resetHalo() {
      halo.style.animation = 'none';
      void halo.offsetWidth;
      halo.style.animation = '';
    }

    // Hover
    pulse.addEventListener('mouseenter', function () {
      resetHalo();
      pulse.setAttribute('data-pulse-active', '');
    });
    pulse.addEventListener('mouseleave', function () {
      pulse.removeAttribute('data-pulse-active');
    });

    // Click
    el.addEventListener('click', function (e) {
      e.stopPropagation();
      if (activeMarkerEl && activeMarkerEl !== el) {
        var ap = activeMarkerEl.querySelector('.jc-pulse');
        if (ap) ap.removeAttribute('data-pulse-active');
        if (activeMarkerEl.parentElement) activeMarkerEl.parentElement.style.zIndex = '1';
      }
      activeMarkerEl = el;
      resetHalo();
      pulse.setAttribute('data-pulse-active', '');
      if (el.parentElement) el.parentElement.style.zIndex = '10';
      ouvrirCard(projet, [projet.lng, projet.lat]);
    });

    return el;
  }

  // ══════════════════════════════════════════════════════════════
  //  CLUSTERS
  // ══════════════════════════════════════════════════════════════

  var clusterEls = [];
  var CLUSTER_MAX_ZOOM = 13;

  var CENTROIDES_ARR = {
    'Paris 1e':  [2.3347, 48.8627], 'Paris 2e':  [2.3411, 48.8679],
    'Paris 3e':  [2.3621, 48.8645], 'Paris 4e':  [2.3591, 48.8526],
    'Paris 5e':  [2.3516, 48.8451], 'Paris 6e':  [2.3332, 48.8485],
    'Paris 7e':  [2.3065, 48.8580], 'Paris 8e':  [2.3070, 48.8737],
    'Paris 9e':  [2.3366, 48.8794], 'Paris 10e': [2.3652, 48.8798],
    'Paris 11e': [2.3802, 48.8593], 'Paris 12e': [2.3897, 48.8396],
    'Paris 13e': [2.3643, 48.8259], 'Paris 14e': [2.3254, 48.8253],
    'Paris 15e': [2.2882, 48.8407], 'Paris 16e': [2.2720, 48.8560],
    'Paris 17e': [2.3062, 48.8887], 'Paris 18e': [2.3491, 48.8925],
    'Paris 19e': [2.3829, 48.8858], 'Paris 20e': [2.4017, 48.8642],
    // Hors Paris : même logique (un cluster par commune, même pour un seul projet).
    // La clé doit être identique au champ CMS « arrondissement » (data-projet-arr).
    'Levallois-Perret': [2.2875, 48.8950],
  };

  function compterProjets() {
    var parType   = {};
    var parStatut = { 'En cours': 0, 'Livré': 0 };
    projets.forEach(function(p) {
      parType[p.type] = (parType[p.type] || 0) + 1;
      var s = p.livre ? 'Livré' : 'En cours';
      parStatut[s]++;
    });
    return { parType: parType, parStatut: parStatut };
  }

  function formatCount(n) {
    return '(' + (n < 10 ? '0' + n : n) + ')';
  }

  function zoomSurVisibles() {
    var visibles = projets.filter(projetVisible);
    if (visibles.length === 0) return;
    if (visibles.length === 1) {
      map.easeTo({ center: [visibles[0].lng, visibles[0].lat], zoom: 13, duration: 600 });
      return;
    }
    var lngs     = visibles.map(function(p) { return p.lng; });
    var lats     = visibles.map(function(p) { return p.lat; });
    var isMobile = window.innerWidth < 992;
    map.fitBounds(
      [[Math.min.apply(null, lngs), Math.min.apply(null, lats)],
       [Math.max.apply(null, lngs), Math.max.apply(null, lats)]],
      {
        padding: isMobile
          ? { top: 80, bottom: 100, left: 40, right: 40 }
          : { top: 80, bottom: 80,  left: 320, right: 80 },
        maxZoom: 13,
        duration: 600
      }
    );
  }

  function calculerClusters() {
    clusterEls.forEach(function(el) { el.remove(); });
    clusterEls = [];

    markers.forEach(function(m) {
      m.el.style.display       = 'none';
      m.el.style.opacity       = '0';
      m.el.style.pointerEvents = 'none';
    });

    var zoom = map.getZoom();

    if (zoom >= CLUSTER_MAX_ZOOM) {
      markers.forEach(function(m) {
        var v = projetVisible(m.projet);
        m.el.style.display       = v ? 'block' : 'none';
        m.el.style.opacity       = v ? '1'     : '0';
        m.el.style.pointerEvents = v ? 'auto'  : 'none';
      });
      return;
    }

    var parArr = {};
    projets.filter(projetVisible).forEach(function(p) {
      var arr = p.arr || '';
      if (!parArr[arr]) parArr[arr] = [];
      parArr[arr].push(p);
    });

    var clusterises = {};

    Object.keys(parArr).forEach(function(arr) {
      var groupe    = parArr[arr];
      var centroide = CENTROIDES_ARR[arr];
      if (!centroide) return;

      groupe.forEach(function(p) { clusterises[p.id] = true; });

      var el = document.createElement('div');
      el.className   = 'pm-cluster';
      el.textContent = groupe.length;

      el.addEventListener('click', (function(groupe) {
        return function(e) {
          e.stopPropagation();
          if (groupe.length === 1) {
            var p = groupe[0];
            map.easeTo({ center: [p.lng, p.lat], zoom: 14, duration: 600 });
            var markerObj = markers.find(function(m) { return m.projet.id === p.id; });
            if (markerObj) {
              if (activeMarkerEl) {
                var ap = activeMarkerEl.querySelector('.jc-pulse');
                if (ap) ap.removeAttribute('data-pulse-active');
              }
              activeMarkerEl = markerObj.el;
              var mp = markerObj.el.querySelector('.jc-pulse');
              if (mp) mp.setAttribute('data-pulse-active', '');
              // La map est en train de bouger (easeTo ci-dessus) :
              // ouvrirCard attend la fin du mouvement avant de placer la card (desktop).
              ouvrirCard(p, [p.lng, p.lat]);
            }
            return;
          }
          var lngs     = groupe.map(function(p) { return p.lng; });
          var lats     = groupe.map(function(p) { return p.lat; });
          var isMobile = window.innerWidth < 992;
          map.fitBounds(
            [[Math.min.apply(null, lngs), Math.min.apply(null, lats)],
             [Math.max.apply(null, lngs), Math.max.apply(null, lats)]],
            {
              padding: isMobile
                ? { top: 80, bottom: 100, left: 40, right: 40 }
                : { top: 80, bottom: 80,  left: 320, right: 80 },
              maxZoom: 15
            }
          );
        };
      })(groupe));

      new mapboxgl.Marker({ element: el, anchor: 'center' })
        .setLngLat(centroide)
        .addTo(map);
      clusterEls.push(el);
    });

    markers.forEach(function(m) {
      if (projetVisible(m.projet) && !clusterises[m.projet.id]) {
        m.el.style.display       = 'block';
        m.el.style.opacity       = '1';
        m.el.style.pointerEvents = 'auto';
      }
    });
  }

  function ajouterClusters() {
    map.on('moveend', calculerClusters);
    map.on('zoomend', calculerClusters);
  }

  function ajouterMarkers() {
    projets.forEach(function(projet) {
      var el = creerMarqueurEl(projet);
      var m  = new mapboxgl.Marker({ element: el, anchor: 'center' })
        .setLngLat([projet.lng, projet.lat])
        .addTo(map);
      markers.push({ projet: projet, el: el, marker: m });
    });
  }

  // ══════════════════════════════════════════════════════════════
  //  CARD
  // ══════════════════════════════════════════════════════════════

  function ouvrirCard(projet, coordinates) {
    cardOuverte   = true;
    projetEnCours = projet;
    cardDesktopAffichee = false;

    var card = document.getElementById('pm-card');
    if (!card) return;

    var photo = projet.img
      ? '<img src="' + projet.img + '" alt="' + projet.name + '" class="pm-card-photo">'
      : '<div class="pm-card-photo-placeholder"></div>';
    // Surface : séparateur de milliers insécable + espace insécable avant l'unité
    // (« 3 500 m² » ne se coupe jamais en fin de ligne)
    var meta = projet.area
      ? projet.year + ' · ' + formaterNombre(projet.area) + '\u00A0m²'
      : projet.year;

    card.innerHTML =
      '<div class="pm-card-photo-wrap">' +
        photo +
        '<div class="pm-card-tag">' +
          '<span class="pm-card-tag-dot" style="background:' + projet.color + '"></span>' +
          '<span class="pm-card-tag-label">' + projet.type + '</span>' +
        '</div>' +
        '<button class="pm-card-close" id="pm-card-close" aria-label="Fermer">×</button>' +
      '</div>' +
      '<div class="pm-card-body">' +
        '<div class="pm-card-info">' +
          '<h3 class="pm-card-title">' + projet.name + '</h3>' +
          '<span class="pm-card-arr">' + projet.arr + '</span>' +
        '</div>' +
        '<div class="pm-card-meta"><span>' + meta + '</span></div>' +
      '</div>' +
      '<div class="pm-card-cta">En savoir plus</div>';

    document.getElementById('pm-card-close').addEventListener('click', function(e) {
      e.stopPropagation();
      fermerCard();
    });

    if (estDesktop() && coordinates) {
      // Card cachée le temps de la mesurer / placer
      card.style.visibility    = 'hidden';
      card.style.width         = CARD_DESKTOP_W + 'px';
      card.style.bottom        = 'auto';
      card.style.left          = '0px';
      card.style.top           = '0px';
      card.style.transform     = 'none';
      card.style.opacity       = '0';
      card.style.pointerEvents = 'auto';

      // Si l'image change la hauteur de la card une fois chargée, on replace
      var img = card.querySelector('.pm-card-photo');
      if (img && !img.complete) {
        img.addEventListener('load', function() {
          if (projetEnCours === projet) placerCardDesktop();
        });
      }

      var projetOuvert = projet;
      requestAnimationFrame(function() {
        // Si la map bouge déjà (ex. clic cluster → easeTo), on attend la fin
        // sinon la position serait calculée sur l'ancienne vue.
        if (map.isMoving()) {
          map.once('moveend', function() {
            if (projetEnCours === projetOuvert) afficherCardDesktop();
          });
        } else {
          afficherCardDesktop();
        }
      });
    } else {
      card.classList.add('pm-card--bottom');
      requestAnimationFrame(function() {
        requestAnimationFrame(function() {
          card.classList.add('pm-card--visible');
        });
      });
    }
  }

  // ── Placement card desktop ─────────────────────────────────────

  // Zone dans laquelle la card a le droit d'être (en px, relatif au wrap de la carte).
  // Exclut le panneau de filtres à gauche et garde de la marge en bas (compteur / recentrer).
  function zoneUtileCard(wrap) {
    var W = wrap.clientWidth;
    var H = wrap.clientHeight;
    var zone = {
      left:   CARD_MARGE,
      top:    CARD_MARGE,
      right:  W - CARD_MARGE,
      bottom: H - CARD_MARGE_BAS,
      W: W,
      H: H
    };
    var panneau = document.getElementById('pm-filtres-desktop');
    if (panneau && panneau.offsetParent) {
      var wr = wrap.getBoundingClientRect();
      var pr = panneau.getBoundingClientRect();
      zone.left = Math.max(zone.left, Math.round(pr.right - wr.left) + CARD_MARGE);
    }
    return zone;
  }

  // Calcule left/top de la card : au-dessus du marker si ça rentre,
  // sinon en dessous, sinon bornée dans la zone (toujours entièrement visible).
  function calculerPlacementCard(point, cardW, cardH, zone) {
    var left = point.x - cardW / 2;
    left = Math.max(zone.left, Math.min(left, zone.right - cardW));

    var topDessus  = point.y - MARKER_RAYON - CARD_GAP - cardH;
    var topDessous = point.y + MARKER_RAYON + CARD_GAP;
    var markerDansZone = point.x >= zone.left && point.x <= zone.right;

    if (topDessus >= zone.top) {
      return { left: left, top: topDessus, ok: markerDansZone };
    }
    if (topDessous + cardH <= zone.bottom) {
      return { left: left, top: topDessous, ok: markerDansZone };
    }
    // Ni dessus ni dessous : on borne dans la zone (la card peut recouvrir le marker)
    var top = Math.max(zone.top, Math.min(topDessus, zone.bottom - cardH));
    return { left: left, top: top, ok: false };
  }

  // Décalage [dx, dy] à appliquer avec map.panBy() pour que la card tienne
  // au-dessus du marker et que le marker ne soit pas sous le panneau de filtres.
  // Retourne null si aucun déplacement n'est nécessaire.
  function calculerPanCard(point, cardW, cardH, zone) {
    var dx = 0, dy = 0;

    var minX = zone.left  + cardW / 2;
    var maxX = zone.right - cardW / 2;
    if (point.x < minX)      dx = point.x - minX;
    else if (point.x > maxX) dx = point.x - maxX;

    var topDessus     = point.y - MARKER_RAYON - CARD_GAP - cardH;
    var basDessous    = point.y + MARKER_RAYON + CARD_GAP + cardH;
    var tientVertical = topDessus >= zone.top || basDessous <= zone.bottom;
    if (!tientVertical) {
      // On descend le marker juste assez pour loger la card au-dessus
      var yCible = Math.min(zone.top + cardH + CARD_GAP + MARKER_RAYON, zone.bottom - MARKER_RAYON);
      dy = point.y - yCible;
    }

    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return null;
    return [Math.round(dx), Math.round(dy)];
  }

  // Place la card sur le marker du projet en cours (appelé à l'ouverture et à chaque move)
  function placerCardDesktop() {
    if (!cardOuverte || !projetEnCours || !estDesktop() || !map) return;
    var card = document.getElementById('pm-card');
    if (!card) return;
    var wrap = card.parentElement;

    var zone  = zoneUtileCard(wrap);
    var point = map.project([projetEnCours.lng, projetEnCours.lat]);

    // Marker sorti de la carte (l'utilisateur a déplacé la vue) → on ferme la card
    if (cardDesktopAffichee &&
        (point.x < 0 || point.x > zone.W || point.y < 0 || point.y > zone.H)) {
      fermerCard();
      return;
    }

    var pos = calculerPlacementCard(point, card.offsetWidth, card.offsetHeight, zone);
    card.style.left = Math.round(pos.left) + 'px';
    card.style.top  = Math.round(pos.top)  + 'px';
  }

  // Ouverture desktop : déplace la carte si besoin, puis affiche la card
  function afficherCardDesktop() {
    if (!cardOuverte || !projetEnCours || !map) return;
    var card = document.getElementById('pm-card');
    if (!card) return;
    var wrap = card.parentElement;

    var zone  = zoneUtileCard(wrap);
    var point = map.project([projetEnCours.lng, projetEnCours.lat]);
    var pan   = calculerPanCard(point, card.offsetWidth, card.offsetHeight, zone);

    var dejaAffichee = false;
    function montrer() {
      if (dejaAffichee || !cardOuverte) return;
      dejaAffichee = true;
      cardDesktopAffichee = true;
      placerCardDesktop();
      card.style.visibility = 'visible';
      card.style.opacity    = '1';
    }

    if (pan) {
      map.once('moveend', montrer);
      map.panBy(pan, { duration: CARD_PAN_DUREE });
      // Sécurité : si maxBounds bloque le déplacement, on affiche quand même
      setTimeout(montrer, CARD_PAN_DUREE + 150);
    } else {
      montrer();
    }
  }

  function fermerCard() {
    cardOuverte   = false;
    projetEnCours = null;
    cardDesktopAffichee = false;
    var card = document.getElementById('pm-card');
    if (card) {
      card.classList.remove('pm-card--visible');
      setTimeout(function() {
        card.classList.remove('pm-card--bottom');
        card.style.cssText = '';
        card.innerHTML     = '';
      }, 400);
    }
    if (activeMarkerEl) {
      var ap = activeMarkerEl.querySelector('.jc-pulse');
      if (ap) ap.removeAttribute('data-pulse-active');
      activeMarkerEl = null;
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  FILTRES SHEET
  // ══════════════════════════════════════════════════════════════

  function ouvrirFiltres() {
    document.getElementById('pm-filtres-sheet').classList.add('pm-sheet--visible');
    document.getElementById('pm-backdrop').classList.add('pm-backdrop--visible');
  }

  function fermerFiltres() {
    document.getElementById('pm-filtres-sheet').classList.remove('pm-sheet--visible');
    document.getElementById('pm-backdrop').classList.remove('pm-backdrop--visible');
  }

  function toggleType(nom) {
    if (filtreType.includes(nom)) filtreType = filtreType.filter(function(t){ return t !== nom; });
    else filtreType.push(nom);
    mettreAJour();
    if (map && map.isStyleLoaded()) zoomSurVisibles();
  }

  function toggleStatut(val) {
    if (filtreStatut.includes(val)) filtreStatut = filtreStatut.filter(function(s){ return s !== val; });
    else filtreStatut.push(val);
    mettreAJour();
    if (map && map.isStyleLoaded()) zoomSurVisibles();
  }

  // ══════════════════════════════════════════════════════════════
  //  GeoJSON ARRONDISSEMENTS
  // ══════════════════════════════════════════════════════════════

  function chargerLabelsArrondissements() {
    fetch(GEOJSON_URL)
      .then(function(r) { return r.json(); })
      .then(function(data) {
        data.features = data.features.map(function(f) {
          var num = f.properties.c_ar || f.properties.l_ar || '';
          f.properties._num = String(parseInt(num, 10));
          return f;
        });
        map.addSource('arr-labels', { type: 'geojson', data: data });
        map.addLayer({
          id: 'arr-num', type: 'symbol', source: 'arr-labels',
          filter: ['all', ['!=', ['get', '_num'], '12'], ['!=', ['get', '_num'], '16']],
          layout: {
            'text-field': ['get', '_num'],
            'text-font':  ['DIN Offc Pro Regular', 'Arial Unicode MS Regular'],
            'text-size':  13, 'text-anchor': 'center',
            'text-allow-overlap': false, 'symbol-avoid-edges': true,
          },
          paint:   { 'text-color': 'rgba(0,0,0,0.45)' },
          maxzoom: 14,
        });
        map.addSource('arr-labels-custom', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [
            { type: 'Feature', geometry: { type: 'Point', coordinates: [2.3897, 48.8396] }, properties: { _num: '12' } },
            { type: 'Feature', geometry: { type: 'Point', coordinates: [2.2720, 48.8560] }, properties: { _num: '16' } },
          ]},
        });
        map.addLayer({
          id: 'arr-num-custom', type: 'symbol', source: 'arr-labels-custom',
          layout: {
            'text-field': ['get', '_num'],
            'text-font':  ['DIN Offc Pro Regular', 'Arial Unicode MS Regular'],
            'text-size':  13, 'text-anchor': 'center',
          },
          paint:   { 'text-color': 'rgba(0,0,0,0.45)' },
          maxzoom: 14,
        });
        ajouterClusters();
        ajouterMarkers();
        calculerClusters(); // affichage immédiat clusters / points, sans attendre
        mettreAJour();
      })
      .catch(function(e) { console.warn('Labels arr:', e); });
  }

  // ══════════════════════════════════════════════════════════════
  //  CONSTRUCTION DOM
  // ══════════════════════════════════════════════════════════════

  function construireDOM() {
    var section = document.getElementById('projets-map-section');
    if (!section) return false;
    var cms = section.querySelector('.w-dyn-list');
    if (cms) cms.style.display = 'none';

    var topbar = document.createElement('div');
    topbar.className = 'pm-topbar';
    topbar.innerHTML =
      '<button class="pm-btn-affiner" id="pm-btn-affiner">' +
        '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M2 4h12M4 8h8M6 12h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>' +
        '<span>Affiner les résultats</span>' +
        '<span class="pm-badge" id="pm-filtre-badge" style="display:none">0</span>' +
        '<svg class="pm-chevron" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M6 4l4 4-4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '</button>' +
      '<div class="pm-chips-actifs" id="pm-chips-actifs"></div>';

    var mapWrap = document.createElement('div');
    mapWrap.className = 'pm-map-wrap';
    mapWrap.innerHTML =
      '<div class="pm-scroll-trap" id="pm-scroll-trap">' +
        '<div class="pm-scroll-trap-msg">' +
          '<svg width="20" height="20" viewBox="0 0 20 20" fill="none"><rect x="2" y="2" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.5"/><rect x="11" y="2" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.5"/><rect x="2" y="11" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.5"/><rect x="11" y="11" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.5"/></svg>' +
          '<span>Cliquez pour naviguer dans la carte</span>' +
        '</div>' +
      '</div>' +
      '<button class="pm-recentrer" id="pm-recentrer" title="Recentrer">' +
        '<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="3" stroke="currentColor" stroke-width="1.5"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>' +
      '</button>' +
      '<div id="pm-map"></div>' +
      '<div class="pm-map-gradient" aria-hidden="true"></div>' +
      // data-lenis-prevent : le panneau peut scroller en interne sur les petites hauteurs
      // (cf. CSS « ANTI-CHEVAUCHEMENT ») — Lenis ne doit pas intercepter la molette dessus
      '<div class="pm-filtres-desktop" id="pm-filtres-desktop" data-lenis-prevent>' +
        '<div class="pm-sheet-section"><span class="pm-sheet-label">Typologie</span><div class="pm-pills-desktop" id="pm-pills-desktop-type"></div></div>' +
        '<div class="pm-sheet-section"><span class="pm-sheet-label">Statut</span><div class="pm-pills-desktop">' +
          '<button class="pm-pill-desktop pm-pill" id="pm-pill-statut-en-cours" data-statut="En cours"><span>En cours</span><span class="pm-pill-radio"></span></button>' +
          '<button class="pm-pill-desktop pm-pill" id="pm-pill-statut-livre" data-statut="Livré"><span>Livré</span><span class="pm-pill-radio"></span></button>' +
        '</div></div>' +
      '</div>' +
      '<div class="pm-bottombar-desktop">' +
        '<span class="pm-compteur-label">Nombre de projets</span>' +
        '<span class="pm-compteur-nb" id="pm-compteur-nb-desktop">' + projets.length + '</span>' +
      '</div>' +
      '<div class="pm-card" id="pm-card"></div>' +
      '<div class="pm-backdrop" id="pm-backdrop" aria-hidden="true"></div>' +
      '<div class="pm-bottombar">' +
        '<span class="pm-compteur-label">Nombre de projets</span>' +
        '<span class="pm-compteur-nb" id="pm-compteur-nb">' + projets.length + '</span>' +
      '</div>' +
      '<div class="pm-filtres-sheet" id="pm-filtres-sheet">' +
        '<div class="pm-sheet-handle"></div>' +
        '<div class="pm-sheet-header"><span class="pm-sheet-titre">Affiner</span><button class="pm-sheet-close" id="pm-sheet-close">×</button></div>' +
        '<div class="pm-sheet-section"><span class="pm-sheet-label">Typologie</span><div class="pm-pills-row" id="pm-pills-mobile-type"></div></div>' +
        '<div class="pm-sheet-section"><span class="pm-sheet-label">Statut</span><div class="pm-pills-row">' +
          '<button class="pm-pill" id="pm-pill-statut-en-cours" data-statut="En cours"><span class="pm-pill-radio"></span>En cours</button>' +
          '<button class="pm-pill" id="pm-pill-statut-livre" data-statut="Livré"><span class="pm-pill-radio"></span>Livré</button>' +
        '</div></div>' +
        '<div class="pm-sheet-actions"><button class="pm-btn-reset" id="pm-btn-reset">Réinitialiser</button><button class="pm-btn-voir" id="pm-btn-voir">Voir ' + projets.length + ' projets</button></div>' +
      '</div>';

    section.prepend(mapWrap);
    section.prepend(topbar);

    var card = mapWrap.querySelector('#pm-card');
    if (card) {
      card.addEventListener('click', function(e) {
        if (e.target.closest('#pm-card-close')) return;
        if (!projetEnCours) return;
        window.location.href = '/projets/' + projetEnCours.slug;
      });
    }

    return true;
  }

  // ══════════════════════════════════════════════════════════════
  //  PILLS FILTRES
  // ══════════════════════════════════════════════════════════════

  function construirePills() {
    var ordre = ['Bureau', 'Résidentiel', 'Hôtellerie'];
    var tous  = {};
    projets.forEach(function(p) { if (p.type && !tous[p.type]) tous[p.type] = p.color; });
    var map2 = new Map();
    ordre.forEach(function(t) { if (tous[t]) map2.set(t, tous[t]); });
    Object.keys(tous).forEach(function(t) { if (!map2.has(t)) map2.set(t, tous[t]); });

    var cm = document.getElementById('pm-pills-mobile-type');
    var cd = document.getElementById('pm-pills-desktop-type');
    map2.forEach(function(color, nom) {
      if (cm) {
        var b = document.createElement('button');
        b.className      = 'pm-pill';
        b.dataset.pmType = nom;
        b.innerHTML      = '<span class="pm-pill-dot" style="background:' + color + '"></span>' + nom;
        b.addEventListener('click', function() { toggleType(nom); });
        cm.appendChild(b);
      }
      if (cd) {
        var b2 = document.createElement('button');
        b2.className      = 'pm-pill-desktop pm-pill';
        b2.dataset.pmType = nom;
        b2.innerHTML      = '<span>' + nom + '</span><span class="pm-pill-dot" style="background:' + color + '"></span>';
        b2.addEventListener('click', function() { toggleType(nom); });
        cd.appendChild(b2);
      }
    });
  }

  // ══════════════════════════════════════════════════════════════
  //  SCROLL TRAP
  // ══════════════════════════════════════════════════════════════

  function bindScrollTrap() {
    var trap = document.getElementById('pm-scroll-trap');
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
      trap.classList.add('pm-scroll-trap--actif');
      setTimeout(function() { trap.style.display = 'none'; }, 300);
    }

    trap.addEventListener('click', activerMap);

    var btnRecentrer = document.getElementById('pm-recentrer');
    if (btnRecentrer) {
      btnRecentrer.addEventListener('click', function(e) {
        e.stopPropagation();
        map.easeTo({
          center: window.innerWidth < 768
            ? [2.3488, 48.8650]
            : window.innerWidth < 992
              ? [2.3288, 48.8610]
              : [2.3200, 48.8610],
          zoom: window.innerWidth < 768
            ? 11.0
            : window.innerWidth < 992
              ? 11.3
              : 11.6,
          duration: 600
        });
      });
    }

    document.addEventListener('scroll', function() {
      var rect    = document.getElementById('projets-map-section').getBoundingClientRect();
      var visible = rect.top < window.innerHeight && rect.bottom > 0;
      if (!visible) {
        map.scrollZoom.disable();
        map.dragPan.disable();
        trap.style.display = '';
        trap.classList.remove('pm-scroll-trap--actif');
      }
    });

    setTimeout(desactiverMap, 800);
  }

  // ══════════════════════════════════════════════════════════════
  //  BIND EVENTS
  // ══════════════════════════════════════════════════════════════

  function intercepterLiensFiltres() {
    document.addEventListener('click', function(e) {
      var a = e.target.closest('a[href*="type="]');
      if (!a) return;
      var url = new URL(a.href, window.location.origin);
      if (url.pathname !== window.location.pathname) return;
      e.preventDefault();
      var typeMap = { 'bureau': 'Bureau', 'residentiel': 'Résidentiel', 'hotellerie': 'Hôtellerie' };
      var type    = url.searchParams.get('type');
      var valeur  = type && typeMap[type.toLowerCase()];
      if (valeur) {
        filtreType   = [valeur];
        filtreStatut = [];
        mettreAJour();
        if (map && map.isStyleLoaded()) zoomSurVisibles();
      }
      var section = document.getElementById('projets-map-section');
      if (section) {
        var offset = window.innerWidth >= 992
          ? parseFloat(getComputedStyle(document.documentElement).fontSize) * 4
          : parseFloat(getComputedStyle(document.documentElement).fontSize) * 2;
        window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth' });
      }
    });
  }

  function lireParamsURL() {
    var typeMap = { 'bureau': 'Bureau', 'residentiel': 'Résidentiel', 'hotellerie': 'Hôtellerie' };
    var params  = new URLSearchParams(window.location.search);
    var type    = params.get('type');
    if (type && typeMap[type.toLowerCase()]) {
      filtreType = [typeMap[type.toLowerCase()]];
      setTimeout(function() {
        var section = document.getElementById('projets-map-section');
        if (section) {
          var offset = window.innerWidth >= 992
            ? parseFloat(getComputedStyle(document.documentElement).fontSize) * 4
            : parseFloat(getComputedStyle(document.documentElement).fontSize) * 2;
          window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth' });
        }
      }, 600);
    }
    var hash = window.location.hash.replace('#', '').toLowerCase();
    if (hash && typeMap[hash]) {
      filtreType = [typeMap[hash]];
      setTimeout(function() {
        var section = document.getElementById('projets-map-section');
        if (section) {
          var offset = window.innerWidth >= 992
            ? parseFloat(getComputedStyle(document.documentElement).fontSize) * 4
            : parseFloat(getComputedStyle(document.documentElement).fontSize) * 2;
          window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth' });
        }
      }, 500);
    }
  }

  function bindEvents() {
    var ba = document.getElementById('pm-btn-affiner');
    if (ba) ba.addEventListener('click', ouvrirFiltres);

    var bc = document.getElementById('pm-sheet-close');
    if (bc) bc.addEventListener('click', fermerFiltres);

    var bd = document.getElementById('pm-backdrop');
    if (bd) bd.addEventListener('click', function() { fermerFiltres(); fermerCard(); });

    var bmap = document.getElementById('pm-map');
    if (bmap) bmap.addEventListener('click', function() { if (cardOuverte) fermerCard(); });

    document.querySelectorAll('[data-statut="En cours"]').forEach(function(el) {
      el.addEventListener('click', function() { toggleStatut('En cours'); });
    });
    document.querySelectorAll('[data-statut="Livré"]').forEach(function(el) {
      el.addEventListener('click', function() { toggleStatut('Livré'); });
    });

    var br = document.getElementById('pm-btn-reset');
    if (br) br.addEventListener('click', function() { filtreType = []; filtreStatut = []; mettreAJour(); });

    var bv = document.getElementById('pm-btn-voir');
    if (bv) bv.addEventListener('click', fermerFiltres);
  }

  // ══════════════════════════════════════════════════════════════
  //  INIT MAP
  // ══════════════════════════════════════════════════════════════

  function initMap() {
    mapboxgl.accessToken = MAPBOX_TOKEN;
    map = new mapboxgl.Map({
      container: 'pm-map', style: MAPBOX_STYLE,
      center: window.innerWidth < 768
        ? [2.3488, 48.8650]
        : window.innerWidth < 992
          ? [2.3288, 48.8610]
          : [2.3200, 48.8610],
      zoom: window.innerWidth < 768
        ? 11.2
        : window.innerWidth < 992
          ? 11.3
          : 11.6,
      minZoom: 10.8, maxZoom: 15,
      maxBounds: [[2.2000, 48.7800], [2.5500, 48.9500]],
      pitchWithRotate: false, dragRotate: false, touchPitch: false, attributionControl: false,
    });

    map.on('load', function() {
      chargerLabelsArrondissements();
      map.resize();
      setTimeout(function() { map.resize(); }, 200);
      setTimeout(function() { if (markers.length > 0) calculerClusters(); }, 1500);
    });

    map.on('zoomend', calculerClusters);
    map.on('moveend', calculerClusters);

    map.on('dragstart', function() {
      clusterEls.forEach(function(el) { el.style.opacity = '0'; });
    });
    map.on('dragend', calculerClusters);

    map.on('zoomstart', function(e) {
      if (e.originalEvent) {
        clusterEls.forEach(function(el) { el.style.opacity = '0'; });
      }
    });
    map.on('zoomend', calculerClusters);

    // Card desktop : elle suit son marker pendant les déplacements / zooms / resize
    map.on('move', function() {
      if (cardDesktopAffichee) placerCardDesktop();
    });
    map.on('resize', function() {
      if (cardDesktopAffichee) placerCardDesktop();
    });
  }

  // ══════════════════════════════════════════════════════════════
  //  INIT
  // ══════════════════════════════════════════════════════════════

  function init() {
    projets = lireProjetsCMS();
    if (!construireDOM()) return;
    lireParamsURL();
    construirePills();
    bindEvents();
    intercepterLiensFiltres();
    initMap();
    setTimeout(bindScrollTrap, 900);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.__projetsMap = { refresh: mettreAJour, fermerCard: fermerCard, getMap: function() { return map; } };

})();
