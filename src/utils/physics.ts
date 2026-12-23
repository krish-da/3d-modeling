import type { FloorSpec } from '../types/project';

export interface AabbCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label: string;
}

export interface WalkState {
  x: number;
  z: number;
  vx: number;
  vz: number;
}

export interface FountainParticle {
  originX: number;
  originZ: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
}

export type FloorPhysicsMode =
  | boolean
  | Pick<FloorSpec, 'isDuplex' | 'isDuplexUpper' | 'isSkipFloor' | 'isPenthouse'>;

function resolveModeFlags(mode: FloorPhysicsMode) {
  if (typeof mode === 'boolean') {
    return { isDuplex: mode, isDuplexUpper: mode, isSkipFloor: false, isPenthouse: false };
  }
  return {
    isDuplex: Boolean(mode.isDuplex),
    isDuplexUpper: Boolean(mode.isDuplexUpper),
    isSkipFloor: Boolean(mode.isSkipFloor),
    isPenthouse: Boolean(mode.isPenthouse),
  };
}

/**
 * Architectural wall & furniture AABB colliders matching cutawayInteriorBuilder.ts
 * and La Marque Brochure Pages 11-17 & 22-25 (1 unit = 1m).
 */
export function getInteriorColliders(mode: FloorPhysicsMode): AabbCollider[] {
  const { isDuplexUpper, isSkipFloor, isPenthouse } = resolveModeFlags(mode);

  // Central Structural Core: Fire Staircase North [-1.8..+1.8, -9.6..-5.8], Twin Passenger Lift Banks
  const coreColliders: AabbCollider[] = [
    { minX: -1.75, maxX: 1.75, minZ: -9.5, maxZ: -6.0, label: 'central_fire_stair' },
    { minX: -1.7, maxX: -0.2, minZ: -1.8, maxZ: 2.4, label: 'west_lift_bank' },
    { minX: 0.2, maxX: 1.7, minZ: -1.8, maxZ: 2.4, label: 'east_lift_bank' },
    { minX: 2.2, maxX: 4.3, minZ: -8.3, maxZ: -5.85, label: 'service_lift_bank' },
  ];

  if (isSkipFloor) {
    return [
      ...coreColliders,
      { minX: -15.5, maxX: -13.2, minZ: 1.2, maxZ: 4.8, label: 'skip_planter_west' },
      { minX: 13.2, maxX: 15.5, minZ: 1.2, maxZ: 4.8, label: 'skip_planter_east' },
    ];
  }

  if (isPenthouse) {
    return [
      ...coreColliders,
      // Perimeter glass curtain walls with terrace portals open
      { minX: -20.8, maxX: -12.5, minZ: 9.8, maxZ: 10.1, label: 'ph_south_glass_w' },
      { minX: 12.5, maxX: 20.8, minZ: 9.8, maxZ: 10.1, label: 'ph_south_glass_e' },
      // Penthouse Grand Piano, Dining Table & Master Bed
      { minX: -1.5, maxX: 1.2, minZ: 4.8, maxZ: 7.4, label: 'ph_living_island' },
      { minX: -15.4, maxX: -10.8, minZ: -1.8, maxZ: 0.4, label: 'ph_west_dining' },
      { minX: 17.5, maxX: 20.2, minZ: 1.8, maxZ: 4.8, label: 'ph_east_bed' },
    ];
  }

  // Typical 3-Unit Floor (West 4BHK x01 + East 5BHK x02 + North 5BHK Duplex x03)
  const typical: AabbCollider[] = [
    ...coreColliders,
    // West Unit x01 Interior Walls (with wide open doorway passages)
    // Bedroom 2/3 corridor divider at x = -14.8 (doorway z in [-0.2, +1.5])
    { minX: -15.0, maxX: -14.7, minZ: 1.5, maxZ: 9.8, label: 'west_bed2_wall' },
    { minX: -15.0, maxX: -14.7, minZ: -5.6, maxZ: -0.2, label: 'west_bed4_wall' },
    // East Unit x02 Interior Walls (doorway z in [-0.2, +1.5])
    { minX: 14.5, maxX: 14.8, minZ: 1.5, maxZ: 9.8, label: 'east_bed2_wall' },
    { minX: 14.5, maxX: 14.8, minZ: -5.6, maxZ: -0.2, label: 'east_bed5_wall' },
    // South Curtain Glass (open sliding terrace doors into Living Balconies at x in [-11.5..-7.5] and [7.5..11.5])
    { minX: -20.8, maxX: -11.5, minZ: 7.22, maxZ: 7.42, label: 'south_glass_w1' },
    { minX: -7.5, maxX: 7.5, minZ: 7.22, maxZ: 7.42, label: 'south_glass_mid' },
    { minX: 11.5, maxX: 20.8, minZ: 7.22, maxZ: 7.42, label: 'south_glass_e1' },
    // Furniture solid footprints (kept clear of hotspot anchors [-9.2,4.4], [-9.2,8.6], [9.4,4.4], [9.4,8.6], [0,-3])
    { minX: -19.8, maxX: -17.2, minZ: 4.8, maxZ: 7.4, label: 'west_bed2' },
    { minX: -19.8, maxX: -17.4, minZ: -4.8, maxZ: -2.2, label: 'west_bed4' },
    { minX: -12.6, maxX: -9.8, minZ: 1.8, maxZ: 3.1, label: 'west_living_sofa' },
    { minX: -7.8, maxX: -5.4, minZ: -4.2, maxZ: -2.4, label: 'west_kitchen_island' },
    { minX: 17.5, maxX: 20.0, minZ: 4.8, maxZ: 7.4, label: 'east_bed3' },
    { minX: 17.6, maxX: 20.1, minZ: -4.8, maxZ: -2.2, label: 'east_bed5' },
    { minX: 10.2, maxX: 13.0, minZ: 1.8, maxZ: 3.1, label: 'east_living_sofa' },
    { minX: 9.2, maxX: 11.6, minZ: -4.4, maxZ: -2.5, label: 'east_kitchen_island' },
    // North Sky Duplex Glass Lift Shaft at (14.4, -16.0)
    { minX: 13.6, maxX: 15.2, minZ: -16.9, maxZ: -15.1, label: 'north_private_glass_lift' },
  ];

  if (isDuplexUpper) {
    typical.push(
      { minX: 0.8, maxX: 3.4, minZ: -12.6, maxZ: -10.8, label: 'north_billiards_table' },
      { minX: 1.2, maxX: 3.8, minZ: -9.4, maxZ: -7.6, label: 'north_spa_whirlpool' },
    );
  } else {
    typical.push(
      { minX: 1.2, maxX: 4.4, minZ: -12.8, maxZ: -11.0, label: 'north_kitchen_island' },
      { minX: 6.4, maxX: 8.6, minZ: -13.2, maxZ: -11.4, label: 'north_dining_table' },
    );
  }

  return typical;
}

