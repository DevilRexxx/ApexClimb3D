import * as THREE from 'three';
import * as planck from 'planck';
import type {
  AccessoryId,
  BiomeSpec,
  HudSnapshot,
  RaceSummary,
  StuntEvent,
  VehicleSpec,
  VehicleUpgradeLevels,
} from '../types';
import { generateTrack, type TerrainPickup } from './terrainGenerator';
import { createVehicleVisualRig, type VehicleVisualRig } from './vehicleFactory3D';
import { soundEngine } from '../utils/sound';

export interface ControlState {
  gas: boolean;
  brake: boolean;
  nitro: boolean;
}

interface PhysicsCar {
  chassis: planck.Body;
  frontWheel: planck.Body;
  rearWheel: planck.Body;
  frontJoint: planck.WheelJoint;
  rearJoint: planck.WheelJoint;
  rig: VehicleVisualRig;
}

interface DustParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private world: planck.World;

  private playerCar: PhysicsCar;
  private rivalCar: PhysicsCar;
  private pickups: Array<{ data: TerrainPickup; mesh: THREE.Object3D }> = [];
  private particles: DustParticle[] = [];

  private biome: BiomeSpec;
  private vehicleSpec: VehicleSpec;
  private upgrades: VehicleUpgradeLevels;
  private accessories: AccessoryId[];
  private bestBefore: number;

  private controls: ControlState = { gas: false, brake: false, nitro: false };
  private paused = false;
  private ended = false;
  private rafId = 0;
  private lastTime = 0;

  // Gameplay state
  private fuel = 100;
  private nitro = 100;
  private coinsCollected = 0;
  private gemsCollected = 0;
  private stuntScore = 0;
  private flips = 0;
  private maxDistance = 0;
  private rollCageSavesLeft = 0;

  // Stunt tracking
  private airTime = 0;
  private airStartAngle = 0;
  private prevAngle = 0;
  private airAccumAngle = 0;
  private wheelieTime = 0;
  private cameraShake = 0;
  private finishX: number;

  private onHud: (hud: HudSnapshot) => void;
  private onStunt: (ev: StuntEvent) => void;
  private onFinish: (summary: RaceSummary) => void;
  private resizeObserver: ResizeObserver;
  private particleGeo = new THREE.SphereGeometry(0.16, 6, 6);

  constructor(opts: {
    container: HTMLElement;
    biome: BiomeSpec;
    vehicle: VehicleSpec;
    paintColor: string;
    upgrades: VehicleUpgradeLevels;
    accessories: AccessoryId[];
    bestDistance: number;
    onHud: (hud: HudSnapshot) => void;
    onStunt: (ev: StuntEvent) => void;
    onFinish: (summary: RaceSummary) => void;
  }) {
    this.container = opts.container;
    this.biome = opts.biome;
    this.vehicleSpec = opts.vehicle;
    this.upgrades = opts.upgrades;
    this.accessories = opts.accessories;
    this.bestBefore = opts.bestDistance;
    this.finishX = opts.biome.raceLength;
    this.onHud = opts.onHud;
    this.onStunt = opts.onStunt;
    this.onFinish = opts.onFinish;
    this.rollCageSavesLeft = opts.accessories.includes('rollcage') ? 1 : 0;

    // Three.js Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.container.clientWidth || 800, this.container.clientHeight || 500);
    this.renderer.shadowMap.enabled = false;
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.biome.skyBottom);
    this.scene.fog = new THREE.Fog(this.biome.fogColor, 38, 125);

    const aspect = (this.container.clientWidth || 800) / (this.container.clientHeight || 500);
    this.camera = new THREE.PerspectiveCamera(44, aspect, 0.5, 220);
    this.camera.position.set(4, 3.6, 17.5);

    this.setupLights();
    this.setupSkyAndBackdrop();

    // Planck.js Physics World
    this.world = new planck.World(new planck.Vec2(0, this.biome.gravity));

    const track = generateTrack(this.biome.id, this.finishX);
    this.buildTerrain(track.points, track.props);
    this.buildPickups(track.pickups);
    this.buildFinishArch(track.points);

    // Spawn Player & AI Rival
    this.playerCar = this.spawnCar(0, 1.5, opts.vehicle, opts.paintColor, opts.accessories, false);
    this.rivalCar = this.spawnCar(-4.5, 1.5, opts.vehicle, '#94a3b8', ['spoiler'], true);
    this.prevAngle = this.playerCar.chassis.getAngle();

    // Handle Resize cleanly
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    soundEngine.startEngine();
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private handleResize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private setupLights() {
    const hemi = new THREE.HemisphereLight(
      this.biome.isNight ? 0x818cf8 : 0xffffff,
      this.biome.isNight ? 0x0f172a : 0x475569,
      this.biome.isNight ? 0.9 : 1.15
    );
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(this.biome.isNight ? 0x67e8f9 : 0xfffbeb, 1.35);
    sun.position.set(16, 28, 18);
    this.scene.add(sun);
  }

  private setupSkyAndBackdrop() {
    // Gradient sky plane far behind
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, this.biome.skyTop);
      grad.addColorStop(1, this.biome.skyBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 4, 128);
    }
    const skyTex = new THREE.CanvasTexture(canvas);
    this.scene.background = skyTex;

    // Far & Near parallax hill strips
    const farMat = new THREE.MeshBasicMaterial({ color: this.biome.hillColorFar });
    const nearMat = new THREE.MeshBasicMaterial({ color: this.biome.hillColorNear });

    for (let x = -40; x < this.finishX + 180; x += 38) {
      const hFar = 14 + ((x * 17) % 11);
      const farHill = new THREE.Mesh(new THREE.ConeGeometry(28, hFar, 4), farMat);
      farHill.position.set(x, hFar * 0.25 - 6, -34);
      farHill.rotation.y = Math.PI * 0.25;
      this.scene.add(farHill);

      const hNear = 9 + ((x * 23) % 7);
      const nearHill = new THREE.Mesh(new THREE.ConeGeometry(18, hNear, 5), nearMat);
      nearHill.position.set(x + 14, hNear * 0.2 - 5, -18);
      this.scene.add(nearHill);
    }

    // Clouds or Stars
    if (this.biome.isNight) {
      const starGeo = new THREE.BufferGeometry();
      const verts: number[] = [];
      for (let i = 0; i < 450; i++) {
        verts.push(Math.random() * (this.finishX + 120), 6 + Math.random() * 28, -28 - Math.random() * 15);
      }
      starGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.35 }));
      this.scene.add(stars);
    } else {
      const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
      for (let x = 0; x < this.finishX + 100; x += 34) {
        const cloud = new THREE.Group();
        const puff1 = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 8), cloudMat);
        const puff2 = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), cloudMat);
        puff2.position.set(1.8, -0.3, 0);
        const puff3 = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 8), cloudMat);
        puff3.position.set(-1.6, -0.4, 0);
        cloud.add(puff1, puff2, puff3);
        cloud.position.set(x, 12 + ((x * 13) % 6), -22);
        this.scene.add(cloud);
      }
    }
  }

  private buildTerrain(
    points: Array<{ x: number; y: number }>,
    props: Array<{ kind: string; x: number; y: number; scale: number }>
  ) {
    // Physics chain
    const groundBody = this.world.createBody();
    const vecs = points.map((p) => new planck.Vec2(p.x, p.y));
    groundBody.createFixture(new planck.Chain(vecs, false), {
      friction: 1.05 * this.biome.groundFriction,
      restitution: 0.05,
    });

    // 3D Terrain Dirt Face (Front/Back wall) + Top Surface Ribbon
    const dirtPositions: number[] = [];
    const topPositions: number[] = [];
    const bottomY = -30;
    const halfDepth = 2.6;

    for (let i = 0; i < points.length - 1; i++) {
      const p1 = points[i];
      const p2 = points[i + 1];

      // Front face (z = +halfDepth)
      dirtPositions.push(p1.x, p1.y, halfDepth, p1.x, bottomY, halfDepth, p2.x, p2.y, halfDepth);
      dirtPositions.push(p2.x, p2.y, halfDepth, p1.x, bottomY, halfDepth, p2.x, bottomY, halfDepth);

      // Top surface strip (z = -halfDepth .. +halfDepth)
      topPositions.push(p1.x, p1.y + 0.02, -halfDepth, p1.x, p1.y + 0.02, halfDepth, p2.x, p2.y + 0.02, halfDepth);
      topPositions.push(p1.x, p1.y + 0.02, -halfDepth, p2.x, p2.y + 0.02, halfDepth, p2.x, p2.y + 0.02, -halfDepth);
    }

    const dirtGeo = new THREE.BufferGeometry();
    dirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(dirtPositions, 3));
    dirtGeo.computeVertexNormals();
    const dirtMat = new THREE.MeshStandardMaterial({
      color: this.biome.dirtColor,
      roughness: 0.95,
    });
    this.scene.add(new THREE.Mesh(dirtGeo, dirtMat));

    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPositions, 3));
    topGeo.computeVertexNormals();
    const topMat = new THREE.MeshStandardMaterial({
      color: this.biome.surfaceColor,
      roughness: 0.75,
      emissive: this.biome.isNight ? new THREE.Color(this.biome.surfaceColor) : new THREE.Color(0x000000),
      emissiveIntensity: this.biome.isNight ? 0.35 : 0,
    });
    this.scene.add(new THREE.Mesh(topGeo, topMat));

    // Distance markers every 100m
    for (let m = 100; m < this.finishX; m += 100) {
      const pt = points.find((p) => p.x >= m);
      if (!pt) continue;
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 2.2, 0.18),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc })
      );
      post.position.set(pt.x, pt.y + 1.1, -2.2);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.55, 0.2),
        new THREE.MeshStandardMaterial({ color: this.biome.accentColor })
      );
      board.position.set(pt.x, pt.y + 2.0, -2.1);
      this.scene.add(post, board);
    }

    // 3D Props along background edge of track
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: this.biome.id === 'arctic' ? 0xcbd5e1 : 0x2f855a,
      roughness: 0.8,
    });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x38a169, roughness: 0.8 });

    for (const pr of props) {
      const z = -2.9 - (pr.scale * 1.4);
      if (pr.kind === 'tree') {
        const g = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.4, 7), trunkMat);
        trunk.position.y = 0.7;
        const crown = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.5, 7), leafMat);
        crown.position.y = 2.3;
        g.add(trunk, crown);
        g.position.set(pr.x, pr.y, z);
        g.scale.setScalar(pr.scale);
        this.scene.add(g);
      } else if (pr.kind === 'cactus') {
        const g = new THREE.Group();
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 2.0, 8), cactusMat);
        stem.position.y = 1.0;
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.8, 8), cactusMat);
        arm.position.set(0.35, 1.25, 0);
        arm.rotation.z = -0.5;
        g.add(stem, arm);
        g.position.set(pr.x, pr.y, z);
        g.scale.setScalar(pr.scale);
        this.scene.add(g);
      } else if (pr.kind === 'lamp') {
        const g = new THREE.Group();
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.1, 3.8, 8),
          new THREE.MeshStandardMaterial({ color: 0x334155 })
        );
        pole.position.y = 1.9;
        const bulb = new THREE.Mesh(
          new THREE.BoxGeometry(0.7, 0.16, 0.25),
          new THREE.MeshBasicMaterial({ color: 0x00f0ff })
        );
        bulb.position.set(0.25, 3.8, 0);
        g.add(pole, bulb);
        g.position.set(pr.x, pr.y, z);
        this.scene.add(g);
      } else {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75 * pr.scale, 0), rockMat);
        rock.position.set(pr.x, pr.y + 0.3, z);
        this.scene.add(rock);
      }
    }
  }

  private buildPickups(pickups: TerrainPickup[]) {
    const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.45,
      metalness: 0.6,
      roughness: 0.25,
    });

    const gemGeo = new THREE.OctahedronGeometry(0.45, 0);
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.6,
      metalness: 0.4,
      roughness: 0.15,
    });

    const fuelBodyGeo = new THREE.BoxGeometry(0.72, 0.86, 0.36);
    const fuelMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    const fuelCapGeo = new THREE.BoxGeometry(0.24, 0.16, 0.2);
    const fuelCapMat = new THREE.MeshStandardMaterial({ color: 0xfacc15 });

    for (const p of pickups) {
      let mesh: THREE.Object3D;
      if (p.kind === 'coin') {
        mesh = new THREE.Mesh(coinGeo, coinMat);
      } else if (p.kind === 'gem') {
        mesh = new THREE.Mesh(gemGeo, gemMat);
      } else {
        const g = new THREE.Group();
        const box = new THREE.Mesh(fuelBodyGeo, fuelMat);
        const cap = new THREE.Mesh(fuelCapGeo, fuelCapMat);
        cap.position.set(0.18, 0.5, 0);
        g.add(box, cap);
        mesh = g;
      }
      mesh.position.set(p.x, p.y, 0);
      this.scene.add(mesh);
      this.pickups.push({ data: p, mesh });
    }
  }

  private buildFinishArch(points: Array<{ x: number; y: number }>) {
    const pt = points.find((p) => p.x >= this.finishX) || points[points.length - 1];
    const arch = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    const bannerMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.35,
    });

    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 5.5, 10), poleMat);
    p1.position.set(0, 2.75, -2.1);
    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 5.5, 10), poleMat);
    p2.position.set(0, 2.75, 2.1);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.95, 4.6), bannerMat);
    top.position.set(0, 5.2, 0);

    arch.add(p1, p2, top);
    arch.position.set(pt.x, pt.y, 0);
    this.scene.add(arch);
  }

  private spawnCar(
    x: number,
    y: number,
    spec: VehicleSpec,
    paintColor: string,
    accessories: AccessoryId[],
    isRival: boolean
  ): PhysicsCar {
    // Filter groupIndex negative so player and rival don't collide with each other!
    const groupIndex = isRival ? -2 : -1;

    const chassis = this.world.createDynamicBody({
      position: new planck.Vec2(x, y),
      angularDamping: accessories.includes('spoiler') ? 0.55 : 0.3,
    });
    chassis.createFixture(new planck.Box(spec.chassisWidth * 0.5, spec.chassisHeight * 0.5), {
      density: 1.35,
      friction: 0.4,
      restitution: 0.08,
      filterGroupIndex: groupIndex,
    });

    const tireLevelBoost = isRival ? 0 : (this.upgrades.tires - 1) * 0.22;
    const suspBoost = isRival ? 0 : (this.upgrades.suspension - 1) * 0.45;
    const halfWB = spec.wheelBase * 0.5;

    const rearWheel = this.world.createDynamicBody({
      position: new planck.Vec2(x - halfWB, y - spec.wheelOffsetY),
    });
    rearWheel.createFixture(new planck.Circle(spec.wheelRadius), {
      density: 1.1,
      friction: (spec.baseFriction + tireLevelBoost) * this.biome.groundFriction,
      restitution: 0.12,
      filterGroupIndex: groupIndex,
    });

    const frontWheel = this.world.createDynamicBody({
      position: new planck.Vec2(x + halfWB, y - spec.wheelOffsetY),
    });
    frontWheel.createFixture(new planck.Circle(spec.wheelRadius), {
      density: 1.1,
      friction: (spec.baseFriction + tireLevelBoost) * this.biome.groundFriction,
      restitution: 0.12,
      filterGroupIndex: groupIndex,
    });

    const rearJoint = this.world.createJoint(
      new planck.WheelJoint(
        {
          enableMotor: false,
          motorSpeed: 0,
          maxMotorTorque: spec.baseTorque,
          frequencyHz: spec.baseSpringHz + suspBoost,
          dampingRatio: 0.68,
        },
        chassis,
        rearWheel,
        rearWheel.getPosition(),
        new planck.Vec2(0, 1)
      )
    ) as planck.WheelJoint;

    const frontJoint = this.world.createJoint(
      new planck.WheelJoint(
        {
          enableMotor: false,
          motorSpeed: 0,
          maxMotorTorque: spec.baseTorque * 0.75,
          frequencyHz: spec.baseSpringHz + suspBoost,
          dampingRatio: 0.68,
        },
        chassis,
        frontWheel,
        frontWheel.getPosition(),
        new planck.Vec2(0, 1)
      )
    ) as planck.WheelJoint;

    const rig = createVehicleVisualRig(spec, paintColor, accessories, isRival);
    if (isRival) {
      rig.chassisGroup.position.z = -1.1;
      rig.frontWheel.position.z = -1.1;
      rig.rearWheel.position.z = -1.1;
    }
    this.scene.add(rig.chassisGroup, rig.frontWheel, rig.rearWheel);

    return { chassis, frontWheel, rearWheel, frontJoint, rearJoint, rig };
  }

  setControls(next: Partial<ControlState>) {
    this.controls = { ...this.controls, ...next };
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (p) soundEngine.stopEngine();
    else soundEngine.startEngine();
  }

  private emitStunt(label: string, points: number, color: string) {
    const bonusMul = this.accessories.includes('neon_glow') ? 1.1 : 1.0;
    const pts = Math.round(points * bonusMul);
    this.stuntScore += pts;
    this.coinsCollected += Math.round(pts * 0.25);
    soundEngine.playStunt();
    this.onStunt({
      id: `${Date.now()}-${Math.random()}`,
      label,
      points: pts,
      color,
    });
  }

  private spawnDust(x: number, y: number, colorHex: string, vx: number) {
    if (this.particles.length > 45) return;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.65,
    });
    const mesh = new THREE.Mesh(this.particleGeo, mat);
    mesh.position.set(x, y, 0.2);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vx: vx + (Math.random() - 0.5) * 1.6,
      vy: 0.6 + Math.random() * 1.4,
      life: 0,
      maxLife: 0.45,
    });
  }

  private isWheelGrounded(wheel: planck.Body): boolean {
    for (let ce = wheel.getContactList(); ce; ce = ce.next) {
      if (ce.contact.isTouching()) return true;
    }
    return false;
  }

  private isChassisRoofTouchingGround(car: PhysicsCar): boolean {
    for (let ce = car.chassis.getContactList(); ce; ce = ce.next) {
      if (ce.contact.isTouching()) {
        const angle = Math.abs(Math.atan2(Math.sin(car.chassis.getAngle()), Math.cos(car.chassis.getAngle())));
        if (angle > 2.05) {
          return true;
        }
      }
    }
    return false;
  }

  private loop = (now: number) => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.033, Math.max(0.005, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.paused && !this.ended) {
      this.stepSimulation(dt);
    }

    this.updateParticles(dt);
    this.syncVisuals(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private stepSimulation(dt: number) {
    const engineBoost = 1 + (this.upgrades.engine - 1) * 0.16;
    const nitroLevel = this.upgrades.nitro;
    const nitroThrust =
      (1 + (nitroLevel - 1) * 0.14) * (this.accessories.includes('exhaust_flame') ? 1.12 : 1.0);

    const maxAngularSpeed = (this.vehicleSpec.baseMaxSpeed * engineBoost) / this.vehicleSpec.wheelRadius;
    const motorTorque = this.vehicleSpec.baseTorque * engineBoost;
    const nitroActive = this.controls.nitro && this.nitro > 1 && this.fuel > 0;

    // Player Wheel Motor & Air Rotation
    const rearGrounded = this.isWheelGrounded(this.playerCar.rearWheel);
    const frontGrounded = this.isWheelGrounded(this.playerCar.frontWheel);
    const grounded = rearGrounded || frontGrounded;

    if (this.fuel > 0 && (this.controls.gas || this.controls.brake)) {
      if (this.controls.gas) {
        this.playerCar.rearJoint.enableMotor(true);
        this.playerCar.frontJoint.enableMotor(true);
        this.playerCar.rearJoint.setMaxMotorTorque(motorTorque);
        this.playerCar.frontJoint.setMaxMotorTorque(motorTorque * 0.72);
        this.playerCar.rearJoint.setMotorSpeed(-maxAngularSpeed);
        this.playerCar.frontJoint.setMotorSpeed(-maxAngularSpeed);
      } else {
        this.playerCar.rearJoint.enableMotor(true);
        this.playerCar.frontJoint.enableMotor(true);
        this.playerCar.rearJoint.setMaxMotorTorque(motorTorque * 0.85);
        this.playerCar.frontJoint.setMaxMotorTorque(motorTorque * 0.85);
        this.playerCar.rearJoint.setMotorSpeed(maxAngularSpeed * 0.55);
        this.playerCar.frontJoint.setMotorSpeed(maxAngularSpeed * 0.55);
      }
    } else {
      this.playerCar.rearJoint.enableMotor(false);
      this.playerCar.frontJoint.enableMotor(false);
    }

    // Air pitch control (classic Hill Climb feel!)
    if (!grounded) {
      const airTorque = this.vehicleSpec.baseAirTorque * (this.accessories.includes('spoiler') ? 1.1 : 1.0);
      if (this.controls.brake) {
        this.playerCar.chassis.applyTorque(airTorque, true); // tilt nose up / backflip
      } else if (this.controls.gas) {
        this.playerCar.chassis.applyTorque(-airTorque, true); // tilt nose down / frontflip
      }
    }

    // Nitro boost thrust
    if (nitroActive) {
      const ang = this.playerCar.chassis.getAngle();
      const forceMag = 46 * nitroThrust;
      this.playerCar.chassis.applyForceToCenter(
        new planck.Vec2(Math.cos(ang) * forceMag, Math.sin(ang) * forceMag),
        true
      );
      this.nitro = Math.max(0, this.nitro - dt * 26);
    } else {
      this.nitro = Math.min(100, this.nitro + dt * (5.5 + (nitroLevel - 1) * 2.2));
    }

    if (this.playerCar.rig.flameMesh) {
      this.playerCar.rig.flameMesh.visible = nitroActive;
      if (nitroActive) {
        this.playerCar.rig.flameMesh.scale.x = 0.85 + Math.random() * 0.45;
      }
    }

    // Fuel drain
    const tankEfficiency = 1 + (nitroLevel - 1) * 0.14;
    const drainRate = (this.controls.gas ? 3.5 : 1.4) / tankEfficiency;
    this.fuel = Math.max(0, this.fuel - dt * drainRate);

    // AI Rival controller (adaptive rubber-banding so race stays exciting!)
    this.stepRivalAI();

    // Step Box2D physics
    this.world.step(dt, 8, 4);

    // Player position & telemetry
    const pos = this.playerCar.chassis.getPosition();
    const vel = this.playerCar.chassis.getLinearVelocity();
    const speedMs = Math.hypot(vel.x, vel.y);
    const speedKmh = Math.round(speedMs * 3.6);
    this.maxDistance = Math.max(this.maxDistance, Math.max(0, pos.x));

    // Wheel dust particles
    if (rearGrounded && speedMs > 3.5 && Math.random() < 0.45) {
      const rw = this.playerCar.rearWheel.getPosition();
      this.spawnDust(rw.x, rw.y - this.vehicleSpec.wheelRadius * 0.8, this.biome.surfaceColor, -vel.x * 0.2);
    }

    // Stunt detection
    const curAngle = this.playerCar.chassis.getAngle();
    const deltaAngle = curAngle - this.prevAngle;
    this.prevAngle = curAngle;

    if (!grounded) {
      if (this.airTime === 0) {
        this.airStartAngle = curAngle;
        this.airAccumAngle = 0;
      }
      this.airTime += dt;
      this.airAccumAngle += deltaAngle;
      if (Math.abs(this.airAccumAngle) >= Math.PI * 1.72) {
        const isBackflip = this.airAccumAngle > 0;
        this.flips += 1;
        this.emitStunt(isBackflip ? 'BACKFLIP!' : 'FRONTFLIP!', 500, '#facc15');
        this.airAccumAngle = 0;
      }
    } else {
      if (this.airTime >= 0.95) {
        this.emitStunt('BIG AIR!', Math.round(this.airTime * 220), '#38bdf8');
      }
      this.airTime = 0;
      this.airAccumAngle = 0;
      void this.airStartAngle;
    }

    // Wheelie tracking
    if (rearGrounded && !frontGrounded && speedMs > 4) {
      this.wheelieTime += dt;
      if (this.wheelieTime >= 1.4) {
        this.emitStunt('WHEELIE!', 200, '#a855f7');
        this.wheelieTime = 0;
      }
    } else {
      this.wheelieTime = 0;
    }

    // Collect Pickups
    for (const item of this.pickups) {
      if (item.data.collected) continue;
      const dx = item.data.x - pos.x;
      const dy = item.data.y - pos.y;
      if (dx * dx + dy * dy < 3.4) {
        item.data.collected = true;
        item.mesh.visible = false;
        if (item.data.kind === 'coin') {
          this.coinsCollected += item.data.value;
          soundEngine.playCoin(false);
        } else if (item.data.kind === 'gem') {
          this.gemsCollected += item.data.value;
          soundEngine.playCoin(true);
        } else {
          this.fuel = Math.min(100, this.fuel + item.data.value);
          soundEngine.playFuel();
          this.onStunt({
            id: `fuel-${Date.now()}`,
            label: 'FUEL REFILLED!',
            points: 0,
            color: '#4ade80',
          });
        }
      }
    }

    // Update sound engine
    const rpmRatio = Math.min(1.2, speedMs / 24 + (this.controls.gas ? 0.25 : 0));
    soundEngine.updateEngine(rpmRatio, this.controls.gas, nitroActive);

    // Check Finish Arch
    if (pos.x >= this.finishX) {
      const rivalPos = this.rivalCar.chassis.getPosition();
      const wonCup = pos.x >= rivalPos.x;
      this.endRace('finished', wonCup);
      return;
    }

    // Check Rollover Crash
    if (this.isChassisRoofTouchingGround(this.playerCar)) {
      if (this.rollCageSavesLeft > 0) {
        this.rollCageSavesLeft -= 1;
        this.playerCar.chassis.applyLinearImpulse(new planck.Vec2(0, 28), this.playerCar.chassis.getWorldCenter(), true);
        this.playerCar.chassis.setAngularVelocity(0);
        this.playerCar.chassis.setTransform(
          new planck.Vec2(pos.x, pos.y + 1.4),
          0
        );
        this.cameraShake = 0.35;
        this.onStunt({
          id: `cage-${Date.now()}`,
          label: 'ROLL CAGE SAVE!',
          points: 100,
          color: '#f8fafc',
        });
      } else {
        this.cameraShake = 0.5;
        this.endRace('crashed', false);
        return;
      }
    }

    // Check Out of Fuel (only after car coasts nearly to a stop)
    if (this.fuel <= 0 && speedMs < 0.7) {
      this.endRace('out_of_fuel', false);
      return;
    }

    const rivalPos = this.rivalCar.chassis.getPosition();
    this.onHud({
      distance: Math.max(0, Math.round(pos.x)),
      rivalDistance: Math.max(0, Math.round(rivalPos.x)),
      raceLength: this.finishX,
      speedKmh,
      rpmRatio,
      fuel: this.fuel,
      nitro: this.nitro,
      nitroActive,
      coinsCollected: this.coinsCollected,
      gemsCollected: this.gemsCollected,
      stuntScore: this.stuntScore,
      flips: this.flips,
      airTime: this.airTime,
    });
  }

  private stepRivalAI() {
    const rPos = this.rivalCar.chassis.getPosition();
    const pPos = this.playerCar.chassis.getPosition();
    const gap = pPos.x - rPos.x;
    const baseSpeed = (this.vehicleSpec.baseMaxSpeed * 0.88) / this.vehicleSpec.wheelRadius;
    const rubberBand = Math.max(0.76, Math.min(1.18, 1 + gap * 0.008));

    this.rivalCar.rearJoint.enableMotor(true);
    this.rivalCar.frontJoint.enableMotor(true);
    this.rivalCar.rearJoint.setMaxMotorTorque(this.vehicleSpec.baseTorque * 1.05);
    this.rivalCar.frontJoint.setMaxMotorTorque(this.vehicleSpec.baseTorque * 0.75);
    this.rivalCar.rearJoint.setMotorSpeed(-baseSpeed * rubberBand);
    this.rivalCar.frontJoint.setMotorSpeed(-baseSpeed * rubberBand);

    // Keep rival upright in air
    const rAngle = Math.atan2(Math.sin(this.rivalCar.chassis.getAngle()), Math.cos(this.rivalCar.chassis.getAngle()));
    this.rivalCar.chassis.applyTorque(-rAngle * 14, true);
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      const t = p.life / p.maxLife;
      p.mesh.scale.setScalar(1 + t * 1.4);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.6;
    }
  }

  private syncVisuals(dt: number) {
    const syncCar = (car: PhysicsCar) => {
      const cPos = car.chassis.getPosition();
      const cAng = car.chassis.getAngle();
      car.rig.chassisGroup.position.x = cPos.x;
      car.rig.chassisGroup.position.y = cPos.y;
      car.rig.chassisGroup.rotation.z = cAng;

      const fwPos = car.frontWheel.getPosition();
      car.rig.frontWheel.position.x = fwPos.x;
      car.rig.frontWheel.position.y = fwPos.y;
      car.rig.frontWheel.rotation.z = car.frontWheel.getAngle();

      const rwPos = car.rearWheel.getPosition();
      car.rig.rearWheel.position.x = rwPos.x;
      car.rig.rearWheel.position.y = rwPos.y;
      car.rig.rearWheel.rotation.z = car.rearWheel.getAngle();

      // Driver head bob with vertical velocity
      const vel = car.chassis.getLinearVelocity();
      car.rig.driverHead.rotation.z = Math.max(-0.45, Math.min(0.45, -vel.x * 0.014 + vel.y * 0.018));
    };

    syncCar(this.playerCar);
    syncCar(this.rivalCar);

    // Rotate pickups smoothly
    for (const item of this.pickups) {
      if (!item.data.collected) {
        item.mesh.rotation.y += dt * 2.4;
      }
    }

    // Smooth camera tracking with speed look-ahead
    const pPos = this.playerCar.chassis.getPosition();
    const pVel = this.playerCar.chassis.getLinearVelocity();
    const speed = Math.hypot(pVel.x, pVel.y);

    const targetX = pPos.x + Math.min(5.5, Math.max(2.2, pVel.x * 0.25));
    const targetY = pPos.y + 2.6 + Math.min(2.5, speed * 0.08);
    const targetZ = 16.5 + Math.min(5.0, speed * 0.16);

    let shakeX = 0;
    let shakeY = 0;
    if (this.cameraShake > 0) {
      shakeX = (Math.random() - 0.5) * this.cameraShake * 1.1;
      shakeY = (Math.random() - 0.5) * this.cameraShake * 1.1;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
    }

    this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, dt * 6.5) + shakeX;
    this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, dt * 5.0) + shakeY;
    this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, dt * 3.5);
    this.camera.lookAt(this.camera.position.x + 1.2, this.camera.position.y - 1.1, 0);
  }

  private endRace(reason: RaceSummary['reason'], wonCup: boolean) {
    this.ended = true;
    soundEngine.stopEngine();

    if (reason === 'finished') {
      soundEngine.playWin();
    } else {
      soundEngine.playCrash();
    }

    const cupBonus = wonCup ? 450 : reason === 'finished' ? 200 : 0;
    const distanceBonus = Math.round(this.maxDistance * 0.4);
    const totalCoins = this.coinsCollected + cupBonus + distanceBonus;
    const totalGems = this.gemsCollected + (wonCup ? 3 : 0);

    const rivalDist = Math.max(0, Math.round(this.rivalCar.chassis.getPosition().x));
    const distRounded = Math.round(this.maxDistance);

    this.onFinish({
      reason,
      wonCup,
      distance: distRounded,
      rivalDistance: rivalDist,
      raceLength: this.finishX,
      coinsEarned: totalCoins,
      gemsEarned: totalGems,
      stuntScore: this.stuntScore,
      flips: this.flips,
      isNewBest: distRounded > this.bestBefore,
    });
  }

  dispose() {
    cancelAnimationFrame(this.rafId);
    soundEngine.stopEngine();
    this.resizeObserver.disconnect();
    this.particleGeo.dispose();
    this.renderer.dispose();
  }
}
