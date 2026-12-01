import * as THREE from 'three';
import type { AccessoryId, VehicleSpec } from '../types';

export interface VehicleVisualRig {
  chassisGroup: THREE.Group;
  driverHead: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  flameMesh: THREE.Mesh | null;
  underglowLight: THREE.Mesh | null;
}

function makeWheelMesh(radius: number, accentColor: string): THREE.Group {
  const wheelGroup = new THREE.Group();
  const width = Math.max(0.46, radius * 0.85);

  // Tire rubber
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateX(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1e2229,
    roughness: 0.88,
    metalness: 0.1,
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheelGroup.add(tire);

  // Treads around perimeter
  const treadCount = 12;
  const treadGeo = new THREE.BoxGeometry(radius * 0.2, radius * 0.12, width * 0.94);
  for (let i = 0; i < treadCount; i++) {
    const angle = (i / treadCount) * Math.PI * 2;
    const tread = new THREE.Mesh(treadGeo, tireMat);
    tread.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    tread.rotation.z = angle + Math.PI / 2;
    wheelGroup.add(tread);
  }

  // Alloy rim
  const rimGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.04, 16);
  rimGeo.rotateX(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.3,
    metalness: 0.8,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheelGroup.add(rim);

  // Spokes so rotation is clearly visible
  const spokeMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.4,
    metalness: 0.6,
  });
  const spokeGeo = new THREE.BoxGeometry(radius * 0.96, radius * 0.14, width + 0.07);
  const spoke1 = new THREE.Mesh(spokeGeo, spokeMat);
  const spoke2 = new THREE.Mesh(spokeGeo, spokeMat);
  spoke2.rotation.z = Math.PI / 2;
  wheelGroup.add(spoke1, spoke2);

  // Hub cap
  const hubGeo = new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, width + 0.1, 12);
  hubGeo.rotateX(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, spokeMat);
  wheelGroup.add(hub);

  return wheelGroup;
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
    roughness: 0.38,
    metalness: 0.28,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.7,
    metalness: 0.25,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.15,
    metalness: 0.6,
    transparent: true,
    opacity: 0.75,
  });

  const w = spec.chassisWidth;
  const h = spec.chassisHeight;
  const depth = 1.35;

  // Lower main hull
  const hullGeo = new THREE.BoxGeometry(w, h, depth);
  const hull = new THREE.Mesh(hullGeo, paintMat);
  hull.castShadow = true;
  chassisGroup.add(hull);

  // Bumper bars
  const bumperGeo = new THREE.BoxGeometry(0.18, h * 0.55, depth * 1.04);
  const frontBumper = new THREE.Mesh(bumperGeo, darkMat);
  frontBumper.position.set(w * 0.52, -h * 0.12, 0);
  const rearBumper = new THREE.Mesh(bumperGeo, darkMat);
  rearBumper.position.set(-w * 0.52, -h * 0.12, 0);
  chassisGroup.add(frontBumper, rearBumper);

  // Headlight + Taillight
  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfef08a,
    emissiveIntensity: 0.85,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.8,
  });
  const lampGeo = new THREE.BoxGeometry(0.08, 0.18, depth * 0.72);
  const headlight = new THREE.Mesh(lampGeo, headLightMat);
  headlight.position.set(w * 0.5 + 0.03, h * 0.14, 0);
  const taillight = new THREE.Mesh(lampGeo, tailLightMat);
  taillight.position.set(-w * 0.5 - 0.03, h * 0.14, 0);
  chassisGroup.add(headlight, taillight);

  // Vehicle-specific silhouette
  if (spec.id === 'jeep' || spec.id === 'monster') {
    const hoodGeo = new THREE.BoxGeometry(w * 0.38, h * 0.45, depth * 0.94);
    const hood = new THREE.Mesh(hoodGeo, paintMat);
    hood.position.set(w * 0.28, h * 0.5, 0);
    chassisGroup.add(hood);

    const cabGeo = new THREE.BoxGeometry(w * 0.46, h * 0.85, depth * 0.88);
    const cab = new THREE.Mesh(cabGeo, darkMat);
    cab.position.set(-w * 0.1, h * 0.85, 0);
    chassisGroup.add(cab);

    const roofGeo = new THREE.BoxGeometry(w * 0.48, 0.1, depth * 0.92);
    const roof = new THREE.Mesh(roofGeo, paintMat);
    roof.position.set(-w * 0.1, h * 1.28, 0);
    chassisGroup.add(roof);
  } else if (spec.id === 'buggy') {
    const noseGeo = new THREE.BoxGeometry(w * 0.48, h * 0.45, depth * 0.72);
    const nose = new THREE.Mesh(noseGeo, paintMat);
    nose.position.set(w * 0.24, h * 0.35, 0);
    nose.rotation.z = -0.2;
    chassisGroup.add(nose);

    const cageMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.6, roughness: 0.3 });
    const barGeo = new THREE.CylinderGeometry(0.05, 0.05, w * 0.52, 8);
    barGeo.rotateZ(Math.PI / 2);
    const topBar = new THREE.Mesh(barGeo, cageMat);
    topBar.position.set(-0.08, h * 1.35, 0);
    chassisGroup.add(topBar);
  } else {
    // Rally GT sleek canopy
    const cabinGeo = new THREE.BoxGeometry(w * 0.48, h * 0.72, depth * 0.84);
    const cabin = new THREE.Mesh(cabinGeo, glassMat);
    cabin.position.set(-w * 0.04, h * 0.72, 0);
    chassisGroup.add(cabin);

    const roofGeo = new THREE.BoxGeometry(w * 0.34, 0.09, depth * 0.84);
    const roof = new THREE.Mesh(roofGeo, paintMat);
    roof.position.set(-w * 0.08, h * 1.08, 0);
    chassisGroup.add(roof);
  }

  // Driver Character (visible in cockpit!)
  const driverHead = new THREE.Group();
  driverHead.position.set(-w * 0.08, h * 0.72, 0.12);

  const torsoGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.4, 10);
  const torso = new THREE.Mesh(
    torsoGeo,
    new THREE.MeshStandardMaterial({ color: isRival ? 0x334155 : 0x1d4ed8, roughness: 0.6 })
  );
  torso.position.set(0, -0.1, 0);
  driverHead.add(torso);

  const helmetGeo = new THREE.SphereGeometry(0.24, 16, 14);
  const helmet = new THREE.Mesh(
    helmetGeo,
    new THREE.MeshStandardMaterial({
      color: isRival ? 0xef4444 : 0xf8fafc,
      roughness: 0.25,
      metalness: 0.2,
    })
  );
  helmet.position.set(0, 0.24, 0);
  driverHead.add(helmet);

  const visorGeo = new THREE.BoxGeometry(0.22, 0.13, 0.32);
  const visor = new THREE.Mesh(
    visorGeo,
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.9 })
  );
  visor.position.set(0.14, 0.25, 0);
  driverHead.add(visor);
  chassisGroup.add(driverHead);

  // Exhaust Pipe
  const pipeGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.45, 10);
  pipeGeo.rotateZ(Math.PI / 2 - 0.18);
  const pipe = new THREE.Mesh(pipeGeo, darkMat);
  pipe.position.set(-w * 0.56, -h * 0.15, 0.26);
  chassisGroup.add(pipe);

  // Accessory: Roll Cage
  if (accessories.includes('rollcage')) {
    const cageMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.8,
      roughness: 0.25,
    });
    const postGeo = new THREE.CylinderGeometry(0.045, 0.045, h * 1.15, 8);
    const frontPost = new THREE.Mesh(postGeo, cageMat);
    frontPost.position.set(w * 0.18, h * 0.8, 0.46);
    frontPost.rotation.z = 0.25;
    const rearPost = new THREE.Mesh(postGeo, cageMat);
    rearPost.position.set(-w * 0.34, h * 0.8, 0.46);
    rearPost.rotation.z = -0.2;
    const topStrutGeo = new THREE.CylinderGeometry(0.045, 0.045, w * 0.56, 8);
    topStrutGeo.rotateZ(Math.PI / 2);
    const topStrut = new THREE.Mesh(topStrutGeo, cageMat);
    topStrut.position.set(-w * 0.08, h * 1.36, 0.46);
    chassisGroup.add(frontPost, rearPost, topStrut);
  }

  // Accessory: Spoiler
  if (accessories.includes('spoiler')) {
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.6 });
    const pylonGeo = new THREE.BoxGeometry(0.09, 0.38, 0.12);
    const pylon = new THREE.Mesh(pylonGeo, wingMat);
    pylon.position.set(-w * 0.42, h * 0.68, 0);
    const bladeGeo = new THREE.BoxGeometry(0.46, 0.07, depth * 1.06);
    const blade = new THREE.Mesh(bladeGeo, paintMat);
    blade.position.set(-w * 0.46, h * 0.88, 0);
    blade.rotation.z = 0.16;
    chassisGroup.add(pylon, blade);
  }

  // Accessory / Nitro Exhaust Flame
  const flameGeo = new THREE.ConeGeometry(0.14, 0.72, 10);
  flameGeo.rotateZ(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: accessories.includes('exhaust_flame') ? 0x38bdf8 : 0xfb923c,
    transparent: true,
    opacity: 0.9,
  });
  const flameMesh = new THREE.Mesh(flameGeo, flameMat);
  flameMesh.position.set(-w * 0.86, -h * 0.12, 0.26);
  flameMesh.visible = false;
  chassisGroup.add(flameMesh);

  // Accessory: Neon Underglow
  let underglowLight: THREE.Mesh | null = null;
  if (accessories.includes('neon_glow')) {
    const glowGeo = new THREE.BoxGeometry(w * 0.84, 0.06, depth * 0.92);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    underglowLight = new THREE.Mesh(glowGeo, glowMat);
    underglowLight.position.set(0, -h * 0.52, 0);
    chassisGroup.add(underglowLight);
  }

  const frontWheel = makeWheelMesh(spec.wheelRadius, isRival ? '#ef4444' : bodyColor);
  const rearWheel = makeWheelMesh(spec.wheelRadius, isRival ? '#ef4444' : bodyColor);

  return {
    chassisGroup,
    driverHead,
    frontWheel,
    rearWheel,
    flameMesh,
    underglowLight,
  };
}