/**
 * Checks whether (x, z) lies inside La Marque's walkable asymmetric brochure plate:
 * - South residential plate: x in [-21.0, +21.0], z in [-5.8, +10.2] (+ balcony bays out to +11.25)
 * - North-East 5 BHK Duplex Wing: x in [-1.2, +17.5], z in [-21.6, -5.8]
 */
export function isInsideWalkableFloor(
  x: number,
  z: number,
  _mode: FloorPhysicsMode = false,
  margin = 0.52,
): boolean {
  const inSouthPlate =
    x >= -20.8 + margin &&
    x <= 20.8 - margin &&
    z >= -5.8 + margin &&
    z <= 10.15 - margin;

  const inWestBalcony =
    x >= -13.9 + margin &&
    x <= -5.0 - margin &&
    z >= 7.2 &&
    z <= 11.25 - margin;

  const inEastBalcony =
    x >= 5.0 + margin &&
    x <= 14.0 - margin &&
    z >= 7.2 &&
    z <= 11.25 - margin;

  const inNorthDuplexWing =
    x >= -1.1 + margin &&
    x <= 17.4 - margin &&
    z >= -21.4 + margin &&
    z <= -5.2;

  return inSouthPlate || inWestBalcony || inEastBalcony || inNorthDuplexWing;
}

function collidesWithBoxes(x: number, z: number, radius: number, boxes: AabbCollider[]): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (
      x + radius > b.minX &&
      x - radius < b.maxX &&
      z + radius > b.minZ &&
      z - radius < b.maxZ
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Resolves a single movement delta (dx, dz) against floor perimeter bounds and interior AABBs
 * with independent X/Z axis sliding so walking feels natural and never clips through walls or railings.
 */
export function resolveInteriorCollision(
  curX: number,
  curZ: number,
  dx: number,
  dz: number,
  mode: FloorPhysicsMode,
  radius = 0.4,
): { x: number; z: number; collided: boolean } {
  const boxes = getInteriorColliders(mode);
  let nextX = curX;
  let nextZ = curZ;
  let collided = false;

  const dist = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(dist / 0.18));
  const stepX = dx / steps;
  const stepZ = dz / steps;

  for (let s = 0; s < steps; s++) {
    const tryX = nextX + stepX;
    if (
      isInsideWalkableFloor(tryX, nextZ, mode, radius) &&
      !collidesWithBoxes(tryX, nextZ, radius, boxes)
    ) {
      nextX = tryX;
    } else {
      collided = true;
    }

    const tryZ = nextZ + stepZ;
    if (
      isInsideWalkableFloor(nextX, tryZ, mode, radius) &&
      !collidesWithBoxes(nextX, tryZ, radius, boxes)
    ) {
      nextZ = tryZ;
    } else {
      collided = true;
    }
  }

  return { x: nextX, z: nextZ, collided };
}

