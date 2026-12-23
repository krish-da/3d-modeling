import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFountainParticles,
  isInsideWalkableFloor,
  resolveInteriorCollision,
  stepFountainParticles,
  stepInteriorWalk,
  stepSpringScalar,
} from './physics';

test('walkable floor allows all 3 brochure wings & balconies while blocking outside drop-offs', () => {
  assert.equal(isInsideWalkableFloor(-9.2, 4.4, false), true); // West 4 BHK Living
  assert.equal(isInsideWalkableFloor(-9.2, 9.8, false), true); // West Balcony & Swing
  assert.equal(isInsideWalkableFloor(-9.2, 11.4, false), false); // beyond balcony balustrade
  assert.equal(isInsideWalkableFloor(9.4, 4.4, false), true); // East 5 BHK Living
  assert.equal(isInsideWalkableFloor(22.4, 2.0, false), false); // outside East facade
  assert.equal(isInsideWalkableFloor(11.6, -10.2, true), true); // North 5 BHK Duplex Wing
});

test('interior collision blocks walking through partition walls while permitting doorways & sliding', () => {
  // Attempt to walk West straight through Bedroom 2 closed wall at x = -14.85, z = 4.0
  const blocked = resolveInteriorCollision(-14.0, 4.0, -1.5, 0.0, false);
  assert.ok(blocked.x > -14.7, `Expected wall block east of -14.7, got ${blocked.x}`);
  assert.equal(blocked.collided, true);

  // Walk through Bedroom 2/3 corridor doorway gap at z = 0.65
  const throughDoor = resolveInteriorCollision(-14.0, 0.65, -1.8, 0.0, false);
  assert.ok(throughDoor.x < -15.2, `Expected walk through doorway, got ${throughDoor.x}`);
  assert.equal(throughDoor.collided, false);

  // Diagonal slide along wall preserves parallel Z motion
  const slide = resolveInteriorCollision(-14.0, 4.0, -0.8, 0.7, false);
  assert.ok(slide.z > 4.45, 'Sliding along wall should advance Z');
  assert.ok(slide.x > -14.7, 'Wall slide stops X before penetrating wall');
});

test('stepInteriorWalk advances along yaw direction and damps smoothly', () => {
  const start = { x: -9.2, z: 4.4, vx: 0, vz: 0 };
  // Yaw = 0 faces North (-Z)
  const next = stepInteriorWalk(start, 1, 0, 0, 0.03, false);
  assert.ok(next.z < start.z);
  assert.ok(Math.abs(next.x - start.x) < 0.01);
});

test('fountain particle physics obeys gravity and resets at basin surface', () => {
  const particles = createFountainParticles(4);
  assert.equal(particles.length, 20);
  const p0 = particles[0];
  const initialVy = p0.vy;
  stepFountainParticles(particles, 0.04);
  assert.ok(p0.vy < initialVy || p0.age === 0);
  assert.ok(p0.y >= 0.64);
});

test('stepSpringScalar converges cleanly to target', () => {
  let value = 0;
  let velocity = 0;
  for (let i = 0; i < 60; i++) {
    const res = stepSpringScalar(value, 1, velocity, 0.016);
    value = res.value;
    velocity = res.velocity;
  }
  assert.ok(Math.abs(value - 1) < 0.02);
});
