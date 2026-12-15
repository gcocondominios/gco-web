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

    var leadingNeg = raw.match(/^\s*-\s*(\d+)/);
    if (leadingNeg) return -Math.abs(Number(leadingNeg[1]));

    var subKeyword = full.match(/(?:subterr[a-z]*|zocalo|sotano)\s*(\d+)/);
    if (subKeyword) return -Math.abs(Number(subKeyword[1]));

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
    return 0x6ee7b7; // Clean BIM architectural glass emerald-mint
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

    // Fine blueprint grid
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

    // Perimeter border
    ctx.strokeStyle = isSelected ? '#7ce089' : (hasPlanos && activeLayer === 'planos' ? '#38bdf8' : 'rgba(226, 232, 240, 0.36)');
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

    // Central protected corridor ("PASILLO PROTEGIDO")
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(36, canvas.height / 2 - 30, canvas.width - 72, 60);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.setLineDash([12, 8]);
    ctx.lineWidth = 2;
    ctx.strokeRect(36, canvas.height / 2 - 30, canvas.width - 72, 60);
    ctx.setLineDash([]);

    // North central vestíbulo / stairs opening on 2-elevator towers
    var sCount = Math.max(1, shaftCount || 1);
    if (sCount >= 2) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.fillRect(canvas.width / 2 - 90, 26, 180, canvas.height / 2 - 26);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.strokeRect(canvas.width / 2 - 90, 26, 180, canvas.height / 2 - 26);
      // Stair treads motif next to elevators
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.25)';
      for (var st = 40; st < 170; st += 12) {
        ctx.beginPath();
        ctx.moveTo(canvas.width / 2 + 38, st);
        ctx.lineTo(canvas.width / 2 + 80, st);
        ctx.stroke();
      }
    }

    // Architectural elevator shaft boxes in central lobby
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

    // Corner floor badge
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

    // Crisp white painted parking U-bay lines
    ctx.strokeStyle = isHighlight ? '#7ce089' : 'rgba(241, 245, 249, 0.85)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(10, canvas.height - 10);
    ctx.lineTo(10, 14);
    ctx.lineTo(canvas.width - 10, 14);
    ctx.lineTo(canvas.width - 10, canvas.height - 10);
    ctx.stroke();

    // Subtle "P" / curb stop bar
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
    canvas.width = small ? 340 : 400;
    canvas.height = small ? 64 : 84;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(8, 22, 16, 0.88)';
    roundRect(ctx, 6, 8, canvas.width - 12, canvas.height - 16, small ? 14 : 18);
    ctx.fill();

    ctx.strokeStyle = accentHex || '#7ce089';
    ctx.lineWidth = small ? 2.5 : 3.5;
    roundRect(ctx, 6, 8, canvas.width - 12, canvas.height - 16, small ? 14 : 18);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = (small ? 'bold 21px ' : 'bold 28px ') + 'Plus Jakarta Sans, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text || '').slice(0, 26), canvas.width / 2, canvas.height / 2);

    var tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    var sprite = new THREE.Sprite(mat);
    sprite.scale.set(small ? 4.1 : 6.2, small ? 0.78 : 1.38, 1);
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
      var accentGeo = new THREE.EdgesGeometry(padGeo);
      var accentEdge = new THREE.LineSegments(
        accentGeo,
        new THREE.LineBasicMaterial({ color: accentColor, transparent: true, opacity: 0.75 })
      );
      bayGroup.add(accentEdge);
    }

    return { group: bayGroup, hitMesh: padMesh };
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

    // 1. Colored luminous interior floor pad (lets layer color stand out cleanly inside glass)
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

    // 2. Translucent architectural glass shell (BIM crystal volume)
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

    // 3. Crisp glass architectural perimeter wireframe edges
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

    // 4. Cantilevered balcony slab + translucent glass railing on exterior face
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

  function layoutUnitsArchitectural(units, slabW, slabD, isMontemare, isAnibal, rank) {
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

    // Aníbal Pinto real floor plan:
    // North row splits cleanly around the central glass elevator/stair lobby (-1.5 .. +1.5)!
    if (isAnibal && habs.length >= 6 && habs.length <= 8) {
      var northCap = habs.length <= 7 ? 3 : 4;
      var southCnt = habs.length - northCap;
      var wingSlotsX = [-5.35, -2.75, 2.75, 5.35];
      var unitW = 2.25;
      var unitD = 1.92;

      for (var ni = 0; ni < northCap; ni++) {
        // On P1 (7 units), slot index 2 (just east of lobby) is reserved for Basura/Eléctrica/Bodegas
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

      // South row: 4 continuous apartments separated by corridor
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

      // Service rooms cue on P1 east of lobby
      if (northCap === 3) {
        placements.push({
          isServiceBlock: true,
          label: 'Sala Basura · Sala Eléctrica · Bodegas',
          x: wingSlotsX[2],
          z: -(slabD * 0.23),
          w: 2.0,
          d: 1.6,
        });
      }
      return placements;
    }

    // Montemare Piso -1 / -2: 5 north coastal apts + 13 rear bodegas against retaining wall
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

    // Montemare Piso 1: U-shape (5 north + 2 side wings + 8 parking + 2 bodegas)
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
      // Interior U-courtyard parking bays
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

    // Generic / Montemare P2-P6 / Montemare P-3 double-loaded wing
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

  function buildExteriorSitePlan(targetGroup, opts) {
    var isAnibal = opts.isAnibal;
    var isMontemare = opts.isMontemare;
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

      // Perimeter green & landscaped border
      var siteBase = new THREE.Mesh(
        new THREE.BoxGeometry(lotW, 0.10, lotD),
        new THREE.MeshStandardMaterial({ color: 0x0e241b, roughness: 0.9, transparent: true, opacity: 0.85 })
      );
      siteBase.position.set(0, -0.04, 0);
      siteBase.receiveShadow = true;
      targetGroup.add(siteBase);

      var siteEdge = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(lotW, 0.12, lotD)),
        new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.42 })
      );
      targetGroup.add(siteEdge);

      // Asphalt drive lane ring around both towers (South drive, East turn, North drive, West gate)
      var roadMat = new THREE.MeshStandardMaterial({ color: 0x1a222b, roughness: 0.85 });
      var southRoad = new THREE.Mesh(new THREE.PlaneGeometry(40.5, 3.1), roadMat);
      southRoad.rotation.x = -Math.PI / 2;
      southRoad.position.set(0.5, 0.02, 5.2);
      targetGroup.add(southRoad);

      var northRoad = new THREE.Mesh(new THREE.PlaneGeometry(39.0, 2.7), roadMat);
      northRoad.rotation.x = -Math.PI / 2;
      northRoad.position.set(1.2, 0.02, -5.0);
      targetGroup.add(northRoad);

      var eastRoad = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 13.0), roadMat);
      eastRoad.rotation.x = -Math.PI / 2;
      eastRoad.position.set(19.3, 0.02, 0.1);
      targetGroup.add(eastRoad);

      var westAccess = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 11.2), roadMat);
      westAccess.rotation.x = -Math.PI / 2;
      westAccess.position.set(-19.5, 0.02, 0.2);
      targetGroup.add(westAccess);

      // Calle Anibal Pinto exterior boulevard strip on West side (-X = -23.5)
      var calzada = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, lotD + 2),
        new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 })
      );
      calzada.rotation.x = -Math.PI / 2;
      calzada.position.set(-24.8, -0.02, 0);
      targetGroup.add(calzada);
      targetGroup.add(createMicroLabel('Calle Anibal Pinto', -24.8, 1.35, 0, '#94a3b8'));

      // Portería / Conserjería glass pavilion at NW street access (Planta 1° nivel.jpg)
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
      portGroup.add(portShell);
      var portRoof = new THREE.Mesh(
        new THREE.BoxGeometry(2.7, 0.14, 2.2),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 })
      );
      portRoof.position.y = 1.22;
      portGroup.add(portRoof);
      targetGroup.add(portGroup);
      targetGroup.add(createMicroLabel('Porteria / Acceso', -19.8, 2.25, 4.6, '#7ce089'));

      // Crosswalk paths to Torre A and Torre B
      var posA = multiTower ? (towerPositions[structuralTowers[0]] || -8.4) : -8.4;
      var posB = multiTower ? (towerPositions[structuralTowers[1]] || 8.4) : 8.4;
      [posA, posB].forEach(function (tx) {
        var cw = new THREE.Mesh(
          new THREE.PlaneGeometry(2.2, 1.2),
          new THREE.MeshBasicMaterial({ map: crosswalkTex, transparent: true })
        );
        cw.rotation.x = -Math.PI / 2;
        cw.position.set(tx, 0.035, 3.9);
        targetGroup.add(cw);
      });

      // Quincho / Terraza Panoramica pavilion behind Torre A (Planta de conjunto 2º nivel.jpg)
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

      // Plaza & Juegos Infantiles (NE corner, Planta 1° nivel.jpg)
      var plazaG = new THREE.Group();
      plazaG.position.set(17.5, 0.02, -8.8);
      var grassPad = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 0.08, 4.2),
        new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.9 })
      );
      plazaG.add(grassPad);
      var playHouse = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 1.1, 1.4),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85 })
      );
      playHouse.position.set(0.6, 0.58, 0.3);
      plazaG.add(playHouse);
      targetGroup.add(plazaG);
      targetGroup.add(createMicroLabel('Juegos Infantiles', 17.5, 2.15, -8.8, '#22c55e'));

      // Technical compound (Estanque + Grupo Electrógeno) between Torre A and Torre B (Planta 1° nivel)
      var techG = new THREE.Group();
      techG.position.set((posA + posB) / 2, 0.02, 1.8);
      var techMesh = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.88, 2.4),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38, depthWrite: false })
      );
      techMesh.position.y = 0.44;
      techMesh.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(2.1, 0.88, 2.4)),
        new THREE.LineBasicMaterial({ color: 0x38bdf8 })
      ));
      techG.add(techMesh);
      targetGroup.add(techG);
      targetGroup.add(createMicroLabel('Estanques / Gen.', (posA + posB) / 2, 1.75, 1.8, '#38bdf8'));

      // Perimeter parking ring matching Planta 1° nivel (South line, North line & East line)
      var stallSpots = [];
      for (var sx = -16.5; sx <= 16.5; sx += 1.65) {
        stallSpots.push({ x: sx, z: 7.7, w: 1.35, d: 2.05, rot: 0 });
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

      // Distribute exterior EXT Bodegas cleanly along North-West and Central service wing
      extBodegas.forEach(function (bd, bIdx) {
        var fuB = finMap[extractUnitFinKey(bd.codigo)];
        var hB = (fuB && fuB.historial && activePer) ? fuB.historial[activePer] : null;
        var col = getUnitColor(bd, fuB, hB, activeLayer, maxGc);
        var bx = bIdx < 6 ? (-16.2 + bIdx * 1.32) : (-1.1 + ((bIdx - 6) % 2) * 1.2);
        var bz = bIdx < 6 ? -8.5 : (-2.8 + Math.floor((bIdx - 6) / 2) * 1.15);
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

      // Architectural trees along Calle Aníbal Pinto & interior garden beds
      [
        [-21.8, -9.2], [-21.8, -4.5], [-21.8, 0.2], [-21.8, 8.8],
        [-15.5, 10.2], [-7.5, 10.2], [1.5, 10.2], [10.5, 10.2], [18.5, 10.2],
        [14.2, -9.8], [20.4, -6.2], [posA + posB === 0 ? 0 : 0, -4.2],
      ].forEach(function (pt) {
        targetGroup.add(createTreeMesh(pt[0], 0.02, pt[1], 1.0));
      });
    } else if (isMontemare) {
      // Calle Castellón along north coastal edge & access apron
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

      // Green area & safety zone along SW terrace + trees
      var greenZone = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 0.08, 3.6),
        new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.88 })
      );
      greenZone.position.set(-7.6, 0.01, 6.2);
      targetGroup.add(greenZone);
      targetGroup.add(createMicroLabel('Area Verde / Zona Seg.', -7.6, 1.9, 6.2, '#22c55e'));

      // Exterior visitor parking apron on SE edge
      for (var mx = 0.5; mx <= 7.5; mx += 1.65) {
        var mb = createParkingBayMesh(1.32, 1.95, null, stallTexDefault, 0);
        mb.group.position.set(mx, 0.03, 6.2);
        targetGroup.add(mb.group);
      }

      [[-10.2, 5.2], [-9.2, 7.2], [-5.2, 7.0], [9.8, 5.8], [9.8, -4.4], [-10.2, -4.4]].forEach(function (pt) {
        targetGroup.add(createTreeMesh(pt[0], 0.01, pt[1], 0.95));
      });
    } else {
      // Clean generic site surround for future communities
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

    var stallTexDefault = createParkingStallTexture(false);
    var stallTexHi = createParkingStallTexture(true);
    var crosswalkTex = createCrosswalkTexture();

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

    // Ground architectural grid
    var gridSize = isAnibal || multiTower ? 50 : 28;
    var gridHelper = new THREE.GridHelper(gridSize, 28, 0x3b8a64, 0x163829);
    gridHelper.position.y = -0.06;
    rootGroup.add(gridHelper);

    // Map tower X spacing
    var towerPositions = {};
    if (multiTower) {
      var spacing = 17.0;
      var startX = -((structuralTowers.length - 1) * spacing) / 2;
      structuralTowers.forEach(function (t, i) {
        towerPositions[t] = startX + i * spacing;
      });
    }

    // Site & common areas layer (separately toggleable via siteGroup.visible)
    siteGroup = new THREE.Group();
    siteGroup.visible = !!camState.showSite;
    buildExteriorSitePlan(siteGroup, {
      isAnibal: isAnibal,
      isMontemare: isMontemare,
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

    // Hillside retaining wall cue for Montemare subterranean levels
    if (isMontemare && minRank < 0) {
      var hillGeo = new THREE.BoxGeometry(16.2, Math.abs(minRank) * BASE_GAP + 0.5, 0.35);
      var hillMat = new THREE.MeshStandardMaterial({
        color: 0x1a3629,
        roughness: 0.9,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      });
      var hillWall = new THREE.Mesh(hillGeo, hillMat);
      hillWall.position.set(0, (minRank * BASE_GAP) / 2 - 0.35, 3.6);
      rootGroup.add(hillWall);
    }

    var towerStats = {};
    var slabWidthDefault = multiTower || isAnibal ? 14.4 : 13.8;
    var slabDepthDefault = multiTower || isAnibal ? 5.6 : 5.8;

    rankedItems.forEach(function (item) {
      if (item.ext) return; // Handled spatially inside siteGroup with perimeter parking & common areas!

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

      var slabGeo = new THREE.BoxGeometry(slabW, slabH, slabD);
      var slabMesh = new THREE.Mesh(slabGeo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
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
      var slabEdge = new THREE.LineSegments(
        new THREE.EdgesGeometry(slabGeo),
        new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: isSelected ? 1 : 0.62 })
      );
      floorGroup.add(slabEdge);

      // Slim vertical architectural structural columns (let you see right inside the floor)
      var pillarCoords = [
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

      // Architectural units + parking + service blocks
      var placements = layoutUnitsArchitectural(units, slabW, slabD, isMontemare, isAnibal, item.rank);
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
        var col = getUnitColor(pl.unit, fu, h, activeLayer, maxGc);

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
          highlightEmissive: isCritMora,
          edgeColor: isSelected ? 0x7ce089 : (isCritMora ? 0xfca5a5 : 0xd1fae5),
        });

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
        };
        interactiveMeshes.push(uMesh);
      });

      // Montemare P-3 internal common zones cue (Conserjeria, Multiuso, Bombas)
      if (isMontemare && item.rank === -3) {
        var rooms = new THREE.Mesh(
          new THREE.BoxGeometry(4.2, 0.72, 1.3),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, depthWrite: false })
        );
        rooms.position.set(-4.2, slabH / 2 + 0.38, 1.9);
        rooms.add(new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(4.2, 0.72, 1.3)),
          new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 })
        ));
        floorGroup.add(rooms);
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

    // Rooftop parapets, labels, and LIVE ANIMATED ELEVATORS per tower
    var totalElevators = 0;
    Object.keys(towerStats).forEach(function (tKey, tIdx) {
      var ts = towerStats[tKey];

      var roofGroup = new THREE.Group();
      roofGroup.position.x = ts.x;
      var parapetGeo = new THREE.BoxGeometry(slabWidthDefault + 0.3, 0.16, slabDepthDefault + 0.3);
      var parapetMesh = new THREE.Mesh(
        parapetGeo,
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, transparent: true, opacity: 0.68 })
      );
      roofGroup.add(parapetMesh);

      var machW = ts.shaftCount >= 2 ? 2.4 : 1.45;
      var machMesh = new THREE.Mesh(
        new THREE.BoxGeometry(machW, 0.85, 1.6),
        new THREE.MeshStandardMaterial({ color: 0xd6bfa2, roughness: 0.5, transparent: true, opacity: 0.62, depthWrite: false })
      );
      machMesh.position.set(0, 0.5, 0);
      machMesh.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(machW, 0.85, 1.6)),
        new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.65 })
      ));
      roofGroup.add(machMesh);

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

      var sCount = ts.shaftCount || 1;
      totalElevators += sCount;
      var shaftGap = 0.70;
      var shaftStartX = ts.x - ((sCount - 1) * shaftGap) / 2;

      for (var s = 0; s < sCount; s++) {
        var sx = shaftStartX + s * shaftGap;

        var shaftGeo = new THREE.BoxGeometry(0.54, 1, 0.70);
        var shaftMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.16,
          roughness: 0.12,
          metalness: 0.6,
          depthWrite: false,
        });
        var shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
        shaftMesh.position.set(sx, 0, 0);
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

        var cabGeo = new THREE.BoxGeometry(0.44, 0.76, 0.58);
        var cabMat = new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0x22c55e,
          emissiveIntensity: 0.95,
          roughness: 0.2,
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

    // Equipment 3D beacons on 'equipos' layer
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
    updateHud(
      (towerCount >= 2 ? towerCount + ' Torres · ' : '') +
      'Niveles ' + rangeTxt + ' · ' +
      totalHabs + ' deptos/of · ' +
      totalElevators + (totalElevators === 1 ? ' ascensor activo' : ' ascensores activos')
    );

    var sceneSig = String((payload && payload.edificioId) || '') + '|' + String((payload && payload.selectedTower) || 'ALL') + '|' + niveles.length;
    if (sceneSig !== lastSceneSignature) {
      lastSceneSignature = sceneSig;
      var midRank = (minRank + maxRank) / 2;
      camState.targetY = Math.max(0.8, midRank * (BASE_GAP + explodeFactor * EXPLODE_EXTRA_GAP));
      camState.radius = Math.max(26, Math.min(54, (maxRank - minRank) * 2.3 + (multiTower || isAnibal ? 22 : 11)));
    }

    applyPositionsImmediate();
    updateCameraTransform();
  }

  function applyPositionsImmediate() {
    floorRecords.forEach(function (rec) {
      rec.group.position.y = rankToY(rec.rank, explodeFactor);
      if (!rec.isSprite) rec.group.position.z = rec.baseTargetZ;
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
      camState.radius = Math.max(11, Math.min(72, camState.radius + (e.deltaY > 0 ? 2.0 : -2.0)));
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
    siteGroup = null;
  }

  window.GcoBuilding3D = {
    init: init,
    update: update,
    setExplode: setExplode,
    setAutoRotate: setAutoRotate,
    setShowSite: setShowSite,
    setCameraPreset: setCameraPreset,
    resize: resize,
    setActive: setActive,
    dispose: dispose,
  };
})();
