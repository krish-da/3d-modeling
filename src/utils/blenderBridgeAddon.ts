/**
 * Generates an installable Blender 4.x Live Bridge Add-on (`lamarque_blender_bridge_addon.py`).
 * Priority 1 connection: runs a CORS-enabled local HTTP server on `http://127.0.0.1:17420`
 * inside the user's already-installed local Blender so the web app can trigger builds,
 * inspect Blosm / GitHub Blender-MCP (:9876), and stream `.glb` assets directly into WebGL.
 */
export function generateBlenderBridgeAddonScript(): string {
  return `bl_info = {
    "name": "La Marque Live WebGL Bridge",
    "author": "La Marque Architectural Studio",
    "version": (2, 0, 0),
    "blender": (4, 0, 0),
    "location": "View3D > Sidebar > La Marque Bridge",
    "description": "Live CORS HTTP bridge (:17420) syncing installed local Blender 4.x + 3-unit brochure tower + OSM with WebGL",
    "category": "Import-Export",
}

import bpy
import bmesh
import http.server
import json
import math
import os
import queue
import socket
import tempfile
import threading
import urllib.parse

BRIDGE_PORT = 17420
MCP_PORT = 9876
_SERVER = None
_THREAD = None
_CMD_QUEUE = queue.Queue()
_LAST_GLB_PATH = os.path.join(tempfile.gettempdir(), "lamarque_live_bridge.glb")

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


def _check_tcp_port(port):
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=0.2):
            return True
    except Exception:
        return False


def _make_mat(name, rgba, roughness=0.5, metallic=0.0, transmission=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*rgba[:3], 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Transmission Weight" in bsdf.inputs:
            bsdf.inputs["Transmission Weight"].default_value = transmission
        if emission and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission[:3], 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def _hex_to_linear(hex_str):
    clean = str(hex_str or "#dfd6c7").lstrip("#")
    if len(clean) == 3:
        clean = "".join(c * 2 for c in clean)
    try:
        r = (int(clean[0:2], 16) / 255.0) ** 2.2
        g = (int(clean[2:4], 16) / 255.0) ** 2.2
        b = (int(clean[4:6], 16) / 255.0) ** 2.2
        return (r, g, b)
    except Exception:
        return (0.76, 0.71, 0.63)


def _add_box(name, loc, size, mat, col, rot_z=0.0):
    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = loc
    obj.rotation_euler = (0.0, 0.0, rot_z)
    obj.data.materials.append(mat)
    bev = obj.modifiers.new(name="Bevel", type='BEVEL')
    bev.width = 0.025
    bev.segments = 2
    return obj


def _add_poly(name, fp, h, z_base, mat, col):
    mesh = bpy.data.meshes.new(name + "_mesh")
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    bm = bmesh.new()
    try:
        verts = [bm.verts.new((float(x), float(y), z_base)) for x, y in fp]
        face = bm.faces.new(verts)
        res = bmesh.ops.extrude_face_region(bm, geom=[face])
        top_v = [e for e in res["geom"] if isinstance(e, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, verts=top_v, vec=(0.0, 0.0, h))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    except Exception:
        pass
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    return obj


def _build_scene_from_payload(payload):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

    cfg = payload.get("config", {})
    floors = payload.get("floors", [])
    neighborhood = payload.get("neighborhood", {})
    include_osm = bool(payload.get("includeOsm", True))
    include_interior = bool(payload.get("includeInterior", True))

    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    col = bpy.data.collections.new("LaMarque_Live_Bridge")
    scene.collection.children.link(col)

    mat_trav = _make_mat("Travertine", _hex_to_linear(cfg.get("facadeColor")), roughness=0.82, metallic=0.02)
    mat_bronze = _make_mat("Bronze", _hex_to_linear(cfg.get("bronzeColor")), roughness=0.32, metallic=0.82)
    mat_glass = _make_mat("Glass", _hex_to_linear(cfg.get("glassTint")), roughness=0.10, transmission=0.64)
    mat_warm = _make_mat("WarmCove", (0.95, 0.80, 0.58), roughness=0.45, emission=(1.0, 0.78, 0.46), emission_strength=0.65)
    mat_emerald = _make_mat("VerdeAlpi", (0.09, 0.22, 0.17), roughness=0.36)
    mat_marble = _make_mat("HonedMarble", (0.76, 0.72, 0.65), roughness=0.46)
    mat_water = _make_mat("PoolWater", (0.10, 0.34, 0.40), roughness=0.08, transmission=0.60)

    podium_h = float(cfg.get("podiumHeightM", 9.3))
    amenity_h = float(cfg.get("amenityHeightM", 12.2))
    floor_h = float(cfg.get("floorHeightM", 3.96))

    _add_box("Compound_Plinth", (0, 0, 0.13), (78.0, 74.0, 0.26), mat_trav, col)
    _add_box("Podium_West_Travertine", (-14.2, 0.4, podium_h * 0.5), (14.4, 21.2, podium_h), mat_trav, col)
    _add_box("Podium_East_Lobby", (7.4, 0.4, podium_h * 0.5), (27.4, 21.2, podium_h - 0.3), mat_glass, col)
    _add_box("Porte_Cochere_Canopy", (18.2, -5.8, 4.6), (12.0, 8.6, 0.48), mat_bronze, col)
    _add_box("Amenity_Club", (0, -2.1, podium_h + amenity_h * 0.5), (42.0, 16.2, amenity_h - 0.4), mat_glass, col)
    _add_box("Amenity_Swimming_Pool", (9.2, 16.2, podium_h + 0.42), (16.48, 6.48, 0.42), mat_water, col)
    _add_box("Amenity_Childrens_Pool", (-5.5, 16.0, podium_h + 0.40), (6.44, 5.78, 0.36), mat_water, col)
    for fi in range(44):
        fx = -6.8 + (fi / 43.0) * 28.0
        _add_box(f"SouthBronzeFin_{fi}", (fx, -10.55, 4.8), (0.14, 0.42, 8.8), mat_bronze, col)
    for fi in range(22):
        fy = -10.0 + (fi / 21.0) * 20.5
        _add_box(f"EastBronzeFin_{fi}", (21.35, fy, 4.8), (0.42, 0.14, 8.8), mat_bronze, col)

    floor_count = max(1, len(floors) or 25)
    start_z = podium_h + amenity_h
    for idx in range(floor_count):
        fz = start_z + idx * floor_h
        is_skip = ((5 + idx) == 17)
        _add_poly(f"Floor_{5 + idx}_Slab", BROCHURE_PLATE_FP, 0.34, fz, mat_trav, col)
        if not is_skip:
            _add_box(f"Floor_{5 + idx}_GlassS", (0, -2.1, fz + floor_h * 0.5), (40.2, 14.4, floor_h - 0.36), mat_glass, col)
            _add_box(f"Floor_{5 + idx}_GlassN", (8.15, 13.6, fz + floor_h * 0.5), (17.2, 14.6, floor_h - 0.36), mat_glass, col)
            _add_box(f"Floor_{5 + idx}_Cove", (0, -2.1, fz + floor_h * 0.5), (36.8, 12.2, floor_h - 0.55), mat_warm, col)

    if include_interior:
        showcase_z = start_z + 8 * floor_h
        mat_parquet = _make_mat("Herringbone_Parquet", (0.31, 0.20, 0.13), roughness=0.56)
        mat_boucle = _make_mat("Ivory_Boucle", (0.84, 0.80, 0.74), roughness=0.92)
        mat_copper = _make_mat("Copper_Tub", (0.42, 0.25, 0.16), roughness=0.28, metallic=0.80)
        _add_poly("Cutaway_BrochureSlab", BROCHURE_PLATE_FP, 0.24, showcase_z, mat_marble, col)
        _add_box("Central_8Lift_Core", (0.0, 7.7, showcase_z + 1.4), (3.6, 3.8, 2.75), mat_bronze, col)
        # Unit x01: West 4 BHK
        _add_box("Unit_West_4BHK_Parquet", (-16.8, 3.7, showcase_z + 0.25), (7.2, 4.0, 0.02), mat_parquet, col)
        _add_box("Unit_West_4BHK_Sofa", (-11.2, -2.45, showcase_z + 0.48), (3.0, 1.05, 0.44), mat_boucle, col)
        _add_box("Unit_West_4BHK_Kitchen", (-6.6, 3.3, showcase_z + 0.70), (2.4, 1.1, 0.92), mat_emerald, col)
        _add_box("Copper_Soaking_Tub", (-11.4, 4.2, showcase_z + 0.56), (1.8, 0.95, 0.58), mat_copper, col)
        # Unit x02: East 5 BHK
        _add_box("Unit_East_5BHK_Parquet", (17.3, 3.7, showcase_z + 0.25), (6.8, 4.0, 0.02), mat_parquet, col)
        _add_box("Unit_East_5BHK_Sofa", (11.6, -2.45, showcase_z + 0.48), (3.1, 1.05, 0.44), mat_boucle, col)
        _add_box("Unit_East_5BHK_GrandPiano", (6.4, -1.6, showcase_z + 0.78), (1.4, 1.75, 0.28), mat_boucle, col, 0.35)
        _add_box("Unit_East_5BHK_Kitchen", (10.4, 3.4, showcase_z + 0.70), (2.4, 1.1, 0.92), mat_emerald, col)
        # Unit x03: North 5 BHK Duplex + Curved Stair
        _add_box("Unit_North_5BHK_Duplex_Lift", (14.4, 16.0, showcase_z + 1.48), (1.65, 1.5, 2.75), mat_bronze, col)
        _add_box("Unit_North_5BHK_Duplex_Kitchen", (2.8, 11.9, showcase_z + 0.70), (3.2, 1.15, 0.92), mat_emerald, col)

    if include_osm:
        mat_osm = _make_mat("OSM_Context", (0.68, 0.64, 0.59), roughness=0.78)
        for idx, b in enumerate(neighborhood.get("buildings", [])[:120]):
            fp = b.get("footprint", [])
            h = float(b.get("height", 12.0))
            if len(fp) < 3:
                continue
            _add_poly(f"OSM_B_{idx}", [(x, -z) for x, z in fp], h, 0.0, mat_osm, col)

    bpy.ops.export_scene.gltf(filepath=_LAST_GLB_PATH, export_format='GLB', export_apply=True)
    return _LAST_GLB_PATH


def _run_on_main_thread(fn):
    done = threading.Event()
    result = {"value": None, "error": None}
    def wrapper():
        try:
            result["value"] = fn()
        except Exception as exc:
            result["error"] = str(exc)
        finally:
            done.set()
    _CMD_QUEUE.put(wrapper)
    done.wait(timeout=45.0)
    if result["error"]:
        raise RuntimeError(result["error"])
    return result["value"]


def _pump_queue():
    while not _CMD_QUEUE.empty():
        fn = _CMD_QUEUE.get_nowait()
        fn()
    return 0.05


class LaMarqueBridgeHandler(http.server.BaseHTTPRequestHandler):
    def _send_cors(self, status=200, content_type="application/json"):
        self.send_response(status)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Type", content_type)
        self.end_headers()

    def do_OPTIONS(self):
        self._send_cors(204)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/status":
            has_blosm = "blosm" in bpy.context.preferences.addons
            has_mcp = _check_tcp_port(MCP_PORT)
            payload = {
                "ok": True,
                "bridge": "local-blender-addon",
                "port": BRIDGE_PORT,
                "blenderVersion": bpy.app.version_string,
                "hasBlosm": has_blosm,
                "hasMcp": has_mcp,
            }
            self._send_cors(200, "application/json")
            self.wfile.write(json.dumps(payload).encode("utf-8"))
        elif parsed.path == "/export-glb":
            if not os.path.exists(_LAST_GLB_PATH):
                _run_on_main_thread(lambda: bpy.ops.export_scene.gltf(filepath=_LAST_GLB_PATH, export_format='GLB', export_apply=True))
            with open(_LAST_GLB_PATH, "rb") as fh:
                data = fh.read()
            self._send_cors(200, "model/gltf-binary")
            self.wfile.write(data)
        else:
            self._send_cors(404)
            self.wfile.write(b'{"error":"not_found"}')

    def do_POST(self):
        if self.path == "/build":
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length) if length > 0 else b"{}"
            payload = json.loads(raw.decode("utf-8"))
            glb_path = _run_on_main_thread(lambda: _build_scene_from_payload(payload))
            self._send_cors(200, "application/json")
            self.wfile.write(json.dumps({"ok": True, "glbPath": glb_path}).encode("utf-8"))
        else:
            self._send_cors(404)
            self.wfile.write(b'{"error":"not_found"}')

    def log_message(self, format, *args):
        return


class LAMARQUE_OT_StartBridge(bpy.types.Operator):
    bl_idname = "lamarque.start_bridge"
    bl_label = "Start Local Bridge (:17420)"

    def execute(self, context):
        global _SERVER, _THREAD
        if _SERVER is None:
            if not bpy.app.timers.is_registered(_pump_queue):
                bpy.app.timers.register(_pump_queue)
            _SERVER = http.server.ThreadingHTTPServer(("127.0.0.1", BRIDGE_PORT), LaMarqueBridgeHandler)
            _THREAD = threading.Thread(target=_SERVER.serve_forever, daemon=True)
            _THREAD.start()
        self.report({'INFO'}, f"La Marque Bridge listening on http://127.0.0.1:{BRIDGE_PORT}")
        return {'FINISHED'}


class LAMARQUE_OT_StopBridge(bpy.types.Operator):
    bl_idname = "lamarque.stop_bridge"
    bl_label = "Stop Bridge"

    def execute(self, context):
        global _SERVER
        if _SERVER is not None:
            _SERVER.shutdown()
            _SERVER.server_close()
            _SERVER = None
        return {'FINISHED'}


class LAMARQUE_PT_BridgePanel(bpy.types.Panel):
    bl_label = "La Marque Live Bridge"
    bl_idname = "LAMARQUE_PT_bridge"
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'La Marque Bridge'

    def draw(self, context):
        layout = self.layout
        running = _SERVER is not None
        layout.label(text=f"Local Bridge :17420 — {'ONLINE' if running else 'STOPPED'}")
        layout.operator("lamarque.start_bridge" if not running else "lamarque.stop_bridge")
        layout.label(text=f"GitHub MCP (:9876): {'DETECTED' if _check_tcp_port(MCP_PORT) else 'Standby'}")


classes = (LAMARQUE_OT_StartBridge, LAMARQUE_OT_StopBridge, LAMARQUE_PT_BridgePanel)


def register():
    for c in classes:
        bpy.utils.register_class(c)


def unregister():
    global _SERVER
    if _SERVER is not None:
        _SERVER.shutdown()
        _SERVER.server_close()
        _SERVER = None
    for c in reversed(classes):
        bpy.utils.unregister_class(c)


if __name__ == "__main__":
    register()
    bpy.ops.lamarque.start_bridge()
`;
}
