import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ArrivalPreset,
  NeighborhoodData,
  ProjectedHotspot,
  ProjectConfig,
  UnitFocusFilter,
  ViewMode,
  WeatherPreset,
} from './types/project';
import {
  buildFloorSpecs,
  DEFAULT_PROJECT_CONFIG,
  getBuildingTotalHeight,
  getInventoryTotals,
} from './utils/buildingSpec';
import { buildAmbliFallbackNeighborhood } from './utils/geo';
import { fetchNeighborhoodData } from './services/osmService';
import { LaMarqueEngine } from './engine/LaMarqueEngine';
import { TopBar } from './components/TopBar';
import { FloorTooltip } from './components/FloorTooltip';
import { BottomHud } from './components/BottomHud';
import { CutawayOverlay } from './components/CutawayOverlay';
import { BookingModal } from './components/BookingModal';
import { ProjectDrawer, type ProjectDrawerTab } from './components/ProjectDrawer';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<LaMarqueEngine | null>(null);

  const [config, setConfig] = useState<ProjectConfig>(DEFAULT_PROJECT_CONFIG);
  const [neighborhood, setNeighborhood] = useState<NeighborhoodData>(() =>
    buildAmbliFallbackNeighborhood(),
  );
  const [viewMode, setViewMode] = useState<ViewMode>('exterior');
  const [activeNavSection, setActiveNavSection] = useState<'residences' | 'penthouse' | 'arrival'>(
    'residences',
  );
  const [selectedFloorNumber, setSelectedFloorNumber] = useState<number | null>(null);
  const [unitFocus, setUnitFocus] = useState<UnitFocusFilter>('all');
  const [hoveredFloorNumber, setHoveredFloorNumber] = useState<number | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hotspots, setHotspots] = useState<ProjectedHotspot[]>([]);
  const [activeHotspotId, setActiveHotspotId] = useState<'01' | '02' | '03' | '04' | null>(null);
  const [compassHeading, setCompassHeading] = useState<number>(180);
  const [timeHour, setTimeHour] = useState<number>(17.5); // 5:30 PM Golden Hour
  const [weatherPreset, setWeatherPreset] = useState<WeatherPreset>('clear');
  const [arrivalPreset, setArrivalPreset] = useState<ArrivalPreset>('atrium');
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(false);
  const [bookingOpen, setBookingOpen] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('panel') === 'blender' || params.get('drawer') === 'blender';
  });
  const [drawerTab, setDrawerTab] = useState<ProjectDrawerTab>('blender');
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [loadedBlenderName, setLoadedBlenderName] = useState<string | null>(null);
  const [blenderError, setBlenderError] = useState<string | null>(null);

  const floors = useMemo(() => buildFloorSpecs(config), [config]);
  const totals = useMemo(() => getInventoryTotals(floors), [floors]);
  const totalHeightM = useMemo(() => getBuildingTotalHeight(config), [config]);

  const activeFloor = useMemo(
    () => floors.find((f) => f.floorNumber === selectedFloorNumber) ?? null,
    [floors, selectedFloorNumber],
  );
  const hoveredFloor = useMemo(
    () => floors.find((f) => f.floorNumber === hoveredFloorNumber) ?? null,
    [floors, hoveredFloorNumber],
  );

  // Ref for callbacks so Three.js engine stays mounted across React state updates
  const floorsRef = useRef(floors);
  floorsRef.current = floors;

  const handleSelectFloor = (floorNum: number | null) => {
    setHoveredFloorNumber(null);
    if (floorNum === null) {
      setSelectedFloorNumber(null);
      setActiveHotspotId(null);
      setViewMode('exterior');
      setActiveNavSection('residences');
      engineRef.current?.setExteriorView('residences');
      return;
    }
    const spec = floorsRef.current.find((f) => f.floorNumber === floorNum);
    if (!spec) return;
    setSelectedFloorNumber(floorNum);
    setActiveHotspotId(null);
    setViewMode('cutaway');
    setActiveNavSection(spec.isPenthouse ? 'penthouse' : 'residences');
    engineRef.current?.enterCutawayFloor(spec);
  };

  const handleUnitFocusChange = (focus: UnitFocusFilter) => {
    setUnitFocus(focus);
    engineRef.current?.setUnitFocus(focus);
  };

  const handleSelectFloorRef = useRef(handleSelectFloor);
  handleSelectFloorRef.current = handleSelectFloor;

  // Mount Three.js engine once
  useEffect(() => {
    if (!mountRef.current) return;
    const initialNeighborhood = buildAmbliFallbackNeighborhood();

    const engine = new LaMarqueEngine(
      mountRef.current,
      DEFAULT_PROJECT_CONFIG,
      floorsRef.current,
      initialNeighborhood,
      {
        onFloorHover: (floorNum, x, y) => {
          setHoveredFloorNumber(floorNum);
          setHoverPos({ x, y });
        },
        onFloorSelect: (floorNum) => {
          handleSelectFloorRef.current(floorNum);
        },
        onHotspotsUpdate: (projected) => {
          setHotspots(projected);
        },
        onCompassUpdate: (deg) => {
          setCompassHeading(deg);
        },
        onContextLost: (lost) => {
          setContextLost(lost);
        },
      },
    );

    engineRef.current = engine;

    // Fetch live OpenStreetMap Overpass context (cached in localStorage)
    fetchNeighborhoodData(DEFAULT_PROJECT_CONFIG.lat, DEFAULT_PROJECT_CONFIG.lon).then((data) => {
      setNeighborhood(data);
      if (data.source !== 'fallback') {
        engine.rebuildNeighborhood(data);
      }
    });

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectSection = (section: 'residences' | 'penthouse' | 'arrival') => {
    setActiveNavSection(section);
    setHoveredFloorNumber(null);
    if (section === 'arrival') {
      setSelectedFloorNumber(null);
      setActiveHotspotId(null);
      setViewMode('arrival');
      engineRef.current?.setArrivalView(arrivalPreset);
    } else if (section === 'penthouse') {
      const topPenthouse = floors[floors.length - 2] ?? floors[floors.length - 1];
      if (topPenthouse) {
        setSelectedFloorNumber(topPenthouse.floorNumber);
        setActiveHotspotId(null);
        setViewMode('cutaway');
        engineRef.current?.enterCutawayFloor(topPenthouse);
      } else {
        setSelectedFloorNumber(null);
        setViewMode('exterior');
        engineRef.current?.setExteriorView('penthouse');
      }
    } else {
      setSelectedFloorNumber(null);
      setActiveHotspotId(null);
      setViewMode('exterior');
      engineRef.current?.setExteriorView('residences');
    }
  };

  const handleTimeChange = (hour: number) => {
    setTimeHour(hour);
    engineRef.current?.applyTimeOfDay(hour);
  };

  const handleWeatherChange = (weather: WeatherPreset) => {
    setWeatherPreset(weather);
    engineRef.current?.applyWeather(weather);
  };

  const handleArrivalPresetChange = (preset: ArrivalPreset) => {
    setArrivalPreset(preset);
    engineRef.current?.setArrivalView(preset);
  };

  const handleHotspotClick = (id: '01' | '02' | '03' | '04') => {
    setActiveHotspotId(id);
    setViewMode('interior');
    engineRef.current?.enterInteriorHotspot(id);
  };

  const handleExitInterior = () => {
    setActiveHotspotId(null);
    setViewMode('cutaway');
    engineRef.current?.exitInteriorToCutaway();
  };

  const handleBackToExterior = () => {
    handleSelectFloor(null);
  };

  const handleApplyProjectConfig = async (nextConfig: ProjectConfig) => {
    setConfig(nextConfig);
    const nextFloors = buildFloorSpecs(nextConfig);
    setSelectedFloorNumber(null);
    setActiveHotspotId(null);
    setViewMode('exterior');
    setActiveNavSection('residences');

    const data = await fetchNeighborhoodData(nextConfig.lat, nextConfig.lon);
    setNeighborhood(data);
    engineRef.current?.refreshGeoLocation(nextConfig, nextFloors, data);
    engineRef.current?.setExteriorView('residences');
  };

  const handleLoadBlenderBuffer = async (
    buf: ArrayBuffer,
    name: string,
    target: 'tower' | 'interior' | 'scene',
  ) => {
    setBlenderError(null);
    await engineRef.current?.loadCustomBlenderModel(buf, target);
    setLoadedBlenderName(`${name} (${target})`);
  };

  const handleImportBlenderModel = async (file: File, target: 'tower' | 'interior' | 'scene') => {
    setBlenderError(null);
    try {
      const buf = await file.arrayBuffer();
      await handleLoadBlenderBuffer(buf, file.name, target);
    } catch {
      setBlenderError('Could not parse file. Export a valid binary .glb or .gltf from Blender.');
    }
  };

  const handleClearBlenderModel = () => {
    setBlenderError(null);
    setLoadedBlenderName(null);
    engineRef.current?.clearCustomBlenderModel();
  };

  return (
    <div
      data-view-mode={viewMode}
      data-active-floor={selectedFloorNumber ?? 'exterior'}
      className="relative h-screen w-screen overflow-hidden bg-[#0d0e11]"
    >
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={mountRef}
        data-testid="three-canvas-container"
        className="absolute inset-0 h-full w-full"
      />

      {/* Subtle Edge Scrim for Editorial HUD Legibility */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-44 bg-gradient-to-t from-[#090a0d]/85 via-[#090a0d]/35 to-transparent"
      />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d0e11]/90 p-6 text-center">
          <p className="text-sm text-[#d4cfc4]">
            Restoring 3D architectural graphics context…
          </p>
        </div>
      )}

      {/* Top Navigation */}
      <TopBar
        projectName={config.projectName}
        viewMode={viewMode}
        activeNavSection={activeNavSection}
        floors={floors}
        selectedFloorNumber={selectedFloorNumber}
        onSelectSection={handleSelectSection}
        onSelectFloor={handleSelectFloor}
        onOpenBooking={() => setBookingOpen(true)}
        onOpenProjectDrawer={() => {
          setDrawerTab('architecture');
          setDrawerOpen(true);
        }}
        onOpenBlenderBridge={() => {
          setDrawerTab('blender');
          setDrawerOpen(true);
        }}
      />

      {/* Hover Tooltip on Exterior Floors */}
      {viewMode === 'exterior' && (
        <FloorTooltip floor={hoveredFloor} x={hoverPos.x} y={hoverPos.y} />
      )}

      {/* Cutaway 3D Hotspots & Live 360° Compass Overlay */}
      <CutawayOverlay
        viewMode={viewMode}
        activeFloor={activeFloor}
        unitFocus={unitFocus}
        hotspots={hotspots}
        activeHotspotId={activeHotspotId}
        compassHeading={compassHeading}
        onUnitFocusChange={handleUnitFocusChange}
        onHotspotClick={handleHotspotClick}
        onExitInterior={handleExitInterior}
        onBackToExterior={handleBackToExterior}
      />

      {/* Unified Collapsible Bottom HUD */}
      <BottomHud
        projectName={config.projectName}
        viewMode={viewMode}
        totalFloors={config.totalFloors}
        totalHeightM={totalHeightM}
        totalResidences={totals.totalUnits}
        availableUnits={totals.available}
        timeHour={timeHour}
        weatherPreset={weatherPreset}
        arrivalPreset={arrivalPreset}
        hudCollapsed={hudCollapsed}
        onTimeChange={handleTimeChange}
        onWeatherChange={handleWeatherChange}
        onArrivalPresetChange={handleArrivalPresetChange}
        onChooseFloorClick={() => {
          const el = document.getElementById('floor-select');
          if (el) {
            el.focus();
            if (selectedFloorNumber === null) {
              handleSelectFloor(18);
            }
          }
        }}
        onToggleCollapse={() => setHudCollapsed((v) => !v)}
      />

      {/* Book a Viewing Modal */}
      <BookingModal
        open={bookingOpen}
        floors={floors}
        selectedFloorNumber={selectedFloorNumber}
        onClose={() => setBookingOpen(false)}
      />

      {/* Slide Bar: Local Blender Bridge + Project Configuration */}
      <ProjectDrawer
        open={drawerOpen}
        activeTab={drawerTab}
        onTabChange={setDrawerTab}
        config={config}
        floors={floors}
        neighborhood={neighborhood}
        loadedBlenderName={loadedBlenderName}
        blenderError={blenderError}
        onImportBlenderModel={handleImportBlenderModel}
        onLoadBlenderBuffer={handleLoadBlenderBuffer}
        onClearBlenderModel={handleClearBlenderModel}
        onApply={handleApplyProjectConfig}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}
