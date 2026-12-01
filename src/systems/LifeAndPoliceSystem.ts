import * as THREE from 'three';
import { CAR_CATALOG, createDefaultCustomization } from '../data/cars';
import { BuiltCarRig, CarBuilder } from '../graphics/CarBuilder';
import { WorldData } from '../graphics/WorldBuilder';

interface Pedestrian {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  x: number;
  z: number;
  axis: 'ns' | 'ew';
  dir: 1 | -1;
  speed: number;
  walkPhase: number;
  knockedDown: boolean;
  respawnTimer: number;
}

interface PoliceCar {
  rig: BuiltCarRig;
  lightRed: THREE.Mesh;
  lightBlue: THREE.Mesh;
  x: number;
  z: number;
  heading: number;
  speed: number;
}

export interface ParkedDriveableCar {
  carId: string;
  name: string;
  rig: BuiltCarRig;
  x: number;
  z: number;
  heading: number;
}

export interface BuildingEntrance {
  id: string;
  name: string;
  description: string;
  x: number;
  z: number;
  reward: number;
}

export interface SpeedRadar {
  x: number;
  z: number;
  cooldown: number;
}

function createHumanMesh(shirtColor: number, pantsColor: number): {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
} {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe0ac69, roughness: 0.7 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.8 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), skinMat);
  head.position.y = 1.62;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.22), shirtMat);
  torso.position.y = 1.18;
  torso.castShadow = true;

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.68, 0.18), pantsMat);
  leftLeg.position.set(0.11, 0.52, 0);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.68, 0.18), pantsMat);
  rightLeg.position.set(-0.11, 0.52, 0);

  group.add(head, torso, leftLeg, rightLeg);
  return { group, leftLeg, rightLeg };
}

export class LifeAndPoliceSystem {
  private group = new THREE.Group();
  private pedestrians: Pedestrian[] = [];
  private policeCars: PoliceCar[] = [];
  public parkedCars: ParkedDriveableCar[] = [];
  public buildings: BuildingEntrance[] = [];
  public radars: SpeedRadar[] = [];

