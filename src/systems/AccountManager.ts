import { createDefaultSave } from './StorageManager';
import { PlayerSaveData } from '../types/game';

const ACCOUNT_INDEX_KEY = 'uzdrive_active_email_v1';
const ACCOUNT_PREFIX = 'uzdrive_acc_';

export class AccountManager {
  static getActiveEmail(): string | null {
    return localStorage.getItem(ACCOUNT_INDEX_KEY);
  }

  static loginWithEmail(email: string): PlayerSaveData {
    const clean = email.trim().toLowerCase();
    localStorage.setItem(ACCOUNT_INDEX_KEY, clean);
    const key = ACCOUNT_PREFIX + clean;
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
        const def = createDefaultSave();
        return {
          ...def,
          ...parsed,
          customizations: { ...def.customizations, ...(parsed.customizations || {}) },
          settings: { ...def.settings, ...(parsed.settings || {}) },
        };
      } catch {
        // fallback
      }
    }
    const fresh = createDefaultSave();
    this.saveForEmail(clean, fresh);
    return fresh;
  }

  static saveForEmail(email: string | null, data: PlayerSaveData): void {
    if (!email) return;
    try {
      localStorage.setItem(ACCOUNT_PREFIX + email.trim().toLowerCase(), JSON.stringify(data));
    } catch {
      // ignore quota
    }
  }

  static logout(): void {
    localStorage.removeItem(ACCOUNT_INDEX_KEY);
  }

  static exportSyncCode(data: PlayerSaveData): string {
    const json = JSON.stringify({
      money: data.money,
      ownedCars: data.ownedCars,
      selectedCarId: data.selectedCarId,
      completedMissions: data.completedMissions,
      bestDriftScore: data.bestDriftScore,
      bestRaceWins: data.bestRaceWins,
      totalDistanceKm: data.totalDistanceKm,
    });
    return btoa(unescape(encodeURIComponent(json)));
  }

  static importSyncCode(code: string, current: PlayerSaveData): PlayerSaveData | null {
    try {
      const json = decodeURIComponent(escape(atob(code.trim())));
      const parsed = JSON.parse(json);
      return {
        ...current,
        money: typeof parsed.money === 'number' ? parsed.money : current.money,
        ownedCars: Array.isArray(parsed.ownedCars) ? parsed.ownedCars : current.ownedCars,
        selectedCarId: parsed.selectedCarId || current.selectedCarId,
        completedMissions: Array.isArray(parsed.completedMissions) ? parsed.completedMissions : current.completedMissions,
        bestDriftScore: parsed.bestDriftScore ?? current.bestDriftScore,
        bestRaceWins: parsed.bestRaceWins ?? current.bestRaceWins,
        totalDistanceKm: parsed.totalDistanceKm ?? current.totalDistanceKm,
      };
    } catch {
      return null;
    }
  }
}
