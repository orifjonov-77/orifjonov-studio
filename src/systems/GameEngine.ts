import * as THREE from 'three';
import { TrafficSystem } from '../ai/TrafficSystem';
import { SoundEngine } from '../audio/SoundEngine';
import { getCarById } from '../data/cars';
import { BuiltCarRig, CarBuilder } from '../graphics/CarBuilder';
import { EnvironmentManager } from '../graphics/EnvironmentManager';
import { WorldBuilder, WorldData } from '../graphics/WorldBuilder';
import { BoxCollider, InputState, VehiclePhysics } from '../physics/VehiclePhysics';
import { CameraMode, GameModeId, PlayerSaveData, VehicleTelemetry } from '../types/game';
import { GameModesManager, ModeHUDStatus } from './GameModes';
import { GarageController } from './GarageController';
import { LifeAndPoliceSystem } from './LifeAndPoliceSystem';
import { MultiplayerManager } from './MultiplayerManager';
import { StorageManager } from './StorageManager';
import { AccountManager } from './AccountManager';

export interface EngineCallbacks {
  onHudUpdate: (
    telemetry: VehicleTelemetry,
    modeStatus: ModeHUDStatus,
    nearbyZone: { type: 'gas' | 'repair' | 'car' | 'building' | 'exit'; name: string } | null,
    wantedLevel: number,
    isOnFoot: boolean,
    multiplayerCount: number
  ) => void;
  onToast: (msg: string) => void;
  onSaveChanged: () => void;
  onTogglePause: () => void;
  onOpenGarageFromWorld: () => void;
}

const CAMERA_MODES: CameraMode[] = ['chase', 'far_chase', 'hood', 'cockpit', 'cinematic'];

export class GameEngine {
  public renderer: THREE.WebGLRenderer;
  public worldScene: THREE.Scene;
  public worldCamera: THREE.PerspectiveCamera;
  public env: EnvironmentManager;
  public worldData: WorldData;
  public traffic: TrafficSystem;
  public modes: GameModesManager;
  public garage: GarageController;
  public sound: SoundEngine;
  public life: LifeAndPoliceSystem;
  public multiplayer: MultiplayerManager;

  public saveData: PlayerSaveData;
  public activeScreen: 'menu' | 'garage' | 'driving' = 'menu';
  public currentMode: GameModeId = 'free_drive';
  public paused = false;
  public isOnFoot = false;
  public onFootPos = new THREE.Vector3(0, 0, 0);
  public onFootHeading = 0;
  private onFootWalkPhase = 0;

  private playerRig: BuiltCarRig | null = null;
  private physics: VehiclePhysics | null = null;
  private cameraModeIdx = 0;
  private camPosSmooth = new THREE.Vector3(0, 4, -10);
  private camLookSmooth = new THREE.Vector3(0, 1, 0);
  private camShake = 0;

  // Input
  private keys = new Set<string>();
  public touchInput: InputState = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  private smokeAccum = 0;
  private distMissionAccumKm = 0;
  private elapsedTime = 0;
  private lastTime = performance.now();
  private callbacks: EngineCallbacks;
  private nearbyZone: { type: 'gas' | 'repair' | 'car' | 'building' | 'exit'; name: string } | null = null;

