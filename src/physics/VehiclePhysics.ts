import * as THREE from 'three';
import { BuiltCarRig } from '../graphics/CarBuilder';
import { CarCustomization, CarModelSpec, VehicleTelemetry } from '../types/game';

export interface InputState {
  throttle: number; // 0..1
  brake: number;    // 0..1
  steer: number;    // -1 (right) to +1 (left)
  handbrake: boolean;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  tag?: string;
}

export class VehiclePhysics {
  public position = new THREE.Vector3(0, 0, 0);
  public heading = 0; // radians, 0 = +Z forward
  public velocity = new THREE.Vector3(0, 0, 0); // world XZ velocity
  public angularVelocity = 0;

  private spec: CarModelSpec;
  private custom: CarCustomization;
  private rig: BuiltCarRig;

  // Suspension & animation state
  private steerAngle = 0;
  private wheelSpin = 0;
  private pitch = 0;
  private roll = 0;
  private heave = 0;
  private heaveVel = 0;
  private prevForwardSpeed = 0;
  private prevLatSpeed = 0;

  // Vehicle state
  public fuel = 100;
  public health = 100;
  public headlightsOn = false;
  public isGrounded = true;
  public totalDistanceM = 0;
  private gear = 1;
  private rpm = 850;
  private isDrifting = false;
  private driftAngleDeg = 0;
  private lastSlipAmount = 0;

  constructor(spec: CarModelSpec, custom: CarCustomization, rig: BuiltCarRig) {
    this.spec = spec;
    this.custom = custom;
    this.rig = rig;
  }

  reset(x: number, z: number, headingRad: number): void {
    this.position.set(x, 0, z);
    this.heading = headingRad;
    this.velocity.set(0, 0, 0);
    this.angularVelocity = 0;
    this.steerAngle = 0;
    this.pitch = 0;
    this.roll = 0;
    this.heave = 0;
    this.heaveVel = 0;
    this.prevForwardSpeed = 0;
    this.prevLatSpeed = 0;
    this.gear = 1;
    this.rpm = 850;
    this.syncTransform(0);
  }

  getForwardVector(): THREE.Vector3 {
    return new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
  }

  getRightVector(): THREE.Vector3 {
    // Facing +Z with +X left => right is (-cos, 0, sin)
    return new THREE.Vector3(-Math.cos(this.heading), 0, Math.sin(this.heading));
  }

  getSpeedMs(): number {
    return this.velocity.length();
  }

  getSpeedKmh(): number {
    return this.velocity.length() * 3.6;
  }

  getSlipAmount(): number {
    return this.lastSlipAmount;
  }

  update(
    dt: number,
    input: InputState,
    sensitivity: number,
    isRaining: boolean,
    colliders: BoxCollider[],
    onCollide?: (intensity: number, tag?: string) => void
  ): VehicleTelemetry {
    const safeDt = Math.min(dt, 0.05);

    // Upgrade bonuses
    const engLvl = this.custom.upgrades.engine;
    const brkLvl = this.custom.upgrades.brakes;
    const susLvl = this.custom.upgrades.suspension;
    const hndLvl = this.custom.upgrades.handling;

    const topSpeedMs = ((this.spec.topSpeed + engLvl * 11) / 3.6);
    const massFactor = 1100 / this.spec.mass;
    const accelPower = (5.8 + (this.spec.acceleration / 100) * 8.5 + engLvl * 1.15) * (0.75 + massFactor * 0.25);
    const brakePower = 11.5 + (this.spec.braking / 100) * 10 + brkLvl * 1.6;
    const gripBase = (5.2 + (this.spec.handling / 100) * 5.2 + hndLvl * 0.8) * (isRaining ? 0.72 : 1.0);

    // Decompose current velocity into local forward & lateral
    const fwd = this.getForwardVector();
    const right = this.getRightVector(); // points right (-X local)
    let vForward = this.velocity.dot(fwd);
    let vRight = this.velocity.dot(right);
    const speedMs = Math.hypot(vForward, vRight);
    const speedKmh = speedMs * 3.6;

    // Steering angle target (speed-sensitive)
    const maxSteer = 0.56 - Math.min(0.28, (speedKmh / 240) * 0.28);
    const targetSteer = input.steer * maxSteer * Math.max(0.6, Math.min(1.5, sensitivity));
    const steerRate = 6.5 + hndLvl * 0.6;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, steerRate * safeDt);

    // Acceleration / Brake / Reverse logic
    const hasFuel = this.fuel > 0.1;
    let reversing = false;
    let brakingVisual = false;
    let driveForce = 0;

    if (input.throttle > 0 && hasFuel) {
      if (vForward < -1.2) {
        // Braking while rolling backwards
        driveForce = brakePower * input.throttle;
        brakingVisual = true;
      } else {
        // Forward acceleration tapering toward top speed
        const speedRatio = Math.max(0, vForward / topSpeedMs);
        const curve = Math.max(0.08, 1 - Math.pow(speedRatio, 1.55));
        driveForce = accelPower * input.throttle * curve;
        this.fuel = Math.max(0, this.fuel - safeDt * (0.045 + input.throttle * 0.085));
      }
    }

