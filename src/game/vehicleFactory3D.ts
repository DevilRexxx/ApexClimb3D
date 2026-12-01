import * as THREE from 'three';
import type { AccessoryId, VehicleSpec } from '../types';

export interface VehicleVisualRig {
  chassisGroup: THREE.Group;
  driverHead: THREE.Group;
  frontWheelGroup: THREE.Group;
  rearWheelGroup: THREE.Group;
  frontStrut: THREE.Mesh;
  rearStrut: THREE.Mesh;
  frontMountLocal: THREE.Vector3;
  rearMountLocal: THREE.Vector3;
  flameMesh: THREE.Mesh | null;
  underglowLight: THREE.Mesh | null;
}

function makeSingleTire(radius: number, width: number, accentColor: string): THREE.Group {
  const g = new THREE.Group();

  // Tire rubber
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 28);
  tireGeo.rotateX(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x161920,
    roughness: 0.86,
    metalness: 0.12,
  });
  g.add(new THREE.Mesh(tireGeo, tireMat));

  // Tread blocks
  const treadCount = 14;
  const treadGeo = new THREE.BoxGeometry(radius * 0.21, radius * 0.11, width * 0.94);
  for (let i = 0; i < treadCount; i++) {
    const angle = (i / treadCount) * Math.PI * 2;
    const tread = new THREE.Mesh(treadGeo, tireMat);
    tread.position.set(Math.cos(angle) * radius * 0.98, Math.sin(angle) * radius * 0.98, 0);
    tread.rotation.z = angle + Math.PI / 2;
    g.add(tread);
  }

  // Rim dish
  const rimGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.03, 20);
  rimGeo.rotateX(Math.PI / 2);
  g.add(
    new THREE.Mesh(
      rimGeo,
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.85 })
    )
  );

  // 5-Spoke Alloy Star
  const spokeMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.32,
    metalness: 0.65,
  });
  const spokeGeo = new THREE.BoxGeometry(radius * 0.52, radius * 0.13, width + 0.06);
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2;
    const sp = new THREE.Mesh(spokeGeo, spokeMat);
    sp.position.set(Math.cos(a) * radius * 0.26, Math.sin(a) * radius * 0.26, 0);
    sp.rotation.z = a;
    g.add(sp);
  }

  const hubGeo = new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, width + 0.09, 14);
  hubGeo.rotateX(Math.PI / 2);
  g.add(new THREE.Mesh(hubGeo, new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8 })));

  return g;
}

