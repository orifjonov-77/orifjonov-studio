import { CAR_CATALOG, createDefaultCustomization, getCarById } from '../data/cars';
import { CarCustomization, GameSettings, PlayerSaveData } from '../types/game';
import { AccountManager } from './AccountManager';

const STORAGE_KEY = 'uzbekistan_drive_save_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'high',
  shadows: true,
  weather: 'clear',
  timeOfDay: 'day',
  sfxVolume: 0.7,
  musicEnabled: true,
  steeringSensitivity: 1.0,
  forceMobileControls: false,
  showMinimap: true,
};

export function createDefaultSave(): PlayerSaveData {
  const customizations: Record<string, CarCustomization> = {};
  for (const car of CAR_CATALOG) {
    customizations[car.id] = createDefaultCustomization(car);
  }
  return {
    money: 25000, // Enough to buy classic cars, Nexia, Cobalt, Gentra, etc., and earn more via missions!
    ownedCars: ['tiko', 'vaz2107'], // Start with iconic Tiko & VAZ 2107!
    selectedCarId: 'tiko',
    customizations,
    completedMissions: [],
    bestDriftScore: 0,
    bestRaceWins: 0,
    totalDistanceKm: 0,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export class StorageManager {
  static load(): PlayerSaveData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
      const def = createDefaultSave();
      const mergedCustomizations: Record<string, CarCustomization> = { ...def.customizations };
      if (parsed.customizations) {
        for (const [id, c] of Object.entries(parsed.customizations)) {
          const car = getCarById(id);
          const base = createDefaultCustomization(car);
          mergedCustomizations[id] = {
            ...base,
            ...c,
            upgrades: { ...base.upgrades, ...(c.upgrades || {}) },
          };
        }
      }
      return {
        money: typeof parsed.money === 'number' ? parsed.money : def.money,
        ownedCars: Array.isArray(parsed.ownedCars) && parsed.ownedCars.length > 0 ? parsed.ownedCars : def.ownedCars,
        selectedCarId: parsed.selectedCarId || def.selectedCarId,
        customizations: mergedCustomizations,
        completedMissions: Array.isArray(parsed.completedMissions) ? parsed.completedMissions : [],
        bestDriftScore: parsed.bestDriftScore || 0,
        bestRaceWins: parsed.bestRaceWins || 0,
        totalDistanceKm: parsed.totalDistanceKm || 0,
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      };
    } catch {
      return createDefaultSave();
    }
  }

  static save(data: PlayerSaveData): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      AccountManager.saveForEmail(AccountManager.getActiveEmail(), data);
    } catch {
      // Ignore storage quota errors
    }
  }

  static reset(): PlayerSaveData {
    const def = createDefaultSave();
    this.save(def);
    return def;
  }
}
