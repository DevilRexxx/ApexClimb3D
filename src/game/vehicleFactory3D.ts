import * as THREE from 'three';
import type { AccessoryId, VehicleSpec } from '../types';

export interface VehicleVisualRig {
  chassisGroup: THREE.Group;
  driverHead: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  frontStrut: THREE.Mesh;
  rearStrut: THREE.Mesh;
  frontMountLocal: THREE.Vector3;
  rearMountLocal: THREE.Vector3;
  flameMesh: THREE.Mesh | null;
  underglowLight: THREE.Mesh | null;
}

function makeWheelMesh(radius: number, accentColor: string): THREE.Group {
  const wheelGroup = new THREE.Group();
  const width = Math.max(0.46, radius * 0.88);

  // Outer rubber tire
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 28);
  tireGeo.rotateX(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x171a21,
    roughness: 0.85,
    metalness: 0.12,
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  wheelGroup.add(tire);

  // Sidewall ring
  const sideGeo = new THREE.TorusGeometry(radius * 0.78, radius * 0.08, 8, 24);
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x2a313c, roughness: 0.7 });
  const sideF = new THREE.Mesh(sideGeo, sideMat);
  sideF.position.z = width * 0.48;
  const sideB = sideF.clone();
  sideB.position.z = -width * 0.48;
  wheelGroup.add(sideF, sideB);

  // Chunky off-road treads
  const treadCount = 14;
  const treadGeo = new THREE.BoxGeometry(radius * 0.2, radius * 0.13, width * 0.96);
  for (let i = 0; i < treadCount; i++) {
    const angle = (i / treadCount) * Math.PI * 2;
    const tread = new THREE.Mesh(treadGeo, tireMat);
    tread.position.set(Math.cos(angle) * radius * 0.98, Math.sin(angle) * radius * 0.98, 0);
    tread.rotation.z = angle + Math.PI / 2;
    wheelGroup.add(tread);
  }

  // Deep dish metallic rim
  const rimGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.04, 20);
  rimGeo.rotateX(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.85,
  });
  wheelGroup.add(new THREE.Mesh(rimGeo, rimMat));

  // 5-spoke star alloy + colored center
  const spokeMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.35,
    metalness: 0.65,
  });
  const spokeGeo = new THREE.BoxGeometry(radius * 0.54, radius * 0.13, width + 0.08);
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2;
    const sp = new THREE.Mesh(spokeGeo, spokeMat);
    sp.position.set(Math.cos(a) * radius * 0.26, Math.sin(a) * radius * 0.26, 0);
    sp.rotation.z = a;
    wheelGroup.add(sp);
  }

  const hubGeo = new THREE.CylinderGeometry(radius * 0.19, radius * 0.19, width + 0.12, 14);
  hubGeo.rotateX(Math.PI / 2);
  wheelGroup.add(new THREE.Mesh(hubGeo, new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 })));

  return wheelGroup;
}