function makeAxlePair(radius: number, trackHalfWidth: number, accentColor: string): THREE.Group {
  const pair = new THREE.Group();
  const tireWidth = Math.max(0.32, radius * 0.58);

  const leftWheel = makeSingleTire(radius, tireWidth, accentColor);
  leftWheel.position.z = trackHalfWidth;

  const rightWheel = makeSingleTire(radius, tireWidth, accentColor);
  rightWheel.position.z = -trackHalfWidth;

  const axle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, trackHalfWidth * 2, 10),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 })
  );
  axle.rotation.x = Math.PI / 2;

  pair.add(axle, rightWheel, leftWheel);
  return pair;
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
    bevelThickness: 0.06,
    bevelSize: 0.05,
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
  const bodyColor = isRival ? '#94a3b8' : paintHex;

  const paintMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.3,
    metalness: 0.35,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.65,
    metalness: 0.3,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.2,
    metalness: 0.88,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.08,
    metalness: 0.45,
    transparent: true,
    opacity: 0.72,
  });

  const w = spec.chassisWidth;
  const h = spec.chassisHeight;
  const bodyDepth = 0.88; // Narrower than wheel stance so all 4 tires stick out cleanly!
  const trackHalfWidth = 0.62;
  const halfWB = spec.wheelBase * 0.5;

  // Lift visual chassis slightly higher above wheel hubs for crisp suspension travel visibility
  const bodyLift = 0.12;

  if (spec.id === 'jeep') {
    // Classic Open-Top Hill Climber Jeep (driver completely visible!)
    const hullGeo = makeBodyExtrude(
      [
        [-w * 0.5, -h * 0.25 + bodyLift],
        [w * 0.5, -h * 0.25 + bodyLift],
        [w * 0.52, h * 0.34 + bodyLift],
        [w * 0.16, h * 0.42 + bodyLift],
        [w * 0.08, h * 0.24 + bodyLift],
        [-w * 0.34, h * 0.24 + bodyLift],
        [-w * 0.42, h * 0.46 + bodyLift],
        [-w * 0.52, h * 0.36 + bodyLift],
      ],
      bodyDepth
    );
    chassisGroup.add(new THREE.Mesh(hullGeo, paintMat));

    // Open rollbar frame behind driver
    const rollBar = new THREE.Mesh(
      new THREE.TorusGeometry(h * 0.58, 0.055, 8, 16, Math.PI),
      darkMat
    );
    rollBar.position.set(-w * 0.38, h * 0.44 + bodyLift, 0);
    rollBar.rotation.y = Math.PI / 2;
    chassisGroup.add(rollBar);

    // Front Grille & Rear Spare Tire
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.08, h * 0.45, bodyDepth * 0.78), chromeMat);
    grille.position.set(w * 0.53, h * 0.08 + bodyLift, 0);
    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16), darkMat);
    spareTire.rotation.z = Math.PI / 2;
    spareTire.position.set(-w * 0.58, h * 0.18 + bodyLift, 0);
    chassisGroup.add(grille, spareTire);
  } else if (spec.id === 'buggy') {
    // Open Dune Buggy with tubular frame
    const hullGeo = makeBodyExtrude(
      [
        [-w * 0.46, -h * 0.2 + bodyLift],
        [w * 0.52, -h * 0.15 + bodyLift],
        [w * 0.48, h * 0.22 + bodyLift],
        [w * 0.14, h * 0.38 + bodyLift],
        [-w * 0.36, h * 0.35 + bodyLift],
        [-w * 0.5, h * 0.15 + bodyLift],
      ],
      bodyDepth * 0.85
    );
    chassisGroup.add(new THREE.Mesh(hullGeo, paintMat));

    const barGeo = new THREE.CylinderGeometry(0.045, 0.045, w * 0.48, 8);
    barGeo.rotateZ(Math.PI / 2);
    const roofBar1 = new THREE.Mesh(barGeo, chromeMat);
    roofBar1.position.set(-0.08, h * 1.4 + bodyLift, 0.34);
    const roofBar2 = roofBar1.clone();
    roofBar2.position.z = -0.34;
    const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, h * 1.25, 8), chromeMat);
    post1.position.set(w * 0.16, h * 0.85 + bodyLift, 0.34);
    post1.rotation.z = 0.36;
    const post2 = post1.clone();
    post2.position.z = -0.34;
    chassisGroup.add(roofBar1, roofBar2, post1, post2);
  } else if (spec.id === 'monster') {
    // High-clearance Monster Truck with open side windows
    const hullGeo = makeBodyExtrude(
      [
        [-w * 0.5, -h * 0.18 + bodyLift],
        [w * 0.5, -h * 0.18 + bodyLift],
        [w * 0.52, h * 0.35 + bodyLift],
        [w * 0.18, h * 0.42 + bodyLift],
        [-w * 0.38, h * 0.42 + bodyLift],
        [-w * 0.48, h * 0.28 + bodyLift],
      ],
      bodyDepth
    );
    chassisGroup.add(new THREE.Mesh(hullGeo, paintMat));

    // Bull-bar & Supercharger blower
    const bullBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, h * 0.45, bodyDepth * 0.92), chromeMat);
    bullBar.position.set(w * 0.54, h * 0.08 + bodyLift, 0);
    const blower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.38), chromeMat);
    blower.position.set(w * 0.28, h * 0.5 + bodyLift, 0);
    chassisGroup.add(bullBar, blower);
  } else {
    // Apex GT Rally open-cockpit speedster
    const hullGeo = makeBodyExtrude(
      [
        [-w * 0.52, -h * 0.22 + bodyLift],
        [w * 0.54, -h * 0.18 + bodyLift],
        [w * 0.5, h * 0.22 + bodyLift],
        [w * 0.18, h * 0.4 + bodyLift],
        [-w * 0.36, h * 0.4 + bodyLift],
        [-w * 0.5, h * 0.24 + bodyLift],
      ],
      bodyDepth * 0.94
    );
    chassisGroup.add(new THREE.Mesh(hullGeo, paintMat));

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.04, 0.22), chromeMat);
    stripe.position.set(0.05, h * 0.42 + bodyLift, 0);
    chassisGroup.add(stripe);
  }

  // Angled Front Windshield Frame (open sides so Driver is clearly visible!)
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, h * 0.72, bodyDepth * 0.82),
    glassMat
  );
  windshield.position.set(w * 0.12, h * 0.68 + bodyLift, 0);
  windshield.rotation.z = 0.48;
  chassisGroup.add(windshield);

  // Steering Wheel
  const steerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8), darkMat);
  steerCol.position.set(w * 0.05, h * 0.42 + bodyLift, 0);
  steerCol.rotation.z = -0.7;
  const steerRim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 14), darkMat);
  steerRim.position.set(-0.02, h * 0.54 + bodyLift, 0);
  steerRim.rotation.y = Math.PI / 2;
  steerRim.rotation.x = 0.4;
  chassisGroup.add(steerCol, steerRim);

  // Headlight + Taillight
  const headLamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.18, 0.24),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  headLamp.position.set(w * 0.51, h * 0.15 + bodyLift, bodyDepth * 0.32);
  const tailLamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.16, 0.24),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  tailLamp.position.set(-w * 0.51, h * 0.18 + bodyLift, bodyDepth * 0.32);
  chassisGroup.add(headLamp, tailLamp);

  // Expressive Driver Character (Bill-inspired open cockpit hero!)
  const driverHead = new THREE.Group();
  driverHead.position.set(-w * 0.16, h * 0.3 + bodyLift, 0);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: isRival ? 0x475569 : 0x2563eb,
    roughness: 0.65,
  });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.42, 12), jacketMat);
  torso.position.y = 0.18;

  // Arms reaching forward toward steering wheel
  const armGeo = new THREE.CylinderGeometry(0.055, 0.05, 0.36, 8);
  const armL = new THREE.Mesh(armGeo, jacketMat);
  armL.position.set(0.14, 0.26, 0.16);
  armL.rotation.z = -1.15;
  const armR = armL.clone();
  armR.position.z = -0.16;

  // Skin face + expressive eyes + cap/helmet!
  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 18, 16),
    new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.55 })
  );
  headMesh.position.y = 0.54;

  // Sunglasses / Goggles
  const goggles = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.09, 0.32),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.15 })
  );
  goggles.position.set(0.15, 0.56, 0);

  // Iconic Red Racing Cap (or Rival Helmet)
  const capCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.235, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    new THREE.MeshStandardMaterial({ color: isRival ? 0x334155 : 0xdc2626, roughness: 0.35 })
  );
  capCrown.position.y = 0.56;
  const capBrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.04, 0.3),
    new THREE.MeshStandardMaterial({ color: isRival ? 0x1e293b : 0x991b1b })
  );
  capBrim.position.set(0.2, 0.62, 0);
  capBrim.rotation.z = -0.15;

  // Fluttering Red/Gold Scarf
  const scarf = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.08, 0.16),
    new THREE.MeshStandardMaterial({ color: isRival ? 0x94a3b8 : 0xfacc15 })
  );
  scarf.position.set(-0.2, 0.36, 0);
  scarf.rotation.z = 0.25;

  driverHead.add(torso, armL, armR, headMesh, goggles, capCrown, capBrim, scarf);
  chassisGroup.add(driverHead);

  // Exhaust Pipe
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 10), chromeMat);
  pipe.rotation.z = Math.PI / 2 - 0.14;
  pipe.position.set(-w * 0.55, -h * 0.08 + bodyLift, 0.22);
  chassisGroup.add(pipe);

  // Accessory: Roll Cage
  if (accessories.includes('rollcage')) {
    const postGeo = new THREE.CylinderGeometry(0.045, 0.045, h * 1.3, 8);
    const frontPost = new THREE.Mesh(postGeo, chromeMat);
    frontPost.position.set(w * 0.12, h * 0.9 + bodyLift, bodyDepth * 0.46);
    frontPost.rotation.z = 0.28;
    const rearPost = new THREE.Mesh(postGeo, chromeMat);
    rearPost.position.set(-w * 0.4, h * 0.9 + bodyLift, bodyDepth * 0.46);
    rearPost.rotation.z = -0.2;
    const topStrut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, w * 0.58, 8),
      chromeMat
    );
    topStrut.rotation.z = Math.PI / 2;
    topStrut.position.set(-w * 0.14, h * 1.48 + bodyLift, bodyDepth * 0.46);
    chassisGroup.add(frontPost, rearPost, topStrut);
  }

  // Accessory: Carbon Spoiler
  if (accessories.includes('spoiler')) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, 0.1), darkMat);
    pylon.position.set(-w * 0.45, h * 0.56 + bodyLift, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, bodyDepth * 1.15), paintMat);
    blade.position.set(-w * 0.48, h * 0.8 + bodyLift, 0);
    blade.rotation.z = 0.16;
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
  flameMesh.position.set(-w * 0.86, -h * 0.04 + bodyLift, 0.22);
  flameMesh.visible = false;
  chassisGroup.add(flameMesh);

  // Accessory: Neon Underglow
  let underglowLight: THREE.Mesh | null = null;
  if (accessories.includes('neon_glow')) {
    underglowLight = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.86, 0.07, bodyDepth * 0.96),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff })
    );
    underglowLight.position.set(0, -h * 0.3 + bodyLift, 0);
    chassisGroup.add(underglowLight);
  }

  // Suspension Struts
  const strutGeo = new THREE.CylinderGeometry(0.06, 0.06, 1, 8);
  const strutMat = new THREE.MeshStandardMaterial({
    color: isRival ? 0x94a3b8 : 0xfacc15,
    metalness: 0.5,
    roughness: 0.35,
  });
  const frontStrut = new THREE.Mesh(strutGeo, strutMat);
  const rearStrut = new THREE.Mesh(strutGeo, strutMat);

  const frontWheelGroup = makeAxlePair(spec.wheelRadius, trackHalfWidth, isRival ? '#ef4444' : bodyColor);
  const rearWheelGroup = makeAxlePair(spec.wheelRadius, trackHalfWidth, isRival ? '#ef4444' : bodyColor);

  return {
    chassisGroup,
    driverHead,
    frontWheelGroup,
    rearWheelGroup,
    frontStrut,
    rearStrut,
    frontMountLocal: new THREE.Vector3(halfWB, -h * 0.1 + bodyLift, trackHalfWidth * 0.85),
    rearMountLocal: new THREE.Vector3(-halfWB, -h * 0.1 + bodyLift, trackHalfWidth * 0.85),
    flameMesh,
    underglowLight,
  };
}