/**
 * Steps a damped-momentum first-person walk controller in interior mode.
 */
export function stepInteriorWalk(
  state: WalkState,
  forwardInput: number,
  strafeInput: number,
  yawRad: number,
  dt: number,
  mode: FloorPhysicsMode,
  speedMps = 4.6,
): WalkState {
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));
  const dirX = Math.sin(yawRad);
  const dirZ = -Math.cos(yawRad);
  const rightX = Math.cos(yawRad);
  const rightZ = Math.sin(yawRad);

  let wishX = dirX * forwardInput + rightX * strafeInput;
  let wishZ = dirZ * forwardInput + rightZ * strafeInput;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  const accel = 1 - Math.exp(-14 * clampedDt);
  const vx = state.vx + (wishX * speedMps - state.vx) * accel;
  const vz = state.vz + (wishZ * speedMps - state.vz) * accel;

  const resolved = resolveInteriorCollision(
    state.x,
    state.z,
    vx * clampedDt,
    vz * clampedDt,
    mode,
  );

  return {
    x: resolved.x,
    z: resolved.z,
    vx: resolved.collided && Math.abs(resolved.x - state.x) < 1e-4 ? 0 : vx,
    vz: resolved.collided && Math.abs(resolved.z - state.z) < 1e-4 ? 0 : vz,
  };
}

/**
 * Deterministic gravity-driven water plume particle physics for the Arrival Fountain Court.
 */
export function createFountainParticles(countPerNozzle = 22): FountainParticle[] {
  const nozzles = [-12.5, -10.0, -7.5, -5.0, -2.5];
  const particles: FountainParticle[] = [];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (const nx of nozzles) {
    for (let i = 0; i < countPerNozzle; i++) {
      const ang = rand() * Math.PI * 2;
      const spread = 0.25 + rand() * 0.45;
      const maxAge = 0.72 + rand() * 0.35;
      particles.push({
        originX: nx,
        originZ: 22.0,
        x: nx,
        y: 0.68,
        z: 22.0,
        vx: Math.cos(ang) * spread,
        vy: 3.6 + rand() * 1.4,
        vz: Math.sin(ang) * spread,
        age: rand() * maxAge,
        maxAge,
      });
    }
  }
  return particles;
}

export function stepFountainParticles(particles: FountainParticle[], dt: number): void {
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));
  const gravity = -9.81;

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    p.age += clampedDt;
    p.vy += gravity * clampedDt;
    p.x += p.vx * clampedDt;
    p.y += p.vy * clampedDt;
    p.z += p.vz * clampedDt;

    if (p.y <= 0.64 || p.age >= p.maxAge) {
      const hash = ((i * 73 + Math.round(p.age * 100)) % 360) * (Math.PI / 180);
      const speedMod = 0.28 + ((i * 19) % 10) * 0.04;
      p.x = p.originX;
      p.y = 0.68;
      p.z = p.originZ;
      p.vx = Math.cos(hash) * speedMod;
      p.vy = 3.7 + ((i * 11) % 7) * 0.18;
      p.vz = Math.sin(hash) * speedMod;
      p.age = 0;
    }
  }
}

/**
 * Damped spring step for physical cutaway floor elevation/reveal interpolation.
 */
export function stepSpringScalar(
  value: number,
  target: number,
  velocity: number,
  dt: number,
  stiffness = 190,
  damping = 24,
): { value: number; velocity: number; settled: boolean } {
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));
  const force = (target - value) * stiffness - velocity * damping;
  const nextVel = velocity + force * clampedDt;
  const nextVal = value + nextVel * clampedDt;
  const settled = Math.abs(target - nextVal) < 0.002 && Math.abs(nextVel) < 0.01;
  return {
    value: settled ? target : nextVal,
    velocity: settled ? 0 : nextVel,
    settled,
  };
}
