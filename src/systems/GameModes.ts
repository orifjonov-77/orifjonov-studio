import * as THREE from 'three';
import { CAR_CATALOG, createDefaultCustomization } from '../data/cars';
import { BuiltCarRig, CarBuilder } from '../graphics/CarBuilder';
import { BoxCollider } from '../physics/VehiclePhysics';
import { GameModeId, VehicleTelemetry } from '../types/game';

export interface ModeHUDStatus {
  modeTitle: string;
  primaryLabel: string;
  primaryValue: string;
  secondaryLabel: string;
  secondaryValue: string;
  bannerText?: string;
  markerWorldPos?: { x: number; z: number; color: string };
}

interface RaceRacer {
  name: string;
  rig: BuiltCarRig;
  x: number;
  z: number;
  heading: number;
  wpIndex: number;
  lap: number;
  speed: number;
  maxSpeed: number;
  finished: boolean;
}

interface ParkingStage {
  name: string;
  startX: number;
  startZ: number;
  startHeading: number;
  targetX: number;
  targetZ: number;
  targetHeading: number;
  cones: Array<[number, number]>;
}

const RACE_WAYPOINTS: Array<[number, number]> = [
  [0, 160],
  [160, 160],
  [160, 0],
  [160, -160],
  [0, -160],
  [-160, -160],
  [-160, 0],
  [-160, 160],
];

const PARKING_STAGES: ParkingStage[] = [
  {
    name: '1/5 — Amir Temur Parkovka',
    startX: 6,
    startZ: 15,
    startHeading: 0,
    targetX: -6,
    targetZ: 45,
    targetHeading: 0,
    cones: [[-9.5, 41], [-2.5, 41], [-9.5, 49], [-2.5, 49]],
  },
  {
    name: '2/5 — Toshkent Mall Oldi',
    startX: 165,
    startZ: -80,
    startHeading: Math.PI / 2,
    targetX: 205,
    targetZ: -94,
    targetHeading: 0,
    cones: [[201.5, -98], [208.5, -98], [201.5, -90], [208.5, -90], [196, -86]],
  },
  {
    name: '3/5 — Chorsu Bozor Yonida',
    startX: -165,
    startZ: 80,
    startHeading: -Math.PI / 2,
    targetX: -200,
    targetZ: 62,
    targetHeading: Math.PI / 2,
    cones: [[-204, 58.5], [-196, 58.5], [-204, 65.5], [-196, 65.5]],
  },
  {
    name: '4/5 — Avtoservis Teskari Kirish',
    startX: -10,
    startZ: -46,
    startHeading: Math.PI / 2,
    targetX: -43,
    targetZ: -46,
    targetHeading: -Math.PI / 2,
    cones: [[-48, -49.5], [-38, -49.5], [-48, -42.5], [-38, -42.5]],
  },
  {
    name: '5/5 — VIP Tashkent City',
    startX: 165,
    startZ: 135,
    startHeading: 0,
    targetX: 205,
    targetZ: 155,
    targetHeading: Math.PI / 2,
    cones: [[201, 151.5], [209, 151.5], [201, 158.5], [209, 158.5], [190, 155]],
  },
];

export class GameModesManager {
  private group = new THREE.Group();
  private mode: GameModeId = 'free_drive';
  private colliders: BoxCollider[] = [];

  // Shared visuals
  private checkpointRing: THREE.Mesh;
  private parkingPad: THREE.Group;
  private parkingMat: THREE.MeshBasicMaterial;

  // Mode state
  private racers: RaceRacer[] = [];
  private playerWp = 0;
  private playerLap = 1;
  private totalLaps = 2;
  private raceCountdown = 0;
  private raceTime = 0;
  private raceFinished = false;

  private parkingStageIdx = 0;
  private parkingHoldTimer = 0;
  private parkingCompletedCount = 0;

  private driftScore = 0;
  private driftCombo = 1;
  private driftActivePts = 0;
  private driftTimeout = 0;

  private highwayDistanceM = 0;
  private highwayHighSpeedDistM = 0;
  private highwayScore = 0;
  private nearMissCount = 0;

