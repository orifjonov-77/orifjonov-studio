import fs from 'fs';
import path from 'path';

const outDir = path.resolve('public/cars');
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

// Map of car configurations for accurate vector previews
const CAR_STYLES = [
  { id: 'tiko', name: 'Daewoo Tico', brand: 'DAEWOO', color: '#e2e8f0', badge: 'TICO DX', shape: 'kei', year: '1996' },
  { id: 'damas', name: 'Chevrolet Damas', brand: 'CHEVROLET', color: '#f8fafc', badge: 'DAMAS 2', shape: 'van', year: '2024' },
  { id: 'labo', name: 'Chevrolet Labo', brand: 'CHEVROLET', color: '#f1f5f9', badge: 'LABO TRUCK', shape: 'truck', year: '2023' },
  { id: 'matiz', name: 'Daewoo Matiz', brand: 'DAEWOO', color: '#38bdf8', badge: 'MATIZ BEST', shape: 'round', year: '2008' },
  { id: 'nexia1', name: 'Daewoo Nexia 1', brand: 'DAEWOO', color: '#cbd5e1', badge: 'NEXIA GLX', shape: 'sedan1', year: '1996' },
  { id: 'nexia2', name: 'Daewoo Nexia 2', brand: 'DAEWOO', color: '#334155', badge: 'NEXIA DOHC', shape: 'sedan2', year: '2012' },
  { id: 'spark', name: 'Chevrolet Spark', brand: 'CHEVROLET', color: '#dc2626', badge: 'SPARK R4', shape: 'hatch', year: '2018' },
  { id: 'nexia3', name: 'Chevrolet Nexia 3', brand: 'CHEVROLET', color: '#f8fafc', badge: 'NEXIA-3 AT', shape: 'sedan3', year: '2020' },
  { id: 'cobalt', name: 'Chevrolet Cobalt', brand: 'CHEVROLET', color: '#f1f5f9', badge: 'COBALT LTZ', shape: 'cobalt', year: '2024' },
  { id: 'lacetti', name: 'Chevrolet Lacetti', brand: 'CHEVROLET', color: '#475569', badge: 'LACETTI SX', shape: 'lacetti', year: '2011' },
  { id: 'gentra', name: 'Chevrolet Gentra', brand: 'CHEVROLET', color: '#09090b', badge: 'GENTRA ELEGANT', shape: 'gentra', year: '2023' },
  { id: 'onix', name: 'Chevrolet Onix', brand: 'CHEVROLET', color: '#e11d48', badge: 'ONIX TURBO', shape: 'onix', year: '2024' },
  { id: 'tracker', name: 'Chevrolet Tracker', brand: 'CHEVROLET', color: '#1d4ed8', badge: 'TRACKER RS', shape: 'suv1', year: '2023' },
  { id: 'malibu', name: 'Chevrolet Malibu 1', brand: 'CHEVROLET', color: '#18181b', badge: 'MALIBU LT', shape: 'malibu1', year: '2014' },
  { id: 'malibu2', name: 'Chevrolet Malibu 2', brand: 'CHEVROLET', color: '#090a0f', badge: 'MALIBU 2.0T', shape: 'malibu2', year: '2024' },
  { id: 'captiva', name: 'Chevrolet Captiva', brand: 'CHEVROLET', color: '#e2e8f0', badge: 'CAPTIVA LTZ', shape: 'captiva', year: '2017' },
  { id: 'equinox', name: 'Chevrolet Equinox', brand: 'CHEVROLET', color: '#b91c1c', badge: 'EQUINOX RS', shape: 'suv1', year: '2023' },
  { id: 'traverse', name: 'Chevrolet Traverse', brand: 'CHEVROLET', color: '#1e293b', badge: 'TRAVERSE V6', shape: 'bigsuv', year: '2023' },
  { id: 'tahoe', name: 'Chevrolet Tahoe', brand: 'CHEVROLET', color: '#09090b', badge: 'TAHOE RST 5.3', shape: 'bigsuv', year: '2024' },
  { id: 'moskvich', name: 'Moskvich 412', brand: 'AZLK', color: '#d97706', badge: 'MOSKVICH-412', shape: 'retro1', year: '1976' },
  { id: 'vaz2101', name: 'VAZ 2101 (Kopeyka)', brand: 'VAZ / LADA', color: '#dc2626', badge: 'JIGULI 01', shape: 'retro1', year: '1974' },
  { id: 'vaz2106', name: 'VAZ 2106 (Shestyorka)', brand: 'VAZ / LADA', color: '#f5f5f4', badge: 'LADA 2106', shape: 'retro2', year: '1985' },
  { id: 'vaz2107', name: 'VAZ 2107 (Semyorka)', brand: 'VAZ / LADA', color: '#7f1d1d', badge: 'LADA 07 CHROME', shape: 'retro3', year: '1998' },
  { id: 'vaz2108', name: 'VAZ 2108 (Sputnik)', brand: 'VAZ / LADA', color: '#eab308', badge: 'SPUTNIK 3D', shape: 'wedge', year: '1988' },
  { id: 'vaz2109', name: 'VAZ 2109 (Devyatka)', brand: 'VAZ / LADA', color: '#475569', badge: 'SAMARA 09', shape: 'wedge', year: '1994' },
  { id: 'vaz2110', name: 'VAZ 2110 (Desyatka)', brand: 'VAZ / LADA', color: '#0284c7', badge: 'DESYATKA 16V', shape: 'sedan2', year: '2001' },
  { id: 'byd_song', name: 'BYD Song Plus DM-i', brand: 'BYD', color: '#94a3b8', badge: 'SONG PLUS EV', shape: 'suv1', year: '2024' },
  { id: 'kia_k5', name: 'Kia K5', brand: 'KIA', color: '#e2e8f0', badge: 'K5 GT-LINE', shape: 'malibu2', year: '2024' },
];

