import type { FloorSpec, NeighborhoodData, ProjectConfig } from '../types/project';

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  if (!Number.isFinite(n)) return [0.85, 0.82, 0.76];
  const r = Math.pow(((n >> 16) & 255) / 255, 2.2);
  const g = Math.pow(((n >> 8) & 255) / 255, 2.2);
  const b = Math.pow((n & 255) / 255, 2.2);
  return [Number(r.toFixed(4)), Number(g.toFixed(4)), Number(b.toFixed(4))];
}

export const DEFAULT_BLENDER_EXE_PATH = 'C:\\Users\\krish\\tools\\blender-4.5\\blender.exe';
export const BLENDER_GIT_MIRROR = 'https://projects.blender.org/blender/blender.git';

export function generateWindowsBuildBat(blenderExePath = DEFAULT_BLENDER_EXE_PATH): string {
  const safePath = (blenderExePath.trim() || DEFAULT_BLENDER_EXE_PATH).replace(/"/g, '');
  return `@echo off
setlocal
set "BLENDER_EXE=${safePath}"
if not exist "%BLENDER_EXE%" (
  echo [La Marque] Blender 4.5 executable not found at "%BLENDER_EXE%"
  echo Edit this path in the La Marque Blender Slide Bar or run setup_blender_mirror.bat
  pause
  exit /b 1
)
echo [La Marque] Launching Blender 4.5 to generate full 3-unit brochure tower, interiors, and Ambli OSM neighborhood...
"%BLENDER_EXE%" --python "%~dp0lamarque_blender_builder.py"
`;
}

export function generateWindowsBridgeBat(blenderExePath = DEFAULT_BLENDER_EXE_PATH): string {
  const safePath = (blenderExePath.trim() || DEFAULT_BLENDER_EXE_PATH).replace(/"/g, '');
  return `@echo off
setlocal
set "BLENDER_EXE=${safePath}"
if not exist "%BLENDER_EXE%" (
  echo [La Marque] Blender 4.5 executable not found at "%BLENDER_EXE%"
  echo Edit this path in the La Marque Blender Slide Bar or run setup_blender_mirror.bat
  pause
  exit /b 1
)
echo [La Marque] Starting Blender 4.5 with Live WebGL Bridge (:17420)...
"%BLENDER_EXE%" --python "%~dp0lamarque_blender_bridge_addon.py"
`;
}

export function generateMirrorCloneBat(): string {
  return `@echo off
setlocal
set "MIRROR_DIR=%USERPROFILE%\\blender-git\\blender"
if not exist "%MIRROR_DIR%" (
  mkdir "%USERPROFILE%\\blender-git" 2>nul
  echo [La Marque] Cloning official Blender mirror: ${BLENDER_GIT_MIRROR}
  git clone --depth 1 ${BLENDER_GIT_MIRROR} "%MIRROR_DIR%"
) else (
  echo [La Marque] Updating existing Blender mirror at "%MIRROR_DIR%"
  git -C "%MIRROR_DIR%" pull --ff-only
)
echo [La Marque] Blender source mirror ready at "%MIRROR_DIR%"
pause
`;
}

/**
 * Generates a complete, parametric Blender 4.5 Python (`bpy`) scene builder script
 * covering all three layers in exact 1:1 metric scale matching La Marque Brochure Pages 2-25:
 *   1. Exact Compact Brochure Podium + 44 South / 22 East Fluted Bronze Fins + Floor 3-4 Pool Deck
 *      + 8-Bay Stepped Tower + Floor 17 Open Skip/Refuge Floor + Twin Penthouse Crown Portals
 *   2. Exact Multi-Unit Floor Cutaway (West 4 BHK x01, East 5 BHK x02, North 5 BHK Duplex x03
 *      with Curved Stair wrapping Private Glass Lift, Central 8-Lift Core, Balcony Swings, Puja)
 *   3. Real OpenStreetMap 3D Surrounding Buildings & Roads (with Blosm GitHub add-on hook)
 */
export function generateBlenderPythonScript(
  config: ProjectConfig,
  floors: FloorSpec[],
  neighborhood?: NeighborhoodData,
): string {
  const [facR, facG, facB] = hexToRgbTuple(config.facadeColor);
  const [brR, brG, brB] = hexToRgbTuple(config.bronzeColor);
  const [glR, glG, glB] = hexToRgbTuple(config.glassTint);
  const safeName = config.projectName.replace(/[^a-zA-Z0-9 _-]/g, '');
  const floorStartElev = floors[0]?.elevationM ?? config.podiumHeightM + config.amenityHeightM;

  const osmBuildingsJson = JSON.stringify(
    (neighborhood?.buildings ?? []).slice(0, 140).map((b) => ({
      h: Number(b.height.toFixed(2)),
      k: b.kind === 'commercial' ? 1 : 0,
      fp: b.footprint.map(([x, z]) => [Number(x.toFixed(2)), Number((-z).toFixed(2))]),
    })),
  );
  const osmRoadsJson = JSON.stringify(
    (neighborhood?.roads ?? []).slice(0, 80).map((r) => ({
      w: Number(r.width.toFixed(2)),
      b: r.isBrts ? 1 : 0,
      pts: r.points.map(([x, z]) => [Number(x.toFixed(2)), Number((-z).toFixed(2))]),
    })),
  );

  return `# ============================================================================
# ${safeName} — Full Blender 4.5 3-Unit Brochure Tower + Interiors + OSM Builder
# Metric 1u = 1m | GPS Anchor: ${config.lat.toFixed(5)} N, ${config.lon.toFixed(5)} E
# Run with local Blender 4.5:
#   "${DEFAULT_BLENDER_EXE_PATH}" --python lamarque_blender_builder.py
# Blender Source Mirror: ${BLENDER_GIT_MIRROR}
# ============================================================================
import bpy
import bmesh
import json
import math

PROJECT_LAT = ${config.lat.toFixed(6)}
PROJECT_LON = ${config.lon.toFixed(6)}
OSM_BUILDINGS_JSON = r'''${osmBuildingsJson}'''
OSM_ROADS_JSON = r'''${osmRoadsJson}'''


def clear_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)


def configure_photoreal_render(scene):
    scene.unit_settings.system = 'METRIC'
    scene.render.engine = 'CYCLES'
    try:
        scene.view_settings.view_transform = 'AgX'
    except Exception:
        scene.view_settings.view_transform = 'Filmic'
    scene.view_settings.exposure = -0.45


def make_principled_mat(
    name,
    base_color,
    roughness=0.5,
    metallic=0.0,
    transmission=0.0,
    emission=None,
    emission_strength=0.0,
    noise_scale=0.0,
    vein_color=None,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    elif "Transmission" in bsdf.inputs:
        bsdf.inputs["Transmission"].default_value = transmission
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if noise_scale > 0.0:
        tex_coord = nodes.new(type='ShaderNodeTexCoord')
        noise = nodes.new(type='ShaderNodeTexNoise')
        noise.inputs["Scale"].default_value = noise_scale
        noise.inputs["Detail"].default_value = 6.0
        noise.inputs["Roughness"].default_value = 0.62
        links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])

        ramp = nodes.new(type='ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position = 0.35
        ramp.color_ramp.elements[0].color = (*base_color, 1.0)
        ramp.color_ramp.elements[1].position = 0.72
        vc = vein_color if vein_color else (
            min(1.0, base_color[0] * 1.12),
            min(1.0, base_color[1] * 1.12),
            min(1.0, base_color[2] * 1.12),
        )
        ramp.color_ramp.elements[1].color = (*vc, 1.0)
        links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
        links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

        bump = nodes.new(type='ShaderNodeBump')
        bump.inputs["Strength"].default_value = 0.08
        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def add_box(name, loc, size, mat, collection, bevel_width=0.025, rot_z=0.0):
    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = loc
    obj.rotation_euler = (0.0, 0.0, rot_z)
    obj.data.materials.append(mat)
    if bevel_width > 0:
        bev = obj.modifiers.new(name="Bevel", type='BEVEL')
        bev.width = bevel_width
        bev.segments = 2
    return obj


def add_polygon_extrusion(name, footprint, height, z_base, mat, collection):
    if len(footprint) < 3 or height <= 0.1:
        return None
    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    bm = bmesh.new()
    verts = [bm.verts.new((float(x), float(y), z_base)) for (x, y) in footprint]
    try:
        face = bm.faces.new(verts)
        res = bmesh.ops.extrude_face_region(bm, geom=[face])
        top_verts = [ele for ele in res["geom"] if isinstance(ele, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, verts=top_verts, vec=(0.0, 0.0, height))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    except Exception:
        bm.free()
        return None
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    return obj


def add_road_ribbon(name, pts, width, z_level, mat, collection):
    if len(pts) < 2:
        return None
    half_w = width * 0.5
    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    bm = bmesh.new()
    for i in range(len(pts) - 1):
        x1, y1 = pts[i]
        x2, y2 = pts[i + 1]
        dx, dy = x2 - x1, y2 - y1
        seg_len = math.hypot(dx, dy)
        if seg_len < 0.2:
            continue
        nx, ny = (-dy / seg_len) * half_w, (dx / seg_len) * half_w
        v1 = bm.verts.new((x1 + nx, y1 + ny, z_level))
        v2 = bm.verts.new((x2 + nx, y2 + ny, z_level))
        v3 = bm.verts.new((x2 - nx, y2 - ny, z_level))
        v4 = bm.verts.new((x1 - nx, y1 - ny, z_level))
        bm.faces.new((v1, v2, v3, v4))
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    return obj


# Brochure stepped plate polygon in Blender XY (Blender +Y = North = -Z in Three.js)
BROCHURE_PLATE_FP = [
    (-21.0, -10.2),
    (21.0, -10.2),
    (21.0, 5.8),
    (17.5, 5.8),
    (17.5, 21.6),
    (-1.2, 21.6),
    (-1.2, 5.8),
    (-21.0, 5.8),
]


def build_exterior_tower(col, mats, floors_count):
    mat_travertine, mat_bronze, mat_glass, mat_warm_cove, mat_water = mats
    # Site compound plinth (40m BRTS Rd South / 12m TPS East / Common Plot North)
    add_box("Compound_Plinth", (0, 0, 0.13), (78.0, 74.0, 0.26), mat_travertine, col, 0.02)

    # Compact Brochure Podium (9.3m height): West travertine 1/3 + East triple-height glazed lobby + 44/22 Fluted Bronze Fins
    podium_h = ${config.podiumHeightM.toFixed(2)}
    add_box("Podium_West_Travertine", (-14.2, 0.4, podium_h * 0.5), (14.4, 21.2, podium_h), mat_travertine, col)
    add_box("Podium_East_Lobby_Glazing", (7.4, 0.4, podium_h * 0.5), (27.4, 21.2, podium_h - 0.3), mat_glass, col)
    add_box("Porte_Cochere_Canopy", (18.2, -5.8, 4.6), (12.0, 8.6, 0.48), mat_bronze, col)
    for fi in range(44):
        fx = -6.8 + (fi / 43.0) * 28.0
        add_box(f"Podium_SouthFin_{fi}", (fx, -10.55, 4.8), (0.14, 0.42, 8.8), mat_bronze, col, 0.01)
    for fi in range(22):
        fy = -10.0 + (fi / 21.0) * 20.5
        add_box(f"Podium_EastFin_{fi}", (21.35, fy, 4.8), (0.42, 0.14, 8.8), mat_bronze, col, 0.01)

    # Floor 3-4 Amenity Club & North Swimming Pool (16.48x6.48m) + Children's Pool (6.44x5.78m)
    amen_h = ${config.amenityHeightM.toFixed(2)}
    amen_z = podium_h + amen_h * 0.5
    add_box("Amenity_Club_Core", (0, -2.1, amen_z), (42.0, 16.2, amen_h - 0.4), mat_glass, col)
    pool = add_box("Amenity_Swimming_Pool", (9.2, 16.2, podium_h + 0.42), (16.48, 6.48, 0.42), mat_water, col, 0.01)
    wave_mod = pool.modifiers.new(name="PoolRipples", type='WAVE')
    wave_mod.height = 0.022
    wave_mod.width = 0.65
    wave_mod.speed = 0.4
    add_box("Amenity_Childrens_Pool", (-5.5, 16.0, podium_h + 0.40), (6.44, 5.78, 0.36), mat_water, col, 0.01)

    # 25 Residential Floors matching brochure L-footprint + Floor 17 Skip/Refuge Floor + Penthouse Portals
    floor_h = ${config.floorHeightM.toFixed(2)}
    start_z = ${floorStartElev.toFixed(2)}
    for idx in range(floors_count):
        floor_num = 5 + idx
        fz = start_z + idx * floor_h
        is_skip = (floor_num == 17)
        add_polygon_extrusion(f"Floor_{floor_num}_Slab", BROCHURE_PLATE_FP, 0.34, fz, mat_travertine, col)
        if not is_skip:
            add_box(f"Floor_{floor_num}_Glass_S", (0, -2.1, fz + floor_h * 0.5), (40.2, 14.4, floor_h - 0.36), mat_glass, col, 0.01)
            add_box(f"Floor_{floor_num}_Glass_N", (8.15, 13.6, fz + floor_h * 0.5), (17.2, 14.6, floor_h - 0.36), mat_glass, col, 0.01)
            add_box(f"Floor_{floor_num}_InteriorCove", (0, -2.1, fz + floor_h * 0.5), (36.8, 12.2, floor_h - 0.55), mat_warm_cove, col, 0.0)
        # Projecting Living Balconies (9.13m West & East bays)
        add_box(f"Floor_{floor_num}_WestBalcony", (-9.45, -10.85, fz + 0.14), (8.9, 1.35, 0.26), mat_travertine, col)
        add_box(f"Floor_{floor_num}_EastBalcony", (9.5, -10.85, fz + 0.14), (8.9, 1.35, 0.26), mat_travertine, col)

    # 11-Pier South 8-Bay Structural Travertine Grid (Pages 2-5)
    top_z = start_z + floors_count * floor_h
    pier_h = top_z - start_z
    pier_mid_z = start_z + pier_h * 0.5
    for px in (-20.5, -16.1, -13.8, -9.5, -4.9, 0.0, 4.9, 9.5, 14.1, 16.8, 20.5):
        add_box(f"Facade_Pier_S_{px:.1f}", (px, -9.75, pier_mid_z), (0.85, 0.92, pier_h), mat_travertine, col)

    # Twin Double-Height Penthouse Crown Portals (Floors 28-29)
    add_box("Penthouse_Portal_West", (-9.4, -2.0, top_z - floor_h), (19.0, 15.8, floor_h * 2.0), mat_travertine, col)
    add_box("Penthouse_Portal_East", (9.4, -2.0, top_z - floor_h), (19.0, 15.8, floor_h * 2.0), mat_travertine, col)
    add_box("Crown_Sky_Frame", (0, -2.0, top_z + 0.4), (42.4, 16.4, 0.68), mat_bronze, col)


def build_showcase_interior(col, elev_z):
    mat_honed_marble = make_principled_mat("Honed_Calacatta_Marble", (0.76, 0.72, 0.65), roughness=0.46, noise_scale=2.2)
    mat_parquet = make_principled_mat("Herringbone_Walnut_Parquet", (0.31, 0.20, 0.13), roughness=0.56, noise_scale=8.5)
    mat_emerald_marble = make_principled_mat("Verde_Alpi_Emerald_Marble", (0.09, 0.22, 0.17), roughness=0.36, noise_scale=4.5, vein_color=(0.76, 0.68, 0.48))
    mat_obsidian_cap = make_principled_mat("Obsidian_Wall_Cap", (0.08, 0.085, 0.10), roughness=0.54, metallic=0.18)
    mat_walnut = make_principled_mat("Fluted_Walnut", (0.28, 0.17, 0.11), roughness=0.52, noise_scale=6.0)
    mat_boucle = make_principled_mat("Ivory_Boucle", (0.84, 0.80, 0.74), roughness=0.92)
    mat_onyx = make_principled_mat("Backlit_Onyx", (0.88, 0.72, 0.48), roughness=0.38, emission=(1.0, 0.72, 0.34), emission_strength=0.55)
    mat_copper = make_principled_mat("Copper_Bronze_Tub", (0.42, 0.25, 0.16), roughness=0.28, metallic=0.80)

    # Full Brochure Stepped Slab + Central 8-Lift Core
    add_polygon_extrusion("Suite_Marble_Slab", BROCHURE_PLATE_FP, 0.24, elev_z, mat_honed_marble, col)
    add_box("Central_8Lift_Core", (0.0, 7.7, elev_z + 1.4), (3.6, 3.8, 2.75), mat_obsidian_cap, col)

    # Unit x01: West 4 BHK Simplex (281.28 sq.m RERA / 5,955 sq.ft SBA)
    add_box("Unit_West_4BHK_Parquet_Master", (-16.8, 3.7, elev_z + 0.25), (7.2, 4.0, 0.02), mat_parquet, col, 0.0)
    sofa_w = add_box("Unit_West_4BHK_LivingSofa", (-11.2, -2.45, elev_z + 0.48), (3.0, 1.05, 0.44), mat_boucle, col, 0.06)
    sofa_w.modifiers.new(name="SmoothSubsurf", type='SUBSURF').levels = 1
    add_box("Unit_West_4BHK_KitchenIsland", (-6.6, 3.3, elev_z + 0.70), (2.4, 1.1, 0.92), mat_emerald_marble, col, 0.03)
    add_box("Unit_West_4BHK_PujaOnyx", (-13.2, -1.1, elev_z + 1.15), (1.2, 0.12, 1.7), mat_onyx, col, 0.01)
    add_box("Unit_West_4BHK_BalconySwing", (-12.1, -9.0, elev_z + 0.80), (1.45, 0.68, 0.16), mat_walnut, col, 0.02)
    tub = add_box("Copper_Soaking_Tub", (-11.4, 4.2, elev_z + 0.56), (1.8, 0.95, 0.58), mat_copper, col, 0.14)
    tub.modifiers.new(name="TubSmooth", type='SUBSURF').levels = 2

    # Unit x02: East 5 BHK Simplex (330.70 sq.m RERA / 6,945 sq.ft SBA)
    add_box("Unit_East_5BHK_Parquet_Master", (17.3, 3.7, elev_z + 0.25), (6.8, 4.0, 0.02), mat_parquet, col, 0.0)
    sofa_e = add_box("Unit_East_5BHK_LivingSofa", (11.6, -2.45, elev_z + 0.48), (3.1, 1.05, 0.44), mat_boucle, col, 0.06)
    sofa_e.modifiers.new(name="SmoothSubsurf", type='SUBSURF').levels = 1
    add_box("Unit_East_5BHK_GrandPiano", (6.4, -1.6, elev_z + 0.78), (1.4, 1.75, 0.28), mat_boucle, col, 0.05, 0.35)
    add_box("Unit_East_5BHK_KitchenIsland", (10.4, 3.4, elev_z + 0.70), (2.4, 1.1, 0.92), mat_emerald_marble, col, 0.03)
    add_box("Unit_East_5BHK_BalconySwing", (12.2, -9.0, elev_z + 0.80), (1.45, 0.68, 0.16), mat_walnut, col, 0.02)

    # Unit x03: North Sky Wing 5 BHK Duplex (455.64 sq.m RERA / 9,600 sq.ft SBA)
    add_box("Unit_North_5BHK_Duplex_GlassLift", (14.4, 16.0, elev_z + 1.48), (1.65, 1.5, 2.75), mat_obsidian_cap, col, 0.02)
    for rs in range(12):
        ang = -math.pi * 0.25 + (rs / 11.0) * math.pi * 1.18
        sx = 14.4 + math.cos(ang) * 1.95
        sy = 16.0 - math.sin(ang) * 1.95
        add_box(f"Unit_North_CurvedStair_{rs}", (sx, sy, elev_z + 0.32 + rs * 0.21), (1.15, 0.42, 0.12), mat_honed_marble, col, 0.01, ang)
    add_box("Unit_North_5BHK_Duplex_Kitchen", (2.8, 11.9, elev_z + 0.70), (3.2, 1.15, 0.92), mat_emerald_marble, col, 0.03)
    add_box("Unit_North_5BHK_Duplex_Living", (15.2, 10.2, elev_z + 0.48), (1.1, 3.6, 0.44), mat_boucle, col, 0.06)


def bake_cycles_lightmaps(scene, target_obj_name="Suite_Marble_Slab", resolution=1024):
    """Optional Cycles GI lightmap baker when running headless/GUI render in Windows Blender 4.5."""
    obj = bpy.data.objects.get(target_obj_name)
    if obj is None or not obj.data.materials:
        return
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    img = bpy.data.images.new(name=f"{target_obj_name}_GI_Bake", width=resolution, height=resolution)
    mat = obj.data.materials[0]
    nodes = mat.node_tree.nodes
    tex_node = nodes.new(type='ShaderNodeTexImage')
    tex_node.image = img
    nodes.active = tex_node
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    try:
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
        bpy.ops.object.mode_set(mode='OBJECT')
        bpy.ops.object.bake(type='COMBINED', use_clear=True)
    except Exception as exc:
        print("Cycles lightmap bake skipped:", exc)


def build_osm_neighborhood(col):
    buildings = json.loads(OSM_BUILDINGS_JSON)
    roads = json.loads(OSM_ROADS_JSON)
    mat_osm_res = make_principled_mat("OSM_Residential_Block", (0.72, 0.68, 0.63), roughness=0.76)
    mat_osm_com = make_principled_mat("OSM_Commercial_Tower", (0.44, 0.49, 0.55), roughness=0.48, metallic=0.35)
    mat_asphalt = make_principled_mat("Ambli_Asphalt", (0.14, 0.15, 0.17), roughness=0.84)

    for idx, b in enumerate(buildings):
        mat = mat_osm_com if b["k"] == 1 else mat_osm_res
        add_polygon_extrusion(f"OSM_Bldg_{idx}", b["fp"], b["h"], 0.0, mat, col)
    for idx, r in enumerate(roads):
        add_road_ribbon(f"OSM_Road_{idx}", r["pts"], r["w"], 0.05 if r["b"] == 0 else 0.07, mat_asphalt, col)

    if "blosm" in bpy.context.preferences.addons:
        print(f"Blosm detected! Ready for live OSM sync at {PROJECT_LAT}, {PROJECT_LON}.")


def build_lamarque():
    clear_scene()
    scene = bpy.context.scene
    configure_photoreal_render(scene)

    col_ext = bpy.data.collections.new("${safeName}_Exterior")
    col_int = bpy.data.collections.new("${safeName}_3Unit_Interior")
    col_osm = bpy.data.collections.new("Ambli_OSM_Neighborhood")
    scene.collection.children.link(col_ext)
    scene.collection.children.link(col_int)
    scene.collection.children.link(col_osm)

    mat_travertine = make_principled_mat("Travertine_Limestone", (${facR}, ${facG}, ${facB}), roughness=0.82, metallic=0.02, noise_scale=3.2)
    mat_bronze = make_principled_mat("Champagne_Bronze", (${brR}, ${brG}, ${brB}), roughness=0.32, metallic=0.82)
    mat_glass = make_principled_mat("Curtain_Glass", (${glR}, ${glG}, ${glB}), roughness=0.10, metallic=0.04, transmission=0.64)
    mat_warm_cove = make_principled_mat("Warm_Interior_2700K", (0.95, 0.80, 0.58), roughness=0.45, emission=(1.0, 0.78, 0.46), emission_strength=0.65)
    mat_water = make_principled_mat("Reflecting_Pool_Water", (0.10, 0.34, 0.40), roughness=0.08, transmission=0.60)

    build_exterior_tower(col_ext, (mat_travertine, mat_bronze, mat_glass, mat_warm_cove, mat_water), ${floors.length})
    build_showcase_interior(col_int, ${(floorStartElev + 8 * config.floorHeightM).toFixed(2)})
    build_osm_neighborhood(col_osm)

    sun_data = bpy.data.lights.new(name="GoldenHour_Sun", type='SUN')
    sun_data.energy = 1.65
    sun_data.angle = math.radians(1.5)
    sun_data.color = (1.0, 0.84, 0.64)
    sun_obj = bpy.data.objects.new(name="GoldenHour_Sun", object_data=sun_data)
    col_ext.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(74), 0, math.radians(-115))

    if scene.world is None:
        scene.world = bpy.data.worlds.new("LaMarque_Sky")
    scene.world.use_nodes = True
    nodes = scene.world.node_tree.nodes
    sky = nodes.new(type='ShaderNodeTexSky')
    sky.sky_type = 'NISHITA'
    sky.sun_elevation = math.radians(14.5)
    bg = nodes.get("Background")
    if bg:
        scene.world.node_tree.links.new(sky.outputs["Color"], bg.inputs["Color"])
        bg.inputs["Strength"].default_value = 0.38

    try:
        bpy.ops.export_scene.gltf(
            filepath="lamarque_exported.glb",
            export_format='GLB',
            export_apply=True
        )
        print("Exported lamarque_exported.glb successfully.")
    except Exception as exc:
        print("GLB export skipped:", exc)


if __name__ == "__main__":
    build_lamarque()
`;
}
