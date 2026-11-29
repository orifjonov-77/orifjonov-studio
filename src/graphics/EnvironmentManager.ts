import * as THREE from 'three';
import { GraphicsQuality, TimeOfDayPreset, WeatherMode } from '../types/game';

interface RainParticle {
  x: number;
  y: number;
  z: number;
  speed: number;
}

export class EnvironmentManager {
  private scene: THREE.Scene;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private ambientLight: THREE.AmbientLight;

  private sunMesh: THREE.Mesh;
  private moonMesh: THREE.Mesh;
  private starsPoints: THREE.Points;
  private cloudsGroup: THREE.Group;

  // Rain system
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private rainData: RainParticle[] = [];
  private rainCount = 900;

  // Tire smoke pool
  private smokeGroup: THREE.Group;
  private smokeParticles: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number; maxLife: number }> = [];
  private smokeCursor = 0;

  // Tracked road materials for wet reflections
  private roadMaterials: THREE.MeshStandardMaterial[] = [];
  private timeNormalized = 0.35; // 0=midnight, 0.25=sunrise, 0.5=noon, 0.75=sunset
  private preset: TimeOfDayPreset = 'day';
  private weather: WeatherMode = 'clear';
  private isNight = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    scene.fog = new THREE.FogExp2(0x8bb6d6, 0.0011);

    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
    scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x3f4c3a, 0.75);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 2.1);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 260;
    const d = 75;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Sun & Moon discs
    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(24, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4, fog: false })
    );
    scene.add(this.sunMesh);

    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(16, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xdbeafe, fog: false })
    );
    scene.add(this.moonMesh);

    // Stars
    const starCount = 650;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 950;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 40;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starsPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, transparent: true, opacity: 0, fog: false })
    );
    scene.add(this.starsPoints);

    // Procedural Clouds
    this.cloudsGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.82,
    });
    for (let i = 0; i < 28; i++) {
      const cluster = new THREE.Group();
      const puffs = 3 + Math.floor(Math.random() * 3);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(new THREE.BoxGeometry(28 + Math.random() * 24, 7 + Math.random() * 5, 18 + Math.random() * 14), cloudMat);
        puff.position.set((p - 1.5) * 14, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 10);
        cluster.add(puff);
      }
      cluster.position.set((Math.random() - 0.5) * 1400, 130 + Math.random() * 55, (Math.random() - 0.5) * 1400);
      this.cloudsGroup.add(cluster);
    }
    scene.add(this.cloudsGroup);

    // Rain particle streaks
    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainData.push({
        x: (Math.random() - 0.5) * 70,
        y: Math.random() * 34,
        z: (Math.random() - 0.5) * 70,
        speed: 28 + Math.random() * 14,
      });
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.45,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.visible = false;
    scene.add(this.rainLines);

    // Tire smoke pool (80 spheres)
    this.smokeGroup = new THREE.Group();
    const smokeGeo = new THREE.SphereGeometry(0.32, 7, 7);
    for (let i = 0; i < 80; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd1d5db,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(smokeGeo, mat);
      mesh.visible = false;
      this.smokeGroup.add(mesh);
      this.smokeParticles.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 });
    }
    scene.add(this.smokeGroup);
  }

  registerRoadMaterial(mat: THREE.MeshStandardMaterial): void {
    this.roadMaterials.push(mat);
    this.applyWetRoadState();
  }

  setTimeOfDay(preset: TimeOfDayPreset): void {
    this.preset = preset;
    if (preset === 'sunrise') this.timeNormalized = 0.255;
    else if (preset === 'day') this.timeNormalized = 0.46;
    else if (preset === 'sunset') this.timeNormalized = 0.745;
    else if (preset === 'night') this.timeNormalized = 0.96;
  }

  setWeather(weather: WeatherMode): void {
    this.weather = weather;
    this.rainLines.visible = weather === 'rain';
    this.applyWetRoadState();
  }

  setQuality(quality: GraphicsQuality, shadows: boolean): void {
    this.sunLight.castShadow = shadows;
    const mapSize = quality === 'high' ? 2048 : quality === 'medium' ? 1024 : 512;
    if (this.sunLight.shadow.mapSize.width !== mapSize) {
      this.sunLight.shadow.mapSize.set(mapSize, mapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  private applyWetRoadState(): void {
    const wet = this.weather === 'rain';
    for (const mat of this.roadMaterials) {
      mat.roughness = wet ? 0.18 : 0.84;
      mat.metalness = wet ? 0.55 : 0.08;
      mat.needsUpdate = true;
    }
  }

  isNightTime(): boolean {
    return this.isNight;
  }

  isRaining(): boolean {
    return this.weather === 'rain';
  }

  spawnTireSmoke(x: number, y: number, z: number, intensity = 1): void {
    const p = this.smokeParticles[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.smokeParticles.length;
    p.mesh.position.set(x + (Math.random() - 0.5) * 0.25, y + 0.12, z + (Math.random() - 0.5) * 0.25);
    p.mesh.scale.setScalar(0.6 + Math.random() * 0.5);
    p.mesh.visible = true;
    p.vx = (Math.random() - 0.5) * 1.2;
    p.vy = 0.8 + Math.random() * 0.8;
    p.vz = (Math.random() - 0.5) * 1.2;
    p.life = 0;
    p.maxLife = 0.55 + Math.random() * 0.35;
    (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(0.45, 0.3 * intensity);
  }

  update(dt: number, playerPos: THREE.Vector3): void {
    const safeDt = Math.min(dt, 0.05);

    if (this.preset === 'auto') {
      this.timeNormalized = (this.timeNormalized + safeDt * 0.0085) % 1;
    }

    // Sun angle: 0.25 = sunrise (+X), 0.5 = noon (+Y), 0.75 = sunset (-X)
    const angle = (this.timeNormalized - 0.25) * Math.PI * 2;
    const sunY = Math.sin(angle);
    const sunX = Math.cos(angle);
    const sunZ = 0.32;

    this.isNight = sunY < 0.04;

    // Position sun/moon around player for crisp shadows everywhere
    const sunDir = new THREE.Vector3(sunX, Math.max(0.14, sunY), sunZ).normalize();
    if (sunY >= 0) {
      this.sunLight.position.copy(playerPos).addScaledVector(sunDir, 130);
    } else {
      // Moonlight from opposite side
      const moonDir = new THREE.Vector3(-sunX, Math.max(0.22, -sunY), -sunZ).normalize();
      this.sunLight.position.copy(playerPos).addScaledVector(moonDir, 130);
    }
    this.sunLight.target.position.copy(playerPos);
    this.sunLight.target.updateMatrixWorld();

    this.sunMesh.position.copy(playerPos).add(new THREE.Vector3(sunX * 820, sunY * 820, sunZ * 260));
    this.sunMesh.visible = sunY > -0.08 && this.weather !== 'rain';

    this.moonMesh.position.copy(playerPos).add(new THREE.Vector3(-sunX * 820, -sunY * 820, -sunZ * 260));
    this.moonMesh.visible = sunY < 0.08;

    // Dynamic Sky & Lighting Colors
    const dayColor = new THREE.Color(0x63a4e8);
    const horizonSunset = new THREE.Color(0xf97316);
    const nightColor = new THREE.Color(0x070b18);
    const rainTint = new THREE.Color(0x3b4859);

    let skyColor = new THREE.Color();
    let sunColor = new THREE.Color(0xfff4d6);
    let sunInt = 2.0;
    let hemiSky = new THREE.Color(0x93c5fd);
    let hemiGround = new THREE.Color(0x374151);
    let hemiInt = 0.75;

    if (sunY > 0.25) {
      skyColor.copy(dayColor);
      sunInt = 2.15;
      hemiInt = 0.82;
    } else if (sunY > -0.05) {
      const t = (sunY + 0.05) / 0.30; // 0 = night edge, 1 = day
      const goldPeak = Math.sin(t * Math.PI);
      skyColor.copy(nightColor).lerp(dayColor, t).lerp(horizonSunset, goldPeak * 0.65);
      sunColor.set(0xffedd5).lerp(new THREE.Color(0xff7b29), goldPeak * 0.8);
      sunInt = 0.4 + t * 1.6;
      hemiSky.set(0x1e293b).lerp(new THREE.Color(0xfdba74), goldPeak).lerp(new THREE.Color(0x93c5fd), t * 0.6);
      hemiInt = 0.35 + t * 0.42;
    } else {
      skyColor.copy(nightColor);
      sunColor.set(0x93c5fd); // cool moonlight
      sunInt = 0.48;
      hemiSky.set(0x172554);
      hemiGround.set(0x090d16);
      hemiInt = 0.34;
    }

    if (this.weather === 'rain') {
      skyColor.lerp(rainTint, this.isNight ? 0.4 : 0.72);
      sunInt *= 0.45;
      hemiInt *= 0.75;
    }

    this.scene.background = skyColor;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(skyColor);
      this.scene.fog.density = this.weather === 'rain' ? 0.0024 : this.isNight ? 0.0014 : 0.00095;
    }

    this.sunLight.color.copy(sunColor);
    this.sunLight.intensity = sunInt;
    this.hemiLight.color.copy(hemiSky);
    this.hemiLight.groundColor.copy(hemiGround);
    this.hemiLight.intensity = hemiInt;
    this.ambientLight.intensity = this.isNight ? 0.28 : 0.35;

    const starMat = this.starsPoints.material as THREE.PointsMaterial;
    starMat.opacity = this.weather === 'rain' ? 0 : Math.max(0, Math.min(0.9, -sunY * 4));
    this.starsPoints.position.set(playerPos.x, 0, playerPos.z);

    // Slowly drift clouds
    this.cloudsGroup.children.forEach((c, idx) => {
      c.position.x += safeDt * (2.5 + (idx % 4));
      if (c.position.x > 750) c.position.x = -750;
    });

    // Update rain streaks around player
    if (this.weather === 'rain') {
      for (let i = 0; i < this.rainCount; i++) {
        const p = this.rainData[i];
        p.y -= p.speed * safeDt;
        p.x -= 3.5 * safeDt;
        if (p.y < 0) {
          p.y = 30 + Math.random() * 6;
          p.x = (Math.random() - 0.5) * 70;
          p.z = (Math.random() - 0.5) * 70;
        }
        const wx = playerPos.x + p.x;
        const wz = playerPos.z + p.z;
        const idx6 = i * 6;
        this.rainPositions[idx6] = wx;
        this.rainPositions[idx6 + 1] = p.y;
        this.rainPositions[idx6 + 2] = wz;
        this.rainPositions[idx6 + 3] = wx - 0.14;
        this.rainPositions[idx6 + 4] = p.y + 1.05;
        this.rainPositions[idx6 + 5] = wz;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // Update tire smoke
    for (const p of this.smokeParticles) {
      if (!p.mesh.visible) continue;
      p.life += safeDt;
      if (p.life >= p.maxLife) {
        p.mesh.visible = false;
        continue;
      }
      const prog = p.life / p.maxLife;
      p.mesh.position.x += p.vx * safeDt;
      p.mesh.position.y += p.vy * safeDt;
      p.mesh.position.z += p.vz * safeDt;
      p.mesh.scale.setScalar(0.6 + prog * 1.9);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.34;
    }
  }
}
