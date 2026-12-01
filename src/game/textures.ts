import * as THREE from 'three';
import type { BiomeSpec } from '../types';

export function createDirtTexture(biome: BiomeSpec): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = biome.dirtColor;
  ctx.fillRect(0, 0, 256, 256);

  if (biome.id === 'neon_city') {
    // Cyber grid wall
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  } else {
    // Layered geological strata bands
    for (let y = 0; y < 256; y += 28) {
      ctx.fillStyle = y % 56 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, y, 256, 12);
    }
    // Embedded pebbles & rocks
    for (let i = 0; i < 90; i++) {
      const rx = (i * 73) % 256;
      const ry = (i * 137) % 256;
      const r = 3 + (i % 7);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.09)';
      ctx.beginPath();
      ctx.ellipse(rx, ry, r * 1.3, r * 0.85, (i % 5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSurfaceTexture(biome: BiomeSpec): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = biome.surfaceColor;
  ctx.fillRect(0, 0, 256, 128);

  if (biome.id === 'neon_city') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 14, 256, 100);
    ctx.fillStyle = '#00f0ff';
    ctx.fillRect(0, 0, 256, 8);
    ctx.fillRect(0, 120, 256, 8);
    ctx.fillStyle = '#facc15';
    for (let x = 0; x < 256; x += 48) {
      ctx.fillRect(x, 60, 26, 7);
    }
  } else {
    // Tire track subtle ruts + turf detail
    ctx.fillStyle = 'rgba(0,0,0,0.09)';
    ctx.fillRect(0, 32, 256, 16);
    ctx.fillRect(0, 80, 256, 16);
    for (let i = 0; i < 120; i++) {
      const gx = (i * 47) % 256;
      const gy = (i * 89) % 128;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(gx, gy, 5, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyTexture(biome: BiomeSpec): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, biome.skyTop);
  grad.addColorStop(0.68, biome.skyBottom);
  grad.addColorStop(1, biome.fogColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 8, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
