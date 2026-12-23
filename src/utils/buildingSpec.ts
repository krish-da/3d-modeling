import type {
  FloorSpec,
  HotspotIdData,
  ProjectConfig,
  UnitCategory,
  UnitFocusFilter,
  UnitSpec,
  WeatherPreset,
} from '../types/project';

function buildDefaultInventoryCsv(): string {
  const rows: string[] = ['floor,unitId,wing,category,sbaSqFt,status'];
  const duplexLowerFloors = new Set([5, 7, 9, 11, 13, 15, 18, 20, 22, 24, 26]);
  for (let f = 5; f <= 27; f++) {
    if (f === 17) continue; // Floor 17 = Open Skip / Refuge Floor (Page 15)
    rows.push(`${f},${f}01,West,4 BHK Simplex,5955,${f % 2 === 0 ? 'Sold' : 'Available'}`);
    rows.push(`${f},${f}02,East,5 BHK Simplex,6945,${f % 3 === 0 ? 'Sold' : 'Available'}`);
    if (duplexLowerFloors.has(f)) {
      rows.push(`${f},${f}03,North Sky,5 BHK Sky Duplex,9600,${f % 4 === 1 ? 'Sold' : 'Available'}`);
    }
  }
  rows.push('28,2801,Full Plate,Penthouse,26900,Available');
  return rows.join('\n');
}

export const DEFAULT_INVENTORY_CSV = buildDefaultInventoryCsv();

export const DEFAULT_PROJECT_CONFIG: ProjectConfig = {
  projectName: 'La Marque',
  lat: 23.0318,
  lon: 72.4935,
  totalFloors: 29,
  podiumHeightM: 9.3,
  amenityHeightM: 12.2, // Y = 9.3m to 21.5m (3rd & 4th Amenity Club Floors)
  floorHeightM: 3.96, // 13 ft floor-to-ceiling (Floors 5..29 = 25 * 3.96 = 99m; 21.5 + 99 = 120.5m)
  facadeColor: '#e4ddd2',
  bronzeColor: '#a68255',
  glassTint: '#2b3b49',
  inventoryCsv: DEFAULT_INVENTORY_CSV,
  blueprintDataUrl: null,
};

export function parseInventoryCsv(csv: string): Map<number, UnitSpec[]> {
  const byFloor = new Map<number, UnitSpec[]>();
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (i === 0 && line.toLowerCase().startsWith('floor,')) continue;
    const cols = line.split(',').map((c) => c.trim());
    if (cols.length < 6) continue;
    const floor = parseInt(cols[0], 10);
    if (!Number.isFinite(floor)) continue;
    const unitId = cols[1];
    const wingRaw = cols[2];
    const wing: UnitSpec['wing'] =
      wingRaw === 'East'
        ? 'East'
        : wingRaw === 'North Sky'
          ? 'North Sky'
          : wingRaw === 'Full Plate'
            ? 'Full Plate'
            : 'West';
    const catRaw = cols[3];
    const category: UnitCategory = catRaw.includes('Penthouse')
      ? 'Penthouse'
      : catRaw.includes('Skip')
        ? 'Skip / Refuge Floor'
        : catRaw.includes('Duplex')
          ? '5 BHK Sky Duplex'
          : catRaw.includes('5 BHK')
            ? '5 BHK Simplex'
            : '4 BHK Simplex';
    const sbaSqFt = parseInt(cols[4], 10) || 5955;
    const reraCarpetSqM =
      category === 'Penthouse'
        ? 1387.45
        : category === '5 BHK Sky Duplex'
          ? 455.64
          : category === '5 BHK Simplex'
            ? 330.7
            : category === '4 BHK Simplex'
              ? 281.28
              : 0;
    const status: 'Available' | 'Sold' =
      cols[5].toLowerCase() === 'sold' ? 'Sold' : 'Available';

    const list = byFloor.get(floor) ?? [];
    list.push({ unitId, floor, wing, category, sbaSqFt, reraCarpetSqM, status });
    byFloor.set(floor, list);
  }
  return byFloor;
}

