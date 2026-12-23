import type { NeighborhoodData, OsmBuilding, OsmRoad } from '../types/project';

const EARTH_RADIUS_M = 6378137;
const DEG_TO_RAD = Math.PI / 180;

/**
 * Convert GPS (lat, lon) to local metric [x, z] coordinates centered on (originLat, originLon).
 * +X = East, -Z = North (matching Three.js right-handed coordinate system where +Z points South).
 */
export function latLonToMeters(
  lat: number,
  lon: number,
  originLat: number,
  originLon: number,
): [number, number] {
  const cosLat = Math.cos(originLat * DEG_TO_RAD);
  const x = (lon - originLon) * DEG_TO_RAD * EARTH_RADIUS_M * cosLat;
  const z = -(lat - originLat) * DEG_TO_RAD * EARTH_RADIUS_M;
  return [x || 0, z || 0];
}

export function metersToLatLon(
  x: number,
  z: number,
  originLat: number,
  originLon: number,
): [number, number] {
  const cosLat = Math.cos(originLat * DEG_TO_RAD);
  const lon = originLon + x / (DEG_TO_RAD * EARTH_RADIUS_M * cosLat);
  const lat = originLat - z / (DEG_TO_RAD * EARTH_RADIUS_M);
  return [lat, lon];
}

/**
 * Convert GPS (lat, lon) to Web Mercator XYZ tile indices at zoom level `z`.
 */
export function latLonToTile(
  lat: number,
  lon: number,
  zoom: number,
): { x: number; y: number; z: number } {
  const n = Math.pow(2, zoom);
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = lat * DEG_TO_RAD;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );
  return { x, y, z: zoom };
}

/**
 * Convert Web Mercator XYZ tile to GPS bounding box [northLat, westLon, southLat, eastLon].
 */
export function tileToLatLonBounds(
  tx: number,
  ty: number,
  zoom: number,
): { north: number; west: number; south: number; east: number } {
  const n = Math.pow(2, zoom);
  const west = (tx / n) * 360 - 180;
  const east = ((tx + 1) / n) * 360 - 180;
  const north =
    Math.atan(Math.sinh(Math.PI * (1 - (2 * ty) / n))) / DEG_TO_RAD;
  const south =
    Math.atan(Math.sinh(Math.PI * (1 - (2 * (ty + 1)) / n))) / DEG_TO_RAD;
  return { north, west, south, east };
}

export function tileToMetersRect(
  tx: number,
  ty: number,
  zoom: number,
  originLat: number,
  originLon: number,
): { minX: number; maxX: number; minZ: number; maxZ: number; width: number; depth: number } {
  const { north, west, south, east } = tileToLatLonBounds(tx, ty, zoom);
  const [minX, minZ] = latLonToMeters(north, west, originLat, originLon);
  const [maxX, maxZ] = latLonToMeters(south, east, originLat, originLon);
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    width: maxX - minX,
    depth: maxZ - minZ,
  };
}

/**
 * Exclude OSM buildings inside La Marque's cleared ~70m x 70m plot around origin.
 */
export function isInsideSitePlot(
  points: [number, number][],
  halfWidth = 36,
  halfDepth = 36,
): boolean {
  if (points.length === 0) return false;
  let cx = 0;
  let cz = 0;
  for (const [px, pz] of points) {
    cx += px;
    cz += pz;
  }
  cx /= points.length;
  cz /= points.length;
  if (Math.abs(cx) <= halfWidth && Math.abs(cz) <= halfDepth) {
    return true;
  }
  // Also exclude if any vertex falls deep inside the central tower pad
  return points.some(([px, pz]) => Math.abs(px) <= 28 && Math.abs(pz) <= 28);
}

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  tags?: Record<string, string>;
}

export interface OverpassResponse {
  elements?: OverpassElement[];
}

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function roadWidthFromHighway(highway: string, name?: string): { width: number; isBrts: boolean } {
  const lowerName = (name ?? '').toLowerCase();
  if (lowerName.includes('ambli') || lowerName.includes('brts') || highway === 'trunk' || highway === 'primary') {
    return { width: 28, isBrts: lowerName.includes('ambli') || lowerName.includes('brts') || highway === 'primary' };
  }
  if (highway === 'secondary') return { width: 16, isBrts: false };
  if (highway === 'tertiary') return { width: 12, isBrts: false };
  if (highway === 'residential' || highway === 'unclassified') return { width: 9, isBrts: false };
  if (highway === 'service') return { width: 6, isBrts: false };
  return { width: 8, isBrts: false };
}

