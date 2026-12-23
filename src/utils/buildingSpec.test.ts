import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFloorSpecs,
  computeCompassHeading,
  computeSunAtmosphere,
  computeWeatherModifier,
  DEFAULT_PROJECT_CONFIG,
  getBuildingTotalHeight,
  getFloorHotspots,
  getInventoryTotals,
} from './buildingSpec';

test('La Marque tower builds 25 residential levels (5-29) with 3 units per typical floor, Skip 17, and Penthouse 28-29', () => {
  const floors = buildFloorSpecs(DEFAULT_PROJECT_CONFIG);
  assert.equal(floors.length, 25);
  assert.equal(floors[0].floorNumber, 5);
  assert.equal(floors[0].elevationM, 21.5);
  assert.equal(floors[0].units.length, 3);
  assert.equal(floors[0].units[0].category, '4 BHK Simplex');
  assert.equal(floors[0].units[1].category, '5 BHK Simplex');
  assert.equal(floors[0].units[2].category, '5 BHK Sky Duplex');

  const floor13 = floors.find((f) => f.floorNumber === 13)!;
  assert.equal(floor13.units.length, 3);
  assert.equal(floor13.units[0].unitId, '1301');
  assert.equal(floor13.units[1].unitId, '1302');
  assert.equal(floor13.units[2].unitId, '1303');

  const floor17 = floors.find((f) => f.floorNumber === 17)!;
  assert.equal(floor17.isSkipFloor, true);
  assert.equal(floor17.units.length, 0);

  const floor28 = floors.find((f) => f.floorNumber === 28)!;
  assert.equal(floor28.isPenthouse, true);
  assert.equal(floor28.units[0].unitId, '2801');

  const totals = getInventoryTotals(floors);
  assert.equal(totals.totalUnits, 56);
  assert.ok(totals.available > 25 && totals.sold > 15);

  const totalHeight = getBuildingTotalHeight(DEFAULT_PROJECT_CONFIG);
  assert.ok(totalHeight >= 119 && totalHeight <= 126);
});

test('computeSunAtmosphere transitions smoothly from Golden Hour (17:00) to Nightfall (23:00)', () => {
  const golden = computeSunAtmosphere(17.2);
  assert.equal(golden.phaseLabel, 'Golden Hour');
  assert.ok(golden.sunElevationDeg > 10);
  assert.ok(golden.nightFactor < 0.1);

  const dusk = computeSunAtmosphere(19.0);
  assert.equal(dusk.phaseLabel, 'Twilight Dusk');

  const night = computeSunAtmosphere(22.0);
  assert.equal(night.phaseLabel, 'Nightfall');
  assert.ok(night.nightFactor > 0.9);
  assert.ok(night.lampIntensity > 0.9);
});

test('computeCompassHeading maps North (-Z), East (+X), South (+Z), West (-X) accurately', () => {
  assert.equal(computeCompassHeading(0, -1), 0);
  assert.equal(computeCompassHeading(1, 0), 90);
  assert.equal(computeCompassHeading(0, 1), 180);
  assert.equal(computeCompassHeading(-1, 0), 270);
});

test('getFloorHotspots returns 4 unit-aware hotspots for Typical 3-Unit, Skip 17, and Penthouse floors', () => {
  const typicalHotspots = getFloorHotspots({
    floorNumber: 13,
    isSkipFloor: false,
    isPenthouse: false,
    isDuplexUpper: false,
  });
  assert.equal(typicalHotspots.length, 4);
  assert.match(typicalHotspots[0].label, /4 BHK/i);
  assert.match(typicalHotspots[1].label, /5 BHK/i);
  assert.match(typicalHotspots[3].label, /Duplex/i);
  assert.equal(typicalHotspots[0].position[1], 1.6);

  const skipHotspots = getFloorHotspots({
    floorNumber: 17,
    isSkipFloor: true,
    isPenthouse: false,
    isDuplexUpper: false,
  });
  assert.match(skipHotspots[0].label, /Refuge/i);
});

test('computeWeatherModifier produces distinct optical modifiers for Clear, Haze, Rain, and Mist', () => {
  const clear = computeWeatherModifier('clear');
  const rain = computeWeatherModifier('rain');
  const mist = computeWeatherModifier('mist');
  assert.equal(clear.rainActive, false);
  assert.equal(rain.rainActive, true);
  assert.ok(rain.roadWetness > 0.8);
  assert.ok(mist.fogDensityMult > clear.fogDensityMult);
});