function generateSVG(c) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 320" width="100%" height="100%">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0a0c13"/>
      <stop offset="100%" stop-color="#171924"/>
    </linearGradient>
    <linearGradient id="carGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${c.color}" stop-opacity="0.88"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.3"/>
      <stop offset="100%" stop-color="${c.color}"/>
    </linearGradient>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="6" result="blur"/>
      <feComposite in="SourceGraphic" in2="blur" operator="over"/>
    </filter>
  </defs>

  <!-- Background Studio Card -->
  <rect width="540" height="320" rx="16" fill="url(#bgGrad)"/>
  <rect x="2" y="2" width="536" height="316" rx="14" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="2"/>
  
  <!-- Studio Neon Underglow Platform -->
  <ellipse cx="270" cy="245" rx="210" ry="24" fill="rgba(225,29,72,0.18)" filter="url(#glow)"/>
  <ellipse cx="270" cy="242" rx="190" ry="18" fill="#131622" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>

  <!-- Brand & Badge Top -->
  <text x="32" y="44" font-family="'Segoe UI', Roboto, sans-serif" font-weight="900" font-size="12" fill="#e11d48" letter-spacing="2.5">${c.brand} • ${c.year}</text>
  <text x="32" y="74" font-family="'Segoe UI', Roboto, sans-serif" font-weight="900" font-size="24" fill="#ffffff" letter-spacing="0.5">${c.name}</text>
  <rect x="410" y="28" width="98" height="24" rx="6" fill="rgba(225,29,72,0.18)" stroke="#e11d48" stroke-width="1.2"/>
  <text x="459" y="44" font-family="'Segoe UI', Roboto, sans-serif" font-weight="800" font-size="10" fill="#fb7185" text-anchor="middle" letter-spacing="1">${c.badge}</text>

  <!-- Car Shadow -->
  <ellipse cx="270" cy="235" rx="160" ry="14" fill="rgba(0,0,0,0.68)"/>

  <!-- Car Silhouette / Body render -->
  ${renderCarBody(c)}

  <!-- Uzbek Plate Graphic -->
  <g transform="translate(230, 218)">
    <rect width="80" height="18" rx="3" fill="#ffffff" stroke="#111827" stroke-width="1.5"/>
    <rect x="18" y="0" width="1.5" height="18" fill="#111827"/>
    <text x="9" y="13" font-family="sans-serif" font-weight="bold" font-size="11" fill="#111827" text-anchor="middle">01</text>
    <text x="46" y="13" font-family="sans-serif" font-weight="bold" font-size="10" fill="#111827" text-anchor="middle">A 777 AA</text>
    <!-- mini flag -->
    <rect x="68" y="2" width="10" height="4" fill="#0099b5"/>
    <rect x="68" y="6" width="10" height="4" fill="#ffffff"/>
    <rect x="68" y="10" width="10" height="4" fill="#1eb53a"/>
  </g>
