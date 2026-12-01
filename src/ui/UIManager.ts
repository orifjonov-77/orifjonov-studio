import { CAR_CATALOG, getCarById } from '../data/cars';
import { GAME_MODES, MISSIONS } from '../data/missions';
import { AccountManager } from '../systems/AccountManager';
import { GameEngine } from '../systems/GameEngine';
import { ModeHUDStatus } from '../systems/GameModes';
import { StorageManager } from '../systems/StorageManager';
import {
  CarBrandGroup,
  GameModeId,
  HeadlightTint,
  PaintFinish,
  RimStyle,
  SpoilerStyle,
  TimeOfDayPreset,
  VehicleTelemetry,
  WeatherMode,
} from '../types/game';

const COLOR_PRESETS = [
  '#f8fafc', '#0f1115', '#1e293b', '#64748b',
  '#dc2626', '#991b1b', '#f97316', '#eab308',
  '#10b981', '#0284c7', '#1d4ed8', '#7c3aed',
];

export class UIManager {
  private root: HTMLElement;
  private engine: GameEngine;
  private modal: 'none' | 'play' | 'cars' | 'missions' | 'settings' | 'exit' | 'pause' | 'install' | 'account' | 'multiplayer' = 'none';
  private carsFilter: 'all' | CarBrandGroup = 'all';
  private garageTab: 'cars' | 'paint' | 'tuning' | 'style' = 'cars';
  private deferredPrompt: any = null;

  // Cached HUD elements for 60fps updates
  private hudRefs: {
    speed?: HTMLElement;
    gear?: HTMLElement;
    rpmFill?: HTMLElement;
    fuel?: HTMLElement;
    health?: HTMLElement;
    money?: HTMLElement;
    modeTitle?: HTMLElement;
    modePrimaryLabel?: HTMLElement;
    modePrimaryValue?: HTMLElement;
    modeSecondaryLabel?: HTMLElement;
    modeSecondaryValue?: HTMLElement;
    banner?: HTMLElement;
    zonePrompt?: HTMLElement;
    minimapCanvas?: HTMLCanvasElement;
    lightsBtn?: HTMLElement;
  } = {};

