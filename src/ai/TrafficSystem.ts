import * as THREE from 'three';
import { CAR_CATALOG, createDefaultCustomization } from '../data/cars';
import { BuiltCarRig, CarBuilder } from '../graphics/CarBuilder';
import { WorldData } from '../graphics/WorldBuilder';
import { BoxCollider } from '../physics/VehiclePhysics';

interface TrafficCar {
  rig: BuiltCarRig;
  x: number;
  z: number;
  axis: 'ns' | 'ew';
  dir: 1 | -1; // +1 or -1 along axis
  laneCoord: number; // fixed x (if ns) or z (if ew)
  speed: number;
  targetSpeed: number;
  length: number;
  width: number;
  nearMissCooldown: number;
}

const TRAFFIC_CAR_IDS = ['damas', 'cobalt', 'nexia3', 'matiz', 'gentra', 'spark', 'vaz2107', 'malibu', 'onix', 'byd_song', 'tiko'];
const TRAFFIC_COLORS = ['#f8fafc', '#1e293b', '#cbd5e1', '#0f172a', '#dc2626', '#2563eb', '#eab308', '#475569'];

export class TrafficSystem {
  private group = new THREE.Group();
  private cars: TrafficCar[] = [];
  private dynamicColliders: BoxCollider[] = [];
  private active = false;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  spawn(count: number, highwayBias = false): void {
    this.clear();
    this.active = true;

    const avenues = [-320, -160, 0, 160, 320];
    for (let i = 0; i < count; i++) {
      const id = TRAFFIC_CAR_IDS[i % TRAFFIC_CAR_IDS.length];
      const spec = CAR_CATALOG.find((c) => c.id === id) || CAR_CATALOG[0];
      const custom = createDefaultCustomization(spec);
      custom.color = TRAFFIC_COLORS[(i * 3) % TRAFFIC_COLORS.length];
      custom.plateRegion = ['01', '10', '30', '60'][i % 4];
      custom.plateNumber = `T ${100 + ((i * 73) % 899)} AA`;

      const rig = CarBuilder.build(spec, custom, { addSpotLights: false, highDetail: false });
      this.group.add(rig.root);

      const isHighwayCar = highwayBias && i < Math.floor(count * 0.65);
      const axis: 'ns' | 'ew' = isHighwayCar ? 'ns' : i % 2 === 0 ? 'ns' : 'ew';
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const laneOffset = dir === 1 ? -5.2 : 5.2;

      let x = 0;
      let z = 0;
      let laneCoord = 0;

      if (isHighwayCar) {
        laneCoord = (i % 2 === 0 ? -5.2 : 5.2) + (i % 4 < 2 ? 0 : Math.sign(laneOffset) * 3.8);
        x = laneCoord;
        z = 340 + (i * 42) % 440;
      } else {
        const roadBase = avenues[i % avenues.length];
        laneCoord = roadBase + laneOffset;
        const along = -300 + ((i * 87) % 600);
        if (axis === 'ns') {
          x = laneCoord;
          z = along;
        } else {
          z = laneCoord;
          x = along;
        }
      }

      const targetSpeed = isHighwayCar ? 22 + (i % 5) * 3.5 : 10.5 + (i % 4) * 2.2;
      const car: TrafficCar = {
        rig,
        x,
        z,
        axis,
        dir,
        laneCoord,
        speed: targetSpeed * 0.7,
        targetSpeed,
        length: spec.length,
        width: spec.width,
        nearMissCooldown: 0,
      };
      this.syncCarPose(car);
      this.cars.push(car);
      this.dynamicColliders.push({ minX: 0, maxX: 0, minZ: 0, maxZ: 0, tag: 'traffic' });
    }
  }

  clear(): void {
    this.active = false;
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.cars = [];
    this.dynamicColliders = [];
  }

  getColliders(): BoxCollider[] {
    return this.dynamicColliders;
  }

