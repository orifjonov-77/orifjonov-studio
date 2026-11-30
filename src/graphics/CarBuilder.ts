import * as THREE from 'three';
import { CarCustomization, CarModelSpec, HeadlightTint, RimStyle, SpoilerStyle } from '../types/game';

export interface BuiltCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group; // Pitch/roll suspension pivot
  steeringWheel: THREE.Object3D;
  wheelSteerFL: THREE.Group;
  wheelSteerFR: THREE.Group;
  wheelSpinFL: THREE.Group;
  wheelSpinFR: THREE.Group;
  wheelSpinRL: THREE.Group;
  wheelSpinRR: THREE.Group;
  headlightMeshes: THREE.MeshStandardMaterial[];
  taillightMaterial: THREE.MeshStandardMaterial;
  reverseLightMaterial: THREE.MeshStandardMaterial;
  headlightLeft?: THREE.SpotLight;
  headlightRight?: THREE.SpotLight;
  headlightBeamGroup: THREE.Group;
  setHeadlights: (on: boolean) => void;
  setBraking: (braking: boolean) => void;
  setReversing: (reversing: boolean) => void;
}

const HEADLIGHT_COLORS: Record<HeadlightTint, number> = {
  halogen: 0xffe4a8,
  xenon: 0xbfe4ff,
  led_white: 0xf4f9ff,
  amber: 0xffaa22,
  crimson: 0xff2244,
};

function createUzbekPlateTexture(region: string, numberText: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;

  // White plate base + black border
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 104);

  // Region box divider
  ctx.fillStyle = '#111827';
  ctx.fillRect(104, 8, 4, 96);

  // Region code (e.g., 01)
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 62px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((region || '01').slice(0, 2), 56, 59);

  // Plate characters
  ctx.font = 'bold 60px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText((numberText || 'A 777 AA').toUpperCase().slice(0, 10), 278, 59);

  // Right side: Uzbek flag stripes + UZ
  const fx = 444;
  ctx.fillStyle = '#0099b5';
  ctx.fillRect(fx, 14, 52, 14);
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(fx, 28, 52, 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(fx, 31, 52, 12);
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(fx, 43, 52, 3);
  ctx.fillStyle = '#1eb53a';
  ctx.fillRect(fx, 46, 52, 14);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('UZ', fx + 26, 84);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createExtrudedProfile(
  points: Array<[number, number]>,
  width: number,
  bevelSize = 0.03
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.05, width - bevelSize * 2),
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Center extrusion depth around 0 and orient X_2d -> +Z_world (forward)
  geo.translate(0, 0, -(width - bevelSize * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildWheelMesh(
  radius: number,
  width: number,
  rimStyle: RimStyle,
  isLeft: boolean
): THREE.Group {
  const wheel = new THREE.Group();

  // Tire
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16181d,
    roughness: 0.85,
    metalness: 0.05,
  });
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheel.add(tire);

  // Sidewall bevel ring
  const sideGeo = new THREE.TorusGeometry(radius * 0.82, width * 0.16, 10, 24);
  sideGeo.rotateY(Math.PI / 2);
  const sideOut = new THREE.Mesh(sideGeo, tireMat);
  sideOut.position.x = (isLeft ? 1 : -1) * (width * 0.36);
  wheel.add(sideOut);

  // Brake disc & caliper inside
  const discMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.85, roughness: 0.3 });
  const discGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width * 0.18, 18);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, discMat);
  wheel.add(disc);

  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.4, roughness: 0.4 });
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(width * 0.25, radius * 0.28, radius * 0.18), caliperMat);
  caliper.position.set(0, radius * 0.22, -radius * 0.24);
  wheel.add(caliper);

  // Rim styling
  const rimRadius = radius * 0.65;
  const outX = (isLeft ? 1 : -1) * (width * 0.48);
  let rimColor = 0xd1d5db;
  let spokeCount = 5;
  if (rimStyle === 'drift_dish') {
    rimColor = 0xd97706;
    spokeCount = 6;
  } else if (rimStyle === 'multispoke') {
    rimColor = 0xe5e7eb;
    spokeCount = 10;
  } else if (rimStyle === 'suv_offroad') {
    rimColor = 0x374151;
    spokeCount = 6;
  } else if (rimStyle === 'sport5') {
    rimColor = 0x1f2937;
    spokeCount = 5;
  }

  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    metalness: 0.85,
    roughness: 0.22,
  });

  // Outer rim barrel
  const barrelGeo = new THREE.TorusGeometry(rimRadius, width * 0.08, 8, 22);
  barrelGeo.rotateY(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, rimMat);
  barrel.position.x = outX;
  wheel.add(barrel);

  // Center hub cap
  const hubGeo = new THREE.CylinderGeometry(rimRadius * 0.28, rimRadius * 0.28, width * 0.12, 14);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimMat);
  hub.position.x = outX * 0.96;
  wheel.add(hub);

  if (rimStyle === 'stock') {
    // Classic hubcap dish with small vent holes look
    const capGeo = new THREE.CylinderGeometry(rimRadius * 0.92, rimRadius * 0.92, width * 0.06, 18);
    capGeo.rotateZ(Math.PI / 2);
    const cap = new THREE.Mesh(capGeo, rimMat);
    cap.position.x = outX * 0.94;
    wheel.add(cap);

    const centerDot = new THREE.Mesh(
      new THREE.CylinderGeometry(rimRadius * 0.22, rimRadius * 0.22, width * 0.12, 12).rotateZ(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.5, roughness: 0.4 })
    );
    centerDot.position.x = outX * 0.98;
    wheel.add(centerDot);
  } else {
    // Spokes
    const spokeThick = rimStyle === 'multispoke' ? rimRadius * 0.09 : rimRadius * 0.16;
    for (let i = 0; i < spokeCount; i++) {
      const ang = (i / spokeCount) * Math.PI * 2;
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.08, rimRadius * 0.92, spokeThick),
        rimMat
      );
      spoke.position.set(
        outX * 0.94,
        Math.cos(ang) * rimRadius * 0.48,
        Math.sin(ang) * rimRadius * 0.48
      );
      spoke.rotation.x = ang;
      wheel.add(spoke);
    }
  }

  return wheel;
}

