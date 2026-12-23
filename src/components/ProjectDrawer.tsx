import { useEffect, useState, type ChangeEvent } from 'react';
import { X, RotateCcw, Upload, Download, Box, RefreshCw, Plug, Terminal } from 'lucide-react';
import type { FloorSpec, NeighborhoodData, ProjectConfig } from '../types/project';
import { DEFAULT_PROJECT_CONFIG } from '../utils/buildingSpec';
import {
  BLENDER_GIT_MIRROR,
  DEFAULT_BLENDER_EXE_PATH,
  generateBlenderPythonScript,
  generateMirrorCloneBat,
  generateWindowsBridgeBat,
  generateWindowsBuildBat,
} from '../utils/blenderExporter';
import { generateBlenderBridgeAddonScript } from '../utils/blenderBridgeAddon';
import {
  buildAndPullFromLocalBlender,
  probeLocalBlenderBridge,
  type LocalBlenderStatus,
} from '../utils/blenderBridgeClient';

export type ProjectDrawerTab = 'blender' | 'architecture' | 'csv';

interface ProjectDrawerProps {
  open: boolean;
  activeTab: ProjectDrawerTab;
  onTabChange: (tab: ProjectDrawerTab) => void;
  config: ProjectConfig;
  floors: FloorSpec[];
  neighborhood: NeighborhoodData;
  loadedBlenderName: string | null;
  blenderError: string | null;
  onImportBlenderModel: (file: File, target: 'tower' | 'interior' | 'scene') => void;
  onLoadBlenderBuffer: (buf: ArrayBuffer, name: string, target: 'tower' | 'interior' | 'scene') => Promise<void>;
  onClearBlenderModel: () => void;
  onApply: (next: ProjectConfig) => void;
  onClose: () => void;
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/x-python' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ProjectDrawer({
  open,
  activeTab,
  onTabChange,
  config,
  floors,
  neighborhood,
  loadedBlenderName,
  blenderError,
  onImportBlenderModel,
  onLoadBlenderBuffer,
  onClearBlenderModel,
  onApply,
  onClose,
}: ProjectDrawerProps) {
  const [draft, setDraft] = useState<ProjectConfig>(config);
  const [blenderExePath, setBlenderExePath] = useState<string>(DEFAULT_BLENDER_EXE_PATH);
  const [blenderTarget, setBlenderTarget] = useState<'tower' | 'interior' | 'scene'>('scene');
  const [includeInterior, setIncludeInterior] = useState<boolean>(true);
  const [includeOsm, setIncludeOsm] = useState<boolean>(true);
  const [bridgeStatus, setBridgeStatus] = useState<LocalBlenderStatus | null>(null);
  const [probingBridge, setProbingBridge] = useState<boolean>(false);
  const [syncingBridge, setSyncingBridge] = useState<boolean>(false);
  const [bridgeMessage, setBridgeMessage] = useState<string | null>(null);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  if (!open) return null;

  const handleBlueprintUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((prev) => ({ ...prev, blueprintDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleBlenderGlbUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onImportBlenderModel(file, blenderTarget);
    e.target.value = '';
  };

  const handleDownloadBlenderScript = () => {
    const py = generateBlenderPythonScript(draft, floors, neighborhood);
    downloadTextFile('lamarque_blender_builder.py', py);
  };

  const handleDownloadBridgeAddon = () => {
    const addon = generateBlenderBridgeAddonScript();
    downloadTextFile('lamarque_blender_bridge_addon.py', addon);
  };

  const handleDownloadBuildBat = () => {
    downloadTextFile('run_lamarque_blender45.bat', generateWindowsBuildBat(blenderExePath));
  };

  const handleDownloadBridgeBat = () => {
    downloadTextFile('start_bridge_blender45.bat', generateWindowsBridgeBat(blenderExePath));
  };

  const handleDownloadMirrorBat = () => {
    downloadTextFile('setup_blender_mirror.bat', generateMirrorCloneBat());
  };

  const handleTestBridge = async () => {
    setProbingBridge(true);
    setBridgeMessage(null);
    const status = await probeLocalBlenderBridge();
    setBridgeStatus(status);
    setProbingBridge(false);
    if (status.online) {
      setBridgeMessage(
        `Connected to local Blender ${status.blenderVersion ?? '4.x'} on :17420${
          status.hasBlosm ? ' · Blosm ready' : ''
        }${status.hasMcp ? ' · GitHub MCP (:9876) active' : ''}.`,
      );
    } else {
      setBridgeMessage(
        'Local Blender bridge (:17420) not started yet. Install the Bridge Add-on below in your computer’s Blender and click Start Local Bridge.',
      );
    }
  };

  const handleSyncFromLocalBlender = async () => {
    setSyncingBridge(true);
    setBridgeMessage(null);
    try {
      const glbBuffer = await buildAndPullFromLocalBlender(draft, floors, neighborhood, {
        includeInterior,
        includeOsm,
      });
      await onLoadBlenderBuffer(
        glbBuffer,
        'Live Local Blender Scene (.glb)',
        blenderTarget,
      );
      setBridgeMessage('Synced live .glb geometry from your installed local Blender into WebGL.');
    } catch {
      setBridgeMessage(
        'Could not reach local Blender on 127.0.0.1:17420. Make sure Blender is open with Start Local Bridge active.',
      );
    } finally {
      setSyncingBridge(false);
    }
  };

  return (
    <aside
      aria-label="Project Input & Blender Bridge Slide Bar"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-white/15 bg-[#111319] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#f4f1ea]">
            La Marque Studio &amp; Blender Bridge
          </h2>
          <p className="text-[11px] text-[#9e998e]">
            Context: {neighborhood.source} · {neighborhood.buildings.length} OSM blocks
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Slide Bar"
          className="rounded-lg p-1.5 text-[#a6a197] hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 3-Tab Slide Bar Navigation */}
      <div className="grid grid-cols-3 gap-1 border-b border-white/10 bg-[#0d0e11] px-4 py-2">
        {(
          [
            { id: 'blender', label: 'Blender Bridge' },
            { id: 'architecture', label: 'Architecture' },
            { id: 'csv', label: 'Unit CSV' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              aria-selected={active}
              className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#c8a875] text-[#0d0e11]'
                  : 'text-[#a6a197] hover:bg-white/5 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="subtle-scroll flex-1 space-y-4 overflow-y-auto p-5">
        {activeTab === 'blender' && (
          <>
            {/* Priority 1: Local Installed Blender 4.5 Path & Live Bridge */}
            <div className="rounded-xl border border-[#c8a875]/40 bg-[#171921] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#f4f1ea]">
                    <Plug className="h-3.5 w-3.5 text-[#c8a875]" />
                    <span>Priority 1 · Local Blender 4.5 (:17420)</span>
                  </span>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#a6a197]">
                    Uses your installed Windows Blender 4.5 directly to generate exterior wings, every interior room corner, and OSM streets in Cycles/EEVEE and stream live `.glb` back here.
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor="blender-exe-path" className="block text-[10px] font-medium text-[#d4cfc4]">
                  Local Blender 4.5 Executable Path
                </label>
                <input
                  id="blender-exe-path"
                  type="text"
                  value={blenderExePath}
                  onChange={(e) => setBlenderExePath(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#111319] px-2.5 py-1.5 font-mono-num text-[11px] text-[#e9d3a8] outline-none focus:border-[#c8a875]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#d4cfc4]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeInterior}
                    onChange={(e) => setIncludeInterior(e.target.checked)}
                    className="accent-[#c8a875]"
                  />
                  <span>Include Showcase Interior</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeOsm}
                    onChange={(e) => setIncludeOsm(e.target.checked)}
                    className="accent-[#c8a875]"
                  />
                  <span>Include OSM 3D Context</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleTestBridge}
                  disabled={probingBridge}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#1e212b] px-3 py-2 text-[11px] font-medium text-[#f4f1ea] hover:border-[#c8a875] disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 text-[#c8a875] ${probingBridge ? 'animate-spin' : ''}`} />
                  <span>{probingBridge ? 'Checking…' : 'Test Local Blender'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSyncFromLocalBlender}
                  disabled={syncingBridge}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#c8a875] px-3 py-2 text-[11px] font-semibold text-[#0d0e11] hover:bg-[#d9ba84] disabled:opacity-60 cursor-pointer"
                >
                  <Box className="h-3.5 w-3.5" />
                  <span>{syncingBridge ? 'Syncing .glb…' : 'Build & Sync Live'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadBridgeBat}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#c8a875]/55 bg-[#13151c] px-2.5 py-2 text-[10px] font-medium text-[#e9d3a8] hover:bg-[#1e212b] cursor-pointer"
                >
                  <Terminal className="h-3.5 w-3.5 text-[#c8a875]" />
                  <span>Start Bridge .bat</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBuildBat}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#c8a875]/55 bg-[#13151c] px-2.5 py-2 text-[10px] font-medium text-[#e9d3a8] hover:bg-[#1e212b] cursor-pointer"
                >
                  <Terminal className="h-3.5 w-3.5 text-[#c8a875]" />
                  <span>Run Builder .bat</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadBridgeAddon}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#c8a875]/55 bg-[#13151c] px-2.5 py-2 text-[10px] font-medium text-[#e9d3a8] hover:bg-[#1e212b] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-[#c8a875]" />
                  <span>Bridge Add-on (.py)</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMirrorBat}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#c8a875]/55 bg-[#13151c] px-2.5 py-2 text-[10px] font-medium text-[#e9d3a8] hover:bg-[#1e212b] cursor-pointer"
                >
                  <Terminal className="h-3.5 w-3.5 text-[#c8a875]" />
                  <span>Clone blender.git</span>
                </button>
              </div>

              <p className="text-[10px] leading-relaxed text-[#8b867d]">
                Put `.bat` and `.py` in the same folder on Windows &amp; double-click `start_bridge_blender45.bat` to launch your local `blender.exe` on `:17420`, then click Build &amp; Sync Live. Source mirror: {BLENDER_GIT_MIRROR}.
              </p>

              {bridgeStatus && (
                <div className="rounded-lg border border-white/10 bg-[#111319] px-3 py-2 text-[11px] text-[#d4cfc4]">
                  Status: {bridgeStatus.online ? `Online (${bridgeStatus.blenderVersion ?? '4.x'})` : 'Standby (:17420 offline)'}
                  {bridgeStatus.hasMcp ? ' · GitHub MCP (:9876) Detected' : ''}
                  {bridgeStatus.hasBlosm ? ' · Blosm Active' : ''}
                </div>
              )}

              {bridgeMessage && (
                <p className="text-[11px] leading-relaxed text-[#e9d3a8]">{bridgeMessage}</p>
              )}
            </div>

            {/* Priority 2: Full Offline Blender .py Generator + GitHub Bridge + GLB Import */}
            <div className="rounded-xl border border-white/15 bg-[#15171e] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#f4f1ea]">
                  Priority 2 · GitHub Bridge (MCP / Blosm) &amp; .GLB Import
                </span>
                <select
                  aria-label="Blender Import Target"
                  value={blenderTarget}
                  onChange={(e) => setBlenderTarget(e.target.value as 'tower' | 'interior' | 'scene')}
                  className="rounded-md border border-white/15 bg-[#111319] px-2 py-1 text-[11px] text-[#e6e2d8] outline-none"
                >
                  <option value="scene">Full Scene</option>
                  <option value="tower">Tower Slot</option>
                  <option value="interior">Interior Suite</option>
                </select>
              </div>

              <p className="text-[11px] leading-relaxed text-[#9e998e]">
                Embeds all 29 brochure floors, 44 South / 22 East fluted podium fins, Floor 3–4 pools, all 3 residences per plate (West 4 BHK x01, East 5 BHK x02, North 5 BHK Duplex x03), Skip 17, Penthouse 2801, and {neighborhood.buildings.length} Ambli OSM buildings + streets. Compatible with GitHub <span className="text-[#d4cfc4]">blender-mcp (:9876)</span> &amp; <span className="text-[#d4cfc4]">Blosm</span>.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadBlenderScript}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#1e212b] px-3 py-2 text-[11px] font-medium text-[#e6e2d8] hover:border-[#c8a875] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-[#c8a875]" />
                  <span>Full Scene .py</span>
                </button>

                <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#c8a875]/50 bg-[#1e212b] px-3 py-2 text-[11px] font-medium text-[#f4f1ea] hover:bg-[#252935]">
                  <Upload className="h-3.5 w-3.5 text-[#c8a875]" />
                  <span>Import .glb / .gltf</span>
                  <input
                    type="file"
                    accept=".glb,.gltf"
                    onChange={handleBlenderGlbUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              {loadedBlenderName && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-[#111319] px-2.5 py-1.5 text-[11px] text-[#8fd1a6]">
                  <span className="truncate">Active: {loadedBlenderName}</span>
                  <button
                    type="button"
                    onClick={onClearBlenderModel}
                    className="shrink-0 text-[#d4cfc4] underline hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}
              {blenderError && (
                <p className="text-[11px] text-[#f29b94]">{blenderError}</p>
              )}
            </div>
          </>
        )}

        {activeTab === 'architecture' && (
          <>
            {/* 1 & 2. GPS Coordinates */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cfg-lat" className="block text-[11px] font-medium text-[#d4cfc4]">
                  1. GPS Latitude
                </label>
                <input
                  id="cfg-lat"
                  type="number"
                  step="0.0001"
                  value={draft.lat}
                  onChange={(e) => setDraft({ ...draft, lat: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#191c24] px-3 py-1.5 font-mono-num text-xs text-white outline-none focus:border-[#c8a875]"
                />
              </div>
              <div>
                <label htmlFor="cfg-lon" className="block text-[11px] font-medium text-[#d4cfc4]">
                  2. GPS Longitude
                </label>
                <input
                  id="cfg-lon"
                  type="number"
                  step="0.0001"
                  value={draft.lon}
                  onChange={(e) => setDraft({ ...draft, lon: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#191c24] px-3 py-1.5 font-mono-num text-xs text-white outline-none focus:border-[#c8a875]"
                />
              </div>
            </div>

            {/* 3, 4, 5. Floors & Heights */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="cfg-floors" className="block text-[11px] font-medium text-[#d4cfc4]">
                  3. Total Floors
                </label>
                <input
                  id="cfg-floors"
                  type="number"
                  min={8}
                  max={45}
                  value={draft.totalFloors}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      totalFloors: Math.max(8, Math.min(45, Number(e.target.value) || 29)),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#191c24] px-3 py-1.5 font-mono-num text-xs text-white outline-none focus:border-[#c8a875]"
                />
              </div>
              <div>
                <label htmlFor="cfg-podium" className="block text-[11px] font-medium text-[#d4cfc4]">
                  4. Podium (m)
                </label>
                <input
                  id="cfg-podium"
                  type="number"
                  step="0.1"
                  min={5}
                  max={16}
                  value={draft.podiumHeightM}
                  onChange={(e) => setDraft({ ...draft, podiumHeightM: Number(e.target.value) || 9.3 })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#191c24] px-3 py-1.5 font-mono-num text-xs text-white outline-none focus:border-[#c8a875]"
                />
              </div>
              <div>
                <label htmlFor="cfg-floor-h" className="block text-[11px] font-medium text-[#d4cfc4]">
                  5. Floor H (m)
                </label>
                <input
                  id="cfg-floor-h"
                  type="number"
                  step="0.05"
                  min={3.0}
                  max={5.5}
                  value={draft.floorHeightM}
                  onChange={(e) => setDraft({ ...draft, floorHeightM: Number(e.target.value) || 3.96 })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#191c24] px-3 py-1.5 font-mono-num text-xs text-white outline-none focus:border-[#c8a875]"
                />
              </div>
            </div>

            {/* 6, 7, 8. Architectural Material Colors */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="cfg-facade" className="block text-[11px] font-medium text-[#d4cfc4]">
                  6. Travertine
                </label>
                <input
                  id="cfg-facade"
                  type="color"
                  value={draft.facadeColor}
                  onChange={(e) => setDraft({ ...draft, facadeColor: e.target.value })}
                  className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-white/15 bg-[#191c24] p-1"
                />
              </div>
              <div>
                <label htmlFor="cfg-bronze" className="block text-[11px] font-medium text-[#d4cfc4]">
                  7. Bronze Fins
                </label>
                <input
                  id="cfg-bronze"
                  type="color"
                  value={draft.bronzeColor}
                  onChange={(e) => setDraft({ ...draft, bronzeColor: e.target.value })}
                  className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-white/15 bg-[#191c24] p-1"
                />
              </div>
              <div>
                <label htmlFor="cfg-glass" className="block text-[11px] font-medium text-[#d4cfc4]">
                  8. Glass Tint
                </label>
                <input
                  id="cfg-glass"
                  type="color"
                  value={draft.glassTint}
                  onChange={(e) => setDraft({ ...draft, glassTint: e.target.value })}
                  className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-white/15 bg-[#191c24] p-1"
                />
              </div>
            </div>

            {/* 9A. Blueprint Underlay Upload */}
            <div>
              <span className="block text-[11px] font-medium text-[#d4cfc4]">
                9. 2D Floor Plan Blueprint Underlay
              </span>
              <div className="mt-1.5 flex items-center gap-2">
                <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-white/25 bg-[#191c24] px-3 py-2 text-xs text-[#d4cfc4] hover:border-[#c8a875]">
                  <Upload className="h-3.5 w-3.5 text-[#c8a875]" />
                  <span>{draft.blueprintDataUrl ? 'Replace Plan Image' : 'Upload Floor Plan PNG/JPG'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleBlueprintUpload}
                    className="sr-only"
                  />
                </label>
                {draft.blueprintDataUrl && (
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, blueprintDataUrl: null })}
                    className="rounded-lg border border-white/15 px-2.5 py-2 text-xs text-[#b8b4aa] hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </>
        )}

        {activeTab === 'csv' && (
          <div>
            <label htmlFor="cfg-csv" className="block text-[11px] font-medium text-[#d4cfc4]">
              Unit Inventory CSV (floor,unitId,wing,category,sbaSqFt,status)
            </label>
            <textarea
              id="cfg-csv"
              rows={13}
              value={draft.inventoryCsv}
              onChange={(e) => setDraft({ ...draft, inventoryCsv: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#191c24] p-2.5 font-mono-num text-[11px] leading-relaxed text-[#e6e2d8] outline-none focus:border-[#c8a875]"
            />
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-white/10 px-5 py-3.5">
        <button
          type="button"
          onClick={() => setDraft(DEFAULT_PROJECT_CONFIG)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-[#b8b4aa] hover:text-white cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset Ambli</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onApply(draft);
            onClose();
          }}
          className="rounded-lg bg-[#c8a875] px-5 py-2 text-xs font-semibold text-[#0d0e11] hover:bg-[#d9ba84] cursor-pointer"
        >
          Rebuild 3D Project
        </button>
      </div>
    </aside>
  );
}
