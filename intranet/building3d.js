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
  var resizeObserver = null;
  var rafId = 0;
  var isActive = false;
  var initialized = false;
  var contextLost = false;

  // Camera spherical orbit state
  var camState = {
    azimuth: 0.62,
    polar: 1.04,
    radius: 34,
    targetY: 5,
    targetX: 0,
    autoRotate: false,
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
  var hoveredHit = null;
  var explodeFactor = 0;
  var targetExplodeFactor = 0;
  var lastPayload = null;
  var lastSceneSignature = '';
  var clockStart = Date.now();

  var BASE_GAP = 1.72;
  var EXPLODE_EXTRA_GAP = 1.95;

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

  function planMatchesNivel(planoNivel, targetNivel) {
    var pn = String(planoNivel || '').trim();
    var tn = String(targetNivel || '').trim();
    if (!pn || !tn) return false;
    if (pn === tn) return true;
    if (pn.indexOf(',') !== -1) {
      return pn.split(',').map(function (s) { return s.trim(); }).indexOf(tn) !== -1;
    }
    if (pn === '2-6' && /^\d+$/.test(tn) && Number(tn) >= 2 && Number(tn) <= 6) return true;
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

    if (full.indexOf('cubierta') !== -1 || full.indexOf('azotea') !== -1 || full.indexOf('techo') !== -1) {
      return 90;
    }

    // Subterranean ONLY when nivel starts with "-" or explicit subterranean keyword
    var leadingNeg = raw.match(/^\s*-\s*(\d+)/);
    if (leadingNeg) return -Math.abs(Number(leadingNeg[1]));

    var subKeyword = full.match(/(?:subterr[a-z]*|zocalo|sotano)\s*(\d+)/);
    if (subKeyword) return -Math.abs(Number(subKeyword[1]));

    // Positive floors like "A-10", "B-9", "1", "Piso 4"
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

  function getUnitColor(u, fu, h, activeLayer, maxGc) {
    var kind = classifyUnitKind(u);
    if (activeLayer === 'morosidad') {
      if (kind === 'bodega') return 0x475569;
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
      if (kind === 'bodega') return 0x3b382a;
      if (kind === 'estac') return 0x1f2d36;
      return 0x1e4856;
    }
    if (activeLayer === 'equipos') {
      if (kind === 'estac') return 0x1f2937;
      return 0x233b31;
    }
    if (kind === 'office') return 0x38bdf8;
    if (kind === 'bodega') return 0xd97706;
    if (kind === 'estac') return 0x475569;
    return 0xd6bfa2; // Warm architectural facade tone for residential units
  }

  function createBlueprintTexture(codeTxt, stats, hasPlanos, activeLayer, shaftCount, isSelected) {
    var canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = activeLayer === 'planos' && hasPlanos ? '#0c3034' : '#12281f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Fine architectural grid
    ctx.strokeStyle = activeLayer === 'planos' && hasPlanos
      ? 'rgba(56, 189, 248, 0.22)'
      : 'rgba(124, 224, 137, 0.10)';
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

    // Perimeter wall border
    ctx.strokeStyle = isSelected ? '#7ce089' : (hasPlanos && activeLayer === 'planos' ? '#38bdf8' : 'rgba(226, 232, 240, 0.32)');
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

    // Central protected corridor line ("PASILLO PROTEGIDO")
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fillRect(36, canvas.height / 2 - 34, canvas.width - 72, 68);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.setLineDash([12, 8]);
    ctx.lineWidth = 2;
    ctx.strokeRect(36, canvas.height / 2 - 34, canvas.width - 72, 68);
    ctx.setLineDash([]);

    // Architectural elevator shaft boxes in central lobby
    var sCount = Math.max(1, shaftCount || 1);
    var boxW = sCount >= 2 ? 44 : 56;
    var totalW = sCount * boxW + (sCount - 1) * 14;
    var startBx = canvas.width / 2 - totalW / 2;
    for (var s = 0; s < sCount; s++) {
      var bx = startBx + s * (boxW + 14);
      var by = canvas.height / 2 - 24;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.fillRect(bx, by, boxW, 48);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, boxW, 48);
      // Architectural "X" elevator shaft symbol
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + boxW, by + 48);
      ctx.moveTo(bx + boxW, by);
      ctx.lineTo(bx, by + 48);
      ctx.stroke();
    }

    // Corner floor badge
    ctx.fillStyle = 'rgba(7, 17, 13, 0.88)';
    ctx.fillRect(28, canvas.height - 82, 260, 52);
    ctx.strokeStyle = isSelected ? '#7ce089' : (hasPlanos ? '#38bdf8' : '#7ce089');
    ctx.lineWidth = 2.5;
    ctx.strokeRect(28, canvas.height - 82, 260, 52);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px Plus Jakarta Sans, Inter, sans-serif';
    ctx.fillText(String(codeTxt || '').slice(0, 16), 44, canvas.height - 47);

    // Bottom right summary badge
    ctx.fillStyle = 'rgba(7, 17, 13, 0.84)';
    ctx.fillRect(canvas.width - 310, canvas.height - 82, 282, 52);
    ctx.strokeStyle = hasPlanos ? 'rgba(56, 189, 248, 0.7)' : 'rgba(148, 163, 184, 0.4)';
    ctx.strokeRect(canvas.width - 310, canvas.height - 82, 282, 52);
    ctx.fillStyle = hasPlanos ? '#38bdf8' : '#cbd5e1';
    ctx.font = 'bold 20px Inter, sans-serif';
    ctx.fillText(formatBreakdownText(stats).slice(0, 24), canvas.width - 294, canvas.height - 49);

    var tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  function createTextSprite(text, accentHex) {
    var canvas = document.createElement('canvas');
    canvas.width = 380;
    canvas.height = 84;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(8, 22, 16, 0.92)';
    roundRect(ctx, 8, 10, canvas.width - 16, canvas.height - 20, 18);
    ctx.fill();

    ctx.strokeStyle = accentHex || '#7ce089';
    ctx.lineWidth = 3.5;
    roundRect(ctx, 8, 10, canvas.width - 16, canvas.height - 20, 18);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px Plus Jakarta Sans, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text || '').slice(0, 24), canvas.width / 2, canvas.height / 2);

    var tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    var sprite = new THREE.Sprite(mat);
    sprite.scale.set(6.2, 1.38, 1);
    sprite.renderOrder = 25;
    return sprite;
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

  function layoutUnitsArchitectural(units, slabW, slabD, isMontemare, rank, isExterior) {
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

    if (isExterior) {
      // Spread parking stalls along front/side lanes and bodegas along rear border on y=0 courtyard
      var pCount = estacs.length;
      for (var pe = 0; pe < pCount; pe++) {
        var col = pe % 6;
        var row = Math.floor(pe / 6);
        placements.push({
          unit: estacs[pe],
          kind: 'estac',
          x: -9.5 + col * 2.2,
          z: 5.4 + row * 2.3,
          w: 1.65,
          d: 1.15,
          facing: 1,
        });
      }
      var bCount = bods.length;
      for (var pb = 0; pb < bCount; pb++) {
        var bCol = pb % 6;
        var bRow = Math.floor(pb / 6);
        placements.push({
          unit: bods[pb],
          kind: 'bodega',
          x: 3.8 + bCol * 1.35,
          z: 5.4 + bRow * 1.8,
          w: 1.1,
          d: 1.15,
          facing: 1,
        });
      }
      return placements;
    }

    // Montemare Piso -1 / -2: 5 north coastal apts + 13 rear bodegas against retaining slope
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
          d: 2.15,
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

    // Montemare Piso 1: U-shape (5 north + 2 side wings + 8 parking + 2 bodegas)
    if (isMontemare && rank === 1 && (estacs.length > 0 || bods.length > 0)) {
      var northCnt = Math.min(5, habs.length);
      var w1 = Math.min(2.3, (slabW - 2.2) / Math.max(1, northCnt) - 0.28);
      for (var k = 0; k < northCnt; k++) {
        placements.push({
          unit: habs[k],
          kind: classifyUnitKind(habs[k]),
          x: -((northCnt - 1) * (w1 + 0.28)) / 2 + k * (w1 + 0.28),
          z: -slabD * 0.25,
          w: w1,
          d: 1.95,
          facing: -1,
        });
      }
      for (var sIdx = northCnt; sIdx < habs.length; sIdx++) {
        var isLeft = (sIdx - northCnt) % 2 === 0;
        placements.push({
          unit: habs[sIdx],
          kind: classifyUnitKind(habs[sIdx]),
          x: isLeft ? (-slabW / 2 + 1.4) : (slabW / 2 - 1.4),
          z: slabD * 0.22,
          w: 2.1,
          d: 1.75,
          facing: 1,
        });
      }
      // Interior parking bays inside P1 courtyard
      var eLen = estacs.length;
      for (var eIdx = 0; eIdx < eLen; eIdx++) {
        var eCol = eIdx % 4;
        var eRow = Math.floor(eIdx / 4);
        placements.push({
          unit: estacs[eIdx],
          kind: 'estac',
          x: -2.7 + eCol * 1.8,
          z: 0.75 + eRow * 1.45,
          w: 1.35,
          d: 0.95,
          facing: 1,
        });
      }
      bods.forEach(function (bd, bIdx) {
        placements.push({
          unit: bd,
          kind: 'bodega',
          x: bIdx === 0 ? -slabW / 2 + 3.2 : slabW / 2 - 3.2,
          z: slabD * 0.30,
          w: 0.95,
          d: 0.95,
          facing: 1,
        });
      });
      return placements;
    }

    // Generic / Montemare P2-P6 / Montemare P-3 / Anibal Pinto double-loaded architectural wing:
    // Top (north) & bottom (south) rows separated by central corridor & elevator shaft core
    if (habs.length > 0) {
      var topRowCount = Math.ceil(habs.length / 2);
      var botRowCount = habs.length - topRowCount;
      var maxRowLen = Math.max(topRowCount, botRowCount, 2);
      var unitW = Math.min(2.65, (slabW - 2.1) / maxRowLen - 0.28);
      var unitD = Math.min(1.95, slabD * 0.31);

      // Leave slightly wider center opening for the protected corridor / elevator hall
      var computeRowX = function (idx, total) {
        if (total <= 1) return 0;
        var usable = slabW - 1.8;
        var step = usable / total;
        var rawX = -usable / 2 + step * (idx + 0.5);
        // Nudge slightly outward from elevator shaft center if too close
        if (Math.abs(rawX) < 0.75) {
          rawX += rawX >= 0 ? 0.45 : -0.45;
        }
        return rawX;
      };

      for (var ti = 0; ti < topRowCount; ti++) {
        placements.push({
          unit: habs[ti],
          kind: classifyUnitKind(habs[ti]),
          x: computeRowX(ti, topRowCount),
          z: -(slabD * 0.24),
          w: unitW,
          d: unitD,
          facing: -1,
        });
      }
      for (var bi = 0; bi < botRowCount; bi++) {
        placements.push({
          unit: habs[topRowCount + bi],
          kind: classifyUnitKind(habs[topRowCount + bi]),
          x: computeRowX(bi, botRowCount),
          z: slabD * 0.24,
          w: unitW,
          d: unitD,
          facing: 1,
        });
      }
    }

    // Remaining bodegas & parking bays on technical/subterranean slabs (like MM P-3)
    if (bods.length > 0) {
      var bCols = Math.min(12, bods.length);
      var bUnitW = Math.min(1.05, (slabW - 1.8) / bCols - 0.14);
      for (var bi2 = 0; bi2 < bods.length; bi2++) {
        var r2 = Math.floor(bi2 / bCols);
        var c2 = bi2 % bCols;
        placements.push({
          unit: bods[bi2],
          kind: 'bodega',
          x: -((bCols - 1) * (bUnitW + 0.14)) / 2 + c2 * (bUnitW + 0.14),
          z: habs.length > 0 ? (slabD * 0.41) : (-slabD * 0.24 + r2 * 1.35),
          w: bUnitW,
          d: 1.05,
          facing: -1,
        });
      }
    }
    if (estacs.length > 0) {
      var eCols = Math.min(6, estacs.length);
      var eUnitW = Math.min(1.75, (slabW - 2.0) / eCols - 0.22);
      for (var ei2 = 0; ei2 < estacs.length; ei2++) {
        var er2 = Math.floor(ei2 / eCols);
        var ec2 = ei2 % eCols;
        placements.push({
          unit: estacs[ei2],
          kind: 'estac',
          x: -((eCols - 1) * (eUnitW + 0.22)) / 2 + ec2 * (eUnitW + 0.22),
          z: habs.length > 0 ? (-slabD * 0.41) : (slabD * 0.12 + er2 * 1.45),
          w: eUnitW,
          d: 1.15,
          facing: 1,
        });
      }
    }

    return placements;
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

    var niveles = (payload && payload.nivelesVisibles) || [];
    if (niveles.length === 0) {
      updateHud('');
      return;
    }

    var buildingId = norm(payload.edificioId);
    var buildingName = norm(payload.nombre);
    var isAnibal = buildingId.indexOf('ap-') !== -1 || buildingName.indexOf('anibal') !== -1;
    var isMontemare = buildingId.indexOf('sc-') !== -1 || buildingName.indexOf('montemare') !== -1;

    var selectedLevel = payload.selectedLevel || '';
    var activeLayer = payload.activeLayer || 'unidades';
    var finMap = payload.finMap || {};
    var activePer = payload.activePer || '';
    var planosAll = payload.planosAll || [];
    var equiposAll = payload.equiposAll || [];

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

    // Separate structural towers vs exterior site levels ("EXT" / Areas Comunes)
    var structuralTowers = [];
    niveles.forEach(function (nv) {
      if (!isExteriorLevel(nv) && nv.torre && structuralTowers.indexOf(nv.torre) === -1) {
        structuralTowers.push(nv.torre);
      }
    });
    var multiTower = structuralTowers.length >= 2 && (!payload.selectedTower || payload.selectedTower === 'ALL');

    var rankedItems = niveles.map(function (nv, idx) {
      var ext = isExteriorLevel(nv);
      return {
        nv: nv,
        ext: ext,
        rank: parseFloorRank(nv, idx),
        torre: nv.torre || '',
      };
    });

    var minRank = Infinity;
    var maxRank = -Infinity;
    var totalHabs = 0;
    rankedItems.forEach(function (it) {
      if (!it.ext) {
        if (it.rank < minRank) minRank = it.rank;
        if (it.rank > maxRank) maxRank = it.rank;
      }
      var st = summarizeUnits(it.nv.unidades || []);
      totalHabs += st.apt + st.office;
    });
    if (!isFinite(minRank)) minRank = 1;
    if (!isFinite(maxRank)) maxRank = 1;

    // Ground site plane & subtle perimeter lot
    var groundW = multiTower ? 38 : 24;
    var groundD = multiTower ? 22 : 18;
    var gridHelper = new THREE.GridHelper(groundW, multiTower ? 28 : 18, 0x3b8a64, 0x163829);
    gridHelper.position.y = -0.02;
    rootGroup.add(gridHelper);

    var groundPlateGeo = new THREE.PlaneGeometry(groundW, groundD);
    var groundPlateMat = new THREE.MeshStandardMaterial({
      color: 0x0a2117,
      roughness: 0.92,
      metalness: 0.05,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    var groundPlate = new THREE.Mesh(groundPlateGeo, groundPlateMat);
    groundPlate.rotation.x = -Math.PI / 2;
    groundPlate.position.y = -0.04;
    groundPlate.receiveShadow = true;
    rootGroup.add(groundPlate);

    // Street indicator strip along south front (Calle Aníbal Pinto / Calle Castellón)
    var streetGeo = new THREE.PlaneGeometry(groundW, 1.9);
    var streetMat = new THREE.MeshBasicMaterial({
      color: 0x111f26,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    var streetMesh = new THREE.Mesh(streetGeo, streetMat);
    streetMesh.rotation.x = -Math.PI / 2;
    streetMesh.position.set(0, -0.01, groundD / 2 - 1.2);
    rootGroup.add(streetMesh);

    // Hillside sloped wall cue for Montemare subterranean levels
    if (isMontemare && minRank < 0) {
      var hillGeo = new THREE.BoxGeometry(16.6, Math.abs(minRank) * BASE_GAP + 0.5, 0.35);
      var hillMat = new THREE.MeshStandardMaterial({
        color: 0x1a3629,
        roughness: 0.9,
        transparent: true,
        opacity: 0.36,
      });
      var hillWall = new THREE.Mesh(hillGeo, hillMat);
      hillWall.position.set(0, (minRank * BASE_GAP) / 2 - 0.35, 3.6);
      rootGroup.add(hillWall);
    }

    // Map tower X spacing
    var towerPositions = {};
    if (multiTower) {
      var spacing = 16.8;
      var startX = -((structuralTowers.length - 1) * spacing) / 2;
      structuralTowers.forEach(function (t, i) {
        towerPositions[t] = startX + i * spacing;
      });
    }

    // Track tower bounds to build continuous shafts, rooftops & animated elevators
    var towerStats = {};
    var slabWidthDefault = multiTower || isAnibal ? 14.4 : 13.8;
    var slabDepthDefault = multiTower || isAnibal ? 5.6 : 5.8;

    rankedItems.forEach(function (item) {
      var nv = item.nv;
      var units = nv.unidades || [];
      var stats = summarizeUnits(units);
      var levelPlanos = planosAll.filter(function (p) { return planMatchesNivel(p.nivel, nv.nivel); });
      var hasPlanos = levelPlanos.length > 0;
      var isSelected = String(nv.nivel) === String(selectedLevel);
      var isSub = !item.ext && item.rank < 0;

      // Exterior courtyard level ("EXT" on Aníbal Pinto)
      if (item.ext) {
        var extGroup = new THREE.Group();
        extGroup.position.set(0, 0.03, 0);

        var padGeo = new THREE.BoxGeometry(multiTower ? 34.4 : 18, 0.14, 15.5);
        var padMat = new THREE.MeshStandardMaterial({
          color: isSelected ? 0x164431 : 0x0f271d,
          roughness: 0.85,
          transparent: true,
          opacity: 0.72,
        });
        var padMesh = new THREE.Mesh(padGeo, padMat);
        padMesh.receiveShadow = true;
        padMesh.userData = {
          type: 'floor',
          nivel: String(nv.nivel),
          codigoCorto: nv.codigoCorto || 'Nivel 1 · Ext.',
          nombre: nv.nombre || 'Emplazamiento y Áreas Comunes',
          uso: nv.uso || '',
          torre: nv.torre || '',
          breakdown: formatBreakdownText(stats),
          planosCount: levelPlanos.length,
        };
        extGroup.add(padMesh);
        interactiveMeshes.push(padMesh);

        var padEdges = new THREE.LineSegments(
          new THREE.EdgesGeometry(padGeo),
          new THREE.LineBasicMaterial({ color: isSelected ? 0x7ce089 : 0x2b5e47, transparent: true, opacity: 0.7 })
        );
        extGroup.add(padEdges);

        // Architectural Quincho / Terraza Panorámica pavilion behind Torre A (Planta de conjunto 2º nivel.jpg)
        if (isAnibal) {
          var qx = multiTower ? (towerPositions[structuralTowers[0]] || -8.4) : -4.2;
          var qGeo = new THREE.BoxGeometry(5.6, 0.95, 2.2);
          var qMat = new THREE.MeshStandardMaterial({ color: 0x1f5f47, roughness: 0.55, metalness: 0.15 });
          var qMesh = new THREE.Mesh(qGeo, qMat);
          qMesh.position.set(qx, 0.52, -5.2);
          qMesh.castShadow = true;
          extGroup.add(qMesh);

          var qRoofGeo = new THREE.BoxGeometry(6.0, 0.14, 2.5);
          var qRoofMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.35 });
          var qRoof = new THREE.Mesh(qRoofGeo, qRoofMat);
          qRoof.position.set(qx, 1.05, -5.2);
          extGroup.add(qRoof);
        }

        // Exterior parking bays and bodegas on street plane
        var extPlacements = layoutUnitsArchitectural(units, 34, 15, false, 0, true);
        extPlacements.forEach(function (pl) {
          var fu = finMap[extractUnitFinKey(pl.unit.codigo)];
          var h = (fu && fu.historial && activePer) ? fu.historial[activePer] : null;
          var col = getUnitColor(pl.unit, fu, h, activeLayer, maxGc);
          var uH = pl.kind === 'estac' ? 0.08 : 0.48;
          var uGeo = new THREE.BoxGeometry(pl.w, uH, pl.d);
          var uMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.72, metalness: 0.12 });
          var uMesh = new THREE.Mesh(uGeo, uMat);
          uMesh.position.set(pl.x, uH / 2 + 0.09, pl.z);
          uMesh.userData = {
            type: 'unit',
            nivel: String(nv.nivel),
            unitCode: String(pl.unit.codigo || ''),
            destino: pl.unit.destino || 'Área Común',
            m2: pl.unit.m2 || '',
            hasFin: !!fu,
            mora: h ? hVal(h, 'mesesMora', 'mm') : null,
            saldo: h ? hVal(h, 'saldoPendiente', 'sp') : null,
            totalMes: h ? hVal(h, 'totalMes', 'tm') : null,
          };
          extGroup.add(uMesh);
          interactiveMeshes.push(uMesh);
        });

        rootGroup.add(extGroup);
        floorRecords.push({
          group: extGroup,
          rank: 0,
          nivel: String(nv.nivel),
          isExterior: true,
          baseTargetZ: 0,
        });
        return;
      }

      // Structural building floor
      var tName = item.torre || '__SINGLE__';
      var xOffset = multiTower ? (towerPositions[tName] || 0) : 0;
      var slabW = slabWidthDefault;
      var slabD = slabDepthDefault;
      var slabH = 0.24;

      var shaftCountForTower = isMontemare ? 1 : (isAnibal ? 2 : 1);
      if (!isAnibal && !isMontemare && equiposAll.filter(function (e) { return norm(e.nombre).indexOf('ascensor') !== -1; }).length >= 2) {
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

      var slabSideHex = isSelected ? 0x205d42 : (isSub ? 0x1a2b34 : 0xcbd5e1);
      var sideMat = new THREE.MeshStandardMaterial({
        color: slabSideHex,
        roughness: 0.68,
        metalness: 0.14,
        transparent: isSub,
        opacity: isSub ? 0.86 : 0.98,
        emissive: isSelected ? 0x12472f : 0x000000,
        emissiveIntensity: isSelected ? 0.45 : 0,
      });
      var topMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.78,
        metalness: 0.08,
        emissive: isSelected ? 0x0c3422 : (activeLayer === 'planos' && hasPlanos ? 0x093b3f : 0x000000),
        emissiveIntensity: isSelected || (activeLayer === 'planos' && hasPlanos) ? 0.42 : 0,
      });

      var slabGeo = new THREE.BoxGeometry(slabW, slabH, slabD);
      var slabMesh = new THREE.Mesh(slabGeo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
      slabMesh.castShadow = !isSub;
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

      var edgeColor = isSelected ? 0x7ce089 : (activeLayer === 'planos' && hasPlanos ? 0x38bdf8 : 0x475569);
      var slabEdge = new THREE.LineSegments(
        new THREE.EdgesGeometry(slabGeo),
        new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: isSelected ? 1 : 0.55 })
      );
      floorGroup.add(slabEdge);

      // Architectural structural facade pilasters (SOA + Fluxá & Haas white vertical ribs)
      var pillarCoords = [
        [-slabW / 2 + 0.14, -slabD / 2 + 0.14],
        [slabW / 2 - 0.14, -slabD / 2 + 0.14],
        [-slabW / 2 + 0.14, slabD / 2 - 0.14],
        [slabW / 2 - 0.14, slabD / 2 - 0.14],
        [-1.35, slabD / 2 - 0.14],
        [1.35, slabD / 2 - 0.14],
      ];
      var pilGeo = new THREE.BoxGeometry(0.22, BASE_GAP - 0.15, 0.22);
      var pilMat = new THREE.MeshStandardMaterial({
        color: isSelected ? 0x7ce089 : 0xe2e8f0,
        roughness: 0.45,
        metalness: 0.15,
      });
      pillarCoords.forEach(function (pt) {
        var pil = new THREE.Mesh(pilGeo, pilMat);
        pil.position.set(pt[0], BASE_GAP / 2, pt[1]);
        floorGroup.add(pil);
      });

      // Architectural placement of every unit on this floor
      var placements = layoutUnitsArchitectural(units, slabW, slabD, isMontemare, item.rank, false);
      placements.forEach(function (pl) {
        var fu = finMap[extractUnitFinKey(pl.unit.codigo)];
        var h = (fu && fu.historial && activePer) ? fu.historial[activePer] : null;
        var col = getUnitColor(pl.unit, fu, h, activeLayer, maxGc);

        var isHab = pl.kind === 'apt' || pl.kind === 'office';
        var uH = isHab ? 1.06 : (pl.kind === 'bodega' ? 0.44 : 0.06);
        var uGeo = new THREE.BoxGeometry(pl.w, uH, pl.d);
        var uMat = new THREE.MeshStandardMaterial({
          color: col,
          roughness: isHab ? 0.42 : 0.72,
          metalness: isHab ? 0.16 : 0.1,
          transparent: isSub,
          opacity: isSub ? 0.84 : 0.96,
          emissive: (activeLayer === 'morosidad' && h && hVal(h, 'mesesMora', 'mm') >= 3) ? 0x5c0b0b : 0x000000,
          emissiveIntensity: 0.48,
        });
        var uMesh = new THREE.Mesh(uGeo, uMat);
        uMesh.position.set(pl.x, slabH / 2 + uH / 2 + 0.02, pl.z);
        uMesh.castShadow = isHab && !isSub;
        uMesh.receiveShadow = true;

        var moraNum = h ? hVal(h, 'mesesMora', 'mm') : null;
        var saldoNum = h ? hVal(h, 'saldoPendiente', 'sp') : null;
        var totalMesNum = h ? hVal(h, 'totalMes', 'tm') : null;

        uMesh.userData = {
          type: 'unit',
          nivel: String(nv.nivel),
          unitCode: String(pl.unit.codigo || ''),
          destino: pl.unit.destino || 'Depto',
          m2: pl.unit.m2 || '',
          prorrateoPct: pl.unit.prorrateoPct || '',
          hasFin: !!fu,
          mora: moraNum,
          saldo: saldoNum,
          totalMes: totalMesNum,
        };
        floorGroup.add(uMesh);
        interactiveMeshes.push(uMesh);

        // Add exterior window band & cantilevered balcony + glass railing for apartments/offices
        if (isHab) {
          var winGeo = new THREE.BoxGeometry(pl.w * 0.78, 0.44, pl.d + 0.04);
          var winMat = new THREE.MeshStandardMaterial({
            color: pl.kind === 'office' ? 0x0ea5e9 : 0x1e293b,
            roughness: 0.15,
            metalness: 0.72,
          });
          var winBand = new THREE.Mesh(winGeo, winMat);
          winBand.position.set(pl.x, slabH / 2 + uH * 0.62, pl.z);
          floorGroup.add(winBand);

          var balcZ = pl.z + pl.facing * (pl.d / 2 + 0.19);
          var balcGeo = new THREE.BoxGeometry(pl.w * 0.72, 0.08, 0.34);
          var balcMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 });
          var balcSlab = new THREE.Mesh(balcGeo, balcMat);
          balcSlab.position.set(pl.x, slabH / 2 + 0.06, balcZ);
          floorGroup.add(balcSlab);

          var railGeo = new THREE.BoxGeometry(pl.w * 0.72, 0.24, 0.04);
          var railMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.42,
            roughness: 0.15,
            metalness: 0.5,
          });
          var railMesh = new THREE.Mesh(railGeo, railMat);
          railMesh.position.set(pl.x, slabH / 2 + 0.22, balcZ + pl.facing * 0.15);
          floorGroup.add(railMesh);
        }
      });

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

    // Build rooftop penthouses/parapets, tower labels, and LIVE ANIMATED ELEVATORS per tower
    var totalElevators = 0;
    Object.keys(towerStats).forEach(function (tKey, tIdx) {
      var ts = towerStats[tKey];

      // Roof cornice / parapet cap slab on top floor
      var roofGroup = new THREE.Group();
      roofGroup.position.x = ts.x;
      var parapetGeo = new THREE.BoxGeometry(slabWidthDefault + 0.35, 0.22, slabDepthDefault + 0.35);
      var parapetMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.2 });
      var parapetMesh = new THREE.Mesh(parapetGeo, parapetMat);
      roofGroup.add(parapetMesh);

      var roofDeckGeo = new THREE.BoxGeometry(slabWidthDefault - 0.15, 0.14, slabDepthDefault - 0.15);
      var roofDeckMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
      var roofDeck = new THREE.Mesh(roofDeckGeo, roofDeckMat);
      roofDeck.position.y = 0.08;
      roofGroup.add(roofDeck);

      // Rooftop elevator machine penthouse
      var machW = ts.shaftCount >= 2 ? 2.5 : 1.5;
      var machGeo = new THREE.BoxGeometry(machW, 0.95, 1.7);
      var machMat = new THREE.MeshStandardMaterial({ color: 0xd6bfa2, roughness: 0.55 });
      var machMesh = new THREE.Mesh(machGeo, machMat);
      machMesh.position.set(0, 0.55, 0);
      machMesh.castShadow = true;
      roofGroup.add(machMesh);

      rootGroup.add(roofGroup);
      floorRecords.push({
        group: roofGroup,
        rank: ts.maxRank + 0.92,
        isRoof: true,
        baseTargetZ: 0,
      });

      // Tower floating label (when multi-tower)
      if (multiTower) {
        var sprite = createTextSprite(ts.label.toUpperCase(), '#7ce089');
        sprite.position.set(ts.x, 0, 0);
        rootGroup.add(sprite);
        floorRecords.push({
          group: sprite,
          rank: ts.maxRank + 2.05,
          isSprite: true,
          baseTargetZ: 0,
        });
      }

      // Build continuous glass elevator shafts & glowing moving cabins
      var sCount = ts.shaftCount || 1;
      totalElevators += sCount;
      var shaftGap = 0.72;
      var shaftStartX = ts.x - ((sCount - 1) * shaftGap) / 2;

      for (var s = 0; s < sCount; s++) {
        var sx = shaftStartX + s * shaftGap;

        // Glass shaft casing (unit height 1; dynamically scaled in updateElevatorPositions)
        var shaftGeo = new THREE.BoxGeometry(0.56, 1, 0.72);
        var shaftMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.16,
          roughness: 0.15,
          metalness: 0.65,
          depthWrite: false,
        });
        var shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
        shaftMesh.position.set(sx, 0, 0);
        rootGroup.add(shaftMesh);

        var shaftWire = new THREE.LineSegments(
          new THREE.EdgesGeometry(shaftGeo),
          new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 })
        );
        shaftMesh.add(shaftWire);

        elevatorShafts.push({
          mesh: shaftMesh,
          minRank: ts.minRank,
          maxRank: ts.maxRank + 0.85,
        });

        // Glowing elevator cabin
        var cabGeo = new THREE.BoxGeometry(0.46, 0.74, 0.60);
        var cabMat = new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0x22c55e,
          emissiveIntensity: 0.9,
          roughness: 0.22,
          metalness: 0.35,
        });
        var cabMesh = new THREE.Mesh(cabGeo, cabMat);
        cabMesh.position.set(sx, 1, 0);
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

    // Equipment 3D status beacons on 'equipos' layer
    if (activeLayer === 'equipos' && equiposAll.length > 0) {
      equiposAll.forEach(function (eq, idx) {
        var sem = norm(eq.semaforo && eq.semaforo.estado);
        var bColor = sem.indexOf('crit') !== -1 ? 0xef4444 : (sem.indexOf('alert') !== -1 ? 0xf59e0b : 0x22c55e);
        var bRank = inferEquipmentRank(eq, minRank, maxRank);
        var eqX = multiTower ? ((idx % 2 === 0 ? -1 : 1) * 8.4) : ((idx % 4 - 1.5) * 3.1);
        var eqZ = slabDepthDefault / 2 + 1.05;

        var bGeo = new THREE.OctahedronGeometry(0.46, 0);
        var bMat = new THREE.MeshBasicMaterial({ color: bColor });
        var bMesh = new THREE.Mesh(bGeo, bMat);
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

    // Update top-left architectural HUD
    var towerCount = Object.keys(towerStats).length;
    var rangeTxt = minRank < 0 ? (minRank + ' a ' + maxRank) : ('1 a ' + maxRank);
    updateHud(
      (towerCount >= 2 ? towerCount + ' Torres · ' : '') +
      'Niveles ' + rangeTxt + ' · ' +
      totalHabs + ' deptos/of · ' +
      totalElevators + (totalElevators === 1 ? ' ascensor activo' : ' ascensores activos')
    );

    // Center vertical camera only when building or tower scope changes
    var sceneSig = String((payload && payload.edificioId) || '') + '|' + String((payload && payload.selectedTower) || 'ALL') + '|' + niveles.length;
    if (sceneSig !== lastSceneSignature) {
      lastSceneSignature = sceneSig;
      var midRank = (minRank + maxRank) / 2;
      camState.targetY = Math.max(0.8, midRank * (BASE_GAP + explodeFactor * EXPLODE_EXTRA_GAP));
      camState.radius = Math.max(24, Math.min(48, (maxRank - minRank) * 2.25 + (multiTower ? 18 : 10)));
    }

    applyPositionsImmediate();
    updateCameraTransform();
  }

  function applyPositionsImmediate() {
    floorRecords.forEach(function (rec) {
      rec.group.position.y = rankToY(rec.rank, explodeFactor);
      if (!rec.isSprite && !rec.isExterior) {
        rec.group.position.z = rec.baseTargetZ;
      }
    });
    updateElevators((Date.now() - clockStart) * 0.001);
    beaconRecords.forEach(function (b) {
      b.mesh.position.y = rankToY(b.baseRank, explodeFactor) + 0.85;
    });
  }

  function updateElevators(elapsedSec) {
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
      // Smooth wave with brief floor-stop dwells near endpoints
      var rawWave = Math.sin(elapsedSec * cab.speed + cab.phase);
      var eased = Math.tanh(rawWave * 1.85) / Math.tanh(1.85);
      var normT = (eased + 1) * 0.5;
      cab.mesh.position.y = minY + normT * Math.max(0.5, maxY - minY);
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

    updateElevators(elapsedSec);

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
      html =
        '<strong>' + escapeHtml(data.unitCode) + '</strong>' +
        '<div>' + escapeHtml(data.destino) + (data.m2 ? ' · ' + data.m2 + ' m²' : '') + '</div>' +
        '<div class="tt-meta">' + escapeHtml(moraTxt) + (data.totalMes ? ' · Mes: ' + fmtClp(data.totalMes) : '') + '</div>';
    } else if (data.type === 'floor') {
      html =
        '<strong>' + escapeHtml(data.nombre) + '</strong>' +
        '<div>' + escapeHtml(data.codigoCorto) + (data.torre ? ' · ' + escapeHtml(data.torre) : '') + '</div>' +
        '<div class="tt-meta">' + escapeHtml(data.breakdown || '') + ' · ' + data.planosCount + ' planos</div>';
    } else if (data.type === 'elevator') {
      html =
        '<strong>🛗 ' + escapeHtml(data.label) + '</strong>' +
        '<div class="tt-meta">Recorrido activo: ' + escapeHtml(data.stops) + '</div>';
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
    var left = Math.min(rect.width - 220, Math.max(10, clientX - rect.left + 14));
    var top = Math.max(10, clientY - rect.top - 12);
    tooltipEl.style.left = left + 'px';
    tooltipEl.style.top = top + 'px';
  }

  function bindInteractions(domEl) {
    domEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    domEl.addEventListener('pointerdown', function (e) {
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
      camState.radius = Math.max(11, Math.min(68, camState.radius + (e.deltaY > 0 ? 1.9 : -1.9)));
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
      renderer.toneMappingExposure = 1.12;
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
    scene.fog = new THREE.FogExp2(0x091912, 0.0085);

    var w = Math.max(300, containerEl.clientWidth);
    var h = Math.max(440, containerEl.clientHeight);
    camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 280);

    var hemi = new THREE.HemisphereLight(0xecfdf5, 0x091912, 0.78);
    scene.add(hemi);

    var keyLight = new THREE.DirectionalLight(0xfffbeb, 0.92);
    keyLight.position.set(22, 38, 26);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 110;
    keyLight.shadow.camera.left = -26;
    keyLight.shadow.camera.right = 26;
    keyLight.shadow.camera.top = 28;
    keyLight.shadow.camera.bottom = -18;
    scene.add(keyLight);

    var rimLight = new THREE.DirectionalLight(0x38bdf8, 0.42);
    rimLight.position.set(-24, 18, -22);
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

  function setCameraPreset(preset) {
    if (preset === 'front') {
      camState.azimuth = 0.02;
      camState.polar = 1.28;
    } else if (preset === 'top') {
      camState.azimuth = 0.01;
      camState.polar = 0.24;
    } else {
      camState.azimuth = 0.62;
      camState.polar = 1.04;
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

  function dispose() {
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
  }

  window.GcoBuilding3D = {
    init: init,
    update: update,
    setExplode: setExplode,
    setAutoRotate: setAutoRotate,
    setCameraPreset: setCameraPreset,
    resize: resize,
    setActive: setActive,
    dispose: dispose,
  };
})();