export class CarBuilder {
  static build(
    spec: CarModelSpec,
    custom: CarCustomization,
    options: { addSpotLights?: boolean; highDetail?: boolean } = {}
  ): BuiltCarRig {
    const addSpotLights = options.addSpotLights ?? true;
    const highDetail = options.highDetail ?? true;

    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const L = spec.length;
    const W = spec.width;
    const H = spec.height;
    const halfL = L / 2;
    const halfW = W / 2;

    const bottomY = spec.rideHeight;
    const beltY = bottomY + (H - spec.rideHeight) * spec.beltlineRatio;
    const roofY = H;

    const frontZ = halfL;
    const rearZ = -halfL;
    const hoodEndZ = frontZ - L * spec.hoodLengthRatio;
    const cabinRearZ = hoodEndZ - L * spec.cabinLengthRatio;

    // Materials
    const metalness = custom.paintFinish === 'metallic' ? 0.78 : custom.paintFinish === 'gloss' ? 0.35 : 0.04;
    const roughness = custom.paintFinish === 'metallic' ? 0.18 : custom.paintFinish === 'gloss' ? 0.10 : 0.68;

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(custom.color),
      metalness,
      roughness,
      clearcoat: custom.paintFinish !== 'matte' ? 0.85 : 0.05,
      clearcoatRoughness: 0.12,
    });

    const trimDarkMat = new THREE.MeshStandardMaterial({
      color: 0x12141a,
      metalness: 0.35,
      roughness: 0.65,
    });

    const chromeMat = new THREE.MeshStandardMaterial({
      color: spec.chromeTrim ? 0xe5e7eb : 0x262932,
      metalness: spec.chromeTrim ? 0.92 : 0.3,
      roughness: spec.chromeTrim ? 0.14 : 0.6,
    });

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1220,
      metalness: 0.1,
      roughness: 0.08,
      transparent: true,
      opacity: 0.48,
    });

    const hlColor = HEADLIGHT_COLORS[custom.headlightTint] || 0xf4f9ff;
    const headlightMat = new THREE.MeshStandardMaterial({
      color: hlColor,
      emissive: hlColor,
      emissiveIntensity: 0.4,
      roughness: 0.15,
      metalness: 0.2,
    });

    const taillightMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.6,
      roughness: 0.2,
    });

    const reverseLightMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0xffffff,
      emissiveIntensity: 0.0,
      roughness: 0.2,
    });

    // =========================================================
    // 1. UNDERBODY & WHEEL WELLS
    // =========================================================
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.84, 0.12, L * 0.9),
      trimDarkMat
    );
    chassis.position.set(0, bottomY + 0.04, 0);
    bodyGroup.add(chassis);

    const wb = spec.wheelbase;
    const frontAxleZ = wb * 0.48;
    const rearAxleZ = -wb * 0.52;

    // Dark wheel well arches
    if (highDetail) {
      for (const az of [frontAxleZ, rearAxleZ]) {
        for (const side of [-1, 1]) {
          const well = new THREE.Mesh(
            new THREE.CylinderGeometry(spec.wheelRadius * 1.18, spec.wheelRadius * 1.18, spec.wheelWidth * 1.35, 16, 1, false, 0, Math.PI),
            trimDarkMat
          );
          well.rotation.z = Math.PI / 2;
          well.position.set(side * (halfW - spec.wheelWidth * 0.55), spec.wheelRadius * 0.95, az);
          bodyGroup.add(well);
        }
      }
    }

    // =========================================================
    // 2. LOWER BODY SHELL (DISTINCT SILHOUETTE PER CAR)
    // =========================================================
    const noseDrop = (beltY - bottomY) * (0.14 + spec.noseSlope * 0.26);
    const frontHoodY = beltY - noseDrop;
    const rearDeckY =
      spec.bodyStyle === 'microvan' || spec.bodyStyle === 'full_suv' || spec.bodyStyle === 'family_suv'
        ? beltY + 0.02
        : spec.bodyStyle === 'minitruck'
        ? bottomY + 0.42
        : beltY - 0.02;

    const lowerPts: Array<[number, number]> =
      spec.bodyStyle === 'minitruck'
        ? [
            [rearZ + 0.04, bottomY + 0.08],
            [frontZ - 0.08, bottomY + 0.08],
            [frontZ, bottomY + 0.25],
            [frontZ - 0.04, frontHoodY],
            [hoodEndZ, beltY],
            [cabinRearZ, beltY],
            [cabinRearZ - 0.04, rearDeckY],
            [rearZ, rearDeckY],
          ]
        : [
            [rearZ + 0.06, bottomY + 0.06],
            [frontZ - 0.08, bottomY + 0.05],
            [frontZ, bottomY + 0.22],
            [frontZ - 0.04 - spec.noseSlope * 0.14, frontHoodY],
            [hoodEndZ, beltY + 0.01],
            [cabinRearZ, beltY + 0.01],
            [rearZ + 0.03, rearDeckY],
            [rearZ, bottomY + 0.22],
          ];

    const lowerBodyMesh = new THREE.Mesh(createExtrudedProfile(lowerPts, W * 0.98, 0.04), paintMat);
    lowerBodyMesh.castShadow = true;
    lowerBodyMesh.receiveShadow = true;
    bodyGroup.add(lowerBodyMesh);

    // Sculpted side fenders / beltline flare
    const flareMesh = new THREE.Mesh(
      new THREE.BoxGeometry(W * 1.0, (beltY - bottomY) * 0.42, L * 0.86),
      paintMat
    );
    flareMesh.position.set(0, bottomY + (beltY - bottomY) * 0.56, 0);
    flareMesh.castShadow = true;
    bodyGroup.add(flareMesh);

    // Hood power bulge on modern/exec sedans & SUVs
    if (spec.hoodLengthRatio > 0.24) {
      const hoodBulge = new THREE.Mesh(
        new THREE.BoxGeometry(W * 0.58, 0.05, L * spec.hoodLengthRatio * 0.85),
        paintMat
      );
      hoodBulge.position.set(0, (frontHoodY + beltY) * 0.5 + 0.01, (frontZ + hoodEndZ) * 0.5);
      hoodBulge.rotation.x = Math.atan2(beltY - frontHoodY, frontZ - hoodEndZ) * 0.85;
      bodyGroup.add(hoodBulge);
    }

    // Labo flatbed cargo walls
    if (spec.bodyStyle === 'minitruck') {
      const bedLen = cabinRearZ - rearZ - 0.12;
      const bedCenterZ = (cabinRearZ + rearZ) * 0.5;
      const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(W * 0.94, 0.08, bedLen), trimDarkMat);
      bedFloor.position.set(0, rearDeckY + 0.02, bedCenterZ);
      bodyGroup.add(bedFloor);

      for (const sx of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, bedLen), paintMat);
        wall.position.set(sx * (halfW - 0.05), rearDeckY + 0.20, bedCenterZ);
        bodyGroup.add(wall);
      }
      const tailGate = new THREE.Mesh(new THREE.BoxGeometry(W * 0.94, 0.34, 0.06), paintMat);
      tailGate.position.set(0, rearDeckY + 0.20, rearZ + 0.06);
      bodyGroup.add(tailGate);
    }

    // =========================================================
    // 3. CABIN GREENHOUSE & TINTED GLASS
    // =========================================================
    const windRake = L * (0.09 + spec.noseSlope * 0.12);
    const rearRake = L * (0.06 + spec.rearSlope * 0.18);
    const roofFrontZ = hoodEndZ - windRake;
    const roofRearZ = Math.max(rearZ + 0.14, cabinRearZ + rearRake);

    const cabinPts: Array<[number, number]> = [
      [cabinRearZ - 0.03, beltY - 0.02],
      [hoodEndZ + 0.03, beltY - 0.02],
      [roofFrontZ, roofY],
      [Math.min(roofFrontZ - 0.1, roofRearZ), roofY],
    ];

    const cabinW = W * spec.cabinTaper;
    const cabinShell = new THREE.Mesh(createExtrudedProfile(cabinPts, cabinW, 0.03), paintMat);
    cabinShell.castShadow = true;
    bodyGroup.add(cabinShell);

    // Glass wrap (windshield, side windows, rear window) slightly wider/taller in middle
    const glassPts: Array<[number, number]> = [
      [cabinRearZ + 0.02, beltY + 0.02],
      [hoodEndZ - 0.01, beltY + 0.02],
      [roofFrontZ - 0.04, roofY - 0.05],
      [Math.min(roofFrontZ - 0.14, roofRearZ + 0.04), roofY - 0.05],
    ];
    const glassMesh = new THREE.Mesh(createExtrudedProfile(glassPts, cabinW * 1.015, 0.01), glassMat);
    bodyGroup.add(glassMesh);

    // Front & rear windshield glass overlays for crisp reflection
    const wsAngle = Math.atan2(roofY - beltY, hoodEndZ - roofFrontZ);
    const wsLen = Math.hypot(roofY - beltY, hoodEndZ - roofFrontZ) * 0.92;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.88, 0.02, wsLen), glassMat);
    windshield.position.set(0, (beltY + roofY) * 0.5, (hoodEndZ + roofFrontZ) * 0.5 + 0.015);
    windshield.rotation.x = Math.PI / 2 - wsAngle;
    bodyGroup.add(windshield);

    // B-pillar & C-pillar dark window separators on sides
    if (highDetail) {
      const bPillarZ = (roofFrontZ + roofRearZ) * 0.52;
      const bPillar = new THREE.Mesh(
        new THREE.BoxGeometry(cabinW * 1.022, (roofY - beltY) * 0.86, 0.07),
        trimDarkMat
      );
      bPillar.position.set(0, (beltY + roofY) * 0.5, bPillarZ);
      bodyGroup.add(bPillar);
    }

    // Roof rails (Spark, SUVs)
    if (spec.roofRails) {
      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.04, 0.045, Math.max(0.4, roofFrontZ - roofRearZ - 0.1)),
          chromeMat
        );
        rail.position.set(sx * cabinW * 0.38, roofY + 0.025, (roofFrontZ + roofRearZ) * 0.5);
        bodyGroup.add(rail);
      }
    }

    // =========================================================
    // 4. INTERIOR: DASHBOARD, SEATS, STEERING WHEEL
    // =========================================================
    const dashZ = hoodEndZ - 0.24;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.86, 0.20, 0.28), trimDarkMat);
    dash.position.set(0, beltY - 0.02, dashZ);
    bodyGroup.add(dash);

    // Glowing instrument cluster
    const cluster = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.09),
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.75,
      })
    );
    cluster.position.set(cabinW * 0.24, beltY + 0.05, dashZ - 0.145);
    cluster.rotation.y = Math.PI;
    bodyGroup.add(cluster);

    // Seats
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x1e2028, roughness: 0.85 });
    for (const sx of [-1, 1]) {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.46, 0.10), seatMat);
      seatBack.position.set(sx * cabinW * 0.23, beltY + 0.05, dashZ - 0.56);
      seatBack.rotation.x = 0.16;
      bodyGroup.add(seatBack);

      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.08), seatMat);
      headrest.position.set(sx * cabinW * 0.23, beltY + 0.34, dashZ - 0.60);
      bodyGroup.add(headrest);
    }

    // Animated Steering Wheel (Left-hand drive: +X)
    const steeringPivot = new THREE.Group();
    steeringPivot.position.set(cabinW * 0.24, beltY + 0.06, dashZ - 0.24);
    steeringPivot.rotation.x = -0.35;
    const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 8, 18), trimDarkMat);
    const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.025, 10).rotateX(Math.PI / 2), trimDarkMat);
    const swSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.015), chromeMat);
    steeringPivot.add(swRim, swHub, swSpoke);
    bodyGroup.add(steeringPivot);

    // =========================================================
    // 5. BUMPERS, SIDE MIRRORS, DOOR HANDLES, EXHAUST
    // =========================================================
    const bumperMat = spec.brandGroup === 'uzbek_classic' && spec.chromeTrim ? chromeMat : spec.bodyStyle === 'wedge_hatch' ? trimDarkMat : paintMat;
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.99, 0.16, 0.12), bumperMat);
    frontBumper.position.set(0, bottomY + 0.14, frontZ - 0.02);
    bodyGroup.add(frontBumper);

    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.99, 0.16, 0.12), bumperMat);
    rearBumper.position.set(0, bottomY + 0.14, rearZ + 0.02);
    bodyGroup.add(rearBumper);

    // Side mirrors
    for (const sx of [-1, 1]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.10), spec.chromeTrim ? paintMat : trimDarkMat);
      mirror.position.set(sx * (halfW + 0.05), beltY + 0.06, hoodEndZ - 0.14);
      bodyGroup.add(mirror);
    }

    // Door handles & side trim strip
    if (highDetail) {
      for (const sx of [-1, 1]) {
        const handleF = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.028, 0.12), chromeMat);
        handleF.position.set(sx * (halfW + 0.005), beltY - 0.08, (hoodEndZ + cabinRearZ) * 0.5 + 0.15);
        bodyGroup.add(handleF);

        if (spec.bodyStyle !== 'minitruck' && spec.id !== 'vaz2108') {
          const handleR = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.028, 0.12), chromeMat);
          handleR.position.set(sx * (halfW + 0.005), beltY - 0.08, cabinRearZ + 0.25);
          bodyGroup.add(handleR);
        }
      }
    }

    // Exhaust pipe(s)
    const exPositions = spec.dualExhaust ? [-W * 0.28, W * 0.28] : [-W * 0.26];
    for (const ex of exPositions) {
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10).rotateX(Math.PI / 2),
        chromeMat
      );
      pipe.position.set(ex, bottomY + 0.06, rearZ - 0.02);
      bodyGroup.add(pipe);
    }

    // =========================================================
    // 6. FRONT GRILLE & HEADLIGHTS (MODEL-SPECIFIC)
    // =========================================================
    const faceY = (bottomY + 0.22 + frontHoodY) * 0.54;
    const faceZ = frontZ + 0.005;

    this.addFrontGrille(bodyGroup, spec, faceY, faceZ, W, trimDarkMat, chromeMat);
    this.addHeadlights(bodyGroup, spec, faceY, faceZ, W, headlightMat);

    // =========================================================
    // 7. TAILLIGHTS (MODEL-SPECIFIC)
    // =========================================================
    const rearFaceY = (bottomY + 0.22 + rearDeckY) * 0.56;
    const rearFaceZ = rearZ - 0.005;
    this.addTaillights(bodyGroup, spec, rearFaceY, rearFaceZ, W, taillightMat, reverseLightMat);

    // =========================================================
    // 8. UZBEK LICENSE PLATES (FRONT & REAR)
    // =========================================================
    const plateTex = createUzbekPlateTexture(custom.plateRegion, custom.plateNumber);
    const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });

    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.10), plateMat);
    frontPlate.position.set(0, bottomY + 0.14, frontZ + 0.045);
    bodyGroup.add(frontPlate);

    const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.10), plateMat);
    rearPlate.position.set(0, bottomY + 0.16, rearZ - 0.045);
    rearPlate.rotation.y = Math.PI;
    bodyGroup.add(rearPlate);

    // =========================================================
    // 9. CUSTOM SPOILER
    // =========================================================
    if (custom.spoiler !== 'none' && spec.bodyStyle !== 'microvan' && spec.bodyStyle !== 'minitruck') {
      this.addSpoiler(bodyGroup, custom.spoiler, rearZ, rearDeckY, roofY, W, paintMat, trimDarkMat);
    }

    // =========================================================
    // 10. 4 WHEELS (STEERABLE FRONT + SPINNING ALL)
    // =========================================================
    const halfTrack = spec.trackWidth / 2;
    const wheelY = spec.wheelRadius;

    const wheelSteerFL = new THREE.Group();
    wheelSteerFL.position.set(halfTrack, wheelY, frontAxleZ);
    const wheelSpinFL = buildWheelMesh(spec.wheelRadius, spec.wheelWidth, custom.rimStyle, true);
    wheelSteerFL.add(wheelSpinFL);
    root.add(wheelSteerFL);

    const wheelSteerFR = new THREE.Group();
    wheelSteerFR.position.set(-halfTrack, wheelY, frontAxleZ);
    const wheelSpinFR = buildWheelMesh(spec.wheelRadius, spec.wheelWidth, custom.rimStyle, false);
    wheelSteerFR.add(wheelSpinFR);
    root.add(wheelSteerFR);

    const wheelSpinRL = buildWheelMesh(spec.wheelRadius, spec.wheelWidth, custom.rimStyle, true);
    wheelSpinRL.position.set(halfTrack, wheelY, rearAxleZ);
    root.add(wheelSpinRL);

    const wheelSpinRR = buildWheelMesh(spec.wheelRadius, spec.wheelWidth, custom.rimStyle, false);
    wheelSpinRR.position.set(-halfTrack, wheelY, rearAxleZ);
    root.add(wheelSpinRR);

    // =========================================================
    // 11. REALISTIC SPOTLIGHTS & BEAM CONES
    // =========================================================
    const headlightBeamGroup = new THREE.Group();
    bodyGroup.add(headlightBeamGroup);

    let headlightLeft: THREE.SpotLight | undefined;
    let headlightRight: THREE.SpotLight | undefined;

    if (addSpotLights) {
      const makeSpot = (x: number) => {
        const spot = new THREE.SpotLight(hlColor, 0, 52, Math.PI / 5.5, 0.55, 1.4);
        spot.position.set(x, faceY, frontZ);
        const target = new THREE.Object3D();
        target.position.set(x * 0.6, 0.1, frontZ + 22);
        bodyGroup.add(target);
        spot.target = target;
        bodyGroup.add(spot);
        return spot;
      };
      headlightLeft = makeSpot(W * 0.34);
      headlightRight = makeSpot(-W * 0.34);
    }

    // Subtle volumetric beam cones visible at night
    const beamMat = new THREE.MeshBasicMaterial({
      color: hlColor,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (const sx of [-1, 1]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.1, 6.5, 14, 1, true), beamMat);
      cone.rotation.x = -Math.PI / 2;
      cone.position.set(sx * W * 0.34, faceY - 0.05, frontZ + 3.25);
      headlightBeamGroup.add(cone);
    }
    headlightBeamGroup.visible = false;

    const setHeadlights = (on: boolean) => {
      headlightMat.emissiveIntensity = on ? 2.4 : 0.35;
      headlightBeamGroup.visible = on;
      if (headlightLeft) headlightLeft.intensity = on ? 24 : 0;
      if (headlightRight) headlightRight.intensity = on ? 24 : 0;
    };

    const setBraking = (braking: boolean) => {
      taillightMat.emissiveIntensity = braking ? 2.8 : 0.65;
    };

    const setReversing = (reversing: boolean) => {
      reverseLightMat.emissiveIntensity = reversing ? 2.4 : 0.0;
    };

    return {
      root,
      bodyGroup,
      steeringWheel: steeringPivot,
      wheelSteerFL,
      wheelSteerFR,
      wheelSpinFL,
      wheelSpinFR,
      wheelSpinRL,
      wheelSpinRR,
      headlightMeshes: [headlightMat],
      taillightMaterial: taillightMat,
      reverseLightMaterial: reverseLightMat,
      headlightLeft,
      headlightRight,
      headlightBeamGroup,
      setHeadlights,
      setBraking,
      setReversing,
    };
  }

  private static addFrontGrille(
    parent: THREE.Group,
    spec: CarModelSpec,
    y: number,
    z: number,
    W: number,
    darkMat: THREE.Material,
    chromeMat: THREE.Material
  ): void {
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.75, roughness: 0.25 });

    switch (spec.grilleStyle) {
      case 'lada_chrome_slat': {
        // VAZ 2107 tall iconic chrome slat grille
        const frame = new THREE.Mesh(new THREE.BoxGeometry(W * 0.42, 0.24, 0.04), chromeMat);
        frame.position.set(0, y + 0.01, z);
        parent.add(frame);
        const inner = new THREE.Mesh(new THREE.BoxGeometry(W * 0.38, 0.20, 0.045), darkMat);
        inner.position.set(0, y + 0.01, z + 0.002);
        parent.add(inner);
        for (let i = -3; i <= 3; i++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.19, 0.05), chromeMat);
          slat.position.set(i * 0.045, y + 0.01, z + 0.004);
          parent.add(slat);
        }
        break;
      }
      case 'lada_round_quad':
      case 'lada_round_dual':
      case 'moskvich_chrome': {
        const g = new THREE.Mesh(new THREE.BoxGeometry(W * 0.44, 0.16, 0.03), darkMat);
        g.position.set(0, y, z);
        parent.add(g);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.46, 0.025, 0.04), chromeMat);
        bar.position.set(0, y, z + 0.005);
        parent.add(bar);
        break;
      }
      case 'chevy_dual':
      case 'chevy_wide_chrome': {
        // Dual-port Chevy grille + bowtie bar
        const upper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.44, 0.08, 0.03), darkMat);
        upper.position.set(0, y + 0.04, z);
        const lower = new THREE.Mesh(new THREE.BoxGeometry(W * 0.50, 0.11, 0.03), darkMat);
        lower.position.set(0, y - 0.10, z);
        const centerBar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.46, 0.035, 0.04), chromeMat);
        centerBar.position.set(0, y - 0.02, z + 0.005);
        const bowtie = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.045), goldMat);
        bowtie.position.set(0, y - 0.02, z + 0.008);
        parent.add(upper, lower, centerBar, bowtie);
        break;
      }
      case 'chevy_hex': {
        const hex = new THREE.Mesh(new THREE.BoxGeometry(W * 0.52, 0.22, 0.035), darkMat);
        hex.position.set(0, y - 0.04, z);
        const rim = new THREE.Mesh(new THREE.BoxGeometry(W * 0.54, 0.025, 0.04), chromeMat);
        rim.position.set(0, y + 0.07, z + 0.004);
        const bowtie = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.045), goldMat);
        bowtie.position.set(0, y + 0.03, z + 0.006);
        parent.add(hex, rim, bowtie);
        break;
      }
      case 'byd_ev': {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.58, 0.05, 0.04), chromeMat);
        bar.position.set(0, y + 0.02, z + 0.005);
        const lower = new THREE.Mesh(new THREE.BoxGeometry(W * 0.48, 0.12, 0.03), darkMat);
        lower.position.set(0, y - 0.12, z);
        parent.add(bar, lower);
        break;
      }
      case 'kia_tiger': {
        const tiger = new THREE.Mesh(new THREE.BoxGeometry(W * 0.54, 0.12, 0.035), darkMat);
        tiger.position.set(0, y + 0.01, z);
        const lower = new THREE.Mesh(new THREE.BoxGeometry(W * 0.58, 0.11, 0.035), darkMat);
        lower.position.set(0, y - 0.13, z);
        parent.add(tiger, lower);
        break;
      }
      default: {
        const g = new THREE.Mesh(new THREE.BoxGeometry(W * 0.42, 0.10, 0.03), darkMat);
        g.position.set(0, y - 0.02, z);
        parent.add(g);
      }
    }
  }

  private static addHeadlights(
    parent: THREE.Group,
    spec: CarModelSpec,
    y: number,
    z: number,
    W: number,
    hlMat: THREE.Material
  ): void {
    const xOff = W * 0.34;
    for (const sx of [-1, 1]) {
      const x = sx * xOff;
      if (spec.headlightStyle === 'round_single') {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 16).rotateX(Math.PI / 2), hlMat);
        lamp.position.set(x, y + 0.02, z);
        parent.add(lamp);
      } else if (spec.headlightStyle === 'round_quad') {
        for (const dx of [-0.075, 0.075]) {
          const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.04, 14).rotateX(Math.PI / 2), hlMat);
          lamp.position.set(x + dx, y + 0.02, z);
          parent.add(lamp);
        }
      } else if (spec.headlightStyle === 'bubble_oval') {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), hlMat);
        lamp.scale.set(1.0, 1.25, 0.45);
        lamp.position.set(x, y + 0.06, z - 0.01);
        parent.add(lamp);
      } else if (spec.headlightStyle === 'big_cobalt') {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.17, 0.05), hlMat);
        lamp.position.set(x, y + 0.04, z);
        parent.add(lamp);
      } else if (spec.headlightStyle === 'sharp_led') {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.05), hlMat);
        lamp.position.set(x, y + 0.03, z);
        lamp.rotation.z = sx * -0.14;
        parent.add(lamp);
      } else if (spec.headlightStyle === 'split_suv') {
        const drl = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 0.04), hlMat);
        drl.position.set(x, y + 0.10, z);
        const main = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.04), hlMat);
        main.position.set(x * 1.05, y - 0.04, z);
        parent.add(drl, main);
      } else if (spec.headlightStyle === 'swept_tall') {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.05), hlMat);
        lamp.position.set(x, y + 0.04, z);
        lamp.rotation.z = sx * -0.22;
        parent.add(lamp);
      } else {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.04), hlMat);
        lamp.position.set(x, y + 0.02, z);
        parent.add(lamp);
      }
    }
  }

  private static addTaillights(
    parent: THREE.Group,
    spec: CarModelSpec,
    y: number,
    z: number,
    W: number,
    tlMat: THREE.Material,
    revMat: THREE.Material
  ): void {
    const xOff = W * 0.34;
    if (spec.taillightStyle === 'led_blade') {
      // Full-width modern lightbar + wing ends
      const bar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.045, 0.04), tlMat);
      bar.position.set(0, y + 0.04, z);
      parent.add(bar);
    }

    for (const sx of [-1, 1]) {
      const x = sx * xOff;
      if (spec.taillightStyle === 'chevy_quad') {
        for (const dx of [-0.08, 0.08]) {
          const sq = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.04), tlMat);
          sq.position.set(x + dx, y + 0.03, z);
          parent.add(sq);
        }
      } else if (spec.taillightStyle === 'vertical_van') {
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.04), tlMat);
        tl.position.set(sx * (W * 0.40), y - 0.08, z);
        parent.add(tl);
      } else if (spec.taillightStyle === 'round_dual') {
        const tl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 14).rotateX(Math.PI / 2), tlMat);
        tl.position.set(x, y + 0.02, z);
        parent.add(tl);
      } else if (spec.taillightStyle === 'slim_vintage') {
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.07, 0.04), tlMat);
        tl.position.set(x, y + 0.01, z);
        parent.add(tl);
      } else {
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.04), tlMat);
        tl.position.set(x, y + 0.02, z);
        parent.add(tl);
      }

      // Reverse white bulb section
      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.045), revMat);
      rev.position.set(x * 0.72, y - 0.01, z - 0.002);
      parent.add(rev);
    }
  }

  private static addSpoiler(
    parent: THREE.Group,
    style: SpoilerStyle,
    rearZ: number,
    rearDeckY: number,
    roofY: number,
    W: number,
    paintMat: THREE.Material,
    carbonMat: THREE.Material
  ): void {
    const isHatch = rearDeckY > roofY - 0.25;
    const baseY = isHatch ? roofY + 0.03 : rearDeckY + 0.03;
    const z = rearZ + 0.14;

    if (style === 'lip') {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.04, 0.10), carbonMat);
      lip.position.set(0, baseY, z);
      parent.add(lip);
    } else if (style === 'sport') {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.04, 0.18), paintMat);
      wing.position.set(0, baseY + 0.11, z);
      wing.rotation.x = 0.08;
      parent.add(wing);
      for (const sx of [-1, 1]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.10), paintMat);
        strut.position.set(sx * W * 0.28, baseY + 0.055, z);
        parent.add(strut);
      }
    } else if (style === 'gt_wing') {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.035, 0.24), carbonMat);
      wing.position.set(0, baseY + 0.20, z - 0.02);
      wing.rotation.x = 0.12;
      parent.add(wing);
      for (const sx of [-1, 1]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.20, 0.12), carbonMat);
        strut.position.set(sx * W * 0.26, baseY + 0.10, z);
        const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.26), carbonMat);
        endplate.position.set(sx * W * 0.48, baseY + 0.20, z - 0.02);
        parent.add(strut, endplate);
      }
    }
  }
}
