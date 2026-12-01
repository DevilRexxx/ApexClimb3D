import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { AccessoryId, VehicleSpec } from '../types';
import { createVehicleVisualRig } from '../game/vehicleFactory3D';

interface GaragePreview3DProps {
  vehicle: VehicleSpec;
  paintColor: string;
  accessories: AccessoryId[];
}

export function GaragePreview3D({ vehicle, paintColor, accessories }: GaragePreview3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const width = host.clientWidth || 320;
    const height = host.clientHeight || 200;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      host.innerHTML =
        '<div style="height:100%;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:13px;">3D Preview ready on Race</div>';
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.5, 50);
    camera.position.set(2.8, 1.45, 5.2);
    camera.lookAt(0, 0.1, 0);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x1e293b, 1.45));
    const dir = new THREE.DirectionalLight(0xfffbeb, 1.5);
    dir.position.set(5, 8, 6);
    scene.add(dir);

    const turntable = new THREE.Group();
    const floorY = -vehicle.wheelOffsetY - vehicle.wheelRadius;
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.55, 0.18, 36),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.35 })
    );
    pad.position.y = floorY - 0.1;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.36, 0.045, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = pad.position.y + 0.09;
    turntable.add(pad, ring);

    const rig = createVehicleVisualRig(vehicle, paintColor, accessories, false);
    const halfWB = vehicle.wheelBase * 0.5;
    rig.frontWheel.position.set(halfWB, -vehicle.wheelOffsetY, 0);
    rig.rearWheel.position.set(-halfWB, -vehicle.wheelOffsetY, 0);
    rig.frontStrut.position.set(halfWB, -vehicle.wheelOffsetY * 0.5, 0.36);
    rig.frontStrut.scale.set(1, vehicle.wheelOffsetY, 1);
    rig.rearStrut.position.set(-halfWB, -vehicle.wheelOffsetY * 0.5, 0.36);
    rig.rearStrut.scale.set(1, vehicle.wheelOffsetY, 1);

    turntable.add(rig.chassisGroup, rig.frontWheel, rig.rearWheel, rig.frontStrut, rig.rearStrut);
    scene.add(turntable);

    const ro = new ResizeObserver(() => {
      const w = host.clientWidth || 320;
      const h = host.clientHeight || 200;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(host);

    let raf = 0;
    const animate = (t: number) => {
      raf = requestAnimationFrame(animate);
      // Gentle showcase sweep between hero 3/4 side-front angles (never backward!)
      turntable.rotation.y = Math.sin(t * 0.00075) * 0.55 - 0.25;
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
    };
  }, [vehicle, paintColor, accessories]);

  return <div ref={hostRef} className="garage-3d-canvas" />;
}