  constructor(root: HTMLElement, engine: GameEngine) {
    this.root = root;
    this.engine = engine;

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      this.render();
    });
  }

  render(): void {
    if (this.engine.activeScreen === 'driving') {
      this.renderDrivingHUD();
      return;
    }

    if (this.engine.activeScreen === 'garage') {
      this.renderGarageUI();
      return;
    }

    this.renderMainMenu();
  }

  private formatMoney(val: number): string {
    return `$${val.toLocaleString()}`;
  }

  // =========================================================
  // MAIN MENU + MODALS
  // =========================================================
  private renderMainMenu(): void {
    const car = getCarById(this.engine.saveData.selectedCarId);
    const custom = this.engine.saveData.customizations[car.id];
    const maxSpd = car.topSpeed + custom.upgrades.engine * 11;

    this.root.innerHTML = `
      <div class="main-menu">
        <div class="top-bar pointer-auto">
          <div>
            <div class="brand-badge">O‘ZBEKISTON AVTO AFSONALARI</div>
            <h1 class="game-logo">UZBEKISTAN <span>DRIVE</span></h1>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
            <div class="currency-pill">
              <span>BALANS:</span>
              <span class="cash">${this.formatMoney(this.engine.saveData.money)}</span>
            </div>
            <button class="action-btn secondary" style="width:auto;padding:9px 14px;" data-open-account>
              👤 ${AccountManager.getActiveEmail() || 'AKKAUNT (EMAIL)'}
            </button>
            <button class="action-btn secondary" style="width:auto;padding:9px 14px;border:1px solid #38bdf8;color:#38bdf8;" data-open-multiplayer>
              🌐 ONLINE (${this.engine.multiplayer.isConnected ? this.engine.multiplayer.getPlayerCount() : 'OFF'})
            </button>
            <button class="action-btn" style="width:auto;padding:9px 16px;background:linear-gradient(135deg, #10b981, #059669);display:flex;align-items:center;gap:6px;" data-install-app>
              <span>📱</span><span>YUKLAB OLISH</span>
            </button>
          </div>

        <div class="menu-body">
          <div class="menu-nav pointer-auto">
            <button class="menu-btn primary" data-nav="play"><span>PLAY / O‘YNASH</span><span>▶</span></button>
            <button class="menu-btn" data-nav="garage"><span>GARAGE / GARAJ</span><span>🔧</span></button>
            <button class="menu-btn" data-nav="cars"><span>CARS / AVTOMOBILLAR</span><span>🚗</span></button>
            <button class="menu-btn" data-nav="missions"><span>MISSIONS / MISSIYALAR</span><span>🏆</span></button>
            <button class="menu-btn" data-nav="settings"><span>SETTINGS / SOZLAMALAR</span><span>⚙</span></button>
            <button class="menu-btn" data-nav="exit"><span>EXIT / CHIQISH</span><span>✕</span></button>
          </div>

          <div class="selected-car-card pointer-auto">
            <div style="width:100%;height:130px;border-radius:10px;overflow:hidden;background:#0f1118;display:flex;align-items:center;justify-content:center;margin-bottom:10px;border:1px solid rgba(255,255,255,0.06);">
              <img src="/cars/${car.id}.svg" alt="${car.name}" style="width:100%;height:100%;object-fit:cover;"/>
            </div>
            <div class="badge">${car.brand.toUpperCase()} • ${car.year}</div>
            <h3>${car.name}</h3>
            <p style="margin:0;font-size:12px;color:var(--muted)">${car.description}</p>
            <div class="stat-mini-grid">
              <div class="stat-mini"><span>MAX TEZLIK</span><strong>${maxSpd} km/h</strong></div>
              <div class="stat-mini"><span>KUCH</span><strong>${car.horsepower + custom.upgrades.engine * 22} HP</strong></div>
              <div class="stat-mini"><span>RAQAM</span><strong>${custom.plateRegion} ${custom.plateNumber}</strong></div>
            </div>
          </div>
        </div>

        <div style="font-size:12px;color:var(--muted);display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <span>Boshqaruv: WASD / Strelkalar • Space (Qo‘l tormozi) • C (Kamera) • L (Chiroq) • H (Signal) • R (Tiklash)</span>
          <span>Sichqoncha bilan 3D mashinani aylantiring</span>
        </div>
      </div>
      ${this.renderModalHTML()}
    `;

    this.bindMenuEvents();
  }

  private renderModalHTML(): string {
    if (this.modal === 'none') return '';

    if (this.modal === 'play') {
      const s = this.engine.saveData.settings;
      return `
        <div class="modal-backdrop">
          <div class="modal-panel">
            <div class="panel-header">
              <h2>O‘YIN REJIMINI TANLANG</h2>
              <button class="close-btn" data-close-modal>YOPISH</button>
            </div>
            <div class="panel-scroll">
              <div class="tabs-row" style="align-items:center;justify-content:space-between;">
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  ${(['day', 'sunrise', 'sunset', 'night', 'auto'] as TimeOfDayPreset[]).map((t) => `
                    <button class="tab-btn ${s.timeOfDay === t ? 'active' : ''}" data-quick-time="${t}">
                      ${t === 'day' ? '☀ KUNDUZ' : t === 'sunrise' ? '🌅 TONG' : t === 'sunset' ? '🌇 SHOM' : t === 'night' ? '🌙 TUN' : '🔄 AVTO'}
                    </button>
                  `).join('')}
                </div>
                <div style="display:flex;gap:8px;">
                  <button class="tab-btn ${s.weather === 'clear' ? 'active' : ''}" data-quick-weather="clear">☀ OCHIQ</button>
                  <button class="tab-btn ${s.weather === 'rain' ? 'active' : ''}" data-quick-weather="rain">🌧 YOMG‘IR</button>
                </div>
              </div>
              <div class="grid-cards">
                ${GAME_MODES.map((m) => `
                  <div class="card-item">
                    <div>
                      <span class="badge" style="color:${m.accent};background:rgba(255,255,255,0.06)">${m.badge}</span>
                      <h3 style="margin:8px 0 2px">${m.title}</h3>
                      <div style="font-size:12px;color:#cbd5e1;font-weight:700;margin-bottom:6px">${m.subtitle}</div>
                      <p style="margin:0;font-size:12px;color:var(--muted);line-height:1.45">${m.description}</p>
                    </div>
                    <button class="action-btn" data-launch-mode="${m.id}">HAYDASHNI BOSHLASH</button>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'cars') {
      const list = this.carsFilter === 'all' ? CAR_CATALOG : CAR_CATALOG.filter((c) => c.brandGroup === this.carsFilter);
      return `
        <div class="modal-backdrop">
          <div class="modal-panel">
            <div class="panel-header">
              <h2>O‘ZBEKISTON AVTOMOBIL KOLLEKSIYASI (${CAR_CATALOG.length} TA MODEL)</h2>
              <button class="close-btn" data-close-modal>YOPISH</button>
            </div>
            <div class="panel-scroll">
              <div class="tabs-row">
                <button class="tab-btn ${this.carsFilter === 'all' ? 'active' : ''}" data-car-filter="all">BARCHASI (${CAR_CATALOG.length})</button>
                <button class="tab-btn ${this.carsFilter === 'daewoo_chevrolet' ? 'active' : ''}" data-car-filter="daewoo_chevrolet">DAEWOO / CHEVROLET</button>
                <button class="tab-btn ${this.carsFilter === 'uzbek_classic' ? 'active' : ''}" data-car-filter="uzbek_classic">KLASSIK (VAZ / MOSKVICH)</button>
                <button class="tab-btn ${this.carsFilter === 'modern_uz' ? 'active' : ''}" data-car-filter="modern_uz">ZAMONAVIY (BYD / KIA)</button>
              </div>
              <div class="grid-cards">
                ${list.map((c) => {
                  const owned = this.engine.saveData.ownedCars.includes(c.id);
                  const selected = this.engine.saveData.selectedCarId === c.id;
                  return `
                    <div class="card-item ${selected ? 'active' : ''}">
                      <div style="width:100%;height:130px;border-radius:10px;overflow:hidden;background:#0f1118;display:flex;align-items:center;justify-content:center;margin-bottom:8px;border:1px solid rgba(255,255,255,0.06);">
                        <img src="/cars/${c.id}.svg" alt="${c.name}" style="width:100%;height:100%;object-fit:cover;" onerror="this.style.display='none'"/>
                      </div>
                      <div>
                        <div style="display:flex;justify-content:space-between;align-items:center;">
                          <span class="badge ${owned ? 'owned' : ''}">${owned ? (selected ? 'TANLANGAN' : 'SOTIB OLINGAN') : this.formatMoney(c.price)}</span>
                          <span style="font-size:11px;color:var(--muted)">${c.year}</span>
                        </div>
                        <h3 style="margin:8px 0 4px">${c.name}</h3>
                        <p style="margin:0 0 10px;font-size:12px;color:var(--muted)">${c.description}</p>
                        <div style="font-size:11px;color:#cbd5e1;display:flex;justify-content:space-between;">
                          <span>⚡ ${c.topSpeed} km/h</span>
                          <span>🔥 ${c.horsepower} HP</span>
                          <span>⚖ ${c.mass} kg</span>
                        </div>
                      </div>
                      <button class="action-btn ${owned ? '' : 'secondary'}" data-catalog-car="${c.id}">
                        ${owned ? 'TANLASH VA GARAJDA KO‘RISH' : `SOTIB OLISH (${this.formatMoney(c.price)})`}
                      </button>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'missions') {
      return `
        <div class="modal-backdrop">
          <div class="modal-panel">
            <div class="panel-header">
              <h2>MISSIYALAR VA YUTUQLAR</h2>
              <button class="close-btn" data-close-modal>YOPISH</button>
            </div>
            <div class="panel-scroll">
              <div class="grid-cards">
                ${MISSIONS.map((m) => {
                  const done = this.engine.saveData.completedMissions.includes(m.id);
                  return `
                    <div class="card-item ${done ? 'active' : ''}">
                      <div>
                        <div style="display:flex;justify-content:space-between;align-items:center;">
                          <span class="badge ${done ? 'owned' : ''}">${done ? 'BAJARILGAN ✓' : `MUKOFOT: ${this.formatMoney(m.reward)}`}</span>
                          <span style="font-size:11px;color:var(--muted)">${m.mode.toUpperCase()}</span>
                        </div>
                        <h3 style="margin:8px 0 6px">${m.title}</h3>
                        <p style="margin:0;font-size:12px;color:var(--muted)">${m.description}</p>
                      </div>
                      <button class="action-btn" data-launch-mode="${m.mode}">${done ? 'QAYTA O‘YNASH' : 'MISSIYANI BOSHLASH'}</button>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'settings') {
      const s = this.engine.saveData.settings;
      return `
        <div class="modal-backdrop">
          <div class="modal-panel" style="width:min(680px,95vw)">
            <div class="panel-header">
              <h2>O‘YIN SOZLAMALARI</h2>
              <button class="close-btn" data-close-modal>YOPISH</button>
            </div>
            <div class="panel-scroll" style="display:flex;flex-direction:column;gap:14px;">
              <div class="card-item">
                <label>Grafika sifati</label>
                <div class="tabs-row" style="margin:0">
                  ${(['low', 'medium', 'high'] as const).map((q) => `
                    <button class="tab-btn ${s.quality === q ? 'active' : ''}" data-set-quality="${q}">${q.toUpperCase()}</button>
                  `).join('')}
                </div>
              </div>
              <div class="card-item" style="flex-direction:row;align-items:center;justify-content:space-between;">
                <span>Dinamik soyalar (Shadows)</span>
                <button class="tab-btn ${s.shadows ? 'active' : ''}" data-toggle-setting="shadows">${s.shadows ? 'YOQILGAN' : 'O‘CHIRILGAN'}</button>
              </div>
              <div class="card-item" style="flex-direction:row;align-items:center;justify-content:space-between;">
                <span>Menyu musiqasi</span>
                <button class="tab-btn ${s.musicEnabled ? 'active' : ''}" data-toggle-setting="musicEnabled">${s.musicEnabled ? 'YOQILGAN' : 'O‘CHIRILGAN'}</button>
              </div>
              <div class="card-item" style="flex-direction:row;align-items:center;justify-content:space-between;">
                <span>Mini-xarita (HUD)</span>
                <button class="tab-btn ${s.showMinimap ? 'active' : ''}" data-toggle-setting="showMinimap">${s.showMinimap ? 'KO‘RSATISH' : 'YASHIRISH'}</button>
              </div>
              <div class="card-item" style="flex-direction:row;align-items:center;justify-content:space-between;">
                <span>Sensorli mobil tugmalar (PC da ham)</span>
                <button class="tab-btn ${s.forceMobileControls ? 'active' : ''}" data-toggle-setting="forceMobileControls">${s.forceMobileControls ? 'YOQILGAN' : 'AVTO'}</button>
              </div>
              <div class="card-item">
                <label>Ovoz balandligi: ${Math.round(s.sfxVolume * 100)}%</label>
                <input type="range" min="0" max="1" step="0.05" value="${s.sfxVolume}" data-range-setting="sfxVolume" />
              </div>
              <div class="card-item">
                <label>Rul sezgirligi: ${s.steeringSensitivity.toFixed(1)}x</label>
                <input type="range" min="0.6" max="1.5" step="0.1" value="${s.steeringSensitivity}" data-range-setting="steeringSensitivity" />
              </div>
              <button class="action-btn secondary" data-reset-save style="background:#7f1d1d;">BARCHA NATIJALARNI NOLGA TUSHIRISH</button>
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'account') {
      const email = AccountManager.getActiveEmail() || '';
      const syncCode = AccountManager.exportSyncCode(this.engine.saveData);
      return `
        <div class="modal-backdrop">
          <div class="modal-panel" style="width:min(520px,94vw);">
            <div class="panel-header">
              <h2>AKKAUNT VA SAQLASH (EMAIL)</h2>
              <button class="close-btn" data-close-modal>✕</button>
            </div>
            <div class="panel-scroll" style="display:flex;flex-direction:column;gap:12px;">
              <p style="margin:0;font-size:13px;color:var(--muted);">
                Emailingiz bilan kirsangiz, sotib olgan mashinalaringiz va pullaringiz shu emailga biriktiriladi.
              </p>
              <input id="acc-email-input" class="field-input" type="email" placeholder="example@gmail.com" value="${email}" />
              <button class="action-btn" id="btn-acc-login">EMAIL BILAN KIRISH / SAQLASH</button>
              <hr style="border-color:var(--border);width:100%;margin:4px 0;"/>
              <div style="font-size:12px;color:var(--muted);font-weight:700;">QURILMALARARO O‘TKAZISH (PC ↔ TELEFON):</div>
              <input id="acc-sync-export" class="field-input" readonly value="${syncCode}" style="font-size:11px;color:#38bdf8;" />
              <div style="display:flex;gap:8px;">
                <input id="acc-sync-import" class="field-input" placeholder="Boshqa qurilma kodini kiriting..." />
                <button class="action-btn secondary" style="width:auto;padding:0 16px;" id="btn-acc-import">YUKLASH</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'multiplayer') {
      return `
        <div class="modal-backdrop">
          <div class="modal-panel" style="width:min(520px,94vw);">
            <div class="panel-header">
              <h2>ONLINE MULTIPLAYER (DO‘STLAR BILAN)</h2>
              <button class="close-btn" data-close-modal>✕</button>
            </div>
            <div class="panel-scroll" style="display:flex;flex-direction:column;gap:12px;">
              <p style="margin:0;font-size:13px;color:var(--muted);">
                Xona kodini yarating yoki do‘stingizning kodini kiriting — birga Toshkentda yuring va poyga o‘ynang!
              </p>
              <input id="mp-room-code" class="field-input" placeholder="Xona kodi (masalan: TOSHKENT77)" value="${this.engine.multiplayer.roomCode || 'TOSHKENT77'}" />
              <div style="display:flex;gap:10px;">
                <button class="action-btn" id="btn-mp-host">XONA OCHISH (HOST)</button>
                <button class="action-btn secondary" id="btn-mp-join">XONAGA QO‘SHILISH (JOIN)</button>
              </div>
              ${this.engine.multiplayer.isConnected ? `
                <div style="padding:10px;border-radius:10px;background:rgba(16,185,129,0.15);border:1px solid var(--green);font-size:13px;">
                  ✅ Ulangan! Xona: <b>${this.engine.multiplayer.roomCode}</b> • O‘yinchilar: <b>${this.engine.multiplayer.getPlayerCount()}</b>
                </div>
                <button class="action-btn secondary" style="background:#7f1d1d;" id="btn-mp-leave">XONADAN CHIQISH</button>
              ` : ''}
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'install') {
      return `
        <div class="modal-backdrop">
          <div class="modal-panel" style="width:min(520px,94vw);text-align:center;">
            <div class="panel-header">
              <h2>ILOVA SIFATIDA O‘RNATISH</h2>
              <button class="close-btn" data-close-modal>✕</button>
            </div>
            <div class="panel-scroll" style="display:flex;flex-direction:column;gap:14px;text-align:left;">
              <div style="display:flex;align-items:center;gap:14px;background:rgba(255,255,255,0.04);padding:12px;border-radius:12px;">
                <img src="/cars/gentra.svg" style="width:64px;height:64px;border-radius:10px;object-fit:cover;border:1px solid rgba(255,255,255,0.1);"/>
                <div>
                  <h3 style="margin:0 0 4px;">Uzbekistan Drive: Auto Legends</h3>
                  <span style="font-size:12px;color:var(--muted)">Hajmi: ~2 MB • Offline ishlaydi • Reklamasiz</span>
                </div>
              </div>
              <p style="margin:0;font-size:13px;line-height:1.5;color:#e2e8f0;">
                O‘yinni telefon yoki kompyuteringizga haqiqiy ilova qilib o‘rnatsangiz, brauzersiz to‘liq ekranda, tejamkor va yanada tez ishlaydi!
              </p>
              ${this.deferredPrompt ? `
                <button class="action-btn" style="padding:14px;font-size:15px;background:linear-gradient(135deg, #10b981, #059669);" data-trigger-pwa-install>
                  TELEFON / KOMPYUTERGA O‘RNATISH (INSTALL)
                </button>
              ` : `
                <div style="background:rgba(225,29,72,0.12);border:1px solid var(--red);padding:12px;border-radius:10px;font-size:12px;color:#fecdd3;line-height:1.5;">
                  <strong>Qo‘lda o‘rnatish:</strong><br/>
                  • <b>Android / Chrome:</b> Brauzer tepasidagi <b>uch nuqta (⋮)</b> ni bosing va <b>"Ilovani o‘rnatish" (Установить приложение)</b> yoki <b>"Bosh ekranga qo‘shish"</b> ni tanlang.<br/>
                  • <b>iPhone / Safari:</b> Pastdagi <b>"Ulashish" (Поделиться ⎋)</b> tugmasini bosib, <b>"Bosh ekranga qo‘shish" (На экран «Домой»)</b> ni bosing.
                </div>
              `}
              <button class="action-btn secondary" data-close-modal>YOPISH</button>
            </div>
          </div>
        </div>
      `;
    }

    if (this.modal === 'exit') {
      return `
        <div class="modal-backdrop">
          <div class="modal-panel" style="width:min(460px,92vw);text-align:center;">
            <div class="panel-header">
              <h2>O‘YINDAN CHIQISH</h2>
              <button class="close-btn" data-close-modal>✕</button>
            </div>
            <div class="panel-scroll" style="display:flex;flex-direction:column;gap:14px;">
              <p style="margin:0;color:#cbd5e1;">Barcha yutuqlaringiz va avtomobillaringiz avtomatik saqlandi.</p>
              <div style="font-size:13px;color:var(--muted)">
                Balans: <strong>${this.formatMoney(this.engine.saveData.money)}</strong> •
                Bosilgan yo‘l: <strong>${this.engine.saveData.totalDistanceKm.toFixed(1)} km</strong>
              </div>
              <button class="action-btn" data-close-modal>O‘YINGA QAYTISH</button>
              <button class="action-btn secondary" data-confirm-exit>SAHIFANI YANGILASH / CHIQISH</button>
            </div>
          </div>
        </div>
      `;
    }

    return '';
  }

  private bindMenuEvents(): void {
    this.root.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.sound.playClick();
        const nav = btn.getAttribute('data-nav')!;
        if (nav === 'garage') {
          this.modal = 'none';
          this.engine.setMenuScreen('garage');
          this.render();
        } else {
          this.modal = nav as typeof this.modal;
          this.render();
        }
      });
    });

    this.root.querySelector('[data-open-account]')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.modal = 'account';
      this.render();
    });

    this.root.querySelector('[data-open-multiplayer]')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.modal = 'multiplayer';
      this.render();
    });

    this.root.querySelector('#btn-acc-login')?.addEventListener('click', () => {
      const inp = document.getElementById('acc-email-input') as HTMLInputElement;
      const email = inp?.value.trim();
      if (!email || !email.includes('@')) {
        this.showToast('To‘g‘ri email kiriting!');
        return;
      }
      this.engine.saveData = AccountManager.loginWithEmail(email);
      StorageManager.save(this.engine.saveData);
      this.engine.applySettings();
      this.engine.refreshGarageCar();
      this.showToast(`Xush kelibsiz, ${email}!`);
      this.modal = 'none';
      this.render();
    });

    this.root.querySelector('#btn-acc-import')?.addEventListener('click', () => {
      const inp = document.getElementById('acc-sync-import') as HTMLInputElement;
      const imported = AccountManager.importSyncCode(inp?.value || '', this.engine.saveData);
      if (!imported) {
        this.showToast('Kod noto‘g‘ri!');
        return;
      }
      this.engine.saveData = imported;
      StorageManager.save(this.engine.saveData);
      this.engine.refreshGarageCar();
      this.showToast('Ma’lumotlar muvaffaqiyatli yuklandi!');
      this.modal = 'none';
      this.render();
    });

    this.root.querySelector('#btn-mp-host')?.addEventListener('click', () => {
      const code = (document.getElementById('mp-room-code') as HTMLInputElement)?.value || 'TOSHKENT77';
      this.engine.multiplayer.hostRoom(code, (msg) => {
        this.showToast(msg);
        if (this.modal === 'multiplayer') this.render();
      });
    });

    this.root.querySelector('#btn-mp-join')?.addEventListener('click', () => {
      const code = (document.getElementById('mp-room-code') as HTMLInputElement)?.value || 'TOSHKENT77';
      this.engine.multiplayer.joinRoom(code, (msg) => {
        this.showToast(msg);
        if (this.modal === 'multiplayer') this.render();
      });
    });

    this.root.querySelector('#btn-mp-leave')?.addEventListener('click', () => {
      this.engine.multiplayer.disconnect();
      this.showToast('Online xonadan chiqdingiz');
      this.render();
    });

    this.root.querySelector('[data-install-app]')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.modal = 'install';
      this.render();
    });

    this.root.querySelector('[data-trigger-pwa-install]')?.addEventListener('click', async () => {
      if (this.deferredPrompt) {
        this.deferredPrompt.prompt();
        const { outcome } = await this.deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          this.showToast('Ilova o‘rnatilmoqda...');
        }
        this.deferredPrompt = null;
        this.modal = 'none';
        this.render();
      }
    });

    this.root.querySelectorAll('[data-close-modal]').forEach((b) =>
      b.addEventListener('click', () => {
        this.engine.sound.playClick();
        this.modal = 'none';
        this.render();
      })
    );

    this.root.querySelectorAll('[data-quick-time]').forEach((b) =>
      b.addEventListener('click', () => {
        this.engine.saveData.settings.timeOfDay = b.getAttribute('data-quick-time') as TimeOfDayPreset;
        this.engine.applySettings();
        StorageManager.save(this.engine.saveData);
        this.render();
      })
    );

    this.root.querySelectorAll('[data-quick-weather]').forEach((b) =>
      b.addEventListener('click', () => {
        this.engine.saveData.settings.weather = b.getAttribute('data-quick-weather') as WeatherMode;
        this.engine.applySettings();
        StorageManager.save(this.engine.saveData);
        this.render();
      })
    );

    this.root.querySelectorAll('[data-launch-mode]').forEach((b) =>
      b.addEventListener('click', () => {
        const mode = b.getAttribute('data-launch-mode') as GameModeId;
        this.modal = 'none';
        this.engine.startGame(mode);
        this.render();
      })
    );

    this.root.querySelectorAll('[data-car-filter]').forEach((b) =>
      b.addEventListener('click', () => {
        this.carsFilter = b.getAttribute('data-car-filter') as typeof this.carsFilter;
        this.render();
      })
    );

    this.root.querySelectorAll('[data-catalog-car]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.getAttribute('data-catalog-car')!;
        this.selectOrBuyCar(id, true);
      })
    );

    this.root.querySelectorAll('[data-set-quality]').forEach((b) =>
      b.addEventListener('click', () => {
        this.engine.saveData.settings.quality = b.getAttribute('data-set-quality') as 'low' | 'medium' | 'high';
        this.engine.applySettings();
        StorageManager.save(this.engine.saveData);
        this.render();
      })
    );

    this.root.querySelectorAll('[data-toggle-setting]').forEach((b) =>
      b.addEventListener('click', () => {
        const key = b.getAttribute('data-toggle-setting') as 'shadows' | 'musicEnabled' | 'showMinimap' | 'forceMobileControls';
        this.engine.saveData.settings[key] = !this.engine.saveData.settings[key];
        this.engine.applySettings();
        StorageManager.save(this.engine.saveData);
        this.render();
      })
    );

    this.root.querySelectorAll('[data-range-setting]').forEach((inp) =>
      inp.addEventListener('input', () => {
        const key = inp.getAttribute('data-range-setting') as 'sfxVolume' | 'steeringSensitivity';
        this.engine.saveData.settings[key] = parseFloat((inp as HTMLInputElement).value);
        this.engine.applySettings();
        StorageManager.save(this.engine.saveData);
      })
    );

    this.root.querySelector('[data-reset-save]')?.addEventListener('click', () => {
      this.engine.saveData = StorageManager.reset();
      this.engine.applySettings();
      this.engine.refreshGarageCar();
      this.showToast('Saqlangan ma’lumotlar tozalandi');
      this.render();
    });

    this.root.querySelector('[data-confirm-exit]')?.addEventListener('click', () => {
      window.location.reload();
    });
  }

  private selectOrBuyCar(carId: string, openGarage = false): void {
    const car = getCarById(carId);
    const owned = this.engine.saveData.ownedCars.includes(carId);
    if (owned) {
      this.engine.saveData.selectedCarId = carId;
      StorageManager.save(this.engine.saveData);
      this.engine.refreshGarageCar();
      this.engine.sound.playClick();
      if (openGarage) {
        this.modal = 'none';
        this.engine.setMenuScreen('garage');
      }
      this.render();
      return;
    }

    if (this.engine.saveData.money < car.price) {
      this.showToast(`Mablag‘ yetarli emas! Kerak: ${this.formatMoney(car.price)}`);
      return;
    }

    this.engine.saveData.money -= car.price;
    this.engine.saveData.ownedCars.push(carId);
    this.engine.saveData.selectedCarId = carId;
    StorageManager.save(this.engine.saveData);
    this.engine.sound.playSuccess();
    this.engine.refreshGarageCar();
    this.showToast(`${car.name} sotib olindi!`);
    if (openGarage) {
      this.modal = 'none';
      this.engine.setMenuScreen('garage');
    }
    this.render();
  }

  // =========================================================
  // 3D GARAGE & CUSTOMIZATION UI
  // =========================================================
  private renderGarageUI(): void {
    const car = getCarById(this.engine.saveData.selectedCarId);
    const custom = this.engine.saveData.customizations[car.id];
    const owned = this.engine.saveData.ownedCars.includes(car.id);

    const effSpeed = car.topSpeed + custom.upgrades.engine * 11;
    const effAccel = Math.min(100, car.acceleration + custom.upgrades.engine * 5);
    const effHand = Math.min(100, car.handling + custom.upgrades.handling * 5);
    const effBrk = Math.min(100, car.braking + custom.upgrades.brakes * 5);

    this.root.innerHTML = `
      <div class="garage-ui">
        <div class="top-bar pointer-auto">
          <div style="display:flex;align-items:center;gap:12px;">
            <button class="close-btn" data-garage-back>← MENYU</button>
            <div>
              <div class="brand-badge">3D AVTOSALON VA TYUNING</div>
              <h2 style="margin:0">${car.name}</h2>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="currency-pill"><span>BALANS:</span><span class="cash">${this.formatMoney(this.engine.saveData.money)}</span></div>
            <button class="action-btn" style="width:auto;padding:12px 22px;" data-garage-drive>HAYDASH ▶</button>
          </div>
        </div>

        <div class="garage-panels">
          <div class="garage-sidebar">
            <div class="tabs-row" style="margin-bottom:4px;">
              <button class="tab-btn ${this.garageTab === 'cars' ? 'active' : ''}" data-gtab="cars">MASHINALAR</button>
              <button class="tab-btn ${this.garageTab === 'paint' ? 'active' : ''}" data-gtab="paint">RANG</button>
              <button class="tab-btn ${this.garageTab === 'tuning' ? 'active' : ''}" data-gtab="tuning">TYUNING</button>
              <button class="tab-btn ${this.garageTab === 'style' ? 'active' : ''}" data-gtab="style">DETALLAR</button>
            </div>

            ${this.garageTab === 'cars' ? `
              <div style="display:flex;flex-direction:column;gap:6px;overflow-y:auto;">
                ${CAR_CATALOG.map((c) => {
                  const isOwned = this.engine.saveData.ownedCars.includes(c.id);
                  const isSel = this.engine.saveData.selectedCarId === c.id;
                  return `
                    <div class="garage-car-row ${isSel ? 'active' : ''}" data-gcar="${c.id}">
                      <div>
                        <div style="font-weight:800;font-size:13px">${c.name}</div>
                        <div style="font-size:11px;color:var(--muted)">${c.brand} • ${c.topSpeed} km/h</div>
                      </div>
                      <span class="badge ${isOwned ? 'owned' : ''}">${isOwned ? (isSel ? 'TANLANDI' : 'BOR') : this.formatMoney(c.price)}</span>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}

            ${this.garageTab === 'paint' ? `
              <div style="display:flex;flex-direction:column;gap:12px;">
                <div style="font-size:12px;color:var(--muted);font-weight:700;">KUZOV RANGI</div>
                <div class="color-swatches">
                  ${COLOR_PRESETS.map((hex) => `
                    <div class="swatch ${custom.color.toLowerCase() === hex ? 'active' : ''}" style="background:${hex}" data-color="${hex}"></div>
                  `).join('')}
                </div>
                <label style="font-size:12px;color:var(--muted)">Maxsus rang tanlash:
                  <input type="color" value="${custom.color}" data-custom-color style="margin-left:8px;vertical-align:middle;cursor:pointer;" />
                </label>
                <div style="font-size:12px;color:var(--muted);font-weight:700;">BO‘YOQ TURI</div>
                <div class="tabs-row" style="margin:0;">
                  ${(['metallic', 'gloss', 'matte'] as PaintFinish[]).map((f) => `
                    <button class="tab-btn ${custom.paintFinish === f ? 'active' : ''}" data-finish="${f}">${f.toUpperCase()}</button>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            ${this.garageTab === 'tuning' ? `
              <div style="display:flex;flex-direction:column;gap:10px;">
                ${(['engine', 'brakes', 'suspension', 'handling'] as const).map((uKey) => {
                  const lvl = custom.upgrades[uKey];
                  const cost = (lvl + 1) * 1800;
                  const names = { engine: 'DVIGATEL', brakes: 'TORMOZ', suspension: 'PODVESKA', handling: 'BOSHQARUV' };
                  return `
                    <div style="background:rgba(255,255,255,0.04);padding:10px;border-radius:10px;">
                      <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-bottom:6px;">
                        <span>${names[uKey]}</span>
                        <span>BOSQICH ${lvl + 1} / 5</span>
                      </div>
                      <button class="action-btn" ${lvl >= 4 ? 'disabled' : ''} data-upgrade="${uKey}">
                        ${lvl >= 4 ? 'MAKSIMAL DARAJA' : `KUCHAYTIRISH (${this.formatMoney(cost)})`}
                      </button>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}

            ${this.garageTab === 'style' ? `
              <div style="display:flex;flex-direction:column;gap:12px;">
                <div style="font-size:12px;color:var(--muted);font-weight:700;">DISKALAR (WHEELS)</div>
                <div class="tabs-row" style="margin:0;">
                  ${([
                    ['stock', 'ZAVOD'],
                    ['sport5', 'SPORT 5'],
                    ['multispoke', 'MULTI'],
                    ['drift_dish', 'DRIFT'],
                    ['suv_offroad', 'SUV'],
                  ] as Array<[RimStyle, string]>).map(([id, lbl]) => `
                    <button class="tab-btn ${custom.rimStyle === id ? 'active' : ''}" data-rim="${id}">${lbl}</button>
                  `).join('')}
                </div>

                <div style="font-size:12px;color:var(--muted);font-weight:700;">SPOYLER</div>
                <div class="tabs-row" style="margin:0;">
                  ${([
                    ['none', 'YO‘Q'],
                    ['lip', 'LIP'],
                    ['sport', 'SPORT'],
                    ['gt_wing', 'GT WING'],
                  ] as Array<[SpoilerStyle, string]>).map(([id, lbl]) => `
                    <button class="tab-btn ${custom.spoiler === id ? 'active' : ''}" data-spoiler="${id}">${lbl}</button>
                  `).join('')}
                </div>

                <div style="font-size:12px;color:var(--muted);font-weight:700;">FARA RANGI</div>
                <div class="tabs-row" style="margin:0;">
                  ${([
                    ['halogen', 'SARIQ'],
                    ['led_white', 'LED OQ'],
                    ['xenon', 'XENON'],
                    ['amber', 'YANTAR'],
                    ['crimson', 'QIZIL'],
                  ] as Array<[HeadlightTint, string]>).map(([id, lbl]) => `
                    <button class="tab-btn ${custom.headlightTint === id ? 'active' : ''}" data-hl="${id}">${lbl}</button>
                  `).join('')}
                </div>

                <div style="font-size:12px;color:var(--muted);font-weight:700;">O‘ZBEK DAVLAT RAQAMI</div>
                <div style="display:flex;gap:8px;">
                  <input class="field-input" style="width:68px;text-align:center;" maxlength="2" value="${custom.plateRegion}" data-plate-region placeholder="01" />
                  <input class="field-input" maxlength="9" value="${custom.plateNumber}" data-plate-num placeholder="A 777 AA" />
                </div>
              </div>
            ` : ''}
          </div>

          <div class="garage-sidebar" style="width:min(280px,85vw);align-self:flex-end;">
            <div style="font-weight:800;font-size:13px;letter-spacing:1px;">TEXNIK KO‘RSATKICHLAR</div>
            <div class="stat-bar-row"><span>MAX TEZLIK</span><div class="stat-track"><div class="stat-fill" style="width:${Math.min(100, (effSpeed / 260) * 100)}%"></div></div><span>${effSpeed}</span></div>
            <div class="stat-bar-row"><span>TEZLANISH</span><div class="stat-track"><div class="stat-fill" style="width:${effAccel}%"></div></div><span>${effAccel}</span></div>
            <div class="stat-bar-row"><span>BOSHQARUV</span><div class="stat-track"><div class="stat-fill" style="width:${effHand}%"></div></div><span>${effHand}</span></div>
            <div class="stat-bar-row"><span>TORMOZ</span><div class="stat-track"><div class="stat-fill" style="width:${effBrk}%"></div></div><span>${effBrk}</span></div>
            <div style="font-size:11px;color:var(--muted);margin-top:4px;">3D kamerani barmoq yoki sichqoncha bilan aylantiring</div>
          </div>
        </div>
      </div>
    `;

    this.bindGarageEvents(car.id, owned);
  }

  private bindGarageEvents(carId: string, _owned: boolean): void {
    this.root.querySelector('[data-garage-back]')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.engine.setMenuScreen('menu');
      this.render();
    });

    this.root.querySelector('[data-garage-drive]')?.addEventListener('click', () => {
      this.engine.sound.playClick();
      this.engine.setMenuScreen('menu');
      this.modal = 'play';
      this.render();
    });

    this.root.querySelectorAll('[data-gtab]').forEach((b) =>
      b.addEventListener('click', () => {
        this.garageTab = b.getAttribute('data-gtab') as typeof this.garageTab;
        this.render();
      })
    );

    this.root.querySelectorAll('[data-gcar]').forEach((row) =>
      row.addEventListener('click', () => {
        const id = row.getAttribute('data-gcar')!;
        this.selectOrBuyCar(id, false);
      })
    );

    const custom = this.engine.saveData.customizations[carId];
    const applyCustom = (rebuild = true) => {
      StorageManager.save(this.engine.saveData);
      if (rebuild) this.engine.refreshGarageCar();
      this.render();
    };

    this.root.querySelectorAll('[data-color]').forEach((sw) =>
      sw.addEventListener('click', () => {
        custom.color = sw.getAttribute('data-color')!;
        applyCustom();
      })
    );

    this.root.querySelector('[data-custom-color]')?.addEventListener('change', (e) => {
      custom.color = (e.target as HTMLInputElement).value;
      applyCustom();
    });

    this.root.querySelectorAll('[data-finish]').forEach((b) =>
      b.addEventListener('click', () => {
        custom.paintFinish = b.getAttribute('data-finish') as PaintFinish;
        applyCustom();
      })
    );

    this.root.querySelectorAll('[data-rim]').forEach((b) =>
      b.addEventListener('click', () => {
        custom.rimStyle = b.getAttribute('data-rim') as RimStyle;
        applyCustom();
      })
    );

    this.root.querySelectorAll('[data-spoiler]').forEach((b) =>
      b.addEventListener('click', () => {
        custom.spoiler = b.getAttribute('data-spoiler') as SpoilerStyle;
        applyCustom();
      })
    );

    this.root.querySelectorAll('[data-hl]').forEach((b) =>
      b.addEventListener('click', () => {
        custom.headlightTint = b.getAttribute('data-hl') as HeadlightTint;
        applyCustom();
      })
    );

    this.root.querySelector('[data-plate-region]')?.addEventListener('input', (e) => {
      custom.plateRegion = (e.target as HTMLInputElement).value.replace(/[^0-9]/g, '').slice(0, 2) || '01';
      StorageManager.save(this.engine.saveData);
      this.engine.refreshGarageCar();
    });

    this.root.querySelector('[data-plate-num]')?.addEventListener('input', (e) => {
      custom.plateNumber = (e.target as HTMLInputElement).value.toUpperCase().slice(0, 9);
      StorageManager.save(this.engine.saveData);
      this.engine.refreshGarageCar();
    });

    this.root.querySelectorAll('[data-upgrade]').forEach((b) =>
      b.addEventListener('click', () => {
        const key = b.getAttribute('data-upgrade') as keyof typeof custom.upgrades;
        const lvl = custom.upgrades[key];
        if (lvl >= 4) return;
        const cost = (lvl + 1) * 1800;
        if (this.engine.saveData.money < cost) {
          this.showToast(`Mablag‘ yetarli emas (${this.formatMoney(cost)})`);
          return;
        }
        this.engine.saveData.money -= cost;
        custom.upgrades[key] = lvl + 1;
        this.engine.sound.playSuccess();
        this.showToast(`${key.toUpperCase()} darajasi ${lvl + 2} ga ko‘tarildi!`);
        applyCustom(false);
      })
    );
  }

  // =========================================================
  // DRIVING HUD + MINIMAP + MOBILE CONTROLS
  // =========================================================
  private renderDrivingHUD(): void {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || this.engine.saveData.settings.forceMobileControls;
    const showMinimap = this.engine.saveData.settings.showMinimap;

    this.root.innerHTML = `
      <div class="hud-root">
        <div class="hud-top">
          <div class="hud-box" style="min-width:210px;">
            <div style="font-size:10px;color:var(--red);font-weight:800;letter-spacing:1.2px;" id="hud-mode-title">FREE DRIVE</div>
            <div style="display:flex;gap:16px;margin-top:4px;">
              <div>
                <div style="font-size:10px;color:var(--muted)" id="hud-m1-lbl">MASOFA</div>
                <div style="font-size:15px;font-weight:800" id="hud-m1-val">0 km/h</div>
              </div>
              <div>
                <div style="font-size:10px;color:var(--muted)" id="hud-m2-lbl">HUDUD</div>
                <div style="font-size:14px;font-weight:700" id="hud-m2-val">Toshkent</div>
              </div>
            </div>
          </div>

          <div class="hud-actions">
            <div class="hud-box" style="padding:7px 12px;font-weight:800;color:#ef4444;display:none;" id="hud-wanted">★★★</div>
            <div class="hud-box" style="padding:7px 12px;font-weight:800;color:#38bdf8;display:none;" id="hud-online">🌐 1</div>
            <div class="hud-box" style="padding:7px 12px;font-weight:800;color:var(--green);" id="hud-money">${this.formatMoney(this.engine.saveData.money)}</div>
            <button class="hud-icon-btn" id="btn-foot">🚶 TUSHISH (F)</button>
            <button class="hud-icon-btn" id="btn-cam">📷 KAMERA (C)</button>
            <button class="hud-icon-btn" id="btn-lights">💡 FARA (L)</button>
            <button class="hud-icon-btn" id="btn-horn">📢 SIGNAL (H)</button>
            <button class="hud-icon-btn" id="btn-weather">🌦 OB-HAVO</button>
            <button class="hud-icon-btn" id="btn-reset">↺ TIKLASH (R)</button>
            <button class="hud-icon-btn" id="btn-pause">☰ MENYU (ESC)</button>
          </div>
        </div>

        <div id="hud-banner" class="hud-banner" style="display:none;"></div>
        <div id="hud-zone-prompt" class="zone-prompt" style="display:none;">[F] HARAKAT</div>

        <div class="hud-bottom" style="${isTouch ? 'margin-bottom:112px;' : ''}">
          ${showMinimap ? `
            <div class="minimap-wrap">
              <canvas id="hud-minimap" width="168" height="168"></canvas>
            </div>
          ` : '<div></div>'}

          <div class="speedo-card">
            <div class="speedo-main">
              <div>
                <div class="speed-num" id="hud-speed">0</div>
                <div style="font-size:11px;color:var(--muted);font-weight:700;">KM / SOAT</div>
              </div>
              <div class="gear-badge" id="hud-gear">N</div>
            </div>
            <div class="rpm-track"><div class="rpm-fill" id="hud-rpm-fill"></div></div>
            <div class="mini-gauges">
              <span>⛽ <strong id="hud-fuel" style="color:#fff">100%</strong></span>
              <span>🛡 <strong id="hud-health" style="color:#fff">100%</strong></span>
            </div>
          </div>
        </div>
      </div>

      ${isTouch ? `
        <div class="touch-controls">
          <div class="touch-left">
            <button class="touch-btn" id="t-left">◀</button>
            <button class="touch-btn" id="t-right">▶</button>
          </div>
          <div class="touch-right">
            <button class="touch-btn" id="t-hb" style="width:62px;height:62px;font-size:12px;">DRIFT</button>
            <button class="touch-btn touch-pedal brake" id="t-brake">TORMOZ</button>
            <button class="touch-btn touch-pedal gas" id="t-gas">GAZ</button>
          </div>
        </div>
      ` : ''}

      <div id="pause-overlay" class="modal-backdrop" style="display:none;">
        <div class="modal-panel" style="width:min(420px,92vw);text-align:center;">
          <div class="panel-header">
            <h2>PAUZA</h2>
            <button class="close-btn" id="p-resume">DAVOM ETISH</button>
          </div>
          <div class="panel-scroll" style="display:flex;flex-direction:column;gap:10px;">
            <button class="action-btn" id="p-resume-2">O‘YINGA QAYTISH</button>
            <button class="action-btn secondary" id="p-restart">QAYTA BOSHLASH</button>
            <button class="action-btn secondary" id="p-garage">3D GARAJGA KIRISH</button>
            <button class="action-btn secondary" id="p-menu" style="background:#7f1d1d;">BOSH MENYUGA CHIQISH</button>
          </div>
        </div>
      </div>
    `;

    this.hudRefs = {
      speed: document.getElementById('hud-speed')!,
      gear: document.getElementById('hud-gear')!,
      rpmFill: document.getElementById('hud-rpm-fill')!,
      fuel: document.getElementById('hud-fuel')!,
      health: document.getElementById('hud-health')!,
      money: document.getElementById('hud-money')!,
      modeTitle: document.getElementById('hud-mode-title')!,
      modePrimaryLabel: document.getElementById('hud-m1-lbl')!,
      modePrimaryValue: document.getElementById('hud-m1-val')!,
      modeSecondaryLabel: document.getElementById('hud-m2-lbl')!,
      modeSecondaryValue: document.getElementById('hud-m2-val')!,
      banner: document.getElementById('hud-banner')!,
      zonePrompt: document.getElementById('hud-zone-prompt')!,
      minimapCanvas: (document.getElementById('hud-minimap') as HTMLCanvasElement) || undefined,
      lightsBtn: document.getElementById('btn-lights')!,
    };

    document.getElementById('btn-cam')?.addEventListener('click', () => this.engine.cycleCamera());
    document.getElementById('btn-foot')?.addEventListener('click', () => this.engine.triggerZoneAction());
    document.getElementById('btn-lights')?.addEventListener('click', () => this.engine.toggleHeadlights());
    document.getElementById('btn-horn')?.addEventListener('click', () => this.engine.sound.playHorn());
    document.getElementById('btn-reset')?.addEventListener('click', () => this.engine.resetCar());
    document.getElementById('btn-pause')?.addEventListener('click', () => this.togglePause());
    document.getElementById('hud-zone-prompt')?.addEventListener('click', () => this.engine.triggerZoneAction());

    document.getElementById('btn-weather')?.addEventListener('click', () => {
      const s = this.engine.saveData.settings;
      s.weather = s.weather === 'clear' ? 'rain' : 'clear';
      if (s.weather === 'clear') {
        const order: TimeOfDayPreset[] = ['day', 'sunset', 'night', 'sunrise'];
        s.timeOfDay = order[(order.indexOf(s.timeOfDay) + 1) % order.length];
      }
      this.engine.applySettings();
      StorageManager.save(this.engine.saveData);
      this.showToast(`${s.timeOfDay.toUpperCase()} • ${s.weather === 'rain' ? 'YOMG‘IR' : 'OCHIQ'}`);
    });

    document.getElementById('p-resume')?.addEventListener('click', () => this.togglePause());
    document.getElementById('p-resume-2')?.addEventListener('click', () => this.togglePause());
    document.getElementById('p-restart')?.addEventListener('click', () => {
      this.engine.startGame(this.engine.currentMode);
      this.render();
    });
    document.getElementById('p-garage')?.addEventListener('click', () => {
      this.engine.setMenuScreen('garage');
      this.render();
    });
    document.getElementById('p-menu')?.addEventListener('click', () => {
      this.engine.setMenuScreen('menu');
      this.render();
    });

    if (isTouch) {
      this.bindTouchHold('t-left', (on) => (this.engine.touchInput.steer = on ? 1 : 0));
      this.bindTouchHold('t-right', (on) => (this.engine.touchInput.steer = on ? -1 : 0));
      this.bindTouchHold('t-gas', (on) => (this.engine.touchInput.throttle = on ? 1 : 0));
      this.bindTouchHold('t-brake', (on) => (this.engine.touchInput.brake = on ? 1 : 0));
      this.bindTouchHold('t-hb', (on) => (this.engine.touchInput.handbrake = on));
    }
  }

  private bindTouchHold(id: string, cb: (active: boolean) => void): void {
    const el = document.getElementById(id);
    if (!el) return;
    const start = (e: Event) => {
      e.preventDefault();
      el.classList.add('pressed');
      cb(true);
    };
    const end = (e: Event) => {
      e.preventDefault();
      el.classList.remove('pressed');
      cb(false);
    };
    el.addEventListener('touchstart', start, { passive: false });
    el.addEventListener('touchend', end, { passive: false });
    el.addEventListener('touchcancel', end, { passive: false });
    el.addEventListener('mousedown', start);
    el.addEventListener('mouseup', end);
    el.addEventListener('mouseleave', end);
  }

  togglePause(): void {
    this.engine.paused = !this.engine.paused;
    const ov = document.getElementById('pause-overlay');
    if (ov) ov.style.display = this.engine.paused ? 'flex' : 'none';
  }

  updateHUD(
    telemetry: VehicleTelemetry,
    modeStatus: ModeHUDStatus,
    nearbyZone: { type: 'gas' | 'repair' | 'car' | 'building' | 'exit'; name: string } | null,
    wantedLevel = 0,
    isOnFoot = false,
    multiplayerCount = 0
  ): void {
    if (!this.hudRefs.speed) return;
    this.hudRefs.speed.textContent = String(Math.round(telemetry.speedKmh));
    this.hudRefs.gear!.textContent = telemetry.gear;
    this.hudRefs.rpmFill!.style.width = `${Math.min(100, (telemetry.rpm / telemetry.maxRpm) * 100)}%`;
    this.hudRefs.fuel!.textContent = `${Math.round(telemetry.fuel)}%`;
    this.hudRefs.health!.textContent = `${Math.round(telemetry.health)}%`;
    this.hudRefs.money!.textContent = this.formatMoney(this.engine.saveData.money);

    const wantedEl = document.getElementById('hud-wanted');
    if (wantedEl) {
      wantedEl.style.display = wantedLevel > 0 ? 'block' : 'none';
      wantedEl.textContent = '🚔 ' + '★'.repeat(wantedLevel);
    }
    const onlineEl = document.getElementById('hud-online');
    if (onlineEl) {
      onlineEl.style.display = multiplayerCount > 0 ? 'block' : 'none';
      onlineEl.textContent = `🌐 ${multiplayerCount}`;
    }
    const footBtn = document.getElementById('btn-foot');
    if (footBtn) {
      footBtn.textContent = isOnFoot ? '🚗 MINISH (F)' : '🚶 TUSHISH (F)';
    }

    this.hudRefs.modeTitle!.textContent = modeStatus.modeTitle;
    this.hudRefs.modePrimaryLabel!.textContent = modeStatus.primaryLabel;
    this.hudRefs.modePrimaryValue!.textContent = modeStatus.primaryValue;
    this.hudRefs.modeSecondaryLabel!.textContent = modeStatus.secondaryLabel;
    this.hudRefs.modeSecondaryValue!.textContent = modeStatus.secondaryValue;

    if (modeStatus.bannerText) {
      this.hudRefs.banner!.style.display = 'block';
      this.hudRefs.banner!.textContent = modeStatus.bannerText;
    } else {
      this.hudRefs.banner!.style.display = 'none';
    }

    if (nearbyZone) {
      this.hudRefs.zonePrompt!.style.display = 'block';
      this.hudRefs.zonePrompt!.textContent =
        nearbyZone.type === 'gas'
          ? `[F] ${nearbyZone.name} — BAKNI TO‘LDIRISH`
          : nearbyZone.type === 'repair'
          ? `[F] ${nearbyZone.name} — TA’MIRLASH / GARAJ`
          : nearbyZone.type === 'building'
          ? `[F] ${nearbyZone.name} — BINOGA KIRISH`
          : `[F] ${nearbyZone.name} — MASHINAGA MINISH`;
    } else {
      this.hudRefs.zonePrompt!.style.display = 'none';
    }

    if (this.hudRefs.minimapCanvas) {
      this.drawMinimap(this.hudRefs.minimapCanvas, modeStatus.markerWorldPos);
    }
  }

  private drawMinimap(canvas: HTMLCanvasElement, marker?: { x: number; z: number; color: string }): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const { x: px, z: pz, heading } = this.engine.getPlayerTransform();
    const scale = 0.22; // pixels per world meter

    ctx.fillStyle = '#0a0d14';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2, h / 2);

    // Roads
    ctx.strokeStyle = '#334155';
    ctx.lineCap = 'round';
    for (const r of this.engine.worldData.minimapRoads) {
      ctx.lineWidth = Math.max(2, r.width * scale);
      ctx.beginPath();
      ctx.moveTo((r.x1 - px) * scale, (r.z1 - pz) * scale);
      ctx.lineTo((r.x2 - px) * scale, (r.z2 - pz) * scale);
      ctx.stroke();
    }

    // Buildings & landmarks
    for (const b of this.engine.worldData.minimapBuildings) {
      ctx.fillStyle = b.color;
      ctx.fillRect((b.x - b.w / 2 - px) * scale, (b.z - b.d / 2 - pz) * scale, b.w * scale, b.d * scale);
    }

    // Traffic dots
    ctx.fillStyle = '#facc15';
    for (const tc of this.engine.traffic.getCarPositions()) {
      ctx.fillRect((tc.x - px) * scale - 1.5, (tc.z - pz) * scale - 1.5, 3, 3);
    }

    // Active mode marker
    if (marker) {
      ctx.fillStyle = marker.color;
      ctx.beginPath();
      ctx.arc((marker.x - px) * scale, (marker.z - pz) * scale, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player arrow (+Z is down in canvas if North=-Z, so map world +Z forward cleanly)
    ctx.rotate(-heading);
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.lineTo(-5, -5);
    ctx.lineTo(5, -5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  refreshMoney(): void {
    if (this.hudRefs.money) {
      this.hudRefs.money.textContent = this.formatMoney(this.engine.saveData.money);
    }
  }

  showToast(msg: string): void {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }
}