const DUPLEX_UPPER_FLOORS = new Set([6, 8, 10, 12, 14, 16, 19, 21, 23, 25, 27]);

export function buildFloorSpecs(config: ProjectConfig): FloorSpec[] {
  const csvMap = parseInventoryCsv(config.inventoryCsv);
  const floors: FloorSpec[] = [];
  const baseResidentialY = config.podiumHeightM + config.amenityHeightM; // 21.5m default

  for (let f = 5; f <= config.totalFloors; f++) {
    const indexFrom5 = f - 5;
    const elevationM = baseResidentialY + indexFrom5 * config.floorHeightM;
    const isSkipFloor = f === 17;
    const isPenthouse = f >= Math.max(28, config.totalFloors - 1);
    const isDuplexUpper = !isSkipFloor && !isPenthouse && DUPLEX_UPPER_FLOORS.has(f);
    const isDuplex = !isSkipFloor && (isPenthouse || isDuplexUpper || f >= 5);

    let units = csvMap.get(f) ?? [];
    if (!isSkipFloor && !isPenthouse && units.length === 0) {
      units = [
        {
          unitId: `${f}01`,
          floor: f,
          wing: 'West',
          category: '4 BHK Simplex',
          sbaSqFt: 5955,
          reraCarpetSqM: 281.28,
          status: f % 2 === 0 ? 'Sold' : 'Available',
        },
        {
          unitId: `${f}02`,
          floor: f,
          wing: 'East',
          category: '5 BHK Simplex',
          sbaSqFt: 6945,
          reraCarpetSqM: 330.7,
          status: f % 3 === 0 ? 'Sold' : 'Available',
        },
        ...(!isDuplexUpper
          ? [
              {
                unitId: `${f}03`,
                floor: f,
                wing: 'North Sky' as const,
                category: '5 BHK Sky Duplex' as const,
                sbaSqFt: 9600,
                reraCarpetSqM: 455.64,
                status: f % 4 === 1 ? ('Sold' as const) : ('Available' as const),
              },
            ]
          : []),
      ];
    } else if (isPenthouse && units.length === 0 && f === 28) {
      units = [
        {
          unitId: '2801',
          floor: 28,
          wing: 'Full Plate',
          category: 'Penthouse',
          sbaSqFt: 26900,
          reraCarpetSqM: 1387.45,
          status: 'Available',
        },
      ];
    }

    const availableCount = units.filter((u) => u.status === 'Available').length;
    const soldCount = units.length - availableCount;

    const category: UnitCategory = isSkipFloor
      ? 'Skip / Refuge Floor'
      : isPenthouse
        ? 'Penthouse'
        : '4 BHK + 5 BHK + 5 BHK Duplex';

    const sbaSqFt = isSkipFloor
      ? 0
      : isPenthouse
        ? 26900
        : units.reduce((acc, u) => acc + u.sbaSqFt, 0) || 12900;

    floors.push({
      floorNumber: f,
      elevationM,
      heightM: config.floorHeightM,
      category,
      sbaSqFt,
      isDuplex,
      isDuplexUpper,
      isSkipFloor,
      isPenthouse,
      units,
      availableCount,
      soldCount,
    });
  }
  return floors;
}

export function getBuildingTotalHeight(config: ProjectConfig): number {
  const residentialCount = Math.max(1, config.totalFloors - 4);
  return (
    config.podiumHeightM +
    config.amenityHeightM +
    residentialCount * config.floorHeightM +
    3.8 // twin penthouse portals crown
  );
}

export function getInventoryTotals(floors: FloorSpec[]): {
  totalUnits: number;
  available: number;
  sold: number;
} {
  let totalUnits = 0;
  let available = 0;
  let sold = 0;
  for (const f of floors) {
    totalUnits += f.units.length;
    available += f.availableCount;
    sold += f.soldCount;
  }
  return { totalUnits, available, sold };
}

