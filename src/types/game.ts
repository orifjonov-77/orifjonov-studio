export type CarBrandGroup = 'daewoo_chevrolet' | 'uzbek_classic' | 'modern_uz';

export type BodyStyle =
  | 'kei_hatch'      // Tiko
  | 'microvan'       // Damas
  | 'minitruck'      // Labo
  | 'bubble_hatch'   // Matiz
  | 'city_hatch'     // Spark
  | 'classic_sedan'  // Nexia 1, Nexia 2, VAZ 2101/06/07, Moskvich
  | 'wedge_hatch'    // VAZ 2108, VAZ 2109
  | 'aero_sedan'     // VAZ 2110
  | 'modern_sedan'   // Nexia 3, Cobalt, Lacetti, Gentra, Onix
  | 'exec_sedan'     // Malibu, Malibu 2, Kia K5
  | 'compact_suv'    // Tracker, Equinox
  | 'family_suv'     // Captiva, BYD Song Plus
  | 'full_suv';      // Traverse, Tahoe

export type GrilleStyle =
  | 'none_flat'
  | 'daewoo_split'
  | 'daewoo_bar'
  | 'chevy_dual'
  | 'chevy_hex'
  | 'chevy_wide_chrome'
  | 'lada_round_quad'
  | 'lada_round_dual'
  | 'lada_chrome_slat'
  | 'lada_wedge'
  | 'moskvich_chrome'
  | 'byd_ev'
  | 'kia_tiger';

export type HeadlightStyle =
  | 'rect_classic'
  | 'round_single'
  | 'round_quad'
  | 'bubble_oval'
  | 'swept_tall'
  | 'almond_sleek'
  | 'sharp_led'
  | 'big_cobalt'
  | 'split_suv';

export type TaillightStyle =
  | 'rect_classic'
  | 'slim_vintage'
  | 'wide_strip'
  | 'round_dual'
  | 'chevy_quad'
  | 'led_blade'
  | 'vertical_van'
  | 'suv_wrap';

export type RimStyle = 'stock' | 'sport5' | 'multispoke' | 'drift_dish' | 'suv_offroad';
export type SpoilerStyle = 'none' | 'lip' | 'sport' | 'gt_wing';
export type HeadlightTint = 'halogen' | 'xenon' | 'led_white' | 'amber' | 'crimson';
export type PaintFinish = 'gloss' | 'metallic' | 'matte';

export interface CarModelSpec {
  id: string;
  name: string;
  brand: string;
  brandGroup: CarBrandGroup;
  year: string;
  price: number;
  description: string;

  // Dimensions (meters)
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  trackWidth: number;
  wheelRadius: number;
  wheelWidth: number;
  rideHeight: number;
  hoodLengthRatio: number;   // fraction of length for hood
  cabinLengthRatio: number;  // fraction of length for greenhouse
  cabinHeightRatio: number;  // fraction of height above beltline
  beltlineRatio: number;     // fraction of height for lower body
  noseSlope: number;         // 0 (flat cab) to 1 (sleek wedge)
  rearSlope: number;         // 0 (vertical hatch) to 1 (fastback)
  cabinTaper: number;        // 0.72 to 0.92

  // Visual Identity
  bodyStyle: BodyStyle;
  grilleStyle: GrilleStyle;
  headlightStyle: HeadlightStyle;
  taillightStyle: TaillightStyle;
  defaultColor: string;
  chromeTrim: boolean;
  roofRails: boolean;
  dualExhaust: boolean;
  enginePitch: number; // sound pitch multiplier

  // Physics Specs (base)
  mass: number;         // kg
  topSpeed: number;     // km/h
  acceleration: number; // 0-100 rating & physics scalar
  horsepower: number;   // HP
  handling: number;     // 1-100
  braking: number;      // 1-100
  driftFactor: number;  // rear slip tendency
}

export interface CarCustomization {
  color: string;
  paintFinish: PaintFinish;
  rimStyle: RimStyle;
  spoiler: SpoilerStyle;
  headlightTint: HeadlightTint;
  plateRegion: string;
  plateNumber: string;
  upgrades: {
    engine: number;     // 0..4 (Lv1..Lv5)
    brakes: number;     // 0..4
    suspension: number; // 0..4
    handling: number;   // 0..4
  };
}

export type GameModeId =
  | 'free_drive'
  | 'city_traffic'
  | 'racing'
  | 'parking'
  | 'drift'
  | 'highway';

export type TimeOfDayPreset = 'sunrise' | 'day' | 'sunset' | 'night' | 'auto';
export type WeatherMode = 'clear' | 'rain';
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type CameraMode = 'chase' | 'far_chase' | 'hood' | 'cockpit' | 'cinematic';

export interface GameSettings {
  quality: GraphicsQuality;
  shadows: boolean;
  weather: WeatherMode;
  timeOfDay: TimeOfDayPreset;
  sfxVolume: number;
  musicEnabled: boolean;
  steeringSensitivity: number;
  forceMobileControls: boolean;
  showMinimap: boolean;
}

export interface MissionDef {
  id: string;
  title: string;
  mode: GameModeId;
  description: string;
  reward: number;
  targetValue: number;
  unit: string;
}

export interface PlayerSaveData {
  money: number;
  ownedCars: string[];
  selectedCarId: string;
  customizations: Record<string, CarCustomization>;
  completedMissions: string[];
  bestDriftScore: number;
  bestRaceWins: number;
  totalDistanceKm: number;
  settings: GameSettings;
}

export interface VehicleTelemetry {
  speedKmh: number;
  rpm: number;         // 800..7500
  maxRpm: number;
  gear: string;        // 'R', 'N', '1'..'6'
  throttle: number;
  brake: number;
  steering: number;    // -1..1
  handbrake: boolean;
  isDrifting: boolean;
  driftAngleDeg: number;
  fuel: number;        // 0..100
  health: number;      // 0..100
  headlightsOn: boolean;
}
