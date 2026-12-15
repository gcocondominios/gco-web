(function () {
  'use strict';

  var container = null;
  var tooltipEl = null;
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
    azimuth: 0.68,
    polar: 1.02,
    radius: 30,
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
  var hoveredHit = null;
  var explodeFactor = 0;
  var targetExplodeFactor = 0;
  var lastPayload = null;
  var lastSceneSignature = '';
  var clockStart = Date.now();

  var BASE_GAP = 1.65;
  var EXPLODE_EXTRA_GAP = 1.9;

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

  function parseFloorRank(nv, fallbackIdx) {
    var raw = String((nv && (nv.nivel || nv.codigoCorto || nv.nombre)) || '').trim();
    var nLower = norm(nv && nv.nombre);
    if (nLower.indexOf('cubierta') !== -1 || nLower.indexOf('azotea') !== -1 || nLower.indexOf('techo') !== -1) {
      return 90;
    }
    var subMatch = raw.match(/-\s*(\d+)/);
    if (subMatch) return -Math.abs(Number(subMatch[1]));
    var sLower = norm(raw + ' ' + (nv && nv.codigoCorto || ''));
    var sMatch = sLower.match(/(?:sub|zocalo|sotano)\s*(\d+)/);
    if (sMatch) return -Math.abs(Number(sMatch[1]));
    var numMatch = raw.match(/(\d+)/);
    if (numMatch) return Number(numMatch[1]);
    return 1 + (fallbackIdx || 0);
  }

  function getFloorColorsAndMat(isSelected, isSub, hasPlanos, activeLayer) {
    var slabHex = isSub ? 0x16262e : 0x132b21;
    var edgeHex = 0x2f684e;
    var emissiveHex = 0x000000;
    var emissiveInt = 0;

    if (activeLayer === 'planos') {
      slabHex = hasPlanos ? 0x11423e : 0x111a1e;
      edgeHex = hasPlanos ? 0x38bdf8 : 0x263842;
      emissiveHex = hasPlanos ? 0x0b3b36 : 0x000000;
      emissiveInt = hasPlanos ? 0.35 : 0;
    }

    if (isSelected) {
      edgeHex = 0x7ce089;
      emissiveHex = 0x134e34;
      emissiveInt = 0.42;
    }

    return {
      slabHex: slabHex,
      edgeHex: edgeHex,
      emissiveHex: emissiveHex,
      emissiveInt: emissiveInt,
    };
  }

  function createBlueprintTexture(codeTxt, nameTxt, unitsCount, hasPlanos, activeLayer) {
    var canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 384;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = activeLayer === 'planos' && hasPlanos ? '#0c2b2c' : '#0f231b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Blueprint grid
    ctx.strokeStyle = activeLayer === 'planos' && hasPlanos
      ? 'rgba(56, 189, 248, 0.20)'
      : 'rgba(124, 224, 137, 0.11)';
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

    // Outer architectural border & circulation lines
    ctx.strokeStyle = activeLayer === 'planos' && hasPlanos
      ? 'rgba(56, 189, 248, 0.55)'
      : 'rgba(124, 224, 137, 0.32)';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

    // Core shaft markings
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(canvas.width / 2 - 44, canvas.height / 2 - 34, 88, 68);
    ctx.setLineDash([]);

    // Floor label corner badge
    ctx.fillStyle = 'rgba(7, 17, 13, 0.85)';
    ctx.fillRect(22, canvas.height - 62, 190, 40);
    ctx.strokeStyle = hasPlanos ? '#38bdf8' : '#7ce089';
    ctx.lineWidth = 2;
    ctx.strokeRect(22, canvas.height - 62, 190, 40);

    ctx.fillStyle = '#f4f7f5';
    ctx.font = 'bold 20px Inter, sans-serif';
    ctx.fillText(String(codeTxt || '').slice(0, 14), 32, canvas.height - 35);

    if (hasPlanos) {
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 16px Inter, sans-serif';
      ctx.fillText('PLANO OK', canvas.width - 118, canvas.height - 36);
    } else if (unitsCount > 0) {
      ctx.fillStyle = 'rgba(244,247,245,0.55)';
      ctx.font = '600 15px Inter, sans-serif';
      ctx.fillText(unitsCount + ' unid.', canvas.width - 102, canvas.height - 36);
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  function createTextSprite(text, accentHex) {
    var canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 76;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(8, 20, 15, 0.88)';
    roundRect(ctx, 6, 8, canvas.width - 12, canvas.height - 16, 16);
    ctx.fill();

    ctx.strokeStyle = accentHex || '#7ce089';
    ctx.lineWidth = 3;
    roundRect(ctx, 6, 8, canvas.width - 12, canvas.height - 16, 16);
    ctx.stroke();

    ctx.fillStyle = '#f4f7f5';
    ctx.font = 'bold 24px Plus Jakarta Sans, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text || '').slice(0, 22), canvas.width / 2, canvas.height / 2);

    var tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    var sprite = new THREE.Sprite(mat);
    sprite.scale.set(5.4, 1.3, 1);
    sprite.renderOrder = 20;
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

  function getUnitColor(u, fu, h, activeLayer, maxGc) {
    if (activeLayer === 'morosidad') {
      if (!fu || !h) return 0x475569;
      var mora = hVal(h, 'mesesMora', 'mm');
      if (mora <= 0) return 0x22c55e;
      if (mora === 1) return 0xf59e0b;
      if (mora === 2) return 0xf97316;
      return 0xef4444;
    }
    if (activeLayer === 'gc') {
      if (!fu || !h) return 0x334155;
      var tm = hVal(h, 'totalMes', 'tm');
      var ratio = maxGc > 0 ? Math.min(1, tm / maxGc) : 0.4;
      if (ratio > 0.72) return 0x38bdf8;
      if (ratio > 0.42) return 0x10b981;
      return 0x047857;
    }
    if (activeLayer === 'planos') {
      return 0x1e3a44;
    }
    if (activeLayer === 'equipos') {
      return 0x243b32;
    }
    var d = norm(u && u.destino);
    if (d.indexOf('oficina') !== -1 || d.indexOf('local') !== -1) return 0x38bdf8;
    if (d.indexOf('bodega') !== -1) return 0xd97706;
    if (d.indexOf('estac') !== -1) return 0x64748b;
    return 0x34d399;
  }

  function inferEquipmentRank(eq, minRank, maxRank) {
    var name = norm((eq && eq.nombre) + ' ' + (eq && eq.categoria));
    if (name.indexOf('bomba') !== -1 || name.indexOf('estanque') !== -1 || name.indexOf('grupo') !== -1 || name.indexOf('generador') !== -1 || name.indexOf('subterr') !== -1) {
      return minRank < 0 ? -1 : minRank;
    }
    if (name.indexOf('cubierta') !== -1 || name.indexOf('techo') !== -1 || name.indexOf('azotea') !== -1 || name.indexOf('tpo') !== -1 || name.indexOf('antena') !== -1) {
      return maxRank;
    }
    if (name.indexOf('ascensor') !== -1) {
      return Math.max(1, Math.round(maxRank * 0.55));
    }
    return 1 <= maxRank ? 1 : maxRank;
  }

  function computeGridSlots(count, slabW, slabD) {
    var slots = [];
    if (!count || count <= 0) return slots;
    var usableW = slabW - 1.3;
    var usableD = slabD - 1.3;
    var cols = Math.ceil(Math.sqrt(count * (usableW / usableD)));
    cols = Math.max(2, Math.min(8, cols));
    var rows = Math.ceil(count / cols);
    var cellW = usableW / cols;
    var cellD = usableD / rows;

    for (var i = 0; i < count; i++) {
      var r = Math.floor(i / cols);
      var c = i % cols;
      var x = -usableW / 2 + cellW * (c + 0.5);
      var z = -usableD / 2 + cellD * (r + 0.5);
      // Slight offset away from absolute center shaft if needed
      if (Math.abs(x) < 0.7 && Math.abs(z) < 0.55) {
        z += z >= 0 ? 0.35 : -0.35;
      }
      slots.push({
        x: x,
        z: z,
        w: Math.max(0.55, Math.min(1.65, cellW * 0.72)),
        d: Math.max(0.45, Math.min(1.35, cellD * 0.68)),
      });
    }
    return slots;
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

  function rebuildScene(payload) {
    if (!scene || !rootGroup || !window.THREE) return;
    lastPayload = payload;
    disposeGroup(rootGroup);
    interactiveMeshes = [];
    floorRecords = [];
    beaconRecords = [];

    var niveles = (payload && payload.nivelesVisibles) || [];
    if (niveles.length === 0) return;

    var selectedLevel = payload.selectedLevel || '';
    var activeLayer = payload.activeLayer || 'unidades';
    var finMap = payload.finMap || {};
    var activePer = payload.activePer || '';
    var planosAll = payload.planosAll || [];
    var equiposAll = payload.equiposAll || [];

    // Calculate max GC for normalization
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

    // Distinct towers
    var distinctTowers = [];
    niveles.forEach(function (nv) {
      if (nv.torre && distinctTowers.indexOf(nv.torre) === -1) distinctTowers.push(nv.torre);
    });
    var multiTower = distinctTowers.length >= 2 && (!payload.selectedTower || payload.selectedTower === 'ALL');

    // Determine global min/max rank per tower or building
    var rankedItems = niveles.map(function (nv, idx) {
      return {
        nv: nv,
        rank: parseFloorRank(nv, idx),
        torre: nv.torre || '',
      };
    });

    var minRank = Infinity;
    var maxRank = -Infinity;
    rankedItems.forEach(function (it) {
      if (it.rank < minRank) minRank = it.rank;
      if (it.rank > maxRank) maxRank = it.rank;
    });
    if (!isFinite(minRank)) minRank = 1;
    if (!isFinite(maxRank)) maxRank = 1;

    // Ground street plane at y = 0
    var groundSpan = multiTower ? 30 : 20;
    var gridHelper = new THREE.GridHelper(groundSpan, multiTower ? 24 : 16, 0x3b8a64, 0x163829);
    gridHelper.position.y = -0.02;
    rootGroup.add(gridHelper);

    var groundPlateGeo = new THREE.PlaneGeometry(groundSpan, groundSpan * 0.72);
    var groundPlateMat = new THREE.MeshBasicMaterial({
      color: 0x0b2218,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    var groundPlate = new THREE.Mesh(groundPlateGeo, groundPlateMat);
    groundPlate.rotation.x = -Math.PI / 2;
    groundPlate.position.y = -0.04;
    rootGroup.add(groundPlate);

    // Map tower X offset
    var towerPositions = {};
    if (multiTower) {
      var spacing = 12.2;
      var startX = -((distinctTowers.length - 1) * spacing) / 2;
      distinctTowers.forEach(function (t, i) {
        towerPositions[t] = startX + i * spacing;
      });
    }

    // Track tower top Y for floating tower labels & elevator spines
    var towerBounds = {};

    rankedItems.forEach(function (item) {
      var nv = item.nv;
      var isSub = item.rank < 0 || String(nv.nivel || '').indexOf('-') === 0;
      var isSharedBase = multiTower && (!item.torre || norm(nv.torre).indexOf('placa') !== -1 || norm(nv.torre).indexOf('comun') !== -1);
      var xOffset = multiTower ? (isSharedBase ? 0 : (towerPositions[item.torre] || 0)) : 0;

      var units = nv.unidades || [];
      var slabW = isSharedBase ? (distinctTowers.length * 11.4) : (multiTower ? 9.2 : Math.min(13.5, Math.max(9.2, 7.6 + units.length * 0.16)));
      var slabD = isSharedBase ? 7.4 : Math.min(9.6, Math.max(6.4, 5.6 + Math.ceil(units.length / 8) * 0.7));
      var slabH = 0.24;

      var levelPlanos = planosAll.filter(function (p) { return planMatchesNivel(p.nivel, nv.nivel); });
      var hasPlanos = levelPlanos.length > 0;
      var isSelected = String(nv.nivel) === String(selectedLevel);

      var floorGroup = new THREE.Group();
      floorGroup.position.x = xOffset;
      floorGroup.position.z = isSelected ? 2.1 : 0;

      var colors = getFloorColorsAndMat(isSelected, isSub, hasPlanos, activeLayer);
      var tex = createBlueprintTexture(nv.codigoCorto || ('P' + nv.nivel), nv.nombre, units.length, hasPlanos, activeLayer);

      var sideMat = new THREE.MeshLambertMaterial({
        color: colors.slabHex,
        emissive: colors.emissiveHex,
        emissiveIntensity: colors.emissiveInt,
        transparent: isSub,
        opacity: isSub ? 0.86 : 0.96,
      });
      var topMat = new THREE.MeshLambertMaterial({
        map: tex,
        emissive: colors.emissiveHex,
        emissiveIntensity: colors.emissiveInt * 0.5,
      });

      var slabGeo = new THREE.BoxGeometry(slabW, slabH, slabD);
      var slabMats = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
      var slabMesh = new THREE.Mesh(slabGeo, slabMats);
      slabMesh.userData = {
        type: 'floor',
        nivel: String(nv.nivel),
        codigoCorto: nv.codigoCorto || ('Piso ' + nv.nivel),
        nombre: nv.nombre || ('Nivel ' + nv.nivel),
        uso: nv.uso || '',
        torre: nv.torre || '',
        unitsCount: units.length,
        planosCount: levelPlanos.length,
      };
      floorGroup.add(slabMesh);
      interactiveMeshes.push(slabMesh);

      // Perimeter glow edges
      var edgeGeo = new THREE.EdgesGeometry(slabGeo);
      var edgeMat = new THREE.LineBasicMaterial({
        color: colors.edgeHex,
        transparent: true,
        opacity: isSelected ? 1.0 : 0.65,
      });
      var edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
      floorGroup.add(edgeLines);

      // Central elevator/stair core
      var coreGeo = new THREE.BoxGeometry(1.25, 0.9, 1.05);
      var coreMat = new THREE.MeshLambertMaterial({
        color: isSelected ? 0x38bdf8 : 0x1e3d31,
        transparent: true,
        opacity: 0.48,
      });
      var coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.position.y = 0.55;
      floorGroup.add(coreMesh);

      // Unit volumes
      var slots = computeGridSlots(units.length, slabW, slabD);
      for (var uIdx = 0; uIdx < units.length; uIdx++) {
        var u = units[uIdx];
        var slot = slots[uIdx];
        var fu = finMap[extractUnitFinKey(u.codigo)];
        var h = (fu && fu.historial && activePer) ? fu.historial[activePer] : null;
        var unitColor = getUnitColor(u, fu, h, activeLayer, maxGc);

        var unitHeight = isSub ? 0.52 : (units.length > 16 ? 0.72 : 0.88);
        var uGeo = new THREE.BoxGeometry(slot.w, unitHeight, slot.d);
        var uMat = new THREE.MeshLambertMaterial({
          color: unitColor,
          transparent: true,
          opacity: isSub ? 0.78 : 0.92,
          emissive: (activeLayer === 'morosidad' && h && hVal(h, 'mesesMora', 'mm') >= 3) ? 0x450a0a : 0x000000,
          emissiveIntensity: 0.45,
        });
        var uMesh = new THREE.Mesh(uGeo, uMat);
        uMesh.position.set(slot.x, slabH / 2 + unitHeight / 2 + 0.02, slot.z);

        var moraNum = h ? hVal(h, 'mesesMora', 'mm') : null;
        var saldoNum = h ? hVal(h, 'saldoPendiente', 'sp') : null;
        var totalMesNum = h ? hVal(h, 'totalMes', 'tm') : null;

        uMesh.userData = {
          type: 'unit',
          nivel: String(nv.nivel),
          unitCode: String(u.codigo || ''),
          destino: u.destino || 'Depto',
          m2: u.m2 || '',
          prorrateoPct: u.prorrateoPct || '',
          hasFin: !!fu,
          mora: moraNum,
          saldo: saldoNum,
          totalMes: totalMesNum,
        };
        floorGroup.add(uMesh);
        interactiveMeshes.push(uMesh);
      }

      rootGroup.add(floorGroup);
      floorRecords.push({
        group: floorGroup,
        rank: item.rank,
        nivel: String(nv.nivel),
        isSub: isSub,
        isSelected: isSelected,
        baseTargetZ: isSelected ? 2.1 : 0,
      });

      var tKey = isSharedBase ? '__BASE__' : (item.torre || '__SINGLE__');
      if (!towerBounds[tKey]) {
        towerBounds[tKey] = {
          x: xOffset,
          minRank: item.rank,
          maxRank: item.rank,
          label: item.torre || (payload.nombre || ''),
        };
      } else {
        towerBounds[tKey].minRank = Math.min(towerBounds[tKey].minRank, item.rank);
        towerBounds[tKey].maxRank = Math.max(towerBounds[tKey].maxRank, item.rank);
      }
    });

    // Tower floating labels (only when multi-tower)
    if (multiTower) {
      Object.keys(towerBounds).forEach(function (tKey) {
        if (tKey === '__BASE__') return;
        var tb = towerBounds[tKey];
        var sprite = createTextSprite(tb.label.toUpperCase(), '#7ce089');
        sprite.position.set(tb.x, (tb.maxRank + 1.4) * BASE_GAP, 0);
        rootGroup.add(sprite);
        floorRecords.push({
          group: sprite,
          rank: tb.maxRank + 1.35,
          isSprite: true,
          isSelected: false,
          baseTargetZ: 0,
        });
      });
    }

    // Equipment beacons when activeLayer === 'equipos' (or highlight critical ones softly)
    if (activeLayer === 'equipos' && equiposAll.length > 0) {
      equiposAll.forEach(function (eq, idx) {
        var sem = norm(eq.semaforo && eq.semaforo.estado);
        var bColor = sem.indexOf('crit') !== -1 ? 0xef4444 : (sem.indexOf('alert') !== -1 ? 0xf59e0b : 0x22c55e);
        var bRank = inferEquipmentRank(eq, minRank, maxRank);
        var eqX = multiTower ? ((idx % 2 === 0 ? -1 : 1) * 5.6) : ((idx % 3 - 1) * 2.8);
        var eqZ = 3.2 + (idx % 2) * 0.9;

        var bGeo = new THREE.OctahedronGeometry(0.45, 0);
        var bMat = new THREE.MeshBasicMaterial({ color: bColor });
        var bMesh = new THREE.Mesh(bGeo, bMat);
        bMesh.position.set(eqX, bRank * BASE_GAP + 0.85, eqZ);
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

    // Auto center vertical camera target only when building/tower scope changes
    var sceneSig = String((payload && payload.edificioId) || '') + '|' + String((payload && payload.selectedTower) || 'ALL') + '|' + niveles.length;
    if (sceneSig !== lastSceneSignature) {
      lastSceneSignature = sceneSig;
      var midRank = (minRank + maxRank) / 2;
      camState.targetY = Math.max(0.5, midRank * (BASE_GAP + explodeFactor * EXPLODE_EXTRA_GAP));
      camState.radius = Math.max(22, Math.min(44, (maxRank - minRank) * 2.15 + (multiTower ? 14 : 8)));
    }
    applyPositionsImmediate();
    updateCameraTransform();
  }

  function rankToY(rank, factor) {
    var gap = BASE_GAP + factor * EXPLODE_EXTRA_GAP;
    if (rank < 0) return rank * gap - 0.5;
    if (rank === 0) return 0.25;
    return rank * gap;
  }

  function applyPositionsImmediate() {
    floorRecords.forEach(function (rec) {
      rec.group.position.y = rankToY(rec.rank, explodeFactor);
      if (!rec.isSprite) {
        rec.group.position.z = rec.baseTargetZ;
      }
    });
    beaconRecords.forEach(function (b) {
      b.mesh.position.y = rankToY(b.baseRank, explodeFactor) + 0.85;
    });
  }

  function animateLoop() {
    if (!isActive || contextLost || !renderer || !scene || !camera) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(animateLoop);

    // Smooth explode interpolation
    if (Math.abs(targetExplodeFactor - explodeFactor) > 0.002) {
      explodeFactor += (targetExplodeFactor - explodeFactor) * 0.14;
      floorRecords.forEach(function (rec) {
        rec.group.position.y = rankToY(rec.rank, explodeFactor);
      });
      beaconRecords.forEach(function (b) {
        b.mesh.position.y = rankToY(b.baseRank, explodeFactor) + 0.85;
      });
    }

    // Auto-rotate azimuth if enabled and not dragging
    if (camState.autoRotate && !camState.dragging) {
      camState.azimuth += 0.0038;
      updateCameraTransform();
    }

    // Animate equipment beacons
    if (beaconRecords.length > 0) {
      var t = (Date.now() - clockStart) * 0.003;
      beaconRecords.forEach(function (b, idx) {
        b.mesh.rotation.y = t + idx;
        b.mesh.position.y = rankToY(b.baseRank, explodeFactor) + 0.85 + Math.sin(t + idx) * 0.16;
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
        : (data.mora === 0 ? 'Al día' : (data.mora + ' mes(es) · ' + fmtClp(data.saldo)));
      html =
        '<strong>' + escapeHtml(data.unitCode) + '</strong>' +
        '<div>' + escapeHtml(data.destino) + (data.m2 ? ' · ' + data.m2 + ' m²' : '') + '</div>' +
        '<div class="tt-meta">' + escapeHtml(moraTxt) + (data.totalMes ? ' · Mes: ' + fmtClp(data.totalMes) : '') + '</div>';
    } else if (data.type === 'floor') {
      html =
        '<strong>' + escapeHtml(data.nombre) + '</strong>' +
        '<div>' + escapeHtml(data.codigoCorto) + (data.torre ? ' · ' + escapeHtml(data.torre) : '') + '</div>' +
        '<div class="tt-meta">' + data.unitsCount + ' unid. · ' + data.planosCount + ' planos</div>';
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
    var left = Math.min(rect.width - 210, Math.max(10, clientX - rect.left + 14));
    var top = Math.max(10, clientY - rect.top - 12);
    tooltipEl.style.left = left + 'px';
    tooltipEl.style.top = top + 'px';
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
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
          camState.targetY = Math.max(-8, Math.min(36, camState.targetY + dy * 0.04));
        } else {
          camState.azimuth -= dx * 0.008;
          camState.polar = Math.max(0.22, Math.min(Math.PI / 2 - 0.04, camState.polar - dy * 0.006));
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
      camState.radius = Math.max(10, Math.min(62, camState.radius + (e.deltaY > 0 ? 1.8 : -1.8)));
      updateCameraTransform();
    }, { passive: false });
  }

  function init(containerEl, cbs) {
    if (!containerEl || !window.THREE) return false;
    if (initialized && container === containerEl) return true;

    container = containerEl;
    tooltipEl = containerEl.parentElement ? containerEl.parentElement.querySelector('#building-3d-tooltip') : null;
    if (cbs) callbacks = cbs;

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (err) {
      return false;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(300, containerEl.clientWidth), Math.max(420, containerEl.clientHeight));

    // Preserve tooltip or overlays if inside; append canvas directly inside stage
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
    scene.fog = new THREE.FogExp2(0x091912, 0.011);

    var w = Math.max(300, containerEl.clientWidth);
    var h = Math.max(420, containerEl.clientHeight);
    camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 250);

    var hemi = new THREE.HemisphereLight(0xd9f99d, 0x091912, 0.72);
    scene.add(hemi);

    var dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
    dirLight.position.set(18, 32, 22);
    scene.add(dirLight);

    var rimLight = new THREE.DirectionalLight(0x38bdf8, 0.35);
    rimLight.position.set(-20, 14, -18);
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
      camState.polar = 0.25;
    } else {
      camState.azimuth = 0.68;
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