/**
 * Returns the 4 interactive 3D cutaway hotspots for any floor or unit focus.
 * Coordinates are in metres relative to the floor's center-origin at Y=0 (slab top)
 * matching La Marque Brochure Pages 11-17 & 22-25.
 */
export function getFloorHotspots(
  floorOrIsDuplex: boolean | Pick<FloorSpec, 'isSkipFloor' | 'isPenthouse' | 'isDuplexUpper' | 'floorNumber'>,
  unitFocus: UnitFocusFilter = 'all',
): HotspotIdData[] {
  const isSkip = typeof floorOrIsDuplex === 'object' && floorOrIsDuplex.isSkipFloor;
  const isPenthouse = typeof floorOrIsDuplex === 'object' && floorOrIsDuplex.isPenthouse;
  const isDuplexUpper = typeof floorOrIsDuplex === 'object' && floorOrIsDuplex.isDuplexUpper;

  if (isSkip) {
    return [
      {
        id: '01',
        label: 'West Refuge Deck',
        subtitle: 'Open Sky Breeze Deck Overlooking Ambli',
        unitTag: '17F Skip Floor',
        position: [-10.5, 1.6, 3.0],
        initialLookAt: [-19.5, 1.35, 12.5],
      },
      {
        id: '02',
        label: 'South BRTS Promenade',
        subtitle: '40m BRTS Road & Canopy Horizon Vista',
        unitTag: '17F Skip Floor',
        position: [2.8, 1.6, 5.2],
        initialLookAt: [10.5, 1.25, 16.5],
      },
      {
        id: '03',
        label: 'Central 8-Lift Core',
        subtitle: 'Twin Foyers & Fire Staircase Plaza',
        unitTag: 'Core',
        position: [-0.2, 1.6, -3.4],
        initialLookAt: [2.8, 1.4, -7.2],
      },
      {
        id: '04',
        label: 'North Sky Garden',
        subtitle: 'Common Plot Park & 12m TPS Road Vista',
        unitTag: '17F Skip Floor',
        position: [9.2, 1.6, -13.5],
        initialLookAt: [18.5, 1.25, -21.0],
      },
    ];
  }

  if (isPenthouse) {
    return [
      {
        id: '01',
        label: 'Double-Height Living',
        subtitle: '9.2m x 6.15m Grand Living & Central Void',
        unitTag: 'Penthouse 2801',
        position: [3.2, 1.6, 2.8],
        initialLookAt: [9.6, 1.45, 9.8],
      },
      {
        id: '02',
        label: 'West Dining & Terrace',
        subtitle: '6.95m Formal Dining & Open West Deck',
        unitTag: 'Penthouse 2801',
        position: [-8.8, 1.6, 2.4],
        initialLookAt: [-18.5, 1.35, 9.5],
      },
      {
        id: '03',
        label: 'East Master Pavilion',
        subtitle: '8.2m Master Suite, Dress & East Terrace',
        unitTag: 'Penthouse 2801',
        position: [15.5, 1.6, 4.5],
        initialLookAt: [22.0, 1.3, 1.5],
      },
      {
        id: '04',
        label: 'North Sky Courtyard',
        subtitle: 'Twin North Bedrooms & Open Sky Terrace',
        unitTag: 'Penthouse 2801',
        position: [9.6, 1.6, -13.6],
        initialLookAt: [16.8, 1.3, -21.5],
      },
    ];
  }

  if (unitFocus === 'west4bhk') {
    return [
      {
        id: '01',
        label: '4 BHK Living Salon',
        subtitle: '9.13m x 6.07m Marble Living Room (x01)',
        unitTag: 'West 4 BHK',
        position: [-6.4, 1.6, 2.1],
        initialLookAt: [-12.6, 1.28, 6.2],
      },
      {
        id: '02',
        label: 'Balcony & Swing',
        subtitle: '9.13m x 2.53m Balcony Over 40m BRTS Rd',
        unitTag: 'West 4 BHK',
        position: [-8.4, 1.6, 8.6],
        initialLookAt: [-15.2, 1.32, 14.2],
      },
      {
        id: '03',
        label: 'Dining & Kitchen',
        subtitle: '6.92m Dining, Kitchen, Wash & Puja',
        unitTag: 'West 4 BHK',
        position: [-10.8, 1.6, 0.8],
        initialLookAt: [-6.4, 1.32, -4.4],
      },
      {
        id: '04',
        label: 'NW Master Suite',
        subtitle: '7.44m x 4.27m Bedroom 4 & Dress/Bath',
        unitTag: 'West 4 BHK',
        position: [-16.2, 1.6, -3.2],
        initialLookAt: [-21.5, 1.32, -5.2],
      },
    ];
  }

  if (unitFocus === 'east5bhk') {
    return [
      {
        id: '01',
        label: '5 BHK Living Salon',
        subtitle: '9.13m x 6.07m Grand Living Room (x02)',
        unitTag: 'East 5 BHK',
        position: [6.4, 1.6, 2.1],
        initialLookAt: [12.6, 1.28, 6.2],
      },
      {
        id: '02',
        label: 'Balcony & Swing',
        subtitle: '9.13m x 2.53m South-East Street Vista',
        unitTag: 'East 5 BHK',
        position: [8.4, 1.6, 8.6],
        initialLookAt: [15.2, 1.32, 14.2],
      },
      {
        id: '03',
        label: 'Dining, Kitchen & Puja',
        subtitle: '5.50m Dining & 4.13m Puja Suite',
        unitTag: 'East 5 BHK',
        position: [7.2, 1.6, 0.6],
        initialLookAt: [11.8, 1.32, -4.4],
      },
      {
        id: '04',
        label: 'NE Master Suite 5',
        subtitle: '7.28m x 4.24m Corner Bedroom & Balcony',
        unitTag: 'East 5 BHK',
        position: [16.6, 1.6, -3.2],
        initialLookAt: [22.0, 1.3, -5.2],
      },
    ];
  }

  if (unitFocus === 'north5bhk') {
    return [
      {
        id: '01',
        label: isDuplexUpper ? 'Seating Sky Lounge' : 'Double-Height Living',
        subtitle: 'North Sky Duplex (x03) East Panorama',
        unitTag: 'North 5 BHK Duplex',
        position: [11.8, 1.6, -12.4],
        initialLookAt: [18.6, 1.38, -8.2],
      },
      {
        id: '02',
        label: 'Curved Stair & Lift',
        subtitle: 'Sculpted Spiral Stair Around Glass Lift',
        unitTag: 'North 5 BHK Duplex',
        position: [11.4, 1.6, -14.2],
        initialLookAt: [16.2, 1.4, -17.4],
      },
      {
        id: '03',
        label: isDuplexUpper ? 'Multipurpose & Spa' : '9.12m Chef Kitchen',
        subtitle: isDuplexUpper ? 'Billiards Salon, Sauna & Whirlpool' : 'Kitchen, Dining & Wash Wing',
        unitTag: 'North 5 BHK Duplex',
        position: [5.6, 1.6, -10.8],
        initialLookAt: [1.8, 1.32, -13.4],
      },
      {
        id: '04',
        label: isDuplexUpper ? 'Upper Bedroom 3' : 'Lower Bedroom 1',
        subtitle: '7.28m x 4.25m North Park Vista Suite',
        unitTag: 'North 5 BHK Duplex',
        position: [11.8, 1.6, -18.8],
        initialLookAt: [17.8, 1.3, -22.5],
      },
    ];
  }

  // Default ('all'): 1 diagonal anchor inside each of the 3 apartments + 1 at the Central Sky Core
  return [
    {
      id: '01',
      label: '4 BHK West Living',
      subtitle: 'Unit x01 · 281.28 sq.m Living & Swing Balcony',
      unitTag: 'West 4 BHK',
      position: [-6.4, 1.6, 2.1],
      initialLookAt: [-12.6, 1.28, 6.2],
    },
    {
      id: '02',
      label: '5 BHK East Living',
      subtitle: 'Unit x02 · 330.70 sq.m Grand Salon & Balcony',
      unitTag: 'East 5 BHK',
      position: [6.4, 1.6, 2.1],
      initialLookAt: [12.6, 1.28, 6.2],
    },
    {
      id: '03',
      label: 'Central 8-Lift Core',
      subtitle: 'Private West/East Foyers & Fire Staircase',
      unitTag: 'Shared Core',
      position: [-0.2, 1.6, -3.6],
      initialLookAt: [3.2, 1.45, -6.2],
    },
    {
      id: '04',
      label: 'North 5 BHK Duplex',
      subtitle: 'Unit x03 · 455.64 sq.m Curved Stair & Sky Deck',
      unitTag: 'North Duplex',
      position: [11.6, 1.6, -12.4],
      initialLookAt: [18.2, 1.35, -8.2],
    },
  ];
}

