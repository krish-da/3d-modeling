import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FloorSpec, ProjectConfig } from '../types/project';
import type { ProceduralTextureSet } from './proceduralTextures';
import { applyWindSwayShader, createOrganicTreeGeometries } from './neighborhoodBuilder';
import { createFountainParticles, stepFountainParticles } from '../utils/physics';

export interface TowerSceneHandles {
  group: THREE.Group;
  raycastTargets: THREE.Object3D[];
  floorCount: number;
  applyFloorSlice: (activeFloor: number | null, progressMap?: Record<number, number>) => void;
  setHoveredFloor: (floorNumber: number | null) => void;
  updateAtmosphere: (nightFactor: number, lampIntensity: number) => void;
  updateAnimation: (elapsedS: number, dt?: number) => void;
  dispose: () => void;
}

const safeNonIndexed = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  const res = g.index ? g.toNonIndexed() : g;
  if (g.index) g.dispose();
  return res;
};

/**
 * Helper to create a sculpted profile-extruded luxury sedan (Rolls-Royce / Range Rover silhouette)
 * with curved roofline, beveled fenders, tinted greenhouse, alloy rims, LED DRLs, and ground shadow.
 */
function createLuxuryCar(
  bodyColor: number,
  textures: ProceduralTextureSet,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const car = new THREE.Group();

  // Side silhouette in XY -> extruded along Z, then rotated so forward = +Z
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-2.25, 0.24);
  bodyShape.lineTo(2.22, 0.24);
  bodyShape.quadraticCurveTo(2.38, 0.26, 2.34, 0.56); // front bumper
  bodyShape.lineTo(2.24, 0.78); // front grille top
  bodyShape.quadraticCurveTo(1.8, 0.88, 1.02, 0.9); // long sculpted hood
  bodyShape.lineTo(0.42, 1.38); // raked windshield
  bodyShape.quadraticCurveTo(-0.35, 1.44, -1.25, 1.35); // sleek roofline
  bodyShape.lineTo(-1.95, 0.94); // fastback rear deck
  bodyShape.quadraticCurveTo(-2.32, 0.88, -2.32, 0.54); // rear fascia
  bodyShape.quadraticCurveTo(-2.32, 0.26, -2.25, 0.24);
  bodyShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 1.76,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 3,
    curveSegments: 10,
  });
  bodyGeo.translate(0, 0, -0.88);
  bodyGeo.rotateY(-Math.PI / 2); // +X forward becomes +Z forward

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    metalness: 0.78,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.6,
  });

  // Flush smoked cabin glass insert
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-1.72, 0.92);
  cabinShape.lineTo(0.92, 0.92);
  cabinShape.lineTo(0.38, 1.33);
  cabinShape.quadraticCurveTo(-0.35, 1.38, -1.2, 1.3);
  cabinShape.closePath();

  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 1.56,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  cabinGeo.translate(0, 0, -0.78);
  cabinGeo.rotateY(-Math.PI / 2);

  const cabinMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d1118,
    metalness: 0.25,
    roughness: 0.05,
    clearcoat: 1.0,
    reflectivity: 1.0,
    envMapIntensity: 1.8,
  });

  // Sculpted Wheels + Silver Alloy Rims
  const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.25, 14);
  rimGeo.rotateZ(Math.PI / 2);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.78,
    metalness: 0.15,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4dc,
    roughness: 0.22,
    metalness: 0.92,
  });

  car.add(new THREE.Mesh(bodyGeo, bodyMat), new THREE.Mesh(cabinGeo, cabinMat));

  const wheelOffsets: [number, number, number][] = [
    [-0.86, 0.34, 1.38],
    [0.86, 0.34, 1.38],
    [-0.86, 0.34, -1.36],
    [0.86, 0.34, -1.36],
  ];
  for (const [wx, wy, wz] of wheelOffsets) {
    const t = new THREE.Mesh(tireGeo, tireMat);
    const r = new THREE.Mesh(rimGeo, rimMat);
    t.position.set(wx, wy, wz);
    r.position.set(wx, wy, wz);
    car.add(t, r);
  }

  // Chrome Grille, LED Headlights & Crimson Tail Light Bar
  const grilleGeo = new THREE.BoxGeometry(0.92, 0.28, 0.08);
  grilleGeo.translate(0, 0.56, 2.34);
  const drlGeo = new THREE.BoxGeometry(1.56, 0.08, 0.08);
  drlGeo.translate(0, 0.68, 2.3);
  const tailGeo = new THREE.BoxGeometry(1.64, 0.08, 0.08);
  tailGeo.translate(0, 0.72, -2.32);

  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff0cc,
    emissiveIntensity: 1.4,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xcc2222,
    emissive: 0xff2b20,
    emissiveIntensity: 1.1,
  });
  car.add(
    new THREE.Mesh(grilleGeo, rimMat),
    new THREE.Mesh(drlGeo, drlMat),
    new THREE.Mesh(tailGeo, tailMat),
  );

  // Soft Ground Contact Shadow
  const shGeo = new THREE.PlaneGeometry(3.2, 5.8);
  shGeo.rotateX(-Math.PI / 2);
  shGeo.translate(0, 0.03, 0);
  const shMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  car.add(new THREE.Mesh(shGeo, shMat));

  disposables.push(
    bodyGeo,
    bodyMat,
    cabinGeo,
    cabinMat,
    tireGeo,
    rimGeo,
    tireMat,
    rimMat,
    grilleGeo,
    drlGeo,
    tailGeo,
    drlMat,
    tailMat,
    shGeo,
    shMat,
  );
  return car;
}

/**
 * Generates La Marque's exact asymmetric brochure plate footprint (Pages 11-14):
 * - South main residential plate: x in [-21.0, +21.0] (42m), z in [-5.8, +10.2] (16m)
 * - North-East 5 BHK Duplex sky wing: x in [-1.2, +17.5] (18.7m), z in [-21.6, -5.8] (15.8m)
 */
function makeBrochureTowerShape(inset = 0, extraSouthBalcony = 0, cornerR = 0.42): THREE.Shape {
  const xL = -21.0 + inset;
  const xR = 21.0 - inset;
  const zS = 10.2 - inset + extraSouthBalcony;
  const zM = -5.8;
  const xNL = -1.2 + inset;
  const xNR = 17.5 - inset;
  const zN = -21.6 + inset;
  const r = Math.max(0.14, cornerR - inset * 0.1);

  const pts: [number, number][] = [
    [xL, -zS],
    [xR, -zS],
    [xR, -zM],
    [xNR, -zM],
    [xNR, -zN],
    [xNL, -zN],
    [xNL, -zM],
    [xL, -zM],
  ];

  const s = new THREE.Shape();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];

    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const l1 = Math.hypot(v1x, v1y);
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const l2 = Math.hypot(v2x, v2y);

    const rr = Math.min(r, l1 * 0.25, l2 * 0.25);
    const p1x = curr[0] + (v1x / l1) * rr;
    const p1y = curr[1] + (v1y / l1) * rr;
    const p2x = curr[0] + (v2x / l2) * rr;
    const p2y = curr[1] + (v2y / l2) * rr;

    if (i === 0) s.moveTo(p1x, p1y);
    else s.lineTo(p1x, p1y);
    s.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  s.closePath();
  return s;
}

