import * as THREE from 'three';
import type { NeighborhoodData } from '../types/project';
import {
  buildAmbliFallbackNeighborhood,
  latLonToTile,
  parseOsmOverpassData,
  tileToMetersRect,
  type OverpassResponse,
} from '../utils/geo';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const ESRI_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile';

export async function fetchNeighborhoodData(
  lat: number,
  lon: number,
): Promise<NeighborhoodData> {
  const cacheKey = `lamarque_osm_v1_${lat.toFixed(4)}_${lon.toFixed(4)}`;

  try {
    const cachedRaw = localStorage.getItem(cacheKey);
    if (cachedRaw) {
      const parsedJson = JSON.parse(cachedRaw) as OverpassResponse;
      const parsed = parseOsmOverpassData(parsedJson, lat, lon, 'cache');
      if (parsed.buildings.length >= 6 && parsed.roads.length >= 2) {
        return parsed;
      }
    }
  } catch {
    // Ignore localStorage parse errors
  }

  const query = `[out:json][timeout:12];
(
  way["building"](around:700,${lat},${lon});
  way["highway"](around:700,${lat},${lon});
);
(._;>;);
out body;`;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`Overpass HTTP ${res.status}`);
    }
    const json = (await res.json()) as OverpassResponse;
    const parsed = parseOsmOverpassData(json, lat, lon, 'overpass');

    if (parsed.buildings.length >= 6 && parsed.roads.length >= 2) {
      try {
        localStorage.setItem(cacheKey, JSON.stringify(json));
      } catch {
        // Storage quota full — safe to ignore
      }
      return parsed;
    }
  } catch {
    window.clearTimeout(timer);
  }

  // Reliable procedural Ahmedabad–Ambli fallback if Overpass is offline/rate-limited
  return buildAmbliFallbackNeighborhood();
}

/**
 * Creates a 2km x 2km ground texture centered on (lat, lon) using a two-stage
 * Esri World Imagery XYZ stitch (fast zoom-15 base + razor-sharp zoom-17 central grid)
 * over a warm organic urban parcel backdrop.
 */
export function createSatelliteGroundTexture(
  lat: number,
  lon: number,
  maxAnisotropy: number,
  onTileUpdated?: () => void,
): THREE.CanvasTexture {
  const size = 2048;
  const worldSpanM = 2000; // 2km x 2km (-1000m .. +1000m)
  const halfSpan = worldSpanM / 2;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm organic Ahmedabad-Ambli green/earth base
  ctx.fillStyle = '#363d2f';
  ctx.fillRect(0, 0, size, size);

  const rng = (seed: number) => {
    const x = Math.sin(seed * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };

  for (let i = 0; i < 360; i++) {
    const px = rng(i + 1) * size;
    const py = rng(i + 301) * size;
    const w = 22 + rng(i + 601) * 72;
    const h = 22 + rng(i + 901) * 72;
    const tone = rng(i + 1201);
    ctx.fillStyle =
      tone < 0.35
        ? '#3f4835'
        : tone < 0.65
          ? '#4b493f'
          : tone < 0.85
            ? '#303b2c'
            : '#524c41';
    ctx.fillRect(px, py, w, h);
  }

  for (let i = 0; i < 480; i++) {
    const cx = rng(i + 1500) * size;
    const cy = rng(i + 2000) * size;
    const r = 4 + rng(i + 2500) * 15;
    ctx.fillStyle = rng(i + 3000) > 0.5 ? 'rgba(46, 66, 38, 0.72)' : 'rgba(60, 82, 46, 0.68)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  // Track which regions have already received a crisp zoom-17 tile so zoom-15 never overwrites them
  const hiResDrawn = new Set<string>();

  const loadTileGrid = (zoom: number, gridRadius: number, isBaseLayer: boolean) => {
    const centerTile = latLonToTile(lat, lon, zoom);
    for (let dy = -gridRadius; dy <= gridRadius; dy++) {
      for (let dx = -gridRadius; dx <= gridRadius; dx++) {
        const tx = centerTile.x + dx;
        const ty = centerTile.y + dy;
        const rect = tileToMetersRect(tx, ty, zoom, lat, lon);

        if (
          rect.maxX < -halfSpan ||
          rect.minX > halfSpan ||
          rect.maxZ < -halfSpan ||
          rect.minZ > halfSpan
        ) {
          continue;
        }

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const pxX = ((rect.minX + halfSpan) / worldSpanM) * size;
          const pxY = ((rect.minZ + halfSpan) / worldSpanM) * size;
          const pxW = (rect.width / worldSpanM) * size;
          const pxH = (rect.depth / worldSpanM) * size;

          if (isBaseLayer) {
            // Only draw base layer tiles where hi-res tiles haven't painted yet
            if (hiResDrawn.size === 0) {
              ctx.drawImage(img, pxX, pxY, pxW + 1, pxH + 1);
            } else {
              // Draw base layer behind already-painted canvas pixels using destination-over
              ctx.save();
              ctx.globalCompositeOperation = 'destination-over';
              ctx.drawImage(img, pxX, pxY, pxW + 1, pxH + 1);
              ctx.restore();
            }
          } else {
            hiResDrawn.add(`${tx}_${ty}`);
            ctx.drawImage(img, pxX, pxY, pxW + 1, pxH + 1);
          }

          texture.needsUpdate = true;
          onTileUpdated?.();
        };
        img.onerror = () => {
          // Keep procedural base silently
        };
        img.src = `${ESRI_TILE_URL}/${zoom}/${ty}/${tx}`;
      }
    }
  };

  // Stage 1: Fast zoom-15 full coverage (~9 tiles)
  loadTileGrid(15, 2, true);
  // Stage 2: High-res zoom-17 central neighborhood (7x7 = 49 crisp tiles around La Marque)
  loadTileGrid(17, 3, false);

  return texture;
}