export interface SunAtmosphereState {
  hourDecimal: number;
  formattedTime: string;
  phaseLabel: 'Golden Hour' | 'Twilight Dusk' | 'Nightfall';
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  /** 0 = bright golden hour, 1 = full night */
  nightFactor: number;
  /** Warm 2700K interior & streetlamp emissive factor */
  lampIntensity: number;
  skyTurbidity: number;
  skyRayleigh: number;
  fogColorHex: string;
  sunColorHex: string;
  sunIntensity: number;
  hemiSkyHex: string;
  hemiGroundHex: string;
  hemiIntensity: number;
}

export function formatHourDecimal(hourDecimal: number): string {
  const clamped = Math.max(17, Math.min(23, hourDecimal));
  const h24 = Math.floor(clamped);
  const mins = Math.round((clamped - h24) * 60);
  const adjH24 = mins === 60 ? h24 + 1 : h24;
  const adjMins = mins === 60 ? 0 : mins;
  const h12 = adjH24 > 12 ? adjH24 - 12 : adjH24;
  return `${h12}:${String(adjMins).padStart(2, '0')} PM`;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const u = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.replace('#', ''), 16);
  const b = parseInt(hexB.replace('#', ''), 16);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(ar + (br - ar) * u);
  const g = Math.round(ag + (bg - ag) * u);
  const bl = Math.round(ab + (bb - ab) * u);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

