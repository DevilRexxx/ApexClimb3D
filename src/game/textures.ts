import * as THREE from 'three';
import type { BiomeSpec } from '../types';

export function createDirtTexture(biome: BiomeSpec): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = biome.dirtColor;
  ctx.fillRect(0, 0, 512, 512);

  if (biome.id === 'neon_city') {
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.2)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(168, 85, 247, 0.14)';
    for (let i = 0; i < 16; i++) {
      ctx.fillRect((i * 97) % 480, (i * 131) % 480, 28, 28);
    }
  } else {
    // Subtle horizontal geological bands
    for (let y = 0; y < 512; y += 64) {
      ctx.fillStyle = y % 128 === 0 ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(0, y, 512, 26);
    }

    // Crisp angular rocks/stones (HCR signature subsoil look)
    for (let i = 0; i < 65; i++) {
      const cx = ((i * 157 + 23) % 490) + 11;
      const cy = ((i * 211 + 41) % 490) + 11;
      const size = 6 + (i % 10);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((i * 0.9) % Math.PI);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.moveTo(-size, -size * 0.4);
      ctx.lineTo(0, -size * 0.85);
      ctx.lineTo(size * 0.95, -size * 0.2);
      ctx.lineTo(size * 0.6, size * 0.75);
      ctx.lineTo(-size * 0.7, size * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Fine speckle grain
    for (let i = 0; i < 240; i++) {
      const gx = (i * 83) % 512;
      const gy = (i * 149) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(gx, gy, 3, 2);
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
    ctx.fillRect(0, 12, 256, 104);
    ctx.fillStyle = '#00f0ff';
    ctx.fillRect(0, 0, 256, 8);
    ctx.fillRect(0, 120, 256, 8);
    ctx.fillStyle = '#facc15';
    for (let x = 0; x < 256; x += 48) {
      ctx.fillRect(x, 60, 26, 7);
    }
  } else {
    // Dirt road track down the center of the grass/snow/sand!
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, 26, 256, 76);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, 44, 256, 40);
    for (let i = 0; i < 90; i++) {
      const gx = (i * 47) % 256;
      const gy = (i * 89) % 128;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(gx, gy, 6, 2);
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
  grad.addColorStop(0.66, biome.skyBottom);
  grad.addColorStop(1, biome.fogColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 8, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSunGlowTexture(isNight: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  if (isNight) {
    grad.addColorStop(0, 'rgba(240, 249, 255, 1)');
    grad.addColorStop(0.32, 'rgba(186, 230, 253, 0.85)');
    grad.addColorStop(0.6, 'rgba(56, 189, 248, 0.22)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  } else {
    grad.addColorStop(0, 'rgba(255, 252, 220, 1)');
    grad.addColorStop(0.32, 'rgba(254, 240, 138, 0.92)');
    grad.addColorStop(0.62, 'rgba(253, 224, 71, 0.25)');
    grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