/**
 * Parse raw OpenStreetMap Overpass JSON into metric buildings, roads, trees, and streetlamps.
 */
export function parseOsmOverpassData(
  data: OverpassResponse,
  originLat: number,
  originLon: number,
  source: 'overpass' | 'cache' = 'overpass',
): NeighborhoodData {
  const elements = data.elements ?? [];
  const nodeMap = new Map<number, [number, number]>();

  for (const el of elements) {
    if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
      nodeMap.set(el.id, latLonToMeters(el.lat, el.lon, originLat, originLon));
    }
  }

  const buildings: OsmBuilding[] = [];
  const roads: OsmRoad[] = [];
  const trees: [number, number][] = [];
  const streetLamps: [number, number][] = [];

  for (const el of elements) {
    if (el.type !== 'way' || !el.nodes || !el.tags) continue;

    const coords: [number, number][] = [];
    for (const nodeId of el.nodes) {
      const pt = nodeMap.get(nodeId);
      if (pt) coords.push(pt);
    }

    if (el.tags.building && coords.length >= 3) {
      // Remove duplicate closing node if present
      const footprint =
        coords.length > 3 &&
        coords[0][0] === coords[coords.length - 1][0] &&
        coords[0][1] === coords[coords.length - 1][1]
          ? coords.slice(0, -1)
          : coords;

      if (footprint.length < 3) continue;
      if (isInsideSitePlot(footprint)) continue;

      const parsedLevels = Number(el.tags['building:levels']);
      const parsedHeight = Number(el.tags.height?.replace(/[^0-9.]/g, ''));
      const seed = deterministicHash(String(el.id));

      let levels = Number.isFinite(parsedLevels) && parsedLevels > 0 ? parsedLevels : 0;
      if (!levels) {
        const bType = el.tags.building;
        if (bType === 'apartments' || bType === 'commercial' || bType === 'office') {
          levels = 6 + Math.floor(seed * 9);
        } else if (bType === 'house' || bType === 'residential') {
          levels = 2 + Math.floor(seed * 4);
        } else {
          levels = 3 + Math.floor(seed * 6);
        }
      }
      const height =
        Number.isFinite(parsedHeight) && parsedHeight > 2 ? parsedHeight : levels * 3.2;

      const kind: OsmBuilding['kind'] =
        el.tags.building === 'commercial' || el.tags.building === 'office'
          ? 'commercial'
          : el.tags.amenity
            ? 'amenity'
            : 'residential';

      buildings.push({
        id: `b-${el.id}`,
        footprint,
        height,
        levels,
        name: el.tags.name,
        kind,
      });
    } else if (el.tags.highway && coords.length >= 2) {
      const highway = el.tags.highway;
      if (highway === 'footway' || highway === 'path' || highway === 'cycleway') continue;
      const { width, isBrts } = roadWidthFromHighway(highway, el.tags.name);
      roads.push({
        id: `r-${el.id}`,
        points: coords,
        width,
        name: el.tags.name,
        isBrts,
      });

      // Sample streetlamps and roadside trees along major roads
      for (let i = 0; i < coords.length - 1; i++) {
        const [x1, z1] = coords[i];
        const [x2, z2] = coords[i + 1];
        const segLen = Math.hypot(x2 - x1, z2 - z1);
        if (segLen < 8) continue;
        const nx = -(z2 - z1) / segLen;
        const nz = (x2 - x1) / segLen;
        const steps = Math.max(1, Math.floor(segLen / 34));
        for (let s = 0; s < steps; s++) {
          const t = (s + 0.5) / steps;
          const mx = x1 + (x2 - x1) * t;
          const mz = z1 + (z2 - z1) * t;
          if (Math.abs(mx) < 38 && Math.abs(mz) < 38) continue;
          const offset = width * 0.5 + 2.4;
          streetLamps.push([mx + nx * offset, mz + nz * offset]);
          if ((i + s) % 2 === 0) {
            trees.push([mx - nx * (offset + 1.5), mz - nz * (offset + 1.5)]);
          }
        }
      }
    }
  }

  return { source, buildings, roads, trees, streetLamps };
}

