(function () {
  'use strict';

  var container = null;
  var tooltipEl = null;
  var hudEl = null;
  var callbacks = { onSelectLevel: null, onSelectUnit: null };

  var renderer = null;
  var scene = null;
  var camera = null;
  var rootGroup = null;
  var siteGroup = null;
  var mepGroup = null;
  var mepFloorGroups = [];
  var resizeObserver = null;
  var rafId = 0;
  var isActive = false;
  var initialized = false;
  var contextLost = false;

  // Camera spherical orbit state
  var camState = {
    azimuth: 0.64,
    polar: 1.02,
    radius: 38,
    targetY: 5,
    targetX: 0,
    autoRotate: false,
    showSite: true,
    showMep: true,
    dragging: false,
    panning: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    movedDist: 0,
  };

  // Interactive scene collections
  var interactiveMeshes = [];
  var floorRecords = [];
  var beaconRecords = [];
  var elevatorShafts = [];
  var elevatorCabins = [];
  var redSecaPipes = [];
  var trashChutes = [];
  var hydraulicPulses = [];
  var safetyRings = [];
  var pulsingLeds = [];
  var heatPulseMeshes = [];
  var hoveredHit = null;
  var explodeFactor = 0;
  var targetExplodeFactor = 0;
  var tourTimer = null;
  var tourStageIdx = 0;
  var tourOnStage = null;
  var lastPayload = null;
  var lastSceneSignature = '';
  var clockStart = Date.now();

  var BASE_GAP = 1.76;
  var EXPLODE_EXTRA_GAP = 1.98;

  function norm(v) {
    return String(v || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function extractUnitFinKey(codigo) {
    var m = String(codigo || '').trim().match(/^(?:Depto|Oficina|Local)\s+(.+)$/i);
    return m ? m[1].trim().toLowerCase() : String(codigo || '').trim().toLowerCase();
  }

  function hVal(entry, longKey, shortKey) {
    if (!entry) return 0;
    if (entry[longKey] !== undefined) return Number(entry[longKey]) || 0;
    if (entry[shortKey] !== undefined) return Number(entry[shortKey]) || 0;
    return 0;
  }

  function fmtClp(n) {
    return '$' + Math.round(Number(n) || 0).toLocaleString('es-CL');
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function normLevelToken(raw) {
    var s = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!s) return '';
    var mSub = s.match(/^(?:-|S[-_]?|SUB(?:TERRANEO)?[-_]?|ZOCALO[-_]?|SOTANO[-_]?)(\d+)$/);
    if (mSub) return '-' + Number(mSub[1]);
    var mPiso = s.match(/^(?:P[-_]?|PISO[-_]?|NIVEL[-_]?)?(\d+)$/);
    if (mPiso) return String(Number(mPiso[1]));
    return s;
  }

  function planMatchesNivel(planoNivel, targetNivel) {
    var pn = String(planoNivel || '').trim();
    var tn = normLevelToken(targetNivel);
    if (!pn || !tn) return false;
    if (normLevelToken(pn) === tn) return true;
    var parts = pn.indexOf(',') !== -1 ? pn.split(',') : [pn];
    for (var i = 0; i < parts.length; i++) {
      var part = String(parts[i] || '').trim();
      if (!part) continue;
      if (normLevelToken(part) === tn) return true;
      var range = part.match(/^([A-Za-z-]*\d+)\s*[-–]\s*([A-Za-z-]*\d+)$/);
      if (range && !/^S[-_]?\d+/i.test(part) && !/^P[-_]?\d+/i.test(part)) {
        var rStart = Number(normLevelToken(range[1]));
        var rEnd = Number(normLevelToken(range[2]));
        var tNum = Number(tn);
        if (isFinite(rStart) && isFinite(rEnd) && isFinite(tNum) && tNum >= Math.min(rStart, rEnd) && tNum <= Math.max(rStart, rEnd)) {
          return true;
        }
      }
    }
    return false;
  }

  function isExteriorLevel(nv) {
    var lvl = norm(nv && nv.nivel);
    var torre = norm(nv && nv.torre);
    var cod = norm(nv && nv.codigoCorto);
    return (
      lvl === 'ext' ||
      lvl === 'emplazamiento' ||
      torre.indexOf('areas comunes') !== -1 ||
      torre.indexOf('emplazamiento') !== -1 ||
      cod.indexOf('ext') !== -1
    );
  }

  function parseFloorRank(nv, fallbackIdx) {
    if (isExteriorLevel(nv)) return 0;
    var raw = String((nv && nv.nivel) || '').trim();
    var full = norm((nv && (nv.nivel + ' ' + (nv.codigoCorto || '') + ' ' + (nv.nombre || ''))) || '');

    var explicitSub = raw.match(/^\s*(?:-\s*|s[-_\s]*|sub[-_\s]*)(\d+)/i);
    if (explicitSub) return -Math.abs(Number(explicitSub[1]));

    var subKeyword = full.match(/(?:subterr[a-z]*|zocalo|sotano)[\s-]*(\d+)/);
    if (subKeyword) return -Math.abs(Number(subKeyword[1]));

    var explicitFloor = raw.match(/^(?:p[-_\s]*)?(\d+)$/i);
    if (explicitFloor) return Number(explicitFloor[1]);

    if (full.indexOf('cubierta') !== -1 || full.indexOf('azotea') !== -1 || full.indexOf('techo') !== -1) {
      return 90;
    }

    var trailingNum = raw.match(/(?:^[A-Za-z]+[-_\s]*)?(\d+)/);
    if (trailingNum) return Number(trailingNum[1]);

    var fallbackNum = full.match(/piso\s*(\d+)|nivel\s*(\d+)/);
    if (fallbackNum) return Number(fallbackNum[1] || fallbackNum[2]);

    return 1 + (fallbackIdx || 0);
  }

  function summarizeUnits(units) {
    var stats = { apt: 0, office: 0, bodega: 0, estac: 0, total: (units || []).length };
    (units || []).forEach(function (u) {
      var d = norm(u && u.destino);
      if (d.indexOf('bodega') !== -1) stats.bodega++;
      else if (d.indexOf('estac') !== -1) stats.estac++;
      else if (d.indexOf('oficina') !== -1 || d.indexOf('local') !== -1) stats.office++;
      else stats.apt++;
    });
    return stats;
  }

  function formatBreakdownText(stats) {
    var parts = [];
    if (stats.apt > 0) parts.push(stats.apt + ' deptos');
    if (stats.office > 0) parts.push(stats.office + ' of.');
    if (stats.bodega > 0) parts.push(stats.bodega + ' bod.');
    if (stats.estac > 0) parts.push(stats.estac + ' estac.');
    return parts.length > 0 ? parts.join(' · ') : '0 unid.';
  }

  function classifyUnitKind(u) {
    var d = norm(u && u.destino);
    if (d.indexOf('bodega') !== -1) return 'bodega';
    if (d.indexOf('estac') !== -1) return 'estac';
    if (d.indexOf('oficina') !== -1 || d.indexOf('local') !== -1) return 'office';
    return 'apt';
  }

  function getUnitColor(u, fu, h, activeLayer, maxGc, medEntry, medMaxM3, aguaAnomaliasOnly) {
    var kind = classifyUnitKind(u);
    if (activeLayer === 'agua') {
      if (kind === 'bodega' || kind === 'estac') return 0x1e293b;
      if (!medEntry) return aguaAnomaliasOnly ? 0x1e293b : 0x334155;
      if (aguaAnomaliasOnly) {
        if (medEntry.isTrabado) return 0xa855f7;
        if (medEntry.isSalto) return 0xec4899;
        return 0x1e293b;
      }
      var mVal = Number(medEntry.val || 0);
      if (medEntry.st === 'trabado' && mVal === 0) return 0x818cf8;
      if (mVal <= 0) return 0x1e3a5f;
      var mRatio = medMaxM3 > 0 ? (mVal / medMaxM3) : 0;
      if (mVal >= 6 || mRatio >= 0.68 || (medEntry.st === 'alto' && mVal >= 5)) return 0xff3b1f;
      if (mVal >= 3.5 || mRatio >= 0.38) return 0xf59e0b;
      return 0x06b6d4;
    }
    if (activeLayer === 'morosidad') {
      if (kind === 'bodega') return 0x64748b;
      if (kind === 'estac') return 0x334155;
      if (!fu || !h) return 0x526575;
      var mora = hVal(h, 'mesesMora', 'mm');
      if (mora <= 0) return 0x22c55e;
      if (mora === 1) return 0xf59e0b;
      if (mora === 2) return 0xf97316;
      return 0xef4444;
    }
    if (activeLayer === 'gc') {
      if (kind === 'bodega' || kind === 'estac') return 0x334155;
      if (!fu || !h) return 0x3b4d5e;
      var tm = hVal(h, 'totalMes', 'tm');
      var ratio = maxGc > 0 ? Math.min(1, tm / maxGc) : 0.4;
      if (ratio > 0.72) return 0x38bdf8;
      if (ratio > 0.42) return 0x10b981;
      return 0x059669;
    }
    if (activeLayer === 'planos') {
      if (kind === 'bodega') return 0x475569;
      if (kind === 'estac') return 0x1e293b;
      return 0x38bdf8;
    }
    if (activeLayer === 'equipos') {
      if (kind === 'estac') return 0x1e293b;
      return 0x34d399;
    }
    if (kind === 'office') return 0x38bdf8;
    if (kind === 'bodega') return 0xf59e0b;
    if (kind === 'estac') return 0x475569;
    return 0x6ee7b7;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function createBlueprintTexture(codeTxt, stats, hasPlanos, activeLayer, shaftCount, isSelected) {
    var canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = activeLayer === 'planos' && hasPlanos ? '#0c3034' : '#0f231b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = activeLayer === 'planos' && hasPlanos
      ? 'rgba(56, 189, 248, 0.24)'
      : 'rgba(124, 224, 137, 0.12)';
    ctx.lineWidth = 1;
    var step = 32;
    for (var gx = step; gx < canvas.width; gx += step) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, canvas.height);
      ctx.stroke();
    }
    for (var gy = step; gy < canvas.height; gy += step) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(canvas.width, gy);
      ctx.stroke();
    }

    ctx.strokeStyle = isSelected ? '#7ce089' : (hasPlanos && activeLayer === 'planos' ? '#38bdf8' : 'rgba(226, 232, 240, 0.36)');
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(36, canvas.height / 2 - 30, canvas.width - 72, 60);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.setLineDash([12, 8]);
    ctx.lineWidth = 2;
    ctx.strokeRect(36, canvas.height / 2 - 30, canvas.width - 72, 60);
    ctx.setLineDash([]);

    var sCount = Math.max(1, shaftCount || 1);
    if (sCount >= 2) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.fillRect(canvas.width / 2 - 90, 26, 180, canvas.height / 2 - 26);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.strokeRect(canvas.width / 2 - 90, 26, 180, canvas.height / 2 - 26);
    }

    var boxW = sCount >= 2 ? 42 : 56;
    var totalW = sCount * boxW + (sCount - 1) * 14;
    var startBx = canvas.width / 2 - totalW / 2;
    for (var s = 0; s < sCount; s++) {
      var bx = startBx + s * (boxW + 14);
      var by = canvas.height / 2 - 24;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.20)';
      ctx.fillRect(bx, by, boxW, 48);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, boxW, 48);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + boxW, by + 48);
      ctx.moveTo(bx + boxW, by);
      ctx.lineTo(bx, by + 48);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(7, 17, 13, 0.90)';
    ctx.fillRect(28, canvas.height - 76, 250, 46);
    ctx.strokeStyle = isSelected ? '#7ce089' : (hasPlanos ? '#38bdf8' : '#7ce089');
    ctx.lineWidth = 2.5;
    ctx.strokeRect(28, canvas.height - 76, 250, 46);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px Plus Jakarta Sans, Inter, sans-serif';
    ctx.fillText(String(codeTxt || '').slice(0, 16), 44, canvas.height - 45);

    ctx.fillStyle = 'rgba(7, 17, 13, 0.86)';
    ctx.fillRect(canvas.width - 300, canvas.height - 76, 272, 46);
    ctx.strokeStyle = hasPlanos ? 'rgba(56, 189, 248, 0.7)' : 'rgba(148, 163, 184, 0.4)';
    ctx.strokeRect(canvas.width - 300, canvas.height - 76, 272, 46);
    ctx.fillStyle = hasPlanos ? '#38bdf8' : '#cbd5e1';
    ctx.font = 'bold 19px Inter, sans-serif';
    ctx.fillText(formatBreakdownText(stats).slice(0, 24), canvas.width - 284, canvas.height - 46);

    var tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  function createParkingStallTexture(isHighlight) {
    var canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 192;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = isHighlight ? '#1e3a4c' : '#18242e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = isHighlight ? '#7ce089' : 'rgba(241, 245, 249, 0.85)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(10, canvas.height - 10);
    ctx.lineTo(10, 14);
    ctx.lineTo(canvas.width - 10, 14);
    ctx.lineTo(canvas.width - 10, canvas.height - 10);
    ctx.stroke();

    ctx.fillStyle = '#eab308';
    ctx.fillRect(26, 26, canvas.width - 52, 10);

    var tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 2;
    tex.needsUpdate = true;
    return tex;
  }

  function createCrosswalkTexture() {
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = 'rgba(248, 250, 252, 0.86)';
    for (var x = 16; x < 240; x += 42) {
      ctx.fillRect(x, 14, 22, 100);
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function createTextSprite(text, accentHex, small) {
    var canvas = document.createElement('canvas');
    canvas.width = small ? 360 : 400;
    canvas.height = small ? 64 : 84;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(8, 22, 16, 0.90)';
    roundRect(ctx, 6, 8, canvas.width - 12, canvas.height - 16, small ? 14 : 18);
    ctx.fill();

    ctx.strokeStyle = accentHex || '#7ce089';
    ctx.lineWidth = small ? 2.5 : 3.5;
    roundRect(ctx, 6, 8, canvas.width - 12, canvas.height - 16, small ? 14 : 18);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = (small ? 'bold 20px ' : 'bold 28px ') + 'Plus Jakarta Sans, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text || '').slice(0, 28), canvas.width / 2, canvas.height / 2);

    var tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    var sprite = new THREE.Sprite(mat);
    sprite.scale.set(small ? 4.3 : 6.2, small ? 0.78 : 1.38, 1);
    sprite.renderOrder = 25;
    return sprite;
  }

  function createMicroLabel(text, x, y, z, accentHex) {
    var sp = createTextSprite(text, accentHex || '#38bdf8', true);
    sp.position.set(x, y, z);
    return sp;
  }

  function createTreeMesh(x, y, z, scale) {
    var s = scale || 1;
    var g = new THREE.Group();
    g.position.set(x, y, z);

    var trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09 * s, 0.13 * s, 0.65 * s, 7),
      new THREE.MeshStandardMaterial({ color: 0x78553a, roughness: 0.9 })
    );
    trunk.position.y = 0.32 * s;
    trunk.castShadow = true;
    g.add(trunk);

    var crown1 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.55 * s, 0),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8, transparent: true, opacity: 0.92 })
    );
    crown1.position.y = 0.95 * s;
    crown1.castShadow = true;
    g.add(crown1);

    var crown2 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.42 * s, 0),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.75, transparent: true, opacity: 0.9 })
    );
    crown2.position.set(0.14 * s, 1.32 * s, -0.08 * s);
    g.add(crown2);

    return g;
  }

  function createLampPostMesh(x, y, z) {
    var g = new THREE.Group();
    g.position.set(x, y, z);
    var pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.06, 1.85, 6),
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.55, roughness: 0.4 })
    );
    pole.position.y = 0.92;
    g.add(pole);

    var bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    bulb.position.y = 1.9;
    g.add(bulb);
    return g;
  }

  function createSafetyRingMesh(x, y, z, radius, labelText, detailText) {
    var g = new THREE.Group();
    g.position.set(x, y, z);

    var ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.72, radius, 28),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);

    var disc = new THREE.Mesh(
      new THREE.CircleGeometry(radius * 0.65, 24),
      new THREE.MeshBasicMaterial({ color: 0x16a34a, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.userData = {
      type: 'mep',
      title: '🟢 ' + labelText,
      subtitle: 'Zona de Seguridad / Punto de Reunión',
      detail: detailText || 'Área libre para evacuación de residentes',
    };
    g.add(disc);
    interactiveMeshes.push(disc);

    safetyRings.push({ ring: ring });
    return g;
  }

  function createParkingBayMesh(w, d, accentColor, stallTex, rotY) {
    var bayGroup = new THREE.Group();
    if (rotY) bayGroup.rotation.y = rotY;

    var padGeo = new THREE.BoxGeometry(w, 0.05, d);
    var padMat = new THREE.MeshStandardMaterial({
      map: stallTex,
      roughness: 0.82,
      metalness: 0.08,
    });
    var padMesh = new THREE.Mesh(padGeo, padMat);
    padMesh.receiveShadow = true;
    bayGroup.add(padMesh);

    if (accentColor) {
      var accentEdge = new THREE.LineSegments(
        new THREE.EdgesGeometry(padGeo),
        new THREE.LineBasicMaterial({ color: accentColor, transparent: true, opacity: 0.75 })
      );
      bayGroup.add(accentEdge);
    }

    return { group: bayGroup, hitMesh: padMesh };
  }

  // Detailed 3D Pump Room + 2 Water Tanks + Pump Array (3 in MM, 4 in AP)
  function createPumpRoom3D(opts) {
    var g = new THREE.Group();
    g.position.set(opts.x, opts.y, opts.z);

    var pumpCount = opts.pumpCount || 3;
    var tankCount = opts.tankCount || 2;
    var roomW = opts.w || 4.8;
    var roomD = opts.d || 3.2;
    var roomH = opts.h || 1.32;

    // Room floor plinth
    var plinth = new THREE.Mesh(
      new THREE.BoxGeometry(roomW, 0.08, roomD),
      new THREE.MeshStandardMaterial({ color: 0x0f2933, roughness: 0.65 })
    );
    plinth.position.y = 0.04;
    g.add(plinth);

    // Translucent glass enclosure so pumps & tanks shine through
    var shellGeo = new THREE.BoxGeometry(roomW, roomH, roomD);
    var shell = new THREE.Mesh(
      shellGeo,
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.16, depthWrite: false, roughness: 0.15 })
    );
    shell.position.y = roomH / 2 + 0.04;
    shell.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(shellGeo),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 })
    ));
    shell.userData = {
      type: 'mep',
      title: '💧 Sala de Bombas (' + pumpCount + ' bombas) + ' + tankCount + ' Estanques',
      subtitle: opts.locationLabel || 'Central Hidráulica Agua Potable',
      detail: opts.detail || (pumpCount + ' electrobombas centrífugas en bancada + colector presurizado'),
    };
    g.add(shell);
    interactiveMeshes.push(shell);

    // 2 Potable Water Tanks (translucent outer + glowing cyan water volume inside)
    var tankSpacing = roomW * 0.24;
    for (var t = 0; t < tankCount; t++) {
      var tx = -roomW * 0.24 + t * tankSpacing;
      var tz = -roomD * 0.18;
      var waterMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.74, 1.15),
        new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.55, transparent: true, opacity: 0.75 })
      );
      waterMesh.position.set(tx, 0.45, tz);
      g.add(waterMesh);

      var tankShell = new THREE.Mesh(
        new THREE.BoxGeometry(1.06, 0.98, 1.26),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.22, depthWrite: false })
      );
      tankShell.position.set(tx, 0.56, tz);
      tankShell.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 0.98, 1.26)),
        new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.7 })
      ));
      g.add(tankShell);
    }

    // Pump Bench + Individual Pumps (3 in Montemare, 4 in Anibal Pinto)
    var benchX = roomW * 0.20;
    var benchLen = roomD * 0.76;
    var bench = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 0.12, benchLen),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.35 })
    );
    bench.position.set(benchX, 0.14, 0.1);
    g.add(bench);

    var pumpBodyMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.35, metalness: 0.45, roughness: 0.3 });
    var motorMat = new THREE.MeshStandardMaterial({ color: 0x10b981, metalness: 0.5, roughness: 0.35 });
    var stepZ = benchLen / Math.max(1, pumpCount);
    var startPz = 0.1 - benchLen / 2 + stepZ / 2;

    for (var p = 0; p < pumpCount; p++) {
      var pz = startPz + p * stepZ;
      var pBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.44, 10), pumpBodyMat);
      pBody.rotation.z = Math.PI / 2;
      pBody.position.set(benchX - 0.18, 0.36, pz);
      g.add(pBody);

      var pMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.24, 10), motorMat);
      pMotor.rotation.z = Math.PI / 2;
      pMotor.position.set(benchX + 0.18, 0.36, pz);
      g.add(pMotor);

      // Vertical riser pipe into manifold
      var riser = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.48, 8),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4 })
      );
      riser.position.set(benchX - 0.26, 0.62, pz);
      g.add(riser);
    }

    // Horizontal collector manifold across all pumps
    var manifold = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, benchLen + 0.25, 10),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55, metalness: 0.4 })
    );
    manifold.rotation.x = Math.PI / 2;
    manifold.position.set(benchX - 0.26, 0.86, 0.1);
    g.add(manifold);

    // Animated hydraulic flow pulse spheres inside manifold
    for (var hp = 0; hp < 2; hp++) {
      var pulse = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xa5f3fc })
      );
      pulse.position.set(benchX - 0.26, 0.86, 0);
      g.add(pulse);
      hydraulicPulses.push({
        mesh: pulse,
        axis: 'z',
        minPos: 0.1 - benchLen / 2,
        maxPos: 0.1 + benchLen / 2,
        phase: hp * Math.PI,
      });
    }

    // Control cabinet + green operational LED
    var panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.62, 0.52),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4 })
    );
    panel.position.set(roomW / 2 - 0.16, 0.65, 0);
    g.add(panel);

    var led = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    led.position.set(roomW / 2 - 0.05, 0.84, 0.12);
    g.add(led);
    pulsingLeds.push({ mesh: led, baseColor: 0x22c55e, phase: 0.4 });

    g.add(createMicroLabel('Bombas (' + pumpCount + ') + ' + tankCount + ' Est.', 0, opts.labelY || (roomH + 0.65), 0, '#38bdf8'));
    return g;
  }

  // Backup Diesel Generator (Aníbal Pinto)
  function createGenerator3D(x, y, z) {
    var g = new THREE.Group();
    g.position.set(x, y, z);

    var pad = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.08, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 })
    );
    pad.position.y = 0.04;
    g.add(pad);

    var bodyGeo = new THREE.BoxGeometry(2.1, 1.05, 1.15);
    var body = new THREE.Mesh(
      bodyGeo,
      new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.38, metalness: 0.28 })
    );
    body.position.y = 0.60;
    body.castShadow = true;
    body.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(bodyGeo),
      new THREE.LineBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.75 })
    ));
    body.userData = {
      type: 'mep',
      title: '⚡ Grupo Electrógeno + ATS',
      subtitle: 'Respaldo Torre A y Torre B (Sector Técnico)',
      detail: 'Alimenta ascensores de emergencia, bombas, portones, luces y cerco eléctrico',
    };
    g.add(body);
    interactiveMeshes.push(body);

    // Exhaust chimney pipe
    var pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.075, 0.9, 8),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.3 })
    );
    pipe.position.set(-0.75, 1.32, 0);
    g.add(pipe);

    // Dark radiator louvers + ATS control window
    var louver = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.56, 1.18),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    louver.position.set(0.45, 0.62, 0);
    g.add(louver);

    var led = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    led.position.set(0, 0.92, 0.61);
    g.add(led);
    pulsingLeds.push({ mesh: led, baseColor: 0x22c55e, phase: 1.7 });

    g.add(createMicroLabel('Generador + ATS', 0, 2.05, 0, '#eab308'));
    return g;
  }

  // Main Electrical Board (TGE)
  function createTgeCabinet3D(x, y, z, labelTxt, detailTxt) {
    var g = new THREE.Group();
    g.position.set(x, y, z);

    var cabGeo = new THREE.BoxGeometry(0.95, 1.02, 0.42);
    var cab = new THREE.Mesh(
      cabGeo,
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.35 })
    );
    cab.position.y = 0.52;
    cab.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(cabGeo),
      new THREE.LineBasicMaterial({ color: 0xf59e0b })
    ));
    cab.userData = {
      type: 'mep',
      title: '⚡ Tablero General Eléctrico (TGE)',
      subtitle: labelTxt || 'Corte Eléctrico General',
      detail: detailTxt || 'Requiere guantes/zapatos dieléctricos para maniobra',
    };
    g.add(cab);
    interactiveMeshes.push(cab);

    var bolt = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.04), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
    bolt.position.set(0, 0.62, 0.22);
    g.add(bolt);

    g.add(createMicroLabel('Tablero TGE', 0, 1.48, 0, '#f59e0b'));
    return g;
  }

  // Trash Room & Chute Landing (Piso 1 in Aníbal Pinto, Piso -3 in Montemare)
  function createTrashRoom3D(x, y, z, labelTxt, detailTxt) {
    var g = new THREE.Group();
    g.position.set(x, y, z);

    var roomW = 1.25;
    var roomH = 0.98;
    var roomD = 1.42;
    var boxGeo = new THREE.BoxGeometry(roomW, roomH, roomD);
    var box = new THREE.Mesh(
      boxGeo,
      new THREE.MeshStandardMaterial({ color: 0x64748b, transparent: true, opacity: 0.34, depthWrite: false, roughness: 0.35 })
    );
    box.position.y = roomH / 2 + 0.02;
    box.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(boxGeo),
      new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.8 })
    ));
    box.userData = {
      type: 'mep',
      title: '🗑️ Sala de Basura y Shaft',
      subtitle: labelTxt || 'Sala de Pre-carguío / Basura',
      detail: detailTxt || 'Descarga vertical de ducto de basura + llave paso ducha',
    };
    g.add(box);
    interactiveMeshes.push(box);

    // 2 Waste bins inside room
    [-0.26, 0.26].forEach(function (bx, idx) {
      var bin = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.48, 0.42),
        new THREE.MeshStandardMaterial({ color: idx === 0 ? 0x16a34a : 0x475569, roughness: 0.5 })
      );
      bin.position.set(bx, 0.26, 0.12);
      g.add(bin);
    });

    g.add(createMicroLabel('Sala Basura', 0, roomH + 0.45, 0, '#94a3b8'));
    return g;
  }

  // Electrical Meter Bank Room (Piso 1 of each tower in Aníbal Pinto, Piso -3 in Montemare)
  function createMeterBankRoom3D(x, y, z, labelTxt, detailTxt) {
    var g = new THREE.Group();
    g.position.set(x, y, z);

    var roomW = 1.25;
    var roomH = 1.02;
    var roomD = 1.42;
    var boxGeo = new THREE.BoxGeometry(roomW, roomH, roomD);
    var box = new THREE.Mesh(
      boxGeo,
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.22, depthWrite: false, roughness: 0.25 })
    );
    box.position.y = roomH / 2 + 0.02;
    box.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(boxGeo),
      new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.82 })
    ));
    box.userData = {
      type: 'mep',
      title: '⚡ Sala Medidores Eléctricos',
      subtitle: labelTxt || 'Tablero Concentrado de Medidores',
      detail: detailTxt || 'Lectura y protecciones individuales por departamento + interruptores',
    };
    g.add(box);
    interactiveMeshes.push(box);

    // Modular bank of illuminated electricity meters
    for (var m = 0; m < 4; m++) {
      var meter = new THREE.Mesh(
        new THREE.BoxGeometry(0.20, 0.28, 0.14),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xd97706, emissiveIntensity: 0.45 })
      );
      meter.position.set(-0.32 + (m % 2) * 0.34, m < 2 ? 0.68 : 0.34, -0.15);
      g.add(meter);
    }

    g.add(createMicroLabel('Medidores Elect.', 0, roomH + 0.45, 0, '#fbbf24'));
    return g;
  }

  // Red Húmeda Fire Hose Reel Cabinet (per floor)
  function createFireHoseCabinet3D(x, y, z, nivelLabel, sharedMats) {
    var g = new THREE.Group();
    g.position.set(x, y, z);

    var box = new THREE.Mesh(sharedMats.hoseBoxGeo, sharedMats.hoseBoxMat);
    box.userData = {
      type: 'mep',
      title: '🧯 Red Húmeda (Manguera 25m)',
      subtitle: 'Gabinete incendio · ' + nivelLabel,
      detail: 'Pitón + manguera 25mm conectada a matriz presurizada y Red Seca 100mm',
    };
    g.add(box);
    interactiveMeshes.push(box);

    var reel = new THREE.Mesh(sharedMats.hoseReelGeo, sharedMats.hoseReelMat);
    reel.position.set(0, 0, 0.09);
    g.add(reel);

    return g;
  }

  // Zigzag 3D Emergency Staircase Flight (per floor)
  function createStairFlight3D(x, y, z, stepHeight, sharedMats, floorLabel, numStairs) {
    var g = new THREE.Group();
    g.position.set(x, y, z);

    var hitBox = new THREE.Mesh(sharedMats.stairHitGeo, sharedMats.stairHitMat);
    hitBox.position.y = stepHeight / 2;
    hitBox.userData = {
      type: 'mep',
      title: '🪜 Escalera de Evacuación' + (numStairs >= 2 ? ' (x' + numStairs + ')' : ''),
      subtitle: 'Vía de escape · ' + floorLabel,
      detail: 'Escalera protegida / presurizada con luces de emergencia hasta Zona Seguridad',
    };
    g.add(hitBox);
    interactiveMeshes.push(hitBox);

    // Lower flight ascending +Z, landing, upper flight ascending -Z
    var f1 = new THREE.Mesh(sharedMats.stairRampGeo, sharedMats.stairRampMat);
    f1.position.set(-0.22, stepHeight * 0.26, 0);
    f1.rotation.x = -0.58;
    g.add(f1);

    var landing = new THREE.Mesh(sharedMats.stairLandGeo, sharedMats.stairRailMat);
    landing.position.set(0, stepHeight * 0.50, -0.46);
    g.add(landing);

    var f2 = new THREE.Mesh(sharedMats.stairRampGeo, sharedMats.stairRampMat);
    f2.position.set(0.22, stepHeight * 0.74, 0);
    f2.rotation.x = 0.58;
    g.add(f2);

    // Green illuminated safety spine handrail
    var rail = new THREE.Mesh(sharedMats.stairGuideGeo, sharedMats.stairRailMat);
    rail.position.set(0, stepHeight * 0.5, 0.42);
    g.add(rail);

    return g;
  }

  function addTranslucentUnitGroup(parentGroup, opts) {
    var w = opts.w;
    var d = opts.d;
    var h = opts.h;
    var x = opts.x;
    var yBase = opts.yBase;
    var z = opts.z;
    var col = opts.color;
    var isSub = opts.isSub;
    var isHab = opts.kind === 'apt' || opts.kind === 'office';
    var facing = opts.facing || 1;

    var padGeo = new THREE.BoxGeometry(w * 0.94, 0.06, d * 0.94);
    var padMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: opts.highlightEmissive ? 0.55 : 0.22,
      roughness: 0.55,
      transparent: true,
      opacity: isSub ? 0.65 : 0.78,
    });
    var padMesh = new THREE.Mesh(padGeo, padMat);
    padMesh.position.set(x, yBase + 0.04, z);
    parentGroup.add(padMesh);

    var shellGeo = new THREE.BoxGeometry(w, h, d);
    var shellMat = new THREE.MeshStandardMaterial({
      color: col,
      roughness: 0.16,
      metalness: 0.24,
      transparent: true,
      opacity: isHab ? (isSub ? 0.28 : 0.34) : 0.44,
      depthWrite: false,
      emissive: opts.highlightEmissive ? 0x7f1d1d : col,
      emissiveIntensity: opts.highlightEmissive ? 0.45 : 0.08,
    });
    var shellMesh = new THREE.Mesh(shellGeo, shellMat);
    shellMesh.position.set(x, yBase + h / 2 + 0.02, z);
    shellMesh.renderOrder = isHab ? 4 : 3;
    parentGroup.add(shellMesh);

    var edgeColor = isHab ? (opts.edgeColor || 0xd1fae5) : 0xfbbf24;
    var shellEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(shellGeo),
      new THREE.LineBasicMaterial({
        color: edgeColor,
        transparent: true,
        opacity: isHab ? 0.62 : 0.55,
      })
    );
    shellMesh.add(shellEdges);

    if (isHab) {
      var balcZ = z + facing * (d / 2 + 0.20);
      var balcGeo = new THREE.BoxGeometry(w * 0.74, 0.07, 0.36);
      var balcMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.5,
        transparent: true,
        opacity: 0.82,
      });
      var balcSlab = new THREE.Mesh(balcGeo, balcMat);
      balcSlab.position.set(x, yBase + 0.05, balcZ);
      parentGroup.add(balcSlab);

      var railGeo = new THREE.BoxGeometry(w * 0.74, 0.24, 0.04);
      var railMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.38,
        roughness: 0.12,
        metalness: 0.45,
        depthWrite: false,
      });
      var railMesh = new THREE.Mesh(railGeo, railMat);
      railMesh.position.set(x, yBase + 0.20, balcZ + facing * 0.16);
      parentGroup.add(railMesh);
    }

    return shellMesh;
  }

  function disposeGroup(group) {
    if (!group) return;
    while (group.children.length > 0) {
      var child = group.children[0];
      group.remove(child);
      disposeObject(child);
    }
  }

  function disposeObject(obj) {
    if (!obj) return;
    if (obj.children && obj.children.length > 0) {
      for (var i = obj.children.length - 1; i >= 0; i--) {
        disposeObject(obj.children[i]);
      }
    }
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    if (obj.material) {
      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(function (m) {
        if (!m) return;
        if (m.map && typeof m.map.dispose === 'function') m.map.dispose();
        if (typeof m.dispose === 'function') m.dispose();
      });
    }
  }

  function inferEquipmentRank(eq, minRank, maxRank) {
    var name = norm((eq && eq.nombre) + ' ' + (eq && eq.categoria));
    if (name.indexOf('bomba') !== -1 || name.indexOf('estanque') !== -1 || name.indexOf('grupo') !== -1 || name.indexOf('generador') !== -1 || name.indexOf('subterr') !== -1 || name.indexOf('porton') !== -1) {
      return minRank < 0 ? minRank : (minRank === 0 ? 0 : 1);
    }
    if (name.indexOf('cubierta') !== -1 || name.indexOf('techo') !== -1 || name.indexOf('azotea') !== -1 || name.indexOf('tpo') !== -1 || name.indexOf('antena') !== -1) {
      return maxRank;
    }
    if (name.indexOf('ascensor') !== -1) {
      return Math.max(1, Math.round(maxRank * 0.6));
    }
    return 1 <= maxRank ? 1 : maxRank;
  }

  function createVpFootprintShape(isSub) {
    var shape = new THREE.Shape();
    if (isSub) {
      // Subterráneos -1 y -2: planta trapezoidal completa (X: -12.5..+12.5, Z: -5.4..+5.8)
      // Nota: rotación x = -PI/2 mapea (sx, sy) -> (X=sx, Z=-sy)
      shape.moveTo(-12.5, -4.6);
      shape.lineTo(11.8, -5.8);
      shape.lineTo(12.5, -5.8);
      shape.lineTo(12.5, 5.4);
      shape.lineTo(-12.5, 5.4);
      shape.closePath();
      return shape;
    }
    // Pisos 1 al 8: huella real en "L" escalonada (Schiappacasse Arquitectos L1-L5 / A3-A5)
    // Este (+X) = Av. O'Higgins 1764 | Norte (-Z) = Pasaje Arauco | Oeste (-X) = Obispo San Miguel | Sur (+Z) = diagonal
    shape.moveTo(-11.8, -2.4);
    shape.lineTo(10.6, -4.2);
    shape.lineTo(11.4, -4.2);
    shape.lineTo(11.4, 4.6);
    shape.lineTo(0.6, 4.6);
    shape.lineTo(0.6, 2.2);
    shape.lineTo(-11.8, 2.2);
    shape.closePath();
    return shape;
  }

  function vpSouthZ(x) {
    return 2.4 + ((x + 11.8) * (4.2 - 2.4)) / (10.6 + 11.8);
  }

  function layoutUnitsArchitectural(units, slabW, slabD, isMontemare, isAnibal, rank, isDonFelipe, isVistaPlaza) {
    var placements = [];
    var habs = [];
    var bods = [];
    var estacs = [];

    (units || []).forEach(function (u) {
      var k = classifyUnitKind(u);
      if (k === 'bodega') bods.push(u);
      else if (k === 'estac') estacs.push(u);
      else habs.push(u);
    });

    if (isVistaPlaza && rank >= 1 && rank <= 7 && habs.length >= 1) {
      // Mapeo oficial Schiappacasse (L3/L4): 8 deptos por piso en "L" (x01..x04 norte E->O, x05..x08 sur O->E)
      var vpSlots = {
        1: { x:  8.6, z: -2.4, w: 4.4, d: 3.4, facing: -1 },
        2: { x:  3.3, z: -2.9, w: 5.2, d: 2.8, facing: -1 },
        3: { x: -2.6, z: -0.9, w: 4.2, d: 2.1, facing: -1 },
        4: { x: -8.2, z: -0.8, w: 5.4, d: 2.2, facing: -1 },
        5: { x: -8.6, z:  1.3, w: 5.0, d: 1.9, facing:  1 },
        6: { x: -3.4, z:  1.7, w: 4.4, d: 1.9, facing:  1 },
        7: { x:  2.0, z:  2.1, w: 4.6, d: 2.0, facing:  1 },
        8: { x:  7.8, z:  2.3, w: 5.2, d: 2.4, facing:  1 },
      };
      habs.forEach(function (u, idx) {
        var m = String(u.codigo || '').match(/(\d)$/);
        var num = m ? Number(m[1]) : ((idx % 8) + 1);
        var sl = vpSlots[num] || vpSlots[(idx % 8) + 1];
        placements.push({
          unit: u,
          kind: classifyUnitKind(u),
          x: sl.x,
          z: sl.z,
          w: sl.w,
          d: sl.d,
          facing: sl.facing,
        });
      });
      return placements;
    }

    if (isDonFelipe && rank >= 3 && habs.length === 10) {
      // Planta real en "H" perpendicular a Av. Bernardo O'Higgins 1142 (slab 9.8 x 14.8)
      // Cuerpo Norte (frente O'Higgins, z < 0): 2 esquina norte + 2 ala norte
      var dfHSlots = [
        { x: -2.55, z: -5.85, w: 3.55, d: 2.25, facing: -1 },
        { x:  2.55, z: -5.85, w: 3.55, d: 2.25, facing: -1 },
        { x: -3.00, z: -3.15, w: 2.65, d: 2.20, facing: -1 },
        { x:  3.00, z: -3.15, w: 2.65, d: 2.20, facing: -1 },
        // Cuerpo Sur (tras núcleo central 4 ascensores Roca en z ∈ [-1.3, 1.3]): 6 deptos
        { x: -3.00, z:  2.55, w: 2.65, d: 1.90, facing: 1 },
        { x:  3.00, z:  2.55, w: 2.65, d: 1.90, facing: 1 },
        { x: -3.00, z:  4.55, w: 2.65, d: 1.45, facing: 1 },
        { x:  3.00, z:  4.55, w: 2.65, d: 1.45, facing: 1 },
        { x: -2.55, z:  6.35, w: 3.55, d: 1.55, facing: 1 },
        { x:  2.55, z:  6.35, w: 3.55, d: 1.55, facing: 1 },
      ];
      for (var dhi = 0; dhi < 10; dhi++) {
        var sl = dfHSlots[dhi];
        placements.push({
          unit: habs[dhi],
          kind: classifyUnitKind(habs[dhi]),
          x: sl.x,
          z: sl.z,
          w: sl.w,
          d: sl.d,
          facing: sl.facing,
        });
      }
      return placements;
    }

    if (isDonFelipe && rank === 2 && habs.length === 6) {
      // Podio/terraza sobre Locales O'Higgins P1 + Hall ascensores norponiente exclusivo 210
      placements.push({
        isServiceBlock: true,
        x: 0,
        z: -5.85,
        w: 8.4,
        d: 2.15,
      });
      var df2Slots = [
        { x: -3.00, z: -3.15, w: 2.65, d: 2.10, facing: -1 },
        { x:  3.00, z: -3.15, w: 2.65, d: 2.10, facing: -1 },
        { x: -3.00, z:  2.85, w: 2.65, d: 2.15, facing: 1 },
        { x:  3.00, z:  2.85, w: 2.65, d: 2.15, facing: 1 },
        { x: -2.55, z:  5.75, w: 3.55, d: 2.15, facing: 1 },
        { x:  2.55, z:  5.75, w: 3.55, d: 2.15, facing: 1 },
      ];
      for (var d2i = 0; d2i < 6; d2i++) {
        var s2 = df2Slots[d2i];
        placements.push({
          unit: habs[d2i],
          kind: classifyUnitKind(habs[d2i]),
          x: s2.x,
          z: s2.z,
          w: s2.w,
          d: s2.d,
          facing: s2.facing,
        });
      }
      return placements;
    }

    if (isAnibal && habs.length >= 6 && habs.length <= 8) {
      var northCap = habs.length <= 7 ? 3 : 4;
      var southCnt = habs.length - northCap;
      var wingSlotsX = [-5.35, -2.75, 2.75, 5.35];
      var unitW = 2.25;
      var unitD = 1.92;

      for (var ni = 0; ni < northCap; ni++) {
        var slotIdx = (northCap === 3 && ni === 2) ? 3 : ni;
        placements.push({
          unit: habs[ni],
          kind: classifyUnitKind(habs[ni]),
          x: wingSlotsX[slotIdx],
          z: -(slabD * 0.25),
          w: unitW,
          d: unitD,
          facing: -1,
        });
      }

      var southX = [-5.1, -1.7, 1.7, 5.1];
      for (var si = 0; si < southCnt; si++) {
        placements.push({
          unit: habs[northCap + si],
          kind: classifyUnitKind(habs[northCap + si]),
          x: southX[si % 4],
          z: slabD * 0.25,
          w: 2.75,
          d: unitD,
          facing: 1,
        });
      }
      return placements;
    }

    if (isMontemare && (rank === -1 || rank === -2) && habs.length > 0 && bods.length > 0) {
      var nh = habs.length;
      var hw = Math.min(2.35, (slabW - 2.0) / nh - 0.28);
      for (var i = 0; i < nh; i++) {
        var xh = -((nh - 1) * (hw + 0.28)) / 2 + i * (hw + 0.28);
        placements.push({
          unit: habs[i],
          kind: classifyUnitKind(habs[i]),
          x: xh,
          z: -slabD * 0.24,
          w: hw,
          d: 2.1,
          facing: -1,
        });
      }
      var nb = bods.length;
      var bw = Math.min(0.82, (slabW - 1.6) / nb - 0.14);
      for (var j = 0; j < nb; j++) {
        var xb = -((nb - 1) * (bw + 0.14)) / 2 + j * (bw + 0.14);
        placements.push({
          unit: bods[j],
          kind: 'bodega',
          x: xb,
          z: slabD * 0.30,
          w: bw,
          d: 1.15,
          facing: 1,
        });
      }
      return placements;
    }

    if (isMontemare && rank === 1 && (estacs.length > 0 || bods.length > 0)) {
      var northCnt = Math.min(5, habs.length);
      var w1 = Math.min(2.3, (slabW - 2.2) / Math.max(1, northCnt) - 0.28);
      for (var k = 0; k < northCnt; k++) {
        placements.push({
          unit: habs[k],
          kind: classifyUnitKind(habs[k]),
          x: -((northCnt - 1) * (w1 + 0.28)) / 2 + k * (w1 + 0.28),
          z: -slabD * 0.26,
          w: w1,
          d: 1.9,
          facing: -1,
        });
      }
      for (var sIdx = northCnt; sIdx < habs.length; sIdx++) {
        var isLeft = (sIdx - northCnt) % 2 === 0;
        placements.push({
          unit: habs[sIdx],
          kind: classifyUnitKind(habs[sIdx]),
          x: isLeft ? (-slabW / 2 + 1.4) : (slabW / 2 - 1.4),
          z: slabD * 0.21,
          w: 2.05,
          d: 1.75,
          facing: 1,
        });
      }
      var eLen = estacs.length;
      for (var eIdx = 0; eIdx < eLen; eIdx++) {
        var eCol = eIdx % 4;
        var eRow = Math.floor(eIdx / 4);
        placements.push({
          unit: estacs[eIdx],
          kind: 'estac',
          x: -2.55 + eCol * 1.7,
          z: 0.72 + eRow * 1.38,
          w: 1.25,
          d: 1.05,
          facing: 1,
        });
      }
      bods.forEach(function (bd, bIdx) {
        placements.push({
          unit: bd,
          kind: 'bodega',
          x: bIdx === 0 ? -slabW / 2 + 3.15 : slabW / 2 - 3.15,
          z: slabD * 0.28,
          w: 0.9,
          d: 0.95,
          facing: 1,
        });
      });
      return placements;
    }

    if (habs.length > 0) {
      var topRowCount = Math.ceil(habs.length / 2);
      var botRowCount = habs.length - topRowCount;
      var maxRowLen = Math.max(topRowCount, botRowCount, 2);
      var unitW2 = Math.min(2.55, (slabW - 2.1) / maxRowLen - 0.26);
      var unitD2 = Math.min(1.9, slabD * 0.30);

      var computeRowX = function (idx, total) {
        if (total <= 1) return 0;
        var usable = slabW - 1.8;
        var step = usable / total;
        var rawX = -usable / 2 + step * (idx + 0.5);
        if (Math.abs(rawX) < 0.72) rawX += rawX >= 0 ? 0.48 : -0.48;
        return rawX;
      };

      for (var ti = 0; ti < topRowCount; ti++) {
        placements.push({
          unit: habs[ti],
          kind: classifyUnitKind(habs[ti]),
          x: computeRowX(ti, topRowCount),
          z: -(slabD * 0.24),
          w: unitW2,
          d: unitD2,
          facing: -1,
        });
      }
      for (var bi = 0; bi < botRowCount; bi++) {
        placements.push({
          unit: habs[topRowCount + bi],
          kind: classifyUnitKind(habs[topRowCount + bi]),
          x: computeRowX(bi, botRowCount),
          z: slabD * 0.24,
          w: unitW2,
          d: unitD2,
          facing: 1,
        });
      }
    }

    if (bods.length > 0) {
      var bCols = Math.min(12, bods.length);
      var bUnitW = Math.min(1.02, (slabW - 1.8) / bCols - 0.14);
      for (var bi2 = 0; bi2 < bods.length; bi2++) {
        var r2 = Math.floor(bi2 / bCols);
        var c2 = bi2 % bCols;
        placements.push({
          unit: bods[bi2],
          kind: 'bodega',
          x: -((bCols - 1) * (bUnitW + 0.14)) / 2 + c2 * (bUnitW + 0.14),
          z: habs.length > 0 ? (slabD * 0.41) : (-slabD * 0.26 + r2 * 1.35),
          w: bUnitW,
          d: 1.0,
          facing: -1,
        });
      }
    }
    if (estacs.length > 0) {
      var eCols = Math.min(6, estacs.length);
      var eUnitW = Math.min(1.65, (slabW - 2.2) / eCols - 0.24);
      for (var ei2 = 0; ei2 < estacs.length; ei2++) {
        var er2 = Math.floor(ei2 / eCols);
        var ec2 = ei2 % eCols;
        placements.push({
          unit: estacs[ei2],
          kind: 'estac',
          x: -((eCols - 1) * (eUnitW + 0.24)) / 2 + ec2 * (eUnitW + 0.24),
          z: habs.length > 0 ? (-slabD * 0.41) : (slabD * 0.08 + er2 * 1.48),
          w: eUnitW,
          d: 1.15,
          facing: 1,
        });
      }
    }

    return placements;
  }

  function buildExteriorSitePlan(targetGroup, targetMepGroup, opts) {
    var isAnibal = opts.isAnibal;
    var isMontemare = opts.isMontemare;
    var isVistaPlaza = opts.isVistaPlaza;
    var isDonFelipe = opts.isDonFelipe;
    var multiTower = opts.multiTower;
    var towerPositions = opts.towerPositions;
    var structuralTowers = opts.structuralTowers;
    var extItem = opts.extItem;
    var finMap = opts.finMap;
    var activePer = opts.activePer;
    var activeLayer = opts.activeLayer;
    var maxGc = opts.maxGc;
    var stallTexDefault = opts.stallTexDefault;
    var stallTexHi = opts.stallTexHi;
    var crosswalkTex = opts.crosswalkTex;

    var extUnits = (extItem && extItem.nv && extItem.nv.unidades) || [];
    var extBodegas = extUnits.filter(function (u) { return classifyUnitKind(u) === 'bodega'; });
    var extEstacs = extUnits.filter(function (u) { return classifyUnitKind(u) === 'estac'; });

    if (isAnibal) {
      var lotW = 46;
      var lotD = 24;

      var siteBase = new THREE.Mesh(
        new THREE.BoxGeometry(lotW, 0.10, lotD),
        new THREE.MeshStandardMaterial({ color: 0x0e241b, roughness: 0.9, transparent: true, opacity: 0.68, depthWrite: false })
      );
      siteBase.position.set(0, -0.04, 0);
      siteBase.receiveShadow = true;
      targetGroup.add(siteBase);

      targetGroup.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(lotW, 0.12, lotD)),
        new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.42 })
      ));

      var roadMat = new THREE.MeshStandardMaterial({ color: 0x1a222b, roughness: 0.85 });
      [
        [40.5, 3.1, 0.5, 5.2],
        [39.0, 2.7, 1.2, -5.0],
        [2.9, 13.0, 19.3, 0.1],
        [3.4, 11.2, -19.5, 0.2],
      ].forEach(function (r) {
        var m = new THREE.Mesh(new THREE.PlaneGeometry(r[0], r[1]), roadMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(r[2], 0.02, r[3]);
        targetGroup.add(m);
      });

      var calzada = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, lotD + 2),
        new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 })
      );
      calzada.rotation.x = -Math.PI / 2;
      calzada.position.set(-24.8, -0.02, 0);
      targetGroup.add(calzada);
      targetGroup.add(createMicroLabel('Calle Anibal Pinto', -24.8, 1.35, 0, '#94a3b8'));

      // Porteria / Garita + TGE right beside it (as specified in Aníbal Pinto puntosCriticos)
      var portGroup = new THREE.Group();
      portGroup.position.set(-19.8, 0.02, 4.6);
      var portShell = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 1.15, 1.8),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42, roughness: 0.2, depthWrite: false })
      );
      portShell.position.y = 0.58;
      portShell.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(2.3, 1.15, 1.8)),
        new THREE.LineBasicMaterial({ color: 0x7ce089 })
      ));
      portShell.userData = {
        type: 'mep',
        title: '🏢 Portería y Garita Control 24/7',
        subtitle: 'Acceso Aníbal Pinto 1827',
        detail: 'Control acceso vehicular/peatonal + Red Inerte Bomberos',
      };
      portGroup.add(portShell);
      interactiveMeshes.push(portShell);
      var portRoof = new THREE.Mesh(
        new THREE.BoxGeometry(2.7, 0.14, 2.2),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 })
      );
      portRoof.position.y = 1.22;
      portGroup.add(portRoof);
      targetGroup.add(portGroup);
      targetGroup.add(createMicroLabel('Porteria / Garita', -19.8, 2.25, 4.6, '#7ce089'));

      // TGE (Tablero General Eléctrico) beside Portería
      targetMepGroup.add(createTgeCabinet3D(-19.2, 0.02, 2.8, 'Piso 1 costado Garita (Aníbal Pinto)', 'Cuadro BT empotrado con fusibles y diferenciales'));

      // Siamese Fire Dept Connection (Boca Siamesa Red Seca) at street entrance
      var siam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.22, 0.65, 10),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.4 })
      );
      siam.position.set(-21.2, 0.35, 3.2);
      siam.userData = {
        type: 'mep',
        title: '🚒 Boca Siamesa Red Seca / Red Inerte',
        subtitle: 'Acceso Carros Bomba · Aníbal Pinto 1827',
        detail: 'Red Seca 100mm presurizable por Bomberos hacia Torre A y Torre B',
      };
      targetMepGroup.add(siam);
      interactiveMeshes.push(siam);

      var posA = multiTower ? (towerPositions[structuralTowers[0]] || -8.5) : -8.5;
      var posB = multiTower ? (towerPositions[structuralTowers[1]] || 8.5) : 8.5;
      [posA, posB].forEach(function (tx) {
        var cw = new THREE.Mesh(
          new THREE.PlaneGeometry(2.2, 1.2),
          new THREE.MeshBasicMaterial({ map: crosswalkTex, transparent: true })
        );
        cw.rotation.x = -Math.PI / 2;
        cw.position.set(tx, 0.035, 3.9);
        targetGroup.add(cw);
      });

      // Quincho / Terraza Panoramica behind Torre A
      var quinchoG = new THREE.Group();
      quinchoG.position.set(posA - 1.5, 0.02, -8.3);
      var deckMesh = new THREE.Mesh(
        new THREE.BoxGeometry(8.6, 0.16, 2.9),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78 })
      );
      deckMesh.position.y = 0.08;
      quinchoG.add(deckMesh);
      var qGlass = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 1.1, 2.1),
        new THREE.MeshStandardMaterial({ color: 0x34d399, transparent: true, opacity: 0.36, depthWrite: false })
      );
      qGlass.position.set(-1.6, 0.7, 0);
      qGlass.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(4.2, 1.1, 2.1)),
        new THREE.LineBasicMaterial({ color: 0x7ce089 })
      ));
      quinchoG.add(qGlass);
      var pergola = new THREE.Mesh(
        new THREE.BoxGeometry(8.8, 0.10, 2.7),
        new THREE.MeshStandardMaterial({ color: 0xd97706, transparent: true, opacity: 0.75 })
      );
      pergola.position.y = 1.32;
      quinchoG.add(pergola);
      targetGroup.add(quinchoG);
      targetGroup.add(createMicroLabel('Quincho y Terraza', posA - 1.5, 2.35, -8.3, '#f59e0b'));

      // Plaza & Juegos Infantiles (NE corner, translucent top above subterranean Pump Room!)
      var plazaG = new THREE.Group();
      plazaG.position.set(17.5, 0.02, -8.8);
      plazaG.add(new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 0.08, 4.2),
        new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85, transparent: true, opacity: 0.45, depthWrite: false })
      ));
      var playHouse = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 1.1, 1.4),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.88 })
      );
      playHouse.position.set(0.6, 0.58, 0.3);
      plazaG.add(playHouse);
      targetGroup.add(plazaG);
      targetGroup.add(createMicroLabel('Juegos Infantiles', 17.5, 2.75, -8.8, '#22c55e'));

      // Safety Meeting Zone rings in front of halls and plaza
      targetMepGroup.add(createSafetyRingMesh(posA, 0.05, 6.2, 1.35, 'Punto Encuentro Torre A', 'Hall acceso Torre A → Vereda / Área Verde'));
      targetMepGroup.add(createSafetyRingMesh(posB, 0.05, 6.2, 1.35, 'Punto Encuentro Torre B', 'Hall acceso Torre B → Vereda / Área Verde'));
      targetMepGroup.add(createSafetyRingMesh(15.2, 0.07, -8.6, 1.35, 'Zona Seguridad Juegos Infantiles', 'Área verde sobre subsuelo de estanques'));

      // Real Aníbal Pinto Pump Room (4 Pumps + 2 Water Tanks) located UNDERNEATH Juegos Infantiles!
      targetMepGroup.add(createPumpRoom3D({
        x: 17.5,
        y: -1.62,
        z: -8.8,
        w: 5.4,
        d: 3.4,
        h: 1.48,
        labelY: 3.15,
        pumpCount: 4,
        tankCount: 2,
        locationLabel: 'Subsuelo bajo Juegos Infantiles (Sector Nororiente)',
        detail: '4 bombas hidráulicas + 2 estanques subterráneos de Agua Potable',
      }));

      // Yellow Diesel Generator + ATS in Central Technical Sector between Torre A and Torre B
      var centerX = (posA + posB) / 2;
      targetMepGroup.add(createGenerator3D(centerX, 0.02, -0.4));

      // Perimeter parking ring matching Planta 1° nivel
      var stallSpots = [];
      for (var sx = -16.5; sx <= 16.5; sx += 1.65) {
        stallSpots.push({ x: sx, z: 7.9, w: 1.35, d: 2.05, rot: 0 });
      }
      for (var nx = -2.5; nx <= 13.0; nx += 1.65) {
        stallSpots.push({ x: nx, z: -7.5, w: 1.35, d: 2.05, rot: Math.PI });
      }
      for (var ez = -5.5; ez <= 6.0; ez += 1.65) {
        stallSpots.push({ x: 21.4, z: ez, w: 1.35, d: 2.05, rot: -Math.PI / 2 });
      }

      stallSpots.forEach(function (spot, idx) {
        var estUnit = idx < extEstacs.length ? extEstacs[idx] : null;
        var fu = estUnit ? finMap[extractUnitFinKey(estUnit.codigo)] : null;
        var h = (fu && fu.historial && activePer) ? fu.historial[activePer] : null;
        var bay = createParkingBayMesh(spot.w, spot.d, estUnit ? 0x38bdf8 : null, estUnit ? stallTexHi : stallTexDefault, spot.rot);
        bay.group.position.set(spot.x, 0.04, spot.z);
        if (estUnit) {
          bay.hitMesh.userData = {
            type: 'unit',
            nivel: String(extItem.nv.nivel),
            unitCode: String(estUnit.codigo || ''),
            destino: estUnit.destino || 'Estacionamiento',
            m2: estUnit.m2 || '',
            hasFin: !!fu,
            mora: h ? hVal(h, 'mesesMora', 'mm') : null,
            saldo: h ? hVal(h, 'saldoPendiente', 'sp') : null,
            totalMes: h ? hVal(h, 'totalMes', 'tm') : null,
          };
          interactiveMeshes.push(bay.hitMesh);
        }
        targetGroup.add(bay.group);
      });

      extBodegas.forEach(function (bd, bIdx) {
        var fuB = finMap[extractUnitFinKey(bd.codigo)];
        var hB = (fuB && fuB.historial && activePer) ? fuB.historial[activePer] : null;
        var col = getUnitColor(bd, fuB, hB, activeLayer, maxGc);
        var bx = bIdx < 6 ? (-16.2 + bIdx * 1.32) : (-1.1 + ((bIdx - 6) % 2) * 1.2);
        var bz = bIdx < 6 ? -8.5 : (-4.2 + Math.floor((bIdx - 6) / 2) * 1.15);
        var bMesh = addTranslucentUnitGroup(targetGroup, {
          w: 1.05,
          h: 0.56,
          d: 1.05,
          x: bx,
          yBase: 0.02,
          z: bz,
          color: col,
          kind: 'bodega',
          isSub: false,
        });
        bMesh.userData = {
          type: 'unit',
          nivel: String(extItem.nv.nivel),
          unitCode: String(bd.codigo || ''),
          destino: bd.destino || 'Bodega',
          m2: bd.m2 || '',
          hasFin: !!fuB,
          mora: hB ? hVal(hB, 'mesesMora', 'mm') : null,
          saldo: hB ? hVal(hB, 'saldoPendiente', 'sp') : null,
          totalMes: hB ? hVal(hB, 'totalMes', 'tm') : null,
        };
        interactiveMeshes.push(bMesh);
      });

      // Architectural trees + perimeter lampposts
      [
        [-21.8, -9.2], [-21.8, -4.5], [-21.8, 0.2], [-21.8, 8.8],
        [-15.5, 10.2], [-7.5, 10.2], [1.5, 10.2], [10.5, 10.2], [18.5, 10.2],
        [14.2, -9.8], [20.4, -6.2],
      ].forEach(function (pt) {
        targetGroup.add(createTreeMesh(pt[0], 0.02, pt[1], 1.0));
      });
      [[-18.0, 6.2], [-8.5, 6.4], [0.0, 6.4], [8.5, 6.4], [18.0, 6.4], [-10.0, -6.4], [10.0, -6.4]].forEach(function (pt) {
        targetGroup.add(createLampPostMesh(pt[0], 0.02, pt[1]));
      });
    } else if (isMontemare) {
      var mmLot = new THREE.Mesh(
        new THREE.BoxGeometry(24, 0.08, 17),
        new THREE.MeshStandardMaterial({ color: 0x0d231a, roughness: 0.9, transparent: true, opacity: 0.72 })
      );
      mmLot.position.set(0, -0.05, 0.5);
      mmLot.receiveShadow = true;
      targetGroup.add(mmLot);

      var street = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 2.8),
        new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 })
      );
      street.rotation.x = -Math.PI / 2;
      street.position.set(0, -0.01, -6.6);
      targetGroup.add(street);
      targetGroup.add(createMicroLabel('Calle Castellon', 0, 1.35, -6.6, '#94a3b8'));

      var greenZone = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 0.08, 3.6),
        new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.88 })
      );
      greenZone.position.set(-7.6, 0.01, 6.2);
      targetGroup.add(greenZone);
      targetGroup.add(createMicroLabel('Area Verde', -7.6, 1.9, 6.2, '#22c55e'));

      // Zone de Seguridad ring in Piso 1 courtyard/exterior as specified by PEMER-03
      targetMepGroup.add(createSafetyRingMesh(0, 0.42, 1.65, 1.25, 'Zona Seguridad Piso 1', 'Punto de evacuación desde Piso -3 y pisos superiores'));

      for (var mx = 0.5; mx <= 7.5; mx += 1.65) {
        var mb = createParkingBayMesh(1.32, 1.95, null, stallTexDefault, 0);
        mb.group.position.set(mx, 0.03, 6.2);
        targetGroup.add(mb.group);
      }

      [[-10.2, 5.2], [-9.2, 7.2], [-5.2, 7.0], [9.8, 5.8], [9.8, -4.4], [-10.2, -4.4]].forEach(function (pt) {
        targetGroup.add(createTreeMesh(pt[0], 0.01, pt[1], 0.95));
      });
      [[-8.5, -5.2], [0, -5.2], [8.5, -5.2], [-4.5, 5.4], [4.5, 5.4]].forEach(function (pt) {
        targetGroup.add(createLampPostMesh(pt[0], 0.02, pt[1]));
      });
    } else if (isVistaPlaza) {
      // Edificio Vista Plaza — Planos oficiales Schiappacasse (L1-L5 / A2-A5)
      // Este (+X) = Av. O'Higgins 1764 | Norte (-Z) = Pasaje Arauco | Oeste (-X) = Calle Obispo San Miguel | Sur (+Z) = diagonal
      var vpLot = new THREE.Mesh(
        new THREE.BoxGeometry(38, 0.08, 19),
        new THREE.MeshStandardMaterial({ color: 0x0d231a, roughness: 0.9, transparent: true, opacity: 0.72 })
      );
      vpLot.position.set(2.0, -0.05, 0.2);
      vpLot.receiveShadow = true;
      targetGroup.add(vpLot);

      var vpExtWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 });
      var vpExtStone = new THREE.MeshStandardMaterial({ color: 0xc8b79f, roughness: 0.85 });
      var vpExtGlass = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, transparent: true, opacity: 0.48, depthWrite: false });

      // Av. Bernardo O'Higgins 1764 (EAST / +X)
      var vpEastRoad = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 20),
        new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 })
      );
      vpEastRoad.rotation.x = -Math.PI / 2;
      vpEastRoad.position.set(19.4, 0.01, 0.2);
      targetGroup.add(vpEastRoad);
      targetGroup.add(createMicroLabel("Av. O'Higgins 1764", 19.4, 1.45, 0.2, '#94a3b8'));

      // Pórtico Blanco 1764 en línea de calle oriente (+X = 17.6)
      var vpPortBeam = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.36, 7.2), vpExtWhite);
      vpPortBeam.position.set(17.6, 2.05, -0.8);
      vpPortBeam.userData = {
        type: 'mep',
        title: '🚪 Pórtico Blanco 1764 (Av. O\'Higgins)',
        subtitle: 'Edificio Vista Plaza · Chiguayante',
        detail: 'Acceso principal oriente con paseo peatonal largo hacia hall',
      };
      targetGroup.add(vpPortBeam);
      interactiveMeshes.push(vpPortBeam);
      [-3.9, 0.2, 2.4].forEach(function (pz) {
        var col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.05, 0.42), pz === -3.9 ? vpExtStone : vpExtWhite);
        col.position.set(17.6, 1.02, pz);
        targetGroup.add(col);
      });
      var vpGateBox = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.8, 2.4), vpExtGlass);
      vpGateBox.position.set(17.6, 0.92, -1.85);
      targetGroup.add(vpGateBox);
      targetGroup.add(createMicroLabel('Pórtico Blanco 1764', 17.6, 2.8, -0.8, '#f8fafc'));

      // Paseo peatonal largo adoquinado (X: +11.4 .. +17.6)
      var vpWalk = new THREE.Mesh(
        new THREE.BoxGeometry(6.2, 0.09, 2.4),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88 })
      );
      vpWalk.position.set(14.5, 0.02, -0.8);
      targetGroup.add(vpWalk);
      [-2.9, 1.3].forEach(function (wz) {
        var lowWall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.95, 0.26), vpExtWhite);
        lowWall.position.set(14.4, 0.48, wz);
        targetGroup.add(lowWall);
      });
      var lawnFront = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 5.4),
        new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.92 })
      );
      lawnFront.rotation.x = -Math.PI / 2;
      lawnFront.position.set(14.4, 0.015, -0.8);
      targetGroup.add(lawnFront);

      // Gran Araucaria monumental junto al acceso oriente
      var araucaria = createTreeMesh(15.2, 0.02, -4.6, 2.0);
      araucaria.userData = {
        type: 'mep',
        title: '🌲 Araucaria 1764',
        subtitle: 'Antejardín acceso Av. O\'Higgins',
        detail: 'Árbol emblemático del paseo oriente',
      };
      targetGroup.add(araucaria);
      interactiveMeshes.push(araucaria);
      targetGroup.add(createMicroLabel('Araucaria 1764', 15.2, 4.4, -4.6, '#86efac'));

      // Escultura clásica sobre pedestal cuadrado blanco en el paseo de acceso
      var ped = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.78, 0.95), vpExtWhite);
      ped.position.set(14.6, 0.4, 1.9);
      targetGroup.add(ped);
      var statue = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.34, 0.88, 10),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.55, roughness: 0.4 })
      );
      statue.position.set(14.6, 1.2, 1.9);
      statue.userData = {
        type: 'mep',
        title: '🗿 Escultura Acceso Vista Plaza',
        subtitle: 'Paseo peatonal oriente (Av. O\'Higgins)',
        detail: 'Pedestal blanco cuadrado antes del hall de entrada',
      };
      targetGroup.add(statue);
      interactiveMeshes.push(statue);

      // Pasaje Arauco (NORTH / -Z) + Conífero alerta municipal 22/10/2026
      var vpNorthRoad = new THREE.Mesh(
        new THREE.PlaneGeometry(34, 2.4),
        new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9 })
      );
      vpNorthRoad.rotation.x = -Math.PI / 2;
      vpNorthRoad.position.set(1.5, -0.01, -7.6);
      targetGroup.add(vpNorthRoad);
      targetGroup.add(createMicroLabel('Pasaje Arauco (Norte)', 1.5, 1.35, -7.6, '#cbd5e1'));

      var araucoTree = createTreeMesh(-1.8, 0.02, -5.8, 1.55);
      araucoTree.userData = {
        type: 'mep',
        title: '🌲 Árbol Conífero Pasaje Arauco (Alerta)',
        subtitle: 'Solicitud poda/corte municipal 22/10/2026',
        detail: 'Inclinado hacia acceso y próximo a tendido eléctrico',
      };
      targetGroup.add(araucoTree);
      interactiveMeshes.push(araucoTree);
      targetGroup.add(createMicroLabel('Arbol Poda Mun.', -1.8, 3.6, -5.8, '#f59e0b'));

      // Calle Obispo San Miguel (WEST / -X) + rampa vehicular SW hacia Subterráneo -1
      var vpWestRoad = new THREE.Mesh(
        new THREE.PlaneGeometry(2.8, 20),
        new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 })
      );
      vpWestRoad.rotation.x = -Math.PI / 2;
      vpWestRoad.position.set(-14.8, -0.01, 0.2);
      targetGroup.add(vpWestRoad);
      targetGroup.add(createMicroLabel('Obispo San Miguel (Oeste)', -14.8, 1.35, -1.6, '#94a3b8'));

      var vpRamp = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.14, 4.2),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
      );
      vpRamp.position.set(-13.2, -0.35, 2.6);
      vpRamp.rotation.z = 0.24;
      vpRamp.userData = {
        type: 'mep',
        title: '🚗 Rampa Vehicular Subterráneo -1',
        subtitle: 'Acceso Calle Obispo San Miguel (SO)',
        detail: 'Portón Bft (pendiente cambio de ruedas compradas)',
      };
      targetGroup.add(vpRamp);
      interactiveMeshes.push(vpRamp);

      // Jardines de uso exclusivo Piso 1 (103-104 norte / 105-108 sur) + Patio Mascotas
      var gNorth1 = new THREE.Mesh(
        new THREE.BoxGeometry(11.8, 0.08, 2.6),
        new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.9, transparent: true, opacity: 0.78 })
      );
      gNorth1.position.set(-5.8, 0.02, -3.8);
      targetGroup.add(gNorth1);

      var gSouth1 = new THREE.Mesh(
        new THREE.BoxGeometry(19.5, 0.08, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.9, transparent: true, opacity: 0.78 })
      );
      gSouth1.position.set(-0.6, 0.02, 5.2);
      targetGroup.add(gSouth1);

      var petYard = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 0.08, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 })
      );
      petYard.position.set(14.0, 0.02, 5.2);
      petYard.userData = {
        type: 'mep',
        title: '🐾 Patio de Mascotas',
        subtitle: 'Vista Plaza · Sector Sur-Oriente P1',
        detail: 'Uso libre limpiando deposiciones · Prohibido mascotas en Piso 8 (Piscina/Quinchos) y Gimnasio',
      };
      targetGroup.add(petYard);
      interactiveMeshes.push(petYard);
      targetGroup.add(createMicroLabel('Patio Mascotas', 14.0, 1.45, 5.2, '#86efac'));

      targetMepGroup.add(createSafetyRingMesh(16.0, 0.42, -0.8, 1.25, 'Zona Seguridad VP', 'Punto reunión acceso Av. O\'Higgins 1764'));
      [[17.2, -5.2], [17.2, 4.2], [-13.2, -4.6], [4.0, 6.2]].forEach(function (pt) {
        targetGroup.add(createLampPostMesh(pt[0], 0.02, pt[1]));
      });
    } else if (isDonFelipe) {
      // Edificio Don Felipe — Av. Bernardo O'Higgins 1142, Concepción (huella profunda en "H" 9.8 x 14.8 + Placa Comercial)
      var dfLot = new THREE.Mesh(
        new THREE.BoxGeometry(24, 0.08, 28),
        new THREE.MeshStandardMaterial({ color: 0x0d231a, roughness: 0.9, transparent: true, opacity: 0.72 })
      );
      dfLot.position.set(0, -0.05, 0.2);
      dfLot.receiveShadow = true;
      targetGroup.add(dfLot);

      // Vereda y Av. Bernardo O'Higgins 1142 (frente norte)
      var dfSidewalk = new THREE.Mesh(
        new THREE.BoxGeometry(24, 0.12, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 })
      );
      dfSidewalk.position.set(0, 0.02, -9.2);
      targetGroup.add(dfSidewalk);

      var dfStreet = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 3.6),
        new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 })
      );
      dfStreet.rotation.x = -Math.PI / 2;
      dfStreet.position.set(0, 0.01, -11.4);
      targetGroup.add(dfStreet);
      targetGroup.add(createMicroLabel("Av. Bernardo O'Higgins 1142", 0, 1.45, -11.4, '#94a3b8'));

      // Pórtico / Marquesina Blanca en voladizo 1142 (acceso vidriado doble altura)
      var dfPodiumWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 });
      var dfPodiumGlass = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, transparent: true, opacity: 0.56, roughness: 0.15, depthWrite: false });
      var dfPodiumBrick = new THREE.MeshStandardMaterial({ color: 0xb85237, roughness: 0.82 });

      var porticoCanopy = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.28, 2.1), dfPodiumWhite);
      porticoCanopy.position.set(0, 1.85, -8.25);
      porticoCanopy.userData = {
        type: 'mep',
        title: '🏢 Pórtico Acceso Principal 1142',
        subtitle: 'Edificio Don Felipe · Hall doble altura',
        detail: 'Acceso peatonal vidriado bajo marquesina blanca · Conserjería 24/7',
      };
      targetGroup.add(porticoCanopy);
      interactiveMeshes.push(porticoCanopy);

      var porticoGlass = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.72, 0.18), dfPodiumGlass);
      porticoGlass.position.set(0, 0.9, -7.6);
      targetGroup.add(porticoGlass);
      [-1.55, 1.55].forEach(function (px) {
        var pCol = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.88, 0.42), dfPodiumBrick);
        pCol.position.set(px, 0.94, -8.25);
        targetGroup.add(pCol);
      });
      targetGroup.add(createMicroLabel('Acceso 1142', 0, 2.6, -8.3, '#f1f5f9'));

      // Jardineras laterales del pórtico
      [-2.1, 2.1].forEach(function (jx) {
        var planter = new THREE.Mesh(
          new THREE.BoxGeometry(0.85, 0.34, 0.85),
          new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.9 })
        );
        planter.position.set(jx, 0.18, -8.4);
        targetGroup.add(planter);
      });

      // Locales Comerciales placa P1 (Local 2 poniente 1140 + Local 1 oriente 1144)
      [
        { x: -3.8, lbl: 'Local 2 (1140)', detail: 'Local comercial piso 1 poniente · uso exclusivo clima AUG-L' },
        { x: 3.8, lbl: 'Local 1 (1144)', detail: 'Local comercial piso 1 oriente doble altura · uso exclusivo clima AUG-M' },
      ].forEach(function (loc) {
        var lm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.65, 1.55), dfPodiumGlass);
        lm.position.set(loc.x, 0.85, -7.8);
        lm.add(new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(3.2, 1.65, 1.55)),
          new THREE.LineBasicMaterial({ color: 0x7dd3fc })
        ));
        lm.userData = {
          type: 'mep',
          title: '🏪 ' + loc.lbl,
          subtitle: 'Placa Comercial Av. O\'Higgins',
          detail: loc.detail,
        };
        targetGroup.add(lm);
        interactiveMeshes.push(lm);

        // Faja blanca continua sobre local
        var fascia = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.24, 1.75), dfPodiumWhite);
        fascia.position.set(loc.x, 1.78, -7.82);
        targetGroup.add(fascia);
        targetGroup.add(createMicroLabel(loc.lbl, loc.x, 2.55, -7.8, '#7dd3fc'));
      });

      // Acceso vehicular poniente (costado izquierdo 1140)
      var vehAccess = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 16.5),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 })
      );
      vehAccess.rotation.x = -Math.PI / 2;
      vehAccess.position.set(-6.4, 0.02, -0.4);
      targetGroup.add(vehAccess);
      targetGroup.add(createMicroLabel('Acceso Vehicular', -6.4, 1.35, -7.8, '#f87171'));

      // 11 Surface parking bays (AUG-A..K) en patio sur posterior (z = 10.2)
      for (var dpx = -8.25; dpx <= 8.25; dpx += 1.65) {
        var dpb = createParkingBayMesh(1.3, 1.95, null, stallTexDefault, 0);
        dpb.group.position.set(dpx, 0.03, 10.2);
        targetGroup.add(dpb.group);
      }
      targetGroup.add(createMicroLabel('Estacionamientos AUG-A a AUG-K (P1 Sur)', 0, 1.35, 11.7, '#cbd5e1'));

      targetMepGroup.add(createSafetyRingMesh(0, 0.42, -9.2, 1.15, 'Zona Seguridad 1142', 'Punto reunión vereda Av. O\'Higgins'));
      [[-9.5, -9.0], [9.5, -9.0], [9.8, 8.8], [-9.8, 8.8]].forEach(function (pt) {
        targetGroup.add(createTreeMesh(pt[0], 0.01, pt[1], 1.05));
      });
      [[-8.5, -9.6], [0, -9.6], [8.5, -9.6], [-6.5, 8.5], [6.5, 8.5]].forEach(function (pt) {
        targetGroup.add(createLampPostMesh(pt[0], 0.02, pt[1]));
      });
    } else {
      var genLot = new THREE.Mesh(
        new THREE.BoxGeometry(22, 0.08, 16),
        new THREE.MeshStandardMaterial({ color: 0x0e241b, roughness: 0.9, transparent: true, opacity: 0.65 })
      );
      genLot.position.set(0, -0.04, 0);
      targetGroup.add(genLot);
      [[-9.5, 6.4], [-9.5, -6.4], [9.5, 6.4], [9.5, -6.4]].forEach(function (pt) {
        targetGroup.add(createTreeMesh(pt[0], 0.01, pt[1], 0.9));
      });
    }
  }

  function updateCameraTransform() {
    if (!camera) return;
    var sinP = Math.sin(camState.polar);
    var cosP = Math.cos(camState.polar);
    var sinA = Math.sin(camState.azimuth);
    var cosA = Math.cos(camState.azimuth);

    camera.position.set(
      camState.targetX + camState.radius * sinP * sinA,
      camState.targetY + camState.radius * cosP,
      camState.radius * sinP * cosA
    );
    camera.lookAt(camState.targetX, camState.targetY, 0);
  }

  function rankToY(rank, factor) {
    var gap = BASE_GAP + factor * EXPLODE_EXTRA_GAP;
    if (rank < 0) return rank * gap - 0.45;
    if (rank === 0) return 0.08;
    return (rank - 1) * gap + 0.35;
  }

  function updateHud(text) {
    if (!hudEl) return;
    if (!text) {
      hudEl.classList.add('hidden');
      return;
    }
    hudEl.innerHTML = '<span class="hud-pulse"></span><span>' + escapeHtml(text) + '</span>';
    hudEl.classList.remove('hidden');
  }

  function rebuildScene(payload) {
    if (!scene || !rootGroup || !window.THREE) return;
    lastPayload = payload;
    disposeGroup(rootGroup);
    interactiveMeshes = [];
    floorRecords = [];
    beaconRecords = [];
    elevatorShafts = [];
    elevatorCabins = [];
    redSecaPipes = [];
    trashChutes = [];
    hydraulicPulses = [];
    safetyRings = [];
    pulsingLeds = [];
    heatPulseMeshes = [];
    mepFloorGroups = [];

    var niveles = (payload && payload.nivelesVisibles) || [];
    if (niveles.length === 0) {
      updateHud('');
      return;
    }

    var buildingId = norm(payload.edificioId);
    var buildingName = norm(payload.nombre);
    var isAnibal = buildingId.indexOf('ap-') !== -1 || buildingName.indexOf('anibal') !== -1;
    var isMontemare = buildingId.indexOf('sc-') !== -1 || buildingName.indexOf('montemare') !== -1;
    var isVistaPlaza = buildingId.indexOf('vp-') !== -1 || buildingName.indexOf('vista plaza') !== -1;
    var isDonFelipe = buildingId.indexOf('df-') !== -1 || buildingName.indexOf('don felipe') !== -1;

    var selectedLevel = payload.selectedLevel || '';
    var activeLayer = payload.activeLayer || 'unidades';
    var finMap = payload.finMap || {};
    var activePer = payload.activePer || '';
    var medMap = payload.medMap || {};
    var medMaxM3 = Number(payload.medMaxM3 || 8);
    var medPeriodLabel = payload.medPeriodLabel || '';
    var aguaAnomaliasOnly = !!payload.aguaAnomaliasOnly;
    var planosAll = payload.planosAll || [];
    var equiposAll = payload.equiposAll || [];

    var stallTexDefault = createParkingStallTexture(false);
    var stallTexHi = createParkingStallTexture(true);
    var crosswalkTex = createCrosswalkTexture();

    // Shared geometries/materials for repeating per-floor fire hoses & stairs (keeps 60 FPS)
    var sharedMats = {
      hoseBoxGeo: new THREE.BoxGeometry(0.36, 0.44, 0.16),
      hoseBoxMat: new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.35, roughness: 0.35 }),
      hoseReelGeo: new THREE.TorusGeometry(0.11, 0.035, 8, 16),
      hoseReelMat: new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 }),
      stairHitGeo: new THREE.BoxGeometry(1.15, BASE_GAP * 0.9, 1.25),
      stairHitMat: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false }),
      stairRampGeo: new THREE.BoxGeometry(0.38, 0.08, 1.15),
      stairRampMat: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }),
      stairLandGeo: new THREE.BoxGeometry(0.95, 0.08, 0.42),
      stairGuideGeo: new THREE.BoxGeometry(0.05, BASE_GAP * 0.85, 0.05),
      stairRailMat: new THREE.MeshBasicMaterial({ color: 0x22c55e }),
    };

    var maxGc = 0;
    if (activeLayer === 'gc') {
      niveles.forEach(function (nv) {
        (nv.unidades || []).forEach(function (u) {
          var fu = finMap[extractUnitFinKey(u.codigo)];
          var h = (fu && fu.historial && activePer) ? fu.historial[activePer] : null;
          if (h) maxGc = Math.max(maxGc, hVal(h, 'totalMes', 'tm'));
        });
      });
    }

    var structuralTowers = [];
    niveles.forEach(function (nv) {
      if (!isExteriorLevel(nv) && nv.torre && structuralTowers.indexOf(nv.torre) === -1) {
        structuralTowers.push(nv.torre);
      }
    });
    var multiTower = structuralTowers.length >= 2 && (!payload.selectedTower || payload.selectedTower === 'ALL');

    var rankedItems = niveles.map(function (nv, idx) {
      return {
        nv: nv,
        ext: isExteriorLevel(nv),
        rank: parseFloorRank(nv, idx),
        torre: nv.torre || '',
      };
    });

    var minRank = Infinity;
    var maxRank = -Infinity;
    var totalHabs = 0;
    var extItem = null;
    rankedItems.forEach(function (it) {
      if (it.ext) {
        extItem = it;
      } else {
        if (it.rank < minRank) minRank = it.rank;
        if (it.rank > maxRank) maxRank = it.rank;
      }
      var st = summarizeUnits(it.nv.unidades || []);
      totalHabs += st.apt + st.office;
    });
    if (!isFinite(minRank)) minRank = 1;
    if (!isFinite(maxRank)) maxRank = 1;

    var gridSize = isAnibal || multiTower || isVistaPlaza ? 50 : 28;
    var gridHelper = new THREE.GridHelper(gridSize, 28, 0x3b8a64, 0x163829);
    gridHelper.position.y = -0.06;
    rootGroup.add(gridHelper);

    var towerPositions = {};
    if (multiTower) {
      var spacing = 17.6;
      var startX = -((structuralTowers.length - 1) * spacing) / 2;
      structuralTowers.forEach(function (t, i) {
        towerPositions[t] = startX + i * spacing;
      });
    }

    siteGroup = new THREE.Group();
    siteGroup.visible = !!camState.showSite;
    mepGroup = new THREE.Group();
    mepGroup.visible = !!camState.showMep;

    buildExteriorSitePlan(siteGroup, mepGroup, {
      isAnibal: isAnibal,
      isMontemare: isMontemare,
      isVistaPlaza: isVistaPlaza,
      isDonFelipe: isDonFelipe,
      multiTower: multiTower,
      towerPositions: towerPositions,
      structuralTowers: structuralTowers,
      extItem: extItem,
      finMap: finMap,
      activePer: activePer,
      activeLayer: activeLayer,
      maxGc: maxGc,
      stallTexDefault: stallTexDefault,
      stallTexHi: stallTexHi,
      crosswalkTex: crosswalkTex,
    });
    rootGroup.add(siteGroup);
    rootGroup.add(mepGroup);

    if (isMontemare && minRank < 0) {
      var hillWall = new THREE.Mesh(
        new THREE.BoxGeometry(16.2, Math.abs(minRank) * BASE_GAP + 0.5, 0.35),
        new THREE.MeshStandardMaterial({ color: 0x1a3629, roughness: 0.9, transparent: true, opacity: 0.32, depthWrite: false })
      );
      hillWall.position.set(0, (minRank * BASE_GAP) / 2 - 0.35, 3.6);
      rootGroup.add(hillWall);
    }

    var towerStats = {};
    var slabWidthDefault = isDonFelipe ? 9.8 : (isVistaPlaza ? 23.2 : (multiTower || isAnibal ? 14.4 : 13.8));
    var slabDepthDefault = isDonFelipe ? 14.8 : (isVistaPlaza ? 8.8 : (multiTower || isAnibal ? 5.6 : 5.8));

    // Materiales compartidos fachada real Don Felipe (ladrillo terracota + balcones blancos + franja vidriada)
    var dfBrickMat = isDonFelipe ? new THREE.MeshStandardMaterial({ color: 0xb85237, roughness: 0.82 }) : null;
    var dfWhiteMat = isDonFelipe ? new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 }) : null;
    var dfGlassMat = isDonFelipe ? new THREE.MeshStandardMaterial({ color: 0x1e3a5f, transparent: true, opacity: 0.42, depthWrite: false }) : null;

    // Materiales compartidos fachada real Vista Plaza (piedra laja beige + cintas blancas zig-zag + barandas vidrio + deck madera)
    var vpStoneMat = isVistaPlaza ? new THREE.MeshStandardMaterial({ color: 0xc8b79f, roughness: 0.85 }) : null;
    var vpWhiteMat = isVistaPlaza ? new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.40 }) : null;
    var vpGlassRailMat = isVistaPlaza ? new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.26, depthWrite: false }) : null;
    var vpWoodMat = isVistaPlaza ? new THREE.MeshStandardMaterial({ color: 0x9a6b3e, roughness: 0.78 }) : null;

    rankedItems.forEach(function (item) {
      if (item.ext) return;

      var nv = item.nv;
      var units = nv.unidades || [];
      var stats = summarizeUnits(units);
      var levelPlanos = planosAll.filter(function (p) { return planMatchesNivel(p.nivel, nv.nivel); });
      var hasPlanos = levelPlanos.length > 0;
      var isSelected = String(nv.nivel) === String(selectedLevel);
      var isSub = item.rank < 0;

      var tName = item.torre || '__SINGLE__';
      var xOffset = multiTower ? (towerPositions[tName] || 0) : 0;
      var slabW = slabWidthDefault;
      var slabD = slabDepthDefault;
      var slabH = 0.20;

      var shaftCountForTower = isMontemare ? 1 : (isAnibal ? 2 : (isVistaPlaza ? 2 : (isDonFelipe ? 4 : 1)));
      if (!isAnibal && !isMontemare && !isVistaPlaza && !isDonFelipe && equiposAll.filter(function (e) { return norm(e.nombre).indexOf('ascensor') !== -1; }).length >= 2) {
        shaftCountForTower = 2;
      }

      var floorGroup = new THREE.Group();
      floorGroup.position.x = xOffset;
      floorGroup.position.z = isSelected ? 2.15 : 0;

      var tex = createBlueprintTexture(
        nv.codigoCorto || (isSub ? 'SUB ' + item.rank : 'PISO ' + item.rank),
        stats,
        hasPlanos,
        activeLayer,
        shaftCountForTower,
        isSelected
      );

      var slabSideHex = isSelected ? 0x205d42 : (isSub ? 0x1e2e36 : 0xcbd5e1);
      var sideMat = new THREE.MeshStandardMaterial({
        color: slabSideHex,
        roughness: 0.65,
        metalness: 0.14,
        transparent: isSub,
        opacity: isSub ? 0.85 : 0.96,
      });
      var topMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.78,
        metalness: 0.08,
        emissive: isSelected ? 0x0c3422 : (activeLayer === 'planos' && hasPlanos ? 0x093b3f : 0x000000),
        emissiveIntensity: isSelected || (activeLayer === 'planos' && hasPlanos) ? 0.42 : 0,
      });

      var slabGeo;
      var slabMesh;
      if (isVistaPlaza) {
        var vpShape = createVpFootprintShape(isSub);
        slabGeo = new THREE.ExtrudeGeometry(vpShape, { depth: slabH, bevelEnabled: false });
        slabGeo.computeBoundingBox();
        if (slabGeo.boundingBox && slabGeo.attributes && slabGeo.attributes.position && slabGeo.attributes.uv) {
          var bb = slabGeo.boundingBox;
          var posAttr = slabGeo.attributes.position;
          var uvAttr = slabGeo.attributes.uv;
          var spanX = Math.max(0.001, bb.max.x - bb.min.x);
          var spanY = Math.max(0.001, bb.max.y - bb.min.y);
          for (var uvi = 0; uvi < posAttr.count; uvi++) {
            uvAttr.setXY(
              uvi,
              (posAttr.getX(uvi) - bb.min.x) / spanX,
              (posAttr.getY(uvi) - bb.min.y) / spanY
            );
          }
          uvAttr.needsUpdate = true;
        }
        slabMesh = new THREE.Mesh(slabGeo, [topMat, sideMat]);
        slabMesh.rotation.x = -Math.PI / 2;
        slabMesh.position.y = -slabH / 2;
      } else {
        slabGeo = new THREE.BoxGeometry(slabW, slabH, slabD);
        slabMesh = new THREE.Mesh(slabGeo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
      }
      slabMesh.receiveShadow = true;
      slabMesh.userData = {
        type: 'floor',
        nivel: String(nv.nivel),
        codigoCorto: nv.codigoCorto || ('Piso ' + nv.nivel),
        nombre: nv.nombre || ('Nivel ' + nv.nivel),
        uso: nv.uso || '',
        torre: nv.torre || '',
        breakdown: formatBreakdownText(stats),
        planosCount: levelPlanos.length,
      };
      floorGroup.add(slabMesh);
      interactiveMeshes.push(slabMesh);

      var edgeColor = isSelected ? 0x7ce089 : (activeLayer === 'planos' && hasPlanos ? 0x38bdf8 : 0x64748b);
      var edgeSegs = new THREE.LineSegments(
        new THREE.EdgesGeometry(slabGeo),
        new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: isSelected ? 1 : 0.62 })
      );
      if (isVistaPlaza) {
        edgeSegs.rotation.x = -Math.PI / 2;
        edgeSegs.position.y = -slabH / 2;
      }
      floorGroup.add(edgeSegs);

      var pillarCoords = isVistaPlaza
        ? [[-11.5, -2.0], [-11.5, 2.2], [0.6, -4.4], [0.6, -2.0], [11.2, -4.4], [11.2, 4.0], [0.6, 3.2]]
        : [
          [-slabW / 2 + 0.12, -slabD / 2 + 0.12],
          [slabW / 2 - 0.12, -slabD / 2 + 0.12],
          [-slabW / 2 + 0.12, slabD / 2 - 0.12],
          [slabW / 2 - 0.12, slabD / 2 - 0.12],
          [-1.35, -slabD / 2 + 0.12],
          [1.35, -slabD / 2 + 0.12],
        ];
      var pilGeo = new THREE.BoxGeometry(0.16, BASE_GAP - 0.12, 0.16);
      var pilMat = new THREE.MeshStandardMaterial({
        color: isSelected ? 0x7ce089 : 0xe2e8f0,
        roughness: 0.4,
        transparent: true,
        opacity: 0.72,
      });
      pillarCoords.forEach(function (pt) {
        var pil = new THREE.Mesh(pilGeo, pilMat);
        pil.position.set(pt[0], BASE_GAP / 2, pt[1]);
        floorGroup.add(pil);
      });

      // Fachada real Don Felipe (fotos Av. O'Higgins 1142): ladrillo terracota + balcones corridos blancos en "L" + franja vidriada
      if (isDonFelipe && item.rank >= 1) {
        var brkPts = [
          [-1.45, -slabD / 2], [1.45, -slabD / 2],
          [-1.45,  slabD / 2], [1.45,  slabD / 2],
          [-slabW / 2, -1.65], [slabW / 2, -1.65],
          [-slabW / 2,  1.65], [slabW / 2,  1.65],
        ];
        var brkGeo = new THREE.BoxGeometry(0.52, BASE_GAP, 0.34);
        brkPts.forEach(function (bp) {
          var brk = new THREE.Mesh(brkGeo, dfBrickMat);
          brk.position.set(bp[0], BASE_GAP / 2, bp[1]);
          floorGroup.add(brk);
        });
        // Franja central vidriada fachada Norte (Av. O'Higgins)
        var centerGlassN = new THREE.Mesh(new THREE.BoxGeometry(2.35, BASE_GAP * 0.92, 0.08), dfGlassMat);
        centerGlassN.position.set(0, BASE_GAP / 2, -slabD / 2 - 0.02);
        floorGroup.add(centerGlassN);
        var centerGlassS = new THREE.Mesh(new THREE.BoxGeometry(2.35, BASE_GAP * 0.92, 0.08), dfGlassMat);
        centerGlassS.position.set(0, BASE_GAP / 2, slabD / 2 + 0.02);
        floorGroup.add(centerGlassS);

        // Balcones corridos blancos en "L" envolviendo las 4 esquinas (P-3 a P-24)
        if (item.rank >= 3) {
          var bH = 0.42;
          var bOff = 0.28;
          [
            [-1, -1], [1, -1], [-1, 1], [1, 1]
          ].forEach(function (sg) {
            var sx = sg[0], sz = sg[1];
            var frontSeg = new THREE.Mesh(new THREE.BoxGeometry(3.25, bH, 0.14), dfWhiteMat);
            frontSeg.position.set(sx * (slabW / 2 - 1.5), slabH / 2 + bH / 2, sz * (slabD / 2 + bOff));
            floorGroup.add(frontSeg);
            var sideSeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, bH, 3.1), dfWhiteMat);
            sideSeg.position.set(sx * (slabW / 2 + bOff), slabH / 2 + bH / 2, sz * (slabD / 2 - 1.35));
            floorGroup.add(sideSeg);
          });
        }
      }

      // Fachada real Vista Plaza en "L" (Schiappacasse + fotos Av. O'Higgins 1764): cintas blancas zig-zag + piedra laja beige + barandas vidrio
      if (isVistaPlaza && item.rank >= 1 && item.rank <= 7) {
        // Cintas blancas horizontales siguiendo borde Norte escalonado (ala este y oeste)
        var bandNE = new THREE.Mesh(new THREE.BoxGeometry(11.1, 0.24, 0.28), vpWhiteMat);
        bandNE.position.set(6.0, slabH / 2 + 0.08, -4.65);
        floorGroup.add(bandNE);
        var bandNW = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.24, 0.28), vpWhiteMat);
        bandNW.position.set(-5.6, slabH / 2 + 0.08, -2.25);
        floorGroup.add(bandNW);
        // Cabezal Oriente (Av. O'Higgins) y Poniente (Obispo San Miguel)
        var bandE = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 9.0), vpWhiteMat);
        bandE.position.set(11.45, slabH / 2 + 0.08, -0.2);
        floorGroup.add(bandE);
        var bandW = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 4.8), vpWhiteMat);
        bandW.position.set(-11.85, slabH / 2 + 0.08, 0.1);
        floorGroup.add(bandW);
        // Cintas blancas en fachada diagonal Sur
        var southAngle = Math.atan2(4.2 - 2.4, 10.6 + 11.8);
        var southLen = Math.hypot(10.6 + 11.8, 4.2 - 2.4);
        var bandS = new THREE.Mesh(new THREE.BoxGeometry(southLen + 0.4, 0.24, 0.28), vpWhiteMat);
        bandS.position.set(-0.6, slabH / 2 + 0.08, 3.35);
        bandS.rotation.y = -southAngle;
        floorGroup.add(bandS);
        // Enlaces verticales alternados en zig-zag piso a piso
        var zigX = (item.rank % 2 === 0) ? -11.85 : 11.45;
        var zigZ = (item.rank % 2 === 0) ? -2.2 : -4.6;
        var zigPost = new THREE.Mesh(new THREE.BoxGeometry(0.42, BASE_GAP, 0.34), vpWhiteMat);
        zigPost.position.set(zigX, BASE_GAP / 2, zigZ);
        floorGroup.add(zigPost);
        // Paños verticales piedra laja beige/arena en fachadas norte, este y oeste
        [[11.35, -2.5], [11.35, 1.8], [6.0, -4.55], [1.2, -4.55], [-5.2, -2.15], [-11.75, -0.4]].forEach(function (sp) {
          var stP = new THREE.Mesh(new THREE.BoxGeometry(0.75, BASE_GAP * 0.94, 0.28), vpStoneMat);
          stP.position.set(sp[0], BASE_GAP / 2, sp[1]);
          floorGroup.add(stP);
        });
        // Barandas vidrio en fachada diagonal sur y cabezal oriente
        var railS = new THREE.Mesh(new THREE.BoxGeometry(southLen * 0.94, 0.36, 0.06), vpGlassRailMat);
        railS.position.set(-0.6, slabH / 2 + 0.36, 3.35);
        railS.rotation.y = -southAngle;
        floorGroup.add(railS);
        var railE = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 8.4), vpGlassRailMat);
        railE.position.set(11.45, slabH / 2 + 0.36, -0.2);
        floorGroup.add(railE);
      }

      var placements = layoutUnitsArchitectural(units, slabW, slabD, isMontemare, isAnibal, item.rank, isDonFelipe, isVistaPlaza);
      placements.forEach(function (pl) {
        if (pl.isServiceBlock) {
          var svcMesh = new THREE.Mesh(
            new THREE.BoxGeometry(pl.w, 0.88, pl.d),
            new THREE.MeshStandardMaterial({ color: 0x64748b, transparent: true, opacity: 0.30, depthWrite: false })
          );
          svcMesh.position.set(pl.x, slabH / 2 + 0.45, pl.z);
          svcMesh.add(new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(pl.w, 0.88, pl.d)),
            new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.55 })
          ));
          floorGroup.add(svcMesh);
          return;
        }

        var fu = finMap[extractUnitFinKey(pl.unit.codigo)];
        var h = (fu && fu.historial && activePer) ? fu.historial[activePer] : null;
        var me = medMap[extractUnitFinKey(pl.unit.codigo)] || null;
        var col = getUnitColor(pl.unit, fu, h, activeLayer, maxGc, me, medMaxM3, aguaAnomaliasOnly);

        if (pl.kind === 'estac') {
          var bay = createParkingBayMesh(pl.w, pl.d, 0x38bdf8, stallTexDefault, 0);
          bay.group.position.set(pl.x, slabH / 2 + 0.03, pl.z);
          bay.hitMesh.userData = {
            type: 'unit',
            nivel: String(nv.nivel),
            unitCode: String(pl.unit.codigo || ''),
            destino: pl.unit.destino || 'Estacionamiento',
            m2: pl.unit.m2 || '',
            hasFin: !!fu,
            mora: h ? hVal(h, 'mesesMora', 'mm') : null,
            saldo: h ? hVal(h, 'saldoPendiente', 'sp') : null,
            totalMes: h ? hVal(h, 'totalMes', 'tm') : null,
          };
          floorGroup.add(bay.group);
          interactiveMeshes.push(bay.hitMesh);
          return;
        }

        var isHab = pl.kind === 'apt' || pl.kind === 'office';
        var uH = isHab ? 1.04 : 0.44;
        var isCritMora = activeLayer === 'morosidad' && h && hVal(h, 'mesesMora', 'mm') >= 3;
        var isAnomAgua = activeLayer === 'agua' && aguaAnomaliasOnly && me && (me.isTrabado || me.isSalto);
        var isHighAgua = activeLayer === 'agua' && !aguaAnomaliasOnly && me && (Number(me.val || 0) >= 6 || (medMaxM3 > 0 && Number(me.val || 0) / medMaxM3 >= 0.68) || (me.st === 'alto' && Number(me.val || 0) >= 5));
        var uMesh = addTranslucentUnitGroup(floorGroup, {
          w: pl.w,
          h: uH,
          d: pl.d,
          x: pl.x,
          yBase: slabH / 2,
          z: pl.z,
          color: col,
          kind: pl.kind,
          facing: pl.facing || 1,
          isSub: isSub,
          highlightEmissive: isCritMora || isHighAgua || isAnomAgua,
          edgeColor: isSelected ? 0x7ce089 : (isAnomAgua ? (me.isTrabado ? 0xe9d5ff : 0xfbcfe8) : (isHighAgua ? 0xffa570 : (isCritMora ? 0xfca5a5 : 0xd1fae5))),
        });
        if ((isHighAgua || isAnomAgua) && uMesh && uMesh.material) {
          heatPulseMeshes.push({ mesh: uMesh, phase: (Number(item.rank || 0) * 0.6 + pl.x * 0.35) });
        }

        uMesh.userData = {
          type: 'unit',
          nivel: String(nv.nivel),
          unitCode: String(pl.unit.codigo || ''),
          destino: pl.unit.destino || 'Depto',
          m2: pl.unit.m2 || '',
          prorrateoPct: pl.unit.prorrateoPct || '',
          hasFin: !!fu,
          mora: h ? hVal(h, 'mesesMora', 'mm') : null,
          saldo: h ? hVal(h, 'saldoPendiente', 'sp') : null,
          totalMes: h ? hVal(h, 'totalMes', 'tm') : null,
          aguaVal: me ? Number(me.val || 0) : null,
          aguaAvg: me ? Number(me.avg || 0) : null,
          aguaSt: me ? String(me.st || '') : '',
          aguaZc: me ? Number(me.zc || 0) : 0,
          aguaTrabado: !!(me && me.isTrabado),
          aguaSalto: !!(me && me.isSalto),
          aguaPeriodLabel: medPeriodLabel,
        };
        interactiveMeshes.push(uMesh);
      });

      // Per-floor Safety & MEP sub-group (Red Húmeda fire hose + Zigzag Emergency Stairs)
      var floorMepG = new THREE.Group();
      floorMepG.visible = !!camState.showMep;
      var floorLbl = nv.codigoCorto || ('Piso ' + nv.nivel);

      // Fire hose cabinets (Red Húmeda 25m) in protected hallway + EXACT 1 Caja Escala per tower in Aníbal Pinto
      if (isAnibal) {
        floorMepG.add(createFireHoseCabinet3D(-1.35, slabH / 2 + 0.36, 0.02, floorLbl, sharedMats));
        floorMepG.add(createFireHoseCabinet3D(1.35, slabH / 2 + 0.36, 0.02, floorLbl, sharedMats));
        // 1 central Caja Escala per tower (Ejes 16-19 next to 2 elevators)
        floorMepG.add(createStairFlight3D(1.22, slabH / 2, -slabD * 0.23, BASE_GAP * 0.92, sharedMats, floorLbl, 1));
        // Piso 1 of EACH tower (Torre A & Torre B): Sala de Basura + Tablero Medidores Eléctricos
        if (item.rank === 1) {
          var tTag = item.torre || floorLbl;
          floorMepG.add(createTrashRoom3D(2.15, slabH / 2, -slabD * 0.23, tTag + ' · Piso 1', 'Sala de basura + descarga vertical de ducto (' + tTag + ')'));
          floorMepG.add(createMeterBankRoom3D(3.55, slabH / 2, -slabD * 0.23, tTag + ' · Piso 1', 'Tablero de medidores eléctricos de ' + tTag));
        }
      } else if (isVistaPlaza) {
        floorMepG.add(createFireHoseCabinet3D(2.9, slabH / 2 + 0.36, -0.5, floorLbl, sharedMats));
        floorMepG.add(createStairFlight3D(1.6, slabH / 2, -0.6, BASE_GAP * 0.92, sharedMats, floorLbl, 1));
      } else {
        floorMepG.add(createFireHoseCabinet3D(-1.25, slabH / 2 + 0.36, 0.02, floorLbl, sharedMats));
        floorMepG.add(createStairFlight3D(1.28, slabH / 2, -0.05, BASE_GAP * 0.92, sharedMats, floorLbl, 1));
      }
      floorGroup.add(floorMepG);
      mepFloorGroups.push(floorMepG);

      // Montemare P-3 Subterranean Technical Room: 3 Pumps + 2 Water Tanks + TGE + Medidores Eléctricos + Sala Basura + Conserjería!
      if (isMontemare && item.rank === -3) {
        var p3Mep = new THREE.Group();
        p3Mep.visible = !!camState.showMep;

        p3Mep.add(createPumpRoom3D({
          x: -4.4,
          y: slabH / 2,
          z: 1.45,
          w: 4.3,
          d: 2.35,
          h: 1.25,
          pumpCount: 3,
          tankCount: 2,
          locationLabel: 'Montemare · Piso -3 (Sala de Bombas)',
          detail: '3 bombas hidráulicas en bancada + 2 Estanques de Agua Potable',
        }));

        p3Mep.add(createMeterBankRoom3D(-1.75, slabH / 2, 1.9, 'Montemare · Piso -3 (Sala Eléctrica)', 'Banco de medidores eléctricos del edificio'));
        p3Mep.add(createTgeCabinet3D(-0.45, slabH / 2, 1.9, 'Montemare · Piso -3 (Sala Eléctrica)', 'Corte general eléctrico (requiere zapatos y guantes dieléctricos)'));
        p3Mep.add(createTrashRoom3D(1.35, slabH / 2, 1.9, 'Montemare · Piso -3 (Sala Basura)', 'Sala de Basura + Llave paso ducha ducto de basura'));

        // Conserjeria + Red Inerte Bomberos + Sala Multiuso on P-3
        var consBox = new THREE.Mesh(
          new THREE.BoxGeometry(2.5, 0.85, 1.45),
          new THREE.MeshStandardMaterial({ color: 0x34d399, transparent: true, opacity: 0.30, depthWrite: false })
        );
        consBox.position.set(3.85, slabH / 2 + 0.44, 1.85);
        consBox.add(new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(2.5, 0.85, 1.45)),
          new THREE.LineBasicMaterial({ color: 0x7ce089 })
        ));
        consBox.userData = {
          type: 'mep',
          title: '🏢 Conserjería, Hall y Red Inerte Bomberos',
          subtitle: 'Montemare · Piso -3 (Punto Reunión)',
          detail: 'Tablero Red Inerte en muro acceso + Sala Multiuso',
        };
        p3Mep.add(consBox);
        interactiveMeshes.push(consBox);
        p3Mep.add(createMicroLabel('Conserjeria / Red Inerte', 3.85, slabH / 2 + 1.48, 1.85, '#7ce089'));

        // Siamese Red Seca intake at Montemare P-3 vehicular access
        var mmSiam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.19, 0.62, 10),
          new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.4 })
        );
        mmSiam.position.set(5.6, slabH / 2 + 0.34, -2.4);
        mmSiam.userData = {
          type: 'mep',
          title: '🚒 Red Seca / Red Inerte Bomberos',
          subtitle: 'Montemare · Acceso Principal Piso -3',
          detail: 'Conexión Red Seca y tablero eléctrico inerte de Bomberos',
        };
        p3Mep.add(mmSiam);
        interactiveMeshes.push(mmSiam);

        floorGroup.add(p3Mep);
        mepFloorGroups.push(p3Mep);
      }

      // Vista Plaza MEP & Amenities según planos oficiales L1–L5 / A2–A5
      if (isVistaPlaza) {
        var vpMep = new THREE.Group();
        vpMep.visible = !!camState.showMep;
        if (item.rank === 8) {
          // ALA OESTE Piso 8: Deck de madera + Piscina Panorámica + Equipamiento Bomba Piscina (L5 / A5)
          var p8Deck = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.14, 3.4), vpWoodMat);
          p8Deck.position.set(-7.4, slabH / 2 + 0.07, -0.2);
          vpMep.add(p8Deck);
          var p8Pool = new THREE.Mesh(
            new THREE.BoxGeometry(5.4, 0.18, 2.3),
            new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.42, transparent: true, opacity: 0.88, roughness: 0.15 })
          );
          p8Pool.position.set(-7.4, slabH / 2 + 0.16, -0.2);
          p8Pool.userData = {
            type: 'mep',
            title: '🏊 Piscina Panorámica Azotea (Piso 8)',
            subtitle: 'Ala Oeste (L5/A5) · 10:00–21:30 hrs · Máx. 2 visitas/depto',
            detail: 'Deck de madera y baranda vidrio · Prohibido mascotas, pelotas, inflables y parlantes · Obs. Postventa H-25: puerta acceso aluminio rajada',
          };
          vpMep.add(p8Pool);
          interactiveMeshes.push(p8Pool);
          vpMep.add(createMicroLabel('Piscina Oeste (P8)', -7.4, slabH / 2 + 1.5, -0.2, '#38bdf8'));

          var p8Pump = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 0.9), vpStoneMat);
          p8Pump.position.set(-7.4, slabH / 2 + 0.44, 1.55);
          p8Pump.userData = {
            type: 'mep',
            title: '💧 Equipamiento Bomba Piscina (P8)',
            subtitle: 'Plano A5 Azotea',
            detail: 'Sala filtro y bomba recirculación bajo solárium oeste',
          };
          vpMep.add(p8Pump);
          interactiveMeshes.push(p8Pump);

          // ALA ESTE Piso 8: Quincho 1 (QNC 1), Quincho 2 (QNC 2), SOTS y Terraza Jardín (70,98 m²)
          var qnc1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.25, 2.0), vpStoneMat);
          qnc1.position.set(4.6, slabH / 2 + 0.63, 1.6);
          qnc1.userData = {
            type: 'mep',
            title: '🍖 Quincho 1 (QNC 1) · Azotea P8',
            subtitle: 'Plano L5/A5 · Arriendo $30.000 · Garantía $150.000',
            detail: 'Sin DJ ni amplificación · Prohibido ingreso de mascotas en todo P8',
          };
          vpMep.add(qnc1);
          interactiveMeshes.push(qnc1);
          vpMep.add(createMicroLabel('QNC 1', 4.6, slabH / 2 + 1.75, 1.6, '#fde68a'));

          var qnc2 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.25, 2.6), vpStoneMat);
          qnc2.position.set(8.2, slabH / 2 + 0.63, -1.4);
          qnc2.userData = {
            type: 'mep',
            title: '🍖 Quincho 2 (QNC 2) · Azotea P8',
            subtitle: 'Plano L5/A5 · Ala Oriente',
            detail: 'Comedor cubierto y parrilla junto a terraza jardín',
          };
          vpMep.add(qnc2);
          interactiveMeshes.push(qnc2);
          vpMep.add(createMicroLabel('QNC 2', 8.2, slabH / 2 + 1.75, -1.4, '#fde68a'));

          var sotsBox = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.15, 1.8), new THREE.MeshStandardMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.36, depthWrite: false }));
          sotsBox.position.set(7.4, slabH / 2 + 0.58, 1.5);
          sotsBox.userData = {
            type: 'mep',
            title: '📡 SOTS / Sala Eléctrica P7',
            subtitle: 'Azotea Este (Plano A5 / AS-MOR) · ALERTA ITO MEGA ELECTRIC',
            detail: 'COT-1498 (28/12/2026): 46 desviaciones graves (12 en P8/gatera, 12 en S-1) · Riesgo incendio/rechazo HDI · Prescripción SEC: 07/08/2027',
          };
          vpMep.add(sotsBox);
          interactiveMeshes.push(sotsBox);

          var tJardin = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.12, 2.2), new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.9 }));
          tJardin.position.set(6.8, slabH / 2 + 0.06, -3.2);
          vpMep.add(tJardin);
          vpMep.add(createMicroLabel('Terraza Jardin 71 m2', 6.8, slabH / 2 + 1.1, -3.2, '#86efac'));
        } else if (item.rank === 1) {
          vpMep.add(createMeterBankRoom3D(6.2, slabH / 2, -0.5, 'Vista Plaza · P1 (Ducto Gas / Medidores)', '2ª visita SIMETEC 05/01/2027 + PANORAMA –25% (16 deptos M142/MP, cierre 10/01/2027) · falta ventilación 100 cm² nivel 1 y losa P2'));
          vpMep.add(createMicroLabel('Hall / Conserjeria', 9.2, slabH / 2 + 1.3, -0.6, '#7ce089'));
        } else if (item.rank === -1) {
          // Subterráneo -1 REAL (A2/L2): Cooking Center 1 & 2, Lavandería Lavafull y Gimnasio en CUADRANTE NE!
          var cc1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 2.4), vpStoneMat);
          cc1.position.set(1.2, slabH / 2 + 0.52, -3.2);
          cc1.userData = {
            type: 'mep',
            title: '🍳 Cooking Center 1 (Subt. -1)',
            subtitle: 'Plano A2 · Arriendo $30.000 · Garantía $150.000',
            detail: 'Inventario blanco (07/07/2026) · Máx. 20 personas',
          };
          vpMep.add(cc1);
          interactiveMeshes.push(cc1);

          var cc2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 2.4), vpStoneMat);
          cc2.position.set(4.0, slabH / 2 + 0.52, -3.2);
          cc2.userData = {
            type: 'mep',
            title: '🍳 Cooking Center 2 (Subt. -1)',
            subtitle: 'Plano A2 · Arriendo $30.000 · Garantía $150.000',
            detail: 'Inventario negro (07/07/2026) · Máx. 20 personas',
          };
          vpMep.add(cc2);
          interactiveMeshes.push(cc2);
          vpMep.add(createMicroLabel('Cooking 1 y 2', 2.6, slabH / 2 + 1.6, -3.2, '#fde68a'));

          var lavBox = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.95, 2.4), new THREE.MeshStandardMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.34, depthWrite: false }));
          lavBox.position.set(6.4, slabH / 2 + 0.5, -3.2);
          lavBox.userData = {
            type: 'mep',
            title: '🧺 Lavandería Lavafull (Subt. -1)',
            subtitle: 'Plano A2 · Operada por externo (Lavafull)',
            detail: 'Deuda histórica CGE lavandería registrada en traspaso',
          };
          vpMep.add(lavBox);
          interactiveMeshes.push(lavBox);
          vpMep.add(createMicroLabel('Lavafull', 6.4, slabH / 2 + 1.5, -3.2, '#c4b5fd'));

          var gymBox = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.95, 3.0), new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.34, depthWrite: false }));
          gymBox.position.set(8.6, slabH / 2 + 0.5, -2.4);
          gymBox.userData = {
            type: 'mep',
            title: '🏋️ Gimnasio (Subt. -1)',
            subtitle: 'Plano A2 · 06:00–23:00 · Máx. 1 visita/depto',
            detail: 'Toalla obligatoria · <14 años con adulto · Sin mascotas',
          };
          vpMep.add(gymBox);
          interactiveMeshes.push(gymBox);
          vpMep.add(createMicroLabel('Gimnasio', 8.6, slabH / 2 + 1.5, -2.4, '#7dd3fc'));

          vpMep.add(createTgeCabinet3D(4.8, slabH / 2, 1.2, 'Vista Plaza · S-1 (SOTI + Sala Eléctrica)', 'ALERTA ITO MEGA ELECTRIC (46 desviaciones · 12 en S-1 · plazo SEC 07/08/2027) · Obs. Postventa H-24 (puerta S-1 estac. 94) y H-12 (filtración generador)'));
          vpMep.add(createTrashRoom3D(-5.6, slabH / 2, 1.6, 'Vista Plaza · S-1 (Sala de Basura)', 'Junto a bodegas B49–B59'));
          vpMep.add(createGenerator3D(-10.4, slabH / 2, 4.0));
          vpMep.add(createMicroLabel('Generador EPD275CS (H-12)', -10.4, slabH / 2 + 1.8, 4.0, '#f59e0b'));
        } else if (item.rank === -2) {
          // Subterráneo -2 REAL (L1): Sala de Bombas (3 bombas Hidroclima) + 2 Estanques + PEAS
          vpMep.add(createPumpRoom3D({
            x: 2.8,
            y: slabH / 2,
            z: -2.6,
            w: 5.2,
            d: 2.6,
            h: 1.25,
            pumpCount: 3,
            tankCount: 2,
            locationLabel: 'Vista Plaza · Subterráneo -2 (Sala de Bombas + PEAS)',
            detail: '3 bombas impulsión (4,9–5,2 bar) + Estanques + PEAS (J. Ponce) · Alerta Hidroclima: solenoide AC/DC incompatible, filtraciones manifold y retenciones Check sentinas N62/N32',
          }));
        }
        floorGroup.add(vpMep);
        mepFloorGroups.push(vpMep);
      }

      // Don Felipe MEP & Amenities (huella 9.8 x 14.8 · 24 pisos + Calderas + Generador Emaresa + 4 Ascensores Roca)
      if (isDonFelipe) {
        var dfMep = new THREE.Group();
        dfMep.visible = !!camState.showMep;
        if (item.rank === 1) {
          dfMep.add(createTrashRoom3D(2.6, slabH / 2, 2.2, 'Don Felipe · P1 (Sala de Basura)', 'Descarga vertical de ducto de basura'));
          dfMep.add(createMeterBankRoom3D(-2.6, slabH / 2, 2.2, 'Don Felipe · P1 (Medidores Eléctricos)', 'Banco de medidores eléctricos edificio'));
          var sumBox = new THREE.Mesh(
            new THREE.BoxGeometry(3.8, 0.85, 2.2),
            new THREE.MeshStandardMaterial({ color: 0x34d399, transparent: true, opacity: 0.28, depthWrite: false })
          );
          sumBox.position.set(0, slabH / 2 + 0.44, 4.9);
          sumBox.userData = {
            type: 'mep',
            title: '🏢 Salas Uso Múltiple (2) + Computación + Lavandería SpinOK',
            subtitle: 'Edificio Don Felipe · Piso 1',
            detail: 'Lavandería SpinOK (aporte 10% vta. neta + reembolso suministros 12%/3%/3%) · Pendiente WiFi sala múltiple',
          };
          dfMep.add(sumBox);
          interactiveMeshes.push(sumBox);
        } else if (item.rank === -1) {
          var boilerMesh = new THREE.Mesh(
            new THREE.BoxGeometry(2.8, 1.15, 2.2),
            new THREE.MeshStandardMaterial({ color: 0xea580c, emissive: 0x9a3412, emissiveIntensity: 0.35, roughness: 0.45 })
          );
          boilerMesh.position.set(-2.6, slabH / 2 + 0.6, -4.4);
          boilerMesh.userData = {
            type: 'mep',
            title: '🔥 Sala de Calderas (Agua Caliente / Calefacción)',
            subtitle: 'Hidroclima SpA ($214.200/mes) + VEX ($71.400/mes) · 2 medidores Gassur',
            detail: 'Con calefacción: 30% GC + 35% AC + 35% Calef. | Sin calefacción: 30% GC + 70% AC',
          };
          dfMep.add(boilerMesh);
          interactiveMeshes.push(boilerMesh);
          dfMep.add(createMicroLabel('Calderas (Gassur x2)', -2.6, slabH / 2 + 1.8, -4.4, '#fdba74'));

          dfMep.add(createGenerator3D(2.2, slabH / 2, -4.4));
          dfMep.add(createMicroLabel('Generador Emaresa (SIN MANT.)', 2.2, slabH / 2 + 1.75, -4.4, '#f87171'));
          dfMep.add(createTgeCabinet3D(2.6, slabH / 2, 2.4, 'Don Felipe · P-1 (TGE / Sala Eléctrica)', 'Tablero general eléctrico y respaldo'));
        } else if (item.rank === -2) {
          dfMep.add(createPumpRoom3D({
            x: -1.8,
            y: slabH / 2,
            z: -4.2,
            w: 4.5,
            d: 2.5,
            h: 1.25,
            pumpCount: 3,
            tankCount: 2,
            locationLabel: 'Don Felipe · Subterráneo -2 (Sala de Bombas)',
            detail: 'Sociedad Hidrobombas Industriales ($83.300/mes · mant. dic-2026 + solenoides) + Estanques Agua Potable (5 medidores Essbio)',
          }));
        }
        floorGroup.add(dfMep);
        mepFloorGroups.push(dfMep);
      }

      rootGroup.add(floorGroup);
      floorRecords.push({
        group: floorGroup,
        rank: item.rank,
        nivel: String(nv.nivel),
        isSub: isSub,
        isSelected: isSelected,
        baseTargetZ: isSelected ? 2.15 : 0,
      });

      if (!towerStats[tName]) {
        towerStats[tName] = {
          x: xOffset,
          minRank: item.rank,
          maxRank: item.rank,
          label: item.torre || (payload.nombre || ''),
          shaftCount: shaftCountForTower,
        };
      } else {
        towerStats[tName].minRank = Math.min(towerStats[tName].minRank, item.rank);
        towerStats[tName].maxRank = Math.max(towerStats[tName].maxRank, item.rank);
      }
    });

    // Rooftops, labels, vertical Red Seca fire risers, and LIVE ANIMATED ELEVATORS per tower
    var totalElevators = 0;
    Object.keys(towerStats).forEach(function (tKey, tIdx) {
      var ts = towerStats[tKey];

      var roofGroup = new THREE.Group();
      roofGroup.position.x = ts.x;
      var parapetMesh;
      if (isVistaPlaza) {
        var rGeo = new THREE.ExtrudeGeometry(createVpFootprintShape(false), { depth: 0.16, bevelEnabled: false });
        parapetMesh = new THREE.Mesh(
          rGeo,
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, transparent: true, opacity: 0.42 })
        );
        parapetMesh.rotation.x = -Math.PI / 2;
        parapetMesh.position.y = -0.08;
      } else {
        parapetMesh = new THREE.Mesh(
          new THREE.BoxGeometry(slabWidthDefault + 0.3, 0.16, slabDepthDefault + 0.3),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, transparent: true, opacity: 0.68 })
        );
      }
      roofGroup.add(parapetMesh);

      var machW = ts.shaftCount >= 4 ? 3.2 : (ts.shaftCount >= 2 ? 2.4 : 1.45);
      var machMesh = new THREE.Mesh(
        new THREE.BoxGeometry(machW, 0.85, 1.6),
        new THREE.MeshStandardMaterial({ color: 0xd6bfa2, roughness: 0.5, transparent: true, opacity: 0.62, depthWrite: false })
      );
      machMesh.position.set(isVistaPlaza ? 4.0 : 0, 0.5, isVistaPlaza ? -0.6 : 0);
      machMesh.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(machW, 0.85, 1.6)),
        new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.65 })
      ));
      roofGroup.add(machMesh);

      if (isDonFelipe) {
        // Coronamiento blanco y ladrillo sobre azotea + Nivel 25 AUG-N dentro de 9.8 x 14.8
        var crownWhite = new THREE.Mesh(new THREE.BoxGeometry(slabWidthDefault + 0.5, 0.34, slabDepthDefault + 0.5), dfWhiteMat);
        crownWhite.position.set(0, 0.12, 0);
        roofGroup.add(crownWhite);
        var augN = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 0.9, 2.0),
          new THREE.MeshStandardMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.42, depthWrite: false })
        );
        augN.position.set(0, 0.62, 4.1);
        augN.userData = {
          type: 'mep',
          title: '📦 Nivel 25 — Espacio Exclusivo AUG-N',
          subtitle: 'Reglamento Don Felipe (Cláusula 7ª Dos)',
          detail: 'Espacio cerrado sobre cubierta · 4 ascensores Thyssenkrupp Synergy (Ascensores Roca · mant. al día 09/12/2026 · Sello Verde may-2027)',
        };
        roofGroup.add(augN);
        interactiveMeshes.push(augN);
        roofGroup.add(createMicroLabel('Nivel 25 AUG-N', 0, 1.65, 4.1, '#c4b5fd'));
      }

      rootGroup.add(roofGroup);
      floorRecords.push({
        group: roofGroup,
        rank: ts.maxRank + 0.92,
        isRoof: true,
        baseTargetZ: 0,
      });

      if (multiTower) {
        var sprite = createTextSprite(ts.label.toUpperCase(), '#7ce089', false);
        sprite.position.set(ts.x, 0, 0);
        rootGroup.add(sprite);
        floorRecords.push({
          group: sprite,
          rank: ts.maxRank + 2.05,
          isSprite: true,
          baseTargetZ: 0,
        });
      }

      // Vertical Red Seca fire standpipe riser (100mm) + Water Supply riser in each tower
      var redPipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 1, 8),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.45 })
      );
      redPipe.position.set(isVistaPlaza ? (ts.x + 2.9) : (ts.x - 1.55), 0, isVistaPlaza ? -0.5 : 0.08);
      redPipe.userData = {
        type: 'mep',
        title: '🔥 Matriz Red Seca (100mm) + Red Húmeda',
        subtitle: ts.label || 'Montante vertical contra incendio',
        detail: 'Abastece gabinetes con mangueras de 25m en todos los pisos',
      };
      mepGroup.add(redPipe);
      interactiveMeshes.push(redPipe);
      redSecaPipes.push({ mesh: redPipe, minRank: ts.minRank, maxRank: ts.maxRank + 0.4 });

      // Vertical Trash Chute column (Ducto de Basura) dropping to Piso 1 / Piso -3 Sala Basura
      var chute = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 1, 8),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.5, roughness: 0.4, transparent: true, opacity: 0.72 })
      );
      chute.position.set(isAnibal ? (ts.x + 2.15) : (isVistaPlaza ? (ts.x + 0.8) : (ts.x + (isDonFelipe ? 2.15 : 1.35))), 0, isAnibal ? (-slabDepthDefault * 0.23) : (isVistaPlaza ? -0.5 : (isDonFelipe ? 0.9 : 1.75)));
      chute.userData = {
        type: 'mep',
        title: '🗑️ Ducto Vertical de Basura',
        subtitle: (ts.label || 'Torre') + ' · Descarga en Sala de Basura',
        detail: 'Shaft vertical con tolvas por piso y llave ducha contra incendios',
      };
      mepGroup.add(chute);
      interactiveMeshes.push(chute);
      trashChutes.push({ mesh: chute, minRank: ts.minRank, maxRank: ts.maxRank + 0.35 });

      var sCount = ts.shaftCount || 1;
      totalElevators += sCount;
      var shaftGap = sCount >= 4 ? 0.62 : 0.70;
      var shaftBaseX = isVistaPlaza ? (ts.x + 4.0) : ts.x;
      var shaftBaseZ = isVistaPlaza ? -0.6 : 0;
      var shaftStartX = shaftBaseX - ((sCount - 1) * shaftGap) / 2;

      for (var s = 0; s < sCount; s++) {
        var sx = shaftStartX + s * shaftGap;

        var shaftGeo = new THREE.BoxGeometry(0.54, 1, 0.70);
        var shaftMesh = new THREE.Mesh(
          shaftGeo,
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.16,
            roughness: 0.12,
            metalness: 0.6,
            depthWrite: false,
          })
        );
        shaftMesh.position.set(sx, 0, shaftBaseZ);
        shaftMesh.add(new THREE.LineSegments(
          new THREE.EdgesGeometry(shaftGeo),
          new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
        ));
        rootGroup.add(shaftMesh);

        elevatorShafts.push({
          mesh: shaftMesh,
          minRank: ts.minRank,
          maxRank: ts.maxRank + 0.85,
        });

        var cabMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.44, 0.76, 0.58),
          new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0x22c55e,
            emissiveIntensity: 0.95,
            roughness: 0.2,
            metalness: 0.35,
          })
        );
        cabMesh.position.set(sx, 1, shaftBaseZ);
        cabMesh.userData = {
          type: 'elevator',
          label: (ts.label || 'Torre') + ' · Ascensor ' + (s + 1),
          stops: (ts.minRank < 0 ? ts.minRank + ' a ' : 'P1 a P') + ts.maxRank,
        };
        rootGroup.add(cabMesh);
        interactiveMeshes.push(cabMesh);

        elevatorCabins.push({
          mesh: cabMesh,
          minRank: ts.minRank,
          maxRank: ts.maxRank,
          phase: (tIdx * 1.9 + s * 2.7),
          speed: 0.28 + s * 0.04,
        });
      }
    });

    if (activeLayer === 'equipos' && equiposAll.length > 0) {
      equiposAll.forEach(function (eq, idx) {
        var sem = norm(eq.semaforo && eq.semaforo.estado);
        var bColor = sem.indexOf('crit') !== -1 ? 0xef4444 : (sem.indexOf('alert') !== -1 ? 0xf59e0b : 0x22c55e);
        var bRank = inferEquipmentRank(eq, minRank, maxRank);
        var eqX = multiTower ? ((idx % 2 === 0 ? -1 : 1) * 8.4) : ((idx % 4 - 1.5) * 3.1);
        var eqZ = slabDepthDefault / 2 + 1.05;

        var bMesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.46, 0),
          new THREE.MeshBasicMaterial({ color: bColor })
        );
        bMesh.position.set(eqX, rankToY(bRank, explodeFactor) + 0.85, eqZ);
        bMesh.userData = {
          type: 'equipment',
          nombre: eq.nombre || 'Equipo',
          empresa: eq.empresa || '',
          estado: (eq.semaforo && eq.semaforo.etiquetaCorta) || 'Operativo',
        };
        rootGroup.add(bMesh);
        interactiveMeshes.push(bMesh);
        beaconRecords.push({ mesh: bMesh, baseRank: bRank });
      });
    }

    var towerCount = Object.keys(towerStats).length;
    var rangeTxt = minRank < 0 ? (minRank + ' a ' + maxRank) : ('1 a ' + maxRank);
    var mepSummary = isMontemare
      ? '3 bombas + Red Seca/Húmeda'
      : (isAnibal
        ? '4 bombas + Generador + Red Seca'
        : (isVistaPlaza
          ? '7p en L (planos oficiales Schiappacasse) + Piscina Oeste & Quinchos P8 + Cooking/Gym/Lavandería P-1 + 3 bombas P-2'
          : (isDonFelipe ? 'Torre 24p ladrillo/balcones blancos · 4 ascensores Roca + Calderas + Generador Emaresa + 3 bombas · Calibrado c/ fotos reales' : 'Seguridad MEP')));
    updateHud(
      (towerCount >= 2 ? towerCount + ' Torres · ' : '') +
      'Niveles ' + rangeTxt + ' · ' +
      totalHabs + ' deptos/of · ' +
      totalElevators + (totalElevators === 1 ? ' ascensor · ' : ' ascensores · ') +
      mepSummary
    );

    var sceneSig = String((payload && payload.edificioId) || '') + '|' + String((payload && payload.selectedTower) || 'ALL') + '|' + niveles.length;
    if (sceneSig !== lastSceneSignature) {
      lastSceneSignature = sceneSig;
      var midRank = (minRank + maxRank) / 2;
      camState.targetY = Math.max(0.8, midRank * (BASE_GAP + explodeFactor * EXPLODE_EXTRA_GAP));
      camState.radius = Math.max(26, Math.min(78, (maxRank - minRank) * 2.3 + (multiTower || isAnibal || isVistaPlaza ? 24 : 11)));
    }

    applyPositionsImmediate();
    updateCameraTransform();
  }

  function applyPositionsImmediate() {
    floorRecords.forEach(function (rec) {
      rec.group.position.y = rankToY(rec.rank, explodeFactor);
      if (!rec.isSprite) rec.group.position.z = rec.baseTargetZ;
    });
    updateDynamicVerticalSystems((Date.now() - clockStart) * 0.001);
    beaconRecords.forEach(function (b) {
      b.mesh.position.y = rankToY(b.baseRank, explodeFactor) + 0.85;
    });
  }

  function updateDynamicVerticalSystems(elapsedSec) {
    elevatorShafts.forEach(function (sh) {
      var minY = rankToY(sh.minRank, explodeFactor);
      var maxY = rankToY(sh.maxRank, explodeFactor);
      var height = Math.max(1, maxY - minY);
      sh.mesh.scale.y = height;
      sh.mesh.position.y = minY + height / 2;
    });

    elevatorCabins.forEach(function (cab) {
      var minY = rankToY(cab.minRank, explodeFactor) + 0.55;
      var maxY = rankToY(cab.maxRank, explodeFactor) + 0.55;
      var rawWave = Math.sin(elapsedSec * cab.speed + cab.phase);
      var eased = Math.tanh(rawWave * 1.85) / Math.tanh(1.85);
      var normT = (eased + 1) * 0.5;
      cab.mesh.position.y = minY + normT * Math.max(0.5, maxY - minY);
    });

    redSecaPipes.forEach(function (rp) {
      var minY = rankToY(rp.minRank, explodeFactor);
      var maxY = rankToY(rp.maxRank, explodeFactor);
      var h = Math.max(1, maxY - minY);
      rp.mesh.scale.y = h;
      rp.mesh.position.y = minY + h / 2;
    });

    trashChutes.forEach(function (tc) {
      var minY = rankToY(tc.minRank, explodeFactor);
      var maxY = rankToY(tc.maxRank, explodeFactor);
      var h = Math.max(1, maxY - minY);
      tc.mesh.scale.y = h;
      tc.mesh.position.y = minY + h / 2;
    });

    hydraulicPulses.forEach(function (hp) {
      var wave = (Math.sin(elapsedSec * 2.8 + hp.phase) + 1) * 0.5;
      hp.mesh.position[hp.axis] = hp.minPos + wave * (hp.maxPos - hp.minPos);
    });

    safetyRings.forEach(function (sr, i) {
      var s = 1 + Math.sin(elapsedSec * 2.4 + i) * 0.08;
      sr.ring.scale.set(s, s, 1);
    });

    pulsingLeds.forEach(function (ld) {
      var on = Math.sin(elapsedSec * 3.5 + ld.phase) > -0.3;
      ld.mesh.material.color.setHex(on ? ld.baseColor : 0x14532d);
    });

    heatPulseMeshes.forEach(function (hm) {
      var mat = hm.mesh && hm.mesh.material;
      if (mat && mat.emissiveIntensity !== undefined) {
        mat.emissiveIntensity = 0.42 + (0.5 + 0.5 * Math.sin(elapsedSec * 3.2 + hm.phase)) * 0.62;
      }
    });
  }

  function animateLoop() {
    if (!isActive || contextLost || !renderer || !scene || !camera) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(animateLoop);

    var elapsedSec = (Date.now() - clockStart) * 0.001;

    if (Math.abs(targetExplodeFactor - explodeFactor) > 0.002) {
      explodeFactor += (targetExplodeFactor - explodeFactor) * 0.14;
      floorRecords.forEach(function (rec) {
        rec.group.position.y = rankToY(rec.rank, explodeFactor);
      });
    }

    updateDynamicVerticalSystems(elapsedSec);

    if (camState.autoRotate && !camState.dragging) {
      camState.azimuth += 0.0036;
      updateCameraTransform();
    }

    if (beaconRecords.length > 0) {
      beaconRecords.forEach(function (b, idx) {
        b.mesh.rotation.y = elapsedSec * 2 + idx;
        b.mesh.position.y = rankToY(b.baseRank, explodeFactor) + 0.85 + Math.sin(elapsedSec * 3 + idx) * 0.15;
      });
    }

    renderer.render(scene, camera);
  }

  function handlePointerHover(clientX, clientY) {
    if (!renderer || !camera || !tooltipEl || !container) return;
    var rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    var ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );

    var raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);
    var hits = raycaster.intersectObjects(interactiveMeshes, false);

    if (!hits || hits.length === 0) {
      hoveredHit = null;
      tooltipEl.classList.add('hidden');
      renderer.domElement.style.cursor = camState.dragging ? 'grabbing' : 'grab';
      return;
    }

    var data = hits[0].object.userData || {};
    hoveredHit = data;
    renderer.domElement.style.cursor = 'pointer';

    var html = '';
    if (data.type === 'unit') {
      var moraTxt = data.mora === null ? 'Sin historial CF'
        : (data.mora === 0 ? '✓ Al día' : (data.mora + ' mes(es) · ' + fmtClp(data.saldo)));
      var aguaLine = '';
      if (data.aguaVal !== undefined && data.aguaVal !== null) {
        if (data.aguaTrabado || (data.aguaSt === 'trabado' && data.aguaVal === 0)) {
          aguaLine = '<div class="tt-meta" style="color:#d8b4fe;"><strong>🟣 Posible medidor trabado</strong> (0 m³ · ' + data.aguaZc + 'm seguidos)</div>';
        } else if (data.aguaSalto) {
          aguaLine = '<div class="tt-meta" style="color:#f9a8d4;"><strong>🌸 Salto anómalo / posible fuga: ' + data.aguaVal.toFixed(1) + ' m³</strong> (Prom. ' + data.aguaAvg.toFixed(1) + ' m³/mes)</div>';
        } else if (data.aguaVal >= 6 || (data.aguaSt === 'alto' && data.aguaVal >= 5)) {
          aguaLine = '<div class="tt-meta" style="color:#ff8a65;"><strong>🔥 Alto consumo caldera: ' + data.aguaVal.toFixed(1) + ' m³</strong> (Prom. ' + data.aguaAvg.toFixed(1) + ' m³/mes)</div>';
        } else {
          aguaLine = '<div class="tt-meta" style="color:#67e8f9;">💧 Agua caldera: ' + data.aguaVal.toFixed(1) + ' m³ (Prom. ' + data.aguaAvg.toFixed(1) + ' m³/mes)</div>';
        }
      }
      html =
        '<strong>' + escapeHtml(data.unitCode) + '</strong>' +
        '<div>' + escapeHtml(data.destino) + (data.m2 ? ' · ' + data.m2 + ' m²' : '') + '</div>' +
        '<div class="tt-meta">' + escapeHtml(moraTxt) + (data.totalMes ? ' · Mes: ' + fmtClp(data.totalMes) : '') + '</div>' +
        aguaLine;
    } else if (data.type === 'floor') {
      html =
        '<strong>' + escapeHtml(data.nombre) + '</strong>' +
        '<div>' + escapeHtml(data.codigoCorto) + (data.torre ? ' · ' + escapeHtml(data.torre) : '') + '</div>' +
        '<div class="tt-meta">' + escapeHtml(data.breakdown || '') + ' · ' + data.planosCount + ' planos</div>';
    } else if (data.type === 'elevator') {
      html =
        '<strong>🛗 ' + escapeHtml(data.label) + '</strong>' +
        '<div class="tt-meta">Recorrido activo: ' + escapeHtml(data.stops) + '</div>';
    } else if (data.type === 'mep') {
      html =
        '<strong>' + escapeHtml(data.title) + '</strong>' +
        '<div>' + escapeHtml(data.subtitle) + '</div>' +
        '<div class="tt-meta">' + escapeHtml(data.detail) + '</div>';
    } else if (data.type === 'equipment') {
      html =
        '<strong>' + escapeHtml(data.nombre) + '</strong>' +
        '<div>' + escapeHtml(data.empresa || 'Equipo edificio') + '</div>' +
        '<div class="tt-meta">Estado: ' + escapeHtml(data.estado) + '</div>';
    }

    if (!html) {
      tooltipEl.classList.add('hidden');
      return;
    }

    tooltipEl.innerHTML = html;
    tooltipEl.classList.remove('hidden');
    var left = Math.min(rect.width - 230, Math.max(10, clientX - rect.left + 14));
    var top = Math.max(10, clientY - rect.top - 12);
    tooltipEl.style.left = left + 'px';
    tooltipEl.style.top = top + 'px';
  }

  function bindInteractions(domEl) {
    domEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    domEl.addEventListener('pointerdown', function (e) {
      if (tourTimer) {
        stopTour(true);
      }
      camState.dragging = true;
      camState.panning = e.button === 2 || e.shiftKey;
      camState.startX = e.clientX;
      camState.startY = e.clientY;
      camState.lastX = e.clientX;
      camState.lastY = e.clientY;
      camState.movedDist = 0;
      domEl.style.cursor = 'grabbing';
      if (domEl.setPointerCapture) {
        try { domEl.setPointerCapture(e.pointerId); } catch (err) {}
      }
    });

    domEl.addEventListener('pointermove', function (e) {
      if (camState.dragging) {
        var dx = e.clientX - camState.lastX;
        var dy = e.clientY - camState.lastY;
        camState.movedDist += Math.hypot(dx, dy);
        camState.lastX = e.clientX;
        camState.lastY = e.clientY;

        if (camState.panning) {
          camState.targetY = Math.max(-10, Math.min(38, camState.targetY + dy * 0.045));
        } else {
          camState.azimuth -= dx * 0.008;
          camState.polar = Math.max(0.20, Math.min(Math.PI / 2 - 0.03, camState.polar - dy * 0.006));
        }
        updateCameraTransform();
      } else {
        handlePointerHover(e.clientX, e.clientY);
      }
    });

    domEl.addEventListener('pointerup', function (e) {
      var wasClick = camState.dragging && camState.movedDist < 6;
      camState.dragging = false;
      camState.panning = false;
      domEl.style.cursor = 'grab';
      if (wasClick) {
        handlePointerHover(e.clientX, e.clientY);
        if (hoveredHit) {
          if (hoveredHit.type === 'unit' && typeof callbacks.onSelectUnit === 'function') {
            callbacks.onSelectUnit(hoveredHit.nivel, hoveredHit.unitCode);
          } else if (hoveredHit.type === 'floor' && typeof callbacks.onSelectLevel === 'function') {
            callbacks.onSelectLevel(hoveredHit.nivel);
          }
        }
      }
    });

    domEl.addEventListener('pointerleave', function () {
      camState.dragging = false;
      if (tooltipEl) tooltipEl.classList.add('hidden');
    });

    domEl.addEventListener('wheel', function (e) {
      e.preventDefault();
      camState.radius = Math.max(11, Math.min(105, camState.radius + (e.deltaY > 0 ? 2.5 : -2.5)));
      updateCameraTransform();
    }, { passive: false });
  }

  function init(containerEl, cbs) {
    if (!containerEl || !window.THREE) return false;
    if (initialized && container === containerEl) return true;

    container = containerEl;
    tooltipEl = containerEl.parentElement ? containerEl.parentElement.querySelector('#building-3d-tooltip') : null;
    hudEl = containerEl.parentElement ? containerEl.parentElement.querySelector('#building-3d-hud') : null;
    if (cbs) callbacks = cbs;

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (err) {
      return false;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(300, containerEl.clientWidth), Math.max(440, containerEl.clientHeight));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (THREE.ACESFilmicToneMapping) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
    }

    containerEl.innerHTML = '';
    containerEl.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';

    renderer.domElement.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      contextLost = true;
    });
    renderer.domElement.addEventListener('webglcontextrestored', function () {
      contextLost = false;
      if (lastPayload) rebuildScene(lastPayload);
      if (isActive && !rafId) animateLoop();
    });

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x091912, 0.0075);

    var w = Math.max(300, containerEl.clientWidth);
    var h = Math.max(440, containerEl.clientHeight);
    camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 300);

    var hemi = new THREE.HemisphereLight(0xecfdf5, 0x091912, 0.85);
    scene.add(hemi);

    var keyLight = new THREE.DirectionalLight(0xfffbeb, 0.90);
    keyLight.position.set(24, 42, 28);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 120;
    keyLight.shadow.camera.left = -30;
    keyLight.shadow.camera.right = 30;
    keyLight.shadow.camera.top = 30;
    keyLight.shadow.camera.bottom = -20;
    scene.add(keyLight);

    var rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    rimLight.position.set(-26, 20, -24);
    scene.add(rimLight);

    rootGroup = new THREE.Group();
    scene.add(rootGroup);

    bindInteractions(renderer.domElement);

    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(function () { resize(); });
      resizeObserver.observe(containerEl);
    }

    initialized = true;
    isActive = true;
    updateCameraTransform();
    animateLoop();
    return true;
  }

  function resize() {
    if (!initialized || !container || !renderer || !camera) return;
    var w = container.clientWidth;
    var h = container.clientHeight;
    if (w < 40 || h < 40) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  function update(payload) {
    if (!initialized) return;
    if (typeof payload.explodeFactor === 'number') {
      targetExplodeFactor = Math.max(0, Math.min(1, payload.explodeFactor));
      explodeFactor = targetExplodeFactor;
    }
    if (typeof payload.autoRotate === 'boolean') {
      camState.autoRotate = payload.autoRotate;
    }
    if (typeof payload.showSite === 'boolean') {
      camState.showSite = payload.showSite;
    }
    if (typeof payload.showMep === 'boolean') {
      camState.showMep = payload.showMep;
    }
    rebuildScene(payload);
    resize();
    if (isActive && !rafId) animateLoop();
  }

  function setExplode(factor) {
    targetExplodeFactor = Math.max(0, Math.min(1, Number(factor) || 0));
    if (isActive && !rafId) animateLoop();
  }

  function setAutoRotate(enabled) {
    camState.autoRotate = !!enabled;
  }

  function setShowSite(enabled) {
    camState.showSite = !!enabled;
    if (siteGroup) siteGroup.visible = camState.showSite;
  }

  function setShowMep(enabled) {
    camState.showMep = !!enabled;
    if (mepGroup) mepGroup.visible = camState.showMep;
    mepFloorGroups.forEach(function (g) { g.visible = camState.showMep; });
  }

  function setCameraPreset(preset) {
    if (preset === 'front') {
      camState.azimuth = 0.02;
      camState.polar = 1.28;
    } else if (preset === 'top') {
      camState.azimuth = 0.01;
      camState.polar = 0.24;
    } else {
      camState.azimuth = 0.64;
      camState.polar = 1.02;
    }
    if (preset === 'reset' && lastPayload) {
      lastSceneSignature = '';
      rebuildScene(lastPayload);
    } else {
      updateCameraTransform();
    }
  }

  function setActive(active) {
    isActive = !!active;
    if (isActive && initialized) {
      resize();
      if (!rafId) animateLoop();
    } else if (!isActive && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function stopTour(notifyCaller) {
    if (tourTimer) {
      clearInterval(tourTimer);
      tourTimer = null;
    }
    camState.autoRotate = false;
    var cb = tourOnStage;
    tourOnStage = null;
    if (notifyCaller && typeof cb === 'function') {
      cb(null);
    }
  }

  function startTour(onStageChange) {
    stopTour(false);
    var hasAgua = !!(lastPayload && lastPayload.medMap && Object.keys(lastPayload.medMap).length > 0);
    var stages = [
      { id: 'intro', label: '1/4 · Arquitectura y Entorno', preset: 'iso', explode: 0, layer: 'unidades', showSite: true, showMep: false },
      { id: 'mep', label: '2/4 · Corte MEP y Seguridad', preset: 'front', explode: 0.40, layer: 'equipos', showSite: true, showMep: true },
      { id: 'mora', label: '3/4 · Morosidad por Unidad', preset: 'iso', explode: 0.26, layer: 'morosidad', showSite: false, showMep: false },
      hasAgua
        ? { id: 'agua', label: '4/4 · Mapa Térmico Agua Caldera', preset: 'iso', explode: 0.34, layer: 'agua', showSite: false, showMep: true }
        : { id: 'gc', label: '4/4 · Distribución Gasto Común', preset: 'iso', explode: 0.34, layer: 'gc', showSite: false, showMep: true },
    ];
    tourStageIdx = 0;
    tourOnStage = typeof onStageChange === 'function' ? onStageChange : null;

    var applyStage = function () {
      var st = stages[tourStageIdx % stages.length];
      setCameraPreset(st.preset);
      setExplode(st.explode);
      setShowSite(st.showSite);
      setShowMep(st.showMep);
      setAutoRotate(true);
      if (typeof tourOnStage === 'function') {
        tourOnStage(st);
      }
      updateHud('🎬 Tour 3D · ' + st.label);
      tourStageIdx = (tourStageIdx + 1) % stages.length;
    };

    applyStage();
    tourTimer = setInterval(applyStage, 4800);
  }

  function dispose() {
    stopTour(false);
    setActive(false);
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    if (rootGroup) disposeGroup(rootGroup);
    if (renderer) renderer.dispose();
    initialized = false;
    renderer = null;
    scene = null;
    camera = null;
    rootGroup = null;
    siteGroup = null;
    mepGroup = null;
    mepFloorGroups = [];
  }

  window.GcoBuilding3D = {
    init: init,
    update: update,
    setExplode: setExplode,
    setAutoRotate: setAutoRotate,
    setShowSite: setShowSite,
    setShowMep: setShowMep,
    setCameraPreset: setCameraPreset,
    startTour: startTour,
    stopTour: stopTour,
    resize: resize,
    setActive: setActive,
    dispose: dispose,
  };
})();
