import type { FloorSpec, NeighborhoodData, ProjectConfig } from '../types/project';

export interface LocalBlenderStatus {
  online: boolean;
  bridge: string;
  port: number;
  blenderVersion: string | null;
  hasBlosm: boolean;
  hasMcp: boolean;
}

export const LOCAL_BLENDER_BRIDGE_URL = 'http://127.0.0.1:17420';

/**
 * Priority 1: Probes the user's locally installed Blender via `lamarque_blender_bridge_addon.py`
 * running on `http://127.0.0.1:17420/status`. Gracefully returns offline status without throwing.
 */
export async function probeLocalBlenderBridge(
  baseUrl = LOCAL_BLENDER_BRIDGE_URL,
  timeoutMs = 1200,
): Promise<LocalBlenderStatus> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/status`, {
      method: 'GET',
      mode: 'cors',
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        online: false,
        bridge: 'offline',
        port: 17420,
        blenderVersion: null,
        hasBlosm: false,
        hasMcp: false,
      };
    }
    const json = (await res.json()) as Partial<LocalBlenderStatus> & { ok?: boolean };
    return {
      online: Boolean(json.ok),
      bridge: json.bridge ?? 'local-blender-addon',
      port: json.port ?? 17420,
      blenderVersion: json.blenderVersion ?? null,
      hasBlosm: Boolean(json.hasBlosm),
      hasMcp: Boolean(json.hasMcp),
    };
  } catch {
    return {
      online: false,
      bridge: 'offline',
      port: 17420,
      blenderVersion: null,
      hasBlosm: false,
      hasMcp: false,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Priority 1 Live Sync: Sends architectural parameters, floors, and real OSM context
 * to the locally installed Blender Bridge, triggers procedural generation, and streams back
 * the compiled binary `.glb` buffer ready for WebGL loading.
 */
export async function buildAndPullFromLocalBlender(
  config: ProjectConfig,
  floors: FloorSpec[],
  neighborhood: NeighborhoodData,
  options: { includeInterior: boolean; includeOsm: boolean },
  baseUrl = LOCAL_BLENDER_BRIDGE_URL,
): Promise<ArrayBuffer> {
  const buildRes = await fetch(`${baseUrl}/build`, {
    method: 'POST',
    mode: 'cors',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      config,
      floors: floors.map((f) => ({ floorNumber: f.floorNumber, elevationM: f.elevationM })),
      neighborhood: {
        buildings: neighborhood.buildings.slice(0, 120),
        roads: neighborhood.roads.slice(0, 60),
      },
      includeInterior: options.includeInterior,
      includeOsm: options.includeOsm,
    }),
  });
  if (!buildRes.ok) {
    throw new Error(`Local Blender build failed (${buildRes.status})`);
  }

  const glbRes = await fetch(`${baseUrl}/export-glb`, {
    method: 'GET',
    mode: 'cors',
  });
  if (!glbRes.ok) {
    throw new Error(`Local Blender GLB export failed (${glbRes.status})`);
  }
  return glbRes.arrayBuffer();
}
