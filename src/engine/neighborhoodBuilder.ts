import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { NeighborhoodData, OsmRoad } from '../types/project';
import type { ProceduralTextureSet } from './proceduralTextures';

export interface NeighborhoodSceneHandles {
  group: THREE.Group;
  updateAtmosphere: (nightFactor: number, lampIntensity: number, roadWetness?: number) => void;
  updateAnimation: (elapsedS: number) => void;
  updateGroundTexture: (tex: THREE.Texture) => void;
  dispose: () => void;
}

/**
 * Injects a subtle organic wind-sway vertex displacement into MeshStandardMaterial
 * so instanced botanical tree canopies breathe naturally in the breeze.
 */
export function applyWindSwayShader(
  mat: THREE.MeshStandardMaterial,
  timeUniform: { value: number },
  amplitude = 0.085,
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = timeUniform;
    shader.vertexShader =
      `uniform float uWindTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float swayWeight = max(0.0, (position.y - 2.6) * 0.35);
         float phase = position.x * 0.65 + position.z * 0.55;
         transformed.x += sin(uWindTime * 1.45 + phase) * ${amplitude.toFixed(3)} * swayWeight;
         transformed.z += cos(uWindTime * 1.15 + phase * 1.2) * ${(amplitude * 0.72).toFixed(3)} * swayWeight;`,
      );
  };
  mat.customProgramCacheKey = () => `wind_sway_${amplitude.toFixed(3)}`;
}

const safeNonIndexed = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  const res = g.index ? g.toNonIndexed() : g;
  if (g.index) g.dispose();
  return res;
};

/**
 * Builds an extruded building with a subtle recessed architectural parapet / rooftop crown
 * so neighboring blocks look like real urban architecture instead of bare toy cubes.
 */
function buildExtrudedBuildingGeometry(
  footprint: [number, number][],
  height: number,
): THREE.BufferGeometry | null {
  if (footprint.length < 3) return null;
  const shape = new THREE.Shape();
  shape.moveTo(footprint[0][0], -footprint[0][1]);
  for (let i = 1; i < footprint.length; i++) {
    shape.lineTo(footprint[i][0], -footprint[i][1]);
  }
  shape.closePath();

  const mainH = height >= 20 ? height - 1.8 : height;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: mainH,
    bevelEnabled: false,
    steps: 1,
  });
  geo.rotateX(-Math.PI / 2);

  // Normalize UVs so side faces tile floor windows cleanly
  const normalizeUvs = (target: THREE.BufferGeometry) => {
    const pos = target.attributes.position;
    const uv = target.attributes.uv;
    if (pos && uv) {
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        uv.setXY(i, (vx + vz) * 0.024, vy * 0.022);
      }
      uv.needsUpdate = true;
    }
  };

  normalizeUvs(geo);
  const parts: THREE.BufferGeometry[] = [safeNonIndexed(geo)];

  // Stepped rooftop crown / mechanical penthouse for taller towers
  if (height >= 20) {
    let cx = 0;
    let cz = 0;
    for (const [px, pz] of footprint) {
      cx += px;
      cz += pz;
    }
    cx /= footprint.length;
    cz /= footprint.length;

    const crownShape = new THREE.Shape();
    footprint.forEach(([px, pz], idx) => {
      const ix = cx + (px - cx) * 0.72;
      const iz = cz + (pz - cz) * 0.72;
      if (idx === 0) crownShape.moveTo(ix, -iz);
      else crownShape.lineTo(ix, -iz);
    });
    crownShape.closePath();

    const crownGeo = new THREE.ExtrudeGeometry(crownShape, {
      depth: 2.4,
      bevelEnabled: false,
      steps: 1,
    });
    crownGeo.rotateX(-Math.PI / 2);
    crownGeo.translate(0, mainH, 0);
    normalizeUvs(crownGeo);
    parts.push(safeNonIndexed(crownGeo));
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? null;
}

