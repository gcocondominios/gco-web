(function () {
  'use strict';

  const API_URL = 'https://script.google.com/macros/s/AKfycbw_hB2YcR0HZeOVRY_ss7egIQWqATVgZe3RtJXXvsY-ZvsYFVjUgInhJNN1I9EKYT0aTA/exec';
  const SESSION_KEY = 'gco_session_v1';
  const LOCAL_GEMELOS_KEY = 'gco_intranet_local_gemelos_v1';
  const LOCAL_BITACORA_KEY = 'gco_intranet_local_bitacora_v1';
  const PANEL_GCO_STORAGE_KEY = 'gco_panel_state_v2';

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
    mapStyle: 'gmaps',
    leafletMap: null,
    leafletBaseLayer: null,
    leafletLabelLayer: null,
    leafletMarkersLayer: null,
    leafletBounds: null,
    cfStatus: { connected: false, email: '', quota: null, writesStatus: 'unknown' },
    cfCommunities: [],
    concilItems: [],
    concilUnits: [],
    concilBanks: [],
    concilFilter: 'ALL',
    gcoControl: null,
    gcoControlDict: [],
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
        loadControlStateFromResponse(res.gcoControl);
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
        // Poblar perfiles de cada comunidad desde hoja Comunidades si Code.gs aún está en adminData
        if (!Array.isArray(adm.comunidades) && Array.isArray(adm.edificios)) {
          const realEds = adm.edificios.filter((ed) => ed && ed.id && norm(ed.id) !== 'demo');
          const profiles = await Promise.all(
            realEds.map((ed) => apiGet({ action: 'adminData', token: state.token, edificio: ed.id }).catch(() => null))
          );
          adm.comunidades = profiles
            .map((p) => (p && p.ok && p.comunidad ? p.comunidad : null))
            .filter(Boolean);
        }
        state.adminSnapshot = adm;
        state.gemelosById = localGemelos;
        state.bitacora = localBitacora;
        loadControlStateFromResponse(null);
        showBanner(
          'Conectado en vivo con GCO App (adminData). Para sincronizar Gemelos Digitales, Drive y puente Supabase en Google Sheets, actualiza backend/Code.gs en Apps Script.',
          false
        );
      } catch (err2) {
        showBanner('Error cargando sesión: ' + err2.message, false);
        return;
      }
    }

    ensureBaseCommunitiesFromSnapshot();
    populateQuickSelector();
    renderEcosystemBar();
    renderCartera();
    loadCfStatus();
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
    const comList = Array.isArray(snap.comunidades) ? snap.comunidades : [];

    list.forEach((ed) => {
      const prof = comList.find((c) => norm(c.edificioId) === norm(ed.id)) || {};
      const realName = resolveBuildingRealName(ed.id, prof.nombre || ed.nombre);
      if (!state.gemelosById[ed.id]) {
        state.gemelosById[ed.id] = createEmptyGemelo(ed.id, realName);
      } else {
        state.gemelosById[ed.id].nombre = resolveBuildingRealName(ed.id, state.gemelosById[ed.id].nombre || realName);
      }
      const g = state.gemelosById[ed.id];
      if (!g.comuna && prof.comuna) g.comuna = String(prof.comuna).trim();
      if (prof.direccion && g.fichaLegal && !g.fichaLegal.direccion) {
        g.fichaLegal.direccion = String(prof.direccion).trim();
      }
    });
    Object.keys(state.gemelosById).forEach((id) => {
      const g = state.gemelosById[id];
      if (g) {
        const prof = comList.find((c) => norm(c.edificioId) === norm(id)) || {};
        g.nombre = resolveBuildingRealName(id, prof.nombre || g.nombre);
        if (!g.comuna && prof.comuna) g.comuna = String(prof.comuna).trim();
        if (prof.direccion && g.fichaLegal && !g.fichaLegal.direccion) {
          g.fichaLegal.direccion = String(prof.direccion).trim();
        }
      }
    });
  }

  function createEmptyGemelo(edificioId, nombre) {
    return {
      edificioId: edificioId,
      nombre: nombre || edificioId,
      comuna: '',
      lat: null,
      lng: null,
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
    talcahuano: [-36.7185, -73.1155],
    concepcion: [-36.8150, -73.0560],
    hualpen: [-36.7916, -73.1187],
    'san pedro de la paz': [-36.8414, -73.1030],
    chiguayante: [-36.9255, -73.0285],
    penco: [-36.7405, -72.9953],
    coronel: [-37.0298, -73.1429],
  };

  function normalizeCoordNum(val, maxAbs) {
    let n = Number(val);
    if (val === null || val === undefined || val === '' || isNaN(n) || n === 0) return null;
    while (Math.abs(n) > maxAbs) n = n / 10;
    return n;
  }

  function normComunaKey(comuna) {
    return String(comuna || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  function resolveCommunityCoords(g, idx) {
    const lat = normalizeCoordNum(g.lat, 90);
    const lng = normalizeCoordNum(g.lng, 180);
    if (lat !== null && lng !== null) return [lat, lng];
    const com = normComunaKey(g.comuna);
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

    if (state.mapStyle === 'gsat' || state.mapStyle === 'satellite') {
      box.classList.remove('gco-dark-tint');
      state.leafletBaseLayer = L.tileLayer(
        'https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}&hl=es',
        { subdomains: ['0', '1', '2', '3'], attribution: '© Google Maps', maxZoom: 20 }
      ).addTo(state.leafletMap);
    } else if (state.mapStyle === 'dark') {
      box.classList.add('gco-dark-tint');
      state.leafletBaseLayer = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        { attribution: '© OpenStreetMap · CARTO', subdomains: 'abcd', maxZoom: 19 }
      ).addTo(state.leafletMap);
    } else {
      box.classList.remove('gco-dark-tint');
      state.leafletBaseLayer = L.tileLayer(
        'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=es',
        { subdomains: ['0', '1', '2', '3'], attribution: '© Google Maps', maxZoom: 20 }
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
      const dirStr = (g.fichaLegal && g.fichaLegal.direccion) ? String(g.fichaLegal.direccion).trim() : '';
      const gmQuery = encodeURIComponent(dirStr ? (dirStr + ', ' + comunaLbl + ', Chile') : (coords[0] + ',' + coords[1]));
      const gmapsUrl = 'https://www.google.com/maps/search/?api=1&query=' + gmQuery;
      const svUrl = 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=' + coords[0] + ',' + coords[1];

      const statusTxt = atras > 0 ? (atras + ' mant. atrasadas') : (tks > 0 ? (tks + ' tickets abiertos') : 'Operación al día');
      const popupHtml =
        '<div style="font-size:0.84rem;line-height:1.45;">' +
          '<strong style="font-size:0.96rem;color:#7CE089;display:block;">' + esc(displayName) + '</strong>' +
          '<div style="color:#A9C2B3;margin-bottom:6px;">📍 ' + esc(comunaLbl) + (dirStr ? (' · ' + esc(dirStr)) : '') + ' · ID ' + esc(it.id) + '</div>' +
          '<div style="margin-bottom:8px;">' +
            '⚙️ <strong>' + eqCnt + '</strong> equipos · 📐 <strong>' + planosCnt + '</strong> planos<br>' +
            '🔔 Estado: <strong style="color:' + color + ';">' + esc(statusTxt) + '</strong>' +
          '</div>' +
          '<div class="row-actions" style="gap:6px;margin-bottom:8px;">' +
            '<a href="' + esc(gmapsUrl) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm" style="flex:1;text-align:center;text-decoration:none;">🗺️ Google Maps</a>' +
            '<a href="' + esc(svUrl) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm" style="flex:1;text-align:center;text-decoration:none;">🚶 Street View</a>' +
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
      state.leafletMap.fitBounds(state.leafletBounds, { padding: [70, 70], maxZoom: 13 });
    }
    setTimeout(() => { if (state.leafletMap) state.leafletMap.invalidateSize(); }, 80);
  }

  function controlNormKey(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\b(edificio|condominio|comunidad|residencial|torre)\b/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function buildControlSummaryFromRawPanelState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const communities = Array.isArray(raw.communities) ? raw.communities.map((c) => ({
      id: String(c.id || ''),
      nombre: String(c.nombre || c.id || ''),
      diaVencimiento: Number(c.diaVencimiento || 0),
      banco: String(c.banco || ''),
      cuenta: String(c.cuenta || ''),
      rut: String(c.rut || ''),
      tieneCF: Boolean(c.tieneCF),
      tieneCartola: Boolean(c.tieneCartola),
      torres: Array.isArray(c.torres) ? c.torres : [],
    })) : [];

    const recMap = (raw.recaudacion && typeof raw.recaudacion === 'object') ? raw.recaudacion : {};
    const units = Array.isArray(raw.units) ? raw.units : [];
    const bandeja = Array.isArray(raw.bandeja) ? raw.bandeja : [];
    const pendientes = Array.isArray(raw.pendientes) ? raw.pendientes : [];
    const convenios = Array.isArray(raw.convenios) ? raw.convenios : [];
    const auditoriaFacturas = Array.isArray(raw.auditoriaFacturas) ? raw.auditoriaFacturas : [];
    const flujoEgresos = Array.isArray(raw.flujoEgresos) ? raw.flujoEgresos : [];
    const cumplimientoMap = (raw.cumplimientoLey && typeof raw.cumplimientoLey === 'object') ? raw.cumplimientoLey : {};
    const notasComunidad = Array.isArray(raw.notasComunidad) ? raw.notasComunidad : [];
    const kpiComites = Array.isArray(raw.kpiComites) ? raw.kpiComites : [];
    const diccionario = Array.isArray(raw.diccionario) ? raw.diccionario : [];

    const hasRealData = units.length > 0 || bandeja.length > 0 || diccionario.length > 0 || Object.keys(recMap).length > 0 || auditoriaFacturas.length > 0;
    if (!hasRealData) return null;

    const comIds = [];
    communities.forEach((c) => { if (c.id && comIds.indexOf(c.id) === -1) comIds.push(c.id); });
    Object.keys(recMap).forEach((k) => { if (k && comIds.indexOf(k) === -1) comIds.push(k); });

    const byCommunity = {};
    comIds.forEach((cid) => {
      const cidNorm = controlNormKey(cid);
      const sameCom = (item) => item && controlNormKey(item.comunidad) === cidNorm;

      const rec = recMap[cid] || {};
      const emitido = Math.round(Number(rec.emitido || rec.totalEmitido || 0));
      const recaudado = Math.round(Number(rec.recaudado || rec.pagado || 0));
      const egresos = Math.round(Number(rec.egresos || 0));
      const pct = emitido > 0 ? Math.round((recaudado / emitido) * 1000) / 10 : Number(rec.porcentaje || rec.pct || 0);

      const comUnits = units.filter(sameCom);
      const unitsConDeuda = comUnits.filter((u) => Number(u.deudaVencida || 0) > 0 || Number(u.saldoPendiente || 0) > 0);
      const comBand = bandeja.filter(sameCom);
      const comPend = pendientes.filter(sameCom);
      const comConv = convenios.filter(sameCom);
      const convVig = comConv.filter((cv) => String(cv.estado || '').toUpperCase() === 'VIGENTE');
      const comAud = auditoriaFacturas.filter(sameCom);
      const audSinRev = comAud.filter((f) => !f.revisada);
      const comEgr = flujoEgresos.filter(sameCom);
      const comNotas = notasComunidad.filter((n) => sameCom(n) && !n.resuelta);

      byCommunity[cid] = {
        recaudacion: { emitido, recaudado, egresos, pct },
        morosidad: {
          unidadesTotal: comUnits.length,
          unidadesConDeuda: unitsConDeuda.length,
          deudaVencidaTotal: comUnits.reduce((a, u) => a + Math.round(Number(u.deudaVencida || 0)), 0),
          saldoPendienteTotal: comUnits.reduce((a, u) => a + Math.round(Number(u.saldoPendiente || 0)), 0),
          unidadesCriticas3m: comUnits.filter((u) => Number(u.mesesMora || u.mesesEquivalentes || 0) >= 3 && Number(u.deudaVencida || 0) > 0).length,
        },
        bandeja: {
          total: comBand.length,
          conciliados: comBand.filter((b) => String(b.categoria || '').toUpperCase() === 'CONCILIADO').length,
          enRevision: comBand.filter((b) => String(b.categoria || '').toUpperCase() === 'EN_REVISION').length,
          pendientes: comPend.length,
          montoTotal: comBand.reduce((a, b) => a + Math.round(Number(b.monto || 0)), 0),
          items: comBand.slice(0, 12).map((b) => ({
            unidad: String(b.unidad || ''),
            monto: Math.round(Number(b.monto || 0)),
            fecha: String(b.fechaTransferencia || b.fechaRecepcion || ''),
            banco: String(b.banco || ''),
            categoria: String(b.categoria || ''),
          })),
        },
        pendientes: {
          total: comPend.length,
          items: comPend.slice(0, 12).map((p) => ({
            unidad: String(p.unidad || ''),
            monto: Math.round(Number(p.monto || p.deuda || 0)),
            motivo: String(p.motivo || p.estado || 'Por conciliar'),
            fecha: String(p.fecha || p.fechaTransferencia || ''),
          })),
        },
        convenios: {
          total: comConv.length,
          vigentes: convVig.length,
          items: convVig.slice(0, 12).map((cv) => ({
            unidad: String(cv.unidad || ''),
            estado: String(cv.estado || ''),
            montoTotal: Math.round(Number(cv.montoTotal || cv.monto || 0)),
            cuotas: Number(cv.cuotasTotal || cv.cuotas || 0),
            pagadas: Number(cv.cuotasPagadas || 0),
          })),
        },
        auditoriaFacturas: {
          total: comAud.length,
          sinRevisar: audSinRev.length,
          montoActualTotal: comAud.reduce((a, f) => a + Math.round(Number(f.montoActual || 0)), 0),
          montoAnteriorTotal: comAud.reduce((a, f) => a + Math.round(Number(f.montoAnterior || 0)), 0),
          alertas: audSinRev.slice(0, 10).map((f) => ({
            proveedor: String(f.proveedor || f.concepto || f.categoria || 'Proveedor'),
            montoActual: Math.round(Number(f.montoActual || 0)),
            montoAnterior: Math.round(Number(f.montoAnterior || 0)),
            variacionPct: Number(f.variacionPct || f.variacion || 0),
            revisada: Boolean(f.revisada),
          })),
        },
        flujoEgresos: {
          total: comEgr.length,
          montoActualTotal: comEgr.reduce((a, e) => a + Math.round(Number(e.montoActual || e.monto || 0)), 0),
          top: comEgr.slice(0, 10).map((e) => ({
            concepto: String(e.categoria || e.concepto || e.proveedor || 'Egreso'),
            montoActual: Math.round(Number(e.montoActual || e.monto || 0)),
          })),
        },
        cumplimientoLey: cumplimientoMap[cid] || null,
        notasPendientes: comNotas.slice(0, 10).map((n) => ({
          titulo: String(n.titulo || n.categoria || 'Nota'),
          detalle: String(n.nota || n.detalle || n.contenido || ''),
          fecha: String(n.fecha || ''),
        })),
        kpiComites: kpiComites.filter(sameCom).slice(0, 8),
        diccionarioCount: diccionario.filter(sameCom).length,
      };
    });

    return {
      configured: true,
      connected: true,
      source: 'local_panel_gco',
      periodoLabel: String(raw.periodoLabel || ''),
      generatedAt: String(raw.generatedAt || ''),
      updatedAt: String(raw.generatedAt || ''),
      sourceFile: String(raw.sourceFile || ''),
      communities,
      byCommunity,
      diccionarioCountTotal: diccionario.length,
    };
  }

  function loadLocalControlDictionary() {
    try {
      const raw = JSON.parse(localStorage.getItem(PANEL_GCO_STORAGE_KEY) || 'null');
      state.gcoControlDict = (raw && Array.isArray(raw.diccionario))
        ? raw.diccionario.map((d) => ({
            comunidad: String(d.comunidad || ''),
            unidad: String(d.unidad || ''),
            pagadorCartola: String(d.pagadorCartola || ''),
            residenteCF: String(d.residenteCF || ''),
            rut: String(d.rut || ''),
          }))
        : [];
      return raw;
    } catch (e) {
      state.gcoControlDict = [];
      return null;
    }
  }

  function loadControlStateFromResponse(serverControl) {
    const rawLocal = loadLocalControlDictionary();
    if (serverControl && serverControl.connected) {
      state.gcoControl = serverControl;
      return;
    }
    const localSummary = buildControlSummaryFromRawPanelState(rawLocal);
    if (localSummary) {
      state.gcoControl = localSummary;
      return;
    }
    state.gcoControl = serverControl || { configured: false, connected: false };
  }

  function findControlDataForGemelo(g) {
    const ctrl = state.gcoControl;
    if (!ctrl || !ctrl.connected || !g) return null;
    const candidates = [controlNormKey(g.nombre), controlNormKey(g.edificioId)].filter(Boolean);
    const matches = (key) => {
      const kn = controlNormKey(key);
      if (!kn) return false;
      return candidates.some((c) => c === kn || c.indexOf(kn) !== -1 || kn.indexOf(c) !== -1);
    };

    const byCom = ctrl.byCommunity || {};
    const matchedKey = Object.keys(byCom).find(matches);
    const meta = (ctrl.communities || []).find((c) => matches(c.id) || matches(c.nombre)) || null;
    if (!matchedKey && !meta) return null;

    const dictEntries = (state.gcoControlDict || []).filter((d) => matches(d.comunidad));
    return {
      key: matchedKey || (meta && meta.id) || g.nombre,
      communityMeta: meta,
      stats: matchedKey ? byCom[matchedKey] : null,
      diccionario: dictEntries,
      source: ctrl.source || 'supabase',
      periodoLabel: ctrl.periodoLabel || '',
      updatedAt: ctrl.updatedAt || '',
    };
  }

  function findAppCommunityProfile(g) {
    const list = (state.adminSnapshot && state.adminSnapshot.comunidades) || [];
    if (!g) return null;
    const byId = list.find((c) => norm(c.edificioId) === norm(g.edificioId));
    if (byId) return byId;
    if (state.adminSnapshot && state.adminSnapshot.comunidad && norm(state.adminSnapshot.comunidad.edificioId) === norm(g.edificioId)) {
      return state.adminSnapshot.comunidad;
    }
    return null;
  }

  function renderEcosystemBar() {
    const el = $('ecosystem-status-bar');
    if (!el) return;
    const snap = state.adminSnapshot || {};
    const eqCount = (snap.equipos || []).length;
    const docsCount = (snap.documentos || []).length;
    const levCount = (snap.levantamientos || []).length;
    const ctrl = state.gcoControl || {};
    const ctrlConnected = Boolean(ctrl.connected);
    const ctrlLabel = ctrlConnected
      ? (ctrl.source === 'supabase' ? 'Supabase en vivo' : 'Caché local GCO Control')
      : 'Sin vincular (clic para conectar)';
    const cfLabel = state.cfStatus && state.cfStatus.connected ? 'API v2 conectada' : 'Por vincular';

    el.innerHTML =
      '<div class="eco-pills-group">' +
        '<span class="eco-pill eco-pill-ok" title="Conectado en vivo por Code.gs">' +
          '<i class="dot dot-ok"></i> <strong>GCO App:</strong> ' + eqCount + ' equipos · ' + docsCount + ' docs · ' + levCount + ' levantamientos' +
        '</span>' +
        '<button type="button" id="btn-eco-control" class="eco-pill ' + (ctrlConnected ? 'eco-pill-ok' : 'eco-pill-warn') + '" title="Configurar puente con GCO Control (panel-gco)">' +
          '<i class="dot ' + (ctrlConnected ? 'dot-ok' : 'dot-warn') + '"></i> <strong>GCO Control:</strong> ' + esc(ctrlLabel) + (ctrl.periodoLabel ? ' (' + esc(ctrl.periodoLabel) + ')' : '') +
        '</button>' +
        '<span class="eco-pill ' + (state.cfStatus && state.cfStatus.connected ? 'eco-pill-ok' : '') + '">' +
          '<i class="dot ' + (state.cfStatus && state.cfStatus.connected ? 'dot-ok' : 'dot-warn') + '"></i> <strong>ComunidadFeliz:</strong> ' + esc(cfLabel) +
        '</span>' +
      '</div>' +
      '<div class="row-actions">' +
        '<button type="button" id="btn-open-control-modal" class="btn-ghost btn-sm">⚙️ Puente GCO Control</button>' +
      '</div>';

    const b1 = $('btn-eco-control');
    const b2 = $('btn-open-control-modal');
    if (b1) b1.addEventListener('click', openControlBridgeModal);
    if (b2) b2.addEventListener('click', openControlBridgeModal);
  }

  function openControlBridgeModal() {
    const ctrl = state.gcoControl || {};
    const statusText = ctrl.connected
      ? ('Conectado (' + (ctrl.source === 'supabase' ? 'Supabase en la nube' : 'caché local de GCO Control en este navegador') + ') · Período: ' + (ctrl.periodoLabel || '--'))
      : 'No conectado todavía.';

    openModal(
      'Puente en Vivo con GCO Control (panel-gco)',
      '<p class="muted-text" style="margin-bottom:10px;">Estado actual: <strong>' + esc(statusText) + '</strong></p>' +
      '<p class="muted-text" style="font-size:0.82rem;margin-bottom:12px;">' +
        'Tienes dos formas <strong>100% gratis ($0/mes)</strong> de compartir datos entre GCO Control y esta Intranet:<br>' +
        '1) <strong>Automático en este navegador:</strong> si abriste <a href="../panel-gco/" target="_blank" rel="noopener noreferrer" style="color:var(--emerald);">GCO Control ↗</a> en este mismo navegador, la Intranet ya lee su estado y diccionario automáticamente.<br>' +
        '2) <strong>En la nube (multidispositivo / celular):</strong> pega abajo la URL y Anon/Service Key de tu proyecto Supabase para leer la tabla <code>gco_snapshots</code> directo desde Apps Script (se guardan solo en <code>PropertiesService</code> privado).' +
      '</p>' +
      '<form id="control-bridge-form" class="stack-form">' +
        '<label class="field"><span>URL de Supabase (opcional para modo nube)</span><input type="url" name="supabaseUrl" placeholder="https://tu-proyecto.supabase.co" required></label>' +
        '<label class="field"><span>Supabase API Key (service_role o anon con sesión RLS)</span><input type="password" name="supabaseKey" placeholder="eyJ..." required></label>' +
        '<div id="control-bridge-err" class="alert-error hidden"></div>' +
        '<div class="row-actions" style="flex-wrap:wrap;">' +
          '<button type="submit" id="btn-control-save" class="btn-emerald btn-sm">☁️ Guardar y Probar Conexión</button>' +
          '<button type="button" id="btn-control-reread" class="btn-ghost btn-sm">🔄 Releer Caché Local</button>' +
          (ctrl.source === 'supabase' ? '<button type="button" id="btn-control-disc" class="btn-ghost btn-sm">Desconectar Nube</button>' : '') +
        '</div>' +
      '</form>'
    );

    $('btn-control-reread').onclick = () => {
      loadControlStateFromResponse(state.gcoControl && state.gcoControl.source === 'supabase' ? state.gcoControl : null);
      renderEcosystemBar();
      renderCartera();
      if (state.selectedId) renderAllBuildingTabs();
      closeModal();
    };

    const discBtn = $('btn-control-disc');
    if (discBtn) {
      discBtn.onclick = async () => {
        if (!confirm('¿Eliminar credenciales de Supabase del servidor Apps Script?')) return;
        await apiPost({ action: 'controlBridgeDisconnect', token: state.token }).catch(() => {});
        loadControlStateFromResponse(null);
        renderEcosystemBar();
        renderCartera();
        if (state.selectedId) renderAllBuildingTabs();
        closeModal();
      };
    }

    $('control-bridge-form').onsubmit = async (ev) => {
      ev.preventDefault();
      const errEl = $('control-bridge-err');
      const btn = $('btn-control-save');
      errEl.classList.add('hidden');
      if (!state.backendSupportsIntranet) {
        errEl.textContent = 'Debes publicar la nueva versión de backend/Code.gs en Apps Script para activar el puente nube.';
        errEl.classList.remove('hidden');
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Probando conexión...';
      try {
        const res = await apiPost({
          action: 'controlBridgeSave',
          token: state.token,
          supabaseUrl: ev.target.supabaseUrl.value.trim(),
          supabaseKey: ev.target.supabaseKey.value.trim(),
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Error conectando puente Supabase.');
        loadControlStateFromResponse(res.gcoControl);
        renderEcosystemBar();
        renderCartera();
        if (state.selectedId) renderAllBuildingTabs();
        closeModal();
        alert(res.message || 'Puente GCO Control activado.');
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = '☁️ Guardar y Probar Conexión';
      }
    };
  }

  function renderCartera() {
    const items = getCommunityList();
    const snap = state.adminSnapshot || {};
    const cc = snap.controlCenter || {};

    const totalCom = items.length;
    const totalEquipos = cc.totalEquipos || (snap.equipos ? snap.equipos.length : 0);
    const atrasadas = cc.mantencionesAtrasadas || 0;
    const tickets = cc.ticketsPendientes || (snap.tickets ? snap.tickets.filter((t) => norm(t.estado) !== 'resuelto').length : 0);
    const cortesActivos = (snap.cortes || []).filter((c) => norm(c.estado) !== 'resuelto' && norm(c.estado) !== 'cerrado').length;
    const cotizPend = (snap.cotizaciones || []).filter((c) => norm(c.estado).indexOf('pend') !== -1).length;
    const conGemelo = items.filter((it) => (it.gemelo.nivelesUnidades || []).length > 0 || (it.gemelo.fichaLegal && it.gemelo.fichaLegal.recepcionDefinitiva)).length;

    const kpiCards = [
      { l: 'Comunidades Activas', v: totalCom, s: conGemelo + ' con Gemelo Digital completo' },
      { l: 'Equipos Monitoreados', v: totalEquipos, s: atrasadas > 0 ? atrasadas + ' mantenciones atrasadas' : 'Sin atrasos críticos' },
      { l: 'Operación GCO App', v: tickets + ' / ' + cotizPend, s: 'Tickets abiertos · Cotiz. pendientes' + (cortesActivos ? (' · 🚨 ' + cortesActivos + ' cortes') : '') },
      { l: 'Bitácora Admin', v: state.bitacora.length, s: 'Notas estratégicas privadas' },
    ];

    if (state.gcoControl && state.gcoControl.connected) {
      const byCom = state.gcoControl.byCommunity || {};
      const keys = Object.keys(byCom);
      const totAud = keys.reduce((a, k) => a + Number((byCom[k].auditoriaFacturas && byCom[k].auditoriaFacturas.sinRevisar) || 0), 0);
      const totRev = keys.reduce((a, k) => a + Number((byCom[k].bandeja && byCom[k].bandeja.enRevision) || 0), 0);
      const pcts = keys.map((k) => Number((byCom[k].recaudacion && byCom[k].recaudacion.pct) || 0)).filter((p) => p > 0);
      const avgPct = pcts.length ? (Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10) : 0;
      kpiCards.push({
        l: 'GCO Control en Vivo',
        v: avgPct ? (avgPct + '%') : 'Activo',
        s: 'Recaudación prom. · ' + totRev + ' pagos en revisión · ' + totAud + ' facturas por revisar',
      });
    }

    $('cartera-kpis').innerHTML = kpiCards.map((k) => (
      '<div class="kpi-box"><div class="kpi-label">' + esc(k.l) + '</div><div class="kpi-val">' + esc(k.v) + '</div><div class="kpi-sub">' + esc(k.s) + '</div></div>'
    )).join('');

    renderEcosystemBar();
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
      const ctrl = findControlDataForGemelo(g);
      const recPct = ctrl && ctrl.stats && ctrl.stats.recaudacion ? ctrl.stats.recaudacion.pct : null;
      const audPending = ctrl && ctrl.stats && ctrl.stats.auditoriaFacturas ? ctrl.stats.auditoriaFacturas.sinRevisar : 0;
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
            (recPct !== null && recPct > 0 ? '<span style="color:var(--emerald);">💰 ' + recPct + '% rec.</span>' : '') +
            (audPending > 0 ? '<span style="color:var(--amber);">🧾 ' + audPending + ' fact.</span>' : '') +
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
    renderTabConciliacion();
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

  function renderControlLiveFinanzas(g) {
    const box = $('finanzas-control-live');
    if (!box) return;
    const ctrl = findControlDataForGemelo(g);
    if (!ctrl || !ctrl.stats) {
      box.innerHTML =
        '<div class="card-head" style="margin-bottom:0;">' +
          '<div>' +
            '<h2>📊 Pulso en Vivo desde GCO Control</h2>' +
            '<p>Conecta GCO Control (<code>panel-gco</code> o Supabase) para ver recaudación actual, Bandeja 2.0, convenios y pre-auditoría de facturas aquí.</p>' +
          '</div>' +
          '<div class="row-actions">' +
            '<button type="button" id="btn-fin-connect-control" class="btn-emerald btn-sm">🔗 Conectar GCO Control</button>' +
            '<a href="../panel-gco/" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">Abrir GCO Control ↗</a>' +
          '</div>' +
        '</div>';
      const btnC = $('btn-fin-connect-control');
      if (btnC) btnC.addEventListener('click', openControlBridgeModal);
      return;
    }

    const st = ctrl.stats;
    const rec = st.recaudacion || {};
    const mor = st.morosidad || {};
    const band = st.bandeja || {};
    const conv = st.convenios || {};
    const aud = st.auditoriaFacturas || {};
    const egr = st.flujoEgresos || {};
    const srcLbl = ctrl.source === 'supabase' ? 'Supabase en vivo' : 'Caché local GCO Control';

    box.innerHTML =
      '<div class="card-head">' +
        '<div>' +
          '<h2>📊 Pulso Financiero en Vivo — GCO Control <span class="badge-source">' + esc(srcLbl) + '</span></h2>' +
          '<p>Corte: ' + esc(ctrl.periodoLabel || 'Vigente') + ' · Banco: ' + esc((ctrl.communityMeta && ctrl.communityMeta.banco) || '--') + ' · Vencimiento día ' + esc((ctrl.communityMeta && ctrl.communityMeta.diaVencimiento) || '--') + '</p>' +
        '</div>' +
        '<div class="row-actions">' +
          '<button type="button" id="btn-fin-cfg-control" class="btn-ghost btn-sm">⚙️ Puente</button>' +
          '<a href="../panel-gco/" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">Abrir GCO Control ↗</a>' +
        '</div>' +
      '</div>' +
      '<div class="kpi-strip">' +
        '<div class="kpi-box"><div class="kpi-label">Recaudado / Emitido</div><div class="kpi-val" style="font-size:1.25rem;">' + fmtClp(rec.recaudado) + '</div><div class="kpi-sub">De ' + fmtClp(rec.emitido) + ' (' + (rec.pct || 0) + '%)</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Deuda Vencida Viva</div><div class="kpi-val" style="font-size:1.25rem;color:var(--amber);">' + fmtClp(mor.deudaVencidaTotal) + '</div><div class="kpi-sub">' + (mor.unidadesConDeuda || 0) + ' unid. con deuda · ' + (mor.unidadesCriticas3m || 0) + ' en corte ≥3m</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Bandeja 2.0</div><div class="kpi-val" style="font-size:1.25rem;">' + (band.conciliados || 0) + ' / ' + (band.total || 0) + '</div><div class="kpi-sub">' + (band.enRevision || 0) + ' en revisión · ' + (band.pendientes || 0) + ' pendientes</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Convenios Vigentes</div><div class="kpi-val" style="font-size:1.25rem;">' + (conv.vigentes || 0) + '</div><div class="kpi-sub">Acuerdos de pago activos</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Pre-Auditoría Facturas</div><div class="kpi-val" style="font-size:1.25rem;color:' + (aud.sinRevisar > 0 ? 'var(--amber)' : 'var(--emerald)') + ';">' + (aud.sinRevisar || 0) + '</div><div class="kpi-sub">Sin revisar de ' + (aud.total || 0) + ' (' + fmtClp(aud.montoActualTotal) + ')</div></div>' +
      '</div>' +
      '<div class="control-live-grid">' +
        '<div class="control-subcard">' +
          '<h3>🧾 Alertas Pre-Auditoría Facturas</h3>' +
          '<div class="ops-list" style="max-height:175px;">' +
            ((aud.alertas && aud.alertas.length)
              ? aud.alertas.map((f) => '<div class="ops-row"><strong>' + esc(f.proveedor) + '</strong><br><span class="muted-text" style="font-size:0.78rem;">Actual: ' + fmtClp(f.montoActual) + ' · Ant: ' + fmtClp(f.montoAnterior) + (f.variacionPct ? (' · Var: ' + f.variacionPct + '%') : '') + '</span></div>').join('')
              : '<p class="muted-text" style="font-size:0.82rem;">Todas las facturas del corte revisadas.</p>') +
          '</div>' +
        '</div>' +
        '<div class="control-subcard">' +
          '<h3>📥 Bandeja 2.0 y Pendientes</h3>' +
          '<div class="ops-list" style="max-height:175px;">' +
            (((st.pendientes && st.pendientes.items && st.pendientes.items.length) || (band.items && band.items.length))
              ? ((st.pendientes && st.pendientes.items) || []).slice(0, 6).map((p) => '<div class="ops-row"><span class="badge-pill badge-warn">Pend.</span> <strong>' + esc(p.unidad || 'Sin unidad') + '</strong> · ' + fmtClp(p.monto) + '</div>')
                  .concat((band.items || []).slice(0, 4).map((b) => '<div class="ops-row"><span class="badge-pill">' + esc(b.categoria || 'Bandeja') + '</span> <strong>' + esc(b.unidad || '--') + '</strong> · ' + fmtClp(b.monto) + '</div>')).join('')
              : '<p class="muted-text" style="font-size:0.82rem;">Sin comprobantes pendientes en Bandeja.</p>') +
          '</div>' +
        '</div>' +
        '<div class="control-subcard">' +
          '<h3>🤝 Convenios y Egresos del Mes</h3>' +
          '<div class="ops-list" style="max-height:175px;">' +
            ((conv.items && conv.items.length)
              ? conv.items.slice(0, 6).map((cv) => '<div class="ops-row"><span class="badge-pill">Convenio</span> <strong>Unidad ' + esc(cv.unidad) + '</strong> · ' + fmtClp(cv.montoTotal) + (cv.cuotas ? (' (' + cv.pagadas + '/' + cv.cuotas + ' cuotas)') : '') + '</div>').join('')
              : '') +
            ((egr.top && egr.top.length)
              ? egr.top.slice(0, 5).map((eg) => '<div class="ops-row"><span class="badge-pill badge-muted">Egreso</span> <strong>' + esc(eg.concepto) + '</strong> · ' + fmtClp(eg.montoActual) + '</div>').join('')
              : (!conv.items || conv.items.length === 0 ? '<p class="muted-text" style="font-size:0.82rem;">Sin convenios ni egresos detallados.</p>' : '')) +
          '</div>' +
        '</div>' +
      '</div>';

    const cfgBtn = $('btn-fin-cfg-control');
    if (cfgBtn) cfgBtn.addEventListener('click', openControlBridgeModal);
  }

  function renderTabFinanzas() {
    const g = getCurrentGemelo();
    renderControlLiveFinanzas(g);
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
     TAB 7: CONCILIACIÓN BANCARIA DIARIA & API COMUNIDADFELIZ
     ====================================================================== */
  async function loadCfStatus() {
    if (!state.backendSupportsIntranet) return;
    try {
      const res = await apiPost({ action: 'cfStatus', token: state.token });
      if (res && res.ok) {
        state.cfStatus = {
          connected: Boolean(res.connected),
          email: res.email || '',
          quota: res.quota || null,
          writesStatus: res.writesStatus || 'unknown',
        };
        if (state.cfStatus.connected && state.cfCommunities.length === 0) {
          const comRes = await apiPost({ action: 'cfListCommunities', token: state.token });
          if (comRes && comRes.ok && Array.isArray(comRes.communities)) {
            state.cfCommunities = comRes.communities;
            if (comRes.quota) state.cfStatus.quota = comRes.quota;
          }
        }
        if (state.selectedId) renderTabConciliacion();
      }
    } catch (e) {}
  }

  function renderTabConciliacion() {
    const g = getCurrentGemelo();
    if (!g) return;

    const st = state.cfStatus || {};
    const connBadge = $('cf-conn-badge');
    const quotaBadge = $('cf-quota-badge');
    const writesBadge = $('cf-writes-badge');
    const noteEl = $('cf-conn-note');

    if (st.connected) {
      connBadge.textContent = '✓ Conectado (' + (st.email || 'API v2') + ')';
      connBadge.className = 'badge-pill';
      $('btn-cf-disconnect').classList.remove('hidden');
      $('btn-cf-connect').textContent = '🔄 Re-vincular CF';
    } else {
      connBadge.textContent = 'Sin vincular';
      connBadge.className = 'badge-pill badge-warn';
      $('btn-cf-disconnect').classList.add('hidden');
      $('btn-cf-connect').textContent = '🔌 Conectar ComunidadFeliz';
    }

    if (st.quota && st.quota.limit !== null) {
      quotaBadge.textContent = 'Cuota mes: ' + st.quota.remaining + ' / ' + st.quota.limit;
      quotaBadge.className = Number(st.quota.remaining) < 30 ? 'badge-pill badge-warn' : 'badge-pill badge-muted';
    } else {
      quotaBadge.textContent = 'Cuota: --';
      quotaBadge.className = 'badge-pill badge-muted';
    }

    if (st.writesStatus === 'enabled') {
      writesBadge.textContent = 'Escrituras API: ✓ Activas';
      writesBadge.className = 'badge-pill';
    } else if (st.writesStatus === 'paid_plan_required') {
      writesBadge.textContent = 'Escrituras API: Solo lectura (Exportar XLSX $0)';
      writesBadge.className = 'badge-pill badge-warn';
    } else {
      writesBadge.textContent = 'Escrituras: Por verificar';
      writesBadge.className = 'badge-pill badge-muted';
    }

    const selCom = $('select-cf-community');
    const savedCfId = String((g.fichaLegal && g.fichaLegal.cfCommunityId) || (g.finanzasGC && g.finanzasGC.cfCommunityId) || '');
    const listCom = state.cfCommunities || [];
    if (listCom.length > 0) {
      selCom.innerHTML = '<option value="">Selecciona comunidad en ComunidadFeliz...</option>' +
        listCom.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.name) + ' (CF ID ' + esc(c.id) + (c.rut ? ' · ' + c.rut : '') + ')</option>').join('');
      if (savedCfId) selCom.value = savedCfId;
      else {
        const autoMatch = listCom.find((c) => norm(c.name).indexOf(norm(g.nombre).replace('edificio ', '').replace('condominio ', '')) !== -1);
        if (autoMatch) selCom.value = String(autoMatch.id);
      }
    } else if (savedCfId) {
      selCom.innerHTML = '<option value="' + esc(savedCfId) + '">Comunidad CF ID ' + esc(savedCfId) + '</option>';
      selCom.value = savedCfId;
    } else {
      selCom.innerHTML = '<option value="">Conecta ComunidadFeliz para listar comunidades...</option>';
    }

    noteEl.textContent = st.connected
      ? 'Sesión vinculada mediante refresh_token seguro en Apps Script (PropertiesService). No se guardan contraseñas ni datos personales en el repositorio público.'
      : 'Haz clic en "Conectar ComunidadFeliz" para vincular tu administrador una sola vez (solo refresh_token seguro en tu servidor Google Apps Script).';

    const dictNoteEl = $('cf-dict-control-note');
    if (dictNoteEl) {
      const ctrl = findControlDataForGemelo(g);
      const localCount = (ctrl && ctrl.diccionario) ? ctrl.diccionario.length : 0;
      const supaCount = (ctrl && ctrl.stats) ? Number(ctrl.stats.diccionarioCount || 0) : 0;
      const bestCount = Math.max(localCount, supaCount);
      dictNoteEl.textContent = bestCount > 0
        ? ('🧠 Refuerzo activo: ' + bestCount + ' titulares del Diccionario de GCO Control se cruzarán automáticamente al subir una cartola.')
        : '💡 Tip: Si abres GCO Control en este navegador o activas el puente Supabase, el conciliador usará también tu Diccionario de Pagadores histórico.';
    }

    renderConciliacionBandeja();
  }

  function renderConciliacionBandeja() {
    const items = state.concilItems || [];
    const kpiBox = $('concil-kpis');
    const toolbar = $('concil-toolbar');
    const wrap = $('concil-table-wrap');
    const expBtn = $('btn-cf-export-xlsx');
    const subBtn = $('btn-cf-submit-payments');

    if (items.length === 0) {
      kpiBox.classList.add('hidden');
      toolbar.classList.add('hidden');
      expBtn.disabled = true;
      subBtn.disabled = true;
      wrap.innerHTML = '<p class="muted-text">Sube una cartola bancaria (.xlsx, .xls o .csv) para cruzar automáticamente todos los abonos con las unidades y deudas vigentes de ComunidadFeliz.</p>';
      return;
    }

    const cntSeg = items.filter((i) => i.semaforo === 'SEGURO').length;
    const cntRev = items.filter((i) => i.semaforo === 'REVISAR').length;
    const cntConf = items.filter((i) => i.semaforo === 'CONFLICTO').length;
    const cntSkip = items.filter((i) => i.semaforo === 'DUPLICADO' || i.semaforo === 'IGNORAR').length;
    const selected = items.filter((i) => i.checked && i.propertyId);
    const sumSel = selected.reduce((acc, i) => acc + Number(i.monto || 0), 0);

    kpiBox.classList.remove('hidden');
    kpiBox.innerHTML = [
      { l: 'Abonos Leídos', v: items.length, s: 'Movimientos bancarios > $0' },
      { l: '🟢 Doble Candado', v: cntSeg, s: 'RUT / identidad + monto/glosa' },
      { l: '🟡 Por Revisar', v: cntRev, s: 'Confirmar unidad manualmente' },
      { l: '🔴 Conflicto / Multi', v: cntConf, s: 'Bloqueados por seguridad' },
      { l: '⚪ Ignorar / Dup.', v: cntSkip, s: 'Ya en CF o recaudación web' },
      { l: 'A Cargar Ahora', v: selected.length + ' (' + fmtClp(sumSel) + ')', s: 'Marcados y verificados' },
    ].map((k) => '<div class="kpi-box"><div class="kpi-label">' + esc(k.l) + '</div><div class="kpi-val" style="font-size:1.18rem;">' + esc(k.v) + '</div><div class="kpi-sub">' + esc(k.s) + '</div></div>').join('');

    toolbar.classList.remove('hidden');
    const bankSel = $('select-cf-bank');
    const banks = state.concilBanks || [];
    if (banks.length > 0 && bankSel.options.length !== banks.length + 1) {
      bankSel.innerHTML = '<option value="">(Cuenta por defecto CF)</option>' +
        banks.map((b) => '<option value="' + esc(b.id) + '">' + esc(b.name || ('Cuenta ' + b.id)) + (b.default ? ' ★' : '') + '</option>').join('');
      const defB = banks.find((b) => b.default) || banks.find((b) => b.active);
      if (defB) bankSel.value = String(defB.id);
    }

    const filters = [
      { id: 'ALL', lbl: 'Todos (' + items.length + ')' },
      { id: 'SEGURO', lbl: '🟢 Doble Candado (' + cntSeg + ')' },
      { id: 'REVISAR', lbl: '🟡 Revisar (' + cntRev + ')' },
      { id: 'CONFLICTO', lbl: '🔴 Conflictos (' + cntConf + ')' },
      { id: 'SKIP', lbl: '⚪ Dup./Web (' + cntSkip + ')' },
    ];
    $('concil-filter-chips').innerHTML = filters.map((f) => (
      '<button type="button" class="chip-btn' + (state.concilFilter === f.id ? ' active' : '') + '" data-cf-filter="' + f.id + '">' + esc(f.lbl) + '</button>'
    )).join('') +
      '<button type="button" class="chip-btn" id="btn-cf-mark-seguros" title="Marcar únicamente pagos con Doble Candado verde">☑️ Solo 🟢 Seguros</button>' +
      '<button type="button" class="chip-btn" id="btn-cf-unmark-all" title="Desmarcar todas las filas">☐ Desmarcar todo</button>';

    $('concil-filter-chips').querySelectorAll('[data-cf-filter]').forEach((b) => {
      b.onclick = () => {
        state.concilFilter = b.getAttribute('data-cf-filter');
        renderConciliacionBandeja();
      };
    });
    const btnMarkSeg = $('btn-cf-mark-seguros');
    if (btnMarkSeg) {
      btnMarkSeg.onclick = () => {
        items.forEach((it) => { it.checked = (it.semaforo === 'SEGURO' && Boolean(it.propertyId)); });
        renderConciliacionBandeja();
      };
    }
    const btnUnmarkAll = $('btn-cf-unmark-all');
    if (btnUnmarkAll) {
      btnUnmarkAll.onclick = () => {
        items.forEach((it) => { it.checked = false; });
        renderConciliacionBandeja();
      };
    }

    expBtn.disabled = selected.length === 0;
    subBtn.disabled = selected.length === 0;

    const visible = items.filter((it) => {
      if (state.concilFilter === 'SEGURO') return it.semaforo === 'SEGURO';
      if (state.concilFilter === 'REVISAR') return it.semaforo === 'REVISAR';
      if (state.concilFilter === 'CONFLICTO') return it.semaforo === 'CONFLICTO';
      if (state.concilFilter === 'SKIP') return it.semaforo === 'DUPLICADO' || it.semaforo === 'IGNORAR';
      return true;
    });

    const unitOptsHtml = '<option value="">-- Seleccionar unidad --</option>' +
      (state.concilUnits || []).map((u) => '<option value="' + esc(u.propertyId) + '">' + esc(u.unidad) + (u.deuda > 0 ? (' (Deuda ' + fmtClp(u.deuda) + ')') : '') + '</option>').join('');

    let html = '<table class="fin-table"><thead><tr><th>Cargar</th><th>Fecha</th><th>Monto</th><th>Cartola Bancaria</th><th>Verificación CF &amp; Deuda</th><th>Estado</th><th>Unidad CF</th><th>Medio</th></tr></thead><tbody>';
    visible.forEach((it) => {
      const idx = items.indexOf(it);
      const rowCls = it.semaforo === 'SEGURO' ? 'concil-row-ok'
        : (it.semaforo === 'CONFLICTO' ? 'concil-row-crit'
          : (it.semaforo === 'REVISAR' ? 'concil-row-warn' : 'concil-row-skip'));
      const bCls = it.semaforo === 'SEGURO' ? ''
        : (it.semaforo === 'CONFLICTO' ? 'badge-crit'
          : (it.semaforo === 'REVISAR' ? 'badge-warn' : 'badge-muted'));
      const iconLbl = it.semaforo === 'SEGURO' ? '🟢 Doble Candado'
        : (it.semaforo === 'CONFLICTO' ? '🔴 Conflicto'
          : (it.semaforo === 'REVISAR' ? '🟡 Revisar' : ('⚪ ' + it.semaforo)));

      const deudaVal = Number(it.deudaUnidad || 0);
      let diffHtml = '';
      if (it.propertyId && deudaVal > 0) {
        const diff = Number(it.monto || 0) - deudaVal;
        if (Math.abs(diff) <= 50) {
          diffHtml = '<span class="badge-pill">✓ Calza exacto con deuda</span>';
        } else if (diff < 0) {
          diffHtml = '<span class="badge-pill badge-warn">Abono parcial (faltan ' + fmtClp(Math.abs(diff)) + ')</span>';
        } else {
          diffHtml = '<span class="badge-pill badge-blue">Excede deuda (+' + fmtClp(diff) + ')</span>';
        }
      } else if (it.propertyId) {
        diffHtml = '<span class="badge-pill badge-muted">Saldo vencido CF: $0</span>';
      }

      const candList = Array.isArray(it.candidatasMultiUnidad) && it.candidatasMultiUnidad.length > 0
        ? ('<div class="muted-text" style="font-size:0.73rem;color:#fca5a5;">Candidatas: ' + esc(it.candidatasMultiUnidad.join(' · ')) + '</div>')
        : '';

      html +=
        '<tr class="' + rowCls + '">' +
          '<td><input type="checkbox" class="concil-chk" data-cidx="' + idx + '"' + (it.checked ? ' checked' : '') + '></td>' +
          '<td>' + esc(it.fecha) + '</td>' +
          '<td><strong>' + fmtClp(it.monto) + '</strong></td>' +
          '<td style="max-width:260px;white-space:normal;"><div>' + esc(it.glosa) + '</div><div class="muted-text" style="font-size:0.73rem;">' + (it.rutDetectado ? ('RUT ' + esc(it.rutDetectado) + ' · ') : '') + 'Op: ' + esc(it.operacion || '--') + '</div></td>' +
          '<td style="max-width:250px;white-space:normal;">' +
            (it.residenteCF ? ('<div><strong>' + esc(it.residenteCF) + '</strong></div>') : '') +
            '<div style="margin:2px 0;">' + diffHtml + '</div>' +
            candList +
            '<div class="muted-text" style="font-size:0.73rem;">' + esc(it.motivo) + '</div>' +
          '</td>' +
          '<td><span class="badge-pill ' + bCls + '">' + esc(iconLbl) + '</span></td>' +
          '<td><select class="concil-select-unit" data-uidx="' + idx + '">' + unitOptsHtml + '</select></td>' +
          '<td><select class="concil-select-unit" style="min-width:110px;" data-tidx="' + idx + '">' +
            '<option value="transference"' + (it.paymentType === 'transference' ? ' selected' : '') + '>Transferencia</option>' +
            '<option value="deposit"' + (it.paymentType === 'deposit' ? ' selected' : '') + '>Depósito</option>' +
            '<option value="cheque"' + (it.paymentType === 'cheque' ? ' selected' : '') + '>Cheque</option>' +
          '</select></td>' +
        '</tr>';
    });
    html += '</tbody></table>';
    wrap.innerHTML = html;

    // Set selected unit values & bind events
    wrap.querySelectorAll('[data-uidx]').forEach((sel) => {
      const i = Number(sel.getAttribute('data-uidx'));
      if (items[i].propertyId) sel.value = String(items[i].propertyId);
      sel.onchange = () => {
        const pid = Number(sel.value || 0);
        const foundU = (state.concilUnits || []).find((u) => Number(u.propertyId) === pid);
        items[i].propertyId = pid || null;
        items[i].unidad = foundU ? foundU.unidad : '';
        items[i].deudaUnidad = foundU ? Number(foundU.deuda || 0) : 0;
        items[i].checked = Boolean(pid);
        renderConciliacionBandeja();
      };
    });
    wrap.querySelectorAll('[data-tidx]').forEach((sel) => {
      const i = Number(sel.getAttribute('data-tidx'));
      sel.onchange = () => { items[i].paymentType = sel.value; };
    });
    wrap.querySelectorAll('[data-cidx]').forEach((chk) => {
      const i = Number(chk.getAttribute('data-cidx'));
      chk.onchange = () => {
        if (chk.checked && !items[i].propertyId) {
          alert('Selecciona primero una unidad en la fila antes de marcarla para carga.');
          chk.checked = false;
          return;
        }
        items[i].checked = chk.checked;
        renderConciliacionBandeja();
      };
    });
  }

  function cfParseBankDate(raw) {
    if (raw instanceof Date && !isNaN(raw.getTime())) return raw.toISOString().slice(0, 10);
    if (typeof raw === 'number' && raw > 25000 && raw < 70000) {
      const dt = new Date(Math.round((raw - 25569) * 86400 * 1000));
      if (!isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
    }
    const s = String(raw || '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
    if (m) {
      const yr = m[3].length === 2 ? ('20' + m[3]) : m[3];
      return yr + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    }
    return '';
  }

  function cfParseClpAmount(raw) {
    if (typeof raw === 'number') return Math.round(raw);
    const s = String(raw || '').replace(/\$/g, '').replace(/\s+/g, '').replace(/\./g, '').replace(',', '.');
    const n = Number(s);
    return isNaN(n) ? 0 : Math.round(n);
  }

  function parseBankStatementFile(file) {
    return new Promise((resolve, reject) => {
      if (typeof window.XLSX === 'undefined') {
        reject(new Error('No se cargó la librería XLSX. Verifica conexión a internet y recarga.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const wb = window.XLSX.read(ev.target.result, { type: 'array', cellDates: true });
          const ws = wb.Sheets[wb.SheetNames[0]];
          const rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
          let hdrIdx = -1, colFecha = -1, colGlosa = -1, colAbono = -1, colDocto = -1;

          for (let r = 0; r < Math.min(35, rows.length); r++) {
            const cells = (rows[r] || []).map((c) => norm(c));
            const cf = cells.findIndex((x) => x.indexOf('fecha') !== -1);
            const cg = cells.findIndex((x) => x.indexOf('descrip') !== -1 || x.indexOf('glosa') !== -1 || x.indexOf('detalle') !== -1 || x.indexOf('movimiento') !== -1);
            const ca = cells.findIndex((x) => x.indexOf('abono') !== -1 || x.indexOf('deposito') !== -1 || x.indexOf('depósito') !== -1 || x.indexOf('credito') !== -1 || x.indexOf('crédito') !== -1 || x === 'monto');
            const cd = cells.findIndex((x) => x.indexOf('docto') !== -1 || x.indexOf('operaci') !== -1 || x.indexOf('documento') !== -1 || x.indexOf('numero') !== -1 || x.indexOf('número') !== -1);
            if (cf !== -1 && cg !== -1 && ca !== -1) {
              hdrIdx = r;
              colFecha = cf; colGlosa = cg; colAbono = ca; colDocto = cd;
              break;
            }
          }
          if (hdrIdx === -1) {
            throw new Error('No se detectaron columnas de Fecha, Descripción/Glosa y Abono/Depósito en la cartola.');
          }

          const out = [];
          for (let r = hdrIdx + 1; r < rows.length; r++) {
            const row = rows[r] || [];
            const fecha = cfParseBankDate(row[colFecha]);
            const glosa = String(row[colGlosa] || '').trim();
            const monto = cfParseClpAmount(row[colAbono]);
            if (!fecha || !glosa || monto <= 0) continue;
            const gLow = norm(glosa);
            if (gLow.indexOf('saldo final') !== -1 || gLow.indexOf('saldo inicial') !== -1 || /^(traspaso a:|app-traspaso a:|pago: proveedores)/.test(gLow)) continue;
            const op = colDocto >= 0 ? String(row[colDocto] || '').replace(/\.0$/, '').trim() : '';
            const ruts = (glosa.match(/\b0?\d{1,2}\.?\d{3}\.?\d{3}-?[0-9kK]\b|\b0\d{7,8}[0-9kK]\b|\b\d{7,8}-[0-9kK]\b/g) || []);
            const hash = [fecha, monto, gLow.replace(/\s+/g, ' '), op].join('|');
            out.push({ hash: hash, fecha: fecha, monto: monto, glosa: glosa, operacion: op, ruts: ruts });
          }
          resolve(out);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('Error leyendo archivo de cartola.'));
      reader.readAsArrayBuffer(file);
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

    // Ficha Operativa y Gobierno (GCO App Comunidades + GCO Control metadata bancaria)
    const opsPanel = $('ficha-ops-panel');
    if (opsPanel) {
      const comApp = findAppCommunityProfile(g) || {};
      const ctrl = findControlDataForGemelo(g);
      const meta = (ctrl && ctrl.communityMeta) || {};
      opsPanel.innerHTML =
        '<div class="card-head">' +
          '<div>' +
            '<h2>🏛️ Ficha Operativa y Gobierno <span class="badge-source">GCO App + Control</span></h2>' +
            '<p>Comité de Administración, turnos de conserjería, contactos de emergencia y cuenta bancaria</p>' +
          '</div>' +
        '</div>' +
        '<div class="kv-list">' +
          '<div class="kv-item"><span>Comité de Administración</span>' + esc(comApp.comiteRepresentantes || 'Por registrar en hoja Comunidades (GCO App)') + '</div>' +
          '<div class="kv-item"><span>Vigencia Comité</span>' + esc(comApp.comiteVigencia || '--') + '</div>' +
          '<div class="kv-item"><span>Turnos Conserjería</span>' + esc(comApp.personalTurnos || '--') + '</div>' +
          '<div class="kv-item"><span>Contactos Emergencia</span>' + esc(comApp.contactosEmergencia || '--') + '</div>' +
          '<div class="kv-item"><span>Responsables GCO</span>' + esc(comApp.responsablesGco || '--') + '</div>' +
          '<div class="kv-item"><span>Cuenta Bancaria &amp; Vencimiento</span>' + esc((meta.banco ? (meta.banco + ' · Cta ' + (meta.cuenta || '--') + ' · Día ' + (meta.diaVencimiento || '--')) : (comApp.plataformaFinanciera || 'ComunidadFeliz'))) + '</div>' +
        '</div>' +
        (comApp.notasGenerales ? '<p class="muted-text" style="margin-top:10px;font-size:0.82rem;"><strong>Notas operativas:</strong> ' + esc(comApp.notasGenerales) + '</p>' : '');
    }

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
    const cortes = (snap.cortes || []).filter((c) => norm(c.edificioId) === norm(g.edificioId));
    const cotizaciones = (snap.cotizaciones || []).filter((c) => norm(c.edificioId) === norm(g.edificioId));
    const inventarioBajo = (snap.inventario || []).filter((inv) => norm(inv.edificioId) === norm(g.edificioId) && Number(inv.stockActual || 0) <= Number(inv.stockMinimo || 0));
    const rondas = (snap.rondas || []).filter((r) => norm(r.edificioId) === norm(g.edificioId));
    const bNorm = controlNormKey(g.nombre || g.edificioId);
    const levantamientos = (snap.levantamientos || []).filter((lv) => {
      const ln = controlNormKey(lv.edificioNombre);
      return ln && bNorm && (ln.indexOf(bNorm) !== -1 || bNorm.indexOf(ln) !== -1);
    });

    $('ops-live-summary').innerHTML =
      '<div class="planos-kpis">' +
        '<div class="kpi-box"><div class="kpi-label">Equipos GCO App</div><div class="kpi-val">' + equipos.length + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Tickets / Órdenes</div><div class="kpi-val">' + tickets.length + ' / ' + ordenes.length + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Cotiz. / Docs</div><div class="kpi-val">' + cotizaciones.length + ' / ' + docs.length + '</div></div>' +
      '</div>';

    $('ops-equipos-list').innerHTML = equipos.length === 0
      ? '<p class="muted-text">No hay equipos registrados en GCO App para este ID.</p>'
      : equipos.map((eq) => {
          const sem = eq.semaforo || {};
          const cls = sem.color === 'rojo' ? 'badge-crit' : (sem.color === 'amarillo' ? 'badge-warn' : (sem.color === 'verde' ? 'badge-pill' : 'badge-muted'));
          return '<div class="ops-row"><div class="row-actions" style="justify-content:space-between;"><strong>' + esc(eq.nombre) + '</strong><span class="badge-pill ' + cls + '">' + esc(sem.etiquetaCorta || sem.color || 'Estado') + '</span></div><div class="muted-text" style="font-size:0.78rem;">' + esc(eq.empresa || 'Sin mantenedor') + ' · Próx: ' + esc(sem.proximaVisita || '--') + '</div></div>';
        }).join('');

    const alerts = []
      .concat(cortes.map((c) => '<div class="ops-row"><span class="badge-pill ' + (norm(c.estado) === 'resuelto' ? 'badge-muted' : 'badge-crit') + '">Corte ' + esc(c.tipo || 'Suministro') + '</span> <strong>' + esc(c.sectorAfectado || 'Edificio') + ':</strong> ' + esc(c.detalle || c.estado) + '</div>'))
      .concat(tickets.map((t) => '<div class="ops-row"><span class="badge-pill badge-warn">Ticket</span> <strong>' + esc(t.equipoId || 'General') + ':</strong> ' + esc(t.descripcion) + '</div>'))
      .concat(ordenes.map((o) => '<div class="ops-row"><span class="badge-pill badge-blue">Orden</span> <strong>' + esc(o.titulo) + '</strong> (' + esc(o.prioridad) + ')</div>'))
      .concat(cotizaciones.slice(0, 8).map((c) => '<div class="ops-row"><span class="badge-pill ' + (norm(c.estado).indexOf('aprob') !== -1 ? 'badge-pill' : 'badge-warn') + '">Cotización ' + esc(c.estado || '') + '</span> <strong>' + esc(c.proveedor) + '</strong> · ' + fmtClp(c.montoClp) + ' · ' + esc(c.descripcion || '') + (c.linkPdf ? ' <a href="' + esc(c.linkPdf) + '" target="_blank" rel="noopener noreferrer" style="color:var(--emerald);">PDF ↗</a>' : '') + '</div>'))
      .concat(docs.filter((d) => d.colorVencimiento === 'rojo' || d.colorVencimiento === 'amarillo' || d.fechaVencimiento)
        .slice(0, 10)
        .map((d) => '<div class="ops-row"><span class="badge-pill ' + (d.colorVencimiento === 'rojo' ? 'badge-crit' : (d.colorVencimiento === 'amarillo' ? 'badge-warn' : 'badge-muted')) + '">Doc. ' + esc(d.categoria || '') + '</span> <strong>' + esc(d.titulo) + '</strong> (Vence: ' + esc(d.fechaVencimiento || '--') + ')' + (d.linkPdf ? ' <a href="' + esc(d.linkPdf) + '" target="_blank" rel="noopener noreferrer" style="color:var(--emerald);">PDF ↗</a>' : '') + '</div>'))
      .concat(inventarioBajo.map((inv) => '<div class="ops-row"><span class="badge-pill badge-warn">Stock bajo</span> <strong>' + esc(inv.producto) + ':</strong> ' + esc(inv.stockActual) + ' / min ' + esc(inv.stockMinimo) + ' ' + esc(inv.unidad || '') + '</div>'));

    $('ops-alerts-list').innerHTML = alerts.length ? alerts.join('') : '<p class="muted-text">Sin cortes, tickets, órdenes, cotizaciones ni documentos críticos pendientes.</p>';

    // Radar CapEx + Levantamientos + Rondas en Terreno
    const capexWrap = $('ops-capex-levantamientos');
    if (capexWrap) {
      const capexEquipos = equipos.filter((e) => Number(e.costoReemplazoEst || 0) > 0 || Number(e.vidaUtilAnios || 0) > 0);
      const totalCapex = capexEquipos.reduce((a, e) => a + Number(e.costoReemplazoEst || 0), 0);
      const nowY = new Date().getFullYear();

      const capexHtml = capexEquipos.length
        ? ('<div class="ops-row" style="background:rgba(46,125,50,0.12);"><strong>Exposición CapEx Equipos Evaluados:</strong> ' + fmtClp(totalCapex) + '</div>' +
          capexEquipos.slice(0, 8).map((eq) => {
            const age = eq.anioInstalacion ? Math.max(0, nowY - Number(eq.anioInstalacion)) : null;
            const vida = Number(eq.vidaUtilAnios || 0);
            const pctVida = (age !== null && vida > 0) ? Math.min(100, Math.round((age / vida) * 100)) : 0;
            return '<div class="ops-row">' +
              '<div class="row-actions" style="justify-content:space-between;"><strong>' + esc(eq.nombre) + '</strong><span>' + (eq.costoReemplazoEst ? fmtClp(eq.costoReemplazoEst) : ('Condición ' + (eq.condicion || '--') + '/5')) + '</span></div>' +
              '<div class="muted-text" style="font-size:0.76rem;">Instalación: ' + esc(eq.anioInstalacion || '--') + ' · Vida útil: ' + esc(vida || '--') + ' años' + (age !== null && vida ? (' (' + pctVida + '% consumido)') : '') + '</div>' +
              (vida > 0 ? '<div class="capex-bar"><div class="capex-fill" style="width:' + pctVida + '%;"></div></div>' : '') +
            '</div>';
          }).join(''))
        : '';

      const levHtml = levantamientos.slice(0, 5).map((lv) => (
        '<div class="ops-row"><span class="badge-pill badge-blue">Levantamiento ' + esc(lv.fecha) + '</span> <strong>' + esc(lv.edificioNombre) + '</strong> · ' + lv.operativos + ' OK · ' + lv.observaciones + ' obs · ' + lv.criticos + ' críticos' +
        (lv.linkPdf ? (' <a href="' + esc(lv.linkPdf) + '" target="_blank" rel="noopener noreferrer" style="color:var(--emerald);">Ver PDF ↗</a>') : '') + '</div>'
      )).join('');

      const rondasHtml = rondas.slice(0, 4).map((r) => (
        '<div class="ops-row"><span class="badge-pill">Ronda ' + esc(r.fecha) + '</span> ' + r.conformes + '/' + r.totalEspacios + ' conformes · ' + r.urgentes + ' urgentes' +
        (r.linkPdf ? (' <a href="' + esc(r.linkPdf) + '" target="_blank" rel="noopener noreferrer" style="color:var(--emerald);">Informe PDF ↗</a>') : '') + '</div>'
      )).join('');

      capexWrap.innerHTML = (capexHtml + levHtml + rondasHtml) || '<p class="muted-text">Aún no hay levantamientos, rondas ni valorización CapEx registrados para esta comunidad.</p>';
    }

    // Cumplimiento y Notas desde GCO Control (si está conectado)
    const leyCtrl = $('ley-control-panel');
    if (leyCtrl) {
      const ctrl = findControlDataForGemelo(g);
      const cl = ctrl && ctrl.stats ? ctrl.stats.cumplimientoLey : null;
      const notas = ctrl && ctrl.stats ? (ctrl.stats.notasPendientes || []) : [];
      if (cl || notas.length > 0) {
        const clEntries = cl && typeof cl === 'object' ? Object.keys(cl).slice(0, 6) : [];
        leyCtrl.innerHTML =
          '<div class="control-subcard" style="margin-bottom:12px;">' +
            '<h3>⚖️ Sincronizado con GCO Control</h3>' +
            (clEntries.length ? '<div class="ops-list">' + clEntries.map((k) => '<div class="ops-row"><strong>' + esc(k) + ':</strong> ' + esc(typeof cl[k] === 'object' ? JSON.stringify(cl[k]) : cl[k]) + '</div>').join('') + '</div>' : '') +
            (notas.length ? '<div class="ops-list" style="margin-top:8px;">' + notas.slice(0, 5).map((n) => '<div class="ops-row"><span class="badge-pill badge-warn">Nota Control</span> <strong>' + esc(n.titulo) + ':</strong> ' + esc(n.detalle) + '</div>').join('') + '</div>' : '') +
          '</div>';
      } else {
        leyCtrl.innerHTML = '';
      }
    }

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
    const cotiz = (snap.cotizaciones || []).filter((c) => norm(c.edificioId) === norm(g.edificioId));
    const ctrlAsam = findControlDataForGemelo(g);
    const ctrlRec = (ctrlAsam && ctrlAsam.stats && ctrlAsam.stats.recaudacion) || null;
    const ctrlConv = (ctrlAsam && ctrlAsam.stats && ctrlAsam.stats.convenios) || null;
    const ctrlAud = (ctrlAsam && ctrlAsam.stats && ctrlAsam.stats.auditoriaFacturas) || null;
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
            '<div class="kpi-box"><div class="kpi-label">Cotizaciones</div><div class="kpi-val">' + cotiz.length + '</div></div>' +
          '</div>' +
          '<div class="ops-list" style="max-height:280px;">' +
            equipos.map((eq) => '<div class="ops-row"><strong>' + esc(eq.nombre) + '</strong> · ' + esc(eq.empresa || '--') + ' <span class="badge-pill">' + esc(eq.semaforo ? eq.semaforo.etiquetaCorta : '--') + '</span></div>').join('') +
          '</div>',
      },
      {
        title: '5. Gasto Común, Recaudación y Morosidad (Anonimizada)',
        html: (lastFin || (ctrlRec && ctrlRec.emitido > 0))
          ? '<div class="kpi-strip">' +
              (lastFin
                ? '<div class="kpi-box"><div class="kpi-label">Último Cierre CF (' + esc(lastFin.periodo) + ')</div><div class="kpi-val" style="font-size:1.3rem;">' + fmtClp(lastFin.totalEmitidoMes) + '</div><div class="kpi-sub">Emitido del mes</div></div>' +
                  '<div class="kpi-box"><div class="kpi-label">Recaudado CF</div><div class="kpi-val" style="font-size:1.3rem;color:var(--emerald);">' + fmtClp(lastFin.totalPagado) + '</div><div class="kpi-sub">Tasa cobro: ' + (lastFin.tasaRecaudacionPct || 0) + '%</div></div>' +
                  '<div class="kpi-box"><div class="kpi-label">Tramos de Mora</div><div class="kpi-val" style="font-size:1.05rem;">' + lastFin.unidadesAlDia + ' al día · ' + (lastFin.unidadesMora1 + lastFin.unidadesMora2) + ' (1-2m) · ' + lastFin.unidadesMora3Plus + ' (3+m)</div><div class="kpi-sub">100% Anonimizada (sin RUTs ni nombres)</div></div>'
                : '') +
              (ctrlRec && ctrlRec.emitido > 0
                ? '<div class="kpi-box"><div class="kpi-label">Pulso Vivo GCO Control</div><div class="kpi-val" style="font-size:1.2rem;color:var(--emerald);">' + (ctrlRec.pct || 0) + '%</div><div class="kpi-sub">Recaudado: ' + fmtClp(ctrlRec.recaudado) + ' · Convenios: ' + ((ctrlConv && ctrlConv.vigentes) || 0) + ' · Fact. por rev: ' + ((ctrlAud && ctrlAud.sinRevisar) || 0) + '</div></div>'
                : '') +
            '</div>' + (lastFin ? buildFinChartSvg(finMeses) : '')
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
          state.leafletMap.fitBounds(state.leafletBounds, { padding: [70, 70], maxZoom: 13 });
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
          '<label class="field"><span>Nombre Oficial</span><input name="nombre" placeholder="Ej. Comunidad Modelo" required></label>' +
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

    // Conciliación Bancaria & API v2 ComunidadFeliz
    $('btn-cf-connect').addEventListener('click', () => {
      openModal(
        'Vincular API Oficial ComunidadFeliz v2',
        '<p class="muted-text" style="margin-bottom:12px;">Tus credenciales se envían directo a tu servidor Google Apps Script para obtener un <code>refresh_token</code> seguro (la contraseña no se guarda en ningún archivo).</p>' +
        '<form id="cf-connect-form" class="stack-form">' +
          '<label class="field"><span>Correo Administrador ComunidadFeliz</span><input type="email" name="email" value="' + esc((state.cfStatus && state.cfStatus.email) || '') + '" required></label>' +
          '<label class="field"><span>Contraseña ComunidadFeliz</span><input type="password" name="password" required></label>' +
          '<div id="cf-connect-err" class="alert-error hidden"></div>' +
          '<button type="submit" id="btn-cf-connect-go" class="btn-emerald btn-full">🔐 Vincular Cuenta ComunidadFeliz</button>' +
        '</form>'
      );
      $('cf-connect-form').onsubmit = async (e) => {
        e.preventDefault();
        const errBox = $('cf-connect-err');
        const btn = $('btn-cf-connect-go');
        errBox.classList.add('hidden');
        btn.disabled = true;
        btn.textContent = 'Conectando con ComunidadFeliz...';
        try {
          const res = await apiPost({
            action: 'cfConnect',
            token: state.token,
            email: e.target.email.value.trim(),
            password: e.target.password.value,
          });
          if (!res || !res.ok) throw new Error((res && res.error) || 'Error autenticando con ComunidadFeliz.');
          state.cfStatus = {
            connected: true,
            email: res.email || e.target.email.value.trim(),
            quota: res.quota || null,
            writesStatus: res.writesStatus || 'unknown',
          };
          state.cfCommunities = res.communities || [];
          closeModal();
          renderTabConciliacion();
          alert('Conectado con ComunidadFeliz (' + state.cfCommunities.length + ' comunidades encontradas).');
        } catch (err) {
          errBox.textContent = err.message;
          errBox.classList.remove('hidden');
        } finally {
          btn.disabled = false;
          btn.textContent = '🔐 Vincular Cuenta ComunidadFeliz';
        }
      };
    });

    $('btn-cf-disconnect').addEventListener('click', async () => {
      if (!confirm('¿Desconectar y revocar el token de ComunidadFeliz en Apps Script?')) return;
      await apiPost({ action: 'cfDisconnect', token: state.token }).catch(() => {});
      state.cfStatus = { connected: false, email: '', quota: null, writesStatus: 'unknown' };
      state.cfCommunities = [];
      renderTabConciliacion();
    });

    $('btn-cf-sync-finanzas').addEventListener('click', async () => {
      const g = getCurrentGemelo();
      const cfId = $('select-cf-community').value;
      if (!g || !cfId) {
        alert('Conecta ComunidadFeliz y selecciona la comunidad correspondiente.');
        return;
      }
      const btn = $('btn-cf-sync-finanzas');
      btn.disabled = true;
      btn.textContent = 'Sincronizando CF...';
      try {
        const res = await apiPost({
          action: 'cfSyncGemeloFinanzas',
          token: state.token,
          edificioId: g.edificioId,
          cfCommunityId: cfId,
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Error sincronizando ComunidadFeliz.');
        if (res.gemelo) state.gemelosById[g.edificioId] = res.gemelo;
        if (Array.isArray(res.bankAccounts)) state.concilBanks = res.bankAccounts;
        if (res.quota) state.cfStatus.quota = res.quota;
        renderTabConciliacion();
        renderTabFinanzas();
        renderTabEdificio();
        alert(res.message || 'Finanzas sincronizadas desde ComunidadFeliz.');
      } catch (err) {
        alert('Error: ' + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = '🔄 Sincronizar Finanzas en Vivo';
      }
    });

    $('input-cartola-file').addEventListener('change', async (ev) => {
      const file = ev.target.files[0];
      ev.target.value = '';
      if (!file) return;
      const g = getCurrentGemelo();
      const cfId = $('select-cf-community').value;
      if (!g || !cfId) {
        alert('Primero conecta ComunidadFeliz y selecciona la comunidad en el desplegable.');
        return;
      }
      const banner = $('concil-result-banner');
      banner.classList.add('hidden');
      $('concil-table-wrap').innerHTML = '<p class="muted-text">Leyendo cartola y cruzando abonos contra deudas vigentes e historial de ComunidadFeliz...</p>';
      try {
        const movimientos = await parseBankStatementFile(file);
        if (movimientos.length === 0) throw new Error('No se encontraron abonos mayores a $0 en la cartola.');
        const ctrlMatch = findControlDataForGemelo(g);
        const extraDict = (ctrlMatch && Array.isArray(ctrlMatch.diccionario)) ? ctrlMatch.diccionario : [];
        const res = await apiPost({
          action: 'cfReconcileStatement',
          token: state.token,
          edificioId: g.edificioId,
          edificioNombre: g.nombre,
          cfCommunityId: cfId,
          movimientos: movimientos,
          extraDictionary: extraDict,
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Error ejecutando cruce en servidor.');
        state.concilUnits = res.unitOptions || [];
        state.concilBanks = res.bankAccounts || [];
        if (res.quota) state.cfStatus.quota = res.quota;
        state.concilItems = (res.items || []).map((it) => Object.assign({}, it, {
          checked: it.semaforo === 'SEGURO' && Boolean(it.propertyId),
        }));
        state.concilFilter = 'ALL';
        renderTabConciliacion();
      } catch (err) {
        banner.textContent = err.message;
        banner.classList.remove('hidden');
        renderConciliacionBandeja();
      }
    });

    $('btn-cf-export-xlsx').addEventListener('click', () => {
      if (typeof window.XLSX === 'undefined') {
        alert('Falta librería XLSX.');
        return;
      }
      const g = getCurrentGemelo();
      const selected = (state.concilItems || []).filter((i) => i.checked && i.propertyId);
      if (selected.length === 0) return;
      const rows = selected.map((it) => ({
        Unidad: it.unidad,
        'Fecha de pago': it.fecha,
        Monto: it.monto,
        'Medio de pago': it.paymentType === 'deposit' ? 'Depósito' : (it.paymentType === 'cheque' ? 'Cheque' : 'Transferencia'),
        'Número de pago': it.operacion || '',
        Glosa: it.glosa,
      }));
      const ws = window.XLSX.utils.json_to_sheet(rows);
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, 'Pagos_Conciliados');
      window.XLSX.writeFile(wb, (g ? g.edificioId : 'GCO') + '_pagos_conciliados_' + new Date().toISOString().slice(0, 10) + '.xlsx');
    });

    $('btn-cf-submit-payments').addEventListener('click', async () => {
      const g = getCurrentGemelo();
      const cfId = $('select-cf-community').value;
      const selected = (state.concilItems || []).filter((i) => i.checked && i.propertyId);
      if (!g || !cfId || selected.length === 0) return;
      const total = selected.reduce((acc, i) => acc + Number(i.monto || 0), 0);
      const notify = $('chk-cf-notify').checked;
      if (!confirm(
        '¿Cargar ' + selected.length + ' pagos por un total de ' + fmtClp(total) + ' en ComunidadFeliz (' + g.nombre + ')?' +
        (notify ? '\n⚠️ Se enviará comprobante por correo a los residentes.' : '\n(Sin envío de correo automático a residentes)')
      )) return;

      const btn = $('btn-cf-submit-payments');
      const banner = $('concil-result-banner');
      btn.disabled = true;
      btn.textContent = 'Cargando pagos...';
      banner.classList.add('hidden');
      try {
        const res = await apiPost({
          action: 'cfSubmitPayments',
          token: state.token,
          edificioId: g.edificioId,
          cfCommunityId: cfId,
          bankAccountId: $('select-cf-bank').value || null,
          notifyOnCreate: notify,
          learnSenders: $('chk-cf-learn').checked,
          items: selected,
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Error cargando pagos.');
        if (res.writesStatus) state.cfStatus.writesStatus = res.writesStatus;
        if (res.quota) state.cfStatus.quota = res.quota;

        // Marcar los cargados con OK como DUPLICADO en la vista para no recargarlos
        const okSet = new Set((res.results || []).filter((r) => r.status === 'OK').map((r) => r.hash));
        state.concilItems.forEach((it) => {
          if (okSet.has(it.hash)) {
            it.checked = false;
            it.semaforo = 'DUPLICADO';
            it.motivo = 'Cargado exitosamente vía API CF';
          }
        });
        renderTabConciliacion();
        banner.textContent = res.message || 'Proceso finalizado.';
        banner.classList.remove('hidden');
      } catch (err) {
        banner.textContent = 'Error: ' + err.message;
        banner.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = '✅ Cargar Seleccionados en CF';
      }
    });
  }

  bindEvents();
  initAuthScreen();
})();