  getCarPositions(): Array<{ x: number; z: number }> {
    return this.cars.map((c) => ({ x: c.x, z: c.z }));
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    playerSpeedMs: number,
    world: WorldData,
    isNight: boolean,
    onNearMiss?: () => void
  ): void {
    if (!this.active) return;
    const safeDt = Math.min(dt, 0.05);

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (car.nearMissCooldown > 0) car.nearMissCooldown -= safeDt;

      let desired = car.targetSpeed;

      // 1. Traffic light check at intersections (-160, 0, 160)
      const posAlong = car.axis === 'ns' ? car.z : car.x;
      const crossLines = [-160, 0, 160];
      for (const cl of crossLines) {
        const distToStop = (cl - car.dir * 14) - posAlong;
        const ahead = distToStop * car.dir;
        if (ahead > 0 && ahead < 18) {
          const isGreen = car.axis === 'ns' ? world.nsLightGreen : !world.nsLightGreen;
          if (!isGreen) {
            desired = 0;
          }
        }
      }

      // 2. Brake if player is directly in front
      const dxP = playerPos.x - car.x;
      const dzP = playerPos.z - car.z;
      const distP = Math.hypot(dxP, dzP);
      const fwdDotP = car.axis === 'ns' ? dzP * car.dir : dxP * car.dir;
      const latDistP = car.axis === 'ns' ? Math.abs(dxP) : Math.abs(dzP);
      if (fwdDotP > 0 && fwdDotP < 22 && latDistP < 3.4) {
        desired = 0;
      }

      // Near-miss detection for City Traffic & Highway bonuses
      if (onNearMiss && car.nearMissCooldown <= 0 && distP < 4.3 && distP > 1.8 && playerSpeedMs > 18) {
        car.nearMissCooldown = 3.5;
        onNearMiss();
      }

      // 3. Brake if another traffic car is ahead in same lane
      for (let j = 0; j < this.cars.length; j++) {
        if (i === j) continue;
        const other = this.cars[j];
        if (other.axis !== car.axis || Math.abs(other.laneCoord - car.laneCoord) > 2.2) continue;
        const gap = ((other.axis === 'ns' ? other.z - car.z : other.x - car.x)) * car.dir;
        if (gap > 0 && gap < 14) {
          desired = Math.min(desired, gap < 7 ? 0 : other.speed * 0.8);
        }
      }

      const accel = desired > car.speed ? 6.5 : 14.0;
      car.speed += (desired - car.speed) * Math.min(1, accel * safeDt);
      if (car.speed < 0.1 && desired === 0) car.speed = 0;

      const step = car.speed * car.dir * safeDt;
      if (car.axis === 'ns') {
        car.z += step;
        if (car.z > 800) car.z = -330;
        if (car.z < -340) car.z = 780;
      } else {
        car.x += step;
        if (car.x > 335) car.x = -335;
        if (car.x < -335) car.x = 335;
      }

      car.rig.setHeadlights(isNight);
      car.rig.setBraking(desired === 0 && car.speed > 0.2);

      const spinDelta = (car.speed * safeDt) / 0.3;
      car.rig.wheelSpinFL.rotation.x += spinDelta;
      car.rig.wheelSpinFR.rotation.x += spinDelta;
      car.rig.wheelSpinRL.rotation.x += spinDelta;
      car.rig.wheelSpinRR.rotation.x += spinDelta;

      this.syncCarPose(car);

      // Update dynamic collider
      const halfW = (car.axis === 'ns' ? car.width : car.length) * 0.48;
      const halfD = (car.axis === 'ns' ? car.length : car.width) * 0.48;
      this.dynamicColliders[i].minX = car.x - halfW;
      this.dynamicColliders[i].maxX = car.x + halfW;
      this.dynamicColliders[i].minZ = car.z - halfD;
      this.dynamicColliders[i].maxZ = car.z + halfD;
    }
  }

  private syncCarPose(car: TrafficCar): void {
    car.rig.root.position.set(car.x, 0, car.z);
    if (car.axis === 'ns') {
      car.rig.root.rotation.y = car.dir === 1 ? 0 : Math.PI;
    } else {
      car.rig.root.rotation.y = car.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    }
  }
}