    if (input.brake > 0) {
      if (vForward > 1.2) {
        driveForce -= brakePower * input.brake;
        brakingVisual = true;
      } else if (hasFuel) {
        // Reverse gear
        reversing = true;
        const maxRevMs = 15.5; // ~55 km/h reverse
        if (vForward > -maxRevMs) {
          driveForce -= accelPower * 0.62 * input.brake;
        }
        brakingVisual = input.brake > 0.5 && vForward > -0.3;
      }
    }

    if (input.handbrake) {
      brakingVisual = true;
      const hbDrag = Math.min(Math.abs(vForward), 9.5 * safeDt);
      vForward -= Math.sign(vForward) * hbDrag;
    }

    // Apply longitudinal force + aerodynamic/rolling drag
    const drag = (0.28 + 0.00055 * vForward * vForward) * (input.throttle === 0 && input.brake === 0 ? 1.45 : 1.0);
    vForward += driveForce * safeDt;
    if (Math.abs(vForward) > 0.01) {
      vForward -= Math.sign(vForward) * Math.min(Math.abs(vForward), drag * safeDt);
    }
    if (input.throttle === 0 && input.brake === 0 && Math.abs(vForward) < 0.25) {
      vForward = 0;
    }

    // Steering yaw & lateral grip (drifting physics!)
    const steerDirection = vForward >= -0.2 ? 1 : -1;
    const speedSteerFactor = Math.min(1, speedMs / 3.5);
    const turnResponsiveness = (2.15 + (this.spec.handling / 100) * 0.85) * (input.handbrake ? 1.38 : 1.0);
    const targetYawRate = this.steerAngle * turnResponsiveness * speedSteerFactor * steerDirection * (1 + Math.min(0.45, speedMs / 45));
    this.angularVelocity += (targetYawRate - this.angularVelocity) * Math.min(1, 11 * safeDt);
    this.heading += this.angularVelocity * safeDt;

    // Lateral friction (handbrake & high driftFactor lower lateral grip for smooth drifts)
    const driftSlipReduction = input.handbrake ? 0.22 : (1 - this.spec.driftFactor * 0.28);
    const lateralGrip = gripBase * driftSlipReduction;
    const latReduction = Math.min(Math.abs(vRight), Math.abs(vRight) * lateralGrip * safeDt);
    vRight -= Math.sign(vRight) * latReduction;

    // Reconstruct world velocity using updated heading
    const newFwd = this.getForwardVector();
    const newRight = this.getRightVector();
    this.velocity.copy(newFwd).multiplyScalar(vForward).addScaledVector(newRight, vRight);

    // Move & resolve collisions
    const prevX = this.position.x;
    const prevZ = this.position.z;
    this.position.addScaledVector(this.velocity, safeDt);

    // Keep inside playable world bounds (-860 .. +860)
    const worldLimit = 865;
    if (Math.abs(this.position.x) > worldLimit) {
      this.position.x = Math.sign(this.position.x) * worldLimit;
      this.velocity.x *= -0.3;
    }
    if (Math.abs(this.position.z) > worldLimit) {
      this.position.z = Math.sign(this.position.z) * worldLimit;
      this.velocity.z *= -0.3;
    }

    this.resolveCollisions(colliders, prevX, prevZ, onCollide);

    const movedDist = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
    this.totalDistanceM += movedDist;

    // Drift detection
    const driftRad = speedMs > 3.5 ? Math.abs(Math.atan2(vRight, Math.max(0.5, Math.abs(vForward)))) : 0;
    this.driftAngleDeg = THREE.MathUtils.radToDeg(driftRad);
    this.isDrifting = speedKmh > 22 && this.driftAngleDeg > 11 && Math.abs(vForward) > 2;
    this.lastSlipAmount =
      (this.isDrifting ? Math.min(1, (this.driftAngleDeg - 8) / 35) : 0) +
      (input.handbrake && speedKmh > 18 ? 0.65 : 0);

    // Suspension pitch, roll, and heave
    const longAccel = (vForward - this.prevForwardSpeed) / Math.max(0.008, safeDt);
    const latAccel = (vRight - this.prevLatSpeed) / Math.max(0.008, safeDt);
    this.prevForwardSpeed = vForward;
    this.prevLatSpeed = vRight;