function makeRectFootprint(cx: number, cz: number, w: number, d: number, angleRad = 0): [number, number][] {
  const hw = w / 2;
  const hd = d / 2;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const corners: [number, number][] = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  return corners.map(([lx, lz]) => [cx + lx * cos - lz * sin, cz + lx * sin + lz * cos]);
}

/**
 * Clean procedural Ahmedabad–Ambli fallback neighborhood matching the real site layout:
 * - 40m Ambli BRTS Road running E-W just South of the plot (+Z ≈ 52m)
 * - 12m TPS Road running N-S on the East edge (+X ≈ 48m)
 * - Billionaires St / Corporate Park East, Jayantilal Park & Surya Emerald South,
 *   Belvista & Parshwa Luxuria North-West.
 */
export function buildAmbliFallbackNeighborhood(): NeighborhoodData {
  const roads: OsmRoad[] = [
    {
      id: 'ambli-brts',
      name: 'Iscon–Ambli BRTS Road',
      width: 32,
      isBrts: true,
      points: [
        [-750, 115],
        [-350, 82],
        [0, 56],
        [360, 85],
        [750, 125],
      ],
    },
    {
      id: 'tps-12m-east',
      name: '12m TPS Road',
      width: 12,
      points: [
        [46, 58],
        [52, -160],
        [60, -450],
      ],
    },
    {
      id: 'billionaires-st',
      name: 'Billionaires Street',
      width: 18,
      points: [
        [240, -650],
        [210, -240],
        [185, 72],
        [160, 460],
      ],
    },
    {
      id: 'skydeck-select-rd',
      name: 'Skydeck Select Road',
      width: 14,
      points: [
        [-225, 72],
        [-260, 320],
        [-290, 560],
      ],
    },
    {
      id: 'mumatpura-rd',
      name: 'Mumatpura Road',
      width: 12,
      points: [
        [-240, 180],
        [0, 210],
        [170, 225],
        [420, 240],
      ],
    },
    {
      id: 'ashok-vatika-lane',
      name: 'Ashok Vatika Lane',
      width: 10,
      points: [
        [-600, -140],
        [-190, -110],
        [52, -95],
        [210, -105],
        [580, -120],
      ],
    },
  ];

  const blocks: Array<{
    cx: number;
    cz: number;
    w: number;
    d: number;
    h: number;
    angle?: number;
    kind: OsmBuilding['kind'];
    name?: string;
  }> = [
    // Navratna Corporate Park (East across TPS road)
    { cx: 118, cz: -10, w: 42, d: 34, h: 38, angle: -0.08, kind: 'commercial', name: 'Navratna Corporate Park A' },
    { cx: 126, cz: -58, w: 36, d: 28, h: 34, angle: -0.08, kind: 'commercial', name: 'Navratna Corporate Park B' },
    { cx: 285, cz: -25, w: 44, d: 30, h: 30, angle: 0.05, kind: 'commercial' },
    { cx: 340, cz: -75, w: 38, d: 32, h: 24, angle: 0.05, kind: 'commercial' },
    // South of Ambli BRTS Road (Jayantilal Park, Surya Emerald, ONE49 Amaya)
    { cx: -120, cz: 155, w: 34, d: 26, h: 42, angle: 0.06, kind: 'residential', name: 'ONE49 Amaya Properties' },
    { cx: -170, cz: 165, w: 30, d: 26, h: 36, angle: 0.06, kind: 'residential' },
    { cx: 95, cz: 155, w: 32, d: 28, h: 22, angle: -0.06, kind: 'residential', name: 'Jayantilal Park' },
    { cx: 235, cz: 175, w: 34, d: 28, h: 48, angle: -0.08, kind: 'residential', name: 'Surya Emerald' },
    { cx: 285, cz: 190, w: 32, d: 26, h: 44, angle: -0.08, kind: 'residential' },
    { cx: 15, cz: 310, w: 38, d: 24, h: 34, angle: 0.04, kind: 'residential' },
    { cx: 90, cz: 320, w: 36, d: 24, h: 38, angle: 0.04, kind: 'residential' },
    { cx: -155, cz: 335, w: 34, d: 26, h: 28, angle: 0.1, kind: 'residential', name: 'Pushpak Platinum' },
    { cx: 295, cz: 345, w: 40, d: 28, h: 32, angle: -0.05, kind: 'residential', name: 'Sankalp Grace 2' },
    // North & West (Belvista, Parshwa Luxuria, Ashok Vatika villas & towers)
    { cx: -165, cz: -55, w: 32, d: 24, h: 28, angle: 0.08, kind: 'residential' },
    { cx: -255, cz: -95, w: 38, d: 26, h: 44, angle: 0.1, kind: 'residential', name: 'Belvista Apartments' },
    { cx: -315, cz: -85, w: 34, d: 24, h: 40, angle: 0.1, kind: 'residential' },
    { cx: -75, cz: -235, w: 40, d: 28, h: 52, angle: 0.04, kind: 'residential', name: 'Parshwa Luxuria' },
    { cx: -140, cz: -245, w: 36, d: 26, h: 48, angle: 0.04, kind: 'residential' },
    { cx: 115, cz: -195, w: 30, d: 24, h: 26, angle: -0.05, kind: 'commercial', name: 'Swati Atrium' },
    { cx: 145, cz: -265, w: 34, d: 26, h: 36, angle: -0.05, kind: 'residential' },
    { cx: 310, cz: -195, w: 36, d: 28, h: 32, angle: 0.03, kind: 'residential' },
    { cx: 410, cz: 155, w: 34, d: 26, h: 28, angle: -0.08, kind: 'commercial' },
    { cx: 480, cz: -65, w: 38, d: 30, h: 40, angle: 0.04, kind: 'residential' },
    { cx: -430, cz: 195, w: 36, d: 26, h: 32, angle: 0.12, kind: 'residential' },
    { cx: -460, cz: -210, w: 40, d: 28, h: 36, angle: 0.06, kind: 'residential' },
    { cx: 40, cz: -385, w: 42, d: 28, h: 44, angle: 0.02, kind: 'residential' },
    { cx: -210, cz: -400, w: 38, d: 28, h: 38, angle: -0.04, kind: 'residential' },
    { cx: 280, cz: -380, w: 36, d: 28, h: 42, angle: 0.06, kind: 'residential' },
    // Low-rise surrounding villas for authentic Ahmedabad urban grain
    ...Array.from({ length: 24 }, (_, idx) => {
      const ang = (idx / 24) * Math.PI * 2;
      const dist = 260 + (idx % 4) * 95;
      const cx = Math.cos(ang) * dist;
      const cz = Math.sin(ang) * dist;
      return {
        cx,
        cz,
        w: 18 + (idx % 3) * 6,
        d: 16 + ((idx + 1) % 3) * 5,
        h: 10 + (idx % 5) * 4.5,
        angle: ang * 0.25,
        kind: (idx % 3 === 0 ? 'commercial' : 'residential') as OsmBuilding['kind'],
      };
    }),
  ];

  const buildings: OsmBuilding[] = blocks
    .filter((b) => !(Math.abs(b.cx) < 42 && Math.abs(b.cz) < 42))
    .map((b, i) => ({
      id: `fallback-b-${i}`,
      footprint: makeRectFootprint(b.cx, b.cz, b.w, b.d, b.angle ?? 0),
      height: b.h,
      levels: Math.max(2, Math.round(b.h / 3.2)),
      name: b.name,
      kind: b.kind,
    }));

  const trees: [number, number][] = [];
  const streetLamps: [number, number][] = [];

  for (const road of roads) {
    for (let i = 0; i < road.points.length - 1; i++) {
      const [x1, z1] = road.points[i];
      const [x2, z2] = road.points[i + 1];
      const segLen = Math.hypot(x2 - x1, z2 - z1);
      const nx = -(z2 - z1) / segLen;
      const nz = (x2 - x1) / segLen;
      const count = Math.max(2, Math.floor(segLen / 38));
      for (let s = 0; s < count; s++) {
        const t = (s + 0.5) / count;
        const mx = x1 + (x2 - x1) * t;
        const mz = z1 + (z2 - z1) * t;
        if (Math.abs(mx) < 38 && Math.abs(mz) < 38) continue;
        const side = road.width * 0.5 + 2.6;
        streetLamps.push([mx + nx * side, mz + nz * side]);
        if (road.isBrts) {
          streetLamps.push([mx - nx * side, mz - nz * side]);
        }
        trees.push([mx - nx * (side + 2.0), mz - nz * (side + 2.0)]);
        if (s % 2 === 0) {
          trees.push([mx + nx * (side + 2.2), mz + nz * (side + 2.2)]);
        }
      }
    }
  }

  return { source: 'fallback', buildings, roads, trees, streetLamps };
}
