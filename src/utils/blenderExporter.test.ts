import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROJECT_CONFIG, buildFloorSpecs } from './buildingSpec';
import { buildAmbliFallbackNeighborhood } from './geo';
import {
  BLENDER_GIT_MIRROR,
  DEFAULT_BLENDER_EXE_PATH,
  generateBlenderPythonScript,
  generateMirrorCloneBat,
  generateWindowsBridgeBat,
  generateWindowsBuildBat,
} from './blenderExporter';
import { generateBlenderBridgeAddonScript } from './blenderBridgeAddon';

test('generateBlenderPythonScript emits real 3-unit brochure tower, rooms, and OSM neighborhood', () => {
  const floors = buildFloorSpecs(DEFAULT_PROJECT_CONFIG);
  const neighborhood = buildAmbliFallbackNeighborhood();
  const script = generateBlenderPythonScript(DEFAULT_PROJECT_CONFIG, floors, neighborhood);

  assert.ok(script.includes('import bpy'));
  assert.ok(script.includes('import bmesh'));
  assert.ok(script.includes('Principled BSDF'));
  assert.ok(script.includes('bpy.ops.export_scene.gltf'));
  assert.ok(script.includes('range(floors_count)'));
  assert.ok(script.includes('Central_8Lift_Core'));
  assert.ok(script.includes('Unit_West_4BHK_KitchenIsland'));
  assert.ok(script.includes('Unit_East_5BHK_GrandPiano'));
  assert.ok(script.includes('Unit_North_5BHK_Duplex_GlassLift'));
  assert.ok(script.includes('Amenity_Swimming_Pool'));
  assert.ok(script.includes('Copper_Soaking_Tub'));
  assert.ok(script.includes('OSM_BUILDINGS_JSON'));
  assert.ok(script.includes('blosm'));
  assert.ok(script.includes(String(DEFAULT_PROJECT_CONFIG.lat)));
});

test('Windows .bat launchers wire directly to local Blender 4.5 executable and blender.git mirror', () => {
  const buildBat = generateWindowsBuildBat(DEFAULT_BLENDER_EXE_PATH);
  const bridgeBat = generateWindowsBridgeBat('D:\\Blender\\blender.exe');
  const mirrorBat = generateMirrorCloneBat();

  assert.ok(buildBat.includes('C:\\Users\\krish\\tools\\blender-4.5\\blender.exe'));
  assert.ok(buildBat.includes('lamarque_blender_builder.py'));
  assert.ok(bridgeBat.includes('D:\\Blender\\blender.exe'));
  assert.ok(bridgeBat.includes('lamarque_blender_bridge_addon.py'));
  assert.ok(mirrorBat.includes(BLENDER_GIT_MIRROR));
});

test('generateBlenderBridgeAddonScript emits installable CORS HTTP Bridge (:17420) with 3-unit brochure builder', () => {
  const addon = generateBlenderBridgeAddonScript();

  assert.ok(addon.includes('bl_info ='));
  assert.ok(addon.includes('BRIDGE_PORT = 17420'));
  assert.ok(addon.includes('MCP_PORT = 9876'));
  assert.ok(addon.includes('Access-Control-Allow-Origin'));
  assert.ok(addon.includes('Unit_West_4BHK_Kitchen'));
  assert.ok(addon.includes('Unit_East_5BHK_GrandPiano'));
  assert.ok(addon.includes('Unit_North_5BHK_Duplex_Lift'));
  assert.ok(addon.includes('/status'));
  assert.ok(addon.includes('/build'));
  assert.ok(addon.includes('/export-glb'));
});