  constructor(container: HTMLElement, saveData: PlayerSaveData, callbacks: EngineCallbacks) {
    this.saveData = saveData;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, saveData.settings.quality === 'high' ? 2 : 1.35));
    this.renderer.shadowMap.enabled = saveData.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.worldScene = new THREE.Scene();
    this.worldCamera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.15, 1600);

    this.sound = new SoundEngine();
    this.env = new EnvironmentManager(this.worldScene);
    this.worldData = WorldBuilder.build(this.worldScene, this.env);
    this.traffic = new TrafficSystem(this.worldScene);
    this.modes = new GameModesManager(this.worldScene);
    this.garage = new GarageController(this.renderer.domElement);
    this.life = new LifeAndPoliceSystem(this.worldScene);
    this.multiplayer = new MultiplayerManager(this.worldScene);

    this.applySettings();
    this.refreshGarageCar();

    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));

    requestAnimationFrame((t) => this.loop(t));
  }

  applySettings(): void {
    const s = this.saveData.settings;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, s.quality === 'high' ? 2 : s.quality === 'medium' ? 1.4 : 1));
    this.renderer.shadowMap.enabled = s.shadows;
    this.env.setQuality(s.quality, s.shadows);
    this.env.setTimeOfDay(s.timeOfDay);
    this.env.setWeather(s.weather);
    this.sound.setVolume(s.sfxVolume);
    this.sound.setMusicEnabled(s.musicEnabled);
  }

  refreshGarageCar(): void {
    const car = getCarById(this.saveData.selectedCarId);
    const custom = this.saveData.customizations[car.id];
    this.garage.showCar(car, custom);
  }

  setMenuScreen(screen: 'menu' | 'garage'): void {
    this.activeScreen = screen;
    this.paused = false;
    this.sound.setDrivingActive(false);
    this.garage.controls.enabled = screen === 'garage';
    this.garage.setAutoRotate(screen === 'menu' || screen === 'garage');
    this.refreshGarageCar();
  }

  startGame(mode: GameModeId): void {
    this.sound.init();
    this.currentMode = mode;
    this.activeScreen = 'driving';
    this.paused = false;
    this.garage.controls.enabled = false;
    this.sound.setDrivingActive(true);

    // Build player car
    if (this.playerRig) {
      this.worldScene.remove(this.playerRig.root);
      this.playerRig = null;
    }

    const spec = getCarById(this.saveData.selectedCarId);
    const custom = this.saveData.customizations[spec.id];
    const rig = CarBuilder.build(spec, custom, { addSpotLights: true, highDetail: true });
    this.worldScene.add(rig.root);
    this.playerRig = rig;

    const physics = new VehiclePhysics(spec, custom, rig);
    const spawn = this.modes.getSpawnPoint(mode);
    physics.reset(spawn.x, spawn.z, spawn.heading);
    physics.headlightsOn = this.env.isNightTime() || this.env.isRaining();
    rig.setHeadlights(physics.headlightsOn);
    this.physics = physics;

    // Snap camera immediately behind car
    const back = new THREE.Vector3(-Math.sin(spawn.heading), 0, -Math.cos(spawn.heading));
    this.camPosSmooth.copy(physics.position).addScaledVector(back, 7.2).add(new THREE.Vector3(0, 2.8, 0));
    this.camLookSmooth.copy(physics.position).add(new THREE.Vector3(0, 1.1, 0));

    // Traffic setup by mode
    if (mode === 'city_traffic') {
      this.traffic.spawn(28, false);
    } else if (mode === 'highway') {
      this.traffic.spawn(26, true);
    } else if (mode === 'free_drive') {
      this.traffic.spawn(14, false);
    } else {
      this.traffic.clear();
    }

    this.isOnFoot = false;
    this.life.playerAvatar.group.visible = false;
    this.life.clearPolice();
    this.modes.startMode(mode);
  }

  cycleCamera(): CameraMode {
    this.cameraModeIdx = (this.cameraModeIdx + 1) % CAMERA_MODES.length;
    const mode = CAMERA_MODES[this.cameraModeIdx];
    this.callbacks.onToast(`Kamera: ${mode.toUpperCase()}`);
    return mode;
  }

  toggleHeadlights(): void {
    if (!this.physics || !this.playerRig) return;
    this.physics.headlightsOn = !this.physics.headlightsOn;
    this.playerRig.setHeadlights(this.physics.headlightsOn);
    this.sound.playClick();
  }

  resetCar(): void {
    if (!this.physics) return;
    const spawn = this.modes.getSpawnPoint(this.currentMode);
    this.physics.reset(spawn.x, spawn.z, spawn.heading);
    this.callbacks.onToast('Mashina tiklandi');
  }

  triggerZoneAction(): void {
    if (!this.physics) return;

    if (this.nearbyZone?.type === 'gas') {
      this.physics.fuel = 100;
      this.sound.playSuccess();
      this.callbacks.onToast('Bak to‘liq to‘ldirildi (100%)!');
      return;
    }
    if (this.nearbyZone?.type === 'repair') {
      this.physics.health = 100;
      this.sound.playSuccess();
      this.callbacks.onToast('Avtomobil ta’mirlandi! Garajga o‘tilmoqda...');
      this.callbacks.onOpenGarageFromWorld();
      return;
    }
    if (this.nearbyZone?.type === 'building') {
      const b = this.life.buildings.find((x) => x.name === this.nearbyZone?.name);
      if (b) {
        this.physics.health = 100;
        this.saveData.money += b.reward;
        StorageManager.save(this.saveData);
        this.callbacks.onSaveChanged();
        this.sound.playSuccess();
        this.callbacks.onToast(`🏢 ${b.name}: ${b.description} (+$${b.reward})`);
      }
      return;
    }

    // Enter / Exit Vehicle
    if (!this.isOnFoot) {
      // Exit car
      if (this.physics.getSpeedKmh() > 15) {
        this.callbacks.onToast('Mashinadan tushish uchun tezlikni pasaytiring!');
        return;
      }
      this.isOnFoot = true;
      const right = this.physics.getRightVector();
      this.onFootPos.copy(this.physics.position).addScaledVector(right, -1.6);
      this.onFootHeading = this.physics.heading;
      this.life.playerAvatar.group.position.copy(this.onFootPos);
      this.life.playerAvatar.group.rotation.y = this.onFootHeading;
      this.life.playerAvatar.group.visible = true;
      this.sound.setDrivingActive(false);
      this.callbacks.onToast('Piyoda rejimi — boshqa mashinaga yoki binoga kiring (F)');
    } else {
      // Check if near a parked car
      for (const pc of this.life.parkedCars) {
        if (Math.hypot(this.onFootPos.x - pc.x, this.onFootPos.z - pc.z) < 4.5) {
          this.isOnFoot = false;
          this.life.playerAvatar.group.visible = false;
          this.saveData.selectedCarId = pc.carId;
          StorageManager.save(this.saveData);
          this.sound.setDrivingActive(true);
          // Rebuild player rig with new car at parked spot
          if (this.playerRig) this.worldScene.remove(this.playerRig.root);
          const spec = getCarById(pc.carId);
          const custom = this.saveData.customizations[pc.carId];
          this.playerRig = CarBuilder.build(spec, custom, { addSpotLights: true, highDetail: true });
          this.worldScene.add(this.playerRig.root);
          this.physics = new VehiclePhysics(spec, custom, this.playerRig);
          this.physics.reset(pc.x, pc.z, pc.heading);
          this.callbacks.onToast(`🚗 ${pc.name} ga o‘tirdingiz!`);
          return;
        }
      }

      // Check if near own car
      if (Math.hypot(this.onFootPos.x - this.physics.position.x, this.onFootPos.z - this.physics.position.z) < 4.5) {
        this.isOnFoot = false;
        this.life.playerAvatar.group.visible = false;
        this.sound.setDrivingActive(true);
        this.callbacks.onToast('Mashinaga o‘tirdingiz!');
      }
    }
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    const code = e.code;
    this.keys.add(code);

    if (this.activeScreen !== 'driving') return;

    if (code === 'KeyC') this.cycleCamera();
    else if (code === 'KeyR') this.resetCar();
    else if (code === 'KeyL') this.toggleHeadlights();
    else if (code === 'KeyH') this.sound.playHorn();
    else if (code === 'KeyF') this.triggerZoneAction();
    else if (code === 'Escape') this.callbacks.onTogglePause();
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private gatherInput(): InputState {
    if (this.modes.isRaceLocked()) {
      return { throttle: 0, brake: 0, steer: 0, handbrake: true };
    }

    let throttle = this.touchInput.throttle;
    let brake = this.touchInput.brake;
    let steer = this.touchInput.steer;
    let handbrake = this.touchInput.handbrake;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) brake = 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
    if (this.keys.has('Space')) handbrake = true;

    steer = THREE.MathUtils.clamp(steer, -1, 1);
    return { throttle, brake, steer, handbrake };
  }

  private updateCamera(dt: number, telemetry: VehicleTelemetry): void {
    if (!this.physics) return;
    const pos = this.physics.position;
    const heading = this.physics.heading;
    const fwd = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    const right = new THREE.Vector3(-Math.cos(heading), 0, Math.sin(heading));
    const spec = getCarById(this.saveData.selectedCarId);

    const camMode = CAMERA_MODES[this.cameraModeIdx];
    const speedRatio = Math.min(1, telemetry.speedKmh / 220);

    const isMobile = window.innerWidth < 820;
    const baseFov = isMobile ? 68 : 60;

    if (camMode === 'hood') {
      const hoodPos = pos.clone().addScaledVector(fwd, spec.length * 0.18).add(new THREE.Vector3(0, spec.height * 0.92, 0));
      const look = hoodPos.clone().addScaledVector(fwd, 25);
      this.worldCamera.position.copy(hoodPos);
      this.worldCamera.lookAt(look);
      this.worldCamera.fov = (isMobile ? 74 : 66) + speedRatio * 12;
    } else if (camMode === 'cockpit') {
      // Left-hand drive seat
      const eyePos = pos
        .clone()
        .addScaledVector(right, -spec.width * 0.22)
        .addScaledVector(fwd, spec.length * 0.04)
        .add(new THREE.Vector3(0, spec.height * 0.78, 0));
      const look = eyePos.clone().addScaledVector(fwd, 24).add(new THREE.Vector3(0, -0.35, 0));
      this.worldCamera.position.copy(eyePos);
      this.worldCamera.lookAt(look);
      this.worldCamera.fov = (isMobile ? 78 : 72) + speedRatio * 8;
    } else if (camMode === 'cinematic') {
      const ang = this.elapsedTime * 0.45;
      const targetCam = pos.clone().add(new THREE.Vector3(Math.sin(ang) * 7.5, 2.6, Math.cos(ang) * 7.5));
      this.camPosSmooth.lerp(targetCam, Math.min(1, 5 * dt));
      this.worldCamera.position.copy(this.camPosSmooth);
      this.worldCamera.lookAt(pos.x, pos.y + 0.9, pos.z);
      this.worldCamera.fov = isMobile ? 58 : 52;
    } else {
      // Chase / Far Chase
      const dist = (camMode === 'far_chase' ? 8.8 : 6.3) * (isMobile ? 1.15 : 1.0);
      const height = (camMode === 'far_chase' ? 3.2 : 2.45) * (isMobile ? 1.12 : 1.0);
      const desired = pos.clone().addScaledVector(fwd, -(dist + speedRatio * 1.4)).add(new THREE.Vector3(0, height, 0));
      this.camPosSmooth.lerp(desired, Math.min(1, 7.5 * dt));

      const lookTarget = pos.clone().addScaledVector(fwd, 4.5).add(new THREE.Vector3(0, 1.0, 0));
      this.camLookSmooth.lerp(lookTarget, Math.min(1, 11 * dt));

      this.worldCamera.position.copy(this.camPosSmooth);
      if (this.camShake > 0.01) {
        this.worldCamera.position.x += (Math.random() - 0.5) * this.camShake;
        this.worldCamera.position.y += (Math.random() - 0.5) * this.camShake;
        this.camShake *= Math.exp(-8 * dt);
      }
      this.worldCamera.lookAt(this.camLookSmooth);
      this.worldCamera.fov = baseFov + speedRatio * 15;
    }

    this.worldCamera.updateProjectionMatrix();
  }

  private loop(now: number): void {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.elapsedTime += dt;

    if (this.activeScreen === 'menu' || this.activeScreen === 'garage') {
      this.garage.update(dt);
      this.renderer.render(this.garage.scene, this.garage.camera);
    } else if (this.activeScreen === 'driving') {
      if (!this.paused && this.physics) {
        const input = this.gatherInput();
        const allColliders: BoxCollider[] = [
          ...this.worldData.colliders,
          ...this.traffic.getColliders(),
          ...this.modes.getColliders(),
        ];

        const prevDistM = this.physics.totalDistanceM;
        let telemetry: VehicleTelemetry;
        if (this.isOnFoot) {
          // On-foot walking movement
          const walkSpeed = 6.5;
          this.onFootHeading += input.steer * 2.8 * dt;
          const move = (input.throttle - input.brake) * walkSpeed * dt;
          this.onFootPos.x += Math.sin(this.onFootHeading) * move;
          this.onFootPos.z += Math.cos(this.onFootHeading) * move;
          this.life.playerAvatar.group.position.copy(this.onFootPos);
          this.life.playerAvatar.group.rotation.y = this.onFootHeading;
          if (Math.abs(move) > 0.01) {
            this.onFootWalkPhase += dt * 10;
            this.life.playerAvatar.leftLeg.rotation.x = Math.sin(this.onFootWalkPhase) * 0.5;
            this.life.playerAvatar.rightLeg.rotation.x = -Math.sin(this.onFootWalkPhase) * 0.5;
          }
          telemetry = {
            speedKmh: Math.abs(input.throttle - input.brake) * 6,
            rpm: 0,
            maxRpm: 7200,
            gear: 'P',
            throttle: 0,
            brake: 0,
            steering: 0,
            handbrake: false,
            isDrifting: false,
            driftAngleDeg: 0,
            fuel: this.physics.fuel,
            health: this.physics.health,
            headlightsOn: false,
          };
        } else {
          telemetry = this.physics.update(
            dt,
            input,
            this.saveData.settings.steeringSensitivity,
            this.env.isRaining(),
            allColliders,
            (intensity) => {
              this.sound.playCollision(intensity);
              this.camShake = Math.min(0.45, intensity * 0.4);
            }
          );
        }

        const deltaKm = (this.physics.totalDistanceM - prevDistM) / 1000;
        this.saveData.totalDistanceKm += deltaKm;
        this.distMissionAccumKm += deltaKm;
        if (this.distMissionAccumKm >= 2.0 && this.currentMode === 'free_drive') {
          this.completeMission('m_city_explore');
        }

        // Tire smoke on drift / burnout
        if (telemetry.isDrifting || (input.handbrake && telemetry.speedKmh > 16)) {
          this.smokeAccum += dt;
          if (this.smokeAccum > 0.045) {
            this.smokeAccum = 0;
            const spec = getCarById(this.saveData.selectedCarId);
            const right = this.physics.getRightVector();
            const fwd = this.physics.getForwardVector();
            const rearBase = this.physics.position.clone().addScaledVector(fwd, -spec.wheelbase * 0.5);
            this.env.spawnTireSmoke(
              rearBase.x + right.x * spec.trackWidth * 0.45,
              0,
              rearBase.z + right.z * spec.trackWidth * 0.45,
              1
            );
            this.env.spawnTireSmoke(
              rearBase.x - right.x * spec.trackWidth * 0.45,
              0,
              rearBase.z - right.z * spec.trackWidth * 0.45,
              1
            );
          }
        }

        // Environment & World updates
        this.env.update(dt, this.physics.position);
        this.worldData.update(this.elapsedTime, this.env.isNightTime());

        // Traffic AI
        this.traffic.update(
          dt,
          this.physics.position,
          this.physics.getSpeedMs(),
          this.worldData,
          this.env.isNightTime(),
          () => {
            this.modes.notifyNearMiss((amt, msg) => {
              this.saveData.money += amt;
              this.callbacks.onToast(msg);
              StorageManager.save(this.saveData);
              this.callbacks.onSaveChanged();
            });
          }
        );

        // Mode & Missions
        const modeStatus = this.modes.update(dt, this.physics.position, this.physics.heading, telemetry, {
          onMoneyReward: (amount, reason) => {
            this.saveData.money += amount;
            this.sound.playSuccess();
            this.callbacks.onToast(reason);
            StorageManager.save(this.saveData);
            this.callbacks.onSaveChanged();
          },
          onMissionProgress: (missionId) => {
            this.completeMission(missionId);
          },
          onTeleportPlayer: (x, z, heading) => {
            this.physics?.reset(x, z, heading);
          },
          onDriftScoreRecord: (score) => {
            if (score > this.saveData.bestDriftScore) {
              this.saveData.bestDriftScore = Math.round(score);
              StorageManager.save(this.saveData);
            }
          },
          onRaceWin: () => {
            this.saveData.bestRaceWins += 1;
            StorageManager.save(this.saveData);
          },
        });

        // Interactive zones (Gas stations / Avtoservis / Buildings / Parked Cars)
        const activeX = this.isOnFoot ? this.onFootPos.x : this.physics.position.x;
        const activeZ = this.isOnFoot ? this.onFootPos.z : this.physics.position.z;
        this.nearbyZone = null;
        for (const z of this.worldData.zones) {
          if (Math.hypot(activeX - z.x, activeZ - z.z) < z.radius) {
            this.nearbyZone = { type: z.type, name: z.name };
            break;
          }
        }
        if (!this.nearbyZone) {
          for (const b of this.life.buildings) {
            if (Math.hypot(activeX - b.x, activeZ - b.z) < 7) {
              this.nearbyZone = { type: 'building', name: b.name };
              break;
            }
          }
        }
        if (!this.nearbyZone && this.isOnFoot) {
          for (const pc of this.life.parkedCars) {
            if (Math.hypot(activeX - pc.x, activeZ - pc.z) < 4.5) {
              this.nearbyZone = { type: 'car', name: pc.name };
              break;
            }
          }
        }

        // Life, Pedestrians, 6 Speed Radars, Red Light Fines & Police Chase
        this.life.update(
          dt,
          this.elapsedTime,
          activeX,
          activeZ,
          telemetry.speedKmh,
          this.isOnFoot,
          this.worldData,
          {
            onFine: (amount, reason) => {
              this.saveData.money = Math.max(0, this.saveData.money - amount);
              StorageManager.save(this.saveData);
              this.callbacks.onSaveChanged();
              this.sound.playCollision(0.4);
              this.callbacks.onToast(reason);
            },
            onPlayerDamage: (dmg) => {
              if (!this.physics) return;
              this.physics.health = Math.max(0, this.physics.health - dmg);
              this.sound.playCollision(0.7);
              this.camShake = 0.35;
              if (this.physics.health <= 0) {
                this.saveData.money = Math.max(0, this.saveData.money - 500);
                StorageManager.save(this.saveData);
                this.callbacks.onSaveChanged();
                this.life.clearPolice();
                this.isOnFoot = false;
                this.life.playerAvatar.group.visible = false;
                this.sound.setDrivingActive(true);
                this.physics.health = 100;
                const sp = this.modes.getSpawnPoint(this.currentMode);
                this.physics.reset(sp.x, sp.z, sp.heading);
                this.callbacks.onToast('🚔 MELITSIYA QO‘LGA OLDI / O‘LDIRILDI! Jarima: -$500');
              }
            },
            onPoliceTriggered: () => {
              this.callbacks.onToast('🚨 DIQQAT! Odam urdingiz — MELITSIYA QUYMOQDA!');
            },
          }
        );

        // Multiplayer Sync
        const spec = getCarById(this.saveData.selectedCarId);
        const custom = this.saveData.customizations[spec.id];
        const myName = AccountManager.getActiveEmail() || 'Haydovchi';
        this.multiplayer.update(
          dt,
          myName,
          spec.id,
          custom.color,
          activeX,
          activeZ,
          this.isOnFoot ? this.onFootHeading : this.physics.heading,
          telemetry.speedKmh
        );

        // Audio
        if (!this.isOnFoot) {
          this.sound.updateDriveAudio(
            telemetry.rpm,
            telemetry.maxRpm,
            telemetry.throttle,
            telemetry.speedKmh,
            this.physics.getSlipAmount(),
            spec.enginePitch,
            this.env.isRaining()
          );
        }

        if (this.isOnFoot) {
          const back = new THREE.Vector3(-Math.sin(this.onFootHeading), 0, -Math.cos(this.onFootHeading));
          const desired = this.onFootPos.clone().addScaledVector(back, 4.2).add(new THREE.Vector3(0, 2.2, 0));
          this.camPosSmooth.lerp(desired, Math.min(1, 8 * dt));
          this.worldCamera.position.copy(this.camPosSmooth);
          this.worldCamera.lookAt(this.onFootPos.x, 1.3, this.onFootPos.z);
        } else {
          this.updateCamera(dt, telemetry);
        }

        this.callbacks.onHudUpdate(
          telemetry,
          modeStatus,
          this.nearbyZone,
          this.life.wantedLevel,
          this.isOnFoot,
          this.multiplayer.getPlayerCount()
        );
      }

      this.renderer.render(this.worldScene, this.worldCamera);
    }

    requestAnimationFrame((t) => this.loop(t));
  }

  private completeMission(missionId: string): void {
    if (this.saveData.completedMissions.includes(missionId)) return;
    this.saveData.completedMissions.push(missionId);
    const rewards: Record<string, number> = {
      m_city_explore: 3500,
      m_traffic_slalom: 5000,
      m_tashkent_gp: 12000,
      m_parking_pro: 6500,
      m_drift_king: 8500,
      m_highway_flash: 9500,
    };
    const bonus = rewards[missionId] || 3000;
    this.saveData.money += bonus;
    this.sound.playSuccess();
    this.callbacks.onToast(`MISSIYA BAJARILDI! +$${bonus.toLocaleString()}`);
    StorageManager.save(this.saveData);
    this.callbacks.onSaveChanged();
  }

  getPlayerTransform(): { x: number; z: number; heading: number } {
    if (!this.physics) return { x: 0, z: 0, heading: 0 };
    return { x: this.physics.position.x, z: this.physics.position.z, heading: this.physics.heading };
  }

  private onResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.worldCamera.aspect = w / h;
    this.worldCamera.updateProjectionMatrix();
    this.garage.resize(w, h);
  }
}