function makeBodyExtrude(points: Array<[number, number]>, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

export function createVehicleVisualRig(
  spec: VehicleSpec,
  paintHex: string,
  accessories: AccessoryId[],
  isRival = false
): VehicleVisualRig {
  const chassisGroup = new THREE.Group();
  const bodyColor = isRival ? '#64748b' : paintHex;

  const paintMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.32,
    metalness: 0.35,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.65,
    metalness: 0.35,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.9,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.1,
    metalness: 0.5,
    transparent: true,
    opacity: 0.72,
  });

  const w = spec.chassisWidth;
  const h = spec.chassisHeight;
  const depth = 1.24;

  // Sculpted side-profile chassis per vehicle
  if (spec.id === 'jeep') {
    const bodyGeo = makeBodyExtrude(
      [
        [-w * 0.5, -h * 0.42],
        [w * 0.5, -h * 0.42],
        [w * 0.52, h * 0.22],
        [w * 0.44, h * 0.48],
        [w * 0.14, h * 0.52],
        [-w * 0.04, h * 1.15],
        [-w * 0.44, h * 1.15],
        [-w * 0.52, h * 0.32],
      ],
      depth
    );
    chassisGroup.add(new THREE.Mesh(bodyGeo, paintMat));

    // Grille + Spare Tire on back
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.1, h * 0.55, depth * 0.72), chromeMat);
    grille.position.set(w * 0.52, h * 0.08, 0);
    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 16), darkMat);
    spareTire.rotation.z = Math.PI / 2;
    spareTire.position.set(-w * 0.58, h * 0.18, 0);
    chassisGroup.add(grille, spareTire);
  } else if (spec.id === 'buggy') {
    const bodyGeo = makeBodyExtrude(
      [
        [-w * 0.48, -h * 0.35],
        [w * 0.52, -h * 0.3],
        [w * 0.5, h * 0.15],
        [w * 0.16, h * 0.45],
        [-w * 0.34, h * 0.45],
        [-w * 0.5, h * 0.1],
      ],
      depth * 0.88
    );
    chassisGroup.add(new THREE.Mesh(bodyGeo, paintMat));

    // Exposed tubular buggy roll cage
    const barGeo = new THREE.CylinderGeometry(0.05, 0.05, w * 0.52, 8);
    barGeo.rotateZ(Math.PI / 2);
    const roofBar = new THREE.Mesh(barGeo, chromeMat);
    roofBar.position.set(-0.08, h * 1.28, 0.42);
    const roofBar2 = roofBar.clone();
    roofBar2.position.z = -0.42;

    const aPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, h * 1.1, 8), chromeMat);
    aPillar.position.set(w * 0.18, h * 0.82, 0.42);
    aPillar.rotation.z = 0.34;
    const bPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, h * 1.05, 8), chromeMat);
    bPillar.position.set(-w * 0.34, h * 0.82, 0.42);
    bPillar.rotation.z = -0.25;
    chassisGroup.add(roofBar, roofBar2, aPillar, bPillar);
  } else if (spec.id === 'monster') {
    const bodyGeo = makeBodyExtrude(
      [
        [-w * 0.5, -h * 0.35],
        [w * 0.5, -h * 0.35],
        [w * 0.52, h * 0.35],
        [w * 0.2, h * 0.45],
        [w * 0.04, h * 1.08],
        [-w * 0.32, h * 1.08],
        [-w * 0.48, h * 0.42],
      ],
      depth * 1.05
    );
    chassisGroup.add(new THREE.Mesh(bodyGeo, paintMat));

    // Heavy chrome bull-bar & engine blower
    const bullBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, h * 0.6, depth * 0.88), chromeMat);
    bullBar.position.set(w * 0.55, 0, 0);
    const blower = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 0.44), chromeMat);
    blower.position.set(w * 0.3, h * 0.54, 0);
    chassisGroup.add(bullBar, blower);
  } else {
    // Apex GT Rally sleek aerodynamic profile
    const bodyGeo = makeBodyExtrude(
      [
        [-w * 0.52, -h * 0.36],
        [w * 0.54, -h * 0.32],
        [w * 0.52, h * 0.12],
        [w * 0.22, h * 0.44],
        [w * 0.0, h * 1.0],
        [-w * 0.28, h * 1.0],
        [-w * 0.5, h * 0.42],
      ],
      depth * 0.98
    );
    chassisGroup.add(new THREE.Mesh(bodyGeo, paintMat));

    // Racing stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.05, 0.26), chromeMat);
    stripe.position.set(0.05, h * 0.44, 0);
    chassisGroup.add(stripe);
  }

  // Windshield Glass
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.08, h * 0.62, depth * 0.8), glassMat);
  windshield.position.set(w * 0.09, h * 0.78, 0);
  windshield.rotation.z = 0.42;
  chassisGroup.add(windshield);

  // Wheel Fenders
  const halfWB = spec.wheelBase * 0.5;
  const fenderGeo = new THREE.TorusGeometry(spec.wheelRadius * 1.12, 0.09, 8, 16, Math.PI);
  const fFender = new THREE.Mesh(fenderGeo, darkMat);
  fFender.position.set(halfWB, -h * 0.32, depth * 0.54);
  const rFender = fFender.clone();
  rFender.position.x = -halfWB;
  chassisGroup.add(fFender, rFender);

  // Headlight + Taillight
  const headLamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.2, 0.28),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  headLamp.position.set(w * 0.51, h * 0.14, depth * 0.32);
  const tailLamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.18, 0.28),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  tailLamp.position.set(-w * 0.51, h * 0.16, depth * 0.32);
  chassisGroup.add(headLamp, tailLamp);

  // Well-proportioned Driver Character (racing suit + helmet + visor + scarf!)
  const driverHead = new THREE.Group();
  driverHead.position.set(-w * 0.16, h * 0.52, 0.12);

  const suit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.18, 0.34, 12),
    new THREE.MeshStandardMaterial({ color: isRival ? 0x334155 : 0x2563eb, roughness: 0.6 })
  );
  suit.position.y = 0.14;
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 16, 14),
    new THREE.MeshStandardMaterial({
      color: isRival ? 0xef4444 : 0xffffff,
      roughness: 0.2,
      metalness: 0.15,
    })
  );
  helmet.position.y = 0.42;
  const peak = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.04, 0.22),
    new THREE.MeshStandardMaterial({ color: isRival ? 0x991b1b : 0xef4444 })
  );
  peak.position.set(0.16, 0.48, 0);
  peak.rotation.z = -0.18;
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.1, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.9, roughness: 0.1 })
  );
  visor.position.set(0.14, 0.41, 0);
  driverHead.add(suit, helmet, peak, visor);
  chassisGroup.add(driverHead);

  // Exhaust Pipe
  const pipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.42, 10),
    chromeMat
  );
  pipe.rotation.z = Math.PI / 2 - 0.16;
  pipe.position.set(-w * 0.54, -h * 0.2, 0.28);
  chassisGroup.add(pipe);

  // Accessory: Roll Cage
  if (accessories.includes('rollcage')) {
    const postGeo = new THREE.CylinderGeometry(0.045, 0.045, h * 1.15, 8);
    const frontPost = new THREE.Mesh(postGeo, chromeMat);
    frontPost.position.set(w * 0.16, h * 0.85, depth * 0.44);
    frontPost.rotation.z = 0.28;
    const rearPost = new THREE.Mesh(postGeo, chromeMat);
    rearPost.position.set(-w * 0.36, h * 0.85, depth * 0.44);
    rearPost.rotation.z = -0.22;
    const topStrut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, w * 0.56, 8),
      chromeMat
    );
    topStrut.rotation.z = Math.PI / 2;
    topStrut.position.set(-w * 0.1, h * 1.38, depth * 0.44);
    chassisGroup.add(frontPost, rearPost, topStrut);
  }

  // Accessory: Spoiler
  if (accessories.includes('spoiler')) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.12), darkMat);
    pylon.position.set(-w * 0.42, h * 0.62, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, depth * 1.12), paintMat);
    blade.position.set(-w * 0.46, h * 0.85, 0);
    blade.rotation.z = 0.18;
    chassisGroup.add(pylon, blade);
  }

  // Exhaust Flame
  const flameGeo = new THREE.ConeGeometry(0.13, 0.78, 10);
  flameGeo.rotateZ(Math.PI / 2);
  const flameMesh = new THREE.Mesh(
    flameGeo,
    new THREE.MeshBasicMaterial({
      color: accessories.includes('exhaust_flame') ? 0x38bdf8 : 0xfb923c,
      transparent: true,
      opacity: 0.92,
    })
  );
  flameMesh.position.set(-w * 0.86, -h * 0.16, 0.28);
  flameMesh.visible = false;
  chassisGroup.add(flameMesh);

  // Accessory: Neon Underglow
  let underglowLight: THREE.Mesh | null = null;
  if (accessories.includes('neon_glow')) {
    underglowLight = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.86, 0.07, depth * 0.96),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff })
    );
    underglowLight.position.set(0, -h * 0.45, 0);
    chassisGroup.add(underglowLight);
  }

  // Dynamic Suspension Struts
  const strutGeo = new THREE.CylinderGeometry(0.065, 0.065, 1, 8);
  const strutMat = new THREE.MeshStandardMaterial({
    color: isRival ? 0x94a3b8 : 0xfacc15,
    metalness: 0.5,
    roughness: 0.35,
  });
  const frontStrut = new THREE.Mesh(strutGeo, strutMat);
  const rearStrut = new THREE.Mesh(strutGeo, strutMat);

  const frontWheel = makeWheelMesh(spec.wheelRadius, isRival ? '#ef4444' : bodyColor);
  const rearWheel = makeWheelMesh(spec.wheelRadius, isRival ? '#ef4444' : bodyColor);

  return {
    chassisGroup,
    driverHead,
    frontWheel,
    rearWheel,
    frontStrut,
    rearStrut,
    frontMountLocal: new THREE.Vector3(halfWB, -h * 0.15, 0.36),
    rearMountLocal: new THREE.Vector3(-halfWB, -h * 0.15, 0.36),
    flameMesh,
    underglowLight,
  };
}