    const stiff = 1 - susLvl * 0.11;
    const targetPitch = THREE.MathUtils.clamp(-longAccel * 0.0038 * stiff, -0.075, 0.075);
    const targetRoll = THREE.MathUtils.clamp(-latAccel * 0.0052 * stiff, -0.095, 0.095);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, 9 * safeDt);
    this.roll += (targetRoll - this.roll) * Math.min(1, 9 * safeDt);

    // Subtle road surface suspension bounce
    const bumpTarget = speedMs > 2 ? Math.sin(this.totalDistanceM * 0.85) * 0.006 * stiff : 0;
    this.heaveVel += (bumpTarget - this.heave) * 65 * safeDt;
    this.heaveVel *= Math.exp(-8 * safeDt);
    this.heave += this.heaveVel * safeDt;

    // Gear & RPM simulation
    this.updateTransmission(speedKmh, vForward, input.throttle, reversing);

    // Wheel spin & steering visual update
    const wheelCircumDist = vForward * safeDt;
    this.wheelSpin += wheelCircumDist / Math.max(0.15, this.spec.wheelRadius);
    this.syncTransform(safeDt);

    // Rig lights
    this.rig.setBraking(brakingVisual);
    this.rig.setReversing(reversing);

    return {
      speedKmh,
      rpm: this.rpm,
      maxRpm: 7200,
      gear: reversing ? 'R' : speedKmh < 1.2 && input.throttle === 0 ? 'N' : String(this.gear),
      throttle: input.throttle,
      brake: input.brake,
      steering: this.steerAngle / Math.max(0.1, maxSteer),
      handbrake: input.handbrake,
      isDrifting: this.isDrifting,
      driftAngleDeg: this.driftAngleDeg,
      fuel: this.fuel,
      health: this.health,
      headlightsOn: this.headlightsOn,
    };
  }

  private updateTransmission(speedKmh: number, vForward: number, throttle: number, reversing: boolean): void {
    const maxKmh = this.spec.topSpeed + this.custom.upgrades.engine * 11;
    if (reversing) {
      this.gear = 0;
      const revNorm = Math.min(1, Math.abs(vForward * 3.6) / 55);
      this.rpm = 1100 + revNorm * 4800 + throttle * 600;
      return;
    }

    const thresholds = [0, maxKmh * 0.19, maxKmh * 0.36, maxKmh * 0.54, maxKmh * 0.72, maxKmh * 0.88, maxKmh * 1.15];
    let g = 1;
    for (let i = 1; i <= 6; i++) {
      if (speedKmh >= thresholds[i] && i < 6) {
        g = i + 1;
      }
    }
    this.gear = g;

    const gearLow = thresholds[g - 1];
    const gearHigh = thresholds[g];
    const inGearRatio = THREE.MathUtils.clamp((speedKmh - gearLow) / Math.max(10, gearHigh - gearLow), 0, 1);
    const targetRpm = 900 + inGearRatio * 5600 + throttle * 750;
    this.rpm += (targetRpm - this.rpm) * 0.18;
  }

  private resolveCollisions(
    colliders: BoxCollider[],
    prevX: number,
    prevZ: number,
    onCollide?: (intensity: number, tag?: string) => void
  ): void {
    const r = Math.max(this.spec.width, this.spec.length * 0.42) * 0.55;
    const px = this.position.x;
    const pz = this.position.z;

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      // Broadphase check
      if (px + r < c.minX || px - r > c.maxX || pz + r < c.minZ || pz - r > c.maxZ) continue;

      const closestX = THREE.MathUtils.clamp(px, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(pz, c.minZ, c.maxZ);
      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < r * r) {
        const dist = Math.sqrt(distSq);
        let nx = 0;
        let nz = 0;
        if (dist > 0.0001) {
          nx = dx / dist;
          nz = dz / dist;
        } else {
          // Fallback push toward previous position
          const pdx = prevX - (c.minX + c.maxX) * 0.5;
          const pdz = prevZ - (c.minZ + c.maxZ) * 0.5;
          const plen = Math.hypot(pdx, pdz) || 1;
          nx = pdx / plen;
          nz = pdz / plen;
        }

        const overlap = r - dist;
        this.position.x += nx * overlap;
        this.position.z += nz * overlap;

        const impactSpeed = -(this.velocity.x * nx + this.velocity.z * nz);
        if (impactSpeed > 0.5) {
          this.velocity.x += nx * impactSpeed * 1.32;
          this.velocity.z += nz * impactSpeed * 1.32;
          this.velocity.multiplyScalar(0.76);
          const intensity = Math.min(1, impactSpeed / 22);
          this.health = Math.max(5, this.health - intensity * 9);
          this.heaveVel -= intensity * 0.35;
          onCollide?.(intensity, c.tag);
        }
      }
    }
  }

  private syncTransform(_dt: number): void {
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.heading;

    // Suspension pitch/roll/heave
    this.rig.bodyGroup.rotation.x = this.pitch;
    this.rig.bodyGroup.rotation.z = this.roll;
    this.rig.bodyGroup.position.y = this.heave;

    // Wheels
    this.rig.wheelSteerFL.rotation.y = this.steerAngle;
    this.rig.wheelSteerFR.rotation.y = this.steerAngle;
    this.rig.wheelSpinFL.rotation.x = this.wheelSpin;
    this.rig.wheelSpinFR.rotation.x = this.wheelSpin;
    this.rig.wheelSpinRL.rotation.x = this.wheelSpin;
    this.rig.wheelSpinRR.rotation.x = this.wheelSpin;

    // Animated steering wheel inside cockpit
    this.rig.steeringWheel.rotation.z = -this.steerAngle * 3.2;
  }
}