  public playerAvatar: { group: THREE.Group; leftLeg: THREE.Mesh; rightLeg: THREE.Mesh };
  public wantedLevel = 0; // 0..3
  private wantedTimer = 0;
  private redLightCooldown = 0;
  private damageCooldown = 0;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);

    // Player on-foot avatar
    this.playerAvatar = createHumanMesh(0xe11d48, 0x1e293b);
    this.playerAvatar.group.visible = false;
    this.group.add(this.playerAvatar.group);

    this.spawnPedestrians(26);
    this.spawnParkedCars();
    this.setupBuildings();
    this.setup6Radars();
  }

  private spawnPedestrians(count: number): void {
    const shirts = [0x3b82f6, 0x10b981, 0xf59e0b, 0xf8fafc, 0x8b5cf6, 0xec4899];
    const avenues = [-160, 0, 160];
    for (let i = 0; i < count; i++) {
      const { group, leftLeg, rightLeg } = createHumanMesh(shirts[i % shirts.length], 0x1f2937);
      const axis: 'ns' | 'ew' = i % 2 === 0 ? 'ns' : 'ew';
      const dir: 1 | -1 = i % 3 === 0 ? -1 : 1;
      const road = avenues[i % avenues.length];
      const sidewalkOffset = (i % 2 === 0 ? 14.5 : -14.5);
      const along = -280 + ((i * 53) % 560);
      const x = axis === 'ns' ? road + sidewalkOffset : along;
      const z = axis === 'ns' ? along : road + sidewalkOffset;
      group.position.set(x, 0, z);
      this.group.add(group);
      this.pedestrians.push({
        group,
        leftLeg,
        rightLeg,
        x,
        z,
        axis,
        dir,
        speed: 1.4 + (i % 3) * 0.35,
        walkPhase: Math.random() * Math.PI * 2,
        knockedDown: false,
        respawnTimer: 0,
      });
    }
  }

  private spawnParkedCars(): void {
    const spots: Array<{ id: string; x: number; z: number; h: number }> = [
      { id: 'gentra', x: 18, z: -22, h: 0 },
      { id: 'malibu2', x: 192, z: -68, h: Math.PI / 2 },
      { id: 'vaz2107', x: -18, z: 26, h: Math.PI },
      { id: 'damas', x: -186, z: 72, h: -Math.PI / 2 },
      { id: 'cobalt', x: 18, z: 142, h: 0 },
      { id: 'tahoe', x: 192, z: 78, h: Math.PI / 2 },
    ];

    for (const s of spots) {
      const spec = CAR_CATALOG.find((c) => c.id === s.id) || CAR_CATALOG[0];
      const custom = createDefaultCustomization(spec);
      const rig = CarBuilder.build(spec, custom, { addSpotLights: false, highDetail: false });
      rig.root.position.set(s.x, 0, s.z);
      rig.root.rotation.y = s.h;
      this.group.add(rig.root);
      this.parkedCars.push({ carId: spec.id, name: spec.name, rig, x: s.x, z: s.z, heading: s.h });
    }
  }

  private setupBuildings(): void {
    this.buildings = [
      {
        id: 'mall',
        name: 'TOSHKENT MALL',
        description: 'Savdo markazi — dam olish va bonus olish',
        x: 226,
        z: -80,
        reward: 800,
      },
      {
        id: 'chorsu',
        name: 'CHORSU BOZORI',
        description: 'An’anaviy o‘zbek bozori — palov va energiya (+100% sog‘liq)',
        x: -210,
        z: 80,
        reward: 600,
      },
      {
        id: 'tower',
        name: 'TOSHKENT CITY TOWER',
        description: 'Biznes markazi — VIP shartnoma bonusi',
        x: 218,
        z: 80,
        reward: 1200,
      },
    ];

    // Glowing entrance markers
    const ringGeo = new THREE.RingGeometry(1.4, 1.8, 24);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide });
    for (const b of this.buildings) {
      const m = new THREE.Mesh(ringGeo, ringMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(b.x, 0.06, b.z);
      this.group.add(m);
    }
  }

  private setup6Radars(): void {
    // Exactly 6 Speed Radars with 100 km/h limit signs
    const coords: Array<[number, number]> = [
      [13, 95],
      [-13, -95],
      [13, 250],
      [13, 450],
      [-13, 620],
      [173, 85],
    ];

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6 });
    const camMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 128;
    signCanvas.height = 128;
    const ctx = signCanvas.getContext('2d')!;
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(64, 64, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 42px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('100', 64, 66);
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide });

    for (const [rx, rz] of coords) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 5.2, 8), poleMat);
      pole.position.set(rx, 2.6, rz);
      const camBox = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.6), camMat);
      camBox.position.set(rx, 5.1, rz);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), signMat);
      sign.position.set(rx, 3.6, rz);
      this.group.add(pole, camBox, sign);
      this.radars.push({ x: rx, z: rz, cooldown: 0 });
    }
  }

  private spawnPoliceCar(nearX: number, nearZ: number): void {
    if (this.policeCars.length >= 3) return;
    const spec = CAR_CATALOG.find((c) => c.id === 'cobalt') || CAR_CATALOG[0];
    const custom = createDefaultCustomization(spec);
    custom.color = '#f8fafc';
    custom.plateRegion = '01';
    custom.plateNumber = 'YPX 007';
    const rig = CarBuilder.build(spec, custom, { addSpotLights: true, highDetail: false });
    rig.setHeadlights(true);

    // Lightbar on roof
    const lightRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.14, 0.22),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    lightRed.position.set(0.24, spec.height + 0.08, 0);
    const lightBlue = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.14, 0.22),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
    );
    lightBlue.position.set(-0.24, spec.height + 0.08, 0);
    rig.bodyGroup.add(lightRed, lightBlue);

    const ang = Math.random() * Math.PI * 2;
    const px = nearX + Math.cos(ang) * 48;
    const pz = nearZ + Math.sin(ang) * 48;
    rig.root.position.set(px, 0, pz);
    this.group.add(rig.root);

    this.policeCars.push({ rig, lightRed, lightBlue, x: px, z: pz, heading: 0, speed: 18 });
  }

  clearPolice(): void {
    this.wantedLevel = 0;
    this.wantedTimer = 0;
    for (const p of this.policeCars) {
      this.group.remove(p.rig.root);
    }
    this.policeCars = [];
  }

  update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    playerSpeedKmh: number,
    isOnFoot: boolean,
    world: WorldData,
    callbacks: {
      onFine: (amount: number, reason: string) => void;
      onPlayerDamage: (dmg: number) => void;
      onPoliceTriggered: () => void;
    }
  ): void {
    const safeDt = Math.min(dt, 0.05);
    if (this.redLightCooldown > 0) this.redLightCooldown -= safeDt;
    if (this.damageCooldown > 0) this.damageCooldown -= safeDt;

    // 1. Update Pedestrians & Hit Detection
    for (const p of this.pedestrians) {
      if (p.knockedDown) {
        p.respawnTimer -= safeDt;
        if (p.respawnTimer <= 0) {
          p.knockedDown = false;
          p.group.rotation.x = 0;
          p.group.position.y = 0;
        }
        continue;
      }

      const step = p.speed * p.dir * safeDt;
      if (p.axis === 'ns') {
        p.z += step;
        if (p.z > 300 || p.z < -300) p.dir *= -1;
      } else {
        p.x += step;
        if (p.x > 300 || p.x < -300) p.dir *= -1;
      }

      p.walkPhase += safeDt * 7;
      p.leftLeg.rotation.x = Math.sin(p.walkPhase) * 0.45;
      p.rightLeg.rotation.x = -Math.sin(p.walkPhase) * 0.45;
      p.group.position.set(p.x, 0, p.z);
      p.group.rotation.y = p.axis === 'ns' ? (p.dir === 1 ? 0 : Math.PI) : p.dir === 1 ? Math.PI / 2 : -Math.PI / 2;

      // Hit pedestrian with car
      if (!isOnFoot && playerSpeedKmh > 12) {
        const dist = Math.hypot(playerX - p.x, playerZ - p.z);
        if (dist < 1.9) {
          p.knockedDown = true;
          p.respawnTimer = 10;
          p.group.rotation.x = Math.PI / 2;
          p.group.position.y = 0.2;
          this.wantedLevel = Math.min(3, this.wantedLevel + 1);
          this.wantedTimer = 35;
          this.spawnPoliceCar(playerX, playerZ);
          callbacks.onPoliceTriggered();
        }
      }
    }

    // 2. Speed Radars (6 radars, > 100 km/h => -$100)
    if (!isOnFoot) {
      for (const r of this.radars) {
        if (r.cooldown > 0) {
          r.cooldown -= safeDt;
          continue;
        }
        const d = Math.hypot(playerX - r.x, playerZ - r.z);
        if (d < 16 && playerSpeedKmh > 100) {
          r.cooldown = 6;
          callbacks.onFine(100, `📸 RADAR! ${Math.round(playerSpeedKmh)} km/h (Chegara: 100) • -$100`);
        }
      }

      // 3. Red Light Violation (-$100)
      if (this.redLightCooldown <= 0 && playerSpeedKmh > 18) {
        for (const tl of world.trafficLights) {
          const dx = Math.abs(playerX - tl.x);
          const dz = Math.abs(playerZ - tl.z);
          if (dx < 11 && dz < 11) {
            // Check axis of movement roughly
            const isRed = dx < 6 ? !world.nsLightGreen : world.nsLightGreen;
            if (isRed) {
              this.redLightCooldown = 5;
              callbacks.onFine(100, `🚦 QIZIL CHIROQDA O‘TDINGIZ! • -$100`);
            }
            break;
          }
        }
      }
    }

    // 4. Police Chase AI
    if (this.wantedLevel > 0) {
      this.wantedTimer -= safeDt;
      if (this.wantedTimer <= 0) {
        this.clearPolice();
        return;
      }

      const flash = Math.floor(elapsed * 8) % 2 === 0;
      for (const pol of this.policeCars) {
        pol.lightRed.visible = flash;
        pol.lightBlue.visible = !flash;

        const dx = playerX - pol.x;
        const dz = playerZ - pol.z;
        const dist = Math.hypot(dx, dz);
        const targetHeading = Math.atan2(dx, dz);
        const diff = Math.atan2(Math.sin(targetHeading - pol.heading), Math.cos(targetHeading - pol.heading));
        pol.heading += diff * Math.min(1, 4.5 * safeDt);

        const targetSpd = dist > 18 ? 34 : 24;
        pol.speed += (targetSpd - pol.speed) * Math.min(1, 3 * safeDt);
        pol.x += Math.sin(pol.heading) * pol.speed * safeDt;
        pol.z += Math.cos(pol.heading) * pol.speed * safeDt;

        pol.rig.root.position.set(pol.x, 0, pol.z);
        pol.rig.root.rotation.y = pol.heading;

        // Police attack/arrest when close!
        if (dist < 4.5 && this.damageCooldown <= 0) {
          this.damageCooldown = 1.1;
          callbacks.onPlayerDamage(isOnFoot ? 35 : 22);
        }
      }
    }
  }
}