function buildRoadRibbonGeometry(
  points: [number, number][],
  width: number,
  yOffset: number,
): THREE.BufferGeometry | null {
  if (points.length < 2) return null;
  const halfW = width / 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const normals: number[] = [];

  let accLen = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, z1] = points[i];
    const [x2, z2] = points[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 0.2) continue;

    const nx = (-dz / segLen) * halfW;
    const nz = (dx / segLen) * halfW;

    const p1L: [number, number, number] = [x1 + nx, yOffset, z1 + nz];
    const p1R: [number, number, number] = [x1 - nx, yOffset, z1 - nz];
    const p2L: [number, number, number] = [x2 + nx, yOffset, z2 + nz];
    const p2R: [number, number, number] = [x2 - nx, yOffset, z2 - nz];

    const u0 = accLen * 0.08;
    const u1 = (accLen + segLen) * 0.08;
    accLen += segLen;

    positions.push(...p1L, ...p2L, ...p2R, ...p1L, ...p2R, ...p1R);
    uvs.push(0, u0, 0, u1, 1, u1, 0, u0, 1, u1, 1, u0);
    for (let k = 0; k < 6; k++) normals.push(0, 1, 0);
  }

  if (positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

/**
 * Builds a realistic multi-lobe organic foliage crown geometry (5 layered asymmetrical
 * botanical clusters with subtle organic surface undulation) so trees look lush and natural.
 */
export function createOrganicTreeGeometries(): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
} {
  const trunkParts: THREE.BufferGeometry[] = [];
  const mainTrunk = new THREE.CylinderGeometry(0.14, 0.28, 3.6, 8);
  mainTrunk.translate(0, 1.8, 0);
  trunkParts.push(safeNonIndexed(mainTrunk));

  const branch1 = new THREE.CylinderGeometry(0.07, 0.12, 1.6, 6);
  branch1.rotateZ(0.55);
  branch1.translate(-0.45, 3.4, 0.15);
  trunkParts.push(safeNonIndexed(branch1));

  const branch2 = new THREE.CylinderGeometry(0.07, 0.12, 1.5, 6);
  branch2.rotateZ(-0.48);
  branch2.rotateY(1.2);
  branch2.translate(0.4, 3.3, -0.25);
  trunkParts.push(safeNonIndexed(branch2));

  const trunkGeo = mergeGeometries(trunkParts, false)!;
  trunkParts.forEach((p) => p.dispose());

  // Multi-tiered irregular botanical canopy clusters
  const crownSpecs: Array<[number, number, number, number, number, number]> = [
    [0, 5.1, 0, 2.05, 1.25, 2.0],
    [-1.15, 4.4, 0.7, 1.45, 1.0, 1.4],
    [1.2, 4.55, -0.55, 1.5, 1.05, 1.45],
    [0.35, 4.35, 1.15, 1.35, 0.95, 1.3],
    [-0.4, 5.75, -0.35, 1.25, 0.9, 1.2],
  ];
  const crownParts: THREE.BufferGeometry[] = [];
  for (const [cx, cy, cz, sx, sy, sz] of crownSpecs) {
    const lobe = new THREE.IcosahedronGeometry(1.0, 2);
    const pos = lobe.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v);
      const vz = pos.getZ(v);
      const ripple = 1 + 0.14 * Math.sin(vx * 4.2 + cy) * Math.cos(vz * 4.5 - cx);
      pos.setXYZ(v, vx * ripple, vy * ripple, vz * ripple);
    }
    lobe.computeVertexNormals();
    lobe.scale(sx, sy, sz);
    lobe.translate(cx, cy, cz);
    crownParts.push(safeNonIndexed(lobe));
  }
  const crownGeo = mergeGeometries(crownParts, false)!;
  crownParts.forEach((p) => p.dispose());

  return { trunkGeo, crownGeo };
}

interface TrafficAgent {
  roadPoints: [number, number][];
  totalLen: number;
  segLengths: number[];
  t: number;
  speed: number;
  dir: 1 | -1;
  laneOffset: number;
}

function sampleRoadPath(
  points: [number, number][],
  segLengths: number[],
  totalLen: number,
  tNorm: number,
  laneOffset: number,
): { x: number; z: number; yaw: number } {
  const targetDist = ((tNorm % 1) + 1) % 1 * totalLen;
  let acc = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const sl = segLengths[i];
    if (acc + sl >= targetDist || i === segLengths.length - 1) {
      const localT = sl > 0.001 ? (targetDist - acc) / sl : 0;
      const [x1, z1] = points[i];
      const [x2, z2] = points[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const nx = -dz / len;
      const nz = dx / len;
      return {
        x: x1 + dx * localT + nx * laneOffset,
        z: z1 + dz * localT + nz * laneOffset,
        yaw: Math.atan2(dx, dz),
      };
    }
    acc += sl;
  }
  return { x: points[0][0], z: points[0][1], yaw: 0 };
}

