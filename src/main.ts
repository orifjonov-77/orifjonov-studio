import { GameEngine } from './systems/GameEngine';
import { StorageManager } from './systems/StorageManager';
import { UIManager } from './ui/UIManager';

function bootstrap(): void {
  const loadingScreen = document.getElementById('loading-screen')!;
  const loadingBar = document.getElementById('loading-bar-fill')!;
  const loadingStatus = document.getElementById('loading-status')!;
  const webglContainer = document.getElementById('webgl-container')!;
  const uiRoot = document.getElementById('ui-root')!;

  loadingBar.style.width = '40%';
  loadingStatus.textContent = '3D Toshkent xaritasi va avtomobillar tayyorlanmoqda...';

  const saveData = StorageManager.load();

  let ui: UIManager;
  const engine = new GameEngine(webglContainer, saveData, {
    onHudUpdate: (telemetry, modeStatus, nearbyZone, wantedLevel, isOnFoot, multiplayerCount) => {
      ui?.updateHUD(telemetry, modeStatus, nearbyZone, wantedLevel, isOnFoot, multiplayerCount);
    },
    onToast: (msg) => {
      ui?.showToast(msg);
    },
    onSaveChanged: () => {
      ui?.refreshMoney();
    },
    onTogglePause: () => {
      ui?.togglePause();
    },
    onOpenGarageFromWorld: () => {
      engine.setMenuScreen('garage');
      ui?.render();
    },
  });

  ui = new UIManager(uiRoot, engine);
  ui.render();

  // Register PWA service worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  loadingBar.style.width = '100%';
  loadingStatus.textContent = 'Tayyor!';
  setTimeout(() => {
    loadingScreen.classList.add('hidden');
  }, 350);
}

bootstrap();