/**
 * Builds a single residential floor slice faithful to La Marque's brochure elevations (Pages 2-5):
 * crisp travertine pier grid framing deep-set bronze-mullioned windows,
 * projecting living-room & corner balconies with glass balustrades + planter troughs,
 * Floor 17 open refuge gap, and Penthouse portal articulation.
 */
function createFloorUnitGeometries(
  floorHeightM: number,
  variant: 'typical' | 'refugeBalcony' | 'skip' | 'penthouse',
) {
  const slabThickness = 0.34;
  const isSkip = variant === 'skip';
  const isPenthouse = variant === 'penthouse';
  const hasRefuge = variant === 'refugeBalcony';
  const glassHeight = floorHeightM - slabThickness;

  // 1. Primary Travertine Floor Slab & Deep Structural Pier Grid
  const slabShape = makeBrochureTowerShape(0, 0.55, 0.38);
  const slabGeo = new THREE.ExtrudeGeometry(slabShape, {
    depth: slabThickness,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.035,
    bevelSegments: 2,
    curveSegments: 6,
  });
  slabGeo.rotateX(-Math.PI / 2);

  const frameParts: THREE.BufferGeometry[] = [safeNonIndexed(slabGeo)];

  // 9-pier South facade rhythm (8 bays matching Pages 2-3) + West/East/North piers
  const pierSpecs: [number, number, number, number][] = [
    [-20.5, 9.75, 0.95, 0.95],
    [-16.1, 9.75, 0.8, 0.9],
    [-13.8, 9.75, 0.8, 0.9],
    [-9.5, 9.75, 0.82, 0.92],
    [-4.9, 9.75, 0.88, 0.95],
    [0.0, 9.75, 1.05, 0.98],
    [4.9, 9.75, 0.88, 0.95],
    [9.5, 9.75, 0.82, 0.92],
    [14.1, 9.75, 0.8, 0.9],
    [16.8, 9.75, 0.8, 0.9],
    [20.5, 9.75, 0.95, 0.95],
    // West & East elevations
    [-20.55, 5.2, 0.9, 0.92],
    [-20.55, 0.8, 0.9, 0.92],
    [-20.55, -3.4, 0.9, 0.92],
    [-20.55, -5.4, 0.95, 0.95],
    [20.55, 5.2, 0.9, 0.92],
    [20.55, 0.8, 0.9, 0.92],
    [20.55, -3.4, 0.9, 0.92],
    [20.55, -5.4, 0.95, 0.95],
    // North-East 5 BHK Duplex Wing piers
    [-0.75, -10.8, 0.9, 0.9],
    [-0.75, -16.2, 0.9, 0.9],
    [-0.75, -21.15, 0.95, 0.95],
    [5.2, -21.15, 0.85, 0.92],
    [11.2, -21.15, 0.85, 0.92],
    [17.05, -21.15, 0.95, 0.95],
    [17.05, -16.0, 0.88, 0.92],
    [17.05, -10.2, 0.88, 0.92],
    [17.05, -5.8, 0.95, 0.95],
  ];
  for (const [cx, cz, cw, cd] of pierSpecs) {
    const col = new THREE.BoxGeometry(cw, floorHeightM, cd);
    col.translate(cx, floorHeightM / 2, cz);
    frameParts.push(safeNonIndexed(col));
  }

  // Horizontal travertine lintel spandrels around recessed window bays
  for (const [bx, bz, bw, bd] of [
    [0, 9.75, 41.2, 0.72],
    [-20.55, 2.2, 0.72, 15.6],
    [20.55, 2.2, 0.72, 15.6],
    [8.2, -21.15, 18.2, 0.72],
    [17.05, -13.6, 0.72, 15.2],
  ] as [number, number, number, number][]) {
    const lintel = new THREE.BoxGeometry(bw, 0.38, bd);
    lintel.translate(bx, floorHeightM - 0.19, bz);
    frameParts.push(safeNonIndexed(lintel));
  }

  // Living Room Balcony Trays (9.13m wide bays on West x01 & East x02 facing South BRTS Rd)
  for (const [bx, bz, bw, bd] of [
    [-9.45, 10.65, 8.9, 1.35],
    [9.5, 10.65, 8.9, 1.35],
    [17.75, -10.4, 1.3, 6.8],
  ] as [number, number, number, number][]) {
    const tray = new THREE.BoxGeometry(bw, 0.26, bd);
    tray.translate(bx, 0.14, bz);
    frameParts.push(safeNonIndexed(tray));
  }

  // Alternating Cantilevered Corner Refuge Balconies (5th, 9th, 13th, 21st, 25th — Pages 3 & 4)
  if (hasRefuge) {
    for (const [rx, rz, rw, rd] of [
      [-19.2, 11.1, 4.2, 1.55],
      [19.2, 11.1, 4.2, 1.55],
      [21.6, 7.6, 1.45, 4.2],
    ] as [number, number, number, number][]) {
      const rTray = new THREE.BoxGeometry(rw, 0.26, rd);
      rTray.translate(rx, 0.14, rz);
      frameParts.push(safeNonIndexed(rTray));
    }
  }

  if (isPenthouse) {
    for (const px of [-9.45, 9.5]) {
      const portal = new THREE.BoxGeometry(9.6, 0.52, 1.1);
      portal.translate(px, floorHeightM - 0.26, 9.85);
      frameParts.push(safeNonIndexed(portal));
    }
  }

  const mergedFrame = mergeGeometries(frameParts, false)!;
  frameParts.forEach((p) => p.dispose());

  // 2. Slim Champagne-Bronze Balcony Handrails & Floor Fascia Band
  const outerRingPts = makeBrochureTowerShape(-0.02, 0.58, 0.38).getPoints(48);
  const bronzeTrimParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < outerRingPts.length - 1; i++) {
    const a = outerRingPts[i];
    const b = outerRingPts[i + 1];
    const ax = a.x;
    const az = -a.y;
    const bx = b.x;
    const bz = -b.y;
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.05) continue;
    const ang = Math.atan2(bx - ax, bz - az);

    const seg = new THREE.BoxGeometry(0.08, 0.12, len + 0.03);
    seg.rotateY(ang);
    seg.translate((ax + bx) / 2, 0.14, (az + bz) / 2);
    bronzeTrimParts.push(safeNonIndexed(seg));

    const railCap = new THREE.BoxGeometry(0.06, 0.045, len + 0.03);
    railCap.rotateY(ang);
    railCap.translate((ax + bx) / 2, slabThickness + 1.05, (az + bz) / 2);
    bronzeTrimParts.push(safeNonIndexed(railCap));
  }
  const mergedBronzeTrim = mergeGeometries(bronzeTrimParts, false)!;
  bronzeTrimParts.forEach((p) => p.dispose());

  // 3. Recessed Curtain Glazing (set behind travertine piers for realistic deep shadows)
  const glassShape = makeBrochureTowerShape(isSkip ? 3.2 : 0.78, 0, 0.35);
  const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
    depth: glassHeight,
    bevelEnabled: false,
    curveSegments: 8,
  });
  glassGeo.rotateX(-Math.PI / 2);
  glassGeo.translate(0, slabThickness, 0);

  // 4. Perimeter Glass Balcony Balustrade
  const railParts: THREE.BufferGeometry[] = [];
  const railPts = makeBrochureTowerShape(0.06, 0.52, 0.36).getPoints(48);
  for (let i = 0; i < railPts.length - 1; i++) {
    const a = railPts[i];
    const b = railPts[i + 1];
    const ax = a.x;
    const az = -a.y;
    const bx = b.x;
    const bz = -b.y;
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.05) continue;
    const ang = Math.atan2(bx - ax, bz - az);
    const rSeg = new THREE.BoxGeometry(0.045, 1.04, len + 0.02);
    rSeg.rotateY(ang);
    rSeg.translate((ax + bx) / 2, slabThickness + 0.52, (az + bz) / 2);
    railParts.push(safeNonIndexed(rSeg));
  }
  const mergedRail = mergeGeometries(railParts, false)!;
  railParts.forEach((p) => p.dispose());

  // 5. Lush Balcony Planter Troughs along South Living & East Duplex Balconies (Pages 2-5)
  const planterParts: THREE.BufferGeometry[] = [];
  for (const [px, pz, pw, pd] of [
    [-11.8, 11.1, 3.6, 0.38],
    [-7.1, 11.1, 3.6, 0.38],
    [7.1, 11.1, 3.6, 0.38],
    [11.8, 11.1, 3.6, 0.38],
    [18.1, -10.4, 0.38, 4.2],
  ] as [number, number, number, number][]) {
    const planter = new THREE.BoxGeometry(pw, 0.32, pd);
    planter.translate(px, slabThickness + 0.16, pz);
    planterParts.push(safeNonIndexed(planter));

    const steps = pw > pd ? 3 : 3;
    for (let s = -1; s <= 1; s++) {
      const shrub = new THREE.IcosahedronGeometry(0.26, 1);
      shrub.scale(1.15, 0.78, 0.9);
      if (pw > pd) {
        shrub.translate(px + s * (pw * 0.3), slabThickness + 0.44, pz);
      } else {
        shrub.translate(px, slabThickness + 0.44, pz + s * (pd * 0.3));
      }
      planterParts.push(safeNonIndexed(shrub));
      void steps;
    }
  }
  const mergedPlanters = mergeGeometries(planterParts, false)!;
  planterParts.forEach((p) => p.dispose());

  // 6. Architectural Interior Vignette Drum (UV-mapped warm rooms visible behind glazing)
  const coreShape = makeBrochureTowerShape(isSkip ? 3.8 : 1.35, 0, 0.32);
  const coreGeo = new THREE.ExtrudeGeometry(coreShape, {
    depth: glassHeight - 0.14,
    bevelEnabled: false,
    curveSegments: 8,
  });
  coreGeo.rotateX(-Math.PI / 2);
  coreGeo.translate(0, slabThickness + 0.07, 0);

  const pos = coreGeo.attributes.position;
  const uv = coreGeo.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const u = (vx + vz) * 0.042;
      const v = Math.max(0, Math.min(1, (vy - slabThickness) / Math.max(0.1, glassHeight)));
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;
  }

  return {
    frameGeo: mergedFrame,
    bronzeTrimGeo: mergedBronzeTrim,
    glassGeo,
    railGeo: mergedRail,
    planterGeo: mergedPlanters,
    coreGeo,
  };
}

