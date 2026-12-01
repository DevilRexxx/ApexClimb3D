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
import {
  createDirtTexture,
  createSkyTexture,
  createSunGlowTexture,
  createSurfaceTexture,
} from './textures';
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
  private sunMesh: THREE.Mesh | null = null;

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
  private raceElapsed = 0;

  private fuel = 100;
  private nitro = 100;
  private coinsCollected = 0;
  private gemsCollected = 0;
  private stuntScore = 0;
  private flips = 0;
  private maxDistance = 0;
  private rollCageSavesLeft = 0;

  private airTime = 0;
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

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.container.clientWidth || 800, this.container.clientHeight || 500);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(this.biome.fogColor, 50, 145);

    const aspect = (this.container.clientWidth || 800) / (this.container.clientHeight || 500);
    this.camera = new THREE.PerspectiveCamera(44, aspect, 0.5, 240);
    const initZoom = aspect < 1 ? 16.5 / Math.max(0.56, aspect * 0.96) : 16.5;
    this.camera.position.set(1.4, 2.8, initZoom);

    this.setupLights();
    this.setupSkyAndBackdrop();

    this.world = new planck.World(new planck.Vec2(0, this.biome.gravity));

    const track = generateTrack(this.biome.id, this.finishX);
    this.buildTerrain(track.points, track.props);
    this.buildPickups(track.pickups);
    this.buildFinishArch(track.points);

    this.playerCar = this.spawnCar(0, 1.4, opts.vehicle, opts.paintColor, opts.accessories, false);
    this.rivalCar = this.spawnCar(-1.6, 1.4, opts.vehicle, '#94a3b8', ['spoiler'], true);
    this.prevAngle = this.playerCar.chassis.getAngle();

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
      this.biome.isNight ? 0xa5b4fc : 0xffffff,
      this.biome.isNight ? 0x0f172a : 0x334155,
      this.biome.isNight ? 1.0 : 1.3
    );
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(this.biome.isNight ? 0x67e8f9 : 0xfffbeb, 1.45);
    sun.position.set(16, 28, 22);
    this.scene.add(sun);
  }

  private createRollingHillsMesh(
    width: number,
    baseY: number,
    z: number,
    amp1: number,
    amp2: number,
    freq1: number,
    color: string
  ) {
    const shape = new THREE.Shape();
    shape.moveTo(-60, -40);
    for (let x = -60; x <= width; x += 6) {
      const y = baseY + Math.sin(x * freq1) * amp1 + Math.cos(x * freq1 * 2.1) * amp2;
      shape.lineTo(x, y);
    }
    shape.lineTo(width, -40);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
    mesh.position.z = z;
    this.scene.add(mesh);
  }

  private setupSkyAndBackdrop() {
    this.scene.background = createSkyTexture(this.biome);

    // Smooth radial-glow Sun / Moon sprite
    const sunTex = createSunGlowTexture(this.biome.isNight);
    this.sunMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, depthWrite: false })
    );
    this.sunMesh.position.set(10, 12, -52);
    this.scene.add(this.sunMesh);

    this.createRollingHillsMesh(this.finishX + 200, 3.8, -40, 4.8, 2.2, 0.025, this.biome.hillColorFar);
    this.createRollingHillsMesh(this.finishX + 200, -0.4, -22, 3.1, 1.4, 0.042, this.biome.hillColorNear);

    if (this.biome.isNight) {
      const starGeo = new THREE.BufferGeometry();
      const verts: number[] = [];
      for (let i = 0; i < 450; i++) {
        verts.push(Math.random() * (this.finishX + 120), 5 + Math.random() * 28, -32 - Math.random() * 14);
      }
      starGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      this.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.35 })));
    } else {
      const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
      for (let x = -10; x < this.finishX + 100; x += 28) {
        const cloud = new THREE.Group();
        const p1 = new THREE.Mesh(new THREE.SphereGeometry(1.7, 12, 10), cloudMat);
        const p2 = new THREE.Mesh(new THREE.SphereGeometry(1.3, 12, 10), cloudMat);
        p2.position.set(1.5, -0.25, 0);
        const p3 = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 10), cloudMat);
        p3.position.set(-1.4, -0.3, 0);
        const p4 = new THREE.Mesh(new THREE.SphereGeometry(1.0, 10, 8), cloudMat);
        p4.position.set(0.4, 0.7, 0);
        cloud.add(p1, p2, p3, p4);
        cloud.scale.set(1.25, 0.78, 0.7);
        cloud.position.set(x, 10.5 + ((x * 13) % 5), -24);
        this.scene.add(cloud);
      }
    }
  }

  private buildTerrain(
    points: Array<{ x: number; y: number }>,
    props: Array<{ kind: string; x: number; y: number; scale: number }>
  ) {
    const groundBody = this.world.createBody();
    const vecs = points.map((p) => new planck.Vec2(p.x, p.y));
    groundBody.createFixture(new planck.Chain(vecs, false), {
      friction: 1.05 * this.biome.groundFriction,
      restitution: 0.05,
    });

    const dirtPositions: number[] = [];
    const dirtUvs: number[] = [];
    const topPositions: number[] = [];
    const topUvs: number[] = [];
    const lipPositions: number[] = [];
    const bottomY = -32;
    const halfDepth = 2.6;

    for (let i = 0; i < points.length - 1; i++) {
      const p1 = points[i];
      const p2 = points[i + 1];

      dirtPositions.push(p1.x, p1.y, halfDepth, p1.x, bottomY, halfDepth, p2.x, p2.y, halfDepth);
      dirtPositions.push(p2.x, p2.y, halfDepth, p1.x, bottomY, halfDepth, p2.x, bottomY, halfDepth);
      const u1 = p1.x * 0.22;
      const u2 = p2.x * 0.22;
      const vTop1 = p1.y * 0.22;
      const vTop2 = p2.y * 0.22;
      const vBot = bottomY * 0.22;
      dirtUvs.push(u1, vTop1, u1, vBot, u2, vTop2, u2, vTop2, u1, vBot, u2, vBot);

      const lipDepth = 0.4;
      lipPositions.push(
        p1.x, p1.y + 0.03, halfDepth + 0.02,
        p1.x, p1.y - lipDepth, halfDepth + 0.02,
        p2.x, p2.y + 0.03, halfDepth + 0.02,
        p2.x, p2.y + 0.03, halfDepth + 0.02,
        p1.x, p1.y - lipDepth, halfDepth + 0.02,
        p2.x, p2.y - lipDepth, halfDepth + 0.02
      );

      topPositions.push(p1.x, p1.y + 0.02, -halfDepth, p1.x, p1.y + 0.02, halfDepth, p2.x, p2.y + 0.02, halfDepth);
      topPositions.push(p1.x, p1.y + 0.02, -halfDepth, p2.x, p2.y + 0.02, halfDepth, p2.x, p2.y + 0.02, -halfDepth);
      topUvs.push(u1, 0, u1, 1, u2, 1, u1, 0, u2, 1, u2, 0);
    }

    const dirtGeo = new THREE.BufferGeometry();
    dirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(dirtPositions, 3));
    dirtGeo.setAttribute('uv', new THREE.Float32BufferAttribute(dirtUvs, 2));
    dirtGeo.computeVertexNormals();
    this.scene.add(
      new THREE.Mesh(
        dirtGeo,
        new THREE.MeshStandardMaterial({ map: createDirtTexture(this.biome), roughness: 0.95 })
      )
    );

    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPositions, 3));
    topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUvs, 2));
    topGeo.computeVertexNormals();
    this.scene.add(
      new THREE.Mesh(
        topGeo,
        new THREE.MeshStandardMaterial({
          map: createSurfaceTexture(this.biome),
          roughness: 0.78,
        })
      )
    );

    const lipGeo = new THREE.BufferGeometry();
    lipGeo.setAttribute('position', new THREE.Float32BufferAttribute(lipPositions, 3));
    lipGeo.computeVertexNormals();
    this.scene.add(
      new THREE.Mesh(
        lipGeo,
        new THREE.MeshStandardMaterial({ color: this.biome.surfaceColor, roughness: 0.7 })
      )
    );

    // Roadside wooden fence posts / distance markers
    for (let m = 50; m < this.finishX; m += 50) {
      const pt = points.find((p) => p.x >= m);
      if (!pt) continue;
      const isCentury = m % 100 === 0;
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, isCentury ? 2.2 : 1.1, 0.14),
        new THREE.MeshStandardMaterial({ color: isCentury ? 0xf8fafc : 0x78350f })
      );
      post.position.set(pt.x, pt.y + (isCentury ? 1.1 : 0.55), -2.35);
      this.scene.add(post);

      if (isCentury) {
        const board = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, 0.52, 0.18),
          new THREE.MeshStandardMaterial({ color: this.biome.accentColor })
        );
        board.position.set(pt.x, pt.y + 2.0, -2.25);
        this.scene.add(board);
      }
    }

    // 3D Environmental Props
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: this.biome.id === 'arctic' ? 0xdbeafe : 0x2f855a,
      roughness: 0.8,
    });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x38a169, roughness: 0.8 });

    for (const pr of props) {
      const z = -3.1 - pr.scale * 1.4;
      if (pr.kind === 'tree') {
        const g = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.4, 8), trunkMat);
        trunk.position.y = 0.7;
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.9, 8), leafMat);
        c1.position.y = 2.0;
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.5, 8), leafMat);
        c2.position.y = 2.9;
        g.add(trunk, c1, c2);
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
    const coinGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.15, 20);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      metalness: 0.65,
      roughness: 0.2,
    });

    const gemGeo = new THREE.OctahedronGeometry(0.46, 0);
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.6,
      metalness: 0.45,
      roughness: 0.15,
    });

    const fuelBodyGeo = new THREE.BoxGeometry(0.76, 0.9, 0.4);
    const fuelMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.4,
      roughness: 0.35,
    });
    const fuelCapGeo = new THREE.BoxGeometry(0.24, 0.18, 0.22);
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
        cap.position.set(0.2, 0.52, 0);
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

    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 2; y++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#0f172a' : '#f8fafc';
        ctx.fillRect(x * 16, y * 16, 16, 16);
      }
    }
    const checkerTex = new THREE.CanvasTexture(c);
    checkerTex.colorSpace = THREE.SRGBColorSpace;
    const bannerMat = new THREE.MeshStandardMaterial({ map: checkerTex });

    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 5.5, 10), poleMat);
    p1.position.set(0, 2.75, -2.1);
    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 5.5, 10), poleMat);
    p2.position.set(0, 2.75, 2.1);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.0, 4.6), bannerMat);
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
    const groupIndex = isRival ? -2 : -1;

    const chassis = this.world.createDynamicBody({
      position: new planck.Vec2(x, y),
      angularDamping: isRival ? 2.4 : accessories.includes('spoiler') ? 0.55 : 0.3,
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
    const zOffset = isRival ? -1.85 : 0;
    rig.chassisGroup.position.z = zOffset;
    rig.frontWheelGroup.position.z = zOffset;
    rig.rearWheelGroup.position.z = zOffset;
    rig.frontStrut.position.z = zOffset + 0.5;
    rig.rearStrut.position.z = zOffset + 0.5;

    this.scene.add(
      rig.chassisGroup,
      rig.frontWheelGroup,
      rig.rearWheelGroup,
      rig.frontStrut,
      rig.rearStrut
    );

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
    mesh.position.set(x, y, 0.55);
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
        if (angle > 2.05) return true;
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
    this.syncVisuals(dt, now);
    this.renderer.render(this.scene, this.camera);
  };

  private stepSimulation(dt: number) {
    this.raceElapsed += dt;
    const engineBoost = 1 + (this.upgrades.engine - 1) * 0.16;
    const nitroLevel = this.upgrades.nitro;
    const nitroThrust =
      (1 + (nitroLevel - 1) * 0.14) * (this.accessories.includes('exhaust_flame') ? 1.12 : 1.0);

    const maxAngularSpeed = (this.vehicleSpec.baseMaxSpeed * engineBoost) / this.vehicleSpec.wheelRadius;
    const motorTorque = this.vehicleSpec.baseTorque * engineBoost;
    const nitroActive = this.controls.nitro && this.nitro > 1 && this.fuel > 0;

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

    if (!grounded) {
      const airTorque = this.vehicleSpec.baseAirTorque * (this.accessories.includes('spoiler') ? 1.1 : 1.0);
      if (this.controls.brake) {
        this.playerCar.chassis.applyTorque(airTorque, true);
      } else if (this.controls.gas) {
        this.playerCar.chassis.applyTorque(-airTorque, true);
      }
    }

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

    const tankEfficiency = 1 + (nitroLevel - 1) * 0.14;
    const drainRate = (this.controls.gas ? 3.4 : 1.35) / tankEfficiency;
    this.fuel = Math.max(0, this.fuel - dt * drainRate);

    this.stepRivalAI();
    this.world.step(dt, 8, 4);

    const pos = this.playerCar.chassis.getPosition();
    const vel = this.playerCar.chassis.getLinearVelocity();
    const speedMs = Math.hypot(vel.x, vel.y);
    const speedKmh = Math.round(speedMs * 3.6);
    this.maxDistance = Math.max(this.maxDistance, Math.max(0, pos.x));

    if (rearGrounded && speedMs > 3.5 && Math.random() < 0.45) {
      const rw = this.playerCar.rearWheel.getPosition();
      this.spawnDust(rw.x, rw.y - this.vehicleSpec.wheelRadius * 0.8, this.biome.surfaceColor, -vel.x * 0.2);
    }

    const curAngle = this.playerCar.chassis.getAngle();
    const deltaAngle = curAngle - this.prevAngle;
    this.prevAngle = curAngle;

    if (!grounded) {
      if (this.airTime === 0) {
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
    }

    if (rearGrounded && !frontGrounded && speedMs > 4) {
      this.wheelieTime += dt;
      if (this.wheelieTime >= 1.4) {
        this.emitStunt('WHEELIE!', 200, '#a855f7');
        this.wheelieTime = 0;
      }
    } else {
      this.wheelieTime = 0;
    }

    for (const item of this.pickups) {
      if (item.data.collected) continue;
      const dx = item.data.x - pos.x;
      const dy = item.data.y - pos.y;
      if (dx * dx + dy * dy < 3.5) {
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
            label: 'FUEL +45%',
            points: 0,
            color: '#4ade80',
          });
        }
      }
    }

    const rpmRatio = Math.min(1.2, speedMs / 24 + (this.controls.gas ? 0.28 : 0));
    soundEngine.updateEngine(rpmRatio, this.controls.gas, nitroActive);

    if (pos.x >= this.finishX) {
      const rivalPos = this.rivalCar.chassis.getPosition();
      const wonCup = pos.x >= rivalPos.x;
      this.endRace('finished', wonCup);
      return;
    }

    if (this.isChassisRoofTouchingGround(this.playerCar)) {
      if (this.rollCageSavesLeft > 0) {
        this.rollCageSavesLeft -= 1;
        this.playerCar.chassis.setAngularVelocity(0);
        this.playerCar.chassis.setTransform(new planck.Vec2(pos.x, pos.y + 1.5), 0);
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
    // Wait 0.45s for launch settle, then smoothly ramp throttle so rival doesn't wheelie-flip!
    if (this.raceElapsed < 0.45) {
      this.rivalCar.rearJoint.enableMotor(false);
      this.rivalCar.frontJoint.enableMotor(false);
      return;
    }

    const ramp = Math.min(1, (this.raceElapsed - 0.45) / 1.4);
    const rPos = this.rivalCar.chassis.getPosition();
    const pPos = this.playerCar.chassis.getPosition();
    const gap = pPos.x - rPos.x;
    const baseSpeed = (this.vehicleSpec.baseMaxSpeed * 0.85) / this.vehicleSpec.wheelRadius;
    const rubberBand = Math.max(0.76, Math.min(1.16, 1 + gap * 0.008));

    this.rivalCar.rearJoint.enableMotor(true);
    this.rivalCar.frontJoint.enableMotor(true);
    this.rivalCar.rearJoint.setMaxMotorTorque(this.vehicleSpec.baseTorque * 0.65 * ramp);
    this.rivalCar.frontJoint.setMaxMotorTorque(this.vehicleSpec.baseTorque * 0.55 * ramp);
    this.rivalCar.rearJoint.setMotorSpeed(-baseSpeed * rubberBand);
    this.rivalCar.frontJoint.setMotorSpeed(-baseSpeed * rubberBand);

    // Keep rival firmly stabilized on steep slopes
    const rAngle = Math.atan2(
      Math.sin(this.rivalCar.chassis.getAngle()),
      Math.cos(this.rivalCar.chassis.getAngle())
    );
    this.rivalCar.chassis.applyTorque(-rAngle * 24, true);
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

  private syncStrut(
    strut: THREE.Mesh,
    chassis: planck.Body,
    mountLocal: THREE.Vector3,
    wheel: planck.Body,
    zOffset: number
  ) {
    const cPos = chassis.getPosition();
    const ang = chassis.getAngle();
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);

    const mx = cPos.x + mountLocal.x * cos - mountLocal.y * sin;
    const my = cPos.y + mountLocal.x * sin + mountLocal.y * cos;
    const wPos = wheel.getPosition();

    const dx = wPos.x - mx;
    const dy = wPos.y - my;
    const len = Math.max(0.15, Math.hypot(dx, dy));

    strut.position.set((mx + wPos.x) * 0.5, (my + wPos.y) * 0.5, zOffset);
    strut.scale.set(1, len, 1);
    strut.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
  }

  private syncVisuals(dt: number, now: number) {
    const syncCar = (car: PhysicsCar, zOffset: number) => {
      const cPos = car.chassis.getPosition();
      const cAng = car.chassis.getAngle();
      car.rig.chassisGroup.position.x = cPos.x;
      car.rig.chassisGroup.position.y = cPos.y;
      car.rig.chassisGroup.rotation.z = cAng;

      const fwPos = car.frontWheel.getPosition();
      car.rig.frontWheelGroup.position.x = fwPos.x;
      car.rig.frontWheelGroup.position.y = fwPos.y;
      car.rig.frontWheelGroup.rotation.z = car.frontWheel.getAngle();

      const rwPos = car.rearWheel.getPosition();
      car.rig.rearWheelGroup.position.x = rwPos.x;
      car.rig.rearWheelGroup.position.y = rwPos.y;
      car.rig.rearWheelGroup.rotation.z = car.rearWheel.getAngle();

      this.syncStrut(car.rig.frontStrut, car.chassis, car.rig.frontMountLocal, car.frontWheel, zOffset + 0.52);
      this.syncStrut(car.rig.rearStrut, car.chassis, car.rig.rearMountLocal, car.rearWheel, zOffset + 0.52);

      const vel = car.chassis.getLinearVelocity();
      car.rig.driverHead.rotation.z = Math.max(-0.42, Math.min(0.42, -vel.x * 0.014 + vel.y * 0.018));
    };

    syncCar(this.playerCar, 0);
    syncCar(this.rivalCar, -1.85);

    for (const item of this.pickups) {
      if (!item.data.collected) {
        item.mesh.rotation.y += dt * 2.6;
        item.mesh.position.y = item.data.y + Math.sin(now * 0.004 + item.data.x) * 0.14;
      }
    }

    const pPos = this.playerCar.chassis.getPosition();
    const pVel = this.playerCar.chassis.getLinearVelocity();
    const speed = Math.hypot(pVel.x, pVel.y);
    const aspect = this.camera.aspect || 1;
    const isPortrait = aspect < 1.05;

    const baseZ = isPortrait ? 16.5 / Math.max(0.56, aspect * 0.96) : 16.5;
    const lookAhead = isPortrait
      ? 1.2 + Math.min(2.6, Math.max(0, pVel.x) * 0.12)
      : 3.2 + Math.min(4.0, Math.max(0, pVel.x) * 0.2);

    const targetX = pPos.x + lookAhead;
    const targetY = pPos.y + (isPortrait ? 2.2 : 2.5) + Math.min(2.2, speed * 0.07);
    const targetZ = baseZ + Math.min(4.8, speed * 0.14);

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
    this.camera.lookAt(this.camera.position.x + (isPortrait ? 0.35 : 0.9), this.camera.position.y - 0.85, 0);

    if (this.sunMesh) {
      this.sunMesh.position.x = this.camera.position.x + (isPortrait ? 4 : 12);
      this.sunMesh.position.y = this.camera.position.y + (isPortrait ? 11 : 9);
    }
  }

  private endRace(reason: RaceSummary['reason'], wonCup: boolean) {
    this.ended = true;
    soundEngine.stopEngine();

    if (reason === 'finished') soundEngine.playWin();
    else soundEngine.playCrash();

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