export function buildNeighborhoodScene(
  data: NeighborhoodData,
  groundTexture: THREE.Texture,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): NeighborhoodSceneHandles {
  const group = new THREE.Group();
  group.name = 'NeighborhoodRoot';

  const disposables: Array<{ dispose: () => void }> = [];

  // 1. 2km x 2km Satellite Ground Mesh (edge-feathered) + Radial Horizon Fade Skirt + Feathered Park Lawn Apron
  const skirtCanvas = document.createElement('canvas');
  skirtCanvas.width = 512;
  skirtCanvas.height = 512;
  const sCtx = skirtCanvas.getContext('2d')!;
  const sGrad = sCtx.createRadialGradient(256, 256, 48, 256, 256, 254);
  sGrad.addColorStop(0.0, 'rgba(92, 98, 76, 1.0)');
  sGrad.addColorStop(0.32, 'rgba(96, 100, 78, 0.92)');
  sGrad.addColorStop(0.62, 'rgba(116, 108, 88, 0.45)');
  sGrad.addColorStop(1.0, 'rgba(140, 122, 98, 0.0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 512, 512);
  const skirtTex = new THREE.CanvasTexture(skirtCanvas);
  skirtTex.colorSpace = THREE.SRGBColorSpace;

  const skirtGeo = new THREE.CircleGeometry(4600, 64);
  skirtGeo.rotateX(-Math.PI / 2);
  const skirtMat = new THREE.MeshStandardMaterial({
    map: skirtTex,
    transparent: true,
    depthWrite: false,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.position.y = -0.18;
  group.add(skirtMesh);

  const groundAlphaCanvas = document.createElement('canvas');
  groundAlphaCanvas.width = 256;
  groundAlphaCanvas.height = 256;
  const gaCtx = groundAlphaCanvas.getContext('2d')!;
  const gaGrad = gaCtx.createRadialGradient(128, 128, 82, 128, 128, 126);
  gaGrad.addColorStop(0, '#ffffff');
  gaGrad.addColorStop(0.75, '#ffffff');
  gaGrad.addColorStop(1, '#000000');
  gaCtx.fillStyle = gaGrad;
  gaCtx.fillRect(0, 0, 256, 256);
  const groundAlphaTex = new THREE.CanvasTexture(groundAlphaCanvas);

  const groundGeo = new THREE.PlaneGeometry(2000, 2000, 1, 1);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTexture,
    alphaMap: groundAlphaTex,
    transparent: true,
    roughness: 0.94,
    metalness: 0.02,
    envMapIntensity: 0.2,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = !isSoftwareGl;
  groundMesh.position.y = 0;
  group.add(groundMesh);

  // Feathered Emerald Park & Manicured Turf Verge surrounding the immediate Ambli neighborhood (Y=0.02m, below roads & plinth)
  const parkCanvas = document.createElement('canvas');
  parkCanvas.width = 512;
  parkCanvas.height = 512;
  const pCtx = parkCanvas.getContext('2d')!;
  const rad = pCtx.createRadialGradient(256, 256, 48, 256, 256, 250);
  rad.addColorStop(0, 'rgba(66, 98, 52, 0.86)');
  rad.addColorStop(0.55, 'rgba(58, 86, 46, 0.68)');
  rad.addColorStop(0.85, 'rgba(52, 74, 42, 0.28)');
  rad.addColorStop(1, 'rgba(52, 74, 42, 0)');
  pCtx.fillStyle = rad;
  pCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 650; i++) {
    const px = (i * 97) % 512;
    const py = (i * 193) % 512;
    pCtx.fillStyle = i % 2 === 0 ? 'rgba(84, 118, 62, 0.14)' : 'rgba(38, 62, 30, 0.14)';
    pCtx.fillRect(px, py, 5, 5);
  }
  const parkTex = new THREE.CanvasTexture(parkCanvas);
  parkTex.colorSpace = THREE.SRGBColorSpace;
  const parkGeo = new THREE.PlaneGeometry(520, 520);
  parkGeo.rotateX(-Math.PI / 2);
  const parkMat = new THREE.MeshStandardMaterial({
    map: parkTex,
    transparent: true,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.18,
    depthWrite: false,
  });
  const parkMesh = new THREE.Mesh(parkGeo, parkMat);
  parkMesh.position.y = 0.02;
  parkMesh.receiveShadow = !isSoftwareGl;
  group.add(parkMesh);

  disposables.push(skirtTex, skirtGeo, skirtMat, groundAlphaTex, groundGeo, groundMat, parkTex, parkGeo, parkMat);

  // 2. Surrounding OSM / Fallback 3D Buildings + Stepped Architectural Crowns
  const residentialGeos: THREE.BufferGeometry[] = [];
  const commercialGeos: THREE.BufferGeometry[] = [];

  for (const b of data.buildings) {
    const g = buildExtrudedBuildingGeometry(b.footprint, b.height);
    if (!g) continue;
    if (b.kind === 'commercial') {
      commercialGeos.push(g);
    } else {
      residentialGeos.push(g);
    }
  }

  // Distant horizon silhouette skyline towers (600m-920m) so sunset vistas have deep urban depth
  for (let i = 0; i < 22; i++) {
    const ang = (i / 22) * Math.PI * 2 + 0.14;
    const dist = 620 + (i % 3) * 110;
    const cx = Math.cos(ang) * dist;
    const cz = Math.sin(ang) * dist;
    const w = 26 + (i % 4) * 8;
    const d = 22 + ((i + 1) % 3) * 7;
    const h = 36 + (i % 6) * 14;
    const fp: [number, number][] = [
      [cx - w / 2, cz - d / 2],
      [cx + w / 2, cz - d / 2],
      [cx + w / 2, cz + d / 2],
      [cx - w / 2, cz + d / 2],
    ];
    const g = buildExtrudedBuildingGeometry(fp, h);
    if (g) {
      if (i % 2 === 0) commercialGeos.push(g);
      else residentialGeos.push(g);
    }
  }

  const resBuildingMat = new THREE.MeshStandardMaterial({
    color: 0xeee6da,
    map: textures.cityWindowMap,
    emissive: new THREE.Color(0xffce84),
    emissiveMap: textures.cityWindowEmissiveMap,
    emissiveIntensity: 0.12,
    roughness: 0.68,
    metalness: 0.12,
    envMapIntensity: 0.34,
  });
  const comBuildingMat = new THREE.MeshStandardMaterial({
    color: 0x9eb2c4,
    map: textures.cityWindowMap,
    emissive: new THREE.Color(0xffe0aa),
    emissiveMap: textures.cityWindowEmissiveMap,
    emissiveIntensity: 0.14,
    roughness: 0.42,
    metalness: 0.36,
    envMapIntensity: 0.48,
  });
  disposables.push(resBuildingMat, comBuildingMat);

  if (residentialGeos.length > 0) {
    const mergedRes = mergeGeometries(residentialGeos, false);
    residentialGeos.forEach((g) => g.dispose());
    if (mergedRes) {
      const resMesh = new THREE.Mesh(mergedRes, resBuildingMat);
      resMesh.castShadow = !isSoftwareGl;
      resMesh.receiveShadow = !isSoftwareGl;
      group.add(resMesh);
      disposables.push(mergedRes);
    }
  }

  if (commercialGeos.length > 0) {
    const mergedCom = mergeGeometries(commercialGeos, false);
    commercialGeos.forEach((g) => g.dispose());
    if (mergedCom) {
      const comMesh = new THREE.Mesh(mergedCom, comBuildingMat);
      comMesh.castShadow = !isSoftwareGl;
      comMesh.receiveShadow = !isSoftwareGl;
      group.add(comMesh);
      disposables.push(mergedCom);
    }
  }

  // 3. OSM Highway Ribbons (Y = 0.05m so zero Z-fighting against ground)
  const roadGeos: THREE.BufferGeometry[] = [];
  const brtsMedians: THREE.BufferGeometry[] = [];

  for (const road of data.roads) {
    const rg = buildRoadRibbonGeometry(road.points, road.width, 0.05);
    if (rg) roadGeos.push(rg);
    if (road.isBrts) {
      const mg = buildRoadRibbonGeometry(road.points, 2.4, 0.09);
      if (mg) brtsMedians.push(mg);
    }
  }

  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphaltMap,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.84,
    metalness: 0.04,
    envMapIntensity: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const medianMat = new THREE.MeshStandardMaterial({
    color: 0x30422b,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.15,
  });
  disposables.push(roadMat, medianMat);

  if (roadGeos.length > 0) {
    const mergedRoads = mergeGeometries(roadGeos, false);
    roadGeos.forEach((g) => g.dispose());
    if (mergedRoads) {
      const roadMesh = new THREE.Mesh(mergedRoads, roadMat);
      roadMesh.receiveShadow = !isSoftwareGl;
      group.add(roadMesh);
      disposables.push(mergedRoads);
    }
  }
  if (brtsMedians.length > 0) {
    const mergedMedians = mergeGeometries(brtsMedians, false);
    brtsMedians.forEach((g) => g.dispose());
    if (mergedMedians) {
      group.add(new THREE.Mesh(mergedMedians, medianMat));
      disposables.push(mergedMedians);
    }
  }

  // 4. Instanced Streetlamps + Warm Ground Light Halos
  const lamps = data.streetLamps.slice(0, 180);
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff5db,
    emissive: new THREE.Color(0xffb85c),
    emissiveIntensity: 0.18,
    roughness: 0.24,
  });
  const lampPoolMat = new THREE.MeshBasicMaterial({
    map: textures.warmGlowPoolMap,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(lampBulbMat, lampPoolMat);

  if (lamps.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.1, 0.16, 6.4, 6);
    poleGeo.translate(0, 3.2, 0);
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x22252b,
      roughness: 0.4,
      metalness: 0.75,
    });
    const bulbGeo = new THREE.SphereGeometry(0.28, 8, 8);
    bulbGeo.translate(0, 6.45, 0);
    const poolGeo = new THREE.PlaneGeometry(11, 11);
    poolGeo.rotateX(-Math.PI / 2);
    poolGeo.translate(0, 0.11, 0);

    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lamps.length);
    const bulbInst = new THREE.InstancedMesh(bulbGeo, lampBulbMat, lamps.length);
    const poolInst = new THREE.InstancedMesh(poolGeo, lampPoolMat, lamps.length);
    const dummy = new THREE.Object3D();

    lamps.forEach(([lx, lz], i) => {
      dummy.position.set(lx, 0, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);
      bulbInst.setMatrixAt(i, dummy.matrix);
      poolInst.setMatrixAt(i, dummy.matrix);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    poolInst.instanceMatrix.needsUpdate = true;
    poleInst.computeBoundingSphere();
    bulbInst.computeBoundingSphere();
    poolInst.computeBoundingSphere();

    group.add(poleInst, bulbInst, poolInst);
    disposables.push(poleGeo, poleMat, bulbGeo, poolGeo);
  }

  // 5. Instanced Sculpted Multi-Lobe Botanical Roadside Trees + Ground Shadows
  const trees = data.trees.slice(0, 220);
  if (trees.length > 0) {
    const { trunkGeo, crownGeo } = createOrganicTreeGeometries();
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x4b382a,
      roughness: 0.92,
      metalness: 0.0,
    });
    const windTimeUniform = { value: 0 };
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.22,
    });
    applyWindSwayShader(crownMat, windTimeUniform, 0.09);
    (group.userData as { windUniform?: { value: number } }).windUniform = windTimeUniform;
    const treeShadowGeo = new THREE.PlaneGeometry(5.6, 5.6);
    treeShadowGeo.rotateX(-Math.PI / 2);
    treeShadowGeo.translate(0, 0.07, 0);
    const treeShadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
    const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, trees.length);
    const shadowInst = new THREE.InstancedMesh(treeShadowGeo, treeShadowMat, trees.length);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    trees.forEach(([tx, tz], i) => {
      const s = 0.82 + ((i * 37) % 36) / 100;
      dummy.position.set(tx, 0, tz);
      dummy.rotation.set(0, (i * 1.37) % (Math.PI * 2), 0);
      dummy.scale.set(s, s * (0.9 + ((i * 17) % 24) / 100), s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      crownInst.setMatrixAt(i, dummy.matrix);
      shadowInst.setMatrixAt(i, dummy.matrix);

      // Rich natural Mediterranean olive / botanical green variation in sRGB space
      color.setHSL(0.25 + ((i % 7) - 3) * 0.012, 0.44, 0.16 + (i % 5) * 0.024, THREE.SRGBColorSpace);
      crownInst.setColorAt(i, color);
    });

    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    shadowInst.instanceMatrix.needsUpdate = true;
    if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    crownInst.computeBoundingSphere();
    shadowInst.computeBoundingSphere();

    group.add(shadowInst, trunkInst, crownInst);
    disposables.push(trunkGeo, trunkMat, crownGeo, crownMat, treeShadowGeo, treeShadowMat);
  }

  // 6. Animated City Traffic Streams along Major Roads (Ambli BRTS & Arterials)
  const majorRoads: OsmRoad[] = data.roads.filter((r) => r.points.length >= 2 && r.width >= 12).slice(0, 4);
  const agents: TrafficAgent[] = [];
  for (const r of majorRoads) {
    const segLengths: number[] = [];
    let totalLen = 0;
    for (let i = 0; i < r.points.length - 1; i++) {
      const l = Math.hypot(
        r.points[i + 1][0] - r.points[i][0],
        r.points[i + 1][1] - r.points[i][1],
      );
      segLengths.push(l);
      totalLen += l;
    }
    if (totalLen < 40) continue;
    const count = r.isBrts ? 8 : 4;
    for (let c = 0; c < count; c++) {
      const dir: 1 | -1 = c % 2 === 0 ? 1 : -1;
      agents.push({
        roadPoints: r.points,
        totalLen,
        segLengths,
        t: (c / count + Math.random() * 0.05) % 1,
        speed: (14 + (c % 3) * 3.5) / totalLen, // 14-21 m/s (~50-75 km/h)
        dir,
        laneOffset: dir * Math.max(2.6, r.width * 0.24),
      });
    }
  }

  let carBodyInst: THREE.InstancedMesh | null = null;
  let headlightInst: THREE.InstancedMesh | null = null;
  let taillightInst: THREE.InstancedMesh | null = null;
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3d4 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
  disposables.push(headMat, tailMat);

  if (agents.length > 0) {
    const cGeo = new THREE.BoxGeometry(1.85, 0.88, 4.2);
    cGeo.translate(0, 0.58, 0);
    const cMat = new THREE.MeshStandardMaterial({
      color: 0x20252d,
      roughness: 0.35,
      metalness: 0.7,
    });
    const hGeo = new THREE.BoxGeometry(1.5, 0.14, 0.12);
    hGeo.translate(0, 0.56, 2.12);
    const tGeo = new THREE.BoxGeometry(1.5, 0.12, 0.12);
    tGeo.translate(0, 0.58, -2.12);

    carBodyInst = new THREE.InstancedMesh(cGeo, cMat, agents.length);
    headlightInst = new THREE.InstancedMesh(hGeo, headMat, agents.length);
    taillightInst = new THREE.InstancedMesh(tGeo, tailMat, agents.length);

    group.add(carBodyInst, headlightInst, taillightInst);
    disposables.push(cGeo, cMat, hGeo, tGeo);
  }

  const trafficDummy = new THREE.Object3D();
  const updateTraffic = (elapsedS: number) => {
    if (!carBodyInst || !headlightInst || !taillightInst) return;
    agents.forEach((ag, i) => {
      const t = ag.t + ag.dir * ag.speed * elapsedS;
      const sample = sampleRoadPath(ag.roadPoints, ag.segLengths, ag.totalLen, t, ag.laneOffset);
      trafficDummy.position.set(sample.x, 0.08, sample.z);
      trafficDummy.rotation.set(0, ag.dir === 1 ? sample.yaw : sample.yaw + Math.PI, 0);
      trafficDummy.scale.setScalar(1);
      trafficDummy.updateMatrix();
      carBodyInst!.setMatrixAt(i, trafficDummy.matrix);
      headlightInst!.setMatrixAt(i, trafficDummy.matrix);
      taillightInst!.setMatrixAt(i, trafficDummy.matrix);
    });
    carBodyInst.instanceMatrix.needsUpdate = true;
    headlightInst.instanceMatrix.needsUpdate = true;
    taillightInst.instanceMatrix.needsUpdate = true;
  };
  updateTraffic(0);

  return {
    group,
    updateAtmosphere: (nightFactor: number, lampIntensity: number, roadWetness = 0) => {
      resBuildingMat.emissiveIntensity = 0.08 + lampIntensity * 0.92;
      comBuildingMat.emissiveIntensity = 0.12 + lampIntensity * 1.05;
      lampBulbMat.emissiveIntensity = 0.14 + lampIntensity * 1.55;
      lampPoolMat.opacity = 0.04 + lampIntensity * 0.2;
      roadMat.roughness = 0.84 - roadWetness * 0.62;
      roadMat.envMapIntensity = 0.2 + roadWetness * 0.72;
      groundMat.color.setHex(0xffffff).lerp(new THREE.Color(0x4b5469), nightFactor * 0.56);
      parkMat.color.setHex(0xffffff).lerp(new THREE.Color(0x283645), nightFactor * 0.68);
      skirtMat.color.setHex(0x63604e).lerp(new THREE.Color(0x161b26), nightFactor * 0.82);
    },
    updateAnimation: (elapsedS: number) => {
      const u = (group.userData as { windUniform?: { value: number } }).windUniform;
      if (u) u.value = elapsedS;
      updateTraffic(elapsedS);
    },
    updateGroundTexture: (tex: THREE.Texture) => {
      groundMat.map = tex;
      groundMat.needsUpdate = true;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
