export type ViewMode = 'exterior' | 'cutaway' | 'interior' | 'arrival';

export type ArrivalPreset = 'atrium' | 'fountain' | 'portecochere';

export type WeatherPreset = 'clear' | 'haze' | 'rain' | 'mist';

export type UnitCategory =
  | '4 BHK + 5 BHK + 5 BHK Duplex'
  | '4 BHK Simplex'
  | '5 BHK Simplex'
  | '5 BHK Sky Duplex'
  | 'Skip / Refuge Floor'
  | 'Penthouse';

export type UnitFocusFilter = 'all' | 'west4bhk' | 'east5bhk' | 'north5bhk';

export interface UnitSpec {
  unitId: string;
  floor: number;
  wing: 'West' | 'East' | 'North Sky' | 'Full Plate';
  category: UnitCategory;
  sbaSqFt: number;
  reraCarpetSqM?: number;
  status: 'Available' | 'Sold';
}

export interface FloorSpec {
  floorNumber: number;
  elevationM: number;
  heightM: number;
  category: UnitCategory;
  sbaSqFt: number;
  isDuplex: boolean;
  isDuplexUpper: boolean;
  isSkipFloor: boolean;
  isPenthouse: boolean;
  units: UnitSpec[];
  availableCount: number;
  soldCount: number;
}

export interface HotspotIdData {
  id: '01' | '02' | '03' | '04';
  label: string;
  subtitle: string;
  unitTag: string;
  /** Local coordinates inside the active floor in metres (Y relative to floor slab) */
  position: [number, number, number];
  /** Default camera look target relative to floor origin when entering 360 mode */
  initialLookAt: [number, number, number];
}

export interface ProjectedHotspot extends HotspotIdData {
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface ProjectConfig {
  projectName: string;
  lat: number;
  lon: number;
  totalFloors: number;
  podiumHeightM: number;
  amenityHeightM: number;
  floorHeightM: number;
  facadeColor: string;
  bronzeColor: string;
  glassTint: string;
  inventoryCsv: string;
  blueprintDataUrl: string | null;
}

export interface OsmBuilding {
  id: string;
  footprint: [number, number][]; // [x, z] in metres relative to origin
  height: number;
  levels: number;
  name?: string;
  kind: 'residential' | 'commercial' | 'amenity';
}

export interface OsmRoad {
  id: string;
  points: [number, number][]; // [x, z] in metres
  width: number;
  name?: string;
  isBrts?: boolean;
}

export interface NeighborhoodData {
  source: 'overpass' | 'cache' | 'fallback';
  buildings: OsmBuilding[];
  roads: OsmRoad[];
  trees: [number, number][];
  streetLamps: [number, number][];
}
