import * as THREE from 'three';
import { BoxCollider } from '../physics/VehiclePhysics';
import { EnvironmentManager } from './EnvironmentManager';

export interface TrafficLightNode {
  x: number;
  z: number;
  nsRedMesh: THREE.Mesh;
  nsGreenMesh: THREE.Mesh;
  ewRedMesh: THREE.Mesh;
  ewGreenMesh: THREE.Mesh;
}

export interface InteractiveZone {
  type: 'gas' | 'repair';
  name: string;
  x: number;
  z: number;
  radius: number;
}

export interface MinimapRoad {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
}

export interface MinimapBuilding {
  x: number;
  z: number;
  w: number;
  d: number;
  color: string;
}

export interface WorldData {
  colliders: BoxCollider[];
  zones: InteractiveZone[];
  trafficLights: TrafficLightNode[];
  streetLightBulbs: THREE.MeshStandardMaterial[];
  minimapRoads: MinimapRoad[];
  minimapBuildings: MinimapBuilding[];
  nsLightGreen: boolean; // true = N/S green, E/W red; false = opposite
  update: (elapsedTime: number, isNight: boolean) => void;
}

function createRoadSignTexture(label: string, bg: string, fg: string, border: string, circle = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  if (circle) {
    ctx.fillStyle = border;
    ctx.beginPath();
    ctx.arc(128, 128, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(128, 128, 94, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = bg;
    ctx.fillRect(8, 36, 240, 184);
    ctx.strokeStyle = border;
    ctx.lineWidth = 12;
    ctx.strokeRect(14, 42, 228, 172);
  }

  ctx.fillStyle = fg;
  ctx.font = label.length > 4 ? 'bold 34px "Segoe UI", Arial' : 'bold 92px "Segoe UI", Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 132);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createUzbekTileTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0d9488';
  ctx.fillRect(0, 0, 256, 256);

  // Traditional Uzbek geometric star pattern
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 4;
  for (let gx = 0; gx < 256; gx += 64) {
    for (let gy = 0; gy < 256; gy += 64) {
      ctx.strokeRect(gx + 6, gy + 6, 52, 52);
      ctx.beginPath();
      ctx.moveTo(gx + 32, gy + 4);
      ctx.lineTo(gx + 60, gy + 32);
      ctx.lineTo(gx + 32, gy + 60);
      ctx.lineTo(gx + 4, gy + 32);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(gx + 27, gy + 27, 10, 10);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAsphaltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#262930';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle grain
  for (let i = 0; i < 4000; i++) {
    const shade = 30 + Math.floor(Math.random() * 25);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // Lane markings
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(10, 0, 8, 512);
  ctx.fillRect(494, 0, 8, 512);

  // Dashed center lines
  ctx.fillStyle = '#facc15';
  ctx.fillRect(252, 0, 8, 512);
  ctx.fillStyle = '#e5e7eb';
  for (let y = 20; y < 512; y += 64) {
    ctx.fillRect(130, y, 6, 32);
    ctx.fillRect(376, y, 6, 32);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBuildingFacadeTexture(baseColor: string, windowColor: string, floors: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 512);

  const cols = 6;
  const rows = Math.max(4, floors);
  const cw = 256 / cols;
  const ch = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const lit = Math.random() > 0.35;
      ctx.fillStyle = lit ? windowColor : '#111827';
      ctx.fillRect(col * cw + 8, r * ch + 8, cw - 16, ch - 16);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class WorldBuilder {
  static build(scene: THREE.Scene, env: EnvironmentManager): WorldData {
    const colliders: BoxCollider[] = [];
    const zones: InteractiveZone[] = [];
    const trafficLights: TrafficLightNode[] = [];
    const streetLightBulbs: THREE.MeshStandardMaterial[] = [];
    const minimapRoads: MinimapRoad[] = [];
    const minimapBuildings: MinimapBuilding[] = [];

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // =========================================================
    // 1. GROUND & COUNTRYSIDE BASE
    // =========================================================
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x3b5234,
      roughness: 0.95,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    worldGroup.add(ground);

    // City concrete urban core slab
    const urbanSlab = new THREE.Mesh(
      new THREE.PlaneGeometry(720, 720),
      new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.92 })
    );
    urbanSlab.rotation.x = -Math.PI / 2;
    urbanSlab.position.y = 0.01;
    urbanSlab.receiveShadow = true;
    worldGroup.add(urbanSlab);

    // =========================================================
    // 2. ROAD NETWORK (TASHKENT AVENUES + HIGHWAY + RING ROAD)
    // =========================================================
    const asphaltTex = createAsphaltTexture();
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.84,
      metalness: 0.08,
    });
    env.registerRoadMaterial(roadMat);

    const addRoad = (x1: number, z1: number, x2: number, z2: number, width = 20) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const texClone = asphaltTex.clone();
      texClone.needsUpdate = true;
      texClone.repeat.set(1, Math.max(1, Math.round(len / 32)));
      const mat = roadMat.clone();
      mat.map = texClone;
      env.registerRoadMaterial(mat);

      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, len), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = -Math.atan2(dx, dz);
      mesh.position.set((x1 + x2) * 0.5, 0.03, (z1 + z2) * 0.5);
      mesh.receiveShadow = true;
      worldGroup.add(mesh);

      minimapRoads.push({ x1, z1, x2, z2, width });
    };

    const gridCoords = [-320, -160, 0, 160, 320];
    // North-South & East-West city avenues
    for (const c of gridCoords) {
      addRoad(c, -340, c, 340, c === 0 ? 24 : 20);
      addRoad(-340, c, 340, c, c === 0 ? 24 : 20);
    }

    // Tashkent -> Samarkand Northern Highway (X = 0, Z = 320 -> 820)
    addRoad(0, 320, 0, 820, 26);

    // Outer Highway Loop (-620 .. +620)
    addRoad(-620, 620, 620, 620, 24);
    addRoad(-620, -620, 620, -620, 24);
    addRoad(-620, -620, -620, 620, 24);
    addRoad(620, -620, 620, 620, 24);
    // Connectors from city ring to outer highway
    addRoad(0, -320, 0, -620, 22);
    addRoad(-320, 0, -620, 0, 22);
    addRoad(320, 0, 620, 0, 22);

    // =========================================================
    // 3. DRIFT ARENA ("ASAKA DRIFT PARK") AT (-480, -480)
    // =========================================================
    const driftPadMat = new THREE.MeshStandardMaterial({ color: 0x1f242d, roughness: 0.78, metalness: 0.12 });
    env.registerRoadMaterial(driftPadMat);
    const driftPad = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), driftPadMat);
    driftPad.rotation.x = -Math.PI / 2;
    driftPad.position.set(-480, 0.025, -480);
    driftPad.receiveShadow = true;
    worldGroup.add(driftPad);
    minimapRoads.push({ x1: -560, z1: -480, x2: -400, z2: -480, width: 140 });

    // Drift Arena containers & clipping pillars
    const containerMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 });
    const containerMatBlue = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55 });
    const addBoxObstacle = (x: number, z: number, w: number, h: number, d: number, mat: THREE.Material, tag = 'building', mapColor = '#334155') => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, h / 2, z);
      m.castShadow = true;
      m.receiveShadow = true;
      worldGroup.add(m);
      colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, tag });
      minimapBuildings.push({ x, z, w, d, color: mapColor });
    };

    addBoxObstacle(-555, -540, 14, 3.2, 4, containerMat, 'barrier', '#dc2626');
    addBoxObstacle(-405, -420, 14, 3.2, 4, containerMatBlue, 'barrier', '#1d4ed8');
    addBoxObstacle(-480, -480, 7, 1.4, 7, new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }), 'barrier', '#eab308');

    // =========================================================
    // 4. TASHKENT TV TOWER LANDMARK (X: 80, Z: 240)
    // =========================================================
    const tvGroup = new THREE.Group();
    tvGroup.position.set(80, 0, 240);
    const towerBase = new THREE.Mesh(
      new THREE.CylinderGeometry(7, 12, 18, 8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 })
    );
    towerBase.position.y = 9;
    const towerLegs = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 7.5, 45, 6),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.4, metalness: 0.3 })
    );
    towerLegs.position.y = 38;
    const towerDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(9.5, 7.5, 9, 16),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x38bdf8, emissiveIntensity: 0.35 })
    );
    towerDeck.position.y = 64;
    const towerSpire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 2.6, 70, 10),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.6, roughness: 0.3 })
    );
    towerSpire.position.y = 102;
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(1.3, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 3 })
    );
    beacon.position.y = 138;
    tvGroup.add(towerBase, towerLegs, towerDeck, towerSpire, beacon);
    worldGroup.add(tvGroup);
    colliders.push({ minX: 68, maxX: 92, minZ: 228, maxZ: 252, tag: 'landmark' });
    minimapBuildings.push({ x: 80, z: 240, w: 24, d: 24, color: '#0ea5e9' });

    // =========================================================
    // 5. CHORSU TRADITIONAL UZBEK ARCHITECTURE (X: -240, Z: 80)
    // =========================================================
    const uzbekTileTex = createUzbekTileTexture();
    const uzbekTileMat = new THREE.MeshStandardMaterial({ map: uzbekTileTex, roughness: 0.45 });
    const sandBrickMat = new THREE.MeshStandardMaterial({ color: 0xd6b88d, roughness: 0.85 });
    const turquoiseDomeMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.28, metalness: 0.25 });

    // Grand Chorsu Bazaar Dome
    const chorsuBase = new THREE.Mesh(new THREE.CylinderGeometry(28, 30, 10, 16), sandBrickMat);
    chorsuBase.position.set(-240, 5, 80);
    chorsuBase.castShadow = true;
    const chorsuDome = new THREE.Mesh(new THREE.SphereGeometry(26, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), turquoiseDomeMat);
    chorsuDome.position.set(-240, 9.5, 80);
    chorsuDome.castShadow = true;
    const chorsuFinial = new THREE.Mesh(new THREE.ConeGeometry(1.5, 6, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.8 }));
    chorsuFinial.position.set(-240, 37, 80);
    worldGroup.add(chorsuBase, chorsuDome, chorsuFinial);
    colliders.push({ minX: -268, maxX: -212, minZ: 52, maxZ: 108, tag: 'landmark' });
    minimapBuildings.push({ x: -240, z: 80, w: 56, d: 56, color: '#06b6d4' });

    // Madrasah Peshtoq Portal next to Chorsu
    addBoxObstacle(-240, 125, 34, 18, 10, uzbekTileMat, 'landmark', '#0d9488');

    // =========================================================
    // 6. TASHKENT CITY SKYSCRAPERS & SHOPPING MALL
    // =========================================================
    const glassTowerTex = createBuildingFacadeTexture('#0f172a', '#38bdf8', 18);
    const warmTowerTex = createBuildingFacadeTexture('#1e293b', '#fde68a', 14);
    const mallTex = createBuildingFacadeTexture('#334155', '#f8fafc', 4);
    const panelTex = createBuildingFacadeTexture('#cbd5e1', '#1e293b', 9);
    const mahallaMat = new THREE.MeshStandardMaterial({ color: 0xc2a37a, roughness: 0.88 });

    // Modern Business Towers (+X, +Z quadrant)
    addBoxObstacle(240, 80, 38, 72, 34, new THREE.MeshStandardMaterial({ map: glassTowerTex, metalness: 0.55, roughness: 0.2 }), 'building', '#1d4ed8');
    addBoxObstacle(245, 225, 34, 58, 34, new THREE.MeshStandardMaterial({ map: warmTowerTex, metalness: 0.45, roughness: 0.25 }), 'building', '#334155');
    addBoxObstacle(85, 95, 36, 54, 30, new THREE.MeshStandardMaterial({ map: glassTowerTex, metalness: 0.5, roughness: 0.2 }), 'building', '#1e40af');

    // Shopping Center ("TOSHKENT MALL") + Parking Lot at (X: 240, Z: -80)
    addBoxObstacle(255, -80, 52, 16, 44, new THREE.MeshStandardMaterial({ map: mallTex, roughness: 0.4 }), 'building', '#475569');
    const mallParking = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 48),
      new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.85 })
    );
    mallParking.rotation.x = -Math.PI / 2;
    mallParking.position.set(205, 0.02, -80);
    worldGroup.add(mallParking);

    // Residential Apartment Blocks & Mahallas
    const blockCoords: Array<[number, number, number, number, number]> = [
      [-80, -80, 34, 28, 22],
      [-80, -230, 42, 32, 24],
      [80, -230, 42, 32, 24],
      [-240, -230, 44, 26, 26],
      [-240, -80, 36, 18, 26],
      [240, -230, 38, 28, 26],
      [-80, 235, 34, 30, 26],
      [-235, 235, 38, 24, 28],
    ];
    for (const [bx, bz, bw, bh, bd] of blockCoords) {
      const mat = bh > 22
        ? new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.75 })
        : mahallaMat;
      addBoxObstacle(bx, bz, bw, bh, bd, mat, 'building', bh > 22 ? '#64748b' : '#a88b63');
    }

    // =========================================================
    // 7. GAS STATIONS & CAR REPAIR SHOPS
    // =========================================================
    const buildGasStation = (gx: number, gz: number, name: string) => {
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(18, 1.2, 12),
        new THREE.MeshStandardMaterial({ color: 0x059669, emissive: 0x047857, emissiveIntensity: 0.35 })
      );
      canopy.position.set(gx, 4.8, gz);
      canopy.castShadow = true;
      worldGroup.add(canopy);

      for (const px of [-6, 6]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.8, 0.6), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
        pillar.position.set(gx + px, 2.4, gz);
        worldGroup.add(pillar);
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.6), new THREE.MeshStandardMaterial({ color: 0xe11d48 }));
        pump.position.set(gx + px * 0.45, 0.9, gz);
        worldGroup.add(pump);
        colliders.push({ minX: gx + px - 0.5, maxX: gx + px + 0.5, minZ: gz - 0.5, maxZ: gz + 0.5, tag: 'pump' });
      }
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(22, 16),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(gx, 0.025, gz);
      worldGroup.add(pad);
      zones.push({ type: 'gas', name, x: gx, z: gz, radius: 11 });
      minimapBuildings.push({ x: gx, z: gz, w: 18, d: 12, color: '#10b981' });
    };

    buildGasStation(42, 42, 'UZBEKNEFTEGAZ AZS #1');
    buildGasStation(-36, 480, 'MAGISTRAL AZS #2');

    // Car Repair Shop ("AVTOSERVIS")
    const repX = -46;
    const repZ = -46;
    addBoxObstacle(repX - 10, repZ, 8, 5.5, 14, new THREE.MeshStandardMaterial({ color: 0x1e293b }), 'building', '#ef4444');
    const repRoof = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.8, 14),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.3 })
    );
    repRoof.position.set(repX + 2, 4.8, repZ);
    worldGroup.add(repRoof);
    const repPad = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 14),
      new THREE.MeshStandardMaterial({ color: 0x334155 })
    );
    repPad.rotation.x = -Math.PI / 2;
    repPad.position.set(repX + 3, 0.025, repZ);
    worldGroup.add(repPad);
    zones.push({ type: 'repair', name: 'AVTOSERVIS & GARAGE', x: repX + 3, z: repZ, radius: 9 });

    // =========================================================
    // 8. WORKING TRAFFIC LIGHTS, STREETLIGHTS & UZBEK SIGNS
    // =========================================================
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x374151, metalness: 0.6, roughness: 0.4 });
    const intersections: Array<[number, number]> = [
      [0, 0],
      [160, 0],
      [-160, 0],
      [0, 160],
      [0, -160],
      [160, 160],
      [-160, 160],
      [160, -160],
      [-160, -160],
    ];

    for (const [ix, iz] of intersections) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8), poleMat);
      pole.position.set(ix + 13, 3.1, iz + 13);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.18, 0.18), poleMat);
      arm.position.set(ix + 10.8, 5.8, iz + 13);
      worldGroup.add(pole, arm);

      const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.4, 0.6), new THREE.MeshStandardMaterial({ color: 0x111827 }));
      box.position.set(ix + 9, 5.4, iz + 13);
      worldGroup.add(box);

      const nsRedMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2222 }));
      nsRedMesh.position.set(ix + 9, 5.75, iz + 12.65);
      const nsGreenMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22ff55 }));
      nsGreenMesh.position.set(ix + 9, 5.05, iz + 12.65);

      const ewRedMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2222 }));
      ewRedMesh.position.set(ix + 8.65, 5.75, iz + 13);
      const ewGreenMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22ff55 }));
      ewGreenMesh.position.set(ix + 8.65, 5.05, iz + 13);

      worldGroup.add(nsRedMesh, nsGreenMesh, ewRedMesh, ewGreenMesh);
      trafficLights.push({ x: ix, z: iz, nsRedMesh, nsGreenMesh, ewRedMesh, ewGreenMesh });
    }

    // Streetlights along main avenues (instanced-friendly lightweight poles)
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0,
    });
    streetLightBulbs.push(bulbMat);

    for (let z = -300; z <= 760; z += 55) {
      if (Math.abs(z % 160) < 18) continue;
      for (const sx of [-13.5, 13.5]) {
        const sPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7.2, 6), poleMat);
        sPole.position.set(sx, 3.6, z);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.2, 0.4), bulbMat);
        lamp.position.set(sx - Math.sign(sx) * 0.6, 7.1, z);
        worldGroup.add(sPole, lamp);
      }
    }

    // Uzbek Road Signs
    const addRoadSign = (x: number, z: number, rotY: number, label: string, bg: string, fg: string, border: string, circle = true) => {
      const sPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 6), poleMat);
      sPole.position.set(x, 1.6, z);
      const plate = new THREE.Mesh(
        new THREE.PlaneGeometry(1.1, 1.1),
        new THREE.MeshBasicMaterial({ map: createRoadSignTexture(label, bg, fg, border, circle), transparent: true, side: THREE.DoubleSide })
      );
      plate.position.set(x, 3.1, z);
      plate.rotation.y = rotY;
      worldGroup.add(sPole, plate);
    };

    addRoadSign(13.5, 45, 0, '60', '#ffffff', '#111827', '#dc2626', true);
    addRoadSign(-13.5, -45, Math.PI, '60', '#ffffff', '#111827', '#dc2626', true);
    addRoadSign(14.5, 345, 0, '110', '#ffffff', '#111827', '#dc2626', true);
    addRoadSign(14.5, 370, 0, 'SAMARQAND', '#1d4ed8', '#ffffff', '#ffffff', false);
    addRoadSign(-14.5, 330, Math.PI, 'TOSHKENT', '#ffffff', '#111827', '#111827', false);
    addRoadSign(182, -75, -Math.PI / 2, 'P', '#1d4ed8', '#ffffff', '#ffffff', false);

    // =========================================================
    // 9. TREES (CHINOR / PLANE TREES) & CHIMGAN MOUNTAINS
    // =========================================================
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6b32, roughness: 0.85 });

    const treePositions: Array<[number, number]> = [];
    for (let z = -290; z <= 290; z += 45) {
      if (Math.abs(z % 160) < 22) continue;
      treePositions.push([-16, z], [16, z], [-176, z], [176, z]);
    }
    for (const [tx, tz] of treePositions) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 3.2, 6), trunkMat);
      trunk.position.set(tx, 1.6, tz);
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(2.4, 0), leafMat);
      canopy.position.set(tx, 4.4, tz);
      canopy.castShadow = true;
      worldGroup.add(trunk, canopy);
    }

    // Chimgan Mountains Ring on the Horizon
    const mtnMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.92, flatShading: true });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8, flatShading: true });
    for (let i = 0; i < 34; i++) {
      const ang = (i / 34) * Math.PI * 2;
      const dist = 920 + (i % 3) * 85;
      const mx = Math.cos(ang) * dist;
      const mz = Math.sin(ang) * dist;
      const h = 110 + (i % 5) * 42;
      const r = 110 + (i % 4) * 30;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mtnMat);
      peak.position.set(mx, h * 0.45, mz);
      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.38, h * 0.38, 7), snowMat);
      snowCap.position.set(mx, h * 0.76, mz);
      worldGroup.add(peak, snowCap);
    }

    const data: WorldData = {
      colliders,
      zones,
      trafficLights,
      streetLightBulbs,
      minimapRoads,
      minimapBuildings,
      nsLightGreen: true,
      update: (elapsedTime: number, isNight: boolean) => {
        // 12s cycle: 10s green, 2s yellow/switch feel
        const cycle = elapsedTime % 16;
        const nsGreen = cycle < 8;
        data.nsLightGreen = nsGreen;

        for (const tl of trafficLights) {
          (tl.nsGreenMesh.material as THREE.MeshBasicMaterial).color.setHex(nsGreen ? 0x22ff55 : 0x113311);
          (tl.nsRedMesh.material as THREE.MeshBasicMaterial).color.setHex(nsGreen ? 0x331111 : 0xff2222);
          (tl.ewGreenMesh.material as THREE.MeshBasicMaterial).color.setHex(!nsGreen ? 0x22ff55 : 0x113311);
          (tl.ewRedMesh.material as THREE.MeshBasicMaterial).color.setHex(!nsGreen ? 0x331111 : 0xff2222);
        }

        bulbMat.emissiveIntensity = isNight ? 2.2 : 0;
      },
    };

    return data;
  }
}
