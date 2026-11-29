import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BuiltCarRig, CarBuilder } from '../graphics/CarBuilder';
import { CarCustomization, CarModelSpec } from '../types/game';

export class GarageController {
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public controls: OrbitControls;

  private turntable: THREE.Group;
  private carRig: BuiltCarRig | null = null;
  private autoRotate = true;

  constructor(domElement: HTMLElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07080c);
    this.scene.fog = new THREE.FogExp2(0x07080c, 0.028);

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 100);
    this.camera.position.set(4.6, 1.95, 5.2);

    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 9.5;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
    this.controls.minPolarAngle = 0.18;
    this.controls.target.set(0, 0.72, 0);

    this.turntable = new THREE.Group();
    this.scene.add(this.turntable);

    this.buildShowroomEnvironment();
  }

  private buildShowroomEnvironment(): void {
    // Ambient + Dramatic Studio Lights
    const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 0.65);
    this.scene.add(hemi);

    const keyLight = new THREE.SpotLight(0xffffff, 85, 30, Math.PI / 3.5, 0.5, 1.4);
    keyLight.position.set(4.5, 6.8, 5.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(keyLight);

    const rimRed = new THREE.SpotLight(0xe11d48, 55, 22, Math.PI / 3, 0.6, 1.3);
    rimRed.position.set(-5.5, 3.6, -4.5);
    this.scene.add(rimRed);

    const rimCool = new THREE.SpotLight(0x38bdf8, 40, 22, Math.PI / 3, 0.6, 1.3);
    rimCool.position.set(5.2, 3.2, -5.0);
    this.scene.add(rimCool);

    // Showroom Glossy Epoxy Floor
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(28, 48),
      new THREE.MeshStandardMaterial({
        color: 0x0d0f15,
        roughness: 0.22,
        metalness: 0.55,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Rotating Turntable Podium
    const podium = new THREE.Mesh(
      new THREE.CylinderGeometry(3.25, 3.4, 0.14, 48),
      new THREE.MeshStandardMaterial({ color: 0x161922, roughness: 0.3, metalness: 0.65 })
    );
    podium.position.y = -0.07;
    podium.receiveShadow = true;
    this.turntable.add(podium);

    const redRing = new THREE.Mesh(
      new THREE.RingGeometry(3.22, 3.30, 64),
      new THREE.MeshBasicMaterial({ color: 0xe11d48, side: THREE.DoubleSide })
    );
    redRing.rotation.x = -Math.PI / 2;
    redRing.position.y = 0.006;
    this.turntable.add(redRing);

    // Overhead Light Bars (modern automotive studio look)
    const barMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (const bx of [-1.6, 0, 1.6]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 5.2), barMat);
      bar.position.set(bx, 4.6, 0);
      this.scene.add(bar);
    }

    // Back Showroom Wall with Red Accent Strip
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(18, 18, 9, 32, 1, true, Math.PI * 0.65, Math.PI * 0.7),
      new THREE.MeshStandardMaterial({ color: 0x0f1219, roughness: 0.7, side: THREE.BackSide })
    );
    wall.position.y = 4.4;
    this.scene.add(wall);

    const wallStripe = new THREE.Mesh(
      new THREE.CylinderGeometry(17.85, 17.85, 0.12, 32, 1, true, Math.PI * 0.72, Math.PI * 0.56),
      new THREE.MeshBasicMaterial({ color: 0xe11d48, side: THREE.BackSide })
    );
    wallStripe.position.y = 2.4;
    this.scene.add(wallStripe);
  }

  showCar(spec: CarModelSpec, custom: CarCustomization): void {
    if (this.carRig) {
      this.turntable.remove(this.carRig.root);
      this.carRig = null;
    }
    const rig = CarBuilder.build(spec, custom, { addSpotLights: false, highDetail: true });
    rig.setHeadlights(true);
    rig.root.position.set(0, 0, 0);
    this.turntable.add(rig.root);
    this.carRig = rig;
  }

  setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
  }

  resize(w: number, h: number): void {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number): void {
    if (this.autoRotate) {
      this.turntable.rotation.y += dt * 0.24;
    }
    this.controls.update();
  }
}
