import * as THREE from 'three';
import type { FloorSpec, ProjectConfig, UnitFocusFilter } from '../types/project';
import type { ProceduralTextureSet } from './proceduralTextures';

export interface CutawayInteriorHandles {
  group: THREE.Group;
  setElevation: (
    y: number,
    floorOrIsDuplex: boolean | Pick<FloorSpec, 'isDuplex' | 'isDuplexUpper' | 'isSkipFloor' | 'isPenthouse' | 'floorNumber'>,
    unitFocus?: UnitFocusFilter,
  ) => void;
  setInteriorEnclosure: (isInside: boolean) => void;
  setBlueprintTexture: (dataUrl: string | null) => void;
  updateAtmosphere: (lampIntensity: number) => void;
  updateAnimation: (elapsedS: number) => void;
  dispose: () => void;
}

export function buildCutawayInterior(
  config: ProjectConfig,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): CutawayInteriorHandles {
  const group = new THREE.Group();
  group.name = 'CutawayInteriorRoot';
  group.visible = false;

  const disposables: Array<{ dispose: () => void }> = [];

  // =========================================================================
  // CALIBRATED ZERO-GLARE PHOTOREAL INTERIOR MATERIALS
  // =========================================================================
  const marbleFloorMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4eee4,
    map: textures.marbleMap,
    normalMap: textures.marbleNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    aoMap: textures.marbleAo,
    aoMapIntensity: 0.42,
    roughnessMap: textures.marbleRoughness,
    roughness: 0.42,
    metalness: 0.02,
    clearcoat: 0.14,
    clearcoatRoughness: 0.34,
    envMapIntensity: 0.34,
  });

  const parquetMat = new THREE.MeshStandardMaterial({
    color: 0xe6d7c4,
    map: textures.parquetMap,
    normalMap: textures.parquetNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.54,
    metalness: 0.03,
    envMapIntensity: 0.26,
  });

  const emeraldIslandMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.emeraldMarbleMap,
    normalMap: textures.emeraldMarbleNormal,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughness: 0.34,
    metalness: 0.04,
    clearcoat: 0.22,
    clearcoatRoughness: 0.26,
    envMapIntensity: 0.34,
  });

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xe8dfd1,
    map: textures.travertineMap,
    normalMap: textures.travertineNormal,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.24,
  });

  const wallCapMat = new THREE.MeshStandardMaterial({
    color: 0x18191e,
    roughness: 0.52,
    metalness: 0.22,
  });

  const walnutMat = new THREE.MeshStandardMaterial({
    color: 0xf4e8dc,
    map: textures.walnutMap,
    normalMap: textures.walnutNormal,
    normalScale: new THREE.Vector2(0.46, 0.46),
    roughness: 0.52,
    metalness: 0.05,
    envMapIntensity: 0.28,
  });

  const bronzeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(config.bronzeColor),
    metalness: 0.82,
    roughness: 0.28,
    anisotropy: 0.45,
    clearcoat: 0.22,
    envMapIntensity: 0.65,
  });

  const copperTubMat = new THREE.MeshPhysicalMaterial({
    color: 0x875235,
    metalness: 0.8,
    roughness: 0.26,
    clearcoat: 0.28,
    envMapIntensity: 0.65,
  });

  const fabricCreamMat = new THREE.MeshPhysicalMaterial({
    color: 0xede6da,
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.45,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color(0xf6efe2),
    envMapIntensity: 0.22,
  });

  const fabricTaupeMat = new THREE.MeshPhysicalMaterial({
    color: 0x7a6d5f,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.42,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color(0xd8cab8),
    envMapIntensity: 0.2,
  });

  const pillowSageMat = new THREE.MeshPhysicalMaterial({
    color: 0x838f7e,
    roughness: 0.9,
    sheen: 0.42,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0xcdd8c7),
    envMapIntensity: 0.2,
  });

  const billiardsGreenMat = new THREE.MeshStandardMaterial({
    color: 0x1e5c40,
    roughness: 0.92,
    metalness: 0.0,
  });

  const rugMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2ece0,
    map: textures.rugMap,
    normalMap: textures.rugNormal,
    normalScale: new THREE.Vector2(0.08, 0.08),
    roughness: 0.95,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.88,
    sheenColor: new THREE.Color(0xf6efe2),
    envMapIntensity: 0.18,
  });

  const teakMat = new THREE.MeshStandardMaterial({
    color: 0xc9a882,
    map: textures.travertineMap,
    normalMap: textures.travertineNormal,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness: 0.68,
    metalness: 0.03,
    envMapIntensity: 0.26,
  });

  const sheerCurtainMat = new THREE.MeshPhysicalMaterial({
    color: 0xf5efe4,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    envMapIntensity: 0.22,
  });

  const warmPoolMat = new THREE.MeshBasicMaterial({
    map: textures.warmGlowPoolMap,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const windowGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x95b8cc,
    metalness: 0.04,
    roughness: 0.12,
    clearcoat: 0.3,
    envMapIntensity: 0.32,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });

  const pianoLacquerMat = new THREE.MeshPhysicalMaterial({
    color: 0xeae4d9,
    roughness: 0.22,
    metalness: 0.04,
    clearcoat: 0.45,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.34,
  });

  const darkScreenMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0d12,
    roughness: 0.12,
    clearcoat: 0.85,
    envMapIntensity: 0.3,
  });

  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffeacc,
    emissive: new THREE.Color(0xffb85e),
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });

  const onyxMat = new THREE.MeshStandardMaterial({
    color: 0xdfb97e,
    map: textures.onyxEmissiveMap,
    emissive: new THREE.Color(0xffb450),
    emissiveMap: textures.onyxEmissiveMap,
    emissiveIntensity: 0.48,
    roughness: 0.38,
  });

  const focusTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd9ba84,
    emissive: new THREE.Color(0xc8a875),
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });

  const spaNormal = textures.waterNormalMap.clone();
  spaNormal.needsUpdate = true;

  const waterSpaMat = new THREE.MeshPhysicalMaterial({
    color: 0x26899a,
    emissive: new THREE.Color(0x1da3b8),
    emissiveIntensity: 0.26,
    normalMap: spaNormal,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.14,
    clearcoat: 0.4,
    envMapIntensity: 0.48,
  });

  const aoShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });

  const oliveLeafMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b5332,
    roughness: 0.52,
    clearcoat: 0.24,
    envMapIntensity: 0.3,
  });

  disposables.push(
    marbleFloorMat,
    parquetMat,
    emeraldIslandMat,
    wallMat,
    wallCapMat,
    walnutMat,
    bronzeMat,
    copperTubMat,
    fabricCreamMat,
    fabricTaupeMat,
    pillowSageMat,
    billiardsGreenMat,
    rugMat,
    teakMat,
    sheerCurtainMat,
    warmPoolMat,
    windowGlassMat,
    pianoLacquerMat,
    darkScreenMat,
    lampGlowMat,
    onyxMat,
    focusTrimMat,
    spaNormal,
    waterSpaMat,
    aoShadowMat,
    oliveLeafMat,
  );

  // Helpers scoped to target Three.Group
  const wallH = 2.75;
  const addBox = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    rotY = 0,
    castShadow = false,
  ) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rotY !== 0) g.rotateY(rotY);
    g.translate(x, y, z);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = castShadow && !isSoftwareGl;
    m.receiveShadow = !isSoftwareGl;
    parent.add(m);
    disposables.push(g);
    return m;
  };

  const addWall = (
    parent: THREE.Object3D,
    x: number,
    z: number,
    w: number,
    d: number,
    mat: THREE.Material = wallMat,
    h = wallH,
    withCap = true,
  ) => {
    const m = addBox(parent, x, h / 2, z, w, h, d, mat, 0, true);
    if (withCap) {
      addBox(parent, x, h + 0.015, z, w + 0.02, 0.055, d + 0.02, wallCapMat);
    }
    return m;
  };

  const addShadowDecal = (parent: THREE.Object3D, x: number, z: number, w: number, d: number, y = 0.072) => {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    g.translate(x, y, z);
    parent.add(new THREE.Mesh(g, aoShadowMat));
    disposables.push(g);
  };

  const addBeveledBlock = (
    parent: THREE.Object3D,
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    bevel = 0.045,
    rotY = 0,
  ) => {
    const hw = Math.max(0.02, w / 2 - bevel);
    const hd = Math.max(0.02, d / 2 - bevel);
    const s = new THREE.Shape();
    s.moveTo(-hw, -hd);
    s.lineTo(hw, -hd);
    s.lineTo(hw, hd);
    s.lineTo(-hw, hd);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: Math.max(0.02, h - bevel * 2),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
    });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -(h - bevel * 2) / 2, 0);
    if (rotY !== 0) g.rotateY(rotY);
    g.translate(cx, cy, cz);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = !isSoftwareGl;
    m.receiveShadow = !isSoftwareGl;
    parent.add(m);
    disposables.push(g);
    return m;
  };

  const addWarmPool = (parent: THREE.Object3D, x: number, z: number, size: number, y = 0.078) => {
    const g = new THREE.PlaneGeometry(size, size);
    g.rotateX(-Math.PI / 2);
    g.translate(x, y, z);
    parent.add(new THREE.Mesh(g, warmPoolMat));
    disposables.push(g);
  };

  const potGeo = new THREE.CylinderGeometry(0.3, 0.21, 0.48, 12);
  potGeo.translate(0, 0.28, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.036, 0.058, 1.28, 7);
  trunkGeo.translate(0, 0.98, 0);
  const leafGeo = new THREE.SphereGeometry(0.24, 7, 5);
  leafGeo.scale(1.25, 0.28, 0.78);
  const globeLampGeo = new THREE.SphereGeometry(0.11, 12, 10);
  const chairSeatGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.08, 14);
  const chairBackGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.34, 14, 1, true, Math.PI * 0.2, Math.PI * 0.85);
  const barStoolBaseGeo = new THREE.CylinderGeometry(0.04, 0.16, 0.62, 10);
  const ringChandelierGeo = new THREE.TorusGeometry(0.88, 0.035, 10, 32);
  ringChandelierGeo.rotateX(Math.PI / 2);
  disposables.push(
    potGeo,
    trunkGeo,
    leafGeo,
    globeLampGeo,
    chairSeatGeo,
    chairBackGeo,
    barStoolBaseGeo,
    ringChandelierGeo,
  );

  const addPottedTree = (parent: THREE.Object3D, px: number, pz: number, scale = 1.0) => {
    const plant = new THREE.Group();
    plant.add(new THREE.Mesh(potGeo, wallMat), new THREE.Mesh(trunkGeo, teakMat));
    for (let li = 0; li < 14; li++) {
      const ang = (li / 14) * Math.PI * 2 + (li % 2) * 0.25;
      const tierY = 1.08 + (li % 4) * 0.22;
      const reach = 0.2 + (li % 3) * 0.15;
      const lf = new THREE.Mesh(leafGeo, oliveLeafMat);
      lf.position.set(Math.cos(ang) * reach, tierY, Math.sin(ang) * reach);
      lf.rotation.set(0.32, -ang, 0.18);
      plant.add(lf);
    }
    plant.position.set(px, 0.05, pz);
    plant.scale.setScalar(scale);
    addShadowDecal(parent, px, pz, 1.15 * scale, 1.15 * scale, 0.073);
    parent.add(plant);
  };

  const addRingPendant = (parent: THREE.Object3D, cx: number, cz: number, scale = 1.0, y = 2.42) => {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(ringChandelierGeo, lampGlowMat);
    const frame = new THREE.Mesh(ringChandelierGeo, bronzeMat);
    frame.position.y = 0.025;
    g.add(ring, frame);
    g.position.set(cx, y, cz);
    g.scale.setScalar(scale);
    parent.add(g);
  };

  const addSheerCurtains = (parent: THREE.Object3D, cx: number, cz: number, span: number, rotY = 0) => {
    const grp = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const offset = -span / 2 + (i / 5) * span;
      const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, wallH - 0.12, 8, 1, false, 0, Math.PI), sheerCurtainMat);
      fold.position.set(offset, wallH / 2, (i % 2) * 0.04);
      fold.rotation.y = i % 2 === 0 ? 0 : Math.PI;
      grp.add(fold);
      disposables.push(fold.geometry);
    }
    grp.rotation.y = rotY;
    grp.position.set(cx, 0.06, cz);
    parent.add(grp);
  };

  const addSculptedSofa = (
    parent: THREE.Object3D,
    cx: number,
    cz: number,
    len: number,
    depth: number,
    rotY = 0,
  ) => {
    const sofa = new THREE.Group();
    addBeveledBlock(sofa, 0, 0.14, 0, len, 0.12, depth, walnutMat, 0.02);
    const seatCount = 3;
    const segW = (len - 0.24) / seatCount;
    for (let i = 0; i < seatCount; i++) {
      const sx = -((seatCount - 1) * segW) / 2 + i * segW;
      addBeveledBlock(sofa, sx, 0.34, 0.08, segW - 0.04, 0.26, depth - 0.18, fabricCreamMat, 0.055);
      addBeveledBlock(sofa, sx, 0.62, -depth / 2 + 0.18, segW - 0.05, 0.42, 0.24, fabricCreamMat, 0.05);
    }
    // Side armrests + angled sage & taupe throw pillows
    addBeveledBlock(sofa, -len / 2 + 0.11, 0.44, 0, 0.2, 0.5, depth - 0.06, fabricCreamMat, 0.04);
    addBeveledBlock(sofa, len / 2 - 0.11, 0.44, 0, 0.2, 0.5, depth - 0.06, fabricCreamMat, 0.04);
    addBeveledBlock(sofa, -len / 2 + 0.42, 0.54, -0.14, 0.38, 0.34, 0.16, pillowSageMat, 0.035, 0.25);
    addBeveledBlock(sofa, len / 2 - 0.42, 0.54, -0.14, 0.38, 0.34, 0.16, fabricTaupeMat, 0.035, -0.25);
    sofa.rotation.y = rotY;
    sofa.position.set(cx, 0.05, cz);
    addShadowDecal(parent, cx, cz, len + 0.7, depth + 0.7, 0.072);
    parent.add(sofa);
  };

  const addCurvedSalonSofa = (parent: THREE.Object3D, cx: number, cz: number, rotY = 0) => {
    const sofa = new THREE.Group();
    const arcCount = 7;
    const rad = 1.65;
    for (let i = 0; i < arcCount; i++) {
      const ang = -Math.PI * 0.62 + (i / (arcCount - 1)) * Math.PI * 1.24;
      const sx = Math.sin(ang) * rad;
      const sz = Math.cos(ang) * rad;
      addBeveledBlock(sofa, sx, 0.3, sz, 0.72, 0.36, 0.88, fabricCreamMat, 0.06, ang);
      addBeveledBlock(sofa, Math.sin(ang) * (rad + 0.34), 0.56, Math.cos(ang) * (rad + 0.34), 0.72, 0.42, 0.24, fabricCreamMat, 0.05, ang);
      if (i % 2 === 1) {
        addBeveledBlock(sofa, Math.sin(ang) * (rad + 0.08), 0.54, Math.cos(ang) * (rad + 0.08), 0.36, 0.32, 0.14, i === 3 ? pillowSageMat : fabricTaupeMat, 0.03, ang);
      }
    }
    const tableGeo = new THREE.CylinderGeometry(0.68, 0.64, 0.34, 20);
    tableGeo.translate(0, 0.22, 0);
    sofa.add(new THREE.Mesh(tableGeo, wallMat));
    disposables.push(tableGeo);
    sofa.rotation.y = rotY;
    sofa.position.set(cx, 0.05, cz);
    addShadowDecal(parent, cx, cz, 4.4, 4.4, 0.072);
    parent.add(sofa);
  };

  const addDiningSet = (
    parent: THREE.Object3D,
    cx: number,
    cz: number,
    w: number,
    d: number,
    seatsPerSide = 3,
  ) => {
    addShadowDecal(parent, cx, cz, w + 1.4, d + 1.4, 0.072);
    addBeveledBlock(parent, cx, 0.76, cz, w, 0.08, d, windowGlassMat, 0.025);
    addBox(parent, cx - w * 0.26, 0.38, cz, 0.26, 0.7, 0.42, bronzeMat);
    addBox(parent, cx + w * 0.26, 0.38, cz, 0.26, 0.7, 0.42, bronzeMat);
    for (let i = 0; i < seatsPerSide; i++) {
      const ox = -w * 0.32 + (seatsPerSide > 1 ? (i / (seatsPerSide - 1)) * w * 0.64 : 0);
      for (const side of [-1, 1]) {
        const czChair = cz + side * (d / 2 + 0.34);
        const sMesh = new THREE.Mesh(chairSeatGeo, fabricTaupeMat);
        sMesh.position.set(cx + ox, 0.46, czChair);
        const bMesh = new THREE.Mesh(chairBackGeo, fabricTaupeMat);
        bMesh.position.set(cx + ox, 0.66, czChair);
        bMesh.rotation.y = side > 0 ? Math.PI * 0.6 : -Math.PI * 0.4;
        addBox(parent, cx + ox, 0.22, czChair, 0.06, 0.42, 0.06, bronzeMat);
        parent.add(sMesh, bMesh);
      }
    }
  };

  const addEmeraldKitchen = (
    parent: THREE.Object3D,
    ix: number,
    iz: number,
    iw: number,
    id: number,
    cx: number,
    cz: number,
    cw: number,
    cd: number,
    stools = 3,
  ) => {
    addShadowDecal(parent, ix, iz, iw + 0.7, id + 0.7, 0.072);
    addBeveledBlock(parent, ix, 0.5, iz, iw, 0.92, id, emeraldIslandMat, 0.025);
    addBox(parent, ix, 0.1, iz, iw - 0.1, 0.06, id - 0.1, lampGlowMat);
    addBeveledBlock(parent, cx, 0.48, cz, cw, 0.9, cd, emeraldIslandMat, 0.02);
    // Brass faucet + pendant globes + barstools
    addBox(parent, ix - iw * 0.24, 1.12, iz, 0.06, 0.34, 0.06, bronzeMat);
    addWarmPool(parent, ix, iz, 3.2);
    for (let s = 0; s < stools; s++) {
      const sx = ix - iw * 0.3 + (stools > 1 ? (s / (stools - 1)) * iw * 0.6 : 0);
      const sz = iz + id / 2 + 0.38;
      const base = new THREE.Mesh(barStoolBaseGeo, bronzeMat);
      base.position.set(sx, 0.31, sz);
      const top = new THREE.Mesh(chairSeatGeo, fabricTaupeMat);
      top.position.set(sx, 0.66, sz);
      parent.add(base, top);
    }
    for (const px of [ix - iw * 0.24, ix + iw * 0.24]) {
      const pMesh = new THREE.Mesh(globeLampGeo, lampGlowMat);
      pMesh.position.set(px, 2.15, iz);
      parent.add(pMesh);
    }
  };

  const addGrandPiano = (parent: THREE.Object3D, px: number, pz: number, rotY = 0.35) => {
    const piano = new THREE.Group();
    const pShape = new THREE.Shape();
    pShape.moveTo(-0.68, -0.82);
    pShape.lineTo(0.68, -0.82);
    pShape.lineTo(0.68, -0.18);
    pShape.bezierCurveTo(0.66, 0.28, 0.18, 0.42, 0.12, 0.84);
    pShape.bezierCurveTo(-0.22, 0.94, -0.68, 0.72, -0.68, 0.2);
    pShape.closePath();
    const pGeo = new THREE.ExtrudeGeometry(pShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    pGeo.rotateX(-Math.PI / 2);
    pGeo.translate(0, 0.62, 0);
    const body = new THREE.Mesh(pGeo, pianoLacquerMat);
    const lidGeo = new THREE.ExtrudeGeometry(pShape, { depth: 0.04, bevelEnabled: false });
    lidGeo.rotateX(-Math.PI / 2);
    lidGeo.rotateZ(0.32);
    lidGeo.translate(0.14, 0.92, 0);
    const lid = new THREE.Mesh(lidGeo, pianoLacquerMat);
    disposables.push(pGeo, lidGeo);
    piano.add(body, lid);
    // Keys + 3 legs + bench
    addBox(piano, 0, 0.68, 0.72, 1.18, 0.08, 0.22, darkScreenMat);
    for (const [lx, lz] of [[-0.55, 0.65], [0.55, 0.65], [-0.15, -0.62]] as [number, number][]) {
      addBox(piano, lx, 0.32, lz, 0.08, 0.62, 0.08, pianoLacquerMat);
    }
    addBeveledBlock(piano, 0, 0.42, 1.24, 0.92, 0.14, 0.4, fabricCreamMat, 0.025);
    addBox(piano, 0, 0.21, 1.24, 0.82, 0.38, 0.32, walnutMat);
    piano.rotation.y = rotY;
    piano.position.set(px, 0.05, pz);
    addShadowDecal(parent, px, pz, 2.4, 2.8, 0.072);
    parent.add(piano);
  };

  const addBed = (
    parent: THREE.Object3D,
    cx: number,
    cz: number,
    w: number,
    d: number,
    headSide: 'north' | 'south' | 'west' | 'east' = 'west',
  ) => {
    addBox(parent, cx, 0.085, cz, w + 1.5, 0.035, d + 1.5, rugMat);
    addShadowDecal(parent, cx, cz, w + 1.7, d + 1.7, 0.072);
    addBeveledBlock(parent, cx, 0.25, cz, w, 0.34, d, walnutMat, 0.025);
    addBeveledBlock(parent, cx, 0.48, cz, w - 0.14, 0.22, d - 0.14, fabricCreamMat, 0.055);
    const dx = headSide === 'west' ? 0.26 : headSide === 'east' ? -0.26 : 0;
    const dz = headSide === 'north' ? 0.26 : headSide === 'south' ? -0.26 : 0;
    addBeveledBlock(parent, cx + dx, 0.59, cz + dz, w - 0.42, 0.12, d - 0.42, fabricTaupeMat, 0.04);
    // 2 plump pillows + twin nightstands with alabaster globe lamps & warm floor pools
    const pOffX = headSide === 'west' ? -w * 0.3 : headSide === 'east' ? w * 0.3 : 0;
    const pOffZ = headSide === 'north' ? -d * 0.3 : headSide === 'south' ? d * 0.3 : 0;
    if (headSide === 'west' || headSide === 'east') {
      const hx = headSide === 'west' ? cx - w / 2 - 0.05 : cx + w / 2 + 0.05;
      addBox(parent, hx, 0.9, cz, 0.1, 1.32, w + 0.65, walnutMat);
      addBox(parent, hx + (headSide === 'west' ? 0.06 : -0.06), 0.98, cz, 0.04, 0.88, w * 0.72, onyxMat);
      for (const s of [-1, 1]) {
        addBeveledBlock(parent, cx + pOffX, 0.64, cz + s * 0.42, 0.42, 0.14, 0.66, fabricCreamMat, 0.04);
        const nz = cz + s * (d / 2 + 0.38);
        const nx = cx + (headSide === 'west' ? -w / 2 + 0.28 : w / 2 - 0.28);
        addBeveledBlock(parent, nx, 0.28, nz, 0.48, 0.42, 0.48, walnutMat, 0.02);
        const lamp = new THREE.Mesh(globeLampGeo, lampGlowMat);
        lamp.position.set(nx, 0.61, nz);
        parent.add(lamp);
        addWarmPool(parent, nx, nz, 1.7);
      }
    } else {
      const hz = headSide === 'north' ? cz - d / 2 - 0.05 : cz + d / 2 + 0.05;
      addBox(parent, cx, 0.9, hz, w + 0.65, 1.32, 0.1, walnutMat);
      addBox(parent, cx, 0.98, hz + (headSide === 'north' ? 0.06 : -0.06), w * 0.72, 0.88, 0.04, onyxMat);
      for (const s of [-1, 1]) {
        addBeveledBlock(parent, cx + s * 0.42, 0.64, cz + pOffZ, 0.66, 0.14, 0.42, fabricCreamMat, 0.04);
        const nx = cx + s * (w / 2 + 0.38);
        const nz = cz + (headSide === 'north' ? -d / 2 + 0.28 : d / 2 - 0.28);
        addBeveledBlock(parent, nx, 0.28, nz, 0.48, 0.42, 0.48, walnutMat, 0.02);
        const lamp = new THREE.Mesh(globeLampGeo, lampGlowMat);
        lamp.position.set(nx, 0.61, nz);
        parent.add(lamp);
        addWarmPool(parent, nx, nz, 1.7);
      }
    }
  };

  const addBalconySwing = (parent: THREE.Object3D, sx: number, sz: number) => {
    addBox(parent, sx - 0.92, 1.15, sz, 0.08, 2.2, 0.08, bronzeMat);
    addBox(parent, sx + 0.92, 1.15, sz, 0.08, 2.2, 0.08, bronzeMat);
    addBox(parent, sx, 2.22, sz, 1.94, 0.08, 0.1, bronzeMat);
    addBox(parent, sx - 0.65, 1.38, sz, 0.03, 1.55, 0.03, bronzeMat);
    addBox(parent, sx + 0.65, 1.38, sz, 0.03, 1.55, 0.03, bronzeMat);
    addBeveledBlock(parent, sx, 0.56, sz, 1.45, 0.12, 0.68, teakMat, 0.02);
    addBeveledBlock(parent, sx, 0.66, sz, 1.35, 0.14, 0.58, fabricCreamMat, 0.035);
    addBeveledBlock(parent, sx, 0.9, sz - 0.25, 1.35, 0.42, 0.14, pillowSageMat, 0.035);
  };

  // =========================================================================
  // 1. EXACT STEPPED BROCHURE FLOOR SLAB (Matches towerBuilder.ts 1:1)
  //    South Plate: x in [-21, +21], z in [-5.8, +10.2]
  //    North Duplex Wing: x in [-1.2, +17.5], z in [-21.6, -5.8]
  // =========================================================================
  const pts: [number, number][] = [
    [-21.0, -10.2],
    [21.0, -10.2],
    [21.0, 5.8],
    [17.5, 5.8],
    [17.5, 21.6],
    [-1.2, 21.6],
    [-1.2, 5.8],
    [-21.0, 5.8],
  ];
  const floorShape = new THREE.Shape();
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[(i - 1 + pts.length) % pts.length];
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const l1 = Math.hypot(v1x, v1y);
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const l2 = Math.hypot(v2x, v2y);
    const rr = Math.min(0.45, l1 * 0.25, l2 * 0.25);
    const p1x = curr[0] + (v1x / l1) * rr;
    const p1y = curr[1] + (v1y / l1) * rr;
    const p2x = curr[0] + (v2x / l2) * rr;
    const p2y = curr[1] + (v2y / l2) * rr;
    if (i === 0) floorShape.moveTo(p1x, p1y);
    else floorShape.lineTo(p1x, p1y);
    floorShape.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  floorShape.closePath();

  const slabGeo = new THREE.ExtrudeGeometry(floorShape, {
    depth: 0.26,
    bevelEnabled: false,
    curveSegments: 8,
  });
  slabGeo.rotateX(-Math.PI / 2);
  slabGeo.translate(0, -0.2, 0);
  const sPos = slabGeo.attributes.position;
  const sUv = slabGeo.attributes.uv;
  if (sPos && sUv) {
    for (let i = 0; i < sPos.count; i++) {
      sUv.setXY(i, sPos.getX(i) * 0.048, sPos.getZ(i) * 0.048);
    }
    sUv.needsUpdate = true;
  }
  const slabMesh = new THREE.Mesh(slabGeo, marbleFloorMat);
  slabMesh.receiveShadow = !isSoftwareGl;
  group.add(slabMesh);
  disposables.push(slabGeo);

  // Optional 2D Blueprint Underlay
  const blueprintGeo = new THREE.PlaneGeometry(42, 31.8);
  blueprintGeo.rotateX(-Math.PI / 2);
  const blueprintMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const blueprintMesh = new THREE.Mesh(blueprintGeo, blueprintMat);
  blueprintMesh.position.set(0, 0.085, -5.7);
  blueprintMesh.visible = false;
  group.add(blueprintMesh);
  disposables.push(blueprintGeo, blueprintMat);

  // Interior Enclosure Ceiling + Architectural Halo Pendants (visible in Eye-Level 360 mode)
  const interiorCeilingGroup = new THREE.Group();
  interiorCeilingGroup.name = 'InteriorEnclosureCeiling';
  interiorCeilingGroup.visible = false;
  const ceilGeo = new THREE.ExtrudeGeometry(floorShape, {
    depth: 0.16,
    bevelEnabled: false,
    curveSegments: 8,
  });
  ceilGeo.rotateX(-Math.PI / 2);
  ceilGeo.translate(0, wallH + 0.04, 0);
  const ceilMat = new THREE.MeshStandardMaterial({
    color: 0xf3ece0,
    emissive: new THREE.Color(0xebd6b7),
    emissiveIntensity: 0.26,
    roughness: 0.82,
  });
  interiorCeilingGroup.add(new THREE.Mesh(ceilGeo, ceilMat));
  addBox(interiorCeilingGroup, -9.4, wallH - 0.04, 4.4, 8.2, 0.05, 0.22, lampGlowMat);
  addBox(interiorCeilingGroup, 9.4, wallH - 0.04, 4.4, 8.2, 0.05, 0.22, lampGlowMat);
  addBox(interiorCeilingGroup, 11.4, wallH - 0.04, -10.8, 0.22, 0.05, 6.8, lampGlowMat);
  addRingPendant(interiorCeilingGroup, -9.8, 4.4, 1.05, wallH - 0.34);
  addRingPendant(interiorCeilingGroup, 9.8, 4.4, 1.05, wallH - 0.34);
  addRingPendant(interiorCeilingGroup, 13.8, -10.2, 1.05, wallH - 0.34);
  addRingPendant(interiorCeilingGroup, 4.5, 4.8, 1.25, wallH - 0.34);
  for (const [lx, lz] of [[-9.8, 4.4], [9.8, 4.4], [13.2, -10.5]] as [number, number][]) {
    const indoorLight = new THREE.PointLight(0xffe5c2, 1.55, 28, 1.25);
    indoorLight.position.set(lx, wallH - 0.38, lz);
    interiorCeilingGroup.add(indoorLight);
  }
  group.add(interiorCeilingGroup);
  disposables.push(ceilGeo, ceilMat);

  // =========================================================================
  // 2. CENTRAL 8-LIFT & FIRE-STAIR CORE (Shared Across All Floors)
  //    Center Corridor open at z in [-5.6, -2.0] for hotspot 03
  // =========================================================================
  const coreGroup = new THREE.Group();
  coreGroup.name = 'Central8LiftCore';
  group.add(coreGroup);

  // West Lift Bank (2 Lifts at x=-1.0) & East Lift Bank (2 Lifts at x=+1.0) south of vestibule
  addWall(coreGroup, -1.75, 0.3, 0.22, 4.2, wallMat);
  addWall(coreGroup, 0.0, 0.3, 0.24, 4.2, wallMat);
  addWall(coreGroup, 1.75, 0.3, 0.22, 4.2, wallMat);
  addWall(coreGroup, 0.0, 2.3, 3.6, 0.22, wallMat);
  addWall(coreGroup, 0.0, -1.7, 3.6, 0.22, wallMat);
  for (const lz of [-0.6, 1.2]) {
    addBox(coreGroup, -1.88, 1.15, lz, 0.08, 2.25, 1.2, bronzeMat);
    addBox(coreGroup, 1.88, 1.15, lz, 0.08, 2.25, 1.2, bronzeMat);
    addBox(coreGroup, -0.9, 2.35, lz, 0.85, 0.1, 0.85, lampGlowMat);
    addBox(coreGroup, 0.9, 2.35, lz, 0.85, 0.1, 0.85, lampGlowMat);
  }

  // North Fire Staircase Block (x in [-1.7, +1.7], z in [-9.6, -5.8]) + Service Lifts (x in [2.2, 4.3], z in [-8.3, -5.8])
  addWall(coreGroup, -1.75, -7.7, 0.22, 3.8, wallMat);
  addWall(coreGroup, 1.75, -7.7, 0.22, 3.8, wallMat);
  addWall(coreGroup, 0.0, -9.5, 3.7, 0.22, wallMat);
  for (let st = 0; st < 9; st++) {
    addBox(coreGroup, -0.75, 0.14 + st * 0.24, -9.0 + st * 0.34, 1.35, 0.14, 0.32, wallMat);
    addBox(coreGroup, 0.75, 0.14 + (8 - st) * 0.24, -9.0 + st * 0.34, 1.35, 0.14, 0.32, wallMat);
  }
  addWall(coreGroup, 3.25, -7.05, 2.1, 2.4, wallMat);
  addBox(coreGroup, 3.25, 1.15, -5.82, 1.35, 2.25, 0.08, bronzeMat);

  // Twin Lift Foyer Travertine Consoles & Floor Glow Strips
  addBox(coreGroup, -3.3, 0.42, -3.8, 1.4, 0.76, 0.48, walnutMat);
  addBox(coreGroup, 3.3, 0.42, -3.8, 1.4, 0.76, 0.48, walnutMat);

  // =========================================================================
  // 3. TYPICAL 3-UNIT RESIDENCE PLATE (West 4BHK + East 5BHK + North 5BHK Duplex)
  // =========================================================================
  const typicalGroup = new THREE.Group();
  typicalGroup.name = 'Typical3UnitsPlate';
  group.add(typicalGroup);

  // --- Shared Typical Perimeter Curtain Glazing & South Balconies ---
  // West Living Balcony (x in [-14.0, -5.0], z in [7.3, 11.2]) + East Living Balcony (x in [5.0, 14.0], z in [7.3, 11.2])
  addBox(typicalGroup, -9.45, 0.09, 9.25, 8.9, 0.06, 3.8, teakMat);
  addBox(typicalGroup, -9.45, 0.62, 11.15, 8.9, 1.08, 0.06, windowGlassMat);
  addBox(typicalGroup, -9.45, 1.18, 11.15, 9.0, 0.06, 0.1, bronzeMat);
  addBox(typicalGroup, 9.5, 0.09, 9.25, 8.9, 0.06, 3.8, teakMat);
  addBox(typicalGroup, 9.5, 0.62, 11.15, 8.9, 1.08, 0.06, windowGlassMat);
  addBox(typicalGroup, 9.5, 1.18, 11.15, 9.0, 0.06, 0.1, bronzeMat);
  // Living Balcony Swings (Jhulas) + Outdoor Chairs (Brochure Pages 11-14)
  addBalconySwing(typicalGroup, -12.1, 9.0);
  addBalconySwing(typicalGroup, 12.2, 9.0);
  addBox(typicalGroup, -6.5, 0.34, 9.6, 0.85, 0.52, 0.85, teakMat);
  addBox(typicalGroup, 6.5, 0.34, 9.6, 0.85, 0.52, 0.85, teakMat);

  // South Curtain Glass leaving sliding terrace portals open at x in [-11.5,-7.5] & [+7.5,+11.5] + Slim Bronze Mullions
  addWall(typicalGroup, -16.1, 7.32, 9.2, 0.08, windowGlassMat, wallH, false);
  addWall(typicalGroup, 0.0, 7.32, 15.0, 0.08, windowGlassMat, wallH, false);
  addWall(typicalGroup, 16.1, 7.32, 9.2, 0.08, windowGlassMat, wallH, false);
  for (const mx of [-14.2, -11.6, -7.4, -5.0, 5.0, 7.4, 11.6, 14.2]) {
    addBox(typicalGroup, mx, wallH / 2 + 0.05, 7.32, 0.08, wallH, 0.12, bronzeMat);
  }
  addBox(typicalGroup, -9.5, wallH - 0.08, 7.32, 9.4, 0.08, 0.12, bronzeMat);
  addBox(typicalGroup, 9.5, wallH - 0.08, 7.32, 9.4, 0.08, 0.12, bronzeMat);
  addWall(typicalGroup, -20.75, 2.2, 0.08, 15.6, windowGlassMat, wallH, false);
  addWall(typicalGroup, 20.75, 2.2, 0.08, 15.6, windowGlassMat, wallH, false);
  addWall(typicalGroup, -11.4, -5.7, 18.8, 0.08, windowGlassMat, wallH, false);

  // -------------------------------------------------------------------------
  // UNIT x01 — WEST 4 BHK SIMPLEX (281.28 sq.m / 5,955 sq.ft SBA)
  // -------------------------------------------------------------------------
  const westUnit = new THREE.Group();
  westUnit.name = 'Unit_West_4BHK';
  typicalGroup.add(westUnit);

  // Bedroom Parquet Zones
  addBox(westUnit, -18.3, 0.068, 6.0, 4.2, 0.016, 7.0, parquetMat); // Bed 2 SW
  addBox(westUnit, -17.8, 0.068, 0.4, 5.2, 0.016, 3.8, parquetMat); // Bed 3 Mid-W
  addBox(westUnit, -16.8, 0.068, -3.7, 7.2, 0.016, 4.0, parquetMat); // Bed 4 NW
  addBox(westUnit, -3.0, 0.068, 6.3, 3.5, 0.016, 5.6, parquetMat); // Bed 1 South-Center

  // Partition Walls (leaving open doorway passages to keep walk smooth)
  addWall(westUnit, -14.85, 5.65, 0.22, 8.3, wallMat);
  addWall(westUnit, -14.85, -2.9, 0.22, 5.4, wallMat);
  addWall(westUnit, -17.8, 2.4, 5.8, 0.22, wallMat);
  addWall(westUnit, -17.8, -1.6, 5.8, 0.22, wallMat);
  addWall(westUnit, -4.85, 6.3, 0.22, 5.8, wallMat); // Bed 1 east partition
  addWall(westUnit, -13.0, 1.5, 2.4, 0.22, walnutMat); // Puja enclosure

  // Puja Suite ([-14.2,-11.7], [0.2, 2.8])
  addBox(westUnit, -13.2, 0.9, 1.1, 1.2, 1.7, 0.12, onyxMat);
  addBox(westUnit, -13.2, 0.4, 1.4, 1.1, 0.7, 0.55, wallMat);

  // Beds in Bedrooms 1, 2, 3, 4 + NW Master Tub
  addBed(westUnit, -18.5, 6.1, 2.2, 2.2, 'west');
  addBed(westUnit, -18.4, 0.4, 2.1, 2.0, 'west');
  addBed(westUnit, -18.6, -3.6, 2.2, 2.3, 'west');
  addBed(westUnit, -3.0, 6.4, 2.0, 2.2, 'north');
  const wTubGeo = new THREE.CapsuleGeometry(0.45, 0.8, 8, 14);
  wTubGeo.rotateZ(Math.PI / 2);
  wTubGeo.translate(-11.4, 0.44, -4.2);
  westUnit.add(new THREE.Mesh(wTubGeo, copperTubMat));
  disposables.push(wTubGeo);

  // West Living Salon (x in [-14.0, -4.9], z in [1.2, 7.2]) — clear at [-6.4, 2.2]
  addBox(westUnit, -9.4, 0.088, 4.3, 6.4, 0.036, 4.8, rugMat);
  addShadowDecal(westUnit, -9.4, 4.3, 6.8, 5.2);
  addWarmPool(westUnit, -9.4, 4.3, 5.8);
  addSculptedSofa(westUnit, -10.8, 2.65, 3.1, 1.06, 0);
  addBox(westUnit, -13.6, 0.42, 4.5, 0.52, 0.54, 3.0, walnutMat);
  addBox(westUnit, -13.72, 1.5, 4.5, 0.08, 1.4, 2.4, darkScreenMat);
  addBox(westUnit, -14.68, 1.38, 4.5, 0.08, 2.45, 3.6, walnutMat); // Fluted Walnut Media Accent Wall
  addBox(westUnit, -14.62, 1.38, 6.9, 0.08, 2.45, 1.2, onyxMat); // Warm Onyx Strip Beside Window
  addBeveledBlock(westUnit, -10.3, 0.24, 4.35, 1.45, 0.34, 0.9, wallMat, 0.03);
  addSheerCurtains(westUnit, -13.3, 7.08, 1.4, 0);
  addSheerCurtains(westUnit, -5.8, 7.08, 1.4, 0);

  // West Dining ([-11.8,-4.9], [-1.5,1.1]) + Verde Alpi Kitchen & Island ([-8.8,-4.9], [-5.4,-1.6])
  addDiningSet(westUnit, -9.0, -0.35, 2.4, 1.15, 3);
  addEmeraldKitchen(westUnit, -6.6, -3.3, 2.4, 1.1, -7.6, -5.2, 3.6, 0.7, 3);
  addPottedTree(westUnit, -5.6, 6.2, 0.96);

  // -------------------------------------------------------------------------
  // UNIT x02 — EAST 5 BHK SIMPLEX (330.70 sq.m / 6,945 sq.ft SBA)
  // -------------------------------------------------------------------------
  const eastUnit = new THREE.Group();
  eastUnit.name = 'Unit_East_5BHK';
  typicalGroup.add(eastUnit);

  // 5 Bedroom Parquet Zones
  addBox(eastUnit, 3.0, 0.068, 6.3, 3.5, 0.016, 5.6, parquetMat); // Bed 1
  addBox(eastUnit, 16.0, 0.068, 6.7, 3.4, 0.016, 5.0, parquetMat); // Bed 2
  addBox(eastUnit, 19.3, 0.068, 6.1, 2.8, 0.016, 7.0, parquetMat); // Bed 3 SE
  addBox(eastUnit, 18.2, 0.068, 0.4, 5.0, 0.016, 3.5, parquetMat); // Bed 4 Mid-E
  addBox(eastUnit, 17.3, 0.068, -3.7, 6.8, 0.016, 4.0, parquetMat); // Bed 5 Master NE

  // Partitions (open doorway z in [-0.2, 1.5])
  addWall(eastUnit, 4.85, 6.3, 0.22, 5.8, wallMat);
  addWall(eastUnit, 14.65, 5.65, 0.22, 8.3, wallMat);
  addWall(eastUnit, 14.65, -2.9, 0.22, 5.4, wallMat);
  addWall(eastUnit, 17.6, 2.4, 5.8, 0.22, wallMat);
  addWall(eastUnit, 17.6, -1.6, 5.8, 0.22, wallMat);

  addBed(eastUnit, 3.0, 6.4, 2.0, 2.2, 'north');
  addBed(eastUnit, 16.1, 6.8, 2.0, 2.2, 'south');
  addBed(eastUnit, 18.8, 6.1, 2.1, 2.2, 'east');
  addBed(eastUnit, 18.4, 0.4, 2.1, 2.0, 'east');
  addBed(eastUnit, 18.8, -3.5, 2.2, 2.3, 'east');

  // East Living Salon (x in [5.0, 14.1], z in [1.2, 7.2]) — clear at [6.4, 2.2]
  addBox(eastUnit, 9.6, 0.088, 4.3, 6.8, 0.036, 4.9, rugMat);
  addShadowDecal(eastUnit, 9.6, 4.3, 7.2, 5.3);
  addWarmPool(eastUnit, 9.6, 4.3, 6.0);
  addSculptedSofa(eastUnit, 10.8, 2.65, 3.1, 1.06, 0);
  addBox(eastUnit, 13.8, 0.42, 4.5, 0.52, 0.54, 3.0, walnutMat);
  addBox(eastUnit, 13.92, 1.5, 4.5, 0.08, 1.4, 2.4, darkScreenMat);
  addBox(eastUnit, 14.48, 1.38, 4.5, 0.08, 2.45, 3.6, walnutMat);
  addBox(eastUnit, 14.42, 1.38, 6.9, 0.08, 2.45, 1.2, onyxMat);
  addBeveledBlock(eastUnit, 10.3, 0.24, 4.35, 1.4, 0.34, 0.9, wallMat, 0.03);
  addSheerCurtains(eastUnit, 13.3, 7.08, 1.4, 0);
  addSheerCurtains(eastUnit, 5.8, 7.08, 1.4, 0);

  // East Sculpted Baby Grand Piano (x=6.4, z=1.6) + 8-Seat Dining + Emerald Kitchen + Puja Room
  addGrandPiano(eastUnit, 6.4, 1.45, 0.35);
  addDiningSet(eastUnit, 9.2, -0.5, 3.2, 1.3, 3);
  addEmeraldKitchen(eastUnit, 10.4, -3.4, 2.4, 1.1, 10.4, -5.2, 3.6, 0.7, 3);
  addBox(eastUnit, 13.1, 0.9, -3.4, 0.12, 1.7, 1.4, onyxMat); // East Puja
  addPottedTree(eastUnit, 5.8, 6.2, 0.96);

  // -------------------------------------------------------------------------
  // UNIT x03 — NORTH SKY WING 5 BHK DUPLEX (455.64 sq.m / 9,600 sq.ft SBA)
  // -------------------------------------------------------------------------
  const northUnit = new THREE.Group();
  northUnit.name = 'Unit_North_5BHK_Duplex';
  typicalGroup.add(northUnit);

  // North Wing Outer Glazing & East Sky Balcony
  addWall(northUnit, -1.1, -15.6, 0.08, 11.6, windowGlassMat, wallH, false);
  addWall(northUnit, 8.1, -21.45, 18.4, 0.08, windowGlassMat, wallH, false);
  addWall(northUnit, 17.35, -13.6, 0.08, 15.2, windowGlassMat, wallH, false);
  addBox(northUnit, 17.95, 0.09, -10.4, 1.25, 0.06, 6.6, teakMat);
  addBox(northUnit, 18.55, 0.62, -10.4, 0.06, 1.08, 6.6, windowGlassMat);
  addBox(northUnit, 18.55, 1.18, -10.4, 0.1, 0.06, 6.7, bronzeMat);

  // Shared North Bedrooms (NW & NE corner suites, brochure Pages 24-25)
  addBox(northUnit, 2.8, 0.068, -19.3, 6.6, 0.016, 3.8, parquetMat);
  addBox(northUnit, 13.3, 0.068, -19.3, 7.2, 0.016, 3.8, parquetMat);
  addWall(northUnit, 8.0, -19.4, 0.22, 3.8, wallMat);
  addWall(northUnit, 6.0, -17.4, 13.8, 0.22, wallMat);
  addBed(northUnit, 2.5, -19.4, 2.1, 2.2, 'north');
  addBed(northUnit, 14.5, -19.4, 2.2, 2.2, 'east');

  // Sculpted Curved Grand Staircase Wrapping Private Glass Lift (1.65 x 1.50m) at (14.4, -16.0)
  addBox(northUnit, 14.4, 1.38, -16.0, 1.65, 2.76, 1.5, windowGlassMat);
  addBox(northUnit, 14.4, 2.72, -16.0, 1.72, 0.1, 1.58, bronzeMat);
  for (let rs = 0; rs < 12; rs++) {
    const ang = -Math.PI * 0.25 + (rs / 11) * Math.PI * 1.18;
    const rad = 1.95;
    const sx = 14.4 + Math.cos(ang) * rad;
    const sz = -16.0 + Math.sin(ang) * rad;
    addBox(northUnit, sx, 0.16 + rs * 0.21, sz, 1.15, 0.12, 0.42, wallMat, -ang);
  }

  // Lower Duplex Level (Floors 5, 7, 9, 11, 13, 15, 18, 20, 22, 24, 26)
  const northLowerGroup = new THREE.Group();
  northLowerGroup.name = 'NorthDuplex_LowerLevel';
  northUnit.add(northLowerGroup);

  addEmeraldKitchen(northLowerGroup, 2.8, -11.9, 3.2, 1.15, 2.8, -13.3, 5.4, 0.72, 4);
  addDiningSet(northLowerGroup, 7.5, -12.3, 2.1, 1.3, 2);
  addBox(northLowerGroup, 13.8, 0.088, -10.2, 5.4, 0.036, 5.0, rugMat); // Double-Height Living
  addWarmPool(northLowerGroup, 13.8, -10.2, 5.2);
  addSculptedSofa(northLowerGroup, 15.2, -10.2, 3.6, 1.1, Math.PI / 2);
  addBeveledBlock(northLowerGroup, 13.4, 0.24, -10.2, 1.1, 0.34, 1.1, wallMat, 0.03);
  addSheerCurtains(northLowerGroup, 17.1, -10.2, 2.6, Math.PI / 2);
  addPottedTree(northLowerGroup, 16.1, -7.4, 1.0);

  // Upper Duplex Level (Floors 6, 8, 10, 12, 14, 16, 19, 21, 23, 25, 27)
  const northUpperGroup = new THREE.Group();
  northUpperGroup.name = 'NorthDuplex_UpperLevel';
  northUnit.add(northUpperGroup);

  // Multipurpose Billiards Table + Sauna/Spa Whirlpool + Upper Seating Lounge + Double-Height Void Rail
  addBox(northUpperGroup, 2.1, 0.74, -11.7, 2.4, 0.24, 1.4, walnutMat);
  addBox(northUpperGroup, 2.1, 0.87, -11.7, 2.2, 0.04, 1.2, billiardsGreenMat);
  addBeveledBlock(northUpperGroup, 2.5, 0.42, -8.5, 2.4, 0.68, 1.8, marbleFloorMat, 0.04);
  const spaSurfGeo = new THREE.PlaneGeometry(2.0, 1.4);
  spaSurfGeo.rotateX(-Math.PI / 2);
  spaSurfGeo.translate(2.5, 0.77, -8.5);
  northUpperGroup.add(new THREE.Mesh(spaSurfGeo, waterSpaMat));
  disposables.push(spaSurfGeo);
  addSculptedSofa(northUpperGroup, 7.4, -10.6, 2.6, 1.05, 0); // Upper Lounge
  addBox(northUpperGroup, 10.6, 0.62, -10.2, 0.08, 1.08, 6.2, windowGlassMat); // Double-Height Void Glass Rail
  addBox(northUpperGroup, 10.6, 1.18, -10.2, 0.12, 0.06, 6.3, bronzeMat);

  // Subtle Perimeter Highlight Borders when Focusing a Single Residence
  const focusWestRing = new THREE.Group();
  addBox(focusWestRing, -11.4, 0.09, 10.1, 18.8, 0.04, 0.14, focusTrimMat);
  addBox(focusWestRing, -20.8, 0.09, 2.2, 0.14, 0.04, 15.8, focusTrimMat);
  typicalGroup.add(focusWestRing);

  const focusEastRing = new THREE.Group();
  addBox(focusEastRing, 11.4, 0.09, 10.1, 18.8, 0.04, 0.14, focusTrimMat);
  addBox(focusEastRing, 20.8, 0.09, 2.2, 0.14, 0.04, 15.8, focusTrimMat);
  typicalGroup.add(focusEastRing);

  const focusNorthRing = new THREE.Group();
  addBox(focusNorthRing, 8.2, 0.09, -21.4, 18.4, 0.04, 0.14, focusTrimMat);
  addBox(focusNorthRing, 17.3, 0.09, -13.6, 0.14, 0.04, 15.6, focusTrimMat);
  typicalGroup.add(focusNorthRing);

  // =========================================================================
  // 4. FLOOR 17 — OPEN SKIP / REFUGE SKY TERRACE (Page 15)
  // =========================================================================
  const skipGroup = new THREE.Group();
  skipGroup.name = 'SkipFloor17_RefugeTerrace';
  group.add(skipGroup);

  addBox(skipGroup, -11.5, 0.09, 2.8, 14.2, 0.06, 11.6, teakMat);
  addBox(skipGroup, 11.5, 0.09, 2.8, 14.2, 0.06, 11.6, teakMat);
  addBox(skipGroup, 9.5, 0.09, -13.6, 14.6, 0.06, 13.8, teakMat);
  // Glass perimeter safety windscreens & bronze handrails
  addBox(skipGroup, 0.0, 0.65, 10.05, 41.6, 1.15, 0.06, windowGlassMat);
  addBox(skipGroup, 0.0, 1.24, 10.05, 41.8, 0.06, 0.1, bronzeMat);
  addBox(skipGroup, 8.2, 0.65, -21.4, 18.2, 1.15, 0.06, windowGlassMat);
  // Planter benches & Olive Grove on Refuge Terrace
  for (const [tx, tz] of [
    [-14.3, 3.0],
    [14.3, 3.0],
    [-7.5, -1.5],
    [13.2, -16.8],
  ] as [number, number][]) {
    addBox(skipGroup, tx, 0.35, tz, 2.2, 0.56, 2.8, wallMat);
    addPottedTree(skipGroup, tx, tz, 1.15);
  }
  addSculptedSofa(skipGroup, -10.5, 6.2, 3.2, 0.95, 0);
  addSculptedSofa(skipGroup, 10.5, 6.2, 3.2, 0.95, 0);

  // =========================================================================
  // 5. FLOORS 28-29 — FULL-PLATE PENTHOUSE (Unit 2801 · 1,387.45 sq.m, Pages 16-17)
  // =========================================================================
  const penthouseGroup = new THREE.Group();
  penthouseGroup.name = 'Penthouse_Unit2801';
  group.add(penthouseGroup);

  addWall(penthouseGroup, -20.8, 2.2, 0.08, 15.6, windowGlassMat, wallH, false);
  addWall(penthouseGroup, 20.8, 2.2, 0.08, 15.6, windowGlassMat, wallH, false);
  addWall(penthouseGroup, -16.5, 9.95, 8.2, 0.08, windowGlassMat, wallH, false);
  addWall(penthouseGroup, 16.5, 9.95, 8.2, 0.08, windowGlassMat, wallH, false);
  addBox(penthouseGroup, 0.0, 0.09, 8.8, 24.0, 0.06, 2.8, teakMat); // Sweeping South Penthouse Terrace

  // Grand Double-Height Living Hall + Baby Grand Piano + Curved Conversation Sofa (clear around [4.5, 4.2])
  addBox(penthouseGroup, 4.5, 0.088, 5.2, 11.2, 0.036, 6.4, rugMat);
  addWarmPool(penthouseGroup, 4.5, 5.2, 6.8);
  addCurvedSalonSofa(penthouseGroup, -0.2, 5.8, -0.35);
  addGrandPiano(penthouseGroup, 8.4, 6.0, -0.4);
  addSheerCurtains(penthouseGroup, 4.5, 9.7, 3.6, 0);
  // Formal West Dining & Chef Island (clear around [-11.5, 3.2])
  addDiningSet(penthouseGroup, -13.1, -0.7, 4.2, 1.5, 4);
  addEmeraldKitchen(penthouseGroup, -8.5, -2.8, 3.6, 1.2, -8.5, -4.8, 4.8, 0.72, 4);
  // East Master Pavilion (clear around [15.5, 4.5])
  addBox(penthouseGroup, 17.5, 0.068, 3.5, 6.4, 0.016, 11.2, parquetMat);
  addBed(penthouseGroup, 18.8, 3.3, 2.4, 2.5, 'east');
  // North Sky Courtyard Water Pool & Twin Suites (clear around [8.8, -14.2])
  addBox(penthouseGroup, 8.8, 0.09, -11.5, 11.6, 0.06, 5.8, teakMat);
  const phPoolGeo = new THREE.PlaneGeometry(4.4, 2.6);
  phPoolGeo.rotateX(-Math.PI / 2);
  phPoolGeo.translate(4.8, 0.14, -10.8);
  penthouseGroup.add(new THREE.Mesh(phPoolGeo, waterSpaMat));
  disposables.push(phPoolGeo);
  addBed(penthouseGroup, 3.2, -19.2, 2.2, 2.2, 'north');
  addBed(penthouseGroup, 14.2, -19.2, 2.2, 2.2, 'east');
  addPottedTree(penthouseGroup, 14.2, -11.4, 1.15);
  addPottedTree(penthouseGroup, -17.5, 7.6, 1.1);

  // Calibrated Interior Fill Lights (zero blowout)
  const westLight = new THREE.PointLight(0xffcb88, 0.92, 24, 1.8);
  westLight.position.set(-10.2, 2.5, 2.5);
  const eastLight = new THREE.PointLight(0xffcb88, 0.92, 24, 1.8);
  eastLight.position.set(10.2, 2.5, 2.5);
  const northLight = new THREE.PointLight(0xffc988, 0.88, 22, 1.8);
  northLight.position.set(9.2, 2.5, -13.5);
  group.add(westLight, eastLight, northLight);

  let baseLampIntensity = 0.5;

  return {
    group,
    setElevation: (y, floorOrIsDuplex, unitFocus = 'all') => {
      group.position.y = y;
      group.visible = true;
      interiorCeilingGroup.visible = false;

      const isSkip = typeof floorOrIsDuplex === 'object' && Boolean(floorOrIsDuplex.isSkipFloor);
      const isPenthouse = typeof floorOrIsDuplex === 'object' && Boolean(floorOrIsDuplex.isPenthouse);
      const isDuplexUpper = typeof floorOrIsDuplex === 'object' && Boolean(floorOrIsDuplex.isDuplexUpper);

      skipGroup.visible = isSkip;
      penthouseGroup.visible = isPenthouse;
      typicalGroup.visible = !isSkip && !isPenthouse;
      northLowerGroup.visible = !isDuplexUpper;
      northUpperGroup.visible = isDuplexUpper;

      focusWestRing.visible = unitFocus === 'west4bhk';
      focusEastRing.visible = unitFocus === 'east5bhk';
      focusNorthRing.visible = unitFocus === 'north5bhk';
    },
    setInteriorEnclosure: (isInside: boolean) => {
      interiorCeilingGroup.visible = isInside;
    },
    setBlueprintTexture: (dataUrl: string | null) => {
      if (!dataUrl) {
        blueprintMesh.visible = false;
        return;
      }
      const loader = new THREE.TextureLoader();
      loader.load(dataUrl, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        if (blueprintMat.map) blueprintMat.map.dispose();
        blueprintMat.map = tex;
        blueprintMat.needsUpdate = true;
        blueprintMesh.visible = true;
      });
    },
    updateAtmosphere: (lampIntensity: number) => {
      baseLampIntensity = lampIntensity;
      lampGlowMat.emissiveIntensity = 0.36 + lampIntensity * 0.92;
      onyxMat.emissiveIntensity = 0.34 + lampIntensity * 0.68;
      waterSpaMat.emissiveIntensity = 0.2 + lampIntensity * 0.45;
      westLight.intensity = 0.42 + lampIntensity * 0.72;
      eastLight.intensity = 0.42 + lampIntensity * 0.72;
      northLight.intensity = 0.38 + lampIntensity * 0.68;
    },
    updateAnimation: (elapsedS: number) => {
      spaNormal.offset.set(elapsedS * 0.05, -elapsedS * 0.032);
      const flicker = 0.95 + Math.sin(elapsedS * 7.2) * 0.03;
      lampGlowMat.emissiveIntensity = (0.36 + baseLampIntensity * 0.92) * flicker;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
