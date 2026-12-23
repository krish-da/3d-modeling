import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAmbliFallbackNeighborhood,
  isInsideSitePlot,
  latLonToMeters,
  latLonToTile,
  metersToLatLon,
  parseOsmOverpassData,
  tileToMetersRect,
} from './geo';

const ORIGIN_LAT = 23.0318;
const ORIGIN_LON = 72.4935;

test('latLonToMeters and metersToLatLon round-trip accurately around La Marque origin', () => {
  const [x, z] = latLonToMeters(ORIGIN_LAT, ORIGIN_LON, ORIGIN_LAT, ORIGIN_LON);
  assert.equal(x, 0);
  assert.equal(z, 0);

  // Move ~100m North and ~100m East
  const [lat2, lon2] = metersToLatLon(100, -100, ORIGIN_LAT, ORIGIN_LON);
  const [rx, rz] = latLonToMeters(lat2, lon2, ORIGIN_LAT, ORIGIN_LON);
  assert.ok(Math.abs(rx - 100) < 0.01);
  assert.ok(Math.abs(rz - -100) < 0.01);
});

test('Esri tile bounds enclose the origin point in metric space', () => {
  const tile = latLonToTile(ORIGIN_LAT, ORIGIN_LON, 17);
  const rect = tileToMetersRect(tile.x, tile.y, 17, ORIGIN_LAT, ORIGIN_LON);
  assert.ok(rect.minX <= 0 && rect.maxX >= 0);
  assert.ok(rect.minZ <= 0 && rect.maxZ >= 0);
  assert.ok(rect.width > 200 && rect.width < 350);
  assert.ok(rect.depth > 200 && rect.depth < 350);
});

test('isInsideSitePlot clears La Marque 70x70m plot and preserves neighbors', () => {
  assert.equal(
    isInsideSitePlot([
      [-15, -15],
      [15, -15],
      [15, 15],
      [-15, 15],
    ]),
    true,
  );
  assert.equal(
    isInsideSitePlot([
      [90, -10],
      [120, -10],
      [120, 20],
      [90, 20],
    ]),
    false,
  );
});

test('parseOsmOverpassData extrudes surrounding buildings and excludes plot footprint', () => {
  const [bLat1, bLon1] = metersToLatLon(110, -20, ORIGIN_LAT, ORIGIN_LON);
  const [bLat2, bLon2] = metersToLatLon(140, -20, ORIGIN_LAT, ORIGIN_LON);
  const [bLat3, bLon3] = metersToLatLon(140, 10, ORIGIN_LAT, ORIGIN_LON);
  const [bLat4, bLon4] = metersToLatLon(110, 10, ORIGIN_LAT, ORIGIN_LON);

  const [inLat1, inLon1] = metersToLatLon(-10, -10, ORIGIN_LAT, ORIGIN_LON);
  const [inLat2, inLon2] = metersToLatLon(10, -10, ORIGIN_LAT, ORIGIN_LON);
  const [inLat3, inLon3] = metersToLatLon(10, 10, ORIGIN_LAT, ORIGIN_LON);
  const [inLat4, inLon4] = metersToLatLon(-10, 10, ORIGIN_LAT, ORIGIN_LON);

  const [rLat1, rLon1] = metersToLatLon(-100, 56, ORIGIN_LAT, ORIGIN_LON);
  const [rLat2, rLon2] = metersToLatLon(100, 56, ORIGIN_LAT, ORIGIN_LON);

  const parsed = parseOsmOverpassData(
    {
      elements: [
        { type: 'node', id: 1, lat: bLat1, lon: bLon1 },
        { type: 'node', id: 2, lat: bLat2, lon: bLon2 },
        { type: 'node', id: 3, lat: bLat3, lon: bLon3 },
        { type: 'node', id: 4, lat: bLat4, lon: bLon4 },
        { type: 'node', id: 5, lat: inLat1, lon: inLon1 },
        { type: 'node', id: 6, lat: inLat2, lon: inLon2 },
        { type: 'node', id: 7, lat: inLat3, lon: inLon3 },
        { type: 'node', id: 8, lat: inLat4, lon: inLon4 },
        { type: 'node', id: 9, lat: rLat1, lon: rLon1 },
        { type: 'node', id: 10, lat: rLat2, lon: rLon2 },
        {
          type: 'way',
          id: 100,
          nodes: [1, 2, 3, 4, 1],
          tags: { building: 'commercial', 'building:levels': '10', name: 'Navratna' },
        },
        {
          type: 'way',
          id: 101,
          nodes: [5, 6, 7, 8, 5],
          tags: { building: 'apartments', 'building:levels': '29' },
        },
        {
          type: 'way',
          id: 200,
          nodes: [9, 10],
          tags: { highway: 'primary', name: 'Ambli BRTS Road' },
        },
      ],
    },
    ORIGIN_LAT,
    ORIGIN_LON,
    'overpass',
  );

  assert.equal(parsed.buildings.length, 1);
  assert.equal(parsed.buildings[0].name, 'Navratna');
  assert.ok(Math.abs(parsed.buildings[0].height - 32) < 0.01);
  assert.equal(parsed.roads.length, 1);
  assert.equal(parsed.roads[0].isBrts, true);
  assert.ok(parsed.streetLamps.length >= 1);
});

test('buildAmbliFallbackNeighborhood always provides valid streets and buildings outside plot', () => {
  const fb = buildAmbliFallbackNeighborhood();
  assert.equal(fb.source, 'fallback');
  assert.ok(fb.buildings.length >= 20);
  assert.ok(fb.roads.some((r) => r.isBrts));
  assert.ok(fb.trees.length > 10);
  assert.ok(fb.streetLamps.length > 10);
});