/**
 * Compute continuous physically-plausible sun/sky/lighting state from 17.0 (5 PM) to 23.0 (11 PM).
 */
export function computeSunAtmosphere(hourDecimal: number): SunAtmosphereState {
  const h = Math.max(17, Math.min(23, hourDecimal));
  const formattedTime = formatHourDecimal(h);

  // 17.0 -> 18.4 golden hour; 18.4 -> 20.1 twilight dusk; 20.1 -> 23.0 night
  const phaseLabel: SunAtmosphereState['phaseLabel'] =
    h < 18.4 ? 'Golden Hour' : h < 20.1 ? 'Twilight Dusk' : 'Nightfall';

  const nightFactor = Math.max(0, Math.min(1, (h - 17.85) / 2.15));
  const duskPeak = Math.max(0, 1 - Math.abs(h - 18.45) / 1.35);
  const lampIntensity = Math.max(0.12, Math.min(1, (h - 17.55) / 1.75));

  // Low golden-hour sun at 14.5 deg -> sunset horizon -> -18 deg night
  const sunElevationDeg = lerpNum(14.5, -18, (h - 17) / 6);
  const sunAzimuthDeg = lerpNum(244, 290, (h - 17) / 6);

  // Calibrated atmospheric scattering for crisp blue zenith + golden sunset horizon (no whiteout)
  const skyTurbidity = lerpNum(3.6, 1.8, nightFactor);
  const skyRayleigh = lerpNum(1.42, 0.28, nightFactor) + duskPeak * 0.95;

  const fogColorHex =
    nightFactor < 0.5
      ? lerpHex('#b99776', '#33364f', nightFactor * 2)
      : lerpHex('#33364f', '#0a0e18', (nightFactor - 0.5) * 2);

  const sunColorHex =
    nightFactor < 0.6
      ? lerpHex('#ffd199', '#ff8c52', nightFactor / 0.6)
      : '#3f5682';

  const sunIntensity =
    nightFactor < 0.65
      ? lerpNum(1.75, 0.32, nightFactor / 0.65)
      : lerpNum(0.32, 0.22, (nightFactor - 0.65) / 0.35);

  const hemiSkyHex =
    nightFactor < 0.5
      ? lerpHex('#8fb4dc', '#444b74', nightFactor * 2)
      : lerpHex('#444b74', '#162036', (nightFactor - 0.5) * 2);

  const hemiGroundHex =
    nightFactor < 0.5
      ? lerpHex('#4c4135', '#211d26', nightFactor * 2)
      : lerpHex('#211d26', '#0b0d12', (nightFactor - 0.5) * 2);

  const hemiIntensity = lerpNum(0.68, 0.32, nightFactor);

  return {
    hourDecimal: h,
    formattedTime,
    phaseLabel,
    sunElevationDeg,
    sunAzimuthDeg,
    nightFactor,
    lampIntensity,
    skyTurbidity,
    skyRayleigh,
    fogColorHex,
    sunColorHex,
    sunIntensity,
    hemiSkyHex,
    hemiGroundHex,
    hemiIntensity,
  };
}