  private bannerMsg = '';
  private bannerTimer = 0;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);

    this.checkpointRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.5, 0.35, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85 })
    );
    this.checkpointRing.visible = false;
    this.group.add(this.checkpointRing);

    this.parkingPad = new THREE.Group();
    this.parkingMat = new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    const bay = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 6.2), this.parkingMat);
    bay.rotation.x = -Math.PI / 2;
    bay.position.y = 0.05;
    const border = new THREE.Mesh(
      new THREE.RingGeometry(3.4, 3.7, 4),
      new THREE.MeshBasicMaterial({ color: 0x93c5fd, side: THREE.DoubleSide })
    );
    border.rotation.x = -Math.PI / 2;
    border.rotation.z = Math.PI / 4;
    border.position.y = 0.06;
    this.parkingPad.add(bay, border);
    this.parkingPad.visible = false;
    this.group.add(this.parkingPad);
  }

  getSpawnPoint(mode: GameModeId): { x: number; z: number; heading: number } {
    if (mode === 'racing') return { x: -4.5, z: -15, heading: 0 };
    if (mode === 'drift') return { x: -480, z: -535, heading: 0 };
    if (mode === 'highway') return { x: -5.2, z: 335, heading: 0 };
    if (mode === 'parking') {
      const s = PARKING_STAGES[0];
      return { x: s.startX, z: s.startZ, heading: s.startHeading };
    }
    return { x: -5.5, z: -30, heading: 0 };
  }

  startMode(mode: GameModeId): void {
    this.clearModeObjects();
    this.mode = mode;
    this.bannerMsg = '';
    this.bannerTimer = 0;

    if (mode === 'racing') {
      this.setupRacing();
    } else if (mode === 'parking') {
      this.parkingStageIdx = 0;
      this.parkingCompletedCount = 0;
      this.setupParkingStage(0);
    } else if (mode === 'drift') {
      this.driftScore = 0;
      this.driftCombo = 1;
      this.driftActivePts = 0;
      this.driftTimeout = 0;
      this.showBanner('ASAKA DRIFT PARK — Sirpaning va 5,000+ ball yig‘ing!', 4);
    } else if (mode === 'highway') {
      this.highwayDistanceM = 0;
      this.highwayHighSpeedDistM = 0;
      this.highwayScore = 0;
      this.showBanner('TOSHKENT – SAMARQAND MAGISTRALI — 160+ km/h tezlik!', 4);
    } else if (mode === 'city_traffic') {
      this.nearMissCount = 0;
      this.showBanner('SHAHAR TIRBANDLIGI — Xavfsiz yaqin o‘tib bonus oling!', 4);
    } else {
      this.showBanner('ERKIN SAYOHAT — Toshkent bo‘ylab sayr qiling!', 3.5);
    }
  }

  private clearModeObjects(): void {
    this.colliders = [];
    this.checkpointRing.visible = false;
    this.parkingPad.visible = false;
    for (const r of this.racers) {
      this.group.remove(r.rig.root);
    }
    this.racers = [];
    // Remove cones or dynamic props except checkpointRing & parkingPad
    const keep = new Set<THREE.Object3D>([this.checkpointRing, this.parkingPad]);
    for (let i = this.group.children.length - 1; i >= 0; i--) {
      const ch = this.group.children[i];
      if (!keep.has(ch)) this.group.remove(ch);
    }
  }

  private setupRacing(): void {
    this.playerWp = 0;
    this.playerLap = 1;
    this.raceCountdown = 3.2;
    this.raceTime = 0;
    this.raceFinished = false;
    this.checkpointRing.visible = true;
    this.positionCheckpoint(RACE_WAYPOINTS[0]);

    const opponentSpecs = [
      { id: 'malibu2', name: 'Sardor (Malibu 2)', color: '#111827', x: 4.5, z: -15, maxSpeed: 48 },
      { id: 'kia_k5', name: 'Jasur (Kia K5)', color: '#e2e8f0', x: -4.5, z: -24, maxSpeed: 46 },
      { id: 'gentra', name: 'Aziz (Gentra)', color: '#dc2626', x: 4.5, z: -24, maxSpeed: 43 },
    ];

    for (const op of opponentSpecs) {
      const spec = CAR_CATALOG.find((c) => c.id === op.id) || CAR_CATALOG[0];
      const custom = createDefaultCustomization(spec);
      custom.color = op.color;
      custom.spoiler = 'sport';
      const rig = CarBuilder.build(spec, custom, { addSpotLights: false, highDetail: false });
      rig.root.position.set(op.x, 0, op.z);
      this.group.add(rig.root);
      this.racers.push({
        name: op.name,
        rig,
        x: op.x,
        z: op.z,
        heading: 0,
        wpIndex: 0,
        lap: 1,
        speed: 0,
        maxSpeed: op.maxSpeed,
        finished: false,
      });
    }
  }

  private positionCheckpoint(wp: [number, number]): void {
    this.checkpointRing.position.set(wp[0], 4.2, wp[1]);
  }

  private setupParkingStage(idx: number): void {
    this.clearModeObjects();
    const st = PARKING_STAGES[idx % PARKING_STAGES.length];
    this.parkingHoldTimer = 0;
    this.parkingPad.visible = true;
    this.parkingPad.position.set(st.targetX, 0, st.targetZ);
    this.parkingPad.rotation.y = st.targetHeading;

    const coneGeo = new THREE.ConeGeometry(0.26, 0.72, 10);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.35 });
    for (const [cx, cz] of st.cones) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(cx, 0.36, cz);
      cone.castShadow = true;
      this.group.add(cone);
      this.colliders.push({ minX: cx - 0.3, maxX: cx + 0.3, minZ: cz - 0.3, maxZ: cz + 0.3, tag: 'cone' });
    }
    this.showBanner(`BOSQICH ${st.name}`, 3.5);
  }

  getColliders(): BoxCollider[] {
    return this.colliders;
  }

  isRaceLocked(): boolean {
    return this.mode === 'racing' && this.raceCountdown > 0;
  }

  notifyNearMiss(onReward: (money: number, msg: string) => void): void {
    this.nearMissCount++;
    if (this.mode === 'city_traffic') {
      this.highwayScore += 250;
      onReward(150, `YAQIN O‘TISH! +$150 (${this.highwayScore} pts)`);
    } else if (this.mode === 'highway') {
      this.highwayScore += 350;
      onReward(200, `MAGISTRAL SLALOM! +$200`);
    }
  }

  showBanner(msg: string, duration = 2.5): void {
    this.bannerMsg = msg;
    this.bannerTimer = duration;
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    playerHeading: number,
    telemetry: VehicleTelemetry,
    callbacks: {
      onMoneyReward: (amount: number, reason: string) => void;
      onMissionProgress: (missionId: string, value: number) => void;
      onTeleportPlayer: (x: number, z: number, heading: number) => void;
      onDriftScoreRecord: (score: number) => void;
      onRaceWin: () => void;
    }
  ): ModeHUDStatus {
    const safeDt = Math.min(dt, 0.05);
    if (this.bannerTimer > 0) this.bannerTimer -= safeDt;

    if (this.mode === 'free_drive') {
      return {
        modeTitle: 'FREE DRIVE',
        primaryLabel: 'MASOFA',
        primaryValue: `${(telemetry.speedKmh).toFixed(0)} km/h`,
        secondaryLabel: 'HUDUD',
        secondaryValue: this.getDistrictName(playerPos.x, playerPos.z),
        bannerText: this.bannerTimer > 0 ? this.bannerMsg : undefined,
      };
    }

    if (this.mode === 'city_traffic') {
      if (this.highwayScore >= 1500) {
        callbacks.onMissionProgress('m_traffic_slalom', this.highwayScore);
      }
      return {
        modeTitle: 'CITY TRAFFIC',
        primaryLabel: 'BALL / SLALOM',
        primaryValue: `${this.highwayScore} pts`,
        secondaryLabel: 'YAQIN O‘TISH',
        secondaryValue: `${this.nearMissCount} ta`,
        bannerText: this.bannerTimer > 0 ? this.bannerMsg : undefined,
      };
    }

    if (this.mode === 'drift') {
      if (telemetry.isDrifting) {
        this.driftTimeout = 1.6;
        const ptsPerSec = telemetry.speedKmh * (telemetry.driftAngleDeg / 18) * 6.5;
        this.driftActivePts += ptsPerSec * safeDt;
        this.driftCombo = Math.min(5, 1 + Math.floor(this.driftActivePts / 600));
      } else if (this.driftTimeout > 0) {
        this.driftTimeout -= safeDt;
        if (this.driftTimeout <= 0 && this.driftActivePts > 50) {
          const banked = Math.round(this.driftActivePts * this.driftCombo);
          this.driftScore += banked;
          this.driftActivePts = 0;
          this.driftCombo = 1;
          const cash = Math.max(100, Math.round(banked * 0.15));
          callbacks.onMoneyReward(cash, `DRIFT BANKED! +${banked} pts (+$${cash})`);
          callbacks.onDriftScoreRecord(this.driftScore);
          callbacks.onMissionProgress('m_drift_king', this.driftScore);
        }
      }
      return {
        modeTitle: 'DRIFT MODE',
        primaryLabel: 'JAMI DRIFT BALL',
        primaryValue: `${Math.round(this.driftScore).toLocaleString()}`,
        secondaryLabel: telemetry.isDrifting ? `JORIY x${this.driftCombo}` : 'DRIFT BURCHAGI',
        secondaryValue: telemetry.isDrifting ? `+${Math.round(this.driftActivePts)}` : `${Math.round(telemetry.driftAngleDeg)}°`,
        bannerText: this.bannerTimer > 0 ? this.bannerMsg : undefined,
        markerWorldPos: { x: -480, z: -480, color: '#a855f7' },
      };
    }

    if (this.mode === 'highway') {
      const distStep = (telemetry.speedKmh / 3.6) * safeDt;
      this.highwayDistanceM += distStep;
      if (telemetry.speedKmh >= 160) {
        this.highwayHighSpeedDistM += distStep;
        callbacks.onMissionProgress('m_highway_flash', this.highwayHighSpeedDistM / 1000);
      }
      return {
        modeTitle: 'HIGHWAY MODE',
        primaryLabel: 'MAGISTRAL MASOFA',
        primaryValue: `${(this.highwayDistanceM / 1000).toFixed(2)} km`,
        secondaryLabel: '160+ KM/H MASOFA',
        secondaryValue: `${(this.highwayHighSpeedDistM / 1000).toFixed(2)} km`,
        bannerText: this.bannerTimer > 0 ? this.bannerMsg : undefined,
        markerWorldPos: { x: 0, z: 760, color: '#10b981' },
      };
    }

    if (this.mode === 'parking') {
      const st = PARKING_STAGES[this.parkingStageIdx % PARKING_STAGES.length];
      const dist = Math.hypot(playerPos.x - st.targetX, playerPos.z - st.targetZ);
      const angleDiff = Math.abs(Math.atan2(Math.sin(playerHeading - st.targetHeading), Math.cos(playerHeading - st.targetHeading)));
      const aligned = dist < 1.9 && (angleDiff < 0.35 || Math.abs(angleDiff - Math.PI) < 0.35) && telemetry.speedKmh < 2.2;

      this.parkingMat.color.setHex(aligned ? 0x22c55e : dist < 4.5 ? 0xfacc15 : 0x3b82f6);

      if (aligned) {
        this.parkingHoldTimer += safeDt;
        if (this.parkingHoldTimer >= 1.35) {
          this.parkingCompletedCount++;
          callbacks.onMoneyReward(1800, `PARKOVKA BAJARILDI! +$1,800`);
          callbacks.onMissionProgress('m_parking_pro', this.parkingCompletedCount);
          this.parkingStageIdx = (this.parkingStageIdx + 1) % PARKING_STAGES.length;
          const next = PARKING_STAGES[this.parkingStageIdx];
          this.setupParkingStage(this.parkingStageIdx);
          callbacks.onTeleportPlayer(next.startX, next.startZ, next.startHeading);
        }
      } else {
        this.parkingHoldTimer = 0;
      }

      const pct = Math.max(0, Math.min(100, Math.round((1 - dist / 15) * 100)));
      return {
        modeTitle: 'PARKING CHALLENGE',
        primaryLabel: st.name,
        primaryValue: aligned ? `TO‘XTANG: ${Math.round((this.parkingHoldTimer / 1.35) * 100)}%` : `MASOFA: ${dist.toFixed(1)} m`,
        secondaryLabel: 'ANIQLIK',
        secondaryValue: `${pct}%`,
        bannerText: this.bannerTimer > 0 ? this.bannerMsg : undefined,
        markerWorldPos: { x: st.targetX, z: st.targetZ, color: '#3b82f6' },
      };
    }

    // RACING MODE
    if (this.raceCountdown > 0) {
      this.raceCountdown -= safeDt;
      const num = Math.ceil(this.raceCountdown);
      this.showBanner(num > 0 ? `START: ${num}...` : 'OLG‘A!', 0.4);
    } else if (!this.raceFinished) {
      this.raceTime += safeDt;
      this.checkpointRing.rotation.y += safeDt * 1.8;

      const targetWp = RACE_WAYPOINTS[this.playerWp];
      const distWp = Math.hypot(playerPos.x - targetWp[0], playerPos.z - targetWp[1]);
      if (distWp < 15) {
        this.playerWp++;
        if (this.playerWp >= RACE_WAYPOINTS.length) {
          this.playerWp = 0;
          this.playerLap++;
          if (this.playerLap > this.totalLaps) {
            this.raceFinished = true;
            const pos = this.computePlayerPosition(playerPos);
            const prize = pos === 1 ? 10000 : pos === 2 ? 5000 : 2500;
            callbacks.onMoneyReward(prize, `POYGA YAKUNLANDI! ${pos}-O‘RIN (+$${prize.toLocaleString()})`);
            if (pos === 1) {
              callbacks.onRaceWin();
              callbacks.onMissionProgress('m_tashkent_gp', 1);
            }
          } else {
            this.showBanner(`DAVRA ${this.playerLap} / ${this.totalLaps}`, 2.5);
          }
        }
        this.positionCheckpoint(RACE_WAYPOINTS[this.playerWp]);
      }

      // Update AI Racers
      for (const r of this.racers) {
        if (r.finished) continue;
        const wp = RACE_WAYPOINTS[r.wpIndex];
        const dx = wp[0] - r.x;
        const dz = wp[1] - r.z;
        const dist = Math.hypot(dx, dz);
        const desiredHeading = Math.atan2(dx, dz);
        let diff = Math.atan2(Math.sin(desiredHeading - r.heading), Math.cos(desiredHeading - r.heading));
        r.heading += diff * Math.min(1, 5.5 * safeDt);

        const cornerSlow = Math.abs(diff) > 0.35 ? 0.62 : 1.0;
        const targetSpd = r.maxSpeed * cornerSlow;
        r.speed += (targetSpd - r.speed) * Math.min(1, 2.8 * safeDt);
        r.x += Math.sin(r.heading) * r.speed * safeDt;
        r.z += Math.cos(r.heading) * r.speed * safeDt;

        r.rig.root.position.set(r.x, 0, r.z);
        r.rig.root.rotation.y = r.heading;
        const spin = (r.speed * safeDt) / 0.3;
        r.rig.wheelSpinFL.rotation.x += spin;
        r.rig.wheelSpinFR.rotation.x += spin;
        r.rig.wheelSpinRL.rotation.x += spin;
        r.rig.wheelSpinRR.rotation.x += spin;

        if (dist < 14) {
          r.wpIndex++;
          if (r.wpIndex >= RACE_WAYPOINTS.length) {
            r.wpIndex = 0;
            r.lap++;
            if (r.lap > this.totalLaps) r.finished = true;
          }
        }
      }
    }

    const pos = this.computePlayerPosition(playerPos);
    const nextWp = RACE_WAYPOINTS[this.playerWp];
    return {
      modeTitle: 'TASHKENT GP RACING',
      primaryLabel: `O‘RIN: ${pos}/4`,
      primaryValue: `DAVRA ${Math.min(this.playerLap, this.totalLaps)}/${this.totalLaps}`,
      secondaryLabel: 'VAQT',
      secondaryValue: `${this.raceTime.toFixed(1)} s`,
      bannerText: this.bannerTimer > 0 ? this.bannerMsg : undefined,
      markerWorldPos: { x: nextWp[0], z: nextWp[1], color: '#ef4444' },
    };
  }

  private computePlayerPosition(playerPos: THREE.Vector3): number {
    const wp = RACE_WAYPOINTS[this.playerWp];
    const pDist = Math.hypot(playerPos.x - wp[0], playerPos.z - wp[1]);
    const pProg = this.playerLap * 10000 + this.playerWp * 500 - pDist;
    let rank = 1;
    for (const r of this.racers) {
      const rwp = RACE_WAYPOINTS[r.wpIndex];
      const rDist = Math.hypot(r.x - rwp[0], r.z - rwp[1]);
      const rProg = r.lap * 10000 + r.wpIndex * 500 - rDist;
      if (rProg > pProg) rank++;
    }
    return rank;
  }

  private getDistrictName(x: number, z: number): string {
    if (z > 330) return 'Toshkent – Samarqand Magistrali';
    if (x < -360 && z < -360) return 'Asaka Drift Parki';
    if (x < -140 && z > 20) return 'Chorsu Eski Shahar';
    if (x > 140 && z > 20) return 'Toshkent City Markazi';
    if (x > 140 && z < -20) return 'Toshkent Savdo Markazi';
    if (Math.abs(x) < 120 && z > 160) return 'Teleminora Hududi';
    if (Math.abs(x) > 350 || Math.abs(z) > 350) return 'Toshkent Halqa Yo‘li';
    return 'Amir Temur Shoh Ko‘chasi';
  }
}
