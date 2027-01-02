/* GCO Intranet · Medidores de Agua Caliente (100% Browser-Side · Owner-Only) */
(() => {
  'use strict';

  // ==================== AUTH (REUSES GCO INTRANET SESSION) ====================
  const INTRANET_API_URL = 'https://script.google.com/macros/s/AKfycbw_hB2YcR0HZeOVRY_ss7egIQWqATVgZe3RtJXXvsY-ZvsYFVjUgInhJNN1I9EKYT0aTA/exec';
  const SESSION_KEY = 'gco_session_v1';
  const MEDIDORES_OWNER_EMAILS = ['gco.condominios@gmail.com'];

  const CFG_KEY = 'gco_medidores_cfg_v1';
  const COMMS_KEY = 'gco_medidores_comms_v1';
  const SESS_PREFIX = 'gco_medidores_sess_';
  const HIST_PREFIX = 'gco_medidores_hist_';
  const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

  function normKey(v) {
    return String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function isTokenExpired(token) {
    try {
      const parts = String(token || '').trim().split('.');
      if (parts.length !== 2 || !parts[0] || !parts[1]) return true;
      const b64 = parts[0].replace(/-/g, '+').replace(/_/g, '/');
      const pad = b64 + '==='.slice((b64.length + 3) % 4);
      const payload = JSON.parse(atob(pad));
      return !payload || !payload.exp || Date.now() >= Number(payload.exp);
    } catch (_) {
      return true;
    }
  }

  function isOwnerUser(user) {
    return Boolean(
      user &&
      normKey(user.rol) === 'admin' &&
      MEDIDORES_OWNER_EMAILS.indexOf(normKey(user.email)) !== -1
    );
  }

  function getSavedOwnerSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.token && !isTokenExpired(parsed.token) && isOwnerUser(parsed.user)) {
        return parsed;
      }
    } catch (_) {}
    return null;
  }

  function showAppShell() {
    document.getElementById('med-login-gate').classList.add('hidden');
    document.getElementById('med-app-shell').classList.remove('hidden');
    initApp();
  }

  function bindAuthGate() {
    const form = document.getElementById('med-login-form');
    const errEl = document.getElementById('med-login-error');
    const btn = document.getElementById('btn-med-login');

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      errEl.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Verificando...';
      try {
        const resp = await fetch(INTRANET_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'login',
            email: document.getElementById('med-login-email').value.trim(),
            password: document.getElementById('med-login-password').value
          })
        });
        const res = await resp.json();
        if (!res || !res.ok) throw new Error((res && res.error) || 'Credenciales incorrectas.');
        if (!isOwnerUser(res.user)) {
          throw new Error('Acceso denegado: el módulo Medidores está habilitado solo para el administrador titular.');
        }
        if (res.requirePasswordChange) {
          throw new Error('Primero actualiza tu contraseña provisoria en GCO Intranet.');
        }
        localStorage.setItem(SESSION_KEY, JSON.stringify({ token: res.token, user: res.user }));
        showAppShell();
      } catch (err) {
        errEl.textContent = err.message || 'Error al iniciar sesión.';
        errEl.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Ingresar';
      }
    });
  }

  // ==================== APP STATE & STORAGE ====================
  let appInitialized = false;
  let cachedModels = { at: 0, keyHash: '', models: [] };

  const state = {
    communities: [],
    config: { geminiApiKey: '', model: DEFAULT_MODEL, maxConsumptionAlert: 15 },
    activeCommunityId: 'DF',
    period: defaultPeriod(),
    rows: [],
    photoUrls: new Map(),
    photoFiles: new Map(),
    photoGallery: new Map(),
    unitHistory: new Map(),
    photoLinks: new Map(),
    billing: { gasInvoice: '', hotWaterPct: 70, prevM3Price: '' },
    unassigned: [],
    qrCache: new Map(),
    qrSelected: new Set(),
    filter: 'ALL',
    auditFilter: 'ANOMALIES',
    floorFilter: 'ALL',
    activeDupIdx: 0,
    cancelRequested: false,
    processing: false,
    inspectorKey: null,
    inspectorZoom: 1,
    inspectorRotate: 0,
    saveTimer: null
  };

  function defaultPeriod() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }

  function defaultCommunities() {
    // Plantillas vacías: cero IDs privados ni lecturas en el repositorio público
    return [
      { id: 'DF', name: 'Edificio Don Felipe', shortCode: 'DF', sheetId: '', sheetUrl: '', appsScriptUrl: '', units: [] },
      { id: 'VP', name: 'Edificio Vista Plaza', shortCode: 'VP', sheetId: '', sheetUrl: '', appsScriptUrl: '', units: [] }
    ];
  }

  function loadStoredConfig() {
    try {
      const raw = localStorage.getItem(CFG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state.config = {
          geminiApiKey: typeof parsed.geminiApiKey === 'string' ? parsed.geminiApiKey : '',
          model: parsed.model || DEFAULT_MODEL,
          maxConsumptionAlert: Number(parsed.maxConsumptionAlert) > 0 ? Number(parsed.maxConsumptionAlert) : 15
        };
      }
    } catch (_) {}
  }

  function saveStoredConfig() {
    localStorage.setItem(CFG_KEY, JSON.stringify(state.config));
  }

  function loadStoredCommunities() {
    try {
      const raw = localStorage.getItem(COMMS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.communities) && parsed.communities.length > 0) {
          state.communities = parsed.communities;
          return;
        }
      }
    } catch (_) {}
    state.communities = defaultCommunities();
  }

  function saveStoredCommunities() {
    localStorage.setItem(COMMS_KEY, JSON.stringify({ communities: state.communities }));
  }

  function maskKey(key) {
    if (!key) return '';
    if (key.length <= 10) return '••••••••';
    return key.slice(0, 6) + '••••••' + key.slice(-4);
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function slugify(str) {
    return String(str || 'comunidad')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function parseReading(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number') return Number.isFinite(val) ? Math.round(val * 1000) / 1000 : null;
    const cleaned = String(val).trim().replace(',', '.').replace(/[^\d.-]/g, '');
    if (cleaned === '' || cleaned === '-' || cleaned === '.') return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null;
  }

  function formatCL(val) {
    const n = parseReading(val);
    if (n === null) return '';
    return String(n).replace('.', ',');
  }

  function formatCLP(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return '$0';
    return '$' + Math.round(n).toLocaleString('es-CL');
  }

  function getActiveCommunity() {
    return state.communities.find((c) => c.id === state.activeCommunityId) || state.communities[0] || null;
  }

  function unitFloorGroup(unitName) {
    const u = String(unitName || '').trim();
    if (/^\d{3,4}$/.test(u)) {
      const floor = u.length === 4 ? u.slice(0, 2) : u.slice(0, 1);
      return `Piso ${Number(floor)}`;
    }
    return 'Especiales';
  }

  function extractPeriodFromFilename(fileName) {
    const name = String(fileName || '');
    let m = name.match(/(20\d{2})[-_](0?[1-9]|1[0-2])(?:\D|$)/);
    if (m) return `${m[1]}-${String(m[2]).padStart(2, '0')}`;
    m = name.match(/(?:^|\D)(0?[1-9]|1[0-2])[-_](20\d{2})(?:\D|$)/);
    if (m) return `${m[2]}-${String(m[1]).padStart(2, '0')}`;
    return null;
  }

  let toastTimer = null;
  function showToast(msg, type = 'info') {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast no-print' + (type === 'error' ? ' toast-error' : type === 'ok' ? ' toast-ok' : '');
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3800);
  }

  function revokeAllPhotoMemory() {
    const urls = new Set();
    state.photoUrls.forEach((u) => urls.add(u));
    state.photoGallery.forEach((arr) => arr.forEach((item) => { if (item && item.url) urls.add(item.url); }));
    state.unassigned.forEach((u) => { if (u.objectUrl) urls.add(u.objectUrl); });
    urls.forEach((u) => { try { URL.revokeObjectURL(u); } catch (_) {} });
    state.photoUrls.clear();
    state.photoFiles.clear();
    state.photoGallery.clear();
    state.unassigned = [];
  }

  function getBuildingStats() {
    const positives = [];
    let zeroCount = 0;
    const consumers = [];
    for (const r of state.rows) {
      if (r.currentReading === null || r.currentReading === '') continue;
      const prev = parseReading(r.previousReading) ?? 0;
      const curr = parseReading(r.currentReading);
      if (curr === null) continue;
      const cons = Math.round((curr - prev) * 1000) / 1000;
      if (cons === 0) zeroCount++;
      else if (cons > 0) {
        positives.push(cons);
        consumers.push({ unit: r.unit, cons });
      }
    }
    const avg = positives.length
      ? Math.round((positives.reduce((a, b) => a + b, 0) / positives.length) * 1000) / 1000
      : 0;
    consumers.sort((a, b) => b.cons - a.cons);
    return { avg, zeroCount, top5: consumers.slice(0, 5) };
  }

  function getBillingCalc(totalConsOverride) {
    const gasInvoice = Number(state.billing.gasInvoice) || 0;
    const hotWaterPct = Number(state.billing.hotWaterPct) > 0 ? Number(state.billing.hotWaterPct) : 70;
    const prevM3Price = Number(state.billing.prevM3Price) || 0;
    const totalCons = totalConsOverride !== undefined
      ? totalConsOverride
      : state.rows.reduce((sum, r) => {
          if (r.currentReading === null || r.currentReading === '') return sum;
          const c = Number(r.currentReading) - (Number(r.previousReading) || 0);
          return c > 0 ? sum + c : sum;
        }, 0);
    const totalRounded = Math.round(totalCons * 1000) / 1000;
    const hasBilling = gasInvoice > 0 && totalRounded > 0;
    const hotWaterBudget = hasBilling ? Math.round(gasInvoice * (hotWaterPct / 100)) : 0;
    const fixedBudget = hasBilling ? Math.round(gasInvoice - hotWaterBudget) : 0;
    const pricePerM3 = hasBilling ? Math.round((hotWaterBudget / totalRounded) * 100) / 100 : 0;
    const variationPct = hasBilling && prevM3Price > 0
      ? Math.round(((pricePerM3 - prevM3Price) / prevM3Price) * 1000) / 10
      : null;
    return { gasInvoice, hotWaterPct, prevM3Price, totalCons: totalRounded, hasBilling, hotWaterBudget, fixedBudget, pricePerM3, variationPct };
  }

  // ==================== INIT ====================
  function initApp() {
    if (appInitialized) return;
    appInitialized = true;
    document.getElementById('periodInput').value = state.period;
    loadStoredConfig();
    loadStoredCommunities();
    if (!state.communities.find((c) => c.id === state.activeCommunityId) && state.communities.length) {
      state.activeCommunityId = state.communities[0].id;
    }
    bindEvents();
    renderHeaderControls();
    switchCommunityAndPeriod(state.activeCommunityId, state.period);
  }

  function renderHeaderControls() {
    const sel = document.getElementById('communitySelect');
    sel.innerHTML = state.communities
      .map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === state.activeCommunityId ? 'selected' : ''}>${escapeHtml(c.name)} (${(c.units || []).length} u.)</option>`)
      .join('');

    const comm = getActiveCommunity();
    const openSheetBtn = document.getElementById('btnOpenSheet');
    const exportOpenSheet = document.getElementById('exportOpenSheetLink');
    const hasSheet = Boolean(comm && comm.sheetUrl);
    openSheetBtn.href = hasSheet ? comm.sheetUrl : '#';
    openSheetBtn.classList.toggle('hidden', !hasSheet);
    exportOpenSheet.href = hasSheet ? comm.sheetUrl : '#';
    exportOpenSheet.classList.toggle('hidden', !hasSheet);

    document.getElementById('apiStatusDot').className = 'status-dot ' + (state.config.geminiApiKey ? 'dot-green' : 'dot-amber');
    document.getElementById('qrHintCode').textContent = comm ? comm.shortCode : 'GCO';
    document.getElementById('exportCommName').textContent = comm ? comm.name : '—';

    const badge = document.getElementById('appsScriptBadge');
    if (comm && comm.appsScriptUrl) {
      badge.textContent = 'Puente Apps Script conectado';
      badge.className = 'badge badge-green';
    } else {
      badge.textContent = 'Falta URL Apps Script';
      badge.className = 'badge badge-amber';
    }
  }

  function switchCommunityAndPeriod(communityId, period) {
    state.activeCommunityId = communityId;
    state.period = period;
    state.floorFilter = 'ALL';
    revokeAllPhotoMemory();
    state.unitHistory.clear();
    state.photoLinks.clear();

    renderHeaderControls();
    const comm = getActiveCommunity();
    if (!comm) return;

    loadStoredHistory(comm.id);

    let saved = null;
    try {
      const raw = localStorage.getItem(`${SESS_PREFIX}${comm.id}_${period}`);
      if (raw) saved = JSON.parse(raw);
    } catch (_) {}

    if (saved && Array.isArray(saved.rows) && saved.rows.length > 0) {
      state.rows = saved.rows.map((r) => ({ ...r }));
      state.billing = {
        gasInvoice: saved.billing?.gasInvoice ?? '',
        hotWaterPct: saved.billing?.hotWaterPct ?? 70,
        prevM3Price: saved.billing?.prevM3Price ?? ''
      };
      state.rows.forEach((r) => {
        if (r.photoLink) state.photoLinks.set(normKey(r.unit), r.photoLink);
      });
      document.getElementById('kastorStatus').textContent =
        `Sesión cargada (${saved.sourceName || 'local'} · ${state.rows.length} unidades).`;
      document.getElementById('saveIndicator').textContent =
        'Guardado ' + new Date(saved.updatedAt || Date.now()).toLocaleTimeString('es-CL');
    } else {
      state.billing = { gasInvoice: '', hotWaterPct: 70, prevM3Price: '' };
      state.rows = (comm.units || []).map((u) => ({
        kastorId: u.kastorId || '',
        unit: u.unit,
        previousReading: Number(u.lastReading) || 0,
        currentReading: null,
        status: 'Pendiente',
        method: '',
        confidence: '',
        serial: u.serial || '',
        notes: '',
        rawComplete: null,
        photoName: '',
        photoLink: ''
      }));
      document.getElementById('kastorStatus').textContent = state.rows.length
        ? `Base cargada de ${comm.name} (${state.rows.length} unidades).`
        : 'Sin unidades aún: carga planilla Kastor, importa communities.json o trae desde Sheets.';
      document.getElementById('saveIndicator').textContent = 'Sin cambios';
    }

    const gInp = document.getElementById('gasInvoiceInput');
    const pInp = document.getElementById('hotWaterPctInput');
    const pmInp = document.getElementById('prevM3PriceInput');
    if (gInp) gInp.value = state.billing.gasInvoice;
    if (pInp) pInp.value = state.billing.hotWaterPct;
    if (pmInp) pmInp.value = state.billing.prevM3Price;

    recomputeAllStatuses();
    renderReadingsTable();
    renderUnassignedTray();
    renderExportSummary();
    renderAuditTab();
    initQrTab();
  }

  function scheduleSaveSession(sourceName) {
    clearTimeout(state.saveTimer);
    document.getElementById('saveIndicator').textContent = 'Guardando...';
    state.saveTimer = setTimeout(() => {
      try {
        const comm = getActiveCommunity();
        if (!comm) return;
        const payload = {
          communityId: comm.id,
          period: state.period,
          sourceName: sourceName || undefined,
          billing: state.billing,
          rows: state.rows,
          updatedAt: new Date().toISOString()
        };
        localStorage.setItem(`${SESS_PREFIX}${comm.id}_${state.period}`, JSON.stringify(payload));
        document.getElementById('saveIndicator').textContent =
          'Guardado ' + new Date(payload.updatedAt).toLocaleTimeString('es-CL');
      } catch (_) {
        document.getElementById('saveIndicator').textContent = 'Error al guardar';
      }
    }, 300);
  }

  // ==================== STATUS EVALUATION ====================
  function evaluateRowStatus(row) {
    if (row.currentReading === null || row.currentReading === undefined || row.currentReading === '') {
      return 'Pendiente';
    }
    const prev = Number(row.previousReading) || 0;
    const curr = Number(row.currentReading);
    if (!Number.isFinite(curr)) return 'Error';
    const cons = Math.round((curr - prev) * 1000) / 1000;

    if (cons < 0) return 'Error: Negativo';
    if (cons > state.config.maxConsumptionAlert) return `Alerta: >${state.config.maxConsumptionAlert}m³`;

    const hist = state.unitHistory.get(normKey(row.unit)) || [];
    if (hist.length >= 2) {
      const last2 = hist.slice(hist.length - 2);
      if (cons === 0 && last2.every((h) => Number(h.consumption) === 0)) {
        return 'Revisar: 3+ meses en 0';
      }
      const posHist = hist.map((h) => Number(h.consumption)).filter((v) => v > 0);
      if (posHist.length >= 2) {
        const uAvg = posHist.reduce((a, b) => a + b, 0) / posHist.length;
        if (uAvg >= 0.5 && cons > Math.max(4, uAvg * 2.5)) {
          return 'Alerta: >2,5× su prom.';
        }
      }
    }

    if (String(row.confidence).toLowerCase() === 'baja') return 'Revisar: Baja conf.';
    if (cons === 0) return 'Revisar: Consumo 0';
    if (String(row.confidence).toLowerCase() === 'media') return 'Revisar: Conf. media';
    return 'OK';
  }

  function recomputeAllStatuses() {
    for (const r of state.rows) r.status = evaluateRowStatus(r);
  }

  function isAlertStatus(status) {
    const s = String(status || '').toLowerCase();
    return s.startsWith('alerta') || s.startsWith('revisar') || s.startsWith('error');
  }

  function statusBadgeClass(status) {
    const s = String(status || '').toLowerCase();
    if (s === 'ok') return 'badge-green';
    if (s.startsWith('error')) return 'badge-red';
    if (s.startsWith('alerta') || s.startsWith('revisar')) return 'badge-amber';
    return 'badge-gray';
  }

  // ==================== TAB 1: ETIQUETAS QR (CLIENT-SIDE) ====================
  function generateQrSvgClient(code, unit) {
    if (typeof window.qrcode !== 'function') return '';
    const qr = window.qrcode(0, 'M');
    qr.addData(`${code}|${unit}`);
    qr.make();
    const modules = qr.getModuleCount();
    const margin = 1;
    const size = modules + margin * 2;
    let rects = '';
    for (let r = 0; r < modules; r++) {
      for (let c = 0; c < modules; c++) {
        if (qr.isDark(r, c)) {
          rects += `<rect x="${c + margin}" y="${r + margin}" width="1" height="1" fill="#000"/>`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/>${rects}</svg>`;
  }

  function initQrTab() {
    const comm = getActiveCommunity();
    if (!comm) return;
    const units = (comm.units || []).map((u) => u.unit);
    state.qrSelected = new Set(units);

    const groups = new Set();
    units.forEach((u) => groups.add(unitFloorGroup(u)));
    const sortedGroups = Array.from(groups).sort((a, b) => {
      if (a === 'Especiales') return -1;
      if (b === 'Especiales') return 1;
      return Number(a.replace(/\D/g, '')) - Number(b.replace(/\D/g, ''));
    });

    const floorSel = document.getElementById('qrFloorFilter');
    floorSel.innerHTML = `<option value="ALL">Todos los pisos (${units.length})</option>` +
      sortedGroups.map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join('');

    renderQrChips();
    renderQrPrintPreview();
  }

  function getFilteredQrUnits() {
    const comm = getActiveCommunity();
    if (!comm) return [];
    const floor = document.getElementById('qrFloorFilter').value;
    const q = normKey(document.getElementById('qrSearchInput').value);
    return (comm.units || [])
      .map((u) => u.unit)
      .filter((u) => {
        if (floor !== 'ALL' && unitFloorGroup(u) !== floor) return false;
        if (q && !normKey(u).includes(q)) return false;
        return true;
      });
  }

  function renderQrChips() {
    const filtered = getFilteredQrUnits();
    const container = document.getElementById('qrUnitChips');
    container.innerHTML = filtered
      .map((u) => `<button type="button" class="unit-chip ${state.qrSelected.has(u) ? 'selected' : ''}" data-qr-unit="${escapeHtml(u)}">${escapeHtml(u)}</button>`)
      .join('');
    document.getElementById('qrSelectedCount').textContent = state.qrSelected.size;
  }

  const CAMEO_LAYOUTS = {
    '5x8': { cols: 5, rows: 8, cardW: 35, cardH: 25, gapX: 2.2, gapY: 3, qrSize: 20, fontMm: 5.0, orientation: 'horizontal' },
    '7x8': { cols: 7, rows: 8, cardW: 24.5, cardH: 26, gapX: 2, gapY: 2.8, qrSize: 17.5, fontMm: 4.4, orientation: 'vertical' },
    '5x6': { cols: 5, rows: 6, cardW: 34, cardH: 35, gapX: 3, gapY: 3, qrSize: 24, fontMm: 5.2, orientation: 'vertical' },
    '4x5': { cols: 4, rows: 5, cardW: 43, cardH: 43, gapX: 3, gapY: 3, qrSize: 31, fontMm: 6.2, orientation: 'vertical' },
    '3x4': { cols: 3, rows: 4, cardW: 58, cardH: 54, gapX: 4, gapY: 4, qrSize: 41, fontMm: 7.4, orientation: 'vertical' }
  };

  function renderQrPrintPreview() {
    const comm = getActiveCommunity();
    const area = document.getElementById('qrPrintArea');
    const layout = document.getElementById('qrLayoutSelect').value;
    area.className = `qr-print-area layout-${layout}`;

    const pagesEl = document.getElementById('qrCameoPages');
    const spec = CAMEO_LAYOUTS[layout] || CAMEO_LAYOUTS['4x5'];
    const perSheet = spec.cols * spec.rows;

    if (!comm) {
      area.innerHTML = '<div class="empty-state">Selecciona una comunidad.</div>';
      if (pagesEl) pagesEl.textContent = '0';
      return;
    }

    const selectedUnits = (comm.units || []).map((u) => u.unit).filter((u) => state.qrSelected.has(u));
    document.getElementById('qrSelectedCount').textContent = selectedUnits.length;
    if (pagesEl) pagesEl.textContent = selectedUnits.length ? String(Math.ceil(selectedUnits.length / perSheet)) : '0';

    if (!selectedUnits.length) {
      area.innerHTML = '<div class="empty-state no-print">No hay unidades cargadas/seleccionadas. Carga una planilla de Kastor, importa tu <code>communities.json</code> en Configuración o trae desde Google Sheets.</div>';
      return;
    }

    area.innerHTML = selectedUnits
      .map((u) => {
        const key = `${comm.shortCode}|${u}`;
        if (!state.qrCache.has(key)) {
          state.qrCache.set(key, generateQrSvgClient(comm.shortCode, u));
        }
        return `
          <div class="sticker-card">
            <div class="sticker-qr">${state.qrCache.get(key)}</div>
            <div class="sticker-unit">${escapeHtml(u)}</div>
          </div>`;
      })
      .join('');
  }

  // ==================== SILHOUETTE CAMEO A4 300-DPI PNG + STORE ZIP ====================
  const CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC32_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function injectPngDpi300(pngBytes) {
    // 11811 pixels per meter = exact 300 DPI (300 / 0.0254 = 11811.0236)
    const ppm = 11811;
    const chunk = new Uint8Array(21);
    const dv = new DataView(chunk.buffer);
    dv.setUint32(0, 9, false); // payload length = 9
    // Chunk type "pHYs"
    chunk[4] = 0x70; chunk[5] = 0x48; chunk[6] = 0x59; chunk[7] = 0x73;
    dv.setUint32(8, ppm, false);  // X pixels/meter
    dv.setUint32(12, ppm, false); // Y pixels/meter
    chunk[16] = 1;                // unit: meter
    dv.setUint32(17, crc32(chunk.subarray(4, 17)), false);

    // Insert right after PNG signature (8 bytes) + IHDR chunk (25 bytes) = offset 33
    const out = new Uint8Array(pngBytes.length + chunk.length);
    out.set(pngBytes.subarray(0, 33), 0);
    out.set(chunk, 33);
    out.set(pngBytes.subarray(33), 33 + chunk.length);
    return out;
  }

  function buildStoreZip(files) {
    const enc = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = enc.encode(file.name);
      const data = file.data;
      const crc = crc32(data);

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const ldv = new DataView(localHeader.buffer);
      ldv.setUint32(0, 0x04034B50, true);
      ldv.setUint16(4, 20, true);   // version needed
      ldv.setUint16(6, 0x0800, true); // UTF-8
      ldv.setUint16(8, 0, true);    // STORE (no compression)
      ldv.setUint16(10, 0, true);   // mod time
      ldv.setUint16(12, 0, true);   // mod date
      ldv.setUint32(14, crc, true);
      ldv.setUint32(18, data.length, true);
      ldv.setUint32(22, data.length, true);
      ldv.setUint16(26, nameBytes.length, true);
      ldv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, data);

      const central = new Uint8Array(46 + nameBytes.length);
      const cdv = new DataView(central.buffer);
      cdv.setUint32(0, 0x02014B50, true);
      cdv.setUint16(4, 20, true);
      cdv.setUint16(6, 20, true);
      cdv.setUint16(8, 0x0800, true);
      cdv.setUint16(10, 0, true);
      cdv.setUint16(12, 0, true);
      cdv.setUint16(14, 0, true);
      cdv.setUint32(16, crc, true);
      cdv.setUint32(20, data.length, true);
      cdv.setUint32(24, data.length, true);
      cdv.setUint16(28, nameBytes.length, true);
      cdv.setUint16(30, 0, true);
      cdv.setUint16(32, 0, true);
      cdv.setUint16(34, 0, true);
      cdv.setUint16(36, 0, true);
      cdv.setUint32(38, 0, true);
      cdv.setUint32(42, offset, true);
      central.set(nameBytes, 46);

      centralParts.push(central);
      offset += localHeader.length + data.length;
    }

    let centralSize = 0;
    for (const part of centralParts) centralSize += part.length;

    const eocd = new Uint8Array(22);
    const edv = new DataView(eocd.buffer);
    edv.setUint32(0, 0x06054B50, true);
    edv.setUint16(4, 0, true);
    edv.setUint16(6, 0, true);
    edv.setUint16(8, files.length, true);
    edv.setUint16(10, files.length, true);
    edv.setUint32(12, centralSize, true);
    edv.setUint32(16, offset, true);
    edv.setUint16(20, 0, true);

    const totalLen = offset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const p of localParts) { out.set(p, pos); pos += p.length; }
    for (const p of centralParts) { out.set(p, pos); pos += p.length; }
    out.set(eocd, pos);
    return out;
  }

  function traceRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  async function renderCameoSheetPng(commCode, unitsSlice, layout) {
    if (typeof window.qrcode !== 'function') {
      throw new Error('La librería de códigos QR no está cargada.');
    }
    const spec = CAMEO_LAYOUTS[layout] || CAMEO_LAYOUTS['4x5'];
    const MM = 300 / 25.4; // exact px per mm at 300 DPI
    const PAGE_W = 2480;   // A4 210 mm
    const PAGE_H = 3508;   // A4 297 mm

    // Safe printable & cuttable zone clear of Cameo registration marks (length 20mm, inset 10mm)
    const safeX = 13;
    const safeW = 184;
    const safeY = 33;
    const safeH = 230;

    const gridW = spec.cols * spec.cardW + (spec.cols - 1) * spec.gapX;
    const gridH = spec.rows * spec.cardH + (spec.rows - 1) * spec.gapY;
    const startX = safeX + (safeW - gridW) / 2;
    const startY = safeY + (safeH - gridH) / 2;

    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, PAGE_W, PAGE_H); // 100% transparent background

    const borderPx = Math.max(4, Math.round(0.45 * MM)); // ~5 px continuous red line
    const radiusPx = Math.round((spec.orientation === 'horizontal' ? 2 : 2.5) * MM);

    for (let i = 0; i < unitsSlice.length; i++) {
      const unit = String(unitsSlice[i] ?? '').trim();
      const col = i % spec.cols;
      const row = Math.floor(i / spec.cols);

      const cardX = Math.round((startX + col * (spec.cardW + spec.gapX)) * MM);
      const cardY = Math.round((startY + row * (spec.cardH + spec.gapY)) * MM);
      const cardW = Math.round(spec.cardW * MM);
      const cardH = Math.round(spec.cardH * MM);

      // 1. Solid white sticker body
      traceRoundedRect(ctx, cardX, cardY, cardW, cardH, radiusPx);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      // 2. Crisp QR code (integer module pixels)
      const qr = window.qrcode(0, 'M');
      qr.addData(`${commCode}|${unit}`);
      qr.make();
      const modules = qr.getModuleCount();
      const maxQrPx = Math.round(spec.qrSize * MM);
      const modPx = Math.max(1, Math.floor(maxQrPx / modules));
      const qrDrawPx = modPx * modules;

      let qrX, qrY;
      if (spec.orientation === 'horizontal') {
        qrX = cardX + Math.round(2.2 * MM);
        qrY = cardY + Math.round((cardH - qrDrawPx) / 2);
      } else {
        qrX = cardX + Math.round((cardW - qrDrawPx) / 2);
        qrY = cardY + Math.round(1.9 * MM);
      }

      ctx.fillStyle = '#000000';
      for (let r = 0; r < modules; r++) {
        for (let c = 0; c < modules; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(qrX + c * modPx, qrY + r * modPx, modPx, modPx);
          }
        }
      }

      // 3. Bold black unit label (auto-fit width)
      let fontPx = Math.round(spec.fontMm * MM);
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${fontPx}px Arial, "Segoe UI", sans-serif`;

      if (spec.orientation === 'horizontal') {
        const textLeftX = qrX + qrDrawPx + Math.round(1.2 * MM);
        const textRightX = cardX + cardW - Math.round(1.5 * MM);
        const maxTextW = Math.max(20, textRightX - textLeftX);
        while (fontPx > 14 && ctx.measureText(unit).width > maxTextW) {
          fontPx -= 2;
          ctx.font = `800 ${fontPx}px Arial, "Segoe UI", sans-serif`;
        }
        ctx.fillText(unit, textLeftX + maxTextW / 2, cardY + cardH / 2);
      } else {
        const textTopY = qrY + qrDrawPx;
        const textBottomY = cardY + cardH - borderPx;
        const maxTextW = cardW - Math.round(3.6 * MM);
        while (fontPx > 14 && ctx.measureText(unit).width > maxTextW) {
          fontPx -= 2;
          ctx.font = `800 ${fontPx}px Arial, "Segoe UI", sans-serif`;
        }
        ctx.fillText(unit, cardX + cardW / 2, textTopY + (textBottomY - textTopY) / 2);
      }

      // 4. Continuous solid red cut border (#FF0000, NO dashes) drawn last so it's razor-sharp
      ctx.save();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#FF0000';
      ctx.lineWidth = borderPx;
      traceRoundedRect(ctx, cardX, cardY, cardW, cardH, radiusPx);
      ctx.stroke();
      ctx.restore();
    }

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => b ? resolve(b) : reject(new Error('No se pudo generar el PNG.')), 'image/png');
    });
    const rawBytes = new Uint8Array(await blob.arrayBuffer());
    return injectPngDpi300(rawBytes);
  }

  async function exportCameoPngSheets() {
    const comm = getActiveCommunity();
    if (!comm) return;
    const selectedUnits = (comm.units || []).map((u) => u.unit).filter((u) => state.qrSelected.has(u));
    if (!selectedUnits.length) {
      showToast('Selecciona al menos una unidad para exportar.', 'error');
      return;
    }

    const layout = document.getElementById('qrLayoutSelect').value;
    const spec = CAMEO_LAYOUTS[layout] || CAMEO_LAYOUTS['4x5'];
    const perSheet = spec.cols * spec.rows;
    const totalSheets = Math.ceil(selectedUnits.length / perSheet);
    const btn = document.getElementById('btnQrCameoPng');
    const origHtml = btn.innerHTML;
    btn.disabled = true;

    try {
      const files = [];
      for (let s = 0; s < totalSheets; s++) {
        btn.textContent = `Generando hoja ${s + 1}/${totalSheets}...`;
        const slice = selectedUnits.slice(s * perSheet, (s + 1) * perSheet);
        const pngBytes = await renderCameoSheetPng(comm.shortCode, slice, layout);
        const pageNum = String(s + 1).padStart(2, '0');
        files.push({
          name: `Cameo_A4_${comm.shortCode}_${layout}_Hoja${pageNum}_de_${String(totalSheets).padStart(2, '0')}.png`,
          data: pngBytes
        });
        await new Promise((r) => setTimeout(r, 10));
      }

      if (files.length === 1) {
        triggerBlobDownload(new Blob([files[0].data], { type: 'image/png' }), files[0].name);
        showToast(`Descargado: ${files[0].name} (300 DPI · listo para Cameo)`, 'ok');
      } else {
        btn.textContent = 'Empaquetando .zip...';
        const zipBytes = buildStoreZip(files);
        const zipName = `Cameo_A4_${comm.shortCode}_${layout}_${totalSheets}hojas.zip`;
        triggerBlobDownload(new Blob([zipBytes], { type: 'application/zip' }), zipName);
        showToast(`Descargado: ${zipName} (${selectedUnits.length} etiquetas en ${totalSheets} hojas A4 · 300 DPI)`, 'ok');
      }
    } catch (err) {
      showToast('Error generando PNG Cameo: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = origHtml;
      const pagesEl = document.getElementById('qrCameoPages');
      if (pagesEl) pagesEl.textContent = String(totalSheets);
    }
  }

  // ==================== KASTOR PARSE / EXPORT (SHEETJS CLIENT-SIDE) ====================
  async function handleKastorFile(file) {
    if (!file) return;
    const comm = getActiveCommunity();
    if (!comm) return;

    const statusEl = document.getElementById('kastorStatus');
    statusEl.textContent = `Leyendo ${file.name}...`;

    try {
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: 'array' });
      const sheetName = wb.SheetNames.find((n) => n.toLowerCase().includes('tecnologia')) || wb.SheetNames[0];
      const rawRows = window.XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });

      let headerIdx = -1;
      let colId = 0;
      let colUnit = 1;
      let colPrev = 2;
      let colCurr = 3;

      for (let i = 0; i < Math.min(25, rawRows.length); i++) {
        const cells = rawRows[i].map((c) => normKey(c));
        const unitCol = cells.findIndex((c) => c === 'nombre unidad' || c === 'unidad' || c.includes('nombre unidad'));
        const prevCol = cells.findIndex((c) => c.includes('lectura anterior') || c === 'anterior');
        if (unitCol !== -1) {
          headerIdx = i;
          colUnit = unitCol;
          if (prevCol !== -1) colPrev = prevCol;
          const currCol = cells.findIndex((c) => c.includes('lectura actual') || c === 'actual');
          if (currCol !== -1) colCurr = currCol;
          colId = unitCol > 0 ? unitCol - 1 : -1;
          break;
        }
      }

      const startRow = headerIdx >= 0 ? headerIdx + 1 : 1;
      const parsed = [];
      for (let r = startRow; r < rawRows.length; r++) {
        const row = rawRows[r];
        if (!row || !row.length) continue;
        const unit = String(row[colUnit] ?? '').trim();
        if (!unit || normKey(unit).startsWith('total')) continue;
        const kastorId = colId >= 0 ? String(row[colId] ?? '').trim() : '';
        const prev = parseReading(row[colPrev]);
        const curr = parseReading(row[colCurr]);
        parsed.push({
          kastorId,
          unit,
          previousReading: prev !== null ? prev : 0,
          currentReading: curr !== null && curr > 0 ? curr : null
        });
      }

      if (!parsed.length) {
        statusEl.textContent = 'No se detectaron unidades válidas en la planilla.';
        showToast('No se detectaron unidades válidas.', 'error');
        return;
      }

      const detectedPeriod = extractPeriodFromFilename(file.name);
      if (detectedPeriod) {
        state.period = detectedPeriod;
        document.getElementById('periodInput').value = state.period;
      }

      const prevMap = new Map(state.rows.map((r) => [normKey(r.unit), r]));
      state.rows = parsed.map((item) => {
        const ex = prevMap.get(normKey(item.unit));
        return {
          kastorId: item.kastorId,
          unit: item.unit,
          previousReading: item.previousReading,
          currentReading: ex && ex.currentReading !== null ? ex.currentReading : item.currentReading,
          status: 'Pendiente',
          method: ex ? ex.method : '',
          confidence: ex ? ex.confidence : '',
          serial: ex ? ex.serial : '',
          notes: ex ? ex.notes : '',
          rawComplete: ex ? ex.rawComplete : null,
          photoName: ex ? ex.photoName : '',
          photoLink: ex ? ex.photoLink : ''
        };
      });

      if (document.getElementById('chkUpdateMaster').checked) {
        const serials = new Map((comm.units || []).map((u) => [normKey(u.unit), u.serial || '']));
        comm.units = parsed.map((it) => ({
          kastorId: it.kastorId,
          unit: it.unit,
          lastReading: it.previousReading,
          serial: serials.get(normKey(it.unit)) || ''
        }));
        saveStoredCommunities();
        renderHeaderControls();
        initQrTab();
      }

      recomputeAllStatuses();
      renderReadingsTable();
      renderExportSummary();
      scheduleSaveSession(file.name);

      statusEl.textContent = `Cargado: ${file.name} (${parsed.length} unidades · hoja "${sheetName}"${detectedPeriod ? ' · período ' + detectedPeriod : ''}).`;
      showToast(`Planilla Kastor cargada: ${parsed.length} unidades`, 'ok');
    } catch (err) {
      statusEl.textContent = 'Error al leer planilla: ' + err.message;
      showToast(err.message, 'error');
    }
  }

  function exportKastor(format) {
    const comm = getActiveCommunity();
    if (!state.rows.length) {
      showToast('No hay filas para exportar.', 'error');
      return;
    }
    const fillPending = document.getElementById('chkFillPendingPrev')?.checked;
    const aoa = [['', 'Nombre Unidad', 'Lectura Anterior', 'Lectura Actual']];
    for (const r of state.rows) {
      const rawId = String(r.kastorId ?? '').trim();
      const idVal = /^\d+$/.test(rawId) ? Number(rawId) : rawId;
      const prev = parseReading(r.previousReading) ?? 0;
      const currRaw = r.currentReading === null || r.currentReading === ''
        ? (fillPending ? prev : 0)
        : (parseReading(r.currentReading) ?? 0);
      aoa.push([idVal, String(r.unit ?? '').trim(), prev, currRaw]);
    }

    const slug = slugify(comm ? comm.name : 'Comunidad');
    if (format === 'csv') {
      const fmtCsv = (v) => {
        if (typeof v === 'number' && Number.isFinite(v)) {
          return String(Math.round(v * 1000) / 1000).replace('.', ',');
        }
        const s = String(v ?? '');
        return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const csv = '\uFEFF' + aoa.map((row) => row.map(fmtCsv).join(';')).join('\r\n');
      triggerBlobDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `Kastor_${slug}_${state.period}.csv`);
      showToast(`Descargado: Kastor_${slug}_${state.period}.csv`, 'ok');
      return;
    }

    const wb = window.XLSX.utils.book_new();
    const ws = window.XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 10 }, { wch: 18 }, { wch: 18 }, { wch: 18 }];
    for (let rIdx = 1; rIdx < aoa.length; rIdx++) {
      for (const colLetter of ['C', 'D']) {
        const cell = ws[colLetter + (rIdx + 1)];
        if (cell && cell.t === 'n') cell.z = '0.###';
      }
    }
    window.XLSX.utils.book_append_sheet(wb, ws, 'Tecnologia Simple');
    window.XLSX.writeFile(wb, `Kastor_${slug}_${state.period}.xlsx`);
    showToast(`Descargado: Kastor_${slug}_${state.period}.xlsx`, 'ok');
  }

  function exportReport() {
    const comm = getActiveCommunity();
    if (!state.rows.length) {
      showToast('No hay datos para el reporte.', 'error');
      return;
    }

    let readCount = 0;
    let pendingCount = 0;
    let alertCount = 0;
    let totalCons = 0;
    const positives = [];
    const parsedRows = [];

    for (const r of state.rows) {
      const prev = parseReading(r.previousReading) ?? 0;
      const curr = parseReading(r.currentReading);
      const cons = curr !== null ? Math.round((curr - prev) * 1000) / 1000 : '';
      const status = String(r.status || (curr === null ? 'Pendiente' : 'OK'));
      if (curr !== null) {
        readCount++;
        if (typeof cons === 'number' && cons >= 0) {
          totalCons += cons;
          if (cons > 0) positives.push(cons);
        }
      } else pendingCount++;
      if (isAlertStatus(status)) alertCount++;
      parsedRows.push({ r, prev, curr, cons, status });
    }

    const totalRounded = Math.round(totalCons * 1000) / 1000;
    const avg = positives.length ? Math.round((positives.reduce((a, b) => a + b, 0) / positives.length) * 1000) / 1000 : 0;
    const calc = getBillingCalc(totalRounded);

    const detailHeader = [
      'ID Kastor', 'Unidad', 'Lectura Anterior', 'Lectura Actual',
      'Consumo (m3)', 'Estado', 'Método ID', 'Confianza',
      'Serie Medidor', 'Observación', 'Link Foto'
    ];
    if (calc.hasBilling) detailHeader.push('Valor Estimado ($)');

    const detailAoa = [detailHeader];
    let totalAmount = 0;
    for (const it of parsedRows) {
      const line = [
        String(it.r.kastorId ?? ''), String(it.r.unit ?? ''), it.prev,
        it.curr !== null ? it.curr : '', it.cons, it.status,
        String(it.r.method ?? ''), String(it.r.confidence ?? ''),
        String(it.r.serial ?? ''), String(it.r.notes ?? ''), String(it.r.photoLink ?? '')
      ];
      if (calc.hasBilling) {
        const estVal = typeof it.cons === 'number' && it.cons > 0 ? Math.round(it.cons * calc.pricePerM3) : 0;
        totalAmount += estVal;
        line.push(estVal);
      }
      detailAoa.push(line);
    }
    const totLine = ['', 'TOTAL', '', '', totalRounded, '', '', '', '', '', ''];
    if (calc.hasBilling) totLine.push(totalAmount);
    detailAoa.push(totLine);

    const summaryAoa = [
      ['REPORTE CONSUMO AGUA CALIENTE — GCO ADMINISTRACIÓN'],
      ['Comunidad', comm ? comm.name : ''],
      ['Período', state.period],
      ['Fecha Generación', new Date().toLocaleString('es-CL')],
      [''],
      ['Indicador', 'Valor'],
      ['Total Unidades', state.rows.length],
      ['Unidades Leídas', readCount],
      ['Unidades Pendientes', pendingCount],
      ['Unidades con Alerta / Revisar', alertCount],
      ['Consumo Total (m3)', totalRounded],
      ['Consumo Promedio (unidades > 0 m3)', avg]
    ];
    if (calc.hasBilling) {
      summaryAoa.push(
        ['Factura Gas del Mes ($)', Math.round(calc.gasInvoice)],
        ['% Agua Caliente', calc.hotWaterPct + '%'],
        ['Total Agua Caliente ($)', calc.hotWaterBudget],
        ['Cargo Fijo Gasto Común ($)', calc.fixedBudget],
        ['Valor Estimado por m3 ($)', calc.pricePerM3]
      );
    }

    const wb = window.XLSX.utils.book_new();
    const wsS = window.XLSX.utils.aoa_to_sheet(summaryAoa);
    wsS['!cols'] = [{ wch: 36 }, { wch: 24 }];
    const wsD = window.XLSX.utils.aoa_to_sheet(detailAoa);
    wsD['!cols'] = [
      { wch: 10 }, { wch: 14 }, { wch: 16 }, { wch: 16 },
      { wch: 14 }, { wch: 18 }, { wch: 14 }, { wch: 11 },
      { wch: 16 }, { wch: 36 }, { wch: 30 }
    ];
    if (calc.hasBilling) wsD['!cols'].push({ wch: 18 });
    window.XLSX.utils.book_append_sheet(wb, wsS, 'Resumen_Consumo');
    window.XLSX.utils.book_append_sheet(wb, wsD, 'Detalle_Lecturas');

    const slug = slugify(comm ? comm.name : 'Comunidad');
    window.XLSX.writeFile(wb, `Reporte_AguaCaliente_${slug}_${state.period}.xlsx`);
    showToast(`Descargado: Reporte_AguaCaliente_${slug}_${state.period}.xlsx`, 'ok');
  }

  function triggerBlobDownload(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  // ==================== GEMINI VISION (DIRECT BROWSER FETCH) ====================
  function parseRetryDelayMs(errText, attempt) {
    const txt = String(errText || '');
    let m = txt.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
    if (!m) m = txt.match(/retry\s+in\s+(\d+(?:\.\d+)?)s/i);
    if (m) return Math.min(65000, Math.max(4000, Math.ceil(parseFloat(m[1]) * 1000) + 1000));
    const schedule = [6000, 12000, 22000, 35000, 50000];
    return schedule[Math.min(attempt, schedule.length - 1)];
  }

  function normalizeMeterReading(parsed) {
    if (!parsed || typeof parsed !== 'object') {
      return {
        lectura_entera: null, lectura_decimal: null, lectura_formateada: null, lectura_completa: null,
        digitos_negros: null, digitos_rojos: '', unidad_etiqueta: null, serie_medidor: null,
        confianza: 'baja', observacion: 'La IA no devolvió un formato estructurado legible.'
      };
    }
    const negrosRaw = parsed.digitos_negros != null ? String(parsed.digitos_negros).replace(/\D/g, '') : '';
    const rojosRaw = parsed.digitos_rojos != null ? String(parsed.digitos_rojos).replace(/\D/g, '').slice(0, 3) : '';
    let dec = null;
    if (negrosRaw !== '') {
      const n = Number(rojosRaw !== '' ? `${negrosRaw}.${rojosRaw}` : negrosRaw);
      if (Number.isFinite(n)) dec = Math.round(n * 1000) / 1000;
    } else if (parsed.lectura_completa != null && String(parsed.lectura_completa).trim() !== '') {
      const n = Number(String(parsed.lectura_completa).trim().replace(',', '.').replace(/[^\d.]/g, ''));
      if (Number.isFinite(n)) dec = Math.round(n * 1000) / 1000;
    } else if (parsed.lectura_entera != null && String(parsed.lectura_entera).trim() !== '') {
      const n = Number(String(parsed.lectura_entera).replace(',', '.').replace(/[^\d.]/g, ''));
      if (Number.isFinite(n)) dec = Math.round(n * 1000) / 1000;
    }
    const fmt = dec !== null ? String(dec).replace('.', ',') : null;
    return {
      lectura_entera: dec !== null ? Math.floor(dec) : null,
      lectura_decimal: dec,
      lectura_formateada: fmt,
      lectura_completa: fmt || (parsed.lectura_completa ? String(parsed.lectura_completa).replace('.', ',') : null),
      digitos_negros: negrosRaw || null,
      digitos_rojos: rojosRaw,
      unidad_etiqueta: parsed.unidad_etiqueta ? String(parsed.unidad_etiqueta).trim() : null,
      serie_medidor: parsed.serie_medidor ? String(parsed.serie_medidor).trim() : null,
      confianza: ['alta', 'media', 'baja'].includes(String(parsed.confianza).toLowerCase()) ? String(parsed.confianza).toLowerCase() : 'media',
      observacion: parsed.observacion ? String(parsed.observacion).trim() : ''
    };
  }

  async function listAvailableGeminiModels(apiKey) {
    if (!apiKey) return [];
    const sig = apiKey.slice(-6);
    if (cachedModels.models.length && cachedModels.keyHash === sig && (Date.now() - cachedModels.at) < 10 * 60 * 1000) {
      return cachedModels.models;
    }
    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const json = await resp.json();
    const list = (json.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((n) => n.includes('gemini') && !n.includes('embedding') && !n.includes('tts') && !n.includes('image') && !n.includes('audio'));
    list.sort((a, b) => {
      const sc = (n) => {
        let s = n.includes('flash-lite') ? 30 : n.includes('flash') ? 20 : n.includes('pro') ? 10 : 0;
        const v = n.match(/gemini-(\d+(?:\.\d+)?)/);
        if (v) s += parseFloat(v[1]) * 100;
        if (n.includes('preview') || n.includes('exp')) s -= 15;
        return s;
      };
      return sc(b) - sc(a);
    });
    cachedModels = { at: Date.now(), keyHash: sig, models: list };
    return list;
  }

  async function sleepCancelable(ms) {
    let rem = ms;
    while (rem > 0 && !state.cancelRequested) {
      await new Promise((r) => setTimeout(r, Math.min(250, rem)));
      rem -= 250;
    }
  }

  async function callGeminiDirect(bodyPayload) {
    const apiKey = state.config.geminiApiKey;
    if (!apiKey) return { ok: false, error: 'Falta API Key de Gemini en Configuración.' };
    const candidates = [];
    const add = (m) => { if (m && !candidates.includes(m)) candidates.push(m); };
    add(state.config.model);
    add(DEFAULT_MODEL);

    let lastErr = '';
    let discovered = false;
    for (let mIdx = 0; mIdx < candidates.length; mIdx++) {
      const model = candidates[mIdx];
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      let got404 = false;
      for (let attempt = 0; attempt < 5; attempt++) {
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload)
        });
        if (resp.status === 404) { lastErr = await resp.text(); got404 = true; break; }
        if (resp.status === 429 || resp.status === 503) {
          const errBody = await resp.text();
          lastErr = errBody || `HTTP ${resp.status}`;
          if (attempt < 4 && !state.cancelRequested) {
            await sleepCancelable(parseRetryDelayMs(errBody, attempt));
            continue;
          }
          return { ok: false, error: `Límite temporal de Gemini (${resp.status}): ${String(lastErr).slice(0, 180)}` };
        }
        if (!resp.ok) {
          const errText = await resp.text();
          return { ok: false, error: `Error Gemini (${resp.status}): ${errText.slice(0, 220)}` };
        }
        if (model !== state.config.model) {
          state.config.model = model;
          saveStoredConfig();
        }
        const json = await resp.json();
        return { ok: true, modelUsed: model, rawText: json?.candidates?.[0]?.content?.parts?.[0]?.text || '' };
      }
      if (got404 && !discovered && mIdx === candidates.length - 1) {
        discovered = true;
        try {
          const live = await listAvailableGeminiModels(apiKey);
          const f1 = live.find((n) => n.includes('flash')) || live[0];
          if (f1) add(f1);
          const f2 = live.find((n) => n.includes('flash') && n !== f1);
          if (f2) add(f2);
        } catch (_) {}
      }
    }
    return { ok: false, error: `No se encontró modelo Gemini disponible: ${String(lastErr).slice(0, 180)}` };
  }

  async function analyzeMeterSingle(base64, mimeType, commName, qrUnit) {
    const prompt = [
      `Eres un lector experto de medidores mecánicos de agua caliente en edificios de Chile.`,
      `Comunidad: ${commName || 'Edificio'}.`,
      qrUnit ? `El código QR ya identificó la unidad: "${qrUnit}".` : `Si ves etiqueta o número escrito con plumón en la tapa (incluso invertido al abrirla), extráelo.`,
      `1. "digitos_negros": string SOLO dígitos NEGROS/BLANCOS del odómetro (ej. 5 dígitos "00339" -> "339"). Si la perilla blanca limpiaparabrisas tapa algún dígito, anótalo en "observacion" y baja "confianza". null si no es legible.`,
      `2. "digitos_rojos": string SOLO dígitos ROJOS decimales a la derecha (si el medidor usa relojes rojos de aguja ×0.1 / ×0.01, léelos SOLO si se distinguen con total claridad; si no, deja "").`,
      `3. "lectura_completa": string en formato chileno con COMA "," (ej: "342,56").`,
      `4. "unidad_etiqueta": número/nombre de unidad visible en etiqueta o plumón en tapa (incluso invertido), o null.`,
      `5. "serie_medidor": N° serie grabado si es legible, o null.`,
      `6. "confianza": "alta", "media" o "baja".`,
      `7. "observacion": nota breve en español o "".`,
      `Responde EXCLUSIVAMENTE un objeto JSON válido.`
    ].join('\n');

    const out = await callGeminiDirect({
      contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: base64 } }] }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json' }
    });
    if (!out.ok) return { ok: false, error: out.error };
    let parsed = null;
    try { parsed = JSON.parse(out.rawText); } catch (_) {
      const m = out.rawText.match(/\{[\s\S]*\}/);
      if (m) parsed = JSON.parse(m[0]);
    }
    return { ok: true, result: normalizeMeterReading(parsed) };
  }

  async function analyzeMeterBatch(commName, items) {
    const intro = [
      `Eres un lector experto de medidores mecánicos de agua caliente en edificios de Chile.`,
      `Comunidad: ${commName || 'Edificio'}.`,
      `Recibirás EXACTAMENTE ${items.length} foto(s) numeradas con "=== FOTO <idx> ===".`,
      `Para CADA foto, lee el contador separando dígitos negros (enteros) y rojos (decimales) con coma ",":`,
      `1. "idx": número entero exacto de la foto.`,
      `2. "digitos_negros": string SOLO dígitos NEGROS/BLANCOS del odómetro (ej. 5 dígitos "00339" -> "339"). Si la perilla blanca limpiaparabrisas tapa algún dígito, anótalo en "observacion" y baja "confianza". null si no es legible.`,
      `3. "digitos_rojos": string SOLO dígitos ROJOS decimales a la derecha (si el medidor usa relojes rojos de aguja ×0.1 / ×0.01, léelos SOLO si se distinguen con total claridad; si no, deja "").`,
      `4. "lectura_completa": string en formato chileno con COMA "," (ej: "342,56").`,
      `5. "unidad_etiqueta": número/nombre de unidad en etiqueta impresa o plumón en la tapa (incluso invertido al abrirla), o null.`,
      `6. "serie_medidor": N° serie grabado si es legible, o null.`,
      `7. "confianza": "alta", "media" o "baja".`,
      `8. "observacion": nota breve en español o "".`,
      `Responde EXCLUSIVAMENTE un arreglo JSON válido con exactamente ${items.length} objetos.`
    ].join('\n');

    const parts = [{ text: intro }];
    for (const it of items) {
      parts.push({ text: `=== FOTO ${it.idx} ===${it.qrDetectedUnit ? ` (Unidad QR: "${it.qrDetectedUnit}")` : ''}` });
      parts.push({ inline_data: { mime_type: it.mimeType, data: it.imageBase64 } });
    }

    const out = await callGeminiDirect({
      contents: [{ parts }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json' }
    });
    if (!out.ok) return { ok: false, error: out.error };

    let arr = null;
    try {
      const p = JSON.parse(out.rawText);
      arr = Array.isArray(p) ? p : (Array.isArray(p?.results) ? p.results : [p]);
    } catch (_) {
      const m = out.rawText.match(/\[[\s\S]*\]/);
      if (m) arr = JSON.parse(m[0]);
    }
    const byIdx = new Map();
    if (Array.isArray(arr)) {
      arr.forEach((e, pos) => byIdx.set(e && e.idx != null ? Number(e.idx) : pos, e));
    }
    return {
      ok: true,
      results: items.map((it, pos) => ({
        idx: it.idx,
        result: normalizeMeterReading(byIdx.has(it.idx) ? byIdx.get(it.idx) : (arr && arr[pos] ? arr[pos] : null))
      }))
    };
  }

  // ==================== PHOTO PROCESSING & QR SCAN ====================
  function loadImageElement(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({ img, url });
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`Error abriendo ${file.name}`)); };
      img.src = url;
    });
  }

  function drawRegion(img, sx, sy, sw, sh, maxDim) {
    const scale = Math.min(1, maxDim / Math.max(sw, sh));
    const dw = Math.max(1, Math.round(sw * scale));
    const dh = Math.max(1, Math.round(sh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
    return { canvas, ctx, width: dw, height: dh };
  }

  async function detectQrInImage(img) {
    const W = img.naturalWidth || img.width;
    const H = img.naturalHeight || img.height;
    if ('BarcodeDetector' in window) {
      try {
        const det = new window.BarcodeDetector({ formats: ['qr_code'] });
        const found = await det.detect(drawRegion(img, 0, 0, W, H, 1800).canvas);
        if (found && found.length > 0 && found[0].rawValue) return found[0].rawValue;
      } catch (_) {}
    }
    if (typeof window.jsQR !== 'function') return null;
    const regions = [
      { sx: 0, sy: 0, sw: W, sh: H, maxDim: 1600 },
      { sx: 0, sy: 0, sw: W, sh: H, maxDim: 900 },
      { sx: 0, sy: H * 0.35, sw: W, sh: H * 0.65, maxDim: 1200 },
      { sx: 0, sy: 0, sw: W, sh: H * 0.65, maxDim: 1200 },
      { sx: 0, sy: 0, sw: W * 0.6, sh: H * 0.6, maxDim: 1000 },
      { sx: W * 0.4, sy: 0, sw: W * 0.6, sh: H * 0.6, maxDim: 1000 },
      { sx: 0, sy: H * 0.4, sw: W * 0.6, sh: H * 0.6, maxDim: 1000 },
      { sx: W * 0.4, sy: H * 0.4, sw: W * 0.6, sh: H * 0.6, maxDim: 1000 }
    ];
    for (const reg of regions) {
      const { ctx, width, height } = drawRegion(img, reg.sx, reg.sy, reg.sw, reg.sh, reg.maxDim);
      const id = ctx.getImageData(0, 0, width, height);
      const code = window.jsQR(id.data, width, height, { inversionAttempts: 'attemptBoth' });
      if (code && code.data) return code.data;
    }
    return null;
  }

  function parseQrPayload(raw) {
    if (!raw) return null;
    const parts = String(raw).trim().split('|').map((p) => p.trim());
    if (parts.length >= 3 && parts[0].toUpperCase() === 'GCO') {
      return { code: parts[1].toUpperCase(), unit: parts.slice(2).join('|').trim() };
    }
    if (parts.length === 2) return { code: parts[0].toUpperCase(), unit: parts[1].trim() };
    return null;
  }

  function compressForGemini(img, maxDim = 1200, quality = 0.82) {
    const { canvas } = drawRegion(img, 0, 0, img.naturalWidth || img.width, img.naturalHeight || img.height, maxDim);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    return { base64: dataUrl.slice(dataUrl.indexOf(',') + 1), mimeType: 'image/jpeg' };
  }

  function findRowByUnit(unitCandidate) {
    const key = normKey(unitCandidate);
    if (!key) return null;
    let found = state.rows.find((r) => normKey(r.unit) === key);
    if (found) return found;
    const cleaned = key.replace(/^(dpto\.?|depto\.?|departamento|unidad)\s*/i, '').trim();
    return state.rows.find((r) => normKey(r.unit) === cleaned) || null;
  }

  function confRank(conf) {
    const c = String(conf || '').toLowerCase();
    return c === 'alta' ? 3 : c === 'media' ? 2 : c === 'baja' ? 1 : 0;
  }

  function appendToGallery(uk, entry) {
    if (!state.photoGallery.has(uk)) state.photoGallery.set(uk, []);
    state.photoGallery.get(uk).push(entry);
  }

  function applyPhotoResult({ file, url, qrRaw, qrUnit, qrWarning, aiResult, qrOnly, forcedUnit, methodOverride, extraLidEntry }) {
    let matchedRow = forcedUnit ? findRowByUnit(forcedUnit) : null;
    let method = methodOverride || '';
    if (!matchedRow && qrUnit) { matchedRow = findRowByUnit(qrUnit); method = method || 'QR'; }
    if (!matchedRow && aiResult && aiResult.unidad_etiqueta) {
      matchedRow = findRowByUnit(aiResult.unidad_etiqueta);
      method = matchedRow ? (method || 'IA Etiqueta') : '';
    }

    if (matchedRow) {
      const uk = normKey(matchedRow.unit);
      const existingGallery = state.photoGallery.get(uk) || [];
      const isDuplicate = existingGallery.length > 0 && !extraLidEntry;
      const newAiVal = aiResult ? parseReading(aiResult.lectura_decimal ?? aiResult.lectura_entera) : null;

      appendToGallery(uk, { url, fileName: file.name, label: `Foto ${existingGallery.length + 1}`, aiResult });
      if (extraLidEntry) {
        appendToGallery(uk, { url: extraLidEntry.url, fileName: extraLidEntry.fileName, label: 'Tapa', aiResult: extraLidEntry.aiResult });
      }

      const hasExisting = matchedRow.currentReading !== null && matchedRow.currentReading !== '';
      if (isDuplicate && hasExisting && (newAiVal !== null ? confRank(aiResult?.confianza) : 0) < confRank(matchedRow.confidence)) {
        matchedRow.notes = `${matchedRow.notes ? matchedRow.notes + ' · ' : ''}(+${state.photoGallery.get(uk).length - 1} foto dup.)`;
        return true;
      }

      state.photoUrls.set(uk, url);
      state.photoFiles.set(uk, file);
      matchedRow.photoName = file.name;
      matchedRow.method = method + (qrOnly ? ' (solo QR)' : '');
      if (aiResult) {
        if (newAiVal !== null) matchedRow.currentReading = newAiVal;
        matchedRow.rawComplete = aiResult.lectura_formateada || aiResult.lectura_completa;
        matchedRow.confidence = aiResult.confianza;
        if (aiResult.serie_medidor) matchedRow.serial = aiResult.serie_medidor;
        matchedRow.notes = aiResult.observacion || '';
      } else if (qrOnly) {
        matchedRow.confidence = 'alta';
        matchedRow.notes = 'QR detectado correctamente (modo sin IA)';
      }
      if (isDuplicate) {
        matchedRow.notes = `${matchedRow.notes ? matchedRow.notes + ' · ' : ''}(${state.photoGallery.get(uk).length} fotos)`;
      }
      matchedRow.status = evaluateRowStatus(matchedRow);
      return true;
    }

    state.unassigned.push({
      id: `UA-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      fileName: file.name,
      objectUrl: url,
      qrRaw,
      qrWarning,
      aiResult
    });
    return false;
  }

  async function processPhotoBatch(fileList) {
    let files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name));
    if (!files.length) { showToast('No se encontraron imágenes válidas.', 'error'); return; }

    const qrOnly = document.getElementById('chkQrOnly').checked;
    const freeTierMode = document.getElementById('chkFreeTierMode').checked;
    const lidPairMode = document.getElementById('chkLidPairMode').checked;
    if (lidPairMode) files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

    if (!qrOnly && !state.config.geminiApiKey) {
      showToast('Configura tu API Key de Gemini (o activa "Solo probar QR").', 'error');
      openConfigModal();
      return;
    }

    const comm = getActiveCommunity();
    state.processing = true;
    state.cancelRequested = false;
    let pendingLid = null;
    let wakeLock = null;
    try { if ('wakeLock' in navigator && navigator.wakeLock?.request) wakeLock = await navigator.wakeLock.request('screen'); } catch (_) {}

    const progWrap = document.getElementById('photosProgressWrap');
    const progText = document.getElementById('photosProgressText');
    const progFill = document.getElementById('photosProgressFill');
    progWrap.classList.remove('hidden');
    progFill.style.width = '0%';

    let done = 0; let matchedCount = 0; let unassignedCount = 0;
    const total = files.length;

    function routePhoto(p, aiResult, isQrOnly) {
      const hasRead = aiResult && (aiResult.lectura_decimal != null || aiResult.lectura_entera != null);
      if (lidPairMode && !isQrOnly) {
        if (!p.qrUnit && aiResult?.unidad_etiqueta && !hasRead && findRowByUnit(aiResult.unidad_etiqueta)) {
          pendingLid = { unit: aiResult.unidad_etiqueta, url: p.url, fileName: p.file.name, aiResult };
          return 'lid';
        }
        if (pendingLid && !p.qrUnit && !(aiResult?.unidad_etiqueta && findRowByUnit(aiResult.unidad_etiqueta)) && hasRead) {
          const ref = pendingLid; pendingLid = null;
          return applyPhotoResult({
            file: p.file, url: p.url, qrRaw: p.qrRaw, qrUnit: p.qrUnit, qrWarning: p.qrWarning,
            aiResult, qrOnly: false, forcedUnit: ref.unit, methodOverride: 'Tapa→Medidor', extraLidEntry: ref
          }) ? 'matched' : 'unassigned';
        }
      }
      return applyPhotoResult({ file: p.file, url: p.url, qrRaw: p.qrRaw, qrUnit: p.qrUnit, qrWarning: p.qrWarning, aiResult, qrOnly: isQrOnly })
        ? 'matched' : 'unassigned';
    }

    try {
      if (freeTierMode && !qrOnly) {
        const BATCH_SIZE = 4;
        const PAUSE_MS = 5000;
        const totalBatches = Math.ceil(total / BATCH_SIZE);

        for (let b = 0; b < totalBatches && !state.cancelRequested; b++) {
          const slice = files.slice(b * BATCH_SIZE, (b + 1) * BATCH_SIZE);
          const etaMin = Math.max(1, Math.ceil(((totalBatches - b) * 7.5) / 60));
          progText.textContent = `Lote ${b + 1}/${totalBatches} · preparando ${slice.length} fotos... · ~${etaMin} min`;

          const prepared = [];
          for (let i = 0; i < slice.length; i++) {
            const file = slice[i];
            try {
              const { img, url } = await loadImageElement(file);
              const qrRaw = await detectQrInImage(img);
              const parsedQr = parseQrPayload(qrRaw);
              let qrUnit = null; let qrWarning = '';
              if (parsedQr) {
                if (comm && parsedQr.code !== comm.shortCode.toUpperCase()) qrWarning = `QR de otra comunidad (${parsedQr.code}|${parsedQr.unit})`;
                else qrUnit = parsedQr.unit;
              }
              prepared.push({ idx: i, file, url, qrRaw, qrUnit, qrWarning, compressed: compressForGemini(img, 1200, 0.82) });
            } catch (_) { done++; }
          }

          if (prepared.length && !state.cancelRequested) {
            progText.textContent = `Lote ${b + 1}/${totalBatches} · analizando con Gemini Vision... · ~${etaMin} min`;
            const res = await analyzeMeterBatch(comm ? comm.name : '', prepared.map((p) => ({
              idx: p.idx, imageBase64: p.compressed.base64, mimeType: p.compressed.mimeType, qrDetectedUnit: p.qrUnit
            })));
            const byIdx = new Map();
            if (res.ok) res.results.forEach((e) => byIdx.set(Number(e.idx), e.result));

            for (const p of prepared) {
              const aiResult = byIdx.has(p.idx) ? byIdx.get(p.idx) : {
                lectura_entera: null, lectura_decimal: null, lectura_formateada: null, lectura_completa: null,
                unidad_etiqueta: null, serie_medidor: null, confianza: 'baja', observacion: res.error || 'Sin respuesta en lote.'
              };
              const kind = routePhoto(p, aiResult, false);
              if (kind === 'matched') matchedCount++; else if (kind === 'unassigned') unassignedCount++;
              done++;
            }
            progFill.style.width = `${Math.round((done / total) * 100)}%`;
            renderReadingsTable();
            renderUnassignedTray();
            renderExportSummary();
            scheduleSaveSession();
          }

          if (b < totalBatches - 1 && !state.cancelRequested) {
            const etaAfter = Math.max(1, Math.ceil(((totalBatches - b - 1) * 7.5) / 60));
            for (let sec = 5; sec > 0 && !state.cancelRequested; sec--) {
              progText.textContent = `Lote ${b + 1}/${totalBatches} listo (${done}/${total}) · Pausa anti-429 (${sec}s)... · ~${etaAfter} min`;
              await sleepCancelable(1000);
            }
          }
        }
      } else {
        let nextIdx = 0;
        const concurrency = qrOnly ? 3 : 4;
        async function worker() {
          while (nextIdx < total && !state.cancelRequested) {
            const file = files[nextIdx++];
            progText.textContent = `Procesando ${done + 1} / ${total}: ${file.name}`;
            try {
              const { img, url } = await loadImageElement(file);
              const qrRaw = await detectQrInImage(img);
              const parsedQr = parseQrPayload(qrRaw);
              let qrUnit = null; let qrWarning = '';
              if (parsedQr) {
                if (comm && parsedQr.code !== comm.shortCode.toUpperCase()) qrWarning = `QR de otra comunidad (${parsedQr.code}|${parsedQr.unit})`;
                else qrUnit = parsedQr.unit;
              }
              let aiResult = null;
              if (!qrOnly) {
                const c = compressForGemini(img, 1400, 0.85);
                const res = await analyzeMeterSingle(c.base64, c.mimeType, comm ? comm.name : '', qrUnit);
                aiResult = res.ok ? res.result : {
                  lectura_entera: null, lectura_decimal: null, lectura_formateada: null, lectura_completa: null,
                  unidad_etiqueta: null, serie_medidor: null, confianza: 'baja', observacion: res.error
                };
              }
              const kind = routePhoto({ file, url, qrRaw, qrUnit, qrWarning }, aiResult, qrOnly);
              if (kind === 'matched') matchedCount++; else if (kind === 'unassigned') unassignedCount++;
            } catch (_) {} finally {
              done++;
              progFill.style.width = `${Math.round((done / total) * 100)}%`;
              renderReadingsTable();
              renderUnassignedTray();
            }
          }
        }
        await Promise.all(Array.from({ length: Math.min(concurrency, total) }, worker));
      }
    } finally {
      if (wakeLock) { try { await wakeLock.release(); } catch (_) {} }
      state.processing = false;
      scheduleSaveSession();
      renderExportSummary();
    }

    if (state.cancelRequested) showToast(`Procesamiento cancelado en ${done}/${total}.`, 'info');
    else {
      progText.textContent = `¡Completado! ${done}/${total} (${matchedCount} asignadas · ${unassignedCount} sin asignar)`;
      showToast(`Listo: ${matchedCount} asignadas, ${unassignedCount} sin asignar.`, unassignedCount > 0 ? 'info' : 'ok');
    }
  }

  async function retryWeakReadings() {
    if (state.processing || !state.config.geminiApiKey) return;
    const targets = state.rows.filter((r) => {
      const uk = normKey(r.unit);
      return state.photoFiles.has(uk) && (r.currentReading === null || r.currentReading === '' || r.confidence === 'baja' || String(r.status).startsWith('Error'));
    });
    if (!targets.length) return;

    const comm = getActiveCommunity();
    state.processing = true;
    state.cancelRequested = false;
    const progWrap = document.getElementById('photosProgressWrap');
    const progText = document.getElementById('photosProgressText');
    const progFill = document.getElementById('photosProgressFill');
    progWrap.classList.remove('hidden');

    let fixed = 0;
    try {
      for (let i = 0; i < targets.length && !state.cancelRequested; i++) {
        const row = targets[i];
        progText.textContent = `Reintentando HD ${i + 1}/${targets.length}: Unidad ${row.unit}...`;
        try {
          const { img, url } = await loadImageElement(state.photoFiles.get(normKey(row.unit)));
          const c = compressForGemini(img, 1600, 0.9);
          URL.revokeObjectURL(url);
          const res = await analyzeMeterSingle(c.base64, c.mimeType, comm ? comm.name : '', row.unit);
          if (res.ok && res.result) {
            const ai = res.result;
            const aiVal = parseReading(ai.lectura_decimal ?? ai.lectura_entera);
            if (aiVal !== null) row.currentReading = aiVal;
            row.rawComplete = ai.lectura_formateada || ai.lectura_completa;
            row.confidence = ai.confianza;
            if (ai.serie_medidor) row.serial = ai.serie_medidor;
            row.notes = (ai.observacion ? ai.observacion + ' · ' : '') + '(reintento HD)';
            row.status = evaluateRowStatus(row);
            if (!isAlertStatus(row.status)) fixed++;
          }
        } catch (_) {}
        progFill.style.width = `${Math.round(((i + 1) / targets.length) * 100)}%`;
        renderReadingsTable();
        renderExportSummary();
        scheduleSaveSession();
        if (i < targets.length - 1 && !state.cancelRequested) await sleepCancelable(5000);
      }
    } finally {
      state.processing = false;
    }
    progText.textContent = `Reintento listo: ${fixed}/${targets.length} unidades mejoradas.`;
    showToast(`Reintento completado (${fixed}/${targets.length} OK).`, 'ok');
  }

  // ==================== GOOGLE SHEETS (DIRECT BROWSER · TEXT/PLAIN CORS) ====================
  async function loadSheetsHistoryAndUnits() {
    const comm = getActiveCommunity();
    if (!comm) return;
    if (!comm.appsScriptUrl) {
      showToast('Configura la URL Apps Script (/exec) de esta comunidad en Configuración.', 'error');
      openConfigModal();
      return;
    }
    showToast('Consultando Google Sheets...', 'info');
    try {
      const resp = await fetch(comm.appsScriptUrl, { method: 'GET', redirect: 'follow' });
      const json = await resp.json();
      if (!json.ok) { showToast(json.error || 'Error leyendo Sheets.', 'error'); return; }

      // Import units into master if empty
      if (Array.isArray(json.units) && json.units.length > 0 && (!comm.units || comm.units.length === 0)) {
        comm.units = json.units.map((u) => ({
          kastorId: u.kastorId || '',
          unit: u.unit,
          lastReading: Number(u.lastReading) || 0,
          serial: u.serial || ''
        }));
        saveStoredCommunities();
        state.rows = comm.units.map((u) => ({
          kastorId: u.kastorId, unit: u.unit, previousReading: u.lastReading,
          currentReading: null, status: 'Pendiente', method: '', confidence: '',
          serial: u.serial, notes: '', rawComplete: null, photoName: '', photoLink: ''
        }));
        renderHeaderControls();
        initQrTab();
      }

      state.unitHistory.clear();
      let count = 0;
      for (const [u, entries] of Object.entries(json.history || {})) {
        if (Array.isArray(entries) && entries.length) {
          state.unitHistory.set(normKey(u), entries.slice().sort((a, b) => String(a.period).localeCompare(String(b.period))));
          count++;
        }
      }
      saveStoredHistory(comm.id);
      recomputeAllStatuses();
      renderReadingsTable();
      renderExportSummary();
      renderAuditTab();
      showToast(`Sheets OK: ${(json.units || []).length} unidades · histórico de ${count} unidades.`, 'ok');
    } catch (err) {
      showToast('Error consultando Sheets: ' + err.message, 'error');
    }
  }

  async function syncToGoogleSheets() {
    const comm = getActiveCommunity();
    if (!comm) return;
    const out = document.getElementById('syncSheetsResult');
    const upProg = document.getElementById('driveUploadProgress');
    out.classList.remove('hidden');

    if (!comm.appsScriptUrl) {
      out.textContent = 'Primero configura la URL del Apps Script (/exec) en Configuración.';
      openConfigModal();
      return;
    }

    if (document.getElementById('chkUploadPhotosDrive')?.checked) {
      const toUpload = state.rows.filter((r) => state.photoFiles.has(normKey(r.unit)));
      if (toUpload.length) {
        upProg.classList.remove('hidden');
        for (let i = 0; i < toUpload.length; i++) {
          const row = toUpload[i];
          const uk = normKey(row.unit);
          upProg.textContent = `Subiendo foto a Drive ${i + 1}/${toUpload.length} (${row.unit})...`;
          try {
            const { img, url } = await loadImageElement(state.photoFiles.get(uk));
            const c = compressForGemini(img, 1000, 0.8);
            URL.revokeObjectURL(url);
            const rUp = await fetch(comm.appsScriptUrl, {
              method: 'POST',
              redirect: 'follow',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                action: 'uploadPhoto', period: state.period, unit: String(row.unit),
                imageBase64: c.base64, mimeType: c.mimeType
              })
            });
            const jUp = await rUp.json();
            if (jUp.ok && jUp.fileUrl) {
              row.photoLink = jUp.fileUrl;
              state.photoLinks.set(uk, jUp.fileUrl);
            }
          } catch (_) {}
        }
        upProg.textContent = `Respaldo de ${toUpload.length} fotos completado. Sincronizando planilla...`;
      }
    }

    out.textContent = 'Sincronizando con Google Sheets...';
    const rowsPayload = state.rows.map((r) => {
      const prev = parseReading(r.previousReading) ?? 0;
      const curr = r.currentReading !== null && r.currentReading !== '' ? parseReading(r.currentReading) : '';
      const cons = curr !== '' && curr !== null ? Math.round((curr - prev) * 1000) / 1000 : '';
      return {
        kastorId: r.kastorId, unit: r.unit, previousReading: prev, currentReading: curr,
        consumption: cons, status: r.status, method: r.method, confidence: r.confidence,
        serial: r.serial, notes: r.notes, photoLink: r.photoLink || state.photoLinks.get(normKey(r.unit)) || ''
      };
    });

    try {
      const resp = await fetch(comm.appsScriptUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ period: state.period, communityCode: comm.shortCode, communityName: comm.name, rows: rowsPayload })
      });
      const json = await resp.json();
      if (!json.ok) { out.textContent = 'Error: ' + (json.error || 'Desconocido'); showToast(out.textContent, 'error'); return; }
      if (upProg) upProg.classList.add('hidden');
      scheduleSaveSession();
      out.textContent = `¡Sincronizado! Período ${json.period} · ${json.updatedRows} filas · Total: ${json.totalM3} m³.`;
      showToast('Google Sheet actualizado correctamente.', 'ok');
    } catch (err) {
      out.textContent = 'Error: ' + err.message;
      showToast(err.message, 'error');
    }
  }

  // ==================== FLOOR PROGRESS, WHATSAPP & TABLE ====================
  function renderFloorProgress() {
    const container = document.getElementById('floorProgressChips');
    if (!container) return;
    if (!state.rows.length) {
      container.innerHTML = '<span class="hint-text" style="margin:0">Sin unidades cargadas.</span>';
      return;
    }
    const map = new Map();
    for (const r of state.rows) {
      const g = unitFloorGroup(r.unit);
      if (!map.has(g)) map.set(g, { total: 0, read: 0 });
      const info = map.get(g); info.total++;
      if (r.currentReading !== null && r.currentReading !== '') info.read++;
    }
    const sorted = Array.from(map.entries()).sort((a, b) => {
      if (a[0] === 'Especiales') return -1;
      if (b[0] === 'Especiales') return 1;
      return Number(a[0].replace(/\D/g, '')) - Number(b[0].replace(/\D/g, ''));
    });
    const allBtn = `<button type="button" class="floor-chip ${state.floorFilter === 'ALL' ? 'active' : ''}" data-floor-filter="ALL">Todos (${state.rows.length})</button>`;
    container.innerHTML = allBtn + sorted.map(([name, info]) => {
      const complete = info.read === info.total;
      const cls = ['floor-chip', complete ? 'complete' : '', state.floorFilter === name ? 'active' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="${cls}" data-floor-filter="${escapeHtml(name)}">${escapeHtml(name.replace('Piso ', 'P'))}: ${info.read}/${info.total}${complete ? ' ✓' : ''}</button>`;
    }).join('');
  }

  async function copyMissingForWhatsApp() {
    const comm = getActiveCommunity();
    const byFloor = new Map(); let totalMissing = 0;
    for (const r of state.rows) {
      if (r.currentReading !== null && r.currentReading !== '') continue;
      const g = unitFloorGroup(r.unit);
      if (!byFloor.has(g)) byFloor.set(g, []);
      byFloor.get(g).push(r.unit);
      totalMissing++;
    }
    if (!totalMissing) { showToast('¡No faltan unidades! Todas tienen lectura.', 'ok'); return; }
    const sorted = Array.from(byFloor.entries()).sort((a, b) => {
      if (a[0] === 'Especiales') return -1;
      if (b[0] === 'Especiales') return 1;
      return Number(a[0].replace(/\D/g, '')) - Number(b[0].replace(/\D/g, ''));
    });
    const lines = [`Hola, faltan *${totalMissing}* fotos de medidores de agua caliente en *${comm ? comm.name : 'la comunidad'}* (${state.period}):`, ''];
    for (const [floor, units] of sorted) lines.push(`• *${floor}:* ${units.join(', ')}`);
    lines.push('', 'Por favor enviar en HD o como documento encuadrando el medidor y la etiqueta. ¡Gracias!');
    await navigator.clipboard.writeText(lines.join('\n'));
    showToast(`Lista de ${totalMissing} unidades faltantes copiada para WhatsApp.`, 'ok');
  }

  function getVisibleRows() {
    const q = normKey(document.getElementById('tableSearchInput').value);
    return state.rows.filter((r) => {
      if (state.floorFilter !== 'ALL' && unitFloorGroup(r.unit) !== state.floorFilter) return false;
      if (state.filter === 'ALERTS' && !isAlertStatus(r.status)) return false;
      if (state.filter === 'PENDING' && r.status !== 'Pendiente') return false;
      if (state.filter === 'OK' && r.status !== 'OK') return false;
      if (q && !normKey(r.unit).includes(q) && !normKey(r.kastorId).includes(q)) return false;
      return true;
    });
  }

  function renderReadingsTable() {
    const tbody = document.getElementById('readingsTableBody');
    let readCount = 0; let pendingCount = 0; let alertCount = 0; let okCount = 0; let retryWeak = 0; let totalCons = 0;
    for (const r of state.rows) {
      const uk = normKey(r.unit);
      if (r.currentReading !== null && r.currentReading !== '') {
        readCount++;
        const c = Number(r.currentReading) - (Number(r.previousReading) || 0);
        if (Number.isFinite(c) && c > 0) totalCons += c;
      } else pendingCount++;
      if (isAlertStatus(r.status)) alertCount++; else if (r.status === 'OK') okCount++;
      if (state.photoFiles.has(uk) && (r.currentReading === null || r.currentReading === '' || r.confidence === 'baja' || String(r.status).startsWith('Error'))) retryWeak++;
    }

    document.getElementById('retryWeakCount').textContent = retryWeak;
    document.getElementById('btnRetryWeak').classList.toggle('hidden', retryWeak === 0);
    document.getElementById('kpiTotal').textContent = state.rows.length;
    document.getElementById('kpiRead').textContent = readCount;
    document.getElementById('kpiPending').textContent = pendingCount;
    document.getElementById('kpiAlerts').textContent = alertCount;
    document.getElementById('kpiConsumption').textContent = formatCL(totalCons) || '0';
    document.getElementById('cntAll').textContent = state.rows.length;
    document.getElementById('cntAlerts').textContent = alertCount;
    document.getElementById('cntPending').textContent = pendingCount;
    document.getElementById('cntOk').textContent = okCount;

    const tabBadge = document.getElementById('tabAlertBadge');
    const attn = alertCount + state.unassigned.length;
    tabBadge.textContent = attn;
    tabBadge.classList.toggle('hidden', attn === 0);

    renderFloorProgress();
    const visible = getVisibleRows();
    if (!visible.length) {
      tbody.innerHTML = '<tr><td colspan="10" class="empty-state">No hay unidades para el filtro actual.</td></tr>';
      return;
    }

    tbody.innerHTML = visible.map((r) => {
      const uk = normKey(r.unit);
      const photoUrl = state.photoUrls.get(uk);
      const gallery = state.photoGallery.get(uk) || [];
      const prev = parseReading(r.previousReading) ?? 0;
      const curr = r.currentReading !== null && r.currentReading !== '' ? parseReading(r.currentReading) : null;
      const cons = curr !== null ? Math.round((curr - prev) * 1000) / 1000 : null;
      const rowCls = String(r.status).startsWith('Error') ? 'row-error' : (isAlertStatus(r.status) ? 'row-alert' : '');
      const confCls = r.confidence === 'alta' ? 'badge-green' : r.confidence === 'baja' ? 'badge-red' : r.confidence === 'media' ? 'badge-amber' : 'badge-gray';
      return `
        <tr class="${rowCls}" data-unit="${escapeHtml(r.unit)}">
          <td>${photoUrl ? `<div class="thumb-wrap"><img class="thumb-img" src="${photoUrl}" alt="${escapeHtml(r.unit)}" />${gallery.length > 1 ? `<span class="dup-badge">×${gallery.length}</span>` : ''}</div>` : '<div class="thumb-placeholder">—</div>'}</td>
          <td>${escapeHtml(r.kastorId || '—')}</td>
          <td><strong>${escapeHtml(r.unit)}</strong></td>
          <td class="num">${formatCL(prev)}</td>
          <td class="num"><input type="text" inputmode="decimal" class="inline-reading" data-inline-unit="${escapeHtml(r.unit)}" value="${curr !== null ? escapeHtml(formatCL(curr)) : ''}" placeholder="—" /></td>
          <td class="num"><strong>${cons !== null ? formatCL(cons) : '—'}</strong></td>
          <td><span class="badge ${statusBadgeClass(r.status)}">${escapeHtml(r.status)}</span></td>
          <td>${r.method ? `<span class="badge badge-blue">${escapeHtml(r.method)}</span>` : '—'}</td>
          <td>${r.confidence ? `<span class="badge ${confCls}">${escapeHtml(r.confidence)}</span>` : '—'}</td>
          <td>${r.serial ? `<code>${escapeHtml(r.serial)}</code> ` : ''}<span class="hint-text" style="margin:0">${escapeHtml(r.notes || '')}</span></td>
        </tr>`;
    }).join('');
  }

  function renderUnassignedTray() {
    const tray = document.getElementById('unassignedTray');
    const grid = document.getElementById('unassignedGrid');
    document.getElementById('unassignedCount').textContent = state.unassigned.length;
    if (!state.unassigned.length) { tray.classList.add('hidden'); grid.innerHTML = ''; return; }
    tray.classList.remove('hidden');
    const opts = '<option value="">Asignar a unidad...</option>' + state.rows.map((r) => `<option value="${escapeHtml(r.unit)}">${escapeHtml(r.unit)}${r.currentReading === null ? ' (pend.)' : ''}</option>`).join('');
    grid.innerHTML = state.unassigned.map((ua) => {
      const aiVal = ua.aiResult ? (ua.aiResult.lectura_decimal ?? ua.aiResult.lectura_entera) : null;
      const lecturaTxt = aiVal != null ? `${formatCL(aiVal)} m³` : 'Sin lectura';
      const noteTxt = ua.qrWarning || (ua.aiResult?.unidad_etiqueta ? `Etiqueta IA: ${ua.aiResult.unidad_etiqueta}` : (ua.qrRaw ? `QR: ${ua.qrRaw}` : 'Sin QR'));
      return `
        <div class="unassigned-card">
          <img src="${ua.objectUrl}" alt="${escapeHtml(ua.fileName)}" data-ua-preview="${escapeHtml(ua.id)}" title="Clic para ampliar" />
          <div class="ua-meta"><strong>${escapeHtml(ua.fileName)}</strong><br/>${escapeHtml(lecturaTxt)} · ${escapeHtml(noteTxt)}</div>
          <div class="inline-flex">
            <select data-ua-select="${escapeHtml(ua.id)}" style="flex:1;min-width:0">${opts}</select>
            <button class="btn btn-danger-ghost btn-sm" data-ua-remove="${escapeHtml(ua.id)}">✕</button>
          </div>
        </div>`;
    }).join('');
  }

  // ==================== TAB 4: AUDITORÍA HISTÓRICA Y DETECCIÓN DE ERRORES ====================
  const SPANISH_MONTHS = {
    enero: '01', febrero: '02', marzo: '03', abril: '04', mayo: '05', junio: '06',
    julio: '07', agosto: '08', septiembre: '09', setiembre: '09', octubre: '10',
    noviembre: '11', diciembre: '12'
  };

  function loadStoredHistory(commId) {
    state.unitHistory.clear();
    try {
      const raw = localStorage.getItem(HIST_PREFIX + commId);
      if (!raw) return;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return;
      for (const [uk, entries] of Object.entries(obj)) {
        if (Array.isArray(entries) && entries.length) {
          state.unitHistory.set(uk, entries.slice().sort((a, b) => String(a.period).localeCompare(String(b.period))));
        }
      }
    } catch (_) {}
  }

  function saveStoredHistory(commId) {
    try {
      const obj = {};
      state.unitHistory.forEach((entries, uk) => {
        if (Array.isArray(entries) && entries.length) obj[uk] = entries;
      });
      localStorage.setItem(HIST_PREFIX + commId, JSON.stringify(obj));
    } catch (_) {}
  }

  function detectPeriodFromSheetRows(rawRows, fileName) {
    const fromName = extractPeriodFromFilename(fileName);
    if (fromName) return fromName;
    for (let i = 0; i < Math.min(12, rawRows.length); i++) {
      const line = (rawRows[i] || []).map((c) => String(c || '')).join(' ').toLowerCase();
      for (const [mName, mm] of Object.entries(SPANISH_MONTHS)) {
        const re = new RegExp(mName + '\\s+(20\\d{2})');
        const m = line.match(re);
        if (m) return `${m[1]}-${mm}`;
      }
    }
    return null;
  }

  function parseHistoricalKastorSheet(rawRows, fileName) {
    const period = detectPeriodFromSheetRows(rawRows, fileName);
    let headerIdx = -1;
    let colUnit = -1;
    let colPrev = -1;
    let colCurr = -1;
    let colCons = -1;

    for (let i = 0; i < Math.min(40, rawRows.length); i++) {
      const cells = (rawRows[i] || []).map((c) => normKey(c));
      const uCol = cells.findIndex((c) => c === 'unidad' || c === 'nombre unidad');
      const m3Col = cells.findIndex((c) => c.includes('m3 consumidos') || c === 'consumo' || c.includes('consumo m3'));
      const pCol = cells.findIndex((c) => c.includes('lectura anterior'));
      const cCol = cells.findIndex((c) => c.includes('lectura actual'));
      if (uCol !== -1 && (m3Col !== -1 || (pCol !== -1 && cCol !== -1))) {
        headerIdx = i;
        colUnit = uCol;
        colCons = m3Col;
        colPrev = pCol;
        colCurr = cCol;
        break;
      }
    }
    if (headerIdx === -1) return { ok: false, error: 'No se encontró cabecera de medidores (Unidad / M3 consumidos).' };

    const entries = [];
    for (let r = headerIdx + 1; r < rawRows.length; r++) {
      const row = rawRows[r];
      if (!row || !row.length) continue;
      const unit = String(row[colUnit] ?? '').trim();
      const uLow = normKey(unit);
      if (!unit || uLow.startsWith('total')) continue;

      const prev = colPrev !== -1 ? parseReading(row[colPrev]) : null;
      const curr = colCurr !== -1 ? parseReading(row[colCurr]) : null;
      let cons = colCons !== -1 ? parseReading(row[colCons]) : null;
      if (cons === null && prev !== null && curr !== null) {
        cons = Math.round((curr - prev) * 1000) / 1000;
      }
      if (cons === null) continue;
      entries.push({ unit, consumption: cons, actualReading: curr });
    }
    return { ok: true, period: period || fileName.replace(/\.[^.]+$/, ''), entries };
  }

  async function handleHistoricalKastorFiles(fileList) {
    const comm = getActiveCommunity();
    if (!comm) return;
    const files = Array.from(fileList || []).filter((f) => /\.(xls|xlsx|csv)$/i.test(f.name));
    if (!files.length) { showToast('Selecciona archivos .xls, .xlsx o .csv.', 'error'); return; }

    let importedPeriods = 0;
    let importedRows = 0;
    for (const file of files) {
      try {
        const buf = await file.arrayBuffer();
        const wb = window.XLSX.read(buf, { type: 'array' });
        const sheetName = wb.SheetNames.find((n) => n.toLowerCase().includes('detalle') || n.toLowerCase().includes('medidor')) || wb.SheetNames[0];
        const rawRows = window.XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
        const parsed = parseHistoricalKastorSheet(rawRows, file.name);
        if (!parsed.ok || !parsed.entries.length) continue;

        for (const it of parsed.entries) {
          const uk = normKey(it.unit);
          const list = (state.unitHistory.get(uk) || []).filter((h) => h.period !== parsed.period);
          list.push({ period: parsed.period, consumption: it.consumption, actualReading: it.actualReading });
          list.sort((a, b) => String(a.period).localeCompare(String(b.period)));
          state.unitHistory.set(uk, list);
          importedRows++;
        }
        importedPeriods++;
      } catch (err) {
        console.error('Error importing historical file', file.name, err);
      }
    }

    if (importedPeriods > 0) {
      saveStoredHistory(comm.id);
      recomputeAllStatuses();
      renderReadingsTable();
      renderExportSummary();
      renderAuditTab();
      showToast(`Histórico importado: ${importedPeriods} planilla(s), ${importedRows} registros.`, 'ok');
    } else {
      showToast('No se reconocieron datos de medidores en los archivos seleccionados.', 'error');
    }
  }

  function getAllHistoricalPeriods() {
    const set = new Set();
    state.unitHistory.forEach((entries) => {
      entries.forEach((h) => {
        if (h.period && h.period !== state.period) set.add(h.period);
      });
    });
    return Array.from(set).sort();
  }

  function diagnoseUnitAudit(row, histEntries, currentPeriod) {
    const prior = (histEntries || [])
      .filter((h) => h.period && h.period !== currentPeriod && Number.isFinite(Number(h.consumption)))
      .sort((a, b) => String(a.period).localeCompare(String(b.period)));

    const last3 = prior.slice(-3);
    const prevMonthCons = prior.length ? Number(prior[prior.length - 1].consumption) : null;
    const avgAll = prior.length ? Math.round((prior.reduce((s, h) => s + Number(h.consumption), 0) / prior.length) * 100) / 100 : null;
    const posVals = prior.map((h) => Number(h.consumption)).filter((v) => v > 0);
    const avgPos = posVals.length ? posVals.reduce((s, v) => s + v, 0) / posVals.length : 0;

    const hasCurr = row.currentReading !== null && row.currentReading !== '' && row.currentReading !== undefined;
    const currCons = hasCurr
      ? Math.round(((parseReading(row.currentReading) ?? 0) - (parseReading(row.previousReading) ?? 0)) * 1000) / 1000
      : null;

    const deltaPct = (currCons !== null && avgAll !== null && avgAll > 0)
      ? Math.round(((currCons - avgAll) / avgAll) * 100)
      : null;

    let code = 'NORMAL';
    let category = 'NORMAL';
    let label = 'Normal';

    if (currCons === null) {
      code = 'PENDING';
      category = 'PENDING';
      label = 'Sin lectura este mes';
    } else if (currCons < 0) {
      code = 'ERROR_NEG';
      category = 'ERRORS';
      label = 'Error: Consumo negativo';
    } else if (currCons >= 25 || (avgPos >= 0.5 && currCons >= 8 && currCons >= avgPos * 4)) {
      code = 'ERROR_EXTREME';
      category = 'ERRORS';
      label = 'Posible error de lectura (salto extremo)';
    } else if (currCons === 0 && (
      (prior.length >= 2 && Number(prior[prior.length - 1].consumption) === 0 && Number(prior[prior.length - 2].consumption) === 0) ||
      (prior.length >= 2 && Number(prior[prior.length - 1].consumption) === 0 && posVals.length >= 1)
    )) {
      code = 'STUCK';
      category = 'DROPS';
      label = 'Posible medidor trabado';
    } else if (avgPos >= 0.5 && currCons >= avgPos * 1.8 && (currCons - avgPos) >= 3) {
      code = 'SPIKE';
      category = 'SPIKES';
      label = 'Alza significativa vs histórico';
    } else if (avgPos >= 3 && currCons <= avgPos * 0.3) {
      code = 'DROP';
      category = 'DROPS';
      label = 'Baja brusca vs promedio';
    } else if (!prior.length) {
      code = 'NO_HIST';
      category = 'NO_HIST';
      label = 'Sin histórico previo';
    }

    return { unit: row.unit, kastorId: row.kastorId, prior, last3, prevMonthCons, avgAll, currCons, deltaPct, code, category, label };
  }

  function renderAuditTab() {
    const pLabel = document.getElementById('auditPeriodLabel');
    if (pLabel) pLabel.textContent = state.period;
    const periods = getAllHistoricalPeriods();

    // Render loaded historical period pills
    const pillsEl = document.getElementById('histLoadedPeriods');
    if (pillsEl) {
      pillsEl.innerHTML = periods.length
        ? `<span class="hint-text" style="margin:0">Meses cargados (${periods.length}):</span>` +
          periods.map((p) => `<span class="hist-pill">${escapeHtml(p)} <button type="button" class="hist-pill-del" data-del-period="${escapeHtml(p)}" title="Quitar este mes">&times;</button></span>`).join('')
        : '<span class="hint-text" style="margin:0">Aún no hay meses históricos cargados para esta comunidad. Arrastra planillas de Kastor (ej. <code>Planilla_Medidores_10_2026.xls</code>) o pulsa <strong>Traer histórico desde Google Sheets</strong>.</span>';
    }

    // Update M-3 / M-2 / M-1 column headers
    const last3Labels = periods.slice(-3);
    document.getElementById('audHdrM3').textContent = last3Labels.length >= 3 ? last3Labels[last3Labels.length - 3] : 'M-3';
    document.getElementById('audHdrM2').textContent = last3Labels.length >= 2 ? last3Labels[last3Labels.length - 2] : 'M-2';
    document.getElementById('audHdrM1').textContent = last3Labels.length >= 1 ? last3Labels[last3Labels.length - 1] : 'M-1';

    let cntErr = 0; let cntSpikes = 0; let cntDrops = 0; let cntNormal = 0;
    let buildingCurr = 0; let buildingPrev = 0;
    const diags = state.rows.map((r) => {
      const d = diagnoseUnitAudit(r, state.unitHistory.get(normKey(r.unit)), state.period);
      if (d.category === 'ERRORS') cntErr++;
      else if (d.category === 'SPIKES') cntSpikes++;
      else if (d.category === 'DROPS') cntDrops++;
      else if (d.category === 'NORMAL') cntNormal++;
      if (d.currCons !== null && d.currCons >= 0 && d.prevMonthCons !== null && d.prevMonthCons >= 0) {
        buildingCurr += d.currCons;
        buildingPrev += d.prevMonthCons;
      }
      return { row: r, diag: d };
    });

    const cntAnom = cntErr + cntSpikes + cntDrops;
    const bDeltaEl = document.getElementById('auditBuildingDelta');
    if (buildingPrev > 0 && buildingCurr > 0) {
      const pct = Math.round(((buildingCurr - buildingPrev) / buildingPrev) * 1000) / 10;
      bDeltaEl.textContent = `${pct > 0 ? '+' : ''}${String(pct).replace('.', ',')}%`;
      bDeltaEl.className = 'kpi-value ' + (pct > 15 ? 'text-red' : pct > 5 ? 'text-amber' : 'text-teal');
    } else {
      bDeltaEl.textContent = '—';
      bDeltaEl.className = 'kpi-value text-slate';
    }
    document.getElementById('auditErrors').textContent = cntErr;
    document.getElementById('auditSpikes').textContent = cntSpikes;
    document.getElementById('auditDrops').textContent = cntDrops;
    document.getElementById('auditNormal').textContent = cntNormal;

    document.getElementById('audCntAnom').textContent = cntAnom;
    document.getElementById('audCntErr').textContent = cntErr;
    document.getElementById('audCntSpikes').textContent = cntSpikes;
    document.getElementById('audCntDrops').textContent = cntDrops;
    document.getElementById('audCntAll').textContent = diags.length;

    const badge = document.getElementById('tabAuditBadge');
    if (badge) { badge.textContent = cntAnom; badge.classList.toggle('hidden', cntAnom === 0); }

    const q = normKey(document.getElementById('auditSearchInput').value);
    const visible = diags.filter(({ row, diag }) => {
      if (state.auditFilter === 'ANOMALIES' && !['ERRORS', 'SPIKES', 'DROPS'].includes(diag.category)) return false;
      if (state.auditFilter === 'ERRORS' && diag.category !== 'ERRORS') return false;
      if (state.auditFilter === 'SPIKES' && diag.category !== 'SPIKES') return false;
      if (state.auditFilter === 'DROPS' && diag.category !== 'DROPS') return false;
      if (q && !normKey(row.unit).includes(q) && !normKey(row.kastorId).includes(q)) return false;
      return true;
    });

    const tbody = document.getElementById('auditTableBody');
    if (!visible.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty-state">No hay unidades para el filtro seleccionado.</td></tr>';
      return;
    }

    tbody.innerHTML = visible.map(({ row, diag }) => {
      const getVal = (p) => {
        if (!p) return '—';
        const hit = diag.prior.find((h) => h.period === p);
        return hit ? formatCL(hit.consumption) : '—';
      };
      const m3 = getVal(last3Labels.length >= 3 ? last3Labels[last3Labels.length - 3] : null);
      const m2 = getVal(last3Labels.length >= 2 ? last3Labels[last3Labels.length - 2] : null);
      const m1 = getVal(last3Labels.length >= 1 ? last3Labels[last3Labels.length - 1] : null);

      const deltaTxt = diag.deltaPct === null
        ? '—'
        : `<span class="${diag.deltaPct >= 80 ? 'delta-up' : diag.deltaPct <= -50 ? 'delta-down' : 'delta-ok'}">${diag.deltaPct > 0 ? '+' : ''}${diag.deltaPct}%</span>`;

      // Sparkline of last up to 5 prior months + current month
      const barsData = diag.prior.slice(-5).map((h) => ({ val: Math.max(0, Number(h.consumption)), isCurr: false }));
      if (diag.currCons !== null) barsData.push({ val: Math.max(0, diag.currCons), isCurr: true });
      const maxBar = Math.max(1, ...barsData.map((b) => b.val));
      const sparkHtml = barsData.length
        ? `<div class="spark-bars">${barsData.map((b) => {
            const hPx = Math.max(2, Math.round((b.val / maxBar) * 20));
            const cls = b.isCurr
              ? (diag.category === 'ERRORS' ? 'spark-bar spark-bar-err' : (diag.category === 'SPIKES' || diag.category === 'DROPS' ? 'spark-bar spark-bar-warn' : 'spark-bar spark-bar-curr'))
              : 'spark-bar';
            return `<span class="${cls}" style="height:${hPx}px" title="${formatCL(b.val)} m³"></span>`;
          }).join('')}</div>`
        : '—';

      const badgeCls = diag.category === 'ERRORS' ? 'badge-red'
        : (diag.category === 'SPIKES' || diag.category === 'DROPS') ? 'badge-amber'
        : diag.category === 'NORMAL' ? 'badge-green' : 'badge-gray';
      const rowCls = diag.category === 'ERRORS' ? 'row-error' : ((diag.category === 'SPIKES' || diag.category === 'DROPS') ? 'row-alert' : '');

      return `
        <tr class="${rowCls}" data-audit-unit="${escapeHtml(row.unit)}">
          <td><strong>${escapeHtml(row.unit)}</strong></td>
          <td class="num">${m3}</td>
          <td class="num">${m2}</td>
          <td class="num">${m1}</td>
          <td class="num">${diag.avgAll !== null ? formatCL(diag.avgAll) : '—'}</td>
          <td class="num"><strong>${diag.currCons !== null ? formatCL(diag.currCons) : '—'}</strong></td>
          <td class="num">${deltaTxt}</td>
          <td>${sparkHtml}</td>
          <td><span class="badge ${badgeCls}">${escapeHtml(diag.label)}</span></td>
        </tr>`;
    }).join('');
  }

  function exportAuditExcel() {
    const comm = getActiveCommunity();
    if (!state.rows.length) { showToast('No hay unidades para exportar.', 'error'); return; }
    const periods = getAllHistoricalPeriods();
    const l3 = periods.slice(-3);
    const hdr = [
      'Unidad', 'ID Kastor',
      l3.length >= 3 ? l3[l3.length - 3] : 'M-3',
      l3.length >= 2 ? l3[l3.length - 2] : 'M-2',
      l3.length >= 1 ? l3[l3.length - 1] : 'M-1',
      'Promedio Hist. (m3)', 'Consumo Actual (m3)', 'Variación vs Prom (%)',
      'Diagnóstico', 'Lectura Anterior', 'Lectura Actual'
    ];
    const aoa = [hdr];
    for (const r of state.rows) {
      const d = diagnoseUnitAudit(r, state.unitHistory.get(normKey(r.unit)), state.period);
      const getVal = (p) => {
        if (!p) return '';
        const hit = d.prior.find((h) => h.period === p);
        return hit ? hit.consumption : '';
      };
      aoa.push([
        r.unit, r.kastorId || '',
        getVal(l3.length >= 3 ? l3[l3.length - 3] : null),
        getVal(l3.length >= 2 ? l3[l3.length - 2] : null),
        getVal(l3.length >= 1 ? l3[l3.length - 1] : null),
        d.avgAll !== null ? d.avgAll : '',
        d.currCons !== null ? d.currCons : '',
        d.deltaPct !== null ? d.deltaPct + '%' : '',
        d.label,
        parseReading(r.previousReading) ?? 0,
        r.currentReading !== null && r.currentReading !== '' ? parseReading(r.currentReading) : ''
      ]);
    }
    const wb = window.XLSX.utils.book_new();
    const ws = window.XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 30 }, { wch: 14 }, { wch: 14 }];
    window.XLSX.utils.book_append_sheet(wb, ws, 'Auditoria_Variaciones');
    const slug = slugify(comm ? comm.name : 'Comunidad');
    window.XLSX.writeFile(wb, `Auditoria_Variaciones_${slug}_${state.period}.xlsx`);
    showToast(`Descargado: Auditoria_Variaciones_${slug}_${state.period}.xlsx`, 'ok');
  }

  // ==================== EXPORT SUMMARY, SIMULATOR & COMMITTEE PDF ====================
  function renderExportSummary() {
    const read = state.rows.filter((r) => r.currentReading !== null && r.currentReading !== '').length;
    const pending = state.rows.length - read;
    const negatives = state.rows.filter((r) => String(r.status).startsWith('Error')).length;
    const alerts = state.rows.filter((r) => isAlertStatus(r.status)).length;
    const totalCons = state.rows.reduce((sum, r) => {
      if (r.currentReading === null || r.currentReading === '') return sum;
      const c = Number(r.currentReading) - (Number(r.previousReading) || 0);
      return c > 0 ? sum + c : sum;
    }, 0);

    document.getElementById('exportKastorSummary').innerHTML =
      `<strong>${state.rows.length}</strong> unidades totales · <strong>${read}</strong> leídas · <strong>${alerts}</strong> con alerta · Consumo total: <strong>${formatCL(totalCons) || '0'} m³</strong>`;

    document.getElementById('kastorPreflight').innerHTML = [
      negatives > 0 ? `<span class="preflight-item preflight-err">✕ ${negatives} consumo(s) negativo(s)</span>` : `<span class="preflight-item preflight-ok">✓ 0 consumos negativos</span>`,
      alerts > 0 ? `<span class="preflight-item preflight-warn">! ${alerts} alerta(s) por revisar</span>` : `<span class="preflight-item preflight-ok">✓ 0 alertas abiertas</span>`,
      pending > 0 ? `<span class="preflight-item preflight-warn">! ${pending} unidad(es) pendiente(s)</span>` : `<span class="preflight-item preflight-ok">✓ 100% de unidades leídas</span>`
    ].join('');

    const stats = getBuildingStats();
    document.getElementById('statsAvgBadge').textContent = `Promedio: ${stats.avg > 0 ? formatCL(stats.avg) : '—'} m³ · ${stats.zeroCount} en 0 m³`;
    const topBody = document.getElementById('topConsumersBody');
    topBody.innerHTML = stats.top5.length
      ? stats.top5.map((it, idx) => {
          const ratio = stats.avg > 0 ? (it.cons / stats.avg).toFixed(1).replace('.', ',') : '';
          return `<div class="top-item" data-top-unit="${escapeHtml(it.unit)}"><div><div class="top-rank">#${idx + 1}</div><div class="top-unit">Depto ${escapeHtml(it.unit)}</div></div><div style="text-align:right"><div class="top-cons">${formatCL(it.cons)} m³</div>${ratio ? `<div class="hint-text" style="margin:0">${ratio}× prom.</div>` : ''}</div></div>`;
        }).join('')
      : '<div class="hint-text" style="margin:0">Carga y procesa lecturas para ver el ranking de mayores consumos.</div>';
    renderCostSimulator(totalCons);
  }

  function renderCostSimulator(totalConsOverride) {
    const out = document.getElementById('costSimOutput');
    if (!out) return;
    const calc = getBillingCalc(totalConsOverride);
    if (!calc.hasBilling) {
      out.innerHTML = `<div class="sim-kpi" style="grid-column:1 / -1"><span class="hint-text" style="margin:0">Ingresa la <strong>factura de gas del mes</strong> para estimar el valor por m³ y el cobro de cada unidad.</span></div>`;
      return;
    }
    const varWarn = calc.variationPct !== null && calc.variationPct > 20;
    const varTxt = calc.variationPct === null ? '—' : `${calc.variationPct > 0 ? '+' : ''}${String(calc.variationPct).replace('.', ',')}%`;
    out.innerHTML = `
      <div class="sim-kpi"><div class="sim-kpi-label">Total Agua Caliente (${calc.hotWaterPct}%)</div><div class="sim-kpi-val">${formatCLP(calc.hotWaterBudget)}</div></div>
      <div class="sim-kpi"><div class="sim-kpi-label">Cargo Fijo Gasto Común</div><div class="sim-kpi-val">${formatCLP(calc.fixedBudget)}</div></div>
      <div class="sim-kpi ${varWarn ? 'sim-kpi-warn' : ''}"><div class="sim-kpi-label">Valor Estimado / m³</div><div class="sim-kpi-val">${formatCLP(calc.pricePerM3)}</div></div>
      <div class="sim-kpi ${varWarn ? 'sim-kpi-warn' : ''}"><div class="sim-kpi-label">Variación vs. mes anterior</div><div class="sim-kpi-val">${varTxt}${varWarn ? ' ⚠' : ''}</div></div>`;
  }

  function printCommitteeReport() {
    const comm = getActiveCommunity();
    const container = document.getElementById('committeePrintReport');
    if (!comm || !container) return;
    const readCount = state.rows.filter((r) => r.currentReading !== null && r.currentReading !== '').length;
    const pendingRows = state.rows.filter((r) => r.currentReading === null || r.currentReading === '');
    const alertRows = state.rows.filter((r) => isAlertStatus(r.status));
    const stats = getBuildingStats();
    const calc = getBillingCalc();
    const pct = state.rows.length ? Math.round((readCount / state.rows.length) * 100) : 0;

    container.innerHTML = `
      <div class="rep-header">
        <div><h1>Informe Mensual de Agua Caliente</h1><p>${escapeHtml(comm.name)} · Período ${escapeHtml(state.period)} · GCO Administración</p></div>
        <div style="text-align:right;font-size:9pt">Emitido: ${new Date().toLocaleDateString('es-CL')}<br/>Cobertura: <strong>${readCount}/${state.rows.length} (${pct}%)</strong></div>
      </div>
      <div class="rep-kpis">
        <div class="rep-kpi"><div class="rep-kpi-l">Consumo Total</div><div class="rep-kpi-v">${formatCL(calc.totalCons) || '0'} m³</div></div>
        <div class="rep-kpi"><div class="rep-kpi-l">Promedio (&gt;0 m³)</div><div class="rep-kpi-v">${stats.avg > 0 ? formatCL(stats.avg) : '—'} m³</div></div>
        <div class="rep-kpi"><div class="rep-kpi-l">Valor Estimado / m³</div><div class="rep-kpi-v">${calc.hasBilling ? formatCLP(calc.pricePerM3) : '—'}</div></div>
        <div class="rep-kpi"><div class="rep-kpi-l">En 0 m³ / Pendientes</div><div class="rep-kpi-v">${stats.zeroCount} / ${pendingRows.length}</div></div>
      </div>
      ${calc.hasBilling ? `<div class="rep-box" style="margin-bottom:12px"><h3>Distribución Factura de Gas</h3><table class="rep-table"><tr><th>Factura Gas</th><th>% AC</th><th>Total AC</th><th>Cargo Fijo</th></tr><tr><td><strong>${formatCLP(calc.gasInvoice)}</strong></td><td>${calc.hotWaterPct}%</td><td><strong>${formatCLP(calc.hotWaterBudget)}</strong></td><td>${formatCLP(calc.fixedBudget)}</td></tr></table></div>` : ''}
      <div class="rep-cols">
        <div class="rep-box"><h3>Top 5 Mayores Consumos</h3><table class="rep-table"><tr><th>#</th><th>Unidad</th><th class="num">Consumo</th><th class="num">Est. ($)</th></tr>${stats.top5.map((it, i) => `<tr><td>#${i + 1}</td><td><strong>${escapeHtml(it.unit)}</strong></td><td class="num">${formatCL(it.cons)} m³</td><td class="num">${calc.hasBilling ? formatCLP(it.cons * calc.pricePerM3) : '—'}</td></tr>`).join('') || '<tr><td colspan="4">Sin datos.</td></tr>'}</table></div>
        <div class="rep-box"><h3>Alertas / A Revisar (${alertRows.length})</h3><table class="rep-table"><tr><th>Unidad</th><th>Estado</th><th class="num">Consumo</th></tr>${alertRows.slice(0, 12).map((r) => `<tr><td><strong>${escapeHtml(r.unit)}</strong></td><td>${escapeHtml(r.status)}</td><td class="num">${r.currentReading !== null ? formatCL(Number(r.currentReading) - (Number(r.previousReading) || 0)) + ' m³' : '—'}</td></tr>`).join('') || '<tr><td colspan="3">Sin alertas.</td></tr>'}</table></div>
      </div>
      ${pendingRows.length ? `<div class="rep-box"><h3>Unidades Pendientes (${pendingRows.length})</h3><p style="margin:0;font-size:8.5pt">${pendingRows.map((r) => escapeHtml(r.unit)).join(', ')}</p></div>` : ''}
      <div class="rep-footer">Generado por GCO Intranet · Medidores Agua Caliente (QR + Gemini Vision). Valores monetarios referenciales; el cobro oficial se emite en Kastor.</div>`;

    const cleanup = () => { document.body.classList.remove('print-mode-report'); window.removeEventListener('afterprint', cleanup); };
    window.addEventListener('afterprint', cleanup);
    document.body.classList.add('print-mode-report');
    window.print();
    setTimeout(cleanup, 1500);
  }

  // ==================== INSPECTOR ====================
  function openInspector(unitName) {
    const row = state.rows.find((r) => normKey(r.unit) === normKey(unitName));
    if (!row) return;
    state.inspectorKey = normKey(row.unit);
    state.inspectorZoom = 1;
    state.inspectorRotate = 0;
    state.activeDupIdx = 0;

    document.getElementById('inspTitle').textContent = `Unidad ${row.unit}`;
    document.getElementById('inspSubtitle').textContent = `${getActiveCommunity()?.name || ''} · ID Kastor: ${row.kastorId || '—'} · Período: ${state.period}`;
    document.getElementById('inspPrev').value = formatCL(row.previousReading ?? 0);
    document.getElementById('inspCurr').value = row.currentReading !== null && row.currentReading !== '' ? formatCL(row.currentReading) : '';
    document.getElementById('inspSerial').value = row.serial || '';
    document.getElementById('inspNotes').value = row.notes || '';

    const gallery = state.photoGallery.get(state.inspectorKey) || [];
    const dupBar = document.getElementById('inspDuplicateBar');
    if (gallery.length > 1) {
      dupBar.classList.remove('hidden');
      dupBar.innerHTML = gallery.map((item, idx) => `<button type="button" class="dup-btn ${idx === 0 ? 'active' : ''}" data-dup-idx="${idx}">${escapeHtml(item.label || ('Foto ' + (idx + 1)))}</button>`).join('');
    } else {
      dupBar.classList.add('hidden');
      dupBar.innerHTML = '';
    }

    const imgEl = document.getElementById('inspImg');
    const noPhoto = document.getElementById('inspNoPhoto');
    const displayUrl = gallery.length > 0 ? gallery[0].url : state.photoUrls.get(state.inspectorKey);
    if (displayUrl) { imgEl.src = displayUrl; imgEl.classList.remove('hidden'); noPhoto.classList.add('hidden'); }
    else { imgEl.src = ''; imgEl.classList.add('hidden'); noPhoto.classList.remove('hidden'); }

    applyPhotoTransform();
    updateInspectorConsumption();

    document.getElementById('inspMetaBox').innerHTML =
      `<strong>Método:</strong> ${escapeHtml(row.method || 'Manual')} | <strong>Conf.:</strong> ${escapeHtml(row.confidence || '—')} | <strong>Archivo:</strong> ${escapeHtml(row.photoName || '—')}` +
      (row.rawComplete ? `<br/><strong>Lectura con decimales:</strong> ${escapeHtml(row.rawComplete)}` : '') +
      (row.photoLink ? `<br/><a href="${escapeHtml(row.photoLink)}" target="_blank" rel="noopener">Ver respaldo en Google Drive ↗</a>` : '');

    const histBox = document.getElementById('inspHistoryBox');
    const hist = state.unitHistory.get(state.inspectorKey) || [];
    if (hist.length) {
      histBox.classList.remove('hidden');
      histBox.innerHTML = '<strong>Histórico Sheets:</strong> ' + hist.map((h) => `${escapeHtml(h.period)}: <strong>${formatCL(h.consumption)} m³</strong>`).join(' · ');
    } else { histBox.classList.add('hidden'); histBox.innerHTML = ''; }

    document.getElementById('inspectorModal').classList.remove('hidden');
    setTimeout(() => document.getElementById('inspCurr').focus(), 40);
  }

  function applyPhotoTransform() {
    document.getElementById('inspImg').style.transform = `scale(${state.inspectorZoom}) rotate(${state.inspectorRotate}deg)`;
    document.getElementById('zoomLabel').textContent = `${Math.round(state.inspectorZoom * 100)}%`;
  }

  function updateInspectorConsumption() {
    const prev = parseReading(document.getElementById('inspPrev').value) ?? 0;
    const curr = parseReading(document.getElementById('inspCurr').value);
    const el = document.getElementById('inspConsPreview');
    if (curr === null) { el.textContent = 'Pendiente'; el.style.color = '#64748B'; return; }
    const cons = Math.round((curr - prev) * 1000) / 1000;
    const stats = getBuildingStats();
    const extra = stats.avg > 0 && cons > 0 ? ` · ${(cons / stats.avg).toFixed(1).replace('.', ',')}× promedio` : '';
    el.textContent = `${formatCL(cons)} m³${extra}`;
    el.style.color = cons < 0 ? '#DC2626' : cons > state.config.maxConsumptionAlert ? '#D97706' : '#059669';
  }

  function saveInspector(jumpNext) {
    const row = state.rows.find((r) => normKey(r.unit) === state.inspectorKey);
    if (!row) return;
    row.currentReading = parseReading(document.getElementById('inspCurr').value);
    row.serial = document.getElementById('inspSerial').value.trim();
    row.notes = document.getElementById('inspNotes').value.trim();
    if (!row.method && row.currentReading !== null) row.method = 'Manual';
    if (row.currentReading !== null) row.confidence = 'alta';
    row.status = evaluateRowStatus(row);
    renderReadingsTable();
    renderExportSummary();
    renderAuditTab();
    scheduleSaveSession();
    if (jumpNext) {
      const idx = state.rows.findIndex((r) => normKey(r.unit) === state.inspectorKey);
      let nextRow = null;
      for (let step = 1; step < state.rows.length; step++) {
        const cand = state.rows[(idx + step) % state.rows.length];
        if (isAlertStatus(cand.status)) { nextRow = cand; break; }
      }
      if (nextRow) openInspector(nextRow.unit);
      else { document.getElementById('inspectorModal').classList.add('hidden'); showToast('¡Todas las alertas revisadas!', 'ok'); }
    } else {
      document.getElementById('inspectorModal').classList.add('hidden');
      showToast(`Unidad ${row.unit} actualizada.`, 'ok');
    }
  }

  async function copyResidentReply() {
    const row = state.rows.find((r) => normKey(r.unit) === state.inspectorKey);
    if (!row) return;
    const comm = getActiveCommunity();
    const prev = parseReading(row.previousReading) ?? 0;
    const curr = parseReading(row.currentReading);
    const cons = curr !== null ? Math.round((curr - prev) * 1000) / 1000 : null;
    const calc = getBillingCalc();
    const lines = [
      `Hola, compartimos el respaldo de lectura de medidor de agua caliente de *${comm ? comm.name : 'la comunidad'}*:`,
      `• *Unidad:* ${row.unit}`, `• *Período:* ${state.period}`,
      `• *Lectura anterior:* ${formatCL(prev)} m³`,
      `• *Lectura actual:* ${curr !== null ? formatCL(curr) : 'Pendiente'} m³`,
      `• *Consumo del mes:* ${cons !== null ? formatCL(cons) : '—'} m³`
    ];
    if (calc.hasBilling && cons !== null && cons > 0) lines.push(`• *Monto estimado (${formatCLP(calc.pricePerM3)}/m³):* ${formatCLP(cons * calc.pricePerM3)}`);
    if (row.photoLink) lines.push(`• *Foto de respaldo:* ${row.photoLink}`);
    lines.push('', 'Quedamos atentos ante cualquier duda. Saludos, Administración GCO.');
    await navigator.clipboard.writeText(lines.join('\n'));
    showToast(`Respaldo de unidad ${row.unit} copiado.`, 'ok');
  }

  function downloadResidentPhoto() {
    const row = state.rows.find((r) => normKey(r.unit) === state.inspectorKey);
    const imgEl = document.getElementById('inspImg');
    if (!row || !imgEl || !imgEl.src || imgEl.classList.contains('hidden')) {
      showToast('Esta unidad no tiene foto cargada.', 'error'); return;
    }
    const w = imgEl.naturalWidth || imgEl.width;
    const h = imgEl.naturalHeight || imgEl.height;
    const rot = ((state.inspectorRotate % 360) + 360) % 360;
    const swap = rot === 90 || rot === 270;
    const canvas = document.createElement('canvas');
    canvas.width = swap ? h : w; canvas.height = swap ? w : h;
    const ctx = canvas.getContext('2d');
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(imgEl, -w / 2, -h / 2);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/jpeg', 0.9);
    a.download = `Respaldo_${getActiveCommunity()?.shortCode || 'GCO'}_Unidad_${String(row.unit).replace(/[^a-zA-Z0-9_-]/g, '_')}_${state.period}.jpg`;
    document.body.appendChild(a); a.click(); a.remove();
    showToast(`Foto descargada (${a.download}).`, 'ok');
  }

  // ==================== CONFIG, IMPORT/EXPORT COMMUNITIES & BRIDGE CODE ====================
  const APPS_SCRIPT_TEMPLATE = `// GCO Medidores de Agua Caliente — Puente Google Sheets (Apps Script)
// 1. Extensiones -> Apps Script -> pegar este código -> Implementar -> Aplicación web (Yo / Cualquier usuario)
var SHEET_MAESTRO='Maestro_Unidades',SHEET_MATRIZ='Matriz_Consumo',SHEET_HISTORIAL='Historial_Lecturas';
function jsonResponse_(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);}
function normUnit_(v){return String(v===null||v===undefined?'':v).trim();}
function normKey_(v){return normUnit_(v).toLowerCase().replace(/\\s+/g,' ');}
function getOrCreateSheet_(ss,name,headers){var s=ss.getSheetByName(name);if(!s){s=ss.insertSheet(name);if(headers&&headers.length){s.getRange(1,1,1,headers.length).setValues([headers]).setFontWeight('bold').setBackground('#0F2744').setFontColor('#FFFFFF');s.setFrozenRows(1);}}return s;}
function doGet(e){try{var ss=SpreadsheetApp.getActiveSpreadsheet();var ma=getOrCreateSheet_(ss,SHEET_MAESTRO,['ID_Kastor','Unidad','Codigo_QR','Serie_Medidor','Ultima_Lectura_m3','Ultimo_Periodo']);var lr=ma.getLastRow(),units=[];if(lr>=2){var d=ma.getRange(2,1,lr-1,6).getValues();for(var i=0;i<d.length;i++){var u=normUnit_(d[i][1]);if(!u)continue;units.push({kastorId:normUnit_(d[i][0]),unit:u,qrCode:normUnit_(d[i][2]),serial:normUnit_(d[i][3]),lastReading:Number(d[i][4])||0,lastPeriod:normUnit_(d[i][5])});}}var history={};var mz=ss.getSheetByName(SHEET_MATRIZ);if(mz&&mz.getLastRow()>=2&&mz.getLastColumn()>=4){var mc=mz.getLastColumn(),mr=mz.getLastRow(),hd=mz.getRange(1,1,1,mc).getValues()[0],pc=[];for(var c=3;c<mc;c++){var hl=normUnit_(hd[c]).replace(/\\s*\\(m[³3]\\)\\s*/i,'').trim();if(hl)pc.push({colIdx:c,period:hl});}if(pc.length>6)pc=pc.slice(pc.length-6);if(pc.length>0){var md=mz.getRange(2,1,mr-1,mc).getValues();for(var r=0;r<md.length;r++){var un=normUnit_(md[r][1]);if(!un||normKey_(un)==='total edificio')continue;var en=[];for(var p=0;p<pc.length;p++){var v=md[r][pc[p].colIdx];if(v!==''&&v!==null&&!isNaN(Number(v)))en.push({period:pc[p].period,consumption:Number(v)});}if(en.length)history[un]=en;}}}return jsonResponse_({ok:true,status:'ready',sheetName:ss.getName(),unitsCount:units.length,units:units,history:history});}catch(err){return jsonResponse_({ok:false,error:String(err)});}}
function getOrCreateSub_(p,n){var it=p.getFoldersByName(n);return it.hasNext()?it.next():p.createFolder(n);}
function doPost(e){var lock=LockService.getScriptLock();try{lock.waitLock(25000);var payload=JSON.parse((e&&e.postData&&e.postData.contents)||'{}');var ss=SpreadsheetApp.getActiveSpreadsheet();if(payload.action==='uploadPhoto'){var pf=DriveApp.getFileById(ss.getId()).getParents();var root=pf.hasNext()?pf.next():DriveApp.getRootFolder();var per=normUnit_(payload.period)||'sin-periodo';var fold=getOrCreateSub_(getOrCreateSub_(root,'Fotos_Medidores'),per);var su=normUnit_(payload.unit).replace(/[^a-zA-Z0-9_-]/g,'_');var fn='Unidad_'+su+'_'+per+'.jpg';var ex=fold.getFilesByName(fn);while(ex.hasNext()){try{ex.next().setTrashed(true);}catch(_){}}var cr=fold.createFile(Utilities.newBlob(Utilities.base64Decode(String(payload.imageBase64||'')),payload.mimeType||'image/jpeg',fn));return jsonResponse_({ok:true,fileId:cr.getId(),fileUrl:cr.getUrl()});}var period=normUnit_(payload.period),code=normUnit_(payload.communityCode),rows=Array.isArray(payload.rows)?payload.rows:[];if(!period||!rows.length)return jsonResponse_({ok:false,error:'Falta period o rows'});var nowStr=Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone()||'America/Santiago','yyyy-MM-dd HH:mm:ss');var hh=['Periodo','Fecha_Registro','ID_Kastor','Unidad','Lectura_Anterior','Lectura_Actual','Consumo_m3','Estado','Metodo_ID','Confianza','Serie_Medidor','Observacion','Link_Foto'];var hist=getOrCreateSheet_(ss,SHEET_HISTORIAL,hh);if(!normUnit_(hist.getRange(1,13).getValue()))hist.getRange(1,13).setValue('Link_Foto').setFontWeight('bold').setBackground('#0F2744').setFontColor('#FFFFFF');var hl=hist.getLastRow(),kept=[];if(hl>=2){var eh=hist.getRange(2,1,hl-1,hh.length).getValues();for(var i=0;i<eh.length;i++)if(normUnit_(eh[i][0])!==period)kept.push(eh[i]);}var tm3=0,nr=[];for(var r=0;r<rows.length;r++){var it=rows[r],pv=Number(it.previousReading)||0,cu=(it.currentReading===''||it.currentReading==null)?'':Number(it.currentReading),cs=(it.consumption===''||it.consumption==null)?(cu!==''?cu-pv:''):Number(it.consumption);if(cs!==''&&!isNaN(cs)&&cs>0)tm3+=cs;nr.push([period,nowStr,normUnit_(it.kastorId),normUnit_(it.unit),pv,cu,cs,normUnit_(it.status),normUnit_(it.method),normUnit_(it.confidence),normUnit_(it.serial),normUnit_(it.notes),normUnit_(it.photoLink)]);}var allH=kept.concat(nr);if(hl>=2)hist.getRange(2,1,hl-1,hh.length).clearContent();if(allH.length)hist.getRange(2,1,allH.length,hh.length).setValues(allH);var mz=getOrCreateSheet_(ss,SHEET_MATRIZ,['ID_Kastor','Unidad','Base_Anterior_m3']);var mlr=Math.max(1,mz.getLastRow()),mlc=Math.max(3,mz.getLastColumn()),hdr=mz.getRange(1,1,1,mlc).getValues()[0],cl=period+' (m³)',pcol=-1;for(var c=0;c<hdr.length;c++){if(normUnit_(hdr[c])===cl||normUnit_(hdr[c])===period){pcol=c+1;break;}}if(pcol===-1){pcol=mlc+1;mz.getRange(1,pcol).setValue(cl).setFontWeight('bold').setBackground('#0F2744').setFontColor('#FFFFFF').setHorizontalAlignment('center');mlc=pcol;}var md=mlr>=2?mz.getRange(2,1,mlr-1,mlc).getValues():[],idxMap={},totIdx=-1;for(var j=0;j<md.length;j++){var uk=normKey_(md[j][1]);if(uk==='total edificio')totIdx=j;else if(uk)idxMap[uk]=j;}if(totIdx!==-1){md.splice(totIdx,1);idxMap={};for(var k=0;k<md.length;k++){var uk2=normKey_(md[k][1]);if(uk2)idxMap[uk2]=k;}}for(var r2=0;r2<rows.length;r2++){var it2=rows[r2],k2=normKey_(it2.unit);if(!k2)continue;var cu2=(it2.currentReading===''||it2.currentReading==null)?'':Number(it2.currentReading),pv2=Number(it2.previousReading)||0,cs2=(it2.consumption===''||it2.consumption==null)?(cu2!==''?cu2-pv2:''):Number(it2.consumption);if(idxMap.hasOwnProperty(k2)){var ix=idxMap[k2];if(!normUnit_(md[ix][0])&&normUnit_(it2.kastorId))md[ix][0]=normUnit_(it2.kastorId);md[ix][pcol-1]=cs2;}else{var rowN=new Array(mlc).fill('');rowN[0]=normUnit_(it2.kastorId);rowN[1]=normUnit_(it2.unit);rowN[2]=pv2;rowN[pcol-1]=cs2;idxMap[k2]=md.length;md.push(rowN);}}var tr=new Array(mlc).fill('');tr[1]='TOTAL EDIFICIO';for(var cc=3;cc<mlc;cc++){var sm=0;for(var rr=0;rr<md.length;rr++){var vv=Number(md[rr][cc]);if(!isNaN(vv))sm+=vv;}tr[cc]=Math.round(sm*1000)/1000;}md.push(tr);if(mlr>=2)mz.getRange(2,1,Math.max(mlr-1,md.length),mlc).clearContent();mz.getRange(2,1,md.length,mlc).setValues(md);mz.getRange(1+md.length,1,1,mlc).setFontWeight('bold').setBackground('#E6EEF5');var ma=getOrCreateSheet_(ss,SHEET_MAESTRO,['ID_Kastor','Unidad','Codigo_QR','Serie_Medidor','Ultima_Lectura_m3','Ultimo_Periodo']);var mal=Math.max(1,ma.getLastRow()),mad=mal>=2?ma.getRange(2,1,mal-1,6).getValues():[],mam={};for(var m=0;m<mad.length;m++){var mk=normKey_(mad[m][1]);if(mk)mam[mk]=m;}for(var r3=0;r3<rows.length;r3++){var it3=rows[r3],k3=normKey_(it3.unit);if(!k3)continue;var hc=it3.currentReading!==''&&it3.currentReading!=null&&!isNaN(Number(it3.currentReading)),qv=code?('GCO|'+code+'|'+normUnit_(it3.unit)):'';if(mam.hasOwnProperty(k3)){var rm=mad[mam[k3]];if(!normUnit_(rm[0])&&normUnit_(it3.kastorId))rm[0]=normUnit_(it3.kastorId);if(!normUnit_(rm[2])&&qv)rm[2]=qv;if(normUnit_(it3.serial))rm[3]=normUnit_(it3.serial);if(hc&&(!normUnit_(rm[5])||period>=normUnit_(rm[5]))){rm[4]=Number(it3.currentReading);rm[5]=period;}}else{mam[k3]=mad.length;mad.push([normUnit_(it3.kastorId),normUnit_(it3.unit),qv,normUnit_(it3.serial),hc?Number(it3.currentReading):(Number(it3.previousReading)||0),hc?period:'']);}}if(mad.length)ma.getRange(2,1,mad.length,6).setValues(mad);return jsonResponse_({ok:true,period:period,updatedRows:rows.length,totalM3:Math.round(tm3*1000)/1000});}catch(err){return jsonResponse_({ok:false,error:String(err)});}finally{try{lock.releaseLock();}catch(_){}}}`;

  function openConfigModal() {
    document.getElementById('cfgApiKey').value = '';
    document.getElementById('cfgApiKeyHint').textContent = state.config.geminiApiKey
      ? `API Key guardada en este navegador: ${maskKey(state.config.geminiApiKey)}`
      : 'Aún no hay API Key guardada (obtén una gratis en Google AI Studio).';

    const modelSel = document.getElementById('cfgModel');
    const desired = state.config.model || DEFAULT_MODEL;
    if (!Array.from(modelSel.options).some((o) => o.value === desired)) {
      const opt = document.createElement('option'); opt.value = desired; opt.textContent = desired; modelSel.prepend(opt);
    }
    modelSel.value = desired;
    document.getElementById('cfgMaxAlert').value = state.config.maxConsumptionAlert || 15;

    if (state.config.geminiApiKey) {
      listAvailableGeminiModels(state.config.geminiApiKey).then((list) => {
        if (!list.length) return;
        const prev = modelSel.value || desired;
        const all = list.includes(prev) ? list : [prev, ...list];
        modelSel.innerHTML = all.map((m, i) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}${m === DEFAULT_MODEL || (i === 0 && !all.includes(DEFAULT_MODEL)) ? ' (recomendado)' : ''}</option>`).join('');
        modelSel.value = prev;
      }).catch(() => {});
    }

    document.getElementById('cfgCommunitiesList').innerHTML = state.communities.map((c) => `
      <div class="cfg-comm-box" data-cfg-comm="${escapeHtml(c.id)}">
        <div class="cfg-comm-title">${escapeHtml(c.name)} (${escapeHtml(c.shortCode)} · ${(c.units || []).length} u.)</div>
        <div class="form-row"><label>URL Google Sheet</label><input type="text" data-field="sheetUrl" value="${escapeHtml(c.sheetUrl || '')}" placeholder="https://docs.google.com/spreadsheets/d/..." /></div>
        <div class="form-row"><label>URL Apps Script (/exec)</label><input type="text" data-field="appsScriptUrl" value="${escapeHtml(c.appsScriptUrl || '')}" placeholder="https://script.google.com/macros/s/.../exec" /></div>
      </div>`).join('');

    document.getElementById('configModal').classList.remove('hidden');
  }

  function saveConfigModal() {
    const newKey = document.getElementById('cfgApiKey').value.trim();
    if (newKey) state.config.geminiApiKey = newKey;
    state.config.model = document.getElementById('cfgModel').value || DEFAULT_MODEL;
    state.config.maxConsumptionAlert = Number(document.getElementById('cfgMaxAlert').value) || 15;
    saveStoredConfig();

    document.querySelectorAll('[data-cfg-comm]').forEach((box) => {
      const target = state.communities.find((c) => c.id === box.dataset.cfgComm);
      if (!target) return;
      target.sheetUrl = box.querySelector('[data-field="sheetUrl"]').value.trim();
      const idM = target.sheetUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
      if (idM) target.sheetId = idM[1];
      target.appsScriptUrl = box.querySelector('[data-field="appsScriptUrl"]').value.trim();
    });
    saveStoredCommunities();
    renderHeaderControls();
    recomputeAllStatuses();
    renderReadingsTable();
    document.getElementById('configModal').classList.add('hidden');
    showToast('Configuración guardada en este navegador.', 'ok');
  }

  async function importCommunitiesJson(file) {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const list = Array.isArray(parsed) ? parsed : parsed?.communities;
      if (!Array.isArray(list) || !list.length) throw new Error('Archivo JSON no contiene "communities".');
      state.communities = list;
      saveStoredCommunities();
      state.activeCommunityId = list[0].id;
      renderHeaderControls();
      switchCommunityAndPeriod(state.activeCommunityId, state.period);
      openConfigModal();
      showToast(`Importadas ${list.length} comunidades (${list.reduce((s, c) => s + (c.units || []).length, 0)} unidades).`, 'ok');
    } catch (err) {
      showToast('Error importando JSON: ' + err.message, 'error');
    }
  }

  function exportCommunitiesJson() {
    const blob = new Blob([JSON.stringify({ communities: state.communities }, null, 2)], { type: 'application/json' });
    triggerBlobDownload(blob, 'communities.json');
    showToast('Respaldo communities.json descargado.', 'ok');
  }

  function createNewCommunity() {
    const name = document.getElementById('ncName').value.trim();
    const shortCode = document.getElementById('ncCode').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!name || !shortCode) { showToast('Ingresa nombre y código corto QR.', 'error'); return; }
    const sheetUrl = document.getElementById('ncSheetUrl').value.trim();
    const idM = sheetUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
    const comm = {
      id: shortCode, name, shortCode, sheetId: idM ? idM[1] : '', sheetUrl,
      appsScriptUrl: document.getElementById('ncScriptUrl').value.trim(), units: []
    };
    const idx = state.communities.findIndex((c) => c.id === comm.id);
    if (idx !== -1) state.communities[idx] = comm; else state.communities.push(comm);
    saveStoredCommunities();
    document.getElementById('newCommModal').classList.add('hidden');
    renderHeaderControls();
    switchCommunityAndPeriod(comm.id, state.period);
    showToast(`Comunidad "${name}" creada.`, 'ok');
  }

  // ==================== EVENTS ====================
  function bindEvents() {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(btn.dataset.tab).classList.add('active');
        if (btn.dataset.tab === 'tab-export') renderExportSummary();
        if (btn.dataset.tab === 'tab-audit') renderAuditTab();
      });
    });

    document.getElementById('communitySelect').addEventListener('change', (e) => switchCommunityAndPeriod(e.target.value, state.period));
    document.getElementById('periodInput').addEventListener('change', (e) => { if (e.target.value) switchCommunityAndPeriod(state.activeCommunityId, e.target.value); });
    document.getElementById('btnOpenConfig').addEventListener('click', openConfigModal);
    document.getElementById('btnOpenConfigFromExport').addEventListener('click', openConfigModal);
    document.getElementById('btnSaveConfig').addEventListener('click', saveConfigModal);
    document.getElementById('btnNewCommunity').addEventListener('click', () => document.getElementById('newCommModal').classList.remove('hidden'));
    document.getElementById('btnCreateCommunity').addEventListener('click', createNewCommunity);
    document.getElementById('btnMedLogout').addEventListener('click', () => {
      localStorage.removeItem(SESSION_KEY);
      window.location.href = '../index.html';
    });

    document.getElementById('btnImportComms').addEventListener('click', () => document.getElementById('importCommsInput').click());
    document.getElementById('importCommsInput').addEventListener('change', (e) => { if (e.target.files[0]) importCommunitiesJson(e.target.files[0]); e.target.value = ''; });
    document.getElementById('btnExportComms').addEventListener('click', exportCommunitiesJson);
    document.getElementById('btnCopyAppsScript').addEventListener('click', async () => {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      showToast('Código GCO_Medidores_Bridge.gs copiado.', 'ok');
    });

    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => document.getElementById(el.dataset.closeModal).classList.add('hidden'));
    });

    // Tab 1 QR
    document.getElementById('qrFloorFilter').addEventListener('change', renderQrChips);
    document.getElementById('qrSearchInput').addEventListener('input', renderQrChips);
    document.getElementById('qrLayoutSelect').addEventListener('change', renderQrPrintPreview);
    document.getElementById('qrUnitChips').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-qr-unit]');
      if (!btn) return;
      const u = btn.dataset.qrUnit;
      if (state.qrSelected.has(u)) state.qrSelected.delete(u); else state.qrSelected.add(u);
      btn.classList.toggle('selected');
      renderQrPrintPreview();
    });
    document.getElementById('btnQrSelectFiltered').addEventListener('click', () => { getFilteredQrUnits().forEach((u) => state.qrSelected.add(u)); renderQrChips(); renderQrPrintPreview(); });
    document.getElementById('btnQrClear').addEventListener('click', () => { state.qrSelected.clear(); renderQrChips(); renderQrPrintPreview(); });
    document.getElementById('btnQrCameoPng').addEventListener('click', exportCameoPngSheets);
    document.getElementById('btnQrPrint').addEventListener('click', () => { if (!state.qrSelected.size) { showToast('Selecciona al menos una unidad.', 'error'); return; } window.print(); });

    // Tab 2 Dropzones
    const kInput = document.getElementById('kastorFileInput');
    document.getElementById('btnPickKastor').addEventListener('click', () => kInput.click());
    kInput.addEventListener('change', (e) => { if (e.target.files[0]) handleKastorFile(e.target.files[0]); e.target.value = ''; });
    bindDropzone(document.getElementById('kastorDropzone'), (f) => { if (f[0]) handleKastorFile(f[0]); });

    const pInput = document.getElementById('photosFileInput');
    const pfInput = document.getElementById('photosFolderInput');
    document.getElementById('btnPickPhotos').addEventListener('click', () => pInput.click());
    document.getElementById('btnPickFolder').addEventListener('click', () => pfInput.click());
    pInput.addEventListener('change', (e) => { if (e.target.files.length) processPhotoBatch(e.target.files); e.target.value = ''; });
    pfInput.addEventListener('change', (e) => { if (e.target.files.length) processPhotoBatch(e.target.files); e.target.value = ''; });
    bindDropzone(document.getElementById('photosDropzone'), (f) => processPhotoBatch(f));
    document.getElementById('btnCancelProcessing').addEventListener('click', () => { state.cancelRequested = true; });

    document.querySelectorAll('.pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('.pill').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        state.filter = pill.dataset.filter;
        renderReadingsTable();
      });
    });
    document.getElementById('tableSearchInput').addEventListener('input', renderReadingsTable);
    document.getElementById('btnLoadSheetHistory').addEventListener('click', loadSheetsHistoryAndUnits);
    document.getElementById('btnRetryWeak').addEventListener('click', retryWeakReadings);
    document.getElementById('btnCopyMissingWsp').addEventListener('click', copyMissingForWhatsApp);
    document.getElementById('floorProgressChips').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-floor-filter]');
      if (!btn) return;
      const val = btn.dataset.floorFilter;
      state.floorFilter = state.floorFilter === val && val !== 'ALL' ? 'ALL' : val;
      renderReadingsTable();
    });
    document.getElementById('btnResetSession').addEventListener('click', () => {
      if (!confirm(`¿Seguro que deseas limpiar las lecturas actuales de ${state.period}?`)) return;
      revokeAllPhotoMemory();
      state.rows.forEach((r) => { r.currentReading = null; r.status = 'Pendiente'; r.method = ''; r.confidence = ''; r.notes = ''; r.rawComplete = null; r.photoName = ''; });
      renderReadingsTable(); renderUnassignedTray(); renderExportSummary(); scheduleSaveSession();
    });

    const tbody = document.getElementById('readingsTableBody');
    tbody.addEventListener('change', (e) => {
      const inp = e.target.closest('[data-inline-unit]');
      if (!inp) return;
      const row = state.rows.find((r) => normKey(r.unit) === normKey(inp.dataset.inlineUnit));
      if (!row) return;
      row.currentReading = parseReading(inp.value);
      if (row.currentReading !== null && !row.method) row.method = 'Manual';
      if (row.currentReading !== null) row.confidence = 'alta';
      row.status = evaluateRowStatus(row);
      renderReadingsTable(); renderExportSummary(); renderAuditTab(); scheduleSaveSession();
    });
    tbody.addEventListener('click', (e) => { if (e.target.closest('input')) return; const tr = e.target.closest('tr[data-unit]'); if (tr) openInspector(tr.dataset.unit); });

    document.getElementById('unassignedGrid').addEventListener('change', (e) => {
      const sel = e.target.closest('[data-ua-select]');
      if (!sel || !sel.value) return;
      const idx = state.unassigned.findIndex((x) => x.id === sel.dataset.uaSelect);
      const row = state.rows.find((r) => normKey(r.unit) === normKey(sel.value));
      if (idx === -1 || !row) return;
      const ua = state.unassigned.splice(idx, 1)[0];
      const uk = normKey(row.unit);
      state.photoUrls.set(uk, ua.objectUrl);
      if (ua.file) state.photoFiles.set(uk, ua.file);
      appendToGallery(uk, { url: ua.objectUrl, fileName: ua.fileName, label: 'Asignada', aiResult: ua.aiResult });
      row.photoName = ua.fileName; row.method = 'Asignada manual';
      if (ua.aiResult) {
        const aiVal = parseReading(ua.aiResult.lectura_decimal ?? ua.aiResult.lectura_entera);
        if (aiVal !== null) row.currentReading = aiVal;
        row.rawComplete = ua.aiResult.lectura_formateada || ua.aiResult.lectura_completa;
        row.confidence = ua.aiResult.confianza;
        if (ua.aiResult.serie_medidor) row.serial = ua.aiResult.serie_medidor;
        row.notes = ua.aiResult.observacion || '';
      }
      row.status = evaluateRowStatus(row);
      renderReadingsTable(); renderUnassignedTray(); renderExportSummary(); renderAuditTab(); scheduleSaveSession();
    });
    document.getElementById('unassignedGrid').addEventListener('click', (e) => {
      const prevImg = e.target.closest('[data-ua-preview]');
      if (prevImg) {
        const ua = state.unassigned.find((x) => x.id === prevImg.dataset.uaPreview);
        if (ua) {
          document.getElementById('uaPreviewTitle').textContent = ua.fileName;
          const aiVal = ua.aiResult ? (ua.aiResult.lectura_decimal ?? ua.aiResult.lectura_entera) : null;
          document.getElementById('uaPreviewSub').textContent =
            (aiVal != null ? `Lectura IA: ${formatCL(aiVal)} m³` : 'Sin lectura') +
            (ua.qrWarning ? ` · ${ua.qrWarning}` : '') +
            (ua.aiResult?.unidad_etiqueta ? ` · Etiqueta IA: ${ua.aiResult.unidad_etiqueta}` : '');
          document.getElementById('uaPreviewImg').src = ua.objectUrl;
          document.getElementById('uaPreviewModal').classList.remove('hidden');
        }
        return;
      }
      const rm = e.target.closest('[data-ua-remove]');
      if (!rm) return;
      const idx = state.unassigned.findIndex((x) => x.id === rm.dataset.uaRemove);
      if (idx !== -1) { URL.revokeObjectURL(state.unassigned[idx].objectUrl); state.unassigned.splice(idx, 1); renderUnassignedTray(); renderReadingsTable(); }
    });

    // Inspector
    document.getElementById('btnZoomIn').addEventListener('click', () => { state.inspectorZoom = Math.min(4, state.inspectorZoom + 0.25); applyPhotoTransform(); });
    document.getElementById('btnZoomOut').addEventListener('click', () => { state.inspectorZoom = Math.max(0.5, state.inspectorZoom - 0.25); applyPhotoTransform(); });
    document.getElementById('btnRotate').addEventListener('click', () => { state.inspectorRotate = (state.inspectorRotate + 90) % 360; applyPhotoTransform(); });
    document.getElementById('inspCurr').addEventListener('input', updateInspectorConsumption);
    document.getElementById('inspCurr').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveInspector(true); } });
    document.getElementById('btnInspSaveNext').addEventListener('click', () => saveInspector(true));
    document.getElementById('btnInspSave').addEventListener('click', () => saveInspector(false));
    document.getElementById('btnCopyResidentReply').addEventListener('click', copyResidentReply);
    document.getElementById('btnDownloadResidentPhoto').addEventListener('click', downloadResidentPhoto);
    document.getElementById('inspDuplicateBar').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dup-idx]'); if (!btn) return;
      const idx = Number(btn.dataset.dupIdx);
      const gal = state.photoGallery.get(state.inspectorKey) || [];
      if (!gal[idx]) return;
      document.getElementById('inspImg').src = gal[idx].url;
      document.querySelectorAll('#inspDuplicateBar .dup-btn').forEach((b, i) => b.classList.toggle('active', i === idx));
    });
    const navInsp = (delta) => {
      const list = getVisibleRows(); if (!list.length) return;
      const idx = list.findIndex((r) => normKey(r.unit) === state.inspectorKey);
      openInspector(list[idx === -1 ? 0 : (idx + delta + list.length) % list.length].unit);
    };
    document.getElementById('btnInspPrev').addEventListener('click', () => navInsp(-1));
    document.getElementById('btnInspNext').addEventListener('click', () => navInsp(1));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.getElementById('inspectorModal').classList.add('hidden');
        document.getElementById('uaPreviewModal').classList.add('hidden');
      }
    });
    document.getElementById('btnInspClearPhoto').addEventListener('click', () => {
      const row = state.rows.find((r) => normKey(r.unit) === state.inspectorKey); if (!row) return;
      const u = state.photoUrls.get(state.inspectorKey); if (u) URL.revokeObjectURL(u);
      state.photoUrls.delete(state.inspectorKey); state.photoFiles.delete(state.inspectorKey); state.photoGallery.delete(state.inspectorKey);
      row.currentReading = null; row.status = 'Pendiente'; row.method = ''; row.confidence = ''; row.notes = ''; row.photoName = ''; row.rawComplete = null;
      document.getElementById('inspectorModal').classList.add('hidden');
      renderReadingsTable(); renderExportSummary(); renderAuditTab(); scheduleSaveSession();
    });

    // Tab 3
    document.getElementById('btnExportKastorXlsx').addEventListener('click', () => exportKastor('xlsx'));
    document.getElementById('btnExportKastorCsv').addEventListener('click', () => exportKastor('csv'));
    document.getElementById('btnExportReport').addEventListener('click', exportReport);
    document.getElementById('btnPrintCommitteeReport').addEventListener('click', printCommitteeReport);
    document.getElementById('btnSyncSheets').addEventListener('click', syncToGoogleSheets);
    document.getElementById('btnCopyTsv').addEventListener('click', async () => {
      const header = ['Periodo', 'ID_Kastor', 'Unidad', 'Lectura_Anterior', 'Lectura_Actual', 'Consumo_m3', 'Estado', 'Metodo', 'Confianza', 'Serie', 'Observacion', 'Link_Foto'].join('\t');
      const lines = state.rows.map((r) => {
        const prev = parseReading(r.previousReading) ?? 0;
        const curr = r.currentReading !== null && r.currentReading !== '' ? parseReading(r.currentReading) : null;
        const cons = curr !== null ? Math.round((curr - prev) * 1000) / 1000 : null;
        return [state.period, r.kastorId, r.unit, formatCL(prev), curr !== null ? formatCL(curr) : '', cons !== null ? formatCL(cons) : '', r.status, r.method, r.confidence, r.serial, r.notes, r.photoLink || ''].join('\t');
      });
      await navigator.clipboard.writeText([header, ...lines].join('\n'));
      showToast('Tabla copiada para pegar en Google Sheets (Ctrl+V).', 'ok');
    });
    document.getElementById('topConsumersBody').addEventListener('click', (e) => { const c = e.target.closest('[data-top-unit]'); if (c) openInspector(c.dataset.topUnit); });

    // Tab 4: Historical Audit controls
    const hInput = document.getElementById('histFilesInput');
    document.getElementById('btnPickHistFiles').addEventListener('click', () => hInput.click());
    hInput.addEventListener('change', (e) => { if (e.target.files.length) handleHistoricalKastorFiles(e.target.files); e.target.value = ''; });
    bindDropzone(document.getElementById('histDropzone'), (files) => handleHistoricalKastorFiles(files));
    document.getElementById('btnAuditLoadSheets').addEventListener('click', loadSheetsHistoryAndUnits);
    document.getElementById('btnExportAuditXlsx').addEventListener('click', exportAuditExcel);
    document.getElementById('btnClearHist').addEventListener('click', () => {
      const comm = getActiveCommunity();
      if (!comm || !confirm('¿Limpiar el histórico local guardado para esta comunidad? (No afecta Google Sheets)')) return;
      state.unitHistory.clear();
      localStorage.removeItem(HIST_PREFIX + comm.id);
      recomputeAllStatuses(); renderReadingsTable(); renderAuditTab();
      showToast('Histórico local limpiado.', 'info');
    });
    document.getElementById('histLoadedPeriods').addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-del-period]');
      if (!delBtn) return;
      const targetP = delBtn.dataset.delPeriod;
      const comm = getActiveCommunity();
      state.unitHistory.forEach((list, uk) => {
        const filtered = list.filter((h) => h.period !== targetP);
        if (filtered.length) state.unitHistory.set(uk, filtered);
        else state.unitHistory.delete(uk);
      });
      if (comm) saveStoredHistory(comm.id);
      recomputeAllStatuses(); renderReadingsTable(); renderAuditTab();
      showToast(`Período histórico ${targetP} quitado.`, 'info');
    });
    document.querySelectorAll('[data-audit-filter]').forEach((pill) => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('[data-audit-filter]').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        state.auditFilter = pill.dataset.auditFilter;
        renderAuditTab();
      });
    });
    document.getElementById('auditSearchInput').addEventListener('input', renderAuditTab);
    document.getElementById('auditTableBody').addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-audit-unit]');
      if (tr) openInspector(tr.dataset.auditUnit);
    });
    ['gasInvoiceInput', 'hotWaterPctInput', 'prevM3PriceInput'].forEach((id) => {
      document.getElementById(id).addEventListener('input', () => {
        state.billing.gasInvoice = document.getElementById('gasInvoiceInput').value;
        state.billing.hotWaterPct = document.getElementById('hotWaterPctInput').value || 70;
        state.billing.prevM3Price = document.getElementById('prevM3PriceInput').value;
        renderCostSimulator(); scheduleSaveSession();
      });
    });
  }

  function bindDropzone(el, onFiles) {
    ['dragenter', 'dragover'].forEach((ev) => el.addEventListener(ev, (e) => { e.preventDefault(); el.classList.add('dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => el.addEventListener(ev, (e) => { e.preventDefault(); el.classList.remove('dragover'); }));
    el.addEventListener('drop', (e) => { if (e.dataTransfer?.files?.length) onFiles(e.dataTransfer.files); });
  }

  // ==================== BOOTSTRAP ====================
  document.addEventListener('DOMContentLoaded', () => {
    bindAuthGate();
    if (getSavedOwnerSession()) showAppShell();
  });
})();