</svg>`;
}

function renderCarBody(c) {
  const col = c.color;
  if (c.shape === 'van') { // Damas
    return `
      <!-- Damas High Roof Van -->
      <path d="M 130 220 L 130 135 Q 135 110 165 105 L 360 105 Q 395 110 400 135 L 400 220 Z" fill="${col}" stroke="#1f242d" stroke-width="2"/>
      <!-- Windshield & Windows -->
      <path d="M 145 145 L 200 145 L 200 185 L 145 185 Z" fill="#0f172a" opacity="0.85"/>
      <path d="M 215 145 L 290 145 L 290 185 L 215 185 Z" fill="#0f172a" opacity="0.85"/>
      <path d="M 305 145 L 385 145 L 385 185 L 305 185 Z" fill="#0f172a" opacity="0.85"/>
      <!-- Wheels -->
      ${renderWheel(185, 224, 25)}
      ${renderWheel(345, 224, 25)}
      <!-- Headlights -->
      <rect x="132" y="190" width="16" height="14" rx="2" fill="#fde68a" filter="url(#glow)"/>
      <rect x="382" y="190" width="16" height="14" rx="2" fill="#ef4444"/>
    `;
  } else if (c.shape === 'truck') { // Labo
    return `
      <!-- Labo Cab + Flatbed -->
      <path d="M 130 220 L 130 145 Q 135 120 165 115 L 245 115 L 245 220 Z" fill="${col}" stroke="#1f242d" stroke-width="2"/>
      <path d="M 145 150 L 230 150 L 230 185 L 145 185 Z" fill="#0f172a" opacity="0.85"/>
      <!-- Flatbed -->
      <rect x="250" y="165" width="160" height="55" fill="${col}" stroke="#1f242d" stroke-width="2"/>
      <rect x="250" y="165" width="160" height="8" fill="#334155"/>
      ${renderWheel(180, 224, 25)}
      ${renderWheel(355, 224, 25)}
      <rect x="132" y="190" width="16" height="14" rx="2" fill="#fde68a" filter="url(#glow)"/>
    `;
  } else if (c.shape === 'round' || c.shape === 'kei') { // Matiz, Tico
    return `
      <!-- Bubble / Kei hatch -->
      <path d="M 130 220 L 135 185 Q 165 160 210 140 L 305 140 Q 355 150 375 190 L 380 220 Z" fill="${col}" stroke="#1f242d" stroke-width="2"/>
      <path d="M 185 150 L 285 150 Q 320 160 335 185 L 175 185 Z" fill="#0f172a" opacity="0.85"/>
      ${renderWheel(180, 224, 26)}
      ${renderWheel(330, 224, 26)}
      <circle cx="148" cy="192" r="9" fill="#fef08a" filter="url(#glow)"/>
      <rect x="368" y="188" width="12" height="16" rx="3" fill="#ef4444"/>
    `;
  } else if (c.shape === 'wedge') { // VAZ 2108 / 2109
    return `
      <!-- Wedge Hatchback -->
      <path d="M 115 218 L 135 188 L 180 185 L 225 150 L 335 150 L 375 185 L 395 218 Z" fill="${col}" stroke="#1f242d" stroke-width="2"/>
      <path d="M 230 156 L 330 156 L 360 185 L 195 185 Z" fill="#0f172a" opacity="0.85"/>
      ${renderWheel(170, 222, 27)}
      ${renderWheel(340, 222, 27)}
      <rect x="122" y="188" width="22" height="12" rx="2" fill="#fef08a" filter="url(#glow)"/>
      <rect x="375" y="188" width="18" height="12" rx="2" fill="#ef4444"/>
    `;
  } else if (c.shape.startsWith('retro')) { // VAZ 2101 / 2106 / 2107 / Moskvich
    return `
      <!-- Classic Soviet Sedan -->
      <path d="M 115 218 L 120 180 L 195 180 L 230 142 L 325 142 L 355 180 L 398 180 L 400 218 Z" fill="${col}" stroke="#1f242d" stroke-width="2"/>
      <path d="M 235 148 L 320 148 L 345 180 L 205 180 Z" fill="#0f172a" opacity="0.85"/>
      <!-- Chrome Bumper -->
      <rect x="110" y="210" width="12" height="10" rx="2" fill="#e2e8f0"/>
      <rect x="395" y="210" width="12" height="10" rx="2" fill="#e2e8f0"/>
      ${renderWheel(170, 222, 28)}
      ${renderWheel(345, 222, 28)}
      <circle cx="132" cy="186" r="8" fill="#fef08a" filter="url(#glow)"/>
      <rect x="385" y="184" width="14" height="12" rx="1" fill="#dc2626"/>
    `;
  } else { // Modern Sedans & SUVs (Nexia, Cobalt, Gentra, Malibu, Tracker, etc.)
    return `
      <!-- Sleek Modern Body -->
      <path d="M 110 218 L 125 184 L 190 178 L 240 140 L 340 140 L 390 180 L 415 192 L 415 218 Z" fill="${col}" stroke="#1f242d" stroke-width="2"/>
      <path d="M 242 146 L 334 146 L 375 178 L 202 178 Z" fill="#0f172a" opacity="0.85"/>
      ${renderWheel(172, 222, 29)}
      ${renderWheel(352, 222, 29)}
      <!-- LED Headlight / Taillight Blade -->
      <polygon points="120,186 142,183 140,192 122,192" fill="#f8fafc" filter="url(#glow)"/>
      <polygon points="400,186 414,188 412,196 398,194" fill="#ef4444" filter="url(#glow)"/>
    `;
  }
}

function renderWheel(cx, cy, r) {
  return `
    <g transform="translate(${cx}, ${cy})">
      <circle cx="0" cy="0" r="${r}" fill="#111318" stroke="#1f242d" stroke-width="2"/>
      <circle cx="0" cy="0" r="${r * 0.65}" fill="#cbd5e1" stroke="#475569" stroke-width="2"/>
      <circle cx="0" cy="0" r="${r * 0.25}" fill="#0f172a"/>
      <!-- Spokes -->
      <line x1="0" y1="-${r * 0.6}" x2="0" y2="${r * 0.6}" stroke="#475569" stroke-width="2.5"/>
      <line x1="-${r * 0.6}" y1="0" x2="${r * 0.6}" y2="0" stroke="#475569" stroke-width="2.5"/>
    </g>
  `;
}

for (const c of CAR_STYLES) {
  const svg = generateSVG(c);
  fs.writeFileSync(path.join(outDir, `${c.id}.svg`), svg, 'utf-8');
}
console.log(`Generated ${CAR_STYLES.length} car SVG preview assets in public/cars/`);