export function buildLaMarqueTower(
  config: ProjectConfig,
  floors: FloorSpec[],
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): TowerSceneHandles {
  const group = new THREE.Group();
  group.name = 'LaMarqueTowerRoot';
  const disposables: Array<{ dispose: () => void }> = [];
  const raycastTargets: THREE.Object3D[] = [];

  // Shared Calibrated PBR Materials (matte travertine + brushed bronze + sky-reflective tinted glass, zero blowout)
  const travertineMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.facadeColor),
    map: textures.travertineMap,
    normalMap: textures.travertineNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    bumpMap: textures.travertineBump,
    bumpScale: 0.03,
    roughness: 0.78,
    metalness: 0.02,
    envMapIntensity: 0.44,
  });

  const bronzeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(config.bronzeColor),
    metalness: 0.84,
    roughness: 0.28,
    anisotropy: 0.52,
    clearcoat: 0.24,
    envMapIntensity: 0.92,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(config.glassTint),
    metalness: 0.08,
    roughness: 0.07,
    clearcoat: 0.65,
    clearcoatRoughness: 0.08,
    reflectivity: 0.85,
    transparent: true,
    opacity: isSoftwareGl ? 0.32 : 0.38,
    envMapIntensity: 0.95,
    depthWrite: false,
  });

  const railGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ab4c4,
    metalness: 0.05,
    roughness: 0.09,
    clearcoat: 0.55,
    transparent: true,
    opacity: 0.28,
    envMapIntensity: 0.75,
    depthWrite: false,
  });

  const planterMat = new THREE.MeshStandardMaterial({
    color: 0x2c4724,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.24,
  });

  const interiorCoreMat = new THREE.MeshStandardMaterial({
    color: 0xf4eadb,
    map: textures.towerInteriorMap,
    emissive: new THREE.Color(0xffc97a),
    emissiveMap: textures.towerInteriorEmissiveMap,
    emissiveIntensity: 0.52,
    roughness: 0.76,
    metalness: 0.02,
    envMapIntensity: 0.26,
  });

  const highlightMat = new THREE.MeshStandardMaterial({
    color: 0xe6bf74,
    emissive: new THREE.Color(0xc89645),
    emissiveIntensity: 0.72,
    roughness: 0.38,
    metalness: 0.35,
    transparent: true,
    opacity: 0.8,
  });

  const animatedWaterNormal = textures.waterNormalMap.clone();
  animatedWaterNormal.needsUpdate = true;

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x246b7c,
    emissive: new THREE.Color(0x134c5c),
    emissiveIntensity: 0.38,
    normalMap: animatedWaterNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.06,
    metalness: 0.12,
    clearcoat: 0.9,
    envMapIntensity: 1.35,
  });

  disposables.push(
    travertineMat,
    bronzeMat,
    glassMat,
    railGlassMat,
    planterMat,
    interiorCoreMat,
    highlightMat,
    animatedWaterNormal,
    waterMat,
  );

  // =========================================================================
  // 1. REAL BROCHURE SITE PLAN, PODIUM & ARRIVAL COURT (Pages 2, 3, 6-8)
  // =========================================================================
  const siteGroup = new THREE.Group();
  siteGroup.name = 'ArrivalCompoundAndPodium';

  // Paved site plot (~72m x 72m matching Page 6 boundary between 40m BRTS Rd & 12m TPS Rd)
  const compoundGeo = new THREE.BoxGeometry(74, 0.26, 74);
  compoundGeo.translate(0, 0.13, -3.5);
  const compoundMat = new THREE.MeshStandardMaterial({
    color: 0xc2bbb0,
    map: textures.paverMap,
    normalMap: textures.paverNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.26,
  });
  const compoundMesh = new THREE.Mesh(compoundGeo, compoundMat);
  compoundMesh.receiveShadow = !isSoftwareGl;
  siteGroup.add(compoundMesh);
  disposables.push(compoundGeo, compoundMat);

  // Common Plot Green Park (North boundary Page 6) & BRTS Road Boulevard Strips
  const lawnGeo = new THREE.BoxGeometry(50, 0.16, 12);
  lawnGeo.translate(6, 0.3, -33.5);
  const lawnSouthGeo = new THREE.BoxGeometry(56, 0.14, 3.6);
  lawnSouthGeo.translate(0, 0.28, 30.8);
  const lawnMat = new THREE.MeshStandardMaterial({
    color: 0x3c6332,
    roughness: 0.9,
    envMapIntensity: 0.22,
  });
  siteGroup.add(new THREE.Mesh(lawnGeo, lawnMat), new THREE.Mesh(lawnSouthGeo, lawnMat));
  disposables.push(lawnGeo, lawnSouthGeo, lawnMat);

  // Reflecting Fountain Feature at South-West Arrival Court (near curved ramp & BRTS frontage)
  const poolBasinGeo = new THREE.BoxGeometry(14.6, 0.42, 5.4);
  poolBasinGeo.translate(-9.5, 0.34, 21.5);
  const poolBasinMat = new THREE.MeshStandardMaterial({
    color: 0x25282e,
    roughness: 0.35,
    metalness: 0.2,
  });
  const poolCopingGeo = new THREE.BoxGeometry(15.0, 0.12, 5.8);
  poolCopingGeo.translate(-9.5, 0.56, 21.5);
  const waterGeo = new THREE.PlaneGeometry(13.8, 4.6);
  waterGeo.rotateX(-Math.PI / 2);
  waterGeo.translate(-9.5, 0.63, 21.5);
  siteGroup.add(
    new THREE.Mesh(poolBasinGeo, poolBasinMat),
    new THREE.Mesh(poolCopingGeo, travertineMat),
    new THREE.Mesh(waterGeo, waterMat),
  );
  disposables.push(poolBasinGeo, poolBasinMat, poolCopingGeo, waterGeo);

  // Physical Gravity-Driven Fountain Plume Droplets + Expanding Surface Ripples
  const fountainParticles = createFountainParticles(22);
  const dropletGeo = new THREE.SphereGeometry(0.06, 6, 6);
  const dropletMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f8ff,
    emissive: new THREE.Color(0x9be5fa),
    emissiveIntensity: 0.45,
    roughness: 0.08,
    clearcoat: 0.85,
    transparent: true,
    opacity: 0.78,
  });
  const dropletInst = new THREE.InstancedMesh(dropletGeo, dropletMat, fountainParticles.length);
  siteGroup.add(dropletInst);

  const rippleNozzles = [-12.5, -10.0, -7.5, -5.0, -2.5];
  const rippleGeo = new THREE.RingGeometry(0.32, 0.44, 20);
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0xcff6ff,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const rippleMeshes: THREE.Mesh[] = [];
  for (const fx of rippleNozzles) {
    const rMesh = new THREE.Mesh(rippleGeo, rippleMat);
    rMesh.position.set(fx, 0.645, 21.5);
    siteGroup.add(rMesh);
    rippleMeshes.push(rMesh);
  }
  disposables.push(dropletGeo, dropletMat, rippleGeo, rippleMat);

  // COMPACT BROCHURE PODIUM (G+2 = 9.30m) — NO INVENTED WIDE SIDE WINGS (Matches Pages 2, 3, 6-8)
  const podH = config.podiumHeightM;
  const podShape = makeBrochureTowerShape(0, 0, 0.35);
  const podMainGeo = new THREE.ExtrudeGeometry(podShape, {
    depth: podH,
    bevelEnabled: false,
    curveSegments: 6,
  });
  podMainGeo.rotateX(-Math.PI / 2);
  podMainGeo.translate(0, 0.26, 0);
  const podMainMesh = new THREE.Mesh(podMainGeo, travertineMat);
  podMainMesh.castShadow = !isSoftwareGl;
  podMainMesh.receiveShadow = !isSoftwareGl;
  siteGroup.add(podMainMesh);
  disposables.push(podMainGeo);

  // West Podium Feature Ground-Level Cutout Window (seen bottom-left on Page 2!)
  const westCutoutFrame = new THREE.BoxGeometry(6.8, 2.3, 0.32);
  westCutoutFrame.translate(-15.5, 2.15, 10.22);
  const westCutoutGlow = new THREE.BoxGeometry(6.1, 1.75, 0.22);
  westCutoutGlow.translate(-15.5, 2.15, 10.3);
  siteGroup.add(
    new THREE.Mesh(westCutoutFrame, bronzeMat),
    new THREE.Mesh(westCutoutGlow, interiorCoreMat),
  );
  disposables.push(westCutoutFrame, westCutoutGlow);

  // Podium Crown Bronze Reveal Band
  const podTrimShape = makeBrochureTowerShape(-0.12, 0.1, 0.35);
  const podTrimGeo = new THREE.ExtrudeGeometry(podTrimShape, {
    depth: 0.26,
    bevelEnabled: false,
    curveSegments: 6,
  });
  podTrimGeo.rotateX(-Math.PI / 2);
  podTrimGeo.translate(0, podH + 0.16, 0);
  siteGroup.add(new THREE.Mesh(podTrimGeo, bronzeMat));
  disposables.push(podTrimGeo);

  // Triple-Height Glazed Arrival Atrium (East 2/3 of South Podium + East Corner Return — Pages 2 & 3!)
  const atriumGlassGeo = new THREE.BoxGeometry(27.8, podH - 0.5, 0.5);
  atriumGlassGeo.translate(6.9, podH / 2 + 0.26, 10.12);
  const atriumGlowGeo = new THREE.BoxGeometry(27.2, podH - 0.9, 0.45);
  atriumGlowGeo.translate(6.9, podH / 2 + 0.26, 9.72);
  const eastReturnGlassGeo = new THREE.BoxGeometry(0.5, podH - 0.5, 14.8);
  eastReturnGlassGeo.translate(20.92, podH / 2 + 0.26, 2.4);
  const eastReturnGlowGeo = new THREE.BoxGeometry(0.45, podH - 0.9, 14.2);
  eastReturnGlowGeo.translate(20.52, podH / 2 + 0.26, 2.4);
  siteGroup.add(
    new THREE.Mesh(atriumGlowGeo, interiorCoreMat),
    new THREE.Mesh(atriumGlassGeo, glassMat),
    new THREE.Mesh(eastReturnGlowGeo, interiorCoreMat),
    new THREE.Mesh(eastReturnGlassGeo, glassMat),
  );
  disposables.push(atriumGlassGeo, atriumGlowGeo, eastReturnGlassGeo, eastReturnGlowGeo);

  // Vertical Fluted Timber-Bronze Architectural Fins (44 South fins + 22 East fins — exact match to Pages 2 & 3!)
  const southFinCount = 44;
  const eastFinCount = 22;
  const finGeo = new THREE.BoxGeometry(0.14, podH - 0.2, 0.44);
  const finInst = new THREE.InstancedMesh(finGeo, bronzeMat, southFinCount + eastFinCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < southFinCount; i++) {
    dummy.position.set(-6.6 + i * 0.635, podH / 2 + 0.26, 10.42);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    finInst.setMatrixAt(i, dummy.matrix);
  }
  for (let j = 0; j < eastFinCount; j++) {
    dummy.position.set(21.18, podH / 2 + 0.26, -4.8 + j * 0.68);
    dummy.rotation.set(0, Math.PI / 2, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    finInst.setMatrixAt(southFinCount + j, dummy.matrix);
  }
  finInst.instanceMatrix.needsUpdate = true;
  finInst.computeBoundingSphere();
  siteGroup.add(finInst);
  disposables.push(finGeo);

  // Podium Signage Plaque ("LA MARQUE BY LILAMANI") integrated on South-East Bronze Louvers (Page 2 & 3)
  const signGeo = new THREE.PlaneGeometry(7.8, 1.95);
  const signMat = new THREE.MeshStandardMaterial({
    map: textures.signageMap,
    emissive: new THREE.Color(0xd9b06d),
    emissiveMap: textures.signageMap,
    emissiveIntensity: 0.42,
    roughness: 0.34,
    metalness: 0.48,
  });
  const signMesh = new THREE.Mesh(signGeo, signMat);
  signMesh.position.set(8.8, podH - 1.5, 10.68);
  siteGroup.add(signMesh);
  disposables.push(signGeo, signMat);

  // Sculpted Porte-Cochère Arrival Canopy at East Entrance & North Pick-Up/Drop-Off (Page 6)
  const canopyGeo = new THREE.BoxGeometry(6.8, 0.46, 11.4);
  canopyGeo.translate(23.8, 4.4, 2.5);
  const canopyTrimGeo = new THREE.BoxGeometry(7.0, 0.22, 11.6);
  canopyTrimGeo.translate(23.8, 4.65, 2.5);
  const canopySoffitGeo = new THREE.PlaneGeometry(5.6, 10.2);
  canopySoffitGeo.rotateX(Math.PI / 2);
  canopySoffitGeo.translate(23.8, 4.15, 2.5);
  const soffitGlowMat = new THREE.MeshStandardMaterial({
    color: 0xe8d5b8,
    emissive: new THREE.Color(0xffbe68),
    emissiveIntensity: 0.4,
    roughness: 0.55,
  });
  siteGroup.add(
    new THREE.Mesh(canopyGeo, travertineMat),
    new THREE.Mesh(canopyTrimGeo, bronzeMat),
    new THREE.Mesh(canopySoffitGeo, soffitGlowMat),
  );
  disposables.push(canopyGeo, canopyTrimGeo, canopySoffitGeo, soffitGlowMat);

  for (const pz of [-2.4, 7.4]) {
    const colGeo = new THREE.CylinderGeometry(0.28, 0.36, 4.4, 14);
    colGeo.translate(26.6, 2.2, pz);
    siteGroup.add(new THREE.Mesh(colGeo, travertineMat));
    disposables.push(colGeo);
  }

  // Entrance Gate Pillars along 12m TPS Road (East Entry/Exit) & 40m BRTS Road (SW Exit, Page 6)
  const gateSpecs: [number, number, number][] = [
    [34.5, -14.0, 0],
    [34.5, -6.5, 0],
    [-26.0, 32.5, Math.PI / 2],
    [-19.5, 32.5, Math.PI / 2],
  ];
  for (const [gx, gz, rot] of gateSpecs) {
    const gPillar = new THREE.BoxGeometry(1.1, 3.6, 1.1);
    gPillar.rotateY(rot);
    gPillar.translate(gx, 1.8, gz);
    const gCap = new THREE.BoxGeometry(1.24, 0.18, 1.24);
    gCap.rotateY(rot);
    gCap.translate(gx, 3.68, gz);
    siteGroup.add(new THREE.Mesh(gPillar, travertineMat), new THREE.Mesh(gCap, bronzeMat));
    disposables.push(gPillar, gCap);
  }

  // Sculpted Luxury Sedans along South-East Arrival Drive & East Porte-Cochère
  const car1 = createLuxuryCar(0x181c24, textures, disposables);
  car1.position.set(24.2, 0.26, 2.4);
  car1.rotation.y = 0;
  const car2 = createLuxuryCar(0xc7bfb2, textures, disposables);
  car2.position.set(16.5, 0.26, 19.2);
  car2.rotation.y = Math.PI / 2;
  siteGroup.add(car1, car2);

  // Architectural Bollard Path Lights flanking South promenade & East arrival loop
  const bollardCoords: [number, number][] = [
    [-16.5, 16.5],
    [-11.5, 16.5],
    [-6.5, 16.5],
    [-1.5, 16.5],
    [3.5, 16.5],
    [8.5, 16.5],
    [13.5, 16.5],
    [26.5, 10.5],
    [26.5, -5.5],
  ];
  const bollardBodyGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.76, 8);
  bollardBodyGeo.translate(0, 0.38, 0);
  const bollardHeadGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.16, 8);
  bollardHeadGeo.translate(0, 0.72, 0);
  const bollardBodyMat = new THREE.MeshStandardMaterial({
    color: 0x22252b,
    roughness: 0.4,
    metalness: 0.8,
  });
  const bollardGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff2d2,
    emissive: new THREE.Color(0xffbd64),
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const bollardBodyInst = new THREE.InstancedMesh(bollardBodyGeo, bollardBodyMat, bollardCoords.length);
  const bollardHeadInst = new THREE.InstancedMesh(bollardHeadGeo, bollardGlowMat, bollardCoords.length);
  bollardCoords.forEach(([bx, bz], idx) => {
    dummy.position.set(bx, 0.26, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    bollardBodyInst.setMatrixAt(idx, dummy.matrix);
    bollardHeadInst.setMatrixAt(idx, dummy.matrix);
  });
  bollardBodyInst.instanceMatrix.needsUpdate = true;
  bollardHeadInst.instanceMatrix.needsUpdate = true;
  bollardBodyInst.computeBoundingSphere();
  bollardHeadInst.computeBoundingSphere();
  siteGroup.add(bollardBodyInst, bollardHeadInst);
  disposables.push(bollardBodyGeo, bollardHeadGeo, bollardBodyMat, bollardGlowMat);

  // Botanical Perimeter Trees along Plot & Common Plot (Page 6 Green Border)
  const compoundTrees: [number, number, number][] = [
    [-33, 28, 0.26],
    [-26, 28, 0.26],
    [-4, 29, 0.26],
    [10, 29, 0.26],
    [24, 28, 0.26],
    [33, 22, 0.26],
    [33, 8, 0.26],
    [33, -18, 0.26],
    [-33, 12, 0.26],
    [-33, -8, 0.26],
    [-22, -26, 0.26],
    [-8, -32, 0.26],
    [6, -34, 0.26],
    [20, -34, 0.26],
  ];
  const { trunkGeo: cTrunkGeo, crownGeo: cCrownGeo } = createOrganicTreeGeometries();
  const cTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.92 });
  const cWindUniform = { value: 0 };
  const cCrownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    envMapIntensity: 0.22,
  });
  applyWindSwayShader(cCrownMat, cWindUniform, 0.085);
  const cShGeo = new THREE.PlaneGeometry(5.8, 5.8);
  cShGeo.rotateX(-Math.PI / 2);
  cShGeo.translate(0, 0.03, 0);
  const cShMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const cUplightGeo = new THREE.PlaneGeometry(4.2, 4.2);
  cUplightGeo.rotateX(-Math.PI / 2);
  cUplightGeo.translate(0, 0.04, 0);
  const cUplightMat = new THREE.MeshBasicMaterial({
    map: textures.warmGlowPoolMap,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const cTrunkInst = new THREE.InstancedMesh(cTrunkGeo, cTrunkMat, compoundTrees.length);
  const cCrownInst = new THREE.InstancedMesh(cCrownGeo, cCrownMat, compoundTrees.length);
  const cShInst = new THREE.InstancedMesh(cShGeo, cShMat, compoundTrees.length);
  const cUpInst = new THREE.InstancedMesh(cUplightGeo, cUplightMat, compoundTrees.length);
  const tColor = new THREE.Color();

  compoundTrees.forEach(([tx, tz, ty], idx) => {
    const s = 0.88 + (idx % 3) * 0.14;
    dummy.position.set(tx, ty, tz);
    dummy.rotation.set(0, idx * 1.15, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    cTrunkInst.setMatrixAt(idx, dummy.matrix);
    cCrownInst.setMatrixAt(idx, dummy.matrix);
    cShInst.setMatrixAt(idx, dummy.matrix);
    cUpInst.setMatrixAt(idx, dummy.matrix);
    tColor.setHSL(0.25 + ((idx % 5) - 2) * 0.014, 0.46, 0.19 + (idx % 4) * 0.026, THREE.SRGBColorSpace);
    cCrownInst.setColorAt(idx, tColor);
  });
  cTrunkInst.instanceMatrix.needsUpdate = true;
  cCrownInst.instanceMatrix.needsUpdate = true;
  cShInst.instanceMatrix.needsUpdate = true;
  cUpInst.instanceMatrix.needsUpdate = true;
  if (cCrownInst.instanceColor) cCrownInst.instanceColor.needsUpdate = true;
  cTrunkInst.computeBoundingSphere();
  cCrownInst.computeBoundingSphere();
  cShInst.computeBoundingSphere();
  cUpInst.computeBoundingSphere();
  siteGroup.add(cShInst, cUpInst, cTrunkInst, cCrownInst);
  disposables.push(cTrunkGeo, cCrownGeo, cTrunkMat, cCrownMat, cShGeo, cShMat, cUplightGeo, cUplightMat);

  group.add(siteGroup);

  // =========================================================================
  // 2. AMENITY CLUB LEVELS (Floors 3-4, Y = 9.3m to 21.5m — Pages 9-10)
  // =========================================================================
  const amenityGroup = new THREE.Group();
  amenityGroup.name = 'AmenityClubLevels';
  const amenY = config.podiumHeightM;
  const amenH = config.amenityHeightM;

  for (const sy of [amenY, amenY + amenH * 0.5, amenY + amenH - 0.35]) {
    const clubSlabShape = makeBrochureTowerShape(-0.15, 0.5, 0.38);
    const sGeo = new THREE.ExtrudeGeometry(clubSlabShape, {
      depth: 0.38,
      bevelEnabled: false,
      curveSegments: 8,
    });
    sGeo.rotateX(-Math.PI / 2);
    sGeo.translate(0, sy, 0);
    amenityGroup.add(new THREE.Mesh(sGeo, travertineMat));
    disposables.push(sGeo);
  }

  const clubGlassShape = makeBrochureTowerShape(0.45, 0, 0.35);
  const clubGlassGeo = new THREE.ExtrudeGeometry(clubGlassShape, {
    depth: amenH - 0.5,
    bevelEnabled: false,
    curveSegments: 8,
  });
  clubGlassGeo.rotateX(-Math.PI / 2);
  clubGlassGeo.translate(0, amenY + 0.25, 0);

  const clubCoreShape = makeBrochureTowerShape(1.15, 0, 0.32);
  const clubCoreGeo = new THREE.ExtrudeGeometry(clubCoreShape, {
    depth: amenH - 0.8,
    bevelEnabled: false,
    curveSegments: 8,
  });
  clubCoreGeo.rotateX(-Math.PI / 2);
  clubCoreGeo.translate(0, amenY + 0.4, 0);
  const cPos = clubCoreGeo.attributes.position;
  const cUv = clubCoreGeo.attributes.uv;
  if (cPos && cUv) {
    for (let i = 0; i < cPos.count; i++) {
      const vx = cPos.getX(i);
      const vy = cPos.getY(i);
      const vz = cPos.getZ(i);
      cUv.setXY(i, (vx + vz) * 0.042, ((vy - amenY) / Math.max(1, amenH)) * 2.0);
    }
    cUv.needsUpdate = true;
  }

  // Structural piers & bronze mullions around Amenity Club (matching Page 2 & 3)
  const clubFinGeo = new THREE.BoxGeometry(0.18, amenH - 0.4, 0.38);
  for (let fx = -19.2; fx <= 19.2; fx += 4.8) {
    const cf = new THREE.Mesh(clubFinGeo, bronzeMat);
    cf.position.set(fx, amenY + amenH / 2, 10.05);
    amenityGroup.add(cf);
  }
  disposables.push(clubFinGeo);

  amenityGroup.add(
    new THREE.Mesh(clubCoreGeo, interiorCoreMat),
    new THREE.Mesh(clubGlassGeo, glassMat),
  );
  disposables.push(clubGlassGeo, clubCoreGeo);

  // Page 10 North Swimming Pool (16.48 x 6.48m) + Children's Pool (6.44 x 5.78m) at Y = 15.6m
  const clubPoolDeckGeo = new THREE.BoxGeometry(18.5, 0.42, 15.4);
  clubPoolDeckGeo.translate(8.2, amenY + amenH * 0.5 + 0.22, -13.8);
  const mainPoolWaterGeo = new THREE.PlaneGeometry(16.2, 6.2);
  mainPoolWaterGeo.rotateX(-Math.PI / 2);
  mainPoolWaterGeo.translate(8.2, amenY + amenH * 0.5 + 0.46, -18.0);
  const kidsPoolWaterGeo = new THREE.PlaneGeometry(6.2, 5.4);
  kidsPoolWaterGeo.rotateX(-Math.PI / 2);
  kidsPoolWaterGeo.translate(3.0, amenY + amenH * 0.5 + 0.46, -11.6);
  amenityGroup.add(
    new THREE.Mesh(clubPoolDeckGeo, travertineMat),
    new THREE.Mesh(mainPoolWaterGeo, waterMat),
    new THREE.Mesh(kidsPoolWaterGeo, waterMat),
  );
  disposables.push(clubPoolDeckGeo, mainPoolWaterGeo, kidsPoolWaterGeo);

  group.add(amenityGroup);

  // =========================================================================
  // 3. ARCHITECTURAL TRAVERTINE & GLASS TOWER (FLOORS 5-29, ~21.5m to ~120.5m)
  // =========================================================================
  const towerFloorsGroup = new THREE.Group();
  towerFloorsGroup.name = 'ResidentialFloors';

  const typicalGeos = createFloorUnitGeometries(config.floorHeightM, 'typical');
  const refugeGeos = createFloorUnitGeometries(config.floorHeightM, 'refugeBalcony');
  const skipGeos = createFloorUnitGeometries(config.floorHeightM, 'skip');
  const penthouseGeos = createFloorUnitGeometries(config.floorHeightM, 'penthouse');

  for (const gSet of [typicalGeos, refugeGeos, skipGeos, penthouseGeos]) {
    disposables.push(
      gSet.frameGeo,
      gSet.bronzeTrimGeo,
      gSet.glassGeo,
      gSet.railGeo,
      gSet.planterGeo,
      gSet.coreGeo,
    );
  }

  // Instanced champagne-bronze vertical window mullions wrapping all 4 elevations
  const finCoords: [number, number][] = [
    [-18.3, 9.55],
    [-11.8, 9.55],
    [-7.1, 9.55],
    [-2.4, 9.55],
    [2.4, 9.55],
    [7.1, 9.55],
    [11.8, 9.55],
    [18.6, 9.55],
    [20.35, 3.0],
    [20.35, -1.4],
    [-20.35, 3.0],
    [-20.35, -1.4],
  ];
  const resFinTotal = floors.length * finCoords.length;
  const resFinGeo = new THREE.BoxGeometry(0.12, config.floorHeightM - 0.1, 0.28);
  const resFinInst = new THREE.InstancedMesh(resFinGeo, bronzeMat, resFinTotal);
  disposables.push(resFinGeo);

  const floorGroups = new Map<number, THREE.Group>();
  const floorBaseElevations = new Map<number, number>();
  const hoverRingGeo = new THREE.BoxGeometry(43.2, 0.48, 33.4);
  const hoverRingMesh = new THREE.Mesh(hoverRingGeo, highlightMat);
  hoverRingMesh.visible = false;
  group.add(hoverRingMesh);
  disposables.push(hoverRingGeo);

  const colliderGeo = new THREE.BoxGeometry(43.0, config.floorHeightM, 33.0);
  const colliderMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(colliderGeo, colliderMat);

  const skyTreeTrunk = new THREE.CylinderGeometry(0.1, 0.16, 1.8, 6);
  skyTreeTrunk.translate(0, 1.15, 0);
  const skyTreeCrown = new THREE.IcosahedronGeometry(1.15, 1);
  skyTreeCrown.scale(1.2, 0.9, 1.2);
  skyTreeCrown.translate(0, 2.35, 0);
  const skyTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.9 });
  disposables.push(skyTreeTrunk, skyTreeCrown, skyTrunkMat);

  const refugeBalconyFloors = new Set([5, 9, 13, 21, 25]);

  floors.forEach((floor, fIdx) => {
    const fGroup = new THREE.Group();
    fGroup.name = `Floor_${floor.floorNumber}`;
    fGroup.position.y = floor.elevationM;
    floorBaseElevations.set(floor.floorNumber, floor.elevationM);

    const gSet = floor.isSkipFloor
      ? skipGeos
      : floor.isPenthouse
        ? penthouseGeos
        : refugeBalconyFloors.has(floor.floorNumber)
          ? refugeGeos
          : typicalGeos;

    const frameMesh = new THREE.Mesh(gSet.frameGeo, travertineMat);
    frameMesh.castShadow = !isSoftwareGl;
    frameMesh.receiveShadow = !isSoftwareGl;

    const bronzeMesh = new THREE.Mesh(gSet.bronzeTrimGeo, bronzeMat);
    const coreMesh = new THREE.Mesh(gSet.coreGeo, interiorCoreMat);
    const glassMesh = new THREE.Mesh(gSet.glassGeo, glassMat);
    const railMesh = new THREE.Mesh(gSet.railGeo, railGlassMat);
    const planterMesh = new THREE.Mesh(gSet.planterGeo, planterMat);

    fGroup.add(frameMesh, bronzeMesh, coreMesh, glassMesh, railMesh, planterMesh);

    if (floor.isSkipFloor) {
      for (const tx of [-13.5, 13.5]) {
        const st = new THREE.Mesh(skyTreeTrunk, skyTrunkMat);
        const sc = new THREE.Mesh(skyTreeCrown, planterMat);
        st.scale.setScalar(0.65);
        sc.scale.setScalar(0.65);
        st.position.set(tx, 0.34, 8.8);
        sc.position.set(tx, 0.34, 8.8);
        fGroup.add(st, sc);
      }
    }

    const proxy = new THREE.Mesh(colliderGeo, colliderMat);
    proxy.position.set(0, config.floorHeightM / 2, -5.2);
    proxy.layers.set(1);
    proxy.userData.floorNumber = floor.floorNumber;
    fGroup.add(proxy);
    raycastTargets.push(proxy);

    towerFloorsGroup.add(fGroup);
    floorGroups.set(floor.floorNumber, fGroup);

    finCoords.forEach(([fx, fz], j) => {
      const idx = fIdx * finCoords.length + j;
      dummy.position.set(fx, floor.elevationM + config.floorHeightM / 2, fz);
      dummy.rotation.set(0, Math.abs(fx) > 19.5 ? Math.PI / 2 : 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      resFinInst.setMatrixAt(idx, dummy.matrix);
    });
  });

  resFinInst.instanceMatrix.needsUpdate = true;
  resFinInst.computeBoundingSphere();
  towerFloorsGroup.add(resFinInst);

  // Sculpted Rooftop Crown with Twin Double-Height Penthouse Portals (Pages 2-5!)
  const topFloor = floors[floors.length - 1];
  const crownY = (topFloor?.elevationM ?? 116.5) + config.floorHeightM;
  const roofGroup = new THREE.Group();
  roofGroup.name = 'RooftopCrown';
  roofGroup.position.y = crownY;

  const crownSlabShape = makeBrochureTowerShape(0.2, 0.45, 0.38);
  const crownSlabGeo = new THREE.ExtrudeGeometry(crownSlabShape, {
    depth: 0.48,
    bevelEnabled: false,
    curveSegments: 8,
  });
  crownSlabGeo.rotateX(-Math.PI / 2);

  // Twin brochure Penthouse Crown Portals rising above Floor 29 (Pages 2, 4, 5)
  const leftPortalFrameGeo = new THREE.BoxGeometry(10.6, 3.6, 11.2);
  leftPortalFrameGeo.translate(-10.2, 1.9, 2.0);
  const rightPortalFrameGeo = new THREE.BoxGeometry(10.6, 3.6, 11.2);
  rightPortalFrameGeo.translate(10.2, 1.9, 2.0);
  const portalGlassLeftGeo = new THREE.BoxGeometry(8.8, 2.9, 11.5);
  portalGlassLeftGeo.translate(-10.2, 1.8, 2.1);
  const portalGlassRightGeo = new THREE.BoxGeometry(8.8, 2.9, 11.5);
  portalGlassRightGeo.translate(10.2, 1.8, 2.1);

  const northCrownGeo = new THREE.BoxGeometry(18.2, 2.6, 14.8);
  northCrownGeo.translate(8.15, 1.45, -13.5);
  const crownTrimGeo = new THREE.BoxGeometry(41.2, 0.28, 12.0);
  crownTrimGeo.translate(0, 3.75, 2.0);

  const pergolaFinGeo = new THREE.BoxGeometry(0.18, 0.42, 11.2);
  for (let px = -4.2; px <= 4.2; px += 1.4) {
    const pf = new THREE.Mesh(pergolaFinGeo, bronzeMat);
    pf.position.set(px, 2.8, 2.0);
    roofGroup.add(pf);
  }
  const crownStripGeo = new THREE.BoxGeometry(38.0, 0.08, 0.14);
  crownStripGeo.translate(0, 3.58, 7.95);

  roofGroup.add(
    new THREE.Mesh(crownSlabGeo, travertineMat),
    new THREE.Mesh(leftPortalFrameGeo, travertineMat),
    new THREE.Mesh(rightPortalFrameGeo, travertineMat),
    new THREE.Mesh(portalGlassLeftGeo, glassMat),
    new THREE.Mesh(portalGlassRightGeo, glassMat),
    new THREE.Mesh(northCrownGeo, travertineMat),
    new THREE.Mesh(crownTrimGeo, bronzeMat),
    new THREE.Mesh(crownStripGeo, soffitGlowMat),
  );
  disposables.push(
    crownSlabGeo,
    leftPortalFrameGeo,
    rightPortalFrameGeo,
    portalGlassLeftGeo,
    portalGlassRightGeo,
    northCrownGeo,
    crownTrimGeo,
    pergolaFinGeo,
    crownStripGeo,
  );
  towerFloorsGroup.add(roofGroup);

  // Animated Central Core Scenic Lift Cab rising between West & East Foyers
  const shaftGeo = new THREE.BoxGeometry(2.4, crownY - 2.0, 1.6);
  shaftGeo.translate(-2.0, (crownY - 2.0) / 2 + 1.0, -4.8);
  const cabGeo = new THREE.BoxGeometry(2.0, 2.8, 1.3);
  const cabGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffeacc,
    emissive: new THREE.Color(0xffc878),
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.35,
  });
  const elevatorCab = new THREE.Mesh(cabGeo, cabGlowMat);
  elevatorCab.position.set(-2.0, 24, -4.8);
  const shaftMesh = new THREE.Mesh(shaftGeo, railGlassMat);
  towerFloorsGroup.add(shaftMesh, elevatorCab);
  disposables.push(shaftGeo, cabGeo, cabGlowMat);

  group.add(towerFloorsGroup);

  const applyFloorSlice = (activeFloor: number | null) => {
    if (activeFloor === null) {
      floors.forEach((f, fIdx) => {
        const fg = floorGroups.get(f.floorNumber);
        if (fg) {
          fg.visible = true;
          fg.position.y = f.elevationM;
        }
        finCoords.forEach(([fx, fz], j) => {
          const idx = fIdx * finCoords.length + j;
          dummy.position.set(fx, f.elevationM + config.floorHeightM / 2, fz);
          dummy.rotation.set(0, Math.abs(fx) > 19.5 ? Math.PI / 2 : 0, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          resFinInst.setMatrixAt(idx, dummy.matrix);
        });
      });
      resFinInst.instanceMatrix.needsUpdate = true;
      roofGroup.visible = true;
      shaftMesh.visible = true;
      elevatorCab.visible = true;
      return;
    }

    floors.forEach((f, fIdx) => {
      const fg = floorGroups.get(f.floorNumber);
      const visible = f.floorNumber < activeFloor;
      if (fg) {
        fg.visible = visible;
        fg.position.y = f.elevationM;
      }
      finCoords.forEach(([fx, fz], j) => {
        const idx = fIdx * finCoords.length + j;
        if (visible) {
          dummy.position.set(fx, f.elevationM + config.floorHeightM / 2, fz);
          dummy.rotation.set(0, Math.abs(fx) > 19.5 ? Math.PI / 2 : 0, 0);
          dummy.scale.setScalar(1);
        } else {
          dummy.position.set(0, -500, 0);
          dummy.scale.setScalar(0);
        }
        dummy.updateMatrix();
        resFinInst.setMatrixAt(idx, dummy.matrix);
      });
    });
    resFinInst.instanceMatrix.needsUpdate = true;
    roofGroup.visible = false;
    shaftMesh.visible = false;
    elevatorCab.visible = false;
    hoverRingMesh.visible = false;
  };

  const setHoveredFloor = (floorNumber: number | null) => {
    if (floorNumber === null) {
      hoverRingMesh.visible = false;
      return;
    }
    const baseY = floorBaseElevations.get(floorNumber);
    if (baseY === undefined) {
      hoverRingMesh.visible = false;
      return;
    }
    hoverRingMesh.position.set(0, baseY + 0.24, -5.2);
    hoverRingMesh.visible = true;
  };

  const updateAtmosphere = (nightFactor: number, lampIntensity: number) => {
    interiorCoreMat.emissiveIntensity = 0.44 + lampIntensity * 0.68;
    waterMat.emissiveIntensity = 0.16 + nightFactor * 0.52;
    signMat.emissiveIntensity = 0.28 + lampIntensity * 0.82;
    soffitGlowMat.emissiveIntensity = 0.26 + lampIntensity * 0.82;
    bollardGlowMat.emissiveIntensity = 0.3 + lampIntensity * 1.35;
    cUplightMat.opacity = 0.18 + lampIntensity * 0.42;
    cabGlowMat.emissiveIntensity = 0.46 + lampIntensity * 1.0;
  };

  const pDummy = new THREE.Object3D();
  const updateAnimation = (elapsedS: number, dt = 0.016) => {
    cWindUniform.value = elapsedS;
    animatedWaterNormal.offset.set(elapsedS * 0.04, elapsedS * 0.025);

    stepFountainParticles(fountainParticles, dt);
    for (let i = 0; i < fountainParticles.length; i++) {
      const p = fountainParticles[i];
      const lifeRatio = 1 - p.age / p.maxAge;
      pDummy.position.set(p.x, p.y, p.z - 0.5);
      pDummy.scale.setScalar(0.55 + lifeRatio * 0.65);
      pDummy.updateMatrix();
      dropletInst.setMatrixAt(i, pDummy.matrix);
    }
    dropletInst.instanceMatrix.needsUpdate = true;

    rippleMeshes.forEach((rm, idx) => {
      const phase = (elapsedS * 0.9 + idx * 0.21) % 1;
      rm.scale.setScalar(0.5 + phase * 2.6);
    });
    rippleMat.opacity = 0.34;

    const minElY = 4.5;
    const maxElY = Math.max(28, crownY - 6.0);
    const travelT = 0.5 - 0.5 * Math.cos(elapsedS * 0.26);
    elevatorCab.position.y = minElY + (maxElY - minElY) * travelT;
  };
  updateAnimation(0, 0.016);

  return {
    group,
    raycastTargets,
    floorCount: floors.length,
    applyFloorSlice,
    setHoveredFloor,
    updateAtmosphere,
    updateAnimation,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
