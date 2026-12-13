(function () {
  'use strict';

  const API_URL = 'https://script.google.com/macros/s/AKfycbw_hB2YcR0HZeOVRY_ss7egIQWqATVgZe3RtJXXvsY-ZvsYFVjUgInhJNN1I9EKYT0aTA/exec';
  const SESSION_KEY = 'gco_session_v1';
  const LOCAL_GEMELOS_KEY = 'gco_intranet_local_gemelos_v1';
  const LOCAL_BITACORA_KEY = 'gco_intranet_local_bitacora_v1';

  const DEFAULT_LEY_ITEMS = [
    { id: 'l1', item: 'Inscripción Registro Nacional de Administradores MINVU vigente', estado: 'En proceso', nota: '' },
    { id: 'l2', item: 'Reglamento de Copropiedad inscrito en CBR y actualizado a Ley 21.442', estado: 'En proceso', nota: '' },
    { id: 'l3', item: 'Póliza de seguro contra incendio espacios comunes vigente', estado: 'En proceso', nota: '' },
    { id: 'l4', item: 'Plan de Emergencia y Evacuación entregado a Bomberos y Carabineros', estado: 'En proceso', nota: '' },
    { id: 'l5', item: 'Certificación vigente de Ascensores (Ley 20.296)', estado: 'En proceso', nota: '' },
    { id: 'l6', item: 'Sello Verde Gas / Certificación periódica SEC', estado: 'En proceso', nota: '' },
    { id: 'l7', item: 'Lavado y desinfección semestral estanques agua potable', estado: 'En proceso', nota: '' },
    { id: 'l8', item: 'Mantención anual extintores, red húmeda y red seca', estado: 'En proceso', nota: '' },
    { id: 'l9', item: 'Asamblea Ordinaria anual y rendición de cuentas documentada', estado: 'En proceso', nota: '' },
    { id: 'l10', item: 'Comité de Administración vigente con acta reducida a escritura', estado: 'En proceso', nota: '' },
    { id: 'l11', item: 'Fondo Común de Reserva y proyección CapEx', estado: 'En proceso', nota: '' },
    { id: 'l12', item: 'Archivo completo de planos y recepciones (Carpeta Cero)', estado: 'En proceso', nota: '' },
  ];

  const state = {
    token: '',
    user: null,
    backendSupportsIntranet: true,
    adminSnapshot: null,
    gemelosById: {},
    bitacora: [],
    selectedId: '',
    selectedTower: 'ALL',
    selectedLevel: '',
    activeLayer: 'unidades',
    activeTab: 'edificio',
    planoSpecFilter: 'ALL',
    finPeriod: '',
    finMoraFilter: 'ALL',
    timelinePeriod: '',
    timelineTimer: null,
    asambleaSlide: 0,
    quorumPresentMap: {},
    mapStyle: 'dark',
    leafletMap: null,
    leafletBaseLayer: null,
    leafletLabelLayer: null,
    leafletMarkersLayer: null,
    leafletBounds: null,
  };

  const $ = (id) => document.getElementById(id);

  function esc(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function norm(str) {
    return String(str || '').trim().toLowerCase();
  }

  function loadLocalMap(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function saveLocalMap(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  async function apiGet(params) {
    const qs = new URLSearchParams(params).toString();
    const resp = await fetch(API_URL + '?' + qs, { method: 'GET' });
    return await resp.json();
  }

  async function apiPost(payload) {
    const resp = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    return await resp.json();
  }

  function showBanner(msg, withSyncBtn) {
    const el = $('status-banner');
    if (!msg) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }
    el.innerHTML = '<span>' + esc(msg) + '</span>' +
      (withSyncBtn ? '<button type="button" class="btn-emerald btn-sm" id="banner-sync-btn">☁️ Sincronizar ahora</button>' : '');
    el.classList.remove('hidden');
    const btn = $('banner-sync-btn');
    if (btn) btn.addEventListener('click', syncCurrentToCloud);
  }

  function getSavedAdminSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.token && parsed.user && norm(parsed.user.rol) === 'admin') {
        return parsed;
      }
    } catch (e) {}
    return null;
  }

  function initAuthScreen() {
    const saved = getSavedAdminSession();
    const resumeBox = $('login-existing-session');
    if (saved) {
      $('resume-user-label').textContent = (saved.user.nombre || saved.user.email) + ' (' + saved.user.email + ')';
      resumeBox.classList.remove('hidden');
      $('btn-resume-session').onclick = () => {
        state.token = saved.token;
        state.user = saved.user;
        enterShell();
      };
      $('btn-switch-account').onclick = () => {
        resumeBox.classList.add('hidden');
      };
    }

    $('login-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const errBox = $('login-error');
      errBox.classList.add('hidden');
      const btn = $('btn-login-submit');
      btn.disabled = true;
      btn.textContent = 'Verificando...';

      try {
        const res = await apiPost({
          action: 'login',
          email: $('login-email').value.trim(),
          password: $('login-password').value,
        });
        if (!res || !res.ok) {
          throw new Error((res && res.error) || 'Credenciales incorrectas.');
        }
        if (!res.user || norm(res.user.rol) !== 'admin') {
          throw new Error('Acceso denegado: la Intranet es exclusiva para rol Admin.');
        }
        state.token = res.token;
        state.user = res.user;
        localStorage.setItem(SESSION_KEY, JSON.stringify({ token: res.token, user: res.user }));
        enterShell();
      } catch (err) {
        errBox.textContent = err.message || 'Error al iniciar sesión.';
        errBox.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Ingresar a Intranet';
      }
    });
  }

  async function enterShell() {
    $('view-login').classList.add('hidden');
    $('app-shell').classList.remove('hidden');
    await loadAllData();
    if (state.leafletMap) {
      setTimeout(() => state.leafletMap.invalidateSize(), 120);
    }
  }

  async function loadAllData() {
    showBanner('Cargando cartera de comunidades y datos operativos...', false);
    const localGemelos = loadLocalMap(LOCAL_GEMELOS_KEY, {});
    const localBitacora = loadLocalMap(LOCAL_BITACORA_KEY, []);

    try {
      const res = await apiGet({ action: 'intranetData', token: state.token, edificio: 'ALL' });
      if (res && res.ok) {
        state.backendSupportsIntranet = true;
        state.adminSnapshot = res.adminSnapshot || {};
        state.gemelosById = {};
        (res.gemelos || []).forEach((g) => {
          if (g && g.edificioId) state.gemelosById[g.edificioId] = g;
        });
        // Combinar borradores locales si aún no existen en la nube
        Object.keys(localGemelos).forEach((k) => {
          if (!state.gemelosById[k]) {
            state.gemelosById[k] = Object.assign({ _localOnly: true }, localGemelos[k]);
          }
        });
        state.bitacora = res.bitacora || [];
        showBanner('', false);
      } else {
        throw new Error((res && res.error) || 'Fallback adminData');
      }
    } catch (e) {
      // Fallback elegante si Code.gs aún no fue actualizado en Apps Script
      state.backendSupportsIntranet = false;
      try {
        const adm = await apiGet({ action: 'adminData', token: state.token, edificio: 'ALL' });
        if (!adm || !adm.ok) throw new Error((adm && adm.error) || 'Sesión expirada.');
        state.adminSnapshot = adm;
        state.gemelosById = localGemelos;
        state.bitacora = localBitacora;
        showBanner(
          'Conectado en vivo con GCO App (adminData). Para sincronizar Gemelos Digitales y Drive en Google Sheets, actualiza backend/Code.gs en Apps Script. Mientras tanto puedes importar tu JSON local y trabajar normalmente.',
          false
        );
      } catch (err2) {
        showBanner('Error cargando sesión: ' + err2.message, false);
        return;
      }
    }

    ensureBaseCommunitiesFromSnapshot();
    populateQuickSelector();
    renderCartera();
    if (state.selectedId) {
      openBuilding(state.selectedId);
    }
  }

  function resolveBuildingRealName(edificioId, candidateName) {
    const clean = String(candidateName || '').trim();
    if (clean && norm(clean) !== norm(edificioId)) return clean;
    const snap = state.adminSnapshot || {};
    const edMatch = (snap.edificios || []).find((e) => norm(e.id) === norm(edificioId));
    if (edMatch && edMatch.nombre && norm(edMatch.nombre) !== norm(edificioId)) return edMatch.nombre;
    const eqMatch = (snap.equipos || []).find((eq) => norm(eq.edificioId) === norm(edificioId) && eq.nombreEdificio);
    if (eqMatch && eqMatch.nombreEdificio && norm(eqMatch.nombreEdificio) !== norm(edificioId)) return eqMatch.nombreEdificio;
    return clean || edificioId;
  }

  function ensureBaseCommunitiesFromSnapshot() {
    const snap = state.adminSnapshot || {};
    const list = (snap.edificios || []).filter((e) => norm(e.id) !== 'demo');
    list.forEach((ed) => {
      if (!state.gemelosById[ed.id]) {
        state.gemelosById[ed.id] = createEmptyGemelo(ed.id, resolveBuildingRealName(ed.id, ed.nombre));
      } else {
        state.gemelosById[ed.id].nombre = resolveBuildingRealName(ed.id, state.gemelosById[ed.id].nombre || ed.nombre);
      }
    });
    Object.keys(state.gemelosById).forEach((id) => {
      if (state.gemelosById[id]) {
        state.gemelosById[id].nombre = resolveBuildingRealName(id, state.gemelosById[id].nombre);
      }
    });
  }

  function createEmptyGemelo(edificioId, nombre) {
    return {
      edificioId: edificioId,
      nombre: nombre || edificioId,
      comuna: 'Concepción',
      lat: -36.8270,
      lng: -73.0503,
      driveFolderId: '',
      fichaLegal: {
        tipoCondominio: '',
        direccion: '',
        rolAvaluo: '',
        rutComunidad: '',
        superficieTotalM2: '',
        permisoEdificacion: '',
        recepcionDefinitiva: '',
        fechaRecepcion: '',
        certificadoCopropiedad: '',
        reglamentoCopropiedad: '',
        inmobiliaria: '',
        constructora: '',
        profesionales: [],
        certificadosRecepcion: [],
      },
      nivelesUnidades: [],
      planos: { categorias: [], archivos: [], subcarpetasVacias: [] },
      segurosGarantias: { poliza: { deducibles: [], plazosDenuncia: [], asistenciaCoberturas: [] }, lgucArt18: {} },
      materiales: [],
      emergenciasChecklist: {
        puntosCriticos: {},
        ley21442: JSON.parse(JSON.stringify(DEFAULT_LEY_ITEMS)),
      },
      asamblea: {
        titulo: 'Asamblea — ' + (nombre || edificioId),
        subtitulo: '',
        totalUnidadesQuorum: 0,
        ordenDelDia: [
          '1. Verificación de quórum',
          '2. Estado técnico e instalaciones críticas',
          '3. Planos, seguros y cumplimiento normativo',
          '4. Presupuesto y acuerdos',
        ],
        proximosPasos: [],
      },
    };
  }

  function getCommunityList() {
    const snap = state.adminSnapshot || {};
    const ccRows = (snap.controlCenter && snap.controlCenter.comunidades) || [];
    const ccMap = {};
    ccRows.forEach((c) => { ccMap[norm(c.id)] = c; });

    return Object.keys(state.gemelosById)
      .filter((id) => norm(id) !== 'demo')
      .map((id) => {
        const g = state.gemelosById[id];
        const cc = ccMap[norm(id)] || {};
        return { id: id, gemelo: g, cc: cc };
      });
  }

  function populateQuickSelector() {
    const sel = $('select-building-quick');
    const items = getCommunityList();
    sel.innerHTML = '<option value="">🗺️ Ver Mapa / Seleccionar edificio...</option>' +
      items.map((it) => '<option value="' + esc(it.id) + '">' + esc(it.gemelo.nombre || it.id) + ' (' + esc(it.id) + ')</option>').join('');
    sel.value = state.selectedId || '';
  }

  const COMUNA_COORDS = {
    talcahuano: [-36.7249, -73.1168],
    concepcion: [-36.8201, -73.0444],
    'concepción': [-36.8201, -73.0444],
    hualpen: [-36.7916, -73.1187],
    'hualpén': [-36.7916, -73.1187],
    'san pedro de la paz': [-36.8414, -73.1030],
    chiguayante: [-36.9255, -73.0285],
    penco: [-36.7405, -72.9953],
    coronel: [-37.0298, -73.1429],
  };

  function normalizeCoordNum(val, maxAbs) {
    let n = Number(val);
    if (!val || isNaN(n) || n === 0) return null;
    while (Math.abs(n) > maxAbs) n = n / 10;
    return n;
  }

  function resolveCommunityCoords(g, idx) {
    const lat = normalizeCoordNum(g.lat, 90);
    const lng = normalizeCoordNum(g.lng, 180);
    if (lat !== null && lng !== null) return [lat, lng];
    const com = norm(g.comuna);
    if (com && COMUNA_COORDS[com]) {
      const base = COMUNA_COORDS[com];
      return [base[0] + ((idx % 3) * 0.002), base[1] + (Math.floor(idx / 3) * 0.002)];
    }
    return [-36.815 + ((idx % 4) * 0.004), -73.055 + (Math.floor(idx / 4) * 0.004)];
  }

  function applyMapBaseLayer() {
    if (!state.leafletMap || typeof window.L === 'undefined') return;
    const L = window.L;
    const box = $('biobio-map');
    if (state.leafletBaseLayer) state.leafletMap.removeLayer(state.leafletBaseLayer);
    if (state.leafletLabelLayer) {
      state.leafletMap.removeLayer(state.leafletLabelLayer);
      state.leafletLabelLayer = null;
    }

    if (state.mapStyle === 'satellite') {
      box.classList.remove('gco-dark-tint');
      state.leafletBaseLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { attribution: '© Esri', maxZoom: 19 }
      ).addTo(state.leafletMap);
      state.leafletLabelLayer = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}{r}.png',
        { subdomains: 'abcd', maxZoom: 19, opacity: 0.9 }
      ).addTo(state.leafletMap);
    } else if (state.mapStyle === 'streets') {
      box.classList.remove('gco-dark-tint');
      state.leafletBaseLayer = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
        { attribution: '© OpenStreetMap · CARTO', subdomains: 'abcd', maxZoom: 19 }
      ).addTo(state.leafletMap);
    } else {
      box.classList.add('gco-dark-tint');
      state.leafletBaseLayer = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        { attribution: '© OpenStreetMap · CARTO', subdomains: 'abcd', maxZoom: 19 }
      ).addTo(state.leafletMap);
    }
  }

  function initOrUpdateMap(items) {
    const box = $('biobio-map');
    if (!box) return;
    if (typeof window.L === 'undefined') {
      box.innerHTML = '<div style="padding:24px;color:var(--text-muted);">Mapa interactivo no disponible sin conexión a CDN. Usa el listado de la derecha para abrir cada comunidad.</div>';
      return;
    }
    const L = window.L;
    if (!state.leafletMap) {
      state.leafletMap = L.map('biobio-map', { zoomControl: true, scrollWheelZoom: true }).setView([-36.77, -73.08], 12);
      applyMapBaseLayer();
      state.leafletMarkersLayer = L.layerGroup().addTo(state.leafletMap);
    }

    state.leafletMarkersLayer.clearLayers();
    const bounds = [];

    items.forEach((it, idx) => {
      const g = it.gemelo;
      const coords = resolveCommunityCoords(g, idx);
      bounds.push(coords);

      const atras = Number(it.cc.atrasadas || 0);
      const tks = Number(it.cc.ticketsAbiertos || 0);
      const eqCnt = it.cc.equipos !== undefined ? it.cc.equipos : getEquiposForBuilding(it.id).length;
      const planosCnt = (g.planos && g.planos.archivos ? g.planos.archivos.length : 0);
      const color = atras > 0 ? '#EF4444' : (tks > 0 ? '#F59E0B' : '#7CE089');
      const displayName = resolveBuildingRealName(it.id, g.nombre);
      const comunaLbl = g.comuna || 'Gran Concepción';

      const icon = L.divIcon({
        className: 'gco-div-icon',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
        html:
          '<div class="gco-map-pin" title="' + esc(displayName + ' · ' + comunaLbl) + '">' +
            '<span class="gco-pin-dot" style="background:' + color + ';"></span>' +
            '<div class="gco-pin-tag"><strong>' + esc(displayName) + '</strong><span>' + esc(comunaLbl) + '</span></div>' +
          '</div>',
      });

      const marker = L.marker(coords, { icon: icon }).addTo(state.leafletMarkersLayer);
      const statusTxt = atras > 0 ? (atras + ' mant. atrasadas') : (tks > 0 ? (tks + ' tickets abiertos') : 'Operación al día');
      const popupHtml =
        '<div style="font-size:0.84rem;line-height:1.45;">' +
          '<strong style="font-size:0.96rem;color:#7CE089;display:block;">' + esc(displayName) + '</strong>' +
          '<div style="color:#A9C2B3;margin-bottom:8px;">📍 ' + esc(comunaLbl) + ' · ID ' + esc(it.id) + '</div>' +
          '<div style="margin-bottom:8px;">' +
            '⚙️ <strong>' + eqCnt + '</strong> equipos · 📐 <strong>' + planosCnt + '</strong> planos<br>' +
            '🔔 Estado: <strong style="color:' + color + ';">' + esc(statusTxt) + '</strong>' +
          '</div>' +
          '<button type="button" class="btn-emerald btn-sm btn-full leaflet-open-gemelo" data-open-id="' + esc(it.id) + '">Abrir Gemelo Digital →</button>' +
        '</div>';

      marker.bindPopup(popupHtml);
      marker.on('popupopen', () => {
        const btn = document.querySelector('.leaflet-open-gemelo[data-open-id="' + it.id + '"]');
        if (btn) btn.onclick = () => openBuilding(it.id);
      });
    });

    if (bounds.length > 0) {
      state.leafletBounds = L.latLngBounds(bounds);
      state.leafletMap.fitBounds(state.leafletBounds, { padding: [65, 65], maxZoom: 14 });
    }
    setTimeout(() => { if (state.leafletMap) state.leafletMap.invalidateSize(); }, 80);
  }

  function renderCartera() {
    const items = getCommunityList();
    const snap = state.adminSnapshot || {};
    const cc = snap.controlCenter || {};

    const totalCom = items.length;
    const totalEquipos = cc.totalEquipos || (snap.equipos ? snap.equipos.length : 0);
    const atrasadas = cc.mantencionesAtrasadas || 0;
    const tickets = cc.ticketsPendientes || (snap.tickets ? snap.tickets.filter((t) => norm(t.estado) !== 'resuelto').length : 0);
    const conGemelo = items.filter((it) => (it.gemelo.nivelesUnidades || []).length > 0 || (it.gemelo.fichaLegal && it.gemelo.fichaLegal.recepcionDefinitiva)).length;

    $('cartera-kpis').innerHTML = [
      { l: 'Comunidades Activas', v: totalCom, s: conGemelo + ' con Gemelo Digital completo' },
      { l: 'Equipos Monitoreados', v: totalEquipos, s: atrasadas > 0 ? atrasadas + ' mantenciones atrasadas' : 'Sin atrasos críticos' },
      { l: 'Tickets Abiertos', v: tickets, s: 'Sincronizado en vivo desde GCO App' },
      { l: 'Bitácora Admin', v: state.bitacora.length, s: 'Notas estratégicas privadas' },
    ].map((k) => (
      '<div class="kpi-box"><div class="kpi-label">' + esc(k.l) + '</div><div class="kpi-val">' + esc(k.v) + '</div><div class="kpi-sub">' + esc(k.s) + '</div></div>'
    )).join('');

    initOrUpdateMap(items);
    renderCommunitiesList();
  }

  function renderCommunitiesList() {
    const q = norm($('search-communities').value);
    const items = getCommunityList().filter((it) => {
      if (!q) return true;
      const hay = norm(it.id + ' ' + it.gemelo.nombre + ' ' + it.gemelo.comuna);
      return hay.indexOf(q) !== -1;
    });

    if (items.length === 0) {
      $('communities-list').innerHTML = '<p class="muted-text">No hay comunidades que coincidan con el filtro.</p>';
      return;
    }

    $('communities-list').innerHTML = items.map((it) => {
      const g = it.gemelo;
      const pisos = (g.nivelesUnidades || []).length;
      const planos = (g.planos && g.planos.archivos ? g.planos.archivos.length : 0);
      const badge = g._localOnly
        ? '<span class="badge-pill badge-warn">Borrador local</span>'
        : (pisos > 0 ? '<span class="badge-pill">Gemelo activo</span>' : '<span class="badge-pill badge-muted">Sin ficha gemelo</span>');

      return (
        '<div class="comm-item" data-open-id="' + esc(it.id) + '">' +
          '<div class="comm-item-top">' +
            '<strong>' + esc(g.nombre || it.id) + '</strong>' +
            badge +
          '</div>' +
          '<div class="comm-item-meta">' +
            '<span>ID: ' + esc(it.id) + '</span>' +
            '<span>📍 ' + esc(g.comuna || 'Sin comuna') + '</span>' +
            '<span>🏢 ' + pisos + ' niveles</span>' +
            '<span>📐 ' + planos + ' planos</span>' +
            (it.cc.equipos !== undefined ? '<span>⚙️ ' + it.cc.equipos + ' equipos</span>' : '') +
          '</div>' +
        '</div>'
      );
    }).join('');

    $('communities-list').querySelectorAll('[data-open-id]').forEach((el) => {
      el.addEventListener('click', () => openBuilding(el.getAttribute('data-open-id')));
    });
  }

  function pickDefaultFinPeriod(meses) {
    if (!meses || meses.length === 0) return '';
    for (let i = meses.length - 1; i >= 0; i--) {
      if (Number(meses[i].totalPagado || 0) > 0) return meses[i].periodo;
    }
    return meses[meses.length - 1].periodo;
  }

  function openBuilding(edificioId) {
    if (!edificioId || !state.gemelosById[edificioId]) return;
    state.selectedId = edificioId;
    state.selectedTower = 'ALL';
    const g = state.gemelosById[edificioId];
    $('select-building-quick').value = edificioId;
    $('btn-nav-cartera').classList.remove('active');
    $('view-cartera').classList.add('hidden');
    $('view-building').classList.remove('hidden');

    $('topbar-context-title').textContent = (g.nombre || edificioId) + ' · Gemelo Digital';
    $('bld-title').textContent = g.nombre || edificioId;
    $('bld-id-badge').textContent = edificioId;

    const syncBadge = $('bld-sync-badge');
    if (g._localOnly) {
      syncBadge.textContent = 'Solo local (pendiente sincronizar)';
      syncBadge.className = 'badge-pill badge-warn';
      $('btn-sync-cloud').classList.remove('hidden');
    } else {
      syncBadge.textContent = g.actualizadoEn ? ('Actualizado: ' + g.actualizadoEn) : 'Sincronizado';
      syncBadge.className = 'badge-pill badge-muted';
      $('btn-sync-cloud').classList.add('hidden');
    }

    const legal = g.fichaLegal || {};
    $('bld-subtitle').textContent = [legal.direccion, g.comuna, legal.rutComunidad ? ('RUT ' + legal.rutComunidad) : '']
      .filter(Boolean).join(' · ') || 'Completa la ficha técnica y legal para potenciar este Gemelo Digital.';

    const niveles = g.nivelesUnidades || [];
    if (niveles.length > 0 && !niveles.some((n) => n.nivel === state.selectedLevel)) {
      state.selectedLevel = niveles[0].nivel;
    }

    const finMeses = (g.finanzasGC && g.finanzasGC.meses) || [];
    if (finMeses.length > 0) {
      const defPer = pickDefaultFinPeriod(finMeses);
      if (!finMeses.some((m) => m.periodo === state.finPeriod)) state.finPeriod = defPer;
      if (!finMeses.some((m) => m.periodo === state.timelinePeriod)) state.timelinePeriod = defPer;
    } else {
      state.finPeriod = '';
      state.timelinePeriod = '';
    }

    renderAllBuildingTabs();
  }

  function showCarteraView() {
    state.selectedId = '';
    $('select-building-quick').value = '';
    $('btn-nav-cartera').classList.add('active');
    $('view-building').classList.add('hidden');
    $('view-cartera').classList.remove('hidden');
    $('topbar-context-title').textContent = 'Gran Concepción — Cartera de Comunidades';
    renderCartera();
  }

  function getCurrentGemelo() {
    return state.gemelosById[state.selectedId];
  }

  function persistLocalGemelo(g) {
    const localMap = loadLocalMap(LOCAL_GEMELOS_KEY, {});
    localMap[g.edificioId] = g;
    saveLocalMap(LOCAL_GEMELOS_KEY, localMap);
  }

  async function syncCurrentToCloud() {
    const g = getCurrentGemelo();
    if (!g) return;
    if (!state.backendSupportsIntranet) {
      persistLocalGemelo(g);
      alert('Guardado en tu navegador. Para guardarlo en Google Sheets, recuerda actualizar backend/Code.gs en Apps Script.');
      return;
    }
    const btn = $('btn-save-gemelo-cloud');
    btn.disabled = true;
    btn.textContent = 'Guardando...';
    try {
      const clean = JSON.parse(JSON.stringify(g));
      delete clean._localOnly;
      const res = await apiPost({
        action: 'saveGemeloBuilding',
        token: state.token,
        gemelo: clean,
      });
      if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo guardar en Sheets.');
      state.gemelosById[g.edificioId] = res.gemelo || clean;
      persistLocalGemelo(state.gemelosById[g.edificioId]);
      showBanner('Cambios guardados en Google Sheets (' + g.nombre + ').', false);
      openBuilding(g.edificioId);
    } catch (err) {
      persistLocalGemelo(g);
      alert('Error al guardar en la nube (se respaldó localmente): ' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '💾 Guardar Cambios';
    }
  }

  function renderAllBuildingTabs() {
    renderTabEdificio();
    renderTabPlanos();
    renderTabFinanzas();
    renderTabFicha();
    renderTabOperacion();
    renderTabBitacora();
    renderTabAsamblea();
  }

  function fmtClp(val) {
    const n = Math.round(Number(val || 0));
    return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-CL');
  }

  function getFinUnitMap(g) {
    const map = {};
    const units = (g && g.finanzasGC && g.finanzasGC.unidades) || [];
    units.forEach((u) => {
      map[String(u.unidad || '').trim().toLowerCase()] = u;
    });
    return map;
  }

  function extractUnitFinKey(codigo) {
    const m = String(codigo || '').trim().match(/^(?:Depto|Oficina)\s+(.+)$/i);
    return m ? m[1].trim().toLowerCase() : String(codigo || '').trim().toLowerCase();
  }

  function hVal(entry, longKey, shortKey) {
    if (!entry) return 0;
    if (entry[longKey] !== undefined) return entry[longKey];
    if (entry[shortKey] !== undefined) return entry[shortKey];
    return 0;
  }

  function hStr(entry, longKey, shortKey) {
    if (!entry) return '';
    if (entry[longKey] !== undefined) return String(entry[longKey]);
    if (entry[shortKey] !== undefined) return String(entry[shortKey]);
    return '';
  }

  function openUnitHistoryModal(g, unitCode) {
    const finMap = getFinUnitMap(g);
    const finUnit = finMap[extractUnitFinKey(unitCode)] || finMap[norm(unitCode)];
    if (!finUnit) {
      openModal('Unidad ' + unitCode, '<p class="muted-text">No hay registros financieros cargados para esta unidad en ComunidadFeliz.</p>');
      return;
    }
    const meses = (g.finanzasGC && g.finanzasGC.meses) || [];
    const hist = finUnit.historial || {};
    const histCount = Object.keys(hist).length;
    const subs = (finUnit.subunidades || []).map((s) => s.nombre + ' (' + ((Number(s.prorrateo || 0) * 100).toFixed(3)) + '%)').join(', ');

    let html =
      '<div class="kpi-strip" style="margin-bottom:14px;">' +
        '<div class="kpi-box"><div class="kpi-label">Prorrateo Total</div><div class="kpi-val">' + esc(Number(finUnit.prorrateoPct || 0).toFixed(3)) + '%</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Balance Actual</div><div class="kpi-val" style="color:' + (finUnit.balanceActual < 0 ? 'var(--red)' : 'var(--emerald)') + ';">' + fmtClp(finUnit.balanceActual) + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Subunidades</div><div class="kpi-val" style="font-size:0.95rem;">' + esc(subs || 'Sin subunidades') + '</div></div>' +
      '</div>' +
      (meses.length > histCount && histCount > 0 ? '<p class="muted-text" style="margin-bottom:8px;font-size:0.78rem;">Mostrando los últimos ' + histCount + ' meses de detalle por unidad (el resumen global del edificio conserva ' + meses.length + ' meses).</p>' : '') +
      '<div class="fin-table-wrap"><table class="fin-table">' +
        '<thead><tr><th>Mes</th><th>GC Egresos</th><th>F. Reserva</th><th>Otros Fondos</th><th>Total Mes</th><th>Cap. Atrasado</th><th>Total Cobrado</th><th>Pagado</th><th>Saldo Pend.</th><th>Forma Pago</th><th>Estado</th></tr></thead><tbody>';

    meses.slice().reverse().forEach((m) => {
      const h = hist[m.periodo];
      if (!h) return;
      const mora = hVal(h, 'mesesMora', 'mm');
      const badgeCls = mora === 0 ? 'badge-pill' : (mora === 1 ? 'badge-warn' : 'badge-crit');
      html +=
        '<tr>' +
          '<td><strong>' + esc(m.periodo) + '</strong></td>' +
          '<td>' + fmtClp(hVal(h, 'gastoComunEgresos', 'gc')) + '</td>' +
          '<td>' + fmtClp(hVal(h, 'fondoReserva', 'fr')) + '</td>' +
          '<td>' + fmtClp(hVal(h, 'otrosFondos', 'of')) + '</td>' +
          '<td>' + fmtClp(hVal(h, 'totalMes', 'tm')) + '</td>' +
          '<td>' + fmtClp(hVal(h, 'capitalAtrasado', 'ca')) + '</td>' +
          '<td>' + fmtClp(hVal(h, 'totalCobrado', 'tc')) + '</td>' +
          '<td style="color:var(--emerald);">' + fmtClp(hVal(h, 'pagado', 'pg')) + '</td>' +
          '<td style="color:' + (hVal(h, 'saldoPendiente', 'sp') > 0 ? 'var(--amber)' : 'var(--text-muted)') + ';">' + fmtClp(hVal(h, 'saldoPendiente', 'sp')) + '</td>' +
          '<td>' + esc(hStr(h, 'formaPago', 'fm') || '--') + '</td>' +
          '<td><span class="badge-pill ' + badgeCls + '">' + esc(hStr(h, 'estado', 'es')) + (mora > 0 ? ' (' + mora + 'm)' : '') + '</span></td>' +
        '</tr>';
    });
    html += '</tbody></table></div>';
    openModal('Cartola Histórica Anonimizada — Unidad ' + finUnit.unidad, html);
  }

  /* ======================================================================
     TAB 1: EDIFICIO & PISOS
     ====================================================================== */
  function getEquiposForBuilding(edificioId) {
    const snap = state.adminSnapshot || {};
    return (snap.equipos || []).filter((eq) => norm(eq.edificioId) === norm(edificioId));
  }

  function planMatchesNivel(planoNivel, targetNivel) {
    const pn = String(planoNivel || '').trim();
    const tn = String(targetNivel || '').trim();
    if (!pn || !tn) return false;
    if (pn === tn) return true;
    if (pn.indexOf(',') !== -1) {
      return pn.split(',').map((s) => s.trim()).indexOf(tn) !== -1;
    }
    if (pn === '2-6' && /^\d+$/.test(tn) && Number(tn) >= 2 && Number(tn) <= 6) return true;
    return false;
  }

  function renderTabEdificio() {
    const g = getCurrentGemelo();
    const niveles = g.nivelesUnidades || [];
    const stack = $('tower-levels');
    const towerBar = $('tower-filter-bar');
    const finMeses = (g.finanzasGC && g.finanzasGC.meses) || [];
    const finMap = getFinUnitMap(g);
    const isFinLayer = (state.activeLayer === 'morosidad' || state.activeLayer === 'gc');

    const towers = Array.from(new Set(niveles.map((n) => n.torre).filter(Boolean)));
    if (towerBar) {
      if (towers.length >= 2) {
        towerBar.classList.remove('hidden');
        const tChips = [{ id: 'ALL', lbl: 'Todas (' + niveles.length + ' niveles)' }].concat(
          towers.map((t) => ({ id: t, lbl: t }))
        );
        towerBar.innerHTML = tChips.map((c) => (
          '<button type="button" class="chip-btn' + (state.selectedTower === c.id ? ' active' : '') + '" data-tower="' + esc(c.id) + '">' + esc(c.lbl) + '</button>'
        )).join('');
        towerBar.querySelectorAll('[data-tower]').forEach((b) => {
          b.addEventListener('click', () => {
            state.selectedTower = b.getAttribute('data-tower');
            renderTabEdificio();
          });
        });
      } else {
        towerBar.classList.add('hidden');
        towerBar.innerHTML = '';
      }
    }

    const nivelesVisibles = (towers.length >= 2 && state.selectedTower !== 'ALL')
      ? niveles.filter((n) => n.torre === state.selectedTower)
      : niveles;
    if (nivelesVisibles.length > 0 && !nivelesVisibles.some((n) => n.nivel === state.selectedLevel)) {
      state.selectedLevel = nivelesVisibles[0].nivel;
    }

    const tlBar = $('timeline-bar');
    if (isFinLayer && finMeses.length > 0) {
      tlBar.classList.remove('hidden');
      const selTl = $('select-timeline-month');
      selTl.innerHTML = finMeses.map((m) => '<option value="' + esc(m.periodo) + '">' + esc(m.etiqueta || m.periodo) + '</option>').join('');
      selTl.value = state.timelinePeriod || pickDefaultFinPeriod(finMeses);
    } else {
      tlBar.classList.add('hidden');
      if (state.timelineTimer) {
        clearInterval(state.timelineTimer);
        state.timelineTimer = null;
        $('btn-play-timeline').textContent = '▶ Reproducir';
      }
    }

    if (nivelesVisibles.length === 0) {
      stack.innerHTML = '<div class="lguc-item"><p>Este edificio aún no tiene estructura de pisos cargada.</p><button type="button" class="btn-emerald btn-sm" id="btn-seed-hint">📥 Importar JSON</button></div>';
      const hint = $('btn-seed-hint');
      if (hint) hint.onclick = () => $('hidden-json-input').click();
      $('level-detail-card').innerHTML = '<p class="muted-text">Selecciona o importa una estructura de pisos para explorar unidades y planos por nivel.</p>';
    } else {
      const planosAll = (g.planos && g.planos.archivos) || [];
      const equiposAll = getEquiposForBuilding(g.edificioId);
      const activePer = state.timelinePeriod || pickDefaultFinPeriod(finMeses);

      stack.innerHTML = nivelesVisibles.map((nv) => {
        const isSub = String(nv.nivel).indexOf('-') === 0;
        const active = nv.nivel === state.selectedLevel ? ' active' : '';
        const subCls = isSub ? ' subterranean' : '';
        const units = nv.unidades || [];
        const levelPlanos = planosAll.filter((p) => planMatchesNivel(p.nivel, nv.nivel));

        let metricBadge = '';
        let badgeCls = 'badge-muted';
        if (state.activeLayer === 'unidades') {
          metricBadge = units.length + ' unid.';
        } else if (state.activeLayer === 'morosidad' || state.activeLayer === 'gc') {
          let moraCnt = 0;
          let sumCobro = 0;
          let tracked = 0;
          units.forEach((u) => {
            const fu = finMap[extractUnitFinKey(u.codigo)];
            if (fu && fu.historial && fu.historial[activePer]) {
              tracked++;
              const h = fu.historial[activePer];
              if (hVal(h, 'mesesMora', 'mm') > 0) moraCnt++;
              sumCobro += hVal(h, 'totalMes', 'tm');
            }
          });
          if (state.activeLayer === 'morosidad') {
            metricBadge = tracked ? (moraCnt > 0 ? moraCnt + ' en mora / ' + tracked : '✓ Al día (' + tracked + ')') : 'Sin datos';
            badgeCls = moraCnt > 0 ? 'badge-warn' : (tracked ? '' : 'badge-muted');
          } else {
            metricBadge = tracked ? fmtClp(sumCobro) : 'Sin datos';
            badgeCls = 'badge-blue';
          }
        } else if (state.activeLayer === 'planos') {
          metricBadge = levelPlanos.length + ' planos';
        } else {
          metricBadge = isSub && nv.nivel === '-3' ? equiposAll.length + ' eq. centrales' : (nv.espaciosComunes || []).length + ' zonas';
        }

        const codeTxt = nv.codigoCorto || ('Piso ' + nv.nivel);
        return (
          '<div class="level-row' + active + subCls + '" data-nivel="' + esc(nv.nivel) + '">' +
            '<div class="level-code">' + esc(codeTxt) + '</div>' +
            '<div><strong>' + esc(nv.nombre) + '</strong><div class="level-uso">' + esc(nv.uso) + '</div></div>' +
            '<span class="badge-pill ' + badgeCls + '">' + esc(metricBadge) + '</span>' +
          '</div>'
        );
      }).join('');

      stack.querySelectorAll('[data-nivel]').forEach((row) => {
        row.addEventListener('click', () => {
          state.selectedLevel = row.getAttribute('data-nivel');
          renderTabEdificio();
        });
      });

      const currentNv = nivelesVisibles.find((n) => n.nivel === state.selectedLevel) || nivelesVisibles[0];
      renderLevelDetail(currentNv, g);
    }

    renderCriticalPoints(g);
  }

  function renderLevelDetail(nv, g) {
    const units = nv.unidades || [];
    const planosAll = (g.planos && g.planos.archivos) || [];
    const levelPlanos = planosAll.filter((p) => planMatchesNivel(p.nivel, nv.nivel));
    const equipos = getEquiposForBuilding(g.edificioId);
    const finMap = getFinUnitMap(g);
    const finMeses = (g.finanzasGC && g.finanzasGC.meses) || [];
    const activePer = state.timelinePeriod || pickDefaultFinPeriod(finMeses);

    const totalM2 = units.reduce((acc, u) => acc + Number(u.m2 || 0), 0);
    const m2Txt = totalM2 > 0 ? (' (' + totalM2.toFixed(2) + ' m²)') : '';

    let html =
      '<div class="card-head">' +
        '<div><h2>' + esc(nv.nombre) + '</h2><p>' + esc(nv.uso) + ' · ' + units.length + ' unidades' + m2Txt + '</p></div>' +
        '<span class="badge-pill">' + esc(nv.codigoCorto || ('Nivel ' + nv.nivel)) + '</span>' +
      '</div>';

    if ((nv.espaciosComunes || []).length > 0) {
      html += '<div style="margin-bottom:12px;"><strong>Espacios e instalaciones del nivel:</strong><div class="chips-wrap" style="margin-top:6px;">' +
        nv.espaciosComunes.map((e) => '<span class="badge-pill badge-blue">' + esc(e) + '</span>').join('') +
      '</div></div>';
    }

    if (levelPlanos.length > 0) {
      html += '<div style="margin-bottom:12px;"><strong>Planos asignados a este nivel (' + levelPlanos.length + '):</strong><div class="chips-wrap" style="margin-top:6px;">' +
        levelPlanos.map((p) => (
          p.url
            ? '<button type="button" class="chip-btn open-plano-btn" data-url="' + esc(p.previewUrl || p.url) + '" data-title="' + esc(p.nombre) + '">📐 ' + esc(p.nombre) + '</button>'
            : '<span class="badge-pill badge-muted">📐 ' + esc(p.nombre) + '</span>'
        )).join('') +
      '</div></div>';
    }

    if (state.activeLayer === 'equipos' && equipos.length > 0) {
      html += '<div><strong>Equipos del edificio (GCO App):</strong><div class="ops-list" style="margin-top:8px;max-height:220px;">' +
        equipos.map((eq) => (
          '<div class="ops-row"><strong>' + esc(eq.nombre) + '</strong> · ' + esc(eq.empresa || 'Sin empresa') + ' <span class="badge-pill">' + esc(eq.semaforo ? eq.semaforo.etiquetaCorta : '') + '</span></div>'
        )).join('') +
      '</div></div>';
    } else if (units.length > 0) {
      html += '<div><strong>Unidades en este nivel (clic para ver historial si aplica):</strong><div class="units-grid">' +
        units.map((u) => {
          const d = norm(u.destino);
          const fu = finMap[extractUnitFinKey(u.codigo)];
          const h = (fu && fu.historial && activePer) ? fu.historial[activePer] : null;
          let cls = d.indexOf('oficina') !== -1 ? ' oficina' : (d.indexOf('bodega') !== -1 ? ' bodega' : (d.indexOf('estac') !== -1 ? ' estac' : ''));
          let extra = '';
          if (fu) {
            cls += ' clickable';
            if ((state.activeLayer === 'morosidad' || state.activeLayer === 'gc') && h) {
              const mora = hVal(h, 'mesesMora', 'mm');
              cls += ' mora-' + Math.min(3, mora);
              extra = state.activeLayer === 'gc'
                ? '<div style="margin-top:3px;font-size:0.75rem;color:var(--text);">Mes: ' + fmtClp(hVal(h, 'totalMes', 'tm')) + '</div>'
                : '<div style="margin-top:3px;font-size:0.75rem;color:var(--text);">' + (mora === 0 ? '✓ Al día' : ('Saldo: ' + fmtClp(hVal(h, 'saldoPendiente', 'sp')))) + '</div>';
            } else if (u.prorrateoPct) {
              extra = '<div style="margin-top:3px;font-size:0.74rem;color:var(--emerald);">Prorr: ' + Number(u.prorrateoPct).toFixed(3) + '%</div>';
            }
          }
          const subMeta = esc(u.destino) + (u.m2 ? (' · ' + esc(u.m2) + ' m²') : '');
          return '<div class="unit-tile' + cls + '"' + (fu ? ' data-unit-code="' + esc(u.codigo) + '"' : '') + '><strong>' + esc(u.codigo) + '</strong><span>' + subMeta + '</span>' + extra + '</div>';
        }).join('') +
      '</div></div>';
    }

    $('level-detail-card').innerHTML = html;
    $('level-detail-card').querySelectorAll('.open-plano-btn').forEach((b) => {
      b.addEventListener('click', () => openPdfPreviewModal(b.getAttribute('data-title'), b.getAttribute('data-url')));
    });
    $('level-detail-card').querySelectorAll('[data-unit-code]').forEach((el) => {
      el.addEventListener('click', () => openUnitHistoryModal(g, el.getAttribute('data-unit-code')));
    });
  }

  function renderCriticalPoints(g) {
    const pts = (g.emergenciasChecklist && g.emergenciasChecklist.puntosCriticos) || {};
    const labels = [
      ['tableroGeneralElectrico', 'Tablero General Eléctrico'],
      ['medidoresElectricos', 'Medidores Eléctricos'],
      ['salaBombasEstanques', 'Sala de Bombas y Estanques'],
      ['corteGas', 'Corte de Gas y Medidores'],
      ['redInerteBomberos', 'Red Inerte / Bomberos'],
      ['llaveDuchaBasura', 'Llave Ducha Ducto Basura'],
      ['ascensor', 'Ascensor(es) / Llave Rescate'],
      ['grupoElectrogeno', 'Grupo Electrógeno'],
      ['puntoReunion', 'Punto de Reunión / Zona Seguridad'],
    ];
    $('critical-points-view').innerHTML = '<div class="kv-list">' +
      labels.map(([k, lbl]) => '<div class="kv-item"><span>' + esc(lbl) + '</span>' + esc(pts[k] || 'Por completar') + '</div>').join('') +
    '</div>';

    const form = $('critical-points-form');
    form.innerHTML = labels.map(([k, lbl]) => (
      '<label class="field"><span>' + esc(lbl) + '</span><input type="text" name="' + esc(k) + '" value="' + esc(pts[k] || '') + '"></label>'
    )).join('') + '<div class="row-actions"><button type="submit" class="btn-emerald btn-sm">Guardar Puntos Críticos</button><button type="button" id="btn-cancel-crit" class="btn-ghost btn-sm">Cancelar</button></div>';

    form.onsubmit = (ev) => {
      ev.preventDefault();
      if (!g.emergenciasChecklist) g.emergenciasChecklist = {};
      const next = {};
      labels.forEach(([k]) => { next[k] = form.elements[k].value.trim(); });
      g.emergenciasChecklist.puntosCriticos = next;
      form.classList.add('hidden');
      $('critical-points-view').classList.remove('hidden');
      persistLocalGemelo(g);
      renderCriticalPoints(g);
      syncCurrentToCloud();
    };
    const cancelBtn = $('btn-cancel-crit');
    if (cancelBtn) {
      cancelBtn.onclick = () => {
        form.classList.add('hidden');
        $('critical-points-view').classList.remove('hidden');
      };
    }
  }

  /* ======================================================================
     TAB 2: PLANOS & CARPETA CERO
     ====================================================================== */
  function renderTabPlanos() {
    const g = getCurrentGemelo();
    const planos = g.planos || { categorias: [], archivos: [], subcarpetasVacias: [] };
    $('input-drive-folder').value = g.driveFolderId || planos.driveRootId || '';
    $('planos-meta-text').textContent = planos.escaneadoEn
      ? ('Último índice: ' + planos.escaneadoEn + ' · Carpeta: ' + (planos.driveRootName || 'Drive'))
      : 'Pega el link de la carpeta Planos del edificio en Google Drive para indexar todos los PDFs automáticamente.';

    const cats = planos.categorias || [];
    const completas = cats.filter((c) => c.estado !== 'faltante' && Number(c.cantidad) > 0).length;
    const faltantes = cats.filter((c) => c.estado === 'faltante' || Number(c.cantidad) === 0);

    $('planos-kpis').innerHTML = [
      { l: 'Archivos Indexados', v: (planos.archivos || []).length, s: 'Planos, permisos y certificados' },
      { l: 'Especialidades OK', v: completas + ' / ' + cats.length, s: 'Carpetas con respaldo' },
      { l: 'Carpetas Vacías', v: faltantes.length, s: faltantes.length ? 'Requiere solicitud DOM/Inmob.' : 'Carpeta Cero completa' },
    ].map((k) => '<div class="kpi-box"><div class="kpi-label">' + esc(k.l) + '</div><div class="kpi-val">' + esc(k.v) + '</div><div class="kpi-sub">' + esc(k.s) + '</div></div>').join('');

    $('planos-alerts').innerHTML = faltantes.length > 0
      ? '<div class="alert-error" style="margin-bottom:12px;">⚠️ Atención documental: faltan archivos en <strong>' + faltantes.map((f) => esc(f.nombre)).join(', ') + '</strong>.</div>'
      : '';

    const specs = ['ALL'].concat(Array.from(new Set((planos.archivos || []).map((a) => a.especialidad).filter(Boolean))));
    $('planos-spec-chips').innerHTML = specs.map((sp) => (
      '<button type="button" class="chip-btn' + (state.planoSpecFilter === sp ? ' active' : '') + '" data-spec="' + esc(sp) + '">' + (sp === 'ALL' ? 'Todas las especialidades' : esc(sp)) + '</button>'
    )).join('');

    $('planos-spec-chips').querySelectorAll('[data-spec]').forEach((b) => {
      b.addEventListener('click', () => {
        state.planoSpecFilter = b.getAttribute('data-spec');
        renderTabPlanos();
      });
    });

    const q = norm($('search-planos').value);
    const list = (planos.archivos || []).filter((a) => {
      if (state.planoSpecFilter !== 'ALL' && a.especialidad !== state.planoSpecFilter) return false;
      if (!q) return true;
      return norm(a.nombre + ' ' + a.especialidad + ' ' + a.nivel + ' ' + a.carpeta).indexOf(q) !== -1;
    });

    if (list.length === 0) {
      $('planos-table-wrap').innerHTML = '<p class="muted-text">No hay planos indexados con este filtro. Usa "Indexar desde Google Drive" o agrega un enlace manual.</p>';
      return;
    }

    $('planos-table-wrap').innerHTML = list.map((a) => (
      '<div class="plano-card">' +
        '<div>' +
          '<div class="row-actions" style="justify-content:space-between;margin-bottom:6px;">' +
            '<span class="badge-pill badge-blue">' + esc(a.especialidad || 'General') + '</span>' +
            '<span class="badge-pill badge-muted">Nivel ' + esc(a.nivel || 'General') + '</span>' +
          '</div>' +
          '<strong>' + esc(a.nombre) + '</strong>' +
          '<div class="muted-text" style="font-size:0.78rem;">' + esc(a.carpeta || '') + '</div>' +
        '</div>' +
        '<div class="row-actions">' +
          (a.url
            ? '<button type="button" class="btn-emerald btn-sm btn-preview-pdf" data-url="' + esc(a.previewUrl || a.url) + '" data-title="' + esc(a.nombre) + '">👁️ Previsualizar</button>' +
              '<a href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">Drive ↗</a>'
            : '<span class="muted-text" style="font-size:0.76rem;">Falta indexar carpeta Drive para enlace directo</span>') +
        '</div>' +
      '</div>'
    )).join('');

    $('planos-table-wrap').querySelectorAll('.btn-preview-pdf').forEach((btn) => {
      btn.addEventListener('click', () => openPdfPreviewModal(btn.getAttribute('data-title'), btn.getAttribute('data-url')));
    });
  }

  /* ======================================================================
     TAB 2B: GASTO COMÚN, PRORRATEOS & MOROSIDAD
     ====================================================================== */
  function buildFinChartSvg(meses) {
    if (!meses || meses.length === 0) return '<p class="muted-text">Sin datos mensuales aún.</p>';
    const displayMeses = meses.length > 12 ? meses.slice(meses.length - 12) : meses;
    const w = 680, h = 230, padL = 56, padR = 16, padT = 18, padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxVal = Math.max(1, ...displayMeses.map((m) => Math.max(m.totalCobrado || 0, m.totalPagado || 0, m.totalEgresos || 0, m.totalEmitidoMes || 0)));
    const grpW = plotW / displayMeses.length;
    const barW = Math.min(20, Math.max(5, (grpW - 10) / 3));

    let bars = '';
    displayMeses.forEach((m, i) => {
      const x0 = padL + i * grpW + (grpW - barW * 3 - 4) / 2;
      const items = [
        { val: m.totalEmitidoMes || 0, col: '#2E7D32' },
        { val: m.totalPagado || 0, col: '#7CE089' },
        { val: m.totalEgresos || 0, col: '#F59E0B' },
      ];
      items.forEach((it, bi) => {
        const bh = Math.round((it.val / maxVal) * plotH);
        const bx = x0 + bi * (barW + 2);
        const by = padT + (plotH - bh);
        bars += '<rect x="' + bx.toFixed(1) + '" y="' + by + '" width="' + barW.toFixed(1) + '" height="' + bh + '" rx="2" fill="' + it.col + '"><title>' + esc(m.periodo + ': ' + fmtClp(it.val)) + '</title></rect>';
      });
      const shortLbl = displayMeses.length > 7 ? String(m.periodo).slice(2) : String(m.periodo);
      bars += '<text x="' + (padL + i * grpW + grpW / 2).toFixed(1) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#A9C2B3" font-size="10">' + esc(shortLbl) + '</text>';
    });

    const midY = padT + plotH / 2;
    const grid =
      '<line x1="' + padL + '" y1="' + padT + '" x2="' + (w - padR) + '" y2="' + padT + '" stroke="rgba(124,224,137,0.14)"/>' +
      '<line x1="' + padL + '" y1="' + midY + '" x2="' + (w - padR) + '" y2="' + midY + '" stroke="rgba(124,224,137,0.14)"/>' +
      '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(124,224,137,0.3)"/>' +
      '<text x="' + (padL - 6) + '" y="' + (padT + 4) + '" text-anchor="end" fill="#A9C2B3" font-size="10">$' + Math.round(maxVal / 1000000 * 10) / 10 + 'M</text>' +
      '<text x="' + (padL - 6) + '" y="' + (midY + 4) + '" text-anchor="end" fill="#A9C2B3" font-size="10">$' + Math.round(maxVal / 2000000 * 10) / 10 + 'M</text>';

    return (
      '<svg viewBox="0 0 ' + w + ' ' + h + '" class="chart-svg">' + grid + bars + '</svg>' +
      '<div class="chart-legend">' +
        '<span><i class="dot" style="background:#2E7D32"></i> Emitido Mes</span>' +
        '<span><i class="dot" style="background:#7CE089"></i> Recaudado / Pagado</span>' +
        '<span><i class="dot" style="background:#F59E0B"></i> Egresos Reales</span>' +
        (meses.length > 12 ? '<span class="muted-text">(Últimos 12 de ' + meses.length + ' meses)</span>' : '') +
      '</div>'
    );
  }

  function renderTabFinanzas() {
    const g = getCurrentGemelo();
    const fin = g.finanzasGC;
    if (!fin || !Array.isArray(fin.meses) || fin.meses.length === 0) {
      $('select-fin-month').innerHTML = '<option value="">Sin datos</option>';
      $('finanzas-kpis').innerHTML = '<div class="lguc-item" style="grid-column:1/-1;">Este edificio aún no tiene históricos de ComunidadFeliz cargados. Usa el script <code>importar_comunidad_feliz.ps1</code> o importa su JSON.</div>';
      $('finanzas-chart-wrap').innerHTML = '';
      $('finanzas-fondos-wrap').innerHTML = '';
      $('finanzas-mora-chips').innerHTML = '';
      $('finanzas-units-table').innerHTML = '';
      return;
    }

    const sel = $('select-fin-month');
    sel.innerHTML = fin.meses.map((m) => '<option value="' + esc(m.periodo) + '">' + esc(m.etiqueta || m.periodo) + '</option>').join('');
    const activePer = state.finPeriod && fin.meses.some((m) => m.periodo === state.finPeriod)
      ? state.finPeriod
      : pickDefaultFinPeriod(fin.meses);
    state.finPeriod = activePer;
    sel.value = activePer;

    const pm = fin.meses.find((m) => m.periodo === activePer) || fin.meses[fin.meses.length - 1];
    $('finanzas-kpis').innerHTML = [
      { l: 'Emitido del Mes', v: fmtClp(pm.totalEmitidoMes), s: (fin.totalUnidadesFinancieras || 0) + ' unidades financieras' },
      { l: 'Total Cobrado (c/saldo)', v: fmtClp(pm.totalCobrado), s: 'Egresos reales: ' + fmtClp(pm.totalEgresos) },
      { l: 'Recaudado / Pagado', v: fmtClp(pm.totalPagado), s: 'Eficacia cobro: ' + (pm.tasaRecaudacionPct || 0) + '%' },
      { l: 'Saldo Pendiente', v: fmtClp(pm.totalSaldoPendiente), s: (pm.unidadesMora3Plus || 0) + ' unidades con ≥3 meses mora' },
      { l: 'Suma Prorrateo', v: (fin.sumaProrrateoPct || 0) + '%', s: 'Al día: ' + (pm.unidadesAlDia || 0) + ' · En mora: ' + ((pm.unidadesMora1 || 0) + (pm.unidadesMora2 || 0) + (pm.unidadesMora3Plus || 0)) },
    ].map((k) => '<div class="kpi-box"><div class="kpi-label">' + esc(k.l) + '</div><div class="kpi-val" style="font-size:1.3rem;">' + esc(k.v) + '</div><div class="kpi-sub">' + esc(k.s) + '</div></div>').join('');

    $('finanzas-chart-wrap').innerHTML = buildFinChartSvg(fin.meses);

    const fondos = fin.fondos || [];
    $('finanzas-fondos-wrap').innerHTML = fondos.length === 0
      ? '<p class="muted-text">Sin fondos detallados en la cartola.</p>'
      : fondos.map((f) => (
          '<div class="ops-row"><div class="row-actions" style="justify-content:space-between;"><strong>' + esc(f.nombre) + '</strong><span class="badge-pill ' + (f.saldoMes < 0 ? 'badge-crit' : 'badge-pill') + '">Saldo: ' + fmtClp(f.saldoMes) + '</span></div><div class="muted-text" style="font-size:0.78rem;">Ref ' + esc(f.periodoRef) + ' · Cobrado mes: ' + fmtClp(f.cobradoMes) + ' · Recaudado: ' + fmtClp(f.recaudadoMes) + '</div></div>'
        )).join('');

    const moraChips = [
      { id: 'ALL', lbl: 'Todas (' + (fin.unidades || []).length + ')' },
      { id: '0', lbl: 'Al día (' + (pm.unidadesAlDia || 0) + ')' },
      { id: '1', lbl: '1 mes (' + (pm.unidadesMora1 || 0) + ')' },
      { id: '2', lbl: '2 meses (' + (pm.unidadesMora2 || 0) + ')' },
      { id: '3', lbl: '3+ meses (' + (pm.unidadesMora3Plus || 0) + ')' },
    ];
    $('finanzas-mora-chips').innerHTML = moraChips.map((c) => (
      '<button type="button" class="chip-btn' + (state.finMoraFilter === c.id ? ' active' : '') + '" data-mf="' + c.id + '">' + esc(c.lbl) + '</button>'
    )).join('');
    $('finanzas-mora-chips').querySelectorAll('[data-mf]').forEach((b) => {
      b.addEventListener('click', () => {
        state.finMoraFilter = b.getAttribute('data-mf');
        renderFinanzasTable(g, activePer);
        renderTabFinanzas();
      });
    });

    renderFinanzasTable(g, activePer);
  }

  function renderFinanzasTable(g, activePer) {
    const fin = g.finanzasGC;
    if (!fin) return;
    const q = norm($('search-fin-units').value);
    const rows = (fin.unidades || []).filter((u) => {
      const h = (u.historial && u.historial[activePer]) || {};
      const mora = hVal(h, 'mesesMora', 'mm');
      if (state.finMoraFilter !== 'ALL') {
        if (state.finMoraFilter === '3' && mora < 3) return false;
        if (state.finMoraFilter !== '3' && String(mora) !== state.finMoraFilter) return false;
      }
      if (!q) return true;
      const subsTxt = (u.subunidades || []).map((s) => s.nombre).join(' ');
      return norm(u.unidad + ' ' + subsTxt + ' ' + hStr(h, 'formaPago', 'fm')).indexOf(q) !== -1;
    });

    if (rows.length === 0) {
      $('finanzas-units-table').innerHTML = '<p class="muted-text">No hay unidades que coincidan con el filtro.</p>';
      return;
    }

    let html = '<table class="fin-table"><thead><tr><th>Unidad</th><th>Prorrateo</th><th>Subunidades</th><th>Emisión Mes</th><th>Cap. Atrasado</th><th>Total Cobrado</th><th>Pagado</th><th>Saldo Pendiente</th><th>Forma Pago</th><th>Mora</th></tr></thead><tbody>';
    rows.forEach((u) => {
      const h = (u.historial && u.historial[activePer]) || {};
      const mora = hVal(h, 'mesesMora', 'mm');
      const subs = (u.subunidades || []).map((s) => s.nombre).join(', ');
      const bCls = mora === 0 ? 'badge-pill' : (mora === 1 ? 'badge-warn' : 'badge-crit');
      const moraLbl = mora === 0 ? 'Al día' : (mora >= 3 ? '3+ meses' : mora + ' mes' + (mora > 1 ? 'es' : ''));
      html +=
        '<tr data-fin-unit="' + esc(u.unidad) + '">' +
          '<td><strong>' + esc(u.unidad) + '</strong></td>' +
          '<td>' + Number(u.prorrateoPct || 0).toFixed(3) + '%</td>' +
          '<td>' + esc(subs || '--') + '</td>' +
          '<td>' + fmtClp(hVal(h, 'totalMes', 'tm')) + '</td>' +
          '<td>' + fmtClp(hVal(h, 'capitalAtrasado', 'ca')) + '</td>' +
          '<td>' + fmtClp(hVal(h, 'totalCobrado', 'tc')) + '</td>' +
          '<td style="color:var(--emerald);">' + fmtClp(hVal(h, 'pagado', 'pg')) + '</td>' +
          '<td style="color:' + (hVal(h, 'saldoPendiente', 'sp') > 0 ? 'var(--amber)' : 'var(--text-muted)') + ';">' + fmtClp(hVal(h, 'saldoPendiente', 'sp')) + '</td>' +
          '<td>' + esc(hStr(h, 'formaPago', 'fm') || '--') + '</td>' +
          '<td><span class="badge-pill ' + bCls + '">' + esc(moraLbl) + '</span></td>' +
        '</tr>';
    });
    html += '</tbody></table>';
    $('finanzas-units-table').innerHTML = html;
    $('finanzas-units-table').querySelectorAll('[data-fin-unit]').forEach((tr) => {
      tr.addEventListener('click', () => openUnitHistoryModal(g, tr.getAttribute('data-fin-unit')));
    });
  }

  /* ======================================================================
     TAB 3: FICHA, GARANTÍAS LGUC, SEGUROS & MATERIALES
     ====================================================================== */
  function calcLgucStage(fechaStr, years) {
    if (!fechaStr) return { label: 'Sin fecha de recepción', pct: 0, badge: 'badge-muted', expStr: '--' };
    const start = new Date(fechaStr + 'T00:00:00');
    if (isNaN(start.getTime())) return { label: 'Fecha inválida', pct: 0, badge: 'badge-muted', expStr: '--' };
    const end = new Date(start.getTime());
    end.setFullYear(end.getFullYear() + years);
    const now = new Date();
    const totalMs = end.getTime() - start.getTime();
    const elapsedMs = Math.max(0, now.getTime() - start.getTime());
    const pct = Math.min(100, Math.round((elapsedMs / totalMs) * 100));
    const daysLeft = Math.ceil((end.getTime() - now.getTime()) / 86400000);
    const expStr = end.toISOString().slice(0, 10);

    if (daysLeft <= 0) return { label: 'Vencida hace ' + Math.abs(daysLeft) + ' días', pct: 100, badge: 'badge-crit', expStr };
    if (daysLeft <= 180) return { label: '⚠️ Vence en ' + daysLeft + ' días', pct, badge: 'badge-warn', expStr };
    return { label: 'Vigente (' + daysLeft + ' días restantes)', pct, badge: 'badge-pill', expStr };
  }

  function renderTabFicha() {
    const g = getCurrentGemelo();
    const f = g.fichaLegal || {};
    const tot = f.totales || {};

    $('ficha-legal-view').innerHTML =
      '<div class="kv-list">' +
        '<div class="kv-item"><span>Tipo / Estructura</span>' + esc(f.tipoCondominio || '--') + '</div>' +
        '<div class="kv-item"><span>RUT / Rol SII</span>' + esc((f.rutComunidad || '--') + ' · Rol ' + (f.rolAvaluo || '--')) + '</div>' +
        '<div class="kv-item"><span>Superficie Total</span>' + esc((f.superficieTotalM2 || '--') + ' m²') + '</div>' +
        '<div class="kv-item"><span>Unidades</span>' + esc((tot.departamentos || 0) + ' deptos · ' + (tot.oficinas || 0) + ' of. · ' + (tot.bodegas || 0) + ' bod. · ' + (tot.estacionamientosTotalesPlan || tot.estacionamientosTechados || 0) + ' est.') + '</div>' +
        '<div class="kv-item"><span>Permiso Edificación</span>' + esc(f.permisoEdificacion || '--') + '</div>' +
        '<div class="kv-item"><span>Recepción Final</span>' + esc(f.recepcionDefinitiva || '--') + '</div>' +
        '<div class="kv-item"><span>Copropiedad CBR</span>' + esc(f.reglamentoCopropiedad || '--') + '</div>' +
        '<div class="kv-item"><span>Inmobiliaria / Constructora</span>' + esc((f.inmobiliaria || '--') + ' / ' + (f.constructora || '--')) + '</div>' +
      '</div>' +
      ((f.certificadosRecepcion || []).length > 0
        ? '<h3 style="margin:14px 0 6px;font-size:0.92rem;">Certificados de Recepción y Normativos</h3><div class="ops-list" style="max-height:200px;">' +
          f.certificadosRecepcion.map((c) => '<div class="ops-row"><strong>' + esc(c.organismo) + ':</strong> ' + esc(c.documento) + ' <span class="muted-text">(' + esc(c.fecha) + ')</span></div>').join('') +
          '</div>'
        : '') +
      ((f.profesionales || []).length > 0
        ? '<h3 style="margin:14px 0 6px;font-size:0.92rem;">Profesionales Responsables del Proyecto</h3><div class="ops-list" style="max-height:180px;">' +
          f.profesionales.map((p) => '<div class="ops-row"><strong>' + esc(p.rol) + ':</strong> ' + esc(p.nombre) + ' <span class="muted-text">' + esc(p.detalle || '') + '</span></div>').join('') +
          '</div>'
        : '');

    // Form editar ficha
    const ff = $('ficha-legal-form');
    ff.innerHTML =
      '<div class="kv-list">' +
        '<label class="field"><span>Dirección</span><input name="direccion" value="' + esc(f.direccion || '') + '"></label>' +
        '<label class="field"><span>RUT Comunidad</span><input name="rutComunidad" value="' + esc(f.rutComunidad || '') + '"></label>' +
        '<label class="field"><span>Rol Avalúo SII</span><input name="rolAvaluo" value="' + esc(f.rolAvaluo || '') + '"></label>' +
        '<label class="field"><span>Fecha Recepción Final (YYYY-MM-DD)</span><input type="date" name="fechaRecepcion" value="' + esc(f.fechaRecepcion || '') + '"></label>' +
        '<label class="field"><span>N° Recepción Municipal</span><input name="recepcionDefinitiva" value="' + esc(f.recepcionDefinitiva || '') + '"></label>' +
        '<label class="field"><span>Inmobiliaria</span><input name="inmobiliaria" value="' + esc(f.inmobiliaria || '') + '"></label>' +
      '</div>' +
      '<label class="field"><span>Inscripción Reglamento CBR</span><input name="reglamentoCopropiedad" value="' + esc(f.reglamentoCopropiedad || '') + '"></label>' +
      '<div class="row-actions"><button type="submit" class="btn-emerald btn-sm">Guardar Ficha</button><button type="button" id="btn-cancel-ficha" class="btn-ghost btn-sm">Cancelar</button></div>';
    ff.onsubmit = (ev) => {
      ev.preventDefault();
      if (!g.fichaLegal) g.fichaLegal = {};
      ['direccion', 'rutComunidad', 'rolAvaluo', 'fechaRecepcion', 'recepcionDefinitiva', 'inmobiliaria', 'reglamentoCopropiedad'].forEach((k) => {
        g.fichaLegal[k] = ff.elements[k].value.trim();
      });
      ff.classList.add('hidden');
      $('ficha-legal-view').classList.remove('hidden');
      persistLocalGemelo(g);
      renderTabFicha();
      syncCurrentToCloud();
    };
    const cancelFicha = $('btn-cancel-ficha');
    if (cancelFicha) cancelFicha.onclick = () => { ff.classList.add('hidden'); $('ficha-legal-view').classList.remove('hidden'); };

    // Garantías LGUC Art. 18
    const fechaRec = f.fechaRecepcion || (g.segurosGarantias && g.segurosGarantias.lgucArt18 && g.segurosGarantias.lgucArt18.fechaRecepcion) || '';
    const g3 = calcLgucStage(fechaRec, 3);
    const g5 = calcLgucStage(fechaRec, 5);
    const g10 = calcLgucStage(fechaRec, 10);
    $('lguc-garantias-view').innerHTML = [
      { titulo: '3 años — Fallas o defectos en terminaciones', st: g3 },
      { titulo: '5 años — Elementos constructivos o instalaciones (bombas, ascensor, red eléctrica/gas)', st: g5 },
      { titulo: '10 años — Fallas o defectos en estructura soportante', st: g10 },
    ].map((row) => (
      '<div class="lguc-item">' +
        '<div class="row-actions" style="justify-content:space-between;"><strong>' + esc(row.titulo) + '</strong><span class="badge-pill ' + row.st.badge + '">' + esc(row.st.label) + '</span></div>' +
        '<div class="muted-text" style="font-size:0.78rem;">Vencimiento legal: ' + esc(row.st.expStr) + '</div>' +
        '<div class="progress-track"><div class="progress-fill" style="width:' + row.st.pct + '%"></div></div>' +
      '</div>'
    )).join('');

    // Póliza de Seguro
    const pol = (g.segurosGarantias && g.segurosGarantias.poliza) || {};
    let polHtml =
      '<div class="kv-list">' +
        '<div class="kv-item"><span>Aseguradora / Plan</span>' + esc((pol.aseguradora || '--') + ' · ' + (pol.plan || '')) + '</div>' +
        '<div class="kv-item"><span>Póliza N° / Vigencia</span>' + esc((pol.numeroPoliza || '--') + ' · ' + (pol.vigenciaInicio || '') + ' al ' + (pol.vigenciaFin || '')) + '</div>' +
        '<div class="kv-item"><span>Monto Asegurado / Prima</span>' + esc((pol.montoAseguradoUF || '--') + ' UF · Prima ' + (pol.primaBrutaUF || '--') + ' UF') + '</div>' +
        '<div class="kv-item"><span>Corredor</span>' + esc((pol.corredorNombre || '--') + ' (' + (pol.corredorEmail || '') + ')') + '</div>' +
        '<div class="kv-item"><span>Denuncio Siniestros</span>' + esc(pol.callCenterSiniestros || '--') + '</div>' +
        '<div class="kv-item"><span>Asistencia Gratis 24/7</span>' + esc(pol.asistenciaTelefono || '--') + '</div>' +
      '</div>';

    if (pol.garantiasSuscripcion) {
      polHtml += '<div class="status-banner" style="margin:12px 0 0;">⚠️ <span><strong>Garantía de Suscripción:</strong> ' + esc(pol.garantiasSuscripcion) + '</span></div>';
    }
    if ((pol.plazosDenuncia || []).length > 0) {
      polHtml += '<h3 style="margin:14px 0 6px;font-size:0.92rem;">Plazos Fatales de Denuncia</h3><div class="ops-list">' +
        pol.plazosDenuncia.map((p) => '<div class="ops-row"><strong>' + esc(p.evento) + ':</strong> ' + esc(p.plazo) + '</div>').join('') + '</div>';
    }
    if ((pol.asistenciaCoberturas || []).length > 0) {
      polHtml += '<h3 style="margin:14px 0 6px;font-size:0.92rem;">Asistencia Condominios Incluida (Sin costo extra)</h3><div class="ops-list">' +
        pol.asistenciaCoberturas.map((a) => '<div class="ops-row">✓ ' + esc(a) + '</div>').join('') + '</div>';
    }
    if ((pol.deducibles || []).length > 0) {
      polHtml += '<h3 style="margin:14px 0 6px;font-size:0.92rem;">Deducibles Aplicables</h3><div class="ops-list" style="max-height:190px;">' +
        pol.deducibles.map((d) => '<div class="ops-row"><strong>' + esc(d.riesgo) + ':</strong> ' + esc(d.deducible) + '</div>').join('') + '</div>';
    }
    $('poliza-view').innerHTML = polHtml;

    const pf = $('poliza-form');
    pf.innerHTML =
      '<div class="kv-list">' +
        '<label class="field"><span>Aseguradora</span><input name="aseguradora" value="' + esc(pol.aseguradora || '') + '"></label>' +
        '<label class="field"><span>N° Póliza</span><input name="numeroPoliza" value="' + esc(pol.numeroPoliza || '') + '"></label>' +
        '<label class="field"><span>Vigencia Desde</span><input type="date" name="vigenciaInicio" value="' + esc(pol.vigenciaInicio || '') + '"></label>' +
        '<label class="field"><span>Vigencia Hasta</span><input type="date" name="vigenciaFin" value="' + esc(pol.vigenciaFin || '') + '"></label>' +
        '<label class="field"><span>Monto Asegurado (UF)</span><input name="montoAseguradoUF" value="' + esc(pol.montoAseguradoUF || '') + '"></label>' +
        '<label class="field"><span>Corredor Email</span><input name="corredorEmail" value="' + esc(pol.corredorEmail || '') + '"></label>' +
      '</div>' +
      '<div class="row-actions"><button type="submit" class="btn-emerald btn-sm">Guardar Póliza</button><button type="button" id="btn-cancel-poliza" class="btn-ghost btn-sm">Cancelar</button></div>';
    pf.onsubmit = (ev) => {
      ev.preventDefault();
      if (!g.segurosGarantias) g.segurosGarantias = {};
      if (!g.segurosGarantias.poliza) g.segurosGarantias.poliza = {};
      ['aseguradora', 'numeroPoliza', 'vigenciaInicio', 'vigenciaFin', 'montoAseguradoUF', 'corredorEmail'].forEach((k) => {
        g.segurosGarantias.poliza[k] = pf.elements[k].value.trim();
      });
      pf.classList.add('hidden');
      $('poliza-view').classList.remove('hidden');
      persistLocalGemelo(g);
      renderTabFicha();
      syncCurrentToCloud();
    };
    const cancelPol = $('btn-cancel-poliza');
    if (cancelPol) cancelPol.onclick = () => { pf.classList.add('hidden'); $('poliza-view').classList.remove('hidden'); };

    renderMaterialesList();
  }

  function renderMaterialesList() {
    const g = getCurrentGemelo();
    const q = norm($('search-materiales').value);
    const mats = (g.materiales || []).filter((m) => {
      if (!q) return true;
      return norm(m.categoria + ' ' + m.ubicacion + ' ' + m.especificacion + ' ' + m.proveedor + ' ' + m.contacto).indexOf(q) !== -1;
    });

    if (mats.length === 0) {
      $('materiales-list').innerHTML = '<p class="muted-text">No hay materiales registrados o no coinciden con la búsqueda.</p>';
      return;
    }

    $('materiales-list').innerHTML = mats.map((m) => (
      '<div class="mat-row">' +
        '<div class="row-actions" style="justify-content:space-between;">' +
          '<span class="badge-pill badge-blue">' + esc(m.categoria) + '</span>' +
          '<span class="muted-text" style="font-size:0.78rem;">' + esc(m.proveedor || '') + '</span>' +
        '</div>' +
        '<div style="margin-top:6px;">' +
          (m.colorHex ? '<span class="color-swatch" style="background:' + esc(m.colorHex) + '"></span>' : '') +
          '<strong>' + esc(m.especificacion) + '</strong>' +
        '</div>' +
        '<div class="muted-text" style="font-size:0.79rem;">Uso: ' + esc(m.ubicacion) +
          (m.contacto || m.telefono ? (' · Contacto: ' + esc(m.contacto || '') + ' ' + esc(m.telefono || '')) : '') +
        '</div>' +
      '</div>'
    )).join('');
  }

  /* ======================================================================
     TAB 4: OPERACIÓN EN VIVO & LEY 21.442
     ====================================================================== */
  function renderTabOperacion() {
    const g = getCurrentGemelo();
    const snap = state.adminSnapshot || {};
    const equipos = getEquiposForBuilding(g.edificioId);
    const tickets = (snap.tickets || []).filter((t) => norm(t.edificioId) === norm(g.edificioId) && norm(t.estado) !== 'resuelto');
    const ordenes = (snap.ordenes || []).filter((o) => norm(o.edificioId) === norm(g.edificioId) && norm(o.estado) !== 'completada');
    const docs = (snap.documentos || []).filter((d) => norm(d.edificioId) === norm(g.edificioId));

    $('ops-live-summary').innerHTML =
      '<div class="planos-kpis">' +
        '<div class="kpi-box"><div class="kpi-label">Equipos GCO App</div><div class="kpi-val">' + equipos.length + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Tickets Abiertos</div><div class="kpi-val">' + tickets.length + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Órdenes Pendientes</div><div class="kpi-val">' + ordenes.length + '</div></div>' +
      '</div>';

    $('ops-equipos-list').innerHTML = equipos.length === 0
      ? '<p class="muted-text">No hay equipos registrados en GCO App para este ID.</p>'
      : equipos.map((eq) => {
          const sem = eq.semaforo || {};
          const cls = sem.color === 'rojo' ? 'badge-crit' : (sem.color === 'amarillo' ? 'badge-warn' : (sem.color === 'verde' ? 'badge-pill' : 'badge-muted'));
          return '<div class="ops-row"><div class="row-actions" style="justify-content:space-between;"><strong>' + esc(eq.nombre) + '</strong><span class="badge-pill ' + cls + '">' + esc(sem.etiquetaCorta || sem.color || 'Estado') + '</span></div><div class="muted-text" style="font-size:0.78rem;">' + esc(eq.empresa || 'Sin mantenedor') + ' · Próx: ' + esc(sem.proximaVisita || '--') + '</div></div>';
        }).join('');

    const alerts = []
      .concat(tickets.map((t) => '<div class="ops-row"><span class="badge-pill badge-warn">Ticket</span> <strong>' + esc(t.equipoId || 'General') + ':</strong> ' + esc(t.descripcion) + '</div>'))
      .concat(ordenes.map((o) => '<div class="ops-row"><span class="badge-pill badge-blue">Orden</span> <strong>' + esc(o.titulo) + '</strong> (' + esc(o.prioridad) + ')</div>'))
      .concat(docs.filter((d) => d.colorVencimiento === 'rojo' || d.colorVencimiento === 'amarillo')
        .map((d) => '<div class="ops-row"><span class="badge-pill badge-crit">Vencimiento</span> <strong>' + esc(d.titulo) + '</strong> (' + esc(d.fechaVencimiento) + ')</div>'));

    $('ops-alerts-list').innerHTML = alerts.length ? alerts.join('') : '<p class="muted-text">Sin tickets, órdenes ni documentos críticos pendientes.</p>';

    // Checklist Ley 21.442
    if (!g.emergenciasChecklist) g.emergenciasChecklist = {};
    if (!Array.isArray(g.emergenciasChecklist.ley21442) || g.emergenciasChecklist.ley21442.length === 0) {
      g.emergenciasChecklist.ley21442 = JSON.parse(JSON.stringify(DEFAULT_LEY_ITEMS));
    }
    const items = g.emergenciasChecklist.ley21442;
    const score = Math.round((items.filter((x) => x.estado === 'Cumple').length / items.length) * 100);
    $('ley-score-badge').textContent = score + '% Cumplimiento';

    $('ley-checklist-wrap').innerHTML = items.map((it, idx) => (
      '<div class="check-row">' +
        '<div class="row-actions" style="justify-content:space-between;">' +
          '<strong>' + esc(it.item) + '</strong>' +
          '<select class="select-quick ley-state-sel" data-idx="' + idx + '" style="min-width:130px;">' +
            '<option value="Cumple"' + (it.estado === 'Cumple' ? ' selected' : '') + '>✓ Cumple</option>' +
            '<option value="En proceso"' + (it.estado === 'En proceso' ? ' selected' : '') + '>⏳ En proceso</option>' +
            '<option value="Critico"' + (it.estado === 'Critico' ? ' selected' : '') + '>⚠️ Crítico</option>' +
          '</select>' +
        '</div>' +
        '<input type="text" class="ley-note-inp" data-idx="' + idx + '" value="' + esc(it.nota || '') + '" placeholder="Nota o respaldo..." style="margin-top:6px;">' +
      '</div>'
    )).join('');

    $('ley-checklist-wrap').querySelectorAll('.ley-state-sel').forEach((sel) => {
      sel.addEventListener('change', () => {
        const i = Number(sel.getAttribute('data-idx'));
        items[i].estado = sel.value;
        persistLocalGemelo(g);
        renderTabOperacion();
      });
    });
    $('ley-checklist-wrap').querySelectorAll('.ley-note-inp').forEach((inp) => {
      inp.addEventListener('change', () => {
        const i = Number(inp.getAttribute('data-idx'));
        items[i].nota = inp.value.trim();
        persistLocalGemelo(g);
      });
    });
  }

  /* ======================================================================
     TAB 5: BITÁCORA PRIVADA & GCO IA
     ====================================================================== */
  function renderTabBitacora() {
    const g = getCurrentGemelo();
    const catF = $('bit-filter-cat').value;
    const estF = $('bit-filter-estado').value;

    const list = state.bitacora.filter((b) => {
      if (norm(b.edificioId) !== norm(g.edificioId)) return false;
      if (catF !== 'ALL' && b.categoria !== catF) return false;
      if (estF !== 'ALL' && b.estado !== estF) return false;
      return true;
    });

    $('bitacora-list').innerHTML = list.length === 0
      ? '<p class="muted-text">No hay notas estratégicas registradas aún para ' + esc(g.nombre) + '.</p>'
      : list.map((b) => (
          '<div class="bit-row">' +
            '<div class="row-actions" style="justify-content:space-between;">' +
              '<div><span class="badge-pill badge-blue">' + esc(b.categoria) + '</span> <span class="badge-pill ' + (b.prioridad === 'Alta' ? 'badge-crit' : 'badge-muted') + '">' + esc(b.prioridad) + '</span></div>' +
              '<select class="select-quick bit-status-sel" data-id="' + esc(b.id) + '" style="min-width:120px;padding:4px 8px;">' +
                '<option value="Pendiente"' + (b.estado === 'Pendiente' ? ' selected' : '') + '>Pendiente</option>' +
                '<option value="En gestión"' + (b.estado === 'En gestión' ? ' selected' : '') + '>En gestión</option>' +
                '<option value="Cerrado"' + (b.estado === 'Cerrado' ? ' selected' : '') + '>Cerrado</option>' +
              '</select>' +
            '</div>' +
            '<strong style="display:block;margin-top:6px;">' + esc(b.titulo) + '</strong>' +
            '<p style="margin:4px 0 6px;color:var(--text);">' + esc(b.contenido) + '</p>' +
            '<div class="row-actions" style="justify-content:space-between;font-size:0.76rem;color:var(--text-muted);">' +
              '<span>' + esc(b.fecha) + ' · ' + esc(b.creadoPor || 'Admin') + '</span>' +
              '<button type="button" class="btn-ghost btn-sm bit-del-btn" data-id="' + esc(b.id) + '">🗑️ Eliminar</button>' +
            '</div>' +
          '</div>'
        )).join('');

    $('bitacora-list').querySelectorAll('.bit-status-sel').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const id = sel.getAttribute('data-id');
        const note = state.bitacora.find((x) => x.id === id);
        if (note) note.estado = sel.value;
        saveLocalMap(LOCAL_BITACORA_KEY, state.bitacora);
        if (state.backendSupportsIntranet) {
          await apiPost({ action: 'updateAdminNote', token: state.token, noteId: id, estado: sel.value }).catch(() => {});
        }
      });
    });

    $('bitacora-list').querySelectorAll('.bit-del-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        state.bitacora = state.bitacora.filter((x) => x.id !== id);
        saveLocalMap(LOCAL_BITACORA_KEY, state.bitacora);
        renderTabBitacora();
        if (state.backendSupportsIntranet) {
          await apiPost({ action: 'deleteAdminNote', token: state.token, noteId: id }).catch(() => {});
        }
      });
    });
  }

  /* ======================================================================
     TAB 6: MODO ASAMBLEA (REEMPLAZO DE POWERPOINT)
     ====================================================================== */
  function renderTabAsamblea() {
    const g = getCurrentGemelo();
    const asamb = g.asamblea || {};
    const f = g.fichaLegal || {};
    const equipos = getEquiposForBuilding(g.edificioId);
    const snap = state.adminSnapshot || {};
    const tickets = (snap.tickets || []).filter((t) => norm(t.edificioId) === norm(g.edificioId) && norm(t.estado) !== 'resuelto');
    const acuerdos = (snap.acuerdos || []).filter((a) => norm(a.edificioId) === norm(g.edificioId));
    const planos = (g.planos && g.planos.archivos) || [];
    const pol = (g.segurosGarantias && g.segurosGarantias.poliza) || {};
    const leyItems = (g.emergenciasChecklist && g.emergenciasChecklist.ley21442) || DEFAULT_LEY_ITEMS;
    const leyScore = Math.round((leyItems.filter((x) => x.estado === 'Cumple').length / leyItems.length) * 100);

    // Lista de unidades habitacionales/oficinas para quórum REAL por % de derechos (prorrateo)
    const finMap = getFinUnitMap(g);
    const quorumUnits = [];
    (g.nivelesUnidades || []).forEach((nv) => {
      (nv.unidades || []).forEach((u) => {
        const d = norm(u.destino);
        if (d.indexOf('habitacional') !== -1 || d.indexOf('oficina') !== -1) {
          const fu = finMap[extractUnitFinKey(u.codigo)];
          const prorr = Number(u.prorrateo || (fu && fu.prorrateo) || 0);
          quorumUnits.push({ codigo: u.codigo, prorrateo: prorr });
        }
      });
    });
    const sumDefinedProrr = quorumUnits.reduce((acc, q) => acc + q.prorrateo, 0);
    const totalQuorum = quorumUnits.length || Number(asamb.totalUnidadesQuorum) || Number((f.totales && f.totales.departamentos) || 0) || 1;
    const useProrrateo = sumDefinedProrr > 0.2;
    const presentUnits = quorumUnits.filter((q) => state.quorumPresentMap[g.edificioId + ':' + q.codigo]);
    const presentCount = presentUnits.length;
    const presentProrrPct = useProrrateo
      ? Math.round(presentUnits.reduce((acc, q) => acc + q.prorrateo, 0) * 10000) / 100
      : Math.round((presentCount / totalQuorum) * 10000) / 100;
    const quorumPct = presentProrrPct;

    const fin = g.finanzasGC;
    const finMeses = (fin && fin.meses) || [];
    const lastFinPer = pickDefaultFinPeriod(finMeses);
    const lastFin = finMeses.find((m) => m.periodo === lastFinPer) || (finMeses.length ? finMeses[finMeses.length - 1] : null);

    const slides = [
      {
        title: '1. Portada y Ficha Ejecutiva del Edificio',
        html:
          '<h1 style="font-size:2rem;margin:0 0 8px;color:var(--emerald);">' + esc(g.nombre) + '</h1>' +
          '<p style="font-size:1.1rem;color:var(--text-muted);margin:0 0 18px;">' + esc(asamb.titulo || 'Presentación a la Comunidad') + ' · ' + esc(f.direccion || g.comuna || '') + '</p>' +
          '<div class="kpi-strip">' +
            '<div class="kpi-box"><div class="kpi-label">Superficie Edificada</div><div class="kpi-val">' + esc(f.superficieTotalM2 || '--') + ' m²</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Recepción Municipal</div><div class="kpi-val" style="font-size:1.15rem;">' + esc(f.recepcionDefinitiva || '--') + '</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Cumplimiento Ley 21.442</div><div class="kpi-val">' + leyScore + '%</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Planos Indexados</div><div class="kpi-val">' + planos.length + '</div></div>' +
          '</div>',
      },
      {
        title: '2. Tabla / Orden del Día',
        html:
          '<p class="muted-text">Temario estructurado para la sesión:</p>' +
          '<div class="ops-list" style="margin-top:12px;">' +
            ((asamb.ordenDelDia && asamb.ordenDelDia.length) ? asamb.ordenDelDia : ['1. Quórum', '2. Estado Técnico', '3. Gasto Común y Morosidad', '4. Acuerdos']).map((t) => '<div class="ops-row" style="font-size:1.05rem;padding:14px;">' + esc(t) + '</div>').join('') +
          '</div>',
      },
      {
        title: '3. Calculadora de Quórum en Vivo por Derechos (Ley 21.442)',
        html:
          '<div class="kpi-strip">' +
            '<div class="kpi-box"><div class="kpi-label">Unidades Presentes / Poder</div><div class="kpi-val">' + presentCount + ' / ' + totalQuorum + '</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">% Derechos Representados</div><div class="kpi-val" style="color:' + (quorumPct >= 33 ? 'var(--emerald)' : 'var(--amber)') + ';">' + quorumPct.toFixed(2) + '%</div><div class="kpi-sub">' + (useProrrateo ? 'Cálculo exacto por prorrateo' : 'Cálculo equitativo por unidad') + '</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Asamblea Ordinaria (≥33%)</div><div class="kpi-val" style="font-size:1.1rem;">' + (quorumPct >= 33 ? '✓ Constituye' : 'En espera') + '</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Extraordinaria (≥50% / 66%)</div><div class="kpi-val" style="font-size:1.1rem;">' + (quorumPct >= 66 ? '✓ Quórum Reforzado' : (quorumPct >= 50 ? '✓ Mayoría Absoluta' : 'Bajo 50%')) + '</div></div>' +
          '</div>' +
          '<div class="row-actions" style="justify-content:space-between;"><p class="muted-text">Toca cada unidad a medida que acreditan asistencia o poder:</p><button type="button" id="btn-clear-quorum" class="btn-ghost btn-sm">Limpiar marcas</button></div>' +
          '<div class="quorum-grid">' +
            (quorumUnits.length > 0
              ? quorumUnits.map((q) => {
                  const key = g.edificioId + ':' + q.codigo;
                  const on = Boolean(state.quorumPresentMap[key]);
                  const pctTxt = q.prorrateo ? ('<br><span style="font-size:0.68rem;opacity:0.78;">' + (q.prorrateo * 100).toFixed(2) + '%</span>') : '';
                  return '<button type="button" class="quorum-unit' + (on ? ' present' : '') + '" data-qkey="' + esc(key) + '">' + esc(q.codigo) + pctTxt + '</button>';
                }).join('')
              : '<p class="muted-text">Carga los pisos y unidades del edificio para marcar asistencia unidad por unidad.</p>') +
          '</div>',
      },
      {
        title: '4. Estado Técnico y Trazabilidad GCO App',
        html:
          '<div class="kpi-strip">' +
            '<div class="kpi-box"><div class="kpi-label">Equipos Monitoreados</div><div class="kpi-val">' + equipos.length + '</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Al Día (Verde)</div><div class="kpi-val" style="color:var(--emerald);">' + equipos.filter((e) => e.semaforo && e.semaforo.color === 'verde').length + '</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Tickets Abiertos</div><div class="kpi-val">' + tickets.length + '</div></div>' +
          '</div>' +
          '<div class="ops-list" style="max-height:280px;">' +
            equipos.map((eq) => '<div class="ops-row"><strong>' + esc(eq.nombre) + '</strong> · ' + esc(eq.empresa || '--') + ' <span class="badge-pill">' + esc(eq.semaforo ? eq.semaforo.etiquetaCorta : '--') + '</span></div>').join('') +
          '</div>',
      },
      {
        title: '5. Gasto Común, Recaudación y Morosidad (Anonimizada)',
        html: lastFin
          ? '<div class="kpi-strip">' +
              '<div class="kpi-box"><div class="kpi-label">Último Cierre (' + esc(lastFin.periodo) + ')</div><div class="kpi-val" style="font-size:1.3rem;">' + fmtClp(lastFin.totalEmitidoMes) + '</div><div class="kpi-sub">Emitido del mes</div></div>' +
              '<div class="kpi-box"><div class="kpi-label">Recaudado</div><div class="kpi-val" style="font-size:1.3rem;color:var(--emerald);">' + fmtClp(lastFin.totalPagado) + '</div><div class="kpi-sub">Tasa cobro: ' + (lastFin.tasaRecaudacionPct || 0) + '%</div></div>' +
              '<div class="kpi-box"><div class="kpi-label">Tramos de Mora</div><div class="kpi-val" style="font-size:1.05rem;">' + lastFin.unidadesAlDia + ' al día · ' + (lastFin.unidadesMora1 + lastFin.unidadesMora2) + ' (1-2m) · ' + lastFin.unidadesMora3Plus + ' (3+m)</div><div class="kpi-sub">Sin nombres ni RUTs</div></div>' +
            '</div>' + buildFinChartSvg(finMeses)
          : '<p class="muted-text">No hay históricos de gasto común cargados para esta comunidad.</p>',
      },
      {
        title: '6. Infraestructura por Pisos y Catastro de Planos',
        html:
          '<div class="kv-list">' +
            (g.nivelesUnidades || []).map((nv) => '<div class="kv-item"><span>' + esc(nv.codigoCorto || ('Piso ' + nv.nivel)) + '</span>' + esc(nv.nombre + ' · ' + (nv.unidades || []).length + ' unid.') + '</div>').join('') +
          '</div>' +
          '<p class="muted-text" style="margin-top:12px;">Especialidades documentadas: ' + ((g.planos && g.planos.categorias) || []).map((c) => esc(c.nombre + ' (' + c.cantidad + ')')).join(', ') + '</p>',
      },
      {
        title: '7. Póliza de Seguros y Garantías Constructivas',
        html:
          '<div class="kv-list">' +
            '<div class="kv-item"><span>Aseguradora / Póliza</span>' + esc((pol.aseguradora || '--') + ' N° ' + (pol.numeroPoliza || '--')) + '</div>' +
            '<div class="kv-item"><span>Cobertura / Vigencia</span>' + esc((pol.montoAseguradoUF || '--') + ' UF hasta ' + (pol.vigenciaFin || '--')) + '</div>' +
            '<div class="kpi-item" style="display:none"></div>' +
            '<div class="kv-item"><span>Garantía 5 años LGUC</span>' + esc(calcLgucStage(f.fechaRecepcion, 5).label) + '</div>' +
            '<div class="kv-item"><span>Garantía 10 años Estructura</span>' + esc(calcLgucStage(f.fechaRecepcion, 10).label) + '</div>' +
          '</div>',
      },
      {
        title: '8. Acuerdos y Próximos Pasos',
        html:
          '<div class="two-col-grid">' +
            '<div><h3>Acuerdos Registrados</h3><div class="ops-list">' +
              (acuerdos.length ? acuerdos.map((a) => '<div class="ops-row"><strong>' + esc(a.materia) + ':</strong> ' + esc(a.acuerdo) + ' (' + esc(a.estado) + ')</div>').join('') : '<p class="muted-text">Sin acuerdos previos registrados en GCO App.</p>') +
            '</div></div>' +
            '<div><h3>Próximos Pasos Propuestos</h3><div class="ops-list">' +
              ((asamb.proximosPasos || []).length ? asamb.proximosPasos.map((p) => '<div class="ops-row">→ ' + esc(p) + '</div>').join('') : '<p class="muted-text">Sin próximos pasos definidos.</p>') +
            '</div></div>' +
          '</div>',
      },
    ];

    const idx = Math.max(0, Math.min(state.asambleaSlide, slides.length - 1));
    state.asambleaSlide = idx;
    $('asamblea-slide-title').textContent = slides[idx].title;
    $('asamblea-counter').textContent = (idx + 1) + ' / ' + slides.length;
    $('asamblea-slide-body').innerHTML = slides[idx].html;

    const clearQBtn = $('btn-clear-quorum');
    if (clearQBtn) {
      clearQBtn.addEventListener('click', () => {
        Object.keys(state.quorumPresentMap).forEach((k) => {
          if (k.indexOf(g.edificioId + ':') === 0) delete state.quorumPresentMap[k];
        });
        renderTabAsamblea();
      });
    }

    $('asamblea-slide-body').querySelectorAll('[data-qkey]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-qkey');
        state.quorumPresentMap[k] = !state.quorumPresentMap[k];
        renderTabAsamblea();
      });
    });

    $('asamblea-dots').innerHTML = slides.map((s, i) => (
      '<button type="button" class="slide-pill' + (i === idx ? ' active' : '') + '" data-slide="' + i + '">' + (i + 1) + '</button>'
    )).join('');
    $('asamblea-dots').querySelectorAll('[data-slide]').forEach((b) => {
      b.addEventListener('click', () => {
        state.asambleaSlide = Number(b.getAttribute('data-slide'));
        renderTabAsamblea();
      });
    });
  }

  /* ======================================================================
     MODALES Y EVENTOS GLOBALES
     ====================================================================== */
  function openModal(title, html) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = html;
    $('modal-overlay').classList.remove('hidden');
  }

  function closeModal() {
    $('modal-overlay').classList.add('hidden');
    $('modal-body').innerHTML = '';
  }

  function openPdfPreviewModal(title, url) {
    openModal(
      title || 'Vista previa documento',
      '<iframe class="pdf-iframe" src="' + esc(url) + '" title="' + esc(title) + '"></iframe>' +
      '<div class="row-actions" style="margin-top:10px;"><a href="' + esc(url.replace('/preview', '/view')) + '" target="_blank" rel="noopener noreferrer" class="btn-emerald btn-sm">Abrir en pestaña de Google Drive ↗</a></div>'
    );
  }

  function bindEvents() {
    $('modal-close').addEventListener('click', closeModal);
    $('modal-overlay').addEventListener('click', (ev) => {
      if (ev.target === $('modal-overlay')) closeModal();
    });

    $('btn-logout').addEventListener('click', () => {
      localStorage.removeItem(SESSION_KEY);
      location.reload();
    });

    $('btn-nav-cartera').addEventListener('click', showCarteraView);
    $('btn-back-cartera').addEventListener('click', showCarteraView);
    $('select-building-quick').addEventListener('change', (ev) => {
      if (ev.target.value) openBuilding(ev.target.value);
      else showCarteraView();
    });

    $('search-communities').addEventListener('input', renderCommunitiesList);
    const mapStyleBar = $('map-style-switcher');
    if (mapStyleBar) {
      mapStyleBar.querySelectorAll('[data-map-style]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.mapStyle = btn.getAttribute('data-map-style');
          mapStyleBar.querySelectorAll('[data-map-style]').forEach((b) => b.classList.toggle('active', b === btn));
          applyMapBaseLayer();
        });
      });
    }
    const fitBtn = $('btn-map-fit');
    if (fitBtn) {
      fitBtn.addEventListener('click', () => {
        if (state.leafletMap && state.leafletBounds) {
          state.leafletMap.fitBounds(state.leafletBounds, { padding: [65, 65], maxZoom: 14 });
        }
      });
    }
    $('search-planos').addEventListener('input', renderTabPlanos);
    $('search-materiales').addEventListener('input', renderMaterialesList);
    $('search-fin-units').addEventListener('input', () => {
      const g = getCurrentGemelo();
      if (g) renderFinanzasTable(g, state.finPeriod);
    });
    $('select-fin-month').addEventListener('change', (ev) => {
      state.finPeriod = ev.target.value;
      renderTabFinanzas();
    });
    $('select-timeline-month').addEventListener('change', (ev) => {
      state.timelinePeriod = ev.target.value;
      renderTabEdificio();
    });
    $('btn-play-timeline').addEventListener('click', () => {
      const g = getCurrentGemelo();
      const meses = (g && g.finanzasGC && g.finanzasGC.meses) || [];
      if (meses.length === 0) return;
      if (state.timelineTimer) {
        clearInterval(state.timelineTimer);
        state.timelineTimer = null;
        $('btn-play-timeline').textContent = '▶ Reproducir';
        return;
      }
      let idx = Math.max(0, meses.findIndex((m) => m.periodo === state.timelinePeriod));
      $('btn-play-timeline').textContent = '⏸ Pausar';
      state.timelineTimer = setInterval(() => {
        idx = (idx + 1) % meses.length;
        state.timelinePeriod = meses[idx].periodo;
        renderTabEdificio();
      }, 1500);
    });

    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        state.activeTab = tab;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('hidden', p.id !== 'tab-' + tab));
      });
    });

    // Capas torre
    $('layer-switcher').querySelectorAll('[data-layer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeLayer = btn.getAttribute('data-layer');
        $('layer-switcher').querySelectorAll('[data-layer]').forEach((b) => b.classList.toggle('active', b === btn));
        renderTabEdificio();
      });
    });

    // Editar puntos críticos, ficha y póliza
    $('btn-edit-critical').addEventListener('click', () => {
      $('critical-points-view').classList.toggle('hidden');
      $('critical-points-form').classList.toggle('hidden');
    });
    $('btn-edit-ficha').addEventListener('click', () => {
      $('ficha-legal-view').classList.toggle('hidden');
      $('ficha-legal-form').classList.toggle('hidden');
    });
    $('btn-edit-poliza').addEventListener('click', () => {
      $('poliza-view').classList.toggle('hidden');
      $('poliza-form').classList.toggle('hidden');
    });

    // Guardar y exportar Gemelo
    $('btn-save-gemelo-cloud').addEventListener('click', syncCurrentToCloud);
    $('btn-sync-cloud').addEventListener('click', syncCurrentToCloud);
    $('btn-export-gemelo-json').addEventListener('click', () => {
      const g = getCurrentGemelo();
      if (!g) return;
      const blob = new Blob([JSON.stringify(g, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (g.edificioId || 'gemelo') + '_gemelo_digital.json';
      a.click();
    });

    // Importar JSON
    $('btn-import-seed').addEventListener('click', () => $('hidden-json-input').click());
    $('hidden-json-input').addEventListener('change', (ev) => {
      const file = ev.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed.edificioId) throw new Error('El JSON debe incluir "edificioId".');
          parsed._localOnly = true;
          state.gemelosById[parsed.edificioId] = parsed;
          persistLocalGemelo(parsed);
          populateQuickSelector();
          renderCartera();
          openBuilding(parsed.edificioId);
          showBanner('Ficha "' + (parsed.nombre || parsed.edificioId) + '" cargada. Haz clic en "Sincronizar ahora" para guardarla en Google Sheets.', true);
        } catch (err) {
          alert('JSON inválido: ' + err.message);
        }
      };
      reader.readAsText(file);
      ev.target.value = '';
    });

    // Crear nuevo gemelo manual
    $('btn-new-gemelo').addEventListener('click', () => {
      openModal(
        'Crear Nueva Ficha de Gemelo Digital',
        '<form id="new-gemelo-form" class="stack-form">' +
          '<label class="field"><span>Edificio_ID (igual que en GCO App)</span><input name="edificioId" placeholder="Ej. CON-ANIBAL" required></label>' +
          '<label class="field"><span>Nombre Oficial</span><input name="nombre" placeholder="Ej. Edificio Aníbal Pinto" required></label>' +
          '<label class="field"><span>Comuna</span><input name="comuna" value="Concepción" required></label>' +
          '<button type="submit" class="btn-emerald">Crear Gemelo Digital</button>' +
        '</form>'
      );
      $('new-gemelo-form').onsubmit = (e) => {
        e.preventDefault();
        const f = e.target;
        const id = f.edificioId.value.trim();
        const nom = f.nombre.value.trim();
        const com = f.comuna.value.trim();
        const ng = createEmptyGemelo(id, nom);
        ng.comuna = com;
        ng._localOnly = true;
        state.gemelosById[id] = ng;
        persistLocalGemelo(ng);
        closeModal();
        populateQuickSelector();
        openBuilding(id);
      };
    });

    // Scan Drive Planos
    $('btn-scan-drive').addEventListener('click', async () => {
      const g = getCurrentGemelo();
      const folderInput = $('input-drive-folder').value.trim();
      if (!g || !folderInput) {
        alert('Pega la URL o el ID de la carpeta Planos en Google Drive.');
        return;
      }
      if (!state.backendSupportsIntranet) {
        alert('Para escanear Google Drive automáticamente debes publicar la actualización de backend/Code.gs en Apps Script.');
        return;
      }
      const btn = $('btn-scan-drive');
      btn.disabled = true;
      btn.textContent = 'Indexando Drive...';
      try {
        const res = await apiPost({
          action: 'scanDrivePlanos',
          token: state.token,
          edificioId: g.edificioId,
          folderUrlOrId: folderInput,
          save: true,
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Error escaneando Drive.');
        g.planos = res.planos;
        g.driveFolderId = res.planos.driveRootId;
        persistLocalGemelo(g);
        renderTabPlanos();
        renderTabEdificio();
        alert(res.message);
      } catch (err) {
        alert('Error: ' + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = '🔄 Indexar desde Google Drive';
      }
    });

    // Agregar plano manual
    $('btn-add-plano-manual').addEventListener('click', () => {
      const g = getCurrentGemelo();
      if (!g) return;
      openModal(
        'Agregar Plano o Documento Manual',
        '<form id="add-plano-form" class="stack-form">' +
          '<label class="field"><span>Nombre del Archivo</span><input name="nombre" placeholder="Ej. Agua Potable Piso -3.pdf" required></label>' +
          '<label class="field"><span>Especialidad</span><input name="especialidad" value="Agua Potable y Alcantarillado" required></label>' +
          '<label class="field"><span>Nivel (General, -3, -2, -1, 1, 2-6...)</span><input name="nivel" value="General" required></label>' +
          '<label class="field"><span>URL Google Drive</span><input name="url" placeholder="https://drive.google.com/file/d/..." required></label>' +
          '<button type="submit" class="btn-emerald">Agregar Plano</button>' +
        '</form>'
      );
      $('add-plano-form').onsubmit = (e) => {
        e.preventDefault();
        const f = e.target;
        const url = f.url.value.trim();
        const previewUrl = url.replace(/\/view(\?.*)?$/, '/preview');
        if (!g.planos) g.planos = { categorias: [], archivos: [] };
        if (!Array.isArray(g.planos.archivos)) g.planos.archivos = [];
        g.planos.archivos.unshift({
          nombre: f.nombre.value.trim(),
          especialidad: f.especialidad.value.trim(),
          nivel: f.nivel.value.trim(),
          carpeta: 'Manual',
          url: url,
          previewUrl: previewUrl,
        });
        persistLocalGemelo(g);
        closeModal();
        renderTabPlanos();
        syncCurrentToCloud();
      };
    });

    // Agregar material
    $('btn-add-material').addEventListener('click', () => {
      const g = getCurrentGemelo();
      if (!g) return;
      openModal(
        'Agregar Material / Terminación',
        '<form id="add-mat-form" class="stack-form">' +
          '<label class="field"><span>Categoría</span><input name="categoria" placeholder="Pinturas / Grifería / Pavimentos..." required></label>' +
          '<label class="field"><span>Ubicación / Uso</span><input name="ubicacion" required></label>' +
          '<label class="field"><span>Especificación / Código</span><input name="especificacion" required></label>' +
          '<label class="field"><span>Color Hex (opcional, ej. #EFECE4)</span><input name="colorHex" placeholder="#FFFFFF"></label>' +
          '<label class="field"><span>Proveedor y Contacto</span><input name="proveedor" placeholder="Ej. Codelpa · +56 9 ..."></label>' +
          '<button type="submit" class="btn-emerald">Agregar Material</button>' +
        '</form>'
      );
      $('add-mat-form').onsubmit = (e) => {
        e.preventDefault();
        const f = e.target;
        if (!Array.isArray(g.materiales)) g.materiales = [];
        g.materiales.unshift({
          categoria: f.categoria.value.trim(),
          ubicacion: f.ubicacion.value.trim(),
          especificacion: f.especificacion.value.trim(),
          colorHex: f.colorHex.value.trim(),
          proveedor: f.proveedor.value.trim(),
          contacto: '',
          telefono: '',
        });
        persistLocalGemelo(g);
        closeModal();
        renderMaterialesList();
        syncCurrentToCloud();
      };
    });

    // Bitácora
    $('bitacora-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const g = getCurrentGemelo();
      if (!g) return;
      const payload = {
        action: 'addAdminNote',
        token: state.token,
        edificioId: g.edificioId,
        categoria: $('bit-categoria').value,
        prioridad: $('bit-prioridad').value,
        titulo: $('bit-titulo').value.trim(),
        contenido: $('bit-contenido').value.trim(),
        estado: 'Pendiente',
      };
      let notaLocal = {
        id: 'BIT-LOC-' + Date.now(),
        fecha: new Date().toISOString().slice(0, 16).replace('T', ' '),
        edificioId: g.edificioId,
        categoria: payload.categoria,
        prioridad: payload.prioridad,
        titulo: payload.titulo,
        contenido: payload.contenido,
        estado: 'Pendiente',
        creadoPor: state.user ? state.user.nombre : 'Admin',
      };
      if (state.backendSupportsIntranet) {
        try {
          const res = await apiPost(payload);
          if (res && res.ok && res.nota) notaLocal = res.nota;
        } catch (e) {}
      }
      state.bitacora.unshift(notaLocal);
      saveLocalMap(LOCAL_BITACORA_KEY, state.bitacora);
      $('bit-titulo').value = '';
      $('bit-contenido').value = '';
      renderTabBitacora();
    });

    $('bit-filter-cat').addEventListener('change', renderTabBitacora);
    $('bit-filter-estado').addEventListener('change', renderTabBitacora);

    $('btn-copy-whatsapp').addEventListener('click', () => {
      const g = getCurrentGemelo();
      if (!g) return;
      const eq = getEquiposForBuilding(g.edificioId);
      const verdes = eq.filter((e) => e.semaforo && e.semaforo.color === 'verde').length;
      const txt =
        '*Resumen Ejecutivo GCO — ' + g.nombre + '*\n' +
        '• Equipos al día: ' + verdes + ' de ' + eq.length + '\n' +
        '• Planos indexados: ' + ((g.planos && g.planos.archivos) ? g.planos.archivos.length : 0) + '\n' +
        '• Póliza vigente hasta: ' + ((g.segurosGarantias && g.segurosGarantias.poliza && g.segurosGarantias.poliza.vigenciaFin) || '--') + '\n' +
        '• Portal técnico QR: https://gcoadmin.cl/app/?edificio=' + encodeURIComponent(g.edificioId);
      navigator.clipboard.writeText(txt).then(() => alert('Resumen copiado al portapapeles para WhatsApp.'));
    });

    // GCO IA
    document.querySelectorAll('.ia-quick-btn').forEach((b) => {
      b.addEventListener('click', () => { $('ia-question').value = b.getAttribute('data-q'); });
    });

    $('ia-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const g = getCurrentGemelo();
      if (!g) return;
      const box = $('ia-answer-box');
      const btn = $('btn-ask-ia');
      btn.disabled = true;
      btn.textContent = 'Consultando IA...';
      box.classList.remove('hidden');
      box.textContent = 'Analizando historial operativo de ' + g.nombre + '...';
      try {
        const res = await apiPost({
          action: 'askBuildingAi',
          token: state.token,
          edificioId: g.edificioId,
          question: $('ia-question').value.trim(),
        });
        box.textContent = (res && res.ok) ? (res.answer || res.text || JSON.stringify(res)) : ((res && res.error) || 'Sin respuesta.');
      } catch (err) {
        box.textContent = 'Error al consultar GCO IA: ' + err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = '✨ Consultar GCO IA';
      }
    });

    // Modo Asamblea
    $('btn-asamblea-prev').addEventListener('click', () => { state.asambleaSlide--; renderTabAsamblea(); });
    $('btn-asamblea-next').addEventListener('click', () => { state.asambleaSlide++; renderTabAsamblea(); });
    $('btn-asamblea-print').addEventListener('click', () => window.print());
    const enterFs = () => {
      document.querySelector('[data-tab="asamblea"]').click();
      const stage = $('asamblea-stage');
      if (stage.requestFullscreen) stage.requestFullscreen().catch(() => {});
    };
    $('btn-asamblea-fullscreen').addEventListener('click', enterFs);
    $('btn-enter-asamblea-full').addEventListener('click', enterFs);

    document.addEventListener('keydown', (ev) => {
      if (state.activeTab !== 'asamblea') return;
      if (ev.key === 'ArrowRight') { state.asambleaSlide++; renderTabAsamblea(); }
      if (ev.key === 'ArrowLeft') { state.asambleaSlide--; renderTabAsamblea(); }
    });
  }

  bindEvents();
  initAuthScreen();
})();
