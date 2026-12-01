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
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 50);
    camera.position.set(3.2, 2.0, 5.4);
    camera.lookAt(0, 0.35, 0);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x1e293b, 1.3));
    const dir = new THREE.DirectionalLight(0xfffbeb, 1.4);
    dir.position.set(5, 8, 6);
    scene.add(dir);

    // Turntable platform
    const turntable = new THREE.Group();
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 2.7, 0.22, 32),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.4 })
    );
    pad.position.y = -vehicle.wheelOffsetY - vehicle.wheelRadius - 0.12;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.52, 0.045, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = pad.position.y + 0.11;
    turntable.add(pad, ring);

    const rig = createVehicleVisualRig(vehicle, paintColor, accessories, false);
    const halfWB = vehicle.wheelBase * 0.5;
    rig.frontWheel.position.set(halfWB, -vehicle.wheelOffsetY, 0);
    rig.rearWheel.position.set(-halfWB, -vehicle.wheelOffsetY, 0);
    turntable.add(rig.chassisGroup, rig.frontWheel, rig.rearWheel);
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
      turntable.rotation.y = t * 0.00055;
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
