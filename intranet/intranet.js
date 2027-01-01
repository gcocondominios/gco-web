(function () {
  'use strict';

  const API_URL = 'https://script.google.com/macros/s/AKfycbw_hB2YcR0HZeOVRY_ss7egIQWqATVgZe3RtJXXvsY-ZvsYFVjUgInhJNN1I9EKYT0aTA/exec';
  const SESSION_KEY = 'gco_session_v1';
  const LOCAL_GEMELOS_KEY = 'gco_intranet_local_gemelos_v1';
  const LOCAL_BITACORA_KEY = 'gco_intranet_local_bitacora_v1';
  const PANEL_GCO_STORAGE_KEY = 'gco_panel_state_v2';
  const CF_COMMUNITIES_CACHE_KEY = 'gco_cf_communities_cache_v1';

  function clearSensitiveLocalStorage() {
    try {
      [SESSION_KEY, LOCAL_GEMELOS_KEY, LOCAL_BITACORA_KEY, PANEL_GCO_STORAGE_KEY, CF_COMMUNITIES_CACHE_KEY].forEach((k) => {
        localStorage.removeItem(k);
      });
      Object.keys(localStorage).forEach((k) => {
        if (k.indexOf('gco_cache_v1_') === 0) localStorage.removeItem(k);
      });
    } catch (e) {}
  }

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

  // Variación mensual oficial IPC Chile (INE / SII, %)
  const IPC_MENSUAL_CL = {
    '2022-01': 1.2, '2022-02': 0.3, '2022-03': 1.9, '2022-04': 1.4, '2022-05': 1.2, '2022-06': 0.9,
    '2022-07': 1.4, '2022-08': 1.2, '2022-09': 0.9, '2022-10': 0.5, '2022-11': 1.0, '2022-12': 0.3,
    '2023-01': 0.8, '2023-02': -0.1, '2023-03': 1.1, '2023-04': 0.3, '2023-05': 0.1, '2023-06': -0.2,
    '2023-07': 0.4, '2023-08': 0.1, '2023-09': 0.7, '2023-10': 0.4, '2023-11': 0.7, '2023-12': -0.5,
    '2024-01': 0.7, '2024-02': 0.6, '2024-03': 0.4, '2024-04': 0.5, '2024-05': 0.3, '2024-06': -0.1,
    '2024-07': 0.7, '2024-08': 0.3, '2024-09': 0.1, '2024-10': 1.0, '2024-11': 0.2, '2024-12': -0.2,
    '2025-01': 1.1, '2025-02': 0.4, '2025-03': 0.5, '2025-04': 0.2, '2025-05': 0.2, '2025-06': -0.4,
    '2025-07': 0.9, '2025-08': 0.0, '2025-09': 0.4, '2025-10': 0.0, '2025-11': 0.3, '2025-12': -0.2,
    '2026-01': 0.4, '2026-02': 0.0, '2026-03': 1.0, '2026-04': 1.3, '2026-05': 0.2, '2026-06': 0.0,
    '2026-07': 0.1, '2026-08': 0.6, '2026-09': 0.4, '2026-10': 0.5, '2026-11': 0.6,
  };

  const ASAMBLEA_SLIDE_CATALOG = [
    { id: 'portada', label: 'Portada y Ficha Ejecutiva del Edificio' },
    { id: 'orden', label: 'Tabla / Orden del Día' },
    { id: 'quorum', label: 'Calculadora de Quórum en Vivo por Derechos (Ley 21.442)' },
    { id: 'balance_gco', label: 'Balance de Gestión Operativa GCO' },
    { id: 'antes_despues', label: 'Antes vs. Después de GCO' },
    { id: 'estado_tecnico', label: 'Estado Técnico e Instalaciones Críticas' },
    { id: 'finanzas_ipc', label: 'Gasto Común Nominal vs. IPC, Recaudación y Mora' },
    { id: 'egresos_fondos', label: 'Estructura de Egresos, Servicios Básicos y Fondos' },
    { id: 'planos', label: 'Infraestructura por Pisos y Catastro de Planos' },
    { id: 'seguros', label: 'Póliza de Seguros y Garantías Constructivas' },
    { id: 'votaciones', label: 'Votaciones en Vivo por Prorrateo' },
    { id: 'acuerdos', label: 'Acuerdos y Próximos Pasos' },
  ];

  const state = {
    token: '',
    user: null,
    backendSupportsIntranet: true,
    adminSnapshot: null,
    gemelosById: {},
    bitacora: [],
    novedadesTurno: [],
    selectedId: '',
    selectedTower: 'ALL',
    selectedLevel: '',
    activeLayer: 'unidades',
    buildingViewMode: '3d',
    plan2dOverlayUrl: null,
    plan2dOverlayOpacity: 45,
    explode3d: 0,
    autoRotate3d: false,
    showSite3d: true,
    showMep3d: true,
    carteraCalView: 'upcoming',
    carteraCalMonth: new Date().toISOString().slice(0, 7),
    carteraCalEdif: 'ALL',
    carteraCalCat: 'ALL',
    bldCalMonth: new Date().toISOString().slice(0, 7),
    activeTab: 'edificio',
    planoSpecFilter: 'ALL',
    finPeriod: '',
    finMoraFilter: 'ALL',
    finChartMode: 'ipc',
    finChartRange: 'all',
    egrChartMode: 'yoy',
    egrYearFilter: 'ALL',
    medChartMode: 'seasonal',
    medAlertTab: 'trabados',
    medSelectedUnit: '',
    timelinePeriod: '',
    aguaTimelinePeriod: '__AVG__',
    aguaAnomaliasOnly: false,
    tour3dActive: false,
    timelineTimer: null,
    asambleaSlide: 0,
    quorumPresentMap: {},
    activeVoteId: '',
    mapStyle: 'gmaps',
    leafletMap: null,
    leafletBaseLayer: null,
    leafletLabelLayer: null,
    leafletMarkersLayer: null,
    leafletBounds: null,
    cfStatus: { connected: false, email: '', quota: null, writesStatus: 'unknown' },
    cfCommunities: loadLocalMap(CF_COMMUNITIES_CACHE_KEY, []),
    cfExcelByEdificio: {},
    lastCartolaMovimientos: [],
    lastCartolaEdificioId: '',
    concilSourceLabel: '',
    concilItems: [],
    concilUnits: [],
    concilBanks: [],
    concilLastLoadedDate: '',
    concilFilter: 'ALL',
    gcoControl: null,
    gcoControlDict: [],
    cfDiccionario: [],
    cfLogPagos: [],
    concilPendingSummary: {},
    concilCloudMeta: null,
    concilCloudLoading: false,
    concilLastFileName: '',
    concilNightlyEnabled: false,
    dirFilter: 'ALL',
    dirSearch: '',
    checkpointMonth: new Date().toISOString().slice(0, 7),
    preEmisionMonth: new Date().toISOString().slice(0, 7),
    aiChatHistory: {},
    botBridge: null,
    botBridgeLoading: false,
    botDirCache: {},
    botDirLoading: false,
  };

  const CARTERA_CHECKPOINT_ITEMS = [
    { key: 'emision_gc', label: 'Emisión GC' },
    { key: 'conciliacion', label: 'Conciliación' },
    { key: 'facturas', label: 'Facturas' },
    { key: 'previred', label: 'Previred' },
    { key: 'sueldos', label: 'Sueldos' },
    { key: 'serv_basicos', label: 'Serv. Básicos' },
    { key: 'rondas', label: 'Rondas' },
    { key: 'normativa', label: 'Normativa' },
    { key: 'lre_dt', label: 'LRE DT (15)' },
    { key: 'f30_1', label: 'F30-1 Contrat.' },
  ];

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

  function isTokenExpiredClient(token) {
    try {
      const parts = String(token || '').trim().split('.');
      if (parts.length !== 2 || !parts[0] || !parts[1]) return true;
      const b64 = parts[0].replace(/-/g, '+').replace(/_/g, '/');
      const pad = b64 + '==='.slice((b64.length + 3) % 4);
      const payload = JSON.parse(atob(pad));
      return !payload || !payload.exp || Date.now() >= Number(payload.exp);
    } catch (e) {
      return true;
    }
  }

  function isAuthErrorMsg(msg) {
    return /token de sesi|sesi[oó]n no v[aá]lida|tu sesi[oó]n expir|usuario inactivo|vuelve a iniciar sesi|inicia sesi[oó]n nuevamente/i.test(String(msg || ''));
  }

  function forceRelogin(reasonMsg) {
    clearSensitiveLocalStorage();
    state.token = '';
    state.user = null;
    $('app-shell').classList.add('hidden');
    $('view-login').classList.remove('hidden');
    const resumeBox = $('login-existing-session');
    if (resumeBox) resumeBox.classList.add('hidden');
    const errBox = $('login-error');
    if (errBox) {
      errBox.textContent = (reasonMsg ? (reasonMsg + ' — ') : '') + 'Por seguridad, vuelve a ingresar con tu correo y contraseña.';
      errBox.classList.remove('hidden');
    }
  }

  function isGgccRole() {
    return Boolean(state.user && norm(state.user.rol) === 'ggcc');
  }

  const MEDIDORES_OWNER_EMAILS = ['gco.condominios@gmail.com'];
  function isMedidoresOwner() {
    return Boolean(
      state.user &&
      norm(state.user.rol) === 'admin' &&
      MEDIDORES_OWNER_EMAILS.indexOf(norm(state.user.email)) !== -1
    );
  }

  function applyRolePermissionsUi() {
    const ggcc = isGgccRole();
    const medBtn = $('btn-open-medidores');
    if (medBtn) medBtn.classList.toggle('hidden', !isMedidoresOwner());
    const rolePill = $('role-ggcc-pill');
    if (rolePill) rolePill.classList.toggle('hidden', !ggcc);
    const hideIds = [
      'btn-cloud-backup', 'btn-cartera-backup', 'btn-briefing-cfg',
      'btn-new-gemelo', 'btn-import-seed', 'btn-cartera-audit',
      'btn-open-comunicados', 'btn-enter-asamblea-full', 'btn-bot-publish-aviso',
      'btn-export-audit-folder',
    ];
    hideIds.forEach((id) => {
      const el = $(id);
      if (el) el.classList.toggle('hidden', ggcc);
    });
    const restrictedTabs = ['planos', 'ficha', 'operacion', 'bitacora', 'asamblea', 'directorio'];
    document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
      const t = btn.getAttribute('data-tab');
      btn.classList.toggle('hidden', ggcc && restrictedTabs.indexOf(t) !== -1);
    });
  }

  function getSavedAdminSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const rol = parsed && parsed.user ? norm(parsed.user.rol) : '';
      if (parsed && parsed.token && (rol === 'admin' || rol === 'ggcc')) {
        if (isTokenExpiredClient(parsed.token)) {
          localStorage.removeItem(SESSION_KEY);
          return null;
        }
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

    let pendingFirstPassToken = '';
    const firstPassPanel = $('first-password-panel');
    const firstPassForm = $('first-password-form');
    const firstPassErr = $('first-pass-error');
    const firstPassCancel = $('btn-first-pass-cancel');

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
        const loginRol = res.user ? norm(res.user.rol) : '';
        if (!res.user || (loginRol !== 'admin' && loginRol !== 'ggcc')) {
          throw new Error('Acceso denegado: la Intranet es exclusiva para roles Admin y GGCC.');
        }
        if (res.requirePasswordChange && firstPassPanel) {
          pendingFirstPassToken = res.token;
          $('login-form').classList.add('hidden');
          const rToggle = document.querySelector('.login-reset-toggle');
          if (rToggle) rToggle.classList.add('hidden');
          if ($('login-existing-session')) $('login-existing-session').classList.add('hidden');
          firstPassPanel.classList.remove('hidden');
          if (firstPassErr) firstPassErr.classList.add('hidden');
          if ($('first-pass-new')) $('first-pass-new').focus();
          return;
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

    if (firstPassCancel && firstPassPanel) {
      firstPassCancel.addEventListener('click', () => {
        pendingFirstPassToken = '';
        firstPassPanel.classList.add('hidden');
        $('login-form').classList.remove('hidden');
        const rToggle = document.querySelector('.login-reset-toggle');
        if (rToggle) rToggle.classList.remove('hidden');
      });
    }

    if (firstPassForm) {
      firstPassForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        if (firstPassErr) firstPassErr.classList.add('hidden');
        const p1 = ($('first-pass-new') && $('first-pass-new').value) || '';
        const p2 = ($('first-pass-confirm') && $('first-pass-confirm').value) || '';
        if (p1.length < 6) {
          if (firstPassErr) { firstPassErr.textContent = 'La contraseña debe tener al menos 6 caracteres.'; firstPassErr.classList.remove('hidden'); }
          return;
        }
        if (p1 !== p2) {
          if (firstPassErr) { firstPassErr.textContent = 'Las contraseñas no coinciden.'; firstPassErr.classList.remove('hidden'); }
          return;
        }
        const btn = $('btn-first-pass-submit');
        if (btn) { btn.disabled = true; btn.textContent = 'Guardando...'; }
        try {
          const res = await apiPost({ action: 'completeFirstPassword', token: pendingFirstPassToken, newPassword: p1 });
          if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo actualizar la contraseña.');
          pendingFirstPassToken = '';
          firstPassPanel.classList.add('hidden');
          $('login-form').classList.remove('hidden');
          const rToggle = document.querySelector('.login-reset-toggle');
          if (rToggle) rToggle.classList.remove('hidden');
          state.token = res.token;
          state.user = res.user;
          localStorage.setItem(SESSION_KEY, JSON.stringify({ token: res.token, user: res.user }));
          enterShell();
        } catch (err) {
          if (firstPassErr) { firstPassErr.textContent = err.message || 'Error guardando contraseña.'; firstPassErr.classList.remove('hidden'); }
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = 'Guardar contraseña e ingresar'; }
        }
      });
    }

    const btnToggleReset = $('btn-toggle-reset');
    const resetPanel = $('reset-panel');
    const resetFeedback = $('reset-feedback');
    const resetStepConfirm = $('reset-step-confirm');
    const showResetMsg = (msg, isOk) => {
      if (!resetFeedback) return;
      resetFeedback.textContent = msg;
      resetFeedback.className = isOk ? 'alert-success' : 'alert-error';
      resetFeedback.classList.remove('hidden');
    };
    if (btnToggleReset && resetPanel) {
      btnToggleReset.addEventListener('click', () => {
        const opening = resetPanel.classList.contains('hidden');
        resetPanel.classList.toggle('hidden', !opening);
        if (opening) {
          const typed = $('login-email') ? $('login-email').value.trim() : '';
          if (typed && $('reset-email') && !$('reset-email').value.trim()) $('reset-email').value = typed;
          if (resetFeedback) resetFeedback.classList.add('hidden');
        }
      });
    }
    if ($('btn-cancel-reset') && resetPanel) {
      $('btn-cancel-reset').addEventListener('click', () => {
        resetPanel.classList.add('hidden');
      });
    }
    if ($('btn-have-reset-code') && resetStepConfirm) {
      $('btn-have-reset-code').addEventListener('click', () => {
        resetStepConfirm.classList.remove('hidden');
      });
    }
    if ($('btn-send-reset-code')) {
      $('btn-send-reset-code').addEventListener('click', async () => {
        const email = $('reset-email') ? $('reset-email').value.trim() : '';
        if (!email) {
          showResetMsg('Ingresa tu correo de administrador primero.', false);
          return;
        }
        const btn = $('btn-send-reset-code');
        btn.disabled = true;
        btn.textContent = 'Enviando...';
        try {
          const res = await apiPost({ action: 'requestPasswordReset', email: email });
          if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo enviar el código.');
          if (resetStepConfirm) resetStepConfirm.classList.remove('hidden');
          showResetMsg(res.message || 'Código enviado. Revisa tu bandeja de correo o Spam.', true);
        } catch (err) {
          showResetMsg(err.message || 'Error al solicitar el código.', false);
        } finally {
          btn.disabled = false;
          btn.textContent = 'Enviar código de 6 dígitos';
        }
      });
    }
    if ($('btn-confirm-reset')) {
      $('btn-confirm-reset').addEventListener('click', async () => {
        const email = $('reset-email') ? $('reset-email').value.trim() : '';
        const code = $('reset-code') ? $('reset-code').value.trim() : '';
        const newPassword = $('reset-new-password') ? $('reset-new-password').value : '';
        if (!email || !code || newPassword.length < 6) {
          showResetMsg('Completa tu correo, el código de 6 dígitos y una clave de al menos 6 caracteres.', false);
          return;
        }
        const btn = $('btn-confirm-reset');
        btn.disabled = true;
        btn.textContent = 'Guardando...';
        try {
          const res = await apiPost({
            action: 'confirmPasswordReset',
            email: email,
            code: code,
            newPassword: newPassword,
          });
          if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo actualizar la contraseña.');
          if ($('login-email')) $('login-email').value = email;
          if ($('login-password')) $('login-password').value = '';
          if (resetPanel) resetPanel.classList.add('hidden');
          const errBox = $('login-error');
          if (errBox) {
            errBox.textContent = 'Contraseña guardada. Ya puedes ingresar con tu correo y tu nueva clave.';
            errBox.className = 'alert-success';
            errBox.classList.remove('hidden');
          }
        } catch (err) {
          showResetMsg(err.message || 'Error al confirmar el código.', false);
        } finally {
          btn.disabled = false;
          btn.textContent = 'Guardar nueva contraseña';
        }
      });
    }
  }

  async function enterShell() {
    $('view-login').classList.add('hidden');
    $('app-shell').classList.remove('hidden');
    applyRolePermissionsUi();
    const urlParams = new URLSearchParams(window.location.search || '');
    const deepEdif = String(urlParams.get('edificio') || '').trim();
    const deepTab = String(urlParams.get('tab') || '').trim();
    await loadAllData();
    if (deepEdif && !state.selectedId) {
      const matchedKey = Object.keys(state.gemelosById).find((k) => norm(k) === norm(deepEdif));
      if (matchedKey) openBuilding(matchedKey);
    }
    if (deepTab && state.selectedId) {
      const tabBtn = document.querySelector('.tab-btn[data-tab="' + deepTab + '"]');
      if (tabBtn) tabBtn.click();
    }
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
        state.novedadesTurno = res.novedadesTurno || [];
        state.cfDiccionario = res.cfDiccionario || [];
        state.cfLogPagos = res.cfLogPagos || [];
        state.concilPendingSummary = res.concilPendingSummary || {};
        state.concilNightlyEnabled = Boolean(res.concilNightlyEnabled);
        loadControlStateFromResponse(res.gcoControl);
        showBanner('', false);
      } else {
        const msg1 = (res && res.error) || 'Fallback adminData';
        if (isAuthErrorMsg(msg1)) {
          forceRelogin(msg1);
          return;
        }
        throw new Error(msg1);
      }
    } catch (e) {
      if (isAuthErrorMsg(e && e.message)) {
        forceRelogin(e.message);
        return;
      }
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
        state.cfDiccionario = [];
        state.cfLogPagos = [];
        state.concilPendingSummary = {};
        loadControlStateFromResponse(null);
        showBanner(
          'Conectado en vivo con GCO App (adminData). Para sincronizar Gemelos Digitales, Drive y puente Supabase en Google Sheets, actualiza backend/Code.gs en Apps Script.',
          false
        );
      } catch (err2) {
        if (isAuthErrorMsg(err2 && err2.message)) {
          forceRelogin(err2.message);
          return;
        }
        showBanner('Error cargando sesión: ' + err2.message, false);
        return;
      }
    }

    ensureBaseCommunitiesFromSnapshot();
    applyRolePermissionsUi();
    populateQuickSelector();
    renderEcosystemBar();
    renderCartera();
    loadCfStatus();
    if (state.backendSupportsIntranet) {
      loadBotBridgeSummary();
    }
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
      if (prof.plataformaFinanciera && g.fichaLegal && !g.fichaLegal.plataformaFinanciera) {
        g.fichaLegal.plataformaFinanciera = String(prof.plataformaFinanciera).trim();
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
        if (prof.plataformaFinanciera && g.fichaLegal && !g.fichaLegal.plataformaFinanciera) {
          g.fichaLegal.plataformaFinanciera = String(prof.plataformaFinanciera).trim();
        }
      }
    });
  }

  function getBuildingPlatform(g) {
    if (!g) return 'ComunidadFeliz';
    const fromFicha = g.fichaLegal && g.fichaLegal.plataformaFinanciera;
    if (fromFicha) return String(fromFicha).trim();
    const comList = (state.adminSnapshot && Array.isArray(state.adminSnapshot.comunidades)) ? state.adminSnapshot.comunidades : [];
    const prof = comList.find((c) => norm(c.edificioId) === norm(g.edificioId));
    return String((prof && prof.plataformaFinanciera) || 'ComunidadFeliz').trim();
  }

  function isNonCfPlatform(g) {
    const p = norm(getBuildingPlatform(g));
    return Boolean(p && /kastor|tcel|edifito|otra/.test(p) && p.indexOf('comunidadfeliz') === -1 && p.indexOf('comunidad feliz') === -1);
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
        fechaInicioGco: '',
        totalUnidadesQuorum: 0,
        ordenDelDia: [
          '1. Verificación de quórum',
          '2. Estado técnico e instalaciones críticas',
          '3. Planos, seguros y cumplimiento normativo',
          '4. Presupuesto y acuerdos',
        ],
        proximosPasos: [],
        slidesConfig: [],
        votaciones: [],
        eventosFinancieros: [],
      },
    };
  }

  function copyTextSafe(txt, okMsg) {
    const text = String(txt || '');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => alert(okMsg || 'Copiado al portapapeles.'))
        .catch(() => openModal('📋 Copiar texto', '<p class="muted-text">Copia manualmente (Ctrl+C):</p><textarea rows="12" style="width:100%;">' + esc(text) + '</textarea>'));
    } else {
      openModal('📋 Copiar texto', '<p class="muted-text">Copia manualmente (Ctrl+C):</p><textarea rows="12" style="width:100%;">' + esc(text) + '</textarea>');
    }
  }

  function getCommunityList() {
    const snap = state.adminSnapshot || {};
    const ccRows = (snap.controlCenter && (snap.controlCenter.porComunidad || snap.controlCenter.comunidades)) || [];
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
        '1) <strong>Automático en este navegador:</strong> si existen datos locales previos de GCO Control en este navegador, la Intranet ya lee su estado y diccionario automáticamente.<br>' +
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
    renderCarteraSemaforo60s();
    renderCarteraPriorityQueue();
    renderCarteraBenchmark();
    renderCarteraCalendar();
    initOrUpdateMap(items);
    renderCommunitiesList();
    renderCarteraCheckpoints();
  }

  function buildCarteraBenchmarkRows() {
    const items = getCommunityList();
    return items.map((it) => {
      const g = it.gemelo;
      const f = g.fichaLegal || {};
      const fin = g.finanzasGC || {};
      const finMeses = Array.isArray(fin.meses) ? fin.meses : [];
      const lastFinPer = pickDefaultFinPeriod(finMeses);
      const lastFin = finMeses.find((m) => m.periodo === lastFinPer) || (finMeses.length ? finMeses[finMeses.length - 1] : null);
      const unitsCount = Number(f.totalUnidades || (Array.isArray(fin.unidades) ? fin.unidades.length : 0) || (g.nivelesUnidades || []).reduce((a, n) => a + ((n.unidades || []).length), 0));
      const mora3Plus = lastFin ? Number(lastFin.unidadesMora3Plus || 0) : 0;
      const cSum = getConcilCloudSummary(it.id);
      const concilPend = cSum ? Number(cSum.pendientesCount || 0) : 0;
      const concilMonto = cSum ? Number(cSum.pendientesMonto || 0) : 0;
      const equipos = getEquiposForBuilding(it.id);
      const eqOk = equipos.filter((e) => e.semaforo && e.semaforo.color === 'verde').length;
      const leyItems = (g.emergenciasChecklist && g.emergenciasChecklist.ley21442) || DEFAULT_LEY_ITEMS;
      const leyPct = Math.round((leyItems.filter((x) => x.estado === 'Cumple').length / Math.max(1, leyItems.length)) * 100);
      const evs = collectBuildingCalendarEvents(g, state.carteraCalMonth)
        .filter((e) => e.diasRestantes !== null)
        .sort((a, b) => a.diasRestantes - b.diasRestantes);
      const nextEv = evs[0] || null;
      const archs = (g.planos && Array.isArray(g.planos.archivos)) ? g.planos.archivos : [];
      const planosReales = archs.filter((a) => a.tipo !== 'plano_generico_2d').length;
      const hasGeneric = archs.some((a) => a.tipo === 'plano_generico_2d');
      return {
        edificioId: it.id,
        nombre: g.nombre || it.id,
        plataforma: f.plataformaFinanciera || 'ComunidadFeliz',
        unidades: unitsCount,
        mora3Plus,
        concilPend,
        concilMonto,
        eqOk,
        eqTot: equipos.length,
        leyPct,
        proxVencTxt: nextEv ? (nextEv.fechaIso + ' · ' + nextEv.titulo.slice(0, 34)) : '--',
        proxVencDays: nextEv ? nextEv.diasRestantes : null,
        planosTxt: planosReales > 0 ? (planosReales + ' PDF(s)') : (hasGeneric ? 'Esquema 2D/3D' : 'Pendiente'),
        gemelo: g,
      };
    });
  }

  function renderCarteraBenchmark() {
    const wrap = $('cartera-benchmark-wrap');
    if (!wrap) return;
    const rows = buildCarteraBenchmarkRows();
    if (!rows.length) {
      wrap.innerHTML = '<p class="muted-text">Sin comunidades cargadas aún.</p>';
      return;
    }
    let html =
      '<table class="fin-table"><thead><tr>' +
        '<th>Comunidad</th><th>Plataforma</th><th>Unid.</th><th>Mora 3+m</th><th>Concil. Nube</th><th>Equipos OK</th><th>Ley 21.442</th><th>Planos</th><th>Próximo Hito</th><th>Acción</th>' +
      '</tr></thead><tbody>';
    rows.forEach((r) => {
      const moraBadge = r.mora3Plus > 0 ? 'badge-crit' : 'badge-pill';
      const concilBadge = r.concilPend > 0 ? 'badge-warn' : 'badge-pill';
      const leyBadge = r.leyPct >= 80 ? 'badge-pill' : (r.leyPct >= 50 ? 'badge-warn' : 'badge-crit');
      const vencColor = (r.proxVencDays !== null && r.proxVencDays < 0) ? 'color:#FCA5A5;' : ((r.proxVencDays !== null && r.proxVencDays <= 45) ? 'color:#FDE68A;' : '');
      html += '<tr>' +
        '<td><strong>' + esc(r.nombre) + '</strong><div class="muted-text" style="font-size:0.72rem;">' + esc(r.edificioId) + '</div></td>' +
        '<td><span class="badge-pill badge-blue">' + esc(r.plataforma) + '</span></td>' +
        '<td>' + r.unidades + '</td>' +
        '<td><span class="badge-pill ' + moraBadge + '">' + r.mora3Plus + '</span></td>' +
        '<td><span class="badge-pill ' + concilBadge + '">' + (r.concilPend ? (r.concilPend + ' · ' + fmtClp(r.concilMonto)) : 'Al día') + '</span></td>' +
        '<td>' + r.eqOk + ' / ' + r.eqTot + '</td>' +
        '<td><span class="badge-pill ' + leyBadge + '">' + r.leyPct + '%</span></td>' +
        '<td style="font-size:0.78rem;">' + esc(r.planosTxt) + '</td>' +
        '<td style="font-size:0.77rem;max-width:220px;white-space:normal;' + vencColor + '">' + esc(r.proxVencTxt) + '</td>' +
        '<td><div class="row-actions" style="gap:4px;"><button type="button" class="btn-ghost btn-sm bmk-open" data-bmk-id="' + esc(r.edificioId) + '">Abrir</button><button type="button" class="btn-ghost btn-sm bmk-pdf" data-bmk-id="' + esc(r.edificioId) + '" title="Informe Comité PDF">📑</button></div></td>' +
      '</tr>';
    });
    html += '</tbody></table>';
    wrap.innerHTML = html;
    wrap.querySelectorAll('.bmk-open').forEach((b) => {
      b.onclick = () => openBuilding(b.getAttribute('data-bmk-id'));
    });
    wrap.querySelectorAll('.bmk-pdf').forEach((b) => {
      b.onclick = () => {
        const it = getCommunityList().find((x) => x.id === b.getAttribute('data-bmk-id'));
        if (it && it.gemelo) exportCommitteeExecutivePdf(it.gemelo);
      };
    });
  }

  function exportCarteraBenchmarkCsv() {
    const rows = buildCarteraBenchmarkRows();
    const hdr = ['Edificio_ID', 'Nombre', 'Plataforma', 'Unidades', 'Mora_3Plus', 'Concil_Pendientes', 'Concil_Monto_CLP', 'Equipos_OK', 'Equipos_Total', 'Ley_21442_Pct', 'Planos', 'Proximo_Hito'];
    const csvEsc = (v) => '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"';
    const lines = [hdr.map(csvEsc).join(';')];
    rows.forEach((r) => {
      lines.push([r.edificioId, r.nombre, r.plataforma, r.unidades, r.mora3Plus, r.concilPend, r.concilMonto, r.eqOk, r.eqTot, r.leyPct, r.planosTxt, r.proxVencTxt].map(csvEsc).join(';'));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'GCO_Resumen_Cartera_' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderCarteraSemaforo60s() {
    const wrap = $('cartera-semaforo-60s');
    if (!wrap) return;
    const items = getCommunityList();
    const snap = state.adminSnapshot || {};
    const cc = snap.controlCenter || {};

    // 1. Conciliación Pendiente (Nube)
    let concilTot = 0;
    let concilMonto = 0;
    let concilEds = 0;
    let worstEdId = '';
    let worstEdCount = 0;
    items.forEach((it) => {
      const sum = getConcilCloudSummary(it.id);
      const cnt = sum ? Number(sum.pendientesCount || 0) : 0;
      if (cnt > 0) {
        concilTot += cnt;
        concilMonto += Number(sum.pendientesMonto || 0);
        concilEds++;
        if (cnt > worstEdCount) { worstEdCount = cnt; worstEdId = it.id; }
      }
    });
    const concilSev = concilTot === 0 ? 'ok' : (concilTot >= 80 ? 'crit' : 'warn');

    // 2. Vencimientos & Preavisos (<90d / Gas 5m)
    const calEvents = typeof collectPortfolioCalendarEvents === 'function'
      ? collectPortfolioCalendarEvents(state.carteraCalMonth)
      : [];
    const due90 = calEvents.filter((e) => e.sev === 'crit' || e.sev === 'gas' || (e.diasRestantes !== null && e.diasRestantes <= 90));
    const dueCrit = due90.filter((e) => e.sev === 'crit').length;
    const dueSev = dueCrit > 0 ? 'crit' : (due90.length > 0 ? 'warn' : 'ok');

    // 3. Operación & Equipos Críticos
    const atrasadas = Number(cc.mantencionesAtrasadas || 0);
    const tickets = Number(cc.ticketsPendientes || (snap.tickets ? snap.tickets.filter((t) => norm(t.estado) !== 'resuelto').length : 0));
    const cortes = (snap.cortes || []).filter((c) => norm(c.estado) !== 'resuelto' && norm(c.estado) !== 'cerrado').length;
    const opsTot = atrasadas + tickets + cortes;
    const opsSev = (cortes > 0 || atrasadas > 0) ? 'crit' : (tickets > 0 ? 'warn' : 'ok');

    // 4. Acuerdos Comité Vencidos / <= 14 días
    const acuerdosAlert = (snap.acuerdos || []).filter((a) => {
      const est = norm(a.estado);
      if (est.indexOf('cumpl') !== -1 || est.indexOf('cerrad') !== -1 || est.indexOf('ok') !== -1) return false;
      const iso = parseAnyDateIso(a.fechaComprometida);
      if (!iso) return true;
      const d = diffDaysFromToday(iso);
      return d !== null && d <= 14;
    });
    const acVenc = acuerdosAlert.filter((a) => {
      const iso = parseAnyDateIso(a.fechaComprometida);
      const d = iso ? diffDaysFromToday(iso) : null;
      return d !== null && d < 0;
    }).length;
    const acSev = acVenc > 0 ? 'crit' : (acuerdosAlert.length > 0 ? 'warn' : 'ok');

    wrap.innerHTML =
      '<button type="button" class="sem60-card sem60-' + concilSev + '" id="sem60-btn-concil">' +
        '<div class="sem60-head"><span>🏦 Conciliación Nube</span><span>' + (concilSev === 'ok' ? '🟢' : (concilSev === 'warn' ? '🟡' : '🔴')) + '</span></div>' +
        '<div class="sem60-val">' + (concilTot ? (concilTot + ' pend.') : 'Al día') + '</div>' +
        '<div class="sem60-sub">' + (concilTot ? (concilEds + ' comun. · ' + fmtClp(concilMonto)) : '0 pagos pendientes') + '</div>' +
      '</button>' +
      '<button type="button" class="sem60-card sem60-' + dueSev + '" id="sem60-btn-cal">' +
        '<div class="sem60-head"><span>⏰ Vencimientos &amp; Preavisos</span><span>' + (dueSev === 'ok' ? '🟢' : (dueSev === 'warn' ? '🟡' : '🔴')) + '</span></div>' +
        '<div class="sem60-val">' + (due90.length ? (due90.length + ' hitos') : 'OK') + '</div>' +
        '<div class="sem60-sub">' + (dueCrit ? (dueCrit + ' vencido(s) · Gas 5m / ≤90d') : '≤90 días / ventana Gas 5m') + '</div>' +
      '</button>' +
      '<button type="button" class="sem60-card sem60-' + opsSev + '" id="sem60-btn-ops">' +
        '<div class="sem60-head"><span>⚙️ Operación &amp; Equipos</span><span>' + (opsSev === 'ok' ? '🟢' : (opsSev === 'warn' ? '🟡' : '🔴')) + '</span></div>' +
        '<div class="sem60-val">' + (opsTot ? (opsTot + ' activos') : 'Al día') + '</div>' +
        '<div class="sem60-sub">' + atrasadas + ' atras. · ' + tickets + ' tickets · ' + cortes + ' cortes</div>' +
      '</button>' +
      '<button type="button" class="sem60-card sem60-' + acSev + '" id="sem60-btn-acuerdos">' +
        '<div class="sem60-head"><span>🤝 Acuerdos Comité</span><span>' + (acSev === 'ok' ? '🟢' : (acSev === 'warn' ? '🟡' : '🔴')) + '</span></div>' +
        '<div class="sem60-val">' + (acuerdosAlert.length ? (acuerdosAlert.length + ' pend.') : 'Al día') + '</div>' +
        '<div class="sem60-sub">' + (acVenc ? (acVenc + ' vencido(s) · resto ≤14d') : 'Abiertos o por vencer ≤14d') + '</div>' +
      '</button>';

    const bc = $('sem60-btn-concil');
    if (bc) {
      bc.onclick = () => {
        if (worstEdId) {
          openBuilding(worstEdId);
          state.activeTab = 'conciliacion';
          document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tab') === 'conciliacion'));
          document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('hidden', p.id !== 'tab-conciliacion'));
          renderTabConciliacion();
          maybeAutoLoadCloudConcilInbox(getCurrentGemelo());
        } else {
          const el = $('cartera-priority-panel');
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };
    }
    const bcal = $('sem60-btn-cal');
    if (bcal) bcal.onclick = () => { const el = $('cartera-cal-list'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    const bops = $('sem60-btn-ops');
    if (bops) bops.onclick = () => { const el = $('cartera-priority-panel'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    const bac = $('sem60-btn-acuerdos');
    if (bac) {
      bac.onclick = () => {
        const bodyHtml = acuerdosAlert.length === 0
          ? '<p class="muted-text">No hay acuerdos vencidos ni próximos en 14 días.</p>'
          : acuerdosAlert.map((a) => {
              const iso = parseAnyDateIso(a.fechaComprometida);
              const d = iso ? diffDaysFromToday(iso) : null;
              const badge = d !== null && d < 0 ? 'badge-crit' : 'badge-warn';
              return '<div class="contrato-row ' + (d !== null && d < 0 ? 'contrato-crit' : 'contrato-warn') + '">' +
                '<div class="row-actions" style="justify-content:space-between;"><strong>' + esc(a.edificioId || '') + ' · ' + esc(a.materia || 'Acuerdo') + '</strong><span class="badge-pill ' + badge + '">' + esc(a.fechaComprometida || 'Sin fecha') + '</span></div>' +
                '<div style="font-size:0.82rem;margin:4px 0;">' + esc(a.acuerdo || '') + '</div>' +
                '<div class="row-actions" style="justify-content:space-between;"><span class="muted-text" style="font-size:0.75rem;">Resp.: ' + esc(a.responsable || '--') + ' · ' + esc(a.estado || 'Pendiente') + '</span>' +
                (a.edificioId ? '<button type="button" class="btn-ghost btn-sm sem60-go-ed" data-go-ed="' + esc(a.edificioId) + '">Abrir ↗</button>' : '') + '</div>' +
              '</div>';
            }).join('');
        openModal('🤝 Acuerdos de Comité Pendientes / ≤14 días', '<div style="max-height:60vh;overflow-y:auto;">' + bodyHtml + '</div>');
        document.querySelectorAll('.sem60-go-ed').forEach((btn) => {
          btn.onclick = () => { closeModal(); openBuilding(btn.getAttribute('data-go-ed')); };
        });
      };
    }
  }

  function isInmobiliariaUnitIntranet(g, finUnit) {
    if (!finUnit) return false;
    const uk = extractUnitFinKey(finUnit.unidad);
    const dictHit = (state.cfDiccionario || []).some((d) =>
      norm(d.edificioId) === norm(g && g.edificioId) &&
      extractUnitFinKey(d.unidad) === uk &&
      /inmobiliaria|constructora/i.test(String(d.clave || ''))
    );
    const uTxt = String(finUnit.unidad || '');
    return dictHit || /inmobiliaria|constructora/i.test(uTxt);
  }

  function renderCarteraPriorityQueue() {
    const wrap = $('cartera-priority-list');
    if (!wrap) return;
    const items = getCommunityList();
    const snap = state.adminSnapshot || {};
    const rows = [];
    const nowMs = Date.now();
    const hace48h = nowMs - 48 * 3600000;
    const hace30d = nowMs - 30 * 86400000;
    const limit7d = nowMs + 7 * 86400000;
    const curMonth = new Date().toISOString().slice(0, 7);

    items.forEach((it) => {
      const g = it.gemelo;
      const edId = it.id;
      const edName = g.nombre || edId;
      const eqs = (snap.equipos || []).filter((e) => norm(e.edificioId) === norm(edId));
      const rojos = eqs.filter((e) => e.semaforo && e.semaforo.color === 'rojo');
      if (rojos.length > 0) {
        rows.push({
          sev: 'crit',
          edId,
          tab: 'operacion',
          badge: '🔴 ' + rojos.length + ' Equipo(s) Rojo',
          txt: edName + ': ' + rojos.slice(0, 2).map((r) => r.nombre).join(', ') + (rojos.length > 2 ? '…' : ''),
          cta: 'Ver Operación →',
        });
      }

      const docsCrit = (snap.documentos || []).filter((d) => {
        const lead = Number(d.leadDays || getEventLeadDays(d.categoria, d.titulo));
        return norm(d.edificioId) === norm(edId) && d.diasRestantes !== null && d.diasRestantes <= lead;
      });
      if (docsCrit.length > 0) {
        const gasNotice = docsCrit.find((d) => d.esGas || isGasItem(d.categoria, d.titulo));
        rows.push({
          sev: docsCrit.some((d) => d.diasRestantes < 0) ? 'crit' : 'warn',
          edId,
          tab: 'calendario',
          badge: gasNotice ? ('🔥 Gas ≥5m (' + docsCrit.length + ')') : ('📄 ' + docsCrit.length + ' Doc(s) Próx.'),
          txt: edName + ': ' + (gasNotice ? (gasNotice.titulo + ' (vence ' + (gasNotice.fechaVencimiento || '--') + ' · iniciar >=5m para 4 años)') : (docsCrit[0].titulo + ' (' + (docsCrit[0].fechaVencimiento || '--') + ')')),
          cta: 'Ver Calendario →',
        });
      }

      const openTk = (snap.tickets || []).filter((t) => norm(t.edificioId) === norm(edId) && norm(t.estado) !== 'resuelto');
      const oldTk = openTk.filter((t) => { const ms = Date.parse(String(t.fecha || '').slice(0, 10)); return !isNaN(ms) && ms < hace48h; });
      const openOt = (snap.ordenes || []).filter((o) => norm(o.edificioId) === norm(edId) && norm(o.estado) !== 'completada');
      const oldOt = openOt.filter((o) => { const ms = Date.parse(String(o.fecha || '').slice(0, 10)); return !isNaN(ms) && ms < hace30d; });
      if (oldTk.length > 0 || openOt.length > 0) {
        rows.push({
          sev: (oldOt.length > 0 || oldTk.length >= 3) ? 'warn' : 'info',
          edId,
          tab: 'operacion',
          badge: '🔧 ' + openOt.length + ' OTs / ' + openTk.length + ' Tks',
          txt: edName + ': ' + (oldOt.length > 0 ? oldOt.length + ' OT >30d · ' : '') + (oldTk.length > 0 ? oldTk.length + ' ticket(s) >48h' : 'Seguimiento operativo'),
          cta: 'Ir a Triaje →',
        });
      }

      const fin = g.finanzasGC;
      if (fin && Array.isArray(fin.meses) && fin.meses.length > 0 && Array.isArray(fin.unidades)) {
        const lastPer = fin.meses[fin.meses.length - 1].periodo;
        const baselines = buildCommunityGGCCBaselinesIntranet(g, lastPer);
        const cortes = fin.unidades.filter((u) => evaluateUnitLegalStatusIntranet(g, u, lastPer, baselines).cumpleCorteLegal);
        if (cortes.length > 0) {
          rows.push({
            sev: 'crit',
            edId,
            tab: 'finanzas',
            badge: '⚖️ ' + cortes.length + ' Corte Legal',
            txt: edName + ': Unidades con ≥3 GGCC reales habilitadas para corte/convenio (' + cortes.slice(0, 3).map((c) => c.unidad).join(', ') + ')',
            cta: 'Gestionar Mora →',
          });
        }
      }

      const convsDue = ((g.emergenciasChecklist && g.emergenciasChecklist.convenios) || []).filter((c) => {
        if (norm(c.estado) !== 'vigente' || !c.proximoVencimiento) return false;
        const ms = Date.parse(c.proximoVencimiento + 'T00:00:00');
        return !isNaN(ms) && ms <= limit7d;
      });
      if (convsDue.length > 0) {
        rows.push({
          sev: 'warn',
          edId,
          tab: 'finanzas',
          badge: '🤝 ' + convsDue.length + ' Cuota Convenio',
          txt: edName + ': Unidad ' + convsDue[0].unidad + ' vence ' + convsDue[0].proximoVencimiento,
          cta: 'Ver Convenios →',
        });
      }

      const sumConc = getConcilCloudSummary(edId);
      if (sumConc && Number(sumConc.pendientesCount || 0) > 0) {
        rows.push({
          sev: 'warn',
          edId,
          tab: 'conciliacion',
          badge: '🏦 ' + sumConc.pendientesCount + ' por conciliar',
          txt: edName + ': ' + Number(sumConc.segurosCount || 0) + ' 🟢 Doble Candado · ' + fmtClp(sumConc.totalPendienteClp || 0) + ' pendientes (' + (sumConc.fuenteCartola || 'Cartola') + ')',
          cta: 'Abrir Bandeja →',
        });
      }

      const chkMap = (g.emergenciasChecklist && g.emergenciasChecklist.checkpointsMensuales && g.emergenciasChecklist.checkpointsMensuales[curMonth]) || {};
      const doneChk = CARTERA_CHECKPOINT_ITEMS.filter((c) => chkMap[c.key] === 'OK').length;
      if (doneChk < CARTERA_CHECKPOINT_ITEMS.length) {
        rows.push({
          sev: 'info',
          edId,
          tab: 'conciliacion',
          badge: '📋 ' + doneChk + '/' + CARTERA_CHECKPOINT_ITEMS.length + ' Hitos ' + curMonth,
          txt: edName + ': Pendientes hitos administrativos del mes',
          cta: 'Abrir Conciliación →',
        });
      }
    });

    const sevOrder = { crit: 0, warn: 1, info: 2 };
    rows.sort((a, b) => (sevOrder[a.sev] ?? 2) - (sevOrder[b.sev] ?? 2));

    if (rows.length === 0) {
      wrap.innerHTML = '<div class="ops-row"><span class="badge-pill">✓ Todo al día</span> No hay equipos atrasados, documentos críticos ni cortes pendientes en la cartera.</div>';
      return;
    }

    wrap.innerHTML = rows.slice(0, 14).map((r, idx) => (
      '<div class="priority-row sev-' + r.sev + '">' +
        '<div><span class="badge-pill ' + (r.sev === 'crit' ? 'badge-crit' : (r.sev === 'warn' ? 'badge-warn' : 'badge-blue')) + '">' + esc(r.badge) + '</span> <strong>' + esc(r.txt) + '</strong></div>' +
        '<button type="button" class="btn-ghost btn-sm prio-jump-btn" data-pidx="' + idx + '">' + esc(r.cta) + '</button>' +
      '</div>'
    )).join('');

    wrap.querySelectorAll('.prio-jump-btn').forEach((b) => {
      b.onclick = () => {
        const r = rows[Number(b.getAttribute('data-pidx'))];
        if (!r) return;
        openBuilding(r.edId);
        const tb = document.querySelector('.tab-btn[data-tab="' + r.tab + '"]');
        if (tb) tb.click();
      };
    });
  }

  /* ======================================================================
     MOTOR DE CALENDARIOS (CARTERA + COMUNIDAD + REGLA GAS >= 5 MESES / 4 ANOS)
     ====================================================================== */
  function isGasItem(categoria, titulo) {
    const txt = norm(String(categoria || '') + ' ' + String(titulo || ''));
    return txt.indexOf('sello verde') !== -1 || txt.indexOf('gas') !== -1 || txt.indexOf('ds 66') !== -1 || txt.indexOf('sec') !== -1;
  }

  function getEventLeadDays(categoria, titulo, customLead) {
    const cNum = Number(customLead || 0);
    if (cNum > 0) return cNum;
    if (isGasItem(categoria, titulo)) return 155; // >= 5 meses para mantener vigencia de 4 años en vez de 2
    const txt = norm(String(categoria || '') + ' ' + String(titulo || ''));
    if (
      txt.indexOf('ascensor') !== -1 ||
      txt.indexOf('poliz') !== -1 ||
      txt.indexOf('seguro') !== -1 ||
      txt.indexOf('certific') !== -1 ||
      txt.indexOf('estanque') !== -1 ||
      txt.indexOf('extintor') !== -1 ||
      txt.indexOf('emergencia') !== -1 ||
      txt.indexOf('contrat') !== -1 ||
      txt.indexOf('asamblea') !== -1
    ) {
      return 60;
    }
    return 30;
  }

  function parseAnyDateIso(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0');
    m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (m) return m[3] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[1]).padStart(2, '0');
    m = s.match(/^(\d{1,2})[\/\-](\d{4})$/);
    if (m) return m[2] + '-' + String(m[1]).padStart(2, '0') + '-01';
    const monthsMap = { ene: '01', feb: '02', mar: '03', abr: '04', may: '05', jun: '06', jul: '07', ago: '08', sep: '09', oct: '10', nov: '11', dic: '12' };
    m = norm(s).match(/^(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)[a-z]*[\s\-\/]+(\d{4})$/);
    if (m && monthsMap[m[1]]) return m[2] + '-' + monthsMap[m[1]] + '-01';
    return '';
  }

  function addDaysToIso(isoDate, deltaDays) {
    if (!isoDate) return '';
    const d = new Date(isoDate + 'T12:00:00');
    if (isNaN(d.getTime())) return '';
    d.setDate(d.getDate() + Number(deltaDays || 0));
    return d.toISOString().slice(0, 10);
  }

  function diffDaysFromToday(isoDate) {
    if (!isoDate) return null;
    const now = new Date();
    const hoyMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const tgt = new Date(isoDate + 'T00:00:00').getTime();
    if (isNaN(tgt)) return null;
    return Math.ceil((tgt - hoyMs) / 86400000);
  }

  function shiftMonthYm(ym, delta) {
    const base = String(ym || new Date().toISOString().slice(0, 7));
    const parts = base.split('-').map(Number);
    const d = new Date(parts[0], (parts[1] || 1) - 1 + Number(delta || 0), 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function formatMonthLabelEs(ym) {
    const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const parts = String(ym || '').split('-').map(Number);
    if (parts.length < 2) return ym;
    return (meses[(parts[1] - 1 + 12) % 12] || '') + ' ' + parts[0];
  }

  function clampDayToMonth(ym, dayNum) {
    const [yr, mo] = ym.split('-').map(Number);
    const maxDay = new Date(yr, mo, 0).getDate();
    const d = Math.max(1, Math.min(maxDay, Number(dayNum || 1)));
    return ym + '-' + String(d).padStart(2, '0');
  }

  function buildDefaultMonthlyEventsForBuilding(g, targetYm) {
    const edId = g.edificioId;
    const edName = g.nombre || edId;
    const meta = (g.finanzasGC && g.finanzasGC.controlMeta) || {};
    const diaVen = Number(meta.diaVencimiento || 10);
    const baseItems = [
      { key: 'emision', day: 2, titulo: 'Emisión y despacho Gasto Común', categoria: 'Ciclo Mensual', nota: 'Cierre de cargos, multas, quinchos y envío colillas' },
      { key: 'ven_gc', day: diaVen, titulo: 'Vencimiento pago Gasto Común', categoria: 'Ciclo Mensual', nota: 'Fecha límite ordinaria sin interés' },
      { key: 'previred', day: 10, titulo: 'Declaración y pago Previred', categoria: 'Ciclo Mensual', nota: 'Imposiciones personal conserjería / aseo (plazo legal día 10/13)' },
      { key: 'basicos', day: 15, titulo: 'Revisión y pago cuentas básicas', categoria: 'Ciclo Mensual', nota: 'Agua potable, electricidad áreas comunes, gas y telefonía' },
      { key: 'concil', day: 20, titulo: 'Conciliación cartolas y aviso morosidad', categoria: 'Ciclo Mensual', nota: 'Cruce banco vs CF + envío avisos de mora' },
      { key: 'remun', day: 28, titulo: 'Pago remuneraciones y cierre mensual', categoria: 'Ciclo Mensual', nota: 'Sueldos, anticipos y archivo de comprobantes' },
    ];
    return baseItems.map((b) => {
      const iso = clampDayToMonth(targetYm, b.day);
      const dias = diffDaysFromToday(iso);
      return {
        id: 'DEF-M-' + edId + '-' + b.key + '-' + targetYm,
        edificioId: edId,
        edificioNombre: edName,
        titulo: b.titulo,
        categoria: b.categoria,
        catGroup: 'mensual',
        frecuencia: 'mensual',
        fechaIso: iso,
        dayOfMonth: b.day,
        diasRestantes: dias,
        leadDays: 5,
        startManageIso: '',
        esGas: false,
        sev: (dias !== null && dias < 0) ? 'ok' : (dias !== null && dias <= 3 ? 'warn' : 'monthly'),
        origen: 'estandar',
        nota: b.nota,
      };
    });
  }

  function collectBuildingCalendarEvents(g, targetYm) {
    if (!g) return [];
    const edId = g.edificioId;
    const edName = g.nombre || edId;
    const snap = state.adminSnapshot || {};
    const events = [];

    // 1. Documentos Normativos & Certificados (Sheets Documentos)
    (snap.documentos || []).filter((d) => norm(d.edificioId) === norm(edId)).forEach((d) => {
      const iso = parseAnyDateIso(d.fechaVencimiento);
      if (!iso) return;
      const esGas = Boolean(d.esGas || isGasItem(d.categoria, d.titulo));
      const lead = Number(d.leadDays || getEventLeadDays(d.categoria, d.titulo));
      const dias = diffDaysFromToday(iso);
      const startManageIso = esGas ? addDaysToIso(iso, -155) : '';
      const startManageDays = startManageIso ? diffDaysFromToday(startManageIso) : null;
      const inWindow = dias !== null && dias <= lead;
      const sev = (dias !== null && dias < 0) ? 'crit' : (esGas && inWindow ? 'gas' : (inWindow ? 'warn' : 'ok'));

      events.push({
        id: 'DOC-' + (d.id || d.titulo),
        edificioId: edId,
        edificioNombre: edName,
        titulo: d.titulo,
        categoria: d.categoria || 'Documento',
        catGroup: esGas ? 'gas' : (/segur|poliz|asamblea|reglam|lguc/i.test(String(d.categoria + ' ' + d.titulo)) ? 'legal' : 'gas'),
        frecuencia: esGas ? 'anual_sec' : 'anual',
        fechaIso: iso,
        diasRestantes: dias,
        leadDays: lead,
        startManageIso,
        esGas,
        sev,
        origen: 'documento',
        linkPdf: d.linkPdf || '',
        nota: esGas
          ? 'Iniciar renovación >=5 meses antes (' + (startManageIso || '--') + ') para conservar vigencia de 4 años (en vez de 2).'
          : (d.notas || ''),
      });

      // Hito automático en el día de inicio de gestión Sello Verde Gas (-155 días)
      if (esGas && startManageIso) {
        events.push({
          id: 'GAS-START-' + (d.id || d.titulo),
          edificioId: edId,
          edificioNombre: edName,
          titulo: '🔥 Iniciar renovación Gas: ' + d.titulo,
          categoria: 'Gas / SEC (Ventana 5 meses)',
          catGroup: 'gas',
          frecuencia: 'anual_sec',
          fechaIso: startManageIso,
          diasRestantes: startManageDays,
          leadDays: 30,
          startManageIso: iso,
          esGas: true,
          isGasStartTrigger: true,
          sev: (startManageDays !== null && startManageDays <= 14) ? 'gas' : 'warn',
          origen: 'auto_gas',
          linkPdf: d.linkPdf || '',
          nota: 'Vence el ' + iso + '. Empezar hoy asegura certificar antes del vencimiento y mantener 4 años.',
        });
      }
    });

    // 2. Equipos GCO App (mantenciones programadas >= 15 días o atrasadas)
    getEquiposForBuilding(edId).forEach((eq) => {
      const sem = eq.semaforo || {};
      const iso = parseAnyDateIso(sem.proximaVisita);
      if (!iso) return;
      const dias = diffDaysFromToday(iso);
      const per = Number(eq.periodicidadDias || 30);
      if (per < 15 && sem.color !== 'rojo') return;
      const esGasEq = isGasItem('Equipo', eq.nombre);
      const lead = esGasEq ? 155 : (per >= 180 ? 60 : 15);
      const sev = sem.color === 'rojo' || (dias !== null && dias < 0) ? 'crit' : (esGasEq && dias <= lead ? 'gas' : (dias <= lead ? 'warn' : 'ok'));
      events.push({
        id: 'EQ-' + eq.equipoId,
        edificioId: edId,
        edificioNombre: edName,
        titulo: eq.nombre + (eq.empresa ? (' · ' + eq.empresa) : ''),
        categoria: 'Equipo GCO App',
        catGroup: esGasEq ? 'gas' : 'equipos',
        frecuencia: per >= 330 ? 'anual' : (per >= 150 ? 'semestral' : 'mensual'),
        fechaIso: iso,
        diasRestantes: dias,
        leadDays: lead,
        startManageIso: esGasEq ? addDaysToIso(iso, -155) : '',
        esGas: esGasEq,
        sev,
        origen: 'equipo',
        nota: sem.estadoTexto || ('Periodicidad cada ' + per + ' días'),
      });
    });

    // 3. Póliza de Seguro y Garantías LGUC
    const sg = g.segurosGarantias || {};
    const pol = sg.poliza || {};
    const polIso = parseAnyDateIso(pol.vigenciaHasta);
    if (polIso) {
      const dias = diffDaysFromToday(polIso);
      events.push({
        id: 'POL-' + edId,
        edificioId: edId,
        edificioNombre: edName,
        titulo: 'Renovación Póliza Seguro (' + (pol.compania || 'Edificio') + ')',
        categoria: 'Seguro Ley 21.442',
        catGroup: 'legal',
        frecuencia: 'anual',
        fechaIso: polIso,
        diasRestantes: dias,
        leadDays: 60,
        startManageIso: addDaysToIso(polIso, -60),
        esGas: false,
        sev: dias < 0 ? 'crit' : (dias <= 60 ? 'warn' : 'ok'),
        origen: 'seguro',
        nota: pol.numero ? ('Póliza N° ' + pol.numero) : 'Cotizar 60 días antes de vencimiento',
      });
    }
    const lguc = sg.lgucArt18 || {};
    const garIso = parseAnyDateIso(lguc.garantias5AniosHasta || lguc.finGarantia5);
    if (garIso) {
      const dias = diffDaysFromToday(garIso);
      events.push({
        id: 'LGUC-' + edId,
        edificioId: edId,
        edificioNombre: edName,
        titulo: 'Fin Garantía 5 Años Constructora (LGUC Art. 18)',
        categoria: 'Garantía Legal',
        catGroup: 'legal',
        frecuencia: 'unico',
        fechaIso: garIso,
        diasRestantes: dias,
        leadDays: 90,
        startManageIso: addDaysToIso(garIso, -90),
        esGas: false,
        sev: dias < 0 ? 'crit' : (dias <= 90 ? 'warn' : 'ok'),
        origen: 'garantia',
        nota: 'Ingresar reclamos formales antes de esta fecha límite',
      });
    }

    // 3b. Contratos y Preavisos (60–90 días)
    if (typeof getContractsForGemelo === 'function') {
      getContractsForGemelo(g).forEach((ct) => {
        if (!ct || norm(ct.estado) === 'terminado') return;
        const finIso = parseAnyDateIso(ct.fechaTermino);
        if (!finIso) return;
        const preDias = Math.max(0, Number(ct.preavisoDias || 60));
        const preIso = preDias > 0 ? addDaysToIso(finIso, -preDias) : '';
        const diasFin = diffDaysFromToday(finIso);
        events.push({
          id: 'CT-FIN-' + (ct.id || ct.proveedor),
          edificioId: edId,
          edificioNombre: edName,
          titulo: '📑 Vence Contrato: ' + (ct.servicio || ct.proveedor),
          categoria: 'Contrato / Proveedor',
          catGroup: 'legal',
          frecuencia: 'anual',
          fechaIso: finIso,
          diasRestantes: diasFin,
          leadDays: preDias || 60,
          startManageIso: preIso,
          esGas: false,
          sev: (diasFin !== null && diasFin < 0) ? 'crit' : ((diasFin !== null && diasFin <= (preDias || 60)) ? 'warn' : 'ok'),
          origen: 'contrato',
          nota: (ct.proveedor || '') + (ct.montoMensual ? (' · ' + ct.montoMensual) : '') + (preIso ? (' · Preaviso: ' + preIso) : ''),
        });
        if (preIso) {
          const diasPre = diffDaysFromToday(preIso);
          events.push({
            id: 'CT-PRE-' + (ct.id || ct.proveedor),
            edificioId: edId,
            edificioNombre: edName,
            titulo: '⚠️ Preaviso ' + preDias + 'd: ' + (ct.servicio || ct.proveedor),
            categoria: 'Ventana Término Contrato',
            catGroup: 'legal',
            frecuencia: 'anual',
            fechaIso: preIso,
            diasRestantes: diasPre,
            leadDays: 30,
            startManageIso: finIso,
            esGas: false,
            sev: (diasPre !== null && diasPre < 0) ? 'crit' : ((diasPre !== null && diasPre <= 30) ? 'warn' : 'ok'),
            origen: 'contrato_preaviso',
            nota: 'Fecha límite para avisar no renovación antes del término (' + finIso + ').',
          });
        }
      });
    }

    // 4. Convenios de Pago vigentes
    ((g.emergenciasChecklist && g.emergenciasChecklist.convenios) || []).forEach((c) => {
      if (norm(c.estado) !== 'vigente') return;
      const iso = parseAnyDateIso(c.proximoVencimiento);
      if (!iso) return;
      const dias = diffDaysFromToday(iso);
      events.push({
        id: 'CONV-' + edId + '-' + c.unidad,
        edificioId: edId,
        edificioNombre: edName,
        titulo: 'Cuota Convenio Unidad ' + c.unidad,
        categoria: 'Convenio Finanzas',
        catGroup: 'legal',
        frecuencia: 'mensual',
        fechaIso: iso,
        diasRestantes: dias,
        leadDays: 7,
        esGas: false,
        sev: dias < 0 ? 'crit' : (dias <= 7 ? 'warn' : 'ok'),
        origen: 'convenio',
        nota: 'Cuotas ' + (c.cuotasPagadas || 0) + '/' + (c.cuotasTotales || 1),
      });
    });

    // 5. Hitos personalizados guardados en Gemelo_Digital (emergenciasChecklist.calendarioHitos)
    const customList = (g.emergenciasChecklist && g.emergenciasChecklist.calendarioHitos) || [];
    const customMonthlyKeys = new Set();
    customList.forEach((hito, cIdx) => {
      const freq = norm(hito.frecuencia || 'anual');
      const isRrhh = /rrhh|vacacion|personal|conserj|relevo/.test(norm(String(hito.categoria || '') + ' ' + String(hito.titulo || '')));
      const esGas = Boolean(!isRrhh && (hito.esGas || isGasItem(hito.categoria, hito.titulo)));
      const lead = Number(hito.leadDays || (isRrhh ? 30 : getEventLeadDays(hito.categoria, hito.titulo)));
      let iso = '';
      if (freq === 'mensual') {
        const day = Number(hito.diaMes || String(hito.fecha || '').slice(8, 10) || 1);
        iso = clampDayToMonth(targetYm, day);
        customMonthlyKeys.add(norm(hito.titulo));
      } else {
        iso = parseAnyDateIso(hito.fecha);
        if (freq === 'anual' && iso) {
          const mmdd = iso.slice(5);
          const targetYear = Number(targetYm.slice(0, 4));
          const candidateThisYear = targetYear + '-' + mmdd;
          const dThis = diffDaysFromToday(candidateThisYear);
          iso = (dThis !== null && dThis < -30) ? ((targetYear + 1) + '-' + mmdd) : candidateThisYear;
        }
      }
      if (!iso) return;
      const dias = diffDaysFromToday(iso);
      const startManageIso = esGas ? addDaysToIso(iso, -155) : '';
      const inWindow = dias !== null && dias <= lead;
      events.push({
        id: 'CUST-' + edId + '-' + cIdx,
        edificioId: edId,
        edificioNombre: edName,
        titulo: hito.titulo,
        categoria: hito.categoria || 'Hito Comunidad',
        catGroup: isRrhh ? 'rrhh' : (freq === 'mensual' ? 'mensual' : (esGas ? 'gas' : 'legal')),
        frecuencia: freq,
        fechaIso: iso,
        dayOfMonth: Number(iso.slice(8, 10)),
        diasRestantes: dias,
        leadDays: lead,
        startManageIso,
        esGas,
        sev: (dias !== null && dias < 0 && freq !== 'mensual') ? 'crit' : (esGas && inWindow ? 'gas' : (inWindow ? 'warn' : (freq === 'mensual' ? 'monthly' : 'ok'))),
        origen: 'custom',
        customIdx: cIdx,
        nota: hito.nota || (esGas ? 'Preaviso >= 5 meses (155 días) para conservar 4 años de Sello Verde' : ''),
      });
    });

    // 6. Ciclo mensual estándar (si no fue reemplazado por uno personalizado de igual nombre)
    buildDefaultMonthlyEventsForBuilding(g, targetYm).forEach((mEv) => {
      if (!customMonthlyKeys.has(norm(mEv.titulo))) {
        events.push(mEv);
      }
    });

    return events;
  }

  function collectPortfolioCalendarEvents(targetYm) {
    const all = [];
    getCommunityList().forEach((it) => {
      collectBuildingCalendarEvents(it.gemelo, targetYm).forEach((ev) => all.push(ev));
    });
    all.sort((a, b) => {
      const da = a.diasRestantes === null ? 9999 : a.diasRestantes;
      const db = b.diasRestantes === null ? 9999 : b.diasRestantes;
      return da - db;
    });
    return all;
  }

  function formatDaysCountdownBadge(ev) {
    const d = ev.diasRestantes;
    if (d === null || d === undefined) return '<span class="badge-pill badge-muted">--</span>';
    if (d < 0) return '<span class="badge-pill badge-crit">Vencido hace ' + Math.abs(d) + 'd</span>';
    if (d === 0) return '<span class="badge-pill badge-crit">Hoy</span>';
    if (ev.esGas && d <= 155) return '<span class="badge-pill badge-warn">🔥 En ' + d + 'd (Ventana 5m Gas)</span>';
    if (d <= ev.leadDays) return '<span class="badge-pill badge-warn">En ' + d + ' días</span>';
    return '<span class="badge-pill badge-muted">En ' + d + ' días</span>';
  }

  function renderCalMonthGridHtml(targetYm, events, isPortfolio) {
    const parts = targetYm.split('-').map(Number);
    const yr = parts[0];
    const mo = parts[1] - 1;
    const firstDate = new Date(yr, mo, 1);
    const firstDowMon = (firstDate.getDay() + 6) % 7; // 0 = Lunes
    const daysInMonth = new Date(yr, mo + 1, 0).getDate();
    const todayIso = new Date().toISOString().slice(0, 10);

    const byDate = {};
    (events || []).forEach((ev) => {
      if (!ev.fechaIso || ev.fechaIso.slice(0, 7) !== targetYm) return;
      if (!byDate[ev.fechaIso]) byDate[ev.fechaIso] = [];
      byDate[ev.fechaIso].push(ev);
    });

    const dows = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    let html = '<div class="cal-month-grid">' + dows.map((d) => '<div class="cal-dow-head">' + d + '</div>').join('');
    const totalCells = Math.ceil((firstDowMon + daysInMonth) / 7) * 7;

    for (let i = 0; i < totalCells; i++) {
      const dayNum = i - firstDowMon + 1;
      if (dayNum < 1 || dayNum > daysInMonth) {
        html += '<div class="cal-cell is-other"></div>';
        continue;
      }
      const iso = targetYm + '-' + String(dayNum).padStart(2, '0');
      const dayEvents = byDate[iso] || [];
      const isToday = iso === todayIso ? ' is-today' : '';
      const pillsHtml = dayEvents.slice(0, 4).map((ev) => {
        const cls = ev.sev === 'crit' ? 'cal-pill-crit' : (ev.catGroup === 'rrhh' ? 'cal-pill-rrhh' : (ev.sev === 'gas' ? 'cal-pill-gas' : (ev.sev === 'warn' ? 'cal-pill-warn' : (ev.frecuencia === 'mensual' ? 'cal-pill-monthly' : 'cal-pill-ok'))));
        const lbl = isPortfolio ? (ev.edificioId.split('-')[0] + ': ' + ev.titulo) : ev.titulo;
        return '<div class="cal-pill ' + cls + '" data-cal-ed="' + esc(ev.edificioId) + '" title="' + esc(ev.edificioNombre + ' · ' + ev.titulo + ' (' + ev.fechaIso + ') ' + (ev.nota || '')) + '">' + esc(lbl) + '</div>';
      }).join('') + (dayEvents.length > 4 ? ('<div class="muted-text" style="font-size:0.68rem;">+' + (dayEvents.length - 4) + ' más</div>') : '');

      html += '<div class="cal-cell' + isToday + '"><div class="cal-day-num">' + dayNum + '</div>' + pillsHtml + '</div>';
    }

    html += '</div>';
    return html;
  }

  function exportEventsToIcs(events, filename) {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//GCO Condominios//Intranet Calendario//ES',
      'CALSCALE:GREGORIAN',
    ];
    (events || []).forEach((ev, idx) => {
      if (!ev.fechaIso || !/^\d{4}-\d{2}-\d{2}$/.test(ev.fechaIso)) return;
      const dtCompact = ev.fechaIso.replace(/-/g, '');
      const uid = 'gco-' + idx + '-' + dtCompact + '@gcoadmin.cl';
      const summary = (ev.edificioNombre ? (ev.edificioNombre + ': ') : '') + ev.titulo;
      const desc = (ev.categoria || '') + (ev.nota ? (' - ' + ev.nota) : '');
      const triggerDays = ev.esGas && !ev.isGasStartTrigger ? 155 : (ev.frecuencia === 'mensual' ? 2 : 30);

      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + uid);
      lines.push('DTSTART;VALUE=DATE:' + dtCompact);
      lines.push('DTEND;VALUE=DATE:' + dtCompact);
      lines.push('SUMMARY:' + String(summary).replace(/[\r\n,;]/g, ' '));
      lines.push('DESCRIPTION:' + String(desc).replace(/[\r\n]/g, ' '));
      lines.push('BEGIN:VALARM');
      lines.push('TRIGGER:-P' + triggerDays + 'D');
      lines.push('ACTION:DISPLAY');
      lines.push('DESCRIPTION:Recordatorio GCO: ' + String(summary).replace(/[\r\n]/g, ' '));
      lines.push('END:VALARM');
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');

    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename || 'GCO_Calendario.ics';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function renderCarteraCalendar() {
    const listWrap = $('cartera-cal-list');
    const gridWrap = $('cartera-cal-grid');
    const kpiWrap = $('cartera-cal-kpis');
    const edSel = $('cartera-cal-edif');
    const catSel = $('cartera-cal-cat');
    const lbl = $('ccal-month-label');
    if (!listWrap || !gridWrap) return;

    const ym = state.carteraCalMonth || new Date().toISOString().slice(0, 7);
    if (lbl) lbl.textContent = formatMonthLabelEs(ym);

    const comms = getCommunityList();
    if (edSel) {
      const curVal = state.carteraCalEdif || 'ALL';
      edSel.innerHTML = '<option value="ALL">Todas las comunidades (' + comms.length + ')</option>' +
        comms.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.gemelo.nombre || c.id) + '</option>').join('');
      edSel.value = comms.some((c) => c.id === curVal) ? curVal : 'ALL';
    }
    if (catSel) catSel.value = state.carteraCalCat || 'ALL';

    const allEvents = collectPortfolioCalendarEvents(ym).filter((ev) => {
      if (state.carteraCalEdif !== 'ALL' && norm(ev.edificioId) !== norm(state.carteraCalEdif)) return false;
      if (state.carteraCalCat !== 'ALL' && ev.catGroup !== state.carteraCalCat) return false;
      return true;
    });

    const overdueCnt = allEvents.filter((e) => e.diasRestantes !== null && e.diasRestantes < 0 && e.frecuencia !== 'mensual').length;
    const gasAlertCnt = allEvents.filter((e) => e.esGas && e.diasRestantes !== null && e.diasRestantes <= 155).length;
    const upcoming60Cnt = allEvents.filter((e) => e.diasRestantes !== null && e.diasRestantes >= 0 && e.diasRestantes <= 60).length;
    const monthCnt = allEvents.filter((e) => e.fechaIso && e.fechaIso.slice(0, 7) === ym).length;

    if (kpiWrap) {
      kpiWrap.innerHTML = [
        { l: 'Vencidos en Cartera', v: overdueCnt, s: 'Requiere gestión inmediata' },
        { l: 'Ventana Gas ≥5m (4 años)', v: gasAlertCnt, s: 'Aviso con 155d de anticipación' },
        { l: 'Próximos 60 Días', v: upcoming60Cnt, s: 'Equipos, seguros y normas' },
        { l: 'Hitos en ' + formatMonthLabelEs(ym), v: monthCnt, s: 'Incluye ciclo mensual' },
      ].map((k) => (
        '<div class="kpi-box"><div class="kpi-label">' + esc(k.l) + '</div><div class="kpi-val">' + esc(k.v) + '</div><div class="kpi-sub">' + esc(k.s) + '</div></div>'
      )).join('');
    }

    const isMonthView = state.carteraCalView === 'month';
    listWrap.classList.toggle('hidden', isMonthView);
    gridWrap.classList.toggle('hidden', !isMonthView);
    if ($('cartera-cal-view')) {
      $('cartera-cal-view').querySelectorAll('[data-ccal-view]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-ccal-view') === (isMonthView ? 'month' : 'upcoming'));
      });
    }

    if (isMonthView) {
      gridWrap.innerHTML = renderCalMonthGridHtml(ym, allEvents, true);
      gridWrap.querySelectorAll('[data-cal-ed]').forEach((p) => {
        p.addEventListener('click', () => {
          openBuilding(p.getAttribute('data-cal-ed'));
          const tb = document.querySelector('.tab-btn[data-tab="calendario"]');
          if (tb) tb.click();
        });
      });
    } else {
      const relevant = allEvents.filter((ev) => {
        if (ev.frecuencia === 'mensual' && ev.fechaIso.slice(0, 7) !== ym) return false;
        return ev.diasRestantes === null || ev.diasRestantes <= Math.max(ev.leadDays, 180);
      });
      listWrap.innerHTML = relevant.length === 0
        ? '<p class="muted-text">No hay vencimientos ni hitos próximos bajo este filtro.</p>'
        : relevant.slice(0, 40).map((ev) => {
            const sevCls = ev.sev === 'crit' ? 'sev-crit' : (ev.sev === 'gas' ? 'sev-gas' : (ev.sev === 'warn' ? 'sev-warn' : ''));
            return (
              '<div class="cal-event-row ' + sevCls + '">' +
                '<div style="min-width:0;">' +
                  '<div><strong>' + esc(ev.fechaIso) + '</strong> · <span class="badge-pill badge-blue">' + esc(ev.edificioNombre) + '</span> ' + formatDaysCountdownBadge(ev) + '</div>' +
                  '<div style="margin-top:4px;font-weight:600;">' + esc(ev.titulo) + ' <span class="muted-text" style="font-weight:400;">(' + esc(ev.categoria) + ')</span></div>' +
                  (ev.nota ? ('<div class="muted-text" style="font-size:0.76rem;margin-top:2px;">' + esc(ev.nota) + '</div>') : '') +
                '</div>' +
                '<button type="button" class="btn-ghost btn-sm cal-open-ed" data-ed="' + esc(ev.edificioId) + '">Abrir →</button>' +
              '</div>'
            );
          }).join('');
      listWrap.querySelectorAll('.cal-open-ed').forEach((b) => {
        b.addEventListener('click', () => {
          openBuilding(b.getAttribute('data-ed'));
          const tb = document.querySelector('.tab-btn[data-tab="calendario"]');
          if (tb) tb.click();
        });
      });
    }
  }

  function renderTabCalendario() {
    const g = getCurrentGemelo();
    const gridWrap = $('bld-cal-grid');
    const monthlyWrap = $('bld-cal-monthly');
    const annualWrap = $('bld-cal-annual');
    const lbl = $('bcal-month-label');
    if (!g || !gridWrap || !monthlyWrap || !annualWrap) return;

    const ym = state.bldCalMonth || new Date().toISOString().slice(0, 7);
    if (lbl) lbl.textContent = formatMonthLabelEs(ym);

    const events = collectBuildingCalendarEvents(g, ym);
    gridWrap.innerHTML = renderCalMonthGridHtml(ym, events, false);

    const monthly = events.filter((e) => e.frecuencia === 'mensual').sort((a, b) => (a.dayOfMonth || 0) - (b.dayOfMonth || 0));
    monthlyWrap.innerHTML = monthly.length === 0
      ? '<p class="muted-text">Sin hitos mensuales.</p>'
      : monthly.map((ev) => (
          '<div class="cal-event-row">' +
            '<div><strong>Día ' + String(ev.dayOfMonth || ev.fechaIso.slice(8, 10)).padStart(2, '0') + '</strong> · ' + esc(ev.titulo) +
              (ev.nota ? ('<div class="muted-text" style="font-size:0.74rem;">' + esc(ev.nota) + '</div>') : '') +
            '</div>' +
            '<div class="row-actions" style="gap:4px;">' +
              (ev.origen === 'custom'
                ? '<button type="button" class="btn-ghost btn-sm bcal-edit-btn" data-cidx="' + ev.customIdx + '">✏️</button>' +
                  '<button type="button" class="btn-ghost btn-sm bcal-del-btn" data-cidx="' + ev.customIdx + '">🗑️</button>'
                : '<span class="badge-pill badge-muted">Auto</span>') +
            '</div>' +
          '</div>'
        )).join('');

    const annuals = events
      .filter((e) => e.frecuencia !== 'mensual')
      .sort((a, b) => (a.diasRestantes === null ? 9999 : a.diasRestantes) - (b.diasRestantes === null ? 9999 : b.diasRestantes));
    annualWrap.innerHTML = annuals.length === 0
      ? '<p class="muted-text">Sin vencimientos anuales cargados.</p>'
      : annuals.map((ev) => {
          const sevCls = ev.sev === 'crit' ? 'sev-crit' : (ev.sev === 'gas' ? 'sev-gas' : (ev.sev === 'warn' ? 'sev-warn' : ''));
          return (
            '<div class="cal-event-row ' + sevCls + '">' +
              '<div style="min-width:0;">' +
                '<div><strong>' + esc(ev.fechaIso) + '</strong> ' + formatDaysCountdownBadge(ev) + '</div>' +
                '<div style="margin-top:3px;font-weight:600;">' + esc(ev.titulo) + '</div>' +
                (ev.nota ? ('<div class="muted-text" style="font-size:0.74rem;">' + esc(ev.nota) + '</div>') : '') +
              '</div>' +
              '<div class="row-actions" style="gap:4px;">' +
                (ev.linkPdf ? ('<a href="' + esc(ev.linkPdf) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">PDF ↗</a>') : '') +
                (ev.origen === 'custom'
                  ? '<button type="button" class="btn-ghost btn-sm bcal-edit-btn" data-cidx="' + ev.customIdx + '">✏️</button>' +
                    '<button type="button" class="btn-ghost btn-sm bcal-del-btn" data-cidx="' + ev.customIdx + '">🗑️</button>'
                  : '') +
              '</div>' +
            '</div>'
          );
        }).join('');

    [monthlyWrap, annualWrap].forEach((containerEl) => {
      containerEl.querySelectorAll('.bcal-edit-btn').forEach((b) => {
        b.addEventListener('click', () => openAddCalendarEventModal(g, Number(b.getAttribute('data-cidx'))));
      });
      containerEl.querySelectorAll('.bcal-del-btn').forEach((b) => {
        b.addEventListener('click', () => {
          if (!confirm('¿Eliminar este hito del calendario de ' + (g.nombre || g.edificioId) + '?')) return;
          g.emergenciasChecklist.calendarioHitos.splice(Number(b.getAttribute('data-cidx')), 1);
          persistLocalGemelo(g);
          renderTabCalendario();
          renderCarteraCalendar();
          syncCurrentToCloud();
        });
      });
    });
  }

  function openAddCalendarEventModal(g, editIdx) {
    if (!g) return;
    if (!g.emergenciasChecklist) g.emergenciasChecklist = {};
    if (!Array.isArray(g.emergenciasChecklist.calendarioHitos)) g.emergenciasChecklist.calendarioHitos = [];
    const cur = (typeof editIdx === 'number' && g.emergenciasChecklist.calendarioHitos[editIdx]) || {};

    openModal(
      (typeof editIdx === 'number' ? 'Editar Hito — ' : 'Nuevo Hito de Calendario — ') + (g.nombre || g.edificioId),
      '<form id="cal-hito-form" class="stack-form">' +
        '<label class="field"><span>Título del Proceso o Vencimiento</span><input name="titulo" required value="' + esc(cur.titulo || '') + '" placeholder="Ej. Sello Verde Gas SEC / Asamblea Ordinaria / Sanitización Estanques"></label>' +
        '<div class="two-col-grid">' +
          '<label class="field"><span>Categoría</span><select name="categoria" id="cal-hito-cat">' +
            '<option value="Gas / SEC"' + (cur.categoria === 'Gas / SEC' ? ' selected' : '') + '>🔥 Gas / Sello Verde SEC (aviso 155d = 5 meses)</option>' +
            '<option value="Ciclo Mensual"' + (cur.categoria === 'Ciclo Mensual' ? ' selected' : '') + '>🔄 Proceso Mensual</option>' +
            '<option value="Certificación Anual"' + (cur.categoria === 'Certificación Anual' ? ' selected' : '') + '>📜 Certificación Anual (60d)</option>' +
            '<option value="Asamblea / Comité"' + (cur.categoria === 'Asamblea / Comité' ? ' selected' : '') + '>🏛️ Asamblea / Comité (60d)</option>' +
            '<option value="Seguro / Contrato"' + (cur.categoria === 'Seguro / Contrato' ? ' selected' : '') + '>🛡️ Seguro / Contrato (60d)</option>' +
            '<option value="RRHH / Vacaciones"' + (cur.categoria === 'RRHH / Vacaciones' ? ' selected' : '') + '>🏖️ RRHH / Vacaciones (aviso 30d)</option>' +
            '<option value="Otro"' + (cur.categoria === 'Otro' ? ' selected' : '') + '>📌 Otro</option>' +
          '</select></label>' +
          '<label class="field"><span>Frecuencia</span><select name="frecuencia" id="cal-hito-freq">' +
            '<option value="anual"' + (cur.frecuencia === 'anual' ? ' selected' : '') + '>Anual (mismo día cada año)</option>' +
            '<option value="mensual"' + (cur.frecuencia === 'mensual' ? ' selected' : '') + '>Mensual (todos los meses)</option>' +
            '<option value="unico"' + (cur.frecuencia === 'unico' ? ' selected' : '') + '>Fecha única / Puntual</option>' +
          '</select></label>' +
        '</div>' +
        '<div class="two-col-grid">' +
          '<label class="field"><span>Fecha objetivo / Vencimiento</span><input name="fecha" type="date" value="' + esc(parseAnyDateIso(cur.fecha) || new Date().toISOString().slice(0, 10)) + '"></label>' +
          '<label class="field"><span>Días de aviso anticipado</span><input name="leadDays" id="cal-hito-lead" type="number" min="1" max="365" value="' + esc(cur.leadDays || 60) + '"></label>' +
        '</div>' +
        '<p class="muted-text" style="margin:0;font-size:0.78rem;">💡 Para Sello Verde Gas SEC se recomiendan <strong>155 días (5 meses)</strong> para alcanzar a ejecutar antes del vencimiento y mantener la vigencia legal de 4 años.</p>' +
        '<label class="field"><span>Notas / Proveedor / Respaldo</span><textarea name="nota" rows="2">' + esc(cur.nota || '') + '</textarea></label>' +
        '<button type="submit" class="btn-emerald">💾 Guardar Hito en Calendario</button>' +
      '</form>'
    );

    const catEl = $('cal-hito-cat');
    const leadEl = $('cal-hito-lead');
    const freqEl = $('cal-hito-freq');
    if (catEl && leadEl) {
      catEl.addEventListener('change', () => {
        if (catEl.value === 'Gas / SEC') leadEl.value = 155;
        else if (catEl.value === 'Ciclo Mensual') { leadEl.value = 5; if (freqEl) freqEl.value = 'mensual'; }
        else if (catEl.value === 'RRHH / Vacaciones') { leadEl.value = 30; if (freqEl) freqEl.value = 'unico'; }
        else leadEl.value = 60;
      });
    }

    $('cal-hito-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fm = ev.target;
      const obj = {
        titulo: fm.titulo.value.trim(),
        categoria: fm.categoria.value,
        frecuencia: fm.frecuencia.value,
        fecha: fm.fecha.value,
        diaMes: Number(String(fm.fecha.value || '').slice(8, 10) || 1),
        leadDays: Number(fm.leadDays.value || 60),
        esGas: isGasItem(fm.categoria.value, fm.titulo.value),
        nota: fm.nota.value.trim(),
      };
      if (typeof editIdx === 'number') g.emergenciasChecklist.calendarioHitos[editIdx] = obj;
      else g.emergenciasChecklist.calendarioHitos.push(obj);

      persistLocalGemelo(g);
      closeModal();
      renderTabCalendario();
      renderCarteraCalendar();
      syncCurrentToCloud();
    });
  }

  function seedStandardCalendarForBuilding(g) {
    if (!g) return;
    if (!g.emergenciasChecklist) g.emergenciasChecklist = {};
    const existing = Array.isArray(g.emergenciasChecklist.calendarioHitos) ? g.emergenciasChecklist.calendarioHitos : [];
    const existingKeys = new Set(existing.map((e) => norm(e.titulo)));
    const yr = new Date().getFullYear();
    const meta = (g.finanzasGC && g.finanzasGC.controlMeta) || {};
    const diaVen = Number(meta.diaVencimiento || 10);

    const defaults = [
      { titulo: 'Emisión y despacho Gasto Común', categoria: 'Ciclo Mensual', frecuencia: 'mensual', diaMes: 2, fecha: yr + '-01-02', leadDays: 3, nota: 'Cierre y envío de cobros' },
      { titulo: 'Vencimiento pago Gasto Común', categoria: 'Ciclo Mensual', frecuencia: 'mensual', diaMes: diaVen, fecha: yr + '-01-' + String(diaVen).padStart(2, '0'), leadDays: 4, nota: 'Vencimiento ordinario residentes' },
      { titulo: 'Declaración y pago Previred', categoria: 'Ciclo Mensual', frecuencia: 'mensual', diaMes: 10, fecha: yr + '-01-10', leadDays: 5, nota: 'Cotizaciones previsionales' },
      { titulo: 'Revisión y pago cuentas básicas', categoria: 'Ciclo Mensual', frecuencia: 'mensual', diaMes: 15, fecha: yr + '-01-15', leadDays: 4, nota: 'Agua, luz, gas áreas comunes' },
      { titulo: 'Conciliación cartolas y aviso morosidad', categoria: 'Ciclo Mensual', frecuencia: 'mensual', diaMes: 20, fecha: yr + '-01-20', leadDays: 4, nota: 'Cruce banco vs CF' },
      { titulo: 'Asamblea Ordinaria Anual (Ley 21.442)', categoria: 'Asamblea / Comité', frecuencia: 'anual', fecha: (yr + 1) + '-03-20', leadDays: 60, nota: 'Citación + Memoria + Rendición de cuentas' },
      { titulo: 'Actualización Plan de Emergencia y Evacuación', categoria: 'Certificación Anual', frecuencia: 'anual', fecha: (yr + 1) + '-06-30', leadDays: 60, nota: 'Revisión anual Ley 21.442 + entrega a Bomberos/Comité' },
    ];

    let added = 0;
    defaults.forEach((d) => {
      if (!existingKeys.has(norm(d.titulo))) {
        existing.push(d);
        added++;
      }
    });
    g.emergenciasChecklist.calendarioHitos = existing;
    persistLocalGemelo(g);
    renderTabCalendario();
    renderCarteraCalendar();
    if (added > 0) syncCurrentToCloud();
    else showBanner('El ciclo estándar ya estaba sembrado en este edificio.', false);
  }

  function renderCarteraCheckpoints() {
    const wrap = $('cartera-checkpoints-wrap');
    const monthInp = $('cartera-chk-month');
    if (!wrap) return;
    const mes = (monthInp && monthInp.value) || state.checkpointMonth || new Date().toISOString().slice(0, 7);
    state.checkpointMonth = mes;
    if (monthInp && !monthInp.value) monthInp.value = mes;

    const items = getCommunityList();
    if (items.length === 0) {
      wrap.innerHTML = '<p class="muted-text">No hay comunidades registradas.</p>';
      return;
    }

    let html = '<table class="fin-table"><thead><tr><th>Comunidad</th>' +
      CARTERA_CHECKPOINT_ITEMS.map((c) => '<th>' + esc(c.label) + '</th>').join('') +
      '</tr></thead><tbody>';

    items.forEach((it) => {
      const g = it.gemelo;
      const chkRoot = (g.emergenciasChecklist && g.emergenciasChecklist.checkpointsMensuales) || {};
      const rowMap = chkRoot[mes] || {};
      html += '<tr><td><strong>' + esc(g.nombre || it.id) + '</strong><br><span class="muted-text" style="font-size:0.72rem;">' + esc(it.id) + '</span></td>' +
        CARTERA_CHECKPOINT_ITEMS.map((c) => {
          const st = rowMap[c.key] || 'Pendiente';
          const cls = st === 'OK' ? 'chk-ok' : (st === 'En curso' ? 'chk-curso' : '');
          const icon = st === 'OK' ? '✓ OK' : (st === 'En curso' ? '⏳ En curso' : '○ Pendiente');
          return '<td><button type="button" class="chk-pill ' + cls + '" data-chk-ed="' + esc(it.id) + '" data-chk-key="' + esc(c.key) + '">' + icon + '</button></td>';
        }).join('') +
        '</tr>';
    });
    html += '</tbody></table>';
    wrap.innerHTML = html;

    wrap.querySelectorAll('[data-chk-ed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const edId = btn.getAttribute('data-chk-ed');
        const key = btn.getAttribute('data-chk-key');
        const g = state.gemelosById[edId];
        if (!g) return;
        if (!g.emergenciasChecklist) g.emergenciasChecklist = {};
        if (!g.emergenciasChecklist.checkpointsMensuales) g.emergenciasChecklist.checkpointsMensuales = {};
        if (!g.emergenciasChecklist.checkpointsMensuales[mes]) g.emergenciasChecklist.checkpointsMensuales[mes] = {};
        const cur = g.emergenciasChecklist.checkpointsMensuales[mes][key] || 'Pendiente';
        const next = cur === 'Pendiente' ? 'En curso' : (cur === 'En curso' ? 'OK' : 'Pendiente');
        g.emergenciasChecklist.checkpointsMensuales[mes][key] = next;
        g._dirtyCheckpoints = true;
        persistLocalGemelo(g);
        renderCarteraCheckpoints();
      });
    });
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

      const fin = g.finanzasGC || {};
      const egrHistN = (fin.egresosHistorico && Array.isArray(fin.egresosHistorico.meses)) ? fin.egresosHistorico.meses.length : 0;
      const medN = (fin.medidores && Array.isArray(fin.medidores.meses)) ? fin.medidores.meses.length : 0;
      const hasPpto27 = Boolean(fin.presupuesto2027 && fin.presupuesto2027.totalAnual > 0);
      const unitsFinN = Array.isArray(fin.unidades) ? fin.unidades.length : 0;
      const ggccBadges = [];
      if (egrHistN > 0) ggccBadges.push('<span class="comm-ggcc-pill">📊 ' + egrHistN + 'm egresos</span>');
      else if (Array.isArray(fin.meses) && fin.meses.length > 0) ggccBadges.push('<span class="comm-ggcc-pill">💰 ' + fin.meses.length + 'm GGCC</span>');
      if (medN > 0) ggccBadges.push('<span class="comm-ggcc-pill">🔥 ' + medN + 'm medidores</span>');
      if (unitsFinN > 0 && Number(fin.sumaProrrateoPct || 0) >= 99) ggccBadges.push('<span class="comm-ggcc-pill">📐 ' + unitsFinN + ' alícuotas</span>');
      if (hasPpto27) ggccBadges.push('<span class="comm-ggcc-pill ppto">📅 Ppto 2027</span>');
      const sumConc = getConcilCloudSummary(it.id);
      if (sumConc && Number(sumConc.pendientesCount || 0) > 0) {
        ggccBadges.push('<span class="comm-ggcc-pill" style="border-color:rgba(251,191,36,0.5);color:#FCD34D;">🏦 ' + Number(sumConc.pendientesCount) + ' pagos por conciliar</span>');
      }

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
          (ggccBadges.length ? '<div class="comm-ggcc-badges">' + ggccBadges.join('') + '</div>' : '') +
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
    state.planoSpecFilter = 'ALL';
    state.asambleaSlide = 0;
    state.activeVoteId = '';
    state.concilItems = [];
    state.concilUnits = [];
    state.concilBanks = [];
    state.concilLastLoadedDate = '';
    state.concilFilter = 'ALL';
    state.concilCloudMeta = null;
    state.concilCloudLoading = false;
    state.concilLastFileName = '';
    state.finPeriod = '';
    state.finMoraFilter = 'ALL';
    state.egrYearFilter = 'ALL';
    state.medSelectedUnit = '';
    state.timelinePeriod = '';
    const bankSelReset = $('select-cf-bank');
    if (bankSelReset) {
      bankSelReset.innerHTML = '<option value="">(Cuenta por defecto CF)</option>';
      delete bankSelReset.dataset.bankKey;
    }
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
    applyRolePermissionsUi();
    if (isGgccRole()) {
      const restricted = ['planos', 'ficha', 'operacion', 'bitacora', 'asamblea', 'directorio'];
      if (restricted.indexOf(state.activeTab) !== -1 || state.activeTab === 'edificio') {
        const finTab = document.querySelector('.tab-btn[data-tab="finanzas"]');
        if (finTab) finTab.click();
      }
    }
    if (state.activeTab === 'conciliacion') {
      maybeAutoLoadCloudConcilInbox(g);
    }
  }

  function showCarteraView() {
    if (window.GcoBuilding3D) window.GcoBuilding3D.setActive(false);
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

  const cloudAutoSyncTimers = {};

  function setCloudSyncStatus(status, text) {
    const pill = $('cloud-sync-pill');
    if (!pill) return;
    pill.classList.remove('sync-saving', 'sync-ok', 'sync-err', 'badge-muted');
    if (status === 'saving') {
      pill.classList.add('sync-saving');
      pill.textContent = text || '⏳ Guardando en nube...';
    } else if (status === 'ok') {
      pill.classList.add('sync-ok');
      pill.textContent = text || ('☁️ Nube ' + new Date().toTimeString().slice(0, 5));
    } else if (status === 'err') {
      pill.classList.add('sync-err');
      pill.textContent = text || '⚠️ Pendiente nube';
    } else {
      pill.classList.add('badge-muted');
      pill.textContent = text || '☁️ Nube OK';
    }
  }

  function scheduleCloudAutoSync(g) {
    if (!g || !g.edificioId || !state.token || !state.backendSupportsIntranet) return;
    const edId = g.edificioId;
    if (cloudAutoSyncTimers[edId]) clearTimeout(cloudAutoSyncTimers[edId]);
    setCloudSyncStatus('saving', '⏳ Sincronizando ' + edId + '...');
    cloudAutoSyncTimers[edId] = setTimeout(async () => {
      delete cloudAutoSyncTimers[edId];
      try {
        const curG = state.gemelosById[edId] || g;
        const clean = JSON.parse(JSON.stringify(curG));
        delete clean._localOnly;
        delete clean._dirtyConvenios;
        delete clean._dirtyCheckpoints;
        const res = await apiPost({
          action: 'saveGemeloBuilding',
          token: state.token,
          gemelo: clean,
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Error de respaldo en Sheets');
        if (state.gemelosById[edId]) {
          delete state.gemelosById[edId]._localOnly;
          delete state.gemelosById[edId]._dirtyCheckpoints;
          delete state.gemelosById[edId]._dirtyConvenios;
          if (res.gemelo && res.gemelo.actualizadoEn) {
            state.gemelosById[edId].actualizadoEn = res.gemelo.actualizadoEn;
          }
          persistLocalGemelo(state.gemelosById[edId], { skipCloud: true });
        }
        setCloudSyncStatus('ok', '☁️ Nube ' + new Date().toTimeString().slice(0, 5));
      } catch (err) {
        setCloudSyncStatus('err', '⚠️ Solo local (' + edId + ')');
      }
    }, 1200);
  }

  function persistLocalGemelo(g, opts) {
    if (!g || !g.edificioId) return;
    const localMap = loadLocalMap(LOCAL_GEMELOS_KEY, {});
    localMap[g.edificioId] = g;
    saveLocalMap(LOCAL_GEMELOS_KEY, localMap);
    if (!opts || !opts.skipCloud) {
      scheduleCloudAutoSync(g);
    }
  }

  async function syncCurrentToCloud() {
    const g = getCurrentGemelo();
    if (!g) return;
    if (!state.backendSupportsIntranet) {
      persistLocalGemelo(g, { skipCloud: true });
      alert('Guardado en tu navegador. Para guardarlo en Google Sheets, recuerda actualizar backend/Code.gs en Apps Script.');
      return;
    }
    if (cloudAutoSyncTimers[g.edificioId]) {
      clearTimeout(cloudAutoSyncTimers[g.edificioId]);
      delete cloudAutoSyncTimers[g.edificioId];
    }
    const btn = $('btn-save-gemelo-cloud');
    btn.disabled = true;
    btn.textContent = 'Guardando...';
    setCloudSyncStatus('saving', '⏳ Guardando ' + g.edificioId + '...');
    try {
      const clean = JSON.parse(JSON.stringify(g));
      delete clean._localOnly;
      delete clean._dirtyConvenios;
      delete clean._dirtyCheckpoints;
      const res = await apiPost({
        action: 'saveGemeloBuilding',
        token: state.token,
        gemelo: clean,
      });
      if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo guardar en Sheets.');
      state.gemelosById[g.edificioId] = res.gemelo || clean;
      persistLocalGemelo(state.gemelosById[g.edificioId], { skipCloud: true });
      setCloudSyncStatus('ok', '☁️ Nube ' + new Date().toTimeString().slice(0, 5));
      showBanner('Cambios guardados en Google Sheets (' + g.nombre + ').', false);
      openBuilding(g.edificioId);
    } catch (err) {
      persistLocalGemelo(g, { skipCloud: true });
      setCloudSyncStatus('err', '⚠️ Error nube');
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
    renderTabCalendario();
    renderTabDirectorio();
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

  function getUnitLegalProtection(g, unitCode) {
    const protMap = (g && g.emergenciasChecklist && g.emergenciasChecklist.proteccionesLegales) || {};
    const k = extractUnitFinKey(unitCode);
    return protMap[k] || protMap[norm(unitCode)] || {};
  }

  function hasActiveConvenioForUnit(g, unitCode) {
    const convs = (g && g.emergenciasChecklist && Array.isArray(g.emergenciasChecklist.convenios)) ? g.emergenciasChecklist.convenios : [];
    const uk = extractUnitFinKey(unitCode);
    return convs.some((c) => norm(c.estado) === 'vigente' && extractUnitFinKey(c.unidad) === uk);
  }

  function getUnitNumFromCode(code) {
    const m = String(code || '').match(/(\d{2,4})/);
    return m ? Number(m[1]) : 0;
  }

  function buildCommunityGGCCBaselinesIntranet(g, activePer) {
    const units = (g && g.finanzasGC && Array.isArray(g.finanzasGC.unidades)) ? g.finanzasGC.unidades : [];
    const rawMeses = (g && g.finanzasGC && Array.isArray(g.finanzasGC.meses)) ? g.finanzasGC.meses : [];
    const allPeriods = rawMeses.map((m) => String((m && m.periodo) || '')).filter(Boolean).sort();
    const candidatePeriods = activePer
      ? allPeriods.filter((p) => p <= activePer)
      : allPeriods;
    if (activePer && candidatePeriods.indexOf(activePer) === -1) candidatePeriods.push(activePer);
    candidatePeriods.sort();

    const minValidUnits = Math.max(10, Math.floor(units.length * 0.5));
    let refPer = activePer || (candidatePeriods.length ? candidatePeriods[candidatePeriods.length - 1] : '');
    for (let i = candidatePeriods.length - 1; i >= 0; i--) {
      const p = candidatePeriods[i];
      let validCnt = 0;
      for (let j = 0; j < units.length; j++) {
        const hp = units[j] && units[j].historial && units[j].historial[p];
        const tmP = Number(hp ? hVal(hp, 'totalMes', 'tm') : 0);
        if (tmP >= 25000 && tmP <= 600000) validCnt++;
      }
      if (validCnt >= minValidUnits) {
        refPer = p;
        break;
      }
    }

    const cleanUnits = [];
    const allValidUnits = [];
    units.forEach((u) => {
      const h = (u.historial && refPer && u.historial[refPer]) ? u.historial[refPer] : null;
      if (!h) return;
      const tm = Number(hVal(h, 'totalMes', 'tm') || 0);
      if (tm < 25000 || tm > 600000) return;
      const sp = Number(hVal(h, 'saldoPendiente', 'sp') || 0);
      const mm = Number(hVal(h, 'mesesMora', 'mm') || 0);
      allValidUnits.push({ u, tm });
      if (sp <= tm || mm === 0) cleanUnits.push({ u, tm });
    });

    const sourceList = cleanUnits.length >= 10 ? cleanUnits : allValidUnits;
    let sumAll = 0;
    let cntAll = 0;
    const colSums = {};
    sourceList.forEach(({ u, tm }) => {
      sumAll += tm;
      cntAll += 1;
      const num = getUnitNumFromCode(u.unidad);
      if (num >= 100) {
        const col = String(num % 100).padStart(2, '0');
        if (!colSums[col]) colSums[col] = { sum: 0, count: 0 };
        colSums[col].sum += tm;
        colSums[col].count += 1;
      }
    });
    const fallbackCom = cntAll > 0
      ? Math.round(sumAll / cntAll)
      : (norm(g && g.edificioId) === 'sc-3910m' ? 135000 : (norm(g && g.edificioId) === 'ap-8492k' ? 95000 : 100000));
    const byColumn = {};
    Object.keys(colSums).forEach((col) => {
      byColumn[col] = Math.round(colSums[col].sum / colSums[col].count);
    });
    return { communityAvg: fallbackCom, byColumn, refPer };
  }

  function evaluateUnitLegalStatusIntranet(g, finUnit, activePer, baselines) {
    const hist = (finUnit && finUnit.historial) || {};
    const h = (activePer && hist[activePer]) ? hist[activePer] : null;
    const tm = Number(h ? hVal(h, 'totalMes', 'tm') : 0);
    const sp = h ? Number(hVal(h, 'saldoPendiente', 'sp') || 0) : Math.max(0, -Number((finUnit && finUnit.balanceActual) || 0));
    const ca = h ? Number(hVal(h, 'capitalAtrasado', 'ca') || 0) : 0;
    const moraCF = h ? Number(hVal(h, 'mesesMora', 'mm') || 0) : (sp > 5000 ? 1 : 0);
    const pg = h ? Number(hVal(h, 'pagado', 'pg') || 0) : 0;

    const minReasonableTm = (baselines && baselines.communityAvg) ? baselines.communityAvg * 0.4 : 0;
    const isTmValid = (val) => val >= 25000 && val <= 600000 && (!minReasonableTm || val >= minReasonableTm);

    let ggccMensual = 0;
    if (isTmValid(tm) && (!baselines || !baselines.refPer || baselines.refPer === activePer)) {
      ggccMensual = tm;
    }
    if (ggccMensual <= 0 && baselines && baselines.refPer && hist[baselines.refPer]) {
      const tmRef = Number(hVal(hist[baselines.refPer], 'totalMes', 'tm') || 0);
      if (isTmValid(tmRef)) ggccMensual = tmRef;
    }
    if (ggccMensual <= 0) {
      const histPers = Object.keys(hist).sort().reverse();
      for (let i = 0; i < histPers.length; i++) {
        const tmH = Number(hVal(hist[histPers[i]], 'totalMes', 'tm') || 0);
        if (isTmValid(tmH)) {
          ggccMensual = tmH;
          break;
        }
      }
    }
    const num = getUnitNumFromCode(finUnit && finUnit.unidad);
    if (ggccMensual <= 0 && num >= 100 && baselines && baselines.byColumn) {
      const col = String(num % 100).padStart(2, '0');
      if (baselines.byColumn[col] >= 25000) ggccMensual = baselines.byColumn[col];
    }
    if (ggccMensual <= 0) ggccMensual = (baselines && baselines.communityAvg) || 100000;

    const baseCapitalCorte = sp <= 0 ? 0 : (ca > 0 ? Math.min(ca, sp) : sp);
    const umbralCorte3GGCC = Math.round(ggccMensual * 3);
    const mesesRealesEquivalentes = ggccMensual > 0 ? Math.round((baseCapitalCorte / ggccMensual) * 10) / 10 : 0;
    const cumpleCorteMonto = baseCapitalCorte > 0 && baseCapitalCorte >= umbralCorte3GGCC;

    const prot = getUnitLegalProtection(g, finUnit && finUnit.unidad);
    const isElectro = Boolean(prot.electrodependiente);
    const hasConvenio = hasActiveConvenioForUnit(g, finUnit && finUnit.unidad);
    let bloqueoLegalCorte = null;
    if (isElectro) bloqueoLegalCorte = 'ELECTRODEPENDIENTE';
    else if (hasConvenio) bloqueoLegalCorte = 'CONVENIO_VIGENTE';

    const cumpleCorteLegal = cumpleCorteMonto && bloqueoLegalCorte === null;
    const alertaErroneaCF = moraCF >= 3 && !cumpleCorteMonto;
    const esHabilAsamblea = sp < 5000 || moraCF === 0 || hasConvenio;

    return {
      ggccMensual,
      saldoPendiente: sp,
      capitalAtrasado: ca,
      pagado: pg,
      moraCF,
      baseCapitalCorte,
      umbralCorte3GGCC,
      mesesRealesEquivalentes,
      cumpleCorteMonto,
      isElectro,
      hasConvenio,
      bloqueoLegalCorte,
      cumpleCorteLegal,
      alertaErroneaCF,
      esHabilAsamblea,
      proteccionNota: String(prot.nota || ''),
    };
  }

  function findControlUnitDetails(g, unitCode) {
    const ctrl = findControlDataForGemelo(g);
    const uk = extractUnitFinKey(unitCode);
    const rawUnits = (ctrl && Array.isArray(ctrl.units)) ? ctrl.units : [];
    return rawUnits.find((u) => extractUnitFinKey(u.unidad) === uk) || null;
  }

  function openNewConvenioModal(g, presetUnit, presetAmount, onDone) {
    if (!g) return;
    openModal(
      '⚖️ Registrar Convenio de Pago — ' + g.nombre,
      '<form id="add-conv-form" class="stack-form">' +
        '<div class="two-col-grid">' +
          '<label class="field"><span>Unidad (N° Depto / Oficina)</span><input name="unidad" value="' + esc(presetUnit || '') + '" placeholder="Ej. 304" required></label>' +
          '<label class="field"><span>Monto Pactado (CLP)</span><input name="montoTotal" type="number" min="1" value="' + esc(presetAmount > 0 ? Math.round(presetAmount) : '') + '" required></label>' +
          '<label class="field"><span>Total Cuotas</span><input name="cuotasTotales" type="number" min="1" max="24" value="3" required></label>' +
          '<label class="field"><span>Próximo Vencimiento</span><input name="proximoVencimiento" type="date" value="' + new Date().toISOString().slice(0, 10) + '"></label>' +
        '</div>' +
        '<label class="field"><span>Condiciones / Nota</span><input name="nota" placeholder="Ej. Pie $150.000 + 3 cuotas junto con GC"></label>' +
        '<button type="submit" class="btn-emerald">💾 Guardar Convenio</button>' +
      '</form>'
    );
    $('add-conv-form').onsubmit = (e) => {
      e.preventDefault();
      const fm = e.target;
      if (!g.emergenciasChecklist) g.emergenciasChecklist = {};
      if (!Array.isArray(g.emergenciasChecklist.convenios)) g.emergenciasChecklist.convenios = [];
      g.emergenciasChecklist.convenios.unshift({
        id: 'CONV-' + Date.now(),
        unidad: fm.unidad.value.trim(),
        montoTotal: Number(fm.montoTotal.value || 0),
        cuotasTotales: Number(fm.cuotasTotales.value || 1),
        cuotasPagadas: 0,
        proximoVencimiento: fm.proximoVencimiento.value,
        nota: fm.nota.value.trim(),
        estado: 'Vigente',
      });
      g._dirtyConvenios = true;
      persistLocalGemelo(g);
      closeModal();
      if (typeof onDone === 'function') onDone();
      else {
        renderConveniosPanel(g);
        syncCurrentToCloud();
      }
    };
  }

  function openUnitHistoryModal(g, unitCode) {
    const finMap = getFinUnitMap(g);
    const uk = extractUnitFinKey(unitCode);
    const finUnit = finMap[uk] || finMap[norm(unitCode)];
    const ctrlUnit = findControlUnitDetails(g, unitCode);
    const dictMatches = (state.cfDiccionario || []).filter((d) => norm(d.edificioId) === norm(g.edificioId) && extractUnitFinKey(d.unidad) === uk);
    const logMatches = (state.cfLogPagos || []).filter((p) => norm(p.edificioId) === norm(g.edificioId) && extractUnitFinKey(p.unidad) === uk);
    const convMatches = ((g.emergenciasChecklist && g.emergenciasChecklist.convenios) || []).filter((c) => extractUnitFinKey(c.unidad) === uk);

    const meses = (g.finanzasGC && g.finanzasGC.meses) || [];
    const activePer = state.finPeriod || (meses.length ? meses[meses.length - 1].periodo : '');
    const baselines = buildCommunityGGCCBaselinesIntranet(g, activePer);
    const legal = finUnit ? evaluateUnitLegalStatusIntranet(g, finUnit, activePer, baselines) : null;
    const prot = getUnitLegalProtection(g, unitCode);
    const hist = (finUnit && finUnit.historial) || {};
    const histCount = Object.keys(hist).length;
    const subs = ((finUnit && finUnit.subunidades) || []).map((s) => s.nombre + ' (' + ((Number(s.prorrateo || 0) * 100).toFixed(3)) + '%)').join(', ');

    const waPhone = (ctrlUnit && Array.isArray(ctrlUnit.phones) && ctrlUnit.phones[0]) ? String(ctrlUnit.phones[0]).replace(/\D/g, '') : '';
    const waLink = waPhone ? ('https://wa.me/' + (waPhone.length === 8 ? ('569' + waPhone) : (waPhone.length === 9 ? ('56' + waPhone) : waPhone))) : '';
    const mailPrimary = (ctrlUnit && Array.isArray(ctrlUnit.emails) && ctrlUnit.emails[0]) ? ctrlUnit.emails[0] : '';

    let legalHtml = '';
    if (legal) {
      const cutBadge = legal.isElectro
        ? '<span class="badge-pill badge-electro">⚡ Electrodependiente (Corte Prohibido Ley 21.304)</span>'
        : (legal.hasConvenio
          ? '<span class="badge-pill">🤝 Bloqueado por Convenio Vigente</span>'
          : (legal.alertaErroneaCF
            ? '<span class="badge-pill badge-warn">⚠️ CF marca 3+ meses pero debe ' + legal.mesesRealesEquivalentes + ' GGCC (&lt; 3 GGCC)</span>'
            : (legal.cumpleCorteLegal
              ? '<span class="badge-pill badge-crit">⚖️ Corte Eléctrico Legalmente Habilitado (≥3 GGCC)</span>'
              : '<span class="badge-pill badge-muted">✓ Sin causal legal de corte</span>')));
      const voteBadge = legal.esHabilAsamblea
        ? '<span class="badge-pill">🗳️ Hábil Asamblea (Art. 15/17)</span>'
        : '<span class="badge-pill badge-warn">🚫 Inhábil Asamblea (Art. 15/17)</span>';

      legalHtml =
        '<div class="u360-legal-box">' +
          '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;gap:8px;">' +
            '<strong>⚖️ Escudo Legal Corte Eléctrico &amp; Protección (Ley 21.442 / 21.304)</strong>' +
            '<div class="u360-pill-row" style="margin:0;">' + cutBadge + ' ' + voteBadge + '</div>' +
          '</div>' +
          '<div class="muted-text" style="font-size:0.79rem;margin-top:6px;">GGCC Mensual base: <strong>' + fmtClp(legal.ggccMensual) + '</strong> · Umbral 3 GGCC: <strong>' + fmtClp(legal.umbralCorte3GGCC) + '</strong> · Capital vencido: <strong>' + fmtClp(legal.baseCapitalCorte) + '</strong> (' + legal.mesesRealesEquivalentes + ' meses reales)</div>' +
          '<div class="row-actions" style="margin-top:10px;flex-wrap:wrap;gap:10px;">' +
            '<label class="u360-toggle"><input type="checkbox" id="u360-electro-chk"' + (prot.electrodependiente ? ' checked' : '') + '> <span>⚡ Residente Electrodependiente (prohíbe corte eléctrico)</span></label>' +
            '<input type="text" id="u360-electro-nota" value="' + esc(prot.nota || '') + '" placeholder="Nota médica / respaldo SEC..." style="flex:1;min-width:190px;padding:6px 9px;font-size:0.8rem;">' +
            '<button type="button" id="btn-u360-save-prot" class="btn-ghost btn-sm">💾 Guardar Protección</button>' +
            '<button type="button" id="btn-u360-add-conv" class="btn-emerald btn-sm">+ Pactar Convenio</button>' +
          '</div>' +
        '</div>';
    }

    const contactHtml =
      '<div class="u360-legal-box">' +
        '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;">' +
          '<strong>👤 Contacto, Pagadores Habituales &amp; Diccionario (' + dictMatches.length + ')</strong>' +
          '<div class="row-actions">' +
            (waLink ? ('<a href="' + esc(waLink) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">💬 WhatsApp ↗</a>') : '') +
            (mailPrimary ? ('<a href="mailto:' + esc(mailPrimary) + '" class="btn-ghost btn-sm">✉️ Correo ↗</a>') : '') +
          '</div>' +
        '</div>' +
        (ctrlUnit ? ('<div class="muted-text" style="font-size:0.8rem;margin-top:4px;">Titular CF: <strong>' + esc(ctrlUnit.residente || '--') + '</strong>' + (ctrlUnit.rut ? (' · RUT ' + esc(ctrlUnit.rut)) : '') + (waPhone ? (' · Tel: +' + esc(waPhone)) : '') + (mailPrimary ? (' · ' + esc(mailPrimary)) : '') + '</div>') : '<div class="muted-text" style="font-size:0.78rem;margin-top:4px;">Cartola anonimizada activa (usa Directorio o GCO Control para vincular datos privados).</div>') +
        (dictMatches.length > 0
          ? '<div class="u360-pill-row">' + dictMatches.map((d) => '<span class="badge-pill ' + (d.multiUnidad ? 'badge-warn' : 'badge-muted') + '">' + esc(d.tipoClave) + ': ' + esc(d.clave) + ' (' + (d.pagosHist || 1) + 'x' + (d.multiUnidad ? ' · Multi-Unidad' : '') + ')</span>').join('') + '</div>'
          : '') +
        (convMatches.length > 0
          ? '<div class="muted-text" style="font-size:0.79rem;margin-top:6px;"><strong>Convenios de esta unidad:</strong> ' + convMatches.map((c) => esc(c.estado) + ' ' + fmtClp(c.montoTotal) + ' (' + c.cuotasPagadas + '/' + c.cuotasTotales + ')').join(' · ') + '</div>'
          : '') +
        (logMatches.length > 0
          ? '<div class="muted-text" style="font-size:0.79rem;margin-top:6px;"><strong>Últimos abonos conciliados vía API:</strong> ' + logMatches.slice(0, 4).map((p) => esc(p.fecha) + ' ' + fmtClp(p.monto) + (p.operacion ? (' Op.' + esc(p.operacion)) : '')).join(' · ') + '</div>'
          : '') +
      '</div>';

    let html = '';
    const meterU360Html = buildUnitMeterSectionHtml(g, finUnit ? finUnit.unidad : unitCode);
    if (!finUnit && dictMatches.length === 0 && logMatches.length === 0 && !ctrlUnit && !meterU360Html) {
      html = '<p class="muted-text">No hay registros financieros cargados para esta unidad en ComunidadFeliz.</p>';
    } else {
      if (finUnit) {
        html +=
          '<div class="kpi-strip" style="margin-bottom:14px;">' +
            '<div class="kpi-box"><div class="kpi-label">Prorrateo Total</div><div class="kpi-val">' + esc(Number(finUnit.prorrateoPct || 0).toFixed(3)) + '%</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Balance Actual</div><div class="kpi-val" style="color:' + (finUnit.balanceActual < 0 ? 'var(--red)' : 'var(--emerald)') + ';">' + fmtClp(finUnit.balanceActual) + '</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Subunidades</div><div class="kpi-val" style="font-size:0.95rem;">' + esc(subs || 'Sin subunidades') + '</div></div>' +
          '</div>';
      }
      html += legalHtml + contactHtml + meterU360Html;
      if (finUnit) {
        html +=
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
      }
    }

    openModal('Ficha 360° — Unidad ' + (finUnit ? finUnit.unidad : unitCode), html);

    const saveProtBtn = $('btn-u360-save-prot');
    if (saveProtBtn) {
      saveProtBtn.addEventListener('click', async () => {
        if (!g.emergenciasChecklist) g.emergenciasChecklist = {};
        if (!g.emergenciasChecklist.proteccionesLegales || typeof g.emergenciasChecklist.proteccionesLegales !== 'object') {
          g.emergenciasChecklist.proteccionesLegales = {};
        }
        const electroOn = Boolean($('u360-electro-chk') && $('u360-electro-chk').checked);
        const notaVal = String(($('u360-electro-nota') && $('u360-electro-nota').value) || '').trim();
        if (electroOn || notaVal) {
          g.emergenciasChecklist.proteccionesLegales[uk] = {
            electrodependiente: electroOn,
            nota: notaVal,
            actualizadoEn: new Date().toISOString().slice(0, 10),
          };
        } else {
          delete g.emergenciasChecklist.proteccionesLegales[uk];
        }
        persistLocalGemelo(g);
        renderTabFinanzas();
        renderTabAsamblea();
        await syncCurrentToCloud();
        openUnitHistoryModal(g, unitCode);
      });
    }
    const addConvBtn = $('btn-u360-add-conv');
    if (addConvBtn) {
      addConvBtn.addEventListener('click', () => {
        openNewConvenioModal(g, (finUnit ? finUnit.unidad : unitCode), legal ? legal.saldoPendiente : 0, () => {
          renderTabFinanzas();
          renderTabAsamblea();
          syncCurrentToCloud();
        });
      });
    }
  }
  const openUnit360Modal = openUnitHistoryModal;

  /* ======================================================================
     TAB 1: EDIFICIO & PISOS
     ====================================================================== */
  function getEquiposForBuilding(edificioId) {
    const snap = state.adminSnapshot || {};
    return (snap.equipos || []).filter((eq) => norm(eq.edificioId) === norm(edificioId));
  }

  function normLevelToken(raw) {
    const s = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!s) return '';
    const mSub = s.match(/^(?:-|S[-_]?|SUB(?:TERRANEO)?[-_]?|ZOCALO[-_]?|SOTANO[-_]?)(\d+)$/);
    if (mSub) return '-' + Number(mSub[1]);
    const mPiso = s.match(/^(?:P[-_]?|PISO[-_]?|NIVEL[-_]?)?(\d+)$/);
    if (mPiso) return String(Number(mPiso[1]));
    return s;
  }

  function isPreviewablePlanFile(a) {
    if (!a) return false;
    const t = norm(a.tipo);
    if (t === 'pdf') return true;
    return /\.pdf(\?|$)/i.test(String(a.nombre || ''));
  }

  function planMatchesNivel(planoNivel, targetNivel) {
    const pn = String(planoNivel || '').trim();
    const tn = normLevelToken(targetNivel);
    if (!pn || !tn) return false;
    if (normLevelToken(pn) === tn) return true;
    const parts = pn.indexOf(',') !== -1 ? pn.split(',') : [pn];
    for (let i = 0; i < parts.length; i++) {
      const part = String(parts[i] || '').trim();
      if (!part) continue;
      if (normLevelToken(part) === tn) return true;
      const range = part.match(/^([A-Za-z-]*\d+)\s*[-–]\s*([A-Za-z-]*\d+)$/);
      if (range && !/^S[-_]?\d+/i.test(part) && !/^P[-_]?\d+/i.test(part)) {
        const rStart = Number(normLevelToken(range[1]));
        const rEnd = Number(normLevelToken(range[2]));
        const tNum = Number(tn);
        if (isFinite(rStart) && isFinite(rEnd) && isFinite(tNum) && tNum >= Math.min(rStart, rEnd) && tNum <= Math.max(rStart, rEnd)) {
          return true;
        }
      }
    }
    return false;
  }

  function formatLevelUnitsSummary(units) {
    let deptos = 0, ofi = 0, bod = 0, est = 0;
    (units || []).forEach((u) => {
      const d = norm(u && u.destino);
      if (d.indexOf('bodega') !== -1) bod++;
      else if (d.indexOf('estac') !== -1) est++;
      else if (d.indexOf('oficina') !== -1 || d.indexOf('local') !== -1) ofi++;
      else deptos++;
    });
    const parts = [];
    if (deptos > 0) parts.push(deptos + (deptos === 1 ? ' depto' : ' deptos'));
    if (ofi > 0) parts.push(ofi + (ofi === 1 ? ' oficina' : ' oficinas'));
    if (bod > 0) parts.push(bod + ' bod.');
    if (est > 0) parts.push(est + ' estac.');
    return parts.length > 0 ? parts.join(' · ') : ((units || []).length + ' unid.');
  }

  function buildMedidoresViewMap(g, activeAguaPer) {
    const med = g && g.finanzasGC && g.finanzasGC.medidores;
    if (!med || !Array.isArray(med.unidades) || med.unidades.length === 0) {
      return { hasData: false, map: {}, maxM3: 0, meses: [], periodLabel: '', topUnits: [], anomalias: [], trabadosCount: 0, saltosCount: 0, activePer: '__AVG__' };
    }
    const meses = Array.isArray(med.meses) ? med.meses : [];
    const reqPer = activeAguaPer || '__AVG__';
    const mIdx = reqPer === '__AVG__' ? -1 : meses.findIndex((m) => m.p === reqPer);
    const useAvg = mIdx < 0;
    const periodLabel = useAvg ? ('Prom. ' + meses.length + 'm') : String(meses[mIdx].p);
    const map = {};
    let maxM3 = 0;
    let trabadosCount = 0;
    let saltosCount = 0;
    const ranked = [];
    const anomalias = [];
    med.unidades.forEach((u) => {
      const k = extractUnitFinKey(u.u);
      if (!k) return;
      const hist = Array.isArray(u.h) ? u.h : [];
      const val = useAvg ? Number(u.avg || 0) : Number(hist[mIdx] || 0);
      const prevVal = (!useAvg && mIdx > 0) ? Number(hist[mIdx - 1] || 0) : null;
      const avg = Number(u.avg || 0);
      const zc = Number(u.zc || 0);
      const st = String(u.st || 'ok');
      const isTrabado = (st === 'trabado' && val === 0) || (val === 0 && zc >= 3 && avg > 0.4);
      const isSalto = val > 0 && (
        (!useAvg && prevVal !== null && prevVal >= 0.5 && val >= prevVal * 2.0 && val >= 4.5) ||
        (avg >= 0.8 && val >= avg * 1.85 && val >= 4.0) ||
        (avg < 0.8 && val >= 6.0) ||
        (useAvg && st === 'alto' && val >= 6.5)
      );
      const entry = {
        u: String(u.u || ''),
        key: k,
        val: Math.round(val * 10) / 10,
        prevVal: prevVal !== null ? Math.round(prevVal * 10) / 10 : null,
        avg: avg,
        s26: Number(u.s26 || 0),
        zc: zc,
        st: st,
        isTrabado,
        isSalto,
        piso: Number(u.p || 0),
      };
      map[k] = entry;
      if (entry.val > maxM3) maxM3 = entry.val;
      if (entry.st !== 'sin_uso' && entry.val > 0) ranked.push(entry);
      if (isTrabado) {
        trabadosCount++;
        anomalias.push(entry);
      } else if (isSalto) {
        saltosCount++;
        anomalias.push(entry);
      }
    });
    ranked.sort((a, b) => b.val - a.val);
    anomalias.sort((a, b) => (b.isTrabado - a.isTrabado) || (b.val - a.val));
    return {
      hasData: true,
      map,
      maxM3: Math.max(maxM3, 1),
      meses,
      periodLabel,
      topUnits: ranked.slice(0, 8),
      anomalias,
      trabadosCount,
      saltosCount,
      activePer: useAvg ? '__AVG__' : meses[mIdx].p,
    };
  }

  function syncReadingsFromMedidoresModule(g) {
    if (!g) return;
    let comms = [];
    try {
      const raw = localStorage.getItem('gco_medidores_comms_v1');
      if (raw) comms = JSON.parse(raw) || [];
    } catch (_) { comms = []; }
    if (!Array.isArray(comms) || comms.length === 0) {
      alert('No se encontraron comunidades guardadas en el módulo Medidores en este navegador.\n\nAbre "💧 Medidores", carga o guarda tus lecturas mensuales y luego vuelve a pulsar Sincronizar.');
      return;
    }
    const gIdNorm = norm(g.edificioId);
    const gNameNorm = norm(g.nombre);
    const matched = comms.find((c) => {
      const cid = norm(c && c.id);
      const cn = norm(c && c.name);
      return (cid && (gIdNorm.indexOf(cid) === 0 || cid === gIdNorm)) || (cn && (gNameNorm.indexOf(cn) !== -1 || cn.indexOf(gNameNorm) !== -1));
    });
    if (!matched) {
      alert('Se encontraron comunidades en Medidores (' + comms.map((c) => c.name || c.id).join(', ') + '), pero ninguna coincide con "' + g.nombre + '".');
      return;
    }

    const prefix = 'gco_medidores_sess_' + matched.id + '_';
    const sessKeys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf(prefix) === 0) sessKeys.push(k);
    }
    sessKeys.sort();
    if (sessKeys.length === 0) {
      alert('No hay sesiones de lectura guardadas en Medidores para "' + (matched.name || matched.id) + '".');
      return;
    }

    if (!g.finanzasGC) g.finanzasGC = {};
    if (!g.finanzasGC.medidores) g.finanzasGC.medidores = { meses: [], unidades: [] };
    const med = g.finanzasGC.medidores;
    if (!Array.isArray(med.meses)) med.meses = [];
    if (!Array.isArray(med.unidades)) med.unidades = [];

    const unitByKey = {};
    med.unidades.forEach((u) => {
      const uk = extractUnitFinKey(u.u);
      if (uk) unitByKey[uk] = u;
    });

    let importedPeriods = 0;
    let importedReadings = 0;
    sessKeys.forEach((sk) => {
      const period = sk.slice(prefix.length);
      if (!/^\d{4}-\d{2}$/.test(period)) return;
      let sess = null;
      try { sess = JSON.parse(localStorage.getItem(sk)); } catch (_) { sess = null; }
      if (!sess || !Array.isArray(sess.rows) || sess.rows.length === 0) return;

      let pIdx = med.meses.findIndex((m) => m.p === period);
      if (pIdx < 0) {
        pIdx = med.meses.length;
        med.meses.push({ p: period, m3: 0, vm3: 0, gas: 0, gAc: 0, gCf: 0, act: 0, zero: 0 });
        med.unidades.forEach((u) => {
          if (!Array.isArray(u.h)) u.h = [];
          while (u.h.length < pIdx + 1) u.h.push(0);
        });
      }

      let sumM3 = 0;
      let actCnt = 0;
      let zeroCnt = 0;
      sess.rows.forEach((row) => {
        const uLabel = String(row.unit || '').trim();
        const uk = extractUnitFinKey(uLabel);
        if (!uk) return;
        const prev = Number(row.previousReading);
        const curr = Number(row.currentReading);
        if (row.currentReading === '' || row.currentReading === null || isNaN(curr) || isNaN(prev) || curr < prev) return;
        const cons = Math.round((curr - prev) * 10) / 10;
        let uObj = unitByKey[uk];
        if (!uObj) {
          const pisoMatch = uLabel.match(/(\d+)/);
          const num = pisoMatch ? Number(pisoMatch[1]) : 0;
          uObj = {
            u: uLabel,
            p: num >= 100 ? Math.floor(num / 100) : 0,
            l: num % 100,
            s24: 0, s25: 0, s26: 0, avg: 0, zc: 0, st: 'ok',
            h: new Array(med.meses.length).fill(0),
          };
          med.unidades.push(uObj);
          unitByKey[uk] = uObj;
        }
        if (!Array.isArray(uObj.h)) uObj.h = new Array(med.meses.length).fill(0);
        while (uObj.h.length < med.meses.length) uObj.h.push(0);
        uObj.h[pIdx] = cons;
        sumM3 += cons;
        if (cons > 0) actCnt++;
        else zeroCnt++;
        importedReadings++;
      });

      const billing = sess.billing || {};
      const gasInv = Number(billing.gasInvoice || 0);
      const hotPct = Number(billing.hotWaterPct || 0);
      med.meses[pIdx].m3 = Math.round(sumM3 * 10) / 10;
      med.meses[pIdx].act = actCnt;
      med.meses[pIdx].zero = zeroCnt;
      if (gasInv > 0) med.meses[pIdx].gas = gasInv;
      if (gasInv > 0 && hotPct > 0 && sumM3 > 0) {
        med.meses[pIdx].gAc = Math.round(gasInv * (hotPct / 100));
        med.meses[pIdx].vm3 = Math.round(med.meses[pIdx].gAc / sumM3);
      } else if (Number(billing.prevM3Price || 0) > 0) {
        med.meses[pIdx].vm3 = Number(billing.prevM3Price);
      }
      importedPeriods++;
    });

    // Recalcular promedios y racha de ceros
    med.unidades.forEach((u) => {
      const h = Array.isArray(u.h) ? u.h : [];
      const nonEmpty = h.filter((v) => v !== null && v !== undefined && !isNaN(Number(v)));
      u.avg = nonEmpty.length ? Math.round((nonEmpty.reduce((a, b) => a + Number(b), 0) / nonEmpty.length) * 10) / 10 : 0;
      let zc = 0;
      for (let i = h.length - 1; i >= 0; i--) {
        if (Number(h[i] || 0) === 0) zc++;
        else break;
      }
      u.zc = zc;
      if (zc >= 3 && u.avg > 0.4) u.st = 'trabado';
      else if (zc >= h.length && u.avg === 0) u.st = 'sin_uso';
      else if (u.avg >= 5.5) u.st = 'alto';
      else u.st = 'ok';
    });

    if (importedReadings === 0) {
      alert('Se encontraron sesiones en Medidores, pero no había lecturas numéricas válidas (actual ≥ anterior) para importar.');
      return;
    }

    persistLocalGemelo(g);
    renderTabEdificio();
    if (typeof renderTabFinanzas === 'function') renderTabFinanzas();
    if (state.backendSupportsIntranet) syncCurrentToCloud();
    alert('✅ Sincronización completada desde Medidores (' + (matched.name || matched.id) + '):\n• ' + importedPeriods + ' período(s) actualizado(s)\n• ' + importedReadings + ' lectura(s) de unidad importada(s)\n\nEl mapa térmico 2D/3D y el Radar de Anomalías ya reflejan los datos.');
  }

  function renderTabEdificio() {
    const g = getCurrentGemelo();
    const niveles = g.nivelesUnidades || [];
    const stack = $('tower-levels');
    const towerBar = $('tower-filter-bar');
    const finMeses = (g.finanzasGC && g.finanzasGC.meses) || [];
    const finMap = getFinUnitMap(g);
    const isFinLayer = (state.activeLayer === 'morosidad' || state.activeLayer === 'gc');
    const isAguaLayer = state.activeLayer === 'agua';
    const medView = buildMedidoresViewMap(g, state.aguaTimelinePeriod || '__AVG__');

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
    const aguaStrip = $('agua-top-strip');
    if (isAguaLayer && medView.hasData) {
      tlBar.classList.remove('hidden');
      const selTl = $('select-timeline-month');
      selTl.innerHTML = '<option value="__AVG__">🔥 Promedio Histórico (' + medView.meses.length + 'm)</option>' +
        medView.meses.map((m) => '<option value="' + esc(m.p) + '">' + esc(m.p + ' · ' + (m.m3 || 0) + ' m³' + (m.parcial ? ' (parcial)' : '')) + '</option>').join('');
      selTl.value = medView.activePer;
    } else if (isFinLayer && finMeses.length > 0) {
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
    if (aguaStrip) {
      if (isAguaLayer) {
        aguaStrip.classList.remove('hidden');
        if (!medView.hasData) {
          aguaStrip.innerHTML =
            '<div class="agua-legend" style="justify-content:space-between;">' +
              '<span><strong>🔥 Agua Caldera:</strong> Esta comunidad aún no tiene lecturas individuales cargadas.</span>' +
              '<div class="row-actions" style="gap:6px;">' +
                '<button type="button" id="btn-sync-medidores-local" class="chip-btn agua-pill-sync">🔄 Sincronizar desde Medidores</button>' +
                (!isGgccRole() ? '<a href="medidores/" class="chip-btn agua-pill-sync" style="text-decoration:none;">💧 Abrir Medidores ↗</a>' : '') +
              '</div>' +
            '</div>';
          const syncBtnEmpty = $('btn-sync-medidores-local');
          if (syncBtnEmpty) syncBtnEmpty.onclick = () => syncReadingsFromMedidoresModule(g);
        } else {
          const pillsHtml = (state.aguaAnomaliasOnly ? medView.anomalias.slice(0, 10) : medView.topUnits).map((tu) => (
            state.aguaAnomaliasOnly
              ? '<button type="button" class="chip-btn agua-pill-anom" data-agua-unit="' + esc(tu.u) + '" title="Ir al piso de ' + esc(tu.u) + '">' + (tu.isTrabado ? '🟣 ' : '🌸 ') + esc(tu.u) + ' · ' + (tu.isTrabado ? ('0 m³ (' + tu.zc + 'm)') : (tu.val.toFixed(1) + ' m³')) + '</button>'
              : '<button type="button" class="chip-btn agua-pill-hot" data-agua-unit="' + esc(tu.u) + '" title="Ir al piso de ' + esc(tu.u) + '">🔥 ' + esc(tu.u) + ' · ' + tu.val.toFixed(1) + ' m³</button>'
          )).join('');
          aguaStrip.innerHTML =
            '<div class="agua-legend" style="justify-content:space-between;">' +
              '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">' +
                '<strong>' + (state.aguaAnomaliasOnly ? '🟣 Radar Anomalías Caldera' : '🔥 Mapa Térmico Caldera') + ' (' + esc(medView.periodLabel) + '):</strong>' +
                (state.aguaAnomaliasOnly
                  ? '<span><i class="dot" style="background:#A855F7"></i> Trabado (' + medView.trabadosCount + ')</span>' +
                    '<span><i class="dot" style="background:#EC4899"></i> Salto/Fuga (' + medView.saltosCount + ')</span>' +
                    '<span><i class="dot" style="background:#1E293B"></i> Normal</span>'
                  : '<span><i class="dot" style="background:#FF3B1F"></i> Alto (≥6 m³)</span>' +
                    '<span><i class="dot" style="background:#F59E0B"></i> Medio (3.5–5.9)</span>' +
                    '<span><i class="dot" style="background:#06B6D4"></i> Normal</span>' +
                    '<span><i class="dot" style="background:#1E3A5F"></i> 0 m³</span>' +
                    '<span><i class="dot" style="background:#818CF8"></i> Trabado</span>') +
              '</div>' +
              '<div class="row-actions" style="gap:6px;flex-wrap:wrap;">' +
                '<button type="button" id="btn-agua-anomalias" class="chip-btn agua-pill-anom' + (state.aguaAnomaliasOnly ? ' active' : '') + '">🟣 Radar Anomalías (' + medView.anomalias.length + ')</button>' +
                '<button type="button" id="btn-sync-medidores-local" class="chip-btn agua-pill-sync" title="Importar lecturas guardadas en el módulo Medidores de este navegador">🔄 Sincronizar Medidores</button>' +
                (!isGgccRole() ? '<a href="medidores/" class="chip-btn agua-pill-sync" style="text-decoration:none;">💧 Abrir Medidores ↗</a>' : '') +
              '</div>' +
            '</div>' +
            '<div class="agua-top-pills"><span class="muted-text" style="font-size:0.73rem;">' + (state.aguaAnomaliasOnly ? 'Unidades con anomalía:' : 'Top 8 mayor consumo:') + '</span>' + (pillsHtml || '<span class="muted-text" style="font-size:0.74rem;">Sin anomalías detectadas en este período.</span>') + '</div>';
          const anomBtn = $('btn-agua-anomalias');
          if (anomBtn) {
            anomBtn.onclick = () => {
              state.aguaAnomaliasOnly = !state.aguaAnomaliasOnly;
              renderTabEdificio();
            };
          }
          const syncBtn = $('btn-sync-medidores-local');
          if (syncBtn) syncBtn.onclick = () => syncReadingsFromMedidoresModule(g);
          aguaStrip.querySelectorAll('[data-agua-unit]').forEach((b) => {
            b.onclick = () => {
              const targetKey = extractUnitFinKey(b.getAttribute('data-agua-unit'));
              const foundNv = nivelesVisibles.find((n) => (n.unidades || []).some((u) => extractUnitFinKey(u.codigo) === targetKey));
              if (foundNv) {
                state.selectedLevel = foundNv.nivel;
                renderTabEdificio();
              }
            };
          });
        }
      } else {
        aguaStrip.classList.add('hidden');
        aguaStrip.innerHTML = '';
      }
    }

    const wrap3d = $('building-3d-wrap');
    const wrap2d = $('building-2d-wrap');
    const stage3d = $('building-3d-stage');
    const can3d = !!(window.GcoBuilding3D && window.THREE && wrap3d && stage3d && nivelesVisibles.length > 0);
    const use2d = !!(wrap2d && state.buildingViewMode === '2d' && nivelesVisibles.length > 0);
    const use3d = can3d && !use2d && state.buildingViewMode === '3d';
    const activeMode = use3d ? '3d' : (use2d ? '2d' : 'list');
    const modeBar = $('building-view-mode');
    if (modeBar) {
      modeBar.querySelectorAll('[data-view-mode]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-view-mode') === activeMode);
      });
    }
    if (wrap3d) wrap3d.classList.toggle('hidden', !use3d);
    if (wrap2d) wrap2d.classList.toggle('hidden', !use2d);
    stack.classList.toggle('hidden', use3d || use2d);

    if (nivelesVisibles.length === 0) {
      if (window.GcoBuilding3D) window.GcoBuilding3D.setActive(false);
      if (wrap2d) wrap2d.innerHTML = '';
      stack.innerHTML = '<div class="lguc-item"><p>Este edificio aún no tiene estructura de pisos cargada.</p><button type="button" class="btn-emerald btn-sm" id="btn-seed-hint">📥 Importar JSON</button></div>';
      const hint = $('btn-seed-hint');
      if (hint) hint.onclick = () => $('hidden-json-input').click();
      $('level-detail-card').innerHTML = '<p class="muted-text">Selecciona o importa una estructura de pisos para explorar unidades y planos por nivel.</p>';
    } else {
      const planosAll = (g.planos && g.planos.archivos) || [];
      const equiposAll = getEquiposForBuilding(g.edificioId);
      const activePer = state.timelinePeriod || pickDefaultFinPeriod(finMeses);
      const currentNv = nivelesVisibles.find((n) => n.nivel === state.selectedLevel) || nivelesVisibles[0];

      if (use2d) {
        if (window.GcoBuilding3D) window.GcoBuilding3D.setActive(false);
        renderBuilding2DBlueprint(g, currentNv, nivelesVisibles, finMap, activePer, medView);
      } else if (use3d) {
        const initOk = window.GcoBuilding3D.init(stage3d, {
          onSelectLevel: (nivel) => {
            state.selectedLevel = nivel;
            renderTabEdificio();
          },
          onSelectUnit: (nivel, unitCode) => {
            state.selectedLevel = nivel;
            renderTabEdificio();
            const curG = getCurrentGemelo();
            const curFin = curG ? getFinUnitMap(curG) : {};
            if (curG && curFin[extractUnitFinKey(unitCode)]) {
              openUnitHistoryModal(curG, unitCode);
            } else {
              const tiles = $('level-detail-card').querySelectorAll('.unit-tile');
              tiles.forEach((tile) => {
                const st = tile.querySelector('strong');
                if (st && norm(st.textContent) === norm(unitCode)) {
                  tile.style.outline = '2px solid var(--emerald)';
                  tile.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
              });
            }
          },
        });
        if (initOk) {
          window.GcoBuilding3D.setActive(state.activeTab === 'edificio');
          window.GcoBuilding3D.update({
            edificioId: g.edificioId,
            nombre: g.nombre || g.edificioId,
            nivelesVisibles: nivelesVisibles,
            allNiveles: niveles,
            selectedLevel: state.selectedLevel,
            selectedTower: state.selectedTower,
            activeLayer: state.activeLayer,
            activePer: activePer,
            finMap: finMap,
            medMap: medView.map,
            medMaxM3: medView.maxM3,
            medPeriodLabel: medView.periodLabel,
            aguaAnomaliasOnly: !!state.aguaAnomaliasOnly,
            planosAll: planosAll,
            equiposAll: equiposAll,
            criticalPoints: (g.emergenciasChecklist && g.emergenciasChecklist.puntosCriticos) || {},
            explodeFactor: (Number(state.explode3d) || 0) / 100,
            autoRotate: !!state.autoRotate3d,
            showSite: !!state.showSite3d,
            showMep: !!state.showMep3d,
          });
        } else {
          state.buildingViewMode = 'list';
          if (wrap3d) wrap3d.classList.add('hidden');
          stack.classList.remove('hidden');
        }
      } else if (window.GcoBuilding3D) {
        window.GcoBuilding3D.setActive(false);
      }

      stack.innerHTML = nivelesVisibles.map((nv) => {
        const isSub = /^(-|s[-_\s]*\d)/i.test(String(nv.nivel || '').trim());
        const active = nv.nivel === state.selectedLevel ? ' active' : '';
        const subCls = isSub ? ' subterranean' : '';
        const units = nv.unidades || [];
        const levelPlanos = planosAll.filter((p) => planMatchesNivel(p.nivel, nv.nivel));

        let metricBadge = '';
        let badgeCls = 'badge-muted';
        if (state.activeLayer === 'unidades') {
          metricBadge = formatLevelUnitsSummary(units);
        } else if (state.activeLayer === 'agua') {
          let sumM3 = 0;
          let hotCnt = 0;
          units.forEach((u) => {
            const me = medView.map[extractUnitFinKey(u.codigo)];
            if (me) {
              sumM3 += Number(me.val || 0);
              if (me.val >= 6 || (medView.maxM3 > 0 && me.val / medView.maxM3 >= 0.68) || (me.st === 'alto' && me.val >= 5)) hotCnt++;
            }
          });
          metricBadge = medView.hasData && sumM3 > 0 ? ('🔥 ' + sumM3.toFixed(1) + ' m³' + (hotCnt ? (' · ' + hotCnt + ' alto') : '')) : 'Sin lectura';
          badgeCls = hotCnt > 0 ? 'badge-crit' : (sumM3 > 0 ? 'badge-warn' : 'badge-muted');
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

      renderLevelDetail(currentNv, g, medView);
    }

    renderCriticalPoints(g);
  }

  function renderLevelDetail(nv, g, medView) {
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
        '<div><h2>' + esc(nv.nombre) + '</h2><p>' + esc(nv.uso) + ' · ' + esc(formatLevelUnitsSummary(units)) + m2Txt + '</p></div>' +
        '<span class="badge-pill">' + esc(nv.codigoCorto || ('Nivel ' + nv.nivel)) + '</span>' +
      '</div>';

    if ((nv.espaciosComunes || []).length > 0) {
      html += '<div style="margin-bottom:12px;"><strong>Espacios e instalaciones del nivel:</strong><div class="chips-wrap" style="margin-top:6px;">' +
        nv.espaciosComunes.map((e) => '<span class="badge-pill badge-blue">' + esc(e) + '</span>').join('') +
      '</div></div>';
    }

    if (levelPlanos.length > 0 || planosAll.length > 0) {
      html += '<div style="margin-bottom:12px;"><strong>Planos asignados a este nivel (' + levelPlanos.length + '):</strong><div class="chips-wrap" style="margin-top:6px;">' +
        levelPlanos.map((p) => {
          if (!p.url) return '<span class="badge-pill badge-muted">📐 ' + esc(p.nombre) + '</span>';
          if (isPreviewablePlanFile(p)) {
            return '<button type="button" class="chip-btn open-plano-btn" data-url="' + esc(p.previewUrl || p.url) + '" data-title="' + esc(p.nombre) + '">📐 ' + esc(p.nombre) + '</button>';
          }
          return '<a href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer" class="chip-btn" style="text-decoration:none;">📥 ' + esc(p.nombre) + ' ↗</a>';
        }).join('') +
        (planosAll.length > 0 ? '<button type="button" class="chip-btn open-all-planos-btn">📂 Ver todos los planos (' + planosAll.length + ')</button>' : '') +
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
          const me = (medView && medView.map) ? medView.map[extractUnitFinKey(u.codigo)] : null;
          let cls = d.indexOf('oficina') !== -1 ? ' oficina' : (d.indexOf('bodega') !== -1 ? ' bodega' : (d.indexOf('estac') !== -1 ? ' estac' : ''));
          let extra = '';
          if (state.activeLayer === 'agua' && medView && medView.hasData && me) {
            if (state.aguaAnomaliasOnly) {
              if (me.isTrabado) {
                cls += ' agua-anom';
                extra = '<div style="margin-top:3px;font-size:0.74rem;color:#F3E8FF;"><strong>🟣 Trabado (0 m³ · ' + me.zc + 'm)</strong></div>';
              } else if (me.isSalto) {
                cls += ' agua-anom';
                extra = '<div style="margin-top:3px;font-size:0.74rem;color:#FCE7F3;"><strong>🌸 Salto: ' + me.val.toFixed(1) + ' m³</strong> (Prom ' + me.avg.toFixed(1) + ')</div>';
              } else {
                extra = '<div style="margin-top:3px;font-size:0.73rem;color:#94A3B8;">Normal: ' + me.val.toFixed(1) + ' m³</div>';
              }
            } else if (me.st === 'trabado' && me.val === 0) {
              cls += ' agua-trabado';
              extra = '<div style="margin-top:3px;font-size:0.74rem;color:#C7D2FE;">⚠️ Trabado (0 m³ · ' + me.zc + 'm)</div>';
            } else if (me.val >= 6 || (medView.maxM3 > 0 && me.val / medView.maxM3 >= 0.68) || (me.st === 'alto' && me.val >= 5)) {
              cls += ' agua-hot';
              extra = '<div style="margin-top:3px;font-size:0.74rem;color:#FFEDD5;"><strong>🔥 ' + me.val.toFixed(1) + ' m³</strong> (Prom ' + me.avg.toFixed(1) + ')</div>';
            } else if (me.val >= 3.5 || (medView.maxM3 > 0 && me.val / medView.maxM3 >= 0.38)) {
              cls += ' agua-warm';
              extra = '<div style="margin-top:3px;font-size:0.74rem;color:#FEF3C7;">🌡️ ' + me.val.toFixed(1) + ' m³ (Prom ' + me.avg.toFixed(1) + ')</div>';
            } else {
              cls += ' agua-cool';
              extra = '<div style="margin-top:3px;font-size:0.74rem;color:#CFFAFE;">💧 ' + me.val.toFixed(1) + ' m³ (Prom ' + me.avg.toFixed(1) + ')</div>';
            }
          } else if (fu) {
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
    $('level-detail-card').querySelectorAll('.open-all-planos-btn').forEach((b) => {
      b.addEventListener('click', () => {
        state.activeTab = 'planos';
        document.querySelectorAll('.tab-btn').forEach((tb) => tb.classList.toggle('active', tb.getAttribute('data-tab') === 'planos'));
        document.querySelectorAll('.tab-pane').forEach((pane) => pane.classList.toggle('hidden', pane.id !== 'tab-planos'));
        renderTabPlanos();
      });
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

  function getBlueprint2dUnitStyle(u, fu, h, activeLayer, maxGc, medEntry, medMaxM3, aguaAnomaliasOnly) {
    const dest = norm(u && u.destino);
    const isEstac = dest.indexOf('estac') !== -1;
    const isBod = dest.indexOf('bodega') !== -1;
    const isLocal = dest.indexOf('local') !== -1;
    const isSvc = dest.indexOf('servicio') !== -1 || dest.indexOf('comun') !== -1 || dest.indexOf('común') !== -1;

    if (activeLayer === 'agua') {
      if (isEstac || isBod) return { fill: 'rgba(30,41,59,0.45)', stroke: '#475569', text: '#94A3B8', label: isEstac ? 'Estac.' : 'Bodega' };
      if (!medEntry) return { fill: aguaAnomaliasOnly ? 'rgba(15,23,42,0.55)' : 'rgba(51,65,85,0.45)', stroke: aguaAnomaliasOnly ? '#334155' : '#64748B', text: '#94A3B8', label: 'Sin lect.' };
      if (aguaAnomaliasOnly) {
        if (medEntry.isTrabado) return { fill: 'rgba(168,85,247,0.62)', stroke: '#E9D5FF', text: '#FAF5FF', label: '🟣 Trab.', hot: true };
        if (medEntry.isSalto) return { fill: 'rgba(236,72,153,0.60)', stroke: '#FBCFE8', text: '#FDF2F8', label: '🌸 +' + Number(medEntry.val || 0).toFixed(1), hot: true };
        return { fill: 'rgba(15,23,42,0.65)', stroke: '#334155', text: '#64748B', label: Number(medEntry.val || 0).toFixed(1) + ' m³' };
      }
      const v = Number(medEntry.val || 0);
      if (medEntry.st === 'trabado' && v === 0) return { fill: 'rgba(99,102,241,0.45)', stroke: '#A5B4FC', text: '#EEF2FF', label: '⚠️ 0 m³' };
      if (v <= 0) return { fill: 'rgba(30,58,95,0.55)', stroke: '#38BDF8', text: '#E0F2FE', label: '0.0 m³' };
      const r = medMaxM3 > 0 ? (v / medMaxM3) : 0;
      if (v >= 6 || r >= 0.68 || (medEntry.st === 'alto' && v >= 5)) {
        return { fill: 'rgba(255,59,31,0.62)', stroke: '#FFA570', text: '#FFF7ED', label: '🔥 ' + v.toFixed(1) + ' m³', hot: true };
      }
      if (v >= 3.5 || r >= 0.38) {
        return { fill: 'rgba(245,158,11,0.46)', stroke: '#FCD34D', text: '#FFFBEB', label: '🌡 ' + v.toFixed(1) + ' m³' };
      }
      return { fill: 'rgba(6,182,212,0.34)', stroke: '#22D3EE', text: '#ECFEFF', label: '💧 ' + v.toFixed(1) + ' m³' };
    }
    if (activeLayer === 'morosidad' && fu && h) {
      const mora = hVal(h, 'mesesMora', 'mm');
      if (mora >= 3) return { fill: 'rgba(239,68,68,0.48)', stroke: '#FCA5A5', text: '#FEF2F2', label: mora + 'm mora' };
      if (mora === 2) return { fill: 'rgba(249,115,22,0.44)', stroke: '#FDBA74', text: '#FFF7ED', label: '2m mora' };
      if (mora === 1) return { fill: 'rgba(234,179,8,0.38)', stroke: '#FDE047', text: '#FEFCE8', label: '1m mora' };
      return { fill: 'rgba(34,197,94,0.36)', stroke: '#86EFAC', text: '#F0FDF4', label: 'Al día' };
    }
    if (activeLayer === 'gc' && fu && h) {
      const tm = hVal(h, 'totalMes', 'tm');
      const ratio = maxGc > 0 ? Math.max(0.18, Math.min(0.85, tm / maxGc)) : 0.35;
      return { fill: 'rgba(52,211,153,' + (0.16 + ratio * 0.56).toFixed(2) + ')', stroke: '#6EE7B7', text: '#ECFDF5', label: fmtClp(tm) };
    }
    if (isEstac) return { fill: 'rgba(56,189,248,0.20)', stroke: '#38BDF8', text: '#E0F2FE', label: 'Estac.' };
    if (isBod) return { fill: 'rgba(167,139,250,0.24)', stroke: '#C4B5FD', text: '#F5F3FF', label: 'Bodega' };
    if (isLocal) return { fill: 'rgba(14,165,233,0.32)', stroke: '#7DD3FC', text: '#F0F9FF', label: 'Local' };
    if (isSvc) return { fill: 'rgba(148,163,184,0.26)', stroke: '#CBD5E1', text: '#F1F5F9', label: 'Servicio' };
    return { fill: 'rgba(16,185,129,0.26)', stroke: '#6EE7B7', text: '#ECFDF5', label: u && u.prorrateoPct ? (Number(u.prorrateoPct).toFixed(3) + '%') : 'Hab.' };
  }

  function renderBuilding2DBlueprint(g, nv, nivelesVisibles, finMap, activePer, medView) {
    const wrap2d = $('building-2d-wrap');
    if (!wrap2d || !nv) return;

    const isDF = String(g.edificioId || '').toUpperCase() === 'DF-1142C' || norm(g.nombre).indexOf('don felipe') !== -1;
    const isVP = String(g.edificioId || '').toUpperCase() === 'VP-1764C' || norm(g.nombre).indexOf('vista plaza') !== -1;
    const nivelStr = String(nv.nivel || '');
    const levelIdx = nivelesVisibles.findIndex((x) => x.nivel === nv.nivel);
    const units = nv.unidades || [];
    const maxGc = units.reduce((acc, u) => {
      const fu = finMap[extractUnitFinKey(u.codigo)];
      const h = (fu && fu.historial && activePer) ? fu.historial[activePer] : null;
      return h ? Math.max(acc, hVal(h, 'totalMes', 'tm')) : acc;
    }, 0);

    const isDfPisoTipo = isDF && /^P-([3-9]|1[0-9]|2[0-4])$/i.test(nivelStr);
    const isDfPiso2 = isDF && /^P-2$/i.test(nivelStr);
    const isDfPiso1 = isDF && /^P-1$/i.test(nivelStr);
    const isDfS1 = isDF && /^S-1$/i.test(nivelStr);
    const isDfS2 = isDF && /^S-2$/i.test(nivelStr);
    const isVpP8 = isVP && /^P-8$/i.test(nivelStr);
    const isVpPisoTipo = isVP && /^P-[2-7]$/i.test(nivelStr);
    const isVpP1 = isVP && /^P-1$/i.test(nivelStr);
    const isVpS1 = isVP && /^S-1$/i.test(nivelStr);
    const isVpS2 = isVP && /^S-2$/i.test(nivelStr);

    const drawRoom = (x, y, w, h, title, sub, fill, stroke, txtColor) => (
      '<g>' +
        '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="6" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.4" stroke-dasharray="4 2"/>' +
        '<text x="' + (x + w / 2) + '" y="' + (y + h / 2 - (sub ? 6 : -3)) + '" text-anchor="middle" fill="' + (txtColor || '#E2E8F0') + '" font-size="11" font-weight="700">' + esc(title) + '</text>' +
        (sub ? '<text x="' + (x + w / 2) + '" y="' + (y + h / 2 + 10) + '" text-anchor="middle" fill="#CBD5E1" font-size="9.5">' + esc(sub) + '</text>' : '') +
      '</g>'
    );

    const drawUnitBox = (u, x, y, w, h, balconySide) => {
      const fu = finMap[extractUnitFinKey(u.codigo)];
      const hi = (fu && fu.historial && activePer) ? fu.historial[activePer] : null;
      const me = (medView && medView.map) ? medView.map[extractUnitFinKey(u.codigo)] : null;
      const st = getBlueprint2dUnitStyle(u, fu, hi, state.activeLayer, maxGc, me, medView ? medView.maxM3 : 8, !!state.aguaAnomaliasOnly);
      const shortCode = String(u.codigo || '').replace(/^Depto\s+/i, '').replace(/^Estac\.\s*/i, 'E-');
      const tipParts = [u.codigo, u.destino || ''];
      if (u.prorrateoPct) tipParts.push('Prorr. ' + Number(u.prorrateoPct).toFixed(3) + '%');
      if (me) tipParts.push('Agua caldera ' + me.val.toFixed(1) + ' m³ (prom. ' + me.avg.toFixed(1) + ' m³)');
      if (hi) {
        tipParts.push('Mes ' + fmtClp(hVal(hi, 'totalMes', 'tm')));
        const m = hVal(hi, 'mesesMora', 'mm');
        tipParts.push(m === 0 ? 'Al día' : (m + 'm mora · Saldo ' + fmtClp(hVal(hi, 'saldoPendiente', 'sp'))));
      }
      const subText = (state.activeLayer === 'morosidad' || state.activeLayer === 'gc' || state.activeLayer === 'agua')
        ? st.label
        : (u.prorrateoPct ? Number(u.prorrateoPct).toFixed(3) + '%' : st.label);
      const balc = balconySide === 'top'
        ? '<rect x="' + (x + 12) + '" y="' + (y - 9) + '" width="' + Math.max(20, w - 24) + '" height="9" rx="2" fill="rgba(125,211,252,0.12)" stroke="rgba(125,211,252,0.55)" stroke-width="1"/>'
        : (balconySide === 'bottom'
          ? '<rect x="' + (x + 12) + '" y="' + (y + h) + '" width="' + Math.max(20, w - 24) + '" height="9" rx="2" fill="rgba(125,211,252,0.12)" stroke="rgba(125,211,252,0.55)" stroke-width="1"/>'
          : '');
      const door = balconySide === 'top'
        ? '<line x1="' + (x + w / 2 - 12) + '" y1="' + (y + h) + '" x2="' + (x + w / 2 + 12) + '" y2="' + (y + h) + '" stroke="#FEF08A" stroke-width="3"/>'
        : (balconySide === 'bottom'
          ? '<line x1="' + (x + w / 2 - 12) + '" y1="' + y + '" x2="' + (x + w / 2 + 12) + '" y2="' + y + '" stroke="#FEF08A" stroke-width="3"/>'
          : '');
      return (
        '<g class="b2d-unit" data-b2d-unit="' + esc(u.codigo) + '">' +
          '<title>' + esc(tipParts.join(' · ')) + '</title>' +
          balc +
          '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="5" fill="' + st.fill + '" stroke="' + st.stroke + '" stroke-width="' + (st.hot ? '2.6' : '1.6') + '"' + (st.hot ? ' filter="url(#b2d-heat-glow)"' : '') + '/>' +
          door +
          '<text x="' + (x + w / 2) + '" y="' + (y + h / 2 - (h >= 54 ? 5 : -3)) + '" text-anchor="middle" fill="' + st.text + '" font-size="' + (w >= 110 ? 13 : (w >= 72 ? 11 : 9.5)) + '" font-weight="800">' + esc(shortCode) + '</text>' +
          (h >= 50 ? '<text x="' + (x + w / 2) + '" y="' + (y + h / 2 + 13) + '" text-anchor="middle" fill="' + st.text + '" opacity="0.88" font-size="' + (w >= 110 ? 9.8 : 8.6) + '">' + esc(subText) + '</text>' : '') +
        '</g>'
      );
    };

    const drawCoreStrip = (y, h, ascLabel, extraLabel) => (
      '<g>' +
        '<rect x="74" y="' + y + '" width="772" height="' + h + '" rx="6" fill="rgba(15,23,42,0.58)" stroke="rgba(148,163,184,0.42)" stroke-width="1.2"/>' +
        '<text x="92" y="' + (y + h / 2 + 4) + '" fill="#94A3B8" font-size="9.5" font-weight="600">PASILLO COMÚN</text>' +
        drawRoom(228, y + 10, 178, h - 20, ascLabel, 'Núcleo vertical', 'rgba(56,189,248,0.18)', '#38BDF8', '#BAE6FD') +
        drawRoom(418, y + 10, 132, h - 20, 'Caja Escala', 'Presurización / Evac.', 'rgba(34,197,94,0.16)', '#4ADE80', '#BBF7D0') +
        drawRoom(562, y + 10, 118, h - 20, 'Red Húmeda/Seca', 'Gabinete + Manguera', 'rgba(239,68,68,0.18)', '#F87171', '#FECACA') +
        drawRoom(692, y + 10, 132, h - 20, 'Shaft Basura', extraLabel || 'Doble bolsa sellada', 'rgba(148,163,184,0.18)', '#CBD5E1', '#E2E8F0') +
      '</g>'
    );

    let bodySvg = '';
    const floorTag = nv.codigoCorto || nv.nivel;

    if (isDfPisoTipo) {
      // Planta real en "H" perpendicular a Av. Bernardo O'Higgins 1142 (calibrada con fotos reales de fachada)
      bodySvg += '<rect x="54" y="34" width="812" height="28" rx="5" fill="rgba(15,23,42,0.86)" stroke="rgba(125,211,252,0.38)"/>';
      bodySvg += '<text x="460" y="52" text-anchor="middle" fill="#7DD3FC" font-size="10.8" font-weight="700" letter-spacing="1.2">FACHADA NORTE · AV. BERNARDO O\'HIGGINS 1142 (LADRILLO TERRACOTA + BALCONES BLANCOS EN "L")</text>';
      // Silueta en "H" con retranqueos laterales (patios de luz) + balcones blancos en "L" en las 4 esquinas
      bodySvg += '<path d="M 110 82 H 810 V 210 H 736 V 326 H 810 V 468 H 110 V 326 H 184 V 210 H 110 Z" fill="rgba(15,23,42,0.52)" stroke="#F1F5F9" stroke-width="2.6"/>';
      // Pilares de ladrillo terracota icónicos
      [[386,74,24,14],[510,74,24,14],[386,462,24,14],[510,462,24,14],[102,202,16,22],[802,202,16,22],[102,312,16,22],[802,312,16,22]].forEach(([bx,by,bw,bh]) => {
        bodySvg += '<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" rx="2" fill="#C25B3F" stroke="#FDBA74" stroke-width="0.6"/>';
      });
      // Balcones corridos blancos en "L" en 4 esquinas
      bodySvg += '<path d="M 96 142 V 70 H 295" fill="none" stroke="#F8FAFC" stroke-width="6" stroke-linecap="square"/>';
      bodySvg += '<path d="M 625 70 H 824 V 142" fill="none" stroke="#F8FAFC" stroke-width="6" stroke-linecap="square"/>';
      bodySvg += '<path d="M 96 408 V 480 H 295" fill="none" stroke="#F8FAFC" stroke-width="6" stroke-linecap="square"/>';
      bodySvg += '<path d="M 625 480 H 824 V 408" fill="none" stroke="#F8FAFC" stroke-width="6" stroke-linecap="square"/>';
      // Patios de luz laterales
      bodySvg += '<text x="147" y="272" text-anchor="middle" fill="#64748B" font-size="8.5" transform="rotate(-90 147 272)">PATIO LUZ PTE.</text>';
      bodySvg += '<text x="773" y="272" text-anchor="middle" fill="#64748B" font-size="8.5" transform="rotate(90 773 272)">PATIO LUZ OTE.</text>';
      // Cuerpo Norte (4 deptos: 2 esquina O'Higgins + 2 ala norte) + Núcleo central + Cuerpo Sur (6 deptos)
      const hPos = [
        [124, 92, 248, 86, 'top'], [548, 92, 248, 86, 'top'],
        [198, 186, 174, 46, null], [548, 186, 174, 46, null],
        [198, 306, 174, 46, null], [548, 306, 174, 46, null],
        [124, 358, 200, 96, 'bottom'], [334, 358, 122, 96, 'bottom'],
        [464, 358, 122, 96, 'bottom'], [596, 358, 200, 96, 'bottom']
      ];
      units.slice(0, 10).forEach((u, i) => { const p = hPos[i]; bodySvg += drawUnitBox(u, p[0], p[1], p[2], p[3], p[4]); });
      // Núcleo Central retranqueado (4 Ascensores Roca + Caja Escala + Red Húmeda + Shaft)
      bodySvg += drawRoom(384, 94, 152, 84, 'Franja Vidriada', 'Vista Av. O\'Higgins', 'rgba(30,58,95,0.45)', '#7DD3FC', '#BAE6FD');
      bodySvg += drawRoom(198, 240, 188, 56, '4 Ascensores Roca', 'Núcleo central', 'rgba(56,189,248,0.20)', '#38BDF8', '#BAE6FD');
      bodySvg += drawRoom(396, 240, 128, 56, 'Caja Escala', 'Presurización', 'rgba(34,197,94,0.18)', '#4ADE80', '#BBF7D0');
      bodySvg += drawRoom(534, 240, 98, 56, 'Red Húm.', 'Gabinete', 'rgba(239,68,68,0.20)', '#F87171', '#FECACA');
      bodySvg += drawRoom(642, 240, 80, 56, 'Shaft', 'Basura', 'rgba(148,163,184,0.20)', '#CBD5E1', '#E2E8F0');
      bodySvg += '<text x="460" y="497" text-anchor="middle" fill="#94A3B8" font-size="10" letter-spacing="1">FACHADA SUR · PATIO INTERIOR / ESTACIONAMIENTOS SUPERFICIE (P1)</text>';
    } else if (isDfPiso2) {
      bodySvg += '<rect x="54" y="34" width="812" height="28" rx="5" fill="rgba(15,23,42,0.86)" stroke="rgba(125,211,252,0.38)"/>';
      bodySvg += '<text x="460" y="52" text-anchor="middle" fill="#7DD3FC" font-size="10.8" font-weight="700">PISO 2 TRANSICIÓN EN "H" · SOBRE PLACA COMERCIAL O\'HIGGINS (HALL EXCLUSIVO 210)</text>';
      bodySvg += '<path d="M 110 82 H 810 V 210 H 736 V 326 H 810 V 468 H 110 V 326 H 184 V 210 H 110 Z" fill="rgba(15,23,42,0.52)" stroke="#F1F5F9" stroke-width="2.2"/>';
      bodySvg += drawRoom(124, 92, 412, 86, 'Terraza / Losa Técnica sobre Placa Comercial P1', 'Sobre Local 2 (1140), Pórtico 1142 y Local 1 (1144)', 'rgba(100,116,139,0.24)', '#94A3B8', '#E2E8F0');
      bodySvg += drawRoom(548, 92, 248, 86, 'Hall Asc. Norponiente', 'Uso exclusivo Depto 210 (Rep. 7.170)', 'rgba(167,139,250,0.24)', '#C4B5FD', '#EDE9FE');
      const u2Pos = [
        [198, 186, 174, 46, null], [548, 186, 174, 46, null],
        [124, 344, 160, 110, 'bottom'], [294, 344, 160, 110, 'bottom'],
        [464, 344, 160, 110, 'bottom'], [634, 344, 162, 110, 'bottom']
      ];
      units.slice(0, 6).forEach((u, i) => { const p = u2Pos[i]; bodySvg += drawUnitBox(u, p[0], p[1], p[2], p[3], p[4]); });
      bodySvg += drawRoom(198, 240, 188, 56, '4 Ascensores Roca', 'Núcleo central', 'rgba(56,189,248,0.20)', '#38BDF8', '#BAE6FD');
      bodySvg += drawRoom(396, 240, 128, 56, 'Caja Escala', 'Presurización', 'rgba(34,197,94,0.18)', '#4ADE80', '#BBF7D0');
      bodySvg += drawRoom(534, 240, 98, 56, 'Red Húm.', 'Gabinete', 'rgba(239,68,68,0.20)', '#F87171', '#FECACA');
      bodySvg += drawRoom(642, 240, 80, 56, 'Shaft', 'Basura', 'rgba(148,163,184,0.20)', '#CBD5E1', '#E2E8F0');
      bodySvg += '<text x="460" y="497" text-anchor="middle" fill="#94A3B8" font-size="10">Sin departamentos 201–204 · Reglamento Rep. 7.170-2016</text>';
    } else if (isDfPiso1) {
      bodySvg += '<rect x="54" y="34" width="812" height="32" rx="5" fill="rgba(15,23,42,0.9)" stroke="rgba(125,211,252,0.48)"/>';
      bodySvg += '<text x="460" y="54" text-anchor="middle" fill="#7DD3FC" font-size="11" font-weight="700" letter-spacing="1.2">AV. BERNARDO O\'HIGGINS 1142 · FRENTE REAL PISO 1 (1140 | PÓRTICO 1142 | 1144)</text>';
      const local2 = units.find((u) => /local\s*2/i.test(u.codigo));
      const local1 = units.find((u) => /local\s*1/i.test(u.codigo));
      const lav = units.find((u) => /lavand/i.test(u.codigo));
      bodySvg += drawRoom(66, 86, 98, 108, 'Acceso', 'Vehicular SEA', 'rgba(248,113,113,0.18)', '#F87171', '#FECACA');
      if (local2) bodySvg += drawUnitBox(local2, 174, 86, 176, 108, null);
      else bodySvg += drawRoom(174, 86, 176, 108, 'Local 2 (1140)', 'AUG-L Clima · Pte.', 'rgba(14,165,233,0.28)', '#7DD3FC');
      // Pórtico blanco en voladizo 1142
      bodySvg += '<rect x="360" y="78" width="220" height="122" rx="6" fill="none" stroke="#F8FAFC" stroke-width="3"/>';
      bodySvg += drawRoom(368, 86, 204, 108, 'Pórtico Blanco 1142', 'Hall Doble Altura + Conserjería', 'rgba(52,211,153,0.24)', '#6EE7B7', '#D1FAE5');
      if (local1) bodySvg += drawUnitBox(local1, 590, 86, 264, 108, null);
      else bodySvg += drawRoom(590, 86, 264, 108, 'Local 1 (1144)', 'Doble altura Ote. · AUG-M Clima', 'rgba(14,165,233,0.28)', '#7DD3FC');
      bodySvg += '<text x="470" y="213" text-anchor="middle" fill="#FDE68A" font-size="9">Marquesina blanca continua · Jardineras laterales · Prohibido custodia llaves Airbnb · Cotizar RFID</text>';

      bodySvg += drawCoreStrip(224, 72, '4 Ascensores Roca', 'Sala Basura P1');
      bodySvg += drawRoom(66, 308, 286, 86, 'Salas Uso Múltiple (2)', 'Pendiente instalar WiFi (23/12/2026)', 'rgba(250,204,21,0.16)', '#FACC15', '#FEF9C3');
      bodySvg += drawRoom(366, 308, 170, 86, 'Sala Computación', 'Espacio común P1', 'rgba(56,189,248,0.15)', '#7DD3FC');
      if (lav) bodySvg += drawUnitBox(lav, 550, 308, 148, 86, null);
      else bodySvg += drawRoom(550, 308, 148, 86, 'Lavandería', 'Servicio común', 'rgba(148,163,184,0.22)', '#CBD5E1');
      bodySvg += drawRoom(712, 308, 142, 86, 'Medidores / TGE', 'Piso 1', 'rgba(251,191,36,0.18)', '#FBBF24', '#FEF3C7');

      // 11 estacionamientos superficie AUG-A..K
      bodySvg += '<text x="460" y="414" text-anchor="middle" fill="#94A3B8" font-size="10" font-weight="700">ESTACIONAMIENTOS SUPERFICIE PATIO SUR (AUG-A A AUG-K · MÁX. 15 KM/H · ALT. 2M)</text>';
      for (let i = 0; i < 11; i++) {
        const lbl = 'AUG-' + String.fromCharCode(65 + i);
        bodySvg += drawRoom(74 + i * 70, 424, 64, 58, lbl, 'P1', 'rgba(56,189,248,0.14)', '#38BDF8', '#BAE6FD');
      }
    } else if (isDfS1) {
      bodySvg += '<rect x="54" y="42" width="812" height="30" rx="5" fill="rgba(15,23,42,0.82)" stroke="rgba(251,191,36,0.38)"/>';
      bodySvg += '<text x="460" y="61" text-anchor="middle" fill="#FDE68A" font-size="11" font-weight="700">SUBTERRÁNEO -1 · SALA DE CALDERAS, GENERADOR EMARESA, TGE Y ESTACIONAMIENTOS</text>';
      bodySvg += drawRoom(74, 92, 232, 118, '🔥 Sala de Calderas', '2 medidores Gassur · Cl. 15ª (30/35/35%)', 'rgba(234,88,12,0.28)', '#FB923C', '#FFEDD5');
      bodySvg += drawRoom(322, 92, 224, 118, '⚡ Generador Emaresa', 'Diésel · ⚠️ SIN mantención vigente', 'rgba(239,68,68,0.28)', '#F87171', '#FEE2E2');
      bodySvg += drawRoom(562, 92, 144, 118, 'TGE / Sala Eléctrica', 'Corte gral. + respaldo', 'rgba(250,204,21,0.20)', '#FACC15', '#FEF9C3');
      bodySvg += drawRoom(722, 92, 124, 118, 'Rampa Vehicular', 'Bajada desde P1', 'rgba(148,163,184,0.20)', '#CBD5E1');
      bodySvg += drawCoreStrip(226, 74, '4 Ascensores Roca', 'Ducto descarga');
      units.forEach((u, i) => {
        const col = i % 6;
        const row = Math.floor(i / 6);
        bodySvg += drawUnitBox(u, 74 + col * 129, 322 + row * 78, 120, 64, null);
      });
    } else if (isDfS2) {
      bodySvg += '<rect x="54" y="42" width="812" height="30" rx="5" fill="rgba(15,23,42,0.82)" stroke="rgba(56,189,248,0.42)"/>';
      bodySvg += '<text x="460" y="61" text-anchor="middle" fill="#BAE6FD" font-size="11" font-weight="700">SUBTERRÁNEO -2 · SALA DE BOMBAS, ESTANQUES ESSBIO, BODEGAS Y ESTACIONAMIENTOS</text>';
      bodySvg += drawRoom(74, 92, 265, 118, '💧 Sala de Bombas', 'Mantención activa · revisar filtraciones', 'rgba(56,189,248,0.26)', '#38BDF8', '#E0F2FE');
      bodySvg += drawRoom(355, 92, 255, 118, '🚰 Estanques Agua Potable', '5 medidores Essbio · sanitización anual', 'rgba(6,182,212,0.22)', '#22D3EE', '#CFFAFE');
      bodySvg += drawRoom(626, 92, 220, 118, 'Bodegas Subterráneas', 'No guardar objetos de valor', 'rgba(167,139,250,0.20)', '#C4B5FD', '#EDE9FE');
      bodySvg += drawCoreStrip(226, 74, '4 Ascensores Roca', 'Foso / Pozo drenaje');
      units.forEach((u, i) => {
        const col = i % 6;
        const row = Math.floor(i / 6);
        bodySvg += drawUnitBox(u, 74 + col * 129, 322 + row * 78, 120, 64, null);
      });
    } else if (isVpP8) {
      // Azotea real Vista Plaza (L5 / A5): Piscina en ALA OESTE, QNC 1 / QNC 2 / SOTS / Terraza Jardín en ALA ESTE
      bodySvg += '<rect x="54" y="34" width="812" height="28" rx="5" fill="rgba(15,23,42,0.86)" stroke="rgba(125,211,252,0.45)"/>';
      bodySvg += '<text x="460" y="52" text-anchor="middle" fill="#7DD3FC" font-size="10.6" font-weight="700">VISTA PLAZA · PISO 8 AZOTEA (L5/A5) · PISCINA OESTE + QUINCHOS 1/2 ESTE + SOTS</text>';
      // Silueta real en "L" escalonada (Norte = Pasaje Arauco, Este = Av. O'Higgins 1764, Oeste = Obispo San Miguel)
      bodySvg += '<path d="M 74 206 H 474 V 104 H 824 V 448 L 74 374 Z" fill="rgba(15,23,42,0.52)" stroke="#38BDF8" stroke-width="2.2" stroke-dasharray="6 3"/>';
      bodySvg += drawRoom(92, 224, 320, 126, 'Deck Solárium Oeste', 'Piscina Panorámica Azotea (Piso 8)', 'rgba(154,107,62,0.28)', '#D6B087', '#FEF3C7');
      bodySvg += drawRoom(112, 244, 248, 72, '🏊 Piscina Oeste (P8)', '10:00–21:30 · Máx. 2 visitas', 'rgba(6,182,212,0.45)', '#22D3EE', '#ECFEFF');
      bodySvg += drawRoom(112, 322, 248, 22, 'Eq. Bomba Piscina', 'A5', 'rgba(100,116,139,0.34)', '#CBD5E1', '#E2E8F0');
      bodySvg += drawRoom(494, 120, 310, 88, '🌿 Terraza Jardín (70,98 m²)', 'Vista Pasaje Arauco / Norte', 'rgba(21,128,61,0.28)', '#4ADE80', '#DCFCE7');
      bodySvg += drawRoom(494, 222, 134, 92, '2 Asc. Fuji', 'Setman + Escala', 'rgba(56,189,248,0.22)', '#38BDF8', '#BAE6FD');
      bodySvg += drawRoom(640, 222, 164, 108, '🍖 Quincho 2 (QNC 2)', 'Ala Oriente · Comedor', 'rgba(200,183,159,0.28)', '#FDE68A', '#FEF9C3');
      bodySvg += drawRoom(494, 326, 174, 92, '🍖 Quincho 1 (QNC 1)', '$30.000 · Gar. $150.000', 'rgba(200,183,159,0.28)', '#FDE68A', '#FEF9C3');
      bodySvg += drawRoom(680, 342, 124, 86, '📡 SOTS', 'Sala Elec. P7', 'rgba(245,158,11,0.25)', '#FBBF24', '#FEF3C7');
      bodySvg += '<text x="460" y="497" text-anchor="middle" fill="#FCA5A5" font-size="10.2" font-weight="700">⚠️ Prohibido ingreso de mascotas en todo el Piso 8 · Este: Av. O\'Higgins 1764 · Oeste: Obispo San Miguel</text>';
    } else if (isVpPisoTipo || isVpP1) {
      // Planta real en "L" escalonada (L3 / L4 / A3 / A4): x01..x04 norte E->O, x05..x08 sur O->E
      bodySvg += '<rect x="54" y="34" width="812" height="28" rx="5" fill="rgba(15,23,42,0.86)" stroke="rgba(248,250,252,0.45)"/>';
      bodySvg += '<text x="460" y="52" text-anchor="middle" fill="#F8FAFC" font-size="10.4" font-weight="700">' + (isVpP1 ? "VISTA PLAZA · PISO 1 (L3/A3) · PÓRTICO BLANCO 1764 ORIENTE + JARDINES EXCLUSIVOS" : ('VISTA PLAZA · ' + esc(nv.nombre || nv.nivel) + ' (L4/A4 · PLANTA EN "L" OFICIAL SCHIAPPACASSE)')) + '</text>';
      if (isVpP1) {
        // Jardines exclusivos norte (103-104) y sur (105-108) + Pórtico oriente
        bodySvg += drawRoom(62, 108, 360, 56, '🌿 Jardines Exclusivos', 'Deptos 103 y 104 (Norte)', 'rgba(21,128,61,0.24)', '#4ADE80', '#DCFCE7');
        bodySvg += drawRoom(62, 398, 636, 56, '🌿 Jardines Exclusivos Sur (Deptos 105–108)', 'Oeste: Rampa Obispo San Miguel', 'rgba(21,128,61,0.24)', '#4ADE80', '#DCFCE7');
        bodySvg += drawRoom(792, 128, 78, 126, '🌲 Arauc.', '1764', 'rgba(21,128,61,0.3)', '#4ADE80', '#DCFCE7');
        bodySvg += drawRoom(792, 260, 78, 108, 'Pórtico Blanco 1764', 'Acceso', 'rgba(248,250,252,0.16)', '#F8FAFC', '#F8FAFC');
        bodySvg += drawRoom(792, 374, 78, 72, '🗿 Esc.', 'Acceso', 'rgba(148,163,184,0.25)', '#CBD5E1', '#E2E8F0');
      }
      bodySvg += '<path d="M 66 174 H 442 V 92 H 782 V 412 L 66 352 Z" fill="rgba(15,23,42,0.52)" stroke="#F8FAFC" stroke-width="2.6"/>';
      const vpUnitMap = {};
      units.forEach((u, idx) => {
        const m = String(u.codigo || '').match(/(\d)$/);
        const d = m ? Number(m[1]) : ((idx % 8) + 1);
        if (!vpUnitMap[d]) vpUnitMap[d] = u;
      });
      // Coordenadas exactas x01..x08 (01 NE, 02 N-centro-E, 03 N-centro-O, 04 NO, 05 SO, 06 S-centro-O, 07 S-centro-E, 08 SE)
      const vpSvgSlots = [
        [1, 636, 102, 136, 126, 'top'],
        [2, 452, 102, 174, 104, 'top'],
        [3, 272, 184, 160, 82, 'top'],
        [4, 76, 184, 186, 82, 'top'],
        [5, 76, 276, 176, 68, 'bottom'],
        [6, 262, 276, 158, 78, 'bottom'],
        [7, 430, 294, 170, 86, 'bottom'],
        [8, 610, 300, 162, 98, 'bottom'],
      ];
      vpSvgSlots.forEach(([digit, x, y, w, h, balc]) => {
        const u = vpUnitMap[digit];
        if (u) bodySvg += drawUnitBox(u, x, y, w, h, balc);
      });
      // Núcleo real Centro-Este: 2 Ascensores Fuji/Setman + Caja Escala + Red Húmeda / Shaft Gas
      bodySvg += drawRoom(452, 214, 90, 68, 'Escala', 'Presuriz.', 'rgba(34,197,94,0.20)', '#4ADE80', '#BBF7D0');
      bodySvg += drawRoom(548, 214, 82, 68, '2 Asc.', 'Setman', 'rgba(56,189,248,0.24)', '#38BDF8', '#BAE6FD');
      bodySvg += drawRoom(636, 234, 136, 58, 'Red Húm. / Gas', 'SIMETEC 05/01', 'rgba(245,158,11,0.20)', '#FBBF24', '#FEF3C7');
      bodySvg += '<text x="460" y="497" text-anchor="middle" fill="#94A3B8" font-size="10">Norte: Pasaje Arauco (conífero poda mun.) · Este: Av. O\'Higgins 1764 · Oeste: Calle Obispo San Miguel</text>';
    } else if (isVpS1) {
      // Subterráneo -1 REAL (A2 / L2): Cooking 1 & 2, Lavandería Lavafull y Gimnasio en CUADRANTE NE + Generador SO
      bodySvg += '<rect x="54" y="34" width="812" height="28" rx="5" fill="rgba(15,23,42,0.82)" stroke="rgba(251,191,36,0.38)"/>';
      bodySvg += '<text x="460" y="52" text-anchor="middle" fill="#FDE68A" font-size="10.4" font-weight="700">VISTA PLAZA S-1 (A2/L2) · COOKING 1 &amp; 2 + LAVAFULL + GIMNASIO (NE) · GENERADOR (SO)</text>';
      bodySvg += '<path d="M 62 76 H 858 V 474 L 62 440 Z" fill="rgba(15,23,42,0.48)" stroke="#64748B" stroke-width="2"/>';
      bodySvg += drawRoom(74, 86, 376, 90, 'Estacionamientos E64–E74 (Norte)', 'Pasaje Arauco', 'rgba(56,189,248,0.12)', '#38BDF8', '#BAE6FD');
      bodySvg += drawRoom(462, 86, 122, 108, '🍳 Cooking 1', 'Inv. blanco', 'rgba(200,183,159,0.28)', '#FDE68A', '#FEF9C3');
      bodySvg += drawRoom(590, 86, 108, 108, '🍳 Cooking 2', 'Inv. negro', 'rgba(200,183,159,0.28)', '#FDE68A', '#FEF9C3');
      bodySvg += drawRoom(704, 86, 72, 108, 'Lavafull', 'Ext.', 'rgba(167,139,250,0.26)', '#C4B5FD', '#EDE9FE');
      bodySvg += drawRoom(782, 86, 68, 108, 'Gimnasio', '06–23h', 'rgba(56,189,248,0.26)', '#7DD3FC', '#E0F2FE');
      bodySvg += drawCoreStrip(206, 66, '2 Ascensores Setman', 'Bicicleteros B33–B49');
      bodySvg += drawRoom(74, 286, 204, 88, '⚡ Generador EPD275CS', 'Cummins QSL-8.9 · H-12', 'rgba(245,158,11,0.28)', '#FBBF24', '#FEF3C7');
      bodySvg += drawRoom(290, 286, 168, 88, 'Sala Basura + B49–B59', 'Subt. -1 SO', 'rgba(148,163,184,0.20)', '#CBD5E1', '#E2E8F0');
      bodySvg += drawRoom(470, 286, 200, 88, 'SOTI / Sala Eléctrica', 'Tablero Sentinas N62/N32', 'rgba(250,204,21,0.20)', '#FACC15', '#FEF9C3');
      bodySvg += drawRoom(682, 286, 164, 88, 'Rampa / Est. Visita', 'Obispo San Miguel', 'rgba(56,189,248,0.14)', '#38BDF8', '#BAE6FD');
      units.slice(0, 6).forEach((u, i) => {
        bodySvg += drawUnitBox(u, 74 + i * 129, 386, 120, 48, null);
      });
    } else if (isVpS2) {
      // Subterráneo -2 REAL (L1): Sala de Bombas (3 bombas Hidroclima) + Estanques + PEAS + Bodegas B1–B48 + E116–E178
      bodySvg += '<rect x="54" y="34" width="812" height="28" rx="5" fill="rgba(15,23,42,0.82)" stroke="rgba(56,189,248,0.42)"/>';
      bodySvg += '<text x="460" y="52" text-anchor="middle" fill="#BAE6FD" font-size="10.4" font-weight="700">VISTA PLAZA S-2 (L1) · SALA DE BOMBAS (3 BOMBAS HIDROCLIMA), ESTANQUES, PEAS Y BODEGAS B1–B48</text>';
      bodySvg += '<path d="M 62 76 H 858 V 474 L 62 440 Z" fill="rgba(15,23,42,0.48)" stroke="#38BDF8" stroke-width="2"/>';
      bodySvg += drawRoom(74, 86, 360, 108, 'Bodegas B1–B48 + Bicicleteros B1–B32', 'Subterráneo -2', 'rgba(167,139,250,0.20)', '#C4B5FD', '#EDE9FE');
      bodySvg += drawRoom(448, 86, 250, 108, '💧 Sala Bombas (3 · 4,9–5,2 bar)', 'Alerta Hidroclima solenoide/manifold', 'rgba(56,189,248,0.28)', '#38BDF8', '#E0F2FE');
      bodySvg += drawRoom(710, 86, 136, 108, 'Estanques + PEAS', 'J. Ponce / N62-N32', 'rgba(6,182,212,0.24)', '#22D3EE', '#CFFAFE');
      bodySvg += drawCoreStrip(206, 68, '2 Ascensores Setman', 'Sentinas N62 / N32');
      bodySvg += '<text x="460" y="294" text-anchor="middle" fill="#94A3B8" font-size="10" font-weight="700">63 ESTACIONAMIENTOS SUBTERRÁNEO -2 (UNIDADES 116–178 · 56 VINCULADAS + 7 LIBRE DISPOSICIÓN)</text>';
      units.slice(0, 6).forEach((u, i) => {
        bodySvg += drawUnitBox(u, 74 + i * 129, 310, 120, 66, null);
      });
    } else {
      // Generador universal para cualquier comunidad/nivel (AP, MM, VP o futuros edificios #5–15)
      bodySvg += '<rect x="54" y="42" width="812" height="30" rx="5" fill="rgba(15,23,42,0.82)" stroke="rgba(125,211,252,0.35)"/>';
      bodySvg += '<text x="460" y="61" text-anchor="middle" fill="#7DD3FC" font-size="11" font-weight="700">' + esc((g.nombre || g.edificioId) + ' · ' + (nv.nombre || nv.nivel)) + '</text>';
      const half = Math.ceil(units.length / 2);
      const topU = units.slice(0, half);
      const botU = units.slice(half);
      if (topU.length > 0) {
        const uw = Math.max(46, Math.min(146, Math.floor((772 - (topU.length - 1) * 8) / topU.length)));
        const step = topU.length > 1 ? (772 - uw) / (topU.length - 1) : 0;
        const sx = topU.length === 1 ? 460 - uw / 2 : 74;
        topU.forEach((u, i) => { bodySvg += drawUnitBox(u, sx + i * step, 102, uw, 118, 'top'); });
      }
      bodySvg += drawCoreStrip(236, 82, 'Ascensores', 'Descarga vertical');
      if (botU.length > 0) {
        const uw = Math.max(46, Math.min(146, Math.floor((772 - (botU.length - 1) * 8) / botU.length)));
        const step = botU.length > 1 ? (772 - uw) / (botU.length - 1) : 0;
        const sx = botU.length === 1 ? 460 - uw / 2 : 74;
        botU.forEach((u, i) => { bodySvg += drawUnitBox(u, sx + i * step, 336, uw, 118, 'bottom'); });
      }
      const ecText = (nv.espaciosComunes || []).slice(0, 4).join(' · ') || 'Espacios comunes estándar';
      bodySvg += '<text x="460" y="492" text-anchor="middle" fill="#94A3B8" font-size="10">' + esc(ecText) + '</text>';
    }

    const overlaySvg = state.plan2dOverlayUrl
      ? '<image href="' + state.plan2dOverlayUrl + '" x="54" y="42" width="812" height="456" preserveAspectRatio="xMidYMid meet" opacity="' + ((Number(state.plan2dOverlayOpacity) || 45) / 100).toFixed(2) + '"/>'
      : '';

    const svgDoc =
      '<svg id="b2d-svg" class="b2d-svg" viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg">' +
        '<defs>' +
          '<filter id="b2d-heat-glow" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
          '<pattern id="b2d-grid-sm" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(56,189,248,0.09)" stroke-width="0.6"/></pattern>' +
          '<pattern id="b2d-grid-lg" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="url(#b2d-grid-sm)"/><path d="M 100 0 L 0 0 0 100" fill="none" stroke="rgba(56,189,248,0.18)" stroke-width="1"/></pattern>' +
        '</defs>' +
        '<rect width="920" height="560" fill="#071923"/>' +
        '<rect width="920" height="560" fill="url(#b2d-grid-lg)"/>' +
        '<rect x="18" y="18" width="884" height="524" rx="10" fill="none" stroke="rgba(125,211,252,0.42)" stroke-width="1.5"/>' +
        overlaySvg +
        bodySvg +
        // Brújula Norte + Cajetín técnico
        '<g transform="translate(866, 512)">' +
          '<circle cx="0" cy="-4" r="18" fill="rgba(15,23,42,0.82)" stroke="#7DD3FC" stroke-width="1.2"/>' +
          '<polygon points="0,-19 5,-1 -5,-1" fill="#7CE089"/>' +
          '<text x="0" y="10" text-anchor="middle" fill="#E2E8F0" font-size="9" font-weight="800">N</text>' +
        '</g>' +
        '<g transform="translate(34, 506)">' +
          '<rect x="0" y="0" width="796" height="26" rx="4" fill="rgba(15,23,42,0.86)" stroke="rgba(125,211,252,0.35)"/>' +
          '<text x="12" y="17" fill="#7CE089" font-size="10.2" font-weight="700">' + esc((g.nombre || g.edificioId).toUpperCase() + ' · ' + floorTag) + '</text>' +
          '<text x="290" y="17" fill="#CBD5E1" font-size="9.5">' + esc(units.length + ' unidades · Capa: ' + state.activeLayer + ' · ' + (isDF ? 'ESQUEMA BASE DOM MU061T0010226 (resp. 21/01/2027)' : 'ESQUEMA GENÉRICO 2D INTERACTIVO')) + '</text>' +
        '</g>' +
      '</svg>';

    const bannerHtml = isDF
      ? '<div class="b2d-banner"><span><strong>📐 Plano Genérico 2D en "H" (calibrado con fotos reales de fachada Av. O\'Higgins 1142)</strong> · Pendiente planos oficiales DOM <code>MU061T0010226</code> (resp. <strong>21/01/2027</strong>).</span><span>Sin datos personales (solo N° unidad)</span></div>'
      : (isVP
        ? '<div class="b2d-banner"><span><strong>📐 Plano 2D Vista Plaza (planos oficiales Schiappacasse Arquitectos A2–A5 / L1–L5)</strong> · Piscina Oeste &amp; Quinchos P8 · Cooking 1/2, Gym &amp; Lavandería en P-1.</span><span>Sin datos personales (solo N° unidad)</span></div>'
        : '<div class="b2d-banner"><span><strong>📐 Planta Esquemática 2D</strong> generada desde estructura de niveles y prorrateos. Puedes superponer un mapa real PNG/JPG cuando lo tengas.</span><span>Clic en unidad para historial</span></div>');

    const quickPills = nivelesVisibles.map((x) => (
      '<button type="button" class="chip-btn' + (x.nivel === nv.nivel ? ' active' : '') + '" data-b2d-lvl="' + esc(x.nivel) + '">' + esc(x.codigoCorto || x.nivel) + '</button>'
    )).join('');

    const optsHtml = nivelesVisibles.map((x) => (
      '<option value="' + esc(x.nivel) + '"' + (x.nivel === nv.nivel ? ' selected' : '') + '>' + esc((x.codigoCorto || x.nivel) + ' — ' + (x.nombre || x.nivel)) + '</option>'
    )).join('');

    const planosAll2d = (g.planos && g.planos.archivos) || [];
    const levelPlanos2d = planosAll2d.filter((p) => planMatchesNivel(p.nivel, nv.nivel));
    const planosStripHtml = (levelPlanos2d.length > 0 || planosAll2d.length > 0)
      ? '<div class="b2d-level-pills b2d-planos-strip" style="margin:6px 0 8px;align-items:center;">' +
          '<span class="muted-text" style="font-size:0.78rem;font-weight:600;margin-right:4px;">📐 Planos oficiales ' + esc(floorTag) + ':</span>' +
          levelPlanos2d.map((p) => {
            if (!p.url) return '<span class="badge-pill badge-muted">' + esc(p.nombre) + '</span>';
            if (isPreviewablePlanFile(p)) {
              return '<button type="button" class="chip-btn b2d-open-plano" data-url="' + esc(p.previewUrl || p.url) + '" data-title="' + esc(p.nombre) + '">👁️ ' + esc(p.nombre) + '</button>';
            }
            return '<a href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer" class="chip-btn" style="text-decoration:none;">📥 ' + esc(p.nombre) + ' ↗</a>';
          }).join('') +
          (planosAll2d.length > 0 ? '<button type="button" class="chip-btn" id="b2d-open-carpeta-cero">📂 Carpeta Cero (' + planosAll2d.length + ')</button>' : '') +
        '</div>'
      : '';

    wrap2d.innerHTML =
      '<div class="b2d-toolbar">' +
        '<div class="b2d-nav-group">' +
          '<button type="button" class="btn-ghost btn-sm" id="b2d-btn-up" title="Piso superior">⬆ Piso arriba</button>' +
          '<select id="b2d-level-select" class="select-quick" style="min-width:190px;">' + optsHtml + '</select>' +
          '<button type="button" class="btn-ghost btn-sm" id="b2d-btn-down" title="Piso inferior">⬇ Piso abajo</button>' +
        '</div>' +
        '<div class="b2d-action-group">' +
          '<button type="button" class="btn-ghost btn-sm" id="b2d-btn-overlay">🗺️ Superponer mapa real (PNG/JPG)</button>' +
          '<input type="file" id="b2d-overlay-input" accept="image/*" class="hidden">' +
          '<button type="button" class="btn-emerald btn-sm" id="b2d-btn-print">🖨️ Imprimir / Descargar SVG</button>' +
        '</div>' +
      '</div>' +
      (state.plan2dOverlayUrl
        ? '<div class="b2d-overlay-controls"><span>🗺️ Mapa real superpuesto · Opacidad <strong id="b2d-opacity-val">' + (Number(state.plan2dOverlayOpacity) || 45) + '%</strong></span>' +
          '<input type="range" id="b2d-overlay-opacity" min="0" max="100" value="' + (Number(state.plan2dOverlayOpacity) || 45) + '">' +
          '<button type="button" class="btn-ghost btn-sm" id="b2d-btn-clear-overlay">✕ Quitar mapa</button></div>'
        : '') +
      bannerHtml +
      planosStripHtml +
      '<div class="b2d-level-pills">' + quickPills + '</div>' +
      '<div class="b2d-stage">' + svgDoc + '</div>' +
      '<div class="b2d-legend">' +
        (state.activeLayer === 'agua'
          ? (state.aguaAnomaliasOnly
            ? '<span class="b2d-legend-item"><i class="b2d-swatch" style="background:rgba(168,85,247,0.75)"></i> 🟣 Medidor trabado</span>' +
              '<span class="b2d-legend-item"><i class="b2d-swatch" style="background:rgba(236,72,153,0.75)"></i> 🌸 Salto / posible fuga</span>' +
              '<span class="b2d-legend-item"><i class="b2d-swatch" style="background:rgba(15,23,42,0.8)"></i> Normal</span>'
            : '<span class="b2d-legend-item"><i class="b2d-swatch" style="background:rgba(255,59,31,0.75)"></i> 🔥 Alto consumo (≥6 m³)</span>' +
              '<span class="b2d-legend-item"><i class="b2d-swatch" style="background:rgba(245,158,11,0.65)"></i> Medio (3.5–5.9 m³)</span>' +
              '<span class="b2d-legend-item"><i class="b2d-swatch" style="background:rgba(6,182,212,0.55)"></i> Normal</span>' +
              '<span class="b2d-legend-item"><i class="b2d-swatch" style="background:rgba(30,58,95,0.75)"></i> 0 m³</span>' +
              '<span class="b2d-legend-item"><i class="b2d-swatch" style="background:rgba(99,102,241,0.65)"></i> Trabado</span>')
          : '<span class="b2d-legend-item"><i class="b2d-swatch" style="background:rgba(16,185,129,0.5)"></i> Depto / Al día</span>' +
            '<span class="b2d-legend-item"><i class="b2d-swatch" style="background:rgba(234,179,8,0.55)"></i> 1 mes mora</span>' +
            '<span class="b2d-legend-item"><i class="b2d-swatch" style="background:rgba(249,115,22,0.55)"></i> 2 meses mora</span>' +
            '<span class="b2d-legend-item"><i class="b2d-swatch" style="background:rgba(239,68,68,0.6)"></i> 3+ meses mora</span>' +
            '<span class="b2d-legend-item"><i class="b2d-swatch" style="background:rgba(56,189,248,0.4)"></i> Estac. / Local / Ascensores</span>' +
            '<span class="b2d-legend-item"><i class="b2d-swatch" style="background:rgba(167,139,250,0.45)"></i> Bodegas / Uso exclusivo</span>') +
      '</div>';

    // Bindings
    const sel = $('b2d-level-select');
    if (sel) sel.onchange = () => { state.selectedLevel = sel.value; renderTabEdificio(); };
    const btnUp = $('b2d-btn-up');
    if (btnUp) {
      btnUp.disabled = levelIdx <= 0;
      btnUp.onclick = () => { if (levelIdx > 0) { state.selectedLevel = nivelesVisibles[levelIdx - 1].nivel; renderTabEdificio(); } };
    }
    const btnDown = $('b2d-btn-down');
    if (btnDown) {
      btnDown.disabled = levelIdx < 0 || levelIdx >= nivelesVisibles.length - 1;
      btnDown.onclick = () => { if (levelIdx >= 0 && levelIdx < nivelesVisibles.length - 1) { state.selectedLevel = nivelesVisibles[levelIdx + 1].nivel; renderTabEdificio(); } };
    }
    wrap2d.querySelectorAll('[data-b2d-lvl]').forEach((b) => {
      b.onclick = () => { state.selectedLevel = b.getAttribute('data-b2d-lvl'); renderTabEdificio(); };
    });
    const ovBtn = $('b2d-btn-overlay');
    const ovInput = $('b2d-overlay-input');
    if (ovBtn && ovInput) {
      ovBtn.onclick = () => ovInput.click();
      ovInput.onchange = (ev) => {
        const file = ev.target.files && ev.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          state.plan2dOverlayUrl = String(reader.result || '');
          renderTabEdificio();
        };
        reader.readAsDataURL(file);
      };
    }
    const ovRange = $('b2d-overlay-opacity');
    if (ovRange) {
      ovRange.oninput = () => {
        state.plan2dOverlayOpacity = Number(ovRange.value) || 0;
        if ($('b2d-opacity-val')) $('b2d-opacity-val').textContent = state.plan2dOverlayOpacity + '%';
        const imgEl = wrap2d.querySelector('#b2d-svg image');
        if (imgEl) imgEl.setAttribute('opacity', (state.plan2dOverlayOpacity / 100).toFixed(2));
      };
    }
    const ovClear = $('b2d-btn-clear-overlay');
    if (ovClear) ovClear.onclick = () => { state.plan2dOverlayUrl = null; renderTabEdificio(); };
    const printBtn = $('b2d-btn-print');
    if (printBtn) {
      printBtn.onclick = () => {
        const svgEl = $('b2d-svg');
        if (!svgEl) return;
        const svgRaw = new XMLSerializer().serializeToString(svgEl);
        const blob = new Blob([svgRaw], { type: 'image/svg+xml;charset=utf-8' });
        const dlUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = 'Plano_' + (g.edificioId || 'GCO') + '_' + String(floorTag).replace(/[^A-Za-z0-9_-]/g, '') + '.svg';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(dlUrl), 1000);
        const w = window.open('', '_blank', 'width=1020,height=680');
        if (w) {
          w.document.write('<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>' + esc(g.nombre + ' - ' + floorTag) + '</title><style>body{margin:0;padding:16px;background:#fff;font-family:sans-serif;text-align:center}svg{max-width:100%;height:auto;border:1px solid #cbd5e1}@media print{button{display:none}}</style></head><body><button onclick="window.print()" style="margin-bottom:10px;padding:8px 16px;cursor:pointer">🖨️ Imprimir Lámina A4</button>' + svgRaw + '</body></html>');
          w.document.close();
        }
      };
    }
    wrap2d.querySelectorAll('.b2d-open-plano').forEach((btn) => {
      btn.addEventListener('click', () => openPdfPreviewModal(btn.getAttribute('data-title'), btn.getAttribute('data-url')));
    });
    const openCarpetaBtn = $('b2d-open-carpeta-cero');
    if (openCarpetaBtn) {
      openCarpetaBtn.onclick = () => {
        state.activeTab = 'planos';
        document.querySelectorAll('.tab-btn').forEach((tb) => tb.classList.toggle('active', tb.getAttribute('data-tab') === 'planos'));
        document.querySelectorAll('.tab-pane').forEach((pane) => pane.classList.toggle('hidden', pane.id !== 'tab-planos'));
        renderTabPlanos();
      };
    }
    wrap2d.querySelectorAll('[data-b2d-unit]').forEach((el) => {
      el.addEventListener('click', () => {
        const unitCode = el.getAttribute('data-b2d-unit') || '';
        const curFin = getFinUnitMap(g);
        if (curFin[extractUnitFinKey(unitCode)]) {
          openUnitHistoryModal(g, unitCode);
        } else {
          const tiles = $('level-detail-card').querySelectorAll('.unit-tile');
          tiles.forEach((tile) => {
            const st = tile.querySelector('strong');
            tile.style.outline = '';
            if (st && norm(st.textContent) === norm(unitCode)) {
              tile.style.outline = '2px solid var(--emerald)';
              tile.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
          });
        }
      });
    });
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
      $('planos-table-wrap').innerHTML =
        '<div class="stack-col" style="gap:10px;">' +
          '<p class="muted-text">No hay planos indexados con este filtro. Usa "Indexar desde Google Drive" o agrega un enlace manual.</p>' +
          '<div><button type="button" class="btn-emerald btn-sm btn-open-generic-2d">📐 Abrir Plano Genérico 2D</button></div>' +
        '</div>';
      const emptyBtn = $('planos-table-wrap').querySelector('.btn-open-generic-2d');
      if (emptyBtn) {
        emptyBtn.addEventListener('click', () => {
          state.activeTab = 'edificio';
          state.buildingViewMode = '2d';
          document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tab') === 'edificio'));
          document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('hidden', p.id !== 'tab-edificio'));
          renderTabEdificio();
        });
      }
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
          (a.tipo === 'plano_generico_2d'
            ? '<button type="button" class="btn-emerald btn-sm btn-open-generic-2d">📐 Abrir Plano Genérico 2D</button>'
            : (a.url
              ? (isPreviewablePlanFile(a)
                ? '<button type="button" class="btn-emerald btn-sm btn-preview-pdf" data-url="' + esc(a.previewUrl || a.url) + '" data-title="' + esc(a.nombre) + '">👁️ Previsualizar PDF</button>' +
                  '<a href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">Drive ↗</a>'
                : '<a href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer" class="btn-emerald btn-sm">📥 Abrir en Drive ↗</a>')
              : '<span class="muted-text" style="font-size:0.76rem;">Falta indexar carpeta Drive para enlace directo</span>')) +
        '</div>' +
      '</div>'
    )).join('');

    $('planos-table-wrap').querySelectorAll('.btn-preview-pdf').forEach((btn) => {
      btn.addEventListener('click', () => openPdfPreviewModal(btn.getAttribute('data-title'), btn.getAttribute('data-url')));
    });
    $('planos-table-wrap').querySelectorAll('.btn-open-generic-2d').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTab = 'edificio';
        state.buildingViewMode = '2d';
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tab') === 'edificio'));
        document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('hidden', p.id !== 'tab-edificio'));
        renderTabEdificio();
      });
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

  function getIpcMonthPct(periodo) {
    const k = String(periodo || '').trim();
    if (Object.prototype.hasOwnProperty.call(IPC_MENSUAL_CL, k)) {
      return { pct: IPC_MENSUAL_CL[k], estimated: false };
    }
    return { pct: 0.3, estimated: true };
  }

  function stepMonthRangeFactor(fromPer, toPer) {
    // Compone (1 + ipc/100) mes a mes desde el mes siguiente a fromPer hasta toPer inclusive
    const parseYm = (s) => {
      const m = String(s || '').match(/^(\d{4})-(\d{2})$/);
      return m ? { y: Number(m[1]), m: Number(m[2]) } : null;
    };
    const a = parseYm(fromPer);
    const b = parseYm(toPer);
    if (!a || !b) return { factor: 1, estimated: false };
    let y = a.y, m = a.m;
    let factor = 1;
    let estimated = false;
    let guard = 0;
    while ((y < b.y || (y === b.y && m < b.m)) && guard < 240) {
      guard++;
      m++;
      if (m > 12) { m = 1; y++; }
      const ym = y + '-' + (m < 10 ? '0' + m : String(m));
      const info = getIpcMonthPct(ym);
      if (info.estimated) estimated = true;
      factor *= (1 + info.pct / 100);
    }
    return { factor, estimated };
  }

  function computeIpcAdjustedSeries(meses) {
    const curYm = new Date().toISOString().slice(0, 7);
    const allSorted = (meses || [])
      .filter((m) => m && m.periodo)
      .slice()
      .sort((a, b) => String(a.periodo).localeCompare(String(b.periodo)));
    // Excluir meses futuros proyectados para que la Curva IPC no deflacte el futuro con tasas estimadas
    const realOnly = allSorted.filter((m) => String(m.periodo) <= curYm && !/^proy/i.test(String(m.etiqueta || '')));
    const valid = realOnly.length >= 2 ? realOnly : allSorted;
    if (valid.length === 0) {
      return {
        refPeriodo: '',
        rows: [],
        ipcAcumuladoPct: 0,
        promNominal: 0,
        promReal: 0,
        varNominalPct: 0,
        varRealPct: 0,
        promInvierno: 0,
        promResto: 0,
        hasEstimated: false,
      };
    }

    let refIdx = valid.length - 1;
    for (let i = valid.length - 1; i >= 0; i--) {
      if (Number(valid[i].totalEmitidoMes || 0) > 0) {
        refIdx = i;
        break;
      }
    }
    const refPeriodo = String(valid[refIdx].periodo);
    let hasEstimated = false;

    const factors = new Array(valid.length).fill(1);
    for (let i = refIdx - 1; i >= 0; i--) {
      const step = stepMonthRangeFactor(valid[i].periodo, valid[i + 1].periodo);
      if (step.estimated) hasEstimated = true;
      factors[i] = factors[i + 1] * step.factor;
    }
    for (let i = refIdx + 1; i < valid.length; i++) {
      const step = stepMonthRangeFactor(valid[i - 1].periodo, valid[i].periodo);
      if (step.estimated) hasEstimated = true;
      factors[i] = factors[i - 1] / step.factor;
    }

    const rows = valid.map((m, i) => {
      const nom = Number(m.totalEmitidoMes || 0);
      const real = Math.round(nom * factors[i]);
      const monthNum = String(m.periodo).split('-')[1] || '';
      const isWinter = monthNum === '06' || monthNum === '07' || monthNum === '08' || monthNum === '09';
      return {
        periodo: String(m.periodo),
        etiqueta: String(m.etiqueta || m.periodo),
        nominal: nom,
        realIpc: real,
        egresos: Number(m.totalEgresos || 0),
        pagado: Number(m.totalPagado || 0),
        factorIpc: factors[i],
        ipcMesPct: getIpcMonthPct(m.periodo).pct,
        isWinter: isWinter,
      };
    });

    const nonZero = rows.filter((r) => r.nominal > 0);
    const promNominal = nonZero.length ? Math.round(nonZero.reduce((a, r) => a + r.nominal, 0) / nonZero.length) : 0;
    const promReal = nonZero.length ? Math.round(nonZero.reduce((a, r) => a + r.realIpc, 0) / nonZero.length) : 0;
    const winterRows = nonZero.filter((r) => r.isWinter);
    const otherRows = nonZero.filter((r) => !r.isWinter);
    const promInvierno = winterRows.length ? Math.round(winterRows.reduce((a, r) => a + r.realIpc, 0) / winterRows.length) : 0;
    const promResto = otherRows.length ? Math.round(otherRows.reduce((a, r) => a + r.realIpc, 0) / otherRows.length) : 0;

    const firstRow = nonZero[0] || rows[0];
    const lastRow = nonZero[nonZero.length - 1] || rows[rows.length - 1];
    const ipcAcumuladoPct = firstRow && firstRow.factorIpc ? Math.round((firstRow.factorIpc - 1) * 1000) / 10 : 0;
    const varNominalPct = firstRow && firstRow.nominal > 0 ? Math.round(((lastRow.nominal - firstRow.nominal) / firstRow.nominal) * 1000) / 10 : 0;
    const varRealPct = firstRow && firstRow.realIpc > 0 ? Math.round(((lastRow.realIpc - firstRow.realIpc) / firstRow.realIpc) * 1000) / 10 : 0;

    return {
      refPeriodo,
      rows,
      ipcAcumuladoPct,
      promNominal,
      promReal,
      varNominalPct,
      varRealPct,
      promInvierno,
      promResto,
      hasEstimated,
    };
  }

  function buildIpcChartHtml(meses, opts) {
    const options = opts || {};
    const range = options.range || 'all';
    const fechaInicioGco = String(options.fechaInicioGco || '').trim();
    const chartId = options.chartId || ('ipc-chart-' + Math.random().toString(36).slice(2, 7));

    const calc = computeIpcAdjustedSeries(meses);
    if (!calc.rows.length) return '<p class="muted-text">Sin datos mensuales para graficar.</p>';
    const rows = (range === '12m' && calc.rows.length > 12) ? calc.rows.slice(calc.rows.length - 12) : calc.rows;

    const visNonZero = rows.filter((r) => r.nominal > 0);
    const visPromNominal = visNonZero.length ? Math.round(visNonZero.reduce((a, r) => a + r.nominal, 0) / visNonZero.length) : 0;
    const visPromReal = visNonZero.length ? Math.round(visNonZero.reduce((a, r) => a + r.realIpc, 0) / visNonZero.length) : 0;
    const visWinter = visNonZero.filter((r) => r.isWinter);
    const visResto = visNonZero.filter((r) => !r.isWinter);
    const visPromInvierno = visWinter.length ? Math.round(visWinter.reduce((a, r) => a + r.realIpc, 0) / visWinter.length) : 0;
    const visPromResto = visResto.length ? Math.round(visResto.reduce((a, r) => a + r.realIpc, 0) / visResto.length) : 0;
    const vFirst = visNonZero[0] || rows[0];
    const vLast = visNonZero[visNonZero.length - 1] || rows[rows.length - 1];
    const vFactorRatio = (vFirst && vFirst.factorIpc && vLast && vLast.factorIpc) ? (vFirst.factorIpc / vLast.factorIpc) : 1;
    const visIpcAcum = Math.round((vFactorRatio - 1) * 1000) / 10;
    const visVarNom = vFirst && vFirst.nominal > 0 ? Math.round(((vLast.nominal - vFirst.nominal) / vFirst.nominal) * 1000) / 10 : 0;
    const visVarReal = vFirst && vFirst.realIpc > 0 ? Math.round(((vLast.realIpc - vFirst.realIpc) / vFirst.realIpc) * 1000) / 10 : 0;

    const w = 720, h = 250, padL = 58, padR = 20, padT = 24, padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxVal = Math.max(1, ...rows.map((r) => Math.max(r.nominal, r.realIpc)));
    const minVal = 0;
    const stepX = rows.length > 1 ? (plotW / (rows.length - 1)) : 0;
    const xAt = (i) => rows.length > 1 ? (padL + i * stepX) : (padL + plotW / 2);
    const yAt = (v) => padT + plotH - (((v - minVal) / (maxVal - minVal || 1)) * plotH);

    // Bandas sombreadas de invierno (jun-sep)
    let bands = '';
    const slotW = rows.length > 1 ? stepX : plotW;
    rows.forEach((r, i) => {
      if (r.isWinter) {
        const bx = Math.max(padL, xAt(i) - slotW / 2);
        const bw = Math.min(padL + plotW - bx, slotW);
        bands += '<rect x="' + bx.toFixed(1) + '" y="' + padT + '" width="' + bw.toFixed(1) + '" height="' + plotH + '" fill="rgba(56,189,248,0.09)"/>';
      }
    });

    // Marcador vertical de Inicio Gestión GCO
    let markerGco = '';
    if (fechaInicioGco) {
      let gcoIdx = rows.findIndex((r) => r.periodo === fechaInicioGco);
      if (gcoIdx === -1 && rows.length > 0 && fechaInicioGco < rows[0].periodo) gcoIdx = 0;
      if (gcoIdx !== -1) {
        const gx = xAt(gcoIdx);
        markerGco =
          '<rect x="' + gx.toFixed(1) + '" y="' + padT + '" width="' + Math.max(0, (padL + plotW - gx)).toFixed(1) + '" height="' + plotH + '" fill="rgba(124,224,137,0.06)"/>' +
          '<line x1="' + gx.toFixed(1) + '" y1="' + padT + '" x2="' + gx.toFixed(1) + '" y2="' + (padT + plotH) + '" stroke="#7CE089" stroke-width="1.6" stroke-dasharray="4 3"/>' +
          '<text x="' + Math.min(w - padR - 115, gx + 5).toFixed(1) + '" y="' + (padT + 12) + '" fill="#7CE089" font-size="10" font-weight="700">Inicio GCO (' + esc(fechaInicioGco) + ')</text>';
      }
    }

    const midY = padT + plotH / 2;
    const grid =
      '<line x1="' + padL + '" y1="' + padT + '" x2="' + (w - padR) + '" y2="' + padT + '" stroke="rgba(124,224,137,0.14)"/>' +
      '<line x1="' + padL + '" y1="' + midY + '" x2="' + (w - padR) + '" y2="' + midY + '" stroke="rgba(124,224,137,0.14)"/>' +
      '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(124,224,137,0.3)"/>' +
      '<text x="' + (padL - 6) + '" y="' + (padT + 4) + '" text-anchor="end" fill="#A9C2B3" font-size="10">$' + (Math.round(maxVal / 100000) / 10) + 'M</text>' +
      '<text x="' + (padL - 6) + '" y="' + (midY + 4) + '" text-anchor="end" fill="#A9C2B3" font-size="10">$' + (Math.round(maxVal / 200000) / 10) + 'M</text>';

    const ptsReal = rows.map((r, i) => xAt(i).toFixed(1) + ',' + yAt(r.realIpc).toFixed(1)).join(' ');
    const ptsNom = rows.map((r, i) => xAt(i).toFixed(1) + ',' + yAt(r.nominal).toFixed(1)).join(' ');
    const areaReal = rows.length > 1
      ? ('M ' + xAt(0).toFixed(1) + ',' + (padT + plotH) + ' L ' + rows.map((r, i) => xAt(i).toFixed(1) + ',' + yAt(r.realIpc).toFixed(1)).join(' L ') + ' L ' + xAt(rows.length - 1).toFixed(1) + ',' + (padT + plotH) + ' Z')
      : '';

    let dotsAndLabels = '';
    const labelStep = rows.length > 10 ? 2 : 1;
    rows.forEach((r, i) => {
      const cx = xAt(i);
      const cyNom = yAt(r.nominal);
      const cyReal = yAt(r.realIpc);
      dotsAndLabels +=
        '<circle cx="' + cx.toFixed(1) + '" cy="' + cyReal.toFixed(1) + '" r="3.4" fill="#F59E0B"/>' +
        '<circle cx="' + cx.toFixed(1) + '" cy="' + cyNom.toFixed(1) + '" r="3.4" fill="#7CE089"/>';
      if (i % labelStep === 0 || i === rows.length - 1) {
        dotsAndLabels += '<text x="' + cx.toFixed(1) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#A9C2B3" font-size="9.5">' + esc(r.periodo.slice(2)) + '</text>';
      }
      const hx = Math.max(padL, cx - slotW / 2);
      const hw = Math.max(12, Math.min(padL + plotW - hx, slotW));
      dotsAndLabels += '<rect class="ipc-hit" data-ipc-idx="' + i + '" x="' + hx.toFixed(1) + '" y="' + padT + '" width="' + hw.toFixed(1) + '" height="' + plotH + '" fill="transparent"/>';
    });

    const lastPt = rows[rows.length - 1];
    const lastTip =
      '<strong>' + esc(lastPt.etiqueta) + (lastPt.isWinter ? ' ❄️ Invierno' : '') + '</strong>' +
      '<span>Nominal: <strong style="color:#7CE089;">' + fmtClp(lastPt.nominal) + '</strong></span>' +
      '<span>Pesos de hoy (' + esc(calc.refPeriodo) + '): <strong style="color:#F59E0B;">' + fmtClp(lastPt.realIpc) + '</strong></span>' +
      '<span>IPC mes: ' + (lastPt.ipcMesPct >= 0 ? '+' : '') + lastPt.ipcMesPct + '%</span>';

    const payloadJson = esc(JSON.stringify({ refPeriodo: calc.refPeriodo, rows: rows }));

    return (
      '<div class="ipc-chart-shell" id="' + esc(chartId) + '" data-ipc-series="' + payloadJson + '">' +
        '<div class="ipc-kpis-mini">' +
          '<div class="ipc-kpi-mini"><div class="lbl">Promedio Mensual</div><div class="val">' + fmtClp(visPromReal) + '</div><div class="sub">Nominal: ' + fmtClp(visPromNominal) + ' · Real IPC (' + esc(calc.refPeriodo) + ')</div></div>' +
          '<div class="ipc-kpi-mini"><div class="lbl">IPC Acumulado del Tramo</div><div class="val" style="color:var(--amber);">' + (visIpcAcum >= 0 ? '+' : '') + visIpcAcum + '%</div><div class="sub">Var. nominal: ' + (visVarNom >= 0 ? '+' : '') + visVarNom + '% · Var. real: ' + (visVarReal >= 0 ? '+' : '') + visVarReal + '%</div></div>' +
          '<div class="ipc-kpi-mini"><div class="lbl">Invierno (Jun–Sep) Real</div><div class="val" style="color:#38BDF8;">' + fmtClp(visPromInvierno || visPromReal) + '</div><div class="sub">Resto del año: ' + fmtClp(visPromResto || visPromReal) + '</div></div>' +
        '</div>' +
        '<svg viewBox="0 0 ' + w + ' ' + h + '" class="chart-svg">' +
          bands + grid + markerGco +
          (areaReal ? '<path d="' + areaReal + '" fill="rgba(245,158,11,0.10)"/>' : '') +
          (rows.length > 1 ? '<polyline fill="none" stroke="#F59E0B" stroke-width="2.2" stroke-dasharray="6 4" points="' + ptsReal + '"/>' : '') +
          (rows.length > 1 ? '<polyline fill="none" stroke="#7CE089" stroke-width="2.6" points="' + ptsNom + '"/>' : '') +
          dotsAndLabels +
        '</svg>' +
        '<div class="ipc-tooltip-bar" data-ipc-tooltip>' + lastTip + '</div>' +
        '<div class="chart-legend">' +
          '<span><i class="dot" style="background:#7CE089"></i> Emitido Nominal (CLP)</span>' +
          '<span><i class="dot" style="background:#F59E0B"></i> En Pesos de Hoy (ajustado IPC INE)</span>' +
          '<span><i class="dot" style="background:rgba(56,189,248,0.55)"></i> Invierno (jun–sep)</span>' +
          (calc.hasEstimated ? '<span class="muted-text">* Meses aún sin IPC publicado usan 0,3% referencial</span>' : '') +
        '</div>' +
      '</div>'
    );
  }

  function wireIpcChartInteractions(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('.ipc-chart-shell[data-ipc-series]').forEach((shell) => {
      let data = null;
      try { data = JSON.parse(shell.getAttribute('data-ipc-series') || '{}'); } catch (e) { return; }
      const tip = shell.querySelector('[data-ipc-tooltip]');
      if (!tip || !Array.isArray(data.rows)) return;
      const showIdx = (idx) => {
        const pt = data.rows[idx];
        if (!pt) return;
        tip.innerHTML =
          '<strong>' + esc(pt.etiqueta) + (pt.isWinter ? ' ❄️ Invierno' : '') + '</strong>' +
          '<span>Nominal: <strong style="color:#7CE089;">' + fmtClp(pt.nominal) + '</strong></span>' +
          '<span>Pesos de hoy (' + esc(data.refPeriodo) + '): <strong style="color:#F59E0B;">' + fmtClp(pt.realIpc) + '</strong></span>' +
          '<span>IPC mes: ' + (pt.ipcMesPct >= 0 ? '+' : '') + pt.ipcMesPct + '%</span>';
      };
      shell.querySelectorAll('[data-ipc-idx]').forEach((hit) => {
        const idx = Number(hit.getAttribute('data-ipc-idx'));
        hit.addEventListener('mouseenter', () => showIdx(idx));
        hit.addEventListener('click', () => showIdx(idx));
      });
    });
  }

  function openSuper8Modal(g) {
    const meses = (g && g.finanzasGC && g.finanzasGC.meses) || [];
    const last = meses.length ? meses[meses.length - 1] : null;
    const totalUn = (g && g.finanzasGC && g.finanzasGC.totalUnidadesFinancieras) || 60;
    const defMonto = last && last.totalEmitidoMes > 0 ? Math.round((last.totalEmitidoMes / Math.max(1, totalUn)) / 1000) * 1000 : 100000;

    openModal(
      '¿Por qué sube el Gasto Común? — Explicador de Inflación ("Super 8")',
      '<p class="muted-text">La inflación hace que el mismo billete compre menos cosas con el paso de los años. Un ejemplo simple para explicar a la asamblea por qué los montos nominales suben aunque se contenga el gasto real:</p>' +
      '<div class="super8-grid">' +
        '<div class="super8-card">' +
          '<div class="badge-pill badge-muted">Hace unos años</div>' +
          '<div class="super8-big" id="s8-antes-qty">1.000 Super 8</div>' +
          '<p class="muted-text" style="margin:0;font-size:0.84rem;">Con <strong>$100.000</strong> de gasto común a <strong>$100</strong> cada Super 8.</p>' +
        '</div>' +
        '<div class="super8-card highlight">' +
          '<div class="badge-pill">Hoy (2026)</div>' +
          '<div class="super8-big" id="s8-hoy-qty">200 Super 8</div>' +
          '<p class="muted-text" style="margin:0;font-size:0.84rem;">Con los mismos <strong>$100.000</strong> a <strong>$500</strong> cada Super 8: el dinero pierde poder de compra.</p>' +
        '</div>' +
      '</div>' +
      '<div class="panel-card" style="background:rgba(11,26,19,0.65);margin-bottom:12px;">' +
        '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;">' +
          '<label class="field-inline"><span>Probar con gasto común promedio de la unidad (CLP):</span>' +
          '<input type="number" id="s8-input-monto" value="' + defMonto + '" step="5000" min="10000" style="width:140px;"></label>' +
          '<span id="s8-live-result" class="badge-pill"></span>' +
        '</div>' +
      '</div>' +
      '<h3 style="margin:8px 0 4px;font-size:0.95rem;">¿Por qué el gasto común suele crecer incluso sobre el IPC?</h3>' +
      '<div class="super8-factor-pills">' +
        '<div class="control-subcard"><h3>👷 Sueldo Mínimo y Leyes Sociales</h3><p class="muted-text" style="margin:0;font-size:0.8rem;">Conserjería y aseo representan típicamente 45%–60% del presupuesto; los reajustes legales superan al IPC promedio.</p></div>' +
        '<div class="control-subcard"><h3>🧾 IVA a Servicios Profesionales</h3><p class="muted-text" style="margin:0;font-size:0.8rem;">Desde 2023 múltiples servicios técnicos, mantenciones y asesorías pasaron a estar afectos a 19% de IVA.</p></div>' +
        '<div class="control-subcard"><h3>⚡ Energía Eléctrica, Gas y Agua</h3><p class="muted-text" style="margin:0;font-size:0.8rem;">Alzas reguladas en tarifas eléctricas y mayor consumo invernal de bombas/calderas inciden directo en la boleta.</p></div>' +
      '</div>'
    );

    const inp = $('s8-input-monto');
    const out = $('s8-live-result');
    const recalc = () => {
      const m = Math.max(0, Number(inp.value || 0));
      const qAntes = Math.round(m / 100);
      const qHoy = Math.round(m / 500);
      $('s8-antes-qty').textContent = qAntes.toLocaleString('es-CL') + ' Super 8';
      $('s8-hoy-qty').textContent = qHoy.toLocaleString('es-CL') + ' Super 8';
      out.textContent = fmtClp(m) + ' antes = ' + qAntes.toLocaleString('es-CL') + ' unid. | hoy = ' + qHoy.toLocaleString('es-CL') + ' unid.';
    };
    inp.addEventListener('input', recalc);
    recalc();
  }

  function renderEgresosPanelHtml(g, ctrl, compact) {
    const fin = (g && g.finanzasGC) || {};
    const histCats = Array.isArray(fin.egresosResumen) ? fin.egresosResumen : [];
    const servMensual = Array.isArray(fin.serviciosBasicosMensual) ? fin.serviciosBasicosMensual : [];
    const ctrlEgr = (ctrl && ctrl.stats && ctrl.stats.flujoEgresos) || null;
    const ctrlTop = (ctrlEgr && Array.isArray(ctrlEgr.top)) ? ctrlEgr.top : [];

    let items = [];
    let sourceLabel = '';
    if (histCats.length > 0) {
      items = histCats.map((c) => ({
        nombre: c.categoria || 'Categoría',
        monto: Number(c.promedioMensual || c.montoTotal || 0),
        extra: c.pct ? (c.pct + '% · Total histórico ' + fmtClp(c.montoTotal)) : fmtClp(c.montoTotal),
        pct: Number(c.pct || 0),
      }));
      sourceLabel = 'Histórico ComunidadFeliz (promedio mensual)';
    } else if (ctrlTop.length > 0) {
      const sumTop = ctrlTop.reduce((a, x) => a + Number(x.montoActual || 0), 0) || 1;
      items = ctrlTop.map((e) => {
        const m = Number(e.montoActual || 0);
        const pct = Math.round((m / sumTop) * 1000) / 10;
        return { nombre: e.concepto || 'Egreso', monto: m, extra: pct + '% del corte actual', pct: pct };
      });
      sourceLabel = 'Pulso en vivo GCO Control (' + ((ctrl && ctrl.periodoLabel) || 'Vigente') + ')';
    }

    const maxMonto = Math.max(1, ...items.map((x) => x.monto));
    const barsHtml = items.length > 0
      ? '<div class="egresos-bar-list">' +
          items.slice(0, compact ? 7 : 10).map((it) => {
            const wPct = Math.max(4, Math.round((it.monto / maxMonto) * 100));
            return (
              '<div class="egresos-bar-row">' +
                '<div class="egresos-bar-head"><strong>' + esc(it.nombre) + '</strong><span>' + fmtClp(it.monto) + ' <span class="muted-text" style="font-size:0.74rem;">(' + esc(it.extra) + ')</span></span></div>' +
                '<div class="egresos-bar-track"><div class="egresos-bar-fill" style="width:' + wPct + '%"></div></div>' +
              '</div>'
            );
          }).join('') +
        '</div>'
      : '<p class="muted-text">Sin desglose por categoría aún. Ejecuta <code>importar_comunidad_feliz.ps1</code> con <code>Egresos_*.xlsx</code> o sincroniza <code>flujoEgresos</code> desde GCO Control.</p>';

    const ultServ = servMensual.slice(-6).reverse();
    const servHtml = ultServ.length > 0
      ? '<h3 style="margin:12px 0 6px;font-size:0.9rem;">Servicios Básicos Recientes (CLP)</h3>' +
        '<div class="fin-table-wrap" style="max-height:200px;"><table class="fin-table"><thead><tr><th>Período</th><th>⚡ Electricidad</th><th>💧 Agua</th><th>🔥 Gas / Calef.</th><th>Total</th></tr></thead><tbody>' +
        ultServ.map((s) => (
          '<tr><td><strong>' + esc(s.periodo) + '</strong></td><td>' + fmtClp(s.electricidad) + '</td><td>' + fmtClp(s.agua) + '</td><td>' + fmtClp(s.gas) + '</td><td><strong>' + fmtClp(s.total) + '</strong></td></tr>'
        )).join('') +
        '</tbody></table></div>'
      : '';

    return (
      (sourceLabel ? '<p class="muted-text" style="margin:0 0 8px;font-size:0.78rem;">Fuente: <span class="badge-source">' + esc(sourceLabel) + '</span></p>' : '') +
      barsHtml + servHtml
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
            '<button type="button" class="btn-ghost btn-sm" onclick="document.querySelector(\'[data-tab=conciliacion]\')?.click()">🏦 Ir a Conciliación</button>' +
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
          '<button type="button" class="btn-ghost btn-sm" onclick="document.querySelector(\'[data-tab=conciliacion]\')?.click()">🏦 Ir a Conciliación</button>' +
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

  function lookupPrevYearInvoiceAmount(g, itemName, prevYearMes) {
    const fin = g && g.finanzasGC;
    const hist = fin && fin.egresosHistorico;
    if (!hist || !Array.isArray(hist.meses) || !prevYearMes) return 0;
    const pm = hist.meses.find((m) => m && m.p === prevYearMes);
    if (!pm) return 0;
    const nk = norm(itemName || '');
    if (/cge|electric|luz/.test(nk)) return Number(pm.cge || pm.luz || 0);
    if (/essbio|agua\s*potable|\bagua\b/.test(nk)) return Number(pm.agua || 0);
    if (/gas|gassur|metrogas|lipigas|abastible/.test(nk)) {
      const servMap = (fin.serviciosBasicosMensual || []).find((s) => s && s.periodo === prevYearMes);
      return Number((servMap && servMap.gasTotal100) || (pm.gas30 ? Math.round(pm.gas30 / 0.3) : 0) || pm.gas || 0);
    }
    if (/ascensor|otis|schindler|tke|heavenward/.test(nk)) return Number(pm.asc || pm.ascensores || 0);
    if (/combust|petroleo|diesel|generador/.test(nk)) return Number(pm.comb || 0);
    if (/aseo|limpieza/.test(nk)) return Number(pm.aseo || 0);
    if (/guardia|conserj|remun|sueldo|personal/.test(nk)) return Number(pm.suel || pm.rem || pm.remuneraciones || 0);
    if (/seguro|poliza|póliza/.test(nk)) return Number(pm.seg || pm.seguros || 0);
    if (/admin|gco|honorario/.test(nk)) return Number(pm.hon || pm.adm || pm.administracion || 0);
    if (Array.isArray(pm.picos)) {
      const tok = nk.split(/\s+/).filter((w) => w.length >= 4 && !/mantencion|servicio|cuota|mensual|edificio/.test(w));
      const hit = pm.picos.find((pk) => tok.some((t) => norm(pk.s || '').indexOf(t) !== -1));
      if (hit) return Number(hit.m || 0);
    }
    return 0;
  }

  function renderPreEmisionPanel(g) {
    const wrap = $('finanzas-preemision-wrap');
    const monthInp = $('preemision-month');
    if (!g || !wrap) return;
    const mes = (monthInp && monthInp.value) || state.preEmisionMonth || new Date().toISOString().slice(0, 7);
    state.preEmisionMonth = mes;
    if (monthInp && !monthInp.value) monthInp.value = mes;
    const prevYearMes = (Number(mes.slice(0, 4)) - 1) + mes.slice(4);

    if (!g.emergenciasChecklist) g.emergenciasChecklist = {};
    if (!g.emergenciasChecklist.facturasRecurrentesInitialized && (!Array.isArray(g.emergenciasChecklist.facturasRecurrentes) || g.emergenciasChecklist.facturasRecurrentes.length === 0)) {
      const eqMaintainers = [];
      getEquiposForBuilding(g.edificioId).forEach((eq) => {
        const emp = String(eq.empresa || '').trim();
        if (emp && norm(emp) !== 'por asignar' && norm(emp) !== 'gco' && eqMaintainers.indexOf(emp) === -1) eqMaintainers.push(emp);
      });
      const baseList = [
        { id: 'fr_luz', nombre: 'Electricidad Espacios Comunes (CGE)' },
        { id: 'fr_agua', nombre: 'Agua Potable (Essbio)' },
        { id: 'fr_guardias', nombre: 'Guardias / Conserjería' },
        { id: 'fr_aseo', nombre: 'Servicio de Aseo / Insumos' },
        { id: 'fr_seguro', nombre: 'Cuota Seguro Multirriesgo' },
        { id: 'fr_cf', nombre: 'Licencia ComunidadFeliz' },
        { id: 'fr_admin', nombre: 'Honorarios Administración GCO' },
      ];
      eqMaintainers.slice(0, 5).forEach((emp, i) => {
        baseList.push({ id: 'fr_eq_' + i, nombre: 'Mantención: ' + emp });
      });
      g.emergenciasChecklist.facturasRecurrentes = baseList.map((b) => ({
        id: b.id,
        nombre: b.nombre,
        porMes: {},
      }));
      g.emergenciasChecklist.facturasRecurrentesInitialized = true;
    }

    const list = g.emergenciasChecklist.facturasRecurrentes || [];
    const ctrl = findControlDataForGemelo(g);
    const audAlerts = (ctrl && ctrl.stats && ctrl.stats.auditoriaFacturas && ctrl.stats.auditoriaFacturas.alertas) || [];
    const egrTop = (ctrl && ctrl.stats && ctrl.stats.flujoEgresos && ctrl.stats.flujoEgresos.top) || [];
    const preStopWords = { mantencion: 1, servicio: 1, cuota: 1, comunes: 1, espacios: 1, insumos: 1, honorarios: 1, administracion: 1, licencia: 1 };
    const preKeepShort = { cge: 1, gco: 1, tke: 1, jgr: 1, sec: 1 };

    const matchControlFactura = (nombre) => {
      const nk = controlNormKey(nombre);
      const tokens = nk.split(' ').filter((w) => !preStopWords[w] && (w.length >= 4 || preKeepShort[w]));
      if (tokens.length === 0) return null;
      for (const a of audAlerts) {
        const ak = controlNormKey(a.proveedor);
        if (ak && tokens.some((t) => ak.indexOf(t) !== -1)) {
          return { montoActual: a.montoActual, montoAnterior: a.montoAnterior, fuente: 'Pre-Auditoría Control' };
        }
      }
      for (const e of egrTop) {
        const ek = controlNormKey(e.concepto);
        if (ek && tokens.some((t) => ek.indexOf(t) !== -1)) {
          return { montoActual: e.montoActual, montoAnterior: 0, fuente: 'Flujo Egresos Control' };
        }
      }
      return null;
    };

    let recibidas = 0;
    let alzasCrit = 0;
    let alzasYoY = 0;
    const rowsHtml = list.map((item, idx) => {
      if (!item.porMes) item.porMes = {};
      const entry = item.porMes[mes] || {};
      const ctrlMatch = (entry.montoActual === undefined || entry.montoActual === null || entry.montoActual === '')
        ? matchControlFactura(item.nombre)
        : null;
      const st = entry.estado || (ctrlMatch ? 'Recibida' : 'Pendiente');
      const mAct = Number(entry.montoActual || (ctrlMatch && ctrlMatch.montoActual) || 0);
      const mAnt = Number(entry.montoAnterior || (ctrlMatch && ctrlMatch.montoAnterior) || 0);
      const mPrevYr = lookupPrevYearInvoiceAmount(g, item.nombre, prevYearMes);
      // Calcular promedio móvil de los 3 meses anteriores con monto > 0
      const prev3Vals = [];
      const [yy, mm] = mes.split('-').map(Number);
      for (let off = 1; off <= 3; off++) {
        const dt = new Date(yy, mm - 1 - off, 1);
        const pk = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
        const pv = item.porMes[pk] && Number(item.porMes[pk].montoActual || 0);
        if (pv > 0) prev3Vals.push(pv);
      }
      const avg3m = prev3Vals.length > 0 ? Math.round(prev3Vals.reduce((a, b) => a + b, 0) / prev3Vals.length) : 0;
      const refBase = avg3m > 0 ? avg3m : mAnt;
      const refLbl = avg3m > 0 ? ('prom. ' + prev3Vals.length + 'm') : 'mes ant.';
      if (st === 'Recibida') recibidas++;

      let varHtml = '<span class="muted-text">--</span>';
      if (mAct > 0 && refBase > 0) {
        const pct = Math.round(((mAct - refBase) / refBase) * 1000) / 10;
        if (pct > 15) {
          alzasCrit++;
          varHtml = '<span class="badge-pill badge-crit">⚠️ +' + pct + '%</span><div class="muted-text" style="font-size:0.7rem;">vs ' + esc(refLbl) + ' (' + fmtClp(refBase) + ')</div>';
        } else if (pct < -15) {
          varHtml = '<span class="badge-pill">↓ ' + pct + '%</span><div class="muted-text" style="font-size:0.7rem;">vs ' + esc(refLbl) + ' (' + fmtClp(refBase) + ')</div>';
        } else {
          varHtml = '<span class="badge-pill badge-muted">' + (pct >= 0 ? '+' : '') + pct + '%</span><div class="muted-text" style="font-size:0.7rem;">vs ' + esc(refLbl) + '</div>';
        }
      }

      let yoyHtml = '<span class="muted-text">--</span>';
      if (mPrevYr > 0) {
        if (mAct > 0) {
          const pctYr = Math.round(((mAct - mPrevYr) / mPrevYr) * 1000) / 10;
          if (pctYr > 20) {
            alzasYoY++;
            yoyHtml = '<div style="font-size:0.74rem;color:#cbd5e1;">' + fmtClp(mPrevYr) + '</div><span class="badge-pill badge-crit">🚨 +' + pctYr + '% vs año ant.</span>';
          } else if (pctYr < -15) {
            yoyHtml = '<div style="font-size:0.74rem;color:#cbd5e1;">' + fmtClp(mPrevYr) + '</div><span class="badge-pill">↓ ' + pctYr + '% vs año ant.</span>';
          } else {
            yoyHtml = '<div style="font-size:0.74rem;color:#cbd5e1;">' + fmtClp(mPrevYr) + '</div><span class="badge-pill badge-muted">' + (pctYr >= 0 ? '+' : '') + pctYr + '% YoY</span>';
          }
        } else {
          yoyHtml = '<span class="muted-text" style="font-size:0.76rem;">Ref: ' + fmtClp(mPrevYr) + '</span>';
        }
      }

      return (
        '<tr>' +
          '<td><strong>' + esc(item.nombre) + '</strong>' + (ctrlMatch ? '<br><span class="badge-source">' + esc(ctrlMatch.fuente) + '</span>' : '') + '</td>' +
          '<td><button type="button" class="chk-pill ' + (st === 'Recibida' ? 'chk-ok' : '') + '" data-pre-toggle="' + idx + '" data-pre-cur="' + esc(st) + '">' + (st === 'Recibida' ? '✓ Recibida' : '○ Pendiente') + '</button></td>' +
          '<td><input type="number" class="concil-select-unit pre-monto-act" data-pre-idx="' + idx + '" value="' + (mAct || '') + '" placeholder="$ Actual" style="width:115px;"></td>' +
          '<td><input type="number" class="concil-select-unit pre-monto-ant" data-pre-idx="' + idx + '" value="' + (mAnt || '') + '" placeholder="$ Mes ant." style="width:115px;"></td>' +
          '<td>' + varHtml + '</td>' +
          '<td>' + yoyHtml + '</td>' +
          '<td><button type="button" class="btn-ghost btn-sm" data-pre-del="' + idx + '" title="Quitar cuenta fija">🗑️</button></td>' +
        '</tr>'
      );
    }).join('');

    const faltantes = Math.max(0, list.length - recibidas);
    wrap.innerHTML =
      '<div class="preemision-summary">' +
        '<div><span class="badge-pill">' + recibidas + ' / ' + list.length + ' recibidas</span> ' +
        (faltantes > 0 ? ('<span class="badge-pill badge-warn">Faltan ' + faltantes + ' por recibir</span> ') : '<span class="badge-pill">✓ Lista completa para emitir GC</span> ') +
        (alzasCrit > 0 ? ('<span class="badge-pill badge-crit">⚠️ ' + alzasCrit + ' alerta(s) &gt; +15% vs prom. 3m</span> ') : '') +
        (alzasYoY > 0 ? ('<span class="badge-pill badge-crit">🚨 ' + alzasYoY + ' alza(s) estacional(es) vs ' + esc(prevYearMes) + '</span>') : '') +
        '</div>' +
        '<button type="button" id="btn-pre-save-cloud" class="btn-emerald btn-sm">💾 Guardar Control Facturas</button>' +
      '</div>' +
      '<div class="fin-table-wrap" style="max-height:320px;"><table class="fin-table"><thead><tr><th>Cuenta / Proveedor Fijo</th><th>Estado (' + esc(mes) + ')</th><th>Monto Actual (CLP)</th><th>Mes Anterior (CLP)</th><th>Var. Mensual</th><th>Mismo Mes Año Ant. (' + esc(prevYearMes) + ')</th><th></th></tr></thead><tbody>' +
      rowsHtml +
      '</tbody></table></div>';

    wrap.querySelectorAll('[data-pre-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const it = list[Number(btn.getAttribute('data-pre-toggle'))];
        if (!it.porMes) it.porMes = {};
        if (!it.porMes[mes]) it.porMes[mes] = {};
        const cur = btn.getAttribute('data-pre-cur') || it.porMes[mes].estado || 'Pendiente';
        it.porMes[mes].estado = cur === 'Recibida' ? 'Pendiente' : 'Recibida';
        g.emergenciasChecklist.facturasRecurrentesInitialized = true;
        persistLocalGemelo(g);
        renderPreEmisionPanel(g);
      });
    });
    wrap.querySelectorAll('.pre-monto-act').forEach((inp) => {
      inp.addEventListener('change', () => {
        const it = list[Number(inp.getAttribute('data-pre-idx'))];
        if (!it.porMes) it.porMes = {};
        if (!it.porMes[mes]) it.porMes[mes] = {};
        it.porMes[mes].montoActual = Number(inp.value || 0);
        if (it.porMes[mes].montoActual > 0) it.porMes[mes].estado = 'Recibida';
        persistLocalGemelo(g);
        renderPreEmisionPanel(g);
      });
    });
    wrap.querySelectorAll('.pre-monto-ant').forEach((inp) => {
      inp.addEventListener('change', () => {
        const it = list[Number(inp.getAttribute('data-pre-idx'))];
        if (!it.porMes) it.porMes = {};
        if (!it.porMes[mes]) it.porMes[mes] = {};
        it.porMes[mes].montoAnterior = Number(inp.value || 0);
        persistLocalGemelo(g);
        renderPreEmisionPanel(g);
      });
    });
    wrap.querySelectorAll('[data-pre-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        g.emergenciasChecklist.facturasRecurrentesInitialized = true;
        list.splice(Number(btn.getAttribute('data-pre-del')), 1);
        persistLocalGemelo(g);
        renderPreEmisionPanel(g);
      });
    });
    const saveBtn = $('btn-pre-save-cloud');
    if (saveBtn) saveBtn.addEventListener('click', syncCurrentToCloud);
  }

  function buildConvenioNoticeText(g, unidad, deudaClp, cuotas, isFormalArt5) {
    const f = g.fichaLegal || {};
    const rules = f.reglasConciliacion || {};
    const ctrl = findControlDataForGemelo(g);
    const meta = (ctrl && ctrl.communityMeta) || {};
    const bancoNom = rules.bancoNombre || meta.banco || '';
    const bancoCta = rules.bancoCuenta || meta.cuenta || '--';
    const bancoTxt = bancoNom ? (bancoNom + ' · Cuenta ' + bancoCta + ' · RUT ' + (f.rutComunidad || meta.rut || '--')) : ('RUT Comunidad: ' + (f.rutComunidad || '--'));
    if (isFormalArt5) {
      return {
        subject: '[' + g.nombre + '] Aviso Formal Saldo Pendiente / Propuesta de Convenio — Unidad ' + unidad,
        body:
          'Estimado(a) copropietario(a) / residente de la Unidad ' + unidad + ' (' + g.nombre + '):\n\n' +
          'De acuerdo con los registros vigentes de administración, la unidad presenta ' + cuotas + ' o más cuotas impagas de gasto común por un saldo vencido aproximado de ' + fmtClp(deudaClp) + '.\n\n' +
          'Conforme al Art. 5° de la Ley N° 21.442 de Copropiedad Inmobiliaria y el Reglamento del Edificio, le invitamos a regularizar o suscribir un Convenio de Pago en cuotas antes de activar medidas formales de cobranza o corte de suministro eléctrico según corresponda.\n\n' +
          'Propuesta rápida:\n' +
          '• Abono inicial + saldo en 2 a 4 cuotas mensuales iguales junto con el gasto común vigente.\n' +
          '• Responder este correo o escribir a gco.condominios@gmail.com confirmando su propuesta.\n\n' +
          'Datos de transferencia: ' + bancoTxt + '\n\n' +
          'Atentamente,\nAdministración GCO Gestión de Condominios',
      };
    }
    return {
      subject: '[' + g.nombre + '] Recordatorio Amistoso de Saldo — Unidad ' + unidad,
      body:
        'Estimado(a) residente / copropietario de la Unidad ' + unidad + ' (' + g.nombre + '):\n\n' +
        'Junto con saludar, informamos que registra ' + cuotas + ' cuota(s) pendiente(s) de gasto común por ' + fmtClp(deudaClp) + '.\n' +
        'Si ya realizó la transferencia, por favor envíenos el comprobante a gco.condominios@gmail.com indicando su número de unidad.\n\n' +
        'Datos de transferencia: ' + bancoTxt + '\n\n' +
        'Saludos cordiales,\nAdministración GCO Gestión de Condominios',
    };
  }

  function renderConveniosPanel(g) {
    const wrap = $('finanzas-convenios-wrap');
    if (!g || !wrap) return;
    if (!g.emergenciasChecklist) g.emergenciasChecklist = {};
    if (!Array.isArray(g.emergenciasChecklist.convenios)) g.emergenciasChecklist.convenios = [];

    const fin = g.finanzasGC;
    const finMeses = (fin && Array.isArray(fin.meses)) ? fin.meses : [];
    const lastPer = state.finPeriod || (finMeses.length ? finMeses[finMeses.length - 1].periodo : '');
    const unidades = (fin && Array.isArray(fin.unidades)) ? fin.unidades : [];

    const baselines = buildCommunityGGCCBaselinesIntranet(g, lastPer);
    const mora12 = [];
    const mora3Plus = [];
    unidades.forEach((u) => {
      const h = (u.historial && lastPer && u.historial[lastPer]) ? u.historial[lastPer] : null;
      const sp = h ? Number(hVal(h, 'saldoPendiente', 'sp') || 0) : Math.max(0, Number(u.balanceActual || 0));
      const mm = h ? Number(hVal(h, 'mesesMora', 'mm') || 0) : (sp > 500 ? 1 : 0);
      if (sp <= 500 && mm <= 0) return;
      const legal = evaluateUnitLegalStatusIntranet(g, u, lastPer, baselines);
      const rec = { unidad: u.unidad, deuda: sp, meses: Math.max(1, mm), legal };
      if (legal.cumpleCorteMonto) mora3Plus.push(rec);
      else mora12.push(rec);
    });
    mora12.sort((a, b) => b.deuda - a.deuda);
    mora3Plus.sort((a, b) => b.deuda - a.deuda);

    const openNoticeComposer = (uObj, isFormal) => {
      const tpl = buildConvenioNoticeText(g, uObj.unidad, uObj.deuda, uObj.meses, isFormal);
      openModal(
        (isFormal ? '⚖️ Aviso Formal / Convenio Art. 5°' : '🤝 Cobranza Amistosa') + ' — Unidad ' + uObj.unidad,
        '<div class="stack-form">' +
          '<label class="field"><span>Asunto</span><input type="text" id="conv-msg-subj" value="' + esc(tpl.subject) + '"></label>' +
          '<label class="field"><span>Texto editable (Correo / WhatsApp)</span><textarea id="conv-msg-body" rows="11">' + esc(tpl.body) + '</textarea></label>' +
          '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;">' +
            '<button type="button" id="btn-conv-copy" class="btn-emerald">📋 Copiar Mensaje</button>' +
            '<a id="btn-conv-gmail" href="#" target="_blank" rel="noopener noreferrer" class="btn-accent">✉️ Abrir Borrador Gmail ↗</a>' +
          '</div>' +
        '</div>'
      );
      const updMail = () => {
        $('btn-conv-gmail').href = 'https://mail.google.com/mail/?view=cm&fs=1&su=' + encodeURIComponent($('conv-msg-subj').value) + '&body=' + encodeURIComponent($('conv-msg-body').value);
      };
      updMail();
      $('conv-msg-subj').addEventListener('input', updMail);
      $('conv-msg-body').addEventListener('input', updMail);
      $('btn-conv-copy').addEventListener('click', () => copyTextSafe($('conv-msg-body').value, 'Aviso copiado al portapapeles.'));
    };

    const convenios = g.emergenciasChecklist.convenios;
    wrap.innerHTML =
      '<div class="two-col-grid">' +
        '<div class="convenio-card">' +
          '<div class="row-actions" style="justify-content:space-between;">' +
            '<strong>🟡 Morosidad 1–2 meses (' + mora12.length + ')</strong>' +
            '<span class="muted-text" style="font-size:0.76rem;">Total: ' + fmtClp(mora12.reduce((a, b) => a + b.deuda, 0)) + '</span>' +
          '</div>' +
          (mora12.length === 0
            ? '<p class="muted-text" style="font-size:0.82rem;">Sin unidades en mora temprana.</p>'
            : '<div class="ops-list" style="max-height:190px;">' + mora12.slice(0, 12).map((u, idx) => (
                '<div class="ops-row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
                  '<span><strong>' + esc(u.unidad) + '</strong> · ' + u.meses + 'm (' + fmtClp(u.deuda) + ')' +
                    ((u.legal && u.legal.alertaErroneaCF)
                      ? ' <span class="badge-pill badge-warn" title="ComunidadFeliz marca 3+ meses pero la deuda real equivale a menos de 3 cuotas de GGCC">⚠️ ' + u.legal.mesesRealesEquivalentes + ' GGCC (&lt;3)</span>'
                      : '') +
                  '</span>' +
                  '<button type="button" class="btn-ghost btn-sm conv-soft-btn" data-m12="' + idx + '">🤝 Aviso</button>' +
                '</div>'
              )).join('') + '</div>') +
        '</div>' +
        '<div class="convenio-card" style="border-color:rgba(239,68,68,0.35);">' +
          '<div class="row-actions" style="justify-content:space-between;">' +
            '<strong style="color:var(--red);">🔴 3+ Cuotas Impagas · Art. 5° (' + mora3Plus.length + ')</strong>' +
            '<span class="muted-text" style="font-size:0.76rem;">Total: ' + fmtClp(mora3Plus.reduce((a, b) => a + b.deuda, 0)) + '</span>' +
          '</div>' +
          (mora3Plus.length === 0
            ? '<p class="muted-text" style="font-size:0.82rem;">✓ Sin unidades con 3 o más meses impagos.</p>'
            : '<div class="ops-list" style="max-height:210px;">' + mora3Plus.slice(0, 15).map((u, idx) => {
                const lg = u.legal || {};
                const shieldBadge = lg.isElectro
                  ? '<span class="badge-pill badge-electro">⚡ Electrodep.</span>'
                  : (lg.hasConvenio
                    ? '<span class="badge-pill">🤝 Convenio</span>'
                    : (lg.alertaErroneaCF
                      ? '<span class="badge-pill badge-warn">⚠️ ' + lg.mesesRealesEquivalentes + ' GGCC (&lt;3)</span>'
                      : '<span class="badge-pill badge-crit">⚖️ Corte Legal</span>'));
                return '<div class="ops-row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
                  '<span><strong>' + esc(u.unidad) + '</strong> · ' + fmtClp(u.deuda) + ' <span class="muted-text" style="font-size:0.75rem;">(' + (lg.mesesRealesEquivalentes || 0) + ' cuotas)</span> ' + shieldBadge + '</span>' +
                  '<div class="row-actions">' +
                    '<button type="button" class="btn-ghost btn-sm conv-360-btn" data-u="' + esc(u.unidad) + '">🔍 360°</button>' +
                    '<button type="button" class="btn-ghost btn-sm conv-hard-btn" data-m3="' + idx + '">⚖️ Carta</button>' +
                  '</div>' +
                '</div>';
              }).join('') + '</div>') +
        '</div>' +
      '</div>' +
      (convenios.length > 0
        ? '<h3 style="margin:12px 0 6px;font-size:0.9rem;">Convenios Pactados en Seguimiento (' + convenios.length + ')</h3><div class="ops-list" style="max-height:190px;">' +
            convenios.map((c, idx) => (
              '<div class="ops-row" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
                '<div><span class="badge-pill ' + (c.estado === 'Cumplido' ? '' : (c.estado === 'Incumplido' ? 'badge-crit' : 'badge-warn')) + '">' + esc(c.estado || 'Vigente') + '</span> <strong>Unidad ' + esc(c.unidad) + '</strong> · ' + fmtClp(c.montoTotal || 0) + ' (' + esc(c.cuotasPagadas || 0) + '/' + esc(c.cuotasTotales || 1) + ' cuotas · próx. ' + esc(c.proximoVencimiento || '--') + ')</div>' +
                '<div class="row-actions">' +
                  '<button type="button" class="btn-ghost btn-sm conv-step-btn" data-ci="' + idx + '">+1 Cuota</button>' +
                  '<button type="button" class="btn-ghost btn-sm conv-del-btn" data-ci="' + idx + '">🗑️</button>' +
                '</div>' +
              '</div>'
            )).join('') +
          '</div>'
        : '') +
      ((convenios.length > 0 || g._dirtyConvenios)
        ? '<div style="margin-top:8px;"><button type="button" id="btn-conv-save-cloud" class="btn-emerald btn-sm">💾 Guardar Convenios en Nube</button></div>'
        : '');

    wrap.querySelectorAll('.conv-soft-btn').forEach((b) => {
      b.addEventListener('click', () => openNoticeComposer(mora12[Number(b.getAttribute('data-m12'))], false));
    });
    wrap.querySelectorAll('.conv-hard-btn').forEach((b) => {
      b.addEventListener('click', () => openNoticeComposer(mora3Plus[Number(b.getAttribute('data-m3'))], true));
    });
    wrap.querySelectorAll('.conv-360-btn').forEach((b) => {
      b.addEventListener('click', () => openUnit360Modal(g, b.getAttribute('data-u')));
    });
    wrap.querySelectorAll('.conv-step-btn').forEach((b) => {
      b.addEventListener('click', () => {
        const c = convenios[Number(b.getAttribute('data-ci'))];
        if (!c) return;
        c.cuotasPagadas = Math.min(Number(c.cuotasTotales || 1), Number(c.cuotasPagadas || 0) + 1);
        if (c.cuotasPagadas >= Number(c.cuotasTotales || 1)) c.estado = 'Cumplido';
        g._dirtyConvenios = true;
        persistLocalGemelo(g);
        renderConveniosPanel(g);
      });
    });
    wrap.querySelectorAll('.conv-del-btn').forEach((b) => {
      b.addEventListener('click', () => {
        convenios.splice(Number(b.getAttribute('data-ci')), 1);
        g._dirtyConvenios = true;
        persistLocalGemelo(g);
        renderConveniosPanel(g);
      });
    });
    const convSaveBtn = $('btn-conv-save-cloud');
    if (convSaveBtn) convSaveBtn.addEventListener('click', syncCurrentToCloud);
  }

  /* ======================================================================
     HISTÓRICO EGRESOS (2024–2026) & MEDIDORES AGUA CALIENTE (KASTOR)
     ====================================================================== */
  const HIST_MONTHS_SHORT = ['', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const HIST_YEAR_COLORS = { '2024': '#38BDF8', '2025': '#F59E0B', '2026': '#7CE089' };

  function fmtM3(val) {
    return (Number(val || 0)).toLocaleString('es-CL') + ' m³';
  }

  function findMeterUnitRecord(g, unitCode) {
    const med = g && g.finanzasGC && g.finanzasGC.medidores;
    if (!med || !Array.isArray(med.unidades) || !med.unidades.length) return null;
    const raw = String(unitCode || '').trim().replace(/^depto\.?\s*/i, '').trim();
    const rk = norm(raw);
    return med.unidades.find((u) => norm(u.u) === rk) || null;
  }

  function buildUnitMeterBarsSvg(periodos, vals, opts) {
    const o = opts || {};
    const w = o.width || 560;
    const h = o.height || 148;
    const padL = 34, padR = 10, padT = 14, padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const n = Math.max(1, vals.length);
    const maxV = Math.max(1, ...vals);
    const step = plotW / n;
    const bw = Math.max(4, step - 3);
    let bars = '';
    vals.forEach((v, i) => {
      const p = String(periodos[i] || '');
      const yr = p.slice(0, 4);
      const col = HIST_YEAR_COLORS[yr] || '#7CE089';
      const bh = v > 0 ? Math.max(2, Math.round((v / maxV) * plotH)) : 0;
      const x = padL + i * step + (step - bw) / 2;
      const y = padT + (plotH - bh);
      bars += v > 0
        ? '<rect x="' + x.toFixed(1) + '" y="' + y + '" width="' + bw.toFixed(1) + '" height="' + bh + '" rx="2" fill="' + col + '"><title>' + esc(p + ': ' + v + ' m³') + '</title></rect>'
        : '<rect x="' + x.toFixed(1) + '" y="' + (padT + plotH - 2) + '" width="' + bw.toFixed(1) + '" height="2" fill="rgba(239,68,68,0.45)"><title>' + esc(p + ': 0 m³') + '</title></rect>';
      if (p.endsWith('-01') || p.endsWith('-07') || i === n - 1) {
        bars += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (h - 8) + '" text-anchor="middle" fill="#A9C2B3" font-size="8.5">' + esc(p.slice(2)) + '</text>';
      }
    });
    const grid =
      '<line x1="' + padL + '" y1="' + padT + '" x2="' + (w - padR) + '" y2="' + padT + '" stroke="rgba(124,224,137,0.14)"/>' +
      '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(124,224,137,0.32)"/>' +
      '<text x="' + (padL - 5) + '" y="' + (padT + 4) + '" text-anchor="end" fill="#A9C2B3" font-size="9">' + maxV + '</text>' +
      '<text x="' + (padL - 5) + '" y="' + (padT + plotH + 3) + '" text-anchor="end" fill="#A9C2B3" font-size="9">0</text>';
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" class="chart-svg">' + grid + bars + '</svg>';
  }

  function meterStatusBadgeHtml(st, zc) {
    if (st === 'trabado') return '<span class="badge-pill badge-crit">⚠️ Posible trabado / ' + zc + 'm en 0</span>';
    if (st === 'sin_uso') return '<span class="badge-pill badge-muted">🧊 Siempre en 0</span>';
    if (st === 'pico') return '<span class="badge-pill badge-warn">🚨 Pico reciente</span>';
    if (st === 'alto') return '<span class="badge-pill badge-warn">🔥 Alto consumo</span>';
    return '<span class="badge-pill">✓ Normal</span>';
  }

  function buildUnitMeterSectionHtml(g, unitCode) {
    const rec = findMeterUnitRecord(g, unitCode);
    if (!rec) return '';
    const med = g.finanzasGC.medidores;
    const periods = med.periodos || [];
    const vals = Array.isArray(rec.h) ? rec.h : [];
    const sliceFrom = Math.max(0, vals.length - 36);
    const showP = periods.slice(sliceFrom);
    const showV = vals.slice(sliceFrom);
    return (
      '<div class="med-u360-box">' +
        '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;gap:6px;">' +
          '<strong>🔥💧 Medidor Agua Caliente (' + showP.length + ' meses)</strong>' +
          meterStatusBadgeHtml(rec.st, rec.zc) +
        '</div>' +
        '<div class="med-unit-stats">' +
          '<div class="med-unit-stat"><span>Lectura Actual</span><strong>' + Number(rec.l || 0).toLocaleString('es-CL') + '</strong></div>' +
          '<div class="med-unit-stat"><span>Prom. Mensual</span><strong>' + rec.avg + ' m³</strong></div>' +
          '<div class="med-unit-stat"><span>Total 2024</span><strong style="color:#38BDF8;">' + fmtM3(rec.s24) + '</strong></div>' +
          '<div class="med-unit-stat"><span>Total 2025</span><strong style="color:#F59E0B;">' + fmtM3(rec.s25) + '</strong></div>' +
          '<div class="med-unit-stat"><span>Total 2026</span><strong style="color:#7CE089;">' + fmtM3(rec.s26) + '</strong></div>' +
        '</div>' +
        buildUnitMeterBarsSvg(showP, showV, { width: 580, height: 132 }) +
      '</div>'
    );
  }

  function buildYoYMultiLineSvg(seriesByYear, opts) {
    const o = opts || {};
    const years = Object.keys(seriesByYear).sort();
    const w = 720, h = 235, padL = 58, padR = 20, padT = 22, padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const allVals = [];
    years.forEach((yr) => (seriesByYear[yr] || []).forEach((v) => { if (v !== null && v > 0) allVals.push(v); }));
    const rawMax = allVals.length ? Math.max(...allVals) : 1;
    const rawMin = o.startZero ? 0 : (allVals.length ? Math.max(0, Math.min(...allVals) * 0.88) : 0);
    const maxV = Math.max(rawMin + 1, rawMax * 1.06);
    const minV = rawMin;
    const stepX = plotW / 11;
    const xAt = (mi) => padL + mi * stepX;
    const yAt = (v) => padT + plotH - (((v - minV) / (maxV - minV || 1)) * plotH);

    // Banda invierno (jun=5..sep=8)
    const winX = xAt(5) - stepX / 2;
    const winW = stepX * 4;
    const bands = '<rect x="' + winX.toFixed(1) + '" y="' + padT + '" width="' + winW.toFixed(1) + '" height="' + plotH + '" fill="rgba(56,189,248,0.08)"/>';
    const midV = (maxV + minV) / 2;
    const fmtTick = o.fmtTick || ((v) => String(Math.round(v)));
    const grid =
      '<line x1="' + padL + '" y1="' + padT + '" x2="' + (w - padR) + '" y2="' + padT + '" stroke="rgba(124,224,137,0.14)"/>' +
      '<line x1="' + padL + '" y1="' + (padT + plotH / 2) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH / 2) + '" stroke="rgba(124,224,137,0.14)"/>' +
      '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(124,224,137,0.32)"/>' +
      '<text x="' + (padL - 6) + '" y="' + (padT + 4) + '" text-anchor="end" fill="#A9C2B3" font-size="9.5">' + esc(fmtTick(maxV)) + '</text>' +
      '<text x="' + (padL - 6) + '" y="' + (padT + plotH / 2 + 4) + '" text-anchor="end" fill="#A9C2B3" font-size="9.5">' + esc(fmtTick(midV)) + '</text>' +
      '<text x="' + (padL - 6) + '" y="' + (padT + plotH + 4) + '" text-anchor="end" fill="#A9C2B3" font-size="9.5">' + esc(fmtTick(minV)) + '</text>';

    let lines = '';
    years.forEach((yr) => {
      const arr = seriesByYear[yr] || [];
      const col = HIST_YEAR_COLORS[yr] || '#7CE089';
      let pts = [];
      for (let mi = 0; mi < 12; mi++) {
        const v = arr[mi];
        if (v !== null && v !== undefined && v > 0) {
          pts.push(xAt(mi).toFixed(1) + ',' + yAt(v).toFixed(1));
          lines += '<circle cx="' + xAt(mi).toFixed(1) + '" cy="' + yAt(v).toFixed(1) + '" r="3.4" fill="' + col + '"/>';
        } else if (pts.length > 1) {
          lines += '<polyline fill="none" stroke="' + col + '" stroke-width="2.4" points="' + pts.join(' ') + '"/>';
          pts = [];
        } else {
          pts = [];
        }
      }
      if (pts.length > 1) lines += '<polyline fill="none" stroke="' + col + '" stroke-width="2.4" points="' + pts.join(' ') + '"/>';
    });

    let labels = '';
    for (let mi = 0; mi < 12; mi++) {
      const cx = xAt(mi);
      labels += '<text x="' + cx.toFixed(1) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#A9C2B3" font-size="10">' + HIST_MONTHS_SHORT[mi + 1] + '</text>';
      const hx = Math.max(padL, cx - stepX / 2);
      const hw = Math.min(padL + plotW - hx, stepX);
      labels += '<rect class="hist-svg-hit" data-yoy-m="' + mi + '" x="' + hx.toFixed(1) + '" y="' + padT + '" width="' + hw.toFixed(1) + '" height="' + plotH + '" fill="transparent"/>';
    }

    const tipData = [];
    for (let mi = 0; mi < 12; mi++) {
      const row = { mes: HIST_MONTHS_SHORT[mi + 1], invierno: mi >= 5 && mi <= 8, vals: {} };
      years.forEach((yr) => { row.vals[yr] = (seriesByYear[yr] && seriesByYear[yr][mi]) || null; });
      tipData.push(row);
    }
    const lastIdx = Math.max(0, tipData.map((r) => years.some((y) => r.vals[y] > 0)).lastIndexOf(true));
    const fmtVal = o.fmtVal || ((v) => String(Math.round(v)));
    const makeTipHtml = (mi) => {
      const r = tipData[mi] || tipData[0];
      const parts = years.map((yr) => {
        const v = r.vals[yr];
        return '<span>' + yr + ': <strong style="color:' + (HIST_YEAR_COLORS[yr] || '#fff') + ';">' + (v > 0 ? esc(fmtVal(v)) : '--') + '</strong></span>';
      });
      const firstYr = years[0];
      const lastYr = years[years.length - 1];
      if (firstYr && lastYr && firstYr !== lastYr && r.vals[firstYr] > 0 && r.vals[lastYr] > 0) {
        const pct = Math.round(((r.vals[lastYr] - r.vals[firstYr]) / r.vals[firstYr]) * 1000) / 10;
        parts.push('<span class="badge-pill ' + (pct > 8 ? 'badge-crit' : (pct < -5 ? 'badge-pill' : 'badge-muted')) + '">Var ' + firstYr + '→' + lastYr + ': ' + (pct >= 0 ? '+' : '') + pct + '%</span>');
      }
      return '<strong>' + esc(r.mes) + (r.invierno ? ' ❄️ Invierno' : '') + '</strong>' + parts.join('');
    };

    const chartId = o.id || ('yoy-' + Math.random().toString(36).slice(2, 7));
    return (
      '<div class="hist-chart-shell" id="' + esc(chartId) + '">' +
        '<svg viewBox="0 0 ' + w + ' ' + h + '" class="chart-svg">' + bands + grid + lines + labels + '</svg>' +
        '<div class="hist-tooltip-bar" data-hist-tip>' + makeTipHtml(lastIdx) + '</div>' +
        '<div class="chart-legend">' +
          years.map((yr) => '<span><i class="dot" style="background:' + (HIST_YEAR_COLORS[yr] || '#7CE089') + '"></i> ' + yr + '</span>').join('') +
          '<span><i class="dot" style="background:rgba(56,189,248,0.5)"></i> Temporada invierno (Jun–Sep)</span>' +
          '<span class="muted-text" style="margin-left:auto;">Pasa el mouse o toca un mes para comparar</span>' +
        '</div>' +
      '</div>'
    );
  }

  function wireYoYTooltips(containerEl, seriesByYear, fmtVal) {
    if (!containerEl) return;
    const years = Object.keys(seriesByYear).sort();
    const tip = containerEl.querySelector('[data-hist-tip]');
    if (!tip) return;
    const show = (mi) => {
      const parts = years.map((yr) => {
        const v = (seriesByYear[yr] && seriesByYear[yr][mi]) || null;
        return '<span>' + yr + ': <strong style="color:' + (HIST_YEAR_COLORS[yr] || '#fff') + ';">' + (v > 0 ? esc(fmtVal(v)) : '--') + '</strong></span>';
      });
      const fy = years[0], ly = years[years.length - 1];
      const fv = fy && seriesByYear[fy] ? seriesByYear[fy][mi] : null;
      const lv = ly && seriesByYear[ly] ? seriesByYear[ly][mi] : null;
      if (fy && ly && fy !== ly && fv > 0 && lv > 0) {
        const pct = Math.round(((lv - fv) / fv) * 1000) / 10;
        parts.push('<span class="badge-pill ' + (pct > 8 ? 'badge-crit' : (pct < -5 ? 'badge-pill' : 'badge-muted')) + '">Var ' + fy + '→' + ly + ': ' + (pct >= 0 ? '+' : '') + pct + '%</span>');
      }
      tip.innerHTML = '<strong>' + HIST_MONTHS_SHORT[mi + 1] + (mi >= 5 && mi <= 8 ? ' ❄️ Invierno' : '') + '</strong>' + parts.join('');
    };
    containerEl.querySelectorAll('[data-yoy-m]').forEach((hit) => {
      const mi = Number(hit.getAttribute('data-yoy-m'));
      hit.addEventListener('mouseenter', () => show(mi));
      hit.addEventListener('click', () => show(mi));
    });
  }

  function buildStackedEgresosSvg(meses) {
    if (!meses.length) return '<p class="muted-text">Sin meses para mostrar.</p>';
    const w = 720, h = 250, padL = 56, padR = 16, padT = 18, padB = 36;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxV = Math.max(1, ...meses.map((m) => Number(m.gc || 0) + Number(m.fnd || 0))) * 1.05;
    const step = plotW / meses.length;
    const bw = Math.max(5, Math.min(26, step - 3));
    const stacks = [
      { k: 'adm', col: '#2E7D32', lbl: 'Admin/Personal' },
      { k: 'uso', col: '#38BDF8', lbl: 'Uso y Consumo (Luz/Agua)' },
      { k: 'mant', col: '#10B981', lbl: 'Mantención/Seguro' },
      { k: 'gas30', col: '#F59E0B', lbl: 'Gas 30% GC' },
      { k: 'rep', col: '#F97316', lbl: 'Reparaciones' },
      { k: 'gen', col: '#A855F7', lbl: 'Generales' },
      { k: 'fnd', col: '#64748B', lbl: 'Fondos' },
    ];
    let body = '';
    const lblEvery = meses.length > 18 ? 3 : (meses.length > 12 ? 2 : 1);
    meses.forEach((m, i) => {
      const x = padL + i * step + (step - bw) / 2;
      let curY = padT + plotH;
      stacks.forEach((st) => {
        const v = Number(m[st.k] || 0);
        if (v <= 0) return;
        const bh = Math.max(1, (v / maxV) * plotH);
        curY -= bh;
        body += '<rect x="' + x.toFixed(1) + '" y="' + curY.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="' + st.col + '"/>';
      });
      if (i % lblEvery === 0 || i === meses.length - 1) {
        body += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#A9C2B3" font-size="9">' + esc(m.p.slice(2)) + '</text>';
      }
      body += '<rect class="hist-svg-hit" data-stk-i="' + i + '" x="' + (padL + i * step).toFixed(1) + '" y="' + padT + '" width="' + step.toFixed(1) + '" height="' + plotH + '" fill="transparent"/>';
    });
    const grid =
      '<line x1="' + padL + '" y1="' + padT + '" x2="' + (w - padR) + '" y2="' + padT + '" stroke="rgba(124,224,137,0.14)"/>' +
      '<line x1="' + padL + '" y1="' + (padT + plotH / 2) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH / 2) + '" stroke="rgba(124,224,137,0.14)"/>' +
      '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(124,224,137,0.32)"/>' +
      '<text x="' + (padL - 6) + '" y="' + (padT + 4) + '" text-anchor="end" fill="#A9C2B3" font-size="9.5">$' + (Math.round(maxV / 100000) / 10) + 'M</text>' +
      '<text x="' + (padL - 6) + '" y="' + (padT + plotH / 2 + 4) + '" text-anchor="end" fill="#A9C2B3" font-size="9.5">$' + (Math.round(maxV / 200000) / 10) + 'M</text>';
    const last = meses[meses.length - 1];
    return (
      '<div class="hist-chart-shell">' +
        '<svg viewBox="0 0 ' + w + ' ' + h + '" class="chart-svg">' + grid + body + '</svg>' +
        '<div class="hist-tooltip-bar" data-stk-tip>' + formatStackedTip(last) + '</div>' +
        '<div class="chart-legend">' +
          stacks.map((s) => '<span><i class="dot" style="background:' + s.col + '"></i> ' + s.lbl + '</span>').join('') +
        '</div>' +
      '</div>'
    );
  }

  function formatStackedTip(m) {
    if (!m) return '';
    const picosTxt = (m.picos && m.picos.length)
      ? '<span>Picos: <strong style="color:#FDE68A;">' + m.picos.map((x) => esc(x.s) + ' (' + fmtClp(x.m) + ')').join(' · ') + '</strong></span>'
      : '';
    return (
      '<strong>' + esc(m.p) + '</strong>' +
      '<span>GC: <strong style="color:#7CE089;">' + fmtClp(m.gc) + '</strong></span>' +
      '<span>Adm: ' + fmtClp(m.adm) + '</span>' +
      '<span>Uso: ' + fmtClp(m.uso) + '</span>' +
      '<span>Mant: ' + fmtClp(m.mant) + '</span>' +
      '<span>Gas30: ' + fmtClp(m.gas30) + '</span>' +
      '<span>Rep: ' + fmtClp(m.rep) + '</span>' +
      (m.fnd > 0 ? '<span>Fondos: ' + fmtClp(m.fnd) + '</span>' : '') +
      picosTxt
    );
  }

  function buildUtilitiesLineSvg(meses) {
    if (!meses.length) return '<p class="muted-text">Sin datos.</p>';
    const w = 720, h = 235, padL = 56, padR = 16, padT = 20, padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxV = Math.max(1, ...meses.map((m) => Math.max(m.gasTotal || 0, m.cge || 0, m.gas30 || 0, m.agua || 0))) * 1.06;
    const stepX = meses.length > 1 ? plotW / (meses.length - 1) : 0;
    const xAt = (i) => meses.length > 1 ? (padL + i * stepX) : (padL + plotW / 2);
    const yAt = (v) => padT + plotH - (v / maxV) * plotH;
    const defs = [
      { k: 'gasTotal', col: '#EF4444', lbl: 'Gas Total 100% (Gassur)', dash: '5 3' },
      { k: 'cge', col: '#F59E0B', lbl: 'Electricidad CGE', dash: '' },
      { k: 'gas30', col: '#FB923C', lbl: 'Gas Cargo Común 30%', dash: '' },
      { k: 'agua', col: '#38BDF8', lbl: 'Agua Potable (Essbio)', dash: '' },
    ];
    let paths = '';
    defs.forEach((d) => {
      const pts = [];
      meses.forEach((m, i) => {
        const v = Number(m[d.k] || 0);
        if (v > 0) pts.push(xAt(i).toFixed(1) + ',' + yAt(v).toFixed(1));
      });
      if (pts.length > 1) {
        paths += '<polyline fill="none" stroke="' + d.col + '" stroke-width="2.2"' + (d.dash ? (' stroke-dasharray="' + d.dash + '"') : '') + ' points="' + pts.join(' ') + '"/>';
      }
    });
    const lblEvery = meses.length > 18 ? 3 : 2;
    let labels = '';
    meses.forEach((m, i) => {
      const cx = xAt(i);
      if (i % lblEvery === 0 || i === meses.length - 1) {
        labels += '<text x="' + cx.toFixed(1) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#A9C2B3" font-size="9">' + esc(m.p.slice(2)) + '</text>';
      }
      const hw = Math.max(10, stepX || plotW);
      labels += '<rect class="hist-svg-hit" data-utl-i="' + i + '" x="' + Math.max(padL, cx - hw / 2).toFixed(1) + '" y="' + padT + '" width="' + hw.toFixed(1) + '" height="' + plotH + '" fill="transparent"/>';
    });
    const grid =
      '<line x1="' + padL + '" y1="' + padT + '" x2="' + (w - padR) + '" y2="' + padT + '" stroke="rgba(124,224,137,0.14)"/>' +
      '<line x1="' + padL + '" y1="' + (padT + plotH / 2) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH / 2) + '" stroke="rgba(124,224,137,0.14)"/>' +
      '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(124,224,137,0.32)"/>' +
      '<text x="' + (padL - 6) + '" y="' + (padT + 4) + '" text-anchor="end" fill="#A9C2B3" font-size="9.5">$' + (Math.round(maxV / 100000) / 10) + 'M</text>' +
      '<text x="' + (padL - 6) + '" y="' + (padT + plotH / 2 + 4) + '" text-anchor="end" fill="#A9C2B3" font-size="9.5">$' + (Math.round(maxV / 200000) / 10) + 'M</text>';
    const last = meses[meses.length - 1];
    return (
      '<div class="hist-chart-shell">' +
        '<svg viewBox="0 0 ' + w + ' ' + h + '" class="chart-svg">' + grid + paths + labels + '</svg>' +
        '<div class="hist-tooltip-bar" data-utl-tip>' + formatUtilTip(last) + '</div>' +
        '<div class="chart-legend">' + defs.map((d) => '<span><i class="dot" style="background:' + d.col + '"></i> ' + d.lbl + '</span>').join('') + '</div>' +
      '</div>'
    );
  }

  function formatUtilTip(m) {
    if (!m) return '';
    return (
      '<strong>' + esc(m.p) + '</strong>' +
      '<span>CGE: <strong style="color:#F59E0B;">' + fmtClp(m.cge) + '</strong></span>' +
      '<span>Agua: <strong style="color:#38BDF8;">' + fmtClp(m.agua) + '</strong></span>' +
      '<span>Gas 30%: <strong style="color:#FB923C;">' + fmtClp(m.gas30) + '</strong></span>' +
      '<span>Gas 100%: <strong style="color:#EF4444;">' + fmtClp(m.gasTotal || 0) + '</strong></span>' +
      (m.comb > 0 ? '<span>Combustible: ' + fmtClp(m.comb) + '</span>' : '')
    );
  }

  function computeCruceMorosoCero(fin) {
    if (!fin || !fin.medidores || !Array.isArray(fin.medidores.unidades) || !Array.isArray(fin.unidades)) return [];
    const medUnitByKey = {};
    fin.medidores.unidades.forEach((mu) => {
      if (mu && mu.u) medUnitByKey[norm(String(mu.u).replace(/^depto\.?\s*/i, ''))] = mu;
    });
    const out = [];
    fin.unidades.forEach((fu) => {
      const uk = norm(String(fu.unidad || '').replace(/^depto\.?\s*/i, ''));
      const mu = medUnitByKey[uk];
      if (!mu || Number(mu.zc || 0) < 3) return;
      const hKeys = Object.keys(fu.historial || {}).sort();
      const lastH = hKeys.length ? fu.historial[hKeys[hKeys.length - 1]] : null;
      const mm = lastH ? Number(hVal(lastH, 'mesesMora', 'mm') || 0) : 0;
      const sp = lastH ? Number(hVal(lastH, 'saldoPendiente', 'sp') || 0) : 0;
      const ca = lastH ? Number(hVal(lastH, 'capitalAtrasado', 'ca') || 0) : 0;
      if (mm >= 3 && sp > 500) {
        out.push({ u: mu.u, ca: ca || sp, mm, zc: mu.zc, l: mu.l });
      }
    });
    out.sort((a, b) => b.ca - a.ca);
    return out;
  }

  function renderEgresosHistoricoDashboard(g, ctrlFin) {
    const wrap = $('finanzas-egresos-wrap');
    const fin = g && g.finanzasGC;
    const hist = fin && fin.egresosHistorico;
    if (!wrap || !hist || !Array.isArray(hist.meses) || !hist.meses.length) return false;

    const allMeses = hist.meses.slice().sort((a, b) => String(a.p).localeCompare(String(b.p)));
    const servMap = {};
    ((fin.serviciosBasicosMensual) || []).forEach((s) => { servMap[s.periodo] = s; });
    const enriched = allMeses.map((m) => Object.assign({}, m, { gasTotal: (servMap[m.p] && servMap[m.p].gasTotal100) || (m.gas30 ? Math.round(m.gas30 / 0.3) : 0) }));
    const years = Array.from(new Set(allMeses.map((m) => m.p.slice(0, 4)))).sort();
    const yrAnual = hist.anual || {};
    const firstYr = years[0], lastYr = years[years.length - 1];
    const aFirst = yrAnual[firstYr] || {};
    const aLast = yrAnual[lastYr] || {};
    const pctDelta = (a, b) => (a > 0 && b > 0) ? Math.round(((b - a) / a) * 1000) / 10 : 0;
    const gcDelta = pctDelta(aFirst.promGC, aLast.promGC);
    const cgeDelta = pctDelta(aFirst.promCge, aLast.promCge);
    const avgAgua = Math.round(allMeses.reduce((a, x) => a + Number(x.agua || 0), 0) / allMeses.length);
    const maxAgua = Math.max(...allMeses.map((x) => Number(x.agua || 0)));
    const avgGas100 = Math.round(enriched.reduce((a, x) => a + Number(x.gasTotal || 0), 0) / enriched.length);
    const maxGas100 = Math.max(...enriched.map((x) => Number(x.gasTotal || 0)));
    const noFondosCount = allMeses.filter((x) => Number(x.fnd || 0) === 0).length;

    const filtMeses = state.egrYearFilter === 'ALL' ? enriched : enriched.filter((m) => m.p.startsWith(state.egrYearFilter + '-'));
    let chartHtml = '';
    const yoySeries = {};
    if (state.egrChartMode === 'yoy') {
      years.forEach((yr) => { yoySeries[yr] = new Array(12).fill(null); });
      enriched.forEach((m) => {
        const yr = m.p.slice(0, 4);
        const mi = Number(m.p.slice(5, 7)) - 1;
        if (yoySeries[yr] && mi >= 0 && mi < 12) yoySeries[yr][mi] = m.gc;
      });
      chartHtml = buildYoYMultiLineSvg(yoySeries, {
        id: 'egr-yoy-chart',
        startZero: false,
        fmtTick: (v) => '$' + (Math.round(v / 100000) / 10) + 'M',
        fmtVal: (v) => fmtClp(v),
      });
    } else if (state.egrChartMode === 'stacked') {
      chartHtml = buildStackedEgresosSvg(filtMeses);
    } else {
      chartHtml = buildUtilitiesLineSvg(filtMeses);
    }

    const picosList = [];
    filtMeses.forEach((m) => {
      (m.picos || []).forEach((pk) => picosList.push({ p: m.p, s: pk.s, m: pk.m }));
    });
    picosList.sort((a, b) => b.m - a.m);

    wrap.innerHTML =
      '<div class="kpi-strip" style="margin-bottom:12px;">' +
        '<div class="kpi-box"><div class="kpi-label">Prom. Mensual GC (' + lastYr + ')</div><div class="kpi-val" style="font-size:1.25rem;">' + fmtClp(aLast.promGC || 0) + '</div><div class="kpi-sub">' + firstYr + ': ' + fmtClp(aFirst.promGC || 0) + ' (' + (gcDelta >= 0 ? '+' : '') + gcDelta + '%)</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Electricidad CGE (' + lastYr + ')</div><div class="kpi-val" style="font-size:1.25rem;color:var(--amber);">' + fmtClp(aLast.promCge || 0) + '</div><div class="kpi-sub">' + firstYr + ': ' + fmtClp(aFirst.promCge || 0) + ' (' + (cgeDelta >= 0 ? '+' : '') + cgeDelta + '%)</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Agua Potable Prom.</div><div class="kpi-val" style="font-size:1.25rem;color:#38BDF8;">' + fmtClp(avgAgua) + '</div><div class="kpi-sub">Máximo: ' + fmtClp(maxAgua) + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Gas Calderas 100% Prom.</div><div class="kpi-val" style="font-size:1.25rem;color:#FB923C;">' + fmtClp(avgGas100) + '</div><div class="kpi-sub">Pico: ' + fmtClp(maxGas100) + (noFondosCount > 0 ? (' · ' + noFondosCount + 'm sin fondo en minuta') : '') + '</div></div>' +
      '</div>' +
      '<div class="hist-toolbar">' +
        '<div class="chips-wrap" style="margin:0;">' +
          '<button type="button" class="chip-btn' + (state.egrChartMode === 'yoy' ? ' active' : '') + '" data-ecm="yoy">📈 Comparativo Anual</button>' +
          '<button type="button" class="chip-btn' + (state.egrChartMode === 'stacked' ? ' active' : '') + '" data-ecm="stacked">🧱 Composición por Rubro</button>' +
          '<button type="button" class="chip-btn' + (state.egrChartMode === 'utils' ? ' active' : '') + '" data-ecm="utils">⚡ Servicios Básicos</button>' +
        '</div>' +
        (state.egrChartMode !== 'yoy'
          ? '<div class="chips-wrap" style="margin:0;">' +
              '<button type="button" class="chip-btn' + (state.egrYearFilter === 'ALL' ? ' active' : '') + '" data-eyf="ALL">Todos (' + enriched.length + 'm)</button>' +
              years.map((yr) => '<button type="button" class="chip-btn' + (state.egrYearFilter === yr ? ' active' : '') + '" data-eyf="' + yr + '">' + yr + '</button>').join('') +
            '</div>'
          : '<span class="muted-text" style="font-size:0.76rem;">' + esc(hist.fuente || '') + '</span>') +
      '</div>' +
      chartHtml +
      '<div class="two-col-grid">' +
        '<div class="panel-card" style="background:rgba(7,13,20,0.45);padding:14px;">' +
          '<h3 style="margin:0 0 8px;font-size:0.92rem;">Participación Promedio por Categoría (' + allMeses.length + ' meses)</h3>' +
          renderEgresosPanelHtml(g, ctrlFin, true) +
        '</div>' +
        '<div class="panel-card" style="background:rgba(7,13,20,0.45);padding:14px;">' +
          '<div class="row-actions" style="justify-content:space-between;margin-bottom:8px;">' +
            '<h3 style="margin:0;font-size:0.92rem;">🔎 Partidas Atípicas / Extraordinarias (≥ $450k)</h3>' +
            '<span class="badge-pill badge-warn">' + picosList.length + '</span>' +
          '</div>' +
          '<div class="hist-picos-list">' +
            (picosList.length
              ? picosList.slice(0, 18).map((pk) => '<div class="hist-pico-row"><span><span class="badge-pill badge-muted" style="margin-right:6px;">' + esc(pk.p) + '</span>' + esc(pk.s) + '</span><strong>' + fmtClp(pk.m) + '</strong></div>').join('')
              : '<p class="muted-text" style="font-size:0.82rem;">Sin partidas extraordinarias en el tramo.</p>') +
          '</div>' +
        '</div>' +
      '</div>';

    wrap.querySelectorAll('[data-ecm]').forEach((b) => {
      b.addEventListener('click', () => { state.egrChartMode = b.getAttribute('data-ecm'); renderEgresosHistoricoDashboard(g, ctrlFin); });
    });
    wrap.querySelectorAll('[data-eyf]').forEach((b) => {
      b.addEventListener('click', () => { state.egrYearFilter = b.getAttribute('data-eyf'); renderEgresosHistoricoDashboard(g, ctrlFin); });
    });
    if (state.egrChartMode === 'yoy') {
      wireYoYTooltips(wrap, yoySeries, (v) => fmtClp(v));
    } else if (state.egrChartMode === 'stacked') {
      const tip = wrap.querySelector('[data-stk-tip]');
      wrap.querySelectorAll('[data-stk-i]').forEach((hit) => {
        const m = filtMeses[Number(hit.getAttribute('data-stk-i'))];
        if (!m || !tip) return;
        hit.addEventListener('mouseenter', () => { tip.innerHTML = formatStackedTip(m); });
        hit.addEventListener('click', () => { tip.innerHTML = formatStackedTip(m); });
      });
    } else {
      const tip = wrap.querySelector('[data-utl-tip]');
      wrap.querySelectorAll('[data-utl-i]').forEach((hit) => {
        const m = filtMeses[Number(hit.getAttribute('data-utl-i'))];
        if (!m || !tip) return;
        hit.addEventListener('mouseenter', () => { tip.innerHTML = formatUtilTip(m); });
        hit.addEventListener('click', () => { tip.innerHTML = formatUtilTip(m); });
      });
    }
    return true;
  }

  function buildPriceVsGasSvg(meses) {
    const closed = meses.filter((m) => !m.parcial && m.gas > 0 && m.vm3 > 0);
    if (!closed.length) return '<p class="muted-text">Sin cierres de gas cerrados.</p>';
    const w = 720, h = 240, padL = 56, padR = 54, padT = 20, padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxGas = Math.max(1, ...closed.map((m) => m.gas)) * 1.1;
    const maxVm3 = Math.max(1, ...closed.map((m) => m.vm3)) * 1.1;
    const step = plotW / closed.length;
    const bw = Math.max(5, step - 4);
    let body = '';
    const pts = [];
    closed.forEach((m, i) => {
      const cx = padL + i * step + step / 2;
      const bh = (m.gas / maxGas) * plotH;
      body += '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + (padT + plotH - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="2" fill="rgba(56,189,248,0.28)"/>';
      const vy = padT + plotH - (m.vm3 / maxVm3) * plotH;
      pts.push(cx.toFixed(1) + ',' + vy.toFixed(1));
      if (i % 3 === 0 || i === closed.length - 1) {
        body += '<text x="' + cx.toFixed(1) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#A9C2B3" font-size="9">' + esc(m.p.slice(2)) + '</text>';
      }
    });
    const line = '<polyline fill="none" stroke="#F59E0B" stroke-width="2.5" points="' + pts.join(' ') + '"/>' +
      closed.map((m, i) => {
        const cx = padL + i * step + step / 2;
        const vy = padT + plotH - (m.vm3 / maxVm3) * plotH;
        const col = m.vm3 >= 6800 ? '#EF4444' : '#F59E0B';
        return '<circle cx="' + cx.toFixed(1) + '" cy="' + vy.toFixed(1) + '" r="3.4" fill="' + col + '"/>' +
          '<rect class="hist-svg-hit" data-px-i="' + i + '" x="' + (padL + i * step).toFixed(1) + '" y="' + padT + '" width="' + step.toFixed(1) + '" height="' + plotH + '" fill="transparent"/>';
      }).join('');
    const grid =
      '<line x1="' + padL + '" y1="' + padT + '" x2="' + (w - padR) + '" y2="' + padT + '" stroke="rgba(124,224,137,0.14)"/>' +
      '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(124,224,137,0.32)"/>' +
      '<text x="' + (padL - 5) + '" y="' + (padT + 4) + '" text-anchor="end" fill="#38BDF8" font-size="9">$' + (Math.round(maxGas / 100000) / 10) + 'M</text>' +
      '<text x="' + (w - padR + 5) + '" y="' + (padT + 4) + '" text-anchor="start" fill="#F59E0B" font-size="9">$' + Math.round(maxVm3).toLocaleString('es-CL') + '/m³</text>';
    const last = closed[closed.length - 1];
    return (
      '<div class="hist-chart-shell">' +
        '<svg viewBox="0 0 ' + w + ' ' + h + '" class="chart-svg">' + grid + body + line + '</svg>' +
        '<div class="hist-tooltip-bar" data-px-tip>' + formatPxTip(last) + '</div>' +
        '<div class="chart-legend">' +
          '<span><i class="dot" style="background:rgba(56,189,248,0.6)"></i> Cuenta Gas 100% (CLP, eje izq.)</span>' +
          '<span><i class="dot" style="background:#F59E0B"></i> Valor unitario $/m³ (eje der.)</span>' +
          '<span><i class="dot" style="background:#EF4444"></i> Alerta ≥ $6.800/m³</span>' +
        '</div>' +
      '</div>'
    );
  }

  function formatPxTip(m) {
    if (!m) return '';
    return (
      '<strong>' + esc(m.p) + '</strong>' +
      '<span>Valor m³: <strong style="color:' + (m.vm3 >= 6800 ? '#EF4444' : '#F59E0B') + ';">' + fmtClp(m.vm3) + '/m³</strong></span>' +
      '<span>Consumo: <strong style="color:#7CE089;">' + fmtM3(m.m3) + '</strong></span>' +
      '<span>Gas Total 100%: <strong>' + fmtClp(m.gas) + '</strong></span>' +
      '<span>Unid. con consumo: ' + (m.act || 0) + ' (en 0: ' + (m.zero || 0) + ')</span>'
    );
  }

  function buildFloorHeatmapSvg(pisos) {
    const resFloors = (pisos || []).filter((f) => f.piso >= 2).sort((a, b) => a.piso - b.piso);
    if (!resFloors.length) return '<p class="muted-text">Sin datos por piso.</p>';
    const w = 720, h = 235, padL = 46, padR = 16, padT = 20, padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxV = Math.max(1, ...resFloors.map((f) => f.avgUnMes)) * 1.1;
    const minV = Math.min(...resFloors.map((f) => f.avgUnMes));
    const step = plotW / resFloors.length;
    const bw = Math.max(10, step - 5);
    let bars = '';
    resFloors.forEach((f, i) => {
      const ratio = (f.avgUnMes - minV) / Math.max(0.1, (maxV / 1.1) - minV);
      const col = ratio > 0.72 ? '#EF4444' : (ratio > 0.45 ? '#F59E0B' : (ratio > 0.22 ? '#7CE089' : '#38BDF8'));
      const bh = Math.max(4, (f.avgUnMes / maxV) * plotH);
      const x = padL + i * step + (step - bw) / 2;
      const y = padT + (plotH - bh);
      bars += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="3" fill="' + col + '"/>' +
        '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#A9C2B3" font-size="9">P' + f.piso + '</text>' +
        '<rect class="hist-svg-hit" data-fl-i="' + i + '" x="' + (padL + i * step).toFixed(1) + '" y="' + padT + '" width="' + step.toFixed(1) + '" height="' + plotH + '" fill="transparent"/>';
    });
    const grid =
      '<line x1="' + padL + '" y1="' + padT + '" x2="' + (w - padR) + '" y2="' + padT + '" stroke="rgba(124,224,137,0.14)"/>' +
      '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(124,224,137,0.32)"/>' +
      '<text x="' + (padL - 5) + '" y="' + (padT + 4) + '" text-anchor="end" fill="#A9C2B3" font-size="9">' + maxV.toFixed(1) + '</text>' +
      '<text x="' + (padL - 5) + '" y="' + (padT + plotH + 3) + '" text-anchor="end" fill="#A9C2B3" font-size="9">0</text>';
    const top = resFloors.reduce((a, b) => b.avgUnMes > a.avgUnMes ? b : a);
    return (
      '<div class="hist-chart-shell">' +
        '<svg viewBox="0 0 ' + w + ' ' + h + '" class="chart-svg">' + grid + bars + '</svg>' +
        '<div class="hist-tooltip-bar" data-fl-tip>' + formatFloorTip(top) + '</div>' +
        '<div class="chart-legend">' +
          '<span><i class="dot" style="background:#38BDF8"></i> Bajo</span>' +
          '<span><i class="dot" style="background:#7CE089"></i> Medio</span>' +
          '<span><i class="dot" style="background:#F59E0B"></i> Alto</span>' +
          '<span><i class="dot" style="background:#EF4444"></i> Muy Alto (m³/depto/mes)</span>' +
        '</div>' +
      '</div>'
    );
  }

  function formatFloorTip(f) {
    if (!f) return '';
    return (
      '<strong>Piso ' + f.piso + ' (' + f.n + ' deptos)</strong>' +
      '<span>Prom/depto/mes: <strong style="color:#7CE089;">' + f.avgUnMes + ' m³</strong></span>' +
      '<span>2024: <strong style="color:#38BDF8;">' + fmtM3(f.m24) + '</strong></span>' +
      '<span>2025: <strong style="color:#F59E0B;">' + fmtM3(f.m25) + '</strong></span>' +
      '<span>2026: <strong style="color:#7CE089;">' + fmtM3(f.m26) + '</strong></span>'
    );
  }

  function renderMedidoresPanel(g) {
    const card = $('finanzas-medidores-card');
    const wrap = $('finanzas-medidores-wrap');
    const sub = $('medidores-subtitle');
    if (!card || !wrap) return;
    const fin = g && g.finanzasGC;
    const med = fin && fin.medidores;
    const isKastor = norm(((g && g.fichaLegal && g.fichaLegal.plataformaFinanciera) || (fin && fin.plataforma) || '')).indexOf('kastor') !== -1;

    if (!med || !Array.isArray(med.meses) || !med.meses.length) {
      if (isKastor) {
        card.classList.remove('hidden');
        wrap.innerHTML = '<p class="muted-text">Aún no hay planillas de medidores cargadas. Usa <strong>"📥 Importar Planillas Medidores"</strong> para cargar archivos <code>Planilla_Medidores_*.xls</code> de Kastor.</p>';
      } else {
        card.classList.add('hidden');
      }
      return;
    }

    card.classList.remove('hidden');
    if (sub) sub.textContent = (med.regla || 'Consumo mensual por unidad') + ' · ' + (med.fuente || '');

    const meses = med.meses.slice().sort((a, b) => String(a.p).localeCompare(String(b.p)));
    const periods = med.periodos || meses.map((m) => m.p);
    const units = Array.isArray(med.unidades) ? med.unidades : [];
    const lastM = meses[meses.length - 1];
    const closedMeses = meses.filter((m) => !m.parcial && m.gas > 0);
    const lastClosed = closedMeses[closedMeses.length - 1] || lastM;
    const totalM3All = meses.reduce((a, x) => a + Number(x.m3 || 0), 0);
    const avgM3All = Math.round((totalM3All / meses.length) * 10) / 10;
    const vm3Vals = closedMeses.map((x) => x.vm3).filter((v) => v > 0);
    const minVm3 = vm3Vals.length ? Math.min(...vm3Vals) : 0;
    const maxVm3 = vm3Vals.length ? Math.max(...vm3Vals) : 0;

    const trabados = units.filter((u) => u.st === 'trabado').sort((a, b) => b.zc - a.zc);
    const sinUso = units.filter((u) => u.st === 'sin_uso');
    const top12 = units
      .filter((u) => /^\d{3,4}$/.test(u.u))
      .map((u) => Object.assign({}, u, { l12: (u.h || []).slice(-12).reduce((a, b) => a + b, 0) }))
      .sort((a, b) => b.l12 - a.l12)
      .slice(0, 15);

    if (!state.medSelectedUnit || !findMeterUnitRecord(g, state.medSelectedUnit)) {
      state.medSelectedUnit = (trabados[0] && trabados[0].u) || (top12[0] && top12[0].u) || (units[0] && units[0].u) || '';
    }
    const selUnit = findMeterUnitRecord(g, state.medSelectedUnit);

    const years = Array.from(new Set(meses.map((m) => m.p.slice(0, 4)))).sort();
    const yoyM3 = {};
    years.forEach((yr) => { yoyM3[yr] = new Array(12).fill(null); });
    meses.forEach((m) => {
      const yr = m.p.slice(0, 4);
      const mi = Number(m.p.slice(5, 7)) - 1;
      if (yoyM3[yr] && mi >= 0 && mi < 12) yoyM3[yr][mi] = m.m3;
    });

    let chartHtml = '';
    if (state.medChartMode === 'seasonal') {
      chartHtml = buildYoYMultiLineSvg(yoyM3, {
        id: 'med-yoy-chart',
        startZero: true,
        fmtTick: (v) => Math.round(v) + ' m³',
        fmtVal: (v) => fmtM3(v),
      });
    } else if (state.medChartMode === 'price') {
      chartHtml = buildPriceVsGasSvg(meses);
    } else {
      chartHtml = buildFloorHeatmapSvg(med.pisos || []);
    }

    const activeAlertList = state.medAlertTab === 'trabados' ? trabados : (state.medAlertTab === 'sin_uso' ? sinUso : top12);
    const alertRowsHtml = activeAlertList.length
      ? activeAlertList.map((u) => {
          const isSel = selUnit && selUnit.u === u.u;
          const rightTxt = state.medAlertTab === 'trabados'
            ? '<span class="badge-pill badge-crit">' + u.zc + 'm en 0 · Lect. ' + u.l + '</span>'
            : (state.medAlertTab === 'sin_uso'
              ? '<span class="badge-pill badge-muted">0 m³ / ' + periods.length + 'm</span>'
              : '<span class="badge-pill badge-warn">' + u.l12 + ' m³ (12m)</span>');
          const subTxt = state.medAlertTab === 'trabados'
            ? 'Histórico previo: ' + (u.s24 + u.s25 + u.s26) + ' m³'
            : ('Prom: ' + u.avg + ' m³/mes · Piso ' + u.p);
          return '<div class="med-alert-row' + (isSel ? ' active' : '') + '" data-med-pick="' + esc(u.u) + '">' +
            '<div><strong>' + (/^\d+$/.test(u.u) ? 'Depto ' : '') + esc(u.u) + '</strong> <span class="muted-text" style="font-size:0.74rem;">· ' + esc(subTxt) + '</span></div>' +
            rightTxt +
          '</div>';
        }).join('')
      : '<p class="muted-text" style="font-size:0.82rem;">Sin unidades en esta categoría.</p>';

    // Cruce automático: Morosos Crónicos (>=3 cuotas) × Medidor en 0 (>=3 meses consecutivos)
    const finUnitsList = (fin && Array.isArray(fin.unidades)) ? fin.unidades : [];
    const medUnitByKey = {};
    units.forEach((mu) => { medUnitByKey[norm(String(mu.u || '').replace(/^depto\.?\s*/i, ''))] = mu; });
    const cruceMorosoCero = [];
    finUnitsList.forEach((fu) => {
      const uk = norm(String(fu.unidad || '').replace(/^depto\.?\s*/i, ''));
      const mu = medUnitByKey[uk];
      if (!mu || mu.zc < 3) return;
      const hKeys = Object.keys(fu.historial || {}).sort();
      const lastH = hKeys.length ? fu.historial[hKeys[hKeys.length - 1]] : null;
      const mm = lastH ? Number(hVal(lastH, 'mesesMora', 'mm') || 0) : 0;
      const sp = lastH ? Number(hVal(lastH, 'saldoPendiente', 'sp') || 0) : 0;
      const ca = lastH ? Number(hVal(lastH, 'capitalAtrasado', 'ca') || 0) : 0;
      if (mm >= 3 && sp > 500) {
        cruceMorosoCero.push({ u: mu.u, ca: ca || sp, mm, zc: mu.zc, l: mu.l });
      }
    });
    cruceMorosoCero.sort((a, b) => b.ca - a.ca);
    const cruceHtml = cruceMorosoCero.length
      ? '<div class="u360-legal-box" style="border-color:rgba(239,68,68,0.45);background:rgba(127,29,29,0.22);margin-bottom:12px;">' +
          '<strong style="color:#FCA5A5;">🚨 Alerta Cruce: Morosos ≥3 cuotas × Medidor en 0 m³ (posibles deshabitados)</strong>' +
          '<div class="u360-pill-row" style="margin-top:6px;">' +
            cruceMorosoCero.map((c) => (
              '<button type="button" class="badge-pill badge-crit" style="cursor:pointer;border:none;" data-med-pick="' + esc(c.u) + '">' +
                'Depto ' + esc(c.u) + ' · ' + fmtClp(c.ca) + ' (' + c.mm + 'm) · ' + c.zc + 'm en 0 m³' +
              '</button>'
            )).join(' ') +
          '</div>' +
        '</div>'
      : '';

    wrap.innerHTML =
      cruceHtml +
      '<div class="kpi-strip" style="margin-bottom:12px;">' +
        '<div class="kpi-box"><div class="kpi-label">Último Mes (' + esc(lastM.p) + ')</div><div class="kpi-val" style="font-size:1.25rem;">' + fmtM3(lastM.m3) + '</div><div class="kpi-sub">Con consumo: ' + lastM.act + ' · en 0: ' + lastM.zero + (lastM.parcial ? ' (sin boleta gas aún)' : '') + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Prom. Mensual (' + meses.length + 'm)</div><div class="kpi-val" style="font-size:1.25rem;color:#38BDF8;">' + avgM3All + ' m³</div><div class="kpi-sub">Acumulado: ' + fmtM3(totalM3All) + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Valor m³ (' + esc(lastClosed.p) + ')</div><div class="kpi-val" style="font-size:1.25rem;color:var(--amber);">' + fmtClp(lastClosed.vm3) + '</div><div class="kpi-sub">Rango hist.: ' + fmtClp(minVm3) + ' – ' + fmtClp(maxVm3) + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Cuenta Gas (' + esc(lastClosed.p) + ')</div><div class="kpi-val" style="font-size:1.25rem;">' + fmtClp(lastClosed.gas) + '</div><div class="kpi-sub">AC 70%: ' + fmtClp(lastClosed.gAc) + ' · GC 30%: ' + fmtClp(lastClosed.gCf) + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Salud Medidores</div><div class="kpi-val" style="font-size:1.25rem;color:' + (trabados.length ? 'var(--red)' : 'var(--emerald)') + ';">' + trabados.length + ' alerta(s)</div><div class="kpi-sub">Trabados/vacíos ≥6m · Siempre 0: ' + sinUso.length + '</div></div>' +
      '</div>' +
      '<div class="hist-toolbar">' +
        '<div class="chips-wrap" style="margin:0;">' +
          '<button type="button" class="chip-btn' + (state.medChartMode === 'seasonal' ? ' active' : '') + '" data-mcm="seasonal">🌡️ Estacionalidad m³ (2024–2026)</button>' +
          '<button type="button" class="chip-btn' + (state.medChartMode === 'price' ? ' active' : '') + '" data-mcm="price">💸 Valor $/m³ vs. Cuenta Gas</button>' +
          '<button type="button" class="chip-btn' + (state.medChartMode === 'floors' ? ' active' : '') + '" data-mcm="floors">🏢 Mapa por Piso</button>' +
        '</div>' +
      '</div>' +
      chartHtml +
      '<div class="two-col-grid">' +
        '<div class="med-unit-inspector">' +
          '<div class="chips-wrap" style="margin-bottom:8px;">' +
            '<button type="button" class="chip-btn' + (state.medAlertTab === 'trabados' ? ' active' : '') + '" data-mat="trabados">⚠️ Posibles Trabados (' + trabados.length + ')</button>' +
            '<button type="button" class="chip-btn' + (state.medAlertTab === 'top' ? ' active' : '') + '" data-mat="top">🔥 Top 12m (' + top12.length + ')</button>' +
            '<button type="button" class="chip-btn' + (state.medAlertTab === 'sin_uso' ? ' active' : '') + '" data-mat="sin_uso">🧊 Siempre 0 (' + sinUso.length + ')</button>' +
          '</div>' +
          '<div class="hist-picos-list" style="max-height:255px;">' + alertRowsHtml + '</div>' +
        '</div>' +
        '<div class="med-unit-inspector">' +
          '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:6px;">' +
            '<h3 style="margin:0;font-size:0.92rem;">🔍 Historial Individual (' + periods.length + ' meses)</h3>' +
            '<input type="search" id="input-med-unit-search" class="search-input" list="med-units-datalist" placeholder="Ej: 1109, 302, Lavanderia" value="' + esc(state.medSelectedUnit) + '" style="max-width:190px;padding:5px 9px;font-size:0.8rem;">' +
            '<datalist id="med-units-datalist">' + units.map((u) => '<option value="' + esc(u.u) + '"></option>').join('') + '</datalist>' +
          '</div>' +
          (selUnit
            ? '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;gap:6px;">' +
                '<strong>' + (/^\d+$/.test(selUnit.u) ? 'Depto ' : '') + esc(selUnit.u) + ' (Piso ' + selUnit.p + ')</strong>' +
                meterStatusBadgeHtml(selUnit.st, selUnit.zc) +
              '</div>' +
              '<div class="med-unit-stats">' +
                '<div class="med-unit-stat"><span>Lectura</span><strong>' + Number(selUnit.l || 0).toLocaleString('es-CL') + '</strong></div>' +
                '<div class="med-unit-stat"><span>Prom/mes</span><strong>' + selUnit.avg + ' m³</strong></div>' +
                '<div class="med-unit-stat"><span>2024</span><strong style="color:#38BDF8;">' + fmtM3(selUnit.s24) + '</strong></div>' +
                '<div class="med-unit-stat"><span>2025</span><strong style="color:#F59E0B;">' + fmtM3(selUnit.s25) + '</strong></div>' +
                '<div class="med-unit-stat"><span>2026</span><strong style="color:#7CE089;">' + fmtM3(selUnit.s26) + '</strong></div>' +
              '</div>' +
              buildUnitMeterBarsSvg(periods, selUnit.h || [], { width: 520, height: 145 })
            : '<p class="muted-text">Busca o haz clic en una unidad para ver su consumo mes a mes.</p>') +
        '</div>' +
      '</div>';

    wrap.querySelectorAll('[data-mcm]').forEach((b) => {
      b.addEventListener('click', () => { state.medChartMode = b.getAttribute('data-mcm'); renderMedidoresPanel(g); });
    });
    wrap.querySelectorAll('[data-mat]').forEach((b) => {
      b.addEventListener('click', () => { state.medAlertTab = b.getAttribute('data-mat'); renderMedidoresPanel(g); });
    });
    wrap.querySelectorAll('[data-med-pick]').forEach((el) => {
      el.addEventListener('click', () => { state.medSelectedUnit = el.getAttribute('data-med-pick'); renderMedidoresPanel(g); });
    });
    const uSearch = $('input-med-unit-search');
    if (uSearch) {
      const applyUnit = () => {
        const hit = findMeterUnitRecord(g, uSearch.value);
        if (hit && hit.u !== state.medSelectedUnit) {
          state.medSelectedUnit = hit.u;
          renderMedidoresPanel(g);
        }
      };
      uSearch.addEventListener('change', applyUnit);
      uSearch.addEventListener('keyup', (ev) => { if (ev.key === 'Enter') applyUnit(); });
    }
    if (state.medChartMode === 'seasonal') {
      wireYoYTooltips(wrap, yoyM3, (v) => fmtM3(v));
    } else if (state.medChartMode === 'price') {
      const closed = meses.filter((m) => !m.parcial && m.gas > 0 && m.vm3 > 0);
      const tip = wrap.querySelector('[data-px-tip]');
      wrap.querySelectorAll('[data-px-i]').forEach((hit) => {
        const m = closed[Number(hit.getAttribute('data-px-i'))];
        if (!m || !tip) return;
        hit.addEventListener('mouseenter', () => { tip.innerHTML = formatPxTip(m); });
        hit.addEventListener('click', () => { tip.innerHTML = formatPxTip(m); });
      });
    } else {
      const resFloors = (med.pisos || []).filter((f) => f.piso >= 2).sort((a, b) => a.piso - b.piso);
      const tip = wrap.querySelector('[data-fl-tip]');
      wrap.querySelectorAll('[data-fl-i]').forEach((hit) => {
        const f = resFloors[Number(hit.getAttribute('data-fl-i'))];
        if (!f || !tip) return;
        hit.addEventListener('mouseenter', () => { tip.innerHTML = formatFloorTip(f); });
        hit.addEventListener('click', () => { tip.innerHTML = formatFloorTip(f); });
      });
    }
  }

  function parseKastorMinutaWorkbook(wb, filename) {
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    let ym = '';
    const fnM = String(filename || '').match(/(\d{4})(\d{2})\.xlsx?$/i);
    if (fnM) ym = fnM[1] + '-' + fnM[2];
    if (!ym) {
      for (let i = 0; i < Math.min(12, rows.length); i++) {
        const pm = String(rows[i][0] || '').match(/(\d{1,2})\/(\d{4})/);
        if (pm) { ym = pm[2] + '-' + String(Number(pm[1])).padStart(2, '0'); break; }
      }
    }
    if (!ym) return null;
    const TOP_MAP = {
      'GASTOS ADMINISTRACION': 'adm', 'GASTOS DE ADMINISTRACION': 'adm',
      'GASTOS MANTENCION': 'mant', 'GASTOS DE MANTENCION': 'mant',
      'GAS CARGO COMUN': 'gas30',
      'GASTOS REPARACION E INSTALACION': 'rep', 'GASTOS REPARACIONES E INSTALACIONES': 'rep',
      'GASTOS USO Y CONSUMO': 'uso', 'GASTOS GENERALES': 'gen',
    };
    const FIXED_RE = /sueldo|imposicion|honorario|c\.g\.e|cge|agua calderas|agua multiuso|seguro|ascensor|gas cargo|adelanto|leyes sociales|servicio de gastos comunes|correos de chile/i;
    let totalGC = 0, totalFondos = 0, inFondos = false;
    let cge = 0, agua = 0, comb = 0, asc = 0, seg = 0, hon = 0, suel = 0;
    const cats = { adm: 0, mant: 0, gas30: 0, rep: 0, uso: 0, gen: 0 };
    const picos = [];
    for (let i = 10; i < rows.length; i++) {
      const r = rows[i];
      const lbl = String(r[0] || '').replace(/\s+/g, ' ').trim();
      if (!lbl) continue;
      const up = cfNormStrict(lbl);
      const val = Number(r[4] || 0);
      if (up.includes('TOTAL GASTO COM')) { totalGC = Math.round(val); continue; }
      if (up.includes('DETALLE DE FONDOS')) { inFondos = true; continue; }
      if (up.includes('TOTAL A COBRAR')) continue;
      if (inFondos) { if (up !== 'FONDO' && val > 0) totalFondos += Math.round(val); continue; }
      if (String(r[1] || '').trim() !== '' || String(r[2] || '').trim() !== '') continue;
      if (Object.prototype.hasOwnProperty.call(TOP_MAP, up)) { cats[TOP_MAP[up]] += Math.round(val); continue; }
      const l = lbl.toLowerCase();
      if (l.includes('c.g.e') || l.includes('cge') || l.includes('electricidad')) cge += val;
      else if (l.includes('agua calderas') || l.startsWith('agua ') || l.includes('essbio')) agua += val;
      else if (l.includes('combustible') || l.includes('petroleo') || l.includes('diesel')) comb += val;
      else if (l.includes('ascensor')) asc += val;
      else if (l.includes('seguro')) seg += val;
      else if (l.includes('honorario') && l.includes('admin')) hon += val;
      else if (/sueldo|imposicion|adelanto|aguinaldo|finiquito|bono|reemplazo|turno extraordinario/.test(l)) suel += val;
      if (val >= 450000 && !FIXED_RE.test(lbl) && !/gas calderas/i.test(lbl)) picos.push({ s: lbl, m: Math.round(val) });
    }
    picos.sort((a, b) => b.m - a.m);
    if (!totalGC) totalGC = cats.adm + cats.mant + cats.gas30 + cats.rep + cats.uso + cats.gen;
    return {
      p: ym, gc: totalGC, fnd: totalFondos,
      adm: cats.adm, mant: cats.mant, gas30: cats.gas30, rep: cats.rep, uso: cats.uso, gen: cats.gen,
      cge: Math.round(cge), agua: Math.round(agua), comb: Math.round(comb),
      asc: Math.round(asc), seg: Math.round(seg), hon: Math.round(hon), suel: Math.round(suel),
      picos: picos.slice(0, 3),
    };
  }

  function parseKastorMedidoresWorkbook(wb, filename) {
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    const fnM = String(filename || '').match(/(\d{1,2})_(\d{4})/);
    if (!fnM) return null;
    const ym = fnM[2] + '-' + String(Number(fnM[1])).padStart(2, '0');
    let gas = 0, gAc = 0, gCf = 0, totalM3 = 0, vm3 = 0, hdrRow = -1;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const c0 = cfNormStrict(r[0]);
      if (c0 === 'TOTALES' && i < 20) { gAc = Number(r[2] || 0); gCf = Number(r[4] || 0); gas = Number(r[9] || 0); }
      if (c0 === 'TOTAL M3 CONSUMIDOS') totalM3 = Number(r[1] || 0);
      if (c0 === 'VALOR M3') vm3 = Number(r[1] || 0);
      if (c0 === 'UNIDAD' && cfNormStrict(r[1]).includes('LECTURA')) { hdrRow = i; break; }
    }
    const readings = {};
    let act = 0, zero = 0, sumM3 = 0;
    if (hdrRow >= 0) {
      for (let i = hdrRow + 1; i < rows.length; i++) {
        const r = rows[i];
        const rawU = String(r[0] || '').trim();
        if (!rawU || /^totales$/i.test(rawU)) continue;
        const u = rawU.replace(/^depto\.?\s*/i, '').trim();
        const m3 = Math.round(Number(r[3] || 0));
        const curr = Math.round(Number(r[2] || 0));
        readings[u] = { m3, curr };
        sumM3 += m3;
        if (m3 > 0) act++; else zero++;
      }
    }
    return { p: ym, m3: Math.round(totalM3 || sumM3), vm3: Math.round(vm3), gas: Math.round(gas), gAc: Math.round(gAc), gCf: Math.round(gCf), act, zero, readings };
  }

  function mergeKastorMinutasIntoGemelo(g, parsedList) {
    if (!g.finanzasGC) g.finanzasGC = { plataforma: 'Kastor', meses: [], unidades: [] };
    const fin = g.finanzasGC;
    if (!fin.egresosHistorico) fin.egresosHistorico = { fuente: 'Minutas Kastor', anual: {}, meses: [] };
    const map = {};
    (fin.egresosHistorico.meses || []).forEach((m) => { map[m.p] = m; });
    parsedList.forEach((m) => { if (m && m.p) map[m.p] = m; });
    const sorted = Object.keys(map).sort().map((k) => map[k]);
    fin.egresosHistorico.meses = sorted;
    fin.egresosHistorico.fuente = sorted.length + ' Minutas Kastor (' + sorted[0].p + ' a ' + sorted[sorted.length - 1].p + ')';
    const anual = {};
    sorted.forEach((m) => {
      const yr = m.p.slice(0, 4);
      if (!anual[yr]) anual[yr] = { meses: 0, totalGC: 0, promGC: 0, totalFondos: 0, cge: 0, promCge: 0, agua: 0, promAgua: 0 };
      anual[yr].meses++;
      anual[yr].totalGC += m.gc;
      anual[yr].totalFondos += m.fnd;
      anual[yr].cge += m.cge;
      anual[yr].agua += m.agua;
    });
    Object.keys(anual).forEach((yr) => {
      const n = anual[yr].meses || 1;
      anual[yr].promGC = Math.round(anual[yr].totalGC / n);
      anual[yr].promCge = Math.round(anual[yr].cge / n);
      anual[yr].promAgua = Math.round(anual[yr].agua / n);
    });
    fin.egresosHistorico.anual = anual;
    const catDefs = [
      { k: 'adm', categoria: 'Administración y Personal' },
      { k: 'uso', categoria: 'Uso y Consumo (Luz/Agua/Comb.)' },
      { k: 'mant', categoria: 'Mantenciones y Seguro' },
      { k: 'gas30', categoria: 'Gas Cargo Común (30%)' },
      { k: 'gen', categoria: 'Gastos Generales y Caja Chica' },
      { k: 'rep', categoria: 'Reparaciones e Instalaciones' },
    ];
    const grand = sorted.reduce((a, x) => a + x.gc, 0) || 1;
    fin.egresosResumen = catDefs.map((cd) => {
      const tot = sorted.reduce((a, x) => a + Number(x[cd.k] || 0), 0);
      return { categoria: cd.categoria, montoTotal: tot, promedioMensual: Math.round(tot / sorted.length), pct: Math.round((tot / grand) * 1000) / 10 };
    }).sort((a, b) => b.montoTotal - a.montoTotal);
    const medGasMap = {};
    ((fin.medidores && fin.medidores.meses) || []).forEach((m) => { medGasMap[m.p] = m.gas || 0; });
    fin.serviciosBasicosMensual = sorted.map((m) => ({
      periodo: m.p, electricidad: m.cge, agua: m.agua, gas: m.gas30,
      gasTotal100: medGasMap[m.p] || 0, combustible: m.comb, total: m.cge + m.agua + m.gas30 + m.comb,
    }));
    const prevCompat = {};
    (fin.meses || []).forEach((m) => { prevCompat[m.periodo] = m; });
    fin.meses = sorted.map((m) => {
      const old = prevCompat[m.p];
      const cob = m.gc + m.fnd;
      return old
        ? Object.assign({}, old, { totalEgresos: m.gc, totalFondos: m.fnd })
        : { periodo: m.p, etiqueta: m.p, totalEmitidoMes: cob, totalEgresos: m.gc, totalFondos: m.fnd, totalCobrado: cob, totalPagado: 0, totalSaldoPendiente: 0, tasaRecaudacionPct: 0, unidadesAlDia: 0, unidadesMora1: 0, unidadesMora2: 0, unidadesMora3Plus: 0 };
    });
    fin.actualizadoEn = new Date().toISOString().slice(0, 10);
    return sorted.length;
  }

  function mergeKastorMedidoresIntoGemelo(g, parsedList) {
    if (!g.finanzasGC) g.finanzasGC = { plataforma: 'Kastor', meses: [], unidades: [] };
    const fin = g.finanzasGC;
    if (!fin.medidores) fin.medidores = { tipo: 'Agua Caliente', regla: '70% Agua Caliente / 30% Cargo Fijo GC', fuente: 'Planillas Kastor', periodos: [], meses: [], pisos: [], unidades: [] };
    const med = fin.medidores;
    const oldPeriods = med.periodos || [];
    const mMap = {};
    (med.meses || []).forEach((m) => { mMap[m.p] = m; });
    const uMap = {};
    (med.unidades || []).forEach((u) => {
      uMap[u.u] = { l: u.l || 0, byP: {} };
      oldPeriods.forEach((p, idx) => { uMap[u.u].byP[p] = (u.h && u.h[idx]) || 0; });
    });
    parsedList.forEach((pm) => {
      if (!pm || !pm.p) return;
      mMap[pm.p] = { p: pm.p, m3: pm.m3, vm3: pm.vm3, gas: pm.gas, gAc: pm.gAc, gCf: pm.gCf, act: pm.act, zero: pm.zero };
      Object.keys(pm.readings || {}).forEach((u) => {
        if (!uMap[u]) uMap[u] = { l: 0, byP: {} };
        uMap[u].byP[pm.p] = pm.readings[u].m3;
        if (pm.readings[u].curr > 0) uMap[u].l = pm.readings[u].curr;
      });
    });
    const newPeriods = Object.keys(mMap).sort();
    med.periodos = newPeriods;
    med.meses = newPeriods.map((p) => mMap[p]);
    const flAgg = {};
    med.unidades = Object.keys(uMap).sort().map((u) => {
      const h = newPeriods.map((p) => Number(uMap[u].byP[p] || 0));
      let s24 = 0, s25 = 0, s26 = 0;
      newPeriods.forEach((p, idx) => {
        if (p.startsWith('2024-')) s24 += h[idx];
        else if (p.startsWith('2025-')) s25 += h[idx];
        else if (p.startsWith('2026-')) s26 += h[idx];
      });
      const tot = h.reduce((a, b) => a + b, 0);
      const avg = Math.round((tot / Math.max(1, newPeriods.length)) * 10) / 10;
      let zc = 0;
      for (let i = h.length - 1; i >= 0; i--) { if (h[i] === 0) zc++; else break; }
      const isRes = /^\d{3,4}$/.test(u);
      const st = tot === 0 ? 'sin_uso' : (((isRes || u === 'Lavanderia') && zc >= 6) ? 'trabado' : ((isRes && s26 >= 75) ? 'alto' : 'ok'));
      const piso = isRes ? Math.floor(Number(u) / 100) : 1;
      if (isRes) {
        if (!flAgg[piso]) flAgg[piso] = { piso, n: 0, m24: 0, m25: 0, m26: 0 };
        flAgg[piso].n++; flAgg[piso].m24 += s24; flAgg[piso].m25 += s25; flAgg[piso].m26 += s26;
      }
      return { u, p: piso, l: uMap[u].l, s24, s25, s26, avg, zc, st, h };
    });
    med.pisos = Object.keys(flAgg).map(Number).sort((a, b) => a - b).map((fl) => {
      const f = flAgg[fl];
      const tot = f.m24 + f.m25 + f.m26;
      return { piso: fl, n: f.n, m24: f.m24, m25: f.m25, m26: f.m26, avgMes: Math.round((tot / Math.max(1, newPeriods.length)) * 10) / 10, avgUnMes: Math.round((tot / Math.max(1, newPeriods.length * f.n)) * 100) / 100 };
    });
    med.fuente = newPeriods.length + ' meses (' + newPeriods[0] + ' a ' + newPeriods[newPeriods.length - 1] + ')';
    return newPeriods.length;
  }

  function renderPresupuesto2027Panel(g) {
    const card = $('finanzas-presupuesto-card');
    const wrap = $('finanzas-presupuesto-wrap');
    const sub = $('presupuesto-subtitle');
    if (!card || !wrap) return;
    const fin = g && g.finanzasGC;
    const ppto = fin && fin.presupuesto2027;
    if (!ppto || !Array.isArray(ppto.meses) || !ppto.meses.length) {
      card.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden');
    if (sub) sub.textContent = ppto.fuente || 'Proyección mensual y simulador por unidad';

    const prom2026 = (fin.egresosHistorico && fin.egresosHistorico.anual && fin.egresosHistorico.anual['2026'] && fin.egresosHistorico.anual['2026'].promGC) || 0;
    const deltaVs26 = (prom2026 > 0 && ppto.promedioMensual > 0) ? Math.round(((ppto.promedioMensual - prom2026) / prom2026) * 1000) / 10 : null;
    const promTotalMes = Math.round((ppto.totalConFondosAnual || ppto.totalAnual) / 12);
    const fondosTot = (ppto.fondoReservaAnual || 0) + (ppto.otrosFondosAnual || 0);

    // SVG monthly bar chart
    const w = 720, h = 215, padL = 58, padR = 16, padT = 18, padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxV = Math.max(1, prom2026, ...ppto.meses.map((m) => Number(m.total || 0))) * 1.1;
    const step = plotW / ppto.meses.length;
    const bw = Math.max(12, Math.min(34, step - 8));
    let bars = '';
    ppto.meses.forEach((m, i) => {
      const x = padL + i * step + (step - bw) / 2;
      const bH = (Number(m.base || 0) / maxV) * plotH;
      const fH = (Number(m.fondos || 0) / maxV) * plotH;
      bars += '<rect x="' + x.toFixed(1) + '" y="' + (padT + plotH - bH).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bH.toFixed(1) + '" rx="2" fill="#2E7D32"><title>' + esc(m.p + ' Base: ' + fmtClp(m.base)) + '</title></rect>';
      if (fH > 0.5) {
        bars += '<rect x="' + x.toFixed(1) + '" y="' + (padT + plotH - bH - fH).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + fH.toFixed(1) + '" rx="2" fill="#38BDF8"><title>' + esc(m.p + ' Fondos: ' + fmtClp(m.fondos)) + '</title></rect>';
      }
      bars += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#A9C2B3" font-size="9.5">' + esc(HIST_MONTHS_SHORT[Number(m.p.slice(5, 7))] || m.p.slice(5)) + '</text>';
    });
    const ref26Line = prom2026 > 0
      ? '<line x1="' + padL + '" y1="' + (padT + plotH - (prom2026 / maxV) * plotH).toFixed(1) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH - (prom2026 / maxV) * plotH).toFixed(1) + '" stroke="#F59E0B" stroke-width="1.8" stroke-dasharray="5 3"/>' +
        '<text x="' + (w - padR - 4) + '" y="' + Math.max(padT + 10, padT + plotH - (prom2026 / maxV) * plotH - 4).toFixed(1) + '" text-anchor="end" fill="#F59E0B" font-size="9.5" font-weight="700">Prom. real 2026: ' + fmtClp(prom2026) + '</text>'
      : '';
    const grid =
      '<line x1="' + padL + '" y1="' + padT + '" x2="' + (w - padR) + '" y2="' + padT + '" stroke="rgba(124,224,137,0.14)"/>' +
      '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(124,224,137,0.32)"/>' +
      '<text x="' + (padL - 6) + '" y="' + (padT + 4) + '" text-anchor="end" fill="#A9C2B3" font-size="9.5">$' + (Math.round(maxV / 100000) / 10) + 'M</text>' +
      '<text x="' + (padL - 6) + '" y="' + (padT + plotH + 3) + '" text-anchor="end" fill="#A9C2B3" font-size="9.5">$0</text>';

    const cats = Array.isArray(ppto.categorias) ? ppto.categorias : [];
    const maxCat = Math.max(1, ...cats.map((c) => c.anual));
    const units = Array.isArray(fin.unidades) ? fin.unidades.filter((u) => Number(u.prorrateoPct || 0) > 0) : [];
    const proys = Array.isArray(ppto.proyectos) ? ppto.proyectos : [];

    wrap.innerHTML =
      '<div class="kpi-strip" style="margin-bottom:12px;">' +
        '<div class="kpi-box"><div class="kpi-label">Ppto. Base Anual 2027</div><div class="kpi-val" style="font-size:1.25rem;">' + fmtClp(ppto.totalAnual) + '</div><div class="kpi-sub">Sin fondos legales</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Prom. Mensual Base</div><div class="kpi-val" style="font-size:1.25rem;color:var(--emerald);">' + fmtClp(ppto.promedioMensual) + '</div><div class="kpi-sub">' + (deltaVs26 !== null ? ('Vs. real 2026: ' + (deltaVs26 >= 0 ? '+' : '') + deltaVs26 + '%') : 'Base proyectada 2027') + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Fondos Proyectados</div><div class="kpi-val" style="font-size:1.25rem;color:#38BDF8;">' + fmtClp(fondosTot) + '</div><div class="kpi-sub">Reserva 5%: ' + fmtClp(ppto.fondoReservaAnual || 0) + (ppto.otrosFondosAnual > 0 ? (' · Otros: ' + fmtClp(ppto.otrosFondosAnual)) : '') + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Total Mensual c/ Fondos</div><div class="kpi-val" style="font-size:1.25rem;color:var(--amber);">' + fmtClp(promTotalMes) + '</div><div class="kpi-sub">Anual total: ' + fmtClp(ppto.totalConFondosAnual || ppto.totalAnual) + '</div></div>' +
      '</div>' +
      '<div class="hist-chart-shell">' +
        '<svg viewBox="0 0 ' + w + ' ' + h + '" class="chart-svg">' + grid + bars + ref26Line + '</svg>' +
        '<div class="chart-legend">' +
          '<span><i class="dot" style="background:#2E7D32"></i> Presupuesto Base Operacional</span>' +
          '<span><i class="dot" style="background:#38BDF8"></i> Fondos (Reserva 5% + Vacaciones/Otros)</span>' +
          (prom2026 > 0 ? '<span><i class="dot" style="background:#F59E0B"></i> Promedio Real 2026</span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="two-col-grid">' +
        '<div class="ppto-sim-box">' +
          '<h3 style="margin:0 0 8px;font-size:0.92rem;">🧮 Simulador GGCC por Unidad (2027)</h3>' +
          '<div class="ppto-sim-controls">' +
            (units.length
              ? '<select id="ppto-sim-unit" class="select-quick" style="min-width:150px;"><option value="">-- Elegir unidad --</option>' + units.map((u) => '<option value="' + esc(u.unidad) + '" data-pr="' + Number(u.prorrateoPct || 0) + '">' + esc(u.unidad) + ' (' + Number(u.prorrateoPct || 0).toFixed(3) + '%)</option>').join('') + '</select>'
              : '') +
            '<label class="field-inline" style="font-size:0.8rem;"><span>Prorrateo %:</span><input type="number" id="ppto-sim-pct" step="0.001" min="0" max="100" value="' + (units[0] ? Number(units[0].prorrateoPct || 0).toFixed(3) : '1.000') + '" style="width:92px;padding:5px 7px;"></label>' +
          '</div>' +
          '<div id="ppto-sim-out" class="med-unit-stats"></div>' +
          (cats.length
            ? '<div style="margin-top:10px;">' + cats.slice(0, 6).map((c) => '<div class="egresos-bar-row" style="margin-bottom:5px;padding:5px 8px;"><div class="egresos-bar-head"><span>' + esc(c.categoria) + '</span><span>' + fmtClp(c.promMes) + '/m <span class="muted-text" style="font-size:0.72rem;">(' + c.pct + '%)</span></span></div><div class="egresos-bar-track"><div class="egresos-bar-fill" style="width:' + Math.max(4, Math.round((c.anual / maxCat) * 100)) + '%"></div></div></div>').join('') + '</div>'
            : '') +
        '</div>' +
        '<div class="ppto-sim-box">' +
          '<h3 style="margin:0 0 8px;font-size:0.92rem;">📋 Proyectos y Focos Presupuestados 2027 (' + proys.length + ')</h3>' +
          (proys.length
            ? '<div class="ppto-proy-list">' + proys.map((p, idx) => '<div class="ppto-proy-item"><span class="badge-pill badge-muted">' + (idx + 1) + '</span><span>' + esc(p) + '</span></div>').join('') + '</div>'
            : '<p class="muted-text" style="font-size:0.82rem;">Sin proyectos listados.</p>') +
        '</div>' +
      '</div>';

    const selU = $('ppto-sim-unit');
    const inpP = $('ppto-sim-pct');
    const outEl = $('ppto-sim-out');
    const calcSim = () => {
      const pct = Math.max(0, Number(inpP.value || 0)) / 100;
      const baseU = Math.round(ppto.promedioMensual * pct);
      const fndU = Math.round((fondosTot / 12) * pct);
      const totU = baseU + fndU;
      outEl.innerHTML =
        '<div class="med-unit-stat"><span>Base Mensual Est.</span><strong>' + fmtClp(baseU) + '</strong></div>' +
        '<div class="med-unit-stat"><span>Fondos Est.</span><strong style="color:#38BDF8;">' + fmtClp(fndU) + '</strong></div>' +
        '<div class="med-unit-stat"><span>Total GGCC Est.</span><strong style="color:var(--emerald);">' + fmtClp(totU) + '</strong></div>' +
        '<div class="med-unit-stat"><span>Anual Est. (12m)</span><strong style="color:var(--amber);">' + fmtClp(totU * 12) + '</strong></div>';
    };
    if (selU) {
      selU.addEventListener('change', () => {
        const opt = selU.options[selU.selectedIndex];
        const pr = opt && opt.getAttribute('data-pr');
        if (pr) { inpP.value = Number(pr).toFixed(3); calcSim(); }
      });
    }
    if (inpP) inpP.addEventListener('input', calcSim);
    calcSim();
  }

  function parseCfEgresosWorkbook(wb, filename) {
    const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const yrM = String(filename || '').match(/(20\d{2})/);
    let yr = yrM ? yrM[1] : '';
    const foundSheets = wb.SheetNames.filter((s) => MONTHS.indexOf(norm(s)) !== -1);
    if (!foundSheets.length) return [];
    if (!yr) {
      const ws0 = XLSX.utils.sheet_to_json(wb.Sheets[foundSheets[0]], { header: 1, defval: '' });
      for (let i = 0; i < Math.min(5, ws0.length); i++) {
        const ym = String(ws0[i].join(' ')).match(/(20\d{2})/);
        if (ym) { yr = ym[1]; break; }
      }
    }
    if (!yr) yr = String(new Date().getFullYear());
    const mapCat = (c) => {
      const k = cfNormStrict(c);
      if (k.includes('REMUNERACION') || k.includes('LEYES SOCIALES') || k.includes('ADMINISTRACION') || k.includes('HONORARIO')) return 'adm';
      if (k.includes('CONSUMO') && !k.includes('INDIVIDUAL')) return 'uso';
      if (k.includes('MANTENCION') || k.includes('SEGURO') || k.includes('INSUMO')) return 'mant';
      if (k.includes('REPARACION') || k.includes('REPUESTO')) return 'rep';
      if (k.includes('GAS CARGO') || (/\bGAS\b/.test(k) && !k.includes('GASTO'))) return 'gas30';
      return 'gen';
    };
    const out = [];
    foundSheets.forEach((sn) => {
      const mi = MONTHS.indexOf(norm(sn));
      const ym = yr + '-' + String(mi + 1).padStart(2, '0');
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '' });
      const rec = { p: ym, gc: 0, fnd: 0, adm: 0, mant: 0, gas30: 0, rep: 0, uso: 0, gen: 0, cge: 0, agua: 0, comb: 0, asc: 0, seg: 0, hon: 0, suel: 0, picos: [] };
      const picos = [];
      let hdrIdx = -1;
      for (let i = 0; i < Math.min(10, rows.length); i++) {
        const line = cfNormStrict(rows[i].join(' '));
        if (line.includes('PROVEEDOR') && line.includes('CATEGORIA')) { hdrIdx = i; break; }
      }
      if (hdrIdx < 0) return;
      for (let i = hdrIdx + 1; i < rows.length; i++) {
        const r = rows[i] || [];
        const prov = String(r[2] || '').trim();
        const desc = String(r[4] || '').trim();
        const cat = String(r[5] || '').trim();
        const val = Math.round(Number(r[10] || 0) || Number(r[13] || 0));
        if (!cat || val <= 0) continue;
        rec[mapCat(cat)] += val;
        rec.gc += val;
        const pn = cfNormStrict(prov);
        const ck = cfNormStrict(cat);
        if (pn.includes('CGE')) rec.cge += val;
        else if (pn.includes('ESSBIO')) rec.agua += val;
        else if (pn.includes('JGR') && ck.includes('MANTENCION')) rec.asc += val;
        if (ck.includes('SEGURO')) rec.seg += val;
        if (ck.includes('ADMINISTRACION')) rec.hon += val;
        if (ck.includes('REMUNERACION')) rec.suel += val;
        if (val >= 450000 && !ck.includes('REMUNERACION') && !ck.includes('ADMINISTRACION') && !ck.includes('SEGURO') && !pn.includes('CGE')) {
          picos.push({ s: (prov + ' · ' + desc).replace(/\s+/g, ' ').slice(0, 62), m: val });
        }
      }
      picos.sort((a, b) => b.m - a.m);
      rec.picos = picos.slice(0, 3);
      if (rec.gc > 0) out.push(rec);
    });
    return out;
  }

  function renderTabFinanzas() {
    const g = getCurrentGemelo();
    renderControlLiveFinanzas(g);
    renderPreEmisionPanel(g);
    renderConveniosPanel(g);
    renderPresupuesto2027Panel(g);
    renderMedidoresPanel(g);
    const ctrlFin = findControlDataForGemelo(g);
    const fin = g.finanzasGC;
    const ctrlWrap = $('finanzas-chart-controls');
    const egrWrap = $('finanzas-egresos-wrap');
    const renderedHistEgr = renderEgresosHistoricoDashboard(g, ctrlFin);
    if (!renderedHistEgr && egrWrap) egrWrap.innerHTML = renderEgresosPanelHtml(g, ctrlFin, false);

    if (!fin || !Array.isArray(fin.meses) || fin.meses.length === 0) {
      $('select-fin-month').innerHTML = '<option value="">Sin datos</option>';
      $('finanzas-kpis').innerHTML = '<div class="lguc-item" style="grid-column:1/-1;">Este edificio aún no tiene históricos de ComunidadFeliz cargados. Usa el script <code>importar_comunidad_feliz.ps1</code> o importa su JSON.</div>';
      if (ctrlWrap) ctrlWrap.innerHTML = '';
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
    const hasUnitFin = Array.isArray(fin.unidades) && fin.unidades.length > 0;
    $('finanzas-kpis').innerHTML = (hasUnitFin
      ? [
          { l: 'Emitido del Mes', v: fmtClp(pm.totalEmitidoMes), s: (fin.totalUnidadesFinancieras || 0) + ' unidades financieras' },
          { l: 'Total Cobrado (c/saldo)', v: fmtClp(pm.totalCobrado), s: 'Egresos reales: ' + fmtClp(pm.totalEgresos) },
          { l: 'Recaudado / Pagado', v: fmtClp(pm.totalPagado), s: 'Eficacia cobro: ' + (pm.tasaRecaudacionPct || 0) + '%' },
          { l: 'Saldo Pendiente', v: fmtClp(pm.totalSaldoPendiente), s: (pm.unidadesMora3Plus || 0) + ' unidades con ≥3 meses mora' },
          { l: 'Suma Prorrateo', v: (fin.sumaProrrateoPct || 0) + '%', s: 'Al día: ' + (pm.unidadesAlDia || 0) + ' · En mora: ' + ((pm.unidadesMora1 || 0) + (pm.unidadesMora2 || 0) + (pm.unidadesMora3Plus || 0)) },
        ]
      : [
          { l: 'Gasto Común del Mes', v: fmtClp(pm.totalEgresos || pm.totalEmitidoMes), s: (fin.totalUnidadesFinancieras || 0) + ' unidades · ' + (fin.plataforma || 'Kastor') },
          { l: 'Fondos del Mes', v: fmtClp(pm.totalFondos || 0), s: 'Según minuta del período' },
          { l: 'Total a Cobrar', v: fmtClp(pm.totalCobrado || pm.totalEmitidoMes), s: 'GC + Fondos emitidos' },
          { l: 'Meses Históricos', v: fin.meses.length + ' meses', s: fin.meses[0].periodo + ' → ' + fin.meses[fin.meses.length - 1].periodo },
          { l: 'Detalle Morosidad', v: 'Pendiente', s: 'Sube reporte de deuda para activar mora' },
        ]
    ).map((k) => '<div class="kpi-box"><div class="kpi-label">' + esc(k.l) + '</div><div class="kpi-val" style="font-size:1.3rem;">' + esc(k.v) + '</div><div class="kpi-sub">' + esc(k.s) + '</div></div>').join('');

    if (ctrlWrap) {
      ctrlWrap.innerHTML =
        '<button type="button" class="chip-btn' + (state.finChartMode === 'ipc' ? ' active' : '') + '" data-fcm="ipc">Curva IPC</button>' +
        '<button type="button" class="chip-btn' + (state.finChartMode === 'bars' ? ' active' : '') + '" data-fcm="bars">Barras</button>' +
        (state.finChartMode === 'ipc'
          ? '<button type="button" class="chip-btn' + (state.finChartRange === '12m' ? ' active' : '') + '" data-fcr="12m">12m</button>' +
            '<button type="button" class="chip-btn' + (state.finChartRange === 'all' ? ' active' : '') + '" data-fcr="all">Todo</button>'
          : '') +
        '<button type="button" id="btn-open-super8" class="btn-ghost btn-sm">🍫 Explicar IPC</button>';
      ctrlWrap.querySelectorAll('[data-fcm]').forEach((b) => {
        b.addEventListener('click', () => { state.finChartMode = b.getAttribute('data-fcm'); renderTabFinanzas(); });
      });
      ctrlWrap.querySelectorAll('[data-fcr]').forEach((b) => {
        b.addEventListener('click', () => { state.finChartRange = b.getAttribute('data-fcr'); renderTabFinanzas(); });
      });
      const s8Btn = $('btn-open-super8');
      if (s8Btn) s8Btn.addEventListener('click', () => openSuper8Modal(g));
    }

    const chartWrap = $('finanzas-chart-wrap');
    if (state.finChartMode === 'ipc') {
      chartWrap.innerHTML = buildIpcChartHtml(fin.meses, {
        range: state.finChartRange,
        fechaInicioGco: (g.asamblea && g.asamblea.fechaInicioGco) || '',
        chartId: 'fin-ipc-chart',
      });
      wireIpcChartInteractions(chartWrap);
    } else {
      chartWrap.innerHTML = buildFinChartSvg(fin.meses);
    }

    const fondos = fin.fondos || [];
    $('finanzas-fondos-wrap').innerHTML = fondos.length === 0
      ? '<p class="muted-text">Sin fondos detallados en la cartola.</p>'
      : fondos.map((f) => (
          '<div class="ops-row"><div class="row-actions" style="justify-content:space-between;"><strong>' + esc(f.nombre) + '</strong><span class="badge-pill ' + (f.saldoMes < 0 ? 'badge-crit' : 'badge-pill') + '">Saldo: ' + fmtClp(f.saldoMes) + '</span></div><div class="muted-text" style="font-size:0.78rem;">Ref ' + esc(f.periodoRef) + ' · Cobrado mes: ' + fmtClp(f.cobradoMes) + ' · Recaudado: ' + fmtClp(f.recaudadoMes) + '</div></div>'
        )).join('');

    const baselinesTab = buildCommunityGGCCBaselinesIntranet(g, activePer);
    const legalList = (fin.unidades || []).map((u) => evaluateUnitLegalStatusIntranet(g, u, activePer, baselinesTab));
    const cntCorteLegal = legalList.filter((l) => l.cumpleCorteLegal).length;
    const isProtected = legalList.filter((l) => l.bloqueoLegalCorte !== null).length;

    const moraChips = [
      { id: 'ALL', lbl: 'Todas (' + (fin.unidades || []).length + ')' },
      { id: '0', lbl: 'Al día (' + (pm.unidadesAlDia || 0) + ')' },
      { id: '1', lbl: '1 mes (' + (pm.unidadesMora1 || 0) + ')' },
      { id: '2', lbl: '2 meses (' + (pm.unidadesMora2 || 0) + ')' },
      { id: '3', lbl: '3+ meses (' + (pm.unidadesMora3Plus || 0) + ')' },
      { id: 'CORTE', lbl: '⚖️ Corte Legal (' + cntCorteLegal + ')' },
      { id: 'PROTEGIDO', lbl: '⚡ Protegidos (' + isProtected + ')' },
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

    renderMorosidadAgingAndPulse(g, activePer, pm);
    renderFinanzasTable(g, activePer);
  }

  function renderMorosidadAgingAndPulse(g, activePer, pm) {
    const wrap = $('finanzas-aging-wrap');
    const fin = g && g.finanzasGC;
    if (!wrap || !fin) {
      if (wrap) wrap.innerHTML = '';
      return;
    }
    const baselines = buildCommunityGGCCBaselinesIntranet(g, activePer);
    const items = (fin.unidades || []).map((u) => ({
      u,
      inmob: isInmobiliariaUnitIntranet(g, u),
      legal: evaluateUnitLegalStatusIntranet(g, u, activePer, baselines),
    })).filter((x) => x.legal.saldoPendiente > 500 || x.legal.moraCF > 0);

    const totalMora = items.reduce((a, x) => a + x.legal.saldoPendiente, 0);
    const moraInmob = items.filter((x) => x.inmob).reduce((a, x) => a + x.legal.saldoPendiente, 0);
    const moraRes = Math.max(0, totalMora - moraInmob);

    const t1 = items.filter((x) => x.legal.mesesRealesEquivalentes < 2 || x.legal.saldoPendiente < 5000);
    const t2 = items.filter((x) => x.legal.saldoPendiente >= 5000 && x.legal.mesesRealesEquivalentes >= 2 && !x.legal.cumpleCorteLegal);
    const t3 = items.filter((x) => x.legal.cumpleCorteLegal && x.legal.mesesRealesEquivalentes < 6);
    const t4 = items.filter((x) => x.legal.cumpleCorteLegal && x.legal.mesesRealesEquivalentes >= 6);

    const buckets = [
      { id: 'T1', lbl: 'Tramo 1: < 2 GGCC', sub: 'Preventivo', list: t1, color: '#F59E0B' },
      { id: 'T2', lbl: 'Tramo 2: 2 a <3 GGCC', sub: 'Diario Mural', list: t2, color: '#F97316' },
      { id: 'T3', lbl: 'Tramo 3: 3 a <6 GGCC', sub: 'Corte Art. 20', list: t3, color: '#EF4444' },
      { id: 'T4', lbl: 'Tramo 4: ≥ 6 GGCC', sub: 'Crónico / Prejudicial', list: t4, color: '#991B1B' },
    ];

    const fondos = fin.fondos || [];
    const frObj = fondos.find((f) => norm(f.nombre).indexOf('reserva') !== -1);
    const frSaldo = frObj ? Number(frObj.saldoMes || 0) : 0;
    const egrMes = Number((pm && pm.totalEgresos) || 0);
    const cobMeses = (egrMes > 0 && frSaldo > 0) ? (Math.round((frSaldo / egrMes) * 10) / 10) : 0;

    // Pulso Semanal desde CF_Log_Pagos del período activo
    const logs = (state.cfLogPagos || []).filter((p) => norm(p.edificioId) === norm(g.edificioId) && String(p.fecha || '').slice(0, 7) === activePer);
    const weeks = [0, 0, 0, 0];
    logs.forEach((p) => {
      const day = Number(String(p.fecha || '').slice(8, 10) || 0);
      if (day >= 1 && day <= 7) weeks[0] += Number(p.monto || 0);
      else if (day <= 14) weeks[1] += Number(p.monto || 0);
      else if (day <= 21) weeks[2] += Number(p.monto || 0);
      else if (day >= 22) weeks[3] += Number(p.monto || 0);
    });
    const maxW = Math.max(1, ...weeks);

    wrap.innerHTML =
      '<div class="aging-grid">' +
        buckets.map((b) => {
          const monto = b.list.reduce((a, x) => a + x.legal.saldoPendiente, 0);
          const pct = totalMora > 0 ? Math.round((monto / totalMora) * 100) : 0;
          return '<div class="aging-card" data-aging-f="' + b.id + '" title="Clic para filtrar unidades en ' + esc(b.lbl) + '">' +
            '<div class="row-actions" style="justify-content:space-between;"><strong>' + esc(b.lbl) + '</strong><span class="badge-pill badge-muted">' + b.list.length + ' u</span></div>' +
            '<div style="font-size:1.08rem;font-weight:700;margin-top:4px;">' + fmtClp(monto) + '</div>' +
            '<div class="muted-text" style="font-size:0.74rem;">' + esc(b.sub) + ' · ' + pct + '% de la mora</div>' +
            '<div class="aging-bar"><div class="aging-fill" style="width:' + pct + '%;background:' + b.color + ';"></div></div>' +
          '</div>';
        }).join('') +
      '</div>' +
      '<div class="two-col-grid" style="margin-bottom:8px;">' +
        '<div class="u360-legal-box" style="margin-bottom:0;">' +
          '<strong>🏢 Residentes vs. Inmobiliaria &amp; Fondo Reserva</strong>' +
          '<div class="muted-text" style="font-size:0.8rem;margin-top:5px;">' +
            'Mora Residentes: <strong>' + fmtClp(moraRes) + '</strong>' +
            (moraInmob > 0 ? (' · Mora Inmobiliaria: <strong style="color:var(--amber);">' + fmtClp(moraInmob) + '</strong>') : ' · Sin mora inmobiliaria') +
            (cobMeses > 0 ? (' · Cobertura Fondo Reserva: <strong style="color:var(--emerald);">' + cobMeses + ' meses de egresos</strong>') : '') +
          '</div>' +
        '</div>' +
        '<div class="u360-legal-box" style="margin-bottom:0;">' +
          '<strong>📆 Pulso Semanal Recaudado vía API (' + esc(activePer) + ' · ' + logs.length + ' abonos)</strong>' +
          '<div class="week-pulse-grid">' +
            weeks.map((wAmt, wi) => '<div class="week-bar-col"><div>Sem ' + (wi + 1) + ' (' + (wi * 7 + 1) + '-' + (wi === 3 ? 31 : (wi + 1) * 7) + ')</div><strong>' + fmtClp(wAmt) + '</strong><div class="aging-bar"><div class="aging-fill" style="width:' + Math.round((wAmt / maxW) * 100) + '%;background:var(--emerald);"></div></div></div>').join('') +
          '</div>' +
        '</div>' +
      '</div>';

    wrap.querySelectorAll('[data-aging-f]').forEach((card) => {
      card.addEventListener('click', () => {
        state.finMoraFilter = card.getAttribute('data-aging-f');
        renderFinanzasTable(g, activePer);
      });
    });
  }

  function printDiarioMuralA4(g) {
    if (!g || !g.finanzasGC) return;
    const fin = g.finanzasGC;
    const activePer = state.finPeriod || (fin.meses && fin.meses.length ? fin.meses[fin.meses.length - 1].periodo : '');
    const baselines = buildCommunityGGCCBaselinesIntranet(g, activePer);
    const list = (fin.unidades || []).map((u) => ({
      u,
      legal: evaluateUnitLegalStatusIntranet(g, u, activePer, baselines),
    })).filter((x) => !x.legal.hasConvenio && x.legal.saldoPendiente >= 5000 && x.legal.mesesRealesEquivalentes >= 2)
      .sort((a, b) => b.legal.saldoPendiente - a.legal.saldoPendiente);

    const win = window.open('', '_blank', 'width=860,height=1000');
    if (!win) { alert('Permite ventanas emergentes para imprimir el Diario Mural.'); return; }
    const total = list.reduce((a, x) => a + x.legal.saldoPendiente, 0);
    win.document.open();
    win.document.write(
      '<!DOCTYPE html><html lang="es-CL"><head><meta charset="UTF-8"><title>Diario Mural Morosidad — ' + esc(g.nombre) + '</title>' +
      '<style>@page{size:A4 portrait;margin:14mm;}body{font-family:Arial,sans-serif;color:#111;margin:0;padding:18px;font-size:12px;}' +
      '.hdr{background:#11271D;color:#fff;padding:14px 18px;border-radius:8px;margin-bottom:14px;}' +
      'table{width:100%;border-collapse:collapse;margin-top:10px;}th,td{border:1px solid #CBD5E1;padding:7px 9px;text-align:left;}th{background:#F1F5F9;}' +
      '@media print{.no-print{display:none;}}</style></head><body>' +
      '<div class="no-print" style="margin-bottom:10px;text-align:right;"><button onclick="window.print()" style="padding:8px 14px;background:#163A2B;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:700;">🖨️ Imprimir Diario Mural A4</button></div>' +
      '<div class="hdr"><div style="font-size:10px;color:#7CE089;font-weight:700;">LEY 19.628 / LEY 21.442 · AVISO DE MOROSIDAD ANONIMIZADO (≥ 2 GGCC)</div>' +
      '<h1 style="margin:4px 0 0;font-size:18px;">' + esc(g.nombre) + ' · Período ' + esc(activePer) + '</h1></div>' +
      '<p>Unidades publicables con <strong>≥ 2 gastos comunes vencidos</strong> sin convenio vigente (sin nombres ni RUTs en cumplimiento Ley 19.628): <strong>' + list.length + ' unidad(es) · Total ' + fmtClp(total) + '</strong></p>' +
      '<table><thead><tr><th>Unidad</th><th>Meses Equiv.</th><th>Deuda Capital / Vencida</th><th>Situación</th></tr></thead><tbody>' +
      (list.length ? list.map((x) => '<tr><td><strong>' + esc(x.u.unidad) + '</strong></td><td>' + x.legal.mesesRealesEquivalentes + ' GGCC</td><td>' + fmtClp(x.legal.saldoPendiente) + '</td><td>' + (x.legal.cumpleCorteLegal ? 'Habilitado corte Art. 20' : (x.legal.isElectro ? 'Protección Ley 21.304' : 'Aviso preventivo mural')) + '</td></tr>').join('') : '<tr><td colspan="4">Sin unidades con ≥ 2 GGCC sin convenio en este período.</td></tr>') +
      '</tbody></table></body></html>'
    );
    win.document.close();
  }

  function printNominaHabilesAsambleaA4(g) {
    if (!g) return;
    const fin = g.finanzasGC || {};
    const activePer = state.finPeriod || (fin.meses && fin.meses.length ? fin.meses[fin.meses.length - 1].periodo : '');
    const baselines = buildCommunityGGCCBaselinesIntranet(g, activePer);
    const units = (fin.unidades || []).slice().sort((a, b) => String(a.unidad || '').localeCompare(String(b.unidad || ''), 'es', { numeric: true }));
    const evaluated = units.map((u) => ({ u, legal: evaluateUnitLegalStatusIntranet(g, u, activePer, baselines) }));
    const habilesCnt = evaluated.filter((x) => x.legal.esHabilAsamblea).length;

    const win = window.open('', '_blank', 'width=900,height=1020');
    if (!win) { alert('Permite ventanas emergentes para imprimir la Nómina.'); return; }
    win.document.open();
    win.document.write(
      '<!DOCTYPE html><html lang="es-CL"><head><meta charset="UTF-8"><title>Nómina Hábiles Asamblea — ' + esc(g.nombre) + '</title>' +
      '<style>@page{size:A4 portrait;margin:12mm;}body{font-family:Arial,sans-serif;color:#111;margin:0;padding:16px;font-size:11px;}' +
      '.hdr{background:#11271D;color:#fff;padding:12px 16px;border-radius:8px;margin-bottom:10px;}' +
      'table{width:100%;border-collapse:collapse;}th,td{border:1px solid #CBD5E1;padding:5px 7px;text-align:left;}th{background:#F1F5F9;}' +
      '.ok{color:#15803D;font-weight:700;}.no{color:#B91C1C;font-weight:700;}@media print{.no-print{display:none;}}</style></head><body>' +
      '<div class="no-print" style="margin-bottom:10px;text-align:right;"><button onclick="window.print()" style="padding:8px 14px;background:#163A2B;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:700;">🖨️ Imprimir Nómina A4</button></div>' +
      '<div class="hdr"><div style="font-size:10px;color:#7CE089;font-weight:700;">ART. 15 Y 17 LEY N° 21.442 · NÓMINA OFICIAL DE ASISTENCIA Y DERECHO A VOTO</div>' +
      '<h1 style="margin:3px 0 0;font-size:17px;">' + esc(g.nombre) + ' · Hábiles: ' + habilesCnt + ' / ' + evaluated.length + ' unidades</h1></div>' +
      '<table><thead><tr><th>Unidad</th><th>Prorrateo %</th><th>Habilidad Voto Art. 15/17</th><th>Asistente / Apoderado</th><th style="width:140px;">Firma</th></tr></thead><tbody>' +
      evaluated.map((x) => {
        const cls = x.legal.esHabilAsamblea ? 'ok' : 'no';
        const lbl = x.legal.hasConvenio ? 'HÁBIL (CONVENIO)' : (x.legal.esHabilAsamblea ? 'HÁBIL' : 'INHÁBIL (ART. 15)');
        return '<tr><td><strong>' + esc(x.u.unidad) + '</strong></td><td>' + Number(x.u.prorrateoPct || 0).toFixed(3) + '%</td><td class="' + cls + '">' + lbl + '</td><td></td><td></td></tr>';
      }).join('') +
      '</tbody></table></body></html>'
    );
    win.document.close();
  }

  function renderFinanzasTable(g, activePer) {
    const fin = g.finanzasGC;
    if (!fin) return;
    const q = norm($('search-fin-units').value);
    const baselines = buildCommunityGGCCBaselinesIntranet(g, activePer);
    const rows = (fin.unidades || []).filter((u) => {
      const h = (u.historial && u.historial[activePer]) || {};
      const mora = hVal(h, 'mesesMora', 'mm');
      const legal = evaluateUnitLegalStatusIntranet(g, u, activePer, baselines);
      if (state.finMoraFilter !== 'ALL') {
        if (state.finMoraFilter === 'CORTE' && !legal.cumpleCorteLegal) return false;
        else if (state.finMoraFilter === 'PROTEGIDO' && legal.bloqueoLegalCorte === null) return false;
        else if (state.finMoraFilter === 'T1' && !(legal.mesesRealesEquivalentes < 2 || legal.saldoPendiente < 5000)) return false;
        else if (state.finMoraFilter === 'T2' && !(legal.saldoPendiente >= 5000 && legal.mesesRealesEquivalentes >= 2 && !legal.cumpleCorteLegal)) return false;
        else if (state.finMoraFilter === 'T3' && !(legal.cumpleCorteLegal && legal.mesesRealesEquivalentes < 6)) return false;
        else if (state.finMoraFilter === 'T4' && !(legal.cumpleCorteLegal && legal.mesesRealesEquivalentes >= 6)) return false;
        else if (state.finMoraFilter === '3' && mora < 3) return false;
        else if (['CORTE', 'PROTEGIDO', 'T1', 'T2', 'T3', 'T4', '3'].indexOf(state.finMoraFilter) === -1 && String(mora) !== state.finMoraFilter) return false;
      }
      if (!q) return true;
      const subsTxt = (u.subunidades || []).map((s) => s.nombre).join(' ');
      return norm(u.unidad + ' ' + subsTxt + ' ' + hStr(h, 'formaPago', 'fm')).indexOf(q) !== -1;
    });

    if (rows.length === 0) {
      $('finanzas-units-table').innerHTML = '<p class="muted-text">No hay unidades que coincidan con el filtro.</p>';
      return;
    }

    let html = '<table class="fin-table"><thead><tr><th>Unidad</th><th>Prorrateo</th><th>Subunidades</th><th>Emisión Mes</th><th>Cap. Atrasado</th><th>Total Cobrado</th><th>Pagado</th><th>Saldo Pendiente</th><th>Forma Pago</th><th>Mora</th><th>Escudo Legal / Voto</th></tr></thead><tbody>';
    rows.forEach((u) => {
      const h = (u.historial && u.historial[activePer]) || {};
      const mora = hVal(h, 'mesesMora', 'mm');
      const legal = evaluateUnitLegalStatusIntranet(g, u, activePer, baselines);
      const subs = (u.subunidades || []).map((s) => s.nombre).join(', ');
      const bCls = mora === 0 ? 'badge-pill' : (mora === 1 ? 'badge-warn' : 'badge-crit');
      const moraLbl = mora === 0 ? 'Al día' : (mora >= 3 ? '3+ meses' : mora + ' mes' + (mora > 1 ? 'es' : ''));
      const legalPill = legal.isElectro
        ? '<span class="badge-pill badge-electro">⚡ Electrodep.</span>'
        : (legal.hasConvenio
          ? '<span class="badge-pill">🤝 Convenio</span>'
          : (legal.alertaErroneaCF
            ? '<span class="badge-pill badge-warn">⚠️ &lt;3 GGCC (' + legal.mesesRealesEquivalentes + 'm)</span>'
            : (legal.cumpleCorteLegal
              ? '<span class="badge-pill badge-crit">⚖️ Corte Legal</span>'
              : (legal.esHabilAsamblea ? '<span class="badge-pill badge-muted">🗳️ Hábil</span>' : '<span class="badge-pill badge-warn">🚫 Inhábil</span>'))));
      html +=
        '<tr data-fin-unit="' + esc(u.unidad) + '" title="Clic para abrir Ficha 360°">' +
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
          '<td>' + legalPill + '</td>' +
        '</tr>';
    });
    html += '</tbody></table>';
    $('finanzas-units-table').innerHTML = html;
    $('finanzas-units-table').querySelectorAll('[data-fin-unit]').forEach((tr) => {
      tr.addEventListener('click', () => openUnitHistoryModal(g, tr.getAttribute('data-fin-unit')));
    });
  }

  /* ======================================================================
     TAB 7: CONCILIACIÓN BANCARIA DIARIA & MODO EXCEL SIN API COMUNIDADFELIZ
     ====================================================================== */
  function cfNormStrict(txt) {
    return String(txt || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9\s.-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function cfCleanRutLocal(rut) {
    const s = String(rut || '').toUpperCase().replace(/[^0-9K]/g, '').replace(/^0+/, '');
    if (s.length < 7 || s.length > 9) return '';
    return s;
  }

  function cfIsValidRutLocal(rut, extraBlacklist) {
    const clean = cfCleanRutLocal(rut);
    if (clean.length < 7 || clean.length > 9) return false;
    if (clean === '764749650' || clean === '766932185') return false;
    if (extraBlacklist && extraBlacklist[clean]) return false;
    const body = clean.slice(0, -1);
    const dv = clean.slice(-1);
    if (!/^\d{6,8}$/.test(body)) return false;
    let sum = 0;
    let mul = 2;
    for (let i = body.length - 1; i >= 0; i--) {
      sum += Number(body[i]) * mul;
      mul = mul === 7 ? 2 : mul + 1;
    }
    const rem = 11 - (sum % 11);
    const expected = rem === 11 ? '0' : (rem === 10 ? 'K' : String(rem));
    return dv === expected;
  }

  function cfExtractValidRutsLocal(text, extraBlacklist) {
    const raw = String(text || '').toUpperCase();
    const matches = raw.match(/\b0?\d{1,2}\.?\d{3}\.?\d{3}-?[0-9K]\b|\b0\d{7,8}[0-9K]\b|\b\d{7,8}-[0-9K]\b/g) || [];
    const out = [];
    for (let i = 0; i < matches.length; i++) {
      const clean = cfCleanRutLocal(matches[i]);
      if (clean && cfIsValidRutLocal(clean, extraBlacklist) && out.indexOf(clean) === -1) {
        out.push(clean);
      }
    }
    return out;
  }

  const CF_BANK_STOPWORDS_LOCAL = {
    DE: 1, DEL: 1, LA: 1, LAS: 1, LOS: 1, EL: 1, Y: 1, E: 1, DA: 1, DO: 1, DOS: 1,
    SAN: 1, SANTA: 1, SPA: 1, LTDA: 1, SA: 1, SRL: 1, EIRL: 1, CIA: 1, LIMITADA: 1,
    TRASPASO: 1, APP: 1, TEF: 1, TRANSFERENCIA: 1, TRANSF: 1, ABONO: 1, PAGO: 1, INTERNET: 1,
    SUCURSAL: 1, CAJA: 1, VECINA: 1, BCO: 1, BANCO: 1, CHILE: 1, ESTADO: 1, SCOTIABANK: 1,
    SANTANDER: 1, BCI: 1, ITAU: 1, BICE: 1, FALABELLA: 1, RIPLEY: 1, CONSORCIO: 1, SECURITY: 1,
    CTA: 1, CUENTA: 1, RUT: 1, CORRIENTE: 1, VISTA: 1, AHORRO: 1, A: 1, POR: 1, DESDE: 1, EN: 1,
    GC: 1, GGCC: 1, GASTO: 1, GASTOS: 1, COMUN: 1, COMUNES: 1, MES: 1, DEPTO: 1, DPTO: 1,
    DEPARTAMENTO: 1, OFICINA: 1, OF: 1, UNIDAD: 1, TORRE: 1, EDIFICIO: 1, CONDOMINIO: 1,
  };

  function cfTokenizeNameLocal(str) {
    let s = cfNormStrict(str);
    s = s.replace(/\b0?\d{1,2}\.?\d{3}\.?\d{3}-?[0-9K]\b/g, ' ');
    s = s.replace(/\b\d{6,}\b/g, ' ');
    s = s.replace(/^(?:APP[-\s]*)?(?:TRASPASO|TEF|TRANSFERENCIA|TRANSF\.?|ABONO|PAGO|DEPOSITO)\s*(?:DE|A)?\s*[:.-]?\s*/i, '');
    s = s.replace(/[-./]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!s) return [];
    return s.split(/\s+/)
      .map((w) => w.replace(/[^A-Z0-9]/g, ''))
      .filter((w) => w.length >= 2 && !CF_BANK_STOPWORDS_LOCAL[w] && !/^\d+$/.test(w));
  }

  function cfMatchNameTokensLocal(glosaTokens, targetTokens) {
    if (!glosaTokens || !glosaTokens.length || !targetTokens || targetTokens.length < 2) return false;
    const used = {};
    let exactHits = 0;
    let strongExactHits = 0;
    let prefixHits = 0;

    for (let gi = 0; gi < glosaTokens.length; gi++) {
      const g = glosaTokens[gi];
      let matchedIdx = -1;
      for (let ti = 0; ti < targetTokens.length; ti++) {
        if (used[ti]) continue;
        if (g === targetTokens[ti]) {
          matchedIdx = ti;
          break;
        }
      }
      if (matchedIdx !== -1) {
        used[matchedIdx] = true;
        exactHits++;
        if (g.length >= 3) strongExactHits++;
      } else if ((gi === glosaTokens.length - 1 && g.length >= 2) || g.length >= 4) {
        for (let ti = 0; ti < targetTokens.length; ti++) {
          if (used[ti]) continue;
          if (targetTokens[ti].indexOf(g) === 0 && targetTokens[ti].length > g.length) {
            used[ti] = true;
            prefixHits++;
            break;
          }
        }
      }
    }
    const totalHits = exactHits + prefixHits;
    return (strongExactHits >= 2 && totalHits >= 2 && (totalHits >= Math.min(3, glosaTokens.length) || strongExactHits === targetTokens.length))
      || (strongExactHits >= 3)
      || (strongExactHits === 2 && targetTokens.length === 2);
  }

  function cfResolveUnitLocal(rawUnit, unitByNormMap) {
    const s = cfNormStrict(rawUnit);
    if (!s) return null;
    if (unitByNormMap[s]) return unitByNormMap[s];
    const compact = s.replace(/\s+/g, '');
    if (unitByNormMap[compact]) return unitByNormMap[compact];
    const m1 = s.match(/^(?:DEPTO|DPTO|DEPARTAMENTO|OFICINA|OF|UNIDAD)?\s*([AB])\s*[-.]?\s*(\d{3,4})$/);
    if (m1) {
      const k1 = m1[1] + ' ' + m1[2];
      if (unitByNormMap[k1]) return unitByNormMap[k1];
      if (unitByNormMap[m1[1] + m1[2]]) return unitByNormMap[m1[1] + m1[2]];
    }
    const m2 = s.match(/^(\d{3,4})\s*[-.]?\s*([AB])$/);
    if (m2) {
      const k2 = m2[2] + ' ' + m2[1];
      if (unitByNormMap[k2]) return unitByNormMap[k2];
      if (unitByNormMap[m2[2] + m2[1]]) return unitByNormMap[m2[2] + m2[1]];
    }
    const m3 = s.match(/^(?:DEPTO|DPTO|DEPARTAMENTO|OFICINA|OF|UNIDAD)\s*[-.]?\s*(\d{3,4})$/);
    if (m3 && unitByNormMap[m3[1]]) return unitByNormMap[m3[1]];
    return null;
  }

  function getConcilUnitKey(u) {
    if (!u) return '';
    if (Number(u.propertyId) > 0) return String(Number(u.propertyId));
    const uname = String(u.unidad || '').trim();
    return uname ? ('UNIT:' + uname) : '';
  }

  function getItemConcilUnitKey(it) {
    if (!it) return '';
    if (Number(it.propertyId) > 0) return String(Number(it.propertyId));
    const uname = String(it.unidad || '').trim();
    return uname ? ('UNIT:' + uname) : '';
  }

  function hasConcilUnit(it) {
    return Boolean(it && (String(it.unidad || '').trim() || Number(it.propertyId || 0) > 0));
  }

  function findConcilUnitByKey(val) {
    const raw = String(val || '').trim();
    if (!raw) return null;
    const units = state.concilUnits || [];
    const byKey = units.find((u) => String(u.unitKey || getConcilUnitKey(u)) === raw);
    if (byKey) return byKey;
    const cleanU = raw.replace(/^UNIT:/, '');
    const targetNorm = extractUnitFinKey(cleanU);
    return units.find((u) => extractUnitFinKey(u.unidad) === targetNorm || norm(u.unidad) === norm(cleanU)) || null;
  }

  function normalizeCfExcelUnitName(g, rawUnidad, rawTorre) {
    let u = String(rawUnidad || '').trim().replace(/\s+/g, ' ');
    if (!u) return '';
    u = u.replace(/^(?:Depto\.?|Dpto\.?|Departamento|Oficina|Of\.?|Unidad)\s+/i, '').trim();
    const isAp = norm(g && g.edificioId) === 'ap-8492k' || norm(g && g.nombre).indexOf('anibal pinto') !== -1;
    let torre = String(rawTorre || '').trim().replace(/^torre\s*/i, '').toUpperCase();
    if (isAp && /^[AB]$/i.test(torre) && !/^[AB]\b/i.test(u)) {
      u = torre + ' ' + u;
    } else if (torre && torre.length === 1 && !/^[A-Z]\b/i.test(u) && /^\d+$/.test(u)) {
      u = torre + ' ' + u;
    }
    if (isAp) {
      u = u.replace(/^([AB])\s*[-.]?\s*(\d{2,4})$/i, (_, t, num) => t.toUpperCase() + ' ' + num);
    }
    return u;
  }

  function detectCfExcelPeriod(fileName, rows) {
    const src = [String(fileName || '')]
      .concat((rows || []).slice(0, 8).map((r) => (r || []).join(' ')))
      .join(' ');
    const mIso = src.match(/\b(20\d{2})[-_/](\d{1,2})\b/);
    if (mIso) return mIso[1] + '-' + String(mIso[2]).padStart(2, '0');
    const months = {
      enero: '01', febrero: '02', marzo: '03', abril: '04', mayo: '05', junio: '06',
      julio: '07', agosto: '08', septiembre: '09', setiembre: '09', octubre: '10', noviembre: '11', diciembre: '12',
    };
    const low = cfNormStrict(src).toLowerCase();
    const mName = low.match(/\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b[\s\w-]*\b(20\d{2})\b/);
    if (mName) return mName[2] + '-' + months[mName[1]];
    return new Date().toISOString().slice(0, 7);
  }

  function parseCfExcelFile(file, g) {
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

          const isUnitHdr = (h) => h === 'UNIDAD' || h === 'UNIDADES' || h === 'PROPIEDAD' || h === 'DEPARTAMENTO' || h === 'DEPTO' || (/\b(UNIDAD|UNIDADES)\b/.test(h) && h.indexOf('COMUNIDAD') === -1);
          const isFinHdr = (h) => /\b(RESIDENTE|COPROPIETARIO|COBRO|PAGADO|ABONOS|SALDO|DEUDA|MOROSIDAD|MESES|ESTADO|MONTO|FOLIO|FORMA PAGO|FECHA PAGO|TOTAL|ROL)\b/.test(h);
          let hdrIdx = -1;
          for (let i = 0; i < Math.min(25, rows.length); i++) {
            const cells = (rows[i] || []).map((c) => cfNormStrict(c));
            if (cells.some(isUnitHdr) && cells.some(isFinHdr)) {
              hdrIdx = i;
              break;
            }
          }
          if (hdrIdx === -1) {
            throw new Error('No se encontró columna "Unidad" en "' + file.name + '". Si es una cartola del banco, súbela en el botón "2. Subir Cartola Bancaria".');
          }

          const headers = (rows[hdrIdx] || []).map((c) => cfNormStrict(c));
          const findCol = (preds, excludes) => {
            const exList = Array.isArray(excludes) ? excludes : [];
            const isExcluded = (h) => exList.some((ex) => h.indexOf(ex) !== -1);
            for (let pi = 0; pi < preds.length; pi++) {
              const idxExact = headers.findIndex((h) => h === preds[pi] && !isExcluded(h));
              if (idxExact !== -1) return idxExact;
            }
            for (let pi = 0; pi < preds.length; pi++) {
              const idxPart = headers.findIndex((h) => h.indexOf(preds[pi]) !== -1 && !isExcluded(h));
              if (idxPart !== -1) return idxPart;
            }
            return -1;
          };

          const cUnidad = findCol(['UNIDAD', 'UNIDADES', 'PROPIEDAD', 'DEPARTAMENTO', 'DEPTO'], ['COMUNIDAD', 'TOTAL UNIDADES']);
          const cTorre = findCol(['TORRE']);
          const cRes = findCol(['RESIDENTE', 'COPROPIETARIO', 'PROPIETARIO', 'NOMBRE']);
          const cCobro = findCol(['TOTAL COBRADO', 'TOTAL A PAGAR', 'COBRO MES', 'COBRO', 'MONTO COBRADO'], ['EXTRA']);
          const cDeudaAnt = findCol(['DEUDA ANTERIOR', 'SALDO ANTERIOR', 'CAPITAL ATRASADO', 'MORA ANTERIOR']);
          const cPagado = findCol(['PAGADO', 'TOTAL PAGADO', 'MONTO PAGADO', 'ABONOS']);
          const cSaldo = findCol(['SALDO PENDIENTE', 'DEUDA ACTUAL', 'DEUDA TOTAL', 'SALDO'], ['ANTERIOR', 'FAVOR', 'INICIAL']);
          const cFechaUlt = findCol(['FECHA ULTIMO PAGO', 'FECHA ULT PAGO', 'FECHA PAGO']);
          const cMontoUlt = findCol(['MONTO ULTIMO PAGO', 'MONTO ULT PAGO', 'MONTO PAGO']);
          const cFolioUlt = findCol(['FOLIO ULTIMO PAGO', 'FOLIO ULT PAGO', 'FOLIO']);
          const cForma = findCol(['FORMA DE PAGO', 'FORMA PAGO', 'MEDIO DE PAGO']);
          const cDeudaVenc = findCol(['DEUDA VENCIDA', 'TOTAL DEUDA', 'DEUDA CAPITAL', 'MOROSIDAD']);
          const cMeses = findCol(['MESES MORA', 'MESES ADEUDADOS', 'CANTIDAD MESES', 'MESES']);
          const cCorte = findCol(['CORTE DE SUMINISTRO', 'CORTE']);
          const cTotalKastor = headers.lastIndexOf('TOTAL');
          const isKastorCobranza = cUnidad >= 0 && headers.indexOf('FACTOR') !== -1 && cDeudaAnt >= 0 && headers.indexOf('GASTO COMUN') !== -1;
          const isKastorPagos = !isKastorCobranza && cUnidad >= 0 && cFechaUlt >= 0 && cForma >= 0 && cSaldo < 0 && cDeudaVenc < 0 && cTotalKastor >= 0;
          const isKastorUsuarios = !isKastorCobranza && !isKastorPagos && cUnidad >= 0 && cRes >= 0 && headers.indexOf('RUT') !== -1 && headers.indexOf('ROL') !== -1;

          const isMorosidad = !isKastorCobranza && !isKastorPagos && !isKastorUsuarios && (cDeudaVenc >= 0 || (cMeses >= 0 && cPagado < 0));
          if (!isKastorCobranza && !isKastorPagos && !isKastorUsuarios && cCobro < 0 && cPagado < 0 && cSaldo < 0 && cDeudaVenc < 0 && cMontoUlt < 0) {
            throw new Error('No se detectaron columnas financieras (Cobro, Pagado, Saldo o Deuda) en "' + file.name + '". Verifica que sea un Excel de Boletas/Recaudación/Morosidad de CF o Cobranza/Pagos/Usuarios de Kastor.');
          }
          const period = detectCfExcelPeriod(file.name, rows);

          const parsedRows = [];
          const kastorByUnit = {};
          for (let r = hdrIdx + 1; r < rows.length; r++) {
            const row = rows[r] || [];
            const rawU = String(row[cUnidad] || '').trim();
            if (!rawU || rawU === '--' || /^total/i.test(rawU) || /^subtotal/i.test(rawU)) continue;
            const rawT = cTorre >= 0 ? String(row[cTorre] || '').trim() : '';
            const unidad = normalizeCfExcelUnitName(g, rawU, rawT);
            if (!unidad) continue;
            const unitNorm = extractUnitFinKey(unidad);

            if (isKastorCobranza) {
              const cSF = headers.findIndex((h) => h.indexOf('SALDO A FAVOR') !== -1);
              const cGC = headers.indexOf('GASTO COMUN');
              const cFR = headers.findIndex((h) => h.indexOf('FONDO DE RESERVA') !== -1);
              const cIng = headers.indexOf('INGRESO');
              const cTotCob = headers.indexOf('TOTAL');
              const cTotEnd = headers.lastIndexOf('TOTAL');
              const sa = Math.round(cfParseClpAmount(row[cDeudaAnt]));
              const sf = cSF >= 0 ? Math.round(cfParseClpAmount(row[cSF])) : 0;
              const gc = cGC >= 0 ? Math.max(0, Math.round(cfParseClpAmount(row[cGC]))) : 0;
              const fr = cFR >= 0 ? Math.max(0, Math.round(cfParseClpAmount(row[cFR]))) : 0;
              let ca = Math.max(0, sa);
              let sp = cTotEnd >= 0 ? Math.max(0, Math.round(cfParseClpAmount(row[cTotEnd]))) : 0;
              if (sf < 0 && Math.abs(sf) >= sa) {
                ca = 0;
                if (norm(unidad) === 'lavanderia') sp = 0;
              }
              const cuotaBase = gc + fr;
              const mm = sp <= 500 ? 0 : (cuotaBase > 0 ? Math.min(24, Math.floor(ca / cuotaBase)) : 0);
              parsedRows.push({
                unidad,
                unitNorm,
                residente: cRes >= 0 ? String(row[cRes] || '').trim() : '',
                cobroMes: cTotCob >= 0 ? Math.max(0, Math.round(cfParseClpAmount(row[cTotCob]))) : (gc + fr),
                deudaAnterior: ca,
                pagadoMes: cIng >= 0 ? Math.max(0, Math.round(cfParseClpAmount(row[cIng]))) : 0,
                saldoPendiente: sp,
                deudaVencida: ca,
                mesesMora: mm,
                corteSuministro: mm >= 3,
                fechaUltimoPago: '',
                montoUltimoPago: 0,
                folioUltimoPago: '',
                formaPago: '',
                payments: [],
              });
              continue;
            }

            if (isKastorPagos) {
              const fe = cfParseBankDate(row[cFechaUlt]);
              const mnt = Math.max(0, cfParseClpAmount(row[cTotalKastor]));
              const fol = cFolioUlt >= 0 ? String(row[cFolioUlt] || '').replace(/\.0$/, '').trim() : '';
              const frm = cForma >= 0 ? String(row[cForma] || '').trim() : '';
              const resName = cRes >= 0 ? String(row[cRes] || '').trim() : '';
              if (!mnt && !fe) continue;
              if (!kastorByUnit[unitNorm]) {
                kastorByUnit[unitNorm] = {
                  unidad: unidad,
                  unitNorm: unitNorm,
                  residente: resName,
                  cobroMes: null,
                  deudaAnterior: null,
                  pagadoMes: null,
                  saldoPendiente: null,
                  deudaVencida: null,
                  mesesMora: null,
                  corteSuministro: null,
                  fechaUltimoPago: '',
                  montoUltimoPago: 0,
                  folioUltimoPago: '',
                  formaPago: '',
                  payments: [],
                };
              }
              const kRec = kastorByUnit[unitNorm];
              if (!kRec.residente && resName) kRec.residente = resName;
              kRec.payments.push({ fecha: fe, monto: mnt, folio: fol, formaPago: frm });
              if (fe >= kRec.fechaUltimoPago) {
                kRec.fechaUltimoPago = fe;
                kRec.montoUltimoPago = mnt;
                kRec.folioUltimoPago = fol;
                kRec.formaPago = frm;
              }
              continue;
            }

            if (isKastorUsuarios) {
              const resNameU = cRes >= 0 ? String(row[cRes] || '').trim() : '';
              if (!resNameU) continue;
              parsedRows.push({
                unidad: unidad,
                unitNorm: unitNorm,
                residente: resNameU,
                cobroMes: null,
                deudaAnterior: null,
                pagadoMes: null,
                saldoPendiente: null,
                deudaVencida: null,
                mesesMora: null,
                corteSuministro: null,
                fechaUltimoPago: '',
                montoUltimoPago: 0,
                folioUltimoPago: '',
                formaPago: '',
                payments: [],
              });
              continue;
            }

            const cobroVal = cCobro >= 0 ? Math.max(0, cfParseClpAmount(row[cCobro])) : null;
            const pagadoVal = cPagado >= 0 ? Math.max(0, cfParseClpAmount(row[cPagado])) : null;
            let saldoVal = cSaldo >= 0 ? Math.max(0, cfParseClpAmount(row[cSaldo])) : null;
            if (saldoVal === null && cobroVal !== null && pagadoVal !== null) {
              saldoVal = Math.max(0, cobroVal - pagadoVal);
            }

            const rec = {
              unidad: unidad,
              unitNorm: unitNorm,
              residente: cRes >= 0 ? String(row[cRes] || '').trim() : '',
              cobroMes: cobroVal,
              deudaAnterior: cDeudaAnt >= 0 ? Math.max(0, cfParseClpAmount(row[cDeudaAnt])) : null,
              pagadoMes: pagadoVal,
              saldoPendiente: saldoVal,
              deudaVencida: cDeudaVenc >= 0 ? Math.max(0, cfParseClpAmount(row[cDeudaVenc])) : null,
              mesesMora: cMeses >= 0 ? Math.max(0, Math.round(Number(row[cMeses] || 0))) : null,
              corteSuministro: cCorte >= 0 ? /si|sí|activo|corte|1/i.test(String(row[cCorte] || '')) : null,
              fechaUltimoPago: cFechaUlt >= 0 ? cfParseBankDate(row[cFechaUlt]) : '',
              montoUltimoPago: cMontoUlt >= 0 ? Math.max(0, cfParseClpAmount(row[cMontoUlt])) : 0,
              folioUltimoPago: cFolioUlt >= 0 ? String(row[cFolioUlt] || '').replace(/\.0$/, '').trim() : '',
              formaPago: cForma >= 0 ? String(row[cForma] || '').trim() : '',
              payments: [],
            };
            parsedRows.push(rec);
          }

          const finalRows = isKastorPagos ? Object.values(kastorByUnit) : parsedRows;
          if (finalRows.length === 0) {
            throw new Error('El archivo "' + file.name + '" no contiene filas de unidades válidas.');
          }
          resolve({
            fileName: file.name,
            fileType: isKastorCobranza ? 'KASTOR_COBRANZA' : (isKastorPagos ? 'KASTOR_PAGOS' : (isKastorUsuarios ? 'KASTOR_USUARIOS' : (isMorosidad ? 'MOROSIDAD' : 'RECAUDACION'))),
            period: period,
            rows: finalRows,
          });
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('Error leyendo archivo "' + file.name + '".'));
      reader.readAsArrayBuffer(file);
    });
  }

  function renderCfExcelStatusBar(g) {
    const badge = $('cf-excel-status-badge');
    const saveBtn = $('btn-cf-excel-save-finanzas');
    const clearBtn = $('btn-cf-excel-clear');
    const batchGmailBtn = $('btn-concil-batch-gmail');
    if (batchGmailBtn) {
      const pendingGmail = (state.concilItems || []).some((it) => it && (it.semaforo === 'REVISAR' || it.semaforo === 'CONFLICTO') && !it.gmailHint);
      batchGmailBtn.disabled = !pendingGmail;
    }
    if (!badge || !g) return;
    const snap = state.cfExcelByEdificio[g.edificioId];
    if (!snap || !snap.units || snap.units.length === 0) {
      badge.textContent = 'Sin Excel CF cargado (usando Finanzas guardadas + Diccionario)';
      badge.className = 'badge-pill badge-muted';
      if (saveBtn) saveBtn.classList.add('hidden');
      if (clearBtn) clearBtn.classList.add('hidden');
      return;
    }
    const paidCnt = snap.units.filter((u) => (u.pagadoMes || 0) > 0 || (u.montoUltimoPago || 0) > 0).length;
    const debtCnt = snap.units.filter((u) => Math.max(Number(u.saldoPendiente || 0), Number(u.deudaVencida || 0)) > 500).length;
    badge.textContent = '✓ ' + (snap.tags || ['Excel CF']).join(' + ') + ' (' + (snap.period || '') + '): ' + snap.units.length + ' u. · ' + paidCnt + ' c/pago · ' + debtCnt + ' c/saldo';
    badge.className = 'badge-pill';
    if (saveBtn) saveBtn.classList.remove('hidden');
    if (clearBtn) clearBtn.classList.remove('hidden');
  }

  async function applyCfExcelToGemeloFinanzas(g, snap) {
    if (!g || !snap || !Array.isArray(snap.units) || snap.units.length === 0) return;
    const prevFin = g.finanzasGC || {};
    const prevUnits = Array.isArray(prevFin.unidades) ? prevFin.unidades : [];
    const prevByKey = {};
    prevUnits.forEach((u) => { prevByKey[extractUnitFinKey(u.unidad)] = u; });

    const period = snap.period || new Date().toISOString().slice(0, 7);
    let totalEm = 0, totalCob = 0, totalPag = 0, totalSaldo = 0;
    let cntAlDia = 0, cntM1 = 0, cntM2 = 0, cntM3 = 0;

    const mergedByKey = {};
    prevUnits.forEach((u) => { mergedByKey[extractUnitFinKey(u.unidad)] = JSON.parse(JSON.stringify(u)); });

    snap.units.forEach((ex) => {
      const k = extractUnitFinKey(ex.unidad);
      const prevU = mergedByKey[k] || prevByKey[k] || {
        unidad: ex.unidad,
        cfPropertyId: null,
        prorrateo: 0,
        prorrateoPct: 0,
        subunidades: [],
        historial: {},
      };
      if (!prevU.historial) prevU.historial = {};
      const prevH = prevU.historial[period] || {};

      const tm = ex.cobroMes !== null ? ex.cobroMes : hVal(prevH, 'totalMes', 'tm');
      const ca = ex.deudaAnterior !== null ? ex.deudaAnterior : hVal(prevH, 'capitalAtrasado', 'ca');
      const tc = tm + ca > 0 ? (tm + ca) : hVal(prevH, 'totalCobrado', 'tc');
      const pg = ex.pagadoMes !== null ? ex.pagadoMes : hVal(prevH, 'pagado', 'pg');
      const spRaw = ex.saldoPendiente !== null ? ex.saldoPendiente : (ex.deudaVencida !== null ? ex.deudaVencida : hVal(prevH, 'saldoPendiente', 'sp'));
      const sp = Math.max(0, Number(spRaw || 0));
      const mm = ex.mesesMora !== null ? ex.mesesMora : (sp <= 500 ? 0 : Math.max(1, hVal(prevH, 'mesesMora', 'mm') || (tm > 0 ? Math.min(12, Math.floor(sp / Math.max(1000, tm))) : 1)));
      const fm = ex.formaPago || hStr(prevH, 'formaPago', 'fm') || '';

      prevU.historial[period] = Object.assign({}, prevH, {
        tm: Math.round(tm),
        ca: Math.round(ca),
        tc: Math.round(tc),
        pg: Math.round(pg),
        sp: Math.round(sp),
        mm: mm,
        fm: fm,
        es: sp > 500 ? 'Pendiente' : 'Pagado',
      });
      prevU.balanceActual = -Math.round(sp);
      mergedByKey[k] = prevU;
    });

    const nextUnits = Object.values(mergedByKey).sort((a, b) => String(a.unidad || '').localeCompare(String(b.unidad || ''), 'es', { numeric: true }));
    nextUnits.forEach((u) => {
      const h = (u.historial && u.historial[period]) || {};
      const sp = Math.max(0, Number(hVal(h, 'saldoPendiente', 'sp') || 0));
      const mm = Number(hVal(h, 'mesesMora', 'mm') || 0);
      totalEm += Number(hVal(h, 'totalMes', 'tm') || 0);
      totalCob += Number(hVal(h, 'totalCobrado', 'tc') || 0);
      totalPag += Number(hVal(h, 'pagado', 'pg') || 0);
      totalSaldo += sp;
      if (mm <= 0 && sp <= 500) cntAlDia++;
      else if (mm <= 1) cntM1++;
      else if (mm === 2) cntM2++;
      else cntM3++;
    });

    const mesesMap = {};
    (prevFin.meses || []).forEach((m) => { if (m && m.periodo) mesesMap[m.periodo] = m; });
    const prevM = mesesMap[period] || {};
    const pctRec = totalCob > 0 ? Math.round((totalPag / totalCob) * 1000) / 10 : (totalEm > 0 ? Math.round((totalPag / totalEm) * 1000) / 10 : (prevM.tasaRecaudacionPct || 0));
    mesesMap[period] = Object.assign({}, prevM, {
      periodo: period,
      etiqueta: prevM.etiqueta || period,
      totalEmitidoMes: totalEm > 0 ? totalEm : (prevM.totalEmitidoMes || 0),
      totalCobrado: totalCob > 0 ? totalCob : (prevM.totalCobrado || 0),
      totalPagado: totalPag > 0 ? totalPag : (prevM.totalPagado || 0),
      totalSaldoPendiente: totalSaldo,
      totalEgresos: prevM.totalEgresos || 0,
      tasaRecaudacionPct: pctRec,
      unidadesAlDia: cntAlDia,
      unidadesMora1: cntM1,
      unidadesMora2: cntM2,
      unidadesMora3Plus: cntM3,
    });

    g.finanzasGC = Object.assign({}, prevFin, {
      fuente: 'Excel Recaudación/Morosidad CF (anonimizado · 0 API)',
      actualizadoEn: new Date().toISOString().slice(0, 16).replace('T', ' '),
      totalUnidadesFinancieras: nextUnits.length,
      meses: Object.keys(mesesMap).sort().map((k) => mesesMap[k]),
      unidades: nextUnits,
    });

    persistLocalGemelo(g);
    renderTabFinanzas();
    renderTabEdificio();
    renderTabAsamblea();
    await syncCurrentToCloud();
  }

  function reconcileStatementLocal(g, movimientos) {
    if (!g) throw new Error('Selecciona una comunidad primero.');
    const edId = g.edificioId;
    const excelSnap = state.cfExcelByEdificio[edId] || null;
    const finUnits = (g.finanzasGC && Array.isArray(g.finanzasGC.unidades)) ? g.finanzasGC.unidades : [];
    const finMeses = (g.finanzasGC && Array.isArray(g.finanzasGC.meses)) ? g.finanzasGC.meses : [];
    const lastPer = (excelSnap && excelSnap.period) || (finMeses.length ? finMeses[finMeses.length - 1].periodo : '');

    // Blacklist de RUTs propios de comunidades
    const ownRutsBlacklist = {};
    Object.values(state.gemelosById || {}).forEach((gr) => {
      const rt = cfCleanRutLocal((gr && gr.fichaLegal && gr.fichaLegal.rutComunidad) || '');
      if (rt) ownRutsBlacklist[rt] = true;
    });

    // Construir catálogo unificado de unidades desde: Excel CF > finanzasGC > CF_Diccionario > GCO Control
    const unitByKey = {};
    const unitByNorm = {};

    const ensureUnit = (rawUnidad, optPropId) => {
      const uName = String(rawUnidad || '').trim();
      if (!uName) return null;
      const uk = extractUnitFinKey(uName);
      if (!uk) return null;
      const existing = unitByKey[uk];
      if (existing) {
        if (!existing.propertyId && Number(optPropId) > 0) existing.propertyId = Number(optPropId);
        return existing;
      }
      const pidNum = Number(optPropId || 0) || null;
      const rec = {
        unitKey: pidNum ? String(pidNum) : ('UNIT:' + uName),
        finKey: uk,
        propertyId: pidNum,
        unidad: uName,
        unorm: cfNormStrict(uName),
        residentePrincipal: '',
        names: [],
        ruts: [],
        overdue: 0,
        cobroMes: 0,
        totalCobrado: 0,
        pagadoMes: 0,
        fechaUltimoPago: '',
        montoUltimoPago: 0,
        folioUltimoPago: '',
        payments: [],
        exactDebtAmounts: [],
      };
      unitByKey[uk] = rec;
      unitByNorm[rec.unorm] = rec;
      unitByNorm[rec.unorm.replace(/\s+/g, '')] = rec;
      return rec;
    };

    finUnits.forEach((u) => {
      const rec = ensureUnit(u.unidad, u.cfPropertyId);
      if (!rec) return;
      const h = (u.historial && lastPer && u.historial[lastPer])
        || (u.historial && Object.values(u.historial).slice(-1)[0])
        || {};
      const sp = Math.max(0, Number(hVal(h, 'saldoPendiente', 'sp') || 0));
      const tm = Math.max(0, Number(hVal(h, 'totalMes', 'tm') || 0));
      const tc = Math.max(0, Number(hVal(h, 'totalCobrado', 'tc') || 0));
      const pg = Math.max(0, Number(hVal(h, 'pagado', 'pg') || 0));
      const bal = Number(u.balanceActual || 0) < 0 ? Math.abs(Math.round(Number(u.balanceActual))) : 0;
      rec.overdue = sp || bal;
      rec.cobroMes = tm;
      rec.totalCobrado = tc;
      rec.pagadoMes = pg;
      [rec.overdue, tm, tc].forEach((amt) => {
        const a = Math.round(amt);
        if (a > 0 && rec.exactDebtAmounts.indexOf(a) === -1) rec.exactDebtAmounts.push(a);
      });
    });

    if (excelSnap && Array.isArray(excelSnap.units)) {
      excelSnap.units.forEach((ex) => {
        const rec = ensureUnit(ex.unidad, null);
        if (!rec) return;
        if (ex.residente && !/inmobiliaria/i.test(ex.residente)) {
          rec.residentePrincipal = ex.residente;
          const rNorm = cfNormStrict(ex.residente);
          if (rNorm && rec.names.indexOf(rNorm) === -1) rec.names.push(rNorm);
        }
        if (ex.saldoPendiente !== null || ex.deudaVencida !== null) {
          rec.overdue = Math.max(Number(ex.saldoPendiente || 0), Number(ex.deudaVencida || 0));
        }
        if (ex.cobroMes !== null) rec.cobroMes = ex.cobroMes;
        if (ex.totalCobrado !== null) rec.totalCobrado = ex.totalCobrado;
        if (ex.pagadoMes !== null) rec.pagadoMes = ex.pagadoMes;
        if (ex.fechaUltimoPago) rec.fechaUltimoPago = ex.fechaUltimoPago;
        if (ex.montoUltimoPago) rec.montoUltimoPago = ex.montoUltimoPago;
        if (ex.folioUltimoPago) rec.folioUltimoPago = ex.folioUltimoPago;
        if (Array.isArray(ex.payments) && ex.payments.length > 0) {
          rec.payments = ex.payments.slice();
        }

        rec.exactDebtAmounts = [];
        [rec.overdue, rec.cobroMes, rec.totalCobrado, ex.deudaVencida, (ex.cobroMes || 0) + (ex.deudaAnterior || 0)].forEach((amt) => {
          const a = Math.round(Number(amt || 0));
          if (a > 0 && rec.exactDebtAmounts.indexOf(a) === -1) rec.exactDebtAmounts.push(a);
        });
      });
    }

    // Completar unidades faltantes desde CF_Diccionario y GCO Control
    const comDict = (state.cfDiccionario || []).filter((d) => norm(d.edificioId) === norm(edId));
    comDict.forEach((d) => {
      const parts = String(d.unidad || '').split('|').map((s) => s.trim()).filter(Boolean);
      parts.forEach((up, pIdx) => {
        const found = cfResolveUnitLocal(up, unitByNorm);
        if (!found) {
          ensureUnit(up, parts.length === 1 && pIdx === 0 ? d.propertyId : null);
        } else if (!found.propertyId && parts.length === 1 && Number(d.propertyId) > 0) {
          found.propertyId = Number(d.propertyId);
          found.unitKey = String(Number(d.propertyId));
        }
      });
    });

    const unitList = Object.values(unitByKey);
    const unitByUnitKey = {};
    const debtAmountToUnitKeys = {};
    unitList.forEach((rec) => {
      rec.unitKey = rec.propertyId ? String(rec.propertyId) : ('UNIT:' + rec.unidad);
      unitByUnitKey[rec.unitKey] = rec;
      rec.exactDebtAmounts.forEach((amt) => {
        if (!debtAmountToUnitKeys[amt]) debtAmountToUnitKeys[amt] = [];
        if (debtAmountToUnitKeys[amt].indexOf(rec.unitKey) === -1) debtAmountToUnitKeys[amt].push(rec.unitKey);
      });
    });

    // Índices del Diccionario Maestro (RUT + Titulares) y GCO Control
    const rutDict = {};
    const nameDictByKey = {};
    const registerDictKey = (claveRaw, tipo, rawUnitsList, optPid, sourceLabel) => {
      const parts = String(rawUnitsList || '').split('|').map((s) => s.trim()).filter(Boolean);
      const resolved = [];
      if (parts.length <= 1 && optPid) {
        const byP = unitList.find((u) => Number(u.propertyId) === Number(optPid));
        if (byP) resolved.push(byP);
      }
      if (resolved.length === 0) {
        parts.forEach((uPart) => {
          const found = cfResolveUnitLocal(uPart, unitByNorm);
          if (found && !resolved.some((x) => x.unitKey === found.unitKey)) resolved.push(found);
        });
      }
      if (resolved.length === 0) return;

      if (tipo === 'RUT') {
        const rt = cfCleanRutLocal(claveRaw);
        if (!rt || !cfIsValidRutLocal(rt, ownRutsBlacklist)) return;
        if (!rutDict[rt]) rutDict[rt] = { unitKeys: [], source: sourceLabel };
        resolved.forEach((rec) => {
          if (rutDict[rt].unitKeys.indexOf(rec.unitKey) === -1) rutDict[rt].unitKeys.push(rec.unitKey);
        });
        return;
      }

      const toks = cfTokenizeNameLocal(claveRaw);
      if (toks.length < 2) return;
      const normClave = toks.join(' ');
      if (/^(NO REGISTRADO|INMOBILIARIA|ARRENDATARIO|PROPIETARIO|COMUNIDAD FELIZ|OTROSPAGOS|SIN NOMBRE)$/.test(normClave)) return;
      if (!nameDictByKey[normClave]) {
        nameDictByKey[normClave] = { clave: normClave, tokens: toks, unitKeys: [], source: sourceLabel };
      }
      resolved.forEach((rec) => {
        if (nameDictByKey[normClave].unitKeys.indexOf(rec.unitKey) === -1) nameDictByKey[normClave].unitKeys.push(rec.unitKey);
      });
    };

    comDict.forEach((r) => {
      const tipo = String(r.tipoClave || '').toUpperCase() === 'RUT' ? 'RUT' : 'NAME';
      registerDictKey(r.clave, tipo, r.unidad, r.propertyId, 'Diccionario GCO');
    });

    const ctrlMatch = findControlDataForGemelo(g);
    const ctrlUnits = (ctrlMatch && Array.isArray(ctrlMatch.units)) ? ctrlMatch.units : [];
    ctrlUnits.forEach((cu) => {
      const rec = cfResolveUnitLocal(cu.unidad, unitByNorm);
      if (!rec) return;
      if (cu.residente && !/inmobiliaria/i.test(cu.residente) && !rec.residentePrincipal) {
        rec.residentePrincipal = cu.residente;
        const rn = cfNormStrict(cu.residente);
        if (rn && rec.names.indexOf(rn) === -1) rec.names.push(rn);
      }
      if (cu.rut) registerDictKey(cu.rut, 'RUT', cu.unidad, rec.propertyId, 'GCO Control');
    });
    if (ctrlMatch && Array.isArray(ctrlMatch.diccionario)) {
      ctrlMatch.diccionario.forEach((entry) => {
        if (!entry || !entry.unidad) return;
        if (entry.rut) registerDictKey(entry.rut, 'RUT', entry.unidad, null, 'Diccionario GCO Control');
        if (entry.cuentaRut) registerDictKey(entry.cuentaRut, 'RUT', entry.unidad, null, 'Diccionario GCO Control');
        if (entry.pagadorCartola) {
          String(entry.pagadorCartola).split('/').forEach((p) => registerDictKey(p, 'NAME', entry.unidad, null, 'Diccionario GCO Control'));
        }
        if (entry.residenteCF) registerDictKey(entry.residenteCF, 'NAME', entry.unidad, null, 'Diccionario GCO Control');
      });
    }
    const nameDictList = Object.values(nameDictByKey);

    // Log de pagos ya cargados (CF_Log_Pagos)
    const loadedHashes = {};
    const loadedByOp = {};
    let lastLoadedDate = '';
    (state.cfLogPagos || []).forEach((lg) => {
      if (norm(lg.edificioId) !== norm(edId)) return;
      const rawHash = String(lg.hash || '').trim();
      if (rawHash) {
        loadedHashes[rawHash] = true;
        const spIdx = rawHash.indexOf('|SPLIT|');
        if (spIdx !== -1) loadedHashes[rawHash.slice(0, spIdx)] = true;
      }
      const opKey = cfNormStrict(lg.operacion || '');
      if (opKey) loadedByOp[opKey + '|' + Math.round(Number(lg.monto || 0))] = lg;
      const fp = String(lg.fecha || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(fp) && fp > lastLoadedDate) lastLoadedDate = fp;
    });

    const rules = (g.fichaLegal && g.fichaLegal.reglasConciliacion) || {};
    const isAp = norm(edId) === 'ap-8492k' || cfNormStrict(g.nombre).indexOf('ANIBAL PINTO') !== -1;
    const isMm = norm(edId) === 'sc-3910m' || cfNormStrict(g.nombre).indexOf('MONTEMARE') !== -1;
    const qTarifa = Number(rules.quinchoTarifaHora !== undefined ? rules.quinchoTarifaHora : (isAp ? 5000 : (isMm ? 7000 : 0)));
    const qMaxHrs = Math.max(1, Math.min(24, Number(rules.quinchoMaxHoras || (isMm ? 1 : 6))));
    const mudMonto = Number(rules.mudanzaMonto || 0);

    const evaluated = (movimientos || []).map((mov) => {
      const hash = String(mov.hash || '');
      const fecha = String(mov.fecha || '').slice(0, 10);
      const monto = Math.round(Number(mov.monto || 0));
      const glosa = String(mov.glosa || '').trim();
      const glosaNorm = cfNormStrict(glosa);
      const operacion = String(mov.operacion || '').trim();
      const glosaTokens = cfTokenizeNameLocal(glosa);
      const rutsCombined = cfExtractValidRutsLocal(glosa + ' ' + (Array.isArray(mov.ruts) ? mov.ruts.join(' ') : ''), ownRutsBlacklist);

      let titularClave = '';
      const mTit = glosaNorm.match(/(?:TRASPASO DE:|APP[-\s]*TRASPASO DE:|TEF DE|TRANSFERENCIA DE|TRANSF\.? DE|ABONO DE)\s*([A-Z0-9\s.-]{5,45})/);
      if (mTit && mTit[1]) {
        const tksTit = cfTokenizeNameLocal(mTit[1]);
        if (tksTit.length >= 2) titularClave = tksTit.join(' ');
      }
      if (!titularClave && glosaTokens.length >= 2 && glosaTokens.length <= 6) {
        titularClave = glosaTokens.join(' ');
      }
      const clavePrincipal = rutsCombined.length ? rutsCombined[0] : titularClave;
      const tipoClave = rutsCombined.length ? 'RUT' : (titularClave ? 'TITULAR' : '');
      const payType = (glosaNorm.indexOf('DEPOSITO') !== -1 || glosaNorm.indexOf('CAJA') !== -1) ? 'deposit' : 'transference';

      const baseItem = {
        hash, fecha, monto, glosa, operacion,
        rutDetectado: rutsCombined[0] || '',
        titularBanco: titularClave,
        paymentType: payType,
        clavePagador: clavePrincipal,
        tipoClave: tipoClave,
      };

      if (loadedHashes[hash]) {
        return Object.assign({}, baseItem, {
          semaforo: 'DUPLICADO', reglaAplicada: 'LOG_GCO',
          motivo: 'Ya cargado anteriormente en CF_Log_Pagos',
          propertyId: null, unitKey: '', unidad: '', residenteCF: '', deudaUnidad: 0, diferenciaDeuda: null,
          candidatasMultiUnidad: [], checked: false,
        });
      }
      if (operacion && loadedByOp[cfNormStrict(operacion) + '|' + monto]) {
        const dupLog = loadedByOp[cfNormStrict(operacion) + '|' + monto];
        return Object.assign({}, baseItem, {
          semaforo: 'DUPLICADO', reglaAplicada: 'LOG_GCO_OP',
          motivo: 'N° operación ya registrado en CF_Log_Pagos (' + (dupLog.unidad || 'Unidad') + ')',
          propertyId: null, unitKey: '', unidad: dupLog.unidad || '', residenteCF: '', deudaUnidad: 0, diferenciaDeuda: null,
          candidatasMultiUnidad: [], checked: false,
        });
      }
      if (
        glosaNorm.indexOf('76474965') !== -1 || glosaNorm.indexOf('76693218') !== -1 ||
        glosaNorm.indexOf('COMUNIDAD FELIZ') !== -1 || glosaNorm.indexOf('COMUNIDADFELIZ') !== -1 ||
        glosaNorm.indexOf('OTROSPAGOS') !== -1 || glosaNorm.indexOf('KUSHKI') !== -1 ||
        glosaNorm.indexOf('WEBPAY') !== -1 || glosaNorm.indexOf('TRANSBANK') !== -1
      ) {
        const isOtrosPagos = glosaNorm.indexOf('OTROSPAGOS') !== -1 || glosaNorm.indexOf('76693218') !== -1;
        return Object.assign({}, baseItem, {
          semaforo: 'IGNORAR', reglaAplicada: isOtrosPagos ? 'PASARELA_OTROSPAGOS' : 'PASARELA_CF',
          motivo: isOtrosPagos
            ? 'Recaudación en línea OtrosPagos.com (entra automática en Kastor)'
            : 'Recaudación en línea ComunidadFeliz (entra automática en CF)',
          propertyId: null, unitKey: '', unidad: '', residenteCF: '', deudaUnidad: 0, diferenciaDeuda: null,
          candidatasMultiUnidad: [], checked: false,
        });
      }

      let categoriaEspecial = '';
      let etiquetaEspecial = '';
      const isQuinchoAmount = qTarifa > 0 && monto >= qTarifa && monto <= qTarifa * qMaxHrs && monto % qTarifa === 0;
      if (/\b(QUINCHO|SALA MULTIUSO|ESPACIO COMUN|RESERVA QUINCHO)\b/.test(glosaNorm) || isQuinchoAmount) {
        categoriaEspecial = 'QUINCHO';
        const hrs = isQuinchoAmount ? (monto / qTarifa) : 0;
        if (isQuinchoAmount && qMaxHrs === 1) {
          etiquetaEspecial = '🍖 Quincho (' + fmtClp(qTarifa) + ')';
        } else {
          etiquetaEspecial = hrs ? ('🍖 Quincho (' + hrs + (hrs === 1 ? ' hr)' : ' hrs)')) : '🍖 Quincho / Espacio Común';
        }
      } else if (/\bMUDANZA\b/.test(glosaNorm) || (mudMonto > 0 && monto === mudMonto)) {
        categoriaEspecial = 'MUDANZA';
        etiquetaEspecial = '🚚 Mudanza / Garantía';
      }
      const isSpecialNonGgcc = /\b(QUINCHO|MUDANZA|GARANTIA|MULTA|LLAVE|TAG|CONTROL REMOTO|DEVOLUCION)\b/.test(glosaNorm);

      // 5 señales independientes
      const rutUnitKeys = [];
      let rutSource = '';
      rutsCombined.forEach((rt) => {
        if (rutDict[rt]) {
          rutSource = rutDict[rt].source;
          rutDict[rt].unitKeys.forEach((uk) => { if (rutUnitKeys.indexOf(uk) === -1) rutUnitKeys.push(uk); });
        }
      });

      const dictUnitKeys = [];
      if (glosaTokens.length >= 2) {
        const glosaCleanStr = glosaTokens.join(' ');
        nameDictList.forEach((ent) => {
          if (glosaCleanStr === ent.clave || cfMatchNameTokensLocal(glosaTokens, ent.tokens)) {
            ent.unitKeys.forEach((uk) => { if (dictUnitKeys.indexOf(uk) === -1) dictUnitKeys.push(uk); });
          }
        });
      }

      const cfResUnitKeys = [];
      if (glosaTokens.length >= 2) {
        unitList.forEach((uRec) => {
          for (let nIdx = 0; nIdx < uRec.names.length; nIdx++) {
            const tks = cfTokenizeNameLocal(uRec.names[nIdx]);
            if (tks.length >= 2 && cfMatchNameTokensLocal(glosaTokens, tks)) {
              if (cfResUnitKeys.indexOf(uRec.unitKey) === -1) cfResUnitKeys.push(uRec.unitKey);
              break;
            }
          }
        });
      }

      const expUnitKeys = [];
      const addExpCand = (rawCand) => {
        const pr = cfResolveUnitLocal(rawCand, unitByNorm);
        if (pr && expUnitKeys.indexOf(pr.unitKey) === -1) expUnitKeys.push(pr.unitKey);
      };
      const mExplicit = glosaNorm.match(/(?:DEPTO|DPTO|DEPARTAMENTO|OFICINA|OF|UNIDAD)\s*[:.#-]?\s*([A-Z]?\s*[-.]?\s*\d{2,4}(?:\s*[-.]?\s*[AB])?)/);
      if (mExplicit && mExplicit[1]) addExpCand(mExplicit[1]);
      if (expUnitKeys.length === 0) {
        const mTorre = glosaNorm.match(/(?:^|\s)([AB])\s*[-.]?\s*(\d{3,4})(?:\s|$)/);
        if (mTorre) addExpCand(mTorre[1] + ' ' + mTorre[2]);
      }

      const exactDebtUnitKeys = debtAmountToUnitKeys[monto] ? debtAmountToUnitKeys[monto].slice() : [];
      const unitNamesFromKeys = (keys) => keys.map((uk) => (unitByUnitKey[uk] ? unitByUnitKey[uk].unidad : uk));

      let matchedRec = null;
      let semaforo = 'REVISAR';
      let regla = 'SIN_MATCH';
      let motivo = 'Sin coincidencia automática — selecciona unidad';
      let candidatasMulti = [];

      if (rutUnitKeys.length === 1 && expUnitKeys.length === 1 && rutUnitKeys[0] !== expUnitKeys[0]) {
        semaforo = 'CONFLICTO'; regla = 'CONFLICTO_RUT_GLOSA';
        candidatasMulti = unitNamesFromKeys([rutUnitKeys[0], expUnitKeys[0]]);
        motivo = 'Contradicción: RUT apunta a ' + candidatasMulti[0] + ' pero glosa dice ' + candidatasMulti[1];
      } else if (dictUnitKeys.length === 1 && expUnitKeys.length === 1 && dictUnitKeys[0] !== expUnitKeys[0]) {
        semaforo = 'CONFLICTO'; regla = 'CONFLICTO_TITULAR_GLOSA';
        candidatasMulti = unitNamesFromKeys([dictUnitKeys[0], expUnitKeys[0]]);
        motivo = 'Contradicción: pagador histórico es ' + candidatasMulti[0] + ' pero glosa dice ' + candidatasMulti[1];
      } else if (rutUnitKeys.length === 1 && dictUnitKeys.length === 1 && rutUnitKeys[0] !== dictUnitKeys[0]) {
        semaforo = 'CONFLICTO'; regla = 'CONFLICTO_RUT_TITULAR';
        candidatasMulti = unitNamesFromKeys([rutUnitKeys[0], dictUnitKeys[0]]);
        motivo = 'Contradicción: RUT (' + candidatasMulti[0] + ') vs Titular (' + candidatasMulti[1] + ')';
      } else if (rutUnitKeys.length > 1 || dictUnitKeys.length > 1) {
        const pool = rutUnitKeys.length > 1 ? rutUnitKeys : dictUnitKeys;
        candidatasMulti = unitNamesFromKeys(pool);
        if (expUnitKeys.length === 1 && pool.indexOf(expUnitKeys[0]) !== -1 && !isSpecialNonGgcc) {
          matchedRec = unitByUnitKey[expUnitKeys[0]];
          semaforo = 'SEGURO'; regla = 'MULTI_DESAMBIGUADO_GLOSA';
          motivo = 'Pagador Multi-Unidad desambiguado por glosa explícita (' + matchedRec.unidad + ')';
        } else {
          const debtInter = pool.filter((uk) => exactDebtUnitKeys.indexOf(uk) !== -1);
          if (debtInter.length === 1) {
            matchedRec = unitByUnitKey[debtInter[0]];
            semaforo = 'REVISAR'; regla = 'MULTI_SUGERIDO_MONTO';
            motivo = 'Multi-Unidad (' + candidatasMulti.join(', ') + '): deuda exacta calza con ' + matchedRec.unidad + ' (confirmar)';
          } else {
            semaforo = 'CONFLICTO'; regla = 'MULTI_UNIDAD';
            motivo = 'Pagador Multi-Unidad (' + candidatasMulti.join(', ') + ') — elige unidad o usa ✂️ Dividir';
          }
        }
      } else if (isSpecialNonGgcc) {
        const sugUk = rutUnitKeys[0] || dictUnitKeys[0] || expUnitKeys[0] || '';
        matchedRec = sugUk ? unitByUnitKey[sugUk] : null;
        semaforo = 'REVISAR'; regla = 'COBRO_ESPECIAL';
        motivo = 'Posible pago especial (mudanza/quincho/garantía) — validar antes de cargar como GGCC';
      } else if (rutUnitKeys.length === 1) {
        matchedRec = unitByUnitKey[rutUnitKeys[0]];
        semaforo = 'SEGURO'; regla = 'S1_RUT_MOD11';
        motivo = 'RUT Mod-11 único (' + (rutSource || 'Diccionario GCO') + ') sin contradicciones';
      } else if (dictUnitKeys.length === 1) {
        const uk = dictUnitKeys[0];
        matchedRec = unitByUnitKey[uk];
        const exactMatch = exactDebtUnitKeys.indexOf(uk) !== -1;
        const expMatch = expUnitKeys.length === 1 && expUnitKeys[0] === uk;
        const otherDebts = exactDebtUnitKeys.filter((d) => d !== uk);
        if (!exactMatch && otherDebts.length === 1 && !expMatch) {
          semaforo = 'REVISAR'; regla = 'CRUCE_MONTO_OTRA_UNIDAD';
          candidatasMulti = unitNamesFromKeys([uk, otherDebts[0]]);
          motivo = 'Titular sugiere ' + matchedRec.unidad + ', pero monto calza con deuda de ' + candidatasMulti[1] + ' (revisar)';
        } else if (exactMatch || expMatch) {
          semaforo = 'SEGURO'; regla = 'S2_DOBLE_CANDADO_TITULAR';
          motivo = 'Doble Candado: Titular ' + matchedRec.unidad + ' + ' + (expMatch ? 'unidad en glosa' : 'monto exacto de deuda');
        } else {
          semaforo = 'REVISAR'; regla = 'S2_TITULAR_EXCEL';
          motivo = 'Titular histórico ' + matchedRec.unidad + (matchedRec.overdue === 0 ? ' (sin deuda pendiente actual — verifica si ya está pagado)' : ' (monto distinto a deuda — confirmar)');
        }
      } else if (expUnitKeys.length === 1) {
        const uk = expUnitKeys[0];
        matchedRec = unitByUnitKey[uk];
        const hasDebt = exactDebtUnitKeys.indexOf(uk) !== -1;
        const hasRes = cfResUnitKeys.indexOf(uk) !== -1;
        if (hasDebt || hasRes) {
          semaforo = 'SEGURO'; regla = 'S3_GLOSA_REFUERZO';
          motivo = 'Unidad explícita (' + matchedRec.unidad + ') + ' + (hasRes ? 'residente Excel CF' : 'monto exacto');
        } else {
          semaforo = 'REVISAR'; regla = 'S3_SOLO_GLOSA';
          motivo = 'Unidad explícita (' + matchedRec.unidad + ') sin confirmación de titular ni deuda exacta';
        }
      } else if (cfResUnitKeys.length === 1) {
        const uk = cfResUnitKeys[0];
        matchedRec = unitByUnitKey[uk];
        if (exactDebtUnitKeys.indexOf(uk) !== -1) {
          semaforo = 'SEGURO'; regla = 'S4_RESIDENTE_MONTO';
          motivo = 'Residente Excel CF (' + matchedRec.unidad + ') + monto exacto';
        } else {
          semaforo = 'REVISAR'; regla = 'S4_SOLO_RESIDENTE';
          motivo = 'Nombre coincide con residente de ' + matchedRec.unidad + ' (confirmar monto)';
        }
      } else if (cfResUnitKeys.length > 1) {
        semaforo = 'CONFLICTO'; regla = 'HOMONIMO_CF';
        candidatasMulti = unitNamesFromKeys(cfResUnitKeys);
        motivo = 'Nombre coincide con varias unidades (' + candidatasMulti.join(', ') + ')';
      } else if (exactDebtUnitKeys.length === 1) {
        matchedRec = unitByUnitKey[exactDebtUnitKeys[0]];
        semaforo = 'REVISAR'; regla = 'SOLO_MONTO';
        motivo = 'Solo coincide monto exacto con ' + matchedRec.unidad + ' (confirmar titular)';
      }

      // Cruce contra pagos ya registrados en Excel de Recaudación CF o Pagos Kastor (para detectar qué YA está cargado vs qué FALTA)
      let matchedExcelPay = null;
      const isPaidInCfExcel = (rec) => {
        if (!rec) return false;
        const fMs = fecha ? Date.parse(fecha + 'T00:00:00') : NaN;
        if (Array.isArray(rec.payments) && rec.payments.length > 0) {
          for (let pi = 0; pi < rec.payments.length; pi++) {
            const p = rec.payments[pi];
            if (!p || Math.abs(Number(p.monto || 0) - monto) > 50) continue;
            const pMs = p.fecha ? Date.parse(p.fecha + 'T00:00:00') : NaN;
            const pDateOk = !isNaN(fMs) && !isNaN(pMs) && Math.abs(fMs - pMs) <= 4 * 86400000;
            const pFolioOk = Boolean(operacion && p.folio && cfNormStrict(operacion) === cfNormStrict(p.folio));
            if (pDateOk || pFolioOk) {
              matchedExcelPay = p;
              return true;
            }
          }
        }
        const folioMatch = Boolean(
          operacion && rec.folioUltimoPago &&
          cfNormStrict(operacion) === cfNormStrict(rec.folioUltimoPago) &&
          Math.abs(Number(rec.montoUltimoPago || 0) - monto) <= 50
        );
        const uMs = rec.fechaUltimoPago ? Date.parse(rec.fechaUltimoPago + 'T00:00:00') : NaN;
        const dateClose = !isNaN(fMs) && !isNaN(uMs) && Math.abs(fMs - uMs) <= 4 * 86400000;
        const lastPaySameAmt = rec.montoUltimoPago > 0 && Math.abs(rec.montoUltimoPago - monto) <= 50;
        const alreadySettledSameAmt = rec.overdue <= 50 && rec.pagadoMes > 0 && Math.abs(rec.pagadoMes - monto) <= 50;
        return folioMatch || (lastPaySameAmt && (dateClose || (rec.overdue <= 50 && rec.pagadoMes >= monto))) || alreadySettledSameAmt;
      };
      const markDuplicateFromExcel = (rec) => {
        semaforo = 'DUPLICADO';
        regla = matchedExcelPay ? 'YA_EN_PAGOS_KASTOR' : 'YA_EN_EXCEL_CF';
        const infoParts = [];
        const feShow = (matchedExcelPay && matchedExcelPay.fecha) || rec.fechaUltimoPago;
        const folShow = (matchedExcelPay && matchedExcelPay.folio) || rec.folioUltimoPago;
        if (feShow) infoParts.push(feShow);
        if (folShow) infoParts.push('Folio ' + folShow);
        motivo = '✓ Ya registrado en ' + (matchedExcelPay ? 'Pagos Kastor/CF' : 'Recaudación CF') + ' (' + rec.unidad + (infoParts.length ? ' · ' + infoParts.join(' · ') : ' · Saldo $0') + ')';
      };

      if (matchedRec && semaforo !== 'CONFLICTO') {
        if (isPaidInCfExcel(matchedRec)) {
          markDuplicateFromExcel(matchedRec);
        }
      } else if (semaforo === 'CONFLICTO' && candidatasMulti.length > 0) {
        for (let ci = 0; ci < candidatasMulti.length; ci++) {
          const candRec = cfResolveUnitLocal(candidatasMulti[ci], unitByNorm);
          if (isPaidInCfExcel(candRec)) {
            matchedRec = candRec;
            markDuplicateFromExcel(candRec);
            break;
          }
        }
      }

      if (categoriaEspecial && semaforo === 'SEGURO') {
        const exactMatchesDebt = matchedRec && Math.abs(monto - Number(matchedRec.overdue || 0)) <= 50;
        if (!exactMatchesDebt) {
          semaforo = 'REVISAR'; regla = 'ESPECIAL_' + categoriaEspecial;
          motivo = 'Posible ' + etiquetaEspecial + ' (no imputar como GC sin confirmar) · ' + motivo;
        }
      }

      const deudaVal = matchedRec ? Number(matchedRec.overdue || 0) : 0;
      const showMatch = matchedRec && semaforo !== 'CONFLICTO';

      return Object.assign({}, baseItem, {
        semaforo: semaforo,
        reglaAplicada: regla,
        motivo: motivo,
        categoriaEspecial: categoriaEspecial,
        etiquetaEspecial: etiquetaEspecial,
        propertyId: (showMatch && semaforo !== 'DUPLICADO' && matchedRec.propertyId) ? matchedRec.propertyId : null,
        unitKey: (showMatch && semaforo !== 'DUPLICADO') ? matchedRec.unitKey : '',
        unidad: matchedRec ? matchedRec.unidad : '',
        residenteCF: matchedRec ? matchedRec.residentePrincipal : '',
        deudaUnidad: deudaVal,
        diferenciaDeuda: matchedRec ? (monto - deudaVal) : null,
        candidatasMultiUnidad: candidatasMulti,
        checked: semaforo === 'SEGURO' && Boolean(matchedRec && matchedRec.unidad),
      });
    });

    const unitOptions = unitList
      .slice()
      .sort((a, b) => a.unidad.localeCompare(b.unidad, 'es', { numeric: true }))
      .map((u) => ({
        unitKey: u.unitKey,
        propertyId: u.propertyId,
        unidad: u.unidad,
        deuda: u.overdue,
      }));

    return {
      items: evaluated,
      unitOptions: unitOptions,
      lastLoadedPaymentDate: lastLoadedDate,
      hasExcel: Boolean(excelSnap && excelSnap.units && excelSnap.units.length),
    };
  }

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
        const hasQuota = !(state.cfStatus.quota && state.cfStatus.quota.limit !== null && Number(state.cfStatus.quota.remaining) <= 0);
        if (state.cfStatus.connected && state.cfCommunities.length === 0 && hasQuota) {
          const comRes = await apiPost({ action: 'cfListCommunities', token: state.token });
          if (comRes && comRes.ok && Array.isArray(comRes.communities)) {
            state.cfCommunities = comRes.communities;
            saveLocalMap(CF_COMMUNITIES_CACHE_KEY, state.cfCommunities);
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
      let resetTxt = '';
      if (st.quota.resetUnix) {
        const dtR = new Date(Number(st.quota.resetUnix) * 1000);
        if (!isNaN(dtR.getTime())) resetTxt = ' · renueva ' + dtR.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' });
      }
      quotaBadge.textContent = 'Cuota mes: ' + st.quota.remaining + ' / ' + st.quota.limit + resetTxt;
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
    const nonCf = isNonCfPlatform(g);
    const platName = getBuildingPlatform(g);
    const concilTitle = $('concil-main-title');
    const concilSub = $('concil-main-sub');
    const lblExcel = $('lbl-cf-excel-upload');
    const btnExpXlsx = $('btn-cf-export-xlsx');
    const btnExpCsv = $('btn-cf-export-csv');
    const btnMarkLoadedUi = $('btn-cf-mark-loaded');
    const btnSubmitApiUi = $('btn-cf-submit-payments');
    const cfApiDetailsEl = $('cf-api-details');
    const modeSel = $('select-concil-mode');

    if (concilTitle) {
      concilTitle.textContent = nonCf
        ? ('Bandeja de Conciliación Diaria — Modo ' + platName + ' (Doble Candado + Diccionario GCO)')
        : 'Bandeja de Conciliación Diaria (Modo Excel Sin API · Ilimitado)';
    }
    if (concilSub) {
      concilSub.textContent = nonCf
        ? ('Flujo nativo ' + platName + ' (sin API CF): sube la Planilla de Cobranza / Pagos de ' + platName + ' y cruza tu cartola bancaria con Doble Candado + Diccionario Maestro.')
        : 'Flujo sin cuota API ($0): sube el Excel de Recaudación/Morosidad de CF (opcional pero recomendado para detectar ya pagados) y cruza tu Cartola Bancaria con Doble Candado + Diccionario Maestro';
    }
    if (lblExcel) {
      lblExcel.textContent = nonCf
        ? ('📊 1. Subir Cobranza / Pagos ' + platName + ' (.xlsx)')
        : '📊 1. Subir Recaudación / Morosidad CF (.xlsx)';
    }
    if (btnExpXlsx) {
      btnExpXlsx.textContent = nonCf
        ? ('📥 Exportar Abonos ' + platName + ' (.xlsx)')
        : '📥 Excel Masivo CF (.xlsx)';
    }
    if (btnExpCsv) btnExpCsv.classList.toggle('hidden', nonCf);
    if (btnMarkLoadedUi) {
      btnMarkLoadedUi.textContent = nonCf
        ? ('✓ Marcar Digitados en ' + platName)
        : '✓ Marcar Cargados';
    }
    if (btnSubmitApiUi) btnSubmitApiUi.classList.toggle('hidden', nonCf);
    if (cfApiDetailsEl) cfApiDetailsEl.classList.toggle('hidden', nonCf);
    ['lbl-wrap-cf-bank', 'lbl-wrap-cf-notify', 'lbl-wrap-cf-strip-space', 'lbl-wrap-cf-empty-folio'].forEach((id) => {
      const el = $(id);
      if (el) el.classList.toggle('hidden', nonCf);
    });
    if (nonCf && modeSel) {
      modeSel.value = 'local';
      modeSel.disabled = true;
    } else if (modeSel) {
      modeSel.disabled = false;
    }

    if (nonCf) {
      selCom.innerHTML = '<option value="">No aplica — opera con ' + esc(platName) + ' (sin API CF)</option>';
      selCom.disabled = true;
      noteEl.textContent = '⚡ Esta comunidad opera con ' + platName + ' (sin API ComunidadFeliz). Usa el Modo Local / Excel + Doble Candado.';
    } else {
      selCom.disabled = false;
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
    }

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

    renderCfExcelStatusBar(g);
    renderConcilCloudBar(g);
    renderConciliacionBandeja();
    renderConcilDictionaryManager(g);
  }

  function getConcilCloudSummary(edificioId) {
    if (!edificioId || !state.concilPendingSummary) return null;
    if (state.concilPendingSummary[edificioId]) return state.concilPendingSummary[edificioId];
    const target = norm(edificioId);
    const key = Object.keys(state.concilPendingSummary).find((k) => norm(k) === target);
    return key ? state.concilPendingSummary[key] : null;
  }

  function renderConcilCloudBar(g) {
    const statusEl = $('concil-cloud-status');
    const saveBtn = $('btn-concil-save-cloud');
    const loadBtn = $('btn-concil-load-cloud');
    const clearBtn = $('btn-concil-clear-cloud');
    const nightlyBtn = $('btn-concil-nightly-toggle');
    if (nightlyBtn) {
      nightlyBtn.classList.toggle('hidden', isGgccRole());
      if (state.concilNightlyEnabled) {
        nightlyBtn.textContent = '⏰ Auto 03:00 AM: ON';
        nightlyBtn.style.borderColor = 'rgba(52,211,153,0.6)';
        nightlyBtn.style.color = '#6EE7B7';
      } else {
        nightlyBtn.textContent = '⏰ Activar Auto 03:00 AM';
        nightlyBtn.style.borderColor = '';
        nightlyBtn.style.color = '';
      }
    }
    if (!statusEl || !g) return;
    const sum = getConcilCloudSummary(g.edificioId);
    const hasCloud = Boolean(sum && Number(sum.pendientesCount || 0) > 0);
    const hasLocalItems = (state.concilItems || []).length > 0;
    const hasLocalPend = (state.concilItems || []).some((i) => i.semaforo === 'SEGURO' || i.semaforo === 'REVISAR' || i.semaforo === 'CONFLICTO');

    if (saveBtn) saveBtn.disabled = !hasLocalItems;
    if (loadBtn) loadBtn.classList.toggle('hidden', !hasCloud);
    if (clearBtn) clearBtn.classList.toggle('hidden', !hasCloud);

    if (state.concilCloudLoading) {
      statusEl.textContent = '☁️ Cargando bandeja compartida desde la nube...';
      statusEl.className = 'badge-pill badge-blue';
    } else if (hasCloud) {
      const activeTxt = state.concilCloudMeta ? 'activa' : 'disponible';
      statusEl.textContent = '☁️ Bandeja compartida ' + activeTxt + ': ' + sum.pendientesCount + ' pendiente(s) (' + Number(sum.segurosCount || 0) + ' 🟢) · act. por ' + (sum.actualizadoPor || 'GCO') + ' · ' + (sum.actualizadoEn || '') + (sum.fuenteCartola ? (' · ' + sum.fuenteCartola) : '');
      statusEl.className = 'badge-pill badge-warn';
    } else if (hasLocalPend) {
      statusEl.textContent = '☁️ Bandeja local aún sin guardar en la nube (pulsa "Guardar Bandeja Nube" para compartir con Leoiness/Admin)';
      statusEl.className = 'badge-pill badge-muted';
    } else {
      statusEl.textContent = '☁️ Sin bandeja pendiente en la nube para esta comunidad';
      statusEl.className = 'badge-pill badge-muted';
    }
  }

  function buildCloudConcilPayload(g, sourceOverride) {
    const items = (state.concilItems || [])
      .filter((it) => it && it.semaforo !== 'DUPLICADO' && it.semaforo !== 'IGNORAR')
      .map((it) => {
        const copy = Object.assign({}, it);
        delete copy.splitOriginal;
        return copy;
      });
    const units = (state.concilUnits || []).map((u) => ({
      unitKey: u.unitKey || getConcilUnitKey(u),
      propertyId: Number(u.propertyId || 0) || null,
      unidad: String(u.unidad || ''),
      deuda: Math.round(Number(u.deuda || 0)),
      residente: String(u.residente || ''),
    }));
    const sourceLabel = String(
      sourceOverride ||
      state.concilLastFileName ||
      (state.concilCloudMeta && state.concilCloudMeta.fuenteCartola) ||
      ('Cartola ' + new Date().toISOString().slice(0, 10))
    ).trim();
    return {
      sourceLabel,
      lastLoadedDate: state.concilLastLoadedDate || '',
      units,
      items,
    };
  }

  async function saveCloudConcilInbox(g, opts) {
    if (!g || !state.backendSupportsIntranet) return null;
    const o = opts || {};
    const payload = buildCloudConcilPayload(g, o.sourceLabel);
    const saveBtn = $('btn-concil-save-cloud');
    if (saveBtn && !o.silent) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Guardando...';
    }
    try {
      const res = await apiPost({
        action: 'concilSavePendingInbox',
        token: state.token,
        edificioId: g.edificioId,
        sourceLabel: payload.sourceLabel,
        lastLoadedDate: payload.lastLoadedDate,
        units: payload.units,
        items: payload.items,
        silent: Boolean(o.silent),
      });
      if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo guardar bandeja en la nube.');
      if (res.summary) {
        if (Number(res.summary.pendientesCount || 0) > 0) {
          state.concilPendingSummary[g.edificioId] = res.summary;
          state.concilCloudMeta = res.summary;
        } else {
          delete state.concilPendingSummary[g.edificioId];
          state.concilCloudMeta = null;
        }
      }
      renderConcilCloudBar(g);
      renderCommunitiesList();
      renderCarteraPriorityQueue();
      if (!o.silent) {
        const banner = $('concil-result-banner');
        if (banner && res.summary) {
          banner.textContent = Number(res.summary.pendientesCount || 0) > 0
            ? ('☁️ Bandeja guardada en la nube (' + res.summary.pendientesCount + ' pendiente(s) · ' + res.summary.segurosCount + ' 🟢 Doble Candado) — visible ahora para Administración y Leoiness.')
            : '☁️ Bandeja actualizada en la nube: 0 pagos pendientes.';
          banner.className = 'alert-error concil-banner-ok';
          banner.classList.remove('hidden');
        }
      }
      return res;
    } catch (err) {
      if (!o.silent) alert('Error guardando bandeja en la nube: ' + err.message);
      return null;
    } finally {
      if (saveBtn && !o.silent) {
        saveBtn.textContent = '☁️ Guardar Bandeja Nube';
        saveBtn.disabled = (state.concilItems || []).length === 0;
      }
    }
  }

  async function loadCloudConcilInbox(g, opts) {
    if (!g || !state.backendSupportsIntranet || state.concilCloudLoading) return false;
    const o = opts || {};
    state.concilCloudLoading = true;
    renderConcilCloudBar(g);
    const loadBtn = $('btn-concil-load-cloud');
    if (loadBtn) { loadBtn.disabled = true; loadBtn.textContent = 'Cargando...'; }
    try {
      const res = await apiPost({
        action: 'concilGetPendingInbox',
        token: state.token,
        edificioId: g.edificioId,
      });
      if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo cargar la bandeja desde la nube.');
      if (!res.found || !res.payload || !Array.isArray(res.payload.items)) {
        delete state.concilPendingSummary[g.edificioId];
        state.concilCloudMeta = null;
        if (o.manual) alert('No hay pagos pendientes guardados en la nube para ' + (g.nombre || g.edificioId) + '.');
        return false;
      }
      const loadedHashes = {};
      const loadedByOp = {};
      (state.cfLogPagos || []).forEach((lg) => {
        if (norm(lg.edificioId) !== norm(g.edificioId)) return;
        if (lg.hash) loadedHashes[String(lg.hash).trim()] = true;
        if (lg.operacion && Number(lg.monto || 0) > 0) {
          loadedByOp[cfNormStrict(lg.operacion) + '|' + Math.round(Number(lg.monto))] = lg;
        }
      });
      const hydratedItems = res.payload.items.map((rawIt) => {
        const it = Object.assign({}, rawIt, {
          unitKey: rawIt.unitKey || getItemConcilUnitKey(rawIt),
        });
        const opKey = it.operacion ? (cfNormStrict(it.operacion) + '|' + Math.round(Number(it.monto || 0))) : '';
        if (it.semaforo !== 'DUPLICADO' && ((it.hash && loadedHashes[String(it.hash).trim()]) || (opKey && loadedByOp[opKey]))) {
          it.semaforo = 'DUPLICADO';
          it.checked = false;
          it.motivo = 'Ya cargado en CF_Log_Pagos';
        }
        return it;
      });
      state.concilUnits = (res.payload.units || []).map((u) => Object.assign({}, u, {
        unitKey: u.unitKey || getConcilUnitKey(u),
      }));
      state.concilItems = hydratedItems;
      state.concilLastLoadedDate = res.payload.lastLoadedDate || '';
      state.concilCloudMeta = res.summary || null;
      state.concilLastFileName = (res.summary && res.summary.fuenteCartola) || res.payload.sourceLabel || '';
      if (res.summary) state.concilPendingSummary[g.edificioId] = res.summary;
      state.concilFilter = 'ALL';
      state.concilCloudLoading = false;
      renderTabConciliacion();
      const banner = $('concil-result-banner');
      if (banner) {
        const s = res.summary || {};
        banner.textContent = '☁️ Bandeja compartida cargada desde la nube (actualizada por ' + (s.actualizadoPor || 'GCO') + ' el ' + (s.actualizadoEn || '--') + (s.fuenteCartola ? (' · ' + s.fuenteCartola) : '') + ') — lista para revisar, exportar y marcar cargados.';
        banner.className = 'alert-error concil-banner-ok';
        banner.classList.remove('hidden');
      }
      return true;
    } catch (err) {
      if (o.manual) alert('Error cargando bandeja en la nube: ' + err.message);
      return false;
    } finally {
      state.concilCloudLoading = false;
      if (loadBtn) { loadBtn.disabled = false; loadBtn.textContent = '🔄 Cargar Bandeja Nube'; }
      renderConcilCloudBar(g);
    }
  }

  function maybeAutoLoadCloudConcilInbox(g) {
    if (!g || (state.concilItems || []).length > 0 || state.concilCloudLoading) return;
    const sum = getConcilCloudSummary(g.edificioId);
    if (sum && Number(sum.pendientesCount || 0) > 0) {
      loadCloudConcilInbox(g, { auto: true });
    }
  }

  function detectSpecialBankItem(g, it) {
    if (!it) return null;
    if (it.categoriaEspecial) {
      return { tipo: it.categoriaEspecial, label: it.etiquetaEspecial || it.categoriaEspecial };
    }
    const gNorm = norm(it.glosa || '');
    const m = Math.round(Number(it.monto || 0));
    const rules = (g && g.fichaLegal && g.fichaLegal.reglasConciliacion) || {};
    const isAp = norm(g && g.edificioId) === 'ap-8492k' || norm(g && g.nombre).indexOf('anibal pinto') !== -1;
    const isMm = norm(g && g.edificioId) === 'sc-3910m' || norm(g && g.nombre).indexOf('montemare') !== -1;
    const qTarifa = Number(rules.quinchoTarifaHora !== undefined ? rules.quinchoTarifaHora : (isAp ? 5000 : (isMm ? 7000 : 0)));
    const qMax = Math.max(1, Math.min(24, Number(rules.quinchoMaxHoras || (isMm ? 1 : 6))));
    const mudMonto = Number(rules.mudanzaMonto || 0);
    const isQuinchoAmt = qTarifa > 0 && m >= qTarifa && m <= qTarifa * qMax && m % qTarifa === 0;

    if (/\b(quincho|sala multiuso|espacio comun|reserva quincho)\b/.test(gNorm) || isQuinchoAmt) {
      const hrs = isQuinchoAmt ? (m / qTarifa) : 0;
      const lbl = (isQuinchoAmt && qMax === 1)
        ? ('🍖 Quincho (' + fmtClp(qTarifa) + ')')
        : (hrs ? ('🍖 Quincho (' + hrs + (hrs === 1 ? ' hr)' : ' hrs)')) : '🍖 Quincho / Espacio Común');
      return { tipo: 'QUINCHO', label: lbl };
    }
    if (/\bmudanza\b/.test(gNorm) || (mudMonto > 0 && m === mudMonto)) {
      return { tipo: 'MUDANZA', label: '🚚 Mudanza / Garantía' };
    }
    return null;
  }

  function renderConcilFractionalDetector(items) {
    const box = $('concil-fractional-banner');
    if (!box) return;
    const groupsMap = {};
    items.forEach((it, idx) => {
      if (!it || it.isSplitChild || it.semaforo === 'DUPLICADO' || it.semaforo === 'IGNORAR') return;
      const key = norm(it.rutDetectado || it.clavePagador || it.titularBanco || '');
      if (!key || key.length < 4) return;
      if (!groupsMap[key]) groupsMap[key] = { key, label: it.titularBanco || it.rutDetectado || it.clavePagador, rows: [] };
      groupsMap[key].rows.push({ idx, it });
    });

    const units = state.concilUnits || [];
    const matches = [];
    Object.keys(groupsMap).forEach((k) => {
      const grp = groupsMap[k];
      if (grp.rows.length < 2) return;
      const sumAmt = grp.rows.reduce((a, r) => a + Math.round(Number(r.it.monto || 0)), 0);
      const suggestedUnit = grp.rows.map((r) => r.it.unidad).find(Boolean) || '';
      const matchedU = units.find((u) =>
        (u.deuda > 0 && Math.abs(Number(u.deuda) - sumAmt) <= 200) ||
        (suggestedUnit && norm(u.unidad) === norm(suggestedUnit))
      );
      if (matchedU) {
        matches.push({ grp, sumAmt, unit: matchedU, exactDebt: matchedU.deuda > 0 && Math.abs(Number(matchedU.deuda) - sumAmt) <= 200 });
      }
    });

    if (matches.length === 0) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }

    box.classList.remove('hidden');
    box.innerHTML =
      '<div class="fractional-box">' +
        '<strong>🧩 Detector de Pagos Fraccionados (N → 1): ' + matches.length + ' grupo(s) detectado(s)</strong>' +
        '<div class="ops-list" style="margin-top:8px;">' +
          matches.map((m, mi) => (
            '<div class="ops-row" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">' +
              '<span><strong>' + esc(m.grp.label) + '</strong>: ' + m.grp.rows.length + ' abonos suman <strong>' + fmtClp(m.sumAmt) + '</strong> → Unidad <strong>' + esc(m.unit.unidad) + '</strong> (Deuda ' + fmtClp(m.unit.deuda || 0) + (m.exactDebt ? ' · Calza exacto ✓' : '') + ')</span>' +
              '<button type="button" class="btn-emerald btn-sm frac-apply-btn" data-fi="' + mi + '">✓ Confirmar lote (' + m.grp.rows.length + ' pagos)</button>' +
            '</div>'
          )).join('') +
        '</div>' +
      '</div>';

    box.querySelectorAll('.frac-apply-btn').forEach((b) => {
      b.onclick = () => {
        const m = matches[Number(b.getAttribute('data-fi'))];
        if (!m) return;
        m.grp.rows.forEach((r) => {
          const it = items[r.idx];
          if (!it) return;
          it.propertyId = m.unit.propertyId || null;
          it.unitKey = m.unit.unitKey || getConcilUnitKey(m.unit);
          it.unidad = m.unit.unidad;
          it.deudaUnidad = Number(m.unit.deuda || 0);
          it.manualCurated = true;
          it.checked = true;
          it.motivo = 'Lote fraccionado ' + m.grp.rows.length + '→1 confirmado para ' + m.unit.unidad;
        });
        renderConciliacionBandeja();
      };
    });
  }

  function renderConcilDictionaryManager(g) {
    const wrap = $('concil-dict-wrap');
    if (!wrap || !g) return;
    const q = norm(($('search-dict-master') && $('search-dict-master').value) || '');
    const list = (state.cfDiccionario || []).filter((d) => norm(d.edificioId) === norm(g.edificioId));
    const filtered = list.filter((d) => !q || norm(d.clave + ' ' + d.unidad + ' ' + d.origen + ' ' + d.tipoClave).indexOf(q) !== -1);

    if (filtered.length === 0) {
      wrap.innerHTML = '<p class="muted-text">' + (list.length === 0 ? 'Sin claves cargadas para esta comunidad en CF_Diccionario_Pagadores.' : 'Sin coincidencias para la búsqueda.') + '</p>';
      return;
    }

    wrap.innerHTML =
      '<table class="fin-table"><thead><tr><th>Clave Pagador</th><th>Tipo</th><th>Unidad(es)</th><th>Property_ID</th><th>Hist.</th><th>Origen</th><th></th></tr></thead><tbody>' +
      filtered.slice(0, 60).map((d, idx) => (
        '<tr>' +
          '<td><strong>' + esc(d.clave) + '</strong>' + (d.multiUnidad ? ' <span class="badge-pill badge-warn">Multi</span>' : '') + '</td>' +
          '<td>' + esc(d.tipoClave) + '</td>' +
          '<td>' + esc(d.unidad) + '</td>' +
          '<td>' + esc(d.propertyId || '--') + '</td>' +
          '<td>' + esc(d.pagosHist || 1) + '</td>' +
          '<td class="muted-text" style="font-size:0.75rem;">' + esc(d.origen) + '</td>' +
          '<td class="row-actions"><button type="button" class="btn-ghost btn-sm dict-edit-btn" data-di="' + idx + '">✏️</button><button type="button" class="btn-ghost btn-sm dict-del-btn" data-di="' + idx + '">🗑️</button></td>' +
        '</tr>'
      )).join('') +
      '</tbody></table>';

    wrap.querySelectorAll('.dict-edit-btn').forEach((b) => {
      b.onclick = () => openDictionaryEntryModal(g, filtered[Number(b.getAttribute('data-di'))]);
    });
    wrap.querySelectorAll('.dict-del-btn').forEach((b) => {
      b.onclick = async () => {
        const d = filtered[Number(b.getAttribute('data-di'))];
        if (!d || !confirm('¿Eliminar la clave "' + d.clave + '" del Diccionario Maestro?')) return;
        try {
          const res = await apiPost({ action: 'cfDeleteDictionaryEntry', token: state.token, edificioId: g.edificioId, clave: d.clave });
          if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo eliminar.');
          state.cfDiccionario = (state.cfDiccionario || []).filter((x) => !(norm(x.edificioId) === norm(g.edificioId) && norm(x.clave) === norm(d.clave)));
          renderConcilDictionaryManager(g);
        } catch (err) { alert('Error: ' + err.message); }
      };
    });
  }

  function openDictionaryEntryModal(g, existing) {
    if (!g) return;
    const isEdit = Boolean(existing);
    openModal(
      (isEdit ? '✏️ Editar Clave' : '➕ Agregar Clave') + ' — Diccionario Pagadores (' + g.nombre + ')',
      '<form id="dict-entry-form" class="stack-form">' +
        '<div class="two-col-grid">' +
          '<label class="field"><span>Tipo de Clave</span><select name="tipoClave"><option value="RUT"' + (existing && existing.tipoClave === 'RUT' ? ' selected' : '') + '>RUT (Módulo 11)</option><option value="TITULAR"' + (existing && existing.tipoClave !== 'RUT' ? ' selected' : '') + '>Nombre Titular</option></select></label>' +
          '<label class="field"><span>Clave (RUT sin puntos o Nombre Completo)</span><input name="clave" value="' + esc((existing && existing.clave) || '') + '" placeholder="Ej. 12345678-9 o JUAN PEREZ" required></label>' +
          '<label class="field"><span>Unidad(es) (separa múltiples con |)</span><input name="unidad" value="' + esc((existing && existing.unidad) || '') + '" placeholder="Ej. 304 o 304 | 305" required></label>' +
          '<label class="field"><span>Property_ID CF (opcional si Multi)</span><input name="propertyId" value="' + esc((existing && existing.propertyId) || '') + '" placeholder="Ej. 123456"></label>' +
        '</div>' +
        '<button type="submit" id="btn-dict-save-go" class="btn-emerald">💾 Guardar Clave en Google Sheets</button>' +
      '</form>'
    );
    $('dict-entry-form').onsubmit = async (ev) => {
      ev.preventDefault();
      const fm = ev.target;
      const btn = $('btn-dict-save-go');
      btn.disabled = true;
      btn.textContent = 'Guardando...';
      try {
        const res = await apiPost({
          action: 'cfSaveDictionaryEntry',
          token: state.token,
          edificioId: g.edificioId,
          prevClave: existing ? existing.clave : '',
          tipoClave: fm.tipoClave.value,
          clave: fm.clave.value.trim(),
          unidad: fm.unidad.value.trim(),
          propertyId: fm.propertyId.value.trim(),
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo guardar.');
        if (Array.isArray(res.cfDiccionario)) state.cfDiccionario = res.cfDiccionario;
        closeModal();
        renderConcilDictionaryManager(g);
      } catch (err) {
        alert('Error: ' + err.message);
      } finally {
        if (btn && document.body.contains(btn)) {
          btn.disabled = false;
          btn.textContent = '💾 Guardar Clave en Google Sheets';
        }
      }
    };
  }

  function openConcilRulesModal(g) {
    if (!g) return;
    const f = g.fichaLegal || {};
    const r = f.reglasConciliacion || {};
    const isAp = norm(g.edificioId) === 'ap-8492k';
    const isMm = norm(g.edificioId) === 'sc-3910m';
    const defTarifa = isAp ? 5000 : (isMm ? 7000 : 0);
    const defMaxHrs = isMm ? 1 : 6;
    openModal(
      '⚙️ Reglas de Conciliación y Cobranza — ' + g.nombre,
      '<p class="muted-text" style="margin-top:0;font-size:0.84rem;">Configura tarifas locales de espacios comunes (Aníbal Pinto: $5.000/hr sin mudanza; Montemare: $7.000), mudanzas (si aplica) y cuenta bancaria para escalar de 2 a 15 comunidades sin tocar código.</p>' +
      '<form id="concil-rules-form" class="stack-form">' +
        '<div class="two-col-grid">' +
          '<label class="field"><span>Tarifa Quincho / Sala (CLP, 0 = desactivado)</span><input type="number" min="0" step="500" name="quinchoTarifaHora" value="' + esc(r.quinchoTarifaHora !== undefined ? r.quinchoTarifaHora : defTarifa) + '"></label>' +
          '<label class="field"><span>Máximo horas / múltiplos Quincho</span><input type="number" min="1" max="24" name="quinchoMaxHoras" value="' + esc(r.quinchoMaxHoras || defMaxHrs) + '"></label>' +
          '<label class="field"><span>Monto Fijo Mudanza (CLP, 0 = no aplica)</span><input type="number" min="0" step="1000" name="mudanzaMonto" value="' + esc(r.mudanzaMonto !== undefined ? r.mudanzaMonto : 0) + '"></label>' +
          '<label class="field"><span>Día Vencimiento GC del mes</span><input type="number" min="1" max="31" name="diaVencimiento" value="' + esc(r.diaVencimiento || 10) + '"></label>' +
          '<label class="field"><span>Banco de la Comunidad</span><input name="bancoNombre" value="' + esc(r.bancoNombre || '') + '" placeholder="Ej. BancoEstado / BCI"></label>' +
          '<label class="field"><span>N° Cuenta Corriente</span><input name="bancoCuenta" value="' + esc(r.bancoCuenta || '') + '" placeholder="Ej. 123456789"></label>' +
        '</div>' +
        '<button type="submit" class="btn-emerald">💾 Guardar Reglas en Gemelo Digital</button>' +
      '</form>'
    );
    $('concil-rules-form').onsubmit = async (ev) => {
      ev.preventDefault();
      const fm = ev.target;
      if (!g.fichaLegal) g.fichaLegal = {};
      g.fichaLegal.reglasConciliacion = {
        quinchoTarifaHora: Number(fm.quinchoTarifaHora.value || 0),
        quinchoMaxHoras: Number(fm.quinchoMaxHoras.value || 1),
        mudanzaMonto: Number(fm.mudanzaMonto.value || 0),
        diaVencimiento: Number(fm.diaVencimiento.value || 10),
        bancoNombre: fm.bancoNombre.value.trim(),
        bancoCuenta: fm.bancoCuenta.value.trim(),
      };
      persistLocalGemelo(g);
      closeModal();
      renderConciliacionBandeja();
      await syncCurrentToCloud();
    };
  }

  function formatPropForCf(g, rawUnidad) {
    const u = String(rawUnidad || '').trim();
    const stripAp = Boolean($('chk-cf-strip-space') && $('chk-cf-strip-space').checked);
    const isAp = norm(g && g.edificioId) === 'ap-8492k' || norm(g && g.nombre).indexOf('anibal pinto') !== -1;
    if (isAp && stripAp) return u.replace(/^([AB])\s+(\d+)/i, '$1$2');
    return u;
  }

  function formatConcilRowsForCf(g, selected) {
    const emptyFolio = Boolean(!$('chk-cf-empty-folio') || $('chk-cf-empty-folio').checked);
    return (selected || []).map((it, idx) => ({
      Folio: emptyFolio ? '' : String(idx + 1),
      Propiedad: formatPropForCf(g, it.unidad),
      'Monto a pagar': Math.round(Number(it.monto || 0)),
      'Fecha de pago': String(it.fecha || '').slice(0, 10),
      'Medio de pago': it.paymentType === 'deposit' ? 'Depósito' : (it.paymentType === 'cheque' ? 'Cheque' : 'Transferencia'),
      'Número documento de pago': String(it.operacion || '').replace(/,/g, ''),
      'Comentarios del pago': String(it.glosa || '').replace(/[\r\n]+/g, ' ').replace(/,/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 75),
    }));
  }

  function openSinglePaymentCfModal(idx) {
    const g = getCurrentGemelo();
    const items = state.concilItems || [];
    const it = items[idx];
    const cfId = $('select-cf-community') ? $('select-cf-community').value : '';
    const hasNumericPid = Boolean(it && Number(it.propertyId) > 0);
    if (!g || !hasConcilUnit(it)) return;

    const row = formatConcilRowsForCf(g, [it])[0];
    const fields = [
      { label: 'Propiedad', val: row.Propiedad },
      { label: 'Monto a pagar', val: String(row['Monto a pagar']) },
      { label: 'Fecha de pago', val: row['Fecha de pago'] },
      { label: 'Medio de pago', val: row['Medio de pago'] },
      { label: 'Número documento', val: row['Número documento de pago'] || '--' },
      { label: 'Comentario', val: row['Comentarios del pago'] },
    ];
    const resumenLinea = fields.map((f) => f.label + ': ' + f.val).join('\n');

    openModal(
      '⬆️ Carga 1 a 1 en ComunidadFeliz — Unidad ' + row.Propiedad,
      '<div class="u360-legal-box">' +
        '<div class="row-actions" style="justify-content:space-between;"><strong>Campos listos para digitar o cargar 1 a 1</strong><button type="button" id="btn-onecf-copy-all" class="btn-ghost btn-sm">📋 Copiar todo</button></div>' +
        '<div class="ops-list" style="margin-top:8px;">' +
          fields.map((f, fi) => (
            '<div class="ops-row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
              '<span><span class="muted-text">' + esc(f.label) + ':</span> <strong>' + esc(f.val) + '</strong></span>' +
              '<button type="button" class="btn-ghost btn-sm onecf-cp" data-ci="' + fi + '">📋</button>' +
            '</div>'
          )).join('') +
        '</div>' +
      '</div>' +
      '<div id="onecf-status" class="muted-text" style="margin-bottom:10px;font-size:0.82rem;"></div>' +
      '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;gap:8px;">' +
        '<button type="button" id="btn-onecf-manual" class="btn-emerald btn-sm">✓ Ya lo digité en CF (Registrar en Log)</button>' +
        '<button type="button" id="btn-onecf-api" class="btn-accent btn-sm"' + ((!cfId || !hasNumericPid) ? ' disabled title="Requiere Property_ID numérico y API CF"' : '') + '>⚡ Cargar por API CF (1 pago)</button>' +
      '</div>'
    );

    $('btn-onecf-copy-all').onclick = () => copyTextSafe(resumenLinea, 'Datos del pago copiados.');
    $('modal-body').querySelectorAll('.onecf-cp').forEach((b) => {
      b.onclick = () => copyTextSafe(fields[Number(b.getAttribute('data-ci'))].val, 'Campo copiado.');
    });

    $('btn-onecf-manual').onclick = async () => {
      const b = $('btn-onecf-manual');
      b.disabled = true;
      b.textContent = 'Registrando...';
      try {
        const res = await apiPost({
          action: 'cfMarkManualLoaded',
          token: state.token,
          edificioId: g.edificioId,
          cfCommunityId: cfId,
          learnSenders: Boolean(!$('chk-cf-learn') || $('chk-cf-learn').checked),
          sourceLabel: 'Cargado 1 a 1 en CF',
          items: [it],
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo registrar.');
        if (!Array.isArray(state.cfLogPagos)) state.cfLogPagos = [];
        state.cfLogPagos.unshift({
          edificioId: g.edificioId,
          fecha: String(it.fecha || '').slice(0, 10),
          monto: Math.round(Number(it.monto || 0)),
          unidad: it.unidad || '',
          propertyId: it.propertyId || '',
          operacion: it.operacion || '',
          cfPaymentId: 'MANUAL',
          hash: it.hash || '',
        });
        it.checked = false;
        it.semaforo = 'DUPLICADO';
        it.motivo = 'Cargado 1 a 1 en CF (registrado en CF_Log_Pagos)';
        closeModal();
        renderTabConciliacion();
      } catch (err) {
        $('onecf-status').innerHTML = '<span style="color:var(--red);">' + esc(err.message) + '</span>';
        b.disabled = false;
        b.textContent = '✓ Ya lo digité en CF (Registrar en Log)';
      }
    };

    $('btn-onecf-api').onclick = async () => {
      const b = $('btn-onecf-api');
      b.disabled = true;
      b.textContent = 'Enviando a CF...';
      try {
        const res = await apiPost({
          action: 'cfSubmitPayments',
          token: state.token,
          edificioId: g.edificioId,
          cfCommunityId: cfId,
          bankAccountId: ($('select-cf-bank') && $('select-cf-bank').value) || null,
          notifyOnCreate: Boolean($('chk-cf-notify') && $('chk-cf-notify').checked),
          learnSenders: Boolean(!$('chk-cf-learn') || $('chk-cf-learn').checked),
          items: [it],
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Error API CF.');
        if (res.writesStatus) state.cfStatus.writesStatus = res.writesStatus;
        if (res.quota) state.cfStatus.quota = res.quota;
        const okRow = (res.results || []).find((r) => r.status === 'OK');
        if (okRow) {
          it.checked = false;
          it.semaforo = 'DUPLICADO';
          it.motivo = 'Cargado 1 a 1 vía API CF';
          closeModal();
          renderTabConciliacion();
        } else {
          $('onecf-status').innerHTML = '<span style="color:var(--amber);">' + esc(res.message || 'Escritura API bloqueada por plan CF — usa los botones 📋 de arriba para digitarlo 1 a 1 y pulsa "✓ Ya lo digité en CF".') + '</span>';
        }
      } catch (err) {
        $('onecf-status').innerHTML = '<span style="color:var(--red);">' + esc(err.message) + '</span>';
      } finally {
        if (b && document.body.contains(b)) {
          b.disabled = false;
          b.textContent = '⚡ Cargar por API CF (1 pago)';
        }
      }
    };
  }

  function openMultiUnitSplitModal(idx) {
    const g = getCurrentGemelo();
    const items = state.concilItems || [];
    const orig = items[idx];
    if (!orig) return;

    const totalMonto = Math.round(Number(orig.monto || 0));
    const units = state.concilUnits || [];
    const findUnitByText = (txt) => {
      const tk = extractUnitFinKey(txt);
      return units.find((u) => extractUnitFinKey(u.unidad) === tk || norm(u.unidad) === norm(txt)) || null;
    };

    const seedUnits = Array.isArray(orig.candidatasMultiUnidad) && orig.candidatasMultiUnidad.length >= 2
      ? orig.candidatasMultiUnidad
      : (orig.candidatasMultiUnidad && orig.candidatasMultiUnidad.length === 1 ? [orig.candidatasMultiUnidad[0], ''] : ['', '']);

    let splitRows = seedUnits.map((cand) => {
      const fu = cand ? findUnitByText(cand) : null;
      return {
        unitKey: fu ? (fu.unitKey || getConcilUnitKey(fu)) : '',
        propertyId: fu ? (fu.propertyId || null) : null,
        unidad: fu ? fu.unidad : '',
        deuda: fu ? Number(fu.deuda || 0) : 0,
        monto: 0,
      };
    });

    // Auto-sugerencia inicial por deuda exacta si la suma de deudas calza
    const sumCandDebt = splitRows.reduce((a, r) => a + (r.deuda > 0 ? r.deuda : 0), 0);
    if (splitRows.every((r) => Boolean(r.unitKey)) && sumCandDebt === totalMonto) {
      splitRows.forEach((r) => { r.monto = Math.round(r.deuda); });
    }

    const renderSplitModal = () => {
      const assigned = splitRows.reduce((a, r) => a + Math.round(Number(r.monto || 0)), 0);
      const diff = totalMonto - assigned;
      const unitOpts = '<option value="">-- Elegir unidad --</option>' +
        units.map((u) => '<option value="' + esc(getConcilUnitKey(u)) + '">' + esc(u.unidad) + (u.deuda > 0 ? (' (Deuda ' + fmtClp(u.deuda) + ')') : '') + '</option>').join('');

      const rowsHtml = splitRows.map((r, rIdx) => (
        '<div class="split-row">' +
          '<select class="split-unit-sel" data-sidx="' + rIdx + '">' + unitOpts + '</select>' +
          '<input type="number" min="0" step="1" class="split-amt-inp" data-sidx="' + rIdx + '" value="' + (r.monto || '') + '" placeholder="Monto CLP">' +
          '<button type="button" class="btn-ghost btn-sm split-rm-btn" data-sidx="' + rIdx + '"' + (splitRows.length <= 2 ? ' disabled' : '') + '>✕</button>' +
        '</div>'
      )).join('');

      openModal(
        '✂️ Dividir Transferencia Multi-Unidad',
        '<div class="u360-legal-box">' +
          '<div><strong>Fecha:</strong> ' + esc(orig.fecha) + ' · <strong>Transferencia:</strong> ' + fmtClp(totalMonto) + '</div>' +
          '<div class="muted-text" style="font-size:0.8rem;margin-top:4px;">' + esc(orig.glosa) + (orig.rutDetectado ? (' · RUT ' + esc(orig.rutDetectado)) : '') + '</div>' +
        '</div>' +
        '<div class="row-actions" style="margin-bottom:10px;flex-wrap:wrap;gap:8px;">' +
          '<button type="button" id="btn-split-add-row" class="btn-ghost btn-sm">+ Agregar Unidad</button>' +
          '<button type="button" id="btn-split-auto-debt" class="btn-ghost btn-sm">✨ Auto-distribuir por deuda CF</button>' +
          '<button type="button" id="btn-split-equal" class="btn-ghost btn-sm">⚖️ Partes iguales</button>' +
        '</div>' +
        '<div id="split-rows-wrap">' + rowsHtml + '</div>' +
        '<div id="split-balance-bar" class="' + (diff === 0 ? 'split-bar-ok' : 'split-bar-err') + '" style="margin-top:10px;">' +
          'Total transferencia: <strong>' + fmtClp(totalMonto) + '</strong> · Asignado: <strong>' + fmtClp(assigned) + '</strong> · ' +
          (diff === 0 ? '✓ Cuadre exacto ($0 diferencia)' : ('Diferencia pendiente: ' + fmtClp(diff))) +
        '</div>' +
        '<div class="row-actions" style="margin-top:12px;justify-content:flex-end;">' +
          '<button type="button" id="btn-split-cancel" class="btn-ghost">Cancelar</button>' +
          '<button type="button" id="btn-split-confirm" class="btn-emerald"' + ((diff !== 0 || splitRows.some((r) => !r.unidad || Number(r.monto) <= 0)) ? ' disabled' : '') + '>✅ Confirmar División (' + splitRows.length + ' pagos)</button>' +
        '</div>'
      );

      const syncButtons = () => {
        const curAssigned = splitRows.reduce((a, r) => a + Math.round(Number(r.monto || 0)), 0);
        const curDiff = totalMonto - curAssigned;
        const bar = $('split-balance-bar');
        if (bar) {
          bar.className = curDiff === 0 ? 'split-bar-ok' : 'split-bar-err';
          bar.innerHTML = 'Total transferencia: <strong>' + fmtClp(totalMonto) + '</strong> · Asignado: <strong>' + fmtClp(curAssigned) + '</strong> · ' + (curDiff === 0 ? '✓ Cuadre exacto ($0 diferencia)' : ('Diferencia pendiente: ' + fmtClp(curDiff)));
        }
        const okBtn = $('btn-split-confirm');
        if (okBtn) okBtn.disabled = curDiff !== 0 || splitRows.some((r) => !r.unidad || Number(r.monto) <= 0);
      };

      $('modal-body').querySelectorAll('.split-unit-sel').forEach((sel) => {
        const rIdx = Number(sel.getAttribute('data-sidx'));
        if (splitRows[rIdx].unitKey) sel.value = String(splitRows[rIdx].unitKey);
        sel.onchange = () => {
          const fu = findConcilUnitByKey(sel.value);
          splitRows[rIdx].unitKey = fu ? (fu.unitKey || getConcilUnitKey(fu)) : '';
          splitRows[rIdx].propertyId = fu ? (fu.propertyId || null) : null;
          splitRows[rIdx].unidad = fu ? fu.unidad : '';
          splitRows[rIdx].deuda = fu ? Number(fu.deuda || 0) : 0;
          syncButtons();
        };
      });
      $('modal-body').querySelectorAll('.split-amt-inp').forEach((inp) => {
        const rIdx = Number(inp.getAttribute('data-sidx'));
        inp.oninput = () => {
          splitRows[rIdx].monto = Math.max(0, Math.round(Number(inp.value || 0)));
          syncButtons();
        };
      });
      $('modal-body').querySelectorAll('.split-rm-btn').forEach((b) => {
        b.onclick = () => {
          if (splitRows.length <= 2) return;
          splitRows.splice(Number(b.getAttribute('data-sidx')), 1);
          renderSplitModal();
        };
      });
      $('btn-split-add-row').onclick = () => {
        splitRows.push({ unitKey: '', propertyId: null, unidad: '', deuda: 0, monto: 0 });
        renderSplitModal();
      };
      $('btn-split-auto-debt').onclick = () => {
        let rem = totalMonto;
        splitRows.forEach((r, i) => {
          if (i === splitRows.length - 1) {
            r.monto = Math.max(0, rem);
          } else {
            const take = r.deuda > 0 ? Math.min(rem, Math.round(r.deuda)) : 0;
            r.monto = take;
            rem -= take;
          }
        });
        renderSplitModal();
      };
      $('btn-split-equal').onclick = () => {
        const base = Math.floor(totalMonto / splitRows.length);
        let rem = totalMonto - base * splitRows.length;
        splitRows.forEach((r, i) => {
          r.monto = base + (i === splitRows.length - 1 ? rem : 0);
        });
        renderSplitModal();
      };
      $('btn-split-cancel').onclick = closeModal;
      $('btn-split-confirm').onclick = () => {
        const children = splitRows.map((r) => ({
          hash: orig.hash + '|SPLIT|' + r.unidad,
          parentHash: orig.hash,
          isSplitChild: true,
          splitGroupId: orig.hash,
          splitOriginal: orig,
          fecha: orig.fecha,
          monto: Math.round(r.monto),
          glosa: 'División (' + r.unidad + ' de ' + fmtClp(totalMonto) + ') · ' + orig.glosa,
          operacion: orig.operacion,
          semaforo: 'SEGURO',
          reglaAplicada: 'SPLIT_MULTI_UNIDAD',
          motivo: 'Dividido manualmente desde abono multi-unidad (' + fmtClp(totalMonto) + ')',
          unitKey: r.unitKey || '',
          propertyId: r.propertyId || null,
          unidad: r.unidad,
          residenteCF: '',
          deudaUnidad: r.deuda,
          candidatasMultiUnidad: [],
          rutDetectado: orig.rutDetectado || '',
          titularBanco: orig.titularBanco || '',
          paymentType: orig.paymentType || 'transference',
          clavePagador: orig.clavePagador || '',
          tipoClave: orig.tipoClave || '',
          manualCurated: true,
          checked: true,
        }));
        items.splice(idx, 1, ...children);
        closeModal();
        renderConciliacionBandeja();
      };
    };

    renderSplitModal();
  }

  function renderConciliacionBandeja() {
    const items = state.concilItems || [];
    const kpiBox = $('concil-kpis');
    const toolbar = $('concil-toolbar');
    const wrap = $('concil-table-wrap');
    const expBtn = $('btn-cf-export-xlsx');
    const csvBtn = $('btn-cf-export-csv');
    const markBtn = $('btn-cf-mark-loaded');
    const subBtn = $('btn-cf-submit-payments');
    const batchGmailBtn = $('btn-concil-batch-gmail');
    const gCur = getCurrentGemelo();
    renderConcilCloudBar(gCur);

    if (items.length === 0) {
      kpiBox.classList.add('hidden');
      toolbar.classList.add('hidden');
      const fBox = $('concil-fractional-banner');
      if (fBox) { fBox.classList.add('hidden'); fBox.innerHTML = ''; }
      expBtn.disabled = true;
      if (csvBtn) csvBtn.disabled = true;
      if (markBtn) markBtn.disabled = true;
      if (batchGmailBtn) batchGmailBtn.disabled = true;
      subBtn.disabled = true;
      wrap.innerHTML = '<p class="muted-text">Paso 1 (opcional recomendado): sube tu Excel de Recaudación/Morosidad de ComunidadFeliz. Paso 2: sube tu cartola bancaria (.xlsx, .xls o .csv) para ver al instante qué pagos ya figuran en CF y cuáles faltan por cargar.</p>';
      return;
    }

    renderConcilFractionalDetector(items);

    const cntSeg = items.filter((i) => i.semaforo === 'SEGURO').length;
    const cntRev = items.filter((i) => i.semaforo === 'REVISAR').length;
    const cntConf = items.filter((i) => i.semaforo === 'CONFLICTO').length;
    const cntSkip = items.filter((i) => i.semaforo === 'DUPLICADO' || i.semaforo === 'IGNORAR').length;
    const selected = items.filter((i) => i.checked && hasConcilUnit(i));
    const apiSelected = selected.filter((i) => Number(i.propertyId) > 0);
    const sumSel = selected.reduce((acc, i) => acc + Number(i.monto || 0), 0);
    if (batchGmailBtn) {
      batchGmailBtn.disabled = !items.some((i) => (i.semaforo === 'REVISAR' || i.semaforo === 'CONFLICTO') && !i.gmailHint);
    }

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
    const bankKey = banks.map((b) => String(b.id)).join(',');
    if (banks.length > 0 && bankSel.dataset.bankKey !== bankKey) {
      bankSel.innerHTML = '<option value="">(Cuenta por defecto CF)</option>' +
        banks.map((b) => '<option value="' + esc(b.id) + '">' + esc(b.name || ('Cuenta ' + b.id)) + (b.default ? ' ★' : '') + '</option>').join('');
      bankSel.dataset.bankKey = bankKey;
      const defB = banks.find((b) => b.default) || banks.find((b) => b.active);
      if (defB) bankSel.value = String(defB.id);
    }

    const lastLoaded = state.concilLastLoadedDate || items.reduce((mx, i) => (i.semaforo === 'DUPLICADO' && i.fecha && i.fecha > mx ? i.fecha : mx), '');
    const isRowNew = (i) => i.semaforo !== 'DUPLICADO' && i.semaforo !== 'IGNORAR' && (!lastLoaded || !i.fecha || i.fecha >= lastLoaded);
    const cntNew = items.filter(isRowNew).length;
    const cntEsp = items.filter((i) => !i.isSplitChild && Boolean(detectSpecialBankItem(gCur, i))).length;

    const filters = [
      { id: 'ALL', lbl: 'Todos (' + items.length + ')' },
      ...(lastLoaded ? [{ id: 'NEW', lbl: '🆕 Solo nuevos >= ' + lastLoaded.slice(5) + ' (' + cntNew + ')' }] : []),
      { id: 'SEGURO', lbl: '🟢 Doble Candado (' + cntSeg + ')' },
      { id: 'REVISAR', lbl: '🟡 Revisar (' + cntRev + ')' },
      { id: 'CONFLICTO', lbl: '🔴 Conflictos (' + cntConf + ')' },
      ...(cntEsp > 0 ? [{ id: 'ESPECIAL', lbl: '🍖 Quincho/Mudanza (' + cntEsp + ')' }] : []),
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
        items.forEach((it) => { it.checked = (it.semaforo === 'SEGURO' && hasConcilUnit(it)); });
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
    if (csvBtn) csvBtn.disabled = selected.length === 0;
    if (markBtn) markBtn.disabled = selected.length === 0;
    subBtn.disabled = apiSelected.length === 0 || !($('select-cf-community') && $('select-cf-community').value);

    const visible = items.filter((it) => {
      if (state.concilFilter === 'NEW') return isRowNew(it);
      if (state.concilFilter === 'ESPECIAL') return !it.isSplitChild && Boolean(detectSpecialBankItem(gCur, it));
      if (state.concilFilter === 'SEGURO') return it.semaforo === 'SEGURO';
      if (state.concilFilter === 'REVISAR') return it.semaforo === 'REVISAR';
      if (state.concilFilter === 'CONFLICTO') return it.semaforo === 'CONFLICTO';
      if (state.concilFilter === 'SKIP') return it.semaforo === 'DUPLICADO' || it.semaforo === 'IGNORAR';
      return true;
    });

    const unitOptsHtml = '<option value="">-- Seleccionar unidad --</option>' +
      (state.concilUnits || []).map((u) => '<option value="' + esc(getConcilUnitKey(u)) + '">' + esc(u.unidad) + (u.deuda > 0 ? (' (Deuda ' + fmtClp(u.deuda) + ')') : '') + '</option>').join('');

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
      if (hasConcilUnit(it) && deudaVal > 0) {
        const diff = Number(it.monto || 0) - deudaVal;
        if (Math.abs(diff) <= 50) {
          diffHtml = '<span class="badge-pill">✓ Calza exacto con deuda</span>';
        } else if (diff < 0) {
          diffHtml = '<span class="badge-pill badge-warn">Abono parcial (faltan ' + fmtClp(Math.abs(diff)) + ')</span>';
        } else {
          diffHtml = '<span class="badge-pill badge-blue">Excede deuda (+' + fmtClp(diff) + ')</span>';
        }
      } else if (hasConcilUnit(it)) {
        diffHtml = '<span class="badge-pill badge-muted">Saldo vencido CF: $0</span>';
      }

      const candList = Array.isArray(it.candidatasMultiUnidad) && it.candidatasMultiUnidad.length > 0
        ? ('<div class="muted-text" style="font-size:0.73rem;color:#fca5a5;">Candidatas: ' + esc(it.candidatasMultiUnidad.join(' · ')) + '</div>')
        : '';

      const canSearchGmail = it.semaforo !== 'DUPLICADO' && it.semaforo !== 'IGNORAR';
      const gmailBtn = canSearchGmail
        ? '<button type="button" class="btn-ghost btn-sm" style="margin-top:4px;padding:3px 7px;font-size:0.72rem;" data-gmail-idx="' + idx + '" title="Buscar comprobante en Gmail por monto y fecha">📧 Gmail</button>'
        : '';
      const wspBtn = canSearchGmail
        ? '<button type="button" class="btn-ghost btn-sm" style="margin-top:4px;margin-left:3px;padding:3px 7px;font-size:0.72rem;" data-wsp-idx="' + idx + '" title="Buscar comprobantes enviados al Bot WhatsApp">💬 WSP</button>'
        : '';
      const espInfo = (!it.isSplitChild && canSearchGmail) ? detectSpecialBankItem(gCur, it) : null;
      const espHtml = espInfo
        ? ('<div style="margin-top:3px;"><span class="badge-pill ' + (espInfo.tipo === 'MUDANZA' ? 'badge-mudanza' : 'badge-quincho') + '">' + esc(espInfo.label) + '</span> <button type="button" class="btn-ghost btn-sm" style="padding:2px 6px;font-size:0.69rem;" data-skip-esp="' + idx + '" title="Marcar como cobro extraordinario (no imputar como GC)">⚪ Ignorar</button></div>')
        : '';
      const splitBtn = (!it.isSplitChild && canSearchGmail)
        ? ('<button type="button" class="btn-ghost btn-sm" style="margin-top:4px;margin-left:3px;padding:3px 7px;font-size:0.72rem;" data-split-idx="' + idx + '" title="Dividir una transferencia entre 2 o más unidades">✂️ Dividir</button>')
        : (it.isSplitChild
          ? ('<div style="margin-top:3px;"><span class="badge-pill">✂️ Dividido</span> <button type="button" class="btn-ghost btn-sm" style="padding:2px 6px;font-size:0.69rem;" data-unsplit-idx="' + idx + '">↩️ Deshacer</button></div>')
          : '');
      const oneCfBtn = (canSearchGmail && hasConcilUnit(it))
        ? ('<button type="button" class="btn-ghost btn-sm" style="margin-top:4px;margin-left:3px;padding:3px 7px;font-size:0.72rem;" data-one-cf="' + idx + '" title="Digitar o cargar este pago 1 a 1 en ComunidadFeliz">⬆️ 1 a 1 CF</button>')
        : '';
      const curatedTag = it.manualCurated ? '<div style="margin-top:3px;"><span class="badge-pill">✓ Curado manual</span></div>' : '';
      let hintHtml = '';
      if (it.gmailHint) {
        const gh = it.gmailHint;
        const gQuickKey = gh.suggestedUnitKey || (gh.suggestedPropertyId ? String(gh.suggestedPropertyId) : (gh.suggestedUnidad ? ('UNIT:' + gh.suggestedUnidad) : ''));
        const quickBtn = (gQuickKey && gh.suggestedUnidad)
          ? ('<button type="button" class="btn-emerald btn-sm" style="margin-top:4px;padding:3px 8px;font-size:0.72rem;" data-gquick-idx="' + idx + '" data-gquick-key="' + esc(gQuickKey) + '">✓ Usar ' + esc(gh.suggestedUnidad) + ' (Gmail)</button> ')
          : '';
        const remEmailMatch = String(gh.remitente || '').match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
        const remEmail = remEmailMatch ? remEmailMatch[0] : '';
        const unitLbl = it.unidad || gh.suggestedUnidad || 'su unidad';
        const gObj = getCurrentGemelo();
        const edLabel = (gObj && gObj.nombre) ? gObj.nombre : 'Comunidad';
        const ackSubj = encodeURIComponent('[' + edLabel + '] Comprobante recibido y conciliado — Unidad ' + unitLbl);
        const ackBody = encodeURIComponent(
          'Estimado(a) residente / copropietario de la Unidad ' + unitLbl + ' (' + edLabel + '):\n\n' +
          'Confirmamos la recepción y conciliación de su transferencia por ' + fmtClp(it.monto) + ' (fecha bancaria ' + (it.fecha || '--') + ') en ComunidadFeliz.\n\n' +
          'Atentamente,\nAdministración GCO Gestión de Condominios'
        );
        const ackUrl = 'https://mail.google.com/mail/?view=cm&fs=1' + (remEmail ? ('&to=' + encodeURIComponent(remEmail)) : '') + '&su=' + ackSubj + '&body=' + ackBody;
        hintHtml =
          '<div class="gmail-hint-box">' +
            '<div><strong>📧 Pista Gmail (' + esc(gh.fecha) + '):</strong> ' + esc(gh.asunto || gh.snippet) + '</div>' +
            (gh.unidadesDetectadas && gh.unidadesDetectadas.length ? ('<div class="muted-text" style="font-size:0.71rem;">Unidades detectadas: ' + esc(gh.unidadesDetectadas.join(', ')) + '</div>') : '') +
            '<div style="margin-top:3px;">' + quickBtn + '<a href="' + esc(gh.linkGmail) + '" target="_blank" rel="noopener noreferrer" style="color:#38BDF8;">Ver correo ↗</a> <a href="' + esc(ackUrl) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm" style="margin-left:4px;padding:2px 7px;font-size:0.71rem;">✉️ Acuse Recibo ↗</a></div>' +
          '</div>';
      }
      if (it.wspHint) {
        const wh = it.wspHint;
        const wQuickBtn = (wh.suggestedUnitKey && wh.suggestedUnidad)
          ? ('<button type="button" class="btn-emerald btn-sm" style="margin-top:4px;padding:3px 8px;font-size:0.72rem;" data-wquick-idx="' + idx + '" data-wquick-key="' + esc(wh.suggestedUnitKey) + '">✓ Usar ' + esc(wh.suggestedUnidad) + ' (WSP)</button> ')
          : '';
        hintHtml +=
          '<div class="wsp-hint-box">' +
            '<div><strong>💬 Comprobante Bot WSP (' + esc(wh.fecha || '--') + '):</strong> ' + esc(wh.name || '') + (wh.unidadDetectada ? (' · Unid. <strong>' + esc(wh.unidadDetectada) + '</strong>') : '') + '</div>' +
            '<div style="margin-top:3px;">' + wQuickBtn + (wh.url ? '<a href="' + esc(wh.url) + '" target="_blank" rel="noopener noreferrer" style="color:#6EE7B7;">Ver comprobante WSP ↗</a>' : '') + '</div>' +
          '</div>';
      }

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
            hintHtml +
          '</td>' +
          '<td><span class="badge-pill ' + bCls + '">' + esc(iconLbl) + '</span>' + curatedTag + espHtml + ((gmailBtn || wspBtn || splitBtn || oneCfBtn) ? ('<div>' + gmailBtn + wspBtn + splitBtn + oneCfBtn + '</div>') : '') + '</td>' +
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
      const curKey = getItemConcilUnitKey(items[i]);
      if (curKey) sel.value = curKey;
      sel.onchange = () => {
        const foundU = findConcilUnitByKey(sel.value);
        items[i].unitKey = foundU ? (foundU.unitKey || getConcilUnitKey(foundU)) : '';
        items[i].propertyId = foundU ? (foundU.propertyId || null) : null;
        items[i].unidad = foundU ? foundU.unidad : '';
        items[i].deudaUnidad = foundU ? Number(foundU.deuda || 0) : 0;
        items[i].manualCurated = Boolean(foundU);
        items[i].checked = Boolean(foundU);
        renderConciliacionBandeja();
      };
    });
    wrap.querySelectorAll('[data-gmail-idx]').forEach((btn) => {
      btn.onclick = () => {
        openGmailSearchModal(gCur, Number(btn.getAttribute('data-gmail-idx')));
      };
    });
    wrap.querySelectorAll('[data-wsp-idx]').forEach((btn) => {
      btn.onclick = () => {
        openWspVouchersModal(gCur, Number(btn.getAttribute('data-wsp-idx')));
      };
    });
    wrap.querySelectorAll('[data-split-idx]').forEach((btn) => {
      btn.onclick = () => openMultiUnitSplitModal(Number(btn.getAttribute('data-split-idx')));
    });
    wrap.querySelectorAll('[data-one-cf]').forEach((btn) => {
      btn.onclick = () => openSinglePaymentCfModal(Number(btn.getAttribute('data-one-cf')));
    });
    wrap.querySelectorAll('[data-unsplit-idx]').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.getAttribute('data-unsplit-idx'));
        const item = items[idx];
        if (!item || !item.splitGroupId || !item.splitOriginal) return;
        const firstIdx = items.findIndex((x) => x.splitGroupId === item.splitGroupId);
        const origRec = item.splitOriginal;
        const kept = items.filter((x) => x.splitGroupId !== item.splitGroupId);
        kept.splice(firstIdx >= 0 ? firstIdx : 0, 0, origRec);
        state.concilItems = kept;
        renderConciliacionBandeja();
      };
    });
    wrap.querySelectorAll('[data-skip-esp]').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.getAttribute('data-skip-esp'));
        if (!items[idx]) return;
        items[idx].checked = false;
        items[idx].propertyId = null;
        items[idx].unitKey = '';
        items[idx].semaforo = 'IGNORAR';
        items[idx].motivo = 'Marcado como ingreso especial (Quincho / Mudanza) — excluido de GC';
        renderConciliacionBandeja();
      };
    });
    wrap.querySelectorAll('[data-gquick-idx]').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.getAttribute('data-gquick-idx'));
        const uKey = btn.getAttribute('data-gquick-key') || '';
        const foundU = findConcilUnitByKey(uKey);
        if (!foundU || !items[idx]) return;
        items[idx].unitKey = foundU.unitKey || getConcilUnitKey(foundU);
        items[idx].propertyId = foundU.propertyId || null;
        items[idx].unidad = foundU.unidad;
        items[idx].deudaUnidad = Number(foundU.deuda || 0);
        items[idx].manualCurated = true;
        items[idx].checked = true;
        items[idx].motivo = 'Confirmado manualmente vía pista automática Gmail';
        renderConciliacionBandeja();
      };
    });
    wrap.querySelectorAll('[data-wquick-idx]').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.getAttribute('data-wquick-idx'));
        const uKey = btn.getAttribute('data-wquick-key') || '';
        const foundU = findConcilUnitByKey(uKey);
        if (!foundU || !items[idx]) return;
        items[idx].unitKey = foundU.unitKey || getConcilUnitKey(foundU);
        items[idx].propertyId = foundU.propertyId || null;
        items[idx].unidad = foundU.unidad;
        items[idx].deudaUnidad = Number(foundU.deuda || 0);
        items[idx].manualCurated = true;
        items[idx].checked = true;
        items[idx].motivo = 'Confirmado manualmente vía comprobante Bot WhatsApp';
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
        if (chk.checked && !hasConcilUnit(items[i])) {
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
        (f.escrituraAsamblea ? '<div class="kv-item"><span>Escritura Pública Asamblea</span>' + esc(f.escrituraAsamblea) + '</div>' : '') +
      '</div>' +
      (f.regimenMultas
        ? '<h3 style="margin:14px 0 6px;font-size:0.92rem;">⚖️ Régimen de Infracciones y Multas</h3><div class="ops-list" style="max-height:240px;">' +
            '<div class="ops-row"><strong>Vigencia:</strong> ' + esc(f.regimenMultas.vigencia || '--') + '</div>' +
            '<div class="ops-row"><strong>Leves:</strong> ' + esc(f.regimenMultas.leves || '--') + '</div>' +
            '<div class="ops-row"><strong>Graves:</strong> ' + esc(f.regimenMultas.graves || '--') + '</div>' +
            '<div class="ops-row"><strong>Gravísimas:</strong> ' + esc(f.regimenMultas.gravisimas || '--') + '</div>' +
            '<div class="ops-row"><strong>Reincidencia:</strong> ' + esc(f.regimenMultas.reincidencia || '--') + '</div>' +
            (f.regimenMultas.especialesRC ? '<div class="ops-row"><strong>Especiales RC:</strong> ' + esc(f.regimenMultas.especialesRC) + '</div>' : '') +
            '<div class="ops-row"><strong>Procedimiento:</strong> ' + esc(f.regimenMultas.procedimiento || '--') + '</div>' +
          '</div>'
        : '') +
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
    renderSiniestrosList();
    renderContratosList(g);
  }

  function getDefaultContractsForBuilding(edId) {
    const id = String(edId || '').toUpperCase();
    if (id === 'AP-8492K') {
      return [
        { id: 'CT-AP-POL', servicio: 'Póliza Espacios Comunes', proveedor: 'Renta Nacional (1652442-1)', montoMensual: '12,07 UF/cuota', fechaTermino: '2027-07-28', preavisoDias: 60, estado: 'Vigente' },
        { id: 'CT-AP-GAS', servicio: 'Sello Verde Gas (TA/TB)', proveedor: 'Protekgas (1735200 / 1735220)', montoMensual: 'Fondo $1.5M', fechaTermino: '2027-09-17', preavisoDias: 150, estado: 'Vigente' },
        { id: 'CT-AP-SEG', servicio: 'Seguro Vida Guardias', proveedor: 'Seguro Colectivo Guardias', montoMensual: 'Anual', fechaTermino: '2027-10-13', preavisoDias: 45, estado: 'Vigente' },
        { id: 'CT-AP-ASC', servicio: 'Mantención 4 Ascensores', proveedor: 'JGR Ascensores (Cert. DOM oct-2026)', montoMensual: 'Mensual', fechaTermino: '2028-10-24', preavisoDias: 90, estado: 'Vigente' },
      ];
    }
    if (id === 'SC-3910M') {
      return [
        { id: 'CT-MM-GCO', servicio: 'Administración GCO', proveedor: 'GCO Limitada', montoMensual: '$550.000/mes', fechaTermino: '2027-07-31', preavisoDias: 60, estado: 'Vigente' },
        { id: 'CT-MM-POL', servicio: 'Póliza Espacios Comunes', proveedor: 'Renta Nacional (1660180-1)', montoMensual: 'UF 91,86/año', fechaTermino: '2027-07-31', preavisoDias: 60, estado: 'Vigente' },
        { id: 'CT-MM-EXT', servicio: 'Mantención Extintores', proveedor: 'Proveedor anual jul-2026', montoMensual: 'Anual', fechaTermino: '2027-07-31', preavisoDias: 45, estado: 'Vigente' },
        { id: 'CT-MM-GAS', servicio: 'Sello Verde Gas SEC', proveedor: 'AB Ingeniería (VG-126831)', montoMensual: 'Aprobado', fechaTermino: '2028-12-22', preavisoDias: 155, estado: 'Vigente' },
      ];
    }
    if (id === 'VP-1764C') {
      return [
        { id: 'CT-VP-GCO', servicio: 'Administración GCO', proveedor: 'GCO Limitada', montoMensual: '$600.000/mes', fechaTermino: '2028-01-01', preavisoDias: 30, estado: 'Vigente' },
        { id: 'CT-VP-HDI', servicio: 'Póliza Multirriesgo + D&O (UF 120.000)', proveedor: 'HDI Seguros (1-000000259325)', montoMensual: '134,08 UF/año', fechaTermino: '2027-07-24', preavisoDias: 45, estado: 'Vigente' },
        { id: 'CT-VP-ASC', servicio: 'Mantención 2 Ascensores Fuji', proveedor: 'Setmagen Fuji Elevators SpA', montoMensual: 'UF 12 + IVA/mes', fechaTermino: '2028-11-01', preavisoDias: 30, estado: 'Por revisar' },
        { id: 'CT-VP-GAS', servicio: 'Certificación Gas D.S. 66', proveedor: 'SIMETEC SUR LTDA (CIIGE 1841426)', montoMensual: '2ª visita 05/01/2027', fechaTermino: '2027-01-31', preavisoDias: 15, estado: 'Por revisar' },
        { id: 'CT-VP-DES', servicio: 'Desratización (20 est. bimestral)', proveedor: 'Ingenfor Ltda. (vs GEOVEC 3,80 UF+IVA/mes)', montoMensual: '$75.000 + IVA', fechaTermino: '2027-12-01', preavisoDias: 60, estado: 'Por revisar' },
        { id: 'CT-VP-PIS', servicio: 'Mantención Piscina Azotea P8', proveedor: 'Proveedor piscina (Egreso 45 dic-2026)', montoMensual: '$130.000/mes', fechaTermino: '2027-12-31', preavisoDias: 30, estado: 'Por revisar' },
        { id: 'CT-VP-KAST', servicio: 'Software Kastor / TCEL', proveedor: 'Kastor SpA', montoMensual: '~$49.354/mes', fechaTermino: '2027-12-31', preavisoDias: 30, estado: 'Vigente' },
      ];
    }
    if (id === 'DF-1142C') {
      return [
        { id: 'CT-DF-GCO', servicio: 'Administración GCO', proveedor: 'GCO Limitada', montoMensual: '$1.000.000/mes', fechaTermino: '2027-06-30', preavisoDias: 30, estado: 'Vigente' },
        { id: 'CT-DF-POL', servicio: 'Póliza Espacios Comunes (202.500 UF)', proveedor: 'MAPFRE (132-22-00012227)', montoMensual: '227,34 UF/año', fechaTermino: '2027-06-24', preavisoDias: 60, estado: 'Por revisar' },
        { id: 'CT-DF-ASC', servicio: 'Mantención 4 Ascensores Thyssenkrupp', proveedor: 'Ascensores Roca Ltda.', montoMensual: '$822.721/mes', fechaTermino: '2027-05-31', preavisoDias: 90, estado: 'Vigente' },
        { id: 'CT-DF-CALD', servicio: 'Mantención Sala de Calderas', proveedor: 'Hidroclima SpA', montoMensual: '$214.200/mes', fechaTermino: '2027-12-31', preavisoDias: 30, estado: 'Vigente' },
        { id: 'CT-DF-VEX', servicio: 'Mantención Equipos VEX (Olores)', proveedor: 'Hidroclima SpA', montoMensual: '$71.400/mes', fechaTermino: '2027-12-31', preavisoDias: 30, estado: 'Vigente' },
        { id: 'CT-DF-BMB', servicio: 'Inspección Sistema Hidroneumático', proveedor: 'Soc. Hidrobombas Industriales', montoMensual: '$83.300/mes', fechaTermino: '2027-12-31', preavisoDias: 30, estado: 'Vigente' },
        { id: 'CT-DF-SPIN', servicio: 'Lavandería Autoservicio SpinOK', proveedor: 'Comercial Cordillera SpA', montoMensual: '10% vta. neta + serv.', fechaTermino: '2028-10-26', preavisoDias: 60, estado: 'Vigente' },
        { id: 'CT-DF-KAST', servicio: 'Software Kastor / Conserjería', proveedor: 'Kastor SpA', montoMensual: '$74.031/mes', fechaTermino: '2027-12-31', preavisoDias: 30, estado: 'Vigente' },
      ];
    }
    return [];
  }

  function getContractsForGemelo(g) {
    if (!g) return [];
    const saved = g.emergenciasChecklist && Array.isArray(g.emergenciasChecklist.contratos);
    if (saved) return g.emergenciasChecklist.contratos;
    return getDefaultContractsForBuilding(g.edificioId);
  }

  function renderContratosList(g) {
    const wrap = $('contratos-list');
    if (!wrap || !g) return;
    const list = getContractsForGemelo(g);
    if (list.length === 0) {
      wrap.innerHTML = '<p class="muted-text">Sin contratos registrados. Pulsa "+ Agregar Contrato" para controlar términos y preavisos de 60–90 días.</p>';
      return;
    }
    wrap.innerHTML = list.map((ct, idx) => {
      const finIso = parseAnyDateIso(ct.fechaTermino);
      const dias = finIso ? diffDaysFromToday(finIso) : null;
      const pre = Number(ct.preavisoDias || 60);
      const preIso = finIso && pre > 0 ? addDaysToIso(finIso, -pre) : '';
      const diasPre = preIso ? diffDaysFromToday(preIso) : null;
      const isCrit = (dias !== null && dias < 0) || (diasPre !== null && diasPre < 0 && norm(ct.estado) !== 'terminado');
      const isWarn = !isCrit && ((dias !== null && dias <= pre) || (diasPre !== null && diasPre <= 30));
      const rowCls = isCrit ? 'contrato-crit' : (isWarn ? 'contrato-warn' : '');
      const bCls = isCrit ? 'badge-crit' : (isWarn ? 'badge-warn' : 'badge-pill');
      const tagTxt = norm(ct.estado) === 'terminado'
        ? 'Terminado'
        : (dias !== null && dias < 0 ? 'Vencido' : (diasPre !== null && diasPre <= 0 ? ('Preaviso activo · vence en ' + dias + 'd') : ('Preaviso: ' + (preIso || '--'))));
      return '<div class="contrato-row ' + rowCls + '">' +
        '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;">' +
          '<strong>' + esc(ct.servicio || 'Contrato') + '</strong>' +
          '<span class="badge-pill ' + bCls + '">' + esc(tagTxt) + '</span>' +
        '</div>' +
        '<div class="muted-text" style="font-size:0.78rem;margin:3px 0;">' + esc(ct.proveedor || '--') + (ct.montoMensual ? (' · ' + esc(ct.montoMensual)) : '') + ' · Término: <strong>' + esc(finIso || ct.fechaTermino || '--') + '</strong> (preaviso ' + pre + 'd)</div>' +
        '<div class="row-actions" style="justify-content:flex-end;gap:6px;margin-top:4px;">' +
          '<button type="button" class="btn-ghost btn-sm ct-del-btn" data-ct-idx="' + idx + '" style="padding:2px 7px;font-size:0.72rem;">✕ Quitar</button>' +
        '</div>' +
      '</div>';
    }).join('');
    wrap.querySelectorAll('.ct-del-btn').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.getAttribute('data-ct-idx'));
        if (!confirm('¿Eliminar este contrato del seguimiento?')) return;
        const next = getContractsForGemelo(g).slice();
        next.splice(idx, 1);
        if (!g.emergenciasChecklist) g.emergenciasChecklist = {};
        g.emergenciasChecklist.contratos = next;
        persistLocalGemelo(g);
        renderContratosList(g);
        renderCarteraSemaforo60s();
        syncCurrentToCloud();
      };
    });
  }

  function openAddContratoModal(g) {
    if (!g) return;
    openModal(
      '📑 Agregar Contrato / Preaviso — ' + esc(g.nombre || g.edificioId),
      '<form id="add-contrato-form" class="stack-form">' +
        '<label class="field"><span>Servicio / Tipo</span><input name="servicio" placeholder="Ej. Mantención Ascensores, Aseo, Seguridad" required></label>' +
        '<label class="field"><span>Proveedor / Referencia</span><input name="proveedor" placeholder="Ej. Empresa SpA · Contrato N° ..." required></label>' +
        '<div class="two-col-grid">' +
          '<label class="field"><span>Monto / Tarifa</span><input name="montoMensual" placeholder="Ej. $450.000/mes o 12 UF"></label>' +
          '<label class="field"><span>Estado</span><select name="estado"><option value="Vigente">Vigente</option><option value="Por revisar">Por revisar</option><option value="Terminado">Terminado</option></select></label>' +
          '<label class="field"><span>Fecha Término / Renovación</span><input name="fechaTermino" type="date" required></label>' +
          '<label class="field"><span>Días de Preaviso (60–90 típico)</span><input name="preavisoDias" type="number" min="0" max="365" value="60"></label>' +
        '</div>' +
        '<button type="submit" class="btn-emerald">Guardar Contrato</button>' +
      '</form>'
    );
    $('add-contrato-form').onsubmit = (ev) => {
      ev.preventDefault();
      const f = ev.target;
      const next = getContractsForGemelo(g).slice();
      next.push({
        id: 'CT-' + Date.now(),
        servicio: f.servicio.value.trim(),
        proveedor: f.proveedor.value.trim(),
        montoMensual: f.montoMensual.value.trim(),
        estado: f.estado.value,
        fechaTermino: f.fechaTermino.value,
        preavisoDias: Number(f.preavisoDias.value || 60),
      });
      if (!g.emergenciasChecklist) g.emergenciasChecklist = {};
      g.emergenciasChecklist.contratos = next;
      closeModal();
      persistLocalGemelo(g);
      renderContratosList(g);
      renderCarteraSemaforo60s();
      syncCurrentToCloud();
    };
  }

  function printTechnicalQrSheetA4(g) {
    if (!g) return;
    const edId = g.edificioId || 'GCO';
    const edName = g.nombre || edId;
    const isDF = String(edId).toUpperCase() === 'DF-1142C';
    const isVP = String(edId).toUpperCase() === 'VP-1764C';
    const zones = [
      { slug: 'conserjeria', name: 'Conserjería 24/7', desc: 'Libro novedades, rondas y contactos emergencia' },
      { slug: 'sala-bombas', name: 'Sala de Bombas y Estanques', desc: 'Check presión, fugas y sanitización anual' },
      { slug: 'generador', name: 'Grupo Electrógeno', desc: 'Nivel combustible, batería y prueba mensual' },
      { slug: 'tge-electrico', name: 'TGE / Sala Eléctrica', desc: 'Corte general · uso EPP dieléctrico' },
      { slug: 'ascensores', name: 'Ascensores / Sala Máquinas', desc: 'Mantenedor vigente y rescate de emergencia' },
      { slug: 'sala-basura', name: 'Sala de Basura / Shaft', desc: 'Llave ducha contra incendio y aseo' },
    ];
    if (isDF) zones.push({ slug: 'sala-calderas', name: 'Sala de Calderas (Gassur)', desc: 'Medidores agua caliente / calefacción Cl. 15ª' });
    if (isVP) {
      zones.push({ slug: 'piscina-quinchos-p8', name: 'Piscina Oeste & Quinchos 1/2 (P8)', desc: 'Azotea L5/A5 · prohibido mascotas en todo Piso 8' });
      zones.push({ slug: 'cooking-gym-s1', name: 'Cooking Center 1/2, Gym & Lavafull (S-1)', desc: 'Subterráneo -1 (A2/L2) · máx. 20 pers. · sin DJ' });
    }

    const snap = state.adminSnapshot || {};
    const comApp = (snap.comunidades || []).find((c) => norm(c.edificioId) === norm(edId)) || {};
    const emergTxt = comApp.contactosEmergencia || 'SAMU 131 · Bomberos 132 · Carabineros 133 · PDI 134';

    const win = window.open('', '_blank', 'width=980,height=740');
    if (!win) { alert('Permite ventanas emergentes para imprimir las etiquetas QR.'); return; }

    const cardsHtml = zones.map((z, i) => {
      const url = 'https://gcoadmin.cl/app/?edificio=' + encodeURIComponent(edId) + '&zona=' + encodeURIComponent(z.slug);
      return '<div class="qr-card">' +
        '<div class="qr-eyebrow">' + esc(edName) + ' · ' + esc(edId) + '</div>' +
        '<h3>' + esc(z.name) + '</h3>' +
        '<div class="qr-box" id="qr-slot-' + i + '" data-url="' + esc(url) + '"></div>' +
        '<p class="qr-desc">' + esc(z.desc) + '</p>' +
        '<div class="qr-emerg">' + esc(emergTxt.slice(0, 120)) + '</div>' +
        '<div class="qr-url">' + esc(url) + '</div>' +
      '</div>';
    }).join('');

    win.document.write(
      '<!DOCTYPE html><html lang="es-CL"><head><meta charset="utf-8"><title>Etiquetas QR Salas Técnicas — ' + esc(edName) + '</title>' +
      '<style>' +
        'body{font-family:Inter,Arial,sans-serif;margin:0;padding:18px;background:#F1F5F9;color:#0F172A;}' +
        '.bar{max-width:920px;margin:0 auto 12px;display:flex;justify-content:space-between;align-items:center;}' +
        '.btn{background:#163A2B;color:#fff;border:none;padding:10px 16px;border-radius:8px;font-weight:700;cursor:pointer;}' +
        '.grid{max-width:920px;margin:0 auto;display:grid;grid-template-columns:repeat(2,1fr);gap:14px;}' +
        '.qr-card{background:#fff;border:2px dashed #163A2B;border-radius:12px;padding:14px;text-align:center;page-break-inside:avoid;}' +
        '.qr-eyebrow{font-size:10px;font-weight:700;text-transform:uppercase;color:#2E7D32;letter-spacing:.05em;}' +
        '.qr-card h3{margin:4px 0 10px;font-size:16px;color:#0B1A13;}' +
        '.qr-box{display:flex;justify-content:center;align-items:center;min-height:132px;margin-bottom:8px;}' +
        '.qr-desc{font-size:11px;color:#334155;margin:4px 0;}' +
        '.qr-emerg{font-size:9.5px;color:#991B1B;background:#FEF2F2;padding:4px 6px;border-radius:5px;margin-top:6px;}' +
        '.qr-url{font-size:8.5px;color:#64748B;margin-top:6px;word-break:break-all;}' +
        '@media print{body{background:#fff;padding:6px;}.bar{display:none!important;}}' +
      '</style></head><body>' +
      '<div class="bar"><strong>🏷️ Etiquetas QR Recortables — ' + esc(edName) + '</strong><button class="btn" onclick="window.print()">🖨️ Imprimir Lámina A4</button></div>' +
      '<div class="grid">' + cardsHtml + '</div>' +
      '<script src="' + window.location.origin + '/app/qrcode.min.js"><\/script>' +
      '<script>window.addEventListener("load",function(){document.querySelectorAll(".qr-box").forEach(function(el){var u=el.getAttribute("data-url");if(window.QRCode){new window.QRCode(el,{text:u,width:128,height:128,correctLevel:window.QRCode.CorrectLevel.M});}else{el.innerHTML="<div style=\\"font-size:10px;padding:12px;border:1px solid #cbd5e1;\\">QR disponible en línea:<br>"+u+"</div>";}});});<\/script>' +
      '</body></html>'
    );
    win.document.close();
  }

  async function openWspVouchersModal(g, idx) {
    const it = (state.concilItems || [])[idx];
    if (!it || !g) return;
    openModal(
      '💬 Comprobantes WhatsApp (Bot) — ' + fmtClp(it.monto) + ' (' + it.fecha + ')',
      '<p class="muted-text">Consultando carpeta <code>Comprobantes GCO WhatsApp</code> en Google Drive para <strong>' + esc(g.nombre) + '</strong>...</p>'
    );
    try {
      const res = await apiPost({
        action: 'botSearchVouchers',
        token: state.token,
        edificioId: g.edificioId,
        unidad: it.unidad || '',
        dias: 90,
      });
      if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo leer comprobantes WhatsApp.');
      const vouchers = res.vouchers || [];
      const matchUnit = (code) => {
        const cNorm = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!cNorm) return null;
        return (state.concilUnits || []).find((u) => {
          const uNorm = String(u.unidad || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
          return uNorm === cNorm || uNorm.endsWith(cNorm) || cNorm.endsWith(uNorm);
        });
      };
      const renderList = (filterText) => {
        const ft = norm(filterText || '');
        const list = vouchers.filter((v) => !ft || norm(v.name + ' ' + v.folder + ' ' + v.unidadDetectada).indexOf(ft) !== -1);
        const bodyHtml = list.length === 0
          ? '<p class="muted-text">Sin comprobantes recientes que coincidan con el filtro.</p>'
          : list.map((v) => {
              const mu = matchUnit(v.unidadDetectada);
              return (
                '<div class="wsp-voucher-card">' +
                  '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;">' +
                    '<strong>📎 ' + esc(v.name) + '</strong>' +
                    '<span class="muted-text" style="font-size:0.76rem;">' + esc(v.fecha) + ' · ' + v.sizeKb + ' KB</span>' +
                  '</div>' +
                  '<div class="muted-text" style="font-size:0.75rem;margin:3px 0;">Carpeta: ' + esc(v.folder) + (v.unidadDetectada ? (' · Unidad detectada: <strong>' + esc(v.unidadDetectada) + '</strong>') : '') + '</div>' +
                  '<div class="row-actions" style="flex-wrap:wrap;gap:6px;margin-top:6px;">' +
                    (mu ? ('<button type="button" class="btn-emerald btn-sm wsp-assign-btn" data-ukey="' + esc(getConcilUnitKey(mu)) + '">✓ Asignar ' + esc(mu.unidad) + '</button>') : '') +
                    '<a href="' + esc(v.url) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">Ver archivo en Drive ↗</a>' +
                  '</div>' +
                '</div>'
              );
            }).join('');
        $('wsp-vouchers-list').innerHTML = bodyHtml;
        $('wsp-vouchers-list').querySelectorAll('.wsp-assign-btn').forEach((b) => {
          b.addEventListener('click', () => {
            const foundU = findConcilUnitByKey(b.getAttribute('data-ukey'));
            if (!foundU) return;
            it.unitKey = foundU.unitKey || getConcilUnitKey(foundU);
            it.propertyId = foundU.propertyId || null;
            it.unidad = foundU.unidad;
            it.deudaUnidad = Number(foundU.deuda || 0);
            it.manualCurated = true;
            it.checked = true;
            it.motivo = 'Confirmado manualmente vía comprobante Bot WhatsApp';
            closeModal();
            renderConciliacionBandeja();
          });
        });
      };

      $('modal-body').innerHTML =
        '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;margin-bottom:10px;">' +
          '<input type="search" id="wsp-voucher-filter" class="search-input" style="max-width:300px;margin:0;" placeholder="Filtrar por depto o archivo...">' +
          '<a href="' + esc(res.folderUrl || 'https://drive.google.com/drive/folders/1jXDWQk10XEyj72amvl0D7KurvFpUIGhC') + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">Abrir Carpeta Drive ↗</a>' +
        '</div>' +
        '<p class="muted-text" style="font-size:0.78rem;margin:0 0 8px;">Mostrando ' + vouchers.length + ' de ' + (res.totalFound || vouchers.length) + ' comprobantes (últimos 90 días).</p>' +
        '<div id="wsp-vouchers-list" style="max-height:420px;overflow-y:auto;"></div>';
      renderList('');
      $('wsp-voucher-filter').addEventListener('input', (ev) => renderList(ev.target.value));
    } catch (err) {
      $('modal-body').innerHTML = '<div class="alert-error">' + esc(err.message || 'Error consultando Drive.') + '</div>';
    }
  }

  async function loadBotBridgeSummary() {
    if (!state.backendSupportsIntranet || state.botBridgeLoading) return;
    state.botBridgeLoading = true;
    const btn = $('btn-bot-refresh');
    if (btn) { btn.disabled = true; btn.textContent = 'Actualizando...'; }
    try {
      const res = await apiPost({ action: 'botGetBridgeSummary', token: state.token });
      if (res && res.ok) {
        state.botBridge = res;
      } else {
        state.botBridge = { ok: false, error: (res && res.error) || 'No se pudo consultar el Bot.' };
      }
    } catch (err) {
      state.botBridge = { ok: false, error: err.message || 'Error de conexión.' };
    } finally {
      state.botBridgeLoading = false;
      if (btn) { btn.disabled = false; btn.textContent = '🔄 Actualizar Bot WSP'; }
      renderBotBridgePanel();
    }
  }

  function renderBotBridgePanel() {
    const kpiWrap = $('bot-bridge-kpis');
    const bodyWrap = $('bot-bridge-body');
    if (!kpiWrap || !bodyWrap) return;

    const bb = state.botBridge;
    if (!bb) {
      kpiWrap.innerHTML = '';
      bodyWrap.innerHTML = '<p class="muted-text">Pulsa <strong>🔄 Actualizar Bot WSP</strong> para leer tickets, avisos y antigüedad de deudas desde la planilla del Bot.</p>';
      return;
    }
    if (!bb.ok) {
      kpiWrap.innerHTML = '';
      bodyWrap.innerHTML = '<div class="alert-error">' + esc(bb.error || 'No se pudo conectar al Bot WhatsApp.') + '</div>';
      return;
    }

    const cnt = bb.countsByArea || {};
    const tickets = bb.ticketsAbiertos || [];
    const avisos = bb.avisosActivos || [];
    const deudas = bb.deudasAntiguedad || [];
    const ggcc = isGgccRole();

    kpiWrap.innerHTML = [
      { l: 'Tickets Bot Abiertos', v: tickets.length, s: 'OP ' + (cnt.OP || 0) + ' · GC ' + (cnt.GC || 0) + ' · CR ' + (cnt.CR || 0) + ' · AD ' + (cnt.AD || 0) },
      { l: 'Avisos Vigentes Bot', v: avisos.length, s: 'Activos en respuestas automáticas' },
      { l: 'Bandeja Deudas Drive', v: bb.bandejaPendingCount || 0, s: 'Archivos en Bandeja_Deudas_Bot' },
      { l: 'Última Lectura', v: (bb.updatedAt || '--').slice(11, 16) || 'OK', s: (bb.updatedAt || '').slice(0, 10) },
    ].map((k) => (
      '<div class="kpi-box"><div class="kpi-label">' + esc(k.l) + '</div><div class="kpi-val" style="font-size:1.3rem;">' + esc(k.v) + '</div><div class="kpi-sub">' + esc(k.s) + '</div></div>'
    )).join('');

    const deudasHtml = deudas.length === 0
      ? '<p class="muted-text">Sin datos en la pestaña Deudas del Bot.</p>'
      : '<div class="bot-deudas-grid">' + deudas.map((d) => {
          const semBadge = d.semaforo === 'ok'
            ? '<span class="badge-pill">🟢 ' + (d.diasAntiguedad !== null ? (d.diasAntiguedad + 'd') : 'Al día') + '</span>'
            : (d.semaforo === 'warn'
              ? '<span class="badge-pill badge-warn">🟡 ' + (d.diasAntiguedad !== null ? (d.diasAntiguedad + 'd') : 'Revisar') + '</span>'
              : '<span class="badge-pill badge-crit">🔴 ' + (d.diasAntiguedad !== null ? (d.diasAntiguedad + 'd') : 'Antiguo') + '</span>');
          const gMatch = state.gemelosById[d.edificioId];
          return (
            '<div class="bot-deuda-card sev-' + esc(d.semaforo) + '">' +
              '<div class="row-actions" style="justify-content:space-between;gap:6px;">' +
                '<strong>' + esc((gMatch && gMatch.nombre) || d.edificioBot) + '</strong>' +
                semBadge +
              '</div>' +
              '<div class="muted-text" style="font-size:0.75rem;">Corte: ' + esc(d.corteLabel) + '</div>' +
              '<div style="font-size:0.8rem;">' + d.unidades + ' unid. · <strong>' + d.morosas + ' morosas</strong> (' + fmtClp(d.totalDeuda) + ')</div>' +
              (gMatch ? ('<button type="button" class="btn-emerald btn-sm" data-bot-sync-deudas="' + esc(d.edificioId) + '">🔄 Sincronizar a Intranet</button>') : '') +
            '</div>'
          );
        }).join('') + '</div>';

    const ticketsHtml = tickets.length === 0
      ? '<p class="muted-text">✅ Sin tickets abiertos en el Bot WhatsApp.</p>'
      : tickets.slice(0, 18).map((t) => {
          const canConvert = !ggcc && t.edificioId && (t.prefijo === 'OP' || t.prefijo === 'CR' || t.area === 'operaciones' || t.area === 'critica');
          return (
            '<div class="bot-ticket-card pref-' + esc(t.prefijo || 'AD') + '">' +
              '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;gap:6px;">' +
                '<div><strong>#' + esc(t.id) + '</strong> · <span class="badge-pill badge-blue">' + esc(t.edificioRaw || t.edificioId || 's/e') + (t.unidad ? (' ' + esc(t.unidad)) : '') + '</span></div>' +
                '<span class="muted-text" style="font-size:0.74rem;">' + esc(t.fecha) + '</span>' +
              '</div>' +
              '<div style="font-size:0.82rem;color:#e2e8f0;">' + esc(t.detalle.slice(0, 220)) + '</div>' +
              '<div class="row-actions" style="flex-wrap:wrap;gap:5px;margin-top:3px;">' +
                '<button type="button" class="btn-emerald btn-sm" style="padding:3px 8px;font-size:0.73rem;" data-bot-close="' + esc(t.id) + '">✓ Cerrar</button>' +
                (canConvert ? ('<button type="button" class="btn-ghost btn-sm" style="padding:3px 8px;font-size:0.73rem;" data-bot-to-app="' + esc(t.id) + '" data-bot-ed="' + esc(t.edificioId) + '">📲 Pasar a GCO App</button>') : '') +
                (t.linkWA ? ('<a href="' + esc(t.linkWA) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm" style="padding:3px 8px;font-size:0.73rem;">WA ↗</a>') : '') +
                (t.archivoDrive ? ('<a href="' + esc(t.archivoDrive) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm" style="padding:3px 8px;font-size:0.73rem;">Adjunto ↗</a>') : '') +
              '</div>' +
            '</div>'
          );
        }).join('');

    const avisosHtml = avisos.length === 0
      ? '<p class="muted-text">No hay avisos temporales activos en el Bot.</p>'
      : avisos.map((a) => (
          '<div class="bot-ticket-card pref-AD">' +
            '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;gap:6px;">' +
              '<strong>📢 ' + esc(a.edificioRaw) + ' / ' + esc(a.tema) + '</strong>' +
              '<span class="muted-text" style="font-size:0.72rem;">Hasta ' + esc(a.expira) + '</span>' +
            '</div>' +
            '<div style="font-size:0.8rem;">' + esc(a.mensaje) + '</div>' +
            (!ggcc ? ('<div style="margin-top:4px;"><button type="button" class="btn-ghost btn-sm" style="padding:2px 7px;font-size:0.71rem;" data-bot-del-aviso="' + a.rowIndex + '">🗑️ Dar de baja</button></div>') : '') +
          '</div>'
        )).join('');

    bodyWrap.innerHTML =
      '<div style="font-size:0.8rem;font-weight:700;margin-bottom:6px;color:var(--emerald);">📊 Antigüedad de Deudas en Bot WhatsApp</div>' +
      deudasHtml +
      '<div class="bot-split-grid">' +
        '<div><div style="font-size:0.8rem;font-weight:700;margin-bottom:6px;color:#fff;">🎫 Tickets Abiertos (' + tickets.length + ')</div><div style="max-height:310px;overflow-y:auto;">' + ticketsHtml + '</div></div>' +
        '<div><div style="font-size:0.8rem;font-weight:700;margin-bottom:6px;color:#fff;">📢 Avisos Activos en Bot (' + avisos.length + ')</div><div style="max-height:310px;overflow-y:auto;">' + avisosHtml + '</div></div>' +
      '</div>';

    bodyWrap.querySelectorAll('[data-bot-sync-deudas]').forEach((b) => {
      b.addEventListener('click', async () => {
        const eid = b.getAttribute('data-bot-sync-deudas');
        b.disabled = true;
        b.textContent = 'Sincronizando...';
        try {
          const res = await apiPost({ action: 'botSyncDeudasToGemelo', token: state.token, edificioId: eid, replaceDeudasExcel: true });
          if (!res || !res.ok) throw new Error((res && res.error) || 'Error sincronizando deudas.');
          if (res.gemelo) state.gemelosById[eid] = res.gemelo;
          alert(res.message);
          renderCartera();
          if (state.selectedId === eid) renderAllBuildingTabs();
        } catch (err) {
          alert('Error: ' + err.message);
        } finally {
          b.disabled = false;
          b.textContent = '🔄 Sincronizar a Intranet';
        }
      });
    });

    bodyWrap.querySelectorAll('[data-bot-close]').forEach((b) => {
      b.addEventListener('click', async () => {
        const tid = b.getAttribute('data-bot-close');
        if (!confirm('¿Marcar ticket Bot #' + tid + ' como Cerrado?')) return;
        b.disabled = true;
        try {
          const res = await apiPost({ action: 'botCloseTicket', token: state.token, ticketId: tid });
          if (!res || !res.ok) throw new Error((res && res.error) || 'Error cerrando ticket.');
          await loadBotBridgeSummary();
        } catch (err) {
          alert('Error: ' + err.message);
          b.disabled = false;
        }
      });
    });

    bodyWrap.querySelectorAll('[data-bot-to-app]').forEach((b) => {
      b.addEventListener('click', async () => {
        const tid = b.getAttribute('data-bot-to-app');
        const eid = b.getAttribute('data-bot-ed');
        b.disabled = true;
        try {
          const res = await apiPost({ action: 'botConvertTicketToApp', token: state.token, ticketId: tid, edificioId: eid });
          if (!res || !res.ok) throw new Error((res && res.error) || 'Error creando ticket en GCO App.');
          alert(res.message);
          await loadAllData();
        } catch (err) {
          alert('Error: ' + err.message);
          b.disabled = false;
        }
      });
    });

    bodyWrap.querySelectorAll('[data-bot-del-aviso]').forEach((b) => {
      b.addEventListener('click', async () => {
        const rIdx = Number(b.getAttribute('data-bot-del-aviso'));
        if (!confirm('¿Dar de baja este aviso activo en Bot WhatsApp?')) return;
        b.disabled = true;
        try {
          const res = await apiPost({ action: 'botDeleteAviso', token: state.token, rowIndex: rIdx });
          if (!res || !res.ok) throw new Error((res && res.error) || 'Error bajando aviso.');
          await loadBotBridgeSummary();
        } catch (err) {
          alert('Error: ' + err.message);
          b.disabled = false;
        }
      });
    });
  }

  function openPublishBotAvisoModal(g) {
    const comms = getCommunityList();
    const defEd = g ? g.edificioId : 'ALL';
    openModal(
      '📢 Publicar Aviso Temporal en Bot WhatsApp',
      '<p class="muted-text" style="margin-top:0;font-size:0.82rem;">Se escribe directo en la pestaña <code>Avisos</code> del Bot (0 cambios al Bot / Meta). Los residentes verán este aviso al consultar por el tema elegido.</p>' +
      '<form id="bot-aviso-form" class="stack-form">' +
        '<div class="two-col-grid">' +
          '<label class="field"><span>Comunidad</span><select name="edificioId">' +
            '<option value="ALL"' + (defEd === 'ALL' ? ' selected' : '') + '>Todas las comunidades</option>' +
            comms.map((c) => '<option value="' + esc(c.id) + '"' + (c.id === defEd ? ' selected' : '') + '>' + esc(c.gemelo.nombre || c.id) + '</option>').join('') +
          '</select></label>' +
          '<label class="field"><span>Tema del Bot</span><select name="tema">' +
            '<option value="agua">agua</option><option value="luz">luz</option><option value="ascensor">ascensor</option>' +
            '<option value="gas">gas</option><option value="porton">porton</option><option value="gasto comun">gasto comun</option>' +
            '<option value="mantencion">mantencion</option><option value="general">general</option>' +
          '</select></label>' +
        '</div>' +
        '<label class="field"><span>Vigencia (horas)</span><select name="horas"><option value="4">4 horas</option><option value="12" selected>12 horas</option><option value="24">24 horas</option><option value="48">48 horas</option><option value="72">72 horas</option><option value="168">7 días</option></select></label>' +
        '<label class="field"><span>Mensaje para residentes (máx. 600 car.)</span><textarea name="mensaje" rows="4" maxlength="600" required placeholder="Ej: Corte programado de agua potable mañana entre 09:00 y 13:00 hrs por lavado de estanques."></textarea></label>' +
        '<button type="submit" id="btn-bot-aviso-send" class="btn-emerald">📢 Publicar en Bot WSP</button>' +
      '</form>'
    );
    $('bot-aviso-form').onsubmit = async (ev) => {
      ev.preventDefault();
      const fm = ev.target;
      const sb = $('btn-bot-aviso-send');
      sb.disabled = true; sb.textContent = 'Publicando...';
      try {
        const res = await apiPost({
          action: 'botPublishAviso',
          token: state.token,
          edificioId: fm.edificioId.value,
          tema: fm.tema.value,
          horas: Number(fm.horas.value || 12),
          mensaje: fm.mensaje.value.trim(),
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Error publicando aviso.');
        closeModal();
        alert(res.message);
        await loadBotBridgeSummary();
      } catch (err) {
        alert('Error: ' + err.message);
        sb.disabled = false; sb.textContent = '📢 Publicar en Bot WSP';
      }
    };
  }

  async function openGmailSearchModal(g, idx) {
    const it = (state.concilItems || [])[idx];
    if (!it) return;
    openModal(
      'Buscar Comprobante en Gmail — ' + fmtClp(it.monto) + ' (' + it.fecha + ')',
      '<p class="muted-text">Buscando en tu bandeja de Gmail correos con el monto <strong>' + fmtClp(it.monto) + '</strong> o titular <strong>' + esc(it.titularBanco || it.glosa) + '</strong>...</p>'
    );
    try {
      const res = await apiPost({
        action: 'cfSearchPaymentEmails',
        token: state.token,
        monto: it.monto,
        fecha: it.fecha,
        glosa: it.glosa,
        rutDetectado: it.rutDetectado,
        titularBanco: it.titularBanco,
        edificioNombre: g ? g.nombre : '',
      });
      if (!res || !res.ok) {
        $('modal-body').innerHTML =
          '<div class="alert-error">' + esc((res && res.error) || 'No se pudo consultar Gmail.') + '</div>' +
          (res && res.needsGmailAuth ? '<p class="muted-text" style="margin-top:10px;">Abre el editor de Apps Script, selecciona la función <code>autorizarPermisosGCO</code> y haz clic en Ejecutar una única vez para aprobar lectura de Gmail.</p>' : '');
        return;
      }
      const emails = res.emails || [];
      if (emails.length === 0) {
        $('modal-body').innerHTML = '<p class="muted-text">' + esc(res.message || 'Sin coincidencias en Gmail.') + '</p><p class="muted-text" style="font-size:0.78rem;">Consulta ejecutada: <code>' + esc(res.queryUsed || '') + '</code></p>';
        return;
      }
      const matchUnitOption = (code) => {
        const cNorm = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        return (state.concilUnits || []).find((u) => {
          const uNorm = String(u.unidad || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
          return uNorm === cNorm || uNorm.endsWith(cNorm) || cNorm.endsWith(uNorm);
        });
      };

      $('modal-body').innerHTML =
        '<p class="muted-text" style="font-size:0.78rem;margin-top:0;">Búsqueda: <code>' + esc(res.queryUsed || '') + '</code></p>' +
        emails.map((em) => {
          const unitBtns = (em.unidadesDetectadas || []).map((code) => {
            const match = matchUnitOption(code);
            if (!match) return '<span class="badge-pill badge-muted">Detectado: ' + esc(code) + '</span>';
            return '<button type="button" class="btn-emerald btn-sm gmail-assign-btn" data-ukey="' + esc(getConcilUnitKey(match)) + '">✓ Asignar ' + esc(match.unidad) + '</button>';
          }).join(' ');
          return (
            '<div class="gmail-mail-card">' +
              '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;">' +
                '<strong>' + esc(em.asunto || '(Sin asunto)') + '</strong>' +
                '<span class="muted-text" style="font-size:0.76rem;">' + esc(em.fecha) + '</span>' +
              '</div>' +
              '<div class="muted-text" style="font-size:0.78rem;margin:3px 0;">De: ' + esc(em.remitente) + '</div>' +
              '<p style="margin:6px 0;font-size:0.83rem;">' + esc(em.snippet) + '</p>' +
              (em.adjuntos && em.adjuntos.length ? '<div class="muted-text" style="font-size:0.76rem;margin-bottom:6px;">📎 Adjuntos: ' + esc(em.adjuntos.join(', ')) + '</div>' : '') +
              '<div class="row-actions" style="flex-wrap:wrap;gap:6px;">' +
                unitBtns +
                '<a href="' + esc(em.linkGmail) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">Abrir en Gmail ↗</a>' +
              '</div>' +
            '</div>'
          );
        }).join('');

      $('modal-body').querySelectorAll('.gmail-assign-btn').forEach((b) => {
        b.addEventListener('click', () => {
          const foundU = findConcilUnitByKey(b.getAttribute('data-ukey'));
          if (!foundU) return;
          it.unitKey = foundU.unitKey || getConcilUnitKey(foundU);
          it.propertyId = foundU.propertyId || null;
          it.unidad = foundU.unidad;
          it.deudaUnidad = Number(foundU.deuda || 0);
          it.manualCurated = true;
          it.checked = true;
          it.motivo = 'Confirmado manualmente vía comprobante Gmail';
          closeModal();
          renderConciliacionBandeja();
        });
      });
    } catch (err) {
      $('modal-body').innerHTML = '<div class="alert-error">Error consultando Gmail: ' + esc(err.message) + '</div>';
    }
  }

  function renderSiniestrosList() {
    const g = getCurrentGemelo();
    const wrap = $('siniestros-list');
    if (!g || !wrap) return;
    if (!g.segurosGarantias) g.segurosGarantias = {};
    const list = Array.isArray(g.segurosGarantias.siniestros) ? g.segurosGarantias.siniestros : [];
    if (list.length === 0) {
      wrap.innerHTML = '<p class="muted-text">No hay siniestros ni reclamos de garantía LGUC registrados todavía.</p>';
      return;
    }
    wrap.innerHTML = list.map((s, idx) => {
      const stNorm = norm(s.estado);
      const bCls = stNorm.indexOf('cerrad') !== -1 ? 'badge-pill' : (stNorm.indexOf('reclam') !== -1 || stNorm.indexOf('abiert') !== -1 ? 'badge-warn' : 'badge-blue');
      return (
        '<div class="ops-row">' +
          '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;">' +
            '<div><span class="badge-pill ' + bCls + '">' + esc(s.tipo || 'Caso') + '</span> <strong>' + esc(s.titulo) + '</strong></div>' +
            '<select class="select-quick sin-status-sel" data-sidx="' + idx + '" style="min-width:170px;padding:4px 8px;font-size:0.76rem;">' +
              ['Abierto', 'En preparación reclamo formal', 'En gestión', 'Liquidación', 'Cerrado'].map((st) => '<option value="' + esc(st) + '"' + (s.estado === st ? ' selected' : '') + '>' + esc(st) + '</option>').join('') +
            '</select>' +
          '</div>' +
          '<p style="margin:6px 0 4px;font-size:0.82rem;">' + esc(s.detalle || '') + '</p>' +
          '<div class="row-actions" style="justify-content:space-between;font-size:0.75rem;color:var(--text-muted);">' +
            '<span>Aviso: ' + esc(s.fechaAviso || '--') + ' · Plazo legal: ' + esc(s.plazoLegal || '--') + ' · Contraparte: ' + esc(s.contraparte || '--') + '</span>' +
            '<button type="button" class="btn-ghost btn-sm sin-del-btn" data-sidx="' + idx + '">🗑️</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    wrap.querySelectorAll('.sin-status-sel').forEach((sel) => {
      sel.addEventListener('change', () => {
        list[Number(sel.getAttribute('data-sidx'))].estado = sel.value;
        persistLocalGemelo(g);
        renderTabAsamblea();
        syncCurrentToCloud();
      });
    });
    wrap.querySelectorAll('.sin-del-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!confirm('¿Eliminar este caso del tracker?')) return;
        list.splice(Number(btn.getAttribute('data-sidx')), 1);
        persistLocalGemelo(g);
        renderSiniestrosList();
        renderTabAsamblea();
        syncCurrentToCloud();
      });
    });
  }

  function openEquipmentContractModal(g, eq) {
    if (!g) return;
    if (!g.fichaLegal) g.fichaLegal = {};
    if (!g.fichaLegal.contratosEquipos) g.fichaLegal.contratosEquipos = {};
    const cur = g.fichaLegal.contratosEquipos[eq.equipoId] || {};
    const sem = eq.semaforo || {};
    const snap = state.adminSnapshot || {};
    const docs = (snap.documentos || []).filter((d) => norm(d.edificioId) === norm(g.edificioId));

    openModal(
      'Ficha Contractual e Instalación — ' + eq.nombre,
      '<div class="kpi-strip">' +
        '<div class="kpi-box"><div class="kpi-label">Mantenedor Actual</div><div class="kpi-val" style="font-size:1.05rem;">' + esc(eq.empresa || '--') + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Estado GCO App</div><div class="kpi-val" style="font-size:1.05rem;">' + esc(sem.etiquetaCorta || '--') + '</div><div class="kpi-sub">Próx. visita: ' + esc(sem.proximaVisita || '--') + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Tarifa Mensual</div><div class="kpi-val" style="font-size:1.05rem;">' + esc(cur.tarifaMensual || '--') + '</div></div>' +
      '</div>' +
      '<form id="eq-contract-form" class="stack-form">' +
        '<div class="two-col-grid">' +
          '<label class="field"><span>N° Contrato / Referencia</span><input name="numeroContrato" value="' + esc(cur.numeroContrato || '') + '" placeholder="Ej. CT-544-2026"></label>' +
          '<label class="field"><span>Tarifa Mensual (UF o CLP)</span><input name="tarifaMensual" value="' + esc(cur.tarifaMensual || '') + '" placeholder="Ej. 14,0 UF + IVA / $380.000"></label>' +
          '<label class="field"><span>Vigencia / Renovación</span><input name="vigencia" value="' + esc(cur.vigencia || '') + '" placeholder="Ej. Indefinido / Hasta 2027-09"></label>' +
          '<label class="field"><span>Periodicidad Pactada</span><input name="periodicidad" value="' + esc(cur.periodicidad || (eq.periodicidadDias ? (eq.periodicidadDias + ' días') : '')) + '"></label>' +
        '</div>' +
        '<label class="field"><span>URL PDF Contrato en Google Drive (opcional)</span><input name="linkContratoDrive" value="' + esc(cur.linkContratoDrive || '') + '" placeholder="https://drive.google.com/file/d/..."></label>' +
        '<label class="field"><span>Historial de Mantenedores / Alcance / Emergencias</span><textarea name="notas" rows="3">' + esc(cur.notas || '') + '</textarea></label>' +
        '<div class="row-actions" style="justify-content:space-between;">' +
          (cur.linkContratoDrive ? ('<a href="' + esc(cur.linkContratoDrive) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">📄 Abrir Contrato PDF ↗</a>') : '<span></span>') +
          '<button type="submit" class="btn-emerald">💾 Guardar Ficha Contractual</button>' +
        '</div>' +
      '</form>' +
      (docs.length ? '<h3 style="margin:14px 0 6px;font-size:0.9rem;">Documentos Normativos de la Comunidad</h3><div class="ops-list" style="max-height:150px;">' +
        docs.slice(0, 6).map((d) => '<div class="ops-row"><strong>' + esc(d.titulo) + '</strong> (' + esc(d.fechaVencimiento || '--') + ')' + (d.linkPdf ? (' <a href="' + esc(d.linkPdf) + '" target="_blank" rel="noopener noreferrer" style="color:var(--emerald);">PDF ↗</a>') : '') + '</div>').join('') +
      '</div>' : '')
    );

    $('eq-contract-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fm = ev.target;
      g.fichaLegal.contratosEquipos[eq.equipoId] = {
        numeroContrato: fm.numeroContrato.value.trim(),
        tarifaMensual: fm.tarifaMensual.value.trim(),
        vigencia: fm.vigencia.value.trim(),
        periodicidad: fm.periodicidad.value.trim(),
        linkContratoDrive: fm.linkContratoDrive.value.trim(),
        notas: fm.notas.value.trim(),
      };
      persistLocalGemelo(g);
      closeModal();
      renderTabOperacion();
      renderTabAsamblea();
      syncCurrentToCloud();
    });
  }

  /* ======================================================================
     PILOTO AUTOMÁTICO OPERATIVO: BRIEFING, WHATSAPP, COMUNICADOS, PDFS GMAIL, INFORME PDF
     ====================================================================== */
  async function openBriefingModal() {
    openModal(
      '☀️ Briefing Matinal Automático (08:00 AM L–V)',
      '<p class="muted-text">Consultando estado del trigger en Google Apps Script...</p>'
    );
    const renderStatus = async () => {
      try {
        const st = await apiPost({ action: 'getDailyBriefingStatus', token: state.token });
        if (!st || !st.ok) throw new Error((st && st.error) || 'No se pudo consultar el estado.');
        $('modal-body').innerHTML =
          '<div class="kpi-strip">' +
            '<div class="kpi-box"><div class="kpi-label">Estado del Trigger</div><div class="kpi-val" style="color:' + (st.enabled ? 'var(--emerald)' : 'var(--amber)') + ';">' + (st.enabled ? '✓ ACTIVO' : 'INACTIVO') + '</div><div class="kpi-sub">Lunes a Viernes · ~08:00 hrs</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Correo Destino</div><div class="kpi-val" style="font-size:1rem;">' + esc(st.recipient || '--') + '</div><div class="kpi-sub">Configurable en EMAIL_ALERTAS_ADMIN</div></div>' +
          '</div>' +
          '<p class="muted-text">Cada mañana hábil resume en 1 correo corto: equipos atrasados, documentos por vencer (≤20 días), cortes activos, tickets +48h, órdenes abiertas, checkpoints del mes y pulso GCO Control.</p>' +
          '<div class="row-actions" style="flex-wrap:wrap;gap:10px;margin-top:14px;">' +
            '<button type="button" id="btn-toggle-briefing" class="' + (st.enabled ? 'btn-ghost' : 'btn-emerald') + '">' + (st.enabled ? '⏸️ Desactivar Trigger 08:00' : '✅ Activar Trigger 08:00 AM') + '</button>' +
            '<button type="button" id="btn-send-briefing-now" class="btn-accent">📧 Enviar Briefing de Prueba Ahora</button>' +
          '</div>' +
          '<div id="briefing-res-msg" class="muted-text" style="margin-top:10px;font-size:0.84rem;"></div>';

        $('btn-toggle-briefing').addEventListener('click', async () => {
          const b = $('btn-toggle-briefing');
          b.disabled = true;
          try {
            const r = await apiPost({ action: 'setupDailyBriefingTrigger', token: state.token, enable: !st.enabled });
            if (!r || !r.ok) {
              alert('Error: ' + ((r && r.error) || 'No se pudo actualizar el trigger.'));
            } else {
              alert(r.message || 'Actualizado.');
              renderStatus();
            }
          } catch (err) {
            alert('Error: ' + err.message);
          } finally {
            if (b) b.disabled = false;
          }
        });
        $('btn-send-briefing-now').addEventListener('click', async () => {
          const b = $('btn-send-briefing-now');
          b.disabled = true;
          b.textContent = 'Enviando...';
          try {
            const r = await apiPost({ action: 'sendDailyBriefingNow', token: state.token });
            $('briefing-res-msg').textContent = (r && r.message) || (r && r.error) || 'Enviado.';
          } catch (sendErr) {
            $('briefing-res-msg').textContent = 'Error al enviar briefing: ' + (sendErr && sendErr.message ? sendErr.message : 'Fallo de red');
          } finally {
            b.disabled = false;
            b.textContent = '📧 Enviar Briefing de Prueba Ahora';
          }
        });
      } catch (err) {
        $('modal-body').innerHTML = '<div class="alert-error">' + esc(err.message) + '</div>';
      }
    };
    renderStatus();
  }

  function formatAiAnswerHtml(rawText) {
    const safe = esc(String(rawText || ''));
    const lines = safe.split(/\r?\n/);
    let inUl = false;
    const out = [];
    lines.forEach((ln) => {
      const t = ln.trim();
      const fmtInline = (s) => s
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');
      if (/^[-*•]\s+/.test(t)) {
        if (!inUl) { out.push('<ul>'); inUl = true; }
        out.push('<li>' + fmtInline(t.replace(/^[-*•]\s+/, '')) + '</li>');
      } else {
        if (inUl) { out.push('</ul>'); inUl = false; }
        if (t) out.push('<p style="margin:4px 0;">' + fmtInline(t) + '</p>');
      }
    });
    if (inUl) out.push('</ul>');
    return out.join('');
  }

  async function openAiKnowledgeModal(defaultGemelo) {
    if (!state.backendSupportsIntranet) {
      alert('Publica backend/Code.gs en Apps Script para activar Cerebro GCO IA.');
      return;
    }
    const coms = getCommunityList();
    const initialScope = (defaultGemelo && defaultGemelo.edificioId) ? defaultGemelo.edificioId : 'ALL';
    if (!state.aiChatHistory) state.aiChatHistory = {};

    const scopeOptions = '<option value="ALL"' + (initialScope === 'ALL' ? ' selected' : '') + '>🌐 Toda la Cartera (' + coms.length + ' comunidades)</option>' +
      coms.map((c) => '<option value="' + esc(c.edificioId) + '"' + (c.edificioId === initialScope ? ' selected' : '') + '>' + esc(c.nombre || c.edificioId) + ' (' + esc(c.edificioId) + ')</option>').join('');

    openModal(
      '🤖 Cerebro GCO IA — Asistente Documental',
      '<div class="ai-chat-toolbar">' +
        '<select id="ai-scope-select" style="flex:1;min-width:200px;">' + scopeOptions + '</select>' +
        '<span id="ai-kb-pill" class="badge-pill badge-muted">Consultando índice...</span>' +
        '<button type="button" id="btn-ai-index-docs" class="btn-ghost btn-sm" title="Lee y resume los documentos nuevos o modificados de Google Drive">🔄 Aprender docs de Drive</button>' +
      '</div>' +
      '<div class="ai-chips">' +
        '<button type="button" class="ai-chip" data-q="¿Qué dice el reglamento sobre mascotas, ruidos, horarios y multas?">📜 Reglamento y multas</button>' +
        '<button type="button" class="ai-chip" data-q="Resume la póliza de seguros vigente: coberturas, deducibles, cuotas pendientes y riesgos de garantía.">🛡️ Póliza y deducibles</button>' +
        '<button type="button" class="ai-chip" data-q="¿Cuáles son los principales riesgos técnicos, certificaciones vencidas y vencimientos próximos?">⚠️ Riesgos y vencimientos</button>' +
        '<button type="button" class="ai-chip" data-q="Resume los últimos acuerdos de asamblea/comité, cuentas bancarias oficiales y canales de pago.">🏛️ Acuerdos y cuentas</button>' +
      '</div>' +
      '<div id="ai-chat-box" class="ai-chat-box"></div>' +
      '<div class="ai-input-row">' +
        '<textarea id="ai-question-input" placeholder="Pregunta sobre reglamentos, pólizas, actas, vencimientos, acuerdos o cuentas..." rows="2"></textarea>' +
        '<button type="button" id="btn-ai-send" class="btn-emerald">Preguntar</button>' +
      '</div>' +
      '<p id="ai-index-msg" class="muted-text" style="margin:8px 0 0;font-size:0.76rem;"></p>'
    );

    const selScope = $('ai-scope-select');
    const pill = $('ai-kb-pill');
    const btnIndex = $('btn-ai-index-docs');
    const chatBox = $('ai-chat-box');
    const inpQ = $('ai-question-input');
    const btnSend = $('btn-ai-send');
    const msgEl = $('ai-index-msg');

    const renderChat = () => {
      const sc = selScope.value;
      const hist = state.aiChatHistory[sc] || [];
      if (!hist.length) {
        chatBox.innerHTML = '<div class="muted-text" style="font-size:0.82rem;margin:auto;text-align:center;max-width:440px;">Haz una consulta sobre <strong>' + esc(selScope.options[selScope.selectedIndex].text) + '</strong>.<br>Las respuestas citan únicamente los documentos aprendidos de Google Drive y los datos de tu Intranet.</div>';
        return;
      }
      chatBox.innerHTML = hist.map((m) => {
        if (m.role === 'user') return '<div class="ai-msg-user">' + esc(m.text) + '</div>';
        const srcHtml = Array.isArray(m.sources) && m.sources.length
          ? '<div class="ai-sources">' + m.sources.slice(0, 6).map((s) =>
              s.url
                ? ('<a class="ai-source-pill" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer" title="' + esc((s.edificioNombre ? s.edificioNombre + ' · ' : '') + (s.folder || '')) + '">📄 ' + esc(s.name) + '</a>')
                : ('<span class="ai-source-pill">📄 ' + esc(s.name) + '</span>')
            ).join('') + '</div>'
          : '';
        return '<div class="ai-msg-bot">' + formatAiAnswerHtml(m.text) + srcHtml + '</div>';
      }).join('');
      chatBox.scrollTop = chatBox.scrollHeight;
    };

    const loadKbStatus = async () => {
      const sc = selScope.value;
      pill.textContent = 'Consultando índice...';
      pill.className = 'badge-pill badge-muted';
      btnIndex.disabled = sc === 'ALL';
      try {
        const res = await apiPost({ action: 'aiKbStatus', token: state.token, edificioId: sc });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Sin respuesta');
        const idxCnt = Number(res.indexedCount || 0);
        const pendCnt = Number(res.pendingCount || 0);
        pill.textContent = '📚 ' + idxCnt + ' aprendidos · ' + pendCnt + ' pendientes';
        pill.className = idxCnt > 0 ? 'badge-pill' : 'badge-pill badge-warn';
      } catch (err) {
        pill.textContent = 'Error índice';
        msgEl.textContent = 'Aviso: ' + err.message;
      }
    };

    const askQuestion = async (forcedQ) => {
      const q = String(forcedQ !== undefined ? forcedQ : inpQ.value || '').trim();
      if (!q) return;
      const sc = selScope.value;
      if (!state.aiChatHistory[sc]) state.aiChatHistory[sc] = [];
      state.aiChatHistory[sc].push({ role: 'user', text: q });
      inpQ.value = '';
      renderChat();

      const waitDiv = document.createElement('div');
      waitDiv.className = 'ai-msg-bot muted-text';
      waitDiv.textContent = '⏳ Analizando documentos aprendidos y datos de la comunidad...';
      chatBox.appendChild(waitDiv);
      chatBox.scrollTop = chatBox.scrollHeight;

      btnSend.disabled = true;
      btnSend.textContent = '...';
      try {
        const res = await apiPost({
          action: 'aiAskCommunity',
          token: state.token,
          edificioId: sc,
          question: q,
          history: state.aiChatHistory[sc].slice(-5, -1),
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo obtener respuesta de IA.');
        state.aiChatHistory[sc].push({
          role: 'assistant',
          text: res.answer || '',
          sources: res.sources || [],
        });
        msgEl.textContent = 'Fuentes consultadas: ' + (res.usedDocsCount || 0) + ' de ' + (res.indexedCount || 0) + ' documento(s) aprendido(s).';
      } catch (err) {
        state.aiChatHistory[sc].push({
          role: 'assistant',
          text: '⚠️ Error consultando IA: ' + err.message,
          sources: [],
        });
      } finally {
        btnSend.disabled = false;
        btnSend.textContent = 'Preguntar';
        renderChat();
      }
    };

    btnIndex.addEventListener('click', async () => {
      const sc = selScope.value;
      if (sc === 'ALL') return;
      btnIndex.disabled = true;
      btnIndex.textContent = '⏳ Leyendo Drive...';
      msgEl.textContent = 'Extrayendo y resumiendo hasta 5 documentos prioritarios (Reglamentos, Pólizas, Actas)...';
      try {
        const res = await apiPost({ action: 'aiIndexCommunityDocs', token: state.token, edificioId: sc, maxBatch: 5 });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Error indexando documentos.');
        const names = (res.processedNames || []).join(', ');
        const errs = (res.errors || []).length ? (' · Avisos: ' + res.errors.join(' | ')) : '';
        msgEl.textContent = '✓ ' + (res.indexedNow || 0) + ' documento(s) aprendido(s)' + (names ? ': ' + names : '') + ' · Quedan ' + (res.pendingCount || 0) + ' pendientes.' + errs;
        await loadKbStatus();
      } catch (err) {
        msgEl.textContent = '⚠️ ' + err.message;
      } finally {
        btnIndex.disabled = selScope.value === 'ALL';
        btnIndex.textContent = '🔄 Aprender docs de Drive';
      }
    });

    selScope.addEventListener('change', () => {
      msgEl.textContent = '';
      renderChat();
      loadKbStatus();
    });
    btnSend.addEventListener('click', () => askQuestion());
    inpQ.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        askQuestion();
      }
    });
    document.querySelectorAll('.ai-chip').forEach((chip) => {
      chip.addEventListener('click', () => askQuestion(chip.getAttribute('data-q')));
    });

    renderChat();
    loadKbStatus();
  }

  async function openCloudBackupModal() {
    openModal(
      '☁️ Centro de Respaldos en la Nube (Celular y Notebook)',
      '<p class="muted-text">Consultando carpeta de respaldos en Google Drive y sincronización...</p>'
    );
    const loadBackups = async () => {
      try {
        const res = await apiPost({ action: 'listCloudBackups', token: state.token });
        if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo leer los respaldos en Drive.');
        const list = res.backups || [];
        $('modal-body').innerHTML =
          '<div class="kpi-strip">' +
            '<div class="kpi-box"><div class="kpi-label">Sincronización Vivo</div><div class="kpi-val" style="color:var(--emerald);font-size:1.1rem;">✓ Auto-Sync Activo</div><div class="kpi-sub">Cada cambio sube solo a Google Sheets</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Copia Diaria 03:00 AM</div><div class="kpi-val" style="color:' + (res.autoEnabled ? 'var(--emerald)' : 'var(--amber)') + ';font-size:1.1rem;">' + (res.autoEnabled ? '✓ ACTIVO' : 'INACTIVO') + '</div><div class="kpi-sub">Corre automático en servidores Google</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Respaldos en Drive</div><div class="kpi-val" style="font-size:1.1rem;">' + list.length + ' archivos</div><div class="kpi-sub">Copia Sheet + JSON (últimos 12 ciclos)</div></div>' +
          '</div>' +
          '<p class="muted-text" style="font-size:0.82rem;margin:6px 0 12px;">Todo lo que hagas en la oficina, tu notebook de la casa o tu celular (<strong>https://gcoadmin.cl/intranet/</strong>) queda guardado en tu Google Sheet maestro y respaldado en Google Drive.</p>' +
          '<div class="row-actions" style="flex-wrap:wrap;gap:8px;margin-bottom:14px;">' +
            '<button type="button" id="btn-run-cloud-backup" class="btn-emerald btn-sm">☁️ Crear Respaldo Completo Ahora</button>' +
            '<button type="button" id="btn-toggle-cloud-backup" class="' + (res.autoEnabled ? 'btn-ghost' : 'btn-accent') + ' btn-sm">' + (res.autoEnabled ? '⏸️ Pausar Respaldo 03:00 AM' : '⏰ Activar Respaldo Diario 03:00 AM') + '</button>' +
            (res.folderUrl ? ('<a href="' + esc(res.folderUrl) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">📁 Carpeta Drive ↗</a>') : '') +
            (res.masterSheetUrl ? ('<a href="' + esc(res.masterSheetUrl) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">📊 Google Sheet Maestro ↗</a>') : '') +
          '</div>' +
          '<div id="cloud-backup-feedback" class="muted-text" style="font-size:0.82rem;margin-bottom:10px;"></div>' +
          '<div class="ops-list" style="max-height:290px;">' +
            (list.length === 0
              ? '<p class="muted-text">Aún no hay respaldos en <strong>Respaldos_Automaticos_GCO</strong>. Pulsa "Crear Respaldo Completo Ahora".</p>'
              : list.map((b) => (
                  '<div class="cal-event-row">' +
                    '<div style="min-width:0;">' +
                      '<strong>' + esc(b.name) + '</strong>' +
                      '<div class="muted-text" style="font-size:0.75rem;">' + esc(b.updatedAt) + ' · ' + esc(b.sizeKb) + ' KB</div>' +
                    '</div>' +
                    '<div class="row-actions" style="gap:6px;">' +
                      '<a href="' + esc(b.url) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">Ver en Drive ↗</a>' +
                    '</div>' +
                  '</div>'
                )).join('')) +
          '</div>';

        const btnRun = $('btn-run-cloud-backup');
        if (btnRun) {
          btnRun.addEventListener('click', async () => {
            btnRun.disabled = true;
            btnRun.textContent = 'Respaldando en Drive...';
            try {
              const r = await apiPost({ action: 'createCloudBackup', token: state.token });
              if (!r || !r.ok) throw new Error((r && r.error) || 'No se pudo generar el respaldo.');
              await loadBackups();
              const fb = $('cloud-backup-feedback');
              if (fb) fb.textContent = '✓ ' + (r.message || 'Respaldo creado en Drive.');
            } catch (err) {
              const fb = $('cloud-backup-feedback');
              if (fb) fb.textContent = 'Error: ' + err.message;
            } finally {
              if (btnRun) { btnRun.disabled = false; btnRun.textContent = '☁️ Crear Respaldo Completo Ahora'; }
            }
          });
        }

        const btnTog = $('btn-toggle-cloud-backup');
        if (btnTog) {
          btnTog.addEventListener('click', async () => {
            btnTog.disabled = true;
            try {
              const r = await apiPost({ action: 'setupCloudBackupTrigger', token: state.token, enable: !res.autoEnabled });
              if (!r || !r.ok) throw new Error((r && r.error) || 'No se pudo configurar el trigger.');
              await loadBackups();
              const fb = $('cloud-backup-feedback');
              if (fb) fb.textContent = '✓ ' + (r.message || 'Programación actualizada.');
            } catch (err) {
              alert('Error: ' + err.message);
            } finally {
              if (btnTog) btnTog.disabled = false;
            }
          });
        }
      } catch (err) {
        $('modal-body').innerHTML = '<div class="alert-error">' + esc(err.message) + '</div>';
      }
    };
    loadBackups();
  }

  function buildWeeklyCommitteeSummaryText(g) {
    const snap = state.adminSnapshot || {};
    const sameEd = (x) => x && norm(x.edificioId) === norm(g.edificioId);
    const equipos = getEquiposForBuilding(g.edificioId);
    const verdes = equipos.filter((e) => e.semaforo && e.semaforo.color === 'verde').length;
    const rojos = equipos.filter((e) => e.semaforo && e.semaforo.color === 'rojo');
    const tickets = (snap.tickets || []).filter(sameEd);
    const tkRes = tickets.filter((t) => norm(t.estado) === 'resuelto').length;
    const tkOpen = tickets.length - tkRes;
    const rondas = (snap.rondas || []).filter(sameEd);
    const hace7d = Date.now() - 7 * 86400000;
    const rondas7d = rondas.filter((r) => {
      const t = Date.parse(String(r.fecha || '').replace(' ', 'T'));
      return !isNaN(t) && t >= hace7d;
    }).length;
    const docsAlert = (snap.documentos || []).filter((d) => sameEd(d) && d.diasRestantes !== null && d.diasRestantes <= 45);
    const acuerdosPend = (snap.acuerdos || []).filter((a) => sameEd(a) && norm(a.estado) !== 'cumplido');
    const ctrl = findControlDataForGemelo(g);
    const recPct = ctrl && ctrl.stats && ctrl.stats.recaudacion ? ctrl.stats.recaudacion.pct : null;
    const fin = g.finanzasGC;
    const lastFin = (fin && fin.meses && fin.meses.length) ? fin.meses[fin.meses.length - 1] : null;
    const recFinal = recPct > 0 ? recPct : (lastFin ? lastFin.tasaRecaudacionPct : null);

    const novs7d = (state.novedadesTurno || []).filter((n) => {
      if (!sameEd(n)) return false;
      const t = Date.parse(String(n.fecha || '').replace(' ', 'T'));
      return !isNaN(t) && t >= hace7d;
    });
    const novCatCount = {};
    novs7d.forEach((n) => {
      const k = String(n.categoria || 'General');
      novCatCount[k] = (novCatCount[k] || 0) + 1;
    });
    const novRepeated = Object.keys(novCatCount).filter((k) => novCatCount[k] >= 2).map((k) => k + ' (' + novCatCount[k] + 'x)');

    return (
      '*Reporte Semanal GCO — ' + g.nombre + '*\n' +
      '📅 Fecha: ' + new Date().toLocaleDateString('es-CL') + '\n\n' +
      '• *Rondas en terreno:* ' + rondas7d + ' en últimos 7 días (' + rondas.length + ' acumuladas)\n' +
      '• *Equipos y mantenciones:* ' + verdes + '/' + equipos.length + ' al día' + (rojos.length ? (' (⚠️ ' + rojos.map((r) => r.nombre).join(', ') + ')') : ' ✓') + '\n' +
      '• *Tickets residentes:* ' + tkRes + ' resueltos · ' + tkOpen + ' en gestión\n' +
      (novs7d.length ? ('• *Novedades de conserjería (7d):* ' + novs7d.length + (novRepeated.length ? (' [Recurrentes: ' + novRepeated.join(', ') + ']') : '') + '\n') : '') +
      (recFinal !== null ? ('• *Recaudación GC:* ' + recFinal + '% (datos anonimizados)\n') : '') +
      ((fin && fin.presupuesto2027 && fin.presupuesto2027.promedioMensual > 0) ? ('• *Presupuesto 2027:* ' + fmtClp(fin.presupuesto2027.promedioMensual) + '/mes base (' + ((fin.presupuesto2027.proyectos || []).length) + ' proyectos)\n') : '') +
      ((fin && fin.medidores && Array.isArray(fin.medidores.meses) && fin.medidores.meses.length) ? (() => {
        const mLast = fin.medidores.meses[fin.medidores.meses.length - 1];
        const trab = (fin.medidores.unidades || []).filter((u) => u.st === 'trabado').length;
        const cruce = computeCruceMorosoCero(fin).length;
        return '• *Medidores Agua Caliente (' + mLast.p + '):* ' + mLast.m3 + ' m³' + (trab ? (' · ' + trab + ' trabado(s)') : '') + (cruce ? (' · 🚨 ' + cruce + ' moroso(s) 3m×0m³') : '') + '\n';
      })() : '') +
      (docsAlert.length ? ('• *Vencimientos próximos (≤45d):* ' + docsAlert.slice(0, 3).map((d) => d.titulo + ' [' + (d.fechaVencimiento || '--') + ']').join('; ') + '\n') : '') +
      (acuerdosPend.length ? ('• *Acuerdos en seguimiento:* ' + acuerdosPend.length + ' (' + acuerdosPend[0].materia + ')\n') : '') +
      '\n🔗 *Portal Comité en vivo:* https://gcoadmin.cl/app/?edificio=' + encodeURIComponent(g.edificioId)
    );
  }

  function copyWeeklyCommitteeWhatsapp(g) {
    if (!g) return;
    copyTextSafe(buildWeeklyCommitteeSummaryText(g), 'Resumen Semanal para Comité copiado al portapapeles. ¡Listo para pegar en WhatsApp!');
  }

  function openComunicadosModal(g) {
    if (!g) return;
    const ctrl = findControlDataForGemelo(g);
    const meta = (ctrl && ctrl.communityMeta) || {};
    const f = g.fichaLegal || {};
    const rc = f.reglasConciliacion || {};
    const dir = f.direccion || g.comuna || '';
    const platNombre = f.plataformaFinanciera || 'ComunidadFeliz';
    const mailPagos = rc.correoPagos || f.correoPagos || meta.correoPagos || 'gco.condominios@gmail.com';
    const bancoTxt = rc.bancoNombre
      ? (rc.bancoNombre + (rc.bancoTipoCuenta ? (' ' + rc.bancoTipoCuenta) : '') + ' N° ' + (rc.bancoCuenta || '--') + ' · RUT ' + (f.rutComunidad || meta.rut || '--'))
      : (meta.banco
        ? (meta.banco + ' · Cuenta ' + (meta.cuenta || '--') + ' · RUT ' + (f.rutComunidad || meta.rut || '--'))
        : (f.banco ? (f.banco + ' · RUT ' + (f.rutComunidad || '--')) : ('RUT Comunidad: ' + (f.rutComunidad || '--'))));
    const qrUrl = 'https://gcoadmin.cl/app/?edificio=' + encodeURIComponent(g.edificioId);

    const templates = {
      corte: {
        label: '🚰 Corte Programado',
        subject: '[' + g.nombre + '] Aviso de Corte Programado / Trabajos en Espacios Comunes',
        body:
          'Estimada comunidad de ' + g.nombre + ' (' + dir + '):\n\n' +
          'Informamos que el día [FECHA] entre las [HORA INICIO] y [HORA TÉRMINO] hrs se realizará un corte programado de [AGUA / ELECTRICIDAD / GAS] debido a [MOTIVO: lavado de estanques / mantención preventiva].\n\n' +
          'Recomendaciones:\n' +
          '• Tomar las precauciones necesarias antes del horario indicado.\n' +
          '• Ante cualquier emergencia comunicarse con Conserjería o reportar en GCO App: ' + qrUrl + '\n\n' +
          'Agradecemos su comprensión.\nAdministración GCO Gestión de Condominios',
      },
      recordatorio_gc: {
        label: '💳 Recordatorio Vencimiento GC',
        subject: '[' + g.nombre + '] Recordatorio de Vencimiento Gasto Común',
        body:
          'Estimados copropietarios y residentes de ' + g.nombre + ':\n\n' +
          'Recordamos que el vencimiento del Gasto Común del mes en curso es el día ' + (meta.diaVencimiento || '[DÍA]') + ' (plataforma oficial: ' + platNombre + ').\n\n' +
          'Datos de transferencia:\n' +
          '• ' + bancoTxt + '\n' +
          '• Indicar en el asunto o comentario el número de Departamento/Unidad y enviar comprobante a ' + mailPagos + ' (o WhatsApp +56 9 3347 5257) para agilizar su conciliación.\n\n' +
          'Saludos cordiales,\nAdministración GCO Gestión de Condominios',
      },
      mantencion: {
        label: '🛗 Mantención Equipos',
        subject: '[' + g.nombre + '] Aviso de Mantención Preventiva Programada',
        body:
          'Estimada comunidad de ' + g.nombre + ':\n\n' +
          'Comunicamos que el día [FECHA] a las [HORA] hrs el proveedor técnico [PROVEEDOR] realizará mantención preventiva de [ASCENSORES / PORTÓN / BOMBAS].\n' +
          'Durante las pruebas el equipo podrá quedar momentáneamente fuera de servicio.\n\n' +
          'El certificado/informe quedará disponible en el portal del edificio: ' + qrUrl + '\n\n' +
          'Administración GCO Gestión de Condominios',
      },
      cobranza: {
        label: '🤝 Cobranza Amistosa (1-2m)',
        subject: '[' + g.nombre + '] Aviso Amistoso de Saldo Pendiente de Gasto Común',
        body:
          'Estimado(a) residente / copropietario de la Unidad [DEPTO]:\n\n' +
          'Junto con saludar, le informamos que según nuestros registros en ' + platNombre + ' presenta un saldo pendiente de gasto común.\n' +
          'Si ya efectuó el pago, por favor reenvíenos el comprobante indicando su unidad a ' + mailPagos + '. De lo contrario, le invitamos a regularizar o solicitar un convenio de pago escribiendo a gco.condominios@gmail.com.\n\n' +
          'Datos de pago: ' + bancoTxt + '\n\n' +
          'Atentamente,\nAdministración GCO — ' + g.nombre,
      },
      corte_art5: {
        label: '⚡ Aviso Corte Art. 5° (3+m)',
        subject: '[' + g.nombre + '] Aviso Formal de Regularización — Art. 5° Ley 21.442 (Unidad [DEPTO])',
        body:
          'Estimado(a) copropietario(a) / residente de la Unidad [DEPTO] (' + g.nombre + '):\n\n' +
          'Conforme al Artículo 5° de la Ley N° 21.442 de Copropiedad Inmobiliaria y acuerdo del Comité de Administración, le informamos que la unidad registra 3 o más cuotas de gasto común impagas en ' + platNombre + '.\n\n' +
          'Para evitar la solicitud de suspensión del suministro eléctrico, le solicitamos regularizar la deuda o proponer un convenio de pago formal antes del [FECHA LÍMITE] escribiendo a ' + mailPagos + ' (c/c gco.condominios@gmail.com).\n\n' +
          'Datos de transferencia:\n• ' + bancoTxt + '\n\n' +
          'Atentamente,\nAdministración GCO Gestión de Condominios',
      },
      citacion_asamblea: {
        label: '🗳️ Citación Asamblea',
        subject: '[' + g.nombre + '] Citación a Asamblea de Copropietarios — Ley N° 21.442',
        body:
          'Estimados copropietarios de ' + g.nombre + ' (' + dir + '):\n\n' +
          'Se cita a Asamblea [ORDINARIA / EXTRAORDINARIA] de Copropietarios para el día [FECHA]:\n' +
          '• 1ª Citación: [HORA 1] hrs (quórum legal según Ley 21.442)\n' +
          '• 2ª Citación: [HORA 2] hrs (mín. 30 min después)\n' +
          '• Lugar / Modalidad: [SALÓN MULTIUSO / ZOOM]\n\n' +
          'Tabla:\n1. Verificación de quórum\n2. [PUNTO 2]\n3. [PUNTO 3]\n4. Varios y acuerdos\n\n' +
          'En caso de no poder asistir, recuerde enviar poder simple adjuntando copia de cédula de identidad. Recuerde estar al día en GGCC para ejercer derecho a voto.\n\n' +
          'Atentamente,\nComité de Administración y GCO Gestión de Condominios',
      },
      multa_descargos: {
        label: '⚖️ Multa + Descargos',
        subject: '[' + g.nombre + '] Notificación de Infracción y Plazo de Descargos — Unidad [DEPTO]',
        body:
          'Estimado(a) copropietario(a) / residente de la Unidad [DEPTO]:\n\n' +
          'Por medio del presente se notifica una presunta infracción al Reglamento Interno ocurrida el [FECHA / HORA]: [DESCRIPCIÓN BREVE].\n' +
          '• Sanción referencial: [1 UF / 2 UF / 1 UTM] según cláusula aplicable.\n' +
          '• Plazo formal de descargos: 5 días hábiles desde esta notificación, enviando antecedentes a gco.condominios@gmail.com.\n\n' +
          'Atentamente,\nAdministración GCO — ' + g.nombre,
      },
      sello_gas: {
        label: '🔥 Sello Verde Gas SEC',
        subject: '[' + g.nombre + '] Calendario de Inspección Sello Verde Gas SEC',
        body:
          'Estimada comunidad de ' + g.nombre + ':\n\n' +
          'En el marco de la certificación obligatoria SEC (D.S. 66), la entidad certificadora [EMPRESA] realizará inspección de gas los días [FECHAS] entre [HORARIO].\n\n' +
          'Es fundamental permitir el acceso a cada departamento para obtener/mantener el Sello Verde y optar a la vigencia extendida de 4 años.\n\n' +
          'Consultas y coordinación: gco.condominios@gmail.com · WhatsApp +56 9 3347 5257.\n\n' +
          'Administración GCO Gestión de Condominios',
      },
      bienvenida: {
        label: '👋 Bienvenida / Canales',
        subject: '[' + g.nombre + '] Canales Oficiales de Administración GCO',
        body:
          'Estimado(a) copropietario(a) / residente de ' + g.nombre + ' (' + dir + '):\n\n' +
          'Compartimos nuestros canales oficiales vigentes:\n' +
          '• Plataforma oficial: ' + platNombre + '\n' +
          '• Pagos y comprobantes GGCC: ' + mailPagos + ' | WhatsApp +56 9 3347 5257 (L-V 09:00–18:00)\n' +
          '• Datos transferencia: ' + bancoTxt + '\n' +
          '• Administración / Reclamos: gco.condominios@gmail.com\n' +
          '• Mudanzas: gco.mudanzas@gmail.com (solicitar con anticipación reglamentaria)\n' +
          '• Portal Técnico y Reportes QR: ' + qrUrl + '\n' +
          '• Emergencias nacionales: SAMU 131 · Bomberos 132 · Carabineros 133 · PDI 134\n\n' +
          '¡Bienvenido(a) a la comunidad!\nAdministración GCO Gestión de Condominios',
      },
      comite: {
        label: '📲 Resumen Comité',
        subject: '[' + g.nombre + '] Reporte Semanal de Gestión para Comité',
        body: buildWeeklyCommitteeSummaryText(g),
      },
    };

    let activeKey = 'corte';
    openModal(
      '📣 Generador 1-Clic de Comunicados — ' + g.nombre,
      '<div class="comunicado-tabs" id="com-tabs">' +
        Object.keys(templates).map((k) => '<button type="button" class="chip-btn' + (k === activeKey ? ' active' : '') + '" data-ck="' + k + '">' + esc(templates[k].label) + '</button>').join('') +
      '</div>' +
      '<div class="stack-form">' +
        '<label class="field"><span>Asunto (para correo / ComunidadFeliz)</span><input type="text" id="com-subject" value="' + esc(templates[activeKey].subject) + '"></label>' +
        '<label class="field"><span>Mensaje editable (listo para WhatsApp o Correo)</span><textarea id="com-body" rows="11">' + esc(templates[activeKey].body) + '</textarea></label>' +
        '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;">' +
          '<button type="button" id="btn-com-copy" class="btn-emerald">📋 Copiar Mensaje</button>' +
          '<a id="btn-com-gmail" href="#" target="_blank" rel="noopener noreferrer" class="btn-accent">✉️ Abrir Borrador en Gmail ↗</a>' +
        '</div>' +
        (!isGgccRole() ? (
          '<div class="bot-aviso-box">' +
            '<div style="font-size:0.82rem;font-weight:700;margin-bottom:6px;">📢 Publicar también como Aviso Temporal en Bot WhatsApp</div>' +
            '<div class="row-actions" style="flex-wrap:wrap;gap:8px;align-items:center;">' +
              '<select id="com-bot-tema" class="select-quick" style="min-width:130px;">' +
                '<option value="agua">Tema: agua</option><option value="luz">Tema: luz</option><option value="ascensor">Tema: ascensor</option>' +
                '<option value="gas">Tema: gas</option><option value="gasto comun">Tema: gasto comun</option><option value="mantencion">Tema: mantencion</option><option value="general">Tema: general</option>' +
              '</select>' +
              '<select id="com-bot-horas" class="select-quick" style="min-width:105px;">' +
                '<option value="6">6 hrs</option><option value="12" selected>12 hrs</option><option value="24">24 hrs</option><option value="48">48 hrs</option><option value="72">72 hrs</option>' +
              '</select>' +
              '<label style="display:flex;align-items:center;gap:5px;font-size:0.78rem;"><input type="checkbox" id="com-bot-all"> Todas las comunidades</label>' +
              '<button type="button" id="btn-com-publish-bot" class="btn-ghost btn-sm">📢 Publicar en Bot WSP</button>' +
            '</div>' +
          '</div>'
        ) : '') +
      '</div>'
    );

    const refreshGmailHref = () => {
      const sub = encodeURIComponent($('com-subject').value);
      const bod = encodeURIComponent($('com-body').value);
      $('btn-com-gmail').href = 'https://mail.google.com/mail/?view=cm&fs=1&su=' + sub + '&body=' + bod;
    };
    refreshGmailHref();
    $('com-subject').addEventListener('input', refreshGmailHref);
    $('com-body').addEventListener('input', refreshGmailHref);

    const btnPubBot = $('btn-com-publish-bot');
    if (btnPubBot) {
      btnPubBot.addEventListener('click', async () => {
        const msg = String($('com-body').value || '').trim().slice(0, 600);
        if (!msg) return;
        btnPubBot.disabled = true;
        btnPubBot.textContent = 'Publicando...';
        try {
          const res = await apiPost({
            action: 'botPublishAviso',
            token: state.token,
            edificioId: ($('com-bot-all') && $('com-bot-all').checked) ? 'ALL' : g.edificioId,
            tema: ($('com-bot-tema') && $('com-bot-tema').value) || 'general',
            horas: Number(($('com-bot-horas') && $('com-bot-horas').value) || 12),
            mensaje: msg,
          });
          if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo publicar en Bot.');
          alert(res.message);
          loadBotBridgeSummary();
        } catch (err) {
          alert('Error: ' + err.message);
        } finally {
          btnPubBot.disabled = false;
          btnPubBot.textContent = '📢 Publicar en Bot WSP';
        }
      });
    }

    $('com-tabs').querySelectorAll('[data-ck]').forEach((b) => {
      b.addEventListener('click', () => {
        activeKey = b.getAttribute('data-ck');
        $('com-tabs').querySelectorAll('[data-ck]').forEach((x) => x.classList.toggle('active', x === b));
        $('com-subject').value = templates[activeKey].subject;
        $('com-body').value = templates[activeKey].body;
        refreshGmailHref();
      });
    });
    $('btn-com-copy').addEventListener('click', () => {
      copyTextSafe($('com-body').value, 'Comunicado copiado al portapapeles.');
    });
  }

  async function openGmailPdfScannerModal(g) {
    openModal(
      '📥 Escáner de Certificados e Informes PDF en Gmail',
      '<p class="muted-text">Buscando correos de los últimos 21 días con PDFs técnicos adjuntos...</p>'
    );
    try {
      const res = await apiPost({ action: 'scanGmailTechnicalPdfs', token: state.token, edificioId: g ? g.edificioId : '' });
      if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo escanear Gmail.');
      const pdfs = res.pdfs || [];
      if (pdfs.length === 0) {
        $('modal-body').innerHTML = '<p class="muted-text">' + esc(res.message || 'Sin PDFs recientes.') + '</p>';
        return;
      }

      let showOtherComs = false;
      const renderPdfList = () => {
        const curEdId = g ? norm(g.edificioId) : '';
        const otherCount = curEdId
          ? pdfs.filter((p) => p.detectedEdificioId && norm(p.detectedEdificioId) !== curEdId).length
          : 0;
        const visiblePdfs = (curEdId && !showOtherComs)
          ? pdfs.filter((p) => !p.detectedEdificioId || norm(p.detectedEdificioId) === curEdId)
          : pdfs;

        const filterBar = otherCount > 0
          ? ('<div class="row-actions" style="justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">' +
              '<span class="muted-text" style="font-size:0.78rem;">Filtrando para <strong>' + esc(g.nombre || g.edificioId) + '</strong> (' + otherCount + ' PDF de otra(s) comunidad(es) oculto(s)).</span>' +
              '<button type="button" id="btn-pdf-toggle-others" class="btn-ghost btn-sm">' + (showOtherComs ? 'Ocultar otras comunidades' : ('Mostrar también ' + otherCount + ' de otras comunidades')) + '</button>' +
            '</div>')
          : '';

        $('modal-body').innerHTML =
          '<p class="muted-text" style="margin-top:0;font-size:0.82rem;">' + esc(res.message) + ' Haz clic en <strong>✨ Leer con IA y Archivar</strong> para clasificar y subir a Drive + GCO App:</p>' +
          filterBar +
          (visiblePdfs.length === 0
            ? '<p class="muted-text">No hay PDFs recientes detectados para esta comunidad. Usa el botón de arriba para ver otras comunidades.</p>'
            : visiblePdfs.map((p) => {
                const origIdx = pdfs.indexOf(p);
                const isOther = Boolean(curEdId && p.detectedEdificioId && norm(p.detectedEdificioId) !== curEdId);
                const badgeHtml = p.detectedEdificioId
                  ? ('<span class="badge-pill ' + (isOther ? 'badge-warn' : '') + '" style="font-size:0.7rem;">🏷️ ' + esc(p.detectedEdificioNombre || p.detectedEdificioId) + '</span>')
                  : '<span class="badge-pill badge-muted" style="font-size:0.7rem;">Sin comunidad detectada</span>';
                return (
                  '<div class="pdf-scan-card">' +
                    '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;">' +
                      '<strong>📄 ' + esc(p.fileName) + ' <span class="muted-text" style="font-size:0.75rem;">(' + p.sizeKb + ' KB)</span></strong>' +
                      '<span class="row-actions" style="gap:6px;">' + badgeHtml + '<span class="muted-text" style="font-size:0.76rem;">' + esc(p.fecha) + '</span></span>' +
                    '</div>' +
                    '<div class="muted-text" style="font-size:0.78rem;margin:3px 0;">Asunto: ' + esc(p.asunto) + ' · De: ' + esc(p.remitente) + '</div>' +
                    '<div class="row-actions" style="margin-top:6px;">' +
                      '<button type="button" class="btn-emerald btn-sm pdf-ai-btn" data-pidx="' + origIdx + '">✨ Leer con IA y Archivar</button>' +
                      '<a href="' + esc(p.linkGmail) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">Ver correo ↗</a>' +
                    '</div>' +
                  '</div>'
                );
              }).join(''));

        const tgBtn = $('btn-pdf-toggle-others');
        if (tgBtn) {
          tgBtn.addEventListener('click', () => {
            showOtherComs = !showOtherComs;
            renderPdfList();
          });
        }

        $('modal-body').querySelectorAll('.pdf-ai-btn').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const p = pdfs[Number(btn.getAttribute('data-pidx'))];
            btn.disabled = true;
            btn.textContent = 'Analizando PDF con Gemini...';
            try {
              const prev = await apiPost({
                action: 'archiveGmailPdfToGco',
                token: state.token,
                mode: 'preview',
                messageId: p.messageId,
                attachmentIndex: p.attachmentIndex,
              });
              if (!prev || !prev.ok) throw new Error((prev && prev.error) || 'No se pudo leer el PDF.');
              const meta = prev.meta || {};
              const comList = getCommunityList();
              const sugNorm = controlNormKey(meta.edificioSugerido || '');
              let matchedEdId = '';
              if (meta.detectedEdificioId && comList.some((c) => norm(c.id) === norm(meta.detectedEdificioId))) {
                matchedEdId = comList.find((c) => norm(c.id) === norm(meta.detectedEdificioId)).id;
              } else if (sugNorm) {
                const sugFound = comList.find((c) => {
                  const cn = controlNormKey((c.gemelo && c.gemelo.nombre) || c.id);
                  return cn && (cn.indexOf(sugNorm) !== -1 || sugNorm.indexOf(cn) !== -1 || norm(c.id) === norm(meta.edificioSugerido));
                });
                if (sugFound) matchedEdId = sugFound.id;
              }
              const mismatchOpenBuilding = Boolean(g && matchedEdId && norm(matchedEdId) !== norm(g.edificioId));
              const comOpts = '<option value=""' + (!matchedEdId ? ' selected' : '') + '>-- Seleccionar comunidad destino --</option>' +
                comList.map((c) => (
                  '<option value="' + esc(c.id) + '"' + (c.id === matchedEdId ? ' selected' : '') + '>' + esc(c.gemelo.nombre || c.id) + '</option>'
                )).join('');
              const buildEqOpts = (edId) => '<option value="">-- Seleccionar equipo --</option>' +
                (edId ? getEquiposForBuilding(edId) : []).map((eq) => '<option value="' + esc(eq.equipoId) + '">' + esc(eq.nombre) + ' (' + esc(eq.empresa || '--') + ')</option>').join('');

              const warnHtml = mismatchOpenBuilding
                ? '<div class="alert-error" style="margin:0 0 10px;">⚠️ Este PDF fue detectado como perteneciente a <strong>' + esc(meta.detectedEdificioNombre || meta.edificioSugerido || matchedEdId) + '</strong>, no a <strong>' + esc(g.nombre || g.edificioId) + '</strong>. Verifica Comunidad Destino antes de subir.</div>'
                : (!matchedEdId
                  ? '<div class="alert-error" style="margin:0 0 10px;border-color:rgba(251,191,36,0.5);color:#FCD34D;">⚠️ No se pudo detectar automáticamente la comunidad. Selecciona manualmente la Comunidad Destino antes de subir.</div>'
                  : '');

              $('modal-body').innerHTML =
                '<div class="status-banner" style="margin:0 0 12px;">' + (prev.aiUsed ? '✨ <span>Gemini analizó el PDF y pre-llenó los campos.' : '📄 <span>Metadatos del correo cargados (revisa antes de guardar).') + '</span></div>' +
                warnHtml +
                '<form id="pdf-archive-form" class="stack-form">' +
                  '<div class="two-col-grid">' +
                    '<label class="field"><span>Comunidad Destino</span><select id="arch-edif" name="edificioId" required>' + comOpts + '</select></label>' +
                    '<label class="field"><span>Registrar en GCO App como</span><select id="arch-destino" name="destino"><option value="documento">Documento Normativo / Certificado</option><option value="mantencion">Informe de Mantención (Equipo)</option></select></label>' +
                    '<label class="field hidden" id="arch-eq-wrap"><span>Equipo Asociado</span><select id="arch-eq" name="equipoId">' + buildEqOpts(matchedEdId) + '</select></label>' +
                    '<label class="field"><span>Categoría</span><input name="categoria" value="' + esc(meta.categoria || 'Certificación') + '" required></label>' +
                    '<label class="field"><span>Fecha Servicio / Emisión</span><input type="date" name="fechaServicio" value="' + esc(meta.fechaServicio || '') + '"></label>' +
                    '<label class="field"><span>Fecha Vencimiento (si aplica)</span><input type="date" name="fechaVencimiento" value="' + esc(meta.fechaVencimiento || '') + '"></label>' +
                  '</div>' +
                  '<label class="field"><span>Título</span><input name="titulo" value="' + esc(meta.titulo || p.fileName) + '" required></label>' +
                  '<label class="field"><span>Proveedor / Certificador</span><input name="proveedor" value="' + esc(meta.proveedor || '') + '"></label>' +
                  '<label class="field"><span>Observaciones</span><textarea name="observaciones" rows="2">' + esc(meta.observaciones || '') + '</textarea></label>' +
                  '<div class="row-actions" style="justify-content:space-between;">' +
                    '<button type="button" id="btn-arch-back" class="btn-ghost btn-sm">← Volver a lista</button>' +
                    '<button type="submit" id="btn-arch-save" class="btn-emerald">☁️ Subir a Drive y Registrar en Sheets</button>' +
                  '</div>' +
                '</form>';

              $('arch-edif').addEventListener('change', () => {
                $('arch-eq').innerHTML = buildEqOpts($('arch-edif').value);
              });
              $('arch-destino').addEventListener('change', () => {
                const isMant = $('arch-destino').value === 'mantencion';
                $('arch-eq-wrap').classList.toggle('hidden', !isMant);
                $('arch-eq').required = isMant;
              });
              $('btn-arch-back').addEventListener('click', renderPdfList);

              $('pdf-archive-form').addEventListener('submit', async (ev) => {
                ev.preventDefault();
                const fm = ev.target;
                const sb = $('btn-arch-save');
                sb.disabled = true;
                sb.textContent = 'Subiendo a Drive...';
                try {
                  const sRes = await apiPost({
                    action: 'archiveGmailPdfToGco',
                    token: state.token,
                    mode: 'save',
                    messageId: p.messageId,
                    attachmentIndex: p.attachmentIndex,
                    edificioId: fm.edificioId.value,
                    destino: fm.destino.value,
                    equipoId: fm.equipoId.value,
                    categoria: fm.categoria.value.trim(),
                    titulo: fm.titulo.value.trim(),
                    proveedor: fm.proveedor.value.trim(),
                    fechaServicio: fm.fechaServicio.value,
                    fechaVencimiento: fm.fechaVencimiento.value,
                    observaciones: fm.observaciones.value.trim(),
                  });
                  if (!sRes || !sRes.ok) throw new Error((sRes && sRes.error) || 'Error archivando PDF.');
                  closeModal();
                  alert(sRes.message + '\nDrive: ' + sRes.linkPdf);
                  loadAllData();
                } catch (sErr) {
                  alert('Error: ' + sErr.message);
                  sb.disabled = false;
                  sb.textContent = '☁️ Subir a Drive y Registrar en Sheets';
                }
              });
            } catch (err) {
              alert('Error analizando PDF: ' + err.message);
              btn.disabled = false;
              btn.textContent = '✨ Leer con IA y Archivar';
            }
          });
        });
      };
      renderPdfList();
    } catch (err) {
      $('modal-body').innerHTML = '<div class="alert-error">' + esc(err.message) + '</div>';
    }
  }

  function exportCommitteeExecutivePdf(g) {
    if (!g) return;
    const f = g.fichaLegal || {};
    const asamb = g.asamblea || {};
    const snap = state.adminSnapshot || {};
    const sameEd = (x) => x && norm(x.edificioId) === norm(g.edificioId);
    const equipos = getEquiposForBuilding(g.edificioId);
    const verdes = equipos.filter((e) => e.semaforo && e.semaforo.color === 'verde').length;
    const tickets = (snap.tickets || []).filter(sameEd);
    const tkRes = tickets.filter((t) => norm(t.estado) === 'resuelto').length;
    const rondas = (snap.rondas || []).filter(sameEd);
    const acuerdos = (snap.acuerdos || []).filter(sameEd);
    const docs = (snap.documentos || []).filter(sameEd);
    const leyItems = (g.emergenciasChecklist && g.emergenciasChecklist.ley21442) || DEFAULT_LEY_ITEMS;
    const leyScore = Math.round((leyItems.filter((x) => x.estado === 'Cumple').length / leyItems.length) * 100);
    const sins = (g.segurosGarantias && Array.isArray(g.segurosGarantias.siniestros)) ? g.segurosGarantias.siniestros.filter((s) => norm(s.estado).indexOf('cerrad') === -1) : [];
    const pol = (g.segurosGarantias && g.segurosGarantias.poliza) || {};

    const ctrl = findControlDataForGemelo(g);
    const fin = g.finanzasGC || {};
    const finMeses = Array.isArray(fin.meses) ? fin.meses : [];
    const lastFinPer = pickDefaultFinPeriod(finMeses);
    const lastFin = finMeses.find((m) => m.periodo === lastFinPer) || (finMeses.length ? finMeses[finMeses.length - 1] : null);
    const ipcChartHtml = finMeses.length > 0 ? buildIpcChartHtml(finMeses, { range: '12m', fechaInicioGco: asamb.fechaInicioGco || '', chartId: 'print-ipc-chart' }) : '<p>Sin históricos cargados.</p>';
    const egresosHtml = renderEgresosPanelHtml(g, ctrl, true);
    const fondosHtml = (fin.fondos && fin.fondos.length)
      ? fin.fondos.map((fd) => '<tr><td><strong>' + esc(fd.nombre) + '</strong></td><td>' + esc(fd.periodoRef) + '</td><td>' + fmtClp(fd.cobradoMes) + '</td><td>' + fmtClp(fd.recaudadoMes) + '</td><td><strong>' + fmtClp(fd.saldoMes) + '</strong></td></tr>').join('')
      : '<tr><td colspan="5">Sin fondos detallados</td></tr>';

    const hist = fin.egresosHistorico || null;
    const ppto27 = fin.presupuesto2027 || null;
    const med = fin.medidores || null;
    const hasPage3 = Boolean(
      (hist && Array.isArray(hist.meses) && hist.meses.length > 0) ||
      (ppto27 && Array.isArray(ppto27.meses) && ppto27.meses.length > 0) ||
      (med && Array.isArray(med.meses) && med.meses.length > 0)
    );

    let page3Html = '';
    if (hasPage3) {
      let egrYoYHtml = '';
      if (hist && Array.isArray(hist.meses) && hist.meses.length > 0) {
        const yrs = Object.keys(hist.anual || {}).sort();
        const maxProm = Math.max(1, ...yrs.map((y) => Number((hist.anual[y] && hist.anual[y].promGC) || 0)));
        const svgBars = yrs.map((y, idx) => {
          const prom = Number((hist.anual[y] && hist.anual[y].promGC) || 0);
          const barW = Math.round((prom / maxProm) * 320);
          const yy = 18 + idx * 34;
          return '<text x="10" y="' + (yy + 16) + '" fill="#0F172A" font-size="12" font-weight="700">' + esc(y) + '</text>' +
            '<rect x="65" y="' + yy + '" width="' + Math.max(8, barW) + '" height="22" rx="4" fill="' + (idx === yrs.length - 1 ? '#163A2B' : '#2E7D32') + '"/>' +
            '<text x="' + (74 + barW) + '" y="' + (yy + 16) + '" fill="#334155" font-size="11" font-weight="700">' + fmtClp(prom) + '/mes prom.</text>';
        }).join('');
        egrYoYHtml =
          '<h2>7. Histórico de Egresos &amp; Comparativo Anual (YoY)</h2>' +
          (yrs.length ? ('<svg viewBox="0 0 560 ' + (24 + yrs.length * 34) + '" style="width:100%;max-width:560px;height:auto;background:#F8FAFC;border:1px solid #CBD5E1;border-radius:8px;">' + svgBars + '</svg>') : '') +
          '<table><thead><tr><th>Año</th><th>Prom. Mensual GC</th><th>Prom. CGE</th><th>Total Año (si aplica)</th></tr></thead><tbody>' +
            yrs.map((y) => {
              const ay = hist.anual[y] || {};
              return '<tr><td><strong>' + esc(y) + '</strong></td><td>' + fmtClp(ay.promGC || 0) + '</td><td>' + fmtClp(ay.promCge || 0) + '</td><td>' + (ay.total ? fmtClp(ay.total) : '--') + '</td></tr>';
            }).join('') +
          '</tbody></table>';
      }

      let pptoHtml = '';
      if (ppto27 && Array.isArray(ppto27.meses) && ppto27.meses.length > 0) {
        const proys = Array.isArray(ppto27.proyectos) ? ppto27.proyectos : [];
        pptoHtml =
          '<h2>8. Presupuesto 2027 &amp; Proyectos CapEx</h2>' +
          '<div class="kpis">' +
            '<div class="kpi"><div class="l">Base Anual 2027</div><div class="v">' + fmtClp(ppto27.totalAnual || 0) + '</div><div class="s">Sin fondos legales</div></div>' +
            '<div class="kpi"><div class="l">Prom. Mensual Base</div><div class="v">' + fmtClp(ppto27.promedioMensual || 0) + '</div><div class="s">Base operacional</div></div>' +
            '<div class="kpi"><div class="l">Fondo Reserva 5%</div><div class="v">' + fmtClp(ppto27.fondoReservaAnual || 0) + '</div><div class="s">Proyección anual</div></div>' +
            '<div class="kpi"><div class="l">Proyectos 2027</div><div class="v">' + proys.length + '</div><div class="s">Inversión planificada</div></div>' +
          '</div>' +
          (proys.length ? ('<table><thead><tr><th>Proyecto / Mejora</th><th>Estado / Plazo</th><th>Monto Est.</th></tr></thead><tbody>' +
            proys.slice(0, 8).map((p) => '<tr><td><strong>' + esc(p.nombre || p.titulo || p) + '</strong></td><td>' + esc(p.estado || p.plazo || '2027') + '</td><td>' + (p.monto ? fmtClp(p.monto) : '--') + '</td></tr>').join('') +
          '</tbody></table>') : '');
      }

      let medHtml = '';
      if (med && Array.isArray(med.meses) && med.meses.length > 0) {
        const lastM = med.meses[med.meses.length - 1];
        const trab = (med.unidades || []).filter((u) => u.st === 'trabado');
        const cruce = computeCruceMorosoCero(fin);
        medHtml =
          '<h2>9. Medidores Agua Caliente &amp; Alertas Operativas (Anonimizado)</h2>' +
          '<div class="kpis">' +
            '<div class="kpi"><div class="l">Último Mes (' + esc(lastM.p) + ')</div><div class="v">' + (lastM.m3 || 0) + ' m³</div><div class="s">Consumo total</div></div>' +
            '<div class="kpi"><div class="l">Valor $/m³</div><div class="v">' + (lastM.vm3 ? fmtClp(lastM.vm3) : '--') + '</div><div class="s">Según factura gas</div></div>' +
            '<div class="kpi"><div class="l">Medidores Trabados</div><div class="v">' + trab.length + '</div><div class="s">≥3 meses en 0 m³</div></div>' +
            '<div class="kpi"><div class="l">Cruce Moroso × 0m³</div><div class="v">' + cruce.length + '</div><div class="s">Unidades ≥3m mora</div></div>' +
          '</div>' +
          (cruce.length ? ('<p style="font-size:12px;color:#991B1B;background:#FEF2F2;border:1px solid #FCA5A5;padding:8px 10px;border-radius:6px;"><strong>🚨 Revisión prioritaria (solo N° unidad):</strong> ' +
            cruce.map((c) => 'Depto ' + esc(c.u) + ' (' + c.mm + 'm mora · ' + c.zc + 'm en 0 m³)').join(', ') +
          '</p>') : '');
      }

      page3Html =
        '<div class="page">' +
          '<div class="hdr"><div><div class="eyebrow">Página 3 · Analítica Avanzada 100% Anonimizada (Informe Comité 2.0)</div><h1>' + esc(g.nombre) + ' — Histórico, Ppto 2027 &amp; Medidores</h1></div><div style="font-size:12px;color:#475569;">Generado: ' + new Date().toLocaleDateString('es-CL') + '</div></div>' +
          egrYoYHtml + pptoHtml + medHtml +
        '</div>';
    }

    const win = window.open('', '_blank');
    if (!win) {
      alert('Permite las ventanas emergentes para generar el Informe PDF Ejecutivo.');
      return;
    }

    const html =
      '<!DOCTYPE html><html lang="es-CL"><head><meta charset="UTF-8">' +
      '<title>Informe Ejecutivo Comité — ' + esc(g.nombre) + '</title>' +
      '<style>' +
        'body{font-family:Inter,Helvetica,Arial,sans-serif;color:#0F172A;margin:0;padding:24px;background:#F8FAFC;}' +
        '.page{max-width:920px;margin:0 auto 24px;background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:26px 30px;box-sizing:border-box;}' +
        '.page-break{page-break-after:always;}' +
        '.hdr{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #163A2B;padding-bottom:12px;margin-bottom:16px;}' +
        '.eyebrow{font-size:11px;font-weight:700;color:#2E7D32;letter-spacing:.06em;text-transform:uppercase;}' +
        'h1{margin:3px 0 0;font-size:22px;color:#0B1A13;} h2{font-size:15px;color:#163A2B;border-left:4px solid #2E7D32;padding-left:8px;margin:16px 0 8px;}' +
        '.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:10px 0 14px;}' +
        '.kpi{border:1px solid #CBD5E1;border-radius:8px;padding:10px;background:#F8FAFC;}' +
        '.kpi .l{font-size:10px;text-transform:uppercase;color:#475569;font-weight:700;} .kpi .v{font-size:18px;font-weight:800;color:#0B1A13;margin-top:3px;} .kpi .s{font-size:11px;color:#64748B;}' +
        'table{width:100%;border-collapse:collapse;font-size:12px;margin-top:6px;} th,td{padding:7px 8px;border-bottom:1px solid #E2E8F0;text-align:left;} th{background:#F1F5F9;font-size:11px;text-transform:uppercase;color:#475569;}' +
        '.ipc-kpis-mini{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:8px;} .ipc-kpi-mini{border:1px solid #CBD5E1;border-radius:8px;padding:8px;background:#F8FAFC;} .ipc-kpi-mini .lbl{font-size:10px;color:#475569;font-weight:700;} .ipc-kpi-mini .val{font-size:14px;font-weight:800;color:#0B1A13;} .ipc-kpi-mini .sub{font-size:10px;color:#64748B;}' +
        '.chart-svg{width:100%;height:auto;background:#0F291E;border-radius:8px;} .ipc-tooltip-bar{background:#ECFDF5;border:1px solid #A7F3D0;padding:6px 10px;border-radius:6px;font-size:11px;display:flex;justify-content:space-between;margin-top:6px;} .chart-legend{display:flex;gap:12px;font-size:11px;color:#475569;margin-top:4px;} .dot{display:inline-block;width:9px;height:9px;border-radius:50%;}' +
        '.egresos-bar-row{margin-bottom:6px;font-size:12px;} .egresos-bar-head{display:flex;justify-content:space-between;} .egresos-bar-track{height:6px;background:#E2E8F0;border-radius:999px;overflow:hidden;margin-top:3px;} .egresos-bar-fill{height:100%;background:#2E7D32;}' +
        '.print-bar{max-width:920px;margin:0 auto 14px;display:flex;justify-content:flex-end;gap:10px;} .btn{background:#163A2B;color:#fff;border:none;padding:10px 16px;border-radius:8px;font-weight:700;cursor:pointer;}' +
        '@media print{body{background:#fff;padding:0;}.page{border:none;margin:0;padding:10px 14px;}.print-bar{display:none!important;}}' +
      '</style></head><body>' +
      '<div class="print-bar"><button class="btn" onclick="window.print()">🖨️ Imprimir / Guardar PDF (' + (hasPage3 ? '3 Páginas' : '2 Páginas') + ')</button></div>' +
      '<div class="page page-break">' +
        '<div class="hdr"><div><div class="eyebrow">GCO Gestión de Condominios · Informe Mensual Comité</div><h1>' + esc(g.nombre) + ' (' + esc(g.edificioId) + ')</h1><div style="font-size:12px;color:#475569;">' + esc(f.direccion || g.comuna || '') + ' · Fecha: ' + new Date().toLocaleDateString('es-CL') + '</div></div><div style="text-align:right;font-size:12px;"><strong>Ley 21.442: ' + leyScore + '%</strong><br>Póliza hasta: ' + esc(pol.vigenciaFin || '--') + '</div></div>' +
        '<h2>1. Balance Operativo y Trazabilidad en Terreno</h2>' +
        '<div class="kpis">' +
          '<div class="kpi"><div class="l">Equipos al Día</div><div class="v">' + verdes + ' / ' + equipos.length + '</div><div class="s">Semáforo preventivo</div></div>' +
          '<div class="kpi"><div class="l">Rondas en Terreno</div><div class="v">' + rondas.length + '</div><div class="s">Con respaldo fotográfico</div></div>' +
          '<div class="kpi"><div class="l">Tickets Resueltos</div><div class="v">' + tkRes + ' / ' + tickets.length + '</div><div class="s">' + (tickets.length - tkRes) + ' en curso</div></div>' +
          '<div class="kpi"><div class="l">Acuerdos Comité</div><div class="v">' + acuerdos.length + '</div><div class="s">Seguimiento activo</div></div>' +
        '</div>' +
        '<h2>2. Certificaciones, Documentos y Garantías / Siniestros</h2>' +
        '<table><thead><tr><th>Documento / Caso</th><th>Categoría / Tipo</th><th>Vencimiento / Plazo</th><th>Estado</th></tr></thead><tbody>' +
          docs.slice(0, 7).map((d) => '<tr><td><strong>' + esc(d.titulo) + '</strong></td><td>' + esc(d.categoria) + '</td><td>' + esc(d.fechaVencimiento || '--') + '</td><td>' + esc(d.estadoVencimiento || '--') + '</td></tr>').join('') +
          sins.map((s) => '<tr><td><strong>' + esc(s.titulo) + '</strong></td><td>' + esc(s.tipo) + '</td><td>' + esc(s.plazoLegal || '--') + '</td><td><strong>' + esc(s.estado) + '</strong></td></tr>').join('') +
        '</tbody></table>' +
        '<h2>3. Acuerdos Recientes de Comité</h2>' +
        '<table><thead><tr><th>Materia</th><th>Acuerdo / Gestión</th><th>Responsable</th><th>Fecha</th><th>Estado</th></tr></thead><tbody>' +
          (acuerdos.length ? acuerdos.map((a) => '<tr><td><strong>' + esc(a.materia) + '</strong></td><td>' + esc(a.acuerdo) + '</td><td>' + esc(a.responsable || '--') + '</td><td>' + esc(a.fechaComprometida || '--') + '</td><td>' + esc(a.estado) + '</td></tr>').join('') : '<tr><td colspan="5">Sin acuerdos registrados.</td></tr>') +
        '</tbody></table>' +
        (function () {
          const cSum = getConcilCloudSummary(g.edificioId);
          const cts = getContractsForGemelo(g).slice(0, 8);
          const ctRows = cts.length
            ? cts.map((ct) => '<tr><td><strong>' + esc(ct.servicio || '') + '</strong></td><td>' + esc(ct.proveedor || '--') + '</td><td>' + esc(ct.fechaTermino || '--') + '</td><td>' + esc((ct.preavisoDias || 60) + 'd') + '</td><td>' + esc(ct.estado || 'Vigente') + '</td></tr>').join('')
            : '<tr><td colspan="5">Sin contratos registrados.</td></tr>';
          return '<h2>3b. Estado de Conciliación Bancaria en Nube &amp; Contratos</h2>' +
            '<div class="kpis">' +
              '<div class="kpi"><div class="l">Pendientes Nube</div><div class="v">' + (cSum ? Number(cSum.pendientesCount || 0) : 0) + '</div><div class="s">Por revisar / cargar</div></div>' +
              '<div class="kpi"><div class="l">Seguros Doble Candado</div><div class="v">' + (cSum ? Number(cSum.segurosCount || 0) : 0) + '</div><div class="s">Listos para aplicar</div></div>' +
              '<div class="kpi"><div class="l">Monto Pendiente</div><div class="v">' + fmtClp(cSum ? Number(cSum.pendientesMonto || 0) : 0) + '</div><div class="s">Últ. carga: ' + esc((cSum && cSum.actualizadoEn) || '--') + '</div></div>' +
              '<div class="kpi"><div class="l">Contratos Vigentes</div><div class="v">' + cts.length + '</div><div class="s">Control preaviso 60–90d</div></div>' +
            '</div>' +
            '<table><thead><tr><th>Servicio</th><th>Proveedor</th><th>Término</th><th>Preaviso</th><th>Estado</th></tr></thead><tbody>' + ctRows + '</tbody></table>';
        })() +
      '</div>' +
      '<div class="page' + (hasPage3 ? ' page-break' : '') + '">' +
        '<div class="hdr"><div><div class="eyebrow">Página 2 · Rendición Financiera 100% Anonimizada (Sin RUTs ni Nombres)</div><h1>' + esc(g.nombre) + ' — Finanzas e IPC</h1></div><div style="font-size:12px;color:#475569;">Corte: ' + esc((lastFin && lastFin.periodo) || 'Vigente') + '</div></div>' +
        (lastFin ? (
          '<div class="kpis">' +
            '<div class="kpi"><div class="l">Emitido (' + esc(lastFin.periodo) + ')</div><div class="v">' + fmtClp(lastFin.totalEmitidoMes) + '</div><div class="s">Gasto común del mes</div></div>' +
            '<div class="kpi"><div class="l">Recaudado</div><div class="v">' + fmtClp(lastFin.totalPagado) + '</div><div class="s">Eficacia: ' + (lastFin.tasaRecaudacionPct || 0) + '%</div></div>' +
            '<div class="kpi"><div class="l">Unidades al Día</div><div class="v">' + (lastFin.unidadesAlDia || 0) + '</div><div class="s">1-2m: ' + ((lastFin.unidadesMora1 || 0) + (lastFin.unidadesMora2 || 0)) + ' · 3+m: ' + (lastFin.unidadesMora3Plus || 0) + '</div></div>' +
            '<div class="kpi"><div class="l">Egresos del Cierre</div><div class="v">' + fmtClp(lastFin.totalEgresos) + '</div><div class="s">Según cartola CF</div></div>' +
          '</div>'
        ) : '') +
        (function () {
          const topCorte = (Array.isArray(fin.unidades) ? fin.unidades : [])
            .map((u) => {
              const h = (u.historial && lastFinPer) ? u.historial[lastFinPer] : null;
              const mm = h ? hVal(h, 'mesesMora', 'mm') : 0;
              const sp = h ? hVal(h, 'saldoPendiente', 'sp') : Math.max(0, -Number(u.balanceActual || 0));
              return { u: u.unidad, mm, sp };
            })
            .filter((x) => x.mm >= 3)
            .sort((a, b) => b.sp - a.sp)
            .slice(0, 10);
          if (!topCorte.length) return '';
          return '<h2>3c. Top 10 Unidades en Riesgo Corte Art. 5° (Anonimizado · Solo N° Unidad)</h2>' +
            '<table><thead><tr><th>Unidad</th><th>Cuotas Impagas</th><th>Deuda Estimada</th></tr></thead><tbody>' +
            topCorte.map((x) => '<tr><td><strong>' + esc(x.u) + '</strong></td><td>' + x.mm + ' meses</td><td>' + fmtClp(x.sp) + '</td></tr>').join('') +
            '</tbody></table>';
        })() +
        '<h2>4. Evolución Gasto Común Nominal vs. Real (IPC INE)</h2>' +
        ipcChartHtml +
        '<h2>5. Estructura de Egresos por Categoría</h2>' +
        egresosHtml +
        '<h2>6. Estado de Fondos de la Comunidad</h2>' +
        '<table><thead><tr><th>Fondo</th><th>Ref.</th><th>Cobrado</th><th>Recaudado</th><th>Saldo</th></tr></thead><tbody>' + fondosHtml + '</tbody></table>' +
        '<h2>6b. Transformación Operativa — Antes vs. Después de GCO</h2>' +
        '<table><thead><tr><th>Dimensión</th><th>Antes (Gestión Tradicional)</th><th>Después (Ecosistema GCO en Vivo)</th></tr></thead><tbody>' +
          '<tr><td><strong>Trazabilidad en Terreno</strong></td><td>Planillas sueltas y fotos dispersas</td><td>' + rondas.length + ' ronda(s) registradas + ' + equipos.length + ' equipos con semáforo (' + verdes + ' al día)</td></tr>' +
          '<tr><td><strong>Cumplimiento &amp; Documentos</strong></td><td>Carpetas físicas / vencimientos manuales</td><td>Ley 21.442: ' + leyScore + '% · ' + docs.length + ' documento(s) digitalizados + alertas automáticas</td></tr>' +
          '<tr><td><strong>Atención Residentes &amp; Cobros</strong></td><td>Revisiones lentas y sin trazabilidad</td><td>' + tkRes + ' / ' + tickets.length + ' tickets resueltos · Conciliación Doble Candado + 0 PII en informes</td></tr>' +
        '</tbody></table>' +
      '</div>' + page3Html + '</body></html>';

    win.document.open();
    win.document.write(html);
    win.document.close();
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
    const triBtn = $('btn-open-orders-triage');
    if (triBtn) triBtn.textContent = '🧰 Triaje Órdenes (' + ordenes.length + ')';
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

    const contratosMap = (g.fichaLegal && g.fichaLegal.contratosEquipos) || {};
    $('ops-equipos-list').innerHTML = equipos.length === 0
      ? '<p class="muted-text">No hay equipos registrados en GCO App para este ID.</p>'
      : equipos.map((eq) => {
          const sem = eq.semaforo || {};
          const cls = sem.color === 'rojo' ? 'badge-crit' : (sem.color === 'amarillo' ? 'badge-warn' : (sem.color === 'verde' ? 'badge-pill' : 'badge-muted'));
          const ct = contratosMap[eq.equipoId];
          return '<div class="ops-row clickable" data-eq-contract="' + esc(eq.equipoId) + '">' +
            '<div class="row-actions" style="justify-content:space-between;"><strong>' + esc(eq.nombre) + '</strong><span>' + (ct && ct.tarifaMensual ? '<span class="badge-pill badge-blue">' + esc(ct.tarifaMensual) + '</span> ' : '') + '<span class="badge-pill ' + cls + '">' + esc(sem.etiquetaCorta || sem.color || 'Estado') + '</span></span></div>' +
            '<div class="muted-text" style="font-size:0.78rem;">' + esc(eq.empresa || 'Sin mantenedor') + ' · Próx: ' + esc(sem.proximaVisita || '--') + ' · <em>Clic para ver/editar contrato</em></div>' +
          '</div>';
        }).join('');

    $('ops-equipos-list').querySelectorAll('[data-eq-contract]').forEach((row) => {
      row.addEventListener('click', () => {
        const eqId = row.getAttribute('data-eq-contract');
        const eqObj = equipos.find((x) => x.equipoId === eqId);
        if (eqObj) openEquipmentContractModal(g, eqObj);
      });
    });

    const alerts = []
      .concat(cortes.map((c) => '<div class="ops-row"><span class="badge-pill ' + (norm(c.estado) === 'resuelto' ? 'badge-muted' : 'badge-crit') + '">Corte ' + esc(c.tipo || 'Suministro') + '</span> <strong>' + esc(c.sectorAfectado || 'Edificio') + ':</strong> ' + esc(c.detalle || c.estado) + '</div>'))
      .concat(tickets.map((t) => '<div class="ops-row"><span class="badge-pill badge-warn">Ticket</span> <strong>' + esc(t.equipoId || 'General') + ':</strong> ' + esc(t.descripcion) + '</div>'))
      .concat(ordenes.map((o) => '<div class="ops-row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;"><span><span class="badge-pill badge-blue">Orden</span> <strong>' + esc(o.titulo) + '</strong> (' + esc(o.prioridad) + ')</span><button type="button" class="btn-ghost btn-sm ot-link-btn" data-ot-id="' + esc(o.id) + '" style="padding:3px 8px;font-size:0.74rem;">🔗 Link Contratista</button></div>'))
      .concat(cotizaciones.slice(0, 8).map((c) => '<div class="ops-row"><span class="badge-pill ' + (norm(c.estado).indexOf('aprob') !== -1 ? 'badge-pill' : 'badge-warn') + '">Cotización ' + esc(c.estado || '') + '</span> <strong>' + esc(c.proveedor) + '</strong> · ' + fmtClp(c.montoClp) + ' · ' + esc(c.descripcion || '') + (c.linkPdf ? ' <a href="' + esc(c.linkPdf) + '" target="_blank" rel="noopener noreferrer" style="color:var(--emerald);">PDF ↗</a>' : '') + '</div>'))
      .concat(docs.filter((d) => d.colorVencimiento === 'rojo' || d.colorVencimiento === 'amarillo' || d.fechaVencimiento)
        .slice(0, 10)
        .map((d) => '<div class="ops-row"><span class="badge-pill ' + (d.colorVencimiento === 'rojo' ? 'badge-crit' : (d.colorVencimiento === 'amarillo' ? 'badge-warn' : 'badge-muted')) + '">Doc. ' + esc(d.categoria || '') + '</span> <strong>' + esc(d.titulo) + '</strong> (Vence: ' + esc(d.fechaVencimiento || '--') + ')' + (d.linkPdf ? ' <a href="' + esc(d.linkPdf) + '" target="_blank" rel="noopener noreferrer" style="color:var(--emerald);">PDF ↗</a>' : '') + '</div>'))
      .concat(inventarioBajo.map((inv) => '<div class="ops-row"><span class="badge-pill badge-warn">Stock bajo</span> <strong>' + esc(inv.producto) + ':</strong> ' + esc(inv.stockActual) + ' / min ' + esc(inv.stockMinimo) + ' ' + esc(inv.unidad || '') + '</div>'));

    $('ops-alerts-list').innerHTML = alerts.length ? alerts.join('') : '<p class="muted-text">Sin cortes, tickets, órdenes, cotizaciones ni documentos críticos pendientes.</p>';
    $('ops-alerts-list').querySelectorAll('.ot-link-btn').forEach((btn) => {
      btn.addEventListener('click', () => openContractorLinkModal(g, btn.getAttribute('data-ot-id'), btn));
    });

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

      const hace14d = Date.now() - 14 * 86400000;
      const parseNovDate = (raw) => {
        const s = String(raw || '').trim();
        let t = Date.parse(s.replace(' ', 'T'));
        if (isNaN(t) && /^\d{2}\/\d{2}\/\d{4}/.test(s)) {
          const p = s.split(/[\/\s:]/);
          t = new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0]), Number(p[3] || 0), Number(p[4] || 0)).getTime();
        }
        return t;
      };
      const novs14d = (state.novedadesTurno || []).filter((n) => {
        if (norm(n.edificioId) !== norm(g.edificioId)) return false;
        const t = parseNovDate(n.fecha);
        return isNaN(t) || t >= hace14d;
      });
      const novCatCounts = {};
      novs14d.forEach((n) => {
        const k = norm(n.categoria || 'general');
        novCatCounts[k] = (novCatCounts[k] || 0) + 1;
      });
      const novsHtml = novs14d.length
        ? ('<h4 style="margin:12px 0 6px;font-size:0.84rem;color:var(--text-muted);">📝 Novedades de Conserjería (últimos 14 días · ' + novs14d.length + ')</h4>' +
          novs14d.slice(0, 10).map((n) => {
            const rep = novCatCounts[norm(n.categoria || 'general')] || 0;
            return '<div class="ops-row">' +
              '<span class="badge-pill ' + (rep >= 2 ? 'badge-warn' : 'badge-muted') + '">' + esc(n.categoria || 'General') + (rep >= 2 ? (' · 🔁 ' + rep + 'x') : '') + '</span> ' +
              '<strong>' + esc(n.fecha || '--') + '</strong>' + (n.reportadoPor ? (' (' + esc(n.reportadoPor) + ')') : '') + ': ' +
              esc(n.detalle || '') +
              (n.fotoUrl ? (' <a href="' + esc(n.fotoUrl) + '" target="_blank" rel="noopener noreferrer" style="color:var(--emerald);">Foto ↗</a>') : '') +
            '</div>';
          }).join(''))
        : '';

      capexWrap.innerHTML = (capexHtml + levHtml + rondasHtml + novsHtml) || '<p class="muted-text">Aún no hay levantamientos, rondas, novedades ni valorización CapEx registrados para esta comunidad.</p>';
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
     TAB 6: MODO ASAMBLEA PRO (MODULAR, IPC, EGRESOS, BALANCE Y VOTACIONES)
     ====================================================================== */
  function getAsambleaSlidesConfig(g) {
    const saved = (g && g.asamblea && Array.isArray(g.asamblea.slidesConfig)) ? g.asamblea.slidesConfig : [];
    const byId = {};
    ASAMBLEA_SLIDE_CATALOG.forEach((c) => { byId[c.id] = c; });
    const seen = new Set();
    const out = [];
    saved.forEach((s) => {
      if (s && s.id && byId[s.id] && !seen.has(s.id)) {
        seen.add(s.id);
        out.push({ id: s.id, label: byId[s.id].label, visible: s.visible !== false });
      }
    });
    ASAMBLEA_SLIDE_CATALOG.forEach((c) => {
      if (!seen.has(c.id)) {
        seen.add(c.id);
        out.push({ id: c.id, label: c.label, visible: true });
      }
    });
    return out;
  }

  function buildQuorumContext(g) {
    const asamb = (g && g.asamblea) || {};
    const f = (g && g.fichaLegal) || {};
    const finMap = getFinUnitMap(g);
    const finMeses = (g && g.finanzasGC && g.finanzasGC.meses) || [];
    const lastFinPer = finMeses.length ? finMeses[finMeses.length - 1].periodo : '';
    const baselines = buildCommunityGGCCBaselinesIntranet(g, lastFinPer);
    const quorumUnits = [];
    (g.nivelesUnidades || []).forEach((nv) => {
      (nv.unidades || []).forEach((u) => {
        const d = norm(u.destino);
        if (d.indexOf('habitacional') !== -1 || d.indexOf('oficina') !== -1) {
          const fu = finMap[extractUnitFinKey(u.codigo)];
          const prorr = Number(u.prorrateo || (fu && fu.prorrateo) || 0);
          const legal = fu ? evaluateUnitLegalStatusIntranet(g, fu, lastFinPer, baselines) : null;
          const esHabil = legal ? legal.esHabilAsamblea : true;
          quorumUnits.push({ codigo: u.codigo, prorrateo: prorr, esHabil: esHabil });
        }
      });
    });
    const sumDefinedProrr = quorumUnits.reduce((acc, q) => acc + q.prorrateo, 0);
    const totalQuorum = quorumUnits.length || Number(asamb.totalUnidadesQuorum) || Number((f.totales && f.totales.departamentos) || 0) || 1;
    const useProrrateo = sumDefinedProrr > 0.2;
    const presentUnits = quorumUnits.filter((q) => state.quorumPresentMap[g.edificioId + ':' + q.codigo]);
    const habilPresentUnits = presentUnits.filter((q) => q.esHabil);
    const presentCount = presentUnits.length;
    const habilPresentCount = habilPresentUnits.length;
    const presentProrrSum = presentUnits.reduce((acc, q) => acc + q.prorrateo, 0);
    const habilProrrSum = habilPresentUnits.reduce((acc, q) => acc + q.prorrateo, 0);
    const presentProrrPct = useProrrateo
      ? Math.round(presentProrrSum * 10000) / 100
      : Math.round((presentCount / totalQuorum) * 10000) / 100;
    const habilProrrPct = useProrrateo
      ? Math.round(habilProrrSum * 10000) / 100
      : Math.round((habilPresentCount / totalQuorum) * 10000) / 100;

    return {
      quorumUnits,
      totalQuorum,
      useProrrateo,
      presentUnits,
      presentCount,
      habilPresentCount,
      presentProrrSum,
      quorumPct: presentProrrPct,
      habilQuorumPct: habilProrrPct,
    };
  }

  function renderBalanceGcoSlideHtml(g, equipos) {
    const snap = state.adminSnapshot || {};
    const sameEd = (x) => x && norm(x.edificioId) === norm(g.edificioId);
    const allTickets = (snap.tickets || []).filter(sameEd);
    const ticketsResueltos = allTickets.filter((t) => norm(t.estado) === 'resuelto').length;
    const ticketsAbiertos = allTickets.length - ticketsResueltos;
    const resolPct = allTickets.length > 0 ? Math.round((ticketsResueltos / allTickets.length) * 100) : 100;

    const allOrders = (snap.ordenes || []).filter(sameEd);
    const ordersDone = allOrders.filter((o) => norm(o.estado) === 'completada').length;
    const ordersPend = allOrders.length - ordersDone;

    const rondas = (snap.rondas || []).filter(sameEd);
    const rondasConDetalle = rondas.filter((r) => Number(r.totalEspacios || 0) > 0);
    const avgConformidad = rondasConDetalle.length > 0
      ? Math.round((rondasConDetalle.reduce((a, r) => a + (Number(r.conformes || 0) / Math.max(1, Number(r.totalEspacios || 1))), 0) / rondasConDetalle.length) * 100)
      : null;

    const cotiz = (snap.cotizaciones || []).filter(sameEd);
    const acuerdos = (snap.acuerdos || []).filter(sameEd);
    const acuerdosCumplidos = acuerdos.filter((a) => norm(a.estado) === 'cumplido').length;
    const docsNorm = (snap.documentos || []).filter(sameEd);
    const eqVerdes = equipos.filter((e) => e.semaforo && e.semaforo.color === 'verde').length;
    const eqPct = equipos.length > 0 ? Math.round((eqVerdes / equipos.length) * 100) : 0;

    return (
      '<div class="balance-kpi-grid">' +
        '<div class="kpi-box"><div class="kpi-label">Equipos al Día</div><div class="kpi-val" style="color:var(--emerald);">' + eqVerdes + ' / ' + equipos.length + '</div><div class="kpi-sub">' + eqPct + '% cobertura preventiva</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Rondas en Terreno</div><div class="kpi-val">' + rondas.length + '</div><div class="kpi-sub">' + (avgConformidad !== null ? (avgConformidad + '% conformidad promedio') : 'Registro con respaldo fotográfico') + '</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Tickets Residentes</div><div class="kpi-val">' + ticketsResueltos + ' / ' + allTickets.length + '</div><div class="kpi-sub">' + resolPct + '% resueltos · ' + ticketsAbiertos + ' abiertos</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Órdenes de Trabajo</div><div class="kpi-val">' + ordersDone + ' / ' + allOrders.length + '</div><div class="kpi-sub">' + ordersPend + ' en curso</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Cotizaciones y Acuerdos</div><div class="kpi-val">' + cotiz.length + ' / ' + acuerdos.length + '</div><div class="kpi-sub">' + acuerdosCumplidos + ' acuerdos cumplidos</div></div>' +
        '<div class="kpi-box"><div class="kpi-label">Respaldos Documentales</div><div class="kpi-val">' + docsNorm.length + '</div><div class="kpi-sub">Certificados y actas en Drive</div></div>' +
      '</div>' +
      '<div class="two-col-grid">' +
        '<div><h3>Últimas Rondas en Terreno (GCO App)</h3><div class="ops-list" style="max-height:220px;">' +
          (rondas.length
            ? rondas.slice(0, 5).map((r) => (
                '<div class="ops-row"><strong>' + esc(r.fecha) + '</strong> · ' + esc(r.operador || 'GCO') +
                ' · Conformes: ' + Number(r.conformes || 0) + '/' + Number(r.totalEspacios || 0) +
                (Number(r.urgentes || 0) > 0 ? ' <span class="badge-pill badge-crit">' + r.urgentes + ' urg.</span>' : ' <span class="badge-pill">OK</span>') +
                '</div>'
              )).join('')
            : '<p class="muted-text">Aún no hay rondas registradas en GCO App para este período.</p>') +
        '</div></div>' +
        '<div><h3>Acuerdos Recientes de Comité</h3><div class="ops-list" style="max-height:220px;">' +
          (acuerdos.length
            ? acuerdos.slice(0, 5).map((a) => '<div class="ops-row"><strong>' + esc(a.materia) + ':</strong> ' + esc(a.acuerdo) + ' <span class="badge-pill">' + esc(a.estado) + '</span></div>').join('')
            : '<p class="muted-text">Sin acuerdos cargados aún.</p>') +
        '</div></div>' +
      '</div>'
    );
  }

  function renderEgresosFondosSlideHtml(g, ctrl, lastFin) {
    const fin = (g && g.finanzasGC) || {};
    const fondos = fin.fondos || [];
    const asamb = (g && g.asamblea) || {};
    const eventos = Array.isArray(asamb.eventosFinancieros) ? asamb.eventosFinancieros : [];

    return (
      '<div class="two-col-grid">' +
        '<div>' +
          '<h3 style="margin-top:0;">Estructura de Egresos y Servicios Básicos</h3>' +
          renderEgresosPanelHtml(g, ctrl, true) +
          (lastFin && lastFin.totalEgresos > 0
            ? '<p class="muted-text" style="margin-top:8px;font-size:0.8rem;">Egreso total último cierre (' + esc(lastFin.periodo) + '): <strong>' + fmtClp(lastFin.totalEgresos) + '</strong></p>'
            : '') +
        '</div>' +
        '<div>' +
          '<h3 style="margin-top:0;">Estado de Fondos de la Comunidad</h3>' +
          '<div class="ops-list" style="max-height:270px;">' +
            (fondos.length
              ? fondos.map((fd) => (
                  '<div class="ops-row"><div class="row-actions" style="justify-content:space-between;"><strong>' + esc(fd.nombre) + '</strong><span class="badge-pill ' + (fd.saldoMes < 0 ? 'badge-crit' : '') + '">Saldo: ' + fmtClp(fd.saldoMes) + '</span></div><div class="muted-text" style="font-size:0.78rem;">Ref ' + esc(fd.periodoRef) + ' · Cobrado: ' + fmtClp(fd.cobradoMes) + ' · Recaudado: ' + fmtClp(fd.recaudadoMes) + '</div></div>'
                )).join('')
              : '<p class="muted-text">Sin cartola de fondos cargada todavía.</p>') +
          '</div>' +
          (eventos.length
            ? '<h3 style="margin:12px 0 6px;">Eventos / Provisiones Relevantes</h3><div class="ops-list">' +
                eventos.map((ev) => '<div class="ops-row"><strong>' + esc(ev.titulo || 'Evento') + ':</strong> ' + esc(ev.detalle || '') + (ev.monto ? (' · <strong>' + fmtClp(ev.monto) + '</strong>') : '') + '</div>').join('') +
              '</div>'
            : '') +
        '</div>' +
      '</div>'
    );
  }

  function evaluateVoteStats(motion, qCtx) {
    const votos = (motion && motion.votos) || {};
    const present = qCtx.presentUnits || [];
    const totalPresWeight = present.reduce((a, q) => a + (qCtx.useProrrateo ? q.prorrateo : (1 / qCtx.totalQuorum)), 0);
    let wFavor = 0, wContra = 0, wAbst = 0;
    let cFavor = 0, cContra = 0, cAbst = 0;

    present.forEach((q) => {
      const w = qCtx.useProrrateo ? q.prorrateo : (1 / qCtx.totalQuorum);
      const v = votos[q.codigo] || '';
      if (v === 'favor') { wFavor += w; cFavor++; }
      else if (v === 'contra') { wContra += w; cContra++; }
      else if (v === 'abstencion') { wAbst += w; cAbst++; }
    });

    const favorPresentesPct = totalPresWeight > 0 ? Math.round((wFavor / totalPresWeight) * 10000) / 100 : 0;
    const contraPresentesPct = totalPresWeight > 0 ? Math.round((wContra / totalPresWeight) * 10000) / 100 : 0;
    const abstPresentesPct = totalPresWeight > 0 ? Math.round((wAbst / totalPresWeight) * 10000) / 100 : 0;

    const favorTotalPct = Math.round(wFavor * 10000) / 100;
    const contraTotalPct = Math.round(wContra * 10000) / 100;
    const abstTotalPct = Math.round(wAbst * 10000) / 100;

    const regla = (motion && motion.regla) || 'mayoria_presentes';
    let aprobado = false;
    let reglaLabel = 'Mayoría absoluta presentes (>50% presentes)';
    if (regla === 'mayoria_total') {
      reglaLabel = 'Mayoría absoluta edificio (≥50% derechos totales)';
      aprobado = favorTotalPct >= 50;
    } else if (regla === 'reforzado_66') {
      reglaLabel = 'Quórum reforzado Ley 21.442 (≥66% derechos totales)';
      aprobado = favorTotalPct >= 66;
    } else {
      aprobado = present.length > 0 && favorPresentesPct > 50;
    }

    return {
      cFavor, cContra, cAbst,
      cSinVoto: Math.max(0, present.length - cFavor - cContra - cAbst),
      favorPresentesPct, contraPresentesPct, abstPresentesPct,
      favorTotalPct, contraTotalPct, abstTotalPct,
      aprobado,
      reglaLabel,
    };
  }

  function renderAntesDespuesSlideHtml(g) {
    const snap = state.adminSnapshot || {};
    const sameEd = (x) => x && norm(x.edificioId) === norm(g.edificioId);
    const equipos = getEquiposForBuilding(g.edificioId);
    const verdes = equipos.filter((e) => e.semaforo && e.semaforo.color === 'verde').length;
    const rondas = (snap.rondas || []).filter(sameEd).length;
    const tickets = (snap.tickets || []).filter(sameEd);
    const tkRes = tickets.filter((t) => norm(t.estado) === 'resuelto').length;
    const docs = (snap.documentos || []).filter(sameEd).length;
    const acuerdos = (snap.acuerdos || []).filter(sameEd).length;
    const planos = (g.planos && Array.isArray(g.planos.archivos)) ? g.planos.archivos.length : 0;
    const leyItems = (g.emergenciasChecklist && g.emergenciasChecklist.ley21442) || DEFAULT_LEY_ITEMS;
    const leyScore = Math.round((leyItems.filter((x) => x.estado === 'Cumple').length / leyItems.length) * 100);
    const hasMed = !!(g.finanzasGC && g.finanzasGC.medidores && Array.isArray(g.finanzasGC.medidores.meses) && g.finanzasGC.medidores.meses.length > 0);
    const finMeses = (g.finanzasGC && Array.isArray(g.finanzasGC.meses)) ? g.finanzasGC.meses : [];
    const lastFin = finMeses.length ? finMeses[finMeses.length - 1] : null;
    const hasCloud = Boolean(getConcilCloudSummary(g.edificioId));

    return (
      '<p class="muted-text" style="margin-top:0;">Comparativa ejecutiva 100% basada en datos reales del ecosistema GCO (sin datos personales):</p>' +
      '<div class="antes-despues-grid">' +
        '<div class="antes-card">' +
          '<h3 style="margin:0;color:#FCA5A5;">⏪ Antes (Gestión Tradicional)</h3>' +
          '<ul>' +
            '<li>Mantenciones seguidas en Excel o papel, sin semáforos ni alertas preventivas anticipadas.</li>' +
            '<li>Cartolas bancarias revisadas manualmente sin cruce estructurado ni resguardo ante pagos parciales.</li>' +
            '<li>Planos, actas y certificados SEC/Essbio dispersos en correos o carpetas físicas.</li>' +
            '<li>Asambleas con PowerPoint estáticos, conteo manual de quórum y cero visibilidad 3D.</li>' +
            '<li>Consumo de agua de caldera y anomalías detectadas recién tras reclamos de vecinos.</li>' +
          '</ul>' +
        '</div>' +
        '<div class="despues-card">' +
          '<h3 style="margin:0;color:var(--emerald);">🚀 Después (Ecosistema GCO en Vivo)</h3>' +
          '<ul>' +
            '<li><strong>' + verdes + ' / ' + equipos.length + ' equipos al día</strong> con trazabilidad fotográfica en <strong>' + rondas + ' ronda(s)</strong> en terreno (GCO App).</li>' +
            '<li><strong>Conciliación Doble Candado</strong> + Diccionario Maestro' + (hasCloud ? ' sincronizado en nube' : '') + (lastFin ? (' · Eficacia cobro ' + (lastFin.tasaRecaudacionPct || 0) + '%') : '') + '.</li>' +
            '<li><strong>' + docs + ' respaldo(s) normativos</strong> y <strong>' + planos + ' plano(s)</strong> digitalizados · Cumplimiento Ley 21.442: <strong>' + leyScore + '%</strong>.</li>' +
            '<li><strong>Gemelo Digital 2D/3D</strong>, Tour cinematográfico, quórum ponderado por prorrateo y <strong>' + acuerdos + ' acuerdo(s)</strong> trazables.</li>' +
            '<li><strong>' + tkRes + ' / ' + tickets.length + ' tickets</strong> gestionados vía Bot WhatsApp + Intranet' + (hasMed ? (' · Radar térmico de caldera (' + g.finanzasGC.medidores.meses.length + 'm)') : '') + '.</li>' +
          '</ul>' +
        '</div>' +
      '</div>'
    );
  }

  function openLiveVoteQrModal(g, motion, qCtx) {
    if (!g || !motion) return;
    const shareText = 'VOTACIÓN ASAMBLEA — ' + g.nombre + ' | Moción: ' + motion.titulo;
    const portalUrl = (window.location.origin || 'https://gcoadmin.cl') + '/app/?zona=asamblea';

    openModal(
      '📱 Votación en Vivo (QR + Conteo Rápido) — ' + g.nombre,
      '<div class="vote-qr-panel">' +
        '<div class="vote-qr-box">' +
          '<div id="live-vote-qr-canvas"></div>' +
          '<strong>' + esc(g.nombre) + '</strong>' +
          '<span>Portal Comunidad (0 PII)</span>' +
        '</div>' +
        '<div class="stack-form">' +
          '<div><strong>' + esc(motion.titulo) + '</strong><div class="muted-text" style="font-size:0.78rem;">Base presente: ' + qCtx.presentCount + ' unidades (' + qCtx.quorumPct.toFixed(2) + '% derechos)</div></div>' +
          '<div id="live-vote-bars"></div>' +
          '<label class="field"><span>Conteo rápido masivo (ej: <code>101 A, 102 A, 204 R, 305 B</code> — A=Favor, R=Contra, B=Abst.)</span>' +
            '<textarea id="live-vote-bulk" rows="3" placeholder="101 A, 102 A, 204 R, 305 B"></textarea>' +
          '</label>' +
          '<div class="row-actions" style="flex-wrap:wrap;gap:6px;">' +
            '<button type="button" id="btn-live-vote-apply" class="btn-emerald btn-sm">⚡ Aplicar Votos</button>' +
            '<button type="button" id="btn-live-vote-copy-qr" class="btn-ghost btn-sm">📋 Copiar Enunciado</button>' +
          '</div>' +
          '<div id="live-vote-msg" class="muted-text" style="font-size:0.78rem;"></div>' +
        '</div>' +
      '</div>'
    );

    const qrHost = $('live-vote-qr-canvas');
    if (qrHost && typeof window.QRCode === 'function') {
      try {
        new window.QRCode(qrHost, { text: portalUrl, width: 156, height: 156, colorDark: '#0F2942', colorLight: '#FFFFFF' });
      } catch (_) {
        qrHost.textContent = portalUrl;
      }
    } else if (qrHost) {
      qrHost.textContent = portalUrl;
    }

    const renderBars = () => {
      const st = evaluateVoteStats(motion, qCtx);
      const box = $('live-vote-bars');
      if (!box) return;
      box.innerHTML =
        '<div class="vote-progress-bar" style="margin:4px 0 8px;">' +
          '<div class="vote-seg-favor" style="width:' + st.favorPresentesPct + '%"></div>' +
          '<div class="vote-seg-contra" style="width:' + st.contraPresentesPct + '%"></div>' +
          '<div class="vote-seg-abst" style="width:' + st.abstPresentesPct + '%"></div>' +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;font-size:0.8rem;">' +
          '<span class="badge-pill">✓ Favor: ' + st.favorPresentesPct.toFixed(2) + '% (' + st.cFavor + ')</span>' +
          '<span class="badge-pill badge-crit">✕ Contra: ' + st.contraPresentesPct.toFixed(2) + '% (' + st.cContra + ')</span>' +
          '<span class="badge-pill badge-muted">— Abst.: ' + st.abstPresentesPct.toFixed(2) + '% (' + st.cAbst + ')</span>' +
          (st.aprobado ? '<span class="badge-pill">✅ APROBADA</span>' : '<span class="badge-pill badge-warn">En curso</span>') +
        '</div>';
    };
    renderBars();

    $('btn-live-vote-copy-qr').onclick = () => copyTextSafe(shareText + '\n' + portalUrl, 'Enunciado y enlace copiados.');
    $('btn-live-vote-apply').onclick = () => {
      const raw = String(($('live-vote-bulk') && $('live-vote-bulk').value) || '').trim();
      if (!raw) return;
      if (!motion.votos) motion.votos = {};
      const tokens = raw.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
      let applied = 0;
      let notFound = [];
      tokens.forEach((tk) => {
        const m = tk.match(/^(.+?)\s+([A-Za-zÁÉÍÓÚáéíóú]+)$/);
        if (!m) return;
        const uKey = extractUnitFinKey(m[1]);
        const vRaw = norm(m[2]);
        let voteVal = '';
        if (/^(a|f|favor|si|s|aprobar)$/.test(vRaw)) voteVal = 'favor';
        else if (/^(r|c|contra|no|n|rechazar)$/.test(vRaw)) voteVal = 'contra';
        else if (/^(b|ab|abst|abstencion)$/.test(vRaw)) voteVal = 'abstencion';
        if (!voteVal) return;

        const matchQ = (qCtx.quorumUnits || []).find((q) => extractUnitFinKey(q.codigo) === uKey || norm(q.codigo) === norm(m[1]));
        if (matchQ) {
          state.quorumPresentMap[g.edificioId + ':' + matchQ.codigo] = true;
          motion.votos[matchQ.codigo] = voteVal;
          applied++;
        } else {
          notFound.push(m[1]);
        }
      });
      // Recomputar contexto actualizado de presentes
      const updatedQ = buildQuorumContext(g);
      qCtx.presentUnits = updatedQ.presentUnits;
      qCtx.presentCount = updatedQ.presentCount;
      qCtx.quorumPct = updatedQ.quorumPct;
      persistLocalGemelo(g);
      renderBars();
      renderTabAsamblea();
      const msgEl = $('live-vote-msg');
      if (msgEl) {
        msgEl.textContent = '✅ ' + applied + ' voto(s) aplicado(s) y acreditado(s).' + (notFound.length ? (' No encontradas: ' + notFound.join(', ')) : '');
      }
      if ($('live-vote-bulk') && notFound.length === 0) $('live-vote-bulk').value = '';
    };
  }

  function openExtraQuotaSimulatorModal(g) {
    if (!g) return;
    const finUnits = (g.finanzasGC && Array.isArray(g.finanzasGC.unidades)) ? g.finanzasGC.unidades : [];
    const fallbackUnits = [];
    if (finUnits.length === 0) {
      (g.nivelesUnidades || []).forEach((nv) => {
        (nv.unidades || []).forEach((u) => {
          const d = norm(u.destino);
          if (d.indexOf('habitacional') !== -1 || d.indexOf('oficina') !== -1 || d.indexOf('local') !== -1) {
            fallbackUnits.push({ unidad: u.codigo, prorrateoPct: Number(u.prorrateoPct || 0), prorrateo: Number(u.prorrateo || 0) });
          }
        });
      });
    }
    const baseUnits = finUnits.length > 0
      ? finUnits.map((u) => ({
          unidad: String(u.unidad || ''),
          prorrateo: Number(u.prorrateo || (Number(u.prorrateoPct || 0) / 100) || 0),
          prorrateoPct: Number(u.prorrateoPct || (Number(u.prorrateo || 0) * 100) || 0),
        }))
      : fallbackUnits.map((u) => ({
          unidad: String(u.unidad || ''),
          prorrateo: Number(u.prorrateo || (Number(u.prorrateoPct || 0) / 100) || 0),
          prorrateoPct: Number(u.prorrateoPct || (Number(u.prorrateo || 0) * 100) || 0),
        }));
    const sumProrr = baseUnits.reduce((a, u) => a + u.prorrateo, 0);

    openModal(
      '🧮 Simulador de Cuotas Extraordinarias — ' + g.nombre,
      '<div class="stack-form">' +
        '<div class="two-col-grid">' +
          '<label class="field"><span>Proyecto / Obra</span><input type="text" id="sim-proyecto" value="Proyecto Mejora / Fondo Extraordinario"></label>' +
          '<label class="field"><span>Modalidad de cobro</span><select id="sim-mode"><option value="prorrateo" selected>Por Prorrateo / Alícuota (Ley 21.442)</option><option value="fija">Cuota Fija Igualitaria por Unidad</option></select></label>' +
          '<label class="field"><span>Monto Total a Recaudar (CLP)</span><input type="number" id="sim-total" min="100000" step="100000" value="10000000"></label>' +
          '<label class="field"><span>Número de Cuotas (1–36 meses)</span><input type="number" id="sim-cuotas" min="1" max="36" value="12"></label>' +
        '</div>' +
        '<label class="field"><span>Consultar unidad específica (solo N° unidad · 0 PII)</span><input type="search" id="sim-unit-lookup" placeholder="Ej. 304, 1205, A 101..."></label>' +
        '<div id="sim-highlight" class="sim-highlight-card"></div>' +
        '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;gap:6px;">' +
          '<span class="muted-text" style="font-size:0.78rem;">Tabla anonimizada (' + baseUnits.length + ' unidades base)</span>' +
          '<button type="button" id="btn-sim-copy" class="btn-emerald btn-sm">📋 Copiar Resumen para Acta / WhatsApp</button>' +
        '</div>' +
        '<div id="sim-table-wrap" class="fin-table-wrap" style="max-height:260px;"></div>' +
      '</div>'
    );

    const calcRows = () => {
      const total = Math.max(0, Number(($('sim-total') && $('sim-total').value) || 0));
      const cuotas = Math.max(1, Math.min(36, Number(($('sim-cuotas') && $('sim-cuotas').value) || 1)));
      const mode = ($('sim-mode') && $('sim-mode').value) || 'prorrateo';
      const n = Math.max(1, baseUnits.length);
      const rows = baseUnits.map((u) => {
        const share = (mode === 'prorrateo' && sumProrr > 0.05) ? (u.prorrateo / sumProrr) : (1 / n);
        const uTotal = Math.round(total * share);
        const uMes = Math.round(uTotal / cuotas);
        return { unidad: u.unidad, pct: Math.round(share * 10000) / 100, total: uTotal, mensual: uMes };
      });
      return { total, cuotas, mode, rows };
    };

    const renderSim = () => {
      const { total, cuotas, mode, rows } = calcRows();
      const q = norm(($('sim-unit-lookup') && $('sim-unit-lookup').value) || '');
      const filtered = q ? rows.filter((r) => norm(r.unidad).indexOf(q) !== -1 || extractUnitFinKey(r.unidad) === extractUnitFinKey(q)) : rows;
      const avgMes = rows.length ? Math.round(rows.reduce((a, r) => a + r.mensual, 0) / rows.length) : 0;
      const avgTot = rows.length ? Math.round(rows.reduce((a, r) => a + r.total, 0) / rows.length) : 0;
      const hi = filtered.length === 1 ? filtered[0] : (q && filtered.length > 0 ? filtered[0] : null);

      $('sim-highlight').innerHTML = hi
        ? '<div class="muted-text" style="font-size:0.78rem;">Estimación Unidad <strong>' + esc(hi.unidad) + '</strong> (' + hi.pct.toFixed(2) + '% · ' + (mode === 'prorrateo' ? 'Prorrateo' : 'Cuota fija') + ')</div>' +
          '<div class="sim-big">' + fmtClp(hi.mensual) + ' / mes × ' + cuotas + ' cuota(s)</div>' +
          '<div class="muted-text" style="font-size:0.8rem;">Total proyecto unidad: <strong>' + fmtClp(hi.total) + '</strong></div>'
        : '<div class="muted-text" style="font-size:0.78rem;">Promedio estimado por unidad (' + (mode === 'prorrateo' ? 'Prorrateo Ley 21.442' : 'Cuota fija igualitaria') + ')</div>' +
          '<div class="sim-big">' + fmtClp(avgMes) + ' / mes × ' + cuotas + ' cuota(s)</div>' +
          '<div class="muted-text" style="font-size:0.8rem;">Total recaudación: <strong>' + fmtClp(total) + '</strong> · Promedio total/unidad: <strong>' + fmtClp(avgTot) + '</strong></div>';

      $('sim-table-wrap').innerHTML = rows.length === 0
        ? '<p class="muted-text">Esta comunidad aún no tiene unidades cargadas para calcular el desglose.</p>'
        : '<table class="fin-table"><thead><tr><th>Unidad</th><th>% Part.</th><th>Cuota Mensual</th><th>Total Proyecto</th></tr></thead><tbody>' +
            filtered.slice(0, 80).map((r) => '<tr><td><strong>' + esc(r.unidad) + '</strong></td><td>' + r.pct.toFixed(2) + '%</td><td><strong>' + fmtClp(r.mensual) + '</strong></td><td>' + fmtClp(r.total) + '</td></tr>').join('') +
          '</tbody></table>';
    };

    ['sim-total', 'sim-cuotas', 'sim-mode', 'sim-unit-lookup'].forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener(id === 'sim-mode' ? 'change' : 'input', renderSim);
    });
    $('btn-sim-copy').onclick = () => {
      const { total, cuotas, mode, rows } = calcRows();
      const proy = ($('sim-proyecto') && $('sim-proyecto').value.trim()) || 'Proyecto Extraordinario';
      const sorted = rows.slice().sort((a, b) => a.mensual - b.mensual);
      const minR = sorted[0];
      const maxR = sorted[sorted.length - 1];
      const avgMes = rows.length ? Math.round(rows.reduce((a, r) => a + r.mensual, 0) / rows.length) : 0;
      const txt =
        '🧮 *SIMULACIÓN CUOTA EXTRAORDINARIA — ' + g.nombre + '*\n' +
        'Proyecto: ' + proy + '\n' +
        'Monto total: ' + fmtClp(total) + ' en ' + cuotas + ' cuota(s)\n' +
        'Modalidad: ' + (mode === 'prorrateo' ? 'Prorrateo por alícuota (Ley 21.442)' : 'Cuota fija igualitaria') + '\n' +
        'Cuota promedio: ' + fmtClp(avgMes) + '/mes' +
        (minR && maxR ? ('\nRango aprox.: ' + fmtClp(minR.mensual) + ' (u. ' + minR.unidad + ') a ' + fmtClp(maxR.mensual) + ' (u. ' + maxR.unidad + ')') : '') +
        '\n_(Simulación referencial sin datos personales)_';
      copyTextSafe(txt, 'Resumen de simulación copiado.');
    };
    renderSim();
  }

  function toggleTour3D(fromAsamblea) {
    if (fromAsamblea) {
      const edTab = document.querySelector('.tab-btn[data-tab="edificio"]');
      if (edTab) edTab.click();
      state.buildingViewMode = '3d';
      renderTabEdificio();
    }
    if (!window.GcoBuilding3D || typeof window.GcoBuilding3D.startTour !== 'function') {
      alert('El visor 3D no está disponible en este dispositivo.');
      return;
    }
    const syncTourButtons = () => {
      const b1 = $('btn-tour-3d');
      const b2 = $('btn-asamblea-tour-3d');
      if (b1) {
        b1.classList.toggle('active-3d', state.tour3dActive);
        b1.textContent = state.tour3dActive ? '⏹ Detener Tour' : '🎬 Tour 3D';
      }
      if (b2) {
        b2.classList.toggle('active-3d', state.tour3dActive);
        b2.textContent = state.tour3dActive ? '⏹ Detener Tour' : '🎬 Tour 3D';
      }
    };
    if (state.tour3dActive) {
      window.GcoBuilding3D.stopTour(false);
      state.tour3dActive = false;
      state.autoRotate3d = false;
      syncTourButtons();
      if ($('btn-autorotate-3d')) $('btn-autorotate-3d').classList.remove('active-3d');
      renderTabEdificio();
      return;
    }
    if (state.buildingViewMode !== '3d') {
      state.buildingViewMode = '3d';
      renderTabEdificio();
    }
    state.tour3dActive = true;
    syncTourButtons();
    window.GcoBuilding3D.startTour((st) => {
      if (!st) {
        state.tour3dActive = false;
        state.autoRotate3d = false;
        syncTourButtons();
        if ($('btn-autorotate-3d')) $('btn-autorotate-3d').classList.remove('active-3d');
        return;
      }
      state.activeLayer = st.layer;
      state.explode3d = Math.round((st.explode || 0) * 100);
      state.showSite3d = !!st.showSite;
      state.showMep3d = !!st.showMep;
      state.autoRotate3d = true;
      if ($('slider-explode-3d')) $('slider-explode-3d').value = state.explode3d;
      if ($('explode-3d-val')) $('explode-3d-val').textContent = state.explode3d + '%';
      if ($('btn-site-3d')) $('btn-site-3d').classList.toggle('active-3d', state.showSite3d);
      if ($('btn-mep-3d')) $('btn-mep-3d').classList.toggle('active-3d', state.showMep3d);
      if ($('btn-autorotate-3d')) $('btn-autorotate-3d').classList.toggle('active-3d', true);
      const ls = $('layer-switcher');
      if (ls) ls.querySelectorAll('[data-layer]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-layer') === st.layer));
      renderTabEdificio();
    });
  }

  function openMinutaComiteModal(g) {
    if (!g) return;
    if (!g.asamblea) g.asamblea = {};
    if (!Array.isArray(g.asamblea.minutasComite)) g.asamblea.minutasComite = [];
    let draftItems = [
      { materia: 'Mantenciones', acuerdo: '', responsable: 'Administración GCO', estado: 'Pendiente' },
    ];

    const renderRows = () => {
      const box = $('minuta-rows-box');
      if (!box) return;
      box.innerHTML = draftItems.map((it, i) => (
        '<div class="minuta-item-row" data-mi="' + i + '">' +
          '<input type="text" class="mi-mat" data-i="' + i + '" value="' + esc(it.materia) + '" placeholder="Materia">' +
          '<input type="text" class="mi-acu" data-i="' + i + '" value="' + esc(it.acuerdo) + '" placeholder="Acuerdo / tarea concreta...">' +
          '<input type="text" class="mi-res" data-i="' + i + '" value="' + esc(it.responsable) + '" placeholder="Responsable">' +
          '<select class="mi-est select-quick" data-i="' + i + '" style="min-width:110px;">' +
            '<option value="Pendiente"' + (it.estado === 'Pendiente' ? ' selected' : '') + '>Pendiente</option>' +
            '<option value="En curso"' + (it.estado === 'En curso' ? ' selected' : '') + '>En curso</option>' +
            '<option value="Cumplido"' + (it.estado === 'Cumplido' ? ' selected' : '') + '>Cumplido</option>' +
          '</select>' +
          '<button type="button" class="btn-ghost btn-sm mi-del" data-i="' + i + '" title="Quitar">✕</button>' +
        '</div>'
      )).join('');
      box.querySelectorAll('.mi-mat').forEach((el) => { el.oninput = () => { draftItems[Number(el.getAttribute('data-i'))].materia = el.value; }; });
      box.querySelectorAll('.mi-acu').forEach((el) => { el.oninput = () => { draftItems[Number(el.getAttribute('data-i'))].acuerdo = el.value; }; });
      box.querySelectorAll('.mi-res').forEach((el) => { el.oninput = () => { draftItems[Number(el.getAttribute('data-i'))].responsable = el.value; }; });
      box.querySelectorAll('.mi-est').forEach((el) => { el.onchange = () => { draftItems[Number(el.getAttribute('data-i'))].estado = el.value; }; });
      box.querySelectorAll('.mi-del').forEach((el) => {
        el.onclick = () => {
          draftItems.splice(Number(el.getAttribute('data-i')), 1);
          if (draftItems.length === 0) draftItems.push({ materia: '', acuerdo: '', responsable: 'Administración GCO', estado: 'Pendiente' });
          renderRows();
        };
      });
    };

    const buildWaText = (fecha, titulo, asist, items) => (
      '📝 *MINUTA DE COMITÉ — ' + g.nombre + '*\n' +
      'Fecha: ' + fecha + ' | ' + titulo + '\n' +
      (asist ? ('Participantes: ' + asist + '\n') : '') +
      '\n*Acuerdos:*\n' +
      items.filter((x) => x.acuerdo && x.acuerdo.trim()).map((x, i) => (i + 1) + '. [' + (x.materia || 'General') + '] ' + x.acuerdo.trim() + ' — _' + (x.responsable || 'GCO') + ' (' + x.estado + ')_').join('\n')
    );

    const saved = g.asamblea.minutasComite;
    openModal(
      '📝 Minuta en Vivo de Comité — ' + g.nombre,
      '<div class="stack-form">' +
        '<div class="two-col-grid">' +
          '<label class="field"><span>Fecha de reunión</span><input type="date" id="minuta-fecha" value="' + new Date().toISOString().slice(0, 10) + '"></label>' +
          '<label class="field"><span>Título / Sesión</span><input type="text" id="minuta-titulo" value="Reunión Ordinaria Comité"></label>' +
        '</div>' +
        '<label class="field"><span>Asistentes (cargos genéricos, sin datos personales)</span><input type="text" id="minuta-asistentes" value="Comité de Administración + GCO"></label>' +
        '<div class="row-actions" style="justify-content:space-between;"><strong>Acuerdos y Tareas en Vivo</strong><button type="button" id="btn-minuta-add-row" class="btn-ghost btn-sm">+ Agregar Acuerdo</button></div>' +
        '<div id="minuta-rows-box"></div>' +
        '<div class="row-actions" style="flex-wrap:wrap;gap:6px;">' +
          '<button type="button" id="btn-minuta-save" class="btn-emerald btn-sm">💾 Guardar Minuta y Acuerdos</button>' +
          '<button type="button" id="btn-minuta-wa" class="btn-ghost btn-sm">📲 Copiar Resumen WhatsApp</button>' +
          '<button type="button" id="btn-minuta-print" class="btn-ghost btn-sm">🖨️ Imprimir Borrador A4</button>' +
        '</div>' +
        (saved.length > 0
          ? '<div style="margin-top:8px;"><strong style="font-size:0.84rem;">Minutas guardadas (' + saved.length + '):</strong><div class="ops-list" style="max-height:150px;margin-top:6px;">' +
            saved.slice(0, 8).map((m) => '<div class="ops-row"><strong>' + esc(m.fecha) + '</strong> · ' + esc(m.titulo) + ' <span class="badge-pill">' + ((m.acuerdos || []).length) + ' acuerdo(s)</span></div>').join('') +
          '</div></div>'
          : '') +
      '</div>'
    );
    renderRows();

    $('btn-minuta-add-row').onclick = () => {
      draftItems.push({ materia: '', acuerdo: '', responsable: 'Administración GCO', estado: 'Pendiente' });
      renderRows();
    };
    $('btn-minuta-wa').onclick = () => {
      const txt = buildWaText($('minuta-fecha').value, $('minuta-titulo').value.trim(), $('minuta-asistentes').value.trim(), draftItems);
      copyTextSafe(txt, 'Minuta copiada para WhatsApp del Comité.');
    };
    $('btn-minuta-print').onclick = () => {
      const fecha = $('minuta-fecha').value;
      const titulo = $('minuta-titulo').value.trim();
      const asist = $('minuta-asistentes').value.trim();
      const items = draftItems.filter((x) => x.acuerdo && x.acuerdo.trim());
      const win = window.open('', '_blank', 'width=860,height=980');
      if (!win) return alert('Permite ventanas emergentes para imprimir el borrador.');
      win.document.open();
      win.document.write(
        '<!DOCTYPE html><html lang="es-CL"><head><meta charset="UTF-8"><title>Minuta Comité ' + esc(g.nombre) + '</title>' +
        '<style>body{font-family:Arial,sans-serif;padding:24px;color:#0F172A;font-size:12px;}h1{color:#163A2B;margin:0 0 4px;}table{width:100%;border-collapse:collapse;margin-top:12px;}th,td{border:1px solid #CBD5E1;padding:7px;text-align:left;}th{background:#F1F5F9;}@media print{.np{display:none;}}</style></head><body>' +
        '<div class="np" style="margin-bottom:10px;"><button onclick="window.print()" style="padding:6px 14px;background:#163A2B;color:#fff;border:none;border-radius:6px;cursor:pointer;">🖨️ Imprimir / Guardar PDF</button></div>' +
        '<h1>Minuta de Reunión de Comité — ' + esc(g.nombre) + '</h1>' +
        '<div><strong>Fecha:</strong> ' + esc(fecha) + ' · <strong>Sesión:</strong> ' + esc(titulo) + ' · <strong>Asistentes:</strong> ' + esc(asist) + '</div>' +
        '<table><thead><tr><th>#</th><th>Materia</th><th>Acuerdo / Tarea</th><th>Responsable</th><th>Estado</th></tr></thead><tbody>' +
          (items.length ? items.map((x, i) => '<tr><td>' + (i + 1) + '</td><td>' + esc(x.materia || 'General') + '</td><td>' + esc(x.acuerdo) + '</td><td>' + esc(x.responsable || 'GCO') + '</td><td>' + esc(x.estado) + '</td></tr>').join('') : '<tr><td colspan="5">Sin acuerdos registrados.</td></tr>') +
        '</tbody></table><p style="margin-top:18px;font-size:10px;color:#64748B;">Borrador generado por GCO Intranet (0 datos personales).</p></body></html>'
      );
      win.document.close();
    };
    $('btn-minuta-save').onclick = () => {
      const valid = draftItems.filter((x) => x.acuerdo && x.acuerdo.trim());
      if (valid.length === 0) return alert('Agrega al menos un acuerdo con texto antes de guardar.');
      const fecha = $('minuta-fecha').value || new Date().toISOString().slice(0, 10);
      const titulo = $('minuta-titulo').value.trim() || 'Reunión Comité';
      const asist = $('minuta-asistentes').value.trim() || 'Comité + GCO';
      g.asamblea.minutasComite.unshift({
        id: 'MIN-' + Date.now(),
        fecha, titulo, asistentes: asist,
        acuerdos: valid.map((x) => ({ materia: x.materia.trim() || 'General', acuerdo: x.acuerdo.trim(), responsable: x.responsable.trim() || 'Administración GCO', estado: x.estado })),
      });
      if (!state.adminSnapshot) state.adminSnapshot = {};
      if (!Array.isArray(state.adminSnapshot.acuerdos)) state.adminSnapshot.acuerdos = [];
      valid.forEach((x) => {
        state.adminSnapshot.acuerdos.unshift({
          edificioId: g.edificioId,
          fechaSesion: fecha,
          materia: x.materia.trim() || 'General',
          acuerdo: x.acuerdo.trim(),
          responsable: x.responsable.trim() || 'Administración GCO',
          estado: x.estado,
        });
      });
      persistLocalGemelo(g);
      renderTabAsamblea();
      if (state.backendSupportsIntranet) syncCurrentToCloud();
      alert('✅ Minuta guardada (' + valid.length + ' acuerdo(s) agregados al Gemelo y a la vista de Asamblea).');
      openMinutaComiteModal(g);
    };
  }

  function openQuoteComparatorModal(g) {
    if (!g) return;
    if (!g.emergenciasChecklist) g.emergenciasChecklist = {};
    if (!Array.isArray(g.emergenciasChecklist.comparativosCotizaciones)) g.emergenciasChecklist.comparativosCotizaciones = [];
    const saved = g.emergenciasChecklist.comparativosCotizaciones;
    let draft = {
      titulo: '',
      opciones: [
        { proveedor: '', monto: '', plazo: '', garantia: '', notas: '' },
        { proveedor: '', monto: '', plazo: '', garantia: '', notas: '' },
        { proveedor: '', monto: '', plazo: '', garantia: '', notas: '' },
      ],
    };

    const renderCmpModal = () => {
      const colLabels = ['Opción A', 'Opción B', 'Opción C'];
      openModal(
        '⚖️ Comparador 3-a-3 de Cotizaciones — ' + g.nombre,
        '<div class="stack-form">' +
          '<label class="field"><span>Proyecto / Trabajo a Cotizar</span><input type="text" id="cmp-titulo" value="' + esc(draft.titulo) + '" placeholder="Ej. Mantención Generador / Reparación Bomba #2"></label>' +
          '<div class="compare-grid-3">' +
            draft.opciones.map((op, i) => (
              '<div class="compare-col-card" id="cmp-col-' + i + '">' +
                '<div class="row-actions" style="justify-content:space-between;"><strong>' + colLabels[i] + '</strong><span class="badge-pill badge-muted" id="cmp-badge-' + i + '">--</span></div>' +
                '<input type="text" class="cmp-prov" data-i="' + i + '" value="' + esc(op.proveedor) + '" placeholder="Proveedor">' +
                '<input type="number" class="cmp-monto" data-i="' + i + '" value="' + esc(op.monto) + '" placeholder="Monto CLP">' +
                '<input type="text" class="cmp-plazo" data-i="' + i + '" value="' + esc(op.plazo) + '" placeholder="Plazo (ej. 5 días)">' +
                '<input type="text" class="cmp-gar" data-i="' + i + '" value="' + esc(op.garantia) + '" placeholder="Garantía (ej. 6 meses)">' +
                '<textarea class="cmp-notas" data-i="' + i + '" rows="2" placeholder="Notas técnicas / inclusiones...">' + esc(op.notas) + '</textarea>' +
              '</div>'
            )).join('') +
          '</div>' +
          '<div class="row-actions" style="flex-wrap:wrap;gap:6px;">' +
            '<button type="button" id="btn-cmp-save" class="btn-emerald btn-sm">💾 Guardar Comparativo</button>' +
            '<button type="button" id="btn-cmp-wa" class="btn-ghost btn-sm">📲 Copiar Resumen WhatsApp</button>' +
            '<button type="button" id="btn-cmp-print" class="btn-ghost btn-sm">🖨️ Imprimir Tabla A4</button>' +
          '</div>' +
          (saved.length > 0
            ? '<div style="margin-top:8px;"><strong style="font-size:0.84rem;">Comparativos guardados (' + saved.length + '):</strong><div class="ops-list" style="max-height:140px;margin-top:6px;">' +
              saved.slice(0, 8).map((c, idx) => '<div class="ops-row clickable" data-cmp-load="' + idx + '"><strong>' + esc(c.titulo) + '</strong> <span class="muted-text">(' + esc(c.fecha || '') + ')</span></div>').join('') +
            '</div></div>'
            : '') +
        '</div>'
      );

      const updateHighlight = () => {
        const montos = draft.opciones.map((o) => Number(o.monto || 0));
        const validPos = montos.filter((m) => m > 0);
        const minM = validPos.length ? Math.min(...validPos) : 0;
        draft.opciones.forEach((o, i) => {
          const card = $('cmp-col-' + i);
          const badge = $('cmp-badge-' + i);
          const m = montos[i];
          if (!card || !badge) return;
          if (m > 0 && minM > 0 && m === minM) {
            card.classList.add('is-best');
            badge.className = 'badge-pill';
            badge.textContent = '★ Más económica';
          } else if (m > 0 && minM > 0) {
            card.classList.remove('is-best');
            const pct = Math.round(((m - minM) / minM) * 1000) / 10;
            badge.className = 'badge-pill badge-warn';
            badge.textContent = '+' + pct + '% (+' + fmtClp(m - minM) + ')';
          } else {
            card.classList.remove('is-best');
            badge.className = 'badge-pill badge-muted';
            badge.textContent = '--';
          }
        });
      };

      $('cmp-titulo').oninput = (ev) => { draft.titulo = ev.target.value; };
      $('modal-body').querySelectorAll('.cmp-prov').forEach((el) => { el.oninput = () => { draft.opciones[Number(el.getAttribute('data-i'))].proveedor = el.value; }; });
      $('modal-body').querySelectorAll('.cmp-monto').forEach((el) => { el.oninput = () => { draft.opciones[Number(el.getAttribute('data-i'))].monto = el.value; updateHighlight(); }; });
      $('modal-body').querySelectorAll('.cmp-plazo').forEach((el) => { el.oninput = () => { draft.opciones[Number(el.getAttribute('data-i'))].plazo = el.value; }; });
      $('modal-body').querySelectorAll('.cmp-gar').forEach((el) => { el.oninput = () => { draft.opciones[Number(el.getAttribute('data-i'))].garantia = el.value; }; });
      $('modal-body').querySelectorAll('.cmp-notas').forEach((el) => { el.oninput = () => { draft.opciones[Number(el.getAttribute('data-i'))].notas = el.value; }; });
      $('modal-body').querySelectorAll('[data-cmp-load]').forEach((el) => {
        el.onclick = () => {
          const item = saved[Number(el.getAttribute('data-cmp-load'))];
          if (item && Array.isArray(item.opciones)) {
            draft = {
              titulo: item.titulo || '',
              opciones: [0, 1, 2].map((i) => Object.assign({ proveedor: '', monto: '', plazo: '', garantia: '', notas: '' }, item.opciones[i] || {})),
            };
            renderCmpModal();
          }
        };
      });
      updateHighlight();

      $('btn-cmp-wa').onclick = () => {
        const activeOps = draft.opciones.filter((o) => o.proveedor || Number(o.monto) > 0);
        const minM = Math.min(...activeOps.map((o) => Number(o.monto || 0)).filter((m) => m > 0));
        const txt =
          '⚖️ *COMPARATIVO DE COTIZACIONES — ' + g.nombre + '*\n' +
          'Proyecto: ' + (draft.titulo || 'Sin título') + '\n\n' +
          activeOps.map((o, i) => {
            const m = Number(o.monto || 0);
            const tag = (m > 0 && m === minM) ? ' ★ Más económica' : (m > 0 && isFinite(minM) ? (' (+' + Math.round(((m - minM) / minM) * 1000) / 10 + '%)') : '');
            return (i + 1) + '. *' + (o.proveedor || 'Proveedor') + '*: ' + (m > 0 ? fmtClp(m) : '--') + tag + (o.plazo ? (' · Plazo: ' + o.plazo) : '') + (o.garantia ? (' · Garantía: ' + o.garantia) : '');
          }).join('\n');
        copyTextSafe(txt, 'Comparativo copiado para WhatsApp.');
      };
      $('btn-cmp-print').onclick = () => {
        const activeOps = draft.opciones.filter((o) => o.proveedor || Number(o.monto) > 0);
        const minM = Math.min(...activeOps.map((o) => Number(o.monto || 0)).filter((m) => m > 0));
        const win = window.open('', '_blank', 'width=920,height=720');
        if (!win) return alert('Permite ventanas emergentes para imprimir.');
        win.document.open();
        win.document.write(
          '<!DOCTYPE html><html lang="es-CL"><head><meta charset="UTF-8"><title>Comparativo Cotizaciones ' + esc(g.nombre) + '</title>' +
          '<style>body{font-family:Arial,sans-serif;padding:24px;color:#0F172A;font-size:12px;}h1{color:#163A2B;margin:0 0 6px;}table{width:100%;border-collapse:collapse;margin-top:12px;}th,td{border:1px solid #CBD5E1;padding:8px;text-align:left;}th{background:#F1F5F9;}.best{background:#ECFDF5;font-weight:700;}@media print{.np{display:none;}}</style></head><body>' +
          '<div class="np" style="margin-bottom:10px;"><button onclick="window.print()" style="padding:6px 14px;background:#163A2B;color:#fff;border:none;border-radius:6px;cursor:pointer;">🖨️ Imprimir / Guardar PDF</button></div>' +
          '<h1>Comparativo de Cotizaciones — ' + esc(g.nombre) + '</h1>' +
          '<div><strong>Proyecto:</strong> ' + esc(draft.titulo || '--') + ' · <strong>Fecha:</strong> ' + new Date().toLocaleDateString('es-CL') + '</div>' +
          '<table><thead><tr><th>Proveedor</th><th>Monto (CLP)</th><th>Diferencia vs. Mínima</th><th>Plazo</th><th>Garantía</th><th>Notas</th></tr></thead><tbody>' +
            activeOps.map((o) => {
              const m = Number(o.monto || 0);
              const isBest = m > 0 && m === minM;
              const diff = isBest ? '★ Más económica' : (m > 0 && isFinite(minM) ? ('+' + Math.round(((m - minM) / minM) * 1000) / 10 + '% (+' + fmtClp(m - minM) + ')') : '--');
              return '<tr class="' + (isBest ? 'best' : '') + '"><td>' + esc(o.proveedor || '--') + '</td><td>' + (m > 0 ? fmtClp(m) : '--') + '</td><td>' + esc(diff) + '</td><td>' + esc(o.plazo || '--') + '</td><td>' + esc(o.garantia || '--') + '</td><td>' + esc(o.notas || '') + '</td></tr>';
            }).join('') +
          '</tbody></table></body></html>'
        );
        win.document.close();
      };
      $('btn-cmp-save').onclick = () => {
        if (!draft.titulo.trim()) return alert('Ingresa el nombre del proyecto.');
        g.emergenciasChecklist.comparativosCotizaciones.unshift({
          id: 'CMP-' + Date.now(),
          fecha: new Date().toISOString().slice(0, 10),
          titulo: draft.titulo.trim(),
          opciones: draft.opciones.map((o) => ({ proveedor: o.proveedor.trim(), monto: Number(o.monto || 0), plazo: o.plazo.trim(), garantia: o.garantia.trim(), notas: o.notas.trim() })),
        });
        persistLocalGemelo(g);
        if (state.backendSupportsIntranet) syncCurrentToCloud();
        alert('✅ Comparativo guardado en la ficha del edificio.');
        renderCmpModal();
      };
    };

    renderCmpModal();
  }

  function renderVotacionesSlideHtml(g, qCtx) {
    if (!g.asamblea) g.asamblea = {};
    if (!Array.isArray(g.asamblea.votaciones)) g.asamblea.votaciones = [];
    const motions = g.asamblea.votaciones;
    let activeMotion = motions.find((m) => m.id === state.activeVoteId) || motions[0] || null;
    if (activeMotion) state.activeVoteId = activeMotion.id;

    let bodyHtml =
      '<div class="vote-motion-card no-print">' +
        '<form id="vote-new-form" class="row-actions" style="flex-wrap:wrap;gap:8px;">' +
          '<input type="text" id="vote-new-title" placeholder="Nueva moción a votar (ej. Ratificación Administración GCO 2027)..." style="flex:2;min-width:240px;" required>' +
          '<select id="vote-new-rule" class="select-quick" style="min-width:210px;">' +
            '<option value="mayoria_presentes">Mayoría presentes (&gt;50% presentes)</option>' +
            '<option value="mayoria_total">Mayoría edificio (≥50% total)</option>' +
            '<option value="reforzado_66">Quórum reforzado (≥66% total)</option>' +
          '</select>' +
          '<button type="submit" class="btn-emerald btn-sm">+ Crear Moción</button>' +
        '</form>' +
      '</div>';

    if (motions.length > 0 && activeMotion) {
      const st = evaluateVoteStats(activeMotion, qCtx);
      const statusBadge = st.aprobado
        ? '<span class="badge-pill">✅ APROBADA</span>'
        : (st.cFavor + st.cContra + st.cAbst === 0 ? '<span class="badge-pill badge-muted">⏳ SIN VOTOS</span>' : '<span class="badge-pill badge-warn">⚠️ NO ALCANZA QUÓRUM</span>');

      bodyHtml +=
        '<div class="row-actions no-print" style="justify-content:space-between;flex-wrap:wrap;margin-bottom:10px;">' +
          '<select id="vote-select-motion" class="select-quick" style="min-width:260px;">' +
            motions.map((m) => '<option value="' + esc(m.id) + '"' + (m.id === activeMotion.id ? ' selected' : '') + '>' + esc(m.titulo) + '</option>').join('') +
          '</select>' +
          '<div class="row-actions">' +
            '<button type="button" id="btn-vote-qr-modal" class="btn-accent btn-sm">📱 QR / Conteo Rápido</button>' +
            '<button type="button" id="btn-vote-all-favor" class="btn-emerald btn-sm">✓ Todos A favor</button>' +
            '<button type="button" id="btn-vote-clear" class="btn-ghost btn-sm">↺ Limpiar</button>' +
            '<button type="button" id="btn-vote-copy" class="btn-ghost btn-sm">📋 Copiar para Acta</button>' +
            '<button type="button" id="btn-vote-save-cloud" class="btn-ghost btn-sm">💾 Guardar</button>' +
            '<button type="button" id="btn-vote-delete" class="btn-ghost btn-sm">🗑️</button>' +
          '</div>' +
        '</div>' +
        '<div class="vote-motion-card">' +
          '<div class="row-actions" style="justify-content:space-between;">' +
            '<div><strong style="font-size:1.05rem;">' + esc(activeMotion.titulo) + '</strong><div class="muted-text" style="font-size:0.78rem;">Regla: ' + esc(st.reglaLabel) + ' · Base: ' + qCtx.presentCount + ' unid. presentes (' + qCtx.quorumPct.toFixed(2) + '% derechos)</div></div>' +
            statusBadge +
          '</div>' +
          '<div class="vote-progress-bar">' +
            '<div class="vote-seg-favor" style="width:' + st.favorPresentesPct + '%"></div>' +
            '<div class="vote-seg-contra" style="width:' + st.contraPresentesPct + '%"></div>' +
            '<div class="vote-seg-abst" style="width:' + st.abstPresentesPct + '%"></div>' +
          '</div>' +
          '<div class="kpi-strip" style="margin-bottom:0;">' +
            '<div class="kpi-box"><div class="kpi-label">A Favor</div><div class="kpi-val" style="color:var(--emerald);font-size:1.2rem;">' + st.favorPresentesPct.toFixed(2) + '% pres.</div><div class="kpi-sub">' + st.cFavor + ' unid. · ' + st.favorTotalPct.toFixed(2) + '% edificio</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">En Contra</div><div class="kpi-val" style="color:#FCA5A5;font-size:1.2rem;">' + st.contraPresentesPct.toFixed(2) + '% pres.</div><div class="kpi-sub">' + st.cContra + ' unid. · ' + st.contraTotalPct.toFixed(2) + '% edificio</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Abstención</div><div class="kpi-val" style="color:#CBD5E1;font-size:1.2rem;">' + st.abstPresentesPct.toFixed(2) + '% pres.</div><div class="kpi-sub">' + st.cAbst + ' unid. · ' + st.cSinVoto + ' sin marcar</div></div>' +
          '</div>' +
        '</div>';

      if (qCtx.presentUnits.length === 0) {
        bodyHtml +=
          '<div class="status-banner" style="margin:8px 0 0;">⚠️ <span>No hay unidades acreditadas en Quórum todavía.</span>' +
          '<button type="button" id="btn-go-quorum-slide" class="btn-emerald btn-sm">Ir a Calculadora de Quórum</button></div>';
      } else {
        bodyHtml +=
          '<p class="muted-text" style="font-size:0.8rem;margin:6px 0 0;">Toca cada unidad acreditada para ciclar su voto (<strong>A favor → En contra → Abstención → Sin voto</strong>):</p>' +
          '<div class="vote-unit-grid">' +
            qCtx.presentUnits.map((q) => {
              const v = (activeMotion.votos && activeMotion.votos[q.codigo]) || '';
              const cls = v ? (' vote-' + v) : '';
              const tag = v === 'favor' ? '✓ Favor' : (v === 'contra' ? '✕ Contra' : (v === 'abstencion' ? '— Abst.' : 'Pendiente'));
              const pctTxt = q.prorrateo ? ((q.prorrateo * 100).toFixed(2) + '%') : '';
              return '<button type="button" class="vote-unit-btn' + cls + '" data-vote-unit="' + esc(q.codigo) + '"><strong>' + esc(q.codigo) + '</strong><br><span>' + tag + (pctTxt ? (' · ' + pctTxt) : '') + '</span></button>';
            }).join('') +
          '</div>';
      }
    } else {
      bodyHtml += '<p class="muted-text">Crea una moción arriba (ej. aprobación de balance, presupuesto 2027 o elección de comité) para registrar la votación ponderada por derechos en vivo.</p>';
    }

    return bodyHtml;
  }

  function openAsambleaConfigModal(g) {
    const asamb = g.asamblea || {};
    let cfg = getAsambleaSlidesConfig(g).map((x) => Object.assign({}, x));

    const renderListHtml = () => cfg.map((item, idx) => (
      '<div class="asamblea-cfg-row" data-cfg-idx="' + idx + '">' +
        '<label><input type="checkbox" class="cfg-vis" data-idx="' + idx + '"' + (item.visible ? ' checked' : '') + '> <span>' + (idx + 1) + '. ' + esc(item.label) + '</span></label>' +
        '<div class="row-actions">' +
          '<button type="button" class="btn-ghost btn-sm cfg-up" data-idx="' + idx + '"' + (idx === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button type="button" class="btn-ghost btn-sm cfg-down" data-idx="' + idx + '"' + (idx === cfg.length - 1 ? ' disabled' : '') + '>↓</button>' +
        '</div>' +
      '</div>'
    )).join('');

    openModal(
      'Configurar Modo Asamblea — ' + g.nombre,
      '<form id="asamblea-cfg-form" class="stack-form">' +
        '<div class="two-col-grid">' +
          '<label class="field"><span>Título de la Asamblea</span><input type="text" id="cfg-asamb-titulo" value="' + esc(asamb.titulo || ('Asamblea — ' + g.nombre)) + '"></label>' +
          '<label class="field"><span>Mes Inicio Gestión GCO (línea en gráfico IPC)</span><input type="month" id="cfg-fecha-gco" value="' + esc(asamb.fechaInicioGco || '') + '"></label>' +
        '</div>' +
        '<div class="two-col-grid">' +
          '<label class="field"><span>Orden del Día (1 punto por línea)</span><textarea id="cfg-orden-dia" rows="4">' + esc((asamb.ordenDelDia || []).join('\n')) + '</textarea></label>' +
          '<label class="field"><span>Próximos Pasos Propuestos (1 por línea)</span><textarea id="cfg-proximos-pasos" rows="4">' + esc((asamb.proximosPasos || []).join('\n')) + '</textarea></label>' +
        '</div>' +
        '<div class="row-actions" style="justify-content:space-between;margin-top:6px;">' +
          '<strong>Láminas activas y orden de proyección</strong>' +
          '<button type="button" id="btn-cfg-reset" class="btn-ghost btn-sm">↺ Restaurar orden por defecto</button>' +
        '</div>' +
        '<div id="cfg-slides-list" class="asamblea-cfg-list">' + renderListHtml() + '</div>' +
        '<div class="row-actions" style="justify-content:flex-end;margin-top:12px;">' +
          '<button type="submit" class="btn-emerald">💾 Aplicar y Guardar en Gemelo</button>' +
        '</div>' +
      '</form>'
    );

    const bindListEvents = () => {
      const listEl = $('cfg-slides-list');
      listEl.querySelectorAll('.cfg-vis').forEach((chk) => {
        chk.addEventListener('change', () => {
          cfg[Number(chk.getAttribute('data-idx'))].visible = chk.checked;
        });
      });
      listEl.querySelectorAll('.cfg-up').forEach((b) => {
        b.addEventListener('click', () => {
          const i = Number(b.getAttribute('data-idx'));
          if (i <= 0) return;
          const tmp = cfg[i - 1]; cfg[i - 1] = cfg[i]; cfg[i] = tmp;
          listEl.innerHTML = renderListHtml();
          bindListEvents();
        });
      });
      listEl.querySelectorAll('.cfg-down').forEach((b) => {
        b.addEventListener('click', () => {
          const i = Number(b.getAttribute('data-idx'));
          if (i >= cfg.length - 1) return;
          const tmp = cfg[i + 1]; cfg[i + 1] = cfg[i]; cfg[i] = tmp;
          listEl.innerHTML = renderListHtml();
          bindListEvents();
        });
      });
    };
    bindListEvents();

    $('btn-cfg-reset').addEventListener('click', () => {
      cfg = ASAMBLEA_SLIDE_CATALOG.map((c) => ({ id: c.id, label: c.label, visible: true }));
      $('cfg-slides-list').innerHTML = renderListHtml();
      bindListEvents();
    });

    $('asamblea-cfg-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      if (!g.asamblea) g.asamblea = {};
      g.asamblea.titulo = $('cfg-asamb-titulo').value.trim() || ('Asamblea — ' + g.nombre);
      g.asamblea.fechaInicioGco = $('cfg-fecha-gco').value.trim();
      g.asamblea.ordenDelDia = $('cfg-orden-dia').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      g.asamblea.proximosPasos = $('cfg-proximos-pasos').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      g.asamblea.slidesConfig = cfg.map((c) => ({ id: c.id, visible: Boolean(c.visible) }));
      persistLocalGemelo(g);
      closeModal();
      renderTabFinanzas();
      renderTabAsamblea();
      syncCurrentToCloud();
    });
  }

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

    const qCtx = buildQuorumContext(g);
    const quorumUnits = qCtx.quorumUnits;
    const totalQuorum = qCtx.totalQuorum;
    const useProrrateo = qCtx.useProrrateo;
    const presentCount = qCtx.presentCount;
    const quorumPct = qCtx.quorumPct;

    const fin = g.finanzasGC;
    const finMeses = (fin && fin.meses) || [];
    const lastFinPer = pickDefaultFinPeriod(finMeses);
    const lastFin = finMeses.find((m) => m.periodo === lastFinPer) || (finMeses.length ? finMeses[finMeses.length - 1] : null);

    const slidesById = {
      portada: {
        id: 'portada',
        baseTitle: 'Portada y Ficha Ejecutiva del Edificio',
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
      orden: {
        id: 'orden',
        baseTitle: 'Tabla / Orden del Día',
        html:
          '<p class="muted-text">Temario estructurado para la sesión:</p>' +
          '<div class="ops-list" style="margin-top:12px;">' +
            ((asamb.ordenDelDia && asamb.ordenDelDia.length) ? asamb.ordenDelDia : ['1. Quórum', '2. Balance de Gestión GCO', '3. Gasto Común (IPC), Egresos y Morosidad', '4. Votaciones y Acuerdos']).map((t) => '<div class="ops-row" style="font-size:1.05rem;padding:14px;">' + esc(t) + '</div>').join('') +
          '</div>',
      },
      quorum: {
        id: 'quorum',
        baseTitle: 'Calculadora de Quórum en Vivo por Derechos (Ley 21.442)',
        html:
          '<div class="kpi-strip">' +
            '<div class="kpi-box"><div class="kpi-label">Unidades Presentes / Poder</div><div class="kpi-val">' + presentCount + ' / ' + totalQuorum + '</div><div class="kpi-sub">Hábiles c/ voto (Art. 15): ' + qCtx.habilPresentCount + ' (' + qCtx.habilQuorumPct.toFixed(1) + '%)</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">% Derechos Representados</div><div class="kpi-val" style="color:' + (quorumPct >= 33 ? 'var(--emerald)' : 'var(--amber)') + ';">' + quorumPct.toFixed(2) + '%</div><div class="kpi-sub">' + (useProrrateo ? 'Cálculo exacto por prorrateo' : 'Cálculo equitativo por unidad') + '</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Asamblea Ordinaria (≥33%)</div><div class="kpi-val" style="font-size:1.1rem;">' + (quorumPct >= 33 ? '✓ Constituye' : 'En espera') + '</div></div>' +
            '<div class="kpi-box"><div class="kpi-label">Extraordinaria (≥50% / 66%)</div><div class="kpi-val" style="font-size:1.1rem;">' + (quorumPct >= 66 ? '✓ Quórum Reforzado' : (quorumPct >= 50 ? '✓ Mayoría Absoluta' : 'Bajo 50%')) + '</div></div>' +
          '</div>' +
          '<div class="row-actions no-print" style="justify-content:space-between;"><p class="muted-text">Toca cada unidad a medida que acreditan asistencia o poder (marcadas Art. 15 = inhabilitadas de voto sin convenio):</p><button type="button" id="btn-clear-quorum" class="btn-ghost btn-sm">Limpiar marcas</button></div>' +
          '<div class="quorum-grid">' +
            (quorumUnits.length > 0
              ? quorumUnits.map((q) => {
                  const key = g.edificioId + ':' + q.codigo;
                  const on = Boolean(state.quorumPresentMap[key]);
                  const pctTxt = q.prorrateo ? ('<br><span style="font-size:0.68rem;opacity:0.78;">' + (q.prorrateo * 100).toFixed(2) + '%</span>') : '';
                  const inhTag = !q.esHabil ? '<span class="quorum-inhabil-tag">Inhábil Art.15</span>' : '';
                  return '<button type="button" class="quorum-unit' + (on ? ' present' : '') + (!q.esHabil ? ' inhabil' : '') + '" data-qkey="' + esc(key) + '">' + esc(q.codigo) + pctTxt + inhTag + '</button>';
                }).join('')
              : '<p class="muted-text">Carga los pisos y unidades del edificio para marcar asistencia unidad por unidad.</p>') +
          '</div>',
      },
      balance_gco: {
        id: 'balance_gco',
        baseTitle: 'Balance de Gestión Operativa GCO',
        html: renderBalanceGcoSlideHtml(g, equipos),
      },
      antes_despues: {
        id: 'antes_despues',
        baseTitle: 'Antes vs. Después de GCO',
        html: renderAntesDespuesSlideHtml(g),
      },
      estado_tecnico: {
        id: 'estado_tecnico',
        baseTitle: 'Estado Técnico y Trazabilidad GCO App',
        html: (function () {
          const ctMap = (f && f.contratosEquipos) || {};
          return (
            '<div class="kpi-strip">' +
              '<div class="kpi-box"><div class="kpi-label">Equipos Monitoreados</div><div class="kpi-val">' + equipos.length + '</div></div>' +
              '<div class="kpi-box"><div class="kpi-label">Al Día (Verde)</div><div class="kpi-val" style="color:var(--emerald);">' + equipos.filter((e) => e.semaforo && e.semaforo.color === 'verde').length + '</div></div>' +
              '<div class="kpi-box"><div class="kpi-label">Tickets Abiertos</div><div class="kpi-val">' + tickets.length + '</div></div>' +
              '<div class="kpi-box"><div class="kpi-label">Cotizaciones</div><div class="kpi-val">' + cotiz.length + '</div></div>' +
            '</div>' +
            '<div class="ops-list" style="max-height:280px;">' +
              equipos.map((eq) => {
                const ct = ctMap[eq.equipoId];
                return '<div class="ops-row clickable" data-asamb-eq="' + esc(eq.equipoId) + '"><strong>' + esc(eq.nombre) + '</strong> · ' + esc(eq.empresa || '--') + (ct && ct.tarifaMensual ? (' · <span class="badge-pill badge-blue">' + esc(ct.tarifaMensual) + '</span>') : '') + ' <span class="badge-pill">' + esc(eq.semaforo ? eq.semaforo.etiquetaCorta : '--') + '</span></div>';
              }).join('') +
            '</div>'
          );
        })(),
      },
      finanzas_ipc: {
        id: 'finanzas_ipc',
        baseTitle: 'Gasto Común Nominal vs. IPC, Recaudación y Mora (Anonimizada)',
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
            '</div>' +
            (finMeses.length > 0
              ? '<div class="row-actions no-print" style="justify-content:space-between;margin-bottom:8px;">' +
                  '<div class="ipc-controls-row">' +
                    '<button type="button" class="chip-btn' + (state.finChartMode === 'ipc' ? ' active' : '') + '" data-asamb-fcm="ipc">Curva Nominal vs. IPC</button>' +
                    '<button type="button" class="chip-btn' + (state.finChartMode === 'bars' ? ' active' : '') + '" data-asamb-fcm="bars">Barras Recaudación</button>' +
                    (state.finChartMode === 'ipc'
                      ? '<button type="button" class="chip-btn' + (state.finChartRange === '12m' ? ' active' : '') + '" data-asamb-fcr="12m">Últimos 12m</button>' +
                        '<button type="button" class="chip-btn' + (state.finChartRange === 'all' ? ' active' : '') + '" data-asamb-fcr="all">Todo histórico</button>'
                      : '') +
                  '</div>' +
                  '<button type="button" id="btn-asamb-super8" class="btn-ghost btn-sm">🍫 Explicador Inflación (Super 8)</button>' +
                '</div>' +
                (state.finChartMode === 'ipc'
                  ? buildIpcChartHtml(finMeses, { range: state.finChartRange, fechaInicioGco: asamb.fechaInicioGco || '', chartId: 'asamb-ipc-chart' })
                  : buildFinChartSvg(finMeses))
              : '')
          : '<p class="muted-text">No hay históricos de gasto común cargados para esta comunidad.</p>',
      },
      egresos_fondos: {
        id: 'egresos_fondos',
        baseTitle: 'Estructura de Egresos, Servicios Básicos y Fondos',
        html: renderEgresosFondosSlideHtml(g, ctrlAsam, lastFin),
      },
      planos: {
        id: 'planos',
        baseTitle: 'Infraestructura por Pisos y Catastro de Planos',
        html:
          '<div class="kv-list">' +
            (g.nivelesUnidades || []).map((nv) => '<div class="kv-item"><span>' + esc(nv.codigoCorto || ('Piso ' + nv.nivel)) + '</span>' + esc(nv.nombre + ' · ' + (nv.unidades || []).length + ' unid.') + '</div>').join('') +
          '</div>' +
          '<p class="muted-text" style="margin-top:12px;">Especialidades documentadas: ' + ((g.planos && g.planos.categorias) || []).map((c) => esc(c.nombre + ' (' + c.cantidad + ')')).join(', ') + '</p>',
      },
      seguros: {
        id: 'seguros',
        baseTitle: 'Póliza de Seguros y Garantías Constructivas',
        html: (function () {
          const sins = (g.segurosGarantias && Array.isArray(g.segurosGarantias.siniestros)) ? g.segurosGarantias.siniestros.filter((s) => norm(s.estado).indexOf('cerrad') === -1) : [];
          const fechaRecLguc = f.fechaRecepcion || (g.segurosGarantias && g.segurosGarantias.lgucArt18 && g.segurosGarantias.lgucArt18.fechaRecepcion) || '';
          return (
            '<div class="kv-list">' +
              '<div class="kv-item"><span>Aseguradora / Póliza</span>' + esc((pol.aseguradora || '--') + ' N° ' + (pol.numeroPoliza || '--')) + '</div>' +
              '<div class="kv-item"><span>Cobertura / Vigencia</span>' + esc((pol.montoAseguradoUF || '--') + ' UF hasta ' + (pol.vigenciaFin || '--')) + '</div>' +
              '<div class="kv-item"><span>Garantía 5 años LGUC</span>' + esc(calcLgucStage(fechaRecLguc, 5).label) + '</div>' +
              '<div class="kv-item"><span>Garantía 10 años Estructura</span>' + esc(calcLgucStage(fechaRecLguc, 10).label) + '</div>' +
            '</div>' +
            (sins.length
              ? '<h3 style="margin:14px 0 6px;">Reclamos de Garantía / Siniestros Activos</h3><div class="ops-list">' +
                  sins.map((s) => '<div class="ops-row"><span class="badge-pill badge-warn">' + esc(s.estado || 'En gestión') + '</span> <strong>' + esc(s.titulo) + '</strong> · ' + esc(s.contraparte || '') + (s.plazoLegal ? (' (Plazo legal: ' + esc(s.plazoLegal) + ')') : '') + '</div>').join('') +
                '</div>'
              : '')
          );
        })(),
      },
      votaciones: {
        id: 'votaciones',
        baseTitle: 'Votaciones en Vivo por Prorrateo',
        html: renderVotacionesSlideHtml(g, qCtx),
      },
      acuerdos: {
        id: 'acuerdos',
        baseTitle: 'Acuerdos y Próximos Pasos',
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
    };

    const cfgSlides = getAsambleaSlidesConfig(g).filter((c) => c.visible && slidesById[c.id]);
    const activeSlides = (cfgSlides.length > 0 ? cfgSlides : [ASAMBLEA_SLIDE_CATALOG[0]]).map((c, i) => ({
      id: c.id,
      title: (i + 1) + '. ' + slidesById[c.id].baseTitle,
      html: slidesById[c.id].html,
    }));

    const idx = Math.max(0, Math.min(state.asambleaSlide, activeSlides.length - 1));
    state.asambleaSlide = idx;
    const currentSlide = activeSlides[idx];
    $('asamblea-slide-title').textContent = currentSlide.title;
    $('asamblea-counter').textContent = (idx + 1) + ' / ' + activeSlides.length;
    const stageBody = $('asamblea-slide-body');
    stageBody.innerHTML = currentSlide.html;
    wireIpcChartInteractions(stageBody);

    const clearQBtn = $('btn-clear-quorum');
    if (clearQBtn) {
      clearQBtn.addEventListener('click', () => {
        Object.keys(state.quorumPresentMap).forEach((k) => {
          if (k.indexOf(g.edificioId + ':') === 0) delete state.quorumPresentMap[k];
        });
        renderTabAsamblea();
      });
    }

    stageBody.querySelectorAll('[data-qkey]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-qkey');
        state.quorumPresentMap[k] = !state.quorumPresentMap[k];
        renderTabAsamblea();
      });
    });

    stageBody.querySelectorAll('[data-asamb-eq]').forEach((row) => {
      row.addEventListener('click', () => {
        const eqObj = equipos.find((x) => x.equipoId === row.getAttribute('data-asamb-eq'));
        if (eqObj) openEquipmentContractModal(g, eqObj);
      });
    });

    // Controles gráfico IPC dentro de Modo Asamblea
    stageBody.querySelectorAll('[data-asamb-fcm]').forEach((b) => {
      b.addEventListener('click', () => { state.finChartMode = b.getAttribute('data-asamb-fcm'); renderTabAsamblea(); });
    });
    stageBody.querySelectorAll('[data-asamb-fcr]').forEach((b) => {
      b.addEventListener('click', () => { state.finChartRange = b.getAttribute('data-asamb-fcr'); renderTabAsamblea(); });
    });
    const asambS8Btn = $('btn-asamb-super8');
    if (asambS8Btn) asambS8Btn.addEventListener('click', () => openSuper8Modal(g));

    // Controles de Votaciones en Vivo
    const voteNewForm = $('vote-new-form');
    if (voteNewForm) {
      voteNewForm.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const tit = $('vote-new-title').value.trim();
        if (!tit) return;
        if (!g.asamblea) g.asamblea = {};
        if (!Array.isArray(g.asamblea.votaciones)) g.asamblea.votaciones = [];
        const newId = 'VOT-' + Date.now();
        g.asamblea.votaciones.unshift({
          id: newId,
          fecha: new Date().toISOString().slice(0, 10),
          titulo: tit,
          regla: $('vote-new-rule').value,
          votos: {},
        });
        state.activeVoteId = newId;
        persistLocalGemelo(g);
        renderTabAsamblea();
      });
    }
    const voteSel = $('vote-select-motion');
    if (voteSel) {
      voteSel.addEventListener('change', () => { state.activeVoteId = voteSel.value; renderTabAsamblea(); });
    }
    const getActiveMotion = () => (g.asamblea && g.asamblea.votaciones || []).find((m) => m.id === state.activeVoteId);
    const btnAllFavor = $('btn-vote-all-favor');
    if (btnAllFavor) {
      btnAllFavor.addEventListener('click', () => {
        const m = getActiveMotion();
        if (!m) return;
        if (!m.votos) m.votos = {};
        qCtx.presentUnits.forEach((q) => { m.votos[q.codigo] = 'favor'; });
        persistLocalGemelo(g);
        renderTabAsamblea();
      });
    }
    const btnVoteClear = $('btn-vote-clear');
    if (btnVoteClear) {
      btnVoteClear.addEventListener('click', () => {
        const m = getActiveMotion();
        if (!m) return;
        m.votos = {};
        persistLocalGemelo(g);
        renderTabAsamblea();
      });
    }
    const btnVoteSave = $('btn-vote-save-cloud');
    if (btnVoteSave) btnVoteSave.addEventListener('click', syncCurrentToCloud);
    const btnVoteQr = $('btn-vote-qr-modal');
    if (btnVoteQr) {
      btnVoteQr.addEventListener('click', () => {
        const m = getActiveMotion();
        if (m) openLiveVoteQrModal(g, m, qCtx);
      });
    }
    const btnVoteDel = $('btn-vote-delete');
    if (btnVoteDel) {
      btnVoteDel.addEventListener('click', () => {
        const m = getActiveMotion();
        if (!m || !confirm('¿Eliminar la moción "' + m.titulo + '"?')) return;
        g.asamblea.votaciones = g.asamblea.votaciones.filter((x) => x.id !== m.id);
        state.activeVoteId = (g.asamblea.votaciones[0] && g.asamblea.votaciones[0].id) || '';
        persistLocalGemelo(g);
        renderTabAsamblea();
      });
    }
    const btnVoteCopy = $('btn-vote-copy');
    if (btnVoteCopy) {
      btnVoteCopy.addEventListener('click', () => {
        const m = getActiveMotion();
        if (!m) return;
        const st = evaluateVoteStats(m, qCtx);
        const txt =
          'MOCIÓN: ' + m.titulo + '\n' +
          'Regla: ' + st.reglaLabel + '\n' +
          'Base presente: ' + qCtx.presentCount + ' unidades (' + qCtx.quorumPct.toFixed(2) + '% derechos)\n' +
          'A favor: ' + st.favorPresentesPct.toFixed(2) + '% presentes (' + st.favorTotalPct.toFixed(2) + '% edificio, ' + st.cFavor + ' unid.)\n' +
          'En contra: ' + st.contraPresentesPct.toFixed(2) + '% presentes (' + st.contraTotalPct.toFixed(2) + '% edificio, ' + st.cContra + ' unid.)\n' +
          'Abstención: ' + st.abstPresentesPct.toFixed(2) + '% presentes (' + st.cAbst + ' unid.)\n' +
          'Resultado: ' + (st.aprobado ? 'APROBADA' : 'NO ALCANZA QUÓRUM');
        copyTextSafe(txt, 'Resultado de votación copiado para el Acta.');
      });
    }
    const btnGoQuorum = $('btn-go-quorum-slide');
    if (btnGoQuorum) {
      btnGoQuorum.addEventListener('click', () => {
        const qIdx = activeSlides.findIndex((s) => s.id === 'quorum');
        if (qIdx !== -1) { state.asambleaSlide = qIdx; renderTabAsamblea(); }
      });
    }
    stageBody.querySelectorAll('[data-vote-unit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = getActiveMotion();
        if (!m) return;
        if (!m.votos) m.votos = {};
        const u = btn.getAttribute('data-vote-unit');
        const cur = m.votos[u] || '';
        const next = cur === '' ? 'favor' : (cur === 'favor' ? 'contra' : (cur === 'contra' ? 'abstencion' : ''));
        if (next) m.votos[u] = next;
        else delete m.votos[u];
        persistLocalGemelo(g);
        renderTabAsamblea();
      });
    });

    $('asamblea-dots').innerHTML = activeSlides.map((s, i) => (
      '<button type="button" class="slide-pill' + (i === idx ? ' active' : '') + '" data-slide="' + i + '" title="' + esc(s.title) + '">' + (i + 1) + '</button>'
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
      clearSensitiveLocalStorage();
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
      if (state.activeLayer === 'agua') state.aguaTimelinePeriod = ev.target.value;
      else state.timelinePeriod = ev.target.value;
      renderTabEdificio();
    });
    $('btn-play-timeline').addEventListener('click', () => {
      const g = getCurrentGemelo();
      if (state.activeLayer === 'agua') {
        const mMeses = (g && g.finanzasGC && g.finanzasGC.medidores && g.finanzasGC.medidores.meses) || [];
        if (mMeses.length === 0) return;
        if (state.timelineTimer) {
          clearInterval(state.timelineTimer);
          state.timelineTimer = null;
          $('btn-play-timeline').textContent = '▶ Reproducir';
          return;
        }
        let idx = Math.max(0, mMeses.findIndex((m) => m.p === state.aguaTimelinePeriod));
        $('btn-play-timeline').textContent = '⏸ Pausar';
        state.timelineTimer = setInterval(() => {
          idx = (idx + 1) % mMeses.length;
          state.aguaTimelinePeriod = mMeses[idx].p;
          renderTabEdificio();
        }, 900);
        return;
      }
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
        if (window.GcoBuilding3D) {
          if (tab === 'edificio' && state.buildingViewMode === '3d') {
            window.GcoBuilding3D.setActive(true);
            window.GcoBuilding3D.resize();
          } else {
            window.GcoBuilding3D.setActive(false);
          }
        }
        if (tab === 'directorio') renderTabDirectorio();
        if (tab === 'calendario') renderTabCalendario();
        if (tab === 'conciliacion') {
          renderTabConciliacion();
          maybeAutoLoadCloudConcilInbox(getCurrentGemelo());
        }
      });
    });

    // Controles Calendario Consolidado de Cartera
    if ($('cartera-cal-view')) {
      $('cartera-cal-view').querySelectorAll('[data-ccal-view]').forEach((b) => {
        b.addEventListener('click', () => {
          state.carteraCalView = b.getAttribute('data-ccal-view') || 'upcoming';
          renderCarteraCalendar();
        });
      });
    }
    if ($('cartera-cal-edif')) {
      $('cartera-cal-edif').addEventListener('change', (ev) => {
        state.carteraCalEdif = ev.target.value || 'ALL';
        renderCarteraCalendar();
      });
    }
    if ($('cartera-cal-cat')) {
      $('cartera-cal-cat').addEventListener('change', (ev) => {
        state.carteraCalCat = ev.target.value || 'ALL';
        renderCarteraCalendar();
      });
    }
    if ($('btn-ccal-prev')) $('btn-ccal-prev').addEventListener('click', () => { state.carteraCalMonth = shiftMonthYm(state.carteraCalMonth, -1); renderCarteraCalendar(); });
    if ($('btn-ccal-next')) $('btn-ccal-next').addEventListener('click', () => { state.carteraCalMonth = shiftMonthYm(state.carteraCalMonth, 1); renderCarteraCalendar(); });
    if ($('btn-ccal-today')) $('btn-ccal-today').addEventListener('click', () => { state.carteraCalMonth = new Date().toISOString().slice(0, 7); renderCarteraCalendar(); });
    if ($('btn-ccal-ics')) {
      $('btn-ccal-ics').addEventListener('click', () => {
        const evs = collectPortfolioCalendarEvents(state.carteraCalMonth);
        exportEventsToIcs(evs, 'GCO_Cartera_Vencimientos.ics');
      });
    }

    // Controles Calendario por Comunidad
    if ($('btn-bcal-prev')) $('btn-bcal-prev').addEventListener('click', () => { state.bldCalMonth = shiftMonthYm(state.bldCalMonth, -1); renderTabCalendario(); });
    if ($('btn-bcal-next')) $('btn-bcal-next').addEventListener('click', () => { state.bldCalMonth = shiftMonthYm(state.bldCalMonth, 1); renderTabCalendario(); });
    if ($('btn-bcal-today')) $('btn-bcal-today').addEventListener('click', () => { state.bldCalMonth = new Date().toISOString().slice(0, 7); renderTabCalendario(); });
    if ($('btn-bcal-add')) $('btn-bcal-add').addEventListener('click', () => openAddCalendarEventModal(getCurrentGemelo()));
    if ($('btn-bcal-seed')) $('btn-bcal-seed').addEventListener('click', () => seedStandardCalendarForBuilding(getCurrentGemelo()));
    if ($('btn-bcal-ics')) {
      $('btn-bcal-ics').addEventListener('click', () => {
        const g = getCurrentGemelo();
        if (!g) return;
        const evs = collectBuildingCalendarEvents(g, state.bldCalMonth);
        exportEventsToIcs(evs, 'GCO_Calendario_' + (g.edificioId || 'Comunidad') + '.ics');
      });
    }

    // Controles Visor 3D
    if ($('building-view-mode')) {
      $('building-view-mode').querySelectorAll('[data-view-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.buildingViewMode = btn.getAttribute('data-view-mode') || '3d';
          renderTabEdificio();
        });
      });
    }
    if ($('slider-explode-3d')) {
      $('slider-explode-3d').addEventListener('input', (ev) => {
        state.explode3d = Number(ev.target.value) || 0;
        if ($('explode-3d-val')) $('explode-3d-val').textContent = state.explode3d + '%';
        if (window.GcoBuilding3D) window.GcoBuilding3D.setExplode(state.explode3d / 100);
      });
    }
    document.querySelectorAll('[data-cam-3d]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (window.GcoBuilding3D) window.GcoBuilding3D.setCameraPreset(btn.getAttribute('data-cam-3d'));
      });
    });
    if ($('btn-autorotate-3d')) {
      $('btn-autorotate-3d').addEventListener('click', () => {
        state.autoRotate3d = !state.autoRotate3d;
        $('btn-autorotate-3d').classList.toggle('active-3d', state.autoRotate3d);
        if (window.GcoBuilding3D) window.GcoBuilding3D.setAutoRotate(state.autoRotate3d);
      });
    }
    if ($('btn-tour-3d')) {
      $('btn-tour-3d').addEventListener('click', () => toggleTour3D(false));
    }
    if ($('btn-site-3d')) {
      $('btn-site-3d').addEventListener('click', () => {
        state.showSite3d = !state.showSite3d;
        $('btn-site-3d').classList.toggle('active-3d', state.showSite3d);
        if (window.GcoBuilding3D) window.GcoBuilding3D.setShowSite(state.showSite3d);
      });
    }
    if ($('btn-mep-3d')) {
      $('btn-mep-3d').addEventListener('click', () => {
        state.showMep3d = !state.showMep3d;
        $('btn-mep-3d').classList.toggle('active-3d', state.showMep3d);
        if (window.GcoBuilding3D) window.GcoBuilding3D.setShowMep(state.showMep3d);
      });
    }

    const btnGlobalSearch = $('btn-global-search');
    if (btnGlobalSearch) btnGlobalSearch.addEventListener('click', openGlobalSearchModal);
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
        if (!state.token || $('view-login') && !$('view-login').classList.contains('hidden')) return;
        e.preventDefault();
        openGlobalSearchModal();
      }
    });
    const searchDirInp = $('search-directorio');
    if (searchDirInp) {
      searchDirInp.addEventListener('input', () => {
        state.dirSearch = searchDirInp.value;
        renderTabDirectorio();
      });
    }
    const btnAddDirContact = $('btn-add-dir-contact');
    if (btnAddDirContact) btnAddDirContact.addEventListener('click', () => openAddDirectoryContactModal(getCurrentGemelo()));
    const btnLoadBotDir = $('btn-load-bot-dir');
    if (btnLoadBotDir) btnLoadBotDir.addEventListener('click', () => loadBotDirectoryForBuilding(getCurrentGemelo(), true));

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

    // Asistente Alta de Nuevo Edificio en 15 Minutos (Wizard IA + Excel Prorrateos Local)
    $('btn-new-gemelo').addEventListener('click', () => {
      const wizardState = {
        fichaLegalExtra: {},
        segurosGarantias: null,
        calendarioHitos: [],
        nivelesUnidades: [],
        prorrateosFinanzas: null,
        kbSeedText: '',
      };

      const readFileAsBase64 = (file) => new Promise((resolve, reject) => {
        if (!file) return resolve('');
        if (file.size > 8 * 1024 * 1024) return reject(new Error(file.name + ' supera 8 MB.'));
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || '').replace(/^data:[^;]+;base64,/, ''));
        r.onerror = () => reject(new Error('No se pudo leer ' + file.name));
        r.readAsDataURL(file);
      });

      const parseProrrateoExcelLocal = async (file) => {
        if (!file || typeof XLSX === 'undefined') return null;
        const ab = await file.arrayBuffer();
        const wb = XLSX.read(ab, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true });
        let hdrIdx = -1;
        let colU = -1;
        let colP = -1;
        for (let i = 0; i < Math.min(25, rows.length); i++) {
          const r = rows[i] || [];
          const normR = r.map((c) => norm(String(c || '')));
          const iu = normR.findIndex((x) => /^(unidad|depto|departamento|propiedad|numero|nro|n°)/.test(x));
          const ip = normR.findIndex((x) => /prorrateo|alicuota|alícuota|porcentaje/.test(x));
          if (iu >= 0 && ip >= 0) {
            hdrIdx = i; colU = iu; colP = ip; break;
          }
        }
        if (hdrIdx < 0) {
          throw new Error('No se encontraron columnas "Unidad/Depto" y "Prorrateo/Alícuota" en ' + file.name);
        }
        const items = [];
        for (let i = hdrIdx + 1; i < rows.length; i++) {
          const r = rows[i] || [];
          const uRaw = String(r[colU] || '').trim();
          if (!uRaw || /^total/i.test(uRaw)) continue;
          const pRaw = r[colP];
          let pct = Number(String(pRaw || '').replace('%', '').replace(',', '.'));
          if (!Number.isFinite(pct) || pct <= 0) continue;
          items.push({ u: uRaw, pctRaw: pct });
        }
        const sumRaw = items.reduce((a, x) => a + x.pctRaw, 0);
        const isDecimal = sumRaw > 0 && sumRaw <= 1.5;
        const normalized = items.map((x) => ({
          u: x.u,
          pct: Math.round((isDecimal ? x.pctRaw * 100 : x.pctRaw) * 10000) / 10000,
        }));
        const sumPct = Math.round(normalized.reduce((a, x) => a + x.pct, 0) * 100) / 100;
        const byFloor = {};
        normalized.forEach((it) => {
          const digits = it.u.replace(/\D/g, '');
          const floor = digits.length >= 3 ? digits.slice(0, digits.length - 2) : '1';
          if (!byFloor[floor]) byFloor[floor] = [];
          byFloor[floor].push({ numero: it.u, prorrateoPct: it.pct });
        });
        const niveles = Object.keys(byFloor).sort((a, b) => Number(a) - Number(b)).map((fl) => ({
          nivel: 'Piso ' + fl,
          unidades: byFloor[fl],
        }));
        return { count: normalized.length, sumPct, pisosCount: niveles.length, niveles, unidades: normalized };
      };

      openModal(
        '🧙‍♂️ Asistente Alta Rápida de Comunidad (Wizard 15 Min)',
        '<p class="muted-text" style="margin-top:0;font-size:0.83rem;">Crea la comunidad en Sheets, equipos base, carpetas Drive, niveles/alícuotas, póliza, hitos y base IA inicial.</p>' +
        '<div class="wizard-upload-box">' +
          '<strong style="font-size:0.85rem;">📂 Paso 1 (Opcional): Autocompletar desde Documentos (IA + Excel Local)</strong>' +
          '<div class="two-col-grid" style="margin-top:8px;">' +
            '<label class="field"><span>Reglamento Copropiedad (.pdf)</span><input type="file" id="wiz-pdf-reg" accept=".pdf,application/pdf"></label>' +
            '<label class="field"><span>Póliza de Seguro (.pdf)</span><input type="file" id="wiz-pdf-pol" accept=".pdf,application/pdf"></label>' +
          '</div>' +
          '<label class="field" style="margin-top:6px;"><span>Excel Unidades / Prorrateos CF o Kastor (.xlsx/.xls — 100% local, cero PII)</span><input type="file" id="wiz-xls-prorr" accept=".xlsx,.xls,.csv"></label>' +
          '<div class="row-actions" style="margin-top:8px;justify-content:space-between;flex-wrap:wrap;">' +
            '<button type="button" id="btn-wiz-analyze" class="btn-accent btn-sm">✨ Analizar y Autocompletar</button>' +
            '<span id="wiz-status" class="muted-text" style="font-size:0.78rem;"></span>' +
          '</div>' +
        '</div>' +
        '<form id="new-gemelo-form" class="stack-form">' +
          '<div class="two-col-grid">' +
            '<label class="field"><span>Edificio_ID (código único)</span><input name="edificioId" placeholder="Ej. TH-COSTAMAR" required></label>' +
            '<label class="field"><span>Comuna</span><input name="comuna" value="Concepción" required></label>' +
            '<label class="field"><span>RUT Comunidad (opcional)</span><input name="rutComunidad" placeholder="Ej. 53.123.456-7"></label>' +
            '<label class="field"><span>Total Unidades</span><input name="totalUnidades" type="number" min="0" placeholder="Ej. 80"></label>' +
            '<label class="field"><span>Plataforma Financiera</span><select name="plataformaFinanciera"><option value="ComunidadFeliz">ComunidadFeliz</option><option value="Kastor">Kastor</option><option value="Kastor / TCEL">Kastor / TCEL</option><option value="Otra">Otra</option></select></label>' +
          '</div>' +
          '<label class="field"><span>Nombre Oficial</span><input name="nombre" placeholder="Ej. Edificio Costa Mar" required></label>' +
          '<label class="field"><span>Dirección</span><input name="direccion" placeholder="Calle / N° / Sector"></label>' +
          '<div class="two-col-grid">' +
            '<label class="field"><span>Pisos Habitacionales (auto 2D/3D)</span><input name="pisosHab" type="number" min="0" max="60" placeholder="Ej. 10"></label>' +
            '<label class="field"><span>Deptos por Piso</span><input name="deptosPorPiso" type="number" min="0" max="30" placeholder="Ej. 6"></label>' +
            '<label class="field"><span>Subterráneos</span><input name="subterraneos" type="number" min="0" max="6" value="1"></label>' +
            '<label class="field"><span>Banco GGCC</span><input name="bancoNombre" placeholder="Ej. Scotiabank / Banco Chile"></label>' +
            '<label class="field"><span>N° Cuenta GGCC</span><input name="bancoCuenta" placeholder="Ej. 991250751"></label>' +
            '<label class="field"><span>Correo Pagos GGCC</span><input name="correoPagos" placeholder="Ej. pagos@comunidad.cl"></label>' +
          '</div>' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:0.86rem;"><input type="checkbox" name="crearEquiposBase" checked> Crear 12 equipos/certificaciones base (IDs normalizados sin duplicados)</label>' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:0.86rem;"><input type="checkbox" name="crearCarpetaDrive" checked> Crear carpeta jerárquica en Google Drive (Planos, Docs, Rondas, Actas)</label>' +
          '<button type="submit" id="btn-onboard-submit" class="btn-emerald">🚀 Crear Comunidad Completa</button>' +
        '</form>'
      );

      const wizBtn = $('btn-wiz-analyze');
      const wizStatus = $('wiz-status');
      wizBtn.onclick = async () => {
        const regFile = $('wiz-pdf-reg').files[0];
        const polFile = $('wiz-pdf-pol').files[0];
        const xlsFile = $('wiz-xls-prorr').files[0];
        if (!regFile && !polFile && !xlsFile) {
          wizStatus.textContent = 'Adjunta al menos un PDF o el Excel de unidades/prorrateos.';
          return;
        }
        wizBtn.disabled = true;
        wizBtn.textContent = 'Analizando...';
        const msgs = [];
        try {
          const fm = $('new-gemelo-form');
          if (xlsFile) {
            const px = await parseProrrateoExcelLocal(xlsFile);
            if (px) {
              wizardState.nivelesUnidades = px.niveles;
              wizardState.prorrateosFinanzas = { fuente: xlsFile.name, sumPct: px.sumPct, count: px.count, unidades: px.unidades };
              if (fm && (!fm.totalUnidades.value || Number(fm.totalUnidades.value) === 0)) {
                fm.totalUnidades.value = px.count;
              }
              msgs.push('Excel: ' + px.count + ' unid. (' + px.sumPct + '%, ' + px.pisosCount + ' pisos)');
            }
          }
          if ((regFile || polFile) && state.backendSupportsIntranet) {
            const [regB64, polB64] = await Promise.all([readFileAsBase64(regFile), readFileAsBase64(polFile)]);
            const res = await apiPost({
              action: 'aiExtractNewCommunityDraft',
              token: state.token,
              nombreHint: fm ? fm.nombre.value.trim() : '',
              reglamentoBase64: regB64,
              reglamentoMime: regFile ? (regFile.type || 'application/pdf') : '',
              polizaBase64: polB64,
              polizaMime: polFile ? (polFile.type || 'application/pdf') : '',
            });
            if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo extraer datos con IA.');
            const d = res.draft || {};
            if (d.nombre && fm && !fm.nombre.value.trim()) fm.nombre.value = d.nombre;
            if (d.comuna && fm) fm.comuna.value = d.comuna;
            if (d.direccion && fm && !fm.direccion.value.trim()) fm.direccion.value = d.direccion;
            if (d.rutComunidad && fm && !fm.rutComunidad.value.trim()) fm.rutComunidad.value = d.rutComunidad;
            if (d.totalUnidades && fm && !fm.totalUnidades.value) fm.totalUnidades.value = Number(d.totalUnidades);
            if (d.plataformaFinanciera && fm) {
              const pOpt = ['ComunidadFeliz', 'Kastor', 'Kastor / TCEL', 'Otra'].find((o) => norm(o).indexOf(norm(d.plataformaFinanciera)) !== -1);
              if (pOpt) fm.plataformaFinanciera.value = pOpt;
            }
            if (d.banco || d.cuentaBancaria || d.correoPagos) {
              wizardState.fichaLegalExtra.reglasConciliacion = {
                bancoNombre: d.banco || '',
                bancoCuenta: d.cuentaBancaria || '',
                correoPagos: d.correoPagos || '',
              };
            }
            if (d.poliza && (d.poliza.aseguradora || d.poliza.numeroPoliza || d.poliza.vigenciaFin)) {
              wizardState.segurosGarantias = { poliza: d.poliza, siniestros: [] };
            }
            if (Array.isArray(d.hitosCalendario) && d.hitosCalendario.length > 0) {
              wizardState.calendarioHitos = d.hitosCalendario;
            }
            if (d.resumenReglamento) {
              wizardState.kbSeedText = d.resumenReglamento;
            }
            msgs.push('IA OK (' + (wizardState.calendarioHitos.length) + ' hitos)');
          }
          wizStatus.textContent = '✅ ' + msgs.join(' · ');
        } catch (err) {
          wizStatus.textContent = '⚠️ ' + err.message;
        } finally {
          wizBtn.disabled = false;
          wizBtn.textContent = '✨ Analizar y Autocompletar';
        }
      };

      $('new-gemelo-form').onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        const id = f.edificioId.value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
        const nom = f.nombre.value.trim();
        const com = f.comuna.value.trim();
        const dir = f.direccion.value.trim();
        const rut = f.rutComunidad.value.trim();
        const tot = Number(f.totalUnidades.value || 0);
        const plat = (f.plataformaFinanciera && f.plataformaFinanciera.value) || 'ComunidadFeliz';
        const pisosHab = Number((f.pisosHab && f.pisosHab.value) || 0);
        const deptosPP = Number((f.deptosPorPiso && f.deptosPorPiso.value) || 0);
        const subts = Math.max(0, Number((f.subterraneos && f.subterraneos.value) || 0));
        const bNom = (f.bancoNombre && f.bancoNombre.value.trim()) || '';
        const bCta = (f.bancoCuenta && f.bancoCuenta.value.trim()) || '';
        const bMail = (f.correoPagos && f.correoPagos.value.trim()) || '';
        if (bNom || bCta || bMail) {
          wizardState.fichaLegalExtra.reglasConciliacion = Object.assign(
            {},
            wizardState.fichaLegalExtra.reglasConciliacion || {},
            { bancoNombre: bNom, bancoCuenta: bCta, correoPagos: bMail }
          );
        }
        if ((!wizardState.nivelesUnidades || wizardState.nivelesUnidades.length === 0) && pisosHab > 0 && deptosPP > 0) {
          const genNiveles = [];
          for (let p = pisosHab; p >= 1; p--) {
            const units = [];
            for (let d = 1; d <= deptosPP; d++) {
              units.push({ codigo: 'Depto ' + (p * 100 + d), destino: 'Habitacional', prorrateo: 0, prorrateoPct: 0, subunidades: null });
            }
            genNiveles.push({ torre: 'Edificio', nivel: 'P-' + p, codigoCorto: 'P' + p, nombre: 'Piso ' + p, uso: 'Habitacional', espaciosComunes: ['Pasillo', 'Ascensores', 'Red Húmeda'], unidades: units });
          }
          for (let s = 1; s <= subts; s++) {
            genNiveles.push({ torre: 'Edificio', nivel: 'S-' + s, codigoCorto: 'P-' + s, nombre: 'Subterráneo -' + s, uso: 'Estacionamientos / Servicios', espaciosComunes: ['Sala Técnica', 'Estacionamientos'], unidades: [] });
          }
          wizardState.nivelesUnidades = genNiveles;
        }
        const botSnippet = 'Plataforma digital oficial: ' + plat + '. Dirección: ' + (dir || com) + '. RUT: ' + (rut || '[POR COMPLETAR]') + '. Cuenta bancaria: ' + (bNom || '[BANCO]') + ' N° ' + (bCta || '[CUENTA]') + '. Correo pagos: ' + (bMail || '[CORREO]') + '. WhatsApp GGCC: +56 9 3347 5257. Emergencias: SAMU 131, Bomberos 132, Carabineros 133, PDI 134.';
        if (!id || !nom) return;

        if (!state.backendSupportsIntranet) {
          const ng = createEmptyGemelo(id, nom);
          ng.comuna = com;
          ng.fichaLegal = Object.assign({ direccion: dir, rutComunidad: rut, totalUnidades: tot, plataformaFinanciera: plat }, wizardState.fichaLegalExtra);
          if (wizardState.nivelesUnidades.length) ng.nivelesUnidades = wizardState.nivelesUnidades;
          if (wizardState.segurosGarantias) ng.segurosGarantias = wizardState.segurosGarantias;
          ng._localOnly = true;
          state.gemelosById[id] = ng;
          persistLocalGemelo(ng);
          closeModal();
          populateQuickSelector();
          openBuilding(id);
          return;
        }

        const sb = $('btn-onboard-submit');
        sb.disabled = true;
        sb.textContent = 'Creando comunidad, equipos y Drive...';
        try {
          const res = await apiPost({
            action: 'onboardNewBuilding',
            token: state.token,
            edificioId: id,
            nombre: nom,
            comuna: com,
            direccion: dir,
            rutComunidad: rut,
            totalUnidades: tot,
            plataformaFinanciera: plat,
            crearEquiposBase: Boolean(f.crearEquiposBase && f.crearEquiposBase.checked),
            crearCarpetaDrive: Boolean(f.crearCarpetaDrive && f.crearCarpetaDrive.checked),
            fichaLegalExtra: wizardState.fichaLegalExtra,
            segurosGarantias: wizardState.segurosGarantias,
            calendarioHitos: wizardState.calendarioHitos,
            nivelesUnidades: wizardState.nivelesUnidades,
            prorrateosFinanzas: wizardState.prorrateosFinanzas,
            kbSeedText: wizardState.kbSeedText,
          });
          if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo crear el edificio.');
          closeModal();
          await loadAllData();
          openBuilding(id);
          openModal(
            '✅ Comunidad Creada — Texto listo para Bot WhatsApp',
            '<p style="font-size:0.85rem;">' + esc(res.message || 'Comunidad creada exitosamente.') + '</p>' +
            (res.driveFolderUrl ? '<p><a href="' + esc(res.driveFolderUrl) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">Abrir Carpeta Drive ↗</a></p>' : '') +
            '<label class="field"><span>Copia este texto en <code>Bot_WhatsApp_GCO!Info_Edificios</code>:</span><textarea id="wiz-bot-copy" rows="4" style="width:100%;font-size:0.82rem;">' + esc(botSnippet) + '</textarea></label>' +
            '<div class="row-actions" style="margin-top:8px;"><button type="button" class="btn-emerald btn-sm" id="btn-wiz-copy-bot">📋 Copiar para Bot WSP</button><button type="button" class="btn-ghost btn-sm" onclick="document.getElementById(\'modal-close\').click()">Cerrar</button></div>'
          );
          const cBtn = $('btn-wiz-copy-bot');
          if (cBtn) cBtn.onclick = () => { if (navigator.clipboard) navigator.clipboard.writeText(botSnippet); cBtn.textContent = '✓ Copiado'; };
        } catch (err) {
          alert('Error: ' + err.message);
        } finally {
          if (sb && document.body.contains(sb)) {
            sb.disabled = false;
            sb.textContent = '🚀 Crear Comunidad Completa';
          }
        }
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
      copyTextSafe(txt, 'Resumen copiado al portapapeles para WhatsApp.');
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
        box.textContent = (res && res.ok) ? (res.analysis || res.answer || res.text || JSON.stringify(res)) : ((res && res.error) || 'Sin respuesta.');
      } catch (err) {
        box.textContent = 'Error al consultar GCO IA: ' + err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = '✨ Consultar GCO IA';
      }
    });

    // Checkpoints Mensuales de Cartera
    const chkMonth = $('cartera-chk-month');
    if (chkMonth) {
      chkMonth.value = state.checkpointMonth;
      chkMonth.addEventListener('change', () => {
        state.checkpointMonth = chkMonth.value || new Date().toISOString().slice(0, 7);
        renderCarteraCheckpoints();
      });
    }
    const btnSaveChk = $('btn-save-checkpoints');
    if (btnSaveChk) {
      btnSaveChk.addEventListener('click', async () => {
        const dirty = Object.keys(state.gemelosById).filter((id) => state.gemelosById[id] && state.gemelosById[id]._dirtyCheckpoints);
        if (dirty.length === 0) {
          alert('No hay cambios pendientes en los checkpoints.');
          return;
        }
        btnSaveChk.disabled = true;
        btnSaveChk.textContent = 'Guardando...';
        let savedOk = 0;
        const errors = [];
        try {
          if (!state.backendSupportsIntranet) {
            dirty.forEach((id) => {
              delete state.gemelosById[id]._dirtyCheckpoints;
              persistLocalGemelo(state.gemelosById[id]);
              savedOk++;
            });
            alert('Checkpoints guardados localmente (' + savedOk + ' comunidad(es); actualiza el backend para respaldar en Sheets).');
            renderCarteraCheckpoints();
            return;
          }
          for (const id of dirty) {
            const gObj = JSON.parse(JSON.stringify(state.gemelosById[id]));
            delete gObj._localOnly;
            delete gObj._dirtyCheckpoints;
            const res = await apiPost({ action: 'saveGemeloBuilding', token: state.token, gemelo: gObj });
            if (res && res.ok) {
              state.gemelosById[id] = res.gemelo || gObj;
              delete state.gemelosById[id]._dirtyCheckpoints;
              persistLocalGemelo(state.gemelosById[id], { skipCloud: true });
              savedOk++;
            } else {
              errors.push(id + ': ' + ((res && res.error) || 'Error desconocido'));
            }
          }
          if (errors.length > 0) {
            alert('Se guardaron ' + savedOk + ' comunidad(es), pero fallaron ' + errors.length + ':\n' + errors.join('\n'));
          } else {
            setCloudSyncStatus('ok', '☁️ Nube ' + new Date().toTimeString().slice(0, 5));
            alert('Checkpoints guardados en Google Sheets (' + savedOk + ' comunidad(es)).');
          }
          renderCarteraCheckpoints();
        } catch (err) {
          alert('Error guardando checkpoints: ' + err.message);
        } finally {
          btnSaveChk.disabled = false;
          btnSaveChk.textContent = '💾 Guardar Checkpoints';
        }
      });
    }

    // Tracker de Siniestros y Garantías LGUC
    const btnAddSin = $('btn-add-siniestro');
    if (btnAddSin) {
      btnAddSin.addEventListener('click', () => {
        const g = getCurrentGemelo();
        if (!g) return;
        openModal(
          'Registrar Siniestro o Reclamo de Garantía',
          '<form id="add-sin-form" class="stack-form">' +
            '<div class="two-col-grid">' +
              '<label class="field"><span>Tipo</span><select name="tipo"><option value="Garantía LGUC 5 años">Garantía LGUC 5 años</option><option value="Garantía LGUC 10 años">Garantía LGUC 10 años</option><option value="Póliza Multirriesgo">Póliza Multirriesgo</option><option value="Otro Reclamo">Otro Reclamo</option></select></label>' +
              '<label class="field"><span>Estado</span><select name="estado"><option value="Abierto">Abierto</option><option value="En preparación reclamo formal">En preparación reclamo formal</option><option value="En gestión">En gestión</option><option value="Liquidación">Liquidación</option></select></label>' +
              '<label class="field"><span>Fecha Aviso / Informe</span><input type="date" name="fechaAviso" value="' + new Date().toISOString().slice(0, 10) + '"></label>' +
              '<label class="field"><span>Plazo Legal / Respuesta</span><input type="date" name="plazoLegal"></label>' +
            '</div>' +
            '<label class="field"><span>Título del Caso</span><input name="titulo" placeholder="Ej. Filtración cubierta TPO (Informe MORHEC)" required></label>' +
            '<label class="field"><span>Contraparte (Inmobiliaria / Aseguradora / Liquidador)</span><input name="contraparte" placeholder="Ej. Inmobiliaria Integral WW Ltda."></label>' +
            '<label class="field"><span>Detalle y Respaldos</span><textarea name="detalle" rows="3" required></textarea></label>' +
            '<button type="submit" class="btn-emerald">💾 Guardar Caso</button>' +
          '</form>'
        );
        $('add-sin-form').onsubmit = (e) => {
          e.preventDefault();
          const fm = e.target;
          if (!g.segurosGarantias) g.segurosGarantias = {};
          if (!Array.isArray(g.segurosGarantias.siniestros)) g.segurosGarantias.siniestros = [];
          g.segurosGarantias.siniestros.unshift({
            id: 'SIN-' + Date.now(),
            tipo: fm.tipo.value,
            estado: fm.estado.value,
            fechaAviso: fm.fechaAviso.value,
            plazoLegal: fm.plazoLegal.value,
            titulo: fm.titulo.value.trim(),
            contraparte: fm.contraparte.value.trim(),
            detalle: fm.detalle.value.trim(),
          });
          persistLocalGemelo(g);
          closeModal();
          renderSiniestrosList();
          renderTabAsamblea();
          syncCurrentToCloud();
        };
      });
    }

    // Extractor IA: Reunión de Comité -> Acuerdos
    const mDate = $('meeting-date');
    if (mDate && !mDate.value) mDate.value = new Date().toISOString().slice(0, 10);
    const mForm = $('meeting-ai-form');
    if (mForm) {
      mForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const g = getCurrentGemelo();
        if (!g) return;
        const btn = $('btn-extract-meeting');
        const prev = $('meeting-agreements-preview');
        btn.disabled = true;
        btn.textContent = 'Extrayendo con Gemini...';
        prev.classList.remove('hidden');
        prev.innerHTML = '<p class="muted-text">Analizando notas de reunión...</p>';
        try {
          const res = await apiPost({
            action: 'extractMeetingAgreements',
            token: state.token,
            edificioId: g.edificioId,
            fechaReunion: $('meeting-date').value,
            texto: $('meeting-notes').value.trim(),
          });
          if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudieron extraer acuerdos.');
          const list = res.acuerdos || [];
          if (list.length === 0) {
            prev.innerHTML = '<p class="muted-text">La IA no identificó acuerdos accionables claros en ese texto.</p>';
            return;
          }
          prev.innerHTML =
            '<p class="muted-text" style="font-size:0.8rem;margin:0 0 8px;">Revisa/edita los acuerdos detectados y guarda los seleccionados en GCO App:</p>' +
            list.map((a, i) => (
              '<div class="meeting-draft-row" data-md-idx="' + i + '">' +
                '<div class="row-actions" style="margin-bottom:6px;">' +
                  '<input type="checkbox" class="md-chk" checked> ' +
                  '<input type="text" class="md-materia" value="' + esc(a.materia) + '" placeholder="Materia" style="flex:1;">' +
                '</div>' +
                '<textarea class="md-acuerdo" rows="2" style="width:100%;margin-bottom:6px;">' + esc(a.acuerdo) + '</textarea>' +
                '<div class="two-col-grid">' +
                  '<input type="text" class="md-resp" value="' + esc(a.responsable) + '" placeholder="Responsable">' +
                  '<input type="date" class="md-fecha" value="' + esc(a.fechaComprometida) + '">' +
                '</div>' +
              '</div>'
            )).join('') +
            '<button type="button" id="btn-save-meeting-agreements" class="btn-emerald btn-sm">✅ Guardar Seleccionados en Acuerdos (GCO App)</button>';

          $('btn-save-meeting-agreements').addEventListener('click', async () => {
            const payload = [];
            prev.querySelectorAll('.meeting-draft-row').forEach((row) => {
              if (!row.querySelector('.md-chk').checked) return;
              const materia = row.querySelector('.md-materia').value.trim();
              const acuerdo = row.querySelector('.md-acuerdo').value.trim();
              if (materia && acuerdo) {
                payload.push({
                  materia,
                  acuerdo,
                  responsable: row.querySelector('.md-resp').value.trim(),
                  fechaComprometida: row.querySelector('.md-fecha').value.trim(),
                });
              }
            });
            if (payload.length === 0) return;
            const sb = $('btn-save-meeting-agreements');
            sb.disabled = true;
            sb.textContent = 'Guardando en Sheets...';
            try {
              const sRes = await apiPost({
                action: 'addAgreementsBatch',
                token: state.token,
                edificioId: g.edificioId,
                acuerdos: payload,
              });
              if (!sRes || !sRes.ok) throw new Error((sRes && sRes.error) || 'Error guardando acuerdos.');
              if (!state.adminSnapshot.acuerdos) state.adminSnapshot.acuerdos = [];
              state.adminSnapshot.acuerdos = (sRes.created || []).concat(state.adminSnapshot.acuerdos);
              $('meeting-notes').value = '';
              prev.innerHTML = '<div class="status-banner" style="margin:0;">✓ <span>' + esc(sRes.message) + '</span></div>';
              renderTabAsamblea();
            } catch (sErr) {
              alert('Error: ' + sErr.message);
            } finally {
              if (sb && document.body.contains(sb)) {
                sb.disabled = false;
                sb.textContent = '✅ Guardar Seleccionados en Acuerdos (GCO App)';
              }
            }
          });
        } catch (err) {
          prev.innerHTML = '<div class="alert-error">' + esc(err.message) + '</div>';
        } finally {
          btn.disabled = false;
          btn.textContent = '✨ Extraer Acuerdos y Tareas con IA';
        }
      });
    }

    // Backfill Property_IDs y Sync Diccionario -> GCO Control
    const btnBackfill = $('btn-cf-backfill-pids');
    if (btnBackfill) {
      btnBackfill.addEventListener('click', async () => {
        const g = getCurrentGemelo();
        const cfId = $('select-cf-community').value;
        if (!g || !cfId) {
          alert('Conecta ComunidadFeliz y selecciona la comunidad correspondiente.');
          return;
        }
        btnBackfill.disabled = true;
        btnBackfill.textContent = 'Completando IDs...';
        try {
          const res = await apiPost({
            action: 'cfBackfillDictionaryPropertyIds',
            token: state.token,
            edificioId: g.edificioId,
            cfCommunityId: cfId,
          });
          if (!res || !res.ok) throw new Error((res && res.error) || 'Error completando Property_IDs.');
          if (res.quota) state.cfStatus.quota = res.quota;
          renderTabConciliacion();
          alert(res.message);
        } catch (err) {
          alert('Error: ' + err.message);
        } finally {
          btnBackfill.disabled = false;
          btnBackfill.textContent = '🔑 Completar Property_IDs';
        }
      });
    }

    const btnSyncDictCtrl = $('btn-cf-sync-dict-control');
    if (btnSyncDictCtrl) {
      btnSyncDictCtrl.addEventListener('click', async () => {
        btnSyncDictCtrl.disabled = true;
        btnSyncDictCtrl.textContent = 'Sincronizando...';
        try {
          const res = await apiPost({
            action: 'controlBridgeSyncCleanDictionary',
            token: state.token,
          });
          if (!res || !res.ok) throw new Error((res && res.error) || 'Error sincronizando diccionario.');
          if (Array.isArray(res.exportedDictionary)) {
            try {
              const rawStr = localStorage.getItem(PANEL_GCO_STORAGE_KEY);
              if (rawStr) {
                const rawObj = JSON.parse(rawStr);
                rawObj.diccionario = res.exportedDictionary;
                localStorage.setItem(PANEL_GCO_STORAGE_KEY, JSON.stringify(rawObj));
              }
            } catch (le) {}
          }
          alert(res.message);
        } catch (err) {
          alert('Error: ' + err.message);
        } finally {
          btnSyncDictCtrl.disabled = false;
          btnSyncDictCtrl.textContent = '🧹 Sincronizar Dict. → GCO Control';
        }
      });
    }

    // Piloto Automático Operativo: Briefing 08:00, Respaldos Nube, Comunicados, WhatsApp Semanal, PDFs Gmail, Pre-Emisión, Informe PDF
    const btnBriefing = $('btn-briefing-cfg');
    if (btnBriefing) btnBriefing.addEventListener('click', openBriefingModal);

    const btnCloudBackup = $('btn-cloud-backup');
    if (btnCloudBackup) btnCloudBackup.addEventListener('click', openCloudBackupModal);
    const btnCarteraBackup = $('btn-cartera-backup');
    if (btnCarteraBackup) btnCarteraBackup.addEventListener('click', openCloudBackupModal);
    const btnAiAssistant = $('btn-ai-assistant');
    if (btnAiAssistant) btnAiAssistant.addEventListener('click', () => openAiKnowledgeModal(getCurrentGemelo()));

    const btnComunicados = $('btn-open-comunicados');
    if (btnComunicados) btnComunicados.addEventListener('click', () => openComunicadosModal(getCurrentGemelo()));

    const btnComiteWa = $('btn-copy-comite-wa');
    if (btnComiteWa) btnComiteWa.addEventListener('click', () => copyWeeklyCommitteeWhatsapp(getCurrentGemelo()));
    const btnMinutaComite = $('btn-minuta-comite');
    if (btnMinutaComite) btnMinutaComite.addEventListener('click', () => openMinutaComiteModal(getCurrentGemelo()));

    const btnComitePdf = $('btn-export-comite-pdf');
    if (btnComitePdf) btnComitePdf.addEventListener('click', () => exportCommitteeExecutivePdf(getCurrentGemelo()));

    const btnAuditFolder = $('btn-export-audit-folder');
    if (btnAuditFolder) btnAuditFolder.addEventListener('click', () => exportAuditFolderIndex(getCurrentGemelo()));

    const btnScanGmailPdfs = $('btn-scan-gmail-pdfs');
    if (btnScanGmailPdfs) btnScanGmailPdfs.addEventListener('click', () => openGmailPdfScannerModal(getCurrentGemelo()));

    const preMonth = $('preemision-month');
    if (preMonth) {
      preMonth.value = state.preEmisionMonth;
      preMonth.addEventListener('change', () => {
        state.preEmisionMonth = preMonth.value || new Date().toISOString().slice(0, 7);
        renderPreEmisionPanel(getCurrentGemelo());
      });
    }
    const btnAddPre = $('btn-add-preemision-item');
    if (btnAddPre) {
      btnAddPre.addEventListener('click', () => {
        const g = getCurrentGemelo();
        if (!g) return;
        const nombre = prompt('Nombre de la cuenta fija / proveedor mensual (ej. Metrogas, Jardines, Portón):');
        if (!nombre || !nombre.trim()) return;
        if (!g.emergenciasChecklist) g.emergenciasChecklist = {};
        if (!Array.isArray(g.emergenciasChecklist.facturasRecurrentes)) g.emergenciasChecklist.facturasRecurrentes = [];
        g.emergenciasChecklist.facturasRecurrentesInitialized = true;
        g.emergenciasChecklist.facturasRecurrentes.push({
          id: 'fr_' + Date.now(),
          nombre: nombre.trim(),
          porMes: {},
        });
        persistLocalGemelo(g);
        renderPreEmisionPanel(g);
      });
    }

    // #1 Triaje Masivo de Órdenes Abiertas
    const btnTriage = $('btn-open-orders-triage');
    if (btnTriage) btnTriage.addEventListener('click', () => openOrdersTriageModal(getCurrentGemelo()));
    const btnCompareCotiz = $('btn-compare-cotiz');
    if (btnCompareCotiz) btnCompareCotiz.addEventListener('click', () => openQuoteComparatorModal(getCurrentGemelo()));

    // #2 Botón + Registrar Convenio Ley 21.442
    const btnAddConv = $('btn-add-convenio');
    if (btnAddConv) {
      btnAddConv.addEventListener('click', () => openNewConvenioModal(getCurrentGemelo(), '', 0));
    }

    // #3 Lámina A4 de Emergencia para Conserjería + #5 Contratos + #6 Etiquetas QR Salas Técnicas
    const btnEmergencySheet = $('btn-print-emergency-sheet');
    if (btnEmergencySheet) btnEmergencySheet.addEventListener('click', () => printEmergencySheetA4(getCurrentGemelo()));
    const btnQrSalas = $('btn-print-qr-salas');
    if (btnQrSalas) btnQrSalas.addEventListener('click', () => printTechnicalQrSheetA4(getCurrentGemelo()));
    const btnOpsQrSalas = $('btn-ops-print-qr-salas');
    if (btnOpsQrSalas) btnOpsQrSalas.addEventListener('click', () => printTechnicalQrSheetA4(getCurrentGemelo()));
    const btnAddContrato = $('btn-add-contrato');
    if (btnAddContrato) btnAddContrato.addEventListener('click', () => openAddContratoModal(getCurrentGemelo()));

    // #4 Auditoría de Integridad 1-Clic en Cartera + Sync Masiva CF Cartera
    const btnAudit = $('btn-cartera-audit');
    if (btnAudit) btnAudit.addEventListener('click', openCarteraAuditModal);

    const btnBotRefresh = $('btn-bot-refresh');
    if (btnBotRefresh) btnBotRefresh.addEventListener('click', () => loadBotBridgeSummary());
    const btnBotPubAviso = $('btn-bot-publish-aviso');
    if (btnBotPubAviso) btnBotPubAviso.addEventListener('click', () => openPublishBotAvisoModal(getCurrentGemelo()));

    const btnSyncAllCf = $('btn-sync-all-cf');
    if (btnSyncAllCf) {
      btnSyncAllCf.addEventListener('click', async () => {
        if (!state.cfStatus || !state.cfStatus.connected) {
          alert('Conecta primero la API de ComunidadFeliz desde Conciliación en cualquier edificio.');
          return;
        }
        const items = getCommunityList();
        const targets = items.map((it) => {
          const g = it.gemelo;
          const savedCf = String((g.fichaLegal && g.fichaLegal.cfCommunityId) || (g.finanzasGC && g.finanzasGC.cfCommunityId) || '');
          const autoMatch = !savedCf
            ? (state.cfCommunities || []).find((c) => norm(c.name).indexOf(norm(g.nombre).replace('edificio ', '').replace('condominio ', '')) !== -1)
            : null;
          return { g, cfId: savedCf || (autoMatch ? String(autoMatch.id) : '') };
        }).filter((t) => t.cfId);

        if (targets.length === 0) {
          alert('Ninguna comunidad tiene CF Community ID vinculado todavía.');
          return;
        }
        btnSyncAllCf.disabled = true;
        let okCnt = 0;
        const errs = [];
        for (let i = 0; i < targets.length; i++) {
          const t = targets[i];
          btnSyncAllCf.textContent = 'Sincronizando (' + (i + 1) + '/' + targets.length + ')...';
          try {
            const res = await apiPost({
              action: 'cfSyncGemeloFinanzas',
              token: state.token,
              edificioId: t.g.edificioId,
              cfCommunityId: t.cfId,
            });
            if (res && res.ok) {
              if (res.gemelo) state.gemelosById[t.g.edificioId] = res.gemelo;
              if (res.quota) state.cfStatus.quota = res.quota;
              okCnt++;
            } else {
              errs.push(t.g.nombre + ': ' + ((res && res.error) || 'error'));
            }
          } catch (e) {
            errs.push(t.g.nombre + ': ' + e.message);
          }
        }
        btnSyncAllCf.disabled = false;
        btnSyncAllCf.textContent = '🔄 Sincronizar CF Toda la Cartera';
        renderCartera();
        alert('Sincronizadas ' + okCnt + '/' + targets.length + ' comunidades desde ComunidadFeliz.' + (errs.length ? ('\nAvisos:\n- ' + errs.join('\n- ')) : ''));
      });
    }

    // Impresiones Ley 19.628 / 21.442 + Diccionario & Reglas Conciliación
    const btnMural = $('btn-print-diario-mural');
    if (btnMural) btnMural.addEventListener('click', () => printDiarioMuralA4(getCurrentGemelo()));
    const btnNomina = $('btn-print-nomina-habiles');
    if (btnNomina) btnNomina.addEventListener('click', () => printNominaHabilesAsambleaA4(getCurrentGemelo()));
    const searchDict = $('search-dict-master');
    if (searchDict) searchDict.addEventListener('input', () => renderConcilDictionaryManager(getCurrentGemelo()));
    const btnAddDict = $('btn-add-dict-entry');
    if (btnAddDict) btnAddDict.addEventListener('click', () => openDictionaryEntryModal(getCurrentGemelo(), null));
    const btnEditRules = $('btn-edit-concil-rules');
    if (btnEditRules) btnEditRules.addEventListener('click', () => openConcilRulesModal(getCurrentGemelo()));

  function openQuorumCalculatorModal(g) {
    if (!g) return;
    const unitMap = {};
    const addUnit = (rawCode, rawPct) => {
      const code = String(rawCode || '').trim();
      if (!code || /estac|bodega|cooking|lavand/i.test(code)) return;
      const key = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const pct = Number(rawPct || 0);
      if (!unitMap[key]) unitMap[key] = { key, label: code.replace(/^Depto\s+/i, ''), pct };
      else if (pct > 0 && unitMap[key].pct <= 0) unitMap[key].pct = pct;
    };
    (g.nivelesUnidades || []).forEach((nv) => {
      (nv.unidades || []).forEach((u) => addUnit(u.codigo, u.prorrateoPct || (u.prorrateo ? Number(u.prorrateo) * 100 : 0)));
    });
    ((g.finanzasGC && g.finanzasGC.unidades) || []).forEach((u) => addUnit(u.unidad, u.prorrateoPct || 0));
    const units = Object.values(unitMap).sort((a, b) => {
      const na = parseInt(a.label.replace(/\D/g, ''), 10) || 99999;
      const nb = parseInt(b.label.replace(/\D/g, ''), 10) || 99999;
      return na - nb || a.label.localeCompare(b.label);
    });
    const totalPctBase = units.reduce((a, u) => a + (Number(u.pct) || 0), 0);
    const hasPct = totalPctBase > 1;
    const selectedKeys = new Set();

    openModal(
      '⚖️ Calculadora Quórum Ley 21.442 — ' + esc(g.nombre || g.edificioId),
      '<p class="muted-text" style="margin-top:0;font-size:0.8rem;">Marca unidades presentes (solo N° unidad, 0 datos personales). ' + (hasPct ? ('Base alícuotas cargada: <strong>' + totalPctBase.toFixed(2) + '%</strong>.') : 'Sin prorrateo cargado: calcula por proporción de unidades.') + '</p>' +
      '<div class="row-actions" style="gap:6px;flex-wrap:wrap;margin-bottom:8px;">' +
        '<input type="text" id="qcalc-paste" class="search-input" style="flex:1;min-width:190px;" placeholder="Pegar lista: ej. 101, 204, 305, Local 1">' +
        '<button type="button" id="qcalc-btn-mark" class="btn-emerald btn-sm">Marcar lista</button>' +
        '<button type="button" id="qcalc-btn-all" class="btn-ghost btn-sm">Todas</button>' +
        '<button type="button" id="qcalc-btn-clear" class="btn-ghost btn-sm">Limpiar</button>' +
      '</div>' +
      '<div id="qcalc-summary" class="quorum-summary"></div>' +
      '<div id="qcalc-grid" class="quorum-grid">' +
        units.map((u) => (
          '<label class="quorum-chip" data-qchip="' + esc(u.key) + '">' +
            '<input type="checkbox" data-qchk="' + esc(u.key) + '">' +
            '<span><strong>' + esc(u.label) + '</strong>' + (u.pct > 0 ? (' <span class="muted-text" style="font-size:0.68rem;">' + u.pct.toFixed(2) + '%</span>') : '') + '</span>' +
          '</label>'
        )).join('') +
      '</div>' +
      '<div class="row-actions" style="justify-content:space-between;margin-top:10px;flex-wrap:wrap;">' +
        '<span class="muted-text" style="font-size:0.75rem;">Ordinaria 1ª: ≥33% · Extraord. Simple: ≥50% · Calificada: ≥66%</span>' +
        '<button type="button" id="qcalc-btn-copy" class="btn-emerald btn-sm">📋 Copiar Acta de Quórum</button>' +
      '</div>'
    );

    const refresh = () => {
      let presCount = 0;
      let presPct = 0;
      units.forEach((u) => {
        if (selectedKeys.has(u.key)) {
          presCount++;
          presPct += hasPct ? (Number(u.pct) || 0) : (100 / Math.max(1, units.length));
        }
      });
      const normPct = hasPct && totalPctBase > 0 ? (presPct / totalPctBase) * 100 : presPct;
      const pctDisp = Math.round(normPct * 100) / 100;
      const badge = (ok, lbl, sub) => '<div class="kpi-box" style="padding:8px;border-color:' + (ok ? 'rgba(52,211,153,0.55)' : 'rgba(148,163,184,0.28)') + ';"><div class="kpi-label" style="font-size:0.66rem;">' + lbl + '</div><div class="kpi-val" style="font-size:1rem;">' + (ok ? '✅ CUMPLE' : '⏳ FALTA') + '</div><div class="kpi-sub" style="font-size:0.68rem;">' + sub + '</div></div>';
      $('qcalc-summary').innerHTML =
        '<div class="kpi-box" style="padding:8px;"><div class="kpi-label" style="font-size:0.66rem;">Presentes</div><div class="kpi-val" style="font-size:1.05rem;">' + presCount + ' / ' + units.length + '</div><div class="kpi-sub" style="font-size:0.72rem;"><strong>' + pctDisp.toFixed(2) + '%</strong> derechos</div></div>' +
        badge(pctDisp >= 33, 'Ord. 1ª Cit.', 'Mín. 33%') +
        badge(pctDisp >= 50, 'Extra. Simple', 'Mín. 50%+1') +
        badge(pctDisp >= 66, 'Extra. Calif.', 'Mín. 66%');

      document.querySelectorAll('[data-qchk]').forEach((chk) => {
        const k = chk.getAttribute('data-qchk');
        const on = selectedKeys.has(k);
        chk.checked = on;
        const lbl = chk.closest('.quorum-chip');
        if (lbl) lbl.classList.toggle('checked', on);
      });
      return { presCount, pctDisp };
    };

    document.querySelectorAll('[data-qchk]').forEach((chk) => {
      chk.onchange = () => {
        const k = chk.getAttribute('data-qchk');
        if (chk.checked) selectedKeys.add(k);
        else selectedKeys.delete(k);
        refresh();
      };
    });
    $('qcalc-btn-mark').onclick = () => {
      const tokens = String($('qcalc-paste').value || '').split(/[,;\n\r]+/).map((s) => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')).filter(Boolean);
      tokens.forEach((tk) => {
        const hit = units.find((u) => u.key === tk || u.key.endsWith(tk) || ('DEPTO' + tk) === u.key);
        if (hit) selectedKeys.add(hit.key);
      });
      refresh();
    };
    $('qcalc-btn-all').onclick = () => { units.forEach((u) => selectedKeys.add(u.key)); refresh(); };
    $('qcalc-btn-clear').onclick = () => { selectedKeys.clear(); refresh(); };
    $('qcalc-btn-copy').onclick = () => {
      const st = refresh();
      const txt = 'CONSTANCIA DE QUÓRUM — ' + (g.nombre || g.edificioId) + ' (' + new Date().toLocaleDateString('es-CL') + ')\n' +
        'Unidades presentes: ' + st.presCount + ' / ' + units.length + ' (' + st.pctDisp.toFixed(2) + '% de derechos).\n' +
        '• Asamblea Ordinaria 1ª Cit. (≥33%): ' + (st.pctDisp >= 33 ? 'CUMPLE' : 'NO CUMPLE (pasa a 2ª citación)') + '\n' +
        '• Asamblea Extraordinaria Simple (≥50%): ' + (st.pctDisp >= 50 ? 'CUMPLE' : 'NO CUMPLE') + '\n' +
        '• Asamblea Extraordinaria Calificada (≥66%): ' + (st.pctDisp >= 66 ? 'CUMPLE' : 'NO CUMPLE');
      if (navigator.clipboard) navigator.clipboard.writeText(txt);
      $('qcalc-btn-copy').textContent = '✓ Copiado al portapapeles';
      setTimeout(() => { if ($('qcalc-btn-copy')) $('qcalc-btn-copy').textContent = '📋 Copiar Acta de Quórum'; }, 1800);
    };
    refresh();
  }

  const btnExportCarteraCsv = $('btn-export-cartera-csv');
  if (btnExportCarteraCsv) btnExportCarteraCsv.addEventListener('click', exportCarteraBenchmarkCsv);

  // Atajos de teclado globales (Ctrl+K busca / Esc cierra modal)
  document.addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && String(ev.key || '').toLowerCase() === 'k') {
      if (state.token && $('btn-global-search')) {
        ev.preventDefault();
        $('btn-global-search').click();
      }
    } else if (ev.key === 'Escape') {
      const mo = $('modal-overlay');
      if (mo && !mo.classList.contains('hidden')) closeModal();
    }
  });

    // Modo Asamblea
    const tourAsambBtn = $('btn-asamblea-tour-3d');
    if (tourAsambBtn) tourAsambBtn.addEventListener('click', () => toggleTour3D(true));
    const simCuotasBtn = $('btn-asamblea-sim-cuotas');
    if (simCuotasBtn) simCuotasBtn.addEventListener('click', () => openExtraQuotaSimulatorModal(getCurrentGemelo()));
    const quorumCalcBtn = $('btn-asamblea-quorum-calc');
    if (quorumCalcBtn) quorumCalcBtn.addEventListener('click', () => openQuorumCalculatorModal(getCurrentGemelo()));
    const cfgAsambBtn = $('btn-asamblea-config');
    if (cfgAsambBtn) {
      cfgAsambBtn.addEventListener('click', () => {
        const g = getCurrentGemelo();
        if (g) openAsambleaConfigModal(g);
      });
    }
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
      const modalOpen = $('modal-overlay') && !$('modal-overlay').classList.contains('hidden');
      const tag = ev.target && ev.target.tagName ? ev.target.tagName.toUpperCase() : '';
      if (modalOpen || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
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
          saveLocalMap(CF_COMMUNITIES_CACHE_KEY, state.cfCommunities);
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

    const enrichApiItemsWithExcel = (g, apiItems) => {
      const excelSnap = g && state.cfExcelByEdificio[g.edificioId];
      if (!excelSnap || !Array.isArray(excelSnap.units)) return apiItems || [];
      const byUk = {};
      excelSnap.units.forEach((ex) => { byUk[extractUnitFinKey(ex.unidad)] = ex; });
      return (apiItems || []).map((it) => {
        if (!it || it.semaforo === 'CONFLICTO' || it.semaforo === 'IGNORAR' || !it.unidad) return it;
        const ex = byUk[extractUnitFinKey(it.unidad)];
        if (!ex) return it;
        const nextIt = Object.assign({}, it);
        if (!nextIt.residenteCF && ex.residente) nextIt.residenteCF = ex.residente;
        const exDebt = Math.max(Number(ex.saldoPendiente || 0), Number(ex.deudaVencida || 0));
        if (exDebt > 0 && Number(nextIt.deudaUnidad || 0) === 0) {
          nextIt.deudaUnidad = exDebt;
          nextIt.diferenciaDeuda = Number(nextIt.monto || 0) - exDebt;
        }
        const folioMatch = Boolean(nextIt.operacion && ex.folioUltimoPago && cfNormStrict(nextIt.operacion) === cfNormStrict(ex.folioUltimoPago) && Math.abs(Number(ex.montoUltimoPago || 0) - Number(nextIt.monto || 0)) <= 50);
        const fMs = nextIt.fecha ? Date.parse(nextIt.fecha + 'T00:00:00') : NaN;
        const uMs = ex.fechaUltimoPago ? Date.parse(ex.fechaUltimoPago + 'T00:00:00') : NaN;
        const dateClose = !isNaN(fMs) && !isNaN(uMs) && Math.abs(fMs - uMs) <= 4 * 86400000;
        const lastSame = ex.montoUltimoPago > 0 && Math.abs(ex.montoUltimoPago - Number(nextIt.monto || 0)) <= 50;
        if (nextIt.semaforo !== 'DUPLICADO' && (folioMatch || (lastSame && dateClose))) {
          nextIt.semaforo = 'DUPLICADO';
          nextIt.reglaAplicada = 'YA_EN_EXCEL_CF';
          nextIt.checked = false;
          nextIt.motivo = '✓ Ya registrado en Recaudación CF (' + ex.unidad + (ex.fechaUltimoPago ? ' · ' + ex.fechaUltimoPago : '') + ')';
        }
        return nextIt;
      });
    };

    const applyConcilResultToState = (res, bannerMsg, isOkBanner, gForEnrich) => {
      state.concilUnits = (res.unitOptions || []).map((u) => Object.assign({}, u, { unitKey: u.unitKey || getConcilUnitKey(u) }));
      if (Array.isArray(res.bankAccounts)) state.concilBanks = res.bankAccounts;
      state.concilLastLoadedDate = res.lastLoadedPaymentDate || '';
      if (res.quota) state.cfStatus.quota = res.quota;
      const enriched = gForEnrich ? enrichApiItemsWithExcel(gForEnrich, res.items || []) : (res.items || []);
      state.concilItems = enriched.map((it) => Object.assign({}, it, {
        unitKey: it.unitKey || getItemConcilUnitKey(it),
        checked: it.semaforo === 'SEGURO' && hasConcilUnit(it),
      }));
      state.concilFilter = 'ALL';
      renderTabConciliacion();
      const banner = $('concil-result-banner');
      if (banner && bannerMsg) {
        banner.textContent = bannerMsg;
        banner.className = isOkBanner ? 'alert-error concil-banner-ok' : 'alert-error';
        banner.classList.remove('hidden');
      }
      const gCurSave = getCurrentGemelo();
      const chkAutoCloud = $('chk-concil-autosave-cloud');
      const hasPendSave = state.concilItems.some((i) => i.semaforo === 'SEGURO' || i.semaforo === 'REVISAR' || i.semaforo === 'CONFLICTO');
      if (gCurSave && chkAutoCloud && chkAutoCloud.checked && hasPendSave && state.backendSupportsIntranet) {
        saveCloudConcilInbox(gCurSave, { silent: false, sourceLabel: state.concilLastFileName || undefined });
      }
    };

    const handleCfExcelFilesUpload = async (files, g, autoSyncFinanzas) => {
      if (!files || !files.length) return null;
      if (!g) { alert('Selecciona primero una comunidad.'); return null; }
      let prev = state.cfExcelByEdificio[g.edificioId] || { period: '', tags: [], unitsByKey: {} };
      const unitsByKey = Object.assign({}, prev.unitsByKey || {});
      const tagsSet = new Set(prev.tags || []);
      let period = prev.period || '';
      const morosidadKeysInBatch = {};
      let hasBalanceFile = false;
      for (const f of files) {
        const parsed = await parseCfExcelFile(f, g);
        const tagLbl = parsed.fileType === 'KASTOR_COBRANZA'
          ? 'Cobranza Kastor'
          : (parsed.fileType === 'MOROSIDAD'
            ? 'Morosidad CF'
            : (parsed.fileType === 'KASTOR_PAGOS'
              ? 'Pagos Kastor'
              : (parsed.fileType === 'KASTOR_USUARIOS' ? 'Nómina Kastor' : 'Recaudación CF')));
        tagsSet.add(tagLbl);
        if (parsed.fileType === 'MOROSIDAD' || parsed.fileType === 'RECAUDACION' || parsed.fileType === 'KASTOR_COBRANZA') hasBalanceFile = true;
        if (parsed.period) period = parsed.period;
        parsed.rows.forEach((r) => {
          if (parsed.fileType === 'MOROSIDAD' || parsed.fileType === 'KASTOR_COBRANZA') morosidadKeysInBatch[r.unitNorm] = true;
          const ex = unitsByKey[r.unitNorm] || {};
          const mergedPays = Array.isArray(ex.payments) ? ex.payments.slice() : [];
          if (Array.isArray(r.payments) && r.payments.length > 0) {
            const seenP = {};
            mergedPays.forEach((p) => { seenP[(p.fecha || '') + '|' + (p.monto || 0) + '|' + (p.folio || '')] = true; });
            r.payments.forEach((p) => {
              const pk = (p.fecha || '') + '|' + (p.monto || 0) + '|' + (p.folio || '');
              if (!seenP[pk]) {
                seenP[pk] = true;
                mergedPays.push(p);
              }
            });
          }
          const nextDeudaVencida = r.deudaVencida !== null
            ? r.deudaVencida
            : ((parsed.fileType === 'RECAUDACION' && r.saldoPendiente !== null && r.saldoPendiente <= 50 && !morosidadKeysInBatch[r.unitNorm])
              ? 0
              : (ex.deudaVencida !== undefined ? ex.deudaVencida : null));
          unitsByKey[r.unitNorm] = Object.assign({}, ex, {
            unidad: r.unidad || ex.unidad,
            unitNorm: r.unitNorm,
            residente: r.residente || ex.residente || '',
            cobroMes: r.cobroMes !== null ? r.cobroMes : (ex.cobroMes !== undefined ? ex.cobroMes : null),
            deudaAnterior: r.deudaAnterior !== null ? r.deudaAnterior : (ex.deudaAnterior !== undefined ? ex.deudaAnterior : null),
            pagadoMes: r.pagadoMes !== null ? r.pagadoMes : (ex.pagadoMes !== undefined ? ex.pagadoMes : null),
            saldoPendiente: r.saldoPendiente !== null ? r.saldoPendiente : (ex.saldoPendiente !== undefined ? ex.saldoPendiente : null),
            deudaVencida: nextDeudaVencida,
            mesesMora: r.mesesMora !== null ? r.mesesMora : (ex.mesesMora !== undefined ? ex.mesesMora : null),
            corteSuministro: r.corteSuministro !== null ? r.corteSuministro : (ex.corteSuministro !== undefined ? ex.corteSuministro : null),
            fechaUltimoPago: r.fechaUltimoPago || ex.fechaUltimoPago || '',
            montoUltimoPago: r.montoUltimoPago > 0 ? r.montoUltimoPago : (ex.montoUltimoPago || 0),
            folioUltimoPago: r.folioUltimoPago || ex.folioUltimoPago || '',
            formaPago: r.formaPago || ex.formaPago || '',
            payments: mergedPays,
          });
        });
      }
      const unitsArr = Object.values(unitsByKey).sort((a, b) => a.unidad.localeCompare(b.unidad, 'es', { numeric: true }));
      const snap = {
        period: period || new Date().toISOString().slice(0, 7),
        tags: Array.from(tagsSet),
        unitsByKey: unitsByKey,
        units: unitsArr,
      };
      state.cfExcelByEdificio[g.edificioId] = snap;
      if (autoSyncFinanzas && hasBalanceFile) {
        await applyCfExcelToGemeloFinanzas(g, snap);
      }
      if (Array.isArray(state.lastCartolaMovimientos) && state.lastCartolaMovimientos.length > 0 && state.lastCartolaEdificioId === g.edificioId) {
        const localRes = reconcileStatementLocal(g, state.lastCartolaMovimientos);
        const dupCount = localRes.items.filter((i) => i.semaforo === 'DUPLICADO').length;
        const missingCount = localRes.items.filter((i) => i.semaforo !== 'DUPLICADO' && i.semaforo !== 'IGNORAR').length;
        applyConcilResultToState(
          localRes,
          '⚡ Re-cruzado automáticamente con el nuevo Excel CF (' + missingCount + ' pendiente(s) · ' + dupCount + ' ya en CF).',
          true
        );
      } else {
        renderCfExcelStatusBar(g);
      }
      return snap;
    };

    const inpFinKastorMin = $('input-fin-kastor-minutas');
    if (inpFinKastorMin) {
      inpFinKastorMin.addEventListener('change', async (ev) => {
        const files = Array.from(ev.target.files || []);
        ev.target.value = '';
        const g = getCurrentGemelo();
        const msgEl = $('fin-kastor-minuta-msg');
        if (!files.length || !g || typeof XLSX === 'undefined') return;
        if (msgEl) { msgEl.textContent = 'Procesando ' + files.length + ' minuta(s) Kastor...'; msgEl.classList.remove('hidden'); }
        try {
          const parsed = [];
          for (const f of files) {
            const buf = await f.arrayBuffer();
            const wb = XLSX.read(buf, { type: 'array' });
            const cfItems = parseCfEgresosWorkbook(wb, f.name);
            if (cfItems.length) {
              cfItems.forEach((it) => parsed.push(it));
            } else {
              const item = parseKastorMinutaWorkbook(wb, f.name);
              if (item) parsed.push(item);
            }
          }
          if (!parsed.length) throw new Error('No se detectaron Excel de Egresos CF (ej. Egresos_del_2026.xlsx) ni minutas Kastor válidas.');
          const totalM = mergeKastorMinutasIntoGemelo(g, parsed);
          persistLocalGemelo(g);
          renderTabFinanzas();
          if (msgEl) msgEl.textContent = '✓ ' + parsed.length + ' minuta(s) incorporadas (' + totalM + ' meses totales). Recuerda pulsar "💾 Guardar Cambios" para sincronizar a la nube.';
        } catch (err) {
          if (msgEl) msgEl.textContent = 'Error: ' + err.message;
        }
      });
    }

    const inpFinKastorMed = $('input-fin-kastor-medidores');
    if (inpFinKastorMed) {
      inpFinKastorMed.addEventListener('change', async (ev) => {
        const files = Array.from(ev.target.files || []);
        ev.target.value = '';
        const g = getCurrentGemelo();
        const msgEl = $('fin-kastor-med-msg');
        if (!files.length || !g || typeof XLSX === 'undefined') return;
        if (msgEl) { msgEl.textContent = 'Procesando ' + files.length + ' planilla(s) de medidores...'; msgEl.classList.remove('hidden'); }
        try {
          const parsed = [];
          for (const f of files) {
            const buf = await f.arrayBuffer();
            const wb = XLSX.read(buf, { type: 'array' });
            const item = parseKastorMedidoresWorkbook(wb, f.name);
            if (item) parsed.push(item);
          }
          if (!parsed.length) throw new Error('No se detectaron planillas de medidores Kastor (ej. Planilla_Medidores_11_2026.xls).');
          const totalM = mergeKastorMedidoresIntoGemelo(g, parsed);
          persistLocalGemelo(g);
          renderTabFinanzas();
          if (msgEl) msgEl.textContent = '✓ ' + parsed.length + ' planilla(s) incorporadas (' + totalM + ' meses totales). Recuerda pulsar "💾 Guardar Cambios" para sincronizar a la nube.';
        } catch (err) {
          if (msgEl) msgEl.textContent = 'Error: ' + err.message;
        }
      });
    }

    const inpFinCfExcel = $('input-fin-cf-excel');
    if (inpFinCfExcel) {
      inpFinCfExcel.addEventListener('change', async (ev) => {
        const files = Array.from(ev.target.files || []);
        ev.target.value = '';
        const g = getCurrentGemelo();
        const msgEl = $('fin-excel-sync-msg');
        if (!files.length || !g) return;
        if (msgEl) { msgEl.textContent = 'Importando Excel CF y recalculando deudas anonimizadas...'; msgEl.classList.remove('hidden'); }
        try {
          const snap = await handleCfExcelFilesUpload(files, g, true);
          if (msgEl && snap) {
            msgEl.textContent = '✓ ' + snap.tags.join(' + ') + ' aplicado (' + snap.units.length + ' unidades · período ' + snap.period + ' · 0 cuota API · 0 PII guardado).';
          }
        } catch (err) {
          if (msgEl) msgEl.textContent = 'Error: ' + err.message;
          else alert(err.message);
        }
      });
    }

    const btnFinSyncApi = $('btn-fin-cf-sync-api');
    if (btnFinSyncApi) {
      btnFinSyncApi.addEventListener('click', async () => {
        const g = getCurrentGemelo();
        const cfId = $('select-cf-community') ? $('select-cf-community').value : String((g && g.fichaLegal && g.fichaLegal.cfCommunityId) || '');
        const msgEl = $('fin-excel-sync-msg');
        if (!g || !cfId) {
          if (msgEl) { msgEl.textContent = 'Sin comunidad CF vinculada o sin cuota API — usa "📊 Subir Recaudación / Morosidad CF".'; msgEl.classList.remove('hidden'); }
          return;
        }
        btnFinSyncApi.disabled = true;
        btnFinSyncApi.textContent = 'Sincronizando...';
        try {
          const res = await apiPost({ action: 'cfSyncGemeloFinanzas', token: state.token, edificioId: g.edificioId, cfCommunityId: cfId });
          if (!res || !res.ok) throw new Error((res && res.error) || 'Error sincronizando API CF.');
          if (res.gemelo) state.gemelosById[g.edificioId] = res.gemelo;
          if (Array.isArray(res.bankAccounts)) state.concilBanks = res.bankAccounts;
          if (res.quota) state.cfStatus.quota = res.quota;
          renderTabConciliacion();
          renderTabFinanzas();
          renderTabEdificio();
          if (msgEl) { msgEl.textContent = '✓ ' + (res.message || 'Finanzas sincronizadas en vivo.'); msgEl.classList.remove('hidden'); }
        } catch (err) {
          const errStr = String(err.message || err);
          if (msgEl) {
            msgEl.textContent = /402|cuota|agotada/i.test(errStr)
              ? '⚠️ Cuota mensual API CF agotada (HTTP 402): usa el botón verde "📊 Subir Recaudación / Morosidad CF" de al lado (0 cuota, ilimitado).'
              : ('Error API: ' + errStr);
            msgEl.classList.remove('hidden');
          }
        } finally {
          btnFinSyncApi.disabled = false;
          btnFinSyncApi.textContent = '🔄 Sync API CF';
        }
      });
    }

    const inpCfExcel = $('input-cf-excel-file');
    if (inpCfExcel) {
      inpCfExcel.addEventListener('change', async (ev) => {
        const files = Array.from(ev.target.files || []);
        ev.target.value = '';
        if (!files.length) return;
        const g = getCurrentGemelo();
        if (!g) { alert('Selecciona primero una comunidad.'); return; }
        const banner = $('concil-result-banner');
        if (banner) banner.classList.add('hidden');
        try {
          const snap = await handleCfExcelFilesUpload(files, g, true);
          if (banner && snap) {
            banner.textContent = '✓ ' + snap.tags.join(' + ') + ' cargado (' + snap.units.length + ' u. · Tab Finanzas actualizado sin PII · 0 cuota API).';
            banner.className = 'alert-error concil-banner-ok';
            banner.classList.remove('hidden');
          }
        } catch (err) {
          if (banner) {
            banner.textContent = err.message;
            banner.className = 'alert-error';
            banner.classList.remove('hidden');
          } else {
            alert(err.message);
          }
        }
      });
    }

    const btnSaveFinExcel = $('btn-cf-excel-save-finanzas');
    if (btnSaveFinExcel) {
      btnSaveFinExcel.addEventListener('click', async () => {
        const g = getCurrentGemelo();
        const snap = g && state.cfExcelByEdificio[g.edificioId];
        if (!g || !snap || !snap.units || snap.units.length === 0) return;
        btnSaveFinExcel.disabled = true;
        btnSaveFinExcel.textContent = 'Actualizando Finanzas...';
        try {
          await applyCfExcelToGemeloFinanzas(g, snap);
          const banner = $('concil-result-banner');
          if (banner) {
            banner.textContent = '✓ Tab Finanzas, Morosidad, Asamblea y Diario Mural actualizados desde Excel CF (' + snap.units.length + ' unidades anonimizadas · 0 cuota API).';
            banner.className = 'alert-error concil-banner-ok';
            banner.classList.remove('hidden');
          }
        } catch (err) {
          alert('Error actualizando Finanzas: ' + err.message);
        } finally {
          btnSaveFinExcel.disabled = false;
          btnSaveFinExcel.textContent = '💾 Actualizar Tab Finanzas (Anonimizado)';
        }
      });
    }

    const btnClearExcel = $('btn-cf-excel-clear');
    if (btnClearExcel) {
      btnClearExcel.addEventListener('click', () => {
        const g = getCurrentGemelo();
        if (g && state.cfExcelByEdificio[g.edificioId]) {
          delete state.cfExcelByEdificio[g.edificioId];
          renderCfExcelStatusBar(g);
        }
      });
    }

    const btnPushDeudasBot = $('btn-push-deudas-bot');
    if (btnPushDeudasBot) {
      btnPushDeudasBot.addEventListener('click', async () => {
        const g = getCurrentGemelo();
        if (!g) return;
        const excelSnap = state.cfExcelByEdificio[g.edificioId];
        const fin = g.finanzasGC || {};
        let rowsOut = [];
        let defaultCorte = '';
        const todayCl = new Date().toLocaleDateString('es-CL');

        if (excelSnap && Array.isArray(excelSnap.units) && excelSnap.units.length >= 10) {
          defaultCorte = (excelSnap.period ? (excelSnap.period + ' ') : '') + '(act. ' + todayCl + ')';
          rowsOut = excelSnap.units.map((u) => {
            const deuda = u.deudaVencida !== null && u.deudaVencida !== undefined
              ? Number(u.deudaVencida)
              : Number(u.saldoPendiente || 0);
            return {
              unidad: u.unidad,
              deuda: Math.max(0, Math.round(deuda)),
              fechaUltimoPago: u.fechaUltimoPago || '',
              montoUltimoPago: Math.max(0, Math.round(Number(u.montoUltimoPago || 0))),
            };
          }).filter((r) => r.unidad);
        } else if (Array.isArray(fin.unidades) && fin.unidades.length >= 10) {
          const meses = Array.isArray(fin.meses) ? fin.meses : [];
          const lastPer = meses.length ? meses[meses.length - 1].periodo : '';
          defaultCorte = (lastPer ? (lastPer + ' ') : '') + '(act. ' + todayCl + ')';
          rowsOut = fin.unidades.map((u) => {
            const hKeys = Object.keys(u.historial || {}).sort();
            const lastH = hKeys.length ? u.historial[hKeys[hKeys.length - 1]] : null;
            const deuda = Number((lastH ? (hVal(lastH, 'saldoPendiente', 'sp') || hVal(lastH, 'capitalAtrasado', 'ca')) : u.balanceActual) || 0);
            return {
              unidad: u.unidad,
              deuda: Math.max(0, Math.round(deuda)),
              fechaUltimoPago: u.ultimoPagoFecha || '',
              montoUltimoPago: Math.max(0, Math.round(Number(u.ultimoPagoMonto || 0))),
            };
          }).filter((r) => r.unidad);
        } else if (fin.deudasExcel && Array.isArray(fin.deudasExcel.rows) && fin.deudasExcel.rows.length >= 10) {
          defaultCorte = (fin.deudasExcel.fecha || todayCl) + ' (act. ' + todayCl + ')';
          rowsOut = fin.deudasExcel.rows.map((r) => ({
            unidad: r.unidad || r.u,
            deuda: Math.max(0, Math.round(Number(r.deuda || 0))),
            fechaUltimoPago: r.ultimoPagoFecha || '',
            montoUltimoPago: Math.max(0, Math.round(Number(r.ultimoPagoMonto || 0))),
          })).filter((r) => r.unidad);
        }

        if (rowsOut.length < 10) {
          alert('Sube primero la planilla de Recaudación CF o Cobranza Kastor (mín. 10 unidades) para publicar los saldos al Bot WhatsApp.');
          return;
        }
        const morosas = rowsOut.filter((r) => r.deuda > 0).length;
        const totD = rowsOut.reduce((a, r) => a + r.deuda, 0);
        const corteLabel = prompt(
          'Publicar ' + rowsOut.length + ' unidades (' + morosas + ' morosas · ' + fmtClp(totD) + ') en la pestaña Deudas del Bot WhatsApp para ' + g.nombre + '.\n\nEtiqueta de corte visible para residentes:',
          defaultCorte
        );
        if (corteLabel === null) return;

        btnPushDeudasBot.disabled = true;
        btnPushDeudasBot.textContent = 'Publicando en Bot...';
        try {
          const res = await apiPost({
            action: 'botPushDeudasFromIntranet',
            token: state.token,
            edificioId: g.edificioId,
            edificioNombre: g.nombre,
            corteLabel: corteLabel.trim() || defaultCorte,
            rows: rowsOut,
          });
          if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo actualizar el Bot.');
          alert(res.message);
          loadBotBridgeSummary();
        } catch (err) {
          alert('Error: ' + err.message);
        } finally {
          btnPushDeudasBot.disabled = false;
          btnPushDeudasBot.textContent = '📲 Publicar Saldos al Bot WSP';
        }
      });
    }

    const btnSaveCloud = $('btn-concil-save-cloud');
    if (btnSaveCloud) {
      btnSaveCloud.addEventListener('click', () => {
        const g = getCurrentGemelo();
        if (g) saveCloudConcilInbox(g, { silent: false });
      });
    }
    const btnLoadCloud = $('btn-concil-load-cloud');
    if (btnLoadCloud) {
      btnLoadCloud.addEventListener('click', () => {
        const g = getCurrentGemelo();
        if (g) loadCloudConcilInbox(g, { manual: true });
      });
    }
    const btnClearCloud = $('btn-concil-clear-cloud');
    if (btnClearCloud) {
      btnClearCloud.addEventListener('click', async () => {
        const g = getCurrentGemelo();
        if (!g) return;
        if (!confirm('¿Limpiar la bandeja pendiente compartida en la nube para ' + (g.nombre || g.edificioId) + '? (No borra pagos ya cargados en CF_Log_Pagos.)')) return;
        btnClearCloud.disabled = true;
        btnClearCloud.textContent = 'Limpiando...';
        try {
          const res = await apiPost({
            action: 'concilClearPendingInbox',
            token: state.token,
            edificioId: g.edificioId,
          });
          if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo limpiar la bandeja.');
          delete state.concilPendingSummary[g.edificioId];
          state.concilCloudMeta = null;
          renderConcilCloudBar(g);
          renderCommunitiesList();
          renderCarteraPriorityQueue();
          const banner = $('concil-result-banner');
          if (banner) {
            banner.textContent = '🗑️ Bandeja compartida en la nube limpiada para ' + (g.nombre || g.edificioId) + '.';
            banner.className = 'alert-error concil-banner-ok';
            banner.classList.remove('hidden');
          }
        } catch (err) {
          alert('Error limpiando bandeja nube: ' + err.message);
        } finally {
          btnClearCloud.disabled = false;
          btnClearCloud.textContent = '🗑️ Limpiar Nube';
        }
      });
    }

    const btnRunNightly = $('btn-concil-run-nightly');
    if (btnRunNightly) {
      btnRunNightly.addEventListener('click', async () => {
        if (!confirm('¿Ejecutar ahora el escaneo de Bandeja Drive (cartolas + recaudaciones) y el aprendizaje de comprobantes desde Gmail y Bot WhatsApp?')) return;
        btnRunNightly.disabled = true;
        const origTxt = btnRunNightly.textContent;
        btnRunNightly.textContent = '🌙 Procesando...';
        try {
          const res = await apiPost({ action: 'concilRunNightlyNow', token: state.token });
          if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo completar el proceso nocturno.');
          await loadAllData();
          const g = getCurrentGemelo();
          if (g) {
            state.concilItems = [];
            renderTabConciliacion();
            await loadCloudConcilInbox(g, { auto: true });
          }
          const banner = $('concil-result-banner');
          if (banner) {
            banner.textContent = res.message || 'Proceso completado.';
            banner.className = 'alert-error concil-banner-ok';
            banner.classList.remove('hidden');
          }
        } catch (err) {
          alert('Error en proceso nocturno: ' + err.message);
        } finally {
          btnRunNightly.disabled = false;
          btnRunNightly.textContent = origTxt;
        }
      });
    }

    const btnNightlyToggle = $('btn-concil-nightly-toggle');
    if (btnNightlyToggle) {
      btnNightlyToggle.addEventListener('click', async () => {
        const nextEnable = !state.concilNightlyEnabled;
        btnNightlyToggle.disabled = true;
        try {
          const res = await apiPost({
            action: 'concilSetupNightlyTrigger',
            token: state.token,
            enable: nextEnable,
          });
          if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo cambiar el trigger automático.');
          state.concilNightlyEnabled = Boolean(res.enabled);
          renderConcilCloudBar(getCurrentGemelo());
          const banner = $('concil-result-banner');
          if (banner) {
            banner.textContent = res.message || (state.concilNightlyEnabled ? 'Auto 03:00 AM activado.' : 'Auto 03:00 AM pausado.');
            banner.className = 'alert-error concil-banner-ok';
            banner.classList.remove('hidden');
          }
        } catch (err) {
          alert('Error configurando Auto 03:00 AM: ' + err.message);
        } finally {
          btnNightlyToggle.disabled = false;
        }
      });
    }

    const btnBatchGmail = $('btn-concil-batch-gmail');
    if (btnBatchGmail) {
      btnBatchGmail.addEventListener('click', async () => {
        const g = getCurrentGemelo();
        const items = state.concilItems || [];
        if (!g || items.length === 0) return;
        const targets = items
          .map((it, idx) => ({ idx, it }))
          .filter((x) => (x.it.semaforo === 'REVISAR' || x.it.semaforo === 'CONFLICTO') && !x.it.gmailHint)
          .map((x) => ({
            idx: x.idx,
            fecha: x.it.fecha,
            monto: x.it.monto,
            glosa: x.it.glosa,
            rutDetectado: x.it.rutDetectado,
            titularBanco: x.it.titularBanco,
          }));
        if (targets.length === 0) return;
        btnBatchGmail.disabled = true;
        btnBatchGmail.textContent = 'Buscando Gmail + Bot...';
        try {
          const [res, botRes] = await Promise.all([
            apiPost({
              action: 'cfBatchGmailHints',
              token: state.token,
              edificioId: g.edificioId,
              items: targets,
              unitOptions: state.concilUnits || [],
            }),
            apiPost({
              action: 'botSearchVouchers',
              token: state.token,
              edificioId: g.edificioId,
              dias: 90,
            }).catch(() => ({ ok: false, vouchers: [] })),
          ]);
          if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo consultar Gmail.');
          const hints = res.hints || {};
          Object.keys(hints).forEach((k) => {
            const idx = Number(k);
            if (items[idx]) items[idx].gmailHint = hints[k];
          });
          let wspMatched = 0;
          const vouchers = (botRes && botRes.ok && Array.isArray(botRes.vouchers)) ? botRes.vouchers : [];
          if (vouchers.length > 0) {
            const matchConcilUnit = (code) => {
              const cn = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
              if (!cn) return null;
              return (state.concilUnits || []).find((u) => {
                const un = String(u.unidad || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
                return un === cn || un.endsWith(cn) || cn.endsWith(un);
              });
            };
            targets.forEach((t) => {
              const row = items[t.idx];
              if (!row || row.wspHint) return;
              const rowAmtStr = String(Math.round(Number(row.monto || 0)));
              const rowMs = Date.parse(String(row.fecha || '') + 'T12:00:00');
              const candUnits = Array.isArray(row.candidatas) ? row.candidatas.map((c) => String(c.unidad || c).toUpperCase().replace(/[^A-Z0-9]/g, '')) : [];
              const hit = vouchers.find((v) => {
                const vn = String(v.name || '') + ' ' + String(v.unidadDetectada || '');
                const vAmtMatch = rowAmtStr.length >= 4 && vn.replace(/[^\d]/g, '').indexOf(rowAmtStr) !== -1;
                const vuNorm = String(v.unidadDetectada || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
                const vUnitMatch = Boolean(vuNorm && (candUnits.indexOf(vuNorm) !== -1 || (row.unidad && String(row.unidad).toUpperCase().replace(/[^A-Z0-9]/g, '') === vuNorm)));
                const vMs = Date.parse(String(v.fecha || '').slice(0, 10) + 'T12:00:00');
                const nearDate = Number.isFinite(rowMs) && Number.isFinite(vMs) && Math.abs(rowMs - vMs) <= 5 * 86400000;
                return (vUnitMatch && nearDate) || vAmtMatch;
              });
              if (hit) {
                const mu = matchConcilUnit(hit.unidadDetectada);
                row.wspHint = {
                  name: hit.name,
                  fecha: hit.fecha,
                  url: hit.url,
                  folder: hit.folder,
                  unidadDetectada: hit.unidadDetectada || '',
                  suggestedUnitKey: mu ? getConcilUnitKey(mu) : '',
                  suggestedUnidad: mu ? mu.unidad : '',
                };
                wspMatched++;
              }
            });
          }
          renderTabConciliacion();
          const hasCloudSync1 = Boolean(state.concilCloudMeta || (getConcilCloudSummary(g.edificioId) && Number(getConcilCloudSummary(g.edificioId).pendientesCount || 0) > 0));
          if (hasCloudSync1) {
            saveCloudConcilInbox(g, { silent: true });
          }
          const banner = $('concil-result-banner');
          if (banner) {
            banner.textContent = (res.message || 'Búsqueda en Gmail completada.') + (wspMatched ? (' · 💬 ' + wspMatched + ' comprobante(s) cruzados desde Bot WhatsApp.') : (' · 💬 ' + vouchers.length + ' archivo(s) WSP revisados.'));
            banner.className = 'alert-error concil-banner-ok';
            banner.classList.remove('hidden');
          }
        } catch (err) {
          alert('Error Gmail/Bot lote: ' + err.message);
        } finally {
          btnBatchGmail.disabled = false;
          btnBatchGmail.textContent = '🔎 Pistas Gmail + Bot (Lote)';
        }
      });
    }

    $('input-cartola-file').addEventListener('change', async (ev) => {
      const file = ev.target.files[0];
      ev.target.value = '';
      if (!file) return;
      const g = getCurrentGemelo();
      if (!g) { alert('Selecciona una comunidad primero.'); return; }
      const modeSel = $('select-concil-mode');
      const mode = modeSel ? modeSel.value : 'hybrid';
      const cfId = $('select-cf-community') ? $('select-cf-community').value : '';
      const hasExcelSnap = Boolean(state.cfExcelByEdificio[g.edificioId] && state.cfExcelByEdificio[g.edificioId].units && state.cfExcelByEdificio[g.edificioId].units.length);
      const qObj = state.cfStatus && state.cfStatus.quota;
      const quotaLeft = (qObj && qObj.limit !== null && qObj.remaining !== undefined) ? Number(qObj.remaining) : 999;

      const banner = $('concil-result-banner');
      banner.classList.add('hidden');
      $('concil-table-wrap').innerHTML = '<p class="muted-text">Leyendo cartola y ejecutando Doble Candado...</p>';
      try {
        const movimientos = await parseBankStatementFile(file);
        if (movimientos.length === 0) throw new Error('No se encontraron abonos mayores a $0 en la cartola.');
        state.lastCartolaMovimientos = movimientos;
        state.lastCartolaEdificioId = g.edificioId;
        state.concilLastFileName = file.name;

        const runLocalFallback = (prefixMsg) => {
          const localRes = reconcileStatementLocal(g, movimientos);
          const dupCount = localRes.items.filter((i) => i.semaforo === 'DUPLICADO').length;
          const missingCount = localRes.items.filter((i) => i.semaforo !== 'DUPLICADO' && i.semaforo !== 'IGNORAR').length;
          applyConcilResultToState(
            localRes,
            prefixMsg + missingCount + ' abono(s) por revisar/cargar en CF · ' + dupCount + ' ya registrados/cargados' + (!localRes.hasExcel ? ' (Tip: sube el Excel Recaudación CF arriba para deudas y pagos al día).' : '.'),
            true
          );
        };

        const shouldUseApi = Boolean(
          cfId &&
          (
            mode === 'api' ||
            (mode === 'hybrid' && !hasExcelSnap && state.cfStatus && state.cfStatus.connected && quotaLeft > 5)
          )
        );

        if (!shouldUseApi) {
          const reasonTag = hasExcelSnap
            ? '⚡ Modo Híbrido (Excel CF + Doble Candado · 0 cuota API): '
            : (mode === 'hybrid' && quotaLeft <= 5
              ? '⚡ Modo Híbrido sin cuota API (' + quotaLeft + ' rest.) → Finanzas guardadas + Diccionario: '
              : '⚡ Modo Local (Finanzas guardadas + Diccionario · 0 cuota API): ');
          runLocalFallback(reasonTag);
          return;
        }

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
          reglasConciliacion: (g.fichaLegal && g.fichaLegal.reglasConciliacion) || {},
          includePropertyUsers: false,
        });
        if (!res || !res.ok) {
          const errStr = String((res && res.error) || 'Error ejecutando cruce en servidor.');
          if (/402|cuota|agotada/i.test(errStr)) {
            if (state.cfStatus && state.cfStatus.quota) state.cfStatus.quota.remaining = 0;
            runLocalFallback('⚠️ API CF sin cuota mensual (HTTP 402) → cambiado a Modo Híbrido Excel/Local: ');
            return;
          }
          throw new Error(errStr);
        }
        applyConcilResultToState(res, '🔌 Cruzado vía API CF v2 (ahorro cuota activado)' + (hasExcelSnap ? ' + enriquecido con Excel CF.' : '.'), true, g);
      } catch (err) {
        banner.className = 'alert-error';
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
      const selected = (state.concilItems || []).filter((i) => i.checked && hasConcilUnit(i));
      if (selected.length === 0) return;
      const nonCf = g && isNonCfPlatform(g);
      const wb = window.XLSX.utils.book_new();
      if (nonCf) {
        const platTag = getBuildingPlatform(g).replace(/[^A-Za-z0-9]/g, '');
        const rows = selected.map((it) => ({
          Unidad: it.unidad || '',
          'Fecha Pago': it.fecha || '',
          'Monto Pagado': Math.round(Number(it.monto || 0)),
          'Medio de Pago': it.paymentType === 'deposit' ? 'Depósito' : (it.paymentType === 'cheque' ? 'Cheque' : 'Transferencia'),
          'N° Operación': it.operacion || '',
          'Glosa Cartola': it.glosa || '',
          'RUT Pagador': it.rutDetectado || '',
          'Deuda Referencial': Math.round(Number(it.deudaUnidad || 0)),
          'Verificación GCO': it.motivo || it.semaforo || '',
        }));
        const ws = window.XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = [{ wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 15 }, { wch: 16 }, { wch: 38 }, { wch: 15 }, { wch: 16 }, { wch: 36 }];
        window.XLSX.utils.book_append_sheet(wb, ws, 'Abonos_Kastor');
        window.XLSX.writeFile(wb, 'Abonos_' + (platTag || 'Kastor') + '_' + (g ? g.edificioId : 'GCO') + '_' + new Date().toISOString().slice(0, 10) + '.xlsx');
      } else {
        const rows = formatConcilRowsForCf(g, selected);
        const ws = window.XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = [{ wch: 10 }, { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 18 }, { wch: 44 }];
        window.XLSX.utils.book_append_sheet(wb, ws, 'Pagos_CF');
        window.XLSX.writeFile(wb, 'Carga_Pagos_CF_' + (g ? g.edificioId : 'GCO') + '_' + new Date().toISOString().slice(0, 10) + '.xlsx');
      }
    });

    const btnCsv = $('btn-cf-export-csv');
    if (btnCsv) {
      btnCsv.addEventListener('click', () => {
        const g = getCurrentGemelo();
        const selected = (state.concilItems || []).filter((i) => i.checked && hasConcilUnit(i));
        if (selected.length === 0) return;
        const rows = formatConcilRowsForCf(g, selected);
        const headers = ['Folio', 'Propiedad', 'Monto a pagar', 'Fecha de pago', 'Medio de pago', 'Número documento de pago', 'Comentarios del pago'];
        const csv = [headers.join(',')]
          .concat(rows.map((r) => headers.map((h) => String(r[h] !== undefined ? r[h] : '').replace(/,/g, ' ')).join(',')))
          .join('\r\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'Carga_Pagos_CF_' + (g ? g.edificioId : 'GCO') + '_' + new Date().toISOString().slice(0, 10) + '.csv';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      });
    }

    const btnMarkLoaded = $('btn-cf-mark-loaded');
    if (btnMarkLoaded) {
      btnMarkLoaded.addEventListener('click', async () => {
        const g = getCurrentGemelo();
        const cfId = $('select-cf-community').value;
        const selected = (state.concilItems || []).filter((i) => i.checked && hasConcilUnit(i));
        if (!g || selected.length === 0) return;
        const total = selected.reduce((acc, i) => acc + Number(i.monto || 0), 0);
        if (!confirm('¿Marcar estos ' + selected.length + ' pagos (' + fmtClp(total) + ') como ya cargados en ComunidadFeliz y guardar sus titulares en el Diccionario Maestro?')) return;
        btnMarkLoaded.disabled = true;
        btnMarkLoaded.textContent = 'Registrando...';
        try {
          const res = await apiPost({
            action: 'cfMarkManualLoaded',
            token: state.token,
            edificioId: g.edificioId,
            cfCommunityId: cfId,
            learnSenders: $('chk-cf-learn').checked,
            sourceLabel: 'Importado vía Excel/CSV Masivo CF',
            items: selected,
          });
          if (!res || !res.ok) throw new Error((res && res.error) || 'Error registrando carga.');
          const okSet = new Set(res.hashes || []);
          if (!Array.isArray(state.cfLogPagos)) state.cfLogPagos = [];
          state.concilItems.forEach((it) => {
            if (okSet.has(it.hash) || (it.checked && hasConcilUnit(it))) {
              state.cfLogPagos.unshift({
                edificioId: g.edificioId,
                fecha: String(it.fecha || '').slice(0, 10),
                monto: Math.round(Number(it.monto || 0)),
                unidad: it.unidad || '',
                propertyId: it.propertyId || '',
                operacion: it.operacion || '',
                cfPaymentId: 'MANUAL',
                hash: it.hash || '',
              });
              it.checked = false;
              it.semaforo = 'DUPLICADO';
              it.motivo = 'Registrado en CF_Log_Pagos (Excel / Manual CF)';
            }
          });
          renderTabConciliacion();
          const hasCloudSync1 = Boolean(state.concilCloudMeta || (getConcilCloudSummary(g.edificioId) && Number(getConcilCloudSummary(g.edificioId).pendientesCount || 0) > 0));
          if (hasCloudSync1) {
            saveCloudConcilInbox(g, { silent: true });
          }
          const banner = $('concil-result-banner');
          if (banner) {
            banner.textContent = res.message;
            banner.className = 'alert-error concil-banner-ok';
            banner.classList.remove('hidden');
          }
        } catch (err) {
          alert('Error: ' + err.message);
        } finally {
          btnMarkLoaded.disabled = false;
          btnMarkLoaded.textContent = '✓ Marcar Cargados';
        }
      });
    }

    $('btn-cf-submit-payments').addEventListener('click', async () => {
      const g = getCurrentGemelo();
      const cfId = $('select-cf-community').value;
      const selected = (state.concilItems || []).filter((i) => i.checked && Number(i.propertyId) > 0);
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
        const hasCloudSync2 = Boolean(state.concilCloudMeta || (getConcilCloudSummary(g.edificioId) && Number(getConcilCloudSummary(g.edificioId).pendientesCount || 0) > 0));
        if (hasCloudSync2) {
          saveCloudConcilInbox(g, { silent: true });
        }
        banner.textContent = res.message || 'Proceso finalizado.';
        banner.classList.remove('hidden');
      } catch (err) {
        banner.textContent = 'Error: ' + err.message;
        banner.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = '✅ Cargar en CF (API)';
      }
    });
  }

  function openOrdersTriageModal(g) {
    if (!g) return;
    const snap = state.adminSnapshot || {};
    const openOrders = (snap.ordenes || []).filter((o) => norm(o.edificioId) === norm(g.edificioId) && norm(o.estado) !== 'completada');
    if (openOrders.length === 0) {
      openModal('🧰 Triaje de Órdenes — ' + g.nombre, '<p class="muted-text">✓ No hay órdenes de trabajo abiertas en este edificio.</p>');
      return;
    }

    const nowMs = Date.now();
    const seenKeys = {};
    const dupMap = {};
    const withAge = openOrders.map((o) => {
      const ms = Date.parse(String(o.fecha || '').replace(' ', 'T'));
      const days = !isNaN(ms) ? Math.floor((nowMs - ms) / 86400000) : 0;
      const dKey = norm(o.equipoId) + '|' + norm(o.titulo);
      const isDup = Boolean(seenKeys[dKey]);
      if (!isDup) seenKeys[dKey] = o.id;
      else dupMap[o.id] = true;
      return Object.assign({}, o, { ageDays: days, isDuplicate: isDup });
    });
    const dupCount = Object.keys(dupMap).length;

    openModal(
      '🧰 Triaje Masivo de Órdenes Abiertas — ' + g.nombre + ' (' + withAge.length + ')',
      '<p class="muted-text" style="margin-top:0;font-size:0.84rem;">Cierra o prioriza órdenes antiguas o repetidas en lote para mantener el Briefing Matinal limpio y accionable.</p>' +
      '<div class="row-actions" style="justify-content:space-between;flex-wrap:wrap;margin-bottom:10px;">' +
        '<div class="row-actions" style="flex-wrap:wrap;">' +
          (dupCount > 0 ? '<button type="button" id="btn-tri-sel-dups" class="btn-accent btn-sm">☑️ Duplicadas (' + dupCount + ')</button>' : '') +
          '<button type="button" id="btn-tri-sel-30" class="btn-ghost btn-sm">☑️ &gt;30 días</button>' +
          '<button type="button" id="btn-tri-sel-all" class="btn-ghost btn-sm">Todas</button>' +
          '<button type="button" id="btn-tri-sel-none" class="btn-ghost btn-sm">Ninguna</button>' +
        '</div>' +
        '<input type="text" id="tri-close-note" class="select-quick" placeholder="Nota de cierre / gestión (opcional)..." style="min-width:220px;">' +
      '</div>' +
      '<div class="fin-table-wrap" style="max-height:330px;margin-bottom:12px;">' +
        '<table class="fin-table"><thead><tr><th>Sel.</th><th>Fecha</th><th>Equipo / Título</th><th>Prioridad</th><th>Estado</th></tr></thead><tbody>' +
          withAge.map((o) => (
            '<tr class="' + (o.ageDays > 30 ? 'triage-row-aged' : '') + '">' +
              '<td><input type="checkbox" class="tri-chk" value="' + esc(o.id) + '"' + ((o.isDuplicate || o.ageDays > 30) ? ' checked' : '') + '></td>' +
              '<td>' + esc(String(o.fecha || '').slice(0, 10)) + '<br><span class="muted-text" style="font-size:0.72rem;">' + o.ageDays + 'd</span></td>' +
              '<td><strong>' + esc(o.titulo || o.equipoId) + '</strong>' + (o.isDuplicate ? ' <span class="badge-pill badge-warn">Duplicada</span>' : '') + '<br><span class="muted-text" style="font-size:0.75rem;">' + esc((o.detalle || '').slice(0, 90)) + '</span></td>' +
              '<td><span class="badge-pill ' + (norm(o.prioridad) === 'alta' ? 'badge-crit' : 'badge-muted') + '">' + esc(o.prioridad || 'Media') + '</span></td>' +
              '<td>' + esc(o.estado || 'Pendiente') + '</td>' +
            '</tr>'
          )).join('') +
        '</tbody></table>' +
      '</div>' +
      '<div class="row-actions" style="justify-content:flex-end;gap:10px;flex-wrap:wrap;">' +
        '<button type="button" id="btn-tri-followup" class="btn-ghost">🟠 Marcar "En seguimiento"</button>' +
        '<button type="button" id="btn-tri-complete" class="btn-emerald">✅ Cerrar Seleccionadas (Completada)</button>' +
      '</div>'
    );

    const ageMap = {};
    withAge.forEach((o) => { ageMap[o.id] = o.ageDays; });
    const btnSelDups = $('btn-tri-sel-dups');
    if (btnSelDups) {
      btnSelDups.onclick = () => {
        $('modal-body').querySelectorAll('.tri-chk').forEach((c) => { c.checked = Boolean(dupMap[c.value]); });
      };
    }
    $('btn-tri-sel-30').onclick = () => {
      $('modal-body').querySelectorAll('.tri-chk').forEach((c) => { c.checked = (ageMap[c.value] || 0) > 30; });
    };
    $('btn-tri-sel-all').onclick = () => {
      $('modal-body').querySelectorAll('.tri-chk').forEach((c) => { c.checked = true; });
    };
    $('btn-tri-sel-none').onclick = () => {
      $('modal-body').querySelectorAll('.tri-chk').forEach((c) => { c.checked = false; });
    };

    const runBulk = async (targetEstado, btnEl) => {
      const ids = [];
      $('modal-body').querySelectorAll('.tri-chk:checked').forEach((c) => ids.push(c.value));
      if (ids.length === 0) { alert('Selecciona al menos una orden.'); return; }
      const origTxt = btnEl.textContent;
      btnEl.disabled = true;
      btnEl.textContent = 'Actualizando ' + ids.length + '...';
      try {
        const res = await apiPost({
          action: 'bulkUpdateOrders',
          token: state.token,
          orderIds: ids,
          estado: targetEstado,
          notaCierre: ($('tri-close-note') && $('tri-close-note').value.trim()) || '',
        });
        if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudieron actualizar las órdenes.');
        closeModal();
        alert(res.message);
        await loadAllData();
      } catch (err) {
        alert('Error: ' + err.message);
      } finally {
        if (btnEl && document.body.contains(btnEl)) {
          btnEl.disabled = false;
          btnEl.textContent = origTxt;
        }
      }
    };
    $('btn-tri-complete').onclick = () => runBulk('Completada', $('btn-tri-complete'));
    $('btn-tri-followup').onclick = () => runBulk('En seguimiento', $('btn-tri-followup'));
  }

  function printEmergencySheetA4(g) {
    if (!g) return;
    const f = g.fichaLegal || {};
    const pc = (g.emergenciasChecklist && g.emergenciasChecklist.puntosCriticos) || {};
    const snap = state.adminSnapshot || {};
    const comm = (snap.comunidades || []).find((c) => norm(c.edificioId) === norm(g.edificioId)) || {};
    const appUrl = 'https://gcoadmin.cl/app/?edificio=' + encodeURIComponent(g.edificioId);

    let qrImgSrc = '';
    if (typeof window.QRCode === 'function') {
      try {
        const tmp = document.createElement('div');
        new window.QRCode(tmp, { text: appUrl, width: 150, height: 150, colorDark: '#0F2942', colorLight: '#FFFFFF' });
        const cvs = tmp.querySelector('canvas');
        const img = tmp.querySelector('img');
        qrImgSrc = cvs ? cvs.toDataURL('image/png') : (img ? img.src : '');
      } catch (e) {}
    }

    const ptRows = [
      ['Tablero General Eléctrico', pc.tableroGeneralElectrico || 'Por completar'],
      ['Medidores Eléctricos', pc.medidoresElectricos || 'Por completar'],
      ['Sala de Bombas y Estanques', pc.salaBombasEstanques || 'Por completar'],
      ['Corte General de Gas', pc.corteGas || 'Por completar'],
      ['Red Seca / Húmeda / Inerte', pc.redInerteBomberos || 'Por completar'],
      ['Llave Ducha / Basura', pc.llaveDuchaBasura || 'Por completar'],
      ['Ascensores / Rescate', pc.ascensor || 'Por completar'],
      ['Grupo Electrógeno', pc.grupoElectrogeno || 'Por completar'],
      ['Punto de Reunión y Evacuación', pc.puntoReunion || 'Por completar'],
    ];

    const win = window.open('', '_blank', 'width=900,height=1050');
    if (!win) {
      alert('Permite las ventanas emergentes para generar la Lámina de Emergencia A4.');
      return;
    }
    const html =
      '<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Lámina Emergencia — ' + esc(g.nombre) + '</title>' +
      '<style>' +
        '@page { size: A4 portrait; margin: 12mm; }' +
        'body { font-family: Arial, Helvetica, sans-serif; color: #0F172A; margin: 0; font-size: 11px; line-height: 1.38; }' +
        '.hdr { background: #11271D; color: #fff; padding: 14px 16px; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }' +
        '.hdr h1 { margin: 2px 0; font-size: 18px; color: #7CE089; }' +
        '.tag { font-size: 10px; font-weight: 700; letter-spacing: .06em; color: #FDE68A; }' +
        '.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }' +
        '.card { border: 1px solid #CBD5E1; border-radius: 6px; padding: 8px 10px; background: #F8FAFC; }' +
        '.card b { display: block; font-size: 10px; color: #163A2B; text-transform: uppercase; margin-bottom: 2px; }' +
        '.nums { margin-top: 10px; border: 2px solid #DC2626; border-radius: 8px; padding: 10px 12px; background: #FEF2F2; }' +
        '.nums h2 { margin: 0 0 6px; font-size: 12px; color: #991B1B; }' +
        '.qrbox { text-align: center; background: #fff; padding: 6px; border-radius: 6px; color: #0F172A; font-size: 9px; }' +
        '@media print { .no-print { display: none; } }' +
      '</style></head><body>' +
      '<div class="no-print" style="background:#EEF2FF;padding:8px 12px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;">' +
        '<span>Vista lista para imprimir o guardar PDF (A4 Conserjería)</span>' +
        '<button onclick="window.print()" style="padding:6px 14px;background:#163A2B;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:700;">🖨️ Imprimir / Guardar PDF</button>' +
      '</div>' +
      '<div class="hdr">' +
        '<div>' +
          '<div class="tag">LÁMINA DE EMERGENCIA Y CORTES CRÍTICOS · LEY 21.442</div>' +
          '<h1>' + esc(g.nombre) + ' (' + esc(g.edificioId) + ')</h1>' +
          '<div>' + esc(f.direccion || g.comuna || '') + ' · RUT ' + esc(f.rutComunidad || '--') + '</div>' +
        '</div>' +
        (qrImgSrc ? '<div class="qrbox"><img src="' + qrImgSrc + '" width="86" height="86" alt="QR"><br><b>Reportar / Equipos</b></div>' : '') +
      '</div>' +
      '<div class="nums">' +
        '<h2>TELÉFONOS DE EMERGENCIA Y RESPUESTA INMEDIATA</h2>' +
        '<div><strong>Ambulancia:</strong> 131 &nbsp;|&nbsp; <strong>Bomberos:</strong> 132 &nbsp;|&nbsp; <strong>Carabineros:</strong> 133 &nbsp;|&nbsp; <strong>PDI:</strong> 134</div>' +
        '<div style="margin-top:4px;"><strong>Contactos Edificio / Servicios:</strong> ' + esc(comm.contactosEmergencia || 'Essbio 600 33 11000 · CGE 800 800 767 · GasSur 600 200 1919') + '</div>' +
        (comm.responsablesGco ? '<div style="margin-top:2px;"><strong>Administración GCO:</strong> ' + esc(comm.responsablesGco) + '</div>' : '') +
      '</div>' +
      '<div class="grid">' +
        ptRows.map((r) => '<div class="card"><b>' + esc(r[0]) + '</b><span>' + esc(r[1]) + '</span></div>').join('') +
      '</div>' +
      '<p style="margin-top:10px;font-size:10px;color:#475569;text-align:center;">GCO Gestión de Condominios · Portal Técnico QR: ' + esc(appUrl) + ' · Emitido ' + new Date().toLocaleDateString('es-CL') + '</p>' +
      '</body></html>';
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  function openCarteraAuditModal() {
    const snap = state.adminSnapshot || {};
    const list = getCommunityList();
    const findings = [];
    const nowMs = Date.now();
    const allEquipos = snap.equipos || [];

    list.forEach((it) => {
      const g = it.gemelo;
      const edId = it.id;
      const eqs = allEquipos.filter((e) => norm(e.edificioId) === norm(edId));

      // 1. Equipo_ID duplicados dentro del mismo edificio
      const seenEq = {};
      const dupEq = [];
      eqs.forEach((e) => {
        const k = norm(e.equipoId);
        if (seenEq[k]) dupEq.push(e.equipoId + ' (' + e.nombre + ')');
        seenEq[k] = true;
      });
      if (dupEq.length > 0) {
        findings.push({ sev: 'crit', edId, edName: g.nombre, tab: 'operacion', txt: 'Equipo_ID duplicado(s) en Sheets: ' + dupEq.join(', ') });
      }

      // 2. Proveedor externo con periodicidad <= 14 días (probable error semanal)
      eqs.forEach((e) => {
        const emp = norm(e.empresa);
        const per = Number(e.periodicidadDias || 30);
        if (emp && emp !== 'gco' && emp !== 'por asignar' && per <= 14) {
          findings.push({ sev: 'warn', edId, edName: g.nombre, tab: 'operacion', txt: e.nombre + ' (' + e.empresa + ') tiene periodicidad de ' + per + ' días.' });
        }
      });

      // 3. Documentos vencidos
      const expiredDocs = (snap.documentos || []).filter((d) => norm(d.edificioId) === norm(edId) && d.diasRestantes !== null && d.diasRestantes < 0);
      if (expiredDocs.length > 0) {
        findings.push({ sev: 'crit', edId, edName: g.nombre, tab: 'operacion', txt: expiredDocs.length + ' documento(s) vencido(s): ' + expiredDocs.map((d) => d.titulo).slice(0, 2).join('; ') });
      }

      // 4. Órdenes abiertas > 30 días
      const agedOrders = (snap.ordenes || []).filter((o) => {
        if (norm(o.edificioId) !== norm(edId) || norm(o.estado) === 'completada') return false;
        const ms = Date.parse(String(o.fecha || '').replace(' ', 'T'));
        return !isNaN(ms) && (nowMs - ms) > 30 * 86400000;
      });
      if (agedOrders.length > 0) {
        findings.push({ sev: 'warn', edId, edName: g.nombre, tab: 'operacion', txt: agedOrders.length + ' orden(es) de trabajo abiertas hace más de 30 días (usar Triaje).' });
      }

      // 5. Puntos críticos Ley 21.442
      const critLey = ((g.emergenciasChecklist && g.emergenciasChecklist.ley21442) || []).filter((x) => norm(x.estado) === 'critico');
      if (critLey.length > 0) {
        findings.push({ sev: 'crit', edId, edName: g.nombre, tab: 'operacion', txt: critLey.length + ' punto(s) Ley 21.442 Crítico(s): ' + critLey.map((c) => c.item).join('; ') });
      }
    });

    openModal(
      '🩺 Auditoría de Integridad de Cartera (' + findings.length + ' hallazgo(s))',
      findings.length === 0
        ? '<p class="muted-text">✓ Excelente: no se detectaron inconsistencias de IDs, periodicidades erróneas, documentos vencidos ni brechas críticas.</p>'
        : '<p class="muted-text" style="margin-top:0;font-size:0.84rem;">Revisión automática de consistencia entre Google Sheets, equipos, documentos y órdenes:</p>' +
          '<div class="ops-list" style="max-height:420px;">' +
            findings.map((f, idx) => (
              '<div class="ops-row" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">' +
                '<div><span class="badge-pill ' + (f.sev === 'crit' ? 'badge-crit' : 'badge-warn') + '">' + (f.sev === 'crit' ? 'Crítico' : 'Revisar') + '</span> <strong>' + esc(f.edName) + ':</strong> ' + esc(f.txt) + '</div>' +
                '<button type="button" class="btn-ghost btn-sm audit-jump" data-aj="' + idx + '">Ir →</button>' +
              '</div>'
            )).join('') +
          '</div>'
    );

    $('modal-body').querySelectorAll('.audit-jump').forEach((b) => {
      b.addEventListener('click', () => {
        const f = findings[Number(b.getAttribute('data-aj'))];
        closeModal();
        if (f) {
          openBuilding(f.edId);
          const tb = document.querySelector('.tab-btn[data-tab="' + f.tab + '"]');
          if (tb) tb.click();
        }
      });
    });
  }

  async function openContractorLinkModal(g, orderId, triggerBtn) {
    if (!orderId) return;
    const origTxt = triggerBtn ? triggerBtn.textContent : '';
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = 'Generando...';
    }
    try {
      const res = await apiPost({ action: 'createContractorLink', token: state.token, orderId: orderId });
      if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo generar el enlace de contratista.');
      const waMsg = res.whatsappText || ('Hola, adjunto Orden de Trabajo ' + orderId + ' (' + (g ? g.nombre : '') + '). Registra llegada, fotos y firma aquí: ' + res.link);
      const waHref = 'https://wa.me/?text=' + encodeURIComponent(waMsg);
      openModal(
        '🔗 Link Mágico Contratista — ' + orderId,
        '<p class="muted-text" style="margin-top:0;font-size:0.84rem;">El técnico externo abre este enlace sin contraseña para hacer check-in, subir fotos con estampa y firmar el cierre de la orden.</p>' +
        '<label class="field"><span>Enlace directo</span><input type="text" id="ctr-link-url" readonly value="' + esc(res.link) + '"></label>' +
        '<label class="field" style="margin-top:8px;"><span>Mensaje listo para WhatsApp</span><textarea id="ctr-wa-msg" rows="4">' + esc(waMsg) + '</textarea></label>' +
        '<div class="row-actions" style="margin-top:12px;justify-content:space-between;flex-wrap:wrap;">' +
          '<button type="button" id="btn-ctr-copy-link" class="btn-ghost">📋 Copiar Link</button>' +
          '<a id="btn-ctr-send-wa" href="' + esc(waHref) + '" target="_blank" rel="noopener noreferrer" class="btn-emerald">📲 Enviar por WhatsApp ↗</a>' +
        '</div>'
      );
      $('btn-ctr-copy-link').onclick = () => copyTextSafe($('ctr-link-url').value, 'Enlace de contratista copiado.');
      $('ctr-wa-msg').addEventListener('input', () => {
        $('btn-ctr-send-wa').href = 'https://wa.me/?text=' + encodeURIComponent($('ctr-wa-msg').value);
      });
    } catch (err) {
      alert('Error: ' + err.message);
    } finally {
      if (triggerBtn && document.body.contains(triggerBtn)) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = origTxt;
      }
    }
  }

  function exportAuditFolderIndex(g) {
    if (!g) return;
    const f = g.fichaLegal || {};
    const pol = (g.segurosGarantias && g.segurosGarantias.poliza) || {};
    const snap = state.adminSnapshot || {};
    const sameEd = (x) => x && norm(x.edificioId) === norm(g.edificioId);
    const docs = (snap.documentos || []).filter(sameEd);
    const equipos = getEquiposForBuilding(g.edificioId);
    const acuerdos = (snap.acuerdos || []).filter(sameEd);
    const comm = (snap.comunidades || []).find((c) => norm(c.edificioId) === norm(g.edificioId)) || {};
    const fin = g.finanzasGC || {};
    const finMeses = Array.isArray(fin.meses) ? fin.meses : [];
    const lastFin = finMeses.length ? finMeses[finMeses.length - 1] : null;
    const planosCount = (g.planos && Array.isArray(g.planos.archivos)) ? g.planos.archivos.length : 0;

    const win = window.open('', '_blank', 'width=960,height=1050');
    if (!win) {
      alert('Permite las ventanas emergentes para generar el Índice de Carpeta de Auditoría.');
      return;
    }
    const html =
      '<!DOCTYPE html><html lang="es-CL"><head><meta charset="UTF-8">' +
      '<title>Carpeta Auditoría / Entrega — ' + esc(g.nombre) + '</title>' +
      '<style>' +
        '@page { size: A4 portrait; margin: 12mm; }' +
        'body { font-family: Arial, Helvetica, sans-serif; color: #0F172A; margin: 0; padding: 16px; font-size: 11px; line-height: 1.4; }' +
        '.hdr { background: #11271D; color: #fff; padding: 14px 18px; border-radius: 8px; margin-bottom: 12px; }' +
        '.hdr h1 { margin: 3px 0 0; font-size: 18px; color: #7CE089; }' +
        'h2 { font-size: 13px; color: #163A2B; border-left: 4px solid #2E7D32; padding-left: 8px; margin: 14px 0 6px; }' +
        'table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 10.5px; }' +
        'th, td { border: 1px solid #CBD5E1; padding: 5px 7px; text-align: left; vertical-align: top; }' +
        'th { background: #F1F5F9; font-weight: 700; }' +
        '.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; }' +
        '.box { border: 1px solid #CBD5E1; border-radius: 6px; padding: 8px 10px; background: #F8FAFC; }' +
        '@media print { .no-print { display: none; } body { padding: 0; } }' +
      '</style></head><body>' +
      '<div class="no-print" style="background:#EEF2FF;padding:8px 12px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;">' +
        '<span>Índice Maestro de Auditoría y Entrega de Administración (PDF / Enlaces Drive)</span>' +
        '<button onclick="window.print()" style="padding:6px 14px;background:#163A2B;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:700;">🖨️ Imprimir / Guardar PDF</button>' +
      '</div>' +
      '<div class="hdr">' +
        '<div style="font-size:10px;font-weight:700;color:#FDE68A;">GCO GESTIÓN DE CONDOMINIOS · CARPETA MAESTRA DE AUDITORÍA Y TRANSPARENCIA</div>' +
        '<h1>' + esc(g.nombre) + ' (' + esc(g.edificioId) + ')</h1>' +
        '<div>' + esc(f.direccion || g.comuna || '') + ' · RUT ' + esc(f.rutComunidad || '--') + ' · Emitido: ' + new Date().toLocaleDateString('es-CL') + '</div>' +
      '</div>' +
      '<div class="grid">' +
        '<div class="box"><strong>Identidad Legal y Comité</strong><br>CBR: ' + esc(f.reglamentoCbr || '--') + '<br>Comité: ' + esc(comm.comiteRepresentantes || f.comiteVigencia || '--') + '<br>Planos Carpeta Cero indexados: ' + planosCount + (g.driveFolderId ? (' · <a href="https://drive.google.com/drive/folders/' + esc(g.driveFolderId) + '" target="_blank">Abrir Drive ↗</a>') : '') + '</div>' +
        '<div class="box"><strong>Seguros y Pulso Financiero (Anonimizado)</strong><br>Póliza: ' + esc((pol.aseguradora || '--') + ' N° ' + (pol.numeroPoliza || '--') + ' (' + (pol.montoAseguradoUF || '--') + ' UF · vence ' + (pol.vigenciaFin || '--') + ')') + '<br>' + (lastFin ? ('Último cierre ' + esc(lastFin.periodo) + ': Recaudación ' + esc(lastFin.tasaRecaudacionPct || 0) + '% · Mora acum. ' + fmtClp(lastFin.totalSaldoPendiente || 0)) : 'Sin histórico financiero cargado') + '</div>' +
      '</div>' +
      '<h2>1. Catastro Documental y Certificaciones Normativas (' + docs.length + ')</h2>' +
      '<table><thead><tr><th>Categoría</th><th>Documento / Título</th><th>Vencimiento</th><th>Estado</th><th>Respaldo</th></tr></thead><tbody>' +
        (docs.length ? docs.map((d) => '<tr><td>' + esc(d.categoria) + '</td><td>' + esc(d.titulo) + '</td><td>' + esc(d.fechaVencimiento || '--') + '</td><td>' + esc(d.estadoVencimiento || '--') + '</td><td>' + (d.linkPdf ? '<a href="' + esc(d.linkPdf) + '" target="_blank">Drive ↗</a>' : 'Pendiente') + '</td></tr>').join('') : '<tr><td colspan="5">Sin documentos cargados</td></tr>') +
      '</tbody></table>' +
      '<h2>2. Estado de Equipos e Instalaciones (' + equipos.length + ')</h2>' +
      '<table><thead><tr><th>Equipo / Sector</th><th>Mantenedor</th><th>Periodicidad</th><th>Última / Próxima Visita</th><th>Semáforo</th></tr></thead><tbody>' +
        (equipos.length ? equipos.map((e) => { const s = e.semaforo || {}; return '<tr><td><strong>' + esc(e.nombre) + '</strong> (' + esc(e.equipoId) + ')</td><td>' + esc(e.empresa || '--') + '</td><td>' + esc(e.periodicidadDias || '--') + ' d</td><td>' + esc((s.ultimaVisita || '--') + ' → ' + (s.proximaVisita || '--')) + '</td><td>' + esc(s.etiquetaCorta || s.color || '--') + '</td></tr>'; }).join('') : '<tr><td colspan="5">Sin equipos registrados</td></tr>') +
      '</tbody></table>' +
      '<h2>3. Acuerdos de Comité en Seguimiento (' + acuerdos.length + ')</h2>' +
      '<table><thead><tr><th>Fecha</th><th>Materia</th><th>Acuerdo</th><th>Responsable</th><th>Estado</th></tr></thead><tbody>' +
        (acuerdos.length ? acuerdos.slice(0, 15).map((a) => '<tr><td>' + esc(a.fechaSesion) + '</td><td>' + esc(a.materia) + '</td><td>' + esc(a.acuerdo) + '</td><td>' + esc(a.responsable) + '</td><td>' + esc(a.estado) + '</td></tr>').join('') : '<tr><td colspan="5">Sin acuerdos registrados</td></tr>') +
      '</tbody></table>' +
      '</body></html>';
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  /* ======================================================================
     RONDA 19: BUSCADOR GLOBAL CTRL+K & DIRECTORIO UNIFICADO
     ====================================================================== */
  function openGlobalSearchModal() {
    openModal(
      '🔍 Buscador Global GCO (Ctrl+K)',
      '<input type="search" id="gsearch-inp" class="gsearch-input" placeholder="Busca unidad (ej. 304), residente, RUT, equipo, ticket o proveedor...">' +
      '<div id="gsearch-results" style="max-height:420px;overflow-y:auto;"></div>'
    );
    const inp = $('gsearch-inp');
    const out = $('gsearch-results');

    const renderResults = () => {
      const q = norm(inp.value);
      const gemelos = Object.values(state.gemelosById || {});
      const snap = state.adminSnapshot || {};
      const actions = [];

      // 1. Comunidades
      const commMatches = gemelos.filter((g) => !q || norm(g.nombre + ' ' + g.edificioId + ' ' + g.comuna).indexOf(q) !== -1).slice(0, 4);
      // 2. Unidades & Pagadores (Finanzas + Diccionario)
      const unitMatches = [];
      const seenU = {};
      gemelos.forEach((g) => {
        const finUnits = (g.finanzasGC && g.finanzasGC.unidades) || [];
        const ctrl = findControlDataForGemelo(g);
        const ctrlMap = {};
        ((ctrl && ctrl.units) || []).forEach((cu) => { ctrlMap[extractUnitFinKey(cu.unidad)] = cu; });
        finUnits.forEach((u) => {
          const uk = extractUnitFinKey(u.unidad);
          const cu = ctrlMap[uk];
          const dictHits = (state.cfDiccionario || []).filter((d) => norm(d.edificioId) === norm(g.edificioId) && extractUnitFinKey(d.unidad) === uk);
          const hay = norm(g.nombre + ' ' + u.unidad + ' ' + (cu ? (cu.residente + ' ' + cu.rut + ' ' + (cu.phones || []).join(' ')) : '') + ' ' + dictHits.map((d) => d.clave).join(' '));
          if (!q || hay.indexOf(q) !== -1) {
            const k = g.edificioId + '|' + uk;
            if (!seenU[k] && unitMatches.length < 8) {
              seenU[k] = true;
              unitMatches.push({ g, unidad: u.unidad, balance: u.balanceActual, sub: cu ? (cu.residente || '') : (dictHits[0] ? dictHits[0].clave : '') });
            }
          }
        });
      });
      // 3. Equipos & Tickets/OTs
      const eqMatches = (snap.equipos || []).filter((e) => norm(e.edificioId) !== 'demo' && (!q || norm(e.nombre + ' ' + e.empresa + ' ' + e.equipoId).indexOf(q) !== -1)).slice(0, 6);
      const tkMatches = (snap.tickets || []).filter((t) => norm(t.estado) !== 'resuelto' && (!q || norm(t.descripcion + ' ' + t.equipoId + ' ' + t.id).indexOf(q) !== -1)).slice(0, 5);
      const otMatches = (snap.ordenes || []).filter((o) => norm(o.estado) !== 'completada' && (!q || norm(o.titulo + ' ' + o.detalle + ' ' + o.id).indexOf(q) !== -1)).slice(0, 5);

      const renderGroup = (title, rowsHtml) => rowsHtml ? ('<div class="gsearch-group-title">' + esc(title) + '</div><div class="gsearch-list">' + rowsHtml + '</div>') : '';
      const addAct = (fn) => { actions.push(fn); return actions.length - 1; };

      const commHtml = commMatches.map((g) => {
        const ai = addAct(() => { closeModal(); openBuilding(g.edificioId); });
        return '<button type="button" class="gsearch-item" data-gsi="' + ai + '"><span><strong>' + esc(g.nombre) + '</strong> <span class="muted-text">(' + esc(g.comuna || g.edificioId) + ')</span></span><span class="badge-pill">Abrir Gemelo →</span></button>';
      }).join('');

      const unitHtml = unitMatches.map((u) => {
        const ai = addAct(() => {
          closeModal();
          openBuilding(u.g.edificioId);
          openUnit360Modal(u.g, u.unidad);
        });
        return '<button type="button" class="gsearch-item" data-gsi="' + ai + '"><span><strong>' + esc(u.g.nombre) + ' · Unidad ' + esc(u.unidad) + '</strong>' + (u.sub ? (' <span class="muted-text">(' + esc(u.sub) + ')</span>') : '') + '</span><span class="badge-pill ' + (u.balance < 0 ? 'badge-warn' : '') + '">Ficha 360° →</span></button>';
      }).join('');

      const eqHtml = eqMatches.map((e) => {
        const ai = addAct(() => {
          closeModal();
          openBuilding(e.edificioId);
          const tb = document.querySelector('.tab-btn[data-tab="operacion"]');
          if (tb) tb.click();
        });
        return '<button type="button" class="gsearch-item" data-gsi="' + ai + '"><span><strong>' + esc(e.nombre) + '</strong> · ' + esc(e.empresa || 'Sin mantenedor') + '</span><span class="badge-pill ' + (e.semaforo && e.semaforo.color === 'rojo' ? 'badge-crit' : 'badge-muted') + '">' + esc((e.semaforo && e.semaforo.etiquetaCorta) || e.edificioId) + '</span></button>';
      }).join('');

      const opsHtml = tkMatches.map((t) => {
        const ai = addAct(() => {
          closeModal();
          openBuilding(t.edificioId);
          const tb = document.querySelector('.tab-btn[data-tab="operacion"]');
          if (tb) tb.click();
        });
        return '<button type="button" class="gsearch-item" data-gsi="' + ai + '"><span><span class="badge-pill badge-warn">Ticket</span> ' + esc(t.equipoId || '') + ': ' + esc(String(t.descripcion || '').slice(0, 60)) + '</span><span class="badge-pill badge-muted">' + esc(t.edificioId) + '</span></button>';
      }).join('') + otMatches.map((o) => {
        const ai = addAct(() => {
          closeModal();
          openBuilding(o.edificioId);
          const tb = document.querySelector('.tab-btn[data-tab="operacion"]');
          if (tb) tb.click();
        });
        return '<button type="button" class="gsearch-item" data-gsi="' + ai + '"><span><span class="badge-pill badge-blue">OT</span> ' + esc(o.titulo || o.id) + '</span><span class="badge-pill badge-muted">' + esc(o.edificioId) + '</span></button>';
      }).join('');

      out.innerHTML = (
        renderGroup('Comunidades', commHtml) +
        renderGroup('Unidades & Pagadores (Ficha 360°)', unitHtml) +
        renderGroup('Equipos & Mantenedores', eqHtml) +
        renderGroup('Tickets & Órdenes Abiertas', opsHtml)
      ) || '<p class="muted-text">Sin resultados para "' + esc(inp.value) + '".</p>';

      out.querySelectorAll('[data-gsi]').forEach((b) => {
        b.onclick = () => actions[Number(b.getAttribute('data-gsi'))]();
      });
    };

    inp.addEventListener('input', renderResults);
    renderResults();
    setTimeout(() => inp.focus(), 30);
  }

  function openAddDirectoryContactModal(g) {
    if (!g) return;
    openModal(
      '📇 Agregar Contacto al Directorio — ' + g.nombre,
      '<form id="dir-add-form" class="stack-form">' +
        '<div class="two-col-grid">' +
          '<label class="field"><span>Nombre / Empresa</span><input name="nombre" placeholder="Ej. Ascensores JGR / Eléctrico" required></label>' +
          '<label class="field"><span>Categoría</span><select name="categoria"><option value="PROVEEDOR">Proveedor / Mantenedor</option><option value="COMITE">Comité / Personal</option><option value="EMERGENCIA">Emergencia / Siniestros</option></select></label>' +
          '<label class="field"><span>Rol / Especialidad</span><input name="rol" placeholder="Ej. Gasfitería / Corredor Seguros"></label>' +
          '<label class="field"><span>Teléfono / WhatsApp</span><input name="telefono" placeholder="+569..."></label>' +
        '</div>' +
        '<label class="field"><span>Correo Electrónico</span><input name="email" type="email" placeholder="contacto@empresa.cl"></label>' +
        '<label class="field"><span>Notas</span><input name="notas" placeholder="Horario, N° contrato o detalle..."></label>' +
        '<button type="submit" class="btn-emerald">💾 Guardar en Directorio</button>' +
      '</form>'
    );
    $('dir-add-form').onsubmit = (ev) => {
      ev.preventDefault();
      const fm = ev.target;
      if (!g.fichaLegal) g.fichaLegal = {};
      if (!Array.isArray(g.fichaLegal.directorioCustom)) g.fichaLegal.directorioCustom = [];
      g.fichaLegal.directorioCustom.unshift({
        id: 'DIR-' + Date.now(),
        nombre: fm.nombre.value.trim(),
        categoria: fm.categoria.value,
        rol: fm.rol.value.trim(),
        telefono: fm.telefono.value.trim(),
        email: fm.email.value.trim(),
        notas: fm.notas.value.trim(),
      });
      persistLocalGemelo(g);
      closeModal();
      renderTabDirectorio();
      syncCurrentToCloud();
    };
  }

  async function loadBotDirectoryForBuilding(g, forceRefresh) {
    if (!g || isGgccRole() || !state.backendSupportsIntranet) return;
    if (!forceRefresh && state.botDirCache[g.edificioId]) {
      renderTabDirectorio();
      return;
    }
    if (state.botDirLoading) return;
    state.botDirLoading = true;
    const btn = $('btn-load-bot-dir');
    const statusEl = $('dir-bot-status');
    if (btn) { btn.disabled = true; btn.textContent = 'Cargando padrón...'; }
    if (statusEl) statusEl.textContent = 'Consultando Padrón, Estacionamientos y Contactos WhatsApp desde Bot Sheet (en memoria de sesión)...';
    try {
      const res = await apiPost({ action: 'botSearchDirectory', token: state.token, edificioId: g.edificioId });
      if (!res || !res.ok) throw new Error((res && res.error) || 'No se pudo cargar el padrón del Bot.');
      state.botDirCache[g.edificioId] = res;
      if (statusEl) {
        const c = res.counts || {};
        statusEl.textContent = '✅ En vivo (Bot Sheet): ' + (c.directorio || 0) + ' registros de padrón · ' + (c.estacionamientos || 0) + ' estacionamientos/patentes · ' + (c.contactosWsp || 0) + ' contactos WhatsApp (solo en memoria de esta sesión).';
      }
    } catch (err) {
      if (statusEl) statusEl.textContent = '⚠️ ' + (err.message || 'Error leyendo Bot Sheet.');
    } finally {
      state.botDirLoading = false;
      if (btn) { btn.disabled = false; btn.textContent = '🔄 Actualizar Padrón y Patentes (Bot)'; }
      renderTabDirectorio();
    }
  }

  function renderTabDirectorio() {
    const wrap = $('directorio-content-wrap');
    const chipsWrap = $('dir-filter-chips');
    const statusEl = $('dir-bot-status');
    const g = getCurrentGemelo();
    if (!wrap || !chipsWrap || !g) return;

    // Auto-cargar padrón/patentes en memoria de sesión (solo Admin)
    const botData = state.botDirCache[g.edificioId] || null;
    if (!botData && !state.botDirLoading && !isGgccRole() && state.backendSupportsIntranet && state.activeTab === 'directorio') {
      loadBotDirectoryForBuilding(g, false);
    }
    if (statusEl && botData) {
      const c = botData.counts || {};
      statusEl.textContent = '✅ En vivo (Bot Sheet): ' + (c.directorio || 0) + ' registros de padrón · ' + (c.estacionamientos || 0) + ' estacionamientos/patentes · ' + (c.contactosWsp || 0) + ' contactos WhatsApp (solo en memoria de esta sesión).';
    }

    const entries = [];
    const seenProv = {};
    const snap = state.adminSnapshot || {};
    const contratosMap = (g.fichaLegal && g.fichaLegal.contratosEquipos) || {};
    const commProf = (snap.comunidades || []).find((c) => norm(c.edificioId) === norm(g.edificioId)) || {};

    // 1. Proveedores desde Equipos + Contratos + Cotizaciones + Póliza + Custom
    getEquiposForBuilding(g.edificioId).forEach((eq) => {
      const emp = String(eq.empresa || '').trim();
      const ct = contratosMap[eq.equipoId] || {};
      if (!emp && !ct.telefonoEmergencia && !ct.emailContacto) return;
      const key = norm(emp || eq.nombre);
      if (seenProv[key]) {
        seenProv[key].nota += ', ' + eq.nombre;
        return;
      }
      const item = {
        cat: 'PROVEEDOR',
        titulo: emp || eq.nombre,
        rol: 'Mantenedor · ' + (ct.tarifaMensual || 'Contrato equipo'),
        telefono: ct.telefonoEmergencia || '',
        email: ct.emailContacto || '',
        nota: 'Equipos: ' + eq.nombre,
      };
      seenProv[key] = item;
      entries.push(item);
    });

    const pol = (g.segurosGarantias && g.segurosGarantias.poliza) || {};
    if (pol.corredorNombre || pol.corredorEmail) {
      entries.push({
        cat: 'PROVEEDOR',
        titulo: pol.corredorNombre || pol.aseguradora || 'Seguro Multirriesgo',
        rol: 'Corredor Seguros · Póliza ' + (pol.numeroPoliza || '--'),
        telefono: pol.asistenciaTelefono || pol.callCenterSiniestros || '',
        email: pol.corredorEmail || '',
        nota: 'Vence ' + (pol.vigenciaFin || '--'),
      });
    }

    ((g.fichaLegal && g.fichaLegal.directorioCustom) || []).forEach((dc) => {
      entries.push({
        cat: dc.categoria === 'COMITE' ? 'COMITE' : 'PROVEEDOR',
        titulo: dc.nombre,
        rol: dc.rol || dc.categoria,
        telefono: dc.telefono || '',
        email: dc.email || '',
        nota: dc.notas || '',
        customId: dc.id,
      });
    });

    // 2. Comité, Conserjería y Emergencias (hoja Comunidades)
    if (commProf.comiteRepresentantes) {
      entries.push({ cat: 'COMITE', titulo: 'Comité de Administración', rol: 'Vigencia ' + (commProf.comiteVigencia || '--'), telefono: '', email: '', nota: commProf.comiteRepresentantes });
    }
    if (commProf.personalTurnos) {
      entries.push({ cat: 'COMITE', titulo: 'Personal / Conserjería', rol: 'Turnos del Edificio', telefono: '', email: '', nota: commProf.personalTurnos });
    }
    if (commProf.contactosEmergencia) {
      entries.push({ cat: 'COMITE', titulo: 'Contactos de Emergencia', rol: 'Protocolo Operativo', telefono: '', email: '', nota: commProf.contactosEmergencia });
    }

    // Indexar datos en vivo del Bot Sheet (Padrón, Estacionamientos y Contactos WSP)
    const botDirByUnit = {};
    const botEstByUnit = {};
    const botCntByUnit = {};
    if (botData) {
      (botData.directorio || []).forEach((bd) => {
        const uk = extractUnitFinKey(bd.unidad);
        if (!uk) return;
        if (!botDirByUnit[uk]) botDirByUnit[uk] = [];
        botDirByUnit[uk].push(bd);
      });
      (botData.estacionamientos || []).forEach((be) => {
        const uk = extractUnitFinKey(be.unidad);
        if (uk) {
          if (!botEstByUnit[uk]) botEstByUnit[uk] = [];
          botEstByUnit[uk].push(be);
        }
        entries.push({
          cat: 'ESTACIONAMIENTO',
          titulo: 'Estac. ' + (be.estacionamiento || '--') + (be.unidad ? (' · Unidad ' + be.unidad) : ''),
          rol: be.vehiculo ? ('🚗 ' + be.vehiculo) : 'Estacionamiento',
          telefono: (uk && botDirByUnit[uk] && botDirByUnit[uk][0] && botDirByUnit[uk][0].telefono) || '',
          email: (uk && botDirByUnit[uk] && botDirByUnit[uk][0] && botDirByUnit[uk][0].email) || '',
          nota: [
            uk && botDirByUnit[uk] ? ('Padrón: ' + botDirByUnit[uk].map((p) => p.nombre + (p.rol ? (' (' + p.rol + ')') : '')).slice(0, 2).join(' / ')) : '',
            be.observacion || '',
          ].filter(Boolean).join(' · '),
          unitCode: be.unidad || '',
        });
      });
      (botData.contactosWsp || []).forEach((bc) => {
        const uk = extractUnitFinKey((bc.torre ? (bc.torre + ' ') : '') + (bc.unidad || ''));
        if (!uk) return;
        if (!botCntByUnit[uk]) botCntByUnit[uk] = [];
        botCntByUnit[uk].push(bc);
      });
    }

    // 3. Residentes y Pagadores por Unidad (Finanzas + Diccionario + GCO Control + Bot Sheet en vivo)
    const finUnits = (g.finanzasGC && g.finanzasGC.unidades) || [];
    const ctrl = findControlDataForGemelo(g);
    const ctrlMap = {};
    ((ctrl && ctrl.units) || []).forEach((cu) => { ctrlMap[extractUnitFinKey(cu.unidad)] = cu; });
    finUnits.forEach((u) => {
      const uk = extractUnitFinKey(u.unidad);
      const cu = ctrlMap[uk];
      const bdList = botDirByUnit[uk] || [];
      const beList = botEstByUnit[uk] || [];
      const bcList = botCntByUnit[uk] || [];
      const mainBd = bdList[0] || null;
      const bestName = (mainBd && mainBd.nombre) || (cu && cu.residente) || (bcList[0] && bcList[0].nombre) || '';
      const bestPhone = (mainBd && mainBd.telefono) || (bcList[0] && bcList[0].telefono) || (cu && cu.phones && cu.phones[0]) || '';
      const bestEmail = (mainBd && mainBd.email) || (cu && cu.emails && cu.emails[0]) || '';
      const estTxt = beList.map((b) => '#' + b.estacionamiento + (b.vehiculo ? (' ' + b.vehiculo) : '')).join(', ') ||
        ((mainBd && mainBd.estacionamiento) ? ('#' + mainBd.estacionamiento) : '');
      const bodTxt = (bdList.find((x) => x.bodega) || {}).bodega || '';
      const dictHits = (state.cfDiccionario || []).filter((d) => norm(d.edificioId) === norm(g.edificioId) && extractUnitFinKey(d.unidad) === uk);
      const notaParts = [];
      if (bdList.length > 1) notaParts.push('Contactos: ' + bdList.map((x) => x.nombre + (x.rol ? (' (' + x.rol + ')') : '')).slice(0, 3).join(' / '));
      if (estTxt) notaParts.push('🚗 Estac.: ' + estTxt);
      if (bodTxt) notaParts.push('📦 Bodega: ' + bodTxt);
      if (dictHits.length) notaParts.push('Pagadores: ' + dictHits.slice(0, 2).map((d) => d.clave).join(' / '));

      entries.push({
        cat: 'RESIDENTE',
        titulo: 'Unidad ' + u.unidad + (bestName ? (' — ' + bestName) : ''),
        rol: 'Prorrateo ' + Number(u.prorrateoPct || 0).toFixed(2) + '% · Balance ' + fmtClp(u.balanceActual || 0) + (mainBd && mainBd.rol ? (' · ' + mainBd.rol) : ''),
        telefono: bestPhone,
        email: bestEmail,
        nota: notaParts.join(' · ') || 'Clic en Ficha 360° para ver historial',
        unitCode: u.unidad,
      });
    });

    const cntBy = {
      ALL: entries.length,
      PROVEEDOR: entries.filter((e) => e.cat === 'PROVEEDOR').length,
      COMITE: entries.filter((e) => e.cat === 'COMITE').length,
      RESIDENTE: entries.filter((e) => e.cat === 'RESIDENTE').length,
      ESTACIONAMIENTO: entries.filter((e) => e.cat === 'ESTACIONAMIENTO').length,
    };
    const chips = [
      { id: 'ALL', lbl: 'Todos (' + cntBy.ALL + ')' },
      { id: 'PROVEEDOR', lbl: '🔧 Proveedores (' + cntBy.PROVEEDOR + ')' },
      { id: 'COMITE', lbl: '🏛️ Comité y Personal (' + cntBy.COMITE + ')' },
      { id: 'RESIDENTE', lbl: '🏠 Unidades / Residentes (' + cntBy.RESIDENTE + ')' },
      ...(cntBy.ESTACIONAMIENTO > 0 ? [{ id: 'ESTACIONAMIENTO', lbl: '🚗 Estacionamientos y Patentes (' + cntBy.ESTACIONAMIENTO + ')' }] : []),
    ];
    chipsWrap.innerHTML = chips.map((c) => '<button type="button" class="chip-btn' + (state.dirFilter === c.id ? ' active' : '') + '" data-df="' + c.id + '">' + esc(c.lbl) + '</button>').join('');
    chipsWrap.querySelectorAll('[data-df]').forEach((b) => {
      b.onclick = () => { state.dirFilter = b.getAttribute('data-df'); renderTabDirectorio(); };
    });

    const q = norm(state.dirSearch);
    const filtered = entries.filter((e) => {
      if (state.dirFilter !== 'ALL' && e.cat !== state.dirFilter) return false;
      if (!q) return true;
      return norm(e.titulo + ' ' + e.rol + ' ' + e.telefono + ' ' + e.email + ' ' + e.nota).indexOf(q) !== -1;
    });

    wrap.innerHTML = filtered.length === 0
      ? '<p class="muted-text">No hay contactos que coincidan con el filtro.</p>'
      : '<div class="dir-grid">' + filtered.slice(0, 90).map((e, i) => {
          const waNum = String(e.telefono || '').replace(/\D/g, '');
          const waHref = waNum ? ('https://wa.me/' + (waNum.length === 8 ? ('569' + waNum) : (waNum.length === 9 ? ('56' + waNum) : waNum))) : '';
          return '<div class="dir-card">' +
            '<div class="row-actions" style="justify-content:space-between;align-items:flex-start;">' +
              '<strong>' + esc(e.titulo) + '</strong>' +
              '<span class="badge-pill ' + (e.cat === 'PROVEEDOR' ? 'badge-blue' : (e.cat === 'COMITE' ? '' : 'badge-muted')) + '">' + esc(e.cat) + '</span>' +
            '</div>' +
            '<div class="muted-text" style="font-size:0.78rem;">' + esc(e.rol) + '</div>' +
            (e.nota ? ('<div class="muted-text" style="font-size:0.77rem;">' + esc(e.nota) + '</div>') : '') +
            '<div class="row-actions" style="margin-top:auto;padding-top:4px;flex-wrap:wrap;gap:6px;">' +
              (waHref ? ('<a href="' + esc(waHref) + '" target="_blank" rel="noopener noreferrer" class="btn-ghost btn-sm">💬 WhatsApp</a>') : '') +
              (e.email ? ('<a href="mailto:' + esc(e.email) + '" class="btn-ghost btn-sm">✉️ Correo</a>') : '') +
              (e.unitCode ? ('<button type="button" class="btn-emerald btn-sm dir-u360-btn" data-u="' + esc(e.unitCode) + '">🔍 Ficha 360°</button>') : '') +
              (e.customId ? ('<button type="button" class="btn-ghost btn-sm dir-del-btn" data-did="' + esc(e.customId) + '">🗑️</button>') : '') +
            '</div>' +
          '</div>';
        }).join('') + '</div>';

    wrap.querySelectorAll('.dir-u360-btn').forEach((b) => {
      b.onclick = () => openUnit360Modal(g, b.getAttribute('data-u'));
    });
    wrap.querySelectorAll('.dir-del-btn').forEach((b) => {
      b.onclick = () => {
        const did = b.getAttribute('data-did');
        if (!g.fichaLegal || !Array.isArray(g.fichaLegal.directorioCustom)) return;
        g.fichaLegal.directorioCustom = g.fichaLegal.directorioCustom.filter((x) => x.id !== did);
        persistLocalGemelo(g);
        renderTabDirectorio();
      };
    });
  }

  bindEvents();
  initAuthScreen();
})();