export interface WeatherEnvironmentModifier {
  preset: WeatherPreset;
  label: string;
  fogDensityMult: number;
  sunIntensityMult: number;
  skyTurbidityAdd: number;
  cloudOpacity: number;
  rainActive: boolean;
  roadWetness: number;
}

export function computeWeatherModifier(preset: WeatherPreset): WeatherEnvironmentModifier {
  switch (preset) {
    case 'haze':
      return {
        preset,
        label: 'Golden Haze',
        fogDensityMult: 1.75,
        sunIntensityMult: 0.86,
        skyTurbidityAdd: 2.2,
        cloudOpacity: 0.42,
        rainActive: false,
        roadWetness: 0.1,
      };
    case 'rain':
      return {
        preset,
        label: 'Monsoon Rain',
        fogDensityMult: 2.15,
        sunIntensityMult: 0.44,
        skyTurbidityAdd: 4.2,
        cloudOpacity: 0.85,
        rainActive: true,
        roadWetness: 0.9,
      };
    case 'mist':
      return {
        preset,
        label: 'Twilight Mist',
        fogDensityMult: 2.4,
        sunIntensityMult: 0.65,
        skyTurbidityAdd: 1.6,
        cloudOpacity: 0.65,
        rainActive: false,
        roadWetness: 0.35,
      };
    default:
      return {
        preset: 'clear',
        label: 'Clear Sky',
        fogDensityMult: 1.0,
        sunIntensityMult: 1.0,
        skyTurbidityAdd: 0.0,
        cloudOpacity: 0.28,
        rainActive: false,
        roadWetness: 0.0,
      };
  }
}

/**
 * Compute compass bearing in degrees [0..359] where 0° = North (-Z), 90° = East (+X),
 * 180° = South (+Z / Ambli BRTS Road), 270° = West (-X).
 */
export function computeCompassHeading(dirX: number, dirZ: number): number {
  const rad = Math.atan2(dirX, -dirZ);
  const deg = (rad * 180) / Math.PI;
  return ((Math.round(deg) % 360) + 360) % 360;
}
